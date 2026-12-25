/* =========================================================
   CHRONO SURGE // OVERDRIVE - ROGUELITE AUGMENT DECK
   ========================================================= */

// Powers with `active: true` are fired by the player (see powers.js); the rest are always on.
const MAX_ACTIVE_POWERS = 3;
const AUGMENT_DEFINITIONS = [
  { id: 'missile_swarm', name: 'Missile Swarm', rarity: 'rare', active: true, color: '#ff9a3d', cooldown: 12, maxTier: 3, desc: 'Fires 8 missiles that hunt enemies. Each tier adds 3 more.', apply() {} },
  { id: 'black_hole', name: 'Black Hole', rarity: 'epic', active: true, color: '#d79bff', cooldown: 18, maxTier: 3, desc: 'Sucks in enemies and shots where you aim, then explodes. Each tier is bigger.', apply() {} },
  { id: 'time_stop', name: 'Time Stop', rarity: 'epic', active: true, color: '#9fd8ff', cooldown: 24, maxTier: 3, desc: 'Freezes every enemy and shot for 3 seconds. Each tier lasts longer.', apply() {} },
  { id: 'mega_laser', name: 'Mega Laser', rarity: 'rare', active: true, color: '#ff3d7f', cooldown: 16, maxTier: 3, desc: 'A huge beam that follows your aim and melts everything in it. Each tier burns hotter.', apply() {} },
  { id: 'barrier', name: 'Barrier', rarity: 'rare', active: true, color: '#3dffa2', cooldown: 22, maxTier: 3, desc: 'For 3 seconds nothing hurts you and shots bounce back. Each tier lasts longer.', apply() {} },
  {
    id: 'quantum_echo',
    name: 'Echo Slash',
    rarity: 'epic',
    desc: 'Every slash repeats itself half a second later. Higher tiers hit harder.',
    maxTier: 3,
    apply: (player) => {
      player.augments.quantumEcho = (player.augments.quantumEcho || 0) + 1;
    }
  },
  {
    id: 'tesla_arc',
    name: 'Chain Lightning',
    rarity: 'rare',
    desc: 'Every enemy you slash zaps up to 3 others nearby.',
    maxTier: 3,
    apply: (player) => {
      player.augments.teslaArc = (player.augments.teslaArc || 0) + 1;
    }
  },
  {
    id: 'singularity_pulse',
    name: 'Magnet Blade',
    rarity: 'epic',
    desc: 'Your slash pulls nearby enemies onto the blade first.',
    maxTier: 2,
    apply: (player) => {
      player.augments.singularity = (player.augments.singularity || 0) + 1;
    }
  },
  {
    id: 'photon_ricochet',
    name: 'Bounce Slash',
    rarity: 'rare',
    desc: 'Slashes bounce off the walls and keep going.',
    maxTier: 2,
    apply: (player) => {
      player.augments.ricochet = (player.augments.ricochet || 0) + 1;
    }
  },
  {
    id: 'chrono_matrix',
    name: 'Deep Battery',
    rarity: 'common',
    desc: 'Slow time costs 25% less energy, and energy refills 30% faster.',
    maxTier: 3,
    apply: (player) => {
      player.chronoDrainRate = Math.max(14, player.chronoDrainRate * 0.75);
      player.chronoRechargeRate = Math.min(20, player.chronoRechargeRate * 1.30);
    }
  },
  {
    id: 'temporal_efficiency',
    name: 'Time Saver',
    rarity: 'common',
    desc: 'Slow time costs 15% less energy.',
    maxTier: 3,
    apply: (player) => {
      player.chronoDrainRate = Math.max(14, player.chronoDrainRate * 0.85);
      player.augments.temporalEfficiency = (player.augments.temporalEfficiency || 0) + 1;
    }
  },
  {
    id: 'feedback_loop',
    name: 'Power Parry',
    rarity: 'rare',
    desc: 'Every shot you parry gives 4 more energy.',
    maxTier: 2,
    apply: (player) => {
      player.parrySkillBonus = Math.min(13, (player.parrySkillBonus || 5) + 4);
      player.augments.feedbackLoop = (player.augments.feedbackLoop || 0) + 1;
    }
  },
  {
    id: 'glass_cannon',
    name: 'Glass Cannon',
    rarity: 'rare',
    desc: '45% more damage, but 25% less shield.',
    maxTier: 1,
    apply: (player) => {
      player.sliceDamage *= 1.45;
      player.primaryDamage *= 1.45;
      player.maxShield = Math.round(player.maxShield * 0.75);
      player.shield = Math.min(player.shield, player.maxShield);
      player.augments.glassCannon = true;
    }
  },
  {
    id: 'afterimage_trail',
    name: 'Burning Trail',
    rarity: 'epic',
    desc: 'Slashes leave a trail that burns enemies for 2 seconds.',
    maxTier: 2,
    apply: (player) => {
      player.augments.afterimage = (player.augments.afterimage || 0) + 1;
    }
  },
  {
    id: 'shatter_nova',
    name: 'Shatter Nova',
    rarity: 'rare',
    desc: 'Every reflected shot explodes: it wipes nearby shots and hurts enemies.',
    maxTier: 3,
    apply: (player) => {
      player.augments.shatterNova = (player.augments.shatterNova || 0) + 1;
    }
  },
  {
    id: 'blade_overclock',
    name: 'Bigger Blade',
    rarity: 'common',
    desc: 'Slashes are 35% wider and hit 25% harder.',
    maxTier: 3,
    apply: (player) => {
      player.sliceWidth *= 1.35;
      player.sliceDamage *= 1.25;
    }
  },
  {
    id: 'nanite_aegis',
    name: 'Extra Shield',
    rarity: 'common',
    desc: '25% more shield, and 40% of it back right now.',
    maxTier: 4,
    apply: (player) => {
      player.maxShield = Math.round(player.maxShield * 1.25);
      player.shield = Math.min(player.maxShield, player.shield + player.maxShield * 0.4);
      player.augments.naniteAegis = (player.augments.naniteAegis || 0) + 1;
    }
  },
  {
    id: 'overdrive_surge',
    name: 'Auto Overdrive',
    rarity: 'legendary',
    desc: 'Overdrive starts by itself at style rank S and scores double.',
    maxTier: 1,
    apply: (player) => {
      player.augments.overdriveSurge = true;
    }
  },
  {
    id: 'emp_supercharge',
    name: 'EMP Overload',
    rarity: 'rare',
    desc: 'EMP reaches 40% further and costs 25% less energy.',
    maxTier: 2,
    apply: (player) => {
      player.empCost *= 0.75;
      player.empRadius *= 1.4;
    }
  },
  {
    id: 'chrono_rewind',
    name: 'Second Life',
    rarity: 'legendary',
    desc: 'Once per run, dying throws you back 2 seconds with half your hull.',
    maxTier: 1,
    apply: (player) => {
      player.augments.hasRewind = true;
      player.augments.rewindAvailable = true;
    }
  }
];

class AugmentManager {
  constructor() {
    this.activeAugments = new Map(); // id -> tier
    this.rerollsRemaining = 1;
  }

  reset() {
    this.activeAugments.clear();
    this.rerollsRemaining = 1;
  }

  getRandomCards(count = 3) {
    // Endless runs must never run out of choices. Once every anomaly reaches
    // its designed cap, mastered anomalies become repeatable "mastery" picks
    // instead of leaving the player stuck on an empty augment screen.
    const owned = AUGMENT_DEFINITIONS.filter(a => a.active && this.activeAugments.has(a.id)).length;
    const allowed = AUGMENT_DEFINITIONS.filter(a => !a.active || owned < MAX_ACTIVE_POWERS || this.activeAugments.has(a.id));
    let available = allowed.filter(aug => (this.activeAugments.get(aug.id) || 0) < aug.maxTier);
    // The first reward is always a power you can fire
    if (owned === 0) available = available.filter(a => a.active);

    if (available.length < count) {
      const mastered = allowed.filter(aug => {
        const currentTier = this.activeAugments.get(aug.id) || 0;
        return currentTier >= aug.maxTier;
      });
      available = [...available, ...mastered];
    }

    if (available.length === 0) {
      available = [...allowed];
    }

    if (available.length <= count) {
      return [...available];
    }

    // Weighted random selection by rarity
    const weights = { common: 60, rare: 28, epic: 10, legendary: 2 };
    const selected = [];
    const pool = [...available];

    while (selected.length < count && pool.length > 0) {
      const totalWeight = pool.reduce((sum, item) => sum + (weights[item.rarity] || 20), 0);
      let rand = Math.random() * totalWeight;
      let chosenIdx = 0;

      for (let i = 0; i < pool.length; i++) {
        rand -= weights[pool[i].rarity] || 20;
        if (rand <= 0) {
          chosenIdx = i;
          break;
        }
      }

      selected.push(pool[chosenIdx]);
      pool.splice(chosenIdx, 1);
    }

    // Until all slots are full, at least one card is a new power to fire
    const fresh = a => a.active && !this.activeAugments.has(a.id);
    if (owned < MAX_ACTIVE_POWERS && !selected.some(fresh)) {
      const news = pool.filter(fresh);
      if (news.length) selected[count - 1] = news[Math.floor(Math.random() * news.length)];
    }
    return selected;
  }

  applyAugment(augId, player) {
    const def = AUGMENT_DEFINITIONS.find(a => a.id === augId);
    if (!def) return;

    const previousTier = this.activeAugments.get(augId) || 0;
    const currentTier = previousTier + 1;
    this.activeAugments.set(augId, currentTier);

    if (previousTier < def.maxTier) {
      // Normal tier: apply the designed upgrade.
      def.apply(player);
    } else {
      // Endless mastery: do NOT repeatedly multiply the original effect.
      // Instead grant a small universal bonus so late-game choices remain
      // useful without becoming runaway power spikes.
      player.anomalyMastery = (player.anomalyMastery || 0) + 1;
      const mastery = player.anomalyMastery;
      const baseSlice = player.baseSliceDamage || 130;
      const baseEmp = player.baseEmpRechargeRate || 12;
      const baseChrono = player.baseChronoRechargeRate || 18;
      const baseShieldRegen = player.baseShieldRegenRate || 10;
      player.sliceDamage = Math.min(player.sliceDamage * 1.012, baseSlice * 2.2);
      player.empRechargeRate = Math.min(player.empRechargeRate * 1.008, baseEmp * 1.75);
      player.chronoRechargeRate = Math.min(player.chronoRechargeRate * 1.008, baseChrono * 1.65);
      player.shieldRegenRate = Math.min((player.shieldRegenRate || baseShieldRegen) * 1.006, baseShieldRegen * 1.5);
      if (mastery % 5 === 0) {
        player.shield = Math.min(player.maxShield, player.shield + player.maxShield * 0.05);
      }
    }

    return { def, currentTier, mastered: previousTier >= def.maxTier };
  }
}

window.augmentManager = new AugmentManager();

if (typeof module === 'object' && module.exports) {
  module.exports = { AUGMENT_DEFINITIONS, AugmentManager };
}
