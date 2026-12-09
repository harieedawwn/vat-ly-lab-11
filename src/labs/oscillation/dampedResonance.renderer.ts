import {
  dampedEnvelope,
  resonanceAmplitude,
  sampleResonanceCurve,
  type DampedForcedParams,
  type DampedForcedState,
} from '../../physics/oscillation.physics';
import {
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
import {
  drawBrushedCeilingBracket,
  drawEngineeringGrid,
  drawVectorArrow,
  type DampedRenderOptions,
  type HistoryPoint,
} from './harmonic.renderer';

const FONT_MONO = '"JetBrains Mono", ui-monospace, monospace';

/** Brushed-metal cylindrical paper roller with rotating spoke ticks. */
function drawRotatingMetalRoller(
  ctx: CanvasRenderingContext2D,
  cx: number,
  topY: number,
  height: number,
  radius: number,
  rotationAngle: number
): void {
  ctx.save();
  // Soft drop contact shadow
  ctx.fillStyle = 'rgba(15, 25, 40, 0.16)';
  ctx.beginPath();
  ctx.roundRect(cx - radius + 3, topY + 4, radius * 2, height, radius * 0.45);
  ctx.fill();

  // Cylindrical brushed aluminum body (left-to-right metallic sheen)
  const grad = ctx.createLinearGradient(cx - radius, topY, cx + radius, topY);
  grad.addColorStop(0, '#64748b');
  grad.addColorStop(0.24, '#e2e8f0');
  grad.addColorStop(0.45, '#f8fafc');
  grad.addColorStop(0.75, '#94a3b8');
  grad.addColorStop(1, '#475569');
  ctx.fillStyle = grad;
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.roundRect(cx - radius, topY, radius * 2, height, 4);
  ctx.fill();
  ctx.stroke();

  // Horizontal rotating helical grip bands that scroll vertically/radially with angle
  ctx.strokeStyle = 'rgba(51, 65, 85, 0.28)';
  ctx.lineWidth = 1;
  const bandStep = 26;
  const phasePx = ((rotationAngle * 14) % bandStep + bandStep) % bandStep;
  for (let y = topY + 12 + phasePx; y < topY + height - 10; y += bandStep) {
    ctx.beginPath();
    ctx.moveTo(cx - radius + 2, y);
    ctx.lineTo(cx + radius - 2, y);
    ctx.stroke();
  }

  // Top & bottom axle end-caps with rotating orientation slot
  for (const capY of [topY - 6, topY + height + 6]) {
    ctx.fillStyle = '#475569';
    ctx.beginPath();
    ctx.arc(cx, capY, radius * 0.62, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Rotating radial spoke indicator on axle cap
    const rx = Math.cos(rotationAngle) * (radius * 0.44);
    const ry = Math.sin(rotationAngle) * (radius * 0.44);
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cx - rx, capY - ry);
    ctx.lineTo(cx + rx, capY + ry);
    ctx.stroke();
  }
  ctx.restore();
}

/** Sleek translucent viscous damping cylinder beside the damped oscillator. */
function drawViscousDamper(
  ctx: CanvasRenderingContext2D,
  x: number,
  topY: number,
  pistonY: number,
  bottomY: number,
  zeta: number
): void {
  const cylW = 20;
  const cylTop = topY + 26;
  const cylH = Math.max(48, bottomY - cylTop);

  ctx.save();
  // Fluid density tint scales cleanly with damping ratio (air -> light oil -> heavy shock absorber)
  const fluidAlpha = Math.min(0.42, 0.05 + zeta * 1.15);
  const fluidColor =
    zeta < 0.05
      ? `rgba(148, 163, 184, ${fluidAlpha})`
      : zeta < 0.16
        ? `rgba(217, 119, 6, ${fluidAlpha})`
        : `rgba(71, 85, 105, ${fluidAlpha + 0.08})`;

  // Glass/metal damper barrel
  ctx.fillStyle = fluidColor;
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.roundRect(x - cylW / 2, cylTop, cylW, cylH, 3);
  ctx.fill();
  ctx.stroke();

  // Piston rod from top anchor down to moving piston head
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(x, topY);
  ctx.lineTo(x, pistonY);
  ctx.stroke();

  // Piston head plate
  ctx.fillStyle = '#334155';
  ctx.fillRect(x - cylW / 2 + 2.5, pistonY - 3, cylW - 5, 6);
  ctx.restore();
}

/** Attached felt-tip marker nib linking spherical bob to the moving paper strip. */
function drawFeltTipMarker(
  ctx: CanvasRenderingContext2D,
  bobX: number,
  bobRadius: number,
  nibTipX: number,
  y: number
): void {
  ctx.save();
  const armStart = bobX + bobRadius - 2;
  const barrelEnd = nibTipX - 11;

  // Sleek metallic pen holder arm
  strokeShadedTube(
    ctx,
    () => {
      ctx.moveTo(armStart, y);
      ctx.lineTo(barrelEnd, y);
    },
    5.2,
    '#94a3b8',
    '#334155'
  );

  // Brass pen collar
  ctx.fillStyle = '#b45309';
  ctx.beginPath();
  ctx.roundRect(barrelEnd - 4, y - 4, 8, 8, 1.5);
  ctx.fill();

  // Tapered dark-blue felt-tip nib touching the paper strip
  ctx.beginPath();
  ctx.moveTo(barrelEnd + 4, y - 3.2);
  ctx.lineTo(nibTipX, y);
  ctx.lineTo(barrelEnd + 4, y + 3.2);
  ctx.closePath();
  ctx.fillStyle = PALETTE.blueDeep;
  ctx.fill();
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 0.8;
  ctx.stroke();

  // Fresh ink contact dot at nib tip
  ctx.fillStyle = PALETTE.blue;
  ctx.beginPath();
  ctx.arc(nibTipX, y, 2.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * Mode 2a: Tactile Damped Oscillator writing onto a moving textured paper strip
 * driven by rotating brushed-metal rollers.
 */
export function renderDampedScene(
  ctx: CanvasRenderingContext2D,
  size: CanvasSize,
  params: DampedForcedParams,
  state: DampedForcedState,
  history: HistoryPoint[],
  options: DampedRenderOptions
): void {
  const { width: w, height: h } = size;
  const isDark = options.isDark ?? isCanvasDarkMode();
  const theme = getCanvasTheme(isDark);
  drawEngineeringGrid(ctx, w, h, isDark);

  const topMargin = 54;
  const bottomMargin = 68;
  const availH = Math.max(220, h - topMargin - bottomMargin);
  const centerY = topMargin + availH * 0.51;
  const maxAmpPx = Math.min(availH * 0.34, 134);
  const pxPerCm = maxAmpPx / 15;

  const springX = Math.max(122, Math.min(205, w * 0.175));
  const anchorY = Math.max(topMargin + 4, centerY - maxAmpPx - 76);
  const bobRadius = 17;
  const massY = centerY - state.x * pxPerCm;

  // Paper strip geometry
  const paperLeft = springX + 68;
  const paperRight = w - 42;
  const paperW = Math.max(220, paperRight - paperLeft);
  const paperTop = centerY - maxAmpPx - 28;
  const paperH = (maxAmpPx + 28) * 2;
  const timeSpan = 8.5;
  const pxPerSec = (paperW - 18) / timeSpan;
  const rollerAngle = (state.t * pxPerSec) / 14;

  // 1. Moving textured paper strip + rotating metal rollers
  ctx.save();
  // Soft shadow underneath paper band
  ctx.fillStyle = 'rgba(15, 25, 40, 0.10)';
  ctx.fillRect(paperLeft + 2, paperTop + 4, paperW, paperH);

  // Warm matte cream paper surface
  ctx.fillStyle = '#fcfaf4';
  ctx.strokeStyle = '#b9c6d4';
  ctx.lineWidth = 1.2;
  ctx.fillRect(paperLeft, paperTop, paperW, paperH);
  ctx.strokeRect(paperLeft, paperTop, paperW, paperH);

  // Clip interior of paper strip for scrolling texture + curves
  ctx.save();
  ctx.beginPath();
  ctx.rect(paperLeft + 1, paperTop + 1, paperW - 2, paperH - 2);
  ctx.clip();

  // Subtle horizontal paper grain hairlines
  ctx.strokeStyle = 'rgba(180, 168, 142, 0.14)';
  ctx.lineWidth = 1;
  for (let gy = paperTop + 16; gy < paperTop + paperH; gy += 18) {
    ctx.beginPath();
    ctx.moveTo(paperLeft, gy);
    ctx.lineTo(paperRight, gy);
    ctx.stroke();
  }

  // Scrolling vertical time gridlines synced to state.t (moving rightward onto take-up roller)
  const gridSec = 1.0;
  const gridStepPx = gridSec * pxPerSec;
  const scrollOffset = ((state.t % gridSec) / gridSec) * gridStepPx;
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.30)';
  ctx.lineWidth = 1;
  for (let gx = paperLeft + scrollOffset; gx < paperRight; gx += gridStepPx) {
    ctx.beginPath();
    ctx.moveTo(gx, paperTop);
    ctx.lineTo(gx, paperTop + paperH);
    ctx.stroke();
  }

  // Center equilibrium baseline on paper
  ctx.strokeStyle = 'rgba(100, 116, 139, 0.5)';
  ctx.lineWidth = 1.1;
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.moveTo(paperLeft, centerY);
  ctx.lineTo(paperRight, centerY);
  ctx.stroke();
  ctx.setLineDash([]);

  const writeX = paperLeft + 14;
  const mapTimeX = (t: number) => writeX + (state.t - t) * pxPerSec;

  // Exponential damping envelope on paper (if enabled)
  if (options.showEnvelope && params.zeta > 0.001) {
    ctx.strokeStyle = PALETTE.amber;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 4]);
    for (const sign of [1, -1]) {
      ctx.beginPath();
      let started = false;
      const tMin = Math.max(0, state.t - timeSpan);
      const samples = 90;
      for (let i = 0; i <= samples; i++) {
        const ti = state.t - ((state.t - tMin) * i) / samples;
        const env = dampedEnvelope(ti, params.initialAmplitudeCm, params.f0, params.zeta);
        const px = mapTimeX(ti);
        const py = centerY - sign * env * pxPerCm;
        if (!started) {
          ctx.moveTo(px, py);
          started = true;
        } else {
          ctx.lineTo(px, py);
        }
      }
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }

  // Ink curve traced by the felt-tip marker nib
  ctx.beginPath();
  let started = false;
  for (let i = history.length - 1; i >= 0; i--) {
    const pt = history[i];
    if (state.t - pt.t > timeSpan + 0.15) break;
    const px = mapTimeX(pt.t);
    const py = centerY - pt.x * pxPerCm;
    if (!started) {
      ctx.moveTo(px, py);
      started = true;
    } else {
      ctx.lineTo(px, py);
    }
  }
  ctx.strokeStyle = PALETTE.blueDeep;
  ctx.lineWidth = 2.4;
  ctx.lineJoin = 'round';
  ctx.stroke();

  // Subtle paper wrap shading next to right take-up roller
  const wrapGrad = ctx.createLinearGradient(paperRight - 22, 0, paperRight, 0);
  wrapGrad.addColorStop(0, 'rgba(15, 25, 40, 0)');
  wrapGrad.addColorStop(1, 'rgba(15, 25, 40, 0.13)');
  ctx.fillStyle = wrapGrad;
  ctx.fillRect(paperRight - 22, paperTop, 22, paperH);
  ctx.restore();

  // Rotating brushed-metal take-up roller on right edge + guide roller on left edge
  drawRotatingMetalRoller(ctx, paperRight + 6, paperTop - 6, paperH + 12, 11, rollerAngle);
  drawRotatingMetalRoller(ctx, paperLeft - 6, paperTop - 4, paperH + 8, 5.5, rollerAngle * 1.9);

  // Direction indicator arrow above paper strip
  const arrowY = paperTop - 16;
  const arrowX1 = paperLeft + paperW * 0.42;
  const arrowX2 = arrowX1 + 44;
  ctx.strokeStyle = theme.muted;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(arrowX1, arrowY);
  ctx.lineTo(arrowX2, arrowY);
  ctx.lineTo(arrowX2 - 6, arrowY - 3.5);
  ctx.moveTo(arrowX2, arrowY);
  ctx.lineTo(arrowX2 - 6, arrowY + 3.5);
  ctx.stroke();
  drawHaloLabel(ctx, 'Băng giấy chuyển động', arrowX1 - 8, arrowY, {
    size: 11,
    color: theme.inkSoft,
    halo: theme.halo,
    align: 'right',
  });
  ctx.restore();

  // 2. Left oscillator apparatus: ceiling bracket + damper + 3D metallic spring + brass bob + felt-tip nib
  drawBrushedCeilingBracket(ctx, springX, anchorY, 96);

  // Side viscous damper connected via crossbar to bob
  if (params.zeta > 0.005) {
    const damperX = springX - 38;
    const damperBottom = Math.min(h - bottomMargin - 16, centerY + maxAmpPx + 18);
    drawViscousDamper(ctx, damperX, anchorY + 15, massY, damperBottom, params.zeta);
    // Horizontal tie bar linking damper piston to bob
    ctx.save();
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(damperX, massY);
    ctx.lineTo(springX - bobRadius + 2, massY);
    ctx.stroke();
    ctx.restore();
  }

  // Helical metallic spring
  drawMetallicSpring(ctx, springX, anchorY + 22, springX, massY - bobRadius + 1, 12, 13);

  // Attached felt-tip marker nib touching the moving paper strip cleanly past the left roller
  drawFeltTipMarker(ctx, springX, bobRadius, writeX, massY);

  // 3D brass spherical bob
  drawSphere(ctx, '#c98a1a', bobRadius, springX, massY);

  // Optional v & a vectors (box-free halo labels)
  if (options.showVectors) {
    const w0 = Math.PI * 2 * params.f0;
    const vRef = Math.max(1, params.initialAmplitudeCm * w0);
    const aRef = Math.max(1, params.initialAmplitudeCm * w0 * w0);
    const vLen = Math.max(-72, Math.min(72, (state.v / vRef) * 68));
    const aLen = Math.max(-68, Math.min(68, (state.a / aRef) * 62));

    drawVectorArrow(ctx, springX - 18, massY, springX - 18, massY - vLen, theme.red, 'v', -10);
    drawVectorArrow(ctx, springX + 24, massY, springX + 24, massY - aLen, theme.green, 'a', 10);
  }

  // Clean equilibrium label
  drawHaloLabel(ctx, 'O', springX - 58, centerY, {
    size: 11,
    color: theme.muted,
    halo: theme.halo,
    mono: true,
    align: 'right',
  });
}

/**
 * Mode 2b: Forced Oscillation & Resonance with brushed-metal frequency generator,
 * eccentric cam driver, 3D metallic spring + bob, and live A(f) resonance curve.
 */
export function renderResonanceScene(
  ctx: CanvasRenderingContext2D,
  size: CanvasSize,
  params: DampedForcedParams,
  state: DampedForcedState,
  measuredAmpCm: number,
  options: DampedRenderOptions
): void {
  const { width: w, height: h } = size;
  const isDark = options.isDark ?? isCanvasDarkMode();
  const theme = getCanvasTheme(isDark);
  drawEngineeringGrid(ctx, w, h, isDark);

  const topMargin = 54;
  const bottomMargin = 68;
  const availH = Math.max(220, h - topMargin - bottomMargin);
  const isAtResonance = Math.abs(params.fDrive - params.f0) <= 0.04;

  const hasCurve = options.showResonanceCurve;
  const oscX = hasCurve ? Math.max(150, w * 0.21) : w * 0.5;
  const genW = 148;
  const genH = 66;
  const genX = oscX - genW / 2;
  const genY = topMargin + 8;

  // 1. Brushed-metal frequency generator casing
  drawMetalCasing(ctx, genX, genY, genW, genH, !isAtResonance);

  // If at resonance, override LED with vivid resonance pulse ring + crisp badge
  ctx.save();
  if (isAtResonance) {
    const lx = genX + genW - 16;
    const ly = genY + 14;
    ctx.strokeStyle = PALETTE.red;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(lx, ly, 6.5, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = PALETTE.red;
    ctx.beginPath();
    ctx.arc(lx, ly, 3.8, 0, Math.PI * 2);
    ctx.fill();
  }

  // Recessed mini digital LCD screen on generator front panel
  const lcdX = genX + 14;
  const lcdY = genY + 14;
  const lcdW = 84;
  const lcdH = 26;
  ctx.fillStyle = '#0f1c2b';
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(lcdX, lcdY, lcdW, lcdH, 3);
  ctx.fill();
  ctx.stroke();

  ctx.font = `600 12.5px ${FONT_MONO}`;
  ctx.fillStyle = isAtResonance ? '#fbbf24' : '#4ade80';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${params.fDrive.toFixed(2)} Hz`, lcdX + lcdW / 2, lcdY + lcdH / 2 + 0.5);

  // Rotary frequency tuning knob on right side of generator
  const knobX = genX + genW - 24;
  const knobY = genY + 44;
  const knobR = 11;
  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.arc(knobX, knobY, knobR, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  const knobAng = -Math.PI * 0.75 + ((params.fDrive - 0.2) / 2.0) * Math.PI * 1.5;
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(knobX, knobY);
  ctx.lineTo(knobX + Math.cos(knobAng) * (knobR - 2.5), knobY + Math.sin(knobAng) * (knobR - 2.5));
  ctx.stroke();

  // Generator nameplate label
  ctx.font = `600 9.5px "Be Vietnam Pro", sans-serif`;
  ctx.fillStyle = '#334155';
  ctx.textAlign = 'left';
  ctx.fillText('MÁY PHÁT TẦN SỐ', lcdX, genY + genH - 12);
  ctx.restore();

  // Eccentric rotating cam disk below generator driving the spring
  const camY = genY + genH + 18;
  const camR = 14;
  const driveDispPx = Math.cos(state.drivePhase) * 11;
  const camPinX = oscX + Math.sin(state.drivePhase) * 9;
  const camPinY = camY - Math.cos(state.drivePhase) * 9;
  const springTopY = camY + 26 - driveDispPx;

  ctx.save();
  ctx.fillStyle = '#cbd6e2';
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.arc(oscX, camY, camR, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Connecting push-rod from eccentric pin to spring top collar
  strokeShadedTube(
    ctx,
    () => {
      ctx.moveTo(camPinX, camPinY);
      ctx.lineTo(oscX, springTopY);
    },
    3.8,
    '#94a3b8',
    '#334155'
  );
  drawSphere(ctx, PALETTE.red, 4.2, camPinX, camPinY);

  // Spring-mass oscillator equilibrium & scaling
  const oscBottomLimit = h - bottomMargin - 24;
  const centerY = (springTopY + 52 + oscBottomLimit) * 0.5;
  const maxVisualPx = Math.min(115, (oscBottomLimit - centerY) * 0.88);
  const peakTheoretical = resonanceAmplitude(params.f0, params.f0, params.zeta);
  const displayMaxCm = Math.max(16, Math.min(26, peakTheoretical * 1.08));
  const pxPerCm = maxVisualPx / displayMaxCm;

  const clampedX = Math.max(-displayMaxCm, Math.min(displayMaxCm, state.x));
  const massY = centerY - clampedX * pxPerCm;
  const bobRadius = 17;

  // Equilibrium & live measured amplitude guides
  ctx.save();
  ctx.strokeStyle = 'rgba(100, 116, 139, 0.45)';
  ctx.lineWidth = 1.1;
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.moveTo(oscX - 58, centerY);
  ctx.lineTo(oscX + 58, centerY);
  ctx.stroke();

  if (measuredAmpCm > 0.3) {
    const ampPx = Math.min(maxVisualPx, measuredAmpCm * pxPerCm);
    ctx.strokeStyle = isAtResonance
      ? 'rgba(217, 45, 32, 0.55)'
      : 'rgba(28, 126, 214, 0.45)';
    ctx.setLineDash([3, 3]);
    for (const sign of [1, -1]) {
      ctx.beginPath();
      ctx.moveTo(oscX - 42, centerY - sign * ampPx);
      ctx.lineTo(oscX + 42, centerY - sign * ampPx);
      ctx.stroke();
    }
  }
  ctx.setLineDash([]);
  ctx.restore();

  // 3D metallic helical coil spring + brass spherical bob
  drawMetallicSpring(ctx, oscX, springTopY, oscX, massY - bobRadius + 1, 12, 13);
  drawSphere(ctx, isAtResonance ? '#d97706' : '#c98a1a', bobRadius, oscX, massY);

  if (isAtResonance) {
    ctx.save();
    ctx.strokeStyle = PALETTE.red;
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.arc(oscX, massY, bobRadius + 6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
    drawHaloLabel(ctx, 'Cộng hưởng!', oscX, genY - 12, {
      size: 12.5,
      color: theme.red,
      halo: theme.halo,
    });
  }

  drawHaloLabel(ctx, 'O', oscX - 66, centerY, {
    size: 11,
    color: theme.muted,
    halo: theme.halo,
    mono: true,
    align: 'right',
  });

  // 2. Real-time A(f) Resonance Curve on the right
  if (!hasCurve) return;

  const plotX = Math.max(oscX + 106, w * 0.36);
  const plotRight = w - 28;
  const plotW = Math.max(240, plotRight - plotX);
  const plotTop = topMargin + 16;
  const plotH = Math.max(200, availH - 36);
  const plotBottom = plotTop + plotH;

  const padL = 44;
  const padR = 18;
  const padT = 26;
  const padB = 34;
  const innerX = plotX + padL;
  const innerY = plotTop + padT;
  const innerW = Math.max(120, plotW - padL - padR);
  const innerH = Math.max(100, plotH - padT - padB);

  const fMin = 0.2;
  const fMax = 2.2;
  const curvePts = sampleResonanceCurve(fMin, fMax, params.f0, params.zeta, 180);
  const maxCurveA = Math.max(
    14,
    ...curvePts.map((p) => p.amplitudeCm)
  ) * 1.14;

  const mapF = (f: number) => innerX + ((f - fMin) / (fMax - fMin)) * innerW;
  const mapA = (a: number) => innerY + innerH - (Math.min(a, maxCurveA) / maxCurveA) * innerH;

  ctx.save();
  // Clean drafting frame
  ctx.fillStyle = theme.surface;
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(plotX, plotTop, plotW, plotH, 8);
  ctx.fill();
  ctx.stroke();

  // Light inner gridlines
  ctx.strokeStyle = theme.gridSubtle;
  ctx.lineWidth = 1;
  for (let i = 1; i <= 4; i++) {
    const gy = innerY + (innerH * i) / 5;
    ctx.beginPath();
    ctx.moveTo(innerX, gy);
    ctx.lineTo(innerX + innerW, gy);
    ctx.stroke();
  }
  for (let fTick = 0.4; fTick <= 2.01; fTick += 0.4) {
    const gx = mapF(fTick);
    ctx.beginPath();
    ctx.moveTo(gx, innerY);
    ctx.lineTo(gx, innerY + innerH);
    ctx.stroke();
  }

  // Subtle shaded fill beneath resonance curve
  ctx.beginPath();
  ctx.moveTo(mapF(curvePts[0].f), innerY + innerH);
  for (const pt of curvePts) {
    ctx.lineTo(mapF(pt.f), mapA(pt.amplitudeCm));
  }
  ctx.lineTo(mapF(curvePts[curvePts.length - 1].f), innerY + innerH);
  ctx.closePath();
  ctx.fillStyle = isAtResonance
    ? isDark
      ? 'rgba(248, 113, 113, 0.14)'
      : 'rgba(217, 45, 32, 0.09)'
    : isDark
      ? 'rgba(96, 165, 250, 0.12)'
      : 'rgba(28, 126, 214, 0.08)';
  ctx.fill();

  // Natural frequency f0 vertical dashed line
  const f0X = mapF(params.f0);
  ctx.strokeStyle = theme.red;
  ctx.lineWidth = 1.4;
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.moveTo(f0X, innerY);
  ctx.lineTo(f0X, innerY + innerH);
  ctx.stroke();
  ctx.setLineDash([]);

  // Theoretical resonance curve A(f)
  ctx.beginPath();
  curvePts.forEach((pt, idx) => {
    const px = mapF(pt.f);
    const py = mapA(pt.amplitudeCm);
    if (idx === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.strokeStyle = theme.blue;
  ctx.lineWidth = 2.4;
  ctx.stroke();

  // Axes
  ctx.strokeStyle = theme.axis;
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(innerX, innerY);
  ctx.lineTo(innerX, innerY + innerH);
  ctx.lineTo(innerX + innerW, innerY + innerH);
  ctx.stroke();

  // X-axis tick labels
  ctx.font = `500 10.5px ${FONT_MONO}`;
  ctx.fillStyle = theme.muted;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  for (let fTick = 0.4; fTick <= 2.01; fTick += 0.4) {
    ctx.fillText(fTick.toFixed(1), mapF(fTick), innerY + innerH + 6);
  }

  // Y-axis tick labels
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  const yStep = maxCurveA > 20 ? 5 : 4;
  for (let aTick = yStep; aTick < maxCurveA * 0.96; aTick += yStep) {
    ctx.fillText(String(aTick), innerX - 7, mapA(aTick));
  }

  // Current operating point on A(f) curve
  const steadyA = resonanceAmplitude(params.fDrive, params.f0, params.zeta);
  const curFx = mapF(params.fDrive);
  const curAy = mapA(steadyA);

  ctx.strokeStyle = isAtResonance
    ? 'rgba(248, 113, 113, 0.55)'
    : 'rgba(217, 119, 6, 0.5)';
  ctx.lineWidth = 1.2;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(curFx, innerY + innerH);
  ctx.lineTo(curFx, curAy);
  ctx.lineTo(innerX, curAy);
  ctx.stroke();
  ctx.setLineDash([]);

  // Vivid resonance ring + operating bead
  if (isAtResonance) {
    ctx.strokeStyle = 'rgba(217, 45, 32, 0.35)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(curFx, curAy, 11, 0, Math.PI * 2);
    ctx.stroke();
  }
  drawSphere(ctx, isAtResonance ? PALETTE.red : PALETTE.amber, 6.5, curFx, curAy);

  // Live measured amplitude hollow ring at fDrive
  const measY = mapA(measuredAmpCm);
  ctx.strokeStyle = theme.blue;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(curFx, measY, 4.5, 0, Math.PI * 2);
  ctx.stroke();

  // Clean halo labels
  drawHaloLabel(ctx, 'A (cm)', innerX + 6, innerY - 11, {
    size: 11,
    color: theme.inkSoft,
    halo: theme.surface,
    align: 'left',
  });
  drawHaloLabel(ctx, 'f (Hz)', innerX + innerW, plotBottom - 10, {
    size: 11,
    color: theme.inkSoft,
    halo: theme.surface,
    align: 'right',
  });
  drawHaloLabel(ctx, `f₀ = ${params.f0.toFixed(2)}`, f0X, innerY + 12, {
    size: 11,
    color: theme.red,
    halo: theme.surface,
    mono: true,
  });

  if (isAtResonance) {
    drawHaloLabel(ctx, 'Cộng hưởng!', curFx, Math.max(innerY + 26, curAy - 20), {
      size: 12.5,
      color: theme.red,
      halo: theme.surface,
    });
  }
  ctx.restore();
}
