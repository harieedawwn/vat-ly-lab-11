import type { CanvasSize } from '../../types/lab.types';
import {
  computeBatteryOls,
  evaluateBatteryCircuit,
  getCurrentSpreadA,
  MIN_OLS_CURRENT_SPREAD_A,
  PROTECTION_R0_OHM,
  type BatteryCircuitParams,
  type BatteryPresetId,
  type RecordedPoint,
} from '../../physics/circuits.physics';
import {
  clearCleanStage,
  drawGrabAffordance,
  drawHaloLabel,
  drawSphere,
  getCanvasTheme,
  isCanvasDarkMode,
  PALETTE,
  strokeShadedTube,
} from '../../render/materials';

export interface BatteryRenderState {
  params: BatteryCircuitParams;
  batteryPreset: BatteryPresetId;
  electronPhase: number;
  /** Smooth 0 (open) -> 1 (closed) knife-switch blade animation progress */
  switchProgress: number;
  isHoveringSwitch: boolean;
  showSwitchHint: boolean;
  isDraggingRheostat: boolean;
  isHoveringRheostat: boolean;
  showRheostatHint: boolean;
  recordedPoints: RecordedPoint[];
  maxRecordedPoints: number;
  showOlsFit: boolean;
  isDark?: boolean;
}

export interface BatteryLabGeometry {
  loopLeft: number;
  loopRight: number;
  loopTop: number;
  loopBottom: number;
  midX: number;
  midY: number;
  switchHitRect: { x: number; y: number; w: number; h: number };
  rheostatTrack: {
    xStart: number;
    xEnd: number;
    yCenter: number;
    hitRect: { x: number; y: number; w: number; h: number };
  };
}

const FONT_UI = '"Be Vietnam Pro", system-ui, sans-serif';
const FONT_MONO = '"JetBrains Mono", ui-monospace, monospace';

export function drawCircuitsGrid(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  isDark?: boolean
): void {
  clearCleanStage(ctx, width, height, isDark);
}

/**
 * Draw evenly spaced 3D shaded blue (or warning red) drift-electron spheres along a closed rectangular wire loop.
 * Direction: counter-clockwise (exiting '-' left terminal -> left wire -> bottom -> right -> '+' right terminal).
 */
export function drawRectLoopElectrons(
  ctx: CanvasRenderingContext2D,
  left: number,
  top: number,
  right: number,
  bottom: number,
  phase: number,
  spacingPx: number,
  color: string,
  skipZones: Array<{ x: number; y: number; w: number; h: number }>
): void {
  const w = right - left;
  const h = bottom - top;
  const perim = 2 * (w + h);
  if (perim <= 0) return;

  const count = Math.max(8, Math.floor(perim / spacingPx));
  const step = perim / count;
  const offset = ((phase % step) + step) % step;

  for (let i = 0; i < count; i++) {
    const s = (i * step + offset) % perim;
    let x = left;
    let y = top;
    if (s < h) {
      x = left;
      y = top + s;
    } else if (s < h + w) {
      x = left + (s - h);
      y = bottom;
    } else if (s < 2 * h + w) {
      x = right;
      y = bottom - (s - h - w);
    } else {
      x = right - (s - 2 * h - w);
      y = top;
    }

    let hidden = false;
    for (let z = 0; z < skipZones.length; z++) {
      const box = skipZones[z];
      if (x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h) {
        hidden = true;
        break;
      }
    }
    if (hidden) continue;

    drawSphere(ctx, color, 3.8, x, y);
  }
}

/**
 * Draw a crisp thin green conventional-current arrow 'I' parallel to an external circuit wire.
 */
export function drawCurrentDirectionArrow(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  labelOffsetX = 0,
  labelOffsetY = 0,
  isDark?: boolean
): void {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 12) return;

  const theme = getCanvasTheme(isDark ?? isCanvasDarkMode());
  const angle = Math.atan2(dy, dx);
  const head = 6.5;

  ctx.save();
  ctx.strokeStyle = theme.green;
  ctx.fillStyle = theme.green;
  ctx.lineWidth = 1.7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2 - Math.cos(angle) * (head * 0.65), y2 - Math.sin(angle) * (head * 0.65));
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(
    x2 - head * Math.cos(angle - Math.PI / 6.2),
    y2 - head * Math.sin(angle - Math.PI / 6.2)
  );
  ctx.lineTo(
    x2 - head * Math.cos(angle + Math.PI / 6.2),
    y2 - head * Math.sin(angle + Math.PI / 6.2)
  );
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  drawHaloLabel(
    ctx,
    'I',
    (x1 + x2) * 0.5 + labelOffsetX,
    (y1 + y2) * 0.5 + labelOffsetY,
    {
      size: 11,
      color: theme.green,
      mono: true,
      halo: theme.halo,
    }
  );
}

/**
 * Compact box-free 1-line legend contrasting drifting electrons e- (- -> +) vs conventional current I (+ -> -).
 */
export function drawCurrentConventionLegend(
  ctx: CanvasRenderingContext2D,
  cx: number,
  y: number,
  isDark?: boolean
): void {
  const theme = getCanvasTheme(isDark ?? isCanvasDarkMode());
  const textLeft = 'e⁻ (− → +)';
  const textSep = '·';
  const textRight = 'chiều I (+ → −)';

  ctx.save();
  ctx.font = `600 10.5px ${FONT_UI}`;
  const wLeft = ctx.measureText(textLeft).width;
  const wSep = ctx.measureText(textSep).width;
  const wRight = ctx.measureText(textRight).width;

  const dotR = 3.6;
  const arrowW = 14;
  const gapDot = 6;
  const gapSep = 10;
  const gapArrow = 5;
  const totalW =
    dotR * 2 + gapDot + wLeft + gapSep + wSep + gapSep + arrowW + gapArrow + wRight;
  let curX = cx - totalW * 0.5;

  // Blue 3D electron dot
  drawSphere(ctx, theme.blue, dotR, curX + dotR, y);
  curX += dotR * 2 + gapDot;

  drawHaloLabel(ctx, textLeft, curX, y, {
    size: 10.5,
    color: theme.blue,
    align: 'left',
    halo: theme.halo,
  });
  curX += wLeft + gapSep;

  drawHaloLabel(ctx, textSep, curX, y, {
    size: 10.5,
    color: theme.muted,
    align: 'left',
    halo: theme.halo,
  });
  curX += wSep + gapSep;

  // Crisp mini green conventional-current arrow
  const ax1 = curX;
  const ax2 = curX + arrowW;
  ctx.strokeStyle = theme.green;
  ctx.fillStyle = theme.green;
  ctx.lineWidth = 1.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(ax1, y);
  ctx.lineTo(ax2 - 4, y);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(ax2, y);
  ctx.lineTo(ax2 - 5, y - 3);
  ctx.lineTo(ax2 - 5, y + 3);
  ctx.closePath();
  ctx.fill();

  curX += arrowW + gapArrow;
  drawHaloLabel(ctx, textRight, curX, y, {
    size: 10.5,
    color: theme.green,
    align: 'left',
    halo: theme.halo,
  });
  ctx.restore();
}

export function getBatteryLabGeometry(size: CanvasSize): BatteryLabGeometry {
  const { width, height } = size;
  const stageTop = 64;
  const stageBottom = height - 74;
  const usableH = Math.max(260, stageBottom - stageTop);

  const leftAreaW = Math.floor(width * 0.50);
  const loopW = Math.min(390, Math.max(250, leftAreaW - 122));
  const loopH = Math.min(300, Math.max(210, usableH * 0.54));
  const loopLeft = Math.max(62, Math.floor((leftAreaW - loopW) * 0.5 - 8));
  const loopRight = loopLeft + loopW;
  const loopTop = Math.floor(stageTop + (usableH - loopH) * 0.58);
  const loopBottom = loopTop + loopH;
  const midX = loopLeft + loopW * 0.5;
  const midY = loopTop + loopH * 0.5;

  const rheoCenterX = loopLeft + loopW * 0.64;
  const rheoW = Math.min(138, Math.max(106, loopW * 0.36));
  const xStart = rheoCenterX - rheoW * 0.5 + 10;
  const xEnd = rheoCenterX + rheoW * 0.5 - 10;

  return {
    loopLeft,
    loopRight,
    loopTop,
    loopBottom,
    midX,
    midY,
    switchHitRect: {
      x: loopLeft - 42,
      y: midY - 40,
      w: 76,
      h: 80,
    },
    rheostatTrack: {
      xStart,
      xEnd,
      yCenter: loopBottom,
      hitRect: {
        x: xStart - 16,
        y: loopBottom - 40,
        w: xEnd - xStart + 32,
        h: 66,
      },
    },
  };
}

/**
 * Recessed benchtop digital multimeter housing (V or A) with backlit dark-slate LCD readout.
 */
export function drawBenchMultimeter(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  symbol: 'V' | 'A',
  valueText: string,
  accent: string,
  compact = false
): void {
  const w = compact ? 86 : 102;
  const h = compact ? 42 : 48;
  const x = cx - w * 0.5;
  const y = cy - h * 0.5;

  const isDark = isCanvasDarkMode();
  ctx.save();
  // Soft contact shadow
  ctx.fillStyle = isDark ? 'rgba(0, 0, 0, 0.45)' : 'rgba(15, 25, 40, 0.16)';
  ctx.beginPath();
  ctx.roundRect(x + 2.5, y + 3.5, w, h, 6);
  ctx.fill();

  // Matte slate instrument bezel
  const bodyGrad = ctx.createLinearGradient(x, y, x, y + h);
  bodyGrad.addColorStop(0, isDark ? '#475569' : '#3b4a5e');
  bodyGrad.addColorStop(0.5, isDark ? '#2e3b4e' : '#273445');
  bodyGrad.addColorStop(1, '#1b2432');
  ctx.fillStyle = bodyGrad;
  ctx.strokeStyle = isDark ? '#64748b' : '#0f172a';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 5.5);
  ctx.fill();
  ctx.stroke();

  // Subtle top bevel highlight
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x + 5, y + 1.5);
  ctx.lineTo(x + w - 5, y + 1.5);
  ctx.stroke();

  // Colored top-left meter symbol badge (V or A)
  const badgeW = 19;
  const badgeH = compact ? 17 : 19;
  const bx = x + 6;
  const by = y + (h - badgeH) * 0.5;
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.roundRect(bx, by, badgeW, badgeH, 3);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.font = `700 ${compact ? 10.5 : 11.5}px ${FONT_MONO}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(symbol, bx + badgeW * 0.5, by + badgeH * 0.5 + 0.5);

  // Recessed dark high-contrast LCD screen
  const lcdX = bx + badgeW + 5;
  const lcdY = y + 7;
  const lcdW = x + w - lcdX - 6;
  const lcdH = h - 14;

  ctx.fillStyle = '#0d1b18';
  ctx.strokeStyle = '#070f0d';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(lcdX, lcdY, lcdW, lcdH, 3);
  ctx.fill();
  ctx.stroke();

  // Subtle LCD inner rim shadow
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(lcdX + 2, lcdY + lcdH - 1);
  ctx.lineTo(lcdX + lcdW - 2, lcdY + lcdH - 1);
  ctx.stroke();

  // Crisp digital LCD value (tabular-nums)
  ctx.fillStyle = symbol === 'V' ? '#7dd3fc' : '#6ee7b7';
  ctx.font = `600 ${compact ? 11 : 12}px ${FONT_MONO}`;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillText(valueText, lcdX + lcdW - 4.5, lcdY + lcdH * 0.5 + 0.5);
  ctx.restore();
}

/**
 * Physical cylindrical battery cell with metallic brass positive cap (+) and distinct
 * visual styling for Pin mới (cobalt/silver), Pin cũ (worn matte slate), and Tự chỉnh (titanium/amber).
 */
function drawCylindricalBattery(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  preset: BatteryPresetId,
  emfV: number,
  isShortCircuit: boolean
): void {
  const bodyW = 114;
  const bodyH = 40;
  const x = cx - bodyW * 0.5 - 3;
  const y = cy - bodyH * 0.5;
  const capW = 9;
  const capH = 18;

  ctx.save();
  // Soft contact shadow underneath cylinder
  ctx.fillStyle = 'rgba(15, 25, 40, 0.18)';
  ctx.beginPath();
  ctx.roundRect(x + 3, y + 5, bodyW + capW - 2, bodyH, 6);
  ctx.fill();

  // Short-circuit thermal warning halo around cell
  if (isShortCircuit) {
    ctx.strokeStyle = PALETTE.red;
    ctx.lineWidth = 2.2;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.roundRect(x - 6, y - 6, bodyW + capW + 12, bodyH + 12, 8);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Left brushed steel negative end cap
  const negCapW = 8;
  const negGrad = ctx.createLinearGradient(0, y, 0, y + bodyH);
  negGrad.addColorStop(0, '#f1f5f9');
  negGrad.addColorStop(0.32, '#cbd5e1');
  negGrad.addColorStop(0.75, '#64748b');
  negGrad.addColorStop(1, '#334155');
  ctx.fillStyle = negGrad;
  ctx.beginPath();
  ctx.roundRect(x, y, negCapW + 6, bodyH, [5, 0, 0, 5]);
  ctx.fill();

  // Main cylindrical battery wrapper (distinct look for Pin mới vs Pin cũ vs Tự chỉnh)
  const wrapX = x + negCapW;
  const wrapW = bodyW - negCapW - 14;
  const wrapGrad = ctx.createLinearGradient(0, y, 0, y + bodyH);

  if (preset === 'new') {
    // Crisp glossy cobalt blue wrapper
    wrapGrad.addColorStop(0, '#60a5fa');
    wrapGrad.addColorStop(0.24, '#2563eb');
    wrapGrad.addColorStop(0.68, '#1d4ed8');
    wrapGrad.addColorStop(1, '#1e3a8a');
  } else if (preset === 'old') {
    // Muted worn slate-ash wrapper
    wrapGrad.addColorStop(0, '#cbd5e1');
    wrapGrad.addColorStop(0.28, '#94a3b8');
    wrapGrad.addColorStop(0.72, '#64748b');
    wrapGrad.addColorStop(1, '#3f4b5b');
  } else {
    // Brushed slate-amber custom lab cell
    wrapGrad.addColorStop(0, '#94a3b8');
    wrapGrad.addColorStop(0.28, '#475569');
    wrapGrad.addColorStop(0.74, '#334155');
    wrapGrad.addColorStop(1, '#1e293b');
  }

  ctx.fillStyle = wrapGrad;
  ctx.fillRect(wrapX, y, wrapW, bodyH);

  // Right metallic collar band (silver for Pin mới, tarnished grey for Pin cũ, warm brass for Tự chỉnh)
  const collarX = wrapX + wrapW;
  const collarW = 14;
  const collarGrad = ctx.createLinearGradient(0, y, 0, y + bodyH);
  if (preset === 'new') {
    collarGrad.addColorStop(0, '#ffffff');
    collarGrad.addColorStop(0.3, '#e2e8f0');
    collarGrad.addColorStop(0.72, '#94a3b8');
    collarGrad.addColorStop(1, '#475569');
  } else if (preset === 'old') {
    collarGrad.addColorStop(0, '#cbd5e1');
    collarGrad.addColorStop(0.4, '#8d99a6');
    collarGrad.addColorStop(1, '#475569');
  } else {
    collarGrad.addColorStop(0, '#fef3c7');
    collarGrad.addColorStop(0.35, '#f59e0b');
    collarGrad.addColorStop(1, '#92400e');
  }
  ctx.fillStyle = collarGrad;
  ctx.beginPath();
  ctx.roundRect(collarX, y, collarW, bodyH, [0, 4, 4, 0]);
  ctx.fill();

  // Subtle worn scuff streaks on Pin cũ so teachers can visually contrast new vs old cell from back of room
  if (preset === 'old') {
    ctx.strokeStyle = 'rgba(241, 245, 249, 0.25)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(wrapX + 12, y + 10);
    ctx.lineTo(wrapX + 34, y + 10);
    ctx.moveTo(wrapX + 54, y + 29);
    ctx.lineTo(wrapX + 78, y + 29);
    ctx.stroke();
  }

  // Upper cylindrical specular sheen stripe
  ctx.fillStyle =
    preset === 'old' ? 'rgba(255, 255, 255, 0.14)' : 'rgba(255, 255, 255, 0.30)';
  ctx.fillRect(x + 4, y + 4, bodyW - 8, 5.5);

  // Outer cylinder crisp border
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(x, y, bodyW, bodyH, 5);
  ctx.stroke();

  // Protruding metallic brass positive cap (+) on right end
  const capX = x + bodyW;
  const capY = cy - capH * 0.5;
  const brassGrad = ctx.createLinearGradient(0, capY, 0, capY + capH);
  brassGrad.addColorStop(0, '#fef3c7');
  brassGrad.addColorStop(0.35, '#f59e0b');
  brassGrad.addColorStop(0.75, '#b45309');
  brassGrad.addColorStop(1, '#78350f');
  ctx.fillStyle = brassGrad;
  ctx.strokeStyle = '#451a03';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.roundRect(capX - 1, capY, capW, capH, [0, 3.5, 3.5, 0]);
  ctx.fill();
  ctx.stroke();

  // Crisp silkscreen label on battery wrapper
  ctx.fillStyle = preset === 'old' ? '#f1f5f9' : '#ffffff';
  ctx.font = `700 10px ${FONT_UI}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const badge =
    preset === 'new' ? 'PIN MỚI' : preset === 'old' ? 'PIN CŨ' : 'NGUỒN PIN';
  ctx.fillText(badge, wrapX + wrapW * 0.5, cy - 5);

  ctx.fillStyle = preset === 'old' ? '#e2e8f0' : '#dbeafe';
  ctx.font = `600 9.5px ${FONT_MONO}`;
  ctx.fillText(
    preset === 'custom' ? `${emfV.toFixed(1)} V · (E, r)` : '1.5 V · (E, r)',
    wrapX + wrapW * 0.5,
    cy + 8
  );

  const theme = getCanvasTheme(isCanvasDarkMode());
  // Polarity signs (- on left steel end, + on right brass collar)
  drawHaloLabel(ctx, '−', x - 11, cy - 11, {
    size: 13,
    color: theme.blue,
    mono: true,
    halo: theme.halo,
  });
  drawHaloLabel(ctx, '+', capX + capW + 10, cy - 11, {
    size: 13,
    color: theme.red,
    mono: true,
    halo: theme.halo,
  });

  // Short-circuit stark red alert badge directly beneath battery
  if (isShortCircuit) {
    const warnW = 108;
    const warnH = 23;
    const wx = cx - warnW * 0.5;
    const wy = y + bodyH + 10;
    ctx.fillStyle = PALETTE.red;
    ctx.beginPath();
    ctx.roundRect(wx, wy, warnW, warnH, 4);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.font = `600 11px ${FONT_UI}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Đoản mạch!', cx, wy + warnH * 0.5 + 0.5);
  }
  ctx.restore();
}

/**
 * Interactive benchtop mechanical knife switch K with smoothly pivoting copper blade & bakelite handle.
 */
function drawKnifeSwitch(
  ctx: CanvasRenderingContext2D,
  x: number,
  midY: number,
  progress: number,
  isHovered: boolean,
  showHint: boolean
): void {
  const swTopY = midY - 23;
  const swBotY = midY + 23;
  const baseW = 24;
  const baseH = 62;

  ctx.save();
  // Insulated dark-slate phenolic switch baseplate
  ctx.fillStyle = 'rgba(15, 25, 40, 0.14)';
  ctx.beginPath();
  ctx.roundRect(x - baseW * 0.5 + 2, midY - baseH * 0.5 + 3, baseW, baseH, 4);
  ctx.fill();

  const baseGrad = ctx.createLinearGradient(x - baseW * 0.5, 0, x + baseW * 0.5, 0);
  baseGrad.addColorStop(0, '#475569');
  baseGrad.addColorStop(0.5, '#334155');
  baseGrad.addColorStop(1, '#1e293b');
  ctx.fillStyle = baseGrad;
  ctx.strokeStyle = isHovered ? PALETTE.blue : '#0f172a';
  ctx.lineWidth = isHovered ? 1.8 : 1.2;
  ctx.beginPath();
  ctx.roundRect(x - baseW * 0.5, midY - baseH * 0.5, baseW, baseH, 4);
  ctx.fill();
  ctx.stroke();

  // Top brass contact jaw clip
  ctx.fillStyle = '#d97706';
  ctx.strokeStyle = '#78350f';
  ctx.lineWidth = 1.1;
  ctx.fillRect(x - 5.5, swTopY - 4, 11, 8);
  ctx.strokeRect(x - 5.5, swTopY - 4, 11, 8);

  // Pivoting copper knife blade (0 = open 42 deg left, 1 = closed vertical)
  const bladeLen = swBotY - swTopY;
  const openAngle = -Math.PI * 0.5 - 0.72 * (1 - progress);
  const tipX = x + Math.cos(openAngle) * bladeLen;
  const tipY = swBotY + Math.sin(openAngle) * bladeLen;

  strokeShadedTube(
    ctx,
    () => {
      ctx.moveTo(x, swBotY);
      ctx.lineTo(tipX, tipY);
    },
    5.6,
    '#f59e0b',
    '#78350f'
  );

  // Insulated red bakelite handle knob extending slightly beyond blade tip
  const handleX = x + Math.cos(openAngle) * (bladeLen + 7);
  const handleY = swBotY + Math.sin(openAngle) * (bladeLen + 7);
  drawSphere(ctx, progress > 0.5 ? PALETTE.green : PALETTE.red, 5.2, handleX, handleY);

  // Bottom brass hinge post
  drawSphere(ctx, '#d97706', 5.2, x, swBotY);
  drawSphere(ctx, '#d97706', 4.2, x, swTopY);

  if (isHovered || showHint) {
    drawGrabAffordance(ctx, x - 4, midY, 24, isHovered);
  }

  const theme = getCanvasTheme(isCanvasDarkMode());
  // Crisp K label
  drawHaloLabel(ctx, 'K', x + 22, midY, {
    size: 12,
    color: theme.ink,
    mono: true,
    align: 'left',
    halo: theme.halo,
  });

  if (showHint) {
    drawHaloLabel(ctx, 'Bấm đóng/mở', x + 16, midY - 42, {
      size: 10.5,
      color: theme.blue,
      align: 'left',
      halo: theme.halo,
    });
  }
  ctx.restore();
}

/**
 * Physical axial carbon-film ceramic protection resistor R0 = 2.0 Ohm with color bands.
 */
function drawAxialResistor(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  label: string,
  width = 58
): void {
  const h = 19;
  const x = cx - width * 0.5;
  const y = cy - h * 0.5;

  ctx.save();
  ctx.fillStyle = 'rgba(15, 25, 40, 0.14)';
  ctx.beginPath();
  ctx.roundRect(x + 2, y + 3, width, h, 5);
  ctx.fill();

  // Warm ceramic tan resistor cylinder gradient
  const grad = ctx.createLinearGradient(0, y, 0, y + h);
  grad.addColorStop(0, '#fef3c7');
  grad.addColorStop(0.32, '#e6c89c');
  grad.addColorStop(0.75, '#c49d68');
  grad.addColorStop(1, '#8c693a');
  ctx.fillStyle = grad;
  ctx.strokeStyle = '#5c4322';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(x, y, width, h, 5);
  ctx.fill();
  ctx.stroke();

  // Color-code precision bands (red, black, gold, gold)
  const bands: Array<[number, string]> = [
    [0.2, '#dc2626'],
    [0.37, '#1e293b'],
    [0.54, '#d97706'],
    [0.78, '#b45309'],
  ];
  for (const [frac, col] of bands) {
    ctx.fillStyle = col;
    ctx.fillRect(x + width * frac, y + 1, 4, h - 2);
  }

  // Upper specular highlight stripe
  ctx.fillStyle = 'rgba(255, 255, 255, 0.32)';
  ctx.fillRect(x + 4, y + 2.5, width - 8, 3);

  const theme = getCanvasTheme(isCanvasDarkMode());
  drawHaloLabel(ctx, label, cx, cy + 20, {
    size: 10.5,
    color: theme.inkSoft,
    mono: true,
    halo: theme.halo,
  });
  ctx.restore();
}

/**
 * Physical wire-wound sliding rheostat R: ceramic cylinder wrapped with metallic coil windings,
 * overhead guide rail, and directly draggable brass wiper slider.
 */
function drawWireWoundRheostat(
  ctx: CanvasRenderingContext2D,
  geom: BatteryLabGeometry,
  rheostatOhm: number,
  isHovered: boolean,
  isDragging: boolean,
  showHint: boolean
): void {
  const { xStart, xEnd, yCenter } = geom.rheostatTrack;
  const coilW = xEnd - xStart;
  const cylW = coilW + 16;
  const cylH = 24;
  const cylX = xStart - 8;
  const cylY = yCenter - cylH * 0.5;
  const railY = cylY - 14;

  ctx.save();
  // Soft contact shadow
  ctx.fillStyle = 'rgba(15, 25, 40, 0.16)';
  ctx.beginPath();
  ctx.roundRect(cylX + 2, cylY + 4, cylW, cylH, 4);
  ctx.fill();

  // Left and right dark-slate end support brackets
  ctx.fillStyle = '#334155';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 1.2;
  for (const bx of [cylX - 5, cylX + cylW - 3]) {
    ctx.beginPath();
    ctx.roundRect(bx, railY - 4, 8, cylH + 22, 2);
    ctx.fill();
    ctx.stroke();
  }

  // Ceramic core cylinder
  const cerGrad = ctx.createLinearGradient(0, cylY, 0, cylY + cylH);
  cerGrad.addColorStop(0, '#f8fafc');
  cerGrad.addColorStop(0.35, '#cbd5e1');
  cerGrad.addColorStop(0.78, '#94a3b8');
  cerGrad.addColorStop(1, '#475569');
  ctx.fillStyle = cerGrad;
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(cylX, cylY, cylW, cylH, 3);
  ctx.fill();
  ctx.stroke();

  // Metallic wire-wound coil turns along the ceramic core
  const turns = Math.max(20, Math.floor(coilW / 4.2));
  const rFrac = Math.max(0, Math.min(1, rheostatOhm / 100));
  const wiperX = xStart + rFrac * coilW;

  for (let i = 0; i <= turns; i++) {
    const wx = xStart + (i / turns) * coilW;
    const isActiveCoil = wx <= wiperX;
    // Active current-carrying windings subtly warm bronze/copper; unused windings cool silver
    ctx.strokeStyle = isActiveCoil ? '#92400e' : '#64748b';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(wx, cylY + 1.5);
    ctx.lineTo(wx, cylY + cylH - 1.5);
    ctx.stroke();

    ctx.strokeStyle = isActiveCoil
      ? 'rgba(253, 230, 138, 0.72)'
      : 'rgba(255, 255, 255, 0.55)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(wx - 0.5, cylY + 3);
    ctx.lineTo(wx - 0.5, cylY + 9);
    ctx.stroke();
  }

  // Overhead brushed-steel slider guide rail
  const railGrad = ctx.createLinearGradient(0, railY - 2, 0, railY + 2);
  railGrad.addColorStop(0, '#f1f5f9');
  railGrad.addColorStop(0.5, '#94a3b8');
  railGrad.addColorStop(1, '#475569');
  ctx.fillStyle = railGrad;
  ctx.fillRect(cylX - 3, railY - 2, cylW + 6, 4);

  // Brass contact wiper shoe touching coil windings
  ctx.fillStyle = '#b45309';
  ctx.beginPath();
  ctx.moveTo(wiperX, cylY + 2);
  ctx.lineTo(wiperX - 5, cylY - 6);
  ctx.lineTo(wiperX + 5, cylY - 6);
  ctx.closePath();
  ctx.fill();

  // Directly draggable knurled brass wiper knob riding on guide rail
  const knobW = 20;
  const knobH = 14;
  const kx = wiperX - knobW * 0.5;
  const ky = railY - knobH * 0.5 - 2;

  if (isHovered || isDragging || showHint) {
    drawGrabAffordance(ctx, wiperX, railY - 2, 12, isHovered || isDragging);
  }

  const brassGrad = ctx.createLinearGradient(kx, ky, kx, ky + knobH);
  brassGrad.addColorStop(0, '#fef3c7');
  brassGrad.addColorStop(0.35, '#f59e0b');
  brassGrad.addColorStop(0.8, '#b45309');
  brassGrad.addColorStop(1, '#78350f');
  ctx.fillStyle = brassGrad;
  ctx.strokeStyle = isDragging || isHovered ? PALETTE.blue : '#451a03';
  ctx.lineWidth = isDragging || isHovered ? 1.8 : 1.3;
  ctx.beginPath();
  ctx.roundRect(kx, ky, knobW, knobH, 3);
  ctx.fill();
  ctx.stroke();

  // Knurled grip ridges on brass wiper slider
  ctx.strokeStyle = 'rgba(69, 26, 3, 0.45)';
  ctx.lineWidth = 1;
  for (const dx of [-4, 0, 4]) {
    ctx.beginPath();
    ctx.moveTo(wiperX + dx, ky + 3);
    ctx.lineTo(wiperX + dx, ky + knobH - 3);
    ctx.stroke();
  }

  const theme = getCanvasTheme(isCanvasDarkMode());
  // Box-free halo labels
  drawHaloLabel(ctx, `R = ${rheostatOhm.toFixed(1)} Ω`, (xStart + xEnd) * 0.5, yCenter + 22, {
    size: 11,
    color: theme.ink,
    mono: true,
    halo: theme.halo,
  });

  if (showHint) {
    drawHaloLabel(ctx, 'Kéo con chạy', wiperX, railY - 24, {
      size: 10.5,
      color: theme.blue,
      halo: theme.halo,
    });
  }
  ctx.restore();
}

export function renderBatteryLabScene(
  ctx: CanvasRenderingContext2D,
  size: CanvasSize,
  state: BatteryRenderState
): void {
  const { width, height } = size;
  const isDark = state.isDark ?? isCanvasDarkMode();
  const theme = getCanvasTheme(isDark);
  drawCircuitsGrid(ctx, width, height, isDark);

  const circuit = evaluateBatteryCircuit(state.params);
  const stageTop = 64;
  const stageBottom = height - 74;

  // === LEFT HALF: REALISTIC BENCHTOP CIRCUIT ===
  const geom = getBatteryLabGeometry(size);
  const { loopLeft, loopRight, loopTop, loopBottom, midX, midY } = geom;

  const wireBody = circuit.isShortCircuit ? '#ef4444' : isDark ? '#94a3b8' : '#64748b';
  const wireCore = circuit.isShortCircuit ? '#7f1d1d' : isDark ? '#334155' : '#1e293b';
  const swTopY = midY - 23;
  const swBotY = midY + 23;

  // 1. Parallel Voltmeter probe leads above battery terminals (insulated red & blue leads)
  const vLeftX = midX - 88;
  const vRightX = midX + 88;
  const vTopY = loopTop - 68;

  strokeShadedTube(
    ctx,
    () => {
      ctx.moveTo(vLeftX, loopTop);
      ctx.lineTo(vLeftX, vTopY);
      ctx.lineTo(midX - 42, vTopY);
    },
    3.4,
    '#3b82f6',
    '#1e3a8a'
  );
  strokeShadedTube(
    ctx,
    () => {
      ctx.moveTo(vRightX, loopTop);
      ctx.lineTo(vRightX, vTopY);
      ctx.lineTo(midX + 42, vTopY);
    },
    3.4,
    '#ef4444',
    '#7f1d1d'
  );

  // 2. Main 3-layer shaded insulated copper circuit loop (gap on left branch for Switch K)
  strokeShadedTube(
    ctx,
    () => {
      ctx.moveTo(loopLeft, swTopY);
      ctx.lineTo(loopLeft, loopTop);
      ctx.lineTo(loopRight, loopTop);
      ctx.lineTo(loopRight, loopBottom);
      ctx.lineTo(loopLeft, loopBottom);
      ctx.lineTo(loopLeft, swBotY);
    },
    circuit.isShortCircuit ? 5.8 : 5.2,
    wireBody,
    wireCore
  );

  // Binding junction nodes for voltmeter leads
  for (const [jx, col] of [
    [vLeftX, PALETTE.blue],
    [vRightX, PALETTE.red],
  ] as const) {
    drawSphere(ctx, col, 4.4, jx, loopTop);
  }

  // 3. 3D blue drifting electron spheres (stop immediately when K is open)
  if (state.params.switchClosed && circuit.currentA > 1e-4) {
    const skipZones = [
      { x: midX - 68, y: loopTop - 26, w: 136, h: 52 }, // Cylindrical battery
      { x: loopRight - 46, y: midY - 25, w: 92, h: 50 }, // Ammeter
      { x: loopLeft - 18, y: swTopY - 8, w: 36, h: swBotY - swTopY + 16 }, // Knife switch
      {
        x: geom.rheostatTrack.xStart - 18,
        y: loopBottom - 18,
        w: geom.rheostatTrack.xEnd - geom.rheostatTrack.xStart + 36,
        h: 36,
      },
    ];
    if (state.params.hasProtectionR0) {
      const r0Cx = loopLeft + (loopRight - loopLeft) * 0.24;
      skipZones.push({ x: r0Cx - 34, y: loopBottom - 14, w: 68, h: 28 });
    }

    drawRectLoopElectrons(
      ctx,
      loopLeft,
      loopTop,
      loopRight,
      loopBottom,
      state.electronPhase,
      34,
      circuit.isShortCircuit ? PALETTE.red : PALETTE.blue,
      skipZones
    );
  }

  // 4. Recessed digital Voltmeter (V) & Ammeter (A)
  drawBenchMultimeter(
    ctx,
    midX,
    vTopY,
    'V',
    `${circuit.terminalVoltageV.toFixed(2)} V`,
    PALETTE.blue
  );

  drawBenchMultimeter(
    ctx,
    loopRight,
    midY,
    'A',
    `${circuit.currentA.toFixed(3)} A`,
    PALETTE.green,
    true
  );

  // 5. Physical Cylindrical Battery Cell (Pin mới / Pin cũ / Tự chỉnh)
  drawCylindricalBattery(
    ctx,
    midX,
    loopTop,
    state.batteryPreset,
    state.params.emfV,
    circuit.isShortCircuit
  );

  // 6. Interactive Mechanical Knife Switch K
  drawKnifeSwitch(
    ctx,
    loopLeft,
    midY,
    state.switchProgress,
    state.isHoveringSwitch,
    state.showSwitchHint
  );

  // 7. Protection Resistor R0 (when toggled on)
  if (state.params.hasProtectionR0) {
    const r0CenterX = loopLeft + (loopRight - loopLeft) * 0.24;
    drawAxialResistor(ctx, r0CenterX, loopBottom, `R₀ = ${PROTECTION_R0_OHM} Ω`, 56);
  }

  // 8. Wire-Wound Sliding Rheostat R with directly draggable brass wiper
  drawWireWoundRheostat(
    ctx,
    geom,
    state.params.rheostatOhm,
    state.isHoveringRheostat,
    state.isDraggingRheostat,
    state.showRheostatHint
  );

  // 9. Thin conventional-current arrows 'I' (+ -> -, clockwise) parallel outside wires when closed & I > 0.001 A
  if (state.params.switchClosed && circuit.currentA > 0.001) {
    // Upper-right vertical wire pointing DOWN (+ -> -)
    drawCurrentDirectionArrow(
      ctx,
      loopRight + 16,
      loopTop + 16,
      loopRight + 16,
      midY - 34,
      11,
      0,
      isDark
    );
    // Lower-left vertical wire pointing UP (+ -> -)
    drawCurrentDirectionArrow(
      ctx,
      loopLeft - 16,
      loopBottom - 14,
      loopLeft - 16,
      midY + 42,
      -11,
      0,
      isDark
    );
  }

  // Compact 1-line legend distinguishing electron drift (- -> +) vs conventional current I (+ -> -)
  drawCurrentConventionLegend(ctx, midX, loopBottom + 46, isDark);

  // === RIGHT HALF: LIVE U(I) SCATTER PLOT + OLS REGRESSION ===
  const plotLeft = Math.floor(width * 0.54) + 28;
  const plotRight = width - 26;
  const plotTop = stageTop + 26;
  const plotBottom = stageBottom - 36;
  const plotW = Math.max(200, plotRight - plotLeft);
  const plotH = Math.max(200, plotBottom - plotTop);

  const hasInsufficientSpread =
    state.recordedPoints.length >= 2 &&
    getCurrentSpreadA(state.recordedPoints) < MIN_OLS_CURRENT_SPREAD_A;
  const ols =
    state.showOlsFit && !hasInsufficientSpread
      ? computeBatteryOls(state.recordedPoints)
      : null;

  const maxRecordedI = state.recordedPoints.reduce((m, p) => Math.max(m, p.iA), 0);
  const rawMaxI = Math.max(
    0.5,
    circuit.isShortCircuit ? 1.5 : circuit.currentA * 1.25,
    maxRecordedI * 1.25,
    (state.params.emfV / Math.max(1.5, state.params.internalOhm + 2.0)) * 1.15
  );
  const iMax = Math.ceil(rawMaxI * 4) / 4;
  const uMax = Math.max(
    2.0,
    Math.ceil(Math.max(state.params.emfV, ols?.emfHatV ?? 0) * 1.18 * 2) / 2
  );

  const iToPx = (iVal: number) =>
    plotLeft + Math.min(1, Math.max(0, iVal / iMax)) * plotW;
  const uToPx = (uVal: number) =>
    plotBottom - Math.min(1, Math.max(0, uVal / uMax)) * plotH;

  ctx.save();
  // Crisp matte drafting plot frame
  ctx.fillStyle = theme.surface;
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.roundRect(plotLeft, plotTop, plotW, plotH, 6);
  ctx.fill();
  ctx.stroke();

  // Plot title & concise progress cue ("Đã ghi X/5 điểm")
  drawHaloLabel(ctx, 'Đồ thị U(I)', plotLeft, plotTop - 13, {
    size: 12.5,
    color: theme.ink,
    align: 'left',
    halo: theme.halo,
  });

  const recCount = state.recordedPoints.length;
  const progressText = `Đã ghi ${recCount}/${state.maxRecordedPoints} điểm`;
  drawHaloLabel(ctx, progressText, plotRight, plotTop - 13, {
    size: 11,
    color: recCount >= 2 ? theme.green : theme.muted,
    mono: true,
    align: 'right',
    halo: theme.halo,
  });

  // Inner grid lines & ticks (5x5)
  ctx.font = `400 10px ${FONT_MONO}`;
  for (let k = 0; k <= 4; k++) {
    const frac = k / 4;
    const gx = Math.round(plotLeft + frac * plotW) + 0.5;
    const gy = Math.round(plotBottom - frac * plotH) + 0.5;

    if (k > 0 && k < 4) {
      ctx.strokeStyle = theme.gridSubtle;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(gx, plotTop);
      ctx.lineTo(gx, plotBottom);
      ctx.moveTo(plotLeft, gy);
      ctx.lineTo(plotRight, gy);
      ctx.stroke();
    }

    ctx.fillStyle = theme.muted;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText((iMax * frac).toFixed(2), gx, plotBottom + 6);

    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText((uMax * frac).toFixed(1), plotLeft - 7, gy);
  }

  // Axis names
  ctx.fillStyle = theme.ink;
  ctx.font = `600 11px ${FONT_MONO}`;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  ctx.fillText('I (A)', plotRight, plotBottom + 20);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'bottom';
  ctx.fillText('U (V)', plotLeft + 8, plotTop + 17);

  // Live operating point crosshair & 3D amber marker
  if (!circuit.isShortCircuit && circuit.currentA <= iMax) {
    const cx = iToPx(circuit.currentA);
    const cy = uToPx(circuit.terminalVoltageV);
    ctx.strokeStyle = theme.axis;
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(cx, plotBottom);
    ctx.lineTo(cx, cy);
    ctx.lineTo(plotLeft, cy);
    ctx.stroke();
    ctx.setLineDash([]);

    drawSphere(ctx, theme.amber, 5, cx, cy);
  }

  // OLS best-fit regression line extending cleanly to U-axis intercept (I = 0)
  if (ols) {
    const uAt0 = ols.emfHatV;
    const iEnd =
      ols.slope < -1e-6
        ? Math.min(iMax, Math.max(0, -uAt0 / ols.slope))
        : iMax;
    const uAtEnd = uAt0 + ols.slope * iEnd;

    ctx.save();
    ctx.beginPath();
    ctx.rect(plotLeft + 1, plotTop + 1, plotW - 2, plotH - 2);
    ctx.clip();

    ctx.strokeStyle = theme.red;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(iToPx(0), uToPx(uAt0));
    ctx.lineTo(iToPx(iEnd), uToPx(uAtEnd));
    ctx.stroke();
    ctx.restore();

    // U-axis intercept marker for E đo
    if (uAt0 >= 0 && uAt0 <= uMax) {
      const ey = uToPx(uAt0);
      drawSphere(ctx, theme.red, 5, plotLeft, ey);
      drawHaloLabel(ctx, 'E đo', plotLeft + 10, ey - 12, {
        size: 11,
        color: theme.red,
        mono: true,
        align: 'left',
        halo: theme.surface,
      });
    }

    // Compact Grade 11 Lesson 26 readout card inside plot top-right (E đo & r đo)
    const boxW = 136;
    const boxH = 48;
    const bx = plotRight - boxW - 10;
    const by = plotTop + 10;
    ctx.fillStyle = isDark
      ? 'rgba(25, 30, 41, 0.96)'
      : 'rgba(252, 253, 254, 0.96)';
    ctx.strokeStyle = theme.red;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(bx, by, boxW, boxH, 4);
    ctx.fill();
    ctx.stroke();

    ctx.font = `600 11px ${FONT_MONO}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = theme.red;
    ctx.fillText(`E đo = ${ols.emfHatV.toFixed(3)} V`, bx + 10, by + 16);
    ctx.fillStyle = theme.ink;
    ctx.fillText(`r đo = ${Math.max(0, ols.rHatOhm).toFixed(2)} Ω`, bx + 10, by + 33);
  } else if (state.showOlsFit && hasInsufficientSpread) {
    // Clean centered prompt when current spread < 0.02 A (switch K open or R unchanged)
    const msgLine1 = 'Hãy đóng khóa K và thay đổi';
    const msgLine2 = 'biến trở R giữa các lần ghi';
    const msgW = Math.min(plotW - 24, 248);
    const msgH = 48;
    const mx = plotLeft + (plotW - msgW) * 0.5;
    const my = plotTop + (plotH - msgH) * 0.5;

    ctx.fillStyle = isDark
      ? 'rgba(25, 30, 41, 0.95)'
      : 'rgba(255, 251, 235, 0.96)';
    ctx.strokeStyle = theme.amber;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(mx, my, msgW, msgH, 6);
    ctx.fill();
    ctx.stroke();

    ctx.font = `600 11.5px ${FONT_UI}`;
    ctx.fillStyle = theme.amber;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(msgLine1, mx + msgW * 0.5, my + 16);
    ctx.fillText(msgLine2, mx + msgW * 0.5, my + 33);
  }

  // Recorded experimental Box-Muller scatter points (3D cobalt spheres)
  for (const pt of state.recordedPoints) {
    if (pt.iA > iMax || pt.uV > uMax) continue;
    const px = iToPx(pt.iA);
    const py = uToPx(pt.uV);
    drawSphere(ctx, theme.blue, 4.8, px, py);
  }

  ctx.restore();
}
