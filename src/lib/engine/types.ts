/**
 * Tipos e Contratos Canônicos do Jogo Leveling Out
 * Define fases, modelos de estado e ações de jogo tipadas via discriminated unions.
 */

export type GamePhase =
	| 'LOBBY'
	| 'PPT_DISPUTA'
	| 'PPT_RESULTADO'
	| 'ESCOLHA_CARTA'
	| 'RODADA_DICA'
	| 'RODADA_PALPITE'
	| 'RODADA_REVELACAO'
	| 'VITORIA';

export type TeamId = 'A' | 'B';

export type LobbyTeamChoice = 'A' | 'B' | 'ALEATORIO';

export type PlayerRole = 'CODIFICADOR' | 'PALPITEIRO' | 'ESPECTADOR';

export type PptMove = 'pedra' | 'papel' | 'tesoura';

export type PptResult = 'VITÓRIA' | 'DERROTA' | 'EMPATE';

export interface SpectrumCard {
	id: string;
	left?: string;
	right?: string;
	esquerda?: string;
	direita?: string;
	categoria?: string;
}

export type ScoreTier = 'NA_MOSCA' | 'MUITO_PERTO' | 'PERTO' | 'ERRO';

export type RockSide = 'left' | 'right' | 'none';

export type ScaleMode = 'draw' | 'rock';

export interface ScalePreviewPayload {
	posicao: number;
	areaPx2?: number;
	lado?: RockSide;
	modo?: ScaleMode;
	desenho?: string;
}

export interface ScoreResult {
	points: number;
	diff: number;
	tier: ScoreTier;
	label: string;
}

export interface RoundHistoryEntry {
	numero: number;
	equipe: TeamId;
	codificadorId: string;
	palpiteiroId: string;
	espectroEsquerda: string;
	espectroDireita: string;
	metaOculta: number;
	metaAreaPx2?: number;
	palpite: number;
	palpiteAreaPx2?: number;
	dica: string;
	pontos: number;
	tier: ScoreTier;
	diff: number;
	duracaoSegundos: number;
}

export interface Player {
	id: string;
	nome: string;
	equipe: LobbyTeamChoice;
	isOnline: boolean;
	isHost?: boolean;
	lastSeen?: string;
}

export interface TeamState {
	id: TeamId;
	nome: string;
	pontos: number;
	membros: Player[];
}

export interface RoundState {
	numero: number;
	equipeAtiva: TeamId;
	codificadorId: string | null;
	palpiteiroId: string | null;
	liderRodadaId?: string | null;
	cartaSelecionadaId?: string | null;
	votoParceiroCartaId?: string | null;
	prazoEspectro?: string | null;
	carta: SpectrumCard | null;
	/**
	 * Meta secreta em porcentagem [0, 100].
	 * Princípio Zero Trust: permanece estritamente null para não-codificadores
	 * até o evento autoritativo de revelação do servidor.
	 */
	metaOculta: number | null;
	metaAreaPx2?: number | null;
	dica: string | null;
	palpite: number | null;
	palpiteAreaPx2?: number | null;
	palpiteLado?: RockSide | null;
	palpiteModo?: ScaleMode | null;
	palpiteDesenho?: string | null;
	sliderPosicao?: number;
	transicaoEm?: string | null;
	resultado: ScoreResult | null;
	revelada: boolean;
}

export interface PptState {
	estado?: 'ESCOLHA' | 'CONTAGEM' | 'RESULTADO';
	prazo?: string | null;
	revelacaoEm?: string | null;
	enviouA?: boolean;
	enviouB?: boolean;
	representanteA?: string | null;
	representanteB?: string | null;
	resultado?: 'EMPATE' | 'VITORIA_A' | 'VITORIA_B' | null;
	lanceA?: PptMove | null;
	lanceB?: PptMove | null;
	meuLance?: PptMove | null;
}

export interface GameState {
	salaCodigo: string;
	fase: GamePhase;
	hostId: string | null;
	equipes: Record<TeamId, TeamState>;
	jogadoresAleatorios: Player[];
	equipeAtiva: TeamId;
	rodadaAtual: RoundState;
	historicoRodadas: RoundState[];
	resumoPartida?: RoundHistoryEntry[];
	motivoFim?: string | null;
	metaPontuacao: number;
	vencedor: TeamId | null;
	meuJogadorId: string | null;
	minhaEquipe: LobbyTeamChoice | null;
	ppt?: PptState;
	cartasEspectroOpcoes?: SpectrumCard[];
}

/**
 * Snapshot de estado projetado emitido pelo servidor Go via WebSocket (Tipo: SYNC)
 */
export interface SnapshotSalaProjetado {
	codigo?: string;
	fase?: GamePhase | string;
	rodada?: number;
	equipeAtiva?: TeamId;
	placarA?: number;
	placarB?: number;
	vencedor?: TeamId | string | null;
	hostId?: string | null;
	motivoFim?: string | null;
	jogadores?: Array<{
		id?: string;
		playerId?: string;
		nome: string;
		equipe: LobbyTeamChoice;
		papel?: PlayerRole;
		isHost?: boolean;
		isOnline?: boolean;
		equipeDesde?: string;
	}>;
	ppt?: {
		estado?: 'ESCOLHA' | 'CONTAGEM' | 'RESULTADO' | null;
		prazo?: string | null;
		revelacaoEm?: string | null;
		enviouA?: boolean | null;
		enviouB?: boolean | null;
		representanteA?: string | null;
		representanteB?: string | null;
		resultado?: 'EMPATE' | 'VITORIA_A' | 'VITORIA_B' | null;
		lanceA?: PptMove | null;
		lanceB?: PptMove | null;
		meuLance?: PptMove | null;
	};
	rodadaAtiva?: {
		numero?: number;
		equipe?: TeamId;
		codificadorId?: string | null;
		palpiteiroId?: string | null;
		liderRodadaId?: string | null;
		cartaSelecionadaId?: string | null;
		votoParceiroCartaId?: string | null;
		prazoEspectro?: string | null;
		espectroEsquerda?: string;
		espectroDireita?: string;
		dica?: string | null;
		metaOculta?: number | null;
		metaAreaPx2?: number | null;
		palpite?: number | null;
		palpiteAreaPx2?: number | null;
		palpiteLado?: RockSide | string | null;
		palpiteModo?: ScaleMode | string | null;
		palpiteDesenho?: string | null;
		sliderPosicao?: number | null;
		pontos?: number;
		tier?: string;
		label?: string;
		diff?: number | null;
		transicaoEm?: string | null;
	};
	cartasEspectroOpcoes?: SpectrumCard[];
	cartasOpcoes?: SpectrumCard[];
	historico?: RoundHistoryEntry[];
	// Compatibilidade defensiva com estrutura legada
	sala?: any;
}

/**
 * Ações de Jogo estruturadas por União Discriminada.
 * Desacopla intenções locais de usuário de reconciliações de rede autoritativas via WebSocket.
 */
export type GameAction =
	// Intenções de entrada local do usuário
	| {
			type: 'SET_PLAYER';
			payload: { id: string; nome: string; equipe: LobbyTeamChoice; isHost?: boolean };
	  }
	| { type: 'SELECT_TEAM'; payload: { playerId: string; equipe: LobbyTeamChoice } }
	| { type: 'START_MATCH_INTENT' }
	| { type: 'SUBMIT_PPT_INTENT'; payload: { move: PptMove } }
	| { type: 'SET_MEU_LANCE_PPT'; payload: { move: PptMove } }
	| { type: 'SELECT_SPECTRUM_INTENT'; payload: { carta: SpectrumCard } }
	| { type: 'PRE_SELECT_SPECTRUM_INTENT'; payload: { cartaId: string } }
	| { type: 'VOTE_SPECTRUM_INTENT'; payload: { cartaId: string } }
	| { type: 'CONFIRM_SPECTRUM_INTENT'; payload: { cartaId: string } }
	| { type: 'SUBMIT_CLUE_INTENT'; payload: { dica: string } }
	| { type: 'UPDATE_SLIDER_PREVIEW'; payload: { palpite: number } }
	| { type: 'UPDATE_SCALE_PREVIEW'; payload: ScalePreviewPayload }
	| { type: 'SUBMIT_GUESS_INTENT'; payload: { palpite: number } }
	| { type: 'REMATCH_INTENT' }
	// Reconciliação autoritativa de rede via WebSocket (Servidor Go)
	| {
			type: 'FULL_SYNC';
			payload: SnapshotSalaProjetado;
	  }
	| {
			type: 'PPT_RESOLVIDO';
			payload: {
				vencedor: TeamId | 'EMPATE';
				lances: Record<TeamId, PptMove>;
			};
	  }
	| {
			type: 'RODADA_REVELADA';
			payload: {
				metaReal: number;
				palpite: number;
				pontosGanhos: number;
				placarA: number;
				placarB: number;
				vencedorPartida?: TeamId | null;
			};
	  };
