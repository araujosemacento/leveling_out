export const BACKDROP_VERT_GL2 = `#version 300 es
layout(location = 0) in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos;
  gl_Position = vec4(aPos.x * 2.0 - 1.0, 1.0 - aPos.y * 2.0, 0.0, 1.0);
}
`;

export const BACKDROP_FRAG_GL2 = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uTex;
out vec4 fragColor;
void main() {
  fragColor = texture(uTex, vUv);
}
`;

export const KAWASE_VERT_GL2 = `#version 300 es
layout(location = 0) in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos;
  gl_Position = vec4(aPos.x * 2.0 - 1.0, aPos.y * 2.0 - 1.0, 0.0, 1.0);
}
`;

export const KAWASE_DOWN_FRAG_GL2 = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uTex;
uniform vec2 uHalfPixel;
uniform float uOffset;
out vec4 fragColor;
void main() {
  vec2 off = uHalfPixel * uOffset;
  vec3 sum = texture(uTex, vUv).rgb * 4.0;
  sum += texture(uTex, clamp(vUv - off, vec2(0.001), vec2(0.999))).rgb;
  sum += texture(uTex, clamp(vUv + off, vec2(0.001), vec2(0.999))).rgb;
  sum += texture(uTex, clamp(vUv + vec2(off.x, -off.y), vec2(0.001), vec2(0.999))).rgb;
  sum += texture(uTex, clamp(vUv - vec2(off.x, -off.y), vec2(0.001), vec2(0.999))).rgb;
  fragColor = vec4(sum * 0.125, 1.0);
}
`;

export const KAWASE_UP_FRAG_GL2 = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uTex;
uniform vec2 uHalfPixel;
uniform float uOffset;
out vec4 fragColor;
void main() {
  vec2 off = uHalfPixel * uOffset;
  vec3 sum =
    texture(uTex, clamp(vUv + vec2(-off.x * 2.0, 0.0), vec2(0.001), vec2(0.999))).rgb +
    texture(uTex, clamp(vUv + vec2(off.x * 2.0, 0.0), vec2(0.001), vec2(0.999))).rgb +
    texture(uTex, clamp(vUv + vec2(0.0, off.y * 2.0), vec2(0.001), vec2(0.999))).rgb +
    texture(uTex, clamp(vUv + vec2(0.0, -off.y * 2.0), vec2(0.001), vec2(0.999))).rgb;
  sum += (
    texture(uTex, clamp(vUv + vec2(-off.x, off.y), vec2(0.001), vec2(0.999))).rgb +
    texture(uTex, clamp(vUv + vec2(off.x, off.y), vec2(0.001), vec2(0.999))).rgb +
    texture(uTex, clamp(vUv + vec2(off.x, -off.y), vec2(0.001), vec2(0.999))).rgb +
    texture(uTex, clamp(vUv + vec2(-off.x, -off.y), vec2(0.001), vec2(0.999))).rgb
  ) * 2.0;
  fragColor = vec4(sum / 12.0, 1.0);
}
`;

export const GLASS_VERT_GL2 = `#version 300 es
layout(location = 0) in vec2 aPos;
layout(location = 1) in vec4 aRect;
layout(location = 2) in vec4 aMetrics;
layout(location = 3) in vec4 aOptics;
layout(location = 4) in vec4 aTintTop;
layout(location = 5) in vec4 aTintBottom;

out vec2 vLocalUv;
out vec2 vStageUv;
flat out vec4 vMetrics;
flat out vec4 vOptics;
flat out vec4 vTintTop;
flat out vec4 vTintBottom;

void main() {
  vec2 stageUv = aRect.xy + aPos * aRect.zw;
  vLocalUv = aPos;
  vStageUv = stageUv;
  vMetrics = aMetrics;
  vOptics = aOptics;
  vTintTop = aTintTop;
  vTintBottom = aTintBottom;
  gl_Position = vec4(stageUv.x * 2.0 - 1.0, 1.0 - stageUv.y * 2.0, 0.0, 1.0);
}
`;

export const GLASS_FRAG_GL2 = `#version 300 es
precision highp float;
in vec2 vLocalUv;
in vec2 vStageUv;
flat in vec4 vMetrics;
flat in vec4 vOptics;
flat in vec4 vTintTop;
flat in vec4 vTintBottom;

uniform sampler2D uTex;
uniform sampler2D uBlurTex;
uniform sampler2D uSnellLut;
uniform vec2 uInvStageSize;
uniform float uSaturate;
uniform float uBrightness;
uniform vec4 uRimColor;
uniform float uHasBlurTex;

out vec4 fragColor;

float roundedRectSdf(vec2 p, vec2 size, float radius) {
  vec2 hs = size * 0.5;
  vec2 c = p - hs;
  vec2 q = abs(c) - (hs - vec2(radius));
  vec2 o = max(q, vec2(0.0));
  return length(o) + min(max(q.x, q.y), 0.0) - radius;
}

vec2 lensDisp(vec2 p, vec2 size, float radius, float bevel, float sdf) {
  if (sdf > 0.0 || -sdf > bevel) return vec2(0.0);
  vec2 hs = size * 0.5;
  vec2 c = p - hs;
  vec2 q = abs(c) - (hs - vec2(radius));
  vec2 o = max(q, vec2(0.0));
  vec2 n;
  if (q.x > 0.0 && q.y > 0.0) {
    n = (o / max(length(o), 1e-4)) * sign(c);
  } else if (q.x > q.y) {
    n = vec2(sign(c.x), 0.0);
  } else {
    n = vec2(0.0, sign(c.y));
  }
  float u = clamp(-sdf / max(bevel, 1e-3), 0.0, 1.0);
  float lutU = (u * 127.0 + 0.5) / 128.0;
  float bend = texture(uSnellLut, vec2(lutU, 0.5)).r;
  return n * bend;
}

vec3 sampleScene(vec2 uv, float blurMix) {
  if (blurMix <= 0.001) return texture(uTex, uv).rgb;
  if (blurMix >= 0.999) return texture(uBlurTex, uv).rgb;
  return mix(texture(uTex, uv).rgb, texture(uBlurTex, uv).rgb, blurMix);
}

vec3 sampleRefracted(vec2 uvBase, vec2 disp, float scale, float chroma, float blurMix, bool isBevel) {
  if (!isBevel) {
    return sampleScene(clamp(uvBase, vec2(0.001), vec2(0.999)), blurMix);
  }
  vec2 rUv = clamp(uvBase + (disp * scale * (1.0 + chroma)) * uInvStageSize, vec2(0.001), vec2(0.999));
  vec2 gUv = clamp(uvBase + (disp * scale) * uInvStageSize, vec2(0.001), vec2(0.999));
  vec2 bUv = clamp(uvBase + (disp * scale * (1.0 - chroma)) * uInvStageSize, vec2(0.001), vec2(0.999));
  return vec3(
    sampleScene(rUv, blurMix).r,
    sampleScene(gUv, blurMix).g,
    sampleScene(bUv, blurMix).b
  );
}

void main() {
  vec2 size = vMetrics.xy;
  float r = min(vMetrics.z, min(size.x, size.y) * 0.5);
  float bevel = vMetrics.w;
  float scale = vOptics.x;
  float chroma = vOptics.y;
  float blur = vOptics.z;

  vec2 p = vLocalUv * size;
  float sdf = roundedRectSdf(p, size, r);
  float alpha = 1.0 - smoothstep(-0.85, 0.85, sdf);
  if (alpha <= 0.002) discard;

  vec2 disp = lensDisp(p, size, r, bevel, sdf);
  bool isBevel = dot(disp, disp) > 1e-6;

  float blurMix = uHasBlurTex > 0.5 ? smoothstep(0.0, 1.5, blur) : 0.0;
  vec3 col = sampleRefracted(vStageUv, disp, scale, chroma, blurMix, isBevel);

  float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(vec3(lum), col, uSaturate) * uBrightness;

  vec4 tint = mix(vTintTop, vTintBottom, clamp(vLocalUv.y, 0.0, 1.0));
  col = mix(col, tint.rgb, tint.a);

  float rimBand = 1.0 - smoothstep(0.0, max(2.2, bevel * 0.22), -sdf);
  float directionalSpec = 0.65 + 0.35 * (1.0 - vLocalUv.y);
  col += uRimColor.rgb * (rimBand * uRimColor.a * directionalSpec);

  fragColor = vec4(clamp(col, 0.0, 1.0), alpha);
}
`;

export const BACKDROP_VERT_GL1 = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos;
  gl_Position = vec4(aPos.x * 2.0 - 1.0, 1.0 - aPos.y * 2.0, 0.0, 1.0);
}
`;

export const BACKDROP_FRAG_GL1 = `
precision highp float;
varying vec2 vUv;
uniform sampler2D uTex;
void main() {
  gl_FragColor = texture2D(uTex, vUv);
}
`;

export const GLASS_VERT_GL1 = `
attribute vec2 aPos;
uniform vec4 uRect;
varying vec2 vLocalUv;
varying vec2 vStageUv;
void main() {
  vec2 stageUv = uRect.xy + aPos * uRect.zw;
  vLocalUv = aPos;
  vStageUv = stageUv;
  gl_Position = vec4(stageUv.x * 2.0 - 1.0, 1.0 - stageUv.y * 2.0, 0.0, 1.0);
}
`;

export const GLASS_FRAG_GL1 = `
precision highp float;
varying vec2 vLocalUv;
varying vec2 vStageUv;

uniform sampler2D uTex;
uniform sampler2D uSnellLut;
uniform vec2 uSize;
uniform vec2 uInvStageSize;
uniform float uRadius;
uniform float uBevel;
uniform float uScale;
uniform float uChroma;
uniform float uSaturate;
uniform float uBrightness;
uniform float uBlur;
uniform vec4 uTintTop;
uniform vec4 uTintBottom;
uniform vec4 uRimColor;

float roundedRectSdf(vec2 p, vec2 size, float radius) {
  vec2 hs = size * 0.5;
  vec2 c = p - hs;
  vec2 q = abs(c) - (hs - vec2(radius));
  vec2 o = max(q, vec2(0.0));
  return length(o) + min(max(q.x, q.y), 0.0) - radius;
}

vec2 lensDisp(vec2 p, float radius, float sdf) {
  if (sdf > 0.0 || -sdf > uBevel) return vec2(0.0);
  vec2 hs = uSize * 0.5;
  vec2 c = p - hs;
  vec2 q = abs(c) - (hs - vec2(radius));
  vec2 o = max(q, vec2(0.0));
  vec2 n;
  if (q.x > 0.0 && q.y > 0.0) {
    n = (o / max(length(o), 1e-4)) * sign(c);
  } else if (q.x > q.y) {
    n = vec2(sign(c.x), 0.0);
  } else {
    n = vec2(0.0, sign(c.y));
  }
  float u = clamp(-sdf / max(uBevel, 1e-3), 0.0, 1.0);
  float lutU = (u * 127.0 + 0.5) / 128.0;
  float bend = texture2D(uSnellLut, vec2(lutU, 0.5)).r;
  return n * bend;
}

vec3 sampleRefracted(vec2 uvBase, vec2 disp, bool isBevel) {
  if (!isBevel) {
    return texture2D(uTex, clamp(uvBase, vec2(0.001), vec2(0.999))).rgb;
  }
  vec2 rUv = clamp(uvBase + (disp * uScale * (1.0 + uChroma)) * uInvStageSize, vec2(0.001), vec2(0.999));
  vec2 gUv = clamp(uvBase + (disp * uScale) * uInvStageSize, vec2(0.001), vec2(0.999));
  vec2 bUv = clamp(uvBase + (disp * uScale * (1.0 - uChroma)) * uInvStageSize, vec2(0.001), vec2(0.999));
  return vec3(
    texture2D(uTex, rUv).r,
    texture2D(uTex, gUv).g,
    texture2D(uTex, bUv).b
  );
}

void main() {
  vec2 p = vLocalUv * uSize;
  float r = min(uRadius, min(uSize.x, uSize.y) * 0.5);
  float sdf = roundedRectSdf(p, uSize, r);
  float alpha = 1.0 - smoothstep(-0.85, 0.85, sdf);
  if (alpha <= 0.002) discard;

  vec2 disp = lensDisp(p, r, sdf);
  bool isBevel = dot(disp, disp) > 1e-6;

  vec3 col = sampleRefracted(vStageUv, disp, isBevel);
  if (uBlur > 0.01) {
    float b = uBlur * 0.85;
    vec2 stepDiag1 = vec2(b, b) * uInvStageSize;
    vec2 stepDiag2 = vec2(b, -b) * uInvStageSize;
    col = (
      col * 2.0 +
      sampleRefracted(vStageUv + stepDiag1, disp, isBevel) +
      sampleRefracted(vStageUv - stepDiag1, disp, isBevel) +
      sampleRefracted(vStageUv + stepDiag2, disp, isBevel) +
      sampleRefracted(vStageUv - stepDiag2, disp, isBevel)
    ) / 6.0;
  }

  float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(vec3(lum), col, uSaturate) * uBrightness;

  vec4 tint = mix(uTintTop, uTintBottom, clamp(vLocalUv.y, 0.0, 1.0));
  col = mix(col, tint.rgb, tint.a);

  float rimBand = 1.0 - smoothstep(0.0, max(2.2, uBevel * 0.22), -sdf);
  float directionalSpec = 0.65 + 0.35 * (1.0 - vLocalUv.y);
  col += uRimColor.rgb * (rimBand * uRimColor.a * directionalSpec);

  gl_FragColor = vec4(clamp(col, 0.0, 1.0), alpha);
}
`;
