// All gameplay tuning values live here. No logic beyond load-time guards.
// Units: distances in world units, speeds in units/second, angles in radians,
// durations in seconds.

// Rendering / performance
export const PIXEL_RATIO_CAP = 2;
export const MAX_FRAME_DELTA = 1 / 20;
export const SHADOW_MAP_SIZE = 512;

// Sleigh movement
export const SLEIGH_ACCELERATION = 4;
export const SLEIGH_MIN_SPEED = 10;
export const SLEIGH_BASE_SPEED = 20;
export const SLEIGH_MAX_SPEED = 60;
export const STEER_SPEED = 12;
export const LANE_HALF_WIDTH = 6;
export const SLEIGH_MAX_BANK = 0.35;

// Sleigh model normalization. sleigh.glb is a single mesh; every loaded mesh renders red.
export const SLEIGH_LENGTH = 4;
export const SLEIGH_FORWARD_AXIS: 'x' | 'y' | 'z' = 'x'; // sleigh.glb is longest along X (~1.9 vs 0.98 Y, 0.87 Z)
export const SLEIGH_YAW_OFFSET = +Math.PI / 2; // rotates model +X onto track +Z

// Sleigh materials
export const SLEIGH_MATERIAL = {
  gold: { metalness: 0.6, roughness: 0.35 },
  red: { metalness: 0.1, roughness: 0.6 },
} as const;

// Fallback (procedural) sleigh proportions, as fractions of SLEIGH_LENGTH
export const FALLBACK_SLEIGH = {
  bodyWidth: 0.4,
  bodyHeight: 0.2,
  bodyY: 0.1,
  runnerWidth: 0.05,
  runnerHeight: 0.05,
  runnerX: 0.15,
  runnerY: 0,
} as const;

// Input
export const TOUCH_DRAG_STEER_RATIO = 1 / 120; // steer per pixel of horizontal touch drag

// Needle / boost
export const NEEDLE_SWEEP_RATE = 0.6;
export const SWEET_SPOT_MIN = 0.78;
export const SWEET_SPOT_MAX = 0.92;
export const PERFECT_BOOST_GAIN = 14;
export const WEAK_BOOST_GAIN = 4;
export const OVERHEAT_SPEED_LOSS = 18;
export const OVERHEAT_COAL_PENALTY = 1;
export const PERFECT_BOOST_BONUS_SPEED = 10; // extra speed right after a perfect boost, fading to 0
export const PERFECT_BOOST_BONUS_DURATION = 2; // seconds for that bonus to fade out
export const BOOST_COOLDOWN = 0.4;
export const BOOST_OVERSHOOT = 20;
export const BOOST_DECAY_RATE = 6;

// Track
export const SEGMENT_LENGTH = 40;
export const SEGMENT_COUNT = 8;
export const SEGMENT_RECYCLE_DISTANCE = 20;
export const SCENERY_SEED = 20241224;
export const MENU_SCROLL_SPEED = 8;

// Colors
export const COLOR_GOLD = 0xffc83d;
export const COLOR_NEON = 0x2ef2ff;
export const COLOR_RED = 0xe62e2e;
export const COLOR_NIGHT_SKY = 0x070b1f;

// Procedural sleigh trim, added once by createSleigh on top of the (all red) body.
// Sizes (width/height/thickness/radius/length) are fractions of SLEIGH_LENGTH.
// Positions are measured from the normalized body's bounding box: `xFrac` is a
// fraction of the body half-width, `yFrac` a fraction of the body height. This
// keeps the trim attached to whatever mesh is loaded, and to the fallback box.
export const SLEIGH_TRIM = {
  runner: { width: 0.04, height: 0.04, length: 1, xFrac: 0.6 },
  sideStrip: { thickness: 0.015, height: 0.025, length: 0.8, yFrac: 0.55 },
  lantern: { radius: 0.05, segments: 12, xFrac: 0.65, yFrac: 0.5 },
  cyanStrip: { thickness: 0.015, height: 0.015, length: 0.7, yFrac: 0.3 },
  lanternMaterial: { color: COLOR_GOLD, emissive: COLOR_GOLD, emissiveIntensity: 1.5, metalness: 0.2, roughness: 0.4 },
  cyanMaterial: { color: COLOR_NEON, emissive: COLOR_NEON, emissiveIntensity: 2, metalness: 0, roughness: 0.5 },
} as const;

// Run / HUD
export const RUN_DURATION = 150;
export const RESTART_LOCKOUT = 1;
export const HUD_FLASH_DURATION = 0.6;
export const HIGH_SCORE_STORAGE_KEY = 'sleighline.highScore';
export const SCORE_PERFECT_BONUS = 50; // score per perfect boost
export const SCORE_COAL_PENALTY = 100; // score lost per coal

// Camera
export const CAMERA_BACK = 9;
export const CAMERA_HEIGHT = 4;
export const CAMERA_LOOK_AHEAD = 12;
export const CAMERA_FOLLOW_LERP = 5;
export const CAMERA_FOV_MIN = 60;
export const CAMERA_FOV_MAX = 85;
export const MENU_CAMERA_POSE = {
  position: { x: 4, y: 3, z: -8 },
  lookAt: { x: 0, y: 1, z: 2 },
} as const;

// Load-time guards: a bad tuning edit should fail loudly.
if (!(SWEET_SPOT_MIN < SWEET_SPOT_MAX && SWEET_SPOT_MAX < 1)) {
  throw new Error('config: require SWEET_SPOT_MIN < SWEET_SPOT_MAX < 1');
}
if (!(RUN_DURATION >= 120 && RUN_DURATION <= 180)) {
  throw new Error('config: RUN_DURATION must be between 120 and 180 seconds');
}

// Track geometry and scenery layout (units: world units)
export const SCENERY_VARIANT_COUNT = 16;
export const SCENERY_PER_SIDE = 3;
export const ROAD_WIDTH = 2 * LANE_HALF_WIDTH + 4;
export const ROAD_THICKNESS = 0.2;
export const EDGE_LINE_WIDTH = 0.3;
export const EDGE_LINE_HEIGHT = 0.05;
export const SCENERY_SIDE_OFFSET = 4; // gap between road edge and building center line
export const BUILDING_MIN_WIDTH = 3;
export const BUILDING_WIDTH_RANGE = 4;
export const BUILDING_MIN_HEIGHT = 6;
export const BUILDING_HEIGHT_RANGE = 18;
export const BUILDING_DEPTH = 6;
export const LIGHT_SIZE = 0.6;
export const FOG_NEAR = 60;
export const FOG_FAR = 240;
export const COLOR_BUILDING = 0x0d1236;
export const COLOR_BUILDING_LINE = 0x2b6cc4; // wireframe lines on buildings
export const BUILDING_LINE_FLOORS = 8; // horizontal bands per building face (stretches with building height)
export const BUILDING_LINE_COLUMNS = 3;
export const COLOR_ROAD = 0x10132b;

// Lighting and camera frustum
export const SUN_COLOR = 0xffffff;
export const SUN_INTENSITY = 1.6;
export const SUN_POSITION = { x: -10, y: 20, z: -10 } as const;
export const FILL_SKY_COLOR = 0x8899ff;
export const FILL_GROUND_COLOR = 0x10132b;
export const FILL_INTENSITY = 0.8;
export const CAMERA_NEAR = 0.1;
export const CAMERA_FAR = 400;

// Chimney deliveries
export const CHIMNEY_SEED = 20241225;
export const CHIMNEY_SPACING = 85;
export const DELIVERY_WINDOW_HALF_LENGTH = 8;
export const DELIVERY_LATERAL_THRESHOLD = 2;
export const PRESENT_FALL_DURATION = 0.5;

// Pickups and multiplier
export const PICKUP_SEED = 20241226;
export const PICKUP_SPACING = 25;
export const PICKUP_COLLECT_RADIUS = 1.5;
export const SCORE_BELL = 10;
export const SCORE_CANDY_CANE = 15;
export const SCORE_DELIVERY = 100;
export const PICKUP_BOOST_REFILL = 6; // same units as sleigh.speed gain
export const MULTIPLIER_MAX = 8;

// Chimney / pickup / present marker layout (world units)
export const CHIMNEY_SIDE_GAP = 1.5; // chimney center beyond the road edge
export const CHIMNEY_WIDTH = 1.4;
export const CHIMNEY_HEIGHT = 3;
export const PICKUP_HEIGHT = 0.8; // marker height above the road
// Billboard sprite world heights (width follows each image's aspect ratio). See props.ts.
export const PROP_SPRITE_HEIGHT = { bell: 1.4, candycane: 1.8, chimney: 4, drone: 2.4 } as const;
export const PICKUP_SPACING_JITTER = 0.25; // fraction of spacing, +/-
export const PRESENT_SIZE = 0.5;
export const PRESENT_START_HEIGHT = 0.8; // present height when released from the sleigh
export const PRESENT_LAND_HEIGHT = 3.2; // present height at the chimney top
export const PICKUP_VISIBLE_BEHIND = 10;
export const PICKUP_VISIBLE_AHEAD = 240; // matches FOG_FAR

// Obstacles
export const OBSTACLE_SEED = 20241227;
export const OBSTACLE_SPACING = 45;
export const OBSTACLE_TRACK_LENGTH = 9600; // placement extent: RUN_DURATION * (SLEIGH_MAX_SPEED + BOOST_OVERSHOOT)
export const OBSTACLE_DRONE_CHANCE = 0.6; // probability an obstacle is a drone rather than an ice patch
export const OBSTACLE_VISIBLE_BEHIND = 10;
export const OBSTACLE_VISIBLE_AHEAD = 240; // matches FOG_FAR
export const DRONE_HOVER_HEIGHT = 1.5;
export const SHAKE_FREQUENCY = 60; // rad/s of the shake oscillation
export const COLOR_ICE = 0xf4fcff;
export const ICE_OPACITY = 0.4;
export const DRONE_SPEED_LOSS = 10;
export const INVULNERABILITY_DURATION = 1;
export const ICE_STEERING_FACTOR = 0.4;
export const SHAKE_DURATION = 0.3;
export const SHAKE_MAGNITUDE = 0.15;
export const DRONE_COLLISION_RADIUS = 1.2;
export const ICE_PATCH_COLLISION_RADIUS = 3.2;
export const ICE_BLOB_VARIANTS = 4; // distinct irregular outlines, reused across patches
export const ICE_BLOB_MIN_RADIUS = 0.7; // fraction of ICE_PATCH_COLLISION_RADIUS at the narrowest point

// Delivery particle burst (particles.ts)
export const PARTICLE_COUNT = 90; // pool size (a few bursts' worth)
export const PARTICLE_BURST_SIZE = 40;
export const PARTICLE_LIFE = 0.9;
export const PARTICLE_SPEED = 6;
export const PARTICLE_GRAVITY = 9;
export const PARTICLE_SIZE = 0.35;
export const PARTICLE_COLORS = [0xffc83d, 0xffffff, 0xe62e2e, 0x2ef2ff] as const;

// Scoring / game over
// Reachable: a 150 s run covers >= 1500 units (min speed 10) = 17 chimneys at CHIMNEY_SPACING 85.
export const NICE_DELIVERY_THRESHOLD = 10;

// Audio
export const AUDIO_MAX_SOUND_DURATION = 0.3;
export const AUDIO_VOLUME = 0.2;
export const AUDIO_EVENTS = {
  perfect: { frequency: 880, duration: 0.12, type: 'sine' },
  overheat: { frequency: 160, duration: 0.25, type: 'sawtooth' },
  pickup: { frequency: 1200, duration: 0.08, type: 'square' },
  delivery: { frequency: 660, duration: 0.2, type: 'triangle' },
  drone: { frequency: 90, duration: 0.3, type: 'sawtooth' },
} as const;

// Music (sleighline-audio-assets). Paths are relative to the site base; see assetUrl in sleigh.ts.
export const MUSIC_TRACKS = {
  menu: 'assets/audio/music-menu.mp3',
  gameplay: 'assets/audio/music-gameplay.mp3',
  sting: 'assets/audio/string-gameover.mp3',
} as const;
export const MUSIC_VOLUME = 0.3; // peak gain of the menu and gameplay loops
export const STING_VOLUME = 0.5; // peak gain of the game-over sting
export const MUSIC_FADE_SECONDS = 1; // time for a track to fade between 0 and full level

// Load-time guards for game-systems constants.
if (!(ICE_STEERING_FACTOR > 0 && ICE_STEERING_FACTOR < 1)) {
  throw new Error('config: ICE_STEERING_FACTOR must be in (0, 1)');
}
if (!(MULTIPLIER_MAX >= 1)) {
  throw new Error('config: MULTIPLIER_MAX must be >= 1');
}
for (const [name, volume] of [['MUSIC_VOLUME', MUSIC_VOLUME], ['STING_VOLUME', STING_VOLUME]] as const) {
  if (!(volume > 0 && volume <= 1)) {
    throw new Error(`config: ${name} must be in (0, 1]`);
  }
}
if (!(MUSIC_FADE_SECONDS > 0)) {
  throw new Error('config: MUSIC_FADE_SECONDS must be greater than 0');
}
for (const [event, params] of Object.entries(AUDIO_EVENTS)) {
  if (!(params.duration <= AUDIO_MAX_SOUND_DURATION)) {
    throw new Error(`config: AUDIO_EVENTS.${event}.duration must be <= AUDIO_MAX_SOUND_DURATION`);
  }
}
