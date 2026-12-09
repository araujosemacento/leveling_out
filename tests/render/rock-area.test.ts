import { describe, expect, it } from 'bun:test';
import {
	ROCK_MAX_AREA_PX2,
	ROCK_MAX_HEIGHT_PX,
	ROCK_VIEWBOX_AREA,
	ROCK_VIEWBOX_SIZE,
	areaPx2ToHeight,
	areaToPercent,
	areaToPercentInt,
	computeScoringZones,
	getRockMetricsFromSpectrum,
	heightToAreaPx2,
	percentToSignedArea,
	sanitizeScaleDesenho,
	signedAreaFromSideAndArea
} from '../../src/lib/engine/render/rock-area';

describe('Geometria de Área da Balança de Pedras (render/rock-area.ts)', () => {
	it('expõe as constantes geométricas canônicas 1:1 com rock_area.go', () => {
		expect(ROCK_VIEWBOX_SIZE).toBe(32);
		expect(ROCK_MAX_HEIGHT_PX).toBe(72);
		expect(ROCK_VIEWBOX_AREA).toBe(567.582);
		expect(ROCK_MAX_AREA_PX2).toBe(2873.38);
	});

	it('converte espectro [0, 100] em métricas da pedra com clamp seguro', () => {
		const clampLow = getRockMetricsFromSpectrum(-15);
		expect(clampLow.side).toBe('left');
		expect(clampLow.heightPx).toBeCloseTo(72, 6);
		expect(clampLow.areaPx2).toBeCloseTo(ROCK_MAX_AREA_PX2, 6);
		expect(clampLow.signedAreaPx2).toBeCloseTo(-ROCK_MAX_AREA_PX2, 6);
		expect(clampLow.areaPct).toBeCloseTo(0, 6);

		const q1 = getRockMetricsFromSpectrum(25);
		expect(q1.side).toBe('left');
		expect(q1.heightPx).toBeCloseTo(36, 6);
		expect(q1.areaPx2).toBeCloseTo(ROCK_MAX_AREA_PX2 * 0.25, 6);
		expect(q1.signedAreaPx2).toBeCloseTo(-ROCK_MAX_AREA_PX2 * 0.25, 6);
		expect(q1.areaPct).toBeCloseTo(37.5, 6);

		const neutral = getRockMetricsFromSpectrum(50);
		expect(neutral).toEqual({
			side: 'none',
			heightPx: 0,
			areaPx2: 0,
			signedAreaPx2: 0,
			areaPct: 50
		});

		const q3 = getRockMetricsFromSpectrum(75);
		expect(q3.side).toBe('right');
		expect(q3.heightPx).toBeCloseTo(36, 6);
		expect(q3.areaPx2).toBeCloseTo(ROCK_MAX_AREA_PX2 * 0.25, 6);
		expect(q3.signedAreaPx2).toBeCloseTo(ROCK_MAX_AREA_PX2 * 0.25, 6);
		expect(q3.areaPct).toBeCloseTo(62.5, 6);

		const clampHigh = getRockMetricsFromSpectrum(130);
		expect(clampHigh.side).toBe('right');
		expect(clampHigh.heightPx).toBeCloseTo(72, 6);
		expect(clampHigh.signedAreaPx2).toBeCloseTo(ROCK_MAX_AREA_PX2, 6);
		expect(clampHigh.areaPct).toBeCloseTo(100, 6);

		const nanSafe = getRockMetricsFromSpectrum(Number.NaN);
		expect(nanSafe.side).toBe('none');
		expect(nanSafe.areaPct).toBe(50);
	});

	it('converte altura <-> área e lado + área <-> área assinada sem perda', () => {
		expect(heightToAreaPx2(0)).toBe(0);
		expect(heightToAreaPx2(-10)).toBe(0);
		expect(heightToAreaPx2(36)).toBeCloseTo(ROCK_MAX_AREA_PX2 * 0.25, 6);
		expect(heightToAreaPx2(100)).toBeCloseTo(ROCK_MAX_AREA_PX2, 6);

		expect(areaPx2ToHeight(0)).toBe(0);
		expect(areaPx2ToHeight(ROCK_MAX_AREA_PX2 * 0.25)).toBeCloseTo(36, 6);
		expect(areaPx2ToHeight(ROCK_MAX_AREA_PX2)).toBeCloseTo(72, 6);
		expect(areaPx2ToHeight(99999)).toBeCloseTo(72, 6);

		expect(signedAreaFromSideAndArea('none', 500)).toBe(0);
		expect(signedAreaFromSideAndArea('left', 0)).toBe(0);
		expect(Object.is(signedAreaFromSideAndArea('left', 0), -0)).toBe(false);
		expect(signedAreaFromSideAndArea('left', 718.345)).toBeCloseTo(-718.345, 6);
		expect(signedAreaFromSideAndArea('right', 99999)).toBeCloseTo(ROCK_MAX_AREA_PX2, 6);
	});

	it('converte área assinada <-> percentual com simetria inteira em torno de 50', () => {
		expect(areaToPercent(-ROCK_MAX_AREA_PX2 * 2)).toBe(0);
		expect(areaToPercent(-ROCK_MAX_AREA_PX2 * 0.25)).toBeCloseTo(37.5, 6);
		expect(areaToPercent(0)).toBe(50);
		expect(areaToPercent(ROCK_MAX_AREA_PX2 * 0.25)).toBeCloseTo(62.5, 6);
		expect(areaToPercent(ROCK_MAX_AREA_PX2 * 2)).toBe(100);

		expect(areaToPercentInt(-ROCK_MAX_AREA_PX2 * 0.25)).toBe(37);
		expect(areaToPercentInt(0)).toBe(50);
		expect(areaToPercentInt(ROCK_MAX_AREA_PX2 * 0.25)).toBe(63);
		expect(areaToPercentInt(Number.NaN)).toBe(50);

		expect(percentToSignedArea(50)).toBe(0);
		expect(percentToSignedArea(37.5)).toBeCloseTo(-ROCK_MAX_AREA_PX2 * 0.25, 6);
		expect(percentToSignedArea(100)).toBeCloseTo(ROCK_MAX_AREA_PX2, 6);
	});

	it('calcula zonas de pontuação (±12, ±6, ±2) limitadas ao intervalo [0, 100]', () => {
		expect(computeScoringZones(50)).toEqual([
			{ tier: 'PERTO', points: 2, startPct: 38, endPct: 62 },
			{ tier: 'MUITO_PERTO', points: 3, startPct: 44, endPct: 56 },
			{ tier: 'NA_MOSCA', points: 4, startPct: 48, endPct: 52 }
		]);

		expect(computeScoringZones(4)).toEqual([
			{ tier: 'PERTO', points: 2, startPct: 0, endPct: 16 },
			{ tier: 'MUITO_PERTO', points: 3, startPct: 0, endPct: 10 },
			{ tier: 'NA_MOSCA', points: 4, startPct: 2, endPct: 6 }
		]);

		expect(computeScoringZones(99)).toEqual([
			{ tier: 'PERTO', points: 2, startPct: 87, endPct: 100 },
			{ tier: 'MUITO_PERTO', points: 3, startPct: 93, endPct: 100 },
			{ tier: 'NA_MOSCA', points: 4, startPct: 97, endPct: 100 }
		]);
	});

	it('valida desenho base64 com sanitizeScaleDesenho igual ao backend Go', () => {
		expect(sanitizeScaleDesenho('data:image/png;base64,AAA')).toBe('data:image/png;base64,AAA');
		expect(sanitizeScaleDesenho('data:image/webp;base64,iVBORw0=')).toBe(
			'data:image/webp;base64,iVBORw0='
		);
		expect(sanitizeScaleDesenho('')).toBe('');
		expect(sanitizeScaleDesenho(null)).toBe('');
		expect(sanitizeScaleDesenho('data:image/svg+xml;base64,PHN2Zz4=')).toBe('');
		expect(sanitizeScaleDesenho('javascript:alert(1)')).toBe('');
		expect(sanitizeScaleDesenho('data:image/png;base64,<script>')).toBe('');
		expect(sanitizeScaleDesenho('data:image/png;base64,AAA"onload=1')).toBe('');
		expect(sanitizeScaleDesenho('data:image/png;base64,' + 'A'.repeat(12288))).toBe('');
	});
});
