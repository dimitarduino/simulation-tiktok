import './style.css';
import * as THREE from 'three';
import { SceneManager } from './scene.js';
import { createPitchVisuals, PITCH } from './pitch.js';
import { VideoRecorder } from './recorder.js';

// ══════════════════════════════════════════════
//  GAME CONFIG
// ══════════════════════════════════════════════
const BALL_RADIUS = 0.35;
const BALL_SPEED_BASE = 12;
const PLAYER_RADIUS = 0.8;
const PLAYER_SPEED = 18;
const GOAL_COOLDOWN = 1.5; // seconds after goal before re-kick

// ══════════════════════════════════════════════
//  STATE
// ══════════════════════════════════════════════
const state = {
  running: false,
  score: [0, 0],
  matchDuration: 60,
  elapsedTime: 0,
  ballSpeed: 5,
  playerCount: 3,
  teamNames: ['Real Madrid', 'Barcelona'],
  teamLogos: [null, null],
  goalCooldown: 0,
};

// Ball state (pure 2D)
const ball = { x: 0, z: 0, vx: 0, vz: 0, mesh: null };

// Players array — each has { x, z, railZ, mesh, teamIndex }
// "railZ" = the fixed Z position this player slides on (like foosball rod)
let players = [];

// ══════════════════════════════════════════════
//  SCENE SETUP
// ══════════════════════════════════════════════
const container = document.getElementById('canvas-container');
const sceneManager = new SceneManager(container);
const recorder = new VideoRecorder(sceneManager.canvas);
const textureLoader = new THREE.TextureLoader();
const clock = new THREE.Clock();

// Build pitch visuals only (no physics)
createPitchVisuals(sceneManager.scene);

// ══════════════════════════════════════════════
//  DOM REFS
// ══════════════════════════════════════════════
const scoreText = document.getElementById('score-text');
const matchTimer = document.getElementById('match-timer');
const team1NameDisplay = document.getElementById('team1-name-display');
const team2NameDisplay = document.getElementById('team2-name-display');
const team1LogoDisplay = document.getElementById('team1-logo-display');
const team2LogoDisplay = document.getElementById('team2-logo-display');
const goalFlash = document.getElementById('goal-flash');
const settingsToggle = document.getElementById('settings-toggle');
const settingsContent = document.getElementById('settings-content');
const btnStart = document.getElementById('btn-start');
const btnReset = document.getElementById('btn-reset');
const btnRecord = document.getElementById('btn-record');
const btnStopRecord = document.getElementById('btn-stop-record');
const team1NameInput = document.getElementById('team1-name');
const team2NameInput = document.getElementById('team2-name');
const team1LogoInput = document.getElementById('team1-logo');
const team2LogoInput = document.getElementById('team2-logo');
const matchDurationInput = document.getElementById('match-duration');
const ballSpeedInput = document.getElementById('ball-speed');
const playerCountInput = document.getElementById('player-count');

// ══════════════════════════════════════════════
//  CREATE BALL MESH
// ══════════════════════════════════════════════
function createBallMesh() {
  if (ball.mesh) sceneManager.scene.remove(ball.mesh);

  const geo = new THREE.SphereGeometry(BALL_RADIUS, 24, 24);
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35, metalness: 0.1 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;

  // Wireframe overlay
  const wireGeo = new THREE.IcosahedronGeometry(BALL_RADIUS * 1.01, 1);
  const wireMat = new THREE.MeshBasicMaterial({ color: 0x222222, wireframe: true, transparent: true, opacity: 0.5 });
  mesh.add(new THREE.Mesh(wireGeo, wireMat));

  mesh.position.y = BALL_RADIUS;
  sceneManager.scene.add(mesh);
  ball.mesh = mesh;
}

// ══════════════════════════════════════════════
//  CREATE PLAYER MESHES
// ══════════════════════════════════════════════
const TEAM_COLORS = [0x1565c0, 0xc62828];
const TEAM_GLOW = [0x42a5f5, 0xef5350];

function createPlayerMesh(teamIndex, logoTexture) {
  const r = PLAYER_RADIUS;
  const h = 0.8;

  const cylGeo = new THREE.CylinderGeometry(r, r, h, 24);
  const cylMat = new THREE.MeshStandardMaterial({ color: TEAM_COLORS[teamIndex], roughness: 0.3, metalness: 0.6 });
  const mesh = new THREE.Mesh(cylGeo, cylMat);
  mesh.castShadow = true;

  // Glow ring
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(r, 0.04, 8, 32),
    new THREE.MeshBasicMaterial({ color: TEAM_GLOW[teamIndex], transparent: true, opacity: 0.8 })
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = h / 2;
  mesh.add(ring);

  // Logo disc
  const discGeo = new THREE.CircleGeometry(r * 0.65, 24);
  let discMat;
  if (logoTexture) {
    discMat = new THREE.MeshBasicMaterial({ map: logoTexture, transparent: true });
  } else {
    discMat = new THREE.MeshBasicMaterial({ color: TEAM_COLORS[teamIndex], transparent: true, opacity: 0.6 });
  }
  const disc = new THREE.Mesh(discGeo, discMat);
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = h / 2 + 0.01;
  mesh.add(disc);
  mesh.userData.logoDisk = disc;

  mesh.position.y = h / 2;
  sceneManager.scene.add(mesh);
  return mesh;
}

// ══════════════════════════════════════════════
//  SPAWN ALL ENTITIES
// ══════════════════════════════════════════════
function spawnAll() {
  clearAll();
  createBallMesh();

  const count = state.playerCount;
  const hw = PITCH.width / 2;
  const hl = PITCH.length / 2;

  // Define rail Z positions for each team based on player count
  // Team 0 defends Z = -12 (top goal), Team 1 defends Z = +12 (bottom goal)
  // Rails are evenly spaced in each team's half
  for (let t = 0; t < 2; t++) {
    const sign = t === 0 ? -1 : 1;
    for (let i = 0; i < count; i++) {
      // Spread rails from near-goal to midfield
      // e.g. 3 players: railZ at 25%, 50%, 75% of half
      const frac = (i + 1) / (count + 1);
      const railZ = sign * hl * (1 - frac); // from goal outward

      const mesh = createPlayerMesh(t, state.teamLogos[t]);
      players.push({
        x: 0,
        z: railZ,
        railZ,
        mesh,
        teamIndex: t,
      });
    }
  }

  // Reset ball
  resetBall();
}

function clearAll() {
  if (ball.mesh) { sceneManager.scene.remove(ball.mesh); ball.mesh = null; }
  players.forEach(p => sceneManager.scene.remove(p.mesh));
  players = [];
}

// ══════════════════════════════════════════════
//  BALL LOGIC
// ══════════════════════════════════════════════
function resetBall() {
  ball.x = 0;
  ball.z = 0;
  ball.vx = 0;
  ball.vz = 0;
}

function kickBall() {
  const angle = Math.random() * Math.PI * 2;
  const speed = BALL_SPEED_BASE + state.ballSpeed * 2;
  ball.vx = Math.cos(angle) * speed;
  ball.vz = Math.sin(angle) * speed;
}

function updateBall(dt) {
  if (state.goalCooldown > 0) return;

  ball.x += ball.vx * dt;
  ball.z += ball.vz * dt;

  const hw = PITCH.width / 2 - BALL_RADIUS;
  const hl = PITCH.length / 2 - BALL_RADIUS;
  const gw = PITCH.goalWidth / 2;

  // Side walls (always bounce)
  if (ball.x < -hw) { ball.x = -hw; ball.vx = Math.abs(ball.vx) * 1.02; }
  if (ball.x > hw)  { ball.x = hw;  ball.vx = -Math.abs(ball.vx) * 1.02; }

  // Top/bottom walls (check for goal gap)
  const inGoalGap = Math.abs(ball.x) < gw;

  if (ball.z < -hl) {
    if (inGoalGap) {
      // GOAL for Team 1 (into team 0's goal)
      if (ball.z < -(hl + 1.5)) { scoreGoal(1); return; }
    } else {
      ball.z = -hl; ball.vz = Math.abs(ball.vz) * 1.02;
    }
  }

  if (ball.z > hl) {
    if (inGoalGap) {
      // GOAL for Team 0 (into team 1's goal)
      if (ball.z > (hl + 1.5)) { scoreGoal(0); return; }
    } else {
      ball.z = hl; ball.vz = -Math.abs(ball.vz) * 1.02;
    }
  }

  // Corner deflectors — if ball near corner, nudge it away
  const cornerDist = 2.5;
  const corners = [[-hw, -hl], [hw, -hl], [-hw, hl], [hw, hl]];
  for (const [cx, cz] of corners) {
    const dx = ball.x - cx;
    const dz = ball.z - cz;
    const d = Math.sqrt(dx * dx + dz * dz);
    if (d < cornerDist && d > 0) {
      // Push ball away from corner
      const pushStrength = (cornerDist - d) * 0.3;
      ball.vx += (dx / d) * pushStrength;
      ball.vz += (dz / d) * pushStrength;
    }
  }

  // Player collisions
  for (const p of players) {
    const dx = ball.x - p.x;
    const dz = ball.z - p.z;
    const dist = Math.sqrt(dx * dx + dz * dz);
    const minDist = BALL_RADIUS + PLAYER_RADIUS;

    if (dist < minDist && dist > 0) {
      // Reflect ball off player
      const nx = dx / dist;
      const nz = dz / dist;

      // Push ball out of collision
      ball.x = p.x + nx * minDist;
      ball.z = p.z + nz * minDist;

      // Reflect velocity
      const dot = ball.vx * nx + ball.vz * nz;
      ball.vx -= 2 * dot * nx;
      ball.vz -= 2 * dot * nz;

      // Speed boost on hit
      const boost = 1.15;
      ball.vx *= boost;
      ball.vz *= boost;

      // Add some of the player's "chase" direction for extra chaos
      const chaseX = (ball.x > p.x) ? 2 : -2;
      ball.vx += chaseX;
    }
  }

  // Speed limits
  const speed = Math.sqrt(ball.vx * ball.vx + ball.vz * ball.vz);
  const maxSpeed = 40;
  if (speed > maxSpeed) {
    ball.vx = (ball.vx / speed) * maxSpeed;
    ball.vz = (ball.vz / speed) * maxSpeed;
  }
  // Minimum speed — keep ball alive
  const minSpeed = 5;
  if (speed < minSpeed && state.goalCooldown <= 0) {
    const angle = Math.atan2(ball.vz, ball.vx);
    ball.vx = Math.cos(angle) * minSpeed;
    ball.vz = Math.sin(angle) * minSpeed;
  }
}

// ══════════════════════════════════════════════
//  PLAYER AI
// ══════════════════════════════════════════════
function updatePlayers(dt) {
  const hw = PITCH.width / 2 - PLAYER_RADIUS - 0.3;

  for (const p of players) {
    // Different behavior based on position (depth):
    // Players closer to their goal track ball X directly (goalkeeper)
    // Players closer to midfield predict where ball is going (striker)
    const isGoalkeeper = (p.teamIndex === 0 && p.railZ < -6) || (p.teamIndex === 1 && p.railZ > 6);
    const isMidfielder = Math.abs(p.railZ) < 5;

    let targetX;

    if (isGoalkeeper) {
      // Goalkeeper: track ball X directly but limit range
      targetX = ball.x * 0.8;
    } else if (isMidfielder) {
      // Midfielder: predict ball position slightly ahead
      targetX = ball.x + ball.vx * 0.15;
    } else {
      // Striker: aggressively predict
      targetX = ball.x + ball.vx * 0.25;
    }

    // Add a small unique offset per player so they don't all align perfectly
    const offset = Math.sin(p.railZ * 2 + state.elapsedTime * 1.5) * 1.2;
    targetX += offset;

    // Clamp to pitch
    targetX = Math.max(-hw, Math.min(hw, targetX));

    const dx = targetX - p.x;

    // Different speeds: goalkeepers are fastest, strikers medium
    const speedMul = isGoalkeeper ? 1.3 : (isMidfielder ? 1.0 : 0.9);
    const moveSpeed = (PLAYER_SPEED + state.ballSpeed) * speedMul;

    if (Math.abs(dx) > 0.05) {
      const step = Math.sign(dx) * Math.min(Math.abs(dx), moveSpeed * dt);
      p.x += step;
    }

    // Z is LOCKED to the rail
    p.z = p.railZ;

    // Clamp X
    p.x = Math.max(-hw, Math.min(hw, p.x));
  }
}

// ══════════════════════════════════════════════
//  SCORING
// ══════════════════════════════════════════════
function scoreGoal(teamIndex) {
  state.score[teamIndex]++;
  updateScoreboard();
  showGoal();
  state.goalCooldown = GOAL_COOLDOWN;

  // Reset ball to center
  resetBall();

  // Re-kick after cooldown
  setTimeout(() => {
    if (state.running) kickBall();
  }, GOAL_COOLDOWN * 1000);
}

function showGoal() {
  goalFlash.classList.remove('hidden');
  goalFlash.offsetHeight;
  goalFlash.style.animation = 'none';
  goalFlash.offsetHeight;
  goalFlash.style.animation = '';
  setTimeout(() => goalFlash.classList.add('hidden'), 1500);
}

function updateScoreboard() {
  scoreText.textContent = `${state.score[0]} — ${state.score[1]}`;
}

function updateTimer() {
  const progress = Math.min(1, state.elapsedTime / state.matchDuration);
  const totalGameSeconds = progress * 90 * 60;
  const mins = Math.floor(totalGameSeconds / 60).toString().padStart(2, '0');
  const secs = Math.floor(totalGameSeconds % 60).toString().padStart(2, '0');
  matchTimer.textContent = `${mins}:${secs}`;
}

// ══════════════════════════════════════════════
//  SYNC MESHES
// ══════════════════════════════════════════════
function syncMeshes() {
  if (ball.mesh) {
    ball.mesh.position.x = ball.x;
    ball.mesh.position.z = ball.z;
    ball.mesh.position.y = BALL_RADIUS;

    // Spin ball based on velocity
    const speed = Math.sqrt(ball.vx * ball.vx + ball.vz * ball.vz);
    if (speed > 0.5) {
      ball.mesh.rotation.x += ball.vz * 0.02;
      ball.mesh.rotation.z -= ball.vx * 0.02;
    }
  }

  for (const p of players) {
    p.mesh.position.x = p.x;
    p.mesh.position.z = p.z;
  }
}

// ══════════════════════════════════════════════
//  GAME LOOP
// ══════════════════════════════════════════════
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05); // cap delta

  if (state.running) {
    state.elapsedTime += dt;
    if (state.goalCooldown > 0) state.goalCooldown -= dt;

    updateBall(dt);
    updatePlayers(dt);
    updateTimer();

    if (state.elapsedTime >= state.matchDuration) {
      state.running = false;
      btnStart.textContent = '▶ Start Match';
    }
  }

  syncMeshes();
  sceneManager.render();
}

// ══════════════════════════════════════════════
//  UI HANDLERS
// ══════════════════════════════════════════════
settingsToggle.addEventListener('click', () => settingsContent.classList.toggle('collapsed'));

// Logo upload
function handleLogoUpload(inputEl, teamIndex) {
  inputEl.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    const logoDisplay = teamIndex === 0 ? team1LogoDisplay : team2LogoDisplay;
    logoDisplay.innerHTML = `<img src="${url}" alt="Team ${teamIndex + 1} logo" />`;
    textureLoader.load(url, (tex) => {
      state.teamLogos[teamIndex] = tex;
      players.filter(p => p.teamIndex === teamIndex).forEach(p => {
        const disc = p.mesh.userData.logoDisk;
        if (disc) { disc.material.map = tex; disc.material.color.set(0xffffff); disc.material.opacity = 1; disc.material.needsUpdate = true; }
      });
    });
  });
}
handleLogoUpload(team1LogoInput, 0);
handleLogoUpload(team2LogoInput, 1);

// Team names
team1NameInput.addEventListener('input', () => { state.teamNames[0] = team1NameInput.value || 'TEAM 1'; team1NameDisplay.textContent = state.teamNames[0]; });
team2NameInput.addEventListener('input', () => { state.teamNames[1] = team2NameInput.value || 'TEAM 2'; team2NameDisplay.textContent = state.teamNames[1]; });
team1NameDisplay.textContent = state.teamNames[0];
team2NameDisplay.textContent = state.teamNames[1];

// Start
btnStart.addEventListener('click', () => {
  if (state.running) { state.running = false; btnStart.textContent = '▶ Resume'; return; }
  state.matchDuration = parseInt(matchDurationInput.value) || 60;
  state.ballSpeed = parseInt(ballSpeedInput.value) || 5;
  state.playerCount = parseInt(playerCountInput.value) || 3;

  if (!ball.mesh || players.length === 0) {
    state.score = [0, 0];
    state.elapsedTime = 0;
    updateScoreboard();
    spawnAll();
  }
  kickBall();
  state.running = true;
  btnStart.textContent = '⏸ Pause';
  settingsContent.classList.add('collapsed');
});

// Reset
btnReset.addEventListener('click', () => {
  state.running = false;
  state.score = [0, 0];
  state.elapsedTime = 0;
  state.goalCooldown = 0;
  clearAll();
  updateScoreboard();
  updateTimer();
  btnStart.textContent = '▶ Start Match';
});

// Record
btnRecord.addEventListener('click', () => { recorder.start(30); btnRecord.disabled = true; btnStopRecord.disabled = false; btnRecord.textContent = '⏺ Recording...'; });
btnStopRecord.addEventListener('click', () => { recorder.stop(); btnRecord.disabled = false; btnStopRecord.disabled = true; btnRecord.textContent = '⏺ Record Video'; });

// ══════════════════════════════════════════════
//  INIT
// ══════════════════════════════════════════════
spawnAll();
animate();
