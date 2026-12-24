import { FxRegistry } from '@cymal/pixi-effect';
import type { DocsText } from './i18n/docsText';
import type { DocEntry } from './musicDocs';

/**
 * Short explanations of the visual half of a snippet (fxlang), for the editor's tooltips and completion.
 * Signatures come from the primitive registry, so they follow the code; the texts are written here.
 */

/** What each visual primitive does, by name. A name registered for several domains has one text. */
const FX_TEXT_TABLE = {
  // sources
  src:
    "The picture so far: the input of this pass, e.g. the previous frame or the stage under the effect. With a source, src(s0), the image or video that source holds, whole and centred; src(s0, 'cover') fills the frame, src(s0, 'stretch') ignores its proportions.",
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
  particles: 'Points drifting across the screen: snow, rain, dust or sparks. Count, size, speed and direction.',
  ridgedFbm: 'Fractal noise with sharp crests: mountain ridges. Same arguments as fbm(); seed picks another range.',
  billowFbm: 'Fractal noise of round bumps: dunes and clouds. Same arguments as fbm().',
  erodedFbm: 'Fractal noise worn by water: big peaks with smooth valleys between. Same arguments as fbm().',
  segmentSdf: 'A 2D line from (x1, y1) to (x2, y2), `width` thick, as a distance field.',
  arcSdf: 'Part of a 2D ring: `sweep` from 0 to 1 of the way round, starting at `angle`.',
  triangleSdf: 'A 2D equilateral triangle as a distance field.',
  ellipseSdf: 'A 2D ellipse, w wide and h tall, as a distance field.',
  heartSdf: 'A 2D heart as a distance field.',
  cuboidSdf: 'A 3D box with its own width, height and depth.',
  capsuleSdf: 'A 3D pill: a cylinder with round ends.',
  coneSdf: 'A 3D cone, or a cut cone when topRadius is above 0.',
  ellipsoidSdf: 'A 3D sphere stretched to radii x, y and z.',
  linkSdf: 'A 3D chain link. Turn every other link a quarter round to make a chain.',
  hexPrismSdf: 'A 3D hexagonal column.',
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
  tile: 'Repeats the picture (or a 2D shape) in a grid of cells this size.',
  repeatZ: 'Repeats the 3D shape along z only: a row of copies running away from you.',
  mirrorX: 'Mirrors the 3D shape across x: build one side, get both.',
  mirrorY: 'Mirrors the 3D shape across y.',
  mirrorZ: 'Mirrors the 3D shape across z.',
  polarRepeat: 'Copies the 3D shape n times around the y axis, like spokes.',
  bend: 'Bends the 3D shape into a curve.',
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
  ascii:
    "Redraws the picture as line-art ASCII, Japanese AA style: characters follow the outlines, dots fill the dark areas. `cell` is the character height; `font: true` types it in a real font.",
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
  contour: 'Draws a field as contour lines, like the height lines of a map or an engraving.',
  terrace: 'Steps a field into flat levels: terraces and mesas.',
  texture: 'Paints a field onto a 3D shape: it turns with the shape. Bright adds frost, dark makes it clearer.',
  onion: 'Turns a shape into its outline, `thickness` wide: a circle becomes a ring, a sphere a shell.',
  round: 'Rounds a shape’s edges and corners by `radius`.',
  // combining
  blend: 'Mixes another visual over this one by `amount` (0 is this, 1 is the other).',
  add: 'Adds another visual on top, brightening where both are bright.',
  mask: 'Shows this visual only where the other one is bright (or, in 3D, inside a shape).',
  tintedEcho: 'Layers a tinted echo of another visual over this one.',
  modulateRotate: 'Rotates this picture by the brightness of another visual.',
  union: 'Joins two shapes into one.',
  subtract: 'Cuts the other shape out of this one.',
  smoothUnion: 'Joins two shapes with a soft, melted seam (k sets how soft).',
  smoothSubtract: 'Carves the other shape out of this one with a soft seam (k sets how soft).',
  smoothIntersect: 'Keeps where two shapes overlap, with a soft seam (k sets how soft).',
  intersect: 'Keeps only where two shapes overlap.',
  displace: 'Bumps the surface of a 3D shape by another field.',
  warp: 'Bends the coordinates along a flow field (curl2(), flow2()…).',
} satisfies Record<string, string>;
/** The names FX_TEXT documents. */
export type FxTextName = keyof typeof FX_TEXT_TABLE;
export const FX_TEXT: Record<string, string> = FX_TEXT_TABLE;

/** Names of the program around the visual: time, speed, scenes, the output. */
const FX_GLOBALS_TABLE = {
  s0: {
    sig: 's0.initImage(url)',
    text: 'A picture the script brings along (s0 to s3), as in Hydra: give it an image with s0.initImage(url) or a video with s0.initVideo(url), then draw it with src(s0). An image file dropped on the editor becomes such a line.',
    example: "s0.initImage('https://…/cat.png')\nsrc(s0).ascii().out()",
  },
  s1: { sig: 's1.initImage(url)', text: 'A picture the script brings along; see s0.' },
  s2: { sig: 's2.initImage(url)', text: 'A picture the script brings along; see s0.' },
  s3: { sig: 's3.initImage(url)', text: 'A picture the script brings along; see s0.' },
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
    example: 'stitch(scene(osc(10), 8), scene(osc(30).kaleid(4), 8))',
  },
  scene: {
    sig: 'scene(visual, seconds, { fadeIn?, fadeOut? }?)',
    text: 'One scene for stitch(): a visual and how many seconds it lasts (4 * m.cycle: four cycles of the music). fadeIn and fadeOut fade it in and out over that many seconds, from and to black, or to a colour with [seconds, [r, g, b]].',
    example: 'stitch(scene(osc(10), 4 * m.cycle, { fadeIn: 2 }), scene(osc(30).kaleid(4), 4 * m.cycle))',
  },
  m: { sig: 'm.kick, m.bass, …', text: 'What the music is doing this frame (same as music.*). Read it in a visual argument.' },
  music: { sig: 'music.kick, music.bass, …', text: 'What the music is doing this frame (m.* for short). Read it in a visual argument.' },
  v: { sig: 'v.progress, v.elapsed, v.duration', text: 'The scene that is playing, inside stitch() (same as visual.*).' },
  visual: { sig: 'visual.progress, …', text: 'The scene that is playing, inside stitch() (v.* for short).' },
  // math helpers a visual argument can call bare
  sin: { sig: 'sin(x)', text: 'Sine: swings between -1 and 1 as x grows. sin(time) makes a slow wave.' },
  cos: { sig: 'cos(x)', text: 'Cosine: like sin(), a quarter turn ahead.' },
  tan: { sig: 'tan(x)', text: 'Tangent.' },
  abs: { sig: 'abs(x)', text: 'The value without its sign.' },
  min: { sig: 'min(a, b, …)', text: 'The smallest of the values: caps a number, e.g. min(1, m.energy * 2).' },
  max: { sig: 'max(a, b, …)', text: 'The largest of the values: keeps a number above a floor.' },
  pow: { sig: 'pow(x, y)', text: 'x to the power y.' },
  sqrt: { sig: 'sqrt(x)', text: 'Square root.' },
  floor: { sig: 'floor(x)', text: 'Rounds down to a whole number.' },
  ceil: { sig: 'ceil(x)', text: 'Rounds up to a whole number.' },
  round: { sig: 'round(x)', text: 'Rounds to the nearest whole number.' },
  exp: { sig: 'exp(x)', text: 'e to the power x.' },
  clamp: { sig: 'clamp(x, lo, hi)', text: 'Keeps x between lo and hi.' },
  PI: { sig: 'PI', text: 'The number π (3.14159…): half a turn, in radians.' },
} satisfies Record<string, DocEntry>;
/** The names FX_GLOBALS documents. */
export type FxGlobalName = keyof typeof FX_GLOBALS_TABLE;
export const FX_GLOBALS: Record<string, DocEntry> = FX_GLOBALS_TABLE;

/** `.out()`: the end of the visual. */
export const OUT_ENTRY: DocEntry = {
  sig: '.out()',
  text: 'Sends this chain to the stage. With one in the code, the code’s visual replaces the Visual preset.',
  example: 'osc(10).kaleid(4).out()',
};

/** Fields of m.* / music.*. */
const MUSIC_FIELDS_TABLE = {
  energy: { sig: 'm.energy', text: 'Overall loudness of the music, 0..1.' },
  bass: { sig: 'm.bass', text: 'Loudness of the low end, 0..1.' },
  kick: { sig: 'm.kick', text: 'Jumps up on each bass drum hit, then fades. Good for pulses.' },
  snare: { sig: 'm.snare', text: 'Jumps up on each snare hit, then fades.' },
  hat: { sig: 'm.hat', text: 'Jumps up on each hi-hat or crash cymbal, then fades.' },
  melody: { sig: 'm.melody', text: 'Loudness of the melody, 0..1.' },
  bpm: { sig: 'm.bpm', text: 'The tempo in beats per minute.' },
  cycle: { sig: 'm.cycle', text: 'How many cycles (bars) of the music have played, counting up continuously.' },
  seconds: { sig: 'm.seconds', text: 'Seconds since the song started.' },
} satisfies Record<string, DocEntry>;
/** The names MUSIC_FIELDS documents. */
export type MusicFieldName = keyof typeof MUSIC_FIELDS_TABLE;
export const MUSIC_FIELDS: Record<string, DocEntry> = MUSIC_FIELDS_TABLE;

/** Fields of v.* / visual.* (inside stitch). */
const VISUAL_FIELDS_TABLE = {
  progress: { sig: 'v.progress', text: 'How far through the current scene, from 0 to 1.' },
  elapsed: { sig: 'v.elapsed', text: 'Seconds since the current scene started.' },
  duration: { sig: 'v.duration', text: 'Length of the current scene in seconds.' },
} satisfies Record<string, DocEntry>;
/** The names VISUAL_FIELDS documents. */
export type VisualFieldName = keyof typeof VISUAL_FIELDS_TABLE;
export const VISUAL_FIELDS: Record<string, DocEntry> = VISUAL_FIELDS_TABLE;

/** What a picture source (s0 to s3) can do. Hydra's cameras, screens and streams are not supported yet. */
const SOURCE_FIELDS_TABLE = {
  initImage: {
    sig: 's0.initImage(url)',
    text: "Gives the source an image: its address ('https://…', on a site that lets other sites read it) or the image itself ('data:image/png;base64,…', which the editor shows folded; dropping an image file on the editor writes it). An animated GIF moves, in the script's time. Draw it with src(s0): it keeps its proportions, and the space around it is empty.",
    example: "s0.initImage('https://…/cat.png')\nsrc(s0).ascii().out()",
  },
  initVideo: {
    sig: 's0.initVideo(url)',
    text: "Gives the source a video by its address ('https://…/clip.mp4', on a site that lets other sites read it). It plays on its own, without sound and in a loop, not in step with the song. Draw it with src(s0), like an image.",
    example: "s0.initVideo('https://…/clip.mp4')\nsrc(s0, 'cover').out()",
  },
} satisfies Record<string, DocEntry>;
/** The names SOURCE_FIELDS documents. */
export type SourceFieldName = keyof typeof SOURCE_FIELDS_TABLE;
export const SOURCE_FIELDS: Record<string, DocEntry> = SOURCE_FIELDS_TABLE;

export interface FxDocs {
  /** Called on their own: osc(…), fbm(…), torusSdf(…). */
  sources: Record<string, DocEntry>;
  /** Called on a visual: .kaleid(…), .blend(…), .sphereMarch(…), and .out(). */
  methods: Record<string, DocEntry>;
}

const cached = new WeakMap<object, FxDocs>();
const ENGLISH = {};

/**
 * The visual primitives in the registry, with their signatures and texts: in English, or in the language of
 * `text` (a `DocsText`).
 */
export function fxDocs(text?: Pick<DocsText, 'fxText' | 'out' | 'templates'>): FxDocs {
  const key = text ?? ENGLISH;
  const hit = cached.get(key);
  if (hit) return hit;
  const texts: Record<string, string> = text?.fxText ?? FX_TEXT;
  const sigs = new Map<string, Set<string>>();
  const isSource = new Map<string, boolean>();
  for (const def of FxRegistry.list()) {
    const args = [...(def.chainArgs ?? []), ...def.params.map((p) => p.name.replace(/^p_/, '')), ...(def.textureArgs ?? [])];
    // src() is the stage picture; with a source it is that picture
    if (def.name === 'src') args.push('source?', 'fit?');
    if (!sigs.has(def.name)) sigs.set(def.name, new Set());
    sigs.get(def.name)!.add(`(${args.join(', ')})`);
    isSource.set(def.name, (isSource.get(def.name) ?? false) || def.category === 'source');
  }
  const sources: Record<string, DocEntry> = {};
  const methods: Record<string, DocEntry> = { out: text ? { ...OUT_ENTRY, text: text.out } : OUT_ENTRY };
  for (const [name, set] of sigs) {
    const about = texts[name] ?? (text?.templates.visualPrimitive ?? 'A visual primitive.');
    if (isSource.get(name)) sources[name] = { sig: [...set].map((s) => name + s).join('  or  '), text: about };
    else methods[name] = { sig: [...set].map((s) => `.${name}${s}`).join('  or  '), text: about };
  }
  const docs = { sources, methods };
  cached.set(key, docs);
  return docs;
}
