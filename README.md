# 🩺 MedFlow

> **Assistente de Estudos & Rotina para estudantes de Medicina.**
> PWA *local-first* para organização acadêmica multi-período: grade quinzenal (Semana A / Semana B), planejamento de janelas livres com modo foco, frequência por disciplina, preparação para provas, revisão espaçada (`D+1`, `D+7`, `D+15`) e caderno de prática clínica — com sincronização opcional na nuvem via **Supabase**.

---

## ✨ Funcionalidades

- 📅 **Hoje (`TodayScreen`):** linha do tempo do dia unificada (aulas + blocos planejados nas janelas livres), prévia de segunda-feira no fim de semana, revisões pendentes, checklists rápidos de prática, marcação de presença/falta direto no card da aula e atalhos para o Google Maps.
- 🗓️ **Grade (`ScheduleScreen` + `MonthlyScheduleView`):**
  - Alternância **Semana A / Semana B** calculada a partir de `weekAStartDate` do período (com ajuste manual).
  - *Time-grid* proporcional à duração no desktop; aulas teóricas, práticas e quinzenais (borda tracejada) visualmente distintas.
  - **Visão mensal** com aulas, provas, revisões e blocos de preparação.
  - Gestão de múltiplos períodos, com arquivamento em modo somente leitura.
- ⏱️ **Janelas livres & Modo Foco (`FreeWindowPlannerSheet`):** blocos de `Estudo`, `Revisão`, `Treino`, `Pessoal` e `Outro`; formatos de estudo (`Teoria`, `Questões`, `Resumo`, `Flashcards`); recorrência pontual, semanal ou quinzenal; vínculo com disciplina, prova ou revisão; detecção de sobreposição, indicador de ocupação e timer de foco com registro de minutos.
- 🤖 **Importador de grade com IA (`ImportScheduleScreen`):** fluxo guiado com vídeo tutorial. Gera um prompt para extrair as aulas de um PDF/imagem filtrando `TODOS` + o subgrupo do aluno, interpreta respostas em texto separado por `|` ou JSON (com diagnóstico e prompt de correção), normaliza tipos e frequências, cria locais de prática automaticamente e permite revisar/editar em lote antes de salvar. A grade pode ser **compartilhada com colegas** em texto pronto para importar. Exige login (o fluxo continua após a autenticação).
- 🧠 **Estudos (`StudiesScreen` + `StudiesProgressView`):**
  - Disciplinas com meta de temas e limite de faltas.
  - Provas com contagem regressiva e alertas de urgência.
  - **Prontidão para a prova:** cada prova mostra quantas das revisões marcadas até a data da prova já foram feitas ("4/9 revisões feitas", temas atrasados em destaque); o Plano de Véspera lista os temas com o status de cada um (atrasado, revisar hoje, progresso, pronto para a prova).
  - Revisão espaçada automática em **D+1, D+7 e D+15**, com reagendamento e lista de revisões da semana.
  - **Revisão adaptativa:** ao concluir, o aluno avalia (Difícil / Ok / Fácil). Difícil antecipa a próxima revisão (ou repete a última em 7 dias); Fácil a adia.
- ↩️ **Desfazer:** toda exclusão (disciplina, aula, prova, tema, anotação, local, bloco) e as ações de um toque (concluir revisão, frequência, avaliação) oferecem *Desfazer* no toast; exclusões em cascata são restauradas por completo, inclusive na nuvem.
  - **Preparação para prova (`ExamPrepSheet`):** sugestões de blocos de estudo nas janelas livres (priorizando a véspera) ou agendamento manual.
  - **Progresso semanal:** minutos de foco por dia, meta diária configurável (45/60/90/120 min), distribuição por formato e prontidão para provas.
- ✅ **Frequência (`AttendanceHistorySheet`):** registro de presença/falta por aula e data, contagem por disciplina e alertas ao se aproximar do limite de faltas.
- 🩺 **Caderno de prática clínica (`PracticeNotesScreen`):** anotações vinculadas a disciplina e local, com tags e marcador *"Pesquisar depois"*, modelos prontos (Anamnese, SOAP, Procedimento, Dúvida) e aviso de LGPD no campo de texto.
- 📍 **Locais de prática & checklists:** hospitais, UBS etc. reutilizáveis entre períodos, com endereço, link do Maps e checklist padrão por local (estado salvo por aula e data).
- 🔔 **Lembretes (fase 1):** card *Atenção hoje* no topo de Hoje (provas nos próximos 7 dias com temas atrasados, disciplinas perto do limite de faltas, revisões atrasadas), dispensável até o conteúdo mudar; contador de revisões pendentes no ícone do app (Badging API); ativação de notificações em Ajustes com tutorial de instalação na Tela de Início para iOS (exigência do Web Push no iPhone/iPad, iOS 16.4+). **Fase 2:** service worker próprio com push e clique abrindo a aba certa, inscrição do aparelho em `push_subscriptions` (por usuário, com RLS), switch *Receber lembretes neste aparelho* e botão *Enviar teste* (push via Edge Function `send-test-push`, ou notificação local sem conta). **Fase 3:** resumo diário por push (uma notificação por dia, só quando há algo pendente) no horário escolhido, no fuso do aparelho, com provas, faltas e revisões configuráveis em Ajustes; enviado pela Edge Function `send-daily-digest` (agendada com `pg_cron`) usando o mesmo motor do card *Atenção hoje*.
- 🌗 **Tema claro/escuro/sistema**, persistido no dispositivo.
- 🧭 **Onboarding** em 5 passos na primeira abertura.
- 💾 **Local-first + nuvem + PWA:** funciona offline com IndexedDB (**Dexie.js**) e dados de demonstração (modelo P6 A). Com login, sincroniza com o **Supabase** através de uma fila de alterações (*outbox*) que sobrevive a quedas de conexão. Contas novas começam vazias; contas existentes baixam os dados da nuvem. PWA instalável com atualização imediata.
- 🪵 **Logs silenciosos:** erros globais e falhas de sincronização são registrados (sanitizados) na tabela `app_logs` do Supabase, sem interromper o usuário.

---

## 🏗️ Arquitetura

```mermaid
flowchart TD
    UI["React 19 + Tailwind CSS 4 (PWA)"] --> Engines["Engines puras (schedule, freeWindow, study, examPrep, progress, attendance, scheduleImporter)"]
    UI --> Repo["Repository (src/db/repository.ts)"]
    Repo --> LocalDB["Dexie.js / IndexedDB (fonte da verdade local)"]
    Repo --> Outbox["Outbox de sync (localStorage)"]
    Outbox --> Sync["cloudSync.ts (fila serializada)"]
    Sync <--> Supabase["Supabase (Auth + PostgreSQL + RLS)"]
```

Toda escrita passa pelo `repository`: grava no IndexedDB e, se houver sessão autenticada, enfileira a operação no outbox, que é enviada ao Supabase em série. No login, `syncOnSignIn` baixa o snapshot da nuvem para o banco local.

### Stack

| Camada | Tecnologias |
| :--- | :--- |
| **Frontend** | React 19, TypeScript 5.7, Vite 6, Tailwind CSS 4, Lucide React |
| **Persistência local** | Dexie.js 4 (`dexie`, `dexie-react-hooks`) sobre IndexedDB |
| **Validação** | Zod 3 |
| **Nuvem & Auth (opcional)** | Supabase (`@supabase/supabase-js`, PostgreSQL, Auth, Row Level Security) |
| **PWA** | `vite-plugin-pwa` (Workbox, `autoUpdate`, `skipWaiting`, `clientsClaim`) |
| **Testes** | Vitest 3 + `fake-indexeddb` |
| **Deploy** | Vercel |

---

## 📁 Estrutura

```text
medflow/
├── public/
│   ├── icons/icon.svg              # Ícone do PWA
│   └── videos/                     # Vídeo tutorial do importador (+ poster)
├── src/
│   ├── components/                 # Modais, sheets, navegação, visão mensal, onboarding, auth
│   ├── data/seedData.ts            # Dados de demonstração (P6 A)
│   ├── db/
│   │   ├── medflowDb.ts            # Schema Dexie (versões 1–3)
│   │   └── repository.ts           # CRUD local + enfileiramento de sync
│   ├── hooks/useDismissable.ts     # Fechamento acessível de modais/menus
│   ├── lib/
│   │   ├── __tests__/              # Testes unitários (Vitest)
│   │   ├── scheduleEngine.ts       # Paridade A/B, linha do tempo, conflitos
│   │   ├── freeWindowEngine.ts     # Janelas livres, time-grid, ocupação
│   │   ├── studyEngine.ts          # Revisão espaçada e urgência de provas
│   │   ├── examPrepEngine.ts       # Calendário mensal e sugestões de preparação
│   │   ├── progressEngine.ts       # Progresso semanal e meta de foco
│   │   ├── attendanceEngine.ts     # Estatísticas de frequência
│   │   ├── scheduleImporter.ts     # Prompt de IA, parser pipe/JSON, compartilhamento
│   │   ├── cloudSync.ts            # Snapshot, outbox e sincronização com Supabase
│   │   ├── appLogger.ts            # Logs sanitizados para app_logs
│   │   ├── theme.ts                # Tema claro/escuro/sistema
│   │   └── ...                     # dateUtils, authUtils, clipboardUtils, errorUtils, classCardStyles
│   ├── screens/                    # Today, Schedule, Studies, PracticeNotes, ImportSchedule, Settings
│   ├── types/domain.ts             # Tipos de domínio e schemas Zod
│   ├── App.tsx                     # Orquestração, navegação e estado global
│   └── main.tsx                    # Entry point
├── supabase/schema.sql             # DDL, índices e políticas RLS
├── vercel.json                     # Build, headers PWA e rewrites SPA
└── vite.config.ts                  # Vite + Tailwind + PWA
```

---

## 🚀 Como rodar

**Pré-requisitos:** Node.js 18+ e npm.

```bash
git clone https://github.com/FassinaRafael/medFlow.git
cd medFlow
npm install
npm run dev
```

> [!NOTE]
> O app funciona **100% offline** sem configurar o Supabase — os dados de demonstração são carregados automaticamente no IndexedDB. Login, importação de grade e sincronização exigem a nuvem configurada.

---

## ☁️ Supabase (opcional)

1. Copie `.env.example` para `.env.local` e preencha:

   ```env
   VITE_SUPABASE_URL=https://your-project.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_your_key
   ```

   *(`VITE_SUPABASE_ANON_KEY` também é aceita como fallback.)*

2. No **SQL Editor** do Supabase, execute [supabase/schema.sql](supabase/schema.sql). O script cria:
   - 11 tabelas de dados (`semesters`, `practice_locations`, `subjects`, `classes`, `class_checklist_states`, `class_attendance`, `exams`, `study_topics`, `reviews`, `field_notes`, `free_window_blocks`) com RLS restrita ao dono;
   - a tabela `app_logs`, que aceita apenas inserção (usuários autenticados e anônimos) e não é legível pelo cliente.

   > Tabelas e índices usam `IF NOT EXISTS`, mas os `CREATE POLICY` falham se já existirem: em um banco já configurado, aplique só o trecho novo.

---

## 📜 Scripts

| Comando | Descrição |
| :--- | :--- |
| `npm run dev` | Servidor de desenvolvimento Vite |
| `npm run build` | Checagem de tipos (`tsc --noEmit`) + build de produção |
| `npm run preview` | Pré-visualiza o build (`dist/`) |
| `npm test` | Testes unitários (`vitest run`) |

---

## ▲ Deploy (Vercel)

[vercel.json](vercel.json) já define o framework **Vite**, rewrites SPA (`/(.*) → /index.html`) e `Cache-Control: public, max-age=0, must-revalidate` para `/sw.js` e `/manifest.webmanifest`, garantindo atualização imediata do PWA.

Com sincronização na nuvem, configure `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY` nas variáveis de ambiente do projeto na Vercel.
