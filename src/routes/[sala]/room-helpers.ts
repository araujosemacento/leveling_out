import { sanitizeClue } from '$lib/engine/input/sanitize';
import type {
	GameEngine,
	GameState,
	LobbyProjection,
	LobbyTeamChoice,
	PptMove,
	PptProjection,
	RevealProjection,
	ScalePreviewPayload,
	ScaleRoundProjection,
	SnapshotSalaProjetado,
	SpectrumPickerProjection,
	VictoryProjection
} from '$lib/engine';
import type { GameSocket } from '$lib/network/game-socket';

export const SESSION_KEYS = [
	'leveling_roomCode',
	'leveling_playerId',
	'leveling_sessionToken',
	'leveling_playerName'
] as const;

export function clearRoomSession(motivoAlerta?: string): void {
	if (typeof window === 'undefined') return;
	for (const key of SESSION_KEYS) window.sessionStorage.removeItem(key);
	if (motivoAlerta) window.sessionStorage.setItem('leveling_alerta_global', motivoAlerta);
}

export function loadRoomSession() {
	return {
		roomCode: window.sessionStorage.getItem('leveling_roomCode'),
		playerId: window.sessionStorage.getItem('leveling_playerId'),
		token: window.sessionStorage.getItem('leveling_sessionToken'),
		name: window.sessionStorage.getItem('leveling_playerName')
	};
}

export function saveRoomSession(roomCode: string, id: string, token: string, nome: string): void {
	window.sessionStorage.setItem('leveling_roomCode', roomCode);
	window.sessionStorage.setItem('leveling_playerId', id);
	window.sessionStorage.setItem('leveling_sessionToken', token);
	window.sessionStorage.setItem('leveling_playerName', nome);
}

export async function copyCurrentUrl(): Promise<string | null> {
	if (typeof navigator === 'undefined' || !navigator.clipboard?.writeText) {
		return 'Copie o endereço pela barra do navegador.';
	}
	try {
		await navigator.clipboard.writeText(window.location.href);
		return null;
	} catch (e) {
		console.error('Falha ao copiar link:', e);
		return 'Não foi possível copiar o link.';
	}
}

const ROUND_PHASE_LABELS: Record<string, string> = {
	ESCOLHA_CARTA: 'Espectro',
	ESCOLHA_ESPECTRO: 'Espectro',
	RODADA_DICA: 'Dica',
	RODADA_PALPITE: 'Palpite',
	RODADA_REVELACAO: 'Revelação'
};

export function isPptPhase(fase: string | undefined): boolean {
	return fase === 'PPT_DISPUTA' || fase === 'PPT_RESULTADO' || fase === 'INICIATIVA';
}

export function isSpectrumPhase(fase: string | undefined): boolean {
	return fase === 'ESCOLHA_CARTA' || fase === 'ESCOLHA_ESPECTRO';
}

export function isRevealPhase(fase: string | undefined): boolean {
	return fase === 'RODADA_REVELACAO' || fase === 'REVELACAO';
}

export function isRoomEntryBlockedError(msg: string): boolean {
	return /lotação máxima|4 jogadores|cheia|já está em andamento/i.test(msg);
}

export function getModerationMessages(
	acao: 'kick' | 'ban',
	alvoNome: string
): { confirmText: string; noticeText: string } {
	return acao === 'kick'
		? {
				confirmText: `Expulsar "${alvoNome}" da sala?`,
				noticeText: `"${alvoNome}" foi expulso da sala.`
			}
		: {
				confirmText: `Banir "${alvoNome}" da sala? O dispositivo será bloqueado nesta partida.`,
				noticeText: `"${alvoNome}" foi banido desta sala.`
			};
}

export function getActivePartnerName(state: GameState | null): string {
	if (!state) return 'Parceiro';
	const liderId = state.rodadaAtual.liderRodadaId;
	const equipeAtiva = state.equipeAtiva;
	const membros = state.equipes[equipeAtiva]?.membros ?? [];
	const parceiro = membros.find((m) => m.id !== liderId);
	return parceiro?.nome || 'Parceiro';
}

export function getRoomHeaderMeta(
	fase: string | undefined,
	rodadaNumero: number | undefined,
	ppt: PptProjection | null,
	spectrumPicker: SpectrumPickerProjection | null,
	reveal: RevealProjection | null = null
): { subtitle?: string; countdownIso: string | null } {
	if (isPptPhase(fase)) {
		return {
			subtitle: ppt?.subfase === 'RESULTADO' ? 'Iniciativa : Resultado' : 'Iniciativa',
			countdownIso:
				ppt?.subfase === 'CONTAGEM'
					? ppt.revelacaoEmIso
					: ppt?.subfase === 'ESCOLHA'
						? ppt.prazoIso
						: null
		};
	}
	if (isSpectrumPhase(fase)) {
		return {
			subtitle: `Rodada ${rodadaNumero || 1}`,
			countdownIso: spectrumPicker?.prazoIso ?? null
		};
	}
	if (fase === 'RODADA_DICA' || fase === 'RODADA_PALPITE' || isRevealPhase(fase)) {
		return {
			subtitle: getPhaseLabel(fase, rodadaNumero),
			countdownIso: isRevealPhase(fase) ? (reveal?.transicaoEmIso ?? null) : null
		};
	}
	if (fase === 'VITORIA') {
		return { subtitle: 'Resultado Final', countdownIso: null };
	}
	return { subtitle: undefined, countdownIso: null };
}

export function getPhaseLabel(fase: string | undefined, rodadaNumero: number | undefined): string {
	if (isPptPhase(fase)) return 'Iniciativa';
	if (fase === 'VITORIA') return 'Resultado Final';
	const normalized = isRevealPhase(fase) ? 'RODADA_REVELACAO' : fase;
	const roundName = normalized ? ROUND_PHASE_LABELS[normalized] : undefined;
	return roundName ? `Rodada ${rodadaNumero || 1} : ${roundName}` : 'Lobby';
}

export function getTeamSwitchError(
	targetEquipe: LobbyTeamChoice,
	lobby: LobbyProjection | null
): string | null {
	if (targetEquipe === 'A' && !lobby?.podeEscolherPato) {
		return 'A Equipe Pato já atingiu o limite de 2 integrantes.';
	}
	if (targetEquipe === 'B' && !lobby?.podeEscolherGanso) {
		return 'A Equipe Ganso já atingiu o limite de 2 integrantes.';
	}
	return null;
}

export function getRoomViewModel(
	engine: GameEngine | null,
	gameState: GameState | null,
	localPlayerId: string
) {
	const ready = Boolean(engine && gameState);
	const fase = gameState?.fase;
	const rodada = gameState?.rodadaAtual?.numero;
	const emFasePpt = isPptPhase(fase);
	const emFaseEspectro = isSpectrumPhase(fase);
	const emFaseRevelacao = isRevealPhase(fase);
	const emFaseEscala = fase === 'RODADA_DICA' || fase === 'RODADA_PALPITE';
	const emFaseVitoria = fase === 'VITORIA';

	const lobby = ready && fase === 'LOBBY' ? engine!.getLobbyProjection(localPlayerId) : null;
	const ppt = ready && emFasePpt ? engine!.getPptProjection(localPlayerId) : null;
	const spectrumPicker =
		ready && emFaseEspectro ? engine!.getSpectrumPickerProjection(localPlayerId) : null;
	const scaleRound = ready && emFaseEscala ? engine!.getScaleRoundProjection(localPlayerId) : null;
	const reveal = ready && emFaseRevelacao ? engine!.getRevealProjection(localPlayerId) : null;
	const victory = ready && emFaseVitoria ? engine!.getVictoryProjection(localPlayerId) : null;

	const allPlayers = gameState
		? [
				...gameState.equipes.A.membros,
				...gameState.equipes.B.membros,
				...(gameState.jogadoresAleatorios || [])
			]
		: [];
	const me = localPlayerId ? allPlayers.find((j) => j.id === localPlayerId) : undefined;
	const isHost =
		lobby?.isHost ??
		Boolean(
			me?.isHost ||
			(gameState?.hostId && localPlayerId && gameState.hostId === localPlayerId) ||
			(!gameState?.hostId && allPlayers.length > 0 && allPlayers[0].id === localPlayerId)
		);

	return {
		lobby,
		ppt,
		spectrumPicker,
		scaleRound,
		reveal,
		victory,
		isHost,
		totalJogadores: lobby?.totalJogadores ?? allPlayers.length,
		emFasePpt,
		emFaseEspectro,
		emFaseRevelacao,
		emFaseVitoria,
		mostrarMarcasAgua: fase === 'LOBBY' || emFasePpt || emFaseVitoria,
		parceiroAtivoNome: emFaseEspectro ? getActivePartnerName(gameState) : 'Parceiro',
		headerMeta: getRoomHeaderMeta(fase, rodada, ppt, spectrumPicker, reveal),
		phaseLabel: getPhaseLabel(fase, rodada)
	};
}

export interface RoomActionContext {
	isConnected: boolean;
	isHost: boolean;
	fase: string | undefined;
	engine: GameEngine | null;
	socket: GameSocket | null;
	ppt: PptProjection | null;
	spectrumPicker: SpectrumPickerProjection | null;
	scaleRound: ScaleRoundProjection | null;
	victory?: VictoryProjection | null;
}

export function createRoomActions(getCtx: () => RoomActionContext) {
	const run = (
		predicate: (ctx: RoomActionContext) => boolean | undefined,
		fn: (ctx: RoomActionContext) => void
	) => {
		const ctx = getCtx();
		if (ctx.isConnected && predicate(ctx)) fn(ctx);
	};
	return {
		abortMatch: () =>
			run(
				(c) => c.isHost && c.fase !== 'LOBBY',
				(c) => c.socket?.desfazerPartida()
			),
		sendPpt: (move: PptMove) =>
			run(
				(c) => c.ppt?.podeEscolherLance,
				(c) => {
					c.engine?.setMeuLancePpt(move);
					c.socket?.lancePpt(move);
				}
			),
		preSelectSpectrum: (id: string) =>
			run(
				(c) => c.spectrumPicker?.souLider,
				(c) => {
					c.engine?.preSelectSpectrum(id);
					c.socket?.preSelecionarEspectro(id);
				}
			),
		voteSpectrum: (id: string) =>
			run(
				(c) => c.spectrumPicker?.souParceiroVotante,
				(c) => {
					c.engine?.voteSpectrum(id);
					c.socket?.votarEspectro(id);
				}
			),
		confirmSpectrum: (id: string) =>
			run(
				(c) => c.spectrumPicker?.podeConfirmar,
				(c) => c.socket?.escolherEspectro(id)
			),
		submitClue: (dica: string) =>
			run(
				(c) => c.scaleRound?.podeDigitarDica,
				(c) => {
					const clean = sanitizeClue(dica);
					if (clean.length > 0) c.socket?.submeterDica(clean);
				}
			),
		updateScale: (payload: ScalePreviewPayload) =>
			run(
				(c) => c.scaleRound?.podeManipularBalanca,
				(c) => {
					c.engine?.updateScalePreview(payload);
					c.socket?.moverSlider(payload.posicao, payload);
				}
			),
		confirmGuess: () =>
			run(
				(c) => c.scaleRound?.podeManipularBalanca,
				(c) => c.socket?.confirmarPalpite()
			),
		requestRematch: () =>
			run(
				(c) => c.fase === 'VITORIA' && Boolean(c.victory?.podePedirRevanche),
				(c) => c.socket?.revanche()
			)
	};
}

export function buildFullSyncPayload(
	snap: any,
	localPlayerId: string,
	pendingTeamTarget: LobbyTeamChoice | null
): SnapshotSalaProjetado {
	const fase = snap.fase || 'LOBBY';
	const canOverridePendingTeam = fase === 'LOBBY' && Boolean(pendingTeamTarget);
	return {
		codigo: snap.codigo,
		fase,
		hostId: snap.hostId || null,
		rodada: snap.rodada || 1,
		equipeAtiva: snap.equipeAtiva || 'A',
		placarA: snap.placarA || 0,
		placarB: snap.placarB || 0,
		vencedor: snap.vencedor || null,
		motivoFim: snap.motivoFim || null,
		ppt: snap.ppt,
		rodadaAtiva: snap.rodadaAtiva,
		cartasOpcoes: snap.cartasOpcoes || snap.cartasEspectroOpcoes,
		historico: snap.historico,
		jogadores: (snap.jogadores || []).map((j: any) => {
			const playerId = j.playerId || j.id;
			return {
				id: playerId,
				playerId,
				nome: j.nome,
				equipe:
					canOverridePendingTeam && playerId === localPlayerId
						? pendingTeamTarget!
						: j.equipe || 'ALEATORIO',
				papel: j.papel || 'ESPECTADOR',
				isHost: j.isHost || false,
				isOnline: j.isOnline ?? true
			};
		})
	};
}
