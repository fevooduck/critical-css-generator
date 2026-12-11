// Ícones do design system (ducktools/assets/Icons), inline e com a cor do
// texto: o traço fixo (#0D0D12) vira currentColor e o tamanho fica a cargo do
// CSS dos componentes.
const files = import.meta.glob('../ducktools/assets/Icons/*.svg', {
  query: '?raw',
  import: 'default',
  eager: true,
});

const ICONS = Object.fromEntries(
  Object.entries(files).map(([file, svg]) => [
    file.split('/').pop().replace(/\.svg$/, ''),
    svg
      .replace(/stroke="#0D0D12"/gi, 'stroke="currentColor"')
      .replace(/\s(width|height)="24"/g, '')
      .replace('<svg ', '<svg aria-hidden="true" focusable="false" '),
  ]),
);

export function icon(name, className = '') {
  const svg = ICONS[name];
  if (!svg) return '';
  return className ? svg.replace('<svg ', `<svg class="${className}" `) : svg;
}
