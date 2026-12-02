import { getContext, setContext } from 'svelte';
import type { GlassEngineMode, GlassOpticsConfig, GlassSurfaceOptions } from './types';

export interface GlassStageContext {
	readonly engineMode: GlassEngineMode;
	readonly optics: GlassOpticsConfig;
	registerSurface: (el: HTMLElement, options: GlassSurfaceOptions) => () => void;
	updateSurface: (el: HTMLElement, options: Partial<GlassSurfaceOptions>) => void;
	setSurfaceOffset: (el: HTMLElement, offsetX: number, offsetY: number) => void;
}

const GLASS_STAGE_CONTEXT_KEY = Symbol('glass-stage-context');

export function setGlassStageContext(ctx: GlassStageContext): void {
	setContext(GLASS_STAGE_CONTEXT_KEY, ctx);
}

export function getGlassStageContext(): GlassStageContext | undefined {
	return getContext<GlassStageContext | undefined>(GLASS_STAGE_CONTEXT_KEY);
}
