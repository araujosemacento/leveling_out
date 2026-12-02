import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

const MAX_GLASS_MODULE_LINES = 400;
const GLASS_DIR = resolve(process.cwd(), 'src/lib/glass');
const GLASS_TESTS_DIR = resolve(process.cwd(), 'tests/glass');

function collectFiles(dir: string, out: string[] = []): string[] {
	if (!existsSync(dir)) return out;
	for (const entry of readdirSync(dir)) {
		const full = join(dir, entry);
		const st = statSync(full);
		if (st.isDirectory()) {
			collectFiles(full, out);
		} else if (full.endsWith('.ts') || full.endsWith('.svelte')) {
			out.push(full);
		}
	}
	return out;
}

const errors: string[] = [];

// 1. Piso de supressões e testes pulados + limite de linhas em src/lib/glass
for (const file of collectFiles(GLASS_DIR)) {
	const raw = readFileSync(file, 'utf-8');
	const lines = raw.split(/\r?\n/).length;
	if (lines > MAX_GLASS_MODULE_LINES) {
		errors.push(`${file}: ${lines} linhas excedem o teto de ${MAX_GLASS_MODULE_LINES}`);
	}
	if (/@ts-ignore|@ts-expect-error|eslint-disable/.test(raw)) {
		errors.push(`${file}: contém comentário de supressão proibido`);
	}
	if (/powerPreference:\s*['"]high-performance['"]/.test(raw)) {
		errors.push(`${file}: usa powerPreference 'high-performance' (deve ser 'low-power')`);
	}
}

for (const file of collectFiles(GLASS_TESTS_DIR)) {
	const raw = readFileSync(file, 'utf-8');
	if (/@ts-ignore|@ts-expect-error|eslint-disable/.test(raw)) {
		errors.push(`${file}: contém comentário de supressão proibido`);
	}
	if (/\b(?:test|it|describe)\.skip\s*\(/.test(raw)) {
		errors.push(`${file}: contém teste pulado (.skip)`);
	}
}

// 2. Fronteira de API pública sem vazamento de WebGL ou presets do sandbox
for (const apiFile of ['types.ts', 'context.ts']) {
	const full = join(GLASS_DIR, apiFile);
	if (!existsSync(full)) {
		errors.push(`Arquivo de contrato ausente: ${full}`);
		continue;
	}
	const raw = readFileSync(full, 'utf-8');
	if (/WebGLSurfaceOptions|crepusculo|laboratorio/.test(raw)) {
		errors.push(`${full}: vaza detalhe WebGL ou preset do sandbox no contrato público`);
	}
}

// 3. Teto de escala do FBO (<= 0.75)
const opticsPath = join(GLASS_DIR, 'optics.ts');
if (!existsSync(opticsPath)) {
	errors.push(`optics.ts ausente em ${opticsPath}`);
} else {
	const opticsRaw = readFileSync(opticsPath, 'utf-8');
	const defMatch = opticsRaw.match(/export const DEFAULT_FBO_SCALE\s*=\s*([0-9.]+)/);
	const maxMatch = opticsRaw.match(/export const MAX_FBO_SCALE\s*=\s*([0-9.]+)/);
	const defVal = defMatch ? Number(defMatch[1]) : Number.NaN;
	const maxVal = maxMatch ? Number(maxMatch[1]) : Number.NaN;
	if (!Number.isFinite(defVal) || defVal > 0.75) {
		errors.push(`DEFAULT_FBO_SCALE inválido ou > 0.75 (${defVal})`);
	}
	if (!Number.isFinite(maxVal) || maxVal > 0.75) {
		errors.push(`MAX_FBO_SCALE inválido ou > 0.75 (${maxVal})`);
	}
}

if (errors.length > 0) {
	console.error('FALHA nas restrições técnicas (CONSTRAINTS.md):');
	for (const err of errors) {
		console.error(`- ${err}`);
	}
	process.exit(1);
}

console.log('Conformidade de Constraints (CONSTRAINTS.md): OK (0 violações).');
