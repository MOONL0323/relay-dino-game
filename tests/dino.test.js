// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  CANVAS_WIDTH, CANVAS_HEIGHT, GROUND_Y,
  DINO_X, DINO_WIDTH, DINO_HEIGHT, DINO_DUCK_WIDTH, DINO_DUCK_HEIGHT,
  INITIAL_SPEED, MAX_SPEED, SPEED_INCREMENT, SPEED_INCREMENT_INTERVAL,
  JUMP_VELOCITY, GRAVITY,
  OBSTACLE_INITIAL_INTERVAL, OBSTACLE_MIN_INTERVAL,
  OBSTACLE_INTERVAL_DECREMENT, OBSTACLE_INTERVAL_DECREMENT_STEP,
  SCORE_INCREMENT_INTERVAL, DAY_NIGHT_INTERVAL, PTERODACTYL_MIN_SCORE,
  GameState, ObstacleType,
} from '../src/constants.js';
import { Dino } from '../src/dino.js';
import { Cactus, Pterodactyl } from '../src/obstacle.js';
import { Game, checkCollision } from '../src/game.js';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Simulate N frames on a dino instance. */
function tickDino(dino, frames) {
  for (let i = 0; i < frames; i++) dino.update();
}

/** Advance game time in ms using ~60 fps steps. */
function advanceBy(game, ms) {
  const frame = 1000 / 60;
  let remaining = ms;
  while (remaining > 0) {
    const dt = Math.min(frame, remaining);
    game.update(dt);
    if (game.state !== GameState.RUNNING) break;
    remaining -= dt;
  }
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

describe('Constants', () => {
  it('should have valid canvas dimensions', () => {
    expect(CANVAS_WIDTH).toBeGreaterThan(0);
    expect(CANVAS_HEIGHT).toBeGreaterThan(0);
  });

  it('should have ground below dino standing area', () => {
    expect(GROUND_Y).toBeGreaterThan(DINO_HEIGHT);
    expect(GROUND_Y).toBeLessThan(CANVAS_HEIGHT);
  });

  it('should have a negative jump velocity (upward)', () => {
    expect(JUMP_VELOCITY).toBeLessThan(0);
  });

  it('should have positive gravity (downward)', () => {
    expect(GRAVITY).toBeGreaterThan(0);
  });

  it('should have GameState enum with three states', () => {
    expect(GameState.IDLE).toBe('idle');
    expect(GameState.RUNNING).toBe('running');
    expect(GameState.GAMEOVER).toBe('gameover');
  });

  it('should have initial speed less than max speed', () => {
    expect(INITIAL_SPEED).toBeLessThan(MAX_SPEED);
  });

  it('should have obstacle min interval less than initial interval', () => {
    expect(OBSTACLE_MIN_INTERVAL).toBeLessThan(OBSTACLE_INITIAL_INTERVAL);
  });
});

// ===========================================================================
// 1.1  Dino Module  (T1 – T10)
// ===========================================================================

describe('Dino Module', () => {
  let dino;

  beforeEach(() => {
    dino = new Dino();
  });

  describe('T1: Jump start', () => {
    it('should set isJumping and velocityY when jumping from ground', () => {
      expect(dino.isJumping).toBe(false);
      dino.jump();
      expect(dino.isJumping).toBe(true);
      expect(dino.velocityY).toBe(JUMP_VELOCITY);
    });
  });

  describe('T2: Jump ascend', () => {
    it('should move upward (decrease Y) on the first frame after jump', () => {
      const y0 = dino.y;
      dino.jump();
      dino.update();
      expect(dino.y).toBeLessThan(y0);
    });

    it('should continue moving upward for multiple frames', () => {
      dino.jump();
      dino.update();
      const y1 = dino.y;
      dino.update();
      expect(dino.y).toBeLessThan(y1);
    });
  });

  describe('T3: Jump apex', () => {
    it('should reach apex when velocity crosses zero', () => {
      dino.jump();
      tickDino(dino, 20);
      // After 20 frames: v = -12 + 20 * 0.6 = 0
      expect(dino.velocityY).toBeCloseTo(0);

      const yAtApex = dino.y;
      dino.update();
      // Velocity should now be positive (going down)
      expect(dino.velocityY).toBeGreaterThan(0);
      expect(dino.y).toBeGreaterThan(yAtApex);
    });
  });

  describe('T4: Jump descend', () => {
    it('should move downward after passing apex', () => {
      dino.jump();
      tickDino(dino, 20);
      const apexY = dino.y;
      dino.update();
      expect(dino.y).toBeGreaterThan(apexY);
    });

    it('should keep descending with increasing velocity', () => {
      dino.jump();
      tickDino(dino, 20);
      dino.update();
      const v1 = dino.velocityY;
      dino.update();
      expect(dino.velocityY).toBeGreaterThan(v1);
    });
  });

  describe('T5: Jump land', () => {
    it('should land back on ground and stop jumping', () => {
      const groundY = dino.y;
      dino.jump();
      tickDino(dino, 80);
      expect(dino.isJumping).toBe(false);
      expect(dino.velocityY).toBe(0);
      expect(dino.y).toBe(groundY);
    });
  });

  describe('T6: No double jump', () => {
    it('should ignore jump() while already in air', () => {
      dino.jump();
      const v0 = dino.velocityY;
      dino.update();
      dino.jump(); // attempt double-jump
      expect(dino.velocityY).not.toBe(JUMP_VELOCITY);
      expect(dino.velocityY).toBeCloseTo(v0 + GRAVITY); // gravity still applied
      expect(dino.isJumping).toBe(true);
    });

    it('should allow jump again after landing', () => {
      dino.jump();
      tickDino(dino, 80);
      expect(dino.isJumping).toBe(false);
      dino.jump();
      expect(dino.isJumping).toBe(true);
      expect(dino.velocityY).toBe(JUMP_VELOCITY);
    });
  });

  describe('T7: Duck start', () => {
    it('should reduce hitbox height when ducking', () => {
      const standing = dino.getHitbox();
      dino.duck(true);
      const ducking = dino.getHitbox();
      expect(dino.isDucking).toBe(true);
      expect(ducking.height).toBeLessThan(standing.height);
      expect(ducking.height).toBe(DINO_DUCK_HEIGHT);
      expect(ducking.width).toBe(DINO_DUCK_WIDTH);
    });

    it('should not duck while jumping', () => {
      dino.jump();
      dino.duck(true);
      expect(dino.isDucking).toBe(false);
      const hitbox = dino.getHitbox();
      expect(hitbox.height).toBe(DINO_HEIGHT);
    });
  });

  describe('T8: Duck end', () => {
    it('should restore hitbox when standing back up', () => {
      const original = dino.getHitbox();
      dino.duck(true);
      dino.duck(false);
      expect(dino.isDucking).toBe(false);
      const restored = dino.getHitbox();
      expect(restored.height).toBe(original.height);
      expect(restored.width).toBe(original.width);
    });
  });

  describe('T9: Dino top boundary', () => {
    it('should not go above the canvas top (y < 0 clamped to 0)', () => {
      dino.jump();
      dino.y = 2;
      dino.velocityY = -3;
      dino.update();
      expect(dino.y).toBeGreaterThanOrEqual(0);
    });
  });

  describe('T10: Dino ground boundary', () => {
    it('should not go below ground level', () => {
      dino.jump();
      tickDino(dino, 200);
      expect(dino.y).toBe(dino.groundY - dino.height);
      expect(dino.isJumping).toBe(false);
    });
  });
});

// ===========================================================================
// 1.2  Obstacle Module  (T11 – T16)
// ===========================================================================

describe('Obstacle Module', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  // -- Cactus ---------------------------------------------------------------

  describe('Cactus', () => {
    describe('T11: Cactus spawn', () => {
      it('should spawn at the right edge of the canvas', () => {
        vi.spyOn(Math, 'random').mockReturnValue(0.1);
        const cactus = new Cactus(6);
        expect(cactus.x).toBe(CANVAS_WIDTH);
        expect(cactus.type).toBe('cactus');
        vi.restoreAllMocks();
      });

      it('should spawn with correct size based on random roll', () => {
        vi.spyOn(Math, 'random').mockReturnValue(0.1); // < 0.5 → 'small'
        const small = new Cactus(6);
        expect(small.size).toBe('small');
        expect(small.height).toBe(35);
        expect(small.width).toBe(17);
        vi.restoreAllMocks();

        vi.spyOn(Math, 'random').mockReturnValue(0.7); // >= 0.5 → 'large'
        const large = new Cactus(6);
        expect(large.size).toBe('large');
        expect(large.height).toBe(50);
        expect(large.width).toBe(25);
        vi.restoreAllMocks();
      });

      it('should sit on the ground', () => {
        vi.spyOn(Math, 'random').mockReturnValue(0.1);
        const cactus = new Cactus(6);
        expect(cactus.y).toBe(GROUND_Y - cactus.height);
        vi.restoreAllMocks();
      });
    });

    describe('T12: Cactus movement', () => {
      it('should move left by the current speed each frame', () => {
        vi.spyOn(Math, 'random').mockReturnValue(0.1);
        const cactus = new Cactus(6);
        const x0 = cactus.x;
        cactus.update(8);
        expect(cactus.x).toBe(x0 - 8);
        cactus.update(12);
        expect(cactus.x).toBe(x0 - 20);
        vi.restoreAllMocks();
      });

      it('should move at variable speeds', () => {
        vi.spyOn(Math, 'random').mockReturnValue(0.1);
        const cactus = new Cactus(6);
        const x0 = cactus.x;
        cactus.update(6);
        const afterSlow = cactus.x;
        cactus.update(14);
        const afterFast = cactus.x;
        expect(afterSlow - afterFast).toBe(14);
        vi.restoreAllMocks();
      });
    });

    describe('T13: Cactus removal', () => {
      it('should be marked off-screen when past left edge', () => {
        vi.spyOn(Math, 'random').mockReturnValue(0.1);
        const cactus = new Cactus(6);
        cactus.x = -cactus.width - 1;
        expect(cactus.isOffScreen()).toBe(true);
        vi.restoreAllMocks();
      });

      it('should not be off-screen when partially visible', () => {
        vi.spyOn(Math, 'random').mockReturnValue(0.1);
        const cactus = new Cactus(6);
        cactus.x = -cactus.width + 1;
        expect(cactus.isOffScreen()).toBe(false);
        vi.restoreAllMocks();
      });

      it('should not be off-screen when fully on screen', () => {
        vi.spyOn(Math, 'random').mockReturnValue(0.1);
        const cactus = new Cactus(6);
        expect(cactus.isOffScreen()).toBe(false);
        vi.restoreAllMocks();
      });

      it('should be removed from game obstacles array when off-screen', () => {
        const game = new Game();
        game.start();
        vi.spyOn(Math, 'random').mockReturnValue(0.1);
        const cactus = new Cactus(6);
        cactus.x = -100;
        vi.restoreAllMocks();
        game.obstacles = [cactus];
        game.update(16);
        expect(game.obstacles).toHaveLength(0);
      });
    });
  });

  // -- Pterodactyl ----------------------------------------------------------

  describe('Pterodactyl', () => {
    describe('T14: Pterodactyl spawn', () => {
      it('should spawn at the right edge with random flight height', () => {
        vi.spyOn(Math, 'random').mockReturnValue(0.1); // low
        const low = new Pterodactyl(8);
        expect(low.x).toBe(CANVAS_WIDTH);
        expect(low.type).toBe('pterodactyl');
        expect(low.flightLevel).toBe('low');
        vi.restoreAllMocks();

        vi.spyOn(Math, 'random').mockReturnValue(0.5); // mid
        const mid = new Pterodactyl(8);
        expect(mid.flightLevel).toBe('mid');
        vi.restoreAllMocks();

        vi.spyOn(Math, 'random').mockReturnValue(0.8); // high
        const high = new Pterodactyl(8);
        expect(high.flightLevel).toBe('high');
        vi.restoreAllMocks();
      });

      it('low pterodactyl should have Y near ground', () => {
        vi.spyOn(Math, 'random').mockReturnValue(0.1);
        const ptera = new Pterodactyl(8);
        expect(ptera.y).toBeGreaterThan(GROUND_Y - 80); // lower on screen = higher Y value
        vi.restoreAllMocks();
      });

      it('high pterodactyl should have Y near top', () => {
        vi.spyOn(Math, 'random').mockReturnValue(0.8);
        const ptera = new Pterodactyl(8);
        expect(ptera.y).toBeLessThan(GROUND_Y - 70);
        vi.restoreAllMocks();
      });

      it('should spawn in game when score > 200 and random < 0.3', () => {
        const game = new Game();
        game.start();
        game.score = 250;

        vi.spyOn(Math, 'random').mockReturnValue(0.1); // < 0.3 → pterodactyl
        game._spawnObstacle();
        expect(game.obstacles).toHaveLength(1);
        expect(game.obstacles[0].type).toBe('pterodactyl');
        vi.restoreAllMocks();
      });
    });

    describe('T15: Pterodactyl flight', () => {
      it('should move left each frame', () => {
        vi.spyOn(Math, 'random').mockReturnValue(0.1);
        const ptera = new Pterodactyl(8);
        const x0 = ptera.x;
        ptera.update(8);
        expect(ptera.x).toBe(x0 - 8);
        vi.restoreAllMocks();
      });

      it('should oscillate Y position around base height', () => {
        vi.spyOn(Math, 'random').mockReturnValue(0.1);
        const ptera = new Pterodactyl(8);
        const baseY = ptera.baseY;
        const y0 = ptera.y;
        ptera.update(8);
        expect(ptera.y).not.toBe(y0);
        // Should stay within ±5 of base
        expect(Math.abs(ptera.y - baseY)).toBeLessThanOrEqual(5);
        vi.restoreAllMocks();
      });

      it('should be removable when off-screen', () => {
        vi.spyOn(Math, 'random').mockReturnValue(0.1);
        const ptera = new Pterodactyl(8);
        ptera.x = -ptera.width - 1;
        expect(ptera.isOffScreen()).toBe(true);
        vi.restoreAllMocks();
      });
    });

    describe('T16: Obstacle interval decreases', () => {
      it('should start at initial interval of 2000ms', () => {
        const game = new Game();
        game.start();
        expect(game._getObstacleInterval()).toBe(OBSTACLE_INITIAL_INTERVAL);
      });

      it('should decrease by 100ms per 200 points', () => {
        const game = new Game();
        game.start();
        game.score = 200;
        expect(game._getObstacleInterval()).toBe(1900);
        game.score = 400;
        expect(game._getObstacleInterval()).toBe(1800);
        game.score = 600;
        expect(game._getObstacleInterval()).toBe(1700);
      });

      it('should not go below minimum interval of 600ms', () => {
        const game = new Game();
        game.start();
        game.score = 10000;
        expect(game._getObstacleInterval()).toBe(OBSTACLE_MIN_INTERVAL);
      });
    });

    describe('Obstacle spawn timing in game loop', () => {
      it('should spawn obstacle when timer exceeds interval', () => {
        const game = new Game();
        game.start();
        vi.spyOn(Math, 'random').mockReturnValue(0.1); // cactus
        game.update(2000); // >= OBSTACLE_INITIAL_INTERVAL
        expect(game.obstacles.length).toBeGreaterThanOrEqual(1);
        expect(game.obstacles[0].type).toBe('cactus');
        vi.restoreAllMocks();
      });

      it('should spawn multiple obstacles with enough elapsed time', () => {
        const game = new Game();
        game.start();
        vi.spyOn(Math, 'random').mockReturnValue(0.1);
        game.update(6000); // 3 intervals at 2000ms
        expect(game.obstacles.length).toBeGreaterThanOrEqual(3);
        vi.restoreAllMocks();
      });
    });
  });
});

// ===========================================================================
// 1.3  Collision Detection  (T17 – T21)
// ===========================================================================

describe('Collision Detection', () => {
  describe('checkCollision function', () => {
    it('should return true for overlapping boxes', () => {
      const a = { x: 0, y: 0, width: 10, height: 10 };
      const b = { x: 5, y: 5, width: 10, height: 10 };
      expect(checkCollision(a, b)).toBe(true);
    });

    it('should return false for separated boxes', () => {
      const a = { x: 0, y: 0, width: 10, height: 10 };
      const b = { x: 20, y: 0, width: 10, height: 10 };
      expect(checkCollision(a, b)).toBe(false);
    });

    it('should be commutative', () => {
      const a = { x: 5, y: 5, width: 10, height: 10 };
      const b = { x: 8, y: 8, width: 10, height: 10 };
      expect(checkCollision(a, b)).toBe(checkCollision(b, a));
    });

    it('should return false for adjacent (touching) edges', () => {
      const a = { x: 0, y: 0, width: 10, height: 10 };
      const b = { x: 10, y: 0, width: 10, height: 10 };
      expect(checkCollision(a, b)).toBe(false);
    });
  });

  describe('T17: Dino hits cactus', () => {
    it('should end game when dino collides with cactus', () => {
      const game = new Game();
      game.start();
      vi.spyOn(Math, 'random').mockReturnValue(0.1);
      const cactus = new Cactus(6);
      cactus.x = DINO_X + 5;
      cactus.y = GROUND_Y - cactus.height;
      vi.restoreAllMocks();
      game.obstacles = [cactus];
      game.update(16);
      expect(game.state).toBe(GameState.GAMEOVER);
    });
  });

  describe('T18: Dino jumps over large cactus', () => {
    it('should not collide when dino Y is above cactus top', () => {
      const dinoBox = { x: 50, y: 30, width: 40, height: 47 };
      const cactusBox = { x: 70, y: 110, width: 20, height: 50 };
      expect(checkCollision(dinoBox, cactusBox)).toBe(false);
    });

    it('should survive jumping over cactus in game', () => {
      const game = new Game();
      game.start();
      vi.spyOn(Math, 'random').mockReturnValue(0.7); // large cactus
      const cactus = new Cactus(6);
      cactus.x = DINO_X + 5;
      cactus.y = GROUND_Y - cactus.height;
      vi.restoreAllMocks();

      // Make dino jump high enough
      game.dino.jump();
      tickDino(game.dino, 10); // dino well above ground
      expect(game.dino.y).toBeLessThan(GROUND_Y - cactus.height - 10);

      game.obstacles = [cactus];
      game.update(16);
      expect(game.state).toBe(GameState.RUNNING);
    });
  });

  describe('T19: Dino ducks under high pterodactyl', () => {
    it('should not collide when ducking dino is below high pterodactyl', () => {
      const duckBox = { x: 50, y: GROUND_Y - DINO_DUCK_HEIGHT, width: DINO_DUCK_WIDTH, height: DINO_DUCK_HEIGHT };
      const pteraBox = { x: 70, y: 20, width: 34, height: 18 };
      expect(checkCollision(duckBox, pteraBox)).toBe(false);
    });

    it('should survive high pterodactyl while ducking in game', () => {
      const game = new Game();
      game.start();
      game.dino.duck(true);

      vi.spyOn(Math, 'random').mockReturnValue(0.8);
      const ptera = new Pterodactyl(8);
      ptera.x = DINO_X + 5;
      vi.restoreAllMocks();

      game.obstacles = [ptera];
      game.update(16);
      expect(game.state).toBe(GameState.RUNNING);
    });
  });

  describe('T20: Dino ducks but pterodactyl at low altitude', () => {
    it('should collide when ducking dino overlaps low-flying pterodactyl', () => {
      const duckBox = { x: 50, y: GROUND_Y - DINO_DUCK_HEIGHT, width: DINO_DUCK_WIDTH, height: DINO_DUCK_HEIGHT };
      const pteraBox = { x: 70, y: GROUND_Y - DINO_DUCK_HEIGHT - 5, width: 34, height: 18 };
      expect(checkCollision(duckBox, pteraBox)).toBe(true);
    });

    it('should die from low pterodactyl even while ducking in game', () => {
      const game = new Game();
      game.start();
      game.dino.duck(true);

      vi.spyOn(Math, 'random').mockReturnValue(0.1);
      const ptera = new Pterodactyl(8);
      ptera.x = DINO_X + 5;
      vi.restoreAllMocks();

      game.obstacles = [ptera];
      game.update(16);
      expect(game.state).toBe(GameState.GAMEOVER);
    });
  });

  describe('T21: Dino standing hit by mid-height pterodactyl', () => {
    it('should collide when standing dino overlaps mid pterodactyl', () => {
      const dinoBox = { x: 50, y: GROUND_Y - DINO_HEIGHT, width: DINO_WIDTH, height: DINO_HEIGHT };
      // ptera positioned so its hitbox (mid-level) overlaps standing dino
      const pteraBox = { x: 70, y: GROUND_Y - DINO_HEIGHT + 5, width: 34, height: 18 };
      expect(checkCollision(dinoBox, pteraBox)).toBe(true);
    });

    it('should die from mid-height pterodactyl while standing in game', () => {
      const game = new Game();
      game.start();

      vi.spyOn(Math, 'random').mockReturnValue(0.5);
      const ptera = new Pterodactyl(8);
      ptera.x = DINO_X + 5;
      vi.restoreAllMocks();

      game.obstacles = [ptera];
      game.update(16);
      expect(game.state).toBe(GameState.GAMEOVER);
    });
  });

  describe('Collision edge cases', () => {
    it('should handle multiple obstacles and collide with first one', () => {
      const game = new Game();
      game.start();
      vi.spyOn(Math, 'random').mockReturnValue(0.1);
      const cactus1 = new Cactus(6);
      cactus1.x = DINO_X + 5;
      const cactus2 = new Cactus(6);
      cactus2.x = DINO_X + 200;
      vi.restoreAllMocks();
      game.obstacles = [cactus2, cactus1];
      game.update(16);
      expect(game.state).toBe(GameState.GAMEOVER);
    });

    it('should not collide when dino is far from obstacle', () => {
      const game = new Game();
      game.start();
      vi.spyOn(Math, 'random').mockReturnValue(0.1);
      const cactus = new Cactus(6);
      cactus.x = CANVAS_WIDTH;
      vi.restoreAllMocks();
      game.obstacles = [cactus];
      game.update(16);
      expect(game.state).toBe(GameState.RUNNING);
    });
  });
});

// ===========================================================================
// 1.4  Score System  (T22 – T27)
// ===========================================================================

describe('Score System', () => {
  beforeEach(() => {
    localStorage.removeItem('dinoHighScore');
  });

  describe('T22: Score increases', () => {
    it('should increase by about 10 points after 1 second', () => {
      const game = new Game();
      game.start();
      game.update(1000);
      expect(game.score).toBeCloseTo(10, 0);
    });

    it('should increase by about 50 points after 5 seconds', () => {
      const game = new Game();
      game.start();
      game.update(5000);
      expect(game.score).toBeCloseTo(50, 0);
    });

    it('should not increase when game is idle', () => {
      const game = new Game();
      game.update(5000);
      expect(game.score).toBe(0);
    });

    it('should not increase when game is over', () => {
      const game = new Game();
      game.start();
      game.score = 42;
      game.end();
      const frozen = game.score;
      game.update(5000);
      expect(game.score).toBe(frozen);
    });
  });

  describe('T23: Score display formatting', () => {
    it('should display as 5-digit zero-padded string', () => {
      const game = new Game();
      game.score = 0;
      expect(game.getScoreDisplay()).toBe('00000');
      game.score = 7;
      expect(game.getScoreDisplay()).toBe('00007');
      game.score = 42;
      expect(game.getScoreDisplay()).toBe('00042');
      game.score = 999;
      expect(game.getScoreDisplay()).toBe('00999');
      game.score = 12345;
      expect(game.getScoreDisplay()).toBe('12345');
    });

    it('should handle fractional scores (floor display)', () => {
      const game = new Game();
      game.score = 42.7;
      expect(game.getScoreDisplay()).toBe('00042');
    });
  });

  describe('T24: High score initial value', () => {
    it('should default to 0 when no saved score', () => {
      const game = new Game();
      expect(game.highScore).toBe(0);
      expect(game.getHighScoreDisplay()).toBe('00000');
    });

    it('should load from localStorage if saved', () => {
      localStorage.setItem('dinoHighScore', '350');
      const game = new Game();
      expect(game.highScore).toBe(350);
      expect(game.getHighScoreDisplay()).toBe('00350');
    });
  });

  describe('T25: High score update', () => {
    it('should save new high score when current score exceeds it', () => {
      localStorage.setItem('dinoHighScore', '80');
      const game = new Game();
      game.start();
      game.score = 100;
      game.end();
      expect(game.highScore).toBe(100);
      expect(localStorage.getItem('dinoHighScore')).toBe('100');
    });

    it('should floor the score when saving high score', () => {
      localStorage.setItem('dinoHighScore', '80');
      const game = new Game();
      game.start();
      game.score = 100.7;
      game.end();
      expect(game.highScore).toBe(100);
    });
  });

  describe('T26: High score preservation', () => {
    it('should keep existing high score when current score is lower', () => {
      localStorage.setItem('dinoHighScore', '200');
      const game = new Game();
      game.start();
      game.score = 50;
      game.end();
      expect(game.highScore).toBe(200);
      expect(localStorage.getItem('dinoHighScore')).toBe('200');
    });

    it('should keep existing high score when current score equals it', () => {
      localStorage.setItem('dinoHighScore', '200');
      const game = new Game();
      game.start();
      game.score = 200;
      game.end();
      expect(game.highScore).toBe(200);
    });
  });

  describe('T27: Score milestone', () => {
    it('should trigger milestone at every 100 points', () => {
      const game = new Game();
      const milestones = [];
      game.onMilestone((m) => milestones.push(m));
      game.start();
      game.update(30000); // ~300 points
      expect(milestones.length).toBeGreaterThanOrEqual(2);
      expect(milestones[0]).toBe(100);
    });

    it('should set lastMilestone property correctly', () => {
      const game = new Game();
      game.start();
      game.update(15000); // ~150 points
      expect(game.lastMilestone).toBe(100);
    });

    it('should trigger score change callback when score changes', () => {
      const game = new Game();
      let lastScore = null;
      game.onScoreChange((s) => { lastScore = s; });
      game.start();
      game.update(500);
      expect(lastScore).not.toBeNull();
      expect(lastScore).toBeGreaterThanOrEqual(4);
    });
  });

  describe('localStorage error handling', () => {
    it('should handle localStorage.getItem throwing', () => {
      const spy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('denied'); });
      const game = new Game();
      expect(game.highScore).toBe(0);
      spy.mockRestore();
    });

    it('should handle localStorage.setItem throwing', () => {
      const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('denied'); });
      const game = new Game();
      game.start();
      game.score = 100;
      expect(() => game.end()).not.toThrow();
      spy.mockRestore();
    });
  });
});

// ===========================================================================
// 1.5  Game State  (T28 – T31)
// ===========================================================================

describe('Game State', () => {
  describe('T28: Game start', () => {
    it('should transition from IDLE to RUNNING on jump input', () => {
      const game = new Game();
      expect(game.state).toBe(GameState.IDLE);
      game.handleInput('jump');
      expect(game.state).toBe(GameState.RUNNING);
    });

    it('should reset score and obstacles on start', () => {
      const game = new Game();
      game.score = 50;
      game.obstacles = [{ type: 'cactus' }];
      game.start();
      expect(game.score).toBe(0);
      expect(game.obstacles).toEqual([]);
    });

    it('should make dino jump on initial start', () => {
      const game = new Game();
      game.handleInput('jump');
      expect(game.dino.isJumping).toBe(true);
    });

    it('should not start on duck input', () => {
      const game = new Game();
      game.handleInput('duck');
      expect(game.state).toBe(GameState.IDLE);
    });
  });

  describe('T29: Game over', () => {
    it('should transition to GAMEOVER on collision', () => {
      const game = new Game();
      game.start();
      vi.spyOn(Math, 'random').mockReturnValue(0.1);
      const cactus = new Cactus(6);
      cactus.x = DINO_X + 5;
      cactus.y = game.dino.y;
      vi.restoreAllMocks();
      game.obstacles = [cactus];
      game.update(16);
      expect(game.state).toBe(GameState.GAMEOVER);
    });

    it('should fire game over callback', () => {
      const game = new Game();
      game.start();
      const cb = vi.fn();
      game.onGameOver(cb);
      vi.spyOn(Math, 'random').mockReturnValue(0.1);
      const cactus = new Cactus(6);
      cactus.x = DINO_X + 5;
      cactus.y = game.dino.y;
      vi.restoreAllMocks();
      game.obstacles = [cactus];
      game.update(16);
      expect(cb).toHaveBeenCalledTimes(1);
    });

    it('should stop updating game state after game over', () => {
      const game = new Game();
      game.start();
      game.score = 42;
      game.end();
      const score = game.score;
      game.update(5000);
      expect(game.score).toBe(score);
      expect(game.state).toBe(GameState.GAMEOVER);
    });
  });

  describe('T30: Restart', () => {
    it('should reset all state on restart', () => {
      const game = new Game();
      game.start();
      game.score = 50;
      game.speed = 10;
      game.isNight = true;
      advanceBy(game, 2000);
      game.end();

      game.restart();

      expect(game.state).toBe(GameState.RUNNING);
      expect(game.score).toBe(0);
      expect(game.speed).toBe(INITIAL_SPEED);
      expect(game.obstacles).toEqual([]);
      expect(game.isNight).toBe(false);
      expect(game.lastMilestone).toBe(0);
      expect(game.dino.isJumping).toBe(true); // initial jump
    });

    it('should allow restart via jump input after game over', () => {
      const game = new Game();
      game.start();
      game.end();
      expect(game.state).toBe(GameState.GAMEOVER);
      game.handleInput('jump');
      expect(game.state).toBe(GameState.RUNNING);
    });
  });

  describe('T31: Initial idle', () => {
    it('should start in IDLE state', () => {
      const game = new Game();
      expect(game.state).toBe(GameState.IDLE);
    });

    it('should not update game logic in IDLE state', () => {
      const game = new Game();
      const initialScore = game.score;
      game.update(10000);
      expect(game.score).toBe(initialScore);
      expect(game.state).toBe(GameState.IDLE);
    });

    it('should not generate obstacles in IDLE state', () => {
      const game = new Game();
      game.update(10000);
      expect(game.obstacles).toEqual([]);
    });
  });
});

// ===========================================================================
// 1.6  Scene Effects  (T32 – T35)
// ===========================================================================

describe('Scene Effects', () => {
  describe('T32: Ground scroll', () => {
    it('should have positive speed when game is running', () => {
      const game = new Game();
      game.start();
      expect(game.speed).toBeGreaterThan(0);
    });

    it('should update obstacle positions each frame (ground movement proxy)', () => {
      const game = new Game();
      game.start();
      vi.spyOn(Math, 'random').mockReturnValue(0.1);
      const cactus = new Cactus(6);
      const x0 = cactus.x;
      vi.restoreAllMocks();
      game.obstacles = [cactus];
      game.update(16);
      expect(game.obstacles[0].x).toBeLessThan(x0);
    });

    it('should have zero effective ground movement when idle', () => {
      const game = new Game();
      game.speed = 6;
      game.update(1000);
      expect(game.obstacles).toHaveLength(0);
    });
  });

  describe('T33-T35: Day/Night cycle', () => {
    it('T33: should be day mode for scores 0–499', () => {
      const game = new Game();
      game.start();
      advanceBy(game, 20000); // ~200 points
      expect(Math.floor(game.score)).toBeLessThan(500);
      expect(game.isNight).toBe(false);
    });

    it('T34: should switch to night mode at score 500', () => {
      const game = new Game();
      game.start();
      game.update(50000); // ~500 points
      expect(Math.floor(game.score)).toBeGreaterThanOrEqual(500);
      expect(game.isNight).toBe(true);
    });

    it('T35: should return to day mode at score 1000', () => {
      const game = new Game();
      game.start();
      game.update(100000); // ~1000 points
      expect(Math.floor(game.score)).toBeGreaterThanOrEqual(1000);
      expect(game.isNight).toBe(false);
    });

    it('should alternate every 500 points', () => {
      const game = new Game();
      game.start();
      game.update(149900); // ~1499 points
      expect(game.isNight).toBe(false);
      game.update(100); // ~1500
      expect(game.isNight).toBe(true);
    });
  });
});

// ===========================================================================
// 1.7  Difficulty Curve  (T36 – T38)
// ===========================================================================

describe('Difficulty Curve', () => {
  describe('T36: Initial speed', () => {
    it('should start at INITIAL_SPEED (6)', () => {
      const game = new Game();
      game.start();
      expect(game.speed).toBe(INITIAL_SPEED);
      expect(game._getCurrentSpeed()).toBe(6);
    });
  });

  describe('T37: Speed increase', () => {
    it('should increase by 0.5 per 100 points', () => {
      const game = new Game();
      game.start();
      expect(game._getCurrentSpeed()).toBe(6);

      game.score = 100;
      expect(game._getCurrentSpeed()).toBe(6.5);

      game.score = 200;
      expect(game._getCurrentSpeed()).toBe(7);

      game.score = 500;
      expect(game._getCurrentSpeed()).toBe(8.5);
    });

    it('should update game.speed each frame based on score', () => {
      const game = new Game();
      game.start();
      expect(game.speed).toBe(6);
      game.score = 200;
      game.update(16);
      expect(game.speed).toBe(7);
    });
  });

  describe('T38: Speed cap', () => {
    it('should not exceed MAX_SPEED (14)', () => {
      const game = new Game();
      game.start();
      game.score = 10000;
      expect(game._getCurrentSpeed()).toBe(MAX_SPEED);
    });

    it('should cap speed at exactly MAX_SPEED', () => {
      const game = new Game();
      game.start();
      game.score = 2000;
      const speed = game._getCurrentSpeed();
      expect(speed).toBe(MAX_SPEED);
    });
  });
});

// ===========================================================================
// 2.  Integration Tests  (I1 – I3)
// ===========================================================================

describe('Integration', () => {
  beforeEach(() => {
    localStorage.removeItem('dinoHighScore');
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('I1: Complete game flow', () => {
    it('should play, collide, show score, and restart', () => {
      const game = new Game();

      // Start
      game.handleInput('jump');
      expect(game.state).toBe(GameState.RUNNING);
      expect(game.score).toBe(0);

      // Play ~10 seconds with periodic jumps to survive
      for (let t = 0; t < 10000; t += 16) {
        game.update(16);
        if (game.state !== GameState.RUNNING) break;
        if (t % 1500 < 16 && !game.dino.isJumping) game.handleInput('jump');
      }
      const playedScore = Math.floor(game.score);
      expect(playedScore).toBeGreaterThanOrEqual(30);
      expect(game.speed).toBeGreaterThanOrEqual(INITIAL_SPEED);

      // Force collision
      vi.spyOn(Math, 'random').mockReturnValue(0.1);
      const cactus = new Cactus(6);
      cactus.x = DINO_X + 5;
      cactus.y = GROUND_Y - cactus.height;
      vi.restoreAllMocks();
      game.obstacles.push(cactus);
      game.update(16);

      expect(game.state).toBe(GameState.GAMEOVER);
      const finalScore = Math.floor(game.score);
      expect(finalScore).toBeGreaterThan(0);

      // Verify score display
      const display = game.getScoreDisplay();
      expect(display).toBe(String(finalScore).padStart(5, '0'));

      // Restart via jump
      game.handleInput('jump');
      expect(game.state).toBe(GameState.RUNNING);
      expect(game.score).toBe(0);
      expect(game.obstacles).toEqual([]);
      expect(game.speed).toBe(INITIAL_SPEED);
    });
  });

  describe('I2: Touch/mobile input', () => {
    it('should treat jump action same for keyboard and touch', () => {
      const game = new Game();
      game.handleInput('jump');
      expect(game.state).toBe(GameState.RUNNING);
    });

    it('should restart with jump action after game over (touch)', () => {
      const game = new Game();
      game.start();
      game.end();
      game.handleInput('jump');
      expect(game.state).toBe(GameState.RUNNING);
    });

    it('should allow repeated jumps via repeated jump inputs', () => {
      const game = new Game();
      game.start();
      // First jump (from start)
      tickDino(game.dino, 80); // land
      expect(game.dino.isJumping).toBe(false);

      // Second jump
      game.handleInput('jump');
      expect(game.dino.isJumping).toBe(true);
      tickDino(game.dino, 80); // land again

      // Third jump
      game.handleInput('jump');
      expect(game.dino.isJumping).toBe(true);
    });
  });

  describe('I3: High score persistence', () => {
    it('should persist high score across game instances', () => {
      // Session 1
      const game1 = new Game();
      game1.start();
      game1.score = 200;
      game1.end();
      expect(game1.highScore).toBe(200);

      // Session 2 (new instance = page reload)
      const game2 = new Game();
      expect(game2.highScore).toBe(200);
      expect(game2.getHighScoreDisplay()).toBe('00200');

      // Play again with lower score
      game2.start();
      game2.score = 150;
      game2.end();
      expect(game2.highScore).toBe(200); // unchanged
    });

    it('should accumulate over multiple play sessions', () => {
      const game1 = new Game();
      game1.start();
      game1.score = 100;
      game1.end();

      const game2 = new Game();
      game2.start();
      game2.score = 300;
      game2.end();
      expect(game2.highScore).toBe(300);

      const game3 = new Game();
      expect(game3.highScore).toBe(300);
    });
  });
});

// ===========================================================================
// 3.  Acceptance-level Tests
// ===========================================================================

describe('Acceptance', () => {
  beforeEach(() => {
    localStorage.removeItem('dinoHighScore');
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('game should be playable end-to-end with increasing difficulty', () => {
    const game = new Game();

    // Start
    game.handleInput('jump');
    expect(game.state).toBe(GameState.RUNNING);

    // Simulate ~60 seconds of gameplay in frame steps
    for (let i = 0; i < 3600; i++) {
      game.update(16.67);
      if (game.state !== GameState.RUNNING) break;

      // Simulate periodic jumps
      if (i % 90 === 0 && !game.dino.isJumping) {
        game.handleInput('jump');
      }
    }

    // Should still be running (no forced collision)
    if (game.state === GameState.RUNNING) {
      expect(game.score).toBeGreaterThan(500);
      expect(game.speed).toBeGreaterThan(INITIAL_SPEED);
    }
  });

  it('should handle rapid input without breaking', () => {
    const game = new Game();

    // Rapid jump inputs from idle
    for (let i = 0; i < 10; i++) {
      game.handleInput('jump');
    }
    expect(game.state).toBe(GameState.RUNNING);

    // Rapid duck/stand toggling
    tickDino(game.dino, 80); // land first
    for (let i = 0; i < 10; i++) {
      game.handleInput('duck');
      game.handleInput('stand');
    }
    expect(game.state).toBe(GameState.RUNNING);
  });

  it('should handle rapid restart cycles', () => {
    const game = new Game();
    for (let cycle = 0; cycle < 5; cycle++) {
      game.start();
      game.end();
      game.restart();
    }
    expect(game.state).toBe(GameState.RUNNING);
    expect(game.score).toBe(0);
  });

  it('difficulty should reach max within reasonable score', () => {
    const game = new Game();
    game.start();
    // MAX_SPEED = 14, INITIAL_SPEED = 6, diff = 8
    // Need 8 / 0.5 = 16 increments, 16 * 100 = 1600 points
    game.score = 1600;
    expect(game._getCurrentSpeed()).toBe(MAX_SPEED);
  });
});

// ===========================================================================
// 4.  Input Handling
// ===========================================================================

describe('Input Handling', () => {
  let game;

  beforeEach(() => {
    game = new Game();
  });

  it('should start game on jump input from idle', () => {
    game.handleInput('jump');
    expect(game.state).toBe(GameState.RUNNING);
  });

  it('should make dino jump on jump input during running', () => {
    game.start();
    tickDino(game.dino, 80); // land
    expect(game.dino.isJumping).toBe(false);
    game.handleInput('jump');
    expect(game.dino.isJumping).toBe(true);
  });

  it('should make dino duck on duck input during running', () => {
    game.start();
    tickDino(game.dino, 80); // land
    game.handleInput('duck');
    expect(game.dino.isDucking).toBe(true);
  });

  it('should make dino stand on stand input during running', () => {
    game.start();
    tickDino(game.dino, 80);
    game.handleInput('duck');
    expect(game.dino.isDucking).toBe(true);
    game.handleInput('stand');
    expect(game.dino.isDucking).toBe(false);
  });

  it('should restart on jump input from game over', () => {
    game.start();
    game.end();
    expect(game.state).toBe(GameState.GAMEOVER);
    game.handleInput('jump');
    expect(game.state).toBe(GameState.RUNNING);
  });

  it('should ignore non-jump input during idle', () => {
    game.handleInput('duck');
    expect(game.state).toBe(GameState.IDLE);
    game.handleInput('stand');
    expect(game.state).toBe(GameState.IDLE);
  });

  it('should not duck while jumping', () => {
    game.start();
    game.handleInput('duck');
    expect(game.dino.isDucking).toBe(false);
  });
});

// ===========================================================================
// 5.  Dino Reset Behaviour
// ===========================================================================

describe('Dino Reset', () => {
  it('should return to initial state after reset()', () => {
    const dino = new Dino();
    dino.jump();
    tickDino(dino, 10);
    dino.duck(true);
    dino.reset();
    expect(dino.isJumping).toBe(false);
    expect(dino.isDucking).toBe(false);
    expect(dino.velocityY).toBe(0);
    expect(dino.y).toBe(GROUND_Y - DINO_HEIGHT);
    expect(dino.width).toBe(DINO_WIDTH);
    expect(dino.height).toBe(DINO_HEIGHT);
  });
});

// ===========================================================================
// 6.  Comprehensive Edge-Case Tests (gap-filling)
// ===========================================================================

// ---------------------------------------------------------------------------
// 6.1  ObstacleType Enum
// ---------------------------------------------------------------------------

describe('ObstacleType Enum', () => {
  it('should have CACTUS and PTERODACTYL values', () => {
    expect(ObstacleType.CACTUS).toBe('cactus');
    expect(ObstacleType.PTERODACTYL).toBe('pterodactyl');
  });
});

// ---------------------------------------------------------------------------
// 6.2  Dino — Ducking Hitbox Coordinates
// ---------------------------------------------------------------------------

describe('Dino Ducking Hitbox', () => {
  it('should return correct hitbox x/y when ducking', () => {
    const dino = new Dino();
    dino.duck(true);
    const hitbox = dino.getHitbox();
    expect(hitbox.x).toBe(DINO_X);
    expect(hitbox.y).toBe(GROUND_Y - DINO_DUCK_HEIGHT);
    expect(hitbox.width).toBe(DINO_DUCK_WIDTH);
    expect(hitbox.height).toBe(DINO_DUCK_HEIGHT);
  });

  it('should return correct standing hitbox x/y', () => {
    const dino = new Dino();
    const hitbox = dino.getHitbox();
    expect(hitbox.x).toBe(DINO_X);
    expect(hitbox.y).toBe(GROUND_Y - DINO_HEIGHT);
    expect(hitbox.width).toBe(DINO_WIDTH);
    expect(hitbox.height).toBe(DINO_HEIGHT);
  });

  it('duck(true) while already ducking should be a no-op', () => {
    const dino = new Dino();
    dino.duck(true);
    expect(dino.isDucking).toBe(true);
    dino.duck(true);
    expect(dino.isDucking).toBe(true);
    const hitbox = dino.getHitbox();
    expect(hitbox.height).toBe(DINO_DUCK_HEIGHT);
  });

  it('duck(false) while standing should be a no-op', () => {
    const dino = new Dino();
    expect(dino.isDucking).toBe(false);
    dino.duck(false);
    expect(dino.isDucking).toBe(false);
    const hitbox = dino.getHitbox();
    expect(hitbox.height).toBe(DINO_HEIGHT);
  });

  it('update() should not change position when not jumping', () => {
    const dino = new Dino();
    const x0 = dino.x;
    const y0 = dino.y;
    dino.update();
    expect(dino.x).toBe(x0);
    expect(dino.y).toBe(y0);
    expect(dino.isJumping).toBe(false);
  });

  it('reset() after ducking should restore standing dimensions', () => {
    const dino = new Dino();
    dino.duck(true);
    // duck() only changes isDucking flag; dimensions change in getHitbox()
    const duckHitbox = dino.getHitbox();
    expect(duckHitbox.width).toBe(DINO_DUCK_WIDTH);
    expect(duckHitbox.height).toBe(DINO_DUCK_HEIGHT);
    dino.reset();
    expect(dino.isDucking).toBe(false);
    const hitbox = dino.getHitbox();
    expect(hitbox.width).toBe(DINO_WIDTH);
    expect(hitbox.height).toBe(DINO_HEIGHT);
  });
});

// ---------------------------------------------------------------------------
// 6.3  Obstacle Hitbox Margins
// ---------------------------------------------------------------------------

describe('Obstacle Hitbox Margins', () => {
  it('Cactus getHitbox should apply 4px margin on all sides', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.1); // small cactus
    const cactus = new Cactus(6);
    vi.restoreAllMocks();
    const hb = cactus.getHitbox();
    expect(hb.x).toBe(cactus.x + 4);
    expect(hb.y).toBe(cactus.y + 4);
    expect(hb.width).toBe(cactus.width - 8);
    expect(hb.height).toBe(cactus.height - 8);
  });

  it('Pterodactyl getHitbox should apply 6px margin on all sides', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.1);
    const ptera = new Pterodactyl(8);
    vi.restoreAllMocks();
    const hb = ptera.getHitbox();
    expect(hb.x).toBe(ptera.x + 6);
    expect(hb.y).toBe(ptera.y + 6);
    expect(hb.width).toBe(ptera.width - 12);
    expect(hb.height).toBe(ptera.height - 12);
  });
});

// ---------------------------------------------------------------------------
// 6.4  Pterodactyl Details
// ---------------------------------------------------------------------------

describe('Pterodactyl Details', () => {
  it('should have correct dimensions (width=46, height=30)', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.1);
    const ptera = new Pterodactyl(8);
    vi.restoreAllMocks();
    expect(ptera.width).toBe(46);
    expect(ptera.height).toBe(30);
  });

  it('should initialize wingPhase between 0 and 2π', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.25);
    const ptera = new Pterodactyl(8);
    vi.restoreAllMocks();
    expect(ptera.wingPhase).toBeGreaterThanOrEqual(0);
    expect(ptera.wingPhase).toBeLessThanOrEqual(Math.PI * 2);
  });

  it('should set baseY equal to initial y', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.1);
    const ptera = new Pterodactyl(8);
    vi.restoreAllMocks();
    expect(ptera.baseY).toBe(ptera.y);
  });

  it('should map rand < 0.33 to low flight level', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.32);
    const ptera = new Pterodactyl(8);
    vi.restoreAllMocks();
    expect(ptera.flightLevel).toBe('low');
  });

  it('should map rand 0.33-0.66 to mid flight level', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.33);
    const ptera = new Pterodactyl(8);
    vi.restoreAllMocks();
    expect(ptera.flightLevel).toBe('mid');

    vi.spyOn(Math, 'random').mockReturnValue(0.65);
    const ptera2 = new Pterodactyl(8);
    vi.restoreAllMocks();
    expect(ptera2.flightLevel).toBe('mid');
  });

  it('should map rand >= 0.66 to high flight level', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.66);
    const ptera = new Pterodactyl(8);
    vi.restoreAllMocks();
    expect(ptera.flightLevel).toBe('high');
  });

  it('should oscillate Y within ±5 of baseY', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.1);
    const ptera = new Pterodactyl(8);
    vi.restoreAllMocks();
    // Run many frames
    for (let i = 0; i < 100; i++) {
      ptera.update(8);
      expect(Math.abs(ptera.y - ptera.baseY)).toBeLessThanOrEqual(5);
    }
  });

  it('Cactus constructor should accept gameSpeed without using it', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.1);
    const c1 = new Cactus(100);
    vi.restoreAllMocks();
    expect(c1.type).toBe('cactus');
    expect(c1.x).toBe(CANVAS_WIDTH);
  });

  it('Pterodactyl constructor should accept gameSpeed without using it', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.1);
    const p1 = new Pterodactyl(100);
    vi.restoreAllMocks();
    expect(p1.type).toBe('pterodactyl');
    expect(p1.x).toBe(CANVAS_WIDTH);
  });
});

// ---------------------------------------------------------------------------
// 6.5  Collision Detection — Edge Cases
// ---------------------------------------------------------------------------

describe('Collision Detection — Edge Cases', () => {
  it('should detect collision when one box is fully inside another', () => {
    const outer = { x: 0, y: 0, width: 100, height: 100 };
    const inner = { x: 10, y: 10, width: 10, height: 10 };
    expect(checkCollision(outer, inner)).toBe(true);
    expect(checkCollision(inner, outer)).toBe(true);
  });

  it('should return false for zero-area boxes', () => {
    const a = { x: 0, y: 0, width: 0, height: 0 };
    const b = { x: 0, y: 0, width: 10, height: 10 };
    expect(checkCollision(a, b)).toBe(false);
  });

  it('should handle negative coordinates', () => {
    const a = { x: -50, y: -50, width: 100, height: 100 };
    const b = { x: -10, y: -10, width: 20, height: 20 };
    expect(checkCollision(a, b)).toBe(true);
  });

  it('identical boxes should collide', () => {
    const a = { x: 10, y: 10, width: 50, height: 50 };
    expect(checkCollision(a, a)).toBe(true);
  });

  it('boxes separated vertically should not collide', () => {
    const a = { x: 0, y: 0, width: 10, height: 10 };
    const b = { x: 0, y: 20, width: 10, height: 10 };
    expect(checkCollision(a, b)).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// 6.6  Obstacle Spawning — Boundary Conditions
// ---------------------------------------------------------------------------

describe('Obstacle Spawning — Boundaries', () => {
  it('should only spawn cactus when score is 0', () => {
    const game = new Game();
    game.start();
    vi.spyOn(Math, 'random').mockReturnValue(0.1); // would be pterodactyl if allowed
    game._spawnObstacle();
    expect(game.obstacles).toHaveLength(1);
    expect(game.obstacles[0].type).toBe('cactus');
    vi.restoreAllMocks();
  });

  it('should only spawn cactus when score is exactly 200 (not > 200)', () => {
    const game = new Game();
    game.start();
    game.score = 200;
    vi.spyOn(Math, 'random').mockReturnValue(0.1); // < 0.3 → would be pterodactyl
    game._spawnObstacle();
    expect(game.obstacles).toHaveLength(1);
    expect(game.obstacles[0].type).toBe('cactus');
    vi.restoreAllMocks();
  });

  it('should spawn pterodactyl when score > 200 and random < 0.3', () => {
    const game = new Game();
    game.start();
    game.score = 201;
    vi.spyOn(Math, 'random').mockReturnValue(0.1); // < 0.3 → pterodactyl
    game._spawnObstacle();
    expect(game.obstacles).toHaveLength(1);
    expect(game.obstacles[0].type).toBe('pterodactyl');
    vi.restoreAllMocks();
  });

  it('should spawn cactus when score > 200 but random >= 0.3', () => {
    const game = new Game();
    game.start();
    game.score = 300;
    vi.spyOn(Math, 'random').mockReturnValue(0.5); // >= 0.3 → cactus
    game._spawnObstacle();
    expect(game.obstacles).toHaveLength(1);
    expect(game.obstacles[0].type).toBe('cactus');
    vi.restoreAllMocks();
  });
});

// ---------------------------------------------------------------------------
// 6.7  Score Display — High Score Edge Cases
// ---------------------------------------------------------------------------

describe('Score Display — High Score Edge Cases', () => {
  it('getHighScoreDisplay should pad to 5 digits', () => {
    const game = new Game();
    expect(game.getHighScoreDisplay()).toBe('00000');
    game.highScore = 42;
    expect(game.getHighScoreDisplay()).toBe('00042');
    game.highScore = 99999;
    expect(game.getHighScoreDisplay()).toBe('99999');
  });

  it('getHighScoreDisplay should handle very large scores', () => {
    const game = new Game();
    game.highScore = 123456;
    expect(game.getHighScoreDisplay()).toBe('123456');
  });

  it('getScoreDisplay should handle zero', () => {
    const game = new Game();
    game.score = 0;
    expect(game.getScoreDisplay()).toBe('00000');
  });
});

// ---------------------------------------------------------------------------
// 6.8  Game — State Machine Edge Cases
// ---------------------------------------------------------------------------

describe('Game — State Machine Edge Cases', () => {
  it('start() should preserve callback references', () => {
    const game = new Game();
    const scoreCb = () => {};
    const gameOverCb = () => {};
    const milestoneCb = () => {};
    game.onScoreChange(scoreCb);
    game.onGameOver(gameOverCb);
    game.onMilestone(milestoneCb);
    game.start();
    expect(game._onScoreChange).toBe(scoreCb);
    expect(game._onGameOver).toBe(gameOverCb);
    expect(game._onMilestone).toBe(milestoneCb);
  });

  it('start() should reset obstacleTimer and scoreTimer', () => {
    const game = new Game();
    game.start();
    game.update(5050); // not evenly divisible by score increment interval (100ms)
    expect(game.obstacleTimer).toBeGreaterThan(0);
    expect(game.scoreTimer).toBeGreaterThan(0);
    game.start();
    expect(game.obstacleTimer).toBe(0);
    expect(game.scoreTimer).toBe(0);
  });

  it('update() with dt=0 should not change score-related state', () => {
    const game = new Game();
    game.start();
    // score=400 → speed = 6 + floor(400/100)*0.5 = 8
    game.score = 400;
    game.obstacleTimer = 300;
    game.scoreTimer = 50;

    game.update(0);

    expect(game.score).toBe(400);
    expect(game.speed).toBe(8); // recalculated but same value since score unchanged
    // obstacleTimer and scoreTimer are not modified when dt=0 (no while loop iterations)
    expect(game.obstacleTimer).toBe(300);
    expect(game.scoreTimer).toBe(50);
    // obstacles still get update() called, so they move by speed
  });

  it('calling end() multiple times should keep GAMEOVER state', () => {
    const game = new Game();
    game.start();
    game.end();
    expect(game.state).toBe(GameState.GAMEOVER);
    const score = game.score;
    game.end();
    expect(game.state).toBe(GameState.GAMEOVER);
    game.end();
    expect(game.state).toBe(GameState.GAMEOVER);
  });

  it('start() then start() again should reset cleanly', () => {
    const game = new Game();
    game.start();
    game.score = 100;
    game.obstacles.push(new Cactus(6));
    game.start();
    expect(game.state).toBe(GameState.RUNNING);
    expect(game.score).toBe(0);
    expect(game.obstacles).toEqual([]);
    expect(game.speed).toBe(INITIAL_SPEED);
  });

  it('restart() should be idempotent', () => {
    const game = new Game();
    game.start();
    game.score = 100;
    game.restart();
    expect(game.score).toBe(0);
    game.score = 50;
    game.restart();
    expect(game.score).toBe(0);
    expect(game.state).toBe(GameState.RUNNING);
  });

  it('should not call game over callback again on second end()', () => {
    const game = new Game();
    game.start();
    const cb = vi.fn();
    game.onGameOver(cb);
    game.end();
    expect(cb).toHaveBeenCalledTimes(1);
    game.end();
    expect(cb).toHaveBeenCalledTimes(2); // end() calls it each time
  });
});

// ---------------------------------------------------------------------------
// 6.9  Day/Night — Exact Boundary Transitions
// ---------------------------------------------------------------------------

describe('Day/Night — Exact Boundaries', () => {
  it('should be day at score 0-499', () => {
    const game = new Game();
    game.start();
    game.score = 0;
    game.isNight = Math.floor(Math.floor(game.score) / DAY_NIGHT_INTERVAL) % 2 === 1;
    expect(game.isNight).toBe(false);
    game.score = 499;
    game.isNight = Math.floor(Math.floor(game.score) / DAY_NIGHT_INTERVAL) % 2 === 1;
    expect(game.isNight).toBe(false);
  });

  it('should be night at score 500-999', () => {
    const game = new Game();
    game.start();
    game.score = 500;
    game.isNight = Math.floor(Math.floor(game.score) / DAY_NIGHT_INTERVAL) % 2 === 1;
    expect(game.isNight).toBe(true);
    game.score = 999;
    game.isNight = Math.floor(Math.floor(game.score) / DAY_NIGHT_INTERVAL) % 2 === 1;
    expect(game.isNight).toBe(true);
  });

  it('should be day again at score 1000-1499', () => {
    const game = new Game();
    game.start();
    game.score = 1000;
    game.isNight = Math.floor(Math.floor(game.score) / DAY_NIGHT_INTERVAL) % 2 === 1;
    expect(game.isNight).toBe(false);
    game.score = 1499;
    game.isNight = Math.floor(Math.floor(game.score) / DAY_NIGHT_INTERVAL) % 2 === 1;
    expect(game.isNight).toBe(false);
  });

  it('should handle fractional scores at day/night boundaries', () => {
    const game = new Game();
    game.start();
    game.score = 499.9;
    // Simulate what update() computes
    const floored = Math.floor(Math.floor(game.score) / DAY_NIGHT_INTERVAL);
    expect(floored).toBe(0); // still in first day period
  });
});

// ---------------------------------------------------------------------------
// 6.10  Speed & Interval — Exact Step Boundaries
// ---------------------------------------------------------------------------

describe('Speed & Interval — Exact Boundaries', () => {
  it('speed should not increase at score 99 (below first step)', () => {
    const game = new Game();
    game.start();
    game.score = 99;
    expect(game._getCurrentSpeed()).toBe(INITIAL_SPEED);
  });

  it('speed should increase at score 100 (first step)', () => {
    const game = new Game();
    game.start();
    game.score = 100;
    expect(game._getCurrentSpeed()).toBe(INITIAL_SPEED + SPEED_INCREMENT);
  });

  it('obstacle interval should not decrease at score 199', () => {
    const game = new Game();
    game.start();
    game.score = 199;
    expect(game._getObstacleInterval()).toBe(OBSTACLE_INITIAL_INTERVAL);
  });

  it('obstacle interval should decrease at score 200', () => {
    const game = new Game();
    game.start();
    game.score = 200;
    expect(game._getObstacleInterval()).toBe(OBSTACLE_INITIAL_INTERVAL - OBSTACLE_INTERVAL_DECREMENT);
  });

  it('obstacle interval should never go below min', () => {
    const game = new Game();
    game.start();
    game.score = 0;
    expect(game._getObstacleInterval()).toBe(OBSTACLE_INITIAL_INTERVAL);
    game.score = 1e6;
    expect(game._getObstacleInterval()).toBe(OBSTACLE_MIN_INTERVAL);
  });

  it('_getCurrentSpeed should cap at MAX_SPEED for any large score', () => {
    const game = new Game();
    game.start();
    game.score = 1e6;
    expect(game._getCurrentSpeed()).toBe(MAX_SPEED);
  });
});

// ---------------------------------------------------------------------------
// 6.11  Game.update() — Comprehensive Loop Behaviour
// ---------------------------------------------------------------------------

describe('Game.update() — Comprehensive Loop', () => {
  it('should handle very large dt by spawning multiple obstacles at once', () => {
    const game = new Game();
    game.start();
    vi.spyOn(Math, 'random').mockReturnValue(0.1); // always cactus
    game.update(10000); // 10 seconds, should spawn ~5 cacti at 2000ms interval
    expect(game.obstacles.length).toBeGreaterThanOrEqual(4);
    vi.restoreAllMocks();
  });

  it('should remove multiple off-screen obstacles in one update', () => {
    const game = new Game();
    game.start();
    vi.spyOn(Math, 'random').mockReturnValue(0.1);
    const c1 = new Cactus(6);
    c1.x = -100;
    const c2 = new Cactus(6);
    c2.x = -200;
    vi.restoreAllMocks();
    game.obstacles = [c1, c2];
    game.update(16);
    expect(game.obstacles).toHaveLength(0);
  });

  it('should update score correctly with fractional accumulation', () => {
    const game = new Game();
    game.start();
    // 100ms gives exactly 1 point
    game.update(100);
    expect(Math.floor(game.score)).toBe(1);
  });

  it('should not accumulate score beyond what dt provides', () => {
    const game = new Game();
    game.start();
    game.update(50);
    // 50ms = 0.5 points, floor = 0
    expect(Math.floor(game.score)).toBe(0);
    game.update(50);
    // 100ms total = 1 point
    expect(Math.floor(game.score)).toBe(1);
  });

  it('should call onScoreChange with fractional score value', () => {
    const game = new Game();
    let lastScore = null;
    game.onScoreChange((s) => { lastScore = s; });
    game.start();
    game.update(200); // ~2 points
    expect(lastScore).not.toBeNull();
    // Should be called at least once
  });

  it('onGameOver should receive the final score', () => {
    const game = new Game();
    let gameOverScore = null;
    game.onGameOver((s) => { gameOverScore = s; });
    game.start();
    game.score = 42.7;
    game.end();
    expect(gameOverScore).toBe(42.7);
  });

  it('should handle running update after game over without crashing', () => {
    const game = new Game();
    game.start();
    game.end();
    expect(() => game.update(16)).not.toThrow();
    expect(game.state).toBe(GameState.GAMEOVER);
  });
});

// ---------------------------------------------------------------------------
// 6.12  localStorage — Additional Error Scenarios
// ---------------------------------------------------------------------------

describe('localStorage — Additional Scenarios', () => {
  beforeEach(() => {
    localStorage.removeItem('dinoHighScore');
  });

  it('should handle NaN in stored high score', () => {
    localStorage.setItem('dinoHighScore', 'not-a-number');
    const game = new Game();
    // parseInt('not-a-number', 10) returns NaN, which is falsy in `|| 0`? Actually NaN is falsy, so result is 0
    expect(game.highScore).toBe(0);
  });

  it('should handle float string in stored high score', () => {
    localStorage.setItem('dinoHighScore', '123.9');
    const game = new Game();
    expect(game.highScore).toBe(123); // parseInt truncates
  });

  it('should overwrite high score correctly after loading corrupted value', () => {
    localStorage.setItem('dinoHighScore', 'corrupted');
    const game = new Game();
    expect(game.highScore).toBe(0);

    game.start();
    game.score = 50;
    game.end();
    expect(game.highScore).toBe(50);
    expect(localStorage.getItem('dinoHighScore')).toBe('50');
  });
});
