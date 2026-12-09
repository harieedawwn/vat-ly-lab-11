export const TWO_PI = Math.PI * 2;

// Ripple Tank physical constants (3:2 ratio matching 240x160 buffer)
export const TANK_WIDTH_CM = 24;
export const TANK_HEIGHT_CM = 16;
export const WATER_WAVE_SPEED_CMS = 6.0;
export const RIPPLE_EPSILON_CM = 0.35;

// Young's Double-Slit constants
export const YOUNG_SCREEN_HALF_WIDTH_MM = 12;

export interface RippleTankParams {
  /** Separation between S1 and S2 in cm */
  separationCm: number;
  /** Frequency in Hz */
  frequencyHz: number;
  /** Phase difference deltaPhi of S2 relative to S1 in rad (0 to pi) */
  deltaPhiRad: number;
}

export interface RippleProbeSample {
  d1Cm: number;
  d2Cm: number;
  deltaDCm: number;
  deltaDInLambda: number;
  lambdaCm: number;
  u1: number;
  u2: number;
  uTotal: number;
  /** Normalized amplitude ratio in [0, 1] at probe location (1 = constructive, 0 = destructive) */
  localEnvelopeRatio: number;
}

export interface HyperbolaCurve {
  order: number;
  type: 'max' | 'min';
  points: Array<{ xCm: number; yCm: number }>;
}

export interface YoungParams {
  /** Wavelength in nm (380 - 760) */
  wavelengthNm: number;
  /** Slit separation a in mm (0.2 - 2.0) */
  slitSeparationMm: number;
  /** Distance from slits to screen D in m (0.5 - 2.5) */
  screenDistanceM: number;
  /** White light multi-spectral superposition mode */
  isWhiteLight: boolean;
}

export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export function waterWavelengthCm(frequencyHz: number): number {
  if (frequencyHz <= 0) return 0;
  return WATER_WAVE_SPEED_CMS / frequencyHz;
}

export function getRippleSourcePositions(separationCm: number): {
  s1: { xCm: number; yCm: number };
  s2: { xCm: number; yCm: number };
} {
  const cx = TANK_WIDTH_CM * 0.5;
  const cy = TANK_HEIGHT_CM * 0.5;
  const half = separationCm * 0.5;
  return {
    s1: { xCm: cx - half, yCm: cy },
    s2: { xCm: cx + half, yCm: cy },
  };
}

/**
 * Exact 2D cylindrical wave superposition at point (xCm, yCm) and time t:
 * u(x,y,t) = (A / sqrt(r1 + eps)) * cos(k*r1 - w*t) + (A / sqrt(r2 + eps)) * cos(k*r2 - w*t + deltaPhi)
 */
export function evaluateRipplePoint(
  xCm: number,
  yCm: number,
  t: number,
  params: RippleTankParams
): RippleProbeSample {
  const { s1, s2 } = getRippleSourcePositions(params.separationCm);
  const d1Cm = Math.hypot(xCm - s1.xCm, yCm - s1.yCm);
  const d2Cm = Math.hypot(xCm - s2.xCm, yCm - s2.yCm);
  const lambdaCm = waterWavelengthCm(params.frequencyHz);
  const k = lambdaCm > 0 ? TWO_PI / lambdaCm : 0;
  const omega = TWO_PI * params.frequencyHz;

  const a1 = 1 / Math.sqrt(d1Cm + RIPPLE_EPSILON_CM);
  const a2 = 1 / Math.sqrt(d2Cm + RIPPLE_EPSILON_CM);

  const u1 = a1 * Math.cos(k * d1Cm - omega * t);
  const u2 = a2 * Math.cos(k * d2Cm - omega * t + params.deltaPhiRad);
  const uTotal = u1 + u2;

  const deltaDCm = Math.abs(d2Cm - d1Cm);
  const deltaDInLambda = lambdaCm > 0 ? deltaDCm / lambdaCm : 0;

  // Phase difference between the two arriving waves at this point:
  // phi2 - phi1 = k*(d2 - d1) + deltaPhi
  const phaseDiff = k * (d2Cm - d1Cm) + params.deltaPhiRad;
  const localEnvelopeRatio = Math.abs(Math.cos(phaseDiff * 0.5));

  return {
    d1Cm,
    d2Cm,
    deltaDCm,
    deltaDInLambda,
    lambdaCm,
    u1,
    u2,
    uTotal,
    localEnvelopeRatio,
  };
}

/**
 * Generate exact parametric hyperbola curves for constructive maxima and destructive minima
 * inside the [0, TANK_WIDTH_CM] x [0, TANK_HEIGHT_CM] ripple tank.
 * Constructive: d2 - d1 = (m - deltaPhi / 2pi) * lambda
 * Destructive:  d2 - d1 = (m + 0.5 - deltaPhi / 2pi) * lambda
 */
export function computeInterferenceHyperbolas(
  params: RippleTankParams,
  samplesPerCurve = 96
): HyperbolaCurve[] {
  const lambda = waterWavelengthCm(params.frequencyHz);
  if (lambda <= 0 || params.separationCm <= 0.1) return [];

  const cx = TANK_WIDTH_CM * 0.5;
  const cy = TANK_HEIGHT_CM * 0.5;
  const c = params.separationCm * 0.5;
  const phaseShiftOrders = params.deltaPhiRad / TWO_PI;
  const maxOrder = Math.floor(params.separationCm / lambda) + 1;
  const curves: HyperbolaCurve[] = [];

  const buildBranch = (
    targetDelta: number,
    order: number,
    type: 'max' | 'min'
  ) => {
    if (Math.abs(targetDelta) >= params.separationCm - 0.05) return;
    const points: Array<{ xCm: number; yCm: number }> = [];

    if (Math.abs(targetDelta) < 1e-6) {
      for (let i = 0; i <= samplesPerCurve; i++) {
        points.push({ xCm: cx, yCm: (TANK_HEIGHT_CM * i) / samplesPerCurve });
      }
      curves.push({ order, type, points });
      return;
    }

    const aHyp = Math.abs(targetDelta) * 0.5;
    const bHyp = Math.sqrt(Math.max(0, c * c - aHyp * aHyp));
    if (bHyp < 1e-4) return;

    // d2 - d1 = targetDelta: when targetDelta > 0, point is closer to S1 (x < cx)
    const dir = targetDelta > 0 ? -1 : 1;
    const uMax = Math.asinh((TANK_HEIGHT_CM * 0.55) / bHyp);

    for (let i = 0; i <= samplesPerCurve; i++) {
      const u = -uMax + (2 * uMax * i) / samplesPerCurve;
      const xCm = cx + dir * aHyp * Math.cosh(u);
      const yCm = cy + bHyp * Math.sinh(u);
      if (xCm >= -0.5 && xCm <= TANK_WIDTH_CM + 0.5) {
        points.push({ xCm, yCm });
      }
    }

    if (points.length >= 2) {
      curves.push({ order, type, points });
    }
  };

  for (let m = -maxOrder; m <= maxOrder; m++) {
    buildBranch((m - phaseShiftOrders) * lambda, m, 'max');
    buildBranch((m + 0.5 - phaseShiftOrders) * lambda, m, 'min');
  }

  return curves;
}

/**
 * Young's double-slit fringe spacing in mm:
 * i = (lambda * D) / a
 */
export function youngFringeSpacingMm(
  wavelengthNm: number,
  slitSeparationMm: number,
  screenDistanceM: number
): number {
  if (slitSeparationMm <= 0) return 0;
  return (wavelengthNm * screenDistanceM) / (slitSeparationMm * 1000);
}

/**
 * Exact Young's double-slit intensity profile I(y) / I0 in [0, 1]:
 * I(y) = cos^2(pi * a * y / (lambda * D)) * sinc^2(pi * b * y / (lambda * D))
 * with realistic slit width ratio b = 0.16 * a.
 */
export function evaluateYoungIntensity(
  yMm: number,
  wavelengthNm: number,
  slitSeparationMm: number,
  screenDistanceM: number,
  slitWidthRatio = 0.16
): number {
  const iMm = youngFringeSpacingMm(wavelengthNm, slitSeparationMm, screenDistanceM);
  if (iMm <= 1e-9) return 0;

  // pi * a * y / (lambda * D) = pi * y / i
  const beta = (Math.PI * yMm) / iMm;
  const cosVal = Math.cos(beta);
  const interference = cosVal * cosVal;

  const alpha = beta * slitWidthRatio;
  const sincVal = Math.abs(alpha) < 1e-8 ? 1 : Math.sin(alpha) / alpha;
  const diffraction = sincVal * sincVal;

  return interference * diffraction;
}

/**
 * Dan Bruton's canonical visible-spectrum wavelength-to-RGB algorithm (380 - 760 nm).
 * Returns linear-to-sRGB gamma-corrected values in [0, 255].
 */
export function wavelengthToRgb(wavelengthNm: number): RgbColor {
  const wl = Math.max(380, Math.min(760, wavelengthNm));
  let r = 0;
  let g = 0;
  let b = 0;

  if (wl >= 380 && wl < 440) {
    r = -(wl - 440) / (440 - 380);
    g = 0;
    b = 1;
  } else if (wl >= 440 && wl < 490) {
    r = 0;
    g = (wl - 440) / (490 - 440);
    b = 1;
  } else if (wl >= 490 && wl < 510) {
    r = 0;
    g = 1;
    b = -(wl - 510) / (510 - 490);
  } else if (wl >= 510 && wl < 580) {
    r = (wl - 510) / (580 - 510);
    g = 1;
    b = 0;
  } else if (wl >= 580 && wl < 645) {
    r = 1;
    g = -(wl - 645) / (645 - 580);
    b = 0;
  } else {
    r = 1;
    g = 0;
    b = 0;
  }

  // Intensity falloff near spectral vision limits
  let factor = 1.0;
  if (wl >= 380 && wl < 420) {
    factor = 0.3 + (0.7 * (wl - 380)) / (420 - 380);
  } else if (wl > 700 && wl <= 760) {
    factor = 0.3 + (0.7 * (760 - wl)) / (760 - 700);
  }

  const gamma = 0.8;
  const toByte = (c: number) =>
    c <= 0 ? 0 : Math.round(255 * Math.pow(c * factor, gamma));

  return {
    r: toByte(r),
    g: toByte(g),
    b: toByte(b),
  };
}

// Precomputed spectral table for White Light Young's interference superposition
const WHITE_SPECTRUM_SAMPLES = (() => {
  const samples: Array<{ wavelengthNm: number; r: number; g: number; b: number }> = [];
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  for (let wl = 400; wl <= 720; wl += 10) {
    const rgb = wavelengthToRgb(wl);
    samples.push({ wavelengthNm: wl, ...rgb });
    sumR += rgb.r;
    sumG += rgb.g;
    sumB += rgb.b;
  }
  return { samples, sumR, sumG, sumB };
})();

/**
 * Evaluate display RGB color and normalized brightness at position yMm on screen E.
 * In white-light mode, sums across 33 visible spectral lines normalized so y = 0 is pure white.
 */
export function evaluateYoungScreenColor(
  yMm: number,
  params: YoungParams
): { r: number; g: number; b: number; intensity: number } {
  if (!params.isWhiteLight) {
    const intensity = evaluateYoungIntensity(
      yMm,
      params.wavelengthNm,
      params.slitSeparationMm,
      params.screenDistanceM
    );
    const base = wavelengthToRgb(params.wavelengthNm);
    // Gentle display gamma lift so low-intensity shoulders remain visibly smooth
    const vis = Math.pow(intensity, 0.72);
    return {
      r: Math.round(base.r * vis),
      g: Math.round(base.g * vis),
      b: Math.round(base.b * vis),
      intensity,
    };
  }

  let accR = 0;
  let accG = 0;
  let accB = 0;
  let accI = 0;
  const { samples, sumR, sumG, sumB } = WHITE_SPECTRUM_SAMPLES;

  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    const I = evaluateYoungIntensity(
      yMm,
      s.wavelengthNm,
      params.slitSeparationMm,
      params.screenDistanceM
    );
    accR += s.r * I;
    accG += s.g * I;
    accB += s.b * I;
    accI += I;
  }

  const rNorm = Math.min(1, accR / sumR);
  const gNorm = Math.min(1, accG / sumG);
  const bNorm = Math.min(1, accB / sumB);
  const intensity = accI / samples.length;

  return {
    r: Math.round(255 * Math.pow(rNorm, 0.78)),
    g: Math.round(255 * Math.pow(gNorm, 0.78)),
    b: Math.round(255 * Math.pow(bNorm, 0.78)),
    intensity,
  };
}
