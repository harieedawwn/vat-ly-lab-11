import {
  evaluateAirColumnWave,
  evaluateTubeAcoustics,
  TUBE_LENGTH_MM,
} from '../../physics/acoustics.physics';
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
import { drawAcousticsGrid } from './oscilloscope.renderer';

export interface TubeRenderState {
  t: number;
  frequencyHz: number;
  pistonMm: number;
  showStandingWave: boolean;
  recordedL1Mm: number | null;
  recordedL2Mm: number | null;
  isHoveringPiston: boolean;
  isDraggingPiston: boolean;
  showPistonHint: boolean;
  isAudioActive: boolean;
  isDark?: boolean;
}

export interface TubeHitGeometry {
  tubeLeft: number;
  tubeRight: number;
  tubeTopY: number;
  tubeBottomY: number;
  mmToY: (mm: number) => number;
  yToMm: (py: number) => number;
}

const FONT_MONO = '"JetBrains Mono", ui-monospace, monospace';

export function getTubeHitGeometry(size: CanvasSize): TubeHitGeometry {
  const { width, height } = size;
  const stageTop = 92;
  const stageBottom = height - 134;
  const tubeH = Math.max(240, stageBottom - stageTop);
  const tubeTopY = stageTop;
  const tubeBottomY = tubeTopY + tubeH;
  // Reserve 24px inside the upper rim of the glass cylinder so the 18px plunger + eyelet
  // stay completely inside the tube and never collide with the overhead pulley at 650 mm.
  const scaleTopY = tubeTopY + 24;
  const scaleH = Math.max(200, tubeBottomY - scaleTopY);

  const centerX = width * 0.45;
  const tubeW = 78;
  const tubeLeft = centerX - tubeW / 2;
  const tubeRight = centerX + tubeW / 2;

  const mmToY = (mm: number) =>
    tubeBottomY -
    (Math.max(0, Math.min(TUBE_LENGTH_MM, mm)) / TUBE_LENGTH_MM) * scaleH;
  const yToMm = (py: number) =>
    Math.round(
      Math.max(
        0,
        Math.min(TUBE_LENGTH_MM, ((tubeBottomY - py) / scaleH) * TUBE_LENGTH_MM)
      )
    );

  return {
    tubeLeft,
    tubeRight,
    tubeTopY,
    tubeBottomY,
    mmToY,
    yToMm,
  };
}

/** Wooden-cabinet speaker with visibly vibrating paper cone at bottom of resonance tube. */
function drawWoodenSpeaker(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  speakerTopY: number,
  t: number,
  resonanceFactor: number,
  isAudioActive: boolean
): void {
  const cabW = 112;
  const cabH = 44;
  const cabX = centerX - cabW / 2;
  const cabY = speakerTopY + 8;

  const vibAmp = (isAudioActive ? 2.8 : 1.3) * (0.7 + 0.85 * resonanceFactor);
  const coneShift = Math.sin(t * 48) * vibAmp;

  ctx.save();
  // Soft shadow beneath speaker cabinet
  ctx.fillStyle = 'rgba(15, 25, 40, 0.16)';
  ctx.beginPath();
  ctx.roundRect(cabX + 3, cabY + 4, cabW, cabH, 5);
  ctx.fill();

  // Warm walnut wooden speaker enclosure
  const woodGrad = ctx.createLinearGradient(cabX, cabY, cabX + cabW, cabY);
  woodGrad.addColorStop(0, '#9a6539');
  woodGrad.addColorStop(0.28, '#c68d5b');
  woodGrad.addColorStop(0.75, '#a87041');
  woodGrad.addColorStop(1, '#754925');
  ctx.fillStyle = woodGrad;
  ctx.strokeStyle = '#4e2e16';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(cabX, cabY, cabW, cabH, 5);
  ctx.fill();
  ctx.stroke();

  // Decorative wood grain & top bezel lip
  ctx.fillStyle = '#262f3b';
  ctx.beginPath();
  ctx.roundRect(centerX - 42, cabY - 4, 84, 12, 3);
  ctx.fill();

  // Visibly vibrating dark paper speaker cone facing upward into the open glass tube
  const coneGrad = ctx.createLinearGradient(centerX - 34, cabY, centerX + 34, cabY);
  coneGrad.addColorStop(0, '#1e293b');
  coneGrad.addColorStop(0.5, '#475569');
  coneGrad.addColorStop(1, '#0f172a');
  ctx.fillStyle = coneGrad;
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(centerX - 36, cabY - 2);
  ctx.lineTo(centerX + 36, cabY - 2);
  ctx.lineTo(centerX + 18, cabY + 14 + coneShift);
  ctx.lineTo(centerX - 18, cabY + 14 + coneShift);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Central dust-cap dome vibrating with cone
  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.ellipse(centerX, cabY + 10 + coneShift, 11, 4.5, 0, Math.PI, Math.PI * 2);
  ctx.fill();

  // Subtle acoustic pressure wavefront arcs entering open tube mouth
  for (let i = 0; i < 2; i++) {
    const r = ((t * 42 + i * 14) % 28) + 8;
    const alpha = (1 - r / 38) * (0.28 + resonanceFactor * 0.55);
    ctx.strokeStyle = PALETTE.blue;
    ctx.globalAlpha = Math.max(0, alpha);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(centerX, speakerTopY + 6, r, Math.PI * 1.18, Math.PI * 1.82);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  drawHaloLabel(ctx, 'Loa phát âm', centerX, cabY + cabH - 12, {
    size: 9.5,
    color: '#fef3c7',
    halo: 'rgba(62, 34, 14, 0.72)',
  });
  ctx.restore();
}

/** Dual-pulley overhead guide suspending the metallic piston with external brass counterweight. */
function drawTopPulleyAndCord(
  ctx: CanvasRenderingContext2D,
  tubeCenterX: number,
  tubeRight: number,
  tubeTopY: number,
  pistonY: number,
  pistonMm: number,
  meterX: number
): void {
  const pulleyR = 10;
  const pulleyY = Math.max(32, tubeTopY - 34);
  const leftPulleyX = tubeCenterX + pulleyR;
  const outerPulleyX = Math.max(
    tubeRight + 32,
    Math.min(meterX - 32, tubeRight + 78)
  );
  const cordRightX = outerPulleyX + pulleyR;
  const weightTravel = ((TUBE_LENGTH_MM - pistonMm) / TUBE_LENGTH_MM) * 140;
  const counterweightY = tubeTopY + 34 + weightTravel;

  const drawPulleyWheel = (px: number, py: number, spinSign: number) => {
    const wheelGrad = ctx.createRadialGradient(
      px - 3,
      py - 3,
      1.5,
      px,
      py,
      pulleyR
    );
    wheelGrad.addColorStop(0, '#f8fafc');
    wheelGrad.addColorStop(0.6, '#cbd5e1');
    wheelGrad.addColorStop(1, '#64748b');
    ctx.fillStyle = wheelGrad;
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(px, py, pulleyR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.arc(px, py, pulleyR - 3, 0, Math.PI * 2);
    ctx.stroke();

    const wheelAng = spinSign * (pistonMm / TUBE_LENGTH_MM) * Math.PI * 7;
    ctx.beginPath();
    ctx.moveTo(
      px - Math.cos(wheelAng) * (pulleyR - 4),
      py - Math.sin(wheelAng) * (pulleyR - 4)
    );
    ctx.lineTo(
      px + Math.cos(wheelAng) * (pulleyR - 4),
      py + Math.sin(wheelAng) * (pulleyR - 4)
    );
    ctx.stroke();

    drawSphere(ctx, '#475569', 2.8, px, py);
  };

  ctx.save();
  // Overhead brushed-metal gantry arm anchored to the top collar outside the glass wall
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 3.5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(tubeRight + 2, tubeTopY);
  ctx.lineTo(tubeRight + 2, pulleyY);
  ctx.moveTo(leftPulleyX, pulleyY);
  ctx.lineTo(outerPulleyX, pulleyY);
  ctx.stroke();

  // Taut shaded pulley cord: piston eyelet -> left pulley -> top span -> outer pulley -> external counterweight
  strokeShadedTube(
    ctx,
    () => {
      ctx.moveTo(tubeCenterX, pistonY - 18);
      ctx.lineTo(tubeCenterX, pulleyY);
      ctx.arc(leftPulleyX, pulleyY, pulleyR, Math.PI, Math.PI * 1.5, false);
      ctx.lineTo(outerPulleyX, pulleyY - pulleyR);
      ctx.arc(outerPulleyX, pulleyY, pulleyR, Math.PI * 1.5, Math.PI * 2, false);
      ctx.lineTo(cordRightX, counterweightY);
    },
    2.4,
    '#64748b',
    '#1e293b'
  );

  // Two grooved brushed-metal pulley wheels
  drawPulleyWheel(leftPulleyX, pulleyY, 1);
  drawPulleyWheel(outerPulleyX, pulleyY, 1);

  // Small brass counterweight cylinder hanging cleanly outside the glass tube
  const brassGrad = ctx.createLinearGradient(
    cordRightX - 5,
    counterweightY,
    cordRightX + 5,
    counterweightY
  );
  brassGrad.addColorStop(0, '#d97706');
  brassGrad.addColorStop(0.4, '#fcd34d');
  brassGrad.addColorStop(1, '#92400e');
  ctx.fillStyle = brassGrad;
  ctx.strokeStyle = '#451a03';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.roundRect(cordRightX - 5, counterweightY, 10, 19, 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/** Crisp vertical segmented dB sound-level LED bar meter + subtle resonance pill. */
function drawLedDecibelMeter(
  ctx: CanvasRenderingContext2D,
  meterX: number,
  meterTop: number,
  meterBottom: number,
  decibelLevel: number,
  isAtResonance: boolean,
  theme: CanvasTheme
): void {
  const meterW = 34;
  const meterH = meterBottom - meterTop;
  const minDb = 40;
  const maxDb = 90;
  const normDb = Math.max(0, Math.min(1, (decibelLevel - minDb) / (maxDb - minDb)));

  ctx.save();
  // Dark-slate instrument housing for LED column
  ctx.fillStyle = 'rgba(15, 25, 40, 0.14)';
  ctx.beginPath();
  ctx.roundRect(meterX - 5, meterTop - 4, meterW + 12, meterH + 10, 6);
  ctx.fill();

  ctx.fillStyle = '#1e2530';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(meterX - 6, meterTop - 6, meterW + 12, meterH + 12, 6);
  ctx.fill();
  ctx.stroke();

  // 20 discrete LED bar segments climbing brightly into green -> amber -> red peak zone
  const segments = 20;
  const segGap = 3;
  const segH = (meterH - (segments - 1) * segGap) / segments;
  const litCount = Math.round(normDb * segments);

  for (let i = 0; i < segments; i++) {
    const sy = meterBottom - (i + 1) * segH - i * segGap;
    const isLit = i < litCount;
    const frac = (i + 1) / segments;

    let litColor = '#22c55e'; // emerald green
    let dimColor = '#143322';
    if (frac > 0.8) {
      litColor = '#ef4444'; // vivid red peak
      dimColor = '#3a161a';
    } else if (frac > 0.58) {
      litColor = '#f59e0b'; // warm amber resonance climb
      dimColor = '#382a12';
    }

    ctx.fillStyle = isLit ? litColor : dimColor;
    ctx.beginPath();
    ctx.roundRect(meterX + 2, sy, meterW - 4, Math.max(2, segH), 1.5);
    ctx.fill();

    // Subtle specular highlight across lit LED bar
    if (isLit) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.32)';
      ctx.fillRect(meterX + 4, sy + 1, meterW - 8, Math.max(1, segH * 0.28));
    }
  }

  // Scale ticks 40..90 dB on right of meter
  ctx.font = `500 10.5px ${FONT_MONO}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  for (let db = 40; db <= 90; db += 10) {
    const ty = Math.round(meterBottom - ((db - minDb) / (maxDb - minDb)) * meterH) + 0.5;
    ctx.strokeStyle = theme.axis;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(meterX + meterW + 6, ty);
    ctx.lineTo(meterX + meterW + 12, ty);
    ctx.stroke();

    ctx.fillStyle = db >= 80 ? theme.red : theme.muted;
    ctx.fillText(`${db} dB`, meterX + meterW + 15, ty);
  }

  // Live numeric dB readout above meter
  const readoutColor =
    decibelLevel >= 80
      ? theme.red
      : decibelLevel >= 68
        ? theme.amber
        : theme.green;
  drawHaloLabel(ctx, `${decibelLevel.toFixed(1)} dB`, meterX + meterW / 2, meterTop - 18, {
    size: 13,
    color: readoutColor,
    halo: theme.halo,
    mono: true,
  });

  // Subtle "Cộng hưởng!" badge cleanly above dB readout when near resonance peak
  if (isAtResonance) {
    const pillW = 94;
    const pillH = 22;
    const pillX = meterX + meterW / 2 - pillW / 2;
    const pillY = meterTop - 52;
    ctx.fillStyle = PALETTE.red;
    ctx.beginPath();
    ctx.roundRect(pillX, pillY, pillW, pillH, 11);
    ctx.fill();
    ctx.font = '600 11px "Be Vietnam Pro", sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Cộng hưởng!', meterX + meterW / 2, pillY + pillH / 2 + 0.5);
  }

  drawHaloLabel(ctx, 'Mức cường độ', meterX + meterW / 2, meterBottom + 18, {
    size: 11,
    color: theme.inkSoft,
    halo: theme.halo,
  });
  ctx.restore();
}

export function renderResonanceTubeScene(
  ctx: CanvasRenderingContext2D,
  size: CanvasSize,
  state: TubeRenderState
): void {
  const { width, height } = size;
  const isDark = state.isDark ?? isCanvasDarkMode();
  const theme = getCanvasTheme(isDark);
  drawAcousticsGrid(ctx, width, height, isDark);

  const geom = getTubeHitGeometry(size);
  const { tubeLeft, tubeRight, tubeTopY, tubeBottomY, mmToY } = geom;
  const tubeW = tubeRight - tubeLeft;
  const tubeCenterX = (tubeLeft + tubeRight) * 0.5;
  const pistonY = mmToY(state.pistonMm);

  const acoustics = evaluateTubeAcoustics(state.pistonMm, state.frequencyHz);
  const isAtResonance = acoustics.activeResonanceOrder !== null;

  // 1. Finely Etched Brushed-Metal Millimeter Scale (0 - 650 mm) on left of tube
  const rulerRight = tubeLeft - 24;
  const rulerW = 46;
  ctx.save();
  const rulerGrad = ctx.createLinearGradient(rulerRight - rulerW, 0, rulerRight, 0);
  rulerGrad.addColorStop(0, '#eef3f8');
  rulerGrad.addColorStop(1, '#dce5ef');
  ctx.fillStyle = rulerGrad;
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(rulerRight - rulerW, tubeTopY - 4, rulerW, tubeBottomY - tubeTopY + 8, 2);
  ctx.fill();
  ctx.stroke();

  ctx.font = `500 10px ${FONT_MONO}`;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  for (let mm = 0; mm <= TUBE_LENGTH_MM; mm += 10) {
    const py = Math.round(mmToY(mm)) + 0.5;
    const isMajor = mm % 100 === 0;
    const isMid = mm % 50 === 0;
    const tickLen = isMajor ? 12 : isMid ? 8 : 4;

    ctx.strokeStyle = isMajor ? '#334155' : '#64748b';
    ctx.lineWidth = isMajor ? 1.2 : 0.85;
    ctx.beginPath();
    ctx.moveTo(rulerRight - tickLen, py);
    ctx.lineTo(rulerRight, py);
    ctx.stroke();

    if (isMid) {
      ctx.fillStyle = isMajor ? PALETTE.ink : PALETTE.muted;
      ctx.fillText(`${mm}`, rulerRight - 15, py);
    }
  }
  drawHaloLabel(ctx, 'mm', rulerRight - 14, tubeTopY - 14, {
    size: 10.5,
    color: theme.muted,
    halo: theme.halo,
    mono: true,
    align: 'right',
  });
  ctx.restore();

  // Recorded l1 / l2 reference markers on scale
  const drawRecordedMark = (mm: number | null, label: string, color: string) => {
    if (mm === null) return;
    const py = Math.round(mmToY(mm)) + 0.5;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.4;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(rulerRight - rulerW - 8, py);
    ctx.lineTo(tubeLeft, py);
    ctx.stroke();
    ctx.setLineDash([]);
    drawHaloLabel(ctx, `${label} = ${mm}`, rulerRight - rulerW - 12, py, {
      size: 11,
      color,
      halo: theme.halo,
      mono: true,
      align: 'right',
    });
    ctx.restore();
  };
  drawRecordedMark(state.recordedL1Mm, 'l₁', theme.blue);
  drawRecordedMark(state.recordedL2Mm, 'l₂', theme.amber);

  // 2. Pulley & Suspension Cord above tube
  const meterX = Math.min(width - 116, tubeRight + 128);
  drawTopPulleyAndCord(
    ctx,
    tubeCenterX,
    tubeRight,
    tubeTopY,
    pistonY,
    state.pistonMm,
    meterX
  );

  // 3. Vertical Transparent Glass / Acrylic Resonance Cylinder
  ctx.save();
  // Soft cylinder shadow
  ctx.fillStyle = 'rgba(15, 25, 40, 0.08)';
  ctx.fillRect(tubeLeft + 4, tubeTopY + 3, tubeW, tubeBottomY - tubeTopY);

  // Subtle translucent glass body gradient (calibrated so acrylic gleams cleanly in both Light & Dark Mode)
  const glassGrad = ctx.createLinearGradient(tubeLeft, 0, tubeRight, 0);
  if (isDark) {
    glassGrad.addColorStop(0, 'rgba(148, 184, 224, 0.18)');
    glassGrad.addColorStop(0.18, 'rgba(226, 240, 255, 0.24)');
    glassGrad.addColorStop(0.55, 'rgba(148, 184, 224, 0.10)');
    glassGrad.addColorStop(0.84, 'rgba(226, 240, 255, 0.20)');
    glassGrad.addColorStop(1, 'rgba(148, 184, 224, 0.16)');
  } else {
    glassGrad.addColorStop(0, 'rgba(186, 214, 240, 0.36)');
    glassGrad.addColorStop(0.18, 'rgba(255, 255, 255, 0.72)');
    glassGrad.addColorStop(0.55, 'rgba(241, 248, 255, 0.42)');
    glassGrad.addColorStop(0.84, 'rgba(255, 255, 255, 0.65)');
    glassGrad.addColorStop(1, 'rgba(170, 202, 232, 0.38)');
  }
  ctx.fillStyle = glassGrad;
  ctx.fillRect(tubeLeft, tubeTopY, tubeW, tubeBottomY - tubeTopY);

  // Slight air-column resonance glow tint below piston
  if (acoustics.resonanceFactor > 0.08) {
    ctx.fillStyle = isDark
      ? `rgba(96, 165, 250, ${(acoustics.resonanceFactor * 0.18).toFixed(3)})`
      : `rgba(28, 126, 214, ${(acoustics.resonanceFactor * 0.13).toFixed(3)})`;
    ctx.fillRect(tubeLeft + 2, pistonY, tubeW - 4, tubeBottomY - pistonY);
  }

  // Optional Teacher Overlay: Soft Translucent Standing Wave Loops + Glowing Red Nodes
  if (state.showStandingWave && state.pistonMm > 12) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(tubeLeft + 2, pistonY + 1, tubeW - 4, tubeBottomY - pistonY - 1);
    ctx.clip();

    const maxHalfW = tubeW * 0.41 * (0.28 + 0.72 * acoustics.resonanceFactor);
    const steps = 120;

    // Soft translucent filled standing-wave loop body
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const yMm = (state.pistonMm * i) / steps;
      const env = Math.abs(
        evaluateAirColumnWave(yMm, state.pistonMm, 0, state.frequencyHz)
      );
      const px = tubeCenterX + env * maxHalfW;
      const py = mmToY(yMm);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    for (let i = steps; i >= 0; i--) {
      const yMm = (state.pistonMm * i) / steps;
      const env = Math.abs(
        evaluateAirColumnWave(yMm, state.pistonMm, 0, state.frequencyHz)
      );
      ctx.lineTo(tubeCenterX - env * maxHalfW, mmToY(yMm));
    }
    ctx.closePath();
    ctx.fillStyle = isAtResonance
      ? 'rgba(28, 126, 214, 0.22)'
      : 'rgba(28, 126, 214, 0.12)';
    ctx.fill();

    // Active oscillating standing wave curves
    ctx.strokeStyle = theme.blue;
    ctx.lineWidth = 2.1;
    for (const sign of [-1, 1]) {
      ctx.beginPath();
      for (let i = 0; i <= steps; i++) {
        const yMm = (state.pistonMm * i) / steps;
        const disp = evaluateAirColumnWave(
          yMm,
          state.pistonMm,
          state.t,
          state.frequencyHz
        );
        const px = tubeCenterX + sign * disp * maxHalfW;
        const py = mmToY(yMm);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }

    // Glowing red node markers along center axis inside the glass tube
    const halfLambda = acoustics.wavelengthMm / 2;
    for (let m = 0; ; m++) {
      const nodeMm = state.pistonMm - m * halfLambda;
      if (nodeMm < 6) break;
      const ny = mmToY(nodeMm);
      ctx.fillStyle = 'rgba(217, 45, 32, 0.28)';
      ctx.beginPath();
      ctx.arc(tubeCenterX, ny, 8.5, 0, Math.PI * 2);
      ctx.fill();
      drawSphere(ctx, PALETTE.red, 4.4, tubeCenterX, ny);
    }
    ctx.restore();
  }

  // 4. Metallic Piston Plunger inside glass cylinder (bottom face sits strictly at pistonY)
  const plungerH = 18;
  const plungerGrad = ctx.createLinearGradient(tubeLeft + 2, 0, tubeRight - 2, 0);
  plungerGrad.addColorStop(0, '#64748b');
  plungerGrad.addColorStop(0.28, '#e2e8f0');
  plungerGrad.addColorStop(0.55, '#94a3b8');
  plungerGrad.addColorStop(1, '#334155');
  ctx.fillStyle = plungerGrad;
  ctx.strokeStyle = state.isDraggingPiston ? PALETTE.blue : '#1e293b';
  ctx.lineWidth = state.isDraggingPiston ? 1.8 : 1.3;
  ctx.beginPath();
  ctx.roundRect(tubeLeft + 2, pistonY - plungerH, tubeW - 4, plungerH, 2);
  ctx.fill();
  ctx.stroke();

  // Dual black rubber O-ring seals on piston
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(tubeLeft + 2.5, pistonY - plungerH + 4.5);
  ctx.lineTo(tubeRight - 2.5, pistonY - plungerH + 4.5);
  ctx.moveTo(tubeLeft + 2.5, pistonY - 4.5);
  ctx.lineTo(tubeRight - 2.5, pistonY - 4.5);
  ctx.stroke();

  // Top suspension eyelet on piston
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(tubeCenterX, pistonY - plungerH - 3, 3.2, 0, Math.PI * 2);
  ctx.stroke();

  // Specular white glass reflection streaks OVER interior & piston for genuine transparent acrylic look
  ctx.fillStyle = isDark ? 'rgba(226, 240, 255, 0.24)' : 'rgba(255, 255, 255, 0.56)';
  ctx.fillRect(tubeLeft + 7, tubeTopY + 4, 5, tubeBottomY - tubeTopY - 8);
  ctx.fillStyle = isDark ? 'rgba(226, 240, 255, 0.12)' : 'rgba(255, 255, 255, 0.30)';
  ctx.fillRect(tubeLeft + 15, tubeTopY + 4, 2, tubeBottomY - tubeTopY - 8);
  ctx.fillStyle = isDark ? 'rgba(226, 240, 255, 0.16)' : 'rgba(255, 255, 255, 0.35)';
  ctx.fillRect(tubeRight - 10, tubeTopY + 4, 3, tubeBottomY - tubeTopY - 8);

  // Outer crisp glass cylinder walls
  ctx.strokeStyle = isDark ? '#94a3b8' : '#475569';
  ctx.lineWidth = 2.1;
  ctx.beginPath();
  ctx.moveTo(tubeLeft, tubeTopY);
  ctx.lineTo(tubeLeft, tubeBottomY);
  ctx.moveTo(tubeRight, tubeTopY);
  ctx.lineTo(tubeRight, tubeBottomY);
  ctx.stroke();

  // Top & bottom brushed aluminum ring collars
  for (const cy of [tubeTopY, tubeBottomY]) {
    const colGrad = ctx.createLinearGradient(tubeLeft - 6, cy - 4, tubeRight + 6, cy - 4);
    colGrad.addColorStop(0, '#94a3b8');
    colGrad.addColorStop(0.4, '#f1f5f9');
    colGrad.addColorStop(1, '#475569');
    ctx.fillStyle = colGrad;
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(tubeLeft - 6, cy - 4, tubeW + 12, 8, 2.5);
    ctx.fill();
    ctx.stroke();
  }

  // Pointer needle from piston face to etched millimeter ruler
  ctx.strokeStyle = theme.blue;
  ctx.fillStyle = theme.blue;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(tubeLeft, pistonY);
  ctx.lineTo(rulerRight + 2, pistonY);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(rulerRight + 1, pistonY);
  ctx.lineTo(rulerRight + 8, pistonY - 3.5);
  ctx.lineTo(rulerRight + 8, pistonY + 3.5);
  ctx.closePath();
  ctx.fill();

  // Subtle grab affordance + live mm readout on right of piston
  drawGrabAffordance(
    ctx,
    tubeCenterX,
    pistonY - plungerH / 2,
    plungerH * 0.72,
    state.isHoveringPiston || state.isDraggingPiston
  );

  drawHaloLabel(ctx, `${state.pistonMm} mm`, tubeRight + 12, pistonY - 4, {
    size: 12,
    color: state.isDraggingPiston ? theme.blue : theme.ink,
    halo: theme.halo,
    mono: true,
    align: 'left',
  });

  if (state.showPistonHint) {
    drawHaloLabel(ctx, 'Kéo pit-tông', tubeRight + 12, pistonY - 22, {
      size: 10.5,
      color: theme.blue,
      halo: theme.halo,
      align: 'left',
    });
  }
  ctx.restore();

  // 5. Wooden-Cabinet Speaker at Bottom
  drawWoodenSpeaker(
    ctx,
    tubeCenterX,
    tubeBottomY + 10,
    state.t,
    acoustics.resonanceFactor,
    state.isAudioActive
  );

  // 6. Vertical Segmented dB Sound-Level LED Bar Meter on Right
  drawLedDecibelMeter(
    ctx,
    meterX,
    tubeTopY + 34,
    tubeBottomY,
    acoustics.decibelLevel,
    isAtResonance,
    theme
  );
}
