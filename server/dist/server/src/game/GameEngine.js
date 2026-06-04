"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.GameEngine = void 0;
const Entity_1 = require("./Entity");
const constants_1 = require("../../../shared/constants");
class GameEngine {
    entities = [];
    projectiles = [];
    floatingTexts = [];
    particles = [];
    lobbyBots = [];
    spawnTimer = 0;
    gameOver = false;
    winningTeam = null;
    firstBloodOccurred = false;
    // Queues of effects to trigger on clients
    messageBroadcasts = [];
    screenShakeTriggers = [];
    constructor() {
        this.initMap();
    }
    initMap() {
        this.entities = [];
        this.projectiles = [];
        this.floatingTexts = [];
        this.particles = [];
        this.gameOver = false;
        this.winningTeam = null;
        this.spawnTimer = 0;
        // Create bases
        this.createEntity('base', 'blue', 0, constants_1.BRIDGE_LENGTH / 2 - 25);
        this.createEntity('base', 'red', 0, -constants_1.BRIDGE_LENGTH / 2 + 25);
        // Create towers
        this.createEntity('tower', 'blue', -16, constants_1.BRIDGE_LENGTH / 2 - 65);
        this.createEntity('tower', 'blue', 16, constants_1.BRIDGE_LENGTH / 2 - 65);
        this.createEntity('tower', 'red', -16, -constants_1.BRIDGE_LENGTH / 2 + 65);
        this.createEntity('tower', 'red', 16, -constants_1.BRIDGE_LENGTH / 2 + 65);
        this.createEntity('tower', 'blue', 0, constants_1.BRIDGE_LENGTH / 2 - 160);
        this.createEntity('tower', 'red', 0, -constants_1.BRIDGE_LENGTH / 2 + 160);
        this.createEntity('tower', 'blue', 0, constants_1.BRIDGE_LENGTH / 2 - 270);
        this.createEntity('tower', 'red', 0, -constants_1.BRIDGE_LENGTH / 2 + 270);
        // Spawn first minion wave and bots
        this.spawnMinionWave();
    }
    createEntity(type, team, x, z, id, name, championClass) {
        const entityId = id || Math.random().toString(36).substr(2, 9);
        const newEnt = new Entity_1.Entity(entityId, type, team, x, z, name);
        if (championClass) {
            newEnt.championClass = championClass;
            if (type === 'bot' || type === 'player') {
                newEnt.isMelee = championClass !== 'ranger';
                newEnt.range = championClass === 'knight' ? 8.6 : (championClass === 'windwalker' ? 9.6 : 38.0);
                newEnt.maxHp = championClass === 'knight' ? 1200 : (championClass === 'windwalker' ? 1000 : 900);
                newEnt.hp = newEnt.maxHp;
                newEnt.damage = championClass === 'knight' ? 110 : (championClass === 'windwalker' ? 95 : 75);
                newEnt.attackSpeed = championClass === 'knight' ? 1.3 : (championClass === 'windwalker' ? 1.45 : 0.9);
            }
        }
        this.entities.push(newEnt);
        return newEnt;
    }
    removeEntity(id) {
        this.entities = this.entities.filter(e => e.id !== id);
    }
    getUpdateState() {
        const blueBase = this.entities.find(e => e.type === 'base' && e.team === 'blue');
        const redBase = this.entities.find(e => e.type === 'base' && e.team === 'red');
        return {
            entities: this.entities.map(e => e.toState()),
            projectiles: this.projectiles,
            floatingTexts: this.floatingTexts,
            particles: this.particles,
            blueBaseHp: blueBase ? blueBase.hp : 0,
            redBaseHp: redBase ? redBase.hp : 0,
            gameOver: this.gameOver,
            winningTeam: this.winningTeam,
            spawnTimer: this.spawnTimer
        };
    }
    pullScreenShakes() {
        const shakes = [...this.screenShakeTriggers];
        this.screenShakeTriggers = [];
        return shakes;
    }
    pullMessages() {
        const msgs = [...this.messageBroadcasts];
        this.messageBroadcasts = [];
        return msgs;
    }
    update(dt) {
        if (this.gameOver)
            return;
        // Handle minion wave timer
        this.spawnTimer -= dt;
        if (this.spawnTimer <= 0) {
            this.spawnMinionWave();
            this.spawnTimer = constants_1.SPAWN_WAVE_INTERVAL;
        }
        // Update entities
        for (let i = this.entities.length - 1; i >= 0; i--) {
            const ent = this.entities[i];
            if (ent.isDead) {
                if (ent.type === 'minion' || ent.type === 'tower' || ent.type === 'windwall') {
                    this.entities.splice(i, 1);
                }
            }
            else {
                ent.update(dt, this);
            }
        }
        // Update projectiles
        for (let i = this.projectiles.length - 1; i >= 0; i--) {
            const p = this.projectiles[i];
            // Wind Wall Interception Check
            let blockedByWindwall = false;
            for (const ent of this.entities) {
                if (ent.type === 'windwall' && ent.team !== p.sourceTeam && !ent.isDead) {
                    const L = 24; // Wind Wall length
                    const rad = ent.rotationY;
                    const sVal = Math.sin(rad);
                    const cVal = Math.cos(rad);
                    const ax = ent.pos.x - cVal * L / 2;
                    const az = ent.pos.z - sVal * L / 2;
                    const bx = ent.pos.x + cVal * L / 2;
                    const bz = ent.pos.z + sVal * L / 2;
                    const dist = this.getDistanceToSegment(p.pos.x, p.pos.z, ax, az, bx, bz);
                    if (dist < 4.0) { // Collision thickness
                        blockedByWindwall = true;
                        this.spawnParticle(p.pos, 0x00f2fe, 1.0, false);
                        break;
                    }
                }
            }
            if (blockedByWindwall) {
                this.projectiles.splice(i, 1);
                continue;
            }
            if (p.isSkillshot && p.dirX !== undefined && p.dirZ !== undefined) {
                const step = p.speed * dt;
                p.pos.x += p.dirX * step;
                p.pos.z += p.dirZ * step;
                p.distanceTraveled = (p.distanceTraveled || 0) + step;
                const maxRange = p.maxRange || 350;
                if (p.distanceTraveled > maxRange) {
                    this.projectiles.splice(i, 1);
                    continue;
                }
                let hit = false;
                for (const ent of this.entities) {
                    if (ent.team !== p.sourceTeam && !ent.isDead && ent.type !== 'tower' && ent.type !== 'base') {
                        const dx = ent.pos.x - p.pos.x;
                        const dz = ent.pos.z - p.pos.z;
                        const dist = Math.sqrt(dx * dx + dz * dz);
                        if (dist < ent.radius + 1.5) {
                            if (p.projType === 'tornado') {
                                if (!p.hitEntityIds)
                                    p.hitEntityIds = [];
                                if (p.hitEntityIds.includes(ent.id)) {
                                    continue;
                                }
                                p.hitEntityIds.push(ent.id);
                            }
                            const sourceEnt = this.entities.find(e => e.id === p.sourceId);
                            const isCrit = p.isCrit || false;
                            ent.takeDamage(p.damage, isCrit, this, sourceEnt);
                            if (p.projType === 'ult') {
                                ent.stunTime = 2.0;
                                if (ent.type === 'player' || ent.type === 'bot') {
                                    this.spawnFloatingText("STUNNED", ent.pos, 'normal');
                                }
                                hit = true;
                            }
                            else if (p.projType === 'tornado') {
                                ent.stunTime = 1.2;
                                if (ent.type === 'player' || ent.type === 'bot' || ent.type === 'minion') {
                                    ent.pos.y = 0;
                                    ent.knockupDuration = 1.2;
                                    if (isCrit) {
                                        this.triggerScreenShake(2.0);
                                        this.spawnFloatingText("TORNADO CRIT", ent.pos, 'crit');
                                    }
                                    else {
                                        this.spawnFloatingText("KNOCKUP", ent.pos, 'normal');
                                    }
                                }
                            }
                            this.spawnParticle(ent.pos, isCrit ? 0xe3242b : 0x00ffff, isCrit ? 2.2 : 1.5, false);
                            if (p.projType !== 'tornado') {
                                hit = true;
                                break;
                            }
                        }
                    }
                }
                if (hit) {
                    this.projectiles.splice(i, 1);
                }
            }
            else {
                const target = this.entities.find(e => e.id === p.targetId);
                if (!target || target.isDead) {
                    this.projectiles.splice(i, 1);
                    continue;
                }
                // Move projectile towards target pos (offset by y model height)
                const dx = target.pos.x - p.pos.x;
                const dz = target.pos.z - p.pos.z;
                const dist = Math.sqrt(dx * dx + dz * dz);
                if (dist < 3.5) {
                    // Hit!
                    const sourceEnt = this.entities.find(e => e.id === p.sourceId);
                    target.takeDamage(p.damage, false, this, sourceEnt);
                    // Apply projectile effects
                    if (p.projType === 'ult' && target.type !== 'tower' && target.type !== 'base') {
                        target.stunTime = 2.0;
                        if (target.type === 'player' || target.type === 'bot') {
                            this.spawnFloatingText("STUNNED", target.pos, 'normal');
                        }
                    }
                    else if (p.projType === 'volley') {
                        target.slowTime = 3.0;
                    }
                    else if (p.sourceType === 'bot') {
                        target.slowTime = 1.0;
                    }
                    // Particle effect on hit
                    this.spawnParticle(target.pos, p.projType === 'normal' ? 0xf1c40f : 0x00ffff, 1.0, false);
                    // Remove projectile
                    this.projectiles.splice(i, 1);
                }
                else {
                    const step = p.speed * dt;
                    p.pos.x += (dx / dist) * step;
                    p.pos.z += (dz / dist) * step;
                }
            }
        }
        // Update floating texts (lifespan)
        for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
            const ft = this.floatingTexts[i];
            ft.life -= dt;
            if (ft.life <= 0) {
                this.floatingTexts.splice(i, 1);
            }
            else {
                ft.pos.z += 1.5 * dt; // Slow upward float
            }
        }
        // Update particles (lifespan)
        for (let i = this.particles.length - 1; i >= 0; i--) {
            const pt = this.particles[i];
            pt.life -= dt * 3.5;
            if (pt.life <= 0) {
                this.particles.splice(i, 1);
            }
        }
    }
    spawnMinionWave() {
        const spread = 8;
        this.createEntity('minion', 'blue', -spread, constants_1.BRIDGE_LENGTH / 2 - 40);
        this.createEntity('minion', 'blue', 0, constants_1.BRIDGE_LENGTH / 2 - 40);
        this.createEntity('minion', 'blue', spread, constants_1.BRIDGE_LENGTH / 2 - 40);
        this.createEntity('minion', 'red', -spread, -constants_1.BRIDGE_LENGTH / 2 + 40);
        this.createEntity('minion', 'red', 0, -constants_1.BRIDGE_LENGTH / 2 + 40);
        this.createEntity('minion', 'red', spread, -constants_1.BRIDGE_LENGTH / 2 + 40);
        // Spawn bots
        let spawnedAny = false;
        if (this.lobbyBots && this.lobbyBots.length > 0) {
            for (const b of this.lobbyBots) {
                const existingBot = this.entities.find(e => e.id === b.id);
                if (!existingBot) {
                    const spawnZ = b.team === 'blue' ? (constants_1.BRIDGE_LENGTH / 2 - 15) : (-constants_1.BRIDGE_LENGTH / 2 + 15);
                    const offsetX = (Math.random() - 0.5) * 50;
                    const offsetZ = (Math.random() - 0.5) * 10;
                    this.createEntity('bot', b.team, offsetX, spawnZ + offsetZ, b.id, b.name, b.championClass);
                    spawnedAny = true;
                }
            }
        }
        if (spawnedAny) {
            this.broadcastMessage("Bots have arrived on the bridge!", 3000);
        }
    }
    respawnBot(botId) {
        const bot = this.entities.find(e => e.id === botId);
        if (bot && bot.isDead) {
            bot.isDead = false;
            bot.hp = bot.maxHp;
            const offsetX = (Math.random() - 0.5) * 50;
            const offsetZ = (Math.random() - 0.5) * 10;
            const baseZ = bot.team === 'blue' ? (constants_1.BRIDGE_LENGTH / 2 - 15) : (-constants_1.BRIDGE_LENGTH / 2 + 15);
            bot.pos = { x: offsetX, y: 0, z: baseZ + offsetZ };
            bot.target = null;
            bot.moveTarget = null;
            bot.actionState = 'idle';
            this.broadcastMessage(`${bot.name || "Bot"} has respawned!`, 2000);
        }
    }
    respawnPlayer(player) {
        if (this.gameOver)
            return;
        player.isDead = false;
        player.hp = player.maxHp;
        player.pos = { x: 0, y: 0, z: player.team === 'blue' ? constants_1.BRIDGE_LENGTH / 2 - 10 : -constants_1.BRIDGE_LENGTH / 2 + 10 };
        player.target = null;
        player.moveTarget = null;
        player.actionState = 'idle';
        player.focus = 0;
        this.broadcastMessage("You have respawned!", 2000);
    }
    handlePlayerDeath(player) {
        this.broadcastMessage("You have died! Respawning in 5s...", 3000);
        setTimeout(() => {
            if (!this.gameOver) {
                this.respawnPlayer(player);
            }
        }, 5000);
    }
    distributeReward(recipientTeam, gold, xp, killPos, killer, isGlobal = false) {
        if (isGlobal) {
            // Global rewards (e.g. for Towers)
            for (const ent of this.entities) {
                if ((ent.type === 'player' || ent.type === 'bot') && ent.team === recipientTeam && !ent.isDead) {
                    ent.gold += gold;
                    ent.gainXp(xp, this);
                    this.spawnFloatingText(gold + "z", ent.pos, 'gold');
                }
            }
        }
        else {
            // Local rewards (e.g. for Minions and Bots within 150 units)
            const range = 150;
            const nearbyAllies = this.entities.filter(ent => (ent.type === 'player' || ent.type === 'bot') &&
                ent.team === recipientTeam &&
                !ent.isDead &&
                Math.sqrt((ent.pos.x - killPos.x) ** 2 + (ent.pos.z - killPos.z) ** 2) <= range);
            if (nearbyAllies.length > 0) {
                for (const ent of nearbyAllies) {
                    ent.gainXp(xp, this);
                    let goldReward = 0;
                    if (killer && killer.id === ent.id) {
                        goldReward = gold; // Last hit gold goes fully to killer
                    }
                    else if (killer && (killer.type === 'player' || killer.type === 'bot')) {
                        // Assist gold (for bot kills: 100g, minion: 0g)
                        goldReward = gold >= 300 ? 100 : 0;
                    }
                    else {
                        // Killed by minion/tower: gold is split among nearby players
                        goldReward = Math.ceil(gold / nearbyAllies.length);
                    }
                    if (goldReward > 0) {
                        ent.gold += goldReward;
                        this.spawnFloatingText(goldReward + "z", ent.pos, 'gold');
                    }
                }
            }
        }
    }
    spawnFloatingText(text, pos, type) {
        const textId = Math.random().toString(36).substr(2, 9);
        // Slightly offset floating text randomly
        const offsetPos = {
            x: pos.x + (Math.random() - 0.5) * 5,
            y: 8,
            z: pos.z + (Math.random() - 0.5) * 5
        };
        this.floatingTexts.push({
            id: textId,
            text,
            pos: offsetPos,
            type,
            life: 1.0
        });
    }
    spawnParticle(pos, color, scale, isGroundPing = false) {
        const partId = Math.random().toString(36).substr(2, 9);
        this.particles.push({
            id: partId,
            pos: { ...pos },
            color,
            scale,
            isGroundPing,
            life: 1.0
        });
    }
    spawnProjectile(source, target, type, cursorX, cursorZ) {
        const projId = Math.random().toString(36).substr(2, 9);
        let speed = 80;
        let damageMultiplier = 1.0;
        let isSkillshot = false;
        let dirX = 0;
        let dirZ = 0;
        let isTornadoCrit = false;
        if (type === 'volley') {
            damageMultiplier = 0.8;
            isSkillshot = true;
            let tx = 0;
            let tz = 0;
            if (cursorX !== undefined && cursorZ !== undefined) {
                tx = cursorX;
                tz = cursorZ;
            }
            else if (target) {
                tx = target.pos.x;
                tz = target.pos.z;
            }
            const dx = tx - source.pos.x;
            const dz = tz - source.pos.z;
            const len = Math.sqrt(dx * dx + dz * dz) || 1;
            dirX = dx / len;
            dirZ = dz / len;
        }
        else if (type === 'ult') {
            damageMultiplier = 2.0;
            speed = 35; // Slower speed so it is a dodgeable skillshot
            isSkillshot = true;
            let tx = 0;
            let tz = 0;
            if (cursorX !== undefined && cursorZ !== undefined) {
                tx = cursorX;
                tz = cursorZ;
            }
            else if (target) {
                tx = target.pos.x;
                tz = target.pos.z;
            }
            const dx = tx - source.pos.x;
            const dz = tz - source.pos.z;
            const len = Math.sqrt(dx * dx + dz * dz) || 1;
            dirX = dx / len;
            dirZ = dz / len;
        }
        else if (type === 'tornado') {
            if (source.championClass === 'windwalker') {
                const critChance = source.focus * 0.8;
                if (Math.random() * 100 < critChance) {
                    isTornadoCrit = true;
                }
            }
            let critMult = 1.75;
            if (source.lastBreathBuffTime && source.lastBreathBuffTime > 0) {
                critMult += 0.35;
            }
            damageMultiplier = 1.4 * (isTornadoCrit ? critMult : 1.0);
            speed = 52.5;
            isSkillshot = true;
            let tx = 0;
            let tz = 0;
            if (cursorX !== undefined && cursorZ !== undefined) {
                tx = cursorX;
                tz = cursorZ;
            }
            else if (target) {
                tx = target.pos.x;
                tz = target.pos.z;
            }
            const dx = tx - source.pos.x;
            const dz = tz - source.pos.z;
            const len = Math.sqrt(dx * dx + dz * dz) || 1;
            dirX = dx / len;
            dirZ = dz / len;
        }
        const startY = source.type === 'tower' ? 20 : (source.type === 'base' ? 12 : 6);
        this.projectiles.push({
            id: projId,
            pos: { x: source.pos.x, y: startY, z: source.pos.z },
            targetId: target ? target.id : 'skillshot',
            sourceId: source.id,
            sourceTeam: source.team,
            sourceType: source.type,
            projType: type,
            speed,
            damage: source.damage * damageMultiplier,
            isSkillshot,
            dirX,
            dirZ,
            distanceTraveled: 0,
            maxRange: type === 'tornado' ? 45 : (type === 'volley' ? 45 : 350),
            isCrit: type === 'tornado' ? isTornadoCrit : undefined
        });
    }
    triggerScreenShake(intensity) {
        this.screenShakeTriggers.push(intensity);
    }
    broadcastMessage(text, duration) {
        this.messageBroadcasts.push({ text, duration });
    }
    executeBufferedEQ(player) {
        const buffered = player.bufferedEQCast;
        if (!buffered)
            return;
        player.bufferedEQCast = null;
        const circleRange = 11.0;
        let hitAny = false;
        // Spawn circular wind particles
        const particleCount = 12;
        for (let j = 0; j < particleCount; j++) {
            const angle = (j * Math.PI * 2) / particleCount;
            this.spawnParticle({
                x: player.pos.x + Math.sin(angle) * circleRange,
                y: 5.5,
                z: player.pos.z + Math.cos(angle) * circleRange
            }, 0x00f2fe, 1.2, false);
        }
        const isCrit = buffered.isCrit;
        if (buffered.isStormReady) {
            // EQ3 Circular Tornado Knockup!
            for (const ent of this.entities) {
                if (ent.team !== player.team && !ent.isDead && ent.type !== 'tower' && ent.type !== 'base') {
                    const dist = Math.sqrt((ent.pos.x - player.pos.x) ** 2 + (ent.pos.z - player.pos.z) ** 2);
                    if (dist <= circleRange + ent.radius) {
                        let qDmgMult = 1.4 * (1.0 + (buffered.rank - 1) * 0.15);
                        let dmg = player.damage * qDmgMult;
                        if (isCrit)
                            dmg *= 1.75;
                        ent.takeDamage(dmg, isCrit, this, player);
                        ent.stunTime = 1.2;
                        ent.knockupDuration = 1.2;
                        ent.pos.y = 0;
                        this.spawnParticle(ent.pos, isCrit ? 0xe3242b : 0x00ffff, isCrit ? 2.0 : 1.5, false);
                        if (isCrit) {
                            this.triggerScreenShake(2.0);
                        }
                        hitAny = true;
                    }
                }
            }
            player.windwalkerQStacks = 0;
            if (isCrit) {
                this.spawnFloatingText("STORM CRIT", player.pos, 'crit');
            }
            else {
                this.spawnFloatingText("STORM SLASH", player.pos, 'normal');
            }
        }
        else {
            // EQ1 / EQ2
            for (const ent of this.entities) {
                if (ent.team !== player.team && !ent.isDead && ent.type !== 'tower' && ent.type !== 'base') {
                    const dist = Math.sqrt((ent.pos.x - player.pos.x) ** 2 + (ent.pos.z - player.pos.z) ** 2);
                    if (dist <= circleRange + ent.radius) {
                        let qDmgMult = 1.0 + (buffered.rank - 1) * 0.15;
                        let dmg = player.damage * qDmgMult;
                        if (isCrit)
                            dmg *= 1.75;
                        ent.takeDamage(dmg, isCrit, this, player);
                        this.spawnParticle(ent.pos, isCrit ? 0xe3242b : 0x00f2fe, isCrit ? 1.5 : 0.8, false);
                        if (isCrit) {
                            this.triggerScreenShake(1.5);
                        }
                        hitAny = true;
                    }
                }
            }
            if (hitAny) {
                player.windwalkerQStacks = Math.min(2, buffered.startStacks + 1);
                player.windwalkerQTimer = 6.0;
                player.focus = Math.min(player.maxFocus, player.focus + 15);
                this.spawnFloatingText(player.windwalkerQStacks === 2 ? 'STORM READY!' : `STORM STACK ${player.windwalkerQStacks}!`, player.pos, 'normal');
            }
            else {
                this.spawnFloatingText('STEEL TEMPEST!', player.pos, 'normal');
            }
        }
        // Trigger circular spin slash animation
        player.actionState = 'crit_attacking';
        player.attackTimer = buffered.qCastTime;
        player.windupTimer = buffered.qWindup;
        player.hasDealtDamage = true;
    }
    executeAbilityCast(player, key, cursorX, cursorZ) {
        if (player.isDead)
            return;
        if (player.isDashing) {
            const isWindwalkerQ = player.championClass === 'windwalker' && key.toUpperCase() === 'Q';
            if (!isWindwalkerQ)
                return;
        }
        const keyUpper = key.toUpperCase();
        if (keyUpper === 'B') {
            if (player.recallTimer > 0)
                return;
            const basePos = player.team === 'blue' ? { x: 0, z: 350 } : { x: 0, z: -350 };
            const distToBase = Math.sqrt((player.pos.x - basePos.x) ** 2 + (player.pos.z - basePos.z) ** 2);
            if (distToBase < 45) {
                this.spawnFloatingText("Already at Fountain!", player.pos, 'heal');
                return;
            }
            player.recallTimer = 8.0;
            player.moveTarget = null;
            player.target = null;
            player.actionState = 'idle';
            this.spawnFloatingText("Recalling...", player.pos, 'heal');
            return;
        }
        player.revealedTimer = 3.0; // Revealed when casting spells
        if (keyUpper === 'Q' || keyUpper === 'W' || keyUpper === 'E' || keyUpper === 'R') {
            const keyLower = keyUpper.toLowerCase();
            const ab = player.abilities[keyLower];
            if (!ab || ab.rank <= 0)
                return;
            if (ab.cd > 0)
                return;
            if (keyUpper === 'Q') {
                if (player.championClass === 'ranger') {
                    // Ranger Q: Focus Shot - fast projectile towards current target or cursor
                    const t = player.target;
                    if (t && !t.isDead) {
                        this.spawnProjectile(player, t, 'normal', cursorX, cursorZ);
                        player.focus = Math.min(player.maxFocus, player.focus + 20 + (ab.rank - 1) * 5);
                        ab.cd = ab.maxCd;
                        this.spawnFloatingText('FOCUS SHOT!', player.pos, 'normal');
                    }
                    else {
                        // no target, fire towards cursor
                        if (cursorX !== undefined && cursorZ !== undefined) {
                            this.spawnProjectile(player, null, 'normal', cursorX, cursorZ);
                            player.focus = Math.min(player.maxFocus, player.focus + 20 + (ab.rank - 1) * 5);
                            ab.cd = ab.maxCd;
                            this.spawnFloatingText('FOCUS SHOT!', player.pos, 'normal');
                        }
                    }
                }
                else if (player.championClass === 'windwalker') {
                    // Calculate dynamic Q cooldown and cast time based on Attack Speed
                    const baseAs = 1.45;
                    const bonusAsRatio = Math.max(0, (player.attackSpeed - baseAs) / baseAs);
                    // Q cooldown scales down from 4.0s based on attack speed, minimum 1.33s
                    const qCooldown = Math.max(1.33, 4.0 / (1.0 + bonusAsRatio * 1.5));
                    ab.maxCd = qCooldown;
                    // Q cast time (thrust lock) scales down from 0.25s based on attack speed, minimum 0.12s
                    const qCastTime = Math.max(0.12, 0.25 / (1.0 + bonusAsRatio * 1.2));
                    const qWindup = qCastTime * 0.2;
                    // Check if Q crits! Q can crit based on player's crit chance!
                    let isCrit = false;
                    const critChance = player.focus * 0.8; // Windwalker double crit chance
                    if (Math.random() * 100 < critChance) {
                        isCrit = true;
                    }
                    if (player.isDashing) {
                        // EQ Combo: Buffer the circular AoE slash for the end of the dash!
                        player.bufferedEQCast = {
                            isStormReady: player.windwalkerQStacks === 2,
                            startStacks: player.windwalkerQStacks,
                            rank: ab.rank,
                            qCastTime: qCastTime,
                            qWindup: qWindup,
                            isCrit: isCrit
                        };
                        ab.cd = ab.maxCd;
                        this.spawnFloatingText('EQ BUFFERED', player.pos, 'normal');
                    }
                    else {
                        // Normal Q
                        if (player.windwalkerQStacks === 2) {
                            // Fires tornado skillshot!
                            const tx = cursorX ?? player.target?.pos.x ?? player.pos.x;
                            const tz = cursorZ ?? player.target?.pos.z ?? (player.pos.z - 1);
                            this.spawnProjectile(player, null, 'tornado', tx, tz);
                            player.windwalkerQStacks = 0;
                            ab.cd = ab.maxCd;
                            this.spawnFloatingText('TORNADO!', player.pos, 'normal');
                            // Trigger quick character thrust animation
                            player.actionState = 'thrusting';
                            player.attackTimer = qCastTime;
                            player.windupTimer = qWindup;
                            player.hasDealtDamage = true;
                        }
                        else {
                            // Thrust forward (extended to range 25.0)
                            let tx = cursorX ?? player.target?.pos.x ?? player.pos.x;
                            let tz = cursorZ ?? player.target?.pos.z ?? (player.pos.z - 1.0);
                            const dx = tx - player.pos.x;
                            const dz = tz - player.pos.z;
                            const len = Math.sqrt(dx * dx + dz * dz) || 1;
                            const dirX = dx / len;
                            const dirZ = dz / len;
                            player.rotationY = Math.atan2(dx, dz);
                            // Spawn a visual wind thrust line along the direction
                            const range = 25.0;
                            const lineCount = 7;
                            for (let i = 1; i <= lineCount; i++) {
                                const pDist = (range / lineCount) * i;
                                this.spawnParticle({
                                    x: player.pos.x + dirX * pDist,
                                    y: 5.5,
                                    z: player.pos.z + dirZ * pDist
                                }, isCrit ? 0xe3242b : 0x00f2fe, 0.4 + (i * 0.12), false);
                            }
                            let hitAny = false;
                            for (const ent of this.entities) {
                                if (ent.team !== player.team && !ent.isDead && ent.type !== 'tower' && ent.type !== 'base') {
                                    const ex = ent.pos.x - player.pos.x;
                                    const ez = ent.pos.z - player.pos.z;
                                    const projLen = ex * dirX + ez * dirZ;
                                    if (projLen > 0 && projLen <= range) {
                                        const perpX = ex - projLen * dirX;
                                        const perpZ = ez - projLen * dirZ;
                                        const perpDist = Math.sqrt(perpX * perpX + perpZ * perpZ);
                                        if (perpDist < ent.radius + 3.5) {
                                            let qDmgMult = 1.0 + (ab.rank - 1) * 0.15;
                                            let dmg = player.damage * qDmgMult;
                                            if (isCrit) {
                                                let critMult = 1.75;
                                                if (player.lastBreathBuffTime && player.lastBreathBuffTime > 0) {
                                                    critMult += 0.35;
                                                }
                                                dmg *= critMult;
                                            }
                                            ent.takeDamage(dmg, isCrit, this, player);
                                            this.spawnParticle(ent.pos, isCrit ? 0xe3242b : 0x00f2fe, isCrit ? 1.5 : 0.8, false);
                                            if (isCrit) {
                                                this.triggerScreenShake(1.5);
                                            }
                                            hitAny = true;
                                        }
                                    }
                                }
                            }
                            if (hitAny) {
                                player.windwalkerQStacks = Math.min(2, player.windwalkerQStacks + 1);
                                player.windwalkerQTimer = 6.0;
                                player.focus = Math.min(player.maxFocus, player.focus + 15);
                                if (isCrit) {
                                    this.spawnFloatingText("STEEL CRIT!", player.pos, 'crit');
                                }
                                else {
                                    this.spawnFloatingText(player.windwalkerQStacks === 2 ? 'STORM READY!' : `STORM STACK ${player.windwalkerQStacks}!`, player.pos, 'normal');
                                }
                            }
                            else {
                                this.spawnFloatingText('STEEL TEMPEST!', player.pos, 'normal');
                            }
                            ab.cd = ab.maxCd;
                            // Trigger quick character thrust animation
                            player.actionState = 'thrusting';
                            player.attackTimer = qCastTime;
                            player.windupTimer = qWindup;
                            player.hasDealtDamage = true;
                        }
                    }
                }
                else {
                    // Knight Q: Heal - consumes all Focus to heal
                    const healAmount = (50 + (ab.rank - 1) * 40) + (player.focus * (3 + (ab.rank - 1) * 0.5));
                    player.heal(healAmount, this);
                    player.focus = 0;
                    ab.cd = ab.maxCd;
                    // Spawn a burst of 8 green voxel particles (glow aura)
                    for (let j = 0; j < 8; j++) {
                        const angle = (j * Math.PI * 2) / 8;
                        const offsetPos = {
                            x: player.pos.x + Math.sin(angle) * 3.5,
                            y: 4 + Math.random() * 4,
                            z: player.pos.z + Math.cos(angle) * 3.5
                        };
                        this.spawnParticle(offsetPos, 0x2ecc71, 0.8 + Math.random() * 0.6, false);
                    }
                }
            }
            else if (keyUpper === 'W') {
                if (player.championClass === 'ranger') {
                    // Ranger W: Volley - skillshot projectile towards cursor
                    const tx = cursorX ?? player.target?.pos.x ?? player.pos.x;
                    const tz = cursorZ ?? player.target?.pos.z ?? (player.pos.z - 1);
                    this.spawnProjectile(player, null, 'volley', tx, tz);
                    ab.cd = ab.maxCd;
                    this.spawnFloatingText('VOLLEY!', player.pos, 'normal');
                }
                else if (player.championClass === 'windwalker') {
                    // Windwalker W: Wind Wall
                    const distInFront = 12.0;
                    const tx = cursorX ?? player.target?.pos.x ?? player.pos.x;
                    const tz = cursorZ ?? player.target?.pos.z ?? (player.pos.z - 1);
                    const dx = tx - player.pos.x;
                    const dz = tz - player.pos.z;
                    const len = Math.sqrt(dx * dx + dz * dz) || 1;
                    const dirX = dx / len;
                    const dirZ = dz / len;
                    const wallX = player.pos.x + dirX * distInFront;
                    const wallZ = player.pos.z + dirZ * distInFront;
                    const rotY = Math.atan2(dx, dz);
                    const windwall = this.createEntity('windwall', player.team, wallX, wallZ);
                    windwall.rotationY = rotY;
                    windwall.windWallDuration = 4.0;
                    windwall.isInvincible = true;
                    ab.cd = ab.maxCd;
                    this.spawnFloatingText('WIND WALL!', player.pos, 'normal');
                    // Trigger visual character slash/strike animation
                    player.actionState = 'attacking';
                    player.attackTimer = 0.25;
                    player.windupTimer = 0.05;
                    player.hasDealtDamage = true;
                }
                else {
                    // Knight W: Intimidate - AOE slow of nearby enemies
                    let slowedAny = false;
                    const slowDuration = 3.0 + (ab.rank - 1) * 0.5;
                    for (const ent of this.entities) {
                        if (ent.team !== player.team && !ent.isDead && ent.type !== 'tower' && ent.type !== 'base') {
                            const dist = Math.sqrt((ent.pos.x - player.pos.x) ** 2 + (ent.pos.z - player.pos.z) ** 2);
                            if (dist < 50) {
                                ent.slowTime = slowDuration;
                                slowedAny = true;
                            }
                        }
                    }
                    ab.cd = ab.maxCd;
                    if (slowedAny) {
                        this.spawnFloatingText('INTIMIDATE!', player.pos, 'normal');
                    }
                }
            }
            else if (keyUpper === 'E' && cursorX !== undefined && cursorZ !== undefined) {
                if (player.championClass === 'windwalker') {
                    let targetEnemy = null;
                    // 1. Prioritize enemy near the cursor within range
                    let minDist = 18.0;
                    for (const ent of this.entities) {
                        if (ent.team !== player.team && !ent.isDead && ent.type !== 'tower' && ent.type !== 'base') {
                            const distToCursor = Math.sqrt((ent.pos.x - cursorX) ** 2 + (ent.pos.z - cursorZ) ** 2);
                            if (distToCursor < minDist) {
                                const distToPlayer = Math.sqrt((ent.pos.x - player.pos.x) ** 2 + (ent.pos.z - player.pos.z) ** 2);
                                if (distToPlayer <= 40) {
                                    minDist = distToCursor;
                                    targetEnemy = ent;
                                }
                            }
                        }
                    }
                    // 2. Fallback to active auto-attack target if no enemy near cursor
                    if (!targetEnemy) {
                        const activeTarget = player.target;
                        if (activeTarget && activeTarget.team !== player.team && !activeTarget.isDead && activeTarget.type !== 'tower' && activeTarget.type !== 'base') {
                            const dist = Math.sqrt((activeTarget.pos.x - player.pos.x) ** 2 + (activeTarget.pos.z - player.pos.z) ** 2);
                            if (dist <= 40) {
                                targetEnemy = activeTarget;
                            }
                        }
                    }
                    if (targetEnemy) {
                        if (player.dashedTargets && player.dashedTargets.has(targetEnemy.id)) {
                            this.spawnFloatingText("On Cooldown!", player.pos, 'crit');
                            return;
                        }
                        // 1:1 Yasuo mechanic: If Q has <= 0.5s cooldown remaining when casting E, reset it to 0
                        if (player.abilities.q.cd <= 0.5) {
                            player.abilities.q.cd = 0;
                        }
                        player.target = targetEnemy;
                        const dx = targetEnemy.pos.x - player.pos.x;
                        const dz = targetEnemy.pos.z - player.pos.z;
                        const dist = Math.sqrt(dx * dx + dz * dz) || 1;
                        player.actionState = 'idle';
                        player.dashTarget = {
                            x: targetEnemy.pos.x + (dx / dist) * 8,
                            y: 0,
                            z: targetEnemy.pos.z + (dz / dist) * 8
                        };
                        player.isDashing = true;
                        player.dashTime = 0.25;
                        // Cooldown scales from 0.5s down to 0.1s based on rank
                        ab.maxCd = Math.max(0.1, 0.5 - (ab.rank - 1) * 0.1);
                        ab.cd = ab.maxCd;
                        player.hitByDash.clear();
                        if (player.dashedTargets) {
                            player.dashedTargets.set(targetEnemy.id, 8.0 - (ab.rank - 1) * 1.0); // 8s down to 4s cooldown per target
                        }
                        // 1:1 Yasuo mechanic: consecutive E casts increase damage of the next cast by 25%, stacking up to 2 times (+50%)
                        const stacks = player.sweepingBladeStacks || 0;
                        const stackBonus = 1.0 + (stacks * 0.25);
                        const eDmgMult = (0.1 + ab.rank * 0.05) * stackBonus;
                        targetEnemy.takeDamage(player.damage * eDmgMult, false, this, player);
                        this.spawnParticle(targetEnemy.pos, 0x00f2fe, 1.2, false);
                        this.spawnFloatingText("SWEEP!", player.pos, 'normal');
                        // Increment stacks and refresh decay timer (6.0 seconds)
                        player.sweepingBladeStacks = Math.min(2, stacks + 1);
                        player.sweepingBladeStackTimer = 6.0;
                    }
                    else {
                        this.spawnFloatingText("Must target enemy!", player.pos, 'crit');
                        return;
                    }
                }
                else {
                    const dx = cursorX - player.pos.x;
                    const dz = cursorZ - player.pos.z;
                    const len = Math.sqrt(dx * dx + dz * dz);
                    if (len > 0) {
                        player.actionState = 'idle';
                        player.dashTarget = {
                            x: player.pos.x + (dx / len) * 50,
                            y: 0,
                            z: player.pos.z + (dz / len) * 50
                        };
                        player.isDashing = true;
                        player.dashTime = 0.6;
                        ab.cd = ab.maxCd;
                        player.hitByDash.clear();
                        this.triggerScreenShake(1.0);
                    }
                }
            }
            else if (keyUpper === 'R') {
                if (player.championClass === 'ranger') {
                    // Ranger R: Crystal Arrow - long-range skillshot that stuns
                    const tx = cursorX ?? player.target?.pos.x ?? player.pos.x;
                    const tz = cursorZ ?? player.target?.pos.z ?? (player.pos.z - 1);
                    this.spawnProjectile(player, null, 'ult', tx, tz);
                    ab.cd = ab.maxCd;
                }
                else if (player.championClass === 'windwalker') {
                    // Windwalker R: Last Breath
                    let airborneEnemy = null;
                    let minDist = 70.0;
                    for (const ent of this.entities) {
                        if (ent.team !== player.team && !ent.isDead && (ent.type === 'player' || ent.type === 'bot')) {
                            if (ent.knockupDuration > 0) {
                                const dist = Math.sqrt((ent.pos.x - player.pos.x) ** 2 + (ent.pos.z - player.pos.z) ** 2);
                                if (dist < minDist) {
                                    minDist = dist;
                                    airborneEnemy = ent;
                                }
                            }
                        }
                    }
                    if (airborneEnemy) {
                        const targetPos = { x: airborneEnemy.pos.x, z: airborneEnemy.pos.z };
                        const dx = player.pos.x - targetPos.x;
                        const dz = player.pos.z - targetPos.z;
                        const len = Math.sqrt(dx * dx + dz * dz) || 1;
                        player.pos.x = targetPos.x + (dx / len) * 3;
                        player.pos.z = targetPos.z + (dz / len) * 3;
                        player.pos.y = 12;
                        player.moveTarget = null;
                        player.target = airborneEnemy;
                        player.actionState = 'crit_attacking';
                        player.attackTimer = 1.0; // Keep player suspended for exactly 1.0s to align animations
                        player.windupTimer = 0.05;
                        player.hasDealtDamage = true;
                        player.lastBreathBuffTime = 15.0;
                        const rDmgMult = 2.5 + ab.rank * 0.8;
                        ab.cd = ab.maxCd;
                        // Suspend all airborne enemies within a radius of 35.0 of the primary target
                        const rRadius = 35.0;
                        player.activeUltTargetIds = [];
                        player.activeUltTimer = 1.0;
                        player.activeUltTotalDamage = player.damage * rDmgMult;
                        for (const ent of this.entities) {
                            if (ent.team !== player.team && !ent.isDead && (ent.type === 'player' || ent.type === 'bot')) {
                                const distToTarget = Math.sqrt((ent.pos.x - targetPos.x) ** 2 + (ent.pos.z - targetPos.z) ** 2);
                                if (distToTarget <= rRadius && ent.knockupDuration > 0) {
                                    ent.pos.y = 12;
                                    ent.knockupDuration = 0; // Clear knockup so they suspend at 12!
                                    ent.stunTime = 1.0; // Suspend targets for exactly 1.0s, matching player suspension
                                    player.activeUltTargetIds.push(ent.id);
                                    this.spawnParticle(ent.pos, 0x00f2fe, 2.0, false);
                                }
                            }
                        }
                    }
                    else {
                        this.spawnFloatingText("Must be airborne!", player.pos, 'crit');
                        return;
                    }
                }
                else {
                    // Knight R: Perseverance - invincibility
                    player.isInvincible = true;
                    ab.cd = ab.maxCd;
                    const invulnDuration = 5000 + (ab.rank - 1) * 1000;
                    setTimeout(() => {
                        const p = this.entities.find((e) => e.id === player.id);
                        if (p) {
                            p.isInvincible = false;
                        }
                    }, invulnDuration);
                }
            }
        }
        else if (keyUpper === 'D' || keyUpper === 'F') {
            const spellKey = keyUpper.toLowerCase();
            const spell = player.summoners[spellKey];
            if (spell.cd > 0)
                return;
            if (keyUpper === 'D') {
                // Summoner Heal
                const healAmount = 150 + 25 * player.level;
                player.heal(healAmount, this);
                player.speedBoostTime = 1.5;
                spell.cd = spell.maxCd;
                this.spawnFloatingText("HEAL", player.pos, 'heal');
                // Spawn a burst of 8 green voxel particles (glow aura)
                for (let j = 0; j < 8; j++) {
                    const angle = (j * Math.PI * 2) / 8;
                    const offsetPos = {
                        x: player.pos.x + Math.sin(angle) * 3.5,
                        y: 4 + Math.random() * 4,
                        z: player.pos.z + Math.cos(angle) * 3.5
                    };
                    this.spawnParticle(offsetPos, 0x2ecc71, 0.8 + Math.random() * 0.6, false);
                }
            }
            else if (keyUpper === 'F' && cursorX !== undefined && cursorZ !== undefined) {
                // Summoner Flash
                const dx = cursorX - player.pos.x;
                const dz = cursorZ - player.pos.z;
                const len = Math.sqrt(dx * dx + dz * dz) || 1;
                const flashDist = Math.min(len, 35);
                const targetX = player.pos.x + (dx / len) * flashDist;
                const targetZ = player.pos.z + (dz / len) * flashDist;
                const limitX = 32.5 - player.radius - 0.2;
                player.pos.x = Math.max(-limitX, Math.min(limitX, targetX));
                player.pos.z = targetZ;
                player.moveTarget = null;
                if (player.actionState === 'moving') {
                    player.actionState = 'idle';
                }
                spell.cd = spell.maxCd;
                this.spawnFloatingText("FLASH!", player.pos, 'normal');
                this.spawnParticle(player.pos, 0xffaa00, 1.2, false);
            }
        }
    }
    endGame(winningTeam) {
        this.gameOver = true;
        this.winningTeam = winningTeam;
    }
    getDistanceToSegment(px, pz, ax, az, bx, bz) {
        const dx = bx - ax;
        const dz = bz - az;
        const lenSq = dx * dx + dz * dz;
        if (lenSq === 0)
            return Math.sqrt((px - ax) ** 2 + (pz - az) ** 2);
        let t = ((px - ax) * dx + (pz - az) * dz) / lenSq;
        t = Math.max(0, Math.min(1, t));
        return Math.sqrt((px - (ax + t * dx)) ** 2 + (pz - (az + t * dz)) ** 2);
    }
}
exports.GameEngine = GameEngine;
