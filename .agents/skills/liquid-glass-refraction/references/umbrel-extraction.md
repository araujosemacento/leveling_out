# Extração do Efeito de Vidro ("Liquid Glass") em `getumbrel/umbrel/packages/ui`

## Visão Geral da Arquitetura Visual

O efeito de vidro refrativo visto na referência do [`getumbrel/umbrel`](https://github.com/getumbrel/umbrel/tree/master/packages/ui) (branch `master`) combina **três camadas distintas de materiais**:

1. **Lente refrativa física com SDF + Lei de Snell + aberração cromática RGB (`<Glass>`):** aplicada nos **3 widgets superiores** e no **Dock inferior**. Implementada com dois motores matematicamente equivalentes:
   - **Motor WebGL (`src/lib/glass-webgl.ts`):** fragment shader GLSL que amostra a textura do wallpaper (`<img>`/`<video>`). Ativo no Safari (pois Safari não suporta `backdrop-filter: url(#svg)`) e forçado nos widgets via `forceRefractionTarget`.
   - **Motor SVG `feDisplacementMap` (`src/components/ui/glass.tsx`):** gera um mapa de deslocamento em `<canvas>` (via blob URL) e aplica `backdrop-filter: url(#id)` sobre o conteúdo real atrás do elemento no Chromium.
2. **Células internas rebaixadas (*debossed glass*) em CSS puro (`glass-cell.ts` + `tailwind.config.ts`):** aplicadas em sub-células e trilhos de progresso sem `backdrop-filter` aninhado.
3. **Vidro fosco sem refração de lente (`umbrel-material` + `backdrop-blur`):** aplicado na pílula `Search ⌘K` (`dark-tooltip.tsx` -> `material.ts` -> `index.css`) e nos botões circulares laterais `<` e `>` (`paginator.tsx`).

---

## 1. Mapa de Arquivos (`getumbrel/umbrel`, branch `master`)

| Arquivo em `packages/ui/` | Linhas-chave | Papel |
| :--- | :--- | :--- |
| `src/components/ui/glass.tsx` | 16-42, 60-129, 176-455 | Componente `<Glass>`: detecção de suporte (`REFRACT`, `FROSTED`, `REDUCED`), gerador de mapa em `<canvas>` (`buildLensMap`), filtro SVG `<feDisplacementMap>` RGB, orquestração WebGL/frosted, `tint`, `shine` e `edgeBlur`. |
| `src/lib/glass-webgl.ts` | 19-100, 281-404 | Motor WebGL (`attachBackdropLens`): vertex/fragment shaders GLSL (SDF + Lei de Snell + dispersão RGB + blur 5-tap), mapeamento UV compatível com `object-fit: cover`, suporte a `<img>`/`<video>`, `IntersectionObserver` e recuperação de `webglcontextlost`. |
| `src/modules/widgets/shared/shared.tsx` | 12-34, 43-87 | `WidgetContainer`: instancia `<Glass>` com o preset dos 3 widgets, `useTilt` e `forceRefractionTarget` sobre `staticWallpaperImgRef`. |
| `src/modules/widgets/shared/widget-shell.tsx` | 31, 43-79 | `WidgetShell`: aplica `rounded-17 sm:rounded-20` sobre `WidgetContainer`. |
| `src/modules/widgets/shared/glass-cell.ts` | 17-20 | `glassCellClass` e `glassCellInteractiveClass`: células internas rebaixadas em CSS puro. |
| `src/modules/desktop/dock.tsx` | 161-165, 323-326 | `dockGlassProps` e `dockClass`: instancia `<Glass>` no Dock inferior. |
| `src/modules/desktop/desktop-misc.tsx` | 9, 62-78 | Pílula `Search ⌘K` usando `darkTooltipClass`. |
| `src/components/ui/dark-tooltip.tsx` | 3, 9-12 | `darkTooltipClass` compondo `materialSurfaceClasses.contextMenu`. |
| `src/components/ui/shared/material.ts` | 8-14 | Mapeamento das classes `.umbrel-material*`. |
| `src/index.css` | 305-322, 382-396, 1111-1201 | Tokens `--material-*` e receita `.umbrel-material` (com fallbacks para `prefers-reduced-transparency` e ausência de `backdrop-filter`). |
| `src/modules/desktop/app-grid/paginator.tsx` | 100-103 | Botões laterais `<` e `>` (`glassButtonCva`). |
| `src/components/ui/tilt.tsx` | 31-80 | `useTilt`: inclinação 3D com mola (`maxTiltDeg = 7`, `perspectivePx = 900`) composta sobre `<Glass>`. |
| `src/providers/wallpaper.tsx` | 114-118, 552-567 | Fornece `wallpaperImgRef` (imagem/vídeo) e `staticWallpaperImgRef` (`<img>` estática oculta usada pelos widgets). |
| `tailwind.config.ts` | 48-61, 84-119 | Tokens `border-hpx` (`0.5px`), `rounded-12`/`17`/`20`, `shadow-glass-button`, `shadow-glass-cell`, `shadow-glass-track`, `shadow-widget-drop`, `shadow-dock-drop`. |

---

## 2. Os Dois Motores de Refração

### 2.1. Matemática da Lente (SDF + Lei de Snell)

Idêntica em `glass.tsx:60-129` e `glass-webgl.ts:49-75`:

- Índice de refração: `IOR = 1.5`, `MAX_BEND = cos(asin(1 / 1.5))` (aproximadamente `0.745356`).
- Calcula o SDF de retângulo arredondado; apenas pixels na faixa da borda (`sdf < 0 && sdf > -bevel`) sofrem refração, mantendo o centro plano para preservar legibilidade.
- Curva de inclinação do domo convexo (`u = -sdf / bevel`, de `0` na borda a `1` no interior plano):

```ts
const slope = Math.pow(1 - u, 3) / Math.pow(1 - Math.pow(1 - u, 4), 0.75);
const thetaI = Math.atan(slope);
const bend = Math.sin(thetaI - Math.asin(Math.sin(thetaI) / 1.5)) / MAX_BEND;
```

- Dispersão cromática em 3 deslocamentos:
  - **R:** `scale * (1 + chroma)`
  - **G:** `scale`
  - **B:** `scale * (1 - chroma)`

### 2.2. Motor WebGL (`packages/ui/src/lib/glass-webgl.ts:26-100`)

Shaders GLSL exatos (ativos em Safari/Firefox e forçados nos widgets via `forceRefractionTarget`):

```glsl
// VERT (linhas 26-32)
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = vec2(aPos.x * 0.5 + 0.5, 0.5 - aPos.y * 0.5);
  gl_Position = vec4(aPos, 0.0, 1.0);
}
```

```glsl
// FRAG (linhas 34-100)
precision highp float;
varying vec2 vUv;
uniform sampler2D uTex;
uniform vec2 uSize;
uniform float uRadius;
uniform float uBevel;
uniform float uScale;
uniform float uChroma;
uniform float uSaturate;
uniform float uBrightness;
uniform float uBlur;
uniform vec2 uUvOff;
uniform vec2 uUvStep;

const float IOR = 1.5;

vec2 lensDisp(vec2 p) {
  vec2 hs = uSize * 0.5;
  vec2 c = p - hs;
  vec2 q = abs(c) - (hs - vec2(uRadius));
  vec2 o = max(q, vec2(0.0));
  float sdf = length(o) + min(max(q.x, q.y), 0.0) - uRadius;
  if (sdf > 0.0 || -sdf > uBevel) return vec2(0.0);
  vec2 n;
  if (q.x > 0.0 && q.y > 0.0) {
    n = (o / max(length(o), 1e-4)) * sign(c);
  } else if (q.x > q.y) {
    n = vec2(sign(c.x), 0.0);
  } else {
    n = vec2(0.0, sign(c.y));
  }
  float u = -sdf / uBevel;
  float maxBend = cos(asin(1.0 / IOR));
  float bend = 1.0;
  if (u > 1e-4) {
    float slope = pow(1.0 - u, 3.0) / pow(1.0 - pow(1.0 - u, 4.0), 0.75);
    float thetaI = atan(slope);
    bend = sin(thetaI - asin(sin(thetaI) / IOR)) / maxBend;
  }
  return n * bend;
}

vec3 sampleGlass(vec2 p) {
  vec2 d = lensDisp(p);
  vec3 col;
  col.r = texture2D(uTex, uUvOff + (p + d * uScale * (1.0 + uChroma)) * uUvStep).r;
  col.g = texture2D(uTex, uUvOff + (p + d * uScale) * uUvStep).g;
  col.b = texture2D(uTex, uUvOff + (p + d * uScale * (1.0 - uChroma)) * uUvStep).b;
  return col;
}

void main() {
  vec2 p = vUv * uSize;
  vec3 col = sampleGlass(p);
  if (uBlur > 0.0) {
    float b = uBlur * 0.8;
    col = (col * 2.0
      + sampleGlass(p + vec2(b, b))
      + sampleGlass(p + vec2(-b, b))
      + sampleGlass(p + vec2(b, -b))
      + sampleGlass(p + vec2(-b, -b))) / 6.0;
  }
  float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(vec3(l), col, uSaturate) * uBrightness;
  gl_FragColor = vec4(col, 1.0);
}
```

### 2.3. Motor SVG `feDisplacementMap` (`packages/ui/src/components/ui/glass.tsx:60-129, 344-452`)

Ativo quando `REFRACT && !forceRefractionTarget` (Chromium desktop, fora de iOS):

1. Gera o mapa em `<canvas>` 2x supersampled (calcula o quadrante superior esquerdo e espelha os outros 3): `R = 128 + dx * 127`, `G = 128 + dy * 127`, `B = (1 - u) * 255`.
2. Exporta via `canvas.toBlob` -> `URL.createObjectURL(blob)` (por compatibilidade com CSP `img-src * blob:` que bloqueia `data:`) e pré-decodifica em `new Image()` antes de trocar o `<filter>`.
3. Monta `<filter id={id} filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">` com `<feImage>`, 3 pares `<feDisplacementMap>` / `<feColorMatrix>` (canais R, G, B), 2 `<feBlend mode="screen">` e `<feGaussianBlur>` opcional mascarado pelo canal B quando `edgeBlur > 0`.
4. Aplica na camada de fundo:

```css
backdrop-filter: url("#<id>") blur(<blur>px) saturate(<saturate>) brightness(<brightness>);
```

No fallback sem lente refrativa, degrada para:

```css
backdrop-filter: blur(calc(<blur>px * 3)) saturate(<saturate>) brightness(<brightness>);
```

### 2.4. Pilha DOM do `<Glass>` (`glass.tsx:363-453`)

Host com `position: relative; isolation: isolate`:

1. `<canvas class="pointer-events-none absolute inset-0 -z-10 size-full rounded-[inherit]">` (modo WebGL; `opacity-0` até o primeiro frame).
2. `<div class="pointer-events-none absolute inset-0 -z-10 rounded-[inherit]">` com `backdropFilter` e `background: tint`.
3. `<div class="pointer-events-none absolute inset-0 -z-10 rounded-[inherit]">` para `edgeBlur` (fora do Chromium, mascarado por 4 `linear-gradient` nas bordas).
4. `<div class="pointer-events-none absolute inset-0 -z-10 rounded-[inherit] border-hpx border-white/10 shadow-glass-button">` (quando `shine={true}`, padrão).
5. `{children}` (conteúdo acima de `-z-10`).
6. `<svg width="0" height="0" class="pointer-events-none fixed"><filter .../></svg>` (modo Chromium `refractBackdrop`).

---

## 3. Receitas Visuais Exatas de Cada Elemento da Referência

### 3.1. Os 3 Widgets Superiores (*Files*, *Live Usage* Storage, *Live Usage* CPU/Memory/Storage)

Fonte: `shared.tsx:14,26,65-85`, `widget-shell.tsx:31`, `glass.tsx:395-400`, `tailwind.config.ts:58-59,86,92-93,96`.

- **Props `<Glass>`:** `bevel="18px"`, `edgeBlur={0}`, `blur={2.0}`, `scale={110}`, `chroma={0.35}`, `saturate={1.8}`, `brightness={0.82}`, `shine={true}`, `forceRefractionTarget={true}`.
- **Tint:**
  ```css
  background: linear-gradient(to bottom, rgb(255 255 255 / 0.08), rgb(12 14 18 / 0.24));
  ```
- **Camada `shine` (`border-hpx border-white/10 shadow-glass-button`):**
  ```css
  border: 0.5px solid rgb(255 255 255 / 0.10);
  box-shadow:
    1px 0px 0px 0px rgba(255, 255, 255, 0.04) inset,
    -1px 0px 0px 0px rgba(255, 255, 255, 0.04) inset,
    0px 1px 0px 0px rgba(255, 255, 255, 0.20) inset,
    0px 0.5px 0px 0px rgba(255, 255, 255, 0.10) inset;
  ```
- **Sombra externa e raio:**
  ```css
  box-shadow: 0px 10px 20px 0px rgba(0, 0, 0, 0.25); /* shadow-widget-drop */
  border-radius: 20px; /* 17px abaixo de 640px via WidgetShell */
  ```
- **Interação:** `hover:scale-105` + `useTilt({ maxTiltDeg: 7, perspectivePx: 900 })` (`tilt.tsx:33`).

### 3.2. Células Internas dos Widgets e Trilho de Progresso

Fonte: `glass-cell.ts:17-20`, `tailwind.config.ts:111,114-115`.

```css
/* Células: Downloads/Documents/Photos/Videos e CPU/Memory/Storage */
background: linear-gradient(to bottom, rgb(255 255 255 / 0.03), rgb(255 255 255 / 0.09));
box-shadow:
  0px 2px 3px -1px rgba(0, 0, 0, 0.22) inset,
  0px -1px 0px 0px rgba(255, 255, 255, 0.09) inset;
/* Interativas: hover:brightness-125 active:brightness-95 */
```

```css
/* Trilho da barra de progresso (Storage): shadow-glass-track */
box-shadow:
  0px 1px 1.5px 0px rgba(0, 0, 0, 0.22) inset,
  0px -0.5px 0px 0px rgba(255, 255, 255, 0.07) inset;
```

### 3.3. Dock Inferior

Fonte: `dock.tsx:161-165,323-325`, `tailwind.config.ts:95`.

- **Props `<Glass>`:** `blur={1.5}`, `saturate={1.4}`, `brightness={0.9}`, `scale={70}`, `chroma={0.24}`, `bevel={1.0}`, `shine={true}`, sem `tint`.
- **Sombra externa e raio:**
  ```css
  box-shadow: 0px 4.04029px 24.24174px 0px rgba(0, 0, 0, 0.56); /* shadow-dock-drop */
  border-radius: 16px; /* rounded-2xl */
  ```

### 3.4. Pílula `Search ⌘K`

Fonte: `desktop-misc.tsx:62-70`, `dark-tooltip.tsx:9-12`, `material.ts:9`, `index.css:305-317,382-396`.

```css
border-radius: 9999px;
background-color: rgb(0 0 0 / 0.4);
background-clip: padding-box;
backdrop-filter: blur(20px) saturate(120%) brightness(85%);
-webkit-backdrop-filter: blur(20px) saturate(120%) brightness(85%);
border: 0.5px solid rgb(255 255 255 / 0.1);
box-shadow:
  1px 0 0 rgb(255 255 255 / 0.06) inset,
  -1px 0 0 rgb(255 255 255 / 0.06) inset,
  0 1px 0 rgb(255 255 255 / 0.2) inset,
  0 0.5px 0 rgb(255 255 255 / 0.1) inset,
  0 14px 34px rgb(0 0 0 / 0.5);
```

### 3.5. Botões Laterais `<` e `>` (`paginator.tsx:100-103`)

```css
width: 40px;
height: 40px;
border-radius: 9999px;
background-color: rgb(255 255 255 / 0.05);
backdrop-filter: blur(4px);
box-shadow:
  1px 0px 0px 0px rgba(255, 255, 255, 0.04) inset,
  -1px 0px 0px 0px rgba(255, 255, 255, 0.04) inset,
  0px 1px 0px 0px rgba(255, 255, 255, 0.20) inset,
  0px 0.5px 0px 0px rgba(255, 255, 255, 0.10) inset;
```

---

## 4. Matriz de Adaptação e Orçamento de Performance para `leveling_out`

| Dimensão | Umbrel (Referência) | Adaptação `leveling_out` (Single-Context WebGL) | Justificativa |
| :--- | :--- | :--- | :--- |
| **Motor primário** | WebGL por widget (`glass-webgl.ts`) + SVG | **1 único contexto WebGL compartilhado** (`LiquidGlassWebGLRenderer`) + fallback Ótica CSS | Preserva a fidelidade ótica exata do shader GLSL (Safari/Firefox/Chromium) sem estourar o limite de 8 a 16 contextos WebGL por página. |
| **Armadilhas do SVG `feDisplacementMap`** | Mapa 8-bit por instância | Evitado como motor principal | Filtros SVG com `filterUnits="userSpaceOnUse"` fixo causam costuras de corte entre painéis de tamanhos diferentes, banding de 8 bits, bordas lavadas no tema claro (`feBlend screen`) e não funcionam no Safari/Firefox. |
| **Qualidade e ALU GLSL** | `9x` cálculo de Snell + `27` fetches no interior sem AA | `MAX_BEND` constante, **`1x lensDisp()`**, **fast-path 1 fetch** no interior plano, `smoothstep` SDF e rim Fresnel | Reduz ~89% da trigonometria por pixel e ~65% dos fetches no interior, sem serrilhado nas quinas em Light (`#faf4eb`) e Dark (`#140e05`). |
| **Hotpath e Arrasto** | Sem cache de rect base; pausa indevida em controles irmãos | `setSurfaceOffset` (0 reflows no drag), `IntersectionObserver` + `visibilitychange`, **sem** desligar WebGL ao arrastar sliders irmãos | Mantém vidro 100% contínuo (sem flicker), 0% GPU ociosa fora de tela e `0` `getBoundingClientRect()` durante `pointermove`. |
| **Composição** | Hook imperativo por componente | Primitivos Svelte 5 `<GlassStage>` + `<GlassSurface preset="hud|panel|dock|pill">` sem `backdrop-filter` em rótulos estáticos | Zera readbacks extras do compositor e isola os parâmetros por papel de UI. |
| **Fronteira de material** | Widgets em cards flutuantes | HUD, barra de controle/dock, lente de inspeção e células rebaixadas; preserva `.btn-soft-elevated` e `SpectrumCard.svelte` opaco (`rounded-none`) | Cumpre `AGENTS.md` (sem cards genéricos decorativos, sem emojis, sem travessões ou bullets circulares). |
| **Orçamento alvo** | 1 contexto por widget + React | **1 contexto WebGL compartilhado**, `< 4 KB` gzipped JS+CSS, `0` deps extras, `INP <= 50ms`, `CLS = 0.00` | Alta fidelidade ótica em todos os navegadores com orçamento de produção controlado. |
