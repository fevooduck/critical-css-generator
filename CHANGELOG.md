# Changelog

As mudanças de cada versão do **CSS crítico** (ducktools). O formato segue o
[Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/) e as versões seguem
o [Versionamento Semântico](https://semver.org/lang/pt-BR/):

- **patch** (1.1.**1**): correção que não muda o uso;
- **minor** (1.**2**.0): recurso novo, compatível com o que já existe;
- **major** (**2**.0.0): muda algo que quem usa precisa adaptar (API, configuração, formato do bloco).

Quando uma versão pede algo além de `npm run update`, ela tem a seção
**Ação ao atualizar**. Como atualizar está no [README](README.md#-atualizar).

## [1.1.0] - 2026-12-18

### Adicionado

- **União de URLs**: a opção "Unir as URLs num bloco único" (`mergeUrls` na API)
  gera um bloco só para páginas do mesmo template com variações, como receita
  com e sem galeria. Regras de uma página que vazariam para outra (casam com um
  elemento que o CSS dela não estiliza e ficariam valendo depois do
  carregamento) saem restritas à página de origem com `:where(:has(…))`; as que
  não dão para restringir são descartadas e listadas no resultado.
- Versão na barra lateral, em `GET /api/health` e em `GET /api/version`, com
  aviso quando há uma release mais nova no GitHub
  (`CRITICAL_CSS_UPDATE_CHECK=off` desliga a consulta).
- `npm run update`: baixa a versão nova e reinstala as dependências.
- Este changelog e a publicação automática de releases.

### Alterado

- Bibliotecas de ícones deixam de ser recomendadas em `ignoredStylesheets`
  (exemplo, ajuda das Configurações e README). A regra base delas
  (`.svg{display:inline-block;width…}`) dá tamanho aos ícones da primeira
  dobra; sem ela o ícone nasce com 0×0 e empurra o layout quando o CSS
  completo chega. As referências a SVG já saem do resultado de qualquer forma.

### Ação ao atualizar

- Em **Configurações → Folhas de estilo ignoradas**, tire as bibliotecas de
  ícones (ex.: `icon-library.css`, `library-svgs`) e gere de novo os blocos já
  publicados. Num site com o ícone de home no breadcrumb, isso tirou um
  deslocamento de 11 px de todo o conteúdo no desktop.

## [1.0.0] - 2026-12-15

Primeira versão numerada: o que estava na `main` até o PR #5.

- Geração em lote do CSS da primeira dobra, um bloco mobile e um desktop por
  URL (ou arquivo único), com orçamento gzip e camada `@layer critical`.
- Validação visual do bloco contra a página real.
- Detecção de WAF/anti-bot com contexto limpo, proxy e captura manual.
- Reset do estado de carrosséis (Glide, Swiper, Slick) no snapshot.
- Interface no design system ducktools.
- Aviso de crítico publicado desatualizado.
- Correções de CLS para o anúncio âncora do topo (GPT), com a reserva de
  espaço opcional, e para o banner do OneTrust.

[1.1.0]: https://github.com/fevooduck/critical-css-generator/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/fevooduck/critical-css-generator/releases/tag/v1.0.0
