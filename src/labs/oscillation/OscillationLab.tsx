import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';
import { ControlPanel } from '../../components/ControlPanel';
import { PlaybackBar } from '../../components/PlaybackBar';
import { Slider } from '../../components/Slider';
import { Toggle } from '../../components/Toggle';
import { ZoomControls } from '../../components/ZoomControls';
import { useTheme } from '../../contexts/ThemeContext';
import { usePhysicsCanvas } from '../../hooks/usePhysicsCanvas';

const OSCILLATION_SPEED_PRESETS = [0.1, 0.25, 0.5, 1];
import {
  createInitialDampedState,
  createInitialHarmonicState,
  createInitialPendulumState,
  DEG_TO_RAD,
  evaluateHarmonic,
  evaluatePendulum,
  PENDULUM_GRAVITY_PRESETS,
  PENDULUM_MAX_ANGLE_DEG,
  RAD_TO_DEG,
  resonanceAmplitude,
  stepDampedForcedRK4,
  stepHarmonic,
  stepPendulumRK4,
  type DampedForcedParams,
  type DampedForcedState,
  type HarmonicParams,
  type HarmonicState,
  type PendulumParams,
  type PendulumState,
} from '../../physics/oscillation.physics';
import type { CanvasSize } from '../../types/lab.types';
import {
  renderDampedScene,
  renderResonanceScene,
} from './dampedResonance.renderer';
import {
  getHarmonicGeometry,
  renderHarmonicScene,
  type DampedRenderOptions,
  type HarmonicRenderOptions,
  type HistoryPoint,
} from './harmonic.renderer';
import {
  getPendulumGeometry,
  renderPendulumScene,
  type PendulumHistoryPoint,
  type PendulumRenderOptions,
} from './pendulum.renderer';

type MainMode = 'harmonic' | 'pendulum' | 'damped-resonance';
type DampedSubMode = 'damped' | 'resonance';

interface OscillationLabProps {
  isPanelOpen: boolean;
}

const MAX_HISTORY_POINTS = 900;

const OMEGA_PRESETS = [
  { label: 'Chậm (ω=1)', value: 1.0 },
  { label: 'Chuẩn (ω=2)', value: 2.0 },
  { label: 'Nhanh (ω=4)', value: 4.0 },
] as const;

const DAMPING_PRESETS = [
  { label: 'Không khí', value: 0.03 },
  { label: 'Dầu nhẹ', value: 0.1 },
  { label: 'Giảm xóc', value: 0.28 },
] as const;

function formatPiAngle(rad: number): string {
  const ratio = rad / Math.PI;
  if (Math.abs(ratio) < 0.02) return '0';
  const sign = ratio > 0 ? '+' : '−';
  const abs = Math.abs(ratio);
  const fractions: Array<[number, string]> = [
    [1 / 6, 'π/6'],
    [1 / 4, 'π/4'],
    [1 / 3, 'π/3'],
    [1 / 2, 'π/2'],
    [2 / 3, '2π/3'],
    [3 / 4, '3π/4'],
    [5 / 6, '5π/6'],
    [1, 'π'],
  ];
  for (const [val, label] of fractions) {
    if (Math.abs(abs - val) < 0.03) return `${sign}${label}`;
  }
  return `${sign}${abs.toFixed(2)}π`;
}

export function OscillationLab({ isPanelOpen }: OscillationLabProps) {
  const { isDark } = useTheme();
  const [mainMode, setMainMode] = useState<MainMode>('harmonic');
  const [dampedSubMode, setDampedSubMode] = useState<DampedSubMode>('damped');

  // Mode 1: Harmonic parameters
  const [amplitudeCm, setAmplitudeCm] = useState(10);
  const [omega, setOmega] = useState(2.0);
  const [phi, setPhi] = useState(0);
  const [deltaPhi, setDeltaPhi] = useState(Math.PI / 2);

  // Mode 1: Direct bob-drag & graph hover cursor state
  const [bobCursor, setBobCursor] = useState<'default' | 'grab' | 'grabbing' | 'crosshair'>('default');

  // Mode 1: Teacher progressive-disclosure toggles
  const [showVectors, setShowVectors] = useState(false);
  const [showGraphX, setShowGraphX] = useState(false);
  const [showGraphVA, setShowGraphVA] = useState(false);
  const [showEnergy, setShowEnergy] = useState(false);
  const [showCompare, setShowCompare] = useState(false);

  // Mode 2 (Pendulum) parameters
  const [pendulumLengthM, setPendulumLengthM] = useState(1.0);
  const [pendulumMassG, setPendulumMassG] = useState(200);
  const [pendulumInitAngleDeg, setPendulumInitAngleDeg] = useState(10);
  const [pendulumGravity, setPendulumGravity] = useState(9.81);
  const [showPendulumVectors, setShowPendulumVectors] = useState(false);
  const [showPendulumGraph, setShowPendulumGraph] = useState(true);
  const [showPendulumEnergy, setShowPendulumEnergy] = useState(true);

  // Mode 3: Damped & Resonance parameters
  const [initialAmpCm, setInitialAmpCm] = useState(12);
  const [f0, setF0] = useState(1.0);
  const [fDrive, setFDrive] = useState(0.65);
  const [zetaDamped, setZetaDamped] = useState(0.08);
  const [zetaResonance, setZetaResonance] = useState(0.08);
  const [showEnvelope, setShowEnvelope] = useState(true);
  const [showDampedVectors, setShowDampedVectors] = useState(false);
  const [showResonanceCurve, setShowResonanceCurve] = useState(true);

  // Direct DOM refs for ~12Hz zero-rerender numeric readout strip
  const readout1Ref = useRef<HTMLSpanElement | null>(null);
  const readout2Ref = useRef<HTMLSpanElement | null>(null);
  const readout3Ref = useRef<HTMLSpanElement | null>(null);
  const readout4Ref = useRef<HTMLSpanElement | null>(null);

  // Canvas logical size + bob & graph hover interaction refs (zero React churn at 60fps)
  const canvasSizeRef = useRef<CanvasSize>({ width: 0, height: 0, dpr: 1 });
  const isHoveringBobRef = useRef(false);
  const isDraggingBobRef = useRef(false);
  const hasInteractedBobRef = useRef(false);
  const hasInteractedPendulumRef = useRef(false);
  const hoverCanvasPosRef = useRef<{ x: number; y: number } | null>(null);

  // Mirror React state into refs so the 60fps loop never restarts
  const isDarkRef = useRef(isDark);
  isDarkRef.current = isDark;
  const modeRef = useRef({ mainMode, dampedSubMode });
  modeRef.current = { mainMode, dampedSubMode };

  const harmonicParamsRef = useRef<HarmonicParams>({
    amplitudeCm,
    omega,
    phi,
    deltaPhi,
  });
  harmonicParamsRef.current = { amplitudeCm, omega, phi, deltaPhi };

  const harmonicOptionsRef = useRef<HarmonicRenderOptions>({
    showVectors,
    showGraphX,
    showGraphVA,
    showEnergy,
    showCompare,
  });
  harmonicOptionsRef.current = {
    showVectors,
    showGraphX,
    showGraphVA,
    showEnergy,
    showCompare,
  };

  const pendulumParamsRef = useRef<PendulumParams>({
    lengthM: pendulumLengthM,
    massKg: pendulumMassG / 1000,
    initialAngleDeg: pendulumInitAngleDeg,
    gravity: pendulumGravity,
  });
  pendulumParamsRef.current = {
    lengthM: pendulumLengthM,
    massKg: pendulumMassG / 1000,
    initialAngleDeg: pendulumInitAngleDeg,
    gravity: pendulumGravity,
  };

  const pendulumOptionsRef = useRef<PendulumRenderOptions>({
    showVectors: showPendulumVectors,
    showGraph: showPendulumGraph,
    showEnergy: showPendulumEnergy,
  });
  pendulumOptionsRef.current = {
    showVectors: showPendulumVectors,
    showGraph: showPendulumGraph,
    showEnergy: showPendulumEnergy,
  };

  const dampedParamsRef = useRef<DampedForcedParams>({
    f0,
    fDrive,
    zeta: dampedSubMode === 'damped' ? zetaDamped : zetaResonance,
    isDriven: dampedSubMode === 'resonance',
    initialAmplitudeCm: initialAmpCm,
  });
  dampedParamsRef.current = {
    f0,
    fDrive,
    zeta: dampedSubMode === 'damped' ? zetaDamped : zetaResonance,
    isDriven: dampedSubMode === 'resonance',
    initialAmplitudeCm: initialAmpCm,
  };

  const dampedOptionsRef = useRef<DampedRenderOptions>({
    showEnvelope,
    showVectors: showDampedVectors,
    showResonanceCurve,
  });
  dampedOptionsRef.current = {
    showEnvelope,
    showVectors: showDampedVectors,
    showResonanceCurve,
  };

  // Mutable simulation state refs
  const harmonicStateRef = useRef<HarmonicState>(createInitialHarmonicState(phi));
  const harmonicHistoryRef = useRef<HistoryPoint[]>([]);

  const pendulumReleaseSignRef = useRef<1 | -1>(1);
  const pendulumStateRef = useRef<PendulumState>(
    createInitialPendulumState(pendulumInitAngleDeg, 1)
  );
  const pendulumHistoryRef = useRef<PendulumHistoryPoint[]>([]);

  const dampedStateRef = useRef<DampedForcedState>(
    createInitialDampedState(dampedParamsRef.current)
  );
  const dampedHistoryRef = useRef<HistoryPoint[]>([]);
  const recentWindowRef = useRef<Array<{ t: number; absX: number }>>([]);
  const measuredAmpRef = useRef(0);
  const sampleSubCounterRef = useRef(0);

  const resetCurrentSimulation = useCallback(
    (overrideMain?: MainMode, overrideSub?: DampedSubMode, overrideZeta?: number) => {
      const m = overrideMain ?? modeRef.current.mainMode;
      const sub = overrideSub ?? modeRef.current.dampedSubMode;
      sampleSubCounterRef.current = 0;

      if (m === 'harmonic') {
        const hp = harmonicParamsRef.current;
        const init = createInitialHarmonicState(hp.phi);
        harmonicStateRef.current = init;
        const sample = evaluateHarmonic(init, hp);
        const sample2 = evaluateHarmonic(init, hp, hp.deltaPhi);
        harmonicHistoryRef.current = [
          { t: sample.t, x: sample.x, v: sample.v, a: sample.a, x2: sample2.x },
        ];
      } else if (m === 'pendulum') {
        const pp = pendulumParamsRef.current;
        const init = createInitialPendulumState(
          pp.initialAngleDeg,
          pendulumReleaseSignRef.current
        );
        pendulumStateRef.current = init;
        const sample = evaluatePendulum(init, pp);
        pendulumHistoryRef.current = [
          {
            t: sample.t,
            alphaDeg: sample.alphaDeg,
            sCm: sample.arcCm,
            vMs: sample.signedVelocityMs,
          },
        ];
      } else {
        const dp: DampedForcedParams = {
          ...dampedParamsRef.current,
          isDriven: sub === 'resonance',
          zeta:
            overrideZeta ??
            (sub === 'damped' ? zetaDamped : zetaResonance),
        };
        const init = createInitialDampedState(dp);
        dampedStateRef.current = init;
        dampedHistoryRef.current = [
          { t: init.t, x: init.x, v: init.v, a: init.a },
        ];
        recentWindowRef.current = [];
        measuredAmpRef.current = 0;
      }
    },
    [zetaDamped, zetaResonance]
  );

  // Physics step (120Hz fixed timestep)
  const step = useCallback((dt: number) => {
    const { mainMode: m, dampedSubMode: sub } = modeRef.current;
    if ((m === 'harmonic' || m === 'pendulum') && isDraggingBobRef.current) return;

    sampleSubCounterRef.current++;

    if (m === 'harmonic') {
      const hp = harmonicParamsRef.current;
      const next = stepHarmonic(harmonicStateRef.current, hp.omega, dt);
      harmonicStateRef.current = next;

      // Record history at 60Hz (every 2 fixed substeps)
      if (sampleSubCounterRef.current % 2 === 0) {
        const s1 = evaluateHarmonic(next, hp);
        const s2 = evaluateHarmonic(next, hp, hp.deltaPhi);
        const hist = harmonicHistoryRef.current;
        hist.push({ t: s1.t, x: s1.x, v: s1.v, a: s1.a, x2: s2.x });
        if (hist.length > MAX_HISTORY_POINTS) {
          hist.splice(0, hist.length - MAX_HISTORY_POINTS);
        }
      }
    } else if (m === 'pendulum') {
      const pp = pendulumParamsRef.current;
      const next = stepPendulumRK4(pendulumStateRef.current, pp, dt);
      pendulumStateRef.current = next;

      if (sampleSubCounterRef.current % 2 === 0) {
        const sample = evaluatePendulum(next, pp);
        const hist = pendulumHistoryRef.current;
        hist.push({
          t: sample.t,
          alphaDeg: sample.alphaDeg,
          sCm: sample.arcCm,
          vMs: sample.signedVelocityMs,
        });
        if (hist.length > MAX_HISTORY_POINTS) {
          hist.splice(0, hist.length - MAX_HISTORY_POINTS);
        }
      }
    } else {
      const dp = dampedParamsRef.current;
      const next = stepDampedForcedRK4(dampedStateRef.current, dp, dt);
      dampedStateRef.current = next;

      if (sub === 'damped') {
        if (sampleSubCounterRef.current % 2 === 0) {
          const hist = dampedHistoryRef.current;
          hist.push({ t: next.t, x: next.x, v: next.v, a: next.a });
          if (hist.length > MAX_HISTORY_POINTS) {
            hist.splice(0, hist.length - MAX_HISTORY_POINTS);
          }
        }
      } else {
        const win = recentWindowRef.current;
        const absX = Math.abs(next.x);
        win.push({ t: next.t, absX });
        const windowSpan = Math.max(1.2, 1.6 / Math.max(0.2, dp.fDrive));
        while (win.length > 0 && next.t - win[0].t > windowSpan) {
          win.shift();
        }
        let peak = 0;
        for (let i = 0; i < win.length; i++) {
          if (win[i].absX > peak) peak = win[i].absX;
        }
        measuredAmpRef.current = peak;
      }
    }
  }, []);

  const render = useCallback((ctx: CanvasRenderingContext2D, size: CanvasSize) => {
    canvasSizeRef.current = size;
    const { mainMode: m, dampedSubMode: sub } = modeRef.current;

    if (m === 'harmonic') {
      const hp = harmonicParamsRef.current;
      const hs = harmonicStateRef.current;
      const primary = evaluateHarmonic(hs, hp);
      const secondary = harmonicOptionsRef.current.showCompare
        ? evaluateHarmonic(hs, hp, hp.deltaPhi)
        : null;

      renderHarmonicScene(
        ctx,
        size,
        hp,
        primary,
        secondary,
        harmonicHistoryRef.current,
        {
          ...harmonicOptionsRef.current,
          isDark: isDarkRef.current,
        },
        {
          isHovered: isHoveringBobRef.current,
          isDragging: isDraggingBobRef.current,
          showGhostHint: !hasInteractedBobRef.current,
          hoverCanvasPos: hoverCanvasPosRef.current,
        }
      );
    } else if (m === 'pendulum') {
      const pp = pendulumParamsRef.current;
      const ps = pendulumStateRef.current;
      const sample = evaluatePendulum(ps, pp);
      renderPendulumScene(
        ctx,
        size,
        pp,
        sample,
        pendulumHistoryRef.current,
        {
          ...pendulumOptionsRef.current,
          isDark: isDarkRef.current,
        },
        {
          isHovered: isHoveringBobRef.current,
          isDragging: isDraggingBobRef.current,
          showGhostHint: !hasInteractedPendulumRef.current,
          hoverCanvasPos: hoverCanvasPosRef.current,
        }
      );
    } else if (sub === 'damped') {
      renderDampedScene(
        ctx,
        size,
        dampedParamsRef.current,
        dampedStateRef.current,
        dampedHistoryRef.current,
        {
          ...dampedOptionsRef.current,
          isDark: isDarkRef.current,
        }
      );
    } else {
      renderResonanceScene(
        ctx,
        size,
        dampedParamsRef.current,
        dampedStateRef.current,
        measuredAmpRef.current,
        {
          ...dampedOptionsRef.current,
          isDark: isDarkRef.current,
        }
      );
    }
  }, []);

  const updateReadoutDom = useCallback(() => {
    const { mainMode: m, dampedSubMode: sub } = modeRef.current;
    if (m === 'harmonic') {
      const sample = evaluateHarmonic(
        harmonicStateRef.current,
        harmonicParamsRef.current
      );
      if (readout1Ref.current)
        readout1Ref.current.textContent = `${sample.t.toFixed(2)} s`;
      if (readout2Ref.current)
        readout2Ref.current.textContent = `${sample.x >= 0 ? '+' : ''}${sample.x.toFixed(1)} cm`;
      if (readout3Ref.current)
        readout3Ref.current.textContent = `${sample.v >= 0 ? '+' : ''}${sample.v.toFixed(1)} cm/s`;
      if (readout4Ref.current)
        readout4Ref.current.textContent = `${sample.a >= 0 ? '+' : ''}${sample.a.toFixed(0)} cm/s²`;
    } else if (m === 'pendulum') {
      const sample = evaluatePendulum(
        pendulumStateRef.current,
        pendulumParamsRef.current
      );
      const degSign =
        Math.abs(sample.alphaDeg) < 0.05 ? '' : sample.alphaDeg > 0 ? '+' : '−';
      if (readout1Ref.current)
        readout1Ref.current.textContent = `${degSign}${Math.abs(sample.alphaDeg).toFixed(1)}°`;
      if (readout2Ref.current)
        readout2Ref.current.textContent = `${sample.periodExactS.toFixed(2)} s`;
      if (readout3Ref.current)
        readout3Ref.current.textContent = `${sample.speedMs.toFixed(2)} m/s`;
    } else if (sub === 'damped') {
      const st = dampedStateRef.current;
      if (readout1Ref.current)
        readout1Ref.current.textContent = `${st.t.toFixed(2)} s`;
      if (readout2Ref.current)
        readout2Ref.current.textContent = `${st.x >= 0 ? '+' : ''}${st.x.toFixed(1)} cm`;
      if (readout3Ref.current)
        readout3Ref.current.textContent = `${st.v >= 0 ? '+' : ''}${st.v.toFixed(1)} cm/s`;
      if (readout4Ref.current)
        readout4Ref.current.textContent = `${dampedParamsRef.current.zeta.toFixed(2)}`;
    } else {
      const dp = dampedParamsRef.current;
      const steadyAmp = resonanceAmplitude(dp.fDrive, dp.f0, dp.zeta);
      if (readout1Ref.current)
        readout1Ref.current.textContent = `${dp.fDrive.toFixed(2)} Hz`;
      if (readout2Ref.current)
        readout2Ref.current.textContent = `${dp.f0.toFixed(2)} Hz`;
      if (readout3Ref.current)
        readout3Ref.current.textContent = `${measuredAmpRef.current.toFixed(1)} cm`;
      if (readout4Ref.current)
        readout4Ref.current.textContent = `${steadyAmp.toFixed(1)} cm`;
    }
  }, []);

  const { containerRef, canvasRef, playback, camera, clientToWorld, drawNow, requestRender } = usePhysicsCanvas({
    step,
    render,
    onReset: () => resetCurrentSimulation(),
    onReadoutTick: updateReadoutDom,
    initialPlaying: true,
    speedPresets: OSCILLATION_SPEED_PRESETS,
  });

  // Trigger immediate canvas repaint & readout sync when sliders, toggles, or modes change
  useEffect(() => {
    requestRender();
    updateReadoutDom();
  }, [
    requestRender,
    updateReadoutDom,
    isDark,
    mainMode,
    dampedSubMode,
    amplitudeCm,
    omega,
    phi,
    deltaPhi,
    showVectors,
    showGraphX,
    showGraphVA,
    showEnergy,
    showCompare,
    pendulumLengthM,
    pendulumMassG,
    pendulumInitAngleDeg,
    pendulumGravity,
    showPendulumVectors,
    showPendulumGraph,
    showPendulumEnergy,
    initialAmpCm,
    f0,
    fDrive,
    zetaDamped,
    zetaResonance,
    showEnvelope,
    showDampedVectors,
    showResonanceCurve,
  ]);

  // Helper to get canvas pointer coordinates + SHM geometry
  const getPointerHarmonicContext = (e: PointerEvent<HTMLCanvasElement>) => {
    const { x: px, y: py } = clientToWorld(e.clientX, e.clientY);
    const size = canvasSizeRef.current;
    const opts = harmonicOptionsRef.current;
    const hasGraph = opts.showGraphX || opts.showGraphVA;
    const geom = getHarmonicGeometry(size, hasGraph, opts.showEnergy, opts.showCompare);
    const primary = evaluateHarmonic(harmonicStateRef.current, harmonicParamsRef.current);
    const massY = geom.centerY - primary.x * geom.pxPerCm;
    return { px, py, geom, massY, hasGraph };
  };

  const applyBobDragY = (py: number, centerY: number, pxPerCm: number) => {
    const rawX = (centerY - py) / pxPerCm;
    const clampedX = Math.max(-15, Math.min(15, rawX));
    const nextAmp = Math.max(2, Math.min(15, Math.round(Math.abs(clampedX) * 2) / 2));
    const nextPhi = clampedX >= 0 ? 0 : Math.PI;

    setAmplitudeCm(nextAmp);
    setPhi(nextPhi);
    harmonicParamsRef.current = {
      ...harmonicParamsRef.current,
      amplitudeCm: nextAmp,
      phi: nextPhi,
    };
    const init = createInitialHarmonicState(nextPhi);
    harmonicStateRef.current = init;
    const s1 = evaluateHarmonic(init, harmonicParamsRef.current);
    const s2 = evaluateHarmonic(
      init,
      harmonicParamsRef.current,
      harmonicParamsRef.current.deltaPhi
    );
    harmonicHistoryRef.current = [
      { t: s1.t, x: s1.x, v: s1.v, a: s1.a, x2: s2.x },
    ];
    drawNow();
    updateReadoutDom();
  };

  const getPointerPendulumContext = (e: PointerEvent<HTMLCanvasElement>) => {
    const { x: px, y: py } = clientToWorld(e.clientX, e.clientY);
    const size = canvasSizeRef.current;
    const pp = pendulumParamsRef.current;
    const opts = pendulumOptionsRef.current;
    const geom = getPendulumGeometry(
      size,
      pp,
      pendulumStateRef.current.theta,
      opts
    );
    return { px, py, geom, hasGraph: opts.showGraph };
  };

  const applyPendulumDrag = (px: number, py: number, pivotX: number, pivotY: number) => {
    const dx = px - pivotX;
    const dy = py - pivotY;
    let rawDeg: number;
    if (dy <= 4) {
      rawDeg = dx >= 0 ? PENDULUM_MAX_ANGLE_DEG : -PENDULUM_MAX_ANGLE_DEG;
    } else {
      rawDeg = Math.atan2(dx, dy) * RAD_TO_DEG;
    }
    const clampedDeg = Math.round(
      Math.max(-PENDULUM_MAX_ANGLE_DEG, Math.min(PENDULUM_MAX_ANGLE_DEG, rawDeg))
    );
    const roundedMag = Math.max(
      2,
      Math.min(PENDULUM_MAX_ANGLE_DEG, Math.abs(clampedDeg))
    );
    const sign: 1 | -1 = clampedDeg < 0 ? -1 : 1;
    pendulumReleaseSignRef.current = sign;
    setPendulumInitAngleDeg(roundedMag);
    pendulumParamsRef.current = {
      ...pendulumParamsRef.current,
      initialAngleDeg: roundedMag,
    };

    const heldState: PendulumState = {
      t: 0,
      theta: clampedDeg * DEG_TO_RAD,
      omegaTheta: 0,
    };
    pendulumStateRef.current = heldState;
    const sample = evaluatePendulum(heldState, pendulumParamsRef.current);
    pendulumHistoryRef.current = [
      {
        t: sample.t,
        alphaDeg: sample.alphaDeg,
        sCm: sample.arcCm,
        vMs: sample.signedVelocityMs,
      },
    ];
    drawNow();
    updateReadoutDom();
  };

  const handleCanvasPointerDown = (e: PointerEvent<HTMLCanvasElement>) => {
    const m = modeRef.current.mainMode;
    if (m === 'harmonic') {
      const { px, py, geom, massY } = getPointerHarmonicContext(e);
      const dist = Math.hypot(px - geom.springX, py - massY);
      if (dist <= geom.bobRadius + 16) {
        e.currentTarget.setPointerCapture(e.pointerId);
        isDraggingBobRef.current = true;
        isHoveringBobRef.current = true;
        hasInteractedBobRef.current = true;
        setBobCursor('grabbing');
        applyBobDragY(py, geom.centerY, geom.pxPerCm);
      }
      return;
    }

    if (m === 'pendulum') {
      const { px, py, geom } = getPointerPendulumContext(e);
      const dist = Math.hypot(px - geom.bobX, py - geom.bobY);
      if (dist <= geom.bobRadius + 18) {
        e.currentTarget.setPointerCapture(e.pointerId);
        isDraggingBobRef.current = true;
        isHoveringBobRef.current = true;
        hasInteractedPendulumRef.current = true;
        setBobCursor('grabbing');
        applyPendulumDrag(px, py, geom.pivotX, geom.pivotY);
      }
    }
  };

  const handleCanvasPointerMove = (e: PointerEvent<HTMLCanvasElement>) => {
    const m = modeRef.current.mainMode;
    if (m !== 'harmonic' && m !== 'pendulum') {
      if (isHoveringBobRef.current || hoverCanvasPosRef.current !== null) {
        isHoveringBobRef.current = false;
        hoverCanvasPosRef.current = null;
        setBobCursor('default');
      }
      return;
    }

    if (m === 'harmonic') {
      const { px, py, geom, massY, hasGraph } = getPointerHarmonicContext(e);
      if (isDraggingBobRef.current) {
        hoverCanvasPosRef.current = null;
        applyBobDragY(py, geom.centerY, geom.pxPerCm);
        return;
      }

      const hoveredBob = Math.hypot(px - geom.springX, py - massY) <= geom.bobRadius + 16;
      const insideGraph =
        hasGraph &&
        px >= geom.graphX + 2 &&
        px <= geom.graphX + geom.graphW - 10 &&
        py >= geom.graphTop &&
        py <= geom.graphTop + geom.graphH;

      let needsRepaint = false;
      if (hoveredBob !== isHoveringBobRef.current) {
        isHoveringBobRef.current = hoveredBob;
        needsRepaint = true;
      }

      if (insideGraph && !hoveredBob) {
        hoverCanvasPosRef.current = { x: px, y: py };
        needsRepaint = true;
      } else if (hoverCanvasPosRef.current !== null) {
        hoverCanvasPosRef.current = null;
        needsRepaint = true;
      }

      const nextCursor = hoveredBob ? 'grab' : insideGraph ? 'crosshair' : 'default';
      setBobCursor((prev) => (prev === nextCursor ? prev : nextCursor));

      if (needsRepaint) {
        requestRender();
      }
      return;
    }

    // Pendulum hover / drag + graph crosshair
    const { px, py, geom, hasGraph } = getPointerPendulumContext(e);
    if (isDraggingBobRef.current) {
      hoverCanvasPosRef.current = null;
      applyPendulumDrag(px, py, geom.pivotX, geom.pivotY);
      return;
    }

    const hoveredBob = Math.hypot(px - geom.bobX, py - geom.bobY) <= geom.bobRadius + 18;
    const insideGraph =
      hasGraph &&
      px >= geom.graphX + 2 &&
      px <= geom.graphX + geom.graphW - 10 &&
      py >= geom.graphTop &&
      py <= geom.graphTop + geom.graphH;

    let needsRepaint = false;
    if (hoveredBob !== isHoveringBobRef.current) {
      isHoveringBobRef.current = hoveredBob;
      needsRepaint = true;
    }

    if (insideGraph && !hoveredBob) {
      hoverCanvasPosRef.current = { x: px, y: py };
      needsRepaint = true;
    } else if (hoverCanvasPosRef.current !== null) {
      hoverCanvasPosRef.current = null;
      needsRepaint = true;
    }

    const nextCursor = hoveredBob ? 'grab' : insideGraph ? 'crosshair' : 'default';
    setBobCursor((prev) => (prev === nextCursor ? prev : nextCursor));

    if (needsRepaint) {
      requestRender();
    }
  };

  const handleCanvasPointerUp = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!isDraggingBobRef.current) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    isDraggingBobRef.current = false;
    setBobCursor(isHoveringBobRef.current ? 'grab' : 'default');
    requestRender();
  };

  const handleCanvasPointerLeave = () => {
    if (isDraggingBobRef.current) return;
    const hadHover = isHoveringBobRef.current || hoverCanvasPosRef.current !== null;
    isHoveringBobRef.current = false;
    hoverCanvasPosRef.current = null;
    if (hadHover) {
      setBobCursor('default');
      requestRender();
    }
  };

  // Update initial phase immediately when φ slider changes
  const handlePhiChange = (nextPhi: number) => {
    setPhi(nextPhi);
    harmonicParamsRef.current = { ...harmonicParamsRef.current, phi: nextPhi };
    const init = createInitialHarmonicState(nextPhi);
    harmonicStateRef.current = init;
    const s1 = evaluateHarmonic(init, harmonicParamsRef.current);
    const s2 = evaluateHarmonic(
      init,
      harmonicParamsRef.current,
      harmonicParamsRef.current.deltaPhi
    );
    harmonicHistoryRef.current = [
      { t: s1.t, x: s1.x, v: s1.v, a: s1.a, x2: s2.x },
    ];
    updateReadoutDom();
  };

  // Clear old harmonic history when ω changes so x(t), v(t), a(t) redraw smoothly without a kink
  const handleOmegaChange = (nextOmega: number) => {
    setOmega(nextOmega);
    harmonicParamsRef.current = { ...harmonicParamsRef.current, omega: nextOmega };
    const curr = harmonicStateRef.current;
    const s1 = evaluateHarmonic(curr, harmonicParamsRef.current);
    const s2 = evaluateHarmonic(
      curr,
      harmonicParamsRef.current,
      harmonicParamsRef.current.deltaPhi
    );
    harmonicHistoryRef.current = [
      { t: s1.t, x: s1.x, v: s1.v, a: s1.a, x2: s2.x },
    ];
    requestRender();
    updateReadoutDom();
  };

  // Update initial release angle immediately when α₀ slider changes
  const handlePendulumAngleChange = (nextDeg: number) => {
    pendulumReleaseSignRef.current = 1;
    setPendulumInitAngleDeg(nextDeg);
    pendulumParamsRef.current = {
      ...pendulumParamsRef.current,
      initialAngleDeg: nextDeg,
    };
    const init = createInitialPendulumState(nextDeg, 1);
    pendulumStateRef.current = init;
    const sample = evaluatePendulum(init, pendulumParamsRef.current);
    pendulumHistoryRef.current = [
      {
        t: sample.t,
        alphaDeg: sample.alphaDeg,
        sCm: sample.arcCm,
        vMs: sample.signedVelocityMs,
      },
    ];
    requestRender();
    updateReadoutDom();
  };

  const handleMainModeChange = (nextMode: MainMode) => {
    if (nextMode === mainMode) return;
    isDraggingBobRef.current = false;
    isHoveringBobRef.current = false;
    hoverCanvasPosRef.current = null;
    setBobCursor('default');
    setMainMode(nextMode);
    modeRef.current = { mainMode: nextMode, dampedSubMode };
    resetCurrentSimulation(nextMode, dampedSubMode);
    updateReadoutDom();
  };

  const handleDampedSubModeChange = (nextSub: DampedSubMode) => {
    if (nextSub === dampedSubMode) return;
    setDampedSubMode(nextSub);
    modeRef.current = { mainMode, dampedSubMode: nextSub };
    resetCurrentSimulation(mainMode, nextSub);
    updateReadoutDom();
  };

  const handleDampingPreset = (presetZeta: number) => {
    setZetaDamped(presetZeta);
    dampedParamsRef.current = {
      ...dampedParamsRef.current,
      zeta: presetZeta,
    };
    resetCurrentSimulation('damped-resonance', 'damped', presetZeta);
    updateReadoutDom();
  };

  const readoutLabels =
    mainMode === 'harmonic'
      ? [
          { key: 't', color: 'var(--ink-primary)' },
          { key: 'x', color: 'var(--phys-blue)' },
          { key: 'v', color: 'var(--phys-red)' },
          { key: 'a', color: 'var(--phys-green)' },
        ]
      : mainMode === 'pendulum'
        ? [
            { key: 'α', color: 'var(--phys-blue)' },
            { key: 'T', color: 'var(--ink-primary)' },
            { key: 'v', color: 'var(--phys-red)' },
          ]
        : dampedSubMode === 'damped'
          ? [
              { key: 't', color: 'var(--ink-primary)' },
              { key: 'x', color: 'var(--phys-blue)' },
              { key: 'v', color: 'var(--phys-red)' },
              { key: 'Độ cản', color: 'var(--phys-amber)' },
            ]
          : [
              { key: 'f', color: 'var(--phys-amber)' },
              { key: 'f₀', color: 'var(--phys-red)' },
              { key: 'A đo', color: 'var(--phys-blue)' },
              { key: 'A ổn định', color: 'var(--ink-muted)' },
            ];

  const readoutRefs = [readout1Ref, readout2Ref, readout3Ref, readout4Ref];

  const canvasCursorClass =
    bobCursor === 'grabbing'
      ? 'cursor-grabbing'
      : bobCursor === 'grab'
        ? 'cursor-grab'
        : bobCursor === 'crosshair'
          ? 'cursor-crosshair'
          : 'cursor-default';

  return (
    <div className="flex-1 min-h-0 min-w-0 flex overflow-hidden">
      {/* Main Interactive Canvas Stage */}
      <div
        ref={containerRef}
        data-testid="oscillation-stage"
        className="flex-1 min-h-0 min-w-0 relative bg-[var(--bg-canvas)] overflow-hidden"
      >
        <canvas
          ref={canvasRef}
          data-testid="oscillation-canvas"
          onPointerDown={handleCanvasPointerDown}
          onPointerMove={handleCanvasPointerMove}
          onPointerUp={handleCanvasPointerUp}
          onPointerCancel={handleCanvasPointerUp}
          onPointerLeave={handleCanvasPointerLeave}
          className={`block w-full h-full touch-none ${canvasCursorClass}`}
        />

        {/* Top-left compact floating live numeric readout strip */}
        <div
          aria-label="Thông số tức thời"
          className="absolute top-3 left-4 flex items-center gap-3.5 px-3 py-1.5 bg-[var(--bg-panel)]/95 border border-[var(--hairline-strong)] rounded-[3px] pointer-events-none"
        >
          {readoutLabels.map((item, idx) => (
            <div key={item.key} className="flex items-baseline gap-1.5">
              <span
                className="text-[11.5px] font-semibold"
                style={{ color: item.color }}
              >
                {item.key}
              </span>
              <span
                ref={readoutRefs[idx]}
                className="font-mono-tabular text-[12px] font-medium text-[var(--ink-primary)] min-w-[54px]"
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
        {/* 3-Segment Mode Switcher */}
        <div
          role="tablist"
          aria-label="Chế độ mô phỏng"
          className="flex items-center gap-0.5 p-0.5 bg-[var(--tab-rail)] border border-[var(--hairline)] rounded-[3px] shrink-0"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mainMode === 'harmonic'}
            onClick={() => handleMainModeChange('harmonic')}
            className={`h-7 px-2 shrink-0 text-[11.5px] font-medium rounded-[2px] whitespace-nowrap transition-colors cursor-pointer ${
              mainMode === 'harmonic'
                ? 'bg-[var(--tab-active-bg)] text-[var(--ink-primary)] font-semibold border border-[var(--tab-active-border)] shadow-xs'
                : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)] border border-transparent'
            }`}
          >
            Lò xo
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mainMode === 'pendulum'}
            onClick={() => handleMainModeChange('pendulum')}
            className={`h-7 flex-1 min-w-0 px-1.5 text-[11.5px] font-medium rounded-[2px] whitespace-nowrap transition-colors cursor-pointer ${
              mainMode === 'pendulum'
                ? 'bg-[var(--tab-active-bg)] text-[var(--ink-primary)] font-semibold border border-[var(--tab-active-border)] shadow-xs'
                : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)] border border-transparent'
            }`}
          >
            Con lắc đơn
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mainMode === 'damped-resonance'}
            onClick={() => handleMainModeChange('damped-resonance')}
            className={`h-7 px-2 shrink-0 text-[11.5px] font-medium rounded-[2px] whitespace-nowrap transition-colors cursor-pointer ${
              mainMode === 'damped-resonance'
                ? 'bg-[var(--tab-active-bg)] text-[var(--ink-primary)] font-semibold border border-[var(--tab-active-border)] shadow-xs'
                : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)] border border-transparent'
            }`}
          >
            Tắt dần
          </button>
        </div>

        {mainMode === 'harmonic' ? (
          <>
            {/* Quick ω preset chips */}
            <div className="grid grid-cols-3 gap-1 shrink-0">
              {OMEGA_PRESETS.map((preset) => {
                const active = Math.abs(omega - preset.value) < 0.05;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => handleOmegaChange(preset.value)}
                    className={`h-7 px-1 text-[10.5px] font-medium rounded-[3px] border whitespace-nowrap transition-colors cursor-pointer ${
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

            {/* Mode 1 Sliders */}
            <div className="flex flex-col gap-2">
              <Slider
                label="Biên độ A"
                value={amplitudeCm}
                min={2}
                max={15}
                step={0.5}
                unit="cm"
                formatValue={(v) => v.toFixed(1)}
                onChange={setAmplitudeCm}
              />
              <Slider
                label="Tần số góc ω"
                value={omega}
                min={0.5}
                max={6.0}
                step={0.1}
                unit="rad/s"
                formatValue={(v) => v.toFixed(1)}
                onChange={handleOmegaChange}
              />
              <Slider
                label="Pha ban đầu φ"
                value={phi}
                min={-Math.PI}
                max={Math.PI}
                step={Math.PI / 12}
                unit="rad"
                formatValue={formatPiAngle}
                onChange={handlePhiChange}
              />
            </div>

            <div className="h-px bg-[var(--hairline)] shrink-0" />

            {/* Teacher Progressive-Disclosure Toggles */}
            <div className="flex flex-col gap-0.5">
              <span className="text-[11px] font-semibold text-[var(--ink-muted)] mb-0.5">
                Hiển thị
              </span>
              <Toggle
                label="Vectơ v, a"
                checked={showVectors}
                accentColor="var(--phys-red)"
                onChange={setShowVectors}
              />
              <Toggle
                label="Đồ thị x(t)"
                checked={showGraphX}
                accentColor="var(--phys-blue)"
                onChange={setShowGraphX}
              />
              <Toggle
                label="Đồ thị v, a"
                checked={showGraphVA}
                accentColor="var(--phys-green)"
                onChange={setShowGraphVA}
              />
              <Toggle
                label="Năng lượng"
                checked={showEnergy}
                accentColor="var(--phys-amber)"
                onChange={setShowEnergy}
              />
              <Toggle
                label="So sánh 2 con lắc"
                checked={showCompare}
                accentColor="var(--phys-amber)"
                onChange={setShowCompare}
              />
            </div>

            {showCompare && (
              <>
                <div className="h-px bg-[var(--hairline)] shrink-0" />
                <Slider
                  label="Độ lệch pha Δφ"
                  value={deltaPhi}
                  min={-Math.PI}
                  max={Math.PI}
                  step={Math.PI / 12}
                  unit="rad"
                  formatValue={formatPiAngle}
                  onChange={setDeltaPhi}
                />
              </>
            )}
          </>
        ) : mainMode === 'pendulum' ? (
          <>
            {/* Simple Pendulum Sliders */}
            <div className="flex flex-col gap-2">
              <Slider
                label="Chiều dài dây l"
                value={pendulumLengthM}
                min={0.4}
                max={2.0}
                step={0.05}
                unit="m"
                formatValue={(v) => v.toFixed(2)}
                onChange={setPendulumLengthM}
              />
              <Slider
                label="Khối lượng m"
                value={pendulumMassG}
                min={100}
                max={1000}
                step={50}
                unit="g"
                formatValue={(v) => v.toFixed(0)}
                onChange={setPendulumMassG}
              />
              <Slider
                label="Góc lệch ban đầu α₀"
                value={pendulumInitAngleDeg}
                min={2}
                max={45}
                step={1}
                unit="°"
                formatValue={(v) => v.toFixed(0)}
                onChange={handlePendulumAngleChange}
              />
            </div>

            <div className="h-px bg-[var(--hairline)] shrink-0" />

            {/* Gravitational acceleration presets */}
            <div className="flex flex-col gap-1.5 shrink-0">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-[var(--ink-muted)]">
                  Gia tốc trọng trường g
                </span>
                <span className="font-mono-tabular text-[11px] font-medium text-[var(--ink-primary)]">
                  {pendulumGravity.toFixed(2)}{' '}
                  <span className="text-[10.5px] text-[var(--ink-muted)]">m/s²</span>
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1">
                {PENDULUM_GRAVITY_PRESETS.map((preset) => {
                  const active = Math.abs(pendulumGravity - preset.g) < 0.05;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setPendulumGravity(preset.g)}
                      className={`h-10 px-1 flex flex-col items-center justify-center leading-tight rounded-[3px] border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[var(--phys-blue)] text-white border-[var(--phys-blue)]'
                          : 'bg-[var(--bg-subtle)] text-[var(--ink-primary)] border-[var(--hairline)] hover:border-[var(--hairline-strong)]'
                      }`}
                    >
                      <span className="text-[10.5px] font-medium whitespace-nowrap">
                        {preset.label}
                      </span>
                      <span
                        className={`font-mono-tabular text-[10px] ${
                          active ? 'text-white/90' : 'text-[var(--ink-muted)]'
                        }`}
                      >
                        {preset.g.toFixed(2)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="h-px bg-[var(--hairline)] shrink-0" />

            {/* Pendulum Display Toggles (max 3) */}
            <div className="flex flex-col gap-0.5">
              <span className="text-[11px] font-semibold text-[var(--ink-muted)] mb-0.5">
                Hiển thị
              </span>
              <Toggle
                label="Vectơ lực (P, T)"
                checked={showPendulumVectors}
                accentColor="var(--phys-red)"
                onChange={setShowPendulumVectors}
              />
              <Toggle
                label="Đồ thị α(t)"
                checked={showPendulumGraph}
                accentColor="var(--phys-blue)"
                onChange={setShowPendulumGraph}
              />
              <Toggle
                label="Năng lượng"
                checked={showPendulumEnergy}
                accentColor="var(--phys-amber)"
                onChange={setShowPendulumEnergy}
              />
            </div>
          </>
        ) : (
          <>
            {/* Mode 2 Sub-Mode Switcher */}
            <div
              role="tablist"
              aria-label="Phân loại dao động"
              className="grid grid-cols-2 p-0.5 bg-[var(--tab-rail)] border border-[var(--hairline)] rounded-[3px] shrink-0"
            >
              <button
                type="button"
                role="tab"
                aria-selected={dampedSubMode === 'damped'}
                onClick={() => handleDampedSubModeChange('damped')}
                className={`h-7 text-[12px] font-medium rounded-[2px] whitespace-nowrap transition-colors cursor-pointer ${
                  dampedSubMode === 'damped'
                    ? 'bg-[var(--tab-active-bg)] text-[var(--ink-primary)] font-semibold border border-[var(--tab-active-border)] shadow-xs'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)] border border-transparent'
                }`}
              >
                Tắt dần
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={dampedSubMode === 'resonance'}
                onClick={() => handleDampedSubModeChange('resonance')}
                className={`h-7 text-[12px] font-medium rounded-[2px] whitespace-nowrap transition-colors cursor-pointer ${
                  dampedSubMode === 'resonance'
                    ? 'bg-[var(--tab-active-bg)] text-[var(--ink-primary)] font-semibold border border-[var(--tab-active-border)] shadow-xs'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)] border border-transparent'
                }`}
              >
                Cộng hưởng
              </button>
            </div>

            {dampedSubMode === 'damped' ? (
              <>
                {/* Quick damping medium presets */}
                <div className="grid grid-cols-3 gap-1 shrink-0">
                  {DAMPING_PRESETS.map((preset) => {
                    const active = Math.abs(zetaDamped - preset.value) < 0.006;
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => handleDampingPreset(preset.value)}
                        className={`h-7 px-1 text-[11px] font-medium rounded-[3px] border whitespace-nowrap transition-colors cursor-pointer ${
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

                <div className="flex flex-col gap-2">
                  <Slider
                    label="Biên độ đầu A₀"
                    value={initialAmpCm}
                    min={4}
                    max={15}
                    step={0.5}
                    unit="cm"
                    formatValue={(v) => v.toFixed(1)}
                    onChange={(val) => {
                      setInitialAmpCm(val);
                      dampedParamsRef.current = {
                        ...dampedParamsRef.current,
                        initialAmplitudeCm: val,
                      };
                      resetCurrentSimulation('damped-resonance', 'damped');
                    }}
                  />
                  <Slider
                    label="Tần số riêng f₀"
                    value={f0}
                    min={0.4}
                    max={1.8}
                    step={0.05}
                    unit="Hz"
                    formatValue={(v) => v.toFixed(2)}
                    onChange={setF0}
                  />
                  <Slider
                    label="Độ cản môi trường"
                    value={zetaDamped}
                    min={0}
                    max={0.35}
                    step={0.01}
                    formatValue={(v) => v.toFixed(2)}
                    onChange={setZetaDamped}
                  />
                </div>

                <div className="h-px bg-[var(--hairline)] shrink-0" />

                <div className="flex flex-col gap-0.5">
                  <span className="text-[11px] font-semibold text-[var(--ink-muted)] mb-0.5">
                    Hiển thị
                  </span>
                  <Toggle
                    label="Đường bao tắt dần"
                    checked={showEnvelope}
                    accentColor="var(--phys-amber)"
                    onChange={setShowEnvelope}
                  />
                  <Toggle
                    label="Vectơ v, a"
                    checked={showDampedVectors}
                    accentColor="var(--phys-red)"
                    onChange={setShowDampedVectors}
                  />
                </div>
              </>
            ) : (
              <>
                <div className="flex flex-col gap-2 pt-0.5">
                  <Slider
                    label="Tần số ngoại lực f"
                    value={fDrive}
                    min={0.2}
                    max={2.2}
                    step={0.02}
                    unit="Hz"
                    formatValue={(v) => v.toFixed(2)}
                    onChange={setFDrive}
                  />
                  <Slider
                    label="Tần số riêng f₀"
                    value={f0}
                    min={0.6}
                    max={1.6}
                    step={0.05}
                    unit="Hz"
                    formatValue={(v) => v.toFixed(2)}
                    onChange={setF0}
                  />
                  <Slider
                    label="Độ cản môi trường"
                    value={zetaResonance}
                    min={0.04}
                    max={0.35}
                    step={0.01}
                    formatValue={(v) => v.toFixed(2)}
                    onChange={setZetaResonance}
                  />
                </div>

                <button
                  type="button"
                  onClick={() => setFDrive(f0)}
                  className="h-8 w-full text-[12px] font-medium text-[var(--phys-blue)] bg-[var(--bg-subtle)] hover:bg-[var(--bg-app)] border border-[var(--hairline-strong)] rounded-[3px] transition-colors cursor-pointer shrink-0"
                >
                  Đặt f = f₀
                </button>

                <div className="h-px bg-[var(--hairline)] shrink-0" />

                <div className="flex flex-col gap-0.5">
                  <span className="text-[11px] font-semibold text-[var(--ink-muted)] mb-0.5">
                    Hiển thị
                  </span>
                  <Toggle
                    label="Đồ thị cộng hưởng"
                    checked={showResonanceCurve}
                    accentColor="var(--phys-blue)"
                    onChange={setShowResonanceCurve}
                  />
                </div>
              </>
            )}
          </>
        )}
      </ControlPanel>
    </div>
  );
}
