import { describe, expect, test } from 'bun:test';
import { GameEngine } from '../../src/lib/engine';
import {
	areaToPercentInt,
	computeScoringZones,
	percentToSignedArea
} from '../../src/lib/engine/render/rock-area';
import {
	buildFullSyncPayload,
	createRoomActions,
	getRoomHeaderMeta,
	getRoomViewModel,
	type RoomActionContext
} from '../../src/routes/[sala]/room-helpers';

function makeSnapshot(fase: string) {
	return {
		codigo: 'SALA1',
		fase,
		hostId: 'p1',
		rodada: 2,
		equipeAtiva: 'A',
		placarA: 4,
		placarB: 2,
		jogadores: [
			{ playerId: 'p1', nome: 'Alice', equipe: 'A', papel: 'CODIFICADOR', isHost: true },
			{ playerId: 'p2', nome: 'Bruno', equipe: 'A', papel: 'PALPITEIRO' },
			{ id: 'p3', nome: 'Carla', equipe: 'B', papel: 'ESPECTADOR' },
			{ playerId: 'p4', nome: 'Diego', equipe: 'B', papel: 'ESPECTADOR' }
		],
		ppt: {
			estado: 'CONTAGEM',
			prazo: '2026-12-09T02:00:00Z',
			revelacaoEm: '2026-12-09T02:00:03Z',
			representanteA: 'p1',
			representanteB: 'p3'
		},
		cartasOpcoes: [
			{ id: 'c1', esquerda: 'Frio', direita: 'Quente' },
			{ id: 'c2', esquerda: 'Leve', direita: 'Pesado' }
		],
		rodadaAtiva: {
			numero: 2,
			equipe: 'A',
			codificadorId: 'p1',
			palpiteiroId: 'p2',
			liderRodadaId: 'p1',
			espectroEsquerda: 'Frio',
			espectroDireita: 'Quente',
			dica: 'Chá morno',
			metaOculta: 75,
			metaAreaPx2: 718.345,
			palpite: 63,
			palpiteAreaPx2: 718.345,
			palpiteLado: 'right',
			palpiteModo: 'rock',
			prazoEspectro: '2026-12-09T02:01:00Z',
			transicaoEm: '2026-12-09T02:02:00Z'
		}
	};
}

describe('Room Helpers (room-helpers.ts)', () => {
	test('buildFullSyncPayload aplica pendingTeamTarget apenas em LOBBY e faz fallback de j.id', () => {
		const lobbySnap = makeSnapshot('LOBBY');
		const lobbyPayload = buildFullSyncPayload(lobbySnap, 'p3', 'A');
		expect(lobbyPayload.jogadores).toHaveLength(4);
		expect(lobbyPayload.jogadores?.[2]).toMatchObject({
			id: 'p3',
			playerId: 'p3',
			equipe: 'A'
		});

		const pptSnap = makeSnapshot('PPT_DISPUTA');
		const pptPayload = buildFullSyncPayload(pptSnap, 'p3', 'A');
		expect(pptPayload.jogadores?.[2]).toMatchObject({
			id: 'p3',
			playerId: 'p3',
			equipe: 'B'
		});
	});

	test('getRoomViewModel calcula apenas a projeção da fase ativa e preserva isHost e totalJogadores', () => {
		const engine = new GameEngine('SALA1');

		engine.reconcileFullSync(buildFullSyncPayload(makeSnapshot('LOBBY'), 'p1', null));
		const vmLobby = getRoomViewModel(engine, engine.getState(), 'p1');
		expect(vmLobby.lobby).not.toBeNull();
		expect(vmLobby.ppt).toBeNull();
		expect(vmLobby.spectrumPicker).toBeNull();
		expect(vmLobby.scaleRound).toBeNull();
		expect(vmLobby.reveal).toBeNull();
		expect(vmLobby.isHost).toBe(true);
		expect(vmLobby.totalJogadores).toBe(4);

		engine.reconcileFullSync(buildFullSyncPayload(makeSnapshot('RODADA_PALPITE'), 'p2', null));
		const vmGuess = getRoomViewModel(engine, engine.getState(), 'p1');
		expect(vmGuess.lobby).toBeNull();
		expect(vmGuess.ppt).toBeNull();
		expect(vmGuess.spectrumPicker).toBeNull();
		expect(vmGuess.scaleRound).not.toBeNull();
		expect(vmGuess.reveal).toBeNull();
		expect(vmGuess.isHost).toBe(true);
		expect(vmGuess.totalJogadores).toBe(4);
		expect(vmGuess.headerMeta.subtitle).toBe('Rodada 2 : Palpite');

		engine.reconcileFullSync(buildFullSyncPayload(makeSnapshot('RODADA_REVELACAO'), 'p2', null));
		const vmReveal = getRoomViewModel(engine, engine.getState(), 'p2');
		expect(vmReveal.scaleRound).toBeNull();
		expect(vmReveal.reveal).not.toBeNull();
		expect(vmReveal.victory).toBeNull();
		expect(vmReveal.headerMeta.countdownIso).toBe('2026-12-09T02:02:00Z');

		const victorySnap = {
			...makeSnapshot('VITORIA'),
			placarA: 10,
			placarB: 6,
			vencedor: 'A',
			motivoFim: 'VITORIA'
		};
		engine.reconcileFullSync(buildFullSyncPayload(victorySnap, 'p1', null));
		const vmVictory = getRoomViewModel(engine, engine.getState(), 'p1');
		expect(vmVictory.emFaseVitoria).toBe(true);
		expect(vmVictory.victory).not.toBeNull();
		expect(vmVictory.victory?.vencedorEquipe).toBe('A');
		expect(vmVictory.victory?.placarA).toBe(10);
		expect(vmVictory.victory?.podePedirRevanche).toBe(true);
		expect(vmVictory.reveal).toBeNull();
	});

	test('getRoomHeaderMeta projeta subtítulos e prazos por fase', () => {
		const engine = new GameEngine('SALA1');
		engine.reconcileFullSync(buildFullSyncPayload(makeSnapshot('PPT_DISPUTA'), 'p1', null));
		const ppt = engine.getPptProjection('p1');
		expect(getRoomHeaderMeta('PPT_DISPUTA', 1, ppt, null, null)).toEqual({
			subtitle: 'Iniciativa',
			countdownIso: '2026-12-09T02:00:03Z'
		});

		engine.reconcileFullSync(buildFullSyncPayload(makeSnapshot('ESCOLHA_ESPECTRO'), 'p1', null));
		const picker = engine.getSpectrumPickerProjection('p1');
		expect(getRoomHeaderMeta('ESCOLHA_ESPECTRO', 2, null, picker, null)).toEqual({
			subtitle: 'Rodada 2',
			countdownIso: '2026-12-09T02:01:00Z'
		});

		expect(getRoomHeaderMeta('VITORIA', 5, null, null, null)).toEqual({
			subtitle: 'Resultado Final',
			countdownIso: null
		});
	});

	test('createRoomActions aplica guardas de permissão e sanitiza dica no limite da ação', () => {
		const calls: Array<{ method: string; args: unknown[] }> = [];
		const mockEngine = {
			setMeuLancePpt: (m: string) => calls.push({ method: 'engine.setMeuLancePpt', args: [m] }),
			preSelectSpectrum: (id: string) =>
				calls.push({ method: 'engine.preSelectSpectrum', args: [id] }),
			voteSpectrum: (id: string) => calls.push({ method: 'engine.voteSpectrum', args: [id] }),
			updateScalePreview: (p: unknown) =>
				calls.push({ method: 'engine.updateScalePreview', args: [p] })
		};
		const mockSocket = {
			desfazerPartida: () => calls.push({ method: 'socket.desfazerPartida', args: [] }),
			lancePpt: (m: string) => calls.push({ method: 'socket.lancePpt', args: [m] }),
			preSelecionarEspectro: (id: string) =>
				calls.push({ method: 'socket.preSelecionarEspectro', args: [id] }),
			votarEspectro: (id: string) => calls.push({ method: 'socket.votarEspectro', args: [id] }),
			escolherEspectro: (id: string) =>
				calls.push({ method: 'socket.escolherEspectro', args: [id] }),
			submeterDica: (d: string) => calls.push({ method: 'socket.submeterDica', args: [d] }),
			moverSlider: (pos: number, scale: unknown) =>
				calls.push({ method: 'socket.moverSlider', args: [pos, scale] }),
			confirmarPalpite: () => calls.push({ method: 'socket.confirmarPalpite', args: [] }),
			revanche: () => calls.push({ method: 'socket.revanche', args: [] })
		};

		let ctx: RoomActionContext = {
			isConnected: false,
			isHost: true,
			fase: 'RODADA_DICA',
			engine: mockEngine as unknown as GameEngine,
			socket: mockSocket as unknown as RoomActionContext['socket'],
			ppt: null,
			spectrumPicker: null,
			scaleRound: {
				podeDigitarDica: true,
				podeManipularBalanca: true
			} as unknown as RoomActionContext['scaleRound']
		};

		const actions = createRoomActions(() => ctx);

		// Desconectado não dispara nada
		actions.submitClue('<b>Teste</b>');
		actions.abortMatch();
		expect(calls).toHaveLength(0);

		// Conectado: submitClue sanitiza HTML/espaços e bloqueia dica vazia após sanitização
		ctx = { ...ctx, isConnected: true };
		actions.submitClue('<script>   </script>');
		expect(calls).toHaveLength(0);

		actions.submitClue('  <b>Café   expresso</b>\nforte  ');
		expect(calls).toEqual([{ method: 'socket.submeterDica', args: ['Café expresso forte'] }]);

		// updateScale + confirmGuess exigem podeManipularBalanca
		calls.length = 0;
		const payload = {
			posicao: 63,
			areaPx2: 718.345,
			lado: 'right' as const,
			modo: 'rock' as const
		};
		actions.updateScale(payload);
		actions.confirmGuess();
		expect(calls).toEqual([
			{ method: 'engine.updateScalePreview', args: [payload] },
			{ method: 'socket.moverSlider', args: [63, payload] },
			{ method: 'socket.confirmarPalpite', args: [] }
		]);

		// abortMatch bloqueado no LOBBY e liberado fora do LOBBY para host
		calls.length = 0;
		ctx = { ...ctx, fase: 'LOBBY' };
		actions.abortMatch();
		expect(calls).toHaveLength(0);

		ctx = { ...ctx, fase: 'RODADA_PALPITE' };
		actions.abortMatch();
		expect(calls).toEqual([{ method: 'socket.desfazerPartida', args: [] }]);

		// requestRematch bloqueado fora de VITORIA ou quando podePedirRevanche === false
		calls.length = 0;
		actions.requestRematch();
		expect(calls).toHaveLength(0);

		ctx = {
			...ctx,
			fase: 'VITORIA',
			victory: { podePedirRevanche: false } as unknown as RoomActionContext['victory']
		};
		actions.requestRematch();
		expect(calls).toHaveLength(0);

		ctx = {
			...ctx,
			fase: 'VITORIA',
			victory: { podePedirRevanche: true } as unknown as RoomActionContext['victory']
		};
		actions.requestRematch();
		expect(calls).toEqual([{ method: 'socket.revanche', args: [] }]);
	});

	test('alinhamento de pontuação inteira mantém palpites +4 Na Mosca dentro da faixa ±2%', () => {
		const cases = [
			{ metaCont: 37.5, palpiteCont: 34.6 },
			{ metaCont: 62.5, palpiteCont: 65.4 }
		];
		for (const c of cases) {
			const metaInt = areaToPercentInt(percentToSignedArea(c.metaCont));
			const palpiteInt = areaToPercentInt(percentToSignedArea(c.palpiteCont));
			expect(Math.abs(metaInt - palpiteInt)).toBeLessThanOrEqual(2);
			const bullseye = computeScoringZones(metaInt).find((z) => z.tier === 'NA_MOSCA')!;
			expect(palpiteInt).toBeGreaterThanOrEqual(bullseye.startPct);
			expect(palpiteInt).toBeLessThanOrEqual(bullseye.endPct);
		}
	});
});
