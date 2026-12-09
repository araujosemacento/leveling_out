/**
 * Projeções Puras de Renderização (Camada de Render)
 * Implementa UI = f(State) de forma desacoplada e 100% testável headless.
 *
 * Transforma o GameState bruto em ViewModels otimizados para os componentes Svelte,
 * garantindo conformidade com o princípio Zero Trust (ex.: ocultação inviolável da
 * meta secreta para o palpiteiro durante a fase de adivinhação).
 */

import {
	areaPx2ToHeight,
	areaToPercent,
	clampSignedArea,
	computeScoringZones,
	getRockMetricsFromSpectrum,
	ladoFromSignedArea,
	percentToSignedArea,
	type ScoringZone
} from './rock-area';
import type {
	GamePhase,
	GameState,
	LobbyTeamChoice,
	Player,
	PlayerRole,
	PptMove,
	RockSide,
	RoundHistoryEntry,
	RoundState,
	ScaleMode,
	ScoreTier,
	SpectrumCard,
	TeamId
} from '../types';

export interface TubeProjection {
	nivelLiquido: number;
	metaVisivel: number | null;
	isMetaOculta: boolean;
	marcadorPalpite: number;
	mostrarMenisco: boolean;
	mostrarBorbulhas: boolean;
	periodoMeniscoSegundos: number;
	statusTexto: string;
	podeInteragir: boolean;
}

/**
 * Calcula o período da onda senoidal do menisco (Canal do Fluxo / Modulador de Tensão).
 * Acelera inversamente de 5.0s em 0 pontos até 0.25s ao atingir a meta de vitória.
 */
export function computeMeniscusPeriodSeconds(
	placarA: number,
	placarB: number,
	metaPontuacao: number = 10
): number {
	const maxScore = Math.max(0, placarA, placarB);
	const progress = Math.min(1, maxScore / Math.max(1, metaPontuacao));
	// Curva quadrática suave para tensão progressiva nos pontos finais (7..10 pts)
	const curved = Math.pow(progress, 1.35);
	return Number((5.0 - curved * (5.0 - 0.25)).toFixed(2));
}

export interface PlayerRoleProjection {
	meuJogador: Player | null;
	minhaEquipe: TeamId | null;
	isMinhaEquipeAtiva: boolean;
	meuPapel: PlayerRole;
	podeDigitarDica: boolean;
	podeArrastarSlider: boolean;
	podeJogarPpt: boolean;
	podePedirRevanche: boolean;
	isEspectador: boolean;
	descricaoPapel: string;
}

export interface ScoreBoardProjection {
	placarA: number;
	placarB: number;
	metaPontuacao: number;
	progressoA: number;
	progressoB: number;
	equipeLider: 'A' | 'B' | 'EMPATE';
	diferencaPontos: number;
	vencedor: TeamId | null;
	statusPlacar: string;
}

export interface SpectrumProjection {
	hasCarta: boolean;
	poloEsquerdo: string;
	poloDireito: string;
	dica: string | null;
	numeroRodada: number;
	equipeAtiva: TeamId;
	equipeAtivaNome: string;
}

/**
 * Projeta o estado visual e regras de sigilo do tubo de ensaio.
 */
export function getTubeProjection(state: GameState, meuJogadorId: string | null): TubeProjection {
	const { rodadaAtual, fase } = state;
	const isCodificador = Boolean(meuJogadorId && rodadaAtual.codificadorId === meuJogadorId);
	const isPalpiteiro = Boolean(meuJogadorId && rodadaAtual.palpiteiroId === meuJogadorId);
	const periodoMeniscoSegundos = computeMeniscusPeriodSeconds(
		state.equipes.A.pontos,
		state.equipes.B.pontos,
		state.metaPontuacao
	);

	// 1. Fase de Revelação ou Vitória: exibe a meta real e o palpite para todos
	if (rodadaAtual.revelada || fase === 'RODADA_REVELACAO' || fase === 'VITORIA') {
		const metaReal = rodadaAtual.metaOculta ?? 50;
		return {
			nivelLiquido: metaReal,
			metaVisivel: metaReal,
			isMetaOculta: false,
			marcadorPalpite: rodadaAtual.palpite ?? 50,
			mostrarMenisco: true,
			mostrarBorbulhas: true,
			periodoMeniscoSegundos,
			statusTexto: rodadaAtual.resultado
				? `${rodadaAtual.resultado.label}: +${rodadaAtual.resultado.points} pontos`
				: 'Revelação da Rodada',
			podeInteragir: false
		};
	}

	// 2. Fase de Dica: somente o Codificador vê a meta secreta
	if (fase === 'RODADA_DICA') {
		if (isCodificador) {
			const metaSecreta = rodadaAtual.metaOculta ?? 50;
			return {
				nivelLiquido: metaSecreta,
				metaVisivel: metaSecreta,
				isMetaOculta: false,
				marcadorPalpite: 50,
				mostrarMenisco: true,
				mostrarBorbulhas: true,
				periodoMeniscoSegundos,
				statusTexto: 'Sua vez de codificar: analise o nível e digite uma pista contextualizada!',
				podeInteragir: false
			};
		}

		// Palpiteiro ou outros jogadores: sigilo absoluto
		return {
			nivelLiquido: 0,
			metaVisivel: null,
			isMetaOculta: true,
			marcadorPalpite: 50,
			mostrarMenisco: false,
			mostrarBorbulhas: false,
			periodoMeniscoSegundos,
			statusTexto: 'Aguardando o Codificador analisar a carta e enviar a dica...',
			podeInteragir: false
		};
	}

	// 3. Fase de Palpite: palpiteiro interage com o slider, meta permanece estritamente oculta
	if (fase === 'RODADA_PALPITE') {
		const palpite = rodadaAtual.palpite ?? 50;
		if (isPalpiteiro) {
			return {
				nivelLiquido: palpite,
				metaVisivel: null,
				isMetaOculta: true,
				marcadorPalpite: palpite,
				mostrarMenisco: true,
				mostrarBorbulhas: false,
				periodoMeniscoSegundos,
				statusTexto:
					'Sua vez de decodificar: deslize o marcador analógico até onde acredita estar o nível!',
				podeInteragir: true
			};
		}

		return {
			nivelLiquido: palpite,
			metaVisivel: null,
			isMetaOculta: true,
			marcadorPalpite: palpite,
			mostrarMenisco: true,
			mostrarBorbulhas: false,
			periodoMeniscoSegundos,
			statusTexto: 'Palpiteiro ajustando a calibração do nível...',
			podeInteragir: false
		};
	}

	// 4. Demais fases (LOBBY, PPT, etc.)
	return {
		nivelLiquido: 50,
		metaVisivel: null,
		isMetaOculta: true,
		marcadorPalpite: 50,
		mostrarMenisco: true,
		mostrarBorbulhas: false,
		periodoMeniscoSegundos,
		statusTexto: 'Aguardando início da rodada...',
		podeInteragir: false
	};
}

/**
 * Projeta o papel e permissões de ação do jogador na interface.
 */
export function getPlayerRoleProjection(
	state: GameState,
	meuJogadorId: string | null
): PlayerRoleProjection {
	if (!meuJogadorId) {
		return {
			meuJogador: null,
			minhaEquipe: null,
			isMinhaEquipeAtiva: false,
			meuPapel: 'ESPECTADOR',
			podeDigitarDica: false,
			podeArrastarSlider: false,
			podeJogarPpt: false,
			podePedirRevanche: false,
			isEspectador: true,
			descricaoPapel: 'Espectador Conectado'
		};
	}

	const playerA = state.equipes.A.membros.find((m) => m.id === meuJogadorId);
	const playerB = state.equipes.B.membros.find((m) => m.id === meuJogadorId);
	const meuJogador = playerA || playerB || null;
	const minhaEquipe: TeamId | null = playerA ? 'A' : playerB ? 'B' : null;
	const isMinhaEquipeAtiva = minhaEquipe !== null && state.equipeAtiva === minhaEquipe;

	let meuPapel: PlayerRole = 'ESPECTADOR';
	let descricaoPapel = 'Espectador';

	if (state.rodadaAtual.codificadorId === meuJogadorId) {
		meuPapel = 'CODIFICADOR';
		descricaoPapel = 'Codificador (Dica)';
	} else if (state.rodadaAtual.palpiteiroId === meuJogadorId) {
		meuPapel = 'PALPITEIRO';
		descricaoPapel = 'Palpiteiro (Slider)';
	} else if (minhaEquipe) {
		descricaoPapel = `Membro da Equipe ${minhaEquipe}`;
	}

	const podeDigitarDica =
		state.fase === 'RODADA_DICA' && meuPapel === 'CODIFICADOR' && isMinhaEquipeAtiva;
	const podeArrastarSlider =
		state.fase === 'RODADA_PALPITE' && meuPapel === 'PALPITEIRO' && isMinhaEquipeAtiva;
	const podeJogarPpt = state.fase === 'PPT_DISPUTA' && minhaEquipe !== null;
	const podePedirRevanche = state.fase === 'VITORIA';

	return {
		meuJogador,
		minhaEquipe,
		isMinhaEquipeAtiva,
		meuPapel,
		podeDigitarDica,
		podeArrastarSlider,
		podeJogarPpt,
		podePedirRevanche,
		isEspectador: meuPapel === 'ESPECTADOR',
		descricaoPapel
	};
}

/**
 * Projeta o estado do placar geral e progresso das equipes.
 */
export function getScoreBoardProjection(state: GameState): ScoreBoardProjection {
	const placarA = state.equipes.A.pontos;
	const placarB = state.equipes.B.pontos;
	const meta = Math.max(1, state.metaPontuacao);

	const progressoA = Math.min(100, Math.round((placarA / meta) * 100));
	const progressoB = Math.min(100, Math.round((placarB / meta) * 100));

	let equipeLider: 'A' | 'B' | 'EMPATE' = 'EMPATE';
	if (placarA > placarB) equipeLider = 'A';
	else if (placarB > placarA) equipeLider = 'B';

	const diferencaPontos = Math.abs(placarA - placarB);

	let statusPlacar = 'Partida empatada';
	if (state.vencedor) {
		statusPlacar = `Vitória da Equipe ${state.vencedor}!`;
	} else if (equipeLider !== 'EMPATE') {
		statusPlacar = `Equipe ${equipeLider} lidera por ${diferencaPontos} ${diferencaPontos === 1 ? 'ponto' : 'pontos'}`;
	}

	return {
		placarA,
		placarB,
		metaPontuacao: meta,
		progressoA,
		progressoB,
		equipeLider,
		diferencaPontos,
		vencedor: state.vencedor,
		statusPlacar
	};
}

/**
 * Projeta a carta bipolar e a pista da rodada ativa.
 */
export function getRoundSpectrumProjection(state: GameState): SpectrumProjection {
	const { carta, dica, numero, equipeAtiva } = state.rodadaAtual;
	const equipeAtivaNome = state.equipes[equipeAtiva]?.nome || `Equipe ${equipeAtiva}`;

	return {
		hasCarta: carta !== null,
		poloEsquerdo: (carta ? carta.left || carta.esquerda : 'Esquerda') || 'Esquerda',
		poloDireito: (carta ? carta.right || carta.direita : 'Direita') || 'Direita',
		dica,
		numeroRodada: numero,
		equipeAtiva,
		equipeAtivaNome
	};
}

export interface LobbyProjection {
	membrosPato: Player[];
	membrosGanso: Player[];
	membrosAleatorio: Player[];
	totalJogadores: number;
	quorumCompleto: boolean;
	isHost: boolean;
	minhaEquipe: LobbyTeamChoice | null;
	podeIniciarPartida: boolean;
	podeEscolherPato: boolean;
	podeEscolherGanso: boolean;
	podeEscolherAleatorio: boolean;
	statusTexto: string;
}

/**
 * Projeta as equipes, membros, elegibilidade de quórum e autoridade de início do Lobby.
 */
export function getLobbyProjection(state: GameState, meuJogadorId: string | null): LobbyProjection {
	const membrosPato = state.equipes.A.membros;
	const membrosGanso = state.equipes.B.membros;
	const membrosAleatorio = state.jogadoresAleatorios || [];

	const totalJogadores = membrosPato.length + membrosGanso.length + membrosAleatorio.length;
	const quorumCompleto = totalJogadores === 4;

	const todosJogadores = [...membrosPato, ...membrosGanso, ...membrosAleatorio];
	const meuJogador = todosJogadores.find((j) => j.id === meuJogadorId);
	const minhaEquipe = meuJogador ? meuJogador.equipe : state.minhaEquipe;

	// O jogador é considerado host se tiver isHost marcado, ou se seu ID for igual a state.hostId, ou se for o primeiro
	const isHost = Boolean(
		meuJogador?.isHost ||
		(state.hostId && meuJogadorId && state.hostId === meuJogadorId) ||
		(!state.hostId && todosJogadores.length > 0 && todosJogadores[0].id === meuJogadorId)
	);

	// Regras de lotação máxima: no máximo 2 integrantes por equipe (A ou B)
	const podeEscolherPato = membrosPato.length < 2 || minhaEquipe === 'A';
	const podeEscolherGanso = membrosGanso.length < 2 || minhaEquipe === 'B';
	const podeEscolherAleatorio = true;

	const podeIniciarPartida = isHost && quorumCompleto;

	const statusTexto = quorumCompleto
		? isHost
			? 'Quórum atingido! Você pode iniciar a partida agora.'
			: 'Quórum de 4 jogadores atingido! Aguardando o anfitrião iniciar a partida...'
		: `Aguardando jogadores (${totalJogadores}/4)... Clique em uma caixa para escolher sua equipe`;

	return {
		membrosPato,
		membrosGanso,
		membrosAleatorio,
		totalJogadores,
		quorumCompleto,
		isHost,
		minhaEquipe,
		podeIniciarPartida,
		podeEscolherPato,
		podeEscolherGanso,
		podeEscolherAleatorio,
		statusTexto
	};
}

export interface PptProjection {
	papelPpt: 'REPRESENTANTE' | 'ESPECTADOR';
	souRepresentante: boolean;
	minhaEquipe: TeamId | null;
	equipeAdversaria: TeamId | null;
	minhaEquipeNome: string;
	equipeAdversariaNome: string;
	rotuloLocal: string;
	rotuloAdversario: string;
	nomeRepresentanteLocal: string;
	nomeRepresentanteAdversario: string;
	subfase: 'ESCOLHA' | 'CONTAGEM' | 'RESULTADO';
	prazoIso: string | null;
	revelacaoEmIso: string | null;
	minhaEquipeEnviou: boolean;
	adversarioEnviou: boolean;
	meuLance: PptMove | null;
	podeEscolherLance: boolean;
	lanceLocalRevelado: PptMove | null;
	lanceAdversarioRevelado: PptMove | null;
	resultado: 'EMPATE' | 'VITORIA_A' | 'VITORIA_B' | null;
	vitoriaLocal: boolean | null;
	mensagemStatus: string;
}

/**
 * Projeta o estado da arena de Pedra, Papel e Tesoura (Iniciativa).
 */
export function getPptProjection(state: GameState, meuJogadorId: string | null): PptProjection {
	const ppt = state.ppt;
	const todosJogadores = [
		...state.equipes.A.membros,
		...state.equipes.B.membros,
		...state.jogadoresAleatorios
	];
	const meuJogador = todosJogadores.find((j) => j.id === meuJogadorId);
	let minhaEquipe: TeamId | null = null;
	if (meuJogador?.equipe === 'A' || meuJogador?.equipe === 'B') {
		minhaEquipe = meuJogador.equipe;
	} else if (state.minhaEquipe === 'A' || state.minhaEquipe === 'B') {
		minhaEquipe = state.minhaEquipe;
	}

	const equipeAdversaria: TeamId | null =
		minhaEquipe === 'A' ? 'B' : minhaEquipe === 'B' ? 'A' : null;
	const minhaEquipeNome = minhaEquipe
		? state.equipes[minhaEquipe]?.nome || `Equipe ${minhaEquipe}`
		: 'Sua Equipe';
	const equipeAdversariaNome = equipeAdversaria
		? state.equipes[equipeAdversaria]?.nome || `Equipe ${equipeAdversaria}`
		: 'Equipe Adversária';

	const repAId = ppt?.representanteA || null;
	const repBId = ppt?.representanteB || null;

	const repLocalId = minhaEquipe === 'A' ? repAId : minhaEquipe === 'B' ? repBId : null;
	const repAdversarioId = minhaEquipe === 'A' ? repBId : minhaEquipe === 'B' ? repAId : null;

	const repLocal = todosJogadores.find((j) => j.id === repLocalId);
	const repAdversario = todosJogadores.find((j) => j.id === repAdversarioId);

	const souRepresentante = Boolean(meuJogadorId && repLocalId && meuJogadorId === repLocalId);
	const papelPpt: 'REPRESENTANTE' | 'ESPECTADOR' = souRepresentante
		? 'REPRESENTANTE'
		: 'ESPECTADOR';

	const rotuloLocal = souRepresentante ? 'Você' : 'Sua equipe';
	const rotuloAdversario = souRepresentante ? 'Oponente' : 'Equipe adversária';
	const nomeRepresentanteLocal = repLocal?.nome || rotuloLocal;
	const nomeRepresentanteAdversario = repAdversario?.nome || rotuloAdversario;

	const subfase: 'ESCOLHA' | 'CONTAGEM' | 'RESULTADO' = ppt?.estado || 'ESCOLHA';

	const minhaEquipeEnviou =
		minhaEquipe === 'A'
			? Boolean(ppt?.enviouA)
			: minhaEquipe === 'B'
				? Boolean(ppt?.enviouB)
				: false;
	const adversarioEnviou =
		minhaEquipe === 'A'
			? Boolean(ppt?.enviouB)
			: minhaEquipe === 'B'
				? Boolean(ppt?.enviouA)
				: false;

	const lanceLocalRevelado =
		minhaEquipe === 'A' ? ppt?.lanceA || null : minhaEquipe === 'B' ? ppt?.lanceB || null : null;
	const lanceAdversarioRevelado =
		minhaEquipe === 'A' ? ppt?.lanceB || null : minhaEquipe === 'B' ? ppt?.lanceA || null : null;

	let meuLance: PptMove | null = ppt?.meuLance || null;
	if (subfase === 'RESULTADO' && lanceLocalRevelado) {
		meuLance = meuLance || lanceLocalRevelado;
	}

	const podeEscolherLance = souRepresentante && subfase === 'ESCOLHA' && !minhaEquipeEnviou;
	const resultado = ppt?.resultado || null;

	let vitoriaLocal: boolean | null = null;
	if (resultado === 'VITORIA_A') {
		vitoriaLocal = minhaEquipe === 'A';
	} else if (resultado === 'VITORIA_B') {
		vitoriaLocal = minhaEquipe === 'B';
	}

	let mensagemStatus = '';
	if (subfase === 'ESCOLHA') {
		if (souRepresentante) {
			if (!minhaEquipeEnviou) {
				mensagemStatus = adversarioEnviou
					? 'O oponente realizou um lance...'
					: 'Faça sua escolha para disputar a iniciativa';
			} else if (adversarioEnviou) {
				mensagemStatus = 'O oponente realizou um lance...';
			} else {
				mensagemStatus = 'Aguardando lance do oponente...';
			}
		} else {
			if (!minhaEquipeEnviou) {
				mensagemStatus = 'Aguardando jogada do representante da sua equipe...';
			} else {
				mensagemStatus = `Sua equipe escolheu ${meuLance || 'uma opção'}`;
			}
		}
	} else if (subfase === 'CONTAGEM') {
		mensagemStatus = 'Atenção...';
	} else if (subfase === 'RESULTADO') {
		if (resultado === 'EMPATE') {
			mensagemStatus = 'Empate! Nova disputa...';
		} else if (vitoriaLocal === true) {
			mensagemStatus = 'Sua equipe começa!';
		} else if (vitoriaLocal === false) {
			mensagemStatus = `${equipeAdversariaNome} começa a primeira rodada.`;
		} else {
			mensagemStatus = 'Disputa concluída.';
		}
	}

	return {
		papelPpt,
		souRepresentante,
		minhaEquipe,
		equipeAdversaria,
		minhaEquipeNome,
		equipeAdversariaNome,
		rotuloLocal,
		rotuloAdversario,
		nomeRepresentanteLocal,
		nomeRepresentanteAdversario,
		subfase,
		prazoIso: ppt?.prazo || null,
		revelacaoEmIso: ppt?.revelacaoEm || null,
		minhaEquipeEnviou,
		adversarioEnviou,
		meuLance,
		podeEscolherLance,
		lanceLocalRevelado,
		lanceAdversarioRevelado,
		resultado,
		vitoriaLocal,
		mensagemStatus
	};
}

export interface SpectrumPickerProjection {
	cartas: SpectrumCard[];
	cartaSelecionadaId: string | null;
	votoParceiroCartaId: string | null;
	prazoSegundosRestantes: number | null;
	prazoIso: string | null;
	souLider: boolean;
	souParceiroVotante: boolean;
	souEspectador: boolean;
	minhaEquipe: TeamId | null;
	equipeAtiva: TeamId;
	equipeAtivaNome: string;
	liderNome: string;
	podeConfirmar: boolean;
	statusMensagem: string;
	statusDica?: string;
	maoCartaEsquerdaAtiva: boolean;
	maoCartaDireitaAtiva: boolean;
}

/**
 * Projeta o estado da fase de Escolha de Espectro (UI = f(State))
 * Garante que todos os 4 participantes acompanhem a seleção em tempo real,
 * com permissões Zero Trust rigorosamente delimitadas para o Líder e Parceiro.
 */
export function getSpectrumPickerProjection(
	state: GameState,
	meuJogadorId: string | null
): SpectrumPickerProjection {
	const cartas = state.cartasEspectroOpcoes || [];
	const liderId = state.rodadaAtual.liderRodadaId || null;
	const cartaSelecionadaId = state.rodadaAtual.cartaSelecionadaId || null;
	const votoParceiroCartaId = state.rodadaAtual.votoParceiroCartaId || null;
	const equipeAtiva = state.equipeAtiva;
	const equipeAtivaNome = equipeAtiva === 'A' ? 'Pato' : 'Ganso';

	// Identificação de papéis autoritativos
	const playerA = state.equipes.A.membros.find((m) => m.id === meuJogadorId);
	const playerB = state.equipes.B.membros.find((m) => m.id === meuJogadorId);
	const minhaEquipe: TeamId | null = playerA ? 'A' : playerB ? 'B' : null;

	const souLider = Boolean(meuJogadorId && liderId === meuJogadorId);
	const isMinhaEquipeAtiva = minhaEquipe !== null && minhaEquipe === equipeAtiva;
	const souParceiroVotante = Boolean(isMinhaEquipeAtiva && !souLider);
	const souEspectador = !souLider && !souParceiroVotante;

	// Nome do líder
	const todosJogadores = [
		...state.equipes.A.membros,
		...state.equipes.B.membros,
		...state.jogadoresAleatorios
	];
	const liderObj = todosJogadores.find((j) => j.id === liderId);
	const liderNome = liderObj ? liderObj.nome : 'Líder';

	// Cálculo do prazo de 30 segundos
	let prazoSegundosRestantes: number | null = null;
	const prazoIso = state.rodadaAtual.prazoEspectro || null;
	if (prazoIso) {
		const diff = Math.ceil((new Date(prazoIso).getTime() - Date.now()) / 1000);
		prazoSegundosRestantes = Math.max(0, Math.min(30, diff));
	}

	// Posicionamento e ativação do ícone de voto da mãozinha (baseado no esboço do usuário)
	const maoCartaEsquerdaAtiva = Boolean(
		cartas.length > 0 && votoParceiroCartaId && votoParceiroCartaId === cartas[0].id
	);
	const maoCartaDireitaAtiva = Boolean(
		cartas.length > 1 && votoParceiroCartaId && votoParceiroCartaId === cartas[1].id
	);

	// Validação de confirmação: líder pode confirmar se houver carta pré-selecionada, votada ou disponível
	const podeConfirmar =
		souLider &&
		Boolean(cartaSelecionadaId || votoParceiroCartaId || (cartas.length > 0 && cartas[0].id));

	// Mensagem contextual sem travessões e sem emojis
	const statusMensagem = souLider
		? 'Você é o Líder da rodada'
		: souParceiroVotante
			? 'Vote no seu tema preferido'
			: `${liderNome} (Equipe ${equipeAtivaNome}) está escolhendo o tema da rodada.`;

	const statusDica = souLider
		? 'Selecione e confirme o tema da sua equipe.'
		: souParceiroVotante
			? `${liderNome} tem a decisão final da equipe.`
			: undefined;

	return {
		cartas,
		cartaSelecionadaId,
		votoParceiroCartaId,
		prazoSegundosRestantes,
		prazoIso,
		souLider,
		souParceiroVotante,
		souEspectador,
		minhaEquipe,
		equipeAtiva,
		equipeAtivaNome,
		liderNome,
		podeConfirmar,
		statusMensagem,
		statusDica,
		maoCartaEsquerdaAtiva,
		maoCartaDireitaAtiva
	};
}

export interface RevealProjection {
	numeroRodada: number;
	equipeAtiva: TeamId;
	equipeAtivaNome: string;
	codificadorNome: string;
	palpiteiroNome: string;
	poloEsquerdo: string;
	poloDireito: string;
	dica: string;
	metaReal: number;
	palpite: number;
	diff: number;
	pontosGanhos: 0 | 2 | 3 | 4;
	tier: ScoreTier;
	rotuloSintonia: string;
	placarA: number;
	placarB: number;
	metaPontuacao: number;
	transicaoEmIso: string | null;
	metaAreaPct: number;
	palpiteAreaPct: number;
	palpiteLado: RockSide;
	palpiteDesenho: string | null;
	metaHeightPx: number;
	metaLado: RockSide;
	scoringZones: ScoringZone[];
}

export interface ScaleRoundProjection {
	fase: GamePhase;
	numeroRodada: number;
	equipeAtiva: TeamId;
	equipeAtivaNome: string;
	codificadorNome: string;
	palpiteiroNome: string;
	poloEsquerdo: string;
	poloDireito: string;
	dica: string | null;
	placarA: number;
	placarB: number;
	metaPontuacao: number;
	isCodificador: boolean;
	isPalpiteiro: boolean;
	podeDigitarDica: boolean;
	podeManipularBalanca: boolean;
	metaAreaPct: number | null;
	metaHeightPx: number | null;
	metaLado: RockSide;
	palpiteAreaPct: number;
	palpiteSignedAreaPx2: number;
	palpiteLado: RockSide;
	palpiteModo: ScaleMode;
	palpiteDesenho: string | null;
	scoringZones: ScoringZone[];
}

function resolveMetaAreaMetrics(metaOculta: number, metaAreaPx2?: number | null) {
	const hasValidMetaArea =
		metaAreaPx2 != null &&
		Number.isFinite(metaAreaPx2) &&
		!(metaAreaPx2 === 0 && metaOculta !== 50);
	const signedAreaPx2 = hasValidMetaArea
		? clampSignedArea(metaAreaPx2)
		: getRockMetricsFromSpectrum(metaOculta).signedAreaPx2;
	return {
		signedAreaPx2,
		areaPct: areaToPercent(signedAreaPx2),
		heightPx: areaPx2ToHeight(Math.abs(signedAreaPx2)),
		lado: ladoFromSignedArea(signedAreaPx2)
	};
}

function resolvePalpiteAreaMetrics(rodadaAtual: RoundState) {
	const signedAreaPx2 =
		rodadaAtual.palpiteAreaPx2 != null && Number.isFinite(rodadaAtual.palpiteAreaPx2)
			? clampSignedArea(rodadaAtual.palpiteAreaPx2)
			: percentToSignedArea(rodadaAtual.sliderPosicao ?? rodadaAtual.palpite ?? 50);
	return {
		signedAreaPx2,
		areaPct: areaToPercent(signedAreaPx2),
		lado: rodadaAtual.palpiteLado ?? ladoFromSignedArea(signedAreaPx2),
		modo: rodadaAtual.palpiteModo ?? ('rock' as ScaleMode),
		desenho: rodadaAtual.palpiteDesenho ?? null
	};
}

function extractRoundContext(state: GameState) {
	const { rodadaAtual } = state;
	const equipeAtiva = rodadaAtual.equipeAtiva || state.equipeAtiva;
	const equipeAtivaNome = equipeAtiva === 'A' ? 'Pato' : 'Ganso';
	const todosJogadores = [
		...state.equipes.A.membros,
		...state.equipes.B.membros,
		...(state.jogadoresAleatorios || [])
	];
	const codificadorNome =
		todosJogadores.find((j) => j.id === rodadaAtual.codificadorId)?.nome || 'Codificador';
	const palpiteiroNome =
		todosJogadores.find((j) => j.id === rodadaAtual.palpiteiroId)?.nome || 'Palpiteiro';
	const carta = rodadaAtual.carta;
	const poloEsquerdo = (carta ? carta.left || carta.esquerda : 'Esquerda') || 'Esquerda';
	const poloDireito = (carta ? carta.right || carta.direita : 'Direita') || 'Direita';

	return {
		equipeAtiva,
		equipeAtivaNome,
		codificadorNome,
		palpiteiroNome,
		poloEsquerdo,
		poloDireito
	};
}

const REVEAL_TIER_LABELS: Record<ScoreTier, string> = {
	NA_MOSCA: 'Na Mosca',
	MUITO_PERTO: 'Muito Perto',
	PERTO: 'Perto',
	ERRO: 'Fora da Margem'
};

function tierFromDiff(diff: number): ScoreTier {
	if (diff <= 2) return 'NA_MOSCA';
	if (diff <= 6) return 'MUITO_PERTO';
	if (diff <= 12) return 'PERTO';
	return 'ERRO';
}

function pointsFromTier(tier: ScoreTier): 0 | 2 | 3 | 4 {
	if (tier === 'NA_MOSCA') return 4;
	if (tier === 'MUITO_PERTO') return 3;
	if (tier === 'PERTO') return 2;
	return 0;
}

/**
 * Projeta os dados da revelação dramática da rodada para exibição sem lógica na view.
 */
export function getRevealProjection(
	state: GameState,
	meuJogadorId: string | null = null
): RevealProjection {
	const { rodadaAtual, fase } = state;
	const ctx = extractRoundContext(state);
	const dica = rodadaAtual.dica ?? '';

	const isCodificador = Boolean(meuJogadorId && rodadaAtual.codificadorId === meuJogadorId);
	const isRevealedPhase = rodadaAtual.revelada || fase === 'RODADA_REVELACAO' || fase === 'VITORIA';
	const canSeeMeta =
		isRevealedPhase || (isCodificador && (fase === 'RODADA_DICA' || fase === 'RODADA_PALPITE'));

	const metaReal = canSeeMeta ? (rodadaAtual.metaOculta ?? 50) : 50;
	const palpite = rodadaAtual.palpite ?? 50;
	const diff = isRevealedPhase ? (rodadaAtual.resultado?.diff ?? Math.abs(metaReal - palpite)) : 0;
	const tier: ScoreTier = isRevealedPhase
		? (rodadaAtual.resultado?.tier ?? tierFromDiff(diff))
		: 'ERRO';

	const rawPoints = isRevealedPhase ? rodadaAtual.resultado?.points : undefined;
	const pontosGanhos: 0 | 2 | 3 | 4 = isRevealedPhase
		? rawPoints === 4 || rawPoints === 3 || rawPoints === 2 || rawPoints === 0
			? rawPoints
			: pointsFromTier(tier)
		: 0;

	const metaMetrics = canSeeMeta
		? resolveMetaAreaMetrics(metaReal, rodadaAtual.metaAreaPx2)
		: resolveMetaAreaMetrics(50, null);
	const palpiteMetrics = resolvePalpiteAreaMetrics(rodadaAtual);
	const scoringZones = isRevealedPhase ? computeScoringZones(metaMetrics.areaPct) : [];

	return {
		numeroRodada: rodadaAtual.numero,
		equipeAtiva: ctx.equipeAtiva,
		equipeAtivaNome: ctx.equipeAtivaNome,
		codificadorNome: ctx.codificadorNome,
		palpiteiroNome: ctx.palpiteiroNome,
		poloEsquerdo: ctx.poloEsquerdo,
		poloDireito: ctx.poloDireito,
		dica,
		metaReal,
		palpite,
		diff,
		pontosGanhos,
		tier,
		rotuloSintonia: REVEAL_TIER_LABELS[tier],
		placarA: state.equipes.A.pontos,
		placarB: state.equipes.B.pontos,
		metaPontuacao: Math.max(1, state.metaPontuacao),
		transicaoEmIso: rodadaAtual.transicaoEm ?? null,
		metaAreaPct: metaMetrics.areaPct,
		palpiteAreaPct: palpiteMetrics.areaPct,
		palpiteLado: palpiteMetrics.lado,
		palpiteDesenho: palpiteMetrics.desenho,
		metaHeightPx: metaMetrics.heightPx,
		metaLado: metaMetrics.lado,
		scoringZones
	};
}

/**
 * Projeta o estado da rodada na mecânica da Balança com blindagem Zero Trust de metaOculta.
 */
export function getScaleRoundProjection(
	state: GameState,
	meuJogadorId: string | null
): ScaleRoundProjection {
	const { rodadaAtual, fase } = state;
	const ctx = extractRoundContext(state);
	const isCodificador = Boolean(meuJogadorId && rodadaAtual.codificadorId === meuJogadorId);
	const isPalpiteiro = Boolean(meuJogadorId && rodadaAtual.palpiteiroId === meuJogadorId);

	const inA = Boolean(meuJogadorId && state.equipes.A.membros.some((m) => m.id === meuJogadorId));
	const inB = Boolean(meuJogadorId && state.equipes.B.membros.some((m) => m.id === meuJogadorId));
	const minhaEquipe: TeamId | null = inA ? 'A' : inB ? 'B' : null;
	const equipeCompativel = minhaEquipe !== null && minhaEquipe === ctx.equipeAtiva;

	const podeDigitarDica = fase === 'RODADA_DICA' && isCodificador && equipeCompativel;
	const podeManipularBalanca = fase === 'RODADA_PALPITE' && isPalpiteiro && equipeCompativel;

	const isRevealedPhase = rodadaAtual.revelada || fase === 'RODADA_REVELACAO' || fase === 'VITORIA';
	const canSeeMeta =
		isRevealedPhase || (isCodificador && (fase === 'RODADA_DICA' || fase === 'RODADA_PALPITE'));

	const hasMetaValue = rodadaAtual.metaOculta != null || rodadaAtual.metaAreaPx2 != null;
	let metaAreaPct: number | null = null;
	let metaHeightPx: number | null = null;
	let metaLado: RockSide = 'none';

	if (canSeeMeta && hasMetaValue) {
		const metaMetrics = resolveMetaAreaMetrics(
			rodadaAtual.metaOculta ?? 50,
			rodadaAtual.metaAreaPx2
		);
		metaAreaPct = metaMetrics.areaPct;
		metaHeightPx = metaMetrics.heightPx;
		metaLado = metaMetrics.lado;
	}

	const palpiteMetrics = resolvePalpiteAreaMetrics(rodadaAtual);
	const scoringZones =
		isRevealedPhase && metaAreaPct !== null ? computeScoringZones(metaAreaPct) : [];

	return {
		fase,
		numeroRodada: rodadaAtual.numero,
		equipeAtiva: ctx.equipeAtiva,
		equipeAtivaNome: ctx.equipeAtivaNome,
		codificadorNome: ctx.codificadorNome,
		palpiteiroNome: ctx.palpiteiroNome,
		poloEsquerdo: ctx.poloEsquerdo,
		poloDireito: ctx.poloDireito,
		dica: rodadaAtual.dica,
		placarA: state.equipes.A.pontos,
		placarB: state.equipes.B.pontos,
		metaPontuacao: Math.max(1, state.metaPontuacao),
		isCodificador,
		isPalpiteiro,
		podeDigitarDica,
		podeManipularBalanca,
		metaAreaPct,
		metaHeightPx,
		metaLado,
		palpiteAreaPct: palpiteMetrics.areaPct,
		palpiteSignedAreaPx2: palpiteMetrics.signedAreaPx2,
		palpiteLado: palpiteMetrics.lado,
		palpiteModo: palpiteMetrics.modo,
		palpiteDesenho: palpiteMetrics.desenho,
		scoringZones
	};
}

export interface VictoryProjection {
	vencedorEquipe: TeamId;
	vencedorNome: string;
	minhaEquipeVenceu: boolean | null;
	motivoFim: string;
	placarA: number;
	placarB: number;
	totalRodadas: number;
	precisaoMedia: number;
	melhorRodada: RoundHistoryEntry | null;
	contagemNaMosca: number;
	historico: RoundHistoryEntry[];
	isHost: boolean;
	podePedirRevanche: boolean;
}

/**
 * Projeta o resumo da partida encerrada e as métricas agregadas para a tela de vitória.
 */
export function getVictoryProjection(
	state: GameState,
	meuJogadorId: string | null
): VictoryProjection {
	const placarA = state.equipes.A.pontos;
	const placarB = state.equipes.B.pontos;
	const vencedorEquipe: TeamId = state.vencedor ?? (placarB > placarA ? 'B' : 'A');
	const vencedorNome = vencedorEquipe === 'A' ? 'Equipe Pato' : 'Equipe Ganso';

	const todosJogadores = [
		...state.equipes.A.membros,
		...state.equipes.B.membros,
		...(state.jogadoresAleatorios || [])
	];
	const meuJogador = meuJogadorId
		? (todosJogadores.find((j) => j.id === meuJogadorId) ?? null)
		: null;
	const minhaEquipeVal = meuJogador ? meuJogador.equipe : state.minhaEquipe;
	const minhaEquipeVenceu: boolean | null =
		minhaEquipeVal === 'A' || minhaEquipeVal === 'B' ? minhaEquipeVal === vencedorEquipe : null;

	const historico: RoundHistoryEntry[] =
		state.resumoPartida && state.resumoPartida.length > 0
			? state.resumoPartida
			: (state.historicoRodadas || []).map((r) => {
					const metaOculta = r.metaOculta ?? 50;
					const palpite = r.palpite ?? 50;
					const diff = r.resultado?.diff ?? Math.abs(metaOculta - palpite);
					const tier: ScoreTier = r.resultado?.tier ?? tierFromDiff(diff);
					const pontos = r.resultado?.points ?? pointsFromTier(tier);
					return {
						numero: r.numero,
						equipe: r.equipeAtiva,
						codificadorId: r.codificadorId ?? '',
						palpiteiroId: r.palpiteiroId ?? '',
						espectroEsquerda:
							(r.carta ? r.carta.left || r.carta.esquerda : 'Esquerda') || 'Esquerda',
						espectroDireita: (r.carta ? r.carta.right || r.carta.direita : 'Direita') || 'Direita',
						metaOculta,
						palpite,
						dica: r.dica ?? '',
						pontos,
						tier,
						diff,
						duracaoSegundos: 0
					};
				});

	const totalRodadas = historico.length;
	const precisaoMedia =
		totalRodadas === 0
			? 0
			: Number(
					(
						historico.reduce((acc, item) => acc + Math.max(0, 100 - item.diff), 0) / totalRodadas
					).toFixed(1)
				);

	let melhorRodada: RoundHistoryEntry | null = null;
	for (const entry of historico) {
		if (!melhorRodada || entry.diff < melhorRodada.diff) {
			melhorRodada = entry;
		}
	}

	const contagemNaMosca = historico.filter((entry) => entry.tier === 'NA_MOSCA').length;

	const isHost = Boolean(
		meuJogador?.isHost || (state.hostId && meuJogadorId && state.hostId === meuJogadorId)
	);
	const podePedirRevanche = Boolean(
		meuJogadorId && (meuJogador ? meuJogador.isOnline !== false : true)
	);

	return {
		vencedorEquipe,
		vencedorNome,
		minhaEquipeVenceu,
		motivoFim: state.motivoFim || 'VITORIA',
		placarA,
		placarB,
		totalRodadas,
		precisaoMedia,
		melhorRodada,
		contagemNaMosca,
		historico,
		isHost,
		podePedirRevanche
	};
}
