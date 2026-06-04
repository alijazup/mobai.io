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
    name;
    abilities = {
        q: { cd: 0, maxCd: 12 },
        w: { cd: 0, maxCd: 14 },
        e: { cd: 0, maxCd: 9 },
        r: { cd: 0, maxCd: 80 }
    };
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
        this.attackSpeed = type === 'player' ? 1.3 : (type === 'bot' ? 0.9 : 0.7);
        if (type === 'player') {
            this.isMelee = true;
        }
        if (type === 'bot') {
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
            level: this.level,
            xp: this.xp,
            maxXp: this.maxXp,
            gold: this.gold,
            abilities: {
                q: { cd: this.abilities.q.cd, maxCd: this.abilities.q.maxCd },
                w: { cd: this.abilities.w.cd, maxCd: this.abilities.w.maxCd },
                e: { cd: this.abilities.e.cd, maxCd: this.abilities.e.maxCd },
                r: { cd: this.abilities.r.cd, maxCd: this.abilities.r.maxCd }
            },
            hasTarget: this.target !== null,
            targetId: this.target ? this.target.id : null,
            name: this.name
        };
    }
    takeDamage(amount, isCrit = false, gameEngine) {
        if (this.isDead)
            return;
        if (this.isInvincible && this.hp - amount <= 0) {
            this.hp = 1;
        }
        else {
            this.hp -= amount;
        }
        // Spawn floating text on server, which will be synced
        gameEngine.spawnFloatingText(Math.ceil(amount).toString(), this.pos, isCrit ? 'crit' : 'normal');
        if (this.hp <= 0) {
            this.die(gameEngine);
        }
    }
    heal(amount, gameEngine) {
        if (this.isDead)
            return;
        this.hp = Math.min(this.maxHp, this.hp + amount);
        gameEngine.spawnFloatingText("+" + Math.ceil(amount), this.pos, 'heal');
    }
    die(gameEngine) {
        this.isDead = true;
        this.hp = 0;
        // Distribute rewards to enemy team
        if (this.team === 'red') {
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
                // Distribute to all blue players
                gameEngine.distributeReward(rewardGold, rewardXp, this.pos);
            }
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
        this.actionState = 'attacking';
        const attackDelay = 1.0 / this.attackSpeed;
        this.attackTimer = attackDelay;
        this.windupTimer = attackDelay * 0.25;
        this.hasDealtDamage = false;
    }
    executeAttack(target, gameEngine) {
        if (this.type === 'bot') {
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
            let isCrit = false;
            if (this.type === 'player') {
                const critChance = this.focus * 0.4;
                if (Math.random() * 100 < critChance) {
                    finalDamage *= 2;
                    isCrit = true;
                    gameEngine.broadcastMessage("Kritični Udarac!", 400);
                    // Apply screen shake trigger in klijent
                    gameEngine.triggerScreenShake(2.5);
                }
                this.focus = Math.min(this.maxFocus, this.focus + (isCrit ? 30 : 15));
            }
            target.takeDamage(finalDamage, isCrit, gameEngine);
            gameEngine.spawnParticle(target.pos, isCrit ? 0xe3242b : 0xffffff, isCrit ? 1.5 : 0.8, false);
        }
        else {
            gameEngine.spawnProjectile(this, target, 'normal');
        }
    }
    update(dt, gameEngine) {
        if (this.isDead)
            return;
        // Handle stun
        if (this.stunTime > 0) {
            this.stunTime -= dt;
            if (this.stunTime <= 0) {
                this.stunTime = 0;
            }
            else {
                this.actionState = 'idle';
                this.isDashing = false;
                return;
            }
        }
        // Handle slow
        if (this.slowTime > 0) {
            this.slowTime -= dt;
            this.speed = this.baseSpeed * 0.4;
        }
        else {
            this.speed = this.baseSpeed;
        }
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
        }
        // Handle Player Dash
        if (this.type === 'player' && this.isDashing && this.dashTarget) {
            this.actionState = 'idle';
            this.dashTime -= dt;
            this.rotationY += 25 * dt;
            const dx = this.dashTarget.x - this.pos.x;
            const dz = this.dashTarget.z - this.pos.z;
            const dist = Math.sqrt(dx * dx + dz * dz);
            if (dist > 2 && this.dashTime > 0) {
                const moveStep = 80 * dt;
                this.pos.x += (dx / dist) * moveStep;
                this.pos.z += (dz / dist) * moveStep;
                // Deal dash damage to enemies hit
                for (const ent of gameEngine.entities) {
                    if (ent.team !== this.team && !ent.isDead && ent.type !== 'tower' && ent.type !== 'base') {
                        const entDist = Math.sqrt((ent.pos.x - this.pos.x) ** 2 + (ent.pos.z - this.pos.z) ** 2);
                        if (!this.hitByDash.has(ent.id) && entDist < this.radius + ent.radius + 6) {
                            ent.takeDamage(this.damage * 1.5, false, gameEngine);
                            this.hitByDash.add(ent.id);
                            gameEngine.triggerScreenShake(1.0);
                            gameEngine.spawnParticle(ent.pos, 0xffaa00, 1.2, false);
                        }
                    }
                }
            }
            else {
                this.isDashing = false;
                this.rotationY = 0;
                this.dashTarget = null;
            }
            return;
        }
        // AI controls behaviors for bots and minions
        if (this.type !== 'player') {
            this.aIBehavior(gameEngine);
        }
        // Clear target if target dies
        if (this.target && this.target.isDead) {
            this.target = null;
            if (this.actionState === 'attacking')
                this.actionState = 'idle';
        }
        // Attack state update
        if (this.actionState === 'attacking') {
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
                        if (dist <= this.range + 2) {
                            this.executeAttack(this.target, gameEngine);
                        }
                    }
                    this.hasDealtDamage = true;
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
                if (dist <= this.range && !isKiting) {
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
                        moveDest = this.target.pos;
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
            else if (this.actionState !== 'attacking') {
                this.actionState = 'idle';
            }
        }
        // Collision avoidance with other entities (so they don't overlap)
        if (this.speed > 0) {
            for (const other of gameEngine.entities) {
                if (other === this || other.isDead)
                    continue;
                const dx = this.pos.x - other.pos.x;
                const dz = this.pos.z - other.pos.z;
                const dist = Math.sqrt(dx * dx + dz * dz);
                const minSpace = this.radius + other.radius + 1.0;
                if (dist < minSpace) {
                    let pushX = dx;
                    let pushZ = dz;
                    if (dist === 0) {
                        pushX = Math.random() - 0.5;
                        pushZ = Math.random() - 0.5;
                    }
                    const pushLen = Math.sqrt(pushX * pushX + pushZ * pushZ) || 1;
                    this.pos.x += (pushX / pushLen) * 20 * dt;
                    this.pos.z += (pushZ / pushLen) * 20 * dt;
                }
            }
        }
    }
    aIBehavior(gameEngine) {
        let closestThreat = null;
        let minDist = Infinity;
        for (const ent of gameEngine.entities) {
            if (ent.team !== this.team && !ent.isDead) {
                const dist = Math.sqrt((ent.pos.x - this.pos.x) ** 2 + (ent.pos.z - this.pos.z) ** 2);
                const aggroRange = (this.type === 'tower') ? this.range : 70;
                if (dist < minDist && dist <= aggroRange) {
                    minDist = dist;
                    closestThreat = ent;
                }
            }
        }
        if (closestThreat) {
            this.target = closestThreat;
        }
        else if (this.type === 'minion' || this.type === 'bot') {
            const enemyBase = gameEngine.entities.find((e) => e.type === 'base' && e.team !== this.team);
            this.target = enemyBase || null;
        }
    }
    moveTowards(dest, dt) {
        const dx = dest.x - this.pos.x;
        const dz = dest.z - this.pos.z;
        const dist = Math.sqrt(dx * dx + dz * dz);
        if (dist > 1.0) {
            const step = this.speed * dt;
            this.pos.x += (dx / dist) * step;
            this.pos.z += (dz / dist) * step;
            // Restrict within the bridge limits (BRIDGE_WIDTH)
            const limitX = (90 / 2) - this.radius - 2;
            this.pos.x = Math.max(-limitX, Math.min(limitX, this.pos.x));
            this.rotationY = Math.atan2(dx, dz);
        }
        else if (this.type === 'player' && this.moveTarget) {
            this.moveTarget = null;
        }
    }
}
exports.Entity = Entity;
