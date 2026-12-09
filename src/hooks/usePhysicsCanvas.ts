import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getCanvasTheme, isCanvasDarkMode, setMaterialsDpr } from '../render/materials';
import type { CameraControls, CanvasSize, PlaybackControls } from '../types/lab.types';
import {
  DEFAULT_CAMERA,
  clampCameraOffset,
  computeDefaultCamera,
  clientToStage as convertClientToStage,
  clientToWorld as convertClientToWorld,
  panCamera,
  pinchCamera,
  zoomCameraAtPoint,
  type CameraState,
  type Point2D,
} from '../utils/camera.utils';

export const FIXED_DT = 1 / 120;
const MAX_FRAME_DT = 0.05;
const READOUT_INTERVAL_MS = 80; // ~12.5 Hz throttled UI numeric update
const STEP_ONCE_SUBSTEPS = 3; // 0.025 s per manual step click
const DEFAULT_SPEED_PRESETS = [0.25, 0.5, 1];
const PAN_THRESHOLD_PX = 3;
const TOUCH_PAN_THRESHOLD_PX = 6;

interface UsePhysicsCanvasOptions {
  step: (dt: number) => void;
  render: (ctx: CanvasRenderingContext2D, size: CanvasSize) => void;
  onReset?: () => void;
  onReadoutTick?: () => void;
  initialPlaying?: boolean;
  speedPresets?: number[];
  initialSpeed?: number;
}

interface ActivePanState {
  pointerId: number;
  startStage: Point2D;
  lastStage: Point2D;
  moved: boolean;
  capturedByPan: boolean;
  threshold: number;
}

function isRotatedLandscapeActive(): boolean {
  return (
    typeof document !== 'undefined' &&
    document.documentElement.dataset.rotatedLandscape === 'true'
  );
}

export function usePhysicsCanvas({
  step,
  render,
  onReset,
  onReadoutTick,
  initialPlaying = true,
  speedPresets = DEFAULT_SPEED_PRESETS,
  initialSpeed = 1,
}: UsePhysicsCanvasOptions) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const normalizedPresets = useMemo(
    () => (speedPresets.length > 0 ? speedPresets : DEFAULT_SPEED_PRESETS),
    [speedPresets],
  );

  const [isPlaying, setIsPlaying] = useState(initialPlaying);
  const [speedMultiplier, setSpeedMultiplierState] = useState(initialSpeed);
  const [cameraState, setCameraState] = useState<CameraState>(DEFAULT_CAMERA);

  const isPlayingRef = useRef(initialPlaying);
  const speedMultiplierRef = useRef(initialSpeed);
  const cameraRef = useRef<CameraState>(DEFAULT_CAMERA);
  // Auto-fit camera for the current stage size, and whether the user moved away from it.
  const defaultCameraRef = useRef<CameraState>(DEFAULT_CAMERA);
  const cameraCustomRef = useRef(false);
  // Pointers the lab explicitly claimed (setPointerCapture) => never hijack them for panning.
  const claimedPointersRef = useRef<Set<number>>(new Set());
  const dirtyRef = useRef(true);
  const sizeRef = useRef<CanvasSize>({ width: 0, height: 0, dpr: 1 });
  const accumulatorRef = useRef(0);

  const spacePressedRef = useRef(false);
  const activeTouchesRef = useRef<Map<number, Point2D>>(new Map());
  const panStateRef = useRef<ActivePanState | null>(null);

  const callbacksRef = useRef({ step, render, onReset, onReadoutTick });
  callbacksRef.current = { step, render, onReset, onReadoutTick };

  const drawNow = useCallback(() => {
    const canvas = canvasRef.current;
    const size = sizeRef.current;
    if (!canvas || size.width <= 0 || size.height <= 0) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);

    // Clear full viewport with clean stage background before camera transform
    const theme = getCanvasTheme(isCanvasDarkMode());
    ctx.fillStyle = theme.stageBg;
    ctx.fillRect(0, 0, size.width, size.height);

    const cam = cameraRef.current;
    ctx.save();
    ctx.translate(cam.offsetX, cam.offsetY);
    ctx.scale(cam.scale, cam.scale);
    callbacksRef.current.render(ctx, size);
    ctx.restore();

    dirtyRef.current = false;
  }, []);

  const applyCamera = useCallback(
    (next: CameraState, custom = true) => {
      cameraCustomRef.current = custom;
      cameraRef.current = next;
      setCameraState((prev) =>
        Math.abs(prev.scale - next.scale) < 1e-4 &&
        Math.abs(prev.offsetX - next.offsetX) < 0.25 &&
        Math.abs(prev.offsetY - next.offsetY) < 0.25
          ? prev
          : next,
      );
      dirtyRef.current = true;
      drawNow();
    },
    [drawNow],
  );

  const requestRender = useCallback(() => {
    dirtyRef.current = true;
  }, []);

  const clientToStage = useCallback((clientX: number, clientY: number): Point2D => {
    const canvas = canvasRef.current;
    const size = sizeRef.current;
    if (!canvas || size.width <= 0 || size.height <= 0) {
      return { x: 0, y: 0 };
    }
    const rect = canvas.getBoundingClientRect();
    return convertClientToStage(
      clientX,
      clientY,
      rect,
      size.width,
      size.height,
      isRotatedLandscapeActive(),
    );
  }, []);

  const clientToWorld = useCallback((clientX: number, clientY: number): Point2D => {
    const canvas = canvasRef.current;
    const size = sizeRef.current;
    if (!canvas || size.width <= 0 || size.height <= 0) {
      return { x: 0, y: 0 };
    }
    const rect = canvas.getBoundingClientRect();
    return convertClientToWorld(
      clientX,
      clientY,
      rect,
      size.width,
      size.height,
      cameraRef.current,
      isRotatedLandscapeActive(),
    );
  }, []);

  // ResizeObserver for crisp HiDPI scaling without layout flicker (rotation-safe)
  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const updateSize = (cssWidth: number, cssHeight: number) => {
      const w = Math.max(1, Math.floor(cssWidth));
      const h = Math.max(1, Math.floor(cssHeight));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      setMaterialsDpr(dpr);

      const backingW = Math.round(w * dpr);
      const backingH = Math.round(h * dpr);

      if (canvas.width !== backingW || canvas.height !== backingH) {
        canvas.width = backingW;
        canvas.height = backingH;
      }
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;

      sizeRef.current = { width: w, height: h, dpr };
      const fit = computeDefaultCamera(w, h);
      defaultCameraRef.current = fit;
      // Re-fit on open / resize / rotation unless the user already zoomed or panned.
      const next = cameraCustomRef.current
        ? clampCameraOffset(cameraRef.current, w, h)
        : fit;
      cameraRef.current = next;
      setCameraState(next);
      drawNow();
    };

    if (container.clientWidth > 0 && container.clientHeight > 0) {
      updateSize(container.clientWidth, container.clientHeight);
    }

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (width > 0 && height > 0) {
          updateSize(width, height);
        }
      }
    });

    observer.observe(container);

    const themeObserver = new MutationObserver(() => {
      dirtyRef.current = true;
      drawNow();
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });

    return () => {
      observer.disconnect();
      themeObserver.disconnect();
    };
  }, [drawNow]);

  // Touch handling + flat background on container/canvas; track lab-claimed pointers
  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    container.style.touchAction = 'none';
    canvas.style.touchAction = 'none';
    container.style.backgroundColor = 'var(--bg-canvas)';
    canvas.style.backgroundColor = 'var(--bg-canvas)';

    const claimed = claimedPointersRef.current;
    const nativeSet = canvas.setPointerCapture.bind(canvas);
    canvas.setPointerCapture = (pointerId: number) => {
      claimed.add(pointerId);
      nativeSet(pointerId);
    };

    return () => {
      Reflect.deleteProperty(canvas, 'setPointerCapture');
      claimed.clear();
    };
  }, []);

  // Camera wheel zoom, desktop pan (background / Space / middle-mouse), and 2-finger pinch+pan
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') {
          spacePressedRef.current = true;
        }
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        spacePressedRef.current = false;
      }
    };

    const handleWindowBlur = () => {
      spacePressedRef.current = false;
      activeTouchesRef.current.clear();
      claimedPointersRef.current.clear();
      panStateRef.current = null;
    };

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      const size = sizeRef.current;
      if (size.width <= 0 || size.height <= 0) return;

      const stagePt = clientToStage(e.clientX, e.clientY);
      const zoomFactor = Math.exp(-e.deltaY * 0.00135);
      const rawTarget = cameraRef.current.scale * zoomFactor;
      const nextCamera = zoomCameraAtPoint(
        cameraRef.current,
        rawTarget,
        stagePt.x,
        stagePt.y,
        size.width,
        size.height,
      );
      applyCamera(nextCamera);
    };

    // Capture-phase on canvas: intercept 2-finger pinch & Space/middle-mouse pan before lab handlers
    const handleCanvasPointerDownCapture = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        const pt = clientToStage(e.clientX, e.clientY);
        activeTouchesRef.current.set(e.pointerId, pt);
        if (activeTouchesRef.current.size >= 2) {
          // 2-finger pinch/pan takes precedence over single-finger lab object drag
          panStateRef.current = null;
          e.stopPropagation();
        }
        return;
      }

      if (e.button === 1 || (e.button === 0 && spacePressedRef.current)) {
        const pt = clientToStage(e.clientX, e.clientY);
        panStateRef.current = {
          pointerId: e.pointerId,
          startStage: pt,
          lastStage: pt,
          moved: true,
          capturedByPan: true,
          threshold: PAN_THRESHOLD_PX,
        };
        try {
          // Native capture (own pan): must not be recorded as a lab claim.
          HTMLElement.prototype.setPointerCapture.call(canvas, e.pointerId);
        } catch {
          // Ignore synthetic pointer capture failures
        }
        e.preventDefault();
        e.stopPropagation();
      }
    };

    // Freeze lab single-finger pointermove while 2-finger pinch is active
    const handleCanvasPointerMoveCapture = (e: PointerEvent) => {
      if (e.pointerType === 'touch' && activeTouchesRef.current.size >= 2) {
        e.stopPropagation();
      }
    };

    // Bubble-phase on window (runs AFTER React's onPointerDown on <canvas>):
    // if the lab did NOT claim the pointer (no setPointerCapture => not on an
    // interactive object), a 1-finger / left-mouse drag on empty stage pans at any zoom.
    const handleWindowPointerDownBubble = (e: PointerEvent) => {
      if (e.target !== canvas) return;
      const isTouch = e.pointerType === 'touch';
      if (!isTouch && e.button !== 0) return;
      if (panStateRef.current) return;
      if (isTouch && activeTouchesRef.current.size >= 2) return;
      if (claimedPointersRef.current.has(e.pointerId)) return;

      const pt = clientToStage(e.clientX, e.clientY);
      panStateRef.current = {
        pointerId: e.pointerId,
        startStage: pt,
        lastStage: pt,
        moved: false,
        capturedByPan: false,
        threshold: isTouch ? TOUCH_PAN_THRESHOLD_PX : PAN_THRESHOLD_PX,
      };
    };

    const handleWindowPointerMove = (e: PointerEvent) => {
      const size = sizeRef.current;
      if (size.width <= 0 || size.height <= 0) return;

      if (e.pointerType === 'touch' && activeTouchesRef.current.has(e.pointerId)) {
        const nextPt = clientToStage(e.clientX, e.clientY);
        if (activeTouchesRef.current.size >= 2) {
          const entries = Array.from(activeTouchesRef.current.entries());
          const [id1, prev1] = entries[0];
          const [id2, prev2] = entries[1];
          const next1 = id1 === e.pointerId ? nextPt : prev1;
          const next2 = id2 === e.pointerId ? nextPt : prev2;

          const nextCamera = pinchCamera(
            cameraRef.current,
            prev1,
            prev2,
            next1,
            next2,
            size.width,
            size.height,
          );
          activeTouchesRef.current.set(e.pointerId, nextPt);
          applyCamera(nextCamera);
          return;
        }
        // Single finger: fall through to background pan
        activeTouchesRef.current.set(e.pointerId, nextPt);
      }

      const pan = panStateRef.current;
      if (!pan || pan.pointerId !== e.pointerId) return;

      // Safety check: if a lab claimed the pointer before threshold, cancel background pan
      if (!pan.capturedByPan) {
        if (claimedPointersRef.current.has(e.pointerId)) {
          panStateRef.current = null;
          return;
        }
      }

      const nextPt = clientToStage(e.clientX, e.clientY);
      if (!pan.moved) {
        if (
          Math.hypot(nextPt.x - pan.startStage.x, nextPt.y - pan.startStage.y) <
          pan.threshold
        ) {
          return;
        }
        pan.moved = true;
      }

      const dx = nextPt.x - pan.lastStage.x;
      const dy = nextPt.y - pan.lastStage.y;
      pan.lastStage = nextPt;

      const nextCamera = panCamera(
        cameraRef.current,
        dx,
        dy,
        size.width,
        size.height,
      );
      applyCamera(nextCamera);
    };

    const handleWindowPointerEnd = (e: PointerEvent) => {
      claimedPointersRef.current.delete(e.pointerId);
      if (e.pointerType === 'touch') {
        activeTouchesRef.current.delete(e.pointerId);
      }
      const pan = panStateRef.current;
      if (pan && pan.pointerId === e.pointerId) {
        if (pan.capturedByPan) {
          try {
            if (canvas.hasPointerCapture(e.pointerId)) {
              canvas.releasePointerCapture(e.pointerId);
            }
          } catch {
            // Ignore
          }
        }
        panStateRef.current = null;
      }
    };

    canvas.addEventListener('wheel', handleWheel, { passive: false });
    canvas.addEventListener('pointerdown', handleCanvasPointerDownCapture, {
      capture: true,
    });
    canvas.addEventListener('pointermove', handleCanvasPointerMoveCapture, {
      capture: true,
    });
    window.addEventListener('pointerdown', handleWindowPointerDownBubble);
    window.addEventListener('pointermove', handleWindowPointerMove);
    window.addEventListener('pointerup', handleWindowPointerEnd);
    window.addEventListener('pointercancel', handleWindowPointerEnd);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleWindowBlur);

    return () => {
      canvas.removeEventListener('wheel', handleWheel);
      canvas.removeEventListener('pointerdown', handleCanvasPointerDownCapture, {
        capture: true,
      });
      canvas.removeEventListener('pointermove', handleCanvasPointerMoveCapture, {
        capture: true,
      });
      window.removeEventListener('pointerdown', handleWindowPointerDownBubble);
      window.removeEventListener('pointermove', handleWindowPointerMove);
      window.removeEventListener('pointerup', handleWindowPointerEnd);
      window.removeEventListener('pointercancel', handleWindowPointerEnd);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleWindowBlur);
    };
  }, [applyCamera, clientToStage]);

  // Decoupled 60fps requestAnimationFrame loop with fixed 120Hz physics accumulator
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();
    let lastReadoutTime = 0;

    const frame = (now: number) => {
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const frameDt = Math.min(Math.max(rawDt, 0), MAX_FRAME_DT);

      if (isPlayingRef.current) {
        const timeScale = speedMultiplierRef.current;
        accumulatorRef.current += frameDt * timeScale;

        let safetySteps = 0;
        while (accumulatorRef.current >= FIXED_DT && safetySteps < 16) {
          callbacksRef.current.step(FIXED_DT);
          accumulatorRef.current -= FIXED_DT;
          safetySteps++;
        }

        drawNow();

        if (now - lastReadoutTime >= READOUT_INTERVAL_MS) {
          lastReadoutTime = now;
          callbacksRef.current.onReadoutTick?.();
        }
      } else if (dirtyRef.current) {
        drawNow();
        callbacksRef.current.onReadoutTick?.();
      }

      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);
    return () => window.cancelAnimationFrame(rafId);
  }, [drawNow]);

  const togglePlay = useCallback(() => {
    setIsPlaying((prev) => {
      const next = !prev;
      isPlayingRef.current = next;
      dirtyRef.current = true;
      return next;
    });
  }, []);

  const setSpeedMultiplier = useCallback((speed: number) => {
    if (!Number.isFinite(speed) || speed <= 0) return;
    speedMultiplierRef.current = speed;
    setSpeedMultiplierState(speed);
  }, []);

  const stepOnce = useCallback(() => {
    if (isPlayingRef.current) {
      isPlayingRef.current = false;
      setIsPlaying(false);
    }
    accumulatorRef.current = 0;
    for (let i = 0; i < STEP_ONCE_SUBSTEPS; i++) {
      callbacksRef.current.step(FIXED_DT);
    }
    drawNow();
    callbacksRef.current.onReadoutTick?.();
  }, [drawNow]);

  const reset = useCallback(() => {
    accumulatorRef.current = 0;
    callbacksRef.current.onReset?.();
    drawNow();
    callbacksRef.current.onReadoutTick?.();
  }, [drawNow]);

  const setScale = useCallback(
    (targetScale: number) => {
      const size = sizeRef.current;
      if (size.width <= 0 || size.height <= 0) return;
      if (Math.abs(targetScale - defaultCameraRef.current.scale) < 0.01) {
        applyCamera(defaultCameraRef.current, false);
        return;
      }
      const next = zoomCameraAtPoint(
        cameraRef.current,
        targetScale,
        size.width * 0.5,
        size.height * 0.5,
        size.width,
        size.height,
      );
      applyCamera(next);
    },
    [applyCamera],
  );

  const zoomIn = useCallback(() => {
    const current = cameraRef.current.scale;
    const stepped = Math.round((current + 0.25) * 4) / 4;
    setScale(stepped <= current + 0.05 ? current + 0.25 : stepped);
  }, [setScale]);

  const zoomOut = useCallback(() => {
    const current = cameraRef.current.scale;
    const stepped = Math.round((current - 0.25) * 4) / 4;
    setScale(stepped >= current - 0.05 ? current - 0.25 : stepped);
  }, [setScale]);

  const resetZoom = useCallback(() => {
    applyCamera(defaultCameraRef.current, false);
  }, [applyCamera]);

  const playback: PlaybackControls = {
    isPlaying,
    speedMultiplier,
    speedPresets: normalizedPresets,
    togglePlay,
    setSpeedMultiplier,
    stepOnce,
    reset,
  };

  const camera: CameraControls = {
    scale: cameraState.scale,
    offsetX: cameraState.offsetX,
    offsetY: cameraState.offsetY,
    zoomIn,
    zoomOut,
    resetZoom,
    setScale,
    isDefault:
      Math.abs(cameraState.scale - defaultCameraRef.current.scale) < 0.01 &&
      Math.abs(cameraState.offsetX - defaultCameraRef.current.offsetX) < 1 &&
      Math.abs(cameraState.offsetY - defaultCameraRef.current.offsetY) < 1,
  };

  return {
    containerRef,
    canvasRef,
    playback,
    camera,
    clientToWorld,
    clientToStage,
    drawNow,
    requestRender,
  };
}
