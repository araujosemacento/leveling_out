import {
	createSnellLutTexture,
	isWebGL2Context,
	linkProgram,
	type AnyWebGLContext,
	type CompiledProgram
} from './gl-utils';
import { getPresetOpticsMultiplier } from './optics';
import {
	BACKDROP_FRAG_GL1,
	BACKDROP_FRAG_GL2,
	BACKDROP_VERT_GL1,
	BACKDROP_VERT_GL2,
	GLASS_FRAG_GL1,
	GLASS_FRAG_GL2,
	GLASS_VERT_GL1,
	GLASS_VERT_GL2,
	KAWASE_DOWN_FRAG_GL2,
	KAWASE_UP_FRAG_GL2,
	KAWASE_VERT_GL2
} from './shaders';
import type {
	GlassOpticsConfig,
	GlassSurfacePreset,
	GlassThemePalette,
	NormalizedSurfaceRect
} from './types';

export const INSTANCE_FLOATS = 20;
export const INITIAL_INSTANCE_CAPACITY = 16;

export interface SurfaceDrawEntry {
	readonly radiusPx: number;
	readonly preset: GlassSurfacePreset;
	readonly rect: NormalizedSurfaceRect | null;
}

export interface GlassGlResources {
	gl: AnyWebGLContext;
	isWebGL2: boolean;
	backdropProg: CompiledProgram;
	glassProg: CompiledProgram;
	kawaseDownProg: CompiledProgram | null;
	kawaseUpProg: CompiledProgram | null;
	quadBuffer: WebGLBuffer;
	snellLutTex: WebGLTexture;
	backdropVao: WebGLVertexArrayObject | null;
	glassVao: WebGLVertexArrayObject | null;
	glassInstBuffer: WebGLBuffer | null;
}

export function createGlassGlResources(canvas: HTMLCanvasElement): GlassGlResources | null {
	const attrs: WebGLContextAttributes = {
		alpha: false,
		antialias: false,
		depth: false,
		stencil: false,
		preserveDrawingBuffer: false,
		powerPreference: 'low-power'
	};
	const gl2 = canvas.getContext('webgl2', attrs) as WebGL2RenderingContext | null;
	const gl: AnyWebGLContext | null =
		gl2 ||
		(canvas.getContext('webgl', attrs) as WebGLRenderingContext | null) ||
		(canvas.getContext('experimental-webgl', attrs) as WebGLRenderingContext | null);

	if (!gl) return null;

	const isGL2 = isWebGL2Context(gl);
	const backdropProg = linkProgram(
		gl,
		isGL2 ? BACKDROP_VERT_GL2 : BACKDROP_VERT_GL1,
		isGL2 ? BACKDROP_FRAG_GL2 : BACKDROP_FRAG_GL1,
		['uTex']
	);
	const glassProg = isGL2
		? linkProgram(gl, GLASS_VERT_GL2, GLASS_FRAG_GL2, [
				'uTex',
				'uBlurTex',
				'uSnellLut',
				'uInvStageSize',
				'uSaturate',
				'uBrightness',
				'uRimColor',
				'uHasBlurTex'
			])
		: linkProgram(gl, GLASS_VERT_GL1, GLASS_FRAG_GL1, [
				'uTex',
				'uSnellLut',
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
	const kawaseDownProg = isGL2
		? linkProgram(gl, KAWASE_VERT_GL2, KAWASE_DOWN_FRAG_GL2, ['uTex', 'uHalfPixel', 'uOffset'])
		: null;
	const kawaseUpProg = isGL2
		? linkProgram(gl, KAWASE_VERT_GL2, KAWASE_UP_FRAG_GL2, ['uTex', 'uHalfPixel', 'uOffset'])
		: null;

	const quadBuffer = gl.createBuffer();
	const snellLutTex = createSnellLutTexture(gl, isGL2);
	if (
		!backdropProg ||
		!glassProg ||
		(isGL2 && (!kawaseDownProg || !kawaseUpProg)) ||
		!quadBuffer ||
		!snellLutTex
	) {
		if (backdropProg) gl.deleteProgram(backdropProg.program);
		if (glassProg) gl.deleteProgram(glassProg.program);
		if (kawaseDownProg) gl.deleteProgram(kawaseDownProg.program);
		if (kawaseUpProg) gl.deleteProgram(kawaseUpProg.program);
		if (quadBuffer) gl.deleteBuffer(quadBuffer);
		if (snellLutTex) gl.deleteTexture(snellLutTex);
		return null;
	}

	gl.bindBuffer(gl.ARRAY_BUFFER, quadBuffer);
	gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);

	let backdropVao: WebGLVertexArrayObject | null = null;
	let glassVao: WebGLVertexArrayObject | null = null;
	let glassInstBuffer: WebGLBuffer | null = null;

	if (isGL2) {
		const glCtx2 = gl as WebGL2RenderingContext;
		backdropVao = glCtx2.createVertexArray();
		glassVao = glCtx2.createVertexArray();
		glassInstBuffer = glCtx2.createBuffer();
		if (!backdropVao || !glassVao || !glassInstBuffer) {
			glCtx2.deleteProgram(backdropProg.program);
			glCtx2.deleteProgram(glassProg.program);
			if (kawaseDownProg) glCtx2.deleteProgram(kawaseDownProg.program);
			if (kawaseUpProg) glCtx2.deleteProgram(kawaseUpProg.program);
			glCtx2.deleteBuffer(quadBuffer);
			glCtx2.deleteTexture(snellLutTex);
			if (backdropVao) glCtx2.deleteVertexArray(backdropVao);
			if (glassVao) glCtx2.deleteVertexArray(glassVao);
			if (glassInstBuffer) glCtx2.deleteBuffer(glassInstBuffer);
			return null;
		}

		glCtx2.bindVertexArray(backdropVao);
		glCtx2.bindBuffer(glCtx2.ARRAY_BUFFER, quadBuffer);
		glCtx2.enableVertexAttribArray(0);
		glCtx2.vertexAttribPointer(0, 2, glCtx2.FLOAT, false, 0, 0);

		glCtx2.bindVertexArray(glassVao);
		glCtx2.bindBuffer(glCtx2.ARRAY_BUFFER, quadBuffer);
		glCtx2.enableVertexAttribArray(0);
		glCtx2.vertexAttribPointer(0, 2, glCtx2.FLOAT, false, 0, 0);

		glCtx2.bindBuffer(glCtx2.ARRAY_BUFFER, glassInstBuffer);
		glCtx2.bufferData(
			glCtx2.ARRAY_BUFFER,
			INITIAL_INSTANCE_CAPACITY * INSTANCE_FLOATS * 4,
			glCtx2.DYNAMIC_DRAW
		);
		const stride = INSTANCE_FLOATS * 4;
		for (let attr = 1; attr <= 5; attr++) {
			glCtx2.enableVertexAttribArray(attr);
			glCtx2.vertexAttribPointer(attr, 4, glCtx2.FLOAT, false, stride, (attr - 1) * 16);
			glCtx2.vertexAttribDivisor(attr, 1);
		}
		glCtx2.bindVertexArray(null);
	}

	return {
		gl,
		isWebGL2: isGL2,
		backdropProg,
		glassProg,
		kawaseDownProg,
		kawaseUpProg,
		quadBuffer,
		snellLutTex,
		backdropVao,
		glassVao,
		glassInstBuffer
	};
}

export function disposeGlassGlResources(res: GlassGlResources): void {
	const { gl } = res;
	gl.deleteProgram(res.backdropProg.program);
	gl.deleteProgram(res.glassProg.program);
	if (res.kawaseDownProg) gl.deleteProgram(res.kawaseDownProg.program);
	if (res.kawaseUpProg) gl.deleteProgram(res.kawaseUpProg.program);
	gl.deleteBuffer(res.quadBuffer);
	gl.deleteTexture(res.snellLutTex);
	if (res.isWebGL2) {
		const gl2 = gl as WebGL2RenderingContext;
		if (res.backdropVao) gl2.deleteVertexArray(res.backdropVao);
		if (res.glassVao) gl2.deleteVertexArray(res.glassVao);
		if (res.glassInstBuffer) gl2.deleteBuffer(res.glassInstBuffer);
	}
}

export function packGlassInstances(
	surfaces: Iterable<SurfaceDrawEntry>,
	opt: GlassOpticsConfig,
	palette: GlassThemePalette,
	buffer: Float32Array<ArrayBuffer>
): { count: number; data: Float32Array<ArrayBuffer> } {
	let out: Float32Array<ArrayBuffer> = buffer;
	let idx = 0;

	for (const entry of surfaces) {
		if (!entry.rect) continue;
		const off = idx * INSTANCE_FLOATS;
		if (off + INSTANCE_FLOATS > out.length) {
			const nextCap = Math.max(idx + 1, (out.length / INSTANCE_FLOATS) * 2);
			const grown = new Float32Array(nextCap * INSTANCE_FLOATS);
			grown.set(out.subarray(0, off));
			out = grown;
		}
		const mult = getPresetOpticsMultiplier(entry.preset);
		out[off] = entry.rect.normX;
		out[off + 1] = entry.rect.normY;
		out[off + 2] = entry.rect.normW;
		out[off + 3] = entry.rect.normH;
		out[off + 4] = entry.rect.width;
		out[off + 5] = entry.rect.height;
		out[off + 6] = entry.radiusPx;
		out[off + 7] = opt.bevel * mult.bevelFactor;
		out[off + 8] = opt.scale * mult.scaleFactor;
		out[off + 9] = opt.chroma * mult.chromaFactor;
		out[off + 10] = opt.blur * mult.blurFactor;
		out[off + 11] = 0;
		out[off + 12] = palette.tintTop[0];
		out[off + 13] = palette.tintTop[1];
		out[off + 14] = palette.tintTop[2];
		out[off + 15] = palette.tintTop[3] * mult.tintBoost;
		out[off + 16] = palette.tintBottom[0];
		out[off + 17] = palette.tintBottom[1];
		out[off + 18] = palette.tintBottom[2];
		out[off + 19] = palette.tintBottom[3] * mult.tintBoost;
		idx += 1;
	}

	return { count: idx, data: out };
}
