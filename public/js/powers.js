/* =========================================================
   CHRONO SURGE - WAVE POWERS
   Powers won after a wave that the player fires with 1, 2 and 3 (or by
   clicking or tapping them). Their cards live in upgrades.js; this file
   makes them work, draws them and shows them in the display.
   ========================================================= */

const POWER_KILL_REFUND = 0.25; // seconds taken off every cooldown per kill

const ico = d => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const POWER_ICONS = {
  missile_swarm: '<path d="M4 20 14 10M14 10l1-5 5-1-1 5-5 1zM4 12l5-5M12 20l5-5"/>',
  black_hole: '<circle cx="12" cy="12" r="3"/><path d="M12 5a7 7 0 0 1 7 7M12 19a7 7 0 0 1-7-7M12 1.5a10.5 10.5 0 0 1 9 5M12 22.5a10.5 10.5 0 0 1-9-5"/>',
  time_stop: '<circle cx="12" cy="12" r="9"/><path d="M9.5 8v8M14.5 8v8"/>',
  mega_laser: '<path d="M2 12h20M6 8h12M6 16h12M20 5v14"/>',
  barrier: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>',
  quantum_echo: '<path d="M4 18 14 8M10 20 20 10M14 8h-4M14 8v4M20 10h-4M20 10v4"/>',
  tesla_arc: '<path d="M13 2 5 14h6l-1 8 8-12h-6z"/>',
  singularity_pulse: '<circle cx="12" cy="12" r="2.5"/><path d="M3 5l5 4M21 5l-5 4M3 19l5-4M21 19l-5-4"/>',
  photon_ricochet: '<path d="M3 4v16M3 8l9 5-6 7M12 13l9-6M17 6l4 1-1 4"/>',
  chrono_matrix: '<path d="M6 3h12M6 21h12M7 3c0 5 10 13 10 18M17 3c0 5-10 13-10 18"/>',
  temporal_efficiency: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M10 2h4"/>',
  feedback_loop: '<path d="M4 12a8 8 0 0 1 14-5l2 2M20 4v5h-5M20 12a8 8 0 0 1-14 5l-2-2M4 20v-5h5"/>',
  glass_cannon: '<path d="M12 2l8 8-8 12L4 10zM4 10h16M12 2v20"/>',
  afterimage_trail: '<path d="M3 17c4 0 5-10 9-10s5 10 9 10M3 12c3 0 4-6 7-7M14 5c3 1 4 7 7 7"/>',
  shatter_nova: '<path d="M12 2l2 7 7-3-5 6 5 6-7-3-2 7-2-7-7 3 5-6-5-6 7 3z"/>',
  blade_overclock: '<path d="M20 4 8 16M20 4h-5L6 13l5 5 9-9zM8 16l-4 4"/>',
  nanite_aegis: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM12 8v8M8 12h8"/>',
  overdrive_surge: '<path d="M3 18h18M4 15 3 7l5 4 4-7 4 7 5-4-1 8z"/>',
  emp_supercharge: '<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="6.5"/><circle cx="12" cy="12" r="10"/>',
  chrono_rewind: '<path d="M4 12a8 8 0 1 0 3-6L4 9M4 4v5h5M12 8v5l3 2"/>'
};
for (const k in POWER_ICONS) POWER_ICONS[k] = ico(POWER_ICONS[k]);

/* What each power does when fired. `tier` starts at 1. */
const POWER_ACTIONS = {
  missile_swarm(game, tier) {
    const p = game.player, count = 5 + tier * 3, base = game.powerAimAngle();
    for (let i = 0; i < count; i++) {
      const a = base + (i / (count - 1) - 0.5) * 2.6;
      game.powerFx.missiles.push({ x: p.x, y: p.y, angle: a, life: 3, damage: 60 + tier * 10, trail: [] });
    }
    window.chronoAudio.playDashSlice();
  },
  black_hole(game, tier) {
    const at = game.powerAimPoint();
    game.powerFx.hole = { x: at.x, y: at.y, time: 2.4, total: 2.4, reach: 230 + tier * 40, tier };
    window.chronoAudio.playEmpBlast();
  },
  time_stop(game, tier) {
    game.powerFx.stop = game.powerFx.stopTotal = 2.5 + tier * 0.75;
    window.particles.addShockwave(game.player.x, game.player.y, 700, '#9fd8ff', 40);
    window.chronoAudio.playOverdriveActivate();
  },
  mega_laser(game, tier) {
    game.powerFx.laser = { time: 1.6, dps: 380 + tier * 170, angle: game.powerAimAngle(), width: 20 + tier * 4 };
    window.particles.addTrauma(0.4);
    window.chronoAudio.playOverdriveDetonation(3);
  },
  barrier(game, tier) {
    game.powerFx.barrier = game.powerFx.barrierTotal = 2.5 + tier * 0.75;
    window.particles.addShockwave(game.player.x, game.player.y, 140, '#3dffa2', 25);
    window.chronoAudio.playDeflect();
  }
};

Object.assign(ChronoGame.prototype, {
  resetPowers() {
    this.powerFx = { missiles: [], hole: null, laser: null, stop: 0, stopTotal: 1, barrier: 0, barrierTotal: 1 };
    this.powerCooldowns = {};
    this.announce = null;
  },

  /* The powers in slots 1 to 3, in the order they were won */
  powerSlots() {
    const slots = [];
    window.augmentManager.activeAugments.forEach((tier, id) => {
      const def = AUGMENT_DEFINITIONS.find(a => a.id === id);
      if (def?.active) slots.push({ def, tier: Math.min(tier, def.maxTier) });
    });
    return slots;
  },

  nearestEnemy(x, y, range = Infinity) {
    let best = null, bestD = range;
    for (const e of this.enemies) { const d = dist(x, y, e.x, e.y); if (!e.isDead && d < bestD) { best = e; bestD = d; } }
    return best;
  },
  /* Mouse players aim with the mouse. On touch screens powers aim at the nearest enemy. */
  powerAimPoint() {
    const p = this.player, touch = document.body.classList.contains('touch-ui');
    const e = touch ? this.nearestEnemy(p.x, p.y) : null, at = touch ? (e || { x: p.x + 160, y: p.y }) : this.mouse;
    return { x: Math.max(30, Math.min(this.width - 30, at.x)), y: Math.max(30, Math.min(this.height - 30, at.y)) };
  },
  powerAimAngle() { const at = this.powerAimPoint(); return Math.atan2(at.y - this.player.y, at.x - this.player.x); },

  powerHint(key, tag = '') { return document.body.classList.contains('touch-ui') ? 'Tap to fire' : `Press ${tag ? `<${tag}>${key}</${tag}>` : key} to fire`; },

  /* Every power deals damage through here, so its kills always count */
  hurtEnemy(e, damage, angle = 0) {
    if (e.isDead) return false;
    if (!e.takeDamage(damage, angle)) return false;
    this.handleEnemyKill(e, angle);
    return true;
  },

  firePower(slot) {
    if (this.state !== 'PLAYING' || !this.player) return false;
    const power = this.powerSlots()[slot];
    if (!power) return false;
    const { def, tier } = power;
    if (this.powerCooldowns[def.id] > 0) { this.powerBar?.children[slot]?.animate?.([{ transform: 'translateX(-4px)' }, { transform: 'translateX(4px)' }, { transform: 'none' }], 160); return false; }
    POWER_ACTIONS[def.id](this, tier);
    this.powerCooldowns[def.id] = def.cooldown;
    this.addStylePoints(80);
    window.particles.addFloatingText(this.player.x, this.player.y - 40, def.name.toUpperCase(), def.color, 20, true);
    return true;
  },

  readyAllPowers() { this.powerCooldowns = {}; },

  updatePowers(dt) {
    const fx = this.powerFx, p = this.player;
    for (const id in this.powerCooldowns) {
      const before = this.powerCooldowns[id];
      this.powerCooldowns[id] = Math.max(0, before - dt);
      if (before > 0 && this.powerCooldowns[id] === 0) window.chronoAudio.playComboChord(3);
    }

    fx.stop = Math.max(0, fx.stop - dt);
    fx.barrier = Math.max(0, fx.barrier - dt);
    p.isProtected = fx.stop > 0 || fx.barrier > 0;
    if (p.isProtected) p.invulnerableTimer = Math.max(p.invulnerableTimer, 0.12);
    if (fx.stop > 0) for (const e of this.enemies) if (!e.isDummy) { e.stunTimer = Math.max(e.stunTimer, 0.1); e.vx = e.vy = 0; }
    if (fx.barrier > 0) for (const b of this.bullets) if (!b.isDeflected && dist(b.x, b.y, p.x, p.y) < 78 + b.radius) this.reflectShot(b);

    for (const m of fx.missiles) {
      m.life -= dt;
      const target = this.nearestEnemy(m.x, m.y);
      if (target && m.life < 2.85) {
        const want = Math.atan2(target.y - m.y, target.x - m.x), turn = Math.atan2(Math.sin(want - m.angle), Math.cos(want - m.angle));
        m.angle += Math.max(-9 * dt, Math.min(9 * dt, turn));
      }
      m.trail.unshift({ x: m.x, y: m.y }); if (m.trail.length > 8) m.trail.pop();
      m.x += Math.cos(m.angle) * 640 * dt; m.y += Math.sin(m.angle) * 640 * dt;
      if (target && dist(m.x, m.y, target.x, target.y) < target.radius + 12) {
        m.life = 0;
        window.particles.addShockwave(m.x, m.y, 46, '#ff9a3d', 12);
        this.hurtEnemy(target, m.damage, m.angle);
      }
    }
    fx.missiles = fx.missiles.filter(m => m.life > 0);

    if (fx.hole) {
      const h = fx.hole; h.time -= dt;
      for (const e of this.enemies) {
        const d = dist(e.x, e.y, h.x, h.y);
        if (e.isDead || e.isBoss || d > h.reach) continue;
        e.stunTimer = Math.max(e.stunTimer, 0.1);
        const step = Math.min(d, 420 * dt) / (d || 1);
        e.x += (h.x - e.x) * step; e.y += (h.y - e.y) * step; e.vx = e.vy = 0;
        this.hurtEnemy(e, 25 * h.tier * dt);
      }
      for (const b of this.bullets) {
        const d = dist(b.x, b.y, h.x, h.y);
        if (b.isDeflected || d > h.reach) continue;
        if (d < 30) { b.life = 0; continue; }
        b.x += (h.x - b.x) / d * 520 * dt; b.y += (h.y - b.y) / d * 520 * dt;
      }
      if (h.time <= 0) {
        const before = this.runKills;
        for (const e of this.enemies) if (dist(e.x, e.y, h.x, h.y) < 170 + e.radius) this.hurtEnemy(e, 170 + 70 * h.tier, Math.atan2(e.y - h.y, e.x - h.x));
        this.rewardMultiKill(this.runKills - before);
        window.particles.addShockwave(h.x, h.y, 260, '#d79bff', 28); window.particles.emitSparks(h.x, h.y, 40, '#d79bff', 2.6);
        window.particles.addTrauma(0.6); window.chronoAudio.playOverdriveDetonation(2);
        fx.hole = null;
      }
    }

    if (fx.laser) {
      const l = fx.laser; l.time -= dt; l.angle = this.powerAimAngle();
      const x2 = p.x + Math.cos(l.angle) * 1800, y2 = p.y + Math.sin(l.angle) * 1800;
      for (const e of this.enemies) if (!e.isDead && distToSegment(e.x, e.y, p.x, p.y, x2, y2) < e.radius + l.width) this.hurtEnemy(e, l.dps * dt, l.angle);
      for (const b of this.bullets) if (!b.isDeflected && distToSegment(b.x, b.y, p.x, p.y, x2, y2) < b.radius + l.width) b.life = 0;
      if (l.time <= 0) fx.laser = null;
    }
  },

  /* ---------------- display ---------------- */
  /* Rebuilt only when the player wins something; updatePowerBar() runs every frame. */
  buildPowerDisplay() {
    this.powerBar = this.powerBar || document.getElementById('power-bar');
    const slots = this.powerSlots();
    this.powerBar.innerHTML = '';
    for (let i = 0; i < 3; i++) {
      const s = slots[i], el = document.createElement('button');
      el.className = `power-slot${s ? '' : ' empty'}`;
      if (s) {
        el.style.setProperty('--tone', s.def.color);
        el.setAttribute('aria-label', `${s.def.name}. ${s.def.desc}`);
        el.innerHTML = `<i class="power-sweep"></i><kbd>${i + 1}</kbd>${POWER_ICONS[s.def.id]}<b>${s.def.name}</b><span class="power-wait"></span>`;
        el.addEventListener('pointerdown', e => { e.preventDefault(); this.firePower(i); });
      } else {
        el.disabled = true;
        el.innerHTML = `<kbd>${i + 1}</kbd><b>${i === slots.length ? 'Clear a wave' : ''}</b>`;
      }
      this.powerBar.appendChild(el);
    }

    const all = [];
    window.augmentManager.activeAugments.forEach((tier, id) => { const def = AUGMENT_DEFINITIONS.find(a => a.id === id); if (def) all.push({ def, tier: Math.min(tier, def.maxTier) }); });
    this.augmentsList.innerHTML = all.filter(a => !a.def.active).map(({ def, tier }) =>
      `<div class="hud-aug-item" data-aug="${def.id}"><span>${def.name}${tier > 1 ? ` ${tier}` : ''}</span>${POWER_ICONS[def.id]}</div>`).join('');
    const list = document.getElementById('pause-powers');
    if (list) list.innerHTML = all.length
      ? `<h3>Your powers</h3>${all.map(({ def, tier }) => `<div class="pause-power" style="--tone:${def.color || 'var(--mint)'}">${POWER_ICONS[def.id]}<div><b>${def.name}</b> <span>${def.active ? this.powerHint(slots.findIndex(s => s.def === def) + 1) : 'Always on'}${def.maxTier > 1 ? `, tier ${tier} of ${def.maxTier}` : ''}</span><p>${def.desc}</p></div></div>`).join('')}`
      : '<h3>Your powers</h3><p>Clear a wave to win your first power.</p>';
  },

  updatePowerBar() {
    // On touch screens the powers sit with the other thumb buttons
    const touch = document.body.classList.contains('touch-ui'), home = document.getElementById(touch ? 'touch-controls' : 'power-home');
    if (this.powerBar && home && this.powerBar.parentElement !== home) home.appendChild(this.powerBar);
    this.powerSlots().forEach(({ def }, i) => {
      const el = this.powerBar?.children[i]; if (!el) return;
      const left = this.powerCooldowns[def.id] || 0;
      if (el.classList.contains('ready') !== (left <= 0)) el.classList.toggle('ready', left <= 0);
      el.style.setProperty('--left', `${(left / def.cooldown) * 100}%`);
      const wait = el.querySelector('.power-wait'), text = left > 0 ? String(Math.ceil(left)) : '';
      if (wait && wait.textContent !== text) wait.textContent = text;
    });
  },

  /* Lights up an always-on power in the list the moment it does something */
  flashAugment(id) {
    const el = this.augmentsList?.querySelector(`[data-aug="${id}"]`);
    if (el && el.animate) el.animate([{ color: '#ffd23e', transform: 'scale(1.12)' }, { color: '#fff', transform: 'none' }], 450);
  },

  renderPowers(ctx) {
    const fx = this.powerFx, p = this.player, now = performance.now(); if (!p || !fx) return;
    if (fx.stop > 0) {
      ctx.fillStyle = 'rgba(120,200,255,.13)'; ctx.fillRect(-18, -18, this.width + 36, this.height + 36);
      for (const e of this.enemies) { ctx.setLineDash([5, 6]); ring(ctx, e.x, e.y, e.radius * 1.5, '#9fd8ff', 2); ctx.setLineDash([]); }
      ring(ctx, p.x, p.y, 58, '#9fd8ff', 4, -Math.PI / 2, -Math.PI / 2 + TAU * fx.stop / fx.stopTotal);
    }
    if (fx.hole) {
      const h = fx.hole, grow = Math.min(1, (h.total - h.time) * 5), r = 30 * grow + Math.sin(now * 0.02) * 2;
      glow(ctx, h.x, h.y, h.reach * 0.75 * grow, INK.violet, 0.55);
      ctx.save(); ctx.translate(h.x, h.y); ctx.rotate(-spinAt(0.006)); ctx.lineCap = 'round';
      for (let i = 0; i < 3; i++) for (let k = 0; k < 4; k++) { const q = (r + 18 + i * h.reach * 0.22) * grow, a = k * TAU / 4 + i * 0.5; ring(ctx, 0, 0, q, fade('#d79bff', 0.8 - i * 0.25), 5 - i, a, a + 0.95); }
      ctx.restore();
      disc(ctx, h.x, h.y, r, '#020106'); ring(ctx, h.x, h.y, r, INK.bone, 3);
      ring(ctx, h.x, h.y, 170, fade('#d79bff', 0.3), 1.5); // how far the final blast reaches
    }
    if (fx.laser) {
      const l = fx.laser, w = l.width * Math.min(1, l.time * 5) * (0.92 + Math.sin(now * 0.05) * 0.08), x2 = p.x + Math.cos(l.angle) * 1800, y2 = p.y + Math.sin(l.angle) * 1800;
      ctx.save(); ctx.lineCap = 'round'; ctx.globalCompositeOperation = 'lighter';
      line(ctx, p.x, p.y, x2, y2, fade(INK.hot, 0.45), w * 2); line(ctx, p.x, p.y, x2, y2, INK.hot, w * 1.2); ctx.restore();
      line(ctx, p.x, p.y, x2, y2, INK.bone, w * 0.6); glow(ctx, p.x, p.y, 70, INK.hot, 0.9);
    }
    for (const m of fx.missiles) {
      const tail = m.trail[m.trail.length - 1] || m;
      ctx.lineCap = 'round'; line(ctx, tail.x, tail.y, m.x, m.y, fade('#ff9a3d', 0.7), 5);
      ctx.save(); ctx.translate(m.x, m.y); ctx.rotate(m.angle); glow(ctx, 0, 0, 22, '#ff9a3d', 0.8); hull(ctx, [[1.6, 0], [-0.8, 0.7], [-0.4, 0]], 7, '#ff9a3d', 0.1, 0); ctx.restore();
    }
    if (fx.barrier > 0) {
      const fading = fx.barrier < 0.8 && Math.floor(now / 90) % 2;
      disc(ctx, p.x, p.y, 70, fade(INK.green, fading ? 0.06 : 0.16)); ring(ctx, p.x, p.y, 70, fade(INK.green, fading ? 0.4 : 1), 3);
      ring(ctx, p.x, p.y, 77, INK.bone, 2, -Math.PI / 2, -Math.PI / 2 + TAU * fx.barrier / fx.barrierTotal);
    }
  }
});
