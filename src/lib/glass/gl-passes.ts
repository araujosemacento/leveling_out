import { runDualKawaseBlur } from './gl-kawase';
import {
	INSTANCE_FLOATS,
	packGlassInstances,
	type GlassGlResources,
	type SurfaceDrawEntry
} from './gl-pipeline';
import {
	createClampLinearTexture,
	type AnyWebGLContext,
	type KawaseBlurPool,
	type SceneFramebufferPool
} from './gl-utils';
import {
	clampFboScale,
	estimateRendererVramMb,
	getPresetOpticsMultiplier,
	getThemeGlassPalette
} from './optics';
import type {
	GlassBackendKind,
	GlassCanvasBackdropScene,
	GlassGpuBackdropScene,
	GlassOpticsConfig,
	GlassRendererStats,
	GlassTheme
} from './types';

export interface StaticTextureState {
	tex: WebGLTexture | null;
	texW: number;
	texH: number;
	lastKey: string;
	dirty: boolean;
}

export function emptyStaticState(): StaticTextureState {
	return { tex: null, texW: 0, texH: 0, lastKey: '', dirty: true };
}

export function buildRendererStats(params: {
	ready: boolean;
	backend: GlassBackendKind;
	isGpuScene: boolean;
	fboPool: SceneFramebufferPool;
	kawasePool: KawaseBlurPool;
	staticState: StaticTextureState;
	surfaceCount: number;
	drawCalls: number;
	textureUploads: number;
	layoutMeasures: number;
	lastFrameMs: number;
	stageCssW: number;
	stageCssH: number;
	dpr: number;
	fboScale?: number;
	visible: boolean;
}): GlassRendererStats {
	const activeKind = !params.ready
		? 'none'
		: params.isGpuScene && params.fboPool.allocated
			? 'gpu'
			: params.staticState.tex
				? 'canvas2d'
				: 'none';
	const fboScale = clampFboScale(params.fboScale);
	return {
		ready: params.ready,
		backend: params.backend,
		contextCount: params.ready ? 1 : 0,
		surfaceCount: params.surfaceCount,
		drawCalls: params.drawCalls,
		textureUploads: params.textureUploads,
		layoutMeasures: params.layoutMeasures,
		lastFrameMs: params.lastFrameMs,
		dpr: params.dpr,
		fboScale,
		estimatedVramMb: estimateRendererVramMb({
			stageCssW: params.stageCssW,
			stageCssH: params.stageCssH,
			dpr: params.dpr,
			activeKind,
			fboScale,
			hasKawase: params.kawasePool.allocated
		}),
		visible: params.visible
	};
}

export function releaseStaticTexture(
	gl: AnyWebGLContext,
	state: StaticTextureState
): StaticTextureState {
	if (state.tex) gl.deleteTexture(state.tex);
	return { tex: null, texW: 0, texH: 0, lastKey: '', dirty: true };
}

export function drawGpuSceneToFbo(
	res: GlassGlResources,
	pool: SceneFramebufferPool,
	params: {
		scene: GlassGpuBackdropScene;
		fboW: number;
		fboH: number;
		stageCssW: number;
		stageCssH: number;
		theme: GlassTheme;
		reducedMotion: boolean;
	}
): { calls: number; texture: WebGLTexture | null } {
	const { gl, isWebGL2 } = res;
	const target = pool.ensure(gl, params.fboW, params.fboH);
	if (!target) return { calls: 0, texture: null };

	gl.bindFramebuffer(gl.FRAMEBUFFER, target.fbo);
	gl.viewport(0, 0, params.fboW, params.fboH);
	const calls = params.scene.renderWebGL({
		gl,
		isWebGL2,
		quadBuffer: res.quadBuffer,
		stageCssW: params.stageCssW,
		stageCssH: params.stageCssH,
		fboW: params.fboW,
		fboH: params.fboH,
		theme: params.theme,
		reducedMotion: params.reducedMotion
	});
	gl.bindFramebuffer(gl.FRAMEBUFFER, null);
	gl.activeTexture(gl.TEXTURE0);
	return { calls, texture: target.texture };
}

export function uploadCanvasBackdropTexture(
	res: GlassGlResources,
	state: StaticTextureState,
	params: {
		scene: GlassCanvasBackdropScene;
		theme: GlassTheme;
		stageCssW: number;
		stageCssH: number;
		dpr: number;
	}
): StaticTextureState & { uploaded: boolean } {
	if (typeof document === 'undefined') {
		return { ...state, uploaded: false };
	}

	const { gl } = res;
	const tex = state.tex ?? createClampLinearTexture(gl);
	if (!tex) {
		return { ...state, tex: null, uploaded: false };
	}

	const staticDpr = Math.min(params.dpr, 1.5);
	const texW = Math.max(2, Math.round(params.stageCssW * staticDpr));
	const texH = Math.max(2, Math.round(params.stageCssH * staticDpr));
	const texKey = `${texW}x${texH}-${params.scene.key}-${params.theme}`;
	if (!state.dirty && texKey === state.lastKey) {
		return { ...state, tex, uploaded: false };
	}

	let uploaded = false;
	const scratch = document.createElement('canvas');
	scratch.width = texW;
	scratch.height = texH;
	const ctx = scratch.getContext('2d');
	if (ctx) {
		ctx.scale(staticDpr, staticDpr);
		params.scene.render(ctx, params.stageCssW, params.stageCssH, params.theme);
		gl.activeTexture(gl.TEXTURE0);
		gl.bindTexture(gl.TEXTURE_2D, tex);
		gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, scratch);
		uploaded = true;
	}
	scratch.width = 0;
	scratch.height = 0;

	return {
		tex,
		texW,
		texH,
		lastKey: texKey,
		dirty: false,
		uploaded
	};
}

export function drawBackdropBlit(res: GlassGlResources, activeTexture: WebGLTexture): void {
	const { gl, isWebGL2, backdropProg } = res;
	gl.disable(gl.BLEND);
	gl.useProgram(backdropProg.program);
	gl.activeTexture(gl.TEXTURE0);
	gl.bindTexture(gl.TEXTURE_2D, activeTexture);
	gl.uniform1i(backdropProg.uniforms.uTex, 0);
	if (isWebGL2 && res.backdropVao) {
		(gl as WebGL2RenderingContext).bindVertexArray(res.backdropVao);
	} else {
		gl.bindBuffer(gl.ARRAY_BUFFER, res.quadBuffer);
		gl.enableVertexAttribArray(backdropProg.aPosLoc);
		gl.vertexAttribPointer(backdropProg.aPosLoc, 2, gl.FLOAT, false, 0, 0);
	}
	gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
}

export function drawGlassPass(
	res: GlassGlResources,
	opts: {
		sceneTexture: WebGLTexture;
		blurTexture: WebGLTexture | null;
		surfaces: Iterable<SurfaceDrawEntry>;
		optics: GlassOpticsConfig;
		theme: GlassTheme;
		stageCssW: number;
		stageCssH: number;
		instanceData: Float32Array<ArrayBuffer>;
		instanceCapacity: number;
	}
): { calls: number; instanceData: Float32Array<ArrayBuffer>; instanceCapacity: number } {
	const { gl, isWebGL2, glassProg } = res;
	const palette = getThemeGlassPalette(opts.theme);
	const opt = opts.optics;
	const effSat = Math.max(0.8, Math.min(2.2, opt.saturate * palette.saturateMultiplier));
	const effBright = Math.max(0.65, Math.min(1.25, opt.brightness + palette.brightnessOffset));

	gl.enable(gl.BLEND);
	gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
	gl.useProgram(glassProg.program);
	gl.activeTexture(gl.TEXTURE0);
	gl.bindTexture(gl.TEXTURE_2D, opts.sceneTexture);
	gl.uniform1i(glassProg.uniforms.uTex, 0);
	gl.activeTexture(gl.TEXTURE1);
	gl.bindTexture(gl.TEXTURE_2D, res.snellLutTex);
	gl.uniform1i(glassProg.uniforms.uSnellLut, 1);
	gl.uniform2f(
		glassProg.uniforms.uInvStageSize,
		1 / Math.max(1, opts.stageCssW),
		1 / Math.max(1, opts.stageCssH)
	);
	gl.uniform1f(glassProg.uniforms.uSaturate, effSat);
	gl.uniform1f(glassProg.uniforms.uBrightness, effBright);
	gl.uniform4fv(glassProg.uniforms.uRimColor, palette.rimColor);

	if (isWebGL2 && res.glassVao && res.glassInstBuffer) {
		const packed = packGlassInstances(opts.surfaces, opt, palette, opts.instanceData);
		let nextCapacity = opts.instanceCapacity;
		if (packed.count === 0) {
			gl.activeTexture(gl.TEXTURE0);
			return { calls: 0, instanceData: packed.data, instanceCapacity: nextCapacity };
		}

		const gl2 = gl as WebGL2RenderingContext;
		gl2.activeTexture(gl2.TEXTURE2);
		gl2.bindTexture(gl2.TEXTURE_2D, opts.blurTexture ?? opts.sceneTexture);
		gl2.uniform1i(glassProg.uniforms.uBlurTex, 2);
		gl2.uniform1f(glassProg.uniforms.uHasBlurTex, opts.blurTexture ? 1 : 0);
		gl2.bindVertexArray(res.glassVao);
		gl2.bindBuffer(gl2.ARRAY_BUFFER, res.glassInstBuffer);
		const requiredCap = Math.floor(packed.data.length / INSTANCE_FLOATS);
		if (requiredCap > nextCapacity) {
			nextCapacity = requiredCap;
			gl2.bufferData(gl2.ARRAY_BUFFER, packed.data.byteLength, gl2.DYNAMIC_DRAW);
		}
		gl2.bufferSubData(gl2.ARRAY_BUFFER, 0, packed.data.subarray(0, packed.count * INSTANCE_FLOATS));
		gl2.drawArraysInstanced(gl2.TRIANGLE_STRIP, 0, 4, packed.count);
		gl2.activeTexture(gl2.TEXTURE0);
		return { calls: 1, instanceData: packed.data, instanceCapacity: nextCapacity };
	}

	gl.bindBuffer(gl.ARRAY_BUFFER, res.quadBuffer);
	gl.enableVertexAttribArray(glassProg.aPosLoc);
	gl.vertexAttribPointer(glassProg.aPosLoc, 2, gl.FLOAT, false, 0, 0);
	let calls = 0;
	for (const entry of opts.surfaces) {
		if (!entry.rect) continue;
		const mult = getPresetOpticsMultiplier(entry.preset);
		const top = palette.tintTop;
		const bot = palette.tintBottom;
		gl.uniform4f(glassProg.uniforms.uTintTop, top[0], top[1], top[2], top[3] * mult.tintBoost);
		gl.uniform4f(glassProg.uniforms.uTintBottom, bot[0], bot[1], bot[2], bot[3] * mult.tintBoost);
		gl.uniform1f(glassProg.uniforms.uBevel, opt.bevel * mult.bevelFactor);
		gl.uniform1f(glassProg.uniforms.uScale, opt.scale * mult.scaleFactor);
		gl.uniform1f(glassProg.uniforms.uChroma, opt.chroma * mult.chromaFactor);
		gl.uniform1f(glassProg.uniforms.uBlur, opt.blur * mult.blurFactor);
		gl.uniform4f(
			glassProg.uniforms.uRect,
			entry.rect.normX,
			entry.rect.normY,
			entry.rect.normW,
			entry.rect.normH
		);
		gl.uniform2f(glassProg.uniforms.uSize, entry.rect.width, entry.rect.height);
		gl.uniform1f(glassProg.uniforms.uRadius, entry.radiusPx);
		gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
		calls += 1;
	}
	gl.activeTexture(gl.TEXTURE0);
	return { calls, instanceData: opts.instanceData, instanceCapacity: opts.instanceCapacity };
}

export function composeGlassFrame(
	res: GlassGlResources,
	kawasePool: KawaseBlurPool,
	opts: {
		activeTexture: WebGLTexture;
		srcW: number;
		srcH: number;
		canvasW: number;
		canvasH: number;
		glassActive: boolean;
		surfaces: Iterable<SurfaceDrawEntry>;
		optics: GlassOpticsConfig;
		theme: GlassTheme;
		stageCssW: number;
		stageCssH: number;
		instanceData: Float32Array<ArrayBuffer>;
		instanceCapacity: number;
	}
): { calls: number; instanceData: Float32Array<ArrayBuffer>; instanceCapacity: number } {
	let calls = 0;
	let blurTexture: WebGLTexture | null = null;
	if (opts.glassActive) {
		const kawase = runDualKawaseBlur(res, kawasePool, {
			sourceTex: opts.activeTexture,
			srcW: opts.srcW,
			srcH: opts.srcH,
			blur: opts.optics.blur
		});
		calls += kawase.calls;
		blurTexture = kawase.blurTex;
	} else {
		kawasePool.release(res.gl);
	}
	res.gl.viewport(0, 0, opts.canvasW, opts.canvasH);
	drawBackdropBlit(res, opts.activeTexture);
	calls += 1;

	let instanceData = opts.instanceData;
	let instanceCapacity = opts.instanceCapacity;
	if (opts.glassActive) {
		const pass = drawGlassPass(res, {
			sceneTexture: opts.activeTexture,
			blurTexture,
			surfaces: opts.surfaces,
			optics: opts.optics,
			theme: opts.theme,
			stageCssW: opts.stageCssW,
			stageCssH: opts.stageCssH,
			instanceData,
			instanceCapacity
		});
		calls += pass.calls;
		instanceData = pass.instanceData;
		instanceCapacity = pass.instanceCapacity;
	}
	if (res.isWebGL2) (res.gl as WebGL2RenderingContext).bindVertexArray(null);
	return { calls, instanceData, instanceCapacity };
}
