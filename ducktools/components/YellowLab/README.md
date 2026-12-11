# YellowLab

A tela do **Yellow Lab Tools** dentro do ducktools, alimentada pela API pública (`yellowlab.tools/api`). Audita a qualidade do front de uma URL e devolve uma nota geral, notas por categoria e as regras com os elementos que falharam.

## Fluxo da API
1. `POST /api/runs` com `{ url, device }` (celular, tablet, desktop, desktop HD) → `runId`.
2. `GET /api/runs/<runId>` até `status.statusCode` sair de `awaiting` / `running`. Mostre a posição na fila (`status.position`).
3. `GET /api/results/<runId>` → nota geral e por categoria. `GET /api/results/<runId>/rules` → nota de cada regra e os elementos que falharam (`offenders`).

## Partes
- `cd-ylt-run`: URL + dispositivo + “Auditar” (botão primário) e a linha de status da execução.
- `cd-ylt-head`: `cd-grade--lg` (letra) + `cd-ylt-score` (0–100) + comparação com a última auditoria e o link para o relatório completo.
- `cd-ylt-cats`: uma linha por categoria com `cd-grade`, nome e nota.
- `cd-ylt-rules`: `<details>` por regra (nota, nome, o valor medido) com os elementos que falharam em `cd-ylt-off`.

## Notas
A–B usam `status-good`, C–D `status-warning`, E `status-serious`, F `status-critical`. **A letra está sempre escrita**, então a cor só reforça. As categorias ficam na ordem da API; as regras, da pior para a melhor.

## Regras
- Guarde cada execução no Histórico (mesmo `runId`) para comparar com a anterior: “melhorou 9 pontos”.
- Enquanto roda, mostre a posição na fila e mantenha o resultado anterior esmaecido (`is-loading`), sem skeleton.
- Nomes de categoria e regra traduzidos; o nome técnico da regra fica no `title` para quem quer buscar na documentação.
- Ligue com as outras ferramentas: “Imagens maiores que o necessário” leva para Imagens com os arquivos já na fila; “CSS problemático” leva para o CSS crítico.
