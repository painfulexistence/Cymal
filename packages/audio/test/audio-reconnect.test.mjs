/**
 * Reconnecting an AudioContext whose output iOS left closed.
 *
 * Measured on iOS Safari and Chrome for iOS: after an unlock or an alarm the context can report
 * `running` while `currentTime` stands still and nothing plays. Safari can even stop it on an
 * alarm without any event. A tap that awaits `suspend()` then calls `resume()` reopens the output.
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

/** Let the clock run on, or stand still, for one watch interval. */
async function tick(ctx, advance) {
  ctx.currentTime += advance;
  await vi.advanceTimersByTimeAsync(1000);
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  stops.splice(0).forEach((stop) => stop());
  vi.useRealTimers();
});

test("a tap after an interruption suspends, then resumes", async () => {
  const ctx = fakeContext();
  keep(ctx);

  ctx.setState("interrupted");
  ctx.setState("running");
  await tap();

  expect(ctx.calls).toEqual(["suspend", "resume"]);
  expect(ctx.state).toBe("running");
});

test("while still interrupted a tap only resumes", async () => {
  // WebKit can leave a suspend() pending in this state
  const ctx = fakeContext();
  keep(ctx);

  ctx.state = "interrupted";
  ctx.setState("interrupted");
  ctx.resume.mockImplementationOnce(async () => {
    ctx.calls.push("resume");
    throw new DOMException("Failed to start the audio device", "InvalidStateError");
  });
  await tap();

  expect(ctx.calls).toEqual(["resume"]);
});

test("a running clock clears the mark, so a tap after iOS recovered by itself does nothing", async () => {
  const ctx = fakeContext();
  keep(ctx);

  ctx.setState("interrupted");
  ctx.setState("running");
  await tick(ctx, 1);
  await tick(ctx, 1);
  await tap();

  expect(ctx.calls).toEqual([]);
});

test("a clock that stands still while running is reconnected on the next tap, without any event", async () => {
  const ctx = fakeContext();
  keep(ctx);

  await tick(ctx, 1);
  await tick(ctx, 0);
  await tap();

  expect(ctx.calls).toEqual(["suspend", "resume"]);
});

test("no tap, no reconnect", async () => {
  const ctx = fakeContext();
  keep(ctx);

  await tick(ctx, 1);
  await tick(ctx, 0);
  await tick(ctx, 0);

  expect(ctx.calls).toEqual([]);
});

test("a reconnect that leaves the clock still is tried again on the next tap", async () => {
  const ctx = fakeContext();
  keep(ctx);

  ctx.setState("interrupted");
  ctx.setState("running");
  await tap();
  await vi.advanceTimersByTimeAsync(300);
  await tap();

  expect(ctx.calls).toEqual(["suspend", "resume", "suspend", "resume"]);
});

test("a reconnect whose clock moves on is not repeated", async () => {
  const ctx = fakeContext();
  keep(ctx);

  ctx.setState("interrupted");
  ctx.setState("running");
  await tap();
  ctx.currentTime += 0.3;
  await vi.advanceTimersByTimeAsync(300);
  await tap();

  expect(ctx.calls).toEqual(["suspend", "resume"]);
});

test("the events of one tap reconnect once", async () => {
  const ctx = fakeContext();
  keep(ctx);

  ctx.setState("interrupted");
  ctx.setState("running");
  await tap("touchstart", "touchend", "mousedown");

  expect(ctx.suspend).toHaveBeenCalledTimes(1);
});

test("a failed reconnect is tried again on the next tap", async () => {
  const ctx = fakeContext();
  keep(ctx);

  ctx.setState("interrupted");
  ctx.setState("running");
  ctx.resume.mockImplementationOnce(async () => {
    ctx.calls.push("resume");
    throw new DOMException("not allowed", "NotAllowedError");
  });
  await tap();
  await tap();

  expect(ctx.calls).toEqual(["suspend", "resume", "suspend", "resume"]);
  expect(ctx.state).toBe("running");
});

test("a tap without an interruption and with a moving clock leaves the context alone", async () => {
  const ctx = fakeContext();
  keep(ctx);

  await tick(ctx, 1);
  await tick(ctx, 1);
  await tap("touchstart", "touchend", "mousedown", "keydown");

  expect(ctx.calls).toEqual([]);
});

test("the teardown removes the tap listeners and the clock watch", async () => {
  const ctx = fakeContext();
  const stop = keep(ctx);

  ctx.setState("interrupted");
  ctx.setState("running");
  stop();
  await tap();

  expect(ctx.calls).toEqual([]);
  expect(ctx.listeners.size).toBe(0);
  expect(vi.getTimerCount()).toBe(0);
});
