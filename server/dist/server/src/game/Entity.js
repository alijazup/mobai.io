"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Entity = void 0;
const constants_1 = require("../../../shared/constants");
class Entity {
    id;
    type;
    team;
    maxHp;
    hp;
    damage;
    range;
    speed;
    baseSpeed;
    radius;
    pos;
    rotationY;
    target = null;
    moveTarget = null;
    attackSpeed;
    attackTimer = 0;
    windupTimer = 0;
    actionState = 'idle';
    hasDealtDamage = true;
    nextAttackCrit = false;
    isDead = false;
    stunTime = 0;
    slowTime = 0;
    isMelee = false;
    isInvincible = false;
    isDashing = false;
    dashTarget = null;
    dashTime = 0;
    hitByDash = new Set();
    focus = 0;
    maxFocus = 100;
    level = 1;
    xp = 0;
    maxXp = 100;
    gold = 0;
    kills = 0;
    deaths = 0;
    assists = 0;
    cs = 0;
    recentDamagers = new Map();
    lastKillTime = 0;
    currentMultiKillCount = 0;
    name;
    summoners = {
        d: { cd: 0, maxCd: 240 },
        f: { cd: 0, maxCd: 300 }
    };
    speedBoostTime = 0;
    insideBushId = null;
    revealedTimer = 0;
    aggroTimer = 0;
    recallTimer = 0;
    championClass = 'knight';
    windwalkerQStacks = 0;
    windwalkerQTimer = 0;
    windWallDuration = 0;
    knockupDuration = 0;
    dashedTargets = new Map();
    sweepingBladeStacks = 0;
    sweepingBladeStackTimer = 0;
    lastBreathBuffTime = 0;
    activeUltTimer = 0;
    activeUltTargetIds = [];
    activeUltTotalDamage = 0;
    bufferedEQCast = null;
    bufferedAbility = null;
    abilities = {
        q: { cd: 0, maxCd: 12, rank: 0 },
        w: { cd: 0, maxCd: 14, rank: 0 },
        e: { cd: 0, maxCd: 9, rank: 0 },
        r: { cd: 0, maxCd: 80, rank: 0 }
    };
    skillPoints = 1;
    constructor(id, type, team, x, z, name) {
        this.id = id;
        this.type = type;
        this.team = team;
        this.name = name;
        const stats = constants_1.ENTITY_STATS[type];
        this.maxHp = stats.maxHp;
        this.hp = stats.maxHp;
        this.damage = stats.damage;
        this.range = stats.range;
        this.speed = stats.speed;
        this.baseSpeed = stats.speed;
        this.radius = stats.radius;
        this.pos = { x, y: 0, z };
        this.rotationY = 0;
        this.championClass = type === 'bot' ? 'ranger' : 'knight';
        this.attackSpeed = type === 'player' ? 1.3 : (type === 'bot' ? 0.9 : 0.7);
        if (type === 'player' || type === 'minion') {
            this.isMelee = true;
        }
        if (type === 'bot') {
            this.isMelee = false;
            this.abilities.q.rank = 1;
            this.abilities.w.rank = 1;
            this.abilities.e.rank = 1;
            this.abilities.r.rank = 1;
            this.skillPoints = 0;
            this.abilities.w.maxCd = 8;
            this.abilities.r.maxCd = 25;
        }
    }
    toState() {
        return {
            id: this.id,
            type: this.type,
            team: this.team,
            hp: this.hp,
            maxHp: this.maxHp,
            pos: { ...this.pos },
            rotationY: this.rotationY,
            speed: this.speed,
            damage: this.damage,
            range: this.range,
            actionState: this.actionState,
            isDead: this.isDead,
            stunTime: this.stunTime,
            slowTime: this.slowTime,
            isInvincible: this.isInvincible,
            isDashing: this.isDashing,
            focus: this.focus,
            maxFocus: this.maxFocus,
            level: this.level,
            xp: this.xp,
            maxXp: this.maxXp,
            gold: this.gold,
            kills: this.kills,
            deaths: this.deaths,
            assists: this.assists,
            cs: this.cs,
            abilities: {
                q: { cd: this.abilities.q.cd, maxCd: this.abilities.q.maxCd, rank: this.abilities.q.rank },
                w: { cd: this.abilities.w.cd, maxCd: this.abilities.w.maxCd, rank: this.abilities.w.rank },
                e: { cd: this.abilities.e.cd, maxCd: this.abilities.e.maxCd, rank: this.abilities.e.rank },
                r: { cd: this.abilities.r.cd, maxCd: this.abilities.r.maxCd, rank: this.abilities.r.rank }
            },
            skillPoints: this.skillPoints,
            summoners: {
                d: { cd: this.summoners.d.cd, maxCd: this.summoners.d.maxCd },
                f: { cd: this.summoners.f.cd, maxCd: this.summoners.f.maxCd }
            },
            hasTarget: this.target !== null,
            targetId: this.target ? this.target.id : null,
            name: this.name,
            insideBushId: this.insideBushId,
            revealedTimer: this.revealedTimer,
            recallTimer: this.recallTimer,
            championClass: this.championClass,
            windwalkerQStacks: this.windwalkerQStacks,
            dashedTargets: this.championClass === 'windwalker' ? Object.fromEntries(this.dashedTargets) : undefined,
            attackSpeed: this.attackSpeed,
            knockupDuration: this.knockupDuration,
            moveTarget: this.moveTarget ? { ...this.moveTarget } : null
        };
    }
    upgradeAbility(key) {
        if (this.skillPoints <= 0)
            return false;
        const ab = this.abilities[key];
        const maxRank = (key === 'r') ? 3 : 5;
        if (ab.rank >= maxRank)
            return false;
        // Validate level requirements for Ultimate (R)
        if (key === 'r') {
            if (ab.rank === 0 && this.level < 6)
                return false;
            if (ab.rank === 1 && this.level < 11)
                return false;
            if (ab.rank === 2 && this.level < 16)
                return false;
        }
        ab.rank++;
        this.skillPoints--;
        // Recalculate max cooldowns based on rank and class
        if (this.championClass === 'windwalker') {
            if (key === 'q') {
                ab.maxCd = 4.0 - (ab.rank - 1) * 0.25;
            }
            else if (key === 'w') {
                ab.maxCd = 22.0 - (ab.rank - 1) * 1.0;
            }
            else if (key === 'e') {
                ab.maxCd = Math.max(0.1, 0.5 - (ab.rank - 1) * 0.1);
            }
            else if (key === 'r') {
                ab.maxCd = 70.0 - (ab.rank - 1) * 10;
            }
        }
        else {
            if (key === 'q') {
                ab.maxCd = 12 - (ab.rank - 1) * 0.5;
            }
            else if (key === 'w') {
                ab.maxCd = 14 - (ab.rank - 1) * 0.5;
            }
            else if (key === 'e') {
                ab.maxCd = 9 - (ab.rank - 1) * 0.5;
            }
            else if (key === 'r') {
                ab.maxCd = 80 - (ab.rank - 1) * 5;
            }
        }
        return true;
    }
    takeDamage(amount, isCrit = false, gameEngine, source) {
        if (this.isDead)
            return;
        if (this.type === 'windwall')
            return; // Wind Wall is immune to all damage and cannot die
        this.revealedTimer = 1.5; // Revealed when taking damage
        if (this.recallTimer > 0) {
            this.recallTimer = 0;
            gameEngine.spawnFloatingText("Interrupted!", this.pos, 'crit');
        }
        if ((this.type === 'player' || this.type === 'bot') && source && (source.type === 'player' || source.type === 'bot') && source.team !== this.team) {
            // Draw minion aggro
            for (const ent of gameEngine.entities) {
                if (ent.team === this.team && ent.type === 'minion' && !ent.isDead) {
                    const dist = Math.sqrt((ent.pos.x - this.pos.x) ** 2 + (ent.pos.z - this.pos.z) ** 2);
                    if (dist <= 50) {
                        ent.target = source;
                        ent.aggroTimer = 4.0; // Sticky aggro for 4 seconds
                    }
                }
            }
        }
        let finalAmount = amount;
        if (this.championClass === 'windwalker' && this.focus >= 100 && source && (source.type === 'player' || source.type === 'bot')) {
            this.focus = 0;
            const shield = 80 + this.level * 20;
            gameEngine.spawnFloatingText("SHIELD!", this.pos, 'heal');
            gameEngine.spawnParticle(this.pos, 0x00f2fe, 1.5, false);
            finalAmount = Math.max(0, finalAmount - shield);
        }
        if (this.isInvincible && this.hp - finalAmount <= 0) {
            this.hp = 1;
        }
        else {
            this.hp -= finalAmount;
        }
        if (source && source.id !== this.id) {
            this.recentDamagers.set(source.id, Date.now());
        }
        // Spawn floating text on server, which will be synced
        gameEngine.spawnFloatingText(Math.ceil(amount).toString(), this.pos, isCrit ? 'crit' : 'normal');
        if (this.hp <= 0) {
            this.die(gameEngine, source);
        }
    }
    heal(amount, gameEngine) {
        if (this.isDead)
            return;
        this.hp = Math.min(this.maxHp, this.hp + amount);
        gameEngine.spawnFloatingText(Math.ceil(amount) + " HP", this.pos, 'heal');
    }
    gainXp(amount, gameEngine) {
        if (this.isDead)
            return;
        this.xp += amount;
        while (this.xp >= this.maxXp) {
            this.level++;
            this.xp -= this.maxXp;
            this.maxXp = Math.floor(this.maxXp * 1.5);
            // Incremental level gains (no full heal, only max HP scaling and stats boost)
            this.maxHp += 50;
            this.hp += 50;
            this.damage += 10;
            this.skillPoints++;
            if (this.type === 'player' || this.type === 'bot') {
                this.attackSpeed = parseFloat((this.attackSpeed * 1.03).toFixed(3));
            }
            gameEngine.spawnFloatingText("LEVEL UP!", this.pos, 'heal');
            gameEngine.spawnParticle(this.pos, 0xf1c40f, 2.0, false);
        }
    }
    die(gameEngine, killer) {
        this.isDead = true;
        this.hp = 0;
        this.deaths++;
        this.bufferedEQCast = null;
        this.bufferedAbility = null;
        // Turret destroyed announcement
        if (this.type === 'tower') {
            let turretMsg = "";
            if (killer) {
                turretMsg = `A turret has been destroyed by ${killer.name || "the enemy"}!`;
            }
            else {
                turretMsg = "A turret has been destroyed!";
            }
            gameEngine.broadcastMessage(turretMsg, 3000);
        }
        if (killer) {
            if (this.type === 'minion') {
                killer.cs++;
            }
            else if (this.type === 'player' || this.type === 'bot') {
                killer.kills++;
                // Give assists to teammates who damaged this entity recently (e.g. in the last 10 seconds)
                const assistWindowMs = 10000;
                const now = Date.now();
                for (const [attackerId, time] of this.recentDamagers.entries()) {
                    if (attackerId === killer.id)
                        continue;
                    if (now - time <= assistWindowMs) {
                        const attacker = gameEngine.entities.find((e) => e.id === attackerId);
                        if (attacker && attacker.team === killer.team) {
                            attacker.assists++;
                        }
                    }
                }
                // First Blood logic
                if (!gameEngine.firstBloodOccurred) {
                    gameEngine.firstBloodOccurred = true;
                    gameEngine.broadcastMessage("FIRST BLOOD!", 4000);
                }
                // Multi-kill logic
                const timeSinceLastKill = now - killer.lastKillTime;
                killer.lastKillTime = now;
                if (timeSinceLastKill <= 10000) { // 10 second window
                    killer.currentMultiKillCount++;
                }
                else {
                    killer.currentMultiKillCount = 1;
                }
                let killMsg = "";
                if (killer.currentMultiKillCount === 2) {
                    killMsg = "DOUBLE KILL!";
                }
                else if (killer.currentMultiKillCount === 3) {
                    killMsg = "TRIPLE KILL!";
                }
                else if (killer.currentMultiKillCount === 4) {
                    killMsg = "QUADRA KILL!";
                }
                else if (killer.currentMultiKillCount >= 5) {
                    killMsg = "PENTA KILL!";
                }
                else {
                    killMsg = `${killer.name || "A champion"} has slain ${this.name || "an enemy"}!`;
                }
                if (killMsg) {
                    gameEngine.broadcastMessage(killMsg, 3000);
                }
            }
        }
        // Distribute rewards to enemy team
        const enemyTeam = this.team === 'blue' ? 'red' : 'blue';
        let rewardGold = 0;
        let rewardXp = 0;
        if (this.type === 'minion') {
            rewardGold = 20;
            rewardXp = 15;
        }
        else if (this.type === 'bot') {
            rewardGold = 300;
            rewardXp = 150;
        }
        else if (this.type === 'tower') {
            rewardGold = 250;
            rewardXp = 100;
        }
        if (rewardGold > 0) {
            // Distribute to enemy team (Towers are global, Minions/Bots are local sharing)
            const isGlobal = this.type === 'tower';
            gameEngine.distributeReward(enemyTeam, rewardGold, rewardXp, this.pos, killer, isGlobal);
        }
        if (this.type === 'base') {
            gameEngine.endGame(this.team === 'blue' ? 'red' : 'blue');
        }
        else if (this.type === 'player') {
            gameEngine.handlePlayerDeath(this);
        }
        else if (this.type === 'bot') {
            gameEngine.spawnFloatingText("BOT DEAD", this.pos, 'normal');
            // Respawn bot after 10 seconds
            setTimeout(() => {
                if (!gameEngine.gameOver) {
                    gameEngine.respawnBot(this.id);
                }
            }, 10000);
        }
    }
    startAttack(target) {
        let isCrit = false;
        if (this.type === 'player' && this.isMelee) {
            const mult = this.championClass === 'windwalker' ? 0.8 : 0.4;
            const critChance = this.focus * mult;
            if (Math.random() * 100 < critChance) {
                isCrit = true;
            }
        }
        this.nextAttackCrit = isCrit;
        this.actionState = isCrit ? 'crit_attacking' : 'attacking';
        const attackDelay = 1.0 / this.attackSpeed;
        this.attackTimer = attackDelay;
        this.windupTimer = attackDelay * 0.25;
        this.hasDealtDamage = false;
        if (this.type === 'player') {
            console.log(`[ATTACK] ${this.type}(${this.id}) startAttack on ${target.type}(${target.id}) | delay=${attackDelay.toFixed(3)} windup=${this.windupTimer.toFixed(3)}`);
        }
    }
    executeAttack(target, gameEngine) {
        this.revealedTimer = 2.0; // Revealed when attacking
        if (this.type === 'player' || target.type === 'player') {
            console.log(`[ATTACK] ${this.type}(${this.id}) executeAttack on ${target.type}(${target.id}) | isMelee=${this.isMelee} hp=${target.hp}`);
        }
        if (this.type === 'bot' && this.championClass === 'ranger') {
            if (this.abilities.r.cd <= 0) {
                gameEngine.spawnProjectile(this, target, 'ult');
                this.abilities.r.cd = this.abilities.r.maxCd;
            }
            else if (this.abilities.w.cd <= 0) {
                gameEngine.spawnProjectile(this, target, 'volley');
                this.abilities.w.cd = this.abilities.w.maxCd;
            }
            else {
                gameEngine.spawnProjectile(this, target, 'normal');
            }
        }
        else if (this.isMelee) {
            let finalDamage = this.damage;
            let isCrit = this.nextAttackCrit;
            if (this.type === 'player') {
                if (isCrit) {
                    let critMult = this.championClass === 'windwalker' ? 1.8 : 2.0;
                    if (this.lastBreathBuffTime > 0) {
                        critMult += 0.35;
                    }
                    finalDamage *= critMult;
                    // Cleaned up screen-wide "Critical Hit!" broadcast message
                    gameEngine.triggerScreenShake(2.5);
                }
                this.focus = Math.min(this.maxFocus, this.focus + (isCrit ? 30 : 15));
            }
            target.takeDamage(finalDamage, isCrit, gameEngine, this);
            gameEngine.spawnParticle(target.pos, isCrit ? 0xe3242b : 0xffffff, isCrit ? 1.5 : 0.8, false);
        }
        else {
            if (this.type === 'player') {
                console.log(`[ATTACK] ${this.type}(${this.id}) spawning projectile at ${target.type}(${target.id})`);
            }
            gameEngine.spawnProjectile(this, target, 'normal');
        }
    }
    update(dt, gameEngine) {
        if (this.isDead)
            return;
        if (this.type === 'windwall') {
            this.windWallDuration -= dt;
            if (this.windWallDuration <= 0) {
                this.isDead = true;
            }
            return;
        }
        // Decrement revealed and aggro timers
        if (this.revealedTimer > 0)
            this.revealedTimer -= dt;
        if (this.aggroTimer > 0)
            this.aggroTimer -= dt;
        // Decrement and handle recall channeling
        if (this.recallTimer > 0) {
            if (this.moveTarget !== null || this.target !== null || this.isDashing || this.actionState === 'attacking' || this.actionState === 'crit_attacking') {
                this.recallTimer = 0;
            }
            else {
                this.recallTimer -= dt;
                if (this.recallTimer <= 0) {
                    this.recallTimer = 0;
                    const basePos = this.team === 'blue' ? { x: 0, y: 0, z: 365 } : { x: 0, y: 0, z: -365 };
                    this.pos.x = basePos.x;
                    this.pos.y = basePos.y;
                    this.pos.z = basePos.z;
                    this.moveTarget = null;
                    this.target = null;
                    gameEngine.spawnFloatingText("Recalled!", this.pos, 'heal');
                }
            }
        }
        // Check bush coordinates to set insideBushId
        this.insideBushId = null;
        for (const bush of constants_1.BUSHES) {
            if (Math.abs(this.pos.x - bush.x) < bush.w / 2 && Math.abs(this.pos.z - bush.z) < bush.d / 2) {
                this.insideBushId = bush.id;
                break;
            }
        }
        // Passive gold, XP & Fountain Healing for active players/bots
        if ((this.type === 'player' || this.type === 'bot') && !this.isDead) {
            this.gold += 2 * dt; // 2 gold per second
            this.gainXp(3 * dt, gameEngine); // 3 XP per second
            // Fountain Healing (within 45 units of spawn base)
            const basePos = this.team === 'blue' ? { x: 0, z: 350 } : { x: 0, z: -350 };
            const distToBase = Math.sqrt((this.pos.x - basePos.x) ** 2 + (this.pos.z - basePos.z) ** 2);
            if (distToBase < 45) {
                this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.15 * dt); // 15% HP per second
                this.focus = 0; // Lock Focus/Flow bar to 0 while in base for all champions
            }
        }
        // Handle slow and speed boost
        let speedMultiplier = 1.0;
        if (this.slowTime > 0) {
            this.slowTime -= dt;
            speedMultiplier *= 0.4;
        }
        if (this.speedBoostTime > 0) {
            this.speedBoostTime -= dt;
            speedMultiplier *= 1.3;
        }
        this.speed = this.baseSpeed * speedMultiplier;
        // Cooldown timers
        if (this.attackTimer > 0)
            this.attackTimer -= dt;
        if (this.type === 'player' || this.type === 'bot') {
            if (this.abilities.q.cd > 0)
                this.abilities.q.cd -= dt;
            if (this.abilities.w.cd > 0)
                this.abilities.w.cd -= dt;
            if (this.abilities.e.cd > 0)
                this.abilities.e.cd -= dt;
            if (this.abilities.r.cd > 0)
                this.abilities.r.cd -= dt;
            if (this.summoners.d.cd > 0)
                this.summoners.d.cd -= dt;
            if (this.summoners.f.cd > 0)
                this.summoners.f.cd -= dt;
            // Update per-target Sweeping Blade cooldowns
            for (const [entId, time] of this.dashedTargets.entries()) {
                const nextTime = time - dt;
                if (nextTime <= 0) {
                    this.dashedTargets.delete(entId);
                }
                else {
                    this.dashedTargets.set(entId, nextTime);
                }
            }
            if (this.sweepingBladeStackTimer > 0) {
                this.sweepingBladeStackTimer -= dt;
                if (this.sweepingBladeStackTimer <= 0) {
                    this.sweepingBladeStacks = 0;
                }
            }
            if (this.lastBreathBuffTime > 0) {
                this.lastBreathBuffTime -= dt;
            }
            if (this.activeUltTimer > 0) {
                const prevTimer = this.activeUltTimer;
                this.activeUltTimer -= dt;
                const thresholds = [
                    { time: 0.8, dmgPct: 0.15, text: "SLASH!", crit: false, shake: 0.8 },
                    { time: 0.6, dmgPct: 0.15, text: "SLASH!", crit: false, shake: 0.8 },
                    { time: 0.4, dmgPct: 0.15, text: "SLASH!", crit: false, shake: 0.8 },
                    { time: 0.2, dmgPct: 0.15, text: "SLASH!", crit: false, shake: 0.8 },
                    { time: 0.0, dmgPct: 0.40, text: "SLICED!", crit: true, shake: 2.0 }
                ];
                for (const th of thresholds) {
                    if (prevTimer > th.time && this.activeUltTimer <= th.time) {
                        const dmg = this.activeUltTotalDamage * th.dmgPct;
                        for (const targetId of this.activeUltTargetIds) {
                            const target = gameEngine.entities.find((e) => e.id === targetId);
                            if (target && !target.isDead) {
                                target.takeDamage(dmg, th.crit, gameEngine, this);
                                gameEngine.spawnParticle(target.pos, 0x00f2fe, 1.5, false);
                                gameEngine.spawnFloatingText(th.text, target.pos, th.crit ? 'crit' : 'normal');
                                gameEngine.triggerScreenShake(th.shake);
                            }
                        }
                    }
                }
            }
            if (this.championClass === 'windwalker') {
                if (this.windwalkerQTimer > 0) {
                    this.windwalkerQTimer -= dt;
                    if (this.windwalkerQTimer <= 0) {
                        this.windwalkerQStacks = 0;
                    }
                }
            }
        }
        // Parabolic knockup calculation or smooth gravity descent
        if (this.knockupDuration > 0 && this.stunTime > 0) {
            const progress = Math.max(0, Math.min(1.0, (this.knockupDuration - this.stunTime) / this.knockupDuration));
            this.pos.y = 6.0 * 4 * progress * (1 - progress); // 6.0 units peak height
        }
        else {
            this.knockupDuration = 0;
            if (this.pos.y > 0) {
                if (this.stunTime <= 0 && this.actionState !== 'crit_attacking') {
                    this.pos.y = Math.max(0, this.pos.y - 45 * dt); // Fall back to the ground
                }
            }
        }
        // Handle stun
        if (this.stunTime > 0) {
            this.stunTime -= dt;
            if (this.stunTime <= 0) {
                this.stunTime = 0;
            }
            else {
                this.actionState = 'idle';
                this.isDashing = false;
                this.bufferedEQCast = null; // Interrupt EQ combo if stunned!
                return;
            }
        }
        // Handle Player / Bot Dash
        if ((this.type === 'player' || this.type === 'bot') && this.isDashing && this.dashTarget) {
            this.actionState = 'idle';
            this.dashTime -= dt;
            if (this.championClass === 'windwalker') {
                const dx = this.dashTarget.x - this.pos.x;
                const dz = this.dashTarget.z - this.pos.z;
                this.rotationY = Math.atan2(dx, dz);
            }
            else {
                this.rotationY += 25 * dt;
            }
            const dx = this.dashTarget.x - this.pos.x;
            const dz = this.dashTarget.z - this.pos.z;
            const dist = Math.sqrt(dx * dx + dz * dz);
            if (dist > 2 && this.dashTime > 0) {
                const moveStep = 80 * dt;
                this.pos.x += (dx / dist) * moveStep;
                this.pos.z += (dz / dist) * moveStep;
                if (this.championClass === 'windwalker') {
                    if (Math.random() < 0.35) {
                        gameEngine.spawnParticle({
                            x: this.pos.x - (dx / dist) * 2,
                            y: 5.5,
                            z: this.pos.z - (dz / dist) * 2
                        }, 0x00f2fe, 0.6, false);
                    }
                }
                // Deal dash damage to enemies hit
                if (this.championClass !== 'windwalker') {
                    for (const ent of gameEngine.entities) {
                        if (ent.team !== this.team && !ent.isDead && ent.type !== 'tower' && ent.type !== 'base' && ent.type !== 'windwall') {
                            const entDist = Math.sqrt((ent.pos.x - this.pos.x) ** 2 + (ent.pos.z - this.pos.z) ** 2);
                            if (!this.hitByDash.has(ent.id) && entDist < this.radius + ent.radius + 6) {
                                const dashDmgMult = 1.5 + (this.abilities.e.rank - 1) * 0.2;
                                ent.takeDamage(this.damage * dashDmgMult, false, gameEngine, this);
                                this.hitByDash.add(ent.id);
                                gameEngine.triggerScreenShake(1.0);
                                gameEngine.spawnParticle(ent.pos, 0xffaa00, 1.2, false);
                            }
                        }
                    }
                }
            }
            else {
                this.isDashing = false;
                this.rotationY = 0;
                this.dashTarget = null;
                if (this.bufferedEQCast) {
                    gameEngine.executeBufferedEQ(this);
                }
            }
            return;
        }
        // Process buffered ability if not stunned and not dashing
        if (this.stunTime <= 0 && !this.isDashing && this.bufferedAbility) {
            const now = Date.now();
            if (now - this.bufferedAbility.timestamp < 500) {
                gameEngine.executeAbilityCast(this, this.bufferedAbility.key, this.bufferedAbility.cursorX, this.bufferedAbility.cursorZ);
            }
            this.bufferedAbility = null;
        }
        // AI controls behaviors for bots and minions
        if (this.type !== 'player') {
            this.aIBehavior(gameEngine);
        }
        // Clear target if target dies or goes out of vision
        if (this.target) {
            const isFriendly = this.target.team === this.team;
            const canSee = isFriendly ||
                this.target.insideBushId === null ||
                this.target.insideBushId === this.insideBushId ||
                this.target.revealedTimer > 0;
            if (this.target.isDead || !canSee) {
                this.target = null;
                if (this.actionState === 'attacking' || this.actionState === 'crit_attacking') {
                    this.actionState = 'idle';
                }
            }
        }
        // Attack state update
        if (this.actionState === 'attacking' || this.actionState === 'crit_attacking' || this.actionState === 'thrusting') {
            if (!this.hasDealtDamage) {
                this.windupTimer -= dt;
                if (this.target) {
                    const dx = this.target.pos.x - this.pos.x;
                    const dz = this.target.pos.z - this.pos.z;
                    this.rotationY = Math.atan2(dx, dz);
                }
                if (this.windupTimer <= 0) {
                    if (this.target && !this.target.isDead) {
                        const dist = Math.sqrt((this.target.pos.x - this.pos.x) ** 2 + (this.target.pos.z - this.pos.z) ** 2);
                        const effectiveRange = this.range + this.radius + this.target.radius;
                        if (dist <= effectiveRange + 2) {
                            this.executeAttack(this.target, gameEngine);
                            this.hasDealtDamage = true;
                        }
                        else {
                            // Target walked out of range during windup — chase instead of wasting attack
                            if (this.type === 'player') {
                                console.log(`[ATTACK] ${this.type}(${this.id}) target out of execute range (${dist.toFixed(1)} > ${(effectiveRange + 2).toFixed(1)}), chasing`);
                            }
                            this.actionState = 'moving';
                            this.attackTimer = 0;
                            this.hasDealtDamage = true;
                        }
                    }
                    else {
                        this.hasDealtDamage = true;
                    }
                }
            }
            else {
                if (this.attackTimer <= 0) {
                    this.actionState = 'idle';
                }
            }
        }
        else {
            // Idle or moving state
            let wantsToMove = false;
            let moveDest = null;
            let isKiting = false;
            if (this.type === 'bot' && this.target) {
                const dist = Math.sqrt((this.target.pos.x - this.pos.x) ** 2 + (this.target.pos.z - this.pos.z) ** 2);
                if (dist < this.range - 10) {
                    isKiting = true;
                }
            }
            if (this.target) {
                const dist = Math.sqrt((this.target.pos.x - this.pos.x) ** 2 + (this.target.pos.z - this.pos.z) ** 2);
                const effectiveRange = this.range + this.radius + this.target.radius;
                if (dist <= effectiveRange && !isKiting) {
                    if (this.attackTimer <= 0) {
                        this.startAttack(this.target);
                    }
                    else {
                        const dx = this.target.pos.x - this.pos.x;
                        const dz = this.target.pos.z - this.pos.z;
                        this.rotationY = Math.atan2(dx, dz);
                        this.actionState = 'idle';
                    }
                }
                else {
                    wantsToMove = true;
                    if (isKiting) {
                        const dx = this.pos.x - this.target.pos.x;
                        const dz = this.pos.z - this.target.pos.z;
                        const len = Math.sqrt(dx * dx + dz * dz) || 1;
                        moveDest = {
                            x: this.pos.x + (dx / len) * 15,
                            y: 0,
                            z: this.pos.z + (dz / len) * 15
                        };
                    }
                    else {
                        if (this.type === 'minion' && this.target.type === 'base') {
                            moveDest = { x: this.pos.x, y: 0, z: this.target.pos.z };
                        }
                        else {
                            moveDest = this.target.pos;
                        }
                    }
                }
            }
            else if (this.moveTarget) {
                wantsToMove = true;
                moveDest = this.moveTarget;
            }
            if (wantsToMove && moveDest) {
                this.actionState = 'moving';
                this.moveTowards(moveDest, dt);
            }
            else if (!this.actionState.endsWith('attacking')) {
                this.actionState = 'idle';
            }
        }
        // Collision avoidance with other entities (so they don't overlap)
        // Disabled during attack animation to prevent being pushed out of range
        if (this.speed > 0 && !this.actionState.endsWith('attacking') && this.actionState !== 'thrusting') {
            for (const other of gameEngine.entities) {
                if (other === this || other.isDead)
                    continue;
                const dx = this.pos.x - other.pos.x;
                const dz = this.pos.z - other.pos.z;
                const dist = Math.sqrt(dx * dx + dz * dz);
                if (other.type === 'tower' || other.type === 'base') {
                    const minSpace = this.radius + other.radius + 1.0;
                    if (dist < minSpace) {
                        // Immediate snap resolution for static structures to prevent bounce/rubberbanding
                        const pushLen = dist || 1;
                        this.pos.x = other.pos.x + (dx / pushLen) * minSpace;
                        this.pos.z = other.pos.z + (dz / pushLen) * minSpace;
                    }
                }
                else {
                    // Dynamic units (players, bots, minions) - allow significant overlap
                    const minSpace = (this.radius + other.radius) * 0.5;
                    if (dist < minSpace) {
                        // Soft push for dynamic units
                        let pushX = dx;
                        let pushZ = dz;
                        if (dist === 0) {
                            pushX = Math.random() - 0.5;
                            pushZ = Math.random() - 0.5;
                        }
                        const pushLen = Math.sqrt(pushX * pushX + pushZ * pushZ) || 1;
                        this.pos.x += (pushX / pushLen) * 10 * dt;
                        this.pos.z += (pushZ / pushLen) * 10 * dt;
                    }
                }
            }
        }
    }
    aIBehavior(gameEngine) {
        if (this.type === 'base') {
            this.target = null;
            this.moveTarget = null;
            this.rotationY = 0;
            return;
        }
        // Don't change target during an active attack windup
        if (this.actionState.endsWith('attacking') && !this.hasDealtDamage && this.target && !this.target.isDead) {
            return;
        }
        // For minions: respect active champion aggro sticky timer
        if (this.type === 'minion' && this.target && !this.target.isDead && this.aggroTimer > 0) {
            const dist = Math.sqrt((this.target.pos.x - this.pos.x) ** 2 + (this.target.pos.z - this.pos.z) ** 2);
            if (dist <= 70) {
                const canSee = this.target.insideBushId === null ||
                    this.target.insideBushId === this.insideBushId ||
                    this.target.revealedTimer > 0;
                if (canSee) {
                    return;
                }
            }
            this.aggroTimer = 0; // Lost range or visibility, reset aggro
        }
        if (this.type === 'tower') {
            // 1. Keep current valid target if it is still alive and in range (stickiness)
            if (this.target && !this.target.isDead) {
                const dist = Math.sqrt((this.target.pos.x - this.pos.x) ** 2 + (this.target.pos.z - this.pos.z) ** 2);
                if (dist <= this.range + this.radius + this.target.radius) {
                    // Double check if target is visible (if it's a champion that went into a bush)
                    const canSee = this.target.insideBushId === null ||
                        this.target.insideBushId === this.insideBushId ||
                        this.target.revealedTimer > 0;
                    if (canSee) {
                        return;
                    }
                }
            }
            // 2. Prioritize enemy champions attacking allied champions in range
            let priorityThreat = null;
            let minDistPriority = Infinity;
            for (const ent of gameEngine.entities) {
                if (ent.team === this.team && !ent.isDead && (ent.type === 'player' || ent.type === 'bot')) {
                    const distToAlly = Math.sqrt((ent.pos.x - this.pos.x) ** 2 + (ent.pos.z - this.pos.z) ** 2);
                    if (distToAlly <= this.range + this.radius + ent.radius) {
                        const now = Date.now();
                        for (const [attackerId, dmgTime] of ent.recentDamagers.entries()) {
                            if (now - dmgTime <= 4000) { // 4 second window
                                const attacker = gameEngine.entities.find((e) => e.id === attackerId);
                                if (attacker && !attacker.isDead && attacker.team !== this.team) {
                                    const canSee = attacker.insideBushId === null ||
                                        attacker.insideBushId === this.insideBushId ||
                                        attacker.revealedTimer > 0;
                                    if (canSee) {
                                        const distToAttacker = Math.sqrt((attacker.pos.x - this.pos.x) ** 2 + (attacker.pos.z - this.pos.z) ** 2);
                                        if (distToAttacker <= this.range + this.radius + attacker.radius) {
                                            if (distToAttacker < minDistPriority) {
                                                minDistPriority = distToAttacker;
                                                priorityThreat = attacker;
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
            if (priorityThreat) {
                this.target = priorityThreat;
                return;
            }
            // 3. Otherwise, target closest enemy minion, or 4. closest enemy champion
            let closestMinion = null;
            let minMinionDist = Infinity;
            let closestHero = null;
            let minHeroDist = Infinity;
            for (const ent of gameEngine.entities) {
                if (ent.team !== this.team && !ent.isDead && ent.type !== 'windwall') {
                    const canSee = ent.insideBushId === null ||
                        ent.insideBushId === this.insideBushId ||
                        ent.revealedTimer > 0;
                    if (!canSee)
                        continue;
                    const dist = Math.sqrt((ent.pos.x - this.pos.x) ** 2 + (ent.pos.z - this.pos.z) ** 2);
                    const inRange = dist <= this.range + this.radius + ent.radius;
                    if (inRange) {
                        if (ent.type === 'minion') {
                            if (dist < minMinionDist) {
                                minMinionDist = dist;
                                closestMinion = ent;
                            }
                        }
                        else if (ent.type === 'player' || ent.type === 'bot') {
                            if (dist < minHeroDist) {
                                minHeroDist = dist;
                                closestHero = ent;
                            }
                        }
                    }
                }
            }
            if (closestMinion) {
                this.target = closestMinion;
            }
            else if (closestHero) {
                this.target = closestHero;
            }
            else {
                this.target = null;
            }
            return;
        }
        // Default AI Behavior for minions/bots
        let closestThreat = null;
        let minDist = Infinity;
        for (const ent of gameEngine.entities) {
            if (ent.team !== this.team && !ent.isDead && ent.type !== 'windwall') {
                const canSee = ent.insideBushId === null ||
                    ent.insideBushId === this.insideBushId ||
                    ent.revealedTimer > 0;
                if (!canSee)
                    continue;
                const dist = Math.sqrt((ent.pos.x - this.pos.x) ** 2 + (ent.pos.z - this.pos.z) ** 2);
                const aggroRange = 70;
                if (dist < minDist && dist <= aggroRange) {
                    minDist = dist;
                    closestThreat = ent;
                }
            }
        }
        if (closestThreat) {
            this.target = closestThreat;
        }
        else {
            if (this.type === 'minion' || this.type === 'bot') {
                const enemyBase = gameEngine.entities.find((e) => e.type === 'base' && e.team !== this.team);
                this.target = enemyBase || null;
            }
            else {
                this.target = null;
            }
        }
        if (this.type === 'bot' && this.championClass === 'knight') {
            if (this.hp / this.maxHp < 0.4 && this.abilities.q.cd <= 0) {
                this.heal(150, gameEngine);
                this.abilities.q.cd = this.abilities.q.maxCd;
            }
            if (this.target && this.abilities.w.cd <= 0) {
                const dist = Math.sqrt((this.target.pos.x - this.pos.x) ** 2 + (this.target.pos.z - this.pos.z) ** 2);
                if (dist < 50) {
                    gameEngine.executeAbilityCast(this, 'W');
                }
            }
        }
        else if (this.type === 'bot' && this.championClass === 'windwalker') {
            // Windwalker Bot AI
            if (this.target) {
                const dist = Math.sqrt((this.target.pos.x - this.pos.x) ** 2 + (this.target.pos.z - this.pos.z) ** 2);
                // Use R if target is airborne
                if (this.abilities.r.cd <= 0 && this.target.knockupDuration > 0 && dist < 70) {
                    gameEngine.executeAbilityCast(this, 'R', this.target.pos.x, this.target.pos.z);
                }
                // Use E to gap close / damage
                if (this.abilities.e.cd <= 0 && dist > 15 && dist < 40) {
                    gameEngine.executeAbilityCast(this, 'E', this.target.pos.x, this.target.pos.z);
                }
                // Use Q (Steel Tempest / Tornado)
                if (this.abilities.q.cd <= 0 && dist < 35) {
                    gameEngine.executeAbilityCast(this, 'Q', this.target.pos.x, this.target.pos.z);
                }
                // Use W Wind Wall if targeted by tower or taking ranged damage
                if (this.abilities.w.cd <= 0 && dist > 20 && dist < 65) {
                    gameEngine.executeAbilityCast(this, 'W', this.target.pos.x, this.target.pos.z);
                }
            }
        }
    }
    moveTowards(dest, dt) {
        const dx = dest.x - this.pos.x;
        const dz = dest.z - this.pos.z;
        const dist = Math.sqrt(dx * dx + dz * dz);
        if (dist > 1.0) {
            const targetRotY = Math.atan2(dx, dz);
            // Smoothly interpolate rotationY (turn rate of 15 rad/sec)
            let rotDiff = targetRotY - this.rotationY;
            while (rotDiff < -Math.PI)
                rotDiff += Math.PI * 2;
            while (rotDiff > Math.PI)
                rotDiff -= Math.PI * 2;
            this.rotationY += rotDiff * (1.0 - Math.exp(-15 * dt));
            // Smooth direction vector based on current rotation
            const moveX = Math.sin(this.rotationY);
            const moveZ = Math.cos(this.rotationY);
            const step = this.speed * dt;
            this.pos.x += moveX * step;
            this.pos.z += moveZ * step;
            if (this.championClass === 'windwalker') {
                this.focus = Math.min(this.maxFocus, this.focus + step * 0.35);
            }
            // Restrict within the lane limits (prevent clipping into low grass hills starting at absX = 32.5)
            const limitX = 32.5 - this.radius - 0.2;
            this.pos.x = Math.max(-limitX, Math.min(limitX, this.pos.x));
        }
        else if (this.type === 'player' && this.moveTarget) {
            this.moveTarget = null;
        }
    }
}
exports.Entity = Entity;
