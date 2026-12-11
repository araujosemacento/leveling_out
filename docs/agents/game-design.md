# Game Design e Game Loop: Leveling Out

Regras de design, dinâmica social e fluxo da partida de **Leveling Out**, alinhados ao [SGDD](../sgdd/sgdd.md).

---

## 1. Visão Geral

**Leveling Out** é um _party game_ multiplayer de dedução social em duas equipes de dois jogadores. O objetivo é alinhar conceitos subjetivos em um espectro percentual contínuo (0% a 100%) usando uma balança de dois pratos riscada a giz (`ChalkScale`).

### O Desafio Central

- **Codificar:** O Codificador da equipe ativa visualiza na balança uma meta percentual secreta representada pelo peso da pedra (`fluent-emoji-flat:rock`) e escreve uma pista textual (até 60 caracteres) ligada à carta de espectro bipolar (ex.: "Anônimo / Famoso").
- **Decodificar:** O Palpiteiro lê a pista e ajusta o peso equivalente na balança desenhando em giz no prato (desktop, com preenchimento e gravidade ao soltar), arrastando verticalmente a pedra (mobile) ou usando o teclado (`role="slider"`).

### Os 3 Pilares

1. **Peso Oculto na Balança:** Meta secreta (5% a 95%) convertida em área assinada (`signedAreaPx2`), visível apenas ao Codificador até a revelação.
2. **Gerar Pistas:** Comunicação livre em texto sanitizado baseada no repertório compartilhado da dupla.
3. **Acerto Aproximado:** Pontuação graduada pela diferença absoluta $\Delta = |\text{meta} - \text{palpite}|$.

---

## 2. Fluxo da Partida

### Etapa 1: Acesso, Lobby e Iniciativa

1. Os jogadores entram pela tela inicial (`/`) informando ou gerando um código de sala e definem o apelido em modal bloqueante ao acessar `/[sala]`.
2. No Lobby em quadro negro e giz, até 4 jogadores distribuem-se nas colunas **Pato** (máx. 2), **Aleatório** e **Ganso** (máx. 2).
3. O anfitrião (`is_host`) possui menu de moderação (`⋮`) para **expulsar** (`EXPULSAR_JOGADOR`) ou **banir** (`BANIR_JOGADOR`) participantes no lobby e libera a partida ao completar 4 jogadores.
4. Jogadores em `ALEATORIO` são distribuídos pelo servidor para fechar 2 contra 2, iniciando a disputa de **Pedra, Papel e Tesoura (PPT)** entre os representantes das equipes. Quem vence inicia a primeira rodada.

### Etapa 2: Core Loop da Rodada

1. **Escolha de Espectro (30s):** O servidor sorteia duas cartas do baralho de 150 espectros. O parceiro pode votar na preferência e o Líder confirma a carta dentro de 30 segundos.
2. **Dica (Codificador):** O servidor sorteia a meta secreta (5% a 95%); o Codificador observa o peso na balança e envia uma dica de até 60 caracteres.
3. **Palpite (Palpiteiro):** O Palpiteiro calibra o peso na balança em tempo real para toda a sala até confirmar o palpite.
4. **Revelação e Pontuação:** A meta real e o palpite são exibidos na balança e na faixa horizontal do espectro (`SpectrumVisualBar`) com zonas coloridas de pontuação.

### Alternância Obrigatória de Papéis e Liderança

- Na primeira rodada da equipe, o representante no PPT lidera a primeira escolha de espectro e o servidor sorteia quem começa como Codificador e Palpiteiro.
- A cada novo turno da equipe, liderança, Codificador e Palpiteiro alternam compulsoriamente entre os dois integrantes da dupla.

### Etapa 3: Conclusão e Revanche

Os turnos alternam entre Pato e Ganso até uma equipe somar **10 pontos** (ou vencer por W.O. em caso de abandono). A tela final exibe vencedor, métricas, histórico colapsável e ação de **Revanche** imediata na mesma sala.

---

## 3. Pontuação e Canal do Fluxo

| Faixa   | Margem ($\Delta$)         | Pontos | Resultado      |
| :------ | :------------------------ | :----- | :------------- |
| Faixa 1 | $\Delta \le 2\%$          | `+4`   | Na Mosca       |
| Faixa 2 | $3\% \le \Delta \le 6\%$  | `+3`   | Muito Perto    |
| Faixa 3 | $7\% \le \Delta \le 12\%$ | `+2`   | Perto          |
| Faixa 4 | $\Delta > 12\%$           | `0`    | Fora da Margem |

O erro ($\Delta > 12\%$) não retira pontos acumulados, mas zera a rodada e entrega o turno ao adversário. O placar comparativo no cabeçalho (`RoomHeader`) sustenta a tensão competitiva até o limite de 10 pontos.
