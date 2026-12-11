# ducktools

Design system do **ducktools**, a caixa de ferramentas da codeduck: **CSS crítico**, **Imagens** (comprimir e converter), **Vídeos** e **Yellow Lab Tools** (auditoria de qualidade do front pela API do yellowlab.tools), num lugar só, com o mesmo histórico e as mesmas predefinições por projeto. É a ferramenta padrão do dia a dia.

Não tem paleta própria: usa o **design system da codeduck** (Neon Stealth, escuro primeiro, com tema claro) e a camada de painel do **codeduck · Dashboard**. Só os componentes de ferramenta são novos. Assim, o que muda na codeduck muda aqui também.

## Marca

- Nome **ducktools**, em minúsculas. Símbolo: o pato com uma chave no lugar do `<` (ver `assets/Logos/README.md`).
- "tools" em âmbar: é a codeduck por dentro.

## Cor

As mesmas da codeduck:
- `amber` é a ação: o botão primário ("Enviar arquivos", "Gerar") e as caixas de seleção.
- `cyan` é o destaque técnico: progresso, área de upload ativa, valores de opção, foco.
- O resto é Void e Ice, com as cores de status do painel.
- A economia (`cd-save`) usa `success`, sempre com sinal e número.

## Como usar

1. `components/bundle.css` = base codeduck + camada de painel + camada ducktools.
2. `.cd-root` (escuro por padrão; `data-theme="light"` para o claro).
3. Scripts sem dependências em `components/scripts/`:
   - `cd-ui.js`: tema, menus, chips, segmentado, botão "Copiar".
   - `cd-dash.js`: tabela, abas, barra lateral, gráficos.
   - `cd-tools.js`: antes/depois, área de upload com o evento `cd:files`, saída do range.

## Padrão de página de ferramenta

Toda ferramenta segue o mesmo desenho, para quem conhece uma conhecer todas:

1. **PageHeader**: nome, projeto e a predefinição ativa.
2. **Entrada** à esquerda (`Dropzone` para arquivos, campo de URL para o CSS crítico) e **Options** à direita.
3. **Resultado** embaixo: `FileQueue` + `BeforeAfter` (arquivos), `CriticalCSS` (código) ou `YellowLab` (auditoria), em `Tabs` quando houver mais de uma vista.
4. **Alert** só para erro com saída ou limite passado; **Toast** para "copiado" e "zip pronto".

A página inicial é a `ToolGrid` com os `StatTile` de economia em cima. O **Histórico** é a `DataTable` de todas as execuções.

## Componentes

- **Casca:** `AppShell` (ferramentas no menu lateral, projeto no topo), `PageHeader`.
- **Ferramentas:**
  - `ToolGrid`: grade de ferramentas.
  - `Dropzone`: área de upload.
  - `FileQueue`: fila do lote.
  - `BeforeAfter`: comparação antes/depois.
  - `Options`: formato, qualidade, tamanho e chaves.
  - `CriticalCSS`: saída do CSS crítico.
  - `YellowLab`: auditoria pela API do Yellow Lab Tools (fila, nota A–F, categorias, regras).
- **Métricas:** `StatTile`, `BarList` (economia por projeto).
- **Dados:** `DataTable` (histórico), `StatusBadge`.
- **Navegação:** `Tabs`.
- **Feedback:** `Alert`, `Toast`, `EmptyState`, `Skeleton`.

## Regras do produto

- **Nunca piorar:** arquivo sem ganho volta no original e aparece como "Sem ganho".
- **Limites antes do erro:** tipos e tamanhos na Dropzone; o que passar entra na fila com o motivo e a saída.
- **Ferramentas conversam:** uma regra do Yellow Lab Tools (imagens grandes, CSS problemático) leva direto para a ferramenta que resolve.
- **Números de verdade:** sempre "antes → depois" e a economia em %. No CSS crítico, o peso e se ficou abaixo de 14 KB.
- **Predefinição por projeto:** qualidade, formato e largura vêm do projeto do topo; mudar no lote não muda a predefinição, a não ser que a pessoa salve.
- **Yellow Lab Tools:** entra no menu como as outras ferramentas e segue o mesmo padrão de página quando a tela dele for redesenhada.

## Acessibilidade

- A área de upload tem botão "Escolher arquivos" (teclado e leitor de tela).
- O antes/depois é um `<input type="range">` de verdade (setas, Home, End).
- Progresso com `role="progressbar"`, e status com forma + rótulo.
