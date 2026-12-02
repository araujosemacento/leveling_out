<script lang="ts">
	import { onDestroy, onMount, type Snippet } from 'svelte';
	import { SvelteMap } from 'svelte/reactivity';
	import { setGlassStageContext } from './context';
	import {
		clampFboScale,
		clampOpticsConfig,
		DEFAULT_FBO_SCALE,
		DEFAULT_OPTICS_CONFIG
	} from './optics';
	import type {
		GlassBackdropScene,
		GlassEngineMode,
		GlassOpticsConfig,
		GlassRenderBackend,
		GlassRendererStats,
		GlassSurfaceOptions,
		GlassTheme
	} from './types';
	import { LiquidGlassRenderer } from './webgl-renderer';

	interface Props {
		theme: GlassTheme;
		scene: GlassBackdropScene;
		engineMode?: GlassEngineMode;
		optics?: Partial<GlassOpticsConfig>;
		fboScale?: number;
		onStats?: (stats: GlassRendererStats) => void;
		class?: string;
		children: Snippet;
	}

	let {
		theme,
		scene,
		engineMode = 'webgl',
		optics = {},
		fboScale = DEFAULT_FBO_SCALE,
		onStats,
		class: className = '',
		children
	}: Props = $props();

	let stageElement: HTMLElement | null = $state(null);
	let canvasElement: HTMLCanvasElement | null = $state(null);
	let renderer: GlassRenderBackend | null = $state(null);
	let webglReady = $state(false);

	const pendingSurfaces = new SvelteMap<
		HTMLElement,
		{ options: GlassSurfaceOptions; unregister?: () => void }
	>();

	let safeOptics = $derived(
		clampOpticsConfig({
			...DEFAULT_OPTICS_CONFIG,
			...optics,
			brightness: optics.brightness ?? (theme === 'dark' ? 0.92 : 0.98)
		})
	);

	let safeFboScale = $derived(clampFboScale(fboScale));

	let effectiveEngineMode = $derived.by<GlassEngineMode>(() => {
		if (engineMode === 'reduced-transparency') return 'reduced-transparency';
		if (engineMode === 'webgl' && webglReady) return 'webgl';
		return 'optical-css';
	});

	function registerSurface(el: HTMLElement, options: GlassSurfaceOptions): () => void {
		const entry: { options: GlassSurfaceOptions; unregister?: () => void } = { options };
		if (renderer) {
			entry.unregister = renderer.registerSurface(el, options);
		}
		pendingSurfaces.set(el, entry);

		return () => {
			entry.unregister?.();
			pendingSurfaces.delete(el);
		};
	}

	function updateSurface(el: HTMLElement, options: Partial<GlassSurfaceOptions>): void {
		const existing = pendingSurfaces.get(el);
		if (existing) {
			existing.options = { ...existing.options, ...options };
		}
		renderer?.updateSurface(el, options);
	}

	function setSurfaceOffset(el: HTMLElement, offsetX: number, offsetY: number): void {
		const existing = pendingSurfaces.get(el);
		if (existing) {
			existing.options = { ...existing.options, offsetX, offsetY };
		}
		renderer?.setSurfaceOffset(el, offsetX, offsetY);
	}

	setGlassStageContext({
		get engineMode() {
			return effectiveEngineMode;
		},
		get optics() {
			return safeOptics;
		},
		registerSurface,
		updateSurface,
		setSurfaceOffset
	});

	onMount(() => {
		if (!canvasElement || !stageElement) return;
		const instance = new LiquidGlassRenderer(canvasElement, stageElement, (nextStats) => {
			onStats?.(nextStats);
		});

		if (!instance.ready) {
			instance.dispose();
			webglReady = false;
			onStats?.({
				ready: false,
				backend: engineMode === 'reduced-transparency' ? 'none' : 'css',
				contextCount: 0,
				surfaceCount: pendingSurfaces.size,
				drawCalls: 0,
				textureUploads: 0,
				layoutMeasures: 0,
				lastFrameMs: 0,
				dpr: 1,
				fboScale: safeFboScale,
				estimatedVramMb: 0,
				visible: true
			});
			return;
		}

		webglReady = true;
		renderer = instance;
		for (const [el, entry] of pendingSurfaces.entries()) {
			entry.unregister = instance.registerSurface(el, entry.options);
		}
	});

	onDestroy(() => {
		for (const entry of pendingSurfaces.values()) {
			entry.unregister?.();
		}
		pendingSurfaces.clear();
		renderer?.dispose();
		renderer = null;
	});

	$effect(() => {
		if (!renderer) return;
		renderer.updateConfig({
			theme,
			scene,
			optics: safeOptics,
			enabled: effectiveEngineMode === 'webgl',
			fboScale: safeFboScale
		});
	});
</script>

<div
	bind:this={stageElement}
	class="glass-stage-surface relative overflow-hidden {className}"
	style="contain: layout style paint;"
>
	<canvas
		bind:this={canvasElement}
		aria-hidden="true"
		class="pointer-events-none absolute inset-0 z-0 h-full w-full"
	></canvas>

	<div class="relative z-10">
		{@render children()}
	</div>
</div>
