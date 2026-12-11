# Roadmap de Desenvolvimento: Leveling Out

Registro consolidado da evolução do projeto **Leveling Out**.

---

## Fases 1 a 3: Arquitetura Base e Backend em Memória (Concluídas e Superadas Visualmente)

As três primeiras fases estabeleceram o núcleo técnico que sustenta o jogo atual e descontinuaram os protótipos iniciais (`p5.js`, PocketBase/SSE e o antigo sistema visual Light/Dark com tubo de ensaio):

- **Motor Front-end (`src/lib/engine/`):** Separação `Input -> Update -> Sync & Render` em TypeScript com uniões discriminadas, sanitização defensiva, feedback háptico e projeções puras com sigilo da `meta_oculta`.
- **Servidor Go Autoritativo (`backend/`):** Arquitetura Actor Pattern em memória (`RoomActor` por sala, canal `inbox`, `LobbyHub` com limpeza por inatividade de 30 minutos) e WebSockets full-duplex (`github.com/coder/websocket`) com streaming em 30 a 60 Hz.
- **Regras Centrais:** Quórum de 4 jogadores, sorteio de aleatórios, moderação no lobby, arbitragem de PPT (prazo de 20s e contagem de 3s), alternância compulsória de papéis, baralho de 150 espectros e revanche na mesma sala.

---

## Fase 4: Redesign Mobile-First em Quadro Negro e Giz (Concluída)

- [x] Remoção do sistema visual legado (`src/lib/glass/`, Soft UI, Light/Dark e arenas antigas) preservando motor, rede e servidor Go (`ADR-001`, `ADR-002`).
- [x] Fundação CSS em `src/routes/layout.css`, tokens de quadro negro (`Playpen Sans`, `Yusei Magic`, `Sniglet`, `Fira Code`), cursor de giz (`static/chalk.png`) e contrato automatizado em `CONSTRAINTS.md` (`<= 95 KB` gzip).
- [x] Implementação de `Início`, `NicknameModal`, `ChalkboardModal`, `LobbyArena` e `RoomHeader` com menu de expulsão e banimento (`⋮`).
- [x] Implementação completa das arenas de partida: `PptArena`, `SpectrumPickerArena`, `RoundClueArena`, `RoundGuessArena` (`ChalkScale`, `FluentRockIcon`, `ScaleDrawCanvas` com queda por gravidade no desktop e arrasto vertical no mobile), `RoundRevealArena` (`SpectrumVisualBar`) e `VictoryArena` (placar final, W.O., histórico colapsável e revanche).
- [x] Estabilidade zero-CLS, filtros SVG em `ChalkFilters.svelte` (`#chalk-regular`, `#chalk-thin`), partículas CSS de poeira de giz e suporte a `prefers-reduced-motion`.
