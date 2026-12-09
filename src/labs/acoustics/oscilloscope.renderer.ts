import {
  evaluateOscilloscopeAnalytical,
  findRisingZeroCrossing,
} from '../../physics/acoustics.physics';
import {
  drawHaloLabel,
  drawSphere,
  PALETTE,
  strokeShadedTube,
} from '../../render/materials';
import type { CanvasSize } from '../../types/lab.types';

export interface OscilloscopeRenderState {
  t: number;
  frequencyHz: number;
  activeNoteLabel: string | null;
  secPerDivMs: number;
  voltsPerDiv: number;
  showTruth: boolean;
  strikeEnergy: number;
  isAudioActive: boolean;
  isHoveringFork: boolean;
  showForkHint: boolean;
  liveSamples: Float32Array<ArrayBuffer> | null;
  liveSampleRate: number;
  liveSignalScaleVolts: number;
}

export interface ForkHitRect {
  x: number;
  y: number;
  w: number;
  h: number;
  centerX: number;
  centerY: number;
}

const FONT_MONO = '"JetBrains Mono", ui-monospace, monospace';
const FONT_UI = '"Be Vietnam Pro", system-ui, sans-serif';

export function drawAcousticsGrid(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number
): void {
  ctx.fillStyle = PALETTE.paper;
  ctx.fillRect(0, 0, w, h);

  const minor = 24;
  ctx.beginPath();
  for (let x = minor; x < w; x += minor) {
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, h);
  }
  for (let y = minor; y < h; y += minor) {
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(w, y + 0.5);
  }
  ctx.strokeStyle = '#e7eff6';
  ctx.lineWidth = 1;
  ctx.stroke();

  const major = 120;
  ctx.beginPath();
  for (let x = major; x < w; x += major) {
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, h);
  }
  for (let y = major; y < h; y += major) {
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(w, y + 0.5);
  }
  ctx.strokeStyle = '#dbe6f0';
  ctx.lineWidth = 1;
  ctx.stroke();
}

export function getOscilloscopeForkHitRect(size: CanvasSize): ForkHitRect {
  const { width, height } = size;
  const stageTop = 70;
  const stageBottom = height - 72;
  const usableH = Math.max(220, stageBottom - stageTop);
  const centerY = stageTop + usableH * 0.5;
  const leftZoneW = Math.max(230, Math.min(310, width * 0.28));
  const forkX = leftZoneW * 0.40;
  const boxTopY = centerY + 38;
  const prongTopY = boxTopY - 134;

  return {
    x: forkX - 50,
    y: prongTopY - 16,
    w: 100,
    h: boxTopY + 48 - (prongTopY - 16),
    centerX: forkX,
    centerY: (prongTopY + boxTopY) * 0.5,
  };
}

function drawPeriodDoubleArrow(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y: number,
  x2: number,
  label: string
): void {
  if (x2 - x1 < 22) return;
  const head = 6.5;
  ctx.save();
  ctx.strokeStyle = '#fbbf24';
  ctx.fillStyle = '#fbbf24';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(x1 + 2, y);
  ctx.lineTo(x2 - 2, y);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x1, y);
  ctx.lineTo(x1 + head, y - 3.5);
  ctx.lineTo(x1 + head, y + 3.5);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(x2, y);
  ctx.lineTo(x2 - head, y - 3.5);
  ctx.lineTo(x2 - head, y + 3.5);
  ctx.closePath();
  ctx.fill();

  ctx.font = `600 11px ${FONT_MONO}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillText(label, (x1 + x2) / 2, y - 5);
  ctx.restore();
}

/** Brushed-steel tuning fork mounted on a warm wooden resonance box. */
function drawTuningForkApparatus(
  ctx: CanvasRenderingContext2D,
  forkX: number,
  boxTopY: number,
  state: OscilloscopeRenderState
): { prongMidY: number; prongHalfW: number } {
  const boxW = 92;
  const boxH = 44;
  const stemBottomY = boxTopY;
  const uBottomY = boxTopY - 28;
  const prongTopY = uBottomY - 106;
  const prongHalfW = 17;
  const prongMidY = (uBottomY + prongTopY) * 0.5;

  const baseVib = state.isAudioActive ? 0.34 : 0.14;
  const ampVib = Math.min(1, baseVib + state.strikeEnergy * 0.88);
  const vibOsc = Math.sin(state.t * 54) * ampVib * 4.4;

  ctx.save();
  // Subtle hover highlight outline around fork when user hovers to strike
  if (state.isHoveringFork) {
    ctx.strokeStyle = 'rgba(28, 126, 214, 0.5)';
    ctx.lineWidth = 1.4;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.roundRect(forkX - 48, prongTopY - 12, 96, boxTopY + boxH - prongTopY + 20, 8);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // 1. Warm wooden resonance box with soft shadow, wood grain, and acoustic soundhole
  ctx.fillStyle = 'rgba(15, 25, 40, 0.15)';
  ctx.beginPath();
  ctx.roundRect(forkX - boxW / 2 + 3, boxTopY + 5, boxW, boxH, 4);
  ctx.fill();

  const woodGrad = ctx.createLinearGradient(
    forkX - boxW / 2,
    boxTopY,
    forkX - boxW / 2,
    boxTopY + boxH
  );
  woodGrad.addColorStop(0, '#d8a472');
  woodGrad.addColorStop(0.5, '#b87d4b');
  woodGrad.addColorStop(1, '#8c5a32');
  ctx.fillStyle = woodGrad;
  ctx.strokeStyle = '#5c381c';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(forkX - boxW / 2, boxTopY, boxW, boxH, 4);
  ctx.fill();
  ctx.stroke();

  // Subtle horizontal wood grain streaks
  ctx.strokeStyle = 'rgba(72, 40, 16, 0.18)';
  ctx.lineWidth = 1;
  for (let gy = boxTopY + 7; gy < boxTopY + boxH - 4; gy += 7) {
    ctx.beginPath();
    ctx.moveTo(forkX - boxW / 2 + 3, gy);
    ctx.lineTo(forkX + boxW / 2 - 3, gy);
    ctx.stroke();
  }

  // Recessed acoustic chamber opening on front of wooden box
  ctx.fillStyle = '#3d2412';
  ctx.strokeStyle = '#6c4220';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(forkX - boxW / 2 + 14, boxTopY + 11, boxW - 28, boxH - 22, 2);
  ctx.fill();
  ctx.stroke();

  // Top wood specular lip
  ctx.strokeStyle = 'rgba(255, 238, 210, 0.55)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(forkX - boxW / 2 + 4, boxTopY + 1.5);
  ctx.lineTo(forkX + boxW / 2 - 4, boxTopY + 1.5);
  ctx.stroke();

  // Steel mounting ferrule collar atop wooden box
  ctx.fillStyle = '#64748b';
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.roundRect(forkX - 7, boxTopY - 5, 14, 6, 1.5);
  ctx.fill();
  ctx.stroke();

  // 2. Double-prong vibration blur ghosts when struck or active
  if (state.strikeEnergy > 0.03 || state.isAudioActive) {
    const blurAlpha = Math.min(0.45, state.strikeEnergy * 0.42 + (state.isAudioActive ? 0.14 : 0));
    const maxBend = ampVib * 5.6;
    for (const frac of [0.55, 1.0]) {
      ctx.save();
      ctx.strokeStyle = '#64748b';
      ctx.globalAlpha = blurAlpha * (1.2 - frac * 0.55);
      ctx.lineWidth = 3.6;
      ctx.lineCap = 'round';
      for (const sign of [-1, 1]) {
        const b = sign * maxBend * frac;
        ctx.beginPath();
        ctx.moveTo(forkX - prongHalfW, uBottomY);
        ctx.quadraticCurveTo(
          forkX - prongHalfW - b * 0.35,
          prongMidY,
          forkX - prongHalfW - b,
          prongTopY
        );
        ctx.moveTo(forkX + prongHalfW, uBottomY);
        ctx.quadraticCurveTo(
          forkX + prongHalfW + b * 0.35,
          prongMidY,
          forkX + prongHalfW + b,
          prongTopY
        );
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  // 3. Brushed-steel tuning fork stem + U-base + flexing prongs (3-layer metallic stroke)
  strokeShadedTube(
    ctx,
    () => {
      ctx.moveTo(forkX, stemBottomY - 4);
      ctx.lineTo(forkX, uBottomY + 11);
    },
    6.4,
    '#cbd5e1',
    '#334155'
  );

  strokeShadedTube(
    ctx,
    () => {
      ctx.moveTo(forkX - prongHalfW - vibOsc, prongTopY);
      ctx.quadraticCurveTo(
        forkX - prongHalfW - vibOsc * 0.28,
        (uBottomY + prongTopY) * 0.55,
        forkX - prongHalfW,
        uBottomY
      );
      ctx.quadraticCurveTo(forkX - prongHalfW, uBottomY + 13, forkX, uBottomY + 13);
      ctx.quadraticCurveTo(forkX + prongHalfW, uBottomY + 13, forkX + prongHalfW, uBottomY);
      ctx.quadraticCurveTo(
        forkX + prongHalfW + vibOsc * 0.28,
        (uBottomY + prongTopY) * 0.55,
        forkX + prongHalfW + vibOsc,
        prongTopY
      );
    },
    6.4,
    '#cbd5e1',
    '#334155'
  );

  // One-time interactive cue "Bấm để gõ" above fork
  if (state.showForkHint) {
    drawHaloLabel(ctx, 'Bấm để gõ', forkX, prongTopY - 18, {
      size: 11.5,
      color: PALETTE.blueDeep,
    });
  }

  // Note caption cleanly below wooden resonance box
  drawHaloLabel(
    ctx,
    state.activeNoteLabel ? `Âm thoa ${state.activeNoteLabel}` : 'Nguồn âm tự chỉnh',
    forkX,
    boxTopY + boxH + 17,
    { size: 11.5, color: PALETTE.inkSoft }
  );
  ctx.restore();

  return { prongMidY, prongHalfW };
}

/** Realistic benchtop microphone capsule on a stand + coaxial cable into oscilloscope BNC input. */
function drawMicrophoneAndCable(
  ctx: CanvasRenderingContext2D,
  micX: number,
  micY: number,
  baseY: number,
  bncX: number,
  bncY: number
): void {
  ctx.save();
  // Weighted brushed-metal round desk stand base
  ctx.fillStyle = 'rgba(15, 25, 40, 0.14)';
  ctx.beginPath();
  ctx.ellipse(micX + 2, baseY + 3, 21, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();

  const baseGrad = ctx.createLinearGradient(micX - 20, baseY - 4, micX + 20, baseY + 4);
  baseGrad.addColorStop(0, '#94a3b8');
  baseGrad.addColorStop(0.5, '#e2e8f0');
  baseGrad.addColorStop(1, '#475569');
  ctx.fillStyle = baseGrad;
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.ellipse(micX, baseY, 20, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Slender vertical chrome stand rod
  strokeShadedTube(
    ctx,
    () => {
      ctx.moveTo(micX, baseY - 2);
      ctx.lineTo(micX, micY + 12);
    },
    4.5,
    '#cbd5e1',
    '#475569'
  );

  // Microphone holder clip
  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.roundRect(micX - 5, micY + 6, 10, 8, 2);
  ctx.fill();

  // Charcoal cylindrical microphone body pointing left toward tuning fork
  const bodyGrad = ctx.createLinearGradient(micX - 10, micY - 9, micX - 10, micY + 9);
  bodyGrad.addColorStop(0, '#64748b');
  bodyGrad.addColorStop(0.4, '#334155');
  bodyGrad.addColorStop(1, '#0f172a');
  ctx.fillStyle = bodyGrad;
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.roundRect(micX - 8, micY - 8, 24, 16, 3);
  ctx.fill();
  ctx.stroke();

  // Metallic wire-mesh microphone grille dome facing left
  const grilleGrad = ctx.createRadialGradient(micX - 10, micY - 3, 1, micX - 8, micY, 10);
  grilleGrad.addColorStop(0, '#f8fafc');
  grilleGrad.addColorStop(0.55, '#94a3b8');
  grilleGrad.addColorStop(1, '#334155');
  ctx.fillStyle = grilleGrad;
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.arc(micX - 8, micY, 8.5, Math.PI * 0.5, Math.PI * 1.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Grille mesh lines
  ctx.strokeStyle = 'rgba(30, 41, 59, 0.35)';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(micX - 14, micY - 3);
  ctx.lineTo(micX - 8, micY - 3);
  ctx.moveTo(micX - 15, micY);
  ctx.lineTo(micX - 8, micY);
  ctx.moveTo(micX - 14, micY + 3);
  ctx.lineTo(micX - 8, micY + 3);
  ctx.stroke();

  // Shaded black coaxial cable curving gracefully into oscilloscope BNC input
  const cableStartX = micX + 16;
  const cableStartY = micY;
  strokeShadedTube(
    ctx,
    () => {
      ctx.moveTo(cableStartX, cableStartY);
      ctx.bezierCurveTo(
        cableStartX + 16,
        cableStartY + 12,
        bncX - 24,
        bncY + 28,
        bncX,
        bncY
      );
    },
    3.6,
    '#475569',
    '#0f172a'
  );
  ctx.restore();
}

export function renderOscilloscopeScene(
  ctx: CanvasRenderingContext2D,
  size: CanvasSize,
  state: OscilloscopeRenderState
): void {
  const { width, height } = size;
  drawAcousticsGrid(ctx, width, height);

  const stageTop = 70;
  const stageBottom = height - 72;
  const usableH = Math.max(220, stageBottom - stageTop);
  const centerY = stageTop + usableH * 0.5;

  // Layout split: left apparatus (~28%), right benchtop oscilloscope bezel (~68%)
  const leftZoneW = Math.max(230, Math.min(310, width * 0.28));
  const sideKnobStripW = 68;
  const availScreenW = Math.max(260, width - leftZoneW - sideKnobStripW - 58);
  const availScreenH = Math.max(200, usableH - 60);
  const divPx = Math.floor(Math.min(availScreenW / 10, availScreenH / 8));
  const screenW = divPx * 10;
  const screenH = divPx * 8;

  const bezelW = screenW + 28 + sideKnobStripW;
  const bezelH = screenH + 54;
  const bezelX = leftZoneW + Math.floor((width - leftZoneW - bezelW - 22) * 0.5);
  const bezelY = Math.floor(centerY - bezelH * 0.5);
  const screenLeft = bezelX + 16;
  const screenTop = bezelY + 18;
  const screenCenterY = screenTop + screenH * 0.5;

  // 1. Left Apparatus: Brushed-steel Tuning Fork on Warm Wooden Box + Microphone on Stand
  const forkX = leftZoneW * 0.40;
  const boxTopY = centerY + 38;
  const { prongMidY, prongHalfW } = drawTuningForkApparatus(ctx, forkX, boxTopY, state);

  // Subtle green sound wavefront arcs moving from fork prongs toward microphone
  const micX = Math.min(bezelX - 38, forkX + 94);
  const micY = prongMidY + 8;
  const baseVib = state.isAudioActive ? 0.36 : 0.16;
  const ampVib = Math.min(1, baseVib + state.strikeEnergy * 0.85);
  ctx.save();
  for (let i = 0; i < 4; i++) {
    const r = ((state.t * 64 + i * 20) % 80) + 10;
    const alpha = (1 - r / 92) * (0.22 + ampVib * 0.52);
    ctx.strokeStyle = PALETTE.green;
    ctx.globalAlpha = Math.max(0, alpha);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(forkX + prongHalfW + 4, micY, r, -0.52, 0.52);
    ctx.stroke();
  }
  ctx.restore();

  const bncX = bezelX - 3;
  const bncY = bezelY + bezelH - 46;
  drawMicrophoneAndCable(ctx, micX, micY, boxTopY + 42, bncX, bncY);

  // 2. Realistic Benchtop Oscilloscope Bezel (dark slate frame + BNC jack + rotary dials)
  ctx.save();
  // Drop contact shadow beneath instrument
  ctx.fillStyle = 'rgba(15, 25, 40, 0.22)';
  ctx.beginPath();
  ctx.roundRect(bezelX + 4, bezelY + 6, bezelW, bezelH, 10);
  ctx.fill();

  // Matte dark-slate outer instrument casing
  const bezelGrad = ctx.createLinearGradient(bezelX, bezelY, bezelX, bezelY + bezelH);
  bezelGrad.addColorStop(0, '#334155');
  bezelGrad.addColorStop(0.5, '#26303d');
  bezelGrad.addColorStop(1, '#1a222d');
  ctx.fillStyle = bezelGrad;
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(bezelX, bezelY, bezelW, bezelH, 9);
  ctx.fill();
  ctx.stroke();

  // Crisp top metallic bevel edge
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(bezelX + 10, bezelY + 1.5);
  ctx.lineTo(bezelX + bezelW - 10, bezelY + 1.5);
  ctx.stroke();

  // Metallic BNC connector jack on left side of bezel
  ctx.fillStyle = '#94a3b8';
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(bezelX - 6, bncY - 6, 8, 12, 2);
  ctx.fill();
  ctx.stroke();

  // Right-side tactile instrument panel (Power LED + 3 brushed rotary knobs)
  const panelCx = screenLeft + screenW + 12 + sideKnobStripW * 0.5;
  // Power & Trigger LEDs
  ctx.fillStyle = '#22c55e';
  ctx.beginPath();
  ctx.arc(panelCx - 10, screenTop + 14, 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fbbf24';
  ctx.beginPath();
  ctx.arc(panelCx + 10, screenTop + 14, 3.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.font = `600 8px ${FONT_UI}`;
  ctx.fillStyle = '#94a3b8';
  ctx.textAlign = 'center';
  ctx.fillText('PWR  TRIG', panelCx, screenTop + 26);

  const knobDefs = [
    {
      label: 'TIME',
      y: screenTop + screenH * 0.34,
      ang: -Math.PI * 0.65 + (Math.log2(state.secPerDivMs / 0.2) / 4.65) * Math.PI * 1.3,
    },
    {
      label: 'VOLT',
      y: screenTop + screenH * 0.60,
      ang: -Math.PI * 0.65 + (Math.log2(state.voltsPerDiv / 0.5) / 3.4) * Math.PI * 1.3,
    },
    {
      label: 'TRIG',
      y: screenTop + screenH * 0.84,
      ang: -Math.PI * 0.5,
    },
  ];

  for (const knob of knobDefs) {
    // Outer knurled knob ring
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(panelCx, knob.y, 16, 0, Math.PI * 2);
    ctx.fill();

    // Brushed aluminum knob cap
    const kGrad = ctx.createRadialGradient(panelCx - 4, knob.y - 4, 2, panelCx, knob.y, 14);
    kGrad.addColorStop(0, '#cbd5e1');
    kGrad.addColorStop(0.65, '#64748b');
    kGrad.addColorStop(1, '#334155');
    ctx.fillStyle = kGrad;
    ctx.beginPath();
    ctx.arc(panelCx, knob.y, 12.5, 0, Math.PI * 2);
    ctx.fill();

    // Pointer indicator line on knob
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(panelCx, knob.y);
    ctx.lineTo(panelCx + Math.cos(knob.ang) * 10, knob.y + Math.sin(knob.ang) * 10);
    ctx.stroke();

    ctx.font = `600 8.5px ${FONT_MONO}`;
    ctx.fillStyle = '#cbd5e1';
    ctx.textAlign = 'center';
    ctx.fillText(knob.label, panelCx, knob.y + 23);
  }

  // 3. Recessed Deep-Green / Charcoal CRT Screen with Illuminated Graticule
  ctx.fillStyle = '#07110e';
  ctx.beginPath();
  ctx.roundRect(screenLeft - 3, screenTop - 3, screenW + 6, screenH + 6, 6);
  ctx.fill();

  const crtGrad = ctx.createRadialGradient(
    screenLeft + screenW * 0.5,
    screenTop + screenH * 0.45,
    20,
    screenLeft + screenW * 0.5,
    screenTop + screenH * 0.5,
    screenW * 0.72
  );
  crtGrad.addColorStop(0, '#122922');
  crtGrad.addColorStop(1, '#091713');
  ctx.fillStyle = crtGrad;
  ctx.beginPath();
  ctx.roundRect(screenLeft, screenTop, screenW, screenH, 4);
  ctx.fill();

  // 10x8 illuminated graticule divisions
  ctx.strokeStyle = 'rgba(74, 222, 128, 0.16)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let c = 1; c < 10; c++) {
    const gx = Math.round(screenLeft + c * divPx) + 0.5;
    ctx.moveTo(gx, screenTop);
    ctx.lineTo(gx, screenTop + screenH);
  }
  for (let r = 1; r < 8; r++) {
    const gy = Math.round(screenTop + r * divPx) + 0.5;
    ctx.moveTo(screenLeft, gy);
    ctx.lineTo(screenLeft + screenW, gy);
  }
  ctx.stroke();

  // Stronger center axes + 0.2-div sub-ticks
  const midX = Math.round(screenLeft + 5 * divPx) + 0.5;
  const midY = Math.round(screenCenterY) + 0.5;
  ctx.strokeStyle = 'rgba(74, 222, 128, 0.34)';
  ctx.lineWidth = 1.15;
  ctx.beginPath();
  ctx.moveTo(screenLeft, midY);
  ctx.lineTo(screenLeft + screenW, midY);
  ctx.moveTo(midX, screenTop);
  ctx.lineTo(midX, screenTop + screenH);
  ctx.stroke();

  ctx.beginPath();
  const subStep = divPx / 5;
  for (let i = 1; i < 50; i++) {
    if (i % 5 === 0) continue;
    const tx = Math.round(screenLeft + i * subStep) + 0.5;
    ctx.moveTo(tx, midY - 3);
    ctx.lineTo(tx, midY + 3);
  }
  for (let j = 1; j < 40; j++) {
    if (j % 5 === 0) continue;
    const ty = Math.round(screenTop + j * subStep) + 0.5;
    ctx.moveTo(midX - 3, ty);
    ctx.lineTo(midX + 3, ty);
  }
  ctx.stroke();

  // Trigger caret on left axis
  ctx.fillStyle = '#4ade80';
  ctx.beginPath();
  ctx.moveTo(screenLeft + 1, midY - 4);
  ctx.lineTo(screenLeft + 8, midY);
  ctx.lineTo(screenLeft + 1, midY + 4);
  ctx.closePath();
  ctx.fill();

  // 4. Phosphor-green waveform trace (clipped inside CRT)
  ctx.save();
  ctx.beginPath();
  ctx.rect(screenLeft + 1, screenTop + 1, screenW - 2, screenH - 2);
  ctx.clip();

  const totalWindowSec = (10 * state.secPerDivMs) / 1000;
  const pxPerVolt = divPx / state.voltsPerDiv;
  const nominalPeakVolts = 2.0 + state.strikeEnergy * 0.45;

  const tracePoints: Array<[number, number]> = [];
  let drewLive = false;

  if (state.liveSamples && state.liveSamples.length > 0 && state.liveSampleRate > 0) {
    const neededSamples = Math.ceil(totalWindowSec * state.liveSampleRate);
    const maxSearch = state.liveSamples.length - neededSamples - 2;
    if (maxSearch > 16) {
      let peakAbs = 0;
      for (let i = 0; i < Math.min(2048, state.liveSamples.length); i++) {
        const a = Math.abs(state.liveSamples[i]);
        if (a > peakAbs) peakAbs = a;
      }
      if (peakAbs > 0.008) {
        const trig = findRisingZeroCrossing(state.liveSamples, 1, maxSearch);
        if (trig.found) {
          const steps = Math.min(540, screenW);
          const normScale = (nominalPeakVolts / peakAbs) * state.liveSignalScaleVolts;
          for (let s = 0; s <= steps; s++) {
            const u = s / steps;
            const sampleF = trig.sampleIndex + u * neededSamples;
            const idx = Math.floor(sampleF);
            const frac = sampleF - idx;
            const raw =
              state.liveSamples[idx] +
              frac * (state.liveSamples[idx + 1] - state.liveSamples[idx]);
            const volts = raw * normScale;
            tracePoints.push([screenLeft + u * screenW, screenCenterY - volts * pxPerVolt]);
          }
          drewLive = true;
        }
      }
    }
  }

  if (!drewLive) {
    const steps = Math.max(360, screenW);
    for (let s = 0; s <= steps; s++) {
      const u = s / steps;
      const tSec = u * totalWindowSec;
      const volts = evaluateOscilloscopeAnalytical(tSec, state.frequencyHz, nominalPeakVolts);
      tracePoints.push([screenLeft + u * screenW, screenCenterY - volts * pxPerVolt]);
    }
  }

  const strokeTrace = (color: string, widthPx: number) => {
    ctx.beginPath();
    for (let i = 0; i < tracePoints.length; i++) {
      const [px, py] = tracePoints[i];
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = widthPx;
    ctx.lineJoin = 'round';
    ctx.stroke();
  };

  // Subtle CRT phosphor halo + razor-sharp bright emerald trace core
  strokeTrace('rgba(74, 222, 128, 0.26)', 6.5);
  strokeTrace('#4ade80', 2.2);
  strokeTrace('#dcfce7', 0.9);

  // Optional Teacher Truth Overlay: exact period T bracket on CRT
  if (state.showTruth && state.frequencyHz > 0) {
    const periodMs = 1000 / state.frequencyHz;
    const divsForT = periodMs / state.secPerDivMs;
    const showHalf = divsForT > 9.8;
    const spanDivs = showHalf ? divsForT / 2 : divsForT;
    if (spanDivs >= 0.4 && spanDivs <= 9.9) {
      const x1 = screenLeft;
      const x2 = screenLeft + spanDivs * divPx;
      const bracketY = screenTop + divPx * 0.72;

      ctx.strokeStyle = 'rgba(251, 191, 36, 0.75)';
      ctx.lineWidth = 1.1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(x2, bracketY + 4);
      ctx.lineTo(x2, screenCenterY);
      ctx.stroke();
      ctx.setLineDash([]);

      drawPeriodDoubleArrow(
        ctx,
        x1,
        bracketY,
        x2,
        showHalf
          ? `T/2 = ${(periodMs / 2).toFixed(2)} ms`
          : `T = ${periodMs.toFixed(2)} ms (${divsForT.toFixed(2)} ô)`
      );
    }
  }
  ctx.restore();

  // Subtle top-left glass reflection glint on CRT
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(screenLeft + 10, screenTop + 6);
  ctx.lineTo(screenLeft + screenW * 0.35, screenTop + 6);
  ctx.stroke();

  // Bottom engraved bezel readout bar
  const footerY = screenTop + screenH + 19;
  ctx.font = `500 11px ${FONT_MONO}`;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#cbd5e1';
  ctx.textAlign = 'left';
  ctx.fillText(`CH1  ${state.voltsPerDiv} V/ô`, screenLeft + 2, footerY);
  ctx.textAlign = 'center';
  ctx.fillText(`TIME  ${state.secPerDivMs} ms/ô`, screenLeft + screenW * 0.5, footerY);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#4ade80';
  ctx.fillText('TRIG ↗ 0V', screenLeft + screenW - 2, footerY);
  ctx.restore();

  // Tiny metallic BNC pin dot
  drawSphere(ctx, '#cbd5e1', 3.4, bezelX - 3, bncY);
}
