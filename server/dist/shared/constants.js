"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.BUSHES = exports.SPAWN_WAVE_INTERVAL = exports.TICK_RATE = exports.SHOP_PRICES = exports.ENTITY_STATS = exports.BRIDGE_WIDTH = exports.BRIDGE_LENGTH = exports.TEAM_RED = exports.TEAM_BLUE = void 0;
exports.TEAM_BLUE = 'blue';
exports.TEAM_RED = 'red';
exports.BRIDGE_LENGTH = 750;
exports.BRIDGE_WIDTH = 90;
exports.ENTITY_STATS = {
    player: {
        maxHp: 1200,
        damage: 110,
        range: 8.6,
        speed: 22.4,
        radius: 4.2
    },
    bot: {
        maxHp: 900,
        damage: 75,
        range: 38,
        speed: 16.1,
        radius: 4.2
    },
    minion: {
        maxHp: 300,
        damage: 25,
        range: 2,
        speed: 14,
        radius: 3.8
    },
    tower: {
        maxHp: 2000,
        damage: 120,
        range: 45,
        speed: 0,
        radius: 3.0
    },
    base: {
        maxHp: 4000,
        damage: 0,
        range: 0,
        speed: 0,
        radius: 6.5
    },
    windwall: {
        maxHp: 1,
        damage: 0,
        range: 0,
        speed: 0,
        radius: 0.1
    }
};
exports.SHOP_PRICES = {
    dmg: 350,
    health: 300,
    speed: 200,
    heal: 50
};
exports.TICK_RATE = 30; // 30 updates per second
exports.SPAWN_WAVE_INTERVAL = 15; // 15 seconds
exports.BUSHES = [
    { id: 'bush-blue-left', x: -20, z: 120, w: 10, d: 45 },
    { id: 'bush-blue-right', x: 20, z: 120, w: 10, d: 45 },
    { id: 'bush-red-left', x: -20, z: -120, w: 10, d: 45 },
    { id: 'bush-red-right', x: 20, z: -120, w: 10, d: 45 }
];
