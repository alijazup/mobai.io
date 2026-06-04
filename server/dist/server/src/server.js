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
const path_1 = __importDefault(require("path"));
const app = (0, express_1.default)();
const httpServer = (0, http_1.createServer)(app);
// Služenje statičkih fajlova izgrađenog klijenta (client/dist)
app.use(express_1.default.static(path_1.default.join(process.cwd(), '../client/dist')));
const io = new socket_io_1.Server(httpServer, {
    cors: {
        origin: '*',
        methods: ['GET', 'POST']
    }
});
const rooms = new Map();
const socketToRoomMap = new Map(); // socket.id -> roomCode
const socketToPlayerMap = new Map(); // socket.id -> playerId
// Helper to generate a random 4-character room code
function generateRoomCode() {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let code = '';
    for (let i = 0; i < 4; i++) {
        code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return code;
}
// Basic health check
app.get('/health', (req, res) => {
    res.send({ status: 'ok', activeRooms: rooms.size });
});
io.on('connection', (socket) => {
    console.log(`Socket povezan: ${socket.id}`);
    // Helper to extract lobby context for socket commands
    function getLobbyContext() {
        const roomCode = socketToRoomMap.get(socket.id);
        const playerId = socketToPlayerMap.get(socket.id);
        if (!roomCode || !playerId)
            return null;
        const lobby = rooms.get(roomCode);
        if (!lobby)
            return null;
        const playerInfo = lobby.players.find(p => p.id === playerId);
        const playerEntity = lobby.engine.entities.find(e => e.id === playerId);
        return { roomCode, playerId, lobby, engine: lobby.engine, player: playerEntity, playerInfo };
    }
    // Unified helper to serialize and broadcast lobby room state
    function sendLobbyState(lobby) {
        const state = {
            code: lobby.code,
            players: lobby.players.map(p => ({
                id: p.id,
                name: p.name,
                team: p.team,
                isHost: p.isHost,
                championClass: p.championClass
            })),
            bots: lobby.bots || [],
            status: lobby.status
        };
        io.to(lobby.code).emit('lobbyState', state);
    }
    // Action: Create Lobby
    socket.on('createLobby', (data) => {
        let roomCode = generateRoomCode();
        while (rooms.has(roomCode)) {
            roomCode = generateRoomCode();
        }
        const engine = new GameEngine_1.GameEngine();
        const playerId = Math.random().toString(36).substr(2, 9);
        const name = data.playerName.trim() || `Igrač ${socket.id.substring(0, 4)}`;
        const newLobby = {
            code: roomCode,
            players: [
                {
                    id: playerId,
                    name,
                    team: 'blue',
                    isHost: true,
                    socketId: socket.id,
                    championClass: 'knight'
                }
            ],
            bots: [],
            status: 'waiting',
            engine
        };
        rooms.set(roomCode, newLobby);
        socketToRoomMap.set(socket.id, roomCode);
        socketToPlayerMap.set(socket.id, playerId);
        socket.join(roomCode);
        socket.emit('lobbyJoined', { roomCode });
        socket.emit('init', { playerId });
        sendLobbyState(newLobby);
    });
    // Action: Join Lobby
    socket.on('joinLobby', (data) => {
        const code = data.roomCode.trim().toUpperCase();
        const lobby = rooms.get(code);
        if (!lobby) {
            socket.emit('lobbyError', { message: 'Room code does not exist!' });
            return;
        }
        if (lobby.status === 'active') {
            socket.emit('lobbyError', { message: 'The game in this room has already started!' });
            return;
        }
        const playerId = Math.random().toString(36).substr(2, 9);
        const name = data.playerName.trim() || `Igrač ${socket.id.substring(0, 4)}`;
        const blueCount = lobby.players.filter(p => p.team === 'blue').length;
        const redCount = lobby.players.filter(p => p.team === 'red').length;
        const assignedTeam = blueCount <= redCount ? 'blue' : 'red';
        lobby.players.push({
            id: playerId,
            name,
            team: assignedTeam,
            isHost: false,
            socketId: socket.id,
            championClass: 'knight'
        });
        socketToRoomMap.set(socket.id, code);
        socketToPlayerMap.set(socket.id, playerId);
        socket.join(code);
        socket.emit('lobbyJoined', { roomCode: code });
        socket.emit('init', { playerId });
        sendLobbyState(lobby);
    });
    // Action: Switch Team
    socket.on('switchTeam', () => {
        const ctx = getLobbyContext();
        if (!ctx || ctx.lobby.status !== 'waiting')
            return;
        const { lobby, playerInfo } = ctx;
        if (!playerInfo)
            return;
        playerInfo.team = playerInfo.team === 'blue' ? 'red' : 'blue';
        sendLobbyState(lobby);
    });
    // Action: Start Game
    socket.on('startGame', () => {
        const ctx = getLobbyContext();
        if (!ctx || ctx.lobby.status !== 'waiting')
            return;
        const { lobby, playerInfo, roomCode, engine } = ctx;
        if (!playerInfo || !playerInfo.isHost)
            return;
        // Copy lobby bots configuration to engine before initializing map
        engine.lobbyBots = lobby.bots || [];
        // Initialize map (which will spawn the bots)
        engine.initMap();
        // Spawn player entities inside the engine based on teams and chosen champion
        for (const p of lobby.players) {
            const spawnZ = p.team === 'blue' ? 365 : -365;
            engine.createEntity('player', p.team, 0, spawnZ, p.id, p.name, p.championClass);
        }
        lobby.status = 'active';
        io.to(roomCode).emit('gameStarted');
        engine.broadcastMessage("Game started!", 3000);
    });
    // Action: Select Champion
    socket.on('selectChampion', (data) => {
        const ctx = getLobbyContext();
        if (!ctx || ctx.lobby.status !== 'waiting')
            return;
        if (ctx.playerInfo) {
            ctx.playerInfo.championClass = data.championClass;
            sendLobbyState(ctx.lobby);
        }
    });
    // Action: Add Bot
    socket.on('addBot', (data) => {
        const ctx = getLobbyContext();
        if (!ctx || ctx.lobby.status !== 'waiting')
            return;
        if (!ctx.playerInfo || !ctx.playerInfo.isHost)
            return;
        if (!ctx.lobby.bots)
            ctx.lobby.bots = [];
        const teamBots = ctx.lobby.bots.filter(b => b.team === data.team).length;
        if (teamBots >= 5)
            return;
        const botId = `bot-${data.team}-${Math.random().toString(36).substr(2, 5)}`;
        ctx.lobby.bots.push({
            id: botId,
            name: `${data.team === 'blue' ? 'Blue' : 'Red'} Bot ${teamBots + 1}`,
            team: data.team,
            championClass: 'knight'
        });
        sendLobbyState(ctx.lobby);
    });
    // Action: Remove Bot
    socket.on('removeBot', (data) => {
        const ctx = getLobbyContext();
        if (!ctx || ctx.lobby.status !== 'waiting')
            return;
        if (!ctx.playerInfo || !ctx.playerInfo.isHost)
            return;
        if (ctx.lobby.bots) {
            ctx.lobby.bots = ctx.lobby.bots.filter(b => b.id !== data.botId);
            // Rename bots for consistency
            const blueBots = ctx.lobby.bots.filter(b => b.team === 'blue');
            blueBots.forEach((b, idx) => b.name = `Blue Bot ${idx + 1}`);
            const redBots = ctx.lobby.bots.filter(b => b.team === 'red');
            redBots.forEach((b, idx) => b.name = `Red Bot ${idx + 1}`);
            sendLobbyState(ctx.lobby);
        }
    });
    // Action: Change Bot Champion
    socket.on('changeBotChampion', (data) => {
        const ctx = getLobbyContext();
        if (!ctx || ctx.lobby.status !== 'waiting')
            return;
        if (!ctx.playerInfo || !ctx.playerInfo.isHost)
            return;
        if (ctx.lobby.bots) {
            const bot = ctx.lobby.bots.find(b => b.id === data.botId);
            if (bot) {
                bot.championClass = data.championClass;
                sendLobbyState(ctx.lobby);
            }
        }
    });
    // Command: Move
    socket.on('move', (data) => {
        const ctx = getLobbyContext();
        if (!ctx)
            return;
        const { player } = ctx;
        if (!player)
            return;
        if (player.isDead || player.stunTime > 0 || player.isDashing || player.actionState === 'thrusting')
            return;
        // Reset attacking windup if moving (Animation Canceling)
        if (player.actionState === 'attacking' || player.actionState === 'crit_attacking') {
            if (!player.hasDealtDamage) {
                player.attackTimer = 0; // Abort attack, reset cooldown immediately
            }
            player.hasDealtDamage = true; // Clean reset
            player.actionState = 'idle';
        }
        player.target = null;
        player.moveTarget = { x: data.x, y: 0, z: data.z };
        player.actionState = 'moving';
    });
    // Command: Ping Ground
    socket.on('pingGround', (data) => {
        const ctx = getLobbyContext();
        if (!ctx)
            return;
        ctx.engine.spawnParticle({ x: data.x, y: 0, z: data.z }, 0x2ecc71, 1.0, true);
    });
    // Latency test
    socket.on('pingTest', (data) => {
        socket.emit('pongTest', { timestamp: data.timestamp });
    });
    // Command: Target Enemy
    socket.on('target', (data) => {
        const ctx = getLobbyContext();
        if (!ctx)
            return;
        const { player, engine } = ctx;
        if (!player)
            return;
        if (player.isDead || player.stunTime > 0 || player.isDashing || player.actionState === 'thrusting')
            return;
        const target = engine.entities.find(e => e.id === data.targetId);
        console.log(`[TARGET] Player ${player.name} targets ${target?.type} (${data.targetId}), found: ${!!target}, team: ${target?.team}, dead: ${target?.isDead}`);
        if (target && target.team !== player.team && !target.isDead) {
            // Always cancel current attack state when targeting
            if (player.actionState === 'attacking' || player.actionState === 'crit_attacking') {
                player.attackTimer = 0;
                player.hasDealtDamage = true;
                player.actionState = 'idle';
            }
            player.target = target;
            player.moveTarget = null;
            // Let the update loop handle state transition to attacking when in range
        }
    });
    // Command: Cast Ability
    socket.on('castAbility', (data) => {
        const ctx = getLobbyContext();
        if (!ctx)
            return;
        const { player, engine } = ctx;
        if (!player)
            return;
        if (player.isDead)
            return;
        // Buffer ability cast if stunned or dashing (Input Buffering)
        // EXCEPT for Windwalker Q cast during dash, which handles its own EQ combo buffering
        const isWindwalkerEQ = player.championClass === 'windwalker' && data.key.toUpperCase() === 'Q' && player.isDashing;
        if ((player.stunTime > 0 || player.isDashing) && !isWindwalkerEQ) {
            player.bufferedAbility = {
                key: data.key,
                cursorX: data.cursorX,
                cursorZ: data.cursorZ,
                timestamp: Date.now()
            };
            console.log(`[BUFFER] Buffered ability ${data.key} for player ${player.name}`);
            return;
        }
        engine.executeAbilityCast(player, data.key, data.cursorX, data.cursorZ);
    });
    // Command: Upgrade Ability
    socket.on('upgradeAbility', (data) => {
        const ctx = getLobbyContext();
        if (!ctx)
            return;
        const { player, engine } = ctx;
        if (!player)
            return;
        if (player.isDead)
            return;
        const abKey = data.ability.toLowerCase();
        const success = player.upgradeAbility(abKey);
        if (success) {
            engine.spawnFloatingText(`+${data.ability}!`, player.pos, 'heal');
            console.log(`[UPGRADE] Player ${player.name} upgraded ${data.ability} to rank ${player.abilities[abKey].rank}`);
        }
    });
    // Command: Buy Item
    socket.on('buyItem', (data) => {
        const ctx = getLobbyContext();
        if (!ctx)
            return;
        const { player, engine } = ctx;
        if (!player)
            return;
        if (player.isDead)
            return;
        const basePos = player.team === 'blue' ? { x: 0, z: 350 } : { x: 0, z: -350 };
        const distToBase = Math.sqrt((player.pos.x - basePos.x) ** 2 + (player.pos.z - basePos.z) ** 2);
        if (distToBase >= 45) {
            socket.emit('itemBought', { success: false, reason: 'You must be at the fountain to shop!' });
            engine.spawnFloatingText("Need Fountain!", player.pos, 'crit');
            return;
        }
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
            engine.spawnFloatingText("Bought!", player.pos, 'gold');
        }
        else {
            socket.emit('itemBought', { success: false, reason: 'Not enough gold!' });
        }
    });
    // Command: Restart Game
    socket.on('restartGame', () => {
        const ctx = getLobbyContext();
        if (!ctx)
            return;
        const { engine } = ctx;
        // Reset map, keep active player entities
        const activePlayers = engine.entities.filter(e => e.type === 'player');
        engine.initMap();
        // Put back active players at start coords
        for (const p of activePlayers) {
            p.isDead = false;
            p.hp = p.maxHp;
            p.pos = { x: 0, y: 0, z: p.team === 'blue' ? 365 : -365 };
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
            engine.entities.push(p);
        }
        engine.broadcastMessage("Game restarted!", 3000);
    });
    // Action: Leave Lobby
    socket.on('leaveLobby', () => {
        const roomCode = socketToRoomMap.get(socket.id);
        const pid = socketToPlayerMap.get(socket.id);
        if (roomCode && pid) {
            const lobby = rooms.get(roomCode);
            if (lobby) {
                const playerInfo = lobby.players.find(p => p.id === pid);
                lobby.engine.broadcastMessage(`${playerInfo?.name || "Player"} has left the game.`, 2000);
                // Remove from lobby player list
                lobby.players = lobby.players.filter(p => p.id !== pid);
                // Remove entity from engine
                lobby.engine.removeEntity(pid);
                // If the host left and players remain, promote next player to host
                if (playerInfo?.isHost && lobby.players.length > 0) {
                    lobby.players[0].isHost = true;
                }
                // Send updated lobby state if still waiting
                if (lobby.status === 'waiting') {
                    sendLobbyState(lobby);
                }
                // Delete room if empty
                if (lobby.players.length === 0) {
                    rooms.delete(roomCode);
                    console.log(`Soba ${roomCode} izbrisana zbog neaktivnosti.`);
                }
            }
            socket.leave(roomCode);
            socketToRoomMap.delete(socket.id);
            socketToPlayerMap.delete(socket.id);
            socket.emit('leftLobby');
        }
    });
    // Disconnection
    socket.on('disconnect', () => {
        console.log(`Socket odspojen: ${socket.id}`);
        const roomCode = socketToRoomMap.get(socket.id);
        const pid = socketToPlayerMap.get(socket.id);
        if (roomCode && pid) {
            const lobby = rooms.get(roomCode);
            if (lobby) {
                const playerInfo = lobby.players.find(p => p.id === pid);
                lobby.engine.broadcastMessage(`${playerInfo?.name || "Player"} has left the game.`, 2000);
                // Remove from lobby player list
                lobby.players = lobby.players.filter(p => p.id !== pid);
                // Remove entity from engine
                lobby.engine.removeEntity(pid);
                // If the host left and players remain, promote next player to host
                if (playerInfo?.isHost && lobby.players.length > 0) {
                    lobby.players[0].isHost = true;
                }
                // Send updated lobby state if still waiting
                if (lobby.status === 'waiting') {
                    sendLobbyState(lobby);
                }
                // Delete room if empty
                if (lobby.players.length === 0) {
                    rooms.delete(roomCode);
                    console.log(`Soba ${roomCode} izbrisana zbog neaktivnosti.`);
                }
            }
            socketToRoomMap.delete(socket.id);
            socketToPlayerMap.delete(socket.id);
        }
    });
});
// Run server game loop (Tick rate ~30 times a second)
const dt = 1 / constants_1.TICK_RATE;
setInterval(() => {
    for (const [roomCode, lobby] of rooms.entries()) {
        if (lobby.status !== 'active')
            continue;
        if (lobby.engine.gameOver)
            continue;
        lobby.engine.update(dt);
        // Emit updates to room members only
        io.to(roomCode).emit('stateUpdate', lobby.engine.getUpdateState());
        // Pull messages
        const messages = lobby.engine.pullMessages();
        messages.forEach(msg => {
            io.to(roomCode).emit('gameMessage', msg);
        });
        // Pull screen shakes
        const shakes = lobby.engine.pullScreenShakes();
        shakes.forEach(intensity => {
            io.to(roomCode).emit('screenShake', intensity);
        });
    }
}, 1000 / constants_1.TICK_RATE);
// Fallback za klijent rute (sve ostale rute vraćaju index.html)
app.get('*', (req, res) => {
    res.sendFile(path_1.default.join(process.cwd(), '../client/dist/index.html'));
});
const PORT = process.env.PORT || 7860;
httpServer.listen(PORT, () => {
    console.log(`Server pokrenut na http://localhost:${PORT}`);
});
