import {
	MAX_SCALE_DESENHO_BYTES,
	ROCK_MAX_AREA_PX2,
	ROCK_MAX_HEIGHT_PX,
	areaPx2ToHeight,
	areaToPercent,
	areaToPercentInt,
	clampSignedArea,
	heightToAreaPx2,
	ladoFromSignedArea,
	percentToSignedArea,
	sanitizeScaleDesenho,
	signedAreaFromSideAndArea
} from '$lib/engine/render/rock-area';
import type {
	LobbyTeamChoice,
	RockSide,
	ScaleMode,
	ScalePreviewPayload,
	TeamId
} from '$lib/engine/types';

export { areaToPercent, percentToSignedArea, sanitizeScaleDesenho, signedAreaFromSideAndArea };

export type CanvasPoint = { x: number; y: number };

export interface PanDragState {
	side: 'left' | 'right';
	pointerId: number;
	startY: number;
	startH: number;
}

export function togglePointerCapture(
	el: HTMLElement | null,
	pointerId: number,
	grab: boolean
): void {
	if (!el) return;
	try {
		if (grab) el.setPointerCapture(pointerId);
		else if (el.hasPointerCapture?.(pointerId)) el.releasePointerCapture(pointerId);
	} catch {
		// Ignora ambientes sem suporte a pointer capture
	}
}

export function getReadbackContext(
	canvas: HTMLCanvasElement | null
): CanvasRenderingContext2D | null {
	return canvas?.getContext('2d', { willReadFrequently: true }) ?? null;
}

export function createChalkPattern(ctx: CanvasRenderingContext2D): CanvasPattern | null {
	if (typeof document === 'undefined') return null;
	const tile = document.createElement('canvas');
	tile.width = 24;
	tile.height = 24;
	const tctx = tile.getContext('2d');
	if (!tctx) return null;
	const img = tctx.createImageData(24, 24);
	for (let y = 0; y < 24; y += 1) {
		for (let x = 0; x < 24; x += 1) {
			const i = (y * 24 + x) * 4;
			const grain = ((x * 7 + y * 13) ^ (x * y)) & 3;
			img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
			img.data[i + 3] = 192 + grain * 18;
		}
	}
	tctx.putImageData(img, 0, 0);
	return ctx.createPattern(tile, 'repeat');
}

export function drawChalkStroke(
	ctx: CanvasRenderingContext2D,
	from: CanvasPoint,
	to: CanvasPoint,
	erase: boolean
): void {
	ctx.save();
	ctx.globalCompositeOperation = erase ? 'destination-out' : 'source-over';
	ctx.strokeStyle = erase ? '#000000' : 'rgba(255, 255, 255, 0.88)';
	ctx.fillStyle = erase ? '#000000' : 'rgba(255, 255, 255, 0.45)';
	ctx.lineWidth = erase ? 18 : 2.8;
	ctx.lineCap = 'round';
	ctx.lineJoin = 'round';
	ctx.beginPath();
	ctx.moveTo(from.x, from.y);
	ctx.lineTo(to.x, to.y);
	ctx.stroke();
	if (erase) {
		ctx.beginPath();
		ctx.arc(to.x, to.y, 9, 0, Math.PI * 2);
		ctx.fill();
	} else {
		ctx.fillRect(to.x + (Math.random() - 0.5) * 5, to.y + (Math.random() - 0.5) * 5, 1.4, 1.4);
		ctx.fillRect(to.x + (Math.random() - 0.5) * 5, to.y + (Math.random() - 0.5) * 5, 1.4, 1.4);
	}
	ctx.restore();
}

function tryEncodeCanvas(target: HTMLCanvasElement): string | undefined {
	for (const quality of [0.6, 0.4, 0.25]) {
		const webp = target.toDataURL('image/webp', quality);
		if (!webp.startsWith('data:image/webp;base64,')) break;
		if (webp.length <= MAX_SCALE_DESENHO_BYTES) return webp;
	}
	const png = target.toDataURL('image/png');
	if (png.startsWith('data:image/png;base64,') && png.length <= MAX_SCALE_DESENHO_BYTES) {
		return png;
	}
	return undefined;
}

export function encodeCanvasWithinBudget(canvas: HTMLCanvasElement): string | undefined {
	const direct = tryEncodeCanvas(canvas);
	if (direct) return direct;
	if (typeof document === 'undefined') return undefined;
	const scaled = document.createElement('canvas');
	let sctx: CanvasRenderingContext2D | null = null;
	for (const scale of [0.75, 0.5, 0.35]) {
		scaled.width = Math.max(1, Math.round(canvas.width * scale));
		scaled.height = Math.max(1, Math.round(canvas.height * scale));
		if (!sctx) {
			sctx = getReadbackContext(scaled);
			if (!sctx) return undefined;
		}
		sctx.drawImage(canvas, 0, 0, scaled.width, scaled.height);
		const candidate = tryEncodeCanvas(scaled);
		if (candidate) return candidate;
	}
	return undefined;
}

export function teamTextClass(team?: LobbyTeamChoice | null): string {
	return team === 'A' ? 'text-team-pato' : team === 'B' ? 'text-team-ganso' : 'text-chalk';
}

export function teamBgClass(team?: LobbyTeamChoice | null): string {
	return team === 'A' ? 'bg-team-pato' : team === 'B' ? 'bg-team-ganso' : 'bg-chalk';
}

export function teamBorderClass(team?: LobbyTeamChoice | null): string {
	return team === 'A'
		? 'border-team-pato'
		: team === 'B'
			? 'border-team-ganso'
			: 'border-chalk-line';
}

export function watchFinePointer(onChange: (matches: boolean) => void): () => void {
	if (typeof window === 'undefined' || !window.matchMedia) return () => {};
	const mq = window.matchMedia('(hover: hover) and (pointer: fine)');
	onChange(mq.matches);
	const handler = (ev: MediaQueryListEvent) => onChange(ev.matches);
	mq.addEventListener('change', handler);
	return () => mq.removeEventListener('change', handler);
}

export function resolveScaleTouchDrag(
	side: 'left' | 'right',
	e: PointerEvent,
	panEl: HTMLElement | null,
	currentSide: RockSide,
	currentH: number
): { dragState: PanDragState; signedArea?: number } {
	const init = computeInitialTouchHeight(currentSide, side, currentH);
	togglePointerCapture(panEl, e.pointerId, true);
	return {
		dragState: { side, pointerId: e.pointerId, startY: e.clientY, startH: init.startH },
		...(init.placed && init.signedArea !== undefined ? { signedArea: init.signedArea } : {})
	};
}

export function computeScalePropSync(
	pct: number,
	lado: RockSide,
	modo: ScaleMode,
	desenhoRaw: string | null,
	prev: { synced: boolean; pct: number; modo: ScaleMode; desenho: string }
) {
	const desenho = sanitizeScaleDesenho(desenhoRaw);
	const isReset = pct === 50 && lado === 'none' && prev.pct !== 50;
	const areaChanged = !prev.synced || isReset || Math.abs(pct - prev.pct) > 0.6;
	const metaChanged = modo !== prev.modo || desenho !== prev.desenho;
	return {
		changed: areaChanged || metaChanged,
		areaChanged,
		shouldClear: prev.synced && pct === 50 && lado === 'none',
		desenho,
		signedArea: percentToSignedArea(pct)
	};
}

export interface ChalkScaleProps {
	mode: 'clue' | 'guess' | 'readonly' | 'reveal';
	team?: TeamId | null;
	targetLado?: RockSide;
	targetHeightPx?: number | null;
	palpiteAreaPct?: number;
	palpiteLado?: RockSide;
	palpiteModo?: ScaleMode;
	palpiteDesenho?: string | null;
	disabled?: boolean;
	isTouchMode?: boolean;
	onScaleChange?: (payload: ScalePreviewPayload) => void;
}

export const SCALE_VIEWBOX = 430;
export const PAN_SLOT_WIDTH = 140;
export const PAN_SLOT_HEIGHT = 110;
export const SCALE_PIVOT_X = 216.605;
export const SCALE_PIVOT_Y = 172.935;
export const SCALE_BASE_LEVEL_DEG = -9.03;
export const SCALE_MAX_TILT_DEG = 16;

export const SCALE_CRESCENT_D = 'M216.605 149.135a23.8 23.8 0 0 1 0 47.6 16 23.8 0 0 0 0-47.6z';
export const SCALE_BEAM_D =
	'M49.035 133.625q14 7 35.17 9.76C138 150 178 164.45 216.605 164.45c38.395 0 78.395 11.55 132.69 21.065q16 3 29.035 5.435l10.67-3.45';

export const SCALE_PANS = [
	{
		side: 'left' as const,
		label: 'Prato esquerdo',
		ax: 84.205,
		ay: 143.385,
		panY: 283.725,
		hangerD: 'M45.695 283.735l38.51-140.35 38.5 140.35',
		bowlD: 'M42.145 283.725h84.12c0 24.275-19.265 40.41-42.06 40.41s-42.06-16.135-42.06-40.41z'
	},
	{
		side: 'right' as const,
		label: 'Prato direito',
		ax: 349.295,
		ay: 185.515,
		panY: 325.865,
		hangerD: 'M310.785 325.865l38.51-140.35 38.5 140.35',
		bowlD: 'M307.235 325.865h84.12c0 24.275-19.265 40.41-42.06 40.41s-42.06-16.135-42.06-40.41z'
	}
] as const;

export function rotateApexOffset(
	ax: number,
	ay: number,
	angleDeg: number
): { dx: number; dy: number } {
	const rad = (angleDeg * Math.PI) / 180;
	const dx = ax - SCALE_PIVOT_X;
	const dy = ay - SCALE_PIVOT_Y;
	const cos = Math.cos(rad);
	const sin = Math.sin(rad);
	return {
		dx: SCALE_PIVOT_X + dx * cos - dy * sin - ax,
		dy: SCALE_PIVOT_Y + dx * sin + dy * cos - ay
	};
}

export function panSlotStyle(ax: number, panY: number, offset: { dx: number; dy: number }): string {
	const tx = -50 + (offset.dx / PAN_SLOT_WIDTH) * 100;
	const ty = -100 + (offset.dy / PAN_SLOT_HEIGHT) * 100;
	return `left: ${(ax / SCALE_VIEWBOX) * 100}%; top: ${((panY + 2) / SCALE_VIEWBOX) * 100}%; width: ${(PAN_SLOT_WIDTH / SCALE_VIEWBOX) * 100}%; height: ${(PAN_SLOT_HEIGHT / SCALE_VIEWBOX) * 100}%; transform: translate(${tx.toFixed(3)}%, ${ty.toFixed(3)}%);`;
}

export function computeScaleView(params: {
	mode: 'clue' | 'guess' | 'readonly' | 'reveal';
	targetLado: RockSide;
	targetHeightPx: number | null;
	palpiteAreaPct: number;
	palpiteLado: RockSide;
	palpiteModo: ScaleMode;
	palpiteDesenho: string | null;
	localSignedArea: number;
	localModo: ScaleMode;
	localDesenho: string;
}) {
	const targetSignedArea =
		params.targetLado !== 'none' && params.targetHeightPx != null
			? signedAreaFromSideAndArea(params.targetLado, heightToAreaPx2(params.targetHeightPx))
			: 0;
	const guessSignedArea =
		params.mode === 'guess' ? params.localSignedArea : percentToSignedArea(params.palpiteAreaPct);
	const activeSignedArea =
		params.mode === 'clue' || params.mode === 'reveal' ? targetSignedArea : guessSignedArea;
	const ratio = Math.max(-1, Math.min(1, clampSignedArea(activeSignedArea) / ROCK_MAX_AREA_PX2));
	const beamAngleDeg = SCALE_BASE_LEVEL_DEG + ratio * SCALE_MAX_TILT_DEG;
	const panOffsets = {
		left: rotateApexOffset(SCALE_PANS[0].ax, SCALE_PANS[0].ay, beamAngleDeg),
		right: rotateApexOffset(SCALE_PANS[1].ax, SCALE_PANS[1].ay, beamAngleDeg)
	};
	const guessSide =
		params.mode !== 'guess' && params.palpiteLado !== 'none'
			? params.palpiteLado
			: ladoFromSignedArea(guessSignedArea);
	return {
		beamAngleDeg,
		panOffsets,
		guessSide,
		guessHeightPx: areaPx2ToHeight(Math.abs(guessSignedArea)),
		safeGuessDesenho: sanitizeScaleDesenho(
			params.mode === 'guess' ? params.localDesenho : params.palpiteDesenho
		),
		guessModo: params.mode === 'guess' ? params.localModo : params.palpiteModo,
		currentSliderPct: Math.round(areaToPercent(guessSignedArea))
	};
}

export function buildScalePayload(
	signedArea: number,
	modo: ScaleMode,
	desenho?: string
): { clamped: number; pct: number; payload: ScalePreviewPayload } {
	const clamped = clampSignedArea(signedArea);
	return {
		clamped,
		pct: areaToPercent(clamped),
		payload: {
			posicao: areaToPercentInt(clamped),
			areaPx2: clamped,
			lado: ladoFromSignedArea(clamped),
			modo,
			...(desenho !== undefined ? { desenho } : {})
		}
	};
}

export function computeInitialTouchHeight(
	currentSide: RockSide,
	panSide: 'left' | 'right',
	currentH: number
) {
	if (currentSide === panSide && currentH > 0) return { startH: currentH, placed: false };
	const startH = ROCK_MAX_HEIGHT_PX / 2;
	return {
		startH,
		placed: true,
		signedArea: signedAreaFromSideAndArea(panSide, heightToAreaPx2(startH))
	};
}

export function computeDraggedSignedArea(
	side: 'left' | 'right',
	startH: number,
	deltaY: number
): number {
	const nextH = Math.max(0, Math.min(ROCK_MAX_HEIGHT_PX, startH - deltaY * 0.55));
	return nextH <= 0.5 ? 0 : signedAreaFromSideAndArea(side, heightToAreaPx2(nextH));
}

export function resolveSliderKeyPct(
	key: string,
	shiftKey: boolean,
	currentPct: number
): number | null {
	const step = shiftKey ? 5 : 1;
	const map: Record<string, number> = {
		ArrowLeft: currentPct - step,
		ArrowDown: currentPct - step,
		ArrowRight: currentPct + step,
		ArrowUp: currentPct + step,
		PageDown: currentPct - 10,
		PageUp: currentPct + 10,
		Home: 0,
		End: 100
	};
	return key in map ? Math.max(0, Math.min(100, map[key])) : null;
}
