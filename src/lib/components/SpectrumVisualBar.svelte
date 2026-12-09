<script lang="ts">
	import type { ScoringZone } from '$lib/engine/render/rock-area';

	let {
		poloEsquerdo,
		poloDireito,
		markerPct = null,
		mode = 'live',
		metaPct = null,
		palpitePct = null,
		scoringZones = []
	}: {
		poloEsquerdo: string;
		poloDireito: string;
		markerPct?: number | null;
		mode?: 'live' | 'reveal';
		metaPct?: number | null;
		palpitePct?: number | null;
		scoringZones?: ScoringZone[];
	} = $props();

	const clampPct = (val: number | null | undefined) =>
		val == null || !Number.isFinite(val) ? null : Math.max(0, Math.min(100, val));

	const ZONE_COLOR: Record<ScoringZone['tier'], string> = {
		PERTO: 'var(--zone-near)',
		MUITO_PERTO: 'var(--zone-close)',
		NA_MOSCA: 'var(--zone-bullseye)'
	};

	let safeMarkerPct = $derived(clampPct(markerPct));
	let safeMetaPct = $derived(clampPct(metaPct));
	let safePalpitePct = $derived(clampPct(palpitePct));
	let orderedZones = $derived(
		[...scoringZones]
			.sort((a, b) => a.points - b.points)
			.map((zone) => {
				const startPct = clampPct(zone.startPct) ?? 0;
				const endPct = Math.max(startPct, clampPct(zone.endPct) ?? startPct);
				return { ...zone, startPct, endPct };
			})
	);
</script>

<div
	role="group"
	class="flex w-full max-w-md flex-col gap-2 select-none"
	aria-label="Espectro: {poloEsquerdo} até {poloDireito}"
>
	<div class="flex items-baseline justify-between gap-4 font-sub text-sm sm:text-base">
		<span class="text-left text-chalk">{poloEsquerdo}</span>
		<span class="text-right text-chalk">{poloDireito}</span>
	</div>
	{#if mode === 'reveal' && safeMetaPct !== null}
		<div class="relative h-5 w-full">
			<span
				class="absolute bottom-0 font-body text-xs whitespace-nowrap"
				style="left: {safeMetaPct}%; transform: translateX(-{safeMetaPct}%); color: var(--zone-bullseye);"
				>Meta</span
			>
		</div>
	{/if}
	<div class="relative flex h-6 w-full items-center">
		<span class="h-4 w-0.5 shrink-0 bg-chalk-line" aria-hidden="true"></span>
		<div class="relative h-0.5 flex-1 bg-chalk-line/70">
			<span
				class="absolute top-1/2 left-1/2 h-3 w-0.5 -translate-x-1/2 -translate-y-1/2 bg-chalk-faint"
				aria-hidden="true"
			></span>
			{#if mode === 'reveal'}
				{#each orderedZones as zone (zone.tier)}
					<span
						class="absolute top-1/2 h-2 -translate-y-1/2 opacity-90"
						style="left: {zone.startPct}%; width: {zone.endPct -
							zone.startPct}%; background-color: {ZONE_COLOR[zone.tier]};"
						aria-hidden="true"
					></span>
				{/each}
				{#if safeMetaPct !== null}
					<span
						class="absolute top-1/2 h-5 w-0.5 -translate-x-1/2 -translate-y-1/2"
						style="left: {safeMetaPct}%; background-color: var(--zone-bullseye);"
						aria-hidden="true"
					></span>
				{/if}
				{#if safePalpitePct !== null}
					<span
						class="absolute top-1/2 h-5 w-1 -translate-x-1/2 -translate-y-1/2 bg-chalk"
						style="left: {safePalpitePct}%;"
						aria-hidden="true"
					></span>
				{/if}
			{:else if safeMarkerPct !== null}
				<span
					class="absolute top-1/2 h-5 w-1 -translate-x-1/2 -translate-y-1/2 bg-chalk transition-[left] duration-150 ease-out"
					style="left: {safeMarkerPct}%;"
					aria-hidden="true"
				></span>
			{/if}
		</div>
		<span class="h-4 w-0.5 shrink-0 bg-chalk-line" aria-hidden="true"></span>
	</div>
	{#if mode === 'reveal'}
		{#if safePalpitePct !== null}
			<div class="relative h-5 w-full">
				<span
					class="absolute top-0 font-body text-xs whitespace-nowrap text-chalk"
					style="left: {safePalpitePct}%; transform: translateX(-{safePalpitePct}%);">Palpite</span
				>
			</div>
		{/if}
		{#if orderedZones.length > 0}
			<div
				class="flex flex-wrap items-center justify-center gap-4 pt-1 font-code text-xs text-chalk-muted"
			>
				{#each orderedZones as zone (zone.tier)}
					<span class="border-b-2 pb-0.5" style="border-color: {ZONE_COLOR[zone.tier]};"
						>+{zone.points}</span
					>
				{/each}
			</div>
		{/if}
	{/if}
</div>
