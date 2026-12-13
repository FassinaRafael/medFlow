# Ajustes e Gestão: lista → detalhe

Data: 2026-12-13 · Status: aguardando aprovação

## Intenção

A tela de Ajustes virou 9 seções empilhadas com o mesmo peso visual: uso diário, ações raras e ações destrutivas se misturam. No desktop/iPad ela é a coluna de celular centralizada (`max-w-3xl`). Objetivo: dar hierarquia clara agrupando os ajustes em categorias, cada uma numa página curta, e dar ao `lg` um layout próprio de duas colunas, no padrão dos Ajustes do iPad.

## Metas, não-metas, anti-metas

- **Metas:** grupos com nome claro; ações perigosas isoladas; layout lista + detalhe no `lg`; poder abrir Ajustes direto num grupo.
- **Não-metas:** mudar o comportamento de qualquer ajuste (sync, lembretes, backup, reset continuam iguais); novos ajustes; mudança de dados/schema.
- **Anti-metas:** virar um labirinto (mais de 2 níveis); esconder o estado da conta/nuvem; perder a confirmação do reset.

## Abordagens consideradas

- **A) Lista → detalhe (escolhida pelo usuário).** Celular: lista de categorias → página da categoria. `lg`: as duas lado a lado. Páginas curtas, permite deep link, padrão conhecido do iPad. Custo: um toque a mais no celular.
- **B) Página única agrupada.** Celular: um scroll com títulos de grupo; `lg`: índice fixo + cards em 2 colunas. Mais simples, mas continua uma página longa.

## Desenho

### Categorias (ordem da lista)

| Id | Rótulo | Ícone (Lucide) | Resumo na linha | Conteúdo |
| :--- | :--- | :--- | :--- | :--- |
| `account` | Conta e nuvem | `Cloud` | e-mail ou "Modo local"; status do sync | cartão atual de conta + sincronizar |
| `schedule` | Grade e locais | `CalendarDays` | "2 períodos · 3 locais" | importar/compartilhar grade, períodos, locais de prática |
| `reminders` | Lembretes | `Bell` | "Ativos · 20:00" / "Desativados" | `RemindersSettingsSection` |
| `appearance` | Aparência | `Sun`/`Moon`/`Monitor` | "Claro" / "Escuro" / "Sistema" | seletor de tema |
| `help` | Ajuda | `Compass` | "Tour e primeiros passos" | tour + mostrar primeiros passos |
| `data` | Dados | `HardDrive` | "Backup e reset" | `BackupSettingsSection` e, abaixo, "Zona de perigo" com o reset (borda `error/25`, separada) |

A linha de conta fica no topo da lista com destaque leve (avatar/ícone maior), porque é o estado que mais importa ver.

### Celular (< `lg`)

```
┌──────────────────────┐      ┌──────────────────────┐
│ Ajustes e Gestão     │      │ ‹  Lembretes         │
│ ┌──────────────────┐ │  →   │                      │
│ │☁ fabio@…       › │ │      │ (conteúdo do grupo)  │
│ │  Sincronizado    │ │      │                      │
│ └──────────────────┘ │      └──────────────────────┘
│ ┌──────────────────┐ │
│ │▦ Grade e locais › │ │
│ │🔔 Lembretes     › │ │
│ │☀ Aparência     › │ │
│ │🧭 Ajuda         › │ │
│ │⛁ Dados         › │ │
│ └──────────────────┘ │
└──────────────────────┘
```
- Lista: linhas de `48px+` num cartão agrupado (divisórias `outline`), ícone + rótulo + resumo secundário + chevron.
- Detalhe: cabeçalho com voltar (`‹`) que retorna à lista; o voltar da lista fecha Ajustes (comportamento atual).
- Transição: slide horizontal curto com os tokens de `src/lib/motion.ts`; `prefers-reduced-motion` vira fade.

### Desktop/iPad (≥ `lg`)

```
┌ sidebar 220 ┬─ lista 280px ─────┬─ detalhe (max ~720px) ───────┐
│             │ Ajustes e Gestão  │ Grade e locais               │
│             │ ☁ fabio@…  ●      │ ┌──────────────────────────┐ │
│             │ ▦ Grade e locais ▌│ │ Importar grade com IA    │ │
│             │ 🔔 Lembretes      │ └──────────────────────────┘ │
│             │ ☀ Aparência       │ Períodos …                   │
│             │ 🧭 Ajuda          │ Locais …                     │
│             │ ⛁ Dados           │                              │
└─────────────┴───────────────────┴──────────────────────────────┘
```
- Grid `280px / 1fr`, altura da tela, cada coluna com scroll próprio (mesmo padrão do Caderno de Prática).
- Item ativo com `SlidingPill` (como a sidebar). Seleção padrão ao abrir: `account`.
- No `lg` não há botão voltar (a sidebar já navega); o título fica na coluna da lista.
- Navegação por teclado: a lista é um `nav` com botões `aria-current`; ao trocar de grupo o foco vai para o título do detalhe.

### Deep link

- `SettingsScreen` recebe `initialSection?: SettingsSectionId`. No celular abre direto no detalhe; no `lg` seleciona o grupo.
- Usos: "Abrir Ajustes" da tela Hoje sem período → `schedule`. Sidebar e tab bar → sem seção (lista no celular, `account` no `lg`).

### Organização do código

- Tipos e metadados das categorias (id, rótulo, ícone) e a função pura que calcula o resumo de cada linha em `src/lib/settingsSections.ts`, com testes.
- Conteúdo de cada grupo vira um componente em `src/components/settings/` (`AccountSettings`, `ScheduleSettings`, `AppearanceSettings`, `HelpSettings`, `DataSettings`); `RemindersSettingsSection` e `BackupSettingsSection` são reaproveitados.
- `SettingsScreen` fica só com o shell lista/detalhe e o estado da seção selecionada; a interface de props com o `App` continua a mesma (mais `initialSection`).

## Fica com o construtor

- Detalhes visuais finos (espaçamentos, tamanho do ícone da linha de conta) seguindo `DESIGN.md`.
- Texto exato dos resumos, desde que curto e no tom do `DESIGN.md`.
- Atualizar `DESIGN.md` com o padrão lista → detalhe de Ajustes.
- Validar no navegador em 390px e 1194px (claro e escuro) antes do commit.
