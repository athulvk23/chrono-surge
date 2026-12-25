/* Headless, seeded run of the real game code. Prints a hash of the gameplay state so two
   versions of the game can be compared frame by frame. Drawing is never called.
   Usage: node tests/support/sim.js <old public/js> <new public/js> */
const fs = require('fs'), path = require('path'), vm = require('vm'), crypto = require('crypto');

function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

function boot(dir, seed) {
  const el = () => {
    const e = { style: { setProperty() {} }, dataset: {}, children: [], classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
      textContent: '', innerHTML: '', className: '', setAttribute() {}, addEventListener() {}, focus() {}, querySelector: () => el(), querySelectorAll: () => [],
      appendChild(c) { e.children.push(c); c.parentElement = e; }, getContext: () => ({ setTransform() {}, clearRect() {} }) };
    e.parentElement = { classList: e.classList, style: e.style }; return e;
  };
  const els = {}; let clock = 0; const math = Object.create(Math); const store = {};
  for (const k of Object.getOwnPropertyNames(Math)) math[k] = Math[k];
  math.random = mulberry(seed);
  const quiet = new Proxy({}, { get: (t, k) => k === 'getBassEnergy' ? () => 0 : () => {} });
  const g = { console: { log() {}, warn() {}, error: console.error }, Math: math, Date, JSON, setTimeout() {}, clearTimeout() {}, setInterval() {}, requestAnimationFrame() {},
    performance: { now: () => clock }, navigator: { maxTouchPoints: 0 }, localStorage: { getItem: k => store[k] ?? null, setItem(k, v) { store[k] = String(v); } },
    document: { getElementById: id => els[id] || (els[id] = el()), createElement: el, querySelectorAll: () => [], querySelector: () => null, body: el() },
    innerWidth: 1280, innerHeight: 720, devicePixelRatio: 1, addEventListener() {} };
  g.window = g; g.gauge = () => ''; vm.createContext(g);
  for (const f of ['difficulty', 'particles', 'upgrades', 'entities', 'game', 'powers']) if (fs.existsSync(path.join(dir, f + '.js'))) vm.runInContext(fs.readFileSync(path.join(dir, f + '.js'), 'utf8'), g, { filename: f });
  g.chronoAudio = quiet; vm.runInContext('window.__G = ChronoGame; window.__C = { Enemy, EnemyBullet };', g);
  return { g, tick(ms) { clock += ms; } };
}

const n = v => typeof v === 'number' ? (Number.isFinite(v) ? +v.toFixed(6) : String(v)) : v;
const pick = (o, ks) => ks.map(k => n(o[k]));
function snapshot(G) {
  const p = G.player;
  return JSON.stringify([G.state, G.wave, G.score, G.combo, G.runKills, G.runDeflects, G.runSlices, n(G.stylePoints), G.styleRank, n(G.xp), G.level, n(G.timeScale), n(G.survivalTime), G.pendingSpawns,
    p && pick(p, ['x', 'y', 'vx', 'vy', 'hp', 'shield', 'chronoEnergy', 'overdriveCharge', 'isOverdrive', 'isDashing', 'parryState', 'parryTimer', 'invulnerableTimer', 'fireCooldown', 'sliceDamage']),
    G.enemies.map(e => pick(e, ['type', 'x', 'y', 'vx', 'vy', 'hp', 'radius', 'speed', 'stunTimer', 'isElite', 'attackPhase'])),
    G.bullets.map(b => pick(b, ['type', 'x', 'y', 'vx', 'vy', 'radius', 'damage', 'life', 'isDeflected'])),
    G.playerProjectiles.map(b => pick(b, ['x', 'y', 'damage', 'radius', 'life'])), G.orbs.map(o => pick(o, ['type', 'x', 'y', 'life'])),
    G.hazards.map(h => pick(h, ['type', 'x', 'y', 'radius', 'angle', 'active', 'warning', 'cooldown'])), G.arenaAttacks.map(a => pick(a, ['type', 'radius', 'angle', 'timer', 'phase']))]);
}

function run(dir, { seed, core, wave, frames = 3600, augment }) {
  const { g, tick } = boot(dir, seed); const G = new g.__G(g.document.getElementById('c'));
  G.startNewGame(core, 'endless'); if (wave > 1) { G.wave = wave; G.enemies = []; G.spawnWaveGroup(); }
  if (augment) for (const a of augment) g.augmentManager.applyAugment(a, G.player);
  const input = mulberry(seed ^ 0x5bd1e995), hash = crypto.createHash('sha256'), marks = []; const seen = { kills: 0, deflects: 0, slices: 0, waves: 0, types: new Set(), hazards: new Set() };
  for (let f = 0; f < frames; f++) {
    tick(1000 / 60);
    if (G.state === 'UPGRADE_SELECT') { const c = g.document.getElementById('cards-container').children; c.length > 3 && c.splice(0, c.length - 3); if (c.length) c[0].onclick(); c.length = 0; }
    if (G.state === 'PLAYING') {
      if (f % 20 === 0) for (const k of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyE']) G.keys[k] = input() < 0.45;
      const t = G.enemies[0]; if (t) { G.mouse.x = t.x; G.mouse.y = t.y; }
      const beat = f % 90;
      if (beat === 10 && G.player.chronoEnergy > 5) G.player.isSlowMo = true;
      if (beat === 24 && G.player.isSlowMo) { G.player.isSlowMo = false; G.executeHyperSlash(G.mouse.x, G.mouse.y); }
      if (beat === 50 || beat === 75) G.triggerParry();
      if (f % 400 === 333) G.triggerEmp(); if (f % 150 === 149) G.triggerOverdrive();
      if (G.player.hp < 40) G.player.hp = G.player.maxHp; // keep the run alive so more of the game is covered
    }
    G.update(1 / 60);
    G.enemies.forEach(e => seen.types.add(e.type + (e.isBoss ? e.attackPhase : ''))); G.hazards.concat(G.arenaAttacks).forEach(h => seen.hazards.add(h.type));
    hash.update(snapshot(G)); if (f % 300 === 299) marks.push(hash.copy().digest('hex').slice(0, 12));
  }
  return { digest: hash.digest('hex'), marks, wave: G.wave, score: G.score, kills: G.runKills, deflects: G.runDeflects, slices: G.runSlices, types: [...seen.types].sort(), hazards: [...seen.hazards].sort() };
}

const SCENARIOS = [];
for (const [i, wave] of [1, 6, 9, 10, 13, 15, 20, 25, 30, 35, 41, 50, 33, 42].entries()) SCENARIOS.push({ name: `wave ${wave}`, seed: 1000 + i, wave, core: ['vanguard', 'reaper', 'valkyrie'][i % 3], augment: i % 2 ? ['photon_ricochet', 'tesla_arc', 'singularity_pulse'] : null });
module.exports = { boot, run, SCENARIOS };
if (require.main === module) {
  // Four workers share the scenarios; each prints its own lines.
  const [a, b, part] = process.argv.slice(2), WORKERS = 4;
  if (part === undefined) {
    let failed = 0, running = WORKERS;
    for (let i = 0; i < WORKERS; i++) require('child_process').fork(__filename, [a, b, i]).on('exit', code => {
      if (code !== 0) failed++;
      if (--running === 0) { console.log(failed ? 'NOT identical (or a worker crashed)' : `All ${SCENARIOS.length} scenarios identical, frame by frame`); process.exit(failed ? 1 : 0); }
    });
  } else {
    let bad = 0;
    SCENARIOS.filter((_, i) => i % WORKERS === +part).forEach(s => {
      const x = run(path.resolve(a), s), y = run(path.resolve(b), s), same = x.digest === y.digest; if (!same) bad++;
      const at = x.marks.findIndex((m, i) => m !== y.marks[i]);
      console.log(`${same ? 'SAME     ' : 'DIFFERENT'} ${s.name.padEnd(8)} score ${x.score} | ${x.types.join(' ')} | ${x.hazards.join(' ') || 'no hazards'}${same ? '' : ` | first differs before frame ${(at + 1) * 300}`}`);
    });
    process.exit(bad ? 1 : 0);
  }
}
