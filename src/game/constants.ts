export const GAME_TITLE = 'AFTERLIGHT';
export const GAME_SUBTITLE = 'THE LAST SIGNAL';
export const SAVE_STORAGE_KEY = 'afterlight_save_v1';
export const SETTINGS_STORAGE_KEY = 'afterlight_settings_v1';
export const SAVE_VERSION = 1;

export const TOTAL_SECTORS = 3;
export const TOTAL_FRAGMENTS = 9;
export const FRAGMENTS_PER_SECTOR = 3;

// Carefully tuned platformer physics (verified reach: max H ~121px, max flat jump ~243px)
export const PHYSICS = {
  GRAVITY: 1200,
  MOVE_SPEED: 270,
  ACCEL_GROUND: 2100,
  DECEL_GROUND: 2400,
  ACCEL_AIR: 1450,
  DECEL_AIR: 680,
  JUMP_VELOCITY: -540,
  JUMP_CUT_MULTIPLIER: 0.48,
  MAX_FALL_SPEED: 760,
  COYOTE_TIME: 0.12, // seconds
  JUMP_BUFFER: 0.13, // seconds
  PLAYER_WIDTH: 24,
  PLAYER_HEIGHT: 46,
  APEX_GRAVITY_MULT: 0.72,
  APEX_VELOCITY_THRESHOLD: 90,
} as const;

// Chrono Shift signature mechanic tuning
export const CHRONO = {
  MAX_ENERGY: 100,
  DRAIN_PER_SEC: 20, // ~5 full seconds continuous
  REGEN_PER_SEC: 28, // ~3.5 seconds full recharge
  REGEN_DELAY: 0.35, // seconds after deactivating before regen starts
  EXHAUST_COOLDOWN: 0.75, // seconds locked if drained to 0
  MIN_ACTIVATE_ENERGY: 14,
  WORLD_TIME_SCALE: 0.12, // ambient rain/particle slow factor
} as const;

export const COLORS = {
  BG_DEEP: 0x050a14,
  CYAN: 0x4de0e8,
  CYAN_DIM: 0x1a8fa6,
  AMBER: 0xf5b864,
  AMBER_BRIGHT: 0xffd58a,
  HAZARD: 0xef5b6c,
  HAZARD_DIM: 0x7c2231,
  WHITE: 0xf0f6ff,
  SLATE: 0x1b2a41,
  SLATE_LIGHT: 0x354d70,
} as const;
