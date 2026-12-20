// 游戏入口：渲染循环、输入、状态切换与战斗结算
import * as THREE from '../vendor/three.module.min.js';
import { PLAYER, clamp } from './config.js';
import { World } from './world.js';
import { Effects } from './effects.js';
import { AudioSystem } from './audio.js';
import { Player } from './player.js';
import { WeaponSystem } from './weapons.js';
import { BotManager } from './bots.js';
import { Zone } from './zone.js';
import { LootSystem, describeLoot } from './loot.js';
import { UI } from './ui.js';

const canvas = document.getElementById('game-canvas');
const keys = new Set();
const state = {
  mode: 'menu', elapsed: 0, alive: 30, total: 30, nickname: '无名幸存者',
  nearLoot: null, lockFallback: false, deadHandled: false, resultTimer: null,
  hurtCd: 0, zoneSoundCd: 0, lastPhase: 0, lastStage: 'waiting',
};
const ctx = { scene: null, camera: null, renderer: null, world: null, effects: null, audio: null, player: null, weapons: null, bots: null, zone: null, loot: null, ui: null };
let renderer, scene, camera, audio, world, effects, player, weapons, bots, loot, ui;
let lastTime = performance.now();

const tick = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

async function boot() {
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  } catch (err) {
    document.getElementById('loading').classList.add('hidden');
    document.getElementById('fatal').classList.remove('hidden');
    document.querySelector('#fatal p').textContent = '当前浏览器无法创建 WebGL 渲染上下文：' + (err && err.message ? err.message : err);
    return;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.autoClear = false;

  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(PLAYER.baseFov, window.innerWidth / window.innerHeight, 0.05, 1700);
  camera.rotation.order = 'YXZ';
  scene.add(camera);
  Object.assign(ctx, { scene, camera, renderer });

  ctx.state = state;
  audio = new AudioSystem();
  ctx.audio = audio;
  ui = new UI(ctx);
  ctx.ui = ui;
  ui.setLoading(14, '正在生成地形与天空...');
  await tick();

  world = new World(scene);
  ctx.world = world;
  effects = new Effects(scene);
  ctx.effects = effects;
  ui.setLoading(62, '正在空降幸存者...');
  await tick();

  player = new Player(camera, world, audio);
  ctx.player = player;
  weapons = new WeaponSystem(ctx);
  ctx.weapons = weapons;
  loot = new LootSystem(ctx);
  ctx.loot = loot;

  ctx.damagePlayer = (amount, attacker, info = {}) => {
    if (state.mode !== 'playing' || !player.alive) return;
    const dmg = info.headshot ? amount * 1.25 : amount;
    const res = player.takeDamage(dmg, { zone: false });
    ui.flashDamage(res.actual);
    if (state.hurtCd <= 0) { audio.hurt(); state.hurtCd = 0.12; }
    if (res.died) handlePlayerDeath();
  };

  ctx.onBotHit = (bot, dmg, info = {}) => {
    if (!bot.alive) return;
    const finalDmg = Math.max(1, dmg);
    const died = bot.applyDamage(finalDmg);
    if (info.byPlayer) {
      player.stats.damageDealt += finalDmg;
      if (info.headshot) player.stats.headshots++;
      ui.showHitmarker(!!info.headshot, died);
      audio.hit(!!info.headshot, died);
      if (info.point) ui.spawnDamageNumber(info.point, finalDmg, { headshot: info.headshot, kill: died });
    } else if (!info.zone && info.point && info.dir) {
      effects.impact(info.point, new THREE.Vector3(-info.dir.x, -info.dir.y, -info.dir.z), 'blood');
    }
    if (died) handleBotKilled(bot, info);
  };

  ctx.zone = null;
  bots = new BotManager(ctx);
  ctx.bots = bots;
  ui.setLoading(86, '正在部署蓝圈与补给...');
  await tick();

  bindEvents();
  setupAttractCamera();
  renderer.clear();
  renderer.render(scene, camera);
  ui.setLoading(100, '部署完成，准备进入战场');
  await tick();
  ui.hideLoading();
  ui.showScreen('menu');
  state.mode = 'menu';
  lastTime = performance.now();
  requestAnimationFrame(frame);
}

function setupAttractCamera() {
  camera.fov = 56;
  camera.position.set(0, 16, 50);
  camera.lookAt(0, 3, -8);
  camera.updateProjectionMatrix();
  world.updateSun(0, 0);
}

function updateMenuCamera(t) {
  const a = t * 0.05 + 0.35;
  camera.position.set(Math.sin(a) * 44, 16 + Math.sin(t * 0.12) * 2.4, Math.cos(a) * 44 + 4);
  camera.lookAt(0, 3.2, -6);
}

// ================= 状态切换 =================
function requestLock() {
  try {
    const p = canvas.requestPointerLock();
    if (p && p.catch) p.catch(() => { state.lockFallback = true; });
  } catch (e) {
    state.lockFallback = true;
  }
  clearTimeout(requestLock.timer);
  requestLock.timer = setTimeout(() => {
    if (state.mode === 'playing' && document.pointerLockElement !== canvas) state.lockFallback = true;
  }, 700);
}

function startGame() {
  if (state.resultTimer) { clearTimeout(state.resultTimer); state.resultTimer = null; }
  audio.init();
  audio.stopMusic();
  state.nickname = ui.getNickname();
  if (ctx.zone) { ctx.zone.dispose(); ctx.zone = null; }
  ctx.zone = new Zone(scene);
  player.reset();
  weapons.resetLoadout();
  effects.clear();
  bots.reset();
  loot.reset();
  state.total = 1 + bots.bots.length;
  state.alive = state.total;
  state.elapsed = 0;
  state.deadHandled = false;
  state.nearLoot = null;
  state.lockFallback = false;
  state.hurtCd = 0;
  state.zoneSoundCd = 0;
  state.lastPhase = 0;
  state.lastStage = 'waiting';
  keys.clear();
  ui.resetHUD();
  ui.showScreen('playing');
  world.updateSun(player.pos.x, player.pos.z);
  state.mode = 'playing';
  lastTime = performance.now();
  requestLock();
}

function pauseGame() {
  if (state.mode !== 'playing') return;
  state.mode = 'paused';
  keys.clear();
  weapons.onTriggerUp();
  weapons.setAds(false);
  ui.showScreen('paused');
  if (document.pointerLockElement) document.exitPointerLock();
}

function resumeGame() {
  if (state.mode !== 'paused') return;
  audio.init();
  state.mode = 'playing';
  ui.showScreen('playing');
  lastTime = performance.now();
  if (!state.lockFallback) requestLock();
}

function quitToLobby() {
  if (state.resultTimer) { clearTimeout(state.resultTimer); state.resultTimer = null; }
  if (document.pointerLockElement) document.exitPointerLock();
  keys.clear();
  weapons.onTriggerUp();
  weapons.setAds(false);
  if (ctx.zone) { ctx.zone.dispose(); ctx.zone = null; }
  state.mode = 'menu';
  state.lockFallback = false;
  ui.showScreen('menu');
  setupAttractCamera();
  lastTime = performance.now();
}

function accuracy() {
  const s = player.stats;
  return s.shotsFired > 0 ? Math.round((s.shotsHit / s.shotsFired) * 100) : 0;
}

function handlePlayerDeath() {
  if (state.deadHandled) return;
  state.deadHandled = true;
  const rank = Math.max(1, bots.aliveCount() + 1);
  state.alive = rank;
  state.mode = 'result';
  keys.clear();
  weapons.onTriggerUp();
  weapons.setAds(false);
  ui.el.aliveCount.textContent = String(rank);
  if (document.pointerLockElement) document.exitPointerLock();
  ui.addKillFeed(`<span class="kf-killer">${esc(state.nickname)}</span><span class="kf-weapon">阵亡</span><span class="kf-victim">第 ${rank} 名</span>`, true);
  audio.defeat();
  ui.showResult({
    victory: false, rank, total: state.total, kills: player.stats.kills,
    damage: player.stats.damageDealt, accuracy: accuracy(), time: state.elapsed, nickname: state.nickname,
  });
}

function endVictory() {
  if (state.mode !== 'playing') return;
  state.mode = 'result';
  state.alive = 1;
  keys.clear();
  weapons.onTriggerUp();
  weapons.setAds(false);
  if (document.pointerLockElement) document.exitPointerLock();
  audio.victory();
  ui.announce('大吉大利，今晚吃鸡！', 'WINNER WINNER CHICKEN DINNER', 2.4);
  state.resultTimer = setTimeout(() => {
    state.resultTimer = null;
    if (state.mode !== 'result') return;
    ui.showResult({
      victory: true, rank: 1, total: state.total, kills: player.stats.kills,
      damage: player.stats.damageDealt, accuracy: accuracy(), time: state.elapsed, nickname: state.nickname,
    });
  }, 1500);
}

function handleBotKilled(bot, info) {
  const weaponName = info.zone ? null : (info.weapon && info.weapon.name ? info.weapon.name : 'M416');
  if (info.byPlayer) {
    player.stats.kills++;
    ui.addKillFeed(`<span class="kf-killer">${esc(state.nickname)}</span><span class="kf-weapon">${esc(weaponName || '击杀')}</span><span class="kf-victim">${esc(bot.name)}</span>${info.headshot ? ' <span style="color:#ffd76a">爆头</span>' : ''}`, true);
  } else if (info.zone) {
    ui.addKillFeed(`<span class="kf-zone">蓝圈</span> 吞噬了 <span class="kf-victim">${esc(bot.name)}</span>`);
  } else {
    if (info.killer) info.killer.kills++;
    ui.addKillFeed(`<span class="kf-killer">${esc(info.killer ? info.killer.name : '未知')}</span><span class="kf-weapon">${esc(weaponName || '击杀')}</span><span class="kf-victim">${esc(bot.name)}</span>`);
  }
  loot.dropFromBot(bot);
  state.alive = bots.aliveCount() + (player.alive ? 1 : 0);
  if (state.mode === 'playing' && player.alive && bots.aliveCount() === 0) endVictory();
}

// ================= 交互 =================
function getInteractInfo() {
  if (!loot || !player.alive) return null;
  const entry = loot.nearest(player.pos.x, player.pos.z, 2.5);
  if (!entry) return null;
  return { entry, info: describeLoot(entry.item) };
}

function tryInteract() {
  const near = state.nearLoot || getInteractInfo();
  if (!near) return;
  const { entry, info } = near;
  const item = entry.item;
  if (item.kind === 'weapon') {
    const res = weapons.pickupWeapon(item.weaponId, item.mag);
    if (res.ok) {
      loot.remove(entry);
      audio.pickup(2);
      if (res.dropped) {
        let dx = player.pos.x + 0.95, dz = player.pos.z + 0.2;
        if (!world.isFree(dx, dz, 0.25)) { dx = player.pos.x - 0.95; dz = player.pos.z; }
        loot.spawnItem({ kind: 'weapon', weaponId: res.dropped.defId, mag: res.dropped.mag }, dx, dz, 1);
      }
    }
  } else if (item.kind === 'ammo') {
    const added = weapons.pickupAmmo(item.ammoType, item.amount);
    if (added > 0) {
      if (added >= item.amount) loot.remove(entry);
      else item.amount -= added;
      audio.pickup(0);
    }
  } else if (item.kind === 'medkit' || item.kind === 'energy') {
    if (weapons.pickupConsumable(item.kind)) {
      loot.remove(entry);
      audio.pickup(1);
    }
  } else if (item.kind === 'armor') {
    if (item.level > player.armor) {
      player.armor = item.level;
      loot.remove(entry);
      audio.pickup(2);
      ui.announce(`装备 ${info.name}`, '受到伤害时减免部分伤害', 1.6);
    }
  }
}

function tryHeal(kind) {
  if (state.mode !== 'playing' || !player.alive) return;
  const res = weapons.useConsumable(kind);
  if (res === 'none' || res === 'full' || res === 'busy') audio.dryFire();
}

// ================= 每帧逻辑 =================
function onZoneTick(dmg) {
  if (state.mode !== 'playing' || !ctx.zone) return;
  const zone = ctx.zone;
  if (player.alive && zone.isOutside(player.pos.x, player.pos.z)) {
    const res = player.takeDamage(dmg, { zone: true });
    ui.flashDamage(5);
    if (state.zoneSoundCd <= 0) { audio.zoneTick(); state.zoneSoundCd = 0.45; }
    if (res.died) { handlePlayerDeath(); return; }
  }
  for (const b of bots.bots) {
    if (b.alive && zone.isOutside(b.pos.x, b.pos.z)) {
      ctx.onBotHit(b, dmg, { zone: true });
      if (state.mode !== 'playing') return;
    }
  }
}

function updatePlaying(dt) {
  state.elapsed += dt;
  state.hurtCd = Math.max(0, state.hurtCd - dt);
  state.zoneSoundCd = Math.max(0, state.zoneSoundCd - dt);
  const input = {
    forward: keys.has('KeyW') || keys.has('ArrowUp'),
    back: keys.has('KeyS') || keys.has('ArrowDown'),
    left: keys.has('KeyA') || keys.has('ArrowLeft'),
    right: keys.has('KeyD') || keys.has('ArrowRight'),
    sprint: keys.has('ShiftLeft') || keys.has('ShiftRight'),
    ads: weapons.adsHeld,
  };
  player.update(dt, input);
  if (state.mode !== 'playing') return;
  weapons.update(dt);
  const zone = ctx.zone;
  const prevPhase = zone.phaseIndex, prevStage = zone.stage;
  zone.update(dt, onZoneTick);
  if (state.mode !== 'playing') return;
  if (zone.stage !== prevStage) {
    if (zone.stage === 'shrinking') { ui.announce('蓝圈开始缩小', '尽快进入白色安全区'); audio.zoneWarn(); }
  } else if (zone.phaseIndex !== prevPhase) {
    ui.announce(`第 ${zone.phaseNumber} 阶段`, '新的安全区已刷新，留意小地图'); audio.zoneWarn();
  }
  bots.update(dt);
  if (state.mode !== 'playing') { effects.update(dt); return; }
  loot.update(dt);
  effects.update(dt);
  world.updateSun(player.pos.x, player.pos.z);

  state.alive = bots.aliveCount() + 1;
  ui.el.aliveCount.textContent = String(state.alive);
  ui.el.killCount.textContent = String(player.stats.kills);
  ui.updateVitals(player, weapons);
  ui.updateWeaponHUD(weapons);
  ui.updateCrosshair(weapons);
  ui.updateZone(dt, zone, player);
  ui.updateNavigation(dt, player, zone, world);
  ui.update(dt);

  const near = getInteractInfo();
  state.nearLoot = near;
  ui.setInteract(near ? { name: near.info.name, sub: near.info.sub, css: near.info.css } : null);
}

function render() {
  renderer.clear();
  renderer.render(scene, camera);
  if ((state.mode === 'playing' || state.mode === 'paused') && weapons) {
    renderer.clearDepth();
    renderer.render(weapons.weaponScene, weapons.weaponCamera);
  }
}

function frame(now) {
  requestAnimationFrame(frame);
  let dt = (now - lastTime) / 1000;
  lastTime = now;
  if (!isFinite(dt) || dt < 0) dt = 0.016;
  dt = Math.min(dt, 0.05);
  const t = now / 1000;

  if (state.mode === 'menu') {
    updateMenuCamera(t);
    if (loot) loot.update(dt);
    if (effects) effects.update(dt);
    render();
    return;
  }
  if (state.mode === 'playing') {
    updatePlaying(dt);
  } else if (state.mode === 'result') {
    if (effects) effects.update(dt);
    if (bots) bots.update(dt);
  }
  render();
}

// ================= 事件绑定 =================
function bindEvents() {
  const onKeyDown = (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) {
      if (e.code === 'Enter' && state.mode === 'menu') ui.el.menu.querySelector('#btn-start').click();
      return;
    }
    if (state.mode !== 'playing') {
      if (e.code === 'Escape' && state.mode === 'paused') resumeGame();
      return;
    }
    if (e.code === 'Escape' && (state.lockFallback || document.pointerLockElement !== canvas)) { pauseGame(); return; }
    if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    keys.add(e.code);
    if (e.repeat) return;
    switch (e.code) {
      case 'Space': player.jump(); break;
      case 'KeyC': player.toggleCrouch(); break;
      case 'KeyZ': player.toggleProne(); break;
      case 'KeyR': weapons.reload(); break;
      case 'KeyF': tryInteract(); break;
      case 'KeyH': tryHeal('medkit'); break;
      case 'KeyG': tryHeal('energy'); break;
      case 'Digit1': weapons.switchSlot(0); break;
      case 'Digit2': weapons.switchSlot(1); break;
      case 'Digit3': weapons.switchSlot(2); break;
      case 'KeyQ': weapons.switchToLast(); break;
      default: break;
    }
  };
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => { keys.clear(); weapons.onTriggerUp(); weapons.setAds(false); });

  document.addEventListener('mousemove', (e) => {
    if (state.mode !== 'playing') return;
    const locked = document.pointerLockElement === canvas;
    if (locked || state.lockFallback) {
      let dx = e.movementX || 0, dy = e.movementY || 0;
      if (!locked) { dx = clamp(dx, -60, 60); dy = clamp(dy, -60, 60); }
      player.onMouseMove(dx, dy);
    }
  });
  document.addEventListener('mousedown', (e) => {
    if (state.mode !== 'playing') return;
    if (e.target && e.target.closest && e.target.closest('button, input')) return;
    if (e.button === 0) weapons.onTriggerDown();
    else if (e.button === 2) weapons.setAds(true);
  });
  document.addEventListener('mouseup', (e) => {
    if (e.button === 0) weapons.onTriggerUp();
    else if (e.button === 2) weapons.setAds(false);
  });
  document.addEventListener('contextmenu', (e) => e.preventDefault());
  window.addEventListener('wheel', (e) => {
    if (state.mode !== 'playing') return;
    e.preventDefault();
    weapons.cycleWeapon(e.deltaY > 0 ? 1 : -1);
  }, { passive: false });

  document.addEventListener('pointerlockchange', () => {
    const locked = document.pointerLockElement === canvas;
    if (locked) {
      state.lockFallback = false;
      if (state.mode === 'paused') { state.mode = 'playing'; ui.showScreen('playing'); lastTime = performance.now(); }
    } else if (state.mode === 'playing' && !state.lockFallback) {
      pauseGame();
    }
  });
  document.addEventListener('pointerlockerror', () => {
    state.lockFallback = true;
    if (state.mode === 'paused') { state.mode = 'playing'; ui.showScreen('playing'); }
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden && state.mode === 'playing') pauseGame(); });

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.setSize(window.innerWidth, window.innerHeight);
    if (weapons) weapons.resize(camera.aspect);
  });

  const unlockAudio = () => {
    audio.init();
    if (state.mode === 'menu') audio.startMusic();
  };
  window.addEventListener('pointerdown', unlockAudio, { once: true });
  window.addEventListener('keydown', unlockAudio, { once: true });

  document.getElementById('btn-start').addEventListener('click', startGame);
  document.getElementById('btn-resume').addEventListener('click', resumeGame);
  document.getElementById('btn-restart-pause').addEventListener('click', startGame);
  document.getElementById('btn-quit').addEventListener('click', quitToLobby);
  document.getElementById('btn-again').addEventListener('click', startGame);
  document.getElementById('btn-lobby').addEventListener('click', quitToLobby);
  ui.el.muteBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    audio.init();
    audio.setMuted(!audio.muted);
    ui.setMuteIcon(audio.muted);
  });
}

// 供自动化测试与调试使用
window.__PBG__ = {
  state, ctx, get player() { return player; }, get weapons() { return weapons; }, get bots() { return bots; }, get zone() { return ctx.zone; },
  startGame, pauseGame, resumeGame, quitToLobby,
};

boot().catch((err) => {
  console.error(err);
  const fatal = document.getElementById('fatal');
  if (fatal) {
    document.getElementById('loading').classList.add('hidden');
    fatal.classList.remove('hidden');
    fatal.querySelector('p').textContent = '初始化失败：' + (err && err.message ? err.message : err);
  }
});
