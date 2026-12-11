# Diagramas de Arquitetura, Entidades e Componentes

Modelagem visual das entidades, dos 19 componentes atômicos e do fluxo distribuído de **Leveling Out**.

Consulte as especificações relacionadas:

- [Entidades do Jogo](../entidades/entidades.md)
- [Catálogo de 19 Componentes Atômicos](../componentes/componentes.md)
- [SGDD do Jogo](../sgdd/sgdd.md)
- [Arquitetura Técnica do Motor](../agents/architecture.md)

---

## 1. Entidades e Instanciações de Domínio

```mermaid
flowchart TB
    subgraph LinhaSocial ["Coordenação e Presença Social"]
        direction LR
        subgraph SubE1 ["EntidadeParticipante"]
            direction TB
            E1["<b>EntidadeParticipante</b>"]
            P1["Jogador Individual"]
            P2["Equipe Coletiva"]
            E1 -->|Instanciação| P1
            E1 -->|Instanciação| P2
        end

        subgraph SubE2 ["EntidadeSessao"]
            direction TB
            E2["<b>EntidadeSessao</b>"]
            S1["SalaEstado"]
            S2["RodadaAtiva"]
            E2 -->|Instanciação| S1
            E2 -->|Instanciação| S2
        end
    end

    subgraph LinhaMecanica ["Artefatos e Mecânicas de Jogo"]
        direction LR
        subgraph SubE3 ["EntidadeArtefato"]
            direction TB
            E3["<b>EntidadeArtefato</b>"]
            A1["Balança de Pesos"]
            A2["Calibração de Peso"]
            A3["Carta de Espectro"]
            E3 -->|Instanciação| A1
            E3 -->|Instanciação| A2
            E3 -->|Instanciação| A3
        end

        subgraph SubE4 ["EntidadeDisputa"]
            direction TB
            E4["<b>EntidadeDisputa</b>"]
            D1["Disputa PPT"]
            D2["Julgamento de Proximidade"]
            E4 -->|Instanciação| D1
            E4 -->|Instanciação| D2
        end
    end

    subgraph LinhaResultados ["Progresso e Sintonia"]
        direction LR
        subgraph SubE5 ["EntidadePlacar"]
            direction TB
            E5["<b>EntidadePlacar</b>"]
            M1["Corrida de Pontuação"]
            M2["Métricas de Sintonia"]
            E5 -->|Instanciação| M1
            E5 -->|Instanciação| M2
        end
    end

    LinhaSocial ~~~ LinhaMecanica ~~~ LinhaResultados
```

---

## 2. Composição: Entidades $\times$ 19 Componentes Atômicos

```mermaid
flowchart TB
    subgraph LinhaSocial ["Coordenação e Presença Social"]
        direction LR
        subgraph SubE1 ["EntidadeParticipante"]
            direction TB
            EP["<b>EntidadeParticipante</b>"]
            EP --- C_Id["IdentidadeComponent"]
            EP --- C_Pres["PresencaRedeComponent"]
            EP --- C_Papel["PapelTurnoComponent"]
            EP --- C_Pontos["AcumuladorPontosComponent"]
        end

        subgraph SubE2 ["EntidadeSessao"]
            direction TB
            ES["<b>EntidadeSessao</b>"]
            ES --- C_Ciclo["CicloFasesComponent"]
            ES --- C_Prog["ProgressaoRodadaComponent"]
            ES --- C_Reconc["ReconciliacaoRedeComponent"]
            ES --- C_Mod["ModeracaoLobbyComponent"]
        end
    end

    subgraph LinhaMecanica ["Artefatos e Mecânicas de Jogo"]
        direction LR
        subgraph SubE3 ["EntidadeArtefato"]
            direction TB
            EA["<b>EntidadeArtefato</b>"]
            EA --- C_Area["AreaPesoComponent"]
            EA --- C_Sigilo["SigiloMetaComponent"]
            EA --- C_Arrasto["ArrastoAnalogicoComponent"]
            EA --- C_Polos["PolosSemanticosComponent"]
            EA --- C_Dica["DicaTextualComponent"]
        end

        subgraph SubE4 ["EntidadeDisputa"]
            direction TB
            ED["<b>EntidadeDisputa</b>"]
            ED --- C_Lance["LancePptComponent"]
            ED --- C_Arbitro["ArbitroPptComponent"]
            ED --- C_Regra["RegraProximidadeComponent"]
        end
    end

    subgraph LinhaResultados ["Progresso e Sintonia"]
        direction LR
        subgraph SubE5 ["EntidadePlacar"]
            direction TB
            EPL["<b>EntidadePlacar</b>"]
            EPL --- C_Barra["BarraProgressoComponent"]
            EPL --- C_Tensao["ModuladorTensaoComponent"]
            EPL --- C_Revanche["DisparadorRevancheComponent"]
        end
    end

    LinhaSocial ~~~ LinhaMecanica ~~~ LinhaResultados
```

---

## 3. Sequência do Ciclo Distribuído

```mermaid
sequenceDiagram
    autonumber
    actor Player as Jogador (Cliente)
    participant ClientEngine as Client Engine (Input / Sync / Render)
    participant ServerEngine as Servidor Go (RoomActor / Memória)

    Note over Player,ClientEngine: Fase 1: Input (Cliente)
    Player->>ClientEngine: Ação (Desenho/Arrasto na Balança, Dica, Lance PPT)
    ClientEngine->>ClientEngine: Sanitização Local e Cálculo de Área
    ClientEngine->>ServerEngine: Comando Tipado (WebSocket Full-Duplex)

    Note over ServerEngine: Fase 2: Update Autoritativo (Servidor)
    ServerEngine->>ServerEngine: Validação na Fila inbox do RoomActor
    ServerEngine->>ServerEngine: Sorteio, Arbitragem PPT ou Pontuação por Área
    ServerEngine->>ServerEngine: Atualização das Entidades em Memória
    ServerEngine-->>ClientEngine: Broadcast de Snapshot Projetado (Zero Trust)

    Note over ClientEngine,Player: Fase 3: Sincronização e Render (Cliente)
    ClientEngine->>ClientEngine: Reconciliação Local (gameReducer)
    ClientEngine->>Player: Projeção Visual UI = f(State) em Svelte 5
```

---

## 4. Topologia de Fluxo

```mermaid
flowchart LR
    subgraph Cliente_Input ["Front-end: Input"]
        direction TB
        I1["Desenho Giz / Toque / Teclado"]
        I2["Sanitização (sanitize.ts)"]
        I3["Intenções (intent-factory.ts)"]
        I1 --> I2 --> I3
    end

    subgraph Servidor_Update ["Back-end Go: Update (RoomActor)"]
        direction TB
        U1["Recepção WebSocket"]
        U2["Inbox Serializada do RoomActor"]
        U3["Área / Proximidade / Sorteio"]
        U4["Atualização em Memória"]
        U1 --> U2 --> U3 --> U4
    end

    subgraph Cliente_SyncRender ["Front-end: Sync e Render"]
        direction TB
        S1["GameSocket (WebSocket)"]
        S2["Reducer (state-machine.ts)"]
        S3["Projeções Puras (projections.ts)"]
        S4["Componentes Svelte 5 (Balança em Giz)"]
        S1 --> S2 --> S3 --> S4
    end

    I3 -->|Comandos WebSocket| U1
    U4 -->|Snapshots SYNC e SLIDER_STREAM| S1
```
