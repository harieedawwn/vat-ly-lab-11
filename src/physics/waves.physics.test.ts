import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeStandingWave,
  evaluateLongitudinalParticle,
  evaluateStandingWave,
  evaluateTransverseWave,
  findFirstCrestCm,
  findLongitudinalZones,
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
