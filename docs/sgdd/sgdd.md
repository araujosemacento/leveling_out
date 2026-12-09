# Leveling Out

## Short Game Design Document

### Integrantes

- **Gabriel Melo :** 536093
- **Emilly Lima :** 540576

---

## 1. História

Num mundo saturado de opiniões divergentes, duas equipes rivais colocam sua sintonia à prova em uma lousa de calibragem social. O desafio consiste em decodificar o raciocínio dos parceiros alinhando conceitos subjetivos do cotidiano ao longo de um espectro percentual contínuo (0% a 100%), representado visualmente por uma balança de dois pratos riscada a giz. A equipe que alcançar primeiro 10 pontos vence e comprova a melhor telepatia social.

---

## 2. Fluxo do Jogo

### Acesso, Lobby e Moderação

O jogador acessa a tela inicial (`/`) em quadro negro e giz, digita ou gera o código da sala e confirma a entrada. Ao abrir `/[sala]` (diretamente ou por link compartilhado), um modal bloqueante com moldura de madeira pede o apelido do jogador (ou exibe aviso de **Sala cheia** caso a sala já tenha atingido o limite de 4 participantes ou iniciado a partida). O cliente realiza handshake Zero Trust via WebSocket full-duplex com o servidor Go em memória (`RoomActor`), que valida sessão por `device_id`.

No Lobby, o código da sala aparece com ação de cópia do link de convite e os jogadores se distribuem em tempo real entre **Pato** (máx. 2), **Aleatório** e **Ganso** (máx. 2). O anfitrião possui menu de moderação (`⋮`) para expulsar ou banir participantes e libera a partida ao atingir o quórum de 4 jogadores.

### Iniciativa (Pedra, Papel e Tesoura)

Antes da primeira rodada, um representante de cada equipe disputa uma partida de Pedra, Papel e Tesoura com contagem determinística. Em caso de empate, o confronto é reemitido na hora; quem vencer conquista a iniciativa da primeira rodada.

### Escolha de Espectro

A equipe ativa recebe duas cartas bipolares sorteadas pelo servidor. O Líder da rodada tem 30 segundos para confirmar o espectro escolhido enquanto seu parceiro pode sinalizar preferência votando na carta. O servidor alterna compulsoriamente os papéis de Codificador e Palpiteiro e a liderança a cada turno da equipe.

### Dica (Codificador)

Definido o espectro, o servidor Go sorteia secretamente a meta percentual (5% a 95%) e calcula a área alvo equivalente sobre o ícone vetorial de rocha (`fluent-emoji-flat:rock`): `0%` equivale a `72px` (`2873,38 px²`) no prato esquerdo, `50%` equivale a `0px` (balança nivelada) e `100%` equivale a `72px` no prato direito. Sob o princípio Zero Trust, apenas o Codificador visualiza a balança inclinada com a meta secreta e envia uma pista textual sanitizada (até 60 caracteres); os demais jogadores veem uma mensagem de espera.

### Palpite (Palpiteiro)

A dica aparece para todos na lousa e o Palpiteiro assume o controle da balança:

- **Desktop (mouse e cursor de giz):** o jogador desenha livremente em giz sobre um dos pratos segurando o botão esquerdo (a forma é preenchida ao soltar) ou apaga trechos segurando o botão direito; a área desenhada em pixels é calculada em tempo real no canvas e transmitida ao vivo para toda a sala.
- **Mobile (toque):** o jogador toca em um prato para posicionar a rocha em tamanho inicial e arrasta verticalmente para aumentar (em direção ao topo) ou diminuir (em direção à base) a altura do ícone.
- **Acessibilidade por teclado:** controle `role="slider"` com setas, `PageUp`/`PageDown`, `Home` e `End`.

### Revelação e Pontuação

Confirmado o palpite, todos visualizam a comparação na balança entre meta e palpite junto a uma faixa horizontal do espectro com zonas pastéis de pontuação:

- **Na Mosca** (diferença até 2%): `+4 pontos`
- **Muito Perto** (diferença até 6%): `+3 pontos`
- **Perto** (diferença até 12%): `+2 pontos`
- **Fora da Margem** (diferença acima de 12%): `0 pontos`

Se nenhuma equipe atingir 10 pontos, o turno alterna para a outra equipe na rodada seguinte.

### Resiliência e Fim de Partida

Em caso de queda de conexão durante a partida, o servidor preserva o assento via `device_id` para reconexão autoritativa e exibe o status aos participantes, permitindo ao anfitrião desfazer a partida para retornar ao Lobby ou encerrar por W.O. Quando uma equipe alcança 10 pontos (ou vence por W.O.), a partida segue para a Tela de Vitória com placar final, resumo de sintonia e opção de Revanche imediata na mesma sala.

---

## 3. Listas de Produção (Backlog Real)

### Arte e UI (Quadro Negro e Giz)

- [x] Sistema visual único em quadro negro (`#1c1c1c`) e giz (`#ffffff`), mobile-first (`360px` a `1920px`)
- [x] Tipografia canônica (`Playpen Sans`, `Yusei Magic`, `Sniglet` e `Fira Code`) e alvos táteis `>= 44px`
- [x] Cursor de giz customizado para desktop (`chalk.png`) e botões com sublinhado animado em giz
- [x] Tela inicial (`/`), tooltip acessível de ajuda (`ActionTip`) e moldura de madeira em CSS para modais
- [x] Modais bloqueantes de apelido (`Usuário`) e lotação/andamento (`Sala cheia`)
- [x] Lobby tripartite (`Pato`, `Aleatório`, `Ganso`), cópia de link e menu de moderação (`⋮`) do anfitrião
- [x] Arena de Iniciativa (PPT) com ícones vetoriais em giz e contagem regressiva
- [x] Arena de Escolha de Espectro com votação cooperativa do parceiro e confirmação do líder
- [x] Balança de pesos em SVG (`ChalkScale`), ícone escalável `fluent-emoji-flat:rock` (`FluentRockIcon`) e canvas de desenho/borracha em giz (`ScaleDrawCanvas`)
- [x] Arenas de Dica, Palpite e Revelação com faixa visual do espectro e zonas pastéis de pontuação (`SpectrumVisualBar`)
- [ ] Tela de Vitória Final e Revanche (`VictoryArena.svelte`) substituindo o placeholder da fase `VITORIA`
- [ ] Atualização do favicon (`favicon.svg`) para a identidade de quadro negro e giz

### Programação e Infraestrutura

- [x] Front-end Svelte 5 + Tailwind v4 com runtime exclusivo Bun e motor determinístico (`Input -> Update -> Render`)
- [x] Servidor Go nativo em memória (`RoomActor`) com WebSockets full-duplex e arbitragem autoritativa
- [x] Handshake Zero Trust, identificação por `device_id`, sanitização defensiva de apelidos/dicas e sigilo inviolável da `meta_oculta`
- [x] Quórum de 4 jogadores, sorteio de aleatórios, expulsão/banimento pelo anfitrião e reconexão de assento
- [x] Arbitragem concorrente de PPT com desempate automático e alternância compulsória de papéis
- [x] Cálculo geométrico real da área SVG de `fluent-emoji-flat:rock` no backend Go (`rock_area.go`) e front-end (`rock-area.ts`)
- [x] Streaming em tempo real de área/desenho (`SLIDER_MOVER`) e cálculo de pontuação por proximidade de área
- [x] Suíte de testes (`bun test`, `go test ./...`), 21 presets de Sandbox, `svelte-check`, ESLint e `check-constraints.ts`
- [x] Implementação da projeção `getVictoryProjection`, `socket.revanche()` e handler `handleRevanche` no Go
- [ ] Integração da Tela de Vitória/Revanche na rota `[sala]` respeitando o teto de linhas e o orçamento de bundle (`<= 220 KB`)

### Áudio (Opcional Futuro)

- [ ] Trilha ambiente de quadro negro para lobby, disputa de PPT, rodada e tela final
- [ ] Efeitos sonoros (SFX): risco de giz, envio de dica, confirmação de palpite, revelação por faixa de pontos e revanche
