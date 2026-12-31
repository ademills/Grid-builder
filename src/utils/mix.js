// How much of a design each colour, shape set or shape takes.
//
// A mix is { id: percent } holding only what was set by hand; everything else
// shares what's left evenly. So an empty mix is an even one, and setting one
// share never moves another that was set (unless they'd pass 100% together).
//
// Document settings:
//   colourMix — { swatchId: percent of the painted area }, for Random colours
//   shapeMix  — { sets: { set name: percent of the shapes' area },
//                 shapes: { assetId: percent of its set } }

const clamp = (v) => Math.min(100, Math.max(0, +v || 0));
const tidy = (v) => Math.round(v * 10) / 10;

export const isSet = (mix, id) => mix?.[id] != null;
export const isEven = (mix, ids) => !ids.some(id => isSet(mix, id));

// Each id's share, 0–1, adding up to 1.
export function shares(mix, ids) {
  const set = ids.map(id => (isSet(mix, id) ? clamp(mix[id]) : null));
  const total = set.reduce((n, v) => n + (v ?? 0), 0);
  const loose = set.filter(v => v == null).length;
  const each = loose ? Math.max(0, 100 - total) / loose : 0;
  const all = total + each * loose;
  return set.map(v => (all > 0 ? (v ?? each) / all : 1 / ids.length));
}

// The mix with one share set. The others set by hand give way only when
// there isn't room, or when nothing is left over to take up the slack.
export function setShare(mix, ids, id, percent) {
  const value = tidy(clamp(percent)), next = { ...mix, [id]: value };
  const others = ids.filter(o => o !== id), set = others.filter(o => isSet(mix, o));
  const total = set.reduce((n, o) => n + clamp(mix[o]), 0), room = 100 - value;
  if (set.length === others.length ? total !== room : total > room) {
    for (const o of set) {
      if (total) next[o] = tidy((clamp(mix[o]) * room) / total);
      else delete next[o];
    }
  }
  return next;
}

export function clearShare(mix, ids) {
  const next = { ...mix };
  for (const id of ids) delete next[id];
  return next;
}

// The index `r` (0–1) falls on, given shares that add up to 1.
export function pickShare(list, r) {
  let sum = 0, last = 0;
  for (let i = 0; i < list.length; i++) {
    if (!list[i]) continue;
    sum += list[i];
    last = i;
    if (r < sum) return i;
  }
  return last;
}

// ── Shapes ───────────────────────────────────────────────────────────────────

export const setOf = (asset) => asset.theme ?? 'My shapes';

// The sets among `assets`, in order: [[set, assets]].
export function setsOf(assets) {
  const sets = new Map();
  for (const a of assets) {
    if (!sets.has(setOf(a))) sets.set(setOf(a), []);
    sets.get(setOf(a)).push(a);
  }
  return [...sets];
}

// The shapes a fill picks from, each with `weight` (its share of the area)
// and `set`. Shapes at 0% are left out. One even set comes back as it was:
// there's nothing to weigh.
export function weighAssets(assets, shapeMix) {
  const sets = setsOf(assets);
  if (sets.length < 2 && isEven(shapeMix?.shapes, assets.map(a => a.id))) return assets;
  const ofSet = shares(shapeMix?.sets, sets.map(([name]) => name));
  const out = sets.flatMap(([set, list], i) => {
    const own = shares(shapeMix?.shapes, list.map(a => a.id));
    return list.map((a, n) => ({ ...a, set, weight: ofSet[i] * own[n] }));
  });
  return out.filter(a => a.weight > 0);
}

export const isWeighted = (assets) => !!assets?.length && assets[0].weight != null;

// A random shape: by weight where there are weights, else any. Bigger shapes
// are picked less often for the same weight, as each covers more.
export function pickAsset(assets, r) {
  if (!isWeighted(assets)) return assets[Math.floor(r * assets.length)];
  const by = assets.map(a => a.weight / (a.cols * a.rows)), total = by.reduce((n, w) => n + w, 0);
  return assets[pickShare(by.map(w => w / total), r)];
}
