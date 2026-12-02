import { describe, expect, test } from 'bun:test';
import {
	applySurfaceOffset,
	clampBubbleConfig,
	clampOpticsConfig,
	computeLensDisplacement,
	computeSnellBend,
	computeSurfaceNormalizedRect,
	DEFAULT_BUBBLE_CONFIG,
	DEFAULT_OPTICS_CONFIG,
	detectWebGLSupport,
	getPresetOpticsMultiplier,
	getThemeGlassPalette,
	MAX_BUBBLE_COUNT
} from './optics';
import { BUBBLES_FRAGMENT_SHADER, GLASS_FRAGMENT_SHADER } from './shaders';

describe('Modular Liquid Glass WebGL Architecture', () => {
	test('computeSnellBend respeita limites de borda (0..1) e monotonicidade decrescente', () => {
		expect(computeSnellBend(-0.2)).toBe(1);
		expect(computeSnellBend(0)).toBe(1);
		expect(computeSnellBend(1)).toBe(0);
		expect(computeSnellBend(1.5)).toBe(0);
		expect(computeSnellBend(Number.NaN)).toBe(1);

		const b1 = computeSnellBend(0.2);
		const b2 = computeSnellBend(0.5);
		const b3 = computeSnellBend(0.8);

		expect(b1).toBeGreaterThan(b2);
		expect(b2).toBeGreaterThan(b3);
		expect(b3).toBeGreaterThan(0);
		expect(b1).toBeLessThan(1);
	});

	test('computeLensDisplacement zera deslocamento no centro plano e aplica refração simétrica nas bordas', () => {
		const center = computeLensDisplacement(150, 50, 300, 100, 20, 18);
		expect(center).toEqual({ dx: 0, dy: 0, edgeWeight: 0 });

		const outside = computeLensDisplacement(-2, 50, 300, 100, 20, 18);
		expect(outside).toEqual({ dx: 0, dy: 0, edgeWeight: 0 });

		const topEdge = computeLensDisplacement(150, 3, 300, 100, 20, 18);
		const bottomEdge = computeLensDisplacement(150, 97, 300, 100, 20, 18);
		expect(topEdge.dx).toBe(0);
		expect(topEdge.dy).toBeLessThan(0);
		expect(bottomEdge.dy).toBeCloseTo(-topEdge.dy, 5);
		expect(topEdge.edgeWeight).toBeGreaterThan(0.5);

		const leftCorner = computeLensDisplacement(8, 8, 300, 100, 20, 18);
		const rightCorner = computeLensDisplacement(292, 8, 300, 100, 20, 18);
		expect(leftCorner.dx).toBeLessThan(0);
		expect(rightCorner.dx).toBeCloseTo(-leftCorner.dx, 5);
		expect(rightCorner.dy).toBeCloseTo(leftCorner.dy, 5);
	});

	test('clampOpticsConfig sanitiza extremos e NaN com segurança', () => {
		const clamped = clampOpticsConfig({
			radius: 999,
			bevel: 200,
			scale: -50,
			chroma: 4,
			blur: Number.NaN,
			saturate: 10,
			brightness: 0.1
		});

		expect(clamped.radius).toBe(64);
		expect(clamped.bevel).toBe(48);
		expect(clamped.scale).toBe(0);
		expect(clamped.chroma).toBe(0.5);
		expect(clamped.blur).toBe(DEFAULT_OPTICS_CONFIG.blur);
		expect(clamped.saturate).toBe(2.2);
		expect(clamped.brightness).toBe(0.6);
	});

	test('getPresetOpticsMultiplier diferencia perfis hud, panel, dock e pill', () => {
		const hud = getPresetOpticsMultiplier('hud');
		const panel = getPresetOpticsMultiplier('panel');
		const dock = getPresetOpticsMultiplier('dock');
		const pill = getPresetOpticsMultiplier('pill');

		expect(hud.scaleFactor).toBe(1);
		expect(panel.scaleFactor).toBeGreaterThan(hud.scaleFactor);
		expect(dock.scaleFactor).toBeLessThan(hud.scaleFactor);
		expect(pill.bevelFactor).toBeLessThan(hud.bevelFactor);
	});

	test('computeSurfaceNormalizedRect e applySurfaceOffset calculam translação sem reflow', () => {
		const base = computeSurfaceNormalizedRect(
			{ left: 120, top: 60, width: 400, height: 100 },
			{ left: 20, top: 10, width: 1000, height: 500 }
		);
		expect(base.normX).toBeCloseTo(0.1, 6);
		expect(base.normY).toBeCloseTo(0.1, 6);
		expect(base.normW).toBeCloseTo(0.4, 6);
		expect(base.normH).toBeCloseTo(0.2, 6);

		const translated = applySurfaceOffset(base, 100, 50, 1000, 500);
		expect(translated.normX).toBeCloseTo(0.2, 6);
		expect(translated.normY).toBeCloseTo(0.2, 6);
		expect(translated.normW).toBe(base.normW);
		expect(translated.normH).toBe(base.normH);

		const zeroStage = computeSurfaceNormalizedRect(
			{ left: 10, top: 10, width: 0, height: 0 },
			{ left: 0, top: 0, width: 0, height: 0 }
		);
		expect(zeroStage.width).toBe(1);
		expect(zeroStage.height).toBe(1);
		expect(Number.isFinite(zeroStage.normW)).toBe(true);
	});

	test('getThemeGlassPalette calibra tint e brilho distintos entre Light e Dark', () => {
		const light = getThemeGlassPalette('light');
		const dark = getThemeGlassPalette('dark');

		expect(light.brightnessOffset).toBeGreaterThan(dark.brightnessOffset);
		expect(light.tintTop[0]).toBeGreaterThan(dark.tintTop[0]);
		expect(dark.saturateMultiplier).toBeGreaterThan(light.saturateMultiplier);
	});

	test('GLASS_FRAGMENT_SHADER mantém otimizações (MAX_BEND constante, 1x lensDisp, fast-path interior)', () => {
		expect(GLASS_FRAGMENT_SHADER).toContain('const float IOR = 1.5;');
		expect(GLASS_FRAGMENT_SHADER).toContain('const float MAX_BEND =');
		expect(GLASS_FRAGMENT_SHADER).not.toContain('cos(asin(');
		expect(GLASS_FRAGMENT_SHADER).toContain('isBevel');
		expect(GLASS_FRAGMENT_SHADER).toContain('smoothstep');

		const mainSection = GLASS_FRAGMENT_SHADER.split('void main()')[1] ?? '';
		const lensDispCallsInMain = mainSection.match(/lensDisp\(/g)?.length ?? 0;
		expect(lensDispCallsInMain).toBe(1);
	});

	test('detectWebGLSupport retorna false em ambiente sem browser', () => {
		expect(detectWebGLSupport()).toBe(false);
	});

	test('clampBubbleConfig sanitiza quantidade (0..MAX_BUBBLE_COUNT), velocidade (0..3) e NaN', () => {
		expect(clampBubbleConfig()).toEqual(DEFAULT_BUBBLE_CONFIG);

		const clamped = clampBubbleConfig({
			count: 120.7,
			speed: 9.5,
			paused: true
		});
		expect(clamped.count).toBe(MAX_BUBBLE_COUNT);
		expect(clamped.speed).toBe(3);
		expect(clamped.paused).toBe(true);

		const negativeAndNan = clampBubbleConfig({
			count: -5,
			speed: Number.NaN
		});
		expect(negativeAndNan.count).toBe(0);
		expect(negativeAndNan.speed).toBe(DEFAULT_BUBBLE_CONFIG.speed);
	});

	test('BUBBLES_FRAGMENT_SHADER expõe uniforms e teto constante de bolhas na GPU', () => {
		expect(BUBBLES_FRAGMENT_SHADER).toContain('uniform vec2 uStageSize;');
		expect(BUBBLES_FRAGMENT_SHADER).toContain('uniform float uTime;');
		expect(BUBBLES_FRAGMENT_SHADER).toContain('uniform float uBubbleCount;');
		expect(BUBBLES_FRAGMENT_SHADER).toContain('uniform float uBubbleSpeed;');
		expect(BUBBLES_FRAGMENT_SHADER).toContain('uniform float uIsDark;');
		expect(BUBBLES_FRAGMENT_SHADER).toContain(`for (int i = 0; i < ${MAX_BUBBLE_COUNT}; i++)`);
		expect(BUBBLES_FRAGMENT_SHADER).toContain('smoothstep');
	});
});
