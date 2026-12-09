import {
  DEG_TO_RAD,
  RAD_TO_DEG,
  type PendulumParams,
  type PendulumSample,
} from '../../physics/oscillation.physics';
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
import type { CanvasSize } from '../../types/lab.types';
import {
  drawBrushedCeilingBracket,
  drawEngineeringGrid,
} from './harmonic.renderer';

export interface PendulumHistoryPoint {
  t: number;
  alphaDeg: number;
  sCm: number;
  vMs: number;
}

export interface PendulumRenderOptions {
  showVectors: boolean;
  showGraph: boolean;
  showEnergy: boolean;
  isDark?: boolean;
}

export interface PendulumInteractionState {
  isHovered: boolean;
  isDragging: boolean;
  showGhostHint: boolean;
  hoverCanvasPos: { x: number; y: number } | null;
}

export interface PendulumGeometry {
  bracketTopY: number;
  pivotX: number;
  pivotY: number;
  maxLenPx: number;
  stringLenPx: number;
  bobX: number;
  bobY: number;
  bobRadius: number;
  graphX: number;
  graphW: number;
  graphTop: number;
  graphH: number;
  graphCenterY: number;
  energyX: number;
  energyW: number;
}

const FONT_MONO = '"JetBrains Mono", ui-monospace, monospace';
const FONT_UI = '"Be Vietnam Pro", system-ui, sans-serif';

const MIN_LENGTH_M = 0.4;
const MAX_LENGTH_M = 2.0;
const MIN_MASS_KG = 0.1;
const MAX_MASS_KG = 1.0;

/** Subtle cube-root bob radius scaling (12.5 px at 100 g -> 22.5 px at 1000 g). */
export function getPendulumBobRadius(massKg: number): number {
  const clamped = Math.max(MIN_MASS_KG, Math.min(MAX_MASS_KG, massKg));
  const cbrtMin = Math.cbrt(MIN_MASS_KG);
  const cbrtMax = Math.cbrt(MAX_MASS_KG);
  const frac = (Math.cbrt(clamped) - cbrtMin) / (cbrtMax - cbrtMin);
  return 12.5 + frac * 10;
}

export function getPendulumGeometry(
  size: CanvasSize,
  params: PendulumParams,
  thetaRad: number,
  options: PendulumRenderOptions
): PendulumGeometry {
  const { width: w, height: h } = size;
  const topMargin = 54;
  const bottomMargin = 72;
  const availH = Math.max(220, h - topMargin - bottomMargin);
  const rightPad = 20;

  const energyW = options.showEnergy ? Math.min(156, Math.max(146, w * 0.145)) : 0;
  const energyX = w - rightPad - energyW;

  let leftZoneRight: number;
  let graphX = 0;
  let graphW = 0;

  if (options.showGraph) {
    // Left ~50% for pendulum, right ~48% for graph + energy
    leftZoneRight = Math.max(300, w * 0.49);
    graphX = leftZoneRight + 32;
    const graphRightEdge = options.showEnergy ? energyX - 14 : w - rightPad;
    graphW = Math.max(180, graphRightEdge - graphX);
  } else if (options.showEnergy) {
    leftZoneRight = energyX - 24;
  } else {
    leftZoneRight = w;
  }

  const pivotX = leftZoneRight * 0.5;
  const bracketTopY = topMargin + 18;
  const pivotY = bracketTopY + 22;

  // Keep maximum 45-deg swing cleanly inside the left stage + vertical margin
  const safeHalfW = Math.max(110, pivotX - 38);
  const maxLenByWidth = safeHalfW / Math.SQRT1_2;
  const maxLenByHeight = Math.max(150, h - bottomMargin - pivotY - 78);
  const maxLenPx = Math.min(maxLenByHeight, maxLenByWidth, 310);

  const lengthFrac = Math.max(
    0,
    Math.min(1, (params.lengthM - MIN_LENGTH_M) / (MAX_LENGTH_M - MIN_LENGTH_M))
  );
  const stringLenPx = maxLenPx * (0.46 + 0.54 * lengthFrac);
  const bobRadius = getPendulumBobRadius(params.massKg);

  const bobX = pivotX + stringLenPx * Math.sin(thetaRad);
  const bobY = pivotY + stringLenPx * Math.cos(thetaRad);

  const graphTop = topMargin + 26;
  const graphH = Math.min(390, Math.max(230, availH - 52));
  const graphCenterY = graphTop + graphH * 0.5;

  return {
    bracketTopY,
    pivotX,
    pivotY,
    maxLenPx,
    stringLenPx,
    bobX,
    bobY,
    bobRadius,
    graphX,
    graphW,
    graphTop,
    graphH,
    graphCenterY,
    energyX,
    energyW,
  };
}

function drawDirectionalArrow(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  label: string,
  labelOffset: { dx: number; dy: number }
): void {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 7) return;

  const angle = Math.atan2(dy, dx);
  const headLen = Math.min(9.5, len * 0.42);

  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';

  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(
    x2 - Math.cos(angle) * (headLen * 0.55),
    y2 - Math.sin(angle) * (headLen * 0.55)
  );
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(
    x2 - headLen * Math.cos(angle - Math.PI / 6),
    y2 - headLen * Math.sin(angle - Math.PI / 6)
  );
  ctx.lineTo(
    x2 - headLen * Math.cos(angle + Math.PI / 6),
    y2 - headLen * Math.sin(angle + Math.PI / 6)
  );
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  if (label) {
    drawHaloLabel(ctx, label, x2 + labelOffset.dx, y2 + labelOffset.dy, {
      size: 12.5,
      color,
    });
  }
}

function drawProtractor(
  ctx: CanvasRenderingContext2D,
  pivotX: number,
  pivotY: number,
  stringLenPx: number,
  thetaRad: number,
  theme: CanvasTheme
): void {
  const arcR = Math.min(98, Math.max(62, stringLenPx * 0.44));
  const maxRad = 45 * DEG_TO_RAD;
  const smallRad = 10 * DEG_TO_RAD;

  ctx.save();

  // Subtle highlight arc for the ±10° small-angle harmonic zone
  ctx.beginPath();
  ctx.arc(pivotX, pivotY, arcR - 5, Math.PI / 2 - smallRad, Math.PI / 2 + smallRad);
  ctx.strokeStyle = 'rgba(28, 126, 214, 0.17)';
  ctx.lineWidth = 10;
  ctx.stroke();

  // Small-angle boundary radial ticks at ±10°
  ctx.strokeStyle = 'rgba(28, 126, 214, 0.48)';
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 3]);
  for (const sign of [-1, 1]) {
    const a = sign * smallRad;
    ctx.beginPath();
    ctx.moveTo(pivotX + (arcR - 14) * Math.sin(a), pivotY + (arcR - 14) * Math.cos(a));
    ctx.lineTo(pivotX + (arcR + 3) * Math.sin(a), pivotY + (arcR + 3) * Math.cos(a));
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // Dynamic swept angle sector from 0° to current theta
  if (Math.abs(thetaRad) > 0.015) {
    const isSmallAngle = Math.abs(thetaRad * RAD_TO_DEG) <= 10.5;
    const startA = Math.min(Math.PI / 2, Math.PI / 2 - thetaRad);
    const endA = Math.max(Math.PI / 2, Math.PI / 2 - thetaRad);

    ctx.beginPath();
    ctx.moveTo(pivotX, pivotY);
    ctx.arc(pivotX, pivotY, arcR * 0.62, startA, endA);
    ctx.closePath();
    ctx.fillStyle = isSmallAngle
      ? 'rgba(28, 126, 214, 0.12)'
      : 'rgba(217, 119, 6, 0.13)';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(pivotX, pivotY, arcR * 0.62, startA, endA);
    ctx.strokeStyle = isSmallAngle ? PALETTE.blue : PALETTE.amber;
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }

  // Main protractor scale rim (-45° .. +45°)
  ctx.beginPath();
  ctx.arc(pivotX, pivotY, arcR, Math.PI / 2 - maxRad, Math.PI / 2 + maxRad);
  ctx.strokeStyle = theme.axis;
  ctx.lineWidth = 1.3;
  ctx.stroke();

  // Inner concentric hairline
  ctx.beginPath();
  ctx.arc(pivotX, pivotY, arcR - 10, Math.PI / 2 - maxRad, Math.PI / 2 + maxRad);
  ctx.strokeStyle = theme.isDark
    ? 'rgba(148, 163, 184, 0.25)'
    : 'rgba(100, 116, 139, 0.3)';
  ctx.lineWidth = 0.9;
  ctx.stroke();

  // Crisp tick marks every 5°, labeled at ±15°, ±30°, ±45°, 0°
  for (let deg = -45; deg <= 45; deg += 5) {
    const rad = deg * DEG_TO_RAD;
    const isMajor = deg % 15 === 0;
    const tickIn = isMajor ? arcR - 10 : arcR - 5.5;
    const sx = Math.sin(rad);
    const cy = Math.cos(rad);

    ctx.beginPath();
    ctx.moveTo(pivotX + tickIn * sx, pivotY + tickIn * cy);
    ctx.lineTo(pivotX + arcR * sx, pivotY + arcR * cy);
    ctx.strokeStyle = deg === 0 ? theme.inkSoft : isMajor ? theme.muted : theme.axis;
    ctx.lineWidth = isMajor ? 1.3 : 0.9;
    ctx.stroke();

    if (isMajor && deg !== 0) {
      const labelR = arcR + 14;
      const lbl = deg > 0 ? `+${deg}°` : `−${Math.abs(deg)}°`;
      drawHaloLabel(ctx, lbl, pivotX + labelR * sx, pivotY + labelR * cy, {
        size: 9.5,
        color: theme.muted,
        halo: theme.halo,
        mono: true,
      });
    }
  }

  // Subtle ±10° zone caption on the right boundary
  drawHaloLabel(ctx, '0°', pivotX, pivotY + arcR + 14, {
    size: 9.5,
    color: theme.inkSoft,
    halo: theme.halo,
    mono: true,
  });

  ctx.restore();
}

function drawTrajectoryAndTrail(
  ctx: CanvasRenderingContext2D,
  geom: PendulumGeometry,
  maxAngleRad: number,
  history: PendulumHistoryPoint[]
): void {
  const { pivotX, pivotY, stringLenPx } = geom;
  const clampedMax = Math.max(0.03, Math.min(45 * DEG_TO_RAD, maxAngleRad));

  ctx.save();
  // Faint circular trajectory arc between turning points
  ctx.beginPath();
  ctx.arc(
    pivotX,
    pivotY,
    stringLenPx,
    Math.PI / 2 - clampedMax,
    Math.PI / 2 + clampedMax
  );
  ctx.strokeStyle = 'rgba(100, 116, 139, 0.34)';
  ctx.lineWidth = 1.3;
  ctx.setLineDash([4, 4]);
  ctx.stroke();
  ctx.setLineDash([]);

  // Small end-stop tick marks at ±alpha_max
  for (const sign of [-1, 1]) {
    const a = sign * clampedMax;
    const sx = Math.sin(a);
    const cy = Math.cos(a);
    ctx.beginPath();
    ctx.moveTo(pivotX + (stringLenPx - 6) * sx, pivotY + (stringLenPx - 6) * cy);
    ctx.lineTo(pivotX + (stringLenPx + 6) * sx, pivotY + (stringLenPx + 6) * cy);
    ctx.strokeStyle = 'rgba(100, 116, 139, 0.55)';
    ctx.lineWidth = 1.3;
    ctx.stroke();
  }

  // Smooth fading wake trail behind the bob
  const trailCount = Math.min(26, history.length);
  if (trailCount >= 2) {
    const startIdx = history.length - trailCount;
    for (let i = startIdx + 1; i < history.length; i++) {
      const p0 = history[i - 1];
      const p1 = history[i];
      const frac = (i - startIdx) / (trailCount - 1);
      const a0 = p0.alphaDeg * DEG_TO_RAD;
      const a1 = p1.alphaDeg * DEG_TO_RAD;

      ctx.beginPath();
      ctx.moveTo(pivotX + stringLenPx * Math.sin(a0), pivotY + stringLenPx * Math.cos(a0));
      ctx.lineTo(pivotX + stringLenPx * Math.sin(a1), pivotY + stringLenPx * Math.cos(a1));
      ctx.strokeStyle = `rgba(28, 126, 214, ${(frac * frac * 0.45).toFixed(3)})`;
      ctx.lineWidth = 1.2 + frac * 2.8;
      ctx.lineCap = 'round';
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawForceVectors(
  ctx: CanvasRenderingContext2D,
  geom: PendulumGeometry,
  sample: PendulumSample,
  theme: CanvasTheme
): void {
  const { bobX, bobY, stringLenPx } = geom;
  const pLen = Math.min(76, Math.max(54, stringLenPx * 0.34));
  const safeWeight = Math.max(1e-4, sample.weightN);
  const sinT = Math.sin(sample.theta);
  const cosT = Math.cos(sample.theta);

  // 1. Gravity P (straight down, high-contrast ink)
  drawDirectionalArrow(ctx, bobX, bobY, bobX, bobY + pLen, theme.ink, 'P', {
    dx: 12,
    dy: -4,
  });

  // 2. String tension T (along string toward pivot, cobalt blue)
  const tLen = Math.min(pLen * 1.45, pLen * (sample.tensionN / safeWeight));
  const tx = bobX - tLen * sinT;
  const ty = bobY - tLen * cosT;
  // Offset label perpendicular to the string so it stays clear of the cord
  const tLabelSide = sample.theta >= 0 ? -14 : 14;
  drawDirectionalArrow(ctx, bobX, bobY, tx, ty, theme.blue, 'T', {
    dx: tLabelSide * cosT,
    dy: -tLabelSide * sinT,
  });

  // 3. Tangential restoring force Ft = -m g sin(theta) (vermilion red/orange)
  const ftRatio = Math.abs(sample.tangentialForceN) / safeWeight;
  const ftLen = pLen * ftRatio;
  if (ftLen >= 7) {
    const dir = sample.tangentialForceN >= 0 ? 1 : -1;
    // Unit tangent along +theta is (+cos(theta), -sin(theta))
    const ux = dir * cosT;
    const uy = -dir * sinT;
    const ftx = bobX + ftLen * ux;
    const fty = bobY + ftLen * uy;
    drawDirectionalArrow(ctx, bobX, bobY, ftx, fty, theme.red, 'Fₜ', {
      dx: ux * 13,
      dy: uy * 13 + 3,
    });
  }
}

function formatDegTick(val: number): string {
  if (Math.abs(val) < 0.05) return '0°';
  const sign = val > 0 ? '+' : '−';
  const abs = Math.abs(val);
  const rounded = Math.round(abs);
  if (Math.abs(abs - rounded) < 0.05) return `${sign}${rounded}°`;
  return `${sign}${abs.toFixed(1)}°`;
}

function formatSignedDeg(val: number): string {
  if (Math.abs(val) < 0.05) return '0.0°';
  return `${val > 0 ? '+' : '−'}${Math.abs(val).toFixed(1)}°`;
}

function interpolatePendulumHistory(
  history: PendulumHistoryPoint[],
  targetT: number
): { t: number; alphaDeg: number } | null {
  if (history.length === 0) return null;
  const oldest = history[0];
  const newest = history[history.length - 1];
  if (targetT < oldest.t - 0.05 || targetT > newest.t + 0.05) return null;
  if (history.length === 1 || targetT >= newest.t) {
    return { t: newest.t, alphaDeg: newest.alphaDeg };
  }
  if (targetT <= oldest.t) {
    return { t: oldest.t, alphaDeg: oldest.alphaDeg };
  }

  for (let i = history.length - 1; i >= 1; i--) {
    const p1 = history[i];
    const p0 = history[i - 1];
    if (p0.t <= targetT && targetT <= p1.t) {
      const span = p1.t - p0.t;
      const frac = span > 1e-6 ? (targetT - p0.t) / span : 0;
      return {
        t: targetT,
        alphaDeg: p0.alphaDeg + (p1.alphaDeg - p0.alphaDeg) * frac,
      };
    }
  }
  return null;
}

function drawPendulumGraph(
  ctx: CanvasRenderingContext2D,
  geom: PendulumGeometry,
  params: PendulumParams,
  sample: PendulumSample,
  history: PendulumHistoryPoint[],
  hoverCanvasPos: { x: number; y: number } | null,
  theme: CanvasTheme
): void {
  const { graphX, graphW, graphTop, graphH, graphCenterY } = geom;
  const timeSpan = 8.0;
  const plotSpanX = Math.max(40, graphW - 14);
  const nowT = sample.t;
  const mapX = (t: number) => graphX + ((nowT - t) / timeSpan) * plotSpanX + 2;

  const ampDeg = Math.max(
    5,
    params.initialAngleDeg,
    Math.ceil(sample.maxAngleRad * RAD_TO_DEG)
  );
  const halfPlotH = graphH * 0.5 - 24;
  const pxPerDeg = halfPlotH / ampDeg;

  ctx.save();
  // Clean matte drafting plot background
  ctx.fillStyle = theme.surface;
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(graphX, graphTop, graphW, graphH, 8);
  ctx.fill();
  ctx.stroke();

  // Horizontal angle gridlines & Y-axis ticks (+α₀, +α₀/2, 0°, −α₀/2, −α₀)
  for (const frac of [1, 0.5, 0, -0.5, -1]) {
    const yRef = graphCenterY - frac * halfPlotH;
    if (frac !== 0) {
      ctx.strokeStyle =
        Math.abs(frac) === 1
          ? theme.isDark
            ? 'rgba(148, 163, 184, 0.24)'
            : 'rgba(148, 163, 184, 0.38)'
          : theme.gridSubtle;
      ctx.lineWidth = 1;
      ctx.setLineDash(Math.abs(frac) === 1 ? [3, 3] : [2, 4]);
      ctx.beginPath();
      ctx.moveTo(graphX + 1, yRef);
      ctx.lineTo(graphX + graphW - 1, yRef);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.strokeStyle = theme.axis;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(graphX - 4, yRef);
    ctx.lineTo(graphX, yRef);
    ctx.stroke();

    drawHaloLabel(ctx, formatDegTick(frac * ampDeg), graphX - 7, yRef, {
      size: 9.8,
      color: frac === 0 ? theme.inkSoft : theme.muted,
      halo: theme.halo,
      mono: true,
      align: 'right',
    });
  }

  // Vertical time gridlines & X-axis ticks (0s .. −8s)
  const labelStepSec = graphW >= 320 ? 1 : 2;
  for (let sec = 0; sec <= 8; sec++) {
    const tx = graphX + (sec / timeSpan) * plotSpanX + 2;
    if (tx > graphX + graphW - 4) break;

    if (sec >= 1) {
      ctx.strokeStyle = theme.gridSubtle;
      ctx.lineWidth = 1;
      ctx.setLineDash([2, 4]);
      ctx.beginPath();
      ctx.moveTo(tx, graphTop + 1);
      ctx.lineTo(tx, graphTop + graphH - 1);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.strokeStyle = theme.axis;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(tx, graphCenterY - 2.5);
    ctx.lineTo(tx, graphCenterY + 2.5);
    ctx.moveTo(tx, graphTop + graphH);
    ctx.lineTo(tx, graphTop + graphH + 4);
    ctx.stroke();

    if (sec % labelStepSec === 0) {
      drawHaloLabel(
        ctx,
        sec === 0 ? '0s' : `−${sec}s`,
        tx,
        graphTop + graphH + 12,
        {
          size: 9.5,
          color: sec === 0 ? theme.inkSoft : theme.muted,
          halo: theme.halo,
          mono: true,
        }
      );
    }
  }

  // Center equilibrium time axis & vertical left axis
  ctx.strokeStyle = theme.axis;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(graphX, graphCenterY);
  ctx.lineTo(graphX + graphW, graphCenterY);
  ctx.moveTo(graphX, graphTop + 4);
  ctx.lineTo(graphX, graphTop + graphH - 4);
  ctx.stroke();

  drawHaloLabel(ctx, 'α (°)', graphX - 4, graphTop - 9, {
    size: 10,
    color: theme.inkSoft,
    halo: theme.halo,
    mono: true,
    align: 'right',
  });

  // Clipped waveform curve & hover crosshair
  ctx.save();
  ctx.beginPath();
  ctx.rect(graphX + 1, graphTop + 1, graphW - 2, graphH - 2);
  ctx.clip();

  ctx.beginPath();
  let started = false;
  for (let i = history.length - 1; i >= 0; i--) {
    const pt = history[i];
    if (nowT - pt.t > timeSpan + 0.15) break;
    const px = mapX(pt.t);
    const py = graphCenterY - pt.alphaDeg * pxPerDeg;
    if (!started) {
      ctx.moveTo(px, py);
      started = true;
    } else {
      ctx.lineTo(px, py);
    }
  }
  ctx.strokeStyle = theme.blue;
  ctx.lineWidth = 2.4;
  ctx.stroke();

  let hoverReadout: { text: string; x: number } | null = null;
  if (
    hoverCanvasPos &&
    hoverCanvasPos.x >= graphX + 2 &&
    hoverCanvasPos.x <= graphX + graphW - 10 &&
    hoverCanvasPos.y >= graphTop &&
    hoverCanvasPos.y <= graphTop + graphH
  ) {
    const hx = hoverCanvasPos.x;
    const dtAgo = ((hx - (graphX + 2)) / plotSpanX) * timeSpan;
    const hoverT = nowT - dtAgo;

    ctx.strokeStyle = theme.isDark
      ? 'rgba(148, 163, 184, 0.58)'
      : 'rgba(51, 65, 85, 0.58)';
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(hx, graphTop + 1);
    ctx.lineTo(hx, graphTop + graphH - 1);
    ctx.stroke();
    ctx.setLineDash([]);

    const interp = interpolatePendulumHistory(history, hoverT);
    if (interp) {
      const hy = graphCenterY - interp.alphaDeg * pxPerDeg;
      ctx.fillStyle = theme.blue;
      ctx.strokeStyle = theme.surface;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(hx, hy, 4.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      hoverReadout = {
        text: `t = ${interp.t.toFixed(2)} s | α = ${formatSignedDeg(interp.alphaDeg)}`,
        x: hx,
      };
    }
  }
  ctx.restore();

  // Live bead on left edge of plot
  drawSphere(
    ctx,
    PALETTE.blue,
    4.8,
    graphX + 2,
    graphCenterY - sample.alphaDeg * pxPerDeg
  );

  // Top-right curve legend
  drawHaloLabel(ctx, 'α(t)', graphX + graphW - 10, graphTop + 14, {
    size: 11,
    color: theme.blue,
    halo: theme.surface,
    align: 'right',
  });

  if (hoverReadout) {
    ctx.font = `600 10.5px ${FONT_MONO}`;
    const textW = ctx.measureText(hoverReadout.text).width;
    const halfW = textW * 0.5 + 6;
    const clampedX = Math.max(
      graphX + halfW,
      Math.min(graphX + graphW - halfW, hoverReadout.x)
    );
    drawHaloLabel(ctx, hoverReadout.text, clampedX, graphTop + 31, {
      size: 10.5,
      color: theme.ink,
      mono: true,
      halo: theme.surface,
    });
  }

  drawHaloLabel(ctx, 't (s)', graphX + graphW - 6, graphCenterY + 13, {
    size: 10.5,
    color: theme.inkSoft,
    halo: theme.surface,
    mono: true,
    align: 'right',
  });
  ctx.restore();
}

function drawPendulumEnergyPanel(
  ctx: CanvasRenderingContext2D,
  geom: PendulumGeometry,
  params: PendulumParams,
  sample: PendulumSample,
  theme: CanvasTheme
): void {
  const { energyX, energyW, graphTop, graphH } = geom;
  const barAreaTop = graphTop + 30;
  const barAreaH = Math.max(96, graphH - 94);
  const total = Math.max(1e-4, sample.totalMj);
  const kFrac = Math.min(1, sample.kineticMj / total);
  const pFrac = Math.min(1, sample.potentialMj / total);
  const massG = Math.round(params.massKg * 1000);

  ctx.save();
  ctx.fillStyle = theme.surface;
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(energyX, graphTop, energyW, graphH, 8);
  ctx.fill();
  ctx.stroke();

  drawHaloLabel(ctx, 'Năng lượng', energyX + energyW / 2, graphTop + 14, {
    size: 11,
    color: theme.inkSoft,
    halo: theme.surface,
  });

  const colW = Math.min(24, (energyW - 34) / 3);
  const gap = 8;
  const startX = energyX + (energyW - (colW * 3 + gap * 2)) / 2;
  const baseY = barAreaTop + barAreaH;

  const bars = [
    { label: 'Wđ', frac: kFrac, color: theme.green },
    { label: 'Wt', frac: pFrac, color: theme.amber },
    { label: 'W', frac: 1, color: theme.blue },
  ];

  // Total energy dashed top hairline
  ctx.strokeStyle = theme.isDark
    ? 'rgba(96, 165, 250, 0.35)'
    : 'rgba(28, 126, 214, 0.35)';
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(energyX + 8, barAreaTop);
  ctx.lineTo(energyX + energyW - 8, barAreaTop);
  ctx.stroke();
  ctx.setLineDash([]);

  bars.forEach((b, idx) => {
    const bx = startX + idx * (colW + gap);
    const bh = Math.max(2, b.frac * barAreaH);
    ctx.fillStyle = theme.surfaceMuted;
    ctx.beginPath();
    ctx.roundRect(bx, barAreaTop, colW, barAreaH, 3);
    ctx.fill();

    ctx.fillStyle = b.color;
    ctx.beginPath();
    ctx.roundRect(bx, baseY - bh, colW, bh, 3);
    ctx.fill();

    drawHaloLabel(ctx, b.label, bx + colW / 2, baseY + 13, {
      size: 10.5,
      color: b.color,
      halo: theme.surface,
    });
  });

  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `600 10.5px ${FONT_MONO}`;
  ctx.fillStyle = theme.inkSoft;
  const energyText =
    sample.totalMj >= 100
      ? `W = ${sample.totalMj.toFixed(0)} mJ`
      : sample.totalMj >= 10
        ? `W = ${sample.totalMj.toFixed(1)} mJ`
        : `W = ${sample.totalMj.toFixed(2)} mJ`;
  ctx.fillText(energyText, energyX + energyW / 2, graphTop + graphH - 25);

  ctx.font = `500 9.5px ${FONT_MONO}`;
  ctx.fillStyle = theme.muted;
  ctx.fillText(
    `m = ${massG} g · l = ${params.lengthM.toFixed(2)} m`,
    energyX + energyW / 2,
    graphTop + graphH - 10
  );
  ctx.restore();
}

export function renderPendulumScene(
  ctx: CanvasRenderingContext2D,
  size: CanvasSize,
  params: PendulumParams,
  sample: PendulumSample,
  history: PendulumHistoryPoint[],
  options: PendulumRenderOptions,
  interaction: PendulumInteractionState
): void {
  const { width: w, height: h } = size;
  const isDark = options.isDark ?? isCanvasDarkMode();
  const theme = getCanvasTheme(isDark);
  drawEngineeringGrid(ctx, w, h, isDark);

  const geom = getPendulumGeometry(size, params, sample.theta, options);
  const { bracketTopY, pivotX, pivotY, stringLenPx, bobX, bobY, bobRadius } = geom;

  // 1. Vertical equilibrium dashed plumb line
  ctx.save();
  ctx.strokeStyle = 'rgba(100, 116, 139, 0.45)';
  ctx.lineWidth = 1.1;
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.moveTo(pivotX, pivotY);
  ctx.lineTo(pivotX, pivotY + stringLenPx + bobRadius + 24);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // 2. Crisp graduated protractor arc (-45° .. 0° .. +45°, highlighting ±10°)
  drawProtractor(ctx, pivotX, pivotY, stringLenPx, sample.theta, theme);

  // 3. Trajectory circular arc + fading trail behind bob
  drawTrajectoryAndTrail(
    ctx,
    geom,
    Math.max(sample.maxAngleRad, params.initialAngleDeg * DEG_TO_RAD),
    history
  );

  // 4. Brushed-metal ceiling mount bracket
  drawBrushedCeilingBracket(ctx, pivotX, bracketTopY, 92);

  // 5. Taut braided suspension cord from pivot eyelet to top of bob
  const sinT = Math.sin(sample.theta);
  const cosT = Math.cos(sample.theta);
  const eyeletDist = Math.max(8, stringLenPx - bobRadius - 1);
  const eyeletX = pivotX + eyeletDist * sinT;
  const eyeletY = pivotY + eyeletDist * cosT;

  strokeShadedTube(
    ctx,
    () => {
      ctx.moveTo(pivotX, pivotY);
      ctx.lineTo(eyeletX, eyeletY);
    },
    2.6,
    isDark ? '#cbd5e1' : '#94a3b8',
    isDark ? '#475569' : '#334155'
  );

  // Pivot pin sphere
  drawSphere(ctx, '#64748b', 4.2, pivotX, pivotY);

  // Small steel suspension eyelet atop the bob along the string axis
  ctx.save();
  ctx.beginPath();
  ctx.arc(eyeletX, eyeletY, 3.1, 0, Math.PI * 2);
  ctx.strokeStyle = isDark ? '#94a3b8' : '#334155';
  ctx.lineWidth = 1.7;
  ctx.stroke();
  ctx.restore();

  // 6. 3D brass spherical bob (radius scaled subtly with mass m)
  drawSphere(ctx, '#c98a1a', bobRadius, bobX, bobY);

  // 7. Direct-drag grab affordance ring + one-time cue (clears downward P vector when shown)
  drawGrabAffordance(
    ctx,
    bobX,
    bobY,
    bobRadius,
    interaction.isHovered || interaction.isDragging
  );
  if (interaction.showGhostHint) {
    const pClearance = options.showVectors
      ? Math.min(76, Math.max(54, stringLenPx * 0.34)) + 16
      : bobRadius + 18;
    drawHaloLabel(ctx, 'Kéo thả quả nặng', bobX, bobY + pClearance, {
      size: 11,
      color: theme.blue,
      halo: theme.halo,
    });
  }

  // 8. Force vectors (P, T, Ft) right at the bob center when toggled on
  if (options.showVectors) {
    drawForceVectors(ctx, geom, sample, theme);
  }

  // 9. Right-side real-time α(t) graph (optional)
  if (options.showGraph) {
    drawPendulumGraph(
      ctx,
      geom,
      params,
      sample,
      history,
      interaction.hoverCanvasPos,
      theme
    );
  }

  // 10. Mechanical energy panel (optional)
  if (options.showEnergy) {
    drawPendulumEnergyPanel(ctx, geom, params, sample, theme);
  }

  // Subtle stage title below equilibrium plumb line
  ctx.save();
  ctx.font = `600 11.5px ${FONT_UI}`;
  const titleY = Math.min(h - 68, pivotY + geom.maxLenPx + 42);
  drawHaloLabel(ctx, 'Con lắc đơn', pivotX, titleY, {
    size: 11.5,
    color: theme.inkSoft,
    halo: theme.halo,
  });
  ctx.restore();
}
