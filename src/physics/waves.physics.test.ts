import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeStandingWave,
  computeStandingBlurFactor,
  evaluateLongitudinalParticle,
  evaluateStandingWave,
  evaluateTransverseWave,
  findFirstCrestCm,
  findLongitudinalZones,
  STANDING_STRING_LENGTH_CM,
  STANDING_WAVE_SPEED_CMS,
  standingHarmonicFrequency,
  wavelengthCm,
} from './waves.physics';

test('transverse wave satisfies spatial periodicity lambda = v/f and vertical velocity derivative', () => {
  const params = { amplitudeCm: 8, frequencyHz: 1.5, speedCmS: 90 };
  const lambda = wavelengthCm(params.speedCmS, params.frequencyHz);
  assert.equal(lambda, 60);

  const s1 = evaluateTransverseWave(14.5, 0.37, params);
  const s2 = evaluateTransverseWave(14.5 + lambda, 0.37, params);
  assert.ok(Math.abs(s1.u - s2.u) < 1e-11);
  assert.ok(Math.abs(s1.vy - s2.vy) < 1e-10);

  // Finite-difference check for vy = du/dt
  const dt = 1e-6;
  const sPlus = evaluateTransverseWave(22, 0.4 + dt, params).u;
  const sMinus = evaluateTransverseWave(22, 0.4 - dt, params).u;
  const numericVy = (sPlus - sMinus) / (2 * dt);
  const analyticalVy = evaluateTransverseWave(22, 0.4, params).vy;
  assert.ok(Math.abs(numericVy - analyticalVy) < 1e-4);
});

test('findFirstCrestCm locates an exact wave crest within [xMin, xMin + lambda)', () => {
  const params = { amplitudeCm: 6, frequencyHz: 1.25, speedCmS: 100 };
  const crestX = findFirstCrestCm(0.63, params, 20);
  const { u } = evaluateTransverseWave(crestX, 0.63, params);
  assert.ok(crestX >= 20 && crestX < 100);
  assert.ok(Math.abs(u - params.amplitudeCm) < 1e-10);
});

test('longitudinal wave keeps particle ordering monotonic and locates compression/rarefaction zones', () => {
  const params = { amplitudeCm: 5, frequencyHz: 2.0, speedCmS: 80 };
  // Neighboring equilibrium particles never cross over even at high amplitude
  let prevX = -Infinity;
  for (let x0 = 0; x0 <= 120; x0 += 2) {
    const p = evaluateLongitudinalParticle(x0, 0.45, params);
    assert.ok(p.x > prevX, `Particle crossed over at x0=${x0}`);
    prevX = p.x;
  }

  const zones = findLongitudinalZones(0.45, params, 0, 120);
  assert.ok(zones.compressionsCm.length >= 2);
  assert.ok(zones.rarefactionsCm.length >= 2);

  // At compression center, strain is negative (minimum); at rarefaction center, strain is positive (maximum)
  const compStrain = evaluateLongitudinalParticle(zones.compressionsCm[0], 0.45, params).strain;
  const rareStrain = evaluateLongitudinalParticle(zones.rarefactionsCm[0], 0.45, params).strain;
  assert.ok(compStrain < -0.1);
  assert.ok(rareStrain > 0.1);
});

test('standing wave fixed-fixed has exact nodes at both ends for harmonics n=1..4', () => {
  for (const n of [1, 2, 3, 4]) {
    const f = standingHarmonicFrequency(n, 'fixed-fixed', 100, 100);
    const params = {
      amplitudeCm: 5,
      frequencyHz: f,
      speedCmS: 100,
      lengthCm: 100,
      boundary: 'fixed-fixed' as const,
    };

    for (const t of [0, 0.13, 0.41, 0.77]) {
      const left = evaluateStandingWave(0, t, params);
      const right = evaluateStandingWave(100, t, params);
      assert.ok(Math.abs(left.yTotal) < 1e-11, `Left not a node for n=${n}`);
      assert.ok(Math.abs(right.yTotal) < 1e-11, `Right not a node for n=${n}`);
    }

    const info = analyzeStandingWave(params);
    assert.equal(info.isResonant, true);
    assert.equal(info.harmonicIndex, n);
    assert.equal(info.nodePositionsCm.length, n + 1);
    assert.equal(info.antinodePositionsCm.length, n);
  }
});

test('standing wave fixed-free has node at left and antinode at right for harmonics n=1..4', () => {
  for (const n of [1, 2, 3, 4]) {
    const f = standingHarmonicFrequency(n, 'fixed-free', 100, 100);
    const params = {
      amplitudeCm: 5,
      frequencyHz: f,
      speedCmS: 100,
      lengthCm: 100,
      boundary: 'fixed-free' as const,
    };

    let maxRightAmp = 0;
    for (let i = 0; i < 60; i++) {
      const t = i * 0.03;
      const left = evaluateStandingWave(0, t, params);
      const right = evaluateStandingWave(100, t, params);
      assert.ok(Math.abs(left.yTotal) < 1e-11, `Left not a node for fixed-free n=${n}`);
      maxRightAmp = Math.max(maxRightAmp, Math.abs(right.yTotal));
    }
    // Right free end achieves full 2A antinode amplitude
    assert.ok(maxRightAmp > 9.5, `Expected right antinode near 10cm, got ${maxRightAmp}`);

    const info = analyzeStandingWave(params);
    assert.equal(info.isResonant, true);
    assert.equal(info.harmonicIndex, n);
    assert.equal(info.nodePositionsCm.length, n);
    assert.equal(info.antinodePositionsCm.length, n);
  }
});

test('high-frequency standing wave harmonics up to n=8 fall within 0.5-30 Hz and resolve accurately', () => {
  for (const n of [1, 2, 3, 4, 6, 8]) {
    const fFixed = standingHarmonicFrequency(n, 'fixed-fixed');
    assert.ok(fFixed >= 0.5 && fFixed <= 30, `fixed-fixed n=${n} out of range: ${fFixed}`);
    const infoFixed = analyzeStandingWave({
      amplitudeCm: 6,
      frequencyHz: fFixed,
      speedCmS: STANDING_WAVE_SPEED_CMS,
      lengthCm: STANDING_STRING_LENGTH_CM,
      boundary: 'fixed-fixed',
    });
    assert.equal(infoFixed.isResonant, true);
    assert.equal(infoFixed.harmonicIndex, n);
    assert.equal(infoFixed.nodePositionsCm.length, n + 1);
    assert.equal(infoFixed.antinodePositionsCm.length, n);

    const fFree = standingHarmonicFrequency(n, 'fixed-free');
    assert.ok(fFree >= 0.5 && fFree <= 30, `fixed-free n=${n} out of range: ${fFree}`);
    const infoFree = analyzeStandingWave({
      amplitudeCm: 6,
      frequencyHz: fFree,
      speedCmS: STANDING_WAVE_SPEED_CMS,
      lengthCm: STANDING_STRING_LENGTH_CM,
      boundary: 'fixed-free',
    });
    assert.equal(infoFree.isResonant, true);
    assert.equal(infoFree.harmonicIndex, n);
  }
});

test('fixed-free standing wave keeps left end x=0 pinned to driver even off-resonance (e.g. 4.75 Hz)', () => {
  const params = {
    amplitudeCm: 6,
    frequencyHz: 4.75,
    speedCmS: STANDING_WAVE_SPEED_CMS,
    lengthCm: STANDING_STRING_LENGTH_CM,
    boundary: 'fixed-free' as const,
  };
  for (const t of [0, 0.05, 0.17, 0.33, 0.61]) {
    const left = evaluateStandingWave(0, t, params);
    assert.ok(Math.abs(left.yTotal) < 1e-11, `Expected yTotal(0, ${t}) === 0, got ${left.yTotal}`);
  }
  const info = analyzeStandingWave(params);
  assert.equal(info.isResonant, false);
  assert.ok(info.nodePositionsCm.length >= 1 && Math.abs(info.nodePositionsCm[0]) < 1e-9);
});

test('computeStandingBlurFactor transitions smoothly from 0 at <=6.5 Hz to 1 at >=18 Hz', () => {
  assert.equal(computeStandingBlurFactor(0), 0);
  assert.equal(computeStandingBlurFactor(4.5), 0);
  assert.equal(computeStandingBlurFactor(6.5), 0);

  const midLow = computeStandingBlurFactor(9.0);
  const mid = computeStandingBlurFactor(12.25);
  const midHigh = computeStandingBlurFactor(15.5);
  assert.ok(midLow > 0 && midLow < mid && mid < midHigh && midHigh < 1);
  assert.ok(Math.abs(mid - 0.5) < 1e-6);

  assert.equal(computeStandingBlurFactor(18.0), 1);
  assert.equal(computeStandingBlurFactor(28.0), 1);

  // Slow-mo 0.25x at 18 Hz drops visual frequency to 4.5 Hz <= 6.5 Hz -> zero blur
  assert.equal(computeStandingBlurFactor(18.0 * 0.25), 0);
});
