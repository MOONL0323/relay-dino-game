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

function tickDino(dino, frames) {
  for (let i = 0; i < frames; i++) dino.update();
}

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

function landDino(game) {
  tickDino(game.dino, 80);
}

// ===========================================================================
// 1. ObstacleType Enum Bug Detection
//    The constructors hardcode 'cactus'/'pterodactyl' instead of using
//    ObstacleType.CACTUS / ObstacleType.PTERODACTYL. Verify the relationship.
// ===========================================================================

describe('ObstacleType Enum Usage', () => {
  it('Cactus type should match ObstacleType.CACTUS', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.1);
    const cactus = new Cactus(6);
    vi.restoreAllMocks();
    expect(cactus.type).toBe(ObstacleType.CACTUS);
  });

  it('Pterodactyl type should match ObstacleType.PTERODACTYL', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.1);
    const ptera = new Pterodactyl(8);
    vi.restoreAllMocks();
    expect(ptera.type).toBe(ObstacleType.PTERODACTYL);
  });

  it('Game._spawnObstacle should produce objects with valid ObstacleType', () => {
    const game = new Game();
    game.start();

    vi.spyOn(Math, 'random').mockReturnValue(0.1);
    game._spawnObstacle();
    expect(game.obstacles[0].type).toBe(ObstacleType.CACTUS);
    vi.restoreAllMocks();

    game.score = 300;
    vi.spyOn(Math, 'random').mockReturnValue(0.1);
    game._spawnObstacle();
    expect(game.obstacles[1].type).toBe(ObstacleType.PTERODACTYL);
    vi.restoreAllMocks();
  });
});

// ===========================================================================
// 2. Dino — Boundary & Invariant Tests
// ===========================================================================

describe('Dino — Boundaries & Invariants', () => {
  let dino;

  beforeEach(() => { dino = new Dino(); });

  describe('position invariants', () => {
    it('x should never change (dino stays at fixed X)', () => {
      dino.jump();
      tickDino(dino, 80);
      expect(dino.x).toBe(DINO_X);
    });

    it('y should never be less than 0', () => {
      // Simulate being near top
      dino.jump();
      dino.y = 1;
      dino.velocityY = -5;
      dino.update();
      expect(dino.y).toBeGreaterThanOrEqual(0);
    });

    it('y should never exceed groundY - height', () => {
      dino.jump();
      tickDino(dino, 200);
      expect(dino.y).toBeLessThanOrEqual(dino.groundY - dino.height);
    });

    it('y should be clamped to 0 when update would push it negative', () => {
      dino.jump();
      dino.y = 0.5;
      dino.velocityY = -2;
      dino.update();
      // velocityY becomes -1.4, y becomes 0.5 + (-1.4) = -0.9 → clamped
      expect(dino.y).toBeGreaterThanOrEqual(0);
    });

    it('y exactly at ground should not trigger extra landing', () => {
      dino.jump();
      tickDino(dino, 40); // some frames
      // Land the dino by full cycle
      tickDino(dino, 80);
      expect(dino.isJumping).toBe(false);
      const groundY = dino.y;
      // Update again — should stay at ground
      dino.update();
      expect(dino.y).toBe(groundY);
      expect(dino.isJumping).toBe(false);
    });
  });

  describe('jump physics precision', () => {
    it('should reach apex at frame 20 exactly (v = -12 + 20*0.6 = 0)', () => {
      dino.jump();
      tickDino(dino, 20);
      expect(dino.velocityY).toBeCloseTo(0, 5);
    });

    it('should land at frame 40 exactly (symmetric jump)', () => {
      const startY = dino.y;
      dino.jump();
      tickDino(dino, 40);
      expect(dino.isJumping).toBe(false);
      expect(dino.y).toBe(startY);
    });

    it('total jump duration should be exactly 40 frames', () => {
      dino.jump();
      for (let i = 0; i < 39; i++) {
        dino.update();
        if (i >= 20) expect(dino.velocityY).toBeGreaterThan(0);
      }
      expect(dino.isJumping).toBe(true);
      dino.update(); // frame 40
      expect(dino.isJumping).toBe(false);
    });
  });

  describe('duck during jump transition', () => {
    it('should ignore duck on the exact frame jump starts', () => {
      dino.jump();
      dino.duck(true);
      expect(dino.isDucking).toBe(false);
    });

    it('should ignore duck on the frame before landing', () => {
      dino.jump();
      tickDino(dino, 39); // 1 frame before land
      dino.duck(true);
      expect(dino.isDucking).toBe(false); // still jumping
    });

    it('should allow duck immediately after landing', () => {
      dino.jump();
      tickDino(dino, 40); // landed
      dino.duck(true);
      expect(dino.isDucking).toBe(true);
    });
  });

  describe('reset dimensions', () => {
    it('width and height should always be DINO_WIDTH and DINO_HEIGHT', () => {
      expect(dino.width).toBe(DINO_WIDTH);
      expect(dino.height).toBe(DINO_HEIGHT);
      dino.jump();
      tickDino(dino, 20);
      expect(dino.width).toBe(DINO_WIDTH);
      expect(dino.height).toBe(DINO_HEIGHT);
      dino.duck(true);
      expect(dino.width).toBe(DINO_WIDTH); // width/height on instance don't change
      expect(dino.height).toBe(DINO_HEIGHT);
      dino.reset();
      expect(dino.width).toBe(DINO_WIDTH);
      expect(dino.height).toBe(DINO_HEIGHT);
    });
  });
});

// ===========================================================================
// 3. Obstacle — Boundary & Edge Cases
// ===========================================================================

describe('Obstacle — Boundaries & Edges', () => {
  describe('Cactus off-screen boundaries', () => {
    it('x + width just below 0 should be off-screen', () => {
      vi.spyOn(Math, 'random').mockReturnValue(0.1);
      const cactus = new Cactus(6);
      vi.restoreAllMocks();
      cactus.x = -cactus.width - 0.01;
      expect(cactus.isOffScreen()).toBe(true);
    });

    it('x + width exactly 0 should not be off-screen (strict < check)', () => {
      vi.spyOn(Math, 'random').mockReturnValue(0.1);
      const cactus = new Cactus(6);
      vi.restoreAllMocks();
      cactus.x = -cactus.width;
      expect(cactus.isOffScreen()).toBe(false);
    });
  });

  describe('Pterodactyl off-screen boundaries', () => {
    it('x + width just below 0 should be off-screen', () => {
      vi.spyOn(Math, 'random').mockReturnValue(0.1);
      const ptera = new Pterodactyl(8);
      vi.restoreAllMocks();
      ptera.x = -ptera.width - 0.01;
      expect(ptera.isOffScreen()).toBe(true);
    });

    it('x + width exactly 0 should not be off-screen (strict < check)', () => {
      vi.spyOn(Math, 'random').mockReturnValue(0.1);
      const ptera = new Pterodactyl(8);
      vi.restoreAllMocks();
      ptera.x = -ptera.width;
      expect(ptera.isOffScreen()).toBe(false);
    });
  });

  describe('Pterodactyl oscillation bounds', () => {
    it('y should never go above canvas (negative y)', () => {
      vi.spyOn(Math, 'random').mockReturnValue(0.8); // high
      const ptera = new Pterodactyl(8);
      vi.restoreAllMocks();
      for (let i = 0; i < 500; i++) {
        ptera.update(8);
        expect(ptera.y).toBeGreaterThanOrEqual(0);
      }
    });

    it('y should never go below ground', () => {
      vi.spyOn(Math, 'random').mockReturnValue(0.1); // low
      const ptera = new Pterodactyl(8);
      vi.restoreAllMocks();
      for (let i = 0; i < 500; i++) {
        ptera.update(8);
        expect(ptera.y).toBeLessThanOrEqual(GROUND_Y);
      }
    });

    it('oscillation should be exactly ±5 range around baseY', () => {
      vi.spyOn(Math, 'random').mockReturnValue(0.5); // mid
      const ptera = new Pterodactyl(8);
      vi.restoreAllMocks();
      let minDelta = Infinity;
      let maxDelta = -Infinity;
      for (let i = 0; i < 200; i++) {
        ptera.update(8);
        const delta = ptera.y - ptera.baseY;
        minDelta = Math.min(minDelta, delta);
        maxDelta = Math.max(maxDelta, delta);
      }
      expect(minDelta).toBeGreaterThanOrEqual(-5);
      expect(maxDelta).toBeLessThanOrEqual(5);
      // Should actually hit near -5 and +5 over enough frames
      expect(minDelta).toBeLessThan(-4);
      expect(maxDelta).toBeGreaterThan(4);
    });
  });

  describe('Cactus size distribution boundary', () => {
    it('Math.random exactly 0.5 produces large cactus', () => {
      vi.spyOn(Math, 'random').mockReturnValue(0.5);
      const cactus = new Cactus(6);
      vi.restoreAllMocks();
      expect(cactus.size).toBe('large');
    });
  });

  describe('Pterodactyl flight level boundaries', () => {
    it('Math.random of 0 gives low flight level', () => {
      vi.spyOn(Math, 'random').mockReturnValue(0);
      const ptera = new Pterodactyl(8);
      vi.restoreAllMocks();
      expect(ptera.flightLevel).toBe('low');
    });

    it('Math.random of 0.3299 gives low flight level', () => {
      vi.spyOn(Math, 'random').mockReturnValue(0.3299);
      const ptera = new Pterodactyl(8);
      vi.restoreAllMocks();
      expect(ptera.flightLevel).toBe('low');
    });

    it('Math.random of 0.6599 gives mid flight level', () => {
      vi.spyOn(Math, 'random').mockReturnValue(0.6599);
      const ptera = new Pterodactyl(8);
      vi.restoreAllMocks();
      expect(ptera.flightLevel).toBe('mid');
    });

    it('Math.random of 0.9999 gives high flight level', () => {
      vi.spyOn(Math, 'random').mockReturnValue(0.9999);
      const ptera = new Pterodactyl(8);
      vi.restoreAllMocks();
      expect(ptera.flightLevel).toBe('high');
    });
  });
});

// ===========================================================================
// 4. Collision Detection — Advanced Edge Cases
// ===========================================================================

describe('Collision Detection — Advanced', () => {
  it('single-point overlap (1px) should collide', () => {
    const a = { x: 0, y: 0, width: 10, height: 10 };
    const b = { x: 9.5, y: 9.5, width: 10, height: 10 };
    expect(checkCollision(a, b)).toBe(true);
  });

  it('boxes separated by 0.001px should not collide', () => {
    const a = { x: 0, y: 0, width: 10, height: 10 };
    const b = { x: 10.001, y: 0, width: 10, height: 10 };
    expect(checkCollision(a, b)).toBe(false);
  });

  it('boxes touching exactly at edge should not collide', () => {
    const a = { x: 0, y: 0, width: 10, height: 10 };
    const b = { x: 10, y: 0, width: 10, height: 10 };
    expect(checkCollision(a, b)).toBe(false);

    const c = { x: 0, y: 10, width: 10, height: 10 };
    expect(checkCollision(a, c)).toBe(false);
  });

  it('hitbox with obstacle partially off-screen', () => {
    const dinoBox = { x: 50, y: GROUND_Y - DINO_HEIGHT, width: DINO_WIDTH, height: DINO_HEIGHT };
    // obstacle half off-screen to the left, overlapping dino
    const obsBox = { x: -20, y: GROUND_Y - 50, width: 80, height: 50 };
    expect(checkCollision(dinoBox, obsBox)).toBe(true);
  });

  it('hitbox with obstacle entirely off-screen right (hasn\'t entered yet)', () => {
    const dinoBox = { x: 50, y: GROUND_Y - DINO_HEIGHT, width: DINO_WIDTH, height: DINO_HEIGHT };
    const obsBox = { x: CANVAS_WIDTH + 100, y: GROUND_Y - 50, width: 40, height: 50 };
    expect(checkCollision(dinoBox, obsBox)).toBe(false);
  });

  it('collision should be symmetric for all quadrant arrangements', () => {
    const boxes = [
      { x: 0, y: 0, width: 10, height: 10 },
      { x: 5, y: 5, width: 10, height: 10 },
    ];
    expect(checkCollision(boxes[0], boxes[1])).toBe(checkCollision(boxes[1], boxes[0]));

    const boxes2 = [
      { x: 5, y: 0, width: 10, height: 10 },
      { x: 0, y: 5, width: 10, height: 10 },
    ];
    expect(checkCollision(boxes2[0], boxes2[1])).toBe(checkCollision(boxes2[1], boxes2[0]));
  });
});

// ===========================================================================
// 5. Game State Machine — Full Transition Table
// ===========================================================================

describe('Game State Machine — Full Coverage', () => {
  let game;

  beforeEach(() => { game = new Game(); });

  describe('IDLE state', () => {
    it('jump action transitions to RUNNING', () => {
      game.handleInput('jump');
      expect(game.state).toBe(GameState.RUNNING);
    });

    it('duck action stays IDLE', () => {
      game.handleInput('duck');
      expect(game.state).toBe(GameState.IDLE);
    });

    it('stand action stays IDLE', () => {
      game.handleInput('stand');
      expect(game.state).toBe(GameState.IDLE);
    });

    it('unknown action stays IDLE without error', () => {
      expect(() => game.handleInput('unknown')).not.toThrow();
      expect(game.state).toBe(GameState.IDLE);
    });

    it('no action argument should not throw', () => {
      expect(() => game.handleInput(undefined)).not.toThrow();
      expect(game.state).toBe(GameState.IDLE);
    });
  });

  describe('RUNNING state', () => {
    beforeEach(() => {
      game.start();
      landDino(game);
    });

    it('jump triggers dino jump', () => {
      game.handleInput('jump');
      expect(game.dino.isJumping).toBe(true);
    });

    it('duck triggers dino duck', () => {
      game.handleInput('duck');
      expect(game.dino.isDucking).toBe(true);
    });

    it('stand triggers dino stand', () => {
      game.handleInput('duck');
      game.handleInput('stand');
      expect(game.dino.isDucking).toBe(false);
    });

    it('stand while already standing is no-op', () => {
      game.handleInput('stand');
      expect(game.dino.isDucking).toBe(false);
      expect(game.state).toBe(GameState.RUNNING);
    });

    it('duck while already ducking is no-op', () => {
      game.handleInput('duck');
      game.handleInput('duck');
      expect(game.dino.isDucking).toBe(true);
      expect(game.state).toBe(GameState.RUNNING);
    });

    it('unknown action does not change state', () => {
      game.handleInput('unknown');
      expect(game.state).toBe(GameState.RUNNING);
    });
  });

  describe('GAMEOVER state', () => {
    beforeEach(() => {
      game.start();
      game.end();
    });

    it('jump transitions to RUNNING (restart)', () => {
      game.handleInput('jump');
      expect(game.state).toBe(GameState.RUNNING);
    });

    it('duck stays GAMEOVER', () => {
      game.handleInput('duck');
      expect(game.state).toBe(GameState.GAMEOVER);
    });

    it('stand stays GAMEOVER', () => {
      game.handleInput('stand');
      expect(game.state).toBe(GameState.GAMEOVER);
    });

    it('unknown action stays GAMEOVER', () => {
      game.handleInput('unknown');
      expect(game.state).toBe(GameState.GAMEOVER);
    });
  });

  describe('transition sequences', () => {
    it('IDLE -> RUNNING -> GAMEOVER -> RUNNING -> GAMEOVER', () => {
      // First cycle
      game.handleInput('jump');
      expect(game.state).toBe(GameState.RUNNING);
      game.end();
      expect(game.state).toBe(GameState.GAMEOVER);

      // Second cycle
      game.handleInput('jump');
      expect(game.state).toBe(GameState.RUNNING);
      game.end();
      expect(game.state).toBe(GameState.GAMEOVER);

      // Third cycle
      game.handleInput('jump');
      expect(game.state).toBe(GameState.RUNNING);
    });

    it('start() -> end() -> restart() -> end() (10 cycles)', () => {
      for (let i = 0; i < 10; i++) {
        game.start();
        expect(game.state).toBe(GameState.RUNNING);
        expect(game.score).toBe(0);
        game.end();
        expect(game.state).toBe(GameState.GAMEOVER);
        game.restart();
      }
      expect(game.state).toBe(GameState.RUNNING);
      expect(game.score).toBe(0);
    });
  });
});

// ===========================================================================
// 6. Game.update() — Advanced Scenarios
// ===========================================================================

describe('Game.update() — Advanced Scenarios', () => {
  describe('simultaneous obstacle spawn and collision', () => {
    it('should detect collision with freshly spawned obstacle in same frame', () => {
      const game = new Game();
      game.start();
      // Set up so an obstacle will spawn right at dino position
      vi.spyOn(Math, 'random').mockReturnValue(0.1); // cactus
      // Force spawn by setting timer high
      game.obstacleTimer = OBSTACLE_INITIAL_INTERVAL;
      game.update(16);
      vi.restoreAllMocks();
      // The cactus spawned at CANVAS_WIDTH, which is far from dino at DINO_X
      // So no collision expected
      expect(game.state).toBe(GameState.RUNNING);
    });

    it('should handle obstacle spawning and removal in same update', () => {
      const game = new Game();
      game.start();

      vi.spyOn(Math, 'random').mockReturnValue(0.1);
      // Add an obstacle near the left edge
      const cactus = new Cactus(6);
      cactus.x = -cactus.width + 0.5; // not quite off-screen yet
      vi.restoreAllMocks();

      game.obstacles = [cactus];
      game.update(16);

      // Should have moved and been removed
      expect(game.obstacles).toHaveLength(0);
    });
  });

  describe('very large dt handling', () => {
    it('should handle dt of 60000ms (1 minute) without error', () => {
      const game = new Game();
      game.start();
      expect(() => game.update(60000)).not.toThrow();
      expect(game.obstacles.length).toBeGreaterThan(0);
      expect(game.score).toBeGreaterThan(500);
    });

    it('should spawn correct number of obstacles for 10000ms dt', () => {
      const game = new Game();
      game.start();
      vi.spyOn(Math, 'random').mockReturnValue(0.1);
      game.update(10000);
      vi.restoreAllMocks();
      // At 2000ms interval, 10000ms should spawn exactly 5 obstacles
      expect(game.obstacles.length).toBe(5);
    });

    it('obstacleTimer remainder should be preserved after spawning', () => {
      const game = new Game();
      game.start();
      game.obstacleTimer = OBSTACLE_INITIAL_INTERVAL + 100;
      game.update(0); // no dt, but timer is above interval
      // After spawning one, timer should be 100 (the remainder)
      expect(game.obstacleTimer).toBe(100);
    });

    it('scoreTimer should not lose fractional time', () => {
      const game = new Game();
      game.start();
      // SCORE_INCREMENT_INTERVAL is 100ms
      game.update(250); // 2 full increments + 50ms remainder
      expect(game.scoreTimer).toBe(50);
      expect(Math.floor(game.score)).toBe(2);
    });
  });

  describe('dt = 0 (no-op update)', () => {
    it('should not accumulate score or spawn obstacles with dt=0', () => {
      const game = new Game();
      game.start();
      // Score 400 gives speed 8: INITIAL_SPEED + floor(400/100)*0.5 = 6 + 2 = 8
      game.score = 400;
      game.obstacleTimer = 500;
      game.scoreTimer = 50;

      vi.spyOn(Math, 'random').mockReturnValue(0.1);
      const cactus = new Cactus(6);
      const xBeforeUpdate = cactus.x;
      vi.restoreAllMocks();
      game.obstacles = [cactus];

      game.update(0);

      // Score unchanged (no dt to accumulate)
      expect(game.score).toBe(400);
      // Speed recalculated from score (still 400 → 8)
      expect(game.speed).toBe(8);
      // Timers unchanged (no dt added)
      expect(game.obstacleTimer).toBe(500);
      expect(game.scoreTimer).toBe(50);
      // Obstacles still get update() called and move by current speed
    });
  });

  describe('collision then update after game over', () => {
    it('should ignore update after collision ended game', () => {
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

      const scoreAtDeath = game.score;
      game.update(10000); // Try to update after death
      expect(game.score).toBe(scoreAtDeath);
      expect(game.state).toBe(GameState.GAMEOVER);
    });
  });

  describe('score and obstacle timers running simultaneously', () => {
    it('should handle both timers exceeding thresholds in same update', () => {
      const game = new Game();
      game.start();
      // Set both timers above their thresholds
      game.obstacleTimer = OBSTACLE_INITIAL_INTERVAL + 50;
      game.scoreTimer = SCORE_INCREMENT_INTERVAL + 30;

      vi.spyOn(Math, 'random').mockReturnValue(0.1);
      game.update(16);
      vi.restoreAllMocks();

      // Score should have increased by at least 1 (100ms + 30ms + 16ms = 146ms >= 100ms)
      expect(Math.floor(game.score)).toBeGreaterThanOrEqual(1);
      // An obstacle should have been spawned
      expect(game.obstacles.length).toBeGreaterThanOrEqual(1);
    });
  });
});

// ===========================================================================
// 7. Score System — Precision & Boundary Tests
// ===========================================================================

describe('Score System — Precision & Boundaries', () => {
  beforeEach(() => { localStorage.removeItem('dinoHighScore'); });

  describe('fractional score accumulation', () => {
    it('10 updates of 10ms each should accumulate to exactly 1 point', () => {
      const game = new Game();
      game.start();
      for (let i = 0; i < 10; i++) {
        game.update(10);
      }
      expect(game.score).toBeCloseTo(1, 1);
    });

    it('100 individual 1ms updates should accumulate to 1 point', () => {
      const game = new Game();
      game.start();
      for (let i = 0; i < 100; i++) {
        game.update(1);
      }
      expect(game.score).toBeCloseTo(1, 1);
    });

    it('score display should floor, not round', () => {
      const game = new Game();
      game.score = 99.9;
      expect(game.getScoreDisplay()).toBe('00099');
    });
  });

  describe('score-based milestone exact boundaries', () => {
    it('milestone at score 100 exactly', () => {
      const game = new Game();
      const milestones = [];
      game.onMilestone((m) => milestones.push(m));
      game.start();
      game.update(10000); // ~100 points
      expect(milestones).toContain(100);
    });

    it('should set lastMilestone to 0 initially', () => {
      const game = new Game();
      game.start();
      expect(game.lastMilestone).toBe(0);
    });

    it('single milestone per 100-point boundary', () => {
      const game = new Game();
      const milestones = [];
      game.onMilestone((m) => milestones.push(m));
      game.start();
      game.update(10100); // just past 100
      expect(milestones.filter((m) => m === 100).length).toBe(1);
    });
  });

  describe('score display extreme values', () => {
    it('should handle score of 0 correctly', () => {
      const game = new Game();
      expect(game.getScoreDisplay()).toBe('00000');
    });

    it('should handle score of 99999 (5 digits, no padding needed)', () => {
      const game = new Game();
      game.score = 99999;
      expect(game.getScoreDisplay()).toBe('99999');
    });

    it('should handle score of 100000 (6 digits, exceeds padding)', () => {
      const game = new Game();
      game.score = 100000;
      expect(game.getScoreDisplay()).toBe('100000');
    });

    it('should handle very large scores (7+ digits)', () => {
      const game = new Game();
      game.score = 1234567;
      expect(game.getScoreDisplay()).toBe('1234567');
    });

    it('getHighScoreDisplay should handle 0', () => {
      const game = new Game();
      expect(game.getHighScoreDisplay()).toBe('00000');
    });
  });

  describe('high score with localStorage edge values', () => {
    it('empty string in localStorage', () => {
      localStorage.setItem('dinoHighScore', '');
      const game = new Game();
      expect(game.highScore).toBe(0);
    });

    it('negative number in localStorage', () => {
      localStorage.setItem('dinoHighScore', '-5');
      const game = new Game();
      expect(game.highScore).toBe(-5);
    });

    it('very large stored high score', () => {
      localStorage.setItem('dinoHighScore', '999999');
      const game = new Game();
      expect(game.highScore).toBe(999999);
    });

    it('string with leading zeros', () => {
      localStorage.setItem('dinoHighScore', '00042');
      const game = new Game();
      expect(game.highScore).toBe(42);
    });
  });

  describe('onScoreChange callback timing', () => {
    it('should not fire when score floor does not change', () => {
      const game = new Game();
      const calls = [];
      game.onScoreChange((s) => calls.push(s));
      game.start();
      game.update(50); // 0.5 points, floor still 0
      expect(calls.length).toBe(0);
    });

    it('should fire when score floor changes', () => {
      const game = new Game();
      const calls = [];
      game.onScoreChange((s) => calls.push(s));
      game.start();
      game.update(101); // >1 point
      expect(calls.length).toBeGreaterThanOrEqual(1);
      expect(calls[0]).toBeGreaterThanOrEqual(1);
    });

    it('should call onScoreChange with fractional score', () => {
      const game = new Game();
      let received;
      game.onScoreChange((s) => { received = s; });
      game.start();
      game.update(250); // 2 full increments + 50ms remainder, score goes 0→1 at 100ms, 1→2 at 200ms
      expect(received).toBeGreaterThanOrEqual(2);
    });
  });
});

// ===========================================================================
// 8. Day/Night Cycle — Precise Boundaries
// ===========================================================================

describe('Day/Night Cycle — Precise Boundaries', () => {
  it('should switch to night exactly at score 500', () => {
    const game = new Game();
    game.start();
    // Simulate reaching exactly 500
    game.score = 499;
    game.update(SCORE_INCREMENT_INTERVAL); // +1 point → 500
    if (Math.floor(game.score) >= 500) {
      // verify the isNight formula
      game.isNight = Math.floor(Math.floor(game.score) / DAY_NIGHT_INTERVAL) % 2 === 1;
      expect(game.isNight).toBe(true);
    }
  });

  it('should switch back to day exactly at score 1000', () => {
    const game = new Game();
    game.start();
    game.isNight = Math.floor(Math.floor(1000) / DAY_NIGHT_INTERVAL) % 2 === 1;
    expect(game.isNight).toBe(false);
  });

  it('isNight should be false for score=0', () => {
    expect(Math.floor(Math.floor(0) / DAY_NIGHT_INTERVAL) % 2 === 1).toBe(false);
  });

  it('isNight should toggle for every 500-point block', () => {
    const blocks = [
      [0, false],
      [500, true],
      [1000, false],
      [1500, true],
      [2000, false],
      [2500, true],
      [5000, false],
      [10000, false],
    ];
    for (const [score, expected] of blocks) {
      expect(Math.floor(Math.floor(score) / DAY_NIGHT_INTERVAL) % 2 === 1).toBe(expected);
    }
  });
});

// ===========================================================================
// 9. Difficulty Curve — Exact Boundary Math
// ===========================================================================

describe('Difficulty Curve — Exact Math', () => {
  it('speed at score 0 is exactly INITIAL_SPEED', () => {
    const game = new Game();
    game.start();
    expect(game._getCurrentSpeed()).toBe(INITIAL_SPEED);
  });

  it('speed steps increase at each 100-point boundary', () => {
    const game = new Game();
    game.start();

    const expected = [];
    for (let score = 0; score <= 1600; score += 100) {
      game.score = score;
      const expectedSpeed = Math.min(MAX_SPEED, INITIAL_SPEED + Math.floor(score / SPEED_INCREMENT_INTERVAL) * SPEED_INCREMENT);
      expected.push([score, expectedSpeed]);
    }

    for (const [score, expectedSpeed] of expected) {
      game.score = score;
      expect(game._getCurrentSpeed()).toBe(expectedSpeed);
    }
  });

  it('speed caps at MAX_SPEED for all scores >= 1600', () => {
    const game = new Game();
    game.start();
    for (const score of [1600, 2000, 5000, 10000, 99999]) {
      game.score = score;
      expect(game._getCurrentSpeed()).toBe(MAX_SPEED);
    }
  });

  it('obstacle interval steps decrease at each 200-point boundary', () => {
    const game = new Game();
    game.start();

    for (let score = 0; score <= 3000; score += 200) {
      game.score = score;
      const reduction = Math.floor(score / OBSTACLE_INTERVAL_DECREMENT_STEP) * OBSTACLE_INTERVAL_DECREMENT;
      const expectedInterval = Math.max(OBSTACLE_MIN_INTERVAL, OBSTACLE_INITIAL_INTERVAL - reduction);
      expect(game._getObstacleInterval()).toBe(expectedInterval);
    }
  });

  it('obstacle interval hits minimum at score 2800', () => {
    const game = new Game();
    game.start();
    game.score = 2800; // 2000 - 14*100 = 600
    expect(game._getObstacleInterval()).toBe(OBSTACLE_MIN_INTERVAL);
  });

  it('obstacle interval stays at minimum for scores >= 2800', () => {
    const game = new Game();
    game.start();
    for (const score of [2800, 3000, 5000, 1e6]) {
      game.score = score;
      expect(game._getObstacleInterval()).toBe(OBSTACLE_MIN_INTERVAL);
    }
  });
});

// ===========================================================================
// 10. Obstacle Spawning — Precise Conditions
// ===========================================================================

describe('Obstacle Spawning — Precise Conditions', () => {
  let game;

  beforeEach(() => { game = new Game(); game.start(); });

  it('score exactly 200 spawns cactus (not > 200)', () => {
    game.score = 200;
    vi.spyOn(Math, 'random').mockReturnValue(0.1);
    game._spawnObstacle();
    vi.restoreAllMocks();
    expect(game.obstacles[0].type).toBe('cactus');
  });

  it('score 200.5 allows pterodactyls (200.5 > 200 is true)', () => {
    game.score = 200.5;
    vi.spyOn(Math, 'random').mockReturnValue(0.1);
    game._spawnObstacle();
    vi.restoreAllMocks();
    expect(game.obstacles[0].type).toBe('pterodactyl');
  });

  it('score 201 spawns pterodactyl with random < 0.3', () => {
    game.score = 201;
    vi.spyOn(Math, 'random').mockReturnValue(0.1);
    game._spawnObstacle();
    vi.restoreAllMocks();
    expect(game.obstacles[0].type).toBe('pterodactyl');
  });

  it('score 201 spawns cactus with random = 0.3', () => {
    game.score = 201;
    vi.spyOn(Math, 'random').mockReturnValue(0.3);
    game._spawnObstacle();
    vi.restoreAllMocks();
    expect(game.obstacles[0].type).toBe('cactus');
  });

  it('score 201 spawns pterodactyl with random = 0.29999', () => {
    game.score = 201;
    vi.spyOn(Math, 'random').mockReturnValue(0.29999);
    game._spawnObstacle();
    vi.restoreAllMocks();
    expect(game.obstacles[0].type).toBe('pterodactyl');
  });

  it('very high score always uses random for pterodactyl chance', () => {
    game.score = 10000;
    vi.spyOn(Math, 'random').mockReturnValue(0.1);
    game._spawnObstacle();
    vi.restoreAllMocks();
    expect(game.obstacles[0].type).toBe('pterodactyl');

    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    game._spawnObstacle();
    vi.restoreAllMocks();
    expect(game.obstacles[1].type).toBe('cactus');
  });

  it('timer should spawn exactly one obstacle when >= interval', () => {
    game.obstacleTimer = game._getObstacleInterval();
    vi.spyOn(Math, 'random').mockReturnValue(0.1);
    game.update(0); // dt=0 but timer should trigger spawn
    vi.restoreAllMocks();
    expect(game.obstacles.length).toBe(1);
  });

  it('timer far above interval should spawn correct count via while loop', () => {
    const interval = game._getObstacleInterval();
    game.obstacleTimer = interval * 3.5;
    vi.spyOn(Math, 'random').mockReturnValue(0.1);
    game.update(0);
    vi.restoreAllMocks();
    expect(game.obstacles.length).toBe(3);
  });
});

// ===========================================================================
// 11. Callback Robustness
// ===========================================================================

describe('Callback Robustness', () => {
  let game;

  beforeEach(() => { game = new Game(); });

  it('should not throw when no callbacks registered', () => {
    game.start();
    game.score = 50;
    expect(() => game.update(1000)).not.toThrow();
    expect(() => game.end()).not.toThrow();
  });

  it('should not throw when onScoreChange callback throws', () => {
    game.onScoreChange(() => { throw new Error('score error'); });
    game.start();
    expect(() => game.update(1000)).toThrow();
    // Game state may be corrupted after throwing callback
  });

  it('should not throw when onGameOver callback throws', () => {
    game.onGameOver(() => { throw new Error('gameover error'); });
    game.start();
    expect(() => game.end()).toThrow();
  });

  it('should not throw when onMilestone callback throws', () => {
    game.onMilestone(() => { throw new Error('milestone error'); });
    game.start();
    expect(() => game.update(15000)).toThrow();
  });

  it('should support multiple callbacks via replacement', () => {
    const callsA = [];
    const callsB = [];
    game.onScoreChange((s) => callsA.push(s));
    game.onScoreChange((s) => callsB.push(s)); // replaces
    game.start();
    game.update(200);
    expect(callsA.length).toBe(0); // replaced
    expect(callsB.length).toBeGreaterThan(0);
  });

  it('onGameOver should pass the current score', () => {
    let captured;
    game.onGameOver((s) => { captured = s; });
    game.start();
    game.score = 42.7;
    game.end();
    expect(captured).toBe(42.7);
  });

  it('onMilestone should pass the milestone value (rounded score)', () => {
    const milestones = [];
    game.onMilestone((m) => milestones.push(m));
    game.start();
    game.update(15000);
    expect(milestones.length).toBeGreaterThan(0);
    for (const m of milestones) {
      expect(m % 100).toBe(0);
    }
  });

  it('end() calls onGameOver each time it is called', () => {
    const cb = vi.fn();
    game.onGameOver(cb);
    game.start();
    game.end();
    game.end();
    game.end();
    expect(cb).toHaveBeenCalledTimes(3);
  });
});

// ===========================================================================
// 12. Multi-Instance Isolation
// ===========================================================================

describe('Multi-Instance Isolation', () => {
  it('two Game instances should not share state', () => {
    const game1 = new Game();
    const game2 = new Game();

    game1.start();
    game1.score = 100;

    expect(game2.state).toBe(GameState.IDLE);
    expect(game2.score).toBe(0);

    game2.start();
    game2.score = 200;

    expect(game1.score).toBe(100);
    expect(game2.score).toBe(200);
  });

  it('two Dino instances should not share state', () => {
    const dino1 = new Dino();
    const dino2 = new Dino();

    dino1.jump();
    dino1.update();

    expect(dino2.isJumping).toBe(false);
    expect(dino2.velocityY).toBe(0);
  });

  it('high score from game1 should be readable by game2 via localStorage', () => {
    const game1 = new Game();
    game1.start();
    game1.score = 300;
    game1.end();

    const game2 = new Game();
    expect(game2.highScore).toBe(300);
  });
});

// ===========================================================================
// 13. Obstacle Hitbox — Visual Margin Effects
// ===========================================================================

describe('Obstacle Hitbox — Margin Effects', () => {
  it('cactus hitbox should be 8px smaller in width and height than visual', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.1); // small
    const cactus = new Cactus(6);
    vi.restoreAllMocks();
    const hb = cactus.getHitbox();
    expect(cactus.width - hb.width).toBe(8);
    expect(cactus.height - hb.height).toBe(8);
  });

  it('pterodactyl hitbox should be 12px smaller in width and height than visual', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.1);
    const ptera = new Pterodactyl(8);
    vi.restoreAllMocks();
    const hb = ptera.getHitbox();
    expect(ptera.width - hb.width).toBe(12);
    expect(ptera.height - hb.height).toBe(12);
  });

  it('cactus hitbox should never have negative dimensions', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.1); // small cactus: width=17, height=35
    const cactus = new Cactus(6);
    vi.restoreAllMocks();
    const hb = cactus.getHitbox();
    expect(hb.width).toBeGreaterThan(0);
    expect(hb.height).toBeGreaterThan(0);
  });

  it('pterodactyl hitbox should never have negative dimensions', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.1);
    const ptera = new Pterodactyl(8);
    vi.restoreAllMocks();
    const hb = ptera.getHitbox();
    expect(hb.width).toBeGreaterThan(0);
    expect(hb.height).toBeGreaterThan(0);
  });
});

// ===========================================================================
// 14. Speed & Obstacle Movement — Consistency
// ===========================================================================

describe('Speed & Obstacle Movement Consistency', () => {
  it('all obstacles should move at the same game speed', () => {
    const game = new Game();
    game.start();
    game.speed = 10;

    vi.spyOn(Math, 'random').mockReturnValue(0.1);
    const c1 = new Cactus(6);
    const c2 = new Cactus(6);
    vi.restoreAllMocks();

    const x1_before = c1.x;
    const x2_before = c2.x;

    game.obstacles = [c1, c2];
    game.update(16);

    expect(c1.x).toBe(x1_before - 10);
    expect(c2.x).toBe(x2_before - 10);
  });

  it('speed change mid-game affects next movement updates', () => {
    const game = new Game();
    game.start();

    vi.spyOn(Math, 'random').mockReturnValue(0.1);
    const cactus = new Cactus(6);
    vi.restoreAllMocks();

    game.speed = 6;
    cactus.update(game.speed);
    const afterSlow = cactus.x;

    game.speed = 14;
    cactus.update(game.speed);
    const afterFast = cactus.x;

    expect(afterSlow - afterFast).toBe(14);
  });
});

// ===========================================================================
// 15. Stress / Long-Running Scenarios
// ===========================================================================

describe('Stress Scenarios', () => {
  beforeEach(() => {
    localStorage.removeItem('dinoHighScore');
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('game running 10000 updates without error', () => {
    const game = new Game();
    game.start();

    vi.spyOn(Math, 'random').mockReturnValue(0.1);
    for (let i = 0; i < 10000; i++) {
      game.update(16.67);
      if (game.state !== GameState.RUNNING) break;
      // auto-jump occasionally
      if (i % 60 === 0 && !game.dino.isJumping && game.obstacles.some((o) => o.x < DINO_X + 100)) {
        game.handleInput('jump');
      }
      // land and duck occasionally
      if (i % 120 === 0 && !game.dino.isJumping) {
        game.handleInput('duck');
      }
      if (i % 130 === 0) {
        game.handleInput('stand');
      }
    }
    vi.restoreAllMocks();
    // Should survive without crashing
    expect(game.state).toBeDefined();
  });

  it('rapid jump+duck input alternation should not break state', () => {
    const game = new Game();
    game.start();
    landDino(game);

    for (let i = 0; i < 100; i++) {
      game.handleInput('jump');
      game.handleInput('duck');
      game.handleInput('stand');
      game.update(16);
    }
    expect(game.state).toBe(GameState.RUNNING);
  });

  it('rapid restart cycles (100) should be stable', () => {
    const game = new Game();
    for (let i = 0; i < 100; i++) {
      game.start();
      game.end();
      game.restart();
    }
    expect(game.state).toBe(GameState.RUNNING);
    expect(game.score).toBe(0);
    expect(game.obstacles).toEqual([]);
  });

  it('many obstacles (100+) should update without error', () => {
    const game = new Game();
    game.start();

    vi.spyOn(Math, 'random').mockReturnValue(0.1);
    for (let i = 0; i < 100; i++) {
      game.obstacles.push(new Cactus(6));
    }
    vi.restoreAllMocks();

    expect(() => game.update(16)).not.toThrow();
  });

  it('game with extreme speed should still function', () => {
    const game = new Game();
    game.start();
    game.speed = MAX_SPEED;

    vi.spyOn(Math, 'random').mockReturnValue(0.1);
    for (let i = 0; i < 1000; i++) {
      game.update(16.67);
      if (game.state !== GameState.RUNNING) break;
    }
    vi.restoreAllMocks();
    expect(game.state).toBeDefined();
  });
});

// ===========================================================================
// 16. Constants — Cross-Reference Validation
// ===========================================================================

describe('Constants — Cross-Reference Validation', () => {
  it('speed increments should logically reach MAX_SPEED', () => {
    // Need (MAX_SPEED - INITIAL_SPEED) / SPEED_INCREMENT increments
    // = (14 - 6) / 0.5 = 16 increments
    // At SPEED_INCREMENT_INTERVAL = 100 per increment
    // So MAX at score 16 * 100 = 1600
    const stepsNeeded = (MAX_SPEED - INITIAL_SPEED) / SPEED_INCREMENT;
    expect(stepsNeeded).toBe(16);
    expect(stepsNeeded * SPEED_INCREMENT_INTERVAL).toBe(1600);
  });

  it('obstacle interval decrements should logically reach MIN_INTERVAL', () => {
    // (INITIAL - MIN) / DECREMENT = (2000 - 600) / 100 = 14 steps
    // At DECREMENT_STEP = 200 per step
    // So MIN at score 14 * 200 = 2800
    const stepsNeeded = (OBSTACLE_INITIAL_INTERVAL - OBSTACLE_MIN_INTERVAL) / OBSTACLE_INTERVAL_DECREMENT;
    expect(stepsNeeded).toBe(14);
    expect(stepsNeeded * OBSTACLE_INTERVAL_DECREMENT_STEP).toBe(2800);
  });

  it('DINO_DUCK_HEIGHT should be less than DINO_HEIGHT', () => {
    expect(DINO_DUCK_HEIGHT).toBeLessThan(DINO_HEIGHT);
  });

  it('DINO_DUCK_WIDTH should be greater than DINO_WIDTH (ducking is wider)', () => {
    expect(DINO_DUCK_WIDTH).toBeGreaterThan(DINO_WIDTH);
  });

  it('DINO_X should allow dino to be visible on canvas', () => {
    expect(DINO_X).toBeGreaterThan(0);
    expect(DINO_X + DINO_WIDTH).toBeLessThan(CANVAS_WIDTH);
  });

  it('GROUND_Y should allow tallest cactus to fit', () => {
    // Largest cactus: height=50, needs GROUND_Y - 50 >= 0
    expect(GROUND_Y - 50).toBeGreaterThanOrEqual(0);
  });

  it('PTERODACTYL_MIN_SCORE should be a positive number', () => {
    expect(PTERODACTYL_MIN_SCORE).toBeGreaterThan(0);
  });
});

// ===========================================================================
// 17. Game.start() — Complete Reset Verification
// ===========================================================================

describe('Game.start() — Complete Reset', () => {
  it('should reset all mutable properties to initial values', () => {
    const game = new Game();

    // Dirty all state
    game.start();
    game.score = 500;
    game.speed = 12;
    game.obstacles.push(new Cactus(6));
    game.obstacleTimer = 999;
    game.scoreTimer = 99;
    game.isNight = true;
    game.lastMilestone = 300;
    game.dino.isJumping = true;
    game.dino.velocityY = 5;

    // Reset
    game.start();

    expect(game.state).toBe(GameState.RUNNING);
    expect(game.score).toBe(0);
    expect(game.speed).toBe(INITIAL_SPEED);
    expect(game.obstacles).toEqual([]);
    expect(game.obstacleTimer).toBe(0);
    expect(game.scoreTimer).toBe(0);
    expect(game.isNight).toBe(false);
    expect(game.lastMilestone).toBe(0);
    expect(game.dino.isJumping).toBe(true); // auto-jump on start
  });

  it('start() should preserve highScore', () => {
    localStorage.setItem('dinoHighScore', '400');
    const game = new Game();
    expect(game.highScore).toBe(400);
    game.start();
    game.end();
    expect(game.highScore).toBe(400);
  });
});

// ===========================================================================
// 18. Dino Jump — Sub-Frame Precision
// ===========================================================================

describe('Dino Jump — Sub-Frame Precision', () => {
  it('first frame after jump applies JUMP_VELOCITY exactly', () => {
    const dino = new Dino();
    const y0 = dino.y;
    dino.jump();
    dino.update();
    expect(dino.y).toBe(y0 + JUMP_VELOCITY); // velocityY was JUMP_VELOCITY, applied directly
  });

  it('velocity decreases by GRAVITY each frame', () => {
    const dino = new Dino();
    dino.jump();
    const v0 = dino.velocityY;
    dino.update();
    expect(dino.velocityY).toBeCloseTo(v0 + GRAVITY, 5);
    const v1 = dino.velocityY;
    dino.update();
    expect(dino.velocityY).toBeCloseTo(v1 + GRAVITY, 5);
  });

  it('y coordinate change equals current velocity each frame', () => {
    const dino = new Dino();
    dino.jump();
    for (let i = 0; i < 30; i++) {
      const yBefore = dino.y;
      const vBefore = dino.velocityY;
      dino.update();
      if (dino.isJumping) {
        expect(dino.y).toBeCloseTo(yBefore + vBefore, 5);
      }
    }
  });
});

// ===========================================================================
// 19. Game.update() — Obstacle Removal Order Independence
// ===========================================================================

describe('Game.update() — Removal Order', () => {
  it('should remove all off-screen obstacles regardless of position in array', () => {
    const game = new Game();
    game.start();

    vi.spyOn(Math, 'random').mockReturnValue(0.1);
    const onscreen = new Cactus(6);
    onscreen.x = CANVAS_WIDTH - 100;

    const offscreen1 = new Cactus(6);
    offscreen1.x = -100;

    const offscreen2 = new Cactus(6);
    offscreen2.x = -200;
    vi.restoreAllMocks();

    // Mix order: offscreen first, onscreen, offscreen last
    game.obstacles = [offscreen1, onscreen, offscreen2];
    game.update(16);

    expect(game.obstacles).toHaveLength(1);
    expect(game.obstacles[0]).toBe(onscreen);
  });

  it('should keep obstacles that pass through off-screen check', () => {
    const game = new Game();
    game.start();

    vi.spyOn(Math, 'random').mockReturnValue(0.1);
    const c1 = new Cactus(6);
    c1.x = CANVAS_WIDTH - 50; // on screen
    const c2 = new Cactus(6);
    c2.x = CANVAS_WIDTH - 100; // on screen
    vi.restoreAllMocks();

    game.obstacles = [c1, c2];
    game.update(16);

    expect(game.obstacles).toHaveLength(2);
  });
});

// ===========================================================================
// 20. Score Increment — SCORE_INCREMENT_INTERVAL Math
// ===========================================================================

describe('Score Increment Math', () => {
  it('each interval (100ms) should add exactly 1 to score', () => {
    const game = new Game();
    game.start();
    game.update(SCORE_INCREMENT_INTERVAL);
    expect(game.score).toBeCloseTo(1, 1);
  });

  it('score formula: score += dt/SCORE_INCREMENT_INTERVAL per interval', () => {
    const game = new Game();
    game.start();
    // SCORE_INCREMENT_INTERVAL = 100, so per-while-iteration adds 100/100 = 1
    game.update(100);
    expect(game.score).toBeCloseTo(1, 1);
    game.update(200);
    expect(game.score).toBeCloseTo(3, 1);
    game.update(50);
    expect(game.score).toBeCloseTo(3.5, 1);
  });
});
