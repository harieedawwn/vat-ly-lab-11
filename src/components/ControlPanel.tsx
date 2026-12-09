import type { ReactNode } from 'react';
import { X } from 'lucide-react';
import { useViewport } from '../contexts/ViewportContext';

interface ControlPanelProps {
  isOpen: boolean;
  children: ReactNode;
}

export function ControlPanel({ isOpen, children }: ControlPanelProps) {
  const { isCompactHeight, closePanel } = useViewport();

  if (isCompactHeight) {
    return (
      <>
        {/* Subtle scrim backdrop to close drawer on tap */}
        <div
          aria-hidden="true"
          onClick={closePanel}
          className={`absolute inset-0 z-20 bg-black/25 dark:bg-black/45 transition-opacity duration-200 ${
            isOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
          }`}
        />
        <aside
          aria-label="Bảng thông số"
          aria-hidden={!isOpen}
          inert={!isOpen ? true : undefined}
          className={`absolute right-0 top-0 bottom-0 z-30 w-[264px] max-w-[82%] bg-[var(--bg-panel)] border-l border-[var(--hairline)] shadow-[var(--shadow-float)] transition-transform duration-[250ms] ease-[var(--ease-out-expo)] ${
            isOpen ? 'translate-x-0' : 'translate-x-full pointer-events-none'
          }`}
        >
          <div className="h-full flex flex-col">
            <div className="shrink-0 flex items-center justify-between px-3 py-2 border-b border-[var(--hairline)]">
              <span className="text-[12px] font-semibold text-[var(--ink-primary)]">
                Thông số thí nghiệm
              </span>
              <button
                type="button"
                onClick={closePanel}
                aria-label="Đóng bảng thông số"
                className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" strokeWidth={1.9} />
              </button>
            </div>
            <div className="flex-1 min-h-0 flex flex-col p-3 gap-2 overflow-y-auto overflow-x-hidden">
              {children}
            </div>
          </div>
        </aside>
      </>
    );
  }

  return (
    <aside
      aria-label="Bảng thông số"
      aria-hidden={!isOpen}
      inert={!isOpen ? true : undefined}
      className={`shrink-0 h-full overflow-hidden bg-[var(--bg-panel)] transition-[width,flex-basis,max-width,opacity] duration-[250ms] ease-[var(--ease-out-expo)] ${
        isOpen
          ? 'w-[280px] basis-[280px] max-w-[280px] opacity-100 border-l border-[var(--hairline)]'
          : 'w-0 basis-0 max-w-0 min-w-0 opacity-0 border-l-0 pointer-events-none'
      }`}
    >
      <div
        className={`w-[280px] min-w-[280px] h-full flex flex-col p-3.5 gap-2.5 overflow-y-auto overflow-x-hidden transition-[transform,opacity] duration-[250ms] ease-[var(--ease-out-expo)] ${
          isOpen ? 'translate-x-0 opacity-100' : 'translate-x-4 opacity-0'
        }`}
      >
        {children}
      </div>
    </aside>
  );
}
