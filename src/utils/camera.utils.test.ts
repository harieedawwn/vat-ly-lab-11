import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_CAMERA,
  MAX_CAMERA_SCALE,
  MIN_CAMERA_SCALE,
  clampCameraScale,
  computeDefaultCamera,
  clientToStage,
  clientToWorld,
  isCompactLandscapeHeight,
  isPortraitMobileViewport,
  panCamera,
  pinchCamera,
  stageToWorld,
  zoomCameraAtPoint,
} from './camera.utils.ts';

describe('camera.utils', () => {
  it('clamps scale within [0.55, 2.5]', () => {
    assert.equal(clampCameraScale(0.2), MIN_CAMERA_SCALE);
    assert.equal(clampCameraScale(5.0), MAX_CAMERA_SCALE);
    assert.equal(clampCameraScale(1.5), 1.5);
    assert.equal(clampCameraScale(Number.NaN), 1);
  });

  it('zoomCameraAtPoint keeps world point stationary under cursor', () => {
    const anchorX = 320;
    const anchorY = 180;
    const zoomed = zoomCameraAtPoint(DEFAULT_CAMERA, 2, anchorX, anchorY, 1000, 600);
    assert.equal(zoomed.scale, 2);

    const worldAfter = stageToWorld(anchorX, anchorY, zoomed);
    assert.ok(Math.abs(worldAfter.x - anchorX) < 1e-6);
    assert.ok(Math.abs(worldAfter.y - anchorY) < 1e-6);
  });

  it('panCamera shifts offsets and clamps within stage bounds', () => {
    const zoomed = zoomCameraAtPoint(DEFAULT_CAMERA, 2, 500, 300, 1000, 600);
    const panned = panCamera(zoomed, 100, -50, 1000, 600);
    assert.equal(panned.offsetX, zoomed.offsetX + 100);
    assert.equal(panned.offsetY, zoomed.offsetY - 50);

    const extreme = panCamera(zoomed, 5000, 5000, 1000, 600);
    assert.ok(extreme.offsetX <= 72);
    assert.ok(extreme.offsetY <= 56);
  });

  it('pinchCamera zooms and translates smoothly around finger midpoint', () => {
    const prevP1 = { x: 400, y: 300 };
    const prevP2 = { x: 600, y: 300 };
    const nextP1 = { x: 350, y: 320 };
    const nextP2 = { x: 650, y: 320 };

    const next = pinchCamera(DEFAULT_CAMERA, prevP1, prevP2, nextP1, nextP2, 1000, 600);
    assert.ok(Math.abs(next.scale - 1.5) < 1e-6);

    const worldAtNextMid = stageToWorld(500, 320, next);
    assert.ok(Math.abs(worldAtNextMid.x - 500) < 1e-6);
    assert.ok(Math.abs(worldAtNextMid.y - 300) < 1e-6);
  });

  it('clientToStage & clientToWorld convert accurately in normal and 90deg-rotated landscape modes', () => {
    // Normal desktop canvas
    const desktopRect = { left: 20, top: 60, right: 1020, bottom: 660, width: 1000, height: 600 };
    const cam = zoomCameraAtPoint(DEFAULT_CAMERA, 2, 500, 300, 1000, 600);
    const pt = clientToWorld(520, 360, desktopRect, 1000, 600, cam, false);
    assert.ok(Math.abs(pt.x - 500) < 1e-6);
    assert.ok(Math.abs(pt.y - 300) < 1e-6);

    // Portrait mobile (390x844) with forced 90deg CW landscape rotation:
    // Logical canvas is 800w x 350h; on screen it occupies rect width=350 (X), height=800 (Y)
    const rotatedRect = { left: 20, right: 370, top: 22, bottom: 822, width: 350, height: 800 };

    // Logical top-left (0, 0) appears at screen top-right (right=370, top=22)
    const topLeft = clientToStage(370, 22, rotatedRect, 800, 350, true);
    assert.ok(Math.abs(topLeft.x - 0) < 1e-6);
    assert.ok(Math.abs(topLeft.y - 0) < 1e-6);

    // Logical bottom-right (800, 350) appears at screen bottom-left (left=20, bottom=822)
    const bottomRight = clientToStage(20, 822, rotatedRect, 800, 350, true);
    assert.ok(Math.abs(bottomRight.x - 800) < 1e-6);
    assert.ok(Math.abs(bottomRight.y - 350) < 1e-6);

    // Logical center (400, 175) appears at screen center (195, 422)
    const center = clientToWorld(195, 422, rotatedRect, 800, 350, DEFAULT_CAMERA, true);
    assert.ok(Math.abs(center.x - 400) < 1e-6);
    assert.ok(Math.abs(center.y - 175) < 1e-6);
  });

  it('computeDefaultCamera: identity on tall stages, auto-fit on short stages', () => {
    assert.deepEqual(computeDefaultCamera(1200, 700), DEFAULT_CAMERA);
    assert.deepEqual(computeDefaultCamera(1200, 560), DEFAULT_CAMERA);

    const phone = computeDefaultCamera(740, 340);
    assert.equal(phone.scale, 0.72);
    assert.ok(phone.offsetY <= -14 && phone.offsetY >= -22);

    const mid = computeDefaultCamera(900, 480);
    assert.ok(Math.abs(mid.scale - 480 / 540) < 1e-9);
    assert.ok(mid.offsetY <= -14 && mid.offsetY >= -22);
  });

  it('detects portrait mobile and compact landscape height accurately', () => {
    assert.equal(isPortraitMobileViewport(390, 844), true);
    assert.equal(isPortraitMobileViewport(844, 390), false);
    assert.equal(isPortraitMobileViewport(1440, 900), false);

    assert.equal(isCompactLandscapeHeight(390, 844), true);
    assert.equal(isCompactLandscapeHeight(844, 390), true);
    assert.equal(isCompactLandscapeHeight(1440, 900), false);
  });
});
