import { describe, it, expect } from 'vitest';
import * as config from '../../src/config';

const REQUIRED_CONSTANTS = [
  'PIXEL_RATIO_CAP', 'MAX_FRAME_DELTA', 'SHADOW_MAP_SIZE',
  'SLEIGH_ACCELERATION', 'SLEIGH_MIN_SPEED', 'SLEIGH_BASE_SPEED', 'SLEIGH_MAX_SPEED',
  'STEER_SPEED', 'LANE_HALF_WIDTH', 'SLEIGH_MAX_BANK',
  'SLEIGH_LENGTH', 'SLEIGH_FORWARD_AXIS', 'SLEIGH_YAW_OFFSET', 'SLEIGH_TRIM', 'SLEIGH_MATERIAL', 'FALLBACK_SLEIGH',
  'NEEDLE_SWEEP_RATE', 'SWEET_SPOT_MIN', 'SWEET_SPOT_MAX', 'PERFECT_BOOST_GAIN',
  'WEAK_BOOST_GAIN', 'OVERHEAT_SPEED_LOSS', 'OVERHEAT_COAL_PENALTY', 'BOOST_COOLDOWN',
  'BOOST_OVERSHOOT', 'BOOST_DECAY_RATE',
  'SEGMENT_LENGTH', 'SEGMENT_COUNT', 'SEGMENT_RECYCLE_DISTANCE', 'SCENERY_SEED',
  'MENU_SCROLL_SPEED',
  'COLOR_GOLD', 'COLOR_NEON', 'COLOR_RED', 'COLOR_NIGHT_SKY',
  'RUN_DURATION', 'RESTART_LOCKOUT', 'HUD_FLASH_DURATION', 'HIGH_SCORE_STORAGE_KEY',
  'CAMERA_BACK', 'CAMERA_HEIGHT', 'CAMERA_LOOK_AHEAD', 'CAMERA_FOLLOW_LERP',
  'CAMERA_FOV_MIN', 'CAMERA_FOV_MAX', 'MENU_CAMERA_POSE',
];

describe('config', () => {
  it('exports every required constant', () => {
    for (const name of REQUIRED_CONSTANTS) {
      expect(config, name).toHaveProperty(name);
      expect((config as Record<string, unknown>)[name], name).not.toBeUndefined();
    }
  });

  it('keeps run duration within 120 to 180 seconds', () => {
    expect(config.RUN_DURATION).toBeGreaterThanOrEqual(120);
    expect(config.RUN_DURATION).toBeLessThanOrEqual(180);
  });

  it('orders the sweet spot below the red zone', () => {
    expect(config.SWEET_SPOT_MIN).toBeGreaterThan(0);
    expect(config.SWEET_SPOT_MIN).toBeLessThan(config.SWEET_SPOT_MAX);
    expect(config.SWEET_SPOT_MAX).toBeLessThan(1);
  });

  it('defines music constants that satisfy the load-time guards', () => {
    for (const volume of [config.MUSIC_VOLUME, config.STING_VOLUME]) {
      expect(volume).toBeGreaterThan(0);
      expect(volume).toBeLessThanOrEqual(1);
    }
    expect(config.MUSIC_FADE_SECONDS).toBeGreaterThan(0);
    expect(Object.keys(config.MUSIC_TRACKS).sort()).toEqual(['gameplay', 'menu', 'sting']);
    for (const path of Object.values(config.MUSIC_TRACKS)) {
      expect(path).toMatch(/^assets\/audio\/[a-z0-9-]+\.mp3$/);
    }
  });

  it('caps pixel ratio at 2', () => {
    expect(config.PIXEL_RATIO_CAP).toBe(2);
  });

  it('orders speeds and FOV bounds', () => {
    expect(config.SLEIGH_MIN_SPEED).toBeLessThanOrEqual(config.SLEIGH_BASE_SPEED);
    expect(config.SLEIGH_BASE_SPEED).toBeLessThan(config.SLEIGH_MAX_SPEED);
    expect(config.CAMERA_FOV_MIN).toBeLessThan(config.CAMERA_FOV_MAX);
  });
});
