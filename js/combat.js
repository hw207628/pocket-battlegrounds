// 命中检测：世界几何、玩家与 AI 的胶囊/球体判定
import * as THREE from '../vendor/three.module.min.js';

export function raySphere(o, d, cx, cy, cz, r) {
  const ox = o.x - cx, oy = o.y - cy, oz = o.z - cz;
  const b = 2 * (ox * d.x + oy * d.y + oz * d.z);
  const c = ox * ox + oy * oy + oz * oz - r * r;
  const disc = b * b - 4 * c;
  if (disc < 0) return -1;
  const sq = Math.sqrt(disc);
  let t = (-b - sq) / 2;
  if (t < 0.001) t = (-b + sq) / 2;
  return t >= 0.001 ? t : -1;
}

export function rayVerticalCylinder(o, d, cx, cz, r, y0, y1) {
  const ox = o.x - cx, oz = o.z - cz;
  const a = d.x * d.x + d.z * d.z;
  if (a < 1e-9) return -1;
  const b = 2 * (ox * d.x + oz * d.z);
  const c = ox * ox + oz * oz - r * r;
  const disc = b * b - 4 * a * c;
  if (disc < 0) return -1;
  const sq = Math.sqrt(disc);
  let t = (-b - sq) / (2 * a);
  if (t < 0.001) t = (-b + sq) / (2 * a);
  if (t < 0.001) return -1;
  const y = o.y + d.y * t;
  if (y < y0 || y > y1) return -1;
  return t;
}

// 返回最近的命中：{t, point, normal, type:'world'|'player'|'bot', kind, bot, part, headshot}
export function raycastCombat(origin, dir, maxDist, ctx) {
  const world = ctx.world;
  const worldHit = world.worldRaycast(origin, dir, maxDist);
  let bestT = worldHit ? worldHit.t : maxDist;
  let result = null;
  if (worldHit) {
    result = {
      t: worldHit.t, point: worldHit.point, normal: worldHit.normal, type: 'world',
      kind: worldHit.kind, bot: null, part: null, headshot: false,
    };
  }

  if (ctx.includePlayer !== false && ctx.player && ctx.player.alive) {
    const p = ctx.player;
    const baseY = p.feetY;
    const h = p.colliderHeight;
    const tBody = rayVerticalCylinder(origin, dir, p.pos.x, p.pos.z, 0.37, baseY + 0.05, baseY + h * 0.82);
    const tHead = raySphere(origin, dir, p.pos.x, baseY + h - 0.14, p.pos.z, 0.22);
    let t = -1, part = null;
    if (tHead > 0 && (tBody < 0 || tHead < tBody)) { t = tHead; part = 'head'; }
    else if (tBody > 0) { t = tBody; part = 'body'; }
    if (t > 0.001 && t < bestT) {
      bestT = t;
      result = { t, type: 'player', kind: 'blood', bot: null, part, headshot: part === 'head', normal: null };
    }
  }

  if (ctx.includeBots !== false && ctx.bots) {
    for (const b of ctx.bots.bots) {
      if (!b.alive || b === ctx.ignoreBot) continue;
      const tBody = rayVerticalCylinder(origin, dir, b.pos.x, b.pos.z, 0.34, 0.1, 1.42);
      const tHead = raySphere(origin, dir, b.pos.x, 1.62, b.pos.z, 0.215);
      let t = -1, part = null;
      if (tHead > 0 && (tBody < 0 || tHead < tBody)) { t = tHead; part = 'head'; }
      else if (tBody > 0) { t = tBody; part = 'body'; }
      if (t > 0.001 && t < bestT) {
        bestT = t;
        result = { t, type: 'bot', kind: 'blood', bot: b, part, headshot: part === 'head', normal: null };
      }
    }
  }

  if (result) {
    result.point = new THREE.Vector3(origin.x + dir.x * result.t, origin.y + dir.y * result.t, origin.z + dir.z * result.t);
  }
  return result;
}

// 在给定圆锥半角内随机偏移方向
export function applySpread(dir, spread, out = new THREE.Vector3()) {
  out.copy(dir);
  if (spread <= 0) return out.normalize();
  const up = Math.abs(dir.y) > 0.95 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
  const right = new THREE.Vector3().crossVectors(dir, up).normalize();
  const realUp = new THREE.Vector3().crossVectors(right, dir).normalize();
  const r = spread * Math.sqrt(Math.random());
  const a = Math.random() * Math.PI * 2;
  out.addScaledVector(right, Math.cos(a) * r).addScaledVector(realUp, Math.sin(a) * r);
  return out.normalize();
}
