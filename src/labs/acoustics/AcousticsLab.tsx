import { useCallback, useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { ControlPanel } from '../../components/ControlPanel';
import { PlaybackBar } from '../../components/PlaybackBar';
import { Slider } from '../../components/Slider';
import { Toggle } from '../../components/Toggle';
import { ZoomControls } from '../../components/ZoomControls';
import { useTheme } from '../../contexts/ThemeContext';
import { usePhysicsCanvas } from '../../hooks/usePhysicsCanvas';

const ACOUSTICS_SPEED_PRESETS = [0.25, 0.5, 1];
import { useWebAudio } from '../../hooks/useWebAudio';
import {
  computeMeasuredSpeed,
  evaluateTubeAcoustics,
  SEC_PER_DIV_MS_OPTIONS,
  TUBE_LENGTH_MM,
  TUNING_FORK_NOTES,
  VOLTS_PER_DIV_OPTIONS,
  type TuningForkNote,
} from '../../physics/acoustics.physics';
import type { CanvasSize } from '../../types/lab.types';
import {
  getOscilloscopeForkHitRect,
  renderOscilloscopeScene,
} from './oscilloscope.renderer';
import {
  getTubeHitGeometry,
  renderResonanceTubeScene,
} from './resonanceTube.renderer';

type AcousticsSubMode = 'oscilloscope' | 'sound-speed';

interface AcousticsLabProps {
  isPanelOpen: boolean;
}

const NOTE_VIETNAMESE_LABELS: Record<TuningForkNote['note'], string> = {
  C: 'Đô',
  D: 'Rê',
  E: 'Mi',
  F: 'Pha',
  G: 'Son',
  A: 'La',
  B: 'Si',
};

export function AcousticsLab({ isPanelOpen }: AcousticsLabProps) {
  const { isDark } = useTheme();
  const [subMode, setSubMode] = useState<AcousticsSubMode>('oscilloscope');

  // Mode 1: Oscilloscope + Tuning Forks
  const [oscFreq, setOscFreq] = useState(440);
  const [activeNote, setActiveNote] = useState<TuningForkNote['note'] | null>('A');
  const [secPerDivMs, setSecPerDivMs] = useState<number>(0.5);
  const [voltsPerDiv, setVoltsPerDiv] = useState<number>(1);
  const [showTruth, setShowTruth] = useState(false);

  // Mode 2: Resonance Air-Column Tube (660 mm)
  const [tubeFreq, setTubeFreq] = useState(500);
  const [pistonMm, setPistonMm] = useState(110);
  const [showStandingWave, setShowStandingWave] = useState(false);
  const [recordedL1Mm, setRecordedL1Mm] = useState<number | null>(null);
  const [recordedL2Mm, setRecordedL2Mm] = useState<number | null>(null);

  // Canvas pointer interaction states
  const [isDraggingPiston, setIsDraggingPiston] = useState(false);
  const [canvasCursor, setCanvasCursor] = useState<
    'default' | 'pointer' | 'grab' | 'grabbing'
  >('default');

  const audio = useWebAudio();

  // Direct DOM refs for floating top-left readout
  const readout1Ref = useRef<HTMLSpanElement | null>(null);
  const readout2Ref = useRef<HTMLSpanElement | null>(null);
  const readout3Ref = useRef<HTMLSpanElement | null>(null);

  // Mutable refs for 60fps decoupled loop
  const timeRef = useRef(0);
  const strikeEnergyRef = useRef(0);
  const isHoveringForkRef = useRef(false);
  const hasStruckForkRef = useRef(false);
  const isHoveringPistonRef = useRef(false);
  const hasDraggedPistonRef = useRef(false);
  const analyserBufRef = useRef<Float32Array<ArrayBuffer>>(
    new Float32Array(new ArrayBuffer(8192 * 4))
  );
  const freqChangedAtRef = useRef(0);
  const canvasSizeRef = useRef<CanvasSize>({ width: 0, height: 0, dpr: 1 });

  const stateRef = useRef({
    isDark,
    subMode,
    oscFreq,
    activeNote,
    secPerDivMs,
    voltsPerDiv,
    showTruth,
    tubeFreq,
    pistonMm,
    showStandingWave,
    recordedL1Mm,
    recordedL2Mm,
    isDraggingPiston,
    isAudioActive: audio.isAudioEnabled && !audio.isMuted,
  });
  stateRef.current = {
    isDark,
    subMode,
    oscFreq,
    activeNote,
    secPerDivMs,
    voltsPerDiv,
    showTruth,
    tubeFreq,
    pistonMm,
    showStandingWave,
    recordedL1Mm,
    recordedL2Mm,
    isDraggingPiston,
    isAudioActive: audio.isAudioEnabled && !audio.isMuted,
  };

  // Sync smooth Web Audio frequency & gain whenever sliders or sub-mode change
  useEffect(() => {
    if (!audio.isAudioEnabled) return;
    if (subMode === 'oscilloscope') {
      audio.setFrequency(oscFreq);
      audio.setGain(0.13);
    } else {
      const tube = evaluateTubeAcoustics(pistonMm, tubeFreq);
      audio.setFrequency(tubeFreq);
      audio.setGain(tube.audioGain);
    }
  }, [
    audio.isAudioEnabled,
    audio.setFrequency,
    audio.setGain,
    subMode,
    oscFreq,
    tubeFreq,
    pistonMm,
  ]);

  const step = useCallback((dt: number) => {
    timeRef.current += dt;
    if (strikeEnergyRef.current > 0) {
      strikeEnergyRef.current = Math.max(
        0,
        strikeEnergyRef.current * Math.exp(-dt * 1.4)
      );
      if (strikeEnergyRef.current < 0.005) strikeEnergyRef.current = 0;
    }
  }, []);

  const render = useCallback(
    (ctx: CanvasRenderingContext2D, size: CanvasSize) => {
      canvasSizeRef.current = size;
      const s = stateRef.current;

      if (s.subMode === 'oscilloscope') {
        const live = audio.readTimeDomainSamples(analyserBufRef.current);
        // Use exact triggered analytical wave immediately after a note/frequency switch while
        // the Web Audio analyser window settles (~240 ms) so the CRT trace snaps on frame 0.
        const analyserSettled = performance.now() - freqChangedAtRef.current > 240;
        renderOscilloscopeScene(ctx, size, {
          t: timeRef.current,
          frequencyHz: s.oscFreq,
          activeNoteLabel: s.activeNote
            ? `${NOTE_VIETNAMESE_LABELS[s.activeNote]} (${s.activeNote})`
            : null,
          secPerDivMs: s.secPerDivMs,
          voltsPerDiv: s.voltsPerDiv,
          showTruth: s.showTruth,
          strikeEnergy: strikeEnergyRef.current,
          isAudioActive: s.isAudioActive,
          isHoveringFork: isHoveringForkRef.current,
          showForkHint: !hasStruckForkRef.current,
          liveSamples:
            live.hasLiveSignal && analyserSettled ? analyserBufRef.current : null,
          liveSampleRate: live.sampleRate,
          liveSignalScaleVolts: 1,
          isDark: s.isDark,
        });
      } else {
        renderResonanceTubeScene(ctx, size, {
          t: timeRef.current,
          frequencyHz: s.tubeFreq,
          pistonMm: s.pistonMm,
          showStandingWave: s.showStandingWave,
          recordedL1Mm: s.recordedL1Mm,
          recordedL2Mm: s.recordedL2Mm,
          isHoveringPiston: isHoveringPistonRef.current,
          isDraggingPiston: s.isDraggingPiston,
          showPistonHint: !hasDraggedPistonRef.current,
          isAudioActive: s.isAudioActive,
          isDark: s.isDark,
        });
      }
    },
    [audio.readTimeDomainSamples]
  );

  const updateReadoutDom = useCallback(() => {
    const s = stateRef.current;
    if (s.subMode === 'oscilloscope') {
      const periodMs = 1000 / Math.max(1, s.oscFreq);
      if (readout1Ref.current)
        readout1Ref.current.textContent = `${s.secPerDivMs} ms/ô`;
      if (readout2Ref.current)
        readout2Ref.current.textContent = s.showTruth
          ? `${periodMs.toFixed(2)} ms`
          : '—';
      if (readout3Ref.current)
        readout3Ref.current.textContent = s.showTruth ? `${s.oscFreq} Hz` : '—';
    } else {
      const tube = evaluateTubeAcoustics(s.pistonMm, s.tubeFreq);
      if (readout1Ref.current)
        readout1Ref.current.textContent = `${s.tubeFreq} Hz`;
      if (readout2Ref.current)
        readout2Ref.current.textContent = `${s.pistonMm} mm`;
      if (readout3Ref.current)
        readout3Ref.current.textContent = `${tube.decibelLevel.toFixed(1)} dB`;
    }
  }, []);

  const handleReset = useCallback(() => {
    timeRef.current = 0;
    strikeEnergyRef.current = 0;
    if (stateRef.current.subMode === 'sound-speed') {
      setPistonMm(110);
      setRecordedL1Mm(null);
      setRecordedL2Mm(null);
    }
  }, []);

  const { containerRef, canvasRef, playback, camera, clientToWorld, requestRender } = usePhysicsCanvas({
    step,
    render,
    onReset: handleReset,
    onReadoutTick: updateReadoutDom,
    initialPlaying: true,
    speedPresets: ACOUSTICS_SPEED_PRESETS,
  });

  useEffect(() => {
    requestRender();
    updateReadoutDom();
  }, [
    requestRender,
    updateReadoutDom,
    subMode,
    oscFreq,
    activeNote,
    secPerDivMs,
    voltsPerDiv,
    showTruth,
    tubeFreq,
    pistonMm,
    showStandingWave,
    recordedL1Mm,
    recordedL2Mm,
    isDraggingPiston,
    audio.isAudioEnabled,
    audio.isMuted,
    isDark,
  ]);

  const handleSelectNote = (item: TuningForkNote) => {
    setActiveNote(item.note);
    setOscFreq(item.frequencyHz);
    stateRef.current.activeNote = item.note;
    stateRef.current.oscFreq = item.frequencyHz;
    freqChangedAtRef.current = performance.now();
    strikeEnergyRef.current = 0.85;
    hasStruckForkRef.current = true;
    if (audio.isAudioEnabled && !audio.isMuted) {
      audio.triggerForkStrike(item.frequencyHz, 0.24, 0.13);
    }
    requestRender();
    updateReadoutDom();
  };

  const handleStrikeFork = () => {
    strikeEnergyRef.current = 1.0;
    hasStruckForkRef.current = true;
    audio.triggerForkStrike(oscFreq, 0.25, 0.13);
    requestRender();
  };

  const handleToggleAudioPower = () => {
    if (audio.isAudioEnabled) {
      audio.disableAudio();
    } else if (subMode === 'oscilloscope') {
      strikeEnergyRef.current = 0.85;
      audio.enableAudio(oscFreq, 0.13);
    } else {
      const tube = evaluateTubeAcoustics(pistonMm, tubeFreq);
      audio.enableAudio(tubeFreq, tube.audioGain);
    }
  };

  const handleReadoutMuteClick = () => {
    if (!audio.isAudioEnabled) {
      handleToggleAudioPower();
    } else {
      audio.toggleMute();
    }
  };

  // Direct pointer interaction: click tuning fork (Mode 1) OR drag piston vertically (Mode 2)
  const handleCanvasPointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const { x, y } = clientToWorld(e.clientX, e.clientY);

    if (subMode === 'oscilloscope') {
      const forkRect = getOscilloscopeForkHitRect(canvasSizeRef.current);
      if (
        x >= forkRect.x &&
        x <= forkRect.x + forkRect.w &&
        y >= forkRect.y &&
        y <= forkRect.y + forkRect.h
      ) {
        handleStrikeFork();
      }
      return;
    }

    const geom = getTubeHitGeometry(canvasSizeRef.current);
    if (
      x >= geom.tubeLeft - 32 &&
      x <= geom.tubeRight + 78 &&
      y >= geom.tubeTopY - 36 &&
      y <= geom.tubeBottomY + 12
    ) {
      e.currentTarget.setPointerCapture(e.pointerId);
      setIsDraggingPiston(true);
      hasDraggedPistonRef.current = true;
      isHoveringPistonRef.current = true;
      setCanvasCursor('grabbing');
      setPistonMm(geom.yToMm(y));
    }
  };

  const handleCanvasPointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const { x, y } = clientToWorld(e.clientX, e.clientY);

    if (subMode === 'oscilloscope') {
      const forkRect = getOscilloscopeForkHitRect(canvasSizeRef.current);
      const hitFork =
        x >= forkRect.x &&
        x <= forkRect.x + forkRect.w &&
        y >= forkRect.y &&
        y <= forkRect.y + forkRect.h;
      if (hitFork !== isHoveringForkRef.current) {
        isHoveringForkRef.current = hitFork;
        setCanvasCursor(hitFork ? 'pointer' : 'default');
        requestRender();
      }
      return;
    }

    const geom = getTubeHitGeometry(canvasSizeRef.current);
    if (isDraggingPiston) {
      setPistonMm(geom.yToMm(y));
      return;
    }

    const overTube =
      x >= geom.tubeLeft - 24 &&
      x <= geom.tubeRight + 74 &&
      y >= geom.tubeTopY - 24 &&
      y <= geom.tubeBottomY + 10;
    if (overTube !== isHoveringPistonRef.current) {
      isHoveringPistonRef.current = overTube;
      setCanvasCursor(overTube ? 'grab' : 'default');
      requestRender();
    }
  };

  const handleCanvasPointerUp = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!isDraggingPiston) return;
    setIsDraggingPiston(false);
    setCanvasCursor(isHoveringPistonRef.current ? 'grab' : 'default');
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const handleCanvasPointerLeave = () => {
    if (isDraggingPiston) return;
    if (isHoveringForkRef.current || isHoveringPistonRef.current) {
      isHoveringForkRef.current = false;
      isHoveringPistonRef.current = false;
      setCanvasCursor('default');
      requestRender();
    }
  };

  const measurement =
    recordedL1Mm !== null && recordedL2Mm !== null
      ? computeMeasuredSpeed(recordedL1Mm, recordedL2Mm, tubeFreq)
      : null;

  const readoutItems =
    subMode === 'oscilloscope'
      ? [
          { key: 'SEC/DIV', color: 'var(--ink-muted)' },
          { key: 'T', color: 'var(--phys-amber)' },
          { key: 'f', color: 'var(--phys-green)' },
        ]
      : [
          { key: 'f', color: 'var(--phys-blue)' },
          { key: 'l', color: 'var(--ink-primary)' },
          { key: 'Mức âm', color: 'var(--phys-red)' },
        ];

  const readoutRefs = [readout1Ref, readout2Ref, readout3Ref];
  const isSoundPlayingNow = audio.isAudioEnabled && !audio.isMuted;

  const cursorClass =
    canvasCursor === 'grabbing'
      ? 'cursor-grabbing'
      : canvasCursor === 'grab'
        ? 'cursor-grab'
        : canvasCursor === 'pointer'
          ? 'cursor-pointer'
          : 'cursor-default';

  return (
    <div className="flex-1 min-h-0 min-w-0 flex overflow-hidden">
      {/* Main Interactive Canvas Stage */}
      <div
        ref={containerRef}
        data-testid="acoustics-stage"
        className="flex-1 min-h-0 min-w-0 relative bg-[var(--bg-canvas)] overflow-hidden"
      >
        <canvas
          ref={canvasRef}
          data-testid="acoustics-canvas"
          onPointerDown={handleCanvasPointerDown}
          onPointerMove={handleCanvasPointerMove}
          onPointerUp={handleCanvasPointerUp}
          onPointerCancel={handleCanvasPointerUp}
          onPointerLeave={handleCanvasPointerLeave}
          className={`block w-full h-full touch-none ${cursorClass}`}
        />

        {/* Top-left compact floating readout bar with instant Mute/Unmute icon button */}
        <div
          aria-label="Thông số tức thời"
          className="absolute top-3 left-4 flex items-center gap-3 px-2.5 py-1 bg-[var(--bg-panel)]/95 border border-[var(--hairline-strong)] rounded-[3px]"
        >
          <button
            type="button"
            onClick={handleReadoutMuteClick}
            aria-label={isSoundPlayingNow ? 'Tắt tiếng' : 'Bật âm thanh'}
            aria-pressed={isSoundPlayingNow}
            className={`w-7 h-7 flex items-center justify-center rounded-[2px] border transition-colors cursor-pointer ${
              isSoundPlayingNow
                ? 'bg-[var(--phys-green)] text-white border-[var(--phys-green)]'
                : 'bg-[var(--bg-subtle)] text-[var(--ink-muted)] border-[var(--hairline)] hover:text-[var(--ink-primary)]'
            }`}
          >
            {isSoundPlayingNow ? (
              <Volume2 className="w-3.5 h-3.5" strokeWidth={1.75} />
            ) : (
              <VolumeX className="w-3.5 h-3.5" strokeWidth={1.75} />
            )}
          </button>

          <div className="h-4 w-px bg-[var(--hairline)]" aria-hidden="true" />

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
                className="font-mono-tabular text-[12px] font-medium text-[var(--ink-primary)] whitespace-nowrap min-w-[46px]"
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

      {/* Compact Collapsible Right Control Panel (276px -> 0px) */}
      <ControlPanel isOpen={isPanelOpen}>
        {/* 2-Segment Sub-Mode Switcher */}
        <div
          role="tablist"
          aria-label="Chế độ âm học"
          className="grid grid-cols-2 gap-0.5 p-0.5 bg-[var(--tab-rail)] border border-[var(--hairline)] rounded-[3px] shrink-0"
        >
          <button
            type="button"
            role="tab"
            aria-selected={subMode === 'oscilloscope'}
            onClick={() => {
              setSubMode('oscilloscope');
              setCanvasCursor('default');
            }}
            className={`h-7 px-1 text-[11.5px] font-medium rounded-[2px] whitespace-nowrap transition-colors cursor-pointer ${
              subMode === 'oscilloscope'
                ? 'bg-[var(--tab-active-bg)] text-[var(--ink-primary)] font-semibold border border-[var(--tab-active-border)] shadow-xs'
                : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)] border border-transparent'
            }`}
          >
            Dao động kí
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subMode === 'sound-speed'}
            onClick={() => {
              setSubMode('sound-speed');
              setCanvasCursor('default');
            }}
            className={`h-7 px-1 text-[11.5px] font-medium rounded-[2px] whitespace-nowrap transition-colors cursor-pointer ${
              subMode === 'sound-speed'
                ? 'bg-[var(--tab-active-bg)] text-[var(--ink-primary)] font-semibold border border-[var(--tab-active-border)] shadow-xs'
                : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)] border border-transparent'
            }`}
          >
            Đo tốc độ âm
          </button>
        </div>

        {subMode === 'oscilloscope' ? (
          <>
            {/* Audio enable + Strike tuning fork buttons */}
            <div className="grid grid-cols-2 gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleToggleAudioPower}
                className={`h-8 px-2 text-[12px] font-medium rounded-[3px] border whitespace-nowrap transition-colors cursor-pointer ${
                  isSoundPlayingNow
                    ? 'bg-[var(--btn-dark-bg)] text-[var(--btn-dark-text)] border-[var(--btn-dark-bg)] font-semibold'
                    : 'bg-[var(--bg-subtle)] text-[var(--ink-primary)] border-[var(--hairline-strong)] hover:bg-[var(--bg-app)]'
                }`}
              >
                {isSoundPlayingNow ? 'Tắt âm thanh' : 'Bật âm thanh'}
              </button>
              <button
                type="button"
                onClick={handleStrikeFork}
                className="h-8 px-2 text-[12px] font-medium rounded-[3px] bg-[var(--phys-blue)] text-white border border-[var(--phys-blue)] whitespace-nowrap transition-colors cursor-pointer hover:opacity-90"
              >
                Gõ âm thoa
              </button>
            </div>

            {/* 7-Note Standard Tuning Fork Selector (Vietnamese note + Hz) */}
            <div className="flex flex-col gap-1 shrink-0">
              <span className="text-[11px] font-semibold text-[var(--ink-muted)]">
                Âm thoa chuẩn
              </span>
              <div
                role="group"
                aria-label="Chọn nốt âm thoa"
                className="grid grid-cols-4 gap-1"
              >
                {TUNING_FORK_NOTES.map((item) => {
                  const selected = activeNote === item.note;
                  const label = `${NOTE_VIETNAMESE_LABELS[item.note]} ${item.frequencyHz}`;
                  return (
                    <button
                      key={item.note}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => handleSelectNote(item)}
                      className={`h-7 px-0.5 text-[10.5px] font-medium rounded-[3px] border whitespace-nowrap transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[var(--btn-dark-bg)] text-[var(--btn-dark-text)] border-[var(--btn-dark-bg)] font-semibold'
                          : 'bg-[var(--bg-subtle)] text-[var(--ink-primary)] border-[var(--hairline-strong)] hover:bg-[var(--bg-app)]'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            <Slider
              label="Tự chỉnh f"
              value={oscFreq}
              min={100}
              max={1000}
              step={1}
              unit={showTruth ? 'Hz' : ''}
              formatValue={(v) => (showTruth ? `${v.toFixed(0)}` : '—')}
              onChange={(val) => {
                setActiveNote(null);
                setOscFreq(val);
                stateRef.current.activeNote = null;
                stateRef.current.oscFreq = val;
                freqChangedAtRef.current = performance.now();
                requestRender();
                updateReadoutDom();
              }}
            />

            <div className="h-px bg-[var(--hairline)] shrink-0" />

            {/* Oscilloscope SEC/DIV stepped selector */}
            <div className="flex flex-col gap-1 shrink-0">
              <div className="flex items-baseline justify-between">
                <span className="text-[11.5px] font-medium text-[var(--ink-primary)]">
                  SEC/DIV
                </span>
                <span className="font-mono-tabular text-[11px] text-[var(--ink-muted)]">
                  ms/ô
                </span>
              </div>
              <div
                role="radiogroup"
                aria-label="SEC/DIV"
                className="grid grid-cols-5 gap-1"
              >
                {SEC_PER_DIV_MS_OPTIONS.map((val) => {
                  const active = secPerDivMs === val;
                  return (
                    <button
                      key={val}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setSecPerDivMs(val)}
                      className={`h-7 font-mono-tabular text-[11px] font-medium rounded-[3px] border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[var(--phys-green)] text-white border-[var(--phys-green)]'
                          : 'bg-[var(--bg-subtle)] text-[var(--ink-primary)] border-[var(--hairline-strong)] hover:bg-[var(--bg-app)]'
                      }`}
                    >
                      {val}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Oscilloscope VOLTS/DIV stepped selector */}
            <div className="flex flex-col gap-1 shrink-0">
              <div className="flex items-baseline justify-between">
                <span className="text-[11.5px] font-medium text-[var(--ink-primary)]">
                  VOLTS/DIV
                </span>
                <span className="font-mono-tabular text-[11px] text-[var(--ink-muted)]">
                  V/ô
                </span>
              </div>
              <div
                role="radiogroup"
                aria-label="VOLTS/DIV"
                className="grid grid-cols-4 gap-1"
              >
                {VOLTS_PER_DIV_OPTIONS.map((val) => {
                  const active = voltsPerDiv === val;
                  return (
                    <button
                      key={val}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setVoltsPerDiv(val)}
                      className={`h-7 font-mono-tabular text-[11px] font-medium rounded-[3px] border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[var(--phys-green)] text-white border-[var(--phys-green)]'
                          : 'bg-[var(--bg-subtle)] text-[var(--ink-primary)] border-[var(--hairline-strong)] hover:bg-[var(--bg-app)]'
                      }`}
                    >
                      {val}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="h-px bg-[var(--hairline)] shrink-0" />

            <Toggle
              label="Hiện T & f thật"
              checked={showTruth}
              accentColor="var(--phys-amber)"
              onChange={setShowTruth}
            />
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={handleToggleAudioPower}
              className={`h-8 w-full px-2 text-[12px] font-medium rounded-[3px] border whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
                isSoundPlayingNow
                  ? 'bg-[var(--btn-dark-bg)] text-[var(--btn-dark-text)] border-[var(--btn-dark-bg)] font-semibold'
                  : 'bg-[var(--phys-blue)] text-white border-[var(--phys-blue)]'
              }`}
            >
              {isSoundPlayingNow ? 'Tắt âm thanh' : 'Bật âm thanh'}
            </button>

            <div className="flex flex-col gap-2">
              <Slider
                label="Tần số loa f"
                value={tubeFreq}
                min={400}
                max={800}
                step={10}
                unit="Hz"
                formatValue={(v) => v.toFixed(0)}
                onChange={(val) => {
                  setTubeFreq(val);
                  setRecordedL1Mm(null);
                  setRecordedL2Mm(null);
                }}
              />
              <Slider
                label="Vị trí pit-tông l"
                value={pistonMm}
                min={0}
                max={TUBE_LENGTH_MM}
                step={1}
                unit="mm"
                formatValue={(v) => v.toFixed(0)}
                onChange={setPistonMm}
              />
            </div>

            <Toggle
              label="Hiện sóng dừng trong ống"
              checked={showStandingWave}
              accentColor="var(--phys-blue)"
              onChange={setShowStandingWave}
            />

            <div className="h-px bg-[var(--hairline)] shrink-0" />

            {/* 1-click record l1 / l2 buttons */}
            <div className="grid grid-cols-2 gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setRecordedL1Mm(pistonMm)}
                className="h-8 px-2 text-[12px] font-medium rounded-[3px] bg-[var(--bg-subtle)] text-[var(--phys-blue)] border border-[var(--hairline-strong)] hover:bg-[var(--bg-app)] whitespace-nowrap transition-colors cursor-pointer"
              >
                Ghi l₁
              </button>
              <button
                type="button"
                onClick={() => setRecordedL2Mm(pistonMm)}
                className="h-8 px-2 text-[12px] font-medium rounded-[3px] bg-[var(--bg-subtle)] text-[var(--phys-amber)] border border-[var(--hairline-strong)] hover:bg-[var(--bg-app)] whitespace-nowrap transition-colors cursor-pointer"
              >
                Ghi l₂
              </button>
            </div>

            {/* Compact 3-row measurement mini table */}
            <div className="border border-[var(--hairline-strong)] rounded-[3px] bg-[var(--bg-canvas)] overflow-hidden text-[12px] shrink-0">
              <div className="grid grid-cols-2 divide-x divide-[var(--hairline)] border-b border-[var(--hairline)]">
                <div className="flex items-baseline justify-between px-2.5 py-1.5">
                  <span className="font-medium text-[var(--phys-blue)]">l₁</span>
                  <span className="font-mono-tabular font-medium text-[var(--ink-primary)]">
                    {recordedL1Mm !== null ? `${recordedL1Mm} mm` : '—'}
                  </span>
                </div>
                <div className="flex items-baseline justify-between px-2.5 py-1.5">
                  <span className="font-medium text-[var(--phys-amber)]">l₂</span>
                  <span className="font-mono-tabular font-medium text-[var(--ink-primary)]">
                    {recordedL2Mm !== null ? `${recordedL2Mm} mm` : '—'}
                  </span>
                </div>
              </div>

              <div className="flex items-baseline justify-between px-2.5 py-1.5 border-b border-[var(--hairline)]">
                <span className="font-medium text-[var(--ink-muted)]">Δl</span>
                <span className="font-mono-tabular font-medium text-[var(--ink-primary)]">
                  {measurement ? `${measurement.deltaLMm.toFixed(0)} mm` : '—'}
                </span>
              </div>

              <div className="px-2.5 py-1.5 bg-[var(--bg-panel)]">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-semibold text-[var(--ink-primary)]">v đo</span>
                  <span
                    className={`font-mono-tabular font-semibold ${
                      measurement &&
                      (measurement.speedMs < 300 || measurement.speedMs > 380)
                        ? 'text-[var(--phys-amber)]'
                        : 'text-[var(--phys-green)]'
                    }`}
                  >
                    {measurement ? `${measurement.speedMs.toFixed(1)} m/s` : '—'}
                  </span>
                </div>
                {measurement &&
                  (measurement.speedMs < 300 || measurement.speedMs > 380) && (
                    <div className="mt-1 text-[10.5px] font-medium text-[var(--phys-amber)] leading-tight">
                      Chưa đúng đỉnh cộng hưởng
                    </div>
                  )}
              </div>
            </div>
          </>
        )}
      </ControlPanel>
    </div>
  );
}
