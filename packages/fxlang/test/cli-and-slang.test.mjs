import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import {
  getDefaultSlangCacheDir,
  getSlangReleaseAsset,
  SLANG_VERSION,
} from '../scripts/slangCompiler.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CLI_PATH = path.resolve(__dirname, '../scripts/cli.mjs');

const tempDirs = [];

function makeTempDir() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fxlang-cli-test-'));
  tempDirs.push(dir);
  return dir;
}

function runCli(args, input) {
  try {
    const stdout = execFileSync(process.execPath, [CLI_PATH, ...args], {
      input,
      encoding: 'utf-8',
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    return { status: 0, stdout, stderr: '' };
  } catch (err) {
    return {
      status: err.status ?? 1,
      stdout: String(err.stdout ?? ''),
      stderr: String(err.stderr ?? ''),
    };
  }
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('slangCompiler auto-download metadata', () => {
  it.each([
    ['darwin', 'arm64', `slang-${SLANG_VERSION}-macos-aarch64.tar.gz`, 'tar.gz', 'bin/slangc'],
    ['darwin', 'x64', `slang-${SLANG_VERSION}-macos-x86_64.tar.gz`, 'tar.gz', 'bin/slangc'],
    ['linux', 'x64', `slang-${SLANG_VERSION}-linux-x86_64.tar.gz`, 'tar.gz', 'bin/slangc'],
    ['linux', 'arm64', `slang-${SLANG_VERSION}-linux-aarch64.tar.gz`, 'tar.gz', 'bin/slangc'],
    ['win32', 'x64', `slang-${SLANG_VERSION}-windows-x86_64.zip`, 'zip', 'bin/slangc.exe'],
    ['win32', 'arm64', `slang-${SLANG_VERSION}-windows-aarch64.zip`, 'zip', 'bin/slangc.exe'],
  ])('resolves %s/%s release asset', (platform, arch, expectedName, expectedType, expectedBin) => {
    const asset = getSlangReleaseAsset(platform, arch, SLANG_VERSION);
    expect(asset).not.toBeNull();
    expect(asset.assetName).toBe(expectedName);
    expect(asset.archiveType).toBe(expectedType);
    expect(asset.binaryRelPath).toBe(expectedBin);
    expect(asset.url).toBe(
      `https://github.com/shader-slang/slang/releases/download/v${SLANG_VERSION}/${expectedName}`,
    );
  });

  it('returns null for unsupported platform/arch', () => {
    expect(getSlangReleaseAsset('freebsd', 'x64')).toBeNull();
  });

  it('respects FXLANG_SLANG_CACHE_DIR when set', () => {
    const prev = process.env.FXLANG_SLANG_CACHE_DIR;
    try {
      process.env.FXLANG_SLANG_CACHE_DIR = '/tmp/custom-slang-cache';
      expect(getDefaultSlangCacheDir()).toBe(path.resolve('/tmp/custom-slang-cache'));
    } finally {
      if (prev === undefined) delete process.env.FXLANG_SLANG_CACHE_DIR;
      else process.env.FXLANG_SLANG_CACHE_DIR = prev;
    }
  });
});

describe('fxlang standalone AOT CLI', () => {
  it('prints help with --help', () => {
    const res = runCli(['--help']);
    expect(res.status).toBe(0);
    expect(res.stdout).toContain('fxlang compile');
  });

  it('compiles a .fx file to a JSON PassList (-o)', () => {
    const dir = makeTempDir();
    const inFile = path.join(dir, 'glow.fx');
    const outFile = path.join(dir, 'out/glow.passlist.json');
    fs.writeFileSync(inFile, 'src().hue(0.25).filmGrain(0.04, 24.0).out()\n', 'utf-8');

    const res = runCli(['compile', inFile, '-o', outFile]);
    expect(res.status).toBe(0);

    const parsed = JSON.parse(fs.readFileSync(outFile, 'utf-8'));
    expect(parsed.version).toBe(1);
    expect(parsed.output).toBe('screen');
    expect(parsed.passes).toHaveLength(1);
    expect(parsed.passes[0].glsl).toContain('fx_prim_hue');
    expect(parsed.passes[0].wgsl).toContain('fx_prim_hue');
  });

  it('compiles from stdin (-) to stdout with --no-wgsl and --minify', () => {
    const res = runCli(['compile', '-', '--no-wgsl', '--minify'], 'src().hue(0.5).out()');
    expect(res.status).toBe(0);
    expect(res.stdout.trim().split('\n')).toHaveLength(1);
    const parsed = JSON.parse(res.stdout);
    expect(parsed.passes).toHaveLength(1);
    expect(parsed.passes[0].glsl).toContain('fx_prim_hue');
    expect(parsed.passes[0].wgsl).toBeUndefined();
  });

  it('infers TypeScript format from .ts output and supports --export-name and --no-fusion', () => {
    const dir = makeTempDir();
    const inFile = path.join(dir, 'chain.fx');
    const outFile = path.join(dir, 'chain.passlist.ts');
    fs.writeFileSync(inFile, 'src().hue(0.2).scale(1.1).out()\n', 'utf-8');

    const res = runCli([
      'compile',
      inFile,
      '-o',
      outFile,
      '--export-name',
      'myFxPassList',
      '--no-fusion',
    ]);
    expect(res.status).toBe(0);

    const ts = fs.readFileSync(outFile, 'utf-8');
    expect(ts).toContain('export const myFxPassList: FxPassList =');
    expect(ts).toContain('export default myFxPassList;');
    // --no-fusion emits 2 passes (hue + scale)
    expect(ts.match(/"key":/g)?.length).toBe(2);
  });

  it('fails cleanly on invalid arguments or parse errors', () => {
    expect(runCli(['unknown', 'a.fx']).status).not.toBe(0);
    expect(runCli(['compile', '-', '--format', 'xml'], 'src().out()').status).not.toBe(0);
    expect(
      runCli(['compile', '-', '--format', 'ts', '--export-name', '123bad'], 'src().out()').status,
    ).not.toBe(0);
    expect(runCli(['compile', '-'], 'src().unknownPrimitive()').status).not.toBe(0);
  });
});
