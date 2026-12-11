# BeforeAfter

Comparação lado a lado da imagem original e da comprimida, com um divisor. Serve para confiar na qualidade antes de baixar o lote.

## Partes
`cd-ba` (`--pos`) › duas `cd-ba__img` (a de depois com `--after`) › `cd-ba__tag--before|--after` (com o peso) › `input.cd-ba__range` (invisível, cobre a área) › `cd-ba__line` + `cd-ba__knob` › `cd-ba-meta`.

## Comportamento (cd-tools.js)
- O range controla `--pos`. Mouse, toque e teclado (setas, Home, End) funcionam porque é um `<input type="range">` de verdade.

## Regras
- Mostre sempre os dois pesos nas etiquetas e a economia embaixo.
- Abra em 50%. Dê zoom 1:1 num clique (no app) para olhar detalhe.
