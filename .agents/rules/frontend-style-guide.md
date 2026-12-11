# Diretrizes Estritas de Front-end e Estilo Visual

## 1. Superfície Única em Quadro Negro e Giz (`src/routes/layout.css`)

Não há alternância Light/Dark (`data-theme` e prefixo Tailwind `dark:` são proibidos). O tema único usa `color-scheme: dark`:

- **Fundo e Camadas:** `--bg-board: #1c1c1c`, `--bg-board-elevated: #242424`, `--bg-board-overlay: rgba(12, 12, 12, 0.58)`.
- **Giz e Contraste:** `--chalk: #ffffff`, `--chalk-muted: rgba(255, 255, 255, 0.68)`, `--chalk-faint: rgba(255, 255, 255, 0.4)`, `--chalk-line: rgba(255, 255, 255, 0.82)`, `--chalk-danger: #fca5a5`.
- **Zonas e Equipes:** `--zone-bullseye: #e9c46a`, `--zone-close: #84c79a`, `--zone-near: #7db4e0`, `--team-pato: #7cc6d6`, `--team-ganso: #e6b89c`.
- **Alvos Táteis:** `--touch-target-min: 2.75rem` (`>= 44px`).

## 2. Tipografia Oficial

- **`Playpen Sans` (`--font-title` / `font-title`):** Título principal, títulos de modais e código da sala.
- **`Yusei Magic` (`--font-sub` / `font-sub`):** Subtítulos de seções/colunas e botões de ação em giz.
- **`Sniglet` (`--font-body` / `font-body`):** Textos corridos, placeholders, inputs, listas de jogadores, dicas e status.
- **`Fira Code` (`--font-code` / `font-code`):** Apoio monospace técnico quando aplicável.

## 3. Padrões de Interação, Filtros e Orçamento

1. **Botões em Giz sem Caixa:** Ações usam `ChalkButton` / `.chalk-action` com sublinhado animado da esquerda para a direita no hover/focus e micropartículas CSS (`chalk-dust-fall`), sem fundos preenchidos nem bordas flutuantes.
2. **Filtros SVG de Giz:** `#chalk-regular` e `#chalk-thin` estão definidos em `src/lib/components/ChalkFilters.svelte` (montado em `src/routes/+layout.svelte` e `tests/sandbox/SandboxApp.svelte`). Nunca aplicar sobre `<body>`, `<canvas>`, elementos em rotação contínua ou textos pequenos (`text-xs`/`text-sm`).
3. **Mobile-First e Zero-CLS:** Base para `360px` (`min-h-dvh`, `overflow-x: clip`, alvos `>= 44px`), contadores `tabular-nums`, cursor `static/chalk.png` no desktop e respeito estrito a `@media (prefers-reduced-motion: reduce)`.
4. **Tetos Estritos (`CONSTRAINTS.md`):** Componentes `<= 300` linhas, rotas Svelte `<= 350` linhas e bundle estático `<= 95 KB` gzip (`Bun.gzipSync`).

## 4. Proibições Estritas de Front-end

1. **Emojis:** Proibido em títulos, botões, feedbacks, status ou canvas.
2. **Cards Genéricos:** Sem contêineres decorativos em formato de cartão flutuante ou caixas preenchidas (salvo a moldura pontual `.chalkboard-frame` em modais bloqueantes).
3. **Travessões (`–`, `—`) e separadores com hífen:** Usar dois-pontos (`:`), barras (`/`) ou pontuação direta.
4. **Bullets e Indicadores Circulares:** Proibido usar `●`, `○`, `•`, `▪`, `✓` ou círculos decorativos (`rounded-full` em pings/status).
5. **Resíduos Legados Banidos:** Proibido reintroduzir `$lib/glass`, `.btn-soft-elevated`, `data-theme`, `dark:`, `Bagel Fat One`, `Capriola`, `SN Pro` ou `Mona Sans`.
