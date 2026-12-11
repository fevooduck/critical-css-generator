# FileQueue

A fila do lote: um item por arquivo com tipo, nome, tamanho antes → depois, economia e status. Barra de progresso só enquanto processa.

## Partes
`cd-queue` › `cd-queue__item` › `cd-queue__type` (extensão) › `cd-queue__name` (mono) + `cd-queue__sizes` › `cd-save` (economia; `--none` sem ganho) › `cd-status` › `cd-queue__bar` (`role="progressbar"`).

## Regras
- Status com forma + rótulo: Pronto (bom), Comprimindo (atenção), Sem ganho (neutro), erro com o motivo (“Acima de 25 MB”).
- Arquivo sem ganho é entregue no original, nunca maior.
- Economia em % e o total no subtítulo; “Baixar .zip” só quando houver ao menos um pronto.
