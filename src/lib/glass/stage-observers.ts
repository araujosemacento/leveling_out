import { applySurfaceOffset, computeSurfaceNormalizedRect } from './optics';
import type { GlassSurfaceOptions, GlassSurfacePreset, NormalizedSurfaceRect } from './types';

export interface SurfaceLayoutEntry {
	el: HTMLElement;
	radiusPx: number;
	preset: GlassSurfacePreset;
	offsetX: number;
	offsetY: number;
	baseRect: NormalizedSurfaceRect | null;
	rect: NormalizedSurfaceRect | null;
}

export function applySurfaceOptionChanges(
	entry: SurfaceLayoutEntry,
	options: Partial<GlassSurfaceOptions>,
	stageCssW: number,
	stageCssH: number
): boolean {
	let changed = false;
	if (options.radiusPx !== undefined && options.radiusPx !== entry.radiusPx) {
		entry.radiusPx = options.radiusPx;
		changed = true;
	}
	if (options.preset !== undefined && options.preset !== entry.preset) {
		entry.preset = options.preset;
		changed = true;
	}
	if (options.offsetX !== undefined || options.offsetY !== undefined) {
		const nextX = options.offsetX ?? entry.offsetX;
		const nextY = options.offsetY ?? entry.offsetY;
		if (nextX !== entry.offsetX || nextY !== entry.offsetY) {
			entry.offsetX = nextX;
			entry.offsetY = nextY;
			if (entry.baseRect) {
				entry.rect = applySurfaceOffset(entry.baseRect, nextX, nextY, stageCssW, stageCssH);
			}
			changed = true;
		}
	}
	return changed;
}

export interface StageObserverCallbacks {
	onLayoutDirty: () => void;
	onContextLost: (e: Event) => void;
	onContextRestored: () => void;
	onVisibilityChanged: () => void;
	onVisibilityIntersecting: (visible: boolean) => void;
	onMotionChanged: (reduced: boolean) => void;
}

export interface StageObserverHandle {
	readonly initialReducedMotion: boolean;
	observeSurface: (el: HTMLElement) => void;
	unobserveSurface: (el: HTMLElement) => void;
	dispose: () => void;
}

export function attachStageObservers(
	canvas: HTMLCanvasElement,
	stage: HTMLElement,
	cb: StageObserverCallbacks
): StageObserverHandle {
	const onVisibility = () => cb.onVisibilityChanged();
	const onMotion = (e: MediaQueryListEvent) => cb.onMotionChanged(e.matches);

	canvas.addEventListener('webglcontextlost', cb.onContextLost, false);
	canvas.addEventListener('webglcontextrestored', cb.onContextRestored, false);
	if (typeof document !== 'undefined') {
		document.addEventListener('visibilitychange', onVisibility, false);
	}

	let motionQuery: MediaQueryList | null = null;
	let initialReducedMotion = false;
	if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
		motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
		initialReducedMotion = motionQuery.matches;
		motionQuery.addEventListener('change', onMotion);
	}

	let resizeObserver: ResizeObserver | null = null;
	if (typeof ResizeObserver !== 'undefined') {
		resizeObserver = new ResizeObserver(() => cb.onLayoutDirty());
		resizeObserver.observe(stage);
	}

	let intersectionObserver: IntersectionObserver | null = null;
	if (typeof IntersectionObserver !== 'undefined') {
		intersectionObserver = new IntersectionObserver(
			(entries) => {
				const entry = entries[0];
				if (entry) cb.onVisibilityIntersecting(entry.isIntersecting);
			},
			{ threshold: 0.01 }
		);
		intersectionObserver.observe(stage);
	}

	return {
		initialReducedMotion,
		observeSurface: (el) => resizeObserver?.observe(el),
		unobserveSurface: (el) => resizeObserver?.unobserve(el),
		dispose: () => {
			resizeObserver?.disconnect();
			intersectionObserver?.disconnect();
			canvas.removeEventListener('webglcontextlost', cb.onContextLost, false);
			canvas.removeEventListener('webglcontextrestored', cb.onContextRestored, false);
			if (typeof document !== 'undefined') {
				document.removeEventListener('visibilitychange', onVisibility, false);
			}
			motionQuery?.removeEventListener('change', onMotion);
		}
	};
}

export function measureStageAndSurfaces(
	stage: HTMLElement,
	canvas: HTMLCanvasElement,
	surfaces: Iterable<SurfaceLayoutEntry>
): { cssW: number; cssH: number; dpr: number; canvasResized: boolean } {
	const stageRect = stage.getBoundingClientRect();
	const cssW = Math.max(1, Math.round(stageRect.width));
	const cssH = Math.max(1, Math.round(stageRect.height));
	const dpr = Math.min(2, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1);

	const physW = Math.max(1, Math.round(cssW * dpr));
	const physH = Math.max(1, Math.round(cssH * dpr));
	let canvasResized = false;
	if (canvas.width !== physW || canvas.height !== physH) {
		canvas.width = physW;
		canvas.height = physH;
		canvasResized = true;
	}

	for (const entry of surfaces) {
		const r = entry.el.getBoundingClientRect();
		const baseRect = computeSurfaceNormalizedRect(
			{
				left: r.left - entry.offsetX,
				top: r.top - entry.offsetY,
				width: r.width,
				height: r.height
			},
			stageRect
		);
		entry.baseRect = baseRect;
		entry.rect = applySurfaceOffset(baseRect, entry.offsetX, entry.offsetY, cssW, cssH);
	}

	return { cssW, cssH, dpr, canvasResized };
}
