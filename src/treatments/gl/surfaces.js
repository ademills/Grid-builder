// Treatments drawn on the graphics card from the artwork's exact outlines:
// 80s Chrome, Synthwave Chrome and Hard Enamel. Works in a worker.
//
//   const surfaces = createSurfaces();
//   surfaces.paint({ parts, bg, id, p, w, ht, y0, y1, transparent }) → RGBA bytes
//
// parts are from outlines.js; the image is w × ht, and rows y0 to y1 are
// drawn, in tiles. Lengths are 1/1400 of the long side, as in engine.js.
import * as THREE from 'three';
import { LONG, fillable, roundInside } from '../outlines';
import { METALS, SHAPE_COLOURS, SYNTH_PRESETS } from '../synthColours';
import { SHAPE, SYNTH_FACE, SYNTH_SIDE, CHROME, ENAMEL, FLAT, SCREEN, BLUR, COMPOSE, DEPTH, WIDTH } from './shaders';

const { min, max, hypot, floor, sin, cos, exp, round, ceil, PI } = Math;
const TILE = 1024, FIELD = 1024; // px: a tile's side, and the glow pictures' side
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const rnd = (a, b = 0) => { const v = sin(a * 127.1 + b * 311.7 + 17.3) * 43758.5453; return v - floor(v); };

const NEAR = 0.002; // points closer than this are one

// ── Shapes ───────────────────────────────────────────────────────────────────

// An outline as [x, y, mitre x, mitre y, outward x, outward y, last half of a
// corner] per point, its inside on the left. ease: blends which way it faces
// over this length, so a straight turns into a curve without a visible join.
function outline(ring, outer, ease = 0) {
  let pts = [];
  for (let i = 0; i < ring.length; i += 2) { const q = pts.at(-1); if (!q || hypot(ring[i] - q[0], ring[i + 1] - q[1]) > NEAR) pts.push([ring[i], ring[i + 1]]); }
  if (pts.length > 1 && hypot(pts[0][0] - pts.at(-1)[0], pts[0][1] - pts.at(-1)[1]) < NEAR) pts.pop();
  if (pts.length < 3) return [];
  const turns = (i) => { const [p, q, t] = [pts[(i + pts.length - 1) % pts.length], pts[i], pts[(i + 1) % pts.length]], x = q[0] - p[0], y = q[1] - p[1], u = t[0] - q[0], v = t[1] - q[1]; return x * u + y * v < 0.9 * hypot(x, y) * hypot(u, v); };
  if (ease && (ease < 1 || pts.some((_, i) => turns(i)))) ease = 0; // only for outlines without hard corners
  if (ease) pts = pts.flatMap((p, i) => { const q = pts[(i + 1) % pts.length], k = max(1, round(hypot(q[0] - p[0], q[1] - p[1]) / (ease / 4))); return Array.from({ length: k }, (_, j) => mix(p, q, j / k)); });
  const area = pts.reduce((s, p, i) => { const q = pts[(i + 1) % pts.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0);
  if ((area > 0) !== outer) pts.reverse();
  const n = pts.length, sides = pts.map((p, i) => { const q = pts[(i + 1) % n], x = q[0] - p[0], y = q[1] - p[1], l = hypot(x, y); return [-y / l, x / l, l]; }), out = [];
  for (let i = 0; i < n; i++) {
    const a = sides[(i + n - 1) % n], b = sides[i], dot = a[0] * b[0] + a[1] * b[1], m = max(0.25, 1 + dot), mx = (a[0] + b[0]) / m, my = (a[1] + b[1]) / m;
    if (dot < 0.9) out.push([...pts[i], mx, my, -a[0], -a[1], 1], [...pts[i], mx, my, -b[0], -b[1], 0]);
    else { const x = a[0] * a[2] + b[0] * b[2], y = a[1] * a[2] + b[1] * b[2], l = hypot(x, y); out.push([...pts[i], mx, my, -x / l, -y / l, 0]); }
  }
  if (ease && out.length === n) { // no hard corners to keep
    const was = out.map((v) => [v[4], v[5]]);
    for (let i = 0; i < n; i++) {
      let x = 0, y = 0;
      for (const way of [1, -1]) for (let j = i, d = 0, c = 0; d < ease * 2.5 && c < n / 2; c++) {
        const before = sides[(j + n - 1) % n][2], w = exp(-d * d / (2 * ease * ease)) * (sides[j][2] + before) * (c ? 1 : 0.5);
        x += was[j][0] * w; y += was[j][1] * w;
        d += way > 0 ? sides[j][2] : before; j = (j + way + n) % n;
      }
      const l = hypot(x, y) || 1; out[i][4] = x / l; out[i][5] = y / l;
    }
  }
  return out;
}

const geometry = (pos, edge, idx) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('edge', new THREE.Float32BufferAttribute(edge, 3));
  g.setIndex(idx);
  return g;
};
// Quads from each outline to the same outline moved: at(v, 0) to at(v, 1).
function band(rings, at, depth) {
  const pos = [], edge = [], idx = [];
  for (const V of rings) {
    const b = pos.length / 3, m = V.length;
    for (const s of [0, 1]) for (const v of V) { pos.push(...at(v, s), 0); edge.push(v[4], v[5], s * depth); }
    for (let i = 0; i < m; i++) if (!V[i][6]) { const a = b + i, c = b + (i + 1) % m; idx.push(a, c, c + m, a, c + m, a + m); }
  }
  return geometry(pos, edge, idx);
}
// The same outline moved in by w. Round a bend the inner side of each quad is
// shorter (or longer); weighting its normals by that keeps the two triangles
// of the quad from showing as a zigzag in the reflections.
function rimOf(rings, w) {
  const pos = [], edge = [], idx = [];
  for (const V of rings) V.forEach((a, i) => {
    if (a[6]) return;
    const b = V[(i + 1) % V.length], n = pos.length / 3, x = b[0] - a[0], y = b[1] - a[1], l = x * x + y * y;
    const A = [a[0] + a[2] * w, a[1] + a[3] * w], B = [b[0] + b[2] * w, b[1] + b[3] * w], k = min(50, max(0.02, ((B[0] - A[0]) * x + (B[1] - A[1]) * y) / l));
    pos.push(a[0], a[1], 0, b[0], b[1], 0, ...B, 0, ...A, 0);
    edge.push(a[4], a[5], 0, b[4], b[5], 0, b[4] * k, b[5] * k, w, a[4] * k, a[5] * k, w);
    idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
  });
  return geometry(pos, edge, idx);
}
function fillOf(source) {
  const pos = [], edge = [], idx = [];
  for (const rings of fillable(source)) {
    const base = pos.length / 3, loops = rings.map((r) => { const out = []; for (let i = 0; i < r.length; i += 2) out.push(new THREE.Vector2(r[i], r[i + 1])); return out; });
    for (const v of loops.flat()) { pos.push(v.x, v.y, 0); edge.push(0, 1, 1e3); }
    for (const t of THREE.ShapeUtils.triangulateShape(loops[0], loops.slice(1))) idx.push(base + t[0], base + t[1], base + t[2]);
  }
  return [pos, edge, idx];
}

// ── Drawing ──────────────────────────────────────────────────────────────────

const LEVELS = { badge: [0.9, 0], side: [0.6, 0.3], face: [0.5, 0], rim: [-0.5, 0.9], outer: [-0.5, 0.9] }; // depth, and change with S (over the rim's width)

export function createSurfaces() {
  const canvas = typeof OffscreenCanvas === 'undefined' ? document.createElement('canvas') : new OffscreenCanvas(1, 1);
  let gl;
  try { gl = new THREE.WebGLRenderer({ canvas, powerPreference: 'high-performance' }); } catch { throw new Error('this treatment needs graphics acceleration, which isn’t available'); }
  gl.outputColorSpace = THREE.LinearSRGBColorSpace;
  gl.autoClear = false;
  gl.setClearColor(0, 0);
  const target = (side, more) => new THREE.WebGLRenderTarget(side, side, { depthBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, ...more });
  const lit = target(TILE * 2, { depthBuffer: true, stencilBuffer: true, samples: 4 }), out = target(TILE);
  const soft = { type: THREE.HalfFloatType }, flat = target(FIELD, { ...soft, samples: 4 }), pass = target(FIELD, soft), halos = [0, 1, 2].map(() => target(FIELD, soft));
  // How wide each shape is at every point, for 80s Chrome: closely for thin ones, roughly for wide.
  const exact = { ...soft, magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter };
  const widths = [1024, 384].map((side) => ({ side, deep: target(side, { ...exact, depthBuffer: true, stencilBuffer: true }), raw: target(side, soft), pass: target(side, soft), out: target(side, soft) }));

  const bumps = target(FIELD, { ...soft, depthBuffer: true, stencilBuffer: true, samples: 4 }), eased = target(FIELD, soft);

  const screen = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), stage = new THREE.Scene(), camera = new THREE.Camera();
  screen.frustumCulled = false;
  stage.add(screen);
  const filter = (fragmentShader, uniforms) => new THREE.ShaderMaterial({ vertexShader: SCREEN, fragmentShader, depthTest: false, depthWrite: false, uniforms });
  const V = (value) => ({ value }), view = V(new THREE.Vector4()), drawing = V(1);
  const blurs = filter(BLUR, { from: V(null), dir: V(new THREE.Vector2()), sigma: V(1) });
  const compose = filter(COMPOSE, {
    lit: V(lit.texture), haloA: V(halos[0].texture), haloB: V(halos[1].texture), view, gain: V(new THREE.Vector2()), backdrop: V(new THREE.Vector4()),
    page: V(new THREE.Vector3()), flareColour: V(new THREE.Vector3()), shadow: V(0), clear: V(0), star: V(0), count: V(0), flares: V(Array.from({ length: 20 }, () => new THREE.Vector3())),
  });
  const width = filter(WIDTH, { from: V(null), side: V(1), least: V(0), reach: V(1) });
  const full = (material, to) => { screen.material = material; gl.setRenderTarget(to); gl.render(stage, camera); };

  // base: the shapes in flat colour, for the glow. deeps: how far in from their edges.
  const scene = new THREE.Scene(), base = new THREE.Scene(), deeps = new THREE.Scene();
  let shown = null; // { parts, id, key, list }

  const clearOut = () => {
    for (const s of [scene, base, deeps]) { for (const m of [...s.children]) { m.geometry.dispose(); m.material.dispose(); } s.clear(); }
    shown = null;
  };
  const blur = (from, pass_, to, sigma) => {
    const step = 1 / to.width, u = blurs.uniforms;
    u.sigma.value = sigma;
    u.from.value = from.texture; u.dir.value.set(step, 0); full(blurs, pass_);
    u.from.value = pass_.texture; u.dir.value.set(0, step); full(blurs, to);
  };
  const measureWidths = () => {
    view.value.set(0, 0, LONG / 2, LONG / 2);
    widths.forEach(({ side, deep, raw, pass: p, out: o }, i) => {
      gl.setRenderTarget(deep); gl.clear(); gl.render(deeps, camera);
      const u = width.uniforms;
      u.from.value = deep.texture; u.side.value = side; u.reach.value = i ? 20 : 12; u.least.value = i ? 14 : 0;
      full(width, raw);
      blur(raw, p, o, i ? 3 : 1.5);
    });
    drawing.value = 0;
    gl.setRenderTarget(bumps); gl.clear(); gl.render(scene, camera);
    drawing.value = 1;
    blur(bumps, pass, eased, 3 * FIELD / LONG);
  };
  const mesh = (geo, fragmentShader, kind, width, uniforms, n, into = scene) => {
    const [z, dz] = LEVELS[kind], m = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      vertexShader: SHAPE, fragmentShader, side: THREE.DoubleSide, uniforms: { view, level: V(new THREE.Vector2(z, dz / width)), ...uniforms },
      // The rim can reach past the far side of a thin shape, so it only draws where its own face is.
      // An outer one only draws where there's no face at all.
      stencilWrite: kind !== 'side' && kind !== 'badge', stencilRef: kind === 'outer' ? 0 : (n % 255) + 1, stencilFunc: kind === 'rim' || kind === 'outer' ? THREE.EqualStencilFunc : THREE.AlwaysStencilFunc,
      stencilZPass: kind === 'face' ? THREE.ReplaceStencilOp : THREE.KeepStencilOp,
    }));
    m.frustumCulled = false;
    m.renderOrder = ['badge', 'side', 'face', 'rim', 'outer'].indexOf(kind);
    into.add(m);
    return m;
  };

  // Hard Enamel: a rounded badge a little smaller than the page, and a wire on every outline.
  const buildEnamel = (parts, p, [hw, hh]) => {
    const R = p.ridge / 2, round_ = 60, badge = V(new THREE.Vector3(hw - 26, hh - 26, round_)), ring = [];
    for (const [x, y, a] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) for (let i = 0; i <= 24; i++) { const t = (a + i / 24) * PI / 2; ring.push(x * (hw - 26 - round_) + round_ * cos(t), y * (hh - 26 - round_) + round_ * sin(t)); }
    const shared = { badge, metal: V(Array.from({ length: 4 }, () => new THREE.Vector3())), border: V(R * 4.4), gloss: V(1) };
    const own = (part, wire, rise, tone, tilt) => ({ ...shared, part: V(part), wire: V(wire), rise: V(rise), tone, tilt });
    const grow = (k) => ring.map((v) => v * k), under = V(new THREE.Vector3()), level = V(new THREE.Vector2());
    const plate = { box: [-hw, -hh, hw, hh], shared, under, meshes: [mesh(geometry(...fillOf([grow(1.01)])), ENAMEL, 'badge', 1, own(0, R, 2.6, under, level), 0)] };
    const glow = new THREE.Mesh(geometry(...fillOf([ring])), new THREE.ShaderMaterial({ vertexShader: SHAPE, fragmentShader: FLAT, side: THREE.DoubleSide, depthTest: false, uniforms: { view, level, c: V(new THREE.Vector3()) } }));
    glow.frustumCulled = false;
    base.add(glow);
    return [plate, ...parts.map((part, n) => {
      // Both halves of a wire turn round corners in a fan, from a pinpoint arc. For the outer half, outside corners are the inside ones.
      const inner = roundInside(part.rings, 0.15).map((r, i) => outline(r, i === 0)).filter((v) => v.length);
      const outer = roundInside(part.rings, 0.15, true).map((r, i) => outline(r, i !== 0)).filter((v) => v.length);
      if (!inner.length) return null;
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const v of inner[0]) { x0 = min(x0, v[0]); x1 = max(x1, v[0]); y0 = min(y0, v[1]); y1 = max(y1, v[1]); }
      const wire = min(R, part.deep * 0.35), rise = min(2.6, max(0.3, (part.deep - wire) * 0.2)), tone = V(new THREE.Vector3()), at = [round((x0 + x1) / 2), round((y0 + y1) / 2)];
      // No two hand-filled cells sit quite level, so each catches the light a little differently.
      const tilt = V(new THREE.Vector2(rnd(...at) - 0.5, rnd(at[1], at[0]) - 0.5).multiplyScalar(0.07));
      const fill = geometry(...(part.fill?.size === 0 ? part.fill : (part.fill = Object.assign(fillOf(part.rings), { size: 0 })))), reach = wire + 16;
      const cell = own(1, wire, rise, tone, tilt), ground = own(2, wire, 2.6, under, level);
      const face = mesh(fill, ENAMEL, 'face', 1, cell, n);
      return { part, tone, box: [x0 - reach * 4, y0 - reach * 4, x1 + reach * 4, y1 + reach * 4], meshes: [face, mesh(rimOf(inner, reach), ENAMEL, 'rim', reach, cell, n), mesh(rimOf(outer, reach), ENAMEL, 'outer', reach, ground, n)] };
    }).filter(Boolean)];
  };

  // The shapes for a treatment; only what changes their form makes them again.
  const build = (parts, id, p, half) => {
    const key = id === 'enamel' ? `${p.ridge}|${half}` : id === 'synth' ? `${p.bevel}|${p.depth}|${p.angle}` : `${p.bevel}`;
    if (shown?.parts === parts && shown.id === id && shown.key === key) return shown.list;
    clearOut();
    if (id === 'enamel') { const list = buildEnamel(parts, p, half); shown = { parts, id, key, list }; return list; }
    const turn = (p.angle ?? 0) * PI / 180, dx = cos(turn) * p.depth, dy = sin(turn) * p.depth;
    const list = parts.map((part, n) => {
      const r = id === 'chrome' ? max(1, min(p.bevel, part.deep * 0.96)) : 0;
      const source = id === 'chrome' ? roundInside(part.rings, min(6.5, r * 0.14)) : part.rings;
      const rings = source.map((ring, i) => outline(ring, i === 0, id === 'chrome' ? min(11, r * 0.24) : 0)).filter((V_, i) => V_.length || !i);
      if (!rings[0].length) return null;
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const v of rings[0]) { x0 = min(x0, v[0]); x1 = max(x1, v[0]); y0 = min(y0, v[1]); y1 = max(y1, v[1]); }
      const it = { part, rings, box: [x0, y0, x1, y1], at: [round((x0 + x1) / 2), round((y0 + y1) / 2)], seed: 0, meshes: [], sides: null };
      it.seed = 1 + rnd(...it.at) * 9;
      const size = id === 'chrome' ? min(6.5, r * 0.14).toFixed(2) : 0;
      const fill = geometry(...(part.fill?.size === size ? part.fill : (part.fill = Object.assign(fillOf(source), { size })))); // kept, as it's slow
      const inwards = (w) => rimOf(rings, w);
      if (id === 'chrome') {
        const u = it.u = { tone: V(new THREE.Vector3()), tint: V(0), horizon: V(0), round_: V(r), near: V(widths[0].out.texture), far: V(widths[1].out.texture), eased: V(eased.texture), drawing };
        it.round = r;
        it.meshes.push(mesh(fill, CHROME, 'face', 1, u, n), mesh(inwards(r), CHROME, 'rim', r, u, n));
        for (const [i, kind] of ['face', 'rim'].entries()) mesh(it.meshes[i].geometry, DEPTH, kind, r, { most: V(r) }, n, deeps);
      } else {
        const bevel = min(p.bevel, part.deep * 0.3), w = bevel * 1.7; // a narrower frame on thin lines
        const u = it.u = { c: V(Array.from({ length: 9 }, () => new THREE.Vector3())), box: V(new THREE.Vector2()), horizon: V(0), wave: V(0), ridge2: V(0), bevel: V(bevel), grain: V(0), seed: V(0), near: V(halos[2].texture) };
        it.meshes.push(mesh(fill, SYNTH_FACE, 'face', 1, u, n));
        if (bevel > 0) it.meshes.push(mesh(inwards(w), SYNTH_FACE, 'rim', w, u, n));
        if (p.depth > 0) {
          it.su = { c: V([new THREE.Vector3(), new THREE.Vector3()]), grain: V(0) };
          it.meshes.push(mesh(band(rings, (v, s) => [v[0] + dx * s, v[1] + dy * s], 1), SYNTH_SIDE, 'side', 1, it.su, n));
          it.box = [min(x0, x0 + dx), min(y0, y0 + dy), max(x1, x1 + dx), max(y1, y1 + dy)];
        }
      }
      it.tall = [y0, y1];
      it.glow = new THREE.Mesh(fill, new THREE.ShaderMaterial({ vertexShader: SHAPE, fragmentShader: FLAT, side: THREE.DoubleSide, depthTest: false, uniforms: { view, level: V(new THREE.Vector2()), c: V(new THREE.Vector3()) } }));
      it.glow.frustumCulled = false;
      base.add(it.glow);
      return it;
    }).filter(Boolean);
    shown = { parts, id, key, list };
    if (id === 'chrome') measureWidths();
    return list;
  };

  // Where flares go: each shape's best spots, in an order of their own, well apart.
  const flaresFor = (list, count, apart, spotsOf, sizeOf) => {
    if (!count) return [];
    const spots = list.flatMap((it) => spotsOf(it).map((s, j) => ({ x: s[0], y: s[1], order: rnd(it.at[0] + j * 7, it.at[1] + 9), size: rnd(it.at[0], it.at[1] + j + 40) })));
    const at = [];
    for (const s of spots.sort((a, b) => a.order - b.order)) { if (at.length >= count) break; if (at.every((q) => hypot(q.x - s.x, q.y - s.y) > apart)) at.push(s); }
    return at.map((s) => [s.x, s.y, sizeOf(s.size)]);
  };

  // Each sets its shapes' uniforms and the picture's, and returns [blur radii], flares.
  const looks = {
    chrome(list, p, bg) {
      for (const { part, u, glow } of list) {
        const c = rgb(part.colour), m = max(...c, 0.3);
        u.tone.value.set(...c.map((v) => v / m));
        u.tint.value = p.tint / 100;
        u.horizon.value = 0.489 - (min(75, max(25, part.look?.horizon ?? p.horizon)) - 50) * 0.006;
        glow.material.uniforms.c.value.set(...c);
      }
      const u = compose.uniforms;
      u.page.value.set(...rgb(bg).map((v) => v * 0.8)); u.backdrop.value.set(0, 0, 0, 0); u.gain.value.set(0.17, 0.26); u.shadow.value = 0.5; u.star.value = 1;
      // the brightest point: where the surface faces the light
      const best = ({ rings, round: r }) => { let top = null; for (const v of rings[0]) { const s = v[5] * 0.75 - v[4] * 0.35 + (v[1] - v[0]) * 1e-5; if (!top || s > top[0]) top = [s, v[0] + v[2] * r * 0.06, v[1] + v[3] * r * 0.06]; } return [top.slice(1)]; };
      return [[6, 20], flaresFor(list, p.glints, 280, best, (v) => 65 + 75 * v)];
    },
    synth(list, p) {
      const own = p.own / 100, W = [1, 1, 1], page = p.across === 'Whole page';
      const whole = [min(...list.map((i) => i.tall[0])), max(...list.map((i) => i.tall[1]))], light = rgb(p.glow);
      for (const it of list) {
        const { part, u, su, glow } = it, look = part.look ?? {}, q = rgb(part.colour);
        const colours = look.preset && SYNTH_PRESETS[look.preset] ? SYNTH_PRESETS[look.preset] : p, keep = look.preset ? 0 : own;
        const dark = mix(q, [0.06, 0.02, 0.12], 0.9);
        const mine = [mix(q, [0.05, 0.02, 0.2], 0.5), q, mix(q, W, 0.86), dark, mix(q, [0.25, 0, 0.25], 0.55), q, mix(q, W, 0.78), mix(q, W, 0.72), mix(q, [0.2, 0, 0.3], 0.5)];
        SHAPE_COLOURS.slice(0, 9).forEach((k, i) => u.c.value[i].set(...mix(rgb(colours[k]), mine[i], keep)));
        // a shape with a horizon of its own leaves the page-wide one
        const alone = !page || look.horizon != null;
        u.box.value.set(...(alone ? it.tall : whole)); u.seed.value = alone ? it.seed : 3;
        u.horizon.value = (look.horizon ?? p.horizon) / 100; u.wave.value = (look.wave ?? p.wave) / 55;
        u.ridge2.value = p.ridge2 / 100; u.grain.value = p.grain / 100;
        if (su) { su.c.value[0].set(...mix(rgb(colours.side), mix(q, [0.3, 0, 0.5], 0.45), keep)); su.c.value[1].set(...mix(rgb(colours.sideDark), dark, keep)); su.grain.value = p.grain / 100; }
        glow.material.uniforms.c.value.set(...mix(light, q, own));
      }
      const u = compose.uniforms, g = p.glowing / 100;
      u.page.value.set(...rgb(p.page)); u.backdrop.value.set(...light, 0.34 * g); u.gain.value.set(0.7 * g, 0.6 * g); u.shadow.value = 0; u.star.value = 0; u.flareColour.value.set(...rgb(p.flare));
      // on outlines facing up and to the left
      const spots = ({ rings }) => rings.map((r) => { let top = null; for (const v of r) { const s = -v[4] * 0.62 + v[5] * 0.78 + rnd(v[0], v[1]) * 0.55; if (!top || s > top[0]) top = [s, v[0], v[1]]; } return top?.slice(1); }).filter(Boolean);
      return [[7, 26, 15], flaresFor(list, p.flares, 130, spots, (v) => (48 + 110 * v * v) * p.flareSize / 100)];
    },
  };

  looks.enamel = ([{ shared, under }, ...cells], p, bg) => {
    METALS[p.metal].forEach((c, i) => shared.metal.value[i].set(...rgb(c)));
    shared.gloss.value = p.gloss / 70;
    const fired = (c) => rgb(c).map((v) => v * 0.94 + 0.02);
    under.value.set(...fired(bg));
    for (const { part, tone } of cells) tone.value.set(...fired(part.colour));
    const u = compose.uniforms;
    u.page.value.set(0.9, 0.885, 0.855); u.backdrop.value.set(0, 0, 0, 0); u.gain.value.set(0, 0); u.shadow.value = 0.5; u.star.value = 1;
    return [[7, 20], []];
  };

  return {
    lost: () => gl.getContext().isContextLost(),
    dispose() { clearOut(); gl.dispose(); gl.forceContextLoss(); },
    paint({ parts, bg, id, p, w, ht, y0 = 0, y1 = ht, transparent = false }) {
      const u = max(w, ht) / LONG, list = build(parts, id, p, [w / 2 / u, ht / 2 / u]), rows = y1 - y0, pixels = new Uint8ClampedArray(w * rows * 4);
      const [radii, flares] = looks[id](list, p, bg);

      // the glow pictures cover the whole page, however large the image
      view.value.set(0, 0, LONG / 2, LONG / 2);
      gl.setRenderTarget(flat); gl.clear(); gl.render(base, camera);
      radii.forEach((r, i) => blur(flat, pass, halos[i], r * FIELD / LONG));
      compose.uniforms.clear.value = transparent ? 1 : 0;

      const half = TILE / 2 / u, tile = new Uint8Array(TILE * TILE * 4);
      for (let ty = 0; ty < ceil(rows / TILE); ty++) for (let tx = 0; tx < ceil(w / TILE); tx++) {
        const px = tx * TILE, py = ty * TILE, cx = (px + TILE / 2 - w / 2) / u, cy = (ht / 2 - y0 - py - TILE / 2) / u;
        view.value.set(cx, cy, half, half);
        for (const { box: [a, b, c, d], meshes } of list) { const on = a < cx + half && c > cx - half && b < cy + half && d > cy - half; for (const m of meshes) m.visible = on; }
        gl.setRenderTarget(lit); gl.clear(); gl.render(scene, camera);
        const close = flares.filter(([x, y, R]) => x + R * 2 > cx - half && x - R * 2 < cx + half && y + R * 2 > cy - half && y - R * 2 < cy + half);
        compose.uniforms.count.value = close.length;
        close.forEach((f, i) => compose.uniforms.flares.value[i].set(...f));
        full(compose, out);
        const W = min(TILE, w - px), H = min(TILE, rows - py);
        gl.readRenderTargetPixels(out, 0, 0, W, H, tile);
        for (let y = 0; y < H; y++) pixels.set(tile.subarray(y * W * 4, (y + 1) * W * 4), ((py + y) * w + px) * 4);
      }
      gl.setRenderTarget(null);
      if (gl.getContext().isContextLost()) throw new Error('the graphics card stopped responding');
      return pixels;
    },
  };
}
