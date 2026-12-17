// StrudelScheduler: IPatternScheduler on Strudel's Cyclist.
import { expect, test } from 'vitest';
import { StrudelScheduler } from '../src/strudel/index.ts';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test('StrudelScheduler hands over note onsets ahead of the clock, and its lookahead agrees with them', async () => {
  const ctx = new AudioContext();
  await ctx.resume();
  const notes = [];
  const scheduler = new StrudelScheduler({ getTime: () => ctx.currentTime, latency: 0.15, onNote: (n) => notes.push(n) });
  expect(await scheduler.setCode('setcps(1)\ns("bd sd hh sd")')).toEqual({ cps: 1 });
  expect(scheduler.cycleAt(ctx.currentTime)).toBeUndefined();

  await scheduler.start();
  const t0 = ctx.currentTime;
  const ahead = scheduler.query(t0 + 0.3, t0 + 0.8);
  await sleep(900);
  scheduler.stop();

  expect(notes.length).toBeGreaterThanOrEqual(3);
  for (const n of notes) {
    expect(['bd', 'sd', 'hh']).toContain(n.params.s);
    expect(n.duration).toBeCloseTo(0.25, 5); // a quarter cycle at 1 cps
    expect(n.cycle * 4).toBeCloseTo(Math.round(n.cycle * 4), 5);
  }
  // notes come in order, a quarter cycle apart
  for (let i = 1; i < notes.length; i++) expect(notes[i].time - notes[i - 1].time).toBeCloseTo(0.25, 2);

  // what the lookahead predicted is what was then handed over
  expect(ahead.length).toBeGreaterThan(0);
  for (const a of ahead) {
    const played = notes.find((n) => Math.abs(n.cycle - a.cycle) < 1e-6);
    expect(played?.params.s).toBe(a.params.s);
    expect(played.time).toBeCloseTo(a.time, 3);
  }
  expect(scheduler.query(t0, t0 + 1)).toEqual([]);
  await ctx.close();
});

test('StrudelScheduler: seek moves the clock while running; a new latency takes effect on the next start', async () => {
  const ctx = new AudioContext();
  await ctx.resume();
  const scheduler = new StrudelScheduler({ getTime: () => ctx.currentTime, latency: 0.15, onNote: () => {} });
  await scheduler.setCode('setcps(1)\ns("bd*4")');
  await scheduler.start();
  await sleep(100);
  scheduler.seek(10);
  expect(scheduler.cycleAt(ctx.currentTime)).toBeCloseTo(10, 1);

  scheduler.setLatency(0.22);
  expect(scheduler.latency).toBe(0.22);
  expect(scheduler.cycleAt(ctx.currentTime)).toBeUndefined(); // stopped until the next start
  await scheduler.start();
  await sleep(50);
  expect(scheduler.cycleAt(ctx.currentTime)).toBeGreaterThanOrEqual(0);
  scheduler.stop();
  await ctx.close();
});
