/* =========================================================
   CHRONO SURGE - ENEMY, BOSS AND SHOT ART
   Drawing only: sizes, movement and hits live in entities.js.
   Shaded metal is painted once into a cached picture (sprite), then
   moving parts and small hot lights are drawn over it each frame.
   Shapes face +x and use the enemy's radius as their unit.
   ========================================================= */

const STEEL = { dark: '#07080f', base: '#262b3b', light: '#76809c' };
const BONE_METAL = { dark: '#0d0c0b', base: '#4a463f', light: '#b9b09c' };
const noise = seed => { let s = seed * 9301 + 49297; return () => (s = (s * 9301 + 49297) % 233280) / 233280; };

const spriteCache = new Map();
/* `half` is how far the picture reaches from its centre, `res` its pixels per unit. */
function sprite(ctx, key, half, res, paint, scale) {
  let cv = spriteCache.get(key);
  if (!cv) {
    cv = document.createElement('canvas'); cv.width = cv.height = Math.ceil(half * 2 * res);
    const c = cv.getContext('2d'); c.translate(cv.width / 2, cv.height / 2); c.scale(res, res); c.lineJoin = 'round'; paint(c); spriteCache.set(key, cv);
  }
  const s = half * scale; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(cv, -s, -s, s * 2, s * 2);
}

/* One armour plate: shaded across its width, cut by panel seams, with a thin lit edge.
   side: 0 mirrors one plate over the middle, 1 draws a separate plate on each side. */
function armour(c, pts, { side = 0, metal = STEEL, edge = null, ew = 0.03, seams = 3, seed = 1, sweep = 0.4 } = {}) {
  for (const k of side ? [1, -1] : [1]) {
    const shape = side ? pts.map(([x, y]) => [x, y * k]) : pts.concat(pts.map(([x, y]) => [x, -y]).reverse());
    const ys = pts.map(p => p[1]), xs = pts.map(p => p[0]), top = Math.max(...ys), low = side ? Math.min(...ys) : -top, x0 = Math.min(...xs), x1 = Math.max(...xs);
    c.save(); c.shadowColor = 'rgba(0,0,0,.9)'; c.shadowBlur = 14; poly(c, shape);
    const g = c.createLinearGradient(0, low * k, 0, top * k);
    const stops = side ? [[0, metal.base], [0.28, metal.light], [0.5, metal.base], [1, metal.dark]] : [[0, metal.dark], [0.3, metal.base], [0.47, metal.light], [0.53, metal.base], [1, metal.dark]];
    stops.forEach(([at, col]) => g.addColorStop(at, col)); c.fillStyle = g; c.fill(); c.shadowBlur = 0; c.clip();
    const n = noise(seed + (side ? 7 : 0));
    for (let i = 0; i < seams; i++) {
      const x = x0 + (x1 - x0) * ((i + 0.6 + n() * 0.3) / seams);
      for (const j of side ? [k] : [1, -1]) { line(c, x, 0, x - sweep, 2 * j, 'rgba(0,0,0,.75)', ew * 1.1); line(c, x + ew, 0, x - sweep + ew, 2 * j, 'rgba(190,205,240,.16)', ew * 0.7); }
    }
    for (let i = 0; i < seams * 2; i++) { // small recessed details
      const x = x0 + n() * (x1 - x0), y = (low + n() * (top - low)) * k, w = (x1 - x0) * (0.04 + n() * 0.07);
      c.fillStyle = n() > 0.5 ? 'rgba(0,0,0,.5)' : 'rgba(180,195,230,.13)'; c.fillRect(x, y, w, w * 0.35);
    }
    poly(c, shape); c.strokeStyle = 'rgba(205,216,245,.38)'; c.lineWidth = ew * 2; c.stroke(); c.restore();
    if (edge) { poly(c, shape); c.strokeStyle = fade(edge, 0.85); c.lineWidth = ew; c.stroke(); }
  }
}
/* A narrow light: colour with a white-hot centre */
function slit(c, x1, y1, x2, y2, color, w, both = true) {
  c.lineCap = 'round';
  for (const k of both ? [1, -1] : [1]) { line(c, x1, y1 * k, x2, y2 * k, fade(color, 0.35), w * 2.4); line(c, x1, y1 * k, x2, y2 * k, color, w); line(c, x1, y1 * k, x2, y2 * k, INK.bone, w * 0.4); }
}
/* Battle damage: glowing fractures that spread from the middle */
function fractures(c, color, count, reach, seed) {
  const n = noise(seed);
  for (let i = 0; i < count; i++) {
    let a = (i / count) * TAU + n(), x = Math.cos(a) * 0.2, y = Math.sin(a) * 0.2; const pts = [[x, y]];
    while (Math.hypot(x, y) < reach) { a += (n() - 0.5) * 1.3; x += Math.cos(a) * 0.14; y += Math.sin(a) * 0.14; pts.push([x, y]); }
    c.lineJoin = 'miter'; for (const [col, w] of [[fade(color, 0.3), 0.07], [color, 0.025]]) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); pts.forEach((p, j) => j ? c.lineTo(...p) : c.moveTo(...p)); c.stroke(); }
  }
}
/* A crackling electric circle, used for EMP and stunned enemies */
function jagRing(ctx, x, y, r, color, width, rough = 0.07, from = 0, to = TAU) {
  const n = noise(Math.floor(performance.now() / 55) + Math.round(r)), steps = Math.max(10, Math.round(r / 5));
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineJoin = 'miter'; ctx.beginPath();
  for (let i = 0; i <= steps; i++) { const a = from + (to - from) * i / steps, q = r * (1 + (n() - 0.5) * rough * 2); ctx.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); }
  ctx.stroke();
}
/* A black hole with its bright disc of falling matter */
function singularity(ctx, x, y, r, color, tilt = 0.34) {
  const spin = spinAt(0.0013);
  const matter = c => { const n = noise(5); c.lineCap = 'round';
    for (let i = 0; i < 230; i++) { const q = 0.52 + Math.pow(n(), 1.5) * 0.46, a = n() * TAU, heat = 1 - (q - 0.52) / 0.46; ring(c, 0, 0, q, fade(heat > 0.72 ? '#fff3e0' : color, 0.1 + heat * 0.5), 0.006 + n() * 0.014, a, a + 0.3 + n() * 1.1); } };
  const disk = (from, to) => { ctx.save(); ctx.beginPath(); ctx.rect(-r * 3, from, r * 6, to - from); ctx.clip(); ctx.scale(1, tilt); ctx.rotate(spin); sprite(ctx, 'matter' + color, 1, 190, matter, r * 2.3); ctx.restore(); };
  ctx.save(); ctx.translate(x, y); ctx.rotate(-0.38); glow(ctx, 0, 0, r * 2.7, color, 0.42);
  disk(-r * 3, 0);
  const g = ctx.createRadialGradient(0, 0, r * 0.8, 0, 0, r * 1.16); g.addColorStop(0, '#000'); g.addColorStop(0.62, '#000'); g.addColorStop(0.74, '#fff3e0'); g.addColorStop(0.84, fade(color, 0.7)); g.addColorStop(1, fade(color, 0));
  disc(ctx, 0, 0, r * 1.16, g); disk(0, r * 3); ctx.restore();
}

/* ---------------- enemies ---------------- */
Object.assign(FOES, {
  // Rail artillery: a long twin-rail gun with swept stabilisers
  orbiter(ctx, r, c, e) {
    const t = Math.min(1, (e.chargeTimer || 0) / (e.chargeDuration || 1));
    flame(ctx, -r * 0.85, 0, r * 0.9, r * 0.13, c);
    sprite(ctx, 'orbiter', 2.2, 48, s => {
      armour(s, [[-0.05, 0.5], [-0.3, 1.25], [-1.35, 1.75], [-0.95, 0.95], [-0.8, 0.45]], { side: 1, edge: c, ew: 0.05, seams: 2 });
      armour(s, [[0.6, 0.35], [0.5, 0.85], [-0.05, 1.12], [0.05, 0.55]], { side: 1, ew: 0.045, seams: 1 });
      armour(s, [[0.1, 0.1], [1.9, 0.11], [2.05, 0.2], [1.55, 0.31], [0.1, 0.4]], { side: 1, ew: 0.045, seams: 5, sweep: 0 });
      armour(s, [[0.7, 0], [0.5, 0.36], [-0.15, 0.6], [-0.75, 0.46], [-1, 0.16], [-0.95, 0]], { edge: c, ew: 0.05, seams: 3 });
      slit(s, -0.55, 0.28, -0.2, 0.36, c, 0.05);
    }, r);
    // Charge runs up between the rails
    ctx.lineCap = 'round'; line(ctx, r * 0.2, 0, r * (0.2 + 1.7 * t), 0, fade(c, 0.5 + t * 0.5), r * (0.08 + t * 0.12)); line(ctx, r * 0.2, 0, r * (0.2 + 1.7 * t), 0, INK.bone, r * 0.05);
    if (t > 0.5) glow(ctx, r * 1.95, 0, r * (t - 0.4) * 1.5, c, t);
  },
  // Siege ram: split plough, overlapping plates, two heavy engines
  dasher(ctx, r, c, e) {
    const wind = e.isCharging ? 1 : Math.max(0, ((e.chargeTimer || 0) - 1.2) / 1.2);
    for (const k of [1, -1]) flame(ctx, -r * 1.2, r * 0.6 * k, r * (e.isCharging ? 2.6 : 0.5 + wind * 0.6), r * 0.2, c);
    sprite(ctx, 'dasher', 1.9, 76, s => {
      armour(s, [[-0.5, 0.34], [-0.5, 0.84], [-1.28, 0.8], [-1.34, 0.4]], { side: 1, seams: 4, sweep: 0 });
      armour(s, [[0.42, 0.95], [0.7, 1.4], [-0.15, 1.18], [-0.9, 1.42], [-0.5, 0.9]], { side: 1, edge: c, seams: 2 });
      armour(s, [[0.7, 0.3], [0.45, 0.98], [-0.35, 1.12], [-1.0, 0.86], [-0.75, 0.28]], { side: 1, seams: 4, seed: 3 });
      armour(s, [[0.95, 0], [1.72, 0.17], [1.35, 0.52], [0.55, 0.8], [0.05, 0.7], [0.3, 0.3], [0.2, 0]], { edge: c, seams: 3, seed: 5 });
      armour(s, [[0.55, 0], [0.32, 0.22], [-0.95, 0.27], [-1.15, 0]], { seams: 5, seed: 8 });
      slit(s, 0.62, 0.34, 0.92, 0.28, c, 0.035);
    }, r);
    if (wind > 0) for (const k of [1, -1]) { // the plough heats up before the charge
      ctx.lineCap = 'round'; for (const [col, w] of [[fade(c, wind * 0.6), 0.16], [fade(INK.bone, wind), 0.05]]) { ctx.strokeStyle = col; ctx.lineWidth = r * w; ctx.beginPath(); ctx.moveTo(r * 0.98, 0); ctx.lineTo(r * 1.7, r * 0.17 * k); ctx.lineTo(r * 1.35, r * 0.52 * k); ctx.lineTo(r * 0.6, r * 0.78 * k); ctx.stroke(); }
    }
  },
  // Wraith: black scythes that tear apart when it blinks
  phantom(ctx, r, c, e) {
    const art = s => {
      armour(s, [[-0.95, 0.1], [-0.75, 0.72], [-0.1, 1.22], [0.7, 1.3], [1.65, 0.82], [0.8, 0.98], [0.2, 0.8], [-0.15, 0.42], [-0.2, 0.1]], { side: 1, edge: c, ew: 0.045, seams: 3, metal: { dark: '#030308', base: '#14142a', light: '#4b4a80' } });
      armour(s, [[-0.5, 0.12], [-1.0, 0.55], [-1.85, 0.62], [-1.2, 0.2]], { side: 1, edge: c, ew: 0.035, seams: 1, metal: { dark: '#030308', base: '#14142a', light: '#4b4a80' } });
      armour(s, [[1.0, 0], [0.35, 0.2], [-0.6, 0.22], [-1.5, 0]], { edge: c, ew: 0.045, seams: 2, metal: { dark: '#030308', base: '#1a1a36', light: '#5b5a96' } });
      slit(s, 0.1, 0.08, 0.6, 0.05, c, 0.045);
    };
    const was = ctx.globalAlpha, tear = e.isPortrait ? 0 : Math.max(0, 1 - (e.teleportTimer || 9) / 0.45), bands = tear > 0 ? 7 : 1, n = noise(Math.floor(performance.now() / 45));
    ctx.save(); ctx.globalAlpha = was * 0.22; ctx.translate(-r * 0.75, 0); sprite(ctx, 'phantom', 2, 58, art, r); ctx.restore();
    for (let i = 0; i < bands; i++) {
      ctx.save(); const h = r * 4 / bands; ctx.beginPath(); ctx.rect(-r * 4, -r * 2 + i * h, r * 8, h); ctx.clip();
      ctx.translate((n() - 0.5) * r * 2.6 * tear, 0); sprite(ctx, 'phantom', 2, 58, art, r); ctx.restore();
    }
  }
});

/* ---------------- bosses: one design each, opening up as they are hurt ---------------- */
const facing = new WeakMap(); // drawing only: bosses and wraiths turn smoothly toward the player
function heading(e) {
  const p = window.chronoGame?.player; if (e.isPortrait || !p) return e.isPortrait ? e.angle : 0;
  const want = Math.atan2(p.y - e.y, p.x - e.x); let a = facing.get(e) ?? want;
  a += Math.atan2(Math.sin(want - a), Math.cos(want - a)) * (e.isBoss ? 0.035 : 0.12); facing.set(e, a); return a;
}
function turret(ctx, x, y, r, dir, c) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(dir);
  sprite(ctx, 'turret' + c, 2.2, 26, s => { armour(s, [[0.2, 0.12], [2, 0.12], [2, 0.34], [0.2, 0.38]], { side: 1, ew: 0.08, seams: 2, sweep: 0 }); armour(s, [[0.8, 0], [0.55, 0.62], [-0.6, 0.75], [-0.95, 0]], { ew: 0.09, seams: 1, edge: c }); }, r); ctx.restore();
}
function reactor(ctx, r, c, beat = 0.006) { const p = 0.86 + Math.sin(performance.now() * beat) * 0.14; glow(ctx, 0, 0, r * 2.6 * p, c, 0.9); disc(ctx, 0, 0, r * 0.62 * p, c); disc(ctx, 0, 0, r * 0.36 * p, INK.bone); }

const BOSS_ART = [
  // Iron Tyrant: a battleship. Loses its side armour, then its deck.
  function tyrant(ctx, b, r, c, phase, now, dir) {
    for (const [y, l] of [[0.16, 1], [0.52, 0.8]]) for (const k of [1, -1]) flame(ctx, -r * 1.42, r * y * k, r * l * 0.75, r * 0.09, c);
    sprite(ctx, 'tyrant' + phase, 2.1, 130, s => {
      armour(s, [[0.95, 0.2], [0.62, 0.62], [0.95, 1.3], [0.1, 0.98], [-0.2, 0.5]], { side: 1, edge: c, ew: 0.018, seams: 3 });
      armour(s, [[0.3, 0.3], [0.02, 0.92], [-0.95, 1.12], [-1.62, 0.86], [-1.3, 0.3]], { side: 1, seams: 7, seed: 4, ew: 0.02, metal: phase ? { dark: '#050508', base: '#1b1a22', light: '#4d4652' } : STEEL });
      if (phase < 1) armour(s, [[0.1, 0.62], [-0.1, 1.05], [-0.85, 1.24], [-1.3, 1.05], [-0.95, 0.66]], { side: 1, seams: 4, seed: 9, ew: 0.02 });
      else for (let i = 0; i < 6; i++) slit(s, -0.1 - i * 0.2, 0.56, -0.2 - i * 0.2, 0.92, c, 0.02);
      armour(s, [[1.95, 0], [1.5, 0.15], [0.75, 0.32], [-0.6, 0.42], [-1.4, 0.32], [-1.55, 0]], { edge: c, ew: 0.02, seams: 9, seed: 2 });
      armour(s, [[0.05, 0], [-0.08, 0.2], [-0.72, 0.24], [-0.85, 0]], { seams: 3, seed: 6, ew: 0.02 });
      slit(s, 1.1, 0.1, 1.55, 0.06, c, 0.018); slit(s, -0.62, 0.12, -0.2, 0.12, c, 0.014);
      if (phase > 1) { disc(s, -0.38, 0, 0.32, '#040308'); ring(s, -0.38, 0, 0.32, c, 0.025); s.save(); s.translate(-0.38, 0); fractures(s, c, 9, 0.95, 3); s.restore(); }
    }, r);
    if (phase > 1) { ctx.save(); ctx.translate(-r * 0.38, 0); reactor(ctx, r * 0.26, c); ctx.restore(); }
    const kick = Math.sin(now * 0.002) * 0.12;
    turret(ctx, r * 0.55, 0, r * 0.17, kick, c); for (const k of [1, -1]) { turret(ctx, -r * 0.35, r * 0.72 * k, r * 0.19, -kick * k, c); turret(ctx, -r * 0.95, r * 0.7 * k, r * 0.17, kick * k, c); }
  },
  // Leviathan: a machine predator with a spine that trails behind it
  function leviathan(ctx, b, r, c, phase, now, dir) {
    let spine = b._spine; if (!spine) spine = b._spine = Array.from({ length: 9 }, (_, i) => ({ x: b.x - Math.cos(dir) * i * r * 0.36, y: b.y - Math.sin(dir) * i * r * 0.36 }));
    let px = b.x - Math.cos(dir) * r * 0.55, py = b.y - Math.sin(dir) * r * 0.55;
    const links = spine.map((s, i) => { const sway = Math.sin(now * 0.004 - i * 0.7) * r * 0.02, a = Math.atan2(py - s.y, px - s.x); s.x = px - Math.cos(a) * r * 0.31 + Math.sin(a) * sway; s.y = py - Math.sin(a) * r * 0.31 - Math.cos(a) * sway; px = s.x; py = s.y; return { x: s.x, y: s.y, a }; });
    ctx.save(); ctx.rotate(-dir); ctx.translate(-b.x, -b.y);
    for (let i = links.length - 1; i >= 0; i--) {
      const l = links[i], k = 0.92 - i * 0.085; ctx.save(); ctx.translate(l.x, l.y); ctx.rotate(l.a);
      sprite(ctx, 'vertebra' + (phase ? 1 : 0), 1.4, 90, s => {
        armour(s, [[0.2, 0.2], [0.12, 0.62], [-0.32, 1.02], [-0.95, 1.2], [-0.42, 0.62], [-0.22, 0.2]], { side: 1, edge: c, ew: 0.025, seams: 2, metal: BONE_METAL });
        armour(s, [[0.42, 0], [0.25, 0.3], [-0.25, 0.34], [-0.45, 0]], { seams: 2, ew: 0.03, metal: BONE_METAL });
        if (phase) slit(s, -0.12, 0.1, 0.14, 0.1, c, 0.03);
      }, r * k); ctx.restore();
    }
    ctx.restore();
    const gape = (0.1 + phase * 0.13) + Math.sin(now * 0.005) * 0.07;
    disc(ctx, r * 0.75, 0, r * 0.3, '#030503'); glow(ctx, r * 0.8, 0, r * (0.55 + phase * 0.25), c, 0.75);
    for (const k of [1, -1]) { ctx.save(); ctx.scale(1, k); ctx.translate(r * 0.5, r * 0.42); ctx.rotate(gape);
      sprite(ctx, 'jaw', 1.6, 110, s => { const pts = [[-0.3, 0.12], [0.2, 0.3], [0.85, 0.26], [1.45, -0.32], [1.02, -0.06], [0.9, -0.26], [0.72, 0], [0.55, -0.2], [0.4, 0.02], [-0.2, -0.16]]; s.save(); poly(s, pts); const g = s.createLinearGradient(0, -0.3, 0, 0.35); g.addColorStop(0, BONE_METAL.light); g.addColorStop(0.45, BONE_METAL.base); g.addColorStop(1, BONE_METAL.dark); s.fillStyle = g; s.fill(); s.strokeStyle = fade(c, 0.8); s.lineWidth = 0.022; s.stroke(); s.restore(); }, r); ctx.restore(); }
    sprite(ctx, 'skull' + phase, 1.7, 130, s => {
      armour(s, [[0.1, 0.45], [-0.25, 0.98], [-1.35, 1.42], [-0.9, 0.82], [-0.85, 0.35]], { side: 1, edge: c, ew: 0.02, seams: 3, metal: BONE_METAL });
      armour(s, [[0.98, 0], [0.78, 0.2], [0.66, 0.5], [0.15, 0.78], [-0.55, 0.7], [-0.95, 0.35], [-0.85, 0]], { ew: 0.022, seams: 5, seed: 3, metal: BONE_METAL });
      armour(s, [[0.55, 0], [0.3, 0.13], [-0.75, 0.18], [-1.15, 0]], { ew: 0.02, seams: 5, metal: BONE_METAL });
      for (const k of [1, -1]) { poly(s, [[0.62, 0.22 * k], [0.28, 0.52 * k], [-0.02, 0.48 * k], [0.2, 0.26 * k]]); s.fillStyle = '#020302'; s.fill(); }
      slit(s, 0.12, 0.42, 0.42, 0.32, c, 0.035); if (phase > 1) fractures(s, c, 8, 0.75, 11);
    }, r);
  },
  // Black Seraph: layered blade wings that spread wider in every phase
  function seraph(ctx, b, r, c, phase, now) {
    const open = 0.75 + phase * 0.2 + Math.sin(now * 0.0016) * 0.06, dark = { dark: '#040406', base: '#1c1b24', light: '#8d8798' };
    ctx.lineCap = 'butt'; for (let i = 0; i < 3; i++) ring(ctx, -r * 0.3, 0, r * 0.98, fade(c, 0.75), r * 0.025, spinAt(0.0004) + i * TAU / 3, spinAt(0.0004) + i * TAU / 3 + 1.5);
    for (const k of [1, -1]) for (let i = 6; i >= 0; i--) {
      ctx.save(); ctx.scale(1, k); ctx.translate(-r * 0.12 * i * 0.6, r * 0.2); ctx.rotate(0.62 + i * 0.24 * open);
      sprite(ctx, 'feather' + (phase > 1 ? 1 : 0), 2, 110, s => { armour(s, [[0.05, 0.08], [0.6, 0.19], [1.45, 0.15], [1.98, 0]], { edge: c, ew: 0.014, seams: 5, metal: dark, sweep: 0.2 }); if (phase > 1) slit(s, 0.4, 0, 1.6, 0, c, 0.014, false); }, r * (1 - i * 0.075)); ctx.restore();
    }
    sprite(ctx, 'seraph' + phase, 2, 130, s => {
      armour(s, [[0.55, 0.1], [0.35, 0.42], [-0.2, 0.5], [-0.5, 0.3], [-0.3, 0.08]], { side: 1, edge: c, ew: 0.018, seams: 3, metal: dark });
      armour(s, [[1.7, 0], [0.75, 0.13], [0.3, 0.26], [-0.45, 0.2], [-1.75, 0]], { edge: c, ew: 0.018, seams: 6, metal: dark });
      slit(s, 0.55, 0, 1.25, 0, c, 0.022, false); if (phase > 1) fractures(s, c, 7, 0.55, 5);
    }, r);
    if (phase) reactor(ctx, r * (0.1 + phase * 0.07), c, 0.004);
  },
  // The Citadel: a fortress of sliding walls. The walls fall away one ring at a time.
  function citadel(ctx, b, r, c, phase, now, dir) {
    const wall = (key, from, to, spin, count) => { for (let i = 0; i < count; i++) { ctx.save(); ctx.rotate(spin + i * TAU / 6 * (6 / count)); sprite(ctx, key, 1.7, 110, s => { const h = 0.52; armour(s, [[to, 0], [to, to * h], [to * 0.93, to * h * 1.06], [from, from * h], [from, 0]], { edge: c, ew: 0.018, seams: 2, sweep: 0 }); for (const y of [0.3, 0.42]) slit(s, (from + to) / 2 - 0.07, to * y, (from + to) / 2 + 0.07, to * y, c, 0.018); armour(s, [[to + 0.13, 0], [to + 0.05, 0.16], [from + 0.03, 0.2], [from - 0.03, 0]], { seams: 3, ew: 0.018, sweep: 0 }); }, r); ctx.restore(); } };
    ctx.rotate(-dir); const turn = spinAt(0.00022);
    if (phase < 2) wall('wallOuter', 1.12, 1.42, turn, phase ? 3 : 6);
    wall('wallInner', 0.72, 1.0, -turn * 2 % TAU, phase > 1 ? 3 : 6);
    sprite(ctx, 'keep' + phase, 1.2, 130, s => {
      const hex = (q, a = 0) => Array.from({ length: 6 }, (_, i) => [Math.cos(a + i * TAU / 6) * q, Math.sin(a + i * TAU / 6) * q]);
      for (const [q, a, l] of [[0.74, 0, 0.0], [0.58, 0.5, 0.12], [0.4, 0, 0.22]]) { s.save(); s.shadowColor = '#000'; s.shadowBlur = 16; poly(s, hex(q, a)); const g = s.createLinearGradient(-q, -q, q, q); g.addColorStop(0, STEEL.light); g.addColorStop(0.35, mix(STEEL.base, STEEL.light, l)); g.addColorStop(1, STEEL.dark); s.fillStyle = g; s.fill(); s.shadowBlur = 0; s.strokeStyle = 'rgba(210,220,245,.4)'; s.lineWidth = 0.02; s.stroke(); s.restore(); hex(q, a).forEach(([x, y]) => line(s, x, y, x * 0.8, y * 0.8, 'rgba(0,0,0,.7)', 0.025)); }
      poly(s, hex(0.24)); s.fillStyle = '#050305'; s.fill(); s.strokeStyle = c; s.lineWidth = 0.025; s.stroke(); if (phase) fractures(s, c, 5 + phase * 3, 0.35 + phase * 0.16, 17);
    }, r);
    for (let i = 0; i < 6; i++) { const a = i * TAU / 6 + TAU / 12; turret(ctx, Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55, r * 0.12, i % 2 ? dir : a, c); }
    reactor(ctx, r * (0.17 + phase * 0.05), c);
  },
  // Event Horizon: a collapsed star held inside broken monoliths
  function horizon(ctx, b, r, c, phase, now, dir) {
    ctx.rotate(-dir); const count = 9, a0 = spinAt(0.00035 + phase * 0.0002);
    const shards = front => { for (let i = 0; i < count; i++) { const a = a0 + i * TAU / count, y = Math.sin(a); if ((y > 0) !== front) continue;
      ctx.save(); ctx.translate(Math.cos(a) * r * (1.6 + phase * 0.12), y * r * (0.75 + phase * 0.2) + Math.sin(now * 0.001 + i) * r * 0.05); ctx.rotate(Math.PI / 2 + Math.cos(a) * 0.35);
      sprite(ctx, 'monolith' + i % 3, 1, 90, s => armour(s, [[0.95 - i % 3 * 0.12, 0], [0.7, 0.17 + i % 3 * 0.03], [-0.55, 0.22], [-0.9, 0.06], [-0.8, 0]], { edge: c, ew: 0.022, seams: 4, seed: i % 3 + 2, metal: { dark: '#030306', base: '#1d1b2b', light: '#6d6892' } }), r * (0.62 + y * 0.12)); ctx.restore(); } };
    shards(false); singularity(ctx, 0, 0, r * (0.72 + phase * 0.09), phase > 1 ? '#ff7a4a' : c, 0.3 + phase * 0.07); shards(true);
  }
];
function drawBoss(ctx, b, c) { BOSS_ART[b.design || 0](ctx, b, b.radius, c, b.attackPhase || 0, performance.now(), b.drawAngle); }

/* ---------------- shots ---------------- */
/* A streak that narrows to nothing behind the shot */
function streak(ctx, pts, width, color, alpha) {
  if (pts.length < 2) return; ctx.lineCap = 'butt';
  const a = pts[0], z = pts[pts.length - 1], n = pts.length - 1, left = [], right = [];
  pts.forEach((p, i) => { const q = pts[Math.min(n, i + 1)], o = pts[Math.max(0, i - 1)], g = Math.atan2(q.y - o.y, q.x - o.x) + Math.PI / 2, w = width / 2 * (1 - i / n); left.push([p.x + Math.cos(g) * w, p.y + Math.sin(g) * w]); right.unshift([p.x - Math.cos(g) * w, p.y - Math.sin(g) * w]); });
  const g = ctx.createLinearGradient(a.x, a.y, z.x, z.y); g.addColorStop(0, fade(color, alpha)); g.addColorStop(1, fade(color, 0));
  poly(ctx, left.concat(right)); ctx.fillStyle = g; ctx.fill();
}
/* An energy beam. Its outer edge is exactly where it hurts. */
function beam(ctx, x1, y1, x2, y2, half, color) {
  const len = Math.hypot(x2 - x1, y2 - y1), n = noise(Math.floor(performance.now() / 40)), core = half * (0.16 + n() * 0.06);
  ctx.save(); ctx.translate(x1, y1); ctx.rotate(Math.atan2(y2 - y1, x2 - x1));
  const g = ctx.createLinearGradient(0, -half, 0, half);
  [[0, 0.1], [0.25, 0.22], [0.42, 0.75], [0.5, 1], [0.58, 0.75], [0.75, 0.22], [1, 0.1]].forEach(([at, a]) => g.addColorStop(at, fade(color, a)));
  ctx.fillStyle = g; ctx.fillRect(0, -half, len, half * 2); ctx.fillStyle = INK.bone; ctx.fillRect(0, -core, len, core * 2);
  ctx.lineJoin = 'miter'; ctx.strokeStyle = fade(color, 0.9); ctx.lineWidth = 1.2; // arcs crawling along it
  for (const k of [1, -1]) { ctx.beginPath(); for (let x = 0; x <= len; x += 26) ctx.lineTo(x, k * half * (0.35 + n() * 0.5)); ctx.stroke(); }
  ctx.restore();
}
/* A sharp bolt: coloured heat around a white core, thinning to a point at the tail */
function bolt(ctx, r, color, len) {
  sprite(ctx, `bolt${color}${len}`, 1, 90, s => {
    const g = s.createLinearGradient(-1, 0, 0.95, 0); g.addColorStop(0, fade(color, 0)); g.addColorStop(0.55, fade(color, 0.55)); g.addColorStop(1, color);
    const w = 1 / len; poly(s, [[0.95, 0], [0.72, w], [0.3, w * 0.8], [-1, 0], [0.3, -w * 0.8], [0.72, -w]]); s.fillStyle = g; s.fill();
    const h = s.createLinearGradient(-0.5, 0, 0.9, 0); h.addColorStop(0, 'rgba(255,255,255,0)'); h.addColorStop(0.6, '#fff'); h.addColorStop(1, '#fff');
    poly(s, [[0.86, 0], [0.68, w * 0.3], [-0.2, 0], [0.68, -w * 0.3]]); s.fillStyle = h; s.fill();
  }, r * len);
}
/* A real missile: steel body, fins, hot exhaust */
function missile(ctx, r, color) {
  flame(ctx, -r * 1.7, 0, r * 2.8, r * 0.42, color);
  sprite(ctx, 'missile' + color, 2.6, 26, s => {
    armour(s, [[-1.1, 0.3], [-1.6, 1.1], [-2.0, 1.1], [-1.8, 0.3]], { side: 1, edge: color, ew: 0.09, seams: 0 }); armour(s, [[0.5, 0.35], [0.1, 0.85], [-0.2, 0.85], [-0.1, 0.35]], { side: 1, ew: 0.08, seams: 0 });
    armour(s, [[2.3, 0], [1.6, 0.36], [-1.7, 0.42], [-1.9, 0]], { ew: 0.09, seams: 4, sweep: 0 }); poly(s, [[2.3, 0], [1.6, 0.36], [1.6, -0.36]]); s.fillStyle = color; s.fill();
  }, r);
}

PlayerProjectile.prototype.render = function (ctx) {
  ctx.save(); ctx.translate(this.x, this.y); ctx.rotate(this.angle); glow(ctx, 0, 0, this.radius * 3.2, this.color, 0.4);
  ctx.translate(-this.radius * 3.4, 0); bolt(ctx, this.radius, this.color, this.isCrit ? 7 : 6); ctx.restore();
};

EnemyBullet.prototype.render = function (ctx) {
  const c = this.isDeflected ? INK.mint : this.color, r = this.radius;
  ctx.save();
  if (this.trail && !['basic', 'wave'].includes(this.type)) streak(ctx, [this, ...this.trail], r * 1.3, c, 0.5);
  ctx.translate(this.x, this.y); ctx.rotate(Math.atan2(this.vy, this.vx));
  glow(ctx, 0, 0, r * 3, c, 0.45);
  if (this.type === 'wave') { // a thin cutting edge with fading echoes
    for (let i = 2; i > 0; i--) ring(ctx, -i * 7, 0, r + 11 - i * 2, fade(c, 0.45 - i * 0.15), 1.2, -1 + i * 0.15, 1 - i * 0.15);
    crescent(ctx, r + 11, 5, 1.25, c); ring(ctx, 0, 0, r + 11, INK.bone, 1.6, -0.8, 0.8);
  } else if (this.type === 'seeker') missile(ctx, r * 0.62, c);
  else if (this.type === 'orb') { // a dark charge that cracks open before it splits
    const split = this.splitTimer > 0 ? 1 - this.splitTimer / 0.7 : 0;
    disc(ctx, 0, 0, r, '#04030a'); jagRing(ctx, 0, 0, r * (0.98 + split * 0.3), c, 2.4, 0.1 + split * 0.25); jagRing(ctx, 0, 0, r * (0.9 + split * 0.2), INK.bone, 1, 0.08 + split * 0.3);
    ring(ctx, 0, 0, r * 0.55, fade(c, 0.5), r * 0.3, -1.1, 1.1); // light bends round the front
  } else { ctx.translate(-r * 2.6, 0); bolt(ctx, r, c, 4.5); }
  ctx.restore();
};
