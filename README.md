<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="ducktools/assets/Logos/ducktools-endosso-escuro.svg">
    <source media="(prefers-color-scheme: light)" srcset="ducktools/assets/Logos/ducktools-endosso-claro.svg">
    <img src="ducktools/assets/Logos/ducktools-endosso-claro.svg" alt="ducktools" height="72">
  </picture>
</p>

<h3 align="center">CSS crítico</h3>

<p align="center">
  CSS da primeira dobra em lote: um bloco mobile e um desktop por página,<br>
  pronto para colar no CMS e validado contra a página real antes de publicar.
</p>

<p align="center">
  <img alt="Node 24+" src="https://img.shields.io/badge/node-24%2B-0d0d12?style=flat-square&labelColor=0d0d12&color=ff6d00">
  <img alt="Playwright" src="https://img.shields.io/badge/playwright-chromium-0d0d12?style=flat-square&labelColor=0d0d12&color=00e5ff">
  <img alt="critical 9" src="https://img.shields.io/badge/critical-9.0.0%20%2B%20patch-0d0d12?style=flat-square&labelColor=0d0d12&color=f2f4f8">
</p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshot-dark.png">
  <source media="(prefers-color-scheme: light)" srcset="docs/screenshot-light.png">
  <img src="docs/screenshot-dark.png" alt="Tela do CSS crítico no ducktools: URLs, opções e o bloco gerado com abas Bloco HTML, Desktop e Mobile">
</picture>

---

## `//` o que faz

A ferramenta de **CSS crítico** da caixa de ferramentas **ducktools**. Para cada
URL, gera o CSS da primeira dobra separado em dois blocos:

```html
<style media="(max-width: 991.98px)"> … mobile … </style>
<style media="(min-width: 992px)">    … desktop … </style>
```

Os blocos ficam prontos para um bloco personalizado do Drupal (Full HTML) ou
qualquer CMS. Antes de publicar, a **validação visual** injeta o bloco na página
real e mostra se ele quebra algo.

- **Em lote**: várias URLs por vez, 3 em paralelo, nunca duas do mesmo domínio.
- **Mobile + desktop ou arquivo único**: um bloco por viewport, ou uma folha só com a união.
- **União de URLs**: um bloco só para páginas do mesmo template com variações (receita com e sem galeria). Regras que vazariam para outra página saem restritas à página de origem.
- **Orçamento do primeiro pacote**: peso gzip de cada bloco contra a janela TCP inicial: ideal até 10 KB, limite 14,6 KB.
- **Crítico publicado desatualizado**: se a página já serve um bloco gerado antes, ele é comparado com o novo e a interface avisa quando faltam seletores da primeira dobra (página mudou ou há correção nova), a causa típica de CLS mesmo com crítico.
- **Validação visual**: compara estilo computado e screenshots (primeira pintura e cascade final) em mobile e desktop.
- **Configurações**: filtros, proxies e navegador por projeto, editados na própria interface e fora do git.
- **Páginas bloqueadas**: detecta WAF/anti-bot e tenta contexto limpo, proxy e captura manual.

## `//` começar

Precisa de **Node.js 24+** (ver `.tool-versions`) em Linux, macOS ou Windows (WSL funciona).

```bash
npm install            # também aplica patches/ e baixa o navegador
npm run browsers:deps  # só Linux/WSL, uma vez: bibliotecas do sistema para o Chromium (usa sudo)
npm start              # build da interface + servidor: http://localhost:9001
```

| Comando | Para quê |
| --- | --- |
| `npm start` | **Uso do dia a dia.** Faz o build e serve interface e API numa porta só (**9001**). Para o time usar a partir de uma máquina, abra `http://<ip-da-máquina>:9001`. |
| `npm run dev` | Desenvolvimento. Interface com recarga automática em **http://localhost:9000** (Vite), que encaminha `/api` para o servidor na 9001 (nodemon). |
| `npm run tokens` | Regera `styles/tokens.css` a partir do design system (rode quando o `ducktools/` mudar). |
| `npm run update` | Baixa a versão nova (`git pull --ff-only`) e reinstala as dependências. Ver [atualizar](#-atualizar). |

Mude a porta com `PORT=8080 npm start`. O favorito de captura manual envia
para a porta 9001; se usar outra porta, use a importação do `.json`.

### Navegador e pacotes do sistema

Tudo roda no **Playwright**: capturas, validação visual e o motor `render` do
`critical` usam o mesmo Chromium headless shell, baixado por `npm run browsers`
(executado no `postinstall`; o npm 11 não roda mais os scripts de instalação
das dependências).

O Chromium não é um binário estático: no Linux ele depende de bibliotecas do
sistema (NSS, GTK/ATK, X11/xcb, ALSA, GBM, fontconfig…). Não precisa listar
nada à mão: `npm run browsers:deps` (`playwright install-deps chromium`)
instala exatamente o que a sua distribuição pede. macOS e Windows não precisam
de nada extra. Se escolher o Chromium completo ou um Chrome instalado nas
Configurações, instale com `npx playwright install chromium` ou use o do sistema.

## `//` atualizar

A versão em uso aparece no pé da barra lateral. Quando sai uma release nova
no GitHub, aparece embaixo dela um link **vX.Y.Z disponível** para as notas da
versão. A consulta é feita pelo servidor, no máximo a cada 6 horas; para
desligar (máquina sem internet), suba com `CRITICAL_CSS_UPDATE_CHECK=off`.

Para atualizar, na pasta do projeto:

1. Pare o servidor (`Ctrl+C`).
2. Rode `npm run update`: `git pull --ff-only` na branch `main` e `npm install`
   (que reaplica o patch do `critical` e baixa o navegador, se mudou).
3. Leia no [CHANGELOG](CHANGELOG.md) as versões entre a sua e a nova. Se
   alguma tiver **Ação ao atualizar**, faça o que ela pede (em geral, ajustar
   as Configurações).
4. Suba de novo com `npm start`, que refaz o build da interface.

As Configurações (`critical.config.json`), os hooks em `local/` e o histórico
em `data/` ficam fora do git e não mudam com a atualização. Se o `git pull`
recusar por causa de arquivos alterados na pasta, é porque o código foi
editado nesta máquina: guarde a mudança (`git stash`) ou proponha num PR.

## `//` versões

Cada mudança que chega à `main` muda a versão e ganha uma entrada no
[CHANGELOG](CHANGELOG.md), seguindo o [Versionamento Semântico](https://semver.org/lang/pt-BR/):
**patch** para correção, **minor** para recurso novo compatível, **major**
quando quem usa precisa adaptar algo (API, configuração, formato do bloco).

No PR da mudança:

1. `npm version minor --no-git-tag-version` (ou `patch` / `major`) atualiza
   `package.json` e `package-lock.json`.
2. No `CHANGELOG.md`, uma seção `## [X.Y.Z] - AAAA-MM-DD` com o que foi
   adicionado, alterado e corrigido, e **Ação ao atualizar** quando houver
   passo manual.

Depois do merge, o workflow [`release.yml`](.github/workflows/release.yml)
cria a tag `vX.Y.Z` e a release no GitHub com as notas do changelog. É a
release que faz o aviso aparecer para quem usa. Ele não faz nada se a tag já
existir; dá para rodá-lo à mão em **Actions → Release → Run workflow**.

## `//` interface

A interface usa o design system **ducktools** (Neon Stealth, escuro primeiro,
com tema claro), que fica em [`ducktools/`](ducktools/README.md). A
aplicação só monta os componentes do DS:

| Tela | Componentes |
| --- | --- |
| **CSS crítico** | PageHeader · URLs + Options · resultado com CriticalCSS em Tabs (Bloco HTML, Desktop, Mobile) |
| **Validação visual** | formulário · relatório por viewport com StatusBadge, tabela de diferenças e screenshots |
| **Capturas manuais** | favorito de captura · Dropzone para importar `.json` · fila de capturas |
| **Configurações** | grupos de campos que gravam `critical.config.json` |

- `styles/tokens.css` é **gerado** de `ducktools/tokens.json`. Ao atualizar o
  DS, rode `npm run tokens`.
- `ducktools/components/bundle.css` e os scripts `cd-ui.js`, `cd-dash.js` e
  `cd-tools.js` (tema, abas, barra lateral, copiar, upload) são usados como
  vieram do DS, sem edição.
- `styles/app.css` guarda só o que é desta ferramenta (prefixo `dt-`), sempre
  com os tokens.
- Os ícones vêm de `ducktools/assets/Icons` (`ui/icons.js`); os logos, de
  `ducktools/assets/Logos`.
- Os `preview.html` do DS (catálogo visual) não são versionados: a aplicação
  não os usa e eles trazem dados de exemplo.

### Para quem for mexer no código

- **Sem handlers inline** (`onclick`, `oninput`…): o servidor usa a CSP padrão
  do `helmet` (`script-src 'self'`, `script-src-attr 'none'`), que os bloqueia.
  Botões declaram `data-action="nome"` (+ `data-arg`) e campos declaram
  `data-bind`; os dois são tratados por delegação no fim de `main.js`
  (`ACTIONS` e `bindValue`). Uma ação nova é uma entrada em `ACTIONS`.
- A tela é redesenhada por `render()` (innerHTML). Todo texto vindo de fora
  (URLs, CSS, diferenças da validação) passa por `escapeHtml`.
- Use as classes `cd-` do DS antes de criar CSS; o que faltar vai em
  `styles/app.css` com prefixo `dt-` e tokens.

## `//` configurações

A tela **Configurações** edita o `critical.config.json` na raiz (fora do git;
para começar à mão, copie `critical.config.example.json`). As mudanças valem a
partir da próxima captura, sem reiniciar o servidor; mudanças de navegador
reabrem o navegador. Use `CRITICAL_CSS_CONFIG=/caminho/arquivo.json` para
alternar entre setups.

| Chave | Para quê |
| --- | --- |
| `ignoredStylesheets` | Trechos de URL de folhas que nunca entram no CSS crítico (print, widgets de terceiros). Não ignore bibliotecas de ícones: a regra base delas (`.svg{display:inline-block;width…}`) dá tamanho aos ícones da dobra, e sem ela o ícone nasce com 0×0 e empurra o layout quando o CSS completo chega. As referências a SVG e os data URIs grandes já saem do resultado. |
| `ignoredSelectorPatterns` | RegExps sem diferenciar maiúsculas; seletores que casarem saem do resultado |
| `defaultExcludedSelectors` | Seletores pré-preenchidos nas Opções: saem do snapshot e do resultado |
| `acceptLanguage` | Cabeçalho `Accept-Language` das visitas |
| `urlPlaceholder` | URL de exemplo exibida na interface |
| `proxies` | `{ "hostname": "http://usuario:senha@host:porta" }`, usados quando o acesso direto é bloqueado |
| `browser.channel` | Vazio = headless shell do Playwright; `chromium`, `chrome` ou `msedge` |
| `browser.launchArgs` | Flags extras do Chromium |
| `hooksFile` | Módulo opcional de hooks do navegador (abaixo) |

As senhas de proxy aparecem mascaradas na interface; deixar `********` mantém a
senha salva. Um `proxies.json` antigo na raiz ainda é lido quando a
configuração não tem `proxies`.

### Hooks do navegador

O `hooksFile` (padrão `local/browser-hooks.js`; a pasta `local/` fica fora do
git) pode exportar qualquer um destes:

```js
export const launchArgs = ['--lang=pt-BR'];                  // flags extras do Chromium
export function contextOptions(browserVersion) {              // mesclado no newContext()
  return { locale: 'pt-BR' };
}
export async function setupPage(page, { context }) {}         // antes do page.goto()
export async function afterNavigation(page, { context }) {}   // logo depois do page.goto()
```

Se `contextOptions` devolver um `userAgent`, o mesmo UA vai para o `critical`,
para que páginas que estilizam por UA rendam igual nas duas etapas.

## `//` páginas bloqueadas (WAF / anti-bot)

Toda visita é checada contra sinais conhecidos de WAF/desafio (Akamai,
Cloudflare, Incapsula e afins) antes de gerar qualquer CSS: uma página
bloqueada nunca vira CSS lixo em silêncio. Por URL, a ferramenta tenta, nesta
ordem:

1. **Direto**: o contexto compartilhado do navegador (cookies em `data/browser-state.json`)
2. **Contexto limpo**: sem cookies persistidos
3. **Proxy**: o proxy do domínio nas Configurações, se houver
4. **Captura manual**: o HTML capturado no seu navegador pelo favorito da tela **Capturas manuais**

Quando existir um ambiente sem WAF (homologação, domínio de preview da
hospedagem), prefira gerar a partir dele: as URLs de assets do próprio site
saem relativas, então o bloco funciona em produção. O resultado de cada visita
fica registrado por domínio (`data/domain-strategy.json`).

## `//` API

```
POST   /api/critical/batch              { urls, configs, combineDimensions, mergeUrls, excludedSelectors, ... }
GET    /api/critical/batch/:jobId
POST   /api/critical/batch/:jobId/retry
POST   /api/critical                    uma URL
POST   /api/capture  { url, html }  ·  GET /api/capture  ·  DELETE /api/capture { url }
GET    /api/domain-info?url=...
POST   /api/validate { url, blockHtml, position? }  ·  GET /api/validate/:jobId
GET    /api/settings  ·  PUT /api/settings { values }
GET    /api/health                      status e versão
GET    /api/version                     { current, latest, newer, url }: versão em uso e a última release
```

Exemplo de lote:

```javascript
await fetch('/api/critical/batch', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    urls: ['https://example.com', 'https://example.org'],
    configs: [
      { width: 393, height: 852, device: 'mobile', name: 'Mobile' },
      { width: 1920, height: 1080, device: 'desktop', name: 'Desktop' },
    ],
    combineDimensions: false,
  }),
});
```

Com `mergeUrls: true` (e duas URLs ou mais), a resposta traz também
`merged`: um bloco por viewport para todas as URLs, com o relatório da união
(`configs[].merge`: regras restritas e descartadas). Reprocessar falhas não
refaz a união.

O histórico de lotes sobrevive a um restart (`data/jobs.json`); lotes
terminados há mais de uma hora são limpos.

## `//` como a geração funciona

1. **Snapshot** (`lib/browser-manager.js`): o Playwright visita a página e
   junta todas as folhas via CDP num snapshot HTML autocontido. Folhas
   `@import`adas entram na posição do import, `url()`s relativas são
   reescritas e estilos de Shadow DOM ficam de fora (achatados no documento,
   vazariam para todo elemento que casar).
2. **Limpeza do snapshot** (`lib/html-cleaner.js`): o estado que os carrosséis
   gravam no DOM ao montar (Glide, Swiper, Slick: larguras inline e slides
   clonados) é desfeito, porque a captura é feita no desktop e o mesmo HTML
   serve ao cálculo do mobile. Depois saem os seletores excluídos.
3. **Extração** (`lib/critical-generator.js`): o snapshot é renderizado pelo
   motor `render` do [critical](https://github.com/addyosmani/critical) 9 em
   cada viewport. Antes, scripts, handlers inline e meta refresh são removidos
   (o DOM já está renderizado), iframes ficam em branco e um `<base href>`
   mantém o tamanho das imagens relativas. O critical 9 não tem opção
   `ignore`, então `@font-face`, `@keyframes`, animações/transições,
   referências SVG, data URIs grandes e os seletores excluídos saem do
   resultado depois.
4. **Correções de página** (`lib/page-fixes.js`): correções de CLS para scripts
   de terceiros conhecidos (âncora de topo do Google Publisher Tag, banner do
   OneTrust), aplicadas só quando a página os carrega. A reserva de espaço do
   anúncio âncora do topo pode ser desligada por geração no toggle "Reservar
   espaço do anúncio do topo" (`reserveTopAnchorAd: false` na API).
5. **Otimização** (`lib/css-optimizer.js`): poda com PostCSS + cssnano e a
   auditoria do orçamento gzip.
6. **Camada de cascade**: o resultado vai dentro de `@layer critical { … }`.
   Regras em camada sempre perdem para o CSS sem camada da página, então o
   bloco pode ficar em qualquer lugar do documento sem reafirmar regras que a
   página sobrescreve depois. Atenção:
   - Suportado desde 2022 (Chrome/Edge 99, Firefox 97, Safari 15.4);
     navegadores mais antigos ignoram o bloco (sem CSS crítico, página final
     correta).
   - Dentro de uma camada o `!important` se inverte: um `!important` em camada
     vence o `!important` sem camada da página. As flags ficam mesmo assim,
     porque tirá-las quebra a primeira pintura (utilitários como
     `.hidden{display:none!important}`).

   Passe `cascadeLayer: null` para `optimizeCriticalCSS` para receber o CSS puro.

### União de URLs

Páginas do mesmo template nem sempre carregam o mesmo CSS: o Drupal anexa
bibliotecas por componente, então uma receita com galeria e outra sem recebem
folhas um pouco diferentes. O crítico de uma só não serve para a outra, e uma
união simples também não, porque o bloco fica em `@layer critical`: uma
declaração em camada continua valendo depois do carregamento para toda
propriedade que o CSS da própria página não define naquele elemento. Uma
regra vinda da página B que case com um elemento da página A muda o layout
final de A, não só a primeira pintura.

A união (`lib/url-merge.js`), por viewport:

1. Junta as regras dos blocos na ordem em que aparecem, cada regra nova logo
   depois da que a antecede na página de origem.
2. Para cada regra que não veio de todas as páginas, vê se ela vaza para as
   outras: casa com algum elemento do snapshot da página (sem `<template>`) e
   define uma propriedade que o CSS completo dela não define para o mesmo
   seletor.
3. Para uma regra que vaza, procura uma classe que separe as páginas perto do
   elemento (a partir do primeiro composto do seletor) e restringe o seletor
   com `:where(:not(:has(.x)))` ou `:where(:has(.x))`. O `:where` não muda a
   especificidade e, num navegador sem `:has`, só desliga a regra. A restrição
   só fica se, conferida nos snapshots, deixar de casar na página que vazava e
   casar com os mesmos elementos na de origem.
4. Uma regra sem classe que separe as páginas sai do bloco e aparece no
   resultado como descartada: valide a página de origem antes de publicar.

Gere a união com uma página de cada variação do template (com e sem galeria,
com e sem vídeo…) e valide o bloco em cada uma delas.

### Patch local do critical

O `critical` está fixo em `9.0.0` e recebe um patch via
[patch-package](https://github.com/ds300/patch-package)
(`patches/critical+9.0.0.patch`, aplicado no `postinstall`). O motor `render`
só mantinha regras de elementos cuja caixa cruza a viewport, e isso perdia as
regras que **escondem ou tiram elementos da dobra** (menus e slideshows com
`display:none`, skip links fora da tela), que então apareciam na primeira
pintura. O patch julga um elemento escondido pelo ancestral renderizado mais
próximo e usa o critério do penthouse ("começa antes de a dobra acabar"). Ao
atualizar o critical, confira se o upstream corrigiu; se não, recrie o patch
com `npx patch-package critical`.

---

<p align="center">
  <img src="ducktools/assets/Logos/ducktools-simbolo.svg" alt="" width="28"><br>
  <sub><b>ducktools</b> · a caixa de ferramentas da codeduck</sub>
</p>
