import { useEffect, useRef, useState } from 'react';
import { mergeBlocks } from '../workers/mergeClient';

// The design's shapes joined by colour, kept up to date in a worker. One
// merge runs at a time; changes made meanwhile are picked up when it ends.
// Returns { blocks, colourCtx, ids, groups } — what it was made from, so the
// canvas can tell whether it's still current — or null.
export function useMergedShapes(blocks, colourCtx, enabled) {
  const [merged, setMerged] = useState(null);
  const wanted = useRef(null);
  const running = useRef(false);

  useEffect(() => {
    wanted.current = enabled ? { blocks, colourCtx } : null;
    if (!enabled || running.current) return;
    const run = async () => {
      running.current = true;
      try {
        for (let job = wanted.current, done = null; job && job !== done; job = wanted.current) {
          const result = await mergeBlocks(job.blocks, job.colourCtx);
          done = job;
          if (wanted.current) setMerged(result && { ...result, ...job });
          if (wanted.current === job) break;
        }
      } finally {
        running.current = false;
      }
    };
    run();
  }, [blocks, colourCtx, enabled]);
  useEffect(() => () => { wanted.current = null; }, []);

  return enabled ? merged : null;
}
