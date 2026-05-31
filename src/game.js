import {
  INITIAL_SPEED, MAX_SPEED, SPEED_INCREMENT, SPEED_INCREMENT_INTERVAL,
  OBSTACLE_INITIAL_INTERVAL, OBSTACLE_MIN_INTERVAL,
  OBSTACLE_INTERVAL_DECREMENT, OBSTACLE_INTERVAL_DECREMENT_STEP,
  SCORE_INCREMENT_INTERVAL, DAY_NIGHT_INTERVAL, PTERODACTYL_MIN_SCORE,
  GameState, ObstacleType,
} from './constants.js';
import { Dino } from './dino.js';
import { Cactus, Pterodactyl } from './obstacle.js';

export function checkCollision(hitboxA, hitboxB) {
  return (
    hitboxA.x < hitboxB.x + hitboxB.width &&
    hitboxA.x + hitboxA.width > hitboxB.x &&
    hitboxA.y < hitboxB.y + hitboxB.height &&
    hitboxA.y + hitboxA.height > hitboxB.y
  );
}

export class Game {
  constructor() {
    this.dino = new Dino();
    this.obstacles = [];
    this.state = GameState.IDLE;
    this.score = 0;
    this.highScore = this._loadHighScore();
    this.speed = INITIAL_SPEED;
    this.obstacleTimer = 0;
    this.scoreTimer = 0;
    this.isNight = false;
    this.lastMilestone = 0;
    this.lastMilestone = 0;
    this._onScoreChange = null;
    this._onGameOver = null;
    this._onMilestone = null;
  }

  _loadHighScore() {
    try {
      const stored = localStorage.getItem('dinoHighScore');
      if (!stored) return 0;
      const val = parseInt(stored, 10);
      return Number.isNaN(val) ? 0 : val;
    } catch {
      return 0;
    }
  }

  _saveHighScore() {
    try {
      localStorage.setItem('dinoHighScore', String(this.highScore));
    } catch {
      // localStorage unavailable
    }
  }

  _getObstacleInterval() {
    const reduction = Math.floor(this.score / OBSTACLE_INTERVAL_DECREMENT_STEP) * OBSTACLE_INTERVAL_DECREMENT;
    return Math.max(OBSTACLE_MIN_INTERVAL, OBSTACLE_INITIAL_INTERVAL - reduction);
  }

  _getCurrentSpeed() {
    const additional = Math.floor(this.score / SPEED_INCREMENT_INTERVAL) * SPEED_INCREMENT;
    return Math.min(MAX_SPEED, INITIAL_SPEED + additional);
  }

  getScoreDisplay() {
    return String(Math.floor(this.score)).padStart(5, '0');
  }

  getHighScoreDisplay() {
    return String(this.highScore).padStart(5, '0');
  }

  onScoreChange(callback) {
    this._onScoreChange = callback;
  }

  onGameOver(callback) {
    this._onGameOver = callback;
  }

  onMilestone(callback) {
    this._onMilestone = callback;
  }

  handleInput(action) {
    if (this.state === GameState.IDLE) {
      if (action === 'jump') {
        this.start();
      }
      return;
    }

    if (this.state === GameState.GAMEOVER) {
      if (action === 'jump') {
        this.restart();
      }
      return;
    }

    if (action === 'jump') {
      this.dino.jump();
    } else if (action === 'duck') {
      this.dino.duck(true);
    } else if (action === 'stand') {
      this.dino.duck(false);
    }
  }

  start() {
    this.state = GameState.RUNNING;
    this.dino.reset();
    this.dino.jump();
    this.obstacles = [];
    this.score = 0;
    this.speed = INITIAL_SPEED;
    this.obstacleTimer = 0;
    this.scoreTimer = 0;
    this.isNight = false;
    this.lastMilestone = 0;
  }

  restart() {
    this.start();
  }

  end() {
    this.state = GameState.GAMEOVER;
    if (this.score > this.highScore) {
      this.highScore = Math.floor(this.score);
      this._saveHighScore();
    }
    if (this._onGameOver) {
      this._onGameOver(this.score);
    }
  }

  /**
   * @param {number} dt - delta time in milliseconds
   */
  update(dt) {
    if (this.state !== GameState.RUNNING) return;

    // Update dino
    this.dino.update();

    // Update speed
    this.speed = this._getCurrentSpeed();

    // Update obstacles
    for (const obs of this.obstacles) {
      obs.update(this.speed);
    }

    // Remove off-screen obstacles
    this.obstacles = this.obstacles.filter((obs) => !obs.isOffScreen());

    // Check collisions
    const dinoHitbox = this.dino.getHitbox();
    for (const obs of this.obstacles) {
      const obsHitbox = obs.getHitbox();
      if (checkCollision(dinoHitbox, obsHitbox)) {
        this.end();
        return;
      }
    }

    // Spawn obstacles
    this.obstacleTimer += dt;
    while (this.obstacleTimer >= this._getObstacleInterval()) {
      this.obstacleTimer -= this._getObstacleInterval();
      this._spawnObstacle();
    }

    // Update score
    this.scoreTimer += dt;
    let scoreChanged = false;
    while (this.scoreTimer >= SCORE_INCREMENT_INTERVAL) {
      this.scoreTimer -= SCORE_INCREMENT_INTERVAL;
      const prevScore = Math.floor(this.score);
      this.score += SCORE_INCREMENT_INTERVAL / 100;
      const newScore = Math.floor(this.score);

      if (newScore !== prevScore) {
        scoreChanged = true;
        if (Math.floor(newScore / 100) > Math.floor(prevScore / 100)) {
          this.lastMilestone = Math.floor(newScore / 100) * 100;
          if (this._onMilestone) {
            this._onMilestone(this.lastMilestone);
          }
        }
      }
    }
    if (scoreChanged) {
      this.isNight = Math.floor(Math.floor(this.score) / DAY_NIGHT_INTERVAL) % 2 === 1;
      if (this._onScoreChange) {
        this._onScoreChange(this.score);
      }
    }
  }

  _spawnObstacle() {
    if (this.score > PTERODACTYL_MIN_SCORE && Math.random() < 0.3) {
      this.obstacles.push(new Pterodactyl(this.speed));
    } else {
      this.obstacles.push(new Cactus(this.speed));
    }
  }
}
