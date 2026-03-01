'use strict';

// ─────────────────────────────────────────────
//  CANVAS SETUP
// ─────────────────────────────────────────────
const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d');
const W = canvas.width = Math.min(window.innerWidth, 940);
const H = canvas.height = Math.min(window.innerHeight, 660);

// Off-screen darkness canvas
const dk = document.createElement('canvas');
dk.width = W; dk.height = H;
const dc = dk.getContext('2d');

// ─────────────────────────────────────────────
//  CONSTANTS
// ─────────────────────────────────────────────
const TILE = 48;
const MAP_W = 25;
const MAP_H = 20;

const T_WALL = 0;
const T_FLOOR = 1;
const T_DOOR = 2;
const T_EXIT = 3;

// ─────────────────────────────────────────────
//  MAP BUILDER
// ─────────────────────────────────────────────
let map;

function buildMap() {
  map = Array.from({ length: MAP_H }, () => new Array(MAP_W).fill(T_WALL));

  function fillFloor(x1, y1, x2, y2) {
    for (let r = y1; r <= y2; r++)
      for (let c = x1; c <= x2; c++)
        map[r][c] = T_FLOOR;
  }
  function setTile(c, r, t) {
    if (r >= 0 && r < MAP_H && c >= 0 && c < MAP_W) map[r][c] = t;
  }

  // ── FLOOR 1 ──────────────────────────────
  fillFloor(1, 1, 5, 4);   // Living Room
  fillFloor(7, 1, 14, 4);   // Bedroom
  fillFloor(16, 1, 23, 4);   // Study

  // Doors between top rooms
  setTile(6, 2, T_DOOR); setTile(6, 3, T_DOOR);   // Living ↔️ Bedroom
  setTile(15, 2, T_DOOR); setTile(15, 3, T_DOOR);   // Bedroom ↔️ Study

  // ── TOP CORRIDOR ─────────────────────────
  fillFloor(1, 6, 23, 6);

  // Top rooms → corridor
  setTile(3, 5, T_DOOR); setTile(4, 5, T_DOOR);
  setTile(10, 5, T_DOOR); setTile(11, 5, T_DOOR);
  setTile(20, 5, T_DOOR); setTile(21, 5, T_DOOR);

  // ── FLOOR 2 ──────────────────────────────
  fillFloor(1, 8, 5, 12);  // Kitchen
  fillFloor(7, 8, 13, 12);  // Storage
  fillFloor(15, 8, 23, 12);  // Main Hall

  // Corridor → floor 2
  setTile(3, 7, T_DOOR); setTile(4, 7, T_DOOR);
  setTile(10, 7, T_DOOR); setTile(11, 7, T_DOOR);
  setTile(19, 7, T_DOOR); setTile(20, 7, T_DOOR);

  // Between floor-2 rooms
  setTile(6, 10, T_DOOR); setTile(6, 11, T_DOOR);
  setTile(14, 10, T_DOOR); setTile(14, 11, T_DOOR);

  // ── BASEMENT ─────────────────────────────
  // Stairway opening
  setTile(11, 13, T_DOOR); setTile(12, 13, T_DOOR);

  fillFloor(1, 14, 23, 18); // Basement open area

  // Small vault room in basement (master key inside)
  for (let c = 6; c <= 10; c++) {
    map[15][c] = T_WALL;
    map[17][c] = T_WALL;
  }
  map[16][6] = T_WALL;
  map[16][10] = T_WALL;
  // Vault door (enter from top)
  setTile(8, 15, T_DOOR); setTile(9, 15, T_DOOR);

  // Exit door (right side of basement)
  setTile(23, 16, T_EXIT);
}

// ─────────────────────────────────────────────
//  AUDIO
// ─────────────────────────────────────────────
let audio = null;

function initAudio() {
  if (audio) return;
  audio = new (window.AudioContext || window.webkitAudioContext)();
  startAmbient();
}

function note(freq, dur, type = 'sine', vol = 0.15, when = 0) {
  if (!audio) return;
  const t = audio.currentTime + when;
  const o = audio.createOscillator();
  const g = audio.createGain();
  o.connect(g); g.connect(audio.destination);
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.start(t); o.stop(t + dur + 0.05);
}

function startAmbient() {
  if (!audio) return;
  function drone() {
    if (!audio) return;
    const t = audio.currentTime;
    const o = audio.createOscillator();
    const g = audio.createGain();
    o.connect(g); g.connect(audio.destination);
    o.type = 'sine'; o.frequency.value = 42 + Math.random() * 12;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.035, t + 1.5);
    g.gain.linearRampToValueAtTime(0, t + 5);
    o.start(t); o.stop(t + 6);
    setTimeout(drone, 7000 + Math.random() * 8000);
  }
  setTimeout(drone, 1000);
}

function playDoor() { note(75, 0.4, 'square', 0.1); note(55, 0.35, 'sawtooth', 0.07, 0.05); }
function playPickup() { note(523, 0.1, 'sine', 0.12); note(659, 0.1, 'sine', 0.12, 0.1); note(784, 0.18, 'sine', 0.12, 0.2); }
function playScream() { [900, 700, 500, 350, 220].forEach((f, i) => note(f, 0.12, 'sawtooth', 0.22, i * 0.07)); }
function playWin() { [523, 659, 784, 1047, 1319].forEach((f, i) => note(f, 0.25, 'sine', 0.15, i * 0.22)); }
function playHeartbeat() { note(60, 0.08, 'sine', 0.08); note(55, 0.1, 'sine', 0.06, 0.15); }

// ─────────────────────────────────────────────
//  ITEM DEFINITIONS
// ─────────────────────────────────────────────
//  ITEM DEFINITIONS (5 Levels, 5 items each)
const ITEM_DEFS = [
  { id: 'rope', emoji: '🪢', label: 'Rope', col: 3, row: 2, level: 1 },
  { id: 'padlock', emoji: '🔒', label: 'Padlock', col: 11, row: 2, level: 1 },
  { id: 'wirecutter', emoji: '✂️', label: 'Wire Cutters', col: 21, row: 2, level: 2 },
  { id: 'screwdriver', emoji: '🪛', label: 'Screwdriver', col: 20, row: 10, level: 3 },
  { id: 'masterkey', emoji: '🗝️', label: 'Master Key', col: 8, row: 16, level: 5 },

  // --- NEW ITEMS ---
  { id: 'crowbar', emoji: '🪝', label: 'Crowbar', col: 2, row: 3, level: 1 },
  { id: 'battery', emoji: '🔋', label: 'Battery', col: 8, row: 3, level: 1 },
  { id: 'flashlight', emoji: '🔦', label: 'Flashlight', col: 12, row: 3, level: 1 },
  { id: 'hammer', emoji: '🔨', label: 'Hammer', col: 18, row: 3, level: 2 },
  { id: 'wrench', emoji: '🔧', label: 'Wrench', col: 22, row: 3, level: 2 },

  { id: 'gear', emoji: '⚙️', label: 'Cog/Gear', col: 2, row: 6, level: 2 },
  { id: 'candle', emoji: '🕯️', label: 'Candle', col: 14, row: 6, level: 2 },

  { id: 'matches', emoji: '🪔', label: 'Matches', col: 2, row: 9, level: 3 },
  { id: 'knife', emoji: '🔪', label: 'Knife', col: 4, row: 9, level: 3 },
  { id: 'gasoline', emoji: '⛽', label: 'Gasoline', col: 8, row: 9, level: 3 },
  { id: 'map', emoji: '🗺️', label: 'Old Map', col: 12, row: 9, level: 3 },
  { id: 'book', emoji: '📕', label: 'Spellbook', col: 16, row: 9, level: 4 },
  { id: 'potion', emoji: '🧪', label: 'Acid Vial', col: 22, row: 9, level: 4 },

  { id: 'plank', emoji: '🪵', label: 'Wood Plank', col: 3, row: 11, level: 4 },
  { id: 'bone', emoji: '🦴', label: 'Bone', col: 9, row: 11, level: 4 },
  { id: 'skull', emoji: '💀', label: 'Skull', col: 17, row: 11, level: 4 },
  { id: 'amulet', emoji: '🧿', label: 'Amulet', col: 21, row: 11, level: 5 },

  { id: 'coin', emoji: '🪙', label: 'Gold Coin', col: 2, row: 15, level: 5 },
  { id: 'diary', emoji: '📓', label: 'Diary', col: 4, row: 17, level: 5 },
  { id: 'gem', emoji: '💎', label: 'Red Gem', col: 20, row: 15, level: 5 },
];

// ─────────────────────────────────────────────
//  GAME STATE
// ─────────────────────────────────────────────
let player, enemies, items, noises, lives, gameState, jsCooldown, caughtBy, showMsg, heartTimer;
let currentLevel = 1;

function initGame(level = 1) {
  currentLevel = level;
  buildMap();

  player = {
    x: 2 * TILE + TILE / 2, y: 2 * TILE + TILE / 2,
    angle: 0,
    speed: 2.2, sneakSpeed: 0.75,
    sneaking: false,
    radius: 13,
    inventory: [],
  };

  enemies = [
    {
      id: 'grevera', emoji: '🧟‍♀️',
      x: 21 * TILE + TILE / 2, y: 2 * TILE + TILE / 2,
      angle: Math.PI, radius: 15,
      speed: 0.85, chaseSpeed: 1.35,
      state: 'patrol', target: null, stateTimer: 0,
      patrolIdx: 0,
      patrolPts: [{ c: 21, r: 2 }, { c: 17, r: 2 }, { c: 11, r: 2 }, { c: 11, r: 6 }, { c: 21, r: 6 }, { c: 21, r: 2 }]
        .map(p => ({ x: p.c * TILE + TILE / 2, y: p.r * TILE + TILE / 2 })),
      hearRange: 300, sightRange: 215, sightAngle: Math.PI / 2.5,
      stuckTimer: 0, lx: 0, ly: 0,
    },
    {
      id: 'grandpa', emoji: '🧛‍♂️',
      x: 3 * TILE + TILE / 2, y: 10 * TILE + TILE / 2,
      angle: 0, radius: 15,
      speed: 0.95, chaseSpeed: 1.55,
      state: 'patrol', target: null, stateTimer: 0,
      patrolIdx: 0,
      patrolPts: [{ c: 3, r: 10 }, { c: 11, r: 10 }, { c: 20, r: 10 }, { c: 20, r: 16 }, { c: 3, r: 16 }, { c: 3, r: 10 }]
        .map(p => ({ x: p.c * TILE + TILE / 2, y: p.r * TILE + TILE / 2 })),
      hearRange: 240, sightRange: 250, sightAngle: Math.PI / 2.0,
      stuckTimer: 0, lx: 0, ly: 0,
    },
  ];

  items = ITEM_DEFS.filter(d => d.level === currentLevel).map(d => ({
    ...d,
    x: d.col * TILE + TILE / 2,
    y: d.row * TILE + TILE / 2,
    collected: false,
  }));

  noises = [];
  lives = 5; // Reset lives per level
  jsCooldown = 0;
  caughtBy = null;
  showMsg = null;
  heartTimer = 0;
  gameState = 'playing';
}

// ─────────────────────────────────────────────
//  INPUT
// ─────────────────────────────────────────────
const keys = {};
let mouseX = W / 2, mouseY = H / 2;
let lastDoorSnd = 0;

document.addEventListener('keydown', e => {
  if (e.code === 'KeyP') {
    if (gameState === 'playing') gameState = 'paused';
    else if (gameState === 'paused') gameState = 'playing';
  }
  if (!keys[e.code]) {
    if ((e.code === 'KeyE' || e.code === 'Space') && gameState === 'playing') doInteract();
  }
  keys[e.code] = true;
  if (e.code !== 'F12') e.preventDefault();
});
document.addEventListener('keyup', e => { keys[e.code] = false; });

canvas.addEventListener('mousemove', e => {
  const r = canvas.getBoundingClientRect();
  mouseX = e.clientX - r.left;
  mouseY = e.clientY - r.top;
});

canvas.addEventListener('click', () => {
  initAudio();
  if (gameState === 'start') {
    const bx = W / 2 - 120, by = H * 0.85 - 25, bw = 240, bh = 50;
    if (mouseX >= bx && mouseX <= bx + bw && mouseY >= by && mouseY <= by + bh) initGame(1);
  } else if (gameState === 'gameover') {
    initGame(1);
  } else if (gameState === 'level_transition') {
    initGame(currentLevel + 1);
  } else if (gameState === 'win') {
    initGame(1);
  } else if (gameState === 'caught' && jsCooldown < 80) {
    respawn();
  } else if (gameState === 'playing') {
    const px = W - 110, py = H - 40, pw = 100, ph = 30;
    if (mouseX >= px && mouseX <= px + pw && mouseY >= py && mouseY <= py + ph) gameState = 'paused';
  } else if (gameState === 'paused') {
    const rx = W / 2 - 100, ry = H * 0.55 - 25, rw = 200, rh = 50;
    if (mouseX >= rx && mouseX <= rx + rw && mouseY >= ry && mouseY <= ry + rh) gameState = 'playing';
  }
});

function doInteract() {
  const R2 = 68 * 68;

  // Check items
  for (const it of items) {
    if (it.collected) continue;
    const dx = it.x - player.x, dy = it.y - player.y;
    if (dx * dx + dy * dy < R2) {
      it.collected = true;
      player.inventory.push(it.id);
      playPickup();
      makeNoise(player.x, player.y, 95, true);
      showMsg = { text: `Picked up: ${it.label}`, timer: 130 };
      return;
    }
  }

  // Check exit
  const ex = 23 * TILE + TILE / 2, ey = 16 * TILE + TILE / 2;
  const edx = ex - player.x, edy = ey - player.y;
  if (edx * edx + edy * edy < 90 * 90) {
    const levelItems = ITEM_DEFS.filter(d => d.level === currentLevel);
    if (levelItems.every(d => player.inventory.includes(d.id))) {
      if (currentLevel < 5) {
        gameState = 'level_transition';
        playWin();
      } else {
        gameState = 'win';
        playWin();
      }
    } else {
      const miss = levelItems.find(d => !player.inventory.includes(d.id));
      showMsg = { text: `You need: ${miss.label}!`, timer: 100 };
    }
  }
}

// ─────────────────────────────────────────────
//  PHYSICS
// ─────────────────────────────────────────────
function getTile(wx, wy) {
  const c = Math.floor(wx / TILE), r = Math.floor(wy / TILE);
  if (c < 0 || c >= MAP_W || r < 0 || r >= MAP_H) return T_WALL;
  return map[r][c];
}
function passable(t) { return t !== T_WALL; }

function moveEntity(ent, dx, dy) {
  const r = ent.radius * 0.82;
  const nx = ent.x + dx, ny = ent.y + dy;
  if (passable(getTile(nx + r, ent.y)) && passable(getTile(nx - r, ent.y)) &&
    passable(getTile(nx + r, ent.y + r * 0.5)) && passable(getTile(nx - r, ent.y + r * 0.5)) &&
    passable(getTile(nx + r, ent.y - r * 0.5)) && passable(getTile(nx - r, ent.y - r * 0.5)))
    ent.x = nx;
  if (passable(getTile(ent.x, ny + r)) && passable(getTile(ent.x, ny - r)) &&
    passable(getTile(ent.x + r * 0.5, ny + r)) && passable(getTile(ent.x - r * 0.5, ny + r)) &&
    passable(getTile(ent.x + r * 0.5, ny - r)) && passable(getTile(ent.x - r * 0.5, ny - r)))
    ent.y = ny;
}

function makeNoise(x, y, radius, fromPlayer) {
  noises.push({ x, y, radius, timer: 80, fromPlayer });
  if (!fromPlayer) return;
  for (const e of enemies) {
    const dx = x - e.x, dy = y - e.y;
    if (dx * dx + dy * dy < (e.hearRange + radius) * (e.hearRange + radius)) {
      if (e.state === 'patrol') {
        e.state = 'investigate';
        e.target = { x, y };
        e.stateTimer = 260;
      }
    }
  }
}

function losOk(x1, y1, x2, y2) {
  const S = 28;
  for (let i = 1; i < S; i++) {
    const t = i / S;
    if (getTile(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t) === T_WALL) return false;
  }
  return true;
}

// ─────────────────────────────────────────────
//  UPDATE
// ─────────────────────────────────────────────
function update() {
  if (jsCooldown > 0) jsCooldown--;

  if (gameState !== 'playing') return;
  if (!player) return;

  // Decay noises & message
  noises = noises.filter(n => { n.timer--; return n.timer > 0; });
  if (showMsg) { showMsg.timer--; if (showMsg.timer <= 0) showMsg = null; }

  // Heartbeat when enemies are close
  heartTimer--;
  const closeDist = Math.min(...enemies.map(e => { const dx = e.x - player.x, dy = e.y - player.y; return Math.sqrt(dx * dx + dy * dy); }));
  if (closeDist < 200 && heartTimer <= 0) { playHeartbeat(); heartTimer = closeDist < 100 ? 18 : 35; }

  // ── Player Movement ────────────────────────
  player.sneaking = !!(keys['ShiftLeft'] || keys['ShiftRight']);
  const spd = player.sneaking ? player.sneakSpeed : player.speed;

  let dx = 0, dy = 0;
  if (keys['KeyW'] || keys['ArrowUp']) dy -= 1;
  if (keys['KeyS'] || keys['ArrowDown']) dy += 1;
  if (keys['KeyA'] || keys['ArrowLeft']) dx -= 1;
  if (keys['KeyD'] || keys['ArrowRight']) dx += 1;
  if (dx !== 0 && dy !== 0) { const s = 1 / Math.SQRT2; dx *= s; dy *= s; }
  player.isMoving = dx !== 0 || dy !== 0;

  if (player.isMoving) {
    // Door crossing noise
    const ahead = getTile(player.x + dx * TILE * 0.4, player.y + dy * TILE * 0.4);
    if (ahead === T_DOOR) {
      const now = Date.now();
      if (now - lastDoorSnd > 900) { playDoor(); makeNoise(player.x, player.y, 230, true); lastDoorSnd = now; }
    }
    moveEntity(player, dx * spd, dy * spd);
    if (!player.sneaking && Math.random() < 0.045) makeNoise(player.x, player.y, 115, true);
  }

  // Flashlight tracks mouse smoothly (world coords)
  const cam = getCamera();
  const wmx = mouseX + cam.x, wmy = mouseY + cam.y;
  const mdx = wmx - player.x, mdy = wmy - player.y;
  if (mdx * mdx + mdy * mdy > 80) {
    const tgt = Math.atan2(mdy, mdx);
    let adiff = tgt - player.angle;
    while (adiff > Math.PI) adiff -= Math.PI * 2;
    while (adiff < -Math.PI) adiff += Math.PI * 2;
    player.angle += adiff * 0.14; // smooth lag
  }

  // ── Enemy AI ───────────────────────────────
  for (const e of enemies) updateEnemy(e);
}

function updateEnemy(e) {
  e.stateTimer = Math.max(0, e.stateTimer - 1);

  const pdx = player.x - e.x, pdy = player.y - e.y;
  const pd2 = pdx * pdx + pdy * pdy, pd = Math.sqrt(pd2);

  // Vision check
  let canSee = false;
  if (pd < e.sightRange) {
    let diff = Math.atan2(pdy, pdx) - e.angle;
    while (diff > Math.PI) diff -= 2 * Math.PI;
    while (diff < -Math.PI) diff += 2 * Math.PI;
    if (Math.abs(diff) < e.sightAngle && losOk(e.x, e.y, player.x, player.y)) canSee = true;
  }
  if (pd < e.radius + player.radius + 6) canSee = true;

  if (canSee) {
    e.state = 'chase'; e.target = { x: player.x, y: player.y }; e.stateTimer = 220;
  } else if (e.state === 'chase') {
    e.target = { x: player.x, y: player.y };
    if (e.stateTimer <= 0) e.state = 'patrol';
  }

  // Hear noises (only if not chasing)
  if (e.state !== 'chase') {
    for (const n of noises) {
      if (!n.fromPlayer) continue;
      const nx = n.x - e.x, ny = n.y - e.y;
      if (nx * nx + ny * ny < (e.hearRange + n.radius) * (e.hearRange + n.radius)) {
        if (e.state === 'patrol') { e.state = 'investigate'; e.target = { x: n.x, y: n.y }; e.stateTimer = 270; break; }
      }
    }
  }

  // Move toward target
  const spd = e.state === 'chase' ? e.chaseSpeed : e.speed;

  if (e.state === 'patrol') {
    const pt = e.patrolPts[e.patrolIdx];
    const tx = pt.x - e.x, ty = pt.y - e.y, dist = Math.sqrt(tx * tx + ty * ty);
    if (dist < 14) { e.patrolIdx = (e.patrolIdx + 1) % e.patrolPts.length; }
    else { e.angle = Math.atan2(ty, tx); moveEntity(e, (tx / dist) * spd, (ty / dist) * spd); }
  } else {
    const tx = e.target.x - e.x, ty = e.target.y - e.y, dist = Math.sqrt(tx * tx + ty * ty);
    if (dist < 14 && e.state === 'investigate') { e.state = 'patrol'; }
    else if (dist > 1) { e.angle = Math.atan2(ty, tx); moveEntity(e, (tx / dist) * spd, (ty / dist) * spd); }
  }

  // Anti-stuck
  e.stuckTimer++;
  if (e.stuckTimer > 70) {
    if (Math.abs(e.x - e.lx) + Math.abs(e.y - e.ly) < 2 && e.state !== 'patrol') {
      e.patrolIdx = (e.patrolIdx + 1) % e.patrolPts.length; e.state = 'patrol';
    }
    e.lx = e.x; e.ly = e.y; e.stuckTimer = 0;
  }

  // Catch!
  const cdx = player.x - e.x, cdy = player.y - e.y;
  if (cdx * cdx + cdy * cdy < (player.radius + e.radius) * (player.radius + e.radius)) {
    if (jsCooldown <= 0) catchPlayer(e);
  }
}

function catchPlayer(e) {
  gameState = 'caught'; caughtBy = e;
  lives--; jsCooldown = 160;
  playScream();
}

function respawn() {
  player.x = 2 * TILE + TILE / 2; player.y = 2 * TILE + TILE / 2;
  if (caughtBy) { caughtBy.x = caughtBy.patrolPts[0].x; caughtBy.y = caughtBy.patrolPts[0].y; caughtBy.state = 'patrol'; }
  noises = [];
  if (lives <= 0) { gameState = 'gameover'; return; }
  gameState = 'playing'; jsCooldown = 80;
}

// ─────────────────────────────────────────────
//  CAMERA
// ─────────────────────────────────────────────
function getCamera() {
  if (!player) return { x: 0, y: 0 };
  return {
    x: Math.max(0, Math.min(MAP_W * TILE - W, player.x - W / 2)),
    y: Math.max(0, Math.min(MAP_H * TILE - H, player.y - H / 2)),
  };
}

// ─────────────────────────────────────────────
//  RENDER
// ─────────────────────────────────────────────
function render() {
  ctx.clearRect(0, 0, W, H);

  if (gameState === 'start') { drawStart(); return; }
  if (gameState === 'level_transition') { drawLevelTransition(); return; }
  if (gameState === 'win') { drawWin(); return; }
  if (gameState === 'gameover') { drawGameover(); return; }
  if (!player) return;

  const cam = getCamera();

  ctx.save();
  ctx.translate(-cam.x, -cam.y);
  drawTiles(cam);
  drawNoises();
  drawItems();
  drawEnemies();
  drawPlayer();
  ctx.restore();

  drawDark(cam);
  drawHUD(cam);

  if (gameState === 'caught') drawCaught();
  if (gameState === 'paused') drawPaused();

  // Custom cursor
  ctx.beginPath(); ctx.arc(mouseX, mouseY, 4, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,200,0.8)'; ctx.fill();
  ctx.beginPath(); ctx.arc(mouseX, mouseY, 8, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255,255,200,0.4)'; ctx.lineWidth = 1; ctx.stroke();
}

// ─ Tiles ─
const FLOOR_A = '#1c1408', FLOOR_B = '#191208', WALL_D = '#0d0d0d', WALL_E = '#1a1a1a';

function drawTiles(cam) {
  const sc = Math.max(0, Math.floor(cam.x / TILE));
  const ec = Math.min(MAP_W - 1, Math.ceil((cam.x + W) / TILE));
  const sr = Math.max(0, Math.floor(cam.y / TILE));
  const er = Math.min(MAP_H - 1, Math.ceil((cam.y + H) / TILE));

  for (let r = sr; r <= er; r++) {
    for (let c = sc; c <= ec; c++) {
      const t = map[r][c];
      const x = c * TILE, y = r * TILE;
      if (t === T_WALL) {
        ctx.fillStyle = WALL_D; ctx.fillRect(x, y, TILE, TILE);
        ctx.fillStyle = WALL_E; ctx.fillRect(x, y, TILE, 3); ctx.fillRect(x, y, 3, TILE);
        ctx.fillStyle = 'rgba(255,255,255,0.02)'; ctx.fillRect(x, y, TILE, TILE);
      } else if (t === T_FLOOR) {
        ctx.fillStyle = (r + c) % 2 === 0 ? FLOOR_A : FLOOR_B; ctx.fillRect(x, y, TILE, TILE);
        ctx.strokeStyle = 'rgba(0,0,0,0.2)'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(x, y + TILE * 0.5); ctx.lineTo(x + TILE, y + TILE * 0.5); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x + TILE * 0.5, y); ctx.lineTo(x + TILE * 0.5, y + TILE); ctx.stroke();
      } else if (t === T_DOOR) {
        ctx.fillStyle = '#221508'; ctx.fillRect(x, y, TILE, TILE);
        ctx.strokeStyle = '#5a3510'; ctx.lineWidth = 2; ctx.strokeRect(x + 2, y + 2, TILE - 4, TILE - 4);
        ctx.fillStyle = 'rgba(255,180,80,0.04)'; ctx.fillRect(x, y, TILE, TILE);
      } else if (t === T_EXIT) {
        ctx.fillStyle = '#051505'; ctx.fillRect(x, y, TILE, TILE);
        const grd = ctx.createRadialGradient(x + TILE / 2, y + TILE / 2, 0, x + TILE / 2, y + TILE / 2, TILE * 0.9);
        grd.addColorStop(0, 'rgba(0,220,0,0.22)'); grd.addColorStop(1, 'rgba(0,220,0,0)');
        ctx.fillStyle = grd; ctx.fillRect(x - TILE / 2, y - TILE / 2, TILE * 2, TILE * 2);
        ctx.strokeStyle = '#00bb00'; ctx.lineWidth = 2; ctx.strokeRect(x + 3, y + 3, TILE - 6, TILE - 6);
        ctx.font = '26px serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('🚪', x + TILE / 2, y + TILE / 2);
      }
    }
  }
  // Room labels (subtle)
  ctx.fillStyle = 'rgba(255,255,255,0.04)'; ctx.font = '10px monospace'; ctx.textAlign = 'center';
  const labels = [
    { t: 'LIVING ROOM', c: 3, r: 2.5 }, { t: 'BEDROOM', c: 10.5, r: 2.5 }, { t: 'STUDY', c: 19.5, r: 2.5 },
    { t: 'KITCHEN', c: 3, r: 10 }, { t: 'STORAGE', c: 10, r: 10 }, { t: 'MAIN HALL', c: 19, r: 10 },
    { t: 'BASEMENT', c: 12, r: 16 },
  ];
  for (const l of labels) ctx.fillText(l.t, l.c * TILE, l.r * TILE);
}

// ─ Noises ─
function drawNoises() {
  for (const n of noises) {
    if (!n.fromPlayer) continue;
    const a = (n.timer / 80) * 0.32;
    ctx.strokeStyle = `rgba(255,235,60,${a})`; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(n.x, n.y, n.radius * (1 - n.timer / 80), 0, Math.PI * 2); ctx.stroke();
  }
}

// ─ Items ─
function drawItems() {
  const t = Date.now();
  for (const it of items) {
    if (it.collected) continue;
    const hover = 4 * Math.sin(t / 350 + it.x * 0.05);
    const itY = it.y + hover;
    const pulse = 0.18 + 0.08 * Math.sin(t / 420);
    const g = ctx.createRadialGradient(it.x, itY, 0, it.x, itY, 30);
    g.addColorStop(0, `rgba(255,200,40,${pulse + 0.1})`); g.addColorStop(1, 'rgba(255,200,40,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(it.x, itY, 30, 0, Math.PI * 2); ctx.fill();
    ctx.font = '22px serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(it.emoji, it.x, itY);
  }
}

// ─ Enemies ─
function drawEnemies() {
  const t = Date.now();
  for (const e of enemies) {
    const isMoving = e.state === 'patrol' || e.state === 'investigate' || e.state === 'chase';
    const bob = isMoving ? 2.5 * Math.sin(t / 90 + e.x * 0.1) : 0;
    const ey = e.y + bob;

    // Sight cone
    ctx.save();
    ctx.globalAlpha = e.state === 'chase' ? 0.20 : e.state === 'investigate' ? 0.13 : 0.06;
    ctx.fillStyle = e.state === 'chase' ? '#ff1010' : '#ffff10';
    ctx.beginPath();
    ctx.moveTo(e.x, e.y); // cone emits from base
    ctx.arc(e.x, e.y, e.sightRange * 0.85, e.angle - e.sightAngle, e.angle + e.sightAngle);
    ctx.closePath(); ctx.fill();
    ctx.restore();

    // Body shadow
    ctx.beginPath(); ctx.ellipse(e.x, e.y + e.radius, e.radius * 0.7, e.radius * 0.22, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.fill();

    // Body
    ctx.beginPath(); ctx.arc(e.x, ey, e.radius, 0, Math.PI * 2);
    ctx.fillStyle = e.state === 'chase' ? '#8b0000' : '#3a1a08'; ctx.fill();
    ctx.strokeStyle = e.state === 'chase' ? '#ff4040' : '#6a3a18'; ctx.lineWidth = 2; ctx.stroke();

    ctx.font = `${e.radius * 1.8}px serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(e.emoji, e.x, ey - 1);

    // State badge
    if (e.state !== 'patrol') {
      const bx = e.x + e.radius - 4, by = ey - e.radius + 4;
      ctx.beginPath(); ctx.arc(bx, by, 9, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0,0,0,0.85)'; ctx.fill();
      ctx.fillStyle = e.state === 'chase' ? '#ff3030' : '#ffdd00';
      ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(e.state === 'chase' ? '!' : '?', bx, by + 1);
    }
  }
}

// ─ Player ─
function drawPlayer() {
  const t = Date.now();
  const bob = player.isMoving ? 2.5 * Math.sin(t / 80) : 0;
  const py = player.y + bob;

  // Shadow
  ctx.beginPath(); ctx.ellipse(player.x, player.y + player.radius, player.radius * 0.65, player.radius * 0.22, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0,0,0,0.38)'; ctx.fill();

  // Body
  ctx.beginPath(); ctx.arc(player.x, py, player.radius, 0, Math.PI * 2);
  ctx.fillStyle = player.sneaking ? '#2d4a2d' : '#3a6a3a'; ctx.fill();
  ctx.strokeStyle = player.sneaking ? '#4a7a4a' : '#70b070'; ctx.lineWidth = 1.5; ctx.stroke();

  // Flashlight direction
  ctx.strokeStyle = 'rgba(180,220,180,0.4)'; ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(player.x, py);
  ctx.lineTo(player.x + Math.cos(player.angle) * 17, py + Math.sin(player.angle) * 17);
  ctx.stroke();

  // Emoji
  ctx.font = `${player.radius * 1.35}px serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('🧍', player.x, py - 1);
}

// ─ Lighting / Darkness ─
function drawDark(cam) {
  const px = player.x - cam.x, py = player.y - cam.y;

  dc.clearRect(0, 0, W, H);
  dc.fillStyle = 'rgba(0,0,0,0.96)';
  dc.fillRect(0, 0, W, H);

  dc.globalCompositeOperation = 'destination-out';

  // Flashlight cone (with flicker)
  const flicker = Math.sin(Date.now() / 60) * 5 + Math.random() * 2;
  const FLEN = 185 + flicker, CONE = Math.PI / 3.8;
  const fg = dc.createRadialGradient(px, py, 0, px, py, FLEN);
  fg.addColorStop(0, 'rgba(0,0,0,1)');
  fg.addColorStop(0.45, 'rgba(0,0,0,0.92)');
  fg.addColorStop(1, 'rgba(0,0,0,0)');
  dc.fillStyle = fg;
  dc.beginPath();
  dc.moveTo(px, py);
  dc.arc(px, py, FLEN, player.angle - CONE, player.angle + CONE);
  dc.closePath();
  dc.fill();

  // Ambient glow around player
  const ag = dc.createRadialGradient(px, py, 0, px, py, 42);
  ag.addColorStop(0, 'rgba(0,0,0,0.55)'); ag.addColorStop(1, 'rgba(0,0,0,0)');
  dc.fillStyle = ag; dc.beginPath(); dc.arc(px, py, 42, 0, Math.PI * 2); dc.fill();

  // Small glow at exit door (if visible)
  const exs = 23 * TILE + TILE / 2 - cam.x, eys = 16 * TILE + TILE / 2 - cam.y;
  if (exs > 0 && exs < W && eys > 0 && eys < H) {
    const eg = dc.createRadialGradient(exs, eys, 0, exs, eys, 55);
    eg.addColorStop(0, 'rgba(0,0,0,0.35)'); eg.addColorStop(1, 'rgba(0,0,0,0)');
    dc.fillStyle = eg; dc.beginPath(); dc.arc(exs, eys, 55, 0, Math.PI * 2); dc.fill();
  }

  dc.globalCompositeOperation = 'source-over';

  // Slight blue-black tint
  ctx.drawImage(dk, 0, 0);
}

// ─ HUD ─
function drawHUD(cam) {
  ctx.save();

  // ── Lives panel ────────────────────────────
  ctx.fillStyle = 'rgba(0,0,0,0.78)';
  roundRect(ctx, 8, 8, 175, 34, 6); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.08)'; ctx.lineWidth = 1;
  roundRect(ctx, 8, 8, 175, 34, 6); ctx.stroke();
  ctx.fillStyle = '#cc1515'; ctx.font = '13px Creepster, cursive';
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  const hearts = [...Array(5)].map((_, i) => i < lives ? '❤️' : '🖤').join('');
  ctx.fillText(hearts, 14, 25);

  // ── Day panel ─────────────────────────────
  ctx.fillStyle = 'rgba(0,0,0,0.78)';
  roundRect(ctx, 8, 48, 175, 28, 6); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.08)'; ctx.lineWidth = 1;
  roundRect(ctx, 8, 48, 175, 28, 6); ctx.stroke();
  ctx.fillStyle = '#999'; ctx.font = '12px Creepster, cursive'; ctx.textAlign = 'left';
  ctx.fillText(`LEVEL ${currentLevel} - DAY ${Math.min(5, 6 - lives)} OF 5`, 14, 62);

  // ── Items panel ───────────────────────────
  const levelItems = ITEM_DEFS.filter(d => d.level === currentLevel);
  const itemsPerCol = Math.ceil(levelItems.length / 2);
  const iw = 300, ih = 30 + itemsPerCol * 22;
  const ix = W - iw - 8;
  ctx.fillStyle = 'rgba(0,0,0,0.78)';
  roundRect(ctx, ix, 8, iw, ih, 6); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.08)'; ctx.lineWidth = 1;
  roundRect(ctx, ix, 8, iw, ih, 6); ctx.stroke();
  ctx.fillStyle = '#b8881a'; ctx.font = 'bold 12px Creepster, cursive';
  ctx.textAlign = 'left'; ctx.fillText('ESCAPE ITEMS:', ix + 8, 22);

  levelItems.forEach((d, i) => {
    const got = player.inventory.includes(d.id);
    ctx.fillStyle = got ? '#40cc40' : '#666';
    ctx.font = `12px Creepster, cursive`;

    // Calculate column and row offsets
    const col = Math.floor(i / itemsPerCol);
    const row = i % itemsPerCol;

    const xOff = col * (iw / 2 - 4);
    const yOff = 36 + row * 22;

    ctx.fillText((got ? '✓ ' : '· ') + d.label, ix + 8 + xOff, yOff);
  });

  // ── Sneaking indicator ────────────────────
  if (player.sneaking) {
    ctx.fillStyle = 'rgba(0,0,0,0.75)';
    roundRect(ctx, W / 2 - 58, H - 38, 116, 26, 6); ctx.fill();
    ctx.fillStyle = '#50cc50'; ctx.textAlign = 'center'; ctx.font = 'bold 13px Creepster, cursive';
    ctx.fillText('● SNEAKING', W / 2, H - 22);
  }

  // ── Floating message ──────────────────────
  if (showMsg) {
    const a = Math.min(1, showMsg.timer / 35);
    ctx.globalAlpha = a;
    const tw = ctx.measureText(showMsg.text).width + 24;
    ctx.fillStyle = 'rgba(0,0,0,0.85)';
    roundRect(ctx, W / 2 - tw / 2, H / 2 + 55, tw, 30, 8); ctx.fill();
    ctx.fillStyle = '#f0d040'; ctx.textAlign = 'center'; ctx.font = 'bold 14px Creepster, cursive';
    ctx.fillText(showMsg.text, W / 2, H / 2 + 70);
    ctx.globalAlpha = 1;
  }

  // ── Exit prompt ───────────────────────────
  const exsc = 23 * TILE + TILE / 2 - cam.x, eysc = 16 * TILE + TILE / 2 - cam.y;
  if (exsc > -20 && exsc < W + 20 && eysc > -20 && eysc < H + 20) {
    const allGot = ITEM_DEFS.every(d => player.inventory.includes(d.id));
    const dx = exsc - W / 2, dy = eysc - H / 2;
    const dist2 = dx * dx + dy * dy;
    if (dist2 < 110 * 110) {
      ctx.fillStyle = 'rgba(0,0,0,0.88)';
      const msg = allGot ? '[E] ESCAPE NOW!' : 'Missing items!';
      const tw2 = ctx.measureText(msg).width + 24;
      roundRect(ctx, W / 2 - tw2 / 2, exsc > W / 2 ? eysc - 50 : eysc + 20, tw2, 28, 6); ctx.fill();
      ctx.fillStyle = allGot ? '#40ee40' : '#ee3030'; ctx.textAlign = 'center';
      ctx.font = 'bold 14px Creepster, cursive';
      ctx.fillText(msg, W / 2, allGot ? eysc - 32 : eysc + 34);
    }
  }

  // ── Pause Button ───────────────────────────
  const px = W - 110, py = H - 40, pw = 100, ph = 30;
  ctx.fillStyle = 'rgba(0,0,0,0.78)';
  roundRect(ctx, px, py, pw, ph, 6); ctx.fill();
  ctx.strokeStyle = '#b8881a'; ctx.lineWidth = 1;
  roundRect(ctx, px, py, pw, ph, 6); ctx.stroke();
  ctx.fillStyle = '#b8881a'; ctx.textAlign = 'center'; ctx.font = 'bold 14px Creepster, cursive';
  ctx.fillText('PAUSE [P]', px + pw / 2, py + ph / 2 + 1);

  // ── Controls (bottom bar) ─────────────────
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.fillRect(0, H - 20, W, 20);
  ctx.fillStyle = '#555'; ctx.font = '10px monospace'; ctx.textAlign = 'left';
  ctx.fillText('WASD/Arrows: Move  |  Shift: Sneak  |  E/Space: Interact  |  Mouse: Aim flashlight', 8, H - 5);

  ctx.restore();
}

function roundRect(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y); c.lineTo(x + w - r, y); c.arcTo(x + w, y, x + w, y + r, r);
  c.lineTo(x + w, y + h - r); c.arcTo(x + w, y + h, x + w - r, y + h, r);
  c.lineTo(x + r, y + h); c.arcTo(x, y + h, x, y + h - r, r);
  c.lineTo(x, y + r); c.arcTo(x, y, x + r, y, r);
  c.closePath();
}

// ─ Paused Screen ─
function drawPaused() {
  ctx.fillStyle = 'rgba(0, 0, 0, 0.7)'; ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ccc'; ctx.font = `bold ${W * 0.08}px Creepster, cursive`;
  ctx.fillText('PAUSED', W / 2, H * 0.4);

  // Resume button
  const rx = W / 2 - 100, ry = H * 0.55 - 25, rw = 200, rh = 50;
  ctx.fillStyle = '#333'; roundRect(ctx, rx, ry, rw, rh, 10); ctx.fill();
  ctx.strokeStyle = '#777'; ctx.lineWidth = 2; roundRect(ctx, rx, ry, rw, rh, 10); ctx.stroke();
  ctx.fillStyle = '#fff'; ctx.font = `bold 22px Creepster, cursive`;
  ctx.fillText('RESUME [P]', W / 2, H * 0.55 + 1);
}

// ─ Jumpscare ─
function drawCaught() {
  const prog = 1 - jsCooldown / 160;
  const shake = (jsCooldown > 120) ? Math.sin(Date.now() / 20) * 6 * (1 - prog) * 3 : 0;

  ctx.save();
  ctx.translate(shake, shake * 0.5);

  // Blood red overlay
  ctx.fillStyle = `rgba(140,0,0,${0.65 + prog * 0.2})`;
  ctx.fillRect(-20, -20, W + 40, H + 40);

  // Big horror emoji face instead of enemy face (or enemy face with scary stuff)
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const fs = Math.min(180, 160 + prog * 50);
  ctx.font = `${fs}px serif`;
  const horrorEmojis = ['👹', '👺', '👿', '😱', '💀', '🩸'];
  const scaryEmoji = horrorEmojis[Math.floor((Date.now() / 150) % horrorEmojis.length)];
  ctx.fillText(scaryEmoji, W / 2 + shake, H * 0.38 + shake * 0.5);

  // "CAUGHT!" text
  ctx.fillStyle = '#fff';
  ctx.font = `bold ${W * 0.075}px Creepster, cursive`;
  ctx.shadowColor = '#000'; ctx.shadowBlur = 8;
  ctx.fillText('CAUGHT!', W / 2, H * 0.72);
  ctx.shadowBlur = 0;

  if (lives > 0) {
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.font = `${W * 0.027}px Creepster, cursive`;
    ctx.fillText(`${lives} ${lives === 1 ? 'life' : 'lives'} remaining`, W / 2, H * 0.82);
    if (jsCooldown < 75) {
      ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.font = `${W * 0.022}px Creepster, cursive`;
      ctx.fillText('Click to continue...', W / 2, H * 0.89);
    }
  } else {
    ctx.fillStyle = '#ff2222';
    ctx.font = `bold ${W * 0.07}px Creepster, cursive`;
    ctx.fillText('GAME OVER', W / 2, H * 0.84);
  }

  ctx.restore();
}

// ─ Level Transition Screen ─
function drawLevelTransition() {
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  const bg = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, W * 0.55);
  bg.addColorStop(0, '#101030'); bg.addColorStop(1, '#000');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);

  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';

  ctx.fillStyle = '#4040cc'; ctx.font = `bold ${Math.min(56, W * 0.075)}px Creepster, cursive`;
  ctx.shadowColor = 'rgba(0,0,200,0.5)'; ctx.shadowBlur = 20;
  ctx.fillText(`LEVEL ${currentLevel} COMPLETE!`, W / 2, H * 0.42);
  ctx.shadowBlur = 0;

  ctx.fillStyle = '#888'; ctx.font = `${Math.min(20, W * 0.027)}px Creepster, cursive`;
  ctx.fillText('You survived... for now.', W / 2, H * 0.55);
  ctx.fillStyle = '#c89020'; ctx.font = `${Math.min(18, W * 0.024)}px Creepster, cursive`;
  ctx.fillText('Click to begin the next level', W / 2, H * 0.65);
}

// ─ Start Screen ─
function drawStart() {
  const t = Date.now();
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  const bg = ctx.createRadialGradient(W / 2, H * 0.35, 0, W / 2, H * 0.35, W * 0.75);
  bg.addColorStop(0, '#1c0404'); bg.addColorStop(1, '#000');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);

  // Animated blood drip effect
  ctx.fillStyle = 'rgba(120,0,0,0.15)';
  for (let i = 0; i < 5; i++) {
    const x = (i * 0.22 + 0.05) * W, len = 40 + 30 * Math.sin(t / 800 + i);
    ctx.fillRect(x - 2, 0, 4, len);
  }

  // Title
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#cc0000';
  ctx.font = `bold ${Math.min(74, W * 0.09)}px Creepster, cursive`;
  ctx.shadowColor = 'rgba(200,0,0,0.5)'; ctx.shadowBlur = 20;
  ctx.fillText('GREVERA', W / 2, H * 0.21);
  ctx.fillStyle = '#880000'; ctx.shadowBlur = 10;
  ctx.font = `bold ${Math.min(42, W * 0.055)}px Creepster, cursive`;
  ctx.fillText('CHAPTER 2', W / 2, H * 0.34);
  ctx.shadowBlur = 0;

  // Characters
  ctx.font = `${Math.min(64, W * 0.085)}px serif`;
  ctx.fillText('🧟‍♀️   🧛‍♂️', W / 2, H * 0.52);

  // Description
  ctx.fillStyle = '#777'; ctx.font = `${Math.min(15, W * 0.021)}px Creepster, cursive`;
  ctx.fillText(`Survive 5 Levels. Collect 5 items per level.`, W / 2, H * 0.66);
  ctx.fillText('Sneak past GREVERA and GRANDPA', W / 2, H * 0.72);
  ctx.fillText('Find the EXIT door and escape!', W / 2, H * 0.78);

  // Blink play -> Start Button
  const blink = 0.6 + 0.4 * Math.sin(t / 380);
  ctx.globalAlpha = blink;
  const bx = W / 2 - 120, by = H * 0.85 - 25, bw = 240, bh = 50;
  ctx.fillStyle = '#440000'; roundRect(ctx, bx, by, bw, bh, 10); ctx.fill();
  ctx.strokeStyle = '#ff2222'; ctx.lineWidth = 3; roundRect(ctx, bx, by, bw, bh, 10); ctx.stroke();
  ctx.fillStyle = '#ffaaaa'; ctx.font = `bold ${Math.min(26, W * 0.033)}px Creepster, cursive`;
  ctx.fillText('▶️  START GAME  ◀️', W / 2, H * 0.85 + 2);
  ctx.globalAlpha = 1;

  // Floor graphic
  ctx.strokeStyle = 'rgba(100,50,0,0.2)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, H - 1); ctx.lineTo(W, H - 1); ctx.stroke();
}

// ─ Win Screen ─
function drawWin() {
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  const bg = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, W * 0.55);
  bg.addColorStop(0, '#002500'); bg.addColorStop(1, '#000');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);

  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '86px serif'; ctx.fillText('🏆', W / 2, H * 0.27);

  ctx.fillStyle = '#30e030'; ctx.font = `bold ${Math.min(56, W * 0.075)}px Creepster, cursive`;
  ctx.shadowColor = 'rgba(0,200,0,0.5)'; ctx.shadowBlur = 20;
  ctx.fillText('YOU ESCAPED!', W / 2, H * 0.52);
  ctx.shadowBlur = 0;

  ctx.fillStyle = '#888'; ctx.font = `${Math.min(20, W * 0.027)}px Creepster, cursive`;
  ctx.fillText('You survived Grevera\'s house!', W / 2, H * 0.65);
  ctx.fillStyle = '#c89020'; ctx.font = `${Math.min(18, W * 0.024)}px Creepster, cursive`;
  ctx.fillText('Click to play again', W / 2, H * 0.75);
}

// ─ Gameover Screen ─
function drawGameover() {
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  const bg = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, W * 0.55);
  bg.addColorStop(0, '#220000'); bg.addColorStop(1, '#000');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);

  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '86px serif'; ctx.fillText('💀', W / 2, H * 0.27);

  ctx.fillStyle = '#e01020'; ctx.font = `bold ${Math.min(60, W * 0.08)}px Creepster, cursive`;
  ctx.shadowColor = 'rgba(180,0,0,0.6)'; ctx.shadowBlur = 24;
  ctx.fillText('GAME OVER', W / 2, H * 0.51);
  ctx.shadowBlur = 0;

  ctx.fillStyle = '#666'; ctx.font = `${Math.min(18, W * 0.025)}px Creepster, cursive`;
  ctx.fillText('Grevera caught you 5 times...', W / 2, H * 0.64);
  ctx.fillStyle = '#c89020'; ctx.font = `${Math.min(18, W * 0.024)}px Creepster, cursive`;
  ctx.fillText('Click to try again', W / 2, H * 0.75);
}

// ─────────────────────────────────────────────
//  GAME LOOP
// ─────────────────────────────────────────────
gameState = 'start';

function loop() {
  update();
  render();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
