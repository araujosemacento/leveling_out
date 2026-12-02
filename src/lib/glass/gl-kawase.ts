import { type CompiledProgram, type KawaseBlurPool } from './gl-utils';
import { type GlassGlResources } from './gl-pipeline';

function drawKawaseStep(
	gl2: WebGL2RenderingContext,
	prog: CompiledProgram,
	dstFbo: WebGLFramebuffer,
	dstW: number,
	dstH: number,
	srcTex: WebGLTexture,
	halfPixelX: number,
	halfPixelY: number,
	offset: number
): void {
	gl2.bindFramebuffer(gl2.FRAMEBUFFER, dstFbo);
	gl2.viewport(0, 0, dstW, dstH);
	gl2.useProgram(prog.program);
	gl2.activeTexture(gl2.TEXTURE0);
	gl2.bindTexture(gl2.TEXTURE_2D, srcTex);
	gl2.uniform1i(prog.uniforms.uTex, 0);
	gl2.uniform2f(prog.uniforms.uHalfPixel, halfPixelX, halfPixelY);
	gl2.uniform1f(prog.uniforms.uOffset, offset);
	gl2.drawArrays(gl2.TRIANGLE_STRIP, 0, 4);
}

/**
 * Executa a cadeia adaptativa Dual Kawase Blur (1/2x -> 1/4x [-> 1/8x] -> 1/2x) nos FBOs reduzidos.
 */
export function runDualKawaseBlur(
	res: GlassGlResources,
	kawasePool: KawaseBlurPool,
	params: { sourceTex: WebGLTexture; srcW: number; srcH: number; blur: number }
): { calls: number; blurTex: WebGLTexture | null } {
	if (
		!res.isWebGL2 ||
		!res.kawaseDownProg ||
		!res.kawaseUpProg ||
		!res.backdropVao ||
		params.blur <= 0.01
	) {
		kawasePool.release(res.gl);
		return { calls: 0, blurTex: null };
	}

	const deep = params.blur > 5;
	const targets = kawasePool.ensure(res.gl, params.srcW, params.srcH, deep);
	if (!targets) {
		kawasePool.release(res.gl);
		return { calls: 0, blurTex: null };
	}

	const gl2 = res.gl as WebGL2RenderingContext;
	const { half, quarter, eighth } = targets;
	const offset = deep
		? 0.6 + Math.min(1.8, (params.blur - 5) * 0.14)
		: 0.5 + (params.blur / 5) * 1.1;

	gl2.disable(gl2.BLEND);
	gl2.bindVertexArray(res.backdropVao);

	drawKawaseStep(
		gl2,
		res.kawaseDownProg,
		half.fbo,
		half.width,
		half.height,
		params.sourceTex,
		0.5 / half.width,
		0.5 / half.height,
		offset
	);
	drawKawaseStep(
		gl2,
		res.kawaseDownProg,
		quarter.fbo,
		quarter.width,
		quarter.height,
		half.texture,
		0.5 / quarter.width,
		0.5 / quarter.height,
		offset
	);

	let calls = 2;
	if (deep && eighth) {
		drawKawaseStep(
			gl2,
			res.kawaseDownProg,
			eighth.fbo,
			eighth.width,
			eighth.height,
			quarter.texture,
			0.5 / eighth.width,
			0.5 / eighth.height,
			offset
		);
		drawKawaseStep(
			gl2,
			res.kawaseUpProg,
			quarter.fbo,
			quarter.width,
			quarter.height,
			eighth.texture,
			0.5 / eighth.width,
			0.5 / eighth.height,
			offset
		);
		calls += 2;
	}

	drawKawaseStep(
		gl2,
		res.kawaseUpProg,
		half.fbo,
		half.width,
		half.height,
		quarter.texture,
		0.5 / quarter.width,
		0.5 / quarter.height,
		offset
	);
	calls += 1;

	gl2.bindFramebuffer(gl2.FRAMEBUFFER, null);
	gl2.activeTexture(gl2.TEXTURE0);
	return { calls, blurTex: half.texture };
}
