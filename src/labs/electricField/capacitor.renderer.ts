import type { CanvasSize } from '../../types/lab.types';
import {
  formatChargeNanoC,
  getDielectricMaterial,
  type CapacitorParams,
  type CapacitorSample,
  type CapacitorState,
  type CapacitorSwitchMode,
  type DielectricMaterialId,
} from '../../physics/electricField.physics';
import {
  drawGrabAffordance,
  drawHaloLabel,
  drawMetalCasing,
  drawSphere,
  PALETTE,
  strokeShadedTube,
} from '../../render/materials';
import { drawArrow, drawElectricGrid } from './charges.renderer';

export interface CapacitorHistoryPoint {
  t: number;
  voltageV: number;
  chargeNanoC: number;
}

export interface CapacitorRenderOptions {
  showFieldLines: boolean;
  showGraph: boolean;
}

export interface CapacitorInteractionState {
  /** Which dielectric material is painted on the physical slab even when parked outside */
  slabMaterialId: Exclude<DielectricMaterialId, 'air'>;
  isHoveringSlab: boolean;
  isDraggingSlab: boolean;
  showSlabHint: boolean;
  hoveredSwitchZone: CapacitorSwitchMode | null;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface CapacitorGeometry {
  topRailY: number;
  botRailY: number;
  sourceX: number;
  sourceBox: Rect;
  vmCx: number;
  vmBox: Rect;
  capCx: number;
  capMidY: number;
  plateW: number;
  plateThick: number;
  gapH: number;
  plateLeft: number;
  plateRight: number;
  topPlateY: number;
  botPlateY: number;
  switchPivot: { x: number; y: number };
  switchContacts: Record<CapacitorSwitchMode, { x: number; y: number }>;
  switchHitZones: Record<CapacitorSwitchMode, Rect>;
  slabRect: Rect;
  slabHandleRect: Rect;
  slabMinX: number;
  slabMaxX: number;
  bulbX: number;
  bulbCy: number;
  chartRect: Rect;
}

const FONT_MONO = '"JetBrains Mono", ui-monospace, monospace';
const FONT_UI = '"Be Vietnam Pro", system-ui, sans-serif';

export function getCapacitorGeometry(
  size: CanvasSize,
  params: CapacitorParams
): CapacitorGeometry {
  const { width: w, height: h } = size;

  const topRailY = Math.round(Math.max(106, Math.min(126, h * 0.175)));
  const botRailY = Math.round(Math.min(h - 208, Math.max(topRailY + 250, h * 0.675)));
  const capMidY = Math.round((topRailY + botRailY) * 0.5);

  const sourceX = Math.round(Math.max(66, w * 0.082));
  const sourceW = 76;
  const sourceH = 104;
  const sourceBox: Rect = {
    x: sourceX - sourceW * 0.5,
    y: capMidY - sourceH * 0.5,
    w: sourceW,
    h: sourceH,
  };

  const vmCx = Math.round(Math.max(sourceX + 104, w * 0.198));
  const vmW = 82;
  const vmH = 66;
  const vmBox: Rect = {
    x: vmCx - vmW * 0.5,
    y: capMidY - vmH * 0.5,
    w: vmW,
    h: vmH,
  };

  const capCx = Math.round(Math.max(vmCx + 195, w * 0.435));
  const bulbX = Math.round(Math.min(w - 72, Math.max(capCx + 340, w * 0.868)));

  // Scale physical plate width with area S (100..400 cm^2) and gap with d (2..10 mm)
  const areaNorm = Math.max(0, Math.min(1, (params.areaCm2 - 100) / 300));
  const plateW = Math.round(126 + areaNorm * 70);
  const spacingNorm = Math.max(0, Math.min(1, (params.spacingMm - 2) / 8));
  const gapH = Math.round(46 + spacingNorm * 74);
  const plateThick = 14;

  const plateLeft = Math.round(capCx - plateW * 0.5);
  const plateRight = plateLeft + plateW;
  const topPlateY = Math.round(capMidY - gapH * 0.5 - plateThick);
  const botPlateY = Math.round(capMidY + gapH * 0.5);

  // 3-throw knife switch K centered directly above the capacitor
  const switchPivot = { x: capCx, y: topRailY };
  const switchSpread = 56;
  const switchContacts: Record<CapacitorSwitchMode, { x: number; y: number }> = {
    charge: { x: capCx - switchSpread, y: topRailY },
    isolated: { x: capCx, y: topRailY - 34 },
    discharge: { x: capCx + switchSpread, y: topRailY },
  };
  const switchHitZones: Record<CapacitorSwitchMode, Rect> = {
    charge: { x: capCx - switchSpread - 28, y: topRailY - 30, w: 56, h: 52 },
    isolated: { x: capCx - 28, y: topRailY - 54, w: 56, h: 48 },
    discharge: { x: capCx + switchSpread - 28, y: topRailY - 30, w: 56, h: 52 },
  };

  // Draggable dielectric slab slides horizontally from right bay into gap
  const slabW = plateW - 6;
  const slabH = Math.max(28, gapH - 10);
  const slabMinX = plateLeft + 3;
  const maxRightAllowance = Math.max(slabMinX + 40, bulbX - 64 - slabW - 20);
  const slabMaxX = Math.min(plateRight + 16, maxRightAllowance);
  const fInsert = Math.max(0, Math.min(1, params.insertionFrac));
  const slabX = slabMaxX - fInsert * (slabMaxX - slabMinX);
  const slabY = capMidY - slabH * 0.5;
  const slabRect: Rect = { x: slabX, y: slabY, w: slabW, h: slabH };
  const slabHandleRect: Rect = {
    x: slabX + slabW,
    y: capMidY - Math.min(20, slabH * 0.42),
    w: 18,
    h: Math.min(40, slabH * 0.84),
  };

  // Bottom-right compact chart bay (clear of PlaybackBar & bottom rail)
  const chartW = Math.round(Math.min(312, Math.max(228, w * 0.295)));
  const chartH = Math.round(Math.min(176, Math.max(134, h - botRailY - 40)));
  const chartRect: Rect = {
    x: w - 20 - chartW,
    y: h - 18 - chartH,
    w: chartW,
    h: chartH,
  };

  return {
    topRailY,
    botRailY,
    sourceX,
    sourceBox,
    vmCx,
    vmBox,
    capCx,
    capMidY,
    plateW,
    plateThick,
    gapH,
    plateLeft,
    plateRight,
    topPlateY,
    botPlateY,
    switchPivot,
    switchContacts,
    switchHitZones,
    slabRect,
    slabHandleRect,
    slabMinX,
    slabMaxX,
    bulbX,
    bulbCy: capMidY,
    chartRect,
  };
}

/** Sample a polyline path at normalized fraction s in [0, 1]. */
function samplePolyline(
  pts: ReadonlyArray<{ x: number; y: number }>,
  s: number
): { x: number; y: number } {
  const segLens: number[] = [];
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    const l = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    segLens.push(l);
    total += l;
  }
  if (total <= 1e-6) return pts[0];
  let dist = (((s % 1) + 1) % 1) * total;
  for (let i = 0; i < segLens.length; i++) {
    if (dist <= segLens[i] || i === segLens.length - 1) {
      const frac = segLens[i] > 1e-6 ? dist / segLens[i] : 0;
      return {
        x: pts[i].x + (pts[i + 1].x - pts[i].x) * frac,
        y: pts[i].y + (pts[i + 1].y - pts[i].y) * frac,
      };
    }
    dist -= segLens[i];
  }
  return pts[pts.length - 1];
}

function drawWireElectrons(
  ctx: CanvasRenderingContext2D,
  pts: ReadonlyArray<{ x: number; y: number }>,
  phase: number,
  count: number,
  alpha: number
): void {
  if (alpha <= 0.04) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1, alpha);
  for (let i = 0; i < count; i++) {
    const s = (i / count + phase) % 1;
    const p = samplePolyline(pts, s);
    drawSphere(ctx, PALETTE.blue, 4.1, p.x, p.y);
  }
  ctx.restore();
}

function drawDcSource(
  ctx: CanvasRenderingContext2D,
  geom: CapacitorGeometry,
  sourceVoltageV: number,
  isCharging: boolean
): void {
  const { sourceBox, sourceX } = geom;
  drawMetalCasing(ctx, sourceBox.x, sourceBox.y, sourceBox.w, sourceBox.h, isCharging);

  ctx.save();
  drawHaloLabel(ctx, 'Nguồn DC', sourceX, sourceBox.y + 20, {
    size: 10.5,
    color: PALETTE.inkSoft,
    halo: 'rgba(226, 232, 240, 0.9)',
  });

  // Recessed dark numeric readout
  const lcdX = sourceBox.x + 8;
  const lcdY = sourceBox.y + 34;
  const lcdW = sourceBox.w - 16;
  const lcdH = 30;
  ctx.fillStyle = '#182433';
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(lcdX, lcdY, lcdW, lcdH, 3);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#34d399';
  ctx.font = `600 12px ${FONT_MONO}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${sourceVoltageV.toFixed(1)} V`, sourceX, lcdY + lcdH * 0.5 + 0.5);

  drawHaloLabel(ctx, 'U₀', sourceX, sourceBox.y + sourceBox.h - 18, {
    size: 11,
    color: PALETTE.inkSoft,
    mono: true,
    halo: 'rgba(203, 213, 225, 0.85)',
  });

  // Positive (top) & Negative (bottom) binding posts
  drawSphere(ctx, PALETTE.red, 5.2, sourceX, sourceBox.y);
  drawSphere(ctx, PALETTE.blue, 5.2, sourceX, sourceBox.y + sourceBox.h);
  drawHaloLabel(ctx, '+', sourceX - 14, sourceBox.y - 4, {
    size: 12,
    color: PALETTE.red,
    mono: true,
  });
  drawHaloLabel(ctx, '−', sourceX - 14, sourceBox.y + sourceBox.h + 5, {
    size: 12,
    color: PALETTE.blue,
    mono: true,
  });
  ctx.restore();
}

function drawDigitalVoltmeter(
  ctx: CanvasRenderingContext2D,
  geom: CapacitorGeometry,
  voltageV: number,
  sourceVoltageV: number,
  isIsolated: boolean
): void {
  const { vmBox, vmCx } = geom;
  const isSurging = isIsolated && voltageV > sourceVoltageV + 0.45;
  drawMetalCasing(ctx, vmBox.x, vmBox.y, vmBox.w, vmBox.h, voltageV > 0.05);

  ctx.save();
  drawHaloLabel(ctx, 'Vôn kế V', vmCx, vmBox.y + 15, {
    size: 9.8,
    color: PALETTE.inkSoft,
    halo: 'rgba(226, 232, 240, 0.9)',
  });

  // Recessed LCD display
  const lcdX = vmBox.x + 7;
  const lcdY = vmBox.y + 26;
  const lcdW = vmBox.w - 14;
  const lcdH = 30;
  ctx.fillStyle = '#182433';
  ctx.strokeStyle = isSurging ? '#d97706' : '#475569';
  ctx.lineWidth = isSurging ? 1.4 : 1;
  ctx.beginPath();
  ctx.roundRect(lcdX, lcdY, lcdW, lcdH, 3);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = isSurging ? '#fbbf24' : '#38bdf8';
  ctx.font = `600 12px ${FONT_MONO}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const vStr = voltageV >= 100 ? `${voltageV.toFixed(0)} V` : `${voltageV.toFixed(2)} V`;
  ctx.fillText(vStr, vmCx, lcdY + lcdH * 0.5 + 0.5);

  // Binding posts
  drawSphere(ctx, PALETTE.red, 4.4, vmCx, vmBox.y);
  drawSphere(ctx, PALETTE.blue, 4.4, vmCx, vmBox.y + vmBox.h);
  ctx.restore();
}

function drawThreeWaySwitch(
  ctx: CanvasRenderingContext2D,
  geom: CapacitorGeometry,
  activeMode: CapacitorSwitchMode,
  hoveredZone: CapacitorSwitchMode | null
): void {
  const { switchPivot, switchContacts } = geom;

  ctx.save();
  // Subtle insulated ceramic switch baseplate beneath contacts
  ctx.fillStyle = 'rgba(226, 232, 240, 0.85)';
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.roundRect(switchContacts.charge.x - 14, switchPivot.y - 12, 140, 24, 5);
  ctx.fill();
  ctx.stroke();

  // Contact posts (Nạp / Ngắt / Phóng)
  const modes: Array<{ id: CapacitorSwitchMode; label: string; color: string }> = [
    { id: 'charge', label: 'Nạp', color: PALETTE.blue },
    { id: 'isolated', label: 'Ngắt', color: PALETTE.amber },
    { id: 'discharge', label: 'Phóng', color: PALETTE.red },
  ];

  for (const m of modes) {
    const pt = switchContacts[m.id];
    const isActive = activeMode === m.id;
    const isHov = hoveredZone === m.id;

    if (isHov || isActive) {
      ctx.strokeStyle = isActive ? m.color : 'rgba(28, 126, 214, 0.5)';
      ctx.lineWidth = isActive ? 1.8 : 1.2;
      ctx.setLineDash(isActive ? [] : [3, 2]);
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 11, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    drawSphere(ctx, isActive ? m.color : '#94a3b8', 5.2, pt.x, pt.y);

    const ly = m.id === 'isolated' ? pt.y - 17 : pt.y - 19;
    drawHaloLabel(ctx, m.label, pt.x, ly, {
      size: 11,
      color: isActive ? m.color : PALETTE.muted,
    });
  }

  // Copper knife-switch blade from pivot -> active contact
  const target = switchContacts[activeMode];
  strokeShadedTube(
    ctx,
    () => {
      ctx.moveTo(switchPivot.x, switchPivot.y);
      ctx.lineTo(target.x, target.y);
    },
    5.4,
    '#d97706',
    '#78350f'
  );

  // Insulated grip knob near tip of blade
  const kx = switchPivot.x + (target.x - switchPivot.x) * 0.72;
  const ky = switchPivot.y + (target.y - switchPivot.y) * 0.72;
  drawSphere(ctx, '#1e293b', 4.6, kx, ky);

  // Central pivot terminal post
  drawSphere(ctx, '#b45309', 6.2, switchPivot.x, switchPivot.y);

  drawHaloLabel(ctx, 'K', switchPivot.x, switchPivot.y + 19, {
    size: 11.5,
    color: PALETTE.inkSoft,
    mono: true,
  });
  ctx.restore();
}

function drawParallelPlateCapacitor(
  ctx: CanvasRenderingContext2D,
  geom: CapacitorGeometry,
  params: CapacitorParams,
  sample: CapacitorSample,
  showFieldLines: boolean
): void {
  const {
    plateLeft,
    plateRight,
    plateW,
    plateThick,
    topPlateY,
    botPlateY,
    gapH,
    capCx,
    capMidY,
  } = geom;
  const gapTop = topPlateY + plateThick;
  const gapBot = botPlateY;

  ctx.save();
  // Subtle guide backdrop inside capacitor gap
  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.fillRect(plateLeft, gapTop, plateW, gapH);
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 3]);
  ctx.strokeRect(plateLeft + 0.5, gapTop + 0.5, plateW - 1, gapH - 1);
  ctx.setLineDash([]);

  // Uniform Electric Field arrows E inside gap (opacity scales with E = U_C / d)
  if (showFieldLines && sample.fieldVm > 40) {
    const fieldNorm = Math.min(1, sample.fieldVm / 3500);
    const arrowCount = Math.max(5, Math.min(9, Math.round(plateW / 24)));
    ctx.globalAlpha = 0.16 + fieldNorm * 0.72;
    for (let i = 0; i < arrowCount; i++) {
      const fx = plateLeft + ((i + 0.5) / arrowCount) * plateW;
      drawArrow(ctx, fx, gapTop + 6, fx, gapBot - 6, PALETTE.blue, 1.5, 6.5);
    }
    ctx.globalAlpha = 1;
    drawHaloLabel(ctx, 'E', plateLeft - 11, capMidY, {
      size: 11.5,
      color: PALETTE.blue,
      mono: true,
    });
  }

  // Brushed aluminum metal slabs (top = +Q, bottom = -Q)
  const drawPlate = (yTop: number, isTop: boolean) => {
    ctx.fillStyle = 'rgba(15, 25, 40, 0.14)';
    ctx.beginPath();
    ctx.roundRect(plateLeft + 2, yTop + 3, plateW, plateThick, 2.5);
    ctx.fill();

    const grad = ctx.createLinearGradient(0, yTop, 0, yTop + plateThick);
    grad.addColorStop(0, '#f1f5f9');
    grad.addColorStop(0.35, '#cbd5e1');
    grad.addColorStop(0.75, '#94a3b8');
    grad.addColorStop(1, '#64748b');
    ctx.fillStyle = grad;
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.roundRect(plateLeft, yTop, plateW, plateThick, 2.5);
    ctx.fill();
    ctx.stroke();

    // Inner polarity strip proportional to voltage visibility
    const chargeAlpha = Math.min(1, sample.voltageV / 2.5);
    if (chargeAlpha > 0.04) {
      ctx.fillStyle = isTop
        ? `rgba(217, 45, 32, ${(0.25 + 0.75 * chargeAlpha).toFixed(2)})`
        : `rgba(28, 126, 214, ${(0.25 + 0.75 * chargeAlpha).toFixed(2)})`;
      ctx.fillRect(
        plateLeft + 2,
        isTop ? yTop + plateThick - 3.5 : yTop + 0.5,
        plateW - 4,
        3
      );
    }

    // Specular upper bevel
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(plateLeft + 4, yTop + 1.5);
    ctx.lineTo(plateRight - 4, yTop + 1.5);
    ctx.stroke();

    // Center brass terminal stud
    const studY = isTop ? yTop - 3 : yTop + plateThick + 3;
    drawSphere(ctx, isTop ? PALETTE.red : PALETTE.blue, 4.6, capCx, studY);
  };

  drawPlate(topPlateY, true);
  drawPlate(botPlateY, false);

  // Plate surface charges (+ on top, - on bottom), density proportional to |Q|
  const qNanoC = Math.abs(sample.chargeC) * 1e9;
  const maxCharges = Math.max(8, Math.floor(plateW / 14));
  const chargeCount =
    qNanoC < 0.015
      ? 0
      : Math.max(
          2,
          Math.min(maxCharges, Math.round(2 + Math.sqrt(qNanoC) * 3.4))
        );

  if (chargeCount > 0) {
    ctx.font = `700 11px ${FONT_MONO}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const topSignY = topPlateY + plateThick * 0.44;
    const botSignY = botPlateY + plateThick * 0.58;
    for (let i = 0; i < chargeCount; i++) {
      const sx = plateLeft + ((i + 0.5) / chargeCount) * plateW;
      ctx.fillStyle = PALETTE.red;
      ctx.fillText('+', sx, topSignY);
      ctx.fillStyle = PALETTE.blue;
      ctx.fillText('−', sx, botSignY);
    }
  }

  // Clean dimension ticks: spacing d (left) & plate area S (below bottom plate)
  const dimX = plateLeft - 25;
  ctx.strokeStyle = PALETTE.muted;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(dimX - 3.5, gapTop);
  ctx.lineTo(dimX + 3.5, gapTop);
  ctx.moveTo(dimX - 3.5, gapBot);
  ctx.lineTo(dimX + 3.5, gapBot);
  ctx.moveTo(dimX, gapTop);
  ctx.lineTo(dimX, gapBot);
  ctx.stroke();

  drawHaloLabel(ctx, `d = ${params.spacingMm.toFixed(1)} mm`, dimX - 5, capMidY, {
    size: 9.5,
    color: PALETTE.muted,
    mono: true,
    align: 'right',
  });

  drawHaloLabel(
    ctx,
    `S = ${params.areaCm2.toFixed(0)} cm²`,
    capCx + plateW * 0.5,
    botPlateY + plateThick + 16,
    {
      size: 9.8,
      color: PALETTE.muted,
      mono: true,
      align: 'right',
    }
  );
  ctx.restore();
}

function drawDielectricSlab(
  ctx: CanvasRenderingContext2D,
  geom: CapacitorGeometry,
  params: CapacitorParams,
  sample: CapacitorSample,
  interaction: CapacitorInteractionState
): void {
  const { slabRect, slabHandleRect, plateLeft, plateRight, capMidY } = geom;
  const activeMatId =
    params.materialId === 'air' ? interaction.slabMaterialId : params.materialId;
  const mat = getDielectricMaterial(activeMatId);

  ctx.save();
  // Subtle horizontal slide guide rail
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.32)';
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(plateRight + 4, capMidY);
  ctx.lineTo(geom.slabMaxX + slabRect.w + 22, capMidY);
  ctx.stroke();
  ctx.setLineDash([]);

  // Translucent dielectric slab body
  ctx.fillStyle = mat.fillRgba;
  ctx.strokeStyle = mat.strokeHex;
  ctx.lineWidth = interaction.isHoveringSlab || interaction.isDraggingSlab ? 2.0 : 1.3;
  ctx.beginPath();
  ctx.roundRect(slabRect.x, slabRect.y, slabRect.w, slabRect.h, 3);
  ctx.fill();
  ctx.stroke();

  // Subtle glossy diagonal glass sheen lines inside slab
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(slabRect.x + 1, slabRect.y + 1, slabRect.w - 2, slabRect.h - 2, 2);
  ctx.clip();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(slabRect.x + 14, slabRect.y - 6);
  ctx.lineTo(slabRect.x - 4, slabRect.y + slabRect.h + 6);
  ctx.moveTo(slabRect.x + 34, slabRect.y - 6);
  ctx.lineTo(slabRect.x + 16, slabRect.y + slabRect.h + 6);
  ctx.stroke();

  // Induced electric dipoles inside the overlapping region between plates!
  const overlapLeft = Math.max(slabRect.x + 6, plateLeft + 6);
  const overlapRight = Math.min(slabRect.x + slabRect.w - 6, plateRight - 6);
  const overlapW = overlapRight - overlapLeft;

  if (overlapW >= 14 && sample.fieldVm > 60 && params.insertionFrac > 0.03) {
    const fieldStrength = Math.min(1, sample.fieldVm / 2500);
    const cols = Math.max(1, Math.min(6, Math.floor(overlapW / 24)));
    const rows = slabRect.h >= 66 ? 2 : 1;
    const dipoleH = Math.min(20, (slabRect.h - 8) / rows - 4);
    const dipoleW = Math.min(10, dipoleH * 0.52);

    ctx.globalAlpha = 0.35 + 0.65 * fieldStrength;
    for (let c = 0; c < cols; c++) {
      const dx = overlapLeft + ((c + 0.5) / cols) * overlapW;
      for (let r = 0; r < rows; r++) {
        const dy = slabRect.y + ((r + 0.5) / rows) * slabRect.h;

        // Vertical dipole capsule: top half blue (- facing + plate), bottom half red (+ facing - plate)
        ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(dx - dipoleW * 0.5, dy - dipoleH * 0.5, dipoleW, dipoleH, dipoleW * 0.5);
        ctx.fill();
        ctx.stroke();

        // Top negative bound-charge lobe (− facing top + plate)
        ctx.fillStyle = PALETTE.blue;
        ctx.beginPath();
        ctx.arc(dx, dy - dipoleH * 0.24, dipoleW * 0.36, 0, Math.PI * 2);
        ctx.fill();

        // Bottom positive bound-charge lobe (+ facing bottom − plate)
        ctx.fillStyle = PALETTE.red;
        ctx.beginPath();
        ctx.arc(dx, dy + dipoleH * 0.24, dipoleW * 0.36, 0, Math.PI * 2);
        ctx.fill();

        if (dipoleH >= 15) {
          ctx.fillStyle = '#ffffff';
          ctx.font = `700 7.5px ${FONT_MONO}`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('−', dx, dy - dipoleH * 0.24 + 0.4);
          ctx.fillText('+', dx, dy + dipoleH * 0.24 + 0.4);
        }
      }
    }
    ctx.globalAlpha = 1;
  }
  ctx.restore();

  // Brushed-metal right-side pull handle tab
  const hGrad = ctx.createLinearGradient(
    slabHandleRect.x,
    slabHandleRect.y,
    slabHandleRect.x,
    slabHandleRect.y + slabHandleRect.h
  );
  hGrad.addColorStop(0, '#eef3f8');
  hGrad.addColorStop(0.5, '#cbd5e1');
  hGrad.addColorStop(1, '#94a3b8');
  ctx.fillStyle = hGrad;
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(
    slabHandleRect.x,
    slabHandleRect.y,
    slabHandleRect.w,
    slabHandleRect.h,
    [0, 4, 4, 0]
  );
  ctx.fill();
  ctx.stroke();

  // Knurled vertical grip lines on handle
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 1;
  for (let gx = slabHandleRect.x + 5; gx <= slabHandleRect.x + 13; gx += 4) {
    ctx.beginPath();
    ctx.moveTo(gx, slabHandleRect.y + 6);
    ctx.lineTo(gx, slabHandleRect.y + slabHandleRect.h - 6);
    ctx.stroke();
  }

  // Grab affordance around handle
  drawGrabAffordance(
    ctx,
    slabHandleRect.x + slabHandleRect.w * 0.5,
    capMidY,
    13,
    interaction.isHoveringSlab || interaction.isDraggingSlab
  );

  // Material caption: cleanly beside the right pull handle when inserted, or centered under slab when parked outside
  const slabCaption = `${mat.shortLabel} (ε=${mat.epsilon})`;
  if (params.insertionFrac > 0.22) {
    drawHaloLabel(
      ctx,
      slabCaption,
      slabHandleRect.x + slabHandleRect.w + 10,
      capMidY,
      {
        size: 10,
        color: mat.accentHex,
        mono: true,
        align: 'left',
      }
    );
  } else {
    drawHaloLabel(
      ctx,
      slabCaption,
      slabRect.x + slabRect.w * 0.5,
      slabRect.y + slabRect.h + 15,
      {
        size: 10,
        color: mat.accentHex,
        mono: true,
      }
    );
  }

  // One-time drag cue cleanly above the parked slab
  if (interaction.showSlabHint) {
    drawHaloLabel(
      ctx,
      'Kéo tấm điện môi vào khe tụ',
      slabRect.x + slabRect.w * 0.5,
      slabRect.y - 16,
      {
        size: 10.8,
        color: PALETTE.blueDeep,
      }
    );
  }
  ctx.restore();
}

function drawIncandescentBulb(
  ctx: CanvasRenderingContext2D,
  geom: CapacitorGeometry,
  glow: number
): void {
  const { bulbX, bulbCy } = geom;
  const r = 27;

  ctx.save();
  // Crisp geometric technical light rays radiating outward when discharging
  if (glow > 0.03) {
    const rayCount = 12;
    const innerR = r + 6;
    const outerR = r + 10 + glow * 20;
    ctx.strokeStyle = `rgba(217, 119, 6, ${(0.22 + glow * 0.72).toFixed(3)})`;
    ctx.lineWidth = 1.6 + glow * 1.1;
    ctx.lineCap = 'round';
    for (let i = 0; i < rayCount; i++) {
      const a = (i / rayCount) * Math.PI * 2;
      // Skip directly downward where socket base sits
      if (Math.abs(a - Math.PI * 0.5) < 0.45) continue;
      ctx.beginPath();
      ctx.moveTo(bulbX + Math.cos(a) * innerR, bulbCy - 6 + Math.sin(a) * innerR);
      ctx.lineTo(bulbX + Math.cos(a) * outerR, bulbCy - 6 + Math.sin(a) * outerR);
      ctx.stroke();
    }
  }

  // Glass bulb globe
  const glassCy = bulbCy - 6;
  ctx.fillStyle =
    glow > 0.02
      ? `rgba(254, 240, 138, ${(0.18 + glow * 0.72).toFixed(3)})`
      : 'rgba(241, 245, 249, 0.85)';
  ctx.strokeStyle = glow > 0.2 ? '#d97706' : '#64748b';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(bulbX, glassCy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Glass specular highlight crescent (upper-left key light)
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.82)';
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(bulbX, glassCy, r - 5, Math.PI * 1.08, Math.PI * 1.42);
  ctx.stroke();

  // Internal tungsten support wires
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(bulbX - 6, glassCy + r - 3);
  ctx.lineTo(bulbX - 9, glassCy + 2);
  ctx.moveTo(bulbX + 6, glassCy + r - 3);
  ctx.lineTo(bulbX + 9, glassCy + 2);
  ctx.stroke();

  // Coiled tungsten filament transitioning grey -> red -> orange -> bright gold
  let filColor = '#64748b';
  if (glow > 0.72) filColor = '#fef08a';
  else if (glow > 0.4) filColor = '#f97316';
  else if (glow > 0.08) filColor = '#dc2626';

  ctx.strokeStyle = filColor;
  ctx.lineWidth = 2.0 + glow * 1.4;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(bulbX - 9, glassCy + 2);
  for (let i = 1; i <= 6; i++) {
    const fx = bulbX - 9 + (18 * i) / 6;
    const fy = i === 6 ? glassCy + 2 : i % 2 === 1 ? glassCy - 8 : glassCy + 1;
    ctx.lineTo(fx, fy);
  }
  ctx.stroke();

  // Threaded metallic Edison screw base
  const baseTop = glassCy + r - 3;
  const baseW = 24;
  const baseH = 18;
  const baseGrad = ctx.createLinearGradient(bulbX - 12, 0, bulbX + 12, 0);
  baseGrad.addColorStop(0, '#94a3b8');
  baseGrad.addColorStop(0.4, '#e2e8f0');
  baseGrad.addColorStop(1, '#64748b');
  ctx.fillStyle = baseGrad;
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(bulbX - baseW * 0.5, baseTop, baseW, baseH, 3);
  ctx.fill();
  ctx.stroke();

  // Screw threads
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 1;
  for (let ty = baseTop + 5; ty < baseTop + baseH - 2; ty += 5) {
    ctx.beginPath();
    ctx.moveTo(bulbX - baseW * 0.5 + 1, ty);
    ctx.lineTo(bulbX + baseW * 0.5 - 1, ty);
    ctx.stroke();
  }

  // Bottom contact solder tip
  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.arc(bulbX, baseTop + baseH + 2, 4.5, 0, Math.PI);
  ctx.fill();

  drawHaloLabel(ctx, 'Bóng đèn', bulbX, baseTop + baseH + 19, {
    size: 10.5,
    color: PALETTE.inkSoft,
  });
  ctx.restore();
}

function drawCapacitorChart(
  ctx: CanvasRenderingContext2D,
  rect: Rect,
  history: CapacitorHistoryPoint[],
  sample: CapacitorSample
): void {
  const padL = 36;
  const padR = 12;
  const padT = 24;
  const padB = 22;
  const plotX = rect.x + padL;
  const plotY = rect.y + padT;
  const plotW = Math.max(80, rect.w - padL - padR);
  const plotH = Math.max(60, rect.h - padT - padB);

  const timeSpan = 10.0;
  const nowT = sample.t;
  const mapX = (t: number) => plotX + ((nowT - t) / timeSpan) * plotW;

  // Dynamic clean Y ceiling for U_C (V) and Q (nC)
  let maxU = Math.max(12, sample.voltageV * 1.12);
  let maxQ = Math.max(0.5, Math.abs(sample.chargeC) * 1e9 * 1.15);
  for (let i = history.length - 1; i >= 0; i--) {
    const pt = history[i];
    if (nowT - pt.t > timeSpan) break;
    if (pt.voltageV * 1.1 > maxU) maxU = pt.voltageV * 1.1;
    if (Math.abs(pt.chargeNanoC) * 1.1 > maxQ) maxQ = Math.abs(pt.chargeNanoC) * 1.1;
  }
  maxU = Math.ceil(maxU / 4) * 4;

  ctx.save();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
  ctx.strokeStyle = '#cbd6e2';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(rect.x, rect.y, rect.w, rect.h, 4);
  ctx.fill();
  ctx.stroke();

  // Horizontal gridlines & voltage ticks
  for (const frac of [0, 0.5, 1]) {
    const y = plotY + (1 - frac) * plotH;
    if (frac > 0) {
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
      ctx.lineWidth = 1;
      ctx.setLineDash([2, 3]);
      ctx.beginPath();
      ctx.moveTo(plotX, y);
      ctx.lineTo(plotX + plotW, y);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    const tickU = maxU * frac;
    drawHaloLabel(ctx, `${tickU.toFixed(0)}V`, plotX - 5, y, {
      size: 9,
      color: PALETTE.blue,
      mono: true,
      align: 'right',
    });
  }

  // Vertical time ticks (0s, -5s, -10s)
  for (const sec of [0, 5, 10]) {
    const tx = plotX + (sec / timeSpan) * plotW;
    if (sec > 0) {
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.2)';
      ctx.setLineDash([2, 3]);
      ctx.beginPath();
      ctx.moveTo(tx, plotY);
      ctx.lineTo(tx, plotY + plotH);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    drawHaloLabel(ctx, sec === 0 ? '0s' : `−${sec}s`, tx, plotY + plotH + 11, {
      size: 9,
      color: PALETTE.muted,
      mono: true,
    });
  }

  // Axes
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(plotX, plotY);
  ctx.lineTo(plotX, plotY + plotH);
  ctx.lineTo(plotX + plotW, plotY + plotH);
  ctx.stroke();

  // Clipped U_C(t) and Q(t) traces
  ctx.save();
  ctx.beginPath();
  ctx.rect(plotX, plotY, plotW, plotH);
  ctx.clip();

  // Q(t) red dashed/solid curve
  ctx.beginPath();
  let started = false;
  for (let i = history.length - 1; i >= 0; i--) {
    const pt = history[i];
    if (nowT - pt.t > timeSpan + 0.1) break;
    const px = mapX(pt.t);
    const py = plotY + (1 - Math.min(1, Math.max(0, pt.chargeNanoC / maxQ))) * plotH;
    if (!started) {
      ctx.moveTo(px, py);
      started = true;
    } else {
      ctx.lineTo(px, py);
    }
  }
  ctx.strokeStyle = PALETTE.red;
  ctx.lineWidth = 1.8;
  ctx.setLineDash([4, 3]);
  ctx.stroke();
  ctx.setLineDash([]);

  // U_C(t) cobalt blue solid curve
  ctx.beginPath();
  started = false;
  for (let i = history.length - 1; i >= 0; i--) {
    const pt = history[i];
    if (nowT - pt.t > timeSpan + 0.1) break;
    const px = mapX(pt.t);
    const py = plotY + (1 - Math.min(1, Math.max(0, pt.voltageV / maxU))) * plotH;
    if (!started) {
      ctx.moveTo(px, py);
      started = true;
    } else {
      ctx.lineTo(px, py);
    }
  }
  ctx.strokeStyle = PALETTE.blue;
  ctx.lineWidth = 2.2;
  ctx.stroke();
  ctx.restore();

  // Live beads on left edge
  const curUy = plotY + (1 - Math.min(1, Math.max(0, sample.voltageV / maxU))) * plotH;
  const curQy =
    plotY + (1 - Math.min(1, Math.max(0, (sample.chargeC * 1e9) / maxQ))) * plotH;
  drawSphere(ctx, PALETTE.red, 3.6, plotX, curQy);
  drawSphere(ctx, PALETTE.blue, 4.1, plotX, curUy);

  // Header legend
  drawHaloLabel(ctx, 'Đồ thị nạp / phóng', rect.x + 10, rect.y + 11, {
    size: 10,
    color: PALETTE.inkSoft,
    align: 'left',
  });
  drawHaloLabel(ctx, 'Q(t)', rect.x + rect.w - 10, rect.y + 11, {
    size: 10,
    color: PALETTE.red,
    mono: true,
    align: 'right',
  });
  drawHaloLabel(ctx, 'U(t)', rect.x + rect.w - 44, rect.y + 11, {
    size: 10,
    color: PALETTE.blue,
    mono: true,
    align: 'right',
  });
  ctx.restore();
}

export function renderCapacitorScene(
  ctx: CanvasRenderingContext2D,
  size: CanvasSize,
  params: CapacitorParams,
  state: CapacitorState,
  sample: CapacitorSample,
  history: CapacitorHistoryPoint[],
  options: CapacitorRenderOptions,
  interaction: CapacitorInteractionState
): void {
  drawElectricGrid(ctx, size.width, size.height);
  const geom = getCapacitorGeometry(size, params);
  const {
    topRailY,
    botRailY,
    sourceX,
    sourceBox,
    vmCx,
    vmBox,
    capCx,
    topPlateY,
    botPlateY,
    plateThick,
    switchPivot,
    switchContacts,
    bulbX,
    bulbCy,
  } = geom;

  // 1. Insulated copper/slate circuit wires (3-layer shaded tubes)
  // Left DC source branch (top to charge contact, bottom to common rail)
  strokeShadedTube(
    ctx,
    () => {
      ctx.moveTo(sourceX, sourceBox.y);
      ctx.lineTo(sourceX, topRailY);
      ctx.lineTo(switchContacts.charge.x, topRailY);
    },
    4.0,
    '#ef4444',
    '#7f1d1d'
  );
  strokeShadedTube(
    ctx,
    () => {
      ctx.moveTo(sourceX, sourceBox.y + sourceBox.h);
      ctx.lineTo(sourceX, botRailY);
      ctx.lineTo(capCx, botRailY);
    },
    4.0,
    '#3b82f6',
    '#1e3a8a'
  );

  // Center capacitor stems (switch pivot -> top plate; bottom plate -> bottom rail)
  strokeShadedTube(
    ctx,
    () => {
      ctx.moveTo(switchPivot.x, switchPivot.y);
      ctx.lineTo(capCx, topPlateY);
    },
    4.0,
    '#94a3b8',
    '#334155'
  );
  strokeShadedTube(
    ctx,
    () => {
      ctx.moveTo(capCx, botPlateY + plateThick);
      ctx.lineTo(capCx, botRailY);
    },
    4.0,
    '#94a3b8',
    '#334155'
  );

  // Right bulb branch (discharge contact -> bulb top; bulb bottom -> bottom rail)
  const bulbTopWireY = bulbCy - 6 - 27;
  const bulbBotWireY = bulbCy - 6 + 27 - 3 + 18 + 2;
  strokeShadedTube(
    ctx,
    () => {
      ctx.moveTo(switchContacts.discharge.x, topRailY);
      ctx.lineTo(bulbX, topRailY);
      ctx.lineTo(bulbX, bulbTopWireY);
    },
    4.0,
    '#94a3b8',
    '#334155'
  );
  strokeShadedTube(
    ctx,
    () => {
      ctx.moveTo(bulbX, bulbBotWireY);
      ctx.lineTo(bulbX, botRailY);
      ctx.lineTo(capCx, botRailY);
    },
    4.0,
    '#94a3b8',
    '#334155'
  );

  // Voltmeter parallel tap wires (tapped AFTER switch K so it always measures U_C!)
  const topTapY = Math.round((topRailY + topPlateY) * 0.5 + 8);
  const botTapY = Math.round((botPlateY + plateThick + botRailY) * 0.5 - 6);
  strokeShadedTube(
    ctx,
    () => {
      ctx.moveTo(capCx, topTapY);
      ctx.lineTo(vmCx, topTapY);
      ctx.lineTo(vmCx, vmBox.y);
    },
    2.6,
    '#64748b',
    '#1e293b'
  );
  strokeShadedTube(
    ctx,
    () => {
      ctx.moveTo(capCx, botTapY);
      ctx.lineTo(vmCx, botTapY);
      ctx.lineTo(vmCx, vmBox.y + vmBox.h);
    },
    2.6,
    '#64748b',
    '#1e293b'
  );

  // Solder junction dots
  for (const [jx, jy] of [
    [capCx, topTapY],
    [capCx, botTapY],
    [capCx, botRailY],
  ]) {
    drawSphere(ctx, '#334155', 3.8, jx, jy);
  }

  // 2. Drifting wire electrons along active loop (proportional to |I|)
  const flowMag = Math.abs(state.flowRateNorm);
  if (params.switchMode === 'charge' && flowMag > 0.015) {
    // Electron path during charging: from top plate -> left to DC + ; DC - -> bottom plate
    const topLeftPath = [
      { x: capCx, y: topPlateY },
      { x: capCx, y: topRailY },
      { x: sourceX, y: topRailY },
      { x: sourceX, y: sourceBox.y },
    ];
    const botLeftPath = [
      { x: sourceX, y: sourceBox.y + sourceBox.h },
      { x: sourceX, y: botRailY },
      { x: capCx, y: botRailY },
      { x: capCx, y: botPlateY + plateThick },
    ];
    const alpha = Math.min(1, 0.25 + flowMag * 1.4);
    drawWireElectrons(ctx, topLeftPath, state.wirePhase, 6, alpha);
    drawWireElectrons(ctx, botLeftPath, state.wirePhase, 6, alpha);
  } else if (params.switchMode === 'discharge' && flowMag > 0.015) {
    // Electron path during discharge: bottom - plate -> right rail -> up through bulb -> top + plate
    const dischargePath = [
      { x: capCx, y: botPlateY + plateThick },
      { x: capCx, y: botRailY },
      { x: bulbX, y: botRailY },
      { x: bulbX, y: bulbBotWireY },
    ];
    const dischargeTopPath = [
      { x: bulbX, y: bulbTopWireY },
      { x: bulbX, y: topRailY },
      { x: capCx, y: topRailY },
      { x: capCx, y: topPlateY },
    ];
    const alpha = Math.min(1, 0.25 + flowMag * 1.4);
    drawWireElectrons(ctx, dischargePath, -state.wirePhase, 7, alpha);
    drawWireElectrons(ctx, dischargeTopPath, -state.wirePhase, 7, alpha);
  }

  // 3. Benchtop Apparatus Components
  drawDcSource(ctx, geom, params.sourceVoltageV, params.switchMode === 'charge');
  drawDigitalVoltmeter(
    ctx,
    geom,
    sample.voltageV,
    params.sourceVoltageV,
    params.switchMode === 'isolated'
  );
  drawParallelPlateCapacitor(ctx, geom, params, sample, options.showFieldLines);
  drawDielectricSlab(ctx, geom, params, sample, interaction);
  drawThreeWaySwitch(ctx, geom, params.switchMode, interaction.hoveredSwitchZone);
  drawIncandescentBulb(ctx, geom, sample.bulbGlow);

  // Subtle status badge when isolated so students immediately observe Q conservation
  if (params.switchMode === 'isolated') {
    drawHaloLabel(
      ctx,
      `Q bảo toàn = ${formatChargeNanoC(sample.chargeC)}`,
      capCx,
      botRailY + 18,
      {
        size: 11,
        color: PALETTE.amber,
        mono: true,
      }
    );
  }

  // 4. Optional Bottom-Right Compact Q(t), U(t) Chart
  if (options.showGraph) {
    drawCapacitorChart(ctx, geom.chartRect, history, sample);
  }

  // Subtle circuit caption at bottom-left
  ctx.save();
  ctx.font = `600 11px ${FONT_UI}`;
  drawHaloLabel(
    ctx,
    'Mạch nạp & phóng tụ điện phẳng',
    sourceBox.x,
    botRailY + 18,
    {
      size: 11,
      color: PALETTE.muted,
      align: 'left',
    }
  );
  ctx.restore();
}
