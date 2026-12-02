<script lang="ts">
	import { onMount, type Snippet } from 'svelte';
	import { getGlassStageContext } from './context';
	import { getPresetOpticsMultiplier } from './optics';
	import type { GlassSurfacePreset } from './types';

	interface Props {
		preset?: GlassSurfacePreset;
		radius?: number;
		offsetX?: number;
		offsetY?: number;
		class?: string;
		style?: string;
		role?: string;
		ariaLabel?: string;
		onpointerdown?: (e: PointerEvent) => void;
		onpointermove?: (e: PointerEvent) => void;
		onpointerup?: (e: PointerEvent) => void;
		onpointercancel?: (e: PointerEvent) => void;
		children: Snippet;
	}

	let {
		preset = 'hud',
		radius = 16,
		offsetX = 0,
		offsetY = 0,
		class: className = '',
		style = '',
		role,
		ariaLabel,
		onpointerdown,
		onpointermove,
		onpointerup,
		onpointercancel,
		children
	}: Props = $props();

	const stageCtx = getGlassStageContext();
	let surfaceElement: HTMLElement | null = $state(null);

	onMount(() => {
		if (!stageCtx || !surfaceElement) return;
		return stageCtx.registerSurface(surfaceElement, {
			radiusPx: radius,
			preset,
			offsetX,
			offsetY
		});
	});

	$effect(() => {
		if (!stageCtx || !surfaceElement) return;
		stageCtx.updateSurface(surfaceElement, {
			radiusPx: radius,
			preset
		});
	});

	$effect(() => {
		if (!stageCtx || !surfaceElement) return;
		stageCtx.setSurfaceOffset(surfaceElement, offsetX, offsetY);
	});

	let engineMode = $derived(stageCtx?.engineMode ?? 'optical-css');

	let layerClass = $derived.by(() => {
		if (engineMode === 'webgl') return 'glass-lens-webgl-passthrough';
		if (engineMode === 'reduced-transparency') return 'glass-lens-reduced';
		return 'glass-lens-optical';
	});

	let cssFallbackStyle = $derived.by(() => {
		if (engineMode !== 'optical-css' || !stageCtx) return '';
		const mult = getPresetOpticsMultiplier(preset);
		const opt = stageCtx.optics;
		const softBlur = Math.max(5, Math.round(opt.blur * mult.blurFactor * 3.2));
		return `backdrop-filter: blur(${softBlur}px) saturate(${opt.saturate}) brightness(${opt.brightness}); -webkit-backdrop-filter: blur(${softBlur}px) saturate(${opt.saturate}) brightness(${opt.brightness});`;
	});

	let hostStyle = $derived.by(() => {
		const parts: string[] = [];
		if (offsetX !== 0 || offsetY !== 0) {
			parts.push(`transform: translate3d(${offsetX}px, ${offsetY}px, 0)`);
		}
		if (style) {
			parts.push(style);
		}
		return parts.join('; ');
	});
</script>

<div
	bind:this={surfaceElement}
	{role}
	aria-label={ariaLabel}
	{onpointerdown}
	{onpointermove}
	{onpointerup}
	{onpointercancel}
	class="glass-lens-shell {className}"
	style={hostStyle}
>
	<div class="glass-lens-backdrop {layerClass}" style={cssFallbackStyle}></div>
	<div class="glass-lens-shine"></div>
	<div class="relative z-10">
		{@render children()}
	</div>
</div>
