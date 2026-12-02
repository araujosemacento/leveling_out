# Constraints

Contrato de qualidade, desempenho e memória para o projeto **Leveling Out**.

## Floor (Sempre Imposto)

- Nenhum comentário de supressão novo em código ou testes: `@ts-ignore`, `@ts-expect-error`, `eslint-disable`.
- Nenhum stub não implementado (`throw new Error("Not implemented")`, `catch {}` vazio) ou código morto em produção.
- Nenhum teste ignorado (`.skip`) ou removido sem justificativa explícita no commit.
- Nenhum segredo em código-fonte.
- Este arquivo não deve ser enfraquecido para forçar a passagem de uma mudança.

## Enforced with Numbers

| Dimensão               | Regra                                                                           | Checked by                              | Runs at     |
| :--------------------- | :------------------------------------------------------------------------------ | :-------------------------------------- | :---------- |
| **Tipagem**            | Zero erros TypeScript e Svelte 5 runes                                          | `bun run check`                         | tarefa/CI   |
| **Estilo & Lint**      | Zero erros ESLint e Prettier nos arquivos tocados                               | `bun eslint .` / `bun prettier --check` | tarefa/CI   |
| **Testes**             | 100% da suíte verde sem `.skip`                                                 | `bun test`                              | tarefa/CI   |
| **Orçamento Contexto** | `AGENTS.md` <= 9500 caracteres e links válidos                                  | `bun run check:context`                 | tarefa/CI   |
| **Motor Liquid Glass** | Módulos <= 400 linhas, `low-power`, `FBO <= 0.75x`, API agnóstica, 0 supressões | `bun run check:constraints`             | toda edição |
| **Build Estático**     | Compilação limpa sem erros no Vite/SvelteKit                                    | `bun run build`                         | fim tarefa  |

## Measured, Not Yet Enforced (Ratchets)

| Métrica                                       | Valor Base Atual     | Direção        |
| :-------------------------------------------- | :------------------- | :------------- |
| Draw calls WebGL2 (bolhas + vidros instanced) | 3 por frame          | não crescer    |
| VRAM estimada (1200x800, DPR 2, FBO 0.65x)    | <= 9.0 MB            | não crescer    |
| Testes automatizados passando                 | 116 casos (997 exp.) | apenas crescer |

## Exceptions

| ID        | Regra | Caminho | Motivo | Responsável | Expira |
| :-------- | :---- | :------ | :----- | :---------- | :----- |
| (nenhuma) | n/a   | n/a     | n/a    | n/a         | n/a    |
