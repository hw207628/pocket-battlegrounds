// 场景道具：木箱、集装箱、沙袋、帐篷、瞭望塔、筒仓与路牌
import * as THREE from '../vendor/three.module.min.js';

const containerMatCache = new Map();

function containerMat(w, color, repeatX = 2) {
  const key = color + '|' + repeatX;
  if (!containerMatCache.has(key)) {
    containerMatCache.set(key, new THREE.MeshStandardMaterial({
      map: w.corrugatedTexture(color, repeatX), roughness: 0.62, metalness: 0.32,
    }));
  }
  return containerMatCache.get(key);
}

function colorCss(hex) {
  return '#' + hex.toString(16).padStart(6, '0');
}

export function createCrate(w, { x, z, size = 1.2, h = 1.1, y = 0, collide = true, rotY = 0 }) {
  w.box(size, h, size, x, y + h / 2, z, w.matWood, { collider: collide, kind: 'wood', rotY });
  if (collide) {
    w.box(size * 1.02, 0.06, 0.12, x, y + h + 0.03, z - size * 0.28, 0x5c4528, { collider: false, rotY, cast: false });
    w.box(size * 1.02, 0.06, 0.12, x, y + h + 0.03, z + size * 0.28, 0x5c4528, { collider: false, rotY, cast: false });
  }
}

export function createContainer(w, { x, z, alongX = true, color = 0x9a4d37, y = 0, collide = true }) {
  const cw = alongX ? 6.2 : 2.6;
  const cd = alongX ? 2.6 : 6.2;
  const h = 2.6;
  const mat = containerMat(w, color, 2);
  w.box(cw, h, cd, x, y + h / 2, z, mat, { collider: collide && y === 0, kind: 'metal' });
  // 角柱
  const postMat = w.mat(0x2f3437, { metalness: 0.5, roughness: 0.55 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    w.box(0.16, h + 0.05, 0.16, x + sx * (cw / 2 - 0.06), y + h / 2, z + sz * (cd / 2 - 0.06), postMat, { collider: false });
  }
  // 箱门锁杆
  const barMat = w.mat(0x3a3f42, { metalness: 0.55, roughness: 0.5 });
  if (alongX) {
    for (const off of [-0.45, 0.45]) w.box(0.07, h * 0.82, 0.07, x + cw / 2 + 0.02, y + h / 2, z + off, barMat, { collider: false, cast: false });
  } else {
    for (const off of [-0.45, 0.45]) w.box(0.07, h * 0.82, 0.07, x + off, y + h / 2, z + cd / 2 + 0.02, barMat, { collider: false, cast: false });
  }
  if (collide && y === 0) {
    w.mapBuildings.push({ x, z, w: cw, d: cd, color: colorCss(color) });
  }
}

export function createSandbags(w, { x, z, alongX = true }) {
  const colors = [0xa89872, 0x9b8b67, 0xb0a17c];
  const bag = (off, yy, len, dep, hh, ci) => {
    const bx = alongX ? x + off : x;
    const bz = alongX ? z : z + off;
    w.box(alongX ? len : dep, hh, alongX ? dep : len, bx, yy, bz, colors[ci % colors.length], { collider: false, matOpts: { roughness: 1 } });
  };
  for (let i = 0; i < 3; i++) bag((i - 1) * 0.86, 0.27, 0.84, 0.86, 0.52, i);
  bag(-0.44, 0.74, 0.84, 0.8, 0.44, 1);
  bag(0.44, 0.74, 0.84, 0.8, 0.44, 2);
  const cw = alongX ? 2.6 : 0.95;
  const cd = alongX ? 0.95 : 2.6;
  w.addColliderBox(x - cw / 2, x + cw / 2, z - cd / 2, z + cd / 2, 0, 0.96, 'ground');
}

export function createTent(w, { x, z, bw = 5, bd = 6, color = 0x4e5c3d }) {
  const roofH = Math.min(bw, bd) * 0.4;
  const mat = w.mat(color, { roughness: 0.96 });
  const shape = new THREE.Shape();
  const span = bw + 0.3;
  shape.moveTo(-span / 2, 0);
  shape.lineTo(span / 2, 0);
  shape.lineTo(0, roofH);
  shape.closePath();
  let mesh;
  if (bd >= bw) {
    const geo = new THREE.ExtrudeGeometry(shape, { depth: bd, bevelEnabled: false });
    geo.translate(0, 0, -bd / 2);
    mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, 0, z);
    // 入口
    w.box(1.7, roofH * 0.72, 0.08, x, roofH * 0.36, z + bd / 2 + 0.03, 0x1c2218, { collider: false, cast: false });
  } else {
    const geo = new THREE.ExtrudeGeometry(shape, { depth: bw, bevelEnabled: false });
    geo.translate(0, 0, -bw / 2);
    geo.rotateY(Math.PI / 2);
    mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, 0, z);
    w.box(0.08, roofH * 0.72, 1.7, x + bw / 2 + 0.03, roofH * 0.36, z, 0x1c2218, { collider: false, cast: false });
  }
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  w.scene.add(mesh);
  w.addColliderBox(x - bw / 2, x + bw / 2, z - bd / 2, z + bd / 2, 0, roofH, 'ground');
  w.mapBuildings.push({ x, z, w: bw, d: bd, color: colorCss(color) });
}

export function createWatchtower(w, { x, z }) {
  const woodMat = w.mat(0x5f523d, { roughness: 0.9 });
  const metalMat = w.mat(0x3d4346, { metalness: 0.45, roughness: 0.6 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    w.box(0.26, 5.1, 0.26, x + sx * 1.1, 2.55, z + sz * 1.1, woodMat, { collider: true, kind: 'wood' });
  }
  // 交叉支撑
  w.box(0.1, 5.6, 0.1, x, 2.5, z, woodMat, { collider: false, rotZ: 0.42 });
  w.box(0.1, 5.6, 0.1, x, 2.5, z, woodMat, { collider: false, rotZ: -0.42 });
  w.box(3.4, 0.28, 3.4, x, 5.2, z, woodMat, { collider: false });
  // 护栏与顶棚
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    w.box(0.16, 2.3, 0.16, x + sx * 1.35, 6.45, z + sz * 1.35, metalMat, { collider: false });
  }
  for (const sz of [-1, 1]) w.box(3.0, 0.8, 0.12, x, 6.0, z + sz * 1.35, woodMat, { collider: false });
  w.box(3.9, 0.22, 3.9, x, 7.7, z, metalMat, { collider: false });
  const roof = new THREE.Mesh(new THREE.ConeGeometry(2.9, 1.3, 4), w.mat(0x4a4238, { roughness: 0.85 }));
  roof.position.set(x, 8.45, z);
  roof.rotation.y = Math.PI / 4;
  roof.castShadow = true;
  w.scene.add(roof);
  w.mapBuildings.push({ x, z, w: 3.4, d: 3.4, color: '#5f523d' });
}

export function createSilo(w, { x, z, r = 2.2, h = 9 }) {
  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(r, r, h, 16),
    new THREE.MeshStandardMaterial({ color: 0xb9bec1, roughness: 0.45, metalness: 0.55 })
  );
  body.position.set(x, h / 2, z);
  body.castShadow = true;
  body.receiveShadow = true;
  w.scene.add(body);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(r + 0.25, 1.7, 16), w.mat(0x7c4a3a, { roughness: 0.8 }));
  roof.position.set(x, h + 0.85, z);
  roof.castShadow = true;
  w.scene.add(roof);
  const ringMat = w.mat(0x6b7276, { metalness: 0.6, roughness: 0.45 });
  for (const yy of [2.4, 4.8, 7.2]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r + 0.03, 0.07, 6, 20), ringMat);
    ring.position.set(x, yy, z);
    ring.rotation.x = Math.PI / 2;
    w.scene.add(ring);
  }
  w.addColliderCircle(x, z, r + 0.08, 0, h, 'metal');
  w.mapBuildings.push({ x, z, w: r * 2, d: r * 2, color: '#b9bec1' });
}

export function addSign(w, { text, sub, x, z, y = 4.3, rotY = 0, wid = 6.4, hei = 2.4, bg = '#1d2a23', fg = '#f2e7c9', accent = '#e9a23b' }) {
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  group.rotation.y = rotY;
  const mat = new THREE.MeshBasicMaterial({ map: w.signTexture(text, sub, bg, fg, accent), side: THREE.DoubleSide, toneMapped: false });
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(wid, hei), mat);
  plane.position.y = y;
  group.add(plane);
  const postMat = w.mat(0x454b4f, { metalness: 0.4, roughness: 0.6 });
  for (const sx of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, y - hei / 2, 0.18), postMat);
    post.position.set(sx * wid * 0.36, (y - hei / 2) / 2, 0);
    post.castShadow = true;
    group.add(post);
  }
  w.scene.add(group);
}

export function createHayBale(w, { x, z, rotY = 0 }) {
  w.box(1.7, 0.95, 1.0, x, 0.475, z, 0xc7a64b, { collider: true, kind: 'ground', rotY, matOpts: { roughness: 1 } });
  w.box(1.74, 0.06, 0.12, x, 0.5, z, 0x8a6c2c, { collider: false, rotY, cast: false });
  w.box(1.74, 0.06, 0.12, x, 0.5, z, 0x8a6c2c, { collider: false, rotY: rotY + Math.PI / 2, cast: false });
}
