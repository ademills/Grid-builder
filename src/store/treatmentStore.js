import { create } from 'zustand';
import { cleanStack } from '../effects/effectDefs';

// The user's own treatment presets (Treatments panel), kept between sessions
// and shared by every document.
//
// preset = { id, name, slots, params, createdAt } — never the artwork.

const KEY = 'mps-treatments';

function load() {
  try { return JSON.parse(localStorage.getItem(KEY) || '[]').map(p => ({ ...p, ...cleanStack(p) })); } catch { return []; }
}

export const useTreatmentStore = create((set, get) => {
  const save = (presets) => {
    set({ presets });
    try {
      localStorage.setItem(KEY, JSON.stringify(presets));
    } catch {
      console.warn('Could not save treatment presets: storage is full');
    }
  };
  return {
    presets: load(),
    addPreset(name, { slots, params }) {
      const p = { id: crypto.randomUUID(), createdAt: Date.now(), name, slots, params };
      save([...get().presets, p]);
      return p;
    },
    renamePreset(id, name) { save(get().presets.map(p => (p.id === id ? { ...p, name } : p))); },
    deletePreset(id) { save(get().presets.filter(p => p.id !== id)); },
  };
});
