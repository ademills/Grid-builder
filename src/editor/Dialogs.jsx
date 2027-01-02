import { useEffect, useState } from 'react';
import { isTauri } from '../shell/fileIO';
import { DPIS, PAPERS, formatPrinted, highestDpi, printedSize } from '../utils/printSize';

// The desktop app renders PNG/JPEG in Rust, which allows far larger images
// than the browser's canvas (16,384 px a side).
const SCALES = isTauri ? [1, 2, 4, 8, 16] : [1, 2, 4];
const MAX_SIDE = { png: isTauri ? 32768 : 16384, jpeg: 16384 };
import { MAX_TREATED_SIDE } from '../treatments/exportTreatment';
import styles from '../panels/Panel.module.css';

function Dialog({ title, onClose, children, width, stay = false }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);
  return (
    <div className={styles.dialogBackdrop} onMouseDown={e => { if (!stay && e.target === e.currentTarget) onClose(); }}>
      <div className={styles.dialog} style={width ? { width } : undefined} role="dialog" aria-modal="true" aria-label={title}>
        <div className={styles.dialogHeader}>
          <span>{title}</span>
          <button className={styles.dialogClose} onClick={onClose} aria-label="Close">×</button>
        </div>
        {children}
      </div>
    </div>
  );
}

// Shown while a treated image is drawn: job = { title, step, done, cancel }.
export function ExportProgress({ job }) {
  return (
    <Dialog title={job.title} onClose={job.cancel} width={320} stay>
      <div className={styles.sectionContent}>
        <div className={styles.gridInfo} role="status">{job.step}…</div>
        <progress value={job.done} max={1} style={{ width: '100%', accentColor: 'var(--chrome-accent)' }} />
      </div>
      <div className={styles.dialogFooter}>
        <button className={styles.actionBtn} onClick={job.cancel} autoFocus>Cancel</button>
      </div>
    </Dialog>
  );
}

// File → Export As…: format, scale and the options that apply to it.
export function ExportDialog({ onClose, onExport, workArea, hasBackdrop, hasLayout, hasEffects, fullPage, keepsGlow, units, defaultScale = 1 }) {
  const [format, setFormat] = useState('svg');
  const [scale, setScale] = useState(defaultScale);
  const [customWidth, setCustomWidth] = useState(null); // as typed, or null for a scale button
  // v1.18: for screen (scale or px) or for print (paper size and DPI).
  const [print, setPrint] = useState(false);
  const [paper, setPaper] = useState('artboard'); // 'artboard' | 'custom' | a PAPERS key
  const [printUnit, setPrintUnit] = useState(units === 'in' ? 'in' : 'mm');
  const [printWidth, setPrintWidth] = useState(''); // as typed, in printUnit
  const [dpi, setDpi] = useState(300);
  const [transparent, setTransparent] = useState(true);
  const [photoComposite, setPhotoComposite] = useState(false);
  const [jpegQuality, setJpegQuality] = useState(0.92);
  const [wireframeLayer, setWireframeLayer] = useState(false);
  const [svgLayers, setSvgLayers] = useState('colour');
  const [svgReuse, setSvgReuse] = useState(false);
  const [svgPrecision, setSvgPrecision] = useState(3);
  // v1.16: split by ink, and/or hairline outlines for a pen plotter.
  const [separate, setSeparate] = useState('off'); // 'off' | 'files' | 'layers'
  const [regMarks, setRegMarks] = useState(true);
  const [sepBlack, setSepBlack] = useState(false);
  const [plotter, setPlotter] = useState(false);
  const [penWidth, setPenWidth] = useState(0.3); // mm
  const raster = format !== 'svg';
  const px = Math.round(+customWidth);
  const perInch = printUnit === 'in' ? 1 : 25.4;
  const printed = raster && print && workArea ? printedSize(workArea, paper, +printWidth / perInch) : null;
  const validWidth = printed ? printed.width * dpi >= 1 : customWidth == null || px >= 1;
  const outScale = !raster ? 1 : printed ? printed.width * dpi / workArea.width : customWidth != null && validWidth && workArea ? px / workArea.width : scale;
  const treated = hasEffects && raster;
  const maxSide = treated ? MAX_TREATED_SIDE : MAX_SIDE[format];
  const tooLarge = raster && !!workArea && Math.max(workArea.width, workArea.height) * outScale > maxSide;
  // When a print is too big, the best DPI that isn't.
  const betterDpi = printed && tooLarge ? highestDpi(printed, maxSide) : undefined;
  const changePrintUnit = (u) => {
    if (u !== printUnit && +printWidth) setPrintWidth(String(+(u === 'in' ? printWidth / 25.4 : printWidth * 25.4).toFixed(u === 'in' ? 2 : 1)));
    setPrintUnit(u);
  };
  const scales = treated ? [1, 2, 4, 8, 16] : SCALES;
  const canBeTransparent = !treated || !fullPage;

  return (
    <Dialog title="Export As" onClose={onClose}>
      <div className={styles.sectionContent}>
        <div className={styles.formRow}>
          <span className={styles.label}>Format</span>
          <div className={styles.modeToggle}>
            {['svg', 'png', 'jpeg'].map(f => (
              <button key={f}
                className={`${styles.modeBtn} ${format === f ? styles.modeBtnActive : ''}`}
                onClick={() => setFormat(f)}
              >{f.toUpperCase()}</button>
            ))}
          </div>
        </div>

        {raster && workArea && (
          <div className={styles.formRow}>
            <span className={styles.label}>For</span>
            <div className={styles.modeToggle}>
              {[[false, 'Screen', 'Sized in pixels'], [true, 'Print', 'Sized on paper, with its DPI saved in the file']].map(([k, label, title]) => (
                <button key={label} title={title} aria-pressed={print === k}
                  className={`${styles.modeBtn} ${print === k ? styles.modeBtnActive : ''}`}
                  onClick={() => setPrint(k)}
                >{label}</button>
              ))}
            </div>
          </div>
        )}

        {printed && (
          <>
            <label className={styles.formRow} title="Your artwork keeps its proportions and fits inside the paper size">
              <span className={styles.label}>Print size</span>
              <select className={styles.select} value={paper} onChange={e => {
                if (e.target.value === 'custom' && !printWidth) setPrintWidth(String(+(printed.width * perInch).toFixed(printUnit === 'in' ? 2 : 1)));
                setPaper(e.target.value);
              }}>
                <option value="artboard">Artboard size</option>
                {PAPERS.map(p => <option key={p.key} value={p.key}>{p.label}</option>)}
                <option value="custom">Custom width</option>
              </select>
            </label>
            {paper === 'custom' && (
              <div className={styles.formRow}>
                <span className={styles.label}>Width</span>
                <input type="number" className={styles.numberInput} min={1} step="any" aria-label={`Print width (${printUnit})`}
                  value={printWidth} onChange={e => setPrintWidth(e.target.value)} />
                <div className={styles.modeToggle}>
                  {['mm', 'in'].map(u => (
                    <button key={u} className={`${styles.modeBtn} ${printUnit === u ? styles.modeBtnActive : ''}`}
                      onClick={() => changePrintUnit(u)}>{u}</button>
                  ))}
                </div>
              </div>
            )}
            <div className={styles.formRow} title="300 for prints held in the hand; 150 to 200 is usual for posters">
              <span className={styles.label}>DPI</span>
              <div className={styles.modeToggle}>
                {DPIS.map(d => (
                  <button key={d} className={`${styles.modeBtn} ${dpi === d ? styles.modeBtnActive : ''}`}
                    onClick={() => setDpi(d)}>{d}</button>
                ))}
              </div>
            </div>
          </>
        )}

        {raster && !printed && (
          <div className={styles.formRow}>
            <span className={styles.label}>Scale</span>
            <div className={styles.modeToggle}>
              {scales.map(s => (
                <button key={s}
                  className={`${styles.modeBtn} ${customWidth == null && scale === s ? styles.modeBtnActive : ''}`}
                  onClick={() => { setScale(s); setCustomWidth(null); }}
                >{s}×</button>
              ))}
            </div>
          </div>
        )}

        {raster && !printed && workArea && (
          <label className={styles.formRow} title="Type any width in pixels; the height follows the artboard">
            <span className={styles.label}>Width (px)</span>
            <input type="number" className={styles.numberInput} min={1} step={1}
              value={customWidth ?? Math.round(workArea.width * scale)} onChange={e => setCustomWidth(e.target.value)} />
          </label>
        )}

        {workArea && (
          <div className={styles.gridInfo}>
            Output size: {printed && validWidth && `${formatPrinted(printed, printUnit)}, `}{Math.round(workArea.width * outScale)} × {Math.round(workArea.height * outScale)} px
            {tooLarge && (
              <span className={styles.snapNote}> — too large; {treated ? 'with treatments on, images are' : `${format.toUpperCase()} is`} limited to {maxSide.toLocaleString()} px a side</span>
            )}
          </div>
        )}

        {hasEffects && (
          <div className={styles.gridNote}>
            {format === 'svg' ? 'Treatments are made of pixels, so this SVG is exported without them.' : 'Exported with your treatments. Large images can take a few minutes.'}
          </div>
        )}

        {betterDpi && (
          <button className={styles.actionBtn} style={{ margin: '2px 0 6px' }} onClick={() => setDpi(betterDpi)}>
            Use {betterDpi} dpi to fit
          </button>
        )}

        {format === 'svg' && (
          <>
            <div className={styles.formRow}>
              <span className={styles.label}>Layers by</span>
              <div className={styles.modeToggle}>
                {[['colour', 'Colour'], ['shape', 'Shape'], ['group', 'Groups'], ['none', 'None']].map(([k, label]) => (
                  <button key={k} className={`${styles.modeBtn} ${svgLayers === k ? styles.modeBtnActive : ''}`}
                    onClick={() => setSvgLayers(k)}
                    title={k === 'group' ? 'Your Object › Group groups' : k === 'none' ? 'Every shape directly in one Shapes layer' : undefined}
                  >{label}</button>
                ))}
              </div>
            </div>
            <div className={styles.formRow}>
              <span className={styles.label}>Decimal places</span>
              <div className={styles.modeToggle}>
                {[1, 2, 3].map(p => (
                  <button key={p} className={`${styles.modeBtn} ${svgPrecision === p ? styles.modeBtnActive : ''}`}
                    onClick={() => setSvgPrecision(p)}>{p}</button>
                ))}
              </div>
            </div>
            {!plotter && (
              <label className={styles.formRow} style={{ cursor: 'pointer' }}
                title="Identical shapes are defined once and placed with <use>. Smaller files; Figma imports them less tidily.">
                <span className={styles.label}>Reuse repeated shapes</span>
                <input type="checkbox" checked={svgReuse} onChange={e => setSvgReuse(e.target.checked)} />
              </label>
            )}

            <div className={styles.formRow}>
              <span className={styles.label}>Separations</span>
              <div className={styles.modeToggle}>
                {[['off', 'Off', 'The artwork as one SVG'], ['files', 'File per ink', 'One SVG for each colour, all the same size'], ['layers', 'One file', 'One SVG with a group for each colour']].map(([k, label, title]) => (
                  <button key={k} className={`${styles.modeBtn} ${separate === k ? styles.modeBtnActive : ''}`}
                    onClick={() => setSeparate(k)} title={title}>{label}</button>
                ))}
              </div>
            </div>
            {separate !== 'off' && (
              <>
                <label className={styles.formRow} style={{ cursor: 'pointer' }}
                  title="Targets in a 10 mm margin round the artwork, and each ink's name, so the sheets line up">
                  <span className={styles.label}>Registration marks</span>
                  <input type="checkbox" checked={regMarks} onChange={e => setRegMarks(e.target.checked)} />
                </label>
                <label className={styles.formRow} style={{ cursor: 'pointer' }} title="For films and screens: each ink printed in black">
                  <span className={styles.label}>Every ink in black</span>
                  <input type="checkbox" checked={sepBlack} onChange={e => setSepBlack(e.target.checked)} />
                </label>
                <div className={styles.gridNote}>Flat colours only: the background (paper), gradients and images are left out. Shapes overprint, as drawn.</div>
              </>
            )}

            <label className={styles.formRow} style={{ cursor: 'pointer' }}
              title="Every outline drawn once as a hairline, one pen per colour: shared edges once, runs joined and ordered to cut pen-up travel. No fills, background or shadows.">
              <span className={styles.label}>Plotter</span>
              <input type="checkbox" checked={plotter} onChange={e => setPlotter(e.target.checked)} />
            </label>
            {plotter && (
              <div className={styles.formRow}>
                <span className={styles.label}>Pen width</span>
                <div className={styles.sliderRow}>
                  <input type="range" className={styles.slider} min="0.05" max="2" step="0.05"
                    value={penWidth} onChange={e => setPenWidth(+e.target.value)} />
                  <span className={styles.sliderVal}>{penWidth.toFixed(2)} mm</span>
                </div>
              </div>
            )}
          </>
        )}

        {format === 'png' && (
          <label className={styles.formRow} style={{ cursor: 'pointer' }}>
            <span className={styles.label}>Transparent background</span>
            <input type="checkbox" checked={transparent && canBeTransparent} disabled={!canBeTransparent} onChange={e => setTransparent(e.target.checked)} />
          </label>
        )}

        {format === 'png' && treated && (!canBeTransparent || (transparent && !keepsGlow)) && (
          <div className={styles.gridNote}>
            {canBeTransparent ? 'Glows and shadows outside the shapes are cut off on a transparent background.' : 'These treatments make their own background, so it can’t be transparent.'}
          </div>
        )}

        {format === 'jpeg' && (
          <div className={styles.formRow}>
            <span className={styles.label}>Quality</span>
            <div className={styles.sliderRow}>
              <input type="range" className={styles.slider} min="0.5" max="1" step="0.01"
                value={jpegQuality} onChange={e => setJpegQuality(+e.target.value)} />
              <span className={styles.sliderVal}>{Math.round(jpegQuality * 100)}%</span>
            </div>
          </div>
        )}

        {hasBackdrop && (
          <label className={styles.formRow} style={{ cursor: 'pointer' }}>
            <span className={styles.label}>Composite over photo</span>
            <input type="checkbox" checked={photoComposite} onChange={e => setPhotoComposite(e.target.checked)} />
          </label>
        )}

        {hasLayout && (
          <label className={styles.formRow} style={{ cursor: 'pointer' }}>
            <span className={styles.label}>Include layout reference</span>
            <input type="checkbox" checked={wireframeLayer} onChange={e => setWireframeLayer(e.target.checked)} />
          </label>
        )}
      </div>
      <div className={styles.dialogFooter}>
        <button className={styles.actionBtn} onClick={onClose}>Cancel</button>
        <button
          className={`${styles.actionBtn} ${styles.actionBtnPrimary}`}
          autoFocus
          disabled={tooLarge || (raster && !validWidth)}
          onClick={() => {
            onExport({
              format,
              scale: outScale,
              dpi: printed ? dpi : undefined,
              transparentBackground: format === 'png' && transparent && canBeTransparent,
              jpegQuality,
              photoComposite,
              includeWireframeLayer: wireframeLayer,
              svgLayers, svgReuse: svgReuse && !plotter, svgPrecision,
              separate, regMarks, sepBlack, plotter, penWidth,
            });
            onClose();
          }}
        >Export</button>
      </div>
    </Dialog>
  );
}

const SHORTCUTS = [
  { group: 'Files' },
  { keys: 'Ctrl + N', desc: 'New Grid Pattern' },
  { keys: 'Ctrl + Shift + N', desc: 'New Meander' },
  { keys: 'Ctrl + O', desc: 'Open project' },
  { keys: 'Ctrl + S', desc: 'Save (Shift: Save As)' },
  { keys: 'Ctrl + Shift + E', desc: 'Export As…' },
  { keys: 'Ctrl + W', desc: 'Close document' },
  { keys: 'Ctrl + Tab', desc: 'Next document' },
  { group: 'Tools' },
  { keys: 'V / M / Y', desc: 'Selection / Move / Magic Wand' },
  { keys: 'Alt + drag (M)', desc: 'Copy the shapes instead of moving them' },
  { keys: 'S / E', desc: 'Shape Stamp / Eraser (drag to paint)' },
  { keys: 'R / O', desc: 'Rotate / Reflect (Alt: other direction)' },
  { keys: 'K / I', desc: 'Paint Bucket / Eyedropper' },
  { keys: 'H / Z', desc: 'Hand / Zoom (Alt+click zooms out)' },
  { keys: 'Hold Space', desc: 'Temporary Hand tool' },
  { keys: 'Alt + click (K)', desc: 'Paint every part of that colour' },
  { keys: 'Shift + click (K)', desc: 'Paint that colour in every shape' },
  { keys: 'Alt + click (S)', desc: 'Replace the shape under the cursor' },
  { keys: 'Alt + click (I)', desc: 'Pick a colour and paint the selection with it' },
  { keys: 'Drag (Z)', desc: 'Zoom to the dragged area' },
  { group: 'Editing' },
  { keys: 'Ctrl + Z', desc: 'Undo' },
  { keys: 'Ctrl + Shift + Z', desc: 'Redo' },
  { keys: 'Ctrl + X / C / V', desc: 'Cut / copy / paste (pastes under the pointer)' },
  { keys: 'Ctrl + D', desc: 'Duplicate beside the selection' },
  { keys: 'Ctrl + G', desc: 'Group (Shift: ungroup)' },
  { keys: 'Ctrl + Shift + R', desc: 'Surprise Me' },
  { keys: 'Ctrl + A', desc: 'Select all (Shift: deselect)' },
  { keys: 'Shift + click', desc: 'Add block to selection' },
  { keys: 'Drag canvas', desc: 'Marquee select blocks' },
  { keys: 'Arrow keys', desc: 'Nudge selected blocks one cell' },
  { keys: 'Delete / ⌫', desc: 'Delete selected blocks' },
  { group: 'View' },
  { keys: 'Ctrl + = / −', desc: 'Zoom in / out' },
  { keys: 'Ctrl + 0', desc: 'Fit artboard' },
  { keys: 'Ctrl + 1', desc: 'Actual size' },
  { keys: 'Scroll wheel', desc: 'Pan (Shift: sideways)' },
  { keys: 'Ctrl / Alt + scroll', desc: 'Zoom at the pointer' },
  { keys: 'Ctrl + R', desc: 'Show / hide rulers' },
  { keys: "Ctrl + '", desc: 'Show / hide the grid' },
  { keys: 'Ctrl + ;', desc: 'Show / hide guides' },
  { keys: 'Ctrl + Y', desc: 'Outline view: paths only, no fills' },
  { keys: 'F', desc: 'Presentation Mode (B or ← → background · F or Esc leaves)' },
  { keys: 'Drag from a ruler', desc: 'New guide (Shift: no snapping)' },
  { keys: '?', desc: 'Show this list' },
];

export function ShortcutsDialog({ onClose }) {
  return (
    <Dialog title="Keyboard Shortcuts" onClose={onClose} width={440}>
      <div className={styles.shortcutsList}>
        {SHORTCUTS.map((s, i) => s.group ? (
          <div key={i} className={styles.subHeading} style={i === 0 ? { marginTop: 4 } : undefined}>{s.group}</div>
        ) : (
          <div key={i} className={styles.shortcutRow}>
            <kbd className={styles.shortcutKey}>{s.keys}</kbd>
            <span className={styles.shortcutDesc}>{s.desc}</span>
          </div>
        ))}
      </div>
    </Dialog>
  );
}
