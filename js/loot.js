// 战利品系统：随机掉落、发光标记、靠近提示与拾取
import * as THREE from '../vendor/three.module.min.js';
import { WEAPONS, AMMO_TYPES, RARITY, randInt, weightedChoice, TAU } from './config.js';

const RARITY_ORDER = { common: 0, uncommon: 1, rare: 2, epic: 3, legendary: 4 };

const TIER_WEIGHTS = [
  null,
  { weapon: 42, ammo: 28, medkit: 15, energy: 10, armor: 5 },
  { weapon: 45, ammo: 22, medkit: 14, energy: 9, armor: 10 },
  { weapon: 50, ammo: 18, medkit: 12, energy: 8, armor: 12 },
];

const WEAPON_POOL = [
  null,
  { m416: 15, akm: 10, ump45: 22, s686: 20, kar98k: 7, p92: 26 },
  { m416: 20, akm: 18, ump45: 20, s686: 14, kar98k: 18, p92: 10 },
  { m416: 18, akm: 20, ump45: 14, s686: 16, kar98k: 22, p92: 10 },
];

const AMMO_AMOUNTS = { '5.56': 30, '7.62': 20, '.45': 30, '9mm': 30, '12g': 8 };

export function rollLoot(tier = 1) {
  const t = Math.max(1, Math.min(3, tier));
  const kind = weightedChoice(Object.entries(TIER_WEIGHTS[t]).map(([k, w]) => ({ k, w }))).k;
  if (kind === 'weapon') {
    const pool = Object.entries(WEAPON_POOL[t]).map(([k, w]) => ({ k, w }));
    const id = weightedChoice(pool).k;
    return { kind: 'weapon', weaponId: id, mag: WEAPONS[id].mag };
  }
  if (kind === 'ammo') {
    const type = weightedChoice(Object.entries(AMMO_AMOUNTS).map(([k, v]) => ({ k, w: k === '12g' ? 0.6 : 1 }))).k;
    const base = AMMO_AMOUNTS[type];
    const amount = Math.round(base * (t === 1 ? 1 : t === 2 ? 1.4 : 1.8) * (0.8 + Math.random() * 0.4));
    return { kind: 'ammo', ammoType: type, amount };
  }
  if (kind === 'armor') {
    const level = t === 1 ? 1 : t === 2 ? (Math.random() < 0.65 ? 1 : 2) : (Math.random() < 0.5 ? 2 : 3);
    return { kind: 'armor', level };
  }
  return { kind, amount: 1 };
}

export function describeLoot(item) {
  if (item.kind === 'weapon') {
    const def = WEAPONS[item.weaponId];
    return {
      name: def.name, sub: `${def.cn.replace(def.name + ' ', '')} · ${def.ammo}`, rarity: def.rarity,
      css: RARITY[def.rarity].css, color: RARITY[def.rarity].color, title: def.cn,
    };
  }
  if (item.kind === 'ammo') {
    const a = AMMO_TYPES[item.ammoType];
    return { name: `${a.name} ×${item.amount}`, sub: '弹药补给', rarity: 'common', css: a.css, color: a.color, title: a.name };
  }
  if (item.kind === 'medkit') {
    return { name: '急救包', sub: '恢复 60 点生命值', rarity: 'uncommon', css: '#ff7a7a', color: 0xff6b6b, title: '急救包' };
  }
  if (item.kind === 'energy') {
    return { name: '能量饮料', sub: '提升能量并持续回血', rarity: 'uncommon', css: '#ffb454', color: 0xffb454, title: '能量饮料' };
  }
  if (item.kind === 'armor') {
    return { name: `防弹衣 Lv.${item.level}`, sub: `减伤 ${item.level === 1 ? 15 : item.level === 2 ? 25 : 35}%`, rarity: item.level >= 3 ? 'epic' : 'rare', css: '#4da6ff', color: 0x4da6ff, title: '防弹衣' };
  }
  return { name: '未知物资', sub: '', rarity: 'common', css: '#c7d0d4', color: 0xc7d0d4, title: '物资' };
}

export class LootSystem {
  constructor(ctx) {
    this.ctx = ctx;
    this.root = new THREE.Group();
    ctx.scene.add(this.root);
    this.items = [];
    this.geo = {
      base: new THREE.BoxGeometry(0.56, 0.24, 0.4),
      gunBody: new THREE.BoxGeometry(0.5, 0.075, 0.075),
      gunBarrel: new THREE.BoxGeometry(0.28, 0.04, 0.04),
      gunMag: new THREE.BoxGeometry(0.06, 0.16, 0.065),
      smallBox: new THREE.BoxGeometry(0.16, 0.13, 0.22),
      crossA: new THREE.BoxGeometry(0.24, 0.045, 0.055),
      crossB: new THREE.BoxGeometry(0.055, 0.2, 0.055),
      can: new THREE.CylinderGeometry(0.075, 0.075, 0.24, 10),
      plate: new THREE.BoxGeometry(0.4, 0.46, 0.1),
      ring: new THREE.RingGeometry(0.46, 0.55, 28),
      beam: new THREE.CylinderGeometry(0.035, 0.035, 2.2, 6, 1, true),
    };
    this.matCache = new Map();
    this.reset();
  }

  mat(key, make) {
    if (!this.matCache.has(key)) this.matCache.set(key, make());
    return this.matCache.get(key);
  }

  reset() {
    while (this.root.children.length) this.root.remove(this.root.children[0]);
    this.items = [];
    const world = this.ctx.world;
    for (const spot of world.lootSpots) {
      const item = spot.fixed
        ? { kind: 'weapon', weaponId: spot.fixed, mag: WEAPONS[spot.fixed].mag }
        : rollLoot(spot.tier || 1);
      let x = spot.x, z = spot.z;
      if (!world.isFree(x, z, 0.25)) {
        const p = world.randomFreePoint(x, z, 1.6, Math.random, 0.35);
        x = p.x; z = p.z;
      }
      this.spawnItem(item, x, z, spot.tier || 1);
    }
  }

  spawnItem(item, x, z, tier = 1) {
    const info = describeLoot(item);
    const color = info.color;
    const group = new THREE.Group();
    const baseMat = this.mat('base' + color, () => new THREE.MeshStandardMaterial({
      color: new THREE.Color(color).multiplyScalar(0.35), roughness: 0.55, metalness: 0.35,
      emissive: color, emissiveIntensity: 0.28,
    }));
    const trimMat = this.mat('trim' + color, () => new THREE.MeshStandardMaterial({
      color, roughness: 0.45, metalness: 0.3, emissive: color, emissiveIntensity: 0.55,
    }));
    const darkMat = this.mat('dark', () => new THREE.MeshStandardMaterial({ color: 0x1d2226, roughness: 0.45, metalness: 0.6 }));
    const whiteMat = this.mat('white', () => new THREE.MeshStandardMaterial({ color: 0xf2f2ee, roughness: 0.6 }));
    const redMat = this.mat('red', () => new THREE.MeshStandardMaterial({ color: 0xe04545, roughness: 0.55, emissive: 0x5a0d0d, emissiveIntensity: 0.4 }));

    const add = (geo, mat, px, py, pz, rx = 0, ry = 0, rz = 0) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(px, py, pz);
      m.rotation.set(rx, ry, rz);
      m.castShadow = true;
      group.add(m);
      return m;
    };

    add(this.geo.base, baseMat, 0, 0.14, 0);
    add(this.geo.base, trimMat, 0, 0.27, 0).scale.set(0.9, 0.12, 0.9);

    if (item.kind === 'weapon') {
      const g = new THREE.Group();
      g.position.set(0, 0.4, 0);
      g.rotation.y = 0.35;
      const body = new THREE.Mesh(this.geo.gunBody, darkMat); body.position.set(0, 0, 0.02); g.add(body);
      const barrel = new THREE.Mesh(this.geo.gunBarrel, darkMat); barrel.position.set(0.3, 0.012, 0.02); g.add(barrel);
      const mag = new THREE.Mesh(this.geo.gunMag, darkMat); mag.position.set(0.02, -0.1, 0.02); mag.rotation.z = 0.15; g.add(mag);
      const stock = new THREE.Mesh(this.geo.smallBox, trimMat); stock.scale.set(0.8, 0.45, 0.38); stock.position.set(-0.3, -0.01, 0.02); g.add(stock);
      group.add(g);
    } else if (item.kind === 'ammo') {
      const m = trimMat;
      add(this.geo.smallBox, m, -0.15, 0.4, 0.02, 0, 0.15, 0);
      add(this.geo.smallBox, m, 0.1, 0.4, -0.02, 0, -0.2, 0);
      add(this.geo.smallBox, m, -0.02, 0.53, 0, 0, 0.4, 0);
    } else if (item.kind === 'medkit') {
      add(this.geo.smallBox, whiteMat, 0, 0.4, 0).scale.set(1.35, 0.9, 1.0);
      add(this.geo.crossA, redMat, 0, 0.535, 0);
      add(this.geo.crossB, redMat, 0, 0.535, 0);
    } else if (item.kind === 'energy') {
      add(this.geo.can, trimMat, -0.1, 0.43, 0.03, 0.15, 0, 0.2);
      add(this.geo.can, trimMat, 0.13, 0.43, -0.03, -0.2, 0, -0.2);
    } else if (item.kind === 'armor') {
      add(this.geo.plate, darkMat, 0, 0.55, 0, -0.25, 0.2, 0);
      add(this.geo.plate, trimMat, 0, 0.55, 0.06, -0.25, 0.2, 0).scale.set(0.55, 0.55, 0.35);
    }

    const ringMat = this.mat('ring' + color, () => new THREE.MeshBasicMaterial({
      color, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false, toneMapped: false,
    }));
    const ring = new THREE.Mesh(this.geo.ring, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.035;
    group.add(ring);

    const beamMat = this.mat('beam' + color, () => new THREE.MeshBasicMaterial({
      color, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    }));
    const beam = new THREE.Mesh(this.geo.beam, beamMat);
    beam.position.y = 1.15;
    group.add(beam);

    group.position.set(x, 0.03, z);
    this.root.add(group);
    const entry = { item, x, z, group, ring, beam, phase: Math.random() * TAU, active: true, tier };
    this.items.push(entry);
    return entry;
  }

  nearest(x, z, maxDist = 2.4) {
    let best = null, bestD = maxDist * maxDist;
    for (const it of this.items) {
      if (!it.active) continue;
      const dx = it.x - x, dz = it.z - z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestD) { bestD = d2; best = it; }
    }
    return best;
  }

  remove(entry) {
    if (!entry || !entry.active) return;
    entry.active = false;
    this.root.remove(entry.group);
    const idx = this.items.indexOf(entry);
    if (idx !== -1) this.items.splice(idx, 1);
  }

  dropFromBot(bot) {
    const baseX = bot.pos.x, baseZ = bot.pos.z;
    const offsets = [[0.7, 0.2], [-0.6, 0.5], [0.1, -0.8]];
    let oi = 0;
    const place = (item) => {
      const off = offsets[oi++ % offsets.length];
      const x = baseX + off[0], z = baseZ + off[1];
      if (!this.ctx.world.isFree(x, z, 0.2)) return;
      this.spawnItem(item, x, z, 2);
    };
    const def = WEAPONS[bot.weaponId];
    place({ kind: 'ammo', ammoType: def.ammo, amount: randInt(16, 30) });
    const roll = Math.random();
    if (roll < 0.28) place({ kind: 'medkit', amount: 1 });
    else if (roll < 0.5) place({ kind: 'energy', amount: 1 });
    else if (roll < 0.64) place({ kind: 'armor', level: bot.helmetLv >= 2 ? 2 : 1 });
    if (Math.random() < 0.3) place({ kind: 'weapon', weaponId: bot.weaponId, mag: WEAPONS[bot.weaponId].mag });
  }

  update(dt) {
    const t = performance.now() * 0.001;
    for (const it of this.items) {
      it.group.position.y = 0.03 + Math.sin(t * 2.1 + it.phase) * 0.035;
      it.ring.rotation.z += dt * 0.9;
      const s = 1 + Math.sin(t * 2.6 + it.phase) * 0.07;
      it.ring.scale.set(s, s, 1);
    }
  }
}
