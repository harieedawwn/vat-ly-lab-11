export const TWO_PI = Math.PI * 2;
export const TRUE_SOUND_SPEED_MS = 340;
export const TUBE_LENGTH_MM = 660;
export const RESONANCE_HALF_WIDTH_MM = 14;

export interface TuningForkNote {
  note: 'C' | 'D' | 'E' | 'F' | 'G' | 'A' | 'B';
  frequencyHz: number;
}

export const TUNING_FORK_NOTES: TuningForkNote[] = [
  { note: 'C', frequencyHz: 262 },
  { note: 'D', frequencyHz: 294 },
  { note: 'E', frequencyHz: 330 },
  { note: 'F', frequencyHz: 349 },
  { note: 'G', frequencyHz: 392 },
  { note: 'A', frequencyHz: 440 },
  { note: 'B', frequencyHz: 494 },
];

export const SEC_PER_DIV_MS_OPTIONS = [0.2, 0.5, 1, 2, 5] as const;
export const VOLTS_PER_DIV_OPTIONS = [0.5, 1, 2, 5] as const;

export interface TriggerResult {
  found: boolean;
  /** Floating-point sample index of the rising zero-crossing */
  sampleIndex: number;
}

export interface TubeAcousticsState {
  wavelengthMm: number;
  resonancePositionsMm: number[];
  /** Normalized Lorentzian resonance response in [0, 1] */
  resonanceFactor: number;
  /** Simulated sound pressure level in dB (46 - 86 dB) */
  decibelLevel: number;
  /** Target Web Audio gain (safe classroom level) */
  audioGain: number;
  /** Nearest resonance harmonic index (1-based) if within tolerance */
  activeResonanceOrder: number | null;
}

export interface SpeedMeasurement {
  deltaLMm: number;
  speedMs: number;
}

/**
 * Find the first rising zero-crossing (samples[i-1] <= 0 && samples[i] > 0)
 * with sub-sample linear interpolation for a completely jitter-free oscilloscope trace.
 */
export function findRisingZeroCrossing(
  samples: ArrayLike<number>,
  startIndex = 1,
  maxSearchIndex?: number
): TriggerResult {
  const limit = Math.min(
    samples.length - 1,
    maxSearchIndex ?? samples.length - 1
  );
  for (let i = Math.max(1, startIndex); i <= limit; i++) {
    const prev = samples[i - 1];
    const curr = samples[i];
    if (prev <= 0 && curr > 0) {
      const denom = curr - prev;
      const frac = denom > 1e-12 ? -prev / denom : 0;
      return {
        found: true,
        sampleIndex: i - 1 + frac,
      };
    }
  }
  return {
    found: false,
    sampleIndex: Math.max(0, startIndex),
  };
}

/**
 * Evaluate analytical triggered oscilloscope voltage at time offset tSec from left edge (t = 0).
 * Rising zero-crossing locked cleanly at t = 0: V(t) = V_peak * sin(2 * pi * f * t).
 */
export function evaluateOscilloscopeAnalytical(
  tSec: number,
  frequencyHz: number,
  peakVolts: number
): number {
  return peakVolts * Math.sin(TWO_PI * frequencyHz * tSec);
}

/**
 * Acoustic wavelength in millimeters: lambda = (v * 1000) / f
 */
export function soundWavelengthMm(
  frequencyHz: number,
  speedMs = TRUE_SOUND_SPEED_MS
): number {
  if (frequencyHz <= 0) return 0;
  return (speedMs * 1000) / frequencyHz;
}

/**
 * Closed-open air column resonance lengths inside [0, tubeLengthMm]:
 * l_n = (2n - 1) * lambda / 4 for n = 1, 2, 3, ...
 */
export function computeTubeResonancesMm(
  frequencyHz: number,
  speedMs = TRUE_SOUND_SPEED_MS,
  tubeLengthMm = TUBE_LENGTH_MM
): number[] {
  const lambdaMm = soundWavelengthMm(frequencyHz, speedMs);
  if (lambdaMm <= 0) return [];
  const positions: number[] = [];
  for (let n = 1; ; n++) {
    const l = ((2 * n - 1) * lambdaMm) / 4;
    if (l > tubeLengthMm) break;
    positions.push(l);
  }
  return positions;
}

/**
 * Evaluate acoustic resonance response, dB level, and audio gain for piston position lMm.
 * Uses a sharp Lorentzian peak centered at each closed-open resonance l_n = (2n - 1)*lambda/4.
 */
export function evaluateTubeAcoustics(
  pistonMm: number,
  frequencyHz: number,
  speedMs = TRUE_SOUND_SPEED_MS,
  tubeLengthMm = TUBE_LENGTH_MM
): TubeAcousticsState {
  const wavelengthMm = soundWavelengthMm(frequencyHz, speedMs);
  const resonancePositionsMm = computeTubeResonancesMm(
    frequencyHz,
    speedMs,
    tubeLengthMm
  );

  let maxLorentzian = 0;
  let nearestOrder: number | null = null;
  let minDist = Infinity;

  const gammaSq = RESONANCE_HALF_WIDTH_MM * RESONANCE_HALF_WIDTH_MM;

  for (let i = 0; i < resonancePositionsMm.length; i++) {
    const dist = Math.abs(pistonMm - resonancePositionsMm[i]);
    const lorentz = gammaSq / (dist * dist + gammaSq);
    if (lorentz > maxLorentzian) {
      maxLorentzian = lorentz;
    }
    if (dist < minDist) {
      minDist = dist;
      nearestOrder = i + 1;
    }
  }

  // Smoothly suppress resonance right at piston = 0 (closed against speaker)
  const clearance = Math.min(1, Math.max(0, pistonMm / 20));
  const resonanceFactor = maxLorentzian * clearance;

  const decibelLevel = 46 + 40 * resonanceFactor;
  const audioGain = 0.03 + 0.24 * resonanceFactor;
  const activeResonanceOrder = minDist <= 10 && clearance > 0.5 ? nearestOrder : null;

  return {
    wavelengthMm,
    resonancePositionsMm,
    resonanceFactor,
    decibelLevel,
    audioGain,
    activeResonanceOrder,
  };
}

/**
 * Standing wave displacement envelope inside the air column [0, pistonMm].
 * y = 0 is the bottom open speaker mouth; y = pistonMm is the closed piston (always a node).
 */
export function evaluateAirColumnWave(
  yMm: number,
  pistonMm: number,
  tSec: number,
  frequencyHz: number,
  speedMs = TRUE_SOUND_SPEED_MS
): number {
  const lambdaMm = soundWavelengthMm(frequencyHz, speedMs);
  if (lambdaMm <= 0 || pistonMm <= 0) return 0;
  const k = TWO_PI / lambdaMm;
  // Visual oscillation slowed gently so students clearly observe the standing wave breathing
  const visualOmega = TWO_PI * 2.2;
  return Math.sin(k * (pistonMm - yMm)) * Math.cos(visualOmega * tSec);
}

/**
 * Compute Δl = |l2 - l1| and measured sound speed v = 2 * Δl * f (in m/s).
 */
export function computeMeasuredSpeed(
  l1Mm: number,
  l2Mm: number,
  frequencyHz: number
): SpeedMeasurement {
  const deltaLMm = Math.abs(l2Mm - l1Mm);
  const speedMs = 2 * (deltaLMm / 1000) * frequencyHz;
  return { deltaLMm, speedMs };
}
