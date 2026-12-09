import { LABS } from '../constants/labs.constants';
import type { ChapterId, LabId } from '../types/lab.types';
import { LabPreviewSvg } from './LabPreviewSvg';

interface HomeGridProps {
  selectedChapter: ChapterId;
  onSelectLab: (labId: LabId) => void;
}

export function HomeGrid({ selectedChapter, onSelectLab }: HomeGridProps) {
  const visibleLabs =
    selectedChapter === 'all'
      ? LABS
      : LABS.filter((lab) => lab.chapter === selectedChapter);

  const emptySlots = Math.max(0, 6 - visibleLabs.length);

  return (
    <main className="flex-1 min-h-0 min-w-0 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 lg:grid-rows-2 gap-px bg-[var(--hairline)] overflow-hidden">
      {visibleLabs.map((lab) => (
        <button
          key={lab.id}
          type="button"
          onClick={() => onSelectLab(lab.id)}
          className="group relative flex flex-col min-h-0 min-w-0 bg-[var(--bg-canvas)] hover:bg-[var(--bg-panel)] transition-colors text-left cursor-pointer focus-visible:z-10"
        >
          <div className="flex-1 min-h-0 w-full flex items-center justify-center p-5 lg:p-7">
            <LabPreviewSvg
              labId={lab.id}
              className="w-full h-full max-w-[340px] max-h-[200px] transition-transform duration-150 group-hover:scale-[1.02]"
            />
          </div>

          <div className="shrink-0 flex items-baseline justify-between gap-3 px-5 py-3.5 border-t border-[var(--hairline)] bg-[var(--bg-panel)]">
            <span className="text-[15px] font-semibold text-[var(--ink-primary)] tracking-tight truncate">
              {lab.title}
            </span>
            <span className="text-[12px] font-medium text-[var(--ink-muted)] whitespace-nowrap shrink-0">
              {lab.chapterLabel}
            </span>
          </div>
        </button>
      ))}

      {Array.from({ length: emptySlots }).map((_, idx) => (
        <div
          key={`empty-${idx}`}
          aria-hidden="true"
          className="hidden lg:block bg-[var(--bg-app)]"
        />
      ))}
    </main>
  );
}
