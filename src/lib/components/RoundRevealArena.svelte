<script lang="ts">
	import ChalkScale from './ChalkScale.svelte';
	import SpectrumVisualBar from './SpectrumVisualBar.svelte';
	import {
		areaToPercentInt,
		computeScoringZones,
		percentToSignedArea
	} from '$lib/engine/render/rock-area';
	import type { RevealProjection } from '$lib/engine/render/projections';

	interface Props {
		reveal: RevealProjection;
		isHost?: boolean;
		onAbortMatch?: () => void;
	}

	let { reveal, isHost = false, onAbortMatch }: Props = $props();

	let metaScorePct = $derived(areaToPercentInt(percentToSignedArea(reveal.metaAreaPct)));
	let palpiteScorePct = $derived(areaToPercentInt(percentToSignedArea(reveal.palpiteAreaPct)));
	let scoredZones = $derived(computeScoringZones(metaScorePct));
</script>

<section
	class="flex w-full flex-1 flex-col items-center justify-center gap-3 text-center sm:gap-4"
	aria-label="Revelação da Rodada"
>
	<div class="flex flex-col items-center gap-1.5">
		<p class="font-body text-base break-words text-chalk-muted sm:text-lg">
			Dica: "{reveal.dica}"
		</p>
		<p
			role="status"
			aria-live="polite"
			class="chalk-regular font-title text-2xl text-chalk tabular-nums sm:text-3xl"
		>
			{reveal.rotuloSintonia} : +{reveal.pontosGanhos} pontos
		</p>
	</div>

	<ChalkScale
		mode="reveal"
		team={reveal.equipeAtiva}
		targetLado={reveal.metaLado}
		targetHeightPx={reveal.metaHeightPx}
		palpiteAreaPct={reveal.palpiteAreaPct}
		palpiteLado={reveal.palpiteLado}
		palpiteModo={reveal.palpiteDesenho ? 'draw' : 'rock'}
		palpiteDesenho={reveal.palpiteDesenho}
	/>

	<SpectrumVisualBar
		mode="reveal"
		poloEsquerdo={reveal.poloEsquerdo}
		poloDireito={reveal.poloDireito}
		metaPct={metaScorePct}
		palpitePct={palpiteScorePct}
		scoringZones={scoredZones}
	/>

	<p class="chalk-thin font-sub text-lg tabular-nums sm:text-xl">
		<span class="text-team-pato">Pato {reveal.placarA} / {reveal.metaPontuacao}</span>
		<span class="text-chalk-muted" aria-hidden="true">:</span>
		<span class="text-team-ganso">Ganso {reveal.placarB} / {reveal.metaPontuacao}</span>
	</p>

	{#if isHost && onAbortMatch}
		<button
			type="button"
			class="min-h-11 min-w-11 cursor-pointer px-3 font-body text-xs text-chalk-muted transition-colors hover:text-chalk focus-visible:text-chalk focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-chalk/80"
			onclick={onAbortMatch}
		>
			Voltar ao Lobby
		</button>
	{/if}
</section>
