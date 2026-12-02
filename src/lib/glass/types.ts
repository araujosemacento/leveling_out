export type GlassTheme = 'light' | 'dark';

export type GlassEngineMode = 'webgl' | 'optical-css' | 'reduced-transparency';

export type GlassBackendKind = 'webgl2' | 'webgl1' | 'css' | 'none';

export type GlassSurfacePreset = 'hud' | 'panel' | 'dock' | 'pill';

export type EtherealFluidMode = 'vapor' | 'aurora' | 'corrente';

export interface EtherealFluidConfig {
	mode: EtherealFluidMode;
	density: number;
	speed: number;
	glow: number;
	paused?: boolean;
}

export interface BubbleBackdropConfig {
	count: number;
	speed: number;
	paused?: boolean;
}

export interface GlassOpticsConfig {
	radius: number;
	bevel: number;
	scale: number;
	chroma: number;
	blur: number;
	saturate: number;
	brightness: number;
}

export interface PresetOpticsMultiplier {
	bevelFactor: number;
	scaleFactor: number;
	chromaFactor: number;
	blurFactor: number;
	tintBoost: number;
}

export interface GlassThemePalette {
	tintTop: [number, number, number, number];
	tintBottom: [number, number, number, number];
	rimColor: [number, number, number, number];
	saturateMultiplier: number;
	brightnessOffset: number;
}

export interface NormalizedSurfaceRect {
	normX: number;
	normY: number;
	normW: number;
	normH: number;
	width: number;
	height: number;
}

export interface LensDisplacementSample {
	dx: number;
	dy: number;
	edgeWeight: number;
}

export interface GlassSurfaceOptions {
	radiusPx: number;
	preset: GlassSurfacePreset;
	offsetX?: number;
	offsetY?: number;
}

export interface GlassRendererStats {
	ready: boolean;
	backend: GlassBackendKind;
	contextCount: number;
	surfaceCount: number;
	drawCalls: number;
	textureUploads: number;
	layoutMeasures: number;
	lastFrameMs: number;
	dpr: number;
	fboScale: number;
	estimatedVramMb: number;
	visible: boolean;
}

export interface GlassGpuSceneContext {
	gl: WebGLRenderingContext | WebGL2RenderingContext;
	isWebGL2: boolean;
	quadBuffer: WebGLBuffer;
	stageCssW: number;
	stageCssH: number;
	fboW: number;
	fboH: number;
	theme: GlassTheme;
	reducedMotion: boolean;
}

export interface GlassCanvasBackdropScene {
	readonly kind: 'canvas2d';
	readonly key: string;
	render: (ctx: CanvasRenderingContext2D, width: number, height: number, theme: GlassTheme) => void;
}

export interface GlassGpuBackdropScene {
	readonly kind: 'gpu';
	readonly id: string;
	isAnimated: (reducedMotion: boolean) => boolean;
	step?: (dtSeconds: number) => void;
	renderWebGL: (ctx: GlassGpuSceneContext) => number;
	subscribeInvalidate?: (listener: () => void) => () => void;
	dispose?: (gl: WebGLRenderingContext | WebGL2RenderingContext) => void;
}

export type GlassBackdropScene = GlassCanvasBackdropScene | GlassGpuBackdropScene;

export interface GlassRenderConfig {
	theme: GlassTheme;
	scene: GlassBackdropScene;
	optics: GlassOpticsConfig;
	enabled: boolean;
	fboScale?: number;
}

export interface GlassRenderBackend {
	readonly kind: GlassBackendKind;
	readonly ready: boolean;
	registerSurface(el: HTMLElement, options: GlassSurfaceOptions): () => void;
	updateSurface(el: HTMLElement, options: Partial<GlassSurfaceOptions>): void;
	setSurfaceOffset(el: HTMLElement, offsetX: number, offsetY: number): void;
	updateConfig(next: GlassRenderConfig): void;
	syncLayout(): void;
	getStats(): GlassRendererStats;
	dispose(): void;
}
