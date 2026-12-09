import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  clearCleanStage,
  getCanvasTheme,
  shadeWaterPixelABGR,
} from './materials.ts';

function unpackABGR(px: number) {
  return {
    r: px & 0xff,
    g: (px >>> 8) & 0xff,
    b: (px >>> 16) & 0xff,
    a: (px >>> 24) & 0xff,
  };
}

describe('materials.ts', () => {
  it('shades water pixels with opaque alpha, brighter glare on light-facing slopes, and deeper troughs', () => {
    const flat = unpackABGR(shadeWaterPixelABGR(0, 0, 0));
    assert.equal(flat.a, 255);
    assert.ok(flat.b > flat.g && flat.g > flat.r, 'Base water tint should be deep teal-blue');

    // Slope facing upper-left key light (dhdx > 0, dhdy > 0 -> Nx < 0, Ny < 0 -> high dotL)
    const litSlope = unpackABGR(shadeWaterPixelABGR(0.35, 0.35, 0.4));
    const darkSlope = unpackABGR(shadeWaterPixelABGR(-0.35, -0.35, -0.4));

    const litLum = litSlope.r + litSlope.g + litSlope.b;
    const darkLum = darkSlope.r + darkSlope.g + darkSlope.b;
    assert.ok(litLum > darkLum * 2, 'Key-light-facing wave crest should have strong specular glare');
  });

  it('returns complete, distinct Light and Dark canvas themes from getCanvasTheme', () => {
    const light = getCanvasTheme(false);
    const dark = getCanvasTheme(true);

    const requiredKeys = [
      'stageBg',
      'surface',
      'surfaceMuted',
      'border',
      'ink',
      'inkSoft',
      'muted',
      'halo',
      'blue',
      'red',
      'green',
      'amber',
      'axis',
      'gridSubtle',
    ] as const;

    for (const key of requiredKeys) {
      assert.equal(typeof light[key], 'string', `light.${key} should be string`);
      assert.equal(typeof dark[key], 'string', `dark.${key} should be string`);
      assert.notEqual(light[key], dark[key], `${key} should differ between light and dark themes`);
    }

    assert.equal(light.stageBg, '#f8f9fb');
    assert.equal(dark.stageBg, '#131720');
  });

  it('clearCleanStage fills stageBg plus subtle corner vignette without drawing any grid strokes', () => {
    const fills: Array<{ style: unknown; x: number; y: number; w: number; h: number }> = [];
    const strokes: number[] = [];
    const stops: Array<[number, string]> = [];

    const mockObj = {
      fillStyle: '' as unknown,
      save() {},
      restore() {},
      fillRect(x: number, y: number, w: number, h: number) {
        fills.push({ style: mockObj.fillStyle, x, y, w, h });
      },
      stroke() {
        strokes.push(1);
      },
      createRadialGradient() {
        return {
          addColorStop(offset: number, color: string) {
            stops.push([offset, color]);
          },
        };
      },
    };
    const mockCtx = mockObj as unknown as CanvasRenderingContext2D;

    clearCleanStage(mockCtx, 800, 600, true);
    assert.equal(strokes.length, 0, 'Clean stage must not stroke checkered grid lines');
    assert.equal(fills.length, 2, 'Should fill stageBg and corner vignette');
    assert.equal(fills[0].style, '#131720');
    assert.equal(fills[0].w, 800);
    assert.equal(fills[0].h, 600);
    assert.equal(stops.length, 2);
  });
});
