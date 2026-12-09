import {
  analyzeStandingWave,
  computeStandingBlurFactor,
  evaluateStandingWave,
  wavelengthCm,
  type StandingWaveParams,
} from '../../physics/waves.physics';
import {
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
  drawVelocityArrow,
  drawVerticalDriverUnit,
  drawWavesGrid,
} from './travelingWaves.renderer';

export interface StandingRenderOptions {
  showIncident: boolean;
  showReflected: boolean;
  showNodesAntinodes: boolean;
  speedMultiplier: number;
  isDark?: boolean;
}

/** Realistic brushed-metal right laboratory stand (fixed clamp with thumbscrew OR sliding ring on vertical rod). */
function drawRightMetalStand(
  ctx: CanvasRenderingContext2D,
  standX: number,
  centerY: number,
  maxAmpPx: number,
  boundary: StandingWaveParams['boundary'],
  freeEndY: number
): void {
  const rodTop = centerY - maxAmpPx - 28;
  const rodBottom = centerY + maxAmpPx + 36;
  const baseW = 54;
  const baseH = 12;

  ctx.save();
  // Weighted brushed cast-metal base foot
  ctx.fillStyle = 'rgba(15, 25, 40, 0.18)';
  ctx.beginPath();
  ctx.roundRect(standX - baseW / 2 + 2, rodBottom + 2, baseW, baseH, 3);
  ctx.fill();

  const baseGrad = ctx.createLinearGradient(
    standX - baseW / 2,
    rodBottom,
    standX - baseW / 2,
    rodBottom + baseH
  );
  baseGrad.addColorStop(0, '#cbd6e2');
  baseGrad.addColorStop(0.5, '#94a3b8');
  baseGrad.addColorStop(1, '#475569');
  ctx.fillStyle = baseGrad;
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.roundRect(standX - baseW / 2, rodBottom, baseW, baseH, 3);
  ctx.fill();
  ctx.stroke();

  // Polished cylindrical steel vertical guide rod
  strokeShadedTube(
    ctx,
    () => {
      ctx.moveTo(standX, rodTop);
      ctx.lineTo(standX, rodBottom);
    },
    7.5,
    '#cbd5e1',
    '#475569'
  );

  // Top brushed chrome end cap
  ctx.fillStyle = '#64748b';
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.roundRect(standX - 7, rodTop - 4, 14, 7, 2);
  ctx.fill();
  ctx.stroke();

  if (boundary === 'fixed-fixed') {
    // Fixed machined metal clamp block + knurled brass thumbscrew at equilibrium
    const clampGrad = ctx.createLinearGradient(
      standX - 10,
      centerY - 12,
      standX + 12,
      centerY + 12
    );
    clampGrad.addColorStop(0, '#eef3f8');
    clampGrad.addColorStop(0.5, '#94a3b8');
    clampGrad.addColorStop(1, '#475569');
    ctx.fillStyle = clampGrad;
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.roundRect(standX - 10, centerY - 11, 20, 22, 3);
    ctx.fill();
    ctx.stroke();

    // Knurled brass thumbscrew on right side of clamp
    ctx.fillStyle = '#d97706';
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(standX + 10, centerY - 5, 10, 10, 2);
    ctx.fill();
    ctx.stroke();

    // Anchor eyelet pin holding cord
    drawSphere(ctx, '#334155', 5, standX - 6, centerY);
  } else {
    // Sliding metallic ring collar gliding freely along vertical steel rod
    const ringGrad = ctx.createLinearGradient(
      standX - 11,
      freeEndY - 6,
      standX + 11,
      freeEndY + 6
    );
    ringGrad.addColorStop(0, '#fde68a');
    ringGrad.addColorStop(0.5, '#d97706');
    ringGrad.addColorStop(1, '#78350f');
    ctx.fillStyle = ringGrad;
    ctx.strokeStyle = '#451a03';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.roundRect(standX - 10.5, freeEndY - 5.5, 21, 11, 4);
    ctx.fill();
    ctx.stroke();

    // Specular highlight band on sliding ring
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(standX - 7, freeEndY - 3);
    ctx.lineTo(standX + 7, freeEndY - 3);
    ctx.stroke();

    drawSphere(ctx, PALETTE.amber, 4.5, standX - 10, freeEndY);
  }
  ctx.restore();
}

/**
 * Physically accurate Persistence-of-Vision (PoV) motion blur for high-frequency standing waves.
 * Uses uniform harmonic phase slices (naturally producing the exact arcsine dwell-time distribution
 * P(y) ∝ 1 / sqrt(A(x)^2 - y^2)), fine vertical shutter fibers, crisp turning-point caustic edges,
 * and tight node pinching without artificial neon glow.
 */
function drawStandingMotionBlur(
  ctx: CanvasRenderingContext2D,
  leftX: number,
  stringEndX: number,
  centerY: number,
  pxPerCmY: number,
  L: number,
  k: number,
  params: StandingWaveParams,
  t: number,
  blur: number,
  isDark: boolean,
  theme: CanvasTheme
): void {
  const spanPx = stringEndX - leftX;
  const segments = 240;
  const ampPeakCm = 2 * params.amplitudeCm;
  const fixedFixed = params.boundary === 'fixed-fixed';

  // Precompute spatial envelope A(x) along the string
  const xs = new Float64Array(segments + 1);
  const envPy = new Float64Array(segments + 1);
  for (let i = 0; i <= segments; i++) {
    const frac = i / segments;
    const xCm = L * frac;
    const spatial = fixedFixed
      ? Math.abs(Math.sin(k * (xCm - L)))
      : Math.abs(Math.cos(k * (xCm - L)));
    xs[i] = leftX + frac * spanPx;
    envPy[i] = ampPeakCm * spatial * pxPerCmY;
  }

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // 1. Subtle translucent antinode swept body fill
  ctx.beginPath();
  for (let i = 0; i <= segments; i++) {
    const px = xs[i];
    const py = centerY - envPy[i];
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  for (let i = segments; i >= 0; i--) {
    ctx.lineTo(xs[i], centerY + envPy[i]);
  }
  ctx.closePath();
  ctx.fillStyle = isDark
    ? `rgba(226, 232, 240, ${(0.085 * blur).toFixed(4)})`
    : `rgba(30, 58, 95, ${(0.065 * blur).toFixed(4)})`;
  ctx.fill();

  // 2. Silky vertical shutter-sweep fibers across antinode interior (thinner where speed is highest)
  const fiberStepPx = 3.2;
  const fiberCount = Math.max(40, Math.floor(spanPx / fiberStepPx));
  ctx.lineWidth = 1.05;
  for (let i = 1; i < fiberCount; i++) {
    const frac = i / fiberCount;
    const xCm = L * frac;
    const spatial = fixedFixed
      ? Math.abs(Math.sin(k * (xCm - L)))
      : Math.abs(Math.cos(k * (xCm - L)));
    const ePx = ampPeakCm * spatial * pxPerCmY;
    if (ePx < 2.2) continue;

    const px = leftX + frac * spanPx;
    // Ultra-subtle live high-frequency shimmer
    const shimmer = 0.78 + 0.22 * Math.sin(t * 74 + i * 0.65);
    const alpha = (isDark ? 0.13 : 0.115) * blur * shimmer;
    ctx.strokeStyle = isDark
      ? `rgba(226, 232, 240, ${alpha.toFixed(4)})`
      : `rgba(30, 64, 115, ${alpha.toFixed(4)})`;
    ctx.beginPath();
    ctx.moveTo(px, centerY - ePx + 1);
    ctx.lineTo(px, centerY + ePx - 1);
    ctx.stroke();
  }

  // 3. Uniform-phase harmonic exposure stack (N = 24):
  // cos((m + 0.5) * pi / N) naturally clusters at turning points ±A(x) -> exact arcsine dwell density!
  const phaseSamples = 24;
  for (let m = 0; m < phaseSamples; m++) {
    const theta = ((m + 0.5) / phaseSamples) * Math.PI;
    // Slight live micro-phase drift keeps high-frequency blur visibly alive
    const cosVal = Math.cos(theta + Math.sin(t * 88 + m * 1.37) * 0.015);
    const edgeWeight = Math.abs(cosVal); // 1 near turning point, 0 at center
    const sliceAlpha =
      blur *
      (isDark
        ? 0.045 + 0.115 * edgeWeight * edgeWeight
        : 0.042 + 0.11 * edgeWeight * edgeWeight);

    ctx.strokeStyle = isDark
      ? `rgba(241, 245, 249, ${sliceAlpha.toFixed(4)})`
      : `rgba(30, 58, 95, ${sliceAlpha.toFixed(4)})`;
    ctx.lineWidth = 1.35 + edgeWeight * 0.85;

    ctx.beginPath();
    for (let i = 0; i <= segments; i++) {
      const px = xs[i];
      const py = centerY - envPy[i] * cosVal;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }

  // 4. Crisp turning-point caustic rims along +A(x) and -A(x) (where instantaneous velocity = 0)
  for (const sign of [-1, 1] as const) {
    // Soft structural backing rim
    ctx.strokeStyle = isDark
      ? `rgba(148, 163, 184, ${(0.42 * blur).toFixed(4)})`
      : `rgba(29, 78, 137, ${(0.34 * blur).toFixed(4)})`;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    for (let i = 0; i <= segments; i++) {
      const microVib =
        envPy[i] > 2.5
          ? Math.sin(t * 105 + i * 0.42 + (sign > 0 ? 0 : 1.7)) * 0.55 * blur
          : 0;
      const py = centerY + sign * (envPy[i] + microVib);
      if (i === 0) ctx.moveTo(xs[i], py);
      else ctx.lineTo(xs[i], py);
    }
    ctx.stroke();

    // Razor-crisp bright turning edge (luminous silver-white in Dark Mode, deep steel-slate in Light Mode)
    ctx.strokeStyle = isDark
      ? `rgba(248, 250, 252, ${(0.88 * blur).toFixed(4)})`
      : `rgba(15, 23, 42, ${(0.76 * blur).toFixed(4)})`;
    ctx.lineWidth = 1.65;
    ctx.beginPath();
    for (let i = 0; i <= segments; i++) {
      const microVib =
        envPy[i] > 2.5
          ? Math.sin(t * 105 + i * 0.42 + (sign > 0 ? 0 : 1.7)) * 0.55 * blur
          : 0;
      const py = centerY + sign * (envPy[i] + microVib);
      if (i === 0) ctx.moveTo(xs[i], py);
      else ctx.lineTo(xs[i], py);
    }
    ctx.stroke();

    // Fine metallic specular glint right inside the rim on Light Mode
    if (!isDark) {
      ctx.strokeStyle = `rgba(96, 165, 250, ${(0.32 * blur).toFixed(4)})`;
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      for (let i = 0; i <= segments; i++) {
        const py = centerY + sign * Math.max(0, envPy[i] - 1.2);
        if (i === 0) ctx.moveTo(xs[i], py);
        else ctx.lineTo(xs[i], py);
      }
      ctx.stroke();
    }
  }

  // 5. Crisp pinched-waist reinforcement at nodes (where string remains stationary & solid)
  for (let i = 1; i < segments; i++) {
    if (envPy[i] <= 2.4 && envPy[i] <= envPy[i - 1] && envPy[i] <= envPy[i + 1]) {
      ctx.fillStyle = isDark ? '#f8fafc' : theme.ink;
      ctx.beginPath();
      ctx.arc(xs[i], centerY, 2.3 * blur, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}

/**
 * Mode 3: Tactile Standing Wave ("Sóng dừng")
 * Supports 0.5 - 30.0 Hz with physically accurate Persistence-of-Vision motion blur at high visual frequencies.
 */
export function renderStandingScene(
  ctx: CanvasRenderingContext2D,
  size: CanvasSize,
  t: number,
  params: StandingWaveParams,
  options: StandingRenderOptions
): void {
  const { width, height } = size;
  const isDark = options.isDark ?? isCanvasDarkMode();
  const theme = getCanvasTheme(isDark);
  drawWavesGrid(ctx, width, height, isDark);

  const stageTop = 78;
  const stageBottom = height - 74;
  const usableH = Math.max(180, stageBottom - stageTop);
  const centerY = stageTop + usableH * 0.52;

  const driverBoxX = 24;
  const leftX = 122;
  const rightX = width - 64;
  const spanPx = Math.max(240, rightX - leftX);
  const L = params.lengthCm;
  const pxPerCmX = spanPx / L;

  const maxResultantPx = Math.min(usableH * 0.35, 155);
  const pxPerCmY = maxResultantPx / 20;
  const resultantAmpPx = 2 * params.amplitudeCm * pxPerCmY;

  const xToPx = (xCm: number) => leftX + xCm * pxPerCmX;
  const yToPy = (yCm: number) => centerY - yCm * pxPerCmY;

  const analysis = analyzeStandingWave(params);
  const segments = 240;
  const lambda = wavelengthCm(params.speedCmS, params.frequencyHz);
  const k = lambda > 0 ? (Math.PI * 2) / lambda : 0;

  const fVisual = params.frequencyHz * Math.max(0.01, options.speedMultiplier);
  const blurFactor = computeStandingBlurFactor(fVisual);

  const stringEndX = params.boundary === 'fixed-fixed' ? rightX - 6 : rightX - 10;
  const mapCordX = (xCm: number) => leftX + (xCm / L) * (stringEndX - leftX);

  // Horizontal equilibrium axis & faint stationary envelope outline (fades softly as PoV envelope takes over)
  ctx.save();
  ctx.strokeStyle = isDark
    ? 'rgba(148, 163, 184, 0.36)'
    : 'rgba(100, 116, 139, 0.45)';
  ctx.lineWidth = 1.1;
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.moveTo(leftX, Math.round(centerY) + 0.5);
  ctx.lineTo(rightX, Math.round(centerY) + 0.5);
  ctx.stroke();

  if (blurFactor < 0.85) {
    const dashedEnvAlpha = (1 - blurFactor * 0.9) * (isDark ? 0.38 : 0.55);
    ctx.strokeStyle = isDark
      ? `rgba(148, 163, 184, ${dashedEnvAlpha.toFixed(3)})`
      : `rgba(148, 163, 184, ${dashedEnvAlpha.toFixed(3)})`;
    ctx.lineWidth = 1.15;
    ctx.setLineDash([3, 4]);
    for (const sign of [1, -1]) {
      ctx.beginPath();
      for (let i = 0; i <= segments; i++) {
        const xCm = (L * i) / segments;
        const spatialFactor =
          params.boundary === 'fixed-fixed'
            ? Math.abs(Math.sin(k * (xCm - L)))
            : Math.abs(Math.cos(k * (xCm - L)));
        const envCm = 2 * params.amplitudeCm * spatialFactor;
        const px = mapCordX(xCm);
        const py = yToPy(sign * envCm);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
  }
  ctx.setLineDash([]);
  ctx.restore();

  // Optional Incident wave (translucent cobalt blue dashed, moving rightward)
  if (options.showIncident) {
    ctx.save();
    ctx.strokeStyle = isDark
      ? 'rgba(96, 165, 250, 0.78)'
      : 'rgba(28, 126, 214, 0.72)';
    ctx.lineWidth = 2.0;
    ctx.setLineDash([7, 4]);
    ctx.beginPath();
    for (let i = 0; i <= segments; i++) {
      const xCm = (L * i) / segments;
      const { yInc } = evaluateStandingWave(xCm, t, params);
      const px = mapCordX(xCm);
      const py = yToPy(yInc);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  // Optional Reflected wave (translucent vivid orange dashed, moving leftward)
  if (options.showReflected) {
    ctx.save();
    ctx.strokeStyle = isDark
      ? 'rgba(251, 146, 60, 0.82)'
      : 'rgba(232, 89, 12, 0.78)';
    ctx.lineWidth = 2.0;
    ctx.setLineDash([7, 4]);
    ctx.beginPath();
    for (let i = 0; i <= segments; i++) {
      const xCm = (L * i) / segments;
      const { yRef } = evaluateStandingWave(xCm, t, params);
      const px = mapCordX(xCm);
      const py = yToPy(yRef);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  // High-frequency Persistence-of-Vision motion blur envelope (ramps smoothly for fVisual > 3.5 Hz)
  if (blurFactor > 0.005) {
    drawStandingMotionBlur(
      ctx,
      leftX,
      stringEndX,
      centerY,
      pxPerCmY,
      L,
      k,
      params,
      t,
      blurFactor,
      isDark,
      theme
    );
  }

  // Crisp single 3D shaded cord (full opacity at <= 3.5 Hz, smoothly dissolves as PoV blur saturates)
  const cordAlpha = Math.max(0, 1 - blurFactor * 0.88);
  if (cordAlpha > 0.04) {
    ctx.save();
    ctx.globalAlpha = cordAlpha;
    strokeShadedTube(
      ctx,
      () => {
        for (let i = 0; i <= segments; i++) {
          const xCm = (L * i) / segments;
          const { yTotal } = evaluateStandingWave(xCm, t, params);
          const px = mapCordX(xCm);
          const py = yToPy(yTotal);
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
      },
      7.0,
      isDark ? '#cbd5e1' : '#475569',
      isDark ? '#475569' : '#0f172a'
    );
    ctx.restore();
  }

  // Left brushed-metal vibration generator driving the string
  const leftEndY = yToPy(evaluateStandingWave(0, t, params).yTotal);
  drawVerticalDriverUnit(
    ctx,
    driverBoxX,
    centerY,
    leftX,
    leftEndY,
    maxResultantPx * 0.65,
    params.frequencyHz,
    analysis.isResonant,
    params.frequencyHz >= 10 ? 1 : 2
  );

  // Right vertical brushed-metal stand (fixed clamp OR sliding ring on vertical rod)
  const freeEndY = yToPy(evaluateStandingWave(L, t, params).yTotal);
  drawRightMetalStand(
    ctx,
    rightX,
    centerY,
    maxResultantPx,
    params.boundary,
    freeEndY
  );

  // 3D shaded sphere beads along the string (visible at low visual frequency & slow-motion; fade cleanly into PoV blur)
  const beadAlpha = Math.max(0, 1 - blurFactor * 1.18);
  if (beadAlpha > 0.03) {
    ctx.save();
    ctx.globalAlpha = beadAlpha;
    const numBeads = 24;
    for (let i = 1; i < numBeads; i++) {
      const xCm = (L * i) / numBeads;
      const { yTotal } = evaluateStandingWave(xCm, t, params);
      const px = mapCordX(xCm);
      const py = yToPy(yTotal);

      const nearNode = analysis.nodePositionsCm.some((nx) => Math.abs(nx - xCm) < 2.2);
      const nearAntinode = analysis.antinodePositionsCm.some(
        (ax) => Math.abs(ax - xCm) < 2.2
      );

      drawSphere(
        ctx,
        nearNode ? PALETTE.red : nearAntinode ? PALETTE.blue : '#3b82f6',
        nearNode ? 5.6 : nearAntinode ? 6.4 : 5.0,
        px,
        py
      );
    }
    ctx.restore();
  }

  // Optional Nodes (N) & Antinodes (B) teacher markers
  if (options.showNodesAntinodes) {
    ctx.save();
    const compactLabels = analysis.antinodePositionsCm.length > 6;
    for (let idx = 0; idx < analysis.antinodePositionsCm.length; idx++) {
      const axCm = analysis.antinodePositionsCm[idx];
      const px = mapCordX(axCm);
      ctx.strokeStyle = isDark
        ? 'rgba(96, 165, 250, 0.55)'
        : 'rgba(28, 126, 214, 0.55)';
      ctx.lineWidth = 1.25;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(px, centerY - resultantAmpPx);
      ctx.lineTo(px, centerY + resultantAmpPx);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.beginPath();
      ctx.moveTo(px - 5, centerY - resultantAmpPx);
      ctx.lineTo(px + 5, centerY - resultantAmpPx);
      ctx.moveTo(px - 5, centerY + resultantAmpPx);
      ctx.lineTo(px + 5, centerY + resultantAmpPx);
      ctx.stroke();

      drawHaloLabel(ctx, 'B', px, centerY - resultantAmpPx - 12, {
        size: compactLabels ? 10 : 11.5,
        color: theme.blue,
        halo: theme.halo,
        mono: true,
      });
    }

    for (const nxCm of analysis.nodePositionsCm) {
      const px = mapCordX(nxCm);
      ctx.strokeStyle = theme.red;
      ctx.lineWidth = compactLabels ? 1.8 : 2.1;
      ctx.beginPath();
      ctx.arc(px, centerY, compactLabels ? 6.8 : 8.5, 0, Math.PI * 2);
      ctx.stroke();

      const labelOffsetX = nxCm < 2 ? 14 : nxCm > L - 2 ? -14 : 0;
      drawHaloLabel(ctx, 'N', px + labelOffsetX, centerY + 17, {
        size: compactLabels ? 10 : 11.5,
        color: theme.red,
        halo: theme.halo,
        mono: true,
      });
    }
    ctx.restore();
  }

  // Clean inline directional legend when Incident / Reflected component waves are visible
  if (options.showIncident || options.showReflected) {
    let lx = rightX;
    const ly = 26;
    const orangeColor = isDark ? '#fb923c' : PALETTE.orange;

    if (options.showReflected) {
      drawHaloLabel(ctx, 'Sóng phản xạ', lx, ly, {
        size: 11.5,
        color: orangeColor,
        halo: theme.halo,
        align: 'right',
      });
      drawVelocityArrow(ctx, lx - 86, ly, lx - 108, ly, orangeColor, 1.7);
      lx -= 124;
    }
    if (options.showIncident) {
      drawHaloLabel(ctx, 'Sóng tới', lx, ly, {
        size: 11.5,
        color: theme.blue,
        halo: theme.halo,
        align: 'right',
      });
      drawVelocityArrow(ctx, lx - 78, ly, lx - 56, ly, theme.blue, 1.7);
    }
  }
}
