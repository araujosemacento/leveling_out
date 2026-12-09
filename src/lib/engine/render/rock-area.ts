/**
 * Geometria Pura da Balança de Pedras (Camada de Render)
 * Espelho 1:1 de backend/internal/components/rock_area.go.
 */

import type { RockSide } from '../types';

export const ROCK_VIEWBOX_SIZE = 32;
export const ROCK_MAX_HEIGHT_PX = 72;
export const ROCK_VIEWBOX_AREA = 567.582;
export const ROCK_MAX_AREA_PX2 = 2873.38;
export const MAX_SCALE_DESENHO_BYTES = 12288;

/**
 * Valida e higieniza snapshots base64 de desenho na balança (espelho de sanitizeDesenho no Go).
 */
export function sanitizeScaleDesenho(raw: unknown): string {
	if (typeof raw !== 'string' || raw.length === 0 || raw.length > MAX_SCALE_DESENHO_BYTES) {
		return '';
	}
	if (/[<>"'\r\n\t\s]/.test(raw)) {
		return '';
	}
	let b64Payload: string;
	if (raw.startsWith('data:image/png;base64,')) {
		b64Payload = raw.slice('data:image/png;base64,'.length);
	} else if (raw.startsWith('data:image/webp;base64,')) {
		b64Payload = raw.slice('data:image/webp;base64,'.length);
	} else {
		return '';
	}
	if (b64Payload.length === 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(b64Payload)) {
		return '';
	}
	return raw;
}

export interface RockMetrics {
	side: RockSide;
	heightPx: number;
	areaPx2: number;
	signedAreaPx2: number;
	areaPct: number;
}

export interface ScoringZone {
	tier: 'PERTO' | 'MUITO_PERTO' | 'NA_MOSCA';
	points: 2 | 3 | 4;
	startPct: number;
	endPct: number;
}

function clampRange(value: number, min: number, max: number, fallback: number): number {
	if (!Number.isFinite(value)) return fallback;
	if (value < min) return min;
	if (value > max) return max;
	return value;
}

/**
 * Restringe a área assinada ao intervalo [-ROCK_MAX_AREA_PX2, +ROCK_MAX_AREA_PX2].
 */
export function clampSignedArea(signedAreaPx2: number): number {
	const clamped = clampRange(signedAreaPx2, -ROCK_MAX_AREA_PX2, ROCK_MAX_AREA_PX2, 0);
	return clamped === 0 ? 0 : clamped;
}

/**
 * Infere o lado da balança a partir do sinal da área assinada.
 */
export function ladoFromSignedArea(signedAreaPx2: number): RockSide {
	if (!Number.isFinite(signedAreaPx2) || signedAreaPx2 === 0) return 'none';
	return signedAreaPx2 < 0 ? 'left' : 'right';
}

/**
 * Converte a altura da pedra em pixels [0, ROCK_MAX_HEIGHT_PX] para área em px².
 */
export function heightToAreaPx2(heightPx: number): number {
	const h = clampRange(heightPx, 0, ROCK_MAX_HEIGHT_PX, 0);
	if (h === 0) return 0;
	const ratio = h / ROCK_MAX_HEIGHT_PX;
	return ROCK_MAX_AREA_PX2 * ratio * ratio;
}

/**
 * Converte área em px² [0, ROCK_MAX_AREA_PX2] para altura da pedra em pixels.
 */
export function areaPx2ToHeight(areaPx2: number): number {
	const area = clampRange(areaPx2, 0, ROCK_MAX_AREA_PX2, 0);
	if (area === 0) return 0;
	return Math.sqrt(area / ROCK_MAX_AREA_PX2) * ROCK_MAX_HEIGHT_PX;
}

/**
 * Combina lado e área positiva em área assinada [-ROCK_MAX_AREA_PX2, +ROCK_MAX_AREA_PX2].
 */
export function signedAreaFromSideAndArea(side: RockSide, areaPx2: number): number {
	if (side === 'none') return 0;
	const mag = clampRange(areaPx2, 0, ROCK_MAX_AREA_PX2, 0);
	if (mag === 0) return 0;
	return side === 'left' ? -mag : mag;
}

/**
 * Converte área assinada para percentual contínuo [0, 100] no espectro.
 */
export function areaToPercent(signedAreaPx2: number): number {
	const clamped = clampSignedArea(signedAreaPx2);
	const pct = 50 + 50 * (clamped / ROCK_MAX_AREA_PX2);
	return clampRange(pct, 0, 100, 50);
}

/**
 * Converte área assinada para percentual inteiro [0, 100] simétrico em torno de 50 (igual ao Go math.Round).
 */
export function areaToPercentInt(signedAreaPx2: number): number {
	const clamped = clampSignedArea(signedAreaPx2);
	const delta = 50 * (clamped / ROCK_MAX_AREA_PX2);
	const roundedDelta = delta < 0 ? -Math.round(-delta) : Math.round(delta);
	return clampRange(50 + roundedDelta, 0, 100, 50);
}

/**
 * Converte percentual [0, 100] do espectro de volta para área assinada em px².
 */
export function percentToSignedArea(pct: number): number {
	const clampedPct = clampRange(pct, 0, 100, 50);
	if (clampedPct === 50) return 0;
	return ((clampedPct - 50) / 50) * ROCK_MAX_AREA_PX2;
}

/**
 * Calcula métricas completas da pedra de referência a partir da meta [0, 100].
 */
export function getRockMetricsFromSpectrum(meta: number): RockMetrics {
	const clampedMeta = clampRange(meta, 0, 100, 50);
	let side: RockSide = 'none';
	let heightPx = 0;

	if (clampedMeta < 50) {
		side = 'left';
		heightPx = (ROCK_MAX_HEIGHT_PX * (50 - clampedMeta)) / 50;
	} else if (clampedMeta > 50) {
		side = 'right';
		heightPx = (ROCK_MAX_HEIGHT_PX * (clampedMeta - 50)) / 50;
	}

	const areaPx2 = heightToAreaPx2(heightPx);
	const signedAreaPx2 = signedAreaFromSideAndArea(side, areaPx2);
	const areaPct = areaToPercent(signedAreaPx2);

	return {
		side,
		heightPx,
		areaPx2,
		signedAreaPx2,
		areaPct
	};
}

/**
 * Calcula as faixas de pontuação (±12, ±6, ±2) centradas em metaAreaPct e limitadas a [0, 100].
 */
export function computeScoringZones(metaAreaPct: number): ScoringZone[] {
	const center = clampRange(metaAreaPct, 0, 100, 50);
	const bands: Array<{ tier: ScoringZone['tier']; points: ScoringZone['points']; radius: number }> =
		[
			{ tier: 'PERTO', points: 2, radius: 12 },
			{ tier: 'MUITO_PERTO', points: 3, radius: 6 },
			{ tier: 'NA_MOSCA', points: 4, radius: 2 }
		];

	return bands.map(({ tier, points, radius }) => ({
		tier,
		points,
		startPct: clampRange(center - radius, 0, 100, 0),
		endPct: clampRange(center + radius, 0, 100, 100)
	}));
}
