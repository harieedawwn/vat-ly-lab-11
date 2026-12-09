import { useCallback, useEffect, useMemo, useState } from 'react';
import { Maximize2, Minimize2 } from 'lucide-react';
import { HomeGrid } from './components/HomeGrid';
import { LabPlaceholder } from './components/LabPlaceholder';
import { TopBar } from './components/TopBar';
import { LABS } from './constants/labs.constants';
import { ViewportContext } from './contexts/ViewportContext';
import { OscillationLab } from './labs/oscillation/OscillationLab';
import { WavesLab } from './labs/waves/WavesLab';
import { AcousticsLab } from './labs/acoustics/AcousticsLab';
import { InterferenceLab } from './labs/interference/InterferenceLab';
import { ElectricFieldLab } from './labs/electricField/ElectricFieldLab';
import { CircuitsLab } from './labs/circuits/CircuitsLab';
import type { AppView, ChapterId, LabId } from './types/lab.types';
import {
  isCompactLandscapeHeight,
  isPortraitMobileViewport,
} from './utils/camera.utils';
import { parseInitialRoute } from './utils/route.utils';

const FS_PROMPT_STORAGE_KEY = 'vatly-lab-11-fs-prompt-dismissed';

function getInitialRoute(): { view: AppView; labId: LabId } {
  if (typeof window === 'undefined') {
    return { view: 'home', labId: 'oscillation' };
  }
  const parsed = parseInitialRoute(window.location.search, window.location.hash);
  if (parsed.lab) {
    return { view: 'lab', labId: parsed.lab };
  }
  if (parsed.autostart) {
    return { view: 'lab', labId: 'oscillation' };
  }
  return { view: 'home', labId: 'oscillation' };
}

function getViewportFlags() {
  if (typeof window === 'undefined') {
    return { isRotatedLandscape: false, isCompactHeight: false };
  }
  const w = window.innerWidth;
  const h = window.innerHeight;
  return {
    isRotatedLandscape: isPortraitMobileViewport(w, h),
    isCompactHeight: isCompactLandscapeHeight(w, h),
  };
}

function getNativeFullscreenElement(): Element | null {
  if (typeof document === 'undefined') return null;
  const doc = document as Document & { webkitFullscreenElement?: Element | null };
  return doc.fullscreenElement ?? doc.webkitFullscreenElement ?? null;
}

function shouldShowInitialFsPrompt(): boolean {
  if (typeof window === 'undefined') return false;
  if (getNativeFullscreenElement()) return false;
  try {
    return window.sessionStorage.getItem(FS_PROMPT_STORAGE_KEY) !== '1';
  } catch {
    return true;
  }
}

export default function App() {
  const initial = useMemo(() => getInitialRoute(), []);
  const initialViewport = useMemo(() => getViewportFlags(), []);

  const [activeView, setActiveView] = useState<AppView>(initial.view);
  const [activeLabId, setActiveLabId] = useState<LabId>(initial.labId);
  const [selectedChapter, setSelectedChapter] = useState<ChapterId>('all');
  const [isRotatedLandscape, setIsRotatedLandscape] = useState(
    initialViewport.isRotatedLandscape,
  );
  const [isCompactHeight, setIsCompactHeight] = useState(
    initialViewport.isCompactHeight,
  );
  const [isPanelOpen, setIsPanelOpen] = useState(!initialViewport.isCompactHeight);
  const [isFullscreen, setIsFullscreen] = useState(
    () => Boolean(getNativeFullscreenElement()),
  );
  const [showFsPrompt, setShowFsPrompt] = useState(shouldShowInitialFsPrompt);

  // Sync portrait-mobile forced landscape & compact height flags on resize / orientation change
  useEffect(() => {
    const syncViewport = () => {
      const next = getViewportFlags();
      setIsRotatedLandscape(next.isRotatedLandscape);
      setIsCompactHeight((prev) => {
        if (!prev && next.isCompactHeight) {
          setIsPanelOpen(false);
        }
        return next.isCompactHeight;
      });
    };

    window.addEventListener('resize', syncViewport);
    window.addEventListener('orientationchange', syncViewport);
    return () => {
      window.removeEventListener('resize', syncViewport);
      window.removeEventListener('orientationchange', syncViewport);
    };
  }, []);

  // Expose viewport flags as data attributes on <html> for CSS & usePhysicsCanvas
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.rotatedLandscape = isRotatedLandscape ? 'true' : 'false';
    root.dataset.compactViewport = isCompactHeight ? 'true' : 'false';
  }, [isRotatedLandscape, isCompactHeight]);

  const dismissFsPrompt = useCallback(() => {
    setShowFsPrompt(false);
    try {
      window.sessionStorage.setItem(FS_PROMPT_STORAGE_KEY, '1');
    } catch {
      // Ignore storage restrictions in private/Zalo webviews
    }
  }, []);

  const enterFullscreen = useCallback(async () => {
    dismissFsPrompt();
    setIsFullscreen(true);
    try {
      const el = document.documentElement as HTMLElement & {
        webkitRequestFullscreen?: () => Promise<void> | void;
      };
      if (el.requestFullscreen) {
        await el.requestFullscreen();
      } else if (el.webkitRequestFullscreen) {
        await el.webkitRequestFullscreen();
      }
      const orientation = screen.orientation as ScreenOrientation & {
        lock?: (mode: string) => Promise<void>;
      };
      orientation?.lock?.('landscape')?.catch(() => {});
    } catch {
      // Fallback gracefully when Fullscreen API is blocked (iOS Safari / Zalo WebView)
    }
  }, [dismissFsPrompt]);

  const exitFullscreen = useCallback(async () => {
    setIsFullscreen(false);
    try {
      const doc = document as Document & {
        webkitFullscreenElement?: Element | null;
        webkitExitFullscreen?: () => Promise<void> | void;
      };
      if (doc.fullscreenElement && doc.exitFullscreen) {
        await doc.exitFullscreen();
      } else if (doc.webkitFullscreenElement && doc.webkitExitFullscreen) {
        await doc.webkitExitFullscreen();
      }
    } catch {
      // Ignore exit errors
    }
  }, []);

  const toggleFullscreen = useCallback(() => {
    if (isFullscreen) {
      void exitFullscreen();
    } else {
      void enterFullscreen();
    }
  }, [isFullscreen, enterFullscreen, exitFullscreen]);

  // Sync with browser fullscreenchange & Escape key fallback
  useEffect(() => {
    const handleFsChange = () => {
      const nativeFs = Boolean(getNativeFullscreenElement());
      setIsFullscreen(nativeFs);
      if (nativeFs) {
        dismissFsPrompt();
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isFullscreen && !getNativeFullscreenElement()) {
        setIsFullscreen(false);
      }
    };

    document.addEventListener('fullscreenchange', handleFsChange);
    document.addEventListener('webkitfullscreenchange', handleFsChange);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('fullscreenchange', handleFsChange);
      document.removeEventListener('webkitfullscreenchange', handleFsChange);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isFullscreen, dismissFsPrompt]);

  const handleOpenLab = (labId: LabId) => {
    setActiveLabId(labId);
    setActiveView('lab');
  };

  const handleGoHome = () => {
    setActiveView('home');
  };

  const closePanel = useCallback(() => {
    setIsPanelOpen(false);
  }, []);

  const viewportContextValue = useMemo(
    () => ({
      isRotatedLandscape,
      isCompactHeight,
      isFullscreen,
      closePanel,
    }),
    [isRotatedLandscape, isCompactHeight, isFullscreen, closePanel],
  );

  const activeLab = LABS.find((l) => l.id === activeLabId) ?? LABS[0];
  const shiftFsButtonLeft = isPanelOpen && !isCompactHeight;

  return (
    <ViewportContext.Provider value={viewportContextValue}>
      <div
        className={`${
          isRotatedLandscape ? 'forced-landscape' : 'h-dvh w-screen'
        } overflow-hidden flex flex-col select-none bg-[var(--bg-app)] text-[var(--ink-primary)] transition-colors duration-200 relative`}
      >
        {/* First-visit polite fullscreen prompt (once per session) */}
        {showFsPrompt && !isFullscreen && (
          <div
            role="dialog"
            aria-label="Gợi ý toàn màn hình"
            className={`absolute ${
              activeView === 'lab'
                ? isCompactHeight
                  ? 'top-12'
                  : 'top-14'
                : isCompactHeight
                  ? 'bottom-3'
                  : 'bottom-5'
            } left-1/2 -translate-x-1/2 z-50 max-w-[calc(100%-24px)] flex items-center gap-2.5 pl-3.5 pr-2 py-2 rounded-2xl bg-[var(--bg-panel)] border border-[var(--hairline-strong)] shadow-[var(--shadow-float)] animate-fade-slide-in`}
          >
            <Maximize2
              className="w-4 h-4 text-[var(--phys-blue)] shrink-0"
              strokeWidth={2}
            />
            <span className="text-[12.5px] font-medium text-[var(--ink-primary)] whitespace-nowrap truncate">
              Mở Toàn màn hình để quan sát thí nghiệm rõ nhất?
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => void enterFullscreen()}
                className="h-8 px-3 rounded-xl bg-[var(--phys-blue)] text-white text-[12px] font-semibold whitespace-nowrap transition-all duration-150 active:scale-[0.97] cursor-pointer"
              >
                Toàn màn hình
              </button>
              <button
                type="button"
                onClick={dismissFsPrompt}
                className="h-8 px-2.5 rounded-xl bg-[var(--bg-subtle)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)] text-[12px] font-medium whitespace-nowrap transition-all duration-150 active:scale-[0.97] cursor-pointer"
              >
                Để sau
              </button>
            </div>
          </div>
        )}

        {activeView === 'home' ? (
          <HomeGrid
            selectedChapter={selectedChapter}
            onSelectChapter={setSelectedChapter}
            onSelectLab={handleOpenLab}
          />
        ) : (
          <>
            {!isFullscreen && (
              <TopBar
                activeLabId={activeLabId}
                isPanelOpen={isPanelOpen}
                compact={isCompactHeight}
                onGoHome={handleGoHome}
                onSelectLab={handleOpenLab}
                onTogglePanel={() => setIsPanelOpen((prev) => !prev)}
              />
            )}
            <main
              key={activeLabId}
              className="flex-1 min-h-0 min-w-0 relative flex overflow-hidden animate-fade-slide-in"
            >
              {activeLabId === 'oscillation' ? (
                <OscillationLab isPanelOpen={isPanelOpen} />
              ) : activeLabId === 'mechanical-waves' ? (
                <WavesLab isPanelOpen={isPanelOpen} />
              ) : activeLabId === 'acoustics' ? (
                <AcousticsLab isPanelOpen={isPanelOpen} />
              ) : activeLabId === 'interference' ? (
                <InterferenceLab isPanelOpen={isPanelOpen} />
              ) : activeLabId === 'electric-field' ? (
                <ElectricFieldLab isPanelOpen={isPanelOpen} />
              ) : activeLabId === 'circuits' ? (
                <CircuitsLab isPanelOpen={isPanelOpen} />
              ) : (
                <LabPlaceholder lab={activeLab} />
              )}

              {/* Compact round Fullscreen button fixed at bottom-right of canvas stage */}
              <button
                type="button"
                onClick={toggleFullscreen}
                aria-label={isFullscreen ? 'Thoát toàn màn hình' : 'Toàn màn hình'}
                title={isFullscreen ? 'Thoát toàn màn hình' : 'Toàn màn hình'}
                className={`absolute ${
                  isCompactHeight ? 'bottom-3' : 'bottom-4'
                } ${
                  shiftFsButtonLeft ? 'right-[296px]' : 'right-4'
                } z-20 w-[38px] h-[38px] rounded-full flex items-center justify-center bg-[var(--bg-panel)] border border-[var(--hairline)] shadow-[var(--shadow-float)] text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] hover:border-[var(--hairline-strong)] transition-[right,transform,background-color,border-color] duration-[250ms] ease-[var(--ease-out-expo)] active:scale-[0.94] cursor-pointer`}
              >
                {isFullscreen ? (
                  <Minimize2 className="w-4 h-4" strokeWidth={1.9} />
                ) : (
                  <Maximize2 className="w-4 h-4" strokeWidth={1.9} />
                )}
              </button>
            </main>
          </>
        )}
      </div>
    </ViewportContext.Provider>
  );
}
