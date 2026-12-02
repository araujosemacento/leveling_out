import { generateSnellLut, SNELL_LUT_SIZE } from './optics';

export type AnyWebGLContext = WebGLRenderingContext | WebGL2RenderingContext;

export interface CompiledProgram {
	program: WebGLProgram;
	aPosLoc: number;
	uniforms: Record<string, WebGLUniformLocation | null>;
}

export function isWebGL2Context(gl: AnyWebGLContext): gl is WebGL2RenderingContext {
	if (typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext) {
		return true;
	}
	return 'drawArraysInstanced' in gl && 'createVertexArray' in gl;
}

export function compileShader(
	gl: AnyWebGLContext,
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

export function linkProgram(
	gl: AnyWebGLContext,
	vertSource: string,
	fragSource: string,
	uniformNames: ReadonlyArray<string>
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

export function createClampLinearTexture(gl: AnyWebGLContext): WebGLTexture | null {
	const texture = gl.createTexture();
	if (!texture) return null;
	gl.bindTexture(gl.TEXTURE_2D, texture);
	gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
	gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
	gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
	gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
	return texture;
}

export function createSnellLutTexture(gl: AnyWebGLContext, isWebGL2: boolean): WebGLTexture | null {
	const texture = createClampLinearTexture(gl);
	if (!texture) return null;

	const lut = generateSnellLut(SNELL_LUT_SIZE);
	gl.bindTexture(gl.TEXTURE_2D, texture);
	gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);

	if (isWebGL2) {
		const gl2 = gl as WebGL2RenderingContext;
		gl2.texImage2D(
			gl2.TEXTURE_2D,
			0,
			gl2.R8,
			SNELL_LUT_SIZE,
			1,
			0,
			gl2.RED,
			gl2.UNSIGNED_BYTE,
			lut
		);
	} else {
		gl.texImage2D(
			gl.TEXTURE_2D,
			0,
			gl.LUMINANCE,
			SNELL_LUT_SIZE,
			1,
			0,
			gl.LUMINANCE,
			gl.UNSIGNED_BYTE,
			lut
		);
	}

	return texture;
}

/**
 * Gerencia o FBO e textura da cena GPU com liberação explícita.
 */
export class SceneFramebufferPool {
	private fbo: WebGLFramebuffer | null = null;
	private tex: WebGLTexture | null = null;
	private width = 0;
	private height = 0;

	get allocated(): boolean {
		return this.fbo !== null && this.tex !== null && this.width > 0 && this.height > 0;
	}

	get texture(): WebGLTexture | null {
		return this.tex;
	}

	ensure(
		gl: AnyWebGLContext,
		width: number,
		height: number
	): { fbo: WebGLFramebuffer; texture: WebGLTexture; width: number; height: number } | null {
		const targetW = Math.max(2, width);
		const targetH = Math.max(2, height);

		if (!this.fbo) {
			this.fbo = gl.createFramebuffer();
		}
		if (!this.tex) {
			this.tex = createClampLinearTexture(gl);
		}
		if (!this.fbo || !this.tex) return null;

		if (this.width !== targetW || this.height !== targetH) {
			gl.bindTexture(gl.TEXTURE_2D, this.tex);
			gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
			gl.texImage2D(
				gl.TEXTURE_2D,
				0,
				gl.RGBA,
				targetW,
				targetH,
				0,
				gl.RGBA,
				gl.UNSIGNED_BYTE,
				null
			);
			gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
			gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.tex, 0);
			const complete = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
			gl.bindFramebuffer(gl.FRAMEBUFFER, null);
			if (!complete) {
				this.release(gl);
				return null;
			}
			this.width = targetW;
			this.height = targetH;
		}

		return { fbo: this.fbo, texture: this.tex, width: this.width, height: this.height };
	}

	release(gl: AnyWebGLContext | null): void {
		if (gl) {
			if (this.fbo) gl.deleteFramebuffer(this.fbo);
			if (this.tex) gl.deleteTexture(this.tex);
		}
		this.fbo = null;
		this.tex = null;
		this.width = 0;
		this.height = 0;
	}

	resetHandles(): void {
		this.fbo = null;
		this.tex = null;
		this.width = 0;
		this.height = 0;
	}
}

export interface KawaseTargets {
	half: { fbo: WebGLFramebuffer; texture: WebGLTexture; width: number; height: number };
	quarter: { fbo: WebGLFramebuffer; texture: WebGLTexture; width: number; height: number };
	eighth: { fbo: WebGLFramebuffer; texture: WebGLTexture; width: number; height: number } | null;
}

/**
 * Pool de FBOs reduzidos (1/2x, 1/4x e 1/8x sob demanda) para Dual Kawase Blur.
 */
export class KawaseBlurPool {
	private half = new SceneFramebufferPool();
	private quarter = new SceneFramebufferPool();
	private eighth = new SceneFramebufferPool();

	get allocated(): boolean {
		return this.half.allocated || this.quarter.allocated || this.eighth.allocated;
	}

	ensure(
		gl: AnyWebGLContext,
		srcW: number,
		srcH: number,
		useEighth: boolean
	): KawaseTargets | null {
		const half = this.half.ensure(gl, Math.round(srcW / 2), Math.round(srcH / 2));
		const quarter = this.quarter.ensure(gl, Math.round(srcW / 4), Math.round(srcH / 4));
		if (!half || !quarter) return null;

		let eighth: {
			fbo: WebGLFramebuffer;
			texture: WebGLTexture;
			width: number;
			height: number;
		} | null = null;
		if (useEighth) {
			eighth = this.eighth.ensure(gl, Math.round(srcW / 8), Math.round(srcH / 8));
			if (!eighth) return null;
		} else {
			this.eighth.release(gl);
		}

		return { half, quarter, eighth };
	}

	release(gl: AnyWebGLContext | null): void {
		this.half.release(gl);
		this.quarter.release(gl);
		this.eighth.release(gl);
	}

	resetHandles(): void {
		this.half.resetHandles();
		this.quarter.resetHandles();
		this.eighth.resetHandles();
	}
}
