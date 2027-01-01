import { useEffect, useMemo, useRef, useState } from 'react';
import { effectsActive, stackOf } from '../effects/effectDefs';
import { createLiveTreatment, previewSide } from '../treatments/liveTreatment';

// The last picture of each document, so switching tabs doesn't show the
// artwork untreated while it's redrawn.
const KEEP = 4;
const pictures = new Map(); // docId → canvas
function remember(docId, image) {
  pictures.delete(docId);
  if (!image) return;
  pictures.set(docId, image);
  if (pictures.size > KEEP) pictures.delete(pictures.keys().next().value);
}

// Treatments shown live on the canvas. `source()` makes the artwork's export
// SVG and changes whenever the artwork does. Returns { on, image, busy,
// error, matches, unsupported }: `image` is the picture to draw in place of
// the artwork (null until the first one is ready).
// `scale` is the canvas zoom: zooming in redraws it sharper, up to a limit.
export function useLiveTreatment({ docId, effects, source, workArea, scale, background, enabled }) {
  const on = enabled && effectsActive(effects) && effects.preview;
  const [state, setState] = useState(() => ({ image: pictures.get(docId) ?? null, busy: false, error: null, matches: false, unsupported: [] }));
  const live = useRef(null);

  useEffect(() => {
    const l = createLiveTreatment((changes) => {
      if (changes.image) remember(docId, changes.image);
      setState(s => ({ ...s, ...changes }));
    });
    live.current = l;
    return () => l.dispose();
  }, [docId]);

  // Only what changes the picture: not `preview`, or another treatment's settings.
  const key = JSON.stringify(stackOf(effects));
  const hide = !!effects?.hideMatches;
  const side = previewSide(workArea, scale * (window.devicePixelRatio || 1));
  useEffect(() => {
    live.current.update(on ? { source, workArea, side, background, hide, key, stack: JSON.parse(key) } : null);
  }, [docId, on, source, workArea, side, background, hide, key]);

  // With every treatment off the picture is done with.
  const none = key === '[]';
  useEffect(() => {
    if (!none) return;
    remember(docId, null);
    Promise.resolve().then(() => setState(s => (s.image ? { ...s, image: null } : s)));
  }, [docId, none]);

  return useMemo(() => ({ ...state, on, image: on ? state.image : null }), [state, on]);
}
