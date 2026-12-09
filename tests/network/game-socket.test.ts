import { beforeEach, describe, expect, it, mock } from 'bun:test';
import { GameSocket, type ScaleStreamData } from '../../src/lib/network/game-socket';

describe('GameSocket', () => {
	let socket: GameSocket;
	let mockWs: any;

	beforeEach(() => {
		mockWs = {
			send: mock(() => {}),
			close: mock(() => {}),
			readyState: 1, // OPEN
			onopen: null,
			onmessage: null,
			onclose: null,
			onerror: null
		};

		const wsConstructor = mock(function () {
			return mockWs;
		});
		(wsConstructor as any).OPEN = 1;
		(wsConstructor as any).CLOSED = 3;

		// Mock do ambiente do browser
		(globalThis as any).window = globalThis;
		(globalThis as any).WebSocket = wsConstructor;
	});

	it('deve inicializar com status DESCONECTADO', () => {
		socket = new GameSocket({}, { backendUrl: 'http://localhost:8090' });
		expect(socket.getStatus()).toBe('DESCONECTADO');
	});

	it('deve formatar query parameters e atualizar status ao conectar', () => {
		let currentStatus = '';
		socket = new GameSocket(
			{
				onStatusChange: (s) => (currentStatus = s)
			},
			{ backendUrl: 'http://localhost:8090' }
		);

		socket.conectar('sala-teste', 'p_123', 'tok_abc', 'Melo');

		expect((globalThis as any).WebSocket).toHaveBeenCalledTimes(1);
		const calledUrl = ((globalThis as any).WebSocket as any).mock.calls[0][0];
		expect(calledUrl).toContain('sala-teste');
		expect(calledUrl).toContain('player_id=p_123');
		expect(calledUrl).toContain('token=tok_abc');
		expect(calledUrl).toContain('nome=Melo');
		expect(currentStatus).toBe('CONECTANDO');
	});

	it('deve despachar comandos JSON quando aberto', () => {
		socket = new GameSocket({}, { backendUrl: 'http://localhost:8090' });
		socket.conectar('sala-teste', 'p_123');

		// Simula abertura do socket
		if (mockWs.onopen) mockWs.onopen();

		socket.escolherEquipe('A');
		expect(mockWs.send).toHaveBeenCalledWith(
			JSON.stringify({ tipo: 'ESCOLHER_EQUIPE', payload: { equipe: 'A' } })
		);

		socket.lancePpt('pedra');
		expect(mockWs.send).toHaveBeenCalledWith(
			JSON.stringify({ tipo: 'LANCE_PPT', payload: { lance: 'pedra' } })
		);
	});

	it('deve notificar callbacks em mensagens BEM_VINDO e SYNC', () => {
		let welcomeData: any = null;
		let syncData: any = null;

		socket = new GameSocket(
			{
				onWelcome: (d) => (welcomeData = d),
				onSync: (d) => (syncData = d)
			},
			{ backendUrl: 'http://localhost:8090' }
		);

		socket.conectar('sala-teste', 'p_123');
		if (mockWs.onopen) mockWs.onopen();

		// Simula recebimento de BEM_VINDO
		if (mockWs.onmessage) {
			mockWs.onmessage({
				data: JSON.stringify({
					tipo: 'BEM_VINDO',
					payload: { playerId: 'p_123', sessionToken: 'tok_novo', isHost: true }
				})
			});
		}
		expect(welcomeData).toEqual({ playerId: 'p_123', sessionToken: 'tok_novo', isHost: true });

		// Simula recebimento de SYNC
		if (mockWs.onmessage) {
			mockWs.onmessage({
				data: JSON.stringify({
					tipo: 'SYNC',
					payload: { fase: 'INICIATIVA', rodada: 1 }
				})
			});
		}
		expect(syncData).toEqual({ fase: 'INICIATIVA', rodada: 1 });
	});

	it('deve repassar scaleData em onSliderStream mantendo compatibilidade com 1 argumento', () => {
		let posOnly = 0;
		let receivedScale: ScaleStreamData | undefined;

		socket = new GameSocket(
			{
				onSliderStream: (pos, scale) => {
					posOnly = pos;
					receivedScale = scale;
				}
			},
			{ backendUrl: 'http://localhost:8090' }
		);

		socket.conectar('sala-teste', 'p_123');
		if (mockWs.onopen) mockWs.onopen();

		if (mockWs.onmessage) {
			mockWs.onmessage({
				data: JSON.stringify({
					tipo: 'SLIDER_STREAM',
					payload: {
						posicao: 62.5,
						areaPx2: 718.345,
						lado: 'right',
						modo: 'draw',
						desenho: 'data:image/png;base64,AAA'
					}
				})
			});
		}

		expect(posOnly).toBe(62.5);
		expect(receivedScale).toEqual({
			areaPx2: 718.345,
			lado: 'right',
			modo: 'draw',
			desenho: 'data:image/png;base64,AAA'
		});
	});

	it('deve agrupar moverSlider por frame e deduplicar desenho repetido entre frames', async () => {
		const originalRaf = (globalThis as any).requestAnimationFrame;
		const originalCancelRaf = (globalThis as any).cancelAnimationFrame;
		let rafQueue: Array<() => void> = [];
		(globalThis as any).requestAnimationFrame = (cb: () => void) => {
			rafQueue.push(cb);
			return rafQueue.length;
		};
		(globalThis as any).cancelAnimationFrame = () => {
			rafQueue = [];
		};

		try {
			socket = new GameSocket({}, { backendUrl: 'http://localhost:8090' });
			socket.conectar('sala-teste', 'p_123');
			if (mockWs.onopen) mockWs.onopen();

			// Múltiplas chamadas no mesmo frame: preserva desenho na última posição
			socket.moverSlider(55, {
				areaPx2: 200,
				lado: 'right',
				modo: 'draw',
				desenho: 'data:image/png;base64,DES1'
			});
			socket.moverSlider(62.5, {
				areaPx2: 718.345,
				lado: 'right',
				modo: 'draw'
			});

			expect(mockWs.send).toHaveBeenCalledTimes(0);
			expect(rafQueue).toHaveLength(1);
			rafQueue.shift()?.();

			expect(mockWs.send).toHaveBeenCalledTimes(1);
			expect(JSON.parse(mockWs.send.mock.calls[0][0])).toEqual({
				tipo: 'SLIDER_MOVER',
				payload: {
					posicao: 62.5,
					areaPx2: 718.345,
					lado: 'right',
					modo: 'draw',
					desenho: 'data:image/png;base64,DES1'
				}
			});

			// Segundo frame com o mesmo desenho: omite desenho para poupar banda
			socket.moverSlider(65, {
				areaPx2: 862.014,
				lado: 'right',
				modo: 'draw',
				desenho: 'data:image/png;base64,DES1'
			});
			rafQueue.shift()?.();

			expect(mockWs.send).toHaveBeenCalledTimes(2);
			expect(JSON.parse(mockWs.send.mock.calls[1][0])).toEqual({
				tipo: 'SLIDER_MOVER',
				payload: {
					posicao: 65,
					areaPx2: 862.014,
					lado: 'right',
					modo: 'draw'
				}
			});

			// Novo desenho volta a ser enviado
			socket.moverSlider(40, {
				areaPx2: -574.676,
				lado: 'left',
				modo: 'draw',
				desenho: 'data:image/png;base64,DES2'
			});
			rafQueue.shift()?.();

			expect(mockWs.send).toHaveBeenCalledTimes(3);
			expect(JSON.parse(mockWs.send.mock.calls[2][0]).payload.desenho).toBe(
				'data:image/png;base64,DES2'
			);
		} finally {
			(globalThis as any).requestAnimationFrame = originalRaf;
			(globalThis as any).cancelAnimationFrame = originalCancelRaf;
		}
	});

	it('deve fazer flush de pendingSliderPayload ao chamar confirmarPalpite e preservar scaleData no mesmo frame', () => {
		const originalRaf = (globalThis as any).requestAnimationFrame;
		const originalCancelRaf = (globalThis as any).cancelAnimationFrame;
		let rafQueue: Array<() => void> = [];
		let cancelCount = 0;
		(globalThis as any).requestAnimationFrame = (cb: () => void) => {
			rafQueue.push(cb);
			return rafQueue.length;
		};
		(globalThis as any).cancelAnimationFrame = () => {
			cancelCount += 1;
			rafQueue = [];
		};

		try {
			socket = new GameSocket({}, { backendUrl: 'http://localhost:8090' });
			socket.conectar('sala-teste', 'p_123');
			if (mockWs.onopen) mockWs.onopen();

			socket.moverSlider(62.5, {
				areaPx2: 718.345,
				lado: 'right',
				modo: 'draw',
				desenho: 'data:image/png;base64,DES1'
			});
			// Chamada subsequente no mesmo frame sem scaleData preserva campos enfileirados
			socket.moverSlider(64);

			expect(mockWs.send).toHaveBeenCalledTimes(0);
			socket.confirmarPalpite();

			expect(cancelCount).toBe(1);
			expect(rafQueue).toHaveLength(0);
			expect(mockWs.send).toHaveBeenCalledTimes(2);
			expect(JSON.parse(mockWs.send.mock.calls[0][0])).toEqual({
				tipo: 'SLIDER_MOVER',
				payload: {
					posicao: 64,
					areaPx2: 718.345,
					lado: 'right',
					modo: 'draw',
					desenho: 'data:image/png;base64,DES1'
				}
			});
			expect(JSON.parse(mockWs.send.mock.calls[1][0])).toEqual({
				tipo: 'CONFIRMAR_PALPITE',
				payload: {}
			});
		} finally {
			(globalThis as any).requestAnimationFrame = originalRaf;
			(globalThis as any).cancelAnimationFrame = originalCancelRaf;
		}
	});

	it('deve rejeitar desenho inválido e areaPx2 não finito em SLIDER_STREAM', () => {
		let receivedScale: ScaleStreamData | undefined = { modo: 'rock' };
		socket = new GameSocket(
			{
				onSliderStream: (_pos, scale) => {
					receivedScale = scale;
				}
			},
			{ backendUrl: 'http://localhost:8090' }
		);

		socket.conectar('sala-teste', 'p_123');
		if (mockWs.onopen) mockWs.onopen();

		if (mockWs.onmessage) {
			mockWs.onmessage({
				data: JSON.stringify({
					tipo: 'SLIDER_STREAM',
					payload: {
						posicao: 50,
						areaPx2: null,
						desenho: '<script>alert(1)</script>'
					}
				})
			});
		}
		expect(receivedScale).toBeUndefined();
	});
});
