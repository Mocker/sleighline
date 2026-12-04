// Entry point: renderer, scene, camera, and the requestAnimationFrame loop.
// Pure helpers are exported for tests; `start()` is the only code that touches the DOM/WebGL and
// it auto-runs only in a browser with the game canvas present (never under vitest).
import * as THREE from 'three';
import {
  BOOST_OVERSHOOT,
  CAMERA_BACK,
  CAMERA_FOLLOW_LERP,
  CAMERA_FOV_MAX,
  CAMERA_FOV_MIN,
  CAMERA_FAR,
  CAMERA_HEIGHT,
  CAMERA_LOOK_AHEAD,
  CAMERA_NEAR,
  FILL_GROUND_COLOR,
  FILL_INTENSITY,
  FILL_SKY_COLOR,
  MAX_FRAME_DELTA,
  MENU_CAMERA_POSE,
  PIXEL_RATIO_CAP,
  SLEIGH_MAX_SPEED,
  SUN_COLOR,
  SUN_INTENSITY,
  SUN_POSITION,
} from './config';
import { createAudioState, setMuted, setPageHidden, unlock } from './audio';
import { createHud, setPaused } from './hud';
import { createObstacles, shakeOffset } from './obstacles';
import { createPickups } from './pickups';
import { loadPropTextures } from './props';
import { consumeAction, consumePause, getInput, initInput, pressAction } from './input';
import { createSleigh } from './sleigh';
import { createRunState, update as updateState, type RunState } from './state';
import { createTrack } from './track';

// ---------------------------------------------------------------------------
// Pure helpers
// ---------------------------------------------------------------------------

/** Sentinel for "no previous frame timestamp" (first frame, or just resumed from hidden). */
export const NO_TIMESTAMP = -1;

/** Frame delta in seconds, clamped to [0, MAX_FRAME_DELTA]. Non-finite input yields 0. */
export function clampFrameDelta(rawSeconds: number): number {
  if (!Number.isFinite(rawSeconds) || rawSeconds <= 0) return 0;
  return Math.min(rawSeconds, MAX_FRAME_DELTA);
}

/** Seconds between two rAF timestamps (ms), clamped. 0 when there is no previous timestamp. */
export function frameDeltaFromTimestamps(lastMs: number, nowMs: number): number {
  if (lastMs === NO_TIMESTAMP) return 0;
  return clampFrameDelta((nowMs - lastMs) / 1000);
}

/** Timestamp to remember after a visibility change: cleared when hidden so resume never yields a big dt. */
export function timestampAfterVisibility(hidden: boolean, lastMs: number): number {
  return hidden ? NO_TIMESTAMP : lastMs;
}

/** Device pixel ratio capped at PIXEL_RATIO_CAP; invalid values fall back to 1. */
export function effectivePixelRatio(devicePixelRatio: number, cap: number = PIXEL_RATIO_CAP): number {
  const dpr = Number.isFinite(devicePixelRatio) && devicePixelRatio > 0 ? devicePixelRatio : 1;
  return Math.min(dpr, cap);
}

export interface ResizeResult {
  width: number;
  height: number;
  aspect: number;
}

/** Viewport size to renderer size and aspect; height is guarded so aspect is never Infinity/NaN. */
export function computeResize(width: number, height: number): ResizeResult {
  const w = Math.max(1, Number.isFinite(width) ? width : 1);
  const h = Math.max(1, Number.isFinite(height) ? height : 1);
  return { width: w, height: h, aspect: w / h };
}

export interface CameraPose {
  x: number;
  y: number;
  z: number;
  lookX: number;
  lookY: number;
  lookZ: number;
}

export function createCameraPose(): CameraPose {
  return { x: 0, y: 0, z: 0, lookX: 0, lookY: 0, lookZ: 0 };
}

/**
 * Maps the sleigh's steer-space lateral offset (`sleigh.position`: negative = player's left,
 * positive = player's right) to world X. The chase camera sits behind the sleigh looking down +Z,
 * and in three.js' right-handed system that puts world +X on screen-LEFT, so the offset is mirrored.
 * Everything placed in world space (sleigh group, camera follow, look-at) must use this value.
 * Bank needs no change: group.rotation.z = steer * SLEIGH_MAX_BANK is a clockwise roll as seen from
 * behind for steer > 0, so the right side dips when turning right.
 */
export function worldX(steerPosition: number): number {
  return steerPosition === 0 ? 0 : -steerPosition;
}

/** Moves `current` toward `target` by a CAMERA_FOLLOW_LERP * dt fraction (capped at 1). */
export function lerpCameraX(current: number, target: number, dt: number): number {
  const t = Math.min(1, Math.max(0, CAMERA_FOLLOW_LERP * dt));
  return current + (target - current) * t;
}

/**
 * Chase pose behind the sleigh, written into `out`. Camera X lerps toward the sleigh's X;
 * look-at stays on the sleigh's lateral position, CAMERA_LOOK_AHEAD ahead.
 */
export function chaseCameraTarget(
  sleighX: number,
  sleighZ: number,
  currentCameraX: number,
  dt: number,
  out: CameraPose,
): CameraPose {
  out.x = lerpCameraX(currentCameraX, sleighX, dt);
  out.y = CAMERA_HEIGHT;
  out.z = sleighZ - CAMERA_BACK;
  out.lookX = sleighX;
  out.lookY = 0;
  out.lookZ = sleighZ + CAMERA_LOOK_AHEAD;
  return out;
}

/** FOV between CAMERA_FOV_MIN and CAMERA_FOV_MAX by speed / (max speed + overshoot), clamped. */
export function fovForSpeed(speed: number): number {
  const ratio = Number.isFinite(speed) ? Math.min(1, Math.max(0, speed / (SLEIGH_MAX_SPEED + BOOST_OVERSHOOT))) : 0;
  return CAMERA_FOV_MIN + (CAMERA_FOV_MAX - CAMERA_FOV_MIN) * ratio;
}

/** Fixed menu/done camera pose written into `out` (no lerp). */
export function menuCameraPose(out: CameraPose): CameraPose {
  out.x = MENU_CAMERA_POSE.position.x;
  out.y = MENU_CAMERA_POSE.position.y;
  out.z = MENU_CAMERA_POSE.position.z;
  out.lookX = MENU_CAMERA_POSE.lookAt.x;
  out.lookY = MENU_CAMERA_POSE.lookAt.y;
  out.lookZ = MENU_CAMERA_POSE.lookAt.z;
  return out;
}

/** Pose for the current phase: chase while racing, fixed menu pose otherwise. */
export function cameraPoseForPhase(
  phase: RunState['phase'],
  sleighX: number,
  currentCameraX: number,
  dt: number,
  out: CameraPose,
): CameraPose {
  return phase === 'racing' ? chaseCameraTarget(sleighX, 0, currentCameraX, dt, out) : menuCameraPose(out);
}

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------

/** One directional light plus fill; shadows are off (no shadow map allocated). */
export function setupLights(scene: THREE.Scene): { sun: THREE.DirectionalLight; fill: THREE.HemisphereLight } {
  const sun = new THREE.DirectionalLight(SUN_COLOR, SUN_INTENSITY);
  sun.position.set(SUN_POSITION.x, SUN_POSITION.y, SUN_POSITION.z);
  const fill = new THREE.HemisphereLight(FILL_SKY_COLOR, FILL_GROUND_COLOR, FILL_INTENSITY);
  scene.add(sun, fill);
  return { sun, fill };
}

export function start(canvas: HTMLCanvasElement, hudRoot: HTMLElement): void {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(effectivePixelRatio(window.devicePixelRatio));

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(CAMERA_FOV_MIN, 1, CAMERA_NEAR, CAMERA_FAR);

  setupLights(scene);

  loadPropTextures(); // non-blocking; markers show primitive fallbacks until each texture is ready
  const sleigh = createSleigh(scene);
  const track = createTrack(scene);
  const pickups = createPickups(scene);
  const obstacles = createObstacles(scene);
  const audio = createAudioState();
  let paused = false;
  let hidden = document.hidden;
  const setPause = (value: boolean): void => {
    paused = value;
    setPaused(hud, value);
    setPageHidden(audio, hidden || value); // pauses/resumes the music with the game
  };
  const togglePause = (): void => {
    if (paused) setPause(false);
    else if (runState.phase === 'racing') setPause(true);
  };
  const hud = createHud(hudRoot, pressAction, () => {
    setMuted(audio, !audio.muted);
    hud.audioMuted = audio.muted;
  }, togglePause);
  hud.audioMuted = audio.muted;
  const runState = createRunState();
  // The HUD owns the ACTION button and forwards via pressAction, so initInput gets no button.
  initInput(canvas);

  // First_Interaction: unlock audio on the first keyboard/mouse/touch event, then stop listening.
  const interactionEvents = ['keydown', 'pointerdown', 'mousedown', 'touchstart'] as const;
  const onFirstInteraction = (): void => {
    for (const name of interactionEvents) window.removeEventListener(name, onFirstInteraction);
    unlock(audio);
  };
  for (const name of interactionEvents) window.addEventListener(name, onFirstInteraction);

  const deps = { sleigh, track, hud, pickups, obstacles, audio, input: getInput() };
  const pose = createCameraPose();
  let cameraX = 0;
  let lastFov = -1;
  let lastTs = NO_TIMESTAMP;

  const resize = (): void => {
    const r = computeResize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(effectivePixelRatio(window.devicePixelRatio));
    renderer.setSize(r.width, r.height, false);
    camera.aspect = r.aspect;
    camera.updateProjectionMatrix();
  };
  window.addEventListener('resize', resize);
  resize();

  document.addEventListener('visibilitychange', () => {
    hidden = document.hidden;
    lastTs = timestampAfterVisibility(hidden, lastTs);
    if (hidden && runState.phase === 'racing') paused = true; // switching tabs pauses the run
    setPaused(hud, paused);
    setPageHidden(audio, hidden || paused);
  });

  const frame = (now: number): void => {
    requestAnimationFrame(frame);
    if (hidden) {
      lastTs = NO_TIMESTAMP;
      return;
    }
    const dt = frameDeltaFromTimestamps(lastTs, now);
    lastTs = now;

    if (consumePause()) togglePause();
    if (paused) {
      consumeAction(); // presses while paused must not fire on resume
      renderer.render(scene, camera);
      return;
    }

    deps.input = getInput();
    updateState(dt, runState, deps);

    // sleigh.update tracks lateral offset in `sleigh.position`; place the group here.
    const sleighWorldX = worldX(sleigh.position);
    sleigh.group.position.x = sleighWorldX;

    cameraPoseForPhase(runState.phase, sleighWorldX, cameraX, dt, pose);
    cameraX = pose.x;
    // Shake is a scalar added to the base pose each frame; the base is rewritten every frame,
    // so the camera returns to its base position as soon as the shake ends (offset 0).
    camera.position.set(pose.x + shakeOffset(runState.shakeRemaining), pose.y, pose.z);
    camera.lookAt(pose.lookX, pose.lookY, pose.lookZ);
    const fov = runState.phase === 'racing' ? fovForSpeed(runState.speed) : CAMERA_FOV_MIN;
    if (fov !== lastFov) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
      lastFov = fov;
    }

    renderer.render(scene, camera);
  };
  requestAnimationFrame(frame);
}

if (import.meta.env?.MODE !== 'test' && typeof document !== 'undefined') {
  const canvas = document.getElementById('game-canvas');
  const hudRoot = document.getElementById('hud-root');
  if (canvas instanceof HTMLCanvasElement && hudRoot) start(canvas, hudRoot);
}
