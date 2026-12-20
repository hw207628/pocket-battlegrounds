// 武器系统：背包、开火、后坐力、换弹、切枪与第一人称视图模型
import * as THREE from '../vendor/three.module.min.js';
import { WEAPONS, PLAYER, clamp, lerp, damp, angleDelta } from './config.js';
import { raycastCombat, applySpread } from './combat.js';
import { buildViewmodel } from './viewmodels.js';

const VIEW = {
  m416: { hip: [0.25, -0.225, -0.68], ads: [0, -0.112, -0.52] },
  akm: { hip: [0.255, -0.23, -0.68], ads: [0, -0.11, -0.52] },
  ump45: { hip: [0.24, -0.22, -0.64], ads: [0, -0.105, -0.49] },
  s686: { hip: [0.25, -0.23, -0.66], ads: [0, -0.12, -0.52] },
  kar98k: { hip: [0.25, -0.23, -0.66], ads: [0, -0.12, -0.5] },
  p92: { hip: [0.22, -0.205, -0.55], ads: [0, -0.085, -0.46] },
};

const RESERVE_CAP = { '5.56': 240, '7.62': 180, '.45': 240, '9mm': 240, '12g': 60 };

export class WeaponSystem {
  constructor(ctx) {
    this.ctx = ctx;
    this.player = ctx.player;
    this.camera = ctx.camera;

    this.weaponScene = new THREE.Scene();
    this.weaponCamera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.01, 10);
    this.weaponScene.add(new THREE.AmbientLight(0xffffff, 1.9));
    const key = new THREE.DirectionalLight(0xfff1dc, 3.2);
    key.position.set(1.2, 2.0, 1.5);
    this.weaponScene.add(key);
    const rim = new THREE.DirectionalLight(0x9fc2ff, 1.5);
    rim.position.set(-1.5, 0.6, -0.8);
    this.weaponScene.add(rim);
    const fill = new THREE.DirectionalLight(0xffe4bd, 1.2);
    fill.position.set(-0.4, 0.4, 2.0);
    this.weaponScene.add(fill);

    this.mats = {
      metal: new THREE.MeshStandardMaterial({ color: 0x4e5861, roughness: 0.5, metalness: 0.32 }),
      metalLight: new THREE.MeshStandardMaterial({ color: 0x7d8891, roughness: 0.42, metalness: 0.38 }),
      polymer: new THREE.MeshStandardMaterial({ color: 0x444d55, roughness: 0.78, metalness: 0.08 }),
      wood: new THREE.MeshStandardMaterial({ color: 0xa36b3b, roughness: 0.64, metalness: 0.04 }),
      sight: new THREE.MeshStandardMaterial({ color: 0x1a1a1a, emissive: 0xff3b30, emissiveIntensity: 1.6, roughness: 0.4 }),
    };
    this.root = new THREE.Group();
    this.weaponScene.add(this.root);
    this.models = new Map();
    this.currentModel = null;
    this._dir = new THREE.Vector3();
    this._right = new THREE.Vector3();
    this._up = new THREE.Vector3();
    this.resetLoadout();
  }

  resetLoadout() {
    this.inventory = {
      primary: [{ defId: 'm416', mag: WEAPONS.m416.mag }, null],
      sidearm: { defId: 'p92', mag: WEAPONS.p92.mag },
    };
    this.reserve = { '5.56': 120, '7.62': 0, '.45': 0, '9mm': 60, '12g': 0 };
    this.consumables = { medkit: 1, energy: 0 };
    this.slotIndex = 0;
    this.lastSlot = 2;
    this.reloading = null;
    this.switching = null;
    this.raiseAnim = 0;
    this.fireCooldown = 0;
    this.emptyTimer = 0;
    this.bloom = 0;
    this.kick = 0;
    this.kickYaw = 0;
    this.flashTimer = 0;
    this.flashRand = 0;
    this.flashScale = 0.28;
    this.triggerHeld = false;
    this.adsHeld = false;
    this.sprintAmount = 0;
    this.swayX = 0;
    this.swayY = 0;
    this.bobT = 0;
    this.prevYaw = this.player.yaw;
    this.prevPitch = this.player.pitch;
    this.setActiveModel();
    this.root.visible = true;
    this.root.position.set(0.25, -0.225, -0.68);
    this.root.rotation.set(0.015, -0.06, 0.02);
  }

  getInstance(slot) {
    if (slot === 2) return this.inventory.sidearm;
    return this.inventory.primary[slot] || null;
  }

  get currentInstance() {
    return this.getInstance(this.slotIndex);
  }

  get def() {
    const inst = this.currentInstance;
    return inst ? WEAPONS[inst.defId] : null;
  }

  ensureModel(defId) {
    if (!this.models.has(defId)) {
      const model = buildViewmodel(defId, this.mats);
      model.group.visible = false;
      this.root.add(model.group);
      this.models.set(defId, model);
    }
    return this.models.get(defId);
  }

  setActiveModel() {
    const inst = this.currentInstance;
    if (!inst) return;
    for (const m of this.models.values()) m.group.visible = false;
    const model = this.ensureModel(inst.defId);
    model.group.visible = true;
    model.flash.visible = false;
    this.currentModel = model;
    this.flashTimer = 0;
    const def = this.def;
    if (def) this.player.adsFov = def.adsFov;
  }

  equipReplacement() {
    this.reloading = null;
    this.switching = null;
    this.triggerHeld = false;
    this.emptyTimer = 0;
    this.bloom = 0;
    this.raiseAnim = 0.22;
    this.setActiveModel();
  }

  // ================= 操作接口 =================
  setAds(down) {
    this.adsHeld = down;
  }

  onTriggerDown() {
    if (!this.player.alive) return;
    this.triggerHeld = true;
    this.tryFire();
  }

  onTriggerUp() {
    this.triggerHeld = false;
  }

  reload() {
    if (this.reloading || this.switching || !this.player.alive) return;
    const inst = this.currentInstance, def = this.def;
    if (!inst || !def) return;
    if (inst.mag >= def.mag) return;
    if ((this.reserve[def.ammo] || 0) <= 0) return;
    this.player.cancelHeal();
    this.reloading = { timer: 0, duration: def.reload };
    this.ctx.audio.reloadStart();
  }

  startReload() {
    this.reload();
  }

  switchSlot(slot) {
    if (!this.player.alive || this.switching) return;
    if (slot === this.slotIndex) return;
    if (!this.getInstance(slot)) return;
    this.player.cancelHeal();
    this.reloading = null;
    this.triggerHeld = false;
    this.ctx.audio.switchWeapon();
    this.switching = { phase: 'down', timer: 0, duration: 0.16, targetSlot: slot };
  }

  switchToLast() {
    if (this.switching) return;
    let target = this.lastSlot;
    if (target === this.slotIndex || !this.getInstance(target)) {
      for (const s of [0, 1, 2]) {
        if (s !== this.slotIndex && this.getInstance(s)) { target = s; break; }
      }
    }
    if (target !== this.slotIndex) this.switchSlot(target);
  }

  cycleWeapon(dir) {
    if (this.switching) return;
    for (let k = 1; k <= 3; k++) {
      const s = (this.slotIndex + dir * k + 3) % 3;
      if (s !== this.slotIndex && this.getInstance(s)) { this.switchSlot(s); return; }
    }
  }

  // ================= 拾取 =================
  pickupWeapon(defId, mag = null) {
    const def = WEAPONS[defId];
    if (!def) return { ok: false, dropped: null };
    const inst = { defId, mag: mag === null || mag === undefined ? def.mag : clamp(mag, 0, def.mag) };
    if (def.slot === 'sidearm') {
      const old = this.inventory.sidearm;
      this.inventory.sidearm = inst;
      if (this.slotIndex === 2) this.equipReplacement();
      return { ok: true, dropped: old };
    }
    const emptyIdx = this.inventory.primary.findIndex((x) => !x);
    if (emptyIdx !== -1) {
      this.inventory.primary[emptyIdx] = inst;
      if (this.slotIndex === emptyIdx) this.equipReplacement();
      return { ok: true, dropped: null };
    }
    const idx = this.slotIndex < 2 ? this.slotIndex : 0;
    const old = this.inventory.primary[idx];
    this.inventory.primary[idx] = inst;
    if (this.slotIndex === idx) this.equipReplacement();
    return { ok: true, dropped: old };
  }

  pickupAmmo(type, amount) {
    const cap = RESERVE_CAP[type] || 200;
    const cur = this.reserve[type] || 0;
    const add = Math.max(0, Math.min(amount, cap - cur));
    this.reserve[type] = cur + add;
    return add;
  }

  pickupConsumable(kind) {
    const cur = this.consumables[kind] || 0;
    if (cur >= 5) return false;
    this.consumables[kind] = cur + 1;
    return true;
  }

  useConsumable(kind) {
    const cur = this.consumables[kind] || 0;
    if (cur <= 0) return 'none';
    const res = this.player.startHeal(kind);
    if (res === 'ok') this.consumables[kind] = cur - 1;
    return res;
  }

  // ================= 射击 =================
  getSpread(def = this.def) {
    const p = this.player;
    let s = lerp(def.spreadHip, def.spreadAds, p.adsAmount);
    const speed = Math.hypot(p.vel.x, p.vel.y);
    s += def.spreadMove * clamp(speed / PLAYER.walkSpeed, 0, 1.35) * (1 - p.adsAmount * 0.5);
    if (p.posture === 'crouch') s *= 0.82;
    else if (p.posture === 'prone') s *= 0.68;
    if (!p.grounded) s *= 1.9;
    s += this.bloom;
    return s;
  }

  getMuzzleWorld(camDir) {
    const cam = this.camera;
    this._right.set(1, 0, 0).applyQuaternion(cam.quaternion);
    this._up.set(0, 1, 0).applyQuaternion(cam.quaternion);
    const a = this.player.adsAmount;
    return new THREE.Vector3().copy(cam.position)
      .addScaledVector(camDir, lerp(0.86, 0.96, a))
      .addScaledVector(this._right, lerp(0.17, 0.02, a))
      .addScaledVector(this._up, lerp(-0.13, -0.07, a));
  }

  tryFire() {
    const p = this.player;
    if (!p.alive || this.switching || this.reloading) return false;
    if (this.fireCooldown > 0) return false;
    const inst = this.currentInstance, def = this.def;
    if (!inst || !def) return false;
    if (inst.mag <= 0) {
      this.ctx.audio.dryFire();
      this.fireCooldown = 0.2;
      this.emptyTimer = 0.28;
      return false;
    }

    this.fireCooldown = 60 / def.rpm;
    inst.mag--;
    p.cancelHeal();
    p.stats.shotsFired++;
    this.ctx.audio.shoot(def.id, 0);

    const postureK = p.posture === 'prone' ? 0.68 : p.posture === 'crouch' ? 0.84 : 1;
    const adsK = lerp(1, 0.86, p.adsAmount);
    const v = def.recoilV * postureK * adsK;
    p.addRecoil(v, (Math.random() * 2 - 1) * def.recoilH + (Math.random() - 0.4) * def.recoilH * 0.5);
    this.kick += v * 7 + 0.012;
    this.kickYaw += (Math.random() * 2 - 1) * def.recoilH * 4;
    this.bloom = Math.min(def.spreadMax, this.bloom + def.spreadPerShot);
    this.flashTimer = 0.055;
    this.flashRand = Math.random() * 6.28;
    this.flashScale = (def.category === 'SR' || def.category === 'SG' ? 0.42 : 0.3) * (0.8 + Math.random() * 0.4);

    const origin = this.camera.position.clone();
    const camDir = this.camera.getWorldDirection(this._dir).clone();
    const spread = this.getSpread(def);
    const muzzleWorld = this.getMuzzleWorld(camDir);
    this.ctx.effects.muzzleFlash(muzzleWorld);

    let hitAny = false;
    for (let i = 0; i < def.pellets; i++) {
      const dir = applySpread(camDir, spread);
      const hit = raycastCombat(origin, dir, def.range, {
        world: this.ctx.world, bots: this.ctx.bots, player: null, includePlayer: false,
      });
      let end;
      if (hit) {
        end = hit.point;
        if (hit.type === 'bot') {
          hitAny = true;
          let fall = 1;
          if (hit.t > def.falloffStart) {
            fall = Math.max(def.minDamageFactor, 1 - ((hit.t - def.falloffStart) / (def.falloffEnd - def.falloffStart)) * (1 - def.minDamageFactor));
          }
          const dmg = def.damage * fall * (hit.headshot ? def.headMult : 1);
          this.ctx.effects.impact(hit.point, new THREE.Vector3(-dir.x, -dir.y, -dir.z), 'blood');
          this.ctx.onBotHit(hit.bot, dmg, { headshot: hit.headshot, weapon: def, point: hit.point, dir, byPlayer: true });
        } else {
          this.ctx.effects.impact(hit.point, hit.normal, hit.kind);
        }
      } else {
        end = origin.clone().addScaledVector(dir, Math.min(def.range, 240));
      }
      if (def.pellets === 1 || i < 4) {
        this.ctx.effects.spawnTracer(muzzleWorld, end, 0xffd27a, 0.032);
      }
    }
    if (hitAny) p.stats.shotsHit++;
    if (inst.mag <= 0) this.emptyTimer = 0;
    return true;
  }

  // ================= 每帧更新 =================
  update(dt) {
    const p = this.player;
    const inst = this.currentInstance;
    if (!inst || !p.alive) return;
    const def = this.def;

    this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    this.flashTimer = Math.max(0, this.flashTimer - dt);
    this.raiseAnim = Math.max(0, this.raiseAnim - dt);
    this.bloom = damp(this.bloom, 0, 6.5, dt);
    this.kick = damp(this.kick, 0, 15, dt);
    this.kickYaw = damp(this.kickYaw, 0, 15, dt);

    // 切枪状态机
    if (this.switching) {
      const sw = this.switching;
      sw.timer += dt;
      if (sw.phase === 'down' && sw.timer >= sw.duration) {
        this.lastSlot = this.slotIndex;
        this.slotIndex = sw.targetSlot;
        this.setActiveModel();
        sw.phase = 'up';
        sw.timer = 0;
        sw.duration = 0.2;
      } else if (sw.phase === 'up' && sw.timer >= sw.duration) {
        this.switching = null;
      }
    }

    // 换弹
    if (this.reloading) {
      const r = this.reloading;
      r.timer += dt;
      if (r.timer >= r.duration) {
        const need = def.mag - inst.mag;
        const take = Math.min(need, this.reserve[def.ammo] || 0);
        inst.mag += take;
        this.reserve[def.ammo] -= take;
        this.reloading = null;
        this.ctx.audio.reloadEnd();
      }
    }

    // 打空自动换弹
    if (inst.mag <= 0 && !this.reloading && !this.switching && (this.reserve[def.ammo] || 0) > 0) {
      this.emptyTimer += dt;
      if (this.emptyTimer > 0.3) {
        this.emptyTimer = 0;
        this.reload();
      }
    } else if (inst.mag > 0) {
      this.emptyTimer = 0;
    }

    // 开镜
    const canAds = this.adsHeld && !this.reloading && !this.switching;
    p.adsTarget = canAds ? 1 : 0;
    p.adsFov = def.adsFov;

    // 全自动连发
    if (this.triggerHeld && def.auto && !this.switching && !this.reloading) this.tryFire();

    this.updateViewmodel(dt);
  }

  updateViewmodel(dt) {
    const p = this.player, def = this.def, model = this.currentModel;
    if (!model || !def) return;
    this.bobT += dt * (p.sprinting ? 12.5 : 8.5) * (0.4 + p.moveFactor);

    const dyaw = angleDelta(this.prevYaw, p.yaw);
    const dpitch = p.pitch - this.prevPitch;
    this.prevYaw = p.yaw;
    this.prevPitch = p.pitch;
    this.swayX = damp(this.swayX, clamp(dyaw * 0.85, -0.04, 0.04), 10, dt);
    this.swayY = damp(this.swayY, clamp(dpitch * 0.85, -0.035, 0.035), 10, dt);

    const view = VIEW[def.id] || VIEW.m416;
    const a = p.adsAmount;
    const hip = view.hip, ads = view.ads;
    let px = lerp(hip[0], ads[0], a) - this.swayX * (1 - a * 0.72);
    let py = lerp(hip[1], ads[1], a) + this.swayY * (1 - a * 0.72);
    let pz = lerp(hip[2], ads[2], a);

    const bobAmp = (1 - a * 0.84) * p.moveFactor;
    px += Math.sin(this.bobT) * 0.0085 * bobAmp;
    py += Math.abs(Math.cos(this.bobT)) * 0.011 * bobAmp;

    this.sprintAmount = damp(this.sprintAmount, p.sprinting ? 1 : 0, 9, dt);
    px -= 0.035 * this.sprintAmount;
    py -= 0.028 * this.sprintAmount;

    pz += this.kick * 0.85;
    py += this.kick * 0.22;

    let reloadDip = 0;
    if (this.reloading) {
      const r = clamp(this.reloading.timer / this.reloading.duration, 0, 1);
      reloadDip = Math.pow(Math.sin(Math.min(1, r * 1.04) * Math.PI), 0.7);
    }
    let lower = 0;
    if (this.switching) {
      lower = this.switching.phase === 'down'
        ? clamp(this.switching.timer / this.switching.duration, 0, 1)
        : 1 - clamp(this.switching.timer / this.switching.duration, 0, 1);
    } else if (this.raiseAnim > 0) {
      lower = clamp(this.raiseAnim / 0.22, 0, 1);
    }
    lower = Math.max(lower, reloadDip * 0.82);
    py -= lower * 0.3;
    pz += lower * 0.06;

    this.root.position.set(px, py, pz);
    this.root.rotation.set(
      lerp(0.015, 0, a) + this.kick * 1.5 - lower * 0.55 - reloadDip * 0.35 - this.sprintAmount * 0.12,
      lerp(-0.06, 0, a) + this.kickYaw + this.sprintAmount * 0.36 - this.swayX * 1.25,
      lerp(0.02, 0, a) + reloadDip * 0.4 + this.sprintAmount * 0.12
    );

    if (model.flash) {
      const f = model.flash;
      if (this.flashTimer > 0) {
        f.visible = true;
        f.material.rotation = this.flashRand;
        const s = this.flashScale;
        f.scale.set(s, s, 1);
      } else {
        f.visible = false;
      }
    }

    const scoped = def.scope && a > 0.62;
    this.root.visible = !scoped;
  }

  isScoped() {
    return !!(this.def && this.def.scope && this.player.adsAmount > 0.62 && !this.switching && !this.reloading && this.player.alive);
  }

  resize(aspect) {
    this.weaponCamera.aspect = aspect;
    this.weaponCamera.updateProjectionMatrix();
  }
}
