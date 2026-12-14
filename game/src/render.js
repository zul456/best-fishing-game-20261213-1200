// Lantern Pond — all drawing. A layered dawn-to-dusk pond: gradient sky,
// parallax ridges and pine forest, animated water with sun glitter, a wooden
// dock with glowing lanterns, a little angler whose rod bends with the fight,
// and procedurally-drawn fish (each species has its own body and pattern).

export const W = 1280, H = 720;
export const WATER_Y = 452;
export const DOCK_Y = 478;
export const ANGLER = { x: 252, y: DOCK_Y };

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

function hexRgb(h) { return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]; }
function mix(c1, c2, t) {
  const a = hexRgb(c1), b = hexRgb(c2);
  return `rgb(${a.map((v, i) => Math.round(lerp(v, b[i], t))).join(',')})`;
}

// Sky keyframes across the day: dawn, morning, noon, golden hour, dusk.
const SKY = [
  { t: 0.00, top: '#3d4a7a', mid: '#c97b6a', low: '#f6c177', sun: '#ffd9a0', hill: '#4a5570', tree: '#2e4038', water: '#3d5a6e', deep: '#22384a' },
  { t: 0.22, top: '#5f9fd6', mid: '#a8d3e8', low: '#fdeec9', sun: '#fff3c4', hill: '#6d8a7a', tree: '#35584a', water: '#4d8296', deep: '#2b4f63' },
  { t: 0.50, top: '#4a90d9', mid: '#9fd0ee', low: '#e8f6f2', sun: '#fffbe8', hill: '#7ba08a', tree: '#3a6350', water: '#4f93a8', deep: '#2e5d72' },
  { t: 0.78, top: '#5a5a9e', mid: '#e08a5a', low: '#ffc46b', sun: '#ffb347', hill: '#5d5a72', tree: '#33453c', water: '#4a6a7e', deep: '#2a4256' },
  { t: 1.00, top: '#1d2440', mid: '#4a4470', low: '#c96f4a', sun: '#ff9a5c', hill: '#2e3450', tree: '#1d2b28', water: '#2c4258', deep: '#182838' },
];

export function palette(dayT) {
  let a = SKY[0], b = SKY[SKY.length - 1];
  for (let i = 0; i < SKY.length - 1; i++) {
    if (dayT >= SKY[i].t && dayT <= SKY[i + 1].t) { a = SKY[i]; b = SKY[i + 1]; break; }
  }
  const t = clamp((dayT - a.t) / Math.max(0.001, b.t - a.t), 0, 1);
  const out = {};
  for (const k of ['top', 'mid', 'low', 'sun', 'hill', 'tree', 'water', 'deep']) out[k] = mix(a[k], b[k], t);
  return out;
}

// Deterministic pseudo-random from an integer seed (stable scenery).
function seeded(n) { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }

export function rodTip(S) {
  const handX = ANGLER.x + 26, handY = ANGLER.y - 78;
  let ang = -0.72; // resting, tip up over the water
  if (S.phase === 'charging') ang = -0.72 - S.power * 0.85;
  else if (S.phase === 'castFly') ang = -0.25;
  else if (S.phase === 'reeling') ang = -0.85 - (S.tension / 100) * 0.35;
  else if (S.phase === 'bite') ang = -0.95;
  const len = 168 + S.upgrades.rod * 10;
  const bend = S.phase === 'reeling' ? (S.tension / 100) * 34 : S.phase === 'charging' ? S.power * 22 : 6;
  return {
    handX, handY, ang, len, bend,
    x: handX + Math.cos(ang) * len,
    y: handY + Math.sin(ang) * len + bend * 0.55,
  };
}

function drawSky(ctx, S, pal) {
  const g = ctx.createLinearGradient(0, 0, 0, WATER_Y);
  g.addColorStop(0, pal.top); g.addColorStop(0.55, pal.mid); g.addColorStop(1, pal.low);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, WATER_Y + 2);

  // Sun arcs from left-dawn to right-dusk, sinking at the end.
  const sunX = lerp(210, 1080, S.dayT);
  const sunY = 330 - Math.sin(S.dayT * Math.PI) * 240 + (S.dayT > 0.9 ? (S.dayT - 0.9) * 500 : 0);
  S._sun = { x: sunX, y: sunY };
  const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 190);
  glow.addColorStop(0, pal.sun); glow.addColorStop(0.18, pal.sun + ''); glow.addColorStop(1, 'rgba(255,190,110,0)');
  ctx.globalAlpha = 0.55; ctx.fillStyle = glow;
  ctx.fillRect(sunX - 200, sunY - 200, 400, 400); ctx.globalAlpha = 1;
  ctx.fillStyle = pal.sun;
  ctx.beginPath(); ctx.arc(sunX, sunY, 34, 0, Math.PI * 2); ctx.fill();

  // Stars fade in at dusk.
  if (S.dayT > 0.82) {
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 90; i++) {
      const x = seeded(i * 3 + 1) * W, y = seeded(i * 7 + 2) * 300;
      ctx.globalAlpha = (S.dayT - 0.82) * 5 * (0.4 + 0.6 * Math.abs(Math.sin(S.time * 1.5 + i)));
      ctx.fillRect(x, y, 2, 2);
    }
    ctx.globalAlpha = 1;
  }

  // Drifting clouds (darker when raining).
  const cloudCol = S.weather.id === 'rain' ? 'rgba(90,100,118,0.85)' : 'rgba(255,252,246,0.82)';
  for (let i = 0; i < 7; i++) {
    const speed = S.weather.id === 'breeze' ? 14 : 5;
    const cx = ((seeded(i * 11 + 5) * (W + 420) + S.time * speed * (0.6 + seeded(i) * 0.7)) % (W + 420)) - 210;
    const cy = 46 + seeded(i * 13 + 3) * 150;
    const s = 0.7 + seeded(i * 17) * 0.9;
    ctx.fillStyle = cloudCol;
    for (const [dx, dy, r] of [[0, 0, 42], [-38, 8, 30], [40, 9, 32], [-14, -16, 30], [20, -13, 27]]) {
      ctx.beginPath(); ctx.ellipse(cx + dx * s, cy + dy * s, r * s, r * 0.52 * s, 0, 0, Math.PI * 2); ctx.fill();
    }
  }

  // Birds crossing in the morning and evening.
  if (S.dayT < 0.35 || S.dayT > 0.7) {
    ctx.strokeStyle = 'rgba(40,45,60,0.75)'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
    for (let i = 0; i < 5; i++) {
      const bx = ((S.time * 26 + i * 130) % (W + 240)) - 120;
      const by = 92 + i * 26 + Math.sin(S.time * 2 + i * 2) * 7;
      const flap = Math.sin(S.time * 9 + i * 1.7) * 6;
      ctx.beginPath();
      ctx.moveTo(bx - 13, by + flap); ctx.quadraticCurveTo(bx - 4, by - 4, bx, by);
      ctx.quadraticCurveTo(bx + 4, by - 4, bx + 13, by + flap);
      ctx.stroke();
    }
  }
}

function ridge(ctx, baseY, amp, color, seedBase, jag) {
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.moveTo(-10, WATER_Y + 4);
  for (let x = -10; x <= W + 20; x += 34) {
    const n = seeded(seedBase + (x / 34 | 0)) * 0.65 + seeded(seedBase + 50 + (x / 68 | 0)) * 0.35;
    ctx.lineTo(x, baseY - n * amp - Math.sin(x * 0.004 + seedBase) * jag);
  }
  ctx.lineTo(W + 10, WATER_Y + 4); ctx.closePath(); ctx.fill();
}

function pine(ctx, x, y, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x - 2, y - h * 0.22, 4, h * 0.22);
  for (let i = 0; i < 3; i++) {
    const wdt = h * (0.42 - i * 0.1), yy = y - h * (0.18 + i * 0.26);
    ctx.beginPath();
    ctx.moveTo(x - wdt / 2, yy); ctx.lineTo(x + wdt / 2, yy); ctx.lineTo(x, yy - h * 0.34);
    ctx.closePath(); ctx.fill();
  }
}

function drawLand(ctx, S, pal) {
  ridge(ctx, 392, 210, pal.hill, 3, 26);            // far mountains
  // snow-ish caps on the tallest far peaks
  ctx.fillStyle = 'rgba(255,250,240,0.5)';
  for (let i = 0; i < 9; i++) {
    const x = 90 + i * 145 + seeded(i * 31) * 60;
    const y = 392 - (0.55 + seeded(i * 31 + 9) * 0.45) * 210;
    if (y < 265) { ctx.beginPath(); ctx.moveTo(x - 17, y + 20); ctx.lineTo(x, y); ctx.lineTo(x + 17, y + 20); ctx.lineTo(x + 6, y + 13); ctx.lineTo(x, y + 19); ctx.lineTo(x - 7, y + 12); ctx.closePath(); ctx.fill(); }
  }
  ridge(ctx, 428, 105, pal.tree, 21, 12);           // near forested ridge
  for (let i = 0; i < 46; i++) {                    // pine silhouettes along the shore
    const x = seeded(i * 41 + 7) * W;
    const h = 34 + seeded(i * 43 + 2) * 58;
    pine(ctx, x, WATER_Y + 6 - seeded(i * 47) * 14, h, pal.tree);
  }
}

function drawWater(ctx, S, pal) {
  const g = ctx.createLinearGradient(0, WATER_Y, 0, H);
  g.addColorStop(0, pal.water); g.addColorStop(0.35, pal.deep); g.addColorStop(1, '#101e2c');
  ctx.fillStyle = g; ctx.fillRect(0, WATER_Y, W, H - WATER_Y);

  // Sun glitter path.
  if (S._sun) {
    for (let i = 0; i < 46; i++) {
      const y = WATER_Y + 8 + seeded(i * 53 + ((S.time * 2) | 0)) * 190;
      const spread = 26 + (y - WATER_Y) * 0.55;
      const x = S._sun.x + (seeded(i * 59 + ((S.time * 3) | 0)) - 0.5) * spread * 2;
      const len = 12 + seeded(i * 61) * 42 * (1 - (y - WATER_Y) / 260);
      ctx.strokeStyle = pal.sun; ctx.globalAlpha = 0.28 * (1 - (y - WATER_Y) / 240);
      ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(x - len / 2, y); ctx.lineTo(x + len / 2, y); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  // Gentle moving wave lines.
  ctx.lineWidth = 1.6;
  for (let row = 0; row < 9; row++) {
    const y = WATER_Y + 16 + row * 30;
    ctx.strokeStyle = `rgba(255,255,255,${0.14 - row * 0.012})`;
    ctx.beginPath();
    for (let x = 0; x <= W; x += 26) {
      const yy = y + Math.sin(x * 0.02 + S.time * (1.1 + row * 0.12) + row * 2.1) * 2.4;
      x === 0 ? ctx.moveTo(x, yy) : ctx.lineTo(x, yy);
    }
    ctx.stroke();
  }

  // Underwater: rocks, weed beds, sunken log.
  ctx.fillStyle = 'rgba(18,30,38,0.85)';
  for (const [x, y, r] of [[470, 700, 66], [760, 712, 88], [1050, 698, 72], [1240, 714, 60], [600, 716, 52]]) {
    ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.42, 0, Math.PI, Math.PI * 2); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(46,110,82,0.75)'; ctx.lineWidth = 4; ctx.lineCap = 'round';
  for (let i = 0; i < 26; i++) {
    const x = 360 + seeded(i * 67 + 4) * 900;
    const hgt = 46 + seeded(i * 71) * 84;
    const sway = Math.sin(S.time * 1.3 + i * 1.9) * 9;
    ctx.beginPath(); ctx.moveTo(x, H);
    ctx.quadraticCurveTo(x + sway * 0.4, H - hgt * 0.6, x + sway, H - hgt); ctx.stroke();
  }
  ctx.fillStyle = 'rgba(60,44,30,0.9)';
  ctx.save(); ctx.translate(920, 684); ctx.rotate(-0.06);
  ctx.fillRect(-120, -11, 240, 22);
  ctx.fillStyle = 'rgba(122,92,58,0.9)'; ctx.beginPath(); ctx.ellipse(120, 0, 10, 11, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  // Lily pads with one pink flower, drifting slowly.
  for (let i = 0; i < 7; i++) {
    const x = 430 + seeded(i * 73 + 8) * 800 + Math.sin(S.time * 0.4 + i * 2.4) * 5;
    const y = WATER_Y + 26 + seeded(i * 79) * 74;
    const r = 11 + seeded(i * 83) * 11;
    ctx.fillStyle = 'rgba(58,122,78,0.92)';
    ctx.beginPath(); ctx.moveTo(x, y);
    ctx.arc(x, y, r, 0.5 + i, Math.PI * 2 + 0.1 + i); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(30,80,50,0.6)'; ctx.lineWidth = 1.4; ctx.stroke();
    if (i === 2 || i === 5) {
      ctx.fillStyle = '#f2a7c3';
      for (let p = 0; p < 5; p++) {
        const a = p / 5 * Math.PI * 2;
        ctx.beginPath(); ctx.ellipse(x + Math.cos(a) * 6, y - 4 + Math.sin(a) * 3, 6, 4, a, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(x, y - 4, 3.4, 0, Math.PI * 2); ctx.fill();
    }
  }
}

export function drawFishShape(ctx, sp, x, y, len, dir, t, opts = {}) {
  const hgt = len * sp.deep;
  const wig = Math.sin(t * (opts.fast ? 14 : 6) + (opts.phase || 0)) * len * 0.07;
  ctx.save(); ctx.translate(x, y); ctx.scale(dir, 1);
  if (opts.alpha !== undefined) ctx.globalAlpha = opts.alpha;
  if (opts.shadow) { ctx.fillStyle = 'rgba(10,24,34,0.55)'; }
  const body = opts.shadow ? 'rgba(10,24,34,0.55)' : sp.body;
  const belly = opts.shadow ? 'rgba(10,24,34,0.55)' : sp.belly;
  const fin = opts.shadow ? 'rgba(10,24,34,0.55)' : sp.fin;

  if (!opts.shadow && sp.pattern === 'glow') {
    const gl = ctx.createRadialGradient(0, 0, 2, 0, 0, len * 0.95);
    gl.addColorStop(0, 'rgba(190,214,255,0.55)'); gl.addColorStop(1, 'rgba(190,214,255,0)');
    ctx.fillStyle = gl; ctx.fillRect(-len, -len * 0.7, len * 2, len * 1.4);
  }
  // Tail fin (forked, wagging).
  ctx.fillStyle = fin;
  ctx.beginPath();
  ctx.moveTo(-len * 0.42, 0);
  ctx.quadraticCurveTo(-len * 0.62, -hgt * 0.52 + wig, -len * 0.68, -hgt * 0.58 + wig);
  ctx.quadraticCurveTo(-len * 0.56, wig * 0.6, -len * 0.68, hgt * 0.58 + wig);
  ctx.quadraticCurveTo(-len * 0.62, hgt * 0.52 + wig, -len * 0.42, 0);
  ctx.fill();
  // Dorsal fin.
  ctx.beginPath();
  ctx.moveTo(-len * 0.18, -hgt * 0.42);
  ctx.quadraticCurveTo(len * 0.02, -hgt * 0.78, len * 0.2, -hgt * 0.4);
  ctx.quadraticCurveTo(0, -hgt * 0.3, -len * 0.18, -hgt * 0.42);
  ctx.fill();
  // Body.
  const bg = ctx.createLinearGradient(0, -hgt / 2, 0, hgt / 2);
  bg.addColorStop(0, body); bg.addColorStop(0.62, body); bg.addColorStop(1, belly);
  ctx.fillStyle = opts.shadow ? body : bg;
  ctx.beginPath();
  ctx.moveTo(-len * 0.46, 0);
  ctx.quadraticCurveTo(-len * 0.1, -hgt * 0.56, len * 0.28, -hgt * 0.4);
  ctx.quadraticCurveTo(len * 0.5, -hgt * 0.16, len * 0.5, 0);
  ctx.quadraticCurveTo(len * 0.5, hgt * 0.16, len * 0.28, hgt * 0.4);
  ctx.quadraticCurveTo(-len * 0.1, hgt * 0.56, -len * 0.46, 0);
  ctx.fill();

  if (!opts.shadow) {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(-len * 0.46, 0);
    ctx.quadraticCurveTo(-len * 0.1, -hgt * 0.56, len * 0.28, -hgt * 0.4);
    ctx.quadraticCurveTo(len * 0.5, -hgt * 0.16, len * 0.5, 0);
    ctx.quadraticCurveTo(len * 0.5, hgt * 0.16, len * 0.28, hgt * 0.4);
    ctx.quadraticCurveTo(-len * 0.1, hgt * 0.56, -len * 0.46, 0);
    ctx.clip();
    if (sp.pattern === 'bars') {
      ctx.fillStyle = 'rgba(30,40,34,0.42)';
      for (let i = 0; i < 5; i++) ctx.fillRect(-len * 0.34 + i * len * 0.15, -hgt / 2, len * 0.06, hgt);
    } else if (sp.pattern === 'spots' || sp.pattern === 'scales') {
      ctx.fillStyle = sp.pattern === 'spots' ? 'rgba(240,240,210,0.5)' : 'rgba(90,60,26,0.4)';
      for (let i = 0; i < 26; i++) {
        const px = -len * 0.42 + seeded(i * 3 + len) * len * 0.86;
        const py = (seeded(i * 7 + len) - 0.5) * hgt * 0.8;
        ctx.beginPath(); ctx.arc(px, py, len * 0.035, 0, Math.PI * 2); ctx.fill();
      }
    } else if (sp.pattern === 'stripe') {
      ctx.fillStyle = 'rgba(38,52,30,0.65)';
      ctx.beginPath(); ctx.ellipse(0, 0, len * 0.46, hgt * 0.13, 0, 0, Math.PI * 2); ctx.fill();
    } else if (sp.pattern === 'rainbow') {
      const rg = ctx.createLinearGradient(-len / 2, 0, len / 2, 0);
      rg.addColorStop(0, 'rgba(232,120,150,0)'); rg.addColorStop(0.5, 'rgba(232,120,150,0.75)'); rg.addColorStop(1, 'rgba(120,190,220,0.5)');
      ctx.fillStyle = rg; ctx.fillRect(-len / 2, -hgt * 0.16, len, hgt * 0.34);
      ctx.fillStyle = 'rgba(40,50,55,0.45)';
      for (let i = 0; i < 22; i++) { ctx.beginPath(); ctx.arc(-len * 0.4 + seeded(i * 5) * len * 0.85, (seeded(i * 9) - 0.5) * hgt * 0.8, 2.2, 0, Math.PI * 2); ctx.fill(); }
    } else if (sp.pattern === 'patches') {
      ctx.fillStyle = 'rgba(250,244,230,0.85)';
      for (const [px, py, r] of [[-0.2, -0.1, 0.16], [0.08, 0.14, 0.13], [0.3, -0.16, 0.1], [-0.36, 0.18, 0.1]]) {
        ctx.beginPath(); ctx.ellipse(px * len, py * hgt, r * len, r * hgt * 1.4, 0.4, 0, Math.PI * 2); ctx.fill();
      }
    } else if (sp.pattern === 'plates') {
      ctx.fillStyle = 'rgba(240,238,220,0.75)';
      for (let i = 0; i < 7; i++) {
        const px = -len * 0.4 + i * len * 0.13;
        ctx.beginPath(); ctx.moveTo(px, -hgt * 0.2); ctx.lineTo(px + len * 0.05, 0); ctx.lineTo(px, hgt * 0.2); ctx.lineTo(px - len * 0.05, 0); ctx.closePath(); ctx.fill();
      }
    }
    ctx.restore();
    // Gill curve + pectoral fin + eye + mouth.
    ctx.strokeStyle = 'rgba(20,30,34,0.4)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(len * 0.3, 0, hgt * 0.34, -1.1, 1.1); ctx.stroke();
    ctx.fillStyle = fin;
    ctx.beginPath();
    ctx.moveTo(len * 0.16, hgt * 0.14);
    ctx.quadraticCurveTo(len * 0.02, hgt * 0.52, -len * 0.08, hgt * 0.44);
    ctx.quadraticCurveTo(len * 0.04, hgt * 0.2, len * 0.16, hgt * 0.14);
    ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(len * 0.37, -hgt * 0.13, Math.max(3, len * 0.045), 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#16202a'; ctx.beginPath(); ctx.arc(len * 0.385, -hgt * 0.13, Math.max(1.8, len * 0.026), 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(20,30,34,0.55)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(len * 0.47, hgt * 0.05, len * 0.045, 0.4, 2.2); ctx.stroke();
    if (sp.pattern === 'whiskers') {
      ctx.strokeStyle = 'rgba(230,235,238,0.85)'; ctx.lineWidth = 2;
      for (const s of [-1, 1]) for (let i = 0; i < 2; i++) {
        ctx.beginPath(); ctx.moveTo(len * 0.48, s * hgt * 0.06);
        ctx.quadraticCurveTo(len * 0.66, s * hgt * (0.2 + i * 0.16), len * 0.78, s * hgt * (0.3 + i * 0.2));
        ctx.stroke();
      }
    }
  }
  ctx.restore();
}

function drawDockAndAngler(ctx, S, pal) {
  // Dock posts into the water, with reflections.
  ctx.fillStyle = '#4c3826';
  for (const px of [36, 150, 262, 348]) {
    ctx.fillRect(px, DOCK_Y, 15, 128);
    ctx.fillStyle = 'rgba(76,56,38,0.35)'; ctx.fillRect(px + 2, DOCK_Y + 128, 11, 34);
    ctx.fillStyle = '#4c3826';
  }
  // Planks.
  for (let i = 0; i < 9; i++) {
    const x = -8 + i * 44;
    ctx.fillStyle = i % 2 ? '#7d5c3a' : '#8a6844';
    ctx.fillRect(x, DOCK_Y - 12, 42, 14);
    ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(x, DOCK_Y - 12, 42, 3);
    ctx.fillStyle = '#5d4630'; ctx.fillRect(x + 5, DOCK_Y - 7, 3, 3); ctx.fillRect(x + 34, DOCK_Y - 7, 3, 3);
  }
  ctx.fillStyle = '#6b4e32'; ctx.fillRect(-8, DOCK_Y + 2, 392, 9);

  // Tackle box, bucket with yesterday's catch, coiled rope.
  ctx.fillStyle = '#a8433a'; ctx.fillRect(96, DOCK_Y - 38, 52, 26);
  ctx.fillStyle = '#c4554b'; ctx.fillRect(96, DOCK_Y - 44, 52, 9);
  ctx.strokeStyle = '#6e2b25'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(122, DOCK_Y - 44, 13, Math.PI, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#7e8b94';
  ctx.beginPath(); ctx.moveTo(308, DOCK_Y - 34); ctx.lineTo(344, DOCK_Y - 34); ctx.lineTo(338, DOCK_Y - 12); ctx.lineTo(314, DOCK_Y - 12); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#a9c6d4'; ctx.beginPath(); ctx.ellipse(326, DOCK_Y - 34, 18, 5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#b99a68'; ctx.lineWidth = 4;
  for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.ellipse(64, DOCK_Y - 15 - i * 4, 17 - i * 3, 5, 0, 0, Math.PI * 2); ctx.stroke(); }

  // Lantern posts — glow grows as the day fades. This is Lantern Pond, after all.
  const lanternGlow = clamp((S.dayT - 0.45) * 1.8, 0.12, 1);
  for (const lx of [30, 366]) {
    ctx.fillStyle = '#4c3826'; ctx.fillRect(lx - 4, DOCK_Y - 118, 8, 108);
    ctx.fillRect(lx - 4, DOCK_Y - 122, 30, 7);
    const hx = lx + 22, hy = DOCK_Y - 96 + Math.sin(S.time * 1.6 + lx) * 2;
    ctx.strokeStyle = '#333'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(hx, DOCK_Y - 116); ctx.lineTo(hx, hy - 15); ctx.stroke();
    const gl = ctx.createRadialGradient(hx, hy, 2, hx, hy, 86);
    gl.addColorStop(0, `rgba(255,196,96,${0.75 * lanternGlow})`);
    gl.addColorStop(1, 'rgba(255,170,70,0)');
    ctx.fillStyle = gl; ctx.fillRect(hx - 90, hy - 90, 180, 180);
    // reflection streak
    ctx.fillStyle = `rgba(255,190,100,${0.2 * lanternGlow})`;
    for (let i = 0; i < 6; i++) {
      const ry = WATER_Y + 30 + i * 22;
      const rw = 10 + i * 5 + Math.sin(S.time * 3 + i * 2 + lx) * 4;
      ctx.fillRect(hx - rw / 2, ry, rw, 3);
    }
    ctx.fillStyle = '#2e2a26'; ctx.fillRect(hx - 11, hy - 16, 22, 5); ctx.fillRect(hx - 11, hy + 12, 22, 5);
    ctx.fillStyle = `rgba(255,214,130,${0.55 + lanternGlow * 0.45})`;
    ctx.fillRect(hx - 8, hy - 11, 16, 23);
    ctx.fillStyle = '#fff3d0';
    ctx.beginPath(); ctx.ellipse(hx, hy + 1, 3.6, 6.5 + Math.sin(S.time * 11 + lx) * 1.2, 0, 0, Math.PI * 2); ctx.fill();
  }

  drawAngler(ctx, S);
}

function drawAngler(ctx, S) {
  const { x, y } = ANGLER;
  const bob = Math.sin(S.time * 1.8) * 1.6;
  const lean = S.phase === 'charging' ? -S.power * 7 : S.phase === 'reeling' ? 4 + S.tension * 0.05 : S.phase === 'castFly' ? 7 : 0;
  ctx.save(); ctx.translate(x + lean, y + bob * 0.3);
  // shadow
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath(); ctx.ellipse(2, 2, 30, 6, 0, 0, Math.PI * 2); ctx.fill();
  // legs + boots
  ctx.strokeStyle = '#46586b'; ctx.lineWidth = 13; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-4, -52); ctx.lineTo(-13, -8); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(7, -52); ctx.lineTo(17, -8); ctx.stroke();
  ctx.fillStyle = '#3a2c20';
  ctx.fillRect(-24, -11, 22, 9); ctx.fillRect(8, -11, 24, 9);
  // jacket body
  const jg = ctx.createLinearGradient(0, -112, 0, -48);
  jg.addColorStop(0, '#d97b4a'); jg.addColorStop(1, '#b45a32');
  ctx.fillStyle = jg;
  ctx.beginPath();
  ctx.moveTo(-17, -50); ctx.quadraticCurveTo(-21, -92, -12, -108);
  ctx.quadraticCurveTo(2, -117, 15, -108); ctx.quadraticCurveTo(21, -84, 17, -50);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#8a4326'; ctx.fillRect(-17, -56, 35, 7); // belt
  ctx.fillStyle = '#f0d9b0'; ctx.fillRect(-3, -108, 7, 52);  // shirt V
  // scarf
  ctx.fillStyle = '#4a7d8c';
  ctx.beginPath(); ctx.ellipse(2, -106, 14, 7, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-8, -102); ctx.quadraticCurveTo(-22 - Math.sin(S.time * 3) * 4, -84, -15, -70);
  ctx.quadraticCurveTo(-5, -84, -2, -100); ctx.closePath(); ctx.fill();
  // head
  ctx.fillStyle = '#eec39a';
  ctx.beginPath(); ctx.arc(3, -124, 15, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#5d4630'; // beard
  ctx.beginPath(); ctx.arc(7, -116, 10, 0.15, Math.PI * 0.95); ctx.fill();
  ctx.fillStyle = '#2b2118'; ctx.beginPath(); ctx.arc(11, -126, 2.1, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#b47b52'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(13, -119, 4, 0.2, 1.7); ctx.stroke(); // smile
  // wide-brim hat with a lure pinned in it
  ctx.fillStyle = '#c9a45c';
  ctx.beginPath(); ctx.ellipse(3, -136, 27, 7, -0.06, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(3, -137, 15, Math.PI, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#8a4326'; ctx.fillRect(-12, -141, 30, 6);
  ctx.fillStyle = '#e8574a'; ctx.beginPath(); ctx.arc(-8, -139, 3.4, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#d8d8d8'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(-8, -133, 3, 0.4, 2.6); ctx.stroke();

  // Arms to the rod grip.
  const tip = rodTip(S);
  const handX = tip.handX - (x + lean), handY = tip.handY - (y + bob * 0.3);
  ctx.strokeStyle = '#c96a3e'; ctx.lineWidth = 11;
  ctx.beginPath(); ctx.moveTo(10, -100); ctx.quadraticCurveTo(24, -92, handX, handY); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(6, -98); ctx.quadraticCurveTo(16, -80, handX - 13, handY + 9); ctx.stroke();
  ctx.fillStyle = '#eec39a';
  ctx.beginPath(); ctx.arc(handX, handY, 6, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(handX - 13, handY + 9, 5.5, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  // Rod: a tapered curve that bends with charge / tension.
  const bend = tip.bend;
  const midX = tip.handX + Math.cos(tip.ang) * tip.len * 0.55;
  const midY = tip.handY + Math.sin(tip.ang) * tip.len * 0.55 + bend * 0.28;
  const rodColors = ['#8a6a42', '#a87f4e', '#4a5560', '#7d4a2e', '#5d4a7a'];
  ctx.strokeStyle = rodColors[S.upgrades.rod] || '#8a6a42';
  ctx.lineCap = 'round';
  for (let i = 0; i < 8; i++) {
    const t0 = i / 8, t1 = (i + 1) / 8;
    const q = (t) => {
      const mt = 1 - t;
      return [mt * mt * tip.handX + 2 * mt * t * midX + t * t * tip.x,
              mt * mt * tip.handY + 2 * mt * t * midY + t * t * tip.y];
    };
    const [ax, ay] = q(t0), [bx, by] = q(t1);
    ctx.lineWidth = 5.2 - i * 0.55;
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
  }
  // Reel drum under the grip.
  ctx.fillStyle = '#37414c';
  ctx.beginPath(); ctx.arc(tip.handX - 4, tip.handY + 13, 8, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#c8d2da'; ctx.lineWidth = 2;
  const ra = S.phase === 'reeling' && S.reelingHeld ? S.time * 22 : 0.8;
  ctx.beginPath(); ctx.moveTo(tip.handX - 4, tip.handY + 13);
  ctx.lineTo(tip.handX - 4 + Math.cos(ra) * 11, tip.handY + 13 + Math.sin(ra) * 11); ctx.stroke();
  S._tip = tip;
}

function drawLineAndBobber(ctx, S) {
  const tip = S._tip || rodTip(S);
  const b = S.bobber;
  if (!b.active) return;
  const sag = S.phase === 'reeling' ? 4 : S.phase === 'waiting' || S.phase === 'bite' ? 34 : 12;
  ctx.strokeStyle = S.phase === 'reeling' && S.tension > 82 ? 'rgba(255,120,100,0.95)' : 'rgba(240,246,250,0.85)';
  ctx.lineWidth = S.phase === 'reeling' ? 1.8 : 1.3;
  ctx.beginPath(); ctx.moveTo(tip.x, tip.y);
  ctx.quadraticCurveTo((tip.x + b.x) / 2, Math.max(tip.y, b.y) + sag, b.x, b.y);
  ctx.stroke();

  // Ripples under a floating bobber.
  if (b.floating) {
    for (const r of S.ripples) {
      ctx.strokeStyle = `rgba(255,255,255,${0.4 * (1 - r.r / r.max)})`;
      ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.ellipse(r.x, WATER_Y + 4, r.r, r.r * 0.24, 0, 0, Math.PI * 2); ctx.stroke();
    }
  }
  // Bobber: red top, white belly, little antenna. Plunges on a bite.
  const dip = S.phase === 'bite' ? 13 + Math.sin(S.time * 30) * 3 : Math.sin(S.time * 2.6 + b.x) * 2.2;
  const by = b.y + (b.floating ? dip : 0);
  ctx.save(); ctx.translate(b.x, by); ctx.rotate(b.floating ? Math.sin(S.time * 2.2) * 0.16 : b.spin || 0);
  ctx.strokeStyle = '#e8e8e8'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(0, -6); ctx.lineTo(0, -17); ctx.stroke();
  ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(0, -18, 3.4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#e8574a';
  ctx.beginPath(); ctx.arc(0, 0, 8.5, Math.PI, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f6f2e8';
  ctx.beginPath(); ctx.arc(0, 0, 8.5, 0, Math.PI); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath(); ctx.ellipse(-3, -4, 2.6, 1.8, -0.6, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  if (S.phase === 'bite') {
    // The famous "!" — strike window indicator.
    const pop = 1 + Math.sin(S.time * 16) * 0.14;
    ctx.save(); ctx.translate(b.x, by - 52); ctx.scale(pop, pop);
    ctx.fillStyle = '#ffd166';
    ctx.strokeStyle = '#7a4a12'; ctx.lineWidth = 5;
    ctx.font = '900 44px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.strokeText('!', 0, 0); ctx.fillText('!', 0, 0);
    ctx.restore();
  }
}

function drawWeatherFx(ctx, S) {
  if (S.weather.id === 'rain') {
    ctx.strokeStyle = 'rgba(190,215,235,0.5)'; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i < 130; i++) {
      const x = (seeded(i * 97) * (W + 200) + S.time * 190) % (W + 200) - 100;
      const y = (seeded(i * 101) * H + S.time * 620) % H;
      ctx.moveTo(x, y); ctx.lineTo(x - 5, y + 17);
    }
    ctx.stroke();
    // rain rings on the surface
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1.3;
    for (let i = 0; i < 22; i++) {
      const ph = (S.time * 1.6 + seeded(i * 103)) % 1;
      const x = 380 + seeded(i * 107) * 880, y = WATER_Y + 8 + seeded(i * 109) * 120;
      ctx.beginPath(); ctx.ellipse(x, y, 4 + ph * 15, (4 + ph * 15) * 0.26, 0, 0, Math.PI * 2);
      ctx.globalAlpha = 0.5 * (1 - ph); ctx.stroke(); ctx.globalAlpha = 1;
    }
  }
  if (S.weather.id === 'mist') {
    for (let i = 0; i < 6; i++) {
      const x = ((seeded(i * 113) * (W + 500) + S.time * 13 * (i % 2 ? 1 : -1)) % (W + 500) + W + 500) % (W + 500) - 250;
      const y = WATER_Y - 26 + i * 26;
      const g = ctx.createRadialGradient(x, y, 8, x, y, 240);
      g.addColorStop(0, 'rgba(232,238,244,0.30)'); g.addColorStop(1, 'rgba(232,238,244,0)');
      ctx.fillStyle = g;
      ctx.save(); ctx.translate(x, y); ctx.scale(1, 0.24); ctx.translate(-x, -y);
      ctx.fillRect(x - 250, y - 250, 500, 500); ctx.restore();
    }
  }
  // Fireflies at dusk.
  if (S.dayT > 0.72) {
    for (let i = 0; i < 26; i++) {
      const x = 120 + seeded(i * 127) * 1080 + Math.sin(S.time * 0.7 + i * 2.3) * 34;
      const y = 360 + seeded(i * 131) * 190 + Math.cos(S.time * 0.9 + i * 1.7) * 20;
      const a = (S.dayT - 0.72) * 3.4 * Math.max(0, Math.sin(S.time * 2.2 + i * 2.9));
      const g = ctx.createRadialGradient(x, y, 0, x, y, 13);
      g.addColorStop(0, `rgba(220,255,150,${a})`); g.addColorStop(1, 'rgba(220,255,150,0)');
      ctx.fillStyle = g; ctx.fillRect(x - 14, y - 14, 28, 28);
    }
  }
  // Reeds framing the right bank.
  ctx.strokeStyle = 'rgba(44,86,58,0.95)'; ctx.lineWidth = 4; ctx.lineCap = 'round';
  for (let i = 0; i < 16; i++) {
    const x = 1186 + seeded(i * 137) * 92;
    const hgt = 92 + seeded(i * 139) * 96;
    const sway = Math.sin(S.time * 1.4 + i * 1.6) * (S.weather.id === 'breeze' ? 11 : 5);
    ctx.beginPath(); ctx.moveTo(x, H - 60);
    ctx.quadraticCurveTo(x + sway * 0.4, H - 60 - hgt * 0.6, x + sway, H - 60 - hgt); ctx.stroke();
    if (i % 3 === 0) { // cattail head
      ctx.fillStyle = '#6b4a2c';
      ctx.beginPath(); ctx.ellipse(x + sway, H - 66 - hgt, 5, 17, sway * 0.01, 0, Math.PI * 2); ctx.fill();
    }
  }
}

export function drawScene(ctx, S) {
  const pal = palette(S.dayT);
  drawSky(ctx, S, pal);
  drawLand(ctx, S, pal);
  drawWater(ctx, S, pal);

  // Ambient fish shadows cruising under the surface.
  for (const f of S.shadows) {
    drawFishShape(ctx, f.sp, f.x, f.y, f.len, f.dir, S.time, { shadow: true, phase: f.phase, alpha: 0.85 });
  }
  // The hooked fish, thrashing as it nears the dock.
  if (S.phase === 'reeling' && S.hooked) {
    const hf = S.hookedFishPos;
    drawFishShape(ctx, S.hooked.sp, hf.x, hf.y, S.hooked.sp.len * (0.75 + S.hooked.kg / 14), -1, S.time,
      { fast: true, alpha: hf.y < WATER_Y + 26 ? 1 : 0.82 });
  }

  drawDockAndAngler(ctx, S, pal);
  drawLineAndBobber(ctx, S);

  // Splash / sparkle particles.
  for (const p of S.particles) {
    ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;

  drawWeatherFx(ctx, S);

  // Soft vignette to seat the scene.
  const v = ctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 0.95);
  v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(8,12,22,0.34)');
  ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
}

export function panel(ctx, x, y, w, h, r = 16) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function text(ctx, str, x, y, size, color = '#f4ecd8', align = 'left', weight = 600) {
  ctx.font = `${weight} ${size}px system-ui, "Segoe UI", sans-serif`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}
