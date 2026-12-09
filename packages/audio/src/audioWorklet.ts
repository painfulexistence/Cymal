/** Telling a missing AudioWorklet apart from a real failure, so it shows as one clear warning. */

let audioWorkletWarned = false;

/**
 * Whether this page can run AudioWorklets. Browsers expose them only in a secure context (HTTPS or
 * localhost), so a dev server opened on a phone through `http://<LAN IP>` has none, and superdough's
 * worklet-based sounds and effects fail.
 */
export function hasAudioWorklet(): boolean {
  return typeof AudioWorkletNode !== 'undefined';
}

/** Warn once that AudioWorklets are missing, and why. */
export function warnNoAudioWorklet(): void {
  if (audioWorkletWarned) return;
  audioWorkletWarned = true;
  console.warn(
    `[audio] AudioWorkletNode is not available${
      typeof isSecureContext !== 'undefined' && !isSecureContext
        ? ' because this page is not a secure context (HTTPS or localhost)'
        : ''
    }. Sounds and effects that use AudioWorklets will stay silent. On a phone, open the dev server over HTTPS.`,
  );
}

/**
 * Handle a note that failed to play. A missing AudioWorklet becomes one warning instead of an error
 * per note; any other failure is rethrown so it still surfaces.
 */
export function reportNoteError(err: unknown): void {
  if (!hasAudioWorklet() && err instanceof ReferenceError && /AudioWorkletNode/.test(err.message)) {
    warnNoAudioWorklet();
    return;
  }
  throw err;
}

/** Run `play` (one superdough note), sending its failure, sync or async, through `reportNoteError`. */
export function playNote(play: () => unknown): void {
  try {
    const result = play();
    if (result instanceof Promise) result.catch(reportNoteError);
  } catch (err) {
    reportNoteError(err);
  }
}
