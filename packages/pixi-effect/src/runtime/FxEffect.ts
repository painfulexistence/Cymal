import type { FxEffectOptions, FxEffectStats, FxPassList } from '@cymal/fxlang/types';
import { Assets, ImageSource, Texture } from 'pixi.js';
import { BUILTIN_TEXTURE_URLS } from '../font/builtinTextures';
import { FxFilter } from './FxFilter';
import { FxParams } from './FxParams';

/** How many decoded script images an effect keeps (a song's scenes may each bring their own). */
const MAX_IMAGES = 8;

async function decodeImage(url: string): Promise<Texture> {
  const element = new Image();
  element.src = url;
  await element.decode();
  return new Texture({ source: new ImageSource({ resource: element }) });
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
  /** Images pass lists brought along (`s0.initImage(...)`), by their `data:` URL, most recently used last. */
  private readonly images = new Map<string, { texture: Texture | null; ready: Promise<void> }>();
  private destroyed = false;
  private current: FxPassList;

  constructor(passList: FxPassList, options: FxEffectOptions = {}) {
    this.params = new FxParams(passList);
    this.filter = new FxFilter(passList, this.params, options);
    this.current = passList;
    this.loadBuiltinTextures(passList);
    this.loadListImages(passList);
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
    this.loadListImages(next);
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
   * (`font: true`) and the images a script brought along (`s0.initImage(...)`).
   */
  async texturesReady(): Promise<void> {
    await Promise.all([...this.builtinLoads.values(), ...[...this.images.values()].map((image) => image.ready)]);
  }

  /**
   * Decode and bind the images `list` brings along. An image is kept by its `data:` URL, so going back
   * and forth between scenes, or recompiling a script whose image did not change, decodes nothing;
   * the oldest are dropped past MAX_IMAGES. Until an image is decoded its passes keep what was bound
   * under that name (nothing, the first time).
   */
  private loadListImages(list: FxPassList): void {
    for (const [name, { image: url }] of Object.entries(list.textures ?? {})) {
      if (this.hostTextures.has(name)) continue;
      let image = this.images.get(url);
      if (image) {
        this.images.delete(url);
      } else {
        const entry: { texture: Texture | null; ready: Promise<void> } = { texture: null, ready: Promise.resolve() };
        entry.ready = decodeImage(url).then(
          (texture) => {
            if (this.destroyed || this.images.get(url) !== entry) texture.destroy(true);
            else entry.texture = texture;
          },
          (error) => console.warn(`[pixi-effect] could not decode the image of "${name}"`, error),
        );
        image = entry;
      }
      this.images.set(url, image);
      const bound = image;
      void bound.ready.then(() => {
        // bind only if this list is still the one in use and the host has not taken the name
        if (bound.texture && this.current === list && !this.hostTextures.has(name)) this.filter.setTexture(name, bound.texture);
      });
    }
    const inUse = new Set(Object.values(list.textures ?? {}).map((t) => t.image));
    for (const [url, image] of this.images) {
      if (this.images.size <= MAX_IMAGES) break;
      if (inUse.has(url)) continue;
      this.images.delete(url);
      void image.ready.then(() => image.texture?.destroy(true));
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
    for (const image of this.images.values()) image.texture?.destroy(true);
    this.images.clear();
    this.filter.destroy();
  }
}
