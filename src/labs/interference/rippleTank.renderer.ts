import type { CanvasSize } from '../../types/lab.types';
import {
  computeInterferenceHyperbolas,
  evaluateRipplePoint,
  getRippleSourcePositions,
  RIPPLE_EPSILON_CM,
  TANK_HEIGHT_CM,
  TANK_WIDTH_CM,
  TWO_PI,
  waterWavelengthCm,
  type RippleTankParams,
} from '../../physics/interference.physics';
import {
  drawGrabAffordance,
  drawHaloLabel,
  drawSphere,
  PALETTE,
  shadeWaterPixelABGR,
  strokeShadedTube,
} from '../../render/materials';

export interface ProbeHistorySample {
  t: number;
  u1: number;
  u2: number;
  uTotal: number;
}

export interface RippleRenderState {
  t: number;
  params: RippleTankParams;
  probeXCm: number;
  probeYCm: number;
  isDraggingProbe: boolean;
  isHoveringProbe: boolean;
  showProbeHint: boolean;
  draggingSource: 's1' | 's2' | null;
  hoveringSource: 's1' | 's2' | null;
  showHyperbolas: boolean;
  probeHistory: ProbeHistorySample[];
}

export interface RippleTankGeometry {
  tankX: number;
  tankY: number;
  tankW: number;
  tankH: number;
  cmToPxX: (xCm: number) => number;
  cmToPxY: (yCm: number) => number;
  pxToCmX: (px: number) => number;
  pxToCmY: (py: number) => number;
}

const BUF_W = 240;
const BUF_H = 160;
const BUF_LEN = BUF_W * BUF_H;

const FONT_UI = '"Be Vietnam Pro", system-ui, sans-serif';
const FONT_MONO = '"JetBrains Mono", ui-monospace, monospace';

// Preallocated offscreen ripple buffers & distance grids (zero per-frame GC allocations)
let rippleCanvas: HTMLCanvasElement | null = null;
let rippleCtx: CanvasRenderingContext2D | null = null;
let rippleImageData: ImageData | null = null;
let ripplePixels32: Uint32Array | null = null;

let cachedDistSep = -1;
const r1Grid = new Float32Array(BUF_LEN);
const r2Grid = new Float32Array(BUF_LEN);
const invSqrt1Grid = new Float32Array(BUF_LEN);
const invSqrt2Grid = new Float32Array(BUF_LEN);
const heightField = new Float32Array(BUF_LEN);

// Cached background drafting grid
let cachedGridCanvas: HTMLCanvasElement | null = null;
let cachedGridKey = '';

function drawDraftingGrid(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number
): void {
  const key = `${width}x${height}`;
  if (!cachedGridCanvas || cachedGridKey !== key) {
    const off = cachedGridCanvas ?? document.createElement('canvas');
    off.width = width;
    off.height = height;
    const octx = off.getContext('2d');
    if (octx) {
      octx.fillStyle = PALETTE.paper;
      octx.fillRect(0, 0, width, height);

      octx.beginPath();
      octx.strokeStyle = 'rgba(110, 126, 146, 0.08)';
      octx.lineWidth = 1;
      for (let x = 24; x < width; x += 24) {
        if (x % 120 === 0) continue;
        const px = Math.floor(x) + 0.5;
        octx.moveTo(px, 0);
        octx.lineTo(px, height);
      }
      for (let y = 24; y < height; y += 24) {
        if (y % 120 === 0) continue;
        const py = Math.floor(y) + 0.5;
        octx.moveTo(0, py);
        octx.lineTo(width, py);
      }
      octx.stroke();

      octx.beginPath();
      octx.strokeStyle = 'rgba(110, 126, 146, 0.16)';
      octx.lineWidth = 1;
      for (let x = 120; x < width; x += 120) {
        const px = Math.floor(x) + 0.5;
        octx.moveTo(px, 0);
        octx.lineTo(px, height);
      }
      for (let y = 120; y < height; y += 120) {
        const py = Math.floor(y) + 0.5;
        octx.moveTo(0, py);
        octx.lineTo(width, py);
      }
      octx.stroke();
    }
    cachedGridCanvas = off;
    cachedGridKey = key;
  }
  ctx.drawImage(cachedGridCanvas, 0, 0, width, height);
}

function ensureRippleBuffers(separationCm: number): void {
  if (!rippleCanvas) {
    rippleCanvas = document.createElement('canvas');
    rippleCanvas.width = BUF_W;
    rippleCanvas.height = BUF_H;
    rippleCtx = rippleCanvas.getContext('2d');
    if (rippleCtx) {
      rippleImageData = rippleCtx.createImageData(BUF_W, BUF_H);
      ripplePixels32 = new Uint32Array(rippleImageData.data.buffer);
    }
  }

  if (Math.abs(cachedDistSep - separationCm) > 1e-6) {
    cachedDistSep = separationCm;
    const { s1, s2 } = getRippleSourcePositions(separationCm);
    let idx = 0;
    for (let py = 0; py < BUF_H; py++) {
      const yCm = ((py + 0.5) / BUF_H) * TANK_HEIGHT_CM;
      const dy1 = yCm - s1.yCm;
      const dy2 = yCm - s2.yCm;
      const dy1Sq = dy1 * dy1;
      const dy2Sq = dy2 * dy2;
      for (let px = 0; px < BUF_W; px++) {
        const xCm = ((px + 0.5) / BUF_W) * TANK_WIDTH_CM;
        const dx1 = xCm - s1.xCm;
        const dx2 = xCm - s2.xCm;
        const r1 = Math.sqrt(dx1 * dx1 + dy1Sq);
        const r2 = Math.sqrt(dx2 * dx2 + dy2Sq);
        r1Grid[idx] = r1;
        r2Grid[idx] = r2;
        invSqrt1Grid[idx] = 1 / Math.sqrt(r1 + RIPPLE_EPSILON_CM);
        invSqrt2Grid[idx] = 1 / Math.sqrt(r2 + RIPPLE_EPSILON_CM);
        idx++;
      }
    }
  }
}

export function getRippleTankGeometry(size: CanvasSize): RippleTankGeometry {
  const { width, height } = size;
  const stageTop = 58;
  const stageBottom = height - 68;
  const usableH = Math.max(240, stageBottom - stageTop);
  const usableW = Math.max(360, width - 48);

  // Strict 3:2 aspect ratio matching the 240x160 optical buffer
  let tankW = usableW;
  let tankH = tankW * (2 / 3);
  if (tankH > usableH) {
    tankH = usableH;
    tankW = tankH * 1.5;
  }

  const tankX = Math.floor((width - tankW) * 0.5);
  const tankY = Math.floor(stageTop + (usableH - tankH) * 0.5);

  return {
    tankX,
    tankY,
    tankW,
    tankH,
    cmToPxX: (xCm) => tankX + (xCm / TANK_WIDTH_CM) * tankW,
    cmToPxY: (yCm) => tankY + (yCm / TANK_HEIGHT_CM) * tankH,
    pxToCmX: (px) =>
      Math.max(0.5, Math.min(TANK_WIDTH_CM - 0.5, ((px - tankX) / tankW) * TANK_WIDTH_CM)),
    pxToCmY: (py) =>
      Math.max(0.5, Math.min(TANK_HEIGHT_CM - 0.5, ((py - tankY) / tankH) * TANK_HEIGHT_CM)),
  };
}

/** Draw overhead metallic vibrating bar + two physical dipping spheres S1, S2. */
function drawVibratingDipperAssembly(
  ctx: CanvasRenderingContext2D,
  geom: RippleTankGeometry,
  state: RippleRenderState
): void {
  const { tankX, tankW, cmToPxX, cmToPxY } = geom;
  const { s1, s2 } = getRippleSourcePositions(state.params.separationCm);
  const s1Px = { x: cmToPxX(s1.xCm), y: cmToPxY(s1.yCm) };
  const s2Px = { x: cmToPxX(s2.xCm), y: cmToPxY(s2.yCm) };

  const omega = TWO_PI * state.params.frequencyHz;
  const phase1 = Math.cos(-omega * state.t);
  const phase2 = Math.cos(-omega * state.t + state.params.deltaPhiRad);

  const barY = s1Px.y - 36;
  const barJitter = phase1 * 1.4;

  ctx.save();
  // Soft shadow cast onto water by overhead vibrating bar
  ctx.fillStyle = 'rgba(6, 18, 36, 0.28)';
  ctx.fillRect(tankX + 8, barY + 12, tankW - 16, 7);

  // Horizontal brushed-steel overhead support bar spanning the tank rim
  const barGrad = ctx.createLinearGradient(0, barY - 4, 0, barY + 5);
  barGrad.addColorStop(0, '#f1f5f9');
  barGrad.addColorStop(0.45, '#cbd5e1');
  barGrad.addColorStop(1, '#64748b');
  ctx.fillStyle = barGrad;
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(tankX - 6, barY - 4 + barJitter * 0.35, tankW + 12, 8.5, 2.5);
  ctx.fill();
  ctx.stroke();

  // Left & right tank-rim mounting clamps
  for (const cx of [tankX - 6, tankX + tankW - 6]) {
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.roundRect(cx, barY - 7, 12, 15, 2);
    ctx.fill();
    ctx.fillStyle = '#94a3b8';
    ctx.beginPath();
    ctx.arc(cx + 6, barY + 0.5, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Central oscillator drive housing clamped onto the bar
  const midX = (s1Px.x + s2Px.x) * 0.5;
  ctx.fillStyle = '#1e293b';
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.roundRect(midX - 18, barY - 9 + barJitter * 0.5, 36, 17, 3);
  ctx.fill();
  ctx.stroke();
  // Active green indicator LED on drive motor
  ctx.fillStyle = '#22c55e';
  ctx.beginPath();
  ctx.arc(midX, barY - 0.5 + barJitter * 0.5, 2.6, 0, Math.PI * 2);
  ctx.fill();

  // Draw the two physical dipping rods + metallic vibrating spheres
  const sources = [
    { id: 's1' as const, pt: s1Px, phase: phase1, label: 'S₁' },
    { id: 's2' as const, pt: s2Px, phase: phase2, label: 'S₂' },
  ];

  for (const src of sources) {
    const isActive =
      state.draggingSource === src.id || state.hoveringSource === src.id;
    const dipShift = src.phase * 2.2;
    const sphereR = 7.4 + src.phase * 0.9;

    // Sliding collar on overhead bar
    ctx.fillStyle = isActive ? PALETTE.blue : '#475569';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(src.pt.x - 6, barY - 6.5, 12, 13, 2);
    ctx.fill();
    ctx.stroke();

    // Vertical metallic dipper rod descending to water surface
    strokeShadedTube(
      ctx,
      () => {
        ctx.moveTo(src.pt.x, barY + 6);
        ctx.lineTo(src.pt.x, src.pt.y + dipShift);
      },
      3.4,
      '#cbd5e1',
      '#334155'
    );

    // Subtle meniscus ripple ring where dipper hits water
    ctx.strokeStyle = 'rgba(235, 248, 255, 0.72)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(src.pt.x, src.pt.y, sphereR + 3 + (src.phase + 1) * 2.2, 0, Math.PI * 2);
    ctx.stroke();

    // Physical 3D metallic vibrating dipper sphere
    drawSphere(ctx, '#cbd5e1', sphereR, src.pt.x, src.pt.y + dipShift);

    if (isActive) {
      drawGrabAffordance(ctx, src.pt.x, src.pt.y, sphereR + 2, true);
    }

    // Crisp floating halo label below dipper sphere
    drawHaloLabel(ctx, src.label, src.pt.x, src.pt.y + 19, {
      size: 11.5,
      color: '#f8fafc',
      mono: true,
      halo: 'rgba(10, 26, 48, 0.88)',
    });
  }

  ctx.restore();
}

/** Floating yellow marker buoy / mini duck bobbing visibly with local wave amplitude. */
function drawFloatingBuoy(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  uTotal: number,
  localEnvelopeRatio: number,
  t: number,
  hovered: boolean,
  dragging: boolean,
  showHint: boolean
): void {
  const clampedU = Math.max(-1.4, Math.min(1.4, uTotal));
  const bobScale = 1 + clampedU * 0.2;
  const bobOffsetY = -clampedU * 4.2;
  const tilt = Math.sin(t * 7.5) * localEnvelopeRatio * 0.14;

  ctx.save();
  // Water-surface contact ripple ring (widens on antinodes, tight & calm on nodes)
  const ringR = 12 + Math.abs(clampedU) * 7.5;
  ctx.strokeStyle =
    localEnvelopeRatio < 0.16
      ? 'rgba(226, 232, 240, 0.45)'
      : 'rgba(255, 251, 235, 0.82)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.ellipse(x, y + 3, ringR, ringR * 0.62, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Soft shadow on water beneath buoy
  ctx.fillStyle = 'rgba(5, 16, 32, 0.34)';
  ctx.beginPath();
  ctx.ellipse(x + 2, y + 5, 11.5 * bobScale, 7 * bobScale, 0, 0, Math.PI * 2);
  ctx.fill();

  // Buoy / mini floating duck geometry scaled by instantaneous wave height
  ctx.translate(x, y + bobOffsetY);
  ctx.rotate(tilt);
  ctx.scale(bobScale, bobScale);

  // Oval floating duck body (rich matte yellow with upper-left key light)
  const bodyGrad = ctx.createRadialGradient(-3, -3, 1.5, 0, 1, 11);
  bodyGrad.addColorStop(0, '#fef08a');
  bodyGrad.addColorStop(0.5, '#facc15');
  bodyGrad.addColorStop(1, '#ca8a04');
  ctx.fillStyle = bodyGrad;
  ctx.strokeStyle = '#713f12';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.ellipse(-1, 2, 10.5, 6.8, -0.06, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Subtle sculpted wing contour
  ctx.strokeStyle = 'rgba(161, 98, 7, 0.65)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.arc(-2.5, 2.2, 4.6, 0.3, Math.PI * 1.15);
  ctx.stroke();

  // Small tail flick on left
  ctx.fillStyle = '#eab308';
  ctx.beginPath();
  ctx.moveTo(-10, 0.5);
  ctx.lineTo(-13.5, -2.5);
  ctx.lineTo(-9.5, 3.8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Spherical head on front-right
  const headGrad = ctx.createRadialGradient(3.5, -6.5, 1, 5, -4.8, 6);
  headGrad.addColorStop(0, '#fef9c3');
  headGrad.addColorStop(0.55, '#facc15');
  headGrad.addColorStop(1, '#ca8a04');
  ctx.fillStyle = headGrad;
  ctx.strokeStyle = '#713f12';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(5.2, -4.6, 5.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Orange beak pointing right
  ctx.fillStyle = '#ea580c';
  ctx.strokeStyle = '#7c2d12';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(9.8, -5.4);
  ctx.lineTo(14.2, -4.1);
  ctx.lineTo(9.8, -2.7);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Crisp dark eye dot with specular glint
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.arc(6.8, -5.6, 1.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(6.5, -6.0, 0.4, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();

  // Grab affordance + one-time cue
  drawGrabAffordance(
    ctx,
    x,
    y + bobOffsetY,
    13,
    hovered || dragging
  );
  if (showHint) {
    drawHaloLabel(ctx, 'Kéo phao đo', x, y + bobOffsetY - 24, {
      size: 11,
      color: '#fef08a',
      halo: 'rgba(10, 26, 48, 0.92)',
    });
  }
}

/** Compact bottom-left side-view wave meter anchored inside the tank corner. */
function drawCornerWaveMeter(
  ctx: CanvasRenderingContext2D,
  geom: RippleTankGeometry,
  state: RippleRenderState,
  probeInfo: ReturnType<typeof evaluateRipplePoint>
): void {
  const cardW = 212;
  const cardH = 104;
  const cardX = geom.tankX + 12;
  const cardY = geom.tankY + geom.tankH - cardH - 12;

  ctx.save();
  // Translucent deep-slate marine instrument bezel (high contrast over shimmering water)
  ctx.fillStyle = 'rgba(12, 24, 42, 0.88)';
  ctx.strokeStyle = 'rgba(148, 179, 212, 0.55)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.roundRect(cardX, cardY, cardW, cardH, 5);
  ctx.fill();
  ctx.stroke();

  // Header row: Phao đo + local interference state + Δd
  ctx.font = `600 10.5px ${FONT_UI}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f8fafc';
  ctx.fillText('Phao đo', cardX + 9, cardY + 14);

  const status =
    probeInfo.localEnvelopeRatio > 0.9
      ? { text: 'Cực đại', color: '#f87171' }
      : probeInfo.localEnvelopeRatio < 0.16
        ? { text: 'Cực tiểu', color: '#94a3b8' }
        : { text: 'Trung gian', color: '#fbbf24' };

  ctx.textAlign = 'right';
  ctx.fillStyle = status.color;
  ctx.fillText(status.text, cardX + cardW - 9, cardY + 14);

  // Waveform plot region
  const gLeft = cardX + 9;
  const gTop = cardY + 25;
  const gW = cardW - 18;
  const gH = 56;
  const gMidY = gTop + gH * 0.5;

  ctx.fillStyle = 'rgba(6, 15, 28, 0.85)';
  ctx.strokeStyle = 'rgba(100, 116, 139, 0.4)';
  ctx.lineWidth = 1;
  ctx.fillRect(gLeft, gTop, gW, gH);
  ctx.strokeRect(gLeft + 0.5, gTop + 0.5, gW - 1, gH - 1);

  // Centerline
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
  ctx.beginPath();
  ctx.moveTo(gLeft, Math.round(gMidY) + 0.5);
  ctx.lineTo(gLeft + gW, Math.round(gMidY) + 0.5);
  ctx.stroke();

  // Scrolling u1, u2, uTotal curves
  const hist = state.probeHistory;
  if (hist.length >= 2) {
    const tNow = state.t;
    const windowSec = 2.2;
    const pxPerSec = gW / windowSec;
    const maxAmpRef =
      1 / Math.sqrt(probeInfo.d1Cm + RIPPLE_EPSILON_CM) +
      1 / Math.sqrt(probeInfo.d2Cm + RIPPLE_EPSILON_CM);
    const scaleY = (gH * 0.42) / Math.max(0.25, maxAmpRef);

    ctx.save();
    ctx.beginPath();
    ctx.rect(gLeft + 1, gTop + 1, gW - 2, gH - 2);
    ctx.clip();

    const drawCurve = (
      pick: (s: ProbeHistorySample) => number,
      color: string,
      lw: number,
      dashed: boolean
    ) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = lw;
      ctx.setLineDash(dashed ? [3, 2] : []);
      ctx.beginPath();
      let started = false;
      for (let i = hist.length - 1; i >= 0; i--) {
        const pt = hist[i];
        const age = tNow - pt.t;
        if (age > windowSec + 0.05) break;
        const xPos = gLeft + gW - age * pxPerSec;
        const yPos = gMidY - pick(pt) * scaleY;
        if (!started) {
          ctx.moveTo(xPos, yPos);
          started = true;
        } else {
          ctx.lineTo(xPos, yPos);
        }
      }
      ctx.stroke();
    };

    drawCurve((s) => s.u1, '#60a5fa', 1.15, true);
    drawCurve((s) => s.u2, '#f87171', 1.15, true);
    drawCurve((s) => s.uTotal, '#fde047', 1.9, false);
    ctx.restore();
  }

  // Bottom mini legend + Δd readout
  const legY = cardY + cardH - 11;
  ctx.font = `500 9.5px ${FONT_MONO}`;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#60a5fa';
  ctx.fillText('u₁', cardX + 9, legY);
  ctx.fillStyle = '#f87171';
  ctx.fillText('u₂', cardX + 28, legY);
  ctx.fillStyle = '#fde047';
  ctx.fillText('u', cardX + 47, legY);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#e2e8f0';
  ctx.fillText(
    `Δd = ${probeInfo.deltaDInLambda.toFixed(2)} λ`,
    cardX + cardW - 9,
    legY
  );
  ctx.restore();
}

export function renderRippleTankScene(
  ctx: CanvasRenderingContext2D,
  size: CanvasSize,
  state: RippleRenderState
): void {
  const { width, height } = size;
  drawDraftingGrid(ctx, width, height);

  const geom = getRippleTankGeometry(size);
  const { tankX, tankY, tankW, tankH, cmToPxX, cmToPxY } = geom;

  // Brushed-aluminum recessed ripple-tank tray frame
  ctx.save();
  ctx.fillStyle = 'rgba(15, 25, 40, 0.14)';
  ctx.beginPath();
  ctx.roundRect(tankX - 5, tankY - 4, tankW + 14, tankH + 14, 7);
  ctx.fill();

  const frameGrad = ctx.createLinearGradient(tankX - 6, tankY - 6, tankX - 6, tankY + tankH + 6);
  frameGrad.addColorStop(0, '#cbd5e1');
  frameGrad.addColorStop(0.5, '#94a3b8');
  frameGrad.addColorStop(1, '#475569');
  ctx.fillStyle = frameGrad;
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(tankX - 7, tankY - 7, tankW + 14, tankH + 14, 6);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // 1. Real-Time Normal-Mapped Shimmering Water (240x160 Uint32Array)
  ensureRippleBuffers(state.params.separationCm);
  if (rippleCtx && rippleImageData && ripplePixels32) {
    const lambda = waterWavelengthCm(state.params.frequencyHz);
    const k = lambda > 0 ? TWO_PI / lambda : 0;
    const phaseT = TWO_PI * state.params.frequencyHz * state.t;
    const dPhi = state.params.deltaPhiRad;

    // Pass 1: analytical two-source wave heightfield
    for (let i = 0; i < BUF_LEN; i++) {
      const u1 = invSqrt1Grid[i] * Math.cos(k * r1Grid[i] - phaseT);
      const u2 = invSqrt2Grid[i] * Math.cos(k * r2Grid[i] - phaseT + dPhi);
      const u = u1 + u2;
      heightField[i] = (u * 1.5) / (1 + 0.46 * Math.abs(u));
    }

    // Pass 2: finite-difference surface slopes (dh/dx, dh/dy) -> shadeWaterPixelABGR
    const slopeGain = 1.55;
    for (let py = 0; py < BUF_H; py++) {
      const rowOffset = py * BUF_W;
      const rowUp = py > 0 ? rowOffset - BUF_W : rowOffset;
      const rowDown = py < BUF_H - 1 ? rowOffset + BUF_W : rowOffset;
      for (let px = 0; px < BUF_W; px++) {
        const idx = rowOffset + px;
        const left = px > 0 ? idx - 1 : idx;
        const right = px < BUF_W - 1 ? idx + 1 : idx;
        const dhdx = (heightField[right] - heightField[left]) * 0.5 * slopeGain;
        const dhdy = (heightField[rowDown + px] - heightField[rowUp + px]) * 0.5 * slopeGain;
        ripplePixels32[idx] = shadeWaterPixelABGR(dhdx, dhdy, heightField[idx]);
      }
    }

    rippleCtx.putImageData(rippleImageData, 0, 0);
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(rippleCanvas!, tankX, tankY, tankW, tankH);
    ctx.restore();
  }

  // 2. Optional Hyperbola Overlay (crisp halo contrast over shimmering water)
  if (state.showHyperbolas) {
    const curves = computeInterferenceHyperbolas(state.params, 92);
    ctx.save();
    ctx.beginPath();
    ctx.rect(tankX + 1, tankY + 1, tankW - 2, tankH - 2);
    ctx.clip();

    for (const curve of curves) {
      if (curve.points.length < 2) continue;
      const trace = () => {
        ctx.beginPath();
        for (let i = 0; i < curve.points.length; i++) {
          const px = cmToPxX(curve.points[i].xCm);
          const py = cmToPxY(curve.points[i].yCm);
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
      };

      // Dark halo under-stroke so curves read clearly across bright sky-glare bands
      ctx.strokeStyle = 'rgba(8, 20, 38, 0.72)';
      ctx.lineWidth = curve.type === 'max' ? 4.0 : 3.2;
      ctx.setLineDash(curve.type === 'max' ? [] : [6, 5]);
      trace();
      ctx.stroke();

      ctx.strokeStyle = curve.type === 'max' ? '#ff5a52' : '#fbbf24';
      ctx.lineWidth = curve.type === 'max' ? 1.85 : 1.45;
      trace();
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.restore();

    // Compact top-right legend pill inside tank
    ctx.save();
    const legW = 148;
    const legH = 26;
    const legX = tankX + tankW - legW - 12;
    const legY = tankY + 12;
    ctx.fillStyle = 'rgba(12, 24, 42, 0.86)';
    ctx.strokeStyle = 'rgba(148, 179, 212, 0.5)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(legX, legY, legW, legH, 4);
    ctx.fill();
    ctx.stroke();

    const midY = legY + legH * 0.5;
    ctx.strokeStyle = '#ff5a52';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(legX + 10, midY);
    ctx.lineTo(legX + 24, midY);
    ctx.stroke();
    ctx.fillStyle = '#f8fafc';
    ctx.font = `500 10.5px ${FONT_UI}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('Cực đại', legX + 29, midY);

    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(legX + 82, midY);
    ctx.lineTo(legX + 96, midY);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillText('Cực tiểu', legX + 101, midY);
    ctx.restore();
  }

  // 3. Subtle path rays d1, d2 from S1 & S2 to Floating Buoy
  const { s1, s2 } = getRippleSourcePositions(state.params.separationCm);
  const s1Px = { x: cmToPxX(s1.xCm), y: cmToPxY(s1.yCm) };
  const s2Px = { x: cmToPxX(s2.xCm), y: cmToPxY(s2.yCm) };
  const probePx = { x: cmToPxX(state.probeXCm), y: cmToPxY(state.probeYCm) };
  const probeInfo = evaluateRipplePoint(
    state.probeXCm,
    state.probeYCm,
    state.t,
    state.params
  );

  ctx.save();
  ctx.strokeStyle = state.isDraggingProbe
    ? 'rgba(254, 240, 138, 0.88)'
    : 'rgba(226, 240, 255, 0.45)';
  ctx.lineWidth = state.isDraggingProbe ? 1.5 : 1.1;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(s1Px.x, s1Px.y);
  ctx.lineTo(probePx.x, probePx.y);
  ctx.moveTo(s2Px.x, s2Px.y);
  ctx.lineTo(probePx.x, probePx.y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // 4. Overhead Vibrating Bar & Two Physical Dipper Spheres S1, S2
  drawVibratingDipperAssembly(ctx, geom, state);

  // 5. Draggable Floating Yellow Marker Buoy / Mini Duck
  drawFloatingBuoy(
    ctx,
    probePx.x,
    probePx.y,
    probeInfo.uTotal,
    probeInfo.localEnvelopeRatio,
    state.t,
    state.isHoveringProbe,
    state.isDraggingProbe,
    state.showProbeHint
  );

  // Inner recessed dark tank lip shadow
  ctx.save();
  ctx.strokeStyle = 'rgba(5, 14, 28, 0.72)';
  ctx.lineWidth = 2;
  ctx.strokeRect(tankX + 1, tankY + 1, tankW - 2, tankH - 2);
  ctx.restore();

  // 6. Compact Side-View Wave Meter at Bottom-Left Corner of Tank
  drawCornerWaveMeter(ctx, geom, state, probeInfo);
}
