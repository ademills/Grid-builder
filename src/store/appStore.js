import { create } from 'zustand';

const RECENT_KEY = 'mps-recent-files';
const RECENT_LIMIT = 12;

function loadRecent() {
  try { return JSON.parse(localStorage.getItem(RECENT_KEY) || '[]'); }
  catch { return []; }
}

function saveRecent(list) {
  try { localStorage.setItem(RECENT_KEY, JSON.stringify(list)); } catch { /* storage full or blocked */ }
}

const DOCK_KEY = 'mps-dock';
const VIEW_KEY = 'mps-view';
const RECENT_COLOURS_KEY = 'mps-recent-colours';
const RECENT_COLOURS_LIMIT = 10;

function loadJson(key, fallback) {
  try { return { ...fallback, ...JSON.parse(localStorage.getItem(key) || '{}') }; }
  catch { return fallback; }
}

function saveJson(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage full or blocked */ }
}

// View options shared by every document, like Illustrator's View menu.
// pasteboard: the area round the artboard, a key of PASTEBOARDS.
const DEFAULT_VIEW = { overlays: [], showRulers: false, showGuides: true, showGrid: true, wheelZooms: false, pasteboard: 'dark' };
export const PASTEBOARDS = { dark: '#232228', grey: '#4a4950', light: '#d6d5da' }; // brand-tinted neutrals
// Presentation Mode backgrounds, cycled with B / ← →.
export const PRESENT_BACKGROUNDS = ['#000000', '#141318', '#4a4950', '#ececec', '#ffffff'];

function loadDock() {
  try { const { width = 300, groups = {} } = JSON.parse(localStorage.getItem(DOCK_KEY) || '{}'); return { width, groups }; }
  catch { return { width: 300, groups: {} }; }
}

function saveDock(dock) {
  try { localStorage.setItem(DOCK_KEY, JSON.stringify(dock)); } catch { /* storage full or blocked */ }
}

// App-level (not per-document) state: the active tool, recent files, dock
// layout, and the command bridge the menu bar / shortcuts use to reach the
// active editor.
export const useAppStore = create((set, get) => ({
  // Panel dock: width plus, per group id, { tab, collapsed }. Shared by all
  // documents (like Illustrator's workspace), persisted between sessions.
  dock: loadDock(),
  updateDockGroup(groupId, changes) {
    const dock = get().dock;
    const next = { ...dock, groups: { ...dock.groups, [groupId]: { ...dock.groups[groupId], ...changes } } };
    saveDock(next);
    set({ dock: next });
  },
  // Bring a panel to the front of its group and expand the group.
  // In the inspector layout, rail panels open as a flyout instead.
  showDockTab(groupId, tab) {
    get().updateDockGroup(groupId, { tab, collapsed: false });
    set({ flyout: tab });
  },
  // Ctrl+K command palette.
  paletteOpen: false,
  setPaletteOpen(paletteOpen) { set({ paletteOpen }); },
  // Panel id open in the inspector's flyout, or null.
  flyout: null,
  setFlyout(flyout) { set({ flyout }); },
  setDockWidth(width) {
    const next = { ...get().dock, width: Math.round(Math.min(520, Math.max(240, width))) };
    saveDock(next);
    set({ dock: next });
  },

  resetDock() {
    const next = { width: 300, groups: {} };
    saveDock(next);
    set({ dock: next });
  },

  // View menu state (persisted). overlays: composition guides shown on the
  // artboard — ids from components/Overlays.jsx.
  ...loadJson(VIEW_KEY, DEFAULT_VIEW),
  setViewOption(changes) {
    set(changes);
    const s = get();
    saveJson(VIEW_KEY, { overlays: s.overlays, showRulers: s.showRulers, showGuides: s.showGuides, showGrid: s.showGrid, wheelZooms: s.wheelZooms, pasteboard: s.pasteboard });
  },
  setOverlays: (overlays) => get().setViewOption({ overlays }),
  toggleOverlay(id) {
    const list = get().overlays;
    get().setViewOption({ overlays: list.includes(id) ? list.filter(o => o !== id) : [...list, id] });
  },
  setShowRulers: (showRulers) => get().setViewOption({ showRulers }),
  setShowGuides: (showGuides) => get().setViewOption({ showGuides }),
  setShowGrid: (showGrid) => get().setViewOption({ showGrid }),

  // View › Outline (Ctrl+Y): shapes drawn as hairline paths, no fills. Not
  // saved, as in Illustrator, so the app never opens looking broken.
  outlineView: false,
  setOutlineView: (outlineView) => set({ outlineView }),
  // View › Presentation Mode (F): every panel hidden, the artboard fitted on
  // a plain background (presentBg, an index into PRESENT_BACKGROUNDS).
  presenting: false,
  presentBg: 0,
  setPresenting: (presenting) => set({ presenting }),
  cyclePresentBg: (by = 1) => set(s => ({ presentBg: (s.presentBg + by + PRESENT_BACKGROUNDS.length) % PRESENT_BACKGROUNDS.length })),

  // Copied shapes, shared by every document so they can be pasted into
  // another tab: { blocks } with positions relative to the copied group's
  // top-left cell.
  clipboard: null,
  setClipboard: (clipboard) => set({ clipboard }),

  // The grid cell and colour under the pointer, for the Info panel.
  cursor: null,
  setCursor: (cursor) => set({ cursor }),

  activeTool: 'select',
  setActiveTool: (activeTool) => set({ activeTool }),
  // A tool held temporarily (Space → Hand) that wins over activeTool.
  toolOverride: null,
  setToolOverride: (toolOverride) => set({ toolOverride }),

  // Options for the tools, shown in the control bar.
  //   paintHex     — Paint Bucket colour (set by the Eyedropper or a swatch)
  //   bucketScope  — 'part' paints the clicked part; 'colour' every part of that colour in the shape
  //   wandMatch    — 'colour' | 'shape' | 'size'
  //   wandAdd      — add to the selection instead of replacing it
  //   stampAsset   — asset id to stamp, or 'random' (from the enabled shapes)
  //   symmetry     — live symmetry for Stamp / Eraser / Bucket (utils/symmetry.js)
  //   moveDrop     — Move tool onto occupied cells: 'replace' | 'swap'
  //   brushSize    — Stamp / Eraser size in cells, 1–6 (utils/brush.js); [ and ] change it
  //   brushShape   — Eraser patch: 'square' | 'round'
  toolOptions: { paintHex: '#4d34d3', bucketScope: 'part', wandMatch: 'colour', wandAdd: false, stampAsset: 'random', symmetry: 'none', moveDrop: 'replace', brushSize: 1, brushShape: 'square', selectMode: 'line' },
  setToolOption: (changes) => set({ toolOptions: { ...get().toolOptions, ...changes } }),

  // Colours recently picked with the Eyedropper or painted with, newest
  // first (persisted).
  recentColours: loadJson(RECENT_COLOURS_KEY, { list: [] }).list,
  addRecentColour(hex) {
    const h = hex.toLowerCase();
    const list = [h, ...get().recentColours.filter(c => c !== h)].slice(0, RECENT_COLOURS_LIMIT);
    saveJson(RECENT_COLOURS_KEY, { list });
    set({ recentColours: list });
  },

  // { path, name, mode, thumbnail, openedAt }[] — newest first
  recentFiles: loadRecent(),
  addRecentFile(entry) {
    const list = [
      { ...entry, openedAt: Date.now() },
      ...get().recentFiles.filter(r => r.path !== entry.path),
    ].slice(0, RECENT_LIMIT);
    saveRecent(list);
    set({ recentFiles: list });
  },
  removeRecentFile(path) {
    const list = get().recentFiles.filter(r => r.path !== path);
    saveRecent(list);
    set({ recentFiles: list });
  },

  // The mounted editor registers its commands here (undo, zoom, export…)
  // plus a small status summary for the status bar.
  editorCommands: null,
  editorStatus: null,
  setEditorBridge: (editorCommands, editorStatus) => set({ editorCommands, editorStatus }),

  // SVG files waiting in the Import Shape dialog: [{ id, name, text }].
  shapeImport: null,
  setShapeImport: (shapeImport) => set({ shapeImport }),

  // Modal prompt shown by the shell: { kind, ...data, resolve }.
  prompt: null,
  ask(kind, data = {}) {
    return new Promise(resolve => set({ prompt: { kind, ...data, resolve } }));
  },
  answer(value) {
    const p = get().prompt;
    set({ prompt: null });
    p?.resolve(value);
  },

  // A long-running job (e.g. 'Filling…'), shown in the status bar.
  busy: null,
  setBusy: (busy) => set({ busy }),

  // Transient one-line message in the status bar (e.g. "Saved").
  toast: null,
  showToast(message) {
    const toast = { message, at: Date.now() };
    set({ toast });
    setTimeout(() => { if (get().toast === toast) set({ toast: null }); }, 2600);
  },
}));
