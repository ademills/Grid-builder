import { useDocSettings } from '../../editor/EditorContext';
import { Segmented, Toggle } from '../../panels/controls';
import { SettingsForm } from '../../panels/schema';
import { PLATE_ASPECTS, plateCells, ANGULAR_FILLS } from './settings';
import { MASK_SOURCES, layerMaskSettings } from './masks';
import styles from '../../panels/Panel.module.css';
import { GEOMETRIC_SHAPES, shapeLabel } from '../../utils/linework/shapeClip';

// Custom rows for the Linework settings schemas (schema.js). Each takes
// { values, set, ctx } — the layer (or document settings) being edited.

const pct = v => `${Math.round(v * 100)}%`;
const cells = v => `${+v.toFixed(2)}`;

function Row({ label, children, title }) {
  return (
    <div className={styles.formRow} title={title}>
      <span className={styles.label}>{label}</span>
      {children}
    </div>
  );
}

function Slider({ label, value, min, max, step, onChange, format = v => v, title }) {
  return (
    <Row label={label} title={title}>
      <div className={styles.sliderRow}>
        <input type="range" className={styles.slider} min={min} max={max} step={step} value={value}
          onChange={e => onChange(+e.target.value)} />
        <span className={styles.sliderVal}>{format(value)}</span>
      </div>
    </Row>
  );
}

// A plate's shape and size: equal sides, a width × height in grid cells, or
// an aspect ratio with its long side in cells. Switching keeps the plate's
// current dimensions as near as the new way allows.
export function PlateSize({ values: L, set, ctx }) {
  const { maxCells, grid } = ctx;
  const sizing = L.sizing ?? 'equal';
  const [w, h] = plateCells(L, grid);
  const half = v => Math.max(0.5, Math.round(v * 2) / 2);
  const setSizing = (v) => {
    if (v === 'cells') set({ sizing: v, w: half(w), h: half(h) });
    else set({ sizing: v, size: Math.max(w, h) });
  };
  const equal = Math.abs(w - h) < 1e-6;
  return (
    <>
      {/* A shape plate (Plates from SVG) keeps to its SVG shape. Circle,
          hexagon, octagon, triangle and the geometric shapes fill the
          plate's box, cut out exactly. */}
      {!L.shapeClip?.rings?.length && (
        <Row label="Shape">
          <select className={styles.select} value={L.shape ?? 'square'} onChange={e => set({ shape: e.target.value })}>
            {[
              ['square', equal ? 'Square' : 'Upright'], ['diamond', 'Diamond'], ['circle', equal ? 'Circle' : 'Ellipse'],
              ['hexagon', 'Hexagon'], ['octagon', 'Octagon'], ['triangle', 'Triangle'],
            ].map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            <optgroup label="Geometric">
              {GEOMETRIC_SHAPES.map(key => <option key={key} value={key}>{shapeLabel(key)}</option>)}
            </optgroup>
          </select>
        </Row>
      )}
      <Row label="Sides" title="Equal sides, a width and height in grid cells, or an aspect ratio">
        <Segmented value={sizing} onChange={setSizing} options={[
          { key: 'equal', label: 'Equal' }, { key: 'cells', label: 'Grid cells' }, { key: 'ratio', label: 'Ratio' },
        ]} />
      </Row>
      {sizing === 'equal' && (
        <Slider label="Size" value={L.size} min={0.5} max={maxCells} step={0.1} format={cells} onChange={v => set({ size: v })} title="Plate size, in grid cells" />
      )}
      {sizing === 'cells' && (
        <>
          <Slider label="Width" value={w} min={0.5} max={maxCells} step={0.5} format={cells} onChange={v => set({ w: v })} title="Plate width, in grid cells" />
          <Slider label="Height" value={h} min={0.5} max={maxCells} step={0.5} format={cells} onChange={v => set({ h: v })} title="Plate height, in grid cells" />
        </>
      )}
      {sizing === 'ratio' && (
        <>
          <Row label="Ratio">
            <select className={styles.select} value={L.aspect ?? '3:2'} onChange={e => set({ aspect: e.target.value })}>
              {PLATE_ASPECTS.map(a => <option key={a.key} value={a.key}>{a.label}</option>)}
            </select>
          </Row>
          <Row label="Orientation">
            <Segmented value={L.portrait ? 'portrait' : 'landscape'} onChange={v => set({ portrait: v === 'portrait' })} options={[
              { key: 'landscape', label: 'Landscape' }, { key: 'portrait', label: 'Portrait' },
            ]} />
          </Row>
          <Slider label="Long side" value={L.size} min={0.5} max={maxCells} step={0.1} format={cells} onChange={v => set({ size: v })}
            title={`Plate is ${cells(w)} × ${cells(h)} cells`} />
        </>
      )}
    </>
  );
}

export function DiamondNote({ ctx }) {
  return <div className={styles.gridNote}>Diamond: {ctx.diamondCells} × {ctx.diamondCells} cells, from the columns above.</div>;
}

// Changes to the layer's own settings for its current mask, starting from
// `current` (what it uses now, maybe still the document's).
const setLayerMask = (L, set, current) => changes => set({
  maskSettings: { ...L.maskSettings, [L.mask]: { ...current, ...changes } },
});

// The "word" mask's settings, this layer's own.
export function MaskWord({ values: L, set, ctx }) {
  const word = layerMaskSettings(L, ctx.word);
  const setWord = setLayerMask(L, set, word);
  return (
    <>
      <Row label="Word">
        <input type="text" className={styles.numberInput} style={{ flex: 1 }} placeholder="Type a word…"
          value={word.text} onChange={e => setWord({ text: e.target.value })} />
      </Row>
      <Slider label="Letter size" value={word.letterSize} min={0.2} max={1} step={0.05} format={pct} onChange={v => setWord({ letterSize: v })} />
      <Row label="Layout">
        <Segmented value={word.layout} onChange={v => setWord({ layout: v })} options={[
          { key: 'line', label: 'Line' }, { key: 'scatter', label: 'Scattered' },
        ]} />
      </Row>
      {word.layout === 'scatter' && (
        <>
          <Row label="Random size"><Toggle value={word.randomSize} onChange={v => setWord({ randomSize: v })} /></Row>
          <Row label="Random placement"><Toggle value={word.randomPlacement} onChange={v => setWord({ randomPlacement: v })} /></Row>
          <Row label="Alignment">
            <Segmented value={word.align} onChange={v => setWord({ align: v })} options={[
              { key: 'left', label: 'Left' }, { key: 'center', label: 'Centre' }, { key: 'right', label: 'Right' },
            ]} />
          </Row>
        </>
      )}
    </>
  );
}

// A mask fill's settings, this layer's own (they start from Grid Pattern's
// fill of that name).
export function MaskFillSettings({ values, set }) {
  const fill = MASK_SOURCES.find(m => m.id === values.mask)?.fill;
  if (!fill) return null;
  return (
    <>
      {fill.image === 'required' && (
        <div className={styles.gridNote}>Needs Image colour mode with an image loaded (Colour panel).</div>
      )}
      {fill.schema && <FillSettings fill={fill} L={values} set={set} />}
    </>
  );
}

function FillSettings({ fill, L, set }) {
  const [docSettings] = useDocSettings(fill.settingsKey);
  const settings = layerMaskSettings(L, docSettings);
  return settings ? (
    <>
      <div className={styles.gridNote}>{fill.label} settings for this layer only.</div>
      <SettingsForm schema={fill.schema} values={settings} set={setLayerMask(L, set, settings)} />
    </>
  ) : null;
}

// How often each of the layer's fills is picked (Random placement): even
// unless changed, 0 leaving it out.
export function FillWeights({ values: L, set }) {
  const weights = L.fillWeights ?? {};
  return (
    <>
      {ANGULAR_FILLS.filter(([k]) => L.fills?.includes(k)).map(([k, label]) => (
        <Slider key={k} label={label} value={weights[k] ?? 1} min={0} max={1} step={0.05} format={pct}
          title={`How often ${label} is picked`} onChange={v => set({ fillWeights: { ...weights, [k]: v } })} />
      ))}
    </>
  );
}

// Which layer the panel edits (the control bar has its own picker).
export function EditLayer({ values: L, ctx }) {
  return (
    <Row label="Editing" title="Add, remove and reorder plates in the Layers panel">
      <select className={styles.select} value={L.id} onChange={e => ctx.setEditLayer(e.target.value)}>
        {[...ctx.layers].reverse().map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
      </select>
    </Row>
  );
}
