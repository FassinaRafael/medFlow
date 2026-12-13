# Handoff

Passagem de contexto entre ferramentas (Antigravity ↔ Claude Code). Regras de quando atualizar: ver `AGENTS.md` → *Handoff rule*. Mantenha curto; sobrescreva as seções em vez de acumular histórico (o histórico está no `git log`).

**Última atualização:** Claude Code, 2026-12-13

## Em andamento

Nada. Onboarding de novos usuários concluído e na `main` (PRs #1 e #2).

## Decisões recentes

- **Tour inicial** (`OnboardingTourModal.tsx`): 3 passos — visão geral das 4 abas, Semana A/B (com seletor de semana se o usuário já tem grade própria) e escolha final: importar com IA / montar manualmente / explorar exemplo. "Pular" leva à escolha. Único caminho de cadastro é pela importação.
- Tour não abre sozinho para usuário logado que já tem grade própria (aparelho novo).
- **Grade de exemplo** é detectada por `code` + `createdAt` do seed (ids são remapeados para UUID). Enquanto o período selecionado for o exemplo, a tela Hoje mostra `DemoModeBanner` no lugar do aviso de modo local.
- **"Primeiros passos"** (`GettingStartedCard.tsx`, regra em `computeGettingStarted`): grade própria, confirmar Semana A/B, primeira prova, primeira janela livre planejada. Dados do exemplo não contam. Escolher a semana em qualquer lugar da UI confirma o passo. Estado só no aparelho (`medflow_getting_started_v1`).
- Foco do passo 4 virou "planejar uma janela livre" (detectável); o timer fica dentro do planejador.

## Próximos passos

- Ver no app real o estado "Tudo pronto" do cartão de Primeiros passos (só testado via unit test).
- Avaliar se o cartão está alto demais no celular (empurra "Próxima prática" para baixo).
- Opcional: botão direto para o planejador no passo 4 (hoje é só texto explicando onde tocar).

## Observações

- Nenhuma mudança de schema no Supabase nesta rodada.
- Acesso de push do Claude Code ao GitHub foi corrigido instalando o app do Claude no repositório.
