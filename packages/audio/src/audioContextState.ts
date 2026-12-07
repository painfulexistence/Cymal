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
 *
 * The state is not the whole story either. Measured on iOS Safari and Chrome for iOS, without a
 * native shell reactivating the session: after an unlock or an alarm the context can report
 * `running` while its output device stays closed. `currentTime` stands still and nothing plays,
 * and a plain `resume()` changes nothing. What reopens the device is `suspend()`, awaited, then
 * `resume()`, inside a tap. Safari can even stop the output on an alarm without any event, so the
 * clock is the only reliable sign.
 */

/** Milliseconds after a resume within which a running context must have moved its clock on. */
const STALL_CHECK_MS = 300;

/** Milliseconds between the checks that a running context still moves its clock on. */
const WATCH_INTERVAL_MS = 1000;

/** The events of a tap or key press, in which iOS lets a context resume. */
const GESTURES = ["touchstart", "touchend", "mousedown", "keydown"] as const;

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
 *
 * It also listens to taps and key presses, since iOS may only let the context start again inside
 * one. A context is marked for a reconnect when it reports `interrupted`, or when it runs without
 * moving its clock on (checked every second, and shortly after each resume). The next tap then
 * suspends it and resumes it once that has settled, which reopens the output device. A running
 * clock clears the mark: once the clock moves on, the output is back, including after an
 * interruption that iOS recovered from by itself, so no tap reconnects without need.
 */
export function keepAudioRunning(
  ctx: AudioContext,
  onChange?: (state: AudioContextState) => void,
): () => void {
  let needsReconnect = false;
  let reconnecting = false;
  let watchTimer: ReturnType<typeof setInterval> | undefined;
  let stallTimer: ReturnType<typeof setTimeout> | undefined;
  /** The clock at the last check, or undefined when there is nothing to compare with. */
  let watchTime: number | undefined;

  const state = () => ctx.state as AudioContextState | "interrupted";
  const hidden = () => typeof document !== "undefined" && document.hidden;

  /** Mark or clear the reconnect from how far the clock moved since the last check. */
  const checkClock = () => {
    if (state() !== "running") {
      clearInterval(watchTimer);
      watchTimer = undefined;
      watchTime = undefined;
      return;
    }
    if (hidden()) {
      watchTime = undefined;
      return;
    }
    const time = ctx.currentTime;
    if (watchTime !== undefined) needsReconnect = time === watchTime;
    watchTime = time;
  };

  const startWatch = () => {
    if (watchTimer !== undefined) return;
    watchTime = undefined;
    watchTimer = setInterval(checkClock, WATCH_INTERVAL_MS);
  };

  /** iOS can let a resume() fulfil and report `running` while the output stays closed. */
  const checkStall = () => {
    clearTimeout(stallTimer);
    watchTime = ctx.currentTime;
    stallTimer = setTimeout(() => {
      stallTimer = undefined;
      checkClock();
    }, STALL_CHECK_MS);
  };

  const resume = async () => {
    try {
      await ctx.resume();
    } catch {
      // Refused: the next tap retries
      return;
    }
    if (state() === "running") {
      startWatch();
      checkStall();
    }
  };

  /**
   * Suspend, then resume once that has settled: a resume() made before the suspend() settles leaves
   * the output closed. The other events of the same tap are skipped until it is done.
   */
  const reconnect = async () => {
    reconnecting = true;
    try {
      await ctx.suspend();
      if (hidden()) return;
      await ctx.resume();
      if (state() === "running") {
        needsReconnect = false;
        startWatch();
        checkStall();
      }
    } catch {
      // Refused: still marked, so the next tap tries again
    } finally {
      reconnecting = false;
    }
  };

  const onGesture = () => {
    if (reconnecting) return;
    const current = state();
    // While still interrupted, WebKit can leave a suspend() pending, so only try resume() then
    if (needsReconnect && current !== "interrupted") void reconnect();
    else if (current === "suspended" || current === "interrupted") void resume();
  };

  const onStateChange = () => {
    onChange?.(ctx.state);
    const current = state();
    if (current === "interrupted") needsReconnect = true;
    if (current === "running") startWatch();
    // A reconnect's own suspend lands here too: it resumes by itself once that has settled
    if (!reconnecting && needsResume(ctx)) void resumeIfNeeded(ctx);
  };

  ctx.addEventListener("statechange", onStateChange);
  if (typeof document !== "undefined") {
    for (const type of GESTURES) document.addEventListener(type, onGesture, true);
  }
  if (state() === "running") startWatch();
  // The context may already be suspended when this attaches (a resume that was refused earlier).
  if (needsResume(ctx)) void resumeIfNeeded(ctx);

  return () => {
    ctx.removeEventListener("statechange", onStateChange);
    if (typeof document !== "undefined") {
      for (const type of GESTURES) document.removeEventListener(type, onGesture, true);
    }
    clearInterval(watchTimer);
    clearTimeout(stallTimer);
    watchTimer = undefined;
  };
}
