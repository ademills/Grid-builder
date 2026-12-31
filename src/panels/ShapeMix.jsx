import { useState } from 'react';
import { DEFAULT_SET, withoutNumber } from '../builtinAssets';
import { useDocField } from '../store/useDocField';
import { clearShare, isEven, isSet, setShare, setsOf, shares } from '../utils/mix';
import { colourModeOf } from '../shapes/blocks';
import { ChevronIcon } from '../shell/icons';
import { Section } from './controls';
import { MixRow } from './MixRow';
import { assetThumb } from './panelUtils';
import styles from './Panel.module.css';

const setName = (set) => withoutNumber(set.split(' / ').pop());

// Reads and changes the document's shape mix for the enabled `assets`.
function useShapeMix(assets) {
  const [mix, setMix] = useDocField('shapeMix');
  const sets = setsOf(assets).sort(([a], [b]) => (a === DEFAULT_SET ? -1 : b === DEFAULT_SET ? 1 : a.localeCompare(b, undefined, { numeric: true })));
  const names = sets.map(([name]) => name);
  const change = (key, fn) => setMix(prev => ({ ...prev, [key]: fn(prev?.[key] ?? {}) }));
  return {
    sets, mix,
    setShares: shares(mix?.sets, names),
    shapeShares: (list) => shares(mix?.shapes, list.map(a => a.id)),
    even: isEven(mix?.sets, names) && isEven(mix?.shapes, assets.map(a => a.id)),
    changeSet: (name, pct) => change('sets', m => setShare(m, names, name, pct)),
    resetSet: (name) => change('sets', m => clearShare(m, [name])),
    changeShape: (list, id, pct) => change('shapes', m => setShare(m, list.map(a => a.id), id, pct)),
    resetShapes: (ids) => change('shapes', m => clearShare(m, ids)),
    reset: () => setMix({ sets: {}, shapes: {} }),
  };
}

// How much of a fill each enabled set takes and, opened up, each shape in it.
export function ShapeMix({ assets }) {
  const { sets, mix, setShares, shapeShares, even, changeSet, resetSet, changeShape, resetShapes, reset } = useShapeMix(assets);
  const [shapeColours] = useDocField('shapeColours');
  const [open, setOpen] = useState(null);
  if (!sets.length) return null;
  return (
    <div className={styles.mixSection}>
      <Section id="assets.mix" title="Prominence"
        info="How much of a fill each enabled set covers. Open a set to give single shapes more or less of it. Anything you haven't set shares what's left evenly.">
        {sets.map(([set, list], i) => {
          const isOpen = open === set, own = isOpen ? shapeShares(list) : [];
          const changed = list.filter(a => isSet(mix?.shapes, a.id)).length;
          return (
            <div key={set}>
              <MixRow
                lead={(
                  <button className={styles.mixOpen} aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : set)} title={isOpen ? 'Hide shapes' : 'Show its shapes'}>
                    <ChevronIcon open={isOpen} size={9} />
                  </button>
                )}
                label={<button className={styles.mixName} onClick={() => setOpen(isOpen ? null : set)}>{setName(set)}{changed > 0 && <i title={`${changed} not even`}> •</i>}</button>}
                title={setName(set)} share={setShares[i]} isSet={sets.length > 1 && isSet(mix?.sets, set)} disabled={sets.length < 2}
                onChange={pct => changeSet(set, pct)} onReset={() => resetSet(set)} />
              {isOpen && (
                <div className={styles.mixShapes}>
                  {list.map((a, n) => (
                    <MixRow key={a.id} step={0.5}
                      lead={<img src={assetThumb(a, colourModeOf(a, shapeColours))} alt="" loading="lazy" />}
                      label={a.name} title={`${a.name}: share of ${setName(set)}`} share={own[n]} isSet={isSet(mix?.shapes, a.id)} disabled={list.length < 2}
                      onChange={pct => changeShape(list, a.id, pct)} onReset={() => resetShapes([a.id])} />
                  ))}
                  {changed > 0 && <button className={styles.clearCustomBtn} onClick={() => resetShapes(list.map(a => a.id))}>Make these even</button>}
                </div>
              )}
            </div>
          );
        })}
        {!even && <button className={styles.clearCustomBtn} onClick={reset}>Make everything even</button>}
      </Section>
    </div>
  );
}

// The same share, in the editor of one shape.
export function ShapeShare({ asset, assets }) {
  const { sets, mix, shapeShares, changeShape, resetShapes } = useShapeMix(assets);
  const list = sets.find(([, l]) => l.some(a => a.id === asset.id))?.[1];
  if (!list || list.length < 2) return null;
  return (
    <MixRow className={styles.mixRowShort} label="Share" title="How much of its set this shape takes" step={0.5}
      share={shapeShares(list)[list.findIndex(a => a.id === asset.id)]} isSet={isSet(mix?.shapes, asset.id)}
      onChange={pct => changeShape(list, asset.id, pct)} onReset={() => resetShapes([asset.id])} />
  );
}
