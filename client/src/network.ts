import { io, Socket } from 'socket.io-client';
import { GameStateUpdate, LobbyRoomState } from '../../shared/types';
import { TICK_RATE } from '../../shared/constants';
import { GameEngine } from '../../server/src/game/GameEngine';

export let socket: Socket;
export let myPlayerId: string | null = null;
export let latestState: GameStateUpdate | null = null;
export let latestLobbyState: LobbyRoomState | null = null;

export function setLatestLobbyState(state: LobbyRoomState | null): void {
  latestLobbyState = state;
}

export function setLatestState(state: GameStateUpdate | null): void {
  latestState = state;
}

export let isOffline = false;
export let localEngine: GameEngine | null = null;
export let pingMs = 0;
export let lastStateReceivedTime = performance.now();

export function setOffline(val: boolean): void {
  isOffline = val;
}

export function setLocalEngine(engine: GameEngine | null): void {
  localEngine = engine;
}

export function setMyPlayerId(id: string | null): void {
  myPlayerId = id;
}

// Snapshot interpolation buffer
export interface Snapshot {
  state: GameStateUpdate;
  timestamp: number; // performance.now() when received
}

// Keep the last 15 snapshots for interpolation
const snapshotBuffer: Snapshot[] = [];
const SERVER_TICK_MS = 1000 / TICK_RATE; // ~33.3ms
const INTERP_DELAY_MS = 90; // Render 90ms behind (~2.7 ticks) for smooth buffer absorption without lag

export let clientRenderTime: number | null = null;

export function updateClientRenderTime(dt: number): void {
  if (snapshotBuffer.length < 2) {
    clientRenderTime = null;
    return;
  }

  const oldest = snapshotBuffer[0].timestamp;
  const newest = snapshotBuffer[snapshotBuffer.length - 1].timestamp;

  if (clientRenderTime === null) {
    clientRenderTime = newest - INTERP_DELAY_MS;
  } else {
    const dtMs = dt * 1000;
    const targetTime = newest - INTERP_DELAY_MS;
    const difference = targetTime - clientRenderTime;

    // Proportional speed adjustment to adapt smoothly to jitter
    let speed = 1.0 + (difference / 250);
    speed = Math.max(0.8, Math.min(1.2, speed));

    clientRenderTime += dtMs * speed;
  }

  // Keep playhead strictly clamped within active buffer bounds
  if (clientRenderTime < oldest) {
    clientRenderTime = oldest;
  } else if (clientRenderTime > newest) {
    clientRenderTime = newest;
  }
}

export function getInterpolatedSnapshot(): { prev: Snapshot; curr: Snapshot; t: number } | null {
  if (snapshotBuffer.length < 2 || clientRenderTime === null) return null;

  // Find the two snapshots that bracket clientRenderTime
  for (let i = snapshotBuffer.length - 1; i >= 1; i--) {
    const curr = snapshotBuffer[i];
    const prev = snapshotBuffer[i - 1];

    if (clientRenderTime >= prev.timestamp && clientRenderTime <= curr.timestamp) {
      const elapsed = clientRenderTime - prev.timestamp;
      const duration = curr.timestamp - prev.timestamp;
      const t = duration > 0 ? Math.min(1, elapsed / duration) : 1;
      return { prev, curr, t };
    }
  }

  // Fallback: use last two
  const last = snapshotBuffer[snapshotBuffer.length - 1];
  const secondLast = snapshotBuffer[snapshotBuffer.length - 2];
  return { prev: secondLast, curr: last, t: 1 };
}

export const gameMessagesQueue: { text: string; duration: number }[] = [];
export const screenShakeQueue: number[] = [];

export let onLobbyJoinedCallback: ((roomCode: string) => void) | null = null;
export let onLobbyErrorCallback: ((message: string) => void) | null = null;
export let onLobbyStateCallback: ((state: LobbyRoomState) => void) | null = null;
export let onGameStartedCallback: (() => void) | null = null;

export function setLobbyCallbacks(
  onJoined: (code: string) => void,
  onError: (msg: string) => void,
  onState: (state: LobbyRoomState) => void,
  onStarted: () => void
): void {
  onLobbyJoinedCallback = onJoined;
  onLobbyErrorCallback = onError;
  onLobbyStateCallback = onState;
  onGameStartedCallback = onStarted;
}

export function connectToServer(): Promise<string> {
  return new Promise((resolve) => {
    // Connect to local or current window host forcing websocket transport
    socket = io(window.location.origin, { transports: ['websocket'] });

    socket.on('connect', () => {
      console.log('Povezan na server!');
      resolve(socket.id || '');
    });

    socket.on('pongTest', (data: { timestamp: number }) => {
      const sample = Date.now() - data.timestamp;
      pingMs = pingMs === 0 ? sample : pingMs * 0.7 + sample * 0.3;
    });

    const pingInterval = setInterval(() => {
      if (socket && socket.connected) {
        socket.emit('pingTest', { timestamp: Date.now() });
      }
    }, 2000);

    socket.on('init', (data: { playerId: string }) => {
      myPlayerId = data.playerId;
      console.log('Inicijalizovan igrač ID:', myPlayerId);
    });

    socket.on('lobbyJoined', (data: { roomCode: string }) => {
      if (onLobbyJoinedCallback) {
        onLobbyJoinedCallback(data.roomCode);
      }
    });

    socket.on('lobbyError', (data: { message: string }) => {
      if (onLobbyErrorCallback) {
        onLobbyErrorCallback(data.message);
      }
    });

    socket.on('lobbyState', (state: LobbyRoomState) => {
      latestLobbyState = state;
      if (onLobbyStateCallback) {
        onLobbyStateCallback(state);
      }
    });

    socket.on('gameStarted', () => {
      if (onGameStartedCallback) {
        onGameStartedCallback();
      }
    });

    socket.on('stateUpdate', (state: GameStateUpdate) => {
      latestState = state;
      lastStateReceivedTime = performance.now();
      
      snapshotBuffer.push({
        state,
        timestamp: performance.now()
      });
      
      // Keep last 15 snapshots to provide a buffer for network jitter/spikes
      while (snapshotBuffer.length > 15) {
        snapshotBuffer.shift();
      }
    });

    socket.on('gameMessage', (data: { text: string; duration: number }) => {
      gameMessagesQueue.push(data);
    });

    socket.on('screenShake', (intensity: number) => {
      screenShakeQueue.push(intensity);
    });
  });
}

export function sendCreateLobby(playerName: string): void {
  if (socket) socket.emit('createLobby', { playerName });
}

export function sendJoinLobby(playerName: string, roomCode: string): void {
  if (socket) socket.emit('joinLobby', { playerName, roomCode });
}

export function sendMove(x: number, z: number): void {
  if (isOffline && localEngine) {
    const player = localEngine.entities.find(e => e.id === 'local-player');
    if (!player) return;
    if (player.isDead || player.stunTime > 0 || player.isDashing || player.actionState === 'thrusting') return;
    if (player.actionState === 'attacking' || player.actionState === 'crit_attacking') {
      player.attackTimer = 0;
      player.hasDealtDamage = true; // Clean reset
      player.actionState = 'idle';
    }
    player.target = null;
    player.moveTarget = { x, y: 0, z };
    player.actionState = 'moving';
  } else {
    if (socket) socket.emit('move', { x, z });
  }
}

export function sendPingGround(x: number, z: number): void {
  if (isOffline && localEngine) {
    localEngine.spawnParticle({ x, y: 0, z }, 0x2ecc71, 1.0, true);
  } else {
    if (socket) socket.emit('pingGround', { x, z });
  }
}

export function sendTarget(targetId: string): void {
  if (isOffline && localEngine) {
    const player = localEngine.entities.find(e => e.id === 'local-player');
    if (!player) return;
    if (player.isDead || player.stunTime > 0 || player.isDashing || player.actionState === 'thrusting') return;
    const target = localEngine.entities.find(e => e.id === targetId);
    if (target && target.team !== player.team && !target.isDead) {
      if (player.actionState === 'attacking' || player.actionState === 'crit_attacking') {
        player.attackTimer = 0;
        player.hasDealtDamage = true;
        player.actionState = 'idle';
      }
      player.target = target;
      player.moveTarget = null;
    }
  } else {
    if (socket) socket.emit('target', { targetId });
  }
}

export function sendCastAbility(key: string, cursorX?: number, cursorZ?: number): void {
  if (isOffline && localEngine) {
    const player = localEngine.entities.find(e => e.id === 'local-player');
    if (!player) return;

    // Buffer ability cast if stunned or dashing (Input Buffering)
    // EXCEPT for Windwalker Q cast during dash, which handles its own EQ combo buffering
    const isWindwalkerEQ = player.championClass === 'windwalker' && key.toUpperCase() === 'Q' && player.isDashing;
    if ((player.stunTime > 0 || player.isDashing) && !isWindwalkerEQ) {
      player.bufferedAbility = {
        key,
        cursorX,
        cursorZ,
        timestamp: Date.now()
      };
      return;
    }

    localEngine.executeAbilityCast(player, key, cursorX, cursorZ);
  } else {
    if (socket) socket.emit('castAbility', { key, cursorX, cursorZ });
  }
}

export function sendUpgradeAbility(ability: 'Q' | 'W' | 'E' | 'R'): void {
  if (isOffline && localEngine) {
    const player = localEngine.entities.find(e => e.id === 'local-player');
    if (player && !player.isDead) {
      const abKey = ability.toLowerCase() as 'q' | 'w' | 'e' | 'r';
      const success = player.upgradeAbility(abKey);
      if (success) {
        localEngine.spawnFloatingText(`+${ability}!`, player.pos, 'heal');
      }
    }
  } else {
    if (socket) socket.emit('upgradeAbility', { ability });
  }
}

export function sendBuyItem(item: 'dmg' | 'health' | 'speed' | 'heal'): void {
  if (isOffline && localEngine) {
    const player = localEngine.entities.find(e => e.id === 'local-player');
    if (!player) return;
    if (player.isDead) return;
    const prices = { dmg: 350, health: 300, speed: 200, heal: 50 };
    const price = prices[item];
    if (player.gold >= price) {
      player.gold -= price;
      if (item === 'dmg') player.damage += 15;
      if (item === 'health') {
        player.maxHp += 150;
        player.hp += 150;
      }
      if (item === 'speed') {
        player.speed += 10;
        player.baseSpeed += 10;
      }
      if (item === 'heal') {
        player.hp = player.maxHp;
      }
      localEngine.spawnFloatingText("Kupljeno!", player.pos, 'gold');
    }
  } else {
    if (socket) socket.emit('buyItem', { item });
  }
}

export function sendSwitchTeam(): void {
  if (isOffline) {
    // Offline: toggle team in latestLobbyState
    if (latestLobbyState) {
      const me = latestLobbyState.players.find(p => p.id === 'local-player');
      if (me) {
        me.team = me.team === 'blue' ? 'red' : 'blue';
        if (onLobbyStateCallback) onLobbyStateCallback({ ...latestLobbyState });
      }
    }
  } else {
    if (socket) socket.emit('switchTeam');
  }
}

export function sendStartGame(): void {
  console.log('[sendStartGame] isOffline:', isOffline, '| onGameStartedCallback:', !!onGameStartedCallback);
  if (isOffline) {
    // In offline mode there's no socket - fire the callback directly
    if (onGameStartedCallback) {
      console.log('[sendStartGame] Calling offline onGameStartedCallback');
      onGameStartedCallback();
    } else {
      console.warn('[sendStartGame] onGameStartedCallback is null!');
    }
  } else {
    if (socket) socket.emit('startGame');
  }
}

export function sendSelectChampion(championClass: 'knight' | 'ranger' | 'windwalker'): void {
  if (isOffline) {
    if (latestLobbyState) {
      const me = latestLobbyState.players.find(p => p.id === 'local-player');
      if (me) {
        me.championClass = championClass;
        if (onLobbyStateCallback) onLobbyStateCallback({ ...latestLobbyState });
      }
    }
  } else {
    if (socket) socket.emit('selectChampion', { championClass });
  }
}

export function sendAddBot(team: 'blue' | 'red'): void {
  if (isOffline) {
    if (latestLobbyState) {
      const teamBots = latestLobbyState.bots.filter(b => b.team === team);
      if (teamBots.length >= 5) return;
      const botId = `bot-${team}-${Math.random().toString(36).substr(2, 5)}`;
      latestLobbyState.bots.push({
        id: botId,
        name: `${team === 'blue' ? 'Blue' : 'Red'} Bot ${teamBots.length + 1}`,
        team,
        championClass: 'knight'
      });
      if (onLobbyStateCallback) onLobbyStateCallback({ ...latestLobbyState });
    }
  } else {
    if (socket) socket.emit('addBot', { team });
  }
}

export function sendRemoveBot(botId: string): void {
  if (isOffline) {
    if (latestLobbyState) {
      latestLobbyState.bots = latestLobbyState.bots.filter(b => b.id !== botId);
      // Rename remaining bots
      const blueBots = latestLobbyState.bots.filter(b => b.team === 'blue');
      blueBots.forEach((b, i) => b.name = `Blue Bot ${i + 1}`);
      const redBots = latestLobbyState.bots.filter(b => b.team === 'red');
      redBots.forEach((b, i) => b.name = `Red Bot ${i + 1}`);
      if (onLobbyStateCallback) onLobbyStateCallback({ ...latestLobbyState });
    }
  } else {
    if (socket) socket.emit('removeBot', { botId });
  }
}

export function sendChangeBotChampion(botId: string, championClass: 'knight' | 'ranger' | 'windwalker'): void {
  if (isOffline) {
    if (latestLobbyState) {
      const bot = latestLobbyState.bots.find(b => b.id === botId);
      if (bot) {
        bot.championClass = championClass;
        if (onLobbyStateCallback) onLobbyStateCallback({ ...latestLobbyState });
      }
    }
  } else {
    if (socket) socket.emit('changeBotChampion', { botId, championClass });
  }
}

export function sendRestart(): void {
  if (isOffline && localEngine) {
    const player = localEngine.entities.find(e => e.id === 'local-player');
    const chosenClass = player?.championClass || 'knight';
    const playerName = player?.name || 'Local Player';
    localEngine.initMap();
    localEngine.createEntity('player', 'blue', 0, 365, 'local-player', playerName, chosenClass);
  } else {
    if (socket) socket.emit('restartGame');
  }
}

export function sendLeaveLobby(): void {
  if (socket && !isOffline) {
    socket.emit('leaveLobby');
  }
}

export function resetNetworkState(): void {
  setOffline(false);
  setLocalEngine(null);
  setLatestState(null);
  latestLobbyState = null;
  setMyPlayerId(null);
  snapshotBuffer.length = 0;
  clientRenderTime = null;
  lastStateReceivedTime = performance.now();
}
