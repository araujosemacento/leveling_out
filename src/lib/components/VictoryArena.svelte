<script lang="ts">
	import { onDestroy } from 'svelte';
	import ChalkButton from './ChalkButton.svelte';
	import { teamBgClass, teamTextClass } from './scale-geometry';
	import type { VictoryProjection } from '$lib/engine/render/projections';

	interface Props {
		victory: VictoryProjection;
		isHost?: boolean;
		onRematch: () => void;
		onAbortMatch?: () => void;
		onLeaveRoom?: () => void;
	}

	let { victory, isHost = false, onRematch, onAbortMatch, onLeaveRoom }: Props = $props();

	let isRequesting = $state(false);
	let rematchTimer: ReturnType<typeof setTimeout> | null = null;

	function clearRematchTimer() {
		if (rematchTimer) {
			clearTimeout(rematchTimer);
			rematchTimer = null;
		}
	}

	onDestroy(clearRematchTimer);

	let isWo = $derived(victory.motivoFim === 'WO');

	let personalOutcome = $derived.by(() => {
		if (victory.minhaEquipeVenceu === true) return 'Sua equipe venceu a partida!';
		if (victory.minhaEquipeVenceu === false) return 'Não foi dessa vez.';
		return 'Partida encerrada.';
	});

	function handleRematch() {
		if (!victory.podePedirRevanche || isRequesting) return;
		isRequesting = true;
		onRematch();
		clearRematchTimer();
		rematchTimer = setTimeout(() => {
			rematchTimer = null;
			isRequesting = false;
		}, 1500);
	}
</script>

<section
	class="flex w-full flex-1 flex-col items-center justify-center gap-5 text-center sm:gap-6"
	aria-label="Resultado Final da Partida"
>
	<div class="flex flex-col items-center gap-2">
		<p class="font-sub text-base text-chalk-muted sm:text-lg">
			{isWo ? 'Vitória por W.O.' : 'Fim de Partida'}
		</p>
		<h2
			class="chalk-regular font-title text-3xl sm:text-5xl {teamTextClass(victory.vencedorEquipe)}"
		>
			{victory.vencedorNome} venceu!
		</h2>
		<div
			class="chalk-regular -my-1 box-content h-0.5 w-48 max-w-full bg-clip-content py-1 sm:w-64 {teamBgClass(
				victory.vencedorEquipe
			)}"
			aria-hidden="true"
		></div>
		<p role="status" aria-live="polite" class="font-body text-base text-chalk-muted sm:text-lg">
			{personalOutcome}
		</p>
	</div>

	<div
		class="chalk-thin flex items-baseline justify-center gap-6 font-sub text-2xl tabular-nums sm:gap-10 sm:text-3xl"
		aria-label="Placar final"
	>
		<span class="text-team-pato">Pato {victory.placarA}</span>
		<span class="text-chalk-muted" aria-hidden="true">:</span>
		<span class="text-team-ganso">Ganso {victory.placarB}</span>
	</div>

	<dl
		class="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 border-y border-chalk-line/40 px-4 py-3 font-body text-sm text-chalk-muted tabular-nums sm:text-base"
	>
		<div class="flex items-baseline gap-1.5">
			<dt>Rodadas:</dt>
			<dd class="font-code text-chalk">{victory.totalRodadas}</dd>
		</div>
		<div class="flex items-baseline gap-1.5">
			<dt>Precisão média:</dt>
			<dd class="font-code text-chalk">{victory.precisaoMedia}%</dd>
		</div>
		<div class="flex items-baseline gap-1.5">
			<dt>Na Mosca:</dt>
			<dd class="font-code text-chalk">{victory.contagemNaMosca}</dd>
		</div>
		{#if victory.melhorRodada}
			<div class="flex items-baseline gap-1.5">
				<dt>Melhor rodada:</dt>
				<dd class="font-code text-chalk">
					#{victory.melhorRodada.numero} ({Math.max(0, 100 - victory.melhorRodada.diff)}%)
				</dd>
			</div>
		{/if}
	</dl>

	{#if victory.historico.length > 0}
		<details class="w-full max-w-2xl text-left">
			<summary
				class="flex min-h-11 cursor-pointer list-none items-center justify-center font-sub text-base text-chalk-muted transition-colors hover:text-chalk focus-visible:text-chalk focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-chalk/80"
			>
				Histórico das rodadas ({victory.historico.length})
			</summary>
			<ol class="mt-2 max-h-48 divide-y divide-chalk-line/25 overflow-y-auto px-2">
				{#each victory.historico as entry (entry.numero)}
					<li
						class="flex flex-wrap items-baseline justify-between gap-2 py-2 font-body text-sm text-chalk-muted"
					>
						<span class="min-w-0">
							<span class="font-code text-chalk">#{entry.numero}</span>
							<span>
								<span class={teamTextClass(entry.equipe)}>
									{entry.equipe === 'A' ? 'Pato' : 'Ganso'}
								</span>
								: {entry.espectroEsquerda} / {entry.espectroDireita}
							</span>
							{#if entry.dica}
								<span class="text-chalk"> "{entry.dica}"</span>
							{/if}
						</span>
						<span class="shrink-0 font-code text-chalk tabular-nums">
							+{entry.pontos} pts (erro {entry.diff}%)
						</span>
					</li>
				{/each}
			</ol>
		</details>
	{/if}

	<div class="flex flex-col items-center gap-3">
		<ChalkButton
			type="button"
			size="lg"
			class="min-w-44"
			disabled={!victory.podePedirRevanche || isRequesting}
			onclick={handleRematch}
		>
			{isRequesting ? 'Iniciando...' : 'Revanche'}
		</ChalkButton>

		{#if (isHost && onAbortMatch) || onLeaveRoom}
			<div class="flex flex-wrap items-center justify-center gap-4">
				{#if isHost && onAbortMatch}
					<button
						type="button"
						class="min-h-11 min-w-11 cursor-pointer px-3 font-body text-xs text-chalk-muted transition-colors hover:text-chalk focus-visible:text-chalk focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-chalk/80"
						onclick={onAbortMatch}
					>
						Voltar ao Lobby
					</button>
				{/if}

				{#if onLeaveRoom}
					<button
						type="button"
						class="min-h-11 min-w-11 cursor-pointer px-3 font-body text-xs text-chalk-muted transition-colors hover:text-chalk focus-visible:text-chalk focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-chalk/80"
						onclick={onLeaveRoom}
					>
						Sair da partida
					</button>
				{/if}
			</div>
		{/if}
	</div>
</section>
