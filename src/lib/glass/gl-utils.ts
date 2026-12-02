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
 * Gerencia o FBO e textura da cena GPU, com suporte a mipmaps nativos no WebGL2 e liberação explícita.
 */
export class SceneFramebufferPool {
	private fbo: WebGLFramebuffer | null = null;
	private tex: WebGLTexture | null = null;
	private width = 0;
	private height = 0;
	private mipmapped = false;

	get allocated(): boolean {
		return this.fbo !== null && this.tex !== null && this.width > 0 && this.height > 0;
	}

	get texture(): WebGLTexture | null {
		return this.tex;
	}

	get hasMipmaps(): boolean {
		return this.mipmapped;
	}

	ensure(
		gl: AnyWebGLContext,
		width: number,
		height: number
	): { fbo: WebGLFramebuffer; texture: WebGLTexture } | null {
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
			this.mipmapped = false;
		}

		return { fbo: this.fbo, texture: this.tex };
	}

	generateMipmaps(gl: AnyWebGLContext, isWebGL2: boolean): void {
		if (!isWebGL2 || !this.tex) return;
		gl.bindTexture(gl.TEXTURE_2D, this.tex);
		if (!this.mipmapped) {
			gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
			this.mipmapped = true;
		}
		gl.generateMipmap(gl.TEXTURE_2D);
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
		this.mipmapped = false;
	}

	resetHandles(): void {
		this.fbo = null;
		this.tex = null;
		this.width = 0;
		this.height = 0;
		this.mipmapped = false;
	}
}
