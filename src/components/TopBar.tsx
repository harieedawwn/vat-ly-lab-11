import {
  LayoutGrid,
  Moon,
  PanelRightClose,
  PanelRightOpen,
  Sun,
} from 'lucide-react';
import { LABS } from '../constants/labs.constants';
import { useTheme } from '../contexts/ThemeContext';
import type { LabId } from '../types/lab.types';

interface TopBarProps {
  activeLabId: LabId;
  isPanelOpen: boolean;
  compact?: boolean;
  onGoHome: () => void;
  onSelectLab: (labId: LabId) => void;
  onTogglePanel: () => void;
}

export function TopBar({
  activeLabId,
  isPanelOpen,
  compact = false,
  onGoHome,
  onSelectLab,
  onTogglePanel,
}: TopBarProps) {
  const { isDark, toggleTheme } = useTheme();

  return (
    <header
      className={`${
        compact ? 'h-10 px-2.5 gap-2' : 'h-12 px-3.5 gap-3'
      } shrink-0 flex items-center justify-between border-b border-[var(--hairline)] bg-[var(--bg-panel)] transition-colors duration-200`}
    >
      {/* Left: Brand lockup & return to Home */}
      <div className="flex items-center gap-2 min-w-0">
        <button
          type="button"
          onClick={onGoHome}
          aria-label="Về trang chủ Vật Lý Lab 11"
          className={`${
            compact ? 'h-8 pl-1.5 pr-2 gap-1.5' : 'h-9 pl-2 pr-2.5 gap-2'
          } flex items-center rounded-xl text-left hover:bg-[var(--bg-subtle)] transition-all duration-150 active:scale-[0.97] whitespace-nowrap shrink-0 cursor-pointer`}
        >
          <span
            className={`${
              compact ? 'w-6 h-6' : 'w-7 h-7'
            } rounded-lg bg-[var(--bg-subtle)] border border-[var(--hairline)] flex items-center justify-center shrink-0`}
          >
            <LayoutGrid
              className={compact ? 'w-3 h-3 text-[var(--ink-primary)]' : 'w-3.5 h-3.5 text-[var(--ink-primary)]'}
              strokeWidth={1.85}
            />
          </span>
          <span className="flex flex-col leading-none">
            <span
              className={`${
                compact ? 'text-[12px]' : 'text-[13.5px]'
              } font-semibold tracking-tight text-[var(--ink-primary)]`}
            >
              Vật Lý Lab 11
            </span>
            <span
              className={`${
                compact ? 'text-[9px] mt-[2px]' : 'text-[10px] mt-[3px]'
              } font-semibold tracking-wider text-[var(--brand-school)]`}
            >
              THPT TRẦN QUỐC TOẢN
            </span>
          </span>
        </button>

        <div
          className={`${compact ? 'h-4' : 'h-5'} w-px bg-[var(--hairline)] shrink-0 hidden sm:block`}
          aria-hidden="true"
        />

        {/* Middle: Smooth pill switcher for 6 labs */}
        <nav
          aria-label="Danh sách thí nghiệm"
          className={`flex items-center gap-0.5 ${
            compact ? 'p-0.5' : 'p-1'
          } rounded-full bg-[var(--tab-rail)] border border-[var(--hairline)] overflow-x-auto`}
        >
          {LABS.map((lab) => {
            const active = activeLabId === lab.id;
            return (
              <button
                key={lab.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => onSelectLab(lab.id)}
                className={`${
                  compact ? 'h-6 px-2.5 text-[11.5px]' : 'h-7 px-3 text-[12.5px]'
                } rounded-full whitespace-nowrap shrink-0 transition-all duration-150 ease-[var(--ease-out-expo)] active:scale-[0.97] cursor-pointer ${
                  active
                    ? 'bg-[var(--tab-active-bg)] text-[var(--ink-primary)] font-semibold shadow-xs border border-[var(--tab-active-border)]'
                    : 'text-[var(--ink-muted)] font-medium hover:text-[var(--ink-primary)] border border-transparent'
                }`}
              >
                {lab.tabLabel}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Right: Theme switch + Panel collapse toggle */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={isDark ? 'Chuyển sang chế độ sáng' : 'Chuyển sang chế độ tối'}
          title={isDark ? 'Chế độ sáng' : 'Chế độ tối'}
          className={`${
            compact ? 'w-7 h-7 rounded-lg' : 'w-8 h-8 rounded-xl'
          } flex items-center justify-center border border-[var(--hairline)] bg-[var(--bg-panel)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] hover:border-[var(--hairline-strong)] transition-all duration-150 active:scale-[0.97] cursor-pointer shrink-0`}
        >
          {isDark ? (
            <Sun className={compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} strokeWidth={1.85} />
          ) : (
            <Moon className={compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} strokeWidth={1.85} />
          )}
        </button>

        <button
          type="button"
          onClick={onTogglePanel}
          aria-expanded={isPanelOpen}
          aria-label={isPanelOpen ? 'Thu gọn bảng' : 'Mở bảng điều khiển'}
          className={`${
            compact ? 'h-7 px-2 text-[11.5px] rounded-lg' : 'h-8 px-2.5 text-[12.5px] rounded-xl'
          } flex items-center gap-1.5 font-medium border border-[var(--hairline)] bg-[var(--bg-panel)] text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] hover:border-[var(--hairline-strong)] whitespace-nowrap shrink-0 transition-all duration-150 active:scale-[0.97] cursor-pointer`}
        >
          {isPanelOpen ? (
            <PanelRightClose
              className={compact ? 'w-3.5 h-3.5 text-[var(--ink-muted)]' : 'w-4 h-4 text-[var(--ink-muted)]'}
              strokeWidth={1.8}
            />
          ) : (
            <PanelRightOpen
              className={compact ? 'w-3.5 h-3.5 text-[var(--ink-muted)]' : 'w-4 h-4 text-[var(--ink-muted)]'}
              strokeWidth={1.8}
            />
          )}
          {!compact && (
            <span className="hidden lg:inline">
              {isPanelOpen ? 'Thu gọn bảng' : 'Mở bảng'}
            </span>
          )}
        </button>
      </div>
    </header>
  );
}
