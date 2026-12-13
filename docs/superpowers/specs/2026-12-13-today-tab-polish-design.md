# Aba Hoje: pente fino (bugs, avisos redundantes, UX)

Data: 2026-12-13 · Status: aprovado

## Intenção

Muitos avisos e lembretes entraram no app (digest "Atenção hoje", Primeiros passos, modo local, grade de exemplo, badges). Na tela Hoje eles se repetem e competem com o conteúdo do dia. Objetivo: corrigir os bugs encontrados, deixar cada informação aparecer uma vez no lugar certo e manter a tela minimalista.

## Metas, não-metas, anti-metas

- **Metas:** corrigir os 5 bugs; um aviso por assunto; cor de alerta só quando há algo a fazer; no máximo um banner de orientação por vez.
- **Não-metas:** mudar dados/schema; mudar push diário, badge do ícone ou `reminderEngine` (evita rebuild/redeploy da Edge Function); redesenhar a linha do tempo.
- **Anti-metas:** esconder uma prova próxima ou limite de faltas; perder o acesso a revisões atrasadas.

## Abordagens consideradas

- **A) Atrasadas saem do banner e vão para o cartão de revisões (escolhida pelo usuário).** O banner fica com provas e faltas; o cartão de revisões mostra "N para hoje · M atrasadas" + "Reorganizar atrasadas".
- **B) Manter atrasadas no banner** e só ajustar cor/contagem. Menos mudança, mas continua repetindo a mesma informação em 3–4 lugares.

## Desenho

### Bugs
1. **Data congelada:** `App.tsx` passa a usar `useNow()` (já existe, atualiza a cada minuto e ao voltar ao app); `TodayScreen` recebe `now` por prop em vez de `new Date()` próprio.
2. **Dispensa do "Atenção hoje"** vale para o dia; só reaparece se surgir item novo ou piorar (nova prova na janela, menos faltas restantes). Regra pura e testada em `src/lib/` (fora do bundle do digest), comparando itens dispensados com os atuais. Armazenamento continua via `notificationSupport` (formato novo com chave `_v1` própria se precisar).
3. **"Ver mais em Estudos"** some: o banner lista todos os itens (provas ≤7d + faltas em alerta são poucos).
4. **Hero da próxima prática (celular):** com Maps → "Abrir no Maps" + "Checklist (x/y)"; sem Maps → um botão só "Detalhes e checklist (x/y)". Sem itens de checklist → sem contagem ("Ver detalhes").
5. **Linha do tempo vazia:** texto "Nenhuma aula neste dia." igual no celular e desktop; botão "Planejar janela" abre o planejador com início no próximo quarto de hora (não antes de 08:00) e fim +2h (limite 23:45), modo foco no celular como hoje.

### Avisos
- **"Atenção hoje"** (`TodayDigestBanner`) ignora itens `overdueReviews` na tela; push e badge seguem usando o digest completo.
- **Cartão de revisões:** contagem "N para hoje · M atrasadas" (M só se > 0). Com 0 pendentes: estilo neutro (`surface-card`, sem sino amarelo), texto "Nada para revisar hoje". Com M ≥ 2 e período editável: `OverdueReviewsCallout` (o mesmo de Estudos) dentro/abaixo do cartão — celular e desktop. `onRedistributeOverdueReviews` passa do `App` para `TodayScreen`.
- **Um banner de orientação por vez**, prioridade: grade de exemplo → Primeiros passos → modo local. "Atenção hoje" não conta (é sobre o dia).
- **Modo local:** dispensa persistente (`localStorage`, `medflow_sync_banner_dismissed_v1`); o "Entrar" do cabeçalho continua.
- **Faltas nos cartões de aula:** só com status warning/error ou presença/falta marcada (mesma regra de Estudos).

### UI
- Blocos da linha do tempo já encerrados (fim ≤ agora, só no dia de hoje) ficam esmaecidos (`opacity-60`), sem marcador de "agora".
- Desktop sem próxima prática: cartão neutro, sem faixa verde.
- Remover a prop não usada `syncState` de `TodayScreen`.
- Extrair o cartão de janela livre (duplicado celular/desktop) para um componente próprio, reduzindo `TodayScreen.tsx`.

## Fica com o construtor

- Texto exato dos rótulos, no tom do `DESIGN.md`.
- Onde exatamente o callout entra no cartão de revisões.
- Validar no navegador em 390px e 1194px (claro e escuro) antes do commit.
