# Skeleton

Blocos com brilho suave que ocupam o lugar do conteúdo **só no primeiro carregamento** da página.

## Regras
- Mesmo tamanho e posição do conteúdo final, para nada pular quando os dados chegam.
- Ao trocar filtro ou período, **não** volte ao skeleton: mantenha o gráfico/tabela anterior com opacidade reduzida (`is-loading`) até os novos dados chegarem.
- Com movimento reduzido, o brilho para.
