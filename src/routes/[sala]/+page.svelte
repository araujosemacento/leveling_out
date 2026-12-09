<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { GameEngine, type GameState, type LobbyTeamChoice } from '$lib/engine';
	import { validateNickname } from '$lib/engine/input/sanitize';
	import { GameSocket } from '$lib/network/game-socket';
	import LobbyArena from '$lib/components/LobbyArena.svelte';
	import NicknameModal from '$lib/components/NicknameModal.svelte';
	import PptArena from '$lib/components/PptArena.svelte';
	import RoomHeader from '$lib/components/RoomHeader.svelte';
	import RoundClueArena from '$lib/components/RoundClueArena.svelte';
	import RoundGuessArena from '$lib/components/RoundGuessArena.svelte';
	import RoundRevealArena from '$lib/components/RoundRevealArena.svelte';
	import SpectrumPickerArena from '$lib/components/SpectrumPickerArena.svelte';
	import TeamWatermarks from '$lib/components/TeamWatermarks.svelte';
	import VictoryArena from '$lib/components/VictoryArena.svelte';
	import * as roomHelpers from './room-helpers';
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
	let copyError = $state('');
	let avisoTemporario = $state('');
	let avisoTimeout: ReturnType<typeof setTimeout> | null = null;
	let isStartingMatch = $state(false);
	let hasJoinedSession = $state(false);
	let isReconnecting = $state(false);
	let engine = $state<GameEngine | null>(null);
	let gameState = $state<GameState | null>(null);
	let vm = $derived(roomHelpers.getRoomViewModel(engine, gameState, localPlayerId));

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
		hasJoinedSession = false;
		isReconnecting = false;
	}

	function redirecionarComAlerta(motivo: string) {
		pararCiclosDeRede();
		roomHelpers.clearRoomSession(motivo);
		goto(resolve('/'));
	}

	function marcarSessaoAtiva() {
		hasJoinedSession = true;
		isReconnecting = false;
		statusConexao = 'CONECTADO';
	}

	function inicializarSocket() {
		socket = new GameSocket({
			onWelcome: (w) => {
				salvarCredenciaisLocais(w.playerId, w.sessionToken, w.nome || playerName);
				marcarSessaoAtiva();
			},
			onSync: (snapshot) => {
				aplicarSnapshotNaEngine(snapshot);
				marcarSessaoAtiva();
			},
			onSliderStream: (pos, scale) => {
				if (gameState?.fase === 'RODADA_PALPITE')
					engine?.updateScalePreview({ posicao: pos, ...scale });
			},
			onKicked: (m) => redirecionarComAlerta(m || 'Você foi expulso da sala pelo anfitrião.'),
			onBanned: (m) =>
				redirecionarComAlerta(
					m || 'Você foi banido desta sala pelo anfitrião e não poderá retornar deste dispositivo.'
				),
			onNotification: (msg) => mostrarAviso(msg),
			onError: (msg) => {
				if ((!hasJoinedSession && statusConexao !== 'ERRO') || msg === '') {
					if (roomHelpers.isRoomEntryBlockedError(msg)) socket?.desconectar();
					hasJoinedSession = false;
					isReconnecting = false;
					erroIngresso = msg;
					statusConexao = 'AGUARDANDO_APELIDO';
				} else {
					mostrarAviso(msg);
				}
			},
			onStatusChange: (s) => {
				if (hasJoinedSession) {
					isReconnecting = s !== 'CONECTADO';
					return;
				}
				if (
					s === 'CONECTANDO' &&
					statusConexao !== 'AGUARDANDO_APELIDO' &&
					statusConexao !== 'VERIFICANDO'
				) {
					statusConexao = 'CONECTANDO';
				}
			}
		});
	}

	function verificarSessaoExistente() {
		statusConexao = 'VERIFICANDO';
		erroIngresso = '';
		const saved = roomHelpers.loadRoomSession();
		if (saved.name) rawNickname = saved.name;

		if (saved.roomCode === roomCode && saved.playerId && saved.token) {
			localPlayerId = saved.playerId;
			sessionToken = saved.token;
			playerName = saved.name || 'Jogador';
			inicializarEngine();
			socket?.conectar(roomCode, saved.playerId, saved.token, playerName);
		} else {
			statusConexao = 'AGUARDANDO_APELIDO';
		}
	}

	function salvarCredenciaisLocais(id: string, token: string, nome: string) {
		localPlayerId = id;
		sessionToken = token;
		playerName = nome;
		engine?.setPlayer(id, nome, 'ALEATORIO');
		roomHelpers.saveRoomSession(roomCode, id, token, nome);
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
		const pendingTarget = pendingTeamChoice ? pendingTeamChoice.target : null;
		engine.reconcileFullSync(roomHelpers.buildFullSyncPayload(snap, localPlayerId, pendingTarget));

		if (snap.ppt?.meuLance) engine.setMeuLancePpt(snap.ppt.meuLance);
		if (pendingTeamChoice) {
			const me = (snap.jogadores || []).find((j: any) => (j.playerId || j.id) === localPlayerId);
			if (snap.fase !== 'LOBBY' || me?.equipe === pendingTeamChoice.target) {
				pendingTeamChoice = null;
				if (pendingTeamTimeout) clearTimeout(pendingTeamTimeout);
			}
		}
	}

	function solicitarTrocaEquipe(targetEquipe: LobbyTeamChoice) {
		if (!vm.lobby || statusConexao !== 'CONECTADO' || vm.lobby.minhaEquipe === targetEquipe) return;
		const limitError = roomHelpers.getTeamSwitchError(targetEquipe, vm.lobby);
		if (limitError) return mostrarAviso(limitError);
		if (pendingTeamTimeout) clearTimeout(pendingTeamTimeout);
		pendingTeamChoice = { target: targetEquipe, timestamp: Date.now() };
		pendingTeamTimeout = setTimeout(() => (pendingTeamChoice = null), 3500);
		socket?.escolherEquipe(targetEquipe);
	}

	const actions = roomHelpers.createRoomActions(() => ({
		isConnected: statusConexao === 'CONECTADO',
		isHost: vm.isHost,
		fase: gameState?.fase,
		engine,
		socket,
		ppt: vm.ppt,
		spectrumPicker: vm.spectrumPicker,
		scaleRound: vm.scaleRound,
		victory: vm.victory
	}));

	function handleIniciarPartida() {
		if (!vm.lobby?.podeIniciarPartida || isStartingMatch || statusConexao !== 'CONECTADO') return;
		isStartingMatch = true;
		socket?.iniciarPartida();
		setTimeout(() => (isStartingMatch = false), 1000);
	}

	function handleModerarJogador(acao: 'kick' | 'ban', alvoPlayerId: string, alvoNome: string) {
		if (!vm.isHost || statusConexao !== 'CONECTADO') return;
		const { confirmText, noticeText } = roomHelpers.getModerationMessages(acao, alvoNome);
		if (!confirm(confirmText)) return;
		if (acao === 'kick') socket?.expulsarJogador(alvoPlayerId);
		else socket?.banirJogador(alvoPlayerId);
		mostrarAviso(noticeText);
	}

	async function copyRoomLink() {
		copyError = '';
		const err = await roomHelpers.copyCurrentUrl();
		if (err) {
			copyError = err;
			setTimeout(() => (copyError = ''), 3500);
			return;
		}
		copied = true;
		setTimeout(() => (copied = false), 2500);
	}
</script>

<svelte:head><title>{vm.phaseLabel} : Sala {roomCode} : Leveling Out</title></svelte:head>

<TeamWatermarks
	visible={statusConexao !== 'CONECTADO' || vm.mostrarMarcasAgua}
	celebrating={statusConexao === 'CONECTADO' && vm.emFaseVitoria}
/>

<NicknameModal
	isOpen={statusConexao === 'AGUARDANDO_APELIDO' || statusConexao === 'CONECTANDO'}
	{roomCode}
	{statusConexao}
	bind:erroIngresso
	bind:rawNickname
	onSubmit={handleEntrarComApelido}
/>

{#if statusConexao === 'VERIFICANDO'}
	<p class="m-auto px-4 text-center font-body text-base text-chalk-muted">Conectando à sala...</p>
{:else if statusConexao === 'CONECTADO'}
	<div
		class="relative z-10 mx-auto flex w-full max-w-5xl flex-1 flex-col justify-between gap-4 px-4 py-4 sm:gap-5 sm:px-8 sm:py-5"
	>
		<RoomHeader
			{roomCode}
			totalJogadores={vm.totalJogadores}
			{copied}
			{copyError}
			subtitle={vm.headerMeta.subtitle}
			countdownIso={vm.headerMeta.countdownIso}
			onCopyLink={copyRoomLink}
		/>
		{#if avisoTemporario || isReconnecting}
			<p
				role="status"
				aria-live="polite"
				class="pointer-events-none fixed top-3 left-1/2 z-40 -translate-x-1/2 bg-board/95 px-4 py-1.5 text-center font-body text-sm {avisoTemporario
					? 'text-chalk-danger'
					: 'text-chalk-muted'}"
			>
				{avisoTemporario || 'Reconectando à sala...'}
			</p>
		{/if}
		{#if gameState?.fase === 'LOBBY'}
			<LobbyArena
				lobby={vm.lobby}
				{localPlayerId}
				{isStartingMatch}
				onSelectTeam={solicitarTrocaEquipe}
				onStartMatch={handleIniciarPartida}
				onKickPlayer={(id, nome) => handleModerarJogador('kick', id, nome)}
				onBanPlayer={(id, nome) => handleModerarJogador('ban', id, nome)}
			/>
		{:else if vm.emFasePpt}
			<PptArena
				ppt={vm.ppt}
				isHost={vm.isHost}
				onSelectMove={actions.sendPpt}
				onAbortMatch={actions.abortMatch}
			/>
		{:else if vm.emFaseEspectro}
			<SpectrumPickerArena
				picker={vm.spectrumPicker}
				partnerName={vm.parceiroAtivoNome}
				isHost={vm.isHost}
				onPreSelect={actions.preSelectSpectrum}
				onVote={actions.voteSpectrum}
				onConfirm={actions.confirmSpectrum}
				onAbortMatch={actions.abortMatch}
			/>
		{:else if gameState?.fase === 'RODADA_DICA' && vm.scaleRound}
			<RoundClueArena
				proj={vm.scaleRound}
				isHost={vm.isHost}
				onSubmitClue={actions.submitClue}
				onAbortMatch={actions.abortMatch}
			/>
		{:else if gameState?.fase === 'RODADA_PALPITE' && vm.scaleRound}
			<RoundGuessArena
				proj={vm.scaleRound}
				isHost={vm.isHost}
				onScaleChange={actions.updateScale}
				onConfirmGuess={actions.confirmGuess}
				onAbortMatch={actions.abortMatch}
			/>
		{:else if vm.emFaseRevelacao && vm.reveal}
			<RoundRevealArena reveal={vm.reveal} isHost={vm.isHost} onAbortMatch={actions.abortMatch} />
		{:else if vm.emFaseVitoria && vm.victory}
			<VictoryArena
				victory={vm.victory}
				isHost={vm.isHost}
				onRematch={actions.requestRematch}
				onAbortMatch={actions.abortMatch}
				onLeaveRoom={() => redirecionarComAlerta('')}
			/>
		{:else}
			<p class="my-auto text-center font-body text-base text-chalk-muted">Sincronizando fase...</p>
		{/if}
	</div>
{/if}
