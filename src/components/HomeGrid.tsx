import { ArrowUpRight, Moon, Sun } from 'lucide-react';
import { CHAPTERS, LABS } from '../constants/labs.constants';
import { useTheme } from '../contexts/ThemeContext';
import { useViewport } from '../contexts/ViewportContext';
import type { ChapterId, LabId } from '../types/lab.types';
import { LabPreviewSvg } from './LabPreviewSvg';

interface HomeGridProps {
  selectedChapter: ChapterId;
  onSelectChapter: (chapter: ChapterId) => void;
  onSelectLab: (labId: LabId) => void;
}

export function HomeGrid({
  selectedChapter,
  onSelectChapter,
  onSelectLab,
}: HomeGridProps) {
  const { isDark, toggleTheme } = useTheme();
  const { isCompactHeight } = useViewport();

  const visibleLabs =
    selectedChapter === 'all'
      ? LABS
      : LABS.filter((lab) => lab.chapter === selectedChapter);

  return (
    <div className="flex-1 min-h-0 min-w-0 flex flex-col bg-[var(--bg-app)] overflow-hidden transition-colors duration-200 animate-fade-slide-in">
      <div
        className={`w-full max-w-[1380px] mx-auto flex-1 min-h-0 flex flex-col ${
          isCompactHeight
            ? 'px-4 pt-2.5 pb-3 gap-2.5'
            : 'px-5 sm:px-7 lg:px-9 pt-4 pb-5 lg:pt-5 lg:pb-6 gap-4 lg:gap-5'
        }`}
      >
        {/* Compact, crisp Home header */}
        <header className="shrink-0 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          {/* Top-left Brand & School identity */}
          <div className="min-w-0">
            <h1
              className={`${
                isCompactHeight ? 'text-[17px]' : 'text-[22px] lg:text-[24px]'
              } font-semibold tracking-tight text-[var(--ink-primary)] leading-tight`}
            >
              Vật Lý Lab 11
            </h1>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span className="text-[10px] font-semibold tracking-wider text-[var(--brand-school)] whitespace-nowrap">
                THPT TRẦN QUỐC TOẢN
              </span>
              {!isCompactHeight && (
                <>
                  <span aria-hidden="true" className="text-[var(--hairline-strong)] text-xs">
                    ·
                  </span>
                  <p className="text-[12.5px] font-normal text-[var(--ink-muted)] truncate">
                    Phòng thí nghiệm tương tác · Chương trình GDPT 2018 (Kết nối tri thức)
                  </p>
                </>
              )}
            </div>
          </div>

          {/* Right: Smooth pill chapter filter + Light/Dark toggle */}
          <div className="flex items-center gap-2 shrink-0 max-w-full">
            <nav
              aria-label="Lọc theo chương"
              className={`flex items-center gap-0.5 ${
                isCompactHeight ? 'p-0.5' : 'p-1 gap-1'
              } rounded-full bg-[var(--bg-panel)] border border-[var(--hairline)] shadow-[var(--shadow-card)] overflow-x-auto max-w-full`}
            >
              {CHAPTERS.map((chapter) => {
                const active = selectedChapter === chapter.id;
                return (
                  <button
                    key={chapter.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onSelectChapter(chapter.id)}
                    className={`${
                      isCompactHeight
                        ? 'h-6.5 px-2.5 text-[11px]'
                        : 'h-8 px-3.5 text-[12.5px]'
                    } rounded-full whitespace-nowrap shrink-0 transition-all duration-150 ease-[var(--ease-out-expo)] active:scale-[0.97] cursor-pointer ${
                      active
                        ? 'bg-[var(--btn-dark-bg)] text-[var(--btn-dark-text)] font-semibold'
                        : 'text-[var(--ink-muted)] font-medium hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]'
                    }`}
                  >
                    {chapter.label}
                  </button>
                );
              })}
            </nav>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? 'Chuyển sang chế độ sáng' : 'Chuyển sang chế độ tối'}
              title={isDark ? 'Chế độ sáng' : 'Chế độ tối'}
              className={`${
                isCompactHeight ? 'w-8 h-8' : 'w-10 h-10'
              } shrink-0 flex items-center justify-center rounded-full bg-[var(--bg-panel)] border border-[var(--hairline)] shadow-[var(--shadow-card)] text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] hover:border-[var(--hairline-strong)] transition-all duration-150 active:scale-[0.97] cursor-pointer`}
            >
              {isDark ? (
                <Sun className={isCompactHeight ? 'w-4 h-4' : 'w-[18px] h-[18px]'} strokeWidth={1.85} />
              ) : (
                <Moon className={isCompactHeight ? 'w-4 h-4' : 'w-[18px] h-[18px]'} strokeWidth={1.85} />
              )}
            </button>
          </div>
        </header>

        {/* 3x2 Interactive Lab Cards fitting 100dvh with zero page scroll */}
        <main
          key={selectedChapter}
          aria-label="Danh sách phòng thí nghiệm"
          className={`flex-1 min-h-0 min-w-0 grid ${
            isCompactHeight
              ? 'grid-cols-3 grid-rows-2 gap-2.5'
              : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 lg:grid-rows-2 gap-4 lg:gap-5'
          } animate-fade-slide-in`}
        >
          {visibleLabs.map((lab) => (
            <button
              key={lab.id}
              type="button"
              onClick={() => onSelectLab(lab.id)}
              className={`group relative flex flex-col min-h-0 min-w-0 ${
                isCompactHeight ? 'rounded-xl' : 'rounded-2xl'
              } bg-[var(--bg-panel)] border border-[var(--hairline)] shadow-[var(--shadow-card)] overflow-hidden text-left cursor-pointer transition-all duration-200 ease-[var(--ease-out-expo)] hover:-translate-y-1 hover:border-[var(--hairline-strong)] hover:shadow-[var(--shadow-card-hover)] active:scale-[0.985] focus-visible:z-10`}
            >
              {/* Clean preview stage */}
              <div
                className={`flex-1 min-h-0 w-full flex items-center justify-center ${
                  isCompactHeight ? 'p-2' : 'p-4 lg:p-6'
                } bg-[var(--bg-canvas)] transition-colors duration-200`}
              >
                <LabPreviewSvg
                  labId={lab.id}
                  className="w-full h-full max-w-[340px] max-h-[210px] transition-transform duration-200 ease-[var(--ease-out-expo)] group-hover:scale-[1.03]"
                />
              </div>

              {/* Clean typographic footer (zero pill badges) */}
              <div
                className={`shrink-0 flex items-center justify-between gap-2 ${
                  isCompactHeight ? 'px-3 py-1.5' : 'px-5 py-3.5'
                } border-t border-[var(--hairline)] bg-[var(--bg-panel)]`}
              >
                <div className="min-w-0 flex flex-col">
                  <span
                    className={`${
                      isCompactHeight ? 'text-[12px]' : 'text-[15px]'
                    } font-semibold text-[var(--ink-primary)] tracking-tight truncate group-hover:text-[var(--phys-blue)] transition-colors duration-150`}
                  >
                    {lab.title}
                  </span>
                  {!isCompactHeight && (
                    <span className="text-[12px] font-medium text-[var(--ink-muted)] mt-0.5 truncate">
                      {lab.chapterLabel}
                    </span>
                  )}
                </div>

                <span
                  aria-hidden="true"
                  className={`${
                    isCompactHeight ? 'w-6 h-6 rounded-lg' : 'w-8 h-8 rounded-xl'
                  } shrink-0 bg-[var(--bg-subtle)] text-[var(--ink-muted)] flex items-center justify-center transition-all duration-200 ease-[var(--ease-out-expo)] group-hover:bg-[var(--phys-blue)] group-hover:text-white`}
                >
                  <ArrowUpRight
                    className={`${
                      isCompactHeight ? 'w-3.5 h-3.5' : 'w-4 h-4'
                    } transition-transform duration-200 group-hover:translate-x-[1px] group-hover:-translate-y-[1px]`}
                    strokeWidth={2}
                  />
                </span>
              </div>
            </button>
          ))}
        </main>
      </div>
    </div>
  );
}
