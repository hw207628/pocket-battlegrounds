// AI 对手：低多边形士兵、寻路避障、索敌、点射与互相交火
import * as THREE from '../vendor/three.module.min.js';
import {
  BOT_NAMES, BOT_SHIRTS, BOT_PANTS, BOT_HELMETS, clamp, damp, dampAngle, choice, rand,
} from './config.js';
import { raycastCombat, applySpread } from './combat.js';

const BOT_GUNS = [
  ['m416', 'M416'], ['m416', 'M416'], ['akm', 'AKM'], ['ump45', 'UMP45'],
  ['kar98k', 'Kar98k'], ['s686', 'S686'], ['p92', 'P92'], ['akm', 'AKM'],
];

export class BotManager {
  constructor(ctx) {
    this.ctx = ctx;
    this.bots = [];
    this.matCache = new Map();
    this.tmp = new THREE.Vector3();
    this.reset();
  }

  mat(color, opts = {}) {
    const key = color + '|' + JSON.stringify(opts);
    if (!this.matCache.has(key)) {
      this.matCache.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.86, metalness: 0.04, ...opts }));
    }
    return this.matCache.get(key);
  }

  reset() {
    for (const b of this.bots) b.dispose();
    this.bots = [];
    const names = [...BOT_NAMES];
    for (let i = names.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [names[i], names[j]] = [names[j], names[i]];
    }
    const spawns = this.ctx.world.botSpawns;
    const count = Math.min(this.ctx.world.botSpawns.length, 29);
    for (let i = 0; i < count; i++) {
      const sp = spawns[i % spawns.length];
      const ox = (Math.random() - 0.5) * 2.2, oz = (Math.random() - 0.5) * 2.2;
      const pos = { x: sp.x + ox, z: sp.z + oz };
      if (!this.ctx.world.isFree(pos.x, pos.z, 0.5)) { pos.x = sp.x; pos.z = sp.z; }
      this.bots.push(new Bot(this, i, names[i % names.length], pos));
    }
  }

  aliveCount() {
    let n = 0;
    for (const b of this.bots) if (b.alive) n++;
    return n;
  }

  update(dt) {
    for (const b of this.bots) b.update(dt);
  }

  retarget(bot) {
    const ctx = this.ctx;
    const p = ctx.player;
    const eye = this.tmp.set(bot.pos.x, 1.56, bot.pos.z);
    let best = null, bestIsPlayer = false, bestScore = Infinity;
    const consider = (ent, isPlayer) => {
      if (!ent.alive) return;
      const tx = ent.pos.x, tz = ent.pos.z;
      const dx = tx - bot.pos.x, dz = tz - bot.pos.z;
      const d = Math.hypot(dx, dz);
      if (d > (isPlayer ? 58 : 40)) return;
      const ty = isPlayer ? ent.feetY + ent.colliderHeight * 0.72 : 1.46;
      const target = this.tmp.clone().set(tx, ty, tz);
      if (ctx.world.lineBlocked(eye, target, 0.15)) return;
      const score = d * (isPlayer ? 0.62 : 1.25);
      if (score < bestScore) {
        bestScore = score; best = ent; bestIsPlayer = isPlayer;
      }
    };
    const grace = ctx.state && ctx.state.elapsed < 3.5;
    if (p.alive && !grace) consider(p, true);
    for (const b of this.bots) if (b !== bot) consider(b, false);

    if (best) {
      if (bot.target !== best) {
        bot.setTarget(best, bestIsPlayer);
        bot.reaction = 0.42 + Math.random() * 0.45;
      }
      bot.hasLOS = true;
      bot.lastKnown.set(best.pos.x, 0, best.pos.z);
      bot.targetLostTime = 0;
    } else {
      bot.hasLOS = false;
    }
  }

  shoot(bot) {
    const ctx = this.ctx;
    const p = ctx.player;
    const target = bot.target;
    if (!target) return;
    if (target === p && !p.alive) return;
    if (target !== p && !target.alive) return;
    const isPlayer = target === p;
    const eye = new THREE.Vector3(bot.pos.x, 1.55, bot.pos.z);
    const aim = isPlayer
      ? new THREE.Vector3(p.pos.x, p.feetY + p.colliderHeight * 0.62, p.pos.z)
      : new THREE.Vector3(target.pos.x, 1.1, target.pos.z);
    const dist = aim.distanceTo(eye);
    const dir = aim.sub(eye).normalize();

    let spread = 0.017 + dist * 0.00045;
    if (bot.moving) spread += 0.013;
    if (isPlayer) {
      const ps = Math.hypot(p.vel.x, p.vel.y);
      spread += Math.min(0.016, ps * 0.0022);
      if (p.posture === 'prone') spread += 0.004;
    } else {
      spread += 0.032;
    }
    if (ctx.zone && ctx.zone.isOutside(bot.pos.x, bot.pos.z)) spread += 0.012;

    const sdir = applySpread(dir, spread);
    const hit = raycastCombat(eye, sdir, 95, {
      world: ctx.world, bots: this, player: p, ignoreBot: bot,
      includePlayer: isPlayer, includeBots: !isPlayer,
    });
    const muzzle = bot.getMuzzleWorld();
    let end;
    if (hit) {
      end = hit.point;
      if (hit.type === 'player') {
        const dmg = 8 + Math.random() * 3.5;
        ctx.damagePlayer(dmg, bot, { dir: sdir, point: hit.point, weaponName: bot.weaponName, headshot: hit.headshot });
      } else if (hit.type === 'bot') {
        const dmg = 4 + Math.random() * 3.5;
        ctx.onBotHit(hit.bot, dmg, {
          headshot: hit.headshot, weapon: { name: bot.weaponName }, point: hit.point, dir: sdir,
          byPlayer: false, killer: bot,
        });
      } else {
        ctx.effects.impact(hit.point, hit.normal, hit.kind);
      }
    } else {
      end = eye.clone().addScaledVector(sdir, 95);
    }
    ctx.effects.spawnTracer(muzzle, end, 0xff9a5c, 0.03);
    ctx.effects.muzzleFlash(muzzle);
    const pd = Math.hypot(eye.x - p.pos.x, eye.z - p.pos.z);
    ctx.audio.shoot(bot.weaponId, pd);
  }
}

class Bot {
  constructor(mgr, id, name, pos) {
    this.mgr = mgr;
    this.id = id;
    this.name = name;
    this.pos = new THREE.Vector3(pos.x, 0, pos.z);
    this.spawn = { x: pos.x, z: pos.z };
    this.hp = 100;
    this.maxHp = 100;
    this.alive = true;
    this.yaw = Math.random() * Math.PI * 2;
    this.state = 'patrol';
    this.target = null;
    this.targetIsPlayer = false;
    this.hasLOS = false;
    this.targetLostTime = 0;
    this.lastKnown = new THREE.Vector3(pos.x, 0, pos.z);
    this.retargetTimer = Math.random() * 0.3;
    this.reaction = 0;
    this.shootCooldown = 0.5 + Math.random() * 1.4;
    this.burstLeft = 0;
    this.burstTimer = 0;
    this.patrolCenter = { x: pos.x, z: pos.z };
    this.patrolTarget = null;
    this.patrolWait = 0.5 + Math.random() * 2.5;
    this.strafeDir = Math.random() < 0.5 ? -1 : 1;
    this.strafeTimer = 0.8 + Math.random() * 1.5;
    this.moving = false;
    this.walkPhase = Math.random() * 6;
    this.showBar = 0;
    this.deathTimer = 0;
    this.deathRoll = 1;
    this.kills = 0;
    this.targetAcquireTime = 0;

    const gun = choice(BOT_GUNS);
    this.weaponId = gun[0];
    this.weaponName = gun[1];
    this.helmetLv = Math.random() < 0.72 ? 1 + Math.floor(Math.random() * 3) : 0;
    this.shirtColor = choice(BOT_SHIRTS);
    this.pantsColor = choice(BOT_PANTS);

    this.buildMesh();
  }

  buildMesh() {
    const mgr = this.mgr;
    const group = new THREE.Group();
    this.group = group;
    const skin = mgr.mat(0xc79a74, { roughness: 0.82 });
    const shirt = mgr.mat(this.shirtColor);
    const pants = mgr.mat(this.pantsColor);
    const dark = mgr.mat(0x1f2225, { roughness: 0.7 });
    const gear = mgr.mat(0x33382f, { roughness: 0.88 });
    const pack = mgr.mat(0x4c4233, { roughness: 0.92 });

    const addBox = (parent, w, h, d, x, y, z, mat, rx = 0, ry = 0, rz = 0) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z);
      m.rotation.set(rx, ry, rz);
      m.castShadow = true;
      parent.add(m);
      return m;
    };

    // 腿部（髋部枢轴）
    this.legL = new THREE.Group();
    this.legL.position.set(-0.13, 0.82, 0);
    group.add(this.legL);
    addBox(this.legL, 0.18, 0.8, 0.21, 0, -0.4, 0, pants);
    addBox(this.legL, 0.19, 0.16, 0.3, 0, -0.76, -0.04, dark);
    this.legR = new THREE.Group();
    this.legR.position.set(0.13, 0.82, 0);
    group.add(this.legR);
    addBox(this.legR, 0.18, 0.8, 0.21, 0, -0.4, 0, pants);
    addBox(this.legR, 0.19, 0.16, 0.3, 0, -0.76, -0.04, dark);

    // 躯干与装备
    this.body = new THREE.Group();
    group.add(this.body);
    addBox(this.body, 0.5, 0.64, 0.28, 0, 1.12, 0, shirt);
    addBox(this.body, 0.54, 0.44, 0.33, 0, 1.17, 0, gear);
    addBox(this.body, 0.38, 0.44, 0.2, 0, 1.15, 0.24, pack);
    addBox(this.body, 0.42, 0.08, 0.32, 0, 0.83, 0, dark);

    // 手臂
    const armL = new THREE.Group();
    armL.position.set(-0.31, 1.38, -0.02);
    armL.rotation.set(-1.12, 0.18, 0.18);
    this.body.add(armL);
    addBox(armL, 0.15, 0.52, 0.17, 0, -0.24, 0, shirt);
    addBox(armL, 0.13, 0.13, 0.15, 0, -0.53, 0, skin);
    const armR = new THREE.Group();
    armR.position.set(0.31, 1.38, -0.02);
    armR.rotation.set(-0.95, -0.12, -0.22);
    this.body.add(armR);
    addBox(armR, 0.15, 0.52, 0.17, 0, -0.24, 0, shirt);
    addBox(armR, 0.13, 0.13, 0.15, 0, -0.53, 0, skin);

    // 头部与头盔
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.155, 10, 8), skin);
    head.position.set(0, 1.62, 0);
    head.scale.set(1, 1.1, 1);
    head.castShadow = true;
    this.body.add(head);
    if (this.helmetLv > 0) {
      const helmMat = mgr.mat(BOT_HELMETS[this.helmetLv - 1], { roughness: 0.6, metalness: 0.25 });
      const helm = new THREE.Mesh(new THREE.SphereGeometry(0.185, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.62), helmMat);
      helm.position.set(0, 1.665, 0.005);
      helm.scale.set(1, 0.95, 1.08);
      helm.castShadow = true;
      this.body.add(helm);
    }

    // 步枪
    const gun = new THREE.Group();
    gun.position.set(0.22, 1.18, -0.28);
    this.body.add(gun);
    addBox(gun, 0.075, 0.1, 0.44, 0, 0, -0.16, dark);
    addBox(gun, 0.06, 0.17, 0.085, 0, -0.12, -0.1, dark, 0.15);
    addBox(gun, 0.065, 0.1, 0.22, 0, -0.01, 0.14, dark);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.36, 8), dark);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.02, -0.55);
    barrel.castShadow = true;
    gun.add(barrel);

    group.position.set(this.pos.x, 0, this.pos.z);
    group.rotation.y = this.yaw;
    mgr.ctx.scene.add(group);

    // 血条（独立于模型，始终面向相机）
    this.barGroup = new THREE.Group();
    const bgMat = new THREE.MeshBasicMaterial({ color: 0x14181b, transparent: true, opacity: 0.82, depthWrite: false, toneMapped: false });
    const bg = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.11), bgMat);
    this.barGroup.add(bg);
    this.barFillMat = new THREE.MeshBasicMaterial({ color: 0x7ddc6a, depthWrite: false, toneMapped: false });
    const fillGeo = new THREE.PlaneGeometry(0.86, 0.065);
    fillGeo.translate(0.43, 0, 0);
    this.barFill = new THREE.Mesh(fillGeo, this.barFillMat);
    this.barFill.position.set(-0.43, 0, 0.002);
    this.barGroup.add(this.barFill);
    this.barGroup.visible = false;
    this.barGroup.renderOrder = 20;
    mgr.ctx.scene.add(this.barGroup);
  }

  setTarget(ent, isPlayer) {
    this.target = ent;
    this.targetIsPlayer = isPlayer;
    this.targetLostTime = 0;
    this.burstLeft = 0;
    this.strafeTimer = Math.min(this.strafeTimer, 0.5);
  }

  getMuzzleWorld() {
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    return new THREE.Vector3(this.pos.x + 0.22 * c - 0.98 * s, 1.2, this.pos.z - 0.22 * s - 0.98 * c);
  }

  applyDamage(dmg) {
    if (!this.alive) return false;
    this.hp -= dmg;
    this.showBar = 4.5;
    if (this.hp <= 0) {
      this.hp = 0;
      this.alive = false;
      this.deathTimer = 0;
      this.deathRoll = Math.random() < 0.5 ? 1 : -1;
      this.barGroup.visible = false;
      this.burstLeft = 0;
      return true;
    }
    return false;
  }

  updateDeath(dt) {
    this.deathTimer += dt;
    const t = clamp(this.deathTimer / 0.5, 0, 1);
    const ease = 1 - Math.pow(1 - t, 3);
    this.group.rotation.x = this.deathRoll * (Math.PI / 2) * ease;
    this.group.position.y = 0.16 * ease;
    this.group.rotation.z = 0;
  }

  update(dt) {
    if (!this.alive) { this.updateDeath(dt); return; }
    const mgr = this.mgr;
    const ctx = mgr.ctx;
    const p = ctx.player;
    const world = ctx.world;
    const zone = ctx.zone;

    this.showBar = Math.max(0, this.showBar - dt);
    this.retargetTimer -= dt;
    if (this.retargetTimer <= 0) {
      this.retargetTimer = 0.22 + Math.random() * 0.12;
      mgr.retarget(this);
    }

    if (this.target && ((this.target === p && !p.alive) || (this.target !== p && !this.target.alive))) {
      this.target = null;
      this.hasLOS = false;
      this.burstLeft = 0;
    }
    if (this.target && !this.hasLOS) {
      this.targetLostTime += dt;
      if (this.targetLostTime > 6) {
        this.target = null;
        this.burstLeft = 0;
      }
    }

    const outsideBlue = zone.isOutside(this.pos.x, this.pos.z);
    const nextZone = zone.next;
    const outsideNext = nextZone ? Math.hypot(this.pos.x - nextZone.x, this.pos.z - nextZone.z) > nextZone.r - 1.5 : false;
    const rotatingEarly = !outsideBlue && outsideNext && zone.stage === 'waiting' && zone.timer < 24;

    let moveX = 0, moveZ = 0, speed = 0, wantYaw = this.yaw, wantMove = false;

    const distTo = (ent) => Math.hypot(ent.pos.x - this.pos.x, ent.pos.z - this.pos.z);

    if (this.hasLOS && this.target) {
      const dx = this.target.pos.x - this.pos.x, dz = this.target.pos.z - this.pos.z;
      const d = Math.hypot(dx, dz) || 1;
      wantYaw = Math.atan2(-dx, -dz);
      if (outsideBlue) {
        // 优先跑毒
        const c = nextZone || zone.current;
        const cx = c.x - this.pos.x, cz = c.z - this.pos.z;
        const cl = Math.hypot(cx, cz) || 1;
        moveX = cx / cl; moveZ = cz / cl; speed = 4.4; wantMove = true;
        if (d > 22) wantYaw = Math.atan2(-moveX, -moveZ);
      } else {
        this.strafeTimer -= dt;
        if (this.strafeTimer <= 0) {
          this.strafeTimer = 0.9 + Math.random() * 1.8;
          this.strafeDir = Math.random() < 0.5 ? -1 : 1;
        }
        const fx = dx / d, fz = dz / d;
        const sx = -fz * this.strafeDir, sz = fx * this.strafeDir;
        let adv = 0.2;
        if (d > 26) adv = 1.0;
        else if (d < 7) adv = -0.85;
        moveX = fx * adv + sx * 0.85;
        moveZ = fz * adv + sz * 0.85;
        speed = 3.25;
        wantMove = true;
      }
    } else if (outsideBlue) {
      const c = nextZone || zone.current;
      const cx = c.x - this.pos.x, cz = c.z - this.pos.z;
      const cl = Math.hypot(cx, cz) || 1;
      moveX = cx / cl; moveZ = cz / cl; speed = 4.45; wantMove = true;
      wantYaw = Math.atan2(-moveX, -moveZ);
    } else if (rotatingEarly) {
      const cx = nextZone.x - this.pos.x, cz = nextZone.z - this.pos.z;
      const cl = Math.hypot(cx, cz) || 1;
      moveX = cx / cl; moveZ = cz / cl; speed = 3.3; wantMove = true;
      wantYaw = Math.atan2(-moveX, -moveZ);
    } else if (this.target && this.targetLostTime < 6) {
      const dx = this.lastKnown.x - this.pos.x, dz = this.lastKnown.z - this.pos.z;
      const d = Math.hypot(dx, dz);
      if (d > 3) {
        moveX = dx / d; moveZ = dz / d; speed = 3.4; wantMove = true;
        wantYaw = Math.atan2(-moveX, -moveZ);
      }
    } else {
      // 巡逻
      if (this.patrolWait > 0) {
        this.patrolWait -= dt;
      } else {
        if (!this.patrolTarget) {
          const pt = world.randomFreePoint(this.patrolCenter.x, this.patrolCenter.z, 13, Math.random, 0.75);
          this.patrolTarget = pt;
        }
        const dx = this.patrolTarget.x - this.pos.x, dz = this.patrolTarget.z - this.pos.z;
        const d = Math.hypot(dx, dz);
        if (d < 1.4) {
          this.patrolTarget = null;
          this.patrolWait = 1.2 + Math.random() * 2.6;
        } else {
          moveX = dx / d; moveZ = dz / d; speed = 2.25; wantMove = true;
          wantYaw = Math.atan2(-moveX, -moveZ);
        }
      }
    }

    // 与其他 AI 保持间距
    if (wantMove) {
      for (const b of mgr.bots) {
        if (b === this || !b.alive) continue;
        const dx = this.pos.x - b.pos.x, dz = this.pos.z - b.pos.z;
        const d2 = dx * dx + dz * dz;
        if (d2 > 0.001 && d2 < 1.44) {
          const d = Math.sqrt(d2);
          moveX += (dx / d) * 0.8; moveZ += (dz / d) * 0.8;
        }
      }
      const ml = Math.hypot(moveX, moveZ) || 1;
      moveX /= ml; moveZ /= ml;
      const step = speed * dt;
      const res = world.moveCircle(this.pos, moveX * step, moveZ * step, 0.38);
      if (res.movedDist < step * 0.45) {
        // 遇到障碍时尝试侧向绕行
        const baseDir = Math.random() < 0.5 ? 1 : -1;
        for (const ang of [baseDir * 1.0, -baseDir * 1.0, baseDir * 1.85, -baseDir * 1.85]) {
          const ca = Math.cos(ang), sa = Math.sin(ang);
          const rx = moveX * ca - moveZ * sa, rz = moveX * sa + moveZ * ca;
          const r2 = world.moveCircle(this.pos, rx * step, rz * step, 0.38);
          if (r2.movedDist > step * 0.5) break;
        }
      }
      this.moving = true;
      this.walkPhase += speed * dt * 2.4;
    } else {
      this.moving = false;
    }

    this.yaw = dampAngle(this.yaw, wantYaw, 9, dt);
    const bob = this.moving ? Math.abs(Math.sin(this.walkPhase)) * 0.045 : 0;
    this.group.position.set(this.pos.x, bob, this.pos.z);
    this.group.rotation.y = this.yaw;
    if (this.moving) {
      const sw = Math.sin(this.walkPhase) * 0.55;
      this.legL.rotation.x = sw;
      this.legR.rotation.x = -sw;
    } else {
      this.legL.rotation.x = damp(this.legL.rotation.x, 0, 10, dt);
      this.legR.rotation.x = damp(this.legR.rotation.x, 0, 10, dt);
    }

    // 血条
    if (this.showBar > 0) {
      this.barGroup.visible = true;
      this.barGroup.position.set(this.pos.x, 2.22 + bob, this.pos.z);
      this.barGroup.quaternion.copy(ctx.camera.quaternion);
      const ratio = clamp(this.hp / this.maxHp, 0, 1);
      this.barFill.scale.x = Math.max(0.001, ratio);
      this.barFillMat.color.setHex(ratio > 0.5 ? 0x7ddc6a : ratio > 0.25 ? 0xf0c24a : 0xef5a4a);
    } else {
      this.barGroup.visible = false;
    }

    // 开火逻辑
    if (this.target && this.hasLOS) {
      if (this.reaction > 0) this.reaction -= dt;
      this.shootCooldown -= dt;
      if (this.burstLeft > 0) {
        this.burstTimer -= dt;
        if (this.burstTimer <= 0 && this.reaction <= 0) {
          this.burstLeft--;
          this.burstTimer = 0.12 + Math.random() * 0.05;
          mgr.shoot(this);
        }
      } else if (this.shootCooldown <= 0 && this.reaction <= 0) {
        if (this.targetIsPlayer) {
          this.burstLeft = 2 + Math.floor(Math.random() * 3);
          this.shootCooldown = 1.05 + Math.random() * 1.35;
        } else {
          this.burstLeft = 1 + Math.floor(Math.random() * 2);
          this.shootCooldown = 2.0 + Math.random() * 1.8;
        }
        this.burstTimer = 0;
      }
    } else {
      this.burstLeft = 0;
      this.shootCooldown = Math.min(this.shootCooldown, 0.6);
    }
  }

  dispose() {
    this.mgr.ctx.scene.remove(this.group);
    this.mgr.ctx.scene.remove(this.barGroup);
    this.group.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
    });
    this.barFill.geometry.dispose();
    this.barFillMat.dispose();
  }
}
