# ADR-002: Desacoplamento entre Limpeza de UI e Motor Distribuído

## Status

Accepted

## Date

2026-12-08

## Context

O redesign no Figma avança tela por tela, começando exclusivamente por `Início`, `Modal Usuário`, `Modal Sala Cheia` e `Lobby`. Manter os 13 componentes visuais antigos de fases posteriores (`PPT`, `Espectro`, `Dica`, `Palpite`, `Revelação`, `Vitória`) acoplados às rotas impediria simplificar o `layout.css`, os testes e o orçamento de contexto sem quebrar `svelte-check` ou manter código visual obsoleto em produção.

Ao mesmo tempo, a lógica distribuída em `src/lib/engine/`, `src/lib/network/`, `src/lib/config/` e `backend/` (Go `RoomActor`) está validada e testada, incluindo os 21 presets de contrato em `tests/sandbox/presets.ts`.

## Decision

Remover os 14 componentes visuais legados (incluindo `Header`, `TitleCard`, `RoomHeader`, `ThemeToggle` e todas as arenas pós-lobby) mantendo **100% intactos** `src/lib/engine/`, `src/lib/network/`, `src/lib/config/`, `backend/` e os 21 presets de `tests/sandbox/presets.ts`. Na rota `src/routes/[sala]/+page.svelte`, qualquer fase diferente de `LOBBY` exibe um placeholder estrutural mínimo com opção de retorno ao Lobby para o anfitrião até que o respectivo mockup no Figma seja desenhado.

## Alternatives Considered

### Manter as arenas antigas renderizando junto com o novo Lobby

- Prós: partida continuaria jogável visualmente com o layout antigo após o Lobby.
- Contras: exigiria manter todas as variáveis CSS antigas, Soft UI e código legado incompatível com a nova identidade, contaminando o contexto dos próximos ciclos.
- Rejeitada: contradiz a diretriz de eliminar o máximo possível do design antigo antes da reconstrução incremental.

### Reescrever também o motor cliente ou remover presets do sandbox

- Prós: reduziria ainda mais linhas de teste.
- Contras: destruiria cobertura comprovada de Zero Trust, cálculo de proximidade e reconciliação WebSocket sem ganho visual.
- Rejeitada: a separação Input / Update / Render existe exatamente para permitir trocar a pele visual sem reescrever regras do jogo.

## Consequences

- Os 99 testes unitários de motor, input, projeções, rede e sandbox continuam passando sem modificações.
- O próximo chat de implementação visual parte de um repositório limpo, focado exclusivamente em `Início`, `Modal Usuário`, `Modal Sala Cheia` e `Lobby`.
- O sandbox (`bun run sandbox`) continua navegando pelos 21 presets para validar estados Zero Trust de Lobby e o placeholder das fases seguintes.
