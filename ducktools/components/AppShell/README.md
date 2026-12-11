# AppShell

A casca do ducktools: barra lateral com as ferramentas, barra superior com o projeto atual, tema e a ação principal.

## Partes
`cd-app` › `cd-side` (marca; `// ferramentas`: Início, CSS crítico, Imagens, Vídeos, Yellow Lab Tools; `// registro`: Histórico; Configurações no pé) › `cd-top` (recolher barra, `cd-site-switch` com o **projeto**, tema, “Enviar arquivos”) › `cd-main`.

## Regras
- O projeto selecionado no topo vale para tudo: histórico, padrões de qualidade e pasta de saída. Trocar de cliente é trocar de projeto.
- A ação primária é “Enviar arquivos” nas ferramentas de arquivo e “Gerar” no CSS crítico.
- Nova ferramenta entra no grupo `// ferramentas` com o mesmo padrão de página: PageHeader → entrada (Dropzone ou URL) + Opções → resultado.
