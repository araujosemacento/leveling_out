<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { GameEngine, type GameState, type LobbyTeamChoice } from '$lib/engine';
	import { validateNickname } from '$lib/engine/input/sanitize';
	import { GameSocket } from '$lib/network/game-socket';
	import LobbyArena from '$lib/components/LobbyArena.svelte';
	import NicknameModal from '$lib/components/NicknameModal.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	let roomCode = $derived(data.roomCode);

	type StatusConexao = 'VERIFICANDO' | 'AGUARDANDO_APELIDO' | 'CONECTANDO' | 'CONECTADO' | 'ERRO';
	let statusConexao = $state<StatusConexao>('VERIFICANDO');
	let erroIngresso = $state('');
	let rawNickname = $state('');
	let localPlayerId = $state('');
	let sessionToken = $state('');
	let playerName = $state('Jogador');
	let copied = $state(false);
	let avisoTemporario = $state('');
	let avisoTimeout: ReturnType<typeof setTimeout> | null = null;
	let isStartingMatch = $state(false);
	let engine = $state<GameEngine | null>(null);
	let gameState = $state<GameState | null>(null);
	let lobby = $derived(engine && gameState ? engine.getLobbyProjection(localPlayerId) : null);

	const ROUND_PHASE_LABELS: Record<string, string> = {
		ESCOLHA_CARTA: 'Espectro',
		ESCOLHA_ESPECTRO: 'Espectro',
		RODADA_DICA: 'Dica',
		RODADA_PALPITE: 'Palpite',
		RODADA_REVELACAO: 'Revelação'
	};

	let phaseLabel = $derived.by(() => {
		const fase = (gameState?.fase as string | undefined) ?? 'LOBBY';
		if (fase === 'PPT_DISPUTA' || fase === 'PPT_RESULTADO' || fase === 'INICIATIVA') {
			return 'Iniciativa';
		}
		if (fase === 'VITORIA') return 'Resultado Final';
		const roundName = ROUND_PHASE_LABELS[fase];
		return roundName ? `Rodada ${gameState?.rodadaAtual?.numero || 1} : ${roundName}` : 'Lobby';
	});

	let unsubscribeEngine: (() => void) | null = null;
	let socket: GameSocket | null = null;
	let pendingTeamChoice = $state<{ target: LobbyTeamChoice; timestamp: number } | null>(null);
	let pendingTeamTimeout: ReturnType<typeof setTimeout> | null = null;

	function mostrarAviso(msg: string) {
		avisoTemporario = msg;
		if (avisoTimeout) clearTimeout(avisoTimeout);
		avisoTimeout = setTimeout(() => (avisoTemporario = ''), 3500);
	}

	onMount(() => {
		if (typeof window !== 'undefined') {
			inicializarSocket();
			verificarSessaoExistente();
		}
	});

	onDestroy(pararCiclosDeRede);

	function pararCiclosDeRede() {
		unsubscribeEngine?.();
		unsubscribeEngine = null;
		socket?.desconectar();
		socket = null;
		if (avisoTimeout) clearTimeout(avisoTimeout);
		if (pendingTeamTimeout) clearTimeout(pendingTeamTimeout);
		avisoTimeout = null;
		pendingTeamTimeout = null;
		pendingTeamChoice = null;
	}

	function redirecionarComAlerta(motivo: string) {
		pararCiclosDeRede();
		for (const key of [
			'leveling_roomCode',
			'leveling_playerId',
			'leveling_sessionToken',
			'leveling_playerName'
		]) {
			window.sessionStorage.removeItem(key);
		}
		if (typeof window !== 'undefined') {
			window.sessionStorage.setItem('leveling_alerta_global', motivo);
		}
		goto(resolve('/'));
	}

	function inicializarSocket() {
		socket = new GameSocket({
			onWelcome: (w) => {
				salvarCredenciaisLocais(w.playerId, w.sessionToken, w.nome || playerName);
				statusConexao = 'CONECTADO';
			},
			onSync: (snapshot) => {
				aplicarSnapshotNaEngine(snapshot);
				statusConexao = 'CONECTADO';
			},
			onSliderStream: (pos) => engine?.updateSliderPreview(pos),
			onKicked: (m) => redirecionarComAlerta(m || 'Você foi expulso da sala pelo anfitrião.'),
			onBanned: (m) =>
				redirecionarComAlerta(
					m || 'Você foi banido desta sala pelo anfitrião e não poderá retornar deste dispositivo.'
				),
			onNotification: (msg) => mostrarAviso(msg),
			onError: (msg) => {
				if (statusConexao === 'CONECTANDO' || statusConexao === 'AGUARDANDO_APELIDO') {
					erroIngresso = msg;
					statusConexao = 'AGUARDANDO_APELIDO';
				} else {
					mostrarAviso(msg);
				}
			},
			onStatusChange: (s) => {
				if (s === 'CONECTANDO' && statusConexao !== 'AGUARDANDO_APELIDO') {
					statusConexao = 'CONECTANDO';
				}
			}
		});
	}

	function verificarSessaoExistente() {
		statusConexao = 'VERIFICANDO';
		erroIngresso = '';
		const savedRoom = window.sessionStorage.getItem('leveling_roomCode');
		const savedPlayerId = window.sessionStorage.getItem('leveling_playerId');
		const savedToken = window.sessionStorage.getItem('leveling_sessionToken');
		const savedName = window.sessionStorage.getItem('leveling_playerName');
		if (savedName) rawNickname = savedName;

		if (savedRoom === roomCode && savedPlayerId && savedToken) {
			localPlayerId = savedPlayerId;
			sessionToken = savedToken;
			playerName = savedName || 'Jogador';
			inicializarEngine();
			socket?.conectar(roomCode, savedPlayerId, savedToken, playerName);
		} else {
			statusConexao = 'AGUARDANDO_APELIDO';
		}
	}

	function salvarCredenciaisLocais(id: string, token: string, nome: string) {
		localPlayerId = id;
		sessionToken = token;
		playerName = nome;
		engine?.setPlayer(id, nome, 'ALEATORIO');
		window.sessionStorage.setItem('leveling_roomCode', roomCode);
		window.sessionStorage.setItem('leveling_playerId', id);
		window.sessionStorage.setItem('leveling_sessionToken', token);
		window.sessionStorage.setItem('leveling_playerName', nome);
	}

	function handleEntrarComApelido(e: SubmitEvent) {
		e.preventDefault();
		const validation = validateNickname(rawNickname);
		if (!validation.valido) {
			erroIngresso = validation.erro ?? 'Nickname inválido';
			return;
		}
		if (statusConexao === 'CONECTANDO') return;
		statusConexao = 'CONECTANDO';
		erroIngresso = '';
		inicializarEngine();
		const novoId = localPlayerId || 'p_' + crypto.randomUUID().slice(0, 10);
		localPlayerId = novoId;
		playerName = validation.sanitizado;
		socket?.conectar(roomCode, novoId, sessionToken, validation.sanitizado);
	}

	function inicializarEngine() {
		if (engine) return;
		engine = new GameEngine(roomCode);
		if (localPlayerId) engine.setPlayer(localPlayerId, playerName, 'ALEATORIO');
		gameState = engine.getState();
		unsubscribeEngine = engine.subscribe((novoEstado) => (gameState = novoEstado));
	}

	function aplicarSnapshotNaEngine(snap: any) {
		if (!engine || !snap) return;
		const equipeFinal: LobbyTeamChoice = pendingTeamChoice ? pendingTeamChoice.target : 'ALEATORIO';
		engine.reconcileFullSync({
			codigo: snap.codigo,
			fase: snap.fase || 'LOBBY',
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
			jogadores: (snap.jogadores || []).map((j: any) => ({
				id: j.playerId,
				playerId: j.playerId,
				nome: j.nome,
				equipe:
					j.playerId === localPlayerId && pendingTeamChoice ? equipeFinal : j.equipe || 'ALEATORIO',
				papel: j.papel || 'ESPECTADOR',
				isHost: j.isHost || false,
				isOnline: j.isOnline ?? true
			}))
		});

		if (snap.ppt?.meuLance) engine.setMeuLancePpt(snap.ppt.meuLance);
		if (pendingTeamChoice) {
			const me = (snap.jogadores || []).find((j: any) => j.playerId === localPlayerId);
			if (me?.equipe === pendingTeamChoice.target) {
				pendingTeamChoice = null;
				if (pendingTeamTimeout) clearTimeout(pendingTeamTimeout);
			}
		}
	}

	function solicitarTrocaEquipe(targetEquipe: LobbyTeamChoice) {
		if (!lobby || statusConexao !== 'CONECTADO' || lobby.minhaEquipe === targetEquipe) return;
		if (targetEquipe === 'A' && !lobby.podeEscolherPato) {
			return mostrarAviso('A Equipe Pato já atingiu o limite de 2 integrantes.');
		}
		if (targetEquipe === 'B' && !lobby.podeEscolherGanso) {
			return mostrarAviso('A Equipe Ganso já atingiu o limite de 2 integrantes.');
		}
		if (pendingTeamTimeout) clearTimeout(pendingTeamTimeout);
		pendingTeamChoice = { target: targetEquipe, timestamp: Date.now() };
		pendingTeamTimeout = setTimeout(() => (pendingTeamChoice = null), 3500);
		socket?.escolherEquipe(targetEquipe);
	}

	function handleIniciarPartida() {
		if (!lobby?.podeIniciarPartida || isStartingMatch || statusConexao !== 'CONECTADO') return;
		isStartingMatch = true;
		socket?.iniciarPartida();
		setTimeout(() => (isStartingMatch = false), 1000);
	}

	function handleExpulsarJogador(alvoPlayerId: string, alvoNome: string) {
		if (!lobby?.isHost || statusConexao !== 'CONECTADO') return;
		if (!confirm(`Expulsar "${alvoNome}" da sala?`)) return;
		socket?.expulsarJogador(alvoPlayerId);
		mostrarAviso(`"${alvoNome}" foi expulso da sala.`);
	}

	function handleBanirJogador(alvoPlayerId: string, alvoNome: string) {
		if (!lobby?.isHost || statusConexao !== 'CONECTADO') return;
		if (!confirm(`Banir "${alvoNome}" da sala? O dispositivo será bloqueado nesta partida.`))
			return;
		socket?.banirJogador(alvoPlayerId);
		mostrarAviso(`"${alvoNome}" foi banido desta sala.`);
	}

	function handleAbortMatch() {
		if (!lobby?.isHost || gameState?.fase === 'LOBBY' || statusConexao !== 'CONECTADO') return;
		socket?.desfazerPartida();
	}

	async function copyRoomLink() {
		try {
			await navigator.clipboard.writeText(window.location.href);
			copied = true;
			setTimeout(() => (copied = false), 2500);
		} catch (e) {
			console.error('Falha ao copiar link:', e);
		}
	}
</script>

<svelte:head>
	<title>{phaseLabel} : Sala {roomCode} : Leveling Out</title>
</svelte:head>

<NicknameModal
	isOpen={statusConexao === 'AGUARDANDO_APELIDO' || statusConexao === 'CONECTANDO'}
	{roomCode}
	{statusConexao}
	bind:erroIngresso
	bind:rawNickname
	onSubmit={handleEntrarComApelido}
/>

{#if statusConexao === 'VERIFICANDO'}
	<div class="flex min-h-dvh flex-col items-center justify-center px-4 text-center">
		<p class="font-body text-base text-chalk-muted">Conectando à sala...</p>
	</div>
{:else if statusConexao === 'CONECTADO'}
	<div
		class="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-between gap-8 px-4 py-8 sm:px-8"
	>
		<header class="flex flex-col items-center gap-2 text-center">
			<div class="flex flex-wrap items-center justify-center gap-3">
				<h1 class="font-title text-3xl text-chalk sm:text-5xl">{roomCode}</h1>
				<button
					type="button"
					onclick={copyRoomLink}
					class="min-h-11 min-w-11 cursor-pointer px-3 font-body text-sm text-chalk-muted underline hover:text-chalk"
				>
					{copied ? 'Link copiado' : 'Copiar link'}
				</button>
			</div>
			<div class="h-0.5 w-48 bg-chalk-line"></div>
			<p class="font-body text-sm text-chalk-muted">
				{lobby?.totalJogadores || 0}/4 jogadores : {playerName}
			</p>
		</header>

		{#if avisoTemporario}
			<p role="status" class="text-center font-body text-sm text-chalk-danger">
				{avisoTemporario}
			</p>
		{/if}

		{#if gameState?.fase === 'LOBBY'}
			<LobbyArena
				{lobby}
				{localPlayerId}
				{isStartingMatch}
				onSelectTeam={solicitarTrocaEquipe}
				onStartMatch={handleIniciarPartida}
				onKickPlayer={handleExpulsarJogador}
				onBanPlayer={handleBanirJogador}
			/>
		{:else}
			<section class="flex flex-1 flex-col items-center justify-center gap-6 text-center">
				<h2 class="font-title text-3xl text-chalk sm:text-4xl">Fase em reconstrução</h2>
				<p class="font-body text-base text-chalk-muted">{phaseLabel}</p>
				{#if lobby?.isHost}
					<button
						type="button"
						onclick={handleAbortMatch}
						class="min-h-11 min-w-11 cursor-pointer border-b-2 border-chalk-line px-6 py-2 font-sub text-2xl text-chalk hover:opacity-80"
					>
						Voltar ao Lobby
					</button>
				{/if}
			</section>
		{/if}
	</div>
{/if}
