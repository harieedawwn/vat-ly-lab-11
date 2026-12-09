import { useEffect, useRef, useState } from 'react';
import { ChevronUp, Pause, Play, RotateCcw, SkipForward } from 'lucide-react';
import type { PlaybackControls } from '../types/lab.types';

interface PlaybackBarProps {
  playback: PlaybackControls;
}

function formatSpeed(speed: number): string {
  return `${Number(speed.toFixed(2))}x`;
}

export function PlaybackBar({ playback }: PlaybackBarProps) {
  const {
    isPlaying,
    speedMultiplier,
    speedPresets,
    togglePlay,
    setSpeedMultiplier,
    stepOnce,
    reset,
  } = playback;

  const [isSpeedMenuOpen, setIsSpeedMenuOpen] = useState(false);
  const speedWrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isSpeedMenuOpen) return;

    const handlePointerDown = (e: PointerEvent) => {
      if (
        speedWrapRef.current &&
        !speedWrapRef.current.contains(e.target as Node)
      ) {
        setIsSpeedMenuOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsSpeedMenuOpen(false);
      }
    };

    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isSpeedMenuOpen]);

  const isCustomSpeed = Math.abs(speedMultiplier - 1) > 0.001;

  return (
    <div
      role="toolbar"
      aria-label="Điều khiển mô phỏng"
      className="playback-bar h-12 inline-flex items-center gap-1 px-1.5 bg-[var(--bg-panel)] border border-[var(--hairline-strong)] shadow-[var(--shadow-float)] rounded-2xl transition-colors duration-200"
    >
      <button
        type="button"
        onClick={togglePlay}
        aria-label={isPlaying ? 'Tạm dừng' : 'Phát'}
        className={`playback-primary min-h-[38px] h-[38px] px-4 flex items-center gap-1.5 text-[13px] font-semibold rounded-full whitespace-nowrap transition-all duration-150 active:scale-[0.97] cursor-pointer ${
          isPlaying
            ? 'bg-[var(--btn-dark-bg)] text-[var(--btn-dark-text)]'
            : 'bg-[var(--btn-accent-bg)] text-[var(--btn-accent-text)]'
        }`}
      >
        {isPlaying ? (
          <>
            <Pause className="w-4 h-4 shrink-0" strokeWidth={2.2} />
            <span>Tạm dừng</span>
          </>
        ) : (
          <>
            <Play className="w-4 h-4 shrink-0" strokeWidth={2.2} />
            <span>Phát</span>
          </>
        )}
      </button>

      <div className="h-5 w-px bg-[var(--hairline)] mx-0.5" aria-hidden="true" />

      {/* Speed selector trigger + compact upward popover */}
      <div ref={speedWrapRef} className="relative">
        <button
          type="button"
          onClick={() => setIsSpeedMenuOpen((prev) => !prev)}
          aria-haspopup="listbox"
          aria-expanded={isSpeedMenuOpen}
          aria-label={`Tốc độ mô phỏng ${formatSpeed(speedMultiplier)}`}
          title="Chọn tốc độ mô phỏng"
          className={`playback-btn min-w-[54px] min-h-[38px] h-[38px] px-2.5 flex items-center justify-center gap-1 font-mono-tabular text-[12.5px] font-semibold rounded-xl whitespace-nowrap transition-all duration-150 active:scale-[0.97] cursor-pointer border ${
            isCustomSpeed || isSpeedMenuOpen
              ? 'bg-[var(--bg-subtle)] text-[var(--phys-blue)] border-[var(--phys-blue)]'
              : 'border-transparent text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]'
          }`}
        >
          <span>{formatSpeed(speedMultiplier)}</span>
          <ChevronUp
            className={`w-3.5 h-3.5 transition-transform duration-150 ${
              isSpeedMenuOpen ? 'rotate-180' : ''
            }`}
            strokeWidth={2}
          />
        </button>

        {isSpeedMenuOpen && (
          <div
            role="listbox"
            aria-label="Mức tốc độ"
            className="absolute bottom-[calc(100%+8px)] left-1/2 -translate-x-1/2 p-1 flex items-center gap-0.5 rounded-xl bg-[var(--bg-panel)] border border-[var(--hairline-strong)] shadow-[var(--shadow-float)] z-30 animate-fade-slide-in"
          >
            {speedPresets.map((preset) => {
              const active = Math.abs(speedMultiplier - preset) < 0.001;
              return (
                <button
                  key={preset}
                  type="button"
                  role="option"
                  aria-selected={active}
                  onClick={() => {
                    setSpeedMultiplier(preset);
                    setIsSpeedMenuOpen(false);
                  }}
                  className={`h-8 min-w-[44px] px-2 rounded-lg font-mono-tabular text-[12px] font-semibold whitespace-nowrap transition-all duration-150 active:scale-[0.96] cursor-pointer ${
                    active
                      ? 'bg-[var(--btn-accent-bg)] text-[var(--btn-accent-text)]'
                      : 'text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]'
                  }`}
                >
                  {formatSpeed(preset)}
                </button>
              );
            })}
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={stepOnce}
        aria-label="Từng bước"
        title="Từng bước"
        className="playback-btn min-h-[38px] h-[38px] px-3 flex items-center gap-1.5 text-[13px] font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] rounded-xl whitespace-nowrap transition-all duration-150 active:scale-[0.97] cursor-pointer"
      >
        <SkipForward
          className="w-4 h-4 text-[var(--ink-muted)] shrink-0"
          strokeWidth={1.85}
        />
        <span className="playback-label">Từng bước</span>
      </button>

      <button
        type="button"
        onClick={reset}
        aria-label="Đặt lại"
        title="Đặt lại"
        className="playback-btn min-h-[38px] h-[38px] px-3 flex items-center gap-1.5 text-[13px] font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] rounded-xl whitespace-nowrap transition-all duration-150 active:scale-[0.97] cursor-pointer"
      >
        <RotateCcw
          className="w-4 h-4 text-[var(--ink-muted)] shrink-0"
          strokeWidth={1.85}
        />
        <span className="playback-label">Đặt lại</span>
      </button>
    </div>
  );
}
