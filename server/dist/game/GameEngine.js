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
    spawnTimer = 0;
    gameOver = false;
    winningTeam = null;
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
    createEntity(type, team, x, z, id, name) {
        const entityId = id || Math.random().toString(36).substr(2, 9);
        const newEnt = new Entity_1.Entity(entityId, type, team, x, z, name);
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
                // Remove non-player entities from active list when dead
                // Players/bots are kept, but marked dead so client updates accordingly
                if (ent.type === 'minion' || ent.type === 'tower') {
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
                target.takeDamage(p.damage, false, this);
                // Apply projectile effects
                if (p.projType === 'ult') {
                    target.stunTime = 2.0;
                    if (target.type === 'player') {
                        this.broadcastMessage("OMAMLJEN!", 2000);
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
        this.createEntity('minion', 'blue', spread, constants_1.BRIDGE_LENGTH / 2 - 40);
        this.createEntity('minion', 'red', -spread, -constants_1.BRIDGE_LENGTH / 2 + 40);
        this.createEntity('minion', 'red', spread, -constants_1.BRIDGE_LENGTH / 2 + 40);
        // Spawning 2 Red bots if they aren't active
        let activeRedBots = this.entities.filter(e => e.type === 'bot' && e.team === 'red' && !e.isDead).length;
        const botsNeeded = 2 - activeRedBots;
        if (botsNeeded > 0) {
            for (let i = 0; i < botsNeeded; i++) {
                const offsetX = (Math.random() - 0.5) * 50;
                const offsetZ = Math.random() * 20;
                this.createEntity('bot', 'red', offsetX, -constants_1.BRIDGE_LENGTH / 2 + 15 + offsetZ, 'bot-red-' + i, 'Crveni Bot ' + (i + 1));
            }
            if (activeRedBots === 0) {
                this.broadcastMessage("Neprijateljski botovi (2) su stigli!", 3000);
            }
        }
    }
    respawnBot(botId) {
        const bot = this.entities.find(e => e.id === botId);
        if (bot && bot.isDead) {
            bot.isDead = false;
            bot.hp = bot.maxHp;
            const offsetX = (Math.random() - 0.5) * 50;
            const offsetZ = Math.random() * 20;
            bot.pos = { x: offsetX, y: 0, z: -constants_1.BRIDGE_LENGTH / 2 + 15 + offsetZ };
            bot.target = null;
            bot.moveTarget = null;
            bot.actionState = 'idle';
            this.broadcastMessage(`${bot.name || "Bot"} se vratio u borbu!`, 2000);
        }
    }
    respawnPlayer(player) {
        if (this.gameOver)
            return;
        player.isDead = false;
        player.hp = player.maxHp;
        player.pos = { x: 0, y: 0, z: constants_1.BRIDGE_LENGTH / 2 - 10 };
        player.target = null;
        player.moveTarget = null;
        player.actionState = 'idle';
        player.focus = 0;
        this.broadcastMessage("Vratio si se u borbu!", 2000);
    }
    handlePlayerDeath(player) {
        this.broadcastMessage("Pao si! Ponovno oživljavanje za 5s...", 3000);
        setTimeout(() => {
            if (!this.gameOver) {
                this.respawnPlayer(player);
            }
        }, 5000);
    }
    distributeReward(gold, xp, killPos) {
        // Distribute gold & XP to all Blue team players
        for (const ent of this.entities) {
            if (ent.type === 'player' && ent.team === 'blue' && !ent.isDead) {
                ent.gold += gold;
                ent.xp += xp;
                // Visual feedback
                this.spawnFloatingText("+" + gold + "z", ent.pos, 'gold');
                // Level up check
                if (ent.xp >= ent.maxXp) {
                    ent.level++;
                    ent.xp -= ent.maxXp;
                    ent.maxXp = Math.floor(ent.maxXp * 1.5);
                    ent.maxHp += 50;
                    ent.hp = ent.maxHp; // Full heal on lvl up
                    ent.damage += 10;
                    this.spawnFloatingText("NIVO GORE!", ent.pos, 'heal');
                    this.spawnParticle(ent.pos, 0xf1c40f, 2.0, false);
                    this.broadcastMessage(`Nivo Gore! Igrač ${ent.name || ''} je dostigao Nivo ${ent.level}`, 2000);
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
    spawnProjectile(source, target, type) {
        const projId = Math.random().toString(36).substr(2, 9);
        let speed = 80;
        let damageMultiplier = 1.0;
        if (type === 'volley') {
            damageMultiplier = 0.8;
        }
        else if (type === 'ult') {
            damageMultiplier = 2.0;
            speed = 60;
        }
        const startY = source.type === 'tower' ? 20 : (source.type === 'base' ? 12 : 6);
        this.projectiles.push({
            id: projId,
            pos: { x: source.pos.x, y: startY, z: source.pos.z },
            targetId: target.id,
            sourceTeam: source.team,
            sourceType: source.type,
            projType: type,
            speed
        });
    }
    triggerScreenShake(intensity) {
        this.screenShakeTriggers.push(intensity);
    }
    broadcastMessage(text, duration) {
        this.messageBroadcasts.push({ text, duration });
    }
    endGame(winningTeam) {
        this.gameOver = true;
        this.winningTeam = winningTeam;
    }
}
exports.GameEngine = GameEngine;
