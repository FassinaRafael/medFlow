# Handoff

Passagem de contexto entre ferramentas (Antigravity ↔ Claude Code). Regras de quando atualizar: ver `AGENTS.md` → *Handoff rule*. Mantenha curto; sobrescreva as seções em vez de acumular histórico (o histórico está no `git log`).

**Última atualização:** Claude Code, 2026-12-13

## Em andamento

Aba **Estudos** mais didática (objetivo: qualquer pessoa entender revisão espaçada sem explicação externa, mantendo simples). Ganhos rápidos feitos no commit `feat: make the studies tab more didactic`; melhorias de médio prazo ainda pendentes (abaixo).

## Decisões recentes

- **Etapas em vez de intervalos:** revisões aparecem como "●●○ 2ª revisão" (`ReviewStageChip`), não "Revisão 7d". Rótulos e dicas de como revisar por etapa ficam em `src/lib/reviewGuide.ts` (módulo separado de `studyEngine` para não deixar o bundle do digest desatualizado).
- **Ordem da Rotina:** Para Revisar Hoje → Próximas Provas → (Próximas da Semana | Disciplinas). A lista de hoje tem 2 colunas no `lg`.
- **Tela vazia ensina:** sem nenhum tema cadastrado, mostra os 3 passos (estudou → registre → lembramos) com o botão "Registrar primeiro tema".
- **Conclusão do dia:** cartão calmo "Revisões de hoje concluídas" + data da próxima. Sem emojis/confete (DESIGN.md proíbe).
- **Avaliação:** botões com ícones Lucide (Frown/Meh/Smile). "Ok" agora mostra no toast a data da próxima revisão ou "ciclo concluído".
- **Faltas** nos cards de disciplina só aparecem quando em alerta (warning/error); o histórico continua no modal da disciplina.

## Próximos passos

1. **Validar no app real** (só testado por unit test + build): ordem nova no celular, 2 colunas no desktop, cartão "como funciona", estado de conclusão no tema escuro.
2. **Tema "dominado"** (muda dados): após a 3ª revisão com Ok/Fácil o tema ganha selo; progresso da disciplina passa a ser "X temas dominados" e a meta arbitrária `targetTopicsCount` (padrão 10) deixa de ser o indicador. Exige checklist de novo campo do `AGENTS.md` (Dexie, `schema.sql`, `cloudSync`, testes).
3. **Sequência de dias revisando** como métrica principal da visão Progresso; gráficos de foco/formato recolhidos como detalhe (hoje ficam vazios para quem não usa o timer).
4. **"Reorganizar atrasadas"**: um botão que distribui revisões atrasadas nos próximos dias (regra pura em engine + testes), no lugar de +1d/+3d card a card.
5. **Cadastrar vários temas de uma vez** (um por linha no `StudyTopicModal`).
6. **Card de prova mais enxuto**: uma frase de status ("3 de 5 temas prontos") + Planejar; detalhes dentro da prova. Avaliar também vincular temas a uma prova específica (hoje conta todos da disciplina).
7. Pendências antigas do onboarding: ver "Tudo pronto" do cartão Primeiros passos no app real; avaliar altura do cartão no celular.

## Observações

- Nenhuma mudança de schema no Supabase nesta rodada.
- `StudiesScreen.tsx` não está formatado pelo Prettier desde antes desta rodada; não foi reformatado para não poluir o diff.
