import { describe, expect, test } from 'bun:test';

describe('Fundação UI Mobile-First e Orçamento de Contexto', () => {
	test('check-constraints passa sem violações', () => {
		const proc = Bun.spawnSync(['bun', 'run', 'scripts/check-constraints.ts'], {
			cwd: process.cwd(),
			stdout: 'pipe',
			stderr: 'pipe'
		});
		const stderr = new TextDecoder().decode(proc.stderr);
		expect(proc.exitCode, stderr).toBe(0);
	});

	test('check-context-budget passa dentro do limite de caracteres e links', () => {
		const proc = Bun.spawnSync(['bun', 'run', 'scripts/check-context-budget.ts'], {
			cwd: process.cwd(),
			stdout: 'pipe',
			stderr: 'pipe'
		});
		const stderr = new TextDecoder().decode(proc.stderr);
		expect(proc.exitCode, stderr).toBe(0);
	});
});
