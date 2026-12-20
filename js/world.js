// 战场世界：地形、天空、光照、道路与碰撞查询
import * as THREE from '../vendor/three.module.min.js';
import { MAP, mulberry32, clamp } from './config.js';
import { buildCompounds } from './structures.js';
import { buildNature } from './nature.js';

const SUN_OFFSET = new THREE.Vector3(-70, 108, 50);

function canvas2d(size) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return [c, c.getContext('2d')];
}

function hexToRgbStr(hex) {
  return `${(hex >> 16) & 255},${(hex >> 8) & 255},${hex & 255}`;
}

export class World {
  constructor(scene) {
    this.scene = scene;
    this.boxes = [];
    this.circles = [];
    this.mapBuildings = [];
    this.mapRoads = [];
    this.mapLabels = [];
    this.lootSpots = [];
    this.botSpawns = [];
    this.matCache = new Map();
    this.rng = mulberry32(20261220);
    this.build();
  }

  // ================= 纹理 =================
  makeTex(canvas, repeatX = 1, repeatY = 1, aniso = 8) {
    const t = new THREE.CanvasTexture(canvas);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeatX, repeatY);
    t.anisotropy = aniso;
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  grassTexture() {
    const [c, g] = canvas2d(256);
    g.fillStyle = '#5c7b3b';
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 26; i++) {
      g.fillStyle = `rgba(${Math.random() < 0.5 ? '64,92,38' : '118,142,66'},0.12)`;
      g.beginPath();
      g.ellipse(Math.random() * 256, Math.random() * 256, 14 + Math.random() * 34, 9 + Math.random() * 24, Math.random() * 3, 0, Math.PI * 2);
      g.fill();
    }
    for (let i = 0; i < 11000; i++) {
      const t = Math.random();
      g.fillStyle = t < 0.45
        ? `rgba(44,70,26,${0.08 + Math.random() * 0.2})`
        : t < 0.86
          ? `rgba(130,158,76,${0.06 + Math.random() * 0.16})`
          : `rgba(166,170,88,${0.05 + Math.random() * 0.1})`;
      g.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 3, 1 + Math.random() * 3);
    }
    return this.makeTex(c, 52, 52, 8);
  }

  dirtTexture() {
    const [c, g] = canvas2d(256);
    g.fillStyle = '#8a7657';
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 6000; i++) {
      g.fillStyle = Math.random() < 0.5
        ? `rgba(70,56,38,${0.08 + Math.random() * 0.16})`
        : `rgba(176,156,120,${0.06 + Math.random() * 0.14})`;
      g.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 3, 1 + Math.random() * 3);
    }
    // 两条车辙
    for (const cx of [72, 184]) {
      const grad = g.createLinearGradient(cx - 26, 0, cx + 26, 0);
      grad.addColorStop(0, 'rgba(70,56,38,0)');
      grad.addColorStop(0.5, 'rgba(70,56,38,0.35)');
      grad.addColorStop(1, 'rgba(70,56,38,0)');
      g.fillStyle = grad;
      g.fillRect(cx - 26, 0, 52, 256);
    }
    return this.makeTex(c, 1, 1, 8);
  }

  asphaltTexture() {
    const [c, g] = canvas2d(256);
    g.fillStyle = '#4b4e52';
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 7000; i++) {
      g.fillStyle = Math.random() < 0.5
        ? `rgba(28,30,32,${0.1 + Math.random() * 0.2})`
        : `rgba(140,142,140,${0.05 + Math.random() * 0.12})`;
      g.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 2, 1 + Math.random() * 2);
    }
    g.fillStyle = 'rgba(232,226,200,0.72)';
    for (let y = 8; y < 256; y += 128) g.fillRect(123, y, 10, 62);
    g.strokeStyle = 'rgba(25,25,25,0.4)';
    g.lineWidth = 1.4;
    for (let i = 0; i < 5; i++) {
      g.beginPath();
      let x = Math.random() * 256, y = Math.random() * 256;
      g.moveTo(x, y);
      for (let k = 0; k < 4; k++) { x += (Math.random() - 0.5) * 40; y += Math.random() * 26; g.lineTo(x, y); }
      g.stroke();
    }
    return this.makeTex(c, 1, 1, 8);
  }

  corrugatedTexture(baseHex, repeatX = 3) {
    const [c, g] = canvas2d(64);
    const rgb = hexToRgbStr(baseHex);
    for (let x = 0; x < 64; x++) {
      const s = Math.sin((x / 64) * Math.PI * 2 * 6);
      const k = s > 0 ? 1 + s * 0.22 : 1 + s * 0.3;
      g.fillStyle = `rgb(${Math.round(((baseHex >> 16) & 255) * k)},${Math.round(((baseHex >> 8) & 255) * k)},${Math.round((baseHex & 255) * k)})`;
      g.fillRect(x, 0, 1, 64);
    }
    g.fillStyle = 'rgba(40,30,20,0.12)';
    for (let i = 0; i < 12; i++) g.fillRect(Math.random() * 64, Math.random() * 64, 1 + Math.random() * 4, 2 + Math.random() * 10);
    const t = this.makeTex(c, repeatX, 1, 4);
    t.userData = { rgb };
    return t;
  }

  woodTexture() {
    const [c, g] = canvas2d(128);
    g.fillStyle = '#8b6a3d';
    g.fillRect(0, 0, 128, 128);
    for (let y = 0; y < 128; y += 16) {
      g.fillStyle = `rgba(50,32,14,${0.25 + Math.random() * 0.2})`;
      g.fillRect(0, y, 128, 2);
      for (let i = 0; i < 14; i++) {
        g.fillStyle = `rgba(${Math.random() < 0.5 ? '60,40,18' : '190,156,104'},${0.05 + Math.random() * 0.12})`;
        g.fillRect(Math.random() * 128, y + 2 + Math.random() * 12, 8 + Math.random() * 30, 1);
      }
    }
    return this.makeTex(c, 1, 1, 4);
  }

  concreteTexture() {
    const [c, g] = canvas2d(128);
    g.fillStyle = '#a8a297';
    g.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 2600; i++) {
      g.fillStyle = Math.random() < 0.5
        ? `rgba(70,68,62,${0.05 + Math.random() * 0.14})`
        : `rgba(220,214,200,${0.04 + Math.random() * 0.1})`;
      g.fillRect(Math.random() * 128, Math.random() * 128, 1 + Math.random() * 2, 1 + Math.random() * 2);
    }
    g.strokeStyle = 'rgba(60,56,50,0.22)';
    g.lineWidth = 1;
    for (let i = 0; i < 4; i++) {
      g.beginPath();
      let x = Math.random() * 128, y = Math.random() * 128;
      g.moveTo(x, y);
      for (let k = 0; k < 3; k++) { x += (Math.random() - 0.5) * 36; y += Math.random() * 24; g.lineTo(x, y); }
      g.stroke();
    }
    return this.makeTex(c, 1, 1, 4);
  }

  patchTexture() {
    const [c, g] = canvas2d(256);
    const grad = g.createRadialGradient(128, 128, 20, 128, 128, 126);
    grad.addColorStop(0, 'rgba(142,122,88,0.88)');
    grad.addColorStop(0.55, 'rgba(132,114,82,0.6)');
    grad.addColorStop(1, 'rgba(120,104,74,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 256, 256);
    g.globalCompositeOperation = 'source-atop';
    for (let i = 0; i < 3000; i++) {
      g.fillStyle = Math.random() < 0.5 ? 'rgba(86,70,46,0.22)' : 'rgba(188,168,128,0.18)';
      g.fillRect(Math.random() * 256, Math.random() * 256, 2 + Math.random() * 4, 2 + Math.random() * 4);
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }

  signTexture(text, sub, bg = '#1d2a23', fg = '#f2e7c9', accent = '#e9a23b') {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 192;
    const g = c.getContext('2d');
    g.fillStyle = bg;
    g.fillRect(0, 0, 512, 192);
    g.strokeStyle = accent;
    g.lineWidth = 8;
    g.strokeRect(9, 9, 494, 174);
    g.fillStyle = accent;
    g.fillRect(9, 9, 14, 174);
    g.fillStyle = fg;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = 'bold 68px "Microsoft YaHei", "PingFang SC", "Arial Black", sans-serif';
    g.fillText(text, 262, 78);
    g.fillStyle = 'rgba(242,231,201,0.82)';
    g.font = 'bold 26px "Microsoft YaHei", "PingFang SC", sans-serif';
    g.fillText(sub, 262, 142);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  }

  // ================= 材质 =================
  mat(color, opts = {}) {
    const key = color + '|' + JSON.stringify(opts);
    if (this.matCache.has(key)) return this.matCache.get(key);
    const m = new THREE.MeshStandardMaterial({ color, roughness: 0.86, metalness: 0.03, ...opts });
    this.matCache.set(key, m);
    return m;
  }

  // ================= 场景搭建 =================
  build() {
    this.tex = {
      grass: this.grassTexture(),
      dirt: this.dirtTexture(),
      asphalt: this.asphaltTexture(),
      wood: this.woodTexture(),
      concrete: this.concreteTexture(),
      patch: this.patchTexture(),
    };
    this.matWood = new THREE.MeshStandardMaterial({ map: this.tex.wood, roughness: 0.9, metalness: 0 });
    this.matConcrete = new THREE.MeshStandardMaterial({ map: this.tex.concrete, roughness: 0.94, metalness: 0.02 });
    this.matGlass = this.mat(0x223640, { roughness: 0.18, metalness: 0.65, emissive: 0x08141b, emissiveIntensity: 0.7 });
    this.matTrim = this.mat(0x4d463b, { roughness: 0.85 });
    this.matDarkMetal = this.mat(0x30353a, { roughness: 0.55, metalness: 0.55 });
    this.addSkyAndLights();
    this.addTerrain();
    buildCompounds(this);
    buildNature(this);
    this.mapLabels.push({ x: 0, z: 0, name: '波城' });
    this.mapLabels.push({ x: 110, z: -105, name: '军事基地' });
    this.mapLabels.push({ x: -110, z: 100, name: '农场' });
    this.mapLabels.push({ x: -105, z: -105, name: '废墟' });
    this.mapLabels.push({ x: 108, z: 106, name: '码头' });
  }

  addSkyAndLights() {
    const scene = this.scene;
    const sunDir = new THREE.Vector3(-0.52, 0.78, 0.36).normalize();
    const skyGeo = new THREE.SphereGeometry(900, 32, 16);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        topColor: { value: new THREE.Vector3(0.21, 0.45, 0.74) },
        horizonColor: { value: new THREE.Vector3(0.8, 0.88, 0.92) },
        bottomColor: { value: new THREE.Vector3(0.84, 0.88, 0.88) },
        sunDir: { value: sunDir },
        sunColor: { value: new THREE.Vector3(1.0, 0.93, 0.76) },
      },
      vertexShader: `
        varying vec3 vWorldPosition;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPosition = wp.xyz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 topColor; uniform vec3 horizonColor; uniform vec3 bottomColor;
        uniform vec3 sunDir; uniform vec3 sunColor;
        varying vec3 vWorldPosition;
        void main() {
          vec3 dir = normalize(vWorldPosition);
          float h = dir.y;
          vec3 col = mix(horizonColor, topColor, smoothstep(0.0, 0.6, h));
          col = mix(bottomColor, col, smoothstep(-0.2, 0.0, h));
          float s = max(dot(dir, normalize(sunDir)), 0.0);
          col += sunColor * pow(s, 220.0) * 1.8;
          col += sunColor * pow(s, 10.0) * 0.2;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const sky = new THREE.Mesh(skyGeo, skyMat);
    sky.renderOrder = -10;
    sky.frustumCulled = false;
    scene.add(sky);
    this.sky = sky;

    // 太阳光晕
    const [c, g] = canvas2d(128);
    const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, 'rgba(255,250,230,1)');
    grad.addColorStop(0.2, 'rgba(255,238,190,0.85)');
    grad.addColorStop(0.5, 'rgba(255,220,150,0.28)');
    grad.addColorStop(1, 'rgba(255,210,130,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
    const sunTex = new THREE.CanvasTexture(c);
    sunTex.colorSpace = THREE.SRGBColorSpace;
    const sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: sunTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false,
    }));
    sunSprite.position.copy(sunDir).multiplyScalar(820);
    sunSprite.scale.set(230, 230, 1);
    scene.add(sunSprite);

    scene.background = new THREE.Color(0xbdd7e6);
    scene.fog = new THREE.Fog(0xc6dbe6, 100, 640);

    const hemi = new THREE.HemisphereLight(0xd6e8ff, 0x707a56, 1.2);
    scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xfff0d4, 2.7);
    sun.position.copy(SUN_OFFSET);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -85;
    sun.shadow.camera.right = 85;
    sun.shadow.camera.top = 85;
    sun.shadow.camera.bottom = -85;
    sun.shadow.camera.near = 5;
    sun.shadow.camera.far = 320;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.035;
    scene.add(sun);
    scene.add(sun.target);
    this.sun = sun;
  }

  addTerrain() {
    const scene = this.scene;
    // 海洋
    const sea = new THREE.Mesh(
      new THREE.PlaneGeometry(4000, 4000),
      new THREE.MeshStandardMaterial({ color: 0x2e6f8e, roughness: 0.32, metalness: 0.25 })
    );
    sea.rotation.x = -Math.PI / 2;
    sea.position.y = -0.42;
    sea.receiveShadow = true;
    scene.add(sea);

    // 沙滩
    const sand = new THREE.Mesh(
      new THREE.PlaneGeometry(680, 680),
      this.mat(0xcbb98f, { roughness: 1 })
    );
    sand.rotation.x = -Math.PI / 2;
    sand.position.y = -0.08;
    sand.receiveShadow = true;
    scene.add(sand);

    // 草地
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(620, 620),
      new THREE.MeshStandardMaterial({ map: this.tex.grass, roughness: 1, metalness: 0 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = 0;
    ground.receiveShadow = true;
    scene.add(ground);
    this.ground = ground;

    // 建筑群泥地
    for (const [x, z, size] of [[0, -6, 118], [108, -104, 98], [-110, 102, 92], [-104, -104, 84], [108, 108, 92]]) {
      const patch = new THREE.Mesh(
        new THREE.PlaneGeometry(size, size),
        new THREE.MeshStandardMaterial({ map: this.tex.patch, transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })
      );
      patch.rotation.x = -Math.PI / 2;
      patch.position.set(x, 0.012, z);
      patch.receiveShadow = true;
      patch.renderOrder = 1;
      scene.add(patch);
    }
  }

  addRoad(x1, z1, x2, z2, width = 6, type = 'dirt') {
    const dx = x2 - x1, dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    const geo = new THREE.PlaneGeometry(width, len);
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * (len / 8));
    const map = type === 'asphalt' ? this.tex.asphalt : this.tex.dirt;
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
      map, roughness: 0.96, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    }));
    mesh.rotation.set(-Math.PI / 2, 0, Math.atan2(-dx, -dz));
    mesh.position.set((x1 + x2) / 2, 0.024, (z1 + z2) / 2);
    mesh.receiveShadow = true;
    mesh.renderOrder = 2;
    this.scene.add(mesh);
    this.mapRoads.push({ x1, z1, x2, z2, width, type });
    return mesh;
  }

  // ================= 碰撞与查询 =================
  addColliderBox(minX, maxX, minZ, maxZ, minY, maxY, kind = 'concrete') {
    this.boxes.push({ minX, maxX, minZ, maxZ, minY, maxY, kind });
  }

  addColliderCircle(x, z, r, minY, maxY, kind = 'wood') {
    this.circles.push({ x, z, r, minY, maxY, kind });
  }

  box(w, h, d, x, y, z, colorOrMat, opts = {}) {
    const material = typeof colorOrMat === 'number' ? this.mat(colorOrMat, opts.matOpts) : colorOrMat;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.position.set(x, y, z);
    if (opts.rotY) mesh.rotation.y = opts.rotY;
    if (opts.rotX) mesh.rotation.x = opts.rotX;
    if (opts.rotZ) mesh.rotation.z = opts.rotZ;
    mesh.castShadow = opts.cast !== false;
    mesh.receiveShadow = opts.receive !== false;
    this.scene.add(mesh);
    if (opts.collider) {
      let hw = w / 2, hd = d / 2;
      if (opts.rotY) {
        const c = Math.abs(Math.cos(opts.rotY)), s = Math.abs(Math.sin(opts.rotY));
        hw = (w * c + d * s) / 2;
        hd = (w * s + d * c) / 2;
      }
      this.addColliderBox(x - hw, x + hw, z - hd, z + hd, y - h / 2, y + h / 2, opts.kind || 'concrete');
    }
    return mesh;
  }

  isFree(x, z, r = 0.6) {
    for (const b of this.boxes) {
      if (x > b.minX - r && x < b.maxX + r && z > b.minZ - r && z < b.maxZ + r) return false;
    }
    for (const c of this.circles) {
      const dx = x - c.x, dz = z - c.z, rr = r + c.r;
      if (dx * dx + dz * dz < rr * rr) return false;
    }
    return true;
  }

  randomFreePoint(cx, cz, radius, rng = Math.random, clearance = 0.8) {
    for (let i = 0; i < 60; i++) {
      const a = rng() * Math.PI * 2;
      const d = Math.sqrt(rng()) * radius;
      const x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
      if (Math.hypot(x, z) > MAP.boundRadius - 5) continue;
      if (this.isFree(x, z, clearance)) return { x, z };
    }
    return { x: cx, z: cz };
  }

  // 圆柱体角色移动：先移动再推出障碍
  moveCircle(pos, dx, dz, radius) {
    const startX = pos.x, startZ = pos.z;
    pos.x += dx;
    pos.z += dz;
    let hit = false;
    for (let iter = 0; iter < 3; iter++) {
      let moved = false;
      for (const b of this.boxes) {
        if (pos.x < b.minX - radius || pos.x > b.maxX + radius || pos.z < b.minZ - radius || pos.z > b.maxZ + radius) continue;
        const cx = clamp(pos.x, b.minX, b.maxX);
        const cz = clamp(pos.z, b.minZ, b.maxZ);
        let ox = pos.x - cx, oz = pos.z - cz;
        const d2 = ox * ox + oz * oz;
        if (d2 >= radius * radius) continue;
        if (d2 > 1e-8) {
          const d = Math.sqrt(d2);
          const push = radius - d;
          pos.x += (ox / d) * push;
          pos.z += (oz / d) * push;
        } else {
          // 圆心位于盒子内部：沿最近边推出
          const dl = pos.x - b.minX, dr = b.maxX - pos.x, dn = pos.z - b.minZ, df = b.maxZ - pos.z;
          const m = Math.min(dl, dr, dn, df);
          if (m === dl) pos.x = b.minX - radius;
          else if (m === dr) pos.x = b.maxX + radius;
          else if (m === dn) pos.z = b.minZ - radius;
          else pos.z = b.maxZ + radius;
        }
        hit = true; moved = true;
      }
      for (const c of this.circles) {
        const ox = pos.x - c.x, oz = pos.z - c.z;
        const minD = radius + c.r;
        const d2 = ox * ox + oz * oz;
        if (d2 >= minD * minD) continue;
        const d = Math.sqrt(d2) || 0.0001;
        const push = minD - d;
        pos.x += (ox / d) * push;
        pos.z += (oz / d) * push;
        hit = true; moved = true;
      }
      if (!moved) break;
    }
    // 世界边界
    const r = Math.hypot(pos.x, pos.z);
    if (r > MAP.boundRadius) {
      pos.x = (pos.x / r) * MAP.boundRadius;
      pos.z = (pos.z / r) * MAP.boundRadius;
      hit = true;
    }
    return { hit, movedDist: Math.hypot(pos.x - startX, pos.z - startZ) };
  }

  // 射线检测：世界几何（地面、盒子、圆柱）
  worldRaycast(origin, dir, maxDist = 500, opts = {}) {
    let best = null;
    let bestT = maxDist;
    const o = origin, d = dir;

    if (!opts.noGround && d.y < -1e-6) {
      const t = -o.y / d.y;
      if (t > 0.001 && t < bestT) {
        bestT = t;
        best = { t, kind: 'ground', normal: new THREE.Vector3(0, 1, 0) };
      }
    }

    // AABB
    for (const b of this.boxes) {
      let tmin = 0, tmax = bestT, hitAxis = -1, hitSign = 0;
      let ok = true;
      for (let a = 0; a < 3; a++) {
        const oo = a === 0 ? o.x : a === 1 ? o.y : o.z;
        const dd = a === 0 ? d.x : a === 1 ? d.y : d.z;
        const mn = a === 0 ? b.minX : a === 1 ? b.minY : b.minZ;
        const mx = a === 0 ? b.maxX : a === 1 ? b.maxY : b.maxZ;
        if (Math.abs(dd) < 1e-8) {
          if (oo < mn || oo > mx) { ok = false; break; }
        } else {
          const inv = 1 / dd;
          let t1 = (mn - oo) * inv, t2 = (mx - oo) * inv, sign = -1;
          if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; sign = 1; }
          if (t1 > tmin) { tmin = t1; hitAxis = a; hitSign = sign; }
          if (t2 < tmax) tmax = t2;
          if (tmin > tmax) { ok = false; break; }
        }
      }
      if (ok && hitAxis >= 0 && tmin > 0.001 && tmin < bestT) {
        bestT = tmin;
        const n = new THREE.Vector3();
        if (hitAxis === 0) n.set(hitSign, 0, 0);
        else if (hitAxis === 1) n.set(0, hitSign, 0);
        else n.set(0, 0, hitSign);
        best = { t: tmin, kind: b.kind, normal: n };
      }
    }

    // 竖直圆柱
    for (const c of this.circles) {
      const ox = o.x - c.x, oz = o.z - c.z;
      const a = d.x * d.x + d.z * d.z;
      if (a < 1e-9) continue;
      const bq = 2 * (ox * d.x + oz * d.z);
      const cq = ox * ox + oz * oz - c.r * c.r;
      const disc = bq * bq - 4 * a * cq;
      if (disc < 0) continue;
      const sq = Math.sqrt(disc);
      let t = (-bq - sq) / (2 * a);
      if (t < 0.001) t = (-bq + sq) / (2 * a);
      if (t < 0.001 || t >= bestT) continue;
      const y = o.y + d.y * t;
      if (y < c.minY || y > c.maxY) continue;
      bestT = t;
      best = { t, kind: c.kind, normal: new THREE.Vector3((o.x + d.x * t - c.x) / c.r, 0, (o.z + d.z * t - c.z) / c.r) };
    }

    if (best) {
      best.point = new THREE.Vector3(o.x + d.x * best.t, o.y + d.y * best.t, o.z + d.z * best.t);
      best.collider = true;
    }
    return best;
  }

  lineBlocked(from, to, margin = 0.2) {
    const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z;
    const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (dist < 0.01) return false;
    const dir = new THREE.Vector3(dx / dist, dy / dist, dz / dist);
    const hit = this.worldRaycast(from, dir, dist, { noGround: true });
    return !!hit && hit.t < dist - margin;
  }

  updateSun(px, pz) {
    this.sun.position.set(px + SUN_OFFSET.x, SUN_OFFSET.y, pz + SUN_OFFSET.z);
    this.sun.target.position.set(px, 0, pz);
    this.sun.target.updateMatrixWorld();
  }
}
