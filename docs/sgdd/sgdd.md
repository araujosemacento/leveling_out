# Leveling Out

## Short Game Design Document

### Integrantes

- **Gabriel Melo :** 536093
- **Emilly Lima :** 540576

---

## 1. Visão Geral

**Leveling Out** é um _party game_ multiplayer de dedução social para duas equipes de dois jogadores. A cada rodada, uma equipe tenta alinhar um conceito subjetivo do cotidiano ao longo de um espectro percentual contínuo (0% a 100%), representado por uma balança de dois pratos riscada a giz. Vence a primeira equipe a somar 10 pontos.

---

## 2. Fluxo do Jogo

### Acesso, Lobby e Moderação

O jogador entra pela tela inicial (`/`), informa ou gera um código de sala e acessa `/[sala]`. Ao abrir a sala, um modal pede o apelido do participante (ou exibe aviso de **Sala cheia** se a sala já tiver 4 jogadores ou partida em andamento). O cliente conecta via WebSocket com o servidor Go em memória (`RoomActor`), que valida a sessão por `device_id`.

No Lobby, o código da sala e o link de convite ficam disponíveis para cópia, enquanto os jogadores escolhem entre **Pato** (máx. 2), **Aleatório** e **Ganso** (máx. 2). O anfitrião possui menu de moderação (`⋮`) para expulsar ou banir participantes e libera a partida ao atingir 4 jogadores.

### Iniciativa (Pedra, Papel e Tesoura)

Antes da primeira rodada, um representante de cada equipe disputa Pedra, Papel e Tesoura com contagem de 3 segundos e prazo de 20 segundos por lance. Em caso de empate, a disputa reinicia automaticamente após 3,5 segundos; o vencedor inicia a primeira rodada.

### Escolha de Espectro

A equipe ativa recebe duas cartas bipolares sorteadas do baralho de 150 espectros. O Líder da rodada tem 30 segundos para confirmar a carta escolhida enquanto o parceiro pode indicar preferência votando em uma das opções. Os papéis de Codificador e Palpiteiro e a liderança alternam compulsoriamente entre a dupla a cada turno da equipe.

### Dica (Codificador)

Com o espectro definido, o servidor sorteia secretamente a meta percentual (5% a 95%) e calcula a área alvo equivalente para o ícone de rocha (`fluent-emoji-flat:rock`): `0%` equivale a `72px` (`2873,38 px²`) no prato esquerdo, `50%` equivale a `0px` (balança nivelada) e `100%` equivale a `72px` no prato direito. Apenas o Codificador visualiza a balança inclinada com a meta e envia uma pista textual (até 60 caracteres); os demais participantes aguardam.

### Palpite (Palpiteiro)

A dica é exibida na lousa e o Palpiteiro ajusta o peso equivalente na balança:

- **Desktop (mouse e cursor de giz):** desenha livremente em giz sobre um dos pratos segurando o botão esquerdo (a forma preenche e assenta por gravidade ao soltar) ou apaga trechos com o botão direito; a área desenhada em pixels é convertida em tempo real e transmitida à sala.
- **Mobile (toque):** toca em um prato para posicionar a rocha em tamanho inicial e arrasta verticalmente para aumentar (para cima) ou diminuir (para baixo) a altura do ícone, com feedback tátil.
- **Acessibilidade por teclado:** controle `role="slider"` com setas, `PageUp`/`PageDown`, `Home` e `End`.

### Revelação e Pontuação

Confirmado o palpite, todos veem na balança a meta junto ao palpite e a faixa horizontal do espectro (`SpectrumVisualBar`) com as zonas de pontuação baseadas na diferença $\Delta = |\text{meta} - \text{palpite}|$:

- **Na Mosca** ($\Delta \le 2\%$): `+4 pontos`
- **Muito Perto** ($3\% \le \Delta \le 6\%$): `+3 pontos`
- **Perto** ($7\% \le \Delta \le 12\%$): `+2 pontos`
- **Fora da Margem** ($\Delta > 12\%$): `0 pontos`

Se nenhuma equipe atingir 10 pontos, o servidor avança automaticamente em 6,5 segundos e passa o turno para a equipe adversária.

### Resiliência e Fim de Partida

Se um jogador perder a conexão durante a partida, o servidor mantém seu assento por `device_id` e exibe o status de desconexão na sala, permitindo ao anfitrião desfazer a partida (retorno ao Lobby) ou encerrar por W.O. Quando uma equipe alcança 10 pontos ou vence por W.O., a partida exibe a Tela de Vitória com placar final, histórico colapsável e botão de Revanche imediata.

---

## 3. Listas de Produção

### Arte e UI (Quadro Negro e Giz)

- [x] Sistema visual único em quadro negro (`#1c1c1c`) e giz (`#ffffff`), mobile-first (`360px` a `1920px`)
- [x] Tipografia oficial (`Playpen Sans`, `Yusei Magic`, `Sniglet` e `Fira Code`) e alvos táteis `>= 44px`
- [x] Cursor de giz no desktop (`chalk.png`) e botões com sublinhado animado em giz
- [x] Tela inicial (`/`), dica acessível (`ActionTip`), moldura em CSS para modais e favicon em giz (`favicon.svg`)
- [x] Modais bloqueantes de apelido (`Usuário`) e lotação/andamento (`Sala cheia`)
- [x] Lobby tripartite (`Pato`, `Aleatório`, `Ganso`), cópia de link e menu de moderação (`⋮`) do anfitrião
- [x] Arena de Iniciativa (PPT) com mãos anatômicas em giz e contagem regressiva
- [x] Arena de Escolha de Espectro com votação do parceiro e confirmação do líder
- [x] Balança de pesos em SVG (`ChalkScale`), rocha escalável (`FluentRockIcon`) e canvas de desenho/borracha (`ScaleDrawCanvas`)
- [x] Arenas de Dica, Palpite, Revelação (`SpectrumVisualBar`) e Vitória (`VictoryArena`) integradas à rota `[sala]`

### Programação e Infraestrutura

- [x] Front-end Svelte 5 + Tailwind v4 com runtime Bun e arquitetura `Input -> Update -> Sync & Render`
- [x] Servidor Go em memória (`RoomActor`) com WebSockets full-duplex e validação no servidor
- [x] Identificação resiliente por `device_id`, sanitização de apelidos/dicas e sigilo da `meta_oculta` até a revelação
- [x] Quórum de 4 jogadores, sorteio de aleatórios, expulsão/banimento pelo anfitrião e reconexão de assento
- [x] Arbitragem de PPT com desempate automático e alternância compulsória de papéis
- [x] Cálculo geométrico de área da rocha `fluent-emoji-flat:rock` no servidor (`rock_area.go`) e cliente (`rock-area.ts`)
- [x] Streaming em tempo real de área/desenho (`SLIDER_MOVER`) e cálculo de pontuação por proximidade
- [x] Suíte de testes (`bun test`, `go test ./...`), presets de Sandbox, `svelte-check`, ESLint e `check-constraints.ts` dentro do teto `<= 95 KB` gzip

### Áudio (Opcional Futuro)

- [ ] Trilha ambiente para lobby, disputa de PPT, rodada e tela final
- [ ] Efeitos sonoros (SFX): risco de giz, envio de dica, confirmação de palpite, revelação e revanche
