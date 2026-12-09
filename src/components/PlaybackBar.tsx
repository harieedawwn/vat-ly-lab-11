import { Pause, Play, RotateCcw, SkipForward } from 'lucide-react';
import type { PlaybackControls } from '../types/lab.types';

interface PlaybackBarProps {
  playback: PlaybackControls;
}

export function PlaybackBar({ playback }: PlaybackBarProps) {
  const { isPlaying, isSlowMo, togglePlay, toggleSlowMo, stepOnce, reset } =
    playback;

  return (
    <div
      role="toolbar"
      aria-label="Điều khiển mô phỏng"
      className="h-12 inline-flex items-center gap-1 px-1.5 bg-[var(--bg-panel)] border border-[var(--hairline-strong)] rounded-[4px]"
    >
      <button
        type="button"
        onClick={togglePlay}
        aria-label={isPlaying ? 'Tạm dừng' : 'Phát'}
        className={`min-h-[40px] h-10 px-3.5 flex items-center gap-1.5 text-[13px] font-medium rounded-[3px] whitespace-nowrap transition-colors cursor-pointer ${
          isPlaying
            ? 'bg-[var(--ink-primary)] text-[var(--bg-panel)]'
            : 'bg-[var(--phys-blue)] text-[var(--bg-panel)]'
        }`}
      >
        {isPlaying ? (
          <>
            <Pause className="w-4 h-4" strokeWidth={1.75} />
            <span>Tạm dừng</span>
          </>
        ) : (
          <>
            <Play className="w-4 h-4" strokeWidth={1.75} />
            <span>Phát</span>
          </>
        )}
      </button>

      <div className="h-5 w-px bg-[var(--hairline)] mx-0.5" aria-hidden="true" />

      <button
        type="button"
        onClick={toggleSlowMo}
        aria-pressed={isSlowMo}
        aria-label="Chậm 0.2x"
        className={`min-w-[44px] min-h-[40px] h-10 px-2.5 flex items-center justify-center font-mono-tabular text-[12.5px] font-medium rounded-[3px] whitespace-nowrap transition-colors cursor-pointer border ${
          isSlowMo
            ? 'bg-[var(--bg-subtle)] text-[var(--phys-blue)] border-[var(--phys-blue)]'
            : 'border-transparent text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]'
        }`}
      >
        0.2x
      </button>

      <button
        type="button"
        onClick={stepOnce}
        aria-label="Từng bước"
        className="min-h-[40px] h-10 px-3 flex items-center gap-1.5 text-[13px] font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] rounded-[3px] whitespace-nowrap transition-colors cursor-pointer"
      >
        <SkipForward className="w-4 h-4 text-[var(--ink-muted)]" strokeWidth={1.75} />
        <span>Từng bước</span>
      </button>

      <button
        type="button"
        onClick={reset}
        aria-label="Đặt lại"
        className="min-h-[40px] h-10 px-3 flex items-center gap-1.5 text-[13px] font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] rounded-[3px] whitespace-nowrap transition-colors cursor-pointer"
      >
        <RotateCcw className="w-4 h-4 text-[var(--ink-muted)]" strokeWidth={1.75} />
        <span>Đặt lại</span>
      </button>
    </div>
  );
}
