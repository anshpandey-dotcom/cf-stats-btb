export const LANE_WIDTH = 3.6;
export const LANE_COUNT = 4;
export const LANES = Array.from({ length: LANE_COUNT }, (_, i) => (i - (LANE_COUNT - 1) / 2) * LANE_WIDTH);
export const ROAD_HALF_WIDTH = (LANE_WIDTH * LANE_COUNT) / 2;
export const DRIVE_LIMIT = ROAD_HALF_WIDTH - 1.1;

export const VIEW_AHEAD = 320;
export const VIEW_BEHIND = 30;

export const SPEED = {
  start: 26,
  cruiseMax: 62,
  rampPerMeter: 0.0075,
  min: 12,
  boostFactor: 1.32,
  nitroFactor: 1.45,
  accel: 14,
  brake: 30,
  drift: 5,
};

export const NITRO = {
  max: 1,
  drain: 0.32,
  recharge: 0.07,
  minToStart: 0.15,
};

export const NEAR_MISS = {
  gap: 1.15,
  basePoints: 50,
  comboWindow: 3.2,
  maxCombo: 10,
};

export const DAY_LENGTH = 210;

export const QUALITY = {
  low: { pixelRatio: 0.8, shadows: false, rain: 500, trees: 40, antialias: false, headlights: 1 },
  medium: { pixelRatio: 1.25, shadows: false, rain: 1200, trees: 80, antialias: true, headlights: 2 },
  high: { pixelRatio: 2, shadows: true, rain: 2400, trees: 120, antialias: true, headlights: 2 },
};
