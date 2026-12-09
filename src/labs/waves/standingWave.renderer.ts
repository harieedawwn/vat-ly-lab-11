import {
  analyzeStandingWave,
  evaluateStandingWave,
  wavelengthCm,
  type StandingWaveParams,
} from '../../physics/waves.physics';
import {
  drawHaloLabel,
  drawSphere,
  PALETTE,
  strokeShadedTube,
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
  ctx.fillStyle = 'rgba(15, 25, 40, 0.14)';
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
    const clampGrad = ctx.createLinearGradient(standX - 10, centerY - 12, standX + 12, centerY + 12);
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
    const ringGrad = ctx.createLinearGradient(standX - 11, freeEndY - 6, standX + 11, freeEndY + 6);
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
 * Mode 3: Tactile Standing Wave ("Sóng dừng")
 */
export function renderStandingScene(
  ctx: CanvasRenderingContext2D,
  size: CanvasSize,
  t: number,
  params: StandingWaveParams,
  options: StandingRenderOptions
): void {
  const { width, height } = size;
  drawWavesGrid(ctx, width, height);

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
  const segments = 220;
  const lambda = wavelengthCm(params.speedCmS, params.frequencyHz);
  const k = lambda > 0 ? (Math.PI * 2) / lambda : 0;

  // Horizontal equilibrium axis & faint stationary standing-wave envelope outline
  ctx.save();
  ctx.strokeStyle = 'rgba(100, 116, 139, 0.45)';
  ctx.lineWidth = 1.1;
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.moveTo(leftX, Math.round(centerY) + 0.5);
  ctx.lineTo(rightX, Math.round(centerY) + 0.5);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(148, 163, 184, 0.55)';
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
      const px = xToPx(xCm);
      const py = yToPy(sign * envCm);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.restore();

  // Optional Incident wave (translucent cobalt blue dashed, moving rightward)
  if (options.showIncident) {
    ctx.save();
    ctx.strokeStyle = 'rgba(28, 126, 214, 0.72)';
    ctx.lineWidth = 2.0;
    ctx.setLineDash([7, 4]);
    ctx.beginPath();
    for (let i = 0; i <= segments; i++) {
      const xCm = (L * i) / segments;
      const { yInc } = evaluateStandingWave(xCm, t, params);
      const px = xToPx(xCm);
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
    ctx.strokeStyle = 'rgba(232, 89, 12, 0.78)';
    ctx.lineWidth = 2.0;
    ctx.setLineDash([7, 4]);
    ctx.beginPath();
    for (let i = 0; i <= segments; i++) {
      const xCm = (L * i) / segments;
      const { yRef } = evaluateStandingWave(xCm, t, params);
      const px = xToPx(xCm);
      const py = yToPy(yRef);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  // Resultant standing wave: thick 3-layer shaded cord
  const stringEndX = params.boundary === 'fixed-fixed' ? rightX - 6 : rightX - 10;
  const mapCordX = (xCm: number) =>
    leftX + (xCm / L) * (stringEndX - leftX);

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
    '#475569',
    '#0f172a'
  );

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
    2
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

  // 3D shaded sphere beads along the standing wave string (nodes stay still, antinodes swing widest)
  const numBeads = 24;
  for (let i = 1; i < numBeads; i++) {
    const xCm = (L * i) / numBeads;
    const { yTotal } = evaluateStandingWave(xCm, t, params);
    const px = mapCordX(xCm);
    const py = yToPy(yTotal);

    const nearNode = analysis.nodePositionsCm.some((nx) => Math.abs(nx - xCm) < 2.2);
    const nearAntinode = analysis.antinodePositionsCm.some((ax) => Math.abs(ax - xCm) < 2.2);

    drawSphere(
      ctx,
      nearNode ? PALETTE.red : nearAntinode ? PALETTE.blue : '#3b82f6',
      nearNode ? 5.6 : nearAntinode ? 6.4 : 5.0,
      px,
      py
    );
  }

  // Optional Nodes (N) & Antinodes (B) teacher markers
  if (options.showNodesAntinodes) {
    ctx.save();
    for (const axCm of analysis.antinodePositionsCm) {
      const px = mapCordX(axCm);
      ctx.strokeStyle = 'rgba(28, 126, 214, 0.55)';
      ctx.lineWidth = 1.25;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(px, centerY - resultantAmpPx);
      ctx.lineTo(px, centerY + resultantAmpPx);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.beginPath();
      ctx.moveTo(px - 6, centerY - resultantAmpPx);
      ctx.lineTo(px + 6, centerY - resultantAmpPx);
      ctx.moveTo(px - 6, centerY + resultantAmpPx);
      ctx.lineTo(px + 6, centerY + resultantAmpPx);
      ctx.stroke();

      drawHaloLabel(ctx, 'B', px, centerY - resultantAmpPx - 12, {
        size: 11.5,
        color: PALETTE.blueDeep,
        mono: true,
      });
    }

    for (const nxCm of analysis.nodePositionsCm) {
      const px = mapCordX(nxCm);
      ctx.strokeStyle = PALETTE.red;
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      ctx.arc(px, centerY, 8.5, 0, Math.PI * 2);
      ctx.stroke();

      const labelOffsetX = nxCm < 2 ? 14 : nxCm > L - 2 ? -14 : 0;
      drawHaloLabel(ctx, 'N', px + labelOffsetX, centerY + 17, {
        size: 11.5,
        color: PALETTE.red,
        mono: true,
      });
    }
    ctx.restore();
  }

  // Clean inline directional legend when Incident / Reflected component waves are visible
  if (options.showIncident || options.showReflected) {
    let lx = rightX;
    const ly = 26;

    if (options.showReflected) {
      drawHaloLabel(ctx, 'Sóng phản xạ', lx, ly, {
        size: 11.5,
        color: PALETTE.orange,
        align: 'right',
      });
      drawVelocityArrow(ctx, lx - 86, ly, lx - 108, ly, PALETTE.orange, 1.7);
      lx -= 124;
    }
    if (options.showIncident) {
      drawHaloLabel(ctx, 'Sóng tới', lx, ly, {
        size: 11.5,
        color: PALETTE.blue,
        align: 'right',
      });
      drawVelocityArrow(ctx, lx - 78, ly, lx - 56, ly, PALETTE.blue, 1.7);
    }
  }
}
