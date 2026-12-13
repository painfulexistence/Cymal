import { FxRegistry } from '@cymal/pixi-effect';
import type { DocEntry } from './musicDocs';

/**
 * Short explanations of the visual half of a snippet (fxlang), for the editor's tooltips and completion.
 * Signatures come from the primitive registry, so they follow the code; the texts are written here.
 */

/** What each visual primitive does, by name. A name registered for several domains has one text. */
export const FX_TEXT: Record<string, string> = {
  // sources
  src: 'The picture so far: the input of this pass, e.g. the previous frame or the stage under the effect.',
  osc: 'Stripes of red, green and blue sine waves moving across the screen. The classic starting point.',
  shape: 'A filled regular polygon in the middle of the screen: 3 sides is a triangle, many sides a circle.',
  solid: 'A flat colour filling the screen.',
  gradient: 'A smooth colour gradient that drifts over time.',
  vnoise: 'Value noise: soft, blobby random shapes that drift.',
  fbm: 'Fractal noise: several layers of noise stacked into clouds, smoke or terrain.',
  circleSdf: 'A 2D circle as a distance field. Colour it with .fill(), .stroke() or .shade().',
  boxSdf: 'A 2D rectangle as a distance field.',
  roundedBoxSdf: 'A 2D rectangle with rounded corners, as a distance field.',
  polygonSdf: 'A 2D regular polygon as a distance field.',
  starSdf: 'A 2D star as a distance field.',
  torusSdf: 'A 3D donut shape. Render it with .sphereMarch().',
  boxFrameSdf: 'A 3D wireframe cube (only its edges). Render it with .sphereMarch().',
  sphereSdf: 'A 3D sphere. Render it with .sphereMarch().',
  octahedronSdf: 'A 3D octahedron (two pyramids base to base). Render it with .sphereMarch().',
  cylinderSdf: 'A 3D cylinder. Render it with .sphereMarch().',
  planeSdf: 'A flat 3D floor. Render it with .sphereMarch().',
  vnoise3: '3D value noise: a soft cloudy volume. Shape it with .remap() and render it with .volumeMarch().',
  worley3: '3D cellular noise: bubbles and cells.',
  fbm3: '3D fractal noise: billowing clouds and smoke.',
  curl2: 'A swirling 2D flow field (curl noise), for .warp() to bend coordinates along.',
  flow2: 'A smooth 2D flow field, for .warp() to bend coordinates along.',
  curl3: 'A swirling 3D flow field (curl noise), for .warp() on a 3D field.',
  flow3: 'A smooth 3D flow field, for .warp() on a 3D field.',
  // coordinates
  kaleid: 'Kaleidoscope: folds the picture into mirrored slices around the centre.',
  scale: 'Zooms: above 1 zooms in, below 1 zooms out. On a 3D shape, resizes it.',
  rotate: 'Rotates the picture (angle in radians), and keeps rotating at `speed`. On a 3D shape, rotates it about x, y and z.',
  translate: 'Moves the picture or shape by x and y (and z in 3D).',
  waveWarp: 'Wobbles the picture with sine waves, like heat haze or water.',
  domainWarp: 'Smears the picture with drifting noise, like ink in water.',
  scrollZ: 'Flies through the 3D scene along z at `speed`.',
  repeat: 'Repeats the 3D shape on a grid of cells, endlessly.',
  twist: 'Twists the 3D shape about an axis, more the further along it.',
  swirl: 'Coils the 3D shape into a vortex around the view axis.',
  waveY: 'Moves the 3D shape up and down in a wave.',
  scroll: 'Drifts the 3D field at a constant speed, e.g. moving fog.',
  // colour
  hue: 'Shifts all colours around the colour wheel (1 is a full turn).',
  color: 'Multiplies the colours by r, g, b and a: tints or darkens the picture.',
  scanlines: 'Faint moving horizontal lines, like an old CRT screen.',
  palette: 'Recolours the picture with a cosine colour palette (a, b, c, d).',
  filmGrain: 'Moving film grain over the picture.',
  acesTonemap: 'Filmic tone mapping: rolls off bright colours softly instead of clipping them.',
  chromaShift: 'Splits red, green and blue apart from the centre outwards, like a cheap lens.',
  pixelOutline: 'Pixelates the picture into blocks and outlines them, for a pixel-art look.',
  celShade: 'Cartoon shading: flat brightness bands with dark outlines.',
  bloom: 'Glow around the bright parts of the picture.',
  feedback: 'Mixes in the previous frame, slightly zoomed and hue-shifted, for trails and tunnels.',
  gradientMap: 'Maps brightness onto three colours: shadows, mid-tones and highlights.',
  heartbeat: 'Pulses the brightness at a steady rate, like a heartbeat.',
  heightmapNormal: 'Treats the picture as a height map and turns it into surface directions, for lighting.',
  normalColor: 'Shows surface directions as colours.',
  lambert: 'Lights a surface from `lightDir`, matte and soft.',
  shade: 'Colours a 2D distance field: fill, outline and glow in one call.',
  fill: 'Fills the inside of a 2D distance field with a colour.',
  stroke: 'Draws the outline of a 2D distance field.',
  sphereMarch: 'Renders a 3D shape to the screen (ray marching), with fog, colours and a light.',
  march: 'Short for .sphereMarch().',
  heightMarch: 'Renders a 2D noise field as 3D terrain and flies a camera over it.',
  volumeMarch: 'Renders a 3D field as a cloudy volume, lit from `lightDir`.',
  remap: 'Keeps the part of the field between lo and hi, stretched to 0..1: sharpens clouds into shapes.',
  colorize: 'Colours a 3D field from the `lo` colour to the `hi` colour.',
  // combining
  blend: 'Mixes another visual over this one by `amount` (0 is this, 1 is the other).',
  add: 'Adds another visual on top, brightening where both are bright.',
  mask: 'Shows this visual only where the other one is bright (or, in 3D, inside a shape).',
  tintedEcho: 'Layers a tinted echo of another visual over this one.',
  modulateRotate: 'Rotates this picture by the brightness of another visual.',
  union: 'Joins two shapes into one.',
  subtract: 'Cuts the other shape out of this one.',
  smoothUnion: 'Joins two shapes with a soft, melted seam (k sets how soft).',
  intersect: 'Keeps only where two shapes overlap.',
  displace: 'Bumps the surface of a 3D shape by another field.',
  warp: 'Bends the coordinates along a flow field (curl2(), flow2()…).',
};

/** Names of the program around the visual: time, speed, scenes, the output. */
export const FX_GLOBALS: Record<string, DocEntry> = {
  time: {
    sig: 'time',
    text: 'Seconds of visual time, which runs at `speed`. Read it in a visual argument, e.g. () => time * 0.5.',
  },
  speed: {
    sig: 'speed = number | () => number',
    text: 'How fast `time` runs (1 is real time). A function is read every frame, so it can follow the music.',
    example: 'speed = () => 0.7 + m.energy',
  },
  stitch: {
    sig: 'stitch(scene(…), scene(…), …)',
    text: 'Plays visual scenes one after another. Inside a scene, v.progress, v.elapsed and v.duration describe it.',
    example: 'stitch(scene(8, osc(10)), scene(8, fbm()))',
  },
  scene: {
    sig: 'scene(length, visual)',
    text: 'One scene for stitch(): a visual and how long it lasts.',
  },
  m: { sig: 'm.kick, m.bass, …', text: 'What the music is doing this frame (same as music.*). Read it in a visual argument.' },
  music: { sig: 'music.kick, music.bass, …', text: 'What the music is doing this frame (m.* for short). Read it in a visual argument.' },
  v: { sig: 'v.progress, v.elapsed, v.duration', text: 'The scene that is playing, inside stitch() (same as visual.*).' },
  visual: { sig: 'visual.progress, …', text: 'The scene that is playing, inside stitch() (v.* for short).' },
};

/** `.out()`: the end of the visual. */
export const OUT_ENTRY: DocEntry = {
  sig: '.out()',
  text: 'Sends this chain to the stage. With one in the code, the code’s visual replaces the Visual preset.',
  example: 'osc(10).kaleid(4).out()',
};

/** Fields of m.* / music.*. */
export const MUSIC_FIELDS: Record<string, DocEntry> = {
  energy: { sig: 'm.energy', text: 'Overall loudness of the music, 0..1.' },
  bass: { sig: 'm.bass', text: 'Loudness of the low end, 0..1.' },
  kick: { sig: 'm.kick', text: 'Jumps up on each bass drum hit, then fades. Good for pulses.' },
  snare: { sig: 'm.snare', text: 'Jumps up on each snare hit, then fades.' },
  hat: { sig: 'm.hat', text: 'Jumps up on each hi-hat, then fades.' },
  melody: { sig: 'm.melody', text: 'Loudness of the melody, 0..1.' },
  bpm: { sig: 'm.bpm', text: 'The tempo in beats per minute.' },
  cycle: { sig: 'm.cycle', text: 'How many cycles (bars) of the music have played, counting up continuously.' },
  seconds: { sig: 'm.seconds', text: 'Seconds since the song started.' },
};

/** Fields of v.* / visual.* (inside stitch). */
export const VISUAL_FIELDS: Record<string, DocEntry> = {
  progress: { sig: 'v.progress', text: 'How far through the current scene, from 0 to 1.' },
  elapsed: { sig: 'v.elapsed', text: 'Seconds since the current scene started.' },
  duration: { sig: 'v.duration', text: 'Length of the current scene in seconds.' },
};

export interface FxDocs {
  /** Called on their own: osc(…), fbm(…), torusSdf(…). */
  sources: Record<string, DocEntry>;
  /** Called on a visual: .kaleid(…), .blend(…), .sphereMarch(…), and .out(). */
  methods: Record<string, DocEntry>;
}

let cached: FxDocs | null = null;

/** The visual primitives in the registry, with their signatures and texts. */
export function fxDocs(): FxDocs {
  if (cached) return cached;
  const sigs = new Map<string, Set<string>>();
  const isSource = new Map<string, boolean>();
  for (const def of FxRegistry.list()) {
    const args = [...(def.chainArgs ?? []), ...def.params.map((p) => p.name.replace(/^p_/, ''))];
    if (!sigs.has(def.name)) sigs.set(def.name, new Set());
    sigs.get(def.name)!.add(`(${args.join(', ')})`);
    isSource.set(def.name, (isSource.get(def.name) ?? false) || def.category === 'source');
  }
  const sources: Record<string, DocEntry> = {};
  const methods: Record<string, DocEntry> = { out: OUT_ENTRY };
  for (const [name, set] of sigs) {
    const text = FX_TEXT[name] ?? 'A visual primitive.';
    if (isSource.get(name)) sources[name] = { sig: [...set].map((s) => name + s).join('  or  '), text };
    else methods[name] = { sig: [...set].map((s) => `.${name}${s}`).join('  or  '), text };
  }
  cached = { sources, methods };
  return cached;
}
