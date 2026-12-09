import { useCallback, useEffect, useRef, useState } from 'react';
import { ControlPanel } from '../../components/ControlPanel';
import { PlaybackBar } from '../../components/PlaybackBar';
import { Slider } from '../../components/Slider';
import { Toggle } from '../../components/Toggle';
import { ZoomControls } from '../../components/ZoomControls';
import { useTheme } from '../../contexts/ThemeContext';
import { usePhysicsCanvas } from '../../hooks/usePhysicsCanvas';

const WAVES_SPEED_PRESETS = [0.05, 0.1, 0.25, 0.5, 1];
import {
  analyzeStandingWave,
  STANDING_STRING_LENGTH_CM,
  STANDING_WAVE_SPEED_CMS,
  standingHarmonicFrequency,
  wavelengthCm,
  type BoundaryType,
  type StandingWaveParams,
  type TravelingWaveParams,
} from '../../physics/waves.physics';
import type { CanvasSize } from '../../types/lab.types';
import {
  renderStandingScene,
  type StandingRenderOptions,
} from './standingWave.renderer';
import {
  renderLongitudinalScene,
  renderTransverseScene,
  type LongitudinalRenderOptions,
  type TransverseRenderOptions,
} from './travelingWaves.renderer';

type WaveSubMode = 'transverse' | 'longitudinal' | 'standing';

interface WavesLabProps {
  isPanelOpen: boolean;
}

const FIXED_FIXED_PRESETS = [
  { harmonic: 1, label: '1 bó' },
  { harmonic: 2, label: '2 bó' },
  { harmonic: 3, label: '3 bó' },
  { harmonic: 4, label: '4 bó' },
  { harmonic: 6, label: '6 bó' },
  { harmonic: 8, label: '8 bó' },
] as const;

// SGK Vật lí 11 KNTT Bài 13: L = (2n + 1)λ/4 -> số nút = n + 1
const FIXED_FREE_PRESETS = [
  { harmonic: 1, sgkN: 0, label: '1 nút' },
  { harmonic: 2, sgkN: 1, label: '2 nút' },
  { harmonic: 3, sgkN: 2, label: '3 nút' },
  { harmonic: 4, sgkN: 3, label: '4 nút' },
  { harmonic: 6, sgkN: 5, label: '6 nút' },
] as const;

const TRANSVERSE_FREQ_PRESETS = [
  { label: '0,5 Hz', value: 0.5 },
  { label: '1 Hz', value: 1.0 },
  { label: '2 Hz', value: 2.0 },
  { label: '4 Hz', value: 4.0 },
] as const;

export function WavesLab({ isPanelOpen }: WavesLabProps) {
  const { isDark } = useTheme();
  const [subMode, setSubMode] = useState<WaveSubMode>('transverse');

  // Sub-mode 1: Transverse wave params & toggles
  const [transAmp, setTransAmp] = useState(7.0);
  const [transFreq, setTransFreq] = useState(1.0);
  const [transSpeed, setTransSpeed] = useState(80);
  const [particlesOnly, setParticlesOnly] = useState(false);
  const [showTrajectory, setShowTrajectory] = useState(false);
  const [showWavelength, setShowWavelength] = useState(false);
  const [showVelocityArrows, setShowVelocityArrows] = useState(false);

  // Sub-mode 2: Longitudinal wave params & toggles
  const [longAmp, setLongAmp] = useState(4.5);
  const [longFreq, setLongFreq] = useState(1.0);
  const [longSpeed, setLongSpeed] = useState(75);
  const [showAirLayer, setShowAirLayer] = useState(true);
  const [showZones, setShowZones] = useState(false);

  // Sub-mode 3: Standing wave params & toggles
  const [boundary, setBoundary] = useState<BoundaryType>('fixed-fixed');
  const [standFreq, setStandFreq] = useState(() =>
    standingHarmonicFrequency(3, 'fixed-fixed')
  ); // n = 3 (9.0 Hz)
  const [standAmp, setStandAmp] = useState(6.0);
  const [showIncident, setShowIncident] = useState(false);
  const [showReflected, setShowReflected] = useState(false);
  const [showNodesAntinodes, setShowNodesAntinodes] = useState(false);

  // Direct DOM refs for compact top-left live readout
  const readout1Ref = useRef<HTMLSpanElement | null>(null);
  const readout2Ref = useRef<HTMLSpanElement | null>(null);
  const readout3Ref = useRef<HTMLSpanElement | null>(null);
  const readout4Ref = useRef<HTMLSpanElement | null>(null);

  // Mutable simulation time in ref (decoupled from React render)
  const timeRef = useRef(0);
  const isPlayingMirrorRef = useRef(true);
  const speedMultiplierRef = useRef(1);
  const isDarkRef = useRef(isDark);
  isDarkRef.current = isDark;

  const subModeRef = useRef<WaveSubMode>(subMode);
  subModeRef.current = subMode;

  const transParamsRef = useRef<TravelingWaveParams>({
    amplitudeCm: transAmp,
    frequencyHz: transFreq,
    speedCmS: transSpeed,
  });
  transParamsRef.current = {
    amplitudeCm: transAmp,
    frequencyHz: transFreq,
    speedCmS: transSpeed,
  };

  const transOptionsRef = useRef<TransverseRenderOptions>({
    particlesOnly,
    showTrajectory,
    showWavelength,
    showVelocityArrows,
  });
  transOptionsRef.current = {
    particlesOnly,
    showTrajectory,
    showWavelength,
    showVelocityArrows,
  };

  const longParamsRef = useRef<TravelingWaveParams>({
    amplitudeCm: longAmp,
    frequencyHz: longFreq,
    speedCmS: longSpeed,
  });
  longParamsRef.current = {
    amplitudeCm: longAmp,
    frequencyHz: longFreq,
    speedCmS: longSpeed,
  };

  const longOptionsRef = useRef<LongitudinalRenderOptions>({
    showAirLayer,
    showZones,
    isPaused: false,
  });
  longOptionsRef.current = {
    showAirLayer,
    showZones,
    isPaused: !isPlayingMirrorRef.current,
  };

  const standParamsRef = useRef<StandingWaveParams>({
    amplitudeCm: standAmp,
    frequencyHz: standFreq,
    speedCmS: STANDING_WAVE_SPEED_CMS,
    lengthCm: STANDING_STRING_LENGTH_CM,
    boundary,
  });
  standParamsRef.current = {
    amplitudeCm: standAmp,
    frequencyHz: standFreq,
    speedCmS: STANDING_WAVE_SPEED_CMS,
    lengthCm: STANDING_STRING_LENGTH_CM,
    boundary,
  };

  const standOptionsRef = useRef<StandingRenderOptions>({
    showIncident,
    showReflected,
    showNodesAntinodes,
    speedMultiplier: 1,
    isDark,
  });
  standOptionsRef.current = {
    showIncident,
    showReflected,
    showNodesAntinodes,
    speedMultiplier: speedMultiplierRef.current,
    isDark,
  };

  const step = useCallback((dt: number) => {
    timeRef.current += dt;
  }, []);

  const render = useCallback((ctx: CanvasRenderingContext2D, size: CanvasSize) => {
    const mode = subModeRef.current;

    if (mode === 'transverse') {
      renderTransverseScene(
        ctx,
        size,
        timeRef.current,
        transParamsRef.current,
        {
          ...transOptionsRef.current,
          isDark: isDarkRef.current,
        }
      );
    } else if (mode === 'longitudinal') {
      renderLongitudinalScene(
        ctx,
        size,
        timeRef.current,
        longParamsRef.current,
        {
          ...longOptionsRef.current,
          isPaused: !isPlayingMirrorRef.current,
          isDark: isDarkRef.current,
        }
      );
    } else {
      renderStandingScene(
        ctx,
        size,
        timeRef.current,
        standParamsRef.current,
        {
          ...standOptionsRef.current,
          speedMultiplier: speedMultiplierRef.current,
          isDark: isDarkRef.current,
        }
      );
    }
  }, []);

  const updateReadoutDom = useCallback(() => {
    const mode = subModeRef.current;
    if (mode === 'transverse') {
      const p = transParamsRef.current;
      const lambda = wavelengthCm(p.speedCmS, p.frequencyHz);
      const period = p.frequencyHz > 0 ? 1 / p.frequencyHz : 0;
      if (readout1Ref.current) readout1Ref.current.textContent = `${p.frequencyHz.toFixed(1)} Hz`;
      if (readout2Ref.current) readout2Ref.current.textContent = `${p.speedCmS.toFixed(0)} cm/s`;
      if (readout3Ref.current) readout3Ref.current.textContent = `${lambda.toFixed(1)} cm`;
      if (readout4Ref.current) readout4Ref.current.textContent = `${period.toFixed(2)} s`;
    } else if (mode === 'longitudinal') {
      const p = longParamsRef.current;
      const lambda = wavelengthCm(p.speedCmS, p.frequencyHz);
      const period = p.frequencyHz > 0 ? 1 / p.frequencyHz : 0;
      if (readout1Ref.current) readout1Ref.current.textContent = `${p.frequencyHz.toFixed(1)} Hz`;
      if (readout2Ref.current) readout2Ref.current.textContent = `${p.speedCmS.toFixed(0)} cm/s`;
      if (readout3Ref.current) readout3Ref.current.textContent = `${lambda.toFixed(1)} cm`;
      if (readout4Ref.current) readout4Ref.current.textContent = `${period.toFixed(2)} s`;
    } else {
      const p = standParamsRef.current;
      const lambda = wavelengthCm(p.speedCmS, p.frequencyHz);
      const info = analyzeStandingWave(p);
      if (readout1Ref.current) readout1Ref.current.textContent = `${p.frequencyHz.toFixed(2)} Hz`;
      if (readout2Ref.current) readout2Ref.current.textContent = `${p.speedCmS.toFixed(0)} cm/s`;
      if (readout3Ref.current) readout3Ref.current.textContent = `${lambda.toFixed(1)} cm`;
      if (readout4Ref.current) {
        if (info.isResonant && info.harmonicIndex !== null) {
          if (p.boundary === 'fixed-fixed') {
            readout4Ref.current.textContent = `${info.harmonicIndex} bó (${info.harmonicIndex + 1} nút)`;
          } else {
            const sgkN = info.harmonicIndex - 1;
            readout4Ref.current.textContent = `n = ${sgkN} (${info.harmonicIndex} nút)`;
          }
        } else {
          readout4Ref.current.textContent = `${info.nodePositionsCm.length} nút`;
        }
      }
    }
  }, []);

  const handleReset = useCallback(() => {
    timeRef.current = 0;
  }, []);

  const { containerRef, canvasRef, playback, camera, requestRender } = usePhysicsCanvas({
    step,
    render,
    onReset: handleReset,
    onReadoutTick: updateReadoutDom,
    initialPlaying: true,
    speedPresets: WAVES_SPEED_PRESETS,
  });

  isPlayingMirrorRef.current = playback.isPlaying;
  speedMultiplierRef.current = playback.speedMultiplier;

  // Trigger instant repaint & readout refresh whenever controls or play state change
  useEffect(() => {
    requestRender();
    updateReadoutDom();
  }, [
    requestRender,
    updateReadoutDom,
    isDark,
    playback.isPlaying,
    playback.speedMultiplier,
    subMode,
    transAmp,
    transFreq,
    transSpeed,
    particlesOnly,
    showTrajectory,
    showWavelength,
    showVelocityArrows,
    longAmp,
    longFreq,
    longSpeed,
    showAirLayer,
    showZones,
    boundary,
    standFreq,
    standAmp,
    showIncident,
    showReflected,
    showNodesAntinodes,
  ]);

  const handleBoundaryChange = (nextBoundary: BoundaryType) => {
    if (nextBoundary === boundary) return;
    setBoundary(nextBoundary);
    setStandFreq(standingHarmonicFrequency(3, nextBoundary));
  };

  const activeHarmonic =
    subMode === 'standing'
      ? analyzeStandingWave({
          amplitudeCm: standAmp,
          frequencyHz: standFreq,
          speedCmS: STANDING_WAVE_SPEED_CMS,
          lengthCm: STANDING_STRING_LENGTH_CM,
          boundary,
        }).harmonicIndex
      : null;

  const readoutLabels =
    subMode === 'standing'
      ? [
          { key: 'f', color: 'var(--phys-blue)' },
          { key: 'v', color: 'var(--ink-muted)' },
          { key: 'λ', color: 'var(--phys-green)' },
          { key: 'Bậc / Nút', color: 'var(--phys-red)' },
        ]
      : [
          { key: 'f', color: 'var(--phys-blue)' },
          { key: 'v', color: 'var(--ink-muted)' },
          { key: 'λ', color: 'var(--phys-green)' },
          { key: 'T', color: 'var(--phys-amber)' },
        ];

  const readoutRefs = [readout1Ref, readout2Ref, readout3Ref, readout4Ref];

  return (
    <div className="flex-1 min-h-0 min-w-0 flex overflow-hidden">
      {/* Main Interactive Canvas Stage */}
      <div
        ref={containerRef}
        data-testid="waves-stage"
        className="flex-1 min-h-0 min-w-0 relative bg-[var(--bg-canvas)] overflow-hidden"
      >
        <canvas
          ref={canvasRef}
          data-testid="waves-canvas"
          className="block w-full h-full touch-none"
        />

        {/* Top-left compact floating live readout strip */}
        <div
          aria-label="Thông số tức thời"
          className="absolute top-3 left-4 flex items-center gap-3.5 px-3 py-1.5 bg-[var(--bg-panel)]/95 border border-[var(--hairline-strong)] rounded-[3px] pointer-events-none"
        >
          {readoutLabels.map((item, idx) => (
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
                0.0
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
        {/* 3-Segment Sub-Mode Switcher */}
        <div
          role="tablist"
          aria-label="Chế độ sóng"
          className="flex items-center gap-0.5 p-0.5 bg-[var(--tab-rail)] border border-[var(--hairline)] rounded-[3px] shrink-0"
        >
          {(
            [
              { id: 'transverse', label: 'Sóng ngang' },
              { id: 'longitudinal', label: 'Sóng dọc' },
              { id: 'standing', label: 'Sóng dừng' },
            ] as const
          ).map((tab) => {
            const selected = subMode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setSubMode(tab.id)}
                className={`h-7 flex-1 px-1 text-[11px] font-medium rounded-[2px] whitespace-nowrap transition-colors cursor-pointer ${
                  selected
                    ? 'bg-[var(--tab-active-bg)] text-[var(--ink-primary)] font-semibold border border-[var(--tab-active-border)] shadow-xs'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)] border border-transparent'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {subMode === 'transverse' && (
          <>
            <div className="flex flex-col gap-2 pt-0.5">
              <Slider
                label="Biên độ A"
                value={transAmp}
                min={2}
                max={12}
                step={0.5}
                unit="cm"
                formatValue={(v) => v.toFixed(1)}
                onChange={setTransAmp}
              />
              <Slider
                label="Tần số f"
                value={transFreq}
                min={0.5}
                max={4.0}
                step={0.1}
                unit="Hz"
                formatValue={(v) => v.toFixed(1)}
                onChange={setTransFreq}
              />

              {/* 1-click frequency presets: 0,5 | 1 | 2 | 4 Hz */}
              <div
                role="group"
                aria-label="Chọn nhanh tần số"
                className="grid grid-cols-4 gap-1"
              >
                {TRANSVERSE_FREQ_PRESETS.map((preset) => {
                  const active = Math.abs(transFreq - preset.value) < 0.04;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => setTransFreq(preset.value)}
                      className={`h-7 px-0.5 font-mono-tabular text-[10.5px] font-medium rounded-[3px] border whitespace-nowrap transition-colors cursor-pointer ${
                        active
                          ? 'bg-[var(--phys-blue)] text-white border-[var(--phys-blue)]'
                          : 'bg-[var(--bg-subtle)] text-[var(--ink-primary)] border-[var(--hairline)] hover:border-[var(--hairline-strong)]'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>

              <Slider
                label="Tốc độ truyền v"
                value={transSpeed}
                min={30}
                max={150}
                step={5}
                unit="cm/s"
                formatValue={(v) => v.toFixed(0)}
                onChange={setTransSpeed}
              />
            </div>

            <div className="h-px bg-[var(--hairline)] shrink-0" />

            <div className="flex flex-col gap-0.5">
              <span className="text-[11px] font-semibold text-[var(--ink-muted)] mb-0.5">
                Hiển thị
              </span>
              <Toggle
                label="Chỉ phần tử"
                checked={particlesOnly}
                accentColor="var(--phys-blue)"
                onChange={setParticlesOnly}
              />
              <Toggle
                label="Quỹ đạo phần tử"
                checked={showTrajectory}
                accentColor="var(--phys-amber)"
                onChange={setShowTrajectory}
              />
              <Toggle
                label="Đánh dấu bước sóng λ"
                checked={showWavelength}
                accentColor="var(--phys-green)"
                onChange={setShowWavelength}
              />
              <Toggle
                label="Vectơ vận tốc"
                checked={showVelocityArrows}
                accentColor="var(--phys-red)"
                onChange={setShowVelocityArrows}
              />
            </div>
          </>
        )}

        {subMode === 'longitudinal' && (
          <>
            <div className="flex flex-col gap-2.5 pt-0.5">
              <Slider
                label="Biên độ A"
                value={longAmp}
                min={1.5}
                max={6.5}
                step={0.5}
                unit="cm"
                formatValue={(v) => v.toFixed(1)}
                onChange={setLongAmp}
              />
              <Slider
                label="Tần số f"
                value={longFreq}
                min={0.5}
                max={2.5}
                step={0.1}
                unit="Hz"
                formatValue={(v) => v.toFixed(1)}
                onChange={setLongFreq}
              />
              <Slider
                label="Tốc độ truyền v"
                value={longSpeed}
                min={40}
                max={150}
                step={5}
                unit="cm/s"
                formatValue={(v) => v.toFixed(0)}
                onChange={setLongSpeed}
              />
            </div>

            <div className="h-px bg-[var(--hairline)] shrink-0" />

            <div className="flex flex-col gap-0.5">
              <span className="text-[11px] font-semibold text-[var(--ink-muted)] mb-0.5">
                Hiển thị
              </span>
              <Toggle
                label="Lớp hạt không khí"
                checked={showAirLayer}
                accentColor="var(--ink-primary)"
                onChange={setShowAirLayer}
              />
              <Toggle
                label="Đánh dấu Nén / Dãn"
                checked={showZones}
                accentColor="var(--phys-red)"
                onChange={setShowZones}
              />
            </div>
          </>
        )}

        {subMode === 'standing' && (
          <>
            {/* Boundary Selector */}
            <div className="flex flex-col gap-1">
              <span className="text-[11px] font-semibold text-[var(--ink-muted)]">
                Điều kiện biên
              </span>
              <div
                role="radiogroup"
                aria-label="Điều kiện biên"
                className="grid grid-cols-2 gap-0.5 p-0.5 bg-[var(--tab-rail)] border border-[var(--hairline)] rounded-[3px]"
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={boundary === 'fixed-fixed'}
                  onClick={() => handleBoundaryChange('fixed-fixed')}
                  className={`h-7 px-1 text-[11.5px] font-medium rounded-[2px] whitespace-nowrap transition-colors cursor-pointer ${
                    boundary === 'fixed-fixed'
                      ? 'bg-[var(--tab-active-bg)] text-[var(--ink-primary)] font-semibold border border-[var(--tab-active-border)] shadow-xs'
                      : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)] border border-transparent'
                  }`}
                >
                  2 đầu cố định
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={boundary === 'fixed-free'}
                  onClick={() => handleBoundaryChange('fixed-free')}
                  className={`h-7 px-1 text-[11.5px] font-medium rounded-[2px] whitespace-nowrap transition-colors cursor-pointer ${
                    boundary === 'fixed-free'
                      ? 'bg-[var(--tab-active-bg)] text-[var(--ink-primary)] font-semibold border border-[var(--tab-active-border)] shadow-xs'
                      : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)] border border-transparent'
                  }`}
                >
                  1 đầu tự do
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <Slider
                label="Tần số f"
                value={standFreq}
                min={0.5}
                max={30}
                step={0.25}
                unit="Hz"
                formatValue={(v) => v.toFixed(2)}
                onChange={setStandFreq}
              />

              {/* 1-click SGK KNTT harmonic snap buttons: bó sóng (2 đầu cố định) / số nút (1 đầu tự do) */}
              <div
                role="group"
                aria-label={
                  boundary === 'fixed-fixed' ? 'Chọn số bó sóng' : 'Chọn số nút sóng'
                }
                className="grid grid-cols-3 gap-1"
              >
                {(boundary === 'fixed-fixed'
                  ? FIXED_FIXED_PRESETS
                  : FIXED_FREE_PRESETS
                ).map((preset) => {
                  const isActive = activeHarmonic === preset.harmonic;
                  return (
                    <button
                      key={`${boundary}-${preset.harmonic}`}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() =>
                        setStandFreq(
                          standingHarmonicFrequency(preset.harmonic, boundary)
                        )
                      }
                      className={`h-7 px-1 text-[11.5px] font-medium rounded-lg border whitespace-nowrap transition-all duration-150 active:scale-[0.97] cursor-pointer ${
                        isActive
                          ? 'bg-[var(--btn-accent-bg)] text-white border-[var(--btn-accent-bg)] font-semibold'
                          : 'bg-[var(--bg-subtle)] text-[var(--ink-primary)] border-[var(--hairline-strong)] hover:bg-[var(--bg-app)]'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>

              <Slider
                label="Biên độ A"
                value={standAmp}
                min={2}
                max={10}
                step={0.5}
                unit="cm"
                formatValue={(v) => v.toFixed(1)}
                onChange={setStandAmp}
              />
            </div>

            <div className="h-px bg-[var(--hairline)] shrink-0" />

            <div className="flex flex-col gap-0.5">
              <span className="text-[11px] font-semibold text-[var(--ink-muted)] mb-0.5">
                Hiển thị
              </span>
              <Toggle
                label="Sóng tới (xanh)"
                checked={showIncident}
                accentColor="var(--phys-blue)"
                onChange={setShowIncident}
              />
              <Toggle
                label="Sóng phản xạ (cam)"
                checked={showReflected}
                accentColor="#e8590c"
                onChange={setShowReflected}
              />
              <Toggle
                label="Đánh dấu Nút & Bụng"
                checked={showNodesAntinodes}
                accentColor="var(--ink-primary)"
                onChange={setShowNodesAntinodes}
              />
            </div>
          </>
        )}
      </ControlPanel>
    </div>
  );
}
