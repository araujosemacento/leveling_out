/**
 * Motor Canônico Reativo: GameEngine
 * Orquestra o ciclo de vida da partida com arquitetura Input -> Update -> Render.
 * Desacoplado do DOM e do Svelte, permitindo testes headless com bun test.
 */

import {
	createConfirmSpectrumAction,
	createPreSelectSpectrumAction,
	createRematchAction,
	createSelectSpectrumAction,
	createSetPlayerAction,
	createStartMatchAction,
	createSubmitClueAction,
	createSubmitGuessAction,
	createSubmitPptAction,
	createSwitchTeamAction,
	createUpdateScaleAction,
	createUpdateSliderAction,
	createVoteSpectrumAction
} from './input';
import {
	getLobbyProjection,
	getPlayerRoleProjection,
	getPptProjection,
	getRevealProjection,
	getRoundSpectrumProjection,
	getScaleRoundProjection,
	getScoreBoardProjection,
	getSpectrumPickerProjection,
	getTubeProjection,
	getVictoryProjection,
	type LobbyProjection,
	type PlayerRoleProjection,
	type PptProjection,
	type RevealProjection,
	type ScaleRoundProjection,
	type ScoreBoardProjection,
	type SpectrumPickerProjection,
	type SpectrumProjection,
	type TubeProjection,
	type VictoryProjection
} from './render';
import { createInitialGameState, gameReducer } from './update';
import type {
	GameAction,
	GameState,
	LobbyTeamChoice,
	Player,
	PptMove,
	ScalePreviewPayload,
	SpectrumCard,
	SnapshotSalaProjetado,
	TeamId
} from './types';

export type StateListener = (state: GameState, action: GameAction) => void;

export class GameEngine {
	private state: GameState;
	private listeners: Set<StateListener> = new Set();

	constructor(salaCodigo: string, initialState?: Partial<GameState>) {
		this.state = {
			...createInitialGameState(salaCodigo),
			...initialState
		};
	}

	/**
	 * Obtém uma cópia imutável do estado atual.
	 */
	public getState(): Readonly<GameState> {
		return this.state;
	}

	/**
	 * Fase de Update Canônica:
	 * Processa a ação, atualiza o estado interno e notifica os observadores registrados.
	 */
	public dispatch(action: GameAction): Readonly<GameState> {
		this.state = gameReducer(this.state, action);
		this.notify(action);
		return this.state;
	}

	/**
	 * Registra um ouvinte para receber deltas de estado (Fase de Render).
	 * Retorna a função de cancelamento da inscrição.
	 */
	public subscribe(listener: StateListener): () => void {
		this.listeners.add(listener);
		return () => {
			this.listeners.delete(listener);
		};
	}

	private notify(action: GameAction): void {
		for (const listener of this.listeners) {
			try {
				listener(this.state, action);
			} catch (err) {
				console.error('[GameEngine] Erro no ouvinte de estado:', err);
			}
		}
	}

	// =========================================================================
	// Fase de Input: Normalização e Disparo de Intenções do Jogador
	// =========================================================================

	public setPlayer(id: string, nome: string, equipe: LobbyTeamChoice, isHost?: boolean): void {
		this.dispatch(createSetPlayerAction(id, nome, equipe, isHost));
	}

	public selectTeam(playerId: string, equipe: LobbyTeamChoice): void {
		this.dispatch(createSwitchTeamAction(playerId, equipe));
	}

	public startMatch(): void {
		this.dispatch(createStartMatchAction());
	}

	public submitPptMove(move: PptMove): void {
		this.dispatch(createSubmitPptAction(move));
	}

	public setMeuLancePpt(move: PptMove): void {
		this.dispatch({ type: 'SET_MEU_LANCE_PPT', payload: { move } });
	}

	public selectSpectrumCard(carta: SpectrumCard): void {
		this.dispatch(createSelectSpectrumAction(carta));
	}

	public preSelectSpectrum(cartaId: string): void {
		this.dispatch(createPreSelectSpectrumAction(cartaId));
	}

	public voteSpectrum(cartaId: string): void {
		this.dispatch(createVoteSpectrumAction(cartaId));
	}

	public confirmSpectrum(cartaId: string): void {
		this.dispatch(createConfirmSpectrumAction(cartaId));
	}

	public submitClue(dica: string): void {
		this.dispatch(createSubmitClueAction(dica));
	}

	public updateSliderPreview(palpite: number): void {
		this.dispatch(createUpdateSliderAction(palpite));
	}

	public updateScalePreview(payload: ScalePreviewPayload): void {
		this.dispatch(createUpdateScaleAction(payload));
	}

	public submitGuess(palpite: number): void {
		this.dispatch(createSubmitGuessAction(palpite));
	}

	public rematch(): void {
		this.dispatch(createRematchAction());
	}

	// =========================================================================
	// Fase de Update: Reconciliação Autoritativa de Rede (WebSocket Servidor Go)
	// =========================================================================

	public reconcileFullSync(payload: SnapshotSalaProjetado): void {
		this.dispatch({
			type: 'FULL_SYNC',
			payload
		});
	}

	public reconcilePptResolution(
		vencedor: TeamId | 'EMPATE',
		lances: Record<TeamId, PptMove>
	): void {
		this.dispatch({
			type: 'PPT_RESOLVIDO',
			payload: { vencedor, lances }
		});
	}

	public reconcileRoundReveal(payload: {
		metaReal: number;
		palpite: number;
		pontosGanhos: number;
		placarA: number;
		placarB: number;
		vencedorPartida?: TeamId | null;
	}): void {
		this.dispatch({
			type: 'RODADA_REVELADA',
			payload
		});
	}

	public reconcilePresence(jogadores: Player[]): void {
		this.dispatch({
			type: 'FULL_SYNC',
			payload: {
				jogadores: jogadores.map((j) => ({
					id: j.id,
					playerId: j.id,
					nome: j.nome,
					equipe: j.equipe,
					isOnline: j.isOnline,
					isHost: j.isHost
				}))
			}
		});
	}

	// =========================================================================
	// Fase de Render: Projeções Puras UI = f(State)
	// =========================================================================

	public getTubeProjection(playerId: string | null = this.state.meuJogadorId): TubeProjection {
		return getTubeProjection(this.state, playerId);
	}

	public getRoleProjection(
		playerId: string | null = this.state.meuJogadorId
	): PlayerRoleProjection {
		return getPlayerRoleProjection(this.state, playerId);
	}

	public getScoreBoardProjection(): ScoreBoardProjection {
		return getScoreBoardProjection(this.state);
	}

	public getSpectrumProjection(): SpectrumProjection {
		return getRoundSpectrumProjection(this.state);
	}

	public getLobbyProjection(playerId: string | null = this.state.meuJogadorId): LobbyProjection {
		return getLobbyProjection(this.state, playerId);
	}

	public getPptProjection(playerId: string | null = this.state.meuJogadorId): PptProjection {
		return getPptProjection(this.state, playerId);
	}

	public getSpectrumPickerProjection(
		playerId: string | null = this.state.meuJogadorId
	): SpectrumPickerProjection {
		return getSpectrumPickerProjection(this.state, playerId);
	}

	public getRevealProjection(playerId: string | null = this.state.meuJogadorId): RevealProjection {
		return getRevealProjection(this.state, playerId);
	}

	public getScaleRoundProjection(
		playerId: string | null = this.state.meuJogadorId
	): ScaleRoundProjection {
		return getScaleRoundProjection(this.state, playerId);
	}

	public getVictoryProjection(
		playerId: string | null = this.state.meuJogadorId
	): VictoryProjection {
		return getVictoryProjection(this.state, playerId);
	}
}
