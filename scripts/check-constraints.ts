import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const ROOT = process.cwd();
const SRC_DIR = resolve(ROOT, 'src');
const COMPONENTS_DIR = resolve(ROOT, 'src/lib/components');
const ROUTES_DIR = resolve(ROOT, 'src/routes');
const TESTS_DIR = resolve(ROOT, 'tests');
const SANDBOX_DIR = resolve(ROOT, 'tests/sandbox');
const BUILD_IMMUTABLE_DIR = resolve(ROOT, 'build/_app/immutable');

const MAX_COMPONENT_LINES = 300;
const MAX_ROUTE_LINES = 350;
const MAX_FIXED_WIDTH_PX = 360;
const MAX_BUNDLE_GZIP_BYTES = 95 * 1024;

const SUPPRESSION_RE = new RegExp('@ts-' + 'ignore|@ts-' + 'expect-error|eslint-' + 'disable');
const SKIP_TEST_RE = /\b(?:test|it|describe)\.skip\s*\(/;
const STUB_RE = /throw new Error\(\s*['"]Not implemented['"]\s*\)/;
const EMPTY_CATCH_RE = /catch\s*(?:\([^)]*\))?\s*\{\s*\}/;
const LEGACY_TOKEN_RE =
	/\$lib\/glass|\$lib\/stores\/theme|btn-soft-elevated|data-theme|Bagel Fat One|Capriola|SN Pro|Mona Sans/;
const TAILWIND_DARK_RE = /(?:^|[\s"'`])dark:/;
const FIXED_WIDTH_RE = /(?:w|min-w)-\[(\d+)px\]/g;
const BUTTON_OPEN_RE = /<button\b([^>]*)>/g;
const SMALL_SIZE_RE = /\b(?:h|w)-[1-7]\b/;
const VALID_TOUCH_RE = /\b(?:min-h-1[1-9]|min-h-\[44px\]|touch-target)\b/;

function collectFiles(dir: string, exts: string[], out: string[] = []): string[] {
	if (!existsSync(dir)) return out;
	for (const entry of readdirSync(dir)) {
		const full = join(dir, entry);
		const st = statSync(full);
		if (st.isDirectory()) {
			collectFiles(full, exts, out);
		} else if (exts.some((ext) => full.endsWith(ext))) {
			out.push(full);
		}
	}
	return out;
}

function rel(file: string): string {
	return relative(ROOT, file).replace(/\\/g, '/');
}

const errors: string[] = [];

// 1. Piso (Floor) em src/ e tests/
for (const file of [
	...collectFiles(SRC_DIR, ['.ts', '.svelte', '.html']),
	...collectFiles(TESTS_DIR, ['.ts', '.svelte', '.html'])
]) {
	const raw = readFileSync(file, 'utf-8');
	const pathRel = rel(file);
	if (SUPPRESSION_RE.test(raw)) {
		errors.push(`${pathRel}: contém comentário de supressão proibido`);
	}
	if (STUB_RE.test(raw)) {
		errors.push(`${pathRel}: contém stub não implementado`);
	}
	if (EMPTY_CATCH_RE.test(raw)) {
		errors.push(`${pathRel}: contém bloco catch vazio sem justificativa`);
	}
}

for (const file of collectFiles(TESTS_DIR, ['.ts'])) {
	const raw = readFileSync(file, 'utf-8');
	if (SKIP_TEST_RE.test(raw)) {
		errors.push(`${rel(file)}: contém teste pulado (.skip)`);
	}
}

// 2. Banimento de legado visual (Liquid Glass, tema Light/Dark, Soft UI e fontes antigas)
if (existsSync(resolve(SRC_DIR, 'lib/glass'))) {
	errors.push('src/lib/glass não deve existir após o redesenho');
}

for (const file of [
	...collectFiles(SRC_DIR, ['.ts', '.svelte', '.css', '.html']),
	...collectFiles(SANDBOX_DIR, ['.ts', '.svelte', '.css', '.html'])
]) {
	const raw = readFileSync(file, 'utf-8');
	const pathRel = rel(file);
	const legacyMatch = raw.match(LEGACY_TOKEN_RE);
	if (legacyMatch) {
		errors.push(`${pathRel}: contém referência visual legada proibida ("${legacyMatch[0]}")`);
	}
}

for (const file of collectFiles(SRC_DIR, ['.svelte', '.css'])) {
	const raw = readFileSync(file, 'utf-8');
	if (TAILWIND_DARK_RE.test(raw)) {
		errors.push(`${rel(file)}: usa prefixo Tailwind "dark:" proibido na paleta única`);
	}
}

// 3. Teto de linhas em componentes e rotas Svelte
for (const file of collectFiles(COMPONENTS_DIR, ['.svelte'])) {
	const lines = readFileSync(file, 'utf-8').split(/\r?\n/).length;
	if (lines > MAX_COMPONENT_LINES) {
		errors.push(`${rel(file)}: ${lines} linhas excedem o teto de ${MAX_COMPONENT_LINES}`);
	}
}

for (const file of collectFiles(ROUTES_DIR, ['.svelte'])) {
	const lines = readFileSync(file, 'utf-8').split(/\r?\n/).length;
	if (lines > MAX_ROUTE_LINES) {
		errors.push(`${rel(file)}: ${lines} linhas excedem o teto de ${MAX_ROUTE_LINES}`);
	}
}

// 4. Mobile-first e acessibilidade estática em src/
const layoutCssPath = resolve(ROUTES_DIR, 'layout.css');
if (!existsSync(layoutCssPath)) {
	errors.push('src/routes/layout.css ausente');
} else {
	const cssRaw = readFileSync(layoutCssPath, 'utf-8');
	if (!cssRaw.includes('@media (prefers-reduced-motion: reduce)')) {
		errors.push('src/routes/layout.css deve declarar @media (prefers-reduced-motion: reduce)');
	}
	if (!cssRaw.includes('overflow-x: clip')) {
		errors.push(
			'src/routes/layout.css deve declarar overflow-x: clip para evitar scroll horizontal'
		);
	}
}

for (const file of collectFiles(SRC_DIR, ['.svelte'])) {
	const raw = readFileSync(file, 'utf-8');
	const pathRel = rel(file);

	for (const match of raw.matchAll(FIXED_WIDTH_RE)) {
		const px = Number(match[1]);
		if (Number.isFinite(px) && px >= MAX_FIXED_WIDTH_PX) {
			errors.push(
				`${pathRel}: largura fixa ${match[0]} quebra viewport mobile (< ${MAX_FIXED_WIDTH_PX}px)`
			);
		}
	}

	for (const match of raw.matchAll(BUTTON_OPEN_RE)) {
		const attrs = match[1] ?? '';
		if (!/\btype\s*=/.test(attrs)) {
			errors.push(`${pathRel}: <button> sem atributo type explícito`);
		}
		if (SMALL_SIZE_RE.test(attrs) && !VALID_TOUCH_RE.test(attrs)) {
			errors.push(`${pathRel}: <button> com altura/largura < 32px sem min-h-11 ou touch-target`);
		}
	}
}

// 5. Orçamento do bundle de produção em gzip (quando build/_app/immutable existir)
let bundleGzipBytes = 0;
let bundleRawBytes = 0;
if (existsSync(BUILD_IMMUTABLE_DIR)) {
	for (const file of collectFiles(BUILD_IMMUTABLE_DIR, ['.js', '.css'])) {
		const raw = readFileSync(file);
		bundleRawBytes += raw.byteLength;
		bundleGzipBytes += Bun.gzipSync(raw).byteLength;
	}
	if (bundleGzipBytes > MAX_BUNDLE_GZIP_BYTES) {
		errors.push(
			`build/_app/immutable: ${(bundleGzipBytes / 1024).toFixed(1)} KB gzip excede o orçamento de ${(MAX_BUNDLE_GZIP_BYTES / 1024).toFixed(1)} KB gzip`
		);
	}
}

if (errors.length > 0) {
	console.error('FALHA nas restrições técnicas (CONSTRAINTS.md):');
	for (const err of errors) {
		console.error(`- ${err}`);
	}
	process.exit(1);
}

const bundleInfo =
	bundleGzipBytes > 0
		? ` | Bundle: ${(bundleGzipBytes / 1024).toFixed(1)} KB gzip (${(bundleRawBytes / 1024).toFixed(1)} KB raw)`
		: ' | Bundle: sem build local';
console.log(`Conformidade de Constraints (CONSTRAINTS.md): OK (0 violações${bundleInfo}).`);
