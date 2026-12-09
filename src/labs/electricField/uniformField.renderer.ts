import type { CanvasSize } from '../../types/lab.types';
import {
  computeBeamTrajectory,
  computeDiscreteWorkIntegral,
  computeGravityComparisonTrajectory,
  GRAVITY_MS2,
  PLATE_LENGTH_M,
  sampleBeamAtTime,
  type BeamParams,
  type PathPoint,
} from '../../physics/electricField.physics';
import {
  drawGrabAffordance,
  drawHaloLabel,
  drawSphere,
  getCanvasTheme,
  isCanvasDarkMode,
  PALETTE,
  strokeShadedTube,
  type CanvasTheme,
} from '../../render/materials';
import { drawArrow, drawElectricGrid } from './charges.renderer';

export type UniformInnerMode = 'beam' | 'work';

export interface UniformFieldRenderState {
  innerMode: UniformInnerMode;
  voltageV: number;
  spacingCm: number;
  // Beam inner-mode state
  beamParams: BeamParams;
  /** Normalized flight progress tau in [0, 1] */
  beamProgress: number;
  compareGravity: boolean;
  // Work inner-mode state
  testChargeMicroC: number;
  pointM: PathPoint;
  pointN: PathPoint;
  drawnPath: PathPoint[];
  reachedN: boolean;
  isDrawingPath: boolean;
  isNearNSnap: boolean;
  showEquipotentials: boolean;
  isDark?: boolean;
}

export interface ChamberRect {
  x: number;
  y: number;
  w: number;
  h: number;
  /** Convert physical (xM in [0, L], yM in [-d/2, +d/2]) to canvas px */
  toPx: (xM: number, yM: number) => { x: number; y: number };
  /** Convert canvas px to physical (xM, yM) clamped inside chamber */
  toWorld: (px: number, py: number) => PathPoint;
}

const FONT_UI = '"Be Vietnam Pro", system-ui, sans-serif';
const FONT_MONO = '"JetBrains Mono", ui-monospace, monospace';

export function getUniformChamberRects(
  size: CanvasSize,
  spacingCm: number,
  splitForGravity: boolean
): { electric: ChamberRect; gravity: ChamberRect | null } {
  const { width, height } = size;
  const topPad = 84;
  const bottomPad = 86;
  const usableH = Math.max(180, height - topPad - bottomPad);

  // Visually scale plate separation d (5..20 cm) cleanly within usable height
  const dNorm = (spacingCm - 5) / 15;
  const plateH = Math.round(usableH * (0.36 + dNorm * 0.42));
  const dM = spacingCm / 100;

  const makeRect = (x: number, y: number, w: number, h: number): ChamberRect => ({
    x,
    y,
    w,
    h,
    toPx: (xM, yM) => ({
      x: x + (xM / PLATE_LENGTH_M) * w,
      y: y + h * 0.5 - (yM / dM) * h,
    }),
    toWorld: (px, py) => ({
      xM: Math.max(
        0.008,
        Math.min(PLATE_LENGTH_M - 0.008, ((px - x) / w) * PLATE_LENGTH_M)
      ),
      yM: Math.max(
        -dM * 0.48,
        Math.min(dM * 0.48, ((y + h * 0.5 - py) / h) * dM)
      ),
    }),
  });

  const cy = Math.floor(topPad + (usableH - plateH) * 0.5);

  if (splitForGravity) {
    const leftPad = 92;
    const rightPad = 42;
    const gap = 82;
    const eachW = Math.max(210, Math.floor((width - leftPad - rightPad - gap) * 0.5));
    const totalW = eachW * 2 + gap;
    const leftX = Math.max(leftPad, Math.floor((width - totalW) * 0.5 + 20));
    return {
      electric: makeRect(leftX, cy, eachW, plateH),
      gravity: makeRect(leftX + eachW + gap, cy, eachW, plateH),
    };
  }

  const leftPad = 108;
  const rightPad = 78;
  const singleW = Math.min(720, Math.max(300, width - leftPad - rightPad));
  const leftX = Math.floor((width - singleW) * 0.5 + 12);
  return {
    electric: makeRect(leftX, cy, singleW, plateH),
    gravity: null,
  };
}

/** Draw realistic brushed-metal parallel capacitor plates with polarity studs & colored wire leads. */
function drawParallelPlates(
  ctx: CanvasRenderingContext2D,
  rect: ChamberRect,
  voltageV: number,
  spacingCm: number,
  hasEmitterGun: boolean,
  theme: CanvasTheme,
  title?: string
): void {
  const plateThick = 15;
  const topSign = voltageV > 0.5 ? '+' : voltageV < -0.5 ? '−' : '0';
  const botSign = voltageV > 0.5 ? '−' : voltageV < -0.5 ? '+' : '0';
  const topAccent =
    topSign === '+' ? PALETTE.red : topSign === '−' ? PALETTE.blue : '#64748b';
  const botAccent =
    botSign === '+' ? PALETTE.red : botSign === '−' ? PALETTE.blue : '#64748b';
  const topLabelColor =
    topSign === '+' ? theme.red : topSign === '−' ? theme.blue : theme.muted;
  const botLabelColor =
    botSign === '+' ? theme.red : botSign === '−' ? theme.blue : theme.muted;

  ctx.save();
  // Subtle clean chamber glass backdrop
  ctx.fillStyle = theme.isDark
    ? 'rgba(25, 30, 41, 0.92)'
    : 'rgba(252, 253, 255, 0.92)';
  ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 1;
  ctx.strokeRect(rect.x + 0.5, rect.y + 0.5, rect.w - 1, rect.h - 1);

  // Uniform electric field lines inside plates
  if (Math.abs(voltageV) >= 1) {
    const down = voltageV > 0;
    const cols = Math.max(5, Math.floor(rect.w / 68));
    ctx.globalAlpha = 0.28 + Math.min(0.45, (Math.abs(voltageV) / 100) * 0.45);
    for (let i = 1; i <= cols; i++) {
      const fx = rect.x + (i / (cols + 1)) * rect.w;
      const yStart = down ? rect.y + 10 : rect.y + rect.h - 10;
      const yEnd = down ? rect.y + rect.h - 10 : rect.y + 10;
      drawArrow(ctx, fx, yStart, fx, yEnd, theme.blue, 1.3, 7);
    }
    ctx.globalAlpha = 1;
  }

  // Helper to draw a brushed-metal aluminum/copper capacitor slab with terminal stud & lead wire
  const drawMetalSlab = (
    yTop: number,
    sign: '+' | '−' | '0',
    accent: string,
    labelColor: string,
    isTop: boolean
  ) => {
    // Soft slab shadow
    ctx.fillStyle = 'rgba(15, 25, 40, 0.14)';
    ctx.beginPath();
    ctx.roundRect(rect.x + 2, yTop + 3, rect.w, plateThick, 2.5);
    ctx.fill();

    // Brushed metallic aluminum body gradient
    const metalGrad = ctx.createLinearGradient(0, yTop, 0, yTop + plateThick);
    metalGrad.addColorStop(0, '#f1f5f9');
    metalGrad.addColorStop(0.32, '#cbd5e1');
    metalGrad.addColorStop(0.74, '#94a3b8');
    metalGrad.addColorStop(1, '#64748b');
    ctx.fillStyle = metalGrad;
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.roundRect(rect.x, yTop, rect.w, plateThick, 2.5);
    ctx.fill();
    ctx.stroke();

    // Copper/colored polarity edge strip along inner capacitor face
    const stripY = isTop ? yTop + plateThick - 3.5 : yTop + 0.5;
    ctx.fillStyle = accent;
    ctx.fillRect(rect.x + 2, stripY, rect.w - 4, 3);

    // Top specular machined bevel highlight
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(rect.x + 4, yTop + 1.5);
    ctx.lineTo(rect.x + rect.w - 4, yTop + 1.5);
    ctx.stroke();

    // Crisp embossed polarity signs along metallic slab
    if (sign !== '0') {
      const signCount = Math.max(5, Math.floor(rect.w / 68));
      ctx.font = `700 11px ${FONT_MONO}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const sy = yTop + (isTop ? plateThick * 0.44 : plateThick * 0.58);
      for (let i = 0; i < signCount; i++) {
        const sx = rect.x + ((i + 0.5) / signCount) * rect.w;
        ctx.fillStyle = accent;
        ctx.fillText(sign, sx, sy);
      }
    }

    // Terminal binding-post stud near right corner + compact curved insulated wire lead
    const studX = rect.x + rect.w - 10;
    const studY = isTop ? yTop - 4 : yTop + plateThick + 4;
    const leadDir = isTop ? -1 : 1;

    // Insulated wire lead curving cleanly out to the right without intruding below summary text
    const wireCore =
      sign === '+' ? '#7f1d1d' : sign === '−' ? '#1e3a8a' : '#334155';
    const wireBody =
      sign === '+' ? '#ef4444' : sign === '−' ? '#3b82f6' : '#94a3b8';
    strokeShadedTube(
      ctx,
      () => {
        ctx.moveTo(studX, studY);
        ctx.bezierCurveTo(
          studX + 2,
          studY + leadDir * 11,
          rect.x + rect.w + 22,
          studY + leadDir * 11,
          rect.x + rect.w + 30,
          studY + leadDir * 2
        );
      },
      3.8,
      wireBody,
      wireCore
    );

    // Knurled metallic binding-post stud + colored 3D terminal cap
    ctx.fillStyle = '#475569';
    ctx.fillRect(studX - 4, isTop ? yTop - 5 : yTop + plateThick, 8, 5);
    drawSphere(ctx, accent, 5.5, studX, studY);

    if (sign !== '0') {
      drawHaloLabel(
        ctx,
        sign,
        rect.x + rect.w + 39,
        studY + leadDir * 2,
        {
          size: 13,
          color: labelColor,
          halo: theme.halo,
          mono: true,
        }
      );
    }
  };

  drawMetalSlab(rect.y - plateThick, topSign, topAccent, topLabelColor, true);
  drawMetalSlab(rect.y + rect.h, botSign, botAccent, botLabelColor, false);

  // Left vertical dimension bracket for spacing d (shifted left of emitter gun in beam mode)
  const dimX = hasEmitterGun ? rect.x - 62 : rect.x - 16;
  ctx.strokeStyle = theme.muted;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(dimX - 4, rect.y);
  ctx.lineTo(dimX + 4, rect.y);
  ctx.moveTo(dimX - 4, rect.y + rect.h);
  ctx.lineTo(dimX + 4, rect.y + rect.h);
  ctx.moveTo(dimX, rect.y);
  ctx.lineTo(dimX, rect.y + rect.h);
  ctx.stroke();

  ctx.save();
  ctx.translate(dimX - 12, rect.y + rect.h * 0.5);
  ctx.rotate(-Math.PI / 2);
  drawHaloLabel(ctx, `d = ${spacingCm.toFixed(0)} cm`, 0, 0, {
    size: 10.5,
    color: theme.muted,
    halo: theme.halo,
    mono: true,
  });
  ctx.restore();

  // Voltage readout above top plate
  const uLabel = `U = ${voltageV > 0 ? '+' : ''}${voltageV.toFixed(0)} V`;
  drawHaloLabel(ctx, uLabel, rect.x + rect.w - 44, rect.y - plateThick - 12, {
    size: 11.5,
    color: theme.ink,
    halo: theme.halo,
    mono: true,
    align: 'right',
  });

  if (title) {
    drawHaloLabel(ctx, title, rect.x, rect.y - plateThick - 12, {
      size: 12,
      color: theme.ink,
      halo: theme.halo,
      align: 'left',
    });
  }
  ctx.restore();
}

/** Metallic electron/proton emitter gun mounted at left entry of chamber. */
function drawEmitterGun(
  ctx: CanvasRenderingContext2D,
  nozzleX: number,
  midY: number,
  accentColor: string,
  label: string
): void {
  const gunW = 46;
  const gunH = 22;
  const gx = nozzleX - gunW;
  const gy = midY - gunH * 0.5;

  ctx.save();
  // Soft shadow
  ctx.fillStyle = 'rgba(15, 25, 40, 0.16)';
  ctx.beginPath();
  ctx.roundRect(gx + 2, gy + 3, gunW, gunH, 3);
  ctx.fill();

  // Cylindrical brushed-steel emitter housing
  const bodyGrad = ctx.createLinearGradient(0, gy, 0, gy + gunH);
  bodyGrad.addColorStop(0, '#94a3b8');
  bodyGrad.addColorStop(0.28, '#f1f5f9');
  bodyGrad.addColorStop(0.65, '#94a3b8');
  bodyGrad.addColorStop(1, '#475569');
  ctx.fillStyle = bodyGrad;
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(gx, gy, gunW - 8, gunH, 3);
  ctx.fill();
  ctx.stroke();

  // Rear insulator end-cap
  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.roundRect(gx - 5, gy + 3, 6, gunH - 6, 2);
  ctx.fill();

  // Tapered collimator nozzle entering chamber
  ctx.fillStyle = '#475569';
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(gx + gunW - 8, gy + 3);
  ctx.lineTo(nozzleX + 2, midY - 4.5);
  ctx.lineTo(nozzleX + 2, midY + 4.5);
  ctx.lineTo(gx + gunW - 8, gy + gunH - 3);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Active emitter status LED
  ctx.fillStyle = accentColor;
  ctx.beginPath();
  ctx.arc(gx + 10, midY - 4, 2.5, 0, Math.PI * 2);
  ctx.fill();

  // Crisp emitter label
  ctx.fillStyle = '#0f172a';
  ctx.font = `700 9.5px ${FONT_MONO}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, gx + 24, midY + 2);
  ctx.restore();
}

/** Smooth fading trajectory trail from tail -> head. */
function drawFadingTrail(
  ctx: CanvasRenderingContext2D,
  points: ReadonlyArray<{ x: number; y: number }>,
  rgb: string,
  maxWidth = 3.2
): void {
  if (points.length < 2) return;
  ctx.save();
  ctx.lineCap = 'round';
  const n = points.length - 1;
  for (let i = 0; i < n; i++) {
    const frac = (i + 1) / n;
    ctx.strokeStyle = `rgba(${rgb}, ${(0.06 + frac * frac * 0.88).toFixed(3)})`;
    ctx.lineWidth = 1.1 + frac * (maxWidth - 1.1);
    ctx.beginPath();
    ctx.moveTo(points[i].x, points[i].y);
    ctx.lineTo(points[i + 1].x, points[i + 1].y);
    ctx.stroke();
  }
  ctx.restore();
}

/** Crisp radial impact spark where particle strikes top/bottom capacitor plate. */
function drawImpactSpark(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  hitPlate: 'top' | 'bottom'
): void {
  ctx.save();
  const baseDir = hitPlate === 'top' ? Math.PI * 0.5 : -Math.PI * 0.5;
  const rays = [-1.15, -0.68, -0.25, 0.25, 0.68, 1.15];

  // Subtle amber impact halo
  ctx.fillStyle = 'rgba(245, 158, 11, 0.34)';
  ctx.beginPath();
  ctx.arc(x, y, 10, 0, Math.PI * 2);
  ctx.fill();

  // Crisp spark rays deflecting off the metallic plate surface
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 1.9;
  ctx.lineCap = 'round';
  for (let i = 0; i < rays.length; i++) {
    const ang = baseDir + rays[i];
    const rIn = 3.5;
    const rOut = i % 2 === 0 ? 13 : 9.5;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(ang) * rIn, y + Math.sin(ang) * rIn);
    ctx.lineTo(x + Math.cos(ang) * rOut, y + Math.sin(ang) * rOut);
    ctx.stroke();
  }

  // Hot white-gold spark core
  ctx.fillStyle = '#fef3c7';
  ctx.strokeStyle = '#d97706';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(x, y, 3.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function renderBeamPanel(
  ctx: CanvasRenderingContext2D,
  rect: ChamberRect,
  state: UniformFieldRenderState,
  theme: CanvasTheme
): void {
  const { beamParams, beamProgress } = state;
  const info = computeBeamTrajectory(beamParams);
  const tNow = beamProgress * info.tEnd;
  const cur = sampleBeamAtTime(beamParams, info, tNow);
  const isElectron = beamParams.particle === 'electron';
  const particleColor = isElectron ? theme.blue : theme.red;
  const sphereColor = isElectron ? PALETTE.blue : PALETTE.red;
  const trailRgb = isElectron
    ? theme.isDark
      ? '96, 165, 250'
      : '28, 126, 214'
    : theme.isDark
      ? '248, 113, 113'
      : '217, 45, 32';

  ctx.save();
  // Midline reference axis y = 0
  const midY = rect.y + rect.h * 0.5;
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(rect.x, Math.round(midY) + 0.5);
  ctx.lineTo(rect.x + rect.w, Math.round(midY) + 0.5);
  ctx.stroke();
  ctx.setLineDash([]);

  // Metallic electron/proton emitter gun on left
  drawEmitterGun(ctx, rect.x, midY, particleColor, isElectron ? 'e⁻' : 'p⁺');

  // Faint dashed analytical parabola preview
  ctx.strokeStyle = particleColor;
  ctx.globalAlpha = 0.24;
  ctx.lineWidth = 1.3;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  const totalSteps = 80;
  for (let i = 0; i <= totalSteps; i++) {
    const ti = (i / totalSteps) * info.tEnd;
    const s = sampleBeamAtTime(beamParams, info, ti);
    const p = rect.toPx(s.xM, s.yM);
    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  }
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;

  // Smooth fading trajectory trail up to tNow
  const activeSteps = Math.max(2, Math.round(beamProgress * 64));
  const trailPts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= activeSteps; i++) {
    const ti = (i / activeSteps) * tNow;
    const s = sampleBeamAtTime(beamParams, info, ti);
    trailPts.push(rect.toPx(s.xM, s.yM));
  }
  drawFadingTrail(ctx, trailPts, trailRgb, 3.4);

  // Straight exit tangent ray if particle exits cleanly
  const curPx = rect.toPx(cur.xM, cur.yM);
  if (info.hitPlate === null && beamProgress > 0.98) {
    const slopePx =
      (-(info.vyEndMs / info.vxEndMs) *
        (rect.h / (beamParams.spacingCm / 100))) /
      (rect.w / PLATE_LENGTH_M);
    const extX = 30;
    ctx.strokeStyle = particleColor;
    ctx.lineWidth = 1.6;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(curPx.x, curPx.y);
    ctx.lineTo(curPx.x + extX, curPx.y + slopePx * extX);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Instantaneous velocity vector arrow
  const vxPx = (cur.vxMs / beamParams.v0Ms) * 32;
  const vyPx =
    -(cur.vyMs / beamParams.v0Ms) *
    ((rect.h / (beamParams.spacingCm / 100)) / (rect.w / PLATE_LENGTH_M)) *
    32;
  const vLen = Math.hypot(vxPx, vyPx);
  if (vLen > 4) {
    const clampedScale = Math.min(1, 56 / vLen);
    drawArrow(
      ctx,
      curPx.x,
      curPx.y,
      curPx.x + vxPx * clampedScale,
      curPx.y + vyPx * clampedScale,
      theme.green,
      2.0,
      7.5
    );
  }

  // Crisp impact spark at exact quadratic plate collision
  if (info.hitPlate !== null && beamProgress >= 0.96) {
    const hitPx = rect.toPx(info.xEndM, info.yEndM);
    drawImpactSpark(ctx, hitPx.x, hitPx.y, info.hitPlate);
  }

  // Glowing 3D shaded charged particle sphere
  ctx.fillStyle = `rgba(${trailRgb}, 0.22)`;
  ctx.beginPath();
  ctx.arc(curPx.x, curPx.y, 12.5, 0, Math.PI * 2);
  ctx.fill();
  drawSphere(ctx, sphereColor, 8.2, curPx.x, curPx.y);

  ctx.fillStyle = '#ffffff';
  ctx.font = `700 8.5px ${FONT_MONO}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(isElectron ? 'e⁻' : 'p⁺', curPx.x, curPx.y + 0.5);

  // Status caption beneath bottom plate
  const statusStr =
    info.hitPlate === 'top'
      ? 'Va chạm bản trên'
      : info.hitPlate === 'bottom'
        ? 'Va chạm bản dưới'
        : `Độ lệch Δy = ${(info.yEndM * 100).toFixed(2)} cm`;
  drawHaloLabel(ctx, statusStr, rect.x, rect.y + rect.h + 28, {
    size: 11,
    color: info.hitPlate ? theme.amber : theme.inkSoft,
    halo: theme.halo,
    align: 'left',
  });
  ctx.restore();
}

function renderGravityComparisonPanel(
  ctx: CanvasRenderingContext2D,
  rect: ChamberRect,
  spacingCm: number,
  progress: number,
  theme: CanvasTheme
): void {
  const grav = computeGravityComparisonTrajectory(spacingCm);
  const tNow = progress * grav.tEnd;
  const xM = grav.v0Ms * tNow;
  const dM = spacingCm / 100;
  const yM = Math.max(-dM * 0.5, -0.5 * GRAVITY_MS2 * tNow * tNow);
  const curPx = rect.toPx(xM, yM);

  ctx.save();
  // Clean chamber frame
  ctx.fillStyle = theme.isDark
    ? 'rgba(25, 30, 41, 0.92)'
    : 'rgba(252, 253, 255, 0.92)';
  ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 1;
  ctx.strokeRect(rect.x + 0.5, rect.y + 0.5, rect.w - 1, rect.h - 1);

  // Brushed metallic floor slab at bottom
  const floorGrad = ctx.createLinearGradient(0, rect.y + rect.h, 0, rect.y + rect.h + 15);
  floorGrad.addColorStop(0, '#cbd5e1');
  floorGrad.addColorStop(1, '#64748b');
  ctx.fillStyle = floorGrad;
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(rect.x, rect.y + rect.h, rect.w, 15, 2.5);
  ctx.fill();
  ctx.stroke();

  // Downward uniform gravity vectors g
  const cols = 4;
  ctx.globalAlpha = 0.3;
  for (let i = 1; i <= cols; i++) {
    const gx = rect.x + (i / (cols + 1)) * rect.w;
    drawArrow(
      ctx,
      gx,
      rect.y + 12,
      gx,
      rect.y + rect.h - 12,
      theme.muted,
      1.2,
      6.5
    );
  }
  ctx.globalAlpha = 1;

  drawHaloLabel(ctx, 'Ném ngang (Trọng trường)', rect.x, rect.y - 26, {
    size: 12,
    color: theme.ink,
    halo: theme.halo,
    align: 'left',
  });
  drawHaloLabel(ctx, 'g = 9.81 m/s²', rect.x + rect.w, rect.y - 26, {
    size: 11,
    color: theme.muted,
    halo: theme.halo,
    mono: true,
    align: 'right',
  });

  // Midline & mechanical horizontal launcher
  const midY = rect.y + rect.h * 0.5;
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(rect.x, Math.round(midY) + 0.5);
  ctx.lineTo(rect.x + rect.w, Math.round(midY) + 0.5);
  ctx.stroke();
  ctx.setLineDash([]);

  drawEmitterGun(ctx, rect.x, midY, '#64748b', 'm');

  // Faint dashed analytical parabola
  ctx.strokeStyle = theme.isDark ? '#cbd5e1' : '#475569';
  ctx.globalAlpha = 0.28;
  ctx.lineWidth = 1.3;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  for (let i = 0; i <= 60; i++) {
    const ti = (i / 60) * grav.tEnd;
    const p = rect.toPx(grav.v0Ms * ti, -0.5 * GRAVITY_MS2 * ti * ti);
    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  }
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;

  // Smooth fading steel-slate trail
  const steps = Math.max(2, Math.round(progress * 52));
  const trailPts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= steps; i++) {
    const ti = (i / steps) * tNow;
    trailPts.push(rect.toPx(grav.v0Ms * ti, -0.5 * GRAVITY_MS2 * ti * ti));
  }
  drawFadingTrail(
    ctx,
    trailPts,
    theme.isDark ? '148, 163, 184' : '71, 85, 105',
    3.0
  );

  // 3D metallic neutral steel sphere falling alongside
  drawSphere(ctx, '#64748b', 8.5, curPx.x, curPx.y);
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 8.5px ${FONT_MONO}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('m', curPx.x, curPx.y + 0.5);

  drawHaloLabel(ctx, 'Quỹ đạo parabol đều', rect.x, rect.y + rect.h + 28, {
    size: 11,
    color: theme.inkSoft,
    halo: theme.halo,
    align: 'left',
  });
  ctx.restore();
}

function renderWorkPanel(
  ctx: CanvasRenderingContext2D,
  rect: ChamberRect,
  state: UniformFieldRenderState,
  theme: CanvasTheme
): void {
  const { voltageV, spacingCm, testChargeMicroC, pointM, pointN, drawnPath } = state;
  const chamberHalo = theme.isDark
    ? 'rgba(25, 30, 41, 0.94)'
    : 'rgba(252, 253, 255, 0.94)';

  ctx.save();
  // 1. Horizontal Equipotential Lines ("Đường đẳng thế") with clean halo voltage labels
  if (state.showEquipotentials) {
    const levels = 5;
    for (let i = 1; i < levels; i++) {
      const frac = i / levels;
      const py = Math.round(rect.y + frac * rect.h) + 0.5;
      const vVal = voltageV * (0.5 - frac);

      ctx.strokeStyle = theme.green;
      ctx.globalAlpha = 0.52;
      ctx.lineWidth = 1.2;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(rect.x + 2, py);
      ctx.lineTo(rect.x + rect.w - 2, py);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;

      const sign = vVal > 0.1 ? '+' : '';
      drawHaloLabel(ctx, `${sign}${vVal.toFixed(0)} V`, rect.x + rect.w - 10, py - 8, {
        size: 10.5,
        color: theme.green,
        halo: chamberHalo,
        mono: true,
        align: 'right',
      });
    }
  }

  const mPx = rect.toPx(pointM.xM, pointM.yM);
  const nPx = rect.toPx(pointN.xM, pointN.yM);

  // 2. Vertical projection guide d_MN between M and N
  ctx.strokeStyle = theme.muted;
  ctx.lineWidth = 1.15;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(mPx.x, mPx.y);
  ctx.lineTo(nPx.x, mPx.y);
  ctx.moveTo(nPx.x, mPx.y);
  ctx.lineTo(nPx.x, nPx.y);
  ctx.stroke();
  ctx.setLineDash([]);

  // Bracket ticks for vertical projection d
  ctx.strokeStyle = theme.green;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(nPx.x + 14, mPx.y);
  ctx.lineTo(nPx.x + 14, nPx.y);
  ctx.moveTo(nPx.x + 10, mPx.y);
  ctx.lineTo(nPx.x + 18, mPx.y);
  ctx.moveTo(nPx.x + 10, nPx.y);
  ctx.lineTo(nPx.x + 18, nPx.y);
  ctx.stroke();

  const integral = computeDiscreteWorkIntegral(
    drawnPath.length >= 2 ? drawnPath : [pointM, pointN],
    testChargeMicroC,
    voltageV,
    spacingCm
  );

  const dProjText = `d = ${
    Math.abs(pointM.yM - pointN.yM) * 100 >= 0.05
      ? ((pointM.yM - pointN.yM) * (voltageV >= 0 ? 100 : -100)).toFixed(1)
      : '0.0'
  } cm`;
  const dMidY = (mPx.y + nPx.y) * 0.5;
  drawHaloLabel(ctx, dProjText, nPx.x + 24, dMidY, {
    size: 11,
    color: theme.green,
    halo: chamberHalo,
    mono: true,
    align: 'left',
  });

  // 3. Clean dotted freehand trace from M -> current / N
  if (drawnPath.length >= 2) {
    ctx.strokeStyle = state.reachedN ? theme.green : theme.amber;
    ctx.lineWidth = 3.0;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.setLineDash([2, 6.5]);
    ctx.beginPath();
    for (let i = 0; i < drawnPath.length; i++) {
      const p = rect.toPx(drawnPath[i].xM, drawnPath[i].yM);
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // 4. Target pins M and N (with 16px magnetic capture ring around N)
  ctx.strokeStyle = state.reachedN
    ? theme.green
    : state.isNearNSnap
      ? theme.green
      : theme.isDark
        ? 'rgba(96, 165, 250, 0.45)'
        : 'rgba(28, 126, 214, 0.35)';
  ctx.lineWidth = state.reachedN || state.isNearNSnap ? 2.0 : 1.2;
  ctx.setLineDash(state.reachedN ? [] : [4, 3]);
  ctx.beginPath();
  ctx.arc(nPx.x, nPx.y, 16, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  if (state.reachedN || state.isNearNSnap) {
    ctx.fillStyle = theme.isDark
      ? 'rgba(74, 222, 128, 0.16)'
      : 'rgba(22, 121, 75, 0.14)';
    ctx.beginPath();
    ctx.arc(nPx.x, nPx.y, 16, 0, Math.PI * 2);
    ctx.fill();
  }

  for (const [pt, label, col, labelX, labelY] of [
    [mPx, 'M', theme.ink, mPx.x - 16, mPx.y - 16],
    [nPx, 'N', state.reachedN ? theme.green : theme.blue, nPx.x, nPx.y - 16],
  ] as const) {
    ctx.fillStyle = theme.surface;
    ctx.strokeStyle = col;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    drawHaloLabel(ctx, label, labelX, labelY, {
      size: 12,
      color: col,
      halo: chamberHalo,
      mono: true,
    });
  }

  // 5. Glossy 3D test charge +q / -q at tip of path
  const curWorld =
    drawnPath.length > 0 ? drawnPath[drawnPath.length - 1] : pointM;
  const curPx = rect.toPx(curWorld.xM, curWorld.yM);
  const qCol =
    testChargeMicroC > 0
      ? PALETTE.red
      : testChargeMicroC < 0
        ? PALETTE.blue
        : '#64748b';

  if (!state.reachedN) {
    drawGrabAffordance(ctx, curPx.x, curPx.y, 11.5, state.isDrawingPath);
    if (drawnPath.length <= 1) {
      drawHaloLabel(
        ctx,
        testChargeMicroC >= 0 ? 'Kéo +q từ M đến N' : 'Kéo −q từ M đến N',
        curPx.x,
        curPx.y + 27,
        {
          size: 11,
          color: theme.blue,
          halo: chamberHalo,
        }
      );
    }
  }
  drawSphere(ctx, qCol, 11, curPx.x, curPx.y);
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 10px ${FONT_MONO}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(testChargeMicroC >= 0 ? '+q' : '−q', curPx.x, curPx.y + 0.5);

  // 6. Crisp Green Confirmation Badge "A đường đi = Aₘₙ" when snapped onto N!
  if (state.reachedN) {
    const prefixText = 'A đường đi = A';
    const subText = 'MN';
    ctx.save();
    ctx.font = `600 11.5px ${FONT_UI}`;
    const prefixW = ctx.measureText(prefixText).width;
    ctx.font = `600 8.5px ${FONT_UI}`;
    const subW = ctx.measureText(subText).width;
    const contentW = prefixW + subW + 1;
    const bw = contentW + 22;
    const bh = 25;
    const bx = Math.max(
      rect.x + 8,
      Math.min(rect.x + rect.w - bw - 8, nPx.x - bw * 0.5)
    );
    const by = Math.max(rect.y + 8, nPx.y - 54);

    ctx.fillStyle = PALETTE.green;
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 12.5);
    ctx.fill();

    const startX = bx + (bw - contentW) * 0.5;
    const midY = by + bh * 0.5 + 0.5;
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = `600 11.5px ${FONT_UI}`;
    ctx.fillText(prefixText, startX, midY);
    ctx.font = `600 8.5px ${FONT_UI}`;
    ctx.fillText(subText, startX + prefixW + 0.5, midY + 3.5);
    ctx.restore();
  }

  // 7. Clean inline live measurement strip beneath bottom capacitor slab (well clear of terminal stud)
  const barY = rect.y + rect.h + 38;
  const pathStats =
    drawnPath.length >= 2
      ? integral
      : computeDiscreteWorkIntegral([pointM], testChargeMicroC, voltageV, spacingCm);
  const refStats = computeDiscreteWorkIntegral(
    [pointM, pointN],
    testChargeMicroC,
    voltageV,
    spacingCm
  );

  const promptText = state.reachedN
    ? 'Đã khóa tại N'
    : state.isDrawingPath
      ? 'Đang kéo tới N'
      : 'Kéo điện tích q từ M đến N';
  drawHaloLabel(ctx, promptText, rect.x, barY, {
    size: 11,
    color: state.reachedN ? theme.green : theme.muted,
    halo: theme.halo,
    align: 'left',
  });

  // Render right-aligned summary with proper lowered subscript MN (no raw underscore)
  const leftSeg = `s = ${pathStats.pathLengthCm.toFixed(1)} cm   |   A đường đi = ${pathStats.workPathMicroJ.toFixed(1)} μJ   |   A`;
  const subSeg = 'MN';
  const rightSeg = ` = ${refStats.workAnalyticalMicroJ.toFixed(1)} μJ`;
  const summaryColor = state.reachedN ? theme.green : theme.ink;
  ctx.save();
  const mainFont = `600 11.5px ${FONT_MONO}`;
  const subFont = `600 8.5px ${FONT_MONO}`;
  ctx.font = mainFont;
  const wLeft = ctx.measureText(leftSeg).width;
  const wRight = ctx.measureText(rightSeg).width;
  ctx.font = subFont;
  const wSub = ctx.measureText(subSeg).width;
  const rightAnchor = rect.x + rect.w - 24;
  const xLeft = rightAnchor - (wLeft + wSub + wRight);
  const xSub = xLeft + wLeft;
  const xRight = xSub + wSub;

  const drawSegmentWithHalo = (
    text: string,
    font: string,
    tx: number,
    ty: number
  ) => {
    ctx.font = font;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 4;
    ctx.strokeStyle = theme.halo;
    ctx.strokeText(text, tx, ty);
    ctx.fillStyle = summaryColor;
    ctx.fillText(text, tx, ty);
  };

  drawSegmentWithHalo(leftSeg, mainFont, xLeft, barY);
  drawSegmentWithHalo(subSeg, subFont, xSub, barY + 3.5);
  drawSegmentWithHalo(rightSeg, mainFont, xRight, barY);
  ctx.restore();
  ctx.restore();
}

export function renderUniformFieldScene(
  ctx: CanvasRenderingContext2D,
  size: CanvasSize,
  state: UniformFieldRenderState
): void {
  const isDark = state.isDark ?? isCanvasDarkMode();
  const theme = getCanvasTheme(isDark);
  drawElectricGrid(ctx, size.width, size.height, isDark);

  const split = state.innerMode === 'beam' && state.compareGravity;
  const { electric, gravity } = getUniformChamberRects(
    size,
    state.spacingCm,
    split
  );

  drawParallelPlates(
    ctx,
    electric,
    state.voltageV,
    state.spacingCm,
    state.innerMode === 'beam',
    theme,
    split ? 'Điện trường đều' : undefined
  );

  if (state.innerMode === 'beam') {
    renderBeamPanel(ctx, electric, state, theme);
    if (gravity) {
      renderGravityComparisonPanel(
        ctx,
        gravity,
        state.spacingCm,
        state.beamProgress,
        theme
      );
    }
  } else {
    renderWorkPanel(ctx, electric, state, theme);
  }
}
