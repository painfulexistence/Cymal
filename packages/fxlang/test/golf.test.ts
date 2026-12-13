// golfSnippet shortens a snippet without changing what it does: run both through runSnippet with music
// functions that record every call, and the tracks, tempo and visual must match.
import { describe, expect, test } from 'vitest';
import { fxReservedNames, golfSnippet, runSnippet, type GolfOptions } from '../src';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Rec = any;
const fmt = (a: unknown): string =>
  a && typeof a === 'object' && '__trace' in (a as object) ? (a as Rec).__trace : typeof a === 'function' ? 'fn' : JSON.stringify(a);
function rec(trace: string): Rec {
  return new Proxy(() => {}, {
    get(_t, prop) {
      if (prop === '__trace') return trace;
      if (typeof prop === 'symbol' || prop === 'then') return undefined;
      return (...args: unknown[]) => rec(`${trace}.${String(prop)}(${args.map(fmt).join(',')})`);
    },
    has: (_t, prop) => prop === '__trace',
  });
}

const MUSIC = ['note', 's', 'n', 'sound', 'stack', 'cat', 'slowcat', 'arrange', 'sine', 'saw', 'setcps'];
const isReserved = (name: string) => MUSIC.includes(name);
const ALIASES: GolfOptions['aliases'] = {
  methods: { lpf: 'lp', orbit: 'o', sound: 's', scale: 'sc' },
  globals: { sound: 's', slowcat: 'cat' },
};

function run(code: string) {
  const log: string[] = [];
  const values = MUSIC.map((name) =>
    name === 'sine' || name === 'saw'
      ? rec(name)
      : name === 'setcps'
        ? (v: unknown) => log.push(`setcps(${fmt(v)})`)
        : (...args: unknown[]) => rec(`${name}(${args.map(fmt).join(',')})`),
  );
  const isMusic = (v: unknown) => Boolean(v) && typeof v === 'function' && typeof (v as Rec).__trace === 'string';
  const { music, visual } = runSnippet(code, { music: { names: MUSIC, values, isMusic } });
  return { tracks: music.map(fmt), log, visual: visual ? JSON.stringify(visual.chain) : null };
}

function check(code: string, aliases: GolfOptions['aliases'] = ALIASES) {
  const result = golfSnippet(code, { isReserved, aliases });
  expect(run(result.code)).toEqual(run(code));
  expect(result.length).toBe(result.code.length);
  return result.code;
}

const SONG = `// demo
setcps(124/60/4)
const drums = stack(
  s("bd*4").gain(0.95),
  s("~ sd ~ sd").gain(0.75).room(0.25),
  s("hh*8").gain(0.28).hpf(6000),
)
const bass = note("<c2 c2 ab1 bb1>*8").sound("sawtooth").lpf(sine.range(420, 1400).slow(4)).gain(0.55).orbit(1)
const lead = note("c4 eb4 g4 bb4").s("triangle").delay(0.35).room(0.45).gain(0.42).orbit(2)
function pulse(amount) { return 1 + m.kick * amount }
$: stack(drums, bass, lead).gain(true ? 0.9 : 0.5)
osc(10, 0.1).scale(() => pulse(0.25)).kaleid(4).out()
`;

describe('golfSnippet', () => {
  test('a song keeps its tracks, tempo and visual, and gets much shorter and harder to read', () => {
    const short = check(SONG);
    expect(short.length).toBeLessThan(SONG.length * 0.75);
    expect(short).not.toContain('\n');
    expect(short).toMatch(/\[[_$a-zA-Z]\]\(/); // methods called through names: x[G](…)
    expect(short).toContain('.lp('); // aliases
    expect(short).toContain('=>1+m.kick*'); // the function became an arrow
    expect(short).toContain('!0'); // true
    expect(short).toContain('.scale('); // visual methods are left alone
    expect(short.match(/\blet\b/g)?.length).toBe(1); // one declaration for everything
  });

  test('never invents a name the runtime, the caller or the snippet uses', () => {
    const code = 'const longName = s("bd")\nconst other = a + b + c\nlongName';
    const short = golfSnippet(code, { isReserved }).code;
    for (const name of short.match(/let ([^=]+)=/)![1].split(',')) {
      expect(['a', 'b', 'c', ...MUSIC]).not.toContain(name);
      expect(fxReservedNames().has(name)).toBe(false);
    }
    expect(fxReservedNames().has('osc')).toBe(true);
  });

  test('keeps the keys of shorthand properties and patterns', () => {
    const short = check('const value = 1\nconst obj = { value }\nconst f = ({ value: v, depth = 2 }) => v + depth\n$: s("bd").gain(f(obj))');
    expect(short).toContain('{value:');
    expect(short).toContain('depth:');
  });

  test('shadowed names stay consistent', () => {
    check('const level = 1\nconst f = (level) => level * 2\nfunction g() { const level = 3; return level }\n$: s("bd").gain(f(level) + g())');
  });

  test('statements run on one line without changing how they parse', () => {
    check('let a = 1\nlet b = a\n++b\n$: s("bd").gain(b)');
    check('function f() {\n  return\n  42\n}\n$: s("bd").gain(f() ?? 1)');
    check('const t = `multi\n  line ${1 + 2} mini`\nconst r = /a+b/g\n$: s("bd").gain(r.test(t) ? 1 : 0)');
    check('if (true) { setcps(1) }\nfor (const x of [1]) setcps(x)\n$: note("c3")\n  .s("piano")\n  .room(0.5)');
  });

  test('a function used before its declaration stays a function', () => {
    const short = check('$: s("bd").gain(half(2))\nfunction half(x) { return x / 2 }');
    expect(short).toContain('function');
  });

  test('spaces that tokens need stay', () => {
    expect(golfSnippet('const v = a + +b - -c\nv').code).toContain('+ +b- -c');
    expect(golfSnippet('const n = 1 .toFixed(2)\nn').code).toContain('1 .toFixed');
  });

  test('leaves single-quoted strings and templates as they are (only double quotes are mini-notation)', () => {
    const short = golfSnippet("const a = 'x   y'\nconst b = `p   q`\nconst c = \"m   n\"\nf(a,b,c)").code;
    expect(short).toContain("'x   y'");
    expect(short).toContain('`p   q`');
    expect(short).toContain('"m n"');
  });

  test('numbers keep their value', () => {
    expect(golfSnippet('f(0.5, 1000, 1500, 0.001, 0x10, 10, 2.50, 1e21)').code).toBe('f(.5,1e3,1500,.001,0x10,10,2.5,1e21)');
  });

  test('aliases: methods only in calls, globals only when neither name is declared', () => {
    expect(golfSnippet('sound("bd").lpf(800)\nobj.lpf', { aliases: ALIASES }).code).toBe('s("bd").lp(800);obj.lpf');
    expect(golfSnippet('const cat = 1\nslowcat(cat)', { aliases: ALIASES }).code).toBe('let _=1;slowcat(_)');
  });

  test('repeated chain tails, chains around a literal, and literals become short names declared up front', () => {
    const tail = check(
      '$: stack(note("c3").s("pad").lpf(2000).room(0.6), note("e3").s("pad").lpf(2000).room(0.6), note("g3").s("pad").lpf(2000).room(0.6))',
    );
    expect(tail).toMatch(/^let (.)=x=>/);
    const hole = check('$: stack(s("bd*4").gain(0.75).room(0.3).orbit(2), s("sd*2").gain(0.75).room(0.3).orbit(2), s("hh*8").gain(0.75).room(0.3).orbit(2))');
    expect(hole).toMatch(/^let (.)=x=>s\(x\)/);
    const lit = check('$: stack(s("a").gain(0.375), s("b").room(0.375), s("c").delay(0.375), s("d").pan(0.375))');
    expect(lit).toMatch(/^let (.)=\.375/);
  });

  test('a piece that reads a parameter or a local stays where it is', () => {
    const code = check(
      'const voice = (g) => stack(s("bd").gain(0.9 * g).room(0.3).pan(0.4), s("sd").gain(0.9 * g).room(0.3).pan(0.4))\n$: voice(1)\n$: voice(0.5)',
    );
    expect(code).not.toMatch(/=x=>x\.gain\(\.9\*/);
    check('function f() { const k = 2; return s("a").gain(k).pan(0.25) }\nconst k = 3\n$: stack(f(), s("b").gain(k).pan(0.25), s("c").gain(k).pan(0.25))');
  });

  test('the last result is cached, and a syntax error throws', () => {
    const code = 'const abc = s("bd")\nabc';
    expect(golfSnippet(code)).toBe(golfSnippet(code));
    expect(() => golfSnippet('const = 1')).toThrow(SyntaxError);
  });
});
