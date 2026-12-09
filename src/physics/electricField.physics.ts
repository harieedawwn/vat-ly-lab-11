export interface PointCharge {
  id: number;
  /** Position in meters, centered world: x in [-0.8, 0.8] */
  xM: number;
  /** Position in meters, centered world: y in [-0.5, 0.5], +y upward */
  yM: number;
  /** Charge magnitude in microcoulombs (-5 to +5 uC) */
  qMicroC: number;
}

export type ChargePresetId = 'single' | 'same-sign' | 'dipole' | 'three';

export interface FieldBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export interface ElectricFieldComponent {
  chargeId: number;
  qMicroC: number;
  ex: number;
  ey: number;
  mag: number;
}

export interface ElectricFieldSample {
  ex: number;
  ey: number;
  mag: number;
  components: ElectricFieldComponent[];
}

export interface PairwiseCoulombForce {
  /** Index/id of target charge experiencing force */
  onChargeId: number;
  /** Index/id of source charge exerting force */
  fromChargeId: number;
  fx: number;
  fy: number;
  mag: number;
}

export interface NetCoulombForce {
  chargeId: number;
  fx: number;
  fy: number;
  mag: number;
}

export interface FieldLinePoint {
  xM: number;
  yM: number;
}

export interface FieldLine {
  points: FieldLinePoint[];
}

export type ParticleKind = 'electron' | 'proton';

export interface BeamParams {
  /** Voltage U = V_top - V_bottom in Volts (-100 to +100 V) */
  voltageV: number;
  /** Plate spacing d in cm (5 to 20 cm) */
  spacingCm: number;
  particle: ParticleKind;
  /** Initial horizontal speed in m/s */
  v0Ms: number;
}

export interface BeamTrajectoryInfo {
  /** Electric field vertical component Ey = -U / d (V/m), +y upward */
  eyVm: number;
  /** Vertical acceleration ay = q * Ey / m (m/s^2) */
  ayMs2: number;
  /** Exact time when particle exits plates or hits top/bottom plate (s) */
  tEnd: number;
  /** Whether particle collided with a plate before x = L */
  hitPlate: 'top' | 'bottom' | null;
  /** Exact impact or exit position (m) */
  xEndM: number;
  yEndM: number;
  /** Exact velocity at tEnd (m/s) */
  vxEndMs: number;
  vyEndMs: number;
}

export interface BeamSample {
  xM: number;
  yM: number;
  vxMs: number;
  vyMs: number;
  /** Whether particle has already terminated on plate or exited */
  ended: boolean;
}

export interface PathPoint {
  /** Horizontal position in meters within [0, PLATE_LENGTH_M] */
  xM: number;
  /** Vertical position in meters within [-d/2, +d/2] */
  yM: number;
}

export interface WorkIntegralResult {
  /** Discrete line integral sum q * E · dr in microjoules (uJ) */
  workPathMicroJ: number;
  /** Exact potential difference work q * E_y * (y_end - y_start) in uJ */
  workAnalyticalMicroJ: number;
  /** Signed projection along electric field direction d_E in cm */
  dAlongFieldCm: number;
  /** Total geometric arc length traveled in cm */
  pathLengthCm: number;
}

/** Coulomb constant k_e = 1 / (4 pi eps0) in N*m^2/C^2 */
export const K_COULOMB = 8.9875517923e9;
export const ELEMENTARY_CHARGE_C = 1.602176634e-19;
export const ELECTRON_MASS_KG = 9.1093837015e-31;
export const PROTON_MASS_KG = 1.67262192369e-27;
export const GRAVITY_MS2 = 9.81;

/** World bounds for Mode 1 (meters, +y upward) */
export const FIELD_WORLD_BOUNDS: FieldBounds = {
  minX: -0.8,
  maxX: 0.8,
  minY: -0.5,
  maxY: 0.5,
};

/** Parallel plate physical length in meters (30 cm) */
export const PLATE_LENGTH_M = 0.30;

/** Softening length for electric field evaluation (prevents 1/r^2 divergence) */
const FIELD_SOFTENING_M = 0.018;
const FIELD_SOFTENING_SQ = FIELD_SOFTENING_M * FIELD_SOFTENING_M;

/** Minimum center-to-center distance for pairwise Coulomb force clamping */
const MIN_COULOMB_DIST_M = 0.045;

export function createChargePreset(preset: ChargePresetId): PointCharge[] {
  switch (preset) {
    case 'single':
      return [{ id: 1, xM: 0, yM: 0, qMicroC: 3 }];
    case 'same-sign':
      return [
        { id: 1, xM: -0.26, yM: 0, qMicroC: 3 },
        { id: 2, xM: 0.26, yM: 0, qMicroC: 3 },
      ];
    case 'dipole':
      return [
        { id: 1, xM: -0.26, yM: 0, qMicroC: 3 },
        { id: 2, xM: 0.26, yM: 0, qMicroC: -3 },
      ];
    case 'three':
      return [
        { id: 1, xM: -0.28, yM: 0.14, qMicroC: 3 },
        { id: 2, xM: 0.28, yM: 0.14, qMicroC: -3 },
        { id: 3, xM: 0, yM: -0.2, qMicroC: 2 },
      ];
  }
}

/**
 * Evaluate exact softened electric field E(x, y) in V/m (or N/C) and per-charge components.
 */
export function computeElectricFieldAt(
  xM: number,
  yM: number,
  charges: readonly PointCharge[]
): ElectricFieldSample {
  let ex = 0;
  let ey = 0;
  const components: ElectricFieldComponent[] = [];

  for (const c of charges) {
    const qC = c.qMicroC * 1e-6;
    const dx = xM - c.xM;
    const dy = yM - c.yM;
    const r2 = dx * dx + dy * dy + FIELD_SOFTENING_SQ;
    const r = Math.sqrt(r2);
    const factor = (K_COULOMB * qC) / (r2 * r);
    const cex = factor * dx;
    const cey = factor * dy;
    ex += cex;
    ey += cey;
    components.push({
      chargeId: c.id,
      qMicroC: c.qMicroC,
      ex: cex,
      ey: cey,
      mag: Math.hypot(cex, cey),
    });
  }

  return {
    ex,
    ey,
    mag: Math.hypot(ex, ey),
    components,
  };
}

/**
 * Compute exact pairwise Coulomb force vectors F_on_from and net force on each charge in Newtons.
 */
export function computeCoulombForces(charges: readonly PointCharge[]): {
  pairs: PairwiseCoulombForce[];
  nets: NetCoulombForce[];
} {
  const pairs: PairwiseCoulombForce[] = [];
  const netMap = new Map<number, { fx: number; fy: number }>();
  for (const c of charges) {
    netMap.set(c.id, { fx: 0, fy: 0 });
  }

  for (let i = 0; i < charges.length; i++) {
    for (let j = i + 1; j < charges.length; j++) {
      const ci = charges[i];
      const cj = charges[j];
      const dx = ci.xM - cj.xM;
      const dy = ci.yM - cj.yM;
      const rawDist = Math.hypot(dx, dy);
      const dist = Math.max(MIN_COULOMB_DIST_M, rawDist);
      const ux = rawDist > 1e-9 ? dx / rawDist : 1;
      const uy = rawDist > 1e-9 ? dy / rawDist : 0;

      const qiC = ci.qMicroC * 1e-6;
      const qjC = cj.qMicroC * 1e-6;
      // Positive product -> repulsive (along u from j to i); negative -> attractive
      const signedMag = (K_COULOMB * qiC * qjC) / (dist * dist);
      const fxOnI = signedMag * ux;
      const fyOnI = signedMag * uy;
      const mag = Math.abs(signedMag);

      pairs.push({
        onChargeId: ci.id,
        fromChargeId: cj.id,
        fx: fxOnI,
        fy: fyOnI,
        mag,
      });
      pairs.push({
        onChargeId: cj.id,
        fromChargeId: ci.id,
        fx: -fxOnI,
        fy: -fyOnI,
        mag,
      });

      const ni = netMap.get(ci.id)!;
      ni.fx += fxOnI;
      ni.fy += fyOnI;
      const nj = netMap.get(cj.id)!;
      nj.fx -= fxOnI;
      nj.fy -= fyOnI;
    }
  }

  const nets: NetCoulombForce[] = charges.map((c) => {
    const n = netMap.get(c.id)!;
    return {
      chargeId: c.id,
      fx: n.fx,
      fy: n.fy,
      mag: Math.hypot(n.fx, n.fy),
    };
  });

  return { pairs, nets };
}

function unitFieldAt(
  xM: number,
  yM: number,
  charges: readonly PointCharge[],
  sign: 1 | -1
): { ux: number; uy: number; mag: number } {
  let ex = 0;
  let ey = 0;
  for (let i = 0; i < charges.length; i++) {
    const c = charges[i];
    if (Math.abs(c.qMicroC) < 1e-6) continue;
    const dx = xM - c.xM;
    const dy = yM - c.yM;
    const r2 = dx * dx + dy * dy + FIELD_SOFTENING_SQ;
    const invR3 = 1 / (r2 * Math.sqrt(r2));
    // K_COULOMB * 1e-6 cancels out in unit vector
    const w = c.qMicroC * invR3;
    ex += w * dx;
    ey += w * dy;
  }
  const mag = Math.hypot(ex, ey);
  if (mag < 1e-7) return { ux: 0, uy: 0, mag: 0 };
  return {
    ux: (sign * ex) / mag,
    uy: (sign * ey) / mag,
    mag,
  };
}

/**
 * Trace electric field lines via fixed-step RK4 along the normalized unit field ê(r) = E(r)/|E(r)|.
 * Lines are seeded proportionally to |q| and terminated cleanly at capture radius or world bounds.
 */
export function traceElectricFieldLines(
  charges: readonly PointCharge[],
  bounds: FieldBounds = FIELD_WORLD_BOUNDS
): FieldLine[] {
  const activeCharges = charges.filter((c) => Math.abs(c.qMicroC) >= 0.05);
  if (activeCharges.length === 0) return [];

  const lines: FieldLine[] = [];
  const seedRadius = 0.038;
  const captureRadiusSq = 0.032 * 0.032;
  const stepSize = 0.014;
  const maxSteps = 280;
  const pad = 0.08;

  const isOutOfBounds = (x: number, y: number) =>
    x < bounds.minX - pad ||
    x > bounds.maxX + pad ||
    y < bounds.minY - pad ||
    y > bounds.maxY + pad;

  const traceOne = (
    startX: number,
    startY: number,
    sourceId: number,
    sign: 1 | -1
  ): { points: FieldLinePoint[]; hitChargeId: number | null } => {
    const pts: FieldLinePoint[] = [{ xM: startX, yM: startY }];
    let x = startX;
    let y = startY;
    let hitChargeId: number | null = null;

    for (let step = 0; step < maxSteps; step++) {
      const k1 = unitFieldAt(x, y, activeCharges, sign);
      if (k1.mag < 1e-7) break;

      const k2 = unitFieldAt(
        x + 0.5 * stepSize * k1.ux,
        y + 0.5 * stepSize * k1.uy,
        activeCharges,
        sign
      );
      const k3 = unitFieldAt(
        x + 0.5 * stepSize * k2.ux,
        y + 0.5 * stepSize * k2.uy,
        activeCharges,
        sign
      );
      const k4 = unitFieldAt(
        x + stepSize * k3.ux,
        y + stepSize * k3.uy,
        activeCharges,
        sign
      );

      const nx = x + (stepSize / 6) * (k1.ux + 2 * k2.ux + 2 * k3.ux + k4.ux);
      const ny = y + (stepSize / 6) * (k1.uy + 2 * k2.uy + 2 * k3.uy + k4.uy);

      // Check capture by any charge (except origin charge on first steps)
      let captured = false;
      for (let i = 0; i < activeCharges.length; i++) {
        const c = activeCharges[i];
        if (c.id === sourceId && step < 4) continue;
        const dx = nx - c.xM;
        const dy = ny - c.yM;
        if (dx * dx + dy * dy <= captureRadiusSq) {
          pts.push({ xM: c.xM, yM: c.yM });
          hitChargeId = c.id;
          captured = true;
          break;
        }
      }
      if (captured) break;

      pts.push({ xM: nx, yM: ny });
      x = nx;
      y = ny;

      if (isOutOfBounds(x, y)) break;
    }

    return { points: pts, hitChargeId };
  };

  // 1. Seed forward (+E) from every positive charge proportionally to |q|
  for (const c of activeCharges) {
    if (c.qMicroC <= 0) continue;
    const count = Math.max(6, Math.min(20, Math.round(Math.abs(c.qMicroC) * 4)));
    const angleOffset = Math.PI / count;
    for (let i = 0; i < count; i++) {
      const theta = angleOffset + (i / count) * Math.PI * 2;
      const sx = c.xM + seedRadius * Math.cos(theta);
      const sy = c.yM + seedRadius * Math.sin(theta);
      const res = traceOne(sx, sy, c.id, 1);
      if (res.points.length >= 2) {
        lines.push({ points: [{ xM: c.xM, yM: c.yM }, ...res.points] });
      }
    }
  }

  // 2. Seed backward (-E) from negative charges; keep lines that come from infinity
  //    (so lines connecting + to - are never duplicated, while excess negative flux lines appear!)
  for (const c of activeCharges) {
    if (c.qMicroC >= 0) continue;
    const count = Math.max(6, Math.min(20, Math.round(Math.abs(c.qMicroC) * 4)));
    const angleOffset = Math.PI / count;
    for (let i = 0; i < count; i++) {
      const theta = angleOffset + (i / count) * Math.PI * 2;
      const sx = c.xM + seedRadius * Math.cos(theta);
      const sy = c.yM + seedRadius * Math.sin(theta);
      const res = traceOne(sx, sy, c.id, -1);
      if (res.hitChargeId !== null) continue; // already traced forward from a positive charge
      if (res.points.length >= 2) {
        // Reverse so points always flow in +E direction (toward negative charge)
        const reversed = [{ xM: c.xM, yM: c.yM }, ...res.points].reverse();
        lines.push({ points: reversed });
      }
    }
  }

  return lines;
}

/**
 * Calibrated v0 slider ranges per particle kind so both electrons and protons show clear trajectories.
 */
export function getParticleSpeedConfig(kind: ParticleKind): {
  min: number;
  max: number;
  step: number;
  defaultVal: number;
  scale: number;
  unitLabel: string;
} {
  if (kind === 'electron') {
    return {
      min: 1.5,
      max: 8.0,
      step: 0.1,
      defaultVal: 4.0,
      scale: 1e6,
      unitLabel: '×10⁶ m/s',
    };
  }
  return {
    min: 0.4,
    max: 2.0,
    step: 0.05,
    defaultVal: 0.95,
    scale: 1e5,
    unitLabel: '×10⁵ m/s',
  };
}

/**
 * Exact analytical uniform-field parabolic trajectory with exact quadratic root-finding for plate collision.
 * Top plate is at y = +d/2, bottom plate is at y = -d/2. U = V_top - V_bottom, so Ey = -U / d.
 */
export function computeBeamTrajectory(params: BeamParams): BeamTrajectoryInfo {
  const dM = params.spacingCm / 100;
  const halfD = dM * 0.5;
  const eyVm = -params.voltageV / dM;
  const qC =
    params.particle === 'electron' ? -ELEMENTARY_CHARGE_C : ELEMENTARY_CHARGE_C;
  const mKg =
    params.particle === 'electron' ? ELECTRON_MASS_KG : PROTON_MASS_KG;
  const ayMs2 = (qC * eyVm) / mKg;

  const v0 = Math.max(1, params.v0Ms);
  const tExit = PLATE_LENGTH_M / v0;

  let hitPlate: 'top' | 'bottom' | null = null;
  let tEnd = tExit;

  // Solve y0 + 0.5 * ay * t^2 = +/- halfD (with y0 = 0)
  if (Math.abs(ayMs2) > 1e-6) {
    const tHit = Math.sqrt((2 * halfD) / Math.abs(ayMs2));
    if (tHit < tExit) {
      tEnd = tHit;
      hitPlate = ayMs2 > 0 ? 'top' : 'bottom';
    }
  }

  const xEndM = v0 * tEnd;
  const yEndM =
    hitPlate === 'top'
      ? halfD
      : hitPlate === 'bottom'
        ? -halfD
        : 0.5 * ayMs2 * tEnd * tEnd;

  return {
    eyVm,
    ayMs2,
    tEnd,
    hitPlate,
    xEndM,
    yEndM,
    vxEndMs: v0,
    vyEndMs: ayMs2 * tEnd,
  };
}

/**
 * Evaluate exact analytical position & velocity at time t in [0, tEnd].
 */
export function sampleBeamAtTime(
  params: BeamParams,
  info: BeamTrajectoryInfo,
  t: number
): BeamSample {
  const clampedT = Math.max(0, Math.min(info.tEnd, t));
  const halfD = (params.spacingCm / 100) * 0.5;
  const rawY = 0.5 * info.ayMs2 * clampedT * clampedT;
  const yM = Math.max(-halfD, Math.min(halfD, rawY));
  return {
    xM: params.v0Ms * clampedT,
    yM,
    vxMs: params.v0Ms,
    vyMs: info.ayMs2 * clampedT,
    ended: t >= info.tEnd - 1e-15,
  };
}

/**
 * Compute a gravity-only horizontal projectile reference (ném ngang) scaled to the same chamber dimensions
 * so students can directly compare the uniform gravitational field parabola with the uniform electric field parabola.
 */
export function computeGravityComparisonTrajectory(spacingCm: number): {
  tEnd: number;
  v0Ms: number;
  hitFloor: boolean;
  xEndM: number;
  yEndM: number;
} {
  const dM = spacingCm / 100;
  const halfD = dM * 0.5;
  // Choose a crisp classroom horizontal launch speed v0 = 2.4 m/s across 30 cm chamber
  const v0Ms = 2.4;
  const tExit = PLATE_LENGTH_M / v0Ms;
  const tHit = Math.sqrt((2 * halfD) / GRAVITY_MS2);
  const hitFloor = tHit < tExit;
  const tEnd = hitFloor ? tHit : tExit;
  return {
    tEnd,
    v0Ms,
    hitFloor,
    xEndM: v0Ms * tEnd,
    yEndM: hitFloor ? -halfD : -0.5 * GRAVITY_MS2 * tEnd * tEnd,
  };
}

/**
 * Compute discrete line integral W_path = sum(q * E · dr) along an arbitrary user-drawn polyline path.
 * In a uniform vertical electric field E = (0, Ey) with Ey = -U / d:
 *   q (uC) * Ey (V/m) * dy (m) = W (uJ)
 * This proves numerically and visually that W_path depends ONLY on start/end vertical projection d_MN.
 */
export function computeDiscreteWorkIntegral(
  path: readonly PathPoint[],
  qMicroC: number,
  voltageV: number,
  spacingCm: number
): WorkIntegralResult {
  const dM = spacingCm / 100;
  const eyVm = -voltageV / dM;

  if (path.length < 2) {
    return {
      workPathMicroJ: 0,
      workAnalyticalMicroJ: 0,
      dAlongFieldCm: 0,
      pathLengthCm: 0,
    };
  }

  let workPathMicroJ = 0;
  let pathLengthM = 0;

  for (let i = 1; i < path.length; i++) {
    const dx = path[i].xM - path[i - 1].xM;
    const dy = path[i].yM - path[i - 1].yM;
    // E = (0, eyVm)
    workPathMicroJ += qMicroC * (0 * dx + eyVm * dy);
    pathLengthM += Math.hypot(dx, dy);
  }

  const start = path[0];
  const end = path[path.length - 1];
  const deltaY = end.yM - start.yM;
  const workAnalyticalMicroJ = qMicroC * eyVm * deltaY;

  // Signed projection along E direction: if Ey < 0 (E points down), downward displacement gives d > 0
  const fieldDirSign = eyVm === 0 ? -1 : Math.sign(eyVm);
  const dAlongFieldCm = deltaY * fieldDirSign * 100;

  return {
    workPathMicroJ,
    workAnalyticalMicroJ,
    dAlongFieldCm,
    pathLengthCm: pathLengthM * 100,
  };
}

// ============================================================================
// Parallel-Plate Capacitor (Grade 11 KNTT Lesson 21)
// ============================================================================

/** Vacuum permittivity eps0 in F/m */
export const EPSILON_0 = 8.854187817e-12;

export type CapacitorSwitchMode = 'charge' | 'isolated' | 'discharge';
export type DielectricMaterialId = 'air' | 'paper' | 'glass' | 'ceramic';

export interface DielectricMaterialSpec {
  id: DielectricMaterialId;
  label: string;
  shortLabel: string;
  epsilon: number;
  fillRgba: string;
  strokeHex: string;
  accentHex: string;
}

export const DIELECTRIC_MATERIALS: readonly DielectricMaterialSpec[] = [
  {
    id: 'air',
    label: 'Không khí (1)',
    shortLabel: 'Không khí',
    epsilon: 1.0,
    fillRgba: 'rgba(226, 232, 240, 0.28)',
    strokeHex: '#94a3b8',
    accentHex: '#64748b',
  },
  {
    id: 'paper',
    label: 'Giấy (3.7)',
    shortLabel: 'Giấy',
    epsilon: 3.7,
    fillRgba: 'rgba(254, 243, 199, 0.72)',
    strokeHex: '#d97706',
    accentHex: '#b45309',
  },
  {
    id: 'glass',
    label: 'Thủy tinh (5)',
    shortLabel: 'Thủy tinh',
    epsilon: 5.0,
    fillRgba: 'rgba(186, 230, 253, 0.64)',
    strokeHex: '#0284c7',
    accentHex: '#0369a1',
  },
  {
    id: 'ceramic',
    label: 'Gốm (12)',
    shortLabel: 'Gốm',
    epsilon: 12.0,
    fillRgba: 'rgba(253, 186, 116, 0.68)',
    strokeHex: '#c2410c',
    accentHex: '#9a3412',
  },
] as const;

export function getDielectricMaterial(
  id: DielectricMaterialId
): DielectricMaterialSpec {
  return (
    DIELECTRIC_MATERIALS.find((m) => m.id === id) ?? DIELECTRIC_MATERIALS[0]
  );
}

export interface CapacitorParams {
  /** DC source voltage U0 in Volts (1 - 12 V) */
  sourceVoltageV: number;
  /** Plate spacing d in millimeters (2.0 - 10.0 mm) */
  spacingMm: number;
  /** Overlapping plate area S in cm^2 (100 - 400 cm^2) */
  areaCm2: number;
  /** Selected dielectric slab material */
  materialId: DielectricMaterialId;
  /** Fraction of dielectric slab inserted between plates in [0, 1] */
  insertionFrac: number;
  /** 3-position switch K state */
  switchMode: CapacitorSwitchMode;
}

export interface CapacitorState {
  t: number;
  /** Instantaneous stored charge Q in Coulombs */
  chargeC: number;
  /** Instantaneous circuit current I in simulated Amperes (+ charging, - discharging) */
  currentSimA: number;
  /** Normalized current flow rate in [-1, 1] for wire charge visualization */
  flowRateNorm: number;
  /** Visual phase offset for drifting wire charge particles */
  wirePhase: number;
  /** Smooth bulb glow intensity in [0, 1] proportional to discharge power */
  bulbGlow: number;
}

export interface CapacitorSample {
  t: number;
  /** Effective dielectric constant eps_eff = 1 + (eps_slab - 1) * f_insert */
  epsEff: number;
  /** Capacitance C in Farads */
  capacitanceF: number;
  /** Stored charge Q in Coulombs */
  chargeC: number;
  /** Capacitor voltage U_C = Q / C in Volts */
  voltageV: number;
  /** Electric field inside gap E = U_C / d in V/m */
  fieldVm: number;
  /** Stored electrostatic energy W = 0.5 * C * U_C^2 in Joules */
  energyJ: number;
  /** Simulated RC time constant tau_sim in seconds */
  tauSimS: number;
  /** Instantaneous simulated current in A (+ into top plate, - out through bulb) */
  currentSimA: number;
  /** Normalized visual bulb glow [0, 1] */
  bulbGlow: number;
}

/** Reference capacitance at S = 200 cm^2, d = 4.0 mm, air (eps = 1): ~44.27 pF */
const CAPACITOR_REF_F = EPSILON_0 * ((200 * 1e-4) / (4.0 * 1e-3));
const CAPACITOR_BASE_TAU_S = 0.8;

/**
 * Exact parallel-plate capacitance with partial dielectric insertion:
 * eps_eff = 1 + (eps_slab - 1) * f_insert
 * C = eps_eff * eps0 * S / d
 */
export function computeCapacitorCapacitance(params: {
  areaCm2: number;
  spacingMm: number;
  materialId: DielectricMaterialId;
  insertionFrac: number;
}): { epsEff: number; capacitanceF: number; tauSimS: number } {
  const mat = getDielectricMaterial(params.materialId);
  const fInsert = Math.max(0, Math.min(1, params.insertionFrac));
  const epsEff = 1 + (mat.epsilon - 1) * fInsert;
  const areaM2 = Math.max(1e-4, params.areaCm2 * 1e-4);
  const dM = Math.max(1e-4, params.spacingMm * 1e-3);
  const capacitanceF = epsEff * EPSILON_0 * (areaM2 / dM);

  // Visual RC time constant scales monotonically with C (~0.8 s at default air capacitor)
  const ratio = Math.max(0.1, capacitanceF / CAPACITOR_REF_F);
  const tauSimS = Math.max(
    0.35,
    Math.min(3.6, CAPACITOR_BASE_TAU_S * Math.pow(ratio, 0.45))
  );
  return { epsEff, capacitanceF, tauSimS };
}

export function createInitialCapacitorState(
  initialChargeC = 0
): CapacitorState {
  return {
    t: 0,
    chargeC: initialChargeC,
    currentSimA: 0,
    flowRateNorm: 0,
    wirePhase: 0,
    bulbGlow: 0,
  };
}

/**
 * Exact exponential sub-step for the 3 switch states of the RC capacitor circuit:
 * - 'charge': dQ/dt = (C*U0 - Q) / tau_sim
 * - 'isolated': Q = const (exact charge conservation)
 * - 'discharge': dQ/dt = -Q / tau_sim (powers incandescent bulb with P ~ I^2)
 */
export function stepCapacitor(
  state: CapacitorState,
  params: CapacitorParams,
  dt: number
): CapacitorState {
  const { capacitanceF, tauSimS } = computeCapacitorCapacitance(params);
  let nextQ = state.chargeC;
  let currentSimA = 0;
  let flowRateNorm = 0;
  let targetGlow = 0;

  if (params.switchMode === 'charge') {
    const qTarget = capacitanceF * params.sourceVoltageV;
    const decay = Math.exp(-dt / tauSimS);
    nextQ = qTarget + (state.chargeC - qTarget) * decay;
    const deltaV = params.sourceVoltageV - nextQ / capacitanceF;
    currentSimA = (qTarget - nextQ) / tauSimS;
    flowRateNorm = Math.max(-1, Math.min(1, deltaV / 9.0));
    targetGlow = 0;
  } else if (params.switchMode === 'isolated') {
    // Strictly conserve charge Q when isolated
    nextQ = state.chargeC;
    currentSimA = 0;
    flowRateNorm = 0;
    targetGlow = 0;
  } else {
    // Discharge exponentially through the incandescent bulb
    const decay = Math.exp(-dt / tauSimS);
    nextQ = state.chargeC * decay;
    if (Math.abs(nextQ) < 1e-16) nextQ = 0;
    const uC = nextQ / capacitanceF;
    currentSimA = -nextQ / tauSimS;
    flowRateNorm = Math.max(-1, Math.min(1, -uC / 9.0));
    // Filament glow responds to instantaneous discharge power P ~ U_C^2 / R
    const powerNorm = (uC * uC) / (8.5 * 8.5);
    targetGlow = Math.min(1, Math.pow(Math.max(0, powerNorm), 0.55));
  }

  // Smooth thermal inertia for incandescent filament glow (fast warm-up, smooth fade)
  const glowTau = targetGlow > state.bulbGlow ? 0.045 : 0.14;
  const bulbGlow =
    targetGlow + (state.bulbGlow - targetGlow) * Math.exp(-dt / glowTau);

  const wirePhase = state.wirePhase + flowRateNorm * dt * 2.4;

  return {
    t: state.t + dt,
    chargeC: nextQ,
    currentSimA,
    flowRateNorm,
    wirePhase,
    bulbGlow: bulbGlow < 0.004 ? 0 : bulbGlow,
  };
}

export function evaluateCapacitor(
  state: CapacitorState,
  params: CapacitorParams
): CapacitorSample {
  const { epsEff, capacitanceF, tauSimS } = computeCapacitorCapacitance(params);
  const voltageV = state.chargeC / capacitanceF;
  const dM = Math.max(1e-4, params.spacingMm * 1e-3);
  const fieldVm = voltageV / dM;
  const energyJ = 0.5 * capacitanceF * voltageV * voltageV;

  return {
    t: state.t,
    epsEff,
    capacitanceF,
    chargeC: state.chargeC,
    voltageV,
    fieldVm,
    energyJ,
    tauSimS,
    currentSimA: state.currentSimA,
    bulbGlow: state.bulbGlow,
  };
}

export function formatCapacitance(cF: number): string {
  const abs = Math.abs(cF);
  if (abs >= 1e-9) return `${(cF * 1e9).toFixed(2)} nF`;
  return `${(cF * 1e12).toFixed(1)} pF`;
}

export function formatChargeNanoC(qC: number): string {
  const nC = qC * 1e9;
  if (Math.abs(nC) >= 10) return `${nC.toFixed(1)} nC`;
  if (Math.abs(nC) >= 1) return `${nC.toFixed(2)} nC`;
  return `${nC.toFixed(3)} nC`;
}

export function formatEnergyCap(eJ: number): string {
  const nJ = eJ * 1e9;
  if (nJ >= 100) return `${nJ.toFixed(0)} nJ`;
  if (nJ >= 10) return `${nJ.toFixed(1)} nJ`;
  if (nJ >= 0.1) return `${nJ.toFixed(2)} nJ`;
  return `${(eJ * 1e12).toFixed(1)} pJ`;
}

// ============================================================================
// Capacitor Combinations: Series & Parallel (Grade 11 KNTT Lesson 21)
// ============================================================================

export type CapacitorComboTopology = 'series' | 'parallel';

export interface CapacitorComboParams {
  topology: CapacitorComboTopology;
  /** Source DC voltage U in Volts (2 - 24 V) */
  voltageV: number;
  /** Capacitance C1 in microfarads (10 - 100 uF) */
  c1MicroF: number;
  /** Capacitance C2 in microfarads (10 - 100 uF) */
  c2MicroF: number;
}

export interface CapacitorComboResult {
  cEqMicroF: number;
  qEqMicroC: number;
  u1V: number;
  u2V: number;
  q1MicroC: number;
  q2MicroC: number;
  /** Stored electrostatic energy on C1 in millijoules (mJ) */
  w1MilliJ: number;
  /** Stored electrostatic energy on C2 in millijoules (mJ) */
  w2MilliJ: number;
  /** Total stored electrostatic energy W_eq = 0.5 * C_eq * U^2 in millijoules (mJ) */
  wEqMilliJ: number;
}

/**
 * Exact steady-state solution for two capacitors in series or parallel connected to a DC source U.
 */
export function evaluateCapacitorCombo(
  params: CapacitorComboParams
): CapacitorComboResult {
  const U = Math.max(0, params.voltageV);
  const c1 = Math.max(1e-6, params.c1MicroF);
  const c2 = Math.max(1e-6, params.c2MicroF);

  let cEqMicroF: number;
  let u1V: number;
  let u2V: number;
  let q1MicroC: number;
  let q2MicroC: number;
  let qEqMicroC: number;

  if (params.topology === 'series') {
    cEqMicroF = (c1 * c2) / (c1 + c2);
    qEqMicroC = cEqMicroF * U;
    q1MicroC = qEqMicroC;
    q2MicroC = qEqMicroC;
    u1V = q1MicroC / c1;
    u2V = q2MicroC / c2;
  } else {
    cEqMicroF = c1 + c2;
    u1V = U;
    u2V = U;
    q1MicroC = c1 * U;
    q2MicroC = c2 * U;
    qEqMicroC = q1MicroC + q2MicroC;
  }

  // W (mJ) = 0.5 * C (uF) * U^2 (V^2) * 1e-3
  const w1MilliJ = 0.5 * c1 * u1V * u1V * 1e-3;
  const w2MilliJ = 0.5 * c2 * u2V * u2V * 1e-3;
  const wEqMilliJ = 0.5 * cEqMicroF * U * U * 1e-3;

  return {
    cEqMicroF,
    qEqMicroC,
    u1V,
    u2V,
    q1MicroC,
    q2MicroC,
    w1MilliJ,
    w2MilliJ,
    wEqMilliJ,
  };
}

export function formatMicroF(cMicroF: number): string {
  return cMicroF >= 100 ? `${cMicroF.toFixed(0)} μF` : `${cMicroF.toFixed(1)} μF`;
}

export function formatMicroC(qMicroC: number): string {
  return Math.abs(qMicroC) >= 100
    ? `${qMicroC.toFixed(0)} μC`
    : `${qMicroC.toFixed(1)} μC`;
}

export function formatMilliJ(wMilliJ: number): string {
  if (wMilliJ >= 10) return `${wMilliJ.toFixed(1)} mJ`;
  return `${wMilliJ.toFixed(2)} mJ`;
}


