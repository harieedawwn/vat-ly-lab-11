import { Minus, Plus } from 'lucide-react';
import type { CameraControls } from '../types/lab.types';
import { MAX_CAMERA_SCALE, MIN_CAMERA_SCALE } from '../utils/camera.utils';

interface ZoomControlsProps {
  camera: CameraControls;
  className?: string;
}

export function ZoomControls({ camera, className = '' }: ZoomControlsProps) {
  const { scale, offsetX, offsetY, zoomIn, zoomOut, resetZoom } = camera;
  const percent = Math.round(scale * 100);
  const isDefault =
    Math.abs(scale - 1) < 0.01 &&
    Math.abs(offsetX) < 1 &&
    Math.abs(offsetY) < 1;

  return (
    <div
      role="group"
      aria-label="Phóng to thu nhỏ sân khấu"
      className={`inline-flex items-center h-9 px-1 gap-0.5 rounded-full bg-[var(--bg-panel)] border border-[var(--hairline)] shadow-[var(--shadow-float)] transition-all duration-200 ${
        isDefault
          ? 'opacity-65 hover:opacity-100 focus-within:opacity-100'
          : 'opacity-100 border-[var(--hairline-strong)]'
      } ${className}`}
    >
      <button
        type="button"
        onClick={zoomOut}
        disabled={scale <= MIN_CAMERA_SCALE + 0.005}
        aria-label="Thu nhỏ"
        title="Thu nhỏ"
        className="w-7 h-7 flex items-center justify-center rounded-full text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] disabled:opacity-35 disabled:pointer-events-none transition-all duration-150 active:scale-[0.94] cursor-pointer"
      >
        <Minus className="w-3.5 h-3.5" strokeWidth={2} />
      </button>

      <button
        type="button"
        onClick={resetZoom}
        aria-label={`Tỉ lệ ${percent}%, nhấn để đặt lại 100%`}
        title="Đặt lại 100%"
        className={`min-w-[44px] h-7 px-1.5 flex items-center justify-center rounded-full font-mono-tabular text-[11.5px] font-semibold transition-all duration-150 active:scale-[0.95] cursor-pointer ${
          isDefault
            ? 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]'
            : 'text-[var(--phys-blue)] bg-[var(--bg-subtle)]'
        }`}
      >
        {percent}%
      </button>

      <button
        type="button"
        onClick={zoomIn}
        disabled={scale >= MAX_CAMERA_SCALE - 0.005}
        aria-label="Phóng to"
        title="Phóng to"
        className="w-7 h-7 flex items-center justify-center rounded-full text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] disabled:opacity-35 disabled:pointer-events-none transition-all duration-150 active:scale-[0.94] cursor-pointer"
      >
        <Plus className="w-3.5 h-3.5" strokeWidth={2} />
      </button>
    </div>
  );
}
