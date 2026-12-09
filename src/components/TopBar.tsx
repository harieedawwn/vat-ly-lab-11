import {
  LayoutGrid,
  Maximize2,
  PanelRightClose,
  PanelRightOpen,
} from 'lucide-react';
import { CHAPTERS, LABS } from '../constants/labs.constants';
import type { AppView, ChapterId, LabId } from '../types/lab.types';

interface TopBarProps {
  activeView: AppView;
  selectedChapter: ChapterId;
  activeLabId: LabId;
  isPanelOpen: boolean;
  onSelectChapter: (chapter: ChapterId) => void;
  onGoHome: () => void;
  onSelectLab: (labId: LabId) => void;
  onTogglePanel: () => void;
  onEnterFullscreen: () => void;
}

export function TopBar({
  activeView,
  selectedChapter,
  activeLabId,
  isPanelOpen,
  onSelectChapter,
  onGoHome,
  onSelectLab,
  onTogglePanel,
  onEnterFullscreen,
}: TopBarProps) {
  if (activeView === 'home') {
    return (
      <header className="h-11 shrink-0 flex items-center justify-between px-4 border-b border-[var(--hairline)] bg-[var(--bg-panel)]">
        <h1 className="text-[15px] font-semibold tracking-tight text-[var(--ink-primary)] whitespace-nowrap shrink-0">
          Vật lí 11
        </h1>

        <nav aria-label="Lọc theo chương" className="flex items-center gap-1 overflow-x-auto">
          {CHAPTERS.map((chapter) => {
            const active = selectedChapter === chapter.id;
            return (
              <button
                key={chapter.id}
                type="button"
                aria-pressed={active}
                onClick={() => onSelectChapter(chapter.id)}
                className={`h-7 px-2.5 text-[13px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer rounded-[3px] ${
                  active
                    ? 'bg-[var(--ink-primary)] text-[var(--bg-panel)]'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]'
                }`}
              >
                {chapter.label}
              </button>
            );
          })}
        </nav>
      </header>
    );
  }

  return (
    <header className="h-11 shrink-0 flex items-center justify-between gap-2 px-3 border-b border-[var(--hairline)] bg-[var(--bg-panel)]">
      <div className="flex items-center gap-2 min-w-0">
        <button
          type="button"
          onClick={onGoHome}
          aria-label="Trang chủ"
          className="h-8 px-2.5 flex items-center gap-1.5 text-[13px] font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] rounded-[3px] whitespace-nowrap shrink-0 transition-colors cursor-pointer"
        >
          <LayoutGrid className="w-4 h-4 text-[var(--ink-muted)]" strokeWidth={1.75} />
          <span>Vật lí 11</span>
        </button>

        <div className="h-4 w-px bg-[var(--hairline)] shrink-0" aria-hidden="true" />

        <nav aria-label="Danh sách thí nghiệm" className="flex items-center h-11 overflow-x-auto">
          {LABS.map((lab) => {
            const active = activeLabId === lab.id;
            return (
              <button
                key={lab.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => onSelectLab(lab.id)}
                className={`relative h-11 px-2.5 text-[13px] whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'text-[var(--ink-primary)] font-semibold'
                    : 'text-[var(--ink-muted)] font-medium hover:text-[var(--ink-primary)]'
                }`}
              >
                <span>{lab.tabLabel}</span>
                {active && (
                  <span
                    className="absolute left-2 right-2 bottom-0 h-[2px] bg-[var(--phys-blue)]"
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={onTogglePanel}
          aria-expanded={isPanelOpen}
          aria-label={isPanelOpen ? 'Thu gọn bảng' : 'Mở bảng điều khiển'}
          className="h-8 px-2.5 flex items-center gap-1.5 text-[12px] font-medium text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] border border-transparent hover:border-[var(--hairline)] rounded-[3px] whitespace-nowrap shrink-0 transition-colors cursor-pointer"
        >
          {isPanelOpen ? (
            <PanelRightClose className="w-4 h-4" strokeWidth={1.75} />
          ) : (
            <PanelRightOpen className="w-4 h-4" strokeWidth={1.75} />
          )}
          <span className="hidden lg:inline">
            {isPanelOpen ? 'Thu gọn bảng' : 'Mở bảng'}
          </span>
        </button>

        <button
          type="button"
          onClick={onEnterFullscreen}
          aria-label="Toàn màn hình"
          className="h-8 px-2.5 flex items-center gap-1.5 text-[12px] font-medium text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] border border-transparent hover:border-[var(--hairline)] rounded-[3px] whitespace-nowrap shrink-0 transition-colors cursor-pointer"
        >
          <Maximize2 className="w-4 h-4" strokeWidth={1.75} />
          <span className="hidden xl:inline">Toàn màn hình</span>
        </button>
      </div>
    </header>
  );
}
