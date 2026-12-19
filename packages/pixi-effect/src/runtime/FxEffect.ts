import type { FxEffectOptions, FxEffectStats, FxPassList } from '@cymal/fxlang/types';
import { Assets, ImageSource, Texture, VideoSource } from 'pixi.js';
import { BUILTIN_TEXTURE_URLS } from '../font/builtinTextures';
import { FxFilter, type FxTextureInput } from './FxFilter';
import { FxParams } from './FxParams';
import { gifFrameAt, isGifUrl } from './gifFrames';

/** How many loaded script pictures an effect keeps (a song's scenes may each bring their own). */
const MAX_PICTURES = 8;

/** What a loaded picture gives the filter, and how to let go of it. */
interface Loaded {
  texture: FxTextureInput;
  destroy(): void;
}

/** A picture a pass list brought along: an image, or a video with the element that plays it. */
interface Picture {
  loaded: Loaded | null;
  video: HTMLVideoElement | null;
  ready: Promise<void>;
}

/** Another site's file can only become a texture when that site allows it (CORS), and only when asked this way. */
const CROSS_ORIGIN = 'anonymous';

function still(texture: Texture): Loaded {
  return { texture, destroy: () => texture.destroy(true) };
}

async function loadImage(url: string): Promise<Loaded> {
  if (isGifUrl(url)) return loadGif(url);
  const element = new Image();
  if (!url.startsWith('data:')) element.crossOrigin = CROSS_ORIGIN;
  element.src = url;
  await element.decode();
  return still(new Texture({ source: new ImageSource({ resource: element }) }));
}

/**
 * A GIF with all its frames, the one showing chosen by the effect's time: it moves at the script's
 * `speed`, and a frame of an export shows the same picture each time. The decoder is only fetched
 * when a script brings a GIF. Every frame is kept as a full picture, so a long GIF takes memory.
 */
async function loadGif(url: string): Promise<Loaded> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`The GIF could not be loaded (${response.status}).`);
  const [{ GifSource }, buffer] = await Promise.all([import('pixi.js/gif'), response.arrayBuffer()]);
  const gif = GifSource.from(buffer);
  const { frames } = gif;
  return {
    texture: frames.length === 1 ? frames[0].texture : (seconds) => frames[gifFrameAt(frames, seconds)].texture,
    destroy: () => gif.destroy(),
  };
}

/** A video that plays on its own, muted and in a loop (what a browser lets start without a tap), as Hydra's does. */
function createVideo(url: string): HTMLVideoElement {
  const element = document.createElement('video');
  if (!url.startsWith('data:')) element.crossOrigin = CROSS_ORIGIN;
  element.muted = true;
  element.loop = true;
  element.playsInline = true;
  element.preload = 'auto';
  element.src = url;
  return element;
}

/**
 * The texture follows the video's frames while it plays; destroying it stops and unloads the video.
 * Resolves once the first frame is there to draw (WebGPU refuses to copy from a video before that).
 * The failure is listened for here: VideoSource.load() can miss an error that comes early and then
 * never settles.
 */
async function loadVideo(element: HTMLVideoElement): Promise<Loaded> {
  const failed = new Promise<never>((_, reject) => {
    element.addEventListener('error', () => reject(new Error(element.error?.message || 'The video could not be loaded.')), {
      once: true,
    });
  });
  const firstFrame = new Promise<void>((resolve) => {
    if (element.readyState >= element.HAVE_CURRENT_DATA) resolve();
    else element.addEventListener('loadeddata', () => resolve(), { once: true });
  });
  const source = new VideoSource({ resource: element, autoLoad: false, autoPlay: false });
  try {
    await Promise.race([Promise.all([source.load(), firstFrame]), failed]);
  } catch (error) {
    source.destroy();
    throw error;
  }
  return still(new Texture({ source }));
}

/**
 * Top-level handle for a composable Pixi v8 effect.
 *
 * Does not require a `Renderer` at construction time so it can be created safely inside
 * React `useMemo` before `<Application>` finishes initializing.
 */
export class FxEffect {
  readonly params: FxParams;
  readonly filter: FxFilter;
  /** Names the host supplied itself: a built-in texture never replaces one of these. */
  private readonly hostTextures = new Set<string>();
  private readonly builtinLoads = new Map<string, Promise<void>>();
  /** Pictures pass lists brought along (`s0.initImage(...)`, `s0.initVideo(...)`), by kind and url, most recently used last. */
  private readonly pictures = new Map<string, Picture>();
  /**
   * Called when a picture a pass list brought along could not be loaded: the address is wrong, or its
   * site does not allow other sites to read the file. Without it the failure is a console warning.
   */
  onTextureError: ((name: string, error: unknown) => void) | null = null;
  /** Loads still under way, for `texturesReady()`. */
  private readonly pendingPictures = new Set<Promise<void>>();
  private destroyed = false;
  private current: FxPassList;

  constructor(passList: FxPassList, options: FxEffectOptions = {}) {
    this.params = new FxParams(passList);
    this.filter = new FxFilter(passList, this.params, options);
    this.current = passList;
    this.loadBuiltinTextures(passList);
    this.loadListPictures(passList);
  }

  get time(): number {
    return this.filter.time;
  }

  set time(seconds: number) {
    this.filter.time = seconds;
  }

  get stats(): FxEffectStats {
    return this.filter.stats;
  }

  /** Hot-swap the effect's PassList, preserving matching parameter values and cached shaders. */
  setPassList(next: FxPassList): void {
    this.params.syncFromPassList(next);
    this.filter.setPassList(next);
    this.current = next;
    this.loadBuiltinTextures(next);
    this.loadListPictures(next);
  }

  /**
   * Supply a texture a script refers to by name, e.g. a font atlas of your own for
   * `.ascii({ font: 'aa' })`: `effect.setTexture('aa', texture)`. `null` takes it away. The effect does not destroy it.
   */
  setTexture(name: string, texture: Texture | null): void {
    if (texture) this.hostTextures.add(name);
    else this.hostTextures.delete(name);
    this.filter.setTexture(name, texture);
  }

  /**
   * Resolves once the textures the pass lists so far need without the host are there: built-in ones
   * (`font: true`) and the pictures a script brought along (`s0.initImage(...)`, `s0.initVideo(...)`: a
   * video's first frame). One that could not be loaded counts as done.
   */
  async texturesReady(): Promise<void> {
    await Promise.all([...this.builtinLoads.values(), ...this.pendingPictures]);
  }

  /**
   * Load and bind the pictures `list` brings along. A picture is kept by its url, so going back and
   * forth between scenes, or recompiling a script whose picture did not change, loads nothing; the
   * oldest are dropped past MAX_PICTURES, and one that failed is not kept, so the next list tries again.
   * Until a picture is loaded its passes keep what was bound under that name (nothing, the first time).
   */
  private loadListPictures(list: FxPassList): void {
    const inUse = new Set<string>();
    for (const [name, desc] of Object.entries(list.textures ?? {})) {
      if (this.hostTextures.has(name)) continue;
      const key = 'video' in desc ? `video:${desc.video}` : `image:${desc.image}`;
      inUse.add(key);
      let picture = this.pictures.get(key);
      if (picture) {
        this.pictures.delete(key);
      } else {
        const video = 'video' in desc ? createVideo(desc.video) : null;
        const entry: Picture = { loaded: null, video, ready: Promise.resolve() };
        const load = video ? loadVideo(video) : loadImage((desc as { image: string }).image);
        entry.ready = load
          .then(
            (loaded) => {
              if (this.destroyed || this.pictures.get(key) !== entry) loaded.destroy();
              else entry.loaded = loaded;
            },
            (error) => {
              if (this.pictures.get(key) === entry) this.pictures.delete(key);
              if (this.destroyed) return;
              if (this.onTextureError) this.onTextureError(name, error);
              else console.warn(`[pixi-effect] could not load the picture of "${name}"`, error);
            },
          )
          .finally(() => this.pendingPictures.delete(entry.ready));
        this.pendingPictures.add(entry.ready);
        picture = entry;
      }
      this.pictures.set(key, picture);
      const bound = picture;
      void bound.ready.then(() => {
        // bind only if this list is still the one in use and the host has not taken the name
        if (bound.loaded && this.current === list && !this.hostTextures.has(name)) this.filter.setTexture(name, bound.loaded.texture);
        if (bound.video) this.playVideosInUse();
      });
    }
    for (const [key, picture] of this.pictures) {
      if (this.pictures.size <= MAX_PICTURES) break;
      if (inUse.has(key)) continue;
      this.pictures.delete(key);
      void picture.ready.then(() => picture.loaded?.destroy());
    }
    this.playVideosInUse();
  }

  /** Videos play only while the list in use reads them: the others wait, paused, in case their scene comes back. */
  private playVideosInUse(): void {
    const inUse = new Set(Object.values(this.current.textures ?? {}).map((desc) => ('video' in desc ? desc.video : null)));
    for (const [key, { video, loaded }] of this.pictures) {
      // not before it is loaded: loading restarts the element, which would stop it again
      if (!video || !loaded) continue;
      if (!inUse.has(key.slice('video:'.length))) video.pause();
      // a refusal to start (a browser's autoplay rule) leaves the first frame showing
      else if (video.paused) void video.play().catch(() => {});
    }
  }

  /** Start loading the built-in textures `list` reads and the host has not supplied. Until one arrives its passes read an empty texture. */
  private loadBuiltinTextures(list: FxPassList): void {
    for (const pass of list.passes) {
      for (const ref of Object.values(pass.inputs)) {
        if (!ref.startsWith('$tex:')) continue;
        const name = ref.slice(5);
        const url = BUILTIN_TEXTURE_URLS[name];
        if (!url || this.hostTextures.has(name) || this.builtinLoads.has(name)) continue;
        this.builtinLoads.set(
          name,
          Assets.load<Texture>(url).then(
            (texture) => {
              if (!this.destroyed && !this.hostTextures.has(name)) this.filter.setTexture(name, texture);
            },
            (error) => console.warn(`[pixi-effect] could not load the built-in texture "${name}"`, error),
          ),
        );
      }
    }
  }

  /** Forget stateful history (feedback trails) without touching params or shaders. */
  resetState(): void {
    this.filter.resetState();
  }

  destroy(): void {
    this.destroyed = true;
    for (const picture of this.pictures.values()) picture.loaded?.destroy();
    this.pictures.clear();
    this.filter.destroy();
  }
}
