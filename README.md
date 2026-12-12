# Leveling Out

> Party game web multijogador sobre dedução em um quadro-negro. 
> 
> Desenvolvido pra disciplina de Programação para Jogos.

## Integrantes

- **Emilly Lima :** 540576
- **Gabriel Melo :** 536093

---

## 1. O Jogo

### Narrativa e Objetivo
No **Leveling Out**, duas equipes (**Patos** contra **Gansos**) entram numa partida 2v2. A cada rodada, uma dupla tenta alinhar ideias subjetivas dentro de uma escala de `0%` a `100%`. A primeira equipe a alcançar **10 pontos** vence.

### Estética, Mecânica da Balança e Sons
- **Estética :** Quadro-negro com cursor de giz (no desktop).
- **Mecânica central :** A escala de `0%` a `100%` é representada por uma balança de dois pratos riscada a giz. No computador, o jogador desenha ou apaga na lousa. No celular, ele arrasta o o ícone no eixo vertical.
- **Pontuação por proximidade de área :** Quanto mais próxima a área desenhada for da meta secreta, maior a pontuação da rodada:
  - **Na Mosca** (diferença até `2%`) : `+4 pontos`
  - **Muito Perto** (diferença até `6%`) : `+3 pontos`
  - **Perto** (diferença até `12%`) : `+2 pontos`
  - **Fora da Margem** (acima de `12%`) : `0 pontos`
- **Sons e feedback :** Mobile tem feedback de vibração, mas uma trilha ambiente e efeitos sonoros de giz/revelação só constam no backlog futuro do SGDD.

### Papéis na Partida
Os "personagens" são papéis dinâmicos dentro das equipes **Pato** e **Ganso**. Existe revezamento obrigatório de liderança e funções a cada turno da dupla:
- **Anfitrião :** Modera o lobby (pode expulsar/banir jogadores) e inicia a partida ao completar uma party de 4 jogadores.
- **Líder :** Confirma qual das duas cartas de espectro será jogada na rodada (o parceiro pode votar).
- **Codificador :** Vê a meta secreta na balança e escreve uma dica conceitual.
- **Palpiteiro :** Lê a dica e tenta calibrar a balança sobre a área estimada.

### Fluxo Completo de Gameplay

![Fluxo de Gameplay](https://github.com/user-attachments/assets/1f404a10-2c81-4695-82f2-50ff2b5dc1ac)

O jogador entra pela **Tela Inicial**, informa seu **Apelido** e acessa o **Lobby** da sala (`/[sala]`). Definidas as duplas, uma disputa de Pedra, Papel e Tesoura (**Iniciativa**) decide quem começa. Em cada turno ocorrem a Escolha do **Espectro**, **Dica**, **Palpite** e **Revelação**, alternando equipes até a **Vitória / Derrota** (10 pontos) com a opção de partidas de revanche.

---

## 2. Arquitetura

O **Leveling Out** adapta alguns padrões de programação de jogos, mas mantem toda a autoridade das regras no **servidor** e deixa o navegador focado em entrada e exibição.

### Máquina de Estados

![Máquina de Estados](https://github.com/user-attachments/assets/4b64ae1b-4e53-477e-aa37-657e3d358e5f)

O ciclo da partida segue uma máquina de estados controlada no servidor, impedindo ações fora de hora ou fora do papel ativo. A fase `INICIATIVA` tem subestados próprios (`ESCOLHA`, `CONTAGEM` e `RESULTADO`, reiniciando automaticamente em caso de `Empate`). Depois da `REVELACAO`, se nenhuma equipe alcançou 10 pontos, o jogo alterna o time e retorna pra `ESCOLHA_ESPECTRO`. Se uma equipe alcança 10 pontos ou mais, segue para `FIM_JOGO` com retorno opcional por `Revanche`. O navegador, única e exclusivamente, espelha o estado oficial recebido do servidor.

### Eventos e Padrão Observer

![Eventos e Observer](https://github.com/user-attachments/assets/2e59c9a6-1e8b-4dce-a8e1-e497726e1344)

Todas as ações dos jogadores (escolher equipe, iniciar, lance de iniciativa, votar ou confirmar espectro, enviar dica, mover palpite e revanche) entram em uma **fila de eventos** da sala e são processadas uma por vez em ordem. Quando a partida passa por uma atualização, o **Observador** notifica cada tela filtrando o que cada papel tem permissão para ver. Exemplo: Só o **Codificador** recebe a meta a ser atingida. O **Palpiteiro** e os outros jogadores recebem o estado com a meta ocultada. No navegador, a interface observa o motor local que espelha os dados recebidos do servidor e redesenha a tela sob demanda.

### Game Loop Adaptado

![Game Loop Adaptado](https://github.com/user-attachments/assets/0dedf51d-e2d7-46e8-99ab-573e01feb455)

O **Leveling Out** não simula física contínua nem colisões a cada frame. Então, dispensamos um laço de atualização: o servidor acorda sob demanda quando chega um evento de jogador e mantém só um **relógio de prazos** em memória, enquanto a interface só redesenha quando acontece alguma mudança de estado.

### Componentes

![Entidades e Componentes](https://github.com/user-attachments/assets/e22b1e5d-3a53-45c3-87b2-7b27aa9143c6)

Seguimos uma composição que tem precedência para o **servidor**:
- **Entidades no servidor :** `Sessão da Sala`, `Participantes` e `Disputas`.
- **Componentes do servidor :** 
  - `Árbitro PPT` que decide a iniciativa
  - `Segredo` que sorteia a meta a ser alcançada
  - `Espectros` gerencia o baralho de 150 opções
  - `Proximidade` calcula a faixa de pontos
  - `Área` que mede e compara o peso desenhado.
- **Camada do navegador :** Agrupados em três blocos que tem a mesma função pra diferentes elementos na tela : `Captura de Entrada` (toque, desenho e texto), `Conexão e Estado` (enviam de ações e recebem as atualizações remotas) e `Interfaces` (as telas e a balança visual que recebem mudanças dinâmicas).

### Gerenciamento de Salas


![LobbyHub vs. Singleton](https://github.com/user-attachments/assets/5004e021-42ac-42b7-a481-0884fe5c66f3)

O gerenciador de salas compartilha com o padrão **Singleton** a ideia de existir um único ponto central no servidor em execução para localizar ou criar salas em memória pelo código. Só que, tentamos evitar problemas clássicos do Singleton:
1. Não existe acesso global estático, porque gerenciador é criado na inicialização do servidor e entregue só às rotas (links/salas) que precisam dele.
2. Não tem regras, nem placar, dentro do hub. Cada sala fica isolada em memória com seu próprio estado e componentes.
3. Além disso, é possível criar múltiplos gerenciadores independentes sem que uma partida interfira em outra.

---

## 3. Navegação da Documentação e Código

| Área | Localização | Conteúdo |
| :--- | :--- | :--- |
| **SGDD** | `docs/sgdd/sgdd.md` | Fluxo do jogo e listas de produção. |
| **Game Design** | `docs/agents/game-design.md` | Os pilares mecânicos, dinâmica de turnos e faixas de pontuação. |
| **Entidades e Componentes** | `docs/entidades/entidades.md` / `docs/componentes/componentes.md` | Modelagem das entidades conceituais e componentes. |
| **Diagramas e Decisões** | `docs/diagramas/diagramas.md` / `docs/decisions/` | Diagramas estruturais e registros de decisão. |
| **Cliente Web** | `src/` | Motor TypeScript, interface em Svelte e as telas em `src/routes/`. |
| **Servidor** | `backend/` | Servidor em Go (é um submódulo do repositório, então pra dar uma olhada é preciso fazer um pull à parte). |
| **Assets** | `static/` | Servidos na raiz pública pelo Svelte (ícones, giz do mouse e mídias). |
