import { multiply, parseTransform, normaliseColour } from '../utils/svgGeometry';
import { parsePath, transform } from './curves';

// SVG artwork → its painted parts, in drawing order:
//   [{ group, fixed, rule, contours }]
// scaled so the artboard fits w × h (the cell), keeping its place on it.
//   - a layer called Background is ignored: the generator draws that
//   - group: parts that share one take one colour in 'By group'. It's the
//     <g> a part sits in (inside the Shapes layer, if there is one); loose
//     parts are grouped by their own colour; shapes from the import dialog
//     by the slots chosen there
//   - fixed: a colour the import dialog was told to keep
//
// Uses only getAttribute / childNodes, so it runs on @xmldom/xmldom in tests.

const nameOf = (el) => (el.localName || el.tagName || '').replace(/^svg:/, '').toLowerCase();
const kids = (el) => [...(el.childNodes ?? [])].filter(c => c.nodeType === 1);
const num = (el, a, d = 0) => { const v = parseFloat(el.getAttribute(a)); return Number.isFinite(v) ? v : d; };
const SKIP = new Set(['defs', 'title', 'desc', 'metadata', 'style', 'clippath', 'mask', 'symbol', 'filter', 'lineargradient', 'radialgradient', 'pattern', 'script', 'marker']);
const ellipse = (x, y, rx, ry) => `M${x - rx} ${y}A${rx} ${ry} 0 1 1 ${x + rx} ${y}A${rx} ${ry} 0 1 1 ${x - rx} ${y}Z`;

// An element's outline as path data; null if it isn't a filled shape.
function outline(el) {
  switch (nameOf(el)) {
    case 'path': return el.getAttribute('d');
    case 'circle': return num(el, 'r') > 0 ? ellipse(num(el, 'cx'), num(el, 'cy'), num(el, 'r'), num(el, 'r')) : null;
    case 'ellipse': return num(el, 'rx') > 0 && num(el, 'ry') > 0 ? ellipse(num(el, 'cx'), num(el, 'cy'), num(el, 'rx'), num(el, 'ry')) : null;
    case 'polygon': case 'polyline': return el.getAttribute('points') ? `M${el.getAttribute('points')}Z` : null;
    case 'rect': {
      const x = num(el, 'x'), y = num(el, 'y'), w = num(el, 'width'), h = num(el, 'height');
      if (!(w > 0 && h > 0)) return null;
      const rx = Math.min(w / 2, num(el, 'rx', num(el, 'ry'))), ry = Math.min(h / 2, num(el, 'ry', rx));
      if (!rx || !ry) return `M${x} ${y}h${w}v${h}h${-w}z`;
      return `M${x + rx} ${y}h${w - 2 * rx}a${rx} ${ry} 0 0 1 ${rx} ${ry}v${h - 2 * ry}a${rx} ${ry} 0 0 1 ${-rx} ${ry}h${2 * rx - w}a${rx} ${ry} 0 0 1 ${-rx} ${-ry}v${2 * ry - h}a${rx} ${ry} 0 0 1 ${rx} ${-ry}z`;
    }
    default: return null;
  }
}

function classRules(root) {
  const rules = {};
  const walk = (el) => {
    if (nameOf(el) === 'style') {
      for (const [, names, body] of (el.textContent || '').matchAll(/([^{}]+)\{([^}]*)\}/g)) {
        for (const [, cls] of names.matchAll(/\.([\w-]+)/g)) {
          for (const [, k, v] of body.matchAll(/(?:^|[;\s])(fill|fill-rule)\s*:\s*([^;]+)/g)) (rules[cls] ??= {})[k] = v.trim();
        }
      }
    }
    kids(el).forEach(walk);
  };
  walk(root);
  return rules;
}

export function artParts(text, w, h) {
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
  const root = doc.documentElement;
  if (!root || nameOf(root) !== 'svg') return [];
  const rules = classRules(root);
  // An element's own value for a property: style, then class, then attribute.
  const own = (el, prop) => {
    const m = new RegExp(`(?:^|;)\\s*${prop}\\s*:\\s*([^;]+)`).exec(el.getAttribute('style') || '');
    if (m) return m[1].trim();
    for (const c of (el.getAttribute('class') || '').split(/\s+/)) if (rules[c]?.[prop]) return rules[c][prop];
    return el.getAttribute(prop) || null;
  };

  let vb = (root.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number);
  if (vb.length !== 4 || !vb.every(Number.isFinite) || !(vb[2] > 0 && vb[3] > 0)) vb = [0, 0, num(root, 'width', 100) || 100, num(root, 'height', 100) || 100];
  const s = Math.min(w / vb[2], h / vb[3]);
  const fit = [s, 0, 0, s, (w - vb[2] * s) / 2 - vb[0] * s, (h - vb[3] * s) / 2 - vb[1] * s];

  const found = [];
  const tagged = /\bdata-slot=/.test(text); // from the import dialog, which tags what may be recoloured
  const walk = (el, m, inherited, groups) => {
    for (const c of kids(el)) {
      const tag = nameOf(c);
      if (SKIP.has(tag)) continue;
      const id = (c.getAttribute('id') || '').toLowerCase();
      if (tag === 'g' && (id === 'background' || id === 'bg')) continue;
      const mat = multiply(m, parseTransform(c.getAttribute('transform')));
      const style = { fill: own(c, 'fill') ?? inherited.fill, rule: own(c, 'fill-rule') ?? inherited.rule };
      if (tag === 'g' || tag === 'svg' || tag === 'a') { walk(c, mat, style, [...groups, c]); continue; }
      const d = outline(c);
      if (!d || style.fill === 'none' || style.fill === 'transparent') continue;
      const contours = parsePath(d);
      if (!contours.length) continue;
      const slot = c.getAttribute('data-slot') || null;
      found.push({ slot, groups, fill: normaliseColour(style.fill) ?? '#000000', rule: style.rule === 'evenodd' ? 'evenodd' : 'nonzero', contours: transform(contours, mat) });
    }
  };
  walk(root, fit, { fill: '#000000', rule: 'nonzero' }, []);

  // Groups count from inside whatever wraps all the artwork.
  let depth = 0;
  while (found.length && found.every(p => p.groups[depth] && p.groups[depth] === found[0].groups[depth])) depth++;
  const keys = new Map();
  const keyOf = (v) => { if (!keys.has(v)) keys.set(v, keys.size); return keys.get(v); };
  return found.map(p => ({
    group: keyOf(p.slot ?? p.groups[depth] ?? p.fill),
    fixed: tagged && !p.slot ? p.fill : null,
    rule: p.rule, contours: p.contours,
  }));
}

