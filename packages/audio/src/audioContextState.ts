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
 *
 * The cause is in WebKit: its shared audio destination keeps a "started" flag after the device failed
 * to start or the system stopped it, so `resume()` resolves without starting anything, and only
 * `suspend()` clears the flag (WebKit/WebKit#82056). Older iOS will keep the bug for a long time.
 */

/** Milliseconds between the samples of the clock of a running context. */
const WATCH_INTERVAL_MS = 1000;

/**
 * Milliseconds without the clock moving on after which a running context is taken to be silent. A playing
 * clock moves on every render quantum (a few milliseconds, some tens with a large buffer), and no two taps
 * come closer than this.
 */
const STALL_MS = 100;

/** Milliseconds after which a reconnect stops holding back later taps: WebKit can leave a suspend() pending. */
const RECONNECT_LIMIT_MS = 1000;

/**
 * The events of a committed tap or key press in which iOS reliably grants user activation for
 * `AudioContext.resume()`. `touchstart` is intentionally omitted: inside scrollable/editable UI
 * (e.g. CodeMirror) or during double-tap gestures, iOS WebKit may withhold activation on `touchstart`,
 * which would trip `reconnectTimer` and skip the valid `touchend`/`click` of the very same tap.
 */
const GESTURES = ["touchend", "click", "mousedown", "keydown"] as const;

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

/** Attach the listeners that keep `ctx` running; `keepAudioRunning` shares one attachment per context. */
function attachKeeper(
  ctx: AudioContext,
  onChange: (state: AudioContextState) => void,
): () => void {
  /** The clock, and when it was first seen at that value, or undefined while it doesn't run. */
  let sample: { time: number; at: number } | undefined;
  /** Set while a reconnect is in flight, so the other events of the same tap skip it. */
  let reconnectTimer: ReturnType<typeof setTimeout> | undefined;
  /** Counts the reconnects, so one that was given up or outlived the teardown does nothing more. */
  let reconnectId = 0;

  const state = () => ctx.state as AudioContextState | "interrupted";
  const hidden = () => typeof document !== "undefined" && document.hidden;

  const takeSample = () => {
    sample = { time: ctx.currentTime, at: performance.now() };
  };

  /** Sample the clock, keeping when it was first seen at its value while it stands still. */
  const checkClock = () => {
    if (state() !== "running" || hidden()) {
      // A stop resets the device, so start over once it runs again
      sample = undefined;
      return;
    }
    if (sample === undefined || ctx.currentTime !== sample.time) takeSample();
  };
  const watchTimer = setInterval(checkClock, WATCH_INTERVAL_MS);

  /** Whether the context runs while its clock hasn't moved on for `STALL_MS`. */
  const stalled = () =>
    state() === "running" &&
    sample !== undefined &&
    ctx.currentTime === sample.time &&
    performance.now() - sample.at >= STALL_MS;

  /**
   * Suspend, then resume once that has settled: a resume() made before the suspend() settles leaves
   * the output closed. The other events of the same tap are skipped until the resume settles, or for
   * at most `RECONNECT_LIMIT_MS`.
   */
  const reconnect = async () => {
    const id = ++reconnectId;
    reconnectTimer = setTimeout(() => {
      reconnectTimer = undefined;
      reconnectId++;
    }, RECONNECT_LIMIT_MS);
    try {
      await ctx.suspend();
      if (id !== reconnectId || hidden()) return;
      await ctx.resume();
    } catch {
      // Refused: the next tap tries again
    } finally {
      if (id === reconnectId) {
        clearTimeout(reconnectTimer);
        reconnectTimer = undefined;
      }
    }
  };

  const onGesture = () => {
    if (reconnectTimer !== undefined) return;
    const current = state();
    // While still interrupted, WebKit can leave a suspend() pending, so only try resume() then
    if (current === "interrupted") void ctx.resume().catch(() => {});
    else if (current === "suspended" || stalled()) void reconnect();
  };

  const onStateChange = () => {
    onChange(ctx.state);
    // A resume can report `running` while the output stays closed, so sample the clock from that moment
    if (ctx.state === "running") takeSample();
    else sample = undefined;
    // A reconnect's own suspend lands here too: it resumes by itself once that has settled
    if (reconnectTimer === undefined && needsResume(ctx)) void resumeIfNeeded(ctx);
  };

  ctx.addEventListener("statechange", onStateChange);
  if (typeof document !== "undefined") {
    for (const type of GESTURES) document.addEventListener(type, onGesture, true);
  }
  if (ctx.state === "running") takeSample();
  // The context may already be suspended when this attaches (a resume that was refused earlier).
  if (needsResume(ctx)) void resumeIfNeeded(ctx);

  return () => {
    ctx.removeEventListener("statechange", onStateChange);
    if (typeof document !== "undefined") {
      for (const type of GESTURES) document.removeEventListener(type, onGesture, true);
    }
    clearInterval(watchTimer);
    clearTimeout(reconnectTimer);
    reconnectTimer = undefined;
    reconnectId++;
  };
}

/** One attachment per context, with the callers still holding it. */
const keepers = new WeakMap<
  AudioContext,
  { refs: number; listeners: Set<(state: AudioContextState) => void>; detach: () => void }
>();

/**
 * Keep `ctx` running across OS interruptions, and return the teardown.
 *
 * An interruption arrives as `interrupted` and only becomes resumable a moment later, after the
 * page is already visible again — so this listens to `statechange` for the whole life of the
 * context instead of sampling the state once. Pass `onChange` to observe the transitions.
 *
 * It also listens to taps and key presses, since iOS may only let the context start again inside
 * one. A tap reconnects (suspends, then resumes once that has settled) a context that is
 * `suspended`, or one that runs but whose clock hasn't moved on for `STALL_MS`. That is told at the
 * tap, from a sample of the clock taken when it starts running and each second after, so a context
 * whose clock moves, such as one that iOS brought back by itself, is never reconnected. While still
 * `interrupted`, a tap only tries `resume()`.
 *
 * Engines that share one context (music, Superdough, sound effects) can each call this: the context is
 * watched once, so a tap reconnects it once, and it stops being watched when the last caller tears down.
 */
export function keepAudioRunning(
  ctx: AudioContext,
  onChange?: (state: AudioContextState) => void,
): () => void {
  let keeper = keepers.get(ctx);
  if (!keeper) {
    const listeners = new Set<(state: AudioContextState) => void>();
    const detach = attachKeeper(ctx, (state) => listeners.forEach((fn) => fn(state)));
    keeper = { refs: 0, listeners, detach };
    keepers.set(ctx, keeper);
  }
  const held = keeper;
  held.refs++;
  // A wrapper per call, so the same callback passed twice is removed once per teardown
  const listener = onChange ? (state: AudioContextState) => onChange(state) : undefined;
  if (listener) held.listeners.add(listener);

  let released = false;
  return () => {
    if (released) return;
    released = true;
    if (listener) held.listeners.delete(listener);
    if (--held.refs === 0) {
      held.detach();
      keepers.delete(ctx);
    }
  };
}
