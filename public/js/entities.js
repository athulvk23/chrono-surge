/* =========================================================
   CHRONO SURGE: BEGINNING - ENTITIES, SKINS & COMBAT SYSTEM
   ========================================================= */

if (typeof window === 'undefined') {
  global.window = global;
  global.window.chronoAudio = { playPlayerHit() {}, playDeflect() {}, playEnemyShatter() {}, setTimeDilation() {} };
  global.window.particles = { addTrauma() {}, emitSparks() {}, addShockwave() {}, addFloatingText() {}, setChronoActive() {} };
}

function dist(x1, y1, x2, y2) {
  return Math.hypot(x2 - x1, y2 - y1);
}

function distToSegment(px, py, x1, y1, x2, y2) {
  const l2 = (x2 - x1) ** 2 + (y2 - y1) ** 2;
  if (l2 === 0) return dist(px, py, x1, y1);
  let t = ((px - x1) * (x2 - x1) + (py - y1) * (y2 - y1)) / l2;
  t = Math.max(0, Math.min(1, t));
  return dist(px, py, x1 + t * (x2 - x1), y1 + t * (y2 - y1));
}

// --- PLAYER VESSEL ---
class PlayerVessel {
  constructor(x, y, coreType = 'vanguard', customSkills = null) {
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.radius = 16;
    this.angle = 0;
    this.coreType = coreType;

    const skills = customSkills || (typeof window !== 'undefined' && window.progression?.profile?.skillTree) || {};
    const chronoRank = skills.chrono_mastery || 0;
    const offRank = skills.offensive_systems || 0;
    const defRank = skills.defensive_systems || 0;
    const mobRank = skills.mobility_thrusters || 0;
    const empRank = skills.energy_efficiency || 0;
    const odRank = skills.overdrive_catalyst || 0;

    // Core statistics + Permanent Skill Tree bonuses (Phase 2 & 4 calibrated)
    this.maxHp = 100 + defRank * 10;
    this.hp = this.maxHp;
    this.maxShield = Math.round(70 * (1 + defRank * 0.08));
    this.shield = this.maxShield;
    this.shieldRechargeRate = 11 * (1 + defRank * 0.12);
    this.baseShieldRegenRate = this.shieldRechargeRate;
    this.shieldRechargeDelay = Math.max(1.5, 2.8 * Math.pow(0.92, defRank));
    this.shieldRechargeTimer = 0;

    this.maxChronoEnergy = Math.round(100 * (1 + chronoRank * 0.08));
    this.chronoEnergy = this.maxChronoEnergy;
    this.chronoDrainRate = 25 * Math.pow(0.95, chronoRank); // 25 energy/sec default, -5% per rank
    this.chronoRechargeRate = 8 * (1 + chronoRank * 0.10);  // 8 energy/sec default, +10% per rank
    this.baseChronoRechargeRate = this.chronoRechargeRate;
    this.energyRegenDelay = Math.max(0.6, 1.0 - chronoRank * 0.06);
    this.energyRegenTimer = 0;

    // Ability Energy Costs
    this.hyperSlashCost = 20;                               // 20 energy
    this.empCost = Math.max(22, 35 - empRank * 2.5);        // 35 energy, -2.5 per rank
    this.parryCost = 15;                                    // 15 energy on successful reflection
    this.parrySkillBonus = 5;                               // 5 energy refund on success (Net: 10)

    // Skill-Based Parry Timing State Machine (Phase 3)
    this.parryWindow = 0.18;                                // 180ms active window
    this.parryRecovery = 0.30;                              // 300ms recovery window
    this.minParryInterval = 0.45;                           // 450ms minimum activation interval
    this.parryState = 'IDLE';                               // 'IDLE', 'ACTIVE', 'RECOVERY'
    this.parryTimer = 0;
    this.lastParryTimestamp = -10000;
    this.parryRadius = 75;

    this.maxEmp = 100;
    this.empCharge = 100;
    this.empRadius = 230 * (1 + empRank * 0.05);
    this.empRechargeRate = 12 * (1 + empRank * 0.10);
    this.baseEmpRechargeRate = this.empRechargeRate;

    // Chrono Overdrive Ultimate
    this.maxOverdrive = 100;
    this.overdriveCharge = 0;
    this.overdriveGainMult = 1 + odRank * 0.08;
    this.isOverdrive = false;
    this.overdriveTimer = 0;
    this.overdriveDuration = 4.5 + odRank * 0.3;

    // Movement, Primary Pulse & Dash physics
    this.baseSpeed = 320 * (1 + mobRank * 0.03);
    this.sliceWidth = 28;
    this.sliceDamage = 130 * (1 + offRank * 0.05);
    this.baseSliceDamage = this.sliceDamage;
    this.primaryDamage = 36 * (1 + offRank * 0.05);
    this.critChance = Math.min(0.25, 0.06 + offRank * 0.02);
    this.dashRangeMultiplier = 1.0 + mobRank * 0.04;

    // Primary weapon pulse cooldown
    this.fireCooldown = 0;
    this.fireRate = 0.22; // shots per sec interval

    // Core Type custom adjustments
    if (coreType === 'reaper') {
      this.maxHp = Math.round(this.maxHp * 0.8);
      this.hp = this.maxHp;
      this.maxShield = Math.round(this.maxShield * 0.75);
      this.shield = this.maxShield;
      this.dashRangeMultiplier *= 1.4;
      this.sliceWidth = 36;
      this.sliceDamage *= 1.32;
      this.baseSliceDamage = this.sliceDamage;
    } else if (coreType === 'valkyrie') {
      this.empRechargeRate *= 1.35;
      this.baseEmpRechargeRate = this.empRechargeRate;
      this.empRadius *= 1.22;
      this.fireRate = 0.17;
    }

    // Active state flags
    this.isSlowMo = false;
    this.isDashing = false;
    this.dashSegments = [];
    this.dashSegmentIdx = 0;
    this.dashT = 0;
    this.dashSpeed = 3800;

    // Trail history
    this.trail = [];
    this.maxTrail = 16;

    // Augment perks container
    this.augments = {};

    // Invulnerability
    this.invulnerableTimer = 0;
  }

  update(dt, keys = {}, width = 1200, height = 800, joyMoveX = 0, joyMoveY = 0) {
    if (this.invulnerableTimer > 0) {
      this.invulnerableTimer -= dt;
    }
    if (this.fireCooldown > 0) {
      this.fireCooldown -= dt;
    }

    if (this.shieldRechargeTimer > 0) {
      this.shieldRechargeTimer -= dt;
    } else if (this.shield < this.maxShield && !this.isDashing) {
      this.shield = Math.min(this.maxShield, this.shield + this.shieldRechargeRate * dt);
    }

    // Dash execution (Relativistic speed cut)
    if (this.isDashing) {
      if (this.dashSegments.length > 0) {
        const seg = this.dashSegments[this.dashSegmentIdx];
        const segDist = dist(seg.x1, seg.y1, seg.x2, seg.y2);
        const segDuration = Math.max(0.04, segDist / this.dashSpeed);

        this.dashT += dt / segDuration;
        if (this.dashT >= 1.0) {
          this.x = seg.x2;
          this.y = seg.y2;
          this.dashSegmentIdx++;
          this.dashT = 0;

          if (this.dashSegmentIdx >= this.dashSegments.length) {
            this.isDashing = false;
            this.dashSegments = [];
          }
        } else {
          this.x = seg.x1 + (seg.x2 - seg.x1) * this.dashT;
          this.y = seg.y1 + (seg.y2 - seg.y1) * this.dashT;
        }
      } else {
        this.isDashing = false;
      }
      return false;
    }

    // Custom keybindings + Arrow keys + Mobile virtual joystick
    const binds = window.progression?.profile?.settings?.keyBindings || {
      up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD'
    };

    let moveX = joyMoveX;
    let moveY = joyMoveY;
    if (keys[binds.up] || keys['KeyW'] || keys['ArrowUp']) moveY -= 1;
    if (keys[binds.down] || keys['KeyS'] || keys['ArrowDown']) moveY += 1;
    if (keys[binds.left] || keys['KeyA'] || keys['ArrowLeft']) moveX -= 1;
    if (keys[binds.right] || keys['KeyD'] || keys['ArrowRight']) moveX += 1;

    const mag = Math.hypot(moveX, moveY);
    if (mag > 1) {
      moveX /= mag;
      moveY /= mag;
    }

    const accel = this.baseSpeed * 4.5;
    this.vx += moveX * accel * dt;
    this.vy += moveY * accel * dt;

    this.vx *= Math.pow(0.85, dt * 60);
    this.vy *= Math.pow(0.85, dt * 60);

    this.x += this.vx * dt;
    this.y += this.vy * dt;

    const pad = this.radius + 8;
    this.x = Math.max(pad, Math.min(width - pad, this.x));
    this.y = Math.max(pad, Math.min(height - pad, this.y));

    this.trail.unshift({ x: this.x, y: this.y });
    if (this.trail.length > this.maxTrail) this.trail.pop();

    // Chrono Energy & Stasis Dynamics (Phase 2)
    if (this.isSlowMo) {
      this.chronoEnergy = Math.max(0, this.chronoEnergy - this.chronoDrainRate * dt);
      this.energyRegenTimer = this.energyRegenDelay;
      if (this.chronoEnergy <= 0) {
        this.chronoEnergy = 0;
        this.isSlowMo = false;
        if (window.chronoAudio) window.chronoAudio.setTimeDilation(false);
        if (window.particles) window.particles.setChronoActive(false);
      }
    } else if (this.energyRegenTimer > 0) {
      this.energyRegenTimer -= dt;
    } else {
      this.chronoEnergy = Math.min(this.maxChronoEnergy, this.chronoEnergy + this.chronoRechargeRate * dt);
    }

    // Skill-based Parry Timing Window State Machine (Phase 3)
    if (this.parryState === 'ACTIVE') {
      this.parryTimer -= dt;
      if (this.parryTimer <= 0) {
        this.parryState = 'RECOVERY';
        this.parryTimer = this.parryRecovery;
      }
    } else if (this.parryState === 'RECOVERY') {
      this.parryTimer -= dt;
      if (this.parryTimer <= 0) {
        this.parryState = 'IDLE';
        this.parryTimer = 0;
      }
    }

    // Synchronize EMP display charge with unified Chrono Energy
    this.empCharge = (this.chronoEnergy / this.maxChronoEnergy) * 100;
    return mag > 0.1;
  }

  consumeEnergy(amount) {
    if (amount <= 0 || this.isOverdrive) return true; // everything is free in Overdrive
    if (this.chronoEnergy < amount) return false;
    this.chronoEnergy = Math.max(0, this.chronoEnergy - amount);
    this.energyRegenTimer = this.energyRegenDelay;
    return true;
  }

  addEnergy(amount) {
    if (amount <= 0) return;
    this.chronoEnergy = Math.min(this.maxChronoEnergy, Math.max(0, this.chronoEnergy + amount));
  }

  triggerParry() {
    const now = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    if (now - this.lastParryTimestamp < this.minParryInterval * 1000) return false;
    if (this.parryState !== 'IDLE') return false;

    this.parryState = 'ACTIVE';
    this.parryTimer = this.parryWindow;
    this.lastParryTimestamp = now;

    if (window.chronoAudio && typeof window.chronoAudio.playDeflect === 'function') {
      window.chronoAudio.playDeflect();
    }
    if (window.particles && typeof window.particles.addShockwave === 'function') {
      window.particles.addShockwave(this.x, this.y, this.parryRadius, '#2ff3ff', 14);
    }
    return true;
  }

  calculateTrajectory(aimX, aimY, width, height) {
    const angle = Math.atan2(aimY - this.y, aimX - this.x);
    const maxDist = 340 * this.dashRangeMultiplier;
    const reqDist = Math.min(maxDist, dist(this.x, this.y, aimX, aimY));

    let startX = this.x;
    let startY = this.y;
    let curAngle = angle;
    let remainingDist = Math.max(60, reqDist);

    const segments = [];
    const maxBounces = (this.augments.ricochet || 0);

    for (let b = 0; b <= maxBounces; b++) {
      let targetX = startX + Math.cos(curAngle) * remainingDist;
      let targetY = startY + Math.sin(curAngle) * remainingDist;

      const pad = this.radius + 10;
      let hitWall = false;

      if (maxBounces > 0) {
        const dx = targetX - startX, dy = targetY - startY;
        const reach = (from, d, size) => d > 0 ? (size - pad - from) / d : d < 0 ? (pad - from) / d : 1;
        const t = Math.max(0, Math.min(1, reach(startX, dx, width), reach(startY, dy, height)));
        if (t < 1) {
          const wallX = reach(startX, dx, width) <= t, wallY = reach(startY, dy, height) <= t;
          targetX = wallX ? (dx > 0 ? width - pad : pad) : startX + dx * t;
          targetY = wallY ? (dy > 0 ? height - pad : pad) : startY + dy * t;
          hitWall = true;
        }
      }

      if (targetX < pad) {
        targetX = pad;
        hitWall = true;
      } else if (targetX > width - pad) {
        targetX = width - pad;
        hitWall = true;
      }

      if (targetY < pad) {
        targetY = pad;
        hitWall = true;
      } else if (targetY > height - pad) {
        targetY = height - pad;
        hitWall = true;
      }

      segments.push({ x1: startX, y1: startY, x2: targetX, y2: targetY });

      if (hitWall && b < maxBounces) {
        const segLen = dist(startX, startY, targetX, targetY);
        remainingDist = Math.max(0, remainingDist - segLen) + 200; // a bounce always carries on
        if (remainingDist <= 10) break;

        if (targetX === pad || targetX === width - pad) {
          curAngle = Math.PI - curAngle;
        }
        if (targetY === pad || targetY === height - pad) {
          curAngle = -curAngle;
        }
        startX = targetX;
        startY = targetY;
      } else {
        break;
      }
    }

    return segments;
  }

  takeDamage(amount) {
    if (this.invulnerableTimer > 0) return false;
    if (this.isDashing && this.augments.overdriveSurge) return false;

    let remaining = Math.max(0, amount);
    if (this.shield > 0) {
      const absorbed = Math.min(this.shield, remaining);
      this.shield -= absorbed;
      remaining -= absorbed;
    }
    this.shieldRechargeTimer = this.shieldRechargeDelay;
    if (remaining > 0) this.hp -= remaining;
    this.hp = Math.max(0, this.hp);

    this.invulnerableTimer = 0.6;
    if (window.chronoAudio && typeof window.chronoAudio.playPlayerHit === 'function') {
      window.chronoAudio.playPlayerHit();
    }
    if (window.particles && typeof window.particles.addTrauma === 'function') {
      window.particles.addTrauma(0.5);
    }

    if (this.hp <= 0 && this.augments.hasRewind && this.augments.rewindAvailable) {
      this.augments.rewindAvailable = false;
      this.hp = this.maxHp * 0.5;
      this.shield = this.maxShield * 0.35;
      this.shieldRechargeTimer = this.shieldRechargeDelay;
      this.invulnerableTimer = 3;
      if (this.history?.length) { this.x = this.history[0].x; this.y = this.history[0].y; }
      if (window.particles && typeof window.particles.addShockwave === 'function') {
        window.particles.addShockwave(this.x, this.y, 250, '#ffd23e', 35);
        window.particles.addFloatingText(this.x, this.y, 'SECOND LIFE!', '#ffd23e', 22, true);
      }
      return false;
    }

    return this.hp <= 0;
  }
}

// --- PLAYER PRIMARY PULSE PROJECTILE ---
class PlayerProjectile {
  constructor(x, y, angle, damage = 36, color = '#2ff3ff', isCrit = false) {
    this.x = x;
    this.y = y;
    const speed = 980;
    this.vx = Math.cos(angle) * speed;
    this.vy = Math.sin(angle) * speed;
    this.angle = angle;
    this.radius = isCrit ? 6 : 4.5;
    this.damage = isCrit ? damage * 1.75 : damage;
    this.color = isCrit ? '#ffd23e' : color;
    this.isCrit = isCrit;
    this.life = 1.4;
  }

  update(dt, width, height) {
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.life -= dt;
    if (this.x < -30 || this.x > width + 30 || this.y < -30 || this.y > height + 30) {
      this.life = 0;
    }
  }
}

// --- HOSTILE ANOMALIES (ENEMIES) ---
// One boss every ten waves, each with its own look (drawn in foes.js); after the fifth they return, stronger
const BOSSES = [
  { name: 'Iron Tyrant', color: '#ff3b4e' }, { name: 'Leviathan', color: '#8be36b' }, { name: 'Black Seraph', color: '#ffdca0' },
  { name: 'The Citadel', color: '#ff6a2b' }, { name: 'Event Horizon', color: '#b9a4ff' }
];
function bossDesign(wave) { return Math.max(0, Math.floor(wave / 10) - 1) % BOSSES.length; }

class Enemy {
  constructor(x, y, type = 'hunter', wave = 1) {
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.type = type;
    this.wave = wave;
    this.angle = Math.random() * Math.PI * 2;
    this.trail = [];
    this.maxTrail = 9;
    this.isDead = false;
    this.isBoss = false;
    this.isElite = false;
    this.stunTimer = 0;
    this.empImmunityTimer = 0;

    this.isMarkedByOverdrive = false;
    this.overdriveDamageAccum = 0;
    this.overdriveSliceAngle = 0;

    // Health is set against a 130-damage slash: Hunters die in one, big enemies in two or three.
    switch (type) {
      case 'hunter':
      case 'glider':
        this.type = 'hunter';
        this.radius = 14;
        this.hp = 45 + wave * 5;
        this.maxHp = this.hp;
        this.speed = 170 + Math.min(80, wave * 5);
        this.color = '#ff3d7f';
        this.scoreVal = 100;
        break;

      case 'orbiter':
      case 'sniper':
        this.type = 'orbiter';
        this.radius = 18;
        this.hp = 70 + wave * 7;
        this.maxHp = this.hp;
        this.speed = 90;
        this.color = '#ffb454';
        this.scoreVal = 200;
        this.chargeTimer = 0;
        this.chargeDuration = Math.max(2.2, 3.0 - wave * 0.08);
        this.isTelegraphing = false;
        break;

      case 'dasher':
      case 'juggernaut':
        this.type = 'dasher';
        this.radius = 28;
        this.hp = 150 + wave * 14;
        this.maxHp = this.hp;
        this.speed = 70;
        this.color = '#ff5a2a';
        this.scoreVal = 350;
        this.shootTimer = 0;
        break;

      case 'phantom':
        this.radius = 20;
        this.hp = 80 + wave * 8;
        this.maxHp = this.hp;
        this.speed = 130 + Math.min(100, wave * 4);
        this.color = '#9a86ff';
        this.scoreVal = 300;
        this.teleportTimer = 1.8 + Math.random() * 1.2;
        this.burstTimer = 0.8;
        break;

      case 'boss':
        this.isBoss = true;
        this.radius = 52;
        this.hp = 1400 + wave * 160;
        this.maxHp = this.hp;
        this.speed = 85;
        this.design = bossDesign(wave);
        this.color = BOSSES[this.design].color;
        this.scoreVal = 5000;
        this.attackPhase = 0;
        this.phaseTimer = 0;
        this.laserAngle = 0;
        break;
    }
  }

  update(dt, playerX, playerY, width, height, bullets) {
    if (this.isDummy) {
      this.angle += dt * 1.2;
      this.shootTimer = (this.shootTimer || 0) + dt;
      if (this.shootTimer > 1.8 && this.dummyShoots) {
        const toPlayerAngle = Math.atan2(playerY - this.y, playerX - this.x);
        const b = new EnemyBullet(this.x, this.y, toPlayerAngle, 320, '#ff3d7f', 10);
        bullets.push(b);
        this.shootTimer = 0;
      }
      return;
    }

    if (this.empImmunityTimer > 0) this.empImmunityTimer -= dt;
    if (this.stunTimer > 0) {
      this.stunTimer -= dt;
      this.vx *= Math.pow(0.85, dt * 60);
      this.vy *= Math.pow(0.85, dt * 60);
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      return;
    }

    const toPlayerDist = dist(this.x, this.y, playerX, playerY);
    const toPlayerAngle = Math.atan2(playerY - this.y, playerX - this.x);

    switch (this.type) {
      case 'hunter':
        this.vx += Math.cos(toPlayerAngle) * this.speed * 4 * dt;
        this.vy += Math.sin(toPlayerAngle) * this.speed * 4 * dt;
        this.vx *= Math.pow(0.9, dt * 60);
        this.vy *= Math.pow(0.9, dt * 60);
        this.x += this.vx * dt;
        this.y += this.vy * dt;
        this.angle = toPlayerAngle;
        this.shootTimer = (this.shootTimer || 0) + dt;
        if (this.shootTimer > Math.max(1.05, 1.65 - this.wave * 0.018)) {
          const b = new EnemyBullet(this.x + Math.cos(toPlayerAngle) * this.radius, this.y + Math.sin(toPlayerAngle) * this.radius, toPlayerAngle, 470, '#ff3d7f', 18);
          b.type = 'basic';
          b.radius = 5;
          bullets.push(b);
          window.particles.emitSparks(this.x, this.y, 5, '#ff3d7f', 1.1);
          this.shootTimer = 0;
        }
        break;

      case 'orbiter':
        const idealDist = 280;
        if (toPlayerDist < idealDist - 30) {
          this.vx = -Math.cos(toPlayerAngle) * this.speed;
          this.vy = -Math.sin(toPlayerAngle) * this.speed;
        } else if (toPlayerDist > idealDist + 50) {
          this.vx = Math.cos(toPlayerAngle) * this.speed;
          this.vy = Math.sin(toPlayerAngle) * this.speed;
        } else {
          this.vx = Math.cos(toPlayerAngle + Math.PI / 2) * this.speed;
          this.vy = Math.sin(toPlayerAngle + Math.PI / 2) * this.speed;
        }
        this.x += this.vx * dt;
        this.y += this.vy * dt;
        this.angle = toPlayerAngle;

        this.chargeTimer += dt;
        if (this.chargeTimer >= this.chargeDuration) {
          const wave = new EnemyBullet(this.x, this.y, toPlayerAngle, 300, this.color, 28);
          wave.type = 'wave';
          wave.radius = 9;
          wave.wavePhase = 0;
          wave.life = 4.5;
          bullets.push(wave);
          const bolt = new EnemyBullet(this.x, this.y, toPlayerAngle + Math.PI, 220, '#ffb454', 12);
          bolt.type = 'orb';
          bolt.radius = 6;
          bolt.life = 2.2;
          bullets.push(bolt);
          this.chargeTimer = 0;
          window.particles.emitSparks(this.x, this.y, 12, this.color, 1.5);
        }
        break;

      case 'dasher':
        this.chargeTimer = (this.chargeTimer || 0) + dt;
        if (!this.isCharging && this.chargeTimer > 2.4) {
          this.isCharging = true;
          this.chargeTimer = 0;
          this.chargeAngle = toPlayerAngle;
        }
        if (this.isCharging) {
          this.vx = Math.cos(this.chargeAngle) * 650;
          this.vy = Math.sin(this.chargeAngle) * 650;
          this.x += this.vx * dt;
          this.y += this.vy * dt;
          this.angle = this.chargeAngle;
          if (this.chargeTimer > 0.55) {
            this.isCharging = false;
            this.chargeTimer = 0;
            const seeker = new EnemyBullet(this.x, this.y, this.chargeAngle, 255, '#ff3d7f', 30);
            seeker.type = 'seeker';
            seeker.radius = 8;
            seeker.homing = true;
            seeker.turnRate = 2.8;
            seeker.life = 4.5;
            bullets.push(seeker);
          }
        } else {
          this.vx *= 0.92;
          this.vy *= 0.92;
          this.x += this.vx * dt;
          this.y += this.vy * dt;
          this.angle = toPlayerAngle;
        }
        break;

      case 'phantom':
        this.teleportTimer -= dt;
        this.burstTimer -= dt;
        this.angle += dt * 0.9;
        if (this.teleportTimer <= 0) {
          const a = Math.random() * Math.PI * 2;
          const rr = 220 + Math.random() * 160;
          this.x = Math.max(this.radius, Math.min(width - this.radius, playerX + Math.cos(a) * rr));
          this.y = Math.max(this.radius, Math.min(height - this.radius, playerY + Math.sin(a) * rr));
          window.particles.addShockwave(this.x, this.y, 55, '#9a86ff', 4);
          this.teleportTimer = 2.0 + Math.random() * 1.5;
        }
        if (this.burstTimer <= 0) {
          [-0.28, 0, 0.28].forEach(o => {
            const b = new EnemyBullet(this.x, this.y, toPlayerAngle + o, 300, '#9a86ff', 16);
            b.type = 'orb';
            b.radius = 8;
            b.splitTimer = 0.7;
            bullets.push(b);
          });
          this.burstTimer = 1.9;
        }
        break;

      case 'boss':
        this.phaseTimer += dt;
        this.laserAngle += 1.05 * dt;

        // Dynamic 3-Phase transitions based on Boss Health (Reference Sheet: Awakened Core -> Ascended Form -> Final Form)
        const hpRatio = this.hp / this.maxHp;
        const targetPhase = hpRatio > 0.66 ? 0 : (hpRatio > 0.33 ? 1 : 2);
        if (targetPhase !== this.attackPhase) {
          this.attackPhase = targetPhase;
          this.phaseTimer = 0;
          if (window.particles) {
            window.particles.addTrauma(0.65);
            window.particles.emitRingShockwave(this.x, this.y, 160, this.attackPhase === 2 ? this.color : '#9a86ff');
          }
          if (window.chronoAudio) {
            try {
              if (typeof window.chronoAudio.playOverdriveDetonation === 'function') {
                window.chronoAudio.playOverdriveDetonation(3);
              } else if (typeof window.chronoAudio.playOverdriveDetonate === 'function') {
                window.chronoAudio.playOverdriveDetonate(3);
              }
            } catch (audioErr) {
              console.warn('Audio play error on boss transition:', audioErr);
            }
          }
        }

        // Tracking movement towards arena center / player
        const bossSpeed = this.speed * (this.attackPhase === 2 ? 0.85 : 0.65);
        this.x += Math.cos(toPlayerAngle) * bossSpeed * dt;
        this.y += Math.sin(toPlayerAngle) * bossSpeed * dt;

        // Attack cycle within current phase
        // PHASE 1 — AWAKENED CORE: Laser Sweeps, Spiral Orbs & Minions
        if (this.attackPhase === 0) {
          const tick = Math.floor(this.phaseTimer * 10);
          if (tick % 16 === 0 && tick !== this.lastBossTick) {
            this.lastBossTick = tick;
            // Radial bullet sweep
            const count = 10;
            for (let i = 0; i < count; i++) {
              const bAngle = (i / count) * Math.PI * 2 + this.laserAngle;
              bullets.push(new EnemyBullet(this.x, this.y, bAngle, 220, this.color, 16));
            }
          }
          if (tick % 8 === 0 && tick !== this.lastBossTick2) {
            this.lastBossTick2 = tick;
            // Spiral orbs
            const orbAngle = this.laserAngle * 2.2;
            const b = new EnemyBullet(this.x, this.y, orbAngle, 240, '#9a86ff', 18);
            b.type = 'orb';
            bullets.push(b);
          }
        }

        // PHASE 2 — ASCENDED FORM: Spike Rings, Cross Lasers & Slicing Waves
        if (this.attackPhase === 1) {
          const tick = Math.floor(this.phaseTimer * 10);
          if (tick % 12 === 0 && tick !== this.lastBossTick) {
            this.lastBossTick = tick;
            // Slicing crescent waves
            for (let k = -1; k <= 1; k++) {
              const b = new EnemyBullet(this.x, this.y, toPlayerAngle + k * 0.28, 380, this.color, 20);
              b.type = 'wave';
              b.radius = 7;
              bullets.push(b);
            }
          }
          if (tick % 24 === 0 && tick !== this.lastBossTick2) {
            this.lastBossTick2 = tick;
            // Cardinal 4-way cross laser barrage
            for (let c = 0; c < 4; c++) {
              const ca = this.laserAngle + (c * Math.PI) / 2;
              const b = new EnemyBullet(this.x, this.y, ca, 280, '#9a86ff', 18);
              b.type = 'orb';
              bullets.push(b);
            }
          }
        }

        // PHASE 3 — FINAL FORM (COSMIC ARCHON): Black Hole Vortex & Orbital Screen-Wide Lasers
        if (this.attackPhase === 2) {
          const tick = Math.floor(this.phaseTimer * 12);
          // Gravitational pull towards boss (Black Hole Singularity)
          const p = window.chronoGame && window.chronoGame.player;
          if (p && dist(p.x, p.y, this.x, this.y) < 650) {
            const pullAngle = Math.atan2(this.y - p.y, this.x - p.x);
            p.vx += Math.cos(pullAngle) * 220 * dt;
            p.vy += Math.sin(pullAngle) * 220 * dt;
            if (Math.random() < 0.25 && window.particles) {
              window.particles.addGravitySpark(this.x, this.y, '#d79bff');
            }
          }

          if (tick % 5 === 0 && tick !== this.lastBossTick) {
            this.lastBossTick = tick;
            // Screen-wide swirling homing void seekers
            for (let s = 0; s < 2; s++) {
              const sa = this.laserAngle * 1.8 + s * Math.PI;
              const b = new EnemyBullet(this.x, this.y, sa, 260, this.color, 22);
              b.type = 'seeker';
              b.homing = true;
              b.turnRate = 0.85;
              b.life = 4.5;
              bullets.push(b);
            }
          }
        }
        break;
    }

    this.trail.unshift({ x: this.x, y: this.y });
    if (this.trail.length > this.maxTrail) this.trail.pop();

    this.x = Math.max(this.radius, Math.min(width - this.radius, this.x));
    this.y = Math.max(this.radius, Math.min(height - this.radius, this.y));
  }

  takeDamage(amount, sliceAngle) {
    this.hp -= amount;
    window.particles.emitSparks(this.x, this.y, 8, this.color, 1.2);
    if (this.hp <= 0) {
      this.isDead = true;
      window.particles.addShatterFragments(this.x, this.y, this.radius, this.color, sliceAngle || this.angle);
      window.particles.emitDirectionalSparks(this.x, this.y, sliceAngle || this.angle, Math.PI / 2, 20, this.color);
      window.chronoAudio.playEnemyShatter();
      return true;
    }
    return false;
  }
}

// --- ENEMY BULLETS & DEFLECTION SYSTEM ---
class EnemyBullet {
  constructor(x, y, angle, speed, color = '#ff3d7f', damage = 20) {
    this.x = x;
    this.y = y;
    this.vx = Math.cos(angle) * speed;
    this.vy = Math.sin(angle) * speed;
    this.radius = 4.2;
    this.color = color;
    this.damage = damage;
    this.isDeflected = false;
    this.canBeReflected = true; // Reflection eligibility declaration
    this.life = 6.0;
    this.trail = [];
    this.type = 'basic';
    this.age = 0;
    this.wavePhase = 0;
    this.homing = false;
    this.turnRate = 0;
    this.splitTimer = 0;
  }

  update(dt, width, height, enemies) {
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.life -= dt;
    this.trail.unshift({ x: this.x, y: this.y });
    if (this.trail.length > 6) this.trail.pop();

    if (this.isDeflected) {
      this.color = '#2ff3ff';
      let closest = null;
      let minD = 400;
      for (const e of enemies) {
        if (e.isDead) continue;
        const d = dist(this.x, this.y, e.x, e.y);
        if (d < minD) {
          minD = d;
          closest = e;
        }
      }
      if (closest) {
        const homeAngle = Math.atan2(closest.y - this.y, closest.x - this.x);
        const curSpeed = Math.hypot(this.vx, this.vy);
        this.vx += Math.cos(homeAngle) * 900 * dt;
        this.vy += Math.sin(homeAngle) * 900 * dt;
        const newSpeed = Math.hypot(this.vx, this.vy);
        this.vx = (this.vx / newSpeed) * curSpeed;
        this.vy = (this.vy / newSpeed) * curSpeed;
      }
    }

    this.age += dt;

    if (!this.isDeflected && this.homing) {
      const p = window.chronoGame && window.chronoGame.player;
      if (p && this.turnRate > 0) {
        const desired = Math.atan2(p.y - this.y, p.x - this.x);
        let current = Math.atan2(this.vy, this.vx);
        let delta = Math.atan2(Math.sin(desired - current), Math.cos(desired - current));
        delta = Math.max(-this.turnRate * dt, Math.min(this.turnRate * dt, delta));
        current += delta;
        const speed = Math.hypot(this.vx, this.vy);
        this.vx = Math.cos(current) * speed;
        this.vy = Math.sin(current) * speed;
      }
    }

    if (!this.isDeflected && this.type === 'orb' && this.splitTimer > 0) {
      this.splitTimer -= dt;
      if (this.splitTimer <= 0) {
        this.splitTimer = -1;
        for (let i = -1; i <= 1; i++) {
          const a = Math.atan2(this.vy, this.vx) + i * 0.38;
          const child = new EnemyBullet(this.x, this.y, a, 360, '#9a86ff', 12);
          child.type = 'orb-child';
          child.radius = 4;
          child.life = 2.8;
          if (window.chronoGame && window.chronoGame.bullets) window.chronoGame.bullets.push(child);
        }
      }
    }

    if (this.x < -40 || this.x > width + 40 || this.y < -40 || this.y > height + 40) {
      this.life = 0;
    }
  }

  deflect(dashAngle) {
    if (this.isDeflected || this.canBeReflected === false) return false;
    this.isDeflected = true;
    this.damage *= 2.5;
    const speed = Math.hypot(this.vx, this.vy) * 1.5;
    this.vx = Math.cos(dashAngle) * speed;
    this.vy = Math.sin(dashAngle) * speed;
    if (window.chronoAudio && typeof window.chronoAudio.playDeflect === 'function') {
      window.chronoAudio.playDeflect();
    }
    if (window.particles && typeof window.particles.emitSparks === 'function') {
      window.particles.emitSparks(this.x, this.y, 10, '#2ff3ff', 1.8);
    }
    return true;
  }
}

// --- COMBAT PICKUPS & XP COLLECTIBLES (Official Sci-Fi Reference Sheet) ---
class EnergyOrb {
  constructor(x, y, value = 1, type = 'xp') {
    this.x = x;
    this.y = y;
    this.vx = (Math.random() - 0.5) * 60;
    this.vy = (Math.random() - 0.5) * 60;
    this.radius = type === 'xp' ? 5.5 : 8.5;
    this.value = value;
    this.type = type;
    this.life = 18;
  }

  update(dt, playerX, playerY) {
    const d = dist(this.x, this.y, playerX, playerY);
    if (d < 240) {
      const pull = (1 - d / 240) * 850;
      const angle = Math.atan2(playerY - this.y, playerX - this.x);
      this.vx += Math.cos(angle) * pull * dt;
      this.vy += Math.sin(angle) * pull * dt;
    }

    this.vx *= 0.94;
    this.vy *= 0.94;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.life -= dt;
  }

  // Drawing helpers and colours come from render.js
  render(ctx) {
    ctx.save();
    ctx.translate(this.x, this.y);
    if (this.life < 4) ctx.globalAlpha = 0.45 + 0.55 * Math.abs(Math.sin(this.life * 4)); // about to vanish
    if (this.type === 'xp') {
      poly(ctx, [[0, -6], [4.5, 0], [0, 6], [-4.5, 0]]);
      ctx.fillStyle = INK.brass; ctx.fill(); disc(ctx, 0, 0, 1.6, INK.bone);
      ctx.restore(); return;
    }
    const tone = { health: INK.green, shield: INK.sky, chrono: INK.bone, overdrive: INK.amber, multiplier: INK.violet, shard: INK.brass }[this.type] || INK.bone;
    disc(ctx, 0, 0, 14, INK.enamelDark); ring(ctx, 0, 0, 13, tone, 2);
    ctx.fillStyle = tone;
    if (this.type === 'health') { ctx.fillRect(-2, -6.5, 4, 13); ctx.fillRect(-6.5, -2, 13, 4); }
    else if (this.type === 'shield') { poly(ctx, [[0, -7], [6, -4], [5, 3], [0, 7], [-5, 3], [-6, -4]]); ctx.fill(); }
    else if (this.type === 'chrono') { line(ctx, 0, 0, 0, -7, tone, 2.5); line(ctx, 0, 0, 5, 3, tone, 2.5); }
    else if (this.type === 'overdrive') { poly(ctx, [[2, -8], [-5, 1], [-0.5, 1], [-2, 8], [5, -1], [0.5, -1]]); ctx.fill(); }
    else if (this.type === 'multiplier') { line(ctx, -4, -4, 4, 4, tone, 3); line(ctx, 4, -4, -4, 4, tone, 3); }
    else if (this.type === 'shard') { poly(ctx, [[0, -7], [6, -2], [0, 7], [-6, -2]]); ctx.fill(); }
    ctx.restore();
  }
}

if (typeof module === 'object' && module.exports) {
  module.exports = {
    PlayerVessel,
    Enemy,
    EnemyBullet,
    PlayerProjectile,
    EnergyOrb
  };
}
