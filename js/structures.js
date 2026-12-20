// 建筑与据点布局：波城、军事基地、农场、废墟、码头
import * as THREE from '../vendor/three.module.min.js';
import {
  createCrate, createContainer, createSandbags, createTent, createWatchtower, createSilo, addSign, createHayBale,
} from './props.js';

function addWindow(w, isX, along, outCoord, gw, gh, wy, frameMat) {
  if (isX) {
    w.box(gw, gh, 0.06, along, wy, outCoord, w.matGlass, { collider: false, cast: false });
    w.box(gw + 0.24, 0.1, 0.1, along, wy + gh / 2 + 0.05, outCoord, frameMat, { collider: false, cast: false });
    w.box(gw + 0.24, 0.1, 0.1, along, wy - gh / 2 - 0.05, outCoord, frameMat, { collider: false, cast: false });
    w.box(0.1, gh + 0.2, 0.1, along - gw / 2 - 0.05, wy, outCoord, frameMat, { collider: false, cast: false });
    w.box(0.1, gh + 0.2, 0.1, along + gw / 2 + 0.05, wy, outCoord, frameMat, { collider: false, cast: false });
    w.box(0.055, gh, 0.09, along, wy, outCoord, frameMat, { collider: false, cast: false });
  } else {
    w.box(0.06, gh, gw, outCoord, wy, along, w.matGlass, { collider: false, cast: false });
    w.box(0.1, 0.1, gw + 0.24, outCoord, wy + gh / 2 + 0.05, along, frameMat, { collider: false, cast: false });
    w.box(0.1, 0.1, gw + 0.24, outCoord, wy - gh / 2 - 0.05, along, frameMat, { collider: false, cast: false });
    w.box(0.1, gh + 0.2, 0.1, outCoord, wy, along - gw / 2 - 0.05, frameMat, { collider: false, cast: false });
    w.box(0.1, gh + 0.2, 0.1, outCoord, wy, along + gw / 2 + 0.05, frameMat, { collider: false, cast: false });
    w.box(0.09, gh, 0.055, outCoord, wy, along, frameMat, { collider: false, cast: false });
  }
}

function wallSide(w, bx, bz, bw, bd, h, t, side, wallMat, opts = {}) {
  const {
    door = false, doorW = 1.85, doorH = 2.4, trimMat = w.matTrim, windows = true,
    windowStrip = false, windowY = 1.85, kind = 'concrete',
  } = opts;
  const isX = side === 'N' || side === 'S';
  const length = isX ? bw : bd;
  const center = isX ? bx : bz;
  let fixed, outCoord;
  if (side === 'S') { fixed = bz + bd / 2 - t / 2; outCoord = bz + bd / 2 + 0.03; }
  else if (side === 'N') { fixed = bz - bd / 2 + t / 2; outCoord = bz - bd / 2 - 0.03; }
  else if (side === 'E') { fixed = bx + bw / 2 - t / 2; outCoord = bx + bw / 2 + 0.03; }
  else { fixed = bx - bw / 2 + t / 2; outCoord = bx - bw / 2 - 0.03; }

  const place = (along, len, y0, height) => {
    if (len <= 0.02 || height <= 0.02) return;
    const cy = y0 + height / 2;
    if (isX) {
      w.box(len, height, t, along, cy, fixed, wallMat, { collider: false });
      w.addColliderBox(along - len / 2, along + len / 2, fixed - t / 2, fixed + t / 2, y0, y0 + height, kind);
    } else {
      w.box(t, height, len, fixed, cy, along, wallMat, { collider: false });
      w.addColliderBox(fixed - t / 2, fixed + t / 2, along - len / 2, along + len / 2, y0, y0 + height, kind);
    }
  };

  if (door) {
    const segLen = (length - doorW) / 2;
    if (segLen > 0.03) {
      place(center - doorW / 2 - segLen / 2, segLen, 0, h);
      place(center + doorW / 2 + segLen / 2, segLen, 0, h);
    }
    place(center, doorW, doorH, h - doorH);
    for (const fp of [-doorW / 2 - 0.07, doorW / 2 + 0.07]) {
      if (isX) w.box(0.14, doorH + 0.12, t + 0.14, center + fp, (doorH + 0.12) / 2, fixed, trimMat, { collider: false });
      else w.box(t + 0.14, doorH + 0.12, 0.14, fixed, (doorH + 0.12) / 2, center + fp, trimMat, { collider: false });
    }
    if (isX) w.box(doorW + 0.3, 0.16, t + 0.14, center, doorH + 0.08, fixed, trimMat, { collider: false });
    else w.box(t + 0.14, 0.16, doorW + 0.3, fixed, doorH + 0.08, center, trimMat, { collider: false });
    if (windows && segLen >= 3.2) {
      const gw = windowStrip ? Math.min(2.6, segLen * 0.55) : 1.25;
      const gh = windowStrip ? 0.85 : 1.1;
      const wy = windowStrip ? windowY : 1.85;
      for (const s of [-1, 1]) {
        const along = center + s * (doorW / 2 + segLen / 2);
        addWindow(w, isX, along, outCoord, gw, gh, wy, trimMat);
      }
    }
  } else {
    place(center, length, 0, h);
    if (windows && length >= 4.8) {
      const gw = windowStrip ? Math.min(length * 0.5, 6.5) : 1.5;
      const gh = windowStrip ? 0.85 : 1.15;
      const wy = windowStrip ? windowY : 1.85;
      addWindow(w, isX, center, outCoord, gw, gh, wy, trimMat);
    }
  }
}

function addGableRoof(w, x, z, bw, bd, baseY, roofH, roofMat, endMat, ridgeColor) {
  const overhang = 0.5;
  const shape = new THREE.Shape();
  if (bw >= bd) {
    const span = bd + overhang * 2, len = bw + overhang * 2;
    shape.moveTo(-span / 2, 0); shape.lineTo(span / 2, 0); shape.lineTo(0, roofH); shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: len, bevelEnabled: false });
    geo.translate(0, 0, -len / 2);
    geo.rotateY(Math.PI / 2);
    const roof = new THREE.Mesh(geo, roofMat);
    roof.position.set(x, baseY, z);
    roof.castShadow = true; roof.receiveShadow = true;
    w.scene.add(roof);
    const gGeo = new THREE.ShapeGeometry(shape);
    gGeo.rotateY(Math.PI / 2);
    for (const s of [-1, 1]) {
      const gable = new THREE.Mesh(gGeo, endMat);
      gable.position.set(x + s * (bw / 2 - 0.01), baseY, z);
      gable.castShadow = true; gable.receiveShadow = true;
      w.scene.add(gable);
    }
    w.box(len + 0.04, 0.13, 0.26, x, baseY + roofH + 0.02, z, ridgeColor, { collider: false });
  } else {
    const span = bw + overhang * 2, len = bd + overhang * 2;
    shape.moveTo(-span / 2, 0); shape.lineTo(span / 2, 0); shape.lineTo(0, roofH); shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: len, bevelEnabled: false });
    geo.translate(0, 0, -len / 2);
    const roof = new THREE.Mesh(geo, roofMat);
    roof.position.set(x, baseY, z);
    roof.castShadow = true; roof.receiveShadow = true;
    w.scene.add(roof);
    const gGeo = new THREE.ShapeGeometry(shape);
    for (const s of [-1, 1]) {
      const gable = new THREE.Mesh(gGeo, endMat);
      gable.position.set(x, baseY, z + s * (bd / 2 - 0.01));
      gable.castShadow = true; gable.receiveShadow = true;
      w.scene.add(gable);
    }
    w.box(0.26, 0.13, len + 0.04, x, baseY + roofH + 0.02, z, ridgeColor, { collider: false });
  }
}

function addFlatRoof(w, x, z, bw, bd, h, color) {
  const m = w.mat(color, { roughness: 0.86 });
  w.box(bw + 0.7, 0.26, bd + 0.7, x, h + 0.13, z, m, { collider: false });
  const pm = w.mat(0x8b8578, { roughness: 0.9 });
  w.box(bw + 0.7, 0.32, 0.18, x, h + 0.42, z + bd / 2 + 0.26, pm, { collider: false });
  w.box(bw + 0.7, 0.32, 0.18, x, h + 0.42, z - bd / 2 - 0.26, pm, { collider: false });
  w.box(0.18, 0.32, bd + 0.7, x + bw / 2 + 0.26, h + 0.42, z, pm, { collider: false });
  w.box(0.18, 0.32, bd + 0.7, x - bw / 2 - 0.26, h + 0.42, z, pm, { collider: false });
  w.box(1.2, 0.7, 0.9, x + bw * 0.22, h + 0.6, z - bd * 0.18, 0x9aa0a2, { collider: false, matOpts: { metalness: 0.4, roughness: 0.5 } });
}

function createHouse(w, opts) {
  const {
    x, z, bw, bd, h = 3.5, door = 'S', backDoor = false, wallColor = 0xcbbba0,
    roofColor = 0x8a4434, roofType = 'gable', rooms = false, tier = 1,
  } = opts;
  const t = 0.3;
  const wallMat = w.mat(wallColor, { roughness: 0.93 });
  const endMat = w.mat(wallColor, { roughness: 0.93, side: THREE.DoubleSide });
  const trimMat = w.mat(0x4d463b, { roughness: 0.85 });
  const roofMat = w.mat(roofColor, { roughness: 0.8, metalness: 0.1 });

  // 地基与室内地板
  w.box(bw + 0.5, 0.12, bd + 0.5, x, 0.06, z, w.matConcrete, { collider: false, cast: false });
  w.box(bw - 0.55, 0.03, bd - 0.55, x, 0.135, z, 0x8a6a45, { collider: false, cast: false, matOpts: { roughness: 0.88 } });

  const opposite = { N: 'S', S: 'N', E: 'W', W: 'E' }[door];
  for (const side of ['N', 'S', 'E', 'W']) {
    const hasDoor = side === door || (backDoor && side === opposite);
    wallSide(w, x, z, bw, bd, h, t, side, wallMat, {
      door: hasDoor, doorW: 1.85, doorH: 2.4, trimMat, windows: true, kind: 'concrete',
    });
  }

  if (rooms) {
    const px = x + bw * 0.16;
    const gapZ = z + bd * 0.2, gapW = 1.5, gapH = 2.3, pw = 0.22;
    const pz0 = z - bd / 2 + t, pz1 = z + bd / 2 - t;
    const segA = (gapZ - gapW / 2) - pz0;
    const segB = pz1 - (gapZ + gapW / 2);
    if (segA > 0.05) {
      w.box(pw, h, segA, px, h / 2, pz0 + segA / 2, wallMat, { collider: false });
      w.addColliderBox(px - pw / 2, px + pw / 2, pz0, pz0 + segA, 0, h, 'concrete');
    }
    if (segB > 0.05) {
      w.box(pw, h, segB, px, h / 2, gapZ + gapW / 2 + segB / 2, wallMat, { collider: false });
      w.addColliderBox(px - pw / 2, px + pw / 2, gapZ + gapW / 2, pz1, 0, h, 'concrete');
    }
    w.box(pw, h - gapH, gapW, px, gapH + (h - gapH) / 2, gapZ, wallMat, { collider: false });
    w.addColliderBox(px - pw / 2, px + pw / 2, gapZ - gapW / 2, gapZ + gapW / 2, gapH, h, 'concrete');
    w.box(pw + 0.1, gapH + 0.08, 0.1, px, (gapH + 0.08) / 2, gapZ - gapW / 2 - 0.05, trimMat, { collider: false });
    w.box(pw + 0.1, gapH + 0.08, 0.1, px, (gapH + 0.08) / 2, gapZ + gapW / 2 + 0.05, trimMat, { collider: false });
    w.box(pw + 0.1, 0.1, gapW + 0.2, px, gapH + 0.05, gapZ, trimMat, { collider: false });
  }

  if (roofType === 'gable') addGableRoof(w, x, z, bw, bd, h, Math.min(bw, bd) * 0.23, roofMat, endMat, roofColor);
  else addFlatRoof(w, x, z, bw, bd, h, roofColor);

  // 室内木箱
  const crates = [[x - bw / 2 + 1.35, z - bd / 2 + 1.3]];
  if (bw >= 9.5) crates.push([x + bw / 2 - 1.3, z - bd / 2 + 1.3]);
  for (const [cx, cz] of crates) createCrate(w, { x: cx, z: cz, size: 1.05, h: 1.0 });

  // 战利品刷新点
  if (rooms) {
    w.lootSpots.push({ x: x - bw * 0.2, z: z - bd * 0.12, tier });
    w.lootSpots.push({ x: x + bw * 0.33, z: z + bd * 0.14, tier });
  } else {
    w.lootSpots.push({ x: x + bw * 0.2, z: z + bd * 0.16, tier });
    w.lootSpots.push({ x: x - bw * 0.24, z: z - bd * 0.08, tier });
  }
  w.mapBuildings.push({ x, z, w: bw, d: bd, color: '#' + roofColor.toString(16).padStart(6, '0') });
}

function createWarehouse(w, opts) {
  const {
    x, z, bw, bd, h = 6.2, door = 'S', through = false, color = 0x66756b,
    roofColor = 0x4a5358, tier = 2, trimColor = 0xd0a12f,
  } = opts;
  const t = 0.4;
  const tex = w.corrugatedTexture(color, 3);
  const wallMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.72, metalness: 0.22 });
  const endMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.72, metalness: 0.22, side: THREE.DoubleSide });
  const trimMat = w.mat(trimColor, { roughness: 0.6, metalness: 0.25 });
  const roofMat = w.mat(roofColor, { roughness: 0.58, metalness: 0.35 });

  w.box(bw + 0.8, 0.14, bd + 0.8, x, 0.07, z, w.matConcrete, { collider: false, cast: false });
  w.box(bw - 0.7, 0.03, bd - 0.7, x, 0.155, z, 0x7b7d79, { collider: false, cast: false, matOpts: { roughness: 0.92 } });

  const opposite = { N: 'S', S: 'N', E: 'W', W: 'E' }[door];
  for (const side of ['N', 'S', 'E', 'W']) {
    const hasDoor = side === door || (through && side === opposite);
    wallSide(w, x, z, bw, bd, h, t, side, wallMat, {
      door: hasDoor, doorW: 4.6, doorH: 4.3, trimMat, windows: true, windowStrip: true,
      windowY: Math.min(5.1, h - 1.15), kind: 'metal',
    });
  }

  // 承重柱
  const pillarMat = w.mat(0x4a4f52, { metalness: 0.35, roughness: 0.6 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    w.box(0.42, h, 0.42, x + sx * bw * 0.24, h / 2, z + sz * bd * 0.18, pillarMat, { collider: true, kind: 'metal' });
  }

  addGableRoof(w, x, z, bw, bd, h, 1.5, roofMat, endMat, roofColor);

  // 室内木箱
  createCrate(w, { x: x - bw / 2 + 1.7, z: z - bd / 2 + 1.6, size: 1.3, h: 1.2 });
  createCrate(w, { x: x + bw / 2 - 1.7, z: z + bd / 2 - 1.6, size: 1.3, h: 1.2 });
  if (bw >= 18) createCrate(w, { x: x + bw / 2 - 1.7, z: z - bd / 2 + 1.6, size: 1.1, h: 1.0 });

  w.lootSpots.push({ x, z: z + bd * 0.02, tier });
  w.lootSpots.push({ x: x - bw * 0.33, z: z - bd * 0.05, tier });
  w.lootSpots.push({ x: x + bw * 0.33, z: z + bd * 0.05, tier });
  w.lootSpots.push({ x, z: z - bd * 0.28, tier });
  w.mapBuildings.push({ x, z, w: bw, d: bd, color: '#' + color.toString(16).padStart(6, '0') });
}

function createRuins(w, cx, cz) {
  const stone = w.mat(0x9c9483, { roughness: 0.96 });
  const stoneDark = w.mat(0x7f786a, { roughness: 0.96 });
  const addWall = (x, z, ww, dd, hh, m = stone) => {
    w.box(ww, hh, dd, x, hh / 2, z, m, { collider: false });
    w.addColliderBox(x - ww / 2, x + ww / 2, z - dd / 2, z + dd / 2, 0, hh, 'concrete');
  };
  const hw = 9, hd = 6;
  // 南墙（带大缺口）
  addWall(cx - hw + 2.6, cz + hd - 0.3, 5.2, 0.6, 3.4);
  addWall(cx + hw - 1.9, cz + hd - 0.3, 3.8, 0.6, 2.3);
  // 北墙
  addWall(cx - hw + 1.6, cz - hd + 0.3, 3.2, 0.6, 2.2);
  addWall(cx + hw - 2.6, cz - hd + 0.3, 5.2, 0.6, 3.8);
  // 西墙
  addWall(cx - hw + 0.3, cz - hd + 1.4, 0.6, 2.8, 3.9);
  addWall(cx - hw + 0.3, cz + hd - 1.5, 0.6, 3.0, 1.7);
  // 东墙
  addWall(cx + hw - 0.3, cz - hd + 1.7, 0.6, 3.4, 2.8);
  addWall(cx + hw - 0.3, cz + hd - 1.2, 0.6, 2.4, 3.5);
  // 钟楼残骸
  const tx = cx - hw + 2.2, tz = cz - hd + 2.2;
  w.box(4.0, 8.2, 4.0, tx, 4.1, tz, stone, { collider: false });
  w.addColliderBox(tx - 2, tx + 2, tz - 2, tz + 2, 0, 8.2, 'concrete');
  w.box(4.4, 0.35, 4.4, tx, 8.35, tz, stoneDark, { collider: false });
  w.box(2.8, 2.0, 2.8, tx, 9.4, tz, stoneDark, { collider: false });
  w.box(1.4, 1.2, 1.4, tx + 1.2, 10.8, tz - 1.0, stone, { collider: false });
  // 拱窗装饰
  w.box(0.25, 1.8, 1.2, tx + 2.02, 5.2, tz, 0x2b2d2b, { collider: false, cast: false });
  // 碎石堆
  const rubble = [[-5.5, 4.2, 1.4], [2.5, -3.8, 1.0], [6.2, 2.8, 0.9], [-1.8, 2.2, 0.8], [4.6, -4.4, 1.1], [-6.0, 0.5, 0.8]];
  for (const [ox, oz, s] of rubble) {
    w.box(s, s * 0.45, s * 0.8, cx + ox, s * 0.22, cz + oz, stoneDark, { collider: false, rotY: ox * 1.7 });
  }
  createCrate(w, { x: cx - 3.5, z: cz - 3.5, size: 1.15, h: 1.05 });
  createCrate(w, { x: cx + 3.8, z: cz + 3.6, size: 1.2, h: 1.1 });
  w.lootSpots.push({ x: cx - 1.2, z: cz + 1.2, tier: 3 });
  w.lootSpots.push({ x: cx + 5.6, z: cz - 2.4, tier: 3, fixed: 's686' });
  w.lootSpots.push({ x: cx - 1.0, z: cz - 2.8, tier: 3 });
  w.mapBuildings.push({ x: cx, z: cz, w: 18, d: 12, color: '#9c9483' });
}

export function buildCompounds(w) {
  // ---------- 道路 ----------
  w.addRoad(0, 190, 0, -190, 6.6, 'asphalt');
  w.addRoad(0, -52, 48, -72, 5.4, 'dirt');
  w.addRoad(48, -72, 84, -92, 5.4, 'dirt');
  w.addRoad(0, 52, -48, 72, 5.4, 'dirt');
  w.addRoad(-48, 72, -92, 92, 5.4, 'dirt');
  w.addRoad(0, -52, -48, -74, 5.4, 'dirt');
  w.addRoad(-48, -74, -90, -94, 5.4, 'dirt');
  w.addRoad(0, 52, 48, 74, 5.4, 'dirt');
  w.addRoad(48, 74, 90, 98, 5.4, 'dirt');

  // ================= 波城（中心据点） =================
  createHouse(w, { x: -15, z: 8, bw: 10, bd: 8, door: 'E', wallColor: 0xc9b79b, roofColor: 0x964634, tier: 1 });
  createHouse(w, { x: 15, z: 0, bw: 11, bd: 9, door: 'W', wallColor: 0xb9c0b0, roofColor: 0x4d5a64, tier: 1 });
  createHouse(w, { x: -15, z: -15, bw: 9, bd: 9, door: 'E', wallColor: 0xd0c1a4, roofColor: 0x8a5a3a, tier: 1 });
  createHouse(w, { x: 15, z: -17, bw: 12, bd: 8, door: 'W', wallColor: 0xbfae94, roofColor: 0x6e3f33, tier: 1, rooms: true });
  createHouse(w, { x: -21, z: 30, bw: 8, bd: 10, door: 'E', wallColor: 0xd3c5aa, roofColor: 0x7b4c3a, tier: 1, roofType: 'flat' });
  createHouse(w, { x: 19, z: 24, bw: 10, bd: 10, door: 'W', wallColor: 0xc2b49b, roofColor: 0x55636b, tier: 1, rooms: true });
  createWarehouse(w, { x: -16, z: -32, bw: 16, bd: 9, h: 5.6, door: 'E', color: 0x7a6a54, roofColor: 0x4f4a44, tier: 2 });
  createWarehouse(w, { x: 15, z: -32, bw: 15, bd: 10, h: 5.8, door: 'W', color: 0x5f6e68, roofColor: 0x3f484c, tier: 2 });
  w.lootSpots.push({ x: -13.5, z: -28.8, tier: 2, fixed: 'akm' });
  w.lootSpots.push({ x: -21.5, z: -30.0, tier: 2, fixed: 'ump45' });

  createContainer(w, { x: 6.2, z: 22, alongX: false, color: 0x9a4d37 });
  createContainer(w, { x: -6.2, z: -9.5, alongX: false, color: 0x3f6580 });
  createContainer(w, { x: 7.4, z: 9.2, alongX: true, color: 0x4e6b47 });
  createSandbags(w, { x: 5.6, z: 15.2, alongX: false });
  createSandbags(w, { x: -5.6, z: -22.2, alongX: false });
  createCrate(w, { x: 7.8, z: 3.5, size: 1.2, h: 1.1 });
  createCrate(w, { x: -7.8, z: 12.6, size: 1.2, h: 1.1 });
  createCrate(w, { x: 7.0, z: -11.4, size: 1.1, h: 1.0 });
  createCrate(w, { x: -6.8, z: -30.5, size: 1.2, h: 1.1 });
  addSign(w, { text: 'POCHINKI', sub: '波城 · 幸存者广场', x: 7.2, z: 6.2, y: 4.2, rotY: 0, wid: 6.2, hei: 2.32 });

  for (const [x, z] of [[-17, -4], [17, -8], [-17, -22], [17, -24], [-17, -41], [18, -41], [22, 15.8]]) {
    addBotSpawn(w, x, z);
  }

  // ================= 军事基地（东北） =================
  createWarehouse(w, { x: 100, z: -110, bw: 22, bd: 14, h: 6.4, door: 'S', through: true, color: 0x627063, roofColor: 0x454e52, tier: 2 });
  createWarehouse(w, { x: 124, z: -96, bw: 16, bd: 22, h: 6.4, door: 'W', color: 0x5a6872, roofColor: 0x3e464a, tier: 2 });
  createHouse(w, { x: 92, z: -88, bw: 12, bd: 8, door: 'S', wallColor: 0x7d8776, roofColor: 0x4a524e, tier: 2, rooms: true });
  createHouse(w, { x: 122, z: -124, bw: 12, bd: 8, door: 'S', wallColor: 0x7d8776, roofColor: 0x4a524e, tier: 2 });
  createWatchtower(w, { x: 112, z: -85 });
  createContainer(w, { x: 112, z: -120.5, alongX: true, color: 0x4c6b4d });
  createContainer(w, { x: 112, z: -120.5, alongX: true, color: 0x8a6b3c, y: 2.6, collide: false });
  createContainer(w, { x: 84.5, z: -114, alongX: false, color: 0x8f4a35 });
  createContainer(w, { x: 133.5, z: -114, alongX: true, color: 0x3f6580 });
  createTent(w, { x: 106, z: -94, bw: 5, bd: 6, color: 0x4e5c3d });
  createTent(w, { x: 83.5, z: -96, bw: 4.6, bd: 5.6, color: 0x566044 });
  createSandbags(w, { x: 113.4, z: -101.5, alongX: true });
  createSandbags(w, { x: 100, z: -99.5, alongX: true });
  createCrate(w, { x: 88.6, z: -97.5, size: 1.25, h: 1.1 });
  createCrate(w, { x: 128.5, z: -103.5, size: 1.25, h: 1.1 });
  w.lootSpots.push({ x: 103.8, z: -113.2, tier: 2, fixed: 'kar98k' });
  w.lootSpots.push({ x: 100, z: -106.5, tier: 2, fixed: 'm416' });
  w.lootSpots.push({ x: 91.8, z: -106.2, tier: 2, fixed: 's686' });
  addSign(w, { text: 'MILITARY BASE', sub: '军事基地 · 高风险高回报', x: 78, z: -88, y: 4.6, rotY: -1.05, wid: 7.2, hei: 2.7, accent: '#c9d44a' });

  for (const [x, z] of [[100, -96], [111, -98.5], [126, -114], [90, -124], [136, -92], [108, -82], [82, -104]]) {
    addBotSpawn(w, x, z);
  }

  // ================= 农场（西南） =================
  createHouse(w, { x: -108, z: 92, bw: 12, bd: 9, door: 'E', wallColor: 0xc9b595, roofColor: 0x8c4a36, tier: 1, rooms: true });
  createWarehouse(w, { x: -124, z: 110, bw: 16, bd: 12, h: 5.6, door: 'E', color: 0x7a4f3a, roofColor: 0x4d3a30, tier: 2 });
  createSilo(w, { x: -97, z: 113, r: 2.2, h: 9 });
  createHayBale(w, { x: -100, z: 102.5, rotY: 0.3 });
  createHayBale(w, { x: -102.6, z: 104.6, rotY: 1.2 });
  createHayBale(w, { x: -103.2, z: 102.2, rotY: 0.7 });
  createSandbags(w, { x: -102, z: 112, alongX: false });
  createContainer(w, { x: -110, z: 130, alongX: true, color: 0x3f6580 });
  createCrate(w, { x: -116, z: 100, size: 1.2, h: 1.1 });
  createCrate(w, { x: -91, z: 103, size: 1.2, h: 1.1 });
  addSign(w, { text: 'FARM', sub: '老农场 · 麦田与谷仓', x: -86, z: 87, y: 4.2, rotY: 2.05, wid: 6.0, hei: 2.25, bg: '#2b2419', accent: '#d7b34a' });

  for (const [x, z] of [[-98, 96], [-118, 98], [-112, 120], [-134, 100], [-90, 106]]) {
    addBotSpawn(w, x, z);
  }

  // ================= 废墟（西北） =================
  createRuins(w, -105, -105);
  createContainer(w, { x: -86, z: -112, alongX: false, color: 0x6a5a48 });
  createContainer(w, { x: -112, z: -122, alongX: true, color: 0x3f6580 });
  createContainer(w, { x: -118, z: -102, alongX: false, color: 0x8f4a35 });
  createSandbags(w, { x: -94, z: -110, alongX: false });
  createCrate(w, { x: -92, z: -101, size: 1.2, h: 1.1 });
  addSign(w, { text: 'RUINS', sub: '废墟 · 残垣断壁', x: -84, z: -86, y: 4.2, rotY: 1.1, wid: 6.0, hei: 2.25, bg: '#262421', accent: '#b7a27a' });

  for (const [x, z] of [[-88, -102], [-102, -90], [-120, -94], [-122, -116], [-98, -120]]) {
    addBotSpawn(w, x, z);
  }

  // ================= 码头（东南） =================
  createWarehouse(w, { x: 112, z: 100, bw: 18, bd: 12, h: 6.2, door: 'W', through: true, color: 0x5d6a72, roofColor: 0x40484c, tier: 2 });
  createHouse(w, { x: 92, z: 118, bw: 10, bd: 8, door: 'N', wallColor: 0xc4b59c, roofColor: 0x6f4a3c, tier: 1, rooms: true });
  createContainer(w, { x: 100, z: 90, alongX: true, color: 0x9a4d37 });
  createContainer(w, { x: 124, z: 112, alongX: false, color: 0x3f6580 });
  createContainer(w, { x: 124, z: 112, alongX: false, color: 0x4e6b47, y: 2.6, collide: false });
  createContainer(w, { x: 96, z: 132, alongX: true, color: 0x8a6b3c });
  createContainer(w, { x: 84, z: 124, alongX: false, color: 0x6a5a48 });
  createWatchtower(w, { x: 128, z: 94 });
  createTent(w, { x: 98, z: 100, bw: 5, bd: 6, color: 0x4e5c3d });
  createSandbags(w, { x: 110, z: 108.5, alongX: true });
  createCrate(w, { x: 86, z: 108, size: 1.2, h: 1.1 });
  addSign(w, { text: 'PORT', sub: '集装箱码头 · 货运仓库', x: 84, z: 96, y: 4.3, rotY: -2.09, wid: 6.0, hei: 2.25, bg: '#1a2830', accent: '#4fa3d1' });

  for (const [x, z] of [[98, 108], [126, 102], [114, 112], [84, 112], [108, 126]]) {
    addBotSpawn(w, x, z);
  }
}

function addBotSpawn(w, x, z) {
  let p = { x, z };
  if (!w.isFree(x, z, 0.7)) {
    p = w.randomFreePoint(x, z, 7, w.rng, 0.85);
  }
  w.botSpawns.push(p);
}
