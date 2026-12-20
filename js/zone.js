// 蓝圈与安全区：阶段推进、缩圈插值、伤害结算与能量墙渲染
import * as THREE from '../vendor/three.module.min.js';
import { ZONE_PHASES, ZONE_INITIAL_RADIUS, clamp, lerp, rand, TAU } from './config.js';

export class Zone {
  constructor(scene) {
    this.scene = scene;
    this.phaseIndex = 0;
    this.stage = 'waiting';
    this.current = { x: 0, z: 0, r: ZONE_INITIAL_RADIUS };
    this.from = { ...this.current };
    this.next = null;
    this.timer = ZONE_PHASES[0].wait;
    this.damageTimer = 0;
    this.pulse = 0;
    this.wallMeshes = [];
    this.buildWall();
    this.planNext();
  }

  get totalPhases() {
    return ZONE_PHASES.length;
  }

  get phaseNumber() {
    return Math.min(this.phaseIndex + 1, this.totalPhases);
  }

  currentDps() {
    if (this.stage === 'finished') return ZONE_PHASES[ZONE_PHASES.length - 1].dps * 1.5;
    if (this.stage === 'shrinking') return ZONE_PHASES[this.phaseIndex].dps;
    if (this.phaseIndex === 0) return 1.0;
    return ZONE_PHASES[this.phaseIndex - 1].dps;
  }

  isOutside(x, z) {
    const dx = x - this.current.x, dz = z - this.current.z;
    return dx * dx + dz * dz > this.current.r * this.current.r;
  }

  planNext() {
    const phase = ZONE_PHASES[this.phaseIndex];
    if (!phase) {
      this.next = { ...this.current };
      return;
    }
    const cur = this.current;
    const maxOffset = Math.max(0, cur.r - phase.radius) * 0.86;
    const a = Math.random() * TAU;
    const d = Math.sqrt(Math.random()) * maxOffset;
    const nx = clamp(cur.x + Math.cos(a) * d, -135, 135);
    const nz = clamp(cur.z + Math.sin(a) * d, -135, 135);
    this.next = { x: nx, z: nz, r: phase.radius };
  }

  buildWall() {
    const c = document.createElement('canvas');
    c.width = 64; c.height = 256;
    const g = c.getContext('2d');
    const grad = g.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, 'rgba(80,170,255,0.0)');
    grad.addColorStop(0.35, 'rgba(70,160,255,0.1)');
    grad.addColorStop(0.72, 'rgba(80,170,255,0.42)');
    grad.addColorStop(1, 'rgba(150,215,255,0.9)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 256);
    for (let i = 0; i < 14; i++) {
      const x = Math.random() * 64;
      g.fillStyle = `rgba(190,235,255,${0.04 + Math.random() * 0.1})`;
      g.fillRect(x, 70 + Math.random() * 120, 1 + Math.random() * 2, 60 + Math.random() * 100);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.repeat.set(16, 1);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.wallTex = tex;

    const geo = new THREE.CylinderGeometry(1, 1, 1, 96, 1, true);
    geo.translate(0, 0.5, 0);
    this.wallMat = new THREE.MeshBasicMaterial({
      map: tex, color: 0x58b4ff, transparent: true, opacity: 0.2, side: THREE.DoubleSide,
      depthWrite: false, blending: THREE.NormalBlending, fog: false, toneMapped: false,
    });
    const wall = new THREE.Mesh(geo, this.wallMat);
    wall.renderOrder = 7;
    wall.frustumCulled = false;
    this.scene.add(wall);
    this.wall = wall;

    this.wallMat2 = new THREE.MeshBasicMaterial({
      map: tex, color: 0x9fdcff, transparent: true, opacity: 0.1, side: THREE.DoubleSide,
      depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false,
    });
    const wall2 = new THREE.Mesh(geo, this.wallMat2);
    wall2.renderOrder = 8;
    wall2.frustumCulled = false;
    this.scene.add(wall2);
    this.wall2 = wall2;
    this.applyWall();
  }

  applyWall() {
    const r = Math.max(0.3, this.current.r);
    const h = 66;
    this.wall.position.set(this.current.x, -1.5, this.current.z);
    this.wall.scale.set(r, h, r);
    this.wall2.position.set(this.current.x, -1.5, this.current.z);
    this.wall2.scale.set(Math.max(0.2, r - 0.5), h * 0.82, Math.max(0.2, r - 0.5));
  }

  update(dt, onTick) {
    this.pulse += dt;
    if (this.stage === 'waiting') {
      this.timer -= dt;
      if (this.timer <= 0) {
        this.stage = 'shrinking';
        this.timer = ZONE_PHASES[this.phaseIndex].shrink;
        this.from = { ...this.current };
      }
    } else if (this.stage === 'shrinking') {
      this.timer -= dt;
      const total = ZONE_PHASES[this.phaseIndex].shrink;
      const t = clamp(1 - this.timer / total, 0, 1);
      this.current.x = lerp(this.from.x, this.next.x, t);
      this.current.z = lerp(this.from.z, this.next.z, t);
      this.current.r = lerp(this.from.r, this.next.r, t);
      if (this.timer <= 0) {
        this.current = { ...this.next };
        this.phaseIndex++;
        if (this.phaseIndex >= ZONE_PHASES.length) {
          this.stage = 'finished';
          this.timer = 0;
          this.next = { ...this.current };
        } else {
          this.stage = 'waiting';
          this.timer = ZONE_PHASES[this.phaseIndex].wait;
          this.planNext();
        }
      }
    }

    this.applyWall();
    const base = this.stage === 'shrinking' ? 0.28 : 0.19;
    this.wallMat.opacity = base + Math.sin(this.pulse * 2.4) * 0.035;
    this.wallMat2.opacity = base * 0.5 + Math.sin(this.pulse * 3.1 + 1.2) * 0.025;
    this.wallTex.offset.x += dt * 0.014;

    this.damageTimer -= dt;
    if (this.damageTimer <= 0) {
      this.damageTimer += 0.5;
      if (onTick) onTick(this.currentDps() * 0.5);
    }
  }

  dispose() {
    this.scene.remove(this.wall, this.wall2);
    this.wall.geometry.dispose();
    this.wallMat.dispose();
    this.wallMat2.dispose();
    this.wallTex.dispose();
  }
}
