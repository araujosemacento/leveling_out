# Constraints

Contrato de qualidade, acessibilidade mobile-first e simplicidade para o projeto **Leveling Out**.

## Floor (Sempre Imposto)

- Nenhum comentário de supressão novo em código ou testes: `@ts-ignore`, `@ts-expect-error`, `eslint-disable`.
- Nenhum stub não implementado (`throw new Error("Not implemented")`) ou `catch {}` literalmente vazio sem justificativa.
- Nenhum teste ignorado (`.skip`) ou removido sem justificativa explícita no histórico e neste contrato.
- Nenhum segredo em código-fonte.
- Este arquivo não deve ser enfraquecido para forçar a passagem de uma mudança.

## Enforced with Numbers

| Dimensão                    | Regra                                                                                            | Checked by                                   | Runs at     |
| :-------------------------- | :----------------------------------------------------------------------------------------------- | :------------------------------------------- | :---------- |
| **Tipagem**                 | Zero erros TypeScript e Svelte 5 runes                                                           | `bun run check`                              | tarefa/CI   |
| **Estilo & Lint**           | Zero erros ESLint e Prettier nos arquivos tocados                                                | `bun run lint`                               | tarefa/CI   |
| **Testes**                  | 100% da suíte verde sem `.skip`                                                                  | `bun test`                                   | tarefa/CI   |
| **Orçamento Contexto**      | `AGENTS.md` <= 9500 caracteres e links válidos                                                   | `bun run check:context`                      | tarefa/CI   |
| **Banimento Legado Visual** | Zero referências a `glass`, `theme`, `btn-soft-elevated`, `data-theme`, `dark:` e fontes antigas | `bun run check:constraints`                  | toda edição |
| **Teto de Tamanho de UI**   | Componentes `<= 300` linhas; páginas Svelte `<= 350` linhas                                      | `bun run check:constraints`                  | toda edição |
| **Mobile-First & A11y**     | `prefers-reduced-motion`, `overflow-x: clip`, alvos táteis `>= 44px`, zero larguras `>= 360px`   | `bun run check:constraints`                  | toda edição |
| **Orçamento de Bundle**     | Soma de `.js` + `.css` em `build/_app/immutable/` `<= 220 KB` brutos                             | `bun run build && bun run check:constraints` | fim tarefa  |

## Measured, Not Yet Enforced (Ratchets)

| Métrica                       | Valor Base Atual                        | Direção        |
| :---------------------------- | :-------------------------------------- | :------------- |
| Bundle estático (`immutable`) | 163.0 KB brutos (pós-limpeza)           | não crescer    |
| Testes automatizados passando | 101 casos (pós-retirada de 19 legados*) | apenas crescer |

\* Nota de rastreabilidade: na transição para o redesign em quadro negro e giz (ADR-001 e ADR-002), 19 casos exclusivos de subsistemas aposentados (`liquid-glass.test.ts`: 10, `theme.test.ts`: 3, `clue-envelope.test.ts`: 6) foram removidos junto com o código correspondente; os 99 testes de motor, input, projeções Zero Trust, rede e sandbox foram preservados e somados à suíte `tests/constraints/ui-foundation.test.ts`.

## Exceptions

| ID        | Regra | Caminho | Motivo | Responsável | Expira |
| :-------- | :---- | :------ | :----- | :---------- | :----- |
| (nenhuma) | n/a   | n/a     | n/a    | n/a         | n/a    |
