import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeInterferenceHyperbolas,
  evaluateRipplePoint,
  evaluateYoungIntensity,
  evaluateYoungScreenColor,
  getRippleSourcePositions,
  waterWavelengthCm,
  wavelengthToRgb,
  youngFringeSpacingMm,
} from './interference.physics';

test('ripple tank superposition is constructive on perpendicular bisector when deltaPhi=0 and destructive when deltaPhi=pi', () => {
  const inPhase = evaluateRipplePoint(12, 4, 0.25, {
    separationCm: 8,
    frequencyHz: 2.0,
    deltaPhiRad: 0,
  });
  assert.ok(Math.abs(inPhase.deltaDCm) < 1e-12);
  assert.ok(Math.abs(inPhase.localEnvelopeRatio - 1) < 1e-12);

  const antiPhase = evaluateRipplePoint(12, 4, 0.25, {
    separationCm: 8,
    frequencyHz: 2.0,
    deltaPhiRad: Math.PI,
  });
  assert.ok(Math.abs(antiPhase.uTotal) < 1e-12);
  assert.ok(antiPhase.localEnvelopeRatio < 1e-12);
});

test('computed hyperbola curves satisfy exact constant path difference d2 - d1', () => {
  const params = { separationCm: 9, frequencyHz: 2.0, deltaPhiRad: 0 };
  const lambda = waterWavelengthCm(params.frequencyHz); // 3.0 cm
  const { s1, s2 } = getRippleSourcePositions(params.separationCm);
  const curves = computeInterferenceHyperbolas(params, 40);

  const firstMax = curves.find((c) => c.type === 'max' && c.order === 1);
  assert.ok(firstMax && firstMax.points.length > 5);

  for (const pt of firstMax.points) {
    const d1 = Math.hypot(pt.xCm - s1.xCm, pt.yCm - s1.yCm);
    const d2 = Math.hypot(pt.xCm - s2.xCm, pt.yCm - s2.yCm);
    assert.ok(
      Math.abs(d2 - d1 - lambda) < 1e-9,
      `Expected d2 - d1 = ${lambda}, got ${d2 - d1}`
    );
  }
});

test('Young double slit fringe spacing and intensity maxima/minima are exact', () => {
  const iMm = youngFringeSpacingMm(600, 1.0, 2.0);
  assert.ok(Math.abs(iMm - 1.2) < 1e-12);

  // Central maximum y = 0 => I = 1
  assert.ok(Math.abs(evaluateYoungIntensity(0, 600, 1.0, 2.0) - 1) < 1e-12);
  // First dark fringe y = i / 2 => I = 0
  assert.ok(evaluateYoungIntensity(0.6, 600, 1.0, 2.0) < 1e-12);
  // First bright fringe y = i => high intensity (modulated slightly by sinc^2 envelope)
  const i1 = evaluateYoungIntensity(1.2, 600, 1.0, 2.0);
  assert.ok(i1 > 0.88 && i1 < 1.0);
});

test('Dan Bruton wavelengthToRgb maps spectrum accurately and white-light mode produces pure white central fringe', () => {
  const violet = wavelengthToRgb(410);
  const green = wavelengthToRgb(530);
  const red = wavelengthToRgb(660);

  assert.ok(violet.b > 180 && violet.r > 80 && violet.g === 0);
  assert.ok(green.g === 255 && green.b === 0);
  assert.ok(red.r === 255 && red.g === 0 && red.b === 0);

  const centerWhite = evaluateYoungScreenColor(0, {
    wavelengthNm: 550,
    slitSeparationMm: 0.8,
    screenDistanceM: 1.5,
    isWhiteLight: true,
  });
  assert.equal(centerWhite.r, 255);
  assert.equal(centerWhite.g, 255);
  assert.equal(centerWhite.b, 255);
});
