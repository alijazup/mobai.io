import * as THREE from 'three';
import {
  connectToServer,
  latestState,
  myPlayerId,
  sendMove,
  sendPingGround,
  sendTarget,
  sendCastAbility,
  sendUpgradeAbility,
  gameMessagesQueue,
  screenShakeQueue,
  sendCreateLobby,
  sendJoinLobby,
  setLobbyCallbacks,
  getInterpolatedSnapshot,
  updateClientRenderTime,
  sendSwitchTeam,
  sendStartGame,
  sendSelectChampion,
  sendAddBot,
  isOffline,
  localEngine,
  setOffline,
  setLocalEngine,
  setMyPlayerId,
  setLatestState,
  sendLeaveLobby,
  resetNetworkState,
  latestLobbyState,
  setLatestLobbyState,
  pingMs,
  lastStateReceivedTime
} from './network';
import { GameEngine } from '../../server/src/game/GameEngine';
import {
  initUIListeners,
  showMessage,
  updatePlayerHUD,
  updateTargetHUD,
  updateGameOverUI,
  initLobbyListeners,
  showLobbyError,
  showLobbyRoomScreen,
  hideLobbyRoomScreen,
  updateLobbyRoomUI,
  initLobbyRoomUIListeners,
  showSettingsMenu,
  showHomeScreen,
  initSettingsMenuListeners,
  updateAbilityHUDForClass
} from './ui';
import { EntityState, ProjectileState, FloatingTextState, ParticleState } from '../../shared/types';
import { BRIDGE_LENGTH, BRIDGE_WIDTH, BUSHES, ENTITY_STATS } from '../../shared/constants';

// --- Scene Setup ---
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x161224); // Twilight dark violet
scene.fog = new THREE.Fog(0x161224, 200, 480);

const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 1, 1000);
const cameraOffset = new THREE.Vector3(86, 150, 88);
let cameraTarget = new THREE.Vector3(0, 0, 0);
let cameraLocked = true;
let cameraZoom = 0.57; // default zoom
const ZOOM_MIN = 0.35; // closest zoom
const ZOOM_MAX = 0.57;  // farthest zoom (cannot zoom out more than default)
const ZOOM_SPEED = 0.08;
window.addEventListener('wheel', (e) => {
  e.preventDefault();
  if (e.deltaY > 0) {
    cameraZoom = Math.min(ZOOM_MAX, cameraZoom + ZOOM_SPEED);
  } else {
    cameraZoom = Math.max(ZOOM_MIN, cameraZoom - ZOOM_SPEED);
  }
  const vecZoom = document.getElementById('vec-zoom');
  if (vecZoom) vecZoom.innerText = cameraZoom.toFixed(2);
}, { passive: false });

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2.0));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);

const ambientLight = new THREE.AmbientLight(0xe2d4f0, 0.75); // Pinkish-lavender ambient glow
scene.add(ambientLight);

const dirLight = new THREE.DirectionalLight(0xfffaed, 0.75); // Warm golden sunset highlight
dirLight.position.set(-60, 120, 60);
dirLight.castShadow = true;
dirLight.shadow.mapSize.width = 2048;
dirLight.shadow.mapSize.height = 2048;
dirLight.shadow.camera.left = -120;
dirLight.shadow.camera.right = 120;
dirLight.shadow.camera.top = 120;
dirLight.shadow.camera.bottom = -120;
dirLight.shadow.bias = -0.0005;
dirLight.shadow.radius = 4.0; // Soft shadow edges
scene.add(dirLight);

const mats = {
  ground: new THREE.MeshStandardMaterial({ color: 0x1c1e22, roughness: 0.9, metalness: 0.1 }),
  wall: new THREE.MeshStandardMaterial({ color: 0x3a3c40, roughness: 0.85, metalness: 0.05 }),
  projectile: new THREE.MeshStandardMaterial({ color: 0xf1c40f, emissive: 0xd35400, emissiveIntensity: 0.8 }),
  ice: new THREE.MeshStandardMaterial({ color: 0x00ffff, emissive: 0x0088ff, emissiveIntensity: 0.8 }),
  bush: new THREE.MeshStandardMaterial({
    color: 0xe05297,
    roughness: 0.85,
    metalness: 0.1,
    transparent: true,
    opacity: 0.65
  }),

  // Voxel materials (textured variations)
  voxelGrass: new THREE.MeshStandardMaterial({ color: 0x8aa891, roughness: 0.9, metalness: 0.02 }),      // Soft moss green
  voxelGrassLight: new THREE.MeshStandardMaterial({ color: 0x98b89f, roughness: 0.9, metalness: 0.02 }), // Lighter moss green
  voxelGrassDark: new THREE.MeshStandardMaterial({ color: 0x7b9982, roughness: 0.9, metalness: 0.02 }),  // Shaded moss green
  voxelStone: new THREE.MeshStandardMaterial({ color: 0x323538, roughness: 0.85, metalness: 0.05 }),      // Dark charcoal slate
  voxelStoneLight: new THREE.MeshStandardMaterial({ color: 0x474a4d, roughness: 0.85 }),
  voxelStoneDark: new THREE.MeshStandardMaterial({ color: 0x222426, roughness: 0.85 }),
  voxelStoneBlue: new THREE.MeshStandardMaterial({ color: 0x2c4c6b, roughness: 0.85, metalness: 0.05 }),
  voxelStoneRed: new THREE.MeshStandardMaterial({ color: 0x8b2525, roughness: 0.85, metalness: 0.05 }),
  voxelWater: new THREE.MeshStandardMaterial({ color: 0x2e828a, roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.8, emissive: 0x174c52, emissiveIntensity: 0.5 }),
  voxelWood: new THREE.MeshStandardMaterial({ color: 0x2b1d16, roughness: 0.95 }),
  voxelLeaves: new THREE.MeshStandardMaterial({ color: 0xffb7c5, roughness: 0.9 }),                      // Sakura pink
  voxelLeavesDark: new THREE.MeshStandardMaterial({ color: 0xfb6f92, roughness: 0.9 }),                  // Rich sakura pink
  voxelLeavesLight: new THREE.MeshStandardMaterial({ color: 0xffd1dc, roughness: 0.9 }),                 // Pale sakura pink
  voxelLeavesWhite: new THREE.MeshStandardMaterial({ color: 0xffe5ec, roughness: 0.9 }),                 // Soft white-pink
  petal: new THREE.MeshStandardMaterial({ color: 0xff8da1, roughness: 0.8 }),                            // Sakura falling petal
  lanternLight: new THREE.MeshStandardMaterial({ color: 0xffb044, emissive: 0xff6611, emissiveIntensity: 1.8, roughness: 0.2 }), // Glowing stone lantern fire box
  tornado: new THREE.MeshStandardMaterial({ color: 0x00f2fe, emissive: 0x00a8f3, emissiveIntensity: 0.8, transparent: true, opacity: 0.8, wireframe: true }),
};

const geos = {
  projectile: new THREE.SphereGeometry(0.8, 8, 8),
  iceVolley: new THREE.SphereGeometry(1.2, 8, 8),
  iceUlt: new THREE.CylinderGeometry(1.5, 0, 8, 8),
  tornado: new THREE.CylinderGeometry(3.0, 0.5, 7, 8)
};

// --- Game environment setup ---
function initEnvironment(): void {
  const envGroup = new THREE.Group();
  scene.add(envGroup);

  const boxGeos: { [key: string]: THREE.BoxGeometry } = {};
  function getBoxGeo(w: number, h: number, d: number): THREE.BoxGeometry {
    const key = `${w}_${h}_${d}`;
    if (!boxGeos[key]) {
      boxGeos[key] = new THREE.BoxGeometry(w, h, d);
    }
    return boxGeos[key];
  }
  function createDetailedSakuraTree(tx: number, tz: number, baseGrassY: number): void {
    // 1. Organic Voxel Trunk
    const trunkHeight = 6.0;
    const trunkY = baseGrassY + trunkHeight / 2.0;
    
    // Main Trunk
    const trunk = new THREE.Mesh(getBoxGeo(2, trunkHeight, 2), mats.voxelWood);
    trunk.position.set(tx, trunkY, tz);
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    envGroup.add(trunk);

    // Root flares
    const roots = [
      { dx: 1.2, dz: 0, dy: -2.0, sx: 1.0, sy: 2.0, sz: 1.5 },
      { dx: -1.2, dz: 0, dy: -2.0, sx: 1.0, sy: 2.0, sz: 1.5 },
      { dx: 0, dz: 1.2, dy: -2.0, sx: 1.5, sy: 2.0, sz: 1.0 },
      { dx: 0, dz: -1.2, dy: -2.0, sx: 1.5, sy: 2.0, sz: 1.0 },
    ];
    for (let i = 0; i < roots.length; i++) {
      const r = roots[i];
      // Micro offset to prevent roots Z-fighting with main trunk
      const rootMesh = new THREE.Mesh(getBoxGeo(r.sx + i * 0.01, r.sy + i * 0.01, r.sz + i * 0.01), mats.voxelWood);
      rootMesh.position.set(tx + r.dx, trunkY + r.dy, tz + r.dz);
      rootMesh.castShadow = true;
      rootMesh.receiveShadow = true;
      envGroup.add(rootMesh);
    }

    // Branch 1 (slanted up-left)
    const b1 = new THREE.Mesh(getBoxGeo(1.5, 4.0, 1.5), mats.voxelWood);
    b1.position.set(tx - 1.5, trunkY + 2.5, tz + 0.5);
    b1.rotation.z = 0.4;
    b1.castShadow = true;
    b1.receiveShadow = true;
    envGroup.add(b1);

    // Branch 2 (slanted up-right)
    const b2 = new THREE.Mesh(getBoxGeo(1.5, 4.0, 1.5), mats.voxelWood);
    b2.position.set(tx + 1.5, trunkY + 2.0, tz - 0.5);
    b2.rotation.z = -0.4;
    b2.castShadow = true;
    b2.receiveShadow = true;
    envGroup.add(b2);

    // 2. High-detailed, fluffy voxel canopy
    const foliageBlocks = [
      // Main Center Crown
      { dx: 0, dy: 5.5, dz: 0, sx: 7.0, sy: 5.0, sz: 7.0, mat: mats.voxelLeaves },
      { dx: 0, dy: 8.0, dz: 0, sx: 5.5, sy: 4.0, sz: 5.5, mat: mats.voxelLeavesLight },
      { dx: 0, dy: 10.0, dz: 0, sx: 3.8, sy: 2.5, sz: 3.8, mat: mats.voxelLeavesWhite },
      
      // Left Branch Crown (over b1)
      { dx: -3.0, dy: 4.0, dz: 1.0, sx: 5.0, sy: 4.0, sz: 5.0, mat: mats.voxelLeavesDark },
      { dx: -4.0, dy: 6.0, dz: 1.0, sx: 4.0, sy: 3.5, sz: 4.0, mat: mats.voxelLeaves },
      { dx: -2.5, dy: 7.0, dz: 0.5, sx: 3.0, sy: 3.0, sz: 3.0, mat: mats.voxelLeavesLight },
      
      // Right Branch Crown (over b2)
      { dx: 3.0, dy: 3.5, dz: -1.0, sx: 5.0, sy: 4.0, sz: 5.0, mat: mats.voxelLeavesDark },
      { dx: 4.0, dy: 5.5, dz: -1.0, sx: 4.0, sy: 3.5, sz: 4.0, mat: mats.voxelLeaves },
      { dx: 2.5, dy: 6.5, dz: -0.5, sx: 3.0, sy: 3.0, sz: 3.0, mat: mats.voxelLeavesLight },

      // Auxiliary Fluffy Clusters
      { dx: 1.5, dy: 4.5, dz: 2.5, sx: 3.5, sy: 3.5, sz: 3.5, mat: mats.voxelLeaves },
      { dx: -1.5, dy: 5.0, dz: -2.5, sx: 3.5, sy: 3.5, sz: 3.5, mat: mats.voxelLeaves },
      { dx: -2.5, dy: 3.0, dz: -2.0, sx: 3.0, sy: 3.0, sz: 3.0, mat: mats.voxelLeavesDark },
      { dx: 2.5, dy: 3.0, dz: 2.0, sx: 3.0, sy: 3.0, sz: 3.0, mat: mats.voxelLeavesDark },
    ];

    for (let i = 0; i < foliageBlocks.length; i++) {
      const f = foliageBlocks[i];
      // Micro offset position and dimension to completely prevent coplanar Z-fighting flickering
      const microX = f.dx + (i * 0.013);
      const microY = f.dy + (i * 0.017);
      const microZ = f.dz + (i * 0.011);
      const fMesh = new THREE.Mesh(getBoxGeo(f.sx + i * 0.02, f.sy + i * 0.02, f.sz + i * 0.02), f.mat);
      fMesh.position.set(tx + microX, trunkY + microY, tz + microZ);
      fMesh.castShadow = true;
      fMesh.receiveShadow = true;
      envGroup.add(fMesh);
    }
  }

  function createJapaneseLantern(px: number, pz: number, baseGrassY: number): void {
    // 1. Pedestal Base
    const base = new THREE.Mesh(getBoxGeo(4.0, 1.5, 4.0), mats.voxelStone);
    base.position.set(px, baseGrassY + 0.75, pz);
    base.castShadow = true;
    base.receiveShadow = true;
    envGroup.add(base);

    // 2. Central Shaft (Sao)
    const shaft = new THREE.Mesh(getBoxGeo(2.0, 5.5, 2.0), mats.voxelStoneLight);
    shaft.position.set(px, baseGrassY + 4.25, pz);
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    envGroup.add(shaft);

    // 3. Middle Platform (Chudai)
    const chudai = new THREE.Mesh(getBoxGeo(4.5, 1.0, 4.5), mats.voxelStone);
    chudai.position.set(px, baseGrassY + 7.5, pz);
    chudai.castShadow = true;
    chudai.receiveShadow = true;
    envGroup.add(chudai);

    // 4. Glowing Light Box (Hibukuro)
    const lightCore = new THREE.Mesh(getBoxGeo(2.2, 2.6, 2.2), mats.lanternLight);
    lightCore.position.set(px, baseGrassY + 9.3, pz);
    lightCore.castShadow = false;
    envGroup.add(lightCore);

    // Light chamber corner posts
    const postCoords = [-1.1, 1.1];
    for (const cx of postCoords) {
      for (const cz of postCoords) {
        const post = new THREE.Mesh(getBoxGeo(0.8, 2.8, 0.8), mats.voxelStoneLight);
        post.position.set(px + cx, baseGrassY + 9.4, pz + cz);
        post.castShadow = true;
        post.receiveShadow = true;
        envGroup.add(post);
      }
    }

    // 5. Roof Cap (Kasa)
    const kasa = new THREE.Mesh(getBoxGeo(5.0, 1.2, 5.0), mats.voxelStone);
    kasa.position.set(px, baseGrassY + 11.4, pz);
    kasa.castShadow = true;
    kasa.receiveShadow = true;
    envGroup.add(kasa);

    // 6. Finial (Hoju)
    const hoju = new THREE.Mesh(getBoxGeo(1.2, 1.2, 1.2), mats.voxelStoneLight);
    hoju.position.set(px, baseGrassY + 12.6, pz);
    hoju.castShadow = true;
    hoju.receiveShadow = true;
    envGroup.add(hoju);

    // Point Light for ambient glow
    const light = new THREE.PointLight(0xff8822, 2.5, 30, 1.5);
    light.position.set(px, baseGrassY + 9.3, pz);
    light.castShadow = false;
    envGroup.add(light);
    lanternLights.push(light);
  }
  // Define grid bounds
  const minX = -137.5;
  const maxX = 137.5;
  const minZ = -380;
  const maxZ = 380;
  const gridStep = 2.5;

  // 1. Helper function for terrain height and material at grid cell (x, z)
  function getTerrainHeightAndMat(x: number, z: number, noise: number): { height: number; matName: string; layers: number } {
    // Blue/Red bases at endpoints
    if (z > 310) {
      return { height: -1.25, matName: 'voxelStoneBlue', layers: 1 };
    }
    if (z < -310) {
      return { height: -1.25, matName: 'voxelStoneRed', layers: 1 };
    }

    // Rivers flowing through the map
    const isRiver = Math.abs(z - (-180)) < 12 || Math.abs(z - 0) < 12 || Math.abs(z - 180) < 12;
    if (isRiver) {
      if (Math.abs(x) <= 22.5) {
        // Bridge walkway
        return { height: -1.25, matName: 'voxelStone', layers: 1 };
      }
      // Water flowing in river
      return { height: -3.75, matName: 'voxelWater', layers: 1 };
    }

    // Normal play/ambient terrain
    const absX = Math.abs(x);
    if (absX <= 22.5) {
      // Main central lane (stone path)
      return { height: -1.25, matName: 'voxelStone', layers: 1 };
    }

    // Grassy areas starting outside central lane (mosaic green colors using noise)
    let matName = 'voxelGrass';
    if (noise > 0.75) {
      matName = 'voxelGrassLight';
    } else if (noise < 0.25) {
      matName = 'voxelGrassDark';
    }

    if (absX <= 32.5) {
      // Level 1: Flat shore grass
      return { height: -1.25, matName, layers: 1 };
    } else if (absX <= 42.5) {
      // Level 2: Low hill tier
      return { height: 1.25, matName, layers: 2 };
    } else if (absX <= 57.5) {
      // Level 3: Medium hill tier
      return { height: 3.75, matName, layers: 3 };
    } else if (absX <= 77.5) {
      // Level 4: High hill tier
      return { height: 6.25, matName, layers: 4 };
    } else if (absX <= 102.5) {
      // Level 5: High cliff tier
      return { height: 8.75, matName, layers: 5 };
    } else if (absX <= 127.5) {
      // Level 6: Low mountain tier
      return { height: 11.25, matName, layers: 6 };
    } else {
      // Level 7: High mountain peaks
      return { height: 13.75, matName, layers: 7 };
    }
  }

  // Precalculate grid bounds & steps
  const cols = Math.round((maxX - minX) / gridStep) + 1;
  const rows = Math.round((maxZ - minZ) / gridStep) + 1;
  const terrainGrid: { height: number; matName: string; layers: number }[][] = [];

  for (let r = 0; r < rows; r++) {
    terrainGrid[r] = [];
    const z = minZ + r * gridStep;
    for (let c = 0; c < cols; c++) {
      const hash = Math.sin(c * 12.9898 + r * 78.233) * 43758.5453;
      const noise = hash - Math.floor(hash);
      const x = minX + c * gridStep;
      terrainGrid[r][c] = getTerrainHeightAndMat(x, z, noise);
    }
  }

  // Safe helper to fetch neighbor layers
  function getLayersAt(c: number, r: number): number {
    if (r < 0 || r >= rows || c < 0 || c >= cols) return 0;
    return terrainGrid[r][c].layers;
  }

  // Visibility check: returns false if the block is completely enclosed/underground
  function isBlockVisible(c: number, r: number, h: number, layers: number): boolean {
    if (h === layers - 1) return true; // Top layer is always visible

    const left = getLayersAt(c - 1, r);
    const right = getLayersAt(c + 1, r);
    const front = getLayersAt(c, r - 1);
    const back = getLayersAt(c, r + 1);

    if (left > h && right > h && front > h && back > h) {
      return false; // Surrounded on all sides
    }
    return true;
  }

  // 2. Counting Pass
  const counts: { [key: string]: number } = {
    voxelGrass: 0, voxelGrassLight: 0, voxelGrassDark: 0,
    voxelStone: 0, voxelStoneLight: 0, voxelStoneDark: 0,
    voxelStoneBlue: 0, voxelStoneRed: 0,
    voxelWater: 0
  };

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const terrain = terrainGrid[r][c];
      for (let h = 0; h < terrain.layers; h++) {
        if (isBlockVisible(c, r, h, terrain.layers)) {
          if (h === terrain.layers - 1) {
            counts[terrain.matName]++;
          } else {
            counts['voxelStone']++;
          }
        }
      }
    }
  }

  // 3. Creation Pass
  const instMeshes: { [key: string]: THREE.InstancedMesh } = {};
  const cubeGeo = getBoxGeo(gridStep, gridStep, gridStep);

  for (const matName in counts) {
    if (counts[matName] > 0) {
      const mesh = new THREE.InstancedMesh(cubeGeo, mats[matName as keyof typeof mats], counts[matName]);
      mesh.castShadow = matName !== 'voxelWater';
      mesh.receiveShadow = true;
      envGroup.add(mesh);
      instMeshes[matName] = mesh;
    }
  }

  // 4. Population Pass
  const indices: { [key: string]: number } = {};
  for (const matName in counts) {
    indices[matName] = 0;
  }

  const dummy = new THREE.Object3D();

  for (let r = 0; r < rows; r++) {
    const z = minZ + r * gridStep;
    for (let c = 0; c < cols; c++) {
      const x = minX + c * gridStep;
      const terrain = terrainGrid[r][c];
      const hash = Math.sin(c * 12.9898 + r * 78.233) * 43758.5453;
      const noise = hash - Math.floor(hash);
      const heightVar = (noise - 0.5) * 0.15;

      const addBlock = (mx: number, my: number, mz: number, mName: string) => {
        const iMesh = instMeshes[mName];
        if (!iMesh) return;
        const idx = indices[mName];
        dummy.position.set(mx, my, mz);
        dummy.updateMatrix();
        iMesh.setMatrixAt(idx, dummy.matrix);
        indices[mName]++;
      };

      for (let h = 0; h < terrain.layers; h++) {
        if (isBlockVisible(c, r, h, terrain.layers)) {
          const yOffset = -1.25 + h * gridStep;
          const finalY = (h === terrain.layers - 1) ? yOffset + heightVar : yOffset;
          
          if (h === terrain.layers - 1) {
            addBlock(x, finalY, z, terrain.matName);
          } else {
            addBlock(x, finalY, z, 'voxelStone');
          }
        }
      }
    }
  }

  for (const matName in instMeshes) {
    instMeshes[matName].instanceMatrix.needsUpdate = true;
  }

  // 5. Decorative Voxel Trees and Pillars along the lane (Pillars z % 60, Trees z % 40)
  for (let z = -320; z <= 320; z += 10) {
    const isRiver = Math.abs(z - (-180)) < 15 || Math.abs(z - 0) < 15 || Math.abs(z - 180) < 15;
    if (isRiver) continue;

    if (Math.abs(z) % 40 === 0) {
      const onLeft = (z % 80 === 0);
      const treeX = onLeft ? -40 : 40;
      createDetailedSakuraTree(treeX, z, 0.0); // Lane ground surface is Y=0
    }

    if (Math.abs(z) % 60 === 0 && Math.abs(z) % 40 !== 0) {
      const onLeft = (z % 120 === 0);
      const pillarX = onLeft ? -35 : 35;
      
      const colF = Math.round((pillarX - minX) / 2.5);
      const rowF = Math.round((z - minZ) / 2.5);
      const hashF = Math.sin(colF * 12.9898 + rowF * 78.233) * 43758.5453;
      const noiseF = hashF - Math.floor(hashF);
      const terrain = getTerrainHeightAndMat(pillarX, z, noiseF);
      
      createJapaneseLantern(pillarX, z, terrain.height + 1.25);
    }
  }

  // 6. Scattered decorative voxel trees on the new outer hills (ambient area)
  for (let tz = -340; tz <= 340; tz += 30) {
    const isRiver = Math.abs(tz - (-180)) < 20 || Math.abs(tz - 0) < 20 || Math.abs(tz - 180) < 20;
    if (isRiver) continue;

    for (const tx of [-115, -95, -75, -55, 55, 75, 95, 115]) {
      const col = Math.round((tx - minX) / 5);
      const row = Math.round((tz - minZ) / 5);
      const hash = Math.sin(col * 43.123 + row * 93.789) * 43758.5453;
      const treeNoise = hash - Math.floor(hash);

      if (treeNoise > 0.45) { // 55% chance to spawn a tree
        const jitterX = Math.round((treeNoise * 2 - 1) * 2) * 2.5; // Jitter position to avoid grid look
        const jitterZ = Math.round(((treeNoise * 10) % 2 - 1) * 2) * 2.5;
        const finalX = tx + jitterX;
        const finalZ = tz + jitterZ;

        // Fetch surface height of the terrain at the final coordinates
        const colF = Math.round((finalX - minX) / 5);
        const rowF = Math.round((finalZ - minZ) / 5);
        const hashF = Math.sin(colF * 12.9898 + rowF * 78.233) * 43758.5453;
        const noiseF = hashF - Math.floor(hashF);
        const terrain = getTerrainHeightAndMat(finalX, finalZ, noiseF);

        // Stand the tree on the terrain block surface (terrain.height + 2.5)
        createDetailedSakuraTree(finalX, finalZ, terrain.height + 2.5);
      }
    }
  }

  // 5. Spawn 3D visual voxel grass/bush clusters
  for (const bush of BUSHES) {
    const bushGroup = new THREE.Group();
    const leafCount = 18;
    for (let i = 0; i < leafCount; i++) {
      const leafW = 3.0 + Math.random() * 2.5;
      const leafH = 2.5 + Math.random() * 2.0;
      const leafD = 3.0 + Math.random() * 2.5;
      const leafGeo = getBoxGeo(leafW, leafH, leafD);
      const leafMesh = new THREE.Mesh(leafGeo, mats.bush);
      
      const rx = (Math.random() - 0.5) * (bush.w - 3.0);
      const rz = (Math.random() - 0.5) * (bush.d - 3.0);
      const ry = leafH / 2.0;
      
      leafMesh.position.set(rx, ry, rz);
      leafMesh.castShadow = true;
      leafMesh.receiveShadow = true;
      bushGroup.add(leafMesh);
    }
    bushGroup.position.set(bush.x, 0, bush.z);
    envGroup.add(bushGroup);
  }

  // Freeze all static matrices in the environment group to bypass frame updates
  envGroup.traverse(child => {
    child.matrixAutoUpdate = false;
    child.updateMatrix();
  });
  envGroup.matrixAutoUpdate = false;
  envGroup.updateMatrix();
}

// --- Tracking Meshes ---
let hoveredEntId: string | null = null;
const entityMeshes = new Map<string, THREE.Group>();

// --- First Person Mode Variables ---
let isFirstPersonMode = false;
let fpYaw = 0;   // Horizontal looking rotation angle
let fpPitch = 0; // Vertical looking rotation angle
let wasdMoveTimer = 0;
const activeKeys: { [key: string]: boolean } = {};
const entityHpBars = new Map<string, HTMLDivElement>();
const projectileMeshes = new Map<string, THREE.Object3D>();
const particleMeshes = new Map<string, THREE.Object3D>();
const floatingTextElements = new Map<string, HTMLDivElement>();
const towerLasers = new Map<string, THREE.Mesh>();

// Inner parts mapping for animations
interface AnimMeshRefs {
  bodyGroup: THREE.Group;
  leftLeg: THREE.Mesh | null;
  rightLeg: THREE.Mesh | null;
  leftArm?: THREE.Mesh | THREE.Group | null;
  rightArm?: THREE.Mesh | THREE.Group | null;
  weapon: THREE.Group | THREE.Mesh | null;
  walkPhase?: number;
  attackPhase?: number;
  lastHp?: number;
  flashTimer?: number;
  defaultWeaponPos?: THREE.Vector3 | null;
  hasSlashVFX?: boolean;
  lastSlashTime?: number;
}
const meshAnimRefs = new Map<string, AnimMeshRefs>();
const tempSlashes: { mesh: THREE.Mesh; createdAt: number; duration: number }[] = [];

// --- Voxel Windwalker Model Builder ---
function createVoxelWindwalker(team: 'blue' | 'red'): {
  voxelGroup: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  weapon: THREE.Group;
} {
  const V = 0.65; // voxel cube size — smaller = more detail
  const voxelGroup = new THREE.Group();

  // ── Color palettes ──
  const isBlue = team === 'blue';
  const robeMain   = isBlue ? 0x1a3a5c : 0x6b1a1a;
  const robeAccent = isBlue ? 0x2d6da3 : 0xb34020;
  const robeLight  = isBlue ? 0x4a9ad4 : 0xd4613a;
  const armorCol   = 0x6e7b8b;
  const armorHigh  = 0x9eaab5;
  const clothDark  = 0x0f1923;
  const clothMid   = 0x1e2d3d;
  const beltGold   = 0xc9a84c;
  const beltDark   = 0x8a6d30;
  const hairCol    = 0x0d1117;
  const hairTip    = 0x1a252f;
  const skinCol    = 0xd4b896;

  // Materials (shared for perf)
  const matRobe    = new THREE.MeshStandardMaterial({ color: robeMain,   roughness: 0.75 });
  const matRobeA   = new THREE.MeshStandardMaterial({ color: robeAccent, roughness: 0.7 });
  const matRobeL   = new THREE.MeshStandardMaterial({ color: robeLight,  roughness: 0.65 });
  const matArmor   = new THREE.MeshStandardMaterial({ color: armorCol,   metalness: 0.85, roughness: 0.2 });
  const matArmorH  = new THREE.MeshStandardMaterial({ color: armorHigh,  metalness: 0.9,  roughness: 0.15 });
  const matClothD  = new THREE.MeshStandardMaterial({ color: clothDark,  roughness: 0.9 });
  const matClothM  = new THREE.MeshStandardMaterial({ color: clothMid,   roughness: 0.85 });
  const matBelt    = new THREE.MeshStandardMaterial({ color: beltGold,   metalness: 0.7,  roughness: 0.3 });
  const matBeltD   = new THREE.MeshStandardMaterial({ color: beltDark,   metalness: 0.5,  roughness: 0.4 });
  const matHair    = new THREE.MeshStandardMaterial({ color: hairCol,    roughness: 0.85 });
  const matHairT   = new THREE.MeshStandardMaterial({ color: hairTip,    roughness: 0.8 });
  const matSkin    = new THREE.MeshStandardMaterial({ color: skinCol,    roughness: 0.55 });

  const geo = new THREE.BoxGeometry(V, V, V);

  function vox(x: number, y: number, z: number, mat: THREE.Material): THREE.Mesh {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x * V, y * V, z * V);
    m.castShadow = true;
    return m;
  }

  // ════════════════ BOOTS & PANTS (Symmetric Legs) ════════════════
  const leftLegGroup = new THREE.Group();
  const rightLegGroup = new THREE.Group();
  for (let bx = 0; bx <= 1; bx++) {
    for (let by = 0; by <= 2; by++) {
      for (let bz = 0; bz <= 1; bz++) {
        const mat = by === 2 ? matBeltD : matClothD;
        leftLegGroup.add(vox(bx - 0.5, by, bz - 0.5, mat));
        rightLegGroup.add(vox(bx - 0.5, by, bz - 0.5, mat));
      }
    }
  }
  // Boot toe caps
  leftLegGroup.add(vox(0, 0, 1.5, matArmor));
  leftLegGroup.add(vox(0.5, 0, 1.5, matArmor));
  rightLegGroup.add(vox(0, 0, 1.5, matArmor));
  rightLegGroup.add(vox(0.5, 0, 1.5, matArmor));

  // Upper pants
  for (let bx = 0; bx <= 1; bx++) {
    for (let by = 3; by <= 5; by++) {
      for (let bz = 0; bz <= 1; bz++) {
        leftLegGroup.add(vox(bx - 0.5, by, bz - 0.5, matClothM));
        rightLegGroup.add(vox(bx - 0.5, by, bz - 0.5, matClothM));
      }
    }
  }

  // Wrap leg groups in pivot meshes for walk animation rotation
  const leftLegPivot = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.01, 0.01), new THREE.MeshBasicMaterial({ visible: false }));
  leftLegPivot.position.set(-1.2 * V, 3.5 * V, 0);
  leftLegGroup.position.set(0, -3.5 * V, 0);
  leftLegPivot.add(leftLegGroup);

  const rightLegPivot = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.01, 0.01), new THREE.MeshBasicMaterial({ visible: false }));
  rightLegPivot.position.set(1.2 * V, 3.5 * V, 0);
  rightLegGroup.position.set(0, -3.5 * V, 0);
  rightLegPivot.add(rightLegGroup);

  // ════════════════ TORSO / ROBE BODY (Symmetric) ════════════════
  const torsoGroup = new THREE.Group();
  
  // Waist — 5 wide x 2 tall x 3 deep
  for (let tx = -2; tx <= 2; tx++) {
    for (let tz = -1; tz <= 1; tz++) {
      torsoGroup.add(vox(tx, 0, tz, matRobe));
      torsoGroup.add(vox(tx, 1, tz, matRobe));
    }
  }

  // Robe skirt extensions
  for (let tx = -1; tx <= 1; tx++) {
    torsoGroup.add(vox(tx, -1, 1.25, matRobeL));
    torsoGroup.add(vox(tx, -2, 1.35, matRobeL));
  }
  for (let tx = -2; tx <= 2; tx++) {
    torsoGroup.add(vox(tx, -1, -1.25, matRobeA));
    torsoGroup.add(vox(tx, -2, -1.35, matRobeA));
  }
  for (let tz = -1; tz <= 1; tz++) {
    torsoGroup.add(vox(-2.25, -1, tz, matRobeA));
    torsoGroup.add(vox(2.25, -1, tz, matRobeA));
  }

  // Belt / Sash (ty = 2)
  for (let tx = -2; tx <= 2; tx++) {
    torsoGroup.add(vox(tx, 2, 1.05, matBelt));
    torsoGroup.add(vox(tx, 2, -1.05, matBeltD));
  }
  torsoGroup.add(vox(-2.05, 2, 0, matBelt));
  torsoGroup.add(vox(2.05, 2, 0, matBelt));
  torsoGroup.add(vox(0, 1, 1.1, matBeltD));
  torsoGroup.add(vox(0, 0, 1.2, matBelt));

  // Chest — 5 wide x 2 tall x 3 deep (ty = 3, 4)
  for (let tx = -2; tx <= 2; tx++) {
    for (let tz = -1; tz <= 1; tz++) {
      torsoGroup.add(vox(tx, 3, tz, matRobe));
      torsoGroup.add(vox(tx, 4, tz, matRobeA));
    }
  }
  // Chestplate
  for (let tx = -1; tx <= 1; tx++) {
    torsoGroup.add(vox(tx, 3, 1.1, matArmorH));
    torsoGroup.add(vox(tx, 4, 1.1, matArmor));
  }

  // Collar & Neck
  for (let tx = -1; tx <= 1; tx++) {
    torsoGroup.add(vox(tx, 5, 0, matRobeA));
  }
  torsoGroup.add(vox(0, 5, 0.5, matSkin));

  // ════════════════ SHOULDERS (WIDE & SYMMETRIC WIDTH) ════════════════
  // Left Shoulder — heavy pauldron (extends to x = -4)
  for (let sx = -4; sx <= -3; sx++) {
    for (let sy = 4; sy <= 5; sy++) {
      for (let sz = -1; sz <= 1; sz++) {
        torsoGroup.add(vox(sx, sy, sz, matArmor));
      }
    }
  }
  torsoGroup.add(vox(-4, 6, 0, matArmorH));
  torsoGroup.add(vox(-3, 6, 0, matArmorH));
  torsoGroup.add(vox(-5, 5, 0, matArmorH));

  // Right Shoulder — rope/cloth pad (extends to x = 4)
  for (let sx = 3; sx <= 4; sx++) {
    for (let sy = 4; sy <= 5; sy++) {
      for (let sz = -1; sz <= 1; sz++) {
        torsoGroup.add(vox(sx, sy, sz, matClothM));
      }
    }
  }
  torsoGroup.add(vox(3, 6, 0, matBelt));
  torsoGroup.add(vox(4, 6, 0, matBelt));
  torsoGroup.add(vox(5, 5, 0, matBeltD));

  // ════════════════ ARMS (Symmetric Positions) ════════════════
  const leftArmGroup = new THREE.Group();
  const rightArmGroup = new THREE.Group();

  // Left arm — armored, centered at x = -3.5 (relative to torsoGroup)
  for (let ay = 1; ay <= 3; ay++) {
    leftArmGroup.add(vox(0, ay - 4.0, 0, matClothD));
    leftArmGroup.add(vox(0, ay - 4.0, 0.5, matArmor));
  }
  leftArmGroup.add(vox(0, 0 - 4.0, 0, matSkin));

  // Right arm — cloth, centered at x = 3.5 (relative to torsoGroup)
  for (let ay = 1; ay <= 3; ay++) {
    rightArmGroup.add(vox(0, ay - 4.0, 0, matClothM));
    rightArmGroup.add(vox(0, ay - 4.0, 0.5, matRobeA));
  }
  rightArmGroup.add(vox(0, 0 - 4.0, 0, matSkin));

  // Pivot positioning: centers at shoulders
  leftArmGroup.position.set(-3.5 * V, 4.0 * V, 0);
  leftArmGroup.rotation.z = -0.15; // Natural A-pose outward flare
  torsoGroup.add(leftArmGroup);

  rightArmGroup.position.set(3.5 * V, 4.0 * V, 0);
  rightArmGroup.rotation.z = 0.15; // Natural A-pose outward flare
  torsoGroup.add(rightArmGroup);

  torsoGroup.position.set(0, 6 * V, 0);
  voxelGroup.add(torsoGroup);

  // ════════════════ HEAD (NO FACE - Centered perfectly) ════════════════
  const headGroup = new THREE.Group();
  for (let hx = -1; hx <= 1; hx++) {
    for (let hy = 0; hy <= 2; hy++) {
      for (let hz = -1; hz <= 1; hz++) {
        headGroup.add(vox(hx, hy, hz, matSkin));
      }
    }
  }
  // Headband snugly wrapped around the head at hy = 1
  for (let hx = -1; hx <= 1; hx++) {
    headGroup.add(vox(hx, 1, 1.05, matRobeA));
    headGroup.add(vox(hx, 1, -1.05, matRobeA));
  }
  headGroup.add(vox(-1.05, 1, 0, matRobeA));
  headGroup.add(vox(1.05, 1, 0, matRobeA));
  headGroup.add(vox(0, 0.5, -1.2, matRobeA));
  headGroup.add(vox(0.2, 0.0, -1.3, matRobeL));

  headGroup.position.set(0, 12 * V, 0);
  voxelGroup.add(headGroup);

  // ════════════════ HAIR & PONYTAIL (Fully connected, no gaps) ════════════════
  const hairGroup = new THREE.Group();
  for (let hx = -1; hx <= 1; hx++) {
    hairGroup.add(vox(hx, 3, 0, matHair));
    hairGroup.add(vox(hx, 3, -1, matHair));
  }
  hairGroup.add(vox(0, 4, -0.5, matHair));
  hairGroup.add(vox(0, 5, -1.0, matHairT));

  // Side locks
  hairGroup.add(vox(-1.05, 2, 0.5, matHair));
  hairGroup.add(vox(-1.05, 1, 0.6, matHairT));
  hairGroup.add(vox(1.05, 2, 0.5, matHair));
  hairGroup.add(vox(1.05, 1, 0.6, matHairT));

  // Back hair cap snug to the skull
  for (let hx = -1; hx <= 1; hx++) {
    for (let hy = 0; hy <= 2; hy++) {
      hairGroup.add(vox(hx, hy, -1.05, matHair));
    }
  }

  // Ponytail cascading downwards and backwards
  const ponytailData = [
    { x: 0, y: 2,   z: -1.15, m: matHair },
    { x: 0, y: 1.3, z: -1.65, m: matHair },
    { x: 0, y: 0.6, z: -2.15, m: matHairT },
    { x: 0, y: -0.1,z: -2.65, m: matHairT },
    { x: 0, y: -0.8,z: -3.15, m: matHairT },
  ];
  for (const p of ponytailData) {
    hairGroup.add(vox(p.x, p.y, p.z, p.m));
  }

  hairGroup.position.set(0, 12 * V, 0);
  voxelGroup.add(hairGroup);

  // ════════════════ KATANA WEAPON (Held in right hand) ════════════════
  const katanaGroup = new THREE.Group();
  const matBlade = new THREE.MeshStandardMaterial({ color: 0xeef2f3, metalness: 0.95, roughness: 0.12 });
  const matEdge  = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 1.0, roughness: 0.05, emissive: 0xccddff, emissiveIntensity: 0.15 });
  const matGuard = new THREE.MeshStandardMaterial({ color: 0xd35400, metalness: 0.8, roughness: 0.2 });
  const matHandle= new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.95 });
  const matWrap  = new THREE.MeshStandardMaterial({ color: 0x2c1810, roughness: 0.9 });

  // Blade (18 voxels)
  for (let by = 0; by <= 17; by++) {
    katanaGroup.add(vox(0, by + 2, 0, matBlade));
    if (by % 2 === 0) {
      katanaGroup.add(vox(0.5, by + 2, 0, matEdge));
    }
  }
  katanaGroup.add(vox(0, 20, 0, matEdge));
  katanaGroup.add(vox(0.25, 20.5, 0, matEdge));

  // Guard
  for (let gx = -1; gx <= 1; gx++) {
    katanaGroup.add(vox(gx, 1, 0, matGuard));
  }
  katanaGroup.add(vox(0, 1, -1, matGuard));
  katanaGroup.add(vox(0, 1, 1, matGuard));

  // Handle
  for (let hy = -3; hy <= 0; hy++) {
    katanaGroup.add(vox(0, hy, 0, hy % 2 === 0 ? matHandle : matWrap));
  }
  katanaGroup.add(vox(0, -4, 0, matGuard));

  katanaGroup.scale.set(0.55, 0.55, 0.55);
  // Placed at hand level (6 * V) in right hand (3.8 * V)
  katanaGroup.position.set(3.8 * V, 6.0 * V, -0.2 * V);
  katanaGroup.rotation.x = Math.PI * 0.8;
  katanaGroup.rotation.z = Math.PI * 0.05;
  voxelGroup.add(katanaGroup);

  // ════════════════ WIND DASH TRAIL ════════════════
  // Removed blue dash animation as requested
  /*
  const trailColor = isBlue ? 0x00d2ff : 0xff6633;
  const trailGeo = new THREE.RingGeometry(2.0, 11.0, 32);
  const trailMat = new THREE.MeshBasicMaterial({
    color: trailColor,
    transparent: true,
    opacity: 0.0,
    side: THREE.DoubleSide,
    depthWrite: false
  });
  const dashTrail = new THREE.Mesh(trailGeo, trailMat);
  dashTrail.rotation.x = -Math.PI / 2;
  dashTrail.position.y = 3.5 * V;
  dashTrail.name = 'dashTrail';
  voxelGroup.add(dashTrail);
  */

  return {
    voxelGroup,
    leftLeg: leftLegPivot,
    rightLeg: rightLegPivot,
    leftArm: leftArmGroup,
    rightArm: rightArmGroup,
    weapon: katanaGroup
  };
}

function createVoxelKnight(team: 'blue' | 'red'): {
  voxelGroup: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  weapon: THREE.Group;
} {
  const V = 0.65;
  const voxelGroup = new THREE.Group();

  const isBlue = team === 'blue';
  const teamColor = isBlue ? 0x1f618d : 0x922b21;
  const armorCol  = 0x7b7d7d; // grey steel
  const armorHigh = 0xd5dbdb; // shiny silver
  const clothDark = 0x1b2631;
  const goldCol   = 0xf4d03f;
  const skinCol   = 0xd4b896;
  const plumeCol  = isBlue ? 0x2980b9 : 0xc0392b;

  const matTeam = new THREE.MeshStandardMaterial({ color: teamColor, roughness: 0.6 });
  const matArmor = new THREE.MeshStandardMaterial({ color: armorCol, metalness: 0.85, roughness: 0.25 });
  const matArmorH = new THREE.MeshStandardMaterial({ color: armorHigh, metalness: 0.9, roughness: 0.15 });
  const matCloth = new THREE.MeshStandardMaterial({ color: clothDark, roughness: 0.95 });
  const matGold = new THREE.MeshStandardMaterial({ color: goldCol, metalness: 0.8, roughness: 0.3 });
  const matSkin = new THREE.MeshStandardMaterial({ color: skinCol, roughness: 0.6 });
  const matPlume = new THREE.MeshStandardMaterial({ color: plumeCol, roughness: 0.7 });

  const geo = new THREE.BoxGeometry(V, V, V);

  function vox(x: number, y: number, z: number, mat: THREE.Material): THREE.Mesh {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x * V, y * V, z * V);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  }

  // 1. Legs (Boots and greaves)
  const leftLegGroup = new THREE.Group();
  const rightLegGroup = new THREE.Group();
  for (let bx = 0; bx <= 1; bx++) {
    for (let by = 0; by <= 2; by++) {
      for (let bz = 0; bz <= 1; bz++) {
        const mat = by === 0 ? matCloth : matArmor;
        leftLegGroup.add(vox(bx - 0.5, by, bz - 0.5, mat));
        rightLegGroup.add(vox(bx - 0.5, by, bz - 0.5, mat));
      }
    }
  }
  // Iron knee guard
  leftLegGroup.add(vox(0, 3, 0.5, matArmorH));
  rightLegGroup.add(vox(0, 3, 0.5, matArmorH));

  const leftLegPivot = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.01, 0.01), new THREE.MeshBasicMaterial({ visible: false }));
  leftLegPivot.position.set(-1.2 * V, 3.5 * V, 0);
  leftLegGroup.position.set(0, -3.5 * V, 0);
  leftLegPivot.add(leftLegGroup);

  const rightLegPivot = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.01, 0.01), new THREE.MeshBasicMaterial({ visible: false }));
  rightLegPivot.position.set(1.2 * V, 3.5 * V, 0);
  rightLegGroup.position.set(0, -3.5 * V, 0);
  rightLegPivot.add(rightLegGroup);

  // 2. Torso (Steel Chestplate with crest)
  const torsoGroup = new THREE.Group();
  // Main body structure
  for (let tx = -2; tx <= 2; tx++) {
    for (let ty = 0; ty <= 5; ty++) {
      for (let tz = -1; tz <= 1; tz++) {
        // Core is cloth, outer shell is steel armor
        let mat = matArmor;
        if (ty === 2) mat = matTeam; // Gold/Team belt
        else if (Math.abs(tx) === 2 && tz === 0) mat = matTeam; // Team color trims on sides
        torsoGroup.add(vox(tx, ty, tz, mat));
      }
    }
  }
  // Chest crest (Shiny cross or crest in gold/silver)
  torsoGroup.add(vox(0, 4, 1.05, matGold));
  torsoGroup.add(vox(0, 3, 1.05, matGold));
  torsoGroup.add(vox(-1, 3, 1.05, matGold));
  torsoGroup.add(vox(1, 3, 1.05, matGold));

  // Shoulders (Pauldrons)
  for (let sx = -4; sx <= -3; sx++) {
    for (let sy = 4; sy <= 5; sy++) {
      torsoGroup.add(vox(sx, sy, 0, matArmorH));
    }
  }
  for (let sx = 3; sx <= 4; sx++) {
    for (let sy = 4; sy <= 5; sy++) {
      torsoGroup.add(vox(sx, sy, 0, matArmorH));
    }
  }

  // 3. Left Arm (holding Shield)
  const leftArmGroup = new THREE.Group();
  for (let ay = 1; ay <= 3; ay++) {
    leftArmGroup.add(vox(0, ay - 4.0, 0, matArmor));
  }
  leftArmGroup.add(vox(0, 0 - 4.0, 0, matSkin)); // Hand

  // Shield: attached to Left Arm!
  const shieldGroup = new THREE.Group();
  // Shield plate: 5x5 grid centered
  for (let sx = -2; sx <= 2; sx++) {
    for (let sy = -2; sy <= 2; sy++) {
      // Steel border, team color center
      const isBorder = Math.abs(sx) === 2 || Math.abs(sy) === 2;
      const mat = isBorder ? matArmorH : matTeam;
      shieldGroup.add(vox(sx, sy, 0.5, mat));
    }
  }
  // Shield gold emblem in center
  shieldGroup.add(vox(0, 0, 0.8, matGold));
  shieldGroup.position.set(-0.8, -2.5, 0.5); // position shield over the forearm
  shieldGroup.rotation.y = Math.PI / 6; // slightly angled
  leftArmGroup.add(shieldGroup);

  // 4. Right Arm
  const rightArmGroup = new THREE.Group();
  for (let ay = 1; ay <= 3; ay++) {
    rightArmGroup.add(vox(0, ay - 4.0, 0, matArmor));
  }
  rightArmGroup.add(vox(0, 0 - 4.0, 0, matSkin)); // Hand

  // 5. Sword: attached to voxelGroup (like windwalker)
  const swordGroup = new THREE.Group();
  // Blade (shiny silver steel)
  for (let sy = 0; sy <= 12; sy++) {
    swordGroup.add(vox(0, sy + 2, 0, matArmorH));
  }
  // Crossguard
  for (let sx = -2; sx <= 2; sx++) {
    swordGroup.add(vox(sx, 1, 0, matGold));
  }
  // Handle / Hilt
  for (let sy = -2; sy <= 0; sy++) {
    swordGroup.add(vox(0, sy, 0, matCloth));
  }
  swordGroup.scale.set(0.65, 0.65, 0.65);
  swordGroup.position.set(3.8 * V, 6.0 * V, -0.2 * V);
  swordGroup.rotation.x = Math.PI * 0.8;
  swordGroup.rotation.z = Math.PI * 0.05;
  voxelGroup.add(swordGroup);

  // Arm positions on torso
  leftArmGroup.position.set(-3.5 * V, 4.0 * V, 0);
  leftArmGroup.rotation.z = -0.15;
  torsoGroup.add(leftArmGroup);

  rightArmGroup.position.set(3.5 * V, 4.0 * V, 0);
  rightArmGroup.rotation.z = 0.15;
  torsoGroup.add(rightArmGroup);

  torsoGroup.position.set(0, 6 * V, 0);
  voxelGroup.add(torsoGroup);

  // 6. Head (Steel Helmet)
  const headGroup = new THREE.Group();
  for (let hx = -1; hx <= 1; hx++) {
    for (let hy = 0; hy <= 2; hy++) {
      for (let hz = -1; hz <= 1; hz++) {
        // Helmet shell
        headGroup.add(vox(hx, hy, hz, matArmor));
      }
    }
  }
  // Visor slit
  headGroup.add(vox(-1, 1, 1.05, matCloth));
  headGroup.add(vox(0, 1, 1.05, matGold)); // Golden visor center
  headGroup.add(vox(1, 1, 1.05, matCloth));

  // Helmet Plume (Crest)
  for (let py = 3; py <= 4; py++) {
    headGroup.add(vox(0, py, -0.5, matPlume));
    headGroup.add(vox(0, py - 1, -1.2, matPlume));
  }
  headGroup.add(vox(0, 2, -1.8, matPlume));

  headGroup.position.set(0, 12 * V, 0);
  voxelGroup.add(headGroup);

  return {
    voxelGroup,
    leftLeg: leftLegPivot,
    rightLeg: rightLegPivot,
    leftArm: leftArmGroup,
    rightArm: rightArmGroup,
    weapon: swordGroup
  };
}

function createVoxelRanger(team: 'blue' | 'red'): {
  voxelGroup: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  weapon: THREE.Group;
} {
  const V = 0.65;
  const voxelGroup = new THREE.Group();

  const isBlue = team === 'blue';
  const teamColor = isBlue ? 0x1f618d : 0x922b21;
  const tunicCol  = 0x1e8449; // Forest green
  const leatherCol= 0x784212; // Leather brown
  const bootCol   = 0x2e4053;
  const skinCol   = 0xd4b896;
  const shadowFace= 0x1c2833;
  const eyeCol    = 0xf1c40f; // Golden eyes

  const matTeam = new THREE.MeshStandardMaterial({ color: teamColor, roughness: 0.65 });
  const matTunic = new THREE.MeshStandardMaterial({ color: tunicCol, roughness: 0.7 });
  const matLeather = new THREE.MeshStandardMaterial({ color: leatherCol, roughness: 0.8 });
  const matBoot = new THREE.MeshStandardMaterial({ color: bootCol, roughness: 0.85 });
  const matSkin = new THREE.MeshStandardMaterial({ color: skinCol, roughness: 0.6 });
  const matFace = new THREE.MeshStandardMaterial({ color: shadowFace, roughness: 0.95 });
  const matEye = new THREE.MeshBasicMaterial({ color: eyeCol });

  const geo = new THREE.BoxGeometry(V, V, V);

  function vox(x: number, y: number, z: number, mat: THREE.Material): THREE.Mesh {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x * V, y * V, z * V);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  }

  // 1. Legs
  const leftLegGroup = new THREE.Group();
  const rightLegGroup = new THREE.Group();
  for (let bx = 0; bx <= 1; bx++) {
    for (let by = 0; by <= 2; by++) {
      for (let bz = 0; bz <= 1; bz++) {
        const mat = by === 0 ? matBoot : matTunic;
        leftLegGroup.add(vox(bx - 0.5, by, bz - 0.5, mat));
        rightLegGroup.add(vox(bx - 0.5, by, bz - 0.5, mat));
      }
    }
  }

  const leftLegPivot = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.01, 0.01), new THREE.MeshBasicMaterial({ visible: false }));
  leftLegPivot.position.set(-1.2 * V, 3.5 * V, 0);
  leftLegGroup.position.set(0, -3.5 * V, 0);
  leftLegPivot.add(leftLegGroup);

  const rightLegPivot = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.01, 0.01), new THREE.MeshBasicMaterial({ visible: false }));
  rightLegPivot.position.set(1.2 * V, 3.5 * V, 0);
  rightLegGroup.position.set(0, -3.5 * V, 0);
  rightLegPivot.add(rightLegGroup);

  // 2. Torso (Green tunic with leather straps & Cloak)
  const torsoGroup = new THREE.Group();
  for (let tx = -2; tx <= 2; tx++) {
    for (let ty = 0; ty <= 5; ty++) {
      for (let tz = -1; tz <= 1; tz++) {
        let mat = matTunic;
        if (ty === 2) mat = matLeather; // Belt
        else if (tz === -1) mat = matTeam; // Cloak on the back
        torsoGroup.add(vox(tx, ty, tz, mat));
      }
    }
  }
  // Leather strap across chest
  torsoGroup.add(vox(-2, 4, 1.05, matLeather));
  torsoGroup.add(vox(-1, 3, 1.05, matLeather));
  torsoGroup.add(vox(0, 2, 1.05, matLeather));

  // Quiver on the back (attached to torso)
  const quiver = new THREE.Group();
  for (let qy = 1; qy <= 4; qy++) {
    quiver.add(vox(0, qy, 0, matLeather));
  }
  // Arrow fletchings peeking out
  quiver.add(vox(-0.3, 5, 0, matTeam));
  quiver.add(vox(0.3, 5, 0, matTeam));
  quiver.position.set(0.8, 1, -1.5);
  quiver.rotation.z = -Math.PI / 10;
  torsoGroup.add(quiver);

  // 3. Arms
  const leftArmGroup = new THREE.Group();
  const rightArmGroup = new THREE.Group();
  for (let ay = 1; ay <= 3; ay++) {
    leftArmGroup.add(vox(0, ay - 4.0, 0, matTunic));
    rightArmGroup.add(vox(0, ay - 4.0, 0, matTunic));
  }
  leftArmGroup.add(vox(0, 0 - 4.0, 0, matSkin));
  rightArmGroup.add(vox(0, 0 - 4.0, 0, matSkin));

  leftArmGroup.position.set(-3.5 * V, 4.0 * V, 0);
  leftArmGroup.rotation.z = -0.15;
  torsoGroup.add(leftArmGroup);

  rightArmGroup.position.set(3.5 * V, 4.0 * V, 0);
  rightArmGroup.rotation.z = 0.15;
  torsoGroup.add(rightArmGroup);

  torsoGroup.position.set(0, 6 * V, 0);
  voxelGroup.add(torsoGroup);

  // 4. Head (Mysterious hooded shadow with glowing eyes)
  const headGroup = new THREE.Group();
  // Hood shell (Team Color) wrapping around
  for (let hx = -2; hx <= 2; hx++) {
    for (let hy = 0; hy <= 3; hy++) {
      for (let hz = -2; hz <= 1; hz++) {
        // Outer hood shell
        const isFaceOpening = hx >= -1 && hx <= 1 && hy >= 0 && hy <= 2 && hz === 1;
        if (isFaceOpening) {
          // Inner face shadow
          headGroup.add(vox(hx, hy, hz, matFace));
        } else {
          headGroup.add(vox(hx, hy, hz, matTeam));
        }
      }
    }
  }
  // Glowing eyes
  headGroup.add(vox(-0.55, 1.2, 1.05, matEye));
  headGroup.add(vox(0.55, 1.2, 1.05, matEye));

  headGroup.position.set(0, 12 * V, 0);
  voxelGroup.add(headGroup);

  // 5. Bow Weapon (Recurve Bow)
  const bowGroup = new THREE.Group();
  const matWood = new THREE.MeshStandardMaterial({ color: 0x873600, roughness: 0.8 });
  const matString = new THREE.MeshBasicMaterial({ color: 0xf2f4f4 });

  // Wooden curved body (voxels)
  bowGroup.add(vox(0, 0, 0, matWood));
  bowGroup.add(vox(0, 1, 0.3, matWood));
  bowGroup.add(vox(0, 2, 0.7, matWood));
  bowGroup.add(vox(0, 3, 1.1, matWood));
  bowGroup.add(vox(0, 4, 1.3, matWood));

  bowGroup.add(vox(0, -1, 0.3, matWood));
  bowGroup.add(vox(0, -2, 0.7, matWood));
  bowGroup.add(vox(0, -3, 1.1, matWood));
  bowGroup.add(vox(0, -4, 1.3, matWood));

  // String (Rendered using small voxels or lines)
  for (let sy = -3; sy <= 3; sy++) {
    bowGroup.add(vox(0, sy, -0.2, matString));
  }

  bowGroup.scale.set(0.65, 0.65, 0.65);
  bowGroup.position.set(-3.8 * V, 6.0 * V, 0.5 * V); // Held in left hand for Ranger
  bowGroup.rotation.x = Math.PI / 4;
  bowGroup.rotation.z = Math.PI / 6;
  voxelGroup.add(bowGroup);

  return {
    voxelGroup,
    leftLeg: leftLegPivot,
    rightLeg: rightLegPivot,
    leftArm: leftArmGroup,
    rightArm: rightArmGroup,
    weapon: bowGroup
  };
}

function createVoxelMinion(team: 'blue' | 'red'): {
  voxelGroup: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  weapon: THREE.Group;
} {
  const V = 0.45; // Smaller voxel scale for minions!
  const voxelGroup = new THREE.Group();

  const isBlue = team === 'blue';
  const teamColor = isBlue ? 0x2e86c1 : 0xc0392b;
  const ironCol   = 0x7f8c8d;
  const woodCol   = 0xa04000;
  const skinCol   = 0xeb984e;
  const ropeCol   = 0xf4d03f;

  const matTeam = new THREE.MeshStandardMaterial({ color: teamColor, roughness: 0.6 });
  const matIron = new THREE.MeshStandardMaterial({ color: ironCol, metalness: 0.8, roughness: 0.3 });
  const matWood = new THREE.MeshStandardMaterial({ color: woodCol, roughness: 0.95 });
  const matSkin = new THREE.MeshStandardMaterial({ color: skinCol, roughness: 0.6 });
  const matRope = new THREE.MeshStandardMaterial({ color: ropeCol, roughness: 0.8 });

  const geo = new THREE.BoxGeometry(V, V, V);

  function vox(x: number, y: number, z: number, mat: THREE.Material): THREE.Mesh {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x * V, y * V, z * V);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  }

  // 1. Legs (Cute tiny peg legs)
  const leftLegGroup = new THREE.Group();
  const rightLegGroup = new THREE.Group();
  for (let bx = 0; bx <= 0; bx++) {
    for (let by = 0; by <= 1; by++) {
      for (let bz = 0; bz <= 0; bz++) {
        leftLegGroup.add(vox(bx, by, bz, matWood));
        rightLegGroup.add(vox(bx, by, bz, matWood));
      }
    }
  }

  const leftLegPivot = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.01, 0.01), new THREE.MeshBasicMaterial({ visible: false }));
  leftLegPivot.position.set(-1.0 * V, 2.0 * V, 0);
  leftLegGroup.position.set(0, -2.0 * V, 0);
  leftLegPivot.add(leftLegGroup);

  const rightLegPivot = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.01, 0.01), new THREE.MeshBasicMaterial({ visible: false }));
  rightLegPivot.position.set(1.0 * V, 2.0 * V, 0);
  rightLegGroup.position.set(0, -2.0 * V, 0);
  rightLegPivot.add(rightLegGroup);

  // 2. Torso (Small round body in robe)
  const torsoGroup = new THREE.Group();
  for (let tx = -2; tx <= 2; tx++) {
    for (let ty = 0; ty <= 4; ty++) {
      for (let tz = -2; tz <= 2; tz++) {
        const dist = Math.sqrt(tx * tx + tz * tz);
        if (dist <= 2.2) {
          let mat = matTeam;
          if (ty === 1) mat = matRope; // Belt
          torsoGroup.add(vox(tx, ty, tz, mat));
        }
      }
    }
  }

  // 3. Arms
  const leftArmGroup = new THREE.Group();
  const rightArmGroup = new THREE.Group();
  for (let ay = 1; ay <= 2; ay++) {
    leftArmGroup.add(vox(0, ay - 3.0, 0, matTeam));
    rightArmGroup.add(vox(0, ay - 3.0, 0, matTeam));
  }
  leftArmGroup.add(vox(0, -3.0, 0, matSkin));
  rightArmGroup.add(vox(0, -3.0, 0, matSkin));

  // Shield on Left Arm
  const shield = new THREE.Group();
  // Small 3x3 wooden shield with iron border
  for (let sx = -1; sx <= 1; sx++) {
    for (let sy = -1; sy <= 1; sy++) {
      const isBorder = Math.abs(sx) === 1 || Math.abs(sy) === 1;
      const mat = isBorder ? matIron : matWood;
      shield.add(vox(sx, sy, 0.3, mat));
    }
  }
  shield.position.set(-0.6, -1.8, 0.4);
  leftArmGroup.add(shield);

  // Weapon: Small Iron Club / Mace
  const maceGroup = new THREE.Group();
  // Handle
  maceGroup.add(vox(0, 0, 0, matWood));
  maceGroup.add(vox(0, 1, 0, matWood));
  // Iron head
  maceGroup.add(vox(0, 2, 0, matIron));
  maceGroup.add(vox(-0.5, 2, 0, matIron));
  maceGroup.add(vox(0.5, 2, 0, matIron));
  maceGroup.add(vox(0, 2, -0.5, matIron));
  maceGroup.add(vox(0, 2, 0.5, matIron));
  maceGroup.add(vox(0, 3, 0, matIron));

  maceGroup.scale.set(0.7, 0.7, 0.7);
  maceGroup.position.set(2.8 * V, 3.5 * V, -0.2 * V);
  maceGroup.rotation.x = Math.PI * 0.8;
  maceGroup.rotation.z = Math.PI * 0.05;
  voxelGroup.add(maceGroup);

  leftArmGroup.position.set(-2.5 * V, 3.0 * V, 0);
  leftArmGroup.rotation.z = -0.15;
  torsoGroup.add(leftArmGroup);

  rightArmGroup.position.set(2.5 * V, 3.0 * V, 0);
  rightArmGroup.rotation.z = 0.15;
  torsoGroup.add(rightArmGroup);

  torsoGroup.position.set(0, 3 * V, 0);
  voxelGroup.add(torsoGroup);

  // 4. Head (Cute iron bucket helmet)
  const headGroup = new THREE.Group();
  for (let hx = -1; hx <= 1; hx++) {
    for (let hy = 0; hy <= 2; hy++) {
      for (let hz = -1; hz <= 1; hz++) {
        // Outer iron mask
        let mat = matIron;
        if (hy === 1 && hz === 1 && hx === 0) mat = matSkin; // Small face peek hole
        headGroup.add(vox(hx, hy, hz, mat));
      }
    }
  }
  headGroup.position.set(0, 7.5 * V, 0);
  voxelGroup.add(headGroup);

  return {
    voxelGroup,
    leftLeg: leftLegPivot,
    rightLeg: rightLegPivot,
    leftArm: leftArmGroup,
    rightArm: rightArmGroup,
    weapon: maceGroup
  };
}

// --- Helper: Create 3D representation for entities ---
function createEntityMesh(state: EntityState): THREE.Group {
  const group = new THREE.Group();
  if (state.type === 'windwall') {
    const segmentCount = 5;
    const segmentWidth = 24 / segmentCount;
    const wallGeo = new THREE.BoxGeometry(segmentWidth, 11, 1.2);
    const wallMat = new THREE.MeshStandardMaterial({
      color: 0x00f2fe,
      emissive: 0x00a8f3,
      emissiveIntensity: 1.2,
      transparent: true,
      opacity: 0.55,
      roughness: 0.1,
      metalness: 0.1
    });

    const wireMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      wireframe: true,
      transparent: true,
      opacity: 0.3
    });

    const radius = 35; // Curve radius

    for (let i = 0; i < segmentCount; i++) {
      const idx = i - (segmentCount - 1) / 2; // -2, -1, 0, 1, 2
      const angle = idx * 0.12;

      const segMesh = new THREE.Mesh(wallGeo, wallMat);
      segMesh.position.set(Math.sin(angle) * radius, 5.5, (Math.cos(angle) - 1) * radius);
      segMesh.rotation.y = angle;
      group.add(segMesh);

      const wireMesh = new THREE.Mesh(wallGeo, wireMat);
      wireMesh.position.set(Math.sin(angle) * radius * 1.01, 5.5, (Math.cos(angle) - 1) * radius * 1.01);
      wireMesh.rotation.y = angle;
      wireMesh.scale.set(1.02, 1.02, 1.02);
      wireMesh.name = `windwallWire_${i}`;
      group.add(wireMesh);
    }

    scene.add(group);
    return group;
  }

  const teamColor = state.team === 'blue' ? 0x00a8f3 : 0xe3242b;
  const mainMat = new THREE.MeshStandardMaterial({ color: teamColor, roughness: 0.6 });

  let leftLeg: THREE.Mesh | null = null;
  let rightLeg: THREE.Mesh | null = null;
  let leftArm: THREE.Mesh | THREE.Group | null = null;
  let rightArm: THREE.Mesh | THREE.Group | null = null;
  let weapon: THREE.Group | THREE.Mesh | null = null;

  if (state.type === 'player' || state.type === 'minion' || state.type === 'bot') {
    const isPlayer = state.type === 'player';
    const isBot = state.type === 'bot';
    const radius = isPlayer || isBot ? 4.2 : 3.8;
    const h = isPlayer || isBot ? 8.8 : 5.5;

    const torsoHeight = h * 0.45;
    const legHeight = h * 0.35;
    const headSize = radius * 0.45;

    // ═══ WINDWALKER VOXEL MODEL (replaces generic body) ═══
    if ((isPlayer || isBot) && state.championClass === 'windwalker') {
      const wv = createVoxelWindwalker(state.team as 'blue' | 'red');
      group.add(wv.voxelGroup);
      group.add(wv.leftLeg);
      group.add(wv.rightLeg);
      leftLeg = wv.leftLeg;
      rightLeg = wv.rightLeg;
      leftArm = wv.leftArm;
      rightArm = wv.rightArm;
      weapon = wv.weapon;
    } else if ((isPlayer || isBot) && state.championClass === 'knight') {
      const kv = createVoxelKnight(state.team as 'blue' | 'red');
      group.add(kv.voxelGroup);
      group.add(kv.leftLeg);
      group.add(kv.rightLeg);
      leftLeg = kv.leftLeg;
      rightLeg = kv.rightLeg;
      leftArm = kv.leftArm;
      rightArm = kv.rightArm;
      weapon = kv.weapon;
    } else if ((isPlayer || isBot) && state.championClass === 'ranger') {
      const rv = createVoxelRanger(state.team as 'blue' | 'red');
      group.add(rv.voxelGroup);
      group.add(rv.leftLeg);
      group.add(rv.rightLeg);
      leftLeg = rv.leftLeg;
      rightLeg = rv.rightLeg;
      leftArm = rv.leftArm;
      rightArm = rv.rightArm;
      weapon = rv.weapon;
    } else {
      // By default (or minion), create minion voxel model
      const mv = createVoxelMinion(state.team as 'blue' | 'red');
      group.add(mv.voxelGroup);
      group.add(mv.leftLeg);
      group.add(mv.rightLeg);
      leftLeg = mv.leftLeg;
      rightLeg = mv.rightLeg;
      leftArm = mv.leftArm;
      rightArm = mv.rightArm;
      weapon = mv.weapon;
    }
  } else if (state.type === 'tower') {
    const towerGroup = new THREE.Group();

    // 1. Base Platform (Rounded Voxel Grid)
    const voxelSize = 2.0;
    const r1 = 5.2;
    const r2 = 4.2;
    for (let x = -5.0; x <= 5.0; x += voxelSize) {
      for (let z = -5.0; z <= 5.0; z += voxelSize) {
        const dist = Math.sqrt(x * x + z * z);
        if (dist <= r1) {
          const box = new THREE.Mesh(new THREE.BoxGeometry(voxelSize, 4.0, voxelSize), mats.wall);
          box.position.set(x, 2.0, z);
          box.castShadow = true;
          box.receiveShadow = true;
          towerGroup.add(box);
        }
        if (dist <= r2) {
          const box = new THREE.Mesh(new THREE.BoxGeometry(voxelSize, 2.0, voxelSize), mats.wall);
          box.position.set(x, 5.0, z);
          box.castShadow = true;
          box.receiveShadow = true;
          towerGroup.add(box);
        }
      }
    }

    // 2. Shaft & Corner Buttresses
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(5.5, 12, 5.5), mats.wall);
    shaft.position.y = 12;
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    towerGroup.add(shaft);

    const pillarMat = mats.voxelStone;
    const pillarCoords = [-2.5, 2.5];
    for (const px of pillarCoords) {
      for (const pz of pillarCoords) {
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.5, 14, 1.5), pillarMat);
        pillar.position.set(px, 13, pz);
        pillar.castShadow = true;
        pillar.receiveShadow = true;
        towerGroup.add(pillar);
      }
    }

    // 3. Flared Cap / Turret platform
    const cap = new THREE.Mesh(new THREE.BoxGeometry(7.5, 2, 7.5), mats.wall);
    cap.position.y = 19;
    cap.castShadow = true;
    cap.receiveShadow = true;
    towerGroup.add(cap);

    // Crenellations (merlons)
    const cxCoords = [-3.0, 3.0];
    for (const cx of cxCoords) {
      for (const cz of cxCoords) {
        const merlon = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2, 1.5), pillarMat);
        merlon.position.set(cx, 21, cz);
        merlon.castShadow = true;
        merlon.receiveShadow = true;
        towerGroup.add(merlon);
      }
    }

    // 4. Stylized Voxel Crystal
    const crystalGroup = new THREE.Group();
    crystalGroup.position.y = 24;

    const crystalMat = new THREE.MeshStandardMaterial({
      color: teamColor,
      emissive: teamColor,
      emissiveIntensity: 0.8,
      roughness: 0.2,
      metalness: 0.1
    });

    // Central diamond
    const c1 = new THREE.Mesh(new THREE.BoxGeometry(3, 3, 3), crystalMat);
    c1.rotation.set(Math.PI / 4, 0, Math.PI / 4);
    c1.castShadow = true;
    crystalGroup.add(c1);

    // Floating orbiters
    const orbiterCoords = [
      { x: -3.5, y: 1.5, z: 0 },
      { x: 3.5, y: -1.5, z: 0 },
      { x: 0, y: 2.0, z: -3.5 },
      { x: 0, y: -2.0, z: 3.5 }
    ];
    for (const orb of orbiterCoords) {
      const orbiter = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), crystalMat);
      orbiter.position.set(orb.x, orb.y, orb.z);
      crystalGroup.add(orbiter);
    }

    towerGroup.add(crystalGroup);
    group.add(towerGroup);
  } else if (state.type === 'base') {
    const baseGroup = new THREE.Group();

    // 1. Giant Foundation Steps (Rounded Voxel Grid)
    const voxelSize = 2.5;
    const r1 = 12.2;
    const r2 = 10.2;
    for (let x = -12.5; x <= 12.5; x += voxelSize) {
      for (let z = -12.5; z <= 12.5; z += voxelSize) {
        const dist = Math.sqrt(x * x + z * z);
        if (dist <= r1) {
          const box = new THREE.Mesh(new THREE.BoxGeometry(voxelSize, 3.0, voxelSize), mats.wall);
          box.position.set(x, 1.5, z);
          box.castShadow = true;
          box.receiveShadow = true;
          baseGroup.add(box);
        }
        if (dist <= r2) {
          const box = new THREE.Mesh(new THREE.BoxGeometry(voxelSize, 4.0, voxelSize), mats.wall);
          box.position.set(x, 5.0, z);
          box.castShadow = true;
          box.receiveShadow = true;
          baseGroup.add(box);
        }
      }
    }



    // 3. Floating Glowing Voxel Core
    const coreGroup = new THREE.Group();
    coreGroup.position.y = 12;

    const coreMat = new THREE.MeshStandardMaterial({
      color: teamColor,
      emissive: teamColor,
      emissiveIntensity: 0.7,
      roughness: 0.3,
      metalness: 0.1
    });

    const centerCore = new THREE.Mesh(new THREE.BoxGeometry(6, 6, 6), coreMat);
    centerCore.rotation.set(Math.PI / 4, 0, Math.PI / 4);
    centerCore.castShadow = true;
    coreGroup.add(centerCore);

    // Floating orbiters
    const baseOrbiters = [
      { x: -5, y: 4, z: -5 },
      { x: 5, y: 4, z: 5 },
      { x: -5, y: -4, z: 5 },
      { x: 5, y: -4, z: -5 }
    ];
    for (const orb of baseOrbiters) {
      const orbiter = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), coreMat);
      orbiter.position.set(orb.x, orb.y, orb.z);
      coreGroup.add(orbiter);
    }

    baseGroup.add(coreGroup);
    group.add(baseGroup);
  }

  // Wrap all visual elements into bodyGroup except the legs
  const bodyGroup = new THREE.Group();
  const childrenToMove = [...group.children];
  for (const child of childrenToMove) {
    if (child !== leftLeg && child !== rightLeg) {
      bodyGroup.add(child);
    }
  }
  group.add(bodyGroup);

  // --- Invisible Hitbox for Raycasting (clicking) ---
  let hitboxRadius = 4.2;
  let hitboxHeight = 8.8;

  if (state.type === 'player' || state.type === 'bot') {
    hitboxRadius = 4.2 * 2.8; // Increased from 1.8 to 2.8 for higher magnetism
    hitboxHeight = 8.8 * 1.4; // Increased from 1.2 to 1.4
  } else if (state.type === 'minion') {
    hitboxRadius = 3.8 * 2.8; // Increased from 1.8 to 2.8 for higher magnetism
    hitboxHeight = 5.5 * 1.4; // Increased from 1.2 to 1.4
  } else if (state.type === 'tower') {
    hitboxRadius = 15.0;      // Increased from 10.0 to 15.0
    hitboxHeight = 24.0;
  } else if (state.type === 'base') {
    hitboxRadius = 22.0;      // Increased from 16.0 to 22.0
    hitboxHeight = 18.0;
  }

  const hitboxGeo = new THREE.CylinderGeometry(hitboxRadius, hitboxRadius, hitboxHeight, 8);
  const hitboxMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0.0,
    depthWrite: false
  });
  const hitbox = new THREE.Mesh(hitboxGeo, hitboxMat);
  hitbox.position.y = hitboxHeight / 2;
  hitbox.name = 'clickHitbox';
  group.add(hitbox);

  // --- Attack Range Ring for local player ---
  if (state.type === 'player' && state.id === myPlayerId) {
    const visualRadius = 4.2;
    const ringGeo = new THREE.RingGeometry(state.range + visualRadius - 0.2, state.range + visualRadius + 0.2, 32);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xc8aa6e,
      transparent: true,
      opacity: 0.15,
      side: THREE.DoubleSide
    });
    const rangeRing = new THREE.Mesh(ringGeo, ringMat);
    rangeRing.rotation.x = -Math.PI / 2;
    rangeRing.position.y = 0.15;
    rangeRing.name = 'rangeRing';
    group.add(rangeRing);
  }

  // Selection Ring
  const radius = ENTITY_STATS[state.type]?.radius || 4.2;
  const ringGeo = new THREE.RingGeometry(radius + 1.0, radius + 1.8, 16);
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xff3333,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.8
  });
  const selectionRing = new THREE.Mesh(ringGeo, ringMat);
  selectionRing.rotation.x = -Math.PI / 2;
  selectionRing.position.y = 0.2;
  selectionRing.name = 'selectionRing';
  selectionRing.visible = false;
  group.add(selectionRing);

  // E Cooldown Ring (for potential E dash targets)
  if (state.type === 'minion' || state.type === 'bot' || state.type === 'player') {
    const eRingGeo = new THREE.RingGeometry(radius + 0.4, radius + 0.8, 24);
    const eRingMat = new THREE.MeshBasicMaterial({
      color: 0xffaa00,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.65,
      depthWrite: false
    });
    const eCooldownRing = new THREE.Mesh(eRingGeo, eRingMat);
    eCooldownRing.rotation.x = -Math.PI / 2;
    eCooldownRing.position.y = 0.15; // Slightly below selection ring to avoid z-fighting
    eCooldownRing.name = 'eCooldownRing';
    eCooldownRing.visible = false;
    group.add(eCooldownRing);
  }

  // Create wireframe outlines for all individual visual meshes
  group.traverse(child => {
    if (child instanceof THREE.Mesh && 
        child.name !== 'selectionRing' && 
        child.name !== 'hoverOutline' && 
        child.name !== 'eCooldownRing' && 
        child.name !== 'clickHitbox' && 
        child.name !== 'rangeRing' &&
        child.name !== 'dashTrail' &&
        child.name !== 'slashVFX' &&
        !child.name.startsWith('windwallWire') &&
        !child.name.includes('Outline')) {
      
      // Skip invisible pivot/utility meshes
      if (child.material && !Array.isArray(child.material) && (child.material as any).visible === false) {
        return;
      }

      const edgesGeo = new THREE.EdgesGeometry(child.geometry);
      const outlineMat = new THREE.LineBasicMaterial({
        color: 0xff3333,
        transparent: true,
        opacity: 0.8,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const outlineMesh = new THREE.LineSegments(edgesGeo, outlineMat);
      outlineMesh.name = 'meshOutline';
      // Scale it up slightly so it envelopes the mesh.
      outlineMesh.scale.set(1.08, 1.08, 1.08); 
      outlineMesh.visible = false;
      child.add(outlineMesh);
    }
  });

  // Set references
  const defaultWeaponPos = weapon ? weapon.position.clone() : null;
  meshAnimRefs.set(state.id, { bodyGroup, leftLeg, rightLeg, leftArm, rightArm, weapon, defaultWeaponPos });

  scene.add(group);
  return group;
}

// --- Dynamic Health Bars (HUD overlay over 3D coordinates) ---
function createHealthBarDOM(state: EntityState): HTMLDivElement {
  const container = document.createElement('div');
  const isSelf = state.id === myPlayerId;
  container.className = `health-bar-container ${state.team}-team ${state.type}-bar` + (isSelf ? ' self-bar' : '');
  const fill = document.createElement('div');
  fill.className = 'health-bar-fill';
  container.appendChild(fill);
  
  const uiLayer = document.getElementById('ui-layer');
  if (uiLayer) {
    uiLayer.appendChild(container);
  }
  return container;
}

function updateHealthBarDOM(state: EntityState, mesh: THREE.Object3D, container: HTMLDivElement): void {
  const pct = Math.max(0, state.hp / state.maxHp) * 100;
  const anyContainer = container as any;

  let fill = anyContainer._fill;
  if (!fill) {
    fill = container.querySelector('.health-bar-fill') || container.firstChild;
    anyContainer._fill = fill;
  }
  if (fill) {
    const newWidth = pct + '%';
    if (fill.style.width !== newWidth) {
      fill.style.width = newWidth;
    }
  }

  // Add / remove slow icon badge above the health bar
  if (state.slowTime > 0) {
    if (!anyContainer._slowIcon) {
      const slowEl = document.createElement('div');
      slowEl.className = 'slow-icon';
      slowEl.innerText = '❄️';
      container.appendChild(slowEl);
      anyContainer._slowIcon = slowEl;
    }
  } else {
    if (anyContainer._slowIcon) {
      anyContainer._slowIcon.remove();
      anyContainer._slowIcon = null;
    }
  }

  // Position DOM element relative to the interpolated 3D mesh position
  const pos = new THREE.Vector3();
  mesh.getWorldPosition(pos);
  
  pos.y += state.type === 'tower' ? 25 : (state.type === 'base' ? 18 : 8);
  pos.project(camera);

  const x = (pos.x * 0.5 + 0.5) * window.innerWidth;
  const y = (pos.y * -0.5 + 0.5) * window.innerHeight;

  if (pos.z > 1) {
    if (container.style.display !== 'none') {
      container.style.display = 'none';
    }
  } else {
    if (container.style.display !== 'block') {
      container.style.display = 'block';
    }
    const leftStr = `${Math.round(x)}px`;
    const topStr = `${Math.round(y)}px`;
    if (container.style.left !== leftStr) {
      container.style.left = leftStr;
    }
    if (container.style.top !== topStr) {
      container.style.top = topStr;
    }
  }
}

// --- Input Controls ---
const mouseScreen = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
const raycaster = new THREE.Raycaster();
const mouse = new THREE.Vector2();

let rightMouseDown = false;
let rightClickHoldTimer = 0;

function getCursorGroundPoint(e: MouseEvent): THREE.Vector3 | null {
  mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
  mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
  raycaster.setFromCamera(mouse, camera);

  const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const target = new THREE.Vector3();
  if (raycaster.ray.intersectPlane(groundPlane, target)) {
    return target;
  }
  return null;
}

function processRightClickInput(clientX: number, clientY: number, isInitialPress: boolean): void {
  if (!latestState || latestState.gameOver) return;

  const myPlayerInfo = latestState.entities.find(e => e.id === myPlayerId || e.id === 'local-player');
  const myPlayerTeam = myPlayerInfo ? myPlayerInfo.team : 'blue';

  mouse.x = (clientX / window.innerWidth) * 2 - 1;
  mouse.y = -(clientY / window.innerHeight) * 2 + 1;
  raycaster.setFromCamera(mouse, camera);

  // 1. Raycast ONLY against active entity meshes (players, bots, minions, towers, bases) to check targeting
  const entityNodes = Array.from(entityMeshes.values());
  const intersects = raycaster.intersectObjects(entityNodes, true);
  let clickedEnemyId: string | null = null;

  for (let i = 0; i < intersects.length; i++) {
    const obj = intersects[i].object;
    
    // Traverse up to find custom entity attached
    let parent: THREE.Object3D | null = obj;
    let entId: string | null = null;
    while (parent) {
      for (const [id, mesh] of entityMeshes.entries()) {
        if (mesh === parent) {
          entId = id;
          break;
        }
      }
      if (entId) break;
      parent = parent.parent;
    }

    if (entId) {
      const ent = latestState.entities.find(e => e.id === entId);
      if (ent && ent.team !== myPlayerTeam && !ent.isDead) {
        clickedEnemyId = entId;
        break;
      }
    }
  }

  // 2. Resolve target action or movement coordinates
  if (clickedEnemyId) {
    console.log(`[CLIENT] Targeting enemy: ${clickedEnemyId}`);
    sendTarget(clickedEnemyId);
    if (!isOffline && myPlayerId) {
      predictedTargetId = clickedEnemyId;
      predictedMoveTarget = null;
      predictedIsDashing = false;
      predictedActionState = 'moving';
    }
  } else {
    // Ground clicks in first-person mode should not trigger pathfinding movement commands
    if (isFirstPersonMode) {
      return;
    }

    // Math plane intersection is O(1) and extremely fast, avoiding raycasting 33k+ terrain cells
    const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const targetPoint = new THREE.Vector3();
    if (raycaster.ray.intersectPlane(groundPlane, targetPoint)) {
      sendMove(targetPoint.x, targetPoint.z);
      if (isInitialPress) {
        sendPingGround(targetPoint.x, targetPoint.z);
      }
      if (!isOffline && myPlayerId) {
        predictedTargetId = null;
        predictedMoveTarget = { x: targetPoint.x, y: 0, z: targetPoint.z };
        predictedIsDashing = false;
        predictedActionState = 'moving';
      }
    }
  }
}

let inputListenersInitialized = false;
function initInputListeners(): void {
  if (inputListenersInitialized) return;
  inputListenersInitialized = true;

  // Prevent browser context menu
  window.addEventListener('contextmenu', (e) => {
    e.preventDefault();
  });

  window.addEventListener('mousedown', (e) => {
    if (!latestState || latestState.gameOver) return;

    if (e.button === 2) { // Right click
      rightMouseDown = true;
      if (isFirstPersonMode && document.pointerLockElement === renderer.domElement) {
        processRightClickInput(window.innerWidth / 2, window.innerHeight / 2, true);
      } else {
        processRightClickInput(e.clientX, e.clientY, true);
      }
    } else if (e.button === 0) { // Left click
      if (isFirstPersonMode && document.pointerLockElement === renderer.domElement) {
        // In first person mode, Left Click triggers targeting of whatever is under the crosshairs
        processRightClickInput(window.innerWidth / 2, window.innerHeight / 2, true);
      }
    }
  });

  window.addEventListener('mouseup', (e) => {
    if (e.button === 2) {
      rightMouseDown = false;
    }
  });

  window.addEventListener('blur', () => {
    rightMouseDown = false;
    scoreboardOpen = false;
    const overlay = document.getElementById('scoreboard-overlay');
    if (overlay) overlay.style.display = 'none';
    for (const key in activeKeys) {
      activeKeys[key] = false;
    }
  });

  window.addEventListener('mousemove', (e) => {
    if (isFirstPersonMode && document.pointerLockElement === renderer.domElement) {
      fpYaw -= e.movementX * 0.0025;
      fpPitch -= e.movementY * 0.0025;
      fpPitch = Math.max(-1.3, Math.min(1.3, fpPitch));
      mouseScreen.x = window.innerWidth / 2;
      mouseScreen.y = window.innerHeight / 2;
    } else {
      mouseScreen.x = e.clientX;
      mouseScreen.y = e.clientY;
    }
  });

  // Keys inputs
  window.addEventListener('keydown', (e) => {
    activeKeys[e.code] = true;

    if (e.code === 'Escape') {
      const fpCheckbox = document.getElementById('setting-first-person') as HTMLInputElement;
      const isFP = fpCheckbox && fpCheckbox.checked;

      if (isFP) {
        if (settingsOpen) {
          // Resume game (close settings and lock pointer)
          settingsOpen = false;
          showSettingsMenu(false);
          renderer.domElement.requestPointerLock();
        } else {
          // Pause game (open settings and exit pointer lock)
          if (document.pointerLockElement === renderer.domElement) {
            document.exitPointerLock();
          } else {
            settingsOpen = true;
            showSettingsMenu(true);
          }
        }
        e.preventDefault();
        return;
      }

      toggleSettingsMenu();
    }

    if (e.code === 'Tab') {
      e.preventDefault();
      if (!latestState) return;
      scoreboardOpen = true;
      const overlay = document.getElementById('scoreboard-overlay');
      if (overlay) overlay.style.display = 'block';
    }

    if (e.code === 'KeyY') {
      cameraLocked = !cameraLocked;
      const camStat = document.getElementById('stat-cam');
      if (camStat) {
        camStat.innerText = cameraLocked ? "Locked" : "Unlocked";
        camStat.style.color = cameraLocked ? "#2ecc71" : "#e74c3c";
      }
    }

    if (e.code === 'Space' && !isFirstPersonMode) {
      const myPlayer = latestState?.entities.find(e => e.id === myPlayerId);
      if (myPlayer) {
        cameraTarget.set(myPlayer.pos.x, myPlayer.pos.y, myPlayer.pos.z);
      }
    }

    if (e.code === 'KeyT') {
      const shopPanel = document.getElementById('shop-panel');
      if (shopPanel) {
        const isOpen = shopPanel.style.display === 'block';
        shopPanel.style.display = isOpen ? 'none' : 'block';
      }
    }

    // Cast Q, W, R direct spells or upgrade them with Shift
    if (e.code === 'KeyQ') {
      if (e.shiftKey) {
        sendUpgradeAbility('Q');
      } else {
        const myPlayer = latestState?.entities.find(e => e.id === myPlayerId);
        if (myPlayer) {
          if (myPlayer.abilities.q.rank <= 0) {
            showMessage("Learn this ability first (Shift+Q or click +)!", 2500);
            return;
          }
          if (myPlayer.abilities.q.cd > 0) return;

          // Client-side cooldown prediction
          myPlayer.abilities.q.cd = myPlayer.abilities.q.maxCd || 4.0;

          if (myPlayer.championClass === 'ranger' || myPlayer.championClass === 'windwalker') {
            const mouseFakeEvt = { clientX: mouseScreen.x, clientY: mouseScreen.y } as MouseEvent;
            const groundPoint = getCursorGroundPoint(mouseFakeEvt);
            if (groundPoint) {
              sendCastAbility('Q', groundPoint.x, groundPoint.z);
              // Predict Windwalker Q Cast Lock
              if (!isOffline && myPlayerId && myPlayer.championClass === 'windwalker' && !predictedIsDashing) {
                const baseAs = 1.45;
                const bonusAsRatio = Math.max(0, (myPlayer.attackSpeed - baseAs) / baseAs);
                const qCastTime = Math.max(0.156, 0.325 / (1.0 + bonusAsRatio * 1.2));
                predictedThrustTime = qCastTime;
                predictedActionState = 'thrusting';
                
                const dx = groundPoint.x - predictedPos.x;
                const dz = groundPoint.z - predictedPos.z;
                predictedRotationY = Math.atan2(dx, dz);
              }
            } else {
              sendCastAbility('Q');
            }
          } else {
            sendCastAbility('Q');
          }
        } else {
          sendCastAbility('Q');
        }
      }
    }
    if (e.code === 'KeyW' && !isFirstPersonMode) {
      if (e.shiftKey) {
        sendUpgradeAbility('W');
      } else {
        const myPlayer = latestState?.entities.find(e => e.id === myPlayerId);
        if (myPlayer) {
          if (myPlayer.abilities.w.rank <= 0) {
            showMessage("Learn this ability first (Shift+W or click +)!", 2500);
            return;
          }
          if (myPlayer.abilities.w.cd > 0) return;

          // Client-side cooldown prediction
          myPlayer.abilities.w.cd = myPlayer.abilities.w.maxCd || 14.0;

          if (myPlayer.championClass === 'ranger' || myPlayer.championClass === 'windwalker') {
            const mouseFakeEvt = { clientX: mouseScreen.x, clientY: mouseScreen.y } as MouseEvent;
            const groundPoint = getCursorGroundPoint(mouseFakeEvt);
            if (groundPoint) {
              sendCastAbility('W', groundPoint.x, groundPoint.z);
              if (!isOffline && myPlayerId && myPlayer.championClass === 'windwalker') {
                predictedThrustTime = 0.25;
                predictedActionState = 'attacking';
                
                const dx = groundPoint.x - predictedPos.x;
                const dz = groundPoint.z - predictedPos.z;
                predictedRotationY = Math.atan2(dx, dz);
              }
            } else {
              sendCastAbility('W');
            }
          } else {
            sendCastAbility('W');
          }
        } else {
          sendCastAbility('W');
        }
      }
    }
    if ((e.code === 'Digit2' || e.code === 'Space') && isFirstPersonMode) {
      if (e.shiftKey) {
        sendUpgradeAbility('W');
      } else {
        const myPlayer = latestState?.entities.find(e => e.id === myPlayerId);
        if (myPlayer) {
          if (myPlayer.abilities.w.rank <= 0) {
            showMessage("Learn this ability first (Shift+W or click +)!", 2500);
            return;
          }
          if (myPlayer.abilities.w.cd > 0) return;

          // Client-side cooldown prediction
          myPlayer.abilities.w.cd = myPlayer.abilities.w.maxCd || 14.0;

          if (myPlayer.championClass === 'ranger' || myPlayer.championClass === 'windwalker') {
            const mouseFakeEvt = { clientX: window.innerWidth / 2, clientY: window.innerHeight / 2 } as MouseEvent;
            const groundPoint = getCursorGroundPoint(mouseFakeEvt);
            if (groundPoint) {
              sendCastAbility('W', groundPoint.x, groundPoint.z);
              if (!isOffline && myPlayerId && myPlayer.championClass === 'windwalker') {
                predictedThrustTime = 0.25;
                predictedActionState = 'attacking';
                
                const dx = groundPoint.x - predictedPos.x;
                const dz = groundPoint.z - predictedPos.z;
                predictedRotationY = Math.atan2(dx, dz);
              }
            }
          }
        }
      }
    }
    if (e.code === 'KeyR') {
      if (e.shiftKey) {
        sendUpgradeAbility('R');
      } else {
        const myPlayer = latestState?.entities.find(e => e.id === myPlayerId);
        if (myPlayer) {
          if (myPlayer.abilities.r.rank <= 0) {
            showMessage("Learn this ability first (Shift+R or click +)!", 2500);
            return;
          }
          if (myPlayer.abilities.r.cd > 0) return;

          // Client-side cooldown prediction
          myPlayer.abilities.r.cd = myPlayer.abilities.r.maxCd || 80.0;

          if (myPlayer.championClass === 'ranger' || myPlayer.championClass === 'windwalker') {
            const mouseFakeEvt = { clientX: mouseScreen.x, clientY: mouseScreen.y } as MouseEvent;
            const groundPoint = getCursorGroundPoint(mouseFakeEvt);
            if (groundPoint) {
              sendCastAbility('R', groundPoint.x, groundPoint.z);
              // Predict Windwalker Last Breath (R)
              if (!isOffline && myPlayerId && myPlayer.championClass === 'windwalker') {
                let airborneEnemy: any = null;
                let minDist = 70.0;
                for (const ent of latestState!.entities) {
                  if (ent.team !== myPlayer.team && !ent.isDead && (ent.type === 'player' || ent.type === 'bot')) {
                    if (ent.knockupDuration > 0) {
                      const dist = Math.sqrt((ent.pos.x - predictedPos.x) ** 2 + (ent.pos.z - predictedPos.z) ** 2);
                      if (dist < minDist) {
                        minDist = dist;
                        airborneEnemy = ent;
                      }
                    }
                  }
                }

                if (airborneEnemy) {
                  const targetPos = { x: airborneEnemy.pos.x, z: airborneEnemy.pos.z };
                  const dx = predictedPos.x - targetPos.x;
                  const dz = predictedPos.z - targetPos.z;
                  const len = Math.sqrt(dx * dx + dz * dz) || 1;
                  predictedPos.x = targetPos.x + (dx / len) * 3;
                  predictedPos.z = targetPos.z + (dz / len) * 3;
                  predictedPos.y = 12;
                  predictedMoveTarget = null;
                  predictedTargetId = airborneEnemy.id;
                  predictedActionState = 'crit_attacking';
                  predictedThrustTime = 1.0;
                }
              }
            } else {
              sendCastAbility('R');
            }
          } else {
            sendCastAbility('R');
          }
        } else {
          sendCastAbility('R');
        }
      }
    }

    // Cast E (Dash to cursor) or upgrade E with Shift
    if (e.code === 'KeyE') {
      if (e.shiftKey) {
        sendUpgradeAbility('E');
      } else {
        const myPlayer = latestState?.entities.find(e => e.id === myPlayerId);
        if (myPlayer) {
          if (myPlayer.abilities.e.rank <= 0) {
            showMessage("Learn this ability first (Shift+E or click +)!", 2500);
            return;
          }
          if (myPlayer.abilities.e.cd > 0) return;
          
          // Simulate click coords on ground
          const mouseFakeEvt = {
            clientX: mouseScreen.x,
            clientY: mouseScreen.y
          } as MouseEvent;
          const groundPoint = getCursorGroundPoint(mouseFakeEvt);
          if (groundPoint) {
            const serverPlayer = myPlayer;
            const myClass = serverPlayer ? serverPlayer.championClass : 'knight';
            
            if (myClass === 'windwalker') {
              const myTeam = serverPlayer ? serverPlayer.team : 'blue';
              // Find target enemy near cursor within range
              let targetEnemy: any = null;

              const playerX = isOffline ? myPlayer.pos.x : predictedPos.x;
              const playerZ = isOffline ? myPlayer.pos.z : predictedPos.z;

              // 1. Check if hovering directly over an enemy mesh
              if (hoveredEntId) {
                const ent = latestState!.entities.find(e => e.id === hoveredEntId);
                if (ent && ent.team !== myTeam && !ent.isDead && ent.type !== 'tower' && ent.type !== 'base') {
                  const distToPlayer = Math.sqrt((ent.pos.x - playerX) ** 2 + (ent.pos.z - playerZ) ** 2);
                  if (distToPlayer <= 40) {
                    targetEnemy = ent;
                  }
                }
              }

              // 2. Fallback to closest enemy to ground cursor point
              if (!targetEnemy) {
                let minDist = 25.0; // Increased threshold to 25.0 for better forgiveness
                for (const ent of latestState!.entities) {
                  if (ent.team !== myTeam && !ent.isDead && ent.type !== 'tower' && ent.type !== 'base') {
                    const distToCursor = Math.sqrt((ent.pos.x - groundPoint.x) ** 2 + (ent.pos.z - groundPoint.z) ** 2);
                    if (distToCursor < minDist) {
                      const distToPlayer = Math.sqrt((ent.pos.x - playerX) ** 2 + (ent.pos.z - playerZ) ** 2);
                      if (distToPlayer <= 40) {
                        minDist = distToCursor;
                        targetEnemy = ent;
                      }
                    }
                  }
                }
              }

              // 3. Fallback to active auto-attack target
              if (!targetEnemy && predictedTargetId) {
                const activeTarget = latestState!.entities.find(e => e.id === predictedTargetId);
                if (activeTarget && activeTarget.team !== myTeam && !activeTarget.isDead && activeTarget.type !== 'tower' && activeTarget.type !== 'base') {
                  const distToPlayer = Math.sqrt((activeTarget.pos.x - playerX) ** 2 + (activeTarget.pos.z - playerZ) ** 2);
                  if (distToPlayer <= 40) {
                    targetEnemy = activeTarget;
                  }
                }
              }

              if (targetEnemy && serverPlayer) {
                // Check if dashed recently
                const hasCd = serverPlayer.dashedTargets && (serverPlayer.dashedTargets[targetEnemy.id] !== undefined);
                if (hasCd) {
                  showMessage("On Cooldown!", 2000);
                  return;
                } else {
                  // Send target's exact coordinates to ensure the server resolves the exact same enemy with 100% reliability
                  sendCastAbility('E', targetEnemy.pos.x, targetEnemy.pos.z);
                  
                  // Client-side cooldown prediction
                  myPlayer.abilities.e.cd = myPlayer.abilities.e.maxCd || 0.5;
                  if (!myPlayer.dashedTargets) {
                    myPlayer.dashedTargets = {};
                  }
                  myPlayer.dashedTargets[targetEnemy.id] = 8.0 - (myPlayer.abilities.e.rank - 1) * 1.0;

                  if (!isOffline) {
                    const dx = targetEnemy.pos.x - predictedPos.x;
                    const dz = targetEnemy.pos.z - predictedPos.z;
                    const dist = Math.sqrt(dx * dx + dz * dz) || 1;
                    
                    predictedDashTarget = {
                      x: targetEnemy.pos.x + (dx / dist) * 8,
                      y: 0,
                      z: targetEnemy.pos.z + (dz / dist) * 8
                    };
                    predictedIsDashing = true;
                    predictedDashTime = 0.25; // 0.25s is the correct server dash duration
                    predictedMoveTarget = null;
                    predictedTargetId = null;
                    predictedActionState = 'idle';
                    screenShakeIntensity = 1.0;
                  }
                }
              } else {
                showMessage("Must target enemy!", 2000);
              }
            } else {
              // Free dash for Knight or Ranger
              sendCastAbility('E', groundPoint.x, groundPoint.z);
              myPlayer.abilities.e.cd = myPlayer.abilities.e.maxCd || 9.0;
              
              if (!isOffline) {
                const dx = groundPoint.x - predictedPos.x;
                const dz = groundPoint.z - predictedPos.z;
                const len = Math.sqrt(dx * dx + dz * dz);
                if (len > 0) {
                  predictedDashTarget = {
                    x: predictedPos.x + (dx / len) * 50,
                    y: 0,
                    z: predictedPos.z + (dz / len) * 50
                  };
                  predictedIsDashing = true;
                  predictedDashTime = 0.6; // 0.6s is the correct server dash duration for knight/ranger
                  predictedMoveTarget = null;
                  predictedTargetId = null;
                  predictedActionState = 'idle';
                  screenShakeIntensity = 1.0;
                }
              }
            }
          }
        }
      }
    }
    // Cast D (Heal summoner spell)
    if (e.code === 'KeyD') {
      const myPlayer = latestState?.entities.find(e => e.id === myPlayerId);
      if (myPlayer) {
        if (myPlayer.summoners.d.cd > 0) return;
        myPlayer.summoners.d.cd = myPlayer.summoners.d.maxCd || 240.0;
      }
      sendCastAbility('D');
    }

    // Recall
    if (e.code === 'KeyB') {
      const myPlayer = latestState?.entities.find(e => e.id === myPlayerId);
      if (myPlayer) {
        if (myPlayer.recallTimer > 0) return;
        myPlayer.recallTimer = 8.0;
      }
      sendCastAbility('B');
    }

    // Cast F (Flash summoner spell)
    if (e.code === 'KeyF') {
      const myPlayer = latestState?.entities.find(e => e.id === myPlayerId);
      if (myPlayer) {
        if (myPlayer.summoners.f.cd > 0) return;
        
        const mouseFakeEvt = {
          clientX: mouseScreen.x,
          clientY: mouseScreen.y
        } as MouseEvent;
        const groundPoint = getCursorGroundPoint(mouseFakeEvt);
        if (groundPoint) {
          sendCastAbility('F', groundPoint.x, groundPoint.z);
          myPlayer.summoners.f.cd = myPlayer.summoners.f.maxCd || 300.0;
          // Predict Flash locally in online mode
          if (!isOffline && myPlayerId) {
            const dx = groundPoint.x - predictedPos.x;
            const dz = groundPoint.z - predictedPos.z;
            const len = Math.sqrt(dx * dx + dz * dz) || 1;
            const flashDist = Math.min(len, 35);
            const targetX = predictedPos.x + (dx / len) * flashDist;
            const targetZ = predictedPos.z + (dz / len) * flashDist;
            const limitX = 32.5 - 4.2 - 0.2;
            predictedPos.x = Math.max(-limitX, Math.min(limitX, targetX));
            predictedPos.z = targetZ;
            predictedMoveTarget = null;
            predictedTargetId = null;
          }
        }
      }
    }
  });

  window.addEventListener('keyup', (e) => {
    activeKeys[e.code] = false;
    if (e.code === 'Tab') {
      e.preventDefault();
      scoreboardOpen = false;
      const overlay = document.getElementById('scoreboard-overlay');
      if (overlay) overlay.style.display = 'none';
    }
  });

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  // First Person pointer lock change handler
  document.addEventListener('pointerlockchange', () => {
    const isLocked = document.pointerLockElement === renderer.domElement;
    isFirstPersonMode = isLocked;

    if (isLocked) {
      const myPlayer = latestState?.entities.find(e => e.id === myPlayerId);
      const myMesh = myPlayer ? entityMeshes.get(myPlayer.id) : null;
      if (myMesh) {
        fpYaw = myMesh.rotation.y;
      } else {
        fpYaw = 0;
      }
      fpPitch = 0;
    }

    const crosshair = document.getElementById('first-person-crosshair');
    if (crosshair) {
      crosshair.style.display = isLocked ? 'block' : 'none';
    }
    if (!isLocked) {
      if (renderer && renderer.domElement) {
        renderer.domElement.style.cursor = 'default';
      }
      // Open settings menu if pointer lock was lost while first person setting is still active
      const fpCheckbox = document.getElementById('setting-first-person') as HTMLInputElement;
      if (fpCheckbox && fpCheckbox.checked) {
        if (!settingsOpen) {
          settingsOpen = true;
          showSettingsMenu(true);
        }
      }
    }
  });

  // Re-lock pointer on canvas click if first-person mode checkbox is checked
  renderer.domElement.addEventListener('click', () => {
    const fpCheckbox = document.getElementById('setting-first-person') as HTMLInputElement;
    if (fpCheckbox && fpCheckbox.checked && document.pointerLockElement !== renderer.domElement) {
      renderer.domElement.requestPointerLock();
    }
  });
}

let scoreboardOpen = false;

function updateScoreboard(): void {
  if (!scoreboardOpen || !latestState) return;

  const blueTbody = document.getElementById('score-blue-tbody');
  const redTbody = document.getElementById('score-red-tbody');
  const killsVal = document.getElementById('score-kills-val');

  if (!blueTbody || !redTbody) return;

  let blueHTML = '';
  let redHTML = '';
  let blueKills = 0;
  let redKills = 0;

  // Filter player and bot entities
  const scoreEntities = latestState.entities.filter(e => e.type === 'player' || e.type === 'bot');

  for (const ent of scoreEntities) {
    const isSelf = ent.id === myPlayerId;
    const rowClass = isSelf ? 'score-row-self' : 'score-row-bot';
    const entName = ent.name || (ent.type === 'player' ? 'Player' : 'Bot');
    const rowHTML = `
      <tr class="${rowClass}">
        <td>${entName}</td>
        <td style="text-align: center;">${ent.level}</td>
        <td style="text-align: center;">${ent.kills} / ${ent.deaths} / ${ent.assists}</td>
        <td style="text-align: center;">${ent.cs}</td>
        <td style="text-align: right;" class="gold-amt">${Math.floor(ent.gold)}z</td>
      </tr>
    `;

    if (ent.team === 'blue') {
      blueHTML += rowHTML;
      blueKills += ent.kills;
    } else {
      redHTML += rowHTML;
      redKills += ent.kills;
    }
  }

  blueTbody.innerHTML = blueHTML;
  redTbody.innerHTML = redHTML;
  if (killsVal) {
    killsVal.innerText = `${blueKills} - ${redKills}`;
  }
}

// --- Client-Side Prediction State for Local Player ---
const predictedPos = { x: 0, y: 0, z: 0 };
let predictedMoveTarget: { x: number; y: number; z: number } | null = null;
let predictedSpeed = 32;
let predictedRotationY = 0;
let predictedActionState: 'idle' | 'moving' | 'attacking' | 'crit_attacking' | 'thrusting' = 'idle';
let predictedIsDashing = false;
let predictedDashTarget: { x: number; y: number; z: number } | null = null;
let predictedDashTime = 0;
let predictedTargetId: string | null = null;
let predictedThrustTime = 0;
let inputListenersInitializedVar: boolean = false; // dummy or ignored, settingsOpen is below

let settingsOpen = false;
let showFpsCounter = false;
let fpsLastTime = performance.now();
let fpsFrames = 0;

function toggleSettingsMenu(): void {
  settingsOpen = !settingsOpen;
  showSettingsMenu(settingsOpen);
}

function exitActiveGame(): void {
  settingsOpen = false;
  isFirstPersonMode = false;
  if (document.pointerLockElement === renderer.domElement) {
    document.exitPointerLock();
  }
  
  // 1. Tell server we are leaving
  sendLeaveLobby();

  // 2. Clear all Three.js meshes
  // Entities
  for (const [id, mesh] of entityMeshes.entries()) {
    scene.remove(mesh);
    const hpBar = entityHpBars.get(id);
    if (hpBar) hpBar.parentNode?.removeChild(hpBar);
  }
  entityMeshes.clear();
  entityHpBars.clear();
  meshAnimRefs.clear();
  lanternLights.length = 0;

  // Projectiles
  for (const [id, mesh] of projectileMeshes.entries()) {
    scene.remove(mesh);
  }
  projectileMeshes.clear();

  // Particles
  for (const [id, mesh] of particleMeshes.entries()) {
    scene.remove(mesh);
  }
  particleMeshes.clear();

  // Floating Texts
  for (const [id, el] of floatingTextElements.entries()) {
    el.parentNode?.removeChild(el);
  }
  floatingTextElements.clear();

  // 3. Reset network state
  resetNetworkState();

  // Reset Client-Side Prediction State
  predictedPos.x = 0;
  predictedPos.z = 0;
  predictedMoveTarget = null;
  predictedSpeed = 32;
  predictedRotationY = 0;
  predictedActionState = 'idle';
  predictedIsDashing = false;
  predictedDashTarget = null;
  predictedDashTime = 0;
  predictedTargetId = null;
  predictedThrustTime = 0;

  // 4. Reset UI and camera
  showHomeScreen();
  cameraTarget.set(0, 0, 0);
  cameraLocked = true;
}

// --- Ambient Sakura Petals Particle System ---
interface SakuraPetal {
  mesh: THREE.Mesh;
  speedY: number;
  speedX: number;
  speedZ: number;
  rotSpeedX: number;
  rotSpeedY: number;
  swaySpeed: number;
  swayOffset: number;
}
const lanternLights: THREE.PointLight[] = [];
const ambientPetals: SakuraPetal[] = [];
const maxAmbientPetals = 0;
const petalGeo = new THREE.BoxGeometry(0.4, 0.08, 0.4);

// --- Game Loop (Rendering & Updates) ---
let lastTime = performance.now();
let screenShakeIntensity = 0;

function animate(): void {
  requestAnimationFrame(animate);

  const now = performance.now();
  const dt = Math.min((now - lastTime) / 1000, 0.1);
  lastTime = now;

  // Process temporary skyward slash marks (Skyward Slash / R visual cuts)
  for (let i = tempSlashes.length - 1; i >= 0; i--) {
    const s = tempSlashes[i];
    const elapsed = now - s.createdAt;
    if (elapsed >= s.duration) {
      scene.remove(s.mesh);
      s.mesh.geometry.dispose();
      if (s.mesh.material && !Array.isArray(s.mesh.material)) {
        s.mesh.material.dispose();
      }
      tempSlashes.splice(i, 1);
    } else {
      const pct = 1.0 - (elapsed / s.duration);
      if (s.mesh.material && !Array.isArray(s.mesh.material)) {
        const mat = s.mesh.material as THREE.MeshBasicMaterial;
        mat.opacity = 0.9 * pct;
      }
      s.mesh.scale.z = 1.0 + (elapsed / s.duration) * 0.5;
    }
  }

  // FPS Counter calculation and display
  const fpsDisplay = document.getElementById('fps-display');
  if (showFpsCounter && latestState && !latestState.gameOver) {
    if (fpsDisplay && fpsDisplay.style.display !== 'block') {
      fpsDisplay.style.display = 'block';
    }
    fpsFrames++;
    const elapsed = now - fpsLastTime;
    if (elapsed >= 500) {
      const fps = Math.round((fpsFrames * 1000) / elapsed);
      const fpsValEl = document.getElementById('fps-val');
      if (fpsValEl && fpsValEl.innerText !== fps.toString()) {
        fpsValEl.innerText = fps.toString();
      }
      const pingValEl = document.getElementById('ping-val');
      if (pingValEl) {
        const pingStr = isOffline ? '0' : Math.round(pingMs).toString();
        if (pingValEl.innerText !== pingStr) {
          pingValEl.innerText = pingStr;
        }
      }
      fpsLastTime = now;
      fpsFrames = 0;
    }
  } else {
    if (fpsDisplay && fpsDisplay.style.display !== 'none') {
      fpsDisplay.style.display = 'none';
    }
  }

  // Hold right-click steer updates
  if (rightMouseDown && !isFirstPersonMode && latestState && !latestState.gameOver) {
    rightClickHoldTimer -= dt;
    if (rightClickHoldTimer <= 0) {
      rightClickHoldTimer = 0.08; // Send movement command every 80ms
      processRightClickInput(mouseScreen.x, mouseScreen.y, false);
    }
  }

  // WASD movement for first person mode
  if (isFirstPersonMode && document.pointerLockElement === renderer.domElement && latestState && !latestState.gameOver) {
    wasdMoveTimer -= dt;
    if (wasdMoveTimer <= 0) {
      wasdMoveTimer = 0.08; // Send pathing updates every 80ms

      let moveDirX = 0;
      let moveDirZ = 0;
      if (activeKeys['KeyW']) {
        moveDirX += Math.sin(fpYaw);
        moveDirZ += Math.cos(fpYaw);
      }
      if (activeKeys['KeyS']) {
        moveDirX -= Math.sin(fpYaw);
        moveDirZ -= Math.cos(fpYaw);
      }
      if (activeKeys['KeyA']) {
        moveDirX += Math.sin(fpYaw + Math.PI / 2);
        moveDirZ += Math.cos(fpYaw + Math.PI / 2);
      }
      if (activeKeys['KeyD']) {
        moveDirX -= Math.sin(fpYaw + Math.PI / 2);
        moveDirZ -= Math.cos(fpYaw + Math.PI / 2);
      }

      if (moveDirX !== 0 || moveDirZ !== 0) {
        const len = Math.sqrt(moveDirX * moveDirX + moveDirZ * moveDirZ);
        const dx = moveDirX / len;
        const dz = moveDirZ / len;

        const myPlayer = latestState.entities.find(e => e.id === myPlayerId);
        if (myPlayer) {
          const currentX = (isOffline && localEngine) ? 
            (localEngine.entities.find(e => e.id === 'local-player')?.pos.x || myPlayer.pos.x) : 
            predictedPos.x;
          const currentZ = (isOffline && localEngine) ? 
            (localEngine.entities.find(e => e.id === 'local-player')?.pos.z || myPlayer.pos.z) : 
            predictedPos.z;

          // Target point 12 units ahead of current position
          const targetX = currentX + dx * 12.0;
          const targetZ = currentZ + dz * 12.0;
          sendMove(targetX, targetZ);
        }
      }
    }
  }

  // 0. Update Local Engine in offline mode
  if (isOffline && localEngine) {
    localEngine.update(dt);
    setLatestState(localEngine.getUpdateState());

    // Pull messages
    const messages = localEngine.pullMessages();
    messages.forEach(msg => {
      gameMessagesQueue.push(msg);
    });

    // Pull screen shakes
    const shakes = localEngine.pullScreenShakes();
    shakes.forEach(intensity => {
      screenShakeQueue.push(intensity);
    });
  }

  // --- Client-Side Prediction for Online Mode ---
  let isDead = false;
  let isControlLocked = false;
  let serverPlayer: any = null;

  if (!isOffline && myPlayerId && latestState) {
    serverPlayer = latestState.entities.find(e => e.id === myPlayerId);
    if (serverPlayer) {
      // Initialize prediction coordinates if not done yet
      if (predictedPos.x === 0 && predictedPos.z === 0) {
        predictedPos.x = serverPlayer.pos.x;
        predictedPos.z = serverPlayer.pos.z;
      }

      predictedSpeed = serverPlayer.speed;
      isDead = serverPlayer.isDead;
      isControlLocked = serverPlayer.stunTime > 0; // only stun locks position, Q cast is predicted locally

      // Overrides (death, stuns)
      if (isDead) {
        predictedPos.x = serverPlayer.pos.x;
        predictedPos.z = serverPlayer.pos.z;
        predictedMoveTarget = null;
        predictedTargetId = null;
        predictedIsDashing = false;
        predictedActionState = 'idle';
      } else if (isControlLocked) {
        // Snap predicted position to match the server cast/stun location exactly
        predictedPos.x = serverPlayer.pos.x;
        predictedPos.z = serverPlayer.pos.z;
        predictedIsDashing = false;
        predictedActionState = serverPlayer.actionState;
      } else {
        // Latency compensation for reconciliation:
        // Estimate where the server player is *right now* based on network delay and time elapsed since last tick update.
        let compensatedServerX = serverPlayer.pos.x;
        let compensatedServerZ = serverPlayer.pos.z;

        if (serverPlayer.actionState === 'moving' && !serverPlayer.isDashing) {
          const oneWayDelay = (pingMs / 2) / 1000; // in seconds
          const timeSinceSnapshot = (performance.now() - lastStateReceivedTime) / 1000;
          const totalTimeElapsed = Math.min(oneWayDelay + timeSinceSnapshot, 0.3); // cap at 300ms to avoid wild extrapolation

          if (serverPlayer.moveTarget) {
            let curX = serverPlayer.pos.x;
            let curZ = serverPlayer.pos.z;
            const destX = serverPlayer.moveTarget.x;
            const destZ = serverPlayer.moveTarget.z;

            const dx = destX - curX;
            const dz = destZ - curZ;
            const dist = Math.sqrt(dx * dx + dz * dz);
            const maxMoveDist = serverPlayer.speed * totalTimeElapsed;

            if (dist <= maxMoveDist) {
              compensatedServerX = destX;
              compensatedServerZ = destZ;
            } else {
              // Replicate the server's rotation-based movement
              const steps = 3;
              const stepDt = totalTimeElapsed / steps;
              let simRot = serverPlayer.rotationY;

              for (let i = 0; i < steps; i++) {
                const sDx = destX - curX;
                const sDz = destZ - curZ;
                const sDist = Math.sqrt(sDx * sDx + sDz * sDz);
                if (sDist <= 1.0) {
                  curX = destX;
                  curZ = destZ;
                  break;
                }
                const targetRotY = Math.atan2(sDx, sDz);
                let rotDiff = targetRotY - simRot;
                while (rotDiff < -Math.PI) rotDiff += Math.PI * 2;
                while (rotDiff > Math.PI) rotDiff -= Math.PI * 2;
                simRot += rotDiff * (1.0 - Math.exp(-15 * stepDt));

                const moveX = Math.sin(simRot);
                const moveZ = Math.cos(simRot);
                const step = serverPlayer.speed * stepDt;
                curX += moveX * step;
                curZ += moveZ * step;
              }
              compensatedServerX = curX;
              compensatedServerZ = curZ;
            }
          } else {
            // Extrapolate in current rotation direction
            const moveDist = serverPlayer.speed * totalTimeElapsed;
            compensatedServerX += Math.sin(serverPlayer.rotationY) * moveDist;
            compensatedServerZ += Math.cos(serverPlayer.rotationY) * moveDist;
          }
        }

        const dx = compensatedServerX - predictedPos.x;
        const dz = compensatedServerZ - predictedPos.z;
        const dist = Math.sqrt(dx * dx + dz * dz);
        
        const isPredicting = predictedMoveTarget !== null || predictedIsDashing || predictedTargetId !== null || predictedThrustTime > 0;
        const serverIsMoving = serverPlayer.actionState === 'moving';
        const serverIsDashing = serverPlayer.isDashing;

        // Check if client and server movement inputs are in sync (heading to the same spot)
        const moveTargetInSync = 
          (!predictedMoveTarget && !serverPlayer.moveTarget) ||
          (predictedMoveTarget && serverPlayer.moveTarget && 
           Math.abs(predictedMoveTarget.x - serverPlayer.moveTarget.x) < 0.2 && 
           Math.abs(predictedMoveTarget.z - serverPlayer.moveTarget.z) < 0.2);

        const targetInSync = 
          (!predictedTargetId && !serverPlayer.targetId) ||
          (predictedTargetId && serverPlayer.targetId === predictedTargetId);

        const inputInSync = moveTargetInSync && targetInSync;

        if (dist > 75) {
          // Hard snap for teleports, recalls, respawns
          predictedPos.x = serverPlayer.pos.x;
          predictedPos.z = serverPlayer.pos.z;
          predictedIsDashing = serverPlayer.isDashing;
          if (predictedIsDashing && serverPlayer.dashTarget) {
            predictedDashTarget = { ...serverPlayer.dashTarget };
            predictedDashTime = serverPlayer.dashTime;
          } else {
            predictedDashTarget = null;
            predictedDashTime = 0;
          }
          predictedTargetId = serverPlayer.targetId;
        } else if (predictedIsDashing || serverIsDashing) {
          // No blending at all during dashes (local or server) to prevent jitter/pullback
        } else if (inputInSync) {
          // Client and server movement inputs are in sync. Smoothly reconcile discrepancy.
          // Continuous, deadzone-free reconciliation blending to eliminate jitter/stops slide
          const isPlayerMoving = predictedActionState === 'moving';
          let blendFactor = 10.0; // Default fast blend when stopped

          if (isPlayerMoving) {
            if (dist < 4.0) {
              // Very small discrepancy while moving: do not reconcile at all to keep movement 100% smooth
              blendFactor = 0.0;
            } else if (dist < 15.0) {
              // Medium discrepancy: reconcile very gently to filter out high-frequency jitter
              blendFactor = 0.8;
            } else {
              // Large discrepancy: reconcile faster to catch up
              blendFactor = 3.0;
            }
          }

          if (blendFactor > 0) {
            const actualBlend = 1.0 - Math.exp(-blendFactor * dt);
            predictedPos.x += dx * actualBlend;
            predictedPos.z += dz * actualBlend;
          }
        } else {
          // Inputs are out of sync (e.g., during latency window after clicking a new spot).
          // Do not reconcile or pull the client back, letting prediction run cleanly!
        }

        // Sync targetId state with server
        if (serverPlayer.targetId !== predictedTargetId) {
          if (serverPlayer.targetId !== null) {
            predictedTargetId = serverPlayer.targetId;
          } else {
            // Clear prediction target if server is idle/stunned/dead
            if (serverPlayer.actionState === 'idle' || serverPlayer.isDead || serverPlayer.stunTime > 0) {
              predictedTargetId = null;
            }
          }
        }

        // Sync action state if we aren't overriding locally with movement
        if (!predictedMoveTarget && !predictedIsDashing && !predictedTargetId && predictedThrustTime <= 0) {
          predictedActionState = serverPlayer.actionState;
          if (predictedActionState === 'attacking' || predictedActionState === 'crit_attacking') {
            predictedRotationY = serverPlayer.rotationY;
          }
        }
      }
    }
  }

  // Local target tracking simulation
  if (predictedTargetId && latestState && !isDead && !isControlLocked) {
    const targetEnt = latestState.entities.find(e => e.id === predictedTargetId);
    if (!targetEnt || targetEnt.isDead) {
      predictedTargetId = null;
    } else {
      // Use smooth interpolated mesh position if available to avoid 30Hz staircasing
      const targetMesh = entityMeshes.get(predictedTargetId);
      const targetX = targetMesh ? targetMesh.position.x : targetEnt.pos.x;
      const targetZ = targetMesh ? targetMesh.position.z : targetEnt.pos.z;

      const dx = targetX - predictedPos.x;
      const dz = targetZ - predictedPos.z;
      const dist = Math.sqrt(dx * dx + dz * dz);
      
      const myRadius = ENTITY_STATS['player']?.radius || 4.2;
      const targetRadius = ENTITY_STATS[targetEnt.type]?.radius || 3.8;
      const myRange = (serverPlayer && serverPlayer.range) || 13.5;
      const effectiveRange = myRange + myRadius + targetRadius;
      
      // Do not start chasing if we are currently locked in an attack animation on the server
      const isAttackingOnServer = serverPlayer && (serverPlayer.actionState === 'attacking' || serverPlayer.actionState === 'crit_attacking');

      if (dist > effectiveRange && !isAttackingOnServer) {
        predictedMoveTarget = { x: targetX, y: 0, z: targetZ };
        predictedActionState = 'moving';
      } else if (dist <= effectiveRange) {
        // In range: stop moving and face target
        predictedMoveTarget = null;
        predictedActionState = 'attacking';
        predictedRotationY = Math.atan2(dx, dz);
      }
    }
  }

  // Local simulation step
  if (!isDead && !isControlLocked) {
    if (predictedThrustTime > 0) {
      predictedThrustTime -= dt;
      if (predictedThrustTime <= 0) {
        predictedActionState = 'idle';
      }
    } else if (predictedIsDashing && predictedDashTarget) {
      predictedDashTime -= dt;
      predictedRotationY += 25 * dt;
      const dx = predictedDashTarget.x - predictedPos.x;
      const dz = predictedDashTarget.z - predictedPos.z;
      const dist = Math.sqrt(dx * dx + dz * dz);
      const dashSpeed = 80;
      const step = dashSpeed * dt;

      if (dist <= step || predictedDashTime <= 0) {
        predictedPos.x = predictedDashTarget.x;
        predictedPos.z = predictedDashTarget.z;
        predictedIsDashing = false;
        predictedDashTarget = null;
      } else {
        predictedPos.x += (dx / dist) * step;
        predictedPos.z += (dz / dist) * step;
      }

      // Resolve collisions with towers and bases in client prediction during dash
      if (latestState) {
        for (const ent of latestState.entities) {
          if (ent.isDead || (ent.type !== 'tower' && ent.type !== 'base')) continue;
          const ex = ent.pos.x - predictedPos.x;
          const ez = ent.pos.z - predictedPos.z;
          const eDist = Math.sqrt(ex * ex + ez * ez);
          const otherRadius = ENTITY_STATS[ent.type]?.radius ?? 4.2;
          const minSpace = 4.2 + otherRadius + 1.0;
          if (eDist < minSpace) {
            const pushLen = eDist || 1;
            predictedPos.x = ent.pos.x - (ex / pushLen) * minSpace;
            predictedPos.z = ent.pos.z - (ez / pushLen) * minSpace;
          }
        }
      }

      // Restrict within the lane limits (prevent clipping into low grass hills starting at absX = 32.5)
      const limitX = 32.5 - 4.2 - 0.2;
      predictedPos.x = Math.max(-limitX, Math.min(limitX, predictedPos.x));

    } else if (predictedMoveTarget) {
      const dx = predictedMoveTarget.x - predictedPos.x;
      const dz = predictedMoveTarget.z - predictedPos.z;
      const dist = Math.sqrt(dx * dx + dz * dz);

      if (dist <= 1.0) {
        predictedPos.x = predictedMoveTarget.x;
        predictedPos.z = predictedMoveTarget.z;
        predictedMoveTarget = null;
        predictedActionState = 'idle';
      } else {
        const targetRotY = Math.atan2(dx, dz);
        let rotDiff = targetRotY - predictedRotationY;
        while (rotDiff < -Math.PI) rotDiff += Math.PI * 2;
        while (rotDiff > Math.PI) rotDiff -= Math.PI * 2;
        predictedRotationY += rotDiff * (1.0 - Math.exp(-15 * dt));

        const moveX = Math.sin(predictedRotationY);
        const moveZ = Math.cos(predictedRotationY);

        const step = predictedSpeed * dt;
        predictedPos.x += moveX * step;
        predictedPos.z += moveZ * step;
        predictedActionState = 'moving';
      }

      // Resolve collisions with towers and bases in client prediction during movement
      if (latestState) {
        for (const ent of latestState.entities) {
          if (ent.isDead || (ent.type !== 'tower' && ent.type !== 'base')) continue;
          const ex = ent.pos.x - predictedPos.x;
          const ez = ent.pos.z - predictedPos.z;
          const eDist = Math.sqrt(ex * ex + ez * ez);
          const otherRadius = ENTITY_STATS[ent.type]?.radius ?? 4.2;
          const minSpace = 4.2 + otherRadius + 1.0;
          if (eDist < minSpace) {
            const pushLen = eDist || 1;
            predictedPos.x = ent.pos.x - (ex / pushLen) * minSpace;
            predictedPos.z = ent.pos.z - (ez / pushLen) * minSpace;
          }
        }
      }

      // Restrict within the lane limits (prevent clipping into low grass hills starting at absX = 32.5)
      const limitX = 32.5 - 4.2 - 0.2;
      predictedPos.x = Math.max(-limitX, Math.min(limitX, predictedPos.x));
    }
  }

  // Process system messages queue
  while (gameMessagesQueue.length > 0) {
    const msg = gameMessagesQueue.shift();
    if (msg) showMessage(msg.text, msg.duration);
  }

  // Process screenshake intensity queue
  while (screenShakeQueue.length > 0) {
    const shake = screenShakeQueue.shift();
    if (shake) screenShakeIntensity = shake;
  }

  // --- Cursor Hover Targeting Highlight ---
  let isHoveringEnemy = false;
  hoveredEntId = null;
  if (latestState) {
    const myPlayerInfo = latestState.entities.find(e => e.id === myPlayerId || e.id === 'local-player');
    const myPlayerTeam = myPlayerInfo ? myPlayerInfo.team : 'blue';

    mouse.x = (mouseScreen.x / window.innerWidth) * 2 - 1;
    mouse.y = -(mouseScreen.y / window.innerHeight) * 2 + 1;
    raycaster.setFromCamera(mouse, camera);
    const entityNodes = Array.from(entityMeshes.values());
    const hoverIntersects = raycaster.intersectObjects(entityNodes, true);
    
    for (let i = 0; i < hoverIntersects.length; i++) {
      const obj = hoverIntersects[i].object;
      let parent: THREE.Object3D | null = obj;
      let entId: string | null = null;
      while (parent) {
        for (const [id, mesh] of entityMeshes.entries()) {
          if (mesh === parent) {
            entId = id;
            break;
          }
        }
        if (entId) break;
        parent = parent.parent;
      }
      
      if (entId) {
        const ent = latestState.entities.find(e => e.id === entId);
        if (ent && !ent.isDead) {
          hoveredEntId = entId;
          if (ent.team !== myPlayerTeam && ent.id !== myPlayerId) {
            isHoveringEnemy = true;
          }
          break;
        }
      }
    }
  }

  // Update reactive canvas cursor
  if (renderer && renderer.domElement) {
    if (isHoveringEnemy) {
      renderer.domElement.style.cursor = 'crosshair';
    } else if (hoveredEntId && hoveredEntId !== myPlayerId) {
      renderer.domElement.style.cursor = 'pointer';
    } else {
      renderer.domElement.style.cursor = 'default';
    }
  }

  // Handle client updates from latest received server state
  if (latestState) {
    // 1. Sync Entities (Create/Update/Remove)
    const serverEntityIds = new Set(latestState.entities.map(e => e.id));

    // Remove old meshes
    for (const [id, mesh] of entityMeshes.entries()) {
      if (!serverEntityIds.has(id)) {
        scene.remove(mesh);
        entityMeshes.delete(id);
        meshAnimRefs.delete(id);

        const hpBar = entityHpBars.get(id);
        if (hpBar) {
          hpBar.parentNode?.removeChild(hpBar);
          entityHpBars.delete(id);
        }

        const laser = towerLasers.get(id);
        if (laser) {
          scene.remove(laser);
          towerLasers.delete(id);
        }
      }
    }

    // Update client interpolation playhead
    updateClientRenderTime(dt);

    const interp = getInterpolatedSnapshot();

    // Pre-compute player team and bush position for Fog of War checks
    const myPlayerInfo = latestState.entities.find(e => e.id === myPlayerId || e.id === 'local-player');
    const myPlayerBushId = myPlayerInfo ? myPlayerInfo.insideBushId : null;
    const myPlayerTeam = myPlayerInfo ? myPlayerInfo.team : 'blue';

    let isTargetedByEnemyTower = false;

    // Create / Update active ones
    for (const ent of latestState.entities) {
      if (ent.isDead) {
        // If dead, remove its model and hp bar from scene immediately
        const mesh = entityMeshes.get(ent.id);
        if (mesh) {
          scene.remove(mesh);
          entityMeshes.delete(ent.id);
          meshAnimRefs.delete(ent.id);
        }
        const hpBar = entityHpBars.get(ent.id);
        if (hpBar) {
          hpBar.parentNode?.removeChild(hpBar);
          entityHpBars.delete(ent.id);
        }
        continue;
      }

      let mesh = entityMeshes.get(ent.id);
      if (!mesh) {
        mesh = createEntityMesh(ent);
        entityMeshes.set(ent.id, mesh);
        mesh.position.set(ent.pos.x, ent.pos.y, ent.pos.z);
        mesh.rotation.y = ent.rotationY;
      }

      // --- Snapshot Interpolation or Prediction ---
      if (ent.id === myPlayerId && !isOffline) {
        mesh.position.x = predictedPos.x;
        mesh.position.z = predictedPos.z;
      } else if (isOffline) {
        mesh.position.x = ent.pos.x;
        mesh.position.z = ent.pos.z;
      } else if (interp) {
        const prevEnt = interp.prev.state.entities.find(e => e.id === ent.id);
        const currEnt = interp.curr.state.entities.find(e => e.id === ent.id);

        if (prevEnt && currEnt && !currEnt.isDead) {
          // Compute interpolated position between two server snapshots
          const interpX = prevEnt.pos.x + (currEnt.pos.x - prevEnt.pos.x) * interp.t;
          const interpZ = prevEnt.pos.z + (currEnt.pos.z - prevEnt.pos.z) * interp.t;

          // Check for teleport/dash (large position jump) - snap instead
          const jumpDist = Math.sqrt(
            (currEnt.pos.x - prevEnt.pos.x) ** 2 + (currEnt.pos.z - prevEnt.pos.z) ** 2
          );
          if (jumpDist > 20) {
            // Snap to current position (teleport, respawn, dash)
            mesh.position.x = currEnt.pos.x;
            mesh.position.z = currEnt.pos.z;
          } else {
            mesh.position.x = interpX;
            mesh.position.z = interpZ;
          }
        } else {
          // New entity or no prev data - snap to current
          mesh.position.x = ent.pos.x;
          mesh.position.z = ent.pos.z;
        }
      } else {
        // Not enough snapshots yet, just snap
        mesh.position.x = ent.pos.x;
        mesh.position.z = ent.pos.z;
      }

      // Smooth rotation interpolation
      let targetRotY = (ent.id === myPlayerId && !isOffline) ? predictedRotationY : ent.rotationY;
      if (ent.id === myPlayerId && isFirstPersonMode) {
        targetRotY = fpYaw;
      }
      let rotDiff = targetRotY - mesh.rotation.y;
      while (rotDiff < -Math.PI) rotDiff += Math.PI * 2;
      while (rotDiff > Math.PI) rotDiff -= Math.PI * 2;
      mesh.rotation.y += rotDiff * (1.0 - Math.exp(-15 * dt));

      // Update Selection Rings, Holographic Outline, and Emissive Highlights (Targeting / Hovering)
      const selectionRing = mesh.getObjectByName('selectionRing') as THREE.Mesh;
      const myPlayer = latestState.entities.find(e => e.id === myPlayerId);

      const isTargeted = myPlayer?.targetId === ent.id;
      const isHovered = hoveredEntId === ent.id && ent.id !== myPlayerId;
      const isHighlighted = isTargeted || isHovered;
      const highlightColor = isTargeted ? 0xff3333 : (ent.team === 'blue' ? 0x2ecc71 : 0xe67e22);

      if (selectionRing) {
        if (isTargeted) {
          selectionRing.visible = true;
          if (selectionRing.material && !Array.isArray(selectionRing.material)) {
            (selectionRing.material as THREE.MeshBasicMaterial).color.setHex(0xff3333); // Red for target
            (selectionRing.material as THREE.MeshBasicMaterial).opacity = 0.8;
          }
        } else if (isHovered) {
          selectionRing.visible = true;
          if (selectionRing.material && !Array.isArray(selectionRing.material)) {
            (selectionRing.material as THREE.MeshBasicMaterial).color.setHex(highlightColor);
            (selectionRing.material as THREE.MeshBasicMaterial).opacity = 0.45;
          }
        } else {
          selectionRing.visible = false;
        }
      }

      // Update all component wireframe outlines
      mesh.traverse(child => {
        if (child.name === 'meshOutline') {
          child.visible = isHighlighted;
          const material = (child as any).material;
          if (isHighlighted && material && !Array.isArray(material)) {
            material.color.setHex(highlightColor);
            material.opacity = isTargeted ? 0.9 : 0.65;
          }
        }
      });

      // Smoothly blend emissive glows for hovered/targeted meshes
      mesh.traverse(child => {
        if (child instanceof THREE.Mesh && 
            child.name !== 'selectionRing' && 
            child.name !== 'hoverOutline' && 
            child.name !== 'meshOutline' && 
            child.name !== 'eCooldownRing' && 
            child.name !== 'clickHitbox' && 
            child.name !== 'rangeRing' &&
            child.name !== 'dashTrail' &&
            child.name !== 'slashVFX') {
          if (child.material && !Array.isArray(child.material)) {
            const mat = child.material as THREE.MeshStandardMaterial;
            if (mat.emissive) {
              if (child.userData.origEmissive === undefined) {
                child.userData.origEmissive = mat.emissive.getHex();
                child.userData.origEmissiveIntensity = mat.emissiveIntensity ?? 0;
              }
              if (isHighlighted) {
                mat.emissive.setHex(highlightColor);
                mat.emissiveIntensity = THREE.MathUtils.lerp(mat.emissiveIntensity, isTargeted ? 0.85 : 0.45, 15 * dt);
              } else {
                mat.emissive.setHex(child.userData.origEmissive);
                mat.emissiveIntensity = THREE.MathUtils.lerp(mat.emissiveIntensity, child.userData.origEmissiveIntensity, 15 * dt);
              }
            }
          }
        }
      });

      // Update E Cooldown Rings
      const eCooldownRing = mesh.getObjectByName('eCooldownRing') as THREE.Mesh;
      if (eCooldownRing) {
        if (myPlayer && myPlayer.championClass === 'windwalker' && myPlayer.dashedTargets && myPlayer.dashedTargets[ent.id] !== undefined) {
          const cd = myPlayer.dashedTargets[ent.id];
          if (cd > 0) {
            eCooldownRing.visible = true;
            
            // Track max CD to scale progress (0.0 to 1.0)
            if (!mesh.userData.maxECd || cd > mesh.userData.maxECd) {
              mesh.userData.maxECd = cd;
            }
            
            const progress = Math.max(0.01, Math.min(1.0, cd / mesh.userData.maxECd));
            const thetaLength = Math.PI * 2 * progress;
            
            // Recreate geometry for clock-wipe effect (starting at top -Math.PI/2)
            eCooldownRing.geometry.dispose();
            const rVal = (ent.type === 'player' || ent.type === 'bot') ? 4.2 : 3.8;
            eCooldownRing.geometry = new THREE.RingGeometry(rVal + 0.4, rVal + 0.8, 32, 1, -Math.PI / 2, thetaLength);
            
            // Fade out opacity as cooldown goes to 0
            if (eCooldownRing.material && !Array.isArray(eCooldownRing.material)) {
              (eCooldownRing.material as THREE.MeshBasicMaterial).opacity = 0.65 * progress;
            }
          } else {
            eCooldownRing.visible = false;
            mesh.userData.maxECd = 0;
          }
        } else {
          eCooldownRing.visible = false;
          mesh.userData.maxECd = 0;
        }
      }

      // Sync custom models animations (legs swinging, weapons)
      const refs = meshAnimRefs.get(ent.id);
      if (refs) {
        const actionStateToUse = (ent.id === myPlayerId && !isOffline) ? predictedActionState : ent.actionState;
        const speedToUse = (ent.id === myPlayerId && !isOffline) ? predictedSpeed : ent.speed;
        const isDashingToUse = (ent.id === myPlayerId && !isOffline) ? predictedIsDashing : ent.isDashing;

        // Damage Flash Logic
        if (refs.lastHp !== undefined && ent.hp < refs.lastHp) {
          refs.flashTimer = 0.15; // 150ms flash duration
        }
        refs.lastHp = ent.hp;
        if (refs.flashTimer !== undefined && refs.flashTimer > 0) {
          refs.flashTimer -= dt;
        }

        // Animate Dash Whirlwind Trail
        const dashTrail = mesh.getObjectByName('dashTrail') as THREE.Mesh;
        if (dashTrail && dashTrail.material && !Array.isArray(dashTrail.material)) {
          const mat = dashTrail.material as THREE.MeshBasicMaterial;
          if (isDashingToUse) {
            mat.opacity = THREE.MathUtils.lerp(mat.opacity, 0.45, 15 * dt);
            dashTrail.rotation.z += 12 * dt;
          } else {
            mat.opacity = THREE.MathUtils.lerp(mat.opacity, 0.0, 15 * dt);
          }
        }


        // Clean up slash VFX if not in basic attacking state
        if (actionStateToUse !== 'attacking') {
          const slashVFX = mesh.getObjectByName('slashVFX');
          if (slashVFX) {
            mesh.remove(slashVFX);
            if (slashVFX instanceof THREE.Mesh) {
              slashVFX.geometry.dispose();
              if (slashVFX.material && !Array.isArray(slashVFX.material)) {
                slashVFX.material.dispose();
              }
            }
          }
          refs.hasSlashVFX = false;
        }

        // Lerp arms to neutral position by default; moving state will override this
        const isCurrentlyMoving = actionStateToUse === 'moving' && !isDashingToUse;
        if (!isCurrentlyMoving) {
          if (refs.leftArm) refs.leftArm.rotation.x = THREE.MathUtils.lerp(refs.leftArm.rotation.x, 0, 15 * dt);
          if (refs.rightArm) refs.rightArm.rotation.x = THREE.MathUtils.lerp(refs.rightArm.rotation.x, 0, 15 * dt);
        }

        // Dash Spin animation
        if (isDashingToUse) {
          mesh.position.y = THREE.MathUtils.lerp(mesh.position.y, 0, 15 * dt);
          if (refs.leftLeg) refs.leftLeg.rotation.x = THREE.MathUtils.lerp(refs.leftLeg.rotation.x, 0, 15 * dt);
          if (refs.rightLeg) refs.rightLeg.rotation.x = THREE.MathUtils.lerp(refs.rightLeg.rotation.x, 0, 15 * dt);

          refs.attackPhase = 0; // reset attack

          if (refs.bodyGroup) {
            refs.bodyGroup.rotation.x = THREE.MathUtils.lerp(refs.bodyGroup.rotation.x, Math.PI / 8, 15 * dt); // lean slightly forward
            refs.bodyGroup.rotation.y = 0; // oriented flat with mesh spin
          }

          if (refs.weapon) {
            if (ent.type === 'player') {
              if (ent.championClass === 'windwalker') {
                // Katana pointed forward like a swift linear dash/thrust
                refs.weapon.rotation.x = THREE.MathUtils.lerp(refs.weapon.rotation.x, Math.PI / 2, 20 * dt);
                refs.weapon.rotation.z = THREE.MathUtils.lerp(refs.weapon.rotation.z, 0, 20 * dt);
              } else {
                // Extend the sword out horizontally
                refs.weapon.rotation.x = THREE.MathUtils.lerp(refs.weapon.rotation.x, Math.PI * 0.5, 20 * dt);
                refs.weapon.rotation.z = THREE.MathUtils.lerp(refs.weapon.rotation.z, -Math.PI * 0.25, 20 * dt);
              }
            } else {
              refs.weapon.rotation.x = THREE.MathUtils.lerp(refs.weapon.rotation.x, 0, 20 * dt);
            }
            if (refs.defaultWeaponPos) {
              refs.weapon.position.lerp(refs.defaultWeaponPos, 15 * dt);
            }
          }
        }
        // Movement animation
        else if (actionStateToUse === 'moving') {
          refs.walkPhase = (refs.walkPhase || 0) + dt * speedToUse * 0.15;
          const walkCycle = refs.walkPhase;

          mesh.position.y = Math.abs(Math.sin(walkCycle)) * 0.5;
          if (refs.leftLeg) refs.leftLeg.rotation.x = Math.sin(walkCycle) * 0.6;
          if (refs.rightLeg) refs.rightLeg.rotation.x = Math.sin(walkCycle + Math.PI) * 0.6;
          
          if (refs.leftArm) refs.leftArm.rotation.x = Math.sin(walkCycle + Math.PI) * 0.6;
          if (refs.rightArm) refs.rightArm.rotation.x = Math.sin(walkCycle) * 0.2;
          
          refs.attackPhase = 0; // reset attack
          
          if (refs.bodyGroup) {
            refs.bodyGroup.rotation.x = THREE.MathUtils.lerp(refs.bodyGroup.rotation.x, 0.22, 10 * dt); // Hunch/lean forward slightly while running
            refs.bodyGroup.rotation.y = THREE.MathUtils.lerp(refs.bodyGroup.rotation.y, 0, 15 * dt);
            refs.bodyGroup.position.set(0, 0, 0); // Reset ultimate offsets
          }

          if (refs.weapon) {
            if (ent.type === 'player') {
              refs.weapon.rotation.x = THREE.MathUtils.lerp(refs.weapon.rotation.x, Math.PI * 0.8, 10 * dt);
              refs.weapon.rotation.z = THREE.MathUtils.lerp(refs.weapon.rotation.z, Math.PI * 0.05, 10 * dt);
            } else {
              refs.weapon.rotation.x = THREE.MathUtils.lerp(refs.weapon.rotation.x, Math.PI / 3, 10 * dt);
            }
            if (refs.defaultWeaponPos) {
              refs.weapon.position.lerp(refs.defaultWeaponPos, 15 * dt);
            }
          }
        } 
        // Attack animations
        else if (actionStateToUse === 'attacking' || actionStateToUse === 'crit_attacking') {
          mesh.position.y = THREE.MathUtils.lerp(mesh.position.y, 0, 15 * dt);
          if (refs.leftLeg) refs.leftLeg.rotation.x = THREE.MathUtils.lerp(refs.leftLeg.rotation.x, 0, 15 * dt);
          if (refs.rightLeg) refs.rightLeg.rotation.x = THREE.MathUtils.lerp(refs.rightLeg.rotation.x, 0, 15 * dt);

          refs.attackPhase = (refs.attackPhase || 0) + dt * 4.0; // Fast swing speed
          let swing = Math.min(refs.attackPhase, 1.0);

          const isMeleePlayer = (ent.type === 'player' || ent.type === 'bot') && ent.championClass !== 'ranger';

          // Handle custom sword slash VFX for basic attacks (Windwalker & Knight)
          if (isMeleePlayer && actionStateToUse === 'attacking') {
            let slashVFX = mesh.getObjectByName('slashVFX') as THREE.Mesh;
            if (!slashVFX && swing < 0.4 && !refs.hasSlashVFX) {
              refs.hasSlashVFX = true;
              
              const isWindwalker = ent.championClass === 'windwalker';
              const colorToUse = isWindwalker ? 0x00f2fe : 0xf1c40f;
              
              // Create crescent slash ring geometry (wider radius 4.0 -> 11.5 for better visibility)
              const ringGeo = new THREE.RingGeometry(4.0, 11.5, 16, 1, -Math.PI * 0.4, Math.PI * 0.8);
              const ringMat = new THREE.MeshBasicMaterial({
                color: colorToUse,
                transparent: true,
                opacity: 0.95,
                side: THREE.DoubleSide,
                blending: THREE.AdditiveBlending
              });
              slashVFX = new THREE.Mesh(ringGeo, ringMat);
              slashVFX.name = 'slashVFX';
              
              // Position it slightly in front of the model at weapon/chest height
              slashVFX.position.set(0, 5.0, 3.5);
              
              // Rotate to lay flat horizontally, angled slightly diagonal
              slashVFX.rotation.x = -Math.PI / 2 + 0.15; // slightly tilted diagonal swing
              slashVFX.rotation.y = 0.1;
              slashVFX.rotation.z = -Math.PI * 0.35; // Start rotation angle
              
              mesh.add(slashVFX);
            }
            
            if (slashVFX) {
              // Animate slash swing
              const startRotZ = -Math.PI * 0.35;
              const endRotZ = Math.PI * 0.5;
              
              // Map swing progression (0.0 to 1.0) into the slash animation
              slashVFX.rotation.z = THREE.MathUtils.lerp(startRotZ, endRotZ, swing);
              
              // Fade out and scale outward
              if (slashVFX.material && !Array.isArray(slashVFX.material)) {
                slashVFX.material.opacity = 0.95 * (1.0 - swing);
              }
              const scale = 1.0 + swing * 0.45; // slightly larger expansion
              slashVFX.scale.set(scale, scale, 1.0);
              
              // Remove and dispose once finished
              if (swing >= 1.0) {
                mesh.remove(slashVFX);
                slashVFX.geometry.dispose();
                if (!Array.isArray(slashVFX.material)) {
                  slashVFX.material.dispose();
                }
              }
            }
          }

          if (actionStateToUse === 'crit_attacking') {
            const isWindwalker = (ent.type === 'player' || ent.type === 'bot') && ent.championClass === 'windwalker';
            const isLastBreath = isWindwalker && ent.pos.y >= 10;

            if (isLastBreath) {
              // Skyward Slash / Last Breath ultimate rapid visual slicing effect
              const t = performance.now() * 0.001;
              if (refs.bodyGroup) {
                // Rapid vibrating body movement to simulate high-speed slashing action
                refs.bodyGroup.position.x = Math.sin(t * 60) * 1.5;
                refs.bodyGroup.position.y = Math.cos(t * 50) * 1.0;
                refs.bodyGroup.rotation.y = Math.sin(t * 40) * 0.6;
                refs.bodyGroup.rotation.x = Math.cos(t * 40) * 0.2;
              }
              if (refs.weapon) {
                // Rapidly swing weapon in slashing loops
                refs.weapon.rotation.x = Math.sin(t * 70) * Math.PI * 0.7;
                refs.weapon.rotation.z = Math.cos(t * 70) * Math.PI * 0.7;
                refs.weapon.rotation.y = Math.sin(t * 50) * Math.PI * 0.3;
                if (refs.defaultWeaponPos) {
                  refs.weapon.position.set(
                    refs.defaultWeaponPos.x + Math.sin(t * 80) * 2,
                    refs.defaultWeaponPos.y + Math.cos(t * 80) * 2,
                    refs.defaultWeaponPos.z + Math.sin(t * 60) * 2
                  );
                }
              }

              // Spawn glowing visual cuts around the target every 120ms
              const nowTime = performance.now();
              if (!refs.lastSlashTime || nowTime - refs.lastSlashTime > 120) {
                refs.lastSlashTime = nowTime;
                const targetId = ent.targetId;
                const targetMesh = targetId ? entityMeshes.get(targetId) : null;
                if (targetMesh) {
                  const slashGeo = new THREE.BoxGeometry(0.3, 0.3, 12);
                  const slashMat = new THREE.MeshBasicMaterial({
                    color: 0x00f2fe,
                    transparent: true,
                    opacity: 0.9,
                    blending: THREE.AdditiveBlending
                  });
                  const slashMesh = new THREE.Mesh(slashGeo, slashMat);
                  
                  const offsetX = (Math.random() - 0.5) * 8;
                  const offsetY = 4.0 + (Math.random() - 0.5) * 8;
                  const offsetZ = (Math.random() - 0.5) * 8;
                  
                  slashMesh.position.set(
                    targetMesh.position.x + offsetX,
                    targetMesh.position.y + offsetY,
                    targetMesh.position.z + offsetZ
                  );
                  
                  slashMesh.rotation.set(
                    (Math.random() - 0.5) * Math.PI * 2,
                    (Math.random() - 0.5) * Math.PI * 2,
                    (Math.random() - 0.5) * Math.PI * 2
                  );
                  
                  scene.add(slashMesh);
                  tempSlashes.push({
                    mesh: slashMesh,
                    createdAt: nowTime,
                    duration: 180
                  });
                }
              }
            } else {
              // Standard Spin Attack (360 degrees) for basic crit
              if (refs.bodyGroup) {
                let spinEase = 1 - Math.pow(1 - swing, 3); // ease out cubic
                refs.bodyGroup.rotation.y = spinEase * Math.PI * 2;
                refs.bodyGroup.rotation.x = THREE.MathUtils.lerp(refs.bodyGroup.rotation.x, 0, 15 * dt);
                refs.bodyGroup.position.set(0, 0, 0); // Make sure body group position is reset
              }
              if (refs.weapon) {
                if (ent.type === 'player' || ent.type === 'bot') {
                  refs.weapon.rotation.x = THREE.MathUtils.lerp(refs.weapon.rotation.x, Math.PI * 0.5, 15 * dt);
                } else {
                  refs.weapon.rotation.x = THREE.MathUtils.lerp(refs.weapon.rotation.x, 0, 15 * dt);
                }
                refs.weapon.rotation.y = THREE.MathUtils.lerp(refs.weapon.rotation.y, 0, 15 * dt);
                refs.weapon.rotation.z = THREE.MathUtils.lerp(refs.weapon.rotation.z, 0, 15 * dt);
                if (refs.defaultWeaponPos) {
                  refs.weapon.position.lerp(refs.defaultWeaponPos, 15 * dt);
                }
              }
            }
          } else {
            // Normal Bonk: Body leans forward into the strike
            if (refs.bodyGroup) {
              let leanEase = Math.sin(swing * Math.PI); // 0 -> 1 -> 0
              refs.bodyGroup.rotation.x = leanEase * (Math.PI / 6); // Lean forward 30 deg
              refs.bodyGroup.rotation.y = 0;
              refs.bodyGroup.position.set(0, 0, 0); // Reset ultimate offsets
            }
            if (refs.weapon) {
              let strikeEase = Math.sin(Math.min(swing * 2.0, 1.0) * Math.PI / 2); // Strike fast, hold
              if (ent.type === 'player' || ent.type === 'bot') {
                if (ent.championClass === 'windwalker') {
                  // Windwalker diagonal swift katana slash
                  const startAngleX = Math.PI * 0.8;
                  const strikeAngleX = -Math.PI * 0.15;
                  refs.weapon.rotation.x = THREE.MathUtils.lerp(startAngleX, strikeAngleX, strikeEase);
                  refs.weapon.rotation.z = THREE.MathUtils.lerp(Math.PI * 0.05, -Math.PI * 0.45, strikeEase);
                } else {
                  const startAngle = Math.PI * 0.8;
                  const strikeAngle = -Math.PI * 0.25;
                  refs.weapon.rotation.x = THREE.MathUtils.lerp(startAngle, strikeAngle, strikeEase);
                }
              } else {
                const startAngle = Math.PI / 3;
                const strikeAngle = -Math.PI / 6;
                refs.weapon.rotation.x = THREE.MathUtils.lerp(startAngle, strikeAngle, strikeEase);
              }
              if (refs.defaultWeaponPos) {
                // Move sword forward to physically touch/slash the target, then pull back!
                const forwardPush = Math.sin(swing * Math.PI) * 5.0; // Reach forward up to 5.0 units
                const targetPos = refs.defaultWeaponPos.clone();
                targetPos.z -= forwardPush; // Negative Z is forward for entity models
                targetPos.x -= forwardPush * 0.2; // Slide slightly along swing arc
                refs.weapon.position.copy(targetPos);
              }
            }
          }
        }
        // Thrust animation (Steel Tempest Q)
        else if (actionStateToUse === 'thrusting') {
          mesh.position.y = THREE.MathUtils.lerp(mesh.position.y, 0, 15 * dt);
          if (refs.leftLeg) refs.leftLeg.rotation.x = THREE.MathUtils.lerp(refs.leftLeg.rotation.x, 0, 15 * dt);
          if (refs.rightLeg) refs.rightLeg.rotation.x = THREE.MathUtils.lerp(refs.rightLeg.rotation.x, 0, 15 * dt);

          refs.attackPhase = (refs.attackPhase || 0) + dt * 6.0; // Very fast thrust speed
          let thrustProgress = Math.min(refs.attackPhase, 1.0);
          let thrustScale = Math.sin(thrustProgress * Math.PI); // 0 -> 1 -> 0

          if (refs.bodyGroup) {
            refs.bodyGroup.rotation.x = THREE.MathUtils.lerp(refs.bodyGroup.rotation.x, thrustScale * (Math.PI / 4.5), 25 * dt);
            refs.bodyGroup.rotation.y = THREE.MathUtils.lerp(refs.bodyGroup.rotation.y, 0, 25 * dt);
            refs.bodyGroup.position.set(0, 0, 0); // Reset ultimate offsets
          }

          if (refs.weapon) {
            refs.weapon.rotation.x = THREE.MathUtils.lerp(refs.weapon.rotation.x, Math.PI / 2, 25 * dt);
            refs.weapon.rotation.z = THREE.MathUtils.lerp(refs.weapon.rotation.z, 0, 25 * dt);

            if (refs.defaultWeaponPos) {
              const targetZ = refs.defaultWeaponPos.z - (thrustScale * 10.0);
              refs.weapon.position.z = THREE.MathUtils.lerp(refs.weapon.position.z, targetZ, 25 * dt);
              refs.weapon.position.x = THREE.MathUtils.lerp(refs.weapon.position.x, refs.defaultWeaponPos.x, 25 * dt);
              refs.weapon.position.y = THREE.MathUtils.lerp(refs.weapon.position.y, refs.defaultWeaponPos.y, 25 * dt);
            }
          }
        }
        // Idle animation
        else {
          mesh.position.y = THREE.MathUtils.lerp(mesh.position.y, 0, 15 * dt);
          if (refs.leftLeg) refs.leftLeg.rotation.x = THREE.MathUtils.lerp(refs.leftLeg.rotation.x, 0, 15 * dt);
          if (refs.rightLeg) refs.rightLeg.rotation.x = THREE.MathUtils.lerp(refs.rightLeg.rotation.x, 0, 15 * dt);
          
          refs.attackPhase = 0; // reset attack

          if (refs.bodyGroup) {
            refs.bodyGroup.rotation.x = THREE.MathUtils.lerp(refs.bodyGroup.rotation.x, 0, 15 * dt);
            refs.bodyGroup.rotation.y = THREE.MathUtils.lerp(refs.bodyGroup.rotation.y, 0, 15 * dt);
            refs.bodyGroup.position.set(0, 0, 0); // Reset ultimate offsets
          }

          if (refs.weapon) {
            if (ent.type === 'player') {
              refs.weapon.rotation.x = THREE.MathUtils.lerp(refs.weapon.rotation.x, Math.PI * 0.8, 10 * dt);
              refs.weapon.rotation.z = THREE.MathUtils.lerp(refs.weapon.rotation.z, Math.PI * 0.05, 10 * dt);
            } else {
              refs.weapon.rotation.x = THREE.MathUtils.lerp(refs.weapon.rotation.x, Math.PI / 3, 10 * dt);
            }
            if (refs.defaultWeaponPos) {
              refs.weapon.position.lerp(refs.defaultWeaponPos, 15 * dt);
            }
          }
        }

        // Apply vertical position (elevation height) from server state, smoothly interpolated to prevent 30Hz staircasing
        if (ent.pos.y > 0) {
          mesh.position.y = THREE.MathUtils.lerp(mesh.position.y, ent.pos.y, 25 * dt);
        } else {
          if (!isDashingToUse && actionStateToUse !== 'attacking' && actionStateToUse !== 'crit_attacking' && actionStateToUse !== 'thrusting' && actionStateToUse !== 'moving') {
            mesh.position.y = THREE.MathUtils.lerp(mesh.position.y, 0, 25 * dt);
          }
        }

        // Windwall visual pulsation
        if (ent.type === 'windwall') {
          const pulse = 1.02 + Math.sin(Date.now() * 0.02) * 0.015;
          const pulseY = 1.02 + Math.cos(Date.now() * 0.02) * 0.015;
          for (let i = 0; i < 5; i++) {
            const wire = mesh.getObjectByName(`windwallWire_${i}`);
            if (wire) {
              wire.scale.set(pulse, pulseY, pulse);
            }
          }
        }

        // --- Orbiting Cyclone/Wind VFX for Windwalker at Q stacks === 2 ---
        if (ent.championClass === 'windwalker' && ent.windwalkerQStacks === 2 && !ent.isDead) {
          let swirl = mesh.getObjectByName('tempestSwirl');
          if (!swirl) {
            swirl = new THREE.Group();
            swirl.name = 'tempestSwirl';
            
            const radius = (ent.type === 'player' || ent.type === 'bot') ? 4.2 : 3.8;
            
            const windGeo1 = new THREE.CylinderGeometry(radius * 1.2, radius * 1.4, 4.5, 8, 2, true);
            const windMat1 = new THREE.MeshBasicMaterial({
              color: 0x00ffff,
              wireframe: true,
              transparent: true,
              opacity: 0.25,
              side: THREE.DoubleSide
            });
            const cyl1 = new THREE.Mesh(windGeo1, windMat1);
            cyl1.position.y = 3.0;
            cyl1.name = 'cyl1';
            swirl.add(cyl1);

            const windGeo2 = new THREE.CylinderGeometry(radius * 1.4, radius * 1.2, 3.5, 8, 2, true);
            const windMat2 = new THREE.MeshBasicMaterial({
              color: 0x00f2fe,
              wireframe: true,
              transparent: true,
              opacity: 0.2,
              side: THREE.DoubleSide
            });
            const cyl2 = new THREE.Mesh(windGeo2, windMat2);
            cyl2.position.y = 3.0;
            cyl2.name = 'cyl2';
            swirl.add(cyl2);
            
            mesh.add(swirl);
          }
          
          // Animate rotation & bobbing
          const cyl1 = swirl.getObjectByName('cyl1') as THREE.Mesh;
          const cyl2 = swirl.getObjectByName('cyl2') as THREE.Mesh;
          if (cyl1) {
            cyl1.rotation.y += 4 * dt;
            cyl1.position.y = 3.0 + Math.sin(Date.now() * 0.005) * 0.25;
          }
          if (cyl2) {
            cyl2.rotation.y -= 6 * dt;
            cyl2.position.y = 3.0 - Math.sin(Date.now() * 0.005) * 0.25;
          }
        } else {
          const swirl = mesh.getObjectByName('tempestSwirl');
          if (swirl) {
            mesh.remove(swirl);
            swirl.traverse(child => {
              if (child instanceof THREE.Mesh) {
                child.geometry.dispose();
                if (Array.isArray(child.material)) {
                  child.material.forEach(m => m.dispose());
                } else {
                  child.material.dispose();
                }
              }
            });
          }
        }
      }

      // Emissive Effects & Opacity/Transparency for Bush Hiding
      mesh.traverse(child => {
        if (child instanceof THREE.Mesh && child.material) {
          // Skip helper meshes like selection rings, click hitboxes, range rings, or special VFX like dash trails
          if (child.name === 'selectionRing' || child.name === 'dashTrail' || child.name === 'clickHitbox' || child.name === 'rangeRing') {
            return;
          }

          // Clone material on-demand if shared to prevent map-wide elements from changing
          if (!child.userData.materialCloned) {
            if (Array.isArray(child.material)) {
              child.material = child.material.map(m => m.clone());
            } else {
              child.material = child.material.clone();
            }
            child.userData.materialCloned = true;
          }

          // Emissive handling for MeshStandardMaterial
          if ('emissive' in child.material) {
            const mat = child.material as THREE.MeshStandardMaterial;
            if (refs && refs.flashTimer !== undefined && refs.flashTimer > 0) {
              mat.emissive.setHex(0xffffff); // White flash on damage
              mat.emissiveIntensity = 0.8;
            } else if (ent.isInvincible) {
              mat.emissive.setHex(0xff0000);
              mat.emissiveIntensity = 0.8;
            } else if (ent.stunTime > 0) {
              mat.emissive.setHex(0x0000ff);
              mat.emissiveIntensity = 0.6;
            } else if (ent.slowTime > 0) {
              mat.emissive.setHex(0x00a8f3); // Ice blue/cyan for slow
              mat.emissiveIntensity = 0.5;
            } else {
              mat.emissive.setHex(0x000000);
              mat.emissiveIntensity = 0;
            }
          }

          // Opacity handling for bush hiding
          if (ent.type !== 'windwall') {
            if (Array.isArray(child.material)) {
              child.material.forEach(m => {
                if (ent.insideBushId !== null) {
                  m.transparent = true;
                  m.opacity = 0.5;
                } else {
                  m.transparent = false;
                  m.opacity = 1.0;
                }
              });
            } else {
              const m = child.material;
              if (ent.insideBushId !== null) {
                m.transparent = true;
                m.opacity = 0.5;
              } else {
                m.transparent = false;
                m.opacity = 1.0;
              }
            }
          }
        }
      });

      // Fog of War / Bush visibility check
      const isFriendly = ent.team === myPlayerTeam || ent.id === myPlayerId;
      const canSee = isFriendly ||
                     ent.insideBushId === null ||
                     (myPlayerBushId !== null && ent.insideBushId === myPlayerBushId) ||
                     ent.revealedTimer > 0;

      let hpBar = entityHpBars.get(ent.id);
      if (!hpBar && ent.type !== 'windwall') {
        hpBar = createHealthBarDOM(ent);
        entityHpBars.set(ent.id, hpBar);
      }

      if (canSee) {
        if (ent.id === myPlayerId && isFirstPersonMode) {
          mesh.visible = false;
          if (hpBar) hpBar.style.display = 'none';
        } else {
          mesh.visible = true;
          if (hpBar) updateHealthBarDOM(ent, mesh, hpBar);
        }
      } else {
        mesh.visible = false;
        if (hpBar) hpBar.style.display = 'none';
      }

      // Tower target laser update
      if (ent.type === 'tower' && ent.targetId && !ent.isDead) {
        const towerTarget = latestState.entities.find(e => e.id === ent.targetId);
        const targetMesh = entityMeshes.get(ent.targetId);
        
        if (towerTarget && targetMesh && !towerTarget.isDead && (towerTarget.type === 'player' || towerTarget.type === 'bot')) {
          let laser = towerLasers.get(ent.id);
          const isEnemyTower = ent.team !== myPlayerTeam;
          const laserColor = isEnemyTower ? 0xff2a2a : 0x2a9dff;

          if (!laser) {
            const laserGeo = new THREE.CylinderGeometry(0.2, 0.2, 1, 6);
            const laserMat = new THREE.MeshBasicMaterial({
              color: laserColor,
              transparent: true,
              opacity: 0.6,
              depthWrite: false
            });
            laser = new THREE.Mesh(laserGeo, laserMat);
            scene.add(laser);
            towerLasers.set(ent.id, laser);
          } else {
            (laser.material as THREE.MeshBasicMaterial).color.setHex(laserColor);
          }

          // Calculate world positions
          const p1 = new THREE.Vector3();
          mesh.getWorldPosition(p1);
          p1.y = 20.0; // Crystal height on top of tower

          const p2 = new THREE.Vector3();
          targetMesh.getWorldPosition(p2);
          p2.y = 3.5; // Champion chest height

          const dist = p1.distanceTo(p2);
          const mid = new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5);

          laser.position.copy(mid);
          laser.scale.set(1, dist, 1);

          const dir = new THREE.Vector3().subVectors(p2, p1).normalize();
          const alignAxis = new THREE.Vector3(0, 1, 0);
          const quaternion = new THREE.Quaternion().setFromUnitVectors(alignAxis, dir);
          laser.quaternion.copy(quaternion);
          laser.visible = true;

          // If targeting local player, trigger warning effect!
          if (ent.targetId === myPlayerId && isEnemyTower) {
            isTargetedByEnemyTower = true;
            const pulse = 0.5 + Math.sin(Date.now() * 0.015) * 0.3;
            (laser.material as THREE.MeshBasicMaterial).opacity = pulse;
            (laser.material as THREE.MeshBasicMaterial).color.setHex(0xff0000);
          } else if (ent.targetId === myPlayerId) {
            (laser.material as THREE.MeshBasicMaterial).opacity = 0.4;
          } else {
            (laser.material as THREE.MeshBasicMaterial).opacity = 0.45;
          }
        } else {
          const laser = towerLasers.get(ent.id);
          if (laser) laser.visible = false;
        }
      } else {
        const laser = towerLasers.get(ent.id);
        if (laser) laser.visible = false;
      }
    }

    const warningEl = document.getElementById('turret-warning');
    if (warningEl) {
      warningEl.style.display = isTargetedByEnemyTower ? 'block' : 'none';
      if (isTargetedByEnemyTower) {
        warningEl.style.opacity = (0.6 + Math.sin(Date.now() * 0.015) * 0.4).toString();
      }
    }

    // 2. Sync Projectiles (Create/Update/Remove)
    const serverProjIds = new Set(latestState.projectiles.map(p => p.id));
    for (const [id, mesh] of projectileMeshes.entries()) {
      if (!serverProjIds.has(id)) {
        scene.remove(mesh);
        projectileMeshes.delete(id);
      }
    }

    for (const p of latestState.projectiles) {
      let mesh = projectileMeshes.get(p.id);
      if (!mesh) {
        let pGeo: THREE.BufferGeometry = geos.projectile;
        let pMat = mats.projectile;
        if (p.projType === 'tornado') {
          const tornadoGroup = new THREE.Group();
          const boxCount = 5;
          const windMat = new THREE.MeshBasicMaterial({
            color: 0x00f2fe,
            wireframe: true,
            transparent: true,
            opacity: 0.35,
            side: THREE.DoubleSide
          });
          const solidMat = new THREE.MeshStandardMaterial({
            color: 0xeef2f3,
            emissive: 0x00a8f3,
            emissiveIntensity: 0.7,
            transparent: true,
            opacity: 0.55
          });

          for (let j = 0; j < boxCount; j++) {
            const size = 1.6 + j * 1.5; // grows from 1.6 to 7.6
            const boxGeo = new THREE.BoxGeometry(size, 1.8, size);
            
            // Outer wireframe box
            const outerBox = new THREE.Mesh(boxGeo, windMat);
            outerBox.position.y = j * 1.8;
            outerBox.name = `outer_${j}`;
            tornadoGroup.add(outerBox);

            // Inner solid box
            const innerBox = new THREE.Mesh(boxGeo, solidMat);
            innerBox.position.y = j * 1.8;
            innerBox.name = `inner_${j}`;
            tornadoGroup.add(innerBox);
          }
          mesh = tornadoGroup;
        } else {
          if (p.projType === 'volley') {
            pGeo = geos.iceVolley;
            pMat = mats.ice;
          } else if (p.projType === 'ult') {
            pGeo = geos.iceUlt;
            pMat = mats.ice;
          } else if (p.sourceType === 'bot') {
            pMat = mats.ice;
          }
          mesh = new THREE.Mesh(pGeo, pMat);
        }

        mesh.position.set(p.pos.x, p.pos.y, p.pos.z);
        mesh.userData.targetPos = mesh.position.clone();
        projectileMeshes.set(p.id, mesh);
        scene.add(mesh);
      } else {
        if (!mesh.userData.targetPos) {
          mesh.userData.targetPos = new THREE.Vector3(p.pos.x, p.pos.y, p.pos.z);
        } else {
          (mesh.userData.targetPos as THREE.Vector3).set(p.pos.x, p.pos.y, p.pos.z);
        }
      }

      // Smooth interpolation for projectiles
      const targetPos = mesh.userData.targetPos as THREE.Vector3;
      mesh.position.lerp(targetPos, dt * 25);

      if (p.projType === 'tornado') {
        // Rotate the individual outer/inner boxes of the voxel tornado in opposite directions
        mesh.children.forEach(child => {
          if (child.name.startsWith('outer')) {
            const index = parseInt(child.name.split('_')[1]);
            child.rotation.y += dt * (10 + index * 3);
          } else if (child.name.startsWith('inner')) {
            const index = parseInt(child.name.split('_')[1]);
            child.rotation.y -= dt * (6 + index * 2);
          }
        });
        mesh.rotation.y += dt * 3;
      } else if (p.projType === 'ult') {
        if (p.dirX !== undefined && p.dirZ !== undefined) {
          mesh.rotation.x = Math.PI / 2;
          mesh.rotation.z = Math.atan2(p.dirX, p.dirZ);
        } else {
          const target = latestState.entities.find(e => e.id === p.targetId);
          if (target) {
            const dx = target.pos.x - mesh.position.x;
            const dz = target.pos.z - mesh.position.z;
            mesh.rotation.x = Math.PI / 2;
            mesh.rotation.z = Math.atan2(dx, dz);
          }
        }
      }
    }

    // 3. Sync Particles (Create/Update/Remove)
    const serverParticleIds = new Set(latestState.particles.map(pt => pt.id));
    for (const [id, mesh] of particleMeshes.entries()) {
      if (!serverParticleIds.has(id)) {
        scene.remove(mesh);
        particleMeshes.delete(id);
      }
    }

    for (const pt of latestState.particles) {
      let mesh = particleMeshes.get(pt.id);
      if (!mesh) {
        if (pt.isGroundPing) {
          const group = new THREE.Group();
          group.position.set(pt.pos.x, 0.1, pt.pos.z);

          // A flat triangle pointing along Z axis (lying flat)
          const arrowGeo = new THREE.ConeGeometry(0.6, 1.6, 3);
          arrowGeo.rotateX(Math.PI / 2);

          const arrowMat = new THREE.MeshBasicMaterial({
            color: pt.color,
            transparent: true,
            opacity: 0.8,
            depthWrite: false
          });

          const meshes: THREE.Mesh[] = [];
          for (let j = 0; j < 4; j++) {
            const m = new THREE.Mesh(arrowGeo, arrowMat);
            group.add(m);
            meshes.push(m);
          }

          group.userData = { meshes, isGroundPing: true, materials: [arrowMat] };
          mesh = group;
        } else if ((pt as any).isRing) {
          // A flat, glowing ring particle lying flat on the ground that expands
          const ringGeo = new THREE.RingGeometry(pt.scale - 1.5, pt.scale, 32);
          ringGeo.rotateX(-Math.PI / 2); // Lay flat
          const ringMat = new THREE.MeshBasicMaterial({
            color: pt.color,
            transparent: true,
            opacity: 0.9,
            side: THREE.DoubleSide,
            blending: THREE.AdditiveBlending
          });
          mesh = new THREE.Mesh(ringGeo, ringMat);
          mesh.position.set(pt.pos.x, pt.pos.y, pt.pos.z);
          mesh.userData = { materials: [ringMat], isRing: true, maxScale: pt.scale };
        } else {
          // Neutral voxel-themed particle spark (3D Cube)
          const geo = new THREE.BoxGeometry(0.8, 0.8, 0.8);
          const mat = new THREE.MeshBasicMaterial({
            color: pt.color,
            transparent: true,
            opacity: 0.8
          });
          mesh = new THREE.Mesh(geo, mat);
          mesh.position.set(pt.pos.x, pt.pos.y, pt.pos.z);
          mesh.userData = { materials: [mat] };
        }

        particleMeshes.set(pt.id, mesh);
        scene.add(mesh);
      }

      // Update scale, opacity, and inward collapse if it is ground ping
      if (mesh.userData && mesh.userData.isGroundPing) {
        const dist = 0.4 + pt.life * 1.4; // Collapses from 1.8 down to 0.4
        const meshes = mesh.userData.meshes as THREE.Mesh[];
        for (let j = 0; j < 4; j++) {
          const angle = (j * Math.PI) / 2;
          meshes[j].position.set(Math.sin(angle) * dist, 0, Math.cos(angle) * dist);
          meshes[j].rotation.y = angle + Math.PI; // Point inwards
        }
      }
      
      const materials = mesh.userData.materials as THREE.Material[];
      if (materials) {
        const opacityVal = pt.isGroundPing ? Math.min(1.0, pt.life * 1.5) : pt.life * 0.75;
        for (let j = 0; j < materials.length; j++) {
          materials[j].opacity = opacityVal;
        }
      }


      if (mesh.userData && mesh.userData.isRing) {
        // Expand ring from 0 to its full size as life decays from 1.0 to 0.0
        const scaleVal = 1.0 - pt.life;
        mesh.scale.set(scaleVal, scaleVal, scaleVal);
      } else {
        const s = pt.scale * (1.0 + (1.0 - pt.life) * ((mesh.userData && mesh.userData.isGroundPing) ? 1.5 : 2.0));
        mesh.scale.set(s, s, s);
      }
    }

    // 4. Sync Floating Texts (Create/Update/Remove)
    const serverFtIds = new Set(latestState.floatingTexts.map(f => f.id));
    for (const [id, el] of floatingTextElements.entries()) {
      if (!serverFtIds.has(id)) {
        el.parentNode?.removeChild(el);
        floatingTextElements.delete(id);
      }
    }

    for (const ft of latestState.floatingTexts) {
      let el = floatingTextElements.get(ft.id);
      if (!el) {
        el = document.createElement('div');
        el.className = 'floating-text ' + ft.type;
        el.innerText = ft.text;
        document.getElementById('ui-layer')?.appendChild(el);
        floatingTextElements.set(ft.id, el);
      }

      // Projection mapping to coordinate positions
      const screenPos = new THREE.Vector3(ft.pos.x, ft.pos.y, ft.pos.z).project(camera);
      const x = (screenPos.x * 0.5 + 0.5) * window.innerWidth;
      const y = (screenPos.y * -0.5 + 0.5) * window.innerHeight;

      if (screenPos.z > 1) {
        if (el.style.display !== 'none') el.style.display = 'none';
      } else {
        if (el.style.display !== 'block') el.style.display = 'block';
        const leftStr = `${Math.round(x)}px`;
        const topStr = `${Math.round(y)}px`;
        const opStr = ft.life.toString();
        if (el.style.left !== leftStr) el.style.left = leftStr;
        if (el.style.top !== topStr) el.style.top = topStr;
        if (el.style.opacity !== opStr) el.style.opacity = opStr;
      }
    }

    // 5. Update UI
    const myPlayer = latestState.entities.find(e => e.id === myPlayerId);
    if (myPlayer) {
      updatePlayerHUD(myPlayer);
      updateAbilityHUDForClass(myPlayer.championClass || 'knight');
      
      const target = latestState.entities.find(e => e.id === myPlayer.targetId);
      updateTargetHUD(target || null);
      updateGameOverUI(latestState.gameOver, latestState.winningTeam, myPlayer.team);
    } else {
      updateTargetHUD(null);
      updateGameOverUI(latestState.gameOver, latestState.winningTeam, 'blue');
    }

    updateScoreboard();
  }

  // --- Camera controls ---
  let shakeX = 0, shakeZ = 0;
  if (screenShakeIntensity > 0) {
    shakeX = (Math.random() - 0.5) * screenShakeIntensity;
    shakeZ = (Math.random() - 0.5) * screenShakeIntensity;
    screenShakeIntensity -= dt * 8;
  }

  const myPlayer = latestState?.entities.find(e => e.id === myPlayerId);
  if (isFirstPersonMode && myPlayer) {
    // First person camera positioning at eye-level
    const myMesh = entityMeshes.get(myPlayer.id);
    const px = myMesh ? myMesh.position.x : myPlayer.pos.x;
    const py = myMesh ? myMesh.position.y : myPlayer.pos.y;
    const pz = myMesh ? myMesh.position.z : myPlayer.pos.z;
    const eyeHeight = 7.8;

    camera.position.set(px, py + eyeHeight, pz);
    const lx = px + Math.sin(fpYaw) * Math.cos(fpPitch) * 10;
    const ly = py + eyeHeight + Math.sin(fpPitch) * 10;
    const lz = pz + Math.cos(fpYaw) * Math.cos(fpPitch) * 10;
    camera.lookAt(lx, ly, lz);

    // Keep cameraTarget updated for shadows & ambient vfx
    cameraTarget.set(px, py, pz);
  } else {
    // Standard 3rd person follow and pan camera
    if (cameraLocked && myPlayer && !myPlayer.isDead) {
      // Follow the interpolated mesh position for smooth camera
      const myMesh = entityMeshes.get(myPlayer.id);
      if (myMesh) {
        const targetX = myMesh.position.x;
        const targetZ = myMesh.position.z;
        const camDist = Math.sqrt((cameraTarget.x - targetX) ** 2 + (cameraTarget.z - targetZ) ** 2);
        if (camDist > 30) {
          // Instant snap for teleports, recalls, respawns
          cameraTarget.set(targetX, 0, targetZ);
        } else {
          // Smoothly lerp camera to follow mesh to completely eliminate screen micro-vibrations
          cameraTarget.x = THREE.MathUtils.lerp(cameraTarget.x, targetX, 1.0 - Math.exp(-15 * dt));
          cameraTarget.z = THREE.MathUtils.lerp(cameraTarget.z, targetZ, 1.0 - Math.exp(-15 * dt));
          cameraTarget.y = 0;
        }
      } else {
        cameraTarget.set(myPlayer.pos.x, myPlayer.pos.y, myPlayer.pos.z);
      }
    } else if (!cameraLocked) {
      const edgeThreshold = 50;
      const panSpeed = 100 * dt;

      // Get camera directional vectors projected onto the XZ ground plane
      const forwardProj = new THREE.Vector3();
      camera.getWorldDirection(forwardProj);
      forwardProj.y = 0;
      forwardProj.normalize();

      const rightProj = new THREE.Vector3();
      rightProj.crossVectors(forwardProj, new THREE.Vector3(0, 1, 0));
      rightProj.normalize();

      if (mouseScreen.x < edgeThreshold) {
        cameraTarget.addScaledVector(rightProj, -panSpeed);
      }
      if (mouseScreen.x > window.innerWidth - edgeThreshold) {
        cameraTarget.addScaledVector(rightProj, panSpeed);
      }
      if (mouseScreen.y < edgeThreshold) {
        cameraTarget.addScaledVector(forwardProj, panSpeed);
      }
      if (mouseScreen.y > window.innerHeight - edgeThreshold) {
        cameraTarget.addScaledVector(forwardProj, -panSpeed);
      }
    }

    // Clamp camera panning to map boundaries (with some padding)
    cameraTarget.x = Math.max(-60, Math.min(60, cameraTarget.x));
    cameraTarget.z = Math.max(-420, Math.min(420, cameraTarget.z));

    camera.position.set(
      cameraTarget.x + cameraOffset.x * cameraZoom + shakeX,
      cameraTarget.y + cameraOffset.y * cameraZoom,
      cameraTarget.z + cameraOffset.z * cameraZoom + shakeZ
    );
    camera.lookAt(cameraTarget);
  }

  // Follow the camera target with the directional light for local high-resolution shadows
  dirLight.position.set(cameraTarget.x - 60, 120, cameraTarget.z + 60);
  dirLight.target.position.set(cameraTarget.x, 0, cameraTarget.z);
  dirLight.target.updateMatrixWorld();

  // --- Update Ambient Sakura Petals ---
  if (latestState) {
    // 1. Spawn petals around camera if needed
    if (ambientPetals.length < maxAmbientPetals) {
      const spawnCount = Math.min(maxAmbientPetals - ambientPetals.length, 3);
      for (let i = 0; i < spawnCount; i++) {
        const petalMesh = new THREE.Mesh(petalGeo, mats.petal);
        
        // Spawn around the camera target within viewport range
        const sx = cameraTarget.x + (Math.random() - 0.5) * 160;
        const sz = cameraTarget.z + (Math.random() - 0.5) * 220;
        const sy = 40 + Math.random() * 25; // Height
        
        petalMesh.position.set(sx, sy, sz);
        petalMesh.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
        petalMesh.castShadow = false;
        scene.add(petalMesh);

        ambientPetals.push({
          mesh: petalMesh,
          speedY: -6.0 - Math.random() * 4.0, // Falling speed
          speedX: 3.0 + Math.random() * 3.0,   // Wind drift X
          speedZ: -1.0 + Math.random() * 2.0,  // Wind drift Z
          rotSpeedX: 1.0 + Math.random() * 2.0,
          rotSpeedY: 0.5 + Math.random() * 1.5,
          swaySpeed: 2.0 + Math.random() * 2.0,
          swayOffset: Math.random() * Math.PI * 2
        });
      }
    }

    // 2. Animate and recycle petals
    for (let i = ambientPetals.length - 1; i >= 0; i--) {
      const petal = ambientPetals[i];
      petal.mesh.position.y += petal.speedY * dt;
      // Drift X + sway using sine wave for floating leaf motion
      const sway = Math.sin(now * 0.001 * petal.swaySpeed + petal.swayOffset) * 2.5;
      petal.mesh.position.x += (petal.speedX + sway) * dt;
      petal.mesh.position.z += petal.speedZ * dt;

      petal.mesh.rotation.x += petal.rotSpeedX * dt;
      petal.mesh.rotation.y += petal.rotSpeedY * dt;

      // Recycle if fallen below ground or too far away from camera view
      const distToCam = petal.mesh.position.distanceTo(cameraTarget);
      if (petal.mesh.position.y < -3.0 || distToCam > 180) {
        // Teleport back to top
        petal.mesh.position.x = cameraTarget.x + (Math.random() - 0.5) * 160;
        petal.mesh.position.z = cameraTarget.z + (Math.random() - 0.5) * 220;
        petal.mesh.position.y = 45 + Math.random() * 20;
        petal.speedY = -6.0 - Math.random() * 4.0;
        petal.speedX = 3.0 + Math.random() * 3.0;
        petal.speedZ = -1.0 + Math.random() * 2.0;
      }
    }
  } else {
    // Clear petals if they exist so they don't clutter the lobby/home screen
    if (ambientPetals.length > 0) {
      ambientPetals.forEach(p => scene.remove(p.mesh));
      ambientPetals.length = 0;
    }
  }

  renderer.render(scene, camera);
}

// --- Start Game ---
async function start(): Promise<void> {
  initEnvironment();
  initUIListeners();
  
  // Set up lobby callbacks
  setLobbyCallbacks(
    (roomCode: string) => {
      showLobbyRoomScreen();
      showMessage(`Successfully joined room: ${roomCode}`, 4000);
    },
    (message: string) => {
      showLobbyError(message);
    },
    (lobbyState) => {
      updateLobbyRoomUI(lobbyState, myPlayerId);
    },
    () => {
      hideLobbyRoomScreen();
      initInputListeners();
      showMessage("Game started!", 3000);
      animate();
    }
  );

  // Connect to the socket server in background
  connectToServer().then(() => {
    showMessage("Connected to server. Create or join a room!", 5000);
  }).catch(err => {
    console.error("Error connecting to server:", err);
  });
  
  // Initialize lobby listeners
  initLobbyListeners(
    (name: string) => {
      sendCreateLobby(name);
    },
    (name: string, code: string) => {
      sendJoinLobby(name, code);
    }
  );

  // Initialize lobby room UI listeners
  initLobbyRoomUIListeners(
    () => {
      sendSwitchTeam();
    },
    () => {
      sendStartGame();
    },
    (cls: 'knight' | 'ranger' | 'windwalker') => {
      sendSelectChampion(cls);
    },
    (team: 'blue' | 'red') => {
      sendAddBot(team);
    }
  );

  // Bind Offline Mode button - opens an offline lobby first
  document.getElementById('btn-play-offline')?.addEventListener('click', () => {
    setOffline(true);

    const nameInput = document.getElementById('player-name-input') as HTMLInputElement;
    const playerName = nameInput.value.trim() || 'Local Player';

    // Initialize offline lobby state inside network module
    const initialLobbyState: import('../../shared/types').LobbyRoomState = {
      code: 'LOCAL',
      players: [
        { id: 'local-player', name: playerName, team: 'blue', isHost: true, championClass: 'knight' }
      ],
      bots: [],
      status: 'waiting'
    };
    // Seed latestLobbyState in network.ts via setter
    setLatestLobbyState(initialLobbyState);

    const homeScreen = document.getElementById('home-screen');
    if (homeScreen) homeScreen.style.display = 'none';
    showLobbyRoomScreen();
    updateLobbyRoomUI(initialLobbyState, 'local-player');
    showMessage('Offline Lobby - pick your champion and add bots!', 5000);

    // Re-bind Start Game button directly (avoids timing issues with initLobbyRoomUIListeners)
    const oldBtn = document.getElementById('btn-start-game');
    if (oldBtn) {
      const freshBtn = oldBtn.cloneNode(true) as HTMLButtonElement;
      freshBtn.style.display = 'block';
      oldBtn.parentNode?.replaceChild(freshBtn, oldBtn);
      freshBtn.addEventListener('click', () => {
        console.log('[OfflineLobby] Start Game clicked');
        sendStartGame();
      });
    }

    // Override onGameStartedCallback so "Start Game" button actually starts the offline game
    setLobbyCallbacks(
      () => {},
      () => {},
      (state) => {
        updateLobbyRoomUI(state, 'local-player');
      },
      () => {
        // Start game button pressed in offline mode
        const finalState = latestLobbyState || initialLobbyState;
        const me = finalState.players.find(p => p.id === 'local-player');
        const chosenClass = me?.championClass || 'knight';

        const engine = new GameEngine();
        engine.lobbyBots = finalState.bots || [];
        engine.initMap();

        setLocalEngine(engine);
        setMyPlayerId('local-player');

        engine.createEntity('player', 'blue', 0, 365, 'local-player', playerName, chosenClass);

        hideLobbyRoomScreen();
        initInputListeners();
        const startClassMsg = chosenClass === 'windwalker' ? '🌪️ Windwalker' : (chosenClass === 'ranger' ? '🏹 Ranger' : '⚔️ Knight');
        showMessage(`Game started as ${startClassMsg}!`, 3000);
        animate();
      }
    );
  });

  // Initialize Settings Menu listeners
  initSettingsMenuListeners(
    () => {
      settingsOpen = false;
      showSettingsMenu(false);
      const fpCheckbox = document.getElementById('setting-first-person') as HTMLInputElement;
      if (fpCheckbox && fpCheckbox.checked) {
        renderer.domElement.requestPointerLock();
      }
    },
    () => {
      exitActiveGame();
    }
  );

  // Initialize FPS Toggle checkbox listener
  const fpsCheckbox = document.getElementById('setting-show-fps') as HTMLInputElement;
  if (fpsCheckbox) {
    fpsCheckbox.addEventListener('change', () => {
      showFpsCounter = fpsCheckbox.checked;
    });
  }

  // Initialize Shadows Toggle checkbox listener
  const shadowsCheckbox = document.getElementById('setting-show-shadows') as HTMLInputElement;
  if (shadowsCheckbox) {
    shadowsCheckbox.addEventListener('change', () => {
      dirLight.castShadow = shadowsCheckbox.checked;
    });
  }

  // Initialize Lights Toggle checkbox listener
  const lightsCheckbox = document.getElementById('setting-show-lights') as HTMLInputElement;
  if (lightsCheckbox) {
    lightsCheckbox.addEventListener('change', () => {
      const showLights = lightsCheckbox.checked;
      lanternLights.forEach(light => {
        light.visible = showLights;
      });
    });
  }

  // Initialize Low Resolution Mode checkbox listener
  const lowResCheckbox = document.getElementById('setting-low-res') as HTMLInputElement;
  if (lowResCheckbox) {
    lowResCheckbox.addEventListener('change', () => {
      if (lowResCheckbox.checked) {
        renderer.setPixelRatio(1.0);
      } else {
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2.0));
      }
      renderer.setSize(window.innerWidth, window.innerHeight);
    });
  }

  // Initialize Camera Configurator Toggle checkbox listener
  const cameraConfigCheckbox = document.getElementById('setting-camera-config') as HTMLInputElement;
  const cameraDebugPanel = document.getElementById('camera-debug-panel');
  if (cameraConfigCheckbox && cameraDebugPanel) {
    cameraConfigCheckbox.addEventListener('change', () => {
      if (cameraConfigCheckbox.checked) {
        cameraDebugPanel.style.display = 'flex';
      } else {
        cameraDebugPanel.style.display = 'none';
      }
    });
  }

  // Initialize First Person Mode Toggle checkbox listener
  const firstPersonCheckbox = document.getElementById('setting-first-person') as HTMLInputElement;
  if (firstPersonCheckbox) {
    firstPersonCheckbox.addEventListener('change', () => {
      if (firstPersonCheckbox.checked) {
        // Close the settings menu and request pointer lock immediately
        settingsOpen = false;
        showSettingsMenu(false);
        renderer.domElement.requestPointerLock();
      } else {
        isFirstPersonMode = false;
        if (document.pointerLockElement === renderer.domElement) {
          document.exitPointerLock();
        }
      }
    });
  }

  // Initialize interactive camera configuration sliders
  initCameraDebugUI();
}

function initCameraDebugUI(): void {
  const slideX = document.getElementById('slide-offsetX') as HTMLInputElement;
  const slideY = document.getElementById('slide-offsetY') as HTMLInputElement;
  const slideZ = document.getElementById('slide-offsetZ') as HTMLInputElement;

  const lblX = document.getElementById('val-offsetX');
  const lblY = document.getElementById('val-offsetY');
  const lblZ = document.getElementById('val-offsetZ');

  const vecX = document.getElementById('vec-x');
  const vecY = document.getElementById('vec-y');
  const vecZ = document.getElementById('vec-z');

  if (!slideX || !slideY || !slideZ) return;

  // Sync sliders to current cameraOffset
  slideX.value = cameraOffset.x.toString();
  slideY.value = cameraOffset.y.toString();
  slideZ.value = cameraOffset.z.toString();

  if (lblX) lblX.innerText = slideX.value;
  if (lblY) lblY.innerText = slideY.value;
  if (lblZ) lblZ.innerText = slideZ.value;

  if (vecX) vecX.innerText = slideX.value;
  if (vecY) vecY.innerText = slideY.value;
  if (vecZ) vecZ.innerText = slideZ.value;

  const vecZoom = document.getElementById('vec-zoom');
  if (vecZoom) vecZoom.innerText = cameraZoom.toFixed(2);

  const updateCameraOffset = () => {
    const cx = parseFloat(slideX.value);
    const cy = parseFloat(slideY.value);
    const cz = parseFloat(slideZ.value);

    cameraOffset.set(cx, cy, cz);

    if (lblX) lblX.innerText = slideX.value;
    if (lblY) lblY.innerText = slideY.value;
    if (lblZ) lblZ.innerText = slideZ.value;

    if (vecX) vecX.innerText = slideX.value;
    if (vecY) vecY.innerText = slideY.value;
    if (vecZ) vecZ.innerText = slideZ.value;
  };

  slideX.addEventListener('input', updateCameraOffset);
  slideY.addEventListener('input', updateCameraOffset);
  slideZ.addEventListener('input', updateCameraOffset);
}

start().catch(err => {
  console.error('Došlo je do greške prilikom pokretanja igre:', err);
});
