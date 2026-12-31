import styles from './Panel.module.css';

const text = (pct) => `${pct > 0 && pct < 10 ? +pct.toFixed(1) : Math.round(pct)}%`;

// One item's share of a mix (utils/mix.js): a slider from 0 to 100%. Shares
// set by hand show in full and can be put back to even; the rest are dimmed.
//   share — 0–1;  isSet — set by hand;  onReset — back to an even share
export function MixRow({ lead, label, title, share, isSet, onChange, onReset, disabled = false, step = 1, className = '' }) {
  return (
    <div className={`${styles.mixRow} ${isSet ? '' : styles.mixRowEven} ${className}`}>
      {lead}
      <span className={styles.mixLabel} title={title}>{label}</span>
      <div className={styles.sliderRow}>
        <input type="range" className={styles.slider} min={0} max={100} step={step} value={share * 100} disabled={disabled}
          aria-label={title ?? 'Share'} onChange={e => onChange(+e.target.value)} />
        <span className={styles.sliderVal}>{text(share * 100)}</span>
      </div>
      <button className={styles.mixReset} style={{ visibility: isSet && !disabled ? 'visible' : 'hidden' }} onClick={onReset}
        title="Back to an even share" aria-label="Back to an even share">×</button>
    </div>
  );
}
