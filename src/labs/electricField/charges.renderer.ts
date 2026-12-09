import type { CanvasSize } from '../../types/lab.types';
import {
  computeCoulombForces,
  computeElectricFieldAt,
  FIELD_WORLD_BOUNDS,
  traceElectricFieldLines,
  type FieldLine,
  type PointCharge,
} from '../../physics/electricField.physics';
import {
  clearCleanStage,
  drawGrabAffordance,
  drawHaloLabel,
  drawSphere,
  getCanvasTheme,
  isCanvasDarkMode,
  PALETTE,
  type CanvasTheme,
} from '../../render/materials';

export type FieldVizMode = 'lines' | 'vectors' | 'needles';

export interface ChargesRenderState {
  charges: PointCharge[];
  selectedChargeId: number | null;
  draggingChargeId: number | null;
  hoveringChargeId: number | null;
  showChargeHint: boolean;
  showCoulombForce: boolean;
  fieldVizMode: FieldVizMode;
  showSensor: boolean;
  sensorPos: { xM: number; yM: number };
  isDraggingSensor: boolean;
  isHoveringSensor: boolean;
  isDark?: boolean;
}

export interface ChargeFieldGeometry {
  originX: number;
  originY: number;
  scalePxPerM: number;
  frameX: number;
  frameY: number;
  frameW: number;
  frameH: number;
  worldToPx: (xM: number, yM: number) => { x: number; y: number };
  pxToWorld: (px: number, py: number) => { xM: number; yM: number };
}

const SUBSCRIPTS = ['₁', '₂', '₃', '₄'];

// Cached RK4 field lines (recomputed only when charges move or change magnitude)
let cachedFieldLinesKey = '';
let cachedFieldLines: FieldLine[] = [];

// Preallocated dielectric oil-bath needles ("Điện phổ / Mạt cưa", textbook Fig. 17.6)
const NEEDLE_COLS = 52;
const NEEDLE_ROWS = 32;
const NEEDLE_COUNT = NEEDLE_COLS * NEEDLE_ROWS;
const needleX = new Float32Array(NEEDLE_COUNT);
const needleY = new Float32Array(NEEDLE_COUNT);
const needleAngle = new Float32Array(NEEDLE_COUNT);
const needleRestAngle = new Float32Array(NEEDLE_COUNT);
const needleLen = new Float32Array(NEEDLE_COUNT);
const needleStrength = new Float32Array(NEEDLE_COUNT);
let needlesInitialized = false;

function initNeedles(): void {
  if (needlesInitialized) return;
  needlesInitialized = true;

  // Deterministic LCG PRNG for organic scattered semolina/sawdust distribution
  let seed = 1762025;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  const wSpan = FIELD_WORLD_BOUNDS.maxX - FIELD_WORLD_BOUNDS.minX;
  const hSpan = FIELD_WORLD_BOUNDS.maxY - FIELD_WORLD_BOUNDS.minY;
  const cellW = wSpan / NEEDLE_COLS;
  const cellH = hSpan / NEEDLE_ROWS;

  let idx = 0;
  for (let r = 0; r < NEEDLE_ROWS; r++) {
    for (let c = 0; c < NEEDLE_COLS; c++) {
      const jx = (rand() - 0.5) * 0.82;
      const jy = (rand() - 0.5) * 0.82;
      needleX[idx] = FIELD_WORLD_BOUNDS.minX + (c + 0.5 + jx) * cellW;
      needleY[idx] = FIELD_WORLD_BOUNDS.minY + (r + 0.5 + jy) * cellH;
      const rest = (rand() - 0.5) * Math.PI;
      needleRestAngle[idx] = rest;
      needleAngle[idx] = rest;
      needleLen[idx] = 4.6 + rand() * 2.8;
      needleStrength[idx] = 0;
      idx++;
    }
  }
}

/**
 * Smoothly align dielectric needles tangentially along E(x, y) in the oil bath.
 * Returns true if any needle is still noticeably rotating (used to avoid idle CPU spin).
 */
export function stepDielectricNeedles(
  charges: readonly PointCharge[],
  dt: number,
  snapImmediate = false
): boolean {
  initNeedles();
  const activeCharges = charges.filter((c) => Math.abs(c.qMicroC) >= 0.05);
  const lerpAlpha = snapImmediate ? 1 : Math.min(1, dt * 11);
  let maxDelta = 0;

  for (let i = 0; i < NEEDLE_COUNT; i++) {
    const xM = needleX[i];
    const yM = needleY[i];
    let ex = 0;
    let ey = 0;

    for (let j = 0; j < activeCharges.length; j++) {
      const c = activeCharges[j];
      const dx = xM - c.xM;
      const dy = yM - c.yM;
      const r2 = dx * dx + dy * dy + 0.00045;
      const invR3 = 1 / (r2 * Math.sqrt(r2));
      const w = c.qMicroC * invR3;
      ex += w * dx;
      ey += w * dy;
    }

    const rawMag = Math.hypot(ex, ey);
    // Align sharply in moderate/strong fields; keep subtle organic scatter in near-zero null zones
    const alignNorm = Math.min(1, Math.max(0, (Math.log10(rawMag + 1) - 0.45) / 2.2));
    needleStrength[i] = alignNorm;

    const fieldAngle = rawMag > 1e-4 ? Math.atan2(-ey, ex) : needleRestAngle[i];
    // Blend slightly with rest angle only in very weak null points
    let diffRest = needleRestAngle[i] - fieldAngle;
    while (diffRest > Math.PI * 0.5) diffRest -= Math.PI;
    while (diffRest < -Math.PI * 0.5) diffRest += Math.PI;
    const target = fieldAngle + diffRest * Math.pow(1 - alignNorm, 3) * 0.45;

    // Headless dipole needle: wrap angular difference into [-pi/2, +pi/2]
    let diff = target - needleAngle[i];
    while (diff > Math.PI * 0.5) diff -= Math.PI;
    while (diff < -Math.PI * 0.5) diff += Math.PI;

    const stepAng = diff * lerpAlpha;
    needleAngle[i] += stepAng;
    const absD = Math.abs(diff);
    if (absD > maxDelta) maxDelta = absD;
  }

  return maxDelta > 0.012;
}

export function drawElectricGrid(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  isDark: boolean = isCanvasDarkMode()
): void {
  clearCleanStage(ctx, width, height, isDark);
}

export function drawArrow(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  lineWidth = 2,
  headLen = 9,
  dashed = false
): void {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 3) return;

  const angle = Math.atan2(dy, dx);
  const actualHead = Math.min(headLen, len * 0.45);
  const shaftEndX = x2 - Math.cos(angle) * (actualHead * 0.72);
  const shaftEndY = y2 - Math.sin(angle) * (actualHead * 0.72);

  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = 'round';
  if (dashed) ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(shaftEndX, shaftEndY);
  ctx.stroke();

  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(
    x2 - actualHead * Math.cos(angle - Math.PI / 6.5),
    y2 - actualHead * Math.sin(angle - Math.PI / 6.5)
  );
  ctx.lineTo(
    x2 - actualHead * Math.cos(angle + Math.PI / 6.5),
    y2 - actualHead * Math.sin(angle + Math.PI / 6.5)
  );
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function getChargeFieldGeometry(size: CanvasSize): ChargeFieldGeometry {
  const { width, height } = size;
  const padTop = 54;
  const padBottom = 26;
  const padX = 24;
  const availW = Math.max(260, width - padX * 2);
  const availH = Math.max(220, height - padTop - padBottom);

  const worldW = FIELD_WORLD_BOUNDS.maxX - FIELD_WORLD_BOUNDS.minX;
  const worldH = FIELD_WORLD_BOUNDS.maxY - FIELD_WORLD_BOUNDS.minY;
  const scalePxPerM = Math.min(availW / worldW, availH / worldH);

  const frameW = worldW * scalePxPerM;
  const frameH = worldH * scalePxPerM;
  const frameX = Math.floor((width - frameW) * 0.5);
  const frameY = Math.floor(padTop + (availH - frameH) * 0.5);
  const originX = frameX + frameW * 0.5;
  const originY = frameY + frameH * 0.5;

  return {
    originX,
    originY,
    scalePxPerM,
    frameX,
    frameY,
    frameW,
    frameH,
    worldToPx: (xM, yM) => ({
      x: originX + xM * scalePxPerM,
      y: originY - yM * scalePxPerM,
    }),
    pxToWorld: (px, py) => ({
      xM: Math.max(
        FIELD_WORLD_BOUNDS.minX + 0.04,
        Math.min(FIELD_WORLD_BOUNDS.maxX - 0.04, (px - originX) / scalePxPerM)
      ),
      yM: Math.max(
        FIELD_WORLD_BOUNDS.minY + 0.04,
        Math.min(FIELD_WORLD_BOUNDS.maxY - 0.04, -(py - originY) / scalePxPerM)
      ),
    }),
  };
}

function getCachedFieldLines(charges: readonly PointCharge[]): FieldLine[] {
  const key = charges
    .map((c) => `${c.id}:${c.xM.toFixed(4)},${c.yM.toFixed(4)},${c.qMicroC.toFixed(2)}`)
    .join('|');
  if (key !== cachedFieldLinesKey) {
    cachedFieldLinesKey = key;
    cachedFieldLines = traceElectricFieldLines(charges, FIELD_WORLD_BOUNDS);
  }
  return cachedFieldLines;
}

function formatFieldMag(eVm: number): string {
  if (eVm >= 1e6) return `${(eVm / 1e6).toFixed(2)} MV/m`;
  if (eVm >= 1e3) return `${(eVm / 1e3).toFixed(1)} kV/m`;
  return `${eVm.toFixed(0)} V/m`;
}

function formatForceN(fN: number): string {
  if (fN >= 10) return `${fN.toFixed(1)} N`;
  if (fN >= 0.1) return `${fN.toFixed(2)} N`;
  return `${(fN * 1e3).toFixed(1)} mN`;
}

/** Draw glossy 3D shaded sphere charge with crisp embossed + / - sign. */
function drawChargeSphere(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  qMicroC: number,
  index: number,
  isSelected: boolean,
  isHovered: boolean,
  showHint: boolean,
  haloColor: string,
  isNeedles: boolean,
  theme: CanvasTheme,
  labelAbove = false
): void {
  const isPositive = qMicroC > 0.01;
  const isNegative = qMicroC < -0.01;
  const color = isPositive ? PALETTE.red : isNegative ? PALETTE.blue : '#64748b';
  const radius = 16.5 + Math.min(3.5, Math.abs(qMicroC) * 0.55);

  ctx.save();
  // Subtle grab affordance ring on selected/hovered charge
  if (isSelected || isHovered || showHint) {
    drawGrabAffordance(ctx, x, y, radius, isHovered || isSelected);
  }

  // Glossy 3D shaded sphere (cached offscreen sprite)
  drawSphere(ctx, color, radius, x, y);

  // Crisp embossed + / − / 0 symbol with subtle engraved shadow
  const drawGlyph = (ox: number, oy: number, stroke: string, lw: number) => {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw;
    ctx.lineCap = 'round';
    ctx.beginPath();
    if (isPositive) {
      ctx.moveTo(x - 5.8 + ox, y + oy);
      ctx.lineTo(x + 5.8 + ox, y + oy);
      ctx.moveTo(x + ox, y - 5.8 + oy);
      ctx.lineTo(x + ox, y + 5.8 + oy);
    } else if (isNegative) {
      ctx.moveTo(x - 5.8 + ox, y + oy);
      ctx.lineTo(x + 5.8 + ox, y + oy);
    } else {
      ctx.arc(x + ox, y + oy, 4, 0, Math.PI * 2);
    }
    ctx.stroke();
  };

  drawGlyph(0.8, 1.0, 'rgba(15, 23, 42, 0.45)', 2.8);
  drawGlyph(0, 0, '#ffffff', 2.4);

  // Box-free halo label beneath (or above when another charge is within 65px) sphere
  const signStr = qMicroC > 0 ? '+' : '';
  const tag = `q${SUBSCRIPTS[index] ?? index + 1} = ${signStr}${qMicroC.toFixed(1)} μC`;
  const tagY = labelAbove ? y - radius - 14 : y + radius + 14;
  const needleHalo = theme.isDark
    ? 'rgba(26, 23, 18, 0.96)'
    : 'rgba(255, 251, 235, 0.98)';
  const tagHalo = isNeedles ? needleHalo : haloColor;

  if (isNeedles) {
    ctx.save();
    ctx.font = '600 11px "JetBrains Mono", ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 8.5;
    ctx.strokeStyle = needleHalo;
    ctx.strokeText(tag, x, tagY);
    ctx.restore();
  }

  drawHaloLabel(ctx, tag, x, tagY, {
    size: 11,
    color: isNeedles || isSelected ? theme.ink : theme.inkSoft,
    mono: true,
    halo: tagHalo,
  });

  if (showHint) {
    const hintY = labelAbove ? y - radius - 30 : y - radius - 16;
    if (isNeedles) {
      ctx.save();
      ctx.font = '600 11px "Be Vietnam Pro", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 8;
      ctx.strokeStyle = needleHalo;
      ctx.strokeText('Kéo điện tích', x, hintY);
      ctx.restore();
    }
    drawHaloLabel(ctx, 'Kéo điện tích', x, hintY, {
      size: 11,
      color: theme.blue,
      halo: tagHalo,
    });
  }
  ctx.restore();
}

/** Draw textbook Figure 17.6 oil-bath dielectric needles ("Điện phổ / Mạt cưa"). */
function drawOilBathNeedles(
  ctx: CanvasRenderingContext2D,
  geom: ChargeFieldGeometry,
  charges: readonly PointCharge[],
  theme: CanvasTheme
): void {
  initNeedles();
  const { frameX, frameY, frameW, frameH, worldToPx } = geom;

  // Castor-oil tray tint inside glass bezel (warm cream in Light Mode; backlit dark-amber tray in Dark Mode)
  const oilGrad = ctx.createRadialGradient(
    frameX + frameW * 0.42,
    frameY + frameH * 0.35,
    frameW * 0.05,
    frameX + frameW * 0.5,
    frameY + frameH * 0.5,
    frameW * 0.72
  );
  if (theme.isDark) {
    oilGrad.addColorStop(0, '#252119');
    oilGrad.addColorStop(0.65, '#1d1a14');
    oilGrad.addColorStop(1, '#15130f');
  } else {
    oilGrad.addColorStop(0, '#fbf8ef');
    oilGrad.addColorStop(0.65, '#f2ecdc');
    oilGrad.addColorStop(1, '#e6dec9');
  }
  ctx.fillStyle = oilGrad;
  ctx.fillRect(frameX, frameY, frameW, frameH);

  // Batch ~1,664 dielectric needles into 3 contrast buckets for <1ms 60fps performance
  const buckets = theme.isDark
    ? [
        { minS: 0, maxS: 0.35, color: 'rgba(214, 194, 156, 0.30)', lw: 1.05 },
        { minS: 0.35, maxS: 0.68, color: 'rgba(235, 215, 174, 0.62)', lw: 1.3 },
        { minS: 0.68, maxS: 1.1, color: 'rgba(252, 238, 204, 0.90)', lw: 1.55 },
      ]
    : [
        { minS: 0, maxS: 0.35, color: 'rgba(56, 48, 36, 0.32)', lw: 1.05 },
        { minS: 0.35, maxS: 0.68, color: 'rgba(38, 34, 28, 0.62)', lw: 1.3 },
        { minS: 0.68, maxS: 1.1, color: 'rgba(22, 24, 30, 0.88)', lw: 1.55 },
      ];

  ctx.lineCap = 'round';
  for (const b of buckets) {
    ctx.strokeStyle = b.color;
    ctx.lineWidth = b.lw;
    ctx.beginPath();
    for (let i = 0; i < NEEDLE_COUNT; i++) {
      const s = needleStrength[i];
      if (s < b.minS || s >= b.maxS) continue;
      const xM = needleX[i];
      const yM = needleY[i];

      // Clear small oil-meniscus halo directly under each charge electrode
      let covered = false;
      for (let j = 0; j < charges.length; j++) {
        const dx = xM - charges[j].xM;
        const dy = yM - charges[j].yM;
        if (dx * dx + dy * dy < 0.0022) {
          covered = true;
          break;
        }
      }
      if (covered) continue;

      const p = worldToPx(xM, yM);
      const half = needleLen[i] * 0.5 * (0.85 + s * 0.3);
      const ang = needleAngle[i];
      const dxPx = Math.cos(ang) * half;
      const dyPx = Math.sin(ang) * half;
      ctx.moveTo(p.x - dxPx, p.y - dyPx);
      ctx.lineTo(p.x + dxPx, p.y + dyPx);
    }
    ctx.stroke();
  }

  // Subtle top-left glass tray specular edge & inner rim
  ctx.strokeStyle = theme.isDark
    ? 'rgba(255, 244, 214, 0.14)'
    : 'rgba(255, 255, 255, 0.65)';
  ctx.lineWidth = 2;
  ctx.strokeRect(frameX + 2, frameY + 2, frameW - 4, frameH - 4);

  drawHaloLabel(ctx, 'Điện phổ (Mạt cưa)', frameX + frameW - 14, frameY + 18, {
    size: 11,
    color: theme.isDark ? '#e6d3a7' : '#5c4d35',
    align: 'right',
    halo: theme.isDark
      ? 'rgba(28, 25, 20, 0.92)'
      : 'rgba(246, 241, 228, 0.92)',
  });
}

export function renderChargesScene(
  ctx: CanvasRenderingContext2D,
  size: CanvasSize,
  state: ChargesRenderState
): void {
  const { width, height } = size;
  const isDark = state.isDark ?? isCanvasDarkMode();
  const theme = getCanvasTheme(isDark);
  drawElectricGrid(ctx, width, height, isDark);

  const geom = getChargeFieldGeometry(size);
  const { frameX, frameY, frameW, frameH, worldToPx } = geom;
  const isNeedles = state.fieldVizMode === 'needles';
  const haloColor = isNeedles
    ? isDark
      ? 'rgba(26, 23, 18, 0.94)'
      : 'rgba(246, 241, 228, 0.94)'
    : theme.halo;

  ctx.save();
  // Workspace tray clip
  ctx.beginPath();
  ctx.rect(frameX + 1, frameY + 1, frameW - 2, frameH - 2);
  ctx.clip();

  // 1. 3-Way Field Visualization Layer
  if (state.fieldVizMode === 'needles') {
    drawOilBathNeedles(ctx, geom, state.charges, theme);
  } else if (state.fieldVizMode === 'vectors' && state.charges.length > 0) {
    const cols = 17;
    const rows = 11;
    const dxW = (FIELD_WORLD_BOUNDS.maxX - FIELD_WORLD_BOUNDS.minX) / (cols + 1);
    const dyW = (FIELD_WORLD_BOUNDS.maxY - FIELD_WORLD_BOUNDS.minY) / (rows + 1);

    for (let r = 1; r <= rows; r++) {
      const yM = FIELD_WORLD_BOUNDS.minY + r * dyW;
      for (let c = 1; c <= cols; c++) {
        const xM = FIELD_WORLD_BOUNDS.minX + c * dxW;
        let tooClose = false;
        for (const ch of state.charges) {
          if (Math.hypot(xM - ch.xM, yM - ch.yM) < 0.068) {
            tooClose = true;
            break;
          }
        }
        if (tooClose) continue;

        const sample = computeElectricFieldAt(xM, yM, state.charges);
        if (sample.mag < 1e2) continue;
        const ux = sample.ex / sample.mag;
        const uy = sample.ey / sample.mag;

        // Smooth log|E| scaling for tapered arrow length & opacity
        const norm = Math.max(0.18, Math.min(1, (Math.log10(sample.mag) - 3.5) / 3.0));
        const len = 10 + norm * 19;
        const p = worldToPx(xM, yM);
        const hx = ux * len * 0.5;
        const hy = -uy * len * 0.5;
        const ang = Math.atan2(hy, hx);
        const head = 4.2 + norm * 3.0;

        ctx.save();
        ctx.globalAlpha = 0.24 + norm * 0.7;
        ctx.fillStyle = theme.blue;
        ctx.strokeStyle = theme.blue;
        ctx.lineWidth = 1.0 + norm * 1.1;
        ctx.lineCap = 'round';

        ctx.beginPath();
        ctx.moveTo(p.x - hx, p.y - hy);
        ctx.lineTo(p.x + hx - Math.cos(ang) * head * 0.65, p.y + hy - Math.sin(ang) * head * 0.65);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(p.x + hx, p.y + hy);
        ctx.lineTo(
          p.x + hx - head * Math.cos(ang - 0.44),
          p.y + hy - head * Math.sin(ang - 0.44)
        );
        ctx.lineTo(
          p.x + hx - head * Math.cos(ang + 0.44),
          p.y + hy - head * Math.sin(ang + 0.44)
        );
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }
  } else if (state.fieldVizMode === 'lines' && state.charges.length > 0) {
    const lines = getCachedFieldLines(state.charges);
    ctx.strokeStyle = theme.blue;
    ctx.lineWidth = 1.35;
    ctx.globalAlpha = isDark ? 0.85 : 0.8;

    for (const line of lines) {
      if (line.points.length < 2) continue;
      ctx.beginPath();
      const pxPts: Array<{ x: number; y: number }> = [];
      for (let i = 0; i < line.points.length; i++) {
        const pt = worldToPx(line.points[i].xM, line.points[i].yM);
        pxPts.push(pt);
        if (i === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      }
      ctx.stroke();

      // Crisp directional arrowheads spaced along arc length
      let accum = 48;
      for (let i = 1; i < pxPts.length - 1; i++) {
        const dx = pxPts[i].x - pxPts[i - 1].x;
        const dy = pxPts[i].y - pxPts[i - 1].y;
        const seg = Math.hypot(dx, dy);
        accum += seg;
        if (accum >= 98 && seg > 1) {
          accum = 0;
          const x = pxPts[i].x;
          const y = pxPts[i].y;
          if (
            x > frameX + 16 &&
            x < frameX + frameW - 16 &&
            y > frameY + 16 &&
            y < frameY + frameH - 16
          ) {
            const ang = Math.atan2(dy, dx);
            const hl = 6.8;
            ctx.fillStyle = theme.blue;
            ctx.beginPath();
            ctx.moveTo(x + Math.cos(ang) * 3, y + Math.sin(ang) * 3);
            ctx.lineTo(
              x - hl * Math.cos(ang - Math.PI / 6.2),
              y - hl * Math.sin(ang - Math.PI / 6.2)
            );
            ctx.lineTo(
              x - hl * Math.cos(ang + Math.PI / 6.2),
              y - hl * Math.sin(ang + Math.PI / 6.2)
            );
            ctx.closePath();
            ctx.fill();
          }
        }
      }
    }
    ctx.globalAlpha = 1;
  }
  ctx.restore();

  // Architectural outer workspace frame border
  ctx.save();
  ctx.strokeStyle = isNeedles
    ? isDark
      ? '#6b5c43'
      : '#a89b82'
    : theme.border;
  ctx.lineWidth = isNeedles ? 1.6 : 1.1;
  ctx.strokeRect(frameX + 0.5, frameY + 0.5, frameW - 1, frameH - 1);
  ctx.restore();

  // 2. Optional Coulomb Force Vectors ("Lực Coulomb")
  if (state.showCoulombForce && state.charges.length >= 2) {
    const { pairs, nets } = computeCoulombForces(state.charges);
    const idToIdx = new Map<number, number>();
    state.charges.forEach((c, idx) => idToIdx.set(c.id, idx));

    const forceToPx = (fN: number) =>
      Math.max(30, Math.min(116, 30 + Math.log10(1 + fN * 12) * 56));

    if (state.charges.length === 2) {
      for (const pair of pairs) {
        if (pair.mag < 1e-6) continue;
        const target = state.charges.find((c) => c.id === pair.onChargeId);
        if (!target) continue;
        const p = worldToPx(target.xM, target.yM);
        const len = forceToPx(pair.mag);
        const ux = pair.fx / pair.mag;
        const uy = pair.fy / pair.mag;
        const startX = p.x + ux * 20;
        const startY = p.y - uy * 20;
        const endX = p.x + ux * (20 + len);
        const endY = p.y - uy * (20 + len);

        drawArrow(ctx, startX, startY, endX, endY, theme.red, 2.5, 9.5);

        const iOn = idToIdx.get(pair.onChargeId) ?? 0;
        const iFrom = idToIdx.get(pair.fromChargeId) ?? 1;
        const label = `F${SUBSCRIPTS[iFrom] ?? ''}${SUBSCRIPTS[iOn] ?? ''} = ${formatForceN(pair.mag)}`;
        const lx = Math.max(frameX + 52, Math.min(frameX + frameW - 52, endX + ux * 10));
        const ly = Math.max(frameY + 18, Math.min(frameY + frameH - 18, endY - uy * 10 - 13));
        drawHaloLabel(ctx, label, lx, ly, {
          size: 11.5,
          color: theme.red,
          mono: true,
          halo: haloColor,
        });
      }
    } else {
      for (const pair of pairs) {
        if (pair.mag < 1e-6) continue;
        const target = state.charges.find((c) => c.id === pair.onChargeId);
        if (!target) continue;
        const p = worldToPx(target.xM, target.yM);
        const len = forceToPx(pair.mag) * 0.72;
        const ux = pair.fx / pair.mag;
        const uy = pair.fy / pair.mag;
        drawArrow(
          ctx,
          p.x + ux * 20,
          p.y - uy * 20,
          p.x + ux * (20 + len),
          p.y - uy * (20 + len),
          theme.muted,
          1.2,
          6,
          true
        );
      }

      for (const net of nets) {
        if (net.mag < 1e-6) continue;
        const target = state.charges.find((c) => c.id === net.chargeId);
        if (!target) continue;
        const p = worldToPx(target.xM, target.yM);
        const len = forceToPx(net.mag);
        const ux = net.fx / net.mag;
        const uy = net.fy / net.mag;
        const endX = p.x + ux * (20 + len);
        const endY = p.y - uy * (20 + len);
        drawArrow(ctx, p.x + ux * 20, p.y - uy * 20, endX, endY, theme.red, 2.4, 9);

        const idx = idToIdx.get(net.chargeId) ?? 0;
        const lx = Math.max(frameX + 46, Math.min(frameX + frameW - 46, endX));
        const ly = Math.max(frameY + 18, Math.min(frameY + frameH - 18, endY - 14));
        drawHaloLabel(ctx, `F${SUBSCRIPTS[idx] ?? ''} = ${formatForceN(net.mag)}`, lx, ly, {
          size: 11,
          color: theme.red,
          mono: true,
          halo: haloColor,
        });
      }
    }
  }

  // 3. Glossy 3D Shaded Point Charges (+q ruby red, -q cobalt blue)
  const chargePositions = state.charges.map((c) => worldToPx(c.xM, c.yM));
  state.charges.forEach((c, idx) => {
    const p = chargePositions[idx];
    // If another charge is within 65px, place the upper (or earlier-indexed) charge's label
    // above its sphere and the other's below so q₁, q₂ labels never collide.
    let labelAbove = false;
    for (let j = 0; j < chargePositions.length; j++) {
      if (j === idx) continue;
      const other = chargePositions[j];
      if (Math.hypot(p.x - other.x, p.y - other.y) < 65) {
        if (p.y < other.y - 4 || (Math.abs(p.y - other.y) <= 4 && idx < j)) {
          labelAbove = true;
          break;
        }
      }
    }
    drawChargeSphere(
      ctx,
      p.x,
      p.y,
      c.qMicroC,
      idx,
      c.id === state.selectedChargeId,
      c.id === state.hoveringChargeId || c.id === state.draggingChargeId,
      state.showChargeHint && idx === 0,
      haloColor,
      isNeedles,
      theme,
      labelAbove
    );
  });

  // 4. Optional Draggable Physical Amber Sensor Sphere ("Cảm biến E")
  if (state.showSensor) {
    const sp = worldToPx(state.sensorPos.xM, state.sensorPos.yM);
    const sample = computeElectricFieldAt(
      state.sensorPos.xM,
      state.sensorPos.yM,
      state.charges
    );

    const eToPx = (mag: number) =>
      mag < 1e2 ? 0 : Math.max(24, Math.min(112, 20 + Math.log10(1 + mag / 4000) * 44));

    // Component vectors E1, E2, ... (dashed, box-free halo labels)
    if (state.charges.length >= 2) {
      sample.components.forEach((comp, idx) => {
        if (comp.mag < 1e2) return;
        const len = eToPx(comp.mag) * 0.85;
        const ux = comp.ex / comp.mag;
        const uy = comp.ey / comp.mag;
        const exPx = sp.x + ux * len;
        const eyPx = sp.y - uy * len;
        const col = comp.qMicroC >= 0 ? theme.red : theme.blue;
        drawArrow(ctx, sp.x, sp.y, exPx, eyPx, col, 1.65, 7, true);

        drawHaloLabel(
          ctx,
          `E${SUBSCRIPTS[idx] ?? idx + 1}`,
          exPx + ux * 13,
          eyPx - uy * 13,
          {
            size: 11.5,
            color: col,
            mono: true,
            halo: haloColor,
          }
        );
      });
    }

    // Resultant vector E (solid emerald green, box-free halo label)
    if (sample.mag >= 1e2) {
      const len = eToPx(sample.mag);
      const ux = sample.ex / sample.mag;
      const uy = sample.ey / sample.mag;
      const exPx = sp.x + ux * len;
      const eyPx = sp.y - uy * len;
      drawArrow(ctx, sp.x, sp.y, exPx, eyPx, theme.green, 2.7, 10);

      const lx = Math.max(frameX + 58, Math.min(frameX + frameW - 58, exPx + ux * 14));
      const ly = Math.max(frameY + 18, Math.min(frameY + frameH - 18, eyPx - uy * 14 - 8));
      drawHaloLabel(ctx, `E = ${formatFieldMag(sample.mag)}`, lx, ly, {
        size: 12,
        color: theme.green,
        mono: true,
        halo: haloColor,
      });
    }

    // Physical 3D amber sensor sphere with subtle grab ring
    drawGrabAffordance(
      ctx,
      sp.x,
      sp.y,
      10,
      state.isHoveringSensor || state.isDraggingSensor
    );
    drawSphere(ctx, PALETTE.amber, 9.5, sp.x, sp.y);
    drawHaloLabel(ctx, 'Cảm biến E', sp.x, sp.y + 20, {
      size: 10.5,
      color: theme.amber,
      halo: haloColor,
    });
  }
}
