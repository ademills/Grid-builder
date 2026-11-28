// Shell icons. Most come from the Ade Mills icon set (src/assets/icons, copied
// from ade-mills-icon-set/svg): 24×24, 2.5 stroke, round caps, currentColor.
// The Build icon has no glyph in the set yet, so it's drawn here in the same style.
import cursorSvg from '../assets/icons/cursor.svg?raw';
import moveSvg from '../assets/icons/move.svg?raw';
import handSvg from '../assets/icons/hand-pan.svg?raw';
import lassoSvg from '../assets/icons/lasso.svg?raw';
import weaveSvg from '../assets/icons/weave.svg?raw';
import shapeBuilderSvg from '../assets/icons/shape-builder.svg?raw';
import diceSvg from '../assets/icons/surprise-dice.svg?raw';
import zoomSvg from '../assets/icons/zoom-in.svg?raw';
import closeSvg from '../assets/icons/close.svg?raw';
import addSvg from '../assets/icons/add.svg?raw';
import folderSvg from '../assets/icons/folder.svg?raw';
import eyeSvg from '../assets/icons/eye.svg?raw';
import eyeClosedSvg from '../assets/icons/eye-closed.svg?raw';
import lockSvg from '../assets/icons/lock.svg?raw';
import unlockSvg from '../assets/icons/unlock.svg?raw';
import pinSvg from '../assets/icons/pin.svg?raw';
import chevronSvg from '../assets/icons/chevron-down.svg?raw';
import wandSvg from '../assets/icons/magic-wand.svg?raw';
import pipetteSvg from '../assets/icons/pipette.svg?raw';
import bucketSvg from '../assets/icons/paint-bucket.svg?raw';
import stampSvg from '../assets/icons/stamp.svg?raw';
import eraserSvg from '../assets/icons/eraser.svg?raw';
import rotateSvg from '../assets/icons/rotate-anticlockwise.svg?raw';
import flipSvg from '../assets/icons/flip-horizontal.svg?raw';
import layersSvg from '../assets/icons/layers.svg?raw';
import historySvg from '../assets/icons/history.svg?raw';
import infoSvg from '../assets/icons/info.svg?raw';
import layoutSvg from '../assets/icons/web-layout.svg?raw';
import swatchesSvg from '../assets/icons/swatches.svg?raw';
import paletteSvg from '../assets/icons/palette.svg?raw';
import shapesSvg from '../assets/icons/shapes.svg?raw';
import sparklesSvg from '../assets/icons/sparkles.svg?raw';
import gallerySvg from '../assets/icons/gallery.svg?raw';
import menuSvg from '../assets/icons/menu.svg?raw';
import groupSvg from '../assets/icons/group.svg?raw';
import markSvg from '../assets/icons/ade-mills-mark.svg?raw';

// Split a set SVG into its root attributes and inner markup, once per file.
const parse = (raw) => {
  const open = raw.match(/<svg\b([^>]*)>/);
  const attr = (n) => open[1].match(new RegExp(`\\b${n}="([^"]*)"`))?.[1];
  return {
    viewBox: attr('viewBox') ?? '0 0 24 24',
    fill: attr('fill') ?? 'none',
    stroke: attr('stroke'),
    strokeWidth: attr('stroke-width'),
    // Provenance <metadata> stays in the files but isn't drawn.
    inner: raw.slice(open.index + open[0].length, raw.lastIndexOf('</svg>')).replace(/<metadata[\s\S]*?<\/metadata>/g, ''),
  };
};

const SetIcon = ({ icon: d, size = 18, ...rest }) => (
  <svg width={size} height={size} viewBox={d.viewBox} fill={d.fill} stroke={d.stroke}
    strokeWidth={d.strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
    {...rest} dangerouslySetInnerHTML={{ __html: d.inner }} />
);

// Hand-drawn icons in the set's style: 24 grid, 2.5 stroke, round ends.
const Icon = ({ children, size = 18, ...rest }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...rest}>
    {children}
  </svg>
);

const cursorSvgIcon = parse(cursorSvg);
const Cursor = (p) => <SetIcon icon={cursorSvgIcon} {...p} />;
export const SelectIcon = (p) => <Cursor {...p} />;

const lassoSvgIcon = parse(lassoSvg);
export const LassoIcon = (p) => <SetIcon icon={lassoSvgIcon} {...p} />;

const moveSvgIcon = parse(moveSvg);
export const MoveIcon = (p) => <SetIcon icon={moveSvgIcon} {...p} />;
const handSvgIcon = parse(handSvg);
export const HandIcon = (p) => <SetIcon icon={handSvgIcon} {...p} />;
const zoomSvgIcon = parse(zoomSvg);
export const ZoomIcon = (p) => <SetIcon icon={zoomSvgIcon} {...p} />;
const closeSvgIcon = parse(closeSvg);
export const CloseIcon = (p) => <SetIcon icon={closeSvgIcon} size={12} {...p} />;
const addSvgIcon = parse(addSvg);
export const PlusIcon = (p) => <SetIcon icon={addSvgIcon} size={14} {...p} />;
const folderSvgIcon = parse(folderSvg);
export const FolderIcon = (p) => <SetIcon icon={folderSvgIcon} {...p} />;
const menuSvgIcon = parse(menuSvg);
export const MenuIcon = (p) => <SetIcon icon={menuSvgIcon} size={12} {...p} />;
const groupSvgIcon = parse(groupSvg);
export const GroupIcon = (p) => <SetIcon icon={groupSvgIcon} size={14} {...p} />;

// The Ade Mills mark (filled): the home tab and the menu bar.
const markSvgIcon = parse(markSvg);
export const BrandMark = (p) => <SetIcon icon={markSvgIcon} size={16} {...p} />;
export const HomeIcon = (p) => <BrandMark {...p} />;

// Mode marks used on the home screen cards and tab badges.
export const GridModeMark = ({ size = 40 }) => (
  <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
    <rect x="2" y="2" width="17" height="17" rx="4" fill="currentColor" opacity="0.95" />
    <path d="M25 2h9a4 4 0 014 4v9a4 4 0 01-4 4h-9a4 4 0 01-4-4V6a4 4 0 014-4z" fill="currentColor" opacity="0.35" />
    <path d="M21 19L38 2v17z" fill="currentColor" opacity="0.9" />
    <circle cx="10.5" cy="29.5" r="8.5" fill="currentColor" opacity="0.6" />
    <rect x="21" y="21" width="17" height="17" rx="4" fill="currentColor" opacity="0.2" />
    <path d="M21 38a17 17 0 0117-17v13a4 4 0 01-4 4z" fill="currentColor" opacity="0.85" />
  </svg>
);

export const MeanderModeMark = ({ size = 40 }) => (
  <svg width={size} height={size} viewBox="0 0 40 40" fill="none" stroke="currentColor" strokeWidth="3.4"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 36V4h32v32H12V12h16v16h-8v-8" />
  </svg>
);

export const LineworkModeMark = ({ size = 40 }) => (
  <svg width={size} height={size} viewBox="0 0 40 40" fill="none" stroke="currentColor" strokeWidth="2.6"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M6 34V6h28v28H11V11h18v18H16V16h8v8h-3" />
    <path d="M2 38L20 20" opacity="0.4" />
  </svg>
);

const eyeSvgIcon = parse(eyeSvg);
const Eye = (p) => <SetIcon icon={eyeSvgIcon} size={14} {...p} />;
const eyeClosedSvgIcon = parse(eyeClosedSvg);
const EyeClosed = (p) => <SetIcon icon={eyeClosedSvgIcon} size={14} {...p} />;
export const EyeIcon = ({ off, ...p }) => (off ? <EyeClosed {...p} /> : <Eye {...p} />);

const lockSvgIcon = parse(lockSvg);
const Lock = (p) => <SetIcon icon={lockSvgIcon} size={14} {...p} />;
const unlockSvgIcon = parse(unlockSvg);
const Unlock = (p) => <SetIcon icon={unlockSvgIcon} size={14} {...p} />;
export const LockIcon = ({ open, ...p }) => (open ? <Unlock {...p} /> : <Lock {...p} />);

const pinSvgIcon = parse(pinSvg);
export const PinIcon = (p) => <SetIcon icon={pinSvgIcon} size={12} {...p} />;

const chevronSvgIcon = parse(chevronSvg);
const Chevron = (p) => <SetIcon icon={chevronSvgIcon} size={10} {...p} />;
export const ChevronIcon = ({ open, style, ...p }) => (
  <Chevron {...p} style={{ transform: open ? 'none' : 'rotate(-90deg)', transition: 'transform 0.12s', ...style }} />
);

const wandSvgIcon = parse(wandSvg);
export const WandIcon = (p) => <SetIcon icon={wandSvgIcon} {...p} />;
const pipetteSvgIcon = parse(pipetteSvg);
export const EyedropperIcon = (p) => <SetIcon icon={pipetteSvgIcon} {...p} />;
const bucketSvgIcon = parse(bucketSvg);
export const BucketIcon = (p) => <SetIcon icon={bucketSvgIcon} {...p} />;

// A strand turning back on itself, and a plus: build by hand. (Not in the set yet.)
export const BuildIcon = (p) => (
  <Icon {...p}>
    <path d="M4 20v-9.5h8.5v6H8.5" />
    <path d="M17.5 3.5v7M14 7h7" />
  </Icon>
);

const weaveSvgIcon = parse(weaveSvg);
export const WeaveIcon = (p) => <SetIcon icon={weaveSvgIcon} {...p} />;
const shapeBuilderSvgIcon = parse(shapeBuilderSvg);
export const ShapeBuilderIcon = (p) => <SetIcon icon={shapeBuilderSvgIcon} {...p} />;

const stampSvgIcon = parse(stampSvg);
export const StampIcon = (p) => <SetIcon icon={stampSvgIcon} {...p} />;
const eraserSvgIcon = parse(eraserSvg);
export const EraserIcon = (p) => <SetIcon icon={eraserSvgIcon} {...p} />;
const rotateSvgIcon = parse(rotateSvg);
export const RotateIcon = (p) => <SetIcon icon={rotateSvgIcon} {...p} />;
const flipSvgIcon = parse(flipSvg);
export const ReflectIcon = (p) => <SetIcon icon={flipSvgIcon} {...p} />;

const diceSvgIcon = parse(diceSvg);
export const DiceIcon = (p) => <SetIcon icon={diceSvgIcon} {...p} />;

// Panel icons for the inspector's panel rail.
const layersSvgIcon = parse(layersSvg);
export const LayersIcon = (p) => <SetIcon icon={layersSvgIcon} {...p} />;
const historySvgIcon = parse(historySvg);
export const HistoryIcon = (p) => <SetIcon icon={historySvgIcon} {...p} />;
const infoSvgIcon = parse(infoSvg);
export const InfoIcon = (p) => <SetIcon icon={infoSvgIcon} {...p} />;
const layoutSvgIcon = parse(layoutSvg);
export const LayoutsIcon = (p) => <SetIcon icon={layoutSvgIcon} {...p} />;
const swatchesSvgIcon = parse(swatchesSvg);
export const SwatchesIcon = (p) => <SetIcon icon={swatchesSvgIcon} {...p} />;
const paletteSvgIcon = parse(paletteSvg);
export const PaletteIcon = (p) => <SetIcon icon={paletteSvgIcon} {...p} />;
const shapesSvgIcon = parse(shapesSvg);
export const ShapesIcon = (p) => <SetIcon icon={shapesSvgIcon} {...p} />;
const sparklesSvgIcon = parse(sparklesSvg);
export const EffectsIcon = (p) => <SetIcon icon={sparklesSvgIcon} {...p} />;
const gallerySvgIcon = parse(gallerySvg);
export const ImageIcon = (p) => <SetIcon icon={gallerySvgIcon} {...p} />;
