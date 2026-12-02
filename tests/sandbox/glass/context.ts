import { getContext, setContext } from 'svelte';
import type { LiquidGlassEngineMode, LiquidGlassOpticsConfig } from './optics';
import type { WebGLSurfaceOptions } from './webgl-renderer';

export interface GlassStageContext {
	readonly engineMode: LiquidGlassEngineMode;
	readonly optics: LiquidGlassOpticsConfig;
	registerSurface: (el: HTMLElement, options: WebGLSurfaceOptions) => () => void;
	updateSurface: (el: HTMLElement, options: Partial<WebGLSurfaceOptions>) => void;
	setSurfaceOffset: (el: HTMLElement, offsetX: number, offsetY: number) => void;
}

const GLASS_STAGE_CONTEXT_KEY = Symbol('glass-stage-context');

export function setGlassStageContext(ctx: GlassStageContext): void {
	setContext(GLASS_STAGE_CONTEXT_KEY, ctx);
}

export function getGlassStageContext(): GlassStageContext | undefined {
	return getContext<GlassStageContext | undefined>(GLASS_STAGE_CONTEXT_KEY);
}
