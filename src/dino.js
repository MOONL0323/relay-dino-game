import {
  DINO_X, DINO_WIDTH, DINO_HEIGHT, DINO_DUCK_WIDTH, DINO_DUCK_HEIGHT,
  GROUND_Y, JUMP_VELOCITY, GRAVITY,
} from './constants.js';

export class Dino {
  constructor() {
    this.x = DINO_X;
    this.groundY = GROUND_Y;
    this.width = DINO_WIDTH;
    this.height = DINO_HEIGHT;
    this.y = GROUND_Y - this.height;
    this.velocityY = 0;
    this.isJumping = false;
    this.isDucking = false;
  }

  jump() {
    if (this.isJumping) return;
    this.isJumping = true;
    this.velocityY = JUMP_VELOCITY;
  }

  duck(active) {
    if (this.isJumping) return;
    this.isDucking = active;
  }

  update() {
    if (this.isJumping) {
      this.velocityY += GRAVITY;
      this.y += this.velocityY;

      if (this.y >= this.groundY - this.height) {
        this.y = this.groundY - this.height;
        this.isJumping = false;
        this.velocityY = 0;
      } else if (this.y < 0) {
        this.y = 0;
      }
    }
  }

  getHitbox() {
    if (this.isDucking) {
      return {
        x: this.x,
        y: this.groundY - DINO_DUCK_HEIGHT,
        width: DINO_DUCK_WIDTH,
        height: DINO_DUCK_HEIGHT,
      };
    }
    return {
      x: this.x,
      y: this.y,
      width: this.width,
      height: this.height,
    };
  }

  reset() {
    this.width = DINO_WIDTH;
    this.height = DINO_HEIGHT;
    this.y = this.groundY - this.height;
    this.velocityY = 0;
    this.isJumping = false;
    this.isDucking = false;
  }
}
