# Handoff

Passagem de contexto entre ferramentas (Antigravity ↔ Claude Code). Regras de quando atualizar: ver `AGENTS.md` → *Handoff rule*. Mantenha curto; sobrescreva as seções em vez de acumular histórico (o histórico está no `git log`).

**Última atualização:** Claude Code, 2026-12-13

## Em andamento

Pente fino da aba **Hoje** concluído no branch `today-tab-polish` (spec `docs/superpowers/specs/2026-12-13-today-tab-polish-design.md`, plano em `docs/superpowers/plans/`). Testes (300) e build verdes; conferido no navegador em 390px e 1194px, claro e escuro. Falta juntar ao `main`.

## O que foi feito

- **Data viva:** `App.tsx` usa `useNow()`; `TodayScreen` recebe `now` por prop. PWA aberto de um dia para o outro passa a mostrar o dia novo.
- **"Atenção hoje"** só com provas (≤ 7 dias) e faltas em alerta, todas listadas (sem "Ver mais em Estudos"). Dispensa vale pelo dia e só volta se surgir item novo ou piorar (`src/lib/digestDismissal.ts`, chave `medflow_today_alerts_dismissed_v1`). Push e badge continuam com o digest completo; `reminderEngine` intocado (sem redeploy da função).
- **Revisões atrasadas** saíram do banner: o cartão Revisões de Hoje mostra `3 para hoje · 2 atrasadas` e "Reorganizar atrasadas" (≥ 2), no celular e no desktop. Sem pendências, o cartão fica neutro ("Nada para revisar hoje").
- **Um banner de orientação por vez:** grade de exemplo → Primeiros passos → modo local (`src/lib/todayScreenEngine.ts`). O X do modo local agora vale de vez (localStorage).
- **Faltas nos cards de aula** só em alerta. **Blocos encerrados** da linha do tempo em `opacity-60`.
- **Próxima prática (celular):** sem Maps, um botão só "Detalhes e checklist (x/y)"; sem checklist, "Ver detalhes".
- **Linha do tempo vazia:** "Nenhuma aula neste dia." (ou "Só a prática acima neste dia."); "Planejar janela" sugere a partir do próximo quarto de hora (some depois das 23:45).
- Cartão de janela livre extraído para `src/components/today/FreeWindowCard.tsx`; `DESIGN.md` e `AGENTS.md` atualizados.

## Próximos passos

1. **Juntar `today-tab-polish` ao `main`** e validar no celular de verdade (esmaecimento em dia útil, Reorganizar a partir do Hoje).
2. Pendências menores da revisão final: remover a chave antiga `medflow_digest_dismissed_v1` do localStorage; alinhar o tick do `useNow` ao minuto; a janela sugerida no estado vazio pode cair em cima da prática do dia (já era assim).
3. Na Grade, `selectedScheduleDay` fica no dia em que o app abriu se ele atravessar a meia-noite (fora do escopo desta rodada).
4. Pendências antigas: validar a aba Estudos no app real; avaliar vincular temas a uma prova específica (hoje a prontidão conta todos da disciplina); "Tudo pronto" do Primeiros passos no app real.

## Observações

- Nenhuma mudança de schema no Supabase nem na Edge Function nesta rodada.
- Ainda há um dev server antigo na porta 5199 (de outra sessão).
