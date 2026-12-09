export const TWO_PI = Math.PI * 2;
export const DEFAULT_MASS_KG = 0.2;
export const RESONANCE_STATIC_DEFLECTION_CM = 1.6;

export interface HarmonicParams {
  /** Amplitude in cm */
  amplitudeCm: number;
  /** Angular frequency in rad/s */
  omega: number;
  /** Initial phase in rad (-pi to +pi) */
  phi: number;
  /** Phase offset for secondary comparison oscillator in rad */
  deltaPhi: number;
  /** Mass in kg for energy calculation */
  massKg?: number;
}

export interface HarmonicState {
  t: number;
  /** Accumulated phase in [0, 2*pi) */
  theta: number;
}

export interface HarmonicSample {
  t: number;
  theta: number;
  /** Displacement in cm */
  x: number;
  /** Velocity in cm/s */
  v: number;
  /** Acceleration in cm/s^2 */
  a: number;
  /** Kinetic energy in mJ */
  kineticMj: number;
  /** Potential energy in mJ */
  potentialMj: number;
  /** Total mechanical energy in mJ */
  totalMj: number;
}

export interface DampedForcedParams {
  /** Natural frequency f0 in Hz */
  f0: number;
  /** Driving frequency f in Hz */
  fDrive: number;
  /** Damping ratio zeta (>= 0) */
  zeta: number;
  /** Driving amplitude factor: 0 for pure damped, >0 for forced resonance */
  isDriven: boolean;
  /** Initial amplitude for damped release in cm */
  initialAmplitudeCm: number;
}

export interface DampedForcedState {
  t: number;
  /** Displacement in cm */
  x: number;
  /** Velocity in cm/s */
  v: number;
  /** Acceleration in cm/s^2 */
  a: number;
  /** Driving excitation phase in rad */
  drivePhase: number;
}

export interface ResonanceCurvePoint {
  f: number;
  amplitudeCm: number;
}

export function wrapAngle(angle: number): number {
  const mod = angle % TWO_PI;
  return mod < 0 ? mod + TWO_PI : mod;
}

export function createInitialHarmonicState(phi: number): HarmonicState {
  return {
    t: 0,
    theta: wrapAngle(phi),
  };
}

export function stepHarmonic(
  state: HarmonicState,
  omega: number,
  dt: number
): HarmonicState {
  return {
    t: state.t + dt,
    theta: wrapAngle(state.theta + omega * dt),
  };
}

export function evaluateHarmonic(
  state: HarmonicState,
  params: HarmonicParams,
  phaseOffset = 0
): HarmonicSample {
  const massKg = params.massKg ?? DEFAULT_MASS_KG;
  const theta = wrapAngle(state.theta + phaseOffset);
  const A = params.amplitudeCm;
  const w = params.omega;

  const cosT = Math.cos(theta);
  const sinT = Math.sin(theta);

  const x = A * cosT;
  const v = -w * A * sinT;
  const a = -w * w * x;

  // Convert cm -> m (factor 1e-2) and J -> mJ (factor 1e3) => 1e-4 * 1e3 = 0.1
  const xM = x * 0.01;
  const vM = v * 0.01;
  const kineticMj = 0.5 * massKg * vM * vM * 1000;
  const potentialMj = 0.5 * massKg * w * w * xM * xM * 1000;
  const totalMj = kineticMj + potentialMj;

  return {
    t: state.t,
    theta,
    x,
    v,
    a,
    kineticMj,
    potentialMj,
    totalMj,
  };
}

export function createInitialDampedState(
  params: DampedForcedParams
): DampedForcedState {
  const w0 = TWO_PI * params.f0;
  const x0 = params.isDriven ? 0 : params.initialAmplitudeCm;
  const driveAccel0 = params.isDriven
    ? RESONANCE_STATIC_DEFLECTION_CM * w0 * w0
    : 0;
  return {
    t: 0,
    x: x0,
    v: 0,
    a: -w0 * w0 * x0 + driveAccel0,
    drivePhase: 0,
  };
}

function computeDampedForcedAccel(
  x: number,
  v: number,
  drivePhase: number,
  w0: number,
  zeta: number,
  driveAccelAmp: number
): number {
  const drive = driveAccelAmp > 0 ? driveAccelAmp * Math.cos(drivePhase) : 0;
  return drive - 2 * zeta * w0 * v - w0 * w0 * x;
}

/**
 * Fixed-step 4th-order Runge-Kutta integrator for:
 * x'' + 2*zeta*w0*x' + w0^2*x = (F0/m)*cos(drivePhase)
 * Uses continuous phase accumulation so live slider changes to fDrive never jump phase.
 */
export function stepDampedForcedRK4(
  state: DampedForcedState,
  params: DampedForcedParams,
  dt: number
): DampedForcedState {
  const w0 = TWO_PI * params.f0;
  const wDrive = TWO_PI * params.fDrive;
  const zeta = Math.max(0, params.zeta);
  const driveAccelAmp = params.isDriven
    ? RESONANCE_STATIC_DEFLECTION_CM * w0 * w0
    : 0;

  const { x, v, drivePhase } = state;

  const k1x = v;
  const k1v = computeDampedForcedAccel(x, v, drivePhase, w0, zeta, driveAccelAmp);

  const halfDt = 0.5 * dt;
  const phaseMid = drivePhase + wDrive * halfDt;

  const x2 = x + halfDt * k1x;
  const v2 = v + halfDt * k1v;
  const k2x = v2;
  const k2v = computeDampedForcedAccel(x2, v2, phaseMid, w0, zeta, driveAccelAmp);

  const x3 = x + halfDt * k2x;
  const v3 = v + halfDt * k2v;
  const k3x = v3;
  const k3v = computeDampedForcedAccel(x3, v3, phaseMid, w0, zeta, driveAccelAmp);

  const phaseEnd = drivePhase + wDrive * dt;
  const x4 = x + dt * k3x;
  const v4 = v + dt * k3v;
  const k4x = v4;
  const k4v = computeDampedForcedAccel(x4, v4, phaseEnd, w0, zeta, driveAccelAmp);

  const nextX = x + (dt / 6) * (k1x + 2 * k2x + 2 * k3x + k4x);
  const nextV = v + (dt / 6) * (k1v + 2 * k2v + 2 * k3v + k4v);
  const nextPhase = wrapAngle(phaseEnd);
  const nextA = computeDampedForcedAccel(
    nextX,
    nextV,
    nextPhase,
    w0,
    zeta,
    driveAccelAmp
  );

  return {
    t: state.t + dt,
    x: nextX,
    v: nextV,
    a: nextA,
    drivePhase: nextPhase,
  };
}

/**
 * Analytical steady-state amplitude A(f) in cm for a harmonic driven damped oscillator:
 * A(f) = A_static / sqrt((1 - r^2)^2 + (2 * zeta * r)^2), where r = f / f0
 */
export function resonanceAmplitude(
  f: number,
  f0: number,
  zeta: number,
  staticDeflectionCm = RESONANCE_STATIC_DEFLECTION_CM
): number {
  if (f0 <= 0) return 0;
  const r = f / f0;
  const denomSq = Math.pow(1 - r * r, 2) + Math.pow(2 * Math.max(zeta, 0.005) * r, 2);
  return staticDeflectionCm / Math.sqrt(denomSq);
}

export function sampleResonanceCurve(
  fMin: number,
  fMax: number,
  f0: number,
  zeta: number,
  steps = 180
): ResonanceCurvePoint[] {
  const points: ResonanceCurvePoint[] = [];
  for (let i = 0; i <= steps; i++) {
    const f = fMin + ((fMax - fMin) * i) / steps;
    points.push({
      f,
      amplitudeCm: resonanceAmplitude(f, f0, zeta),
    });
  }
  return points;
}

export function dampedEnvelope(
  t: number,
  initialAmplitudeCm: number,
  f0: number,
  zeta: number
): number {
  const w0 = TWO_PI * f0;
  return initialAmplitudeCm * Math.exp(-Math.max(0, zeta) * w0 * t);
}

// ============================================================================
// Simple Pendulum (Exact Nonlinear RK4 Dynamics)
// ============================================================================

export const DEG_TO_RAD = Math.PI / 180;
export const RAD_TO_DEG = 180 / Math.PI;
export const PENDULUM_MAX_ANGLE_DEG = 45;

export interface PendulumGravityPreset {
  id: 'earth' | 'moon' | 'mars';
  label: string;
  g: number;
}

export const PENDULUM_GRAVITY_PRESETS: readonly PendulumGravityPreset[] = [
  { id: 'earth', label: 'Trái Đất', g: 9.81 },
  { id: 'moon', label: 'Mặt Trăng', g: 1.62 },
  { id: 'mars', label: 'Sao Hỏa', g: 3.72 },
] as const;

export interface PendulumParams {
  /** String length l in meters (0.40 - 2.00 m) */
  lengthM: number;
  /** Bob mass m in kg (0.10 - 1.00 kg) */
  massKg: number;
  /** Initial release angle magnitude in degrees (2 - 45 deg) */
  initialAngleDeg: number;
  /** Gravitational acceleration g in m/s^2 */
  gravity: number;
}

export interface PendulumState {
  t: number;
  /** Angular displacement theta in radians (+ = right, - = left) */
  theta: number;
  /** Angular velocity d(theta)/dt in rad/s */
  omegaTheta: number;
}

export interface PendulumSample {
  t: number;
  theta: number;
  /** Angular displacement in degrees */
  alphaDeg: number;
  omegaTheta: number;
  /** Arc displacement s = l * theta in cm */
  arcCm: number;
  /** Instantaneous speed v = l * |omegaTheta| in m/s */
  speedMs: number;
  /** Signed tangential velocity l * omegaTheta in m/s */
  signedVelocityMs: number;
  /** Kinetic energy W_d = 0.5 * m * (l * omegaTheta)^2 in mJ */
  kineticMj: number;
  /** Gravitational potential energy W_t = m * g * l * (1 - cos(theta)) in mJ */
  potentialMj: number;
  /** Total conserved mechanical energy W = W_d + W_t in mJ */
  totalMj: number;
  /** Weight P = m * g in N */
  weightN: number;
  /** String tension T = m * g * cos(theta) + m * l * omegaTheta^2 in N */
  tensionN: number;
  /** Tangential restoring force F_t = -m * g * sin(theta) in N */
  tangentialForceN: number;
  /** Small-angle harmonic period T0 = 2 * pi * sqrt(l / g) in s */
  periodSmallAngleS: number;
  /** Exact nonlinear period T(theta_max) via Arithmetic-Geometric Mean in s */
  periodExactS: number;
  /** Maximum swing angle magnitude implied by current mechanical energy in rad */
  maxAngleRad: number;
}

export function createInitialPendulumState(
  initialAngleDeg: number,
  sign: 1 | -1 = 1
): PendulumState {
  const clamped = Math.max(
    -PENDULUM_MAX_ANGLE_DEG,
    Math.min(PENDULUM_MAX_ANGLE_DEG, Math.abs(initialAngleDeg) * sign)
  );
  return {
    t: 0,
    theta: clamped * DEG_TO_RAD,
    omegaTheta: 0,
  };
}

/**
 * Exact nonlinear period of a simple pendulum with maximum angle thetaMaxRad:
 * T = 2 * pi * sqrt(l / g) / AGM(1, cos(thetaMax / 2))
 */
export function computePendulumExactPeriod(
  lengthM: number,
  gravity: number,
  thetaMaxRad: number
): number {
  const safeL = Math.max(0.05, lengthM);
  const safeG = Math.max(0.05, gravity);
  const t0 = TWO_PI * Math.sqrt(safeL / safeG);
  const clampedTheta = Math.min(Math.PI - 1e-4, Math.abs(thetaMaxRad));
  if (clampedTheta < 1e-6) return t0;

  let a = 1;
  let b = Math.cos(clampedTheta * 0.5);
  for (let i = 0; i < 6; i++) {
    const nextA = 0.5 * (a + b);
    const nextB = Math.sqrt(a * b);
    a = nextA;
    b = nextB;
    if (Math.abs(a - b) < 1e-14) break;
  }
  return t0 / a;
}

/**
 * Fixed-step 4th-order Runge-Kutta integrator for the exact nonlinear simple pendulum:
 * d(theta)/dt = omegaTheta
 * d(omegaTheta)/dt = -(g / l) * sin(theta)
 */
export function stepPendulumRK4(
  state: PendulumState,
  params: PendulumParams,
  dt: number
): PendulumState {
  const safeL = Math.max(0.05, params.lengthM);
  const gOverL = params.gravity / safeL;
  const { theta, omegaTheta } = state;

  const k1Theta = omegaTheta;
  const k1Omega = -gOverL * Math.sin(theta);

  const halfDt = 0.5 * dt;
  const theta2 = theta + halfDt * k1Theta;
  const omega2 = omegaTheta + halfDt * k1Omega;
  const k2Theta = omega2;
  const k2Omega = -gOverL * Math.sin(theta2);

  const theta3 = theta + halfDt * k2Theta;
  const omega3 = omegaTheta + halfDt * k2Omega;
  const k3Theta = omega3;
  const k3Omega = -gOverL * Math.sin(theta3);

  const theta4 = theta + dt * k3Theta;
  const omega4 = omegaTheta + dt * k3Omega;
  const k4Theta = omega4;
  const k4Omega = -gOverL * Math.sin(theta4);

  return {
    t: state.t + dt,
    theta: theta + (dt / 6) * (k1Theta + 2 * k2Theta + 2 * k3Theta + k4Theta),
    omegaTheta:
      omegaTheta + (dt / 6) * (k1Omega + 2 * k2Omega + 2 * k3Omega + k4Omega),
  };
}

export function evaluatePendulum(
  state: PendulumState,
  params: PendulumParams
): PendulumSample {
  const l = Math.max(0.05, params.lengthM);
  const m = Math.max(0.01, params.massKg);
  const g = Math.max(0.05, params.gravity);
  const { theta, omegaTheta } = state;

  const sinT = Math.sin(theta);
  const cosT = Math.cos(theta);
  const alphaDeg = theta * RAD_TO_DEG;
  const arcCm = l * theta * 100;
  const signedVelocityMs = l * omegaTheta;
  const speedMs = Math.abs(signedVelocityMs);

  const kineticJ = 0.5 * m * signedVelocityMs * signedVelocityMs;
  const potentialJ = m * g * l * (1 - cosT);
  const totalJ = kineticJ + potentialJ;

  const weightN = m * g;
  const tensionN = m * g * cosT + m * l * omegaTheta * omegaTheta;
  const tangentialForceN = -m * g * sinT;

  const periodSmallAngleS = TWO_PI * Math.sqrt(l / g);
  const cosMax = Math.max(-0.9999, Math.min(1, 1 - totalJ / (m * g * l)));
  const maxAngleRad = Math.acos(cosMax);
  const periodExactS = computePendulumExactPeriod(l, g, maxAngleRad);

  return {
    t: state.t,
    theta,
    alphaDeg,
    omegaTheta,
    arcCm,
    speedMs,
    signedVelocityMs,
    kineticMj: kineticJ * 1000,
    potentialMj: potentialJ * 1000,
    totalMj: totalJ * 1000,
    weightN,
    tensionN,
    tangentialForceN,
    periodSmallAngleS,
    periodExactS,
    maxAngleRad,
  };
}

