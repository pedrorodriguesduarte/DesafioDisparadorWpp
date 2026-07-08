# 📱 Disparador WhatsApp — Plataforma de Automação de Mensagens

Sistema **SaaS completo** para gerenciar contatos, campanhas de disparo em massa e funis de automação via WhatsApp, construído com **WPPConnect**, **Node.js**, **SQLite** e **React**.

---

## 🗂️ Índice

1. [Visão Geral](#-visão-geral)
2. [Tecnologias](#-tecnologias)
3. [Arquitetura do Sistema](#-arquitetura-do-sistema)
4. [Estrutura de Pastas](#-estrutura-de-pastas)
5. [Banco de Dados](#-banco-de-dados)
6. [Como Instalar e Rodar](#-como-instalar-e-rodar)
7. [Conectar o WhatsApp](#-conectar-o-whatsapp)
8. [Funcionalidades Detalhadas](#-funcionalidades-detalhadas)
9. [API Reference](#-api-reference)
10. [WebSocket (Tempo Real)](#-websocket-tempo-real)
11. [Variáveis de Ambiente](#-variáveis-de-ambiente)
12. [Fluxo de Envio Passo a Passo](#-fluxo-de-envio-passo-a-passo)
13. [Checklist do Desafio](#-checklist-do-desafio)

---

## 🎯 Visão Geral

O sistema permite:

- **Importar contatos** em massa via CSV
- **Criar campanhas** de disparo com mensagem personalizada e delay aleatório por contato (anti-spam)
- **Criar funis de automação** com sequências de mensagens e delays configuráveis entre etapas
- **Inscrever múltiplos contatos** em um funil de uma só vez
- **Monitorar tudo em tempo real** via dashboard com WebSocket
- **Controlar o ciclo completo** de cada envio: pausar, retomar, cancelar, reagendar, reenviar erros, duplicar

O backend roda de forma **completamente autônoma** — um worker em background consulta a fila a cada 3 segundos e envia as mensagens pendentes sem depender do navegador do usuário.

---

## 🛠️ Tecnologias

### Backend

| Tecnologia | Versão | Uso |
|---|---|---|
| **Node.js** | 18+ | Runtime |
| **TypeScript** | 5.x | Tipagem estática |
| **Express** | 4.x | Servidor HTTP + API REST |
| **SQLite** (`sqlite` + `sqlite3`) | 5.x | Banco de dados persistente |
| **WPPConnect** (`@wppconnect-team/wppconnect`) | 1.36+ | Integração com WhatsApp Web |
| **ws** | 8.x | WebSocket para atualizações em tempo real |
| **ts-node-dev** | 2.x | Hot-reload no desenvolvimento |

### Frontend

| Tecnologia | Versão | Uso |
|---|---|---|
| **React** | 19.x | Interface |
| **TypeScript** | 6.x | Tipagem |
| **Vite** | 8.x | Bundler / dev server |
| **lucide-react** | 0.379+ | Ícones SVG |
| **CSS Vanilla** | — | Design system customizado (dark mode, variáveis CSS) |

---

## 🏗️ Arquitetura do Sistema

```
┌─────────────────────────────────────────────────────────────────────┐
│                        USUÁRIO (Browser)                            │
│               http://localhost:5173  (React + Vite)                 │
└──────────────────────────┬──────────────────────────────────────────┘
                           │  HTTP REST + WebSocket
                           ▼
┌─────────────────────────────────────────────────────────────────────┐
│                   BACKEND  (Express — :3001)                        │
│                                                                     │
│  ┌────────────┐  ┌──────────────┐  ┌───────────────────────────┐   │
│  │  Routes    │  │ Controllers  │  │        Services           │   │
│  │  /api/*    │─▶│ Contact      │─▶│ ContactService            │   │
│  │            │  │ Campaign     │  │ CampaignService           │   │
│  │            │  │ Flow         │  │ FlowService               │   │
│  │            │  │ Queue        │  │ AdminService              │   │
│  │            │  │ Log          │  └─────────────┬─────────────┘   │
│  │            │  │ Admin        │                │                  │
│  │            │  │ WhatsApp     │                ▼                  │
│  └────────────┘  └──────────────┘  ┌───────────────────────────┐   │
│                                    │      Repositories         │   │
│                                    │ ContactRepository         │   │
│                                    │ CampaignRepository        │   │
│                                    │ FlowRepository            │   │
│                                    │ QueueRepository           │   │
│                                    │ LogRepository             │   │
│                                    └──────────┬────────────────┘   │
│                                               │                    │
│  ┌────────────────────────────┐               ▼                    │
│  │      MessageWorker         │◀──── SQLite  (database.db)         │
│  │    (loop a cada 3s)        │                                    │
│  │                            │                                    │
│  │  1. Busca pendentes        │                                    │
│  │  2. Envia via WPPConnect   │                                    │
│  │  3. Atualiza status        │                                    │
│  │  4. Avança fluxo           │                                    │
│  └─────────────┬──────────────┘                                    │
│                │                                                    │
│                ▼                                                    │
│  ┌────────────────────────────┐                                    │
│  │      WhatsAppClient        │──▶ WhatsApp Web (WPPConnect)       │
│  │    (Singleton + QR)        │                                    │
│  └────────────────────────────┘                                    │
│                                                                     │
│  ┌────────────────────────────┐                                    │
│  │   wsManager (WebSocket)    │──▶ Broadcast para o Frontend       │
│  └────────────────────────────┘                                    │
└─────────────────────────────────────────────────────────────────────┘
```

### Princípio fundamental: Fire-and-Forget via Fila

Os controllers **nunca enviam mensagens diretamente**. O fluxo é sempre:

```
Controller → Service → QueueRepository.enqueue() → fila_envio (SQLite)
                                   ↓
                         MessageWorker (a cada 3s)
                                   ↓
                         WhatsAppClient.sendMessage()
```

Isso garante que:
- O servidor HTTP responde **instantaneamente** ao cliente
- Os envios acontecem de forma **assíncrona e resiliente**
- A fila **persiste no banco** — reiniciar o servidor não perde mensagens pendentes
- Campanhas pausadas ou canceladas têm seus pendentes **ignorados pelo worker** via filtro SQL

---

## 📁 Estrutura de Pastas

```
DesafioDisparadorWpp/
├── package.json                     # Scripts raiz (concurrently)
│
├── backend/
│   ├── package.json
│   ├── tsconfig.json
│   ├── database.db                  # SQLite (criado automaticamente)
│   ├── tokens/                      # Sessão WPPConnect (gerado no 1º scan)
│   └── src/
│       ├── index.ts                 # Entry point: HTTP + WS + Worker + Migrations
│       ├── app.ts                   # Express app + middlewares + rotas
│       │
│       ├── config/
│       │   └── websocket.ts         # Singleton wsManager (broadcast)
│       │
│       ├── database/
│       │   ├── connection.ts        # Singleton da conexão SQLite
│       │   └── migrations.ts        # Criação das tabelas (idempotente)
│       │
│       ├── repositories/            # Camada de acesso ao banco
│       │   ├── CampaignRepository.ts
│       │   ├── ContactRepository.ts
│       │   ├── FlowRepository.ts
│       │   ├── LogRepository.ts
│       │   └── QueueRepository.ts
│       │
│       ├── services/                # Regras de negócio
│       │   ├── AdminService.ts
│       │   ├── CampaignService.ts
│       │   ├── ContactService.ts
│       │   └── FlowService.ts
│       │
│       ├── controllers/             # Handlers HTTP (Request → Response)
│       │   ├── AdminController.ts
│       │   ├── CampaignController.ts
│       │   ├── ContactController.ts
│       │   ├── FlowController.ts
│       │   ├── LogController.ts
│       │   ├── QueueController.ts
│       │   └── WhatsAppController.ts
│       │
│       ├── routes/
│       │   └── api.ts               # Registro de todas as rotas /api/*
│       │
│       ├── workers/
│       │   └── MessageWorker.ts     # Loop de disparo (Singleton)
│       │
│       └── whatsapp/
│           └── WhatsAppClient.ts    # Wrapper WPPConnect (Singleton)
│
└── frontend/
    ├── package.json
    ├── vite.config.ts
    ├── index.html
    └── src/
        ├── main.tsx
        ├── App.tsx                  # Navegação entre abas
        ├── index.css                # Design system (variáveis CSS, dark mode)
        │
        ├── context/
        │   └── WebSocketContext.tsx # Hook global de WS + refreshStats
        │
        └── components/
            ├── DashboardTab.tsx     # Métricas, próximos e últimos envios
            ├── ContactsTab.tsx      # CRUD + importação CSV + exclusão em massa
            ├── CampaignsTab.tsx     # Campanhas com delay aleatório por contato
            ├── FlowsTab.tsx         # Funis com inscrição em massa
            ├── QueueTab.tsx         # Fila de envios com filtros avançados
            └── AdminTab.tsx         # Configurações e ações administrativas
```

---

## 🗄️ Banco de Dados

SQLite em `backend/database.db`, criado e migrado automaticamente na inicialização via `runMigrations()`.

### Diagrama de Relacionamento (ERD simplificado)

```
  contatos
  ─────────────────────
  id  PK
  nome
  whatsapp  UNIQUE
  created_at
       │
       ├────────────────────────────────────────┐
       │                                        │
       ▼                                        ▼
  fila_envio                            execucao_fluxo
  ─────────────────────                 ─────────────────────
  id  PK                                id  PK
  contato_id      FK ─────────────────▶ contato_id      FK
  mensagem                              fluxo_id        FK ──▶ fluxos
  status                                etapa_atual_id  FK ──▶ fluxo_etapas
  agendado_para                         status
  enviado_em                            agendado_para
  erro_mensagem                         created_at
  tentativas                            updated_at
  campanha_id     FK ──▶ campanhas
  execucao_fluxo_id FK

  campanhas                             fluxos
  ─────────────────────                 ─────────────────────
  id  PK                                id  PK
  nome                                  nome
  mensagem                              created_at
  status                                      │
  created_at                                  ▼
  updated_at                            fluxo_etapas
                                        ─────────────────────
  logs                                  id  PK
  ─────────────────────                 fluxo_id  FK
  id  PK                                ordem
  timestamp                             mensagem
  type                                  tempo_espera
  message                               tempo_unidade
  details
```

### Descrição das Tabelas

#### `contatos`
| Coluna | Tipo | Descrição |
|---|---|---|
| `id` | INTEGER PK | Identificador único |
| `nome` | TEXT | Nome do contato |
| `whatsapp` | TEXT UNIQUE | Número com DDI (ex: `5511999999999`) |
| `created_at` | DATETIME | Data de criação |

#### `campanhas`
| Coluna | Tipo | Descrição |
|---|---|---|
| `id` | INTEGER PK | Identificador único |
| `nome` | TEXT | Nome da campanha |
| `mensagem` | TEXT | Template da mensagem (suporta `{nome}`) |
| `status` | TEXT | `pendente` \| `em_progresso` \| `pausada` \| `cancelada` \| `concluida` |
| `created_at` | DATETIME | Data de criação |
| `updated_at` | DATETIME | Data da última atualização |

#### `fila_envio`
| Coluna | Tipo | Descrição |
|---|---|---|
| `id` | INTEGER PK | Identificador único |
| `contato_id` | INTEGER FK | Contato destinatário |
| `mensagem` | TEXT | Mensagem a enviar (já com `{nome}` resolvido) |
| `status` | TEXT | `pendente` \| `processando` \| `enviado` \| `cancelado` \| `erro` |
| `agendado_para` | DATETIME | A partir de quando o worker pode enviar |
| `enviado_em` | DATETIME | Timestamp do envio efetivo |
| `erro_mensagem` | TEXT | Descrição do erro (se falhou) |
| `tentativas` | INTEGER | Número de tentativas de envio realizadas |
| `campanha_id` | INTEGER FK | Campanha associada (nullable) |
| `execucao_fluxo_id` | INTEGER FK | Execução de fluxo associada (nullable) |

#### `fluxos`
| Coluna | Tipo | Descrição |
|---|---|---|
| `id` | INTEGER PK | Identificador único |
| `nome` | TEXT | Nome do funil de automação |
| `created_at` | DATETIME | Data de criação |

#### `fluxo_etapas`
| Coluna | Tipo | Descrição |
|---|---|---|
| `id` | INTEGER PK | Identificador único |
| `fluxo_id` | INTEGER FK | Fluxo pai (CASCADE DELETE) |
| `ordem` | INTEGER | Posição na sequência (0-indexed) |
| `mensagem` | TEXT | Mensagem desta etapa |
| `tempo_espera` | INTEGER | Quantidade de tempo a aguardar antes de disparar |
| `tempo_unidade` | TEXT | `minutos` \| `horas` \| `dias` |

#### `execucao_fluxo`
| Coluna | Tipo | Descrição |
|---|---|---|
| `id` | INTEGER PK | Identificador único |
| `contato_id` | INTEGER FK | Contato em execução |
| `fluxo_id` | INTEGER FK | Fluxo em execução |
| `etapa_atual_id` | INTEGER FK | ID da etapa atual (`NULL` = concluído) |
| `status` | TEXT | `ativo` \| `concluido` \| `cancelado` |
| `agendado_para` | DATETIME | Próximo disparo agendado |
| `created_at` | DATETIME | Data de criação |
| `updated_at` | DATETIME | Última atualização |

#### `logs`
| Coluna | Tipo | Descrição |
|---|---|---|
| `id` | INTEGER PK | Identificador único |
| `timestamp` | DATETIME | Momento do log |
| `type` | TEXT | `INFO` \| `SUCCESS` \| `WARNING` \| `ERROR` |
| `message` | TEXT | Mensagem principal |
| `details` | TEXT | Detalhes extras (stack trace, contexto) |

---

## 🚀 Como Instalar e Rodar

### Pré-requisitos

- **Node.js 18+** (recomendado LTS 20+)
- **npm**
- **Google Chrome ou Chromium** — necessário para o WPPConnect inicializar o WhatsApp Web

### 1. Instalar dependências

```bash
# Instala raiz + backend + frontend de uma vez
npm run install:all
```

### 2. Iniciar em modo desenvolvimento

```bash
# Inicia backend (porta 3001) + frontend (porta 5173) simultaneamente
npm run dev
```

Ou separadamente:

```bash
npm run dev:backend    # API + Worker na porta 3001
npm run dev:frontend   # UI na porta 5173 com Vite HMR
```

### Endereços

| Serviço | URL |
|---|---|
| Frontend (UI) | http://localhost:5173 |
| Backend (API REST) | http://localhost:3001 |
| Health Check | http://localhost:3001/health |

### 3. Build para produção (opcional)

```bash
# Backend
cd backend && npm run build && npm start

# Frontend
cd frontend && npm run build && npm run preview
```

---

## 📲 Conectar o WhatsApp

1. Inicie o sistema com `npm run dev`
2. Acesse `http://localhost:5173`
3. Vá à aba **Admin** ou clique no indicador de status no topo
4. Clique em **Conectar** — o WPPConnect abre em segundo plano
5. Um **QR Code** aparecerá na interface em alguns segundos
6. Escaneie com o WhatsApp do celular:  
   `Menu (⋮) → Dispositivos conectados → Conectar um dispositivo`
7. Aguarde o status mudar para **Conectado ✅**

> **Sessão persistente:** após o primeiro scan, a sessão é salva em `backend/tokens/`.  
> Nas próximas inicializações, a reconexão é automática.

> **O worker começa a processar a fila imediatamente após a conexão.**  
> Mensagens enfileiradas antes da conexão serão enviadas assim que o WhatsApp ficar online.

---

## ✨ Funcionalidades Detalhadas

### 📊 Dashboard

- Métricas em tempo real via WebSocket: total enviado, pendentes, erros, processando
- **Próximos 5 envios agendados** (contato + horário)
- **Últimos 5 envios realizados** com status
- Status da conexão WhatsApp atualizado automaticamente

### 👥 Contatos

- **Cadastro manual** com nome e número (DDI obrigatório, ex: `5511999999999`)
- **Importação CSV** — suporta `,` ou `;` como separador e múltiplos aliases de coluna:
  - Nome: `nome`, `name`
  - Número: `telefone`, `whatsapp`, `celular`, `phone`
  - Exemplo válido: `nome,telefone` ou `name;phone`
- **Edição inline** de nome e número
- **Exclusão individual** ou **em massa** via seleção de checkboxes
- Busca em tempo real por nome ou número
- Paginação configurável

### 📢 Campanhas (Disparos em Massa)

- **Criação** com nome, mensagem e seleção de destinatários (checkboxes + busca)
- **Delay aleatório por contato** (anti-spam):
  - Configure intervalo mínimo e máximo em segundos
  - O 1º contato é enviado imediatamente (`now`)
  - Cada contato seguinte recebe um delay aleatório **acumulativo** sobre o anterior
  - Exemplo com mín=10s e máx=30s para 4 contatos:
    ```
    Contato 1: agora + 0s
    Contato 2: agora + 22s (random entre 10–30s)
    Contato 3: agora + 22s + 14s = +36s
    Contato 4: agora + 36s + 27s = +63s
    ```
  - `0 / 0` = todos enviados para `now` (comportamento sem delay)
- **Placeholder `{nome}`**: personaliza a mensagem com o nome do contato
- **Controles de ciclo de vida:**
  - ⏸ Pausar → worker ignora mensagens pendentes desta campanha
  - ▶️ Retomar → worker volta a processar
  - 🚫 Cancelar → marca todos os pendentes como `cancelado`
  - 📋 Duplicar → cria nova campanha com os mesmos contatos
  - 🗑️ Excluir do histórico
- **Barra de progresso** com contagem de enviados, total e falhas
- **Status automático:** `Pendente` → `Em Progresso` → `Concluída` / `Pausada` / `Cancelada`

### 🤖 Funis de Automação (Fluxos)

- **Criação** de funis com N etapas sequenciais
- Cada etapa: mensagem + tempo de espera em `minutos`, `horas` ou `dias`
- **Reordenação de etapas** com botões ↑↓ dentro do editor
- **Inscrição em massa** — selecione múltiplos contatos de uma vez:
  - Checkboxes com busca por nome/número
  - Botões "Marcar Todos" e "Desmarcar"
  - Contatos já inscritos no mesmo fluxo são **pulados automaticamente**
  - Ao concluir, exibe resumo: X inscritos, Y pulados (com motivo)
- **Painel de execuções** por fluxo ("Enrolados → Ver"):
  - Status de cada contato (etapa atual, último update)
  - **Cancelar execução** individual
  - **Reiniciar do início** (cancela execução atual e recria do zero)
- **Editar fluxo**: adicionar/remover/reordenar etapas sem perder execuções em andamento
- **Duplicar** e **Excluir** fluxos

#### Progressão automática interna do fluxo

```
Inscrição
  └─▶ execucao_fluxo criada  (status: ativo, etapa_atual = etapa 0)
  └─▶ fila_envio inserida     (etapa 0, agendado_para: now)
        │
        ▼  [MessageWorker envia etapa 0]
  handleFlowProgression()
        │
        ├── próxima etapa existe?
        │     ├── SIM → fila_envio (etapa 1, agendado_para: now + tempo_espera_etapa_1)
        │     │         execucao_fluxo.etapa_atual_id = etapa 1
        │     │         [Worker aguarda o delay e envia etapa 1 → loop...]
        │     │
        │     └── NÃO → execucao_fluxo.status = 'concluido'
        │                (fim do funil para este contato)
```

### 📬 Fila de Envios

- **Listagem completa** com filtros combinados:
  - Status (`pendente`, `processando`, `enviado`, `cancelado`, `erro`)
  - Por campanha ou por fluxo
  - Por contato específico
  - Busca textual (nome, número, mensagem)
- Paginação
- **Ações por item:**
  - 🔁 Reenviar (recoloca `erro` como `pendente`)
  - ✖ Cancelar (de `pendente` → `cancelado`)
  - 🗑️ Excluir do histórico
- **Reenvio em massa** de todos os erros de uma campanha de uma vez

### 🛠️ Admin

- Limpeza seletiva da fila (só histórico ou tudo)
- Apagar todos os contatos / campanhas / fluxos
- Limpar logs do sistema
- Forçar desconexão do WhatsApp
- Gerar novo QR Code manualmente
- Reiniciar o MessageWorker
- **Exportar contatos** (formato CSV)
- **Exportar logs** (formato JSON)

---

## 📡 API Reference

### Contatos

| Método | Endpoint | Descrição | Parâmetros |
|---|---|---|---|
| `GET` | `/api/contacts` | Listar contatos | `?page=1&limit=50&search=` |
| `POST` | `/api/contacts` | Criar contato | `{ nome, whatsapp }` |
| `PUT` | `/api/contacts/:id` | Editar contato | `{ nome, whatsapp }` |
| `DELETE` | `/api/contacts/:id` | Excluir contato | — |
| `POST` | `/api/contacts/delete-many` | Excluir em massa | `{ ids: [1,2,3] }` |
| `POST` | `/api/contacts/import` | Importar CSV | `{ csvText: "nome,telefone\n..." }` |

### Campanhas

| Método | Endpoint | Descrição | Parâmetros |
|---|---|---|---|
| `GET` | `/api/campaigns` | Listar campanhas | — |
| `POST` | `/api/campaigns` | Criar campanha | `{ nome, mensagem, contatoIds, delayMinSec?, delayMaxSec? }` |
| `POST` | `/api/campaigns/:id/pause` | Pausar | — |
| `POST` | `/api/campaigns/:id/resume` | Retomar | — |
| `POST` | `/api/campaigns/:id/cancel` | Cancelar | — |
| `POST` | `/api/campaigns/:id/reschedule` | Reagendar | `{ date: "ISO string" }` |
| `POST` | `/api/campaigns/:id/duplicate` | Duplicar | — |
| `DELETE` | `/api/campaigns/:id` | Excluir | — |

#### Body de criação de campanha (com delay)

```json
{
  "nome": "Promoção Julho",
  "mensagem": "Olá {nome}, temos uma oferta especial para você!",
  "contatoIds": [1, 2, 3, 4, 5],
  "delayMinSec": 10,
  "delayMaxSec": 45
}
```

| Campo | Tipo | Padrão | Descrição |
|---|---|---|---|
| `delayMinSec` | `number` | `0` | Delay mínimo entre envios em segundos |
| `delayMaxSec` | `number` | `0` | Delay máximo entre envios em segundos |

> `delayMinSec: 0, delayMaxSec: 0` → todos agendados para `now` (sem delay).

### Fluxos

| Método | Endpoint | Descrição | Parâmetros |
|---|---|---|---|
| `GET` | `/api/flows` | Listar fluxos | — |
| `GET` | `/api/flows/:id` | Buscar por ID | — |
| `POST` | `/api/flows` | Criar fluxo | `{ nome, etapas: [{mensagem, tempo_espera, tempo_unidade}] }` |
| `PUT` | `/api/flows/:id` | Atualizar fluxo | `{ nome, etapas: [...] }` |
| `POST` | `/api/flows/:id/duplicate` | Duplicar | — |
| `DELETE` | `/api/flows/:id` | Excluir | — |
| `GET` | `/api/flows/:id/executions` | Listar execuções | — |
| `POST` | `/api/flows/:id/enroll` | Inscrever 1 contato | `{ contatoId: 1 }` |
| `POST` | `/api/flows/:id/enroll-bulk` | Inscrever múltiplos | `{ contatoIds: [1,2,3] }` |
| `POST` | `/api/flows/executions/:id/cancel` | Cancelar execução | — |
| `POST` | `/api/flows/executions/:id/restart` | Reiniciar execução | — |

#### Resposta do `enroll-bulk`

```json
{
  "message": "3 contato(s) inscritos com sucesso.",
  "enrolled": 3,
  "skipped": [
    {
      "id": 4,
      "reason": "O contato \"João\" já está executando o fluxo \"Funil Leads\"."
    }
  ]
}
```

### Fila

| Método | Endpoint | Descrição | Parâmetros |
|---|---|---|---|
| `GET` | `/api/queue` | Listar fila | `?status=&campanhaId=&fluxoId=&contatoId=&search=&limit=&page=` |
| `GET` | `/api/queue/stats` | Estatísticas da fila | — |
| `POST` | `/api/queue/:id/resend` | Reenviar item com erro | — |
| `POST` | `/api/queue/campaign/:id/resend` | Reenviar todos os erros de uma campanha | — |
| `POST` | `/api/queue/:id/cancel` | Cancelar item | — |
| `DELETE` | `/api/queue/:id` | Excluir item do histórico | — |

### WhatsApp

| Método | Endpoint | Descrição |
|---|---|---|
| `GET` | `/api/whatsapp/status` | Retorna status atual da conexão |
| `POST` | `/api/whatsapp/connect` | Inicia conexão / gera QR Code |
| `POST` | `/api/whatsapp/disconnect` | Desconecta o cliente |

### Logs

| Método | Endpoint | Descrição | Parâmetros |
|---|---|---|---|
| `GET` | `/api/logs` | Listar logs do sistema | `?limit=100&type=INFO` |

### Admin

| Método | Endpoint | Descrição |
|---|---|---|
| `POST` | `/api/admin/clear-queue` | Limpar toda a fila de envios |
| `POST` | `/api/admin/clear-history` | Limpar histórico (mantém pendentes) |
| `POST` | `/api/admin/delete-contacts` | Apagar todos os contatos |
| `POST` | `/api/admin/delete-campaigns` | Apagar todas as campanhas |
| `POST` | `/api/admin/delete-flows` | Apagar todos os fluxos |
| `POST` | `/api/admin/clear-logs` | Limpar todos os logs |
| `POST` | `/api/admin/disconnect-whatsapp` | Forçar desconexão do WhatsApp |
| `POST` | `/api/admin/generate-qr` | Gerar novo QR Code |
| `POST` | `/api/admin/restart-system` | Reiniciar o MessageWorker |
| `GET` | `/api/admin/export-contacts` | Exportar contatos em CSV |
| `GET` | `/api/admin/export-logs` | Exportar logs em JSON |

---

## 🔌 WebSocket (Tempo Real)

O backend expõe um servidor WebSocket no mesmo endereço da API (`ws://localhost:3001`).

O frontend conecta via `WebSocketContext` e reage automaticamente aos eventos:

| Evento | Quando é emitido |
|---|---|
| `STATS_UPDATE` | Após cada envio (sucesso ou erro) |
| `QUEUE_CHANGED` | Quando itens da fila são inseridos, atualizados ou removidos |
| `WPP_STATUS` | Quando o status do WhatsApp muda (conectado, desconectado, QR) |
| `QR_CODE` | Quando um novo QR Code é gerado pelo backend |

---

## ⚙️ Variáveis de Ambiente

Crie um arquivo `.env` dentro de `backend/` (opcional):

```bash
PORT=3001    # Porta do servidor HTTP (padrão: 3001)
```

---

## 🔄 Fluxo de Envio Passo a Passo

### Exemplo: Campanha com delay aleatório

```
1. Usuário preenche: nome, mensagem, contatos, delayMin=10s, delayMax=30s
2. POST /api/campaigns → CampaignController → CampaignService.createCampaign()
3. Service cria registro em `campanhas` (status: em_progresso)
4. Loop pelos contatos com delay acumulativo:
     Contato 1  → agendado_para = now + 0s
     Contato 2  → agendado_para = now + 22s  (random 10–30s)
     Contato 3  → agendado_para = now + 36s  (+ mais random)
     ...
5. MessageWorker (tick a cada 3s):
     SELECT * FROM fila_envio WHERE status='pendente' AND agendado_para <= now
     AND (campanha associada está em_progresso ou pendente)
6. Para cada item:
     → WhatsAppClient.sendMessage()
     → status = 'enviado'
     → handleCampaignProgress() verifica se há pendentes restantes
7. Último item enviado → campanha.status = 'concluida'
```

### Exemplo: Funil de automação

```
1. Usuário cria fluxo "Funil Leads" com 3 etapas:
     Etapa 1: "Olá {nome}! Seja bem-vindo."      → disparar em: agora
     Etapa 2: "Viu nossa oferta?"                 → esperar: 1 hora
     Etapa 3: "Última chance para aproveitar!"    → esperar: 1 dia

2. Usuário inscreve 50 contatos via enroll-bulk
   → POST /api/flows/5/enroll-bulk { contatoIds: [1..50] }

3. Para cada contato (ex: João, id=1):
     a. execucao_fluxo criada:
          contato_id=1, fluxo_id=5, etapa_atual_id=etapa1.id, status=ativo
     b. fila_envio inserida:
          mensagem="Olá João!", agendado_para=now, execucao_fluxo_id=execId

4. MessageWorker envia etapa 1 para João → handleFlowProgression():
     → busca etapa com ordem > 0
     → encontra etapa 2 (esperar 1h)
     → fila_envio: etapa2.mensagem, agendado_para = now + 1h
     → execucao_fluxo.etapa_atual_id = etapa2.id

5. Após 1 hora, worker envia etapa 2 → avança para etapa 3 (now + 1 dia)

6. Após 1 dia, worker envia etapa 3 → handleFlowProgression():
     → não encontra próxima etapa
     → execucao_fluxo.status = 'concluido'
     → log: "João concluiu o funil Funil Leads"
```

---

## ✅ Checklist do Desafio

| Requisito | Status | Detalhes |
|---|---|---|
| Backend com persistência (SQLite) | ✅ | `database.db` criado automaticamente via migrations |
| Execução automática sem navegador | ✅ | `MessageWorker` em loop de 3s no processo Node |
| Integração WPPConnect | ✅ | `WhatsAppClient` (Singleton) com QR Code + sessão persistente |
| Importação CSV `nome,telefone` | ✅ | Suporta `,` e `;`, múltiplos aliases de coluna |
| Campanha com mensagem | ✅ | CRUD completo + pausa / retomar / cancelar / duplicar / reagendar |
| **Campanha com delay mín/máx aleatório** | ✅ | `delayMinSec` / `delayMaxSec` com delay acumulativo por contato |
| Placeholder `{nome}` nas mensagens | ✅ | Suportado em campanhas e fluxos |
| Fluxo com etapas sequenciais e delays | ✅ | Minutos / horas / dias; progressão automática via worker |
| Execução independente por contato | ✅ | Cada contato tem sua própria `execucao_fluxo` |
| **"Adicionar lista ao fluxo" (todos de uma vez)** | ✅ | `POST /flows/:id/enroll-bulk` + UI com checkboxes multi-select e "Marcar Todos" |
| Worker contínuo + fila no banco | ✅ | Fila `fila_envio` persiste entre reinicializações |
| Sem disparo direto no controller | ✅ | Controllers apenas enfileiram; worker despacha |
| Sem depender do browser do usuário | ✅ | Sessão WPPConnect salva em `backend/tokens/` |
| Tabelas mínimas do desafio | ✅ | `contatos`, `campanhas`, `fila_envio`, `fluxos`, `fluxo_etapas`, `execucao_fluxo` |
| Dashboard em tempo real | ✅ | WebSocket broadcasts a cada mudança de estado |
| Reenvio de falhas | ✅ | Por item individualmente ou em massa por campanha |
| Exportação de dados | ✅ | Contatos (CSV) e Logs (JSON) via Admin |
| Logs de auditoria | ✅ | Tabela `logs` com tipos INFO / SUCCESS / WARNING / ERROR |
