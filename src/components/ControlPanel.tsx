import type { ReactNode } from 'react';

interface ControlPanelProps {
  isOpen: boolean;
  children: ReactNode;
}

export function ControlPanel({ isOpen, children }: ControlPanelProps) {
  return (
    <aside
      aria-label="Bảng thông số"
      aria-hidden={!isOpen}
      className={`overflow-hidden shrink-0 h-full bg-[var(--bg-panel)] transition-[width,flex-basis,max-width,opacity] duration-200 ease-out ${
        isOpen
          ? 'w-[276px] basis-[276px] max-w-[276px] opacity-100 visible border-l border-[var(--hairline)]'
          : 'w-0 basis-0 max-w-0 min-w-0 opacity-0 invisible border-l-0 p-0 pointer-events-none'
      }`}
    >
      <div className="w-[276px] h-full flex flex-col p-3 gap-2.5 overflow-hidden">
        {children}
      </div>
    </aside>
  );
}
