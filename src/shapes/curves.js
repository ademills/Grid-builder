import ClipperLib from 'clipper-lib';

// Outlines made of straight lines and cubic curves, and joining / cutting
// them without losing the curves.
//
// Contour: { start: [x, y], segs: [seg] }, always closed.
//   seg = ['L', p] | ['C', c1, c2, p]
//
// Clipper only knows straight lines, so a boolean flattens each curve into
// short pieces and notes which curve every point came from (a Trace). In
// the result, runs of points that still follow one curve are written back
// as that curve (or the part of it that's left), so a merged circle is
// still four curves, not a hundred lines.

const { Clipper, ClipType, PolyType, PolyFillType } = ClipperLib;
export const K = 100; // Clipper's whole-number steps per unit
const TOL = 0.25;     // furthest a flattened piece strays from its curve (units; a cell is 500)

// ── Path data ────────────────────────────────────────────────────────────────

const ARGS = { m: 2, l: 2, h: 1, v: 1, c: 6, s: 4, q: 4, t: 2, a: 7, z: 0 };

// An SVG arc as cubic curves, each a quarter turn at most.
function arcCurves(p0, rx, ry, phi, large, sweep, p1) {
  rx = Math.abs(rx); ry = Math.abs(ry);
  if (!rx || !ry) return [['L', p1]];
  if (p0[0] === p1[0] && p0[1] === p1[1]) return [];
  const r = (phi * Math.PI) / 180, cp = Math.cos(r), sp = Math.sin(r);
  const dx = (p0[0] - p1[0]) / 2, dy = (p0[1] - p1[1]) / 2;
  const x1 = cp * dx + sp * dy, y1 = -sp * dx + cp * dy;
  const lam = (x1 * x1) / (rx * rx) + (y1 * y1) / (ry * ry);
  if (lam > 1) { rx *= Math.sqrt(lam); ry *= Math.sqrt(lam); }
  const den = rx * rx * y1 * y1 + ry * ry * x1 * x1;
  const k = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, (rx * rx * ry * ry - den) / den));
  const cxp = (k * rx * y1) / ry, cyp = (-k * ry * x1) / rx;
  const cx = cp * cxp - sp * cyp + (p0[0] + p1[0]) / 2, cy = sp * cxp + cp * cyp + (p0[1] + p1[1]) / 2;
  const t0 = Math.atan2((y1 - cyp) / ry, (x1 - cxp) / rx);
  let dt = Math.atan2((-y1 - cyp) / ry, (-x1 - cxp) / rx) - t0;
  if (sweep && dt < 0) dt += 2 * Math.PI;
  if (!sweep && dt > 0) dt -= 2 * Math.PI;
  const n = Math.max(1, Math.ceil(Math.abs(dt) / (Math.PI / 2) - 1e-9));
  const h = (4 / 3) * Math.tan(dt / n / 4);
  const at = (x, y) => [cp * rx * x - sp * ry * y + cx, sp * rx * x + cp * ry * y + cy];
  const out = [];
  for (let i = 0; i < n; i++) {
    const a = t0 + (dt * i) / n, b = t0 + (dt * (i + 1)) / n;
    out.push(['C',
      at(Math.cos(a) - h * Math.sin(a), Math.sin(a) + h * Math.cos(a)),
      at(Math.cos(b) + h * Math.sin(b), Math.sin(b) - h * Math.cos(b)),
      i === n - 1 ? p1 : at(Math.cos(b), Math.sin(b))]);
  }
  return out;
}

// Path data → contours. Open subpaths are closed, as a fill does.
export function parsePath(d) {
  const tk = [];
  // Arc flags can be written with no space after them, so arcs are read number by number.
  const re = /([MmLlHhVvCcSsQqTtAaZz])|([-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?)/g;
  const src = String(d ?? '');
  let m, cmdSeen = '', nth = 0;
  while ((m = re.exec(src))) {
    if (m[1]) { cmdSeen = m[1].toLowerCase(); nth = 0; tk.push(m[1]); continue; }
    if (cmdSeen === 'a' && (nth % 7 === 3 || nth % 7 === 4) && m[2].length > 1) {
      tk.push(+m[2][0]);
      re.lastIndex = m.index + 1;
    } else tk.push(+m[2]);
    nth++;
  }
  const out = [];
  let cur = null, pos = [0, 0], start = [0, 0], ctrl = null, last = '', cmd = '', i = 0;
  while (i < tk.length) {
    if (typeof tk[i] === 'string') cmd = tk[i++];
    else if (!cmd) { i++; continue; }
    const lc = cmd.toLowerCase(), rel = cmd === lc;
    if (lc === 'z') { pos = start; cur = null; ctrl = null; last = 'z'; if (typeof tk[i] === 'number') cmd = ''; continue; }
    const a = tk.slice(i, i + ARGS[lc]);
    if (a.length < ARGS[lc] || a.some(v => typeof v === 'string')) { i++; continue; }
    i += ARGS[lc];
    const P = (x, y) => (rel ? [pos[0] + x, pos[1] + y] : [x, y]);
    if (lc === 'm') {
      pos = start = P(a[0], a[1]);
      out.push(cur = { start: pos, segs: [] });
      cmd = rel ? 'l' : 'L'; ctrl = null; last = 'm';
      continue;
    }
    if (!cur) out.push(cur = { start: pos, segs: [] });
    const mirror = (kinds) => (ctrl && kinds.includes(last) ? [2 * pos[0] - ctrl[0], 2 * pos[1] - ctrl[1]] : pos);
    let next, c = null;
    if (lc === 'l') cur.segs.push(['L', next = P(a[0], a[1])]);
    else if (lc === 'h') cur.segs.push(['L', next = [rel ? pos[0] + a[0] : a[0], pos[1]]]);
    else if (lc === 'v') cur.segs.push(['L', next = [pos[0], rel ? pos[1] + a[0] : a[0]]]);
    else if (lc === 'c') { c = P(a[2], a[3]); cur.segs.push(['C', P(a[0], a[1]), c, next = P(a[4], a[5])]); }
    else if (lc === 's') { c = P(a[0], a[1]); cur.segs.push(['C', mirror('cs'), c, next = P(a[2], a[3])]); }
    else if (lc === 'q' || lc === 't') {
      c = lc === 'q' ? P(a[0], a[1]) : mirror('qt');
      next = lc === 'q' ? P(a[2], a[3]) : P(a[0], a[1]);
      const third = (p) => [p[0] + (2 / 3) * (c[0] - p[0]), p[1] + (2 / 3) * (c[1] - p[1])];
      cur.segs.push(['C', third(pos), third(next), next]);
    } else { next = P(a[5], a[6]); cur.segs.push(...arcCurves(pos, a[0], a[1], a[2], !!a[3], !!a[4], next)); }
    ctrl = c; last = lc; pos = next;
  }
  return out.filter(k => k.segs.length);
}

const n2 = (v) => { const r = Math.round(v * 100) / 100; return Object.is(r, -0) ? 0 : r; };
const pt = (p) => `${n2(p[0])} ${n2(p[1])}`;
export function pathData(contours) {
  let d = '';
  for (const { start, segs } of contours) {
    d += `M${pt(start)}`;
    segs.forEach((s, i) => {
      if (s[0] === 'C') d += `C${pt(s[1])} ${pt(s[2])} ${pt(s[3])}`;
      else if (i < segs.length - 1 || pt(s[1]) !== pt(start)) d += `L${pt(s[1])}`;
    });
    d += 'Z';
  }
  return d;
}

// Contours through a matrix [a, b, c, d, e, f] (x' = ax + cy + e, y' = bx + dy + f).
export function transform(contours, [a, b, c, d, e, f]) {
  const t = ([x, y]) => [a * x + c * y + e, b * x + d * y + f];
  return contours.map(k => ({ start: t(k.start), segs: k.segs.map(s => [s[0], ...s.slice(1).map(t)]) }));
}

// ── Flattening, and finding the curves again ─────────────────────────────────

const lerp = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
function pointOn([p0, p1, p2, p3], t) {
  const u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
  return [a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0], a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1]];
}
// The part of a cubic from t0 to t1 (t1 < t0 runs it backwards).
function part(q, t0, t1) {
  if (t0 > t1) return part([q[3], q[2], q[1], q[0]], 1 - t0, 1 - t1);
  const cut = ([a, b, c, d], t) => {
    const ab = lerp(a, b, t), bc = lerp(b, c, t), cd = lerp(c, d, t), abc = lerp(ab, bc, t), bcd = lerp(bc, cd, t), m = lerp(abc, bcd, t);
    return [[a, ab, abc, m], [m, bcd, cd, d]];
  };
  const left = t1 < 1 ? cut(q, t1)[0] : q;
  return t0 > 0 ? cut(left, t0 / t1)[1] : left;
}
// Contours with their curves cut wherever they cross the edges of a box, so
// trimming to it leaves whole curves rather than part of a flattened step.
export function cutAtBox(contours, x0, y0, x1, y1) {
  const lines = [[0, x0], [0, x1], [1, y0], [1, y1]];
  return contours.map(({ start, segs }) => {
    const out = [];
    let pos = start;
    for (const s of segs) {
      const end = s[s.length - 1];
      if (s[0] === 'C') {
        const q = [pos, s[1], s[2], s[3]], cuts = [];
        for (const [k, v] of lines) {
          if (!q.some(p => p[k] < v) || !q.some(p => p[k] > v)) continue;
          const off = (t) => pointOn(q, t)[k] - v;
          for (let i = 0; i < 16; i++) {
            let a = i / 16, b = (i + 1) / 16;
            const under = off(a) < 0;
            if (under === off(b) < 0) continue;
            for (let n = 0; n < 40; n++) { const m = (a + b) / 2; if (off(m) < 0 === under) a = m; else b = m; }
            if (b > 1e-4 && b < 1 - 1e-4) cuts.push([b, k, v]);
          }
        }
        let t = 0;
        for (const [at, k, v] of cuts.sort((a, b) => a[0] - b[0])) {
          if (at - t < 1e-4) continue;
          const c = part(q, t, at), p = [...c[3]];
          p[k] = v;
          out.push(['C', c[1], c[2], p]);
          t = at;
        }
        if (t) { const c = part(q, t, 1); out.push(['C', c[1], c[2], end]); } else out.push(s);
      } else out.push(s);
      pos = end;
    }
    return { start, segs: out };
  });
}
const stepsFor = ([p0, p1, p2, p3]) => {
  const bend = Math.max(Math.hypot(p0[0] - 2 * p1[0] + p2[0], p0[1] - 2 * p1[1] + p2[1]), Math.hypot(p1[0] - 2 * p2[0] + p3[0], p1[1] - 2 * p2[1] + p3[1]));
  return Math.max(2, Math.min(48, Math.ceil(Math.sqrt((6 * bend) / (8 * TOL)))));
};

const keyOf = (X, Y) => (X + 33554432) * 134217728 + (Y + 33554432);

export class Trace {
  curves = [];        // { q: [p0, c1, c2, p3], n }
  points = new Map(); // point → [curve, step, curve, step, …]

  // Contours → Clipper paths, noting each curve's points.
  flatten(contours) {
    return contours.map(({ start, segs }) => {
      const path = [];
      const add = (p) => {
        const X = Math.round(p[0] * K), Y = Math.round(p[1] * K), l = path[path.length - 1];
        if (!l || l.X !== X || l.Y !== Y) path.push({ X, Y });
        return keyOf(X, Y);
      };
      let pos = start;
      add(start);
      for (const s of segs) {
        if (s[0] === 'C') {
          const q = [pos, s[1], s[2], s[3]], n = stepsFor(q), id = this.curves.length;
          this.curves.push({ q, n });
          for (let i = 0; i <= n; i++) {
            const k = add(i === 0 ? pos : i === n ? s[3] : pointOn(q, i / n));
            const at = this.points.get(k);
            if (at) at.push(id, i); else this.points.set(k, [id, i]);
          }
        } else add(s[1]);
        pos = s[s.length - 1];
      }
      const a = path[0], z = path[path.length - 1];
      if (path.length > 1 && a.X === z.X && a.Y === z.Y) path.pop();
      return path;
    });
  }

  // The curve an edge of the result follows: { id, i, j }, or null. `prev`
  // (the edge before) is preferred so a run stays on one curve.
  edge(p, q, prev) {
    const A = this.points.get(keyOf(p.X, p.Y)), B = A && this.points.get(keyOf(q.X, q.Y));
    if (!B) return null;
    let best = null;
    for (let a = 0; a < A.length; a += 2) for (let b = 0; b < B.length; b += 2) {
      if (A[a] !== B[b] || A[a + 1] === B[b + 1]) continue;
      const id = A[a], i = A[a + 1], j = B[b + 1], c = this.curves[id];
      if (Math.abs(i - j) > 1) { // points in between were dropped as straight: check they were
        const m = pointOn(c.q, (i + j) / 2 / c.n);
        const dx = (q.X - p.X) / K, dy = (q.Y - p.Y) / K, len = Math.hypot(dx, dy);
        if (Math.abs((m[0] - p.X / K) * dy - (m[1] - p.Y / K) * dx) / len > TOL * 2) continue;
      }
      const e = { id, i, j };
      if (prev && prev.id === id && prev.j === i && Math.sign(prev.j - prev.i) === Math.sign(j - i)) return e;
      best ??= e;
    }
    return best;
  }

  // A Clipper path → a contour with its curves put back.
  rebuild(path) {
    const n = path.length, on = new Array(n);
    for (let i = 0; i < n; i++) on[i] = this.edge(path[i], path[(i + 1) % n], on[i - 1]);
    const joins = (a, b) => a && b && a.id === b.id && a.j === b.i && Math.sign(a.j - a.i) === Math.sign(b.j - b.i);
    // Start where a run starts.
    let s0 = 0;
    while (s0 < n && joins(on[(s0 + n - 1) % n], on[s0])) s0++;
    s0 %= n;
    const at = (i) => { const p = path[((i % n) + n) % n]; return [p.X / K, p.Y / K]; };
    const segs = [];
    for (let k = 0; k < n;) {
      const e = on[(s0 + k) % n];
      let run = 1, last = e;
      if (e) while (k + run < n && joins(last, on[(s0 + k + run) % n])) { last = on[(s0 + k + run) % n]; run++; }
      const end = at(s0 + k + run);
      if (e) { const c = this.curves[e.id], q = part(c.q, e.i / c.n, last.j / c.n); segs.push(['C', q[1], q[2], end]); }
      else segs.push(['L', end]);
      k += run;
    }
    return { start: at(s0), segs };
  }
}

// ── Booleans on Clipper paths ────────────────────────────────────────────────

export const RULE = { evenodd: PolyFillType.pftEvenOdd, nonzero: PolyFillType.pftNonZero };
const NZ = PolyFillType.pftNonZero;
function run(op, a, b, rule = NZ) {
  const c = new Clipper(), out = [];
  if (a.length) c.AddPaths(a, PolyType.ptSubject, true);
  if (b?.length) c.AddPaths(b, PolyType.ptClip, true);
  c.Execute(op, out, rule, NZ);
  return out;
}
export const union = (a, rule) => run(ClipType.ctUnion, a, null, rule);
export const subtract = (a, b) => (a.length && b.length ? run(ClipType.ctDifference, a, b) : a);
export const intersect = (a, b) => run(ClipType.ctIntersection, a, b);
// Area in square units.
export const areaOf = (paths) => Math.abs(paths.reduce((s, p) => s + Clipper.Area(p), 0)) / (K * K);
export const rect = (w, h) => [[{ X: 0, Y: 0 }, { X: w * K, Y: 0 }, { X: w * K, Y: h * K }, { X: 0, Y: h * K }]];
export const hits = (paths, x, y) => {
  const p = { X: Math.round(x * K), Y: Math.round(y * K) };
  let inside = false;
  for (const path of paths) if (Clipper.PointInPolygon(p, path)) inside = !inside;
  return inside;
};

// Clipper can leave two pieces lying edge to edge without joining them, or a
// seam running into one piece. Either way the shared edge is there twice, once
// in each direction. This takes those edges out and walks what's left into
// clean loops: outlines positive, holes negative. Pieces that only meet at a
// corner stay apart. Expects paths that don't overlap.
// turn: the paths' directions can't be trusted, so set each edge's from which
// side of it is filled (even-odd). Slower: meant for one shape at a time.
const NEAR = 1.5;   // a point this close to an edge is on it (Clipper steps)
const CELL = 2500;  // size of the squares points are looked up in
// necks: a list to add to: short stretches where two pieces were joined, as
// { ends: [x1, y1, x2, y2], length, graze } in units.
export function dropSeams(paths, turn = false, necks = null) {
  const points = new Map(), grid = new Map();
  for (const path of paths) for (const p of path) {
    const k = keyOf(p.X, p.Y);
    if (points.has(k)) continue;
    points.set(k, p);
    const g = keyOf(Math.floor(p.X / CELL), Math.floor(p.Y / CELL));
    if (grid.has(g)) grid.get(g).push(p); else grid.set(g, [p]);
  }
  // Points part-way along an edge, in order.
  const between = (a, b) => {
    const dx = b.X - a.X, dy = b.Y - a.Y, len2 = dx * dx + dy * dy, len = Math.sqrt(len2), found = [];
    const col = (x) => Math.floor(x / CELL);
    for (let i = col(Math.min(a.X, b.X) - 2); i <= col(Math.max(a.X, b.X) + 2); i++) {
      // The stretch of the edge inside this column of squares.
      let y0 = a.Y, y1 = b.Y;
      if (dx) {
        const at = (x) => a.Y + dy * Math.min(1, Math.max(0, (x - a.X) / dx));
        y0 = at(i * CELL - 2); y1 = at((i + 1) * CELL + 2);
      }
      for (let j = col(Math.min(y0, y1) - 2); j <= col(Math.max(y0, y1) + 2); j++) {
        for (const p of grid.get(keyOf(i, j)) ?? []) {
          const t = ((p.X - a.X) * dx + (p.Y - a.Y) * dy) / len2;
          if (t <= 0 || t >= 1 || p === a || p === b) continue;
          if (Math.abs((p.X - a.X) * dy - (p.Y - a.Y) * dx) / len <= (turn ? 0.01 : NEAR)) found.push([t, p]);
        }
      }
    }
    return found.sort((m, n) => m[0] - n[0]).map(m => m[1]);
  };

  // Every edge, cut at the points along it; an edge and its reverse cancel.
  const out = new Map(); // point key → [end point, …]
  let cut = 0;
  const seams = new Map(); // the edges taken out: point key → [end point, …], both ways
  const addSeam = (a, b) => { const k = keyOf(a.X, a.Y); if (seams.has(k)) seams.get(k).push(b); else seams.set(k, [b]); };
  const addEdge = (a, b) => {
    const ka = keyOf(a.X, a.Y), kb = keyOf(b.X, b.Y);
    if (ka === kb) return;
    if (turn) { // seams have the same fill on both sides, so they drop out here
      const len = Math.hypot(b.X - a.X, b.Y - a.Y), x = (a.X + b.X) / 2, y = (a.Y + b.Y) / 2;
      const nx = (-(b.Y - a.Y) / len) * 0.02, ny = ((b.X - a.X) / len) * 0.02;
      const inside = (u, v) => paths.reduce((n, p) => n !== inLoop(u, v, p), false);
      const left = inside(x + nx, y + ny);
      if (left === inside(x - nx, y - ny)) { cut++; return; }
      const [p, q] = left ? [a, b] : [b, a], kp = keyOf(p.X, p.Y), ends = out.get(kp);
      if (!ends) out.set(kp, [q]);
      else if (!ends.includes(q)) ends.push(q);
      return;
    }
    const back = out.get(kb), at = back ? back.findIndex(p => p.X === a.X && p.Y === a.Y) : -1;
    if (at >= 0) {
      back.splice(at, 1);
      cut++;
      if (necks) { addSeam(a, b); addSeam(b, a); }
      return;
    }
    if (out.has(ka)) out.get(ka).push(b); else out.set(ka, [b]);
  };
  let extra = 0;
  for (const path of paths) {
    const own = path.map(p => points.get(keyOf(p.X, p.Y)));
    own.forEach((a, i) => {
      const b = own[(i + 1) % own.length];
      if (a === b) return;
      let pos = a;
      for (const p of between(a, b)) { addEdge(pos, p); extra++; pos = p; }
      addEdge(pos, b);
    });
  }

  if (necks) necks.push(...findNecks(seams, out, points));

  // Walk the edges. Where several leave one point, take the first one round
  // through the inside, which keeps to one piece.
  const loops = [];
  for (const [k0, ends] of out) while (ends.length) {
    const start = points.get(k0), walk = [start];
    const seen = new Map([[k0, 0]]);
    let prev = start, here = ends.pop();
    for (;;) {
      const k = keyOf(here.X, here.Y);
      if (seen.has(k)) { // back at a point it has passed: that's a whole loop
        const from = seen.get(k), loop = walk.splice(from + 1);
        for (const p of loop) seen.delete(keyOf(p.X, p.Y));
        loops.push([here, ...loop]);
        if (from === 0) break;
      } else { seen.set(k, walk.length); walk.push(here); }
      const next = out.get(k);
      if (!next?.length) break;
      let best = 0;
      if (next.length > 1) {
        const back = Math.atan2(prev.Y - here.Y, prev.X - here.X);
        let least = Infinity;
        next.forEach((p, i) => {
          let turn = back - Math.atan2(p.Y - here.Y, p.X - here.X);
          while (turn <= 1e-9) turn += 2 * Math.PI;
          if (turn < least) { least = turn; best = i; }
        });
      }
      prev = here;
      here = next.splice(best, 1)[0];
    }
  }
  // Points that no longer turn a corner.
  return loops.map(loop => loop.filter((p, i) => {
    const a = loop[(i + loop.length - 1) % loop.length], b = loop[(i + 1) % loop.length];
    const dx = b.X - a.X, dy = b.Y - a.Y, len = Math.hypot(dx, dy);
    const ahead = (p.X - a.X) * (b.X - p.X) + (p.Y - a.Y) * (b.Y - p.Y) > 0;
    return !(ahead && (cut || extra) && Math.abs((p.X - a.X) * dy - (p.Y - a.Y) * dx) / len < 0.5);
  })).filter(loop => loop.length > 2);
}

// Follows seams from one point on the outline straight to the next. A neck
// 'grazes' when the outline runs off along the seam at both ends, as where two
// circles touch; its length then says nothing about how joined they look.
const NECK = 100;
function findNecks(seams, out, points) {
  const into = new Map(), found = [];
  for (const [k, ends] of out) for (const p of ends) {
    const e = keyOf(p.X, p.Y);
    if (into.has(e)) into.get(e).push(points.get(k)); else into.set(e, [points.get(k)]);
  }
  const dir = (a, b) => { const l = Math.hypot(b.X - a.X, b.Y - a.Y); return [(b.X - a.X) / l, (b.Y - a.Y) / l]; };
  const outline = (k) => out.get(k)?.length > 0;
  for (const [k, starts] of seams) {
    if (!outline(k)) continue;
    const a = points.get(k);
    for (const first of starts) {
      const d = dir(a, first);
      let here = first, length;
      for (;;) {
        length = Math.hypot(here.X - a.X, here.Y - a.Y) / K;
        if (length > NECK || outline(keyOf(here.X, here.Y))) break;
        const at = here;
        here = seams.get(keyOf(at.X, at.Y)).find(p => { const e = dir(at, p); return e[0] * d[0] + e[1] * d[1] > 0.999; });
        if (!here) break;
      }
      // Each is met from both ends: keep one.
      if (!here || length > NECK || a.X > here.X || (a.X === here.X && a.Y > here.Y)) continue;
      const along = (p) => [...out.get(keyOf(p.X, p.Y)), ...(into.get(keyOf(p.X, p.Y)) ?? [])]
        .every(q => { const e = dir(p, q); return Math.abs(e[0] * d[1] - e[1] * d[0]) < 0.2; });
      found.push({ ends: [a.X / K, a.Y / K, here.X / K, here.Y / K], length, graze: along(a) && along(here) });
    }
  }
  return found;
}

const inLoop = (x, y, loop) => {
  let inside = false;
  for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) {
    const a = loop[i], b = loop[j];
    if ((a.Y > y) !== (b.Y > y) && x < ((b.X - a.X) * (y - a.Y)) / (b.Y - a.Y) + a.X) inside = !inside;
  }
  return inside;
};

// Joins paths and returns each separate piece with its own holes: [[outer, hole…]].
// Pieces and holes smaller than `min` square units (rounding dust) are left out.
// apart: the paths are known not to overlap.
export function unionPieces(paths, apart = false, min = 1, necks = null) {
  const pieces = [], holes = [];
  // For paths that only touch, taking out the shared edges is the whole join.
  // Clipper's own union is for the rest: now and then it returns a loop with
  // a stretch turned round.
  for (const loop of dropSeams(apart ? paths : union(paths), false, necks)) {
    const area = Clipper.Area(loop) / (K * K);
    if (Math.abs(area) < min) continue;
    if (area < 0) { holes.push([loop, -area]); continue; }
    const xs = loop.map(p => p.X), ys = loop.map(p => p.Y);
    pieces.push({ area, rings: [loop], x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) });
  }
  // A hole belongs to the smallest piece around it. Three points on it are
  // tried, as one alone may brush against another piece.
  pieces.sort((a, b) => a.area - b.area);
  for (const [hole, area] of holes) {
    const spots = [0, 1, 2].map(i => {
      const n = Math.floor((i * hole.length) / 3), a = hole[n], b = hole[(n + 1) % hole.length];
      return [(a.X + b.X) / 2, (a.Y + b.Y) / 2];
    });
    pieces.find(p => p.area > area && spots.filter(([x, y]) => x >= p.x0 && x <= p.x1 && y >= p.y0 && y <= p.y1 && inLoop(x, y, p.rings[0])).length > 1)?.rings.push(hole);
  }
  return pieces.reverse().map(p => p.rings);
}
