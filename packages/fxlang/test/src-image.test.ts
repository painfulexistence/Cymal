import { describe, expect, it } from 'vitest';
import { compileFxSource, FxPrimitiveRegistry } from '../src/compiler';
import { registerBuiltinPrimitives } from '../src/primitives';

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

function compile(src: string) {
  const registry = new FxPrimitiveRegistry();
  registerBuiltinPrimitives(registry);
  return compileFxSource(src, { registry }).passList;
}

describe('src(s0): an image the script brings along', () => {
  it('reads the image as a texture and lists it in the pass list', () => {
    const list = compile(`s0.initImage('${PNG}')\nsrc(s0).out()`);
    expect(list.passes).toHaveLength(1);
    const [pass] = list.passes;
    // the pass's fx_main is the image and nothing else (clamped, as every pass that writes to the screen)
    expect(pass.glsl).toMatch(/vec4 fx_main\(vec2 uv\) \{\n\s*return [^;]*fx_image_s0_contain\(uv\)[^;]*;/);
    expect(pass.wgsl).toMatch(/fn fx_main\(uv: vec2<f32>\) -> vec4<f32> \{\n\s*return [^;]*fx_image_s0_contain\(uv\)[^;]*;/);
    // the helper is defined before fx_main, and reads the image's size to keep its proportions
    for (const code of [pass.glsl, pass.wgsl!]) {
      expect(code.search(/(vec4|fn) fx_image_s0_contain\(/)).toBeLessThan(code.search(/(vec4|fn) fx_main\(/));
      expect(code).toContain('uTexSize_s0');
    }
    expect(pass.resources.textures).toEqual(['s0']);
    expect(pass.inputs.s0).toBe('$tex:s0');
    expect(list.textures).toEqual({ s0: { image: PNG } });
    expect(JSON.parse(JSON.stringify(list))).toEqual(list);
  });

  it('feeds the steps after it, a multipass one included', () => {
    const list = compile(`s0.initImage('${PNG}')\nsrc(s0).hue(0.2).ascii().out()`);
    expect(list.passes).toHaveLength(4);
    const [image, edge] = list.passes;
    expect(image.inputs.s0).toBe('$tex:s0');
    expect(image.glsl).toContain('fx_prim_hue(fx_image_s0_contain(uv)');
    expect(edge.inputs.fx_input).toBe(image.output);
  });

  it('works inside another chain, next to the stage picture', () => {
    const list = compile(`s1.initImage('${PNG}')\nsrc().blend(src(s1), 0.5).out()`);
    const [pass] = list.passes;
    expect(pass.glsl).toContain('fx_image_s1_contain(uv)');
    expect(pass.glsl).toContain('fx_prim_src(uv)');
    expect(pass.resources.textures).toEqual(['s1']);
    expect(list.textures).toEqual({ s1: { image: PNG } });
  });

  it('gives passes with different images different shader keys', () => {
    const key = (n: string) => compile(`${n}.initImage('${PNG}')\nsrc(${n}).out()`).passes[0].key;
    expect(key('s0')).not.toBe(key('s1'));
    expect(key('s0')).not.toBe(compile('src().out()').passes[0].key);
  });

  it('fits the image three ways: contain (default), cover, stretch', () => {
    const glsl = (fit: string) => compile(`s0.initImage('${PNG}')\nsrc(s0${fit}).out()`).passes[0];
    expect(glsl(", 'cover'").glsl).toContain('fx_image_s0_cover(uv)');
    expect(glsl(", 'stretch'").glsl).toContain('fx_image_s0_stretch(uv)');
    expect(glsl(", 'contain'").key).toBe(glsl('').key);
    expect(glsl(", 'cover'").key).not.toBe(glsl('').key);
    expect(() => glsl(", 'fill'")).toThrow(/'contain', 'cover' or 'stretch'/);
  });

  it('defines a fit once when the same image is used twice', () => {
    const [pass] = compile(`s0.initImage('${PNG}')\nsrc(s0).blend(src(s0).scale(2), 0.5).out()`).passes;
    expect(pass.glsl.match(/vec4 fx_image_s0_contain\(/g)).toHaveLength(1);
    expect(pass.resources.textures).toEqual(['s0']);
  });

  it('leaves src() as the stage picture, with no texture list', () => {
    const list = compile('src().out()');
    expect(list.passes[0].resources.textures).toEqual([]);
    expect(list.textures).toBeUndefined();
  });

  it('takes an image by its address too', () => {
    const at = (url: string) => compile(`s0.initImage('${url}')\nsrc(s0).out()`).textures;
    expect(at('https://example.com/cat.png')).toEqual({ s0: { image: 'https://example.com/cat.png' } });
    expect(at('/images/cat.webp')).toEqual({ s0: { image: '/images/cat.webp' } });
    expect(at('cat.jpg')).toEqual({ s0: { image: 'cat.jpg' } });
  });

  it('refuses what is not an image or an address, and says so', () => {
    expect(() => compile("s0.initImage('data:text/html;base64,AAAA')\nsrc(s0).out()")).toThrow(/data:image/);
    expect(() => compile("s0.initImage('blob:https://example.com/1234')\nsrc(s0).out()")).toThrow(/https/);
    expect(() => compile("s0.initImage('')\nsrc(s0).out()")).toThrow(/s0\.initImage\(\) takes/);
    expect(() => compile('s0.initImage()\nsrc(s0).out()')).toThrow(/s0\.initImage\(\) takes/);
    expect(() => compile('s0.initCam()\nsrc(s0).out()')).toThrow(/initCam.*not supported/);
    expect(() => compile('s0.initScreen()\nsrc(s0).out()')).toThrow(/initScreen.*not supported/);
  });

  it('s0.initVideo(url): a video is read like an image, and listed as a video', () => {
    const list = compile("s0.initVideo('https://example.com/clip.mp4')\nsrc(s0, 'cover').out()");
    const [pass] = list.passes;
    expect(pass.glsl).toContain('fx_image_s0_cover(uv)');
    expect(pass.resources.textures).toEqual(['s0']);
    expect(pass.inputs.s0).toBe('$tex:s0');
    expect(list.textures).toEqual({ s0: { video: 'https://example.com/clip.mp4' } });
    expect(JSON.parse(JSON.stringify(list))).toEqual(list);
  });

  it('compiles the same shader for a video as for an image', () => {
    const image = compile(`s0.initImage('${PNG}')\nsrc(s0).out()`).passes[0];
    const video = compile("s0.initVideo('clip.webm')\nsrc(s0).out()").passes[0];
    expect(video.key).toBe(image.key);
  });

  it('keeps what a source was given last', () => {
    const video = compile(`s0.initImage('${PNG}')\ns0.initVideo('clip.mp4')\nsrc(s0).out()`);
    expect(video.textures).toEqual({ s0: { video: 'clip.mp4' } });
    const image = compile(`s0.initVideo('clip.mp4')\ns0.initImage('${PNG}')\nsrc(s0).out()`);
    expect(image.textures).toEqual({ s0: { image: PNG } });
  });

  it('refuses a video that is not an address, and says so', () => {
    expect(() => compile("s0.initVideo('blob:https://example.com/1234')\nsrc(s0).out()")).toThrow(/s0\.initVideo\(\) takes/);
    expect(() => compile(`s0.initVideo('${PNG}')\nsrc(s0).out()`)).toThrow(/s0\.initVideo\(\) takes/);
    expect(() => compile('s0.initVideo()\nsrc(s0).out()')).toThrow(/s0\.initVideo\(\) takes/);
  });

  it('asks for initImage when the source has no image', () => {
    expect(() => compile('src(s0).out()')).toThrow(/s0\.initImage.*s0\.initVideo/);
    expect(() => compile('src(3).out()')).toThrow(/src\(\) takes/);
  });

  it('lets a script use the names for its own values', () => {
    expect(() => compile('const s0 = 10\nosc(s0).out()')).not.toThrow();
  });
});
