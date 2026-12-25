/* Every power, checked against the real game code: does it do what its card says? */
global.window = global.window || {};
const test = require('node:test'), assert = require('node:assert'), path = require('path');
const { boot } = require('./support/sim.js');
const DIR = path.join(__dirname, '../public/js');

function arena(...powers) {
  const { g, tick } = boot(DIR, 7), G = new g.__G(g.document.getElementById('c'));
  g.chronoGame = G;
  G.startNewGame('vanguard', 'endless');
  Object.assign(G, { enemies: [], bullets: [], pendingSpawns: 5, spawnTimer: -1e9 }); // empty arena, wave never ends
  G.player.x = 640; G.player.y = 360;
  const has = id => g.augmentManager.applyAugment(id, G.player);
  powers.forEach(has); G.updateAugmentHUD();
  const { Enemy, EnemyBullet } = g.__C;
  return { G, g, p: G.player, has,
    foe(x, y, hp = 1e6, type = 'hunter') { const e = new Enemy(x, y, type, 1); e.hp = e.maxHp = hp; e.shootTimer = -1e9; e.speed = 0; G.enemies.push(e); return e; },
    shot(x, y, angle = Math.PI, speed = 0) { const b = new EnemyBullet(x, y, angle, speed, '#f00', 10); G.bullets.push(b); return b; },
    run(s) { for (let i = 0; i < Math.round(s * 60); i++) { tick(1000 / 60); G.update(1 / 60); } },
    slash(x, y) { G.beginAim(); G.releaseAim(x, y); } };
}

test('Pulse: a shot aimed near an enemy hits it', () => {
  const t = arena(), e = t.foe(1000, 420); t.G.mouse.x = 1000; t.G.mouse.y = 360;
  t.G.firePrimaryWeapon(); t.run(1);
  assert.ok(e.hp < 1e6);
});
test('Slash: always fires on release, even when energy ran out while aiming', () => {
  const t = arena(), e = t.foe(760, 360); t.p.chronoEnergy = 22;
  t.G.beginAim(); t.run(3); assert.ok(t.p.chronoEnergy < 20);
  t.G.releaseAim(900, 360); assert.ok(e.hp < 1e6);
});
test('Slash: pausing mid-aim gives the energy back and ends slow time', () => {
  const t = arena(); t.p.chronoEnergy = 50; t.G.beginAim(); t.G.cancelAim();
  assert.strictEqual(t.p.chronoEnergy, 50); assert.strictEqual(t.p.isSlowMo, false);
});
test('Parry: sends shots back at the enemy, through its whole window', () => {
  const t = arena(), e = t.foe(900, 360); t.G.triggerParry(); t.run(0.12);
  const b = t.shot(700, 360); t.run(1 / 60);
  assert.ok(b.isDeflected && b.vx >= 0, 'late shot is reflected toward the enemy');
  b.vx = 600; t.run(0.6); assert.ok(e.hp < 1e6, 'and hits it');
});
test('EMP: clears shots and pushes enemies away', () => {
  const t = arena(), e = t.foe(740, 360); t.shot(600, 360);
  t.G.triggerEmp(); assert.strictEqual(t.G.bullets.length, 0);
  t.run(0.3); assert.ok(e.x > 760, `pushed to ${e.x}`);
});
test('Overdrive: slashes are free and kill at once', () => {
  const t = arena(); t.p.overdriveCharge = 100; t.G.triggerOverdrive();
  t.foe(900, 360, 80); t.p.chronoEnergy = 0;
  t.slash(1160, 360); assert.strictEqual(t.G.runKills, 1);
});

test('Wave powers: 1, 2 and 3 fire them, they recharge, and kills recharge them faster', () => {
  const t = arena('missile_swarm'), e = t.foe(900, 200);
  assert.strictEqual(t.G.firePower(1), false, 'empty slot does nothing');
  assert.strictEqual(t.G.firePower(0), true); assert.strictEqual(t.G.firePower(0), false, 'not while recharging');
  t.run(2); assert.ok(e.hp <= 1e6 - 8 * 60, 'every missile lands');
  const before = t.G.powerCooldowns.missile_swarm; t.G.hurtEnemy(t.foe(100, 100, 1), 5);
  assert.ok(t.G.powerCooldowns.missile_swarm < before);
  t.run(12); assert.strictEqual(t.G.firePower(0), true);
});
test('Black Hole pulls enemies in, eats shots and explodes', () => {
  const t = arena('black_hole'), e = t.foe(1050, 300); t.G.mouse.x = 900; t.G.mouse.y = 300; const b = t.shot(950, 300);
  t.G.firePower(0); t.run(1); assert.ok(Math.hypot(e.x - 900, e.y - 300) < 30); assert.ok(!t.G.bullets.includes(b));
  const hp = e.hp; t.run(2); assert.ok(e.hp < hp - 200);
});
test('Time Stop freezes enemies and shots for 3 seconds while you move', () => {
  const t = arena('time_stop'), e = t.foe(300, 360), b = t.shot(1000, 100, Math.PI, 300); e.speed = 200;
  t.G.firePower(0); t.G.keys.KeyD = true; const x = t.p.x; t.run(2.5);
  assert.deepStrictEqual([e.x, b.x], [300, 1000]); assert.ok(t.p.x > x + 50);
  t.run(1.2); assert.ok(b.x < 1000 && e.x !== 300, 'and lets go again');
});
test('Mega Laser melts everything in line', () => {
  const t = arena('mega_laser'), a = t.foe(800, 360), c = t.foe(1100, 360), off = t.foe(800, 650);
  t.G.mouse.x = 1200; t.G.mouse.y = 360; t.G.firePower(0); t.run(1.7);
  assert.ok(a.hp < 1e6 - 500 && c.hp < 1e6 - 500); assert.strictEqual(off.hp, 1e6);
});
test('Barrier: nothing hurts you and shots bounce back', () => {
  const t = arena('barrier'); t.foe(900, 360); t.foe(645, 360); t.G.firePower(0);
  const b = t.shot(760, 360, Math.PI, 300), body = t.p.hp + t.p.shield; t.run(1);
  assert.ok(b.isDeflected); assert.ok(t.p.hp + t.p.shield >= body);
});

test('Always-on powers do what their cards say', () => {
  let t = arena('quantum_echo'), e = t.foe(760, 360); t.slash(900, 360); let hp = e.hp; t.p.x = 200; t.run(0.8); assert.ok(e.hp < hp, 'Echo Slash');
  t = arena('tesla_arc'); t.foe(760, 360); e = t.foe(760, 520); t.slash(900, 360); assert.strictEqual(e.hp, 1e6 - 40, 'Chain Lightning, without a kill');
  t = arena('singularity_pulse'); e = t.foe(760, 480); t.slash(900, 360); assert.ok(e.hp < 1e6, 'Magnet Blade');
  t = arena('photon_ricochet'); t.p.x = 1150; e = t.foe(1130, 360); e.y = 360; const segs = t.p.calculateTrajectory(1500, 360, 1280, 720, 1); assert.ok(segs.segments ? segs.segments.length > 1 : segs.length > 1, 'Bounce Slash');
  t = arena('shatter_nova'); e = t.foe(760, 360); const other = t.shot(640, 460); const b = t.shot(690, 360); t.G.reflectShot(b); assert.ok(other.life <= 0 && e.hp < 1e6, 'Shatter Nova');
  t = arena('afterimage_trail'); t.slash(900, 360); t.foe(760, 360, 30); t.run(1.5); assert.strictEqual(t.G.runKills, 1, 'Burning Trail kills count');
  t = arena('emp_supercharge'); const plain = arena().p; assert.ok(t.p.empCost < plain.empCost && t.p.empRadius > plain.empRadius, 'EMP Overload');
  t = arena('chrono_rewind'); t.run(1); const x = t.p.x; t.G.keys.KeyD = true; t.run(1.5); t.p.hp = 1; t.p.shield = 0; t.p.invulnerableTimer = 0;
  assert.strictEqual(t.p.takeDamage(500), false); assert.ok(Math.abs(t.p.x - x) < 200 && t.p.hp === t.p.maxHp / 2, 'Second Life');
  t = arena('overdrive_surge'); t.G.addStylePoints(5000); t.run(0.1); assert.strictEqual(t.p.isOverdrive, true, 'Auto Overdrive starts by itself');
  const points = id => { const q = arena(...id); q.p.overdriveCharge = 100; q.G.triggerOverdrive(); const s = q.G.score; q.G.hurtEnemy(q.foe(100, 100, 1), 5); return q.G.score - s; };
  assert.ok(points(['overdrive_surge']) >= points([]) * 1.9, 'Auto Overdrive scores double');
});

test('Cards: the first reward is always a power to fire, and there are never more than three', () => {
  const { AugmentManager, AUGMENT_DEFINITIONS } = require('../public/js/upgrades.js'), active = c => c.active;
  for (let i = 0; i < 300; i++) {
    const m = new AugmentManager(), give = c => m.activeAugments.set(c.id, (m.activeAugments.get(c.id) || 0) + 1);
    assert.ok(m.getRandomCards(3).every(active));
    for (let w = 0; w < 25; w++) {
      const cards = m.getRandomCards(3), owned = AUGMENT_DEFINITIONS.filter(a => a.active && m.activeAugments.has(a.id)).length;
      assert.strictEqual(new Set(cards.map(c => c.id)).size, 3);
      if (owned < 3) assert.ok(cards.some(c => c.active && !m.activeAugments.has(c.id)), 'a new power is on offer until the slots are full');
      give(cards[Math.floor(Math.random() * 3)]);
    }
    assert.ok(AUGMENT_DEFINITIONS.filter(a => a.active && m.activeAugments.has(a.id)).length <= 3);
  }
});
test('Balance: slashing through shots costs energy, so it is no free shield', () => {
  const t = arena(); t.p.chronoEnergy = 28; const a = t.shot(720, 360), b = t.shot(800, 360);
  t.slash(900, 360); // 20 for the slash leaves 8: enough to catch one shot
  assert.strictEqual([a, b].filter(s => s.isDeflected).length, 1);
});
test('Training: every step can be finished, and targets come back if they are destroyed', () => {
  const t = arena(); t.G.startNewGame('vanguard', 'tutorial'); const G = t.G, foes = () => G.enemies.length;
  G.setupTutorialStep(5); t.run(0.2); G.triggerEmp(); assert.strictEqual(G.tutorialStepIdx, 6);
  assert.strictEqual(foes(), 2, 'the EMP leaves the Overdrive targets alone');
  t.run(0.5); G.enemies = []; t.run(0.1); assert.strictEqual(foes(), 2, 'targets come back');
  G.triggerOverdrive(); const e = G.enemies[1]; G.beginAim(); G.releaseAim(e.x, e.y); assert.strictEqual(G.tutorialStepIdx, 7);
  t.run(0.5); if (G.state !== 'UPGRADE_SELECT') G.addXp(6); assert.strictEqual(G.state, 'UPGRADE_SELECT');
});
