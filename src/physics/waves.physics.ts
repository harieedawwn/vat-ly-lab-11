export const TWO_PI = Math.PI * 2;
export const STANDING_STRING_LENGTH_CM = 100;
export const STANDING_WAVE_SPEED_CMS = 600;
export const STANDING_BLUR_START_HZ = 6.5;
export const STANDING_BLUR_FULL_HZ = 18.0;

export type BoundaryType = 'fixed-fixed' | 'fixed-free';

export interface TravelingWaveParams {
  /** Amplitude in cm */
  amplitudeCm: number;
  /** Frequency in Hz */
  frequencyHz: number;
  /** Propagation speed in cm/s */
  speedCmS: number;
}

export interface StandingWaveParams {
  /** Single-wave component amplitude in cm (resultant peak is 2A) */
  amplitudeCm: number;
  /** Frequency in Hz */
  frequencyHz: number;
  /** Wave speed along string in cm/s */
  speedCmS: number;
  /** String length in cm */
  lengthCm: number;
  /** Boundary condition at right end */
  boundary: BoundaryType;
}

export interface StandingWaveSample {
  yInc: number;
  yRef: number;
  yTotal: number;
}

export interface StandingNodeAntinodeInfo {
  isResonant: boolean;
  harmonicIndex: number | null;
  nodePositionsCm: number[];
  antinodePositionsCm: number[];
}

export function wavelengthCm(speedCmS: number, frequencyHz: number): number {
  if (frequencyHz <= 0) return 0;
  return speedCmS / frequencyHz;
}

export function waveNumber(speedCmS: number, frequencyHz: number): number {
  const lambda = wavelengthCm(speedCmS, frequencyHz);
  return lambda > 0 ? TWO_PI / lambda : 0;
}

/**
 * Analytical transverse traveling wave:
 * u(x, t) = A * sin(omega * t - k * x)
 */
export function evaluateTransverseWave(
  xCm: number,
  t: number,
  params: TravelingWaveParams
): { u: number; vy: number } {
  const omega = TWO_PI * params.frequencyHz;
  const k = waveNumber(params.speedCmS, params.frequencyHz);
  const phase = omega * t - k * xCm;
  return {
    u: params.amplitudeCm * Math.sin(phase),
    vy: params.amplitudeCm * omega * Math.cos(phase),
  };
}

/**
 * Find the first wave crest position x in [xMin, xMax] at time t where
 * sin(omega*t - k*x) = +1, i.e., omega*t - k*x = pi/2 + 2*pi*m.
 */
export function findFirstCrestCm(
  t: number,
  params: TravelingWaveParams,
  xMinCm: number
): number {
  const lambda = wavelengthCm(params.speedCmS, params.frequencyHz);
  if (lambda <= 0) return xMinCm;
  const omega = TWO_PI * params.frequencyHz;
  const k = TWO_PI / lambda;
  // x_m = (omega*t - pi/2)/k + m*lambda
  const base = (omega * t - Math.PI / 2) / k;
  const m = Math.ceil((xMinCm - base) / lambda);
  return base + m * lambda;
}

/**
 * Analytical longitudinal wave displacement:
 * x(x0, t) = x0 + A_eff * sin(omega * t - k * x0)
 * Caps effective amplitude strictly below 0.85 / k so particles/coils never cross over.
 */
export function evaluateLongitudinalParticle(
  x0Cm: number,
  t: number,
  params: TravelingWaveParams
): { x: number; dx: number; strain: number } {
  const omega = TWO_PI * params.frequencyHz;
  const k = waveNumber(params.speedCmS, params.frequencyHz);
  const maxSafeAmp = k > 0 ? 0.72 / k : params.amplitudeCm;
  const amp = Math.min(params.amplitudeCm, maxSafeAmp);
  const phase = omega * t - k * x0Cm;
  const dx = amp * Math.sin(phase);
  // du/dx0 = -k * amp * cos(phase): most negative when cos(phase) = +1 (compression)
  const strain = -k * amp * Math.cos(phase);
  return {
    x: x0Cm + dx,
    dx,
    strain,
  };
}

/**
 * Locate compression (cos(omega*t - k*x) = +1) and rarefaction (cos = -1)
 * center positions inside [xMinCm, xMaxCm].
 */
export function findLongitudinalZones(
  t: number,
  params: TravelingWaveParams,
  xMinCm: number,
  xMaxCm: number
): { compressionsCm: number[]; rarefactionsCm: number[] } {
  const lambda = wavelengthCm(params.speedCmS, params.frequencyHz);
  if (lambda <= 0) return { compressionsCm: [], rarefactionsCm: [] };

  const omega = TWO_PI * params.frequencyHz;
  const k = TWO_PI / lambda;

  const compressionsCm: number[] = [];
  const rarefactionsCm: number[] = [];

  // Compression: omega*t - k*x = 2*pi*m => x = (omega*t)/k - m*lambda
  const compBase = (omega * t) / k;
  const mStart = Math.ceil((xMinCm - compBase) / lambda);
  for (let m = mStart; ; m++) {
    const x = compBase + m * lambda;
    if (x > xMaxCm) break;
    if (x >= xMinCm) compressionsCm.push(x);
  }

  // Rarefaction: offset by lambda/2 from compression
  const rareBase = compBase + lambda / 2;
  const rStart = Math.ceil((xMinCm - rareBase) / lambda);
  for (let m = rStart; ; m++) {
    const x = rareBase + m * lambda;
    if (x > xMaxCm) break;
    if (x >= xMinCm) rarefactionsCm.push(x);
  }

  return { compressionsCm, rarefactionsCm };
}

/**
 * Harmonic resonance frequency f_n for n = 1, 2, 3, 4...
 * - fixed-fixed: L = n * lambda / 2 => f_n = n * v / (2 * L)
 * - fixed-free:  L = (2n - 1) * lambda / 4 => f_n = (2n - 1) * v / (4 * L)
 */
export function standingHarmonicFrequency(
  n: number,
  boundary: BoundaryType,
  speedCmS = STANDING_WAVE_SPEED_CMS,
  lengthCm = STANDING_STRING_LENGTH_CM
): number {
  if (boundary === 'fixed-fixed') {
    return (n * speedCmS) / (2 * lengthCm);
  }
  return ((2 * n - 1) * speedCmS) / (4 * lengthCm);
}

/**
 * Exact analytical standing-wave superposition from incident + reflected traveling waves:
 *   y_inc = A * sin(omega * t - k * x)           (propagating +x)
 *   y_ref = A * sin(omega * t + k * x - 2*k*L + deltaPhi) (propagating -x from x = L)
 * where:
 *   - fixed-fixed: deltaPhi = pi  => y_total(L, t) = 0 always; y_total(0, t) = 0 when L = n * lambda/2
 *   - fixed-free:  deltaPhi = 0   => dy/dx(L, t) = 0 (antinode at L); y_total(0, t) = 0 when L = (2n-1) * lambda/4
 */
export function evaluateStandingWave(
  xCm: number,
  t: number,
  params: StandingWaveParams
): StandingWaveSample {
  const omega = TWO_PI * params.frequencyHz;
  const k = waveNumber(params.speedCmS, params.frequencyHz);

  const yInc = params.amplitudeCm * Math.sin(omega * t - k * xCm);
  let yRef: number;
  if (params.boundary === 'fixed-free') {
    // Left end (x = 0) is firmly anchored to the vibration generator pin (node at x = 0 for every f);
    // at resonance f = (2n + 1)v/(4L), k*L = (2n + 1)pi/2 yields an exact free antinode at x = L.
    yRef = -params.amplitudeCm * Math.sin(omega * t + k * xCm);
  } else {
    yRef =
      params.amplitudeCm *
      Math.sin(omega * t + k * xCm - 2 * k * params.lengthCm + Math.PI);
  }
  const yTotal = yInc + yRef;

  return { yInc, yRef, yTotal };
}

/**
 * Compute node and antinode positions along [0, L].
 */
export function analyzeStandingWave(
  params: StandingWaveParams
): StandingNodeAntinodeInfo {
  const lambda = wavelengthCm(params.speedCmS, params.frequencyHz);
  const L = params.lengthCm;
  if (lambda <= 0) {
    return {
      isResonant: false,
      harmonicIndex: null,
      nodePositionsCm: [],
      antinodePositionsCm: [],
    };
  }

  const halfLambda = lambda / 2;
  const quarterLambda = lambda / 4;
  const nodePositionsCm: number[] = [];
  const antinodePositionsCm: number[] = [];
  const eps = 1e-6;

  if (params.boundary === 'fixed-fixed') {
    // Nodes at L - m * (lambda / 2)
    for (let m = 0; ; m++) {
      const x = L - m * halfLambda;
      if (x < -eps) break;
      nodePositionsCm.push(Math.max(0, x));
    }
    // Antinodes at L - (m + 0.5) * (lambda / 2)
    for (let m = 0; ; m++) {
      const x = L - (m + 0.5) * halfLambda;
      if (x < -eps) break;
      if (x <= L + eps) antinodePositionsCm.push(Math.max(0, x));
    }
    nodePositionsCm.reverse();
    antinodePositionsCm.reverse();
  } else {
    // Referenced from the fixed driver node at x = 0:
    // Nodes at m * (lambda / 2), Antinodes at (2m + 1) * (lambda / 4)
    for (let m = 0; ; m++) {
      const x = m * halfLambda;
      if (x > L + eps) break;
      nodePositionsCm.push(Math.min(L, x));
    }
    for (let m = 0; ; m++) {
      const x = (2 * m + 1) * quarterLambda;
      if (x > L + eps) break;
      antinodePositionsCm.push(Math.min(L, x));
    }
  }

  // Check proximity to an exact integer harmonic n
  let harmonicIndex: number | null = null;
  for (let n = 1; n <= 20; n++) {
    const fn = standingHarmonicFrequency(n, params.boundary, params.speedCmS, L);
    if (Math.abs(params.frequencyHz - fn) < 0.04) {
      harmonicIndex = n;
      break;
    }
  }

  return {
    isResonant: harmonicIndex !== null,
    harmonicIndex,
    nodePositionsCm,
    antinodePositionsCm,
  };
}

/**
 * Persistence-of-vision motion blur blend factor in [0, 1] as a function of
 * apparent visual frequency fVisual = frequencyHz * speedMultiplier.
 * Returns 0 for fVisual <= 3.5 Hz (crisp single oscillating string),
 * smoothly ramps via Hermite smoothstep to 1.0 at 12.0 Hz (saturated).
 */
export function computeStandingBlurFactor(fVisualHz: number): number {
  if (!Number.isFinite(fVisualHz) || fVisualHz <= STANDING_BLUR_START_HZ) {
    return 0;
  }
  if (fVisualHz >= STANDING_BLUR_FULL_HZ) {
    return 1;
  }
  const u =
    (fVisualHz - STANDING_BLUR_START_HZ) /
    (STANDING_BLUR_FULL_HZ - STANDING_BLUR_START_HZ);
  return u * u * (3 - 2 * u);
}
