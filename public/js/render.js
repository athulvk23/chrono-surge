/* =========================================================
   CHRONO SURGE - DRAWING
   Everything seen in the arena is drawn here. This file only reads game
   state: movement, damage and timing live in game.js and entities.js.

   The arena is a rectangular watch dial. Its minute track sits on the real
   walls, fills as the wave is cleared, and its second hand runs on game
   time, so it slows down when the player slows time.
   ========================================================= */

const INK = {
  enamel: '#0d1b21', enamelLight: '#17303a', enamelDark: '#071014',
  bone: '#f1e7cf', brass: '#c9a35a', mint: '#79e6d0',
  hot: '#ff5b3a', amber: '#ffb938', violet: '#a58bff', crimson: '#e8344e', sky: '#7fb4e8'
};
const TAU = Math.PI * 2;
const DISPLAY_FONT = '"Big Shoulders Display", "Arial Narrow", sans-serif';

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
/* A shape mirrored along its long axis with a lit and a shaded half, like a faceted watch hand. */
function facet(ctx, half, s, color) {
  const lower = half.map(([x, y]) => [x, -y]);
  ctx.lineJoin = 'round';
  poly(ctx, half.concat(lower.slice().reverse()), s);
  ctx.strokeStyle = INK.enamelDark; ctx.lineWidth = 5; ctx.stroke();
  poly(ctx, half, s); ctx.fillStyle = color; ctx.fill();
  poly(ctx, lower, s); ctx.fillStyle = mix(color, INK.enamelDark, 0.42); ctx.fill();
}
function gear(ctx, r, teeth, depth, color, hole) {
  ctx.beginPath();
  for (let i = 0; i < teeth; i++) {
    const a = (i / teeth) * TAU, w = TAU / teeth;
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    ctx.lineTo(Math.cos(a + w * 0.36) * r, Math.sin(a + w * 0.36) * r);
    ctx.lineTo(Math.cos(a + w * 0.5) * (r - depth), Math.sin(a + w * 0.5) * (r - depth));
    ctx.lineTo(Math.cos(a + w * 0.86) * (r - depth), Math.sin(a + w * 0.86) * (r - depth));
  }
  ctx.closePath();
  if (hole) { ctx.moveTo(hole, 0); ctx.arc(0, 0, hole, 0, TAU, true); }
  ctx.fillStyle = color; ctx.fill('evenodd');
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

/* ---------------- arena dial ---------------- */
/* Where a ray from the centre at angle a meets a w x h rectangle inset by pad. */
function onRect(a, w, h, pad) {
  const c = Math.cos(a), s = Math.sin(a), hw = w / 2 - pad, hh = h / 2 - pad;
  const t = Math.min(Math.abs(c) > 1e-6 ? hw / Math.abs(c) : Infinity, Math.abs(s) > 1e-6 ? hh / Math.abs(s) : Infinity);
  return [w / 2 + c * t, h / 2 + s * t];
}

function buildDial(w, h, dpr) {
  const cv = document.createElement('canvas');
  cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
  const ctx = cv.getContext('2d');
  ctx.scale(dpr, dpr);
  const cx = w / 2, cy = h / 2, far = Math.hypot(w, h) / 2;
  const g = ctx.createRadialGradient(cx, cy * 0.85, 0, cx, cy, far);
  g.addColorStop(0, INK.enamelLight); g.addColorStop(0.55, INK.enamel); g.addColorStop(1, INK.enamelDark);
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);

  // Sunburst engraving
  for (let i = 0; i < 240; i++) {
    const a = (i / 240) * TAU, r0 = Math.min(w, h) * 0.2;
    line(ctx, cx + Math.cos(a) * r0, cy + Math.sin(a) * r0, cx + Math.cos(a) * far, cy + Math.sin(a) * far, fade(INK.bone, i % 2 ? 0.014 : 0.03), 1);
  }
  // Chapter rings
  const base = Math.min(w, h);
  ring(ctx, cx, cy, base * 0.2, fade(INK.bone, 0.10), 1);
  ring(ctx, cx, cy, base * 0.185, fade(INK.bone, 0.05), 1);
  // Hour numerals, pushed out toward the walls
  const size = Math.max(54, Math.min(150, base * 0.19));
  ctx.font = `800 ${size}px ${DISPLAY_FONT}`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = fade(INK.bone, 0.055);
  for (let n = 1; n <= 12; n++) {
    const [x, y] = onRect((n / 12) * TAU - Math.PI / 2, w, h, size * 0.78);
    ctx.fillText(String(n), x, y);
  }
  return cv;
}

ChronoGame.prototype.dialProgress = function () {
  if (!this.player || this.state === 'TITLE' || this.state === 'BRIEFING') return 0;
  if (this.isBossWave && this.bossRef) return this.bossRef.isDead ? 1 : 1 - Math.max(0, this.bossRef.hp / this.bossRef.maxHp);
  const left = this.enemies.length + Math.max(0, this.pendingSpawns || 0);
  return this.waveTotalEnemies > 0 ? Math.max(0, Math.min(1, 1 - left / this.waveTotalEnemies)) : 0;
};

ChronoGame.prototype.renderArena = function (ctx) {
  const w = this.width, h = this.height, now = performance.now();
  const fontReady = !document.fonts || document.fonts.check(`800 40px "Big Shoulders Display"`);
  const key = `${w}x${h}@${this.dpr}${fontReady}`;
  if (this._dialKey !== key) { this._dial = buildDial(w, h, this.dpr); this._dialKey = key; }
  // Drawn slightly oversize so screen shake never uncovers an edge
  ctx.drawImage(this._dial, -18, -18, w + 36, h + 36);

  const step = Math.min(0.1, (now - (this._dialTime || now)) / 1000);
  this._dialTime = now;
  const running = this.state === 'PLAYING';
  const menu = !this.player;
  const calm = reducedMotion();
  if (running) this._hand = (this._hand || 0) + step * this.timeScale;
  else if (menu) this._hand = (this._hand || 0) + step * (calm ? 0.2 : 1);

  const slow = running ? Math.max(0, Math.min(1, (1 - this.timeScale) / 0.88)) : 0;
  const over = !!this.player?.isOverdrive;
  if (over) { ctx.fillStyle = fade(INK.brass, 0.10); ctx.fillRect(-18, -18, w + 36, h + 36); }
  if (slow > 0.02) { ctx.fillStyle = `rgba(4,12,18,${0.34 * slow})`; ctx.fillRect(-18, -18, w + 36, h + 36); }

  // Second hand
  const cx = w / 2, cy = h / 2, a = (this._hand || 0) * (TAU / 60) - Math.PI / 2;
  const [hx, hy] = onRect(a, w, h, 34);
  const hand = slow > 0.02 ? INK.mint : INK.bone, alpha = menu ? 0.2 : 0.09 + slow * 0.22;
  line(ctx, cx - Math.cos(a) * 46, cy - Math.sin(a) * 46, hx, hy, fade(hand, alpha), 1.5);
  ring(ctx, cx - Math.cos(a) * 54, cy - Math.sin(a) * 54, 8, fade(hand, alpha), 1.5);
  disc(ctx, cx, cy, 4, fade(hand, alpha + 0.08));

  // Minute track on the arena walls; lit marks show how much of the wave is cleared
  const lit = this.dialProgress() * 60;
  for (let i = 0; i < 60; i++) {
    const ang = (i / 60) * TAU - Math.PI / 2, hour = i % 5 === 0;
    const len = (hour ? 18 : 9) + slow * 6;
    const [x1, y1] = onRect(ang, w, h, 4), [x2, y2] = onRect(ang, w, h, 4 + len);
    const on = i < lit;
    line(ctx, x1, y1, x2, y2, on ? (over ? INK.amber : INK.brass) : fade(INK.bone, hour ? 0.34 : 0.17), on ? 3.5 : hour ? 2.5 : 1.25);
  }
  ctx.strokeStyle = fade(slow > 0.02 ? INK.mint : INK.bone, 0.16 + slow * 0.3); ctx.lineWidth = 1;
  ctx.strokeRect(3.5, 3.5, w - 7, h - 7);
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
      gear(ctx, h.radius, 8, 6, INK.hot, h.radius * 0.45);
      disc(ctx, 0, 0, 3.5, INK.bone);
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
      facet(ctx, [[1.3, 0], [0.1, 0.55], [-0.9, 0.7], [-0.7, 0]], 17, INK.hot);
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
const HULLS = {
  arrowhead: [[1.75, 0], [0.15, 0.62], [-1.15, 0.95], [-0.6, 0]],
  scythe: [[2.0, 0], [0.2, 0.3], [-0.45, 1.35], [-1.3, 1.0], [-0.65, 0]],
  valkyrie: [[1.7, 0], [0.5, 0.32], [0.75, 1.3], [-0.05, 0.6], [-0.95, 1.2], [-0.7, 0.3], [-1.3, 0]],
  phantom: [[1.6, 0], [0, 1.1], [-0.55, 0.55], [-1.25, 0.6], [-0.65, 0]],
  hyperion: [[1.65, 0], [0.7, 0.5], [0.35, 1.2], [-0.35, 0.6], [-1.2, 0.8], [-1.0, 0]],
  archon: [[1.9, 0], [0.45, 0.4], [0.1, 1.35], [-0.35, 0.7], [-0.95, 1.1], [-1.15, 0.45], [-0.75, 0]]
};
const CORE_HULL = { vanguard: 'arrowhead', reaper: 'scythe', valkyrie: 'valkyrie' };

function drawHull(ctx, shape, r, primary, secondary) {
  facet(ctx, HULLS[shape] || HULLS.arrowhead, r, primary);
  disc(ctx, 0, 0, r * 0.3, INK.enamelDark);
  disc(ctx, 0, 0, r * 0.18, secondary);
}

PlayerVessel.prototype.render = function (ctx, isSlowMo, aimX, aimY, width, height) {
  const skin = window.progression ? window.progression.getEquippedSkinDef() : { primary: INK.mint, secondary: INK.brass, trail: '121, 230, 208', hullShape: 'arrowhead' };
  // The standard skin takes the shape of the chosen core; bought skins have their own.
  const shape = skin.hullShape === 'arrowhead' ? CORE_HULL[this.coreType] || 'arrowhead' : skin.hullShape;
  const r = this.radius;
  ctx.save();

  if (this.trail.length > 2) {
    ctx.lineCap = 'round';
    for (let i = 1; i < this.trail.length; i++) {
      const t = 1 - i / this.trail.length;
      line(ctx, this.trail[i - 1].x, this.trail[i - 1].y, this.trail[i].x, this.trail[i].y, `rgba(${skin.trail}, ${t * 0.45})`, r * 0.55 * t + 0.5);
    }
  }

  if (isSlowMo && aimX !== undefined) {
    // The band is exactly as wide as the slash that will follow.
    const canSlash = this.chronoEnergy >= this.hyperSlashCost, color = canSlash ? skin.primary : INK.hot;
    this.calculateTrajectory(aimX, aimY, width, height).forEach((s, i) => {
      const c = i === 0 ? color : INK.amber;
      band(ctx, s.x1, s.y1, s.x2, s.y2, this.sliceWidth, c, canSlash ? 0.13 : 0.07);
      line(ctx, s.x1, s.y1, s.x2, s.y2, fade(c, 0.9), 1.5);
      ring(ctx, s.x2, s.y2, 9, c, 2); disc(ctx, s.x2, s.y2, 2.5, c);
    });
  }

  ctx.translate(this.x, this.y);

  if (this.parryState === 'ACTIVE') {
    disc(ctx, 0, 0, this.parryRadius, fade(INK.bone, 0.12));
    ring(ctx, 0, 0, this.parryRadius, INK.bone, 3);
  }

  // Time energy, worn around the ship so eyes can stay on the fight
  const energy = this.chronoEnergy / this.maxChronoEnergy;
  if (aimX !== undefined && (energy < 0.999 || isSlowMo)) {
    const low = this.chronoEnergy < this.hyperSlashCost;
    ring(ctx, 0, 0, r * 2.15, fade(INK.bone, 0.14), 3);
    ring(ctx, 0, 0, r * 2.15, low ? INK.hot : skin.primary, 3, -Math.PI / 2, -Math.PI / 2 + energy * TAU);
  }
  if (this.isOverdrive) {
    const left = Math.max(0, this.overdriveTimer / this.overdriveDuration);
    ring(ctx, 0, 0, r * 2.55, INK.amber, 4, -Math.PI / 2, -Math.PI / 2 + left * TAU);
  } else if (this.overdriveCharge >= 100) {
    ctx.save(); ctx.setLineDash([4, 7]); ctx.lineDashOffset = -(performance.now() * 0.012) % 11;
    ring(ctx, 0, 0, r * 2.55, INK.amber, 2.5); ctx.restore();
  }

  if (this.invulnerableTimer > 0 && Math.floor(Date.now() / 90) % 2 === 0) ctx.globalAlpha = 0.45;

  if (aimX !== undefined && (isSlowMo || Math.hypot(this.vx, this.vy) <= 10)) this.angle = Math.atan2(aimY - this.y, aimX - this.x);
  else if (Math.hypot(this.vx, this.vy) > 10) this.angle = Math.atan2(this.vy, this.vx);
  ctx.rotate(this.angle);
  drawHull(ctx, shape, r, skin.primary, skin.secondary || INK.brass);
  ctx.restore();
};

PlayerProjectile.prototype.render = function (ctx) {
  ctx.save();
  ctx.translate(this.x, this.y); ctx.rotate(this.angle);
  ctx.lineCap = 'round';
  line(ctx, -22, 0, 0, 0, fade(this.color, 0.4), this.radius * 0.9);
  poly(ctx, [[12, 0], [0, -this.radius * 0.8], [-9, 0], [0, this.radius * 0.8]]);
  ctx.fillStyle = this.color; ctx.fill();
  disc(ctx, 2, 0, this.radius * 0.35, INK.enamelDark);
  ctx.restore();
};

/* ---------------- enemies ---------------- */
Enemy.prototype.render = function (ctx) {
  const r = this.radius, c = this.color;
  ctx.save();

  if (this.trail && this.trail.length > 2) {
    const tail = this.trail[this.trail.length - 1];
    ctx.lineCap = 'round';
    line(ctx, this.x, this.y, tail.x, tail.y, fade(c, 0.2), r * 0.6);
  }
  ctx.translate(this.x, this.y);

  // Attack warnings
  if (this.type === 'orbiter' && this.chargeTimer > 0.8) {
    const t = Math.min(1, (this.chargeTimer - 0.8) / (this.chargeDuration - 0.8));
    line(ctx, 0, 0, Math.cos(this.angle) * 800, Math.sin(this.angle) * 800, fade(INK.amber, 0.12 + t * 0.6), 1 + t * 3);
  }
  if (this.type === 'dasher' && !this.isDummy) {
    const windup = this.isCharging ? 1 : Math.max(0, ((this.chargeTimer || 0) - 1.6) / 0.8);
    if (windup > 0 && !(this.stunTimer > 0)) {
      // The charge covers 650 px/s for 0.55 s
      const left = this.isCharging ? Math.max(0, 0.55 - this.chargeTimer) * 650 : 358;
      const dx = Math.cos(this.angle), dy = Math.sin(this.angle);
      band(ctx, 0, 0, dx * left, dy * left, r, INK.crimson, 0.05 + windup * 0.17);
    }
  }

  const alpha = this.type === 'phantom' && this.teleportTimer < 0.45 ? 0.35 + Math.max(0, this.teleportTimer) : 1;
  ctx.globalAlpha = alpha;
  ctx.save();
  ctx.rotate(this.angle);
  switch (this.type) {
    case 'hunter':
      facet(ctx, [[1.55, 0], [-0.35, 0.95], [-1.05, 0.7], [-0.5, 0]], r, c);
      disc(ctx, 0, 0, 2.8, this.shootTimer > 0.85 ? INK.bone : INK.enamelDark);
      break;
    case 'orbiter': {
      const t = Math.min(1, (this.chargeTimer || 0) / (this.chargeDuration || 1));
      ctx.save(); ctx.rotate(spinAt(0.0008));
      gear(ctx, r + 3, 10, 5, INK.enamelDark); gear(ctx, r, 10, 4, c, r * 0.56); ctx.restore();
      disc(ctx, 0, 0, r * 0.56, INK.enamelDark);
      ctx.fillStyle = INK.bone; ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, r * 0.42, -Math.PI, -Math.PI + t * TAU); ctx.fill();
      break;
    }
    case 'dasher':
      facet(ctx, [[1.5, 0], [0.55, 0.42], [0.45, 1.05], [-0.35, 0.72], [-1.05, 0.95], [-0.75, 0]], r, c);
      facet(ctx, [[0.75, 0], [0, 0.28], [-0.35, 0]], r, this.isCharging ? INK.bone : mix(c, INK.enamelDark, 0.6));
      break;
    case 'phantom':
      facet(ctx, [[1.35, 0], [0.32, 0.32], [0, 1.35], [-0.32, 0.32], [-1.35, 0]], r, c);
      disc(ctx, 0, 0, r * 0.26, INK.enamelDark);
      break;
    case 'boss':
      drawBoss(ctx, this);
      break;
  }
  ctx.restore();
  ctx.globalAlpha = 1;

  if (this.isElite) ring(ctx, 0, 0, r * 1.7, INK.brass, 2.5);
  if (!this.isBoss && this.hp < this.maxHp && this.hp > 0) {
    ring(ctx, 0, 0, r * 1.45 + 3, fade(INK.enamelDark, 0.7), 4);
    ring(ctx, 0, 0, r * 1.45 + 3, INK.bone, 2.5, -Math.PI / 2, -Math.PI / 2 + (this.hp / this.maxHp) * TAU);
  }
  if (this.stunTimer > 0) { ctx.setLineDash([3, 5]); ring(ctx, 0, 0, r * 1.25, '#c3b1ff', 3); ctx.setLineDash([]); }
  if (this.isMarkedByOverdrive) {
    const m = r * 1.5;
    line(ctx, -m, -m, m, m, INK.amber, 3); line(ctx, m, -m, -m, m, INK.amber, 3);
  }
  ctx.restore();
};

/* The boss is an escapement: it gains wheels and hands with each phase. */
function drawBoss(ctx, b) {
  const r = b.radius, spin = spinAt(0.0006), hands = spinAt(0.0007), inner = spinAt(0.0014), outer = spinAt(0.001);
  const phase = b.attackPhase || 0, body = [INK.violet, INK.amber, INK.hot][phase], dark = mix(body, INK.enamelDark, 0.55);
  if (phase >= 2) {
    ctx.save(); ctx.rotate(-outer); gear(ctx, r * 1.95, 30, 9, dark, r * 1.62); ctx.restore();
  }
  if (phase >= 1) {
    for (let i = 0; i < (phase === 2 ? 6 : 4); i++) {
      ctx.save(); ctx.rotate(hands + (i / (phase === 2 ? 6 : 4)) * TAU);
      facet(ctx, [[1.85, 0], [0.9, 0.22], [0.5, 0]], r, body); ctx.restore();
    }
  }
  ctx.save(); ctx.rotate(spin); gear(ctx, r + 4, 16, 12, INK.enamelDark); gear(ctx, r, 16, 11, body, r * 0.62); ctx.restore();
  disc(ctx, 0, 0, r * 0.62, INK.enamelDark);
  ctx.save(); ctx.rotate(-inner); gear(ctx, r * 0.52, 9, 7, dark, r * 0.26); ctx.restore();
  facet(ctx, [[0.95, 0], [0.1, 0.13], [-0.3, 0]], r, INK.bone);
  disc(ctx, 0, 0, r * 0.13, body);
}

/* ---------------- shots ---------------- */
EnemyBullet.prototype.render = function (ctx) {
  const c = this.isDeflected ? INK.mint : this.color, r = this.radius;
  const tail = this.trail && this.trail[this.trail.length - 1];
  ctx.save();
  ctx.lineCap = 'round';
  if (tail) line(ctx, this.x, this.y, tail.x, tail.y, fade(c, 0.32), r * 1.1);
  ctx.translate(this.x, this.y); ctx.rotate(Math.atan2(this.vy, this.vx));
  if (this.type === 'wave') {
    ctx.beginPath(); ctx.arc(-6, 0, r + 9, -1.15, 1.15); ctx.arc(-13, 0, r + 9, 0.95, -0.95, true); ctx.closePath();
    ctx.strokeStyle = INK.enamelDark; ctx.lineWidth = 3; ctx.stroke(); ctx.fillStyle = c; ctx.fill();
    disc(ctx, 0, 0, r * 0.4, INK.bone);
  } else if (this.type === 'seeker') {
    facet(ctx, [[1.7, 0], [-0.7, 1.05], [-0.3, 0]], r, c);
    disc(ctx, 0, 0, 2.2, INK.bone);
  } else if (this.type === 'orb' || this.type === 'orb-child') {
    disc(ctx, 0, 0, r + 2.5, INK.enamelDark); disc(ctx, 0, 0, r, c); disc(ctx, 0, 0, r * 0.45, INK.bone);
    if (this.splitTimer > 0) ring(ctx, 0, 0, r + 4, fade(c, 0.8), 1.5, 0, (this.splitTimer / 0.7) * TAU);
  } else {
    poly(ctx, [[2.2, 0], [0, -0.95], [-1.3, 0], [0, 0.95]], r);
    ctx.strokeStyle = INK.enamelDark; ctx.lineWidth = 3; ctx.stroke(); ctx.fillStyle = c; ctx.fill();
    disc(ctx, r * 0.3, 0, r * 0.4, INK.bone);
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
  for (const f of this.shatterFragments) {
    ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.angle); ctx.globalAlpha = Math.max(0, f.life);
    const q = f.radius, d = f.side;
    poly(ctx, [[-1.1, 0], [-0.5, 0.75 * d], [0.35, 0.95 * d], [1.1, 0]], q);
    ctx.fillStyle = f.side > 0 ? f.color : mix(f.color, INK.enamelDark, 0.4); ctx.fill();
    line(ctx, -q * 1.1, 0, q * 1.1, 0, INK.bone, 1.5);
    ctx.restore();
  }
  // Sparks are filings: short slivers along their direction of travel
  ctx.lineCap = 'butt';
  for (const p of this.particles) {
    const l = Math.max(0, p.life === undefined || Number.isNaN(p.life) ? 1 : p.life);
    ctx.globalAlpha = l;
    line(ctx, p.x, p.y, p.x - p.vx * 1.7, p.y - p.vy * 1.7, p.color, Math.max(0.5, p.size * l * 0.8));
  }
  ctx.globalAlpha = 1;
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

/* ---------------- small portraits for menus, drawn with the same code as the arena ---------------- */
window.drawPortraits = function () {
  const skin = window.progression?.getEquippedSkinDef() || { primary: INK.mint, secondary: INK.brass, hullShape: 'arrowhead' };
  document.querySelectorAll('canvas[data-ship], canvas[data-enemy]').forEach(cv => {
    const size = cv.clientWidth || Number(cv.dataset.size) || 72, dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = cv.height = Math.round(size * dpr);
    const ctx = cv.getContext('2d');
    ctx.scale(dpr, dpr); ctx.translate(size / 2, size / 2);
    if (cv.dataset.ship) { ctx.rotate(-Math.PI / 2); drawHull(ctx, CORE_HULL[cv.dataset.ship], size * 0.24, skin.primary, skin.secondary); return; }
    const e = new Enemy(0, 0, cv.dataset.enemy, 1);
    ctx.scale(size * 0.3 / e.radius, size * 0.3 / e.radius);
    e.angle = -Math.PI / 4; e.teleportTimer = 9; e.chargeTimer = 0.75;
    e.render(ctx);
  });
};
