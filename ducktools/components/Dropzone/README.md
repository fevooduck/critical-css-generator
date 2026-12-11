# Dropzone

Área para soltar arquivos, com botão “Escolher arquivos” para quem não arrasta (e para o teclado).

## Partes
`cd-drop` › `cd-drop__icon` › `cd-drop__title` › `cd-drop__hint` (tipos e limites) › botão `data-cd-pick` › `<input type="file">` escondido.

## Comportamento (cd-tools.js)
- Ao arrastar por cima: `is-over` (borda ciano).
- Ao soltar ou escolher, dispara `cd:files` com `{ files }` no `.cd-drop`. O app adiciona à FileQueue.

## Regras
- Diga os tipos e limites **antes**: o arquivo grande demais vira um item com erro na fila, nunca some calado.
- A tela inteira pode receber o arquivo; a Dropzone é só o alvo visível.
