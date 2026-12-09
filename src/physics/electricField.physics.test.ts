import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeBeamTrajectory,
  computeCapacitorCapacitance,
  computeCoulombForces,
  computeDiscreteWorkIntegral,
  computeElectricFieldAt,
  createChargePreset,
  createInitialCapacitorState,
  EPSILON_0,
  evaluateCapacitor,
  evaluateCapacitorCombo,
  K_COULOMB,
  PLATE_LENGTH_M,
  sampleBeamAtTime,
  stepCapacitor,
  traceElectricFieldLines,
  type CapacitorParams,
  type PathPoint,
} from './electricField.physics.ts';

describe('electricField.physics', () => {
  it('computes exact Newton third-law Coulomb forces F12 = -F21', () => {
    const charges = [
      { id: 1, xM: -0.25, yM: 0, qMicroC: 3 },
      { id: 2, xM: 0.25, yM: 0, qMicroC: -2 },
    ];
    const { pairs, nets } = computeCoulombForces(charges);
    assert.equal(pairs.length, 2);

    const expectedMag = (K_COULOMB * 3e-6 * 2e-6) / (0.5 * 0.5);
    assert.ok(Math.abs(pairs[0].mag - expectedMag) < 1e-6);
    // Opposite signs attract: charge 1 at -0.25 pulled in +x, charge 2 at +0.25 pulled in -x
    assert.ok(pairs[0].fx > 0);
    assert.ok(Math.abs(pairs[0].fx + pairs[1].fx) < 1e-9);
    assert.ok(Math.abs(nets[0].mag - expectedMag) < 1e-6);
  });

  it('traces RK4 field lines from +q to -q cleanly without NaN or divergence', () => {
    const dipole = createChargePreset('dipole');
    const lines = traceElectricFieldLines(dipole);
    assert.ok(lines.length >= 10, 'Expected dipole field lines');
    for (const line of lines) {
      assert.ok(line.points.length >= 2);
      for (const p of line.points) {
        assert.ok(Number.isFinite(p.xM) && Number.isFinite(p.yM));
      }
    }

    // Field at midpoint of symmetric dipole (+q left, -q right) points strictly in +x
    const mid = computeElectricFieldAt(0, 0, dipole);
    assert.ok(mid.ex > 0);
    assert.ok(Math.abs(mid.ey) < 1e-3);
  });

  it('solves exact analytical parabolic trajectory and quadratic plate collision without tunneling', () => {
    // High voltage forces electron (q < 0) to hit top plate (V_top > V_bottom -> Ey < 0 -> ay > 0)
    const highV = {
      voltageV: 100,
      spacingCm: 6,
      particle: 'electron' as const,
      v0Ms: 2.0e6,
    };
    const hitInfo = computeBeamTrajectory(highV);
    assert.equal(hitInfo.hitPlate, 'top');
    assert.ok(hitInfo.xEndM < PLATE_LENGTH_M);
    assert.ok(Math.abs(hitInfo.yEndM - 0.03) < 1e-9);

    const sampleAtEnd = sampleBeamAtTime(highV, hitInfo, hitInfo.tEnd * 1.5);
    assert.ok(Math.abs(sampleAtEnd.yM - 0.03) < 1e-9, 'Particle must not tunnel past plate');

    // Low voltage lets electron exit cleanly at x = PLATE_LENGTH_M
    const lowV = {
      voltageV: 10,
      spacingCm: 16,
      particle: 'electron' as const,
      v0Ms: 6.0e6,
    };
    const exitInfo = computeBeamTrajectory(lowV);
    assert.equal(exitInfo.hitPlate, null);
    assert.ok(Math.abs(exitInfo.xEndM - PLATE_LENGTH_M) < 1e-9);
    assert.ok(Math.abs(exitInfo.yEndM) < 0.08);
  });

  it('proves path independence: discrete line integral matches analytical work for wildly zigzagged paths', () => {
    const start: PathPoint = { xM: 0.05, yM: 0.03 };
    const end: PathPoint = { xM: 0.25, yM: -0.025 };

    // Straight path
    const straight = computeDiscreteWorkIntegral([start, end], 2, 80, 10);

    // Wild curved + zigzag path from same M to same N
    const zigzag: PathPoint[] = [
      start,
      { xM: 0.22, yM: 0.045 },
      { xM: 0.03, yM: -0.04 },
      { xM: 0.28, yM: 0.02 },
      { xM: 0.14, yM: -0.048 },
      { xM: 0.19, yM: 0.01 },
      end,
    ];
    const curved = computeDiscreteWorkIntegral(zigzag, 2, 80, 10);

    assert.ok(curved.pathLengthCm > straight.pathLengthCm * 2.5);
    assert.ok(
      Math.abs(curved.workPathMicroJ - straight.workPathMicroJ) < 1e-9,
      'Line integral must be identical regardless of path shape'
    );
    assert.ok(
      Math.abs(curved.workPathMicroJ - curved.workAnalyticalMicroJ) < 1e-9
    );
  });

  it('computes exact parallel-plate capacitance with partial dielectric insertion', () => {
    const air = computeCapacitorCapacitance({
      areaCm2: 200,
      spacingMm: 4,
      materialId: 'air',
      insertionFrac: 0,
    });
    const expectedAir = EPSILON_0 * ((200 * 1e-4) / (4 * 1e-3));
    assert.ok(Math.abs(air.capacitanceF - expectedAir) < 1e-18);
    assert.equal(air.epsEff, 1.0);

    const halfGlass = computeCapacitorCapacitance({
      areaCm2: 200,
      spacingMm: 4,
      materialId: 'glass',
      insertionFrac: 0.5,
    });
    assert.ok(Math.abs(halfGlass.epsEff - 3.0) < 1e-12);
    assert.ok(Math.abs(halfGlass.capacitanceF - expectedAir * 3.0) < 1e-18);

    const fullCeramic = computeCapacitorCapacitance({
      areaCm2: 400,
      spacingMm: 2,
      materialId: 'ceramic',
      insertionFrac: 1.0,
    });
    assert.equal(fullCeramic.epsEff, 12.0);
    assert.ok(Math.abs(fullCeramic.capacitanceF - expectedAir * 48) < 1e-16);
  });

  it('charges exponentially to U0, conserves Q strictly when isolated (raising U_C & W as d grows), and discharges through bulb', () => {
    const dt = 1 / 120;
    const chargeParams: CapacitorParams = {
      sourceVoltageV: 9.0,
      spacingMm: 4.0,
      areaCm2: 200,
      materialId: 'air',
      insertionFrac: 0,
      switchMode: 'charge',
    };

    let st = createInitialCapacitorState(0);
    // Charge for 6 seconds (> 7 * tau)
    for (let i = 0; i < 120 * 6; i++) {
      st = stepCapacitor(st, chargeParams, dt);
    }
    const charged = evaluateCapacitor(st, chargeParams);
    assert.ok(Math.abs(charged.voltageV - 9.0) < 0.02);
    const savedQ = charged.chargeC;
    const savedW = charged.energyJ;

    // Isolate capacitor and double plate spacing d (4mm -> 8mm)
    const isolatedWide: CapacitorParams = {
      ...chargeParams,
      spacingMm: 8.0,
      switchMode: 'isolated',
    };
    for (let i = 0; i < 60; i++) {
      st = stepCapacitor(st, isolatedWide, dt);
    }
    const afterPull = evaluateCapacitor(st, isolatedWide);
    assert.equal(afterPull.chargeC, savedQ, 'Charge Q must be strictly conserved when isolated');
    assert.ok(
      Math.abs(afterPull.voltageV - charged.voltageV * 2) < 0.05,
      'Doubling d while isolated must double U_C'
    );
    assert.ok(
      Math.abs(afterPull.energyJ - savedW * 2) < 1e-11,
      'Doubling d while isolated must double stored energy W = Q^2/(2C)'
    );

    // Discharge through incandescent bulb: initial glow > 0.5, decays smoothly to ~0
    const dischargeParams: CapacitorParams = {
      ...chargeParams,
      switchMode: 'discharge',
    };
    st = stepCapacitor(st, dischargeParams, 0.1);
    const midDischarge = evaluateCapacitor(st, dischargeParams);
    assert.ok(midDischarge.bulbGlow > 0.5, 'Bulb should glow brightly at start of discharge');
    assert.ok(midDischarge.currentSimA < 0, 'Discharge current must be negative');

    for (let i = 0; i < 120 * 7; i++) {
      st = stepCapacitor(st, dischargeParams, dt);
    }
    const depleted = evaluateCapacitor(st, dischargeParams);
    assert.ok(depleted.voltageV < 0.05);
    assert.ok(depleted.bulbGlow < 0.02);
  });

  it('evaluates series and parallel capacitor combinations accurately (C_eq, Q, U, W)', () => {
    const series = evaluateCapacitorCombo({
      topology: 'series',
      voltageV: 12,
      c1MicroF: 20,
      c2MicroF: 60,
    });
    assert.ok(Math.abs(series.cEqMicroF - 15) < 1e-9);
    assert.ok(Math.abs(series.qEqMicroC - 180) < 1e-9);
    assert.equal(series.q1MicroC, series.qEqMicroC);
    assert.equal(series.q2MicroC, series.qEqMicroC);
    assert.ok(Math.abs(series.u1V - 9) < 1e-9);
    assert.ok(Math.abs(series.u2V - 3) < 1e-9);
    assert.ok(series.u1V > series.u2V, 'Smaller capacitor in series must carry larger voltage');
    assert.ok(Math.abs(series.u1V + series.u2V - 12) < 1e-9);
    assert.ok(Math.abs(series.w1MilliJ - 0.81) < 1e-9);
    assert.ok(Math.abs(series.w2MilliJ - 0.27) < 1e-9);
    assert.ok(Math.abs(series.wEqMilliJ - 1.08) < 1e-9);
    assert.ok(Math.abs(series.w1MilliJ + series.w2MilliJ - series.wEqMilliJ) < 1e-9);

    const parallel = evaluateCapacitorCombo({
      topology: 'parallel',
      voltageV: 12,
      c1MicroF: 20,
      c2MicroF: 60,
    });
    assert.ok(Math.abs(parallel.cEqMicroF - 80) < 1e-9);
    assert.equal(parallel.u1V, 12);
    assert.equal(parallel.u2V, 12);
    assert.ok(Math.abs(parallel.q1MicroC - 240) < 1e-9);
    assert.ok(Math.abs(parallel.q2MicroC - 720) < 1e-9);
    assert.ok(Math.abs(parallel.qEqMicroC - 960) < 1e-9);
    assert.ok(Math.abs(parallel.w1MilliJ - 1.44) < 1e-9);
    assert.ok(Math.abs(parallel.w2MilliJ - 4.32) < 1e-9);
    assert.ok(Math.abs(parallel.wEqMilliJ - 5.76) < 1e-9);
    assert.ok(Math.abs(parallel.w1MilliJ + parallel.w2MilliJ - parallel.wEqMilliJ) < 1e-9);
  });
});

