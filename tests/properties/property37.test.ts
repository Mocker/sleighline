// Feature: sleighline-core-game-loop, Property 37: Menu and done phases hold a fixed camera pose
import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { MENU_CAMERA_POSE } from '../../src/config';
import { cameraPoseForPhase, createCameraPose, menuCameraPose, type CameraPose } from '../../src/main';

const num = fc.double({ min: -1e4, max: 1e4, noNaN: true });
const fixedPhase = fc.constantFrom('menu' as const, 'done' as const);

function expectMenuPose(p: CameraPose): void {
  expect(p.x).toBe(MENU_CAMERA_POSE.position.x);
  expect(p.y).toBe(MENU_CAMERA_POSE.position.y);
  expect(p.z).toBe(MENU_CAMERA_POSE.position.z);
  expect(p.lookX).toBe(MENU_CAMERA_POSE.lookAt.x);
  expect(p.lookY).toBe(MENU_CAMERA_POSE.lookAt.y);
  expect(p.lookZ).toBe(MENU_CAMERA_POSE.lookAt.z);
}

describe('Property 37: Menu and done phases hold a fixed camera pose', () => {
  /**
   * **Validates: Requirements 11.4**
   */
  it('menu/done pose equals MENU_CAMERA_POSE regardless of sleigh X, camera X, dt or prior pose', () => {
    fc.assert(
      fc.property(fixedPhase, num, num, fc.double({ min: 0, max: 10, noNaN: true }), fc.tuple(num, num, num, num, num, num), (phase, sleighX, camX, dt, prior) => {
        const out: CameraPose = { x: prior[0], y: prior[1], z: prior[2], lookX: prior[3], lookY: prior[4], lookZ: prior[5] };
        expectMenuPose(cameraPoseForPhase(phase, sleighX, camX, dt, out));
      }),
      { numRuns: 100 },
    );
  });

  it('pose is unchanged after a racing frame dirtied the shared pose object', () => {
    fc.assert(
      fc.property(fixedPhase, num, num, fc.double({ min: 0, max: 1, noNaN: true }), (phase, sleighX, camX, dt) => {
        const out = createCameraPose();
        cameraPoseForPhase('racing', sleighX, camX, dt, out);
        expectMenuPose(cameraPoseForPhase(phase, sleighX, camX, dt, out));
        expectMenuPose(menuCameraPose(out));
      }),
      { numRuns: 100 },
    );
  });
});
