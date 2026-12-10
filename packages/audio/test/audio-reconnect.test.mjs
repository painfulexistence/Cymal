/**
 * Reconnecting an AudioContext whose output iOS left closed.
 *
 * WebKit keeps its output device marked as started after the device failed to start or the system
 * stopped it, so `resume()` starts nothing until a `suspend()` clears that mark. Measured on iOS Safari
 * and Chrome for iOS: after a screen lock the context ends `suspended`, or `running` with `currentTime`
 * standing still; Safari can stop it on an alarm without any event. A tap that awaits `suspend()`,
 * then calls `resume()`, reopens the output.
 */
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { keepAudioRunning } from "../src/audioContextState.ts";

const stops = [];

/** A context whose suspend() and resume() settle at once and fire `statechange`, like Chrome's. */
function fakeContext(state = "running") {
  const listeners = new Set();
  const ctx = {
    state,
    currentTime: 0,
    calls: [],
    /** How many resume() calls to refuse, as iOS refuses one outside a tap */
    refuse: 0,
    addEventListener: (_type, fn) => listeners.add(fn),
    removeEventListener: (_type, fn) => listeners.delete(fn),
    setState(next) {
      ctx.state = next;
      listeners.forEach((fn) => fn());
    },
    suspend: vi.fn(async () => {
      ctx.calls.push("suspend");
      ctx.setState("suspended");
    }),
    resume: vi.fn(async () => {
      ctx.calls.push("resume");
      if (ctx.refuse > 0) {
        ctx.refuse--;
        throw new DOMException("Failed to start the audio device", "InvalidStateError");
      }
      ctx.setState("running");
    }),
    listeners,
  };
  return ctx;
}

function keep(ctx) {
  const stop = keepAudioRunning(ctx);
  stops.push(stop);
  return stop;
}

/** Let the promise chains of a reconnect run. */
async function settle() {
  for (let i = 0; i < 10; i++) await Promise.resolve();
}

async function tap(...types) {
  for (const type of types.length ? types : ["touchend"]) document.dispatchEvent(new Event(type));
  await settle();
}

/** Run the clock check once, with the clock moved on or standing still since the last one. */
async function check(ctx, moved) {
  if (moved) ctx.currentTime += 1;
  await vi.advanceTimersByTimeAsync(1000);
}

/** Let the clock stand still for two checks, as iOS does when the output stopped. */
async function stall(ctx) {
  await check(ctx, true);
  await check(ctx, false);
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  stops.splice(0).forEach((stop) => stop());
  delete document.hidden;
  vi.useRealTimers();
});

test("a screen lock: a tap only resumes while interrupted, then reconnects once suspended", async () => {
  const ctx = fakeContext();
  keep(ctx);

  ctx.setState("interrupted");
  ctx.refuse = 1;
  await tap();
  expect(ctx.calls).toEqual(["resume"]);

  // The interruption ends; the resume made outside a tap is refused
  ctx.refuse = 1;
  ctx.setState("suspended");
  await settle();
  ctx.calls.length = 0;
  await tap();

  expect(ctx.calls).toEqual(["suspend", "resume"]);
  expect(ctx.state).toBe("running");
});

test("a clock that stands still while running is reconnected on the next tap, without any event", async () => {
  const ctx = fakeContext();
  keep(ctx);

  await stall(ctx);
  await tap();

  expect(ctx.calls).toEqual(["suspend", "resume"]);
});

test("a clock that moves on again, as after iOS brought the output back, is left alone", async () => {
  const ctx = fakeContext();
  keep(ctx);

  await stall(ctx);
  await check(ctx, true);
  await tap();

  expect(ctx.calls).toEqual([]);
});

test("a resume that reports running with a still clock is reconnected on the next tap, without waiting for a check", async () => {
  const ctx = fakeContext();
  keep(ctx);

  // Suspended, then resumed outside a tap (as on focus): WebKit reports running but starts nothing
  ctx.setState("suspended");
  await settle();
  expect(ctx.state).toBe("running");
  ctx.calls.length = 0;
  await vi.advanceTimersByTimeAsync(200);
  await tap();

  expect(ctx.calls).toEqual(["suspend", "resume"]);
});

test("a tap within 100 ms of a resume does not take the clock for stalled", async () => {
  const ctx = fakeContext();
  keep(ctx);

  ctx.setState("suspended");
  await settle();
  ctx.calls.length = 0;
  await vi.advanceTimersByTimeAsync(50);
  await tap();

  expect(ctx.calls).toEqual([]);
});

test("an interruption that iOS ends by itself, as an alarm in Chrome, leaves the next tap alone", async () => {
  const ctx = fakeContext();
  keep(ctx);

  ctx.setState("interrupted");
  await check(ctx, false);
  ctx.setState("running");
  await check(ctx, true);
  await tap();

  expect(ctx.calls).toEqual([]);
});

test("no tap, no reconnect", async () => {
  const ctx = fakeContext();
  keep(ctx);

  await stall(ctx);
  await check(ctx, false);

  expect(ctx.calls).toEqual([]);
});

test("a reconnect that leaves the clock still is tried again on the next tap", async () => {
  const ctx = fakeContext();
  keep(ctx);

  await stall(ctx);
  await tap();
  await check(ctx, false);
  await check(ctx, false);
  await tap();

  expect(ctx.calls).toEqual(["suspend", "resume", "suspend", "resume"]);
});

test("the events of one tap reconnect once", async () => {
  const ctx = fakeContext();
  keep(ctx);

  await stall(ctx);
  await tap("touchstart", "touchend", "mousedown", "click");

  expect(ctx.calls).toEqual(["suspend", "resume"]);
});

test("a press held past the suspend still reconnects on release (#101)", async () => {
  // touchstart is not an activation-triggering event (touchend is). A reconnect started from it, with
  // the finger still down once suspend() settles, calls resume() without activation, and WebKit can
  // leave that pending: the reconnect lock would then skip the touchend and click of the same press.
  const ctx = fakeContext();
  keep(ctx);
  let activated = false;
  ctx.resume.mockImplementation(() => {
    ctx.calls.push("resume");
    // Pending, as WebKit leaves a resume() made without activation
    if (!activated) return new Promise(() => {});
    ctx.setState("running");
    return Promise.resolve();
  });

  await stall(ctx);
  // Finger down, and held while a suspend() would settle
  await tap("touchstart");
  // Finger up: the page has activation from here on
  activated = true;
  await tap("touchend", "mousedown", "click");

  expect(ctx.state).toBe("running");
  expect(ctx.calls).toEqual(["suspend", "resume"]);
});

test("later taps are skipped until the resume settles, not just the suspend", async () => {
  const ctx = fakeContext();
  keep(ctx);
  let release;
  ctx.resume.mockImplementationOnce(() => {
    ctx.calls.push("resume");
    return new Promise((resolve) => {
      release = () => {
        ctx.setState("running");
        resolve();
      };
    });
  });

  await stall(ctx);
  await tap();
  await tap("touchend", "mousedown");
  expect(ctx.calls).toEqual(["suspend", "resume"]);

  release();
  await settle();
  expect(ctx.state).toBe("running");
});

test("a failed suspend is tried again on the next tap", async () => {
  const ctx = fakeContext();
  keep(ctx);
  ctx.suspend.mockImplementationOnce(async () => {
    ctx.calls.push("suspend");
    throw new DOMException("Interrupted", "InvalidStateError");
  });

  await stall(ctx);
  await tap();
  await tap();

  expect(ctx.calls).toEqual(["suspend", "suspend", "resume"]);
  expect(ctx.state).toBe("running");
});

test("a suspend that never settles holds back later taps for a second at most", async () => {
  const ctx = fakeContext();
  keep(ctx);
  // WebKit parks a suspend() while the session is interrupted
  ctx.suspend.mockImplementationOnce(() => {
    ctx.calls.push("suspend");
    return new Promise(() => {});
  });

  await stall(ctx);
  await tap();
  await tap();
  expect(ctx.calls).toEqual(["suspend"]);

  await check(ctx, false);
  await tap();
  expect(ctx.calls).toEqual(["suspend", "suspend", "resume"]);
});

test("a suspend that settles after the limit is still followed by a resume", async () => {
  const ctx = fakeContext();
  keep(ctx);
  let release;
  // WebKit can park a suspend() past the limit, then stop the context once it settles
  ctx.suspend.mockImplementationOnce(() => {
    ctx.calls.push("suspend");
    return new Promise((resolve) => {
      release = () => {
        ctx.setState("suspended");
        resolve();
      };
    });
  });

  await stall(ctx);
  await tap();
  await vi.advanceTimersByTimeAsync(1000);
  release();
  await settle();

  expect(ctx.calls).toEqual(["suspend", "resume"]);
  expect(ctx.state).toBe("running");
});

test("the teardown during a reconnect resumes nothing and clears every timer", async () => {
  const ctx = fakeContext();
  const stop = keep(ctx);
  let release;
  ctx.suspend.mockImplementationOnce(() => {
    ctx.calls.push("suspend");
    return new Promise((resolve) => {
      release = resolve;
    });
  });

  await stall(ctx);
  await tap();
  stop();
  release();
  await settle();
  await tap();

  expect(ctx.calls).toEqual(["suspend"]);
  expect(ctx.listeners.size).toBe(0);
  expect(vi.getTimerCount()).toBe(0);
});

test("the clock is not checked while the page is hidden", async () => {
  const ctx = fakeContext();
  keep(ctx);

  Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
  await check(ctx, true);
  await check(ctx, false);
  await check(ctx, false);
  delete document.hidden;
  await tap();

  expect(ctx.calls).toEqual([]);
});

test("a tap without a stop and with a moving clock leaves the context alone", async () => {
  const ctx = fakeContext();
  keep(ctx);

  await check(ctx, true);
  await check(ctx, true);
  await tap("touchstart", "touchend", "mousedown", "keydown");

  expect(ctx.calls).toEqual([]);
});

test("engines sharing one context reconnect it once per tap", async () => {
  const ctx = fakeContext();
  keep(ctx);
  keep(ctx);
  keep(ctx);

  await stall(ctx);
  await tap();

  expect(ctx.calls).toEqual(["suspend", "resume"]);
  expect(ctx.listeners.size).toBe(1);
});

test("a shared context stays watched until the last engine tears down", async () => {
  const ctx = fakeContext();
  const seen = [];
  const report = (state) => seen.push(state);
  const stopMusic = keepAudioRunning(ctx, report);
  const stopSfx = keepAudioRunning(ctx, report);

  stopMusic();
  stopMusic(); // a second teardown of the same caller changes nothing
  await stall(ctx);
  await tap();
  expect(ctx.calls).toEqual(["suspend", "resume"]);
  // The callback given twice is still called for the caller that holds it, once
  expect(seen).toEqual(["suspended", "running"]);

  stopSfx();
  expect(ctx.listeners.size).toBe(0);
  expect(vi.getTimerCount()).toBe(0);
  await stall(ctx);
  await tap();
  expect(ctx.calls).toEqual(["suspend", "resume"]);
});
