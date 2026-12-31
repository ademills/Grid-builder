import { BOLD_SHAPES } from './shapes/boldShapes';

/**
 * Grid Pattern's built-in shapes.
 *
 * 'Bold geometric' (enabled at startup) is drawn in code: shapes/boldShapes.js.
 *
 * Every other set is SVG artwork, loaded at build time from
 *   src/assets/svgs/<Folder>/[<Folder>/…]<GRIDSIZE>/<name>.svg
 * and off until it's switched on in the Assets panel. Add a set by creating a
 * folder; nested folders show as sub-folders. The last folder must be a grid
 * size (1x1, 2x1 …). The artboard is the cell at 100%, and only the shape is
 * needed: the background comes from the generator (a Background layer is
 * ignored). See svgs/Grid Shapes/STYLE.md. Leading numbers in folder and file
 * names ("03 Target.svg") set the order and aren't shown.
 */

const svgModules = import.meta.glob(
  './assets/svgs/**/*.svg',
  { eager: true, query: '?raw', import: 'default' }
);

export const DEFAULT_SET = 'Bold geometric';

// Sets whose artwork needs its colours apart to read.
const BY_SHAPE = /^Grid Shapes \/ (09|10) /;

export const withoutNumber = (name) => name.replace(/^\d+\s+(?=\D)/, '');

const bySizeThenShape = (a, b) => {
  const [ac, ar] = a.split('x').map(Number), [bc, br] = b.split('x').map(Number);
  return (ac * ar - bc * br) || (ac - bc);
};

export const ALL_BUILTIN_ASSETS = [
  ...BOLD_SHAPES.map(shape => ({
    id: `builtin::${DEFAULT_SET}::1x1::${shape.id}`,
    name: shape.name, cols: 1, rows: 1, size: '1x1', theme: DEFAULT_SET, builtin: true, shape,
  })),
  ...Object.entries(svgModules).flatMap(([path, svgContent]) => {
    const parts = path.replace('./assets/svgs/', '').split('/');
    const file = parts.pop().replace(/\.svg$/i, ''), size = parts.pop();
    const m = /^(\d+)x(\d+)$/i.exec(size ?? '');
    if (!m || !parts.length) return [];
    const theme = parts.join(' / '); // part of the id, so it keeps its numbers
    return [{
      id: `builtin::${theme}::${size}::${file}`, file,
      name: withoutNumber(file), cols: +m[1], rows: +m[2], size, theme, builtin: true, svgContent,
      ...(BY_SHAPE.test(theme) ? { colours: 'part' } : {}),
    }];
  }).sort((a, b) => a.theme.localeCompare(b.theme) || a.file.localeCompare(b.file, undefined, { numeric: true })),
];

// The same shapes as a tree. Each node: { sizes: { [size]: Asset[] }, children: { [folder]: node } }
export const ASSET_FOLDER_TREE = { sizes: {}, children: {} };
for (const asset of ALL_BUILTIN_ASSETS) {
  let node = ASSET_FOLDER_TREE;
  for (const part of asset.theme.split(' / ')) node = node.children[part] ??= { sizes: {}, children: {} };
  (node.sizes[asset.size] ??= []).push(asset);
}
(function sortSizes(node) {
  node.sizes = Object.fromEntries(Object.entries(node.sizes).sort(([a], [b]) => bySizeThenShape(a, b)));
  Object.values(node.children).forEach(sortSizes);
})(ASSET_FOLDER_TREE);

export const DEFAULT_ENABLED_IDS = new Set(ALL_BUILTIN_ASSETS.filter(a => a.shape).map(a => a.id));
