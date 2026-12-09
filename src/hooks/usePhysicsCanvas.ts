import { useCallback, useEffect, useRef, useState } from 'react';
import { setMaterialsDpr } from '../render/materials';
import type { CanvasSize, PlaybackControls } from '../types/lab.types';

export const FIXED_DT = 1 / 120;
const MAX_FRAME_DT = 0.05;
const READOUT_INTERVAL_MS = 80; // ~12.5 Hz throttled UI numeric update
const STEP_ONCE_SUBSTEPS = 3; // 0.025 s per manual step click

interface UsePhysicsCanvasOptions {
  step: (dt: number) => void;
  render: (ctx: CanvasRenderingContext2D, size: CanvasSize) => void;
  onReset?: () => void;
  onReadoutTick?: () => void;
  initialPlaying?: boolean;
}

export function usePhysicsCanvas({
  step,
  render,
  onReset,
  onReadoutTick,
  initialPlaying = true,
}: UsePhysicsCanvasOptions) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [isPlaying, setIsPlaying] = useState(initialPlaying);
  const [isSlowMo, setIsSlowMo] = useState(false);

  const isPlayingRef = useRef(initialPlaying);
  const isSlowMoRef = useRef(false);
  const dirtyRef = useRef(true);
  const sizeRef = useRef<CanvasSize>({ width: 0, height: 0, dpr: 1 });
  const accumulatorRef = useRef(0);

  const callbacksRef = useRef({ step, render, onReset, onReadoutTick });
  callbacksRef.current = { step, render, onReset, onReadoutTick };

  const drawNow = useCallback(() => {
    const canvas = canvasRef.current;
    const size = sizeRef.current;
    if (!canvas || size.width <= 0 || size.height <= 0) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
    callbacksRef.current.render(ctx, size);
    dirtyRef.current = false;
  }, []);

  const requestRender = useCallback(() => {
    dirtyRef.current = true;
  }, []);

  // ResizeObserver for crisp HiDPI scaling without layout flicker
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
      drawNow();
    };

    const rect = container.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      updateSize(rect.width, rect.height);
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
    return () => observer.disconnect();
  }, [drawNow]);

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
        const timeScale = isSlowMoRef.current ? 0.2 : 1.0;
        accumulatorRef.current += frameDt * timeScale;

        let safetySteps = 0;
        while (accumulatorRef.current >= FIXED_DT && safetySteps < 12) {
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

  const toggleSlowMo = useCallback(() => {
    setIsSlowMo((prev) => {
      const next = !prev;
      isSlowMoRef.current = next;
      return next;
    });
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

  const playback: PlaybackControls = {
    isPlaying,
    isSlowMo,
    togglePlay,
    toggleSlowMo,
    stepOnce,
    reset,
  };

  return {
    containerRef,
    canvasRef,
    playback,
    drawNow,
    requestRender,
  };
}
