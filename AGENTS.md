# AGENTS.md: Guia Canônico do Projeto Leveling Out

Hub canônico de regras e navegação para o jogo multiplayer **Leveling Out**.

Guias em `docs/`: [Game Design](docs/agents/game-design.md) / [Arquitetura](docs/agents/architecture.md) / [Estilo Visual](docs/agents/style-guide.md) / [Roadmap](docs/agents/roadmap.md) / [ADR-001](docs/decisions/ADR-001-redesign-quadro-negro-mobile-first.md) / [ADR-002](docs/decisions/ADR-002-desacoplamento-limpeza-ui-motor.md) / [Handoff UI](docs/handoffs/chalk-ui-iteration.md) / [SGDD](docs/sgdd/sgdd.md) / [Entidades](docs/entidades/entidades.md) / [Componentes](docs/componentes/componentes.md) / [Diagramas](docs/diagramas/diagramas.md).

---

## 1. Mandamentos Inegociáveis

Leia [CONSTRAINTS.md](CONSTRAINTS.md) antes de editar e nunca o enfraqueça:

1. **Runtime Bun Exclusivo:** Use apenas `bun`. Proibido `node`, `npm`, `npx` ou `pnpm`.
2. **Zero Trust:** O front-end faz apenas Input e Render. O servidor Go detém autoridade exclusiva sobre Update (regras, pontuação e sigilo da `meta_oculta`).
3. **Composição por Entidades e Componentes:** Entidades agregam papéis amplos; componentes atômicos conferem capacidades.
4. **Sem Emojis:** Proibido usar emojis na interface ou textos.
5. **Sem Cards Genéricos:** Sem contêineres decorativos em formato de card ou caixas preenchidas. Elementos ficam riscados na lousa, salvo a moldura pontual de modais bloqueantes.
6. **Sem Travessões como Separadores:** Proibido usar `–`, `—` ou hífen como separador de títulos ou textos de UI. Use dois-pontos (`:`) ou barras (`/`).
7. **Sem Bullets Decorativos:** Proibido usar `●`, `○`, `•`, `▪`, `✓` ou círculos decorativos (`rounded-full` em pings).
8. **TypeScript Nativo:** Lógica e testes estritamente tipados em `.ts`, com ações em uniões discriminadas.
9. **Proibição de Commits e Pushes Autônomos:** Agentes nunca executam `git commit`, `git tag` ou `git push`; apenas sugerem o comando pronto ao usuário.
10. **Filosofia Ponytail:** Menor diff completo (YAGNI), seguindo `.agents/rules/ponytail.md`, sem cortar Zero Trust, segurança ou acessibilidade. Atalhos: `// shortcut: <limite>, <quando refatorar>`.

---

## 2. Game Loop

**Leveling Out** é um _party game_ de dedução social (0% a 100%):

1. _Lobby e Iniciativa:_ Ingresso via `/[sala]`, times Pato e Ganso e disputa de PPT.
2. _Core Loop:_ Escolha de espectro, dica conceitual, calibração na balança (desenho em giz no desktop ou arrasto vertical da pedra no mobile) e revelação (+4, +3, +2 ou 0 pontos).
3. _Conclusão:_ Turnos alternados até 10 pontos e revanche imediata.

---

## 3. Arquitetura: Input $\rightarrow$ Update $\rightarrow$ Sync & Render

- **Input (`src/lib/engine/input/`):** Sanitização (`sanitize.ts`) e intenções (`intent-factory.ts`).
- **Update (`backend/`):** Servidor Go em memória (`RoomActor`) com entidades (`entities/`) e componentes (`components/`).
- **Sync (`src/lib/network/`):** WebSocket full-duplex (`GameSocket`) e reconciliação determinística (`state-machine.ts`).
- **Render (`src/lib/engine/render/`):** Projeções puras `UI = f(State)` (`projections.ts`) com blindagem de `meta_oculta`.
- **Orquestrador (`src/lib/engine/game-engine.ts`):** Coordena ciclo e listeners da UI.

---

## 4. Mapa de Localização

Catalogação completa em [docs/agents/architecture.md](docs/agents/architecture.md#6-catálogo-exaustivo-de-localização-do-código-e-recursos).

| Domínio             | Localização                                                   | Papel                                                    |
| :------------------ | :------------------------------------------------------------ | :------------------------------------------------------- |
| **Motor Front-end** | `src/lib/engine/`                                             | Input, reducer determinístico, projeções e orquestrador. |
| **UI Mobile-First** | `src/lib/components/`, `src/routes/`, `src/routes/layout.css` | Telas em quadro negro e giz e tokens CSS.                |
| **Servidor Go**     | `backend/internal/` (`actor/`, `entities/`, `components/`)    | Goroutines por sala, Zero Trust e segredo em RAM.        |
| **Rede WebSocket**  | `backend/internal/protocol/` e `src/lib/network/`             | Protocolo full-duplex (`GameSocket`) e reconexão.        |
| **Dispositivo**     | `src/lib/config/device.ts`                                    | Persistência resiliente de `device_id`.                  |
| **ADRs e Handoffs** | `docs/decisions/` e `docs/handoffs/`                          | Decisões arquiteturais e retomada de sessão.             |
| **Regras**          | `CONSTRAINTS.md`, `docs/agents/`, `.agents/rules/`            | Limites numéricos, estilo e Ponytail.                    |

---

## 5. Identidade Visual: Quadro Negro e Giz

- **Tipografia:** `Playpen Sans` (`--font-title`), `Yusei Magic` (`--font-sub`), `Sniglet` (`--font-body`) e `Fira Code` (`--font-code`).
- **Superfície Única Escura e Mobile-First:** Fundo `#1c1c1c` e giz `#ffffff` em `src/routes/layout.css`, sem `data-theme` ou prefixo `dark:`, com `min-h-dvh`, `overflow-x: clip`, alvos táteis `>= 44px` e `prefers-reduced-motion`.
- **Ações e Divisões:** Botões em `Yusei Magic` sem caixas (traço inferior no hover com partículas de poeira de giz), filtros SVG `#chalk-regular` e `#chalk-thin`, cursor em giz (`static/chalk.png`) no desktop e colunas separadas apenas por linhas em giz.

---

## 6. Comandos CLI (Bun Exclusivo)

- Dev / Sandbox: `bun run dev` / `bun run sandbox`
- Testes / Tipos: `bun test` / `bun run check`
- Lint / Formatação: `bun run lint` / `bun run format`
- Restrições / Contexto: `bun run check:constraints` / `bun run check:context`
- Build: `bun run build`

---

## 7. Roadmap Ativo

Histórico das Fases 1 a 3 em [docs/agents/roadmap.md](docs/agents/roadmap.md).

### Fase 4: Redesign Mobile-First Quadro Negro e Giz (Concluída)

- [x] Limpeza do design legado (`src/lib/glass/`, Soft UI, Light/Dark e arenas antigas) preservando motor e backend (`ADR-001`, `ADR-002`).
- [x] Fundação CSS mobile-first, `CONSTRAINTS.md` (orçamento gzip `<= 95 KB`) e ADRs registrados.
- [x] Implementação visual dos mockups Figma de `Início`, `Modais` e `Lobby` (`docs/handoffs/chalk-ui-iteration.md`).
- [x] Implementação completa das arenas pós-lobby em quadro negro e giz (`PPT`, `Espectro`, `Dica`, `Palpite` com balança/pedra e desenho em giz com gravidade, `Revelação` e `Vitória` com revanche), estabilidade zero-CLS e texturas de giz.
