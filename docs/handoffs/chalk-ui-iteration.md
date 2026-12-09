# Handoff de Sessão: Implementação Visual Quadro Negro e Giz (Iteração 2)

Este documento define a fronteira de reinício para o próximo chat implementar as telas já desenhadas no Figma sobre a fundação mobile-first limpa.

---

## 1. Estado do Repositório Pós-Limpeza

- **Motor, Rede e Backend intactos:** `src/lib/engine/`, `src/lib/network/`, `src/lib/config/`, `backend/` e os 21 presets de `tests/sandbox/presets.ts` não foram alterados.
- **Legado visual removido:** `src/lib/glass/`, `src/lib/stores/theme.ts`, `ThemeToggle.svelte`, `Header.svelte`, `TitleCard.svelte`, `RoomHeader.svelte` e todos os componentes de arenas pós-lobby foram deletados.
- **Esqueletos ativos prontos para receber o visual final:**
  - `src/app.html` e `src/routes/layout.css` (tokens `--bg-board`, `--chalk`, `--font-title`, `--font-sub`, `--font-body`, `--font-code`, `min-h-dvh`, `overflow-x: clip`, `prefers-reduced-motion`)
  - `src/routes/+page.svelte` (Tela Inicial)
  - `src/lib/components/NicknameModal.svelte` (Modal de Usuário e Modal de Sala Cheia)
  - `src/lib/components/LobbyArena.svelte` (Lobby de Anfitrião e Convidado)
  - `src/routes/[sala]/+page.svelte` (Orquestração WebSocket + placeholder pós-lobby)
- **Qualidade e Constraints:** ver `CONSTRAINTS.md`, `ADR-001` e `ADR-002` em `docs/decisions/`.

---

## 2. Referência dos Mockups no Figma

Arquivo Figma: `https://www.figma.com/design/v9Svy6SldepnBn6C5ZbXVi/Leveling-out?node-id=69-2` (página `Mockups`).

### Seção `Elementos` (`node-id=78-11`)

- **Componente `Botão`:** fonte `Yusei Magic`, giz branco, sem caixa/borda flutuante. No hover/focus, exibe traço horizontal em giz animando da esquerda para a direita sob o texto (`scale-x-0 -> scale-x-100`, `origin-left`, respeitando `prefers-reduced-motion`).
- **Componente `Dica de Ação`:** ícone `?` circular riscado em giz ao lado direito da linha do input. Ao passar o mouse no desktop (`hover`/`focus`) ou tocar no mobile (`click`/toggle acessível com `aria-expanded`), exibe balão em giz escuro com borda fina branca:
  - Na Tela Inicial: `"Insira o código da sala que deseja ingressar"`
  - No Modal Usuário: `"Insira o nome de usuário que deseja utilizar"`
- **Cursor de Texto:** traço vertical em giz piscando suavemente junto ao texto do campo quando focado/vazio (`prefers-reduced-motion` desliga o pisca-pisca).

### Seção `Início` (`node-id=69-7`)

- **`Início: Tela Inicial` (`69:3`):** fundo de quadro negro com textura sutil, título `Leveling out` em `Playpen Sans` (com `out` deslocado abaixo à direita de `Leveling`), campo `Sala` centralizado apenas com sublinhado espesso em giz + ícone `?` à direita, e botão `Jogar` centralizado abaixo.
- **`Início: Modal Usuário` (`70:33`):** sobreposição fosca sobre a Tela Inicial exibindo mini lousa com moldura de madeira (recriar moldura fina/responsiva em CSS ou SVG sem imagens pesadas desnecessárias, adaptável a `360px`+), campo `Usuário` sublinhado com ícone `?` e ação acessível de envio/voltar.
- **`Início: Modal Sala Cheia` (`78:50`):** mesma mini lousa com título `Sala cheia` (`Playpen Sans`), traço horizontal, texto `"Esta sala já atingiu o limite de 4 jogadores."` (`Sniglet`) e botão `Voltar` (`Yusei Magic`).
  - **Contrato real do Backend Go (`backend/internal/actor/room_actor_lobby.go:44-49`):** ao tentar entrar em sala lotada, o servidor retorna frame `ERRO` com `"A sala atingiu a lotação máxima de 4 jogadores no Lobby."`, capturado em `erroIngresso` no `NicknameModal.svelte`.

### Seção `Lobby` (`node-id=72-58`)

- **`Lobby: Anfitrião` (`76:3`) e `Lobby: Convidado` (`76:74`):**
  - Topo centralizado: nome/código da sala em `Playpen Sans` + ícone discreto de copiar link em giz + traço horizontal + contador `X/4 jogadores` em `Sniglet`.
  - Grade de 3 colunas riscadas na lousa (empilhada em `1` coluna no mobile `< 768px`, `3` colunas com divisórias verticais em giz no desktop `md:`): `Pato (X/2)`, `Aleatório (N)` e `Ganso (X/2)`.
  - Cada jogador mostra nome (`Sniglet`), coroa em giz quando `membro.isHost` e marca `(você)` discreta quando `membro.id === localPlayerId`.
  - **Moderação do Anfitrião (`isHost`):** apenas na visão do anfitrião e para outros jogadores, exibir botão de três pontos verticais (`⋮`, alvo tátil `>= 44px`, `aria-haspopup="menu"`, `aria-expanded`) que ao clicar abre as ações `Expulsar` e `Banir` (fechando com `Escape` ou clique fora).
  - Base: botão `Iniciar` (`Yusei Magic`, `Botão` em giz) para o anfitrião quando `quorumCompleto`, ou texto discreto de espera para convidados.

---

## 3. Contrato de Verificação Obrigatório

Antes de encerrar o próximo chat, todos os comandos devem passar com saída `0`:

```powershell
bun test
bun run check
bun run lint
bun run check:context
bun run build
bun run check:constraints
```

---

## 4. Prompt Pronto para o Próximo Chat

```text
Vamos implementar no front-end (Svelte 5 + Tailwind v4, mobile-first) apenas as telas já desenhadas no Figma em estética de quadro negro e giz, sobre a fundação limpa do repositório.

Skills e disciplina de trabalho obrigatórias:
- Leia e siga `using-agent-skills` e `context-engineering` logo ao iniciar (carregamento seletivo de arquivos, escopo cirúrgico e controle da janela de contexto).
- Aplique `constraint-driven-development` (nunca enfraquecer `CONSTRAINTS.md`), `frontend-ui-engineering` (mobile-first e WCAG), `incremental-implementation` (entregar e verificar em fatias: `Elementos` -> `Início` -> `Modais` -> `Lobby`) e `doubt-driven-development` antes de fechar decisões não triviais de UI/estado.

Antes de editar código, leia obrigatoriamente:
1. `AGENTS.md`
2. `CONSTRAINTS.md`
3. `docs/decisions/ADR-001-redesign-quadro-negro-mobile-first.md`
4. `docs/decisions/ADR-002-desacoplamento-limpeza-ui-motor.md`
5. `docs/handoffs/chalk-ui-iteration.md`

Se o Figma MCP estiver disponível, inspecione a página `Mockups` (`node-id=69-2`) em `https://www.figma.com/design/v9Svy6SldepnBn6C5ZbXVi/Leveling-out?node-id=69-2` (seções `Elementos` `78:11`, `Início` `69:7` e `Lobby` `72:58`); caso a cota do MCP esteja limitada, siga fielmente a especificação completa descrita em `docs/handoffs/chalk-ui-iteration.md`.

Escopo desta iteração:
- Criar componentes reutilizáveis em `src/lib/components/`: botão em giz com sublinhado animado da esquerda para a direita no hover/focus, dica de ação (`?`) com tooltip acessível por hover/focus e toque no mobile, e textura/moldura sutil de lousa em CSS/SVG sem peso excessivo.
- Finalizar visualmente: `src/routes/+page.svelte` (Tela Inicial), `src/lib/components/NicknameModal.svelte` (Modal Usuário + Modal Sala Cheia acionado pelo erro de lotação do servidor Go), `src/lib/components/LobbyArena.svelte` (visão do Anfitrião com menu `⋮` de expulsar/banir e visão do Convidado) e cabeçalho mínimo da sala em `src/routes/[sala]/+page.svelte`.
- Manter 100% intactos `src/lib/engine/`, `src/lib/network/`, `src/lib/config/`, `backend/` e os 21 presets de `tests/sandbox/presets.ts`, mantendo o placeholder pós-lobby em `[sala]/+page.svelte`.
- Respeitar mobile-first (`360px` até `1920px`), alvos táteis `>= 44px`, `prefers-reduced-motion`, sem emojis/travessões/cards genéricos/`dark:`, e manter componentes `<= 300` linhas e rotas `<= 350` linhas.
- Verificar tudo ao final com `bun test`, `bun run check`, `bun run lint`, `bun run check:context`, `bun run build` e `bun run check:constraints`.
```
