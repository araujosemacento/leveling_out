<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import * as geo from './scale-geometry';

	interface Props {
		disabled?: boolean;
	}

	interface DoodleStroke {
		points: geo.CanvasPoint[];
		releasedAt: number | null;
	}

	const HOLD_MS = 600;
	const FADE_MS = 3400;
	const TOTAL_LIFE_MS = HOLD_MS + FADE_MS;
	const MAX_STROKES = 40;
	const MIN_DIST_SQ = 4;

	let { disabled = false }: Props = $props();

	let canvasEl = $state<HTMLCanvasElement | null>(null);
	let chalkPattern: CanvasPattern | null = null;
	let strokes: DoodleStroke[] = [];
	let activeStroke: DoodleStroke | null = null;
	let activePointerId: number | null = null;
	let rafId: number | null = null;
	let width = 0;
	let height = 0;
	let dpr = 1;
	let prefersReducedMotion = false;
	let expiryTimers: ReturnType<typeof setTimeout>[] = [];

	function cancelLoop(): void {
		if (rafId === null) return;
		if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafId);
		rafId = null;
	}

	function clearExpiryTimers(): void {
		for (const timer of expiryTimers) clearTimeout(timer);
		expiryTimers = [];
	}

	function computeAlpha(stroke: DoodleStroke, now: number): number {
		if (stroke.releasedAt === null || prefersReducedMotion) return 1;
		const elapsed = now - stroke.releasedAt;
		if (elapsed <= HOLD_MS) return 1;
		const t = Math.min(1, (elapsed - HOLD_MS) / FADE_MS);
		const rem = 1 - t;
		return rem * rem;
	}

	function createCoarseChalkPattern(ctx: CanvasRenderingContext2D): CanvasPattern | null {
		if (typeof document === 'undefined') return null;
		const tile = document.createElement('canvas');
		tile.width = 32;
		tile.height = 32;
		const tctx = tile.getContext('2d');
		if (!tctx) return null;
		const img = tctx.createImageData(32, 32);
		for (let y = 0; y < 32; y += 1) {
			for (let x = 0; x < 32; x += 1) {
				const i = (y * 32 + x) * 4;
				const v = ((x * 13 + y * 29) ^ (x * y * 3) ^ ((x >> 1) * (y >> 1))) & 15;
				img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
				img.data[i + 3] = v < 5 ? 0 : 70 + (v - 5) * 17;
			}
		}
		tctx.putImageData(img, 0, 0);
		return ctx.createPattern(tile, 'repeat');
	}

	function grainOffset(seed: number, span: number): number {
		return ((seed & 31) / 31 - 0.5) * span;
	}

	function scatterGrains(
		ctx: CanvasRenderingContext2D,
		x: number,
		y: number,
		seedBase: number
	): void {
		for (let g = 0; g < 2; g++) {
			const h = (seedBase + g * 2654435761) | 0;
			const size = 1 + ((h >>> 16) & 3) * 0.2;
			ctx.fillRect(x + grainOffset(h, 6.5), y + grainOffset(h >> 5, 6.5), size, size);
		}
	}

	function drawStroke(ctx: CanvasRenderingContext2D, stroke: DoodleStroke, alpha: number): void {
		const pts = stroke.points;
		if (pts.length === 0 || alpha <= 0) return;

		ctx.save();
		if (!chalkPattern) {
			chalkPattern = createCoarseChalkPattern(ctx) ?? geo.createChalkPattern(ctx);
		}

		if (pts.length === 1) {
			ctx.globalAlpha = 0.88 * alpha;
			ctx.fillStyle = chalkPattern ?? 'rgba(255, 255, 255, 0.72)';
			ctx.beginPath();
			ctx.arc(pts[0].x, pts[0].y, 3.5, 0, Math.PI * 2);
			ctx.fill();
			ctx.globalAlpha = 0.42 * alpha;
			ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
			scatterGrains(ctx, pts[0].x, pts[0].y, Math.round(pts[0].x * 31 + pts[0].y * 17));
			ctx.restore();
			return;
		}

		ctx.beginPath();
		ctx.moveTo(pts[0].x, pts[0].y);
		for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);

		ctx.lineCap = 'round';
		ctx.lineJoin = 'round';
		ctx.globalAlpha = 0.88 * alpha;
		ctx.strokeStyle = chalkPattern ?? 'rgba(255, 255, 255, 0.72)';
		ctx.lineWidth = 7;
		ctx.stroke();

		ctx.globalAlpha = 0.42 * alpha;
		ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
		for (let i = 1; i < pts.length; i++) {
			const a = pts[i - 1];
			const b = pts[i];
			const dx = b.x - a.x;
			const dy = b.y - a.y;
			const steps = Math.max(1, Math.floor(Math.hypot(dx, dy) / 6));
			for (let s = 0; s < steps; s++) {
				const t = s / steps;
				const sx = a.x + dx * t;
				const sy = a.y + dy * t;
				scatterGrains(ctx, sx, sy, (Math.round(sx) * 73 + Math.round(sy) * 37 + i * 19 + s) | 0);
			}
		}
		ctx.restore();
	}

	function pruneAndDraw(now = performance.now()): boolean {
		strokes = strokes.filter((s) => s.releasedAt === null || now - s.releasedAt < TOTAL_LIFE_MS);

		const ctx = canvasEl?.getContext('2d');
		if (!ctx || width <= 0 || height <= 0) return false;

		ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		ctx.clearRect(0, 0, width, height);
		for (const stroke of strokes) {
			drawStroke(ctx, stroke, computeAlpha(stroke, now));
		}
		return strokes.some((s) => s.releasedAt !== null) && !prefersReducedMotion;
	}

	function tick(now: number): void {
		rafId = null;
		const needsMoreFrames = pruneAndDraw(now);
		if (needsMoreFrames) rafId = requestAnimationFrame(tick);
	}

	function scheduleFrame(): void {
		if (typeof requestAnimationFrame !== 'function') {
			pruneAndDraw();
			return;
		}
		if (rafId !== null) return;
		rafId = requestAnimationFrame(tick);
	}

	function resizeCanvas(): void {
		if (!canvasEl || typeof window === 'undefined') return;
		width = window.innerWidth;
		height = window.innerHeight;
		dpr = Math.min(window.devicePixelRatio || 1, 2);
		canvasEl.width = Math.max(1, Math.floor(width * dpr));
		canvasEl.height = Math.max(1, Math.floor(height * dpr));
		chalkPattern = null;
		pruneAndDraw();
	}

	function toPoint(e: PointerEvent): geo.CanvasPoint {
		const rect = canvasEl?.getBoundingClientRect();
		if (!rect) return { x: e.clientX, y: e.clientY };
		return { x: e.clientX - rect.left, y: e.clientY - rect.top };
	}

	function finalizeActiveStroke(pointerId: number): void {
		if (!activeStroke) return;
		activeStroke.releasedAt = performance.now();
		geo.togglePointerCapture(canvasEl, pointerId, false);
		activeStroke = null;
		activePointerId = null;

		if (prefersReducedMotion) {
			pruneAndDraw();
			const timer = setTimeout(() => {
				expiryTimers = expiryTimers.filter((t) => t !== timer);
				pruneAndDraw();
			}, TOTAL_LIFE_MS);
			expiryTimers.push(timer);
			return;
		}
		scheduleFrame();
	}

	function handlePointerDown(e: PointerEvent): void {
		if (disabled || activePointerId !== null) return;
		if (e.pointerType === 'mouse' && e.button !== 0) return;

		activePointerId = e.pointerId;
		geo.togglePointerCapture(canvasEl, e.pointerId, true);

		const stroke: DoodleStroke = { points: [toPoint(e)], releasedAt: null };
		strokes.push(stroke);
		if (strokes.length > MAX_STROKES) strokes.shift();
		activeStroke = stroke;
		pruneAndDraw();
	}

	function handlePointerMove(e: PointerEvent): void {
		if (disabled || activePointerId !== e.pointerId || !activeStroke) return;
		const pt = toPoint(e);
		const last = activeStroke.points[activeStroke.points.length - 1];
		if (last) {
			const dx = pt.x - last.x;
			const dy = pt.y - last.y;
			if (dx * dx + dy * dy < MIN_DIST_SQ) return;
		}
		activeStroke.points.push(pt);
		pruneAndDraw();
	}

	function handlePointerEnd(e: PointerEvent): void {
		if (activePointerId !== e.pointerId) return;
		finalizeActiveStroke(e.pointerId);
	}

	$effect(() => {
		if (disabled && activePointerId !== null) {
			finalizeActiveStroke(activePointerId);
		}
	});

	onMount(() => {
		if (typeof window === 'undefined') return;
		const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
		prefersReducedMotion = Boolean(mq?.matches);
		const onMotionChange = (ev: MediaQueryListEvent) => {
			prefersReducedMotion = ev.matches;
			if (!prefersReducedMotion && strokes.some((s) => s.releasedAt !== null)) scheduleFrame();
		};
		mq?.addEventListener('change', onMotionChange);
		resizeCanvas();
		window.addEventListener('resize', resizeCanvas);
		return () => {
			mq?.removeEventListener('change', onMotionChange);
			window.removeEventListener('resize', resizeCanvas);
		};
	});

	onDestroy(() => {
		cancelLoop();
		clearExpiryTimers();
		strokes = [];
		activeStroke = null;
	});
</script>

<canvas
	bind:this={canvasEl}
	aria-hidden="true"
	class="fixed inset-0 z-0 h-full w-full touch-none {disabled ? 'pointer-events-none' : ''}"
	onpointerdown={handlePointerDown}
	onpointermove={handlePointerMove}
	onpointerup={handlePointerEnd}
	onpointercancel={handlePointerEnd}
></canvas>
