import {
  evaluateLongitudinalParticle,
  evaluateTransverseWave,
  findFirstCrestCm,
  findLongitudinalZones,
  wavelengthCm,
  type TravelingWaveParams,
} from '../../physics/waves.physics';
import {
  clearCleanStage,
  drawHaloLabel,
  drawMetalCasing,
  drawMetallicSpring,
  drawSphere,
  getCanvasTheme,
  isCanvasDarkMode,
  PALETTE,
  strokeShadedTube,
} from '../../render/materials';
import type { CanvasSize } from '../../types/lab.types';

export interface TransverseRenderOptions {
  particlesOnly: boolean;
  showTrajectory: boolean;
  showWavelength: boolean;
  showVelocityArrows: boolean;
  isDark?: boolean;
}

export interface LongitudinalRenderOptions {
  showAirLayer: boolean;
  showZones: boolean;
  isPaused: boolean;
  isDark?: boolean;
}

const FONT_MONO = '"JetBrains Mono", ui-monospace, monospace';

export function drawWavesGrid(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  isDark: boolean = isCanvasDarkMode()
): void {
  clearCleanStage(ctx, w, h, isDark);
}

export function drawVelocityArrow(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  lineWidth = 2.1
): void {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 6) return;
  const angle = Math.atan2(dy, dx);
  const head = Math.min(8.5, len * 0.44);

  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2 - Math.cos(angle) * (head * 0.5), y2 - Math.sin(angle) * (head * 0.5));
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(
    x2 - head * Math.cos(angle - Math.PI / 6),
    y2 - head * Math.sin(angle - Math.PI / 6)
  );
  ctx.lineTo(
    x2 - head * Math.cos(angle + Math.PI / 6),
    y2 - head * Math.sin(angle + Math.PI / 6)
  );
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawWavelengthBracket(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y: number,
  x2: number,
  label: string,
  color: string,
  halo: string
): void {
  if (x2 - x1 < 26) return;
  const head = 7;

  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 1.7;

  ctx.beginPath();
  ctx.moveTo(x1 + 3, y);
  ctx.lineTo(x2 - 3, y);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x1, y);
  ctx.lineTo(x1 + head, y - 4);
  ctx.lineTo(x1 + head, y + 4);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(x2, y);
  ctx.lineTo(x2 - head, y - 4);
  ctx.lineTo(x2 - head, y + 4);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  drawHaloLabel(ctx, label, (x1 + x2) / 2, y - 13, {
    size: 11.5,
    color,
    halo,
    mono: true,
  });
}

/** Brushed-metal vertical mechanical oscillator driver on the left of transverse/standing stages. */
export function drawVerticalDriverUnit(
  ctx: CanvasRenderingContext2D,
  boxX: number,
  centerY: number,
  shaftX: number,
  driveY: number,
  maxStroke: number,
  freqHz: number,
  ledActive = true,
  freqDecimals = 1
): void {
  const boxW = 78;
  const boxH = 142;
  const boxY = centerY - boxH / 2;

  ctx.save();
  // Vertical slotted guide rail behind piston shaft
  const railTop = centerY - maxStroke - 14;
  const railBottom = centerY + maxStroke + 14;

  // Upper & lower machined support struts coupling driver housing to guide rail
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(boxX + boxW - 4, boxY + 18);
  ctx.lineTo(shaftX, boxY + 18);
  ctx.moveTo(boxX + boxW - 4, boxY + boxH - 18);
  ctx.lineTo(shaftX, boxY + boxH - 18);
  ctx.stroke();

  ctx.fillStyle = '#cbd6e2';
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.roundRect(shaftX - 5, railTop, 10, railBottom - railTop, 4);
  ctx.fill();
  ctx.stroke();

  // Inner dark vertical slide slot
  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.roundRect(shaftX - 2, railTop + 5, 4, railBottom - railTop - 10, 2);
  ctx.fill();

  // Brushed metal housing
  drawMetalCasing(ctx, boxX, boxY, boxW, boxH, ledActive);

  // Recessed mini frequency readout on driver casing
  const lcdX = boxX + 8;
  const lcdY = boxY + 26;
  const lcdW = boxW - 16;
  const lcdH = 22;
  ctx.fillStyle = '#0f1c2b';
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(lcdX, lcdY, lcdW, lcdH, 3);
  ctx.fill();
  ctx.stroke();

  ctx.font = `600 10px ${FONT_MONO}`;
  ctx.fillStyle = '#4ade80';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    `${freqHz.toFixed(freqDecimals)} Hz`,
    lcdX + lcdW / 2,
    lcdY + lcdH / 2 + 0.5
  );

  // Small decorative machined dial on lower casing
  ctx.fillStyle = '#475569';
  ctx.beginPath();
  ctx.arc(boxX + boxW / 2, boxY + 84, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  const dialPhase = (driveY - centerY) / Math.max(1, maxStroke);
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(boxX + boxW / 2, boxY + 84);
  ctx.lineTo(
    boxX + boxW / 2 + 9 * Math.cos(dialPhase * 1.1),
    boxY + 84 + 9 * Math.sin(dialPhase * 1.1)
  );
  ctx.stroke();

  ctx.font = '600 8.5px "Be Vietnam Pro", sans-serif';
  ctx.fillStyle = '#334155';
  ctx.textAlign = 'center';
  ctx.fillText('NGUỒN RUNG', boxX + boxW / 2, boxY + boxH - 14);

  // Articulated metallic pushrod linking casing output crank (centerY) to vertical guide collar (driveY)
  const crankX = boxX + boxW - 2;
  const clampedStartY = Math.max(boxY + 22, Math.min(boxY + boxH - 22, driveY));
  strokeShadedTube(
    ctx,
    () => {
      ctx.moveTo(crankX, clampedStartY);
      ctx.lineTo(shaftX, driveY);
    },
    5.6,
    '#cbd5e1',
    '#334155'
  );

  // Metallic vertical piston shaft collar at x = 0
  ctx.fillStyle = '#475569';
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(shaftX - 6.5, driveY - 6.5, 13, 13, 3);
  ctx.fill();
  ctx.stroke();

  drawSphere(ctx, '#cbd5e1', 4.2, shaftX, driveY);
  ctx.restore();
}

/**
 * Mode 1: Tactile Transverse Wave ("Sóng ngang")
 */
export function renderTransverseScene(
  ctx: CanvasRenderingContext2D,
  size: CanvasSize,
  t: number,
  params: TravelingWaveParams,
  options: TransverseRenderOptions
): void {
  const { width, height } = size;
  const isDark = options.isDark ?? isCanvasDarkMode();
  const theme = getCanvasTheme(isDark);
  drawWavesGrid(ctx, width, height, isDark);

  const stageTop = 76;
  const stageBottom = height - 74;
  const usableH = Math.max(180, stageBottom - stageTop);
  const centerY = stageTop + usableH * 0.53;

  const driverBoxX = 24;
  const leftX = 122;
  const rightX = width - 42;
  const spanPx = Math.max(240, rightX - leftX);
  const domainCm = 200;
  const pxPerCmX = spanPx / domainCm;

  const maxAmpPx = Math.min(usableH * 0.34, 150);
  const pxPerCmY = maxAmpPx / 12;
  const ampPx = params.amplitudeCm * pxPerCmY;

  const xToPx = (xCm: number) => leftX + xCm * pxPerCmX;
  const uToPy = (uCm: number) => centerY - uCm * pxPerCmY;

  // Equilibrium axis and ±A limit hairlines
  ctx.save();
  ctx.strokeStyle = 'rgba(100, 116, 139, 0.48)';
  ctx.lineWidth = 1.1;
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.moveTo(leftX, Math.round(centerY) + 0.5);
  ctx.lineTo(rightX, Math.round(centerY) + 0.5);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
  ctx.setLineDash([2, 4]);
  ctx.beginPath();
  ctx.moveTo(leftX, Math.round(centerY - ampPx) + 0.5);
  ctx.lineTo(rightX, Math.round(centerY - ampPx) + 0.5);
  ctx.moveTo(leftX, Math.round(centerY + ampPx) + 0.5);
  ctx.lineTo(rightX, Math.round(centerY + ampPx) + 0.5);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // Horizontal distance ruler along bottom
  const rulerY = centerY + maxAmpPx + 30;
  ctx.save();
  ctx.strokeStyle = theme.axis;
  ctx.fillStyle = theme.muted;
  ctx.lineWidth = 1;
  ctx.font = `400 10.5px ${FONT_MONO}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.beginPath();
  ctx.moveTo(leftX, Math.round(rulerY) + 0.5);
  ctx.lineTo(rightX, Math.round(rulerY) + 0.5);
  for (let xCm = 0; xCm <= domainCm; xCm += 25) {
    const px = Math.round(xToPx(xCm)) + 0.5;
    const isMajor = xCm % 50 === 0;
    ctx.moveTo(px, rulerY - (isMajor ? 4 : 2));
    ctx.lineTo(px, rulerY + (isMajor ? 4 : 2));
    if (isMajor) {
      ctx.fillText(`${xCm} cm`, px, rulerY + 6);
    }
  }
  ctx.stroke();

  // Wave propagation direction indicator (top-right)
  const dirY = centerY - maxAmpPx - 28;
  drawVelocityArrow(ctx, rightX - 66, dirY, rightX - 12, dirY, theme.muted, 1.7);
  drawHaloLabel(ctx, 'Chiều truyền sóng', rightX - 74, dirY, {
    size: 11,
    color: theme.inkSoft,
    halo: theme.halo,
    align: 'right',
  });
  ctx.restore();

  // Tracked red bead & secondary reference beads
  const trackedXCm = 60;
  const secondaryTrackedCm = [110, 150];
  const beadStepCm = 10;

  // Equilibrium dashed rings & vertical oscillation traces
  ctx.save();
  if (options.particlesOnly) {
    // High-impact teacher mode: show faint dashed equilibrium rings & vertical guide hairlines at EVERY rest position
    for (let xCm = beadStepCm; xCm <= domainCm - beadStepCm; xCm += beadStepCm) {
      const gx = xToPx(xCm);
      const isRed = xCm === trackedXCm;
      ctx.strokeStyle = isRed
        ? 'rgba(217, 45, 32, 0.34)'
        : 'rgba(100, 116, 139, 0.24)';
      ctx.lineWidth = isRed ? 1.3 : 0.9;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(gx, centerY - ampPx);
      ctx.lineTo(gx, centerY + ampPx);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(gx, centerY, isRed ? 7.2 : 5.2, 0, Math.PI * 2);
      ctx.strokeStyle = isRed
        ? 'rgba(217, 45, 32, 0.55)'
        : 'rgba(28, 126, 214, 0.42)';
      ctx.stroke();
    }
    ctx.setLineDash([]);
  } else {
    // Always show faint equilibrium ring + subtle vertical oscillation trace on the primary red tracked bead
    const redGx = xToPx(trackedXCm);
    ctx.strokeStyle = 'rgba(217, 45, 32, 0.38)';
    ctx.lineWidth = 1.35;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(redGx, centerY - ampPx);
    ctx.lineTo(redGx, centerY + ampPx);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(redGx, centerY, 7.2, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(217, 45, 32, 0.55)';
    ctx.stroke();

    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(redGx - 6, centerY - ampPx);
    ctx.lineTo(redGx + 6, centerY - ampPx);
    ctx.moveTo(redGx - 6, centerY + ampPx);
    ctx.lineTo(redGx + 6, centerY + ampPx);
    ctx.stroke();

    if (options.showTrajectory) {
      for (const xCm of secondaryTrackedCm) {
        const gx = xToPx(xCm);
        ctx.strokeStyle = 'rgba(217, 119, 6, 0.45)';
        ctx.lineWidth = 1.15;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(gx, centerY - ampPx);
        ctx.lineTo(gx, centerY + ampPx);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.moveTo(gx - 5, centerY - ampPx);
        ctx.lineTo(gx + 5, centerY - ampPx);
        ctx.moveTo(gx - 5, centerY + ampPx);
        ctx.lineTo(gx + 5, centerY + ampPx);
        ctx.stroke();
      }
    }
  }
  ctx.restore();

  // Shaded 3-layer rope cord (hidden when "Chỉ phần tử" is toggled ON)
  if (!options.particlesOnly) {
    const segments = 220;
    strokeShadedTube(
      ctx,
      () => {
        for (let i = 0; i <= segments; i++) {
          const xCm = (domainCm * i) / segments;
          const { u } = evaluateTransverseWave(xCm, t, params);
          const px = xToPx(xCm);
          const py = uToPy(u);
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
      },
      6.4,
      '#4e8fd8',
      '#1e3a5f'
    );
  }

  // Left brushed-metal mechanical oscillator driver
  const sourceSample = evaluateTransverseWave(0, t, params);
  drawVerticalDriverUnit(
    ctx,
    driverBoxX,
    centerY,
    leftX,
    uToPy(sourceSample.u),
    maxAmpPx,
    params.frequencyHz,
    true
  );

  // 3D shaded sphere beads oscillating strictly vertically in place
  const vMax = Math.max(1e-3, Math.PI * 2 * params.frequencyHz * params.amplitudeCm);
  for (let xCm = beadStepCm; xCm <= domainCm - beadStepCm; xCm += beadStepCm) {
    const sample = evaluateTransverseWave(xCm, t, params);
    const px = xToPx(xCm);
    const py = uToPy(sample.u);
    const isRed = xCm === trackedXCm;
    const isRef = secondaryTrackedCm.includes(xCm);

    drawSphere(
      ctx,
      isRed ? PALETTE.red : isRef && options.showTrajectory ? PALETTE.amber : PALETTE.blue,
      isRed ? 7.4 : 5.4,
      px,
      py
    );

    if (options.showVelocityArrows && (isRed || isRef)) {
      const arrowLen = (sample.vy / vMax) * Math.min(64, maxAmpPx * 0.56);
      drawVelocityArrow(
        ctx,
        px + (isRed ? 12 : 10),
        py,
        px + (isRed ? 12 : 10),
        py - arrowLen,
        PALETTE.red,
        2.1
      );
    }
  }

  // Clean halo label beneath tracked red bead
  drawHaloLabel(ctx, 'Phần tử theo dõi', xToPx(trackedXCm), centerY + maxAmpPx + 14, {
    size: 11,
    color: theme.red,
    halo: theme.halo,
  });

  // Optional wavelength λ dimension bracket spanning two adjacent crests
  if (options.showWavelength) {
    const lambda = wavelengthCm(params.speedCmS, params.frequencyHz);
    if (lambda > 8 && lambda <= domainCm - 12) {
      let c1 = findFirstCrestCm(t, params, 10);
      let c2 = c1 + lambda;
      if (c2 > domainCm - 6 && c1 - lambda >= 4) {
        c2 = c1;
        c1 = c1 - lambda;
      }
      if (c1 >= 2 && c2 <= domainCm - 2) {
        const x1 = xToPx(c1);
        const x2 = xToPx(c2);
        const crestY = centerY - ampPx;
        const bracketY = centerY - maxAmpPx - 14;

        ctx.save();
        ctx.strokeStyle = theme.green;
        ctx.lineWidth = 1.2;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.moveTo(x1, crestY);
        ctx.lineTo(x1, bracketY - 4);
        ctx.moveTo(x2, crestY);
        ctx.lineTo(x2, bracketY - 4);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();

        drawWavelengthBracket(
          ctx,
          x1,
          bracketY,
          x2,
          `λ = ${lambda.toFixed(1)} cm`,
          theme.green,
          theme.halo
        );
      }
    }
  }
}

// Deterministic pseudo-random helper for consistent air molecule layout
function seededUnit(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

/** Brushed-metal horizontal mechanical oscillator box with sliding piston shaft. */
function drawHorizontalDriverUnit(
  ctx: CanvasRenderingContext2D,
  boxX: number,
  centerY: number,
  pistonX: number,
  freqHz: number
): void {
  const boxW = 92;
  const boxH = 74;
  const boxY = centerY - boxH / 2;

  ctx.save();
  // Horizontal sliding piston shaft from casing right wall to piston plate
  strokeShadedTube(
    ctx,
    () => {
      ctx.moveTo(boxX + boxW - 4, centerY);
      ctx.lineTo(pistonX - 3, centerY);
    },
    7.5,
    '#cbd5e1',
    '#334155'
  );

  // Brushed metallic casing (rotated horizontal oscillator)
  drawMetalCasing(ctx, boxX, boxY, boxW, boxH, true);

  // Mini LCD display
  const lcdX = boxX + 10;
  const lcdY = boxY + 14;
  const lcdW = 58;
  const lcdH = 22;
  ctx.fillStyle = '#0f1c2b';
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(lcdX, lcdY, lcdW, lcdH, 3);
  ctx.fill();
  ctx.stroke();

  ctx.font = `600 10.5px ${FONT_MONO}`;
  ctx.fillStyle = '#4ade80';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${freqHz.toFixed(1)} Hz`, lcdX + lcdW / 2, lcdY + lcdH / 2 + 0.5);

  ctx.font = '600 8.5px "Be Vietnam Pro", sans-serif';
  ctx.fillStyle = '#334155';
  ctx.textAlign = 'center';
  ctx.fillText('NGUỒN RUNG', boxX + boxW / 2, boxY + boxH - 13);

  // Brushed piston pusher plate
  const plateGrad = ctx.createLinearGradient(pistonX - 5, centerY - 26, pistonX + 4, centerY - 26);
  plateGrad.addColorStop(0, '#94a3b8');
  plateGrad.addColorStop(0.5, '#e2e8f0');
  plateGrad.addColorStop(1, '#475569');
  ctx.fillStyle = plateGrad;
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.roundRect(pistonX - 5, centerY - 28, 9, 56, 2.5);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/** Brushed-metal end anchor block for longitudinal spring chain. */
function drawRightAnchorBlock(
  ctx: CanvasRenderingContext2D,
  x: number,
  centerY: number,
  halfH: number
): void {
  ctx.save();
  const grad = ctx.createLinearGradient(x, centerY - halfH, x + 16, centerY - halfH);
  grad.addColorStop(0, '#eef3f8');
  grad.addColorStop(0.5, '#cbd6e2');
  grad.addColorStop(1, '#94a6ba');
  ctx.fillStyle = grad;
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.roundRect(x, centerY - halfH, 16, halfH * 2, 3);
  ctx.fill();
  ctx.stroke();

  for (const sy of [centerY - halfH + 10, centerY + halfH - 10]) {
    ctx.fillStyle = '#64748b';
    ctx.beginPath();
    ctx.arc(x + 8, sy, 2.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Mode 2: Tactile Longitudinal Wave ("Sóng dọc")
 * Horizontal oscillator driver -> metallic coil springs linking 3D sphere beads + switchable air layer.
 */
export function renderLongitudinalScene(
  ctx: CanvasRenderingContext2D,
  size: CanvasSize,
  t: number,
  params: TravelingWaveParams,
  options: LongitudinalRenderOptions
): void {
  const { width, height } = size;
  const isDark = options.isDark ?? isCanvasDarkMode();
  const theme = getCanvasTheme(isDark);
  drawWavesGrid(ctx, width, height, isDark);

  const stageTop = 82;
  const stageBottom = height - 76;
  const usableH = Math.max(200, stageBottom - stageTop);

  const driverBoxX = 18;
  const leftX = 158;
  const rightX = width - 48;
  const spanPx = Math.max(240, rightX - leftX);
  const domainCm = 160;
  const pxPerCm = spanPx / domainCm;
  const xToPx = (xCm: number) => leftX + xCm * pxPerCm;

  const chainY = options.showAirLayer
    ? stageTop + usableH * 0.30
    : stageTop + usableH * 0.49;

  const airTop = stageTop + usableH * 0.56;
  const airHeight = Math.min(138, usableH * 0.32);
  const airBottom = airTop + airHeight;

  const showZoneGuides = options.showZones || options.isPaused;

  // Compression / Rarefaction subtle shading bands + box-free halo labels
  if (showZoneGuides) {
    const zones = findLongitudinalZones(t, params, 8, domainCm - 8);
    const bandTop = chainY - 46;
    const bandBottom = options.showAirLayer ? airBottom + 6 : chainY + 46;
    const lambda = wavelengthCm(params.speedCmS, params.frequencyHz);
    const bandHalfW = Math.min(34, Math.max(15, lambda * pxPerCm * 0.14));

    ctx.save();
    for (const cxCm of zones.compressionsCm) {
      const px = xToPx(cxCm);
      ctx.fillStyle = 'rgba(217, 45, 32, 0.08)';
      ctx.fillRect(px - bandHalfW, bandTop, bandHalfW * 2, bandBottom - bandTop);
      ctx.strokeStyle = 'rgba(217, 45, 32, 0.30)';
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(px, bandTop);
      ctx.lineTo(px, bandBottom);
      ctx.stroke();
      ctx.setLineDash([]);
      drawHaloLabel(ctx, 'Nén', px, bandTop - 10, {
        size: 11.5,
        color: theme.red,
        halo: theme.halo,
      });
    }

    for (const rxCm of zones.rarefactionsCm) {
      const px = xToPx(rxCm);
      ctx.fillStyle = isDark
        ? 'rgba(96, 165, 250, 0.11)'
        : 'rgba(28, 126, 214, 0.07)';
      ctx.fillRect(px - bandHalfW, bandTop, bandHalfW * 2, bandBottom - bandTop);
      ctx.strokeStyle = isDark
        ? 'rgba(96, 165, 250, 0.36)'
        : 'rgba(28, 126, 214, 0.28)';
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(px, bandTop);
      ctx.lineTo(px, bandBottom);
      ctx.stroke();
      ctx.setLineDash([]);
      drawHaloLabel(ctx, 'Dãn', px, bandTop - 10, {
        size: 11.5,
        color: theme.blue,
        halo: theme.halo,
      });
    }
    ctx.restore();
  }

  // Horizontal brushed guide rail below spring-bead chain
  ctx.save();
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(leftX - 20, chainY + 26);
  ctx.lineTo(rightX + 4, chainY + 26);
  ctx.stroke();
  ctx.restore();

  // Compute bead chain positions (17 nodes -> 16 connecting metallic coil springs)
  const numBeads = 16;
  const trackedIdx = 6;
  const pistonState = evaluateLongitudinalParticle(0, t, params);
  const pistonPx = xToPx(pistonState.x);

  const beadX: number[] = [];
  for (let i = 0; i <= numBeads; i++) {
    const x0 = (domainCm * i) / numBeads;
    if (i === numBeads) {
      beadX.push(rightX);
    } else {
      const p = evaluateLongitudinalParticle(x0, t, params);
      beadX.push(xToPx(p.x));
    }
  }

  // Draw realistic metallic coil springs between consecutive 3D beads
  for (let i = 0; i < numBeads; i++) {
    const xA = i === 0 ? pistonPx + 4 : beadX[i] + 7;
    const xB = i === numBeads - 1 ? rightX : beadX[i + 1] - 7;
    if (xB - xA > 12) {
      drawMetallicSpring(ctx, xA, chainY, xB, chainY, 5, 11);
    } else {
      strokeShadedTube(
        ctx,
        () => {
          ctx.moveTo(xA, chainY);
          ctx.lineTo(xB, chainY);
        },
        4.5,
        '#94a3b8',
        '#334155'
      );
    }
  }

  // Left horizontal mechanical oscillator box & right fixed brushed anchor block
  drawHorizontalDriverUnit(ctx, driverBoxX, chainY, pistonPx, params.frequencyHz);
  drawRightAnchorBlock(ctx, rightX, chainY, 30);

  // Horizontal equilibrium ring & back-and-forth oscillation trace for the red tracked bead
  const trackedX0 = (domainCm * trackedIdx) / numBeads;
  const trackedEqPx = xToPx(trackedX0);
  const maxSafeAmpCm = Math.min(
    params.amplitudeCm,
    0.72 / Math.max(1e-4, (Math.PI * 2 * params.frequencyHz) / params.speedCmS)
  );
  const traceHalfPx = maxSafeAmpCm * pxPerCm;

  ctx.save();
  ctx.strokeStyle = 'rgba(217, 45, 32, 0.48)';
  ctx.lineWidth = 1.4;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.arc(trackedEqPx, chainY, 9.5, 0, Math.PI * 2);
  ctx.stroke();

  // Horizontal back-and-forth trace bar beneath the red bead
  const traceY = chainY + 33;
  ctx.beginPath();
  ctx.moveTo(trackedEqPx - traceHalfPx, traceY);
  ctx.lineTo(trackedEqPx + traceHalfPx, traceY);
  ctx.stroke();
  ctx.setLineDash([]);

  // End stops & active displacement segment
  ctx.beginPath();
  ctx.moveTo(trackedEqPx - traceHalfPx, traceY - 4);
  ctx.lineTo(trackedEqPx - traceHalfPx, traceY + 4);
  ctx.moveTo(trackedEqPx + traceHalfPx, traceY - 4);
  ctx.lineTo(trackedEqPx + traceHalfPx, traceY + 4);
  ctx.moveTo(trackedEqPx, traceY - 3);
  ctx.lineTo(trackedEqPx, traceY + 3);
  ctx.stroke();

  ctx.strokeStyle = PALETTE.red;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(trackedEqPx, traceY);
  ctx.lineTo(beadX[trackedIdx], traceY);
  ctx.stroke();
  ctx.restore();

  // Draw 3D shaded sphere beads (1..numBeads-1)
  for (let i = 1; i < numBeads; i++) {
    const isTracked = i === trackedIdx;
    drawSphere(
      ctx,
      isTracked ? PALETTE.red : PALETTE.blue,
      isTracked ? 9.5 : 7.5,
      beadX[i],
      chainY
    );
  }

  // Optional Air-Particle Longitudinal Chamber Layer
  if (options.showAirLayer) {
    ctx.save();
    // Recessed glass/acrylic chamber casing
    ctx.fillStyle = isDark ? 'rgba(25, 30, 41, 0.88)' : 'rgba(255, 255, 255, 0.82)';
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.roundRect(leftX - 8, airTop, spanPx + 14, airHeight, 5);
    ctx.fill();
    ctx.stroke();

    // Clip interior air molecules
    ctx.beginPath();
    ctx.rect(leftX - 7, airTop + 1, spanPx + 12, airHeight - 2);
    ctx.clip();

    const cols = 34;
    const rows = 5;
    const trackedAirCol = Math.round((cols * trackedIdx) / numBeads);
    const airDotColor = isDark ? '#94a3b8' : '#475569';

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c <= cols; c++) {
        const seed = r * 101 + c * 17 + 3;
        const x0 = (domainCm * (c + (seededUnit(seed) - 0.5) * 0.25)) / cols;
        const baseY =
          airTop +
          15 +
          ((airHeight - 30) * (r + (seededUnit(seed + 7) - 0.5) * 0.32)) /
            Math.max(1, rows - 1);

        const isRefDot = r === 2 && c === trackedAirCol;
        const evalX0 = isRefDot ? trackedX0 : x0;
        const p = evaluateLongitudinalParticle(evalX0, t, params);
        const px = xToPx(p.x);
        const py = isRefDot ? airTop + airHeight * 0.5 : baseY;

        if (isRefDot) {
          ctx.strokeStyle = 'rgba(217, 45, 32, 0.45)';
          ctx.lineWidth = 1.1;
          ctx.setLineDash([3, 2]);
          ctx.beginPath();
          ctx.moveTo(trackedEqPx - traceHalfPx, py);
          ctx.lineTo(trackedEqPx + traceHalfPx, py);
          ctx.stroke();
          ctx.setLineDash([]);
          drawSphere(ctx, PALETTE.red, 5.2, px, py);
        } else {
          drawSphere(ctx, airDotColor, 2.8, px, py);
        }
      }
    }
    ctx.restore();

    drawHaloLabel(ctx, 'Lò xo & Bi kim loại', leftX + 2, chainY - 34, {
      size: 11,
      color: theme.inkSoft,
      halo: theme.halo,
      align: 'left',
    });
    drawHaloLabel(ctx, 'Hạt không khí', leftX - 4, airTop - 11, {
      size: 11,
      color: theme.inkSoft,
      halo: theme.halo,
      align: 'left',
    });
  }
}
