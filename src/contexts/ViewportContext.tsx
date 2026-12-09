import { createContext, useContext } from 'react';

export interface ViewportContextValue {
  isRotatedLandscape: boolean;
  isCompactHeight: boolean;
  isFullscreen: boolean;
  closePanel: () => void;
}

const defaultValue: ViewportContextValue = {
  isRotatedLandscape: false,
  isCompactHeight: false,
  isFullscreen: false,
  closePanel: () => {},
};

export const ViewportContext = createContext<ViewportContextValue>(defaultValue);

export function useViewport(): ViewportContextValue {
  return useContext(ViewportContext);
}
