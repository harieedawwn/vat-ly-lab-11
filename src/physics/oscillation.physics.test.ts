import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TWO_PI,
  DEG_TO_RAD,
  createInitialHarmonicState,
  stepHarmonic,
  evaluateHarmonic,
  createInitialDampedState,
  stepDampedForcedRK4,
  resonanceAmplitude,
  sampleResonanceCurve,
  dampedEnvelope,
  wrapAngle,
  createInitialPendulumState,
  stepPendulumRK4,
  evaluatePendulum,
  computePendulumExactPeriod,
} from './oscillation.physics';

test('wrapAngle normalizes positive and negative angles into [0, 2pi)', () => {
  assert.ok(Math.abs(wrapAngle(-Math.PI / 2) - (3 * Math.PI) / 2) < 1e-12);
  assert.ok(Math.abs(wrapAngle(TWO_PI + 0.5) - 0.5) < 1e-12);
  assert.equal(wrapAngle(0), 0);
});

test('analytical SHM conserves total mechanical energy across full cycle', () => {
  const params = {
    amplitudeCm: 10,
    omega: 3.5,
    phi: Math.PI / 6,
    deltaPhi: Math.PI / 2,
    massKg: 0.2,
  };
  let state = createInitialHarmonicState(params.phi);
  const expectedTotalMj = 0.5 * 0.2 * Math.pow(3.5 * 0.1, 2) * 1000;

  for (let i = 0; i < 400; i++) {
    const sample = evaluateHarmonic(state, params);
    assert.ok(
      Math.abs(sample.totalMj - expectedTotalMj) < 1e-10,
      `Energy drift at step ${i}: got ${sample.totalMj}, expected ${expectedTotalMj}`
    );
    assert.ok(
      Math.abs(sample.a + params.omega * params.omega * sample.x) < 1e-10
    );
    state = stepHarmonic(state, params.omega, 1 / 120);
  }
});

test('secondary comparison oscillator applies phase offset accurately', () => {
  const params = {
    amplitudeCm: 8,
    omega: 2.0,
    phi: 0,
    deltaPhi: Math.PI / 2,
  };
  const state = createInitialHarmonicState(0);
  const primary = evaluateHarmonic(state, params, 0);
  const secondary = evaluateHarmonic(state, params, params.deltaPhi);

  assert.ok(Math.abs(primary.x - 8) < 1e-12);
  assert.ok(Math.abs(secondary.x) < 1e-12);
  assert.ok(Math.abs(secondary.v + 16) < 1e-12);
});

test('RK4 damped oscillator matches analytical underdamped solution and decays smoothly', () => {
  const params = {
    f0: 1.0,
    fDrive: 1.0,
    zeta: 0.1,
    isDriven: false,
    initialAmplitudeCm: 12,
  };
  let state = createInitialDampedState(params);
  const dt = 1 / 120;
  const w0 = TWO_PI * params.f0;
  const wd = w0 * Math.sqrt(1 - params.zeta * params.zeta);

  // Advance 2 full seconds (240 fixed steps)
  for (let i = 0; i < 240; i++) {
    state = stepDampedForcedRK4(state, params, dt);
  }

  // Analytical solution for x(0)=A0, v(0)=0:
  // x(t) = A0 * exp(-zeta*w0*t) * (cos(wd*t) + (zeta*w0/wd)*sin(wd*t))
  const t = state.t;
  const analyticalX =
    params.initialAmplitudeCm *
    Math.exp(-params.zeta * w0 * t) *
    (Math.cos(wd * t) + ((params.zeta * w0) / wd) * Math.sin(wd * t));

  assert.ok(
    Math.abs(state.x - analyticalX) < 1e-4,
    `RK4 x=${state.x} differed from analytical ${analyticalX}`
  );
  assert.ok(Math.abs(state.x) < dampedEnvelope(t, 12, 1.0, 0.1) + 0.2);
  assert.ok(Math.abs(state.x) < params.initialAmplitudeCm * 0.5);
});

test('resonance curve peaks near f0 and peak height scales inversely with damping', () => {
  const f0 = 1.0;
  const sharpPeak = resonanceAmplitude(f0, f0, 0.06);
  const flatPeak = resonanceAmplitude(f0, f0, 0.25);
  const offResonanceLow = resonanceAmplitude(0.4, f0, 0.06);
  const offResonanceHigh = resonanceAmplitude(1.8, f0, 0.06);

  assert.ok(sharpPeak > flatPeak * 3.5);
  assert.ok(sharpPeak > offResonanceLow * 4);
  assert.ok(sharpPeak > offResonanceHigh * 4);

  const curve = sampleResonanceCurve(0.2, 2.2, f0, 0.08, 200);
  const maxPoint = curve.reduce((best, p) =>
    p.amplitudeCm > best.amplitudeCm ? p : best
  );
  assert.ok(
    Math.abs(maxPoint.f - f0) < 0.05,
    `Expected peak near ${f0}, got ${maxPoint.f}`
  );
});

test('RK4 driven oscillator builds significantly larger amplitude at resonance than off-resonance', () => {
  const dt = 1 / 120;
  const runSteadyAmp = (fDrive: number) => {
    const params = {
      f0: 1.0,
      fDrive,
      zeta: 0.08,
      isDriven: true,
      initialAmplitudeCm: 0,
    };
    let state = createInitialDampedState(params);
    let maxX = 0;
    for (let i = 0; i < 120 * 10; i++) {
      state = stepDampedForcedRK4(state, params, dt);
      if (state.t > 7) {
        maxX = Math.max(maxX, Math.abs(state.x));
      }
    }
    return maxX;
  };

  const ampAtResonance = runSteadyAmp(1.0);
  const ampOffResonance = runSteadyAmp(1.8);
  assert.ok(
    ampAtResonance > ampOffResonance * 5,
    `Expected resonance amp (${ampAtResonance}) >> off-resonance (${ampOffResonance})`
  );
  // Check against analytical steady-state amplitude ~ 10.0 cm
  const analyticalRes = resonanceAmplitude(1.0, 1.0, 0.08);
  assert.ok(Math.abs(ampAtResonance - analyticalRes) < 0.6);
});

test('RK4 simple pendulum conserves mechanical energy accurately even at 45 degrees', () => {
  const params = {
    lengthM: 1.0,
    massKg: 0.25,
    initialAngleDeg: 45,
    gravity: 9.81,
  };
  let state = createInitialPendulumState(params.initialAngleDeg);
  const initialSample = evaluatePendulum(state, params);
  const expectedTotalMj =
    params.massKg * params.gravity * params.lengthM * (1 - Math.cos(45 * DEG_TO_RAD)) * 1000;

  assert.ok(Math.abs(initialSample.totalMj - expectedTotalMj) < 1e-10);
  assert.ok(Math.abs(initialSample.kineticMj) < 1e-12);

  const dt = 1 / 120;
  for (let i = 0; i < 120 * 8; i++) {
    state = stepPendulumRK4(state, params, dt);
    const s = evaluatePendulum(state, params);
    assert.ok(
      Math.abs(s.totalMj - expectedTotalMj) < 1e-4,
      `Energy drifted at step ${i}: got ${s.totalMj}, expected ${expectedTotalMj}`
    );
  }
});

test('simple pendulum period matches 2*pi*sqrt(l/g) at small angles and lengthens at 45 deg', () => {
  const measureRk4Period = (angleDeg: number, lengthM: number, gravity: number) => {
    const params = { lengthM, massKg: 0.2, initialAngleDeg: angleDeg, gravity };
    let state = createInitialPendulumState(angleDeg);
    const dt = 1 / 120;
    const crossings: number[] = [];

    for (let i = 0; i < 120 * 12; i++) {
      const prev = state;
      state = stepPendulumRK4(state, params, dt);
      // Downward-to-left zero crossing (theta > 0 -> theta <= 0)
      if (prev.theta > 0 && state.theta <= 0) {
        const frac = prev.theta / (prev.theta - state.theta);
        crossings.push(prev.t + frac * dt);
        if (crossings.length === 2) break;
      }
    }
    assert.equal(crossings.length, 2, 'Expected two downward zero crossings');
    return crossings[1] - crossings[0];
  };

  const t0 = TWO_PI * Math.sqrt(1.0 / 9.81);
  const smallPeriodMeasured = measureRk4Period(5, 1.0, 9.81);
  const smallPeriodExact = computePendulumExactPeriod(1.0, 9.81, 5 * DEG_TO_RAD);
  assert.ok(Math.abs(smallPeriodMeasured - t0) < 0.005);
  assert.ok(Math.abs(smallPeriodMeasured - smallPeriodExact) < 0.001);

  const largePeriodMeasured = measureRk4Period(45, 1.0, 9.81);
  const largePeriodExact = computePendulumExactPeriod(1.0, 9.81, 45 * DEG_TO_RAD);
  // Exact nonlinear period at 45 deg is ~4.0% longer than small-angle T0
  assert.ok(largePeriodMeasured > t0 * 1.035);
  assert.ok(
    Math.abs(largePeriodMeasured - largePeriodExact) < 0.002,
    `Measured ${largePeriodMeasured} vs AGM exact ${largePeriodExact}`
  );
});

test('simple pendulum tension, tangential force, and mass invariance match physics', () => {
  const light = { lengthM: 1.2, massKg: 0.1, initialAngleDeg: 30, gravity: 9.81 };
  const heavy = { lengthM: 1.2, massKg: 0.9, initialAngleDeg: 30, gravity: 9.81 };

  const stLight = createInitialPendulumState(30);
  const stHeavy = createInitialPendulumState(30);
  const sLight = evaluatePendulum(stLight, light);
  const sHeavy = evaluatePendulum(stHeavy, heavy);

  // Period is strictly independent of mass
  assert.equal(sLight.periodExactS, sHeavy.periodExactS);
  assert.equal(sLight.periodSmallAngleS, sHeavy.periodSmallAngleS);

  // At turning point (omega = 0): T = mg cos(30°), Ft = -mg sin(30°)
  assert.ok(Math.abs(sHeavy.tensionN - 0.9 * 9.81 * Math.cos(30 * DEG_TO_RAD)) < 1e-10);
  assert.ok(
    Math.abs(sHeavy.tangentialForceN + 0.9 * 9.81 * Math.sin(30 * DEG_TO_RAD)) < 1e-10
  );

  // At bottom (theta = 0, v > 0): T > mg by centripetal term m*l*omega^2
  const bottomSample = evaluatePendulum({ t: 0.5, theta: 0, omegaTheta: 1.5 }, heavy);
  assert.ok(
    Math.abs(bottomSample.tensionN - (0.9 * 9.81 + 0.9 * 1.2 * 1.5 * 1.5)) < 1e-10
  );
  assert.ok(bottomSample.tensionN > bottomSample.weightN);
  assert.ok(Math.abs(bottomSample.tangentialForceN) < 1e-12);
});

