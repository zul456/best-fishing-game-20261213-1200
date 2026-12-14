// Lantern Pond — a quiet day of fishing.
// Cast with a power + angle meter, watch the bobber, strike on the plunge,
// then feather the tension meter to land the fish. Sell your creel, upgrade
// rod / lure / line, and see what each day on the pond was worth.
//
// Controls: hold & release Space (or mouse) to cast · W/S or ↑/↓ aim angle ·
// Space/click to strike · hold & release to reel · L log · B shop · H help · M mute.

import { SPECIES, RARITIES, UPGRADES, WEATHERS, DAY_LENGTH, pickSpecies, rollWeight, fishValue } from './data.js';
import { W, H, WATER_Y, drawScene, drawFishShape, panel, text, rodTip } from './render.js';
import { ensureAudio, toggleMute, isMuted, setMood, sfx } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(location.search);

// Seeded RNG so a ?seed= link replays the same pond.
let seed = (parseInt(params.get('seed') || '', 10) || (Math.random() * 1e9)) >>> 0;
function rng() {
  seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const rand = (a, b) => a + rng() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const fmt = (n) => n.toLocaleString('en-US');

const S = {
  screen: 'title',           // 'title' | 'play'
  overlay: null,             // null | 'help' | 'log' | 'shop' | 'catch' | 'summary'
  phase: 'idle',             // idle | charging | castFly | waiting | bite | reeling
  time: 0, day: 1, dayT: 0.8, dayLeft: DAY_LENGTH,
  weather: WEATHERS[0], weatherSwitched: false,
  coins: 30,
  upgrades: { rod: 0, lure: 0, line: 0 },
  creel: [],                 // [{sp, kg, value}]
  log: {},                   // speciesId -> {count, best}
  dayStats: { caught: 0, soldCoins: 0, best: null },
  totalCaught: 0,
  angle: 42,                 // degrees
  power: 0, powerDir: 1,
  bobber: { active: false, x: 0, y: 0, vx: 0, vy: 0, floating: false, spin: 0 },
  ripples: [], particles: [], shadows: [],
  waitTimer: 0, nibbleTimer: 0, biteTimer: 0, approaching: null,
  hooked: null, hookedFishPos: { x: 800, y: WATER_Y + 40 },
  tension: 0, strain: 0, progress: 0, reelingHeld: false,
  pullTimer: 2, pulling: 0, reelClickTimer: 0,
  lastCatch: null, lastCatchNew: false,
  message: '', messageUntil: 0,
  buttons: [], mouse: { x: 0, y: 0 },
  summary: null,
};

function say(msg, seconds = 3.2) {
  S.message = msg; S.messageUntil = S.time + seconds;
  statusEl.textContent = msg;
}
const creelValue = () => S.creel.reduce((a, f) => a + f.value, 0);

function spawnShadows() {
  S.shadows = [];
  for (let i = 0; i < 8; i++) {
    const sp = SPECIES[(rng() * 8) | 0];
    S.shadows.push({
      sp, x: rand(420, 1220), y: WATER_Y + 42 + sp.depth * 150 + rand(-16, 16),
      dir: rng() < 0.5 ? -1 : 1, speed: rand(14, 34), phase: rand(0, 6),
      len: sp.len * rand(0.55, 0.85), target: null,
    });
  }
}
spawnShadows();

function splash(x, y, n = 16, color = '#dff2fa', power = 1) {
  for (let i = 0; i < n; i++) {
    S.particles.push({
      x: x + rand(-8, 8), y, vx: rand(-70, 70) * power, vy: rand(-190, -40) * power,
      r: rand(1.6, 3.8), life: rand(0.4, 0.9), maxLife: 0.9, color, grav: 620,
    });
  }
  S.ripples.push({ x, r: 8, max: 64 * power });
}
function sparkle(x, y, color = '#ffd166') {
  for (let i = 0; i < 22; i++) {
    const a = rand(0, Math.PI * 2), v = rand(30, 150);
    S.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, r: rand(1.6, 3.4), life: rand(0.5, 1.1), maxLife: 1.1, color, grav: 120 });
  }
}

// ---------- core actions ----------
function startDay() {
  S.dayLeft = DAY_LENGTH; S.dayT = 0.02; S.weatherSwitched = false;
  S.dayStats = { caught: 0, soldCoins: 0, best: null };
  S.phase = 'idle'; S.bobber.active = false; S.overlay = null; S.screen = 'play';
  say(`Day ${S.day} — ${S.weather.icon} ${S.weather.name}. ${S.weather.note}`, 4.5);
}

function beginCharge() {
  if (S.phase !== 'idle') return;
  S.phase = 'charging'; S.power = 0; S.powerDir = 1;
}

function releaseCast() {
  if (S.phase !== 'charging') return;
  const tip = rodTip(S);
  const speed = 330 + S.power * (470 + S.upgrades.rod * 42);
  const rad = (S.angle * Math.PI) / 180;
  S.bobber = {
    active: true, x: tip.x, y: tip.y,
    vx: Math.cos(rad) * speed, vy: -Math.sin(rad) * speed,
    floating: false, spin: 0,
  };
  S.phase = 'castFly';
  sfx.castWhoosh();
}

function landBobber() {
  const b = S.bobber;
  b.y = WATER_Y + 5; b.floating = true;
  const dist01 = clamp((b.x - 400) / 820, 0, 1);
  S.castDistance01 = dist01;
  splash(b.x, WATER_Y + 2, b.x > 1150 ? 22 : 15, '#dff2fa', 1);
  sfx.splash(b.x > 1150);
  S.phase = 'waiting';
  const biteRate = S.weather.bite * (1 + S.upgrades.lure * 0.2);
  S.waitTimer = rand(2.6, 7.5) / biteRate * (1.15 - dist01 * 0.35);
  S.nibbleTimer = rand(0.9, 1.8);
  // A shadow turns toward the bobber — watch it come.
  S.approaching = S.shadows[(rng() * S.shadows.length) | 0];
  S.approaching.target = { x: b.x + rand(-24, 24), y: WATER_Y + rand(36, 66) };
  say(dist01 > 0.82 ? 'A long cast! Deep water, big secrets…' : dist01 < 0.18 ? 'A short cast, close to the dock.' : 'Bobber settled. Watch it…', 2.4);
}

function startBite() {
  S.phase = 'bite';
  S.biteTimer = 0.85 + S.upgrades.lure * 0.06;
  splash(S.bobber.x, WATER_Y + 2, 12, '#ffffff', 0.8);
  sfx.bite();
  say('STRIKE! Press Space!', 1.2);
}

function strike() {
  if (S.phase === 'waiting') {
    sfx.strike(); splash(S.bobber.x, WATER_Y + 2, 10);
    say('Too soon — you spooked it. Reel in and cast again.', 2.8);
    resetCast();
    return;
  }
  if (S.phase !== 'bite') return;
  sfx.strike();
  const sp = pickSpecies(rng, {
    lureTier: S.upgrades.lure, distance01: S.castDistance01 || 0.4,
    dayT: S.dayT, weather: S.weather,
  });
  const kg = rollWeight(rng, sp);
  S.hooked = { sp, kg, value: fishValue(sp, kg) };
  S.phase = 'reeling';
  S.tension = 46; S.strain = 0; S.progress = 4;
  S.pullTimer = rand(0.8, 1.6); S.pulling = 0;
  S.hookedFishPos = { x: S.bobber.x, y: WATER_Y + 44 };
  splash(S.bobber.x, WATER_Y + 2, 26, '#ffffff', 1.3);
  say(`Hooked! Something ${sp.fight > 0.7 ? 'heavy' : sp.fight > 0.4 ? 'strong' : 'lively'} is on the line!`, 2.6);
}

function resetCast() {
  S.phase = 'idle'; S.bobber.active = false; S.hooked = null;
  S.reelingHeld = false; S.tension = 0; S.strain = 0; S.progress = 0;
  if (S.approaching) { S.approaching.target = null; S.approaching = null; }
  maybeDayEnd();
}

function landFish() {
  const f = S.hooked;
  S.creel.push(f);
  S.totalCaught++;
  S.dayStats.caught++;
  if (!S.dayStats.best || f.value > S.dayStats.best.value) S.dayStats.best = f;
  const prev = S.log[f.sp.id];
  S.lastCatchNew = !prev;
  S.log[f.sp.id] = { count: (prev?.count || 0) + 1, best: Math.max(prev?.best || 0, f.kg) };
  S.lastCatch = f;
  splash(400, WATER_Y + 2, 34, '#ffffff', 1.5);
  sparkle(400, WATER_Y - 40, RARITIES[f.sp.rarity].color);
  sfx.catchFanfare(f.sp.rarity); sfx.splash(true);
  S.phase = 'idle'; S.bobber.active = false; S.hooked = null; S.reelingHeld = false;
  S.overlay = 'catch';
  say(`Caught a ${f.sp.name} — ${f.kg.toFixed(2)} kg!`, 4);
}

function loseFish(reason) {
  if (reason === 'snap') { sfx.snap(); say('SNAP! The line gave way… upgrade your line at the shop (B).', 3.6); }
  else { sfx.escape(); say('It shook the hook and slipped away…', 3.2); }
  splash(S.hookedFishPos.x, WATER_Y + 2, 20, '#ffffff', 1.1);
  resetCast();
}

function sellAll() {
  if (!S.creel.length) { sfx.denied(); say('Your creel is empty — catch something first!', 2.6); return 0; }
  const total = creelValue();
  S.coins += total; S.dayStats.soldCoins += total;
  const n = S.creel.length;
  S.creel = [];
  sfx.coin();
  say(`Sold ${n} fish for ${fmt(total)} coins. The lantern-keeper approves.`, 3.4);
  return total;
}

function buyUpgrade(id) {
  const def = UPGRADES.find((u) => u.id === id);
  const tier = S.upgrades[id];
  if (tier >= 4) { sfx.denied(); say(`${def.name} is already the finest there is.`, 2.4); return false; }
  const price = def.prices[tier + 1];
  if (S.coins < price) { sfx.denied(); say(`Need ${fmt(price)} coins for the ${def.tiers[tier + 1]} — sell some fish!`, 2.8); return false; }
  S.coins -= price; S.upgrades[id]++;
  sfx.buy(); sparkle(640, 300);
  say(`${def.icon} ${def.tiers[tier + 1]} equipped! ${def.note}`, 3.4);
  return true;
}

function maybeDayEnd() {
  if (S.screen === 'play' && S.dayLeft <= 0 && S.phase === 'idle' && !S.overlay) endDay();
}
function endDay() {
  S.summary = {
    day: S.day, caught: S.dayStats.caught, sold: S.dayStats.soldCoins,
    creelCount: S.creel.length, creelVal: creelValue(), best: S.dayStats.best,
    worth: S.dayStats.soldCoins + creelValue(), coins: S.coins,
  };
  S.overlay = 'summary';
  S.bobber.active = false; S.phase = 'idle';
  sfx.dayEnd();
}
function nextDay() {
  S.day++;
  S.weather = WEATHERS[(rng() * WEATHERS.length) | 0];
  startDay();
}

// ---------- update ----------
function update(dt) {
  S.time += dt;
  setMood(S.dayT > 0.72 ? 'dusk' : 'day');

  // Ambient shadows always cruise.
  for (const f of S.shadows) {
    if (f.target) {
      const dx = f.target.x - f.x, dy = f.target.y - f.y;
      const d = Math.hypot(dx, dy) || 1;
      f.dir = dx >= 0 ? 1 : -1;
      if (d > 8) { f.x += (dx / d) * 46 * dt; f.y += (dy / d) * 30 * dt; }
      else f.x += Math.sin(S.time * 2 + f.phase) * 6 * dt;
    } else {
      f.x += f.dir * f.speed * dt;
      f.y += Math.sin(S.time * 1.4 + f.phase) * 5 * dt;
      if (f.x > 1245) f.dir = -1;
      if (f.x < 395) f.dir = 1;
    }
  }
  for (const p of S.particles) {
    p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += (p.grav || 500) * dt;
  }
  S.particles = S.particles.filter((p) => p.life > 0);
  for (const r of S.ripples) r.r += 42 * dt;
  S.ripples = S.ripples.filter((r) => r.r < r.max);
  if (S.bobber.floating && rng() < dt * 0.7) S.ripples.push({ x: S.bobber.x, r: 6, max: 46 });

  if (S.screen !== 'play' || S.overlay) return;

  // The day passes dawn → dusk.
  if (S.phase !== 'reeling') S.dayLeft -= dt;
  S.dayT = clamp(1 - S.dayLeft / DAY_LENGTH, 0, 1);
  if (!S.weatherSwitched && S.dayT > 0.52 && rng() < 0.55) {
    S.weatherSwitched = true;
    S.weather = WEATHERS[(rng() * WEATHERS.length) | 0];
    say(`The weather turns: ${S.weather.icon} ${S.weather.name}. ${S.weather.note}`, 4);
  }
  if (S.dayLeft <= 0 && (S.phase === 'idle' || S.phase === 'waiting' || S.phase === 'bite')) {
    say('Last light fades over the pond…', 3);
    endDay(); return;
  }

  if (keys.has('arrowup') || keys.has('w')) S.angle = clamp(S.angle + 34 * dt, 18, 68);
  if (keys.has('arrowdown') || keys.has('s')) S.angle = clamp(S.angle - 34 * dt, 18, 68);

  if (S.phase === 'charging') {
    S.power += S.powerDir * dt * 1.15;
    if (S.power >= 1) { S.power = 1; S.powerDir = -1; }
    if (S.power <= 0) { S.power = 0; S.powerDir = 1; }
  } else if (S.phase === 'castFly') {
    const b = S.bobber;
    b.vy += 880 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.spin += dt * 9;
    if (b.x > 1232) { b.x = 1232; b.vx = 0; }
    if (b.y >= WATER_Y + 5 && b.vy > 0) landBobber();
  } else if (S.phase === 'waiting') {
    S.waitTimer -= dt; S.nibbleTimer -= dt;
    if (S.nibbleTimer <= 0 && S.waitTimer > 0.6) {
      S.nibbleTimer = rand(0.8, 1.9);
      S.ripples.push({ x: S.bobber.x + rand(-14, 14), r: 5, max: 40 });
      sfx.plip();
    }
    if (S.waitTimer <= 0) startBite();
  } else if (S.phase === 'bite') {
    S.biteTimer -= dt;
    if (rng() < dt * 14) splash(S.bobber.x, WATER_Y + 2, 3, '#ffffff', 0.6);
    if (S.biteTimer <= 0) {
      sfx.escape();
      say('It took the bait and left. Cast again!', 2.8);
      resetCast();
    }
  } else if (S.phase === 'reeling' && S.hooked) {
    const sp = S.hooked.sp;
    // Fish surges in bursts; you feather the tension between them.
    S.pullTimer -= dt;
    if (S.pullTimer <= 0) { S.pulling = rand(0.55, 1.0); S.pullTimer = rand(1.1, 2.3) - sp.fight * 0.5; if (sp.fight > 0.55) sfx.creak(); }
    if (S.pulling > 0) S.pulling -= dt;
    const pullForce = S.pulling > 0 ? sp.fight * 46 : sp.fight * 9;
    S.tension += ((S.reelingHeld ? 58 : -52) + pullForce) * dt;
    S.tension = clamp(S.tension, 0, 100);

    const greenHi = 70 + S.upgrades.line * 4;
    const inGreen = S.tension >= 30 && S.tension <= greenHi;
    if (inGreen) {
      const rate = (10.5 + S.upgrades.rod * 1.9) * (1.18 - sp.fight * 0.42) / (0.72 + S.hooked.kg / 9);
      S.progress += rate * dt * (S.reelingHeld ? 1 : 0.4);
      S.reelClickTimer -= dt;
      if (S.reelingHeld && S.reelClickTimer <= 0) { S.reelClickTimer = 0.09; sfx.reelClick(); }
    } else if (S.tension < 18) {
      S.progress -= 5.5 * dt; // slack line: it runs
    } else if (S.tension > greenHi) {
      S.progress += 2.2 * dt; // hauling hard gains a little, at a price
    }
    if (S.tension > 86) S.strain += dt * ((S.tension - 86) / 11) * (1.35 - S.upgrades.line * 0.2);
    else S.strain = Math.max(0, S.strain - dt * 0.55);

    const t01 = clamp(S.progress / 100, 0, 1);
    S.hookedFishPos.x = S.bobber.x + (398 - S.bobber.x) * t01;
    S.hookedFishPos.y = WATER_Y + 46 - t01 * 22 + Math.sin(S.time * 7) * 7 - (S.pulling > 0 ? 12 : 0);
    S.bobber.x = S.hookedFishPos.x; S.bobber.y = WATER_Y + 5;
    if (rng() < dt * (4 + sp.fight * 9)) splash(S.hookedFishPos.x, WATER_Y + 2, 5, '#ffffff', 0.9);

    if (S.strain >= 1) loseFish('snap');
    else if (S.progress >= 100) landFish();
    else if (S.progress <= -14) loseFish('escape');
  }
}

// ---------- input ----------
const keys = new Set();
function pressDown() {
  ensureAudio();
  if (S.screen !== 'play' || S.overlay) return;
  if (S.phase === 'idle') beginCharge();
  else if (S.phase === 'waiting' || S.phase === 'bite') strike();
  else if (S.phase === 'reeling') S.reelingHeld = true;
}
function pressUp() {
  if (S.screen !== 'play' || S.overlay) return;
  if (S.phase === 'charging') releaseCast();
  else if (S.phase === 'reeling') S.reelingHeld = false;
}

window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if ([' ', 'arrowup', 'arrowdown'].includes(k)) e.preventDefault();
  if (e.repeat) return;
  keys.add(k);
  ensureAudio();
  if (k === 'm') { say(toggleMute() ? 'Sound off.' : 'Sound on.', 1.6); return; }
  if (S.screen === 'title') {
    if (k === 'enter' || k === ' ') { S.screen = 'play'; startDay(); }
    else if (k === 'h') S.overlay = S.overlay === 'help' ? null : 'help';
    return;
  }
  if (S.overlay === 'catch') { if (k === 'enter' || k === ' ' || k === 'escape') { S.overlay = null; maybeDayEnd(); } return; }
  if (S.overlay === 'summary') { if (k === 'enter' || k === ' ') nextDay(); return; }
  if (S.overlay === 'shop') {
    if (k === 'escape' || k === 'b' || k === 'enter') S.overlay = null;
    else if (k === 's') sellAll();
    else if (k === '1') buyUpgrade('rod');
    else if (k === '2') buyUpgrade('lure');
    else if (k === '3') buyUpgrade('line');
    return;
  }
  if (S.overlay === 'log') { if (k === 'escape' || k === 'l' || k === 'enter') S.overlay = null; return; }
  if (S.overlay === 'help') { if (k === 'escape' || k === 'h' || k === 'enter') S.overlay = null; return; }
  if (k === 'l') { S.overlay = 'log'; sfx.ui(); }
  else if (k === 'b') { S.overlay = 'shop'; sfx.ui(); }
  else if (k === 'h') { S.overlay = 'help'; sfx.ui(); }
  else if (k === 'r' && (S.phase === 'waiting' || S.phase === 'bite')) { say('Reeled in. Cast again when ready.', 2); resetCast(); }
  else if (k === ' ') pressDown();
});
window.addEventListener('keyup', (e) => {
  const k = e.key.toLowerCase();
  keys.delete(k);
  if (k === ' ') pressUp();
});

function canvasPos(e) {
  const r = canvas.getBoundingClientRect();
  return { x: (e.clientX - r.left) * (W / r.width), y: (e.clientY - r.top) * (H / r.height) };
}
canvas.addEventListener('mousemove', (e) => { S.mouse = canvasPos(e); });
canvas.addEventListener('mousedown', (e) => {
  ensureAudio();
  const p = canvasPos(e); S.mouse = p;
  const btn = [...S.buttons].reverse().find((b) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h);
  if (btn) { btn.action(); return; }
  pressDown();
});
window.addEventListener('mouseup', () => pressUp());
canvas.addEventListener('wheel', (e) => {
  if (S.screen === 'play' && !S.overlay && S.phase === 'idle')
    S.angle = clamp(S.angle - Math.sign(e.deltaY) * 2.5, 18, 68);
}, { passive: true });

// ---------- UI drawing ----------
function button(x, y, w, h, label, action, opts = {}) {
  const hover = S.mouse.x >= x && S.mouse.x <= x + w && S.mouse.y >= y && S.mouse.y <= y + h;
  ctx.fillStyle = opts.disabled ? 'rgba(90,96,104,0.85)' : hover ? '#e8a04c' : (opts.color || '#c97b3d');
  panel(ctx, x, y, w, h, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(255,230,190,0.65)'; ctx.lineWidth = 2; ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 + 1, opts.size || 19, opts.disabled ? '#cfd4d8' : '#fff8ea', 'center', 800);
  if (!opts.disabled) S.buttons.push({ x, y, w, h, action });
  return hover;
}

function drawHUD() {
  // Top-left: day + sun progress + weather.
  ctx.fillStyle = 'rgba(16,24,36,0.62)'; panel(ctx, 16, 14, 318, 66, 14); ctx.fill();
  const clock = S.dayT < 0.14 ? '🌅 Dawn' : S.dayT < 0.42 ? '🌤 Morning' : S.dayT < 0.66 ? '☀ Midday' : S.dayT < 0.86 ? '🌇 Golden hour' : '🏮 Lantern light';
  text(ctx, `Day ${S.day} · ${clock}`, 34, 36, 20, '#f6ead2', 'left', 800);
  ctx.fillStyle = 'rgba(255,255,255,0.18)'; panel(ctx, 34, 54, 190, 10, 5); ctx.fill();
  const dg = ctx.createLinearGradient(34, 0, 224, 0);
  dg.addColorStop(0, '#f6c177'); dg.addColorStop(0.6, '#ffe9a8'); dg.addColorStop(1, '#ff9a5c');
  ctx.fillStyle = dg; panel(ctx, 34, 54, Math.max(10, 190 * S.dayT), 10, 5); ctx.fill();
  text(ctx, `${S.weather.icon} ${S.weather.name}`, 238, 59, 15.5, '#cfe0ea', 'left', 700);

  // Top-right: coins, creel, menu buttons.
  ctx.fillStyle = 'rgba(16,24,36,0.62)'; panel(ctx, W - 472, 14, 456, 66, 14); ctx.fill();
  text(ctx, `🪙 ${fmt(S.coins)}`, W - 452, 47, 23, '#ffd166', 'left', 900);
  text(ctx, `🧺 ${S.creel.length} fish · ${fmt(creelValue())}c`, W - 338, 47, 17, '#e8f0e9', 'left', 700);
  button(W - 196, 28, 52, 38, '📖', () => { S.overlay = 'log'; sfx.ui(); }, { size: 19, color: '#4a6a7e' });
  button(W - 136, 28, 52, 38, '🏪', () => { S.overlay = 'shop'; sfx.ui(); }, { size: 19, color: '#4a6a7e' });
  button(W - 76, 28, 52, 38, isMuted() ? '🔇' : '🔊', () => { ensureAudio(); toggleMute(); }, { size: 19, color: '#4a6a7e' });

  // Toast message.
  if (!S.overlay && S.time < S.messageUntil && S.message) {
    ctx.font = '700 20px system-ui, sans-serif';
    const w = ctx.measureText(S.message).width + 44;
    ctx.fillStyle = 'rgba(16,24,36,0.72)'; panel(ctx, W / 2 - w / 2, 94, w, 42, 21); ctx.fill();
    text(ctx, S.message, W / 2, 116, 20, '#fdf3da', 'center', 700);
  }

  // Contextual hint bar.
  const hints = {
    idle: 'Hold SPACE / mouse to charge · release to cast · W/S aim angle · L log · B shop',
    charging: 'Release to cast! Land it far for rarer fish…',
    castFly: 'Away it goes…',
    waiting: 'Watch the bobber. Nibbles are lies — strike on the plunge! (R reels in)',
    bite: 'STRIKE NOW — Space or click!',
    reeling: 'Hold to reel, release to give line. Keep tension in the GREEN!',
  };
  if (!S.overlay) {
    ctx.fillStyle = 'rgba(16,24,36,0.55)'; panel(ctx, W / 2 - 360, H - 46, 720, 34, 17); ctx.fill();
    text(ctx, hints[S.phase] || '', W / 2, H - 28, 16.5, '#e9e2cf', 'center', 600);
  }

  if (!S.overlay && (S.phase === 'idle' || S.phase === 'charging')) drawCastMeter();
  if (!S.overlay && S.phase === 'reeling') drawTensionMeter();
}

function drawCastMeter() {
  const x = 42, y = 300, w = 30, h = 230;
  ctx.fillStyle = 'rgba(16,24,36,0.62)'; panel(ctx, x - 14, y - 52, 118, h + 78, 14); ctx.fill();
  text(ctx, 'POWER', x + 15, y - 34, 14, '#f6ead2', 'center', 800);
  ctx.fillStyle = 'rgba(255,255,255,0.16)'; panel(ctx, x, y, w, h, 9); ctx.fill();
  const pg = ctx.createLinearGradient(0, y + h, 0, y);
  pg.addColorStop(0, '#7fd08a'); pg.addColorStop(0.65, '#ffd166'); pg.addColorStop(1, '#e8574a');
  ctx.fillStyle = pg;
  const fh = Math.max(6, h * (S.phase === 'charging' ? S.power : 0));
  panel(ctx, x, y + h - fh, w, fh, 9); ctx.fill();
  // Sweet-spot band: enough power for deep water without overshooting the reeds.
  ctx.strokeStyle = 'rgba(255,248,234,0.95)'; ctx.lineWidth = 2.4;
  ctx.strokeRect(x - 3, y + h * 0.2, w + 6, h * 0.25);
  text(ctx, 'sweet', x + w + 30, y + h * 0.3, 12, '#fff3d0', 'center', 800);
  text(ctx, 'spot', x + w + 30, y + h * 0.3 + 15, 12, '#fff3d0', 'center', 800);
  // Angle readout with a little arc.
  text(ctx, `${Math.round(S.angle)}°`, x + 72, y + 26, 24, '#ffd166', 'center', 900);
  text(ctx, 'angle', x + 72, y + 50, 13, '#cfe0ea', 'center', 700);
  ctx.strokeStyle = 'rgba(255,209,102,0.9)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(x + 72, y + 112, 30, Math.PI, Math.PI + (S.angle * Math.PI) / 180); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x + 42, y + 112); ctx.lineTo(x + 102, y + 112); ctx.stroke();
  const rad = (S.angle * Math.PI) / 180;
  ctx.beginPath(); ctx.moveTo(x + 72, y + 112);
  ctx.lineTo(x + 72 + Math.cos(rad) * 34, y + 112 - Math.sin(rad) * 34); ctx.stroke();
  if (S.phase === 'charging') {
    // Predicted landing splash marker.
    const tip = rodTip(S);
    const speed = 330 + S.power * (470 + S.upgrades.rod * 42);
    let px = tip.x, py = tip.y, vx = Math.cos(rad) * speed, vy = -Math.sin(rad) * speed;
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    for (let i = 0; i < 90; i++) {
      vy += 880 / 60; px += vx / 60; py += vy / 60;
      if (py >= WATER_Y) break;
      if (i % 5 === 0) { ctx.beginPath(); ctx.arc(px, py, 2.6, 0, Math.PI * 2); ctx.fill(); }
    }
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.ellipse(clamp(px, 380, 1232), WATER_Y + 5, 20, 6, 0, 0, Math.PI * 2); ctx.stroke();
  }
}

function drawTensionMeter() {
  const x = W / 2 - 300, y = H - 118, w = 600, h = 30;
  const greenHi = 70 + S.upgrades.line * 4;
  ctx.fillStyle = 'rgba(16,24,36,0.7)'; panel(ctx, x - 18, y - 46, w + 36, 104, 16); ctx.fill();
  text(ctx, S.pulling > 0 ? '💢 IT SURGES — ease off!' : 'LINE TENSION', W / 2, y - 26, 17,
    S.pulling > 0 ? '#ff9a7a' : '#f6ead2', 'center', 900);
  // Zones: slack (blue) / green (safe) / danger (red).
  const zones = [[0, 30, '#5fb6e8'], [30, greenHi, '#5ec46a'], [greenHi, 86, '#e8b84c'], [86, 100, '#e8574a']];
  for (const [a, b, c] of zones) {
    ctx.fillStyle = c; ctx.globalAlpha = 0.85;
    ctx.fillRect(x + (a / 100) * w, y, ((b - a) / 100) * w, h);
  }
  ctx.globalAlpha = 1;
  ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 2;
  panel(ctx, x, y, w, h, 8); ctx.stroke();
  // Needle.
  const nx = x + (S.tension / 100) * w;
  ctx.fillStyle = '#fff8ea';
  ctx.beginPath(); ctx.moveTo(nx - 9, y - 8); ctx.lineTo(nx + 9, y - 8); ctx.lineTo(nx, y + 4); ctx.closePath(); ctx.fill();
  ctx.fillRect(nx - 2.5, y - 4, 5, h + 8);
  // Strain cracks.
  if (S.strain > 0.04) {
    text(ctx, `⚠ line straining ${Math.round(S.strain * 100)}%`, x + w, y + h + 22, 15, '#ff8a70', 'right', 800);
  }
  // Landing progress.
  text(ctx, 'landing', x, y + h + 22, 14, '#cfe0ea', 'left', 700);
  ctx.fillStyle = 'rgba(255,255,255,0.16)'; panel(ctx, x + 62, y + h + 15, 300, 13, 6); ctx.fill();
  ctx.fillStyle = '#ffd166'; panel(ctx, x + 62, y + h + 15, Math.max(8, 300 * clamp(S.progress, 0, 100) / 100), 13, 6); ctx.fill();
  if (S.hooked) text(ctx, `??? · feels like ${S.hooked.kg > 6 ? 'a monster' : S.hooked.kg > 2 ? 'a good one' : 'a scrapper'}`, x + 380, y + h + 22, 15, '#f6ead2', 'left', 700);
}

function dim(alpha = 0.45) { ctx.fillStyle = `rgba(10,16,26,${alpha})`; ctx.fillRect(0, 0, W, H); }

function drawTitle() {
  dim(0.18);
  ctx.textAlign = 'center';
  ctx.font = '900 96px Georgia, "Times New Roman", serif';
  ctx.fillStyle = 'rgba(20,16,8,0.55)';
  ctx.fillText('Lantern Pond', W / 2 + 4, 154);
  const tg = ctx.createLinearGradient(0, 80, 0, 170);
  tg.addColorStop(0, '#fff3d0'); tg.addColorStop(1, '#ffb45c');
  ctx.fillStyle = tg;
  ctx.fillText('Lantern Pond', W / 2, 150);
  text(ctx, '🏮  a quiet day of fishing, from first light to lantern light  🏮', W / 2, 196, 21, '#fdf3da', 'center', 600);
  // A parade of the pond's residents.
  const parade = [SPECIES[5], SPECIES[4], SPECIES[8], SPECIES[10], SPECIES[6]];
  parade.forEach((sp, i) => {
    const x = 368 + i * 138, y = 268 + Math.sin(S.time * 2 + i * 1.4) * 7;
    drawFishShape(ctx, sp, x, y, 86, 1, S.time, { phase: i * 1.3 });
  });
  button(W / 2 - 150, 330, 300, 62, '🎣  Start Fishing', () => { ensureAudio(); S.screen = 'play'; startDay(); }, { size: 25 });
  button(W / 2 - 150, 408, 300, 50, 'How to Play', () => { S.overlay = 'help'; }, { size: 20, color: '#4a6a7e' });
  text(ctx, 'Hold & release Space to cast · strike on the plunge · feather the tension · sell, upgrade, repeat', W / 2, 502, 17, 'rgba(253,243,218,0.92)', 'center', 600);
  text(ctx, '12 species hide in these waters — including two legends. What will your day be worth?', W / 2, 532, 16, 'rgba(207,224,234,0.9)', 'center', 600);
}

function drawHelp() {
  dim(0.55);
  ctx.fillStyle = 'rgba(24,32,44,0.96)'; panel(ctx, W / 2 - 400, 74, 800, 572, 20); ctx.fill();
  ctx.strokeStyle = 'rgba(255,209,102,0.5)'; ctx.lineWidth = 2; ctx.stroke();
  text(ctx, '🎣 How to fish Lantern Pond', W / 2, 118, 30, '#ffd166', 'center', 900);
  const lines = [
    ['1 · CAST', 'Hold Space (or mouse) to charge the power meter, W/S sets the angle,'],
    ['', 'release to cast. Farther casts reach deeper, rarer fish.'],
    ['2 · WAIT', 'Watch the bobber. Little nibbles (plip!) are just curiosity —'],
    ['', 'when it PLUNGES and the ! pops, strike instantly with Space/click.'],
    ['3 · REEL', 'Hold to reel, release to give line. Keep tension in the GREEN zone:'],
    ['', 'too slack and it runs, too tight and the line strains — then snaps.'],
    ['4 · SELL & UPGRADE', 'Press B for the shop: sell your creel, buy a better rod (cast/reel),'],
    ['', 'lure (bites & rarity) and line (a wider green zone). Press L for your log book.'],
    ['5 · THE DAY', 'Each day runs dawn → dusk (~3½ min) with its own weather. Rain and'],
    ['', 'mist stir up rare fish; legends rise at lantern light. At dusk you’ll'],
    ['', 'see what the day was worth. M mutes. Happy fishing!'],
  ];
  lines.forEach(([head, body], i) => {
    const y = 168 + i * 34;
    if (head) text(ctx, head, W / 2 - 352, y, 17, '#ffd166', 'left', 900);
    text(ctx, body, W / 2 - 120, y, 17.5, '#eef2e6', 'left', 550);
  });
  button(W / 2 - 110, 576, 220, 48, 'Back to the pond', () => { S.overlay = null; }, { size: 19 });
}

function drawCatchCard() {
  const f = S.lastCatch; if (!f) { S.overlay = null; return; }
  dim(0.42);
  const rar = RARITIES[f.sp.rarity];
  const x = W / 2 - 270, y = 128, w = 540, h = 452;
  ctx.fillStyle = 'rgba(24,32,44,0.97)'; panel(ctx, x, y, w, h, 22); ctx.fill();
  ctx.strokeStyle = rar.color; ctx.lineWidth = 3.5; ctx.stroke();
  text(ctx, S.lastCatchNew ? '✨ NEW SPECIES! ✨' : 'You caught…', W / 2, y + 42, 20, rar.color, 'center', 900);
  // Fish portrait in a little pond window.
  const wg = ctx.createLinearGradient(0, y + 70, 0, y + 250);
  wg.addColorStop(0, '#4d8296'); wg.addColorStop(1, '#22384a');
  ctx.fillStyle = wg; panel(ctx, x + 40, y + 70, w - 80, 182, 16); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2; ctx.stroke();
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath();
    ctx.arc(x + 80 + ((i * 67 + S.time * 22) % (w - 140)), y + 226 - ((S.time * 26 + i * 31) % 140), 2.6, 0, Math.PI * 2);
    ctx.fill();
  }
  drawFishShape(ctx, f.sp, W / 2, y + 162 + Math.sin(S.time * 2.4) * 6, Math.min(330, f.sp.len * 2.5), 1, S.time, {});
  text(ctx, f.sp.name, W / 2, y + 292, 36, '#fff8ea', 'center', 900);
  text(ctx, `${'★'.repeat(rar.stars)}${'☆'.repeat(5 - rar.stars)}  ${rar.name}`, W / 2, y + 330, 19, rar.color, 'center', 800);
  text(ctx, `⚖ ${f.kg.toFixed(2)} kg      🪙 worth ${fmt(f.value)} coins`, W / 2, y + 366, 21, '#f6ead2', 'center', 800);
  text(ctx, `“${f.sp.blurb}”`, W / 2, y + 400, 16.5, '#b9c9d4', 'center', 550);
  button(W / 2 - 130, y + h - 8, 260, 52, '🧺 Keep it  (Enter)', () => { S.overlay = null; maybeDayEnd(); }, { size: 20 });
}

function drawLog() {
  dim(0.55);
  const x = W / 2 - 480, y = 56, w = 960, h = 608;
  ctx.fillStyle = 'rgba(24,32,44,0.97)'; panel(ctx, x, y, w, h, 20); ctx.fill();
  ctx.strokeStyle = 'rgba(255,209,102,0.5)'; ctx.lineWidth = 2; ctx.stroke();
  const found = Object.keys(S.log).length;
  text(ctx, `📖 Angler's Log Book — ${found} / ${SPECIES.length} species`, W / 2, y + 40, 28, '#ffd166', 'center', 900);
  SPECIES.forEach((sp, i) => {
    const col = i % 3, row = (i / 3) | 0;
    const cx = x + 28 + col * 312, cy = y + 74 + row * 104;
    const rec = S.log[sp.id];
    ctx.fillStyle = rec ? 'rgba(255,255,255,0.07)' : 'rgba(255,255,255,0.03)';
    panel(ctx, cx, cy, 296, 92, 14); ctx.fill();
    ctx.strokeStyle = rec ? RARITIES[sp.rarity].color : 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 1.8; ctx.stroke();
    if (rec) {
      drawFishShape(ctx, sp, cx + 66, cy + 40, Math.min(94, sp.len * 1.05), 1, S.time, { phase: i });
      text(ctx, sp.name, cx + 148, cy + 28, 16.5, '#fff8ea', 'left', 800);
      text(ctx, `${'★'.repeat(RARITIES[sp.rarity].stars)} ${RARITIES[sp.rarity].name}`, cx + 148, cy + 50, 13.5, RARITIES[sp.rarity].color, 'left', 700);
      text(ctx, `×${rec.count} · best ${rec.best.toFixed(2)} kg`, cx + 148, cy + 71, 13.5, '#cfe0ea', 'left', 600);
    } else {
      drawFishShape(ctx, sp, cx + 66, cy + 40, Math.min(94, sp.len * 1.05), 1, S.time, { shadow: true, phase: i });
      text(ctx, '???', cx + 148, cy + 34, 20, '#8fa3b0', 'left', 900);
      text(ctx, `${'★'.repeat(RARITIES[sp.rarity].stars)} ${RARITIES[sp.rarity].name} — uncaught`, cx + 148, cy + 60, 13, '#8fa3b0', 'left', 600);
    }
  });
  const creelLine = S.creel.length
    ? `🧺 Creel: ${S.creel.map((f) => `${f.sp.name} ${f.kg.toFixed(1)}kg`).join(' · ')}  (worth ${fmt(creelValue())}c — sell at the shop, B)`
    : '🧺 Creel is empty. The pond provides… eventually.';
  text(ctx, creelLine.length > 118 ? creelLine.slice(0, 117) + '…' : creelLine, W / 2, y + h - 58, 15.5, '#e8f0e9', 'center', 650);
  button(W / 2 - 110, y + h - 42, 220, 40, 'Close  (L)', () => { S.overlay = null; }, { size: 17, color: '#4a6a7e' });
}

function drawShop() {
  dim(0.55);
  const x = W / 2 - 430, y = 66, w = 860, h = 588;
  ctx.fillStyle = 'rgba(24,32,44,0.97)'; panel(ctx, x, y, w, h, 20); ctx.fill();
  ctx.strokeStyle = 'rgba(255,209,102,0.5)'; ctx.lineWidth = 2; ctx.stroke();
  text(ctx, '🏪 The Lantern-Keeper’s Shop', W / 2, y + 42, 30, '#ffd166', 'center', 900);
  text(ctx, `🪙 ${fmt(S.coins)} coins      🧺 creel: ${S.creel.length} fish worth ${fmt(creelValue())}c`, W / 2, y + 80, 19, '#f6ead2', 'center', 750);
  button(W / 2 - 190, y + 102, 380, 52, S.creel.length ? `Sell all fish  (+${fmt(creelValue())}c)  [S]` : 'Creel is empty',
    () => sellAll(), { size: 20, disabled: !S.creel.length });

  UPGRADES.forEach((def, i) => {
    const tier = S.upgrades[def.id];
    const ry = y + 182 + i * 112;
    ctx.fillStyle = 'rgba(255,255,255,0.06)'; panel(ctx, x + 36, ry, w - 72, 96, 16); ctx.fill();
    text(ctx, `${def.icon} ${def.name}`, x + 62, ry + 30, 22, '#fff8ea', 'left', 900);
    // tier pips
    for (let p = 0; p < 5; p++) {
      ctx.fillStyle = p <= tier ? '#ffd166' : 'rgba(255,255,255,0.18)';
      ctx.beginPath(); ctx.arc(x + 196 + p * 24, ry + 30, 8, 0, Math.PI * 2); ctx.fill();
    }
    text(ctx, def.tiers[tier], x + 62, ry + 62, 17, '#cfe0ea', 'left', 700);
    text(ctx, def.note, x + 330, ry + 62, 15.5, '#9fb4c0', 'left', 550);
    if (tier < 4) {
      const price = def.prices[tier + 1];
      button(x + w - 286, ry + 22, 222, 52, `⬆ ${def.tiers[tier + 1]} · ${fmt(price)}c`,
        () => buyUpgrade(def.id), { size: 16.5, disabled: S.coins < price });
    } else {
      text(ctx, '★ finest there is ★', x + w - 175, ry + 48, 17, '#ffd166', 'center', 800);
    }
  });
  button(W / 2 - 110, y + h - 50, 220, 42, 'Back to fishing  (B)', () => { S.overlay = null; }, { size: 17, color: '#4a6a7e' });
}

function drawSummary() {
  const sm = S.summary; if (!sm) { S.overlay = null; return; }
  dim(0.5);
  const x = W / 2 - 320, y = 92, w = 640, h = 520;
  ctx.fillStyle = 'rgba(24,32,44,0.97)'; panel(ctx, x, y, w, h, 22); ctx.fill();
  ctx.strokeStyle = 'rgba(255,209,102,0.65)'; ctx.lineWidth = 2.5; ctx.stroke();
  text(ctx, `🏮 Day ${sm.day} — what the day was worth`, W / 2, y + 48, 29, '#ffd166', 'center', 900);
  const rows = [
    ['🐟 Fish caught', `${sm.caught}`],
    ['🪙 Sold at the shop', `${fmt(sm.sold)} coins`],
    ['🧺 Still in the creel', `${sm.creelCount} fish · ${fmt(sm.creelVal)}c`],
    ['⭐ Best catch', sm.best ? `${sm.best.sp.name}, ${sm.best.kg.toFixed(2)} kg (${fmt(sm.best.value)}c)` : '— the one that got away —'],
    ['💰 Purse', `${fmt(sm.coins)} coins`],
  ];
  rows.forEach(([k, v], i) => {
    const ry = y + 112 + i * 52;
    text(ctx, k, x + 64, ry, 20, '#cfe0ea', 'left', 700);
    text(ctx, v, x + w - 64, ry, 20, '#fff8ea', 'right', 850);
  });
  ctx.strokeStyle = 'rgba(255,209,102,0.5)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(x + 64, y + 388); ctx.lineTo(x + w - 64, y + 388); ctx.stroke();
  text(ctx, 'The day was worth', W / 2, y + 420, 19, '#cfe0ea', 'center', 700);
  text(ctx, `${fmt(sm.worth)} coins`, W / 2, y + 458, 40, '#ffd166', 'center', 900);
  if (sm.best) drawFishShape(ctx, sm.best.sp, x + 96, y + 440, 110, 1, S.time, {});
  button(W / 2 - 150, y + h - 6, 300, 54, `🌅 Start Day ${sm.day + 1}  (Enter)`, () => nextDay(), { size: 20 });
}

function draw() {
  S.buttons = [];
  drawScene(ctx, S);
  if (S.screen === 'title') drawTitle();
  else drawHUD();
  if (S.overlay === 'help') drawHelp();
  else if (S.overlay === 'catch') drawCatchCard();
  else if (S.overlay === 'log') drawLog();
  else if (S.overlay === 'shop') drawShop();
  else if (S.overlay === 'summary') drawSummary();
}

// ---------- debug / screenshot staging ----------
function stage(name) {
  const give = (id, kg) => {
    const sp = SPECIES.find((s) => s.id === id);
    const f = { sp, kg, value: fishValue(sp, kg) };
    S.creel.push(f);
    const prev = S.log[id];
    S.log[id] = { count: (prev?.count || 0) + 1, best: Math.max(prev?.best || 0, kg) };
    return f;
  };
  if (name === 'title') {
    S.screen = 'title'; S.overlay = null; S.dayT = 0.82; S.weather = WEATHERS[0];
  } else if (name === 'action' || name === 'play') {
    S.screen = 'play'; S.overlay = null; S.day = 2; S.dayT = 0.7; S.dayLeft = DAY_LENGTH * 0.3;
    S.weather = WEATHERS[1]; S.weatherSwitched = true; S.coins = 186;
    if (!S.creel.length) { give('perch', 0.9); give('bass', 2.3); }
    S.phase = 'waiting';
    S.bobber = { active: true, x: 884, y: WATER_Y + 5, vx: 0, vy: 0, floating: true, spin: 0 };
    S.castDistance01 = 0.62; S.waitTimer = 999;
    S.ripples = [{ x: 884, r: 18, max: 64 }, { x: 884, r: 38, max: 70 }];
    S.approaching = S.shadows[0];
    S.approaching.target = { x: 858, y: WATER_Y + 52 };
    S.shadows[0].x = 800; S.shadows[0].y = WATER_Y + 58;
    say('A shadow circles the bobber…', 30);
  } else if (name === 'reel') {
    stage('action');
    const sp = SPECIES.find((s) => s.id === 'bass');
    S.hooked = { sp, kg: 3.1, value: fishValue(sp, 3.1) };
    S.phase = 'reeling'; S.tension = 57; S.progress = 46; S.strain = 0.12; S.pulling = 0;
    S.hookedFishPos = { x: 612, y: WATER_Y + 30 };
    S.bobber.x = 612;
    splash(612, WATER_Y + 2, 18, '#ffffff', 1.1);
    say('Hooked! Something strong is on the line!', 30);
  } else if (name === 'catch' || name === 'end') {
    stage('action');
    S.phase = 'idle'; S.bobber.active = false; S.dayT = 0.84;
    const f = give('koi', 3.42);
    S.lastCatch = f; S.lastCatchNew = true; S.overlay = 'catch';
    sparkle(W / 2, 250, '#c792ea');
  } else if (name === 'log') {
    stage('action');
    S.phase = 'idle'; S.bobber.active = false; S.dayT = 0.8; S.coins = 342;
    for (const [id, kg] of [['minnow', 0.2], ['bluegill', 0.7], ['perch', 1.1], ['crappie', 1.4], ['bass', 3.4], ['trout', 2.2], ['catfish', 5.6], ['pike', 4.1], ['koi', 3.42]])
      if (!S.log[id]) give(id, kg);
    S.overlay = 'log';
  } else if (name === 'shop') {
    stage('log'); S.overlay = 'shop';
  } else if (name === 'summary') {
    stage('log'); S.overlay = null;
    S.dayStats = { caught: 9, soldCoins: 412, best: S.creel[S.creel.length - 1] };
    endDay();
  } else if (name === 'help') {
    S.screen = 'title'; S.dayT = 0.82; S.overlay = 'help';
  }
  draw();
  return name;
}

window.__game = {
  state: S,
  version: 'lantern-pond-1.0',
  debug: {
    stage,
    forceBite() {
      if (S.phase === 'idle') {
        S.phase = 'waiting';
        S.bobber = { active: true, x: 860, y: WATER_Y + 5, vx: 0, vy: 0, floating: true, spin: 0 };
        S.castDistance01 = 0.6;
      }
      if (S.phase === 'waiting') startBite();
      return S.phase;
    },
    sellAll, buyUpgrade,
    summary: () => ({
      screen: S.screen, overlay: S.overlay, phase: S.phase, coins: S.coins,
      creel: S.creel.length, creelValue: creelValue(), day: S.day,
      tension: Math.round(S.tension), progress: Math.round(S.progress),
      speciesFound: Object.keys(S.log).length, totalCaught: S.totalCaught,
    }),
  },
};

const shot = params.get('shot');
if (shot) stage(shot === 'start' ? 'title' : shot);

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt);
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
