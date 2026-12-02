import {
	buildRendererStats,
	composeGlassFrame,
	drawGpuSceneToFbo,
	emptyStaticState,
	releaseStaticTexture,
	uploadCanvasBackdropTexture,
	type StaticTextureState
} from './gl-passes';
import {
	createGlassGlResources,
	disposeGlassGlResources,
	INITIAL_INSTANCE_CAPACITY,
	INSTANCE_FLOATS,
	type GlassGlResources
} from './gl-pipeline';
import { KawaseBlurPool, SceneFramebufferPool } from './gl-utils';
import { applySurfaceOffset, clampFboScale, clampOpticsConfig, DEFAULT_FBO_SCALE } from './optics';
import {
	applySurfaceOptionChanges,
	attachStageObservers,
	measureStageAndSurfaces,
	type StageObserverHandle,
	type SurfaceLayoutEntry
} from './stage-observers';
import type {
	GlassBackendKind,
	GlassGpuBackdropScene,
	GlassRenderBackend,
	GlassRenderConfig,
	GlassRendererStats,
	GlassSurfaceOptions
} from './types';

export class LiquidGlassRenderer implements GlassRenderBackend {
	private canvas: HTMLCanvasElement;
	private stage: HTMLElement;
	private onStatsChange?: (stats: GlassRendererStats) => void;

	private glRes: GlassGlResources | null = null;
	private staticState: StaticTextureState = emptyStaticState();
	private instanceCapacity = INITIAL_INSTANCE_CAPACITY;
	private instanceData = new Float32Array(INITIAL_INSTANCE_CAPACITY * INSTANCE_FLOATS);
	private fboPool = new SceneFramebufferPool();
	private kawasePool = new KawaseBlurPool();
	private activeGpuScene: GlassGpuBackdropScene | null = null;
	private surfaces = new Map<HTMLElement, SurfaceLayoutEntry>();
	private observers: StageObserverHandle;

	private prefersReducedMotion = false;
	private rafId: number | null = null;
	private disposed = false;
	private visible = true;
	private stageCssW = 1;
	private stageCssH = 1;
	private dpr = 1;
	private drawCalls = 0;
	private textureUploads = 0;
	private layoutMeasures = 0;
	private lastFrameMs = 0;
	private lastFrameTimestamp = 0;
	private lastStatsEmitTimestamp = 0;
	private layoutDirty = true;
	private unsubSceneInvalidate: (() => void) | null = null;

	private config: GlassRenderConfig = {
		theme: 'light',
		scene: { kind: 'canvas2d', key: 'empty', render: () => {} },
		optics: clampOpticsConfig({}),
		enabled: true,
		fboScale: DEFAULT_FBO_SCALE
	};

	get kind(): GlassBackendKind {
		if (!this.glRes || this.disposed) return 'none';
		return this.glRes.isWebGL2 ? 'webgl2' : 'webgl1';
	}

	get ready(): boolean {
		return this.glRes !== null && !this.disposed;
	}

	constructor(
		canvas: HTMLCanvasElement,
		stageElement: HTMLElement,
		onStatsChange?: (stats: GlassRendererStats) => void
	) {
		this.canvas = canvas;
		this.stage = stageElement;
		this.onStatsChange = onStatsChange;
		this.glRes = createGlassGlResources(this.canvas);
		this.observers = attachStageObservers(this.canvas, this.stage, {
			onLayoutDirty: () => {
				this.layoutDirty = true;
				this.scheduleDraw();
			},
			onContextLost: (e) => {
				e.preventDefault();
				this.clearRaf();
				if (this.glRes) this.activeGpuScene?.dispose?.(this.glRes.gl);
				this.glRes = null;
				this.staticState = emptyStaticState();
				this.fboPool.resetHandles();
				this.kawasePool.resetHandles();
				this.emitStats();
			},
			onContextRestored: () => {
				if (this.disposed) return;
				this.glRes = createGlassGlResources(this.canvas);
				this.staticState = emptyStaticState();
				this.layoutDirty = true;
				this.scheduleDraw();
			},
			onVisibilityChanged: () => {
				if (typeof document !== 'undefined' && !document.hidden && this.visible) {
					this.lastFrameTimestamp = 0;
					this.scheduleDraw();
				} else {
					this.emitStats();
				}
			},
			onVisibilityIntersecting: (isVisible) => {
				this.visible = isVisible;
				if (isVisible) {
					this.lastFrameTimestamp = 0;
					this.scheduleDraw();
				} else {
					this.emitStats();
				}
			},
			onMotionChanged: (reduced) => {
				this.prefersReducedMotion = reduced;
				this.lastFrameTimestamp = 0;
				this.scheduleDraw();
			}
		});
		this.prefersReducedMotion = this.observers.initialReducedMotion;
	}

	registerSurface(el: HTMLElement, options: GlassSurfaceOptions): () => void {
		this.surfaces.set(el, {
			el,
			radiusPx: options.radiusPx,
			preset: options.preset,
			offsetX: options.offsetX ?? 0,
			offsetY: options.offsetY ?? 0,
			baseRect: null,
			rect: null
		});
		this.observers.observeSurface(el);
		this.layoutDirty = true;
		this.scheduleDraw();
		return () => {
			this.observers.unobserveSurface(el);
			this.surfaces.delete(el);
			this.scheduleDraw();
		};
	}

	updateSurface(el: HTMLElement, options: Partial<GlassSurfaceOptions>): void {
		const entry = this.surfaces.get(el);
		if (entry && applySurfaceOptionChanges(entry, options, this.stageCssW, this.stageCssH)) {
			this.scheduleDraw();
		}
	}

	setSurfaceOffset(el: HTMLElement, offsetX: number, offsetY: number): void {
		const entry = this.surfaces.get(el);
		if (!entry || (entry.offsetX === offsetX && entry.offsetY === offsetY)) return;
		entry.offsetX = offsetX;
		entry.offsetY = offsetY;
		if (entry.baseRect) {
			entry.rect = applySurfaceOffset(
				entry.baseRect,
				offsetX,
				offsetY,
				this.stageCssW,
				this.stageCssH
			);
		} else {
			this.layoutDirty = true;
		}
		this.scheduleDraw();
	}

	updateConfig(next: GlassRenderConfig): void {
		const prevScene = this.config.scene;
		const nextKey = next.scene.kind === 'canvas2d' ? next.scene.key : next.scene.id;
		const prevKey = prevScene.kind === 'canvas2d' ? prevScene.key : prevScene.id;
		if (
			next.theme !== this.config.theme ||
			next.scene.kind !== prevScene.kind ||
			nextKey !== prevKey
		) {
			this.staticState.dirty = true;
		}
		if (prevScene !== next.scene) {
			this.unsubSceneInvalidate?.();
			this.unsubSceneInvalidate =
				next.scene.kind === 'gpu' && next.scene.subscribeInvalidate
					? next.scene.subscribeInvalidate(() => this.scheduleDraw())
					: null;
		}
		if (prevScene.kind === 'gpu' && (next.scene.kind !== 'gpu' || next.scene !== prevScene)) {
			if (this.glRes) prevScene.dispose?.(this.glRes.gl);
			if (this.activeGpuScene === prevScene) this.activeGpuScene = null;
		}
		const wasAnimated = prevScene.kind === 'gpu' && prevScene.isAnimated(this.prefersReducedMotion);
		this.config = {
			theme: next.theme,
			scene: next.scene,
			optics: clampOpticsConfig(next.optics),
			enabled: next.enabled,
			fboScale: clampFboScale(next.fboScale)
		};
		if (!wasAnimated) this.lastFrameTimestamp = 0;
		this.scheduleDraw();
	}

	syncLayout(): void {
		this.layoutDirty = true;
		this.scheduleDraw();
	}

	private clearRaf(): void {
		if (this.rafId === null) return;
		cancelAnimationFrame(this.rafId);
		this.rafId = null;
	}

	private scheduleDraw(): void {
		if (this.disposed || !this.glRes || this.rafId !== null || !this.visible) return;
		if (typeof document !== 'undefined' && document.hidden) return;
		this.rafId = requestAnimationFrame((nowMs) => {
			this.rafId = null;
			this.render(nowMs);
		});
	}

	private render(nowMs: number): void {
		if (this.disposed || !this.visible) return;
		if (typeof document !== 'undefined' && document.hidden) return;
		const res = this.glRes;
		if (!res) return;

		const { gl } = res;
		const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
		if (this.layoutDirty) {
			const m = measureStageAndSurfaces(this.stage, this.canvas, this.surfaces.values());
			this.stageCssW = m.cssW;
			this.stageCssH = m.cssH;
			this.dpr = m.dpr;
			if (m.canvasResized) this.staticState.dirty = true;
			this.layoutMeasures += 1;
			this.layoutDirty = false;
		}

		let calls = 0;
		let activeTexture: WebGLTexture | null;
		let activeW: number;
		let activeH: number;
		let animatingGpu = false;
		const scene = this.config.scene;

		if (scene.kind === 'gpu') {
			this.staticState = releaseStaticTexture(gl, this.staticState);
			this.activeGpuScene = scene;
			animatingGpu = scene.isAnimated(this.prefersReducedMotion);
			if (animatingGpu && this.lastFrameTimestamp > 0) {
				scene.step?.(Math.min(0.05, Math.max(0, (nowMs - this.lastFrameTimestamp) / 1000)));
			}
			this.lastFrameTimestamp = nowMs;

			const fboScale = clampFboScale(this.config.fboScale);
			activeW = Math.max(2, Math.round(this.canvas.width * fboScale));
			activeH = Math.max(2, Math.round(this.canvas.height * fboScale));
			const fboOut = drawGpuSceneToFbo(res, this.fboPool, {
				scene,
				fboW: activeW,
				fboH: activeH,
				stageCssW: this.stageCssW,
				stageCssH: this.stageCssH,
				theme: this.config.theme,
				reducedMotion: this.prefersReducedMotion
			});
			calls += fboOut.calls;
			activeTexture = fboOut.texture;
		} else {
			this.fboPool.release(gl);
			this.lastFrameTimestamp = 0;
			const nextStatic = uploadCanvasBackdropTexture(res, this.staticState, {
				scene,
				theme: this.config.theme,
				stageCssW: this.stageCssW,
				stageCssH: this.stageCssH,
				dpr: this.dpr
			});
			if (nextStatic.uploaded) this.textureUploads += 1;
			this.staticState = nextStatic;
			activeTexture = nextStatic.tex;
			activeW = nextStatic.texW;
			activeH = nextStatic.texH;
		}

		if (activeTexture) {
			const composed = composeGlassFrame(res, this.kawasePool, {
				activeTexture,
				srcW: activeW,
				srcH: activeH,
				canvasW: this.canvas.width,
				canvasH: this.canvas.height,
				glassActive: this.config.enabled && this.surfaces.size > 0,
				surfaces: this.surfaces.values(),
				optics: this.config.optics,
				theme: this.config.theme,
				stageCssW: this.stageCssW,
				stageCssH: this.stageCssH,
				instanceData: this.instanceData,
				instanceCapacity: this.instanceCapacity
			});
			calls += composed.calls;
			this.instanceData = composed.instanceData;
			this.instanceCapacity = composed.instanceCapacity;
		}

		const t1 = typeof performance !== 'undefined' ? performance.now() : 0;
		this.drawCalls = calls;
		this.lastFrameMs = Number((t1 - t0).toFixed(2));
		if (animatingGpu) {
			if (nowMs - this.lastStatsEmitTimestamp >= 250) {
				this.lastStatsEmitTimestamp = nowMs;
				this.emitStats();
			}
			this.scheduleDraw();
		} else {
			this.lastStatsEmitTimestamp = nowMs;
			this.emitStats();
		}
	}

	private emitStats(): void {
		this.onStatsChange?.(this.getStats());
	}

	getStats(): GlassRendererStats {
		return buildRendererStats({
			ready: this.ready,
			backend: this.kind,
			isGpuScene: this.config.scene.kind === 'gpu',
			fboPool: this.fboPool,
			kawasePool: this.kawasePool,
			staticState: this.staticState,
			surfaceCount: this.surfaces.size,
			drawCalls: this.drawCalls,
			textureUploads: this.textureUploads,
			layoutMeasures: this.layoutMeasures,
			lastFrameMs: this.lastFrameMs,
			stageCssW: this.stageCssW,
			stageCssH: this.stageCssH,
			dpr: this.dpr,
			fboScale: this.config.fboScale,
			visible: this.visible
		});
	}

	dispose(): void {
		if (this.disposed) return;
		this.disposed = true;
		this.clearRaf();
		this.unsubSceneInvalidate?.();
		this.unsubSceneInvalidate = null;
		this.surfaces.clear();
		this.observers.dispose();
		if (this.glRes) {
			this.activeGpuScene?.dispose?.(this.glRes.gl);
			this.activeGpuScene = null;
			this.fboPool.release(this.glRes.gl);
			this.kawasePool.release(this.glRes.gl);
			this.staticState = releaseStaticTexture(this.glRes.gl, this.staticState);
			disposeGlassGlResources(this.glRes);
			const ext = this.glRes.gl.getExtension('WEBGL_lose_context');
			ext?.loseContext();
			this.glRes = null;
		}
	}
}
