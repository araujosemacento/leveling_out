<script lang="ts">
	import ActionTip from './ActionTip.svelte';
	import ChalkButton from './ChalkButton.svelte';
	import { teamBgClass, teamTextClass } from './scale-geometry';
	import type { LobbyProjection } from '$lib/engine/render/projections';
	import type { LobbyTeamChoice } from '$lib/engine/types';

	type LobbyMember = LobbyProjection['membrosPato'][number];

	let {
		lobby,
		localPlayerId,
		isStartingMatch,
		onSelectTeam,
		onStartMatch,
		onKickPlayer,
		onBanPlayer
	} = $props<{
		lobby: LobbyProjection | null;
		localPlayerId: string;
		isStartingMatch: boolean;
		onSelectTeam: (team: LobbyTeamChoice) => void;
		onStartMatch: () => void;
		onKickPlayer?: (playerId: string, playerName: string) => void;
		onBanPlayer?: (playerId: string, playerName: string) => void;
	}>();

	let openMenuPlayerId = $state<string | null>(null);
	let menuContainerEl = $state<HTMLDivElement | null>(null);
	const triggerRefs: Record<string, HTMLButtonElement> = {};

	function registerTrigger(node: HTMLButtonElement, id: string) {
		triggerRefs[id] = node;
		return { destroy: () => delete triggerRefs[id] };
	}

	let columns = $derived([
		{
			team: 'A' as LobbyTeamChoice,
			title: 'Pato',
			members: lobby?.membrosPato || [],
			countLabel: `${(lobby?.membrosPato || []).length}/2`,
			canJoin: Boolean(lobby?.podeEscolherPato),
			joinLabel: '+ Entrar'
		},
		{
			team: 'ALEATORIO' as LobbyTeamChoice,
			title: 'Aleatório',
			members: lobby?.membrosAleatorio || [],
			countLabel: '',
			canJoin: true,
			joinLabel: '+ Sortear'
		},
		{
			team: 'B' as LobbyTeamChoice,
			title: 'Ganso',
			members: lobby?.membrosGanso || [],
			countLabel: `${(lobby?.membrosGanso || []).length}/2`,
			canJoin: Boolean(lobby?.podeEscolherGanso),
			joinLabel: '+ Entrar'
		}
	]);

	function closeMenu(restoreFocus = false) {
		const prevId = openMenuPlayerId;
		openMenuPlayerId = null;
		if (restoreFocus && prevId && triggerRefs[prevId]?.isConnected) triggerRefs[prevId].focus();
	}

	function togglePlayerMenu(playerId: string) {
		if (openMenuPlayerId === playerId) return closeMenu(false);
		openMenuPlayerId = playerId;
		queueMicrotask(() =>
			menuContainerEl?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus()
		);
	}

	function handleMenuKeyDown(e: KeyboardEvent) {
		if (!menuContainerEl || (e.key !== 'ArrowDown' && e.key !== 'ArrowUp')) return;
		const items = Array.from(
			menuContainerEl.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')
		);
		if (items.length === 0) return;
		e.preventDefault();
		const idx = items.indexOf(document.activeElement as HTMLButtonElement);
		const delta = e.key === 'ArrowDown' ? 1 : -1;
		items[(idx + delta + items.length) % items.length]?.focus();
	}

	function triggerModeration(action: 'kick' | 'ban', membro: LobbyMember) {
		closeMenu(false);
		if (action === 'kick') onKickPlayer?.(membro.id, membro.nome);
		else onBanPlayer?.(membro.id, membro.nome);
	}

	$effect(() => {
		const currentMenuId = openMenuPlayerId;
		if (!currentMenuId) return;
		const activeId: string = currentMenuId;
		const allMembers = columns.flatMap((c) => c.members);
		if (!allMembers.some((m: LobbyMember) => m.id === activeId)) {
			openMenuPlayerId = null;
			return;
		}

		function onKeyDown(e: KeyboardEvent) {
			if (e.key === 'Escape') {
				e.preventDefault();
				closeMenu(true);
			}
		}

		function onPointerDown(e: PointerEvent) {
			const target = e.target as Node | null;
			if (!target) return;
			const activeTrigger = triggerRefs[activeId];
			if (menuContainerEl?.contains(target) || activeTrigger?.contains(target)) return;
			closeMenu(false);
		}

		document.addEventListener('keydown', onKeyDown);
		document.addEventListener('pointerdown', onPointerDown);

		return () => {
			document.removeEventListener('keydown', onKeyDown);
			document.removeEventListener('pointerdown', onPointerDown);
		};
	});
</script>

{#snippet playerRow(membro: LobbyMember, team: LobbyTeamChoice)}
	<li class="relative flex min-h-11 items-center justify-between gap-2">
		<div class="flex min-w-0 items-center gap-1.5">
			<span class="truncate font-body text-xl text-chalk">{membro.nome}</span>
			{#if membro.isHost}
				<svg
					width="16"
					height="16"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="1.9"
					stroke-linecap="round"
					stroke-linejoin="round"
					class="shrink-0 text-chalk"
					aria-hidden="true"
				>
					<path d="M3 18h18l-1.5-10-4.5 4-3-6-3 6-4.5-4z" />
				</svg>
				<span class="sr-only">Anfitrião</span>
			{/if}
			{#if membro.id === localPlayerId}
				<span
					class="shrink-0 font-body text-xs {team === 'ALEATORIO'
						? 'text-chalk-muted'
						: teamTextClass(team)}">(você)</span
				>
			{/if}
		</div>

		{#if lobby?.isHost && membro.id !== localPlayerId}
			<div class="relative shrink-0">
				<button
					type="button"
					class="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center text-chalk-muted transition-colors hover:text-chalk focus-visible:text-chalk focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-chalk/80"
					use:registerTrigger={membro.id}
					aria-haspopup="menu"
					aria-expanded={openMenuPlayerId === membro.id}
					aria-controls="lobby-menu-{membro.id}"
					aria-label="Ações para {membro.nome}"
					onclick={() => togglePlayerMenu(membro.id)}
				>
					<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
						<circle cx="12" cy="5" r="1.75" />
						<circle cx="12" cy="12" r="1.75" />
						<circle cx="12" cy="19" r="1.75" />
					</svg>
				</button>

				{#if openMenuPlayerId === membro.id}
					<div
						bind:this={menuContainerEl}
						id="lobby-menu-{membro.id}"
						role="menu"
						aria-label="Ações de moderação para {membro.nome}"
						tabindex="-1"
						onkeydown={handleMenuKeyDown}
						class="absolute top-full right-0 z-30 mt-1 flex min-w-36 flex-col border border-chalk-line/75 bg-board-elevated py-1 shadow-lg"
					>
						<button
							type="button"
							role="menuitem"
							class="flex min-h-11 w-full cursor-pointer items-center px-4 text-left font-body text-base text-chalk transition-colors hover:bg-board focus-visible:bg-board focus-visible:outline-none"
							onclick={() => triggerModeration('kick', membro)}
						>
							Expulsar
						</button>
						<button
							type="button"
							role="menuitem"
							class="flex min-h-11 w-full cursor-pointer items-center px-4 text-left font-body text-base text-chalk-danger transition-colors hover:bg-board focus-visible:bg-board focus-visible:outline-none"
							onclick={() => triggerModeration('ban', membro)}
						>
							Banir
						</button>
					</div>
				{/if}
			</div>
		{/if}
	</li>
{/snippet}

<section class="flex w-full flex-col gap-8" aria-label="Distribuição de Equipes">
	<div class="grid grid-cols-1 md:grid-cols-3">
		{#each columns as col, index (col.team)}
			<section
				class="flex flex-col gap-4 px-1 py-4 md:px-3 lg:px-6 {index < 2
					? 'border-b border-chalk-line/35 md:border-r md:border-b-0'
					: ''}"
			>
				<header class="flex flex-col gap-2">
					<div class="flex min-h-11 items-center justify-between gap-2">
						<h2 class="chalk-regular font-sub text-2xl {teamTextClass(col.team)}">{col.title}</h2>
						{#if col.team === 'ALEATORIO'}
							<ActionTip
								text="Jogadores nesta coluna serão sorteados entre as equipes ao iniciar a partida."
								label="Explicação da coluna Aleatório"
							/>
						{:else}
							<span class="chalk-regular font-body text-base text-chalk-muted tabular-nums">
								{col.countLabel}
							</span>
						{/if}
					</div>
					<div
						class="chalk-regular -my-1 box-content h-0.5 w-full bg-clip-content py-1 {teamBgClass(
							col.team
						)}"
						aria-hidden="true"
					></div>
				</header>

				<ul class="flex flex-1 flex-col gap-2 md:min-h-24">
					{#each col.members as membro (membro.id)}
						{@render playerRow(membro, col.team)}
					{/each}
				</ul>

				<div class="min-h-11">
					{#if lobby?.minhaEquipe !== col.team && col.canJoin}
						<button
							type="button"
							class="min-h-11 min-w-11 cursor-pointer self-start px-2 font-body text-base text-chalk-muted transition-colors hover:text-chalk focus-visible:text-chalk focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-chalk/80"
							onclick={() => onSelectTeam(col.team)}
						>
							{col.joinLabel}
						</button>
					{/if}
				</div>
			</section>
		{/each}
	</div>

	<div class="flex flex-col items-center gap-2 pt-2 text-center">
		{#if lobby?.isHost}
			<ChalkButton
				type="button"
				class="min-w-40"
				disabled={!lobby?.podeIniciarPartida || isStartingMatch}
				onclick={onStartMatch}
			>
				{isStartingMatch ? 'Iniciando...' : 'Iniciar'}
			</ChalkButton>
			<p
				class="min-h-5 font-body text-sm text-chalk-muted tabular-nums transition-opacity duration-150 {lobby?.quorumCompleto
					? 'opacity-0'
					: 'opacity-100'}"
				aria-hidden={lobby?.quorumCompleto}
			>
				Aguardando jogadores ({lobby?.totalJogadores || 0}/4)
			</p>
		{:else}
			<p class="min-h-7 font-body text-lg text-chalk-muted tabular-nums">
				{lobby?.quorumCompleto
					? 'Aguardando anfitrião...'
					: `Aguardando jogadores (${lobby?.totalJogadores || 0}/4)...`}
			</p>
		{/if}
	</div>
</section>
