// Synthwave Chrome's colours: [key, label]. The sky is the face above the
// ridge, the land below it; the frame runs round the face, and the sides are
// what shows of the shape's depth.
export const SYNTH_COLOURS = [
  ['skyTop', 'Sky, top'], ['skyMid', 'Sky, middle'], ['skyLow', 'Sky, horizon'], ['ridge', 'Ridge'],
  ['landMid', 'Land, upper'], ['landGlow', 'Land, glow'], ['landLow', 'Land, bottom'],
  ['edgeLit', 'Frame, lit'], ['edgeDark', 'Frame, shaded'], ['side', 'Sides'], ['sideDark', 'Sides, dark'],
  ['flare', 'Flares'], ['glow', 'Glow'], ['page', 'Background'],
];
const set = (s) => Object.fromEntries(s.split(' ').map((h, i) => [SYNTH_COLOURS[i][0], `#${h}`]));
export const SYNTH_PRESETS = {
  'Sunset': set('0a45c4 3f92f2 f6fbff 1c1018 9c2f08 ffb400 fff8e4 8fe4ff e0761a c21cff 3a0f6b cfe4ff 5a22e0 171233'),
  'Vegas': set('2a7fb8 8cc8ec f7fcff 0d0a2c 4a2a9c e01c86 ff9a3c dff4ff 5b3fa8 7a35b4 24104f f0c8ff 8a1fd0 1d0a40'),
  'Ice': set('1636b0 4aa0ea ffffff 05041c 1450b8 46b4f0 ffffff e8fbff 2a62d8 2b1670 0c0530 bff0ff 2a50ff 160a38'),
  'Hot pink': set('e0147e f4486a ffc27a 2c0a2c a01848 f4604c ffdc96 ffd9a8 b01468 6a1a8c 240a3c ffb0a0 d0207c 1b0f2c'),
  'Gold': set('a8480c f09a24 fff0b8 220c06 8c3408 f0981c fff2c4 fff0c0 9a4408 7a2a0c 260c06 ffe0a0 c05a10 180c1c'),
  'Steel teal': set('5c8ca4 9cc4d0 e8fcff 04080c 123038 5cb8b4 d8f4f4 f0ffff 46687c 16303c 050c12 c8ffff 1c6c8c 060a14'),
};
// The colours one shape can have of its own: all but the page-wide ones.
export const SHAPE_COLOURS = SYNTH_COLOURS.slice(0, 11).map(([k]) => k);

// Hard Enamel's metals, dark to bright.
export const METALS = {
  Gold: ['#4a2906', '#c48a2a', '#ffdf8e', '#fffaea'], Nickel: ['#2a2f38', '#8f98a6', '#e3e8ef', '#ffffff'],
  Black: ['#050506', '#1b1c20', '#4a4d55', '#cfd3dc'], Copper: ['#3e140a', '#b05a35', '#ffb58c', '#fff0e4'],
};
