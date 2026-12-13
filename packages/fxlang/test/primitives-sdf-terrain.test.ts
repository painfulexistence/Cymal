import { describe, expect, it } from 'vitest';
import { compileFxSource } from '../src';

const glsl = (src: string) => compileFxSource(src).passList.passes[0].glsl;

describe('2D shapes and their transforms', () => {
  it('rotates, scales and tiles a 2D SDF before shading', () => {
    const g = glsl('circleSdf(0.2).translate(0.5, 0).rotate(0, 0.3).scale(1.5).tile(0.5).shade().out()');
    for (const fn of ['fx_prim_translate2(', 'fx_prim_rotate(', 'fx_prim_scale(', 'fx_prim_tile(']) {
      expect(g).toContain(fn);
    }
  });
  it('rotates a scalar field before colouring it', () => {
    expect(glsl('fbm().rotate(0.4).palette().out()')).toContain('fx_prim_rotate(');
  });
  it('has segment, arc, triangle, ellipse and heart, and onion / round / intersect / smoothSubtract', () => {
    const g = glsl(
      'segmentSdf(-0.5, 0, 0.5, 0, 0.02).union(arcSdf(0.5, 0.5, 0.02, 0)).union(triangleSdf(0.3)).union(ellipseSdf(0.6, 0.3).onion(0.02))' +
        '.union(heartSdf(0.5).round(0.02)).intersect(circleSdf(0.9)).smoothSubtract(circleSdf(0.1), 0.05).shade().out()',
    );
    for (const fn of ['segmentSdf', 'arcSdf', 'triangleSdf', 'ellipseSdf', 'heartSdf', 'onion2', 'round2', 'intersect2', 'smoothSubtract2']) {
      expect(g).toContain(`fx_prim_${fn}(`);
    }
  });
});

describe('3D shapes and ops', () => {
  it('has capsule, cone, ellipsoid, link and hex prism, and round / onion / bend / polarRepeat / mirrors', () => {
    const g = glsl(
      'capsuleSdf(0.5, 0.2).union(coneSdf(0.5, 0.4, 0)).union(ellipsoidSdf(0.5, 0.3, 0.3)).union(linkSdf(0.3, 0.3, 0.08))' +
        '.union(hexPrismSdf(0.3, 0.5).round(0.03).onion(0.02)).translate(0.8, 0, 0).polarRepeat(7).bend(0.3).mirrorY().mirrorZ()' +
        '.smoothSubtract(sphereSdf(0.4), 0.1).smoothIntersect(sphereSdf(1.2), 0.1).march().out()',
    );
    for (const fn of ['capsuleSdf', 'coneSdf', 'ellipsoidSdf', 'linkSdf', 'hexPrismSdf', 'round3', 'onion3', 'bend', 'polarRepeat', 'mirrorY', 'mirrorZ', 'smoothSubtract3', 'smoothIntersect3']) {
      expect(g).toContain(`fx_prim_${fn}(`);
    }
  });
});

describe('terrain', () => {
  it('fbm and fbm3 take a seed', () => {
    expect(() => compileFxSource('fbm(4, 0.5, 2, 4, 0, 7).palette().out()')).not.toThrow();
    expect(() => compileFxSource('fbm3(4, 0.5, 2, 2, 0, 7).volumeMarch().out()')).not.toThrow();
  });
  it('has ridgedFbm, billowFbm and erodedFbm noise and terrace', () => {
    const g = glsl(
      'ridgedFbm(6, 0.5, 2, 3, 0, 4).terrace(8, 0.2).heightMarch().add(billowFbm().palette(), 0.2).add(erodedFbm().palette(), 0.2).out()',
    );
    for (const fn of ['ridgedFbm', 'billowFbm', 'erodedFbm', 'terrace']) expect(g).toContain(`fx_prim_${fn}(`);
  });
  it('heightMarch turns, tilts, and colours water, snow and rock', () => {
    const g = glsl(
      'fbm().heightMarch({ yaw: 0.4, pitch: -0.1, waterLevel: 0.8, waterColor: [0, 0.2, 0.3, 1], snowLine: 2.6, rockSlope: 0.35, detailAmount: 0.3, sunElevation: 0.4, sunAzimuth: 0.5 }).out()',
    );
    expect(g).toMatch(/waterLevel|tWater/);
  });
});
