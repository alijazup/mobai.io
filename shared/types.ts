export type EntityType = 'player' | 'bot' | 'minion' | 'tower' | 'base' | 'windwall';
export type Team = 'blue' | 'red';

export interface Position {
  x: number;
  y: number;
  z: number;
}

export interface AbilityState {
  cd: number;
  maxCd: number;
  rank: number;
}

export interface EntityState {
  id: string;
  type: EntityType;
  team: Team;
  hp: number;
  maxHp: number;
  pos: Position;
  rotationY: number;
  speed: number;
  damage: number;
  range: number;
  actionState: 'idle' | 'moving' | 'attacking' | 'crit_attacking' | 'thrusting';
  isDead: boolean;
  stunTime: number;
  slowTime: number;
  isInvincible: boolean;
  isDashing: boolean;
  focus: number;
  maxFocus: number;
  level: number;
  xp: number;
  maxXp: number;
  gold: number;
  kills: number;
  deaths: number;
  assists: number;
  cs: number;
  abilities: {
    q: AbilityState;
    w: AbilityState;
    e: AbilityState;
    r: AbilityState;
  };
  skillPoints: number;
  summoners: {
    d: { cd: number; maxCd: number };
    f: { cd: number; maxCd: number };
  };
  hasTarget: boolean;
  targetId: string | null;
  name?: string;
  insideBushId: string | null;
  revealedTimer: number;
  recallTimer: number;
  championClass: 'knight' | 'ranger' | 'windwalker';
  windwalkerQStacks?: number;
  dashedTargets?: { [targetId: string]: number };
  attackSpeed: number;
  knockupDuration: number;
  moveTarget?: Position | null;
}

export interface ProjectileState {
  id: string;
  pos: Position;
  targetId: string;
  sourceId: string;
  sourceTeam: Team;
  sourceType: EntityType;
  projType: 'normal' | 'volley' | 'ult' | 'tornado';
  speed: number;
  damage: number;
  isSkillshot?: boolean;
  dirX?: number;
  dirZ?: number;
  distanceTraveled?: number;
  maxRange?: number;
  hitEntityIds?: string[];
  isCrit?: boolean;
}

export interface FloatingTextState {
  id: string;
  text: string;
  pos: Position;
  type: 'normal' | 'crit' | 'gold' | 'heal';
  life: number; // 1.0 down to 0
}

export interface ParticleState {
  id: string;
  pos: Position;
  color: number;
  scale: number;
  isGroundPing: boolean;
  life: number;
  isRing?: boolean;
}

export interface GameStateUpdate {
  entities: EntityState[];
  projectiles: ProjectileState[];
  floatingTexts: FloatingTextState[];
  particles: ParticleState[];
  blueBaseHp: number;
  redBaseHp: number;
  gameOver: boolean;
  winningTeam: Team | null;
  spawnTimer: number;
}

export interface LobbyPlayerState {
  id: string;
  name: string;
  team: Team;
  isHost: boolean;
  championClass: 'knight' | 'ranger' | 'windwalker';
}

export interface LobbyBotState {
  id: string;
  name: string;
  team: Team;
  championClass: 'knight' | 'ranger' | 'windwalker';
}

export interface LobbyRoomState {
  code: string;
  players: LobbyPlayerState[];
  bots: LobbyBotState[];
  status: 'waiting' | 'active';
}
