import { describe, expect, test } from 'vitest';
import { STARTER_TRACKS } from '../starterTracks';
import { golfOverlay, MAX_OVERLAY_LENGTH, MUSIC_ALIASES } from './golfOverlay';

describe('golfOverlay', () => {
  test('shows the snippet golfed, with the music language\'s short aliases', () => {
    expect(golfOverlay('// drums\nconst drums = sound("bd*4,  ~ sd").lpf(800).orbit(1)\n$: drums.gain(0.50)\n')).toBe(
      'let _=s("bd*4, ~ sd").lp(800).o(1);$:_.gain(.5)',
    );
    expect(golfOverlay('  ')).toBeNull();
  });

  test('methods used often are called through short names', () => {
    const short = golfOverlay('$: stack(s("bd").gain(1), s("sd").gain(0.5), s("hh").gain(0.2), s("oh").gain(0.1), s("cp").gain(0.3), s("rim").gain(0.4))')!;
    expect(short).toMatch(/^let (.)='gain';\$:stack\(s\("bd"\)\[\1\]\(1\)/);
  });

  test('code that does not parse is shown as written', () => {
    expect(golfOverlay('s("bd" +')).toBe('s("bd" +');
  });

  test('new names never take a music function\'s name', () => {
    // A snippet's music names are bound around it, so a `let s` would collide with `s`
    const code = Array.from({ length: 60 }, (_, i) => `const longName${i} = ${i}`).join('\n');
    const short = golfOverlay(code)!;
    for (const name of ['s', 'n', 'note', 'stack', 'cat', 'saw', 'tri', 'rand', 'pure', 'chord', 'sound']) {
      expect(short).not.toMatch(new RegExp(`let ${name}=`));
    }
  });

  // #220: the overlay is drawn as text on the stage, so an image a snippet carries (megabytes of
  // base64) used to cover the stage with the text's dark backdrop.
  test('an image the snippet carries is shown as its size, not its base64', () => {
    const payload = 'iVBORw0KGgo'.repeat(40000); // 440,000 characters
    const short = golfOverlay(`s0.initImage('data:image/png;base64,${payload}')\nsrc(s0).ascii().out()`)!;
    expect(short).not.toContain(payload.slice(0, 64));
    expect(short).toContain('data:image/png;base64,… 322.3 KB');
    expect(short).toContain('.ascii().out()');
    expect(short.length).toBeLessThan(200);
    // code that does not parse takes the other path, and is folded too
    const broken = golfOverlay(`s0.initImage('data:image/png;base64,${payload}') +`)!;
    expect(broken.length).toBeLessThan(200);
  });

  test('a very long snippet is cut off rather than filling the stage', () => {
    const long = golfOverlay(Array.from({ length: 3000 }, (_, i) => `$: s("bd sd hh cp ${i}")`).join('\n'))!;
    expect(long.length).toBeLessThanOrEqual(MAX_OVERLAY_LENGTH);
    expect(long.endsWith(' …')).toBe(true);
  });

  test('every alias is shorter', () => {
    for (const [from, to] of Object.entries({ ...MUSIC_ALIASES.methods, ...MUSIC_ALIASES.globals })) {
      expect(to.length).toBeLessThan(from.length);
    }
  });

  test('the starters get shorter', () => {
    for (const t of STARTER_TRACKS) expect(golfOverlay(t.code)!.length).toBeLessThan(t.code.length);
  });
});
