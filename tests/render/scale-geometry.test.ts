import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'bun:test';
import {
	SCALE_BASE_LEVEL_DEG,
	SCALE_PANS,
	buildScalePayload,
	computeDraggedSignedArea,
	computeInitialTouchHeight,
	computeScaleView,
	getReadbackContext,
	panSlotStyle,
	resolveSliderKeyPct,
	rotateApexOffset,
	teamBgClass,
	teamBorderClass,
	teamTextClass
} from '../../src/lib/components/scale-geometry';
import { ROCK_MAX_AREA_PX2, ROCK_MAX_HEIGHT_PX } from '../../src/lib/engine/render/rock-area';

const ROOT = process.cwd();

describe('Geometria e Interação da Balança (scale-geometry.ts)', () => {
	it('nivela ambos os pratos na mesma altura em -9.03 deg', () => {
		const baseView = computeScaleView({
			mode: 'guess',
			targetLado: 'none',
			targetHeightPx: null,
			palpiteAreaPct: 50,
			palpiteLado: 'none',
			palpiteModo: 'rock',
			palpiteDesenho: null,
			localSignedArea: 0,
			localModo: 'rock',
			localDesenho: ''
		});
		const maxRightView = computeScaleView({
			mode: 'guess',
			targetLado: 'none',
			targetHeightPx: null,
			palpiteAreaPct: 100,
			palpiteLado: 'right',
			palpiteModo: 'rock',
			palpiteDesenho: null,
			localSignedArea: ROCK_MAX_AREA_PX2,
			localModo: 'rock',
			localDesenho: ''
		});
		expect(baseView.beamAngleDeg).toBeCloseTo(SCALE_BASE_LEVEL_DEG, 4);
		expect(maxRightView.beamAngleDeg).toBeCloseTo(SCALE_BASE_LEVEL_DEG + 16, 4);

		const left = rotateApexOffset(SCALE_PANS[0].ax, SCALE_PANS[0].ay, SCALE_BASE_LEVEL_DEG);
		const right = rotateApexOffset(SCALE_PANS[1].ax, SCALE_PANS[1].ay, SCALE_BASE_LEVEL_DEG);
		const leveledLeftY = SCALE_PANS[0].ay + left.dy;
		const leveledRightY = SCALE_PANS[1].ay + right.dy;
		expect(Math.abs(leveledLeftY - leveledRightY)).toBeLessThan(0.05);

		expect(panSlotStyle(SCALE_PANS[0].ax, SCALE_PANS[0].panY, baseView.panOffsets.left)).toContain(
			'left:'
		);
	});

	it('projeta os modos clue, guess, readonly e reveal corretamente', () => {
		const clue = computeScaleView({
			mode: 'clue',
			targetLado: 'left',
			targetHeightPx: ROCK_MAX_HEIGHT_PX,
			palpiteAreaPct: 50,
			palpiteLado: 'none',
			palpiteModo: 'rock',
			palpiteDesenho: null,
			localSignedArea: 0,
			localModo: 'rock',
			localDesenho: ''
		});
		expect(clue.beamAngleDeg).toBeCloseTo(SCALE_BASE_LEVEL_DEG - 16, 4);

		const reveal = computeScaleView({
			mode: 'reveal',
			targetLado: 'right',
			targetHeightPx: 36,
			palpiteAreaPct: 25,
			palpiteLado: 'left',
			palpiteModo: 'draw',
			palpiteDesenho: 'data:image/webp;base64,AAAA',
			localSignedArea: 0,
			localModo: 'rock',
			localDesenho: ''
		});
		expect(reveal.guessSide).toBe('left');
		expect(reveal.safeGuessDesenho).toBe('data:image/webp;base64,AAAA');
		expect(reveal.currentSliderPct).toBe(25);
	});

	it('suporta toque inicial (36px), arrasto vertical invertido e teclado do slider', () => {
		const firstTap = computeInitialTouchHeight('none', 'left', 0);
		expect(firstTap.placed).toBe(true);
		expect(firstTap.startH).toBe(36);
		expect(firstTap.signedArea).toBeCloseTo(-ROCK_MAX_AREA_PX2 * 0.25, 4);

		const keepTap = computeInitialTouchHeight('left', 'left', 48);
		expect(keepTap.placed).toBe(false);
		expect(keepTap.startH).toBe(48);

		const draggedUp = computeDraggedSignedArea('right', 36, -40);
		const draggedDown = computeDraggedSignedArea('right', 36, 40);
		expect(draggedUp).toBeGreaterThan(ROCK_MAX_AREA_PX2 * 0.25);
		expect(draggedDown).toBeLessThan(ROCK_MAX_AREA_PX2 * 0.25);
		expect(computeDraggedSignedArea('left', 10, 100)).toBe(0);

		expect(resolveSliderKeyPct('ArrowLeft', false, 50)).toBe(49);
		expect(resolveSliderKeyPct('ArrowRight', true, 50)).toBe(55);
		expect(resolveSliderKeyPct('PageDown', false, 50)).toBe(40);
		expect(resolveSliderKeyPct('PageUp', false, 50)).toBe(60);
		expect(resolveSliderKeyPct('PageUp', false, 95)).toBe(100);
		expect(resolveSliderKeyPct('PageDown', false, 4)).toBe(0);
		expect(resolveSliderKeyPct('Home', false, 50)).toBe(0);
		expect(resolveSliderKeyPct('End', false, 50)).toBe(100);
		expect(resolveSliderKeyPct('Enter', false, 50)).toBeNull();

		const built = buildScalePayload(-ROCK_MAX_AREA_PX2 * 0.25, 'draw', 'data:image/png;base64,AA');
		expect(built.payload.lado).toBe('left');
		expect(built.payload.posicao).toBe(37);
		expect(built.payload.desenho).toBe('data:image/png;base64,AA');

		const omitted = buildScalePayload(-ROCK_MAX_AREA_PX2 * 0.25, 'draw');
		expect('desenho' in omitted.payload).toBe(false);
	});

	it('garante presença e contratos dos novos componentes da Etapa 3', () => {
		const files = [
			'src/lib/components/FluentRockIcon.svelte',
			'src/lib/components/ScaleDrawCanvas.svelte',
			'src/lib/components/ChalkScale.svelte',
			'src/lib/components/SpectrumVisualBar.svelte'
		];
		for (const file of files) {
			expect(existsSync(resolve(ROOT, file)), `${file} ausente`).toBe(true);
		}
		const chalkScale = readFileSync(resolve(ROOT, 'src/lib/components/ChalkScale.svelte'), 'utf-8');
		expect(chalkScale).toContain('role="slider"');
		expect(chalkScale).toContain('aria-label="Calibração do peso na balança"');

		const layoutCss = readFileSync(resolve(ROOT, 'src/routes/layout.css'), 'utf-8');
		expect(layoutCss).toContain('--cursor-chalk');
		expect(layoutCss).toContain('--zone-bullseye');
		expect(layoutCss).toContain('--zone-close');
		expect(layoutCss).toContain('--zone-near');
	});

	it('usa willReadFrequently em getReadbackContext e evita getContext cru no canvas de desenho', () => {
		expect(getReadbackContext(null)).toBeNull();

		const calls: Array<{ type: string; options: unknown }> = [];
		const fakeCtx = {} as CanvasRenderingContext2D;
		const fakeCanvas = {
			getContext(type: string, options?: unknown) {
				calls.push({ type, options });
				return fakeCtx;
			}
		} as unknown as HTMLCanvasElement;

		expect(getReadbackContext(fakeCanvas)).toBe(fakeCtx);
		expect(calls).toEqual([{ type: '2d', options: { willReadFrequently: true } }]);

		const drawCanvas = readFileSync(
			resolve(ROOT, 'src/lib/components/ScaleDrawCanvas.svelte'),
			'utf-8'
		);
		expect(drawCanvas).toContain('getReadbackContext');
		expect(drawCanvas).not.toContain('.getContext(');

		expect(teamTextClass('A')).toBe('text-team-pato');
		expect(teamTextClass('B')).toBe('text-team-ganso');
		expect(teamTextClass(null)).toBe('text-chalk');
		expect(teamBgClass('A')).toBe('bg-team-pato');
		expect(teamBgClass('B')).toBe('bg-team-ganso');
		expect(teamBorderClass('A')).toBe('border-team-pato');
		expect(teamBorderClass('B')).toBe('border-team-ganso');
		expect(teamBorderClass('ALEATORIO')).toBe('border-chalk-line');
	});
});
