import { useEffect, useState } from 'react';
import { Minimize2 } from 'lucide-react';
import { HomeGrid } from './components/HomeGrid';
import { LabPlaceholder } from './components/LabPlaceholder';
import { TopBar } from './components/TopBar';
import { LABS } from './constants/labs.constants';
import { OscillationLab } from './labs/oscillation/OscillationLab';
import { WavesLab } from './labs/waves/WavesLab';
import { AcousticsLab } from './labs/acoustics/AcousticsLab';
import { InterferenceLab } from './labs/interference/InterferenceLab';
import { ElectricFieldLab } from './labs/electricField/ElectricFieldLab';
import { CircuitsLab } from './labs/circuits/CircuitsLab';
import type { AppView, ChapterId, LabId } from './types/lab.types';

function getInitialRoute(): { view: AppView; labId: LabId } {
  const params = new URLSearchParams(window.location.search);
  if (params.get('autostart') === '1') {
    return { view: 'lab', labId: 'oscillation' };
  }
  const requested = params.get('lab') as LabId | null;
  if (requested && LABS.some((l) => l.id === requested)) {
    return { view: 'lab', labId: requested };
  }
  return { view: 'home', labId: 'oscillation' };
}

export default function App() {
  const initial = getInitialRoute();
  const [activeView, setActiveView] = useState<AppView>(initial.view);
  const [activeLabId, setActiveLabId] = useState<LabId>(initial.labId);
  const [selectedChapter, setSelectedChapter] = useState<ChapterId>('all');
  const [isPanelOpen, setIsPanelOpen] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Escape key exits fullscreen focus mode cleanly
  useEffect(() => {
    if (!isFullscreen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsFullscreen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFullscreen]);

  const handleOpenLab = (labId: LabId) => {
    setActiveLabId(labId);
    setActiveView('lab');
  };

  const handleGoHome = () => {
    setIsFullscreen(false);
    setActiveView('home');
  };

  const activeLab = LABS.find((l) => l.id === activeLabId) ?? LABS[0];

  return (
    <div className="h-dvh w-screen overflow-hidden flex flex-col select-none bg-[var(--bg-app)] text-[var(--ink-primary)]">
      {!isFullscreen && (
        <TopBar
          activeView={activeView}
          selectedChapter={selectedChapter}
          activeLabId={activeLabId}
          isPanelOpen={isPanelOpen}
          onSelectChapter={setSelectedChapter}
          onGoHome={handleGoHome}
          onSelectLab={handleOpenLab}
          onTogglePanel={() => setIsPanelOpen((prev) => !prev)}
          onEnterFullscreen={() => setIsFullscreen(true)}
        />
      )}

      {activeView === 'home' ? (
        <HomeGrid
          selectedChapter={selectedChapter}
          onSelectLab={handleOpenLab}
        />
      ) : (
        <main className="flex-1 min-h-0 min-w-0 relative flex overflow-hidden">
          {activeLabId === 'oscillation' ? (
            <OscillationLab isPanelOpen={!isFullscreen && isPanelOpen} />
          ) : activeLabId === 'mechanical-waves' ? (
            <WavesLab isPanelOpen={!isFullscreen && isPanelOpen} />
          ) : activeLabId === 'acoustics' ? (
            <AcousticsLab isPanelOpen={!isFullscreen && isPanelOpen} />
          ) : activeLabId === 'interference' ? (
            <InterferenceLab isPanelOpen={!isFullscreen && isPanelOpen} />
          ) : activeLabId === 'electric-field' ? (
            <ElectricFieldLab isPanelOpen={!isFullscreen && isPanelOpen} />
          ) : activeLabId === 'circuits' ? (
            <CircuitsLab isPanelOpen={!isFullscreen && isPanelOpen} />
          ) : (
            <LabPlaceholder lab={activeLab} />
          )}

          {isFullscreen && (
            <button
              type="button"
              onClick={() => setIsFullscreen(false)}
              aria-label="Thoát toàn màn hình"
              className="absolute top-3 right-4 z-20 h-8 px-2.5 flex items-center gap-1.5 text-[12px] font-medium bg-[var(--bg-panel)] text-[var(--ink-primary)] border border-[var(--hairline-strong)] hover:bg-[var(--bg-subtle)] rounded-[3px] whitespace-nowrap transition-colors cursor-pointer"
            >
              <Minimize2 className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>Thoát toàn màn hình</span>
            </button>
          )}
        </main>
      )}
    </div>
  );
}
