// 全局配置、武器数据与通用工具
export const TAU = Math.PI * 2;

export const MAP = {
  half: 200,
  boundRadius: 192,
  spawn: { x: 0, z: 36, yaw: 0 },
  botCount: 29,
};

export const PLAYER = {
  radius: 0.38,
  eyeStand: 1.66,
  eyeCrouch: 1.12,
  eyeProne: 0.58,
  walkSpeed: 4.7,
  sprintSpeed: 6.9,
  crouchSpeed: 2.75,
  proneSpeed: 1.35,
  accel: 14,
  jumpVel: 6.4,
  gravity: 18,
  baseFov: 72,
  sprintFov: 79,
  sens: 0.0021,
  maxHealth: 100,
  maxBoost: 100,
};

export const WEAPONS = {
  m416: {
    id: 'm416', name: 'M416', cn: 'M416 突击步枪', category: 'AR', slot: 'primary',
    ammo: '5.56', mag: 30, reserveMax: 180, damage: 31, headMult: 1.9,
    rpm: 700, auto: true, pellets: 1, reload: 2.2,
    range: 170, falloffStart: 55, falloffEnd: 150, minDamageFactor: 0.62,
    spreadHip: 0.018, spreadAds: 0.0045, spreadMove: 0.016, spreadPerShot: 0.0022, spreadMax: 0.048,
    recoilV: 0.0105, recoilH: 0.0065, recoilRecover: 7.5,
    adsFov: 50, adsTime: 0.16, rarity: 'rare', desc: '均衡稳定的全自动突击步枪',
  },
  akm: {
    id: 'akm', name: 'AKM', cn: 'AKM 突击步枪', category: 'AR', slot: 'primary',
    ammo: '7.62', mag: 30, reserveMax: 150, damage: 39, headMult: 2.0,
    rpm: 600, auto: true, pellets: 1, reload: 2.45,
    range: 170, falloffStart: 55, falloffEnd: 150, minDamageFactor: 0.65,
    spreadHip: 0.022, spreadAds: 0.006, spreadMove: 0.018, spreadPerShot: 0.003, spreadMax: 0.06,
    recoilV: 0.0155, recoilH: 0.011, recoilRecover: 7.0,
    adsFov: 54, adsTime: 0.17, rarity: 'epic', desc: '威力强劲，后坐力较大',
  },
  ump45: {
    id: 'ump45', name: 'UMP45', cn: 'UMP45 冲锋枪', category: 'SMG', slot: 'primary',
    ammo: '.45', mag: 25, reserveMax: 200, damage: 24, headMult: 1.6,
    rpm: 660, auto: true, pellets: 1, reload: 2.0,
    range: 110, falloffStart: 30, falloffEnd: 95, minDamageFactor: 0.5,
    spreadHip: 0.016, spreadAds: 0.005, spreadMove: 0.011, spreadPerShot: 0.0018, spreadMax: 0.04,
    recoilV: 0.0068, recoilH: 0.004, recoilRecover: 8.5,
    adsFov: 54, adsTime: 0.14, rarity: 'uncommon', desc: '近距离稳定可控，射速快',
  },
  s686: {
    id: 's686', name: 'S686', cn: 'S686 双管霰弹枪', category: 'SG', slot: 'primary',
    ammo: '12g', mag: 2, reserveMax: 40, damage: 12, headMult: 1.5,
    rpm: 210, auto: false, pellets: 9, reload: 2.3,
    range: 45, falloffStart: 11, falloffEnd: 36, minDamageFactor: 0.2,
    spreadHip: 0.058, spreadAds: 0.044, spreadMove: 0.01, spreadPerShot: 0, spreadMax: 0.07,
    recoilV: 0.036, recoilH: 0.016, recoilRecover: 6.0,
    adsFov: 62, adsTime: 0.15, rarity: 'uncommon', desc: '贴脸两连喷，一发入魂',
  },
  kar98k: {
    id: 'kar98k', name: 'Kar98k', cn: 'Kar98k 栓动狙击枪', category: 'SR', slot: 'primary',
    ammo: '7.62', mag: 5, reserveMax: 60, damage: 96, headMult: 2.25,
    rpm: 42, auto: false, pellets: 1, reload: 3.0,
    range: 420, falloffStart: 220, falloffEnd: 420, minDamageFactor: 0.85,
    spreadHip: 0.032, spreadAds: 0.0008, spreadMove: 0.022, spreadPerShot: 0, spreadMax: 0.04,
    recoilV: 0.052, recoilH: 0.018, recoilRecover: 5.5,
    adsFov: 17, adsTime: 0.26, scope: true, rarity: 'epic', desc: '八倍镜栓狙，爆头一枪带走',
  },
  p92: {
    id: 'p92', name: 'P92', cn: 'P92 手枪', category: 'Pistol', slot: 'sidearm',
    ammo: '9mm', mag: 15, reserveMax: 120, damage: 27, headMult: 1.7,
    rpm: 400, auto: false, pellets: 1, reload: 1.6,
    range: 90, falloffStart: 28, falloffEnd: 80, minDamageFactor: 0.5,
    spreadHip: 0.014, spreadAds: 0.006, spreadMove: 0.01, spreadPerShot: 0.004, spreadMax: 0.045,
    recoilV: 0.012, recoilH: 0.006, recoilRecover: 9,
    adsFov: 60, adsTime: 0.12, rarity: 'common', desc: '可靠的副武器，换弹迅速',
  },
};

export const WEAPON_IDS = Object.keys(WEAPONS);

export const AMMO_TYPES = {
  '5.56': { name: '5.56mm', color: 0x8fd16a, css: '#8fd16a' },
  '7.62': { name: '7.62mm', color: 0xffb454, css: '#ffb454' },
  '.45': { name: '.45 ACP', color: 0x6fc3ff, css: '#6fc3ff' },
  '9mm': { name: '9mm', color: 0xffe07a, css: '#ffe07a' },
  '12g': { name: '12 号霰弹', color: 0xff7a7a, css: '#ff7a7a' },
};

export const RARITY = {
  common: { color: 0xc7d0d4, css: '#c7d0d4', label: '普通' },
  uncommon: { color: 0x62d46f, css: '#62d46f', label: '精良' },
  rare: { color: 0x4da6ff, css: '#4da6ff', label: '稀有' },
  epic: { color: 0xc77dff, css: '#c77dff', label: '史诗' },
  legendary: { color: 0xffb84d, css: '#ffb84d', label: '传说' },
};

export const ZONE_PHASES = [
  { wait: 42, shrink: 30, radius: 122, dps: 1.5 },
  { wait: 28, shrink: 24, radius: 74, dps: 3 },
  { wait: 24, shrink: 20, radius: 42, dps: 5 },
  { wait: 20, shrink: 16, radius: 22, dps: 8 },
  { wait: 16, shrink: 14, radius: 9, dps: 12 },
  { wait: 12, shrink: 16, radius: 1.4, dps: 20 },
];

export const ZONE_INITIAL_RADIUS = 185;

export const BOT_NAMES = [
  '伏地魔本魔', '三级头收藏家', '空投快递员', '决赛圈老六', '刚枪王', '舔包大师',
  'P城城主', '毒圈赛跑冠军', '人体描边大师', '平底锅战神', '夕阳红枪法', '苟到吃鸡',
  '信号枪选手', '车神附体', '搜刮狂魔', '霰弹枪艺术家', '八倍镜压枪', '战地医疗兵',
  '独狼玩家', '雷神再世', '军事基地保安', '农场主', '废墟探险家', '跑毒选手',
  '佛系玩家', '老阴比', '桥头收费站', '麦田守望者', '空降萌新',
];

export const BOT_SHIRTS = [0x4b5d3a, 0x6b5a3e, 0x3c4650, 0x5b3b32, 0x2f3a2f, 0x6f6a58, 0x3f4a5c, 0x574a3a];
export const BOT_PANTS = [0x2c2f33, 0x3a3d35, 0x2b3340, 0x40382e];
export const BOT_HELMETS = [0x3c4a3a, 0x4a4f52, 0x2c3329];

// ---------- 数学与随机工具 ----------
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, lambda, dt) => lerp(a, b, 1 - Math.exp(-lambda * dt));
export const rand = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
export const randInt = (a, b) => Math.floor(rand(a, b + 1));
export const choice = (arr) => arr[Math.floor(Math.random() * arr.length)];

export function weightedChoice(items) {
  let total = 0;
  for (const it of items) total += it.w;
  let r = Math.random() * total;
  for (const it of items) {
    r -= it.w;
    if (r <= 0) return it;
  }
  return items[items.length - 1];
}

export function angleDelta(from, to) {
  let d = (to - from) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}

export function dampAngle(from, to, lambda, dt) {
  return from + angleDelta(from, to) * (1 - Math.exp(-lambda * dt));
}

export function formatTime(sec) {
  sec = Math.max(0, Math.ceil(sec));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

// 可复现的伪随机数生成器（用于场景生成）
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
