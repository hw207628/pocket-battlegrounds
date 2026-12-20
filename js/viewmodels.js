// 程序化第一人称枪械模型（独立渲染层，避免穿墙）
import * as THREE from '../vendor/three.module.min.js';

let flashTex = null;

function getFlashTexture() {
  if (flashTex) return flashTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,240,1)');
  grad.addColorStop(0.22, 'rgba(255,228,150,0.95)');
  grad.addColorStop(0.5, 'rgba(255,160,60,0.5)');
  grad.addColorStop(1, 'rgba(255,120,20,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  // 十字星芒
  g.strokeStyle = 'rgba(255,235,170,0.85)';
  g.lineWidth = 3;
  g.beginPath(); g.moveTo(4, 32); g.lineTo(60, 32); g.moveTo(32, 4); g.lineTo(32, 60); g.stroke();
  flashTex = new THREE.CanvasTexture(c);
  flashTex.colorSpace = THREE.SRGBColorSpace;
  return flashTex;
}

function box(g, w, h, d, x, y, z, mat, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  g.add(m);
  return m;
}

function cyl(g, r1, r2, len, x, y, z, mat, rx = Math.PI / 2, seg = 10) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, len, seg), mat);
  m.position.set(x, y, z);
  m.rotation.x = rx;
  g.add(m);
  return m;
}

function addSights(g, metal, zRear, zFront, y = 0.085) {
  box(g, 0.05, 0.035, 0.05, 0, y, zRear, metal);
  box(g, 0.012, 0.05, 0.012, -0.016, y + 0.038, zRear, metal);
  box(g, 0.012, 0.05, 0.012, 0.016, y + 0.038, zRear, metal);
  box(g, 0.014, 0.055, 0.018, 0, y + 0.02, zFront, metal);
}

function addRail(g, metal, len, x, y, z) {
  box(g, 0.05, 0.018, len, x, y, z, metal);
  for (let i = 0; i < Math.floor(len / 0.06); i++) {
    box(g, 0.056, 0.012, 0.022, x, y + 0.012, z - len / 2 + 0.04 + i * 0.06, metal);
  }
}

export function buildViewmodel(defId, mats) {
  const g = new THREE.Group();
  const { metal, metalLight, polymer, wood, sight } = mats;
  let muzzleZ = -0.9, muzzleY = 0.035;

  if (defId === 'm416') {
    box(g, 0.088, 0.115, 0.42, 0, 0.02, 0.02, metal);
    box(g, 0.08, 0.09, 0.34, 0, 0.025, -0.35, polymer);
    addRail(g, metalLight, 0.34, 0, 0.082, -0.35);
    addRail(g, metalLight, 0.2, 0, 0.082, 0.04);
    cyl(g, 0.017, 0.017, 0.36, 0, 0.03, -0.68, metal);
    cyl(g, 0.028, 0.026, 0.09, 0, 0.03, -0.88, metalLight);
    box(g, 0.07, 0.12, 0.26, 0, -0.005, 0.36, polymer);
    box(g, 0.085, 0.145, 0.045, 0, -0.015, 0.5, polymer);
    cyl(g, 0.024, 0.024, 0.18, 0, 0.03, 0.25, metal);
    box(g, 0.055, 0.14, 0.075, 0, -0.115, 0.14, polymer, -0.28);
    box(g, 0.06, 0.21, 0.095, 0, -0.155, -0.07, metal, 0.16);
    box(g, 0.055, 0.13, 0.055, 0, -0.09, -0.34, polymer, 0.05);
    box(g, 0.066, 0.02, 0.09, 0, 0.085, 0.14, metal);
    addSights(g, metalLight, 0.14, -0.5, 0.095);
    muzzleZ = -0.93; muzzleY = 0.03;
  } else if (defId === 'akm') {
    box(g, 0.088, 0.115, 0.4, 0, 0.02, 0.04, metal);
    box(g, 0.084, 0.095, 0.36, 0, 0.02, -0.33, wood);
    box(g, 0.06, 0.05, 0.26, 0, 0.088, -0.32, metal);
    cyl(g, 0.017, 0.017, 0.34, 0, 0.03, -0.68, metal);
    cyl(g, 0.03, 0.024, 0.1, 0, 0.03, -0.89, metalLight);
    box(g, 0.075, 0.125, 0.34, 0, -0.02, 0.39, wood, 0.08);
    box(g, 0.082, 0.15, 0.05, 0, -0.045, 0.57, wood, 0.08);
    box(g, 0.058, 0.14, 0.08, 0, -0.12, 0.15, wood, -0.3);
    box(g, 0.062, 0.22, 0.1, 0, -0.165, -0.06, metal, 0.34);
    box(g, 0.05, 0.075, 0.05, 0, 0.075, -0.14, metal);
    addSights(g, metalLight, 0.18, -0.56, 0.105);
    muzzleZ = -0.94; muzzleY = 0.03;
  } else if (defId === 'ump45') {
    box(g, 0.092, 0.135, 0.38, 0, 0.02, 0.02, polymer);
    box(g, 0.074, 0.07, 0.2, 0, 0.06, -0.25, metal);
    cyl(g, 0.022, 0.022, 0.22, 0, 0.03, -0.42, metal);
    cyl(g, 0.04, 0.04, 0.26, 0, 0.03, -0.63, metalLight);
    box(g, 0.065, 0.11, 0.24, 0, 0.0, 0.32, polymer);
    box(g, 0.08, 0.14, 0.045, 0, -0.01, 0.45, polymer);
    box(g, 0.06, 0.24, 0.085, 0, -0.18, -0.04, metal, 0.04);
    box(g, 0.056, 0.14, 0.075, 0, -0.115, 0.16, polymer, -0.24);
    box(g, 0.05, 0.13, 0.055, 0, -0.09, -0.23, polymer, 0.06);
    addRail(g, metalLight, 0.32, 0, 0.095, -0.02);
    addSights(g, metalLight, 0.12, -0.26, 0.1);
    muzzleZ = -0.78; muzzleY = 0.03;
  } else if (defId === 's686') {
    box(g, 0.09, 0.075, 0.34, 0, -0.01, -0.2, wood);
    cyl(g, 0.024, 0.024, 0.78, -0.024, 0.04, -0.36, metal);
    cyl(g, 0.024, 0.024, 0.78, 0.024, 0.04, -0.36, metal);
    cyl(g, 0.03, 0.03, 0.035, -0.024, 0.04, -0.76, metalLight);
    cyl(g, 0.03, 0.03, 0.035, 0.024, 0.04, -0.76, metalLight);
    box(g, 0.085, 0.105, 0.22, 0, 0.02, 0.1, metal);
    box(g, 0.078, 0.13, 0.36, 0, -0.045, 0.35, wood, 0.1);
    box(g, 0.085, 0.16, 0.05, 0, -0.075, 0.53, wood, 0.1);
    box(g, 0.03, 0.03, 0.06, 0, 0.085, 0.08, metalLight);
    box(g, 0.012, 0.02, 0.02, 0, 0.075, -0.7, sight);
    muzzleZ = -0.79; muzzleY = 0.04;
  } else if (defId === 'kar98k') {
    box(g, 0.078, 0.105, 0.72, 0, -0.005, 0.08, wood);
    box(g, 0.085, 0.16, 0.24, 0, -0.045, 0.46, wood, 0.1);
    box(g, 0.086, 0.155, 0.05, 0, -0.06, 0.58, wood, 0.1);
    box(g, 0.07, 0.08, 0.26, 0, 0.045, 0.05, metal);
    cyl(g, 0.018, 0.018, 0.74, 0, 0.05, -0.46, metal);
    cyl(g, 0.024, 0.024, 0.06, 0, 0.05, -0.84, metalLight);
    // 枪栓
    cyl(g, 0.013, 0.013, 0.14, 0.08, 0.06, 0.12, metalLight, 0, 8);
    const bolt = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 6), metalLight);
    bolt.position.set(0.155, 0.06, 0.12);
    g.add(bolt);
    // 瞄准镜
    cyl(g, 0.045, 0.045, 0.36, 0, 0.155, -0.04, metal);
    cyl(g, 0.055, 0.045, 0.07, 0, 0.155, -0.24, metal);
    cyl(g, 0.055, 0.045, 0.07, 0, 0.155, 0.16, metal);
    cyl(g, 0.05, 0.05, 0.012, 0, 0.155, -0.283, sight);
    box(g, 0.03, 0.055, 0.03, 0, 0.105, -0.1, metalLight);
    box(g, 0.03, 0.055, 0.03, 0, 0.105, 0.06, metalLight);
    box(g, 0.02, 0.03, 0.02, 0, 0.2, -0.04, metalLight);
    muzzleZ = -0.88; muzzleY = 0.05;
  } else { // p92
    box(g, 0.068, 0.078, 0.3, 0, 0.04, 0, metal);
    box(g, 0.062, 0.052, 0.22, 0, -0.012, 0.03, polymer);
    cyl(g, 0.018, 0.018, 0.1, 0, 0.04, -0.19, metalLight);
    box(g, 0.062, 0.2, 0.105, 0, -0.105, 0.1, polymer, -0.22);
    box(g, 0.02, 0.055, 0.05, 0, -0.055, -0.01, metal);
    box(g, 0.016, 0.03, 0.03, 0, 0.088, -0.12, sight);
    box(g, 0.04, 0.03, 0.03, 0, 0.088, 0.11, metalLight);
    muzzleZ = -0.26; muzzleY = 0.04;
  }

  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, muzzleY, muzzleZ);
  g.add(muzzle);

  const flash = new THREE.Sprite(new THREE.SpriteMaterial({
    map: getFlashTexture(), color: 0xffffff, transparent: true, opacity: 1,
    blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, toneMapped: false,
  }));
  flash.position.set(0, 0, -0.08);
  flash.scale.set(0.3, 0.3, 1);
  flash.visible = false;
  muzzle.add(flash);

  g.scale.setScalar(0.8);
  return { group: g, muzzle, flash };
}
