import { useDocField } from '../store/useDocField';
import { clearShare, isEven, isSet, setShare, shares } from '../utils/mix';
import { InfoTip } from './controls';
import { MixRow } from './MixRow';
import styles from './Panel.module.css';

// How much of the design each palette colour takes in Random.
export function ColourMix({ linework }) {
  const [shapeColors] = useDocField('shapeColors');
  const [mix, setMix] = useDocField('colourMix');
  const active = shapeColors.filter(c => c.enabled);
  const colours = active.length ? active : shapeColors;
  if (colours.length < 2) return null;
  const ids = colours.map(c => c.id), all = shares(mix, ids);
  return (
    <div className={styles.colourMix}>
      <div className={styles.shapeEditorRow}>
        <span className={styles.label}>Colour mix<InfoTip text={linework
          ? 'How often each colour is picked. Anything you haven\'t set shares what\'s left evenly.'
          : 'How much of the area each colour covers. Anything you haven\'t set shares what\'s left evenly. Fills steer towards it; a design edited by hand is recoloured as near as its shapes allow.'} /></span>
        {!isEven(mix, ids) && <button className={styles.addQuickBtn} onClick={() => setMix(prev => clearShare(prev, ids))} title="Give every colour the same share">Even</button>}
      </div>
      <div className={styles.mixBar} aria-hidden="true">
        {colours.map((c, i) => <span key={c.id} style={{ flexGrow: all[i], background: c.hex }} />)}
      </div>
      {colours.map((c, i) => (
        <MixRow key={c.id} className={styles.mixRowColour}
          lead={<span className={styles.swatchInline} style={{ background: c.hex }} title={c.name || c.hex} />}
          title={c.name || c.hex} share={all[i]} isSet={isSet(mix, c.id)}
          onChange={pct => setMix(prev => setShare(prev, ids, c.id, pct))} onReset={() => setMix(prev => clearShare(prev, [c.id]))} />
      ))}
    </div>
  );
}
