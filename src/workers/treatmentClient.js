// Main-thread side of treatmentWorker.js. One drawing at a time; cancel()
// stops the worker mid-drawing, as the engine can't be interrupted. The
// graphics card's own are quick and slow to start up, so those are left to
// finish and their picture is ignored.
import { needsOutlines } from '../treatments/engine';

export function createTreatmentWorker() {
  let worker = null;
  let sent = null;   // the map the worker holds
  let job = null;    // { id, resolve, reject, onStep, quick }
  let nextId = 0;

  const stop = () => { worker?.terminate(); worker = null; sent = null; };
  const settle = (how, value) => { const j = job; job = null; j?.[how](value); };

  const spawn = () => {
    worker = new Worker(new URL('./treatmentWorker.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => {
      if (data.id !== job?.id) return;
      if (data.step != null) { job.onStep?.(data.step); return; }
      if (data.error) settle('reject', new Error(data.error));
      else settle('resolve', data);
    };
    worker.onerror = (e) => { stop(); settle('reject', new Error(e.message || 'The treatment worker stopped')); };
  };

  // Stops what's being drawn; its promise resolves to null.
  const cancel = () => { if (job) { if (!job.quick) stop(); settle('resolve', null); } };

  const send = (message, transfer, onStep, quick = false) => {
    cancel();
    if (!worker) spawn();
    const id = ++nextId;
    return new Promise((resolve, reject) => {
      job = { id, resolve, reject, onStep, quick };
      worker.postMessage({ id, ...message }, transfer ?? []);
    });
  };

  return {
    cancel,
    dispose() { cancel(); stop(); },
    // Resolves to { rgba, w, h }, or null if it was cancelled or replaced.
    // onStep(n) is called as the stack's nth treatment starts.
    draw({ map, step = 1, hide, stack, transparent = false, onStep }) {
      cancel();
      const known = worker && sent === map;
      const done = send({ map: known ? undefined : map, step, hide, stack, transparent }, null, onStep, stack.length === 1 && needsOutlines(stack));
      sent = map;
      return done;
    },
    // A large image: look over the whole page (a small map), then draw it in
    // sections. overview resolves to { deep }, what `reach` needs to know; both
    // to null if cancelled.
    overview({ map, hide, stack }) {
      const done = send({ map, hide, stack, whole: true });
      sent = map;
      return done;
    },
    section: ({ part, hide, stack, transparent }) => send({ part, hide, stack, transparent }, [part.data.buffer]),
  };
}
