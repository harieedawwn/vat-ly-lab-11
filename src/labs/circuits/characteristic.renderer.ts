import type { CanvasSize } from '../../types/lab.types';
import {
  evaluateComponent,
  PTC_CURIE_TEMP_C,
  PTC_GRAIN_BOUNDARIES,
  type ComponentKind,
  type LatticeState,
  type PtcLatticeState,
  type SemiconductorLatticeState,
} from '../../physics/circuits.physics';
import {
  drawHaloLabel,
  drawMetalCasing,
  drawSphere,
  getCanvasTheme,
  isCanvasDarkMode,
  PALETTE,
  strokeShadedTube,
  type CanvasTheme,
} from '../../render/materials';
import {
  drawBenchMultimeter,
  drawCircuitsGrid,
  drawCurrentConventionLegend,
  drawCurrentDirectionArrow,
  drawRectLoopElectrons,
} from './batteryLab.renderer';

export interface CharacteristicRenderState {
  component: ComponentKind;
  voltageV: number;
  ntcTempC: number;
  electronPhase: number;
  showMicroscopic: boolean;
  lattice: LatticeState;
  semiconductorLattice: SemiconductorLatticeState;
  ptcLattice: PtcLatticeState;
  isDark?: boolean;
}

const FONT_UI = '"Be Vietnam Pro", system-ui, sans-serif';
const FONT_MONO = '"JetBrains Mono", ui-monospace, monospace';

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpRgb(
  c1: [number, number, number],
  c2: [number, number, number],
  t: number
): [number, number, number] {
  return [
    Math.round(lerp(c1[0], c2[0], t)),
    Math.round(lerp(c1[1], c2[1], t)),
    Math.round(lerp(c1[2], c2[2], t)),
  ];
}

/**
 * Physical tungsten blackbody filament color ramp:
 * dark graphite (0V) -> dull cherry red -> warm orange -> bright warm white-yellow (12V).
 */
function tungstenFilamentRgb(uNorm: number): [number, number, number] {
  const t = Math.max(0, Math.min(1, uNorm));
  const stops: Array<[number, [number, number, number]]> = [
    [0.0, [52, 62, 74]], // Dark graphite
    [0.2, [153, 27, 27]], // Dull cherry red
    [0.45, [234, 88, 12]], // Warm orange
    [0.75, [250, 204, 21]], // Hot golden yellow
    [1.0, [255, 251, 224]], // Bright warm white-yellow
  ];
  for (let i = 0; i < stops.length - 1; i++) {
    const [t0, c0] = stops[i];
    const [t1, c1] = stops[i + 1];
    if (t <= t1) {
      return lerpRgb(c0, c1, (t - t0) / Math.max(1e-6, t1 - t0));
    }
  }
  return stops[stops.length - 1][1];
}

/**
 * Realistic axial ceramic resistor (12 Ohm: brown-red-black-gold bands).
 */
function drawOhmicResistor(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number
): void {
  const w = 72;
  const h = 22;
  const x = cx - w * 0.5;
  const y = cy - h * 0.5;

  ctx.save();
  ctx.fillStyle = 'rgba(15, 25, 40, 0.14)';
  ctx.beginPath();
  ctx.roundRect(x + 2, y + 3.5, w, h, 6);
  ctx.fill();

  const grad = ctx.createLinearGradient(0, y, 0, y + h);
  grad.addColorStop(0, '#fef3c7');
  grad.addColorStop(0.32, '#e8cda5');
  grad.addColorStop(0.75, '#c69e6a');
  grad.addColorStop(1, '#8c693a');
  ctx.fillStyle = grad;
  ctx.strokeStyle = '#5c4322';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 6);
  ctx.fill();
  ctx.stroke();

  // Brown (1), Red (2), Black (x1), Gold (5%) -> 12 Ohm
  const bands: Array<[number, string]> = [
    [0.19, '#78350f'],
    [0.35, '#dc2626'],
    [0.51, '#1e293b'],
    [0.77, '#d97706'],
  ];
  for (const [frac, col] of bands) {
    ctx.fillStyle = col;
    ctx.fillRect(x + w * frac, y + 1, 4.5, h - 2);
  }

  ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
  ctx.fillRect(x + 5, y + 3, w - 10, 3.5);

  const theme = getCanvasTheme(isCanvasDarkMode());
  drawHaloLabel(ctx, 'R = 12 Ω', cx, cy + 23, {
    size: 11,
    color: theme.ink,
    mono: true,
    halo: theme.halo,
  });
  ctx.restore();
}

/**
 * Realistic glass incandescent bulb with pear-shaped glass envelope, specular highlight,
 * threaded brass Edison screw base, and coiled tungsten filament shifting through blackbody colors.
 */
function drawIncandescentBulb(
  ctx: CanvasRenderingContext2D,
  cx: number,
  wireY: number,
  voltageV: number,
  brightness: number
): void {
  const uNorm = Math.max(0, Math.min(1, voltageV / 12));
  const [fr, fg, fb] = tungstenFilamentRgb(uNorm);
  const bulbCy = wireY - 22;
  const globeR = 23;
  const baseTop = wireY - 2;
  const baseH = 17;

  ctx.save();
  // Crisp exterior radiation ticks when filament glows (technical non-neon emission indicator)
  if (uNorm > 0.18) {
    const rayCount = 9;
    const rayLen = 4.5 + brightness * 12;
    ctx.strokeStyle = `rgb(${fr}, ${Math.max(90, fg)}, ${Math.min(120, fb)})`;
    ctx.lineWidth = 1.3 + brightness * 0.9;
    ctx.lineCap = 'round';
    ctx.globalAlpha = 0.25 + brightness * 0.65;
    for (let i = 0; i < rayCount; i++) {
      // Fan rays around upper 250 degrees of the glass globe
      const ang = -Math.PI * 1.18 + (i / (rayCount - 1)) * Math.PI * 1.36;
      ctx.beginPath();
      ctx.moveTo(
        cx + Math.cos(ang) * (globeR + 5),
        bulbCy + Math.sin(ang) * (globeR + 5)
      );
      ctx.lineTo(
        cx + Math.cos(ang) * (globeR + 5 + rayLen),
        bulbCy + Math.sin(ang) * (globeR + 5 + rayLen)
      );
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  // Contact leads from circuit wire into bulb socket collar
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(cx - 28, wireY);
  ctx.lineTo(cx - 11, wireY + 5);
  ctx.moveTo(cx + 28, wireY);
  ctx.lineTo(cx + 11, wireY + 5);
  ctx.stroke();

  // Pear-shaped rounded glass envelope path
  const traceBulbGlobe = () => {
    ctx.beginPath();
    ctx.moveTo(cx - 10.5, baseTop);
    ctx.bezierCurveTo(
      cx - 12,
      bulbCy + 14,
      cx - globeR - 1,
      bulbCy + 10,
      cx - globeR,
      bulbCy - 1
    );
    ctx.bezierCurveTo(
      cx - globeR,
      bulbCy - globeR * 1.08,
      cx + globeR,
      bulbCy - globeR * 1.08,
      cx + globeR,
      bulbCy - 1
    );
    ctx.bezierCurveTo(
      cx + globeR + 1,
      bulbCy + 10,
      cx + 12,
      bulbCy + 14,
      cx + 10.5,
      baseTop
    );
    ctx.closePath();
  };

  // Translucent glass fill + warm interior incandescence gradient
  traceBulbGlobe();
  const glassGrad = ctx.createRadialGradient(
    cx,
    bulbCy - 2,
    2,
    cx,
    bulbCy,
    globeR + 4
  );
  const isDark = isCanvasDarkMode();
  if (uNorm > 0.08) {
    glassGrad.addColorStop(
      0,
      `rgba(${fr}, ${fg}, ${fb}, ${(0.22 + brightness * 0.72).toFixed(3)})`
    );
    glassGrad.addColorStop(
      0.55,
      `rgba(251, 191, 36, ${(0.08 + brightness * 0.34).toFixed(3)})`
    );
    glassGrad.addColorStop(1, isDark ? 'rgba(148, 163, 184, 0.22)' : 'rgba(226, 232, 240, 0.34)');
  } else if (isDark) {
    glassGrad.addColorStop(0, 'rgba(71, 85, 105, 0.42)');
    glassGrad.addColorStop(0.75, 'rgba(51, 65, 85, 0.34)');
    glassGrad.addColorStop(1, 'rgba(148, 163, 184, 0.25)');
  } else {
    glassGrad.addColorStop(0, 'rgba(255, 255, 255, 0.75)');
    glassGrad.addColorStop(0.75, 'rgba(226, 232, 240, 0.45)');
    glassGrad.addColorStop(1, 'rgba(148, 163, 184, 0.35)');
  }
  ctx.fillStyle = glassGrad;
  ctx.fill();

  // Internal glass stem & nickel support posts
  ctx.strokeStyle = 'rgba(100, 116, 139, 0.75)';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(cx - 5.5, baseTop);
  ctx.lineTo(cx - 7.5, bulbCy + 3);
  ctx.moveTo(cx + 5.5, baseTop);
  ctx.lineTo(cx + 7.5, bulbCy + 3);
  ctx.stroke();

  // Coiled tungsten filament (shifts smoothly graphite -> red -> orange -> white-yellow)
  if (uNorm > 0.25) {
    ctx.strokeStyle = `rgba(${fr}, ${fg}, ${fb}, ${(0.28 + brightness * 0.5).toFixed(2)})`;
    ctx.lineWidth = 4.6 + brightness * 2.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - 7.5, bulbCy + 3);
    ctx.lineTo(cx - 5.5, bulbCy - 6);
    ctx.lineTo(cx - 2.5, bulbCy + 2);
    ctx.lineTo(cx, bulbCy - 7);
    ctx.lineTo(cx + 2.5, bulbCy + 2);
    ctx.lineTo(cx + 5.5, bulbCy - 6);
    ctx.lineTo(cx + 7.5, bulbCy + 3);
    ctx.stroke();
  }

  ctx.strokeStyle = `rgb(${fr}, ${fg}, ${fb})`;
  ctx.lineWidth = 1.9 + brightness * 0.7;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - 7.5, bulbCy + 3);
  ctx.lineTo(cx - 5.5, bulbCy - 6);
  ctx.lineTo(cx - 2.5, bulbCy + 2);
  ctx.lineTo(cx, bulbCy - 7);
  ctx.lineTo(cx + 2.5, bulbCy + 2);
  ctx.lineTo(cx + 5.5, bulbCy - 6);
  ctx.lineTo(cx + 7.5, bulbCy + 3);
  ctx.stroke();

  // Crisp glass globe contour
  traceBulbGlobe();
  ctx.strokeStyle = isDark ? '#94a3b8' : '#475569';
  ctx.lineWidth = 1.35;
  ctx.stroke();

  // Curved upper-left specular glass reflection crescent
  ctx.strokeStyle = isDark ? 'rgba(255, 255, 255, 0.48)' : 'rgba(255, 255, 255, 0.88)';
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(cx, bulbCy - 1, globeR - 4.5, -Math.PI * 0.86, -Math.PI * 0.52);
  ctx.stroke();

  // Threaded brass Edison screw base
  const baseW = 21;
  const bx = cx - baseW * 0.5;
  const brassGrad = ctx.createLinearGradient(bx, 0, bx + baseW, 0);
  brassGrad.addColorStop(0, '#92400e');
  brassGrad.addColorStop(0.28, '#fef3c7');
  brassGrad.addColorStop(0.55, '#d97706');
  brassGrad.addColorStop(1, '#78350f');
  ctx.fillStyle = brassGrad;
  ctx.strokeStyle = '#451a03';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(bx, baseTop, baseW, baseH - 4, [1, 1, 3, 3]);
  ctx.fill();
  ctx.stroke();

  // Diagonal screw threads across brass collar
  ctx.strokeStyle = 'rgba(69, 26, 3, 0.5)';
  ctx.lineWidth = 1.1;
  for (let i = 0; i < 3; i++) {
    const ty = baseTop + 3.5 + i * 3.5;
    ctx.beginPath();
    ctx.moveTo(bx + 1, ty);
    ctx.lineTo(bx + baseW - 1, ty - 1.5);
    ctx.stroke();
  }

  // Dark glass foot insulator & solder contact tip
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.moveTo(cx - 7, baseTop + baseH - 4);
  ctx.lineTo(cx + 7, baseTop + baseH - 4);
  ctx.lineTo(cx + 3.5, baseTop + baseH + 1);
  ctx.lineTo(cx - 3.5, baseTop + baseH + 1);
  ctx.closePath();
  ctx.fill();

  const theme = getCanvasTheme(isDark);
  drawHaloLabel(ctx, 'Đèn sợi đốt', cx, baseTop + baseH + 14, {
    size: 10.5,
    color: theme.inkSoft,
    halo: theme.halo,
  });
  ctx.restore();
}

/**
 * Realistic ceramic disc NTC (glossy black) or PTC (blue-grey BaTiO3 ceramic) thermistor
 * immersed in a laboratory glass beaker of water with thermometer & rising steam.
 */
function drawThermistorBeaker(
  ctx: CanvasRenderingContext2D,
  cx: number,
  wireY: number,
  tempC: number,
  phase: number,
  variant: 'ntc' | 'ptc',
  theme: CanvasTheme
): void {
  const tNorm = Math.max(0, Math.min(1, (tempC - 5) / 75));
  const bkW = 78;
  const bkH = 56;
  const bx = cx - bkW * 0.5;
  const by = wireY - 22;
  const waterTop = by + 16;
  const waterH = bkH - 19;

  ctx.save();
  // Soft shadow beneath beaker base
  ctx.fillStyle = 'rgba(15, 25, 40, 0.14)';
  ctx.beginPath();
  ctx.ellipse(cx, by + bkH + 2, bkW * 0.48, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Rising warm steam wisps above beaker when water warms (> 40 C)
  if (tempC > 40) {
    const steamAlpha = Math.min(0.65, ((tempC - 40) / 40) * 0.65);
    ctx.strokeStyle = `rgba(217, 119, 6, ${steamAlpha.toFixed(2)})`;
    ctx.lineWidth = 1.4;
    ctx.lineCap = 'round';
    for (let i = -1; i <= 1; i++) {
      const sx = cx + i * 16;
      const drift = Math.sin(phase * 0.03 + i * 2.1) * 3.5;
      ctx.beginPath();
      ctx.moveTo(sx, by - 3);
      ctx.bezierCurveTo(
        sx - 4 + drift,
        by - 10,
        sx + 4 - drift,
        by - 16,
        sx + drift * 0.6,
        by - 23
      );
      ctx.stroke();
    }
  }

  // Water tint shifts cool icy blue (5 C) -> aqua (25 C) -> warm amber (80 C)
  const wCol =
    tNorm < 0.45
      ? lerpRgb([59, 130, 246], [56, 189, 248], tNorm / 0.45)
      : lerpRgb([56, 189, 248], [249, 115, 22], (tNorm - 0.45) / 0.55);

  const waterGrad = ctx.createLinearGradient(0, waterTop, 0, by + bkH);
  waterGrad.addColorStop(0, `rgba(${wCol[0]}, ${wCol[1]}, ${wCol[2]}, 0.30)`);
  waterGrad.addColorStop(1, `rgba(${wCol[0]}, ${wCol[1]}, ${wCol[2]}, 0.52)`);
  ctx.fillStyle = waterGrad;
  ctx.beginPath();
  ctx.roundRect(bx + 2, waterTop, bkW - 4, waterH, [0, 0, 5, 5]);
  ctx.fill();

  // Water meniscus surface oval
  ctx.fillStyle = `rgba(${wCol[0]}, ${wCol[1]}, ${wCol[2]}, 0.38)`;
  ctx.strokeStyle = `rgba(${wCol[0]}, ${wCol[1]}, ${wCol[2]}, 0.65)`;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.ellipse(cx, waterTop, bkW * 0.47, 3.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Miniature lab thermometer tucked inside right side of beaker
  const thX = bx + bkW - 13;
  const thTop = by - 8;
  const thBot = by + bkH - 10;
  ctx.strokeStyle = '#94a3b8';
  ctx.fillStyle = '#f8fafc';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.roundRect(thX - 2.5, thTop, 5, thBot - thTop, 2.5);
  ctx.fill();
  ctx.stroke();

  // Red thermometer column height scales with tempC
  const colTop = thBot - 6 - tNorm * (thBot - thTop - 12);
  ctx.fillStyle = PALETTE.red;
  ctx.fillRect(thX - 1.2, colTop, 2.4, thBot - colTop);
  ctx.beginPath();
  ctx.arc(thX, thBot, 3.6, 0, Math.PI * 2);
  ctx.fill();

  // Insulated wire leads dipping over beaker rim into dark ceramic NTC disc
  const discX = cx - 5;
  const discY = waterTop + waterH * 0.54;
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(bx - 16, wireY);
  ctx.lineTo(bx - 2, wireY);
  ctx.lineTo(bx + 5, by - 4);
  ctx.lineTo(discX - 5, by - 4);
  ctx.lineTo(discX - 4, discY - 6);
  ctx.moveTo(bx + bkW + 16, wireY);
  ctx.lineTo(bx + bkW + 2, wireY);
  ctx.lineTo(bx + bkW - 5, by - 4);
  ctx.lineTo(discX + 5, by - 4);
  ctx.lineTo(discX + 4, discY - 6);
  ctx.stroke();

  // Realistic ceramic disc thermistor submerged in water:
  // NTC = glossy dark charcoal disc; PTC = cool blue-grey BaTiO3 ceramic disc with crisp rim
  if (variant === 'ptc') {
    drawSphere(ctx, '#47697e', 11.2, discX, discY);
    ctx.strokeStyle = theme.isDark ? '#cbd5e1' : '#334155';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.arc(discX, discY, 11.2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#f8fafc';
    ctx.font = `700 7.5px ${FONT_MONO}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('PTC', discX, discY + 0.5);
  } else {
    drawSphere(ctx, '#1e293b', 10.5, discX, discY);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = `700 7.5px ${FONT_MONO}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('NTC', discX, discY + 0.5);
  }

  // Borosilicate glass beaker wall contour & flared pouring rim
  ctx.strokeStyle = theme.isDark ? '#94a3b8' : '#475569';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(bx - 3, by);
  ctx.lineTo(bx, by + 3);
  ctx.lineTo(bx, by + bkH - 5);
  ctx.quadraticCurveTo(bx, by + bkH, bx + 6, by + bkH);
  ctx.lineTo(bx + bkW - 6, by + bkH);
  ctx.quadraticCurveTo(bx + bkW, by + bkH, bx + bkW, by + bkH - 5);
  ctx.lineTo(bx + bkW, by + 3);
  ctx.lineTo(bx + bkW + 3, by);
  ctx.stroke();

  // Graduated beaker scale ticks + vertical specular highlight
  ctx.strokeStyle = theme.isDark
    ? 'rgba(148, 163, 184, 0.45)'
    : 'rgba(71, 85, 105, 0.5)';
  ctx.lineWidth = 1;
  for (let i = 1; i <= 3; i++) {
    const ty = by + bkH - i * 11;
    ctx.beginPath();
    ctx.moveTo(bx + 5, ty);
    ctx.lineTo(bx + (i === 2 ? 15 : 11), ty);
    ctx.stroke();
  }
  ctx.strokeStyle = theme.isDark
    ? 'rgba(255, 255, 255, 0.42)'
    : 'rgba(255, 255, 255, 0.72)';
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(bx + 5, by + 7);
  ctx.lineTo(bx + 5, by + bkH - 8);
  ctx.stroke();

  const tag = variant === 'ptc' ? 'PTC' : 'NTC';
  const warmLabelCol =
    variant === 'ptc' && tempC >= PTC_CURIE_TEMP_C
      ? theme.isDark
        ? '#e879f9'
        : '#a21caf'
      : tNorm > 0.6
        ? theme.amber
        : theme.inkSoft;
  drawHaloLabel(ctx, `${tag} · ${tempC.toFixed(0)} °C`, cx, by + bkH + 14, {
    size: 10.5,
    color: warmLabelCol,
    mono: true,
    halo: theme.halo,
  });
  ctx.restore();
}

/**
 * Brushed-metal variable DC lab power supply housing on bottom branch.
 */
function drawDcPowerSupply(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  voltageV: number
): void {
  const w = 112;
  const h = 38;
  const x = cx - w * 0.5;
  const y = cy - h * 0.5;

  drawMetalCasing(ctx, x, y, w, h, voltageV > 0.05);

  ctx.save();
  // Rotary voltage dial knob on left-center
  const kx = x + 28;
  const ky = cy;
  drawSphere(ctx, '#475569', 9.5, kx, ky);
  const knobAng = -Math.PI * 0.75 + (voltageV / 12) * Math.PI * 1.5;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(kx, ky);
  ctx.lineTo(kx + Math.cos(knobAng) * 6.5, ky + Math.sin(knobAng) * 6.5);
  ctx.stroke();

  // Crisp dark laser-etched voltage label on brushed aluminum faceplate
  ctx.fillStyle = '#0f172a';
  ctx.font = `700 10.5px ${FONT_MONO}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${voltageV.toFixed(1)} V`, x + 68, cy - 4);
  ctx.fillStyle = '#334155';
  ctx.font = `600 9px ${FONT_UI}`;
  ctx.fillText('Nguồn DC', x + 68, cy + 8);

  const theme = getCanvasTheme(isCanvasDarkMode());
  // Red (+) on left & Blue (-) on right so conventional current I flows clockwise (+ -> -)
  // and electrons e- drift counter-clockwise (- -> +), matching Đo Pin & microscopic lattice
  drawSphere(ctx, PALETTE.red, 4.4, x, cy);
  drawSphere(ctx, PALETTE.blue, 4.4, x + w, cy);
  drawHaloLabel(ctx, '+', x - 11, cy - 11, {
    size: 12,
    color: theme.red,
    mono: true,
    halo: theme.halo,
  });
  drawHaloLabel(ctx, '−', x + w + 11, cy - 11, {
    size: 12,
    color: theme.blue,
    mono: true,
    halo: theme.halo,
  });
  ctx.restore();
}

/**
 * Microscopic Metal Lattice Inset:
 * 3D shaded red positive ions vibrating with amplitude proportional to temperature,
 * while 3D shaded blue free electrons drift and scatter elastically past them.
 */
function drawMicroscopicLattice(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  lattice: LatticeState,
  agitation: number,
  theme: CanvasTheme
): void {
  ctx.save();
  // Brushed matte chamber frame
  ctx.fillStyle = theme.surface;
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 6);
  ctx.fill();
  ctx.stroke();

  // Header strip
  ctx.fillStyle = theme.surfaceMuted;
  ctx.beginPath();
  ctx.roundRect(x + 1, y + 1, w - 2, 26, [5, 5, 0, 0]);
  ctx.fill();

  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x, y + 27.5);
  ctx.lineTo(x + w, y + 27.5);
  ctx.stroke();

  ctx.fillStyle = theme.ink;
  ctx.font = `600 11px ${FONT_UI}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('Mạng tinh thể kim loại', x + 10, y + 14.5);

  ctx.fillStyle = theme.muted;
  ctx.font = `500 10px ${FONT_UI}`;
  ctx.textAlign = 'right';
  ctx.fillText('Ion dương (+)  ·  Electron tự do (e⁻)', x + w - 10, y + 14.5);

  const innerX = x + 14;
  const innerY = y + 34;
  const innerW = w - 28;
  const innerH = h - 42;

  ctx.beginPath();
  ctx.rect(innerX - 8, innerY - 4, innerW + 16, innerH + 8);
  ctx.clip();

  // Faint metallic crystal lattice equilibrium guide lines
  const cols = 5;
  const rows = 3;
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.24)';
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 3]);
  for (let r = 0; r < rows; r++) {
    const gy = innerY + ((r + 0.5) / rows) * innerH;
    ctx.beginPath();
    ctx.moveTo(innerX, gy);
    ctx.lineTo(innerX + innerW, gy);
    ctx.stroke();
  }
  for (let c = 0; c < cols; c++) {
    const gx = innerX + ((c + 0.5) / cols) * innerW;
    ctx.beginPath();
    ctx.moveTo(gx, innerY);
    ctx.lineTo(gx, innerY + innerH);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // 3D shaded red positive ions vibrating with amplitude proportional to temperature
  const vibAmp = 1.6 + agitation * 9.0;
  for (let r = 0; r < rows; r++) {
    const baseY = innerY + ((r + 0.5) / rows) * innerH;
    for (let c = 0; c < cols; c++) {
      const baseX = innerX + ((c + 0.5) / cols) * innerW;
      const seed = r * 7 + c * 3.1;
      const ox = Math.sin(lattice.phase + seed) * vibAmp;
      const oy = Math.cos(lattice.phase * 1.17 + seed * 1.4) * vibAmp;
      const ix = baseX + ox;
      const iy = baseY + oy;

      // Subtle thermal equilibrium ring showing vibration amplitude
      if (agitation > 0.22) {
        ctx.strokeStyle = 'rgba(217, 45, 32, 0.16)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(baseX, baseY, 9.5 + vibAmp * 0.65, 0, Math.PI * 2);
        ctx.stroke();
      }

      drawSphere(ctx, PALETTE.red, 9.8, ix, iy);

      // Crisp embossed white + glyph on each positive ion sphere
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.9;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ix - 3.6, iy);
      ctx.lineTo(ix + 3.6, iy);
      ctx.moveTo(ix, iy - 3.6);
      ctx.lineTo(ix, iy + 3.6);
      ctx.stroke();
    }
  }

  // 3D shaded blue free electrons drifting and scattering past the vibrating ions
  for (const e of lattice.electrons) {
    const ex = innerX + e.x * innerW;
    const ey = innerY + e.y * innerH;
    drawSphere(ctx, PALETTE.blue, 4.6, ex, ey);

    // Subtle crisp minus bar inside free electron sphere
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(ex - 2, ey);
    ctx.lineTo(ex + 2, ey);
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * Microscopic Semiconductor Lattice Inset for NTC Thermistor:
 * 5x3 neutral semiconductor atoms linked by covalent bonds, with thermally generated
 * free electron (e-) and hole (+) pairs increasing strongly with temperature and drifting
 * in opposite directions when voltage U > 0.
 */
function drawSemiconductorLattice(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  semi: SemiconductorLatticeState,
  ntcTempC: number,
  voltageV: number,
  theme: CanvasTheme
): void {
  const tNorm = Math.max(0, Math.min(1, (ntcTempC - 5) / 75));

  ctx.save();
  // Clean matte chamber frame
  ctx.fillStyle = theme.surface;
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 6);
  ctx.fill();
  ctx.stroke();

  // Header strip
  ctx.fillStyle = theme.surfaceMuted;
  ctx.beginPath();
  ctx.roundRect(x + 1, y + 1, w - 2, 26, [5, 5, 0, 0]);
  ctx.fill();

  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x, y + 27.5);
  ctx.lineTo(x + w, y + 27.5);
  ctx.stroke();

  ctx.fillStyle = theme.ink;
  ctx.font = `600 11px ${FONT_UI}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('Mạng tinh thể bán dẫn (NTC)', x + 10, y + 14.5);

  ctx.fillStyle = theme.muted;
  ctx.font = `500 10px ${FONT_UI}`;
  ctx.textAlign = 'right';
  ctx.fillText('Electron tự do (e⁻)  ·  Lỗ trống (+)', x + w - 10, y + 14.5);

  const innerX = x + 18;
  const innerY = y + 34;
  const innerW = w - 36;
  const innerH = h - 42;

  ctx.beginPath();
  ctx.rect(innerX - 10, innerY - 4, innerW + 20, innerH + 8);
  ctx.clip();

  // 5x3 neutral semiconductor atom positions with gentle thermal vibration
  const cols = 5;
  const rows = 3;
  const vibAmp = 0.8 + tNorm * 3.6;
  const atomPos: Array<Array<{ x: number; y: number }>> = [];

  for (let r = 0; r < rows; r++) {
    const rowPts: Array<{ x: number; y: number }> = [];
    const baseY = innerY + ((r + 0.5) / rows) * innerH;
    for (let c = 0; c < cols; c++) {
      const baseX = innerX + ((c + 0.5) / cols) * innerW;
      const seed = r * 7.3 + c * 3.7;
      rowPts.push({
        x: baseX + Math.sin(semi.phase + seed) * vibAmp,
        y: baseY + Math.cos(semi.phase * 1.13 + seed * 1.5) * vibAmp,
      });
    }
    atomPos.push(rowPts);
  }

  // Covalent bond double hairlines between adjacent semiconductor atoms
  ctx.strokeStyle = 'rgba(100, 116, 139, 0.34)';
  ctx.lineWidth = 1.05;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const p = atomPos[r][c];
      if (c + 1 < cols) {
        const right = atomPos[r][c + 1];
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - 2.2);
        ctx.lineTo(right.x, right.y - 2.2);
        ctx.moveTo(p.x, p.y + 2.2);
        ctx.lineTo(right.x, right.y + 2.2);
        ctx.stroke();
      }
      if (r + 1 < rows) {
        const down = atomPos[r + 1][c];
        ctx.beginPath();
        ctx.moveTo(p.x - 2.2, p.y);
        ctx.lineTo(down.x - 2.2, down.y);
        ctx.moveTo(p.x + 2.2, p.y);
        ctx.lineTo(down.x + 2.2, down.y);
        ctx.stroke();
      }
    }
  }

  // Neutral semiconductor atoms (3D shaded cool slate spheres)
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const p = atomPos[r][c];
      drawSphere(ctx, theme.isDark ? '#64748b' : '#94a3b8', 8.6, p.x, p.y);
    }
  }

  // Active holes (+) drifting RIGHTWARD (+ -> -) when U > 0
  for (let i = 0; i < semi.activePairs; i++) {
    const hCarrier = semi.holes[i];
    const hx = innerX + hCarrier.x * innerW;
    const hy = innerY + hCarrier.y * innerH;

    // Hollow translucent orange-red ring representing positive vacancy (hole)
    ctx.fillStyle = theme.isDark
      ? 'rgba(30, 41, 59, 0.92)'
      : 'rgba(255, 247, 237, 0.88)';
    ctx.strokeStyle = theme.isDark ? '#fb923c' : '#ea580c';
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.arc(hx, hy, 5.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Crisp orange-red + glyph inside hollow hole
    ctx.strokeStyle = theme.isDark ? '#fdba74' : '#c2410c';
    ctx.lineWidth = 1.45;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(hx - 2.4, hy);
    ctx.lineTo(hx + 2.4, hy);
    ctx.moveTo(hx, hy - 2.4);
    ctx.lineTo(hx, hy + 2.4);
    ctx.stroke();
  }

  // Active free electrons (e-) drifting LEFTWARD (- -> +) when U > 0
  for (let i = 0; i < semi.activePairs; i++) {
    const eCarrier = semi.electrons[i];
    const ex = innerX + eCarrier.x * innerW;
    const ey = innerY + eCarrier.y * innerH;

    drawSphere(ctx, PALETTE.blue, 4.7, ex, ey);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.25;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(ex - 2.1, ey);
    ctx.lineTo(ex + 2.1, ey);
    ctx.stroke();
  }

  // Subtle terminal polarity cues on left (+) and right (-) inner edges when U > 0
  if (voltageV > 0.1) {
    drawHaloLabel(ctx, '+', x + 9, innerY + innerH * 0.5, {
      size: 11,
      color: theme.red,
      mono: true,
      halo: theme.surface,
    });
    drawHaloLabel(ctx, '−', x + w - 9, innerY + innerH * 0.5, {
      size: 11,
      color: theme.blue,
      mono: true,
      halo: theme.surface,
    });
  }

  ctx.restore();
}

/**
 * Microscopic Polycrystalline Semiconductor Inset for PTC Thermistor:
 * Crystal grains separated by 3 vertical grain boundaries.
 * Below ~45 °C the boundaries are thin & transparent so free electrons flow freely;
 * above 45..80 °C orange-red potential barriers thicken sharply and reflect most electrons.
 */
function drawPtcLattice(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  ptc: PtcLatticeState,
  voltageV: number,
  theme: CanvasTheme
): void {
  const barrier = ptc.barrierStrength;

  ctx.save();
  // Clean matte chamber frame
  ctx.fillStyle = theme.surface;
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 6);
  ctx.fill();
  ctx.stroke();

  // Header strip
  ctx.fillStyle = theme.surfaceMuted;
  ctx.beginPath();
  ctx.roundRect(x + 1, y + 1, w - 2, 26, [5, 5, 0, 0]);
  ctx.fill();

  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x, y + 27.5);
  ctx.lineTo(x + w, y + 27.5);
  ctx.stroke();

  ctx.fillStyle = theme.ink;
  ctx.font = `600 11px ${FONT_UI}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('Mạng bán dẫn PTC', x + 10, y + 14.5);

  ctx.fillStyle = theme.muted;
  ctx.font = `500 10px ${FONT_UI}`;
  ctx.textAlign = 'right';
  ctx.fillText('Hạt tải tự do  ·  Hàng rào biên hạt', x + w - 10, y + 14.5);

  const innerX = x + 16;
  const innerY = y + 32;
  const innerW = w - 32;
  const innerH = h - 38;

  ctx.beginPath();
  ctx.rect(innerX - 8, innerY - 2, innerW + 16, innerH + 4);
  ctx.clip();

  // Alternating crystal grain domains + subtle crystalline lattice dots
  const edges = [0, ...PTC_GRAIN_BOUNDARIES, 1];
  for (let d = 0; d < edges.length - 1; d++) {
    const gx0 = innerX + edges[d] * innerW;
    const gw = (edges[d + 1] - edges[d]) * innerW;
    if (d % 2 === 1) {
      ctx.fillStyle = theme.isDark
        ? 'rgba(56, 189, 248, 0.045)'
        : 'rgba(14, 116, 144, 0.04)';
      ctx.fillRect(gx0, innerY, gw, innerH);
    }

    // Subtle grain lattice reference nodes
    ctx.fillStyle = theme.isDark
      ? 'rgba(148, 163, 184, 0.22)'
      : 'rgba(100, 116, 139, 0.22)';
    const cols = 2;
    const rows = 3;
    for (let r = 0; r < rows; r++) {
      const ny = innerY + ((r + 0.5) / rows) * innerH;
      for (let c = 0; c < cols; c++) {
        const nx = gx0 + ((c + 0.5) / cols) * gw;
        ctx.beginPath();
        ctx.arc(nx, ny, 2.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Vertical Grain Boundaries -> thicken into orange-red potential barriers above ~45 °C
  for (let b = 0; b < PTC_GRAIN_BOUNDARIES.length; b++) {
    const bx = innerX + PTC_GRAIN_BOUNDARIES[b] * innerW;

    if (barrier < 0.06) {
      // Cold state: thin, nearly transparent grain seam
      ctx.strokeStyle = theme.isDark
        ? 'rgba(148, 163, 184, 0.36)'
        : 'rgba(100, 116, 139, 0.38)';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(bx, innerY + 2);
      ctx.lineTo(bx, innerY + innerH - 2);
      ctx.stroke();
      ctx.setLineDash([]);
    } else {
      // Heated state: growing orange-red potential barrier wall blocking free electrons
      const barW = 3 + barrier * 13;
      const barGrad = ctx.createLinearGradient(bx - barW * 0.5, 0, bx + barW * 0.5, 0);
      const peakAlpha = (0.28 + barrier * 0.64).toFixed(3);
      const edgeAlpha = (0.08 + barrier * 0.24).toFixed(3);
      barGrad.addColorStop(0, `rgba(249, 115, 22, ${edgeAlpha})`);
      barGrad.addColorStop(0.5, `rgba(220, 38, 38, ${peakAlpha})`);
      barGrad.addColorStop(1, `rgba(249, 115, 22, ${edgeAlpha})`);
      ctx.fillStyle = barGrad;
      ctx.fillRect(bx - barW * 0.5, innerY + 2, barW, innerH - 4);

      // Crisp inner barrier ridge
      ctx.strokeStyle = theme.isDark
        ? `rgba(251, 146, 60, ${(0.45 + barrier * 0.5).toFixed(2)})`
        : `rgba(194, 65, 12, ${(0.45 + barrier * 0.5).toFixed(2)})`;
      ctx.lineWidth = 1.5 + barrier * 1.4;
      ctx.beginPath();
      ctx.moveTo(bx, innerY + 2);
      ctx.lineTo(bx, innerY + innerH - 2);
      ctx.stroke();
    }
  }

  // Free electrons drifting leftward (- -> +), flashing amber-red when reflected off heated barriers
  for (let i = 0; i < ptc.electrons.length; i++) {
    const e = ptc.electrons[i];
    const ex = innerX + e.x * innerW;
    const ey = innerY + e.y * innerH;

    if (e.bounceFlash > 0.06) {
      ctx.strokeStyle = `rgba(249, 115, 22, ${(e.bounceFlash * 0.85).toFixed(2)})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(ex, ey, 6.2 + (1 - e.bounceFlash) * 4.5, 0, Math.PI * 2);
      ctx.stroke();
    }

    drawSphere(ctx, PALETTE.blue, 4.7, ex, ey);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.25;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(ex - 2.1, ey);
    ctx.lineTo(ex + 2.1, ey);
    ctx.stroke();
  }

  // Subtle terminal polarity cues on left (+) and right (-) edges when U > 0
  if (voltageV > 0.1) {
    drawHaloLabel(ctx, '+', x + 9, innerY + innerH * 0.5, {
      size: 11,
      color: theme.red,
      mono: true,
      halo: theme.surface,
    });
    drawHaloLabel(ctx, '−', x + w - 9, innerY + innerH * 0.5, {
      size: 11,
      color: theme.blue,
      mono: true,
      halo: theme.surface,
    });
  }

  ctx.restore();
}

export function renderCharacteristicScene(
  ctx: CanvasRenderingContext2D,
  size: CanvasSize,
  state: CharacteristicRenderState
): void {
  const { width, height } = size;
  const isDark = state.isDark ?? isCanvasDarkMode();
  const theme = getCanvasTheme(isDark);
  drawCircuitsGrid(ctx, width, height, isDark);

  const evalRes = evaluateComponent(state.component, state.voltageV, state.ntcTempC);
  const stageTop = 64;
  const stageBottom = height - 74;
  const usableH = Math.max(260, stageBottom - stageTop);

  // === LEFT HALF: BENCHTOP COMPONENT CIRCUIT + OPTIONAL 3D METAL LATTICE ===
  const leftAreaW = Math.floor(width * 0.50);
  const leftMargin = 26;
  const leftBoxW = leftAreaW - leftMargin - 16;

  const circuitZoneH = state.showMicroscopic
    ? Math.floor(usableH * 0.62)
    : usableH;
  const loopW = Math.min(340, Math.max(220, leftBoxW - 96));
  const loopH = Math.min(
    186,
    Math.max(126, circuitZoneH - (state.showMicroscopic ? 168 : 196))
  );
  const loopLeft = Math.floor(leftMargin + (leftBoxW - loopW) * 0.5 - 12);
  const loopRight = loopLeft + loopW;
  const vY = Math.floor(
    stageTop + (state.showMicroscopic ? 22 : Math.max(32, (usableH - loopH) * 0.26))
  );
  const loopTop = vY + 92;
  const loopBottom = loopTop + loopH;
  const midX = loopLeft + loopW * 0.5;
  const midY = loopTop + loopH * 0.5;

  // 1. Parallel Voltmeter probe leads above component (+ red left, - blue right)
  const vX1 = midX - 74;
  const vX2 = midX + 74;
  strokeShadedTube(
    ctx,
    () => {
      ctx.moveTo(vX1, loopTop);
      ctx.lineTo(vX1, vY);
      ctx.lineTo(midX - 38, vY);
    },
    3.2,
    '#ef4444',
    '#7f1d1d'
  );
  strokeShadedTube(
    ctx,
    () => {
      ctx.moveTo(vX2, loopTop);
      ctx.lineTo(vX2, vY);
      ctx.lineTo(midX + 38, vY);
    },
    3.2,
    '#3b82f6',
    '#1e3a8a'
  );

  // 2. Main 3-layer shaded insulated copper loop (clean gap around active component)
  strokeShadedTube(
    ctx,
    () => {
      ctx.moveTo(midX - 42, loopTop);
      ctx.lineTo(loopLeft, loopTop);
      ctx.lineTo(loopLeft, loopBottom);
      ctx.lineTo(loopRight, loopBottom);
      ctx.lineTo(loopRight, loopTop);
      ctx.lineTo(midX + 42, loopTop);
    },
    5.0,
    isDark ? '#94a3b8' : '#64748b',
    isDark ? '#334155' : '#1e293b'
  );

  drawSphere(ctx, PALETTE.red, 4.0, vX1, loopTop);
  drawSphere(ctx, PALETTE.blue, 4.0, vX2, loopTop);

  // 3. 3D blue drifting electron spheres
  if (evalRes.currentA > 1e-4) {
    drawRectLoopElectrons(
      ctx,
      loopLeft,
      loopTop,
      loopRight,
      loopBottom,
      state.electronPhase,
      34,
      PALETTE.blue,
      [
        { x: midX - 50, y: loopTop - 48, w: 100, h: 96 }, // Component
        { x: midX - 60, y: loopBottom - 22, w: 120, h: 44 }, // DC Supply
        { x: loopRight - 46, y: midY - 24, w: 92, h: 48 }, // Ammeter
      ]
    );
  }

  // 4. Recessed Digital Voltmeter (V) & Ammeter (A)
  drawBenchMultimeter(
    ctx,
    midX,
    vY,
    'V',
    `${state.voltageV.toFixed(1)} V`,
    PALETTE.blue,
    true
  );

  drawBenchMultimeter(
    ctx,
    loopRight,
    midY,
    'A',
    `${evalRes.currentA.toFixed(2)} A`,
    PALETTE.green,
    true
  );

  // 5. Active Benchtop Component on top branch
  if (state.component === 'resistor') {
    drawOhmicResistor(ctx, midX, loopTop);
  } else if (state.component === 'bulb') {
    drawIncandescentBulb(ctx, midX, loopTop, state.voltageV, evalRes.brightness);
  } else if (state.component === 'ptc') {
    drawThermistorBeaker(ctx, midX, loopTop, state.ntcTempC, state.electronPhase, 'ptc', theme);
  } else {
    drawThermistorBeaker(ctx, midX, loopTop, state.ntcTempC, state.electronPhase, 'ntc', theme);
  }

  // 6. Brushed-Metal Variable DC Power Supply on bottom branch
  drawDcPowerSupply(ctx, midX, loopBottom, state.voltageV);

  // 6b. Thin conventional-current arrows 'I' (+ -> -, clockwise) when I > 0.001 A
  if (evalRes.currentA > 0.001) {
    // Left vertical wire pointing UP (+ -> -)
    drawCurrentDirectionArrow(
      ctx,
      loopLeft - 16,
      midY + 26,
      loopLeft - 16,
      midY - 26,
      -11,
      0,
      isDark
    );
    // Upper-right vertical wire pointing DOWN (+ -> -)
    drawCurrentDirectionArrow(
      ctx,
      loopRight + 16,
      loopTop + 14,
      loopRight + 16,
      midY - 32,
      11,
      0,
      isDark
    );
  }

  // Compact 1-line legend contrasting electron drift vs conventional current I
  drawCurrentConventionLegend(ctx, midX, loopBottom + 32, isDark);

  // 7. Optional 3D Microscopic Lattice Inset (Metal / NTC Semiconductor / PTC Grain Boundaries)
  if (state.showMicroscopic) {
    const latY = Math.max(loopBottom + 46, stageTop + circuitZoneH + 14);
    const latH = Math.max(134, stageBottom - latY);
    if (state.component === 'ntc') {
      drawSemiconductorLattice(
        ctx,
        leftMargin,
        latY,
        leftBoxW,
        latH,
        state.semiconductorLattice,
        state.ntcTempC,
        state.voltageV,
        theme
      );
    } else if (state.component === 'ptc') {
      drawPtcLattice(
        ctx,
        leftMargin,
        latY,
        leftBoxW,
        latH,
        state.ptcLattice,
        state.voltageV,
        theme
      );
    } else {
      drawMicroscopicLattice(
        ctx,
        leftMargin,
        latY,
        leftBoxW,
        latH,
        state.lattice,
        evalRes.latticeAgitation,
        theme
      );
    }
  }

  // === RIGHT HALF: LIVE I-U (or R-t° for NTC/PTC) CHARACTERISTIC GRAPH ===
  const plotLeft = Math.floor(width * 0.54) + 28;
  const plotRight = width - 26;
  const plotTop = stageTop + 26;
  const plotBottom = stageBottom - 36;
  const plotW = Math.max(200, plotRight - plotLeft);
  const plotH = Math.max(200, plotBottom - plotTop);

  ctx.save();
  ctx.fillStyle = theme.surface;
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.roundRect(plotLeft, plotTop, plotW, plotH, 6);
  ctx.fill();
  ctx.stroke();

  const isNtc = state.component === 'ntc';
  const isPtc = state.component === 'ptc';
  const isThermistor = isNtc || isPtc;
  const title = isPtc
    ? 'Đường đặc trưng R(t°) — PTC'
    : isNtc
      ? 'Đường đặc trưng R(t°) — NTC'
      : state.component === 'bulb'
        ? 'Đường đặc tuyến I–U (Đèn sợi đốt)'
        : 'Đường đặc tuyến I–U (Điện trở thuần)';

  drawHaloLabel(ctx, title, plotLeft, plotTop - 13, {
    size: 12.5,
    color: theme.ink,
    align: 'left',
    halo: theme.halo,
  });

  const xMin = isThermistor ? 5 : 0;
  const xMax = isThermistor ? 80 : 12;
  const yMax = isPtc
    ? 160
    : isNtc
      ? 100
      : state.component === 'bulb'
        ? 0.45
        : 1.1;

  const xToPx = (xv: number) => plotLeft + ((xv - xMin) / (xMax - xMin)) * plotW;
  const yToPx = (yv: number) =>
    plotBottom - Math.min(1, Math.max(0, yv / yMax)) * plotH;

  // Grid & ticks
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

    const xTickVal = xMin + (xMax - xMin) * frac;
    const yTickVal = yMax * frac;
    ctx.fillStyle = theme.muted;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(xTickVal.toFixed(0), gx, plotBottom + 6);
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(isThermistor ? yTickVal.toFixed(0) : yTickVal.toFixed(2), plotLeft - 7, gy);
  }

  // Subtle vertical phase-transition threshold line at 45 °C for PTC
  if (isPtc) {
    const tcX = xToPx(PTC_CURIE_TEMP_C);
    ctx.strokeStyle = isDark
      ? 'rgba(232, 121, 249, 0.35)'
      : 'rgba(162, 28, 175, 0.28)';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(tcX, plotTop);
    ctx.lineTo(tcX, plotBottom);
    ctx.stroke();
    ctx.setLineDash([]);
    drawHaloLabel(ctx, '45 °C', tcX - 8, plotBottom - plotH * 0.42, {
      size: 10,
      color: isDark ? '#e879f9' : '#a21caf',
      mono: true,
      align: 'right',
      halo: theme.surface,
    });
  }

  // Axis labels
  ctx.fillStyle = theme.ink;
  ctx.font = `600 11px ${FONT_MONO}`;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  ctx.fillText(isThermistor ? 't (°C)' : 'U (V)', plotRight, plotBottom + 20);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'bottom';
  ctx.fillText(isThermistor ? 'R (Ω)' : 'I (A)', plotLeft + 8, plotTop + 17);

  const curveColor = isPtc
    ? isDark
      ? '#e879f9'
      : '#a21caf'
    : isNtc
      ? theme.red
      : state.component === 'bulb'
        ? theme.amber
        : theme.blue;

  // Faint full characteristic guide curve
  ctx.strokeStyle = curveColor;
  ctx.globalAlpha = 0.28;
  ctx.lineWidth = 1.6;
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  const steps = 120;
  for (let s = 0; s <= steps; s++) {
    const xv = xMin + (s / steps) * (xMax - xMin);
    const ev = isThermistor
      ? evaluateComponent(state.component, state.voltageV, xv)
      : evaluateComponent(state.component, xv, state.ntcTempC);
    const px = xToPx(xv);
    const py = yToPx(isThermistor ? ev.resistanceOhm : ev.currentA);
    if (s === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;

  // Solid traced segment up to current U (or current t for NTC/PTC)
  const curXVal = isThermistor ? state.ntcTempC : state.voltageV;
  const curYVal = isThermistor ? evalRes.resistanceOhm : evalRes.currentA;

  ctx.strokeStyle = curveColor;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  const activeSteps = 90;
  for (let s = 0; s <= activeSteps; s++) {
    const xv = xMin + (s / activeSteps) * (curXVal - xMin);
    const ev = isThermistor
      ? evaluateComponent(state.component, state.voltageV, xv)
      : evaluateComponent(state.component, xv, state.ntcTempC);
    const px = xToPx(xv);
    const py = yToPx(isThermistor ? ev.resistanceOhm : ev.currentA);
    if (s === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();

  // Dashed projection lines + 3D operating point sphere
  const dotX = xToPx(curXVal);
  const dotY = yToPx(curYVal);
  ctx.strokeStyle = theme.axis;
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(dotX, plotBottom);
  ctx.lineTo(dotX, dotY);
  ctx.lineTo(plotLeft, dotY);
  ctx.stroke();
  ctx.setLineDash([]);

  drawSphere(ctx, curveColor, 6, dotX, dotY);

  // Live point coordinate badge in plot corner
  const badgeText = isThermistor
    ? `t = ${state.ntcTempC.toFixed(0)} °C  ·  R = ${evalRes.resistanceOhm.toFixed(1)} Ω`
    : `U = ${state.voltageV.toFixed(1)} V  ·  I = ${evalRes.currentA.toFixed(2)} A`;
  ctx.font = `600 11px ${FONT_MONO}`;
  const btw = ctx.measureText(badgeText).width;
  const bW = btw + 18;
  const bX = plotRight - bW - 10;
  const bY = plotTop + 10;
  ctx.fillStyle = isDark
    ? 'rgba(25, 30, 41, 0.96)'
    : 'rgba(252, 253, 254, 0.96)';
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.roundRect(bX, bY, bW, 24, 4);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = theme.ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(badgeText, bX + bW * 0.5, bY + 12.5);

  ctx.restore();
}
