import type { CanvasSize } from '../../types/lab.types';
import {
  evaluateYoungIntensity,
  evaluateYoungScreenColor,
  wavelengthToRgb,
  YOUNG_SCREEN_HALF_WIDTH_MM,
  type YoungParams,
} from '../../physics/interference.physics';
import { drawHaloLabel, PALETTE } from '../../render/materials';

export interface YoungRenderState {
  params: YoungParams;
  showIntensityCurve: boolean;
  showRuler: boolean;
  /** Left (0 mm) position of draggable metallic vernier caliper in screen mm coordinates */
  rulerOriginMm: number;
  isDraggingRuler: boolean;
  isHoveringRuler: boolean;
  showRulerHint: boolean;
}

export interface YoungScreenGeometry {
  screenX: number;
  screenY: number;
  screenW: number;
  screenH: number;
  rulerY: number;
  rulerH: number;
  rulerWidthMm: number;
  mmToPx: (yMm: number) => number;
  pxToMm: (px: number) => number;
}

const FONT_UI = '"Be Vietnam Pro", system-ui, sans-serif';
const FONT_MONO = '"JetBrains Mono", ui-monospace, monospace';

// Cached 1D-tall magnified fringe strip canvas (rebuilt only when optical params change)
let youngStripCanvas: HTMLCanvasElement | null = null;
let youngStripKey = '';

// Cached darkroom calibration grid
let cachedDarkGridCanvas: HTMLCanvasElement | null = null;
let cachedDarkGridKey = '';

function drawDarkroomBackground(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number
): void {
  const key = `${width}x${height}`;
  if (!cachedDarkGridCanvas || cachedDarkGridKey !== key) {
    const off = cachedDarkGridCanvas ?? document.createElement('canvas');
    off.width = width;
    off.height = height;
    const octx = off.getContext('2d');
    if (octx) {
      // Matte deep-charcoal darkroom enclosure (#111824)
      octx.fillStyle = '#111824';
      octx.fillRect(0, 0, width, height);

      octx.beginPath();
      octx.strokeStyle = 'rgba(148, 163, 184, 0.05)';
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
      octx.strokeStyle = 'rgba(148, 163, 184, 0.11)';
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
    cachedDarkGridCanvas = off;
    cachedDarkGridKey = key;
  }
  ctx.drawImage(cachedDarkGridCanvas, 0, 0, width, height);
}

export function getYoungScreenGeometry(
  size: CanvasSize,
  showIntensityCurve: boolean
): YoungScreenGeometry {
  const { width, height } = size;
  const stageTop = 58;
  const stageBottom = height - 68;
  const usableH = Math.max(280, stageBottom - stageTop);

  const marginX = 44;
  const screenX = marginX;
  const screenW = Math.max(320, width - marginX * 2);

  const benchH = Math.min(182, usableH * 0.33);
  const lowerTop = stageTop + benchH + 20;
  const lowerH = Math.max(150, stageBottom - lowerTop - 20);

  const intensityH = showIntensityCurve ? Math.min(108, lowerH * 0.36) : 0;
  const intensityGap = showIntensityCurve ? 12 : 0;

  const screenY = Math.floor(lowerTop + intensityH + intensityGap);
  const screenH = Math.max(112, Math.floor(lowerH - intensityH - intensityGap));

  const rulerH = 42;
  const rulerY = screenY + screenH - rulerH - 8;
  const rulerWidthMm = 10;

  const totalMm = YOUNG_SCREEN_HALF_WIDTH_MM * 2;
  const mmToPx = (yMm: number) =>
    screenX + ((yMm + YOUNG_SCREEN_HALF_WIDTH_MM) / totalMm) * screenW;
  const pxToMm = (px: number) =>
    ((px - screenX) / screenW) * totalMm - YOUNG_SCREEN_HALF_WIDTH_MM;

  return {
    screenX,
    screenY,
    screenW,
    screenH,
    rulerY,
    rulerH,
    rulerWidthMm,
    mmToPx,
    pxToMm,
  };
}

function ensureYoungFringeStrip(
  screenW: number,
  params: YoungParams
): HTMLCanvasElement {
  const w = Math.max(64, Math.floor(screenW));
  const key = `${w}|${params.wavelengthNm}|${params.slitSeparationMm}|${params.screenDistanceM}|${params.isWhiteLight}`;
  if (!youngStripCanvas || youngStripKey !== key) {
    const off = youngStripCanvas ?? document.createElement('canvas');
    off.width = w;
    off.height = 1;
    const octx = off.getContext('2d');
    if (octx) {
      const img = octx.createImageData(w, 1);
      const data = img.data;
      const totalMm = YOUNG_SCREEN_HALF_WIDTH_MM * 2;
      for (let px = 0; px < w; px++) {
        const yMm = -YOUNG_SCREEN_HALF_WIDTH_MM + ((px + 0.5) / w) * totalMm;
        const c = evaluateYoungScreenColor(yMm, params);
        const o = px * 4;
        data[o] = c.r;
        data[o + 1] = c.g;
        data[o + 2] = c.b;
        data[o + 3] = 255;
      }
      octx.putImageData(img, 0, 0);
    }
    youngStripCanvas = off;
    youngStripKey = key;
  }
  return youngStripCanvas;
}

/** Upper darkroom optical bench: brushed-metal laser -> double-slit plate -> Screen E on rail. */
function drawOpticalBench(
  ctx: CanvasRenderingContext2D,
  geom: YoungScreenGeometry,
  size: CanvasSize,
  params: YoungParams,
  fringeStrip: HTMLCanvasElement
): void {
  const { height } = size;
  const { screenX, screenW } = geom;
  const stageTop = 58;
  const usableH = Math.max(280, height - 68 - stageTop);
  const benchH = Math.min(182, usableH * 0.33);
  const benchMidY = stageTop + benchH * 0.48;
  const railY = stageTop + benchH - 14;

  const benchLeft = screenX + 12;
  const benchRight = screenX + screenW - 12;
  const laserX = benchLeft + 8;
  const laserW = 92;
  const slitX = benchLeft + Math.min(258, screenW * 0.28);

  const minScreenRailX = slitX + Math.max(150, screenW * 0.24);
  const maxScreenRailX = benchRight - 20;
  const dNorm = (params.screenDistanceM - 0.5) / 2.0;
  const railScreenX = minScreenRailX + dNorm * (maxScreenRailX - minScreenRailX);

  const aNorm = (params.slitSeparationMm - 0.2) / 1.8;
  const slitHalfGap = 6.5 + aNorm * 13.5;
  const plateHalfH = Math.min(50, benchH * 0.34);

  const rgb = params.isWhiteLight
    ? { r: 245, g: 248, b: 255 }
    : wavelengthToRgb(params.wavelengthNm);
  const rgbStr = `${rgb.r}, ${rgb.g}, ${rgb.b}`;

  ctx.save();
  // Recessed darkroom optical bench chamber box
  ctx.fillStyle = '#0c121c';
  ctx.strokeStyle = '#253244';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(screenX, stageTop, screenW, benchH, 5);
  ctx.fill();
  ctx.stroke();

  // Machined aluminum optical rail track running along bottom of bench
  const railGrad = ctx.createLinearGradient(0, railY - 5, 0, railY + 6);
  railGrad.addColorStop(0, '#94a3b8');
  railGrad.addColorStop(0.45, '#64748b');
  railGrad.addColorStop(1, '#334155');
  ctx.fillStyle = railGrad;
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(benchLeft, railY - 4, benchRight - benchLeft, 9, 2);
  ctx.fill();
  ctx.stroke();

  // Subtle etched rail ticks
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.35)';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  for (let rx = benchLeft + 16; rx < benchRight - 10; rx += 18) {
    ctx.moveTo(rx, railY - 4);
    ctx.lineTo(rx, railY);
  }
  ctx.stroke();

  // Optical centerline axis
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(laserX + laserW, Math.round(benchMidY) + 0.5);
  ctx.lineTo(railScreenX, Math.round(benchMidY) + 0.5);
  ctx.stroke();
  ctx.setLineDash([]);

  // 1. Real Colored Laser Beam (Laser -> Double Slit Plate) with soft optical diffusion
  const beamStartX = laserX + laserW;
  const beamSpan = slitX - beamStartX;
  const preBeamHalfH = slitHalfGap + 7;

  // Outer natural air-scatter halo around laser beam
  const scatterGrad = ctx.createLinearGradient(
    0,
    benchMidY - preBeamHalfH - 12,
    0,
    benchMidY + preBeamHalfH + 12
  );
  scatterGrad.addColorStop(0, `rgba(${rgbStr}, 0)`);
  scatterGrad.addColorStop(0.32, `rgba(${rgbStr}, 0.22)`);
  scatterGrad.addColorStop(0.5, `rgba(${rgbStr}, 0.42)`);
  scatterGrad.addColorStop(0.68, `rgba(${rgbStr}, 0.22)`);
  scatterGrad.addColorStop(1, `rgba(${rgbStr}, 0)`);
  ctx.fillStyle = scatterGrad;
  ctx.fillRect(beamStartX, benchMidY - preBeamHalfH - 12, beamSpan, (preBeamHalfH + 12) * 2);

  // Crisp bright laser core
  const coreGrad = ctx.createLinearGradient(0, benchMidY - 5, 0, benchMidY + 5);
  coreGrad.addColorStop(0, `rgba(${rgbStr}, 0.25)`);
  coreGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.85)');
  coreGrad.addColorStop(1, `rgba(${rgbStr}, 0.25)`);
  ctx.fillStyle = coreGrad;
  ctx.fillRect(beamStartX, benchMidY - 4.5, beamSpan, 9);

  // 2. Two Coherent Diffracted Cones (Double Slits -> Screen E)
  const coneHalfH = plateHalfH * 0.92;
  const coneGrad = ctx.createLinearGradient(slitX, 0, railScreenX, 0);
  coneGrad.addColorStop(0, `rgba(${rgbStr}, 0.38)`);
  coneGrad.addColorStop(0.55, `rgba(${rgbStr}, 0.18)`);
  coneGrad.addColorStop(1, `rgba(${rgbStr}, 0.28)`);

  for (const sgn of [-1, 1]) {
    const sy = benchMidY + sgn * slitHalfGap;
    ctx.fillStyle = coneGrad;
    ctx.beginPath();
    ctx.moveTo(slitX, sy - 2);
    ctx.lineTo(railScreenX, benchMidY - coneHalfH);
    ctx.lineTo(railScreenX, benchMidY + coneHalfH);
    ctx.lineTo(slitX, sy + 2);
    ctx.closePath();
    ctx.fill();
  }

  // Coherent interference rays meeting at central maximum on Screen E
  ctx.strokeStyle = `rgba(${rgbStr}, 0.72)`;
  ctx.lineWidth = 1.15;
  ctx.beginPath();
  ctx.moveTo(slitX + 2, benchMidY - slitHalfGap);
  ctx.lineTo(railScreenX - 3, benchMidY);
  ctx.moveTo(slitX + 2, benchMidY + slitHalfGap);
  ctx.lineTo(railScreenX - 3, benchMidY);
  ctx.stroke();

  // 3. Brushed-Metal Laser Housing & Pedestal
  // Mounting post to rail
  ctx.fillStyle = '#475569';
  ctx.fillRect(laserX + laserW * 0.44, benchMidY + 13, 10, railY - (benchMidY + 13));
  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.roundRect(laserX + laserW * 0.26, railY - 8, 42, 11, 2);
  ctx.fill();

  // Cylindrical anodized aluminum laser barrel
  const barrelGrad = ctx.createLinearGradient(0, benchMidY - 15, 0, benchMidY + 15);
  barrelGrad.addColorStop(0, '#94a3b8');
  barrelGrad.addColorStop(0.28, '#e2e8f0');
  barrelGrad.addColorStop(0.62, '#64748b');
  barrelGrad.addColorStop(1, '#334155');
  ctx.fillStyle = barrelGrad;
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(laserX, benchMidY - 14, laserW - 10, 28, 3.5);
  ctx.fill();
  ctx.stroke();

  // Cooling fins near rear of laser barrel
  ctx.strokeStyle = 'rgba(30, 41, 59, 0.55)';
  ctx.lineWidth = 1.4;
  for (let fx = laserX + 10; fx <= laserX + 26; fx += 5) {
    ctx.beginPath();
    ctx.moveTo(fx, benchMidY - 13);
    ctx.lineTo(fx, benchMidY + 13);
    ctx.stroke();
  }

  // Front tapered nozzle & glowing spectral aperture lens
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.roundRect(laserX + laserW - 11, benchMidY - 9.5, 11, 19, 2);
  ctx.fill();

  ctx.fillStyle = `rgb(${rgbStr})`;
  ctx.fillRect(laserX + laserW - 3, benchMidY - 5.5, 3.5, 11);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(laserX + laserW - 2, benchMidY - 2.5, 2, 5);

  // Power LED on laser housing
  ctx.fillStyle = '#22c55e';
  ctx.beginPath();
  ctx.arc(laserX + 38, benchMidY - 6, 2.3, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#0f172a';
  ctx.font = `600 10px ${FONT_UI}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(params.isWhiteLight ? 'Đèn trắng' : 'Laser', laserX + 54, benchMidY + 3.5);

  // 4. Metallic Double-Slit Plate on Optical Carriage
  const slitOpening = 4.2;
  // Carriage block on rail
  ctx.fillStyle = '#334155';
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(slitX - 13, railY - 9, 26, 12, 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#64748b';
  ctx.fillRect(slitX - 2.5, benchMidY + plateHalfH, 5, railY - 9 - (benchMidY + plateHalfH));

  // Brushed-steel vertical barrier segments
  const drawPlateSeg = (y1: number, y2: number) => {
    const pg = ctx.createLinearGradient(slitX - 3.5, 0, slitX + 3.5, 0);
    pg.addColorStop(0, '#cbd5e1');
    pg.addColorStop(0.5, '#f8fafc');
    pg.addColorStop(1, '#475569');
    ctx.fillStyle = pg;
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 0.8;
    ctx.fillRect(slitX - 3.5, y1, 7, Math.max(0, y2 - y1));
    ctx.strokeRect(slitX - 3.5, y1, 7, Math.max(0, y2 - y1));
  };

  drawPlateSeg(benchMidY - plateHalfH, benchMidY - slitHalfGap - slitOpening * 0.5);
  drawPlateSeg(
    benchMidY - slitHalfGap + slitOpening * 0.5,
    benchMidY + slitHalfGap - slitOpening * 0.5
  );
  drawPlateSeg(benchMidY + slitHalfGap + slitOpening * 0.5, benchMidY + plateHalfH);

  // Crisp illuminated slit apertures
  for (const sgn of [-1, 1]) {
    const sy = benchMidY + sgn * slitHalfGap;
    ctx.fillStyle = `rgb(${rgbStr})`;
    ctx.fillRect(slitX - 3.5, sy - slitOpening * 0.5, 7, slitOpening);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.fillRect(slitX - 1.5, sy - 1.2, 3, 2.4);
  }

  drawHaloLabel(ctx, `a = ${params.slitSeparationMm.toFixed(2)} mm`, slitX, benchMidY - plateHalfH - 10, {
    size: 10.5,
    color: '#cbd5e1',
    mono: true,
    halo: 'rgba(12, 18, 28, 0.9)',
  });

  // 5. Screen E Carriage with Live Mini Fringe Reflection
  ctx.fillStyle = '#334155';
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(railScreenX - 13, railY - 9, 26, 12, 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#64748b';
  ctx.fillRect(
    railScreenX - 2.5,
    benchMidY + plateHalfH,
    5,
    railY - 9 - (benchMidY + plateHalfH)
  );

  // Dark anodized backing plate of Screen E
  ctx.fillStyle = '#475569';
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 1;
  ctx.fillRect(railScreenX - 2, benchMidY - plateHalfH, 7, plateHalfH * 2);
  ctx.strokeRect(railScreenX - 2, benchMidY - plateHalfH, 7, plateHalfH * 2);

  // Paint a vertical miniature projection of the actual fringe pattern onto the front edge of Screen E
  ctx.save();
  ctx.translate(railScreenX - 2, benchMidY - coneHalfH);
  ctx.rotate(Math.PI * 0.5);
  ctx.drawImage(
    fringeStrip,
    0,
    0,
    fringeStrip.width,
    1,
    0,
    0,
    coneHalfH * 2,
    4
  );
  ctx.restore();

  drawHaloLabel(ctx, 'Màn E', railScreenX, benchMidY - plateHalfH - 10, {
    size: 11,
    color: '#f1f5f9',
    halo: 'rgba(12, 18, 28, 0.9)',
  });

  // 6. Distance D Dimension Callout cleanly between Slit Plate and Screen E
  const dimY = railY - 17;
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.65)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(slitX + 5, dimY - 4);
  ctx.lineTo(slitX + 5, dimY + 4);
  ctx.moveTo(railScreenX - 5, dimY - 4);
  ctx.lineTo(railScreenX - 5, dimY + 4);
  ctx.moveTo(slitX + 5, dimY);
  ctx.lineTo(railScreenX - 5, dimY);
  ctx.stroke();

  drawHaloLabel(
    ctx,
    `D = ${params.screenDistanceM.toFixed(2)} m`,
    (slitX + railScreenX) * 0.5,
    dimY - 2,
    {
      size: 10.5,
      color: '#e2e8f0',
      mono: true,
      halo: 'rgba(12, 18, 28, 0.92)',
    }
  );
  ctx.restore();
}

/** Directly draggable machined brushed-steel vernier caliper over the interference fringes. */
function drawMetallicVernierCaliper(
  ctx: CanvasRenderingContext2D,
  geom: YoungScreenGeometry,
  state: YoungRenderState
): void {
  const { screenY, screenW, rulerY, rulerH, rulerWidthMm, mmToPx } = geom;
  const rulerX = mmToPx(state.rulerOriginMm);
  const pxPerMm = screenW / (YOUNG_SCREEN_HALF_WIDTH_MM * 2);
  const rulerW = rulerWidthMm * pxPerMm;
  const leftJawW = 14;
  const rightPad = 24;
  const bodyX = rulerX - leftJawW;
  const bodyW = rulerW + leftJawW + rightPad;
  const isActive = state.isDraggingRuler || state.isHoveringRuler;

  ctx.save();
  // Razor-sharp golden-amber zero-index hairline extending straight up across fringes
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = isActive ? 1.7 : 1.3;
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.moveTo(Math.round(rulerX) + 0.5, screenY + 2);
  ctx.lineTo(Math.round(rulerX) + 0.5, rulerY);
  ctx.stroke();
  ctx.setLineDash([]);

  // Soft shadow cast by steel caliper onto dark screen
  ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
  ctx.beginPath();
  ctx.roundRect(bodyX + 2, rulerY + 3, bodyW, rulerH, 3);
  ctx.fill();

  // Left fixed metallic measuring jaw jutting up cleanly at 0 mm mark
  const jawGrad = ctx.createLinearGradient(bodyX, 0, rulerX, 0);
  jawGrad.addColorStop(0, '#94a3b8');
  jawGrad.addColorStop(0.55, '#e2e8f0');
  jawGrad.addColorStop(1, '#cbd5e1');
  ctx.fillStyle = jawGrad;
  ctx.strokeStyle = isActive ? '#38bdf8' : '#334155';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(bodyX, rulerY);
  ctx.lineTo(bodyX + 3, rulerY - 18);
  ctx.lineTo(rulerX, rulerY - 22);
  ctx.lineTo(rulerX, rulerY);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Main brushed-steel caliper rule body
  const steelGrad = ctx.createLinearGradient(0, rulerY, 0, rulerY + rulerH);
  steelGrad.addColorStop(0, '#f1f5f9');
  steelGrad.addColorStop(0.32, '#dbe4ee');
  steelGrad.addColorStop(0.7, '#b6c4d4');
  steelGrad.addColorStop(1, '#8c9db1');
  ctx.fillStyle = steelGrad;
  ctx.strokeStyle = isActive ? '#38bdf8' : '#334155';
  ctx.lineWidth = isActive ? 1.6 : 1.2;
  ctx.beginPath();
  ctx.roundRect(bodyX, rulerY, bodyW, rulerH, 3);
  ctx.fill();
  ctx.stroke();

  // Top bevel specular highlight strip
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(bodyX + 3, rulerY + 1.5);
  ctx.lineTo(bodyX + bodyW - 3, rulerY + 1.5);
  ctx.stroke();

  // Recessed machined vernier slide groove along lower third
  ctx.fillStyle = 'rgba(30, 41, 59, 0.16)';
  ctx.fillRect(bodyX + 10, rulerY + rulerH - 12, bodyW - 36, 4);

  // Finely etched dark millimeter & half-millimeter graduations (0..10 mm)
  ctx.font = `600 10px ${FONT_MONO}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  for (let step = 0; step <= rulerWidthMm * 2; step++) {
    const mm = step * 0.5;
    const tx = Math.round(rulerX + mm * pxPerMm) + 0.5;
    const isWhole = step % 2 === 0;
    const isFive = mm % 5 === 0;
    const tickLen = isFive ? 14 : isWhole ? 11 : 6.5;

    ctx.strokeStyle = mm === 0 ? PALETTE.amber : '#0f172a';
    ctx.lineWidth = mm === 0 ? 1.8 : isFive ? 1.3 : 1;
    ctx.beginPath();
    ctx.moveTo(tx, rulerY + 0.5);
    ctx.lineTo(tx, rulerY + tickLen);
    ctx.stroke();

    if (isWhole) {
      ctx.fillStyle = mm === 0 ? '#b45309' : '#0f172a';
      ctx.fillText(`${mm}`, tx, rulerY + 14.5);
    }
  }

  // Knurled metallic thumb-roller wheel on right end of caliper
  const thumbX = bodyX + bodyW - 14;
  const thumbY = rulerY + rulerH * 0.5;
  ctx.fillStyle = '#475569';
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(thumbX - 4, thumbY - 10, 8, 20, 2);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 0.8;
  for (let ky = thumbY - 7; ky <= thumbY + 7; ky += 3.5) {
    ctx.beginPath();
    ctx.moveTo(thumbX - 3, ky);
    ctx.lineTo(thumbX + 3, ky);
    ctx.stroke();
  }

  // Etched 'mm' unit label
  ctx.fillStyle = '#334155';
  ctx.font = `600 9.5px ${FONT_MONO}`;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'bottom';
  ctx.fillText('mm', thumbX - 8, rulerY + rulerH - 3);

  // One-time drag cue above caliper jaw
  if (state.showRulerHint) {
    drawHaloLabel(ctx, 'Kéo thước đo', rulerX + 54, rulerY - 12, {
      size: 11,
      color: '#fde68a',
      halo: 'rgba(10, 14, 22, 0.92)',
    });
  }
  ctx.restore();
}

export function renderYoungScene(
  ctx: CanvasRenderingContext2D,
  size: CanvasSize,
  state: YoungRenderState
): void {
  const { width, height } = size;
  drawDarkroomBackground(ctx, width, height);

  const geom = getYoungScreenGeometry(size, state.showIntensityCurve);
  const { screenX, screenY, screenW, screenH, mmToPx } = geom;
  const { params } = state;

  const fringeStrip = ensureYoungFringeStrip(screenW, params);

  // 1. Upper Darkroom Optical Bench (Laser -> Double-Slit Plate -> Screen E)
  drawOpticalBench(ctx, geom, size, params, fringeStrip);

  // 2. Optional Aligned Intensity Curve I(y) directly above the magnified screen
  if (state.showIntensityCurve) {
    const stageTop = 58;
    const benchH = Math.min(182, Math.max(280, height - 68 - stageTop) * 0.33);
    const iTop = Math.floor(stageTop + benchH + 20);
    const iBottom = screenY - 12;
    const iH = Math.max(48, iBottom - iTop);

    const specRgb = params.isWhiteLight
      ? { r: 241, g: 245, b: 249 }
      : wavelengthToRgb(params.wavelengthNm);
    const curveCss = `rgb(${specRgb.r}, ${specRgb.g}, ${specRgb.b})`;

    ctx.save();
    ctx.fillStyle = '#0c121c';
    ctx.strokeStyle = '#253244';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(screenX, iTop, screenW, iH, 4);
    ctx.fill();
    ctx.stroke();

    // Central y = 0 reference line
    const cx = Math.round(mmToPx(0)) + 0.5;
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx, iTop + 2);
    ctx.lineTo(cx, iBottom - 2);
    ctx.stroke();

    const padTop = 10;
    const padBottom = 6;
    const plotH = iH - padTop - padBottom;
    const totalMm = YOUNG_SCREEN_HALF_WIDTH_MM * 2;
    const steps = Math.min(720, Math.floor(screenW));

    // Soft translucent fill under I(y) curve
    ctx.beginPath();
    ctx.moveTo(screenX, iBottom - padBottom);
    for (let s = 0; s <= steps; s++) {
      const u = s / steps;
      const yMm = -YOUNG_SCREEN_HALF_WIDTH_MM + u * totalMm;
      const intensity = params.isWhiteLight
        ? evaluateYoungScreenColor(yMm, params).intensity
        : evaluateYoungIntensity(
            yMm,
            params.wavelengthNm,
            params.slitSeparationMm,
            params.screenDistanceM
          );
      ctx.lineTo(screenX + u * screenW, iBottom - padBottom - intensity * plotH);
    }
    ctx.lineTo(screenX + screenW, iBottom - padBottom);
    ctx.closePath();
    ctx.fillStyle = `rgba(${specRgb.r}, ${specRgb.g}, ${specRgb.b}, 0.16)`;
    ctx.fill();

    // Crisp I(y) curve stroke
    ctx.strokeStyle = curveCss;
    ctx.lineWidth = 1.85;
    ctx.beginPath();
    for (let s = 0; s <= steps; s++) {
      const u = s / steps;
      const yMm = -YOUNG_SCREEN_HALF_WIDTH_MM + u * totalMm;
      const intensity = params.isWhiteLight
        ? evaluateYoungScreenColor(yMm, params).intensity
        : evaluateYoungIntensity(
            yMm,
            params.wavelengthNm,
            params.slitSeparationMm,
            params.screenDistanceM
          );
      const px = screenX + u * screenW;
      const py = iBottom - padBottom - intensity * plotH;
      if (s === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    ctx.fillStyle = '#94a3b8';
    ctx.font = `500 10.5px ${FONT_MONO}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('I(y)', screenX + 9, iTop + 6);
    ctx.restore();
  }

  // 3. Wide Magnified Matte Observation Screen E
  ctx.save();
  // Dark anodized aluminum screen bezel
  ctx.fillStyle = '#1e293b';
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(screenX - 4, screenY - 4, screenW + 8, screenH + 8, 5);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#06090e';
  ctx.fillRect(screenX, screenY, screenW, screenH);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(
    fringeStrip,
    0,
    0,
    fringeStrip.width,
    1,
    screenX,
    screenY,
    screenW,
    screenH
  );

  // Subtle top/bottom vertical vignette on screen for realistic matte optical falloff
  const vigTop = ctx.createLinearGradient(0, screenY, 0, screenY + 18);
  vigTop.addColorStop(0, 'rgba(6, 9, 14, 0.55)');
  vigTop.addColorStop(1, 'rgba(6, 9, 14, 0)');
  ctx.fillStyle = vigTop;
  ctx.fillRect(screenX, screenY, screenW, 18);

  // Crisp central O tick at top edge of observation screen
  const centerPx = Math.round(mmToPx(0)) + 0.5;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.58)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(centerPx, screenY);
  ctx.lineTo(centerPx, screenY + 11);
  ctx.stroke();

  // Etched scale along darkroom rail beneath observation screen (-12..+12 mm)
  ctx.font = `400 10.5px ${FONT_MONO}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  for (
    let mm = -YOUNG_SCREEN_HALF_WIDTH_MM;
    mm <= YOUNG_SCREEN_HALF_WIDTH_MM;
    mm += 2
  ) {
    const px = Math.round(mmToPx(mm)) + 0.5;
    ctx.strokeStyle = mm === 0 ? '#cbd5e1' : '#475569';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(px, screenY + screenH + 4);
    ctx.lineTo(px, screenY + screenH + 9);
    ctx.stroke();

    ctx.fillStyle = mm === 0 ? '#f8fafc' : '#94a3b8';
    ctx.fillText(
      `${mm === 0 ? '0' : mm > 0 ? `+${mm}` : mm}`,
      px,
      screenY + screenH + 11
    );
  }
  ctx.fillStyle = '#94a3b8';
  ctx.textAlign = 'left';
  ctx.fillText('mm', screenX + screenW + 18, screenY + screenH + 11);
  ctx.restore();

  // 4. Directly Draggable Brushed-Steel Vernier Caliper
  if (state.showRuler) {
    drawMetallicVernierCaliper(ctx, geom, state);
  }
}
