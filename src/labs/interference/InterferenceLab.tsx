import { useCallback, useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { ControlPanel } from '../../components/ControlPanel';
import { PlaybackBar } from '../../components/PlaybackBar';
import { Slider } from '../../components/Slider';
import { Toggle } from '../../components/Toggle';
import { usePhysicsCanvas } from '../../hooks/usePhysicsCanvas';
import {
  evaluateRipplePoint,
  getRippleSourcePositions,
  TANK_WIDTH_CM,
  waterWavelengthCm,
  wavelengthToRgb,
  YOUNG_SCREEN_HALF_WIDTH_MM,
  youngFringeSpacingMm,
  type RippleTankParams,
  type YoungParams,
} from '../../physics/interference.physics';
import { setMaterialsDpr } from '../../render/materials';
import type { CanvasSize } from '../../types/lab.types';
import {
  getRippleTankGeometry,
  renderRippleTankScene,
  type ProbeHistorySample,
} from './rippleTank.renderer';
import {
  getYoungScreenGeometry,
  renderYoungScene,
} from './youngBench.renderer';

type InterferenceSubMode = 'ripple' | 'young';

interface InterferenceLabProps {
  isPanelOpen: boolean;
}

const MAX_PROBE_HISTORY = 200;

const PHASE_PRESETS = [
  { label: 'Cùng pha', value: 0 },
  { label: 'Vuông pha', value: Math.PI / 2 },
  { label: 'Ngược pha', value: Math.PI },
] as const;

const WAVELENGTH_PRESETS = [
  { label: 'Tím 420', nm: 420 },
  { label: 'Lục 532', nm: 532 },
  { label: 'Vàng 589', nm: 589 },
  { label: 'Đỏ 650', nm: 650 },
] as const;

function formatPhasePi(rad: number): string {
  const ratio = rad / Math.PI;
  if (ratio < 0.02) return '0';
  if (Math.abs(ratio - 0.25) < 0.03) return 'π/4';
  if (Math.abs(ratio - 0.5) < 0.03) return 'π/2';
  if (Math.abs(ratio - 0.75) < 0.03) return '3π/4';
  if (Math.abs(ratio - 1) < 0.03) return 'π';
  return `${ratio.toFixed(2)}π`;
}

export function InterferenceLab({ isPanelOpen }: InterferenceLabProps) {
  const [subMode, setSubMode] = useState<InterferenceSubMode>('ripple');

  // Sub-mode 1: Optical Normal-Mapped Ripple Tank
  const [separationCm, setSeparationCm] = useState(8.0);
  const [rippleFreq, setRippleFreq] = useState(2.0);
  const [deltaPhiRad, setDeltaPhiRad] = useState(0);
  const [showHyperbolas, setShowHyperbolas] = useState(false);
  const [probePos, setProbePos] = useState({ xCm: 15.2, yCm: 4.6 });
  const [isDraggingProbe, setIsDraggingProbe] = useState(false);
  const [isHoveringProbe, setIsHoveringProbe] = useState(false);
  const [showProbeHint, setShowProbeHint] = useState(true);
  const [draggingSource, setDraggingSource] = useState<'s1' | 's2' | null>(null);
  const [hoveringSource, setHoveringSource] = useState<'s1' | 's2' | null>(null);

  // Sub-mode 2: Darkroom Young's Double-Slit Optical Bench
  const [wavelengthNm, setWavelengthNm] = useState(532);
  const [slitSepMm, setSlitSepMm] = useState(0.8);
  const [screenDistM, setScreenDistM] = useState(1.5);
  const [isWhiteLight, setIsWhiteLight] = useState(false);
  const [showIntensityCurve, setShowIntensityCurve] = useState(false);
  const [showRuler, setShowRuler] = useState(true);
  const [rulerOriginMm, setRulerOriginMm] = useState(0);
  const [isDraggingRuler, setIsDraggingRuler] = useState(false);
  const [isHoveringRuler, setIsHoveringRuler] = useState(false);
  const [showRulerHint, setShowRulerHint] = useState(true);

  // Direct DOM refs for compact top-left live readout strip
  const readout1Ref = useRef<HTMLSpanElement | null>(null);
  const readout2Ref = useRef<HTMLSpanElement | null>(null);
  const readout3Ref = useRef<HTMLSpanElement | null>(null);
  const readout4Ref = useRef<HTMLSpanElement | null>(null);

  // Mutable refs for 60fps decoupled loop
  const timeRef = useRef(0);
  const probeHistoryRef = useRef<ProbeHistorySample[]>([]);
  const sampleCounterRef = useRef(0);
  const canvasSizeRef = useRef<CanvasSize>({ width: 0, height: 0, dpr: 1 });
  const rulerDragOffsetMmRef = useRef(0);

  const stateRef = useRef({
    subMode,
    rippleParams: {
      separationCm,
      frequencyHz: rippleFreq,
      deltaPhiRad,
    } as RippleTankParams,
    probePos,
    isDraggingProbe,
    isHoveringProbe,
    showProbeHint,
    draggingSource,
    hoveringSource,
    showHyperbolas,
    youngParams: {
      wavelengthNm,
      slitSeparationMm: slitSepMm,
      screenDistanceM: screenDistM,
      isWhiteLight,
    } as YoungParams,
    showIntensityCurve,
    showRuler,
    rulerOriginMm,
    isDraggingRuler,
    isHoveringRuler,
    showRulerHint,
  });

  stateRef.current = {
    subMode,
    rippleParams: {
      separationCm,
      frequencyHz: rippleFreq,
      deltaPhiRad,
    },
    probePos,
    isDraggingProbe,
    isHoveringProbe,
    showProbeHint,
    draggingSource,
    hoveringSource,
    showHyperbolas,
    youngParams: {
      wavelengthNm,
      slitSeparationMm: slitSepMm,
      screenDistanceM: screenDistM,
      isWhiteLight,
    },
    showIntensityCurve,
    showRuler,
    rulerOriginMm,
    isDraggingRuler,
    isHoveringRuler,
    showRulerHint,
  };

  const step = useCallback((dt: number) => {
    if (stateRef.current.subMode !== 'ripple') return;
    timeRef.current += dt;
    sampleCounterRef.current++;

    // Sample buoy oscillation at 60Hz for bottom-left side-view wave meter
    if (sampleCounterRef.current % 2 === 0) {
      const s = stateRef.current;
      const sample = evaluateRipplePoint(
        s.probePos.xCm,
        s.probePos.yCm,
        timeRef.current,
        s.rippleParams
      );
      const hist = probeHistoryRef.current;
      hist.push({
        t: timeRef.current,
        u1: sample.u1,
        u2: sample.u2,
        uTotal: sample.uTotal,
      });
      if (hist.length > MAX_PROBE_HISTORY) {
        hist.splice(0, hist.length - MAX_PROBE_HISTORY);
      }
    }
  }, []);

  const render = useCallback((ctx: CanvasRenderingContext2D, size: CanvasSize) => {
    canvasSizeRef.current = size;
    setMaterialsDpr(size.dpr);
    const s = stateRef.current;

    if (s.subMode === 'ripple') {
      renderRippleTankScene(ctx, size, {
        t: timeRef.current,
        params: s.rippleParams,
        probeXCm: s.probePos.xCm,
        probeYCm: s.probePos.yCm,
        isDraggingProbe: s.isDraggingProbe,
        isHoveringProbe: s.isHoveringProbe,
        showProbeHint: s.showProbeHint,
        draggingSource: s.draggingSource,
        hoveringSource: s.hoveringSource,
        showHyperbolas: s.showHyperbolas,
        probeHistory: probeHistoryRef.current,
      });
    } else {
      renderYoungScene(ctx, size, {
        params: s.youngParams,
        showIntensityCurve: s.showIntensityCurve,
        showRuler: s.showRuler,
        rulerOriginMm: s.rulerOriginMm,
        isDraggingRuler: s.isDraggingRuler,
        isHoveringRuler: s.isHoveringRuler,
        showRulerHint: s.showRulerHint,
      });
    }
  }, []);

  const updateReadoutDom = useCallback(() => {
    const s = stateRef.current;
    if (s.subMode === 'ripple') {
      const lambda = waterWavelengthCm(s.rippleParams.frequencyHz);
      const probe = evaluateRipplePoint(
        s.probePos.xCm,
        s.probePos.yCm,
        timeRef.current,
        s.rippleParams
      );
      if (readout1Ref.current)
        readout1Ref.current.textContent = `${s.rippleParams.separationCm.toFixed(1)} cm`;
      if (readout2Ref.current)
        readout2Ref.current.textContent = `${lambda.toFixed(2)} cm`;
      if (readout3Ref.current)
        readout3Ref.current.textContent = `${formatPhasePi(s.rippleParams.deltaPhiRad)}`;
      if (readout4Ref.current)
        readout4Ref.current.textContent = `${probe.deltaDInLambda.toFixed(2)} λ`;
    } else {
      const yp = s.youngParams;
      const iMm = youngFringeSpacingMm(
        yp.wavelengthNm,
        yp.slitSeparationMm,
        yp.screenDistanceM
      );
      if (readout1Ref.current)
        readout1Ref.current.textContent = yp.isWhiteLight
          ? 'Trắng'
          : `${yp.wavelengthNm.toFixed(0)} nm`;
      if (readout2Ref.current)
        readout2Ref.current.textContent = `${yp.slitSeparationMm.toFixed(2)} mm`;
      if (readout3Ref.current)
        readout3Ref.current.textContent = `${yp.screenDistanceM.toFixed(2)} m`;
      if (readout4Ref.current)
        readout4Ref.current.textContent = yp.isWhiteLight
          ? '—'
          : `${iMm.toFixed(2)} mm`;
    }
  }, []);

  const handleReset = useCallback(() => {
    timeRef.current = 0;
    probeHistoryRef.current = [];
    if (stateRef.current.subMode === 'ripple') {
      setSeparationCm(8.0);
      setRippleFreq(2.0);
      setDeltaPhiRad(0);
      setProbePos({ xCm: 15.2, yCm: 4.6 });
    } else {
      setRulerOriginMm(0);
    }
  }, []);

  const { containerRef, canvasRef, playback, requestRender } = usePhysicsCanvas({
    step,
    render,
    onReset: handleReset,
    onReadoutTick: updateReadoutDom,
    initialPlaying: true,
  });

  useEffect(() => {
    requestRender();
    updateReadoutDom();
  }, [
    requestRender,
    updateReadoutDom,
    subMode,
    separationCm,
    rippleFreq,
    deltaPhiRad,
    showHyperbolas,
    probePos,
    isDraggingProbe,
    isHoveringProbe,
    showProbeHint,
    draggingSource,
    hoveringSource,
    wavelengthNm,
    slitSepMm,
    screenDistM,
    isWhiteLight,
    showIntensityCurve,
    showRuler,
    rulerOriginMm,
    isDraggingRuler,
    isHoveringRuler,
    showRulerHint,
  ]);

  // Direct hit-testing helpers for dippers S1/S2, floating buoy, and vernier caliper
  const hitTestDipper = (x: number, y: number): 's1' | 's2' | null => {
    const geom = getRippleTankGeometry(canvasSizeRef.current);
    const { s1, s2 } = getRippleSourcePositions(separationCm);
    const s1x = geom.cmToPxX(s1.xCm);
    const s1y = geom.cmToPxY(s1.yCm);
    const s2x = geom.cmToPxX(s2.xCm);
    const s2y = geom.cmToPxY(s2.yCm);
    if (Math.hypot(x - s1x, y - s1y) <= 20) return 's1';
    if (Math.hypot(x - s2x, y - s2y) <= 20) return 's2';
    return null;
  };

  const hitTestBuoy = (x: number, y: number): boolean => {
    const geom = getRippleTankGeometry(canvasSizeRef.current);
    const bx = geom.cmToPxX(probePos.xCm);
    const by = geom.cmToPxY(probePos.yCm);
    return Math.hypot(x - bx, y - by) <= 24;
  };

  const hitTestCaliper = (x: number, y: number): boolean => {
    if (!showRuler) return false;
    const geom = getYoungScreenGeometry(canvasSizeRef.current, showIntensityCurve);
    const rulerX = geom.mmToPx(rulerOriginMm);
    const pxPerMm = geom.screenW / (YOUNG_SCREEN_HALF_WIDTH_MM * 2);
    const rulerW = geom.rulerWidthMm * pxPerMm;
    return (
      x >= rulerX - 18 &&
      x <= rulerX + rulerW + 28 &&
      y >= geom.rulerY - 24 &&
      y <= geom.rulerY + geom.rulerH + 8
    );
  };

  const handlePointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const size = canvasSizeRef.current;

    if (subMode === 'ripple') {
      const dipperHit = hitTestDipper(x, y);
      if (dipperHit) {
        e.currentTarget.setPointerCapture(e.pointerId);
        setDraggingSource(dipperHit);
        return;
      }

      const geom = getRippleTankGeometry(size);
      // Avoid intercepting clicks directly on the bottom-left wave meter card
      const meterX = geom.tankX + 12;
      const meterY = geom.tankY + geom.tankH - 116;
      const inMeter =
        x >= meterX && x <= meterX + 212 && y >= meterY && y <= meterY + 104;
      if (
        !inMeter &&
        x >= geom.tankX &&
        x <= geom.tankX + geom.tankW &&
        y >= geom.tankY &&
        y <= geom.tankY + geom.tankH
      ) {
        e.currentTarget.setPointerCapture(e.pointerId);
        setIsDraggingProbe(true);
        setShowProbeHint(false);
        probeHistoryRef.current = [];
        setProbePos({ xCm: geom.pxToCmX(x), yCm: geom.pxToCmY(y) });
      }
    } else if (hitTestCaliper(x, y)) {
      const geom = getYoungScreenGeometry(size, showIntensityCurve);
      e.currentTarget.setPointerCapture(e.pointerId);
      rulerDragOffsetMmRef.current = geom.pxToMm(x) - rulerOriginMm;
      setIsDraggingRuler(true);
      setShowRulerHint(false);
    }
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const size = canvasSizeRef.current;

    if (subMode === 'ripple') {
      const geom = getRippleTankGeometry(size);
      if (draggingSource) {
        const cx = TANK_WIDTH_CM * 0.5;
        const xCm = geom.pxToCmX(x);
        const halfSep = Math.abs(xCm - cx);
        const clamped = Math.max(4, Math.min(14, Math.round(halfSep * 2 * 10) / 10));
        setSeparationCm(clamped);
        return;
      }
      if (isDraggingProbe) {
        setProbePos({ xCm: geom.pxToCmX(x), yCm: geom.pxToCmY(y) });
        return;
      }

      const dip = hitTestDipper(x, y);
      if (dip !== hoveringSource) setHoveringSource(dip);
      const buoy = !dip && hitTestBuoy(x, y);
      if (buoy !== isHoveringProbe) setIsHoveringProbe(buoy);
    } else {
      if (isDraggingRuler) {
        const geom = getYoungScreenGeometry(size, showIntensityCurve);
        const rawOrigin = geom.pxToMm(x) - rulerDragOffsetMmRef.current;
        const minOrigin = -YOUNG_SCREEN_HALF_WIDTH_MM + 0.4;
        const maxOrigin = YOUNG_SCREEN_HALF_WIDTH_MM - geom.rulerWidthMm - 0.4;
        setRulerOriginMm(Math.max(minOrigin, Math.min(maxOrigin, rawOrigin)));
        return;
      }
      const over = hitTestCaliper(x, y);
      if (over !== isHoveringRuler) setIsHoveringRuler(over);
    }
  };

  const handlePointerUp = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (isDraggingProbe) setIsDraggingProbe(false);
    if (draggingSource) setDraggingSource(null);
    if (isDraggingRuler) setIsDraggingRuler(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const specColor = wavelengthToRgb(wavelengthNm);
  const swatchCss = isWhiteLight
    ? 'var(--hairline-strong)'
    : `rgb(${specColor.r}, ${specColor.g}, ${specColor.b})`;
  const specLum =
    (0.299 * specColor.r + 0.587 * specColor.g + 0.114 * specColor.b) / 255;
  const inkScale = specLum > 0.58 ? 0.58 / specLum : 1;
  const spectralInkCss = isWhiteLight
    ? 'var(--ink-primary)'
    : `rgb(${Math.round(specColor.r * inkScale)}, ${Math.round(
        specColor.g * inkScale
      )}, ${Math.round(specColor.b * inkScale)})`;

  const readoutItems =
    subMode === 'ripple'
      ? [
          { key: 'S₁S₂', color: 'var(--ink-muted)' },
          { key: 'λ', color: 'var(--phys-blue)' },
          { key: 'Δφ', color: 'var(--ink-muted)' },
          { key: 'Δd', color: 'var(--phys-amber)' },
        ]
      : [
          { key: 'λ', color: spectralInkCss },
          { key: 'a', color: 'var(--ink-muted)' },
          { key: 'D', color: 'var(--ink-muted)' },
          { key: 'i', color: 'var(--phys-blue)' },
        ];

  const readoutRefs = [readout1Ref, readout2Ref, readout3Ref, readout4Ref];

  const canvasCursorClass =
    isDraggingProbe || isDraggingRuler
      ? 'cursor-grabbing'
      : draggingSource || hoveringSource
        ? 'cursor-ew-resize'
        : isHoveringProbe || isHoveringRuler
          ? 'cursor-grab'
          : subMode === 'ripple'
            ? 'cursor-crosshair'
            : '';

  return (
    <div className="flex-1 min-h-0 min-w-0 flex overflow-hidden">
      {/* Main Interactive Canvas Stage */}
      <div
        ref={containerRef}
        data-testid="interference-stage"
        className={`flex-1 min-h-0 min-w-0 relative overflow-hidden ${
          subMode === 'young' ? 'bg-[#111824]' : 'bg-[var(--bg-canvas)]'
        }`}
      >
        <canvas
          ref={canvasRef}
          data-testid="interference-canvas"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className={`block w-full h-full ${canvasCursorClass}`}
        />

        {/* Top-left compact floating live readout strip */}
        <div
          aria-label="Thông số tức thời"
          className="absolute top-3 left-4 flex items-center gap-3.5 px-3 py-1.5 bg-[var(--bg-panel)]/95 border border-[var(--hairline-strong)] rounded-[3px] pointer-events-none"
        >
          {readoutItems.map((item, idx) => (
            <div key={item.key} className="flex items-baseline gap-1.5">
              <span
                className="text-[11.5px] font-semibold whitespace-nowrap"
                style={{ color: item.color }}
              >
                {item.key}
              </span>
              <span
                ref={readoutRefs[idx]}
                className="font-mono-tabular text-[12px] font-medium text-[var(--ink-primary)] whitespace-nowrap"
              >
                —
              </span>
            </div>
          ))}
        </div>

        {/* Bottom-center compact floating playback bar */}
        <div className="absolute bottom-3.5 left-1/2 -translate-x-1/2 z-10">
          <PlaybackBar playback={playback} />
        </div>
      </div>

      {/* Compact Collapsible Right Control Panel (268px -> 0px) */}
      <ControlPanel isOpen={isPanelOpen}>
        {/* 2-Segment Sub-Mode Switcher */}
        <div
          role="tablist"
          aria-label="Chế độ giao thoa"
          className="flex items-center gap-0.5 p-0.5 bg-[var(--bg-subtle)] border border-[var(--hairline)] rounded-[3px] shrink-0"
        >
          <button
            type="button"
            role="tab"
            aria-selected={subMode === 'ripple'}
            onClick={() => setSubMode('ripple')}
            className={`h-7 flex-[1.2] px-1.5 text-[11.5px] font-medium rounded-[2px] whitespace-nowrap transition-colors cursor-pointer ${
              subMode === 'ripple'
                ? 'bg-[var(--bg-panel)] text-[var(--ink-primary)] border border-[var(--hairline-strong)]'
                : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)] border border-transparent'
            }`}
          >
            Sóng nước 2 nguồn
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subMode === 'young'}
            onClick={() => setSubMode('young')}
            className={`h-7 flex-[0.8] px-1.5 text-[11.5px] font-medium rounded-[2px] whitespace-nowrap transition-colors cursor-pointer ${
              subMode === 'young'
                ? 'bg-[var(--bg-panel)] text-[var(--ink-primary)] border border-[var(--hairline-strong)]'
                : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)] border border-transparent'
            }`}
          >
            Khe Young
          </button>
        </div>

        {subMode === 'ripple' ? (
          <>
            <div className="flex flex-col gap-2.5 pt-1">
              <Slider
                label="Khoảng cách S₁S₂"
                value={separationCm}
                min={4}
                max={14}
                step={0.5}
                unit="cm"
                formatValue={(v) => v.toFixed(1)}
                onChange={setSeparationCm}
              />
              <Slider
                label="Tần số f"
                value={rippleFreq}
                min={1.2}
                max={3.8}
                step={0.1}
                unit="Hz"
                formatValue={(v) => v.toFixed(1)}
                onChange={setRippleFreq}
              />
              <Slider
                label="Độ lệch pha Δφ"
                value={deltaPhiRad}
                min={0}
                max={Math.PI}
                step={Math.PI / 8}
                unit="rad"
                formatValue={formatPhasePi}
                onChange={setDeltaPhiRad}
              />

              {/* Quick 1-click phase preset chips */}
              <div
                role="group"
                aria-label="Chọn nhanh độ lệch pha"
                className="grid grid-cols-3 gap-1 -mt-0.5"
              >
                {PHASE_PRESETS.map((preset) => {
                  const active = Math.abs(deltaPhiRad - preset.value) < 0.04;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setDeltaPhiRad(preset.value)}
                      className={`h-7 px-1 text-[11px] font-medium rounded-[3px] border whitespace-nowrap transition-colors cursor-pointer ${
                        active
                          ? 'bg-[var(--phys-blue)] text-[var(--bg-panel)] border-[var(--phys-blue)]'
                          : 'bg-[var(--bg-subtle)] text-[var(--ink-primary)] border-[var(--hairline)] hover:border-[var(--hairline-strong)]'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="h-px bg-[var(--hairline)] shrink-0" />

            <div className="flex flex-col gap-0.5">
              <span className="text-[11px] font-semibold text-[var(--ink-muted)] mb-1">
                Hiển thị
              </span>
              <Toggle
                label="Đường cực đại / cực tiểu"
                checked={showHyperbolas}
                onChange={setShowHyperbolas}
              />
            </div>
          </>
        ) : (
          <>
            <div className="flex flex-col gap-2.5 pt-1">
              {/* Wavelength slider with spectral color swatch */}
              <div className="flex flex-col gap-1 min-w-0">
                <div className="flex items-center justify-between gap-2 min-w-0">
                  <span className="flex items-center gap-1.5 min-w-0">
                    <span
                      className="w-3 h-3 rounded-[2px] border border-[var(--hairline-strong)] shrink-0"
                      style={{ backgroundColor: swatchCss }}
                      aria-hidden="true"
                    />
                    <span className="text-[12px] font-medium text-[var(--ink-primary)] truncate">
                      Bước sóng λ
                    </span>
                  </span>
                  <span className="shrink-0 whitespace-nowrap font-mono tabular-nums text-[12px] font-medium text-[var(--ink-primary)]">
                    {isWhiteLight ? (
                      'Trắng'
                    ) : (
                      <>
                        {wavelengthNm.toFixed(0)}
                        <span className="text-[11px] text-[var(--ink-muted)] ml-1">
                          nm
                        </span>
                      </>
                    )}
                  </span>
                </div>
                <input
                  type="range"
                  aria-label="Bước sóng λ"
                  min={380}
                  max={760}
                  step={1}
                  value={wavelengthNm}
                  disabled={isWhiteLight}
                  onChange={(e) => setWavelengthNm(parseFloat(e.target.value))}
                  className={`sci-slider ${
                    isWhiteLight ? 'opacity-40 cursor-not-allowed' : ''
                  }`}
                />
              </div>

              {/* 1-Click Wavelength Preset Chips */}
              <div
                role="group"
                aria-label="Chọn nhanh bước sóng"
                className="grid grid-cols-2 gap-1 -mt-0.5"
              >
                {WAVELENGTH_PRESETS.map((preset) => {
                  const pRgb = wavelengthToRgb(preset.nm);
                  const active =
                    !isWhiteLight && Math.abs(wavelengthNm - preset.nm) <= 2;
                  return (
                    <button
                      key={preset.nm}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        setIsWhiteLight(false);
                        setWavelengthNm(preset.nm);
                      }}
                      className={`h-7 px-2 flex items-center justify-center gap-1.5 text-[11px] font-medium rounded-[3px] border whitespace-nowrap transition-colors cursor-pointer ${
                        active
                          ? 'bg-[var(--ink-primary)] text-[var(--bg-panel)] border-[var(--ink-primary)]'
                          : 'bg-[var(--bg-subtle)] text-[var(--ink-primary)] border-[var(--hairline)] hover:border-[var(--hairline-strong)]'
                      }`}
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-[2px] border border-black/20 shrink-0"
                        style={{
                          backgroundColor: `rgb(${pRgb.r}, ${pRgb.g}, ${pRgb.b})`,
                        }}
                        aria-hidden="true"
                      />
                      <span>{preset.label}</span>
                    </button>
                  );
                })}
              </div>

              <Slider
                label="Khoảng cách khe a"
                value={slitSepMm}
                min={0.2}
                max={2.0}
                step={0.05}
                unit="mm"
                formatValue={(v) => v.toFixed(2)}
                onChange={setSlitSepMm}
              />
              <Slider
                label="Khoảng cách màn D"
                value={screenDistM}
                min={0.5}
                max={2.5}
                step={0.05}
                unit="m"
                formatValue={(v) => v.toFixed(2)}
                onChange={setScreenDistM}
              />
            </div>

            <div className="h-px bg-[var(--hairline)] shrink-0" />

            <div className="flex flex-col gap-0.5">
              <span className="text-[11px] font-semibold text-[var(--ink-muted)] mb-1">
                Hiển thị
              </span>
              <Toggle
                label="Ánh sáng trắng"
                checked={isWhiteLight}
                onChange={setIsWhiteLight}
              />
              <Toggle
                label="Hiện đường cường độ sáng"
                checked={showIntensityCurve}
                onChange={setShowIntensityCurve}
              />
              <Toggle
                label="Hiện thước đo"
                checked={showRuler}
                onChange={setShowRuler}
              />
            </div>
          </>
        )}
      </ControlPanel>
    </div>
  );
}
