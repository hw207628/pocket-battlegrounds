// 纯 WebAudio 合成音效：枪声、脚步、命中反馈、环境风声与胜负音乐
export class AudioSystem {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.noiseBuf = null;
    this.musicTimer = null;
    this.musicStep = 0;
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.75;
    const comp = this.ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.knee.value = 22;
    comp.ratio.value = 6;
    comp.attack.value = 0.003;
    comp.release.value = 0.18;
    this.master.connect(comp).connect(this.ctx.destination);
    this.noiseBuf = this.makeNoise(2);
    this.startAmbient();
  }

  makeNoise(seconds) {
    const len = Math.floor(this.ctx.sampleRate * seconds);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.75, this.ctx.currentTime, 0.03);
  }

  // ---------- 基础合成器 ----------
  noise(dur, vol, filterType, freq, q, delay = 0, attack = 0.002) {
    if (!this.ctx || vol <= 0.0005) return;
    const t0 = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.playbackRate.value = 0.85 + Math.random() * 0.3;
    const f = this.ctx.createBiquadFilter();
    f.type = filterType;
    f.frequency.setValueAtTime(freq, t0);
    if (filterType === 'lowpass') f.frequency.exponentialRampToValueAtTime(Math.max(80, freq * 0.25), t0 + dur);
    f.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f).connect(g).connect(this.master);
    src.start(t0, Math.random() * 1.2);
    src.stop(t0 + dur + 0.05);
  }

  tone(type, f0, f1, dur, vol, delay = 0) {
    if (!this.ctx || vol <= 0.0005) return;
    const t0 = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t0);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(this.master);
    o.start(t0);
    o.stop(t0 + dur + 0.05);
  }

  // ---------- 枪声 ----------
  shoot(weaponId, dist = 0) {
    if (!this.ctx) return;
    const att = dist > 1 ? Math.max(0.08, 1 / (1 + dist * 0.035)) : 1;
    const far = dist > 1;
    switch (weaponId) {
      case 'kar98k':
        this.noise(0.42, 0.85 * att, 'lowpass', far ? 2600 : 4200, 0.7);
        this.noise(0.09, 0.55 * att, 'highpass', 2400, 0.5);
        this.tone('sine', 150, 42, 0.3, 0.7 * att);
        break;
      case 's686':
        this.noise(0.34, 0.9 * att, 'lowpass', far ? 2200 : 3600, 0.8);
        this.tone('sine', 125, 36, 0.26, 0.75 * att);
        break;
      case 'akm':
        this.noise(0.2, 0.62 * att, 'lowpass', far ? 2200 : 3800, 0.8);
        this.noise(0.06, 0.4 * att, 'bandpass', 1400, 0.7);
        this.tone('triangle', 165, 50, 0.15, 0.5 * att);
        break;
      case 'ump45':
      case 'p92':
        this.noise(0.12, 0.42 * att, 'bandpass', 1500, 0.7);
        this.noise(0.05, 0.26 * att, 'highpass', 2000, 0.5);
        this.tone('triangle', 190, 65, 0.1, 0.34 * att);
        break;
      default: // m416
        this.noise(0.16, 0.55 * att, 'lowpass', far ? 2400 : 4300, 0.8);
        this.noise(0.05, 0.36 * att, 'bandpass', 1800, 0.6);
        this.tone('triangle', 175, 55, 0.13, 0.42 * att);
    }
    if (!far) this.noise(0.55, 0.07, 'lowpass', 900, 0.4, 0.05);
  }

  // ---------- 操作与反馈 ----------
  dryFire() { this.tone('square', 900, 500, 0.04, 0.12); }
  reloadStart() {
    this.noise(0.05, 0.22, 'bandpass', 2200, 1.2);
    this.tone('square', 420, 260, 0.05, 0.1, 0.02);
    this.tone('square', 300, 500, 0.05, 0.1, 0.35);
  }
  reloadEnd() {
    this.noise(0.04, 0.3, 'bandpass', 1700, 1.5);
    this.tone('square', 680, 320, 0.06, 0.14, 0.02);
  }
  switchWeapon() { this.noise(0.07, 0.2, 'bandpass', 1500, 1.0); this.tone('square', 340, 200, 0.05, 0.08, 0.03); }
  hit(head = false, kill = false) {
    if (kill) {
      this.tone('sine', 980, 640, 0.14, 0.26);
      this.tone('sine', 1320, 880, 0.16, 0.2, 0.07);
    } else if (head) {
      this.tone('sine', 1500, 1200, 0.09, 0.22);
      this.noise(0.04, 0.16, 'highpass', 3000, 0.8);
    } else {
      this.noise(0.045, 0.24, 'bandpass', 2600, 2.2);
      this.tone('sine', 760, 560, 0.05, 0.1);
    }
  }
  hurt() {
    this.tone('sine', 180, 70, 0.18, 0.32);
    this.noise(0.12, 0.24, 'lowpass', 700, 0.6);
  }
  footstep(sprint = false) {
    const v = sprint ? 0.13 : 0.08;
    this.noise(0.07, v, 'lowpass', 320 + Math.random() * 160, 0.8);
    this.noise(0.035, v * 0.5, 'bandpass', 1400, 1.1, 0.01);
  }
  land() { this.noise(0.12, 0.22, 'lowpass', 240, 0.7); this.tone('sine', 95, 50, 0.1, 0.18); }
  pickup(rarity = 0) {
    const base = 520 + rarity * 70;
    this.tone('sine', base, base * 1.5, 0.09, 0.16);
    this.tone('sine', base * 1.5, base * 2, 0.1, 0.12, 0.06);
  }
  healUse() {
    this.tone('sine', 440, 660, 0.3, 0.1);
    this.tone('sine', 660, 880, 0.3, 0.09, 0.28);
  }
  zoneWarn() {
    this.tone('sine', 660, 660, 0.12, 0.12);
    this.tone('sine', 520, 520, 0.16, 0.12, 0.16);
  }
  zoneTick() { this.tone('square', 130, 70, 0.12, 0.1); this.noise(0.1, 0.12, 'lowpass', 500, 0.7); }

  // ---------- 环境风声 ----------
  startAmbient() {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 420;
    f.Q.value = 0.3;
    const g = this.ctx.createGain();
    g.gain.value = 0.055;
    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = 0.11;
    const lfoG = this.ctx.createGain();
    lfoG.gain.value = 0.025;
    lfo.connect(lfoG).connect(g.gain);
    src.connect(f).connect(g).connect(this.master);
    src.start();
    lfo.start();
  }

  // ---------- 菜单 / 结算音乐 ----------
  startMusic() {
    if (!this.ctx || this.musicTimer) return;
    const bass = [55, 55, 65.4, 49];
    const lead = [220, 261.6, 329.6, 293.7, 246.9, 329.6, 392, 329.6];
    this.musicStep = 0;
    const tick = () => {
      const i = this.musicStep++;
      const b = bass[i % bass.length];
      this.tone('triangle', b, b, 0.9, 0.09);
      this.tone('sine', b * 2, b * 2, 0.7, 0.045, 0.25);
      if (i % 2 === 0) {
        const n = lead[(i / 2) % lead.length];
        this.tone('sine', n, n, 0.55, 0.035, 0.5);
        this.tone('sine', n * 1.5, n * 1.5, 0.45, 0.022, 0.72);
      }
    };
    tick();
    this.musicTimer = setInterval(tick, 1400);
  }

  stopMusic() {
    if (this.musicTimer) { clearInterval(this.musicTimer); this.musicTimer = null; }
  }

  victory() {
    this.stopMusic();
    if (!this.ctx) return;
    const notes = [523.3, 659.3, 784, 1046.5, 784, 1046.5, 1318.5];
    notes.forEach((n, i) => {
      this.tone('triangle', n, n, 0.5, 0.17, i * 0.14);
      this.tone('sine', n / 2, n / 2, 0.5, 0.1, i * 0.14);
    });
  }

  defeat() {
    this.stopMusic();
    if (!this.ctx) return;
    [392, 349.2, 293.7, 220].forEach((n, i) => {
      this.tone('triangle', n, n * 0.96, 0.6, 0.15, i * 0.24);
    });
  }
}
