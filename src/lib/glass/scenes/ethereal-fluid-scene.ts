import {
	isWebGL2Context,
	linkProgram,
	type AnyWebGLContext,
	type CompiledProgram
} from '../gl-utils';
import { clampFluidConfig } from '../optics';
import type { EtherealFluidConfig, GlassGpuBackdropScene, GlassGpuSceneContext } from '../types';

export const ETHEREAL_FLUID_VERT_GL2 = `#version 300 es
layout(location = 0) in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos;
  gl_Position = vec4(aPos.x * 2.0 - 1.0, aPos.y * 2.0 - 1.0, 0.0, 1.0);
}
`;

export const ETHEREAL_FLUID_VERT_GL1 = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos;
  gl_Position = vec4(aPos.x * 2.0 - 1.0, aPos.y * 2.0 - 1.0, 0.0, 1.0);
}
`;

const ETHEREAL_FLUID_BODY = `
uniform vec2 uResolution;
uniform float uPhase;
uniform float uIsDark;
uniform float uMode;
uniform float uDensity;
uniform float uGlow;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float amp = 0.5;
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 3; i++) {
    v += amp * vnoise(p);
    p = rot * p * 2.04 + vec2(1.7, 9.2);
    amp *= 0.5;
  }
  return v;
}

vec3 fluidColor(vec2 uv) {
  float aspect = uResolution.x / max(1.0, uResolution.y);
  vec2 auv = vec2((uv.x - 0.5) * aspect, uv.y - 0.5);
  float t = uPhase * 0.42;

  vec3 baseDark = vec3(0.075, 0.051, 0.020);
  vec3 baseLight = vec3(0.976, 0.949, 0.902);
  vec3 base = mix(baseLight, baseDark, uIsDark);

  vec3 amber = mix(vec3(0.84, 0.50, 0.08), vec3(0.93, 0.61, 0.14), uIsDark);
  vec3 violet = mix(vec3(0.32, 0.19, 0.72), vec3(0.46, 0.33, 0.88), uIsDark);
  vec3 coral = mix(vec3(0.87, 0.37, 0.27), vec3(0.94, 0.43, 0.31), uIsDark);
  vec3 cream = mix(vec3(0.56, 0.32, 0.07), vec3(1.00, 0.93, 0.83), uIsDark);

  if (uMode < 0.5) {
    // Modo 0: Vapor denso descendente (LoL Orbs)
    vec2 p = auv * 2.35 - vec2(0.0, t * 0.52);
    vec2 q = vec2(fbm(p + vec2(0.0, -t * 0.16)), fbm(p + vec2(4.2, 1.9 - t * 0.22)));
    vec2 r = vec2(
      fbm(p + 3.1 * q + vec2(1.3, 6.7 - t * 0.28)),
      fbm(p + 3.1 * q + vec2(7.8, 2.4 - t * 0.19))
    );
    float f = fbm(p + 2.5 * r);
    float veil = smoothstep(0.24, 0.84, f * (0.72 + 0.32 * uDensity));
    float ridge = pow(1.0 - abs(f * 2.0 - 1.0), 3.4) * clamp(uDensity, 0.4, 1.8);
    float wisp = pow(clamp(r.x * 1.15, 0.0, 1.0), 2.4) * ridge;

    vec3 bodyCol = mix(violet, amber, smoothstep(0.22, 0.78, q.x));
    bodyCol = mix(bodyCol, coral, smoothstep(0.45, 0.92, r.y) * 0.65);

    if (uIsDark > 0.5) {
      vec3 col = mix(base, bodyCol * 0.58, veil * 0.82);
      col += bodyCol * ridge * 0.52 * uGlow;
      col += cream * wisp * 0.68 * uGlow;
      return col;
    }
    vec3 col = mix(base, bodyCol, veil * 0.22 + ridge * 0.16 * uGlow);
    return mix(col, coral, wisp * 0.18 * uGlow);
  }

  if (uMode < 1.5) {
    // Modo 1: Onda etérea ascendente da base (Gemini Live)
    vec2 p = vec2(auv.x * 1.7 + t * 0.22, uv.y * 2.4 - t * 0.32);
    float swirl = fbm(p + vec2(fbm(p * 1.4 - vec2(t * 0.18, 0.0)), 0.0));
    float wave =
      0.80 +
      sin(auv.x * 2.4 + t * 1.35) * 0.055 +
      sin(auv.x * 4.7 - t * 1.9) * 0.025 +
      (swirl - 0.5) * 0.11 * uDensity;
    float dy = wave - uv.y;
    float rise = exp(-max(0.0, dy) * (4.4 - 1.35 * clamp(uDensity, 0.3, 1.6)));
    float below = smoothstep(-0.02, 0.16, -dy);
    float crest = exp(-abs(dy) * 32.0);

    float band = clamp(uv.x * 1.15 + (swirl - 0.5) * 0.35, 0.0, 1.0);
    vec3 hue = mix(violet, amber, smoothstep(0.15, 0.55, band));
    hue = mix(hue, coral, smoothstep(0.55, 0.92, band));

    if (uIsDark > 0.5) {
      vec3 col = mix(base, hue * 0.82, clamp(rise * 0.78 + below * 0.34, 0.0, 1.0) * uGlow);
      col += mix(hue, cream, 0.68) * crest * 0.92 * uGlow;
      return col;
    }
    float alpha = clamp((rise * 0.26 + crest * 0.32) * uGlow, 0.0, 0.55);
    return mix(base, hue, alpha);
  }

  // Modo 2: Correntes Hextech diagonais com micro-partículas (LoL Queue)
  vec2 flow = vec2(-t * 0.42, t * 0.26);
  vec2 diag = vec2(auv.x * 0.78 + auv.y * 0.62, -auv.x * 0.62 + auv.y * 0.78);
  vec2 p = vec2(diag.x * 1.35, diag.y * 3.1) + flow;
  vec2 q = vec2(fbm(p), fbm(p + vec2(3.7, 8.1)));
  float streak = fbm(p + 2.6 * q + flow * 0.5);
  float caustic = pow(clamp(1.0 - abs(streak * 2.0 - 1.0), 0.0, 1.0), 4.0) * uDensity;
  float ribbon = smoothstep(0.32, 0.86, streak);

  vec2 cellUv = auv * 7.5 - flow * 1.8;
  vec2 cid = floor(cellUv);
  vec2 cf = fract(cellUv) - 0.5;
  vec2 j = vec2(hash21(cid), hash21(cid + 19.3)) - 0.5;
  float pDist = length(cf - j * 0.62);
  float spark = smoothstep(0.13, 0.0, pDist) * smoothstep(0.45, 0.95, hash21(cid + 7.1));

  vec3 streamCol = mix(violet, amber, smoothstep(0.2, 0.8, q.y));
  if (uIsDark > 0.5) {
    vec3 col = mix(base, streamCol * 0.52, ribbon * 0.75);
    col += mix(streamCol, coral, 0.45) * caustic * 0.78 * uGlow;
    col += cream * spark * 0.85 * uGlow;
    return col;
  }
  vec3 col = mix(base, streamCol, (ribbon * 0.16 + caustic * 0.24) * uGlow);
  return mix(col, amber, spark * 0.28 * uGlow);
}
`;

export const ETHEREAL_FLUID_FRAG_GL2 = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;
${ETHEREAL_FLUID_BODY}
void main() {
  fragColor = vec4(clamp(fluidColor(vUv), 0.0, 1.0), 1.0);
}
`;

export const ETHEREAL_FLUID_FRAG_GL1 = `
precision highp float;
varying vec2 vUv;
${ETHEREAL_FLUID_BODY}
void main() {
  gl_FragColor = vec4(clamp(fluidColor(vUv), 0.0, 1.0), 1.0);
}
`;

export interface EtherealFluidSceneController {
	readonly scene: GlassGpuBackdropScene;
	update(next: Partial<EtherealFluidConfig>): void;
	getConfig(): Required<EtherealFluidConfig>;
	getPhase(): number;
}

const FLUID_UNIFORMS = ['uResolution', 'uPhase', 'uIsDark', 'uMode', 'uDensity', 'uGlow'];

/**
 * Cria cena WebGL plugável de fluido etéreo com 3 modos (vapor, aurora e corrente).
 */
export function createEtherealFluidScene(
	initialConfig?: Partial<EtherealFluidConfig>
): EtherealFluidSceneController {
	let config = clampFluidConfig(initialConfig);
	let phase = 0;
	let glRef: AnyWebGLContext | null = null;
	let progGL2: CompiledProgram | null = null;
	let vaoGL2: WebGLVertexArrayObject | null = null;
	let progGL1: CompiledProgram | null = null;
	const listeners = new Set<() => void>();

	const resetResources = (gl: AnyWebGLContext | null, deleteGlObjects: boolean): void => {
		if (gl && deleteGlObjects && !gl.isContextLost()) {
			if (progGL2) gl.deleteProgram(progGL2.program);
			if (vaoGL2 && isWebGL2Context(gl)) gl.deleteVertexArray(vaoGL2);
			if (progGL1) gl.deleteProgram(progGL1.program);
		}
		glRef = null;
		progGL2 = null;
		vaoGL2 = null;
		progGL1 = null;
	};

	const initGL2 = (gl: WebGL2RenderingContext, quadBuffer: WebGLBuffer): boolean => {
		if (progGL2 && vaoGL2) return true;
		const compiled = linkProgram(
			gl,
			ETHEREAL_FLUID_VERT_GL2,
			ETHEREAL_FLUID_FRAG_GL2,
			FLUID_UNIFORMS
		);
		const vao = gl.createVertexArray();
		if (!compiled || !vao) {
			if (compiled) gl.deleteProgram(compiled.program);
			if (vao) gl.deleteVertexArray(vao);
			return false;
		}
		gl.bindVertexArray(vao);
		gl.bindBuffer(gl.ARRAY_BUFFER, quadBuffer);
		gl.enableVertexAttribArray(0);
		gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
		gl.bindVertexArray(null);
		progGL2 = compiled;
		vaoGL2 = vao;
		return true;
	};

	const scene: GlassGpuBackdropScene = {
		kind: 'gpu',
		id: 'ethereal-fluid',
		isAnimated(reducedMotion: boolean) {
			return !reducedMotion && !config.paused && config.speed > 0;
		},
		step(dtSeconds: number) {
			if (config.paused || config.speed <= 0) return;
			const safeDt = Math.min(0.05, Math.max(0, dtSeconds));
			phase += safeDt * config.speed;
		},
		renderWebGL(ctx: GlassGpuSceneContext): number {
			const { gl, isWebGL2, quadBuffer, fboW, fboH, theme } = ctx;
			if (glRef !== gl) resetResources(glRef, false);
			glRef = gl;

			const modeIdx = config.mode === 'vapor' ? 0 : config.mode === 'aurora' ? 1 : 2;
			const isDark = theme === 'dark' ? 1 : 0;

			let prog: CompiledProgram | null;
			if (isWebGL2 && initGL2(gl as WebGL2RenderingContext, quadBuffer)) {
				prog = progGL2;
			} else {
				if (!progGL1) {
					progGL1 = linkProgram(
						gl,
						ETHEREAL_FLUID_VERT_GL1,
						ETHEREAL_FLUID_FRAG_GL1,
						FLUID_UNIFORMS
					);
				}
				prog = progGL1;
			}
			if (!prog) return 0;

			gl.disable(gl.BLEND);
			gl.useProgram(prog.program);
			if (isWebGL2 && vaoGL2) {
				(gl as WebGL2RenderingContext).bindVertexArray(vaoGL2);
			} else {
				gl.bindBuffer(gl.ARRAY_BUFFER, quadBuffer);
				gl.enableVertexAttribArray(prog.aPosLoc);
				gl.vertexAttribPointer(prog.aPosLoc, 2, gl.FLOAT, false, 0, 0);
			}
			gl.uniform2f(prog.uniforms.uResolution, fboW, fboH);
			gl.uniform1f(prog.uniforms.uPhase, phase);
			gl.uniform1f(prog.uniforms.uIsDark, isDark);
			gl.uniform1f(prog.uniforms.uMode, modeIdx);
			gl.uniform1f(prog.uniforms.uDensity, config.density);
			gl.uniform1f(prog.uniforms.uGlow, config.glow);
			gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
			if (isWebGL2) (gl as WebGL2RenderingContext).bindVertexArray(null);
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
		update(next: Partial<EtherealFluidConfig>) {
			const updated = clampFluidConfig({ ...config, ...next });
			if (
				updated.mode === config.mode &&
				updated.density === config.density &&
				updated.speed === config.speed &&
				updated.glow === config.glow &&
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
