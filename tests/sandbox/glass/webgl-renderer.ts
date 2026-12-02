import { paintBackdropCanvas } from './backdrop-painter';
import {
	applySurfaceOffset,
	clampBubbleConfig,
	clampOpticsConfig,
	computeSurfaceNormalizedRect,
	DEFAULT_BUBBLE_CONFIG,
	getPresetOpticsMultiplier,
	getThemeGlassPalette,
	type BubbleBackdropConfig,
	type GlassSurfacePreset,
	type LiquidGlassBackdropMode,
	type LiquidGlassOpticsConfig,
	type NormalizedSurfaceRect
} from './optics';
import {
	BACKDROP_FRAGMENT_SHADER,
	BACKDROP_VERTEX_SHADER,
	BUBBLES_FRAGMENT_SHADER,
	FBO_QUAD_VERTEX_SHADER,
	GLASS_FRAGMENT_SHADER,
	GLASS_VERTEX_SHADER
} from './shaders';

export interface WebGLSurfaceOptions {
	radiusPx: number;
	preset: GlassSurfacePreset;
	offsetX?: number;
	offsetY?: number;
}

export interface WebGLRendererStats {
	ready: boolean;
	contextCount: number;
	surfaceCount: number;
	drawCalls: number;
	textureUploads: number;
	layoutMeasures: number;
	lastFrameMs: number;
	dpr: number;
	visible: boolean;
}

export interface WebGLRenderConfig {
	theme: 'light' | 'dark';
	backdropMode: LiquidGlassBackdropMode;
	optics: LiquidGlassOpticsConfig;
	enabled: boolean;
	bubbles?: Partial<BubbleBackdropConfig>;
	customImage?: HTMLImageElement | null;
}

interface RegisteredSurface {
	el: HTMLElement;
	radiusPx: number;
	preset: GlassSurfacePreset;
	offsetX: number;
	offsetY: number;
	baseRect: NormalizedSurfaceRect | null;
	rect: NormalizedSurfaceRect | null;
}

interface CompiledProgram {
	program: WebGLProgram;
	aPosLoc: number;
	uniforms: Record<string, WebGLUniformLocation | null>;
}

function compileShader(
	gl: WebGLRenderingContext,
	type: number,
	source: string
): WebGLShader | null {
	const shader = gl.createShader(type);
	if (!shader) return null;
	gl.shaderSource(shader, source);
	gl.compileShader(shader);
	if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
		gl.deleteShader(shader);
		return null;
	}
	return shader;
}

function linkProgram(
	gl: WebGLRenderingContext,
	vertSource: string,
	fragSource: string,
	uniformNames: string[]
): CompiledProgram | null {
	const vert = compileShader(gl, gl.VERTEX_SHADER, vertSource);
	const frag = compileShader(gl, gl.FRAGMENT_SHADER, fragSource);
	if (!vert || !frag) {
		if (vert) gl.deleteShader(vert);
		if (frag) gl.deleteShader(frag);
		return null;
	}

	const program = gl.createProgram();
	if (!program) {
		gl.deleteShader(vert);
		gl.deleteShader(frag);
		return null;
	}

	gl.attachShader(program, vert);
	gl.attachShader(program, frag);
	gl.linkProgram(program);
	gl.deleteShader(vert);
	gl.deleteShader(frag);

	if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
		gl.deleteProgram(program);
		return null;
	}

	const aPosLoc = gl.getAttribLocation(program, 'aPos');
	const uniforms: Record<string, WebGLUniformLocation | null> = {};
	for (const name of uniformNames) {
		uniforms[name] = gl.getUniformLocation(program, name);
	}

	return { program, aPosLoc, uniforms };
}

export class LiquidGlassWebGLRenderer {
	private canvas: HTMLCanvasElement;
	private stage: HTMLElement;
	private onStatsChange?: (stats: WebGLRendererStats) => void;

	private gl: WebGLRenderingContext | null = null;
	private backdropProg: CompiledProgram | null = null;
	private bubblesProg: CompiledProgram | null = null;
	private glassProg: CompiledProgram | null = null;
	private quadBuffer: WebGLBuffer | null = null;
	private texture: WebGLTexture | null = null;
	private fbo: WebGLFramebuffer | null = null;
	private sceneTex: WebGLTexture | null = null;
	private sceneTexW = 0;
	private sceneTexH = 0;
	private offscreen: HTMLCanvasElement | null = null;
	private offscreenCtx: CanvasRenderingContext2D | null = null;

	private surfaces = new Map<HTMLElement, RegisteredSurface>();
	private resizeObserver: ResizeObserver | null = null;
	private intersectionObserver: IntersectionObserver | null = null;
	private motionQuery: MediaQueryList | null = null;
	private prefersReducedMotion = false;
	private rafId: number | null = null;
	private disposed = false;
	private visible = true;

	private stageCssW = 1;
	private stageCssH = 1;
	private dpr = 1;
	private drawCalls = 0;
	private textureUploads = 0;
	private layoutMeasures = 0;
	private lastFrameMs = 0;

	private bubbleTime = 0;
	private lastFrameTimestamp = 0;
	private lastStatsEmitTimestamp = 0;

	private config: {
		theme: 'light' | 'dark';
		backdropMode: LiquidGlassBackdropMode;
		optics: LiquidGlassOpticsConfig;
		enabled: boolean;
		bubbles: Required<BubbleBackdropConfig>;
		customImage?: HTMLImageElement | null;
	} = {
		theme: 'light',
		backdropMode: 'crepusculo',
		optics: clampOpticsConfig({}),
		enabled: true,
		bubbles: { ...DEFAULT_BUBBLE_CONFIG },
		customImage: null
	};
	private textureDirty = true;
	private layoutDirty = true;
	private lastTexKey = '';

	private onContextLost = (e: Event) => {
		e.preventDefault();
		if (this.rafId !== null) {
			cancelAnimationFrame(this.rafId);
			this.rafId = null;
		}
		this.backdropProg = null;
		this.bubblesProg = null;
		this.glassProg = null;
		this.quadBuffer = null;
		this.texture = null;
		this.fbo = null;
		this.sceneTex = null;
		this.sceneTexW = 0;
		this.sceneTexH = 0;
		this.emitStats();
	};

	private onContextRestored = () => {
		if (this.disposed) return;
		this.initGL();
		this.textureDirty = true;
		this.layoutDirty = true;
		this.scheduleDraw();
	};

	private onVisibilityChange = () => {
		if (typeof document === 'undefined') return;
		if (!document.hidden && this.visible) {
			this.lastFrameTimestamp = 0;
			this.scheduleDraw();
		} else {
			this.emitStats();
		}
	};

	private onMotionChange = (e: MediaQueryListEvent) => {
		this.prefersReducedMotion = e.matches;
		this.lastFrameTimestamp = 0;
		this.scheduleDraw();
	};

	constructor(
		canvas: HTMLCanvasElement,
		stageElement: HTMLElement,
		onStatsChange?: (stats: WebGLRendererStats) => void
	) {
		this.canvas = canvas;
		this.stage = stageElement;
		this.onStatsChange = onStatsChange;

		this.canvas.addEventListener('webglcontextlost', this.onContextLost, false);
		this.canvas.addEventListener('webglcontextrestored', this.onContextRestored, false);

		if (typeof document !== 'undefined') {
			document.addEventListener('visibilitychange', this.onVisibilityChange, false);
		}
		if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
			this.motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
			this.prefersReducedMotion = this.motionQuery.matches;
			this.motionQuery.addEventListener('change', this.onMotionChange);
		}

		this.initGL();

		if (typeof ResizeObserver !== 'undefined') {
			this.resizeObserver = new ResizeObserver(() => {
				this.layoutDirty = true;
				this.scheduleDraw();
			});
			this.resizeObserver.observe(this.stage);
		}

		if (typeof IntersectionObserver !== 'undefined') {
			this.intersectionObserver = new IntersectionObserver(
				(entries) => {
					const entry = entries[0];
					if (!entry) return;
					this.visible = entry.isIntersecting;
					if (this.visible) {
						this.lastFrameTimestamp = 0;
						this.scheduleDraw();
					} else {
						this.emitStats();
					}
				},
				{ threshold: 0.01 }
			);
			this.intersectionObserver.observe(this.stage);
		}
	}

	private initGL(): void {
		const gl =
			(this.canvas.getContext('webgl', {
				alpha: false,
				antialias: false,
				depth: false,
				stencil: false,
				preserveDrawingBuffer: false,
				powerPreference: 'high-performance'
			}) as WebGLRenderingContext | null) ||
			(this.canvas.getContext('experimental-webgl') as WebGLRenderingContext | null);

		if (!gl) {
			this.gl = null;
			return;
		}

		const backdropProg = linkProgram(gl, BACKDROP_VERTEX_SHADER, BACKDROP_FRAGMENT_SHADER, [
			'uTex'
		]);
		const bubblesProg = linkProgram(gl, FBO_QUAD_VERTEX_SHADER, BUBBLES_FRAGMENT_SHADER, [
			'uStageSize',
			'uTime',
			'uBubbleCount',
			'uBubbleSpeed',
			'uIsDark'
		]);
		const glassProg = linkProgram(gl, GLASS_VERTEX_SHADER, GLASS_FRAGMENT_SHADER, [
			'uTex',
			'uRect',
			'uSize',
			'uInvStageSize',
			'uRadius',
			'uBevel',
			'uScale',
			'uChroma',
			'uSaturate',
			'uBrightness',
			'uBlur',
			'uTintTop',
			'uTintBottom',
			'uRimColor'
		]);

		if (!backdropProg || !glassProg) {
			if (backdropProg) gl.deleteProgram(backdropProg.program);
			if (bubblesProg) gl.deleteProgram(bubblesProg.program);
			if (glassProg) gl.deleteProgram(glassProg.program);
			this.gl = null;
			return;
		}

		const quadBuffer = gl.createBuffer();
		const texture = gl.createTexture();
		if (!quadBuffer || !texture) {
			gl.deleteProgram(backdropProg.program);
			if (bubblesProg) gl.deleteProgram(bubblesProg.program);
			gl.deleteProgram(glassProg.program);
			if (quadBuffer) gl.deleteBuffer(quadBuffer);
			if (texture) gl.deleteTexture(texture);
			this.gl = null;
			return;
		}

		gl.bindBuffer(gl.ARRAY_BUFFER, quadBuffer);
		gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);

		gl.bindTexture(gl.TEXTURE_2D, texture);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

		this.gl = gl;
		this.backdropProg = backdropProg;
		this.bubblesProg = bubblesProg;
		this.glassProg = glassProg;
		this.quadBuffer = quadBuffer;
		this.texture = texture;

		if (!this.offscreen && typeof document !== 'undefined') {
			this.offscreen = document.createElement('canvas');
			this.offscreenCtx = this.offscreen.getContext('2d');
		}
	}

	private ensureSceneFramebuffer(width: number, height: number): boolean {
		const gl = this.gl;
		if (!gl) return false;

		if (!this.fbo) {
			this.fbo = gl.createFramebuffer();
		}
		if (!this.sceneTex) {
			this.sceneTex = gl.createTexture();
			if (this.sceneTex) {
				gl.bindTexture(gl.TEXTURE_2D, this.sceneTex);
				gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
				gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
				gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
				gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
			}
		}
		if (!this.fbo || !this.sceneTex) return false;

		if (this.sceneTexW !== width || this.sceneTexH !== height) {
			gl.bindTexture(gl.TEXTURE_2D, this.sceneTex);
			gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
			gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
			gl.framebufferTexture2D(
				gl.FRAMEBUFFER,
				gl.COLOR_ATTACHMENT0,
				gl.TEXTURE_2D,
				this.sceneTex,
				0
			);
			const complete = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
			gl.bindFramebuffer(gl.FRAMEBUFFER, null);
			if (!complete) {
				return false;
			}
			this.sceneTexW = width;
			this.sceneTexH = height;
		}
		return true;
	}

	registerSurface(el: HTMLElement, options: WebGLSurfaceOptions): () => void {
		this.surfaces.set(el, {
			el,
			radiusPx: options.radiusPx,
			preset: options.preset,
			offsetX: options.offsetX ?? 0,
			offsetY: options.offsetY ?? 0,
			baseRect: null,
			rect: null
		});
		this.resizeObserver?.observe(el);
		this.layoutDirty = true;
		this.scheduleDraw();

		return () => {
			this.resizeObserver?.unobserve(el);
			this.surfaces.delete(el);
			this.scheduleDraw();
		};
	}

	updateSurface(el: HTMLElement, options: Partial<WebGLSurfaceOptions>): void {
		const entry = this.surfaces.get(el);
		if (!entry) return;
		let changed = false;
		if (options.radiusPx !== undefined && options.radiusPx !== entry.radiusPx) {
			entry.radiusPx = options.radiusPx;
			changed = true;
		}
		if (options.preset !== undefined && options.preset !== entry.preset) {
			entry.preset = options.preset;
			changed = true;
		}
		if (options.offsetX !== undefined || options.offsetY !== undefined) {
			const nextX = options.offsetX ?? entry.offsetX;
			const nextY = options.offsetY ?? entry.offsetY;
			if (nextX !== entry.offsetX || nextY !== entry.offsetY) {
				entry.offsetX = nextX;
				entry.offsetY = nextY;
				if (entry.baseRect) {
					entry.rect = applySurfaceOffset(
						entry.baseRect,
						nextX,
						nextY,
						this.stageCssW,
						this.stageCssH
					);
				}
				changed = true;
			}
		}
		if (changed) {
			this.scheduleDraw();
		}
	}

	/**
	 * Atualiza deslocamento de tradução diretamente sobre o rect base em cache (0 reflows).
	 */
	setSurfaceOffset(el: HTMLElement, offsetX: number, offsetY: number): void {
		const entry = this.surfaces.get(el);
		if (!entry) return;
		if (entry.offsetX === offsetX && entry.offsetY === offsetY) return;
		entry.offsetX = offsetX;
		entry.offsetY = offsetY;
		if (entry.baseRect) {
			entry.rect = applySurfaceOffset(
				entry.baseRect,
				offsetX,
				offsetY,
				this.stageCssW,
				this.stageCssH
			);
		} else {
			this.layoutDirty = true;
		}
		this.scheduleDraw();
	}

	updateConfig(next: WebGLRenderConfig): void {
		const texChanged =
			next.theme !== this.config.theme ||
			next.backdropMode !== this.config.backdropMode ||
			next.customImage !== this.config.customImage;
		const nextBubbles = clampBubbleConfig(next.bubbles);
		const wasStaticOrPaused =
			this.config.backdropMode !== 'bolhas' ||
			this.config.bubbles.paused ||
			this.config.bubbles.speed <= 0;

		this.config = {
			theme: next.theme,
			backdropMode: next.backdropMode,
			optics: clampOpticsConfig(next.optics),
			enabled: next.enabled,
			bubbles: nextBubbles,
			customImage: next.customImage
		};
		if (texChanged) {
			this.textureDirty = true;
		}
		if (wasStaticOrPaused) {
			this.lastFrameTimestamp = 0;
		}
		this.scheduleDraw();
	}

	syncLayout(): void {
		this.layoutDirty = true;
		this.scheduleDraw();
	}

	private isBubbleAnimationActive(): boolean {
		return (
			this.config.backdropMode === 'bolhas' &&
			!this.config.bubbles.paused &&
			this.config.bubbles.speed > 0 &&
			this.config.bubbles.count > 0 &&
			!this.prefersReducedMotion
		);
	}

	private scheduleDraw(): void {
		if (this.disposed || !this.gl || this.rafId !== null) return;
		if (!this.visible) return;
		if (typeof document !== 'undefined' && document.hidden) return;

		this.rafId = requestAnimationFrame((nowMs) => {
			this.rafId = null;
			this.render(nowMs);
		});
	}

	private measureStageAndSurfaces(): void {
		const stageRect = this.stage.getBoundingClientRect();
		const cssW = Math.max(1, Math.round(stageRect.width));
		const cssH = Math.max(1, Math.round(stageRect.height));
		const dpr = Math.min(2, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1);

		this.stageCssW = cssW;
		this.stageCssH = cssH;
		this.dpr = dpr;

		const physW = Math.max(1, Math.round(cssW * dpr));
		const physH = Math.max(1, Math.round(cssH * dpr));
		if (this.canvas.width !== physW || this.canvas.height !== physH) {
			this.canvas.width = physW;
			this.canvas.height = physH;
			this.textureDirty = true;
		}

		for (const entry of this.surfaces.values()) {
			const r = entry.el.getBoundingClientRect();
			const baseRect = computeSurfaceNormalizedRect(
				{
					left: r.left - entry.offsetX,
					top: r.top - entry.offsetY,
					width: r.width,
					height: r.height
				},
				stageRect
			);
			entry.baseRect = baseRect;
			entry.rect = applySurfaceOffset(baseRect, entry.offsetX, entry.offsetY, cssW, cssH);
		}
		this.layoutMeasures += 1;
		this.layoutDirty = false;
	}

	private ensureBackdropTexture(): void {
		if (!this.gl || !this.texture || !this.offscreen || !this.offscreenCtx) return;

		const texW = Math.max(2, Math.round(this.stageCssW * this.dpr));
		const texH = Math.max(2, Math.round(this.stageCssH * this.dpr));
		const imgTag = this.config.customImage?.src ?? 'none';
		const texKey = `${texW}x${texH}-${this.config.backdropMode}-${this.config.theme}-${imgTag}`;
		if (!this.textureDirty && texKey === this.lastTexKey) {
			return;
		}

		this.offscreen.width = texW;
		this.offscreen.height = texH;
		this.offscreenCtx.save();
		this.offscreenCtx.scale(this.dpr, this.dpr);
		paintBackdropCanvas(
			this.offscreenCtx,
			this.stageCssW,
			this.stageCssH,
			this.config.backdropMode,
			this.config.theme,
			this.config.customImage
		);
		this.offscreenCtx.restore();

		const gl = this.gl;
		gl.activeTexture(gl.TEXTURE0);
		gl.bindTexture(gl.TEXTURE_2D, this.texture);
		gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.offscreen);

		this.textureUploads += 1;
		this.lastTexKey = texKey;
		this.textureDirty = false;
	}

	private render(nowMs: number): void {
		if (this.disposed || !this.visible) return;
		if (typeof document !== 'undefined' && document.hidden) return;

		const gl = this.gl;
		if (!gl || !this.backdropProg || !this.glassProg || !this.quadBuffer || !this.texture) {
			return;
		}

		const t0 = typeof performance !== 'undefined' ? performance.now() : 0;

		if (this.layoutDirty) {
			this.measureStageAndSurfaces();
		}

		let calls = 0;
		let activeTexture: WebGLTexture;
		const useGpuBubbles =
			this.config.backdropMode === 'bolhas' &&
			this.bubblesProg !== null &&
			this.ensureSceneFramebuffer(this.canvas.width, this.canvas.height);

		if (useGpuBubbles && this.bubblesProg && this.fbo && this.sceneTex) {
			const animating = this.isBubbleAnimationActive();
			if (animating && this.lastFrameTimestamp > 0) {
				const dt = Math.min(0.05, Math.max(0, (nowMs - this.lastFrameTimestamp) / 1000));
				this.bubbleTime += dt;
			}
			this.lastFrameTimestamp = nowMs;

			// Passagem 0: Renderiza bolhas na GPU direto no framebuffer reutilizável (0 uploads texImage2D)
			gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
			gl.viewport(0, 0, this.canvas.width, this.canvas.height);
			gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuffer);
			gl.disable(gl.BLEND);
			gl.useProgram(this.bubblesProg.program);
			gl.enableVertexAttribArray(this.bubblesProg.aPosLoc);
			gl.vertexAttribPointer(this.bubblesProg.aPosLoc, 2, gl.FLOAT, false, 0, 0);
			gl.uniform2f(this.bubblesProg.uniforms.uStageSize, this.stageCssW, this.stageCssH);
			gl.uniform1f(this.bubblesProg.uniforms.uTime, this.bubbleTime);
			gl.uniform1f(this.bubblesProg.uniforms.uBubbleCount, this.config.bubbles.count);
			gl.uniform1f(this.bubblesProg.uniforms.uBubbleSpeed, this.config.bubbles.speed);
			gl.uniform1f(this.bubblesProg.uniforms.uIsDark, this.config.theme === 'dark' ? 1 : 0);
			gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
			calls += 1;

			gl.bindFramebuffer(gl.FRAMEBUFFER, null);
			activeTexture = this.sceneTex;
		} else {
			this.lastFrameTimestamp = 0;
			this.ensureBackdropTexture();
			activeTexture = this.texture;
		}

		gl.viewport(0, 0, this.canvas.width, this.canvas.height);
		gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuffer);

		// Passagem 1: Plano de fundo no palco
		gl.disable(gl.BLEND);
		gl.useProgram(this.backdropProg.program);
		gl.enableVertexAttribArray(this.backdropProg.aPosLoc);
		gl.vertexAttribPointer(this.backdropProg.aPosLoc, 2, gl.FLOAT, false, 0, 0);
		gl.activeTexture(gl.TEXTURE0);
		gl.bindTexture(gl.TEXTURE_2D, activeTexture);
		gl.uniform1i(this.backdropProg.uniforms.uTex, 0);
		gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
		calls += 1;

		// Passagem 2: Superfícies de vidro refrativo com presets calibrados
		if (this.config.enabled && this.surfaces.size > 0) {
			const palette = getThemeGlassPalette(this.config.theme);
			const opt = this.config.optics;
			const effSat = Math.max(0.8, Math.min(2.2, opt.saturate * palette.saturateMultiplier));
			const effBright = Math.max(0.65, Math.min(1.25, opt.brightness + palette.brightnessOffset));

			gl.enable(gl.BLEND);
			gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
			gl.useProgram(this.glassProg.program);
			gl.enableVertexAttribArray(this.glassProg.aPosLoc);
			gl.vertexAttribPointer(this.glassProg.aPosLoc, 2, gl.FLOAT, false, 0, 0);
			gl.uniform1i(this.glassProg.uniforms.uTex, 0);
			gl.uniform2f(
				this.glassProg.uniforms.uInvStageSize,
				1 / Math.max(1, this.stageCssW),
				1 / Math.max(1, this.stageCssH)
			);
			gl.uniform1f(this.glassProg.uniforms.uSaturate, effSat);
			gl.uniform1f(this.glassProg.uniforms.uBrightness, effBright);
			gl.uniform4fv(this.glassProg.uniforms.uRimColor, palette.rimColor);

			for (const entry of this.surfaces.values()) {
				if (!entry.rect) continue;
				const mult = getPresetOpticsMultiplier(entry.preset);
				gl.uniform4f(
					this.glassProg.uniforms.uTintTop,
					palette.tintTop[0],
					palette.tintTop[1],
					palette.tintTop[2],
					palette.tintTop[3] * mult.tintBoost
				);
				gl.uniform4f(
					this.glassProg.uniforms.uTintBottom,
					palette.tintBottom[0],
					palette.tintBottom[1],
					palette.tintBottom[2],
					palette.tintBottom[3] * mult.tintBoost
				);
				gl.uniform1f(this.glassProg.uniforms.uBevel, opt.bevel * mult.bevelFactor);
				gl.uniform1f(this.glassProg.uniforms.uScale, opt.scale * mult.scaleFactor);
				gl.uniform1f(this.glassProg.uniforms.uChroma, opt.chroma * mult.chromaFactor);
				gl.uniform1f(this.glassProg.uniforms.uBlur, opt.blur * mult.blurFactor);
				gl.uniform4f(
					this.glassProg.uniforms.uRect,
					entry.rect.normX,
					entry.rect.normY,
					entry.rect.normW,
					entry.rect.normH
				);
				gl.uniform2f(this.glassProg.uniforms.uSize, entry.rect.width, entry.rect.height);
				gl.uniform1f(this.glassProg.uniforms.uRadius, entry.radiusPx);
				gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
				calls += 1;
			}
		}

		const t1 = typeof performance !== 'undefined' ? performance.now() : 0;
		this.drawCalls = calls;
		this.lastFrameMs = Number((t1 - t0).toFixed(2));

		if (useGpuBubbles && this.isBubbleAnimationActive()) {
			if (nowMs - this.lastStatsEmitTimestamp >= 250) {
				this.lastStatsEmitTimestamp = nowMs;
				this.emitStats();
			}
			this.scheduleDraw();
		} else {
			this.lastStatsEmitTimestamp = nowMs;
			this.emitStats();
		}
	}

	private emitStats(): void {
		this.onStatsChange?.(this.getStats());
	}

	getStats(): WebGLRendererStats {
		return {
			ready: this.gl !== null && !this.disposed,
			contextCount: this.gl ? 1 : 0,
			surfaceCount: this.surfaces.size,
			drawCalls: this.drawCalls,
			textureUploads: this.textureUploads,
			layoutMeasures: this.layoutMeasures,
			lastFrameMs: this.lastFrameMs,
			dpr: this.dpr,
			visible: this.visible
		};
	}

	dispose(): void {
		if (this.disposed) return;
		this.disposed = true;

		if (this.rafId !== null) {
			cancelAnimationFrame(this.rafId);
			this.rafId = null;
		}
		this.resizeObserver?.disconnect();
		this.resizeObserver = null;
		this.intersectionObserver?.disconnect();
		this.intersectionObserver = null;
		this.surfaces.clear();

		this.canvas.removeEventListener('webglcontextlost', this.onContextLost, false);
		this.canvas.removeEventListener('webglcontextrestored', this.onContextRestored, false);
		if (typeof document !== 'undefined') {
			document.removeEventListener('visibilitychange', this.onVisibilityChange, false);
		}
		if (this.motionQuery) {
			this.motionQuery.removeEventListener('change', this.onMotionChange);
			this.motionQuery = null;
		}

		if (this.gl) {
			if (this.backdropProg) this.gl.deleteProgram(this.backdropProg.program);
			if (this.bubblesProg) this.gl.deleteProgram(this.bubblesProg.program);
			if (this.glassProg) this.gl.deleteProgram(this.glassProg.program);
			if (this.quadBuffer) this.gl.deleteBuffer(this.quadBuffer);
			if (this.texture) this.gl.deleteTexture(this.texture);
			if (this.fbo) this.gl.deleteFramebuffer(this.fbo);
			if (this.sceneTex) this.gl.deleteTexture(this.sceneTex);
			const ext = this.gl.getExtension('WEBGL_lose_context');
			ext?.loseContext();
			this.gl = null;
		}

		this.backdropProg = null;
		this.bubblesProg = null;
		this.glassProg = null;
		this.quadBuffer = null;
		this.texture = null;
		this.fbo = null;
		this.sceneTex = null;
		this.offscreen = null;
		this.offscreenCtx = null;
	}
}
