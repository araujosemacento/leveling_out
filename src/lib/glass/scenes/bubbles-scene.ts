import {
	isWebGL2Context,
	linkProgram,
	type AnyWebGLContext,
	type CompiledProgram
} from '../gl-utils';
import { clampBubbleConfig, MAX_BUBBLE_COUNT } from '../optics';
import type { BubbleBackdropConfig, GlassGpuBackdropScene, GlassGpuSceneContext } from '../types';

export const BUBBLES_VERT_GL2 = `#version 300 es
layout(location = 0) in vec2 aPos;
layout(location = 1) in vec4 aInstRect;
layout(location = 2) in vec4 aInstMeta;

out vec2 vQuadUv;
flat out vec4 vMeta;

void main() {
  vec2 stageUv = aInstRect.xy + aPos * aInstRect.zw;
  vQuadUv = aPos;
  vMeta = aInstMeta;
  gl_Position = vec4(stageUv.x * 2.0 - 1.0, stageUv.y * 2.0 - 1.0, 0.0, 1.0);
}
`;

export const BUBBLES_FRAG_GL2 = `#version 300 es
precision highp float;
in vec2 vQuadUv;
flat in vec4 vMeta;

uniform float uIsDark;
out vec4 fragColor;

void main() {
  vec3 accentCol = mix(vec3(0.298, 0.169, 0.694), vec3(0.439, 0.306, 0.831), uIsDark);
  vec3 primaryCol = vec3(0.886, 0.576, 0.114);
  vec3 secondaryCol = mix(vec3(0.898, 0.596, 0.545), vec3(0.941, 0.392, 0.286), uIsDark);

  if (vMeta.x < 0.5) {
    bool isPrimary = vMeta.y > 0.5;
    vec2 cornerUv = isPrimary ? vQuadUv : (1.0 - vQuadUv);
    float strength = isPrimary ? 0.05 : 0.06;
    vec3 glowCol = isPrimary ? primaryCol : accentCol;
    fragColor = vec4(glowCol * (strength * cornerUv.x * cornerUv.y), 0.0);
    return;
  }

  float radius = max(1.0, vMeta.z);
  vec2 delta = (vQuadUv - 0.5) * (2.0 * (radius + 2.0));
  float dist = length(delta);
  float edgeAlpha = 1.0 - smoothstep(radius - 1.4, radius + 0.6, dist);
  if (edgeAlpha <= 0.002) discard;

  float normR = clamp(dist / radius, 0.0, 1.0);
  vec3 bubbleHue = primaryCol;
  if (vMeta.y > 1.5) {
    bubbleHue = accentCol;
  } else if (vMeta.y > 0.5) {
    bubbleHue = secondaryCol;
  }

  float bodyMix = mix(0.16, 0.32, normR * normR) * mix(0.85, 1.0, uIsDark);
  float rim = smoothstep(0.62, 0.96, normR) * (1.0 - smoothstep(0.96, 1.0, normR));
  vec2 specOffset = delta / radius - vec2(-0.34, -0.36);
  float spec = exp(-dot(specOffset, specOffset) * 14.0);
  vec3 specColor = mix(vec3(1.0, 0.99, 0.96), vec3(1.0, 0.95, 0.88), uIsDark);

  vec3 emission =
    bubbleHue * (bodyMix + rim * mix(0.45, 0.65, uIsDark)) +
    specColor * (spec * mix(0.62, 0.48, uIsDark) + rim * 0.24);
  fragColor = vec4(emission * edgeAlpha, bodyMix * edgeAlpha);
}
`;

export const BUBBLES_VERT_GL1 = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos;
  gl_Position = vec4(aPos.x * 2.0 - 1.0, aPos.y * 2.0 - 1.0, 0.0, 1.0);
}
`;

export const BUBBLES_FRAG_GL1 = `
precision highp float;
varying vec2 vUv;
uniform vec2 uStageSize;
uniform float uPhase;
uniform float uBubbleCount;
uniform float uIsDark;

float hash11(float p) {
  p = fract(p * 0.1031);
  p *= p + 33.33;
  p *= p + p;
  return fract(p);
}

void main() {
  vec2 p = vUv * uStageSize;
  vec3 bg = mix(vec3(0.974, 0.941, 0.895), vec3(0.092, 0.064, 0.028), uIsDark);
  vec3 accentCol = mix(vec3(0.298, 0.169, 0.694), vec3(0.439, 0.306, 0.831), uIsDark);
  vec3 primaryCol = vec3(0.886, 0.576, 0.114);
  vec3 secondaryCol = mix(vec3(0.898, 0.596, 0.545), vec3(0.941, 0.392, 0.286), uIsDark);

  bg += accentCol * (0.06 * (1.0 - vUv.y) * (1.0 - vUv.x));
  bg += primaryCol * (0.05 * vUv.y * vUv.x);

  float stageW = max(64.0, uStageSize.x);
  float stageH = max(64.0, uStageSize.y);

  for (int i = 0; i < 48; i++) {
    if (float(i) >= uBubbleCount) break;
    float fi = float(i) + 1.0;
    float h1 = hash11(fi * 1.37);
    float h2 = hash11(fi * 2.91);
    float h3 = hash11(fi * 5.13);
    float h4 = hash11(fi * 7.77);

    float radius = mix(14.0, 52.0, h1);
    float speedFactor = mix(0.55, 1.45, h2);
    float travelH = stageH + radius * 2.4;
    float progress = fract(h3 + (uPhase * speedFactor * 68.0) / travelH);
    float cy = (stageH + radius * 1.2) - progress * travelH;
    float cx = mix(radius + 8.0, stageW - radius - 8.0, h4) + sin(uPhase * mix(0.6, 1.5, h2) + fi * 1.7) * mix(8.0, 26.0, h4);

    vec2 delta = p - vec2(cx, cy);
    float dist = length(delta);
    if (dist > radius + 2.0) continue;

    float edgeAlpha = 1.0 - smoothstep(radius - 1.4, radius + 0.6, dist);
    float normR = clamp(dist / max(radius, 1.0), 0.0, 1.0);
    vec3 bubbleHue = h3 > 0.66 ? accentCol : (h3 > 0.33 ? secondaryCol : primaryCol);
    float bodyMix = mix(0.16, 0.32, normR * normR) * mix(0.85, 1.0, uIsDark);
    float rim = smoothstep(0.62, 0.96, normR) * (1.0 - smoothstep(0.96, 1.0, normR));
    vec2 specOffset = delta / max(radius, 1.0) - vec2(-0.34, -0.36);
    float spec = exp(-dot(specOffset, specOffset) * 14.0);
    vec3 specColor = mix(vec3(1.0, 0.99, 0.96), vec3(1.0, 0.95, 0.88), uIsDark);
    vec3 bubbleCol = mix(bg, bubbleHue, bodyMix) + bubbleHue * (rim * mix(0.45, 0.65, uIsDark)) + specColor * (spec * mix(0.62, 0.48, uIsDark) + rim * 0.24);
    bg = mix(bg, bubbleCol, edgeAlpha);
  }
  gl_FragColor = vec4(clamp(bg, 0.0, 1.0), 1.0);
}
`;

interface BubbleSeed {
	radius: number;
	speedFactor: number;
	basePhase: number;
	xSeed: number;
	hueIndex: number;
	swayAmp: number;
	swayFreq: number;
	phaseOffset: number;
}

function hash11(p: number): number {
	const x = (p * 0.1031) % 1;
	const f = x < 0 ? x + 1 : x;
	const y = f * (f + 33.33);
	const z = (y * (y + y)) % 1;
	return z < 0 ? z + 1 : z;
}

const BUBBLE_SEEDS: ReadonlyArray<BubbleSeed> = Array.from({ length: MAX_BUBBLE_COUNT }, (_, i) => {
	const fi = i + 1;
	const h1 = hash11(fi * 1.37);
	const h2 = hash11(fi * 2.91);
	const h3 = hash11(fi * 5.13);
	const h4 = hash11(fi * 7.77);
	return {
		radius: 14 + 38 * h1,
		speedFactor: 0.55 + 0.9 * h2,
		basePhase: h3,
		xSeed: h4,
		hueIndex: h3 > 0.66 ? 2 : h3 > 0.33 ? 1 : 0,
		swayAmp: 8 + 18 * h4,
		swayFreq: 0.6 + 0.9 * h2,
		phaseOffset: fi * 1.7
	};
});

export interface BubblesSceneController {
	readonly scene: GlassGpuBackdropScene;
	update(next: Partial<BubbleBackdropConfig>): void;
	getConfig(): Required<BubbleBackdropConfig>;
	getPhase(): number;
}

const FLOATS_PER_INSTANCE = 8;

/**
 * Cria cena GPU de bolhas ascendentes com instancing WebGL2 (1 draw call) e continuidade de fase ao mudar velocidade.
 */
export function createBubblesScene(
	initial?: Partial<BubbleBackdropConfig>
): BubblesSceneController {
	let config: Required<BubbleBackdropConfig> = clampBubbleConfig(initial);
	let phase = 0;

	const listeners = new Set<() => void>();
	let glRef: AnyWebGLContext | null = null;
	let progGL2: CompiledProgram | null = null;
	let vaoGL2: WebGLVertexArrayObject | null = null;
	let instBufferGL2: WebGLBuffer | null = null;
	let progGL1: CompiledProgram | null = null;
	const instanceData = new Float32Array((2 + MAX_BUBBLE_COUNT) * FLOATS_PER_INSTANCE);

	const initGL2 = (gl: WebGL2RenderingContext, quadBuffer: WebGLBuffer): boolean => {
		if (progGL2 && vaoGL2 && instBufferGL2) return true;
		const compiled = linkProgram(gl, BUBBLES_VERT_GL2, BUBBLES_FRAG_GL2, ['uIsDark']);
		if (!compiled) return false;

		const vao = gl.createVertexArray();
		const instBuffer = gl.createBuffer();
		if (!vao || !instBuffer) {
			gl.deleteProgram(compiled.program);
			if (vao) gl.deleteVertexArray(vao);
			if (instBuffer) gl.deleteBuffer(instBuffer);
			return false;
		}

		gl.bindVertexArray(vao);
		gl.bindBuffer(gl.ARRAY_BUFFER, quadBuffer);
		gl.enableVertexAttribArray(0);
		gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

		gl.bindBuffer(gl.ARRAY_BUFFER, instBuffer);
		gl.bufferData(gl.ARRAY_BUFFER, instanceData.byteLength, gl.DYNAMIC_DRAW);
		const stride = FLOATS_PER_INSTANCE * 4;
		gl.enableVertexAttribArray(1);
		gl.vertexAttribPointer(1, 4, gl.FLOAT, false, stride, 0);
		gl.vertexAttribDivisor(1, 1);
		gl.enableVertexAttribArray(2);
		gl.vertexAttribPointer(2, 4, gl.FLOAT, false, stride, 16);
		gl.vertexAttribDivisor(2, 1);
		gl.bindVertexArray(null);

		progGL2 = compiled;
		vaoGL2 = vao;
		instBufferGL2 = instBuffer;
		return true;
	};

	const resetResources = (gl: AnyWebGLContext | null, deleteGlObjects: boolean): void => {
		if (gl && deleteGlObjects && !gl.isContextLost()) {
			if (progGL2) gl.deleteProgram(progGL2.program);
			if (instBufferGL2) gl.deleteBuffer(instBufferGL2);
			if (vaoGL2 && isWebGL2Context(gl)) gl.deleteVertexArray(vaoGL2);
			if (progGL1) gl.deleteProgram(progGL1.program);
		}
		glRef = null;
		progGL2 = null;
		vaoGL2 = null;
		instBufferGL2 = null;
		progGL1 = null;
	};

	const scene: GlassGpuBackdropScene = {
		kind: 'gpu',
		id: 'bubbles',
		isAnimated(reducedMotion: boolean) {
			return !reducedMotion && !config.paused && config.speed > 0 && config.count > 0;
		},
		step(dtSeconds: number) {
			if (config.paused || config.speed <= 0 || config.count <= 0) return;
			const safeDt = Math.min(0.05, Math.max(0, dtSeconds));
			phase += safeDt * config.speed;
		},
		renderWebGL(ctx: GlassGpuSceneContext): number {
			const { gl, isWebGL2, quadBuffer, stageCssW, stageCssH, theme } = ctx;
			if (glRef !== gl) resetResources(glRef, false);
			glRef = gl;

			const isDark = theme === 'dark' ? 1 : 0;
			if (isWebGL2 && initGL2(gl as WebGL2RenderingContext, quadBuffer)) {
				const gl2 = gl as WebGL2RenderingContext;
				gl2.clearColor(isDark ? 0.092 : 0.974, isDark ? 0.064 : 0.941, isDark ? 0.028 : 0.895, 1);
				gl2.clear(gl2.COLOR_BUFFER_BIT);

				// Instâncias 0..1: brilho ambiente nos cantos superior esquerdo (Accent) e inferior direito (Primary)
				instanceData.set([0, 0, 1, 1, 0, 0, 0, 0, 0, 0, 1, 1, 0, 1, 0, 0], 0);
				const stageW = Math.max(64, stageCssW);
				const stageH = Math.max(64, stageCssH);
				const count = Math.min(MAX_BUBBLE_COUNT, config.count);

				for (let i = 0; i < count; i++) {
					const b = BUBBLE_SEEDS[i];
					const travelH = stageH + b.radius * 2.4;
					const rawProg = b.basePhase + (phase * b.speedFactor * 68) / travelH;
					const progress = rawProg - Math.floor(rawProg);
					const cy = stageH + b.radius * 1.2 - progress * travelH;
					const minX = b.radius + 8;
					const maxX = Math.max(minX, stageW - b.radius - 8);
					const cx =
						minX +
						(maxX - minX) * b.xSeed +
						Math.sin(phase * b.swayFreq + b.phaseOffset) * b.swayAmp;
					const half = b.radius + 2;
					const offset = (2 + i) * FLOATS_PER_INSTANCE;
					instanceData[offset] = (cx - half) / stageW;
					instanceData[offset + 1] = (cy - half) / stageH;
					instanceData[offset + 2] = (half * 2) / stageW;
					instanceData[offset + 3] = (half * 2) / stageH;
					instanceData[offset + 4] = 1;
					instanceData[offset + 5] = b.hueIndex;
					instanceData[offset + 6] = b.radius;
					instanceData[offset + 7] = 0;
				}

				const totalInstances = 2 + count;
				gl2.enable(gl2.BLEND);
				gl2.blendFunc(gl2.ONE, gl2.ONE_MINUS_SRC_ALPHA);
				gl2.useProgram(progGL2!.program);
				gl2.uniform1f(progGL2!.uniforms.uIsDark, isDark);
				gl2.bindVertexArray(vaoGL2);
				gl2.bindBuffer(gl2.ARRAY_BUFFER, instBufferGL2);
				gl2.bufferSubData(
					gl2.ARRAY_BUFFER,
					0,
					instanceData.subarray(0, totalInstances * FLOATS_PER_INSTANCE)
				);
				gl2.drawArraysInstanced(gl2.TRIANGLE_STRIP, 0, 4, totalInstances);
				gl2.bindVertexArray(null);
				return 1;
			}

			if (!progGL1) {
				progGL1 = linkProgram(gl, BUBBLES_VERT_GL1, BUBBLES_FRAG_GL1, [
					'uStageSize',
					'uPhase',
					'uBubbleCount',
					'uIsDark'
				]);
			}
			if (!progGL1) return 0;

			gl.disable(gl.BLEND);
			gl.bindBuffer(gl.ARRAY_BUFFER, quadBuffer);
			gl.useProgram(progGL1.program);
			gl.enableVertexAttribArray(progGL1.aPosLoc);
			gl.vertexAttribPointer(progGL1.aPosLoc, 2, gl.FLOAT, false, 0, 0);
			gl.uniform2f(progGL1.uniforms.uStageSize, stageCssW, stageCssH);
			gl.uniform1f(progGL1.uniforms.uPhase, phase);
			gl.uniform1f(progGL1.uniforms.uBubbleCount, config.count);
			gl.uniform1f(progGL1.uniforms.uIsDark, isDark);
			gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
			return 1;
		},
		subscribeInvalidate(listener: () => void) {
			listeners.add(listener);
			return () => {
				listeners.delete(listener);
			};
		},
		dispose(gl: AnyWebGLContext) {
			resetResources(gl, true);
		}
	};

	return {
		scene,
		update(next: Partial<BubbleBackdropConfig>) {
			const updated = clampBubbleConfig({ ...config, ...next });
			if (
				updated.count === config.count &&
				updated.speed === config.speed &&
				updated.paused === config.paused
			) {
				return;
			}
			config = updated;
			for (const listener of listeners) {
				listener();
			}
		},
		getConfig() {
			return { ...config };
		},
		getPhase() {
			return phase;
		}
	};
}
