/**
 * Recovering an AudioContext after iOS interrupts the audio session.
 *
 * Measured on an iPhone, locking and unlocking the screen:
 *
 *   visibilitychange -> hidden    state=interrupted
 *   visibilitychange -> visible   state=interrupted      (still gone)
 *   resume()                      InvalidStateError      (refused in this state)
 *                                 state=suspended        (only now resumable)
 *   ... 30s later                 state=suspended, silent
 *
 * `interrupted` is WebKit-only, transitional, and throws on `resume()`; `suspended` is the state
 * that can be resumed, and it is reached *after* the page is visible again. So resuming once on
 * `visibilitychange` is too early, and nothing gets there again on its own.
 */
import { expect, test, vi } from "vitest";
import {
  keepAudioRunning,
  needsResume,
  resumeIfNeeded,
} from "../src/audioContextState.ts";

test("suspended is the resumable state", () => {
  expect(needsResume({ state: "suspended" })).toBe(true);
});

test("interrupted is not resumable — resume() throws InvalidStateError on it", () => {
  // The transition seen on the device: acting here is what produced the refusal
  expect(needsResume({ state: "interrupted" })).toBe(false);
});

test("running and closed do not need a resume", () => {
  expect(needsResume({ state: "running" })).toBe(false);
  expect(needsResume({ state: "closed" })).toBe(false);
});

test("resumeIfNeeded resumes a suspended context and reports running", async () => {
  const ctx = {
    state: "suspended",
    resume: async () => {
      ctx.state = "running";
    },
  };
  await expect(resumeIfNeeded(ctx)).resolves.toBe(true);
});

test("a refused resume reports false instead of throwing", async () => {
  // iOS refuses until a user gesture; a statechange handler must not treat that as a fault
  const ctx = {
    state: "suspended",
    resume: async () => {
      throw new DOMException("not allowed", "NotAllowedError");
    },
  };
  await expect(resumeIfNeeded(ctx)).resolves.toBe(false);
});

test("keepAudioRunning resumes on the statechange that follows an interruption", async () => {
  // Replays the device sequence: interrupted while hidden, then suspended once visible again
  const listeners = new Set();
  const ctx = {
    state: "running",
    resume: vi.fn(async () => {
      ctx.state = "running";
    }),
    addEventListener: (_t, fn) => listeners.add(fn),
    removeEventListener: (_t, fn) => listeners.delete(fn),
  };
  const seen = [];
  const stop = keepAudioRunning(ctx, (s) => seen.push(s));
  const fire = () => listeners.forEach((fn) => fn());

  ctx.state = "interrupted";
  fire();
  expect(ctx.resume).not.toHaveBeenCalled(); // would have thrown InvalidStateError

  ctx.state = "suspended";
  fire();
  await vi.waitFor(() => expect(ctx.resume).toHaveBeenCalledTimes(1));
  expect(ctx.state).toBe("running");
  expect(seen).toEqual(["interrupted", "suspended"]);

  stop();
  expect(listeners.size).toBe(0);
});

test("keepAudioRunning resumes a context that is already suspended when it attaches", async () => {
  const ctx = {
    state: "suspended",
    resume: vi.fn(async () => {
      ctx.state = "running";
    }),
    addEventListener: () => {},
    removeEventListener: () => {},
  };
  keepAudioRunning(ctx);
  await vi.waitFor(() => expect(ctx.resume).toHaveBeenCalledTimes(1));
});
