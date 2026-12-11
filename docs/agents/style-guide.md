# Diretrizes de Estilo e Identidade Visual

Sistema visual em **quadro negro e giz**, tipografia, tokens CSS de `src/routes/layout.css` e restrições de UI de **Leveling Out** (`ADR-001`).

---

## 1. Tipografia

- **`Playpen Sans` (`--font-title` / `font-title`):** Título principal, títulos de modais e código da sala no Lobby.
- **`Yusei Magic` (`--font-sub` / `font-sub`):** Subtítulos de seções/colunas e botões de ação em giz.
- **`Sniglet` (`--font-body` / `font-body`):** Textos corridos, placeholders, inputs, listas de jogadores, dicas e status.
- **`Fira Code` (`--font-code` / `font-code`):** Apoio monospace técnico quando aplicável.

---

## 2. Superfície Única e Tokens CSS (`src/routes/layout.css`)

Não há alternância Light/Dark (`data-theme` e prefixo Tailwind `dark:` são proibidos). Todos os tokens operam com `color-scheme: dark`:

- **Fundo e Camadas:**
  - `--bg-board: #1c1c1c` (`bg-board`): quadro negro principal.
  - `--bg-board-elevated: #242424` (`bg-board-elevated`): elevação sutil para dicas e menus.
  - `--bg-board-overlay: rgba(12, 12, 12, 0.58)` (`bg-board-overlay`): escurecimento de fundo para modais bloqueantes.
- **Giz e Contraste:**
  - `--chalk: #ffffff` (`text-chalk`): giz principal.
  - `--chalk-muted: rgba(255, 255, 255, 0.68)` (`text-chalk-muted`): contadores e estados secundários.
  - `--chalk-faint: rgba(255, 255, 255, 0.4)` (`text-chalk-faint`): placeholders e ações discretas.
  - `--chalk-line: rgba(255, 255, 255, 0.82)` (`border-chalk-line`): sublinhados, traços e divisórias.
  - `--chalk-danger: #fca5a5` (`text-chalk-danger`): alertas de validação e banimento.
- **Zonas de Pontuação e Equipes:**
  - `--zone-bullseye: #e9c46a`: faixa Na Mosca (`+4`).
  - `--zone-close: #84c79a`: faixa Muito Perto (`+3`).
  - `--zone-near: #7db4e0`: faixa Perto (`+2`).
  - `--team-pato: #7cc6d6`: destaque da equipe Pato.
  - `--team-ganso: #e6b89c`: destaque da equipe Ganso.
- **Acessibilidade Tátil:**
  - `--touch-target-min: 2.75rem` (`44px`).

---

## 3. Padrões de Interação Mobile-First

1. **Alvos Táteis (`>= 44px`):** Controles interativos mantêm área mínima de `44px x 44px` (`min-h-11 min-w-11` ou `.touch-target`).
2. **Responsividade sem Scroll Horizontal:** Layout base para `360px` (`grid-cols-1` empilhado) escalando em `md:` (`768px+`), com `min-height: 100dvh` e `overflow-x: clip`.
3. **Botão em Giz e Poeira:** Botões de ação não usam caixas preenchidas; no hover/focus exibem sublinhado animado da esquerda para a direita com partículas CSS `chalk-dust-fall`.
4. **Filtros SVG de Giz:** `#chalk-regular` e `#chalk-thin` são definidos em `src/lib/components/ChalkFilters.svelte` (montado em `src/routes/+layout.svelte` e `tests/sandbox/SandboxApp.svelte`). Proibido aplicar sobre `<body>`, `<canvas>`, elementos em rotação contínua ou textos pequenos (`text-xs`/`text-sm`).
5. **Cursor em Giz e Zero-CLS:** Em desktop (`hover: hover` e `pointer: fine`), `static/chalk.png` atua como cursor de giz inclusive sobre o `<canvas>`. Contadores usam `tabular-nums` e áreas reservadas para evitar deslocamento de layout.
6. **Movimento Reduzido:** Todas as animações respeitam `@media (prefers-reduced-motion: reduce)`.

---

## 4. Restrições Visuais Estritas

É proibido incluir no front-end e na documentação:

1. **Emojis:** Nenhum emoji em títulos, botões, status ou ilustrações.
2. **Cards Genéricos:** Sem contêineres decorativos em formato de card flutuante ou caixas preenchidas (salvo a moldura pontual `.chalkboard-frame` de modais bloqueantes).
3. **Travessões (`–`, `—`) e separadores com hífen:** Usar dois-pontos (`:`), barras (`/`) ou pontuação direta.
4. **Bullets Decorativos:** Sem caracteres como `●`, `○`, `•`, `▪`, `✓` nem círculos decorativos (`rounded-full` em indicadores).
5. **Legado Banido:** Sem `$lib/glass`, `.btn-soft-elevated`, `data-theme`, `dark:`, `Bagel Fat One`, `Capriola`, `SN Pro` ou `Mona Sans`.
