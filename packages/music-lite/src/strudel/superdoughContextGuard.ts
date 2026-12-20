/// <reference path="./strudel.d.ts" />
import {
  getAudioContext,
  getSuperdoughAudioController,
  setAudioContext,
  setSuperdoughAudioController,
  type SuperdoughController,
} from '@strudel/webaudio';

let contextGuardsInstalled = false;
const controllerByContext = new WeakMap<BaseAudioContext, SuperdoughController>();
const ORIGINAL_ONENDED = Symbol('originalOnended');

/** The controller that goes with `context` (the live one, or an export's chunk): a note's clean-up runs with it. */
export function rememberController(context: BaseAudioContext, controller: SuperdoughController): void {
  controllerByContext.set(context, controller);
}

/**
 * Superdough 1.3 assumes one AudioContext per page. An export runs one OfflineAudioContext per chunk next to
 * the live one, and two pieces of global state then break:
 *
 * 1. Filters, compressors and supersaw/wavetable oscillators are reused from one module-wide pool keyed by node
 *    type only. A note can be handed a node of another context; connecting it throws and the note is dropped.
 * 2. A note's clean-up runs from `onended` and builds helper nodes from the *current* global context; an event
 *    dispatched after its chunk finished rendering finds the next chunk (or the live context) there, and throws.
 *
 * Installed when Superdough boots, before any note: a note that is still sounding when an export starts has to
 * be cleaned up in its own context too, and its `onended` is only guarded if it was set after this. Kept: the
 * pool still holds offline nodes after an export, and live playback must skip them too. For live-only use both
 * guards are no-ops (every node belongs to the current context).
 */
export function guardSuperdoughContexts(): void {
  if (contextGuardsInstalled || typeof WeakRef === 'undefined' || typeof AudioNode === 'undefined') return;
  contextGuardsInstalled = true;

  const deref = WeakRef.prototype.deref;
  WeakRef.prototype.deref = function guardedDeref(this: WeakRef<WeakKey>) {
    const target = deref.call(this);
    return target instanceof AudioNode && target.context !== getAudioContext() ? undefined : target;
  };

  const desc = Object.getOwnPropertyDescriptor(AudioScheduledSourceNode.prototype, 'onended');
  if (!desc?.get || !desc.set) return;
  const { get, set } = desc;
  Object.defineProperty(AudioScheduledSourceNode.prototype, 'onended', {
    configurable: true,
    enumerable: desc.enumerable,
    get(this: AudioScheduledSourceNode & { [ORIGINAL_ONENDED]?: unknown }) {
      return ORIGINAL_ONENDED in this ? this[ORIGINAL_ONENDED] : get.call(this);
    },
    set(this: AudioScheduledSourceNode & { [ORIGINAL_ONENDED]?: unknown }, handler: unknown) {
      this[ORIGINAL_ONENDED] = handler;
      if (typeof handler !== 'function') {
        set.call(this, handler);
        return;
      }
      const node = this;
      set.call(this, function runInOwnContext(this: AudioScheduledSourceNode, ev: Event) {
        const own = controllerByContext.get(node.context);
        const current = getAudioContext();
        if (!own || node.context === current) return (handler as (e: Event) => unknown).call(this, ev);
        const currentController = getSuperdoughAudioController();
        setAudioContext(node.context);
        setSuperdoughAudioController(own);
        try {
          return (handler as (e: Event) => unknown).call(this, ev);
        } finally {
          setAudioContext(current);
          setSuperdoughAudioController(currentController);
        }
      });
    },
  });
}
