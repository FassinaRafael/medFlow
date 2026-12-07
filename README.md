# 🩺 MedFlow

> **Assistente de Estudos & Rotina para estudantes de Medicina.**  
> PWA *local-first* para organização acadêmica multi-período, grade quinzenal (Semana A / Semana B), planejamento de janelas livres com modo foco, checklists de prática clínica, revisão espaçada (`D+1`, `D+7`, `D+15`) e caderno de campo, com sincronização opcional na nuvem via **Supabase**.

---

## ✨ Funcionalidades Principais

- 📅 **Painel Hoje (`TodayScreen`):** Linha do tempo diária unificada (aulas + blocos planejados em janelas livres), prévia de segunda-feira nos finais de semana, revisões espaçadas pendentes do dia, checklists rápidos de prática e links diretos para rotas no Google Maps.
- 🗓️ **Grade Semanal & Quinzenal (`ScheduleScreen`):** Alternância entre **Semana A** e **Semana B** (calculada automaticamente via `weekAStartDate` do período, com suporte a ajuste manual), *time-grid* proporcional à duração no desktop, distinção visual para aulas teóricas, práticas e quinzenais (borda tracejada) e gestão de múltiplos períodos (incluindo arquivamento em modo somente leitura).
- ⏱️ **Planejador de Janelas Livres & Modo Foco (`FreeWindowPlannerSheet`):** Alocação de blocos nas categorias `Estudo`, `Revisão`, `Treino`, `Pessoal` e `Outro`, seleção de formatos de estudo (`Teoria`, `Questões`, `Resumo`, `Flashcards`), recorrência pontual, semanal ou quinzenal, vínculo com disciplinas, provas ou revisões, detecção de sobreposição, indicador de ocupação da janela e timer de foco com registro de minutos.
- 🤖 **Importador de Grade Assistido por IA (`ImportScheduleScreen`):** Gera um prompt pronto para extrair aulas de PDF/imagem da grade filtrando `TODOS` + subgrupo do aluno, interpreta respostas em texto separado por `|` ou JSON, normaliza tipos de aula e frequências, cria locais de prática automaticamente e permite revisar/editar em lote antes de salvar.
- 🧠 **Estudos & Revisão Espaçada (`StudiesScreen`):** Controle de disciplinas com meta de temas estudados, agenda de provas com contagem regressiva e alertas de urgência, e geração automática de revisões espaçadas em **D+1, D+7 e D+15** (`studyEngine.ts`).
- 🩺 **Caderno de Prática Clínica (`PracticeNotesScreen`):** Anotações multi-período vinculadas a disciplina e local de prática, com tags e marcador *"Pesquisar depois"*.
- 📍 **Locais de Prática & Checklists:** Cadastro reutilizável entre períodos (hospitais, UBS, CME) com endereço, URL do Google Maps e checklist padrão por local com estado persistido por aula e data.
- 💾 **Local-First, Sync na Nuvem & PWA:** Persistência offline em IndexedDB via **Dexie.js**, seed inicial de demonstração (modelo P6 A), sincronização opcional multi-dispositivo com **Supabase** (Auth + PostgreSQL com RLS) ao autenticar e reconectar, e suporte a PWA instalável com atualização imediata (`vite-plugin-pwa` com `autoUpdate`, `skipWaiting` e `clientsClaim`).

---

## 🏗️ Arquitetura do Sistema

```mermaid
flowchart TD
    UI["React 19 + Tailwind CSS 4 (PWA)"] --> Engines["Engines & Validação (scheduleEngine, freeWindowEngine, studyEngine, scheduleImporter, Zod)"]
    Engines --> Repo["Repository (src/db/repository.ts)"]
    Repo --> LocalDB["Dexie.js / IndexedDB (Local-First)"]
    LocalDB <--> Sync["Cloud Sync (src/lib/cloudSync.ts)"]
    Sync <--> Supabase["Supabase (Auth + PostgreSQL + RLS)"]
```

### Stack Tecnológica

| Camada | Tecnologias |
| :--- | :--- |
| **Frontend** | [React 19](https://react.dev/), [TypeScript 5.7](https://www.typescriptlang.org/), [Vite 6](https://vite.dev/), [Tailwind CSS 4](https://tailwindcss.com/), [Lucide React](https://lucide.dev/) |
| **Persistência Local** | [Dexie.js 4](https://dexie.org/) (`dexie`, `dexie-react-hooks`) sobre IndexedDB |
| **Validação** | [Zod 3](https://zod.dev/) |
| **Nuvem & Auth (opcional)** | [Supabase](https://supabase.com/) (`@supabase/supabase-js`, PostgreSQL, Auth, Row Level Security) |
| **PWA** | [vite-plugin-pwa](https://vite-pwa-org.netlify.app/) (Workbox com atualização automática) |
| **Testes** | [Vitest 3](https://vitest.dev/) + `fake-indexeddb` (7 suítes, 41 testes unitários) |
| **Deploy** | [Vercel](https://vercel.com/) (`vercel.json` com rewrites SPA e `Cache-Control` para SW/Manifest) |

---

## 📁 Estrutura do Projeto

```text
medflow/
├── public/
│   └── icons/icon.svg            # Ícone do PWA
├── src/
│   ├── components/               # Modais, sheets, navegação (SidebarNav, BottomTabBar, FreeWindowPlannerSheet, etc.)
│   ├── data/seedData.ts          # Dados iniciais de demonstração (P6 A)
│   ├── db/
│   │   ├── medflowDb.ts          # Schema Dexie (IndexedDB v1/v2)
│   │   └── repository.ts         # Operações CRUD locais e integração com sync
│   ├── hooks/useDismissable.ts   # Hook para fechamento acessível de modais/menus
│   ├── lib/
│   │   ├── __tests__/            # 7 suítes de testes unitários (Vitest)
│   │   ├── classCardStyles.ts    # Estilos e badges de cards de aula
│   │   ├── cloudSync.ts          # Sincronização bidirecional IndexedDB <-> Supabase
│   │   ├── dateUtils.ts          # Utilitários de data e duração
│   │   ├── errorUtils.ts         # Formatação consistente de erros
│   │   ├── freeWindowEngine.ts   # Cálculo de janelas livres, time-grid e ocupação
│   │   ├── scheduleEngine.ts     # Paridade Semana A/B, linha do tempo e conflitos
│   │   ├── scheduleImporter.ts   # Prompt IA e parser pipe/JSON para importação de grade
│   │   ├── studyEngine.ts        # Revisão espaçada D+1/D+7/D+15 e urgência de provas
│   │   └── supabaseClient.ts     # Inicialização condicional do cliente Supabase
│   ├── screens/                  # TodayScreen, ScheduleScreen, StudiesScreen, PracticeNotesScreen, ImportScheduleScreen, SettingsScreen
│   ├── types/domain.ts           # Tipos de domínio e schemas Zod
│   ├── App.tsx                   # Orquestração principal, navegação e estado
│   └── main.tsx                  # Entry point React
├── supabase/schema.sql           # DDL PostgreSQL + índices + políticas RLS
├── vercel.json                   # Configuração de build, headers PWA e rewrites SPA
└── vite.config.ts                # Configuração Vite + Tailwind + VitePWA
```

---

## 🚀 Como Rodar Localmente

### Pré-requisitos
- **Node.js 18+** e **npm**

### Instalação e Execução

```bash
git clone https://github.com/FassinaRafael/medFlow.git
cd medFlow
npm install
npm run dev
```

> [!NOTE]
> O MedFlow funciona **100% offline / local-first** logo após `npm run dev`, sem exigir configuração prévia do Supabase — os dados iniciais de demonstração são carregados automaticamente no IndexedDB.

---

## ☁️ Configuração Opcional da Nuvem (Supabase)

Para habilitar autenticação e sincronização entre dispositivos:

1. Copie `.env.example` para `.env.local` e preencha as credenciais do seu projeto Supabase:

```env
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_your_key
```

*(O cliente também aceita `VITE_SUPABASE_ANON_KEY` como fallback.)*

2. No **SQL Editor** do painel do Supabase, execute o script [supabase/schema.sql](supabase/schema.sql). Ele cria as 10 tabelas da aplicação (`semesters`, `practice_locations`, `subjects`, `classes`, `class_checklist_states`, `exams`, `study_topics`, `reviews`, `field_notes`, `free_window_blocks`) com índices em chaves estrangeiras e políticas **Row Level Security (RLS)** restritas ao usuário autenticado.

---

## 📜 Scripts Disponíveis

| Comando | Descrição |
| :--- | :--- |
| `npm run dev` | Inicia o servidor de desenvolvimento Vite |
| `npm run build` | Executa checagem de tipos (`tsc --noEmit`) e build de produção (`vite build`) |
| `npm run preview` | Sobe uma pré-visualização local do build de produção (`dist/`) |
| `npm test` | Executa a suíte de testes unitários com Vitest (`vitest run`) |

---

## ▲ Deploy na Vercel

O arquivo [vercel.json](vercel.json) já está configurado para o framework **Vite**, com rewrites SPA (`/(.*) -> /index.html`) e cabeçalhos `Cache-Control: public, max-age=0, must-revalidate` para `/sw.js` e `/manifest.webmanifest`, garantindo atualização imediata do PWA em produção.

Caso utilize sincronização na nuvem, configure `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY` nas variáveis de ambiente do projeto na Vercel.
