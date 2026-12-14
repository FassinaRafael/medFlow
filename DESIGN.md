---
name: "MedFlow — Assistente de Estudos & Rotina"
description: "Minimalismo clínico-editorial para rotina acadêmica e estudos de Medicina, com foco em legibilidade, codificação semântica por tipo de atividade e zero ruído visual."
---

## Overview

O **MedFlow** adota uma estética de **minimalismo clínico-editorial**, inspirada em ferramentas de produtividade de alta precisão como Linear, Notion Calendar e Apple Health. A interface é limpa, respirável e de alta legibilidade, pensada para estudantes de Medicina alternarem rapidamente entre aulas teóricas, práticas externas (UPA, UBS, CME, hospitais) e janelas de estudo.

- **Iconografia:** nunca usar emojis na interface. Usar exclusivamente ícones lineares **Lucide** com `stroke-width: 1.75`. Tamanhos: `16px` (ações e navegação lateral), `20px` (tab bar), `14px` (ícones inline em metadados).
- **Temas:** claro (padrão), escuro e "seguir o sistema". O tema escuro usa os mesmos nomes de tokens com valores próprios (ver *Dark Mode*). Nenhum componente usa cores fixas da paleta do Tailwind (`bg-white`, `text-slate-*` etc.): somente tokens semânticos.
- **Fonte da verdade no código:** `src/index.css` (`@theme` para o claro, `:root.dark` para o escuro). Este documento deve acompanhar esse arquivo.

## Colors

A paleta combina neutralidade clínica de alto contraste com **Teal 700 (`#0F766E`)** como cor primária, e uma codificação semântica rigorosa por categoria de atividade, aplicada em badges suaves e na barra lateral de `3px` dos cards.

- **Canvas & superfícies:** `surface` (`#F8FAFC`) como fundo principal; `surface-card` (`#FFFFFF`) para cards, com borda `outline` (`#E2E8F0`); `surface-subtle` (`#F1F5F9`) para hover, trilhos de abas segmentadas e campos secundários.
- **Texto:** `on-surface` (`#0F172A`) primário, `on-surface-secondary` (`#475569`) secundário, `on-surface-muted` (`#64748B`) para metadados. O muted foi ajustado de `#94A3B8` para `#64748B` para atingir contraste AA.
- **Categorias semânticas:**
  - **Aula teórica:** índigo — `theory` (`#4F46E5`) em texto/barra, `theory-container` (`#EEF2FF`) no fundo do badge.
  - **Prática (inclui quinzenais):** esmeralda — `practice` (`#059669`), `practice-container` (`#ECFDF5`), texto do badge em `on-practice-container` (`#047857`).
  - **Janela livre / estudo:** cinza azulado — `study-window` (`#64748B`), fundo `study-window-container` (`#F1F5F9`) com borda tracejada `outline-dashed` (`#CBD5E1`).
  - **Alerta / prova / revisão pendente:** âmbar — `warning` (`#AE5F05`, ajustado de `#D97706` para AA), fundo `warning-container` (`#FFFBEB`).
  - **Erro / falta / ação destrutiva:** `error` (`#B91C1C`, ajustado de `#DC2626` para AA), fundo `error-container` (`#FEF2F2`).

```yaml
colors:
  primary: "#0F766E"
  on-primary: "#FFFFFF"
  primary-container: "#F0FDFA"
  on-primary-container: "#0F766E"
  surface: "#F8FAFC"
  surface-card: "#FFFFFF"
  surface-subtle: "#F1F5F9"
  on-surface: "#0F172A"
  on-surface-secondary: "#475569"
  on-surface-muted: "#64748B"
  outline: "#E2E8F0"
  outline-dashed: "#CBD5E1"
  theory: "#4F46E5"
  theory-container: "#EEF2FF"
  practice: "#059669"
  practice-container: "#ECFDF5"
  on-practice-container: "#047857"
  study-window: "#64748B"
  study-window-container: "#F1F5F9"
  warning: "#AE5F05"
  warning-container: "#FFFBEB"
  error: "#B91C1C"
  on-error: "#FFFFFF"
  error-container: "#FEF2F2"
```

## Dark Mode

Ativado pela classe `dark` em `<html>` (preferência `light | dark | system`, persistida no dispositivo). A meta `theme-color` muda de `#0F766E` (claro) para `#0B1220` (escuro). O escuro é um azul-noite profundo, não preto puro; as cores semânticas sobem de luminosidade para manter contraste e os containers viram tons escuros saturados da mesma família.

Regras:
- Mesmos nomes de token: nunca criar variantes `dark:` com cores fixas nos componentes.
- Sombras perdem relevância no escuro; a hierarquia vem de `surface` → `surface-card` → `surface-subtle` e das bordas `outline`.
- O primário passa a Teal 500 (`#14B8A6`) com texto escuro (`on-primary: #042F2E`).

```yaml
colors-dark:
  primary: "#14B8A6"
  on-primary: "#042F2E"
  primary-container: "#0D2B2B"
  on-primary-container: "#5EEAD4"
  surface: "#0B1220"
  surface-card: "#111A2C"
  surface-subtle: "#182338"
  on-surface: "#F1F5F9"
  on-surface-secondary: "#94A3B8"
  on-surface-muted: "#64748B"
  outline: "#24324A"
  outline-dashed: "#334663"
  theory: "#818CF8"
  theory-container: "#1E2246"
  practice: "#10B981"
  practice-container: "#0C2B22"
  on-practice-container: "#6EE7B7"
  study-window: "#94A3B8"
  study-window-container: "#131E31"
  warning: "#FBBF24"
  warning-container: "#2E200A"
  error: "#F87171"
  on-error: "#450A0A"
  error-container: "#331318"
```

## Typography

Família única **Inter** (400/500/600/700) para clareza editorial. Todo horário, contador e data curta usa `tabular-nums`. Caixa alta (`uppercase tracking-wider`) é restrita a micro-labels de seção, turno ou categoria (ex.: `MANHÃ`, `JANELA LIVRE`, `PRÓXIMA PRÁTICA`).

| Token | Uso |
| :--- | :--- |
| `headline-lg` | Título de tela e de modal/sheet |
| `title-md` | Título de card e de seção |
| `body-md` | Texto corrido, metadados de card, inputs |
| `body-medium` | Botões, itens de navegação, itens de lista com ênfase |
| `label-md` | Horários, datas, professor |
| `label-sm` | Badges, micro-labels, rótulos da tab bar |

Icons: Lucide

```yaml
typography:
  headline-lg:
    fontFamily: "Inter"
    fontSize: 20px
    fontWeight: 600
    lineHeight: 28px
    letterSpacing: -0.4px
  title-md:
    fontFamily: "Inter"
    fontSize: 15px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: -0.15px
  body-md:
    fontFamily: "Inter"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 19px
    letterSpacing: 0px
  body-medium:
    fontFamily: "Inter"
    fontSize: 13px
    fontWeight: 500
    lineHeight: 18px
    letterSpacing: 0px
  label-md:
    fontFamily: "Inter"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0px
    fontFeature: '"tnum" 1'
  label-sm:
    fontFamily: "Inter"
    fontSize: 11px
    fontWeight: 500
    lineHeight: 15px
    letterSpacing: 0.2px
```

## Layout & Spacing

PWA mobile-first, projetado para `390px` de largura, com margem lateral de `16px` e ritmo de espaçamento em múltiplos de `4px`.

- **Mobile (< `lg`):** conteúdo em coluna única com `max-width: 560px` centralizado. **Bottom tab bar** fixa de `64px` com 5 itens (ícone `20px` + label `label-sm`): **Hoje**, **Grade**, **Estudos**, **Prática**, **Ajustes**. Fundo `surface-card/85` com `backdrop-blur-md`, borda superior `outline` e respeito a `safe-area-inset-bottom`. O conteúdo reserva `pb-[calc(6rem+safe-area)]`.
- **Tablet/desktop (≥ `lg`, alvo iPad `1194px`):** **sidebar** fixa de `220px` (logo, seletor de período, navegação, ciclo Semana A/B, conta/nuvem, Ajustes) e conteúdo com margem `24px`. Telas com painel auxiliar usam grid `1.85fr / 1fr`, com a coluna direita `sticky`.
- **Alvos de toque:** mínimo `40px` de altura (`44px` em itens de checklist/revisão). Chips compactos de ação (`+1d`, avaliação, modelos) usam `min-h-[40px] lg:min-h-[30px]`: grandes no toque, densos no desktop.
- **Cabeçalho de tela:** data/contexto em `label-md` secundário acima do título `headline-lg`; ações compactas à direita.

```yaml
spacing:
  xxs: 2px # micro-step: icon↔label gaps and compact chip padding only
  xs: 4px
  sm: 8px
  md: 12px
  page-margin: 16px
  lg: 20px
  xl: 24px
  tab-bar: 64px
```

## Elevation & Depth

Hierarquia por **contornos sutis e contraste tonal**, sem sombras pesadas.

- **Cards:** `surface-card` + borda `1px outline` + sombra ultraleve `0 1px 2px rgba(15,23,42,0.04)`.
- **Janelas livres:** `study-window-container` + borda `1px dashed outline-dashed`, sem sombra.
- **Barras fixas** (tab bar, cabeçalhos): translucidez com `backdrop-blur`.
- **Sheets e modais:** overlay `on-surface/40` com `backdrop-blur-[2px]`; sombra `0 -8px 24px rgba(15,23,42,0.12)` (sheet), `0 16px 40px rgba(15,23,42,0.16)` (dialog) e `-8px 0 24px rgba(15,23,42,0.10)` (drawer).
- **Toasts:** sombra `0 10px 28px rgba(15,23,42,0.14)`.

## Shapes

- **Cards:** raio `14px` (`lg`), frequentemente com barra lateral esquerda de `3px` na cor da categoria.
- **Botões e inputs:** raio `10px` (`md`).
- **Checkboxes e abas segmentadas internas:** raio `6px` (`sm`).
- **Badges, pílulas e botões circulares:** `9999px` (`full`).
- **Bottom sheet mobile:** cantos superiores de `20px` com "pegador" `40×4px` em `outline-dashed`.

```yaml
rounded:
  sm: 6px
  DEFAULT: 10px
  md: 10px
  lg: 14px
  full: 9999px
```

## Motion & Micro-interaction

Transições rápidas, discretas e funcionais, sem animações decorativas em loop. Implementadas com a biblioteca **`motion`** (`motion/react`, componentes `m.*` dentro de `<LazyMotion strict>`); tokens em `src/lib/motion.ts`. `<MotionConfig reducedMotion="user">` desliga transformações para quem prefere menos movimento (opacidade continua).

- **Mudança de estado** (hover, cor): `120ms ease-out`, só cor e opacidade (CSS).
- **Molas sem bounce visível:** `SPRING_SNAPPY` (`stiffness 520 / damping 38`) para abas, segmented controls, pílulas e checks; `SPRING_SHEET` (`420 / 40`) para sheets e drawers.
- **Indicador deslizante:** a opção ativa de abas, navegação e segmented controls usa `SlidingPill` (`layoutId` compartilhado) em vez de troca seca de fundo.
- **Sheets e modais (`AdaptivePanel`):** entrada **e** saída animadas. Mobile: bottom sheet sobe/desce com mola e fecha arrastando para baixo pelo pegador ou cabeçalho (> `120px` ou flick rápido); o backdrop clareia conforme o arraste. Desktop: drawer desliza da direita; dialog faz `scale 0.97 → 1` + fade (`180ms`). Componentes que dependem de dados devem manter o último valor durante a saída (`useRetainedValue`).
- **Troca de tela/aba:** crossfade só de opacidade (`160ms`); nunca `transform` no contêiner da tela (quebra elementos `fixed`).
- **Toasts:** entram do topo (`y -12 → 0`, `scale 0.98 → 1`) e saem com fade.
- **Toque:** `whileTap` com `scale 0.97` em botões de navegação; `0.985` em linhas/cards.
- **Checks:** checkboxes de checklist, revisões e blocos usam `AnimatedCheck` (traço desenhado em `180ms`); itens já marcados ao abrir a tela não animam.
- **Colapsos e listas:** barras de ação que somem ao concluir (revisões) recolhem a altura com fade; blocos do planejador entram/saem com fade e reposicionam com `layout`.
- **Números que mudam:** contadores de resumo (resumo da semana na Grade, sequência de revisão e "Revisões em dia" no Progresso, Presenças/Faltas/Saldo na frequência) usam `AnimatedNumber`: contam do valor anterior ao novo em `NUMBER_TWEEN` (`450ms`, `EASE_CLINICAL`; mais longo que os outros tokens porque abaixo de ~350ms a contagem fica ilegível). **Só anima quando o valor muda**, nunca ao montar ou trocar de tela; leitor de tela recebe só o valor final; com movimento reduzido, pula direto. Barras que acompanham esses números animam `scaleX` (`origin-left`), não `width`.
- **Carregamento:** áreas que esperam dados mostram `Skeleton` dentro de `SkeletonGroup` (`role="status"` com rótulo), imitando o layout final — nunca texto "Carregando...". O grupo fica invisível nos primeiros `150ms` (cargas rápidas não piscam). O brilho que atravessa os blocos (`1.4s`) é o **único loop permitido**, e só enquanto espera; com movimento reduzido os blocos ficam estáticos. Hoje: abertura do app e resumo diário em Ajustes.
- **Cards clicáveis:** `active:scale-[0.99]` em CSS (com `motion-reduce:active:scale-100`) para aulas, janelas e provas.
- **Curvas:** entrada `cubic-bezier(0.22, 1, 0.36, 1)`, saída `150ms cubic-bezier(0.3, 0, 1, 1)`. Animar só `transform` e `opacity` (zero layout shift).
- **Foco:** `outline 2px primary` com `offset 2px` em todo elemento interativo (`:focus-visible`).

```yaml
motion:
  state-change:
    duration: 120ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 180ms
    delay: 0ms
    timingFunction: cubic-bezier(0.22, 1, 0.36, 1)
  surface-exit:
    duration: 150ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

- **Tom de voz:** direto, clínico e calmo, como um colega organizado do ciclo clínico. Sem exclamações excessivas, sem frases motivacionais vazias e **sem emojis**.
- **Capitalização:** sentence case em títulos, botões e itens de lista; caixa alta apenas em micro-labels e siglas de local (`UPA`, `UBS`, `CME`).
- **Dados:** horários em 24h com travessão e `tabular-nums` (`07:00 – 11:00`); durações compactas (`2h30`, `1h15 livres`); datas em pt-BR (`Segunda-feira, 17 Ago`); contexto separado por ponto médio (`6º período · P6A · Subgrupo 3`).
- **Estados vazios:** explicam a ausência e oferecem a próxima ação (ex.: `Nenhuma atividade agendada para este turno.`).
- **Erros:** dizem o que aconteceu e o que fazer, sem jargão técnico.

## Components

Padrões canônicos (os nomes entre parênteses são os componentes React correspondentes).

- **Class card (aula):** card padrão com barra lateral `3px` (`theory` ou `practice`), título `title-md`, badge da categoria à direita, linha `local • grupo` em `body-md` secundário, professor com ícone `user`. **Quinzenal:** fundo `practice-container/55`, borda tracejada `practice/50` e borda esquerda `4px practice`; badge "Quinzenal" tracejado.
- **Free window card (janela livre):** container tracejado `study-window`; badge `JANELA LIVRE` + tempo livre restante em `primary`; botão "Gerenciar"; blocos planejados como linhas checkáveis (`surface-card`, `min-h 40px`, ícone da categoria + horário + título).
- **Grade semanal (`ScheduleScreen`, lógica em `weekGridEngine.ts`):** no `lg`, cabeçalho com o número do dia (`22px` semibold, `tabular-nums`) sobre o micro-label do dia; hoje em `primary` com sublinhado `2px` e coluna em `primary-container/40`. Navegação por datas reais: `Hoje ‹ ›` no cabeçalho (desktop) ou barra `‹ 14 – 18 Dez / Semana B › Hoje` (mobile); a paridade A/B é consequência da data (alterna a partir da semana de hoje, já com o ajuste manual do ciclo) e aparece como rótulo `SEM A`/`SEM B` no canto do eixo. No fim de semana a grade abre na semana seguinte. Atalhos no desktop: `T` (semana atual), `←/→` (semana), `N` (nova aula), ignorados em campos de texto e com painel aberto. Linha **Dia todo** com as provas da semana (chip `warning-container`, ícone `calendar-clock`). Linha **Agora**: traço `2px primary` com ponto na coluna de hoje e horário em pílula `primary` no eixo; a grade rola até ela ao abrir se estiver fora da tela. Aulas e janelas já encerradas ficam em `opacity-60`. No mobile, as pílulas de dia mostram dia da semana + data, ponto `warning` quando há prova, e o dia selecionado lista as provas em **Dia todo** antes dos turnos.
- **Acabamento da grade semanal:** **entrada em cascata** dos cards e janelas via CSS (`.grid-card-enter` em `index.css`: `opacity` + `translateY(6px)`, `180ms`, atraso `--enter-delay` = coluna × 30 ms + item × 25 ms, `fill-mode: backwards` para não prender o `transform` e manter o `active:scale`; só fade com `prefers-reduced-motion`), repetida ao trocar de semana. **Recolher horários vazios** (`buildTimeAxis` em `timeAxisEngine.ts`): horas sem aula nem janela viram faixa de `18px` em `surface-subtle/70` com rótulo menor; botão `fold-vertical` no cabeçalho (ligado por padrão, `medflow_grade_compact_hours_v1`). **Resumo da semana** no rodapé: horas de aula + práticas/teóricas, tempo livre planejado com barra (`role="meter"`) e provas (em `warning` quando houver). **Mobile:** pílulas de dia com até 4 pontos de carga (`practice`/`theory`) e **deslizar** para o lado troca o dia (`useHorizontalSwipe`, `touch-action: pan-y`; sexta → segunda da semana seguinte). Abas Semana/Mês/Pendências usam `SegmentedControl`.
- **Ação contextual do card de aula (`ClassCardActionBar`, regra em `classCardEngine.ts`):** no máximo **uma** ação por card, conforme o momento: aula começada (ou a 15 min) sem registro, até 7 dias atrás → **Chamada** `[✓][✗]` (desktop, botões-ícone `28px`) ou `Presente | Falta` (mobile, `min-h 40px`); prática já começada com registro → **Nota de campo** (`notebook-pen`); aula mais tarde hoje com local → **Ver local** (`navigation`, abre o mapa). No desktop a ação só aparece em cards com altura ≥ `120px` (o título cai para 1 linha se faltar espaço). Presença/falta registrada vira marca `check-circle-2` (`on-primary-container`) / `x-circle` (`error`) ao lado do horário. Aulas passadas com chamada pendente não ficam esmaecidas. Registro mostra toast com **Desfazer**.
- **Prévia da aula (`useClassHoverPreview`):** no desktop, ao passar o mouse (350 ms) ou focar pelo teclado, um cartão flutuante `288px` (`role="tooltip"`, sombra de dialog) mostra data/horário, disciplina, tipo e frequência, local + endereço, professor, turma e faltas usadas/permitidas (cor do `statusVariant`). Fecha ao rolar, redimensionar ou arrastar.
- **Janela livre na grade semanal (`lg`, `DesktopFreeWindow`, layout em `windowBlockLayoutEngine.ts`):** vazia, mostra horário + "Janela Livre" + `OccupancyBar`. Com blocos, vira um mini-calendário: **todos** os blocos aparecem na altura real do horário (mesmo eixo da grade, inclusive com horas recolhidas), como chips `surface-card` com filete `primary` de `2px` à esquerda. O conteúdo encolhe com a altura: ≥ `40px` ícone da categoria + título + `início – fim`; ≥ `22px` uma linha (ícone, início, título); menor, só o título em `10px` (altura mínima `14px`). Concluído = fundo `surface-card/70`, título riscado e `check`. Blocos sobrepostos dividem a largura em faixas lado a lado (sem ícone, título quebrando em até 3 linhas). Trechos livres com ≥ `20px` levam o rótulo `1h30 livres` em `10px`. Horário da janela e ocupação ficam no `title` e num texto `sr-only`.
- **Ocupação da janela livre (`OccupancyBar`):** barra `4px` (`outline/70` com preenchimento `primary`) + rótulo `4h livres` / `2h30 livres de 4h` / `Janela planejada`; `role="meter"`.
- **Pendências da grade (`GradePendingsPanel`, regras em `gradePendingsEngine.ts`):** no `lg`, coluna lateral de `272px` (sticky) ao lado da grade semanal, com botão `list-todo` no cabeçalho para mostrar/ocultar (preferência no aparelho, `medflow_grade_pending_panel_v1`). Grupos recolhíveis com micro-label + contador: **Sem horário** (revisões abertas da semana em exibição e todas as atrasadas, sem bloco), **Na grade** (já encaixadas, com pílula `primary-container` do dia/hora) e **Próximas provas** (contagem regressiva em `warning` até 7 dias, botão Planejar). Revisão = checkbox circular `warning` + tema + `disciplina · D+n · data`; atrasadas em `warning-container/40`. **Arrastar** uma revisão sem horário até uma janela livre futura a encaixa ali (45 min no primeiro espaço livre, ou ≥ 30 min); durante o arraste as janelas aceitas ficam `primary-container/50` tracejadas e o alvo vira borda sólida `primary` com anel. Alternativa sem arrastar: botão `calendar-plus` (próxima janela livre). Encaixe mostra toast com **Desfazer**. No mobile, a aba **Pendências** (com contador `warning`) ao lado de Semana/Mês mostra o mesmo painel, sem arrastar.
- **Timeline do dia:** grid `[48px | 1fr]` no mobile (início/fim empilhados) e `[96px | 1fr]` no iPad (intervalo + duração).
- **Badge:** pílula `label-sm`, `px-sm py-xs`, fundo `*-container` e texto da categoria. **Numérico:** `min-w 20px h-5` com `tabular-nums`. **Dot:** `8px` (ex.: revisões pendentes na tab "Estudos").
- **Button:**
  - *Primary:* `bg-primary text-on-primary rounded-md body-medium`, hover `opacity-90`.
  - *Secondary:* `surface-card` + borda `outline`, hover `surface-subtle`.
  - *Icon:* quadrado `36–40px`, borda `outline`, ícone `16px`.
  - *Destrutivo:* texto/borda `error`, confirmação antes de apagar.
  - *Disabled:* `opacity-45`, `cursor-not-allowed`.
- **Segmented tabs** (Semana A/B, filtros): trilho `surface-subtle` com borda `outline` e `p-xs`; aba ativa `surface-card` com sombra ultraleve; `role="tablist"` / `aria-selected`.
- **Checklist item:** `role="checkbox"`, caixa `16px` `rounded-sm`; marcada fica `bg-primary` com `check` e o texto passa a secundário riscado. Itens de revisão usam marcador circular.
- **Input / select / textarea:** `surface-card`, borda `outline`, `rounded-md`, `px-md py-sm`, `body-md`; foco troca a borda para `primary`.
- **Sheet / modal (`AdaptivePanel`, `ModalSheet`):** mobile = bottom sheet (`max-h 90vh`, `max-w 520px`); `lg` = **drawer** lateral direito em altura total, ou **dialog** centralizado (`max-h 85vh`). Cabeçalho com `headline-lg` + subtítulo opcional + botão fechar (`X`, borda `outline`). Fecha com Esc e clique no overlay; foco preso no painel.
- **Aba Prática:** de cima para baixo, **cartão da prática** (a de hoje fica até a meia-noite, com "Anotar sobre esta prática" já preenchido; senão a próxima, só com horário, checklist e Maps), **A pesquisar (n)** (até 3 itens + "Ver todas", cada um com "Virar tema"; some quando vazio), busca, pílulas de local (`aria-pressed`) e o **diário agrupado** por "Seg, 07 Dez · Local · n notas" (cards sem local/data, que vão no cabeçalho do grupo). Filtro de período começa no período ativo. Desktop: "Nova anotação" abre um rascunho no painel, salvo só quando ganha título ou texto (sem título → "Anotação de 07 Dez"); nada de nota de exemplo criada no clique.
- **Captura da prática:** **anotação rápida** no topo da aba Prática (um campo, chip "É uma dúvida"; atalho "Nota rápida" no ícone do app no Android → `?tab=pratica&quick=1`); vai para **Para completar** até ser editada. Quando a prática de hoje termina, convite **"Como foi a prática?"** no Hoje e no cartão da Prática (+ ponto `practice` na aba) até registrar ou "Agora não". O registro guiado tem três campos opcionais (vi / fiz / pesquisar, uma dúvida por linha) + "Dia da prática"; fechar sem salvar mantém o rascunho. Sem gravação de áudio (LGPD): o app sugere o microfone do teclado.
- **Toast (`ToastBanner`):** desktop no topo à direita (`380px`); mobile em largura total com margem `16px`, **logo acima da barra de abas** (alcance do polegar) e no topo enquanto houver sheet/modal aberto (`useAnyPanelOpen`), para não cobrir as ações do painel; `rounded-lg`, ícone de sucesso (`on-practice-container`) ou erro (`error`), botão fechar `28px`. Fica acima de sheets e modais (`z-[60]` > `z-50`). Ações de um toque que alteram dados (concluir/avaliar revisão, frequência) e **toda exclusão** mostram **Desfazer** no toast (`showUndoToast`, 6 s); exclusões restauram a cascata inteira.
- **Avaliação de revisão (`ReviewRatingPrompt`):** faixa "Como foi?" com `Difícil · Ok · Fácil` (mesmo estilo dos chips `+1d`) que aparece recolhida abaixo da revisão recém-concluída; ignorar mantém o cronograma.
- **Aviso de privacidade (`PatientPrivacyHint`):** abaixo de todo campo de texto livre clínico; `label-sm`, ícone `ShieldAlert` em `warning`, ligado ao campo por `aria-describedby`.
- **Alert banner** (revisões pendentes, prova próxima): `warning-container` + ícone `bell-ring` em `warning`, micro-label em caixa alta e seta à direita.
- **Resumo do dia (`TodayDigestBanner`):** variante do alert banner no topo de Hoje com micro-label `ATENÇÃO HOJE` e **só provas (≤ 7 dias) e faltas em alerta**, todas listadas (linhas `min-h 44px`; ícone `calendar-clock` para prova, `user-x` para faltas, em `error` quando o limite foi atingido). Revisões atrasadas ficam no cartão de revisões, não aqui (push e badge continuam com elas). O X dispensa pelo resto do dia; volta só se surgir item novo ou piorar (`digestDismissal.ts`).
- **Dicas de primeiro uso (`FirstUseHint`, regras em `src/lib/firstUseHints.ts`):** cartão inline no fluxo da página, junto do que explica, em `primary-container` com borda `primary/20`, ícone `lightbulb` e botão "Entendi"; caret opcional apontando para o alvo. **Uma por vez** (a da barra de foco tem prioridade e segura as de tela) e **uma vez por aparelho** (`medflow_first_use_hints_v1`): some no "Entendi" ou quando a pessoa faz o que a dica explica. Nunca com o tour aberto. Hoje são 4: tocar numa aula (Grade), janela livre ainda por vir (Hoje), barra de foco flutuante, e busca global (Estudos/Prática, a partir de 8 temas ou anotações). Ajustes → Ajuda → **Rever dicas** limpa a lista. Entra com fade + `y 4px` (`FADE`), sai com `FADE_EXIT`. Não usar tour com spotlight em sequência: quebra quando o layout muda.
- **Avisos na tela Hoje (regras em `todayScreenEngine.ts`):** no máximo **um** banner de orientação por vez, nesta prioridade: grade de exemplo → Primeiros passos → modo local (o X do modo local vale de vez; o "Entrar" do cabeçalho continua). Cor de alerta (`warning-container`) só quando há algo a fazer: o cartão **Revisões de Hoje** fica `surface-card` com `check-circle-2` e "Nada para revisar hoje" quando zerado, e mostra `5 para hoje · 2 atrasadas` com "Reorganizar atrasadas" a partir de 2 atrasadas. Faltas nos cards de aula só aparecem em alerta. Blocos da linha do tempo já encerrados ficam em `opacity-60`.
- **Switch:** trilho `44×24px` `rounded-full` (`primary` ligado, `outline-dashed` desligado) com botão `surface-card` de `20px`; `role="switch"` + `aria-checked`.
- **Ajustes e Gestão (lista → detalhe, `SettingsScreen` + `components/settings/`):** 6 categorias (Conta e nuvem, Grade e locais, Lembretes, Aparência, Ajuda, Dados; ids e resumos em `settingsSections.ts`). Cada linha: ícone Lucide em bloco `primary-container` `36px` + rótulo `body-medium` + resumo do estado em `label-sm` secundário (`2 períodos · 3 locais`, `Notificações ativas`); a linha de conta fica num cartão próprio no topo, maior (`44px`), com resumo em `error` quando o sync falha. Sem emojis. **Mobile:** a lista é a página inicial; cada categoria abre uma página com voltar (`‹`), micro-contexto `Ajustes` acima do título `headline-lg` e transição horizontal curta (fade com movimento reduzido). **`lg`:** grid `280px / 1fr` na altura da tela, cada coluna com rolagem própria; item ativo com `SlidingPill` `primary-container` e sem chevron; detalhe com largura máx. `720px`; abre em Conta e nuvem. Dentro de cada página, subgrupos usam micro-label em caixa alta (`PERÍODOS`, `BACKUP`); ações destrutivas ficam no subgrupo `ZONA DE PERIGO` (micro-label `error`, cartão com borda `error/25`) no fim de Dados.
- **Navigation:** item ativo da sidebar em `primary-container` / `on-primary-container`; tab ativa da bottom bar em `primary`; inativos em `on-surface-secondary`. Badges de pendência em `warning`.
