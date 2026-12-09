import { useCallback, useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { RotateCcw, Trash2 } from 'lucide-react';
import { ControlPanel } from '../../components/ControlPanel';
import { PlaybackBar } from '../../components/PlaybackBar';
import { Slider } from '../../components/Slider';
import { Toggle } from '../../components/Toggle';
import { ZoomControls } from '../../components/ZoomControls';
import { useTheme } from '../../contexts/ThemeContext';
import { usePhysicsCanvas } from '../../hooks/usePhysicsCanvas';

const ELECTRIC_FIELD_SPEED_PRESETS = [0.2, 0.5, 1, 2];
import {
  computeBeamTrajectory,
  computeCoulombForces,
  computeDiscreteWorkIntegral,
  computeElectricFieldAt,
  createChargePreset,
  createInitialCapacitorState,
  DIELECTRIC_MATERIALS,
  evaluateCapacitor,
  evaluateCapacitorCombo,
  formatCapacitance,
  formatChargeNanoC,
  formatEnergyCap,
  formatMicroC,
  formatMicroF,
  formatMilliJ,
  getParticleSpeedConfig,
  stepCapacitor,
  type CapacitorComboTopology,
  type CapacitorParams,
  type CapacitorState,
  type CapacitorSwitchMode,
  type ChargePresetId,
  type DielectricMaterialId,
  type ParticleKind,
  type PathPoint,
  type PointCharge,
} from '../../physics/electricField.physics';
import { setMaterialsDpr } from '../../render/materials';
import type { CanvasSize } from '../../types/lab.types';
import {
  getCapacitorGeometry,
  renderCapacitorComboScene,
  renderCapacitorScene,
  type CapacitorHistoryPoint,
} from './capacitor.renderer';
import {
  getChargeFieldGeometry,
  renderChargesScene,
  stepDielectricNeedles,
  type FieldVizMode,
} from './charges.renderer';
import {
  getUniformChamberRects,
  renderUniformFieldScene,
  type UniformInnerMode,
} from './uniformField.renderer';

type ElectricSubMode = 'charges' | 'uniform' | 'capacitor';

interface ElectricFieldLabProps {
  isPanelOpen: boolean;
}

const SUBSCRIPTS = ['₁', '₂', '₃', '₄'];
const PRESETS: Array<{ id: ChargePresetId; label: string }> = [
  { id: 'single', label: '1 điện tích' },
  { id: 'same-sign', label: '2 cùng dấu' },
  { id: 'dipole', label: '2 trái dấu' },
  { id: 'three', label: '3 điện tích' },
];

const FIELD_VIZ_OPTIONS: Array<{ id: FieldVizMode; label: string; title: string }> = [
  { id: 'lines', label: 'Đường sức', title: 'Đường sức điện' },
  { id: 'vectors', label: 'Lưới vectơ', title: 'Lưới vectơ cường độ điện trường' },
  { id: 'needles', label: 'Điện phổ', title: 'Điện phổ (Mạt cưa)' },
];

const DEFAULT_POINT_M: PathPoint = { xM: 0.055, yM: 0.032 };
const DEFAULT_POINT_N: PathPoint = { xM: 0.245, yM: -0.028 };

function formatECompact(eVm: number): string {
  if (eVm >= 1e6) return `${(eVm / 1e6).toFixed(2)} MV/m`;
  if (eVm >= 1e3) return `${(eVm / 1e3).toFixed(1)} kV/m`;
  return `${eVm.toFixed(0)} V/m`;
}

function formatFCompact(fN: number): string {
  if (fN >= 10) return `${fN.toFixed(1)} N`;
  if (fN >= 0.05) return `${fN.toFixed(2)} N`;
  return `${(fN * 1e3).toFixed(1)} mN`;
}

export function ElectricFieldLab({ isPanelOpen }: ElectricFieldLabProps) {
  const { isDark } = useTheme();
  const [subMode, setSubMode] = useState<ElectricSubMode>('charges');

  // Mode 1: Charges & Field Visualization
  const [charges, setCharges] = useState<PointCharge[]>(() =>
    createChargePreset('dipole')
  );
  const [activePreset, setActivePreset] = useState<ChargePresetId | null>('dipole');
  const [selectedChargeId, setSelectedChargeId] = useState<number | null>(1);
  const [draggingChargeId, setDraggingChargeId] = useState<number | null>(null);
  const [hoveringChargeId, setHoveringChargeId] = useState<number | null>(null);
  const [showChargeHint, setShowChargeHint] = useState(true);
  const [showCoulombForce, setShowCoulombForce] = useState(true);
  const [fieldVizMode, setFieldVizMode] = useState<FieldVizMode>('lines');
  const [showSensor, setShowSensor] = useState(false);
  const [sensorPos, setSensorPos] = useState({ xM: 0, yM: 0.22 });
  const [isDraggingSensor, setIsDraggingSensor] = useState(false);
  const [isHoveringSensor, setIsHoveringSensor] = useState(false);
  const nextChargeIdRef = useRef(10);

  // Mode 2: Uniform Field (Parallel Plates)
  const [innerMode, setInnerMode] = useState<UniformInnerMode>('beam');
  const [voltageV, setVoltageV] = useState(40);
  const [spacingCm, setSpacingCm] = useState(10);
  const [particle, setParticle] = useState<ParticleKind>('electron');
  const [v0Scaled, setV0Scaled] = useState(
    () => getParticleSpeedConfig('electron').defaultVal
  );
  const [compareGravity, setCompareGravity] = useState(false);

  // Mode 2b: Path-Independent Work
  const [testChargeMicroC, setTestChargeMicroC] = useState(2.0);
  const [pointM, setPointM] = useState<PathPoint>(DEFAULT_POINT_M);
  const [pointN, setPointN] = useState<PathPoint>(DEFAULT_POINT_N);
  const [drawnPath, setDrawnPath] = useState<PathPoint[]>([DEFAULT_POINT_M]);
  const [reachedN, setReachedN] = useState(false);
  const [isDrawingPath, setIsDrawingPath] = useState(false);
  const [isNearNSnap, setIsNearNSnap] = useState(false);
  const [showEquipotentials, setShowEquipotentials] = useState(true);

  // Mode 3: Parallel-Plate Capacitor & Series/Parallel Combo (Lesson 21)
  const [capInnerMode, setCapInnerMode] = useState<'single' | 'combo'>('single');
  const [capSwitchMode, setCapSwitchMode] = useState<CapacitorSwitchMode>('charge');
  const [capSourceV, setCapSourceV] = useState(9.0);
  const [capSpacingMm, setCapSpacingMm] = useState(4.0);
  const [capAreaCm2, setCapAreaCm2] = useState(200);
  const [capMaterialId, setCapMaterialId] = useState<DielectricMaterialId>('air');
  const [capSlabVisualMat, setCapSlabVisualMat] =
    useState<Exclude<DielectricMaterialId, 'air'>>('glass');
  const [showCapFieldLines, setShowCapFieldLines] = useState(true);
  const [showCapGraph, setShowCapGraph] = useState(true);
  const [isHoveringSlab, setIsHoveringSlab] = useState(false);
  const [isDraggingSlab, setIsDraggingSlab] = useState(false);
  const [showSlabHint, setShowSlabHint] = useState(true);
  const [hoveredSwitchZone, setHoveredSwitchZone] =
    useState<CapacitorSwitchMode | null>(null);

  // Mode 3b: Series / Parallel Capacitor Combination
  const [comboTopology, setComboTopology] = useState<CapacitorComboTopology>('series');
  const [comboVoltageV, setComboVoltageV] = useState(12);
  const [comboC1, setComboC1] = useState(20);
  const [comboC2, setComboC2] = useState(60);

  // Direct DOM refs for compact top-left readout strip
  const readout1Ref = useRef<HTMLSpanElement | null>(null);
  const readout2Ref = useRef<HTMLSpanElement | null>(null);
  const readout3Ref = useRef<HTMLSpanElement | null>(null);
  const readout4Ref = useRef<HTMLSpanElement | null>(null);

  // Mutable animation refs (decoupled 60fps loop)
  const beamProgressRef = useRef(0);
  const beamPauseTimerRef = useRef(0);
  const canvasSizeRef = useRef<CanvasSize>({ width: 0, height: 0, dpr: 1 });

  // Capacitor mutable simulation state refs
  const capInsertionFracRef = useRef(0);
  const capTargetInsertRef = useRef<number | null>(null);
  const capSlabGrabOffsetXRef = useRef(0);
  const capStateRef = useRef<CapacitorState>(createInitialCapacitorState(0));
  const capHistoryRef = useRef<CapacitorHistoryPoint[]>([]);
  const capSubStepCountRef = useRef(0);

  const speedCfg = getParticleSpeedConfig(particle);
  const v0Ms = v0Scaled * speedCfg.scale;

  // Keep M, N, and drawn path strictly inside plates whenever spacing changes
  const handleSpacingChange = (newSpacingCm: number) => {
    setSpacingCm(newSpacingCm);
    const maxY = (newSpacingCm / 100) * 0.42;
    const clampPt = (p: PathPoint): PathPoint => ({
      xM: p.xM,
      yM: Math.max(-maxY, Math.min(maxY, p.yM)),
    });
    setPointM((p) => clampPt(p));
    setPointN((p) => clampPt(p));
    setDrawnPath((path) => path.map(clampPt));
  };

  const stateRef = useRef({
    isDark,
    subMode,
    charges,
    selectedChargeId,
    draggingChargeId,
    hoveringChargeId,
    showChargeHint,
    showCoulombForce,
    fieldVizMode,
    showSensor,
    sensorPos,
    isDraggingSensor,
    isHoveringSensor,
    innerMode,
    voltageV,
    spacingCm,
    particle,
    v0Ms,
    compareGravity,
    testChargeMicroC,
    pointM,
    pointN,
    drawnPath,
    reachedN,
    isDrawingPath,
    isNearNSnap,
    showEquipotentials,
    capInnerMode,
    capSwitchMode,
    capSourceV,
    capSpacingMm,
    capAreaCm2,
    capMaterialId,
    capSlabVisualMat,
    showCapFieldLines,
    showCapGraph,
    isHoveringSlab,
    isDraggingSlab,
    showSlabHint,
    hoveredSwitchZone,
    comboTopology,
    comboVoltageV,
    comboC1,
    comboC2,
  });

  stateRef.current = {
    isDark,
    subMode,
    charges,
    selectedChargeId,
    draggingChargeId,
    hoveringChargeId,
    showChargeHint,
    showCoulombForce,
    fieldVizMode,
    showSensor,
    sensorPos,
    isDraggingSensor,
    isHoveringSensor,
    innerMode,
    voltageV,
    spacingCm,
    particle,
    v0Ms,
    compareGravity,
    testChargeMicroC,
    pointM,
    pointN,
    drawnPath,
    reachedN,
    isDrawingPath,
    isNearNSnap,
    showEquipotentials,
    capInnerMode,
    capSwitchMode,
    capSourceV,
    capSpacingMm,
    capAreaCm2,
    capMaterialId,
    capSlabVisualMat,
    showCapFieldLines,
    showCapGraph,
    isHoveringSlab,
    isDraggingSlab,
    showSlabHint,
    hoveredSwitchZone,
    comboTopology,
    comboVoltageV,
    comboC1,
    comboC2,
  };

  const getCurrentCapacitorParams = useCallback((): CapacitorParams => {
    const s = stateRef.current;
    return {
      sourceVoltageV: s.capSourceV,
      spacingMm: s.capSpacingMm,
      areaCm2: s.capAreaCm2,
      materialId: s.capMaterialId,
      insertionFrac: capInsertionFracRef.current,
      switchMode: s.capSwitchMode,
    };
  }, []);

  const step = useCallback(
    (dt: number) => {
      const s = stateRef.current;
      if (s.subMode === 'uniform' && s.innerMode === 'beam') {
        const flightVisualSec = 1.45;
        if (beamProgressRef.current < 1) {
          beamProgressRef.current = Math.min(
            1,
            beamProgressRef.current + dt / flightVisualSec
          );
          beamPauseTimerRef.current = 0;
        } else {
          // Brief pause at end of trajectory, then relaunch automatically
          beamPauseTimerRef.current += dt;
          if (beamPauseTimerRef.current >= 0.65) {
            beamProgressRef.current = 0;
            beamPauseTimerRef.current = 0;
          }
        }
      } else if (s.subMode === 'capacitor' && s.capInnerMode === 'single') {
        // Smoothly glide dielectric slab when triggered by material preset buttons
        if (capTargetInsertRef.current !== null && !s.isDraggingSlab) {
          const target = capTargetInsertRef.current;
          const diff = target - capInsertionFracRef.current;
          if (Math.abs(diff) < 0.005) {
            capInsertionFracRef.current = target;
            capTargetInsertRef.current = null;
          } else {
            capInsertionFracRef.current += diff * Math.min(1, dt * 8.5);
          }
        }

        const capParams = getCurrentCapacitorParams();
        const next = stepCapacitor(capStateRef.current, capParams, dt);
        capStateRef.current = next;

        capSubStepCountRef.current++;
        if (capSubStepCountRef.current % 4 === 0) {
          const sample = evaluateCapacitor(next, capParams);
          const hist = capHistoryRef.current;
          hist.push({
            t: sample.t,
            voltageV: sample.voltageV,
            chargeNanoC: sample.chargeC * 1e9,
          });
          if (hist.length > 420) {
            hist.splice(0, hist.length - 420);
          }
        }
      }
    },
    [getCurrentCapacitorParams]
  );

  const render = useCallback(
    (ctx: CanvasRenderingContext2D, size: CanvasSize) => {
      canvasSizeRef.current = size;
      setMaterialsDpr(size.dpr);
      const s = stateRef.current;

      if (s.subMode === 'charges') {
        renderChargesScene(ctx, size, {
          charges: s.charges,
          selectedChargeId: s.selectedChargeId,
          draggingChargeId: s.draggingChargeId,
          hoveringChargeId: s.hoveringChargeId,
          showChargeHint: s.showChargeHint,
          showCoulombForce: s.showCoulombForce,
          fieldVizMode: s.fieldVizMode,
          showSensor: s.showSensor,
          sensorPos: s.sensorPos,
          isDraggingSensor: s.isDraggingSensor,
          isHoveringSensor: s.isHoveringSensor,
          isDark: s.isDark,
        });
      } else if (s.subMode === 'capacitor') {
        if (s.capInnerMode === 'combo') {
          const comboParams = {
            topology: s.comboTopology,
            voltageV: s.comboVoltageV,
            c1MicroF: s.comboC1,
            c2MicroF: s.comboC2,
          };
          const comboRes = evaluateCapacitorCombo(comboParams);
          renderCapacitorComboScene(ctx, size, comboParams, comboRes, s.isDark);
        } else {
          const capParams = getCurrentCapacitorParams();
          const capSample = evaluateCapacitor(capStateRef.current, capParams);
          renderCapacitorScene(
            ctx,
            size,
            capParams,
            capStateRef.current,
            capSample,
            capHistoryRef.current,
            {
              showFieldLines: s.showCapFieldLines,
              showGraph: s.showCapGraph,
              isDark: s.isDark,
            },
            {
              slabMaterialId: s.capSlabVisualMat,
              isHoveringSlab: s.isHoveringSlab,
              isDraggingSlab: s.isDraggingSlab,
              showSlabHint: s.showSlabHint,
              hoveredSwitchZone: s.hoveredSwitchZone,
            }
          );
        }
      } else {
        renderUniformFieldScene(ctx, size, {
          innerMode: s.innerMode,
          voltageV: s.voltageV,
          spacingCm: s.spacingCm,
          beamParams: {
            voltageV: s.voltageV,
            spacingCm: s.spacingCm,
            particle: s.particle,
            v0Ms: s.v0Ms,
          },
          beamProgress: beamProgressRef.current,
          compareGravity: s.compareGravity,
          testChargeMicroC: s.testChargeMicroC,
          pointM: s.pointM,
          pointN: s.pointN,
          drawnPath: s.drawnPath,
          reachedN: s.reachedN,
          isDrawingPath: s.isDrawingPath,
          isNearNSnap: s.isNearNSnap,
          showEquipotentials: s.showEquipotentials,
          isDark: s.isDark,
        });
      }
    },
    [getCurrentCapacitorParams]
  );

  const updateReadoutDom = useCallback(() => {
    const s = stateRef.current;
    if (s.subMode === 'charges') {
      const { pairs, nets } = computeCoulombForces(s.charges);
      const primaryForce =
        s.charges.length === 2 && pairs.length > 0
          ? pairs[0].mag
          : nets.reduce((m, n) => Math.max(m, n.mag), 0);
      const sensorField = computeElectricFieldAt(
        s.sensorPos.xM,
        s.sensorPos.yM,
        s.charges
      );
      if (readout1Ref.current)
        readout1Ref.current.textContent = `${s.charges.length}`;
      if (readout2Ref.current)
        readout2Ref.current.textContent =
          s.charges.length >= 2 ? formatFCompact(primaryForce) : '—';
      if (readout3Ref.current)
        readout3Ref.current.textContent = s.showSensor
          ? formatECompact(sensorField.mag)
          : '—';
    } else if (s.subMode === 'capacitor') {
      if (s.capInnerMode === 'combo') {
        const comboRes = evaluateCapacitorCombo({
          topology: s.comboTopology,
          voltageV: s.comboVoltageV,
          c1MicroF: s.comboC1,
          c2MicroF: s.comboC2,
        });
        if (readout1Ref.current)
          readout1Ref.current.textContent = formatMicroF(comboRes.cEqMicroF);
        if (readout2Ref.current)
          readout2Ref.current.textContent = formatMicroC(comboRes.qEqMicroC);
        if (readout3Ref.current)
          readout3Ref.current.textContent = formatMilliJ(comboRes.wEqMilliJ);
      } else {
        const sample = evaluateCapacitor(
          capStateRef.current,
          getCurrentCapacitorParams()
        );
        if (readout1Ref.current)
          readout1Ref.current.textContent = formatCapacitance(sample.capacitanceF);
        if (readout2Ref.current)
          readout2Ref.current.textContent = formatChargeNanoC(sample.chargeC);
        if (readout3Ref.current)
          readout3Ref.current.textContent = `${sample.voltageV.toFixed(2)} V`;
        if (readout4Ref.current)
          readout4Ref.current.textContent = formatEnergyCap(sample.energyJ);
      }
    } else if (s.innerMode === 'beam') {
      const info = computeBeamTrajectory({
        voltageV: s.voltageV,
        spacingCm: s.spacingCm,
        particle: s.particle,
        v0Ms: s.v0Ms,
      });
      if (readout1Ref.current)
        readout1Ref.current.textContent = `${Math.abs(info.eyVm).toFixed(0)} V/m`;
      if (readout2Ref.current)
        readout2Ref.current.textContent = `${(info.yEndM * 100).toFixed(2)} cm`;
      if (readout3Ref.current)
        readout3Ref.current.textContent = `${(info.xEndM * 100).toFixed(1)} cm`;
    } else {
      const dM = s.spacingCm / 100;
      const eMag = Math.abs(s.voltageV / dM);
      const pathRes = computeDiscreteWorkIntegral(
        s.drawnPath.length >= 2 ? s.drawnPath : [s.pointM],
        s.testChargeMicroC,
        s.voltageV,
        s.spacingCm
      );
      const refRes = computeDiscreteWorkIntegral(
        [s.pointM, s.pointN],
        s.testChargeMicroC,
        s.voltageV,
        s.spacingCm
      );
      if (readout1Ref.current)
        readout1Ref.current.textContent = `${eMag.toFixed(0)} V/m`;
      if (readout2Ref.current)
        readout2Ref.current.textContent = `${pathRes.workPathMicroJ.toFixed(1)} μJ`;
      if (readout3Ref.current)
        readout3Ref.current.textContent = `${refRes.workAnalyticalMicroJ.toFixed(1)} μJ`;
    }
  }, [getCurrentCapacitorParams]);

  const handleReset = useCallback(() => {
    const s = stateRef.current;
    if (s.subMode === 'charges') {
      setCharges(createChargePreset('dipole'));
      setActivePreset('dipole');
      setSelectedChargeId(1);
      setSensorPos({ xM: 0, yM: 0.22 });
    } else if (s.subMode === 'capacitor') {
      if (s.capInnerMode === 'combo') {
        setComboTopology('series');
        setComboVoltageV(12);
        setComboC1(20);
        setComboC2(60);
      } else {
        setCapSwitchMode('charge');
        capStateRef.current = createInitialCapacitorState(0);
        capHistoryRef.current = [];
        capSubStepCountRef.current = 0;
      }
    } else if (s.innerMode === 'beam') {
      beamProgressRef.current = 0;
      beamPauseTimerRef.current = 0;
    } else {
      setDrawnPath([s.pointM]);
      setReachedN(false);
      setIsNearNSnap(false);
    }
  }, []);

  const { containerRef, canvasRef, playback, camera, clientToWorld, requestRender } = usePhysicsCanvas({
    step,
    render,
    onReset: handleReset,
    onReadoutTick: updateReadoutDom,
    initialPlaying: false,
    speedPresets: ELECTRIC_FIELD_SPEED_PRESETS,
  });

  // Auto-run playback in Beam and Single Capacitor modes; pause in static/drag/combo modes for 0% idle CPU
  const isDynamicModeActive =
    (subMode === 'uniform' && innerMode === 'beam') ||
    (subMode === 'capacitor' && capInnerMode === 'single');
  const playbackRef = useRef(playback);
  playbackRef.current = playback;
  useEffect(() => {
    if (isDynamicModeActive && !playbackRef.current.isPlaying) {
      playbackRef.current.togglePlay();
    } else if (!isDynamicModeActive && playbackRef.current.isPlaying) {
      playbackRef.current.togglePlay();
    }
  }, [isDynamicModeActive]);

  // Smoothly rotate oil-bath dielectric needles ("Điện phổ / Mạt cưa") until settled, then stop for 0% idle CPU
  useEffect(() => {
    if (subMode !== 'charges' || fieldVizMode !== 'needles') return;
    let rafId = 0;
    let lastTs = performance.now();

    const needsMore = stepDielectricNeedles(stateRef.current.charges, 0.016, false);
    requestRender();

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.004, (now - lastTs) / 1000));
      lastTs = now;
      const stillMoving = stepDielectricNeedles(stateRef.current.charges, dt, false);
      requestRender();
      if (stillMoving) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    if (needsMore) {
      rafId = window.requestAnimationFrame(tick);
    }

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [subMode, fieldVizMode, charges, requestRender]);

  useEffect(() => {
    requestRender();
    updateReadoutDom();
  }, [
    requestRender,
    updateReadoutDom,
    subMode,
    charges,
    selectedChargeId,
    draggingChargeId,
    hoveringChargeId,
    showChargeHint,
    showCoulombForce,
    fieldVizMode,
    showSensor,
    sensorPos,
    isDraggingSensor,
    isHoveringSensor,
    innerMode,
    voltageV,
    spacingCm,
    particle,
    v0Scaled,
    compareGravity,
    testChargeMicroC,
    pointM,
    pointN,
    drawnPath,
    reachedN,
    isDrawingPath,
    isNearNSnap,
    showEquipotentials,
    isDark,
    capInnerMode,
    capSwitchMode,
    capSourceV,
    capSpacingMm,
    capAreaCm2,
    capMaterialId,
    capSlabVisualMat,
    showCapFieldLines,
    showCapGraph,
    isHoveringSlab,
    isDraggingSlab,
    showSlabHint,
    hoveredSwitchZone,
    comboTopology,
    comboVoltageV,
    comboC1,
    comboC2,
  ]);

  const handleApplyPreset = (preset: ChargePresetId) => {
    const next = createChargePreset(preset);
    setCharges(next);
    setActivePreset(preset);
    setSelectedChargeId(next[0]?.id ?? null);
  };

  const handleAddCharge = (sign: 1 | -1) => {
    if (charges.length >= 4) return;
    const id = nextChargeIdRef.current++;
    const offsets = [
      { xM: 0, yM: 0.24 },
      { xM: 0, yM: -0.24 },
      { xM: -0.34, yM: -0.2 },
      { xM: 0.34, yM: 0.2 },
    ];
    const spot = offsets[charges.length % offsets.length];
    const newCharge: PointCharge = {
      id,
      xM: spot.xM,
      yM: spot.yM,
      qMicroC: sign * 2.5,
    };
    setCharges((prev) => [...prev, newCharge]);
    setSelectedChargeId(id);
    setActivePreset(null);
  };

  const handleRemoveSelected = () => {
    if (charges.length <= 1 || selectedChargeId === null) return;
    const next = charges.filter((c) => c.id !== selectedChargeId);
    setCharges(next);
    setSelectedChargeId(next[0]?.id ?? null);
    setActivePreset(null);
  };

  const handleSwitchParticle = (nextKind: ParticleKind) => {
    setParticle(nextKind);
    setV0Scaled(getParticleSpeedConfig(nextKind).defaultVal);
    beamProgressRef.current = 0;
    beamPauseTimerRef.current = 0;
  };

  const handleRelaunch = () => {
    beamProgressRef.current = 0;
    beamPauseTimerRef.current = 0;
    if (!playback.isPlaying) {
      playback.togglePlay();
    }
    requestRender();
  };

  const handleSelectDielectric = (id: DielectricMaterialId) => {
    setCapMaterialId(id);
    if (id !== 'air') {
      setCapSlabVisualMat(id);
      setShowSlabHint(false);
      if (playbackRef.current.isPlaying) {
        capTargetInsertRef.current = 1;
      } else {
        capInsertionFracRef.current = 1;
        capTargetInsertRef.current = null;
      }
    } else {
      // Immediately clear dielectric slab when switching back to Air (ε = 1)
      capInsertionFracRef.current = 0;
      capTargetInsertRef.current = null;
      setIsHoveringSlab(false);
      setIsDraggingSlab(false);
    }
    requestRender();
    updateReadoutDom();
  };

  // Interactive Canvas Pointer Handlers (Drag Charges, Drag E Sensor, Draw Work Path, Drag Dielectric Slab & Click Switch K)
  const handlePointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const { x, y } = clientToWorld(e.clientX, e.clientY);
    const size = canvasSizeRef.current;

    if (subMode === 'charges') {
      const geom = getChargeFieldGeometry(size);

      // 1. Check draggable E sensor first
      if (showSensor) {
        const sp = geom.worldToPx(sensorPos.xM, sensorPos.yM);
        if (Math.hypot(x - sp.x, y - sp.y) <= 18) {
          e.currentTarget.setPointerCapture(e.pointerId);
          setIsDraggingSensor(true);
          return;
        }
      }

      // 2. Check point charges
      for (let i = charges.length - 1; i >= 0; i--) {
        const c = charges[i];
        const cp = geom.worldToPx(c.xM, c.yM);
        if (Math.hypot(x - cp.x, y - cp.y) <= 26) {
          e.currentTarget.setPointerCapture(e.pointerId);
          setSelectedChargeId(c.id);
          setDraggingChargeId(c.id);
          setShowChargeHint(false);
          setActivePreset(null);
          return;
        }
      }
    } else if (subMode === 'capacitor' && capInnerMode === 'single') {
      const capParams = getCurrentCapacitorParams();
      const geom = getCapacitorGeometry(size, capParams);

      // 1. Check interactive 3-throw switch K zones
      for (const mode of ['charge', 'isolated', 'discharge'] as const) {
        const z = geom.switchHitZones[mode];
        if (x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h) {
          setCapSwitchMode(mode);
          return;
        }
      }

      // 2. Check draggable dielectric slab + handle (only when a solid dielectric is selected)
      const slabVisible =
        capParams.materialId !== 'air' || capParams.insertionFrac > 0.01;
      const slabHit =
        slabVisible &&
        x >= geom.slabRect.x - 8 &&
        x <= geom.slabHandleRect.x + geom.slabHandleRect.w + 10 &&
        y >= geom.slabRect.y - 10 &&
        y <= geom.slabRect.y + geom.slabRect.h + 10;
      if (slabHit) {
        e.currentTarget.setPointerCapture(e.pointerId);
        capTargetInsertRef.current = null;
        capSlabGrabOffsetXRef.current = x - geom.slabRect.x;
        setIsDraggingSlab(true);
        setShowSlabHint(false);
      }
    } else if (subMode === 'uniform' && innerMode === 'work') {
      const { electric } = getUniformChamberRects(size, spacingCm, false);
      if (
        x >= electric.x - 16 &&
        x <= electric.x + electric.w + 16 &&
        y >= electric.y - 16 &&
        y <= electric.y + electric.h + 16
      ) {
        e.currentTarget.setPointerCapture(e.pointerId);
        const pt = electric.toWorld(x, y);
        setReachedN(false);
        setIsNearNSnap(false);
        setIsDrawingPath(true);
        // Always start cleanly from M so every drawn trajectory measures W_MN from M
        setDrawnPath([pointM, pt]);
      }
    }
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const { x, y } = clientToWorld(e.clientX, e.clientY);
    const size = canvasSizeRef.current;

    if (subMode === 'charges') {
      const geom = getChargeFieldGeometry(size);
      if (isDraggingSensor) {
        setSensorPos(geom.pxToWorld(x, y));
      } else if (draggingChargeId !== null) {
        const world = geom.pxToWorld(x, y);
        setCharges((prev) =>
          prev.map((c) =>
            c.id === draggingChargeId
              ? { ...c, xM: world.xM, yM: world.yM }
              : c
          )
        );
      } else {
        // Lightweight hover hit-test for crisp grab affordance
        let hitSensor = false;
        if (showSensor) {
          const sp = geom.worldToPx(sensorPos.xM, sensorPos.yM);
          hitSensor = Math.hypot(x - sp.x, y - sp.y) <= 18;
        }
        let hitCharge: number | null = null;
        if (!hitSensor) {
          for (let i = charges.length - 1; i >= 0; i--) {
            const c = charges[i];
            const cp = geom.worldToPx(c.xM, c.yM);
            if (Math.hypot(x - cp.x, y - cp.y) <= 26) {
              hitCharge = c.id;
              break;
            }
          }
        }
        if (hitSensor !== isHoveringSensor) setIsHoveringSensor(hitSensor);
        if (hitCharge !== hoveringChargeId) setHoveringChargeId(hitCharge);
      }
    } else if (subMode === 'capacitor' && capInnerMode === 'single') {
      const capParams = getCurrentCapacitorParams();
      const geom = getCapacitorGeometry(size, capParams);
      if (isDraggingSlab) {
        const span = Math.max(1, geom.slabMaxX - geom.slabMinX);
        const newLeft = x - capSlabGrabOffsetXRef.current;
        const nextFrac = Math.max(0, Math.min(1, (geom.slabMaxX - newLeft) / span));
        capInsertionFracRef.current = nextFrac;
        requestRender();
        updateReadoutDom();
        return;
      }

      let hovSwitch: CapacitorSwitchMode | null = null;
      for (const mode of ['charge', 'isolated', 'discharge'] as const) {
        const z = geom.switchHitZones[mode];
        if (x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h) {
          hovSwitch = mode;
          break;
        }
      }
      const slabVisible =
        capParams.materialId !== 'air' || capParams.insertionFrac > 0.01;
      const hovSlab =
        slabVisible &&
        hovSwitch === null &&
        x >= geom.slabRect.x - 8 &&
        x <= geom.slabHandleRect.x + geom.slabHandleRect.w + 10 &&
        y >= geom.slabRect.y - 10 &&
        y <= geom.slabRect.y + geom.slabRect.h + 10;

      if (hovSwitch !== hoveredSwitchZone) setHoveredSwitchZone(hovSwitch);
      if (hovSlab !== isHoveringSlab) setIsHoveringSlab(hovSlab);
    } else if (subMode === 'uniform' && innerMode === 'work' && isDrawingPath) {
      const { electric } = getUniformChamberRects(size, spacingCm, false);
      const pt = electric.toWorld(x, y);
      const nPx = electric.toPx(pointN.xM, pointN.yM);
      const distToNPx = Math.hypot(x - nPx.x, y - nPx.y);

      // Gentle magnetic snap within 16px of target pin N
      if (distToNPx <= 16) {
        setDrawnPath((prev) => [...prev, pointN]);
        setReachedN(true);
        setIsDrawingPath(false);
        setIsNearNSnap(false);
        return;
      }

      const nearN = distToNPx <= 34;
      if (nearN !== isNearNSnap) setIsNearNSnap(nearN);

      setDrawnPath((prev) => {
        const last = prev[prev.length - 1];
        if (!last || Math.hypot(pt.xM - last.xM, pt.yM - last.yM) > 0.0025) {
          return [...prev, pt];
        }
        return prev;
      });
    }
  };

  const handlePointerUp = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (draggingChargeId !== null) setDraggingChargeId(null);
    if (isDraggingSensor) setIsDraggingSensor(false);
    if (isDraggingSlab) setIsDraggingSlab(false);
    if (isDrawingPath) setIsDrawingPath(false);
    if (isNearNSnap) setIsNearNSnap(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const handlePointerLeave = () => {
    if (hoveringChargeId !== null) setHoveringChargeId(null);
    if (isHoveringSensor) setIsHoveringSensor(false);
    if (isHoveringSlab) setIsHoveringSlab(false);
    if (hoveredSwitchZone !== null) setHoveredSwitchZone(null);
  };

  const selectedCharge =
    charges.find((c) => c.id === selectedChargeId) ?? charges[0] ?? null;
  const selectedIdx = selectedCharge
    ? charges.findIndex((c) => c.id === selectedCharge.id)
    : 0;

  const comboLive = evaluateCapacitorCombo({
    topology: comboTopology,
    voltageV: comboVoltageV,
    c1MicroF: comboC1,
    c2MicroF: comboC2,
  });

  const readoutItems =
    subMode === 'charges'
      ? [
          { key: 'Số điện tích', color: 'var(--ink-muted)' },
          { key: 'F', color: 'var(--phys-red)' },
          { key: 'E cảm biến', color: 'var(--phys-green)' },
        ]
      : subMode === 'capacitor'
        ? capInnerMode === 'combo'
          ? [
              { key: 'C bộ', color: 'var(--ink-primary)' },
              { key: 'Q bộ', color: 'var(--phys-red)' },
              { key: 'W bộ', color: 'var(--phys-amber)' },
            ]
          : [
              { key: 'C', color: 'var(--ink-primary)' },
              { key: 'Q', color: 'var(--phys-red)' },
              { key: 'U_C', color: 'var(--phys-blue)' },
              { key: 'W', color: 'var(--phys-amber)' },
            ]
        : innerMode === 'beam'
          ? [
              { key: 'E', color: 'var(--phys-blue)' },
              {
                key: 'Δy',
                color:
                  particle === 'electron' ? 'var(--phys-blue)' : 'var(--phys-red)',
              },
              { key: 'Tầm x', color: 'var(--ink-muted)' },
            ]
          : [
              { key: 'E', color: 'var(--phys-blue)' },
              { key: 'A đường đi', color: 'var(--phys-amber)' },
              { key: 'A_MN', color: 'var(--phys-green)' },
            ];

  const readoutRefs = [readout1Ref, readout2Ref, readout3Ref, readout4Ref];

  const showPlayback =
    (subMode === 'uniform' && innerMode === 'beam') ||
    (subMode === 'capacitor' && capInnerMode === 'single');

  const canvasCursorClass =
    draggingChargeId !== null || isDraggingSensor || isDraggingSlab || isDrawingPath
      ? 'cursor-grabbing'
      : (subMode === 'charges' && (hoveringChargeId !== null || isHoveringSensor)) ||
          (subMode === 'capacitor' && capInnerMode === 'single' && isHoveringSlab)
        ? 'cursor-grab'
        : subMode === 'capacitor' && capInnerMode === 'single' && hoveredSwitchZone !== null
          ? 'cursor-pointer'
          : subMode === 'uniform' && innerMode === 'work'
            ? 'cursor-crosshair'
            : '';

  return (
    <div className="flex-1 min-h-0 min-w-0 flex overflow-hidden">
      {/* Main Interactive Canvas Stage */}
      <div
        ref={containerRef}
        data-testid="electric-field-stage"
        className="flex-1 min-h-0 min-w-0 relative bg-[var(--bg-canvas)] overflow-hidden"
      >
        <canvas
          ref={canvasRef}
          data-testid="electric-field-canvas"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onPointerLeave={handlePointerLeave}
          className={`block w-full h-full touch-none ${canvasCursorClass}`}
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
                {item.key === 'U_C' ? (
                  <>
                    U<sub className="text-[9px]">C</sub>
                  </>
                ) : item.key === 'A_MN' ? (
                  <>
                    A<sub className="text-[9px]">MN</sub>
                  </>
                ) : (
                  item.key
                )}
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

        {/* Bottom-left compact camera zoom controls */}
        <div className="absolute bottom-3.5 left-4 z-10">
          <ZoomControls camera={camera} />
        </div>

        {/* Bottom-center compact floating playback bar */}
        {showPlayback && (
          <div className="absolute bottom-3.5 left-1/2 -translate-x-1/2 z-10">
            <PlaybackBar playback={playback} />
          </div>
        )}
      </div>

      {/* Compact Collapsible Right Control Panel (276px -> 0px) */}
      <ControlPanel isOpen={isPanelOpen}>
        {/* Top 3-Segment Sub-Mode Switcher */}
        <div
          role="tablist"
          aria-label="Chế độ điện trường"
          className="flex items-center gap-0.5 p-0.5 bg-[var(--tab-rail)] border border-[var(--hairline)] rounded-[3px] shrink-0"
        >
          <button
            type="button"
            role="tab"
            aria-selected={subMode === 'charges'}
            onClick={() => setSubMode('charges')}
            className={`h-7 px-1.5 shrink-0 text-[11px] font-medium rounded-[2px] whitespace-nowrap transition-colors cursor-pointer ${
              subMode === 'charges'
                ? 'bg-[var(--tab-active-bg)] text-[var(--ink-primary)] font-semibold border border-[var(--tab-active-border)] shadow-xs'
                : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)] border border-transparent'
            }`}
          >
            Điện tích
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subMode === 'uniform'}
            onClick={() => {
              setSubMode('uniform');
              beamProgressRef.current = 0;
              beamPauseTimerRef.current = 0;
            }}
            className={`h-7 flex-1 min-w-0 px-1 text-[11px] font-medium rounded-[2px] whitespace-nowrap transition-colors cursor-pointer ${
              subMode === 'uniform'
                ? 'bg-[var(--tab-active-bg)] text-[var(--ink-primary)] font-semibold border border-[var(--tab-active-border)] shadow-xs'
                : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)] border border-transparent'
            }`}
          >
            Điện trường đều
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subMode === 'capacitor'}
            onClick={() => setSubMode('capacitor')}
            className={`h-7 px-1.5 shrink-0 text-[11px] font-medium rounded-[2px] whitespace-nowrap transition-colors cursor-pointer ${
              subMode === 'capacitor'
                ? 'bg-[var(--tab-active-bg)] text-[var(--ink-primary)] font-semibold border border-[var(--tab-active-border)] shadow-xs'
                : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)] border border-transparent'
            }`}
          >
            Tụ điện
          </button>
        </div>

        {subMode === 'charges' ? (
          <>
            {/* Quick Presets 2x2 */}
            <div className="flex flex-col gap-1.5 pt-0.5">
              <span className="text-[11px] font-semibold text-[var(--ink-muted)]">
                Cấu hình nhanh
              </span>
              <div className="grid grid-cols-2 gap-1">
                {PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handleApplyPreset(p.id)}
                    className={`h-7 px-1.5 text-[11.5px] font-medium rounded-[3px] border transition-colors whitespace-nowrap cursor-pointer ${
                      activePreset === p.id
                        ? 'bg-[var(--phys-blue)] text-white border-[var(--phys-blue)]'
                        : 'bg-[var(--bg-panel)] text-[var(--ink-primary)] border-[var(--hairline-strong)] hover:bg-[var(--bg-subtle)]'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Add / Remove Charge Buttons */}
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={charges.length >= 4}
                onClick={() => handleAddCharge(1)}
                className="flex-1 h-7 px-1.5 flex items-center justify-center text-[11.5px] font-medium rounded-[3px] border border-[var(--hairline-strong)] bg-[var(--bg-panel)] text-[var(--phys-red)] hover:bg-[var(--bg-subtle)] disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap cursor-pointer"
              >
                Thêm +q
              </button>
              <button
                type="button"
                disabled={charges.length >= 4}
                onClick={() => handleAddCharge(-1)}
                className="flex-1 h-7 px-1.5 flex items-center justify-center text-[11.5px] font-medium rounded-[3px] border border-[var(--hairline-strong)] bg-[var(--bg-panel)] text-[var(--phys-blue)] hover:bg-[var(--bg-subtle)] disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap cursor-pointer"
              >
                Thêm −q
              </button>
              <button
                type="button"
                disabled={charges.length <= 1}
                onClick={handleRemoveSelected}
                aria-label="Xoá điện tích"
                className="h-7 px-2 flex items-center justify-center gap-1 text-[11.5px] font-medium rounded-[3px] border border-[var(--hairline-strong)] bg-[var(--bg-panel)] text-[var(--ink-muted)] hover:text-[var(--phys-red)] hover:bg-[var(--bg-subtle)] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
              </button>
            </div>

            {/* Selected Charge Magnitude Slider */}
            {selectedCharge && (
              <div className="pt-0.5">
                <Slider
                  label={`Điện tích q${SUBSCRIPTS[selectedIdx] ?? selectedIdx + 1}`}
                  value={selectedCharge.qMicroC}
                  min={-5}
                  max={5}
                  step={0.5}
                  unit="μC"
                  formatValue={(v) => `${v > 0 ? '+' : ''}${v.toFixed(1)}`}
                  onChange={(val) => {
                    setCharges((prev) =>
                      prev.map((c) =>
                        c.id === selectedCharge.id ? { ...c, qMicroC: val } : c
                      )
                    );
                    setActivePreset(null);
                  }}
                />
              </div>
            )}

            <div className="h-px bg-[var(--hairline)] shrink-0" />

            {/* 3-Way Field Visualization Switcher */}
            <div className="flex flex-col gap-1.5">
              <span className="text-[11px] font-semibold text-[var(--ink-muted)]">
                Biểu diễn trường
              </span>
              <div
                role="radiogroup"
                aria-label="Biểu diễn điện trường"
                className="grid grid-cols-3 gap-0.5 p-0.5 bg-[var(--tab-rail)] border border-[var(--hairline)] rounded-[3px]"
              >
                {FIELD_VIZ_OPTIONS.map((opt) => {
                  const active = fieldVizMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      aria-label={opt.title}
                      title={opt.title}
                      onClick={() => setFieldVizMode(opt.id)}
                      className={`h-7 px-1 text-[11px] font-medium rounded-[2px] whitespace-nowrap transition-colors cursor-pointer ${
                        active
                          ? 'bg-[var(--tab-active-bg)] text-[var(--ink-primary)] font-semibold border border-[var(--tab-active-border)] shadow-xs'
                          : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)] border border-transparent'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="h-px bg-[var(--hairline)] shrink-0" />

            {/* Teacher Progressive-Disclosure Toggles */}
            <div className="flex flex-col gap-0.5">
              <span className="text-[11px] font-semibold text-[var(--ink-muted)] mb-1">
                Hiển thị
              </span>
              <Toggle
                label="Lực Coulomb"
                checked={showCoulombForce}
                accentColor="var(--phys-red)"
                onChange={setShowCoulombForce}
              />
              <Toggle
                label="Cảm biến E"
                checked={showSensor}
                accentColor="var(--phys-amber)"
                onChange={setShowSensor}
              />
            </div>
          </>
        ) : subMode === 'capacitor' ? (
          <>
            {/* Inner 2-Segment Switcher: Tụ đơn / Ghép tụ */}
            <div
              role="tablist"
              aria-label="Chế độ tụ điện"
              className="flex items-center gap-0.5 p-0.5 bg-[var(--tab-rail)] border border-[var(--hairline)] rounded-[3px] shrink-0"
            >
              <button
                type="button"
                role="tab"
                aria-selected={capInnerMode === 'single'}
                onClick={() => setCapInnerMode('single')}
                className={`h-7 flex-1 px-1.5 text-[11.5px] font-medium rounded-[2px] whitespace-nowrap transition-colors cursor-pointer ${
                  capInnerMode === 'single'
                    ? 'bg-[var(--tab-active-bg)] text-[var(--ink-primary)] font-semibold border border-[var(--tab-active-border)] shadow-xs'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)] border border-transparent'
                }`}
              >
                Tụ đơn
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={capInnerMode === 'combo'}
                onClick={() => setCapInnerMode('combo')}
                className={`h-7 flex-1 px-1.5 text-[11.5px] font-medium rounded-[2px] whitespace-nowrap transition-colors cursor-pointer ${
                  capInnerMode === 'combo'
                    ? 'bg-[var(--tab-active-bg)] text-[var(--ink-primary)] font-semibold border border-[var(--tab-active-border)] shadow-xs'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)] border border-transparent'
                }`}
              >
                Ghép tụ
              </button>
            </div>

            {capInnerMode === 'single' ? (
              <>
                {/* 3-Position Switch K Selector */}
                <div className="flex flex-col gap-1.5 shrink-0">
                  <span className="text-[11px] font-semibold text-[var(--ink-muted)]">
                    Khóa K
                  </span>
                  <div
                    role="radiogroup"
                    aria-label="Khóa chuyển mạch K"
                    className="grid grid-cols-3 gap-0.5 p-0.5 bg-[var(--tab-rail)] border border-[var(--hairline)] rounded-[3px]"
                  >
                    {(
                      [
                        { id: 'charge', label: 'Nạp điện', activeClass: 'bg-[var(--phys-blue)] text-white border-[var(--phys-blue)]' },
                        { id: 'isolated', label: 'Ngắt', activeClass: 'bg-[var(--phys-amber)] text-white border-[var(--phys-amber)]' },
                        { id: 'discharge', label: 'Phóng điện', activeClass: 'bg-[var(--phys-red)] text-white border-[var(--phys-red)]' },
                      ] as const
                    ).map((item) => {
                      const active = capSwitchMode === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => setCapSwitchMode(item.id)}
                          className={`h-7 px-1 text-[11px] font-medium rounded-[2px] whitespace-nowrap border transition-colors cursor-pointer ${
                            active
                              ? item.activeClass
                              : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)] border-transparent'
                          }`}
                        >
                          {item.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Capacitor Sliders */}
                <div className="flex flex-col gap-2">
                  <Slider
                    label="Nguồn U₀"
                    value={capSourceV}
                    min={1}
                    max={12}
                    step={0.5}
                    unit="V"
                    formatValue={(v) => v.toFixed(1)}
                    onChange={setCapSourceV}
                  />
                  <Slider
                    label="Khoảng cách d"
                    value={capSpacingMm}
                    min={2.0}
                    max={10.0}
                    step={0.5}
                    unit="mm"
                    formatValue={(v) => v.toFixed(1)}
                    onChange={setCapSpacingMm}
                  />
                  <Slider
                    label="Diện tích bản S"
                    value={capAreaCm2}
                    min={100}
                    max={400}
                    step={25}
                    unit="cm²"
                    formatValue={(v) => v.toFixed(0)}
                    onChange={setCapAreaCm2}
                  />
                </div>

                <div className="h-px bg-[var(--hairline)] shrink-0" />

                {/* Dielectric Material Selector (4 compact buttons) */}
                <div className="flex flex-col gap-1.5 shrink-0">
                  <span className="text-[11px] font-semibold text-[var(--ink-muted)]">
                    Chất điện môi
                  </span>
                  <div className="grid grid-cols-2 gap-1">
                    {DIELECTRIC_MATERIALS.map((mat) => {
                      const active = capMaterialId === mat.id;
                      return (
                        <button
                          key={mat.id}
                          type="button"
                          onClick={() => handleSelectDielectric(mat.id)}
                          className={`h-7 px-1.5 text-[11px] font-medium rounded-[3px] border whitespace-nowrap transition-colors cursor-pointer ${
                            active
                              ? 'bg-[var(--phys-blue)] text-white border-[var(--phys-blue)]'
                              : 'bg-[var(--bg-subtle)] text-[var(--ink-primary)] border-[var(--hairline)] hover:border-[var(--hairline-strong)]'
                          }`}
                        >
                          {mat.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="h-px bg-[var(--hairline)] shrink-0" />

                {/* Capacitor Display Toggles (2 buttons) */}
                <div className="flex flex-col gap-0.5">
                  <span className="text-[11px] font-semibold text-[var(--ink-muted)] mb-0.5">
                    Hiển thị
                  </span>
                  <Toggle
                    label="Đường sức E"
                    checked={showCapFieldLines}
                    accentColor="var(--phys-blue)"
                    onChange={setShowCapFieldLines}
                  />
                  <Toggle
                    label="Đồ thị nạp/phóng"
                    checked={showCapGraph}
                    accentColor="var(--phys-red)"
                    onChange={setShowCapGraph}
                  />
                </div>
              </>
            ) : (
              <>
                {/* Series / Parallel Topology Switcher */}
                <div className="flex flex-col gap-1.5 shrink-0">
                  <span className="text-[11px] font-semibold text-[var(--ink-muted)]">
                    Kiểu ghép
                  </span>
                  <div
                    role="radiogroup"
                    aria-label="Kiểu ghép tụ"
                    className="grid grid-cols-2 gap-1"
                  >
                    {(
                      [
                        { id: 'series', label: 'Nối tiếp' },
                        { id: 'parallel', label: 'Song song' },
                      ] as const
                    ).map((opt) => {
                      const active = comboTopology === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => setComboTopology(opt.id)}
                          className={`h-7 px-2 text-[11.5px] font-medium rounded-[3px] border whitespace-nowrap transition-colors cursor-pointer ${
                            active
                              ? 'bg-[var(--phys-blue)] text-white border-[var(--phys-blue)]'
                              : 'bg-[var(--bg-panel)] text-[var(--ink-primary)] border-[var(--hairline-strong)] hover:bg-[var(--bg-subtle)]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Combo Sliders */}
                <div className="flex flex-col gap-2.5 pt-0.5">
                  <Slider
                    label="Nguồn U"
                    value={comboVoltageV}
                    min={2}
                    max={24}
                    step={1}
                    unit="V"
                    formatValue={(v) => v.toFixed(0)}
                    onChange={setComboVoltageV}
                  />
                  <Slider
                    label="Tụ C₁"
                    value={comboC1}
                    min={10}
                    max={100}
                    step={5}
                    unit="μF"
                    formatValue={(v) => v.toFixed(0)}
                    onChange={setComboC1}
                  />
                  <Slider
                    label="Tụ C₂"
                    value={comboC2}
                    min={10}
                    max={100}
                    step={5}
                    unit="μF"
                    formatValue={(v) => v.toFixed(0)}
                    onChange={setComboC2}
                  />
                </div>

                <div className="h-px bg-[var(--hairline)] shrink-0" />

                {/* Live Compact Comparison Readouts (Tabular-nums, zero theory/formulas) */}
                <div className="rounded-[6px] border border-[var(--hairline)] bg-[var(--bg-subtle)] p-2.5 flex flex-col gap-1.5">
                  <div className="grid grid-cols-3 text-[10.5px] font-semibold text-[var(--ink-muted)] pb-1 border-b border-[var(--hairline)]">
                    <span>Đại lượng</span>
                    <span className="text-right text-[var(--phys-blue)]">Tụ C₁</span>
                    <span className="text-right text-[var(--phys-red)]">Tụ C₂</span>
                  </div>
                  <div className="grid grid-cols-3 items-baseline text-[11.5px] font-mono-tabular">
                    <span className="text-[var(--ink-muted)] font-sans text-[11px]">U</span>
                    <span className="text-right text-[var(--ink-primary)] font-medium">
                      {comboLive.u1V.toFixed(2)} V
                    </span>
                    <span className="text-right text-[var(--ink-primary)] font-medium">
                      {comboLive.u2V.toFixed(2)} V
                    </span>
                  </div>
                  <div className="grid grid-cols-3 items-baseline text-[11.5px] font-mono-tabular">
                    <span className="text-[var(--ink-muted)] font-sans text-[11px]">Q</span>
                    <span className="text-right text-[var(--ink-primary)] font-medium">
                      {formatMicroC(comboLive.q1MicroC)}
                    </span>
                    <span className="text-right text-[var(--ink-primary)] font-medium">
                      {formatMicroC(comboLive.q2MicroC)}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 items-baseline text-[11.5px] font-mono-tabular">
                    <span className="text-[var(--ink-muted)] font-sans text-[11px]">W</span>
                    <span className="text-right text-[var(--ink-primary)] font-medium">
                      {formatMilliJ(comboLive.w1MilliJ)}
                    </span>
                    <span className="text-right text-[var(--ink-primary)] font-medium">
                      {formatMilliJ(comboLive.w2MilliJ)}
                    </span>
                  </div>
                </div>
              </>
            )}
          </>
        ) : (
          <>
            {/* Inner 2-Segment Switcher: Bắn hạt / Công lực điện */}
            <div
              role="tablist"
              aria-label="Chế độ điện trường đều"
              className="flex items-center gap-0.5 p-0.5 bg-[var(--tab-rail)] border border-[var(--hairline)] rounded-[3px] shrink-0"
            >
              <button
                type="button"
                role="tab"
                aria-selected={innerMode === 'beam'}
                onClick={() => {
                  setInnerMode('beam');
                  beamProgressRef.current = 0;
                  beamPauseTimerRef.current = 0;
                }}
                className={`h-7 flex-1 px-1.5 text-[11.5px] font-medium rounded-[2px] whitespace-nowrap transition-colors cursor-pointer ${
                  innerMode === 'beam'
                    ? 'bg-[var(--tab-active-bg)] text-[var(--ink-primary)] font-semibold border border-[var(--tab-active-border)] shadow-xs'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)] border border-transparent'
                }`}
              >
                Bắn hạt
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={innerMode === 'work'}
                onClick={() => setInnerMode('work')}
                className={`h-7 flex-1 px-1.5 text-[11.5px] font-medium rounded-[2px] whitespace-nowrap transition-colors cursor-pointer ${
                  innerMode === 'work'
                    ? 'bg-[var(--tab-active-bg)] text-[var(--ink-primary)] font-semibold border border-[var(--tab-active-border)] shadow-xs'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)] border border-transparent'
                }`}
              >
                Công lực điện
              </button>
            </div>

            {/* Parallel Plate Sliders */}
            <div className="flex flex-col gap-2.5 pt-0.5">
              <Slider
                label="Hiệu điện thế U"
                value={voltageV}
                min={-100}
                max={100}
                step={5}
                unit="V"
                formatValue={(v) => `${v > 0 ? '+' : ''}${v.toFixed(0)}`}
                onChange={setVoltageV}
              />
              <Slider
                label="Khoảng cách bản d"
                value={spacingCm}
                min={5}
                max={20}
                step={1}
                unit="cm"
                formatValue={(v) => v.toFixed(0)}
                onChange={handleSpacingChange}
              />
            </div>

            <div className="h-px bg-[var(--hairline)] shrink-0" />

            {innerMode === 'beam' ? (
              <>
                {/* Particle Type Switcher */}
                <div className="flex flex-col gap-1.5">
                  <span className="text-[11px] font-semibold text-[var(--ink-muted)]">
                    Loại hạt
                  </span>
                  <div className="grid grid-cols-2 gap-1">
                    <button
                      type="button"
                      onClick={() => handleSwitchParticle('electron')}
                      className={`h-7 px-2 text-[11.5px] font-medium rounded-[3px] border transition-colors whitespace-nowrap cursor-pointer ${
                        particle === 'electron'
                          ? 'bg-[var(--phys-blue)] text-white border-[var(--phys-blue)]'
                          : 'bg-[var(--bg-panel)] text-[var(--ink-primary)] border-[var(--hairline-strong)] hover:bg-[var(--bg-subtle)]'
                      }`}
                    >
                      Electron (e⁻)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSwitchParticle('proton')}
                      className={`h-7 px-2 text-[11.5px] font-medium rounded-[3px] border transition-colors whitespace-nowrap cursor-pointer ${
                        particle === 'proton'
                          ? 'bg-[var(--phys-red)] text-white border-[var(--phys-red)]'
                          : 'bg-[var(--bg-panel)] text-[var(--ink-primary)] border-[var(--hairline-strong)] hover:bg-[var(--bg-subtle)]'
                      }`}
                    >
                      Proton (p⁺)
                    </button>
                  </div>
                </div>

                <Slider
                  label="Vận tốc đầu v₀"
                  value={v0Scaled}
                  min={speedCfg.min}
                  max={speedCfg.max}
                  step={speedCfg.step}
                  unit={speedCfg.unitLabel}
                  formatValue={(v) => v.toFixed(particle === 'electron' ? 1 : 2)}
                  onChange={(val) => {
                    setV0Scaled(val);
                    beamProgressRef.current = 0;
                    beamPauseTimerRef.current = 0;
                  }}
                />

                <button
                  type="button"
                  onClick={handleRelaunch}
                  className="h-8 w-full flex items-center justify-center gap-1.5 text-[12px] font-medium rounded-[3px] border border-[var(--hairline-strong)] bg-[var(--bg-panel)] text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} />
                  <span>Bắn lại</span>
                </button>

                <div className="h-px bg-[var(--hairline)] shrink-0" />

                <div className="flex flex-col gap-0.5">
                  <span className="text-[11px] font-semibold text-[var(--ink-muted)] mb-1">
                    Hiển thị
                  </span>
                  <Toggle
                    label="So sánh ném ngang"
                    checked={compareGravity}
                    onChange={setCompareGravity}
                  />
                </div>
              </>
            ) : (
              <>
                <Slider
                  label="Điện tích thử q"
                  value={testChargeMicroC}
                  min={-5}
                  max={5}
                  step={0.5}
                  unit="μC"
                  formatValue={(v) => `${v > 0 ? '+' : ''}${v.toFixed(1)}`}
                  onChange={setTestChargeMicroC}
                />

                <button
                  type="button"
                  onClick={() => {
                    setDrawnPath([pointM]);
                    setReachedN(false);
                    setIsNearNSnap(false);
                  }}
                  className="h-8 w-full flex items-center justify-center gap-1.5 text-[12px] font-medium rounded-[3px] border border-[var(--hairline-strong)] bg-[var(--bg-panel)] text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} />
                  <span>Vẽ lại đường đi</span>
                </button>

                <div className="h-px bg-[var(--hairline)] shrink-0" />

                <div className="flex flex-col gap-0.5">
                  <span className="text-[11px] font-semibold text-[var(--ink-muted)] mb-1">
                    Hiển thị
                  </span>
                  <Toggle
                    label="Đường đẳng thế"
                    checked={showEquipotentials}
                    accentColor="var(--phys-green)"
                    onChange={setShowEquipotentials}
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
