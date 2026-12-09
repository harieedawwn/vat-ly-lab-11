export interface CameraState {
  scale: number;
  offsetX: number;
  offsetY: number;
}

export interface Point2D {
  x: number;
  y: number;
}

export interface RectLike {
  left: number;
  right: number;
  top: number;
  bottom: number;
  width: number;
  height: number;
}

export const MIN_CAMERA_SCALE = 0.55;
export const MAX_CAMERA_SCALE = 2.5;

export const DEFAULT_CAMERA: CameraState = {
  scale: 1,
  offsetX: 0,
  offsetY: 0,
};

export const DESKTOP_STAGE_MIN_HEIGHT = 560;

/**
 * Auto-fit camera derived from the real stage size (no per-device hardcoding).
 * Desktop / tall stages: identity. Short stages (phone landscape): scale down a
 * little and nudge up so the whole experiment clears the playback bar and the
 * zoom / fullscreen buttons in the bottom corners.
 */
export function computeDefaultCamera(
  stageWidth: number,
  stageHeight: number,
): CameraState {
  if (
    !(stageWidth > 0) ||
    !(stageHeight > 0) ||
    stageHeight >= DESKTOP_STAGE_MIN_HEIGHT
  ) {
    return { ...DEFAULT_CAMERA };
  }
  const scale = Math.max(0.72, Math.min(0.92, stageHeight / 540));
  const t = (0.92 - scale) / (0.92 - 0.72); // 0 at 0.92 -> 1 at 0.72
  return {
    scale,
    offsetX: (stageWidth * (1 - scale)) / 2,
    offsetY: -(14 + 8 * t),
  };
}

export function clampCameraScale(scale: number): number {
  if (!Number.isFinite(scale)) return 1;
  return Math.max(MIN_CAMERA_SCALE, Math.min(MAX_CAMERA_SCALE, scale));
}

export function clampCameraOffset(
  camera: CameraState,
  stageWidth: number,
  stageHeight: number,
): CameraState {
  const scale = clampCameraScale(camera.scale);
  if (stageWidth <= 0 || stageHeight <= 0) {
    return { scale, offsetX: 0, offsetY: 0 };
  }

  let offsetX = Number.isFinite(camera.offsetX) ? camera.offsetX : 0;
  let offsetY = Number.isFinite(camera.offsetY) ? camera.offsetY : 0;

  if (scale <= 1) {
    // Zoomed-out: content stays inside the stage, with a small slack so the
    // auto-fit offset (slightly negative Y on short screens) is reachable.
    const slackX = Math.min(28, stageWidth * 0.04);
    const slackY = Math.min(28, stageHeight * 0.06);
    const maxShiftX = stageWidth * (1 - scale);
    const maxShiftY = stageHeight * (1 - scale);
    offsetX = Math.max(-slackX, Math.min(maxShiftX + slackX, offsetX));
    offsetY = Math.max(-slackY, Math.min(maxShiftY + slackY, offsetY));
  } else {
    const padX = Math.min(72, stageWidth * 0.08);
    const padY = Math.min(56, stageHeight * 0.08);
    const minOffsetX = stageWidth - stageWidth * scale - padX;
    const maxOffsetX = padX;
    const minOffsetY = stageHeight - stageHeight * scale - padY;
    const maxOffsetY = padY;
    offsetX = Math.max(minOffsetX, Math.min(maxOffsetX, offsetX));
    offsetY = Math.max(minOffsetY, Math.min(maxOffsetY, offsetY));
  }

  return { scale, offsetX, offsetY };
}

export function zoomCameraAtPoint(
  camera: CameraState,
  targetScale: number,
  stageX: number,
  stageY: number,
  stageWidth: number,
  stageHeight: number,
): CameraState {
  const nextScale = clampCameraScale(targetScale);
  const currentScale = clampCameraScale(camera.scale);
  const worldX = (stageX - camera.offsetX) / currentScale;
  const worldY = (stageY - camera.offsetY) / currentScale;

  const nextOffsetX = stageX - worldX * nextScale;
  const nextOffsetY = stageY - worldY * nextScale;

  return clampCameraOffset(
    { scale: nextScale, offsetX: nextOffsetX, offsetY: nextOffsetY },
    stageWidth,
    stageHeight,
  );
}

export function panCamera(
  camera: CameraState,
  deltaStageX: number,
  deltaStageY: number,
  stageWidth: number,
  stageHeight: number,
): CameraState {
  return clampCameraOffset(
    {
      scale: camera.scale,
      offsetX: camera.offsetX + deltaStageX,
      offsetY: camera.offsetY + deltaStageY,
    },
    stageWidth,
    stageHeight,
  );
}

export function pinchCamera(
  camera: CameraState,
  prevP1: Point2D,
  prevP2: Point2D,
  nextP1: Point2D,
  nextP2: Point2D,
  stageWidth: number,
  stageHeight: number,
): CameraState {
  const currentScale = clampCameraScale(camera.scale);
  const prevDist = Math.hypot(prevP2.x - prevP1.x, prevP2.y - prevP1.y);
  const nextDist = Math.hypot(nextP2.x - nextP1.x, nextP2.y - nextP1.y);

  const prevMidX = (prevP1.x + prevP2.x) * 0.5;
  const prevMidY = (prevP1.y + prevP2.y) * 0.5;
  const nextMidX = (nextP1.x + nextP2.x) * 0.5;
  const nextMidY = (nextP1.y + nextP2.y) * 0.5;

  const worldX = (prevMidX - camera.offsetX) / currentScale;
  const worldY = (prevMidY - camera.offsetY) / currentScale;

  const scaleFactor = prevDist > 4 ? nextDist / prevDist : 1;
  const nextScale = clampCameraScale(currentScale * scaleFactor);

  const nextOffsetX = nextMidX - worldX * nextScale;
  const nextOffsetY = nextMidY - worldY * nextScale;

  return clampCameraOffset(
    { scale: nextScale, offsetX: nextOffsetX, offsetY: nextOffsetY },
    stageWidth,
    stageHeight,
  );
}

export function clientToStage(
  clientX: number,
  clientY: number,
  rect: RectLike,
  logicalWidth: number,
  logicalHeight: number,
  isRotatedLandscape = false,
): Point2D {
  if (isRotatedLandscape) {
    // Container is CSS-rotated 90deg clockwise:
    // logical +X runs along screen +Y (top -> bottom),
    // logical +Y runs along screen -X (right -> left).
    const x =
      rect.height > 0 ? ((clientY - rect.top) / rect.height) * logicalWidth : 0;
    const y =
      rect.width > 0 ? ((rect.right - clientX) / rect.width) * logicalHeight : 0;
    return { x, y };
  }

  const x =
    rect.width > 0 ? ((clientX - rect.left) / rect.width) * logicalWidth : 0;
  const y =
    rect.height > 0 ? ((clientY - rect.top) / rect.height) * logicalHeight : 0;
  return { x, y };
}

export function stageToWorld(
  stageX: number,
  stageY: number,
  camera: CameraState,
): Point2D {
  const scale = clampCameraScale(camera.scale);
  return {
    x: (stageX - camera.offsetX) / scale,
    y: (stageY - camera.offsetY) / scale,
  };
}

export function clientToWorld(
  clientX: number,
  clientY: number,
  rect: RectLike,
  logicalWidth: number,
  logicalHeight: number,
  camera: CameraState,
  isRotatedLandscape = false,
): Point2D {
  const stagePt = clientToStage(
    clientX,
    clientY,
    rect,
    logicalWidth,
    logicalHeight,
    isRotatedLandscape,
  );
  return stageToWorld(stagePt.x, stagePt.y, camera);
}

export function isPortraitMobileViewport(width: number, height: number): boolean {
  return width < height && width <= 900;
}

export function isCompactLandscapeHeight(
  viewportWidth: number,
  viewportHeight: number,
): boolean {
  const effectiveHeight = isPortraitMobileViewport(viewportWidth, viewportHeight)
    ? viewportWidth
    : viewportHeight;
  return effectiveHeight <= 520;
}
