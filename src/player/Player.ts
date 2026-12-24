import { settings } from '../race';
// ============================================================
// NEON ARCADE RACER — Player Physics & State Machine
// HIGH PRIORITY CHANGES:
//  - Snappier steering (instant response, less float at low speed)
//  - Better drift: speed fully retained, stronger lateral push
//  - Crash timer shortened for faster restart
// ============================================================

import Phaser from 'phaser';
import type { DriftState, PlayerState, PowerUpState } from '../types';
import { PowerUpType } from '../powerups/PowerUpTypes';
import type { RoadGenerator } from '../road/RoadGenerator';
import {
  PLAYER_DECEL,
  PLAYER_COAST_FACTOR, STEER_FORCE, STEER_DRIFT_FORCE,
  ROAD_CURVE_PUSH, OFF_ROAD_SPEED_PENALTY, MIN_DRIFT_SPEED,
  DRIFT_LEAN_MAX, SEGMENT_LENGTH, ROAD_WIDTH, KEYS, CAR_SKINS
} from '../constants';
import { clamp, lerp } from '../utils/Math';

interface InputState {
  accel:  boolean;
  brake:  boolean;
  left:   boolean;
  right:  boolean;
  drift:  boolean;
  nitro:  boolean;
}

export class Player {
  private scene: Phaser.Scene;

  // Input keys
  private keyUp!:    Phaser.Input.Keyboard.Key;
  private keyDown!:  Phaser.Input.Keyboard.Key;
  private keyLeft!:  Phaser.Input.Keyboard.Key;
  private keyRight!: Phaser.Input.Keyboard.Key;
  private keyW!:     Phaser.Input.Keyboard.Key;
  private keyA!:     Phaser.Input.Keyboard.Key;
  private keyS!:     Phaser.Input.Keyboard.Key;
  private keyD!:     Phaser.Input.Keyboard.Key;
  private keyDrift!: Phaser.Input.Keyboard.Key;
  private keyShift!: Phaser.Input.Keyboard.Key;
  private keyNitro!: Phaser.Input.Keyboard.Key;

  // Physics state (public for read access by other systems)
  speed:          number = 0;
  lateralPos:     number = 0;     // -1 = left edge, 0 = center, 1 = right edge
  lateralVel:     number = 0;     // Lateral velocity for drift
  cameraZ:        number = 0;     // World Z position (advances as player moves)
  driftState:     DriftState = 'none';
  driftAngle:     number = 0;     // Visual lean (radians)
  driftAccum:     number = 0;     // Total drift time this drift session
  driftJustEnded: boolean = false;

  // Collision / status
  crashed:         boolean = false;
  crashTimer:      number  = 0;
  invincible:      boolean = false;
  invincibleTimer: number  = 0;

  // Active power-up
  activePowerUp: PowerUpState = null;
  shieldActive:  boolean = false;
  scoreMultBonus:number  = 1;
  nitroCooldown = 0;

  // Near-miss tracking
  nearMissActive: boolean = false;
  nearMissCooldown: number = 0;

  // For scoring
  lastLateralPos: number = 0;

  // Road query (set from GameScene each frame)
  private currentCurve: number = 0;
  private currentHill:  number = 0;

  // Skin index
  skinIndex: number = 0;

  // Emit events
  private eventTarget: Phaser.Events.EventEmitter;

  constructor(scene: Phaser.Scene, emitter: Phaser.Events.EventEmitter) {
    this.scene = scene;
    this.eventTarget = emitter;
    this.initKeys();
  }

  private initKeys(): void {
    const kb = this.scene.input.keyboard!;
    this.keyUp    = kb.addKey(KEYS.UP);
    this.keyDown  = kb.addKey(KEYS.DOWN);
    this.keyLeft  = kb.addKey(KEYS.LEFT);
    this.keyRight = kb.addKey(KEYS.RIGHT);
    this.keyW     = kb.addKey(KEYS.W);
    this.keyA     = kb.addKey(KEYS.A);
    this.keyS     = kb.addKey(KEYS.S);
    this.keyD     = kb.addKey(KEYS.D);
    this.keyDrift = kb.addKey(KEYS.SPACE);
    this.keyShift = kb.addKey(KEYS.SHIFT);
    this.keyNitro = kb.addKey(KEYS.E);
  }

  readonly held = new Set<string>();

  private readInput(): InputState {
    return {
      accel: settings.auto || this.held.has("Gas") || this.keyUp.isDown || this.keyW.isDown,
      brake: this.held.has("Brake") || this.keyDown.isDown || this.keyS.isDown,
      left:  this.held.has("◀") || this.keyLeft.isDown || this.keyA.isDown,
      right: this.held.has("▶") || this.keyRight.isDown || this.keyD.isDown,
      drift: this.held.has("Drift") || this.keyDrift.isDown || this.keyShift.isDown,
      nitro: this.held.delete("Nitro") || Phaser.Input.Keyboard.JustDown(this.keyNitro),
    };
  }

  /** Called by GameScene each frame with current road segment data */
  setRoadData(curve: number, hill: number): void {
    this.currentCurve = curve;
    this.currentHill  = hill;
  }

  update(dt: number, worldTimeScale: number = 1): void {
    if (this.crashed) {
      this.updateCrash(dt);
      return;
    }

    const inp = this.readInput();

    this.updatePowerUp(dt);
    this.nitroCooldown = Math.max(0, this.nitroCooldown - dt);
    if (inp.nitro && this.nitroCooldown <= 0 && this.speed > this.baseMaxSpeed * 0.25) {
      this.activateNitro();
      this.nitroCooldown = 6;
    }
    this.updateSpeed(inp, dt);
    this.updateSteering(inp, dt);
    this.updateDrift(inp, dt);
    this.updateCamera(dt);
    this.updateInvincibility(dt);
    this.updateNearMissCooldown(dt);
    this.applyOffRoadPenalty(dt);

    this.lastLateralPos = this.lateralPos;
  }

  private updateSpeed(inp: InputState, dt: number): void {
    const skin = CAR_SKINS[this.skinIndex] ?? CAR_SKINS[0];
    const maxSpeed = this.getMaxSpeed();
    const accel = skin.accel;

    if (inp.brake) {
      this.speed -= PLAYER_DECEL * dt;
    } else if (inp.accel) {
      this.speed += accel * (1 - .32 * this.speedFraction ** 2) * dt;
    } else {
      this.speed -= PLAYER_COAST_FACTOR * dt;
    }

    // Hill and curve resistance
    this.speed -= (this.currentHill * 12 + Math.abs(this.currentCurve) * 8) * dt;

    if (this.isDrifting) this.speed *= Math.exp(-.14 * dt);
    this.speed = clamp(this.speed, 0, maxSpeed);
  }

  private getMaxSpeed(): number {
    const skin = CAR_SKINS[this.skinIndex] ?? CAR_SKINS[0];
    if (this.activePowerUp?.type === PowerUpType.NITRO_SURGE) return skin.boostSpeed * 1.1;
    if (this.activePowerUp?.type === PowerUpType.OVERDRIVE) return skin.boostSpeed;
    return skin.maxSpeed;
  }

  get baseMaxSpeed(): number {
    return (CAR_SKINS[this.skinIndex] ?? CAR_SKINS[0]).maxSpeed;
  }

  private updateSteering(inp: InputState, dt: number): void {
    const steerInput = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
    const speedFraction = this.speedFraction;

    const drifting = this.isDrifting || this.driftState === 'entering';
    const grip = [1, .78, 1.12, .88, 1.25][this.skinIndex] ?? 1;
    const response = drifting ? 5 : (inp.brake ? 20 : 15) * grip;
    const turn = drifting ? STEER_DRIFT_FORCE * .66 : STEER_FORCE * (.82 + .18 * grip);
    const force = this.currentCurve * speedFraction ** 2 * ROAD_CURVE_PUSH * .22;
    const target = steerInput * turn * Math.min(1, this.speed / 700) - force;
    this.lateralVel = lerp(this.lateralVel, target, 1 - Math.exp(-response * dt));
    this.lateralPos += this.lateralVel * dt;
    if (Math.abs(this.lateralPos) > .94) {
      this.lateralPos = Math.sign(this.lateralPos) * .94;
      this.lateralVel *= -.28;
      this.speed *= Math.exp(-1.35 * dt);
    }
  }

  private updateDrift(inp: InputState, dt: number): void {
    const speedFraction = this.speedFraction;
    const steerInput = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
    // CHANGE: can initiate drift at lower speed threshold
    const canDrift = speedFraction >= MIN_DRIFT_SPEED * 0.85 && Math.abs(steerInput) > 0.1;

    this.driftJustEnded = false;

    switch (this.driftState) {
      case 'none':
        if (inp.drift && canDrift) {
          this.driftState = 'entering';
          this.driftAccum = 0;
          this.eventTarget.emit('playerDriftStart');
        }
        break;

      case 'entering':
        this.driftAccum += dt;
        if (this.driftAccum > 0.12) {  // Slightly faster to enter full drift
          this.driftState = 'drifting';
        }
        if (!inp.drift || !canDrift) {
          this.driftState = 'exiting';
        }
        break;

      case 'drifting':
        this.driftAccum += dt;
        if (!inp.drift || speedFraction < .18) {
          this.driftState = 'exiting';
        }
        break;

      case 'exiting':
        if (this.driftAccum > 0) {
          this.eventTarget.emit('playerDriftEnd', { duration: this.driftAccum });
          this.driftJustEnded = true;
        }
        this.driftAccum = 0;
        this.driftState = 'none';
        break;
    }

    // CHANGE: stronger lean — more visual drama during drift
    const targetLean = this.driftState === 'drifting'
      ? (this.lateralVel > 0 ? -DRIFT_LEAN_MAX : DRIFT_LEAN_MAX) * 2.0   // was 1.5
      : this.lateralVel * DRIFT_LEAN_MAX * 2.5;                           // was 2

    this.driftAngle = lerp(this.driftAngle, targetLean, dt * 10);  // Faster lean response
  }

  private updateCamera(dt: number): void {
    this.cameraZ += this.speed * dt;
  }

  private updateInvincibility(dt: number): void {
    if (this.invincible) {
      this.invincibleTimer -= dt;
      if (this.invincibleTimer <= 0) {
        this.invincible = false;
        this.invincibleTimer = 0;
      }
    }
  }

  private updateNearMissCooldown(dt: number): void {
    if (this.nearMissCooldown > 0) {
      this.nearMissCooldown -= dt;
    }
  }

  private applyOffRoadPenalty(dt: number): void {
    // Only apply true off-road drag when fully beyond the outer neon rumble barrier (> 1.12)
    if (Math.abs(this.lateralPos) > 1.12) {
      // Smooth arcade deceleration rather than abrupt speed halting
      const offRoadMax = this.baseMaxSpeed * 0.75;
      if (this.speed > offRoadMax) {
        this.speed = lerp(this.speed, offRoadMax, dt * 3.5);
      }
      // Gentle guide back toward asphalt
      this.lateralPos += -Math.sign(this.lateralPos) * 0.35 * dt;
    }
  }

  private updatePowerUp(dt: number): void {
    if (!this.activePowerUp) return;
    this.activePowerUp.timeLeft -= dt;
    if (this.activePowerUp.timeLeft <= 0) {
      const expiredType = this.activePowerUp.type;
      this.deactivatePowerUp();
      this.eventTarget.emit('powerUpExpire', { type: expiredType });
    }
  }

  private updateCrash(dt: number): void {
    this.crashTimer -= dt;
    this.speed = lerp(this.speed, 0, dt * 8);  // Faster stop on crash
    if (this.crashTimer <= 0) {
      this.eventTarget.emit('playerCrashComplete');
    }
  }

  activateNitro(): void {
    if (this.crashed) return;
    this.activatePowerUp(PowerUpType.NITRO_SURGE, 3.5);
    this.setInvincible(1.5);
    this.eventTarget.emit('boostStart', { type: 'nitro' });
  }

  activatePowerUp(type: PowerUpType, duration: number): void {
    this.activePowerUp = { type, timeLeft: duration, maxTime: duration };
    switch (type) {
      case PowerUpType.SHIELD:
        this.shieldActive = true;
        this.activePowerUp = { type, timeLeft: 999, maxTime: 999 };
        break;
      case PowerUpType.OVERDRIVE:
        this.setInvincible(duration);
        this.eventTarget.emit('boostStart', { type: 'overdrive' });
        break;
      case PowerUpType.SCORE_MULTIPLIER:
        this.scoreMultBonus = Math.min(this.scoreMultBonus * 2, 8);
        break;
    }
  }

  deactivatePowerUp(): void {
    if (!this.activePowerUp) return;
    const type = this.activePowerUp.type;
    switch (type) {
      case PowerUpType.SCORE_MULTIPLIER:
        this.scoreMultBonus = Math.max(1, this.scoreMultBonus / 2);
        break;
      case PowerUpType.OVERDRIVE:
        this.eventTarget.emit('boostEnd');
        break;
      case PowerUpType.NITRO_SURGE:
        this.eventTarget.emit('boostEnd');
        break;
    }
    this.activePowerUp = null;
  }

  triggerCrash(fromBarrier = false): void {
    if (this.crashed) return;
    if (this.invincible) return;
    if (this.shieldActive) {
      this.shieldActive = false;
      this.activePowerUp = null;
      this.setInvincible(2);
      return;
    }
    if (this.activePowerUp?.type === PowerUpType.OVERDRIVE) return;
    if (this.activePowerUp?.type === PowerUpType.NITRO_SURGE) return;

    this.crashed = true;
    this.crashTimer = 0.5;  // CHANGE: faster — 0.5s then game over screen
    this.driftState = 'none';
    this.driftAccum = 0;
    this.eventTarget.emit('playerCrash', { pos: this.lateralPos });
  }

  setInvincible(duration: number): void {
    this.invincible = true;
    this.invincibleTimer = Math.max(this.invincibleTimer, duration);
  }

  activateShield(): void {
    this.shieldActive = true;
  }

  reset(): void {
    this.speed = 0;
    this.lateralPos = 0;
    this.lateralVel = 0;
    this.cameraZ = 0;
    this.driftState = 'none';
    this.driftAngle = 0;
    this.driftAccum = 0;
    this.driftJustEnded = false;
    this.crashed = false;
    this.crashTimer = 0;
    this.invincible = false;
    this.invincibleTimer = 0;
    this.activePowerUp = null;
    this.shieldActive = false;
    this.scoreMultBonus = 1;

    this.nearMissCooldown = 0;
    this.nitroCooldown = 0;
  }

  get speedFraction(): number {
    return this.speed / this.baseMaxSpeed;
  }

  get isDrifting(): boolean {
    return this.driftState === 'drifting';
  }

  get isOnRoad(): boolean {
    return Math.abs(this.lateralPos) <= 1.0;
  }

  get isBoostActive(): boolean {
    return this.activePowerUp?.type === PowerUpType.NITRO_SURGE
      || this.activePowerUp?.type === PowerUpType.OVERDRIVE;
  }
}
