// 第一人称玩家控制器：移动、姿态、镜头、生命与治疗
import * as THREE from '../vendor/three.module.min.js';
import { PLAYER, MAP, clamp, lerp, damp } from './config.js';

const ARMOR_REDUCTION = [0, 0.15, 0.25, 0.35];

export class Player {
  constructor(camera, world, audio) {
    this.camera = camera;
    this.world = world;
    this.audio = audio;
    this.pos = new THREE.Vector3();
    this.eyePos = new THREE.Vector3();
    this.vel = new THREE.Vector2();
    this.reset();
  }

  reset() {
    this.pos.set(MAP.spawn.x, 0, MAP.spawn.z);
    this.yaw = MAP.spawn.yaw;
    this.pitch = 0;
    this.recoilPitch = 0;
    this.recoilYaw = 0;
    this.vy = 0;
    this.feetY = 0;
    this.grounded = true;
    this.posture = 'stand';
    this.eyeCurrent = PLAYER.eyeStand;
    this.vel.set(0, 0);
    this.sprinting = false;
    this.moveFactor = 0;
    this.bobTime = 0;
    this.stepTimer = 0;
    this.jumpQueued = false;
    this.alive = true;
    this.health = PLAYER.maxHealth;
    this.boost = 0;
    this.armor = 0;
    this.healState = { active: false, kind: null, timer: 0, duration: 1 };
    this.adsTarget = 0;
    this.adsFov = 50;
    this.adsAmount = 0;
    this.roll = 0;
    this.stats = { kills: 0, damageDealt: 0, damageTaken: 0, shotsFired: 0, shotsHit: 0, headshots: 0, zoneDamage: 0 };
    this.camera.fov = PLAYER.baseFov;
    this.camera.updateProjectionMatrix();
    this.camera.rotation.set(0, this.yaw, 0, 'YXZ');
  }

  get postureEye() {
    return this.posture === 'crouch' ? PLAYER.eyeCrouch : this.posture === 'prone' ? PLAYER.eyeProne : PLAYER.eyeStand;
  }

  get colliderHeight() {
    return this.posture === 'crouch' ? 1.16 : this.posture === 'prone' ? 0.66 : 1.72;
  }

  get stanceLabel() {
    return this.posture === 'crouch' ? '蹲下' : this.posture === 'prone' ? '卧倒' : '站立';
  }

  onMouseMove(dx, dy) {
    if (!this.alive) return;
    const zoomScale = lerp(1, Math.max(0.28, this.camera.fov / PLAYER.baseFov), 0.85);
    const s = PLAYER.sens * zoomScale;
    this.yaw -= dx * s;
    this.pitch = clamp(this.pitch - dy * s, -1.46, 1.46);
  }

  addRecoil(v, h) {
    this.recoilPitch = clamp(this.recoilPitch + v, -0.2, 0.55);
    this.recoilYaw = clamp(this.recoilYaw + h, -0.35, 0.35);
  }

  jump() {
    this.jumpQueued = true;
  }

  toggleCrouch() {
    if (this.posture === 'stand') this.posture = 'crouch';
    else this.posture = 'stand';
  }

  toggleProne() {
    if (this.posture === 'prone') this.posture = 'stand';
    else this.posture = 'prone';
  }

  cancelHeal() {
    if (this.healState.active) {
      this.healState.active = false;
      this.healState.kind = null;
      return true;
    }
    return false;
  }

  startHeal(kind) {
    if (!this.alive || this.healState.active) return 'busy';
    if (kind === 'medkit' && this.health >= PLAYER.maxHealth) return 'full';
    if (kind === 'energy' && this.boost >= PLAYER.maxBoost) return 'full';
    this.healState.active = true;
    this.healState.kind = kind;
    this.healState.timer = 0;
    this.healState.duration = kind === 'medkit' ? 4.0 : 3.0;
    this.audio.healUse();
    return 'ok';
  }

  takeDamage(amount, opts = {}) {
    if (!this.alive) return { died: false, actual: 0 };
    let actual = amount;
    if (opts.zone) {
      this.stats.zoneDamage += amount;
    } else {
      actual = amount * (1 - ARMOR_REDUCTION[this.armor] || 1);
      this.stats.damageTaken += actual;
    }
    this.health -= actual;
    if (this.health <= 0) {
      this.health = 0;
      this.alive = false;
      return { died: true, actual };
    }
    return { died: false, actual };
  }

  update(dt, input) {
    if (!this.alive) return;
    const hs = this.healState;

    // 治疗进度
    if (hs.active) {
      hs.timer += dt;
      if (hs.timer >= hs.duration) {
        if (hs.kind === 'medkit') this.health = Math.min(PLAYER.maxHealth, this.health + 60);
        else this.boost = Math.min(PLAYER.maxBoost, this.boost + 40);
        hs.active = false;
        hs.kind = null;
        this.audio.pickup(1);
      }
    }
    // 能量饮料持续恢复
    if (this.boost > 0) {
      this.boost = Math.max(0, this.boost - 1.1 * dt);
      if (this.health > 0 && this.health < 75) this.health = Math.min(75, this.health + 1.1 * dt);
    }

    // 跳跃 / 起身
    if (this.jumpQueued) {
      this.jumpQueued = false;
      if (this.posture !== 'stand') {
        this.posture = 'stand';
      } else if (this.grounded) {
        this.vy = PLAYER.jumpVel;
        this.grounded = false;
      }
    }
    if (!this.grounded) {
      this.vy -= PLAYER.gravity * dt;
      this.feetY += this.vy * dt;
      if (this.feetY <= 0) {
        this.feetY = 0;
        this.vy = 0;
        this.grounded = true;
        this.audio.land();
      }
    }

    // 移动方向
    const fwd = (input.forward ? 1 : 0) - (input.back ? 1 : 0);
    const strafe = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    const rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
    let wx = fx * fwd + rx * strafe;
    let wz = fz * fwd + rz * strafe;
    const wl = Math.hypot(wx, wz);
    if (wl > 1) { wx /= wl; wz /= wl; }

    this.sprinting = !!(input.sprint && fwd > 0 && this.posture === 'stand' && !input.ads && !hs.active && this.grounded);

    let speed;
    if (this.posture === 'crouch') speed = PLAYER.crouchSpeed;
    else if (this.posture === 'prone') speed = PLAYER.proneSpeed;
    else speed = this.sprinting ? PLAYER.sprintSpeed : PLAYER.walkSpeed;
    speed *= 1 + this.boost * 0.0005;
    if (input.ads) speed *= this.posture === 'stand' ? 0.62 : 0.8;
    if (hs.active) speed *= 0.55;

    this.vel.x = damp(this.vel.x, wx * speed, PLAYER.accel, dt);
    this.vel.y = damp(this.vel.y, wz * speed, PLAYER.accel, dt);
    const dx = this.vel.x * dt, dz = this.vel.y * dt;
    if (Math.abs(dx) + Math.abs(dz) > 1e-6) {
      this.world.moveCircle(this.pos, dx, dz, PLAYER.radius);
    }

    const curSpeed = Math.hypot(this.vel.x, this.vel.y);
    this.moveFactor = damp(this.moveFactor, this.grounded ? Math.min(1, curSpeed / PLAYER.walkSpeed) : 0, 10, dt);

    // 镜头高度与步伐晃动
    this.eyeCurrent = damp(this.eyeCurrent, this.postureEye, 13, dt);
    this.bobTime += dt * (this.sprinting ? 12.5 : 9.2) * (0.35 + Math.min(1.2, curSpeed / PLAYER.walkSpeed));
    const adsCalm = 1 - this.adsAmount * 0.78;
    const bobY = Math.abs(Math.sin(this.bobTime)) * 0.034 * this.moveFactor * (this.sprinting ? 1.55 : 1) * adsCalm;
    const bobRoll = Math.sin(this.bobTime) * 0.0075 * this.moveFactor * (this.sprinting ? 1.4 : 1) * adsCalm;
    const strafeRoll = -strafe * 0.012 * (1 - this.adsAmount * 0.6);
    this.roll = damp(this.roll, bobRoll + strafeRoll, 10, dt);

    // 脚步声
    if (this.grounded && curSpeed > 1.2) {
      this.stepTimer -= dt * (this.sprinting ? 1.45 : 1) * Math.max(0.6, curSpeed / PLAYER.walkSpeed);
      if (this.stepTimer <= 0) {
        this.stepTimer = this.posture === 'prone' ? 0.72 : this.posture === 'crouch' ? 0.58 : 0.47;
        this.audio.footstep(this.sprinting);
      }
    } else {
      this.stepTimer = Math.min(this.stepTimer, 0.12);
    }

    // 后坐力回复
    this.recoilPitch = damp(this.recoilPitch, 0, 7.2, dt);
    this.recoilYaw = damp(this.recoilYaw, 0, 7.2, dt);

    // 开镜视野
    this.adsAmount = damp(this.adsAmount, this.adsTarget, 15, dt);
    const baseFov = PLAYER.baseFov + (this.sprinting ? 6.5 : 0);
    const targetFov = lerp(baseFov, this.adsFov, this.adsAmount);
    if (Math.abs(this.camera.fov - targetFov) > 0.01) {
      this.camera.fov = damp(this.camera.fov, targetFov, 14, dt);
      this.camera.updateProjectionMatrix();
    }

    // 更新相机
    const eyeY = this.feetY + this.eyeCurrent + bobY;
    this.eyePos.set(this.pos.x, eyeY, this.pos.z);
    this.camera.position.copy(this.eyePos);
    this.camera.rotation.set(this.pitch + this.recoilPitch, this.yaw + this.recoilYaw, this.roll, 'YXZ');
  }
}
