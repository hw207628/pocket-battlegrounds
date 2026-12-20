// HUD 与界面：血量、弹药、罗盘、小地图、击杀播报、提示与结算
import { WEAPONS, ZONE_PHASES, clamp, damp, formatTime, TAU } from './config.js';

const $ = (id) => document.getElementById(id);

export class UI {
  constructor(ctx) {
    this.ctx = ctx;
    this.el = {
      hud: $('hud'), menu: $('menu'), pause: $('pause'), result: $('result'), loading: $('loading'), fatal: $('fatal'),
      loaderFill: $('loader-fill'), loaderText: $('loader-text'),
      aliveCount: $('alive-count'), killCount: $('kill-count'), killFeed: $('kill-feed'),
      compass: $('compass'), compassDeg: $('compass-deg'), minimap: $('minimap'),
      zonePhase: $('zone-phase'), zoneTimer: $('zone-timer'), zoneBarFill: $('zone-bar-fill'), zoneWarning: $('zone-warning'),
      crosshair: $('crosshair'), hitmarker: $('hitmarker'), actionProgress: $('action-progress'),
      apLabel: $('ap-label'), apFill: $('ap-fill'),
      interactPrompt: $('interact-prompt'), promptName: $('prompt-name'), promptSub: $('prompt-sub'),
      healthFill: $('health-fill'), healthNum: $('health-num'), boostFill: $('boost-fill'), armorLabel: $('armor-label'),
      medkitCount: $('medkit-count'), energyCount: $('energy-count'), stanceLabel: $('stance-label'),
      ammoMag: $('ammo-mag'), ammoReserve: $('ammo-reserve'), weaponName: $('weapon-name'),
      announce: $('announce'), dmgLayer: $('dmg-layer'), scopeOverlay: $('scope-overlay'),
      damageVignette: $('damage-vignette'), zoneVignette: $('zone-vignette'), muteBtn: $('mute-btn'),
      playerName: $('player-name'), resultCard: $('result-card'), resultBadge: $('result-badge'),
      resultTitle: $('result-title'), resultSub: $('result-sub'), resultRank: $('result-rank'),
      resultTotal: $('result-total'), resKills: $('res-kills'), resDamage: $('res-damage'),
      resAccuracy: $('res-accuracy'), resTime: $('res-time'),
    };
    this.slotEls = Array.from(document.querySelectorAll('.wslot'));
    this.dprC = Math.min(window.devicePixelRatio || 1, 2);
    this.el.compass.width = 560 * this.dprC; this.el.compass.height = 52 * this.dprC;
    this.compassCtx = this.el.compass.getContext('2d');
    this.dprM = Math.min(window.devicePixelRatio || 1, 2);
    this.el.minimap.width = 210 * this.dprM; this.el.minimap.height = 210 * this.dprM;
    this.minimapCtx = this.el.minimap.getContext('2d');
    this.minimapAccum = 0;
    this.hitTimer = 0;
    this.damageFlash = 0;
    this.zoneOpacity = 0;
    this.zoneText = '';
    this.zoneCls = '';
    this.announceTimer = null;
    try {
      const saved = localStorage.getItem('pb_nickname');
      if (saved) this.el.playerName.value = saved;
    } catch (e) { /* 忽略本地存储不可用 */ }
  }

  getNickname() {
    const name = (this.el.playerName.value || '').trim().slice(0, 10);
    const finalName = name || '无名幸存者';
    try { localStorage.setItem('pb_nickname', finalName); } catch (e) { /* ignore */ }
    return finalName;
  }

  setLoading(progress, text) {
    this.el.loaderFill.style.width = `${clamp(progress, 0, 100)}%`;
    if (text) this.el.loaderText.textContent = text;
  }

  hideLoading() {
    this.el.loading.classList.add('fade-out');
    setTimeout(() => this.el.loading.classList.add('hidden'), 520);
  }

  showFatal(msg) {
    this.el.loading.classList.add('hidden');
    this.el.fatal.classList.remove('hidden');
    this.el.fatal.querySelector('p').textContent = msg;
  }

  showScreen(name) {
    this.el.menu.classList.toggle('hidden', name !== 'menu');
    this.el.pause.classList.toggle('hidden', name !== 'paused');
    this.el.result.classList.toggle('hidden', name !== 'result');
    this.el.hud.classList.toggle('hidden', name === 'menu' || name === 'result');
    if (name === 'menu') document.body.classList.add('in-menu');
    else document.body.classList.remove('in-menu');
  }

  resetHUD() {
    this.el.killFeed.innerHTML = '';
    this.el.dmgLayer.innerHTML = '';
    this.el.hitmarker.style.opacity = '0';
    this.el.zoneWarning.classList.add('hidden');
    this.el.announce.classList.remove('show');
    this.el.scopeOverlay.classList.remove('active');
    this.el.crosshair.classList.remove('scoped', 'ads');
    this.el.actionProgress.classList.add('hidden');
    this.el.interactPrompt.classList.add('hidden');
    this.damageFlash = 0;
    this.zoneOpacity = 0;
    this.zoneText = '';
    this.zoneCls = '';
    this.hitTimer = 0;
    this.el.zoneVignette.style.opacity = '0';
    this.el.damageVignette.style.opacity = '0';
  }

  updateVitals(player, weapons) {
    const hp = Math.max(0, Math.round(player.health));
    this.el.healthFill.style.width = `${clamp(player.health, 0, 100)}%`;
    this.el.healthFill.classList.toggle('low', player.health < 30);
    this.el.healthNum.textContent = String(hp);
    this.el.boostFill.style.width = `${clamp(player.boost, 0, 100)}%`;
    this.el.armorLabel.textContent = player.armor > 0 ? `防弹衣 Lv.${player.armor}` : '防弹衣 无';
    this.el.medkitCount.textContent = String(weapons.consumables.medkit);
    this.el.energyCount.textContent = String(weapons.consumables.energy);
    this.el.stanceLabel.textContent = player.stanceLabel;

    if (player.healState.active) {
      const hs = player.healState;
      this.el.actionProgress.classList.remove('hidden');
      this.el.apLabel.textContent = hs.kind === 'medkit' ? '正在使用急救包' : '正在饮用能量饮料';
      this.el.apFill.style.width = `${clamp(hs.timer / hs.duration, 0, 1) * 100}%`;
    } else if (weapons.reloading) {
      this.el.actionProgress.classList.remove('hidden');
      this.el.apLabel.textContent = '换弹中';
      this.el.apFill.style.width = `${clamp(weapons.reloading.timer / weapons.reloading.duration, 0, 1) * 100}%`;
    } else if (!this.el.actionProgress.classList.contains('hidden')) {
      this.el.actionProgress.classList.add('hidden');
    }
  }

  updateWeaponHUD(weapons) {
    for (let i = 0; i < 3; i++) {
      const inst = weapons.getInstance(i);
      const el = this.slotEls[i];
      el.classList.toggle('active', weapons.slotIndex === i);
      el.classList.toggle('empty', !inst);
      const nameEl = el.querySelector('.ws-name');
      const ammoEl = el.querySelector('.ws-ammo');
      if (inst) {
        const def = WEAPONS[inst.defId];
        nameEl.textContent = def.name;
        ammoEl.textContent = String(inst.mag);
      } else {
        nameEl.textContent = '空';
        ammoEl.textContent = '—';
      }
    }
    const inst = weapons.currentInstance, def = weapons.def;
    if (!inst || !def) return;
    this.el.ammoMag.textContent = String(inst.mag);
    this.el.ammoReserve.textContent = String(weapons.reserve[def.ammo] || 0);
    this.el.ammoMag.classList.toggle('low', inst.mag <= Math.max(1, Math.ceil(def.mag * 0.2)));
    const mode = def.category === 'Pistol' ? '半自动' : def.auto ? '全自动' : def.category === 'SG' ? '双管霰弹' : def.category === 'SR' ? '栓动狙击' : '半自动';
    this.el.weaponName.textContent = `${def.name} · ${mode} · ${def.ammo}`;
  }

  updateCrosshair(weapons) {
    const p = this.ctx.player;
    const def = weapons.def;
    if (!def) return;
    const spread = weapons.getSpread(def);
    const fovRad = this.ctx.camera.fov * Math.PI / 180;
    const px = spread * (window.innerHeight * 0.5) / Math.tan(fovRad * 0.5);
    const gap = clamp(px + 3, 4, 90);
    this.el.crosshair.style.setProperty('--gap', `${gap.toFixed(1)}px`);
    const scoped = weapons.isScoped();
    this.el.crosshair.classList.toggle('scoped', scoped);
    this.el.crosshair.classList.toggle('ads', p.adsAmount > 0.55);
    this.el.scopeOverlay.classList.toggle('active', scoped);
  }

  showHitmarker(headshot, kill) {
    this.hitTimer = kill ? 0.34 : 0.2;
    this.el.hitmarker.style.opacity = '1';
    this.el.hitmarker.classList.toggle('kill', !!kill);
    this.el.hitmarker.classList.toggle('head', !!headshot && !kill);
  }

  addKillFeed(html, highlight = false) {
    const div = document.createElement('div');
    div.className = 'kf-item' + (highlight ? ' me' : '');
    div.innerHTML = html;
    this.el.killFeed.prepend(div);
    while (this.el.killFeed.children.length > 5) this.el.killFeed.lastChild.remove();
    setTimeout(() => {
      div.classList.add('fade');
      setTimeout(() => div.remove(), 500);
    }, 6500);
  }

  announce(text, sub = '', duration = 2.8) {
    this.el.announce.innerHTML = `<b>${text}</b>${sub ? `<span>${sub}</span>` : ''}`;
    this.el.announce.classList.add('show');
    if (this.announceTimer) clearTimeout(this.announceTimer);
    this.announceTimer = setTimeout(() => this.el.announce.classList.remove('show'), duration * 1000);
  }

  setInteract(info) {
    if (!info) {
      if (!this.el.interactPrompt.classList.contains('hidden')) this.el.interactPrompt.classList.add('hidden');
      return;
    }
    this.el.interactPrompt.classList.remove('hidden');
    this.el.promptName.textContent = info.name;
    this.el.promptSub.textContent = info.sub || '';
    this.el.promptName.style.color = info.css || '#f5efe2';
  }

  setScope(active) {
    this.el.scopeOverlay.classList.toggle('active', active);
  }

  setMuteIcon(muted) {
    this.el.muteBtn.textContent = muted ? '🔇' : '🔊';
    this.el.muteBtn.title = muted ? '开启声音' : '关闭声音';
  }

  updateZone(dt, zone, player) {
    const outside = zone.isOutside(player.pos.x, player.pos.z);
    this.el.zonePhase.textContent = zone.stage === 'finished' ? '决胜圈' : `第 ${zone.phaseNumber} / ${zone.totalPhases} 圈`;
    this.el.zoneTimer.textContent = formatTime(zone.timer);
    let bar = 1;
    if (zone.stage === 'waiting') {
      const total = zone.phaseIndex === 0 ? ZONE_PHASES[0].wait : ZONE_PHASES[zone.phaseIndex].wait;
      bar = 1 - zone.timer / total;
    } else if (zone.stage === 'shrinking') {
      const total = ZONE_PHASES[zone.phaseIndex].shrink;
      bar = 1 - zone.timer / total;
    }
    this.el.zoneBarFill.style.width = `${clamp(bar, 0, 1) * 100}%`;

    let text = '', cls = '';
    if (outside) { text = '⚠ 你在安全区外！立刻前往白圈'; cls = 'danger'; }
    else if (zone.stage === 'shrinking') { text = '蓝圈正在缩小，尽快进入安全区'; cls = 'warn'; }
    else if (zone.stage === 'waiting' && zone.timer <= 10) { text = `安全区将在 ${Math.ceil(zone.timer)} 秒后开始缩小`; cls = 'warn'; }
    else if (zone.stage === 'finished') { text = '最终安全区已锁定'; cls = 'warn'; }
    if (text !== this.zoneText) {
      this.zoneText = text;
      if (text) this.el.zoneWarning.textContent = text;
      this.el.zoneWarning.classList.toggle('hidden', !text);
    }
    if (cls !== this.zoneCls) {
      this.zoneCls = cls;
      this.el.zoneWarning.classList.remove('warn', 'danger');
      if (cls) this.el.zoneWarning.classList.add(cls);
    }

    const target = outside ? 0.58 + Math.sin(performance.now() * 0.004) * 0.1 : 0;
    this.zoneOpacity = damp(this.zoneOpacity, target, 6, dt);
    this.el.zoneVignette.style.opacity = this.zoneOpacity.toFixed(3);
  }

  updateNavigation(dt, player, zone, world) {
    this.drawCompass(player);
    this.minimapAccum += dt;
    if (this.minimapAccum >= 0.07) {
      this.minimapAccum = 0;
      this.drawMinimap(player, zone, world);
    }
  }

  drawCompass(player) {
    const ctx = this.compassCtx, W = 560, H = 52;
    ctx.setTransform(this.dprC, 0, 0, this.dprC, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const heading = ((-player.yaw * 180 / Math.PI) % 360 + 360) % 360;
    const pxPerDeg = 4.2;
    const range = W / 2 / pxPerDeg;
    const start = Math.floor((heading - range) / 5) * 5;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let d = start; d <= heading + range; d += 5) {
      const x = W / 2 + (d - heading) * pxPerDeg;
      if (x < -20 || x > W + 20) continue;
      const nd = ((d % 360) + 360) % 360;
      const major = nd % 90 === 0;
      const mid = nd % 45 === 0;
      const fade = 1 - Math.min(1, Math.abs(d - heading) / range) * 0.78;
      ctx.strokeStyle = `rgba(255,255,255,${0.55 * fade})`;
      ctx.lineWidth = major ? 2 : 1;
      const tickH = major ? 12 : mid ? 9 : 5;
      ctx.beginPath();
      ctx.moveTo(x, 4);
      ctx.lineTo(x, 4 + tickH);
      ctx.stroke();
      if (major) {
        const label = nd === 0 ? 'N' : nd === 90 ? 'E' : nd === 180 ? 'S' : 'W';
        ctx.fillStyle = nd === 0 ? '#ffb347' : `rgba(255,255,255,${0.96 * fade})`;
        ctx.font = 'bold 17px "Arial Black", "Microsoft YaHei", sans-serif';
        ctx.fillText(label, x, 33);
      } else if (mid) {
        const label = nd === 45 ? 'NE' : nd === 135 ? 'SE' : nd === 225 ? 'SW' : 'NW';
        ctx.fillStyle = `rgba(255,255,255,${0.7 * fade})`;
        ctx.font = 'bold 10px Arial, sans-serif';
        ctx.fillText(label, x, 32);
      } else if (nd % 15 === 0) {
        ctx.fillStyle = `rgba(255,255,255,${0.55 * fade})`;
        ctx.font = '10px Arial, sans-serif';
        ctx.fillText(String(nd), x, 31);
      }
    }
    ctx.fillStyle = '#ffb347';
    ctx.beginPath();
    ctx.moveTo(W / 2, 50);
    ctx.lineTo(W / 2 - 5, 42);
    ctx.lineTo(W / 2 + 5, 42);
    ctx.closePath();
    ctx.fill();
    this.el.compassDeg.textContent = `${Math.round(heading)}°`;
  }

  drawMinimap(player, zone, world) {
    const ctx = this.minimapCtx, S = 210, half = 200;
    const sc = S / (2 * half);
    const tx = (x) => (x + half) * sc;
    const tz = (z) => (z + half) * sc;
    ctx.setTransform(this.dprM, 0, 0, this.dprM, 0, 0);
    ctx.clearRect(0, 0, S, S);
    ctx.fillStyle = '#47623a';
    ctx.fillRect(0, 0, S, S);
    // 网格
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 1;
    for (let g = -150; g <= 150; g += 50) {
      ctx.beginPath(); ctx.moveTo(tx(g), 0); ctx.lineTo(tx(g), S); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, tz(g)); ctx.lineTo(S, tz(g)); ctx.stroke();
    }
    // 道路
    for (const r of world.mapRoads) {
      ctx.strokeStyle = r.type === 'asphalt' ? '#787c80' : '#9c8863';
      ctx.lineWidth = Math.max(2, r.width * sc);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(tx(r.x1), tz(r.z1));
      ctx.lineTo(tx(r.x2), tz(r.z2));
      ctx.stroke();
    }
    // 建筑
    ctx.fillStyle = '#d9c9a3';
    ctx.strokeStyle = 'rgba(40,32,22,0.65)';
    ctx.lineWidth = 0.7;
    for (const b of world.mapBuildings) {
      const x = tx(b.x - b.w / 2), z = tz(b.z - b.d / 2);
      ctx.fillRect(x, z, Math.max(1.5, b.w * sc), Math.max(1.5, b.d * sc));
      ctx.strokeRect(x, z, Math.max(1.5, b.w * sc), Math.max(1.5, b.d * sc));
    }
    // 据点名称
    ctx.font = 'bold 9px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = 'rgba(0,0,0,0.65)';
    ctx.fillStyle = 'rgba(255,250,235,0.9)';
    for (const l of world.mapLabels) {
      const x = tx(l.x), z = tz(l.z);
      ctx.strokeText(l.name, x, z + 2);
      ctx.fillText(l.name, x, z + 2);
    }
    // 蓝圈
    const cx = tx(zone.current.x), cz = tz(zone.current.z), cr = zone.current.r * sc;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, S, S);
    ctx.arc(cx, cz, cr, 0, TAU, true);
    ctx.fillStyle = 'rgba(40,128,255,0.38)';
    ctx.fill('evenodd');
    ctx.restore();
    ctx.strokeStyle = '#58b4ff';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(cx, cz, cr, 0, TAU);
    ctx.stroke();
    // 下一个安全区
    if (zone.next) {
      ctx.strokeStyle = 'rgba(255,255,255,0.95)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(tx(zone.next.x), tz(zone.next.z), Math.max(1, zone.next.r * sc), 0, TAU);
      ctx.stroke();
    }
    // 玩家箭头
    ctx.save();
    ctx.translate(tx(player.pos.x), tz(player.pos.z));
    ctx.rotate(-player.yaw);
    ctx.beginPath();
    ctx.moveTo(0, -6.5);
    ctx.lineTo(4.6, 5.2);
    ctx.lineTo(0, 2.6);
    ctx.lineTo(-4.6, 5.2);
    ctx.closePath();
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#121212';
    ctx.lineWidth = 1.3;
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    // 指北
    ctx.fillStyle = '#ffb347';
    ctx.font = 'bold 11px Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    ctx.strokeText('N', 7, 11);
    ctx.fillText('N', 7, 11);
  }

  update(dt) {
    if (this.hitTimer > 0) {
      this.hitTimer = Math.max(0, this.hitTimer - dt);
      this.el.hitmarker.style.opacity = String(clamp(this.hitTimer / 0.16, 0, 1));
    }
    if (this.damageFlash > 0) {
      this.damageFlash = Math.max(0, this.damageFlash - dt * 1.8);
      this.el.damageVignette.style.opacity = String(clamp(this.damageFlash, 0, 1) * 0.85);
    }
  }

  flashDamage(amount = 10) {
    this.damageFlash = Math.min(1, this.damageFlash + 0.35 + amount * 0.015);
    this.el.damageVignette.style.opacity = String(clamp(this.damageFlash, 0, 1) * 0.85);
  }

  spawnDamageNumber(worldPos, amount, opts = {}) {
    const v = worldPos.clone().project(this.ctx.camera);
    if (v.z > 1 || v.z < -1 || Math.abs(v.x) > 1.05 || Math.abs(v.y) > 1.05) return;
    const x = (v.x * 0.5 + 0.5) * window.innerWidth;
    const y = (-v.y * 0.5 + 0.5) * window.innerHeight;
    const div = document.createElement('div');
    div.className = 'dmg-num' + (opts.headshot ? ' head' : '') + (opts.kill ? ' kill' : '');
    div.textContent = opts.prefix ? `${opts.prefix}${Math.round(amount)}` : String(Math.round(amount));
    div.style.left = `${x}px`;
    div.style.top = `${y}px`;
    this.el.dmgLayer.appendChild(div);
    while (this.el.dmgLayer.children.length > 24) this.el.dmgLayer.firstChild.remove();
    setTimeout(() => div.remove(), 950);
  }

  showResult(data) {
    this.el.resultCard.classList.toggle('victory', data.victory);
    this.el.resultCard.classList.toggle('defeat', !data.victory);
    this.el.resultBadge.textContent = data.victory ? 'WINNER WINNER CHICKEN DINNER' : 'MATCH FINISHED';
    this.el.resultTitle.textContent = data.victory ? '大吉大利，今晚吃鸡！' : '很遗憾，你已阵亡';
    this.el.resultSub.textContent = data.victory
      ? `「${data.nickname}」是这片战场最后的幸存者，30 人之中笑到了最后。`
      : `你以第 ${data.rank} 名的成绩结束了本局。下次记得抢占掩体、留意蓝圈。`;
    this.el.resultRank.textContent = `#${data.rank}`;
    this.el.resultTotal.textContent = `/ ${data.total}`;
    this.el.resKills.textContent = String(data.kills);
    this.el.resDamage.textContent = String(Math.round(data.damage));
    this.el.resAccuracy.textContent = `${data.accuracy}%`;
    this.el.resTime.textContent = formatTime(data.time);
    this.showScreen('result');
  }
}
