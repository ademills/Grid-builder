import { Fragment, useRef, useState } from 'react';
import { useDocSettings, useEditor } from '../editor/EditorContext';
import { SLOTS, STARTERS, effectsActive, paramsFor, presetOf, withPreset } from '../effects/effectDefs';
import { FX, by } from '../treatments/engine';
import { SYNTH_PRESETS } from '../treatments/synthColours';
import { useTreatmentStore } from '../store/treatmentStore';
import { ChromeRows } from './ChromeRows';
import { Section, Toggle } from './controls';
import { SettingsForm } from './schema';
import styles from './Panel.module.css';

const THUMBS = Object.fromEntries(Object.entries(import.meta.glob('../treatments/thumbs/*.webp', { eager: true, import: 'default' }))
  .map(([path, url]) => [path.split('/').pop().replace('.webp', ''), url]));

// The engine's control lists as settings schemas (panels/schema.jsx).
const field = ([key, label, a, b]) => {
  if (a === 'colour') return { key, label, type: 'colour', onChange: v => ({ [key]: v, preset: 'Custom' }) };
  // A set of colours fills in every colour below it.
  if (key === 'preset') return { key, label, type: 'select', options: a.map(o => ({ key: o, label: o })), onChange: v => ({ preset: v, ...SYNTH_PRESETS[v] }) };
  if (!Array.isArray(a)) return { key, label, type: 'slider', min: a, max: b, step: 1 };
  const short = a.length <= 3 && a.join('').length <= 18;
  return { key, label, type: short ? 'segmented' : 'select', options: a.map(o => ({ key: o, label: o })) };
};
const SCHEMAS = Object.fromEntries(FX.map(f => [f.id, [{ id: f.id, fields: f.p.map(field) }]]));

const LEFT_OUT = (u) => (u === 'image' ? 'photos' : u === 'text' ? 'text' : 'gradients and patterns');

function Presets({ fx, setFx }) {
  const own = useTreatmentStore(s => s.presets);
  const { addPreset, renamePreset, deletePreset } = useTreatmentStore.getState();
  const [renaming, setRenaming] = useState(null);
  const thumbOf = (p) => THUMBS[p.thumb ?? SLOTS.map(s => p.slots[s.id]).find(Boolean)];
  const apply = (p) => setFx(withPreset(fx, p));
  const save = () => {
    const name = prompt('Preset name', SLOTS.map(s => by[fx.slots[s.id]]?.n).filter(Boolean).join(' + '));
    if (name?.trim()) addPreset(name.trim(), presetOf(fx));
  };

  return (
    <Section id="treatment-presets" title="Presets">
      <div className={styles.treatmentGrid}>
        {[...STARTERS, ...own].map(p => (
          <div key={p.id} className={styles.presetItem}>
            <button className={styles.treatmentThumb} onClick={() => apply(p)} title={`Apply “${p.name}”`}>
              <img src={thumbOf(p)} alt="" />
            </button>
            {renaming === p.id ? (
              <input className={styles.hexInput} style={{ fontFamily: 'inherit', width: '100%' }} autoFocus defaultValue={p.name}
                onBlur={e => { if (e.target.value.trim()) renamePreset(p.id, e.target.value.trim()); setRenaming(null); }}
                onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') setRenaming(null); }} />
            ) : (
              <span className={styles.presetName} title={p.thumb ? p.name : `${p.name} (double-click to rename)`}
                onDoubleClick={p.thumb ? undefined : () => setRenaming(p.id)}>{p.name}</span>
            )}
            {!p.thumb && (
              <button className={styles.presetDelete} title="Delete preset"
                onClick={() => { if (confirm(`Delete the preset “${p.name}”?`)) deletePreset(p.id); }}>✕</button>
            )}
          </div>
        ))}
      </div>
      <div className={styles.actionBtns} style={{ marginTop: 8 }}>
        <button className={styles.actionBtn} onClick={save} disabled={!effectsActive(fx)} title="Save these treatments and their settings as a preset">
          Save as preset…
        </button>
      </div>
    </Section>
  );
}

function Slot({ slot, fx, setFx }) {
  const chosen = fx.slots[slot.id];
  const controlsRef = useRef(null);
  const choose = (id) => {
    setFx({ slots: { ...fx.slots, [slot.id]: id } });
    // The controls open under the thumbnail, which may be at the panel's foot.
    requestAnimationFrame(() => controlsRef.current?.scrollIntoView({ block: 'nearest' }));
  };
  return (
    <Section id={`treatment-${slot.id}`} title={chosen ? `${slot.label}: ${by[chosen].n}` : slot.label}>
      <div className={styles.treatmentGrid}>
        {[{ id: '', n: 'None' }, ...FX.filter(f => f.slot === slot.id)].map(f => (
          <Fragment key={f.id}>
            <div className={styles.presetItem}>
              <button className={`${styles.treatmentThumb} ${chosen === f.id ? styles.treatmentThumbOn : ''}`}
                onClick={() => choose(f.id)} aria-pressed={chosen === f.id} aria-label={f.n} title={f.n}>
                {f.id ? <img src={THUMBS[f.id]} alt="" /> : <span aria-hidden="true">–</span>}
              </button>
              <span className={styles.presetName}>{f.n}</span>
            </div>
            {/* A full-width row under the chosen one; the grid moves the rest of its row back up beside it. */}
            {f.id && chosen === f.id && (
              <div ref={controlsRef} className={styles.treatmentControls} role="group" aria-label={`${f.n} settings`}>
                <div className={styles.treatmentControlsTitle}>{f.n}</div>
                <ChromeRows then="All shapes" />
                <SettingsForm schema={SCHEMAS[chosen]} values={paramsFor(chosen, fx.params[chosen])}
                  set={changes => setFx({ params: { ...fx.params, [chosen]: { ...paramsFor(chosen, fx.params[chosen]), ...changes } } })} />
              </div>
            )}
          </Fragment>
        ))}
      </div>
    </Section>
  );
}

// Treatments: looks drawn from the artwork's own shapes, one from each slot,
// stacked in slot order. Shown live on the canvas.
export function EffectsPanel() {
  const [fx, setFx] = useDocSettings('effects');
  const { treatment, status } = useEditor();
  if (!fx?.slots) return null;
  const active = effectsActive(fx);
  const leftOut = active ? [...new Set(treatment.unsupported.map(LEFT_OUT))] : [];

  return (
    <div className={styles.sectionContent}>
      <div className={styles.formRow}>
        <span className={styles.label}>Show on canvas</span>
        <Toggle value={fx.preview} onChange={v => setFx({ preview: v })} title="Show the treatments while you work" />
      </div>
      {active && treatment.matches && (
        <div className={styles.formRow} title="Shapes in the background colour are treated as empty space">
          <span className={styles.label}>Ignore shapes that match the background</span>
          <Toggle value={fx.hideMatches} onChange={v => setFx({ hideMatches: v })} />
        </div>
      )}
      <div className={styles.actionBtns}>
        <button className={styles.actionBtn} disabled={!active}
          onClick={() => setFx({ slots: { S: '', P: '', C: '', W: '' } })}>Clear all</button>
        <span className={styles.treatmentStatus} role="status">{treatment.on && treatment.busy ? 'Drawing…' : ''}</span>
      </div>
      {active && !status.hasBlocks && <div className={styles.gridNote}>Treatments show once there are shapes on the canvas.</div>}
      {leftOut.length > 0 && <div className={styles.gridNote}>Treatments leave out {leftOut.join(', ').replace(/, ([^,]*)$/, ' and $1')}.</div>}
      {active && treatment.error && <div className={styles.gridNote}>This couldn’t be drawn: {treatment.error}</div>}

      <Presets fx={fx} setFx={setFx} />
      {SLOTS.map(s => <Slot key={s.id} slot={s} fx={fx} setFx={setFx} />)}
    </div>
  );
}
