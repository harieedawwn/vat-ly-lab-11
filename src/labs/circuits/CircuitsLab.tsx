import { useCallback, useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { Plus, Power, Trash2 } from 'lucide-react';
import { ControlPanel } from '../../components/ControlPanel';
import { PlaybackBar } from '../../components/PlaybackBar';
import { Slider } from '../../components/Slider';
import { Toggle } from '../../components/Toggle';
import { ZoomControls } from '../../components/ZoomControls';
import { useTheme } from '../../contexts/ThemeContext';
import { usePhysicsCanvas } from '../../hooks/usePhysicsCanvas';

const CIRCUITS_SPEED_PRESETS = [0.25, 0.5, 1];
import {
  BATTERY_PRESETS,
  computeNtcCarrierPairCount,
  computePtcBarrierStrength,
  createInitialLatticeState,
  createInitialPtcLatticeState,
  createInitialSemiconductorLatticeState,
  evaluateBatteryCircuit,
  evaluateComponent,
  sampleNoisyMeasurement,
  stepLatticeState,
  stepPtcLatticeState,
  stepSemiconductorLatticeState,
  type BatteryCircuitParams,
  type BatteryPresetId,
  type ComponentKind,
  type RecordedPoint,
} from '../../physics/circuits.physics';
import { setMaterialsDpr } from '../../render/materials';
import type { CanvasSize } from '../../types/lab.types';
import {
  getBatteryLabGeometry,
  renderBatteryLabScene,
} from './batteryLab.renderer';
import { renderCharacteristicScene } from './characteristic.renderer';

type CircuitsSubMode = 'battery' | 'characteristic';

interface CircuitsLabProps {
  isPanelOpen: boolean;
}

const MAX_LOG_ROWS = 5;

export function CircuitsLab({ isPanelOpen }: CircuitsLabProps) {
  const { isDark } = useTheme();
  const [subMode, setSubMode] = useState<CircuitsSubMode>('battery');

  // Mode 1: Battery (E, r) Measurement
  const [batteryPreset, setBatteryPreset] = useState<BatteryPresetId>('new');
  const [emfV, setEmfV] = useState(BATTERY_PRESETS.new.emfV);
  const [internalOhm, setInternalOhm] = useState(BATTERY_PRESETS.new.internalOhm);
  const [switchClosed, setSwitchClosed] = useState(true);
  const [rheostatOhm, setRheostatOhm] = useState(12);
  const [hasProtectionR0, setHasProtectionR0] = useState(true);
  const [recordedPoints, setRecordedPoints] = useState<RecordedPoint[]>([]);
  const [showOlsFit, setShowOlsFit] = useState(false);
  const [isHoveringSwitch, setIsHoveringSwitch] = useState(false);
  const [showSwitchHint, setShowSwitchHint] = useState(true);
  const [isDraggingRheostat, setIsDraggingRheostat] = useState(false);
  const [isHoveringRheostat, setIsHoveringRheostat] = useState(false);
  const [showRheostatHint, setShowRheostatHint] = useState(true);
  const nextPointIdRef = useRef(1);

  // Mode 2: I-U Characteristic & Microscopic Lattice
  const [componentKind, setComponentKind] = useState<ComponentKind>('bulb');
  const [sourceVoltageV, setSourceVoltageV] = useState(6.0);
  const [ntcTempC, setNtcTempC] = useState(25);
  const [showMicroscopic, setShowMicroscopic] = useState(true);

  // Direct DOM refs for top-left live readout strip
  const readout1Ref = useRef<HTMLSpanElement | null>(null);
  const readout2Ref = useRef<HTMLSpanElement | null>(null);
  const readout3Ref = useRef<HTMLSpanElement | null>(null);

  // Decoupled 60fps animation refs
  const electronPhaseRef = useRef(0);
  const switchProgressRef = useRef(1);
  const latticeRef = useRef(createInitialLatticeState());
  const semiconductorLatticeRef = useRef(createInitialSemiconductorLatticeState(25));
  const ptcLatticeRef = useRef(createInitialPtcLatticeState(25));
  const canvasSizeRef = useRef<CanvasSize>({ width: 0, height: 0, dpr: 1 });

  const batteryParams: BatteryCircuitParams = {
    emfV,
    internalOhm,
    rheostatOhm,
    hasProtectionR0,
    switchClosed,
  };

  const stateRef = useRef({
    isDark,
    subMode,
    batteryPreset,
    batteryParams,
    isHoveringSwitch,
    showSwitchHint,
    isDraggingRheostat,
    isHoveringRheostat,
    showRheostatHint,
    recordedPoints,
    showOlsFit,
    componentKind,
    sourceVoltageV,
    ntcTempC,
    showMicroscopic,
  });

  stateRef.current = {
    isDark,
    subMode,
    batteryPreset,
    batteryParams,
    isHoveringSwitch,
    showSwitchHint,
    isDraggingRheostat,
    isHoveringRheostat,
    showRheostatHint,
    recordedPoints,
    showOlsFit,
    componentKind,
    sourceVoltageV,
    ntcTempC,
    showMicroscopic,
  };

  const step = useCallback((dt: number) => {
    const s = stateRef.current;
    if (s.subMode === 'battery') {
      const c = evaluateBatteryCircuit(s.batteryParams);
      if (s.batteryParams.switchClosed && c.currentA > 1e-4) {
        // Drift speed scales smoothly with current I (px/s); stops immediately when K is open
        const speedPx = Math.min(260, 16 + c.currentA * 145);
        electronPhaseRef.current = (electronPhaseRef.current + speedPx * dt) % 10000;
      }
    } else {
      const ev = evaluateComponent(s.componentKind, s.sourceVoltageV, s.ntcTempC);
      if (ev.currentA > 1e-4) {
        const speedPx = Math.min(220, 14 + ev.currentA * 150);
        electronPhaseRef.current = (electronPhaseRef.current + speedPx * dt) % 10000;
      }
      if (s.showMicroscopic) {
        if (s.componentKind === 'ntc') {
          stepSemiconductorLatticeState(
            semiconductorLatticeRef.current,
            dt,
            s.sourceVoltageV,
            s.ntcTempC
          );
        } else if (s.componentKind === 'ptc') {
          stepPtcLatticeState(
            ptcLatticeRef.current,
            dt,
            s.sourceVoltageV,
            s.ntcTempC
          );
        } else {
          stepLatticeState(latticeRef.current, dt, ev.currentA, ev.latticeAgitation);
        }
      }
    }
  }, []);

  const render = useCallback((ctx: CanvasRenderingContext2D, size: CanvasSize) => {
    canvasSizeRef.current = size;
    setMaterialsDpr(size.dpr);
    const s = stateRef.current;

    if (s.subMode === 'battery') {
      renderBatteryLabScene(ctx, size, {
        params: s.batteryParams,
        batteryPreset: s.batteryPreset,
        electronPhase: electronPhaseRef.current,
        switchProgress: switchProgressRef.current,
        isHoveringSwitch: s.isHoveringSwitch,
        showSwitchHint: s.showSwitchHint,
        isDraggingRheostat: s.isDraggingRheostat,
        isHoveringRheostat: s.isHoveringRheostat,
        showRheostatHint: s.showRheostatHint,
        recordedPoints: s.recordedPoints,
        maxRecordedPoints: MAX_LOG_ROWS,
        showOlsFit: s.showOlsFit,
        isDark: s.isDark,
      });
    } else {
      semiconductorLatticeRef.current.activePairs = computeNtcCarrierPairCount(
        s.ntcTempC
      );
      ptcLatticeRef.current.barrierStrength = computePtcBarrierStrength(s.ntcTempC);
      renderCharacteristicScene(ctx, size, {
        component: s.componentKind,
        voltageV: s.sourceVoltageV,
        ntcTempC: s.ntcTempC,
        electronPhase: electronPhaseRef.current,
        showMicroscopic: s.showMicroscopic,
        lattice: latticeRef.current,
        semiconductorLattice: semiconductorLatticeRef.current,
        ptcLattice: ptcLatticeRef.current,
        isDark: s.isDark,
      });
    }
  }, []);

  const updateReadoutDom = useCallback(() => {
    const s = stateRef.current;
    if (s.subMode === 'battery') {
      const c = evaluateBatteryCircuit(s.batteryParams);
      if (readout1Ref.current)
        readout1Ref.current.textContent = `${c.terminalVoltageV.toFixed(3)} V`;
      if (readout2Ref.current)
        readout2Ref.current.textContent = `${c.currentA.toFixed(3)} A`;
      if (readout3Ref.current)
        readout3Ref.current.textContent = c.isShortCircuit
          ? 'Đoản mạch!'
          : `${c.externalOhm.toFixed(1)} Ω`;
    } else {
      const ev = evaluateComponent(s.componentKind, s.sourceVoltageV, s.ntcTempC);
      if (readout1Ref.current)
        readout1Ref.current.textContent = `${ev.voltageV.toFixed(1)} V`;
      if (readout2Ref.current)
        readout2Ref.current.textContent = `${ev.currentA.toFixed(3)} A`;
      if (readout3Ref.current)
        readout3Ref.current.textContent = `${ev.resistanceOhm.toFixed(1)} Ω`;
    }
  }, []);

  const handleReset = useCallback(() => {
    const s = stateRef.current;
    electronPhaseRef.current = 0;
    if (s.subMode === 'battery') {
      setRecordedPoints([]);
      setShowOlsFit(false);
      setRheostatOhm(12);
      setHasProtectionR0(true);
      setSwitchClosed(true);
    } else {
      setSourceVoltageV(6.0);
      setNtcTempC(25);
      latticeRef.current = createInitialLatticeState();
      semiconductorLatticeRef.current = createInitialSemiconductorLatticeState(25);
      ptcLatticeRef.current = createInitialPtcLatticeState(25);
    }
  }, []);

  const { containerRef, canvasRef, playback, camera, clientToWorld, requestRender } = usePhysicsCanvas({
    step,
    render,
    onReset: handleReset,
    onReadoutTick: updateReadoutDom,
    initialPlaying: true,
    speedPresets: CIRCUITS_SPEED_PRESETS,
  });

  // Smoothly pivot the mechanical knife-switch copper blade (~160ms) even if playback is paused
  useEffect(() => {
    const target = switchClosed ? 1 : 0;
    if (Math.abs(switchProgressRef.current - target) < 0.005) {
      switchProgressRef.current = target;
      requestRender();
      return;
    }

    let rafId = 0;
    let lastTs = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.004, (now - lastTs) / 1000));
      lastTs = now;
      const diff = target - switchProgressRef.current;
      const stepAmt = dt * 7.5;
      if (Math.abs(diff) <= stepAmt) {
        switchProgressRef.current = target;
        requestRender();
      } else {
        switchProgressRef.current += Math.sign(diff) * stepAmt;
        requestRender();
        rafId = window.requestAnimationFrame(tick);
      }
    };
    rafId = window.requestAnimationFrame(tick);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [switchClosed, requestRender]);

  useEffect(() => {
    requestRender();
    updateReadoutDom();
  }, [
    requestRender,
    updateReadoutDom,
    isDark,
    subMode,
    batteryPreset,
    emfV,
    internalOhm,
    switchClosed,
    rheostatOhm,
    hasProtectionR0,
    isHoveringSwitch,
    showSwitchHint,
    isDraggingRheostat,
    isHoveringRheostat,
    showRheostatHint,
    recordedPoints,
    showOlsFit,
    componentKind,
    sourceVoltageV,
    ntcTempC,
    showMicroscopic,
  ]);

  const handleSelectBatteryPreset = (preset: BatteryPresetId) => {
    setBatteryPreset(preset);
    if (preset !== 'custom') {
      setEmfV(BATTERY_PRESETS[preset].emfV);
      setInternalOhm(BATTERY_PRESETS[preset].internalOhm);
    }
    setRecordedPoints([]);
    setShowOlsFit(false);
  };

  const handleRecordMeasurement = () => {
    const c = evaluateBatteryCircuit(batteryParams);
    if (c.isShortCircuit) return;
    const noisy = sampleNoisyMeasurement(c.currentA, c.terminalVoltageV);
    const pt: RecordedPoint = {
      id: nextPointIdRef.current++,
      iA: noisy.iA,
      uV: noisy.uV,
    };
    setRecordedPoints((prev) => {
      const next = [...prev, pt];
      return next.length > MAX_LOG_ROWS ? next.slice(next.length - MAX_LOG_ROWS) : next;
    });
  };

  const updateRheostatFromCanvasX = (canvasX: number) => {
    const { xStart, xEnd } = getBatteryLabGeometry(canvasSizeRef.current).rheostatTrack;
    const frac = Math.max(0, Math.min(1, (canvasX - xStart) / Math.max(1, xEnd - xStart)));
    const nextOhm = Math.round(frac * 200) / 2; // crisp 0.5 Ohm steps synced with slider
    setRheostatOhm(nextOhm);
  };

  // Interactive benchtop pointer handlers: click knife switch K OR drag brass rheostat wiper R
  const handleCanvasPointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (subMode !== 'battery') return;
    const { x, y } = clientToWorld(e.clientX, e.clientY);
    const geom = getBatteryLabGeometry(canvasSizeRef.current);

    // 1. Check mechanical knife switch K
    const sw = geom.switchHitRect;
    if (x >= sw.x && x <= sw.x + sw.w && y >= sw.y && y <= sw.y + sw.h) {
      setSwitchClosed((prev) => !prev);
      setShowSwitchHint(false);
      return;
    }

    // 2. Check wire-wound sliding rheostat R brass wiper track
    const rh = geom.rheostatTrack.hitRect;
    if (x >= rh.x && x <= rh.x + rh.w && y >= rh.y && y <= rh.y + rh.h) {
      e.currentTarget.setPointerCapture(e.pointerId);
      setIsDraggingRheostat(true);
      setShowRheostatHint(false);
      updateRheostatFromCanvasX(x);
    }
  };

  const handleCanvasPointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (subMode !== 'battery') return;
    const { x, y } = clientToWorld(e.clientX, e.clientY);

    if (isDraggingRheostat) {
      updateRheostatFromCanvasX(x);
      return;
    }

    const geom = getBatteryLabGeometry(canvasSizeRef.current);
    const sw = geom.switchHitRect;
    const rh = geom.rheostatTrack.hitRect;
    const hitSw = x >= sw.x && x <= sw.x + sw.w && y >= sw.y && y <= sw.y + sw.h;
    const hitRh = !hitSw && x >= rh.x && x <= rh.x + rh.w && y >= rh.y && y <= rh.y + rh.h;

    if (hitSw !== isHoveringSwitch) setIsHoveringSwitch(hitSw);
    if (hitRh !== isHoveringRheostat) setIsHoveringRheostat(hitRh);
  };

  const handleCanvasPointerUp = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (isDraggingRheostat) setIsDraggingRheostat(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const handleCanvasPointerLeave = () => {
    if (isHoveringSwitch) setIsHoveringSwitch(false);
    if (isHoveringRheostat) setIsHoveringRheostat(false);
  };

  const currentCircuit = evaluateBatteryCircuit(batteryParams);
  const canFitOls = recordedPoints.length >= 2;

  const readoutItems =
    subMode === 'battery'
      ? [
          { key: 'U', color: 'var(--phys-blue)' },
          { key: 'I', color: 'var(--phys-green)' },
          {
            key: currentCircuit.isShortCircuit ? 'Cảnh báo' : 'R ngoài',
            color: currentCircuit.isShortCircuit ? 'var(--phys-red)' : 'var(--ink-muted)',
          },
        ]
      : [
          { key: 'U', color: 'var(--phys-blue)' },
          { key: 'I', color: 'var(--phys-green)' },
          { key: 'R', color: 'var(--phys-amber)' },
        ];

  const readoutRefs = [readout1Ref, readout2Ref, readout3Ref];

  const canvasCursorClass =
    subMode !== 'battery'
      ? ''
      : isDraggingRheostat
        ? 'cursor-grabbing'
        : isHoveringRheostat
          ? 'cursor-ew-resize'
          : isHoveringSwitch
            ? 'cursor-pointer'
            : '';

  return (
    <div className="flex-1 min-h-0 min-w-0 flex overflow-hidden">
      {/* Main Interactive Canvas Stage */}
      <div
        ref={containerRef}
        data-testid="circuits-stage"
        className="flex-1 min-h-0 min-w-0 relative bg-[var(--bg-canvas)] overflow-hidden"
      >
        <canvas
          ref={canvasRef}
          data-testid="circuits-canvas"
          onPointerDown={handleCanvasPointerDown}
          onPointerMove={handleCanvasPointerMove}
          onPointerUp={handleCanvasPointerUp}
          onPointerCancel={handleCanvasPointerUp}
          onPointerLeave={handleCanvasPointerLeave}
          className={`block w-full h-full touch-none ${canvasCursorClass}`}
        />

        {/* Top-left compact floating live readout strip */}
        <div
          aria-label="Thông số tức thời"
          className={`absolute top-3 left-4 flex items-center gap-3.5 px-3 py-1.5 bg-[var(--bg-panel)]/95 border rounded-[3px] pointer-events-none ${
            subMode === 'battery' && currentCircuit.isShortCircuit
              ? 'border-[var(--phys-red)]'
              : 'border-[var(--hairline-strong)]'
          }`}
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
                className={`font-mono-tabular text-[12px] font-medium whitespace-nowrap ${
                  idx === 2 && subMode === 'battery' && currentCircuit.isShortCircuit
                    ? 'text-[var(--phys-red)] font-semibold'
                    : 'text-[var(--ink-primary)]'
                }`}
              >
                —
              </span>
            </div>
          ))}
        </div>

        {/* Bottom-left compact camera zoom controls */}
        <div className="absolute bottom-3.5 left-4 z-10">
          <ZoomControls camera={camera} />
        </div>

        {/* Bottom-center compact floating playback bar */}
        <div className="absolute bottom-3.5 left-1/2 -translate-x-1/2 z-10">
          <PlaybackBar playback={playback} />
        </div>
      </div>

      {/* Compact Collapsible Right Control Panel (268px -> 0px) */}
      <ControlPanel isOpen={isPanelOpen}>
        {/* Top 2-Segment Sub-Mode Switcher */}
        <div
          role="tablist"
          aria-label="Chế độ mạch điện"
          className="flex items-center gap-0.5 p-0.5 bg-[var(--tab-rail)] border border-[var(--hairline)] rounded-[3px] shrink-0"
        >
          <button
            type="button"
            role="tab"
            aria-selected={subMode === 'battery'}
            onClick={() => setSubMode('battery')}
            className={`h-7 flex-[0.95] px-1 text-[11px] font-medium rounded-[2px] whitespace-nowrap transition-colors cursor-pointer ${
              subMode === 'battery'
                ? 'bg-[var(--tab-active-bg)] text-[var(--ink-primary)] font-semibold border border-[var(--tab-active-border)] shadow-xs'
                : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)] border border-transparent'
            }`}
          >
            Đo Pin (E, r)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subMode === 'characteristic'}
            onClick={() => setSubMode('characteristic')}
            className={`h-7 flex-[1.05] px-1 text-[11px] font-medium rounded-[2px] whitespace-nowrap transition-colors cursor-pointer ${
              subMode === 'characteristic'
                ? 'bg-[var(--tab-active-bg)] text-[var(--ink-primary)] font-semibold border border-[var(--tab-active-border)] shadow-xs'
                : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)] border border-transparent'
            }`}
          >
            Đặc tuyến I-U & Vi mô
          </button>
        </div>

        {subMode === 'battery' ? (
          <>
            {/* Battery Selector: Pin mới / Pin cũ / Tự chỉnh */}
            <div className="flex flex-col gap-1">
              <span className="text-[11px] font-semibold text-[var(--ink-muted)]">
                Nguồn điện
              </span>
              <div className="grid grid-cols-3 gap-1">
                {(
                  [
                    { id: 'new', label: 'Pin mới' },
                    { id: 'old', label: 'Pin cũ' },
                    { id: 'custom', label: 'Tự chỉnh' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectBatteryPreset(item.id)}
                    className={`h-7 px-1 text-[11px] font-medium rounded-[3px] border whitespace-nowrap transition-colors cursor-pointer ${
                      batteryPreset === item.id
                        ? 'bg-[var(--phys-blue)] text-white border-[var(--phys-blue)]'
                        : 'bg-[var(--bg-panel)] text-[var(--ink-primary)] border-[var(--hairline-strong)] hover:bg-[var(--bg-subtle)]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {batteryPreset === 'custom' && (
              <div className="flex flex-col gap-2">
                <Slider
                  label="Suất điện động E"
                  value={emfV}
                  min={1.0}
                  max={9.0}
                  step={0.1}
                  unit="V"
                  formatValue={(v) => v.toFixed(1)}
                  onChange={setEmfV}
                />
                <Slider
                  label="Điện trở trong r"
                  value={internalOhm}
                  min={0.2}
                  max={6.0}
                  step={0.1}
                  unit="Ω"
                  formatValue={(v) => v.toFixed(1)}
                  onChange={setInternalOhm}
                />
              </div>
            )}

            {/* Switch K + Rheostat R + Protection R0 */}
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => {
                  setSwitchClosed((prev) => !prev);
                  setShowSwitchHint(false);
                }}
                className={`h-7 w-full px-2.5 flex items-center justify-between text-[11.5px] font-medium rounded-[3px] border transition-colors cursor-pointer ${
                  switchClosed
                    ? 'bg-[var(--bg-panel)] text-[var(--phys-green)] border-[var(--phys-green)]'
                    : 'bg-[var(--bg-subtle)] text-[var(--phys-red)] border-[var(--hairline-strong)]'
                }`}
              >
                <span className="flex items-center gap-1.5">
                  <Power className="w-3.5 h-3.5" strokeWidth={1.75} />
                  <span>Khóa K</span>
                </span>
                <span className="font-mono-tabular text-[11px] font-semibold">
                  {switchClosed ? 'ĐÓNG' : 'MỞ'}
                </span>
              </button>

              <Slider
                label="Biến trở R"
                value={rheostatOhm}
                min={0}
                max={100}
                step={0.5}
                unit="Ω"
                formatValue={(v) => v.toFixed(1)}
                onChange={(val) => {
                  setRheostatOhm(val);
                  setShowRheostatHint(false);
                }}
              />

              <Toggle
                label="Điện trở bảo vệ R₀"
                checked={hasProtectionR0}
                onChange={setHasProtectionR0}
              />
            </div>

            <div className="h-px bg-[var(--hairline)] shrink-0" />

            {/* Record Data + Clear Log */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={currentCircuit.isShortCircuit}
                onClick={handleRecordMeasurement}
                className="flex-1 h-8 px-2.5 flex items-center justify-center gap-1.5 text-[12px] font-medium rounded-[3px] bg-[var(--phys-blue)] text-white hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed transition-opacity cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" strokeWidth={2} />
                <span>Ghi số liệu</span>
              </button>
              <button
                type="button"
                disabled={recordedPoints.length === 0}
                onClick={() => {
                  setRecordedPoints([]);
                  setShowOlsFit(false);
                }}
                aria-label="Xoá bảng số liệu"
                className="h-8 px-2 flex items-center justify-center rounded-[3px] border border-[var(--hairline-strong)] bg-[var(--bg-panel)] text-[var(--ink-muted)] hover:text-[var(--phys-red)] hover:bg-[var(--bg-subtle)] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
              </button>
            </div>

            {/* Compact 5-Row Mini Log Table */}
            <div className="border border-[var(--hairline-strong)] rounded-[3px] bg-[var(--bg-canvas)] overflow-hidden shrink-0">
              <div className="grid grid-cols-[24px_1fr_1fr] px-2 py-1 text-[10.5px] font-semibold text-[var(--ink-muted)] bg-[var(--bg-subtle)] border-b border-[var(--hairline)]">
                <span>#</span>
                <span className="text-right">I (A)</span>
                <span className="text-right">U (V)</span>
              </div>
              <div className="divide-y divide-[var(--hairline)]">
                {Array.from({ length: MAX_LOG_ROWS }).map((_, idx) => {
                  const pt = recordedPoints[idx];
                  return (
                    <div
                      key={idx}
                      className="grid grid-cols-[24px_1fr_1fr] px-2 h-[20px] items-center font-mono-tabular text-[11px]"
                    >
                      <span className="text-[var(--ink-muted)]">{idx + 1}</span>
                      <span className="text-right text-[var(--ink-primary)]">
                        {pt ? pt.iA.toFixed(3) : '—'}
                      </span>
                      <span className="text-right text-[var(--ink-primary)]">
                        {pt ? pt.uV.toFixed(3) : '—'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* OLS Linear Regression Toggle */}
            <button
              type="button"
              role="switch"
              aria-checked={showOlsFit && canFitOls}
              disabled={!canFitOls}
              onClick={() => setShowOlsFit((v) => !v)}
              className="w-full h-8 px-2 -mx-2 flex items-center justify-between gap-2 text-left rounded-lg hover:bg-[var(--bg-subtle)] disabled:opacity-45 disabled:cursor-not-allowed transition-all duration-150 active:scale-[0.985] cursor-pointer"
            >
              <span className="text-[12px] font-medium text-[var(--ink-primary)] leading-tight truncate">
                Vẽ đường khớp & Tính E, r
              </span>
              <span
                aria-hidden="true"
                style={
                  showOlsFit && canFitOls
                    ? { backgroundColor: 'var(--phys-red)', borderColor: 'var(--phys-red)' }
                    : undefined
                }
                className={`relative w-8 h-[18px] shrink-0 rounded-full border transition-colors duration-150 ${
                  showOlsFit && canFitOls
                    ? ''
                    : 'bg-[var(--bg-app)] border-[var(--hairline-strong)]'
                }`}
              >
                <span
                  className={`absolute top-[2px] left-[2px] w-3 h-3 rounded-full bg-white shadow-xs transition-transform duration-150 ease-[var(--ease-out-expo)] ${
                    showOlsFit && canFitOls ? 'translate-x-[14px]' : 'translate-x-0'
                  }`}
                />
              </span>
            </button>
          </>
        ) : (
          <>
            {/* Component Selector */}
            <div className="flex flex-col gap-1.5 pt-0.5">
              <span className="text-[11px] font-semibold text-[var(--ink-muted)]">
                Linh kiện
              </span>
              <div className="grid grid-cols-2 gap-1">
                {(
                  [
                    { id: 'resistor', label: 'Điện trở' },
                    { id: 'bulb', label: 'Đèn sợi đốt' },
                    { id: 'ntc', label: 'NTC' },
                    { id: 'ptc', label: 'PTC' },
                  ] as const
                ).map((comp) => (
                  <button
                    key={comp.id}
                    type="button"
                    onClick={() => setComponentKind(comp.id)}
                    className={`h-7 px-2 text-center text-[11.5px] font-medium rounded-[3px] border whitespace-nowrap transition-colors cursor-pointer ${
                      componentKind === comp.id
                        ? 'bg-[var(--phys-blue)] text-white border-[var(--phys-blue)]'
                        : 'bg-[var(--bg-panel)] text-[var(--ink-primary)] border-[var(--hairline-strong)] hover:bg-[var(--bg-subtle)]'
                    }`}
                  >
                    {comp.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-2.5 pt-0.5">
              <Slider
                label="Hiệu điện thế U"
                value={sourceVoltageV}
                min={0}
                max={12}
                step={0.2}
                unit="V"
                formatValue={(v) => v.toFixed(1)}
                onChange={setSourceVoltageV}
              />

              {(componentKind === 'ntc' || componentKind === 'ptc') && (
                <Slider
                  label="Nhiệt độ t"
                  value={ntcTempC}
                  min={5}
                  max={80}
                  step={1}
                  unit="°C"
                  formatValue={(v) => v.toFixed(0)}
                  onChange={setNtcTempC}
                />
              )}
            </div>

            <div className="h-px bg-[var(--hairline)] shrink-0" />

            <div className="flex flex-col gap-0.5">
              <span className="text-[11px] font-semibold text-[var(--ink-muted)] mb-1">
                Hiển thị
              </span>
              <Toggle
                label="Mạng tinh thể vi mô"
                checked={showMicroscopic}
                accentColor="var(--phys-blue)"
                onChange={setShowMicroscopic}
              />
            </div>
          </>
        )}
      </ControlPanel>
    </div>
  );
}
