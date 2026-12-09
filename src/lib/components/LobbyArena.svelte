<script lang="ts">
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
</script>

{#snippet playerRow(membro: LobbyMember)}
	<li class="flex min-h-11 items-center justify-between gap-2">
		<div class="flex min-w-0 items-baseline gap-2">
			<span class="truncate font-body text-xl text-chalk">{membro.nome}</span>
			{#if membro.isHost}
				<span class="font-body text-xs text-chalk-muted">[Anfitrião]</span>
			{/if}
			{#if membro.id === localPlayerId}
				<span class="font-body text-xs text-chalk-faint">(você)</span>
			{/if}
		</div>

		{#if lobby?.isHost && membro.id !== localPlayerId}
			<div class="flex shrink-0 items-center gap-1">
				<button
					type="button"
					onclick={() => onKickPlayer?.(membro.id, membro.nome)}
					class="min-h-11 min-w-11 cursor-pointer px-2 font-body text-xs text-chalk-muted underline hover:text-chalk"
					aria-label="Expulsar {membro.nome} da sala"
				>
					Expulsar
				</button>
				<button
					type="button"
					onclick={() => onBanPlayer?.(membro.id, membro.nome)}
					class="min-h-11 min-w-11 cursor-pointer px-2 font-body text-xs text-chalk-danger underline hover:opacity-80"
					aria-label="Banir {membro.nome} da sala"
				>
					Banir
				</button>
			</div>
		{/if}
	</li>
{/snippet}

{#snippet teamColumn(
	title: string,
	team: 'A' | 'B',
	members: LobbyMember[],
	canJoin: boolean,
	hasBorderRight: boolean
)}
	<section
		class="flex flex-col gap-4 px-2 py-4 sm:px-6 {hasBorderRight
			? 'border-b border-chalk-line/35 md:border-r md:border-b-0'
			: ''}"
	>
		<header class="flex items-baseline justify-between border-b-2 border-chalk-line pb-2">
			<h2 class="font-sub text-2xl text-chalk">{title}</h2>
			<span class="font-body text-base text-chalk-muted">{members.length}/2</span>
		</header>

		<ul class="flex flex-1 flex-col gap-2">
			{#each members as membro (membro.id)}
				{@render playerRow(membro)}
			{/each}
		</ul>

		{#if lobby?.minhaEquipe !== team && canJoin}
			<button
				type="button"
				onclick={() => onSelectTeam(team)}
				class="min-h-11 min-w-11 cursor-pointer self-start px-2 font-body text-base text-chalk-faint underline hover:text-chalk"
			>
				+ Entrar
			</button>
		{/if}
	</section>
{/snippet}

<section class="flex w-full flex-col gap-8" aria-label="Distribuição de Equipes">
	<div class="grid grid-cols-1 md:grid-cols-3">
		{@render teamColumn(
			'Pato',
			'A',
			lobby?.membrosPato || [],
			Boolean(lobby?.podeEscolherPato),
			true
		)}

		<section
			class="flex flex-col gap-4 border-b border-chalk-line/35 px-2 py-4 sm:px-6 md:border-r md:border-b-0"
		>
			<header class="flex items-baseline justify-between border-b-2 border-chalk-line pb-2">
				<h2 class="font-sub text-2xl text-chalk">Aleatório</h2>
				<span class="font-body text-base text-chalk-muted">
					{(lobby?.membrosAleatorio || []).length}
				</span>
			</header>

			<ul class="flex flex-1 flex-col gap-2">
				{#each lobby?.membrosAleatorio || [] as membro (membro.id)}
					{@render playerRow(membro)}
				{/each}
			</ul>

			{#if lobby?.minhaEquipe !== 'ALEATORIO'}
				<button
					type="button"
					onclick={() => onSelectTeam('ALEATORIO')}
					class="min-h-11 min-w-11 cursor-pointer self-start px-2 font-body text-base text-chalk-faint underline hover:text-chalk"
				>
					+ Sortear
				</button>
			{/if}
		</section>

		{@render teamColumn(
			'Ganso',
			'B',
			lobby?.membrosGanso || [],
			Boolean(lobby?.podeEscolherGanso),
			false
		)}
	</div>

	<div class="flex flex-col items-center gap-2 pt-2 text-center">
		{#if lobby?.isHost}
			<button
				type="button"
				onclick={onStartMatch}
				disabled={!lobby?.podeIniciarPartida || isStartingMatch}
				class="min-h-11 min-w-11 cursor-pointer border-b-2 border-transparent px-6 py-2 font-sub text-3xl text-chalk transition-colors hover:border-chalk disabled:cursor-not-allowed disabled:opacity-40 sm:text-4xl"
			>
				{isStartingMatch ? 'Iniciando...' : 'Iniciar'}
			</button>
			{#if !lobby?.quorumCompleto}
				<p class="font-body text-sm text-chalk-muted">
					Aguardando jogadores ({lobby?.totalJogadores || 0}/4)
				</p>
			{/if}
		{:else}
			<p class="font-body text-lg text-chalk-muted">
				{lobby?.quorumCompleto
					? 'Aguardando anfitrião iniciar...'
					: `Aguardando jogadores (${lobby?.totalJogadores || 0}/4)...`}
			</p>
		{/if}
	</div>
</section>
