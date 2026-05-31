import {
  CANVAS_WIDTH, GROUND_Y,
} from './constants.js';

export class Cactus {
  /**
   * @param {number} gameSpeed - current game speed for sizing
   */
  constructor(gameSpeed) {
    this.type = 'cactus';
    this.size = Math.random() < 0.5 ? 'small' : 'large';
    this.width = this.size === 'small' ? 17 : 25;
    this.height = this.size === 'small' ? 35 : 50;
    this.x = CANVAS_WIDTH;
    this.y = GROUND_Y - this.height;
  }

  update(speed) {
    this.x -= speed;
  }

  isOffScreen() {
    return this.x + this.width < 0;
  }

  getHitbox() {
    const margin = 4;
    return {
      x: this.x + margin,
      y: this.y + margin,
      width: this.width - margin * 2,
      height: this.height - margin * 2,
    };
  }
}

export class Pterodactyl {
  /**
   * @param {number} gameSpeed - current game speed
   */
  constructor(gameSpeed) {
    this.type = 'pterodactyl';
    this.x = CANVAS_WIDTH;
    this.height = 30;
    this.width = 46;

    const rand = Math.random();
    if (rand < 0.33) {
      this.flightLevel = 'low';
      this.y = GROUND_Y - 20 - this.height;
    } else if (rand < 0.66) {
      this.flightLevel = 'mid';
      this.y = GROUND_Y - 50 - this.height;
    } else {
      this.flightLevel = 'high';
      this.y = GROUND_Y - 80 - this.height;
    }

    this.baseY = this.y;
    this.wingPhase = Math.random() * Math.PI * 2;
  }

  update(speed) {
    this.x -= speed;
    this.wingPhase += 0.1;
    this.y = this.baseY + Math.sin(this.wingPhase) * 5;
  }

  isOffScreen() {
    return this.x + this.width < 0;
  }

  getHitbox() {
    const margin = 6;
    return {
      x: this.x + margin,
      y: this.y + margin,
      width: this.width - margin * 2,
      height: this.height - margin * 2,
    };
  }
}
