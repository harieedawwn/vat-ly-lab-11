export type BatteryPresetId = 'new' | 'old' | 'custom';

export interface BatteryCircuitParams {
  /** Electromotive force E in Volts */
  emfV: number;
  /** Internal resistance r in Ohms */
  internalOhm: number;
  /** Rheostat resistance R in Ohms (0 to 100) */
  rheostatOhm: number;
  /** Protection resistor R0 = 2.0 Ohm enabled */
  hasProtectionR0: boolean;
  /** Switch K closed state */
  switchClosed: boolean;
}

export interface BatteryCircuitState {
  externalOhm: number;
  currentA: number;
  terminalVoltageV: number;
  isShortCircuit: boolean;
}

export interface RecordedPoint {
  id: number;
  iA: number;
  uV: number;
}

export interface OlsFitResult {
  /** Estimated EMF Ê (U-axis intercept in V) */
  emfHatV: number;
  /** Estimated internal resistance r̂ (-slope in Ohm) */
  rHatOhm: number;
  /** Coefficient of determination R^2 in [0, 1] */
  rSquared: number;
  /** Line slope dU/dI (negative) */
  slope: number;
}

export type ComponentKind = 'resistor' | 'bulb' | 'ntc' | 'ptc';

export interface ComponentEvalResult {
  voltageV: number;
  currentA: number;
  resistanceOhm: number;
  powerW: number;
  temperatureC: number;
  /** Normalized 0..1 filament glow intensity (bulb only) */
  brightness: number;
  /** Normalized 0..1 thermal lattice vibration intensity */
  latticeAgitation: number;
}

export interface LatticeElectron {
  x: number; // [0, 1]
  y: number; // [0, 1]
  vx: number;
  vy: number;
}

export interface LatticeState {
  phase: number;
  electrons: LatticeElectron[];
}

export interface SemiconductorLatticeState {
  phase: number;
  activePairs: number;
  electrons: LatticeElectron[];
  holes: LatticeElectron[];
}

export interface PtcElectron extends LatticeElectron {
  /** 0..1 visual flash when reflected off a heated grain-boundary barrier */
  bounceFlash: number;
}

export interface PtcLatticeState {
  phase: number;
  barrierStrength: number;
  electrons: PtcElectron[];
}

export const PROTECTION_R0_OHM = 2.0;
export const MAX_SAFE_CURRENT_A = 5.0;
export const SHORT_CIRCUIT_THRESHOLD_OHM = 0.35;
export const MAX_SEMICONDUCTOR_PAIRS = 20;
export const PTC_CURIE_TEMP_C = 45.0;
export const PTC_GRAIN_BOUNDARIES = [0.26, 0.5, 0.74] as const;

export const BATTERY_PRESETS: Record<
  Exclude<BatteryPresetId, 'custom'>,
  { label: string; emfV: number; internalOhm: number }
> = {
  new: { label: 'Pin mới', emfV: 1.52, internalOhm: 0.4 },
  old: { label: 'Pin cũ', emfV: 1.38, internalOhm: 4.2 },
};

/**
 * Solve closed-circuit Ohm's law for a real battery (E, r) with switch K, rheostat R, and optional R0.
 */
export function evaluateBatteryCircuit(
  params: BatteryCircuitParams
): BatteryCircuitState {
  const externalOhm =
    Math.max(0, params.rheostatOhm) +
    (params.hasProtectionR0 ? PROTECTION_R0_OHM : 0);

  if (!params.switchClosed) {
    return {
      externalOhm,
      currentA: 0,
      terminalVoltageV: params.emfV,
      isShortCircuit: false,
    };
  }

  const isShortCircuit = externalOhm < SHORT_CIRCUIT_THRESHOLD_OHM;
  const totalOhm = Math.max(0.05, externalOhm + Math.max(0.05, params.internalOhm));
  const rawI = params.emfV / totalOhm;
  const currentA = Math.min(MAX_SAFE_CURRENT_A, rawI);
  const terminalVoltageV = isShortCircuit
    ? Math.max(0, currentA * externalOhm)
    : Math.max(0, params.emfV - currentA * params.internalOhm);

  return {
    externalOhm,
    currentA,
    terminalVoltageV,
    isShortCircuit,
  };
}

/**
 * Box-Muller standard normal sample N(0, 1).
 */
export function boxMullerGaussian(rng: () => number = Math.random): number {
  let u1 = rng();
  let u2 = rng();
  while (u1 <= 1e-12) u1 = rng();
  while (u2 <= 1e-12) u2 = rng();
  return Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
}

/**
 * Record an experimental (I, U) reading with subtle realistic digital meter noise:
 * sigma_U = 0.008 V, sigma_I = 0.5% relative.
 */
export function sampleNoisyMeasurement(
  trueI: number,
  trueU: number,
  rng: () => number = Math.random
): { iA: number; uV: number } {
  const sigmaU = 0.008;
  const sigmaI = 0.005 * Math.max(trueI, 0.01);
  const noisyI = Math.max(0, trueI + boxMullerGaussian(rng) * sigmaI);
  const noisyU = Math.max(0, trueU + boxMullerGaussian(rng) * sigmaU);
  return {
    iA: Math.round(noisyI * 1000) / 1000,
    uV: Math.round(noisyU * 1000) / 1000,
  };
}

export const MIN_OLS_CURRENT_SPREAD_A = 0.02;

/**
 * Compute current spread max(I) - min(I) across recorded (I, U) points.
 */
export function getCurrentSpreadA(points: readonly RecordedPoint[]): number {
  if (points.length < 2) return 0;
  let minI = Infinity;
  let maxI = -Infinity;
  for (let k = 0; k < points.length; k++) {
    const iVal = points[k].iA;
    if (iVal < minI) minI = iVal;
    if (iVal > maxI) maxI = iVal;
  }
  return maxI - minI;
}

/**
 * Ordinary Least Squares (OLS) linear regression for U(I) = Ê - r̂·I.
 * Returns null if fewer than 2 points or current spread max(I) - min(I) < 0.02 A.
 */
export function computeBatteryOls(
  points: readonly RecordedPoint[]
): OlsFitResult | null {
  const n = points.length;
  if (n < 2) return null;
  if (getCurrentSpreadA(points) < MIN_OLS_CURRENT_SPREAD_A) return null;

  let sumI = 0;
  let sumU = 0;
  for (let k = 0; k < n; k++) {
    sumI += points[k].iA;
    sumU += points[k].uV;
  }
  const meanI = sumI / n;
  const meanU = sumU / n;

  let sII = 0;
  let sIU = 0;
  let sUU = 0;
  for (let k = 0; k < n; k++) {
    const di = points[k].iA - meanI;
    const du = points[k].uV - meanU;
    sII += di * di;
    sIU += di * du;
    sUU += du * du;
  }

  if (sII < 1e-10) return null;

  const slope = sIU / sII;
  const intercept = meanU - slope * meanI;

  let ssRes = 0;
  for (let k = 0; k < n; k++) {
    const pred = intercept + slope * points[k].iA;
    const err = points[k].uV - pred;
    ssRes += err * err;
  }

  const rSquared =
    sUU < 1e-12 ? 1 : Math.max(0, Math.min(1, 1 - ssRes / sUU));

  return {
    emfHatV: intercept,
    rHatOhm: -slope,
    rSquared,
    slope,
  };
}

/**
 * Evaluate Ohm's resistor, incandescent filament bulb, or NTC thermistor at voltage U and ambient/NTC temperature t.
 */
export function evaluateComponent(
  kind: ComponentKind,
  voltageV: number,
  ntcTempC: number
): ComponentEvalResult {
  const u = Math.max(0, voltageV);

  if (kind === 'resistor') {
    const r = 12.0;
    const i = u / r;
    const p = u * i;
    return {
      voltageV: u,
      currentA: i,
      resistanceOhm: r,
      powerW: p,
      temperatureC: 25 + p * 1.4,
      brightness: 0,
      latticeAgitation: Math.min(1, 0.14 + (u / 12) * 0.18),
    };
  }

  if (kind === 'bulb') {
    // Tungsten filament: cold resistance 4 Ohm, self-heats steeply with U -> concave-down I(U)
    const rCold = 4.0;
    const tempRise = 2100 * Math.pow(u / 12, 0.78);
    const tempC = 25 + tempRise;
    const r = rCold * (1 + 0.0042 * tempRise);
    const i = u / r;
    const p = u * i;
    const brightness = Math.max(0, Math.min(1, Math.pow(u / 12, 1.35)));
    return {
      voltageV: u,
      currentA: i,
      resistanceOhm: r,
      powerW: p,
      temperatureC: tempC,
      brightness,
      latticeAgitation: Math.min(1, 0.12 + 0.88 * Math.pow(u / 12, 0.72)),
    };
  }

  if (kind === 'ptc') {
    // BaTiO3 ceramic PTC thermistor: flat low resistance (~12–16 Ω) below ~45 °C,
    // then steep logistic phase-transition surge up to ~152 Ω at 80 °C (self-limiting current).
    const tClamped = Math.max(5, Math.min(80, ntcTempC));
    const barrier = computePtcBarrierStrength(tClamped);
    const rBase = 12.0 + 0.05 * (tClamped - 5);
    const r = rBase + 136.0 * barrier;
    const i = u / r;
    const p = u * i;
    const tNorm = (tClamped - 5) / 75;
    return {
      voltageV: u,
      currentA: i,
      resistanceOhm: r,
      powerW: p,
      temperatureC: tClamped,
      brightness: 0,
      latticeAgitation: 0.12 + 0.88 * tNorm,
    };
  }

  // NTC Thermistor: exponential Steinhart-Hart Beta drop R(T) = R25 * exp(B * (1/T - 1/T25))
  const tClamped = Math.max(5, Math.min(80, ntcTempC));
  const tK = tClamped + 273.15;
  const tRefK = 298.15;
  const r25 = 40.0;
  const betaK = 3450;
  const r = r25 * Math.exp(betaK * (1 / tK - 1 / tRefK));
  const i = u / r;
  const p = u * i;
  const tNorm = (tClamped - 5) / 75;
  return {
    voltageV: u,
    currentA: i,
    resistanceOhm: r,
    powerW: p,
    temperatureC: tClamped,
    brightness: 0,
    latticeAgitation: 0.12 + 0.88 * tNorm,
  };
}

/**
 * Normalized 0..1 grain-boundary potential barrier height for a PTC thermistor over 5..80 °C.
 * Stays near 0 below the Curie transition (~45 °C), then surges steeply toward 1 at 80 °C.
 */
export function computePtcBarrierStrength(tempC: number): number {
  const t = Math.max(5, Math.min(80, tempC));
  const sigmoid = (x: number) => 1 / (1 + Math.exp(-(x - 61.5) / 5.0));
  const atMin = sigmoid(5);
  const atMax = sigmoid(80);
  return Math.max(0, Math.min(1, (sigmoid(t) - atMin) / (atMax - atMin)));
}

/**
 * Create initial microscopic metal lattice electron state (deterministic seeding).
 */
export function createInitialLatticeState(): LatticeState {
  const electrons: LatticeElectron[] = [];
  const count = 14;
  for (let i = 0; i < count; i++) {
    const fracX = ((i * 0.271 + 0.09) % 0.94) + 0.03;
    const fracY = ((i * 0.389 + 0.14) % 0.84) + 0.08;
    const angle = (i * 2.39996) % (Math.PI * 2);
    electrons.push({
      x: fracX,
      y: fracY,
      vx: Math.cos(angle) * 0.18,
      vy: Math.sin(angle) * 0.18,
    });
  }
  return { phase: 0, electrons };
}

/**
 * Step microscopic metal lattice ions + drifting/scattering free electrons smoothly.
 */
export function stepLatticeState(
  state: LatticeState,
  dt: number,
  currentA: number,
  agitation: number
): void {
  // Ion vibration frequency grows with thermal agitation
  const omega = 6.5 + agitation * 18.0;
  state.phase = (state.phase + omega * dt) % (Math.PI * 200);

  // Free electrons drift leftward when conventional current flows rightward
  const driftVx = -Math.min(0.85, currentA * 0.58);
  const thermalSpeed = 0.09 + agitation * 0.28;

  // 5x3 lattice ion reference centers in [0,1]x[0,1]
  const cols = 5;
  const rows = 3;

  for (let idx = 0; idx < state.electrons.length; idx++) {
    const e = state.electrons[idx];
    // Relax velocity toward drift + thermal motion
    e.vx += (driftVx - e.vx) * Math.min(1, dt * 2.6);
    e.vy *= Math.max(0, 1 - dt * 1.4);

    e.x += e.vx * dt;
    e.y += e.vy * dt;

    // Periodic wrap along wire length (x), reflective walls top/bottom (y)
    if (e.x < 0) e.x += 1;
    if (e.x > 1) e.x -= 1;
    if (e.y < 0.06) {
      e.y = 0.06;
      e.vy = Math.abs(e.vy) * 0.8 + 0.03;
    } else if (e.y > 0.94) {
      e.y = 0.94;
      e.vy = -Math.abs(e.vy) * 0.8 - 0.03;
    }

    // Check elastic scattering with nearest lattice ion core
    const hitRadius = 0.045 + agitation * 0.022;
    for (let r = 0; r < rows; r++) {
      const iy = (r + 0.5) / rows;
      for (let c = 0; c < cols; c++) {
        const ix = (c + 0.5) / cols;
        const dx = e.x - ix;
        const dy = e.y - iy;
        const dSq = dx * dx + dy * dy;
        if (dSq < hitRadius * hitRadius && dSq > 1e-6) {
          const d = Math.sqrt(dSq);
          const nx = dx / d;
          const ny = dy / d;
          e.x = ix + nx * (hitRadius + 0.005);
          e.y = iy + ny * (hitRadius + 0.005);
          // Scatter direction with thermal kick
          const scatterAngle = Math.atan2(ny, nx) + ((idx % 2 === 0 ? 1 : -1) * 0.55);
          e.vx = Math.cos(scatterAngle) * thermalSpeed + driftVx * 0.35;
          e.vy = Math.sin(scatterAngle) * thermalSpeed;
        }
      }
    }
  }
}

/**
 * Compute thermally generated electron-hole carrier pair count in an NTC semiconductor:
 * ~3 pairs at 5 C, ~7-8 pairs at 25 C, rising steeply to 20 pairs at 80 C.
 */
export function computeNtcCarrierPairCount(tempC: number): number {
  const tClamped = Math.max(5, Math.min(80, tempC));
  const tNorm = (tClamped - 5) / 75;
  return Math.max(
    3,
    Math.min(MAX_SEMICONDUCTOR_PAIRS, Math.round(3 + 17 * Math.pow(tNorm, 1.02)))
  );
}

/**
 * Create initial microscopic semiconductor (NTC) lattice state with deterministic carrier pools.
 */
export function createInitialSemiconductorLatticeState(
  initialTempC = 25
): SemiconductorLatticeState {
  const electrons: LatticeElectron[] = [];
  const holes: LatticeElectron[] = [];
  for (let i = 0; i < MAX_SEMICONDUCTOR_PAIRS; i++) {
    const ex = ((i * 0.317 + 0.08) % 0.92) + 0.04;
    const ey = ((i * 0.431 + 0.12) % 0.80) + 0.10;
    const eAng = (i * 2.39996) % (Math.PI * 2);
    electrons.push({
      x: ex,
      y: ey,
      vx: Math.cos(eAng) * 0.12,
      vy: Math.sin(eAng) * 0.12,
    });

    const hx = ((i * 0.419 + 0.21) % 0.92) + 0.04;
    const hy = ((i * 0.293 + 0.16) % 0.80) + 0.10;
    const hAng = (i * 1.61803 + 1.1) % (Math.PI * 2);
    holes.push({
      x: hx,
      y: hy,
      vx: Math.cos(hAng) * 0.10,
      vy: Math.sin(hAng) * 0.10,
    });
  }
  return {
    phase: 0,
    activePairs: computeNtcCarrierPairCount(initialTempC),
    electrons,
    holes,
  };
}

/**
 * Step microscopic NTC semiconductor lattice:
 * - Active free electron-hole pairs scale strongly with temperature.
 * - Under applied voltage U > 0, free electrons (e-) drift leftward while holes (+) drift rightward.
 */
export function stepSemiconductorLatticeState(
  state: SemiconductorLatticeState,
  dt: number,
  voltageV: number,
  ntcTempC: number
): void {
  const tClamped = Math.max(5, Math.min(80, ntcTempC));
  const tNorm = (tClamped - 5) / 75;
  state.activePairs = computeNtcCarrierPairCount(tClamped);

  const omega = 5.0 + tNorm * 10.5;
  state.phase = (state.phase + omega * dt) % (Math.PI * 200);

  const u = Math.max(0, voltageV);
  const uNorm = Math.min(1, u / 12);
  const baseDrift =
    u > 0.01 ? (0.14 + uNorm * 0.42) * (0.52 + 0.68 * tNorm) : 0;

  const electronTargetVx = -baseDrift;
  const holeTargetVx = baseDrift * 0.78;
  const thermalWiggle = 0.06 + tNorm * 0.14;

  const stepPool = (
    pool: LatticeElectron[],
    targetVx: number,
    phaseOffset: number
  ) => {
    for (let i = 0; i < state.activePairs; i++) {
      const p = pool[i];
      const jitterX = Math.sin(state.phase * 0.75 + i * 2.3 + phaseOffset) * thermalWiggle;
      const jitterY = Math.cos(state.phase * 0.92 + i * 1.7 + phaseOffset) * thermalWiggle;

      p.vx += (targetVx + jitterX - p.vx) * Math.min(1, dt * 4.0);
      p.vy += (jitterY - p.vy) * Math.min(1, dt * 3.0);

      p.x += p.vx * dt;
      p.y += p.vy * dt;

      if (p.x < 0) p.x += 1;
      if (p.x > 1) p.x -= 1;
      if (p.y < 0.08) {
        p.y = 0.08;
        p.vy = Math.abs(p.vy) * 0.7 + 0.02;
      } else if (p.y > 0.92) {
        p.y = 0.92;
        p.vy = -Math.abs(p.vy) * 0.7 - 0.02;
      }
    }
  };

  stepPool(state.electrons, electronTargetVx, 0);
  stepPool(state.holes, holeTargetVx, 3.14);
}

/**
 * Create initial microscopic PTC ceramic semiconductor state with free electrons
 * distributed across polycrystalline grains separated by vertical grain boundaries.
 */
export function createInitialPtcLatticeState(
  initialTempC = 25
): PtcLatticeState {
  const electrons: PtcElectron[] = [];
  const count = 16;
  for (let i = 0; i < count; i++) {
    // Keep initial positions cleanly inside the 4 crystal grain domains
    const domain = i % 4;
    const domainBounds = [
      [0.04, 0.22],
      [0.3, 0.46],
      [0.54, 0.7],
      [0.78, 0.96],
    ];
    const [x0, x1] = domainBounds[domain];
    const fx = x0 + (((i * 0.37 + 0.18) % 1) * (x1 - x0));
    const fy = ((i * 0.413 + 0.13) % 0.82) + 0.09;
    const ang = (i * 2.39996) % (Math.PI * 2);
    electrons.push({
      x: fx,
      y: fy,
      vx: Math.cos(ang) * 0.1,
      vy: Math.sin(ang) * 0.1,
      bounceFlash: 0,
    });
  }
  return {
    phase: 0,
    barrierStrength: computePtcBarrierStrength(initialTempC),
    electrons,
  };
}

/**
 * Step microscopic PTC semiconductor carriers:
 * - Below ~45 °C: grain boundaries are thin & transparent, electrons drift steadily leftward (- -> +).
 * - Above 45..80 °C: grain-boundary potential barriers thicken strongly, reflecting most electrons
 *   rightward so net drift current plummets.
 */
export function stepPtcLatticeState(
  state: PtcLatticeState,
  dt: number,
  voltageV: number,
  tempC: number
): void {
  const tClamped = Math.max(5, Math.min(80, tempC));
  const tNorm = (tClamped - 5) / 75;
  const barrier = computePtcBarrierStrength(tClamped);
  state.barrierStrength = barrier;

  const omega = 5.5 + tNorm * 12.0;
  state.phase = (state.phase + omega * dt) % (Math.PI * 200);

  const u = Math.max(0, voltageV);
  const uNorm = Math.min(1, u / 12);
  // Base leftward driving drift under electric field; strongly damped when high barrier traps carriers
  const driveVx = u > 0.01 ? -(0.14 + uNorm * 0.44) : 0;
  const thermalWiggle = 0.05 + tNorm * 0.14;
  // Probability an electron is reflected back when hitting a grain boundary
  const reflectProb = barrier * 0.93;
  const wallHalfWidth = 0.012 + barrier * 0.018;

  for (let i = 0; i < state.electrons.length; i++) {
    const e = state.electrons[i];
    if (e.bounceFlash > 0) {
      e.bounceFlash = Math.max(0, e.bounceFlash - dt * 2.6);
    }

    const jitterX = Math.sin(state.phase * 0.8 + i * 2.13) * thermalWiggle;
    const jitterY = Math.cos(state.phase * 0.95 + i * 1.67) * thermalWiggle;

    e.vx += (driveVx + jitterX - e.vx) * Math.min(1, dt * 3.4);
    e.vy += (jitterY - e.vy) * Math.min(1, dt * 2.8);

    const prevX = e.x;
    e.x += e.vx * dt;
    e.y += e.vy * dt;

    // Grain-boundary barrier reflection when drifting leftward across a vertical boundary
    if (u > 0.01 && reflectProb > 0.03 && e.vx < 0) {
      for (let b = 0; b < PTC_GRAIN_BOUNDARIES.length; b++) {
        const bx = PTC_GRAIN_BOUNDARIES[b];
        const rightFace = bx + wallHalfWidth;
        if (prevX >= rightFace && e.x < rightFace) {
          // Deterministic per-crossing pseudo-random draw in [0, 1)
          const hash = Math.abs(
            Math.sin((i + 1) * 19.73 + (b + 1) * 7.11 + Math.floor(state.phase * 2.3) * 3.17)
          );
          const uRand = hash - Math.floor(hash);
          if (uRand < reflectProb) {
            e.x = rightFace + 0.004;
            e.vx = Math.abs(e.vx) * (0.72 + barrier * 0.35) + 0.09;
            e.vy += (i % 2 === 0 ? 1 : -1) * 0.11;
            e.bounceFlash = 1.0;
          }
          break;
        }
      }
    }

    // Periodic wrap horizontally, reflective top/bottom walls
    if (e.x < 0) e.x += 1;
    if (e.x > 1) e.x -= 1;
    if (e.y < 0.08) {
      e.y = 0.08;
      e.vy = Math.abs(e.vy) * 0.75 + 0.02;
    } else if (e.y > 0.92) {
      e.y = 0.92;
      e.vy = -Math.abs(e.vy) * 0.75 - 0.02;
    }
  }
}
