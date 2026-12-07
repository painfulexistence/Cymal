/**
 * Resuming an `AudioContext` that iOS took away.
 *
 * Locking an iPhone (or a call, or another app taking the route) tears the audio session down and
 * does not give it back. What the page sees, measured on a device:
 *
 *   visibilitychange -> hidden    state=interrupted      <- locked
 *   visibilitychange -> visible   state=interrupted      <- unlocked, still gone
 *   resume()                      InvalidStateError      <- refused in this state
 *                                 state=suspended        <- only now resumable
 *   ...                           state=suspended        30s later, silent
 *
 * Two things follow. `interrupted` is WebKit-only and transitional: `resume()` throws on it, so the
 * state to act on is `suspended`, which is why a plain `state === 'suspended'` check is right about
 * *what* and wrong about *when* — at `visibilitychange` the context has not reached it yet. And
 * nothing reaches it again on its own, so waiting for one event and giving up leaves the page
 * silent for good.
 *
 * So: resume on `statechange` rather than guessing a moment, and keep listening.
 */

/** Whether `resume()` would be accepted now. `interrupted` is excluded: it throws InvalidStateError. */
export function needsResume(ctx: Pick<AudioContext, "state">): boolean {
  return ctx.state === "suspended";
}

/**
 * Resume `ctx` if it is suspended. Returns whether it is running afterwards.
 *
 * iOS also refuses `resume()` until a user gesture, so a rejection is not a fault — the next tap
 * retries. It is swallowed and reported through the return value so a caller can tell "running"
 * from "still waiting".
 */
export async function resumeIfNeeded(ctx: AudioContext): Promise<boolean> {
  if (!needsResume(ctx)) return ctx.state === "running";
  try {
    // Chrome/Safari leave `ctx.resume()` pending indefinitely when called without a user gesture;
    // cap the wait so background `load()` / `ensureSuperdough()` can never deadlock.
    await Promise.race([
      ctx.resume(),
      new Promise<void>((resolve) => setTimeout(resolve, 250)),
    ]);
  } catch {
    // Refused (no gesture yet, or the session is still gone): a later statechange or tap retries.
  }
  return ctx.state === "running";
}

/**
 * Keep `ctx` running across OS interruptions, and return the teardown.
 *
 * An interruption arrives as `interrupted` and only becomes resumable a moment later, after the
 * page is already visible again — so this listens to `statechange` for the whole life of the
 * context instead of sampling the state once. Pass `onChange` to observe the transitions.
 */
export function keepAudioRunning(
  ctx: AudioContext,
  onChange?: (state: AudioContextState) => void,
): () => void {
  const onStateChange = () => {
    onChange?.(ctx.state);
    if (needsResume(ctx)) void resumeIfNeeded(ctx);
  };
  ctx.addEventListener("statechange", onStateChange);
  // The context may already be suspended when this attaches (a resume that was refused earlier).
  if (needsResume(ctx)) void resumeIfNeeded(ctx);
  return () => ctx.removeEventListener("statechange", onStateChange);
}
