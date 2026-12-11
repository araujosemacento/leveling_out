# Entidades e Componentes: Leveling Out

Especificação dos **19 componentes atômicos** do jogo e sua associação às 5 entidades conceituais.

---

## 1. Princípio Arquitetural

> **Diretriz de Componentes:** Cada componente é atômico e de uso específico, encapsulando um conjunto coeso de dados ou uma rotina pontual. As capacidades de uma entidade emergem dos componentes acoplados.

No modelo distribuído de **Leveling Out**:

1. **Input (Cliente):** Captura gestos, desenho, toque e teclado, sanitiza entradas e envia comandos via WebSocket.
2. **Update (Servidor Go em Memória):** `RoomActor` processa regras, sorteios, confrontos e pontuação em goroutine isolada por sala.
3. **Sync (Cliente):** `GameSocket` e `gameReducer` reconciliam snapshots enviados pelo servidor sem arbitrar regras localmente.
4. **Render (Cliente):** Projeções puras ($UI = f(State)$) alimentam os componentes Svelte 5 em quadro negro e giz.

> Visualização gráfica em grid em [Diagramas de Arquitetura, Entidades e Componentes](../diagramas/diagramas.md).

---

## 2. Matriz de Composição: Entidade $\times$ Componentes

| Entidade Conceitual        | Instância                 | Componentes Atômicos Associados                                                    | Camada Principal                | Arquivos no Código (Backend / Frontend)                                                                                                                                                                                                                                                                                                                               |
| :------------------------- | :------------------------ | :--------------------------------------------------------------------------------- | :------------------------------ | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **`EntidadeParticipante`** | **Jogador**               | `IdentidadeComponent`<br>`PresencaRedeComponent`<br>`PapelTurnoComponent`          | Frontend / Backend              | [`participant.go`](../../backend/internal/entities/participant.go)<br>[`client_conn.go`](../../backend/internal/actor/client_conn.go)<br>[`sanitize.ts`](../../src/lib/engine/input/sanitize.ts)<br>[`projections.ts`](../../src/lib/engine/render/projections.ts)                                                                                                    |
| **`EntidadeParticipante`** | **Equipe**                | `IdentidadeComponent`<br>`AcumuladorPontosComponent`                               | Backend autoritativo            | [`participant.go`](../../backend/internal/entities/participant.go)<br>[`session.go`](../../backend/internal/entities/session.go)<br>[`types.ts`](../../src/lib/engine/types.ts)                                                                                                                                                                                       |
| **`EntidadeSessao`**       | **SalaEstado**            | `CicloFasesComponent`<br>`ReconciliacaoRedeComponent`<br>`ModeracaoLobbyComponent` | Backend / Frontend              | [`room_actor.go`](../../backend/internal/actor/room_actor.go)<br>[`room_actor_lobby.go`](../../backend/internal/actor/room_actor_lobby.go)<br>[`lobby_hub.go`](../../backend/internal/hub/lobby_hub.go)<br>[`game-socket.ts`](../../src/lib/network/game-socket.ts)<br>[`LobbyArena.svelte`](../../src/lib/components/LobbyArena.svelte)                              |
| **`EntidadeSessao`**       | **RodadaAtiva**           | `ProgressaoRodadaComponent`<br>`CicloFasesComponent`                               | Backend autoritativo            | [`session.go`](../../backend/internal/entities/session.go)<br>[`room_actor_round.go`](../../backend/internal/actor/room_actor_round.go)<br>[`state-machine.ts`](../../src/lib/engine/update/state-machine.ts)                                                                                                                                                         |
| **`EntidadeArtefato`**     | **BalancaDePesos**        | `AreaPesoComponent`<br>`SigiloMetaComponent`                                       | Render (Front) / Cálculo (Back) | [`rock_area.go`](../../backend/internal/components/rock_area.go)<br>[`secret_target.go`](../../backend/internal/components/secret_target.go)<br>[`rock-area.ts`](../../src/lib/engine/render/rock-area.ts)<br>[`ChalkScale.svelte`](../../src/lib/components/ChalkScale.svelte)<br>[`FluentRockIcon.svelte`](../../src/lib/components/FluentRockIcon.svelte)          |
| **`EntidadeArtefato`**     | **CalibracaoDePeso**      | `ArrastoAnalogicoComponent`                                                        | Input (Front)                   | [`ScaleDrawCanvas.svelte`](../../src/lib/components/ScaleDrawCanvas.svelte)<br>[`scale-geometry.ts`](../../src/lib/components/scale-geometry.ts)<br>[`slider-controller.ts`](../../src/lib/engine/input/slider-controller.ts)<br>[`haptics.ts`](../../src/lib/engine/input/haptics.ts)<br>[`RoundGuessArena.svelte`](../../src/lib/components/RoundGuessArena.svelte) |
| **`EntidadeArtefato`**     | **CartaEspectro**         | `PolosSemanticosComponent`<br>`DicaTextualComponent`                               | Catálogo / Input                | [`spectrums.go`](../../backend/internal/components/spectrums.go)<br>[`SpectrumPickerArena.svelte`](../../src/lib/components/SpectrumPickerArena.svelte)<br>[`RoundClueArena.svelte`](../../src/lib/components/RoundClueArena.svelte)<br>[`sanitize.ts`](../../src/lib/engine/input/sanitize.ts)                                                                       |
| **`EntidadeDisputa`**      | **DisputaPpt**            | `LancePptComponent`<br>`ArbitroPptComponent`                                       | Input (Front) / Árbitro (Back)  | [`contest.go`](../../backend/internal/entities/contest.go)<br>[`ppt_arbiter.go`](../../backend/internal/components/ppt_arbiter.go)<br>[`room_actor_ppt.go`](../../backend/internal/actor/room_actor_ppt.go)<br>[`intent-factory.ts`](../../src/lib/engine/input/intent-factory.ts)<br>[`PptArena.svelte`](../../src/lib/components/PptArena.svelte)                   |
| **`EntidadeDisputa`**      | **JulgamentoProximidade** | `RegraProximidadeComponent`                                                        | Update autoritativo (Back)      | [`proximity.go`](../../backend/internal/components/proximity.go)<br>[`score-rules.ts`](../../src/lib/engine/update/score-rules.ts)<br>[`RoundRevealArena.svelte`](../../src/lib/components/RoundRevealArena.svelte)<br>[`SpectrumVisualBar.svelte`](../../src/lib/components/SpectrumVisualBar.svelte)                                                                |
| **`EntidadePlacar`**       | **CorridaPlacar**         | `BarraProgressoComponent`<br>`ModuladorTensaoComponent`                            | Render (Front)                  | [`session.go`](../../backend/internal/entities/session.go)<br>[`projections.ts`](../../src/lib/engine/render/projections.ts)<br>[`RoomHeader.svelte`](../../src/lib/components/RoomHeader.svelte)<br>[`TeamWatermarks.svelte`](../../src/lib/components/TeamWatermarks.svelte)                                                                                        |
| **`EntidadePlacar`**       | **MetricasSintonia**      | `DisparadorRevancheComponent`                                                      | Input / Update                  | [`room_actor_round.go`](../../backend/internal/actor/room_actor_round.go)<br>[`messages.go`](../../backend/internal/protocol/messages.go)<br>[`game-socket.ts`](../../src/lib/network/game-socket.ts)<br>[`VictoryArena.svelte`](../../src/lib/components/VictoryArena.svelte)                                                                                        |

---

## 3. Catálogo dos 19 Componentes Atômicos

### Grupo A: Participação e Agência

#### 1. `IdentidadeComponent`

- **Dados:** `ID`, `Nome`, `Equipe` (`'A' | 'B' | 'ALEATORIO'`), `IsHost`.
- **Função:** Sanitiza apelidos (até 20 caracteres), registra equipe no lobby e identifica o anfitrião da sala.
- **Código:** [`participant.go`](../../backend/internal/entities/participant.go) (`Jogador`), [`types.ts`](../../src/lib/engine/types.ts) (`Player`), [`sanitize.ts`](../../src/lib/engine/input/sanitize.ts) (`sanitizeNickname`).

#### 2. `PresencaRedeComponent`

- **Dados:** `IsOnline`, `LastSeen`, `SessionToken`.
- **Função:** Monitora a conexão WebSocket, mantém carência de 5s no lobby para recarregamentos e preserva assento em partida para reconexão via `device_id`.
- **Código:** [`client_conn.go`](../../backend/internal/actor/client_conn.go), [`room_actor_ppt.go`](../../backend/internal/actor/room_actor_ppt.go), [`game-socket.ts`](../../src/lib/network/game-socket.ts).

#### 3. `PapelTurnoComponent`

- **Dados:** `Papel` (`'CODIFICADOR' | 'PALPITEIRO' | 'ESPECTADOR'`).
- **Função:** Define dinamicamente quem vê a meta secreta e envia a pista, quem calibra a balança e quem apenas observa a rodada.
- **Código:** [`session.go`](../../backend/internal/entities/session.go), [`projections.ts`](../../src/lib/engine/render/projections.ts) (`getPlayerRoleProjection`).

#### 4. `AcumuladorPontosComponent`

- **Dados:** `PlacarA`, `PlacarB` (`MetaPontuacaoPadrao = 10`).
- **Função:** Soma pontos oficiais apenas no servidor Go e verifica condição de vitória.
- **Código:** [`session.go`](../../backend/internal/entities/session.go), [`room_actor_round.go`](../../backend/internal/actor/room_actor_round.go), [`state-machine.ts`](../../src/lib/engine/update/state-machine.ts).

---

### Grupo B: Sessão e Ciclo Temporal

#### 5. `CicloFasesComponent`

- **Dados:** Fases no servidor (`FaseLobby` `"LOBBY"`, `FaseIniciativa` `"INICIATIVA"`, `FaseRodadaEspectro` `"ESCOLHA_ESPECTRO"`, `FaseRodadaDica` `"RODADA_DICA"`, `FaseRodadaPalpite` `"RODADA_PALPITE"`, `FaseRodadaRevelada` `"REVELACAO"`, `FaseFimJogo` `"FIM_JOGO"`) mapeadas no cliente em `state-machine.ts` para `GamePhase` (`'LOBBY' | 'PPT_DISPUTA' | 'PPT_RESULTADO' | 'ESCOLHA_CARTA' | 'RODADA_DICA' | 'RODADA_PALPITE' | 'RODADA_REVELACAO' | 'VITORIA'`).
- **Função:** Impede transições inválidas e sincroniza a fase corrente entre todos os clientes.
- **Código:** [`session.go`](../../backend/internal/entities/session.go), [`state-machine.ts`](../../src/lib/engine/update/state-machine.ts) (`gameReducer`).

#### 6. `ProgressaoRodadaComponent`

- **Dados:** `RodadaAtual`, `EquipeAtiva`.
- **Função:** Incrementa rodadas, alterna turnos entre Pato e Ganso e garante revezamento obrigatório de Líder e Codificador dentro da dupla.
- **Código:** [`session.go`](../../backend/internal/entities/session.go), [`room_actor_round.go`](../../backend/internal/actor/room_actor_round.go).

#### 7. `ReconciliacaoRedeComponent`

- **Dados:** `statusConexao: SocketStatus`.
- **Função:** Mantém WebSocket full-duplex, envia intenções tipadas e aplica snapshots `SYNC` e `SLIDER_STREAM` no cliente.
- **Código:** [`room_actor.go`](../../backend/internal/actor/room_actor.go), [`messages.go`](../../backend/internal/protocol/messages.go), [`game-socket.ts`](../../src/lib/network/game-socket.ts).

---

### Grupo C: Artefatos Mecânicos e Sensoriais

#### 8. `AreaPesoComponent`

- **Dados:** `MetaAreaPx2`, `PalpiteAreaPx2`, `PalpiteLado`, `PalpiteModo`, `PalpiteDesenho`.
- **Função:** Converte entre porcentagem do espectro (`0%` a `100%`) e área assinada (`signedAreaPx2`) da rocha `fluent-emoji-flat:rock` (`72px` = `2873,38 px²`) e dos desenhos em giz na balança.
- **Código:** [`rock_area.go`](../../backend/internal/components/rock_area.go), [`rock-area.ts`](../../src/lib/engine/render/rock-area.ts), [`ChalkScale.svelte`](../../src/lib/components/ChalkScale.svelte), [`FluentRockIcon.svelte`](../../src/lib/components/FluentRockIcon.svelte), [`scale-geometry.ts`](../../src/lib/components/scale-geometry.ts).

#### 9. `SigiloMetaComponent`

- **Dados:** `MetaOculta` ($5 \le x \le 95$).
- **Função:** Sorteia a meta via `crypto/rand` (`Generate()`) e a oculta na projeção do servidor (`room_actor_projection.go`) para qualquer jogador que não seja o Codificador ativo até `REVELACAO` ou `FIM_JOGO`. No cliente, `getScaleRoundProjection` e `getRevealProjection` respeitam o mesmo isolamento.
- **Código:** [`secret_target.go`](../../backend/internal/components/secret_target.go) (`SecretTargetComponent.Generate`), [`room_actor_projection.go`](../../backend/internal/actor/room_actor_projection.go), [`projections.ts`](../../src/lib/engine/render/projections.ts).

#### 10. `ArrastoAnalogicoComponent`

- **Dados:** `SliderPosicao`, `areaPx2`, `lado`, `modo`, `desenho`.
- **Função:** Captura desenho livre/borracha no desktop (`ScaleDrawCanvas.svelte` com gravidade ao soltar), arrasto vertical em toque no mobile, controle por teclado (`role="slider"`) e vibração tátil (`haptics.ts`).
- **Código:** [`ScaleDrawCanvas.svelte`](../../src/lib/components/ScaleDrawCanvas.svelte), [`ChalkScale.svelte`](../../src/lib/components/ChalkScale.svelte), [`slider-controller.ts`](../../src/lib/engine/input/slider-controller.ts), [`haptics.ts`](../../src/lib/engine/input/haptics.ts), [`sanitize.ts`](../../src/lib/engine/input/sanitize.ts) (`clampGuess`).

#### 11. `PolosSemanticosComponent`

- **Dados:** `EspectroEsquerda`, `EspectroDireita`.
- **Função:** Mantém o catálogo canônico de **150 cartas** em 5 categorias temáticas, com embaralhamento Knuth Shuffle e reciclagem automática de descarte.
- **Código:** [`spectrums.go`](../../backend/internal/components/spectrums.go) (`SpectrumsComponent`, `SortearPar`), [`SpectrumPickerArena.svelte`](../../src/lib/components/SpectrumPickerArena.svelte), [`SpectrumVisualBar.svelte`](../../src/lib/components/SpectrumVisualBar.svelte).

#### 12. `DicaTextualComponent`

- **Dados:** `Dica` (até 60 caracteres).
- **Função:** Higieniza a pista textual contra tags HTML e quebras de linha e despacha `SUBMETER_DICA`.
- **Código:** [`messages.go`](../../backend/internal/protocol/messages.go) (`TipoSubmeterDica`, `PayloadSubmeterDica`), [`sanitize.ts`](../../src/lib/engine/input/sanitize.ts) (`sanitizeClue`), [`RoundClueArena.svelte`](../../src/lib/components/RoundClueArena.svelte).

---

### Grupo D: Disputa, Conflito e Pontuação

#### 13. `LancePptComponent`

- **Dados:** `Lance` (`'pedra' | 'papel' | 'tesoura'`).
- **Função:** Captura a escolha do representante de equipe e envia a intenção tipada ao servidor.
- **Código:** [`contest.go`](../../backend/internal/entities/contest.go) (`PptMoveRequest`, `PptResultResponse`), [`session.go`](../../backend/internal/entities/session.go) (`PptContestState`), [`intent-factory.ts`](../../src/lib/engine/input/intent-factory.ts) (`createSubmitPptAction`), [`PptArena.svelte`](../../src/lib/components/PptArena.svelte).

#### 14. `ArbitroPptComponent`

- **Dados:** `PptContestState` (`ESCOLHA`, `CONTAGEM`, `RESULTADO`).
- **Função:** Abre a disputa, registra lances com sigilo até o fim da contagem de 3s, preenche ausentes após timeout de 20s e resolve vencedor ou empate.
- **Código:** [`ppt_arbiter.go`](../../backend/internal/components/ppt_arbiter.go) (`Abrir`, `RegistrarLance`, `Preencher`, `Arbitrar`), [`room_actor_ppt.go`](../../backend/internal/actor/room_actor_ppt.go).

#### 15. `RegraProximidadeComponent`

- **Dados:** Faixas de tolerância ($\le 2\%$: `+4`, $\le 6\%$: `+3`, $\le 12\%$: `+2`, $> 12\%$: `0`).
- **Função:** Calcula a pontuação oficial da rodada com base na diferença percentual entre meta e palpite e alimenta as zonas visuais de revelação.
- **Código:** [`proximity.go`](../../backend/internal/components/proximity.go) (`ProximityComponent.Calculate`), [`score-rules.ts`](../../src/lib/engine/update/score-rules.ts) (`calculateScore`, `SCORE_TIERS`), [`RoundRevealArena.svelte`](../../src/lib/components/RoundRevealArena.svelte).

---

### Grupo E: Placar, Estado da Sala e Moderação

#### 16. `BarraProgressoComponent`

- **Dados:** `PlacarA`, `PlacarB`, `MetaPontuacaoPadrao` (10 pontos).
- **Função:** Projeta o avanço das equipes no cabeçalho da sala durante a corrida até 10 pontos.
- **Código:** [`session.go`](../../backend/internal/entities/session.go), [`projections.ts`](../../src/lib/engine/render/projections.ts) (`getScoreBoardProjection`), [`RoomHeader.svelte`](../../src/lib/components/RoomHeader.svelte).

#### 17. `ModuladorTensaoComponent`

- **Dados:** `placarA`, `placarB`, `vencedor`, `motivoFim`.
- **Função:** Traduz liderança, empate e desfecho de partida (vitória padrão ou W.O.) em feedback visual nas marcas d'água das equipes e na tela de vitória.
- **Código:** [`projections.ts`](../../src/lib/engine/render/projections.ts) (`getScoreBoardProjection`, `getVictoryProjection`), [`TeamWatermarks.svelte`](../../src/lib/components/TeamWatermarks.svelte), [`VictoryArena.svelte`](../../src/lib/components/VictoryArena.svelte).

#### 18. `DisparadorRevancheComponent`

- **Dados:** `MotivoFim`, `Historico` (`[]RodadaResumo`).
- **Função:** Zera placares e histórico no `RoomActor` e reinicia diretamente para a disputa de PPT mantendo os participantes da sala.
- **Código:** [`room_actor_round.go`](../../backend/internal/actor/room_actor_round.go), [`messages.go`](../../backend/internal/protocol/messages.go) (`TipoRevanche`), [`game-socket.ts`](../../src/lib/network/game-socket.ts) (`revanche`), [`VictoryArena.svelte`](../../src/lib/components/VictoryArena.svelte).

#### 19. `ModeracaoLobbyComponent`

- **Dados:** `HostID`, `targetPlayerId`, mapas de banidos (`jogadoresBanidos`, `dispositivosBanidos`).
- **Função:** Permite ao anfitrião expulsar (`EXPULSAR_JOGADOR`) ou banir (`BANIR_JOGADOR`) participantes pelo menu `⋮` (`role="menu"`) no lobby, desconectando o alvo e bloqueando reingresso por `device_id` em caso de banimento.
- **Código:** [`room_actor_lobby.go`](../../backend/internal/actor/room_actor_lobby.go), [`messages.go`](../../backend/internal/protocol/messages.go), [`game-socket.ts`](../../src/lib/network/game-socket.ts) (`expulsarJogador`, `banirJogador`), [`device.ts`](../../src/lib/config/device.ts), [`LobbyArena.svelte`](../../src/lib/components/LobbyArena.svelte).
