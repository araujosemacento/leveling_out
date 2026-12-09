# Diretrizes de Estilo e Identidade Visual

Este documento detalha o sistema de design minimalista em **quadro negro e giz**, a tipografia oficial, os tokens de cor mobile-first em `src/routes/layout.css` e as restrições visuais estritas do projeto **Leveling Out** (conforme `ADR-001`).

---

## 1. Taxonomia Tipográfica Oficial

O projeto adota uma convenção direta de três famílias manuscritas/orgânicas em giz, mais apoio monospace técnico:

- **`Playpen Sans` (`--font-title` / `font-title`):** Título principal (`Leveling out`), título de modais (`Sala cheia`) e identificador da sala no Lobby.
- **`Yusei Magic` (`--font-sub` / `font-sub`):** Subtítulos de seções/colunas (`Pato`, `Aleatório`, `Ganso`) e rótulos de botões de ação em giz (`Jogar`, `Iniciar`, `Voltar`).
- **`Sniglet` (`--font-body` / `font-body`):** Textos corridos, placeholders e valores de inputs (`Sala`, `Usuário`), listas de jogadores, tooltips da `Dica de Ação` e avisos de status.
- **`Fira Code` (`--font-code` / `font-code`):** Apoio técnico monospace para exibição de códigos de sala quando aplicável.

---

## 2. Superfície Única de Quadro Negro e Tokens CSS

Não há alternância entre tema claro e tema escuro (`data-theme` e prefixo Tailwind `dark:` são proibidos). Todos os tokens vivem em `src/routes/layout.css` com `color-scheme: dark`:

- **Fundo e Camadas:**
  - `--bg-board: #1c1c1c` (`bg-board`): quadro negro principal.
  - `--bg-board-elevated: #242424` (`bg-board-elevated`): elevação sutil para balões de dica ou menus contextuais.
  - `--bg-board-overlay: rgba(12, 12, 12, 0.86)` (`bg-board-overlay`): escurecimento de fundo para modais bloqueantes.
- **Giz e Contraste:**
  - `--chalk: #ffffff` (`text-chalk`): giz principal (títulos, ações, nomes ativos).
  - `--chalk-muted: rgba(255, 255, 255, 0.68)` (`text-chalk-muted`): contadores, descrições secundárias e estados de espera.
  - `--chalk-faint: rgba(255, 255, 255, 0.4)` (`text-chalk-faint`): placeholders de inputs e ações discretas (`+ Entrar`, `+ Sortear`).
  - `--chalk-line: rgba(255, 255, 255, 0.82)` (`border-chalk-line`): sublinhados de inputs, traços de cabeçalho e divisórias entre colunas.
  - `--chalk-danger: #fca5a5` (`text-chalk-danger`): alertas de validação e moderação destrutiva (banimento).

---

## 3. Padrões de Interação Mobile-First

1. **Alvos Táteis (`>= 44px`):** Todos os controles interativos (`<button>`, links de ação e gatilhos de dica/moderação) devem manter área clicável mínima de `44px x 44px` (`min-h-11 min-w-11` ou `.touch-target`).
2. **Responsividade Sem Scroll Horizontal:** Layout pensado primeiro para `360px` (`grid-cols-1` empilhado, espaçamentos fluidos) escalando para multi-colunas em `md:` (`768px+`), protegido por `min-height: 100dvh` e `overflow-x: clip`.
3. **Botão em Giz sem Caixa e Poeira de Giz:** Ações principais não usam fundo preenchido nem bordas arredondadas flutuantes; o estado hover/focus destaca um sublinhado em giz animado da esquerda para a direita acompanhado de micropartículas CSS de poeira de giz (`chalk-dust-fall`), também acionadas na digitação em `ChalkInput`.
4. **Texturas de Giz (`Chalk Regular` e `Chalk Thin`):** Filtros SVG globais em `src/routes/+layout.svelte` (`#chalk-regular` para títulos, botões, divisórias e ícones; `#chalk-thin` para subtítulos e placares `>= 16px`). Proibido aplicar sobre `<body>`, `<canvas>`, grupos em rotação 60fps ou textos pequenos (`text-xs`/`text-sm`).
5. **Cursor de Giz e Estabilidade Zero-CLS:** Em dispositivos desktop (`hover: hover` e `pointer: fine`), `static/chalk.png` atua como cursor de giz inclusive sobre o `<canvas>` da balança. Contadores usam `tabular-nums` com largura fixa e notificações/votos preservam slots reservados para evitar deslocamentos de layout e manter todas as telas centradas em Full HD sem scroll vertical.
6. **Acessibilidade de Movimento:** Toda animação decorativa (sublinhado de hover, poeira de giz, cursor piscante, gravidade do desenho na balança, batida de PPT) respeita `@media (prefers-reduced-motion: reduce)`.

---

## 4. Restrições Visuais Estritas

É **expressamente proibido** incluir no front-end:

1. **Emojis:** Nenhuma utilização de emojis em títulos, botões, feedbacks, status ou ilustrações.
2. **Cards Genéricos:** Não utilizar contêineres decorativos padronizados no formato de card flutuante ou caixas preenchidas.
3. **Travessões (`–`, `—`) e suas variações:** Proibido o uso de travessões ou hífen como separador de títulos e textos de interface. Utilizar dois-pontos (`:`), barras (`/`) ou fluxo textual contínuo.
4. **Bullet Points e Indicadores Circulares:** Proibido o uso de caracteres como "●", "○", "•", "▪", "✓", bem como círculos decorativos (`rounded-full` em spans de status ou pings de presença).
5. **Resíduos de Design Legado:** Proibido reintroduzir WebGL2 Liquid Glass (`$lib/glass`), `.btn-soft-elevated`, `data-theme`, `dark:` ou as fontes aposentadas (`Bagel Fat One`, `Capriola`, `SN Pro`, `Mona Sans`).
