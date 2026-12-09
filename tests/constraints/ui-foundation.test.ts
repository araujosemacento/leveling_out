import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, test } from 'bun:test';

const ROOT = process.cwd();

describe('Fundação UI Mobile-First e Orçamento de Contexto', () => {
	test('check-constraints passa sem violações', () => {
		const proc = Bun.spawnSync(['bun', 'run', 'scripts/check-constraints.ts'], {
			cwd: ROOT,
			stdout: 'pipe',
			stderr: 'pipe'
		});
		const stderr = new TextDecoder().decode(proc.stderr);
		expect(proc.exitCode, stderr).toBe(0);
	});

	test('check-context-budget passa dentro do limite de caracteres e links', () => {
		const proc = Bun.spawnSync(['bun', 'run', 'scripts/check-context-budget.ts'], {
			cwd: ROOT,
			stdout: 'pipe',
			stderr: 'pipe'
		});
		const stderr = new TextDecoder().decode(proc.stderr);
		expect(proc.exitCode, stderr).toBe(0);
	});

	test('componentes reutilizáveis em quadro negro e giz existem e atendem contratos de acessibilidade', () => {
		const expectedComponents = [
			'static/chalk.png',
			'src/lib/components/ChalkFilters.svelte',
			'src/lib/components/ChalkButton.svelte',
			'src/lib/components/ChalkDoodleCanvas.svelte',
			'src/lib/components/ActionTip.svelte',
			'src/lib/components/ChalkInput.svelte',
			'src/lib/components/ChalkboardModal.svelte',
			'src/lib/components/RoomHeader.svelte',
			'src/lib/components/NicknameModal.svelte',
			'src/lib/components/LobbyArena.svelte',
			'src/lib/components/PptHandIcon.svelte',
			'src/lib/components/PptArena.svelte',
			'src/lib/components/SpectrumPickerArena.svelte',
			'src/lib/components/TeamWatermarks.svelte',
			'src/lib/components/FluentRockIcon.svelte',
			'src/lib/components/ScaleDrawCanvas.svelte',
			'src/lib/components/ChalkScale.svelte',
			'src/lib/components/SpectrumVisualBar.svelte',
			'src/lib/components/RoundClueArena.svelte',
			'src/lib/components/RoundGuessArena.svelte',
			'src/lib/components/RoundRevealArena.svelte',
			'src/lib/components/VictoryArena.svelte'
		];
		for (const file of expectedComponents) {
			expect(existsSync(resolve(ROOT, file)), `${file} ausente`).toBe(true);
		}

		const layoutCss = readFileSync(resolve(ROOT, 'src/routes/layout.css'), 'utf-8');
		expect(layoutCss).toContain('.chalkboard-surface');
		expect(layoutCss).toContain('.chalkboard-frame');
		expect(layoutCss).toContain('#bda27e');
		expect(layoutCss).toContain('#b19876');
		expect(layoutCss).toContain('#c9ad86');
		expect(layoutCss).toContain('.chalk-action');
		expect(layoutCss).toContain(".chalk-action[aria-pressed='true']");
		expect(layoutCss).toContain('@media (hover: hover) and (pointer: fine)');
		expect(layoutCss).toContain("url('/chalk.png') 2 2");
		expect(layoutCss).toContain('canvas:not(.pointer-events-none)');
		expect(layoutCss).toContain('.chalk-regular');
		expect(layoutCss).toContain('.chalk-thin');
		expect(layoutCss).toContain('chalk-dust-fall');
		expect(layoutCss).toContain('--team-pato: #7cc6d6');
		expect(layoutCss).toContain('--team-ganso: #e6b89c');
		expect(layoutCss).toContain('@layer base');
		expect(layoutCss).toContain('watermarkDance');
		expect(layoutCss).toContain('steps(1, end)');

		const chalkFilters = readFileSync(
			resolve(ROOT, 'src/lib/components/ChalkFilters.svelte'),
			'utf-8'
		);
		expect(chalkFilters).toContain('id="chalk-regular"');
		expect(chalkFilters).toContain('id="chalk-thin"');

		const rootLayout = readFileSync(resolve(ROOT, 'src/routes/+layout.svelte'), 'utf-8');
		expect(rootLayout).toContain('<ChalkFilters');

		const sandboxApp = readFileSync(resolve(ROOT, 'tests/sandbox/SandboxApp.svelte'), 'utf-8');
		expect(sandboxApp).toContain('<ChalkFilters');
		expect(sandboxApp).toContain('chalkboard-surface');

		const actionTip = readFileSync(resolve(ROOT, 'src/lib/components/ActionTip.svelte'), 'utf-8');
		expect(actionTip).toContain('aria-expanded');
		expect(actionTip).toContain('role="tooltip"');
		expect(actionTip).toContain('align');

		const modal = readFileSync(resolve(ROOT, 'src/lib/components/ChalkboardModal.svelte'), 'utf-8');
		expect(modal).toContain('role="dialog"');
		expect(modal).toContain('aria-modal="true"');
		expect(modal).toContain('backdrop-blur');

		const lobby = readFileSync(resolve(ROOT, 'src/lib/components/LobbyArena.svelte'), 'utf-8');
		expect(lobby).toContain('<ActionTip');
		expect(lobby).toContain('aria-haspopup="menu"');
		expect(lobby).toContain('role="menu"');
		expect(lobby).toContain('role="menuitem"');

		const pptHand = readFileSync(resolve(ROOT, 'src/lib/components/PptHandIcon.svelte'), 'utf-8');
		expect(pptHand).toContain('viewBox="0 0 78 64"');
		expect(pptHand).toContain('fill="currentColor"');
		expect(pptHand).toContain('upright');

		const pptArena = readFileSync(resolve(ROOT, 'src/lib/components/PptArena.svelte'), 'utf-8');
		expect(pptArena).toContain('aria-pressed');
		expect(pptArena).toContain('role="status"');
		expect(pptArena).toContain('animate-ppt-beat-left');
		expect(pptArena).toContain('animate-ppt-reveal-left');
		expect(pptArena).toContain('md:grid-cols-[1fr_3rem_1fr]');

		const spectrumArena = readFileSync(
			resolve(ROOT, 'src/lib/components/SpectrumPickerArena.svelte'),
			'utf-8'
		);
		expect(spectrumArena).toContain('aria-pressed');
		expect(spectrumArena).toContain('role="status"');
		expect(spectrumArena).toContain('upright');

		const teamWatermarks = readFileSync(
			resolve(ROOT, 'src/lib/components/TeamWatermarks.svelte'),
			'utf-8'
		);
		expect(teamWatermarks).toContain('celebrating');
		expect(teamWatermarks).toContain('animate-watermark-dance');

		const rockIcon = readFileSync(
			resolve(ROOT, 'src/lib/components/FluentRockIcon.svelte'),
			'utf-8'
		);
		expect(rockIcon).toContain('aria-hidden="true"');
		expect(rockIcon).toContain('slotHeight');

		const drawCanvas = readFileSync(
			resolve(ROOT, 'src/lib/components/ScaleDrawCanvas.svelte'),
			'utf-8'
		);
		expect(drawCanvas).toContain('aria-label="Área de desenho');
		expect(drawCanvas).not.toContain('cursor-crosshair');
		expect(drawCanvas).toContain('settleWithGravity');

		const chalkScale = readFileSync(resolve(ROOT, 'src/lib/components/ChalkScale.svelte'), 'utf-8');
		expect(chalkScale).toContain('role="group"');
		expect(chalkScale).toContain('aria-label="Balança de pesos"');
		expect(chalkScale).toContain('role="slider"');
		expect(chalkScale).toContain('aria-label="Calibração do peso na balança"');
		expect(chalkScale).toContain('aria-valuenow');
		expect(chalkScale).toContain('isTouchMode = $bindable');
		expect(chalkScale).toContain('slotHeight={geo.PAN_SLOT_HEIGHT}');
		expect(chalkScale).toContain('absolute inset-0 flex items-end justify-center');

		const spectrumBar = readFileSync(
			resolve(ROOT, 'src/lib/components/SpectrumVisualBar.svelte'),
			'utf-8'
		);
		expect(spectrumBar).toContain('role="group"');
		expect(spectrumBar).toContain('aria-label="Espectro:');

		const clueArena = readFileSync(
			resolve(ROOT, 'src/lib/components/RoundClueArena.svelte'),
			'utf-8'
		);
		expect(clueArena).toContain('aria-label="Fase de Dica"');
		expect(clueArena).toContain('role="status"');
		expect(clueArena).toContain('role="alert"');
		expect(clueArena).toContain('clearSubmitTimer');
		expect(clueArena).toContain('proj.numeroRodada');

		const guessArena = readFileSync(
			resolve(ROOT, 'src/lib/components/RoundGuessArena.svelte'),
			'utf-8'
		);
		expect(guessArena).toContain('aria-label="Fase de Palpite"');
		expect(guessArena).toContain('role="status"');
		expect(guessArena).toContain('bind:isTouchMode');
		expect(guessArena).not.toContain('matchMedia');
		expect(guessArena).toContain('clearConfirmTimer');

		const revealArena = readFileSync(
			resolve(ROOT, 'src/lib/components/RoundRevealArena.svelte'),
			'utf-8'
		);
		expect(revealArena).toContain('aria-label="Revelação da Rodada"');
		expect(revealArena).toContain('role="status"');
		expect(revealArena).toContain('areaToPercentInt');
		expect(revealArena).toContain('computeScoringZones');

		const victoryArena = readFileSync(
			resolve(ROOT, 'src/lib/components/VictoryArena.svelte'),
			'utf-8'
		);
		expect(victoryArena).toContain('aria-label="Resultado Final da Partida"');
		expect(victoryArena).toContain('role="status"');
		expect(victoryArena).toContain('Revanche');
		expect(victoryArena).toContain('Sair da partida');
		expect(victoryArena).toContain('onLeaveRoom');
		expect(victoryArena).toContain('<details');

		const roomPage = readFileSync(resolve(ROOT, 'src/routes/[sala]/+page.svelte'), 'utf-8');
		expect(roomPage).toContain('hasJoinedSession');
		expect(roomPage).toContain('<TeamWatermarks');
		expect(roomPage).toContain("gameState?.fase === 'RODADA_PALPITE'");
		expect(roomPage).toContain('VictoryArena');
		expect(roomPage).not.toContain('Fase em reconstrução');

		const doodleCanvas = readFileSync(
			resolve(ROOT, 'src/lib/components/ChalkDoodleCanvas.svelte'),
			'utf-8'
		);
		expect(doodleCanvas).toContain('createChalkPattern');
		expect(doodleCanvas).toContain('requestAnimationFrame');
		expect(doodleCanvas).toContain('prefers-reduced-motion');

		const homePage = readFileSync(resolve(ROOT, 'src/routes/+page.svelte'), 'utf-8');
		expect(homePage).toContain('<ChalkDoodleCanvas');
	});
});
