// 弹道、枪口火光、命中粒子、弹孔与弹着点特效
import * as THREE from '../vendor/three.module.min.js';
import { rand } from './config.js';

const MAX_PARTICLES = 420;
const TRACER_POOL = 28;
const DECAL_POOL = 56;

const PARTICLE_VERT = `
  attribute vec3 aColor;
  attribute float aAlpha;
  attribute float aSize;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vColor = aColor;
    vAlpha = aAlpha;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aSize * (320.0 / max(1.0, -mv.z));
    gl_Position = projectionMatrix * mv;
  }
`;

const PARTICLE_FRAG = `
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float d = length(c);
    if (d > 0.5) discard;
    float a = smoothstep(0.5, 0.05, d) * vAlpha;
    gl_FragColor = vec4(vColor, a);
  }
`;

function hexToRgb(hex) {
  return [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];
}

function makeGlowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.25, 'rgba(255,220,150,0.95)');
  grad.addColorStop(0.55, 'rgba(255,150,50,0.45)');
  grad.addColorStop(1, 'rgba(255,120,20,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class Effects {
  constructor(scene) {
    this.scene = scene;
    this.particles = [];
    this.cursor = 0;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({ life: 0, maxLife: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, size: 0.2, r: 1, g: 1, b: 1, gravity: 6, drag: 1.5 });
    }
    this.positions = new Float32Array(MAX_PARTICLES * 3);
    this.colors = new Float32Array(MAX_PARTICLES * 3);
    this.alphas = new Float32Array(MAX_PARTICLES);
    this.sizes = new Float32Array(MAX_PARTICLES);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(this.colors, 3));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(this.alphas, 1));
    geo.setAttribute('aSize', new THREE.BufferAttribute(this.sizes, 1));
    this.pointGeo = geo;
    this.points = new THREE.Points(geo, new THREE.ShaderMaterial({
      vertexShader: PARTICLE_VERT,
      fragmentShader: PARTICLE_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
    }));
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    scene.add(this.points);

    // 曳光弹池
    this.tracers = [];
    const tGeo = new THREE.BoxGeometry(1, 1, 1);
    for (let i = 0; i < TRACER_POOL; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffd27a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending,
        depthWrite: false, toneMapped: false,
      });
      const mesh = new THREE.Mesh(tGeo, mat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      scene.add(mesh);
      this.tracers.push({ mesh, life: 0, maxLife: 0.09 });
    }
    this.tracerCursor = 0;

    // 弹孔池
    this.decals = [];
    const dGeo = new THREE.CircleGeometry(0.065, 8);
    for (let i = 0; i < DECAL_POOL; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x14100c, transparent: true, opacity: 0, depthWrite: false,
        polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
      });
      const mesh = new THREE.Mesh(dGeo, mat);
      mesh.visible = false;
      scene.add(mesh);
      this.decals.push({ mesh, life: 0 });
    }
    this.decalCursor = 0;

    // 枪口闪光
    this.flashSprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: makeGlowTexture(), color: 0xffffff, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true, toneMapped: false,
    }));
    this.flashSprite.visible = false;
    scene.add(this.flashSprite);
    this.flashLight = new THREE.PointLight(0xffb45a, 0, 16, 2);
    scene.add(this.flashLight);
    this.flashLife = 0;
  }

  spawnParticle(x, y, z, vx, vy, vz, life, size, rgb, gravity = 6, drag = 1.5) {
    const p = this.particles[this.cursor];
    this.cursor = (this.cursor + 1) % MAX_PARTICLES;
    p.life = p.maxLife = life;
    p.x = x; p.y = y; p.z = z;
    p.vx = vx; p.vy = vy; p.vz = vz;
    p.size = size;
    p.r = rgb[0]; p.g = rgb[1]; p.b = rgb[2];
    p.gravity = gravity; p.drag = drag;
  }

  burst(point, normal, kind = 'ground', count = 6) {
    const palettes = {
      ground: [[0.62, 0.55, 0.42], [0.48, 0.42, 0.32], [0.72, 0.66, 0.52]],
      wood: [[0.55, 0.38, 0.2], [0.4, 0.27, 0.14], [0.7, 0.52, 0.3]],
      metal: [[1.0, 0.82, 0.4], [1.0, 0.62, 0.2], [0.85, 0.85, 0.8]],
      concrete: [[0.7, 0.7, 0.67], [0.52, 0.52, 0.5], [0.82, 0.8, 0.76]],
      blood: [[0.75, 0.06, 0.06], [0.55, 0.03, 0.03], [0.9, 0.14, 0.1]],
    };
    const pal = palettes[kind] || palettes.ground;
    const isSpark = kind === 'metal';
    for (let i = 0; i < count; i++) {
      const c = pal[Math.floor(Math.random() * pal.length)];
      const sp = isSpark ? rand(2, 6) : rand(0.8, 2.6);
      const nx = normal.x + rand(-0.7, 0.7);
      const ny = normal.y + rand(-0.2, 0.9);
      const nz = normal.z + rand(-0.7, 0.7);
      this.spawnParticle(
        point.x + normal.x * 0.03, point.y + normal.y * 0.03, point.z + normal.z * 0.03,
        nx * sp, ny * sp + rand(0.2, 1.4), nz * sp,
        rand(0.25, 0.55), isSpark ? rand(0.08, 0.16) : rand(0.16, 0.34), c,
        isSpark ? 5 : 8, isSpark ? 1.2 : 2.4
      );
    }
  }

  impact(point, normal, kind = 'ground') {
    if (kind === 'blood') {
      this.burst(point, normal, 'blood', 7);
    } else {
      const k = kind === 'wood' || kind === 'metal' ? kind : (kind === 'concrete' ? 'concrete' : 'ground');
      this.burst(point, normal, k, 5);
      this.addDecal(point, normal);
    }
  }

  addDecal(point, normal) {
    const d = this.decals[this.decalCursor];
    this.decalCursor = (this.decalCursor + 1) % DECAL_POOL;
    d.mesh.position.set(point.x + normal.x * 0.015, point.y + normal.y * 0.015, point.z + normal.z * 0.015);
    d.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
    d.mesh.rotateZ(rand(0, Math.PI * 2));
    d.mesh.visible = true;
    d.life = 14;
    d.mesh.material.opacity = 0.88;
  }

  spawnTracer(from, to, color = 0xffd27a, width = 0.035) {
    const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z;
    const len = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (len < 0.2) return;
    const t = this.tracers[this.tracerCursor];
    this.tracerCursor = (this.tracerCursor + 1) % TRACER_POOL;
    t.mesh.position.set((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2);
    t.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(dx / len, dy / len, dz / len));
    t.mesh.scale.set(width, width, len);
    t.mesh.material.color.setHex(color);
    t.mesh.material.opacity = 0.9;
    t.mesh.visible = true;
    t.life = t.maxLife;
  }

  muzzleFlash(pos) {
    this.flashLife = 0.07;
    this.flashSprite.position.copy(pos);
    this.flashSprite.material.opacity = 1;
    this.flashSprite.material.rotation = rand(0, Math.PI * 2);
    const s = rand(0.55, 0.95);
    this.flashSprite.scale.set(s, s, 1);
    this.flashSprite.visible = true;
    this.flashLight.position.copy(pos);
    this.flashLight.intensity = 38;
  }

  update(dt) {
    const pos = this.positions, col = this.colors, al = this.alphas, sz = this.sizes;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (p.life > 0) {
        p.life -= dt;
        const k = Math.exp(-p.drag * dt);
        p.vx *= k; p.vz *= k;
        p.vy = p.vy * k - p.gravity * dt;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        if (p.y < 0.02) { p.y = 0.02; p.vy *= -0.25; p.vx *= 0.6; p.vz *= 0.6; }
        const a = Math.max(0, p.life / p.maxLife);
        pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z;
        col[i * 3] = p.r; col[i * 3 + 1] = p.g; col[i * 3 + 2] = p.b;
        al[i] = Math.min(1, a * 1.6);
        sz[i] = p.size * (0.55 + 0.45 * a);
      } else {
        al[i] = 0;
      }
    }
    this.pointGeo.attributes.position.needsUpdate = true;
    this.pointGeo.attributes.aColor.needsUpdate = true;
    this.pointGeo.attributes.aAlpha.needsUpdate = true;
    this.pointGeo.attributes.aSize.needsUpdate = true;

    for (const t of this.tracers) {
      if (t.life > 0) {
        t.life -= dt;
        const a = Math.max(0, t.life / t.maxLife);
        t.mesh.material.opacity = a * 0.95;
        if (t.life <= 0) t.mesh.visible = false;
      }
    }
    for (const d of this.decals) {
      if (d.life > 0) {
        d.life -= dt;
        if (d.life < 2) d.mesh.material.opacity = Math.max(0, d.life / 2) * 0.88;
        if (d.life <= 0) d.mesh.visible = false;
      }
    }
    if (this.flashLife > 0) {
      this.flashLife -= dt;
      const a = Math.max(0, this.flashLife / 0.07);
      this.flashSprite.material.opacity = a;
      this.flashLight.intensity = 38 * a;
      if (this.flashLife <= 0) {
        this.flashSprite.visible = false;
        this.flashLight.intensity = 0;
      }
    }
  }

  clear() {
    for (const p of this.particles) p.life = 0;
    for (const t of this.tracers) { t.life = 0; t.mesh.visible = false; }
    for (const d of this.decals) { d.life = 0; d.mesh.visible = false; }
    this.flashLife = 0;
    this.flashSprite.visible = false;
    this.flashLight.intensity = 0;
  }
}
