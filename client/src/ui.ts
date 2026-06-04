import { EntityState, LobbyRoomState } from '../../shared/types';
import { sendBuyItem, sendRestart, sendUpgradeAbility, sendSelectChampion, sendAddBot, sendRemoveBot, sendChangeBotChampion } from './network';
import { ICONS } from './icons';

export function initUIListeners(): void {
  // Bind Shop buttons
  document.getElementById('buy-dmg')?.addEventListener('click', () => {
    sendBuyItem('dmg');
  });
  document.getElementById('buy-health')?.addEventListener('click', () => {
    sendBuyItem('health');
  });
  document.getElementById('buy-speed')?.addEventListener('click', () => {
    sendBuyItem('speed');
  });
  document.getElementById('buy-heal')?.addEventListener('click', () => {
    sendBuyItem('heal');
  });

  // Bind Restart button
  document.getElementById('btn-restart')?.addEventListener('click', () => {
    sendRestart();
  });

  // Bind Ability Upgrade buttons
  document.getElementById('up-q')?.addEventListener('click', () => sendUpgradeAbility('Q'));
  document.getElementById('up-w')?.addEventListener('click', () => sendUpgradeAbility('W'));
  document.getElementById('up-e')?.addEventListener('click', () => sendUpgradeAbility('E'));
  document.getElementById('up-r')?.addEventListener('click', () => sendUpgradeAbility('R'));
}

const elementCache: { [key: string]: HTMLElement | null } = {};
function getCachedElement(id: string): HTMLElement | null {
  let el = elementCache[id];
  if (el === undefined) {
    el = document.getElementById(id);
    elementCache[id] = el;
  }
  return el;
}

let messageTimer: any = null;
export function showMessage(text: string, duration = 3000): void {
  const msgEl = getCachedElement('game-messages');
  if (!msgEl) return;

  if (messageTimer) {
    clearTimeout(messageTimer);
  }

  msgEl.innerText = text;
  msgEl.style.opacity = '1';

  if (duration > 0) {
    messageTimer = setTimeout(() => {
      msgEl.style.opacity = '0';
    }, duration);
  }
}

export function updatePlayerHUD(player: EntityState): void {
  // HP Bar
  const hpPct = Math.max(0, player.hp / player.maxHp) * 100;
  const hpFill = getCachedElement('hud-health-fill');
  if (hpFill) {
    const wStr = hpPct + '%';
    if (hpFill.style.width !== wStr) hpFill.style.width = wStr;
  }

  const hpText = getCachedElement('hud-health-text');
  if (hpText) {
    const textStr = `${Math.ceil(player.hp)} / ${player.maxHp}`;
    if (hpText.innerText !== textStr) hpText.innerText = textStr;
  }

  // Focus (Mana/Energy) Bar
  const focusPct = Math.max(0, player.focus / player.maxFocus) * 100;
  const focusFill = getCachedElement('hud-focus-fill');
  if (focusFill) {
    const wStr = focusPct + '%';
    if (focusFill.style.width !== wStr) focusFill.style.width = wStr;
  }

  const focusText = getCachedElement('hud-focus-text');
  if (focusText) {
    const textStr = `${Math.floor(player.focus)} / ${player.maxFocus}`;
    if (focusText.innerText !== textStr) focusText.innerText = textStr;
  }

  // Stats text
  const statLvl = getCachedElement('stat-lvl');
  if (statLvl) {
    const lvlStr = `Level ${player.level} (${Math.floor(player.xp)}/${player.maxXp})`;
    if (statLvl.innerText !== lvlStr) statLvl.innerText = lvlStr;
  }

  const statDmg = getCachedElement('stat-dmg');
  if (statDmg) {
    const dmgStr = player.damage.toString();
    if (statDmg.innerText !== dmgStr) statDmg.innerText = dmgStr;
  }

  const statCrit = getCachedElement('stat-crit');
  if (statCrit) {
    const critStr = `${Math.floor(player.focus * 0.4)}%`;
    if (statCrit.innerText !== critStr) statCrit.innerText = critStr;
  }

  const statGold = getCachedElement('stat-gold');
  if (statGold) {
    const goldStr = Math.floor(player.gold).toString();
    if (statGold.innerText !== goldStr) statGold.innerText = goldStr;
  }

  const statSpeed = getCachedElement('stat-speed');
  if (statSpeed) {
    const speedStr = player.speed.toString();
    if (statSpeed.innerText !== speedStr) statSpeed.innerText = speedStr;
  }

  // Update Top-Right KDA & CS Overlay
  const trKda = getCachedElement('top-right-kda');
  if (trKda && trKda.style.display !== 'flex') {
    trKda.style.display = 'flex';
  }
  const trKdaVal = getCachedElement('tr-kda-val');
  if (trKdaVal) {
    const kdaStr = `${player.kills} / ${player.deaths} / ${player.assists}`;
    if (trKdaVal.innerText !== kdaStr) trKdaVal.innerText = kdaStr;
  }
  const trCsVal = getCachedElement('tr-cs-val');
  if (trCsVal) {
    const csStr = player.cs.toString();
    if (trCsVal.innerText !== csStr) trCsVal.innerText = csStr;
  }

  // Update abilities cooldown HUD overlay
  updateAbilitiesHUD(player);

  // Update Recall Bar
  const recallContainer = getCachedElement('recall-bar-container');
  if (recallContainer) {
    if (player.recallTimer > 0) {
      if (recallContainer.style.display !== 'flex') recallContainer.style.display = 'flex';
      const fill = getCachedElement('recall-bar-fill');
      if (fill) {
        const pct = (player.recallTimer / 8.0) * 100;
        const wStr = pct + '%';
        if (fill.style.width !== wStr) fill.style.width = wStr;
      }
      const text = getCachedElement('recall-bar-text');
      if (text) {
        const textStr = player.recallTimer.toFixed(1) + 's';
        if (text.innerText !== textStr) text.innerText = textStr;
      }
    } else {
      if (recallContainer.style.display !== 'none') recallContainer.style.display = 'none';
    }
  }
}

function updateAbilitiesHUD(player: EntityState): void {
  // Lazily inject static summoner spell icons
  const dIconBg = getCachedElement('ab-d')?.querySelector('.icon-bg');
  if (dIconBg && !dIconBg.innerHTML) {
    dIconBg.innerHTML = ICONS.summoner.d;
  }
  const fIconBg = getCachedElement('ab-f')?.querySelector('.icon-bg');
  if (fIconBg && !fIconBg.innerHTML) {
    fIconBg.innerHTML = ICONS.summoner.f;
  }

  const updateCd = (key: 'q' | 'w' | 'e' | 'r') => {
    const ab = player.abilities[key];
    const cdDiv = getCachedElement(`cd-${key}`);
    const cdText = getCachedElement(`cd-text-${key}`);
    
    if (cdDiv) {
      const hStr = ab.rank > 0 ? (ab.cd / ab.maxCd) * 100 + '%' : '0%';
      if (cdDiv.style.height !== hStr) cdDiv.style.height = hStr;
    }
    
    if (cdText) {
      if (ab.rank > 0 && ab.cd > 0) {
        const textVal = ab.cd >= 1.0 ? Math.ceil(ab.cd).toString() : ab.cd.toFixed(1);
        if (cdText.innerText !== textVal) cdText.innerText = textVal;
        if (cdText.style.display !== 'block') cdText.style.display = 'block';
      } else {
        if (cdText.innerText !== '') cdText.innerText = '';
        if (cdText.style.display !== 'none') cdText.style.display = 'none';
      }
    }
  };

  updateCd('q');
  updateCd('w');
  updateCd('e');
  updateCd('r');

  if (player.summoners) {
    const dCd = getCachedElement('cd-d');
    const dCdText = getCachedElement('cd-text-d');
    if (dCd) {
      const hStr = (player.summoners.d.cd / player.summoners.d.maxCd) * 100 + '%';
      if (dCd.style.height !== hStr) dCd.style.height = hStr;
    }
    if (dCdText) {
      const cd = player.summoners.d.cd;
      if (cd > 0) {
        const textVal = cd >= 1.0 ? Math.ceil(cd).toString() : cd.toFixed(1);
        if (dCdText.innerText !== textVal) dCdText.innerText = textVal;
        if (dCdText.style.display !== 'block') dCdText.style.display = 'block';
      } else {
        if (dCdText.innerText !== '') dCdText.innerText = '';
        if (dCdText.style.display !== 'none') dCdText.style.display = 'none';
      }
    }

    const fCd = getCachedElement('cd-f');
    const fCdText = getCachedElement('cd-text-f');
    if (fCd) {
      const hStr = (player.summoners.f.cd / player.summoners.f.maxCd) * 100 + '%';
      if (fCd.style.height !== hStr) fCd.style.height = hStr;
    }
    if (fCdText) {
      const cd = player.summoners.f.cd;
      if (cd > 0) {
        const textVal = cd >= 1.0 ? Math.ceil(cd).toString() : cd.toFixed(1);
        if (fCdText.innerText !== textVal) fCdText.innerText = textVal;
        if (fCdText.style.display !== 'block') fCdText.style.display = 'block';
      } else {
        if (fCdText.innerText !== '') fCdText.innerText = '';
        if (fCdText.style.display !== 'none') fCdText.style.display = 'none';
      }
    }
  }

  // Helper to determine if a skill is upgradeable
  const canUpgrade = (key: 'q' | 'w' | 'e' | 'r') => {
    if (player.skillPoints <= 0) return false;
    const ab = player.abilities[key];
    const maxRank = (key === 'r') ? 3 : 5;
    if (ab.rank >= maxRank) return false;
    if (key === 'r') {
      if (ab.rank === 0 && player.level < 6) return false;
      if (ab.rank === 1 && player.level < 11) return false;
      if (ab.rank === 2 && player.level < 16) return false;
    }
    return true;
  };

  // Update Q, W, E, R upgrade buttons, rank dots and unranked state
  const keys: ('q' | 'w' | 'e' | 'r')[] = ['q', 'w', 'e', 'r'];
  for (const key of keys) {
    const ab = player.abilities[key];
    const btn = getCachedElement(`up-${key}`);
    if (btn) {
      const displayStr = canUpgrade(key) ? 'flex' : 'none';
      if (btn.style.display !== displayStr) btn.style.display = displayStr;
    }

    const abilityEl = getCachedElement(`ab-${key}`);
    if (abilityEl) {
      const hasUnranked = abilityEl.classList.contains('unranked');
      if (ab.rank > 0) {
        if (hasUnranked) abilityEl.classList.remove('unranked');
      } else {
        if (!hasUnranked) abilityEl.classList.add('unranked');
      }
    }

    const dotsContainer = getCachedElement(`dots-${key}`);
    if (dotsContainer) {
      const dots = dotsContainer.getElementsByClassName('rank-dot');
      for (let i = 0; i < dots.length; i++) {
        const hasActive = dots[i].classList.contains('active');
        if (i < ab.rank) {
          if (!hasActive) dots[i].classList.add('active');
        } else {
          if (hasActive) dots[i].classList.remove('active');
        }
      }
    }
  }
}

export function updateTargetHUD(target: EntityState | null): void {
  const targetFrame = getCachedElement('target-frame');
  if (!targetFrame) return;

  if (target && !target.isDead) {
    if (targetFrame.style.display !== 'block') targetFrame.style.display = 'block';
    
    let tName = target.type === 'minion' ? 'Minion' : target.type === 'tower' ? 'Turret' : (target.type === 'base' ? 'Nexus' : (target.name || 'Player'));
    if (target.team === 'blue') {
      tName = "Blue " + tName;
    } else {
      tName = "Red " + tName;
    }
    
    const targetNameEl = getCachedElement('target-name');
    if (targetNameEl && targetNameEl.innerText !== tName) {
      targetNameEl.innerText = tName;
    }

    const targetHpPct = Math.max(0, target.hp / target.maxHp) * 100;
    const targetHpFill = getCachedElement('target-hp-fill');
    if (targetHpFill) {
      const wStr = targetHpPct + '%';
      if (targetHpFill.style.width !== wStr) targetHpFill.style.width = wStr;
    }
  } else {
    if (targetFrame.style.display !== 'none') targetFrame.style.display = 'none';
  }
}

export function updateGameOverUI(show: boolean, winningTeam: string | null, myTeam: string): void {
  const screen = getCachedElement('game-over-screen');
  const title = getCachedElement('game-over-title');
  if (!screen || !title) return;

  if (show && winningTeam) {
    if (screen.style.display !== 'flex') screen.style.display = 'flex';
    const isWin = winningTeam === myTeam;
    title.innerText = isWin ? "VICTORY" : "DEFEAT";
    const titleColor = isWin ? '#3498db' : '#e74c3c';
    if (title.style.color !== titleColor) title.style.color = titleColor;
  } else {
    if (screen.style.display !== 'none') screen.style.display = 'none';
  }
}

export function initLobbyListeners(
  onCreate: (name: string) => void,
  onJoin: (name: string, code: string) => void
): void {
  const btnCreate = document.getElementById('btn-create-lobby');
  const btnJoin = document.getElementById('btn-join-lobby');
  const nameInput = document.getElementById('player-name-input') as HTMLInputElement;
  const codeInput = document.getElementById('lobby-code-input') as HTMLInputElement;
  const errorEl = document.getElementById('lobby-error');

  btnCreate?.addEventListener('click', () => {
    const name = nameInput.value.trim();
    onCreate(name);
  });

  btnJoin?.addEventListener('click', () => {
    const name = nameInput.value.trim();
    const code = codeInput.value.trim().toUpperCase();

    if (!code) {
      if (errorEl) errorEl.innerText = "You must enter a room code!";
      return;
    }
    onJoin(name, code);
  });
}

export function showLobbyRoomScreen(): void {
  const homeScreen = getCachedElement('home-screen');
  const lobbyScreen = getCachedElement('lobby-room-screen');
  if (homeScreen) homeScreen.style.display = 'none';
  if (lobbyScreen) lobbyScreen.style.display = 'flex';
}

export function hideLobbyRoomScreen(): void {
  const lobbyScreen = getCachedElement('lobby-room-screen');
  if (lobbyScreen) lobbyScreen.style.display = 'none';
}

export function updateLobbyRoomUI(state: LobbyRoomState, myPlayerId: string | null): void {
  // Set room code
  const codeVal = getCachedElement('lobby-room-code-val');
  if (codeVal) codeVal.innerText = state.code;

  const codeTag = getCachedElement('lobby-code-tag');
  if (codeTag) codeTag.innerText = state.code;

  // Clear lists
  const blueList = getCachedElement('blue-team-players');
  const redList = getCachedElement('red-team-players');

  if (blueList) blueList.innerHTML = '';
  if (redList) redList.innerHTML = '';

  let isLocalPlayerHost = false;
  let myChampionClass: 'knight' | 'ranger' | 'windwalker' = 'knight';

  // Render players
  for (const p of state.players) {
    if (p.id === myPlayerId) {
      if (p.isHost) isLocalPlayerHost = true;
      myChampionClass = p.championClass;
    }

    const li = document.createElement('li');
    li.className = 'player-item' + (p.id === myPlayerId ? ' self-item' : '');
    const champEmoji = p.championClass === 'ranger' ? '🏹' : (p.championClass === 'windwalker' ? '🌪️' : '⚔️');
    li.innerHTML = `
      <span>${champEmoji} ${p.name} ${p.isHost ? '<span class="host-crown">👑</span>' : ''}</span>
      <span>${p.id === myPlayerId ? '<strong>(YOU)</strong>' : ''}</span>
    `;

    if (p.team === 'blue') {
      blueList?.appendChild(li);
    } else {
      redList?.appendChild(li);
    }
  }

  // Render bots
  for (const bot of state.bots) {
    const li = document.createElement('li');
    li.className = 'bot-item';

    if (isLocalPlayerHost) {
      li.innerHTML = `
        <span>🤖 ${bot.name}</span>
        <select class="bot-champ-select" data-botid="${bot.id}">
          <option value="knight" ${bot.championClass === 'knight' ? 'selected' : ''}>⚔️ Knight</option>
          <option value="ranger" ${bot.championClass === 'ranger' ? 'selected' : ''}>🏹 Ranger</option>
          <option value="windwalker" ${bot.championClass === 'windwalker' ? 'selected' : ''}>🌪️ Windwalker</option>
        </select>
        <button class="bot-remove-btn" data-botid="${bot.id}">✕</button>
      `;
    } else {
      const champLabel = bot.championClass === 'ranger' ? '🏹 Ranger' : (bot.championClass === 'windwalker' ? '🌪️ Windwalker' : '⚔️ Knight');
      li.innerHTML = `<span>🤖 ${bot.name}</span><span style="font-size:11px;color:#c8aa6e;">${champLabel}</span>`;
    }

    if (bot.team === 'blue') {
      blueList?.appendChild(li);
    } else {
      redList?.appendChild(li);
    }
  }

  // Bind bot remove and champion select events
  document.querySelectorAll('.bot-remove-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const botId = (e.currentTarget as HTMLElement).dataset.botid || '';
      sendRemoveBot(botId);
    });
  });

  document.querySelectorAll('.bot-champ-select').forEach(sel => {
    sel.addEventListener('change', (e) => {
      const target = e.currentTarget as HTMLSelectElement;
      const botId = target.dataset.botid || '';
      sendChangeBotChampion(botId, target.value as 'knight' | 'ranger' | 'windwalker');
    });
  });

  // Update champion picker button active states
  const knightBtn = getCachedElement('btn-pick-knight');
  const rangerBtn = getCachedElement('btn-pick-ranger');
  const windwalkerBtn = getCachedElement('btn-pick-windwalker');
  if (knightBtn && rangerBtn && windwalkerBtn) {
    knightBtn.className = 'champ-btn' + (myChampionClass === 'knight' ? ' active-knight' : '');
    rangerBtn.className = 'champ-btn' + (myChampionClass === 'ranger' ? ' active-ranger' : '');
    windwalkerBtn.className = 'champ-btn' + (myChampionClass === 'windwalker' ? ' active-windwalker' : '');
  }

  // Show/hide host-only controls
  const btnStart = getCachedElement('btn-start-game');
  const waitingMsg = getCachedElement('lobby-waiting-msg');
  const addBotBlue = getCachedElement('btn-add-bot-blue');
  const addBotRed = getCachedElement('btn-add-bot-red');

  if (isLocalPlayerHost) {
    if (btnStart) btnStart.style.display = 'block';
    if (waitingMsg) waitingMsg.style.display = 'none';
    if (addBotBlue) addBotBlue.style.display = 'block';
    if (addBotRed) addBotRed.style.display = 'block';
  } else {
    if (btnStart) btnStart.style.display = 'none';
    if (waitingMsg) waitingMsg.style.display = 'block';
    if (addBotBlue) addBotBlue.style.display = 'none';
    if (addBotRed) addBotRed.style.display = 'none';
  }
}

export function initLobbyRoomUIListeners(
  onSwitchTeam: () => void,
  onStartGame: () => void,
  onSelectChampion: (cls: 'knight' | 'ranger' | 'windwalker') => void,
  onAddBot: (team: 'blue' | 'red') => void
): void {
  document.getElementById('btn-switch-team')?.addEventListener('click', onSwitchTeam);
  document.getElementById('btn-start-game')?.addEventListener('click', onStartGame);
  document.getElementById('btn-pick-knight')?.addEventListener('click', () => onSelectChampion('knight'));
  document.getElementById('btn-pick-ranger')?.addEventListener('click', () => onSelectChampion('ranger'));
  document.getElementById('btn-pick-windwalker')?.addEventListener('click', () => onSelectChampion('windwalker'));
  document.getElementById('btn-add-bot-blue')?.addEventListener('click', () => onAddBot('blue'));
  document.getElementById('btn-add-bot-red')?.addEventListener('click', () => onAddBot('red'));
}

export function showLobbyError(message: string): void {
  const errorEl = getCachedElement('lobby-error');
  if (errorEl) {
    errorEl.innerText = message;
  }
}

export function showSettingsMenu(show: boolean): void {
  const menu = getCachedElement('settings-menu');
  if (menu) {
    menu.style.display = show ? 'flex' : 'none';
  }
}

let lastClass: string | null = null;

export function showHomeScreen(): void {
  lastClass = null; // Reset cached HUD class on exit!
  const home = getCachedElement('home-screen');
  const lobby = getCachedElement('lobby-room-screen');
  const gameOver = getCachedElement('game-over-screen');
  const targetFrame = getCachedElement('target-frame');
  const shop = getCachedElement('shop-panel');
  const settings = getCachedElement('settings-menu');

  if (home) home.style.display = 'flex';
  if (lobby) lobby.style.display = 'none';
  if (gameOver) gameOver.style.display = 'none';
  if (targetFrame) targetFrame.style.display = 'none';
  if (shop) shop.style.display = 'none';
  if (settings) settings.style.display = 'none';

  const trKda = getCachedElement('top-right-kda');
  if (trKda) trKda.style.display = 'none';
}

export function initSettingsMenuListeners(onResume: () => void, onExit: () => void): void {
  document.getElementById('btn-settings-resume')?.addEventListener('click', onResume);
  document.getElementById('btn-settings-exit')?.addEventListener('click', onExit);
}

/** Updates ability tooltips and key hints in HUD based on champion class */
export function updateAbilityHUDForClass(championClass: 'knight' | 'ranger' | 'windwalker'): void {
  if (lastClass === championClass) return; // Completely skips querying/writing if class hasn't changed!
  lastClass = championClass;

  const passiveTooltip = document.querySelector('.ability.passive .tooltip');
  const passiveIconBg = document.querySelector('#ab-passive .icon-bg');
  const qTooltip = document.querySelector('#ab-q .tooltip');
  const wTooltip = document.querySelector('#ab-w .tooltip');
  const eTooltip = document.querySelector('#ab-e .tooltip');
  const rTooltip = document.querySelector('#ab-r .tooltip');

  const qIconBg = document.querySelector('#ab-q .icon-bg');
  const wIconBg = document.querySelector('#ab-w .icon-bg');
  const eIconBg = document.querySelector('#ab-e .icon-bg');
  const rIconBg = document.querySelector('#ab-r .icon-bg');

  if (passiveTooltip) {
    if (championClass === 'windwalker') {
      passiveTooltip.innerHTML = '<div class="tooltip-title">Windwalker\'s Path (Passive)</div>Movement generates Flow (Focus). At 100 Flow, taking damage grants a shield (80 + 20 per Level) for 1.5s.<br><br><span class="tooltip-highlight">Double Critical Chance:</span> Critical strike chance is multiplied by 2.0.';
    } else {
      passiveTooltip.innerHTML = '<div class="tooltip-title">Focus (Passive)</div>Each attack generates 15 Focus. Critical hits generate double.<br><br>Each point of Focus grants <span class="tooltip-highlight">0.4% critical strike chance</span> (Max 40%).';
    }
  }

  if (passiveIconBg) passiveIconBg.innerHTML = ICONS[championClass].passive;
  if (qIconBg) qIconBg.innerHTML = ICONS[championClass].q;
  if (wIconBg) wIconBg.innerHTML = ICONS[championClass].w;
  if (eIconBg) eIconBg.innerHTML = ICONS[championClass].e;
  if (rIconBg) rIconBg.innerHTML = ICONS[championClass].r;

  if (championClass === 'ranger') {
    if (qTooltip) qTooltip.innerHTML = '<div class="tooltip-title">Focus Shot</div>Fire a quick arrow at your target, generating 20 Focus.<br><br><span style="color:#777;">Cooldown: 6s</span>';
    if (wTooltip) wTooltip.innerHTML = '<div class="tooltip-title">Volley</div>Fire a barrage of arrows in the direction of your cursor, slowing the first enemy hit by 60% for 3 seconds.<br><br><span style="color:#777;">Cooldown: 14s</span>';
    if (eTooltip) eTooltip.innerHTML = '<div class="tooltip-title">Dash</div>Spin and dash towards the cursor, dealing heavy damage (150% Attack Damage) to all enemies hit.<br><br><span style="color:#777;">Cooldown: 9s</span>';
    if (rTooltip) rTooltip.innerHTML = '<div class="tooltip-title">Crystal Arrow</div>Fires a long-range skillshot arrow that stuns the first enemy hit for 2 seconds!<br><br><span style="color:#777;">Cooldown: 80s</span>';
  } else if (championClass === 'windwalker') {
    if (qTooltip) qTooltip.innerHTML = '<div class="tooltip-title">Gale Thrust</div>Thrusts forward, dealing physical damage. On hit, grants a stack of Gathering Storm. At 2 stacks, fires a tornado that knocks up and stuns enemies.<br><br><span style="color:#777;">Cooldown: 5.2s</span>';
    if (wTooltip) wTooltip.innerHTML = '<div class="tooltip-title">Aero Barrier</div>Creates a wall of wind at target location for 4 seconds that blocks all enemy projectiles.<br><br><span style="color:#777;">Cooldown: 22s</span>';
    if (eTooltip) eTooltip.innerHTML = '<div class="tooltip-title">Cyclone Dash</div>Quickly dash to the target enemy, dealing damage. Cannot be cast on the same target for a few seconds.<br><br><span style="color:#777;">Cooldown: 1.5s</span>';
    if (rTooltip) rTooltip.innerHTML = '<div class="tooltip-title">Skyward Slash</div>Teleports to a nearby airborne (stunned) enemy champion, suspending them and dealing massive damage.<br><br><span style="color:#777;">Cooldown: 70s</span>';
  } else {
    if (qTooltip) qTooltip.innerHTML = '<div class="tooltip-title">Heal</div>Consumes all Focus to heal you.<br><br><b>Heals:</b> <span class="tooltip-highlight">50 HP</span> + (3 HP per 1 Focus).<br>Maximum 350 HP.<br><br><span style="color:#777;">Cooldown: 12s</span>';
    if (wTooltip) wTooltip.innerHTML = '<div class="tooltip-title">Intimidate</div>Slows the movement speed of all nearby enemies by 60% for 3 seconds.<br><br><span style="color:#777;">Cooldown: 14s</span>';
    if (eTooltip) eTooltip.innerHTML = '<div class="tooltip-title">Dash</div>Spin and dash towards the cursor, dealing heavy damage (150% Attack Damage) to all enemies hit.<br><br><span style="color:#777;">Cooldown: 9s</span>';
    if (rTooltip) rTooltip.innerHTML = '<div class="tooltip-title">Perseverance</div>Your health cannot drop below 1 HP for the next 5 seconds. You become unstoppable!<br><br><span style="color:#777;">Cooldown: 80s</span>';
  }
}
