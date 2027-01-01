// Every `step`-th pixel of a part map, for drafts while a slider moves. Parts
// keep their numbers, so anything random per part looks the same in both.
export function shrinkMap({ art, id, w, h }, step) {
  const W = Math.max(1, Math.floor(w / step)), H = Math.max(1, Math.floor(h / step)), out = new Uint16Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) out[y * W + x] = id[y * step * w + x * step];
  return { art, id: out, w: W, h: H };
}
