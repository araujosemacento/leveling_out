<script lang="ts">
	import { ROCK_MAX_AREA_PX2 } from '$lib/engine/render/rock-area';
	import * as geo from './scale-geometry';

	interface Props {
		side: 'left' | 'right';
		active: boolean;
		disabled?: boolean;
		externalClearToken?: number;
		initialDesenho?: string;
		onDragStateChange?: (dragging: boolean) => void;
		onTouchStart?: (e: PointerEvent) => void;
		onAreaChange: (payload: {
			side: 'left' | 'right';
			areaPx2: number;
			previewDataUrl?: string;
		}) => void;
	}

	const CANVAS_W = 140;
	const CANVAS_H = 110;
	const FLOOR_Y = CANVAS_H - 2;
	const GRAVITY_MS = 220;
	const THROTTLE_MS = 90;

	let {
		side,
		active,
		disabled = false,
		externalClearToken = 0,
		initialDesenho = '',
		onDragStateChange,
		onTouchStart,
		onAreaChange
	}: Props = $props();

	let canvasEl = $state<HTMLCanvasElement | null>(null);
	let chalkPattern: CanvasPattern | null = null;
	let activePointerId: number | null = null;
	let dragMode: 'draw' | 'erase' | null = null;
	let strokePoints: geo.CanvasPoint[] = [];
	let lastPt: geo.CanvasPoint | null = null;
	let hasLocalStrokes = false;
	let lastHydratedUrl = '';
	let hydrateVersion = 0;
	let lastEmitMs = 0;
	let throttleTimer: ReturnType<typeof setTimeout> | null = null;
	let gravityRaf: number | null = null;
	let prevActive = false;
	let prevClearToken: number | undefined;

	function cancelGravity(): void {
		if (gravityRaf === null) return;
		if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(gravityRaf);
		gravityRaf = null;
		onDragStateChange?.(false);
	}

	function cancelThrottle(): void {
		if (throttleTimer !== null) clearTimeout(throttleTimer);
		throttleTimer = null;
	}

	function clearCanvas(): void {
		cancelGravity();
		cancelThrottle();
		activePointerId = null;
		dragMode = null;
		strokePoints = [];
		lastPt = null;
		hasLocalStrokes = false;
		lastHydratedUrl = '';
		hydrateVersion += 1;
		onDragStateChange?.(false);
		geo.getReadbackContext(canvasEl)?.clearRect(0, 0, CANVAS_W, CANVAS_H);
	}

	$effect(() => {
		const token = externalClearToken;
		const isActive = active;
		if ((prevClearToken !== undefined && token !== prevClearToken) || (prevActive && !isActive)) {
			clearCanvas();
		}
		prevClearToken = token;
		prevActive = isActive;
	});

	$effect(() => {
		const url = initialDesenho;
		const canvas = canvasEl;
		if (
			!active ||
			!url ||
			!canvas ||
			hasLocalStrokes ||
			url === lastHydratedUrl ||
			typeof Image === 'undefined'
		)
			return;
		const version = ++hydrateVersion;
		const img = new Image();
		img.onload = () => {
			if (version !== hydrateVersion || hasLocalStrokes || !active || !canvasEl) return;
			const ctx = geo.getReadbackContext(canvasEl);
			if (!ctx) return;
			ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
			ctx.drawImage(img, 0, 0, CANVAS_W, CANVAS_H);
			lastHydratedUrl = url;
		};
		img.src = url;
	});

	$effect(() => () => {
		cancelGravity();
		cancelThrottle();
		onDragStateChange?.(false);
	});

	function toCanvasPoint(e: PointerEvent): geo.CanvasPoint {
		const rect = canvasEl?.getBoundingClientRect();
		if (!rect || rect.width <= 0 || rect.height <= 0) return { x: 0, y: 0 };
		return {
			x: Math.max(0, Math.min(CANVAS_W, ((e.clientX - rect.left) / rect.width) * CANVAS_W)),
			y: Math.max(0, Math.min(CANVAS_H, ((e.clientY - rect.top) / rect.height) * CANVAS_H))
		};
	}

	function scanCanvasPixels(ctx: CanvasRenderingContext2D): { count: number; maxY: number } {
		const { data } = ctx.getImageData(0, 0, CANVAS_W, CANVAS_H);
		let count = 0;
		let maxY = -1;
		for (let i = 3, px = 0; i < data.length; i += 4, px += 1) {
			if (data[i] > 64) {
				count += 1;
				maxY = Math.floor(px / CANVAS_W);
			}
		}
		return { count, maxY };
	}

	function emitAreaNow(): void {
		cancelThrottle();
		const ctx = geo.getReadbackContext(canvasEl);
		if (!canvasEl || !ctx) return;
		const areaPx2 = Math.min(ROCK_MAX_AREA_PX2, scanCanvasPixels(ctx).count);
		const previewDataUrl = areaPx2 > 0 ? geo.encodeCanvasWithinBudget(canvasEl) : '';
		lastEmitMs = Date.now();
		onAreaChange({ side, areaPx2, previewDataUrl });
	}

	function settleWithGravity(): void {
		const ctx = geo.getReadbackContext(canvasEl);
		if (!canvasEl || !ctx) return onDragStateChange?.(false);
		const { count, maxY } = scanCanvasPixels(ctx);
		if (count === 0 || maxY < 0 || maxY >= FLOOR_Y || typeof document === 'undefined') {
			onDragStateChange?.(false);
			return emitAreaNow();
		}
		const dropDist = FLOOR_Y - maxY;
		const snap = document.createElement('canvas');
		snap.width = CANVAS_W;
		snap.height = CANVAS_H;
		geo.getReadbackContext(snap)?.drawImage(canvasEl, 0, 0);
		const reduce =
			typeof window !== 'undefined' &&
			window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
		const drawAt = (y: number) => {
			const c = geo.getReadbackContext(canvasEl);
			if (!canvasEl || !c) return false;
			c.clearRect(0, 0, CANVAS_W, CANVAS_H);
			c.drawImage(snap, 0, y);
			return true;
		};
		const finish = () => {
			gravityRaf = null;
			onDragStateChange?.(false);
			if (drawAt(dropDist)) emitAreaNow();
		};
		if (reduce || dropDist <= 1 || typeof requestAnimationFrame !== 'function') return finish();
		cancelGravity();
		onDragStateChange?.(true);
		onAreaChange({ side, areaPx2: Math.min(ROCK_MAX_AREA_PX2, count) });
		const startMs = performance.now();
		const bounceAmp = Math.min(6, dropDist * 0.14);
		const step = (now: number) => {
			const t = Math.min(1, (now - startMs) / GRAVITY_MS);
			const y =
				t < 0.78
					? dropDist * (t / 0.78) * (t / 0.78)
					: dropDist - Math.sin(((t - 0.78) / 0.22) * Math.PI) * bounceAmp;
			if (!drawAt(y)) return;
			if (t < 1) gravityRaf = requestAnimationFrame(step);
			else finish();
		};
		gravityRaf = requestAnimationFrame(step);
	}

	function scheduleEmit(): void {
		const elapsed = Date.now() - lastEmitMs;
		if (elapsed >= THROTTLE_MS) return emitAreaNow();
		if (throttleTimer !== null) return;
		throttleTimer = setTimeout(() => {
			throttleTimer = null;
			emitAreaNow();
		}, THROTTLE_MS - elapsed);
	}

	function handlePointerDown(e: PointerEvent): void {
		if (e.pointerType === 'touch') return onTouchStart?.(e);
		if (disabled || !canvasEl || activePointerId !== null || (e.button !== 0 && e.button !== 2))
			return;
		cancelGravity();
		const ctx = geo.getReadbackContext(canvasEl);
		if (!ctx) return;
		e.preventDefault();
		geo.togglePointerCapture(canvasEl, e.pointerId, true);
		const pt = toCanvasPoint(e);
		activePointerId = e.pointerId;
		lastPt = pt;
		dragMode = e.button === 2 ? 'erase' : 'draw';
		strokePoints = dragMode === 'draw' ? [pt] : [];
		hasLocalStrokes = true;
		onDragStateChange?.(true);
		geo.drawChalkStroke(ctx, pt, pt, dragMode === 'erase');
		scheduleEmit();
	}

	function handlePointerMove(e: PointerEvent): void {
		if (disabled || !dragMode || e.pointerId !== activePointerId || !lastPt) return;
		const ctx = geo.getReadbackContext(canvasEl);
		if (!ctx) return;
		const pt = toCanvasPoint(e);
		if (dragMode === 'draw') {
			const dx = pt.x - lastPt.x;
			const dy = pt.y - lastPt.y;
			if (dx * dx + dy * dy < 2) return;
			strokePoints.push(pt);
		}
		geo.drawChalkStroke(ctx, lastPt, pt, dragMode === 'erase');
		lastPt = pt;
		scheduleEmit();
	}

	function resetStrokeState(e: PointerEvent): void {
		activePointerId = null;
		dragMode = null;
		strokePoints = [];
		lastPt = null;
		geo.togglePointerCapture(canvasEl, e.pointerId, false);
	}

	function finalizePointer(e: PointerEvent): void {
		if (!dragMode || e.pointerId !== activePointerId || !canvasEl) return;
		if (dragMode === 'draw' && strokePoints.length >= 3) {
			const ctx = geo.getReadbackContext(canvasEl);
			if (ctx) {
				ctx.save();
				ctx.globalCompositeOperation = 'source-over';
				ctx.beginPath();
				ctx.moveTo(strokePoints[0].x, strokePoints[0].y);
				for (let i = 1; i < strokePoints.length; i += 1)
					ctx.lineTo(strokePoints[i].x, strokePoints[i].y);
				ctx.closePath();
				chalkPattern ??= geo.createChalkPattern(ctx);
				ctx.fillStyle = chalkPattern ?? 'rgba(255, 255, 255, 0.9)';
				ctx.fill();
				ctx.restore();
			}
		}
		resetStrokeState(e);
		settleWithGravity();
	}

	function cancelPointer(e: PointerEvent): void {
		if (!dragMode || e.pointerId !== activePointerId || !canvasEl) return;
		resetStrokeState(e);
		settleWithGravity();
	}
</script>

<canvas
	bind:this={canvasEl}
	width={CANVAS_W}
	height={CANVAS_H}
	aria-label="Área de desenho no prato {side === 'left' ? 'esquerdo' : 'direito'}"
	class="block h-full w-full touch-none select-none {disabled
		? 'pointer-events-none opacity-80'
		: ''}"
	oncontextmenu={(e) => e.preventDefault()}
	onpointerdown={handlePointerDown}
	onpointermove={handlePointerMove}
	onpointerup={finalizePointer}
	onpointercancel={cancelPointer}
></canvas>
