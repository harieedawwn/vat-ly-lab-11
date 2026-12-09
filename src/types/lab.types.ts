export type ChapterId = 'all' | 'oscillation' | 'waves' | 'electric-field' | 'circuits';

export type LabId =
  | 'oscillation'
  | 'mechanical-waves'
  | 'acoustics'
  | 'interference'
  | 'electric-field'
  | 'circuits';

export type AppView = 'home' | 'lab';

export interface ChapterMeta {
  id: ChapterId;
  label: string;
}

export interface LabMeta {
  id: LabId;
  title: string;
  tabLabel: string;
  chapter: Exclude<ChapterId, 'all'>;
  chapterLabel: string;
  implemented: boolean;
}

export interface CanvasSize {
  width: number;
  height: number;
  dpr: number;
}

export interface PlaybackControls {
  isPlaying: boolean;
  speedMultiplier: number;
  speedPresets: number[];
  togglePlay: () => void;
  setSpeedMultiplier: (speed: number) => void;
  stepOnce: () => void;
  reset: () => void;
}

export interface CameraControls {
  scale: number;
  offsetX: number;
  offsetY: number;
  zoomIn: () => void;
  zoomOut: () => void;
  resetZoom: () => void;
  setScale: (scale: number) => void;
  /** True when the camera equals the auto-fit default (shows as 'reset' state). */
  isDefault?: boolean;
}

