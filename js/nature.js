// 自然景观：树木、灌木、岩石、草丛、远山与云朵
import * as THREE from '../vendor/three.module.min.js';
import { MAP } from './config.js';

const COMPOUNDS = [
  [0, -6, 44], [108, -104, 40], [-110, 102, 36], [-104, -104, 32], [108, 108, 36],
];

function distToSegment(x, z, x1, z1, x2, z2) {
  const dx = x2 - x1, dz = z2 - z1;
  const l2 = dx * dx + dz * dz;
  let t = l2 ? ((x - x1) * dx + (z - z1) * dz) / l2 : 0;
  t = Math.max(0, Math.min(1, t));
  const px = x1 + dx * t, pz = z1 + dz * t;
  return Math.hypot(x - px, z - pz);
}

function roadDist(w, x, z) {
  let d = Infinity;
  for (const r of w.mapRoads) d = Math.min(d, distToSegment(x, z, r.x1, r.z1, r.x2, r.z2) - r.width / 2);
  return d;
}

function compoundDist(x, z) {
  let d = Infinity;
  for (const [cx, cz, r] of COMPOUNDS) d = Math.min(d, Math.hypot(x - cx, z - cz) - r);
  return d;
}

function dummyAt(dummy, x, y, z, sx, sy, sz, ry = 0, rx = 0, rz = 0) {
  dummy.position.set(x, y, z);
  dummy.rotation.set(rx, ry, rz);
  dummy.scale.set(sx, sy, sz);
  dummy.updateMatrix();
  return dummy.matrix;
}

export function buildNature(w) {
  const rng = w.rng;
  const scene = w.scene;
  const dummy = new THREE.Object3D();

  // ================= 树木 =================
  const trees = [];
  let guard = 0;
  while (trees.length < 155 && guard++ < 3000) {
    const x = (rng() * 2 - 1) * 188, z = (rng() * 2 - 1) * 188;
    if (Math.hypot(x, z) > 186) continue;
    if (compoundDist(x, z) < 2) continue;
    if (roadDist(w, x, z) < 3.2) continue;
    if (Math.hypot(x - MAP.spawn.x, z - MAP.spawn.z) < 7) continue;
    if (!w.isFree(x, z, 0.9)) continue;
    const s = 0.82 + rng() * 0.62;
    const pine = rng() < 0.34;
    trees.push({ x, z, s, pine, rot: rng() * Math.PI * 2 });
    w.addColliderCircle(x, z, 0.46 * s, 0, 3.4 * s, 'wood');
  }
  const broad = trees.filter((t) => !t.pine);
  const pines = trees.filter((t) => t.pine);

  const trunkMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.96, flatShading: true });
  const trunkGeo = new THREE.CylinderGeometry(0.2, 0.34, 3.2, 6);
  trunkGeo.translate(0, 1.6, 0);
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, trees.length);
  const trunkCols = [0x5a4632, 0x624d37, 0x4e3d2c];
  trees.forEach((t, i) => {
    trunks.setMatrixAt(i, dummyAt(dummy, t.x, 0, t.z, t.s, t.s, t.s, t.rot));
    trunks.setColorAt(i, new THREE.Color(trunkCols[i % trunkCols.length]));
  });
  trunks.castShadow = true;
  trunks.receiveShadow = true;
  trunks.instanceMatrix.needsUpdate = true;
  if (trunks.instanceColor) trunks.instanceColor.needsUpdate = true;
  scene.add(trunks);

  const leafMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, flatShading: true });
  const leafCols = [0x3f6b2f, 0x4b7835, 0x557f3a, 0x37602a, 0x62883d, 0x466f31];
  const broadMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1.9, 0), leafMat, broad.length * 2);
  broad.forEach((t, i) => {
    const c = new THREE.Color(leafCols[(i * 3) % leafCols.length]);
    broadMesh.setMatrixAt(i * 2, dummyAt(dummy, t.x, 4.4 * t.s, t.z, 1.12 * t.s, 1.3 * t.s, 1.12 * t.s, t.rot));
    broadMesh.setColorAt(i * 2, c);
    const ox = Math.cos(t.rot) * 0.95 * t.s, oz = Math.sin(t.rot) * 0.95 * t.s;
    broadMesh.setMatrixAt(i * 2 + 1, dummyAt(dummy, t.x + ox, 3.45 * t.s, t.z + oz, 0.72 * t.s, 0.8 * t.s, 0.72 * t.s, t.rot + 1.1));
    broadMesh.setColorAt(i * 2 + 1, c.clone().multiplyScalar(0.86));
  });
  broadMesh.castShadow = true;
  broadMesh.receiveShadow = true;
  broadMesh.instanceMatrix.needsUpdate = true;
  if (broadMesh.instanceColor) broadMesh.instanceColor.needsUpdate = true;
  scene.add(broadMesh);

  const pineCols = [0x2f5a31, 0x36633a, 0x2b512d, 0x3a6a3a];
  const pineMesh = new THREE.InstancedMesh(new THREE.ConeGeometry(1.9, 3.4, 7), leafMat, pines.length * 2);
  pines.forEach((t, i) => {
    const c = new THREE.Color(pineCols[(i * 3) % pineCols.length]);
    pineMesh.setMatrixAt(i * 2, dummyAt(dummy, t.x, 3.4 * t.s, t.z, 1.12 * t.s, 1.0 * t.s, 1.12 * t.s, t.rot));
    pineMesh.setColorAt(i * 2, c);
    pineMesh.setMatrixAt(i * 2 + 1, dummyAt(dummy, t.x, 5.6 * t.s, t.z, 0.76 * t.s, 0.95 * t.s, 0.76 * t.s, t.rot + 0.5));
    pineMesh.setColorAt(i * 2 + 1, c.clone().multiplyScalar(1.08));
  });
  pineMesh.castShadow = true;
  pineMesh.receiveShadow = true;
  pineMesh.instanceMatrix.needsUpdate = true;
  if (pineMesh.instanceColor) pineMesh.instanceColor.needsUpdate = true;
  scene.add(pineMesh);

  // ================= 灌木 =================
  const bushCount = 150;
  const bushMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.96, flatShading: true });
  const bushes = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.85, 0), bushMat, bushCount);
  const bushCols = [0x3f6a2e, 0x4a7635, 0x355d29, 0x5a823a];
  let placed = 0; guard = 0;
  while (placed < bushCount && guard++ < 2500) {
    const x = (rng() * 2 - 1) * 186, z = (rng() * 2 - 1) * 186;
    if (Math.hypot(x, z) > 184) continue;
    if (compoundDist(x, z) < -4) continue;
    if (roadDist(w, x, z) < 1.2) continue;
    if (!w.isFree(x, z, 0.7)) continue;
    const s = 0.6 + rng() * 0.9;
    bushes.setMatrixAt(placed, dummyAt(dummy, x, 0.52 * s, z, s, s * 0.72, s, rng() * 6.28));
    bushes.setColorAt(placed, new THREE.Color(bushCols[placed % bushCols.length]));
    placed++;
  }
  bushes.count = placed;
  bushes.castShadow = true;
  bushes.receiveShadow = true;
  bushes.instanceMatrix.needsUpdate = true;
  if (bushes.instanceColor) bushes.instanceColor.needsUpdate = true;
  scene.add(bushes);

  // ================= 岩石 =================
  const rockCount = 58;
  const rockMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.94, flatShading: true });
  const rocks = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), rockMat, rockCount);
  const rockCols = [0x8b8d88, 0x777a76, 0x9a988f, 0x6e716c, 0x85847d];
  placed = 0; guard = 0;
  while (placed < rockCount && guard++ < 2000) {
    const x = (rng() * 2 - 1) * 184, z = (rng() * 2 - 1) * 184;
    if (Math.hypot(x, z) > 182) continue;
    if (compoundDist(x, z) < -2) continue;
    if (roadDist(w, x, z) < 2.2) continue;
    if (!w.isFree(x, z, 2.0)) continue;
    const sx = 0.7 + rng() * 1.5, sy = 0.5 + rng() * 0.95, sz = 0.7 + rng() * 1.5;
    rocks.setMatrixAt(placed, dummyAt(dummy, x, sy * 0.48, z, sx, sy, sz, rng() * 6.28, rng() * 0.3, rng() * 0.3));
    rocks.setColorAt(placed, new THREE.Color(rockCols[placed % rockCols.length]));
    w.addColliderCircle(x, z, Math.max(sx, sz) * 0.72, 0, sy * 0.9, 'concrete');
    placed++;
  }
  rocks.count = placed;
  rocks.castShadow = true;
  rocks.receiveShadow = true;
  rocks.instanceMatrix.needsUpdate = true;
  if (rocks.instanceColor) rocks.instanceColor.needsUpdate = true;
  scene.add(rocks);

  // ================= 草丛 =================
  const grassCount = 2100;
  const grassMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true });
  const grassGeo = new THREE.ConeGeometry(0.085, 0.46, 3);
  grassGeo.translate(0, 0.23, 0);
  const grass = new THREE.InstancedMesh(grassGeo, grassMat, grassCount);
  const grassCols = [0x628b3c, 0x4f7a33, 0x719a44, 0x86a24b, 0x587f36];
  placed = 0; guard = 0;
  while (placed < grassCount && guard++ < 9000) {
    const x = (rng() * 2 - 1) * 184, z = (rng() * 2 - 1) * 184;
    if (Math.hypot(x, z) > 182) continue;
    if (compoundDist(x, z) < -3) continue;
    if (roadDist(w, x, z) < 0.6) continue;
    let inBox = false;
    for (const b of w.boxes) {
      if (x > b.minX - 0.4 && x < b.maxX + 0.4 && z > b.minZ - 0.4 && z < b.maxZ + 0.4) { inBox = true; break; }
    }
    if (inBox) continue;
    const s = 0.7 + rng() * 1.1;
    grass.setMatrixAt(placed, dummyAt(dummy, x, 0, z, s, s, s, rng() * 6.28));
    grass.setColorAt(placed, new THREE.Color(grassCols[placed % grassCols.length]));
    placed++;
  }
  grass.count = placed;
  grass.instanceMatrix.needsUpdate = true;
  if (grass.instanceColor) grass.instanceColor.needsUpdate = true;
  scene.add(grass);

  // ================= 远山 =================
  const farCols = [0x6c8496, 0x7890a0, 0x607a8c, 0x718999];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + rng() * 0.3;
    const r = 380 + rng() * 70;
    const h = 62 + rng() * 62;
    const rad = 82 + rng() * 48;
    const m = new THREE.Mesh(
      new THREE.ConeGeometry(rad, h, 9, 1),
      new THREE.MeshStandardMaterial({ color: farCols[i % farCols.length], roughness: 1, flatShading: true })
    );
    m.position.set(Math.cos(a) * r, h / 2 - 3, Math.sin(a) * r);
    m.rotation.y = rng() * 3;
    m.scale.z = 0.65 + rng() * 0.35;
    scene.add(m);
  }
  const nearCols = [0x56745a, 0x4c6b50, 0x5e7c60, 0x4f7054];
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + 0.3 + rng() * 0.25;
    const r = 262 + rng() * 28;
    const h = 13 + rng() * 14;
    const rad = 42 + rng() * 24;
    const m = new THREE.Mesh(
      new THREE.ConeGeometry(rad, h, 10, 1),
      new THREE.MeshStandardMaterial({ color: nearCols[i % nearCols.length], roughness: 1, flatShading: true })
    );
    m.position.set(Math.cos(a) * r, h / 2 - 1.5, Math.sin(a) * r);
    m.rotation.y = rng() * 3;
    m.scale.z = 0.6 + rng() * 0.35;
    scene.add(m);
  }

  // ================= 云朵 =================
  const cloudCanvas = document.createElement('canvas');
  cloudCanvas.width = cloudCanvas.height = 256;
  const cg = cloudCanvas.getContext('2d');
  for (let i = 0; i < 16; i++) {
    const cx = 50 + Math.random() * 156, cy = 105 + Math.random() * 50;
    const rad = 24 + Math.random() * 42;
    const grad = cg.createRadialGradient(cx, cy, 0, cx, cy, rad);
    grad.addColorStop(0, 'rgba(255,255,255,0.85)');
    grad.addColorStop(0.55, 'rgba(250,252,255,0.45)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    cg.fillStyle = grad;
    cg.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
  }
  const cloudTex = new THREE.CanvasTexture(cloudCanvas);
  cloudTex.colorSpace = THREE.SRGBColorSpace;
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + rng() * 0.5;
    const r = 170 + rng() * 360;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: cloudTex, transparent: true, opacity: 0.5 + rng() * 0.28, depthWrite: false, fog: false, toneMapped: false,
    }));
    const sc = 120 + rng() * 130;
    sprite.position.set(Math.cos(a) * r, 95 + rng() * 70, Math.sin(a) * r);
    sprite.scale.set(sc, sc * 0.42, 1);
    scene.add(sprite);
  }
}
