<script lang="ts">
	import { untrack } from 'svelte';
	import FluentRockIcon from './FluentRockIcon.svelte';
	import ScaleDrawCanvas from './ScaleDrawCanvas.svelte';
	import * as geo from './scale-geometry';
	import type { ChalkScaleProps } from './scale-geometry';
	import type { ScaleMode } from '$lib/engine/types';

	let {
		mode,
		team = null,
		targetLado = 'none',
		targetHeightPx = null,
		palpiteAreaPct = 50,
		palpiteLado = 'none',
		palpiteModo = 'rock',
		palpiteDesenho = null,
		disabled = false,
		isTouchMode = $bindable(false),
		onScaleChange
	}: ChalkScaleProps = $props();

	let hasFinePointer = $state(true);
	let forceTouchMode = $state(false);
	$effect(() => {
		isTouchMode = !hasFinePointer || forceTouchMode;
	});
	let localSignedArea = $state(0);
	let localModo = $state<ScaleMode>('rock');
	let localDesenho = $state('');
	let clearToken = $state(0);
	let lastPropPct = 50;
	let lastPropModo: ScaleMode = 'rock';
	let lastPropDesenho = '';
	let syncedOnce = false;
	let dragState = $state<geo.PanDragState | null>(null);
	let canvasDragging = $state(false);
	let isDragging = $derived(dragState !== null || canvasDragging);

	$effect(() => geo.watchFinePointer((v) => (hasFinePointer = v)));

	$effect(() => {
		const [pct, lado, modo, rawDes] = [palpiteAreaPct, palpiteLado, palpiteModo, palpiteDesenho];
		if (untrack(() => dragState !== null || canvasDragging)) return;
		const diff = geo.computeScalePropSync(pct, lado, modo, rawDes, {
			synced: syncedOnce,
			pct: lastPropPct,
			modo: lastPropModo,
			desenho: lastPropDesenho
		});
		if (!diff.changed) return;
		syncedOnce = true;
		lastPropModo = localModo = modo;
		lastPropDesenho = localDesenho = diff.desenho;
		if (diff.areaChanged) {
			lastPropPct = pct;
			localSignedArea = diff.signedArea;
			if (diff.shouldClear) clearToken += 1;
		}
	});

	let view = $derived(
		geo.computeScaleView({
			mode,
			targetLado,
			targetHeightPx,
			palpiteAreaPct,
			palpiteLado,
			palpiteModo,
			palpiteDesenho,
			localSignedArea,
			localModo,
			localDesenho
		})
	);

	function emitScale(signedArea: number, modo: ScaleMode, desenho?: string): void {
		const { clamped, pct, payload } = geo.buildScalePayload(signedArea, modo, desenho);
		localSignedArea = clamped;
		localModo = modo;
		if (desenho !== undefined) localDesenho = desenho;
		lastPropPct = pct;
		onScaleChange?.(payload);
	}

	function onCanvasArea(p: { side: 'left' | 'right'; areaPx2: number; previewDataUrl?: string }) {
		if (disabled || mode !== 'guess') return;
		if (p.areaPx2 <= 0) {
			if (view.guessSide === p.side) emitScale(0, 'draw', '');
			return;
		}
		emitScale(geo.signedAreaFromSideAndArea(p.side, p.areaPx2), 'draw', p.previewDataUrl);
	}

	function startPanTouch(side: 'left' | 'right', e: PointerEvent, panEl: HTMLElement | null): void {
		if (disabled || mode !== 'guess' || dragState !== null) return;
		if (e.pointerType === 'mouse' && hasFinePointer) return;
		if (e.pointerType === 'touch') forceTouchMode = true;
		const res = geo.resolveScaleTouchDrag(
			side,
			e,
			panEl ?? (e.currentTarget as HTMLElement),
			view.guessSide,
			view.guessHeightPx
		);
		if (res.signedArea !== undefined) emitScale(res.signedArea, 'rock', '');
		dragState = res.dragState;
	}

	function movePanTouch(side: 'left' | 'right', e: PointerEvent): void {
		if (!dragState || e.pointerId !== dragState.pointerId || side !== dragState.side) return;
		if (disabled || mode !== 'guess') return;
		emitScale(
			geo.computeDraggedSignedArea(side, dragState.startH, e.clientY - dragState.startY),
			'rock',
			''
		);
	}

	function endPanTouch(side: 'left' | 'right', e: PointerEvent): void {
		if (!dragState || e.pointerId !== dragState.pointerId || side !== dragState.side) return;
		dragState = null;
		geo.togglePointerCapture(e.currentTarget as HTMLElement, e.pointerId, false);
	}

	function handleSliderKeyDown(e: KeyboardEvent): void {
		if (disabled || mode !== 'guess') return;
		const nextPct = geo.resolveSliderKeyPct(e.key, e.shiftKey, view.currentSliderPct);
		if (nextPct === null) return;
		e.preventDefault();
		clearToken += 1;
		emitScale(geo.percentToSignedArea(nextPct), 'rock', '');
	}

	function onRootPointerDown(e: PointerEvent): void {
		if (e.pointerType === 'touch') forceTouchMode = true;
		else if (e.pointerType === 'mouse' && hasFinePointer) forceTouchMode = false;
	}
</script>

{#snippet panDisplay(side: 'left' | 'right')}
	{#if (mode === 'clue' || mode === 'reveal') && targetLado === side && targetHeightPx != null && targetHeightPx > 0}
		<div class="pointer-events-none absolute inset-0 flex items-end justify-center">
			<FluentRockIcon heightPx={targetHeightPx} slotHeight={geo.PAN_SLOT_HEIGHT} />
		</div>
	{/if}
	{#if mode !== 'clue' && view.guessSide === side && (mode === 'reveal' || mode === 'readonly' || isTouchMode || view.guessModo === 'rock')}
		<div class="pointer-events-none absolute inset-0 flex items-end justify-center">
			{#if (mode === 'reveal' || view.guessModo === 'draw') && view.safeGuessDesenho}
				<img
					src={view.safeGuessDesenho}
					alt="Desenho na balança"
					class="pointer-events-none h-full w-full object-contain {mode === 'reveal'
						? 'opacity-55'
						: ''}"
				/>
			{:else if view.guessHeightPx > 0}
				<FluentRockIcon
					heightPx={view.guessHeightPx}
					slotHeight={geo.PAN_SLOT_HEIGHT}
					opacity={mode === 'reveal' ? 0.55 : 1}
					outlineOnly={mode === 'reveal' && targetLado === side}
				/>
			{/if}
		</div>
	{/if}
{/snippet}

<div
	role="group"
	aria-label="Balança de pesos"
	class="flex w-full flex-col items-center gap-3"
	onpointerdowncapture={onRootPointerDown}
>
	<div class="relative mx-auto aspect-square w-full max-w-[min(22rem,36dvh)]">
		<svg
			viewBox="0 0 {geo.SCALE_VIEWBOX} {geo.SCALE_VIEWBOX}"
			class="block h-full w-full {geo.teamTextClass(team)}"
			fill="none"
			stroke="currentColor"
			aria-hidden="true"
		>
			<path d="M216.605 149.145v-76.42" stroke-width="7" stroke-linecap="round" />
			<path d="M216.555 72.675h.1" stroke-width="18" stroke-linecap="round" />
			<g
				class={isDragging ? 'transition-none' : 'transition-transform duration-200 ease-out'}
				style="transform: rotate({view.beamAngleDeg}deg); transform-origin: {geo.SCALE_PIVOT_X}px {geo.SCALE_PIVOT_Y}px;"
			>
				<path
					d={geo.SCALE_BEAM_D}
					stroke-width="7"
					stroke-linecap="round"
					stroke-linejoin="round"
				/>
			</g>
			<circle
				cx={geo.SCALE_PIVOT_X}
				cy={geo.SCALE_PIVOT_Y}
				r="23.8"
				fill="currentColor"
				stroke="none"
			/>
			<path d={geo.SCALE_CRESCENT_D} fill="#1c1c1c" stroke="none" opacity="0.35" />
			{#each geo.SCALE_PANS as pan (pan.side)}
				{@const offset = view.panOffsets[pan.side]}
				<g
					class={isDragging ? 'transition-none' : 'transition-transform duration-200 ease-out'}
					style="transform: translate({offset.dx}px, {offset.dy}px);"
				>
					<path d={pan.hangerD} stroke-width="3.5" stroke-linejoin="round" />
					<path
						d={pan.bowlD}
						stroke-width="5"
						stroke-linejoin="round"
						fill="currentColor"
						fill-opacity="0.06"
					/>
				</g>
			{/each}
		</svg>
		{#each geo.SCALE_PANS as pan (pan.side)}
			<div
				role="group"
				aria-label={pan.label}
				class="pointer-events-none absolute flex items-end justify-center {isDragging
					? 'transition-none'
					: 'transition-transform duration-200 ease-out'}"
				style={geo.panSlotStyle(pan.ax, pan.panY, view.panOffsets[pan.side])}
				onpointermove={(e) => movePanTouch(pan.side, e)}
				onpointerup={(e) => endPanTouch(pan.side, e)}
				onpointercancel={(e) => endPanTouch(pan.side, e)}
			>
				{@render panDisplay(pan.side)}
				{#if mode === 'guess' && !isTouchMode}
					<div class="pointer-events-auto absolute inset-0">
						<ScaleDrawCanvas
							side={pan.side}
							active={view.guessSide === pan.side}
							{disabled}
							externalClearToken={clearToken}
							initialDesenho={view.guessSide === pan.side && view.guessModo === 'draw'
								? view.safeGuessDesenho
								: ''}
							onDragStateChange={(d) => (canvasDragging = d)}
							onTouchStart={(e) =>
								startPanTouch(
									pan.side,
									e,
									(e.currentTarget as HTMLElement).closest('[role="group"]')
								)}
							onAreaChange={onCanvasArea}
						/>
					</div>
				{:else if mode === 'guess' && isTouchMode}
					<button
						type="button"
						class="pointer-events-auto absolute inset-0 flex min-h-11 min-w-11 touch-none items-end justify-center bg-transparent focus-visible:outline-2 focus-visible:outline-chalk/80"
						aria-label={pan.label}
						{disabled}
						onpointerdown={(e) =>
							startPanTouch(pan.side, e, (e.currentTarget as HTMLElement).parentElement)}
					>
						<span class="sr-only">{pan.label}</span>
					</button>
				{/if}
			</div>
		{/each}
	</div>
	{#if mode === 'guess'}
		<div
			role="slider"
			tabindex={disabled ? -1 : 0}
			aria-label="Calibração do peso na balança"
			aria-valuemin={0}
			aria-valuemax={100}
			aria-valuenow={view.currentSliderPct}
			aria-valuetext="{view.currentSliderPct}%"
			aria-disabled={disabled ? 'true' : undefined}
			onkeydown={handleSliderKeyDown}
			class="sr-only focus-visible:not-sr-only focus-visible:px-3 focus-visible:py-1 focus-visible:font-body focus-visible:text-xs focus-visible:text-chalk focus-visible:outline-2 focus-visible:outline-chalk/80"
		>
			Calibração por teclado: {view.currentSliderPct}% (use as setas)
		</div>
	{/if}
</div>
