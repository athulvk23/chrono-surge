/* =========================================================
   CHRONO SURGE - DRAWING
   Everything seen in the arena is drawn here. This file only reads game
   state: movement, damage and timing live in game.js and entities.js.
   Bright shapes on a dark field are picked up by renderBloom(), which
   adds the neon light without any slow per-shape shadows.
   ========================================================= */

const INK = {
  enamel: '#070614', enamelLight: '#150f3a', enamelDark: '#05040f',
  bone: '#ffffff', brass: '#ffd23e', mint: '#2ff3ff', green: '#3dffa2',
  hot: '#ff3d7f', amber: '#ffd23e', violet: '#a55cff', crimson: '#ff6a1f', sky: '#4d8dff'
};
const TAU = Math.PI * 2;
const DISPLAY_FONT = '"Oxanium", "Segoe UI", sans-serif';

const rgbCache = new Map();
function rgb(hex) {
  let c = rgbCache.get(hex);
  if (!c) { c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)); rgbCache.set(hex, c); }
  return c;
}
const fade = (hex, a) => { const [r, g, b] = rgb(hex); return `rgba(${r},${g},${b},${a})`; };
const mixCache = new Map();
function mix(a, b, t) {
  const key = a + b + t;
  let v = mixCache.get(key);
  if (!v) {
    const x = rgb(a), y = rgb(b);
    v = '#' + x.map((n, i) => Math.round(n + (y[i] - n) * t).toString(16).padStart(2, '0')).join('');
    mixCache.set(key, v);
  }
  return v;
}
/* Kept within one turn: canvas transforms lose precision on clock-sized angles. */
const spinAt = rate => (performance.now() * rate) % TAU;
const reducedMotion = () => !!window.progression?.profile?.settings?.reducedMotion;

function poly(ctx, pts, s = 1) {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x * s, y * s) : ctx.moveTo(x * s, y * s)));
  ctx.closePath();
}
function disc(ctx, x, y, r, color) { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, Math.max(0, r), 0, TAU); ctx.fill(); }
function ring(ctx, x, y, r, color, width, from = 0, to = TAU) {
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath(); ctx.arc(x, y, Math.max(0, r), from, to); ctx.stroke();
}
function line(ctx, x1, y1, x2, y2, color, width) {
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
}

/* Soft light, drawn from one cached picture per colour. */
const glowCache = new Map();
function glow(ctx, x, y, r, color, alpha = 1) {
  let g = glowCache.get(color);
  if (!g) {
    g = document.createElement('canvas'); g.width = g.height = 64;
    const c = g.getContext('2d'), grad = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, fade(color, 1)); grad.addColorStop(0.25, fade(color, 0.45)); grad.addColorStop(1, fade(color, 0));
    c.fillStyle = grad; c.fillRect(0, 0, 64, 64); glowCache.set(color, g);
  }
  if (!(r > 0) || alpha <= 0) return;
  const op = ctx.globalCompositeOperation, was = ctx.globalAlpha;
  ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = was * Math.min(1, alpha);
  ctx.drawImage(g, x - r, y - r, r * 2, r * 2);
  ctx.globalCompositeOperation = op; ctx.globalAlpha = was;
}
/* Armour plate: dark metal mirrored along the long axis, with a lit neon edge. */
function hull(ctx, half, s, color, shade = 0.7, edge = 2) {
  poly(ctx, half.concat(half.map(([x, y]) => [x, -y]).reverse()), s);
  ctx.lineJoin = 'round';
  ctx.fillStyle = mix(color, INK.enamelDark, shade); ctx.fill();
  if (edge) { ctx.strokeStyle = color; ctx.lineWidth = edge; ctx.stroke(); }
}
/* The same plate on both sides, not joined in the middle. */
function pair(ctx, pts, s, color, shade = 0.7, edge = 2) {
  for (const k of [1, -1]) {
    poly(ctx, pts.map(([x, y]) => [x, y * k]), s); ctx.lineJoin = 'round';
    ctx.fillStyle = mix(color, INK.enamelDark, shade); ctx.fill();
    if (edge) { ctx.strokeStyle = color; ctx.lineWidth = edge; ctx.stroke(); }
  }
}
function plate(ctx, r0, r1, a0, a1, color, shade, edge = 2) {
  ctx.beginPath(); ctx.arc(0, 0, r1, a0, a1); ctx.arc(0, 0, r0, a1 - 0.06, a0 + 0.06, true); ctx.closePath();
  ctx.fillStyle = mix(color, INK.enamelDark, shade); ctx.fill(); ctx.strokeStyle = color; ctx.lineWidth = edge; ctx.stroke();
}
function flame(ctx, x, y, len, width, color) {
  const flick = 0.82 + Math.random() * 0.36, op = ctx.globalCompositeOperation;
  ctx.globalCompositeOperation = 'lighter';
  for (const [k, c, a] of [[1, color, 0.75], [0.55, INK.bone, 0.9]]) {
    ctx.fillStyle = fade(c, a); ctx.beginPath(); ctx.moveTo(x, y - width * k);
    ctx.quadraticCurveTo(x - len * k * 0.4, y - width * k * 0.8, x - len * k * flick, y);
    ctx.quadraticCurveTo(x - len * k * 0.4, y + width * k * 0.8, x, y + width * k); ctx.fill();
  }
  ctx.globalCompositeOperation = op;
}
/* ---------------- gauge used by menus, cards and achievements ---------------- */
window.gauge = function (filled, total, size = 56, label = '') {
  const r = 24, gap = total > 1 ? 7 : 0, step = 360 / Math.max(1, total);
  const at = d => { const a = (d - 90) * Math.PI / 180; return `${(28 + Math.cos(a) * r).toFixed(2)} ${(28 + Math.sin(a) * r).toFixed(2)}`; };
  let arcs = '';
  for (let i = 0; i < total; i++) {
    const from = i * step + gap / 2, to = (i + 1) * step - gap / 2 - (total === 1 ? 0.1 : 0);
    arcs += `<path class="${i < filled ? 'on' : ''}" d="M${at(from)} A${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${at(to)}"/>`;
  }
  return `<svg class="gauge" width="${size}" height="${size}" viewBox="0 0 56 56" aria-hidden="true">${arcs}<text x="28" y="35">${label}</text></svg>`;
};

/* ---------------- space ---------------- */
function buildSpace(w, h, dpr) {
  const cv = document.createElement('canvas');
  cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
  const ctx = cv.getContext('2d'); ctx.scale(dpr, dpr);
  ctx.fillStyle = INK.enamel; ctx.fillRect(0, 0, w, h);
  const big = Math.max(w, h);
  ctx.globalCompositeOperation = 'lighter';
  // Fixed layout so the sky looks the same every time
  for (const [x, y, r, c, a] of [[0.12, 0.2, 0.55, '#3b1a9e', 0.42], [0.85, 0.15, 0.5, '#0b4fae', 0.36], [0.7, 0.85, 0.55, '#7a1463', 0.34], [0.3, 0.95, 0.4, '#0a3a7a', 0.34], [0.5, 0.45, 0.35, '#25107a', 0.3]]) {
    const g = ctx.createRadialGradient(w * x, h * y, 0, w * x, h * y, big * r);
    g.addColorStop(0, fade(c, a)); g.addColorStop(0.5, fade(c, a * 0.35)); g.addColorStop(1, fade(c, 0));
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  }
  ctx.globalCompositeOperation = 'source-over';
  // A planet low in one corner, lit along its edge
  const pr = Math.min(w, h) * 0.62, px = w * 0.97, py = h * 1.16;
  ctx.save(); ctx.beginPath(); ctx.arc(px, py, pr, 0, TAU); ctx.clip();
  const p = ctx.createRadialGradient(px + pr * 0.25, py + pr * 0.3, pr * 0.55, px, py, pr);
  p.addColorStop(0, '#05040f'); p.addColorStop(0.8, '#0a1238'); p.addColorStop(1, '#1d4391');
  ctx.fillStyle = p; ctx.fillRect(px - pr, py - pr, pr * 2, pr * 2); ctx.restore();
  ring(ctx, px, py, pr, fade('#7fc4ff', 0.35), 1.5);
  return cv;
}
const STARS = Array.from({ length: 150 }, (_, i) => {
  const f = n => { const v = Math.sin(i * n) * 43758.5453; return v - Math.floor(v); };
  return { x: f(12.9), y: f(78.2), z: 0.25 + f(37.7) * 0.75, c: ['#ffffff', '#bcd4ff', '#ffc9ee'][i % 3] };
});

ChronoGame.prototype.waveProgress = function () {
  if (!this.player) return 0;
  if (this.isBossWave && this.bossRef) return this.bossRef.isDead ? 1 : 1 - Math.max(0, this.bossRef.hp / this.bossRef.maxHp);
  const left = this.enemies.length + Math.max(0, this.pendingSpawns || 0);
  return this.waveTotalEnemies > 0 ? Math.max(0, Math.min(1, 1 - left / this.waveTotalEnemies)) : 0;
};

/* A light grid that bends around the ship, blasts and black holes. */
ChronoGame.prototype.renderGrid = function (ctx, color, alpha) {
  const w = this.width, h = this.height, gap = this.isMobile ? 60 : 50;
  const cols = Math.ceil(w / gap) + 1, rows = Math.ceil(h / gap) + 1, ox = (w - (cols - 1) * gap) / 2, oy = (h - (rows - 1) * gap) / 2;
  const waves = window.particles.shockwaves.slice(-10).concat(window.particles.empFields), p = this.player;
  const holes = this.arenaAttacks.filter(a => a.type === 'blackHole');
  const pts = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    let x = ox + c * gap, y = oy + r * gap;
    if (p) {
      const dx = x - p.x, dy = y - p.y, d = Math.hypot(dx, dy) || 1, k = 16 * Math.exp(-(d * d) / 16000);
      x += dx / d * k; y += dy / d * k;
      for (const s of waves) {
        const sx = x - s.x, sy = y - s.y, sd = Math.hypot(sx, sy) || 1, off = (sd - s.radius) / 42;
        if (off > -2.5 && off < 2.5) { const q = 20 * Math.max(0, Math.min(1, s.life)) * Math.exp(-off * off); x += sx / sd * q; y += sy / sd * q; }
      }
      for (const a of holes) { const hx = a.x - x, hy = a.y - y, hd = Math.hypot(hx, hy) || 1, q = Math.min(hd * 0.6, 5200 / (hd + 40)); x += hx / hd * q; y += hy / hd * q; }
    }
    pts.push(x, y);
  }
  ctx.strokeStyle = fade(color, alpha); ctx.lineWidth = 1; ctx.beginPath();
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const i = (r * cols + c) * 2; c ? ctx.lineTo(pts[i], pts[i + 1]) : ctx.moveTo(pts[i], pts[i + 1]); }
  for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) { const i = (r * cols + c) * 2; r ? ctx.lineTo(pts[i], pts[i + 1]) : ctx.moveTo(pts[i], pts[i + 1]); }
  ctx.stroke();
};

ChronoGame.prototype.renderArena = function (ctx) {
  const w = this.width, h = this.height, now = performance.now(), key = `${w}x${h}@${this.dpr}`;
  if (this._spaceKey !== key) { this._space = buildSpace(w, h, this.dpr); this._spaceKey = key; }
  // Slightly oversize so screen shake never uncovers an edge
  ctx.drawImage(this._space, -18, -18, w + 36, h + 36);

  const step = Math.min(0.1, (now - (this._skyTime || now)) / 1000); this._skyTime = now;
  const p = this.player, menu = !p, calm = reducedMotion();
  const speed = menu ? (calm ? 0.02 : 0.32) : this.state === 'PLAYING' ? 0.035 * this.timeScale : 0;
  this._sky = (this._sky || 0) + step * speed;
  const slow = p ? Math.max(0, Math.min(1, (1 - this.timeScale) / 0.88)) : 0, over = !!p?.isOverdrive;

  // Stars drift with the ship; in the menu they stream past
  ctx.lineCap = 'round';
  for (const s of STARS) {
    const x = (((s.x * w - (p ? (p.x - w / 2) * 0.09 * s.z : 0)) % w) + w) % w;
    const y = (((s.y * h + this._sky * h * s.z - (p ? (p.y - h / 2) * 0.09 * s.z : 0)) % h) + h) % h;
    line(ctx, x, y, x, y - (menu && !calm ? 26 * s.z * s.z : 0.01), fade(s.c, menu ? 0.1 + s.z * 0.3 : 0.25 + s.z * 0.55), 0.6 + s.z * 1.3);
  }
  if (menu) { this.renderHero(ctx, now); return; }

  // Dim the scenery so ships and shots stand out
  ctx.fillStyle = 'rgba(5,4,15,.38)'; ctx.fillRect(-18, -18, w + 36, h + 36);
  if (slow > 0.02) { ctx.fillStyle = `rgba(0,20,48,${0.5 * slow})`; ctx.fillRect(-18, -18, w + 36, h + 36); }
  this.renderGrid(ctx, over ? INK.amber : slow > 0.3 ? INK.mint : '#6a5cff', 0.2 + slow * 0.14 + (over ? 0.1 : 0));
  ctx.strokeStyle = fade(over ? INK.amber : INK.mint, 0.55); ctx.lineWidth = 2; ctx.strokeRect(2, 2, w - 4, h - 4);
};

/* The chosen ship, shown large on the main menu */
ChronoGame.prototype.renderHero = function (ctx, now) {
  const stage = document.getElementById('hero-stage'), box = stage?.getBoundingClientRect();
  if (!box || !box.width) return;
  const r = Math.min(box.width, box.height) * 0.2, x = box.left + box.width / 2, y = box.top + box.height * 0.46 + (reducedMotion() ? 0 : Math.sin(now * 0.0013) * 6);
  const skin = window.progression.getEquippedSkinDef(), core = window.progression.profile.equippedCore || 'vanguard';
  glow(ctx, x, y, r * 3.4, skin.primary, 0.22);
  ctx.save(); ctx.translate(x, y); ctx.rotate(-Math.PI / 2 + (reducedMotion() ? 0 : Math.sin(now * 0.0008) * 0.1));
  drawShip(ctx, shipShape(skin, core), r, skin, 1); ctx.restore();
};

/* Bright areas bleed light: shrink the frame, deepen its darks, add it back enlarged. */
ChronoGame.prototype.renderBloom = function (ctx) {
  const W = this.canvas.width, H = this.canvas.height, key = `${W}x${H}`;
  if (this._bloomKey !== key) {
    this._bloomKey = key;
    this._bloom = [4, 8, 16].map(d => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(W / d)); c.height = Math.max(1, Math.round(H / d)); return c; });
  }
  let from = this.canvas;
  this._bloom.forEach((c, i) => {
    const b = c.getContext('2d'); b.globalCompositeOperation = 'copy'; b.drawImage(from, 0, 0, c.width, c.height);
    if (i === 0) { b.globalCompositeOperation = 'multiply'; b.drawImage(c, 0, 0); }
    from = c;
  });
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'lighter';
  [0.35, 0.5, 0.55].forEach((a, i) => { ctx.globalAlpha = a; ctx.drawImage(this._bloom[i], 0, 0, W, H); });
  ctx.restore();
};

/* ---------------- hazards: each one shows the area that really hurts ---------------- */
function band(ctx, x1, y1, x2, y2, half, color, alpha) {
  ctx.lineCap = 'butt';
  line(ctx, x1, y1, x2, y2, fade(color, alpha), half * 2);
  const a = Math.atan2(y2 - y1, x2 - x1) + Math.PI / 2, ox = Math.cos(a) * half, oy = Math.sin(a) * half;
  line(ctx, x1 + ox, y1 + oy, x2 + ox, y2 + oy, fade(color, Math.min(1, alpha * 2.4)), 1.5);
  line(ctx, x1 - ox, y1 - oy, x2 - ox, y2 - oy, fade(color, Math.min(1, alpha * 2.4)), 1.5);
}

ChronoGame.prototype.renderHazards = function (ctx) {
  for (const h of this.hazards) {
    ctx.save();
    if (h.type === 'afterimage_trail') {
      const t = Math.max(0, h.life / (h.maxLife || 2));
      ctx.lineCap = 'round';
      line(ctx, h.x1, h.y1, h.x2, h.y2, fade(INK.mint, 0.16 * t), h.radius * 2);
      line(ctx, h.x1, h.y1, h.x2, h.y2, fade(INK.mint, 0.7 * t), 3);
    } else if (h.type === 'field') {
      disc(ctx, h.x, h.y, h.radius, fade(INK.violet, 0.14));
      ring(ctx, h.x, h.y, h.radius, fade(INK.violet, 0.8), 2);
      ctx.setLineDash([3, 9]);
      for (let k = 1; k < 4; k++) ring(ctx, h.x, h.y, h.radius * ((k / 4 + h.pulse * 0.03) % 1), fade(INK.violet, 0.4), 1.5);
    } else if (h.type === 'mine') {
      ctx.translate(h.x, h.y);
      ring(ctx, 0, 0, h.radius + 5 + Math.sin(h.pulse) * 2, fade(INK.hot, 0.4), 1.5);
      ctx.rotate(h.pulse * 0.4);
      for (let k = 0; k < 4; k++) { ctx.rotate(TAU / 4); hull(ctx, [[1.25, 0], [0.45, 0.28], [0.3, 0]], h.radius, INK.hot, 0.5, 1.5); }
      disc(ctx, 0, 0, h.radius * 0.5, INK.enamelDark); ring(ctx, 0, 0, h.radius * 0.5, INK.hot, 2);
      glow(ctx, 0, 0, h.radius * 0.9, INK.hot, 0.6 + Math.sin(h.pulse * 2) * 0.3); disc(ctx, 0, 0, 3.5, INK.bone);
    } else if (h.type === 'beam') {
      const ex = h.x + Math.cos(h.angle) * h.length, ey = h.y + Math.sin(h.angle) * h.length;
      band(ctx, h.x, h.y, ex, ey, 14, INK.hot, 0.3);
      line(ctx, h.x, h.y, ex, ey, INK.bone, 1.5);
      disc(ctx, h.x, h.y, 16, INK.hot); disc(ctx, h.x, h.y, 6, INK.enamelDark);
    } else if (h.type === 'laserGrid') {
      const cells = Math.min(6, 3 + Math.floor(this.wave / 10)), sx = this.width / cells, sy = this.height / cells;
      const warning = h.warning > 0, live = !warning && (h.active % 1) < 0.72;
      // Between pulses, show the squares that the next pulse will hit.
      const phase = Math.floor((warning ? 0 : live ? h.active : Math.floor(h.active) + 1) * 1.3);
      for (let c = 0; c < cells; c++) for (let r = 0; r < cells; r++) {
        if ((c + r + phase) % 2 !== 0) continue;
        if (live) { ctx.fillStyle = fade(INK.hot, 0.24); ctx.fillRect(c * sx, r * sy, sx, sy); }
        ctx.strokeStyle = live ? INK.hot : fade(INK.amber, 0.7); ctx.lineWidth = live ? 2.5 : 1.5;
        ctx.setLineDash(live ? [] : [10, 8]);
        ctx.strokeRect(c * sx + 5, r * sy + 5, sx - 10, sy - 10);
      }
    } else if (h.type === 'slicingWave') {
      ring(ctx, h.x, h.y, h.radius, fade(INK.hot, 0.22), 40);
      ring(ctx, h.x, h.y, h.radius, INK.hot, 3);
    } else if (h.type === 'turret') {
      const full = Math.max(0.55, 1.7 - this.wave * 0.018), ready = Math.max(0, Math.min(1, 1 - h.cooldown / full));
      ctx.translate(h.x, h.y);
      ring(ctx, 0, 0, 27, fade(INK.hot, 0.25), 3);
      ring(ctx, 0, 0, 27, INK.hot, 3, -Math.PI / 2, -Math.PI / 2 + ready * TAU);
      if (this.player) ctx.rotate(Math.atan2(this.player.y - h.y, this.player.x - h.x));
      hull(ctx, [[1.5, 0], [1.4, 0.18], [0.3, 0.25], [0.1, 0.7], [-0.8, 0.7], [-0.9, 0]], 17, INK.hot, 0.55, 2);
      glow(ctx, 0, 0, 13, INK.hot, 0.7); disc(ctx, 0, 0, 3.5, INK.bone);
    }
    ctx.restore();
  }

  for (const a of this.arenaAttacks) {
    ctx.save();
    if (a.type === 'ring') {
      const live = a.timer < 0;
      if (live) ring(ctx, a.x, a.y, a.radius, fade(INK.hot, 0.2), 44);
      else ctx.setLineDash([6, 12]);
      ring(ctx, a.x, a.y, a.radius, live ? INK.hot : fade(INK.amber, 0.5), live ? 3 : 1.5);
    } else if (a.type === 'crossLaser') {
      const heat = Math.abs(Math.sin(a.phase)), live = heat > 0.93;
      for (let k = 0; k < 2; k++) {
        const g = a.angle + (k * Math.PI) / 2, dx = Math.cos(g) * a.maxRadius, dy = Math.sin(g) * a.maxRadius;
        if (live) { band(ctx, a.x - dx, a.y - dy, a.x + dx, a.y + dy, a.width, INK.hot, 0.38); line(ctx, a.x - dx, a.y - dy, a.x + dx, a.y + dy, INK.bone, 2); }
        else { ctx.setLineDash([4, 10]); line(ctx, a.x - dx, a.y - dy, a.x + dx, a.y + dy, fade(INK.amber, 0.12 + heat * 0.55), 1.5); }
      }
    } else if (a.type === 'blackHole') {
      disc(ctx, a.x, a.y, a.maxRadius, fade(INK.violet, 0.06));
      ctx.setLineDash([2, 10]);
      ring(ctx, a.x, a.y, a.maxRadius, fade(INK.violet, 0.5), 1.5);
      const inward = 1 - ((a.phase * 0.35) % 1);
      ring(ctx, a.x, a.y, a.radius + (a.maxRadius - a.radius) * inward, fade(INK.violet, 0.35 * (1 - inward) + 0.05), 1.5);
      ctx.setLineDash([]);
      disc(ctx, a.x, a.y, a.radius, '#05090c'); ring(ctx, a.x, a.y, a.radius, INK.violet, 3);
    }
    ctx.restore();
  }
};

/* ---------------- player ---------------- */
/* Each ship: wings (both sides), body, engine positions, light strips. Nose points along +x. */
const SHIPS = {
  arrowhead: { wing: [[0.55, 0.22], [-0.45, 1.3], [-1.2, 1.35], [-0.85, 0.28]], fin: [[-0.35, 1.05], [0.35, 1.32], [-1.05, 1.5]], body: [[2.1, 0], [1, 0.22], [-0.1, 0.42], [-1.05, 0.34], [-0.9, 0]], jets: [0.24], strip: [[0.25, 0.42], [-0.85, 1.16]] },
  scythe: { wing: [[0.2, 0.25], [0.05, 0.95], [1.35, 1.6], [-0.5, 1.4], [-1, 0.35]], fin: [[-0.45, 0.8], [-0.95, 1.5], [-1.4, 0.75]], body: [[2.3, 0], [0.8, 0.17], [-0.7, 0.34], [-1.25, 0]], jets: [0.16], strip: [[-0.55, 0.45], [0.55, 1.35]] },
  valkyrie: { wing: [[0.75, 0.35], [0.45, 0.9], [-0.35, 1.05], [-1, 0.95], [-0.85, 0.35]], fin: [[1.15, 1.08], [0.7, 1.45], [-1.05, 1.45], [-1.25, 1.05], [0.2, 0.98]], body: [[1.75, 0], [1.25, 0.32], [0.2, 0.36], [-0.5, 0.52], [-1.15, 0.42], [-1, 0]], jets: [0.24, 1.25], strip: [[0.8, 1.26], [-0.85, 1.26]] },
  phantom: { wing: [[0.95, 0.12], [-0.25, 1.55], [-0.6, 0.95], [-1.4, 1.1], [-0.65, 0.2]], fin: [[-0.5, 0.5], [-1.1, 0.62], [-1.6, 0.3]], body: [[1.9, 0], [0.4, 0.26], [-0.8, 0.22], [-0.6, 0]], jets: [0.14], strip: [[0.45, 0.45], [-0.3, 1.25]] },
  hyperion: { wing: [[0.6, 0.35], [0.95, 0.95], [0.35, 1.4], [-0.75, 1.15], [-1.2, 0.4]], fin: [[1.35, 0.85], [0.8, 1.1], [0.3, 0.7]], body: [[1.6, 0], [1.05, 0.38], [-0.3, 0.5], [-1.25, 0.4], [-1.1, 0]], jets: [0.24, 0.72], strip: [[0.6, 0.85], [-0.75, 0.8]] },
  archon: { wing: [[0.6, 0.28], [0.1, 1.55], [-0.35, 1], [-1.15, 1.35], [-0.95, 0.35]], fin: [[1.1, 0.6], [0.2, 0.85], [-0.2, 0.45]], body: [[2.2, 0], [0.7, 0.25], [0.1, 0.46], [-1.05, 0.38], [-0.85, 0]], jets: [0.2, 0.6], strip: [[0.25, 0.6], [-0.05, 1.2]] }
};
const CORE_HULL = { vanguard: 'arrowhead', reaper: 'scythe', valkyrie: 'valkyrie' };
// The standard skin takes the shape of the chosen core; bought skins have their own.
const shipShape = (skin, core) => skin.hullShape && skin.hullShape !== 'arrowhead' ? skin.hullShape : CORE_HULL[core] || 'arrowhead';

function drawShip(ctx, shape, r, skin, thrust = 0) {
  const s = SHIPS[shape] || SHIPS.arrowhead, c = skin.primary, c2 = skin.secondary || INK.brass, e = Math.max(1.3, r * 0.07);
  if (thrust > 0.03) for (const y of s.jets) for (const k of [1, -1]) flame(ctx, -r * 0.95, y * k * r, r * (0.7 + thrust * 1.7), r * 0.2, c2);
  pair(ctx, s.wing, r, c, 0.74, e);
  pair(ctx, s.fin, r, c2, 0.62, e * 0.7);
  const [[ax, ay], [bx, by]] = s.strip;
  ctx.lineCap = 'round';
  for (const k of [1, -1]) line(ctx, ax * r, ay * k * r, bx * r, by * k * r, c, e * 1.3);
  hull(ctx, s.body, r, c, 0.5, e);
  hull(ctx, [[1, 0], [0.45, 0.17], [-0.15, 0.12], [-0.3, 0]], r, INK.bone, 0.12, 0); // canopy
  hull(ctx, [[-0.45, 0], [-0.55, 0.15], [-0.85, 0.15], [-0.8, 0]], r, c2, 0.1, 0);
}

PlayerVessel.prototype.render = function (ctx, isSlowMo, aimX, aimY, width, height) {
  const skin = window.progression ? window.progression.getEquippedSkinDef() : { primary: INK.mint, secondary: INK.sky, trail: '47, 243, 255', hullShape: 'arrowhead' };
  const r = this.radius, speed = Math.hypot(this.vx, this.vy);
  ctx.save();
  if (this.trail.length > 2) {
    ctx.save(); ctx.lineCap = 'round'; ctx.globalCompositeOperation = 'lighter';
    for (let i = 1; i < this.trail.length; i++) {
      const t = 1 - i / this.trail.length;
      line(ctx, this.trail[i - 1].x, this.trail[i - 1].y, this.trail[i].x, this.trail[i].y, `rgba(${skin.trail}, ${t * 0.55})`, r * 0.9 * t + 0.5);
    }
    ctx.restore();
  }
  if (isSlowMo && aimX !== undefined) {
    // The band is exactly as wide as the slash that will follow.
    const canSlash = this.isAiming || this.chronoEnergy >= this.hyperSlashCost, color = canSlash ? skin.primary : INK.hot;
    this.calculateTrajectory(aimX, aimY, width, height).forEach((s, i) => {
      const c = i === 0 ? color : INK.amber;
      band(ctx, s.x1, s.y1, s.x2, s.y2, this.sliceWidth, c, canSlash ? 0.18 : 0.08);
      ctx.save(); ctx.setLineDash([18, 10]); ctx.lineDashOffset = -(performance.now() * 0.09) % 28; line(ctx, s.x1, s.y1, s.x2, s.y2, c, 2); ctx.restore();
      ring(ctx, s.x2, s.y2, 11, c, 2.5); disc(ctx, s.x2, s.y2, 3, INK.bone); glow(ctx, s.x2, s.y2, 30, c, 0.7);
    });
  }
  ctx.translate(this.x, this.y);
  if (aimX !== undefined) glow(ctx, 0, 0, r * 3.6, skin.primary, 0.26);
  if (this.parryState === 'ACTIVE') {
    disc(ctx, 0, 0, this.parryRadius, fade(skin.primary, 0.16)); ring(ctx, 0, 0, this.parryRadius, INK.bone, 3); ring(ctx, 0, 0, this.parryRadius - 6, skin.primary, 2);
  }
  // Time energy, worn around the ship so eyes can stay on the fight
  const energy = this.chronoEnergy / this.maxChronoEnergy;
  if (aimX !== undefined && (energy < 0.999 || isSlowMo)) {
    ring(ctx, 0, 0, r * 2.3, 'rgba(255,255,255,.13)', 3);
    ring(ctx, 0, 0, r * 2.3, this.chronoEnergy < this.hyperSlashCost ? INK.hot : skin.primary, 3, -Math.PI / 2, -Math.PI / 2 + energy * TAU);
  }
  if (this.isOverdrive) {
    glow(ctx, 0, 0, r * 5, INK.amber, 0.5);
    ring(ctx, 0, 0, r * 2.75, INK.amber, 4, -Math.PI / 2, -Math.PI / 2 + Math.max(0, this.overdriveTimer / this.overdriveDuration) * TAU);
  } else if (this.overdriveCharge >= 100) {
    ctx.save(); ctx.setLineDash([6, 8]); ctx.lineDashOffset = -(performance.now() * 0.03) % 14; ring(ctx, 0, 0, r * 2.75, INK.amber, 2.5); ctx.restore();
  }
  if (this.invulnerableTimer > 0 && !this.isProtected && Math.floor(performance.now() / 90) % 2 === 0) ctx.globalAlpha = 0.5;
  if (aimX !== undefined && (isSlowMo || speed <= 10)) this.angle = Math.atan2(aimY - this.y, aimX - this.x);
  else if (speed > 10) this.angle = Math.atan2(this.vy, this.vx);
  ctx.rotate(this.angle);
  drawShip(ctx, shipShape(skin, this.coreType), r, skin, Math.min(1, speed / 320));
  ctx.restore();
};

PlayerProjectile.prototype.render = function (ctx) {
  ctx.save(); ctx.translate(this.x, this.y); ctx.rotate(this.angle); ctx.lineCap = 'round';
  glow(ctx, 0, 0, this.radius * 4, this.color, 0.7);
  line(ctx, -26, 0, 8, 0, fade(this.color, 0.55), this.radius * 1.3); line(ctx, -8, 0, 10, 0, INK.bone, this.radius * 0.7);
  ctx.restore();
};

/* ---------------- enemies ---------------- */
const lastHp = new WeakMap(); // drawing only: remembers health so a hit can flash white
Enemy.prototype.render = function (ctx) {
  const r = this.radius, c = this.type === 'boss' ? [INK.violet, INK.crimson, INK.hot][this.attackPhase || 0] : this.color, now = performance.now();
  const seen = lastHp.get(this) || { hp: this.hp, hit: -999 };
  if (this.hp < seen.hp) seen.hit = now;
  seen.hp = this.hp; lastHp.set(this, seen);
  ctx.save();
  if (this.trail && this.trail.length > 2) {
    const tail = this.trail[this.trail.length - 1];
    ctx.lineCap = 'round'; line(ctx, this.x, this.y, tail.x, tail.y, fade(c, 0.28), r * 0.7);
  }
  ctx.translate(this.x, this.y);

  // Attack warnings
  if (this.type === 'orbiter' && this.chargeTimer > 0.8) {
    const t = Math.min(1, (this.chargeTimer - 0.8) / (this.chargeDuration - 0.8));
    line(ctx, 0, 0, Math.cos(this.angle) * 800, Math.sin(this.angle) * 800, fade(INK.amber, 0.12 + t * 0.7), 1 + t * 3);
  }
  if (this.type === 'dasher' && !this.isDummy) {
    const windup = this.isCharging ? 1 : Math.max(0, ((this.chargeTimer || 0) - 1.6) / 0.8);
    if (windup > 0 && !(this.stunTimer > 0)) {
      // The charge covers 650 px/s for 0.55 s
      const left = this.isCharging ? Math.max(0, 0.55 - this.chargeTimer) * 650 : 358;
      band(ctx, 0, 0, Math.cos(this.angle) * left, Math.sin(this.angle) * left, r, INK.crimson, 0.06 + windup * 0.2);
    }
  }
  if (this.type === 'phantom' && this.teleportTimer < 0.45) ctx.globalAlpha = 0.35 + Math.max(0, this.teleportTimer);
  if (!this.isPortrait) glow(ctx, 0, 0, r * 2.6, c, 0.34);
  ctx.save(); ctx.rotate(this.angle);
  if (this.type === 'boss') drawBoss(ctx, this, c); else (FOES[this.type] || FOES.hunter)(ctx, r, c, this);
  ctx.restore();
  const hit = 1 - (now - seen.hit) / 110;
  if (hit > 0) glow(ctx, 0, 0, r * 1.9, INK.bone, hit * (this.isBoss ? 0.25 : 0.9));
  ctx.globalAlpha = 1;

  if (this.isElite) { ctx.setLineDash([r * 0.9, r * 0.5]); ctx.lineDashOffset = (now * 0.03) % (r * 1.4); ring(ctx, 0, 0, r * 1.8, INK.amber, 2.5); ctx.setLineDash([]); }
  if (!this.isBoss && this.hp < this.maxHp && this.hp > 0) {
    ctx.fillStyle = 'rgba(255,255,255,.2)'; ctx.fillRect(-r, -r * 1.75, r * 2, 4);
    ctx.fillStyle = c; ctx.fillRect(-r, -r * 1.75, r * 2 * (this.hp / this.maxHp), 4);
  }
  if (this.stunTimer > 0) { ctx.setLineDash([3, 5]); ring(ctx, 0, 0, r * 1.3, '#d79bff', 3); ctx.setLineDash([]); }
  if (this.isMarkedByOverdrive) { const m = r * 1.5; line(ctx, -m, -m, m, m, INK.amber, 3); line(ctx, m, -m, -m, m, INK.amber, 3); }
  ctx.restore();
};

function eye(ctx, x, y, r, color) { glow(ctx, x, y, r * 3.2, color, 0.9); disc(ctx, x, y, r, color); disc(ctx, x, y, r * 0.55, INK.bone); }

const FOES = {
  // Interceptor with forward pincers
  hunter(ctx, r, c, e) {
    flame(ctx, -r * 0.6, 0, r * 1.1, r * 0.22, c);
    pair(ctx, [[0.1, 0.3], [0.35, 0.85], [1.45, 0.62], [0.3, 1.25], [-1.05, 1.05], [-0.6, 0.35]], r, c, 0.66);
    hull(ctx, [[1.05, 0], [0.5, 0.36], [-0.55, 0.46], [-0.85, 0]], r, c, 0.42);
    eye(ctx, r * 0.35, 0, r * (e.shootTimer > 0.85 ? 0.3 : 0.2), c);
  },
  // Gun platform inside turning rings
  orbiter(ctx, r, c, e) {
    const t = Math.min(1, (e.chargeTimer || 0) / (e.chargeDuration || 1)), a = spinAt(0.0016);
    for (let k = 0; k < 3; k++) plate(ctx, r * 0.95, r * 1.3, a + k * TAU / 3, a + k * TAU / 3 + 1.5, c, 0.55);
    pair(ctx, [[1.65, 0.1], [1.65, 0.22], [0.4, 0.34], [0.4, 0.1]], r, c, 0.3, 1.5);
    disc(ctx, 0, 0, r * 0.68, mix(c, INK.enamelDark, 0.75)); ring(ctx, 0, 0, r * 0.68, c, 2, 0, TAU);
    eye(ctx, 0, 0, r * (0.18 + t * 0.3), c);
  },
  // Armoured ram
  dasher(ctx, r, c, e) {
    if (e.isCharging) for (const k of [1, -1]) flame(ctx, -r * 0.8, r * 0.45 * k, r * 2.6, r * 0.28, c);
    pair(ctx, [[0.35, 0.4], [0.75, 0.95], [-0.2, 1.2], [-1.2, 0.95], [-0.8, 0.4]], r, c, 0.72);
    hull(ctx, [[1.55, 0], [1.05, 0.5], [0.1, 0.62], [-0.85, 0.5], [-1.05, 0]], r, c, 0.55);
    ctx.lineJoin = 'miter';
    for (let k = 0; k < 3; k++) { // chevrons light up as it winds up
      const x = r * (0.95 - k * 0.45), lit = e.isCharging || (e.chargeTimer || 0) > 0.8 * (3 - k);
      ctx.strokeStyle = lit ? INK.bone : fade(c, 0.7); ctx.lineWidth = r * 0.12; ctx.beginPath(); ctx.moveTo(x - r * 0.3, -r * 0.34); ctx.lineTo(x, 0); ctx.lineTo(x - r * 0.3, r * 0.34); ctx.stroke();
    }
  },
  // Cloaked blade with ghost copies
  phantom(ctx, r, c) {
    const shape = [[1.5, 0], [0.55, 0.42], [0.05, 1.35], [-0.35, 0.62], [-1.45, 0.85], [-0.85, 0]], was = ctx.globalAlpha, w = Math.sin(performance.now() * 0.006) * r * 0.3;
    ctx.globalAlpha = was * 0.3; ctx.save(); ctx.translate(-r * 0.6, w); hull(ctx, shape, r, c, 0.4, 1); ctx.translate(-r * 0.5, -w * 2); hull(ctx, shape, r * 0.9, c, 0.6, 1); ctx.restore();
    ctx.globalAlpha = was; hull(ctx, shape, r, c, 0.6);
    for (const k of [1, -1]) eye(ctx, r * 0.45, r * 0.2 * k, r * 0.12, c);
  }
};

/* The boss opens up as it is hurt: armoured, then bladed, then an exposed core. */
function drawBoss(ctx, b, c) {
  const r = b.radius, phase = b.attackPhase || 0, a = spinAt(0.0007), back = -spinAt(0.0011);
  if (!b.isPortrait) glow(ctx, 0, 0, r * (2.6 + phase * 0.5), c, 0.45);
  if (phase >= 1) for (let i = 0; i < (phase === 2 ? 8 : 4); i++) {
    ctx.save(); ctx.rotate(back + (i / (phase === 2 ? 8 : 4)) * TAU);
    hull(ctx, [[2.05, 0], [1.4, 0.17], [1.02, 0.3], [0.95, 0]], r, c, 0.5); ctx.restore();
  }
  if (phase === 2) { ctx.setLineDash([r * 0.5, r * 0.22]); ctx.lineDashOffset = (performance.now() * 0.06) % (r * 0.72); ring(ctx, 0, 0, r * 2.15, c, 3); ctx.setLineDash([]); }
  for (let i = 0; i < 6; i++) plate(ctx, r * 0.86, r * 1.16, a + i * TAU / 6, a + i * TAU / 6 + 0.86, c, 0.62, 2.5);
  for (let i = 0; i < 4; i++) plate(ctx, r * 0.56, r * 0.76, back * 1 + i * TAU / 4, back + i * TAU / 4 + 1.25, INK.bone, 0.75, 1.5);
  disc(ctx, 0, 0, r * 0.5, INK.enamelDark); ring(ctx, 0, 0, r * 0.5, c, 3);
  const pulse = 0.26 + Math.sin(performance.now() * 0.006) * 0.03;
  eye(ctx, r * 0.13, 0, r * pulse, c); // watches you
}

/* ---------------- shots ---------------- */
EnemyBullet.prototype.render = function (ctx) {
  const c = this.isDeflected ? INK.mint : this.color, r = this.radius, tail = this.trail && this.trail[this.trail.length - 1];
  ctx.save(); ctx.lineCap = 'round';
  if (tail) line(ctx, this.x, this.y, tail.x, tail.y, fade(c, 0.4), r * 1.2);
  ctx.translate(this.x, this.y); ctx.rotate(Math.atan2(this.vy, this.vx));
  glow(ctx, 0, 0, r * 3.4, c, 0.6);
  if (this.type === 'wave') { crescent(ctx, r + 10, 9, 1.1, c); disc(ctx, 0, 0, r * 0.5, INK.bone); }
  else if (this.type === 'seeker') { flame(ctx, -r * 0.4, 0, r * 2.4, r * 0.5, c); hull(ctx, [[1.7, 0], [-0.7, 1], [-0.35, 0]], r, c, 0.3); disc(ctx, 0, 0, 2.4, INK.bone); }
  else {
    disc(ctx, 0, 0, r, c); disc(ctx, 0, 0, r * 0.58, INK.bone);
    if (this.splitTimer > 0) ring(ctx, 0, 0, r + 5, c, 2, 0, (this.splitTimer / 0.7) * TAU);
  }
  ctx.restore();
};

/* ---------------- effects ---------------- */
function blade(ctx, x1, y1, x2, y2, width, color) {
  const a = Math.atan2(y2 - y1, x2 - x1) + Math.PI / 2, mx = x1 + (x2 - x1) * 0.6, my = y1 + (y2 - y1) * 0.6;
  const ox = Math.cos(a) * width, oy = Math.sin(a) * width;
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(mx + ox, my + oy); ctx.lineTo(x2, y2); ctx.lineTo(mx - ox, my - oy); ctx.closePath(); ctx.fill();
}
function crescent(ctx, r, width, spread, color) {
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.arc(0, 0, r, -spread, spread); ctx.arc(-width, 0, r, spread * 0.96, -spread * 0.96, true); ctx.closePath(); ctx.fill();
}

ParticleEngine.prototype.render = function (ctx, width, height, playerX, playerY) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  if (this.isOverdriveVisuals && !reducedMotion()) {
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * TAU + Date.now() * 0.0009, r = 120 + (i * 53) % 70;
      line(ctx, playerX + Math.cos(a) * r, playerY + Math.sin(a) * r, playerX + Math.cos(a) * width, playerY + Math.sin(a) * width, fade(INK.brass, 0.16), i % 3 ? 1.5 : 4);
    }
  }
  for (const s of this.shockwaves) ring(ctx, s.x, s.y, s.radius, fade(s.color, Math.max(0, s.life) * 0.9), 1 + 4 * Math.max(0, s.life));
  for (const f of this.empFields) {
    const l = Math.max(0, f.life);
    disc(ctx, f.x, f.y, f.radius, `rgba(195,177,255,${l * 0.13})`);
    ctx.setLineDash([2, 8]); ring(ctx, f.x, f.y, f.radius * 0.9, `rgba(195,177,255,${l})`, 10); ctx.setLineDash([]);
  }
  for (const f of this.chronoFields) {
    const l = Math.max(0, f.life);
    ctx.setLineDash([2, 10]); ring(ctx, f.x, f.y, f.radius, fade(INK.mint, l * 0.6), 8); ctx.setLineDash([]);
  }
  for (const t of this.laserTrails) {
    const l = Math.max(0, t.life);
    blade(ctx, t.x1, t.y1, t.x2, t.y2, t.width * 1.6 * l, fade(t.color, l));
    blade(ctx, t.x1, t.y1, t.x2, t.y2, t.width * 0.7 * l, fade(INK.bone, l));
  }
  for (const a of this.slashArcs) {
    ctx.save(); ctx.translate(a.x, a.y); ctx.rotate(a.angle);
    crescent(ctx, a.radius, a.width * a.life, 0.72, fade(a.color, Math.max(0, a.life) * 0.55)); ctx.restore();
  }
  for (const a of this.overdriveSlashes) {
    ctx.save(); ctx.translate(a.x, a.y); ctx.rotate(a.angle);
    crescent(ctx, a.radius, a.width * a.life, 0.8, fade(INK.amber, Math.max(0, a.life) * 0.7)); ctx.restore();
  }
  for (const s of this.crossSlashes) {
    const q = s.radius, c = fade(s.color, Math.max(0, s.life));
    blade(ctx, s.x - q, s.y - q, s.x + q, s.y + q, 4, c); blade(ctx, s.x + q, s.y - q, s.x - q, s.y + q, 4, c);
  }
  ctx.globalCompositeOperation = 'source-over';
  for (const f of this.shatterFragments) {
    ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.angle); ctx.globalAlpha = Math.max(0, f.life);
    const q = f.radius, d = f.side;
    poly(ctx, [[-1.1, 0], [-0.5, 0.75 * d], [0.35, 0.95 * d], [1.1, 0]], q);
    ctx.fillStyle = f.side > 0 ? f.color : mix(f.color, INK.enamelDark, 0.4); ctx.fill();
    line(ctx, -q * 1.1, 0, q * 1.1, 0, INK.bone, 1.5);
    ctx.restore();
  }
  // Sparks streak along their direction of travel. Drawn normally, not added up, so a dense burst never turns white
  ctx.lineCap = 'round';
  for (const p of this.particles) {
    const l = Math.max(0, p.life === undefined || Number.isNaN(p.life) ? 1 : p.life);
    ctx.globalAlpha = l;
    line(ctx, p.x, p.y, p.x - p.vx * 2.4, p.y - p.vy * 2.4, p.color, Math.max(0.5, p.size * l * 0.8));
  }
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  ctx.textAlign = 'center'; ctx.lineJoin = 'round';
  for (const t of this.floatingTexts) {
    ctx.globalAlpha = Math.max(0, Math.min(1, t.life * 1.6));
    const px = Math.round(t.size * 1.25);
    ctx.font = `800 ${px}px ${DISPLAY_FONT}`;
    const room = (width - 24) / ctx.measureText(t.text).width; // keep announcements on narrow screens
    if (room < 1) ctx.font = `800 ${Math.floor(px * room)}px ${DISPLAY_FONT}`;
    ctx.strokeStyle = INK.enamelDark; ctx.lineWidth = 4; ctx.strokeText(t.text, t.x, t.y);
    ctx.fillStyle = t.color; ctx.fillText(t.text, t.x, t.y);
  }
  ctx.restore();
};

/* ---------------- feedback in the display: chains, rank-ups, damage, levels ---------------- */
const CHAINS = { 5: 'Chain x5', 10: 'Rampage', 20: 'Unstoppable', 35: 'Annihilation', 50: 'Beyond time' };
const RANKS = ['D', 'C', 'B', 'A', 'S', 'SS', 'SSS'];
function replay(el, cls) { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }

ChronoGame.prototype.renderFeedback = function () {
  if (!this._fx) this._fx = Object.fromEntries(['combo-callout', 'combo-time', 'callout', 'hurt', 'wave-fill', 'xp-fill', 'run-level', 'hud-score'].map(id => [id, document.getElementById(id)]));
  const el = this._fx, p = this.player, f = this._was || (this._was = {});
  if (!p) return;
  if (f.player !== p) { Object.assign(f, { player: p, combo: 0, rank: 'D', body: p.hp + p.shield, level: this.level, score: 0 }); el.callout.classList.remove('go'); }
  const call = (text, sub = '') => { el.callout.innerHTML = `${text}<small>${sub}</small>`; replay(el.callout, 'go'); };
  if (this.combo > f.combo) {
    replay(el['combo-callout'], 'pop');
    const hit = Object.keys(CHAINS).filter(n => f.combo < n && this.combo >= n).pop();
    if (hit) call(CHAINS[hit]);
  }
  if (this.multiKill) {
    const { kills, bonus } = this.multiKill; this.multiKill = null;
    call(['Double kill', 'Triple kill', 'Quad kill'][kills - 2] || 'Massacre', `+${bonus.toLocaleString()}`);
  }
  if (this.announce) { call(this.announce.text, this.announce.sub); this.announce = null; }
  if (RANKS.indexOf(this.styleRank) > RANKS.indexOf(f.rank) && this.styleRank !== 'C') call(`Rank ${this.styleRank}`);
  if (p.hp + p.shield < f.body - 1) replay(el.hurt, 'hit');
  el.hurt.classList.toggle('low', p.hp / p.maxHp <= 0.3 && this.state === 'PLAYING');
  if (this.level > f.level) replay(el['run-level'], 'pop');
  if (this.score !== f.score) { // the score rolls up instead of jumping
    f.score = Math.abs(this.score - f.score) < 4 || this.score < f.score ? this.score : Math.ceil(f.score + (this.score - f.score) * 0.16);
    el['hud-score'].textContent = f.score.toLocaleString();
  }
  f.combo = this.combo; f.rank = this.styleRank; f.body = p.hp + p.shield; f.level = this.level;
  el['combo-time'].style.width = `${Math.max(0, this.comboTimer / COMBO_TIME) * 100}%`;
  el['wave-fill'].style.width = `${this.waveProgress() * 100}%`;
  el['xp-fill'].style.width = `${Math.min(100, (this.xp / this.xpNeeded) * 100)}%`;
  el['run-level'].textContent = `Level ${this.level}`;
};

/* ---------------- portraits for menus, drawn with the same code as the arena ---------------- */
window.drawPortraits = function () {
  const skin = window.progression.getEquippedSkinDef();
  document.querySelectorAll('canvas[data-ship], canvas[data-enemy]').forEach(cv => {
    const size = cv.clientWidth || Number(cv.dataset.size) || 72, dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = cv.height = Math.round(size * dpr);
    const ctx = cv.getContext('2d');
    ctx.scale(dpr, dpr); ctx.translate(size / 2, size / 2);
    if (cv.dataset.ship) { ctx.rotate(-Math.PI / 2); drawShip(ctx, shipShape(skin, cv.dataset.ship), size * 0.22, skin); return; }
    const e = new Enemy(0, 0, cv.dataset.enemy, 1), k = size * 0.3 / e.radius;
    ctx.scale(k, k); e.isPortrait = true; e.angle = -Math.PI / 4; e.teleportTimer = 9; e.chargeTimer = 0.75; e.render(ctx);
  });
};
