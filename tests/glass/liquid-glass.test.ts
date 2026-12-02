import { describe, expect, test } from 'bun:test';
import {
	applySurfaceOffset,
	clampBubbleConfig,
	clampFboScale,
	clampFluidConfig,
	clampOpticsConfig,
	computeLensDisplacement,
	computeSnellBend,
	computeSurfaceNormalizedRect,
	DEFAULT_BUBBLE_CONFIG,
	DEFAULT_FBO_SCALE,
	DEFAULT_FLUID_CONFIG,
	DEFAULT_OPTICS_CONFIG,
	estimateRendererVramMb,
	generateSnellLut,
	getPresetOpticsMultiplier,
	getThemeGlassPalette,
	MAX_BUBBLE_COUNT,
	MAX_FBO_SCALE,
	MIN_FBO_SCALE,
	SNELL_LUT_SIZE
} from '../../src/lib/glass/optics';
import {
	BUBBLES_FRAG_GL1,
	BUBBLES_FRAG_GL2,
	BUBBLES_VERT_GL2,
	createBubblesScene
} from '../../src/lib/glass/scenes/bubbles-scene';
import { createCanvasBackdropScene } from '../../src/lib/glass/scenes/canvas-scene';
import {
	createEtherealFluidScene,
	ETHEREAL_FLUID_FRAG_GL1,
	ETHEREAL_FLUID_FRAG_GL2,
	ETHEREAL_FLUID_VERT_GL2
} from '../../src/lib/glass/scenes/ethereal-fluid-scene';
import {
	GLASS_FRAG_GL1,
	GLASS_FRAG_GL2,
	GLASS_VERT_GL2,
	KAWASE_DOWN_FRAG_GL2,
	KAWASE_UP_FRAG_GL2,
	KAWASE_VERT_GL2
} from '../../src/lib/glass/shaders';
import { LiquidGlassRenderer } from '../../src/lib/glass/webgl-renderer';

function createMockWebGL2Env() {
	const capturedAttrs: Array<WebGLContextAttributes | undefined> = [];
	const bufferSubDataUploads: Array<Float32Array> = [];
	let deletedFbos = 0;
	let deletedTextures = 0;
	let drawArraysCount = 0;
	let drawInstancedCount = 0;

	const glMock = {
		VERTEX_SHADER: 0x8b31,
		FRAGMENT_SHADER: 0x8b30,
		COMPILE_STATUS: 0x8b81,
		LINK_STATUS: 0x8b82,
		ARRAY_BUFFER: 0x8892,
		STATIC_DRAW: 0x88e4,
		DYNAMIC_DRAW: 0x88e8,
		TEXTURE_2D: 0x0de1,
		TEXTURE_WRAP_S: 0x2802,
		TEXTURE_WRAP_T: 0x2803,
		TEXTURE_MIN_FILTER: 0x2801,
		TEXTURE_MAG_FILTER: 0x2800,
		CLAMP_TO_EDGE: 0x812f,
		LINEAR: 0x2601,
		LINEAR_MIPMAP_LINEAR: 0x2703,
		UNPACK_ALIGNMENT: 0x0cf5,
		R8: 0x8229,
		RED: 0x1903,
		RGBA: 0x1908,
		UNSIGNED_BYTE: 0x1401,
		FLOAT: 0x1406,
		FRAMEBUFFER: 0x8d40,
		COLOR_ATTACHMENT0: 0x8ce0,
		FRAMEBUFFER_COMPLETE: 0x8cd5,
		COLOR_BUFFER_BIT: 0x4000,
		BLEND: 0x0be2,
		ONE: 1,
		SRC_ALPHA: 0x0302,
		ONE_MINUS_SRC_ALPHA: 0x0303,
		TEXTURE0: 0x84c0,
		TEXTURE1: 0x84c1,
		TEXTURE2: 0x84c2,
		TRIANGLE_STRIP: 0x0005,
		isContextLost: () => false,
		createShader: () => ({}),
		shaderSource: () => {},
		compileShader: () => {},
		getShaderParameter: () => true,
		deleteShader: () => {},
		createProgram: () => ({}),
		attachShader: () => {},
		linkProgram: () => {},
		getProgramParameter: () => true,
		deleteProgram: () => {},
		getAttribLocation: () => 0,
		getUniformLocation: () => ({}),
		createBuffer: () => ({}),
		deleteBuffer: () => {},
		bindBuffer: () => {},
		bufferData: () => {},
		bufferSubData: (_target: number, _offset: number, data: Float32Array) => {
			bufferSubDataUploads.push(new Float32Array(data));
		},
		createTexture: () => ({}),
		deleteTexture: () => {
			deletedTextures += 1;
		},
		bindTexture: () => {},
		activeTexture: () => {},
		pixelStorei: () => {},
		texParameteri: () => {},
		texImage2D: () => {},
		createFramebuffer: () => ({}),
		deleteFramebuffer: () => {
			deletedFbos += 1;
		},
		bindFramebuffer: () => {},
		framebufferTexture2D: () => {},
		checkFramebufferStatus: () => 0x8cd5,
		createVertexArray: () => ({}),
		deleteVertexArray: () => {},
		bindVertexArray: () => {},
		enableVertexAttribArray: () => {},
		vertexAttribPointer: () => {},
		vertexAttribDivisor: () => {},
		viewport: () => {},
		clearColor: () => {},
		clear: () => {},
		disable: () => {},
		enable: () => {},
		blendFunc: () => {},
		useProgram: () => {},
		uniform1i: () => {},
		uniform1f: () => {},
		uniform2f: () => {},
		uniform4f: () => {},
		uniform4fv: () => {},
		drawArrays: () => {
			drawArraysCount += 1;
		},
		drawArraysInstanced: () => {
			drawInstancedCount += 1;
		},
		getExtension: () => ({ loseContext: () => {} })
	};

	const canvasMock = {
		width: 1200,
		height: 800,
		addEventListener: () => {},
		removeEventListener: () => {},
		getContext: (kind: string, attrs?: WebGLContextAttributes) => {
			capturedAttrs.push(attrs);
			return kind === 'webgl2' ? glMock : null;
		}
	} as unknown as HTMLCanvasElement;

	const stageMock = {
		getBoundingClientRect: () => ({ left: 0, top: 0, width: 1200, height: 800 })
	} as unknown as HTMLElement;

	return {
		canvasMock,
		stageMock,
		capturedAttrs,
		bufferSubDataUploads,
		getCounts: () => ({
			deletedFbos,
			deletedTextures,
			drawArraysCount,
			drawInstancedCount
		}),
		resetDrawCounts: () => {
			drawArraysCount = 0;
			drawInstancedCount = 0;
		}
	};
}

describe('Decoupled Liquid Glass WebGL2 Architecture', () => {
	test('computeSnellBend e generateSnellLut respeitam extremos e precisão da LUT', () => {
		expect(computeSnellBend(-0.2)).toBe(1);
		expect(computeSnellBend(0)).toBe(1);
		expect(computeSnellBend(1)).toBe(0);
		expect(computeSnellBend(1.5)).toBe(0);
		expect(computeSnellBend(Number.NaN)).toBe(1);

		const lut = generateSnellLut(SNELL_LUT_SIZE);
		expect(lut.length).toBe(SNELL_LUT_SIZE);
		expect(lut[0]).toBe(255);
		expect(lut[SNELL_LUT_SIZE - 1]).toBe(0);

		for (let i = 1; i < lut.length; i++) {
			expect(lut[i]).toBeLessThanOrEqual(lut[i - 1]);
			const u = i / (lut.length - 1);
			const exact = computeSnellBend(u);
			expect(Math.abs(lut[i] / 255 - exact)).toBeLessThanOrEqual(1 / 255 + 1e-6);
		}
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
	});

	test('clamps sanitizam ótica, bolhas e escala de FBO dentro dos orçamentos', () => {
		const opt = clampOpticsConfig({
			radius: 999,
			bevel: 200,
			scale: -50,
			chroma: 4,
			blur: Number.NaN,
			saturate: 10,
			brightness: 0.1
		});
		expect(opt.radius).toBe(64);
		expect(opt.bevel).toBe(48);
		expect(opt.scale).toBe(0);
		expect(opt.chroma).toBe(0.5);
		expect(opt.blur).toBe(DEFAULT_OPTICS_CONFIG.blur);

		const bubbles = clampBubbleConfig({ count: 999, speed: 5, paused: true });
		expect(bubbles.count).toBe(MAX_BUBBLE_COUNT);
		expect(bubbles.speed).toBe(3);
		expect(bubbles.paused).toBe(true);
		expect(clampBubbleConfig()).toEqual(DEFAULT_BUBBLE_CONFIG);

		expect(clampFboScale()).toBe(DEFAULT_FBO_SCALE);
		expect(clampFboScale(Number.NaN)).toBe(DEFAULT_FBO_SCALE);
		expect(clampFboScale(0.1)).toBe(MIN_FBO_SCALE);
		expect(clampFboScale(1.0)).toBe(MAX_FBO_SCALE);
	});

	test('estimateRendererVramMb reduz VRAM em >= 55% frente ao pipeline antigo dual full-DPR (~46.2 MB)', () => {
		const legacyDualFullDprMb = (2400 * 1600 * 4 * 3) / (1024 * 1024); // offscreen + staticTex + sceneTex full-res (~43.95 MB)
		const gpuVram = estimateRendererVramMb({
			stageCssW: 1200,
			stageCssH: 800,
			dpr: 2,
			activeKind: 'gpu',
			fboScale: DEFAULT_FBO_SCALE,
			hasKawase: true
		});
		const canvasVram = estimateRendererVramMb({
			stageCssW: 1200,
			stageCssH: 800,
			dpr: 2,
			activeKind: 'canvas2d',
			fboScale: DEFAULT_FBO_SCALE,
			hasKawase: true
		});

		expect(gpuVram).toBeLessThanOrEqual(legacyDualFullDprMb * 0.45);
		expect(canvasVram).toBeLessThanOrEqual(legacyDualFullDprMb * 0.45);
	});

	test('presets, retângulos normalizados e paletas Light/Dark funcionam de forma pura', () => {
		const hud = getPresetOpticsMultiplier('hud');
		const panel = getPresetOpticsMultiplier('panel');
		const dock = getPresetOpticsMultiplier('dock');
		expect(panel.scaleFactor).toBeGreaterThan(hud.scaleFactor);
		expect(dock.scaleFactor).toBeLessThan(hud.scaleFactor);

		const base = computeSurfaceNormalizedRect(
			{ left: 120, top: 60, width: 400, height: 100 },
			{ left: 20, top: 10, width: 1000, height: 500 }
		);
		const moved = applySurfaceOffset(base, 100, 50, 1000, 500);
		expect(moved.normX).toBeCloseTo(0.2, 6);
		expect(moved.normY).toBeCloseTo(0.2, 6);

		const light = getThemeGlassPalette('light');
		const dark = getThemeGlassPalette('dark');
		expect(light.brightnessOffset).toBeGreaterThan(dark.brightnessOffset);
		expect(dark.saturateMultiplier).toBeGreaterThan(light.saturateMultiplier);
	});

	test('createBubblesScene acumula fase continuamente ao alterar velocidade (zero teleporte)', () => {
		const ctrl = createBubblesScene({ count: 24, speed: 1.0, paused: false });
		ctrl.scene.step?.(0.04);
		const p1 = ctrl.getPhase();
		expect(p1).toBeCloseTo(0.04, 6);

		// Aumentar a velocidade não deve retroceder nem multiplicar o passado
		ctrl.update({ speed: 2.5 });
		ctrl.scene.step?.(0.04);
		const p2 = ctrl.getPhase();
		expect(p2).toBeCloseTo(0.14, 6);

		// Delta gigante (tab inativa) deve ser limitado a 0.05s
		ctrl.update({ speed: 1.0 });
		ctrl.scene.step?.(0.5);
		expect(ctrl.getPhase()).toBeCloseTo(0.19, 6);

		ctrl.update({ paused: true });
		ctrl.scene.step?.(0.05);
		expect(ctrl.getPhase()).toBeCloseTo(0.19, 6);
		expect(ctrl.scene.isAnimated(false)).toBe(false);
		expect(ctrl.scene.isAnimated(true)).toBe(false);
	});

	test('shaders WebGL2 e WebGL1 preservam invariantes de LUT, Dual Kawase e zero código órfão de mipmap', () => {
		expect(GLASS_VERT_GL2).toContain('#version 300 es');
		expect(GLASS_FRAG_GL2).toContain('#version 300 es');
		expect(GLASS_FRAG_GL2).toContain('uSnellLut');
		expect(GLASS_FRAG_GL2).toContain('uBlurTex');
		expect(GLASS_FRAG_GL2).not.toContain('textureLod');
		expect(GLASS_FRAG_GL2).not.toContain('uUseMipmap');
		expect(GLASS_FRAG_GL2).not.toContain('0.70710678');
		expect(GLASS_FRAG_GL2).not.toContain('cos(asin(');
		expect(GLASS_FRAG_GL1).toContain('uSnellLut');
		expect(GLASS_FRAG_GL1).not.toContain('cos(asin(');

		expect(KAWASE_VERT_GL2).toContain('#version 300 es');
		expect(KAWASE_VERT_GL2).toContain('aPos.y * 2.0 - 1.0');
		expect(KAWASE_DOWN_FRAG_GL2).toContain('uHalfPixel');
		expect(KAWASE_UP_FRAG_GL2).toContain('sum / 12.0');

		expect(BUBBLES_VERT_GL2).toContain('aInstRect');
		expect(BUBBLES_FRAG_GL2).toContain('#version 300 es');
		expect(BUBBLES_FRAG_GL2).not.toContain('for (int i = 0; i < 48');
		expect(BUBBLES_FRAG_GL1).toContain('uniform float uPhase;');
	});

	test('LiquidGlassRenderer usa low-power, Dual Kawase sob demanda e libera buffers inativos', () => {
		const env = createMockWebGL2Env();
		const rafQueue: Array<FrameRequestCallback> = [];
		const origRaf = globalThis.requestAnimationFrame;
		const origCaf = globalThis.cancelAnimationFrame;
		const origDocument = globalThis.document;

		globalThis.requestAnimationFrame = ((cb: FrameRequestCallback) => {
			rafQueue.push(cb);
			return rafQueue.length;
		}) as typeof requestAnimationFrame;
		globalThis.cancelAnimationFrame = (() => {}) as typeof cancelAnimationFrame;
		globalThis.document = {
			hidden: false,
			addEventListener: () => {},
			removeEventListener: () => {},
			createElement: () => ({
				width: 0,
				height: 0,
				getContext: () => ({ scale: () => {} })
			})
		} as unknown as Document;

		try {
			const renderer = new LiquidGlassRenderer(env.canvasMock, env.stageMock);
			expect(renderer.ready).toBe(true);
			expect(renderer.kind).toBe('webgl2');
			expect(env.capturedAttrs[0]?.powerPreference).toBe('low-power');

			for (let i = 0; i < 16; i++) {
				const el = {
					getBoundingClientRect: () => ({ left: i * 50, top: 20, width: 80, height: 40 })
				} as unknown as HTMLElement;
				renderer.registerSurface(el, { radiusPx: 16, preset: 'pill' });
			}

			const bubbles = createBubblesScene({ count: 24, speed: 1 });
			renderer.updateConfig({
				theme: 'dark',
				scene: bubbles.scene,
				optics: DEFAULT_OPTICS_CONFIG,
				enabled: true,
				fboScale: DEFAULT_FBO_SCALE
			});

			// Executa 1 frame em cena GPU (bolhas + Dual Kawase 3 passes + blit + vidros)
			const frame1 = rafQueue.shift();
			expect(frame1).toBeDefined();
			frame1?.(16);

			const statsGpu = renderer.getStats();
			expect(statsGpu.backend).toBe('webgl2');
			expect(statsGpu.surfaceCount).toBe(16);
			expect(statsGpu.drawCalls).toBeLessThanOrEqual(6);
			expect(env.getCounts().drawInstancedCount).toBe(2);
			expect(env.getCounts().drawArraysCount).toBe(4);

			// Com blur = 0, Dual Kawase deve ser ignorado (<= 3 draw calls) e FBOs de blur liberados
			const deletedFbosBeforeNoBlur = env.getCounts().deletedFbos;
			env.resetDrawCounts();
			renderer.updateConfig({
				theme: 'dark',
				scene: bubbles.scene,
				optics: { ...DEFAULT_OPTICS_CONFIG, blur: 0 },
				enabled: true,
				fboScale: DEFAULT_FBO_SCALE
			});
			rafQueue.shift()?.(24);
			expect(renderer.getStats().drawCalls).toBeLessThanOrEqual(3);
			expect(env.getCounts().deletedFbos).toBeGreaterThan(deletedFbosBeforeNoBlur);
			expect(env.getCounts().drawInstancedCount).toBe(2);
			expect(env.getCounts().drawArraysCount).toBe(1);

			// Trocar para cena Canvas2D deve desalocar o FBO imediatamente no próximo frame já agendado
			renderer.updateConfig({
				theme: 'light',
				scene: createCanvasBackdropScene('liso', () => {}),
				optics: DEFAULT_OPTICS_CONFIG,
				enabled: true
			});
			const frame2 = rafQueue.shift();
			expect(frame2).toBeDefined();
			frame2?.(32);

			const afterCanvas = env.getCounts();
			expect(afterCanvas.deletedFbos).toBeGreaterThanOrEqual(1);
			expect(afterCanvas.deletedTextures).toBeGreaterThanOrEqual(1);

			// Voltar para cena GPU deve liberar staticTex
			const texBeforeBack = afterCanvas.deletedTextures;
			renderer.updateConfig({
				theme: 'light',
				scene: bubbles.scene,
				optics: DEFAULT_OPTICS_CONFIG,
				enabled: true
			});
			const frame3 = rafQueue.shift();
			expect(frame3).toBeDefined();
			frame3?.(48);
			expect(env.getCounts().deletedTextures).toBeGreaterThan(texBeforeBack);

			// Verifica que os dados empacotados de vidro refletem retângulos reais e mudanças de sliders
			env.bufferSubDataUploads.length = 0;
			renderer.updateConfig({
				theme: 'light',
				scene: createCanvasBackdropScene('liso', () => {}),
				optics: {
					...DEFAULT_OPTICS_CONFIG,
					bevel: 32,
					scale: 120,
					chroma: 0.45,
					blur: 16
				},
				enabled: true
			});
			const frame4 = rafQueue.shift();
			frame4?.(64);
			const glassUpload = env.bufferSubDataUploads[env.bufferSubDataUploads.length - 1];
			expect(glassUpload).toBeDefined();
			expect(glassUpload[4]).toBe(80);
			expect(glassUpload[5]).toBe(40);
			expect(glassUpload[6]).toBe(16);
			expect(glassUpload[7]).toBeCloseTo(32 * 0.65, 4);
			expect(glassUpload[8]).toBeCloseTo(120 * 0.85, 4);
			expect(glassUpload[9]).toBeCloseTo(0.45 * 0.9, 4);
			expect(glassUpload[10]).toBeCloseTo(16 * 0.7, 4);

			// Verifica que retomar bolhas pausadas invalida e agenda novo frame
			bubbles.update({ paused: true });
			renderer.updateConfig({
				theme: 'light',
				scene: bubbles.scene,
				optics: DEFAULT_OPTICS_CONFIG,
				enabled: true
			});
			rafQueue.shift()?.(80);
			const qAfterPause = rafQueue.length;
			expect(qAfterPause).toBe(0);
			bubbles.update({ paused: false });
			expect(rafQueue.length).toBe(1);

			renderer.dispose();
			expect(renderer.ready).toBe(false);
		} finally {
			globalThis.requestAnimationFrame = origRaf;
			globalThis.cancelAnimationFrame = origCaf;
			globalThis.document = origDocument;
		}
	});

	test('clampFluidConfig e createEtherealFluidScene mantêm fase contínua, limites e invariantes GLSL', () => {
		const sanitized = clampFluidConfig({
			mode: 'invalid' as 'vapor',
			density: 99,
			speed: -2,
			glow: Number.NaN,
			paused: true
		});
		expect(sanitized.mode).toBe(DEFAULT_FLUID_CONFIG.mode);
		expect(sanitized.density).toBe(1.8);
		expect(sanitized.speed).toBe(0);
		expect(sanitized.glow).toBe(DEFAULT_FLUID_CONFIG.glow);
		expect(sanitized.paused).toBe(true);

		const ctrl = createEtherealFluidScene({ mode: 'aurora', speed: 1, density: 1, glow: 1 });
		let invalidations = 0;
		const unsub = ctrl.scene.subscribeInvalidate?.(() => {
			invalidations += 1;
		});
		ctrl.scene.step?.(0.04);
		expect(ctrl.getPhase()).toBeCloseTo(0.04, 6);

		ctrl.update({ speed: 2.0 });
		ctrl.scene.step?.(0.04);
		expect(ctrl.getPhase()).toBeCloseTo(0.12, 6);

		// Delta alto deve respeitar teto de 0.05s
		ctrl.update({ speed: 1.0 });
		ctrl.scene.step?.(0.4);
		expect(ctrl.getPhase()).toBeCloseTo(0.17, 6);

		ctrl.update({ paused: true });
		expect(ctrl.scene.isAnimated(false)).toBe(false);
		expect(ctrl.scene.isAnimated(true)).toBe(false);
		const invBefore = invalidations;
		ctrl.update({ mode: 'corrente', density: 1.4, glow: 1.5 });
		expect(invalidations).toBeGreaterThan(invBefore);
		unsub?.();

		expect(ETHEREAL_FLUID_VERT_GL2).toContain('#version 300 es');
		expect(ETHEREAL_FLUID_VERT_GL2).toContain('aPos.y * 2.0 - 1.0');
		for (const frag of [ETHEREAL_FLUID_FRAG_GL2, ETHEREAL_FLUID_FRAG_GL1]) {
			expect(frag).toContain('uMode');
			expect(frag).toContain('uDensity');
			expect(frag).toContain('uGlow');
			expect(frag).toContain('uPhase');
		}
	});

	test('createEtherealFluidScene integra ao LiquidGlassRenderer em WebGL2 com 1 draw call de cena', () => {
		const env = createMockWebGL2Env();
		const rafQueue: Array<FrameRequestCallback> = [];
		const origRaf = globalThis.requestAnimationFrame;
		const origCaf = globalThis.cancelAnimationFrame;
		const origDocument = globalThis.document;

		globalThis.requestAnimationFrame = ((cb: FrameRequestCallback) => {
			rafQueue.push(cb);
			return rafQueue.length;
		}) as typeof requestAnimationFrame;
		globalThis.cancelAnimationFrame = (() => {}) as typeof cancelAnimationFrame;
		globalThis.document = {
			hidden: false,
			addEventListener: () => {},
			removeEventListener: () => {},
			createElement: () => ({
				width: 0,
				height: 0,
				getContext: () => ({ scale: () => {} })
			})
		} as unknown as Document;

		try {
			const renderer = new LiquidGlassRenderer(env.canvasMock, env.stageMock);
			const el = {
				getBoundingClientRect: () => ({ left: 20, top: 20, width: 200, height: 80 })
			} as unknown as HTMLElement;
			renderer.registerSurface(el, { radiusPx: 16, preset: 'panel' });

			const fluid = createEtherealFluidScene({ mode: 'vapor', speed: 1, density: 1.2, glow: 1.1 });
			renderer.updateConfig({
				theme: 'dark',
				scene: fluid.scene,
				optics: DEFAULT_OPTICS_CONFIG,
				enabled: true,
				fboScale: DEFAULT_FBO_SCALE
			});
			rafQueue.shift()?.(16);

			const stats = renderer.getStats();
			expect(stats.backend).toBe('webgl2');
			expect(stats.drawCalls).toBe(6); // 1 fluido + 3 Kawase + 1 blit + 1 vidro instanciado
			expect(env.getCounts().drawInstancedCount).toBe(1);
			expect(env.getCounts().drawArraysCount).toBe(5);

			fluid.update({ paused: true });
			renderer.updateConfig({
				theme: 'dark',
				scene: fluid.scene,
				optics: DEFAULT_OPTICS_CONFIG,
				enabled: true
			});
			rafQueue.shift()?.(32);
			expect(rafQueue.length).toBe(0);
			fluid.update({ mode: 'aurora', glow: 1.4 });
			expect(rafQueue.length).toBe(1);

			renderer.dispose();
		} finally {
			globalThis.requestAnimationFrame = origRaf;
			globalThis.cancelAnimationFrame = origCaf;
			globalThis.document = origDocument;
		}
	});
});
