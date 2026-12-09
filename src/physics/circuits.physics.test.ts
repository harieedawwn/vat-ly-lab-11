import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  BATTERY_PRESETS,
  computeBatteryOls,
  computeNtcCarrierPairCount,
  createInitialSemiconductorLatticeState,
  evaluateBatteryCircuit,
  evaluateComponent,
  MAX_SAFE_CURRENT_A,
  PROTECTION_R0_OHM,
  sampleNoisyMeasurement,
  stepSemiconductorLatticeState,
  type RecordedPoint,
} from './circuits.physics.ts';

describe('circuits.physics', () => {
  it('evaluates open circuit, closed circuit, and short-circuit safety cap accurately', () => {
    const preset = BATTERY_PRESETS.new; // E = 1.52 V, r = 0.4 Ohm

    // Open switch: I = 0, U = E
    const open = evaluateBatteryCircuit({
      emfV: preset.emfV,
      internalOhm: preset.internalOhm,
      rheostatOhm: 10,
      hasProtectionR0: true,
      switchClosed: false,
    });
    assert.equal(open.currentA, 0);
    assert.equal(open.terminalVoltageV, 1.52);
    assert.equal(open.isShortCircuit, false);

    // Closed switch with R = 10 + R0 = 12 Ohm
    const closed = evaluateBatteryCircuit({
      emfV: preset.emfV,
      internalOhm: preset.internalOhm,
      rheostatOhm: 10,
      hasProtectionR0: true,
      switchClosed: true,
    });
    const expectedI = 1.52 / (10 + PROTECTION_R0_OHM + 0.4);
    assert.ok(Math.abs(closed.currentA - expectedI) < 1e-9);
    assert.ok(Math.abs(closed.terminalVoltageV - (1.52 - expectedI * 0.4)) < 1e-9);

    // Short circuit: R = 0, R0 OFF, switch closed
    const shorted = evaluateBatteryCircuit({
      emfV: 9.0,
      internalOhm: 0.2,
      rheostatOhm: 0,
      hasProtectionR0: false,
      switchClosed: true,
    });
    assert.equal(shorted.isShortCircuit, true);
    assert.equal(shorted.currentA, MAX_SAFE_CURRENT_A);
  });

  it('computes exact OLS regression for E_hat, r_hat, and R^2', () => {
    // Exact noiseless points on U = 1.52 - 0.4 * I
    const pts: RecordedPoint[] = [
      { id: 1, iA: 0.1, uV: 1.48 },
      { id: 2, iA: 0.3, uV: 1.40 },
      { id: 3, iA: 0.5, uV: 1.32 },
      { id: 4, iA: 0.8, uV: 1.20 },
    ];
    const ols = computeBatteryOls(pts);
    assert.ok(ols !== null);
    assert.ok(Math.abs(ols.emfHatV - 1.52) < 1e-9);
    assert.ok(Math.abs(ols.rHatOhm - 0.4) < 1e-9);
    assert.ok(Math.abs(ols.rSquared - 1.0) < 1e-9);

    // Fewer than 2 points returns null
    assert.equal(computeBatteryOls([pts[0]]), null);
  });

  it('produces bounded Gaussian instrument noise via Box-Muller', () => {
    let seed = 42;
    const lcg = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const m = sampleNoisyMeasurement(0.4, 1.36, lcg);
    assert.ok(Math.abs(m.uV - 1.36) < 0.05);
    assert.ok(Math.abs(m.iA - 0.4) < 0.02);
  });

  it('models linear resistor, sub-linear heating bulb, and exponential NTC thermistor', () => {
    const rLow = evaluateComponent('resistor', 3, 25);
    const rHigh = evaluateComponent('resistor', 9, 25);
    assert.ok(Math.abs(rLow.resistanceOhm - rHigh.resistanceOhm) < 1e-9);
    assert.ok(Math.abs(rHigh.currentA / rLow.currentA - 3) < 1e-9);

    const bLow = evaluateComponent('bulb', 2, 25);
    const bHigh = evaluateComponent('bulb', 12, 25);
    assert.ok(bHigh.resistanceOhm > bLow.resistanceOhm * 2.5);
    assert.ok(bHigh.brightness > bLow.brightness);

    const ntcCold = evaluateComponent('ntc', 6, 10);
    const ntcHot = evaluateComponent('ntc', 6, 75);
    assert.ok(ntcHot.resistanceOhm < ntcCold.resistanceOhm * 0.25);
    assert.ok(ntcHot.currentA > ntcCold.currentA * 4);
  });

  it('scales NTC semiconductor electron-hole pairs with temperature and drifts them in opposite directions', () => {
    const pairsCold = computeNtcCarrierPairCount(5);
    const pairsRoom = computeNtcCarrierPairCount(25);
    const pairsHot = computeNtcCarrierPairCount(80);
    assert.equal(pairsCold, 3);
    assert.ok(pairsRoom >= 7 && pairsRoom <= 8);
    assert.ok(pairsHot >= 18 && pairsHot <= 20);

    const semi = createInitialSemiconductorLatticeState(25);
    for (let i = 0; i < 60; i++) {
      stepSemiconductorLatticeState(semi, 1 / 60, 8.0, 60);
    }
    const meanElectronVx =
      semi.electrons.slice(0, semi.activePairs).reduce((s, p) => s + p.vx, 0) /
      semi.activePairs;
    const meanHoleVx =
      semi.holes.slice(0, semi.activePairs).reduce((s, p) => s + p.vx, 0) /
      semi.activePairs;
    assert.ok(meanElectronVx < -0.1, 'free electrons should drift leftward');
    assert.ok(meanHoleVx > 0.1, 'holes should drift rightward (opposite to electrons)');
  });
});
