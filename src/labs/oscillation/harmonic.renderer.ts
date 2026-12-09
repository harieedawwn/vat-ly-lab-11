import {
  DEFAULT_MASS_KG,
  type HarmonicParams,
  type HarmonicSample,
} from '../../physics/oscillation.physics';
import {
  clearCleanStage,
  drawGrabAffordance,
  drawHaloLabel,
  drawMetallicSpring,
  drawSphere,
  getCanvasTheme,
  isCanvasDarkMode,
  PALETTE,
  strokeShadedTube,
  type CanvasTheme,
} from '../../render/materials';
import type { CanvasSize } from '../../types/lab.types';

export interface HistoryPoint {
  t: number;
  x: number;
  v: number;
  a: number;
  x2?: number;
}

export interface HarmonicRenderOptions {
  showVectors: boolean;
  showGraphX: boolean;
  showGraphVA: boolean;
  showEnergy: boolean;
  showCompare: boolean;
  isDark?: boolean;
}

export interface HarmonicInteractionState {
  isHovered: boolean;
  isDragging: boolean;
  showGhostHint: boolean;
  hoverCanvasPos: { x: number; y: number } | null;
}

export interface DampedRenderOptions {
  showEnvelope: boolean;
  showVectors: boolean;
  showResonanceCurve: boolean;
  isDark?: boolean;
}

export interface HarmonicGeometry {
  topMargin: number;
  bottomMargin: number;
  centerY: number;
  maxAmpPx: number;
  pxPerCm: number;
  circleCx: number;
  springX: number;
  anchorY: number;
  bobRadius: number;
  graphX: number;
  graphW: number;
  graphTop: number;
  graphH: number;
  energyX: number;
  energyW: number;
}

const FONT_MONO = '"JetBrains Mono", ui-monospace, monospace';
const FONT_UI = '"Be Vietnam Pro", system-ui, sans-serif';

export function drawEngineeringGrid(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  isDark: boolean = isCanvasDarkMode()
): void {
  clearCleanStage(ctx, w, h, isDark);
}

/** Machined brushed-metal ceiling mount bracket with bevel, screws, and clevis hook. */
export function drawBrushedCeilingBracket(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  topY: number,
  width = 88
): void {
  const halfW = width / 2;
  const h = 15;
  const x = centerX - halfW;

  ctx.save();
  // Soft drop contact shadow
  ctx.fillStyle = 'rgba(15, 25, 40, 0.14)';
  ctx.beginPath();
  ctx.roundRect(x + 2, topY + 3, width, h, 3);
  ctx.fill();

  // Brushed metallic flange
  const grad = ctx.createLinearGradient(x, topY, x, topY + h);
  grad.addColorStop(0, '#eef3f8');
  grad.addColorStop(0.5, '#cdd8e4');
  grad.addColorStop(1, '#9eb0c4');
  ctx.fillStyle = grad;
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.roundRect(x, topY, width, h, 3);
  ctx.fill();
  ctx.stroke();

  // Subtle top highlight bevel
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x + 3, topY + 1.5);
  ctx.lineTo(x + width - 3, topY + 1.5);
  ctx.stroke();

  // Countersunk mounting screws (left & right)
  for (const sx of [x + 12, x + width - 12]) {
    const sy = topY + h / 2;
    ctx.fillStyle = '#64748b';
    ctx.beginPath();
    ctx.arc(sx, sy, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 0.8;
    ctx.stroke();
    // Screw slot
    ctx.beginPath();
    ctx.moveTo(sx - 2, sy - 1.2);
    ctx.lineTo(sx + 2, sy + 1.2);
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 0.9;
    ctx.stroke();
  }

  // Central steel suspension lug & eyelet ring
  ctx.fillStyle = '#475569';
  ctx.beginPath();
  ctx.roundRect(centerX - 6, topY + h - 1, 12, 7, 2);
  ctx.fill();

  ctx.beginPath();
  ctx.arc(centerX, topY + h + 7, 4, 0, Math.PI * 2);
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

export function drawVectorArrow(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  label: string,
  labelOffsetX = 14
): void {
  const dy = y2 - y1;
  const dx = x2 - x1;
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
  ctx.lineTo(x2 - Math.cos(angle) * (headLen * 0.55), y2 - Math.sin(angle) * (headLen * 0.55));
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
    drawHaloLabel(ctx, label, x2 + labelOffsetX, (y1 + y2) * 0.5, {
      size: 12.5,
      color,
      align: labelOffsetX >= 0 ? 'left' : 'right',
    });
  }
}

export function getHarmonicGeometry(
  size: CanvasSize,
  hasGraph: boolean,
  showEnergy: boolean,
  showCompare = false
): HarmonicGeometry {
  const { width: w, height: h } = size;
  const topMargin = 54;
  const bottomMargin = 68;
  const availH = Math.max(220, h - topMargin - bottomMargin);
  const centerY = topMargin + availH * 0.52;

  const energyW = showEnergy ? Math.min(152, Math.max(138, w * 0.13)) : 0;
  const rightPad = 20;
  const usableW = w - rightPad - (showEnergy ? energyW + 14 : 0);

  const maxAmpPx = Math.min(
    availH * 0.34,
    hasGraph
      ? usableW * (showCompare ? 0.122 : 0.135)
      : usableW * 0.185,
    showCompare && hasGraph ? 128 : 134
  );
  const pxPerCm = maxAmpPx / 15;
  const anchorY = Math.max(topMargin + 4, centerY - maxAmpPx - 76);

  let circleCx: number;
  let springX: number;
  let graphX = 0;
  let graphW = 0;

  if (hasGraph) {
    circleCx = Math.max(
      maxAmpPx + 34,
      usableW * (showCompare ? 0.155 : 0.185)
    );
    springX = Math.max(
      circleCx + maxAmpPx + 82,
      usableW * (showCompare ? 0.355 : 0.40)
    );
    graphX = springX + (showCompare ? 152 : 104);
    graphW = Math.max(180, usableW - graphX);
  } else {
    circleCx = usableW * 0.33;
    springX = usableW * 0.68;
  }

  const energyX = w - rightPad - energyW;
  const graphTop = centerY - maxAmpPx - 24;
  const graphH = (maxAmpPx + 24) * 2;

  return {
    topMargin,
    bottomMargin,
    centerY,
    maxAmpPx,
    pxPerCm,
    circleCx,
    springX,
    anchorY,
    bobRadius: 17,
    graphX,
    graphW,
    graphTop,
    graphH,
    energyX,
    energyW,
  };
}

/** Machined rotary turntable with radial arm and 3D marker pin. */
function drawMachinedTurntable(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  maxRadius: number,
  orbitRadius: number,
  theta: number,
  secondaryTheta: number | null,
  theme: CanvasTheme
): { pinX: number; pinY: number; pin2X: number; pin2Y: number } {
  const outerR = maxRadius + 16;

  ctx.save();
  // Soft table shadow
  ctx.fillStyle = 'rgba(15, 25, 40, 0.11)';
  ctx.beginPath();
  ctx.arc(cx + 3, cy + 5, outerR + 1, 0, Math.PI * 2);
  ctx.fill();

  // Outer machined aluminum bezel
  const rimGrad = ctx.createLinearGradient(cx - outerR, cy - outerR, cx + outerR, cy + outerR);
  rimGrad.addColorStop(0, '#eef3f8');
  rimGrad.addColorStop(0.5, '#cbd6e2');
  rimGrad.addColorStop(1, '#94a6ba');
  ctx.fillStyle = rimGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // Inner recessed matte dial platter
  const faceGrad = ctx.createRadialGradient(
    cx - outerR * 0.25,
    cy - outerR * 0.25,
    8,
    cx,
    cy,
    outerR - 7
  );
  faceGrad.addColorStop(0, '#ffffff');
  faceGrad.addColorStop(0.75, '#f2f6fa');
  faceGrad.addColorStop(1, '#e1e9f1');
  ctx.fillStyle = faceGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, outerR - 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Engraved radial degree ticks around rim
  for (let i = 0; i < 24; i++) {
    const a = (i * Math.PI) / 12;
    const isMajor = i % 6 === 0;
    const r0 = outerR - 7;
    const r1 = isMajor ? r0 - 8 : r0 - 4.5;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    ctx.strokeStyle = isMajor ? '#475569' : '#94a3b8';
    ctx.lineWidth = isMajor ? 1.3 : 0.9;
    ctx.stroke();
  }

  // Subtle crosshairs
  ctx.strokeStyle = 'rgba(100, 116, 139, 0.28)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(cx - (outerR - 14), cy);
  ctx.lineTo(cx + (outerR - 14), cy);
  ctx.moveTo(cx, cy - (outerR - 14));
  ctx.lineTo(cx, cy + (outerR - 14));
  ctx.stroke();

  // Active amplitude orbit ring
  ctx.beginPath();
  ctx.arc(cx, cy, orbitRadius, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(28, 126, 214, 0.42)';
  ctx.lineWidth = 1.4;
  ctx.setLineDash([4, 3]);
  ctx.stroke();
  ctx.setLineDash([]);

  // Notice: x = A cos(theta) is vertical (upward is +x), so angle from +y-up (top)
  // matches standard vertical SHM projection: pinY = cy - orbitR * cos(theta), pinX = cx + orbitR * sin(theta).
  // Wait: let's check sign so counterclockwise rotation matches +omega!
  // On standard phase circle: angle theta measured from +x axis (up = +x):
  // x = A cos(theta) -> pinY = cy - R cos(theta), pinX = cx - R sin(theta) gives counterclockwise motion from top (+A) -> left (0, v<0) -> bottom (-A) -> right (0, v>0)!
  const pinX = cx - orbitRadius * Math.sin(theta);
  const pinY = cy - orbitRadius * Math.cos(theta);

  // Secondary rotating arm + pin (comparison oscillator)
  let pin2X = cx;
  let pin2Y = cy;
  if (secondaryTheta !== null) {
    pin2X = cx - orbitRadius * Math.sin(secondaryTheta);
    pin2Y = cy - orbitRadius * Math.cos(secondaryTheta);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(pin2X, pin2Y);
    ctx.strokeStyle = 'rgba(217, 119, 6, 0.65)';
    ctx.lineWidth = 2.2;
    ctx.setLineDash([4, 3]);
    ctx.stroke();
    ctx.setLineDash([]);
    drawSphere(ctx, PALETTE.amber, 5.2, pin2X, pin2Y);
  }

  // Primary physical brushed-metal rotating arm
  strokeShadedTube(
    ctx,
    () => {
      ctx.moveTo(cx, cy);
      ctx.lineTo(pinX, pinY);
    },
    5.4,
    '#94a3b8',
    '#334155'
  );

  // Center spindle hub
  drawSphere(ctx, '#64748b', 6.5, cx, cy);

  // 3D red marker pin
  drawSphere(ctx, PALETTE.red, 6.8, pinX, pinY);

  // Clean angle labels outside the bezel
  drawHaloLabel(ctx, '+A', cx, cy - outerR - 11, {
    size: 11,
    color: theme.muted,
    halo: theme.halo,
    mono: true,
  });
  drawHaloLabel(ctx, '−A', cx, cy + outerR + 12, {
    size: 11,
    color: theme.muted,
    halo: theme.halo,
    mono: true,
  });
  drawHaloLabel(ctx, 'Mâm quay', cx, cy + outerR + 28, {
    size: 11.5,
    color: theme.inkSoft,
    halo: theme.halo,
  });

  ctx.restore();
  return { pinX, pinY, pin2X, pin2Y };
}

/** Crisp horizontal optical projection beam linking turntable pin -> spherical bob -> graph cursor. */
function drawProjectionBeam(
  ctx: CanvasRenderingContext2D,
  xStart: number,
  xEnd: number,
  y: number,
  colorHex: string,
  bandRgba: string
): void {
  if (xEnd <= xStart + 6) return;
  ctx.save();
  // Soft light-projection beam band
  ctx.fillStyle = bandRgba;
  ctx.fillRect(xStart, y - 3.5, xEnd - xStart, 7);

  // Crisp optical centerline ray
  ctx.beginPath();
  ctx.moveTo(xStart, y);
  ctx.lineTo(xEnd, y);
  ctx.strokeStyle = colorHex;
  ctx.lineWidth = 1.4;
  ctx.setLineDash([5, 4]);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

function formatCmTick(val: number): string {
  if (Math.abs(val) < 0.02) return '0';
  const sign = val > 0 ? '+' : '−';
  const abs = Math.abs(val);
  const rounded = Math.round(abs);
  if (Math.abs(abs - rounded) < 0.04) return `${sign}${rounded}`;
  return `${sign}${abs.toFixed(1)}`;
}

function formatSignedCm(val: number): string {
  if (Math.abs(val) < 0.05) return '0.0';
  return `${val > 0 ? '+' : '−'}${Math.abs(val).toFixed(1)}`;
}

function interpolateHistoryAtTime(
  history: HistoryPoint[],
  targetT: number
): { t: number; x: number; x2?: number } | null {
  if (history.length === 0) return null;
  const oldest = history[0];
  const newest = history[history.length - 1];
  if (targetT < oldest.t - 0.04 || targetT > newest.t + 0.04) return null;
  if (history.length === 1 || targetT >= newest.t) {
    return { t: newest.t, x: newest.x, x2: newest.x2 };
  }
  if (targetT <= oldest.t) {
    return { t: oldest.t, x: oldest.x, x2: oldest.x2 };
  }

  for (let i = history.length - 1; i >= 1; i--) {
    const p1 = history[i];
    const p0 = history[i - 1];
    if (p0.t <= targetT && targetT <= p1.t) {
      const span = p1.t - p0.t;
      const frac = span > 1e-6 ? (targetT - p0.t) / span : 0;
      const x = p0.x + (p1.x - p0.x) * frac;
      const x2 =
        p0.x2 !== undefined && p1.x2 !== undefined
          ? p0.x2 + (p1.x2 - p0.x2) * frac
          : p0.x2 ?? p1.x2;
      return { t: targetT, x, x2 };
    }
  }
  return null;
}

function drawHarmonicGraph(
  ctx: CanvasRenderingContext2D,
  geom: HarmonicGeometry,
  params: HarmonicParams,
  primary: HarmonicSample,
  history: HistoryPoint[],
  options: HarmonicRenderOptions,
  hoverCanvasPos: { x: number; y: number } | null,
  theme: CanvasTheme
): void {
  const { graphX, graphW, graphTop, graphH, centerY, maxAmpPx, pxPerCm } = geom;
  const timeSpan = 6.5;
  const plotSpanX = Math.max(40, graphW - 14);
  const nowT = primary.t;
  const mapX = (t: number) => graphX + ((nowT - t) / timeSpan) * plotSpanX + 2;

  ctx.save();
  // Clean matte drafting plot background
  ctx.fillStyle = theme.surface;
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(graphX, graphTop, graphW, graphH, 8);
  ctx.fill();
  ctx.stroke();

  // Horizontal amplitude gridlines & crisp Y-axis ticks (+A..−A in cm, or +1..−1 when only v,a is shown)
  const isNormalizedVAOnly = !options.showGraphX && options.showGraphVA;
  const ampCm = params.amplitudeCm;
  const ampPx = isNormalizedVAOnly ? maxAmpPx * 0.88 : ampCm * pxPerCm;
  const yTicks = [1, 0.5, 0, -0.5, -1];

  for (const frac of yTicks) {
    const yRef = centerY - frac * ampPx;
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

    // Y-axis tick mark
    ctx.strokeStyle = theme.axis;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(graphX - 4, yRef);
    ctx.lineTo(graphX, yRef);
    ctx.stroke();

    const tickLabel = isNormalizedVAOnly
      ? frac === 0
        ? '0'
        : frac > 0
          ? `+${frac === 1 ? '1' : frac.toFixed(1)}`
          : `−${Math.abs(frac) === 1 ? '1' : Math.abs(frac).toFixed(1)}`
      : formatCmTick(frac * ampCm);

    drawHaloLabel(ctx, tickLabel, graphX - 7, yRef, {
      size: 10,
      color: frac === 0 ? theme.inkSoft : theme.muted,
      halo: theme.halo,
      mono: true,
      align: 'right',
    });
  }

  // Vertical 1 s gridlines & X-axis time ticks (0s .. -6s)
  for (let sec = 0; sec <= 6; sec++) {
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

    // Small tick on center time axis & bottom plot frame
    ctx.strokeStyle = theme.axis;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(tx, centerY - 2.5);
    ctx.lineTo(tx, centerY + 2.5);
    ctx.moveTo(tx, graphTop + graphH);
    ctx.lineTo(tx, graphTop + graphH + 4);
    ctx.stroke();

    drawHaloLabel(ctx, sec === 0 ? '0s' : `−${sec}s`, tx, graphTop + graphH + 12, {
      size: 9.5,
      color: sec === 0 ? theme.inkSoft : theme.muted,
      halo: theme.halo,
      mono: true,
    });
  }

  // Center equilibrium time axis
  ctx.strokeStyle = theme.axis;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(graphX, centerY);
  ctx.lineTo(graphX + graphW, centerY);
  ctx.stroke();

  // Vertical left axis with crisp top arrow
  ctx.beginPath();
  ctx.moveTo(graphX, graphTop + 4);
  ctx.lineTo(graphX, graphTop + graphH - 4);
  ctx.stroke();

  if (isNormalizedVAOnly) {
    drawHaloLabel(ctx, 'Tỉ lệ chuẩn hóa', graphX + 2, graphTop - 9, {
      size: 10,
      color: theme.inkSoft,
      halo: theme.halo,
      align: 'left',
    });
  } else {
    drawHaloLabel(ctx, 'cm', graphX - 4, graphTop - 9, {
      size: 10,
      color: theme.inkSoft,
      halo: theme.halo,
      mono: true,
      align: 'right',
    });
  }

  // Clip plot region for waveform traces
  ctx.save();
  ctx.beginPath();
  ctx.rect(graphX + 1, graphTop + 1, graphW - 2, graphH - 2);
  ctx.clip();

  const vMax = Math.max(1, params.amplitudeCm * params.omega);
  const aMax = Math.max(1, params.amplitudeCm * params.omega * params.omega);
  const vScale = (maxAmpPx * 0.88) / vMax;
  const aScale = (maxAmpPx * (isNormalizedVAOnly ? 0.88 : 0.82)) / aMax;

  const traceCurve = (
    getY: (pt: HistoryPoint) => number | undefined,
    color: string,
    lineWidth: number,
    dashed = false
  ) => {
    ctx.beginPath();
    let started = false;
    for (let i = history.length - 1; i >= 0; i--) {
      const pt = history[i];
      if (nowT - pt.t > timeSpan + 0.1) break;
      const py = getY(pt);
      if (py === undefined) continue;
      const px = mapX(pt.t);
      if (!started) {
        ctx.moveTo(px, py);
        started = true;
      } else {
        ctx.lineTo(px, py);
      }
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.setLineDash(dashed ? [5, 4] : []);
    ctx.stroke();
    ctx.setLineDash([]);
  };

  if (options.showGraphVA) {
    traceCurve((pt) => centerY - pt.a * aScale, theme.green, 1.8);
    traceCurve((pt) => centerY - pt.v * vScale, theme.red, 1.9);
  }
  if (options.showGraphX && options.showCompare) {
    traceCurve(
      (pt) => (pt.x2 !== undefined ? centerY - pt.x2 * pxPerCm : undefined),
      theme.amber,
      1.7,
      true
    );
  }
  if (options.showGraphX) {
    traceCurve((pt) => centerY - pt.x * pxPerCm, theme.blue, 2.4);
  }

  // Interactive hover vertical crosshair & intersection dot(s)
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

    // Thin vertical crosshair hairline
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

    const sample = interpolateHistoryAtTime(history, hoverT);
    if (sample) {
      if (options.showGraphX && options.showCompare && sample.x2 !== undefined) {
        const y2 = centerY - sample.x2 * pxPerCm;
        ctx.fillStyle = theme.amber;
        ctx.strokeStyle = theme.surface;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(hx, y2, 3.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      if (options.showGraphX) {
        const y1 = centerY - sample.x * pxPerCm;
        ctx.fillStyle = theme.blue;
        ctx.strokeStyle = theme.surface;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(hx, y1, 4.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      const text =
        options.showCompare && sample.x2 !== undefined
          ? `t = ${sample.t.toFixed(2)} s | x = ${formatSignedCm(sample.x)} | x₂ = ${formatSignedCm(sample.x2)} cm`
          : `t = ${sample.t.toFixed(2)} s | x = ${formatSignedCm(sample.x)} cm`;
      hoverReadout = { text, x: hx };
    }
  }
  ctx.restore();

  // Live cursor beads on left edge of graph
  if (options.showGraphX) {
    drawSphere(ctx, PALETTE.blue, 4.8, graphX + 2, centerY - primary.x * pxPerCm);
  }
  if (options.showGraphVA) {
    drawSphere(ctx, PALETTE.red, 4.2, graphX + 2, centerY - primary.v * vScale);
    drawSphere(ctx, PALETTE.green, 4.2, graphX + 2, centerY - primary.a * aScale);
  }

  // Clean inline legend along top-right of plot
  let lx = graphX + graphW - 10;
  const ly = graphTop + 14;
  if (options.showGraphVA) {
    drawHaloLabel(ctx, 'a(t)', lx, ly, {
      size: 11,
      color: theme.green,
      halo: theme.surface,
      align: 'right',
    });
    lx -= 32;
    drawHaloLabel(ctx, 'v(t)', lx, ly, {
      size: 11,
      color: theme.red,
      halo: theme.surface,
      align: 'right',
    });
    lx -= 32;
  }
  if (options.showGraphX && options.showCompare) {
    drawHaloLabel(ctx, 'x₂(t)', lx, ly, {
      size: 11,
      color: theme.amber,
      halo: theme.surface,
      align: 'right',
    });
    // Short dashed amber swatch to the left of x₂(t)
    ctx.strokeStyle = theme.amber;
    ctx.lineWidth = 1.8;
    ctx.setLineDash([3, 2]);
    ctx.beginPath();
    ctx.moveTo(lx - 43, ly);
    ctx.lineTo(lx - 31, ly);
    ctx.stroke();
    ctx.setLineDash([]);
    lx -= 50;
  }
  if (options.showGraphX) {
    drawHaloLabel(ctx, 'x(t)', lx, ly, {
      size: 11,
      color: theme.blue,
      halo: theme.surface,
      align: 'right',
    });
  }

  // Compact halo hover readout cleanly clamped inside plot width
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

  drawHaloLabel(ctx, 't (s)', graphX + graphW - 6, centerY + 13, {
    size: 10.5,
    color: theme.inkSoft,
    halo: theme.surface,
    mono: true,
    align: 'right',
  });

  // Compact note inside bottom-right when v, a curves overlay the cm-scaled x(t) plot
  if (options.showGraphX && options.showGraphVA) {
    drawHaloLabel(
      ctx,
      'v, a theo tỉ lệ chuẩn hóa',
      graphX + graphW - 8,
      graphTop + graphH - 11,
      {
        size: 9.5,
        color: theme.muted,
        halo: theme.surface,
        align: 'right',
      }
    );
  }
  ctx.restore();
}

function drawEnergyPanel(
  ctx: CanvasRenderingContext2D,
  geom: HarmonicGeometry,
  params: HarmonicParams,
  primary: HarmonicSample,
  theme: CanvasTheme
): void {
  const { energyX, energyW, graphTop, graphH } = geom;
  const barAreaTop = graphTop + 30;
  const barAreaH = Math.max(96, graphH - 94);
  const total = Math.max(0.01, primary.totalMj);
  const kFrac = Math.min(1, primary.kineticMj / total);
  const pFrac = Math.min(1, primary.potentialMj / total);
  const massKg = params.massKg ?? DEFAULT_MASS_KG;
  const massG = Math.round(massKg * 1000);
  const stiffnessK = massKg * params.omega * params.omega;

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

  // Top total reference dashed hairline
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
    // Recessed track
    ctx.fillStyle = theme.surfaceMuted;
    ctx.beginPath();
    ctx.roundRect(bx, barAreaTop, colW, barAreaH, 3);
    ctx.fill();

    // Solid bar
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

  // Compact total mechanical energy & mass/stiffness context readout
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `600 10.5px ${FONT_MONO}`;
  ctx.fillStyle = theme.inkSoft;
  ctx.fillText(
    `W = ${primary.totalMj.toFixed(1)} mJ`,
    energyX + energyW / 2,
    graphTop + graphH - 25
  );

  ctx.font = `500 9.5px ${FONT_MONO}`;
  ctx.fillStyle = theme.muted;
  ctx.fillText(
    `m = ${massG} g · k = ${stiffnessK.toFixed(1)} N/m`,
    energyX + energyW / 2,
    graphTop + graphH - 10
  );
  ctx.restore();
}

export function renderHarmonicScene(
  ctx: CanvasRenderingContext2D,
  size: CanvasSize,
  params: HarmonicParams,
  primary: HarmonicSample,
  secondary: HarmonicSample | null,
  history: HistoryPoint[],
  options: HarmonicRenderOptions,
  interaction: HarmonicInteractionState
): void {
  const { width: w, height: h } = size;
  const isDark = options.isDark ?? isCanvasDarkMode();
  const theme = getCanvasTheme(isDark);
  drawEngineeringGrid(ctx, w, h, isDark);

  const hasGraph = options.showGraphX || options.showGraphVA;
  const geom = getHarmonicGeometry(
    size,
    hasGraph,
    options.showEnergy,
    options.showCompare
  );
  const { centerY, maxAmpPx, pxPerCm, circleCx, springX, anchorY, bobRadius } = geom;

  const orbitR = params.amplitudeCm * pxPerCm;
  const massY = centerY - primary.x * pxPerCm;

  // Equilibrium dashed guide line across turntable + oscillator
  ctx.save();
  ctx.strokeStyle = isDark
    ? 'rgba(148, 163, 184, 0.36)'
    : 'rgba(100, 116, 139, 0.45)';
  ctx.lineWidth = 1.1;
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.moveTo(circleCx - maxAmpPx - 20, centerY);
  ctx.lineTo(
    hasGraph ? geom.graphX - 36 : springX + (options.showCompare ? 112 : 64),
    centerY
  );
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // 1. Machined turntable on the left
  const { pinX, pinY } = drawMachinedTurntable(
    ctx,
    circleCx,
    centerY,
    maxAmpPx,
    orbitR,
    primary.theta,
    secondary ? secondary.theta : null,
    theme
  );

  // 2. Crisp horizontal light-projection beam (turntable pin -> bob -> graph)
  drawProjectionBeam(
    ctx,
    pinX,
    springX - bobRadius,
    pinY,
    isDark ? 'rgba(248, 113, 113, 0.72)' : 'rgba(217, 45, 32, 0.65)',
    isDark ? 'rgba(248, 113, 113, 0.10)' : 'rgba(217, 45, 32, 0.08)'
  );
  if (hasGraph) {
    drawProjectionBeam(
      ctx,
      springX + bobRadius,
      geom.graphX + 2,
      massY,
      isDark ? 'rgba(96, 165, 250, 0.72)' : 'rgba(28, 126, 214, 0.6)',
      isDark ? 'rgba(96, 165, 250, 0.09)' : 'rgba(28, 126, 214, 0.07)'
    );
  }

  // 3. Vertical equilibrium scale ticks beside the oscillator
  const rulerX = springX - 38;
  ctx.save();
  ctx.strokeStyle = theme.axis;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(rulerX, centerY - orbitR);
  ctx.lineTo(rulerX, centerY + orbitR);
  ctx.stroke();
  for (const [ry, lbl] of [
    [centerY - orbitR, '+A'],
    [centerY, 'O'],
    [centerY + orbitR, '−A'],
  ] as Array<[number, string]>) {
    ctx.beginPath();
    ctx.moveTo(rulerX - 4, ry);
    ctx.lineTo(rulerX + 4, ry);
    ctx.stroke();
    drawHaloLabel(ctx, lbl, rulerX - 10, ry, {
      size: 10.5,
      color: lbl === 'O' ? theme.inkSoft : theme.muted,
      halo: theme.halo,
      mono: true,
      align: 'right',
    });
  }
  ctx.restore();

  // 4. Secondary comparison oscillator (shifted cleanly right so v, a vectors never overlap)
  if (secondary) {
    const compX = springX + 92;
    const massY2 = centerY - secondary.x * pxPerCm;
    drawBrushedCeilingBracket(ctx, compX, anchorY, 44);
    drawMetallicSpring(ctx, compX, anchorY + 22, compX, massY2 - 12, 11, 9);
    drawSphere(ctx, PALETTE.amber, 13, compX, massY2);
    drawHaloLabel(ctx, '2', compX, massY2, {
      size: 10,
      color: '#ffffff',
      halo: 'rgba(120, 53, 15, 0.55)',
    });
  }

  // 5. Primary brushed-metal ceiling bracket + 3D metallic helical spring + brass spherical bob
  drawBrushedCeilingBracket(ctx, springX, anchorY, 84);
  drawMetallicSpring(
    ctx,
    springX,
    anchorY + 22,
    springX,
    massY - bobRadius + 1,
    12,
    13
  );

  // Small steel suspension eyelet atop the brass sphere
  ctx.save();
  ctx.beginPath();
  ctx.arc(springX, massY - bobRadius - 1, 3.2, 0, Math.PI * 2);
  ctx.strokeStyle = isDark ? '#94a3b8' : '#334155';
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.restore();

  // 3D shaded brass spherical bob
  drawSphere(ctx, '#c98a1a', bobRadius, springX, massY);

  // Grab affordance ring + one-time ghost cue cleanly below bob (clear of spring coils)
  drawGrabAffordance(
    ctx,
    springX,
    massY,
    bobRadius,
    interaction.isHovered || interaction.isDragging
  );
  if (interaction.showGhostHint) {
    const hintText = options.showVectors ? 'Kéo vật' : 'Kéo thả vật';
    const hintY = massY + bobRadius + (options.showVectors ? 16 : 18);
    drawHaloLabel(ctx, hintText, springX, hintY, {
      size: options.showVectors ? 10 : 11,
      color: theme.blue,
      halo: theme.halo,
    });
  }

  // Subtle displacement highlight tick + box-free x, v, a vectors
  if (options.showVectors) {
    // Displacement x vector (from O to bob along left side)
    drawVectorArrow(
      ctx,
      springX - 24,
      centerY,
      springX - 24,
      massY,
      theme.blue,
      'x',
      -10
    );

    const vMax = Math.max(1, params.amplitudeCm * params.omega);
    const aMax = Math.max(1, params.amplitudeCm * params.omega * params.omega);
    const vLen = (primary.v / vMax) * Math.min(78, maxAmpPx * 0.72);
    const aLen = (primary.a / aMax) * Math.min(72, maxAmpPx * 0.66);

    const vecBaseX = springX + (options.showCompare ? 24 : 28);
    const vecGapX = options.showCompare ? 16 : 18;
    drawVectorArrow(
      ctx,
      vecBaseX,
      massY,
      vecBaseX,
      massY - vLen,
      theme.red,
      'v',
      9
    );
    drawVectorArrow(
      ctx,
      vecBaseX + vecGapX,
      massY,
      vecBaseX + vecGapX,
      massY - aLen,
      theme.green,
      'a',
      9
    );
  }

  // 6. Real-time graph (optional)
  if (hasGraph) {
    drawHarmonicGraph(
      ctx,
      geom,
      params,
      primary,
      history,
      options,
      interaction.hoverCanvasPos,
      theme
    );
  }

  // 7. Mechanical energy meter (optional)
  if (options.showEnergy) {
    drawEnergyPanel(ctx, geom, params, primary, theme);
  }

  // Subtle stage label under oscillator
  ctx.save();
  ctx.font = `600 11.5px ${FONT_UI}`;
  drawHaloLabel(ctx, 'Con lắc lò xo', springX, centerY + maxAmpPx + 44, {
    size: 11.5,
    color: theme.inkSoft,
    halo: theme.halo,
  });
  ctx.restore();
}
