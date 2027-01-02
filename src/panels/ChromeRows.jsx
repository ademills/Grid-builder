import { useMemo } from 'react';
import { useDocField } from '../store/useDocField';
import { useDocSettings, useEditor } from '../editor/EditorContext';
import { by } from '../treatments/engine';
import { SYNTH_PRESETS } from '../treatments/synthColours';
import { paramsFor } from '../effects/effectDefs';
import styles from './Panel.module.css';

const MIXED = Symbol('mixed');
const common = (blocks, get) => { const first = get(blocks[0]); return blocks.every(b => get(b) === first) ? first : MIXED; };

// With one of the chromes on (Treatments panel), settings the selected shapes
// can have of their own. Touching shapes in one colour are one piece of
// chrome, so they share them. `then` heads the settings that follow, if any.
export function ChromeRows({ then }) {
  const { selectionActions, selectedIds } = useEditor();
  const [placedBlocks] = useDocField('placedBlocks');
  const blocks = useMemo(() => placedBlocks.filter(b => selectedIds.has(b.id) && (!b.type || b.type === 'vector')), [placedBlocks, selectedIds]);
  const [fx] = useDocSettings('effects');
  const id = fx?.slots?.S;
  if ((id !== 'chrome' && id !== 'synth') || !blocks.length) return null;
  const doc = paramsFor(id, fx.params?.[id]), set = selectionActions.setChrome;
  const reset = (key) => blocks.some(b => b.chrome?.[key] !== undefined) && (
    <button className={styles.addQuickBtn} onClick={() => set({ [key]: undefined })} title="Follow the Treatments panel again">Reset</button>
  );
  const slider = (key) => {
    const [, label, min, max] = by[id].p.find(p => p[0] === key);
    const v = common(blocks, b => b.chrome?.[key] ?? doc[key]);
    return (
      <div className={styles.formRow} title="For these shapes only. Shapes joined to them share it.">
        <span className={styles.label}>{label}</span>
        <div className={styles.sliderRow}>
          <input type="range" className={styles.slider} min={min} max={max} step={1} value={v === MIXED ? doc[key] : v} aria-label={label}
            onChange={e => set({ [key]: +e.target.value }, { coalesce: true })} />
          <span className={styles.sliderVal}>{v === MIXED ? 'Mixed' : v}</span>
          {reset(key)}
        </div>
      </div>
    );
  };
  const preset = common(blocks, b => b.chrome?.preset ?? '');
  return (
    <>
      <div className={styles.subHeading}>{by[id].n}: {blocks.length === 1 ? 'selected shape' : `${blocks.length} selected shapes`}</div>
      {slider('horizon')}
      {id === 'synth' && slider('wave')}
      {id === 'synth' && (
        <div className={styles.formRow}>
          <span className={styles.label}>Colours</span>
          <select className={styles.select} value={preset === MIXED ? '-' : preset} aria-label="Colours" onChange={e => set({ preset: e.target.value || undefined })}>
            {preset === MIXED && <option value="-" disabled>Mixed</option>}
            <option value="">Document</option>
            {Object.keys(SYNTH_PRESETS).map(k => <option key={k} value={k}>{k}</option>)}
          </select>
        </div>
      )}
      {then && <div className={styles.subHeading}>{then}</div>}
    </>
  );
}
