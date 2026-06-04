"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const http_1 = require("http");
const socket_io_1 = require("socket.io");
const GameEngine_1 = require("./game/GameEngine");
const constants_1 = require("../../shared/constants");
const app = (0, express_1.default)();
const httpServer = (0, http_1.createServer)(app);
const io = new socket_io_1.Server(httpServer, {
    cors: {
        origin: '*',
        methods: ['GET', 'POST']
    }
});
const gameEngine = new GameEngine_1.GameEngine();
const socketToPlayerMap = new Map(); // socket.id -> player.id
// Basic health check
app.get('/health', (req, res) => {
    res.send({ status: 'ok', playersCount: socketToPlayerMap.size });
});
io.on('connection', (socket) => {
    console.log(`Igrač povezan: ${socket.id}`);
    // Create player entity
    const playerId = Math.random().toString(36).substr(2, 9);
    const playerName = `Igrač ${socket.id.substring(0, 4)}`;
    // Spawns player at team blue base
    const player = gameEngine.createEntity('player', 'blue', 0, 375 - 10, // BRIDGE_LENGTH/2 - 10
    playerId, playerName);
    socketToPlayerMap.set(socket.id, playerId);
    // Notify client of their assigned ID
    socket.emit('init', { playerId });
    gameEngine.broadcastMessage(`${playerName} je ušao u igru!`, 2000);
    // Command: Move
    socket.on('move', (data) => {
        if (player.isDead || player.stunTime > 0 || player.isDashing)
            return;
        if (player.actionState === 'attacking' && !player.hasDealtDamage) {
            player.attackTimer = 0; // Animation cancel
        }
        player.target = null;
        player.moveTarget = { x: data.x, y: 0, z: data.z };
        player.actionState = 'moving';
    });
    // Command: Ping Ground
    socket.on('pingGround', (data) => {
        gameEngine.spawnParticle({ x: data.x, y: 0, z: data.z }, 0x2ecc71, 1.0, true);
    });
    // Command: Target Enemy
    socket.on('target', (data) => {
        if (player.isDead || player.stunTime > 0 || player.isDashing)
            return;
        const target = gameEngine.entities.find(e => e.id === data.targetId);
        if (target && target.team !== player.team && !target.isDead) {
            if (player.target !== target && player.actionState === 'attacking' && !player.hasDealtDamage) {
                player.attackTimer = 0; // Animation cancel
            }
            player.target = target;
            player.moveTarget = null;
            player.actionState = 'moving';
        }
    });
    // Command: Cast Ability
    socket.on('castAbility', (data) => {
        if (player.isDead || player.stunTime > 0 || player.isDashing)
            return;
        if (data.key === 'Q' && player.abilities.q.cd <= 0) {
            // Heal
            const healAmount = 50 + (player.focus * 3);
            player.heal(healAmount, gameEngine);
            player.focus = 0;
            player.abilities.q.cd = player.abilities.q.maxCd;
        }
        else if (data.key === 'W' && player.abilities.w.cd <= 0) {
            // Scream Slow
            let slowedAny = false;
            for (const ent of gameEngine.entities) {
                if (ent.team !== player.team && !ent.isDead && ent.type !== 'tower' && ent.type !== 'base') {
                    const dist = Math.sqrt((ent.pos.x - player.pos.x) ** 2 + (ent.pos.z - player.pos.z) ** 2);
                    if (dist < 50) {
                        ent.slowTime = 3.0;
                        slowedAny = true;
                    }
                }
            }
            player.abilities.w.cd = player.abilities.w.maxCd;
            if (slowedAny) {
                gameEngine.spawnFloatingText("ZASTRAŠIVANJE!", player.pos, 'normal');
            }
        }
        else if (data.key === 'E' && player.abilities.e.cd <= 0 && data.cursorX !== undefined && data.cursorZ !== undefined) {
            // Dash
            const dx = data.cursorX - player.pos.x;
            const dz = data.cursorZ - player.pos.z;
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
                player.abilities.e.cd = player.abilities.e.maxCd;
                player.hitByDash.clear();
                gameEngine.triggerScreenShake(1.0);
            }
        }
        else if (data.key === 'R' && player.abilities.r.cd <= 0) {
            // Perseverance (Invincibility)
            player.isInvincible = true;
            player.abilities.r.cd = player.abilities.r.maxCd;
            gameEngine.broadcastMessage(`${player.name} KORISTI ISTRAJNOST!`, 2000);
            setTimeout(() => {
                const p = gameEngine.entities.find(e => e.id === playerId);
                if (p) {
                    p.isInvincible = false;
                }
            }, 5000);
        }
    });
    // Command: Buy Item
    socket.on('buyItem', (data) => {
        if (player.isDead)
            return;
        const prices = { dmg: 350, health: 300, speed: 200, heal: 50 };
        const price = prices[data.item];
        if (player.gold >= price) {
            player.gold -= price;
            if (data.item === 'dmg')
                player.damage += 15;
            if (data.item === 'health') {
                player.maxHp += 150;
                player.hp += 150;
            }
            if (data.item === 'speed') {
                player.speed += 10;
                player.baseSpeed += 10;
            }
            if (data.item === 'heal') {
                player.hp = player.maxHp;
            }
            socket.emit('itemBought', { success: true, item: data.item });
            gameEngine.spawnFloatingText("Kupljeno!", player.pos, 'gold');
        }
        else {
            socket.emit('itemBought', { success: false, reason: 'Nema dovoljno zlatnika!' });
        }
    });
    // Command: Restart Game
    socket.on('restartGame', () => {
        // Reset map, keep active player entities
        const activePlayers = gameEngine.entities.filter(e => e.type === 'player');
        gameEngine.initMap();
        // Put back active players at start coords
        for (const p of activePlayers) {
            p.isDead = false;
            p.hp = p.maxHp;
            p.pos = { x: 0, y: 0, z: 375 - 10 };
            p.target = null;
            p.moveTarget = null;
            p.actionState = 'idle';
            p.gold = 0;
            p.xp = 0;
            p.level = 1;
            p.maxXp = 100;
            p.focus = 0;
            p.abilities.q.cd = 0;
            p.abilities.w.cd = 0;
            p.abilities.e.cd = 0;
            p.abilities.r.cd = 0;
            gameEngine.entities.push(p);
        }
        gameEngine.broadcastMessage("Igra ponovo počinje!", 3000);
    });
    // Disconnection
    socket.on('disconnect', () => {
        console.log(`Igrač se odspojio: ${socket.id}`);
        const pid = socketToPlayerMap.get(socket.id);
        if (pid) {
            const p = gameEngine.entities.find(e => e.id === pid);
            gameEngine.broadcastMessage(`${p?.name || "Igrač"} je napustio igru.`, 2000);
            gameEngine.removeEntity(pid);
            socketToPlayerMap.delete(socket.id);
        }
    });
});
// Run server game loop (Tick rate ~30 times a second)
const dt = 1 / constants_1.TICK_RATE;
setInterval(() => {
    gameEngine.update(dt);
    // Get update payload
    const update = gameEngine.getUpdateState();
    io.emit('stateUpdate', update);
    // Broadcast system notifications
    const messages = gameEngine.pullMessages();
    messages.forEach(msg => {
        io.emit('gameMessage', msg);
    });
    // Screen shake triggers
    const shakes = gameEngine.pullScreenShakes();
    shakes.forEach(intensity => {
        io.emit('screenShake', intensity);
    });
}, 1000 / constants_1.TICK_RATE);
const PORT = process.env.PORT || 3000;
httpServer.listen(PORT, () => {
    console.log(`Server pokrenut na http://localhost:${PORT}`);
});
