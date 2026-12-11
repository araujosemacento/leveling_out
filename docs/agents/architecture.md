# Arquitetura Técnica, Sistema Distribuído e Composição por Componentes

Especificação técnica do motor distribuído, composição por entidades e componentes e catálogo de arquivos de **Leveling Out**.

---

## 1. Game Loop Distribuído: Input $\rightarrow$ Update $\rightarrow$ Sync e Render

A arquitetura divide o ciclo de execução entre cliente e servidor autoritativo:

- **Front-end (Cliente):** Responsável por **Input**, **Sync** (reconciliação local) e **Render**.
- **Back-end (Servidor Go em Memória):** Detém autoridade exclusiva sobre **Update** (regras, sorteios, prazos, pontuação e sigilo da `meta_oculta`).

> Diagramas de sequência e topologia em [Diagramas de Arquitetura, Entidades e Componentes](../diagramas/diagramas.md).

### 1.1. Input (Cliente)

- **Captura:** Eventos de desenho em canvas (mouse), arrasto vertical (toque), teclado (`role="slider"`), cliques e formulários.
- **Sanitização Defensiva (`src/lib/engine/input/sanitize.ts`):** Remove tags HTML, limita apelidos a 20 caracteres, dicas a 60 caracteres e aplica clamp `[0, 100]` aos valores numéricos.
- **Intenções Tipadas (`intent-factory.ts` e `GameSocket`):** Envia comandos JSON via WebSocket sem alterar pontuações ou fases localmente.

### 1.2. Update (Servidor Go / Actor Pattern)

- **Estado em Memória:** Cada sala roda em goroutine dedicada (`RoomActor`) com fila serializada (`inbox chan`), sem banco em disco.
- **Lobby e Moderação (`room_actor_lobby.go`):** Registra o anfitrião (`host_id`), impõe limite de 4 jogadores (máx. 2 por equipe definida), executa `EXPULSAR_JOGADOR` (`KICKADO`) e `BANIR_JOGADOR` (`BANIDO` com bloqueio por `player_id` e `device_id`) e sorteia jogadores em `ALEATORIO` via `crypto/rand` ao iniciar.
- **Área, Segredo e Pontuação (`backend/internal/components/`):**
  - `SecretTargetComponent.Generate()` (`secret_target.go`): sorteia meta secreta em `[5, 95]` via `crypto/rand`.
  - `rock_area.go`: converte porcentagem do espectro e área assinada (`signedAreaPx2`) da pedra `fluent-emoji-flat:rock`.
  - `ProximityComponent.Calculate` (`proximity.go`): calcula $|\text{meta} - \text{palpite}|$ e distribui `+4`, `+3`, `+2` ou `0` pontos.
  - `PptArbiterComponent` (`ppt_arbiter.go`): arbitra lances de iniciativa.

### 1.3. Sync e Reconciliação (Cliente)

- **Reducer Determinístico (`src/lib/engine/update/state-machine.ts`):** `gameReducer` espelha snapshots `SYNC` (`FULL_SYNC`) do servidor sem decidir regras por conta própria, traduzindo as fases do protocolo (`INICIATIVA`, `ESCOLHA_ESPECTRO`, `REVELACAO`, `FIM_JOGO`) para os estados de UI (`PPT_DISPUTA`, `PPT_RESULTADO`, `ESCOLHA_CARTA`, `RODADA_REVELACAO`, `VITORIA`).
- **Streaming em Tempo Real (30 a 60 Hz):** Durante `RODADA_PALPITE`, mensagens `SLIDER_MOVER` (incluindo área, lado, modo e desenho em giz) são repassadas em `SLIDER_STREAM` via `requestAnimationFrame`.

### 1.4. Render (Cliente)

- **Função Pura ($UI = f(State)$):** Seletores em `src/lib/engine/render/projections.ts` alimentam os componentes Svelte 5 (`$state`, `$derived`, `$props`).
- **Blindagem Zero Trust:** A `meta_oculta` é omitida pelo servidor e pelas projeções para quem não for o Codificador ativo até `REVELACAO` ou `FIM_JOGO`.

---

## 2. Entidades e Componentes

- **Entidades Abrangentes:** `EntidadeParticipante` (Jogador e Equipe), `EntidadeSessao` (`SalaEstado` e `RodadaAtiva`), `EntidadeArtefato` (`BalancaDePesos`, `CalibracaoDePeso`, `CartaEspectro`), `EntidadeDisputa` (`DisputaPpt`, `JulgamentoProximidade`) e `EntidadePlacar` (`CorridaPlacar`, `MetricasSintonia`).
- **19 Componentes Atômicos:** Encapsulam dados ou rotinas específicas. Consulte [Entidades](../entidades/entidades.md) e [Componentes](../componentes/componentes.md).

---

## 3. Composição no Cliente (Controladores e UI)

- **Controladores Especializados:** `SliderDragController` (arrasto e escala tátil), `GameSocket` (WebSocket e reconexão exponencial com teto de 5s) e `haptics.ts` (`navigator.vibrate` respeitando `prefers-reduced-motion`).
- **Componentes Svelte Enxutos (`<= 300` linhas):**
  - `NicknameModal.svelte` e `ChalkboardModal.svelte`: identificação por apelido e avisos bloqueantes.
  - `LobbyArena.svelte` e `RoomHeader.svelte`: divisão tripartite de equipes, menu `⋮` de moderação e placar/temporizador.
  - `PptArena.svelte` e `PptHandIcon.svelte`: disputa de iniciativa com mãos em giz e contagem regressiva.
  - `SpectrumPickerArena.svelte`: escolha cooperativa de espectro em 30s.
  - `ChalkScale.svelte`, `ScaleDrawCanvas.svelte`, `FluentRockIcon.svelte`, `scale-geometry.ts` e `SpectrumVisualBar.svelte`: balança em giz, desenho livre com gravidade no desktop, arrasto vertical no mobile e barra de zonas de pontuação.
  - `RoundClueArena.svelte`, `RoundGuessArena.svelte`, `RoundRevealArena.svelte` e `VictoryArena.svelte`: fluxo completo da rodada e tela final com revanche.

---

## 4. Estratégias de Renderização

1. **CSS, SVG e Texturas de Giz:** Filtros SVG globais `#chalk-regular` e `#chalk-thin` definidos em `src/lib/components/ChalkFilters.svelte` (montado em `src/routes/+layout.svelte` e `tests/sandbox/SandboxApp.svelte`) e partículas CSS `chalk-dust-fall`.
2. **Estabilidade Zero-CLS e Bundle `<= 95 KB` gzip:** Contadores `tabular-nums`, slots reservados de altura fixa e validação via `scripts/check-constraints.ts`.
3. **Acessibilidade:** Alvos táteis `>= 44px`, navegação por teclado e respeito global a `@media (prefers-reduced-motion: reduce)` em `src/routes/layout.css`.

---

## 5. Servidor Go em Memória e WebSockets

### 5.1. Actor Pattern e Prazos Temporais

- **Goroutine por Sala (`RoomActor`):** Mutação serializada por `inbox chan` sem locks de banco. O `LobbyHub` (`backend/internal/hub/lobby_hub.go`) mantém o mapa de salas protegidas por `sync.RWMutex` e remove salas ociosas após 30 minutos.
- **WebSockets Full-Duplex:** Endpoint `GET /ws/salas/{codigo}` com `github.com/coder/websocket` e escrita assíncrona dedicada em `ClientConn`.
- **Ticker de 100ms (Prazos Reais):**
  - `5s`: carência de desconexão no lobby para preservar assento/anfitrião em recarregamentos.
  - `20s`: prazo máximo para lances na disputa de PPT.
  - `3s`: contagem regressiva antes da revelação do PPT.
  - `3.5s`: reinício automático após empate no PPT.
  - `4.5s`: transição após vitória no PPT para iniciar a primeira rodada.
  - `30s`: prazo para confirmação do espectro.
  - `6.5s`: avanço automático após revelação da rodada para o próximo turno ou fim de jogo.

### 5.2. Entidades e Componentes no Servidor

- **Entidades (`backend/internal/entities/`):** `session.go` (`SalaEstado`, `RodadaAtiva`, `RodadaResumo`), `participant.go` (`Jogador`), `contest.go` (`PptMoveRequest`, `PptResultResponse`).
- **Componentes (`backend/internal/components/`):** `ppt_arbiter.go`, `proximity.go`, `rock_area.go`, `secret_target.go` e `spectrums.go` (150 cartas em 5 categorias com Knuth Shuffle e reciclagem automática).

### 5.3. Sigilo por Projeção Individual

Ao emitir `SYNC`, `room_actor_projection.go` envia `meta_oculta` apenas para o Codificador ativo durante `RODADA_DICA` e `RODADA_PALPITE`. Para os demais participantes, o campo é omitido até a transição para `REVELACAO` ou `FIM_JOGO`.

---

## 6. Catálogo Exaustivo de Localização do Código e Recursos

| O que alterar / inspecionar           | Onde encontrar                                                                                                                                                                                      | Responsabilidade Principal                                                                |
| :------------------------------------ | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------- |
| **Apresentação e índice geral**       | `README.md`                                                                                                                                                                                         | Apresentação do projeto e sumário.                                                        |
| **SGDD do jogo**                      | `docs/sgdd/sgdd.md`                                                                                                                                                                                 | Short Game Design Document e listas de produção.                                          |
| **Entidades e Componentes**           | `docs/entidades/entidades.md`, `docs/componentes/componentes.md`, `docs/diagramas/diagramas.md`                                                                                                     | 5 entidades abrangentes, 19 componentes atômicos e diagramas Mermaid.                     |
| **Guias e Histórico**                 | `AGENTS.md`, `docs/agents/`, `docs/decisions/`                                                                                                                                                      | Mandamentos, guias técnicos, roadmap e ADRs (`ADR-001`, `ADR-002`).                       |
| **Tokens CSS, fontes e casca global** | `src/routes/layout.css`, `src/app.html`, `src/routes/+layout.svelte`, `static/chalk.png`                                                                                                            | Paleta `#1c1c1c` / `--chalk`, fontes em giz, cursor em giz e estrutura `min-h-dvh`.       |
| **Tela inicial e rota da sala**       | `src/routes/+page.svelte`, `src/routes/[sala]/+page.svelte`, `src/routes/[sala]/room-helpers.ts`                                                                                                    | Ingresso em sala e orquestração das fases da partida.                                     |
| **Componentes visuais e filtros SVG** | `src/lib/components/` (`ChalkFilters.svelte`, `ChalkScale.svelte`, `ScaleDrawCanvas.svelte`, `LobbyArena.svelte`, arenas de partida)                                                                | Filtros `#chalk-regular`/`#chalk-thin`, balança, arenas e modais em giz.                  |
| **Dispositivo e backend URL**         | `src/lib/config/device.ts`, `src/lib/config/backend.ts`                                                                                                                                             | Persistência de `device_id` e resolução de endpoints WS.                                  |
| **Input, Update e Render (Motor TS)** | `src/lib/engine/input/` (`sanitize.ts`, `intent-factory.ts`, `slider-controller.ts`, `haptics.ts`)                                                                                                  | Higienização, intenções, arrasto tátil e vibração.                                        |
| **Máquina de estados e regras**       | `src/lib/engine/update/` (`state-machine.ts`, `score-rules.ts`)                                                                                                                                     | Reducer determinístico `FULL_SYNC` e cálculo de proximidade.                              |
| **Projeções puras e área da pedra**   | `src/lib/engine/render/` (`projections.ts`, `rock-area.ts`), `src/lib/engine/game-engine.ts`                                                                                                        | ViewModels `UI = f(State)`, conversão geométrica da rocha e orquestrador.                 |
| **Rede WebSocket (Cliente)**          | `src/lib/network/game-socket.ts`                                                                                                                                                                    | Conexão WS full-duplex, reconexão e streaming `rAF` do palpite.                           |
| **Servidor Go e Hub de Salas**        | `backend/cmd/server/main.go`, `backend/internal/hub/lobby_hub.go`, `backend/internal/protocol/messages.go`                                                                                          | Bootstrap HTTP/WS, ciclo de vida das salas e contratos de mensagens.                      |
| **Ator de Sala em Go**                | `backend/internal/actor/` (`room_actor.go`, `room_actor_lobby.go`, `room_actor_ppt.go`, `room_actor_round.go`, `room_actor_projection.go`, `client_conn.go`)                                        | Goroutine por sala, inbox, timers de 100ms, projeção Zero Trust e escrita WS por cliente. |
| **Entidades e Componentes (Go)**      | `backend/internal/entities/` (`session.go`, `participant.go`, `contest.go`) e `backend/internal/components/` (`rock_area.go`, `proximity.go`, `secret_target.go`, `ppt_arbiter.go`, `spectrums.go`) | Estado em RAM, cálculo de área/pontuação, segredo e baralho de 150 espectros.             |
| **Testes, Sandbox e Validadores**     | `tests/`, `CONSTRAINTS.md`, `scripts/check-constraints.ts`, `scripts/check-context-budget.ts`                                                                                                       | Suíte `bun test`, 21 presets de Sandbox e verificação automatizada de regras.             |
| **Regras e Skills de Agentes**        | `.agents/rules/` e `.agents/skills/`                                                                                                                                                                | Convenções locais e fluxo Ponytail.                                                       |
