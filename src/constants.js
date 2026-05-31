export const CANVAS_WIDTH = 800;
export const CANVAS_HEIGHT = 200;
export const GROUND_Y = 170;

export const DINO_X = 50;
export const DINO_WIDTH = 44;
export const DINO_HEIGHT = 47;
export const DINO_DUCK_WIDTH = 59;
export const DINO_DUCK_HEIGHT = 30;

export const INITIAL_SPEED = 6;
export const MAX_SPEED = 14;
export const SPEED_INCREMENT = 0.5;
export const SPEED_INCREMENT_INTERVAL = 100;

export const JUMP_VELOCITY = -12;
export const GRAVITY = 0.6;

export const OBSTACLE_INITIAL_INTERVAL = 2000;
export const OBSTACLE_MIN_INTERVAL = 600;
export const OBSTACLE_INTERVAL_DECREMENT = 100;
export const OBSTACLE_INTERVAL_DECREMENT_STEP = 200;

export const SCORE_INCREMENT_INTERVAL = 100;
export const DAY_NIGHT_INTERVAL = 500;
export const PTERODACTYL_MIN_SCORE = 200;

export const GameState = {
  IDLE: 'idle',
  RUNNING: 'running',
  GAMEOVER: 'gameover',
};

export const ObstacleType = {
  CACTUS: 'cactus',
  PTERODACTYL: 'pterodactyl',
};
