<script lang="ts">
	import { onDestroy, onMount, type Snippet } from 'svelte';
	import { SvelteMap } from 'svelte/reactivity';
	import { setGlassStageContext } from './context';
	import {
		clampOpticsConfig,
		DEFAULT_OPTICS_CONFIG,
		detectWebGLSupport,
		type BubbleBackdropConfig,
		type LiquidGlassBackdropMode,
		type LiquidGlassEngineMode,
		type LiquidGlassOpticsConfig
	} from './optics';
	import {
		LiquidGlassWebGLRenderer,
		type WebGLRendererStats,
		type WebGLSurfaceOptions
	} from './webgl-renderer';

	interface Props {
		theme: 'light' | 'dark';
		backdropMode?: LiquidGlassBackdropMode;
		engineMode?: LiquidGlassEngineMode;
		optics?: Partial<LiquidGlassOpticsConfig>;
		bubbles?: Partial<BubbleBackdropConfig>;
		customImage?: HTMLImageElement | null;
		onStats?: (stats: WebGLRendererStats) => void;
		class?: string;
		children: Snippet;
	}

	let {
		theme,
		backdropMode = 'crepusculo',
		engineMode = 'webgl',
		optics = {},
		bubbles = {},
		customImage = null,
		onStats,
		class: className = '',
		children
	}: Props = $props();

	let stageElement: HTMLElement | null = $state(null);
	let canvasElement: HTMLCanvasElement | null = $state(null);
	let renderer: LiquidGlassWebGLRenderer | null = $state(null);
	let webglSupported = $state(false);

	const pendingSurfaces = new SvelteMap<
		HTMLElement,
		{ options: WebGLSurfaceOptions; unregister?: () => void }
	>();

	let safeOptics = $derived(
		clampOpticsConfig({
			...DEFAULT_OPTICS_CONFIG,
			...optics,
			brightness: optics.brightness ?? (theme === 'dark' ? 0.92 : 0.98)
		})
	);

	let effectiveEngineMode = $derived.by<LiquidGlassEngineMode>(() => {
		if (engineMode === 'reduced-transparency') return 'reduced-transparency';
		if (engineMode === 'webgl' && webglSupported) return 'webgl';
		return 'optical-css';
	});

	function registerSurface(el: HTMLElement, options: WebGLSurfaceOptions): () => void {
		const entry: { options: WebGLSurfaceOptions; unregister?: () => void } = { options };
		if (renderer) {
			entry.unregister = renderer.registerSurface(el, options);
		}
		pendingSurfaces.set(el, entry);

		return () => {
			entry.unregister?.();
			pendingSurfaces.delete(el);
		};
	}

	function updateSurface(el: HTMLElement, options: Partial<WebGLSurfaceOptions>): void {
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
		webglSupported = detectWebGLSupport();
		if (!webglSupported || !canvasElement || !stageElement) {
			onStats?.({
				ready: false,
				contextCount: 0,
				surfaceCount: pendingSurfaces.size,
				drawCalls: 0,
				textureUploads: 0,
				layoutMeasures: 0,
				lastFrameMs: 0,
				dpr: 1,
				visible: true
			});
			return;
		}

		const instance = new LiquidGlassWebGLRenderer(canvasElement, stageElement, (nextStats) => {
			onStats?.(nextStats);
		});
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
			backdropMode,
			optics: safeOptics,
			enabled: effectiveEngineMode === 'webgl',
			bubbles,
			customImage
		});
	});
</script>

<div bind:this={stageElement} class="glass-stage-surface relative overflow-hidden {className}">
	<canvas
		bind:this={canvasElement}
		aria-hidden="true"
		class="pointer-events-none absolute inset-0 z-0 h-full w-full"
	></canvas>

	<div class="relative z-10">
		{@render children()}
	</div>
</div>
