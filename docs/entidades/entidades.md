# Entidades do Jogo: Leveling Out

Especificação das entidades do jogo sob o modelo de composição adotado no projeto:

> **Diretriz de Entidades:** Cada entidade é um agregador conceitual amplo, especializado na instanciação e modelado pelas capacidades fornecidas por componentes atômicos.

---

## 1. O Conceito de Entidade em Leveling Out

- **Identidade e Agregação:** Cada entidade possui identificador (`id`), rótulo de instanciação e conjunto de componentes acoplados.
- **Composição sobre Herança:** O comportamento decorre dos componentes associados à instância, sem hierarquias rígidas de subclasses.
- **Desacoplamento Distribuído:** No servidor Go, a entidade reside em memória como estado autoritativo; no cliente TypeScript/Svelte, atua como projeção de leitura e captura de entrada.

---

## 2. As 5 Grandes Entidades Conceituais

1. **`EntidadeParticipante`:** Modela os agentes da partida, abrangendo o jogador individual conectado e sua equipe coletiva.
2. **`EntidadeSessao`:** Modela a sala persistente em memória (`codigo`) e o ciclo da rodada ativa.
3. **`EntidadeArtefato`:** Modela os objetos manipulados em tela: a balança de pesos com a pedra em giz, a calibração de área/peso e as cartas bipolares de espectro.
4. **`EntidadeDisputa`:** Modela os momentos de resolução formal: o minijogo de iniciativa (Pedra, Papel e Tesoura) e o julgamento de proximidade na revelação.
5. **`EntidadePlacar`:** Modela o acompanhamento da corrida até 10 pontos e o resumo final de sintonia.

> Visualização em grid e matriz completa em [Diagramas de Arquitetura, Entidades e Componentes](../diagramas/diagramas.md).

---

## 3. Detalhamento das Entidades

### 3.1. `EntidadeParticipante`

- **Papéis Abrangidos:**
  - _Jogador Individual:_ usuário conectado via navegador.
  - _Anfitrião (`IsHost`):_ primeiro participante da sala, autorizado a expulsar/banir membros no lobby e iniciar ou desfazer a partida.
  - _Codificador:_ integrante da equipe ativa que observa a meta secreta na balança e escreve a pista.
  - _Palpiteiro:_ integrante da equipe ativa que interpreta a dica e calibra o peso na balança.
  - _Espectador:_ participantes da equipe inativa durante a rodada.
  - _Equipe Coletiva:_ agrupamentos **Pato** (`EquipePato` = `"A"`), **Ganso** (`EquipeGanso` = `"B"`) e grupo transitório `EquipeAleatorio` (`"ALEATORIO"`).
- **Instanciações:** `Jogador` (identidade, presença de rede, host e papel de turno) e `Equipe` (agrupamento e placar).
- **Arquivos no Código:**
  - _Backend (Go):_ [`backend/internal/entities/participant.go`](../../backend/internal/entities/participant.go) (`Jogador` com campos `ID`, `Nome`, `Equipe`, `IsHost`, `Papel`, `IsOnline`, `CloneProjetado`), [`backend/internal/actor/client_conn.go`](../../backend/internal/actor/client_conn.go) (`ClientConn`).
  - _Frontend (TS):_ [`src/lib/engine/types.ts`](../../src/lib/engine/types.ts) (`Player`, `TeamId`, `LobbyTeamChoice`, `TeamSummary`) e [`src/lib/engine/input/sanitize.ts`](../../src/lib/engine/input/sanitize.ts) (`sanitizeNickname`).

---

### 3.2. `EntidadeSessao`

- **Papéis Abrangidos:**
  - _Lobby da Sala (`/[sala]`):_ ponto de entrada para até 4 jogadores (máx. 2 por equipe definida) com moderação pelo anfitrião.
  - _Partida Global:_ controle do macro-estado (`Lobby`, `Iniciativa`, rodadas alternadas e `Fim de Jogo`).
  - _Rodada Ativa:_ ciclo micro-temporal com escolha de espectro, dica, palpite, revelação e pontuação.
- **Instanciações:** `SalaEstado` (estado global da sala, quórum, `HostID` e placares) e `RodadaAtiva` (espectro, meta oculta, dica, palpite e prazos).
- **Arquivos no Código:**
  - _Backend (Go):_ [`backend/internal/entities/session.go`](../../backend/internal/entities/session.go) (`SalaEstado`, `RodadaAtiva`, `RodadaResumo`), [`backend/internal/actor/room_actor.go`](../../backend/internal/actor/room_actor.go) (`RoomActor`), [`room_actor_lobby.go`](../../backend/internal/actor/room_actor_lobby.go), [`room_actor_ppt.go`](../../backend/internal/actor/room_actor_ppt.go), [`room_actor_round.go`](../../backend/internal/actor/room_actor_round.go), [`room_actor_projection.go`](../../backend/internal/actor/room_actor_projection.go) e [`backend/internal/hub/lobby_hub.go`](../../backend/internal/hub/lobby_hub.go) (`LobbyHub`).
  - _Frontend (TS):_ [`src/lib/engine/update/state-machine.ts`](../../src/lib/engine/update/state-machine.ts) (`gameReducer`), [`src/lib/network/game-socket.ts`](../../src/lib/network/game-socket.ts) (`GameSocket`) e [`src/lib/engine/game-engine.ts`](../../src/lib/engine/game-engine.ts) (`GameEngine`).

---

### 3.3. `EntidadeArtefato`

- **Papéis Abrangidos:**
  - _Balança de Pesos (`BalancaDePesos`):_ balança de dois pratos em SVG riscada a giz com ícone escalável `fluent-emoji-flat:rock`, inclinação proporcional à área assinada (`signedAreaPx2`) e suporte a desenho livre em giz no desktop.
  - _Calibração de Peso (`CalibracaoDePeso`):_ controle de entrada contínua que converte desenho no canvas (desktop), arrasto vertical da rocha (mobile) ou teclado (`role="slider"`) em área e percentual `[0, 100]`.
  - _Carta de Espectro (`CartaEspectro`):_ par de polos conceituais opostos (baralho de 150 cartas) acompanhado da pista textual sanitizada.
- **Instanciações:** `BalancaDePesos`, `CalibracaoDePeso` e `CartaEspectro`.
- **Arquivos no Código:**
  - _Balança e Desenho (Svelte/TS):_ [`src/lib/components/ChalkScale.svelte`](../../src/lib/components/ChalkScale.svelte), [`FluentRockIcon.svelte`](../../src/lib/components/FluentRockIcon.svelte), [`ScaleDrawCanvas.svelte`](../../src/lib/components/ScaleDrawCanvas.svelte), [`scale-geometry.ts`](../../src/lib/components/scale-geometry.ts), [`SpectrumPickerArena.svelte`](../../src/lib/components/SpectrumPickerArena.svelte), [`SpectrumVisualBar.svelte`](../../src/lib/components/SpectrumVisualBar.svelte) e [`src/lib/engine/render/rock-area.ts`](../../src/lib/engine/render/rock-area.ts).
  - _Área, Sigilo e Espectros (Go):_ [`backend/internal/components/rock_area.go`](../../backend/internal/components/rock_area.go), [`secret_target.go`](../../backend/internal/components/secret_target.go) e [`spectrums.go`](../../backend/internal/components/spectrums.go).
  - _Entrada e Sanitização (TS):_ [`src/lib/engine/input/sanitize.ts`](../../src/lib/engine/input/sanitize.ts), [`slider-controller.ts`](../../src/lib/engine/input/slider-controller.ts), [`haptics.ts`](../../src/lib/engine/input/haptics.ts) e [`src/lib/network/game-socket.ts`](../../src/lib/network/game-socket.ts).

---

### 3.4. `EntidadeDisputa`

- **Papéis Abrangidos:**
  - _Minijogo de Iniciativa (PPT):_ confronto de Pedra, Papel e Tesoura entre representantes para decidir qual equipe inicia a partida.
  - _Julgamento de Proximidade:_ comparação entre meta e palpite na revelação (`+4`, `+3`, `+2` ou `0` pontos).
- **Instanciações:** `DisputaPpt` e `JulgamentoProximidade`.
- **Arquivos no Código:**
  - _Backend (Go):_ [`backend/internal/entities/contest.go`](../../backend/internal/entities/contest.go), [`backend/internal/components/ppt_arbiter.go`](../../backend/internal/components/ppt_arbiter.go), [`proximity.go`](../../backend/internal/components/proximity.go) e [`room_actor_ppt.go`](../../backend/internal/actor/room_actor_ppt.go) / [`room_actor_round.go`](../../backend/internal/actor/room_actor_round.go).
  - _Frontend (TS):_ [`src/lib/engine/update/score-rules.ts`](../../src/lib/engine/update/score-rules.ts) (`calculateScore`), [`src/lib/network/game-socket.ts`](../../src/lib/network/game-socket.ts) (`lancePpt`) e [`src/lib/components/PptArena.svelte`](../../src/lib/components/PptArena.svelte).

---

### 3.5. `EntidadePlacar`

- **Papéis Abrangidos:**
  - _Corrida de Pontuação:_ placar comparativo até a meta de 10 pontos (`MetaPontuacaoPadrao`).
  - _Painel de Vitória e Revanche:_ exibição do vencedor, histórico colapsável de rodadas (`RodadaResumo`) e reinício imediato na mesma sala.
- **Instanciações:** `CorridaPlacar` e `MetricasSintonia`.
- **Arquivos no Código:**
  - _Backend (Go):_ [`backend/internal/entities/session.go`](../../backend/internal/entities/session.go) (`PlacarA`, `PlacarB`, `Historico`) e [`room_actor_round.go`](../../backend/internal/actor/room_actor_round.go).
  - _Frontend (TS/Svelte):_ [`src/lib/engine/render/projections.ts`](../../src/lib/engine/render/projections.ts) (`getScoreBoardProjection`, `getVictoryProjection`), [`RoomHeader.svelte`](../../src/lib/components/RoomHeader.svelte), [`VictoryArena.svelte`](../../src/lib/components/VictoryArena.svelte) e [`src/routes/[sala]/+page.svelte`](../../src/routes/[sala]/+page.svelte).

---

## 4. Síntese Comparativa das Entidades

| Entidade Conceitual        | Instanciações                                         | Papéis Aglutinados                                      | Componentes Chave                                               | Arquivos no Backend (Go)                                                                                                                                                                                     | Arquivos no Frontend (TS/Svelte)                                                                                                                                                                             |
| :------------------------- | :---------------------------------------------------- | :------------------------------------------------------ | :-------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **`EntidadeParticipante`** | `Jogador`, `Equipe`                                   | Jogador, Anfitrião, Codificador, Palpiteiro, Espectador | Identidade, Presença de Rede, Papel de Turno, Acumulador        | [`participant.go`](../../backend/internal/entities/participant.go), [`client_conn.go`](../../backend/internal/actor/client_conn.go)                                                                          | [`types.ts`](../../src/lib/engine/types.ts), [`sanitize.ts`](../../src/lib/engine/input/sanitize.ts)                                                                                                         |
| **`EntidadeSessao`**       | `SalaEstado`, `RodadaAtiva`                           | Lobby, Partida Global, Rodada Ativa                     | Ciclo de Fases, Progressão de Rodada, Rede, Moderação           | [`session.go`](../../backend/internal/entities/session.go), [`room_actor.go`](../../backend/internal/actor/room_actor.go), [`lobby_hub.go`](../../backend/internal/hub/lobby_hub.go)                         | [`state-machine.ts`](../../src/lib/engine/update/state-machine.ts), [`game-socket.ts`](../../src/lib/network/game-socket.ts)                                                                                 |
| **`EntidadeArtefato`**     | `BalancaDePesos`, `CalibracaoDePeso`, `CartaEspectro` | Balança em giz, Entrada de área/arrasto, Carta bipolar  | Área/Peso, Sigilo da Meta, Arrasto, Polos Semânticos, Dica      | [`rock_area.go`](../../backend/internal/components/rock_area.go), [`secret_target.go`](../../backend/internal/components/secret_target.go), [`spectrums.go`](../../backend/internal/components/spectrums.go) | [`ChalkScale.svelte`](../../src/lib/components/ChalkScale.svelte), [`ScaleDrawCanvas.svelte`](../../src/lib/components/ScaleDrawCanvas.svelte), [`rock-area.ts`](../../src/lib/engine/render/rock-area.ts)   |
| **`EntidadeDisputa`**      | `DisputaPpt`, `JulgamentoProximidade`                 | Iniciativa (PPT), Avaliação por faixas de erro          | Lance PPT, Árbitro PPT, Regra de Proximidade                    | [`contest.go`](../../backend/internal/entities/contest.go), [`ppt_arbiter.go`](../../backend/internal/components/ppt_arbiter.go), [`proximity.go`](../../backend/internal/components/proximity.go)           | [`score-rules.ts`](../../src/lib/engine/update/score-rules.ts), [`PptArena.svelte`](../../src/lib/components/PptArena.svelte), [`RoundRevealArena.svelte`](../../src/lib/components/RoundRevealArena.svelte) |
| **`EntidadePlacar`**       | `CorridaPlacar`, `MetricasSintonia`                   | Placar comparativo, Resumo histórico, Revanche          | Barra de Progresso, Modulador de Tensão, Disparador de Revanche | [`session.go`](../../backend/internal/entities/session.go), [`room_actor_round.go`](../../backend/internal/actor/room_actor_round.go)                                                                        | [`projections.ts`](../../src/lib/engine/render/projections.ts), [`RoomHeader.svelte`](../../src/lib/components/RoomHeader.svelte), [`VictoryArena.svelte`](../../src/lib/components/VictoryArena.svelte)     |
