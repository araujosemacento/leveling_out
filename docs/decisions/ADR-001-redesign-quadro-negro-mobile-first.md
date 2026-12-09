# ADR-001: Redesign em Estética de Quadro Negro e Giz (Mobile-First)

## Status

Accepted

## Date

2026-12-08

## Context

O front-end anterior acumulou múltiplas camadas decorativas concorrentes (motor WebGL2 Liquid Glass, botões neumórficos `.btn-soft-elevated`, dupla paleta Light/Dark em `data-theme`, e quatro famílias tipográficas utilitárias/estilizadas). Na prática, esse conjunto elevava o peso de manutenção, gerava conflitos entre estilos e afastava a interface da clareza imediata necessária para um _party game_ em dispositivos móveis.

Os novos mockups em construção no Figma definiram uma direção radicalmente simplista baseada em quadro negro escuro monocromático e escrita em giz branco, apoiada em uma hierarquia tipográfica de três fontes (`Playpen Sans`, `Yusei Magic`, `Sniglet`, além de `Fira Code` apenas para códigos técnicos de sala).

## Decision

Adotar oficialmente a estética de **quadro negro e giz** em superfície única escura (`#1c1c1c`) com abordagem **mobile-first** (`min-height: 100dvh`, `overflow-x: clip`, alvos táteis `>= 44px` e respeito a `prefers-reduced-motion`), removendo integralmente `src/lib/glass/`, `ThemeToggle`, `src/lib/stores/theme.ts`, `.btn-soft-elevated` e qualquer variação Light/Dark (`data-theme` e prefixo Tailwind `dark:`).

## Alternatives Considered

### Manter o tema Light/Dark sobre a nova estética

- Prós: preservava alternância de tema para preferência pessoal.
- Contras: contradiz a materialidade de quadro negro e exige manutenção dupla de contraste e tokens CSS em todas as telas futuras.
- Rejeitada: superfície única escura elimina complexidade e previne regressões de contraste como classes `dark:` órfãs.

### Adaptar os componentes antigos trocando apenas variáveis CSS

- Prós: menos arquivos removidos no curto prazo.
- Contras: preserva HTML inchado, classes Soft UI e estruturas em caixas/cards que vão contra o novo layout de lousa limpa.
- Rejeitada: reescrita enxuta reduz componentes acima de 500 linhas para esqueletos limpos abaixo de 170 linhas.

## Consequences

- Redução significativa de código morto e eliminação completa do pipeline WebGL2 no cliente.
- Regras automatizadas em `CONSTRAINTS.md` e `scripts/check-constraints.ts` passam a bloquear reintrodução de código visual legado, arquivos monolíticos e violações mobile-first.
- Telas futuras (`PPT`, `Espectro`, `Revelação`, `Vitória`) serão construídas do zero a partir dos novos mockups do Figma sobre esta base.
