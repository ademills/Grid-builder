import ClipperLib from 'clipper-lib';
import { elementPolylines, parseTransform, multiply, apply, paintOf, normaliseColour, IDENTITY } from '../utils/svgGeometry';

// Exact outlines of the artwork, for the treatments drawn on the graphics card
// (treatments/gl). The pixel treatments read partMap.js instead.
//
//   const found = readOutlines(svgEl, background);   // needs the SVG: main thread
//   const parts = joinOutlines(found, hideMatches);  // slow part: in the worker
//
// A part is one area of touching shapes in one colour, as in partMap.js:
//   { colour, rings: [Float64Array x, y, x, y…], deep, look }
// The outer ring comes first, then its holes. Units are lengths (1400 to the
// page's long side), from the page's centre, y up. deep: how far its deepest
// point is from an edge. look: settings of its own (see `looks` below).

const C = ClipperLib, { ClipType, PolyFillType, PolyType, JoinType, EndType } = C;
const K = 100;      // Clipper's whole-number steps per unit (a grid cell is 500 units)
const TOL = 0.012;  // furthest a flattened curve strays, in lengths
const CLOSE = 1.2;  // gaps up to twice this between pieces that should touch are closed
export const LONG = 1400;
const MAX_DEEP = 80;

const nameOf = (el) => (el.localName || el.tagName || '').replace(/^svg:/, '').toLowerCase();
const kids = (el) => [...(el.childNodes ?? [])].filter((c) => c.nodeType === 1);
const SKIP = new Set(['defs', 'title', 'desc', 'metadata', 'style', 'clippath', 'mask', 'symbol', 'filter', 'lineargradient', 'radialgradient', 'pattern', 'image', 'foreignobject', 'text']);
const isBack = (el) => ['background', 'bg'].includes((el.getAttribute('id') || el.getAttribute('data-name') || '').toLowerCase());

// Every painted outline in drawing order, in whole-number viewBox coordinates.
export function readOutlines(svg, background) {
  const vb = svg.getAttribute('viewBox').trim().split(/[\s,]+/).map(Number), bg = normaliseColour(background) ?? '#ffffff';
  const tol = TOL * Math.max(vb[2], vb[3]) / LONG;
  const byId = new Map(), index = (el) => { for (const c of kids(el)) { const id = c.getAttribute('id'); if (id) byId.set(id, c); index(c); } };
  index(svg);
  const ref = (el, name) => { const m = /url\(["']?#([^)"']+)/.exec(paintOwn(el, name) ?? ''); return m ? byId.get(m[1]) : null; };
  const paintOwn = (el, name) => new RegExp(`(?:^|;)\\s*${name}\\s*:\\s*([^;]+)`).exec(el.getAttribute('style') || '')?.[1] ?? el.getAttribute(name);
  const ringsOf = (el, m) => (elementPolylines(el, tol / (Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])) || 1)) ?? []).map(({ pts, closed }) => {
    const out = new Int32Array(pts.length * 2);
    pts.forEach((p, i) => { const q = apply(m, p); out[i * 2] = Math.round((q[0] - vb[0]) * K); out[i * 2 + 1] = Math.round((q[1] - vb[1]) * K); });
    return { pts: out, closed };
  });
  const rule = (el, name) => (paintOf(el, name) === 'evenodd' ? 'evenodd' : 'nonzero');

  // Shapes inside a clip path or mask: [{ add, rule, rings }], added or taken away in turn.
  const areaOf = (root, m, isMask) => {
    const out = [];
    const walk = (el, mat) => {
      for (const c of kids(el)) {
        const cm = multiply(mat, parseTransform(c.getAttribute('transform')));
        if (nameOf(c) === 'g') { walk(c, cm); continue; }
        if (SKIP.has(nameOf(c))) continue;
        const fill = paintOf(c, 'fill');
        if (isMask && fill === 'none') continue;
        out.push({ add: !isMask || normaliseColour(fill) !== '#000000', rule: rule(c, isMask ? 'fill-rule' : 'clip-rule'), rings: ringsOf(c, cm).map((r) => r.pts) });
      }
    };
    walk(root, multiply(m, parseTransform(root.getAttribute('transform'))));
    return out;
  };

  const items = [], looks = [];
  // merged: inside one of the app's own joined colours, which never overlap.
  const walk = (el, m, clips, look, back, merged) => {
    for (const c of kids(el)) {
      const tag = nameOf(c);
      // The artboard's own rect isn't a shape.
      if (SKIP.has(tag) || (el === svg && tag === 'rect')) continue;
      const cm = multiply(m, parseTransform(c.getAttribute('transform')));
      let mine = clips;
      for (const [name, isMask] of [['clip-path', false], ['mask', true]]) { const r = ref(c, name); if (r) mine = [...mine, areaOf(r, cm, isMask)]; }
      let own = look;
      const set = c.getAttribute('data-look');
      if (set) own = looks.push(JSON.parse(set)) - 1;
      const under = back || isBack(c);
      if (tag === 'g' || tag === 'svg' || tag === 'a') { walk(c, cm, mine, own, under, merged || c.hasAttribute('data-merged')); continue; }
      const rings = ringsOf(c, cm);
      if (!rings.length) continue;
      // Where a joined shape's blocks are, for their own settings: not painted.
      const mark = c.getAttribute('data-mark');
      if (mark) { items.push({ colour: mark, mark: true, look: own, back: c.hasAttribute('data-back'), rule: 'nonzero', rings: rings.map((r) => r.pts), clips: mine }); continue; }
      const fill = normaliseColour(paintOf(c, 'fill')), stroke = normaliseColour(paintOf(c, 'stroke'));
      const width = (parseFloat(paintOf(c, 'stroke-width')) || (paintOf(c, 'stroke-width') === 'none' ? 1 : 0)) * Math.sqrt(Math.abs(cm[0] * cm[3] - cm[1] * cm[2]));
      const painted = [];
      if (fill) painted.push({ colour: fill, look: own, back: under, merged: merged && !mine.length, rule: rule(c, 'fill-rule'), rings: rings.map((r) => r.pts), clips: mine });
      if (stroke && width > 0) painted.push({ colour: stroke, look: null, rule: 'nonzero', rings: rings.map((r) => r.pts), closed: rings.map((r) => r.closed), width, join: paintOf(c, 'stroke-linejoin'), cap: paintOf(c, 'stroke-linecap'), miter: parseFloat(paintOf(c, 'stroke-miterlimit')) || 4, clips: mine });
      if (/^stroke/.test(paintOwn(c, 'paint-order') ?? '')) painted.reverse();
      items.push(...painted);
    }
  };
  walk(svg, IDENTITY, [], null, false, false);
  return { w: vb[2], h: vb[3], bg, items, looks };
}

// ── Joining ──────────────────────────────────────────────────────────────────

const NZ = PolyFillType.pftNonZero;
const toPath = (a) => { const out = new Array(a.length / 2); for (let i = 0; i < out.length; i++) out[i] = { X: a[i * 2], Y: a[i * 2 + 1] }; return out; };
const run = (op, a, b, rule = NZ) => {
  const c = new C.Clipper(), out = [];
  c.AddPaths(a, PolyType.ptSubject, true);
  if (b?.length) c.AddPaths(b, PolyType.ptClip, true);
  c.Execute(op, out, rule, NZ);
  return out;
};
const union = (a, rule) => run(ClipType.ctUnion, a, null, rule === 'evenodd' ? PolyFillType.pftEvenOdd : NZ);
const minus = (a, b) => (a.length && b.length ? run(ClipType.ctDifference, a, b) : a);
const within = (a, b) => (a.length && b.length ? run(ClipType.ctIntersection, a, b) : []);
const offset = (paths, d, join = JoinType.jtMiter, end = EndType.etClosedPolygon, limit = 4) => {
  const o = new C.ClipperOffset(limit, 0.04 * K), out = [];
  o.AddPaths(paths, join, end);
  o.Execute(out, d * K);
  return out;
};
const boxOf = (paths) => {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of paths) for (const { X, Y } of p) { if (X < x0) x0 = X; if (X > x1) x1 = X; if (Y < y0) y0 = Y; if (Y > y1) y1 = Y; }
  return [x0, y0, x1, y1];
};
const pieces = (paths) => {
  const c = new C.Clipper(), tree = new C.PolyTree();
  c.AddPaths(paths, PolyType.ptSubject, true);
  c.Execute(ClipType.ctUnion, tree, NZ, NZ);
  return C.JS.PolyTreeToExPolygons(tree).map((e) => [e.outer, ...e.holes]);
};
const areaOf = (rings) => rings.reduce((s, r, i) => s + Math.abs(C.Clipper.Area(r)) * (i ? -1 : 1), 0);
const inside = (rings, X, Y) => {
  let on = false;
  for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const a = r[i], b = r[j];
    if ((a.Y > Y) !== (b.Y > Y) && X < ((b.X - a.X) * (Y - a.Y)) / (b.Y - a.Y) + a.X) on = !on;
  }
  return on;
};
// A point well inside a piece: the middle of its widest stretch half-way down.
const spotIn = (rings) => {
  const [, y0, , y1] = boxOf([rings[0]]), Y = Math.floor((y0 + y1) / 2) + 0.5, xs = [];
  for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const a = r[i], b = r[j];
    if ((a.Y > Y) !== (b.Y > Y)) xs.push(((b.X - a.X) * (Y - a.Y)) / (b.Y - a.Y) + a.X);
  }
  xs.sort((a, b) => a - b);
  let best = null;
  for (let i = 0; i + 1 < xs.length; i += 2) if (!best || xs[i + 1] - xs[i] > best[1]) best = [(xs[i] + xs[i + 1]) / 2, xs[i + 1] - xs[i]];
  return best && [best[0], Y];
};

// How far the deepest point of a shape is from its edge, up to `most`, by
// halving squares and keeping those that could still hold it. Edges are looked
// up in a grid, as joined shapes can have tens of thousands.
export function deepest(rings, most = MAX_DEEP) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, count = 0;
  for (let i = 0; i < rings[0].length; i += 2) { x0 = Math.min(x0, rings[0][i]); x1 = Math.max(x1, rings[0][i]); y0 = Math.min(y0, rings[0][i + 1]); y1 = Math.max(y1, rings[0][i + 1]); }
  for (const r of rings) count += r.length / 2;
  const g = Math.max(2, Math.sqrt(((x1 - x0) * (y1 - y0)) / count)), W = Math.ceil((x1 - x0) / g) + 1, H = Math.ceil((y1 - y0) / g) + 1;
  const cells = new Map(), rows = Array.from({ length: H }, () => []), col = (x) => Math.floor((x - x0) / g), row = (y) => Math.floor((y - y0) / g);
  for (const r of rings) for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
    const e = [r[i], r[i + 1], r[j] - r[i], r[j + 1] - r[i + 1]], lo = row(Math.min(r[i + 1], r[j + 1])), hi = row(Math.max(r[i + 1], r[j + 1]));
    for (let y = Math.max(0, lo); y <= Math.min(H - 1, hi); y++) {
      if (e[3]) rows[y].push(e);
      // the columns the edge crosses in this row
      const t = (v) => (e[3] ? Math.min(1, Math.max(0, (v - e[1]) / e[3])) : null), a = t(y0 + y * g), b = t(y0 + (y + 1) * g);
      const xa = a === null ? e[0] : e[0] + e[2] * a, xb = b === null ? e[0] + e[2] : e[0] + e[2] * b;
      for (let x = Math.max(0, col(Math.min(xa, xb))); x <= Math.min(W - 1, col(Math.max(xa, xb))); x++) { const k = y * W + x, c = cells.get(k); if (c) c.push(e); else cells.set(k, [e]); }
    }
  }
  const depth = (x, y) => {
    const X = col(x), Y = row(y);
    let on = false, d = Infinity;
    for (const [ax, ay, dx, dy] of rows[Math.min(H - 1, Math.max(0, Y))]) if ((ay > y) !== (ay + dy > y) && x < (dx * (y - ay)) / dy + ax) on = !on;
    const look = (i, j) => {
      const c = i >= 0 && j >= 0 && i < W && j < H && cells.get(j * W + i);
      if (c) for (const [ax, ay, dx, dy] of c) { const t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1))), u = ax + dx * t - x, v = ay + dy * t - y; d = Math.min(d, u * u + v * v); }
    };
    // squares of cells outwards, until nothing nearer can be left
    for (let n = 0; n <= W + H && (n - 1) * g < Math.min(Math.sqrt(d), most * 1.5); n++) {
      if (!n) look(X, Y);
      else for (let i = -n; i <= n; i++) { look(X + i, Y - n); look(X + i, Y + n); if (i > -n && i < n) { look(X - n, Y + i); look(X + n, Y + i); } }
    }
    return Math.min(Math.sqrt(d), most * 1.5) * (on ? 1 : -1);
  };
  const size = Math.min(x1 - x0, y1 - y0);
  let best = 0, half = size / 2, squares = [];
  for (let x = x0 + half; x < x1 + half; x += size) for (let y = y0 + half; y < y1 + half; y += size) squares.push([x, y]);
  while (squares.length && best < most) {
    const keep = [];
    for (const [x, y] of squares) { const d = depth(x, y); best = Math.max(best, d); keep.push([x, y, d + half * Math.SQRT2]); }
    const need = Math.max(best * 1.05, 0.5), far = half * Math.SQRT2 > most; // distances are cut off at `most`, so big squares are always halved
    half /= 2;
    if (half < 0.1) break;
    squares = keep.filter((c) => far || c[2] > need).flatMap(([x, y]) => [[x - half, y - half], [x + half, y - half], [x - half, y + half], [x + half, y + half]]);
  }
  return Math.min(best, most);
}

export function joinOutlines({ w, h, bg, items, looks }, hide) {
  const clips = new Map(), clipArea = (list) => {
    if (!clips.has(list)) clips.set(list, list.reduce((a, s) => { const b = union(s.rings.map(toPath), s.rule); return s.add ? union([...a, ...b]) : minus(a, b); }, []));
    return clips.get(list);
  };
  const shapes = items.map((it) => {
    let paths = it.rings.map(toPath);
    if (it.width) {
      const join = it.join === 'round' ? JoinType.jtRound : it.join === 'bevel' ? JoinType.jtSquare : JoinType.jtMiter;
      const end = it.cap === 'round' ? EndType.etOpenRound : it.cap === 'square' ? EndType.etOpenSquare : EndType.etOpenButt;
      paths = union([true, false].flatMap((closed) => { const p = paths.filter((_, i) => it.closed[i] === closed); return p.length ? offset(p, it.width / 2, join, closed ? EndType.etClosedLine : end, it.miter) : []; }));
    } else paths = union(paths, it.rule);
    for (const c of it.clips) paths = within(paths, clipArea(c));
    return { ...it, paths, box: boxOf(paths) };
  }).filter((s) => s.paths.length);

  // What's left showing of each, once the shapes painted over it are cut away.
  const painted = shapes.filter((s) => !s.mark), colours = new Map();
  painted.forEach((s, i) => {
    const over = [];
    for (let j = i + 1; j < painted.length; j++) { const a = s.box, b = painted[j].box; if (!(s.merged && painted[j].merged) && b[0] < a[2] && b[2] > a[0] && b[1] < a[3] && b[3] > a[1]) over.push(...painted[j].paths); }
    s.paths = minus(s.paths, over);
    if (!colours.has(s.colour)) colours.set(s.colour, { paths: [], joined: true });
    const c = colours.get(s.colour);
    c.paths.push(...s.paths);
    c.joined &&= !!s.merged;
  });

  // Specks and slivers joining leaves behind aren't shapes; small solid ones are.
  const unit = (Math.max(w, h) / LONG) * K, parts = [];
  const counts = (rings) => { const a = areaOf(rings); return a >= 2 * unit * unit && (2 * a) / rings.reduce((t, ring) => t + ring.reduce((l, q, i) => { const n = ring[(i + 1) % ring.length]; return l + Math.hypot(n.X - q.X, n.Y - q.Y); }, 0), 0) >= 0.3 * unit; };
  for (const [colour, { paths, joined }] of colours) {
    if (!paths.length || (hide && colour === bg)) continue;
    const shut = joined ? paths : offset(offset(paths, CLOSE), -CLOSE);
    for (const rings of pieces(C.Clipper.CleanPolygons(shut, 0.05 * K))) {
      if (counts(rings)) parts.push({ colour, rings, area: areaOf(rings), box: boxOf([rings[0]]) });
    }
  }

  // Settings of a block's own go to the parts its shapes are in. The cell
  // behind them often runs on into other cells, so that only takes them if
  // it's mostly these blocks', or there's nothing else of the block to see.
  const mine = new Map(); // part → [look]
  const give = (part, look) => { if (part) mine.set(part, [...(mine.get(part) ?? []), look]); };
  const partAt = (colour, [X, Y]) => parts.find((p) => p.colour === colour && X > p.box[0] && X < p.box[2] && Y > p.box[1] && Y < p.box[3] && inside(p.rings, X, Y));
  const cells = new Map(); // part → [area, looks]
  looks.forEach((look, n) => {
    const found = shapes.filter((s) => s.look === n && !(hide && s.colour === bg));
    const spots = (s) => pieces(s.paths).filter(counts).map((r) => [partAt(s.colour, spotIn(r)), areaOf(r)]);
    const front = found.filter((s) => !s.back).flatMap(spots), behind = found.filter((s) => s.back).flatMap(spots);
    for (const [part] of front.length ? front : behind) give(part, look);
    if (front.length) for (const [part, area] of behind) if (part) { const c = cells.get(part) ?? [0, []]; cells.set(part, [c[0] + area, [...c[1], look]]); }
  });
  for (const [part, [area, list]] of cells) if (area > part.area / 2) for (const look of list) give(part, look);

  const k = LONG / Math.max(w, h) / K, X0 = (w * K) / 2, Y0 = (h * K) / 2;
  return parts.map((p) => {
    const rings = p.rings.map((r) => { const out = new Float64Array(r.length * 2); r.forEach((q, i) => { out[i * 2] = (q.X - X0) * k; out[i * 2 + 1] = (Y0 - q.Y) * k; }); return tidy(out); });
    // Blocks joined into one part share its settings: the last one set wins.
    const own = mine.get(p)?.sort((a, b) => (a.at ?? 0) - (b.at ?? 0));
    return { colour: p.colour, rings, deep: deepest(rings), look: own ? Object.assign({}, ...own) : null };
  });
}

// Joining can leave a tiny step in an edge, too small to see until a frame or
// wire follows it. The ends of any edge that short become one point: where
// the edges either side meet, or else halfway.
const SPECK = 0.1;
export function tidy(ring) {
  const pts = [];
  for (let i = 0; i < ring.length; i += 2) pts.push([ring[i], ring[i + 1]]);
  for (let i = 0, clear = 0; clear < pts.length && pts.length > 3;) {
    const n = pts.length, b = pts[i % n], c = pts[(i + 1) % n];
    if (Math.hypot(c[0] - b[0], c[1] - b[1]) >= SPECK) { i = (i + 1) % n; clear++; continue; }
    const a = pts[(i + n - 1) % n], d = pts[(i + 2) % n], mid = [(b[0] + c[0]) / 2, (b[1] + c[1]) / 2];
    const ux = b[0] - a[0], uy = b[1] - a[1], vx = d[0] - c[0], vy = d[1] - c[1], cross = ux * vy - uy * vx;
    const t = ((c[0] - a[0]) * vy - (c[1] - a[1]) * vx) / cross, meet = [a[0] + ux * t, a[1] + uy * t];
    pts[i % n] = Math.hypot(meet[0] - mid[0], meet[1] - mid[1]) < SPECK ? meet : mid; // never true if they're parallel
    pts.splice((i + 1) % n, 1);
    i = (i + pts.length - 1) % pts.length; clear = 0;
  }
  return Float64Array.from(pts.flat());
}

// ── Reshaping a part's rings (lengths) ───────────────────────────────────────

const FINE = 1000;
const fine = (rings) => rings.map((ring) => { const p = []; for (let i = 0; i < ring.length; i += 2) p.push({ X: Math.round(ring[i] * FINE), Y: Math.round(ring[i + 1] * FINE) }); return p; });
const coarse = (rings) => rings.map((ring) => Float64Array.from(ring.flatMap((q) => [q.X / FINE, q.Y / FINE])));
const grow = (paths, d, join, tol) => { const o = new C.ClipperOffset(4, tol * FINE), out = []; o.AddPaths(paths, join, EndType.etClosedPolygon); o.Execute(out, d * FINE); return out; };

// With inside corners rounded to radius r, or as near as the edges beside them
// allow. Even the tightest gets a fan of points, so light turns round it.
// outside: the corners that stick out instead.
export function roundInside(rings, r, outside = false) {
  return rings.map((ring, k) => {
    const n = ring.length / 2, out = [];
    let area = 0;
    for (let i = 0, j = n - 1; i < n; j = i++) area += ring[j * 2] * ring[i * 2 + 1] - ring[i * 2] * ring[j * 2 + 1];
    const way = (area > 0) === ((k === 0) !== outside) ? 1 : -1; // 1: the inside is on the left
    for (let i = 0; i < n; i++) {
      const p = (i + n - 1) % n, q = (i + 1) % n, X = ring[i * 2], Y = ring[i * 2 + 1];
      let ax = X - ring[p * 2], ay = Y - ring[p * 2 + 1], bx = ring[q * 2] - X, by = ring[q * 2 + 1] - Y;
      const al = Math.hypot(ax, ay), bl = Math.hypot(bx, by);
      ax /= al; ay /= al; bx /= bl; by /= bl;
      const turn = Math.atan2(ax * by - ay * bx, ax * bx + ay * by); // right, where the inside is left: an inside corner
      if (turn * way > -0.3 || !al || !bl) { out.push(X, Y); continue; }
      const half = Math.tan(Math.min(1.5, Math.abs(turn) / 2)), cut = Math.min(r * half, al * 0.45, bl * 0.45), rad = cut / half, side = Math.sign(turn);
      // from where the arc leaves one edge to where it joins the other, about its centre
      const x0 = X - ax * cut, y0 = Y - ay * cut, cx = x0 - ay * rad * side, cy = y0 + ax * rad * side, steps = Math.max(3, Math.ceil(Math.abs(turn) / 0.08));
      for (let j = 0; j <= steps; j++) { const t = (turn * j) / steps, c = Math.cos(t), d = Math.sin(t), u = x0 - cx, v = y0 - cy; out.push(cx + u * c - v * d, cy + u * d + v * c); }
    }
    return Float64Array.from(out);
  });
}

// As pieces that triangles can fill: a hair smaller, which parts any places
// where the outline touches itself.
export const fillable = (rings) => pieces(grow(union(fine(rings)), -0.02, JoinType.jtMiter, 0.01)).map(coarse);
