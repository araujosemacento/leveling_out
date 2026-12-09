import { getBackendUrl, getProxySecret } from '$lib/config/backend';
import { getOrCreateDeviceId } from '$lib/config/device';
import { sanitizeScaleDesenho } from '$lib/engine/render/rock-area';
import type { RockSide, ScaleMode } from '$lib/engine/types';

export interface ScaleStreamData {
	areaPx2?: number;
	lado?: RockSide;
	modo?: ScaleMode;
	desenho?: string;
}

export interface WelcomePayload {
	playerId: string;
	sessionToken: string;
	isHost: boolean;
	nome: string;
	salaCodigo: string;
}

export type SocketStatus = 'DESCONECTADO' | 'CONECTANDO' | 'CONECTADO';

export interface GameSocketCallbacks {
	onWelcome?: (welcome: WelcomePayload) => void;
	onSync?: (snapshot: any) => void;
	onSliderStream?: (posicao: number, scale?: ScaleStreamData) => void;
	onNotification?: (msg: string, tipo: string) => void;
	onKicked?: (motivo: string) => void;
	onBanned?: (motivo: string) => void;
	onError?: (msg: string) => void;
	onStatusChange?: (status: SocketStatus) => void;
}

export interface GameSocketOptions {
	backendUrl?: string;
	proxySecret?: string;
}

/**
 * Cliente WebSocket autoritativo com reconexão automática resiliente e despacho tipado
 */
export class GameSocket {
	private ws: WebSocket | null = null;
	private status: SocketStatus = 'DESCONECTADO';
	private callbacks: GameSocketCallbacks = {};
	private options: GameSocketOptions = {};
	private roomCode = '';
	private playerId = '';
	private token = '';
	private nome = '';
	private reconectarTimer: ReturnType<typeof setTimeout> | null = null;
	private tentativasReconexao = 0;
	private desconexaoIntencional = false;
	private pendingSliderRaf: number | null = null;
	private pendingSliderPayload: ({ posicao: number } & ScaleStreamData) | null = null;
	private lastSentDesenho: string | null = null;

	constructor(callbacks: GameSocketCallbacks = {}, options: GameSocketOptions = {}) {
		this.callbacks = callbacks;
		this.options = options;
	}

	public conectar(roomCode: string, playerId: string, token: string = '', nome: string = '') {
		if (typeof window === 'undefined') return;

		this.roomCode = roomCode;
		this.playerId = playerId;
		this.token = token;
		this.nome = nome;
		this.desconexaoIntencional = false;
		this.cancelPendingSliderRaf();
		this.lastSentDesenho = null;

		this.estabelecerConexao();
	}

	private estabelecerConexao() {
		if (this.ws) {
			try {
				this.ws.close();
			} catch {
				// Ignora erro em fechamento anterior
			}
			this.ws = null;
		}

		this.atualizarStatus('CONECTANDO');

		const httpUrl = this.options.backendUrl || getBackendUrl();
		const wsProto = httpUrl.startsWith('https') ? 'wss:' : 'ws:';
		const host = httpUrl.replace(/^https?:\/\//, '');

		const params = new URLSearchParams({
			player_id: this.playerId,
			device_id: getOrCreateDeviceId(),
			token: this.token || '',
			nome: this.nome || ''
		});

		const proxySecret = this.options.proxySecret ?? getProxySecret();
		if (proxySecret) {
			params.set('x-proxy-secret', proxySecret);
		}

		const wsUrl = `${wsProto}//${host}/ws/salas/${encodeURIComponent(this.roomCode)}?${params.toString()}`;

		try {
			this.ws = new WebSocket(wsUrl);

			this.ws.onopen = () => {
				this.tentativasReconexao = 0;
				this.atualizarStatus('CONECTADO');
			};

			this.ws.onmessage = (event: MessageEvent) => {
				try {
					const data = JSON.parse(event.data);
					this.processarMensagem(data);
				} catch {
					// Ignora formatos não JSON
				}
			};

			this.ws.onclose = (event: CloseEvent) => {
				this.atualizarStatus('DESCONECTADO');

				// 1. Banimento (código 1008 ou reason contendo "banido")
				if (event.code === 1008 || (event.reason && event.reason.includes('banido'))) {
					this.desconexaoIntencional = true;
					if (this.reconectarTimer) clearTimeout(this.reconectarTimer);
					if (this.callbacks.onBanned) {
						this.callbacks.onBanned('Você foi banido desta sala pelo anfitrião.');
					}
					return;
				}

				// 2. Expulsão pontual (código 4001 ou reason contendo "expulso")
				if (event.code === 4001 || (event.reason && event.reason.includes('expulso'))) {
					this.desconexaoIntencional = true;
					if (this.reconectarTimer) clearTimeout(this.reconectarTimer);
					if (this.callbacks.onKicked) {
						this.callbacks.onKicked('Você foi expulso da sala pelo anfitrião.');
					}
					return;
				}

				if (!this.desconexaoIntencional) {
					this.agendarReconexao();
				}
			};

			this.ws.onerror = () => {
				this.atualizarStatus('DESCONECTADO');
			};
		} catch (err) {
			console.warn('[WS] Falha ao iniciar WebSocket:', err);
			this.agendarReconexao();
		}
	}

	private processarMensagem(msg: { tipo: string; payload: any }) {
		switch (msg.tipo) {
			case 'BEM_VINDO':
				if (this.callbacks.onWelcome) {
					this.token = msg.payload.sessionToken;
					this.callbacks.onWelcome(msg.payload);
				}
				break;

			case 'SYNC':
				if (msg.payload?.fase !== 'RODADA_PALPITE') {
					this.cancelPendingSliderRaf();
					this.lastSentDesenho = null;
				}
				if (this.callbacks.onSync) {
					this.callbacks.onSync(msg.payload);
				}
				break;

			case 'SLIDER_STREAM':
				if (this.callbacks.onSliderStream && typeof msg.payload?.posicao === 'number') {
					const scale = this.extractScaleStreamData(msg.payload);
					this.callbacks.onSliderStream(msg.payload.posicao, scale);
				}
				break;

			case 'KICKADO':
				this.desconexaoIntencional = true;
				if (this.reconectarTimer) clearTimeout(this.reconectarTimer);
				this.desconectar();
				if (this.callbacks.onKicked) {
					this.callbacks.onKicked(
						msg.payload?.motivo || 'Você foi expulso da sala pelo anfitrião.'
					);
				}
				break;

			case 'BANIDO':
				this.desconexaoIntencional = true;
				if (this.reconectarTimer) clearTimeout(this.reconectarTimer);
				this.desconectar();
				if (this.callbacks.onBanned) {
					this.callbacks.onBanned(
						msg.payload?.motivo ||
							'Você foi banido desta sala pelo anfitrião e não poderá retornar deste dispositivo.'
					);
				}
				break;

			case 'NOTIFICACAO':
				if (this.callbacks.onNotification) {
					this.callbacks.onNotification(msg.payload?.mensagem, msg.payload?.tipo || 'info');
				}
				break;

			case 'ERRO':
				if (this.callbacks.onError) {
					this.callbacks.onError(msg.payload?.mensagem || 'Erro desconhecido');
				}
				break;
		}
	}

	private agendarReconexao() {
		if (this.reconectarTimer) clearTimeout(this.reconectarTimer);

		// Backoff exponencial com teto de 5 segundos
		const delay = Math.min(1000 * Math.pow(1.5, this.tentativasReconexao), 5000);
		this.tentativasReconexao++;

		this.reconectarTimer = setTimeout(() => {
			if (!this.desconexaoIntencional) {
				this.estabelecerConexao();
			}
		}, delay);
	}

	private cancelPendingSliderTimer() {
		if (this.pendingSliderRaf !== null) {
			if (typeof cancelAnimationFrame === 'function') {
				cancelAnimationFrame(this.pendingSliderRaf);
			} else {
				clearTimeout(this.pendingSliderRaf);
			}
			this.pendingSliderRaf = null;
		}
	}

	private cancelPendingSliderRaf() {
		this.cancelPendingSliderTimer();
		this.pendingSliderPayload = null;
	}

	private extractScaleStreamData(payload: Record<string, any>): ScaleStreamData | undefined {
		const areaPx2 =
			typeof payload.areaPx2 === 'number' && Number.isFinite(payload.areaPx2)
				? payload.areaPx2
				: undefined;
		const lado =
			payload.lado === 'left' || payload.lado === 'right' || payload.lado === 'none'
				? payload.lado
				: undefined;
		const modo = payload.modo === 'draw' || payload.modo === 'rock' ? payload.modo : undefined;
		let desenho: string | undefined;
		if (payload.desenho === '') {
			desenho = '';
		} else if (typeof payload.desenho === 'string') {
			const cleanDesenho = sanitizeScaleDesenho(payload.desenho);
			if (cleanDesenho) {
				desenho = cleanDesenho;
			}
		}

		if (
			areaPx2 === undefined &&
			lado === undefined &&
			modo === undefined &&
			desenho === undefined
		) {
			return undefined;
		}

		return { areaPx2, lado, modo, desenho };
	}

	public desconectar() {
		this.desconexaoIntencional = true;
		this.cancelPendingSliderRaf();
		this.lastSentDesenho = null;
		if (this.reconectarTimer) clearTimeout(this.reconectarTimer);
		if (this.ws) {
			try {
				this.ws.close();
			} catch {
				// Ignora
			}
			this.ws = null;
		}
		this.atualizarStatus('DESCONECTADO');
	}

	public enviar(tipo: string, payload: Record<string, any> = {}) {
		if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
			return false;
		}
		try {
			this.ws.send(JSON.stringify({ tipo, payload }));
			return true;
		} catch {
			return false;
		}
	}

	// ==========================================
	// Comandos Tipados de Ação do Jogo
	// ==========================================

	public escolherEquipe(equipe: 'A' | 'B' | 'ALEATORIO') {
		return this.enviar('ESCOLHER_EQUIPE', { equipe });
	}

	public iniciarPartida() {
		return this.enviar('INICIAR_PARTIDA', {});
	}

	public expulsarJogador(targetPlayerId: string) {
		return this.enviar('EXPULSAR_JOGADOR', { targetPlayerId, alvoId: targetPlayerId });
	}

	public banirJogador(targetPlayerId: string) {
		return this.enviar('BANIR_JOGADOR', { targetPlayerId, alvoId: targetPlayerId });
	}

	public desfazerPartida() {
		return this.enviar('DESFAZER_PARTIDA', {});
	}

	public lancePpt(lance: 'pedra' | 'papel' | 'tesoura') {
		return this.enviar('LANCE_PPT', { lance });
	}

	public preSelecionarEspectro(cartaId: string) {
		return this.enviar('PRE_SELECIONAR_ESPECTRO', { cartaId });
	}

	public votarEspectro(cartaId: string) {
		return this.enviar('VOTAR_ESPECTRO', { cartaId });
	}

	public escolherEspectro(cartaId: string) {
		return this.enviar('ESCOLHER_ESPECTRO', { cartaId });
	}

	public submeterDica(dica: string) {
		return this.enviar('SUBMETER_DICA', { dica });
	}

	private flushPendingSlider() {
		this.cancelPendingSliderTimer();
		const pending = this.pendingSliderPayload;
		this.pendingSliderPayload = null;
		if (!pending) return;

		const wirePayload: Record<string, any> = { posicao: pending.posicao };
		if (pending.areaPx2 !== undefined) wirePayload.areaPx2 = pending.areaPx2;
		if (pending.lado !== undefined) wirePayload.lado = pending.lado;
		if (pending.modo !== undefined) wirePayload.modo = pending.modo;

		if (pending.modo === 'rock') {
			this.lastSentDesenho = null;
		} else if (pending.desenho !== undefined) {
			const isDuplicateDraw = pending.desenho !== '' && pending.desenho === this.lastSentDesenho;
			if (!isDuplicateDraw) {
				wirePayload.desenho = pending.desenho;
			}
		}

		const sent = this.enviar('SLIDER_MOVER', wirePayload);
		if (sent && wirePayload.desenho !== undefined) {
			this.lastSentDesenho = wirePayload.desenho === '' ? null : wirePayload.desenho;
		}
	}

	/**
	 * Transmissão contínua do arrasto da balança/slider throttled por requestAnimationFrame
	 * e deduplicação do snapshot de desenho.
	 */
	public moverSlider(posicao: number, scaleData?: ScaleStreamData) {
		const prev = this.pendingSliderPayload;
		const cleanPos = Number.isFinite(posicao)
			? Math.max(0, Math.min(100, posicao))
			: (prev?.posicao ?? 50);
		const nextPayload: { posicao: number } & ScaleStreamData = {
			...(prev ?? {}),
			posicao: cleanPos
		};
		if (scaleData) {
			if (typeof scaleData.areaPx2 === 'number' && Number.isFinite(scaleData.areaPx2)) {
				nextPayload.areaPx2 = scaleData.areaPx2;
			}
			if (scaleData.lado === 'left' || scaleData.lado === 'right' || scaleData.lado === 'none') {
				nextPayload.lado = scaleData.lado;
			}
			if (scaleData.modo === 'draw' || scaleData.modo === 'rock') {
				nextPayload.modo = scaleData.modo;
			}
			if (nextPayload.modo === 'rock') {
				delete nextPayload.desenho;
			} else if (typeof scaleData.desenho === 'string') {
				if (scaleData.desenho === '') {
					nextPayload.desenho = '';
				} else {
					const cleanDesenho = sanitizeScaleDesenho(scaleData.desenho);
					if (cleanDesenho) {
						nextPayload.desenho = cleanDesenho;
					}
				}
			}
		}
		this.pendingSliderPayload = nextPayload;
		if (this.pendingSliderRaf !== null) return;

		const flush = () => this.flushPendingSlider();

		if (typeof requestAnimationFrame === 'function') {
			this.pendingSliderRaf = requestAnimationFrame(flush);
		} else {
			this.pendingSliderRaf = setTimeout(flush, 0) as unknown as number;
		}
	}

	public confirmarPalpite() {
		this.flushPendingSlider();
		return this.enviar('CONFIRMAR_PALPITE', {});
	}

	public revanche() {
		return this.enviar('REVANCHE', {});
	}

	private atualizarStatus(novoStatus: SocketStatus) {
		this.status = novoStatus;
		if (this.callbacks.onStatusChange) {
			this.callbacks.onStatusChange(novoStatus);
		}
	}

	public getStatus(): SocketStatus {
		return this.status;
	}
}
