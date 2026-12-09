import type { LabMeta } from '../types/lab.types';
import { LabPreviewSvg } from './LabPreviewSvg';

interface LabPlaceholderProps {
  lab: LabMeta;
}

export function LabPlaceholder({ lab }: LabPlaceholderProps) {
  return (
    <div className="flex-1 min-h-0 min-w-0 flex flex-col items-center justify-center bg-[var(--bg-canvas)] p-8">
      <div className="w-full max-w-[360px] flex flex-col items-center gap-4 border border-[var(--hairline)] bg-[var(--bg-panel)] p-8">
        <div className="w-full h-36 flex items-center justify-center">
          <LabPreviewSvg labId={lab.id} className="w-full h-full" />
        </div>
        <div className="text-center flex flex-col gap-1">
          <h2 className="text-[16px] font-semibold text-[var(--ink-primary)]">
            {lab.title}
          </h2>
          <p className="text-[13px] text-[var(--ink-muted)]">Đang xây dựng</p>
        </div>
      </div>
    </div>
  );
}
