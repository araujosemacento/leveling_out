export const BACKDROP_VERTEX_SHADER = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos;
  gl_Position = vec4(aPos.x * 2.0 - 1.0, 1.0 - aPos.y * 2.0, 0.0, 1.0);
}
`;

export const FBO_QUAD_VERTEX_SHADER = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos;
  gl_Position = vec4(aPos.x * 2.0 - 1.0, aPos.y * 2.0 - 1.0, 0.0, 1.0);
}
`;

export const BACKDROP_FRAGMENT_SHADER = `
precision highp float;
varying vec2 vUv;
uniform sampler2D uTex;
void main() {
  gl_FragColor = texture2D(uTex, vUv);
}
`;

export const BUBBLES_FRAGMENT_SHADER = `
precision highp float;
varying vec2 vUv;

uniform vec2 uStageSize;
uniform float uTime;
uniform float uBubbleCount;
uniform float uBubbleSpeed;
uniform float uIsDark;

float hash11(float p) {
  p = fract(p * 0.1031);
  p *= p + 33.33;
  p *= p + p;
  return fract(p);
}

void main() {
  vec2 p = vUv * uStageSize;

  // Fundo base quente do Leveling Out (Light #faf4eb / Dark #140e05)
  vec3 lightTop = vec3(0.992, 0.968, 0.935);
  vec3 lightBot = vec3(0.955, 0.914, 0.855);
  vec3 darkTop = vec3(0.115, 0.082, 0.038);
  vec3 darkBot = vec3(0.068, 0.046, 0.018);
  vec3 bg = mix(mix(lightTop, lightBot, vUv.y), mix(darkTop, darkBot, vUv.y), uIsDark);

  // Suave brilho ambiente das cores de equipe ao fundo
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
    float cycleSpeed = (uBubbleSpeed * speedFactor * 68.0) / travelH;
    float progress = fract(h3 + uTime * cycleSpeed);

    // Sobe da base (stageH + radius) até o topo (-radius)
    float cy = (stageH + radius * 1.2) - progress * travelH;
    float swayAmp = mix(8.0, 26.0, h4);
    float swayFreq = mix(0.6, 1.5, h2);
    float cx = mix(radius + 8.0, stageW - radius - 8.0, h4) + sin(uTime * swayFreq + fi * 1.7) * swayAmp;

    vec2 delta = p - vec2(cx, cy);
    float dist = length(delta);
    if (dist > radius + 2.0) continue;

    float edgeAlpha = 1.0 - smoothstep(radius - 1.4, radius + 0.6, dist);
    float normR = clamp(dist / max(radius, 1.0), 0.0, 1.0);

    // Cor da bolha alternando entre Primary, Accent e Secondary
    vec3 bubbleHue = primaryCol;
    if (h3 > 0.66) {
      bubbleHue = accentCol;
    } else if (h3 > 0.33) {
      bubbleHue = secondaryCol;
    }

    // Corpo translúcido + anel Fresnel + reflexo especular superior esquerdo
    float bodyMix = mix(0.16, 0.32, normR * normR) * mix(0.85, 1.0, uIsDark);
    float rim = smoothstep(0.62, 0.96, normR) * (1.0 - smoothstep(0.96, 1.0, normR));

    vec2 specOffset = delta / max(radius, 1.0) - vec2(-0.34, -0.36);
    float spec = exp(-dot(specOffset, specOffset) * 14.0);
    vec3 specColor = mix(vec3(1.0, 0.99, 0.96), vec3(1.0, 0.95, 0.88), uIsDark);

    vec3 bubbleCol = mix(bg, bubbleHue, bodyMix);
    bubbleCol += bubbleHue * (rim * mix(0.45, 0.65, uIsDark));
    bubbleCol += specColor * (spec * mix(0.62, 0.48, uIsDark) + rim * 0.24);

    bg = mix(bg, bubbleCol, edgeAlpha);
  }

  gl_FragColor = vec4(clamp(bg, 0.0, 1.0), 1.0);
}
`;

export const GLASS_VERTEX_SHADER = `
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

export const GLASS_FRAGMENT_SHADER = `
precision highp float;
varying vec2 vLocalUv;
varying vec2 vStageUv;

uniform sampler2D uTex;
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

const float IOR = 1.5;
const float MAX_BEND = 0.7453559925;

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
  float bend = 1.0;
  if (u > 1e-4) {
    float oneMinusU = 1.0 - u;
    float inner = max(1e-5, 1.0 - pow(oneMinusU, 4.0));
    float slope = pow(oneMinusU, 3.0) / pow(inner, 0.75);
    float thetaI = atan(slope);
    bend = sin(thetaI - asin(min(1.0, sin(thetaI) / IOR))) / MAX_BEND;
  }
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
