import type {
	BubbleBackdropConfig,
	EtherealFluidConfig,
	EtherealFluidMode,
	GlassOpticsConfig,
	GlassSurfacePreset,
	GlassTheme,
	GlassThemePalette,
	LensDisplacementSample,
	NormalizedSurfaceRect,
	PresetOpticsMultiplier
} from './types';

export const GLASS_IOR = 1.5;
export const GLASS_MAX_BEND = Math.cos(Math.asin(1 / GLASS_IOR));
export const MAX_BUBBLE_COUNT = 48;
export const SNELL_LUT_SIZE = 128;

export const DEFAULT_FBO_SCALE = 0.65;
export const MIN_FBO_SCALE = 0.5;
export const MAX_FBO_SCALE = 0.75;

export const DEFAULT_BUBBLE_CONFIG: Required<BubbleBackdropConfig> = {
	count: 24,
	speed: 1.0,
	paused: false
};

export const DEFAULT_FLUID_CONFIG: Required<EtherealFluidConfig> = {
	mode: 'vapor',
	density: 1.0,
	speed: 1.0,
	glow: 1.0,
	paused: false
};

export const DEFAULT_OPTICS_CONFIG: GlassOpticsConfig = {
	radius: 20,
	bevel: 18,
	scale: 88,
	chroma: 0.28,
	blur: 2.5,
	saturate: 1.45,
	brightness: 0.96
};

const PRESET_MULTIPLIERS: Record<GlassSurfacePreset, PresetOpticsMultiplier> = {
	hud: {
		bevelFactor: 1.0,
		scaleFactor: 1.0,
		chromaFactor: 1.0,
		blurFactor: 1.0,
		tintBoost: 1.0
	},
	panel: {
		bevelFactor: 1.05,
		scaleFactor: 1.08,
		chromaFactor: 1.05,
		blurFactor: 1.05,
		tintBoost: 1.0
	},
	dock: {
		bevelFactor: 0.78,
		scaleFactor: 0.72,
		chromaFactor: 0.78,
		blurFactor: 0.8,
		tintBoost: 0.9
	},
	pill: {
		bevelFactor: 0.65,
		scaleFactor: 0.85,
		chromaFactor: 0.9,
		blurFactor: 0.7,
		tintBoost: 0.85
	}
};

function clampFinite(
	value: number | undefined,
	fallback: number,
	min: number,
	max: number
): number {
	if (typeof value !== 'number' || !Number.isFinite(value)) {
		return fallback;
	}
	return Math.min(max, Math.max(min, value));
}

export function clampOpticsConfig(input: Partial<GlassOpticsConfig>): GlassOpticsConfig {
	return {
		radius: clampFinite(input.radius, DEFAULT_OPTICS_CONFIG.radius, 0, 64),
		bevel: clampFinite(input.bevel, DEFAULT_OPTICS_CONFIG.bevel, 4, 48),
		scale: clampFinite(input.scale, DEFAULT_OPTICS_CONFIG.scale, 0, 140),
		chroma: clampFinite(input.chroma, DEFAULT_OPTICS_CONFIG.chroma, 0, 0.5),
		blur: clampFinite(input.blur, DEFAULT_OPTICS_CONFIG.blur, 0, 24),
		saturate: clampFinite(input.saturate, DEFAULT_OPTICS_CONFIG.saturate, 0.8, 2.2),
		brightness: clampFinite(input.brightness, DEFAULT_OPTICS_CONFIG.brightness, 0.6, 1.3)
	};
}

export function clampBubbleConfig(
	input?: Partial<BubbleBackdropConfig>
): Required<BubbleBackdropConfig> {
	const rawCount = input?.count;
	const count =
		typeof rawCount === 'number' && Number.isFinite(rawCount)
			? Math.round(Math.min(MAX_BUBBLE_COUNT, Math.max(0, rawCount)))
			: DEFAULT_BUBBLE_CONFIG.count;
	const rawSpeed = input?.speed;
	const speed =
		typeof rawSpeed === 'number' && Number.isFinite(rawSpeed)
			? Math.min(3, Math.max(0, rawSpeed))
			: DEFAULT_BUBBLE_CONFIG.speed;
	return {
		count,
		speed,
		paused: Boolean(input?.paused ?? DEFAULT_BUBBLE_CONFIG.paused)
	};
}

const VALID_FLUID_MODES: ReadonlyArray<EtherealFluidMode> = ['vapor', 'aurora', 'corrente'];

export function clampFluidConfig(
	input?: Partial<EtherealFluidConfig>
): Required<EtherealFluidConfig> {
	const rawMode = input?.mode;
	const mode: EtherealFluidMode =
		rawMode && VALID_FLUID_MODES.includes(rawMode) ? rawMode : DEFAULT_FLUID_CONFIG.mode;
	return {
		mode,
		density: clampFinite(input?.density, DEFAULT_FLUID_CONFIG.density, 0.2, 1.8),
		speed: clampFinite(input?.speed, DEFAULT_FLUID_CONFIG.speed, 0, 3),
		glow: clampFinite(input?.glow, DEFAULT_FLUID_CONFIG.glow, 0.3, 1.8),
		paused: Boolean(input?.paused ?? DEFAULT_FLUID_CONFIG.paused)
	};
}

export function clampFboScale(scale?: number): number {
	return clampFinite(scale, DEFAULT_FBO_SCALE, MIN_FBO_SCALE, MAX_FBO_SCALE);
}

export function getPresetOpticsMultiplier(preset: GlassSurfacePreset): PresetOpticsMultiplier {
	return PRESET_MULTIPLIERS[preset];
}

/**
 * Calcula o fator de desvio refrativo (Lei de Snell, IOR = 1.5) ao longo do chanfro convexo.
 * u = 0 na borda externa (desvio = 1), u = 1 no início do platô interno (desvio = 0).
 */
export function computeSnellBend(u: number): number {
	if (!Number.isFinite(u) || u <= 0) return 1;
	if (u >= 1) return 0;

	const oneMinusU = 1 - u;
	const innerTerm = Math.max(1e-6, 1 - Math.pow(oneMinusU, 4));
	const slope = Math.pow(oneMinusU, 3) / Math.pow(innerTerm, 0.75);
	const thetaI = Math.atan(slope);
	const refracted = Math.asin(Math.min(1, Math.sin(thetaI) / GLASS_IOR));
	return Math.sin(thetaI - refracted) / GLASS_MAX_BEND;
}

/**
 * Gera tabela 1D (0..255) com o perfil da Lei de Snell para substituir pow/atan/asin no fragment shader.
 */
export function generateSnellLut(size = SNELL_LUT_SIZE): Uint8Array {
	const safeSize = Math.max(2, Math.round(size));
	const lut = new Uint8Array(safeSize);
	const denom = safeSize - 1;
	for (let i = 0; i < safeSize; i++) {
		const u = i / denom;
		lut[i] = Math.round(Math.min(1, Math.max(0, computeSnellBend(u))) * 255);
	}
	return lut;
}

/**
 * Calcula o vetor de deslocamento unitário ponderado na coordenada (px, py) para um retângulo arredondado.
 */
export function computeLensDisplacement(
	px: number,
	py: number,
	width: number,
	height: number,
	radius: number,
	bevel: number
): LensDisplacementSample {
	if (width <= 0 || height <= 0 || bevel <= 0) {
		return { dx: 0, dy: 0, edgeWeight: 0 };
	}

	const r = Math.min(Math.max(0, radius), Math.min(width, height) / 2);
	const hsx = width * 0.5;
	const hsy = height * 0.5;
	const cx = px - hsx;
	const cy = py - hsy;

	const qx = Math.abs(cx) - (hsx - r);
	const qy = Math.abs(cy) - (hsy - r);
	const ox = Math.max(qx, 0);
	const oy = Math.max(qy, 0);
	const oLen = Math.hypot(ox, oy);
	const sdf = oLen + Math.min(Math.max(qx, qy), 0) - r;

	if (sdf > 0 || -sdf >= bevel) {
		return { dx: 0, dy: 0, edgeWeight: 0 };
	}

	let nx = 0;
	let ny = 0;
	const signX = cx >= 0 ? 1 : -1;
	const signY = cy >= 0 ? 1 : -1;

	if (qx > 0 && qy > 0) {
		const denom = Math.max(oLen, 1e-4);
		nx = (ox / denom) * signX;
		ny = (oy / denom) * signY;
	} else if (qx > qy) {
		nx = signX;
	} else {
		ny = signY;
	}

	const u = -sdf / bevel;
	const bend = computeSnellBend(u);
	return {
		dx: nx * bend,
		dy: ny * bend,
		edgeWeight: Math.max(0, Math.min(1, 1 - u))
	};
}

export function getThemeGlassPalette(theme: GlassTheme): GlassThemePalette {
	if (theme === 'dark') {
		return {
			tintTop: [0.18, 0.13, 0.08, 0.16],
			tintBottom: [0.06, 0.04, 0.02, 0.28],
			rimColor: [1.0, 0.92, 0.82, 0.24],
			saturateMultiplier: 1.12,
			brightnessOffset: -0.08
		};
	}
	return {
		tintTop: [1.0, 0.99, 0.96, 0.28],
		tintBottom: [0.96, 0.93, 0.88, 0.2],
		rimColor: [1.0, 0.98, 0.94, 0.42],
		saturateMultiplier: 0.98,
		brightnessOffset: 0.05
	};
}

export function computeSurfaceNormalizedRect(
	surfaceRect: { left: number; top: number; width: number; height: number },
	stageRect: { left: number; top: number; width: number; height: number }
): NormalizedSurfaceRect {
	const safeStageW = Math.max(1, stageRect.width);
	const safeStageH = Math.max(1, stageRect.height);
	const width = Math.max(1, surfaceRect.width);
	const height = Math.max(1, surfaceRect.height);
	return {
		normX: (surfaceRect.left - stageRect.left) / safeStageW,
		normY: (surfaceRect.top - stageRect.top) / safeStageH,
		normW: width / safeStageW,
		normH: height / safeStageH,
		width,
		height
	};
}

/**
 * Aplica deslocamento de tradução (dx, dy) sobre o rect base em cache sem disparar reflow DOM.
 */
export function applySurfaceOffset(
	baseRect: NormalizedSurfaceRect,
	dx: number,
	dy: number,
	stageWidth: number,
	stageHeight: number
): NormalizedSurfaceRect {
	const safeW = Math.max(1, stageWidth);
	const safeH = Math.max(1, stageHeight);
	return {
		normX: baseRect.normX + dx / safeW,
		normY: baseRect.normY + dy / safeH,
		normW: baseRect.normW,
		normH: baseRect.normH,
		width: baseRect.width,
		height: baseRect.height
	};
}

/**
 * Estima a VRAM dos buffers gerenciados pelo motor (textura de cena ativa + FBOs Kawase quando ativos).
 */
export function estimateRendererVramMb(params: {
	stageCssW: number;
	stageCssH: number;
	dpr: number;
	activeKind: 'gpu' | 'canvas2d' | 'none';
	fboScale: number;
	hasKawase: boolean;
}): number {
	const w = Math.max(1, params.stageCssW);
	const h = Math.max(1, params.stageCssH);
	const dpr = Math.min(2, Math.max(1, params.dpr));
	const kawaseFactor = params.hasKawase ? 1 + 21 / 64 : 1;
	let bytes = 0;

	if (params.activeKind === 'gpu') {
		const fboScale = clampFboScale(params.fboScale);
		const texW = Math.max(2, Math.round(w * dpr * fboScale));
		const texH = Math.max(2, Math.round(h * dpr * fboScale));
		bytes = texW * texH * 4 * kawaseFactor;
	} else if (params.activeKind === 'canvas2d') {
		const staticDpr = Math.min(dpr, 1.5);
		const texW = Math.max(2, Math.round(w * staticDpr));
		const texH = Math.max(2, Math.round(h * staticDpr));
		bytes = texW * texH * 4 * kawaseFactor;
	}

	return Number((bytes / (1024 * 1024)).toFixed(2));
}
