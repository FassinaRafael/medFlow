# Handoff

Passagem de contexto entre ferramentas (Antigravity ↔ Claude Code). Regras de quando atualizar: ver `AGENTS.md` → *Handoff rule*. Mantenha curto; sobrescreva as seções em vez de acumular histórico (o histórico está no `git log`).

**Última atualização:** Antigravity, 2026-12-14

## Em andamento

`main` limpo em `c615c63` (48 suítes / 393 testes e build verdes). Graphify instalado na máquina e validado no `medflow` como projeto piloto.

## O que foi feito

- Instalado `graphifyy[mcp]` `0.9.130` (Python 3.13.7, executável `graphify` disponível globalmente).
- Integração Antigravity configurada na raiz do workspace (`.agents/rules/graphify.md`, `.agents/workflows/graphify.md`, referência em `AGENTS.md`, skill global em `~/.gemini/config/skills/graphify/SKILL.md` e servidor MCP `"graphify"` em `~/.gemini/config/mcp_config.json` apontando para `projects/medflow/graphify-out/graph.json`).
- Gerado o grafo local AST do `medflow` em `graphify-out/` (`225` arquivos, `1.638` nós, `5.446` arestas, `82` comunidades; `graph.json`, `GRAPH_REPORT.md`, `graph.html` — 0 tokens de LLM).
- Adicionado `graphify-out/` ao `.gitignore` (`c615c63`, já no `origin/main`).

## Próximos passos

1. **Uso no Claude Code:** o `graphify` CLI e `graphify-out/graph.json` já estão prontos localmente — usar direto via CLI (`graphify query "<pergunta>"`, `graphify def/callers/callees/outline`, `graphify update .`) ou opcionalmente rodar `graphify claude install` (e/ou configurar MCP stdio com `python -m graphify.serve graphify-out/graph.json`).
2. Opcional: `pip install "graphifyy[sql]"` para incluir os 2 arquivos `.sql` de `supabase/` no grafo.
3. Pendências anteriores de validação no celular: aba Hoje (blocos esmaecidos em dia útil, Reorganizar a partir do Hoje, virada da meia-noite com o app aberto em Hoje e Grade), aba Estudos e "Tudo pronto" do Primeiros passos.

## Observações

- `graphify-out/` fica apenas local (ignorado pelo git); rodar `graphify update .` após mudanças de código (AST-only, sem custo de API).
- Recarregar o Antigravity para ativar o servidor MCP `graphify`.
- Nenhuma alteração de código do app, schema Supabase ou Edge Function nesta rodada.
