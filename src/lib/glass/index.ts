export { default as GlassStage } from './GlassStage.svelte';
export { default as GlassSurface } from './GlassSurface.svelte';
export { getGlassStageContext, setGlassStageContext, type GlassStageContext } from './context';
export { LiquidGlassRenderer } from './webgl-renderer';
export { createCanvasBackdropScene } from './scenes/canvas-scene';
export { createBubblesScene, type BubblesSceneController } from './scenes/bubbles-scene';
export {
	createEtherealFluidScene,
	type EtherealFluidSceneController
} from './scenes/ethereal-fluid-scene';
export {
	applySurfaceOffset,
	clampBubbleConfig,
	clampFboScale,
	clampFluidConfig,
	clampOpticsConfig,
	computeLensDisplacement,
	computeSnellBend,
	computeSurfaceNormalizedRect,
	DEFAULT_BUBBLE_CONFIG,
	DEFAULT_FBO_SCALE,
	DEFAULT_FLUID_CONFIG,
	DEFAULT_OPTICS_CONFIG,
	estimateRendererVramMb,
	generateSnellLut,
	getPresetOpticsMultiplier,
	getThemeGlassPalette,
	GLASS_IOR,
	GLASS_MAX_BEND,
	MAX_BUBBLE_COUNT,
	MAX_FBO_SCALE,
	MIN_FBO_SCALE,
	SNELL_LUT_SIZE
} from './optics';
export type {
	BubbleBackdropConfig,
	EtherealFluidConfig,
	EtherealFluidMode,
	GlassBackendKind,
	GlassBackdropScene,
	GlassCanvasBackdropScene,
	GlassEngineMode,
	GlassGpuBackdropScene,
	GlassGpuSceneContext,
	GlassOpticsConfig,
	GlassRenderBackend,
	GlassRenderConfig,
	GlassRendererStats,
	GlassSurfaceOptions,
	GlassSurfacePreset,
	GlassTheme,
	GlassThemePalette,
	LensDisplacementSample,
	NormalizedSurfaceRect,
	PresetOpticsMultiplier
} from './types';
