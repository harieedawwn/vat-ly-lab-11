import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { shadeWaterPixelABGR } from './materials.ts';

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
});
