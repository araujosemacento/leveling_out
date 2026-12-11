# Diretrizes de Arquitetura: Leveling Out (Sistema Distribuído e Composição por Componentes)

## 1. Foco Exclusivo no Jogo Leveling Out

- O repositório atende exclusivamente à aplicação multiplayer **Leveling Out** (tela inicial, lobby, disputa PPT, escolha de espectro, dica, palpite na balança em giz, revelação e vitória com revanche).

## 2. Game Loop Distribuído: Input -> Update -> Sync e Render

1. **Input (Cliente):** Captura desenho em canvas (`ScaleDrawCanvas.svelte`), arrasto vertical da rocha, teclado (`role="slider"`), cliques e digitação. Aplica sanitização defensiva (`src/lib/engine/input/sanitize.ts`) e despacha intenções (`intent-factory.ts`) via WebSocket (`GameSocket`).
2. **Update (Servidor Go em Memória):** O `RoomActor` (`backend/internal/actor/`) executa em goroutine por sala com canal `inbox`. Valida regras, gera `meta_oculta` via `crypto/rand` (`secret_target.go`), calcula área da pedra (`rock_area.go`), arbitra PPT (`ppt_arbiter.go`) e computa pontuação (`proximity.go`).
3. **Sync (Cliente):** A máquina de estados (`src/lib/engine/update/state-machine.ts`) não arbitra regras locais; apenas reconcilia snapshots `SYNC` e streaming `SLIDER_STREAM` enviados pelo servidor.
4. **Render (Cliente):** Projeções puras ($UI = f(State)$ em `projections.ts`) alimentam componentes Svelte 5 (`$state`, `$derived`, `$props`), ocultando `meta_oculta` até `REVELACAO` ou `FIM_JOGO`.

## 3. Entidades e Componentes

1. **Entidades Abrangentes:** `EntidadeParticipante`, `EntidadeSessao`, `EntidadeArtefato`, `EntidadeDisputa` e `EntidadePlacar` agregam papéis amplos especificados na instanciação.
2. **Componentes Atômicos:** Os 19 componentes encapsulam dados ou comportamentos específicos (`AreaPesoComponent`, `SigiloMetaComponent`, `RegraProximidadeComponent`, `ArbitroPptComponent`, etc.).

## 4. Segurança (Zero Trust) e Tipagem

- **Autoritarismo do Servidor:** O cliente envia apenas comandos WS (`ESCOLHER_EQUIPE`, `INICIAR_PARTIDA`, `EXPULSAR_JOGADOR`, `BANIR_JOGADOR`, `DESFAZER_PARTIDA`, `LANCE_PPT`, `PRE_SELECIONAR_ESPECTRO`, `VOTAR_ESPECTRO`, `ESCOLHER_ESPECTRO`, `SUBMETER_DICA`, `SLIDER_MOVER`, `CONFIRMAR_PALPITE`, `REVANCHE`).
- **Sanitização Defensiva:** Dicas até 60 caracteres sem HTML, apelidos até 20 caracteres, palpite no intervalo `[0, 100]` e `sanitizeScaleDesenho` até `12288` bytes.
- **TypeScript Nativo:** Toda lógica e testes são estritamente tipados em `.ts` com ações em uniões discriminadas.

## 5. Composição no Cliente

- **Componentes Pontuais (`<= 300` linhas):** Arenas e elementos visuais em `src/lib/components/` mantêm responsabilidade única e encaixe zero-CLS.
- **Controladores Especializados:** `SliderDragController` (`slider-controller.ts`), `GameSocket` (`game-socket.ts`) e `haptics.ts` isolam arrasto tátil, rede e vibração.

## 6. Estilo Visual: Quadro Negro e Giz

- Superfície única `#1c1c1c` com giz `#ffffff` (`src/routes/layout.css`), fontes `Playpen Sans`, `Yusei Magic`, `Sniglet` e `Fira Code`, filtros SVG em `ChalkFilters.svelte` (`#chalk-regular`, `#chalk-thin`) e partículas CSS de poeira de giz com suporte a `prefers-reduced-motion`.

## 7. Servidor Go em Memória e WebSockets

- **Engine em RAM:** Servidor Go sem I/O de disco nem banco relacional (`CGO_ENABLED=0`).
- **WebSockets Full-Duplex:** Endpoint `/ws/salas/{codigo}` com `github.com/coder/websocket`, envio contínuo throttled por `requestAnimationFrame` (30 a 60 Hz) e escrita assíncrona em `ClientConn`.
- **Ciclo de Vida das Salas:** `LobbyHub` (`backend/internal/hub/lobby_hub.go`) varre e remove salas inativas após 30 minutos (`LimiteInatividadeSalas = 30 * time.Minute`).
