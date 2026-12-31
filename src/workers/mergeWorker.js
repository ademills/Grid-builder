// Joins a design's shapes off the main thread (shapes/merge.js).
import { mergeShapes, outerEdge } from '../shapes/merge';

self.onmessage = ({ data: { id, shapes, boxes } }) => {
  try {
    self.postMessage({ id, groups: mergeShapes(shapes), edge: outerEdge(boxes) });
  } catch (err) {
    self.postMessage({ id, error: String(err?.message ?? err) });
  }
};
