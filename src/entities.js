import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { PITCH } from './pitch.js';

// ─── Ball height (sits on ground) ───
const BALL_Y = 0.4; // radius of ball
const PLAYER_Y = 0.4; // half height of player cylinder

/**
 * Creates the football (main ball) mesh and its physics body.
 * Ball is locked to the ground plane — no flying.
 */
export function createFootball(scene, physics) {
  const radius = 0.4;

  const geo = new THREE.SphereGeometry(radius, 24, 24);
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.4,
    metalness: 0.1,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  scene.add(mesh);

  // Wireframe overlay for football look
  const wireGeo = new THREE.IcosahedronGeometry(radius * 1.005, 1);
  const wireMat = new THREE.MeshBasicMaterial({
    color: 0x222222,
    wireframe: true,
    transparent: true,
    opacity: 0.5,
  });
  mesh.add(new THREE.Mesh(wireGeo, wireMat));

  // Physics body — completely locked to ground
  const body = physics.createBall(radius, [0, BALL_Y, 0], 0.5);
  body.linearFactor.set(1, 0, 1);   // NO vertical movement
  body.angularFactor.set(0, 1, 0);  // Only spin around Y

  return { mesh, body, radius };
}

/**
 * Each player's zone boundaries, calculated based on team and player index.
 * This ensures every player has their own unique space on the pitch.
 *
 * Layout for 2 players per team (default):
 *   Team 0 (top, defends Z=-12 goal):
 *     Player 0: Goalkeeper zone  Z = [-11, -7]
 *     Player 1: Striker zone     Z = [-7, -1]
 *   Team 1 (bottom, defends Z=+12 goal):
 *     Player 0: Goalkeeper zone  Z = [+7, +11]
 *     Player 1: Striker zone     Z = [+1, +7]
 */
function getPlayerZone(teamIndex, playerIndex, totalPlayers) {
  const hl = PITCH.length / 2; // 12
  const margin = 1;            // Don't go to very edge
  const zoneDepth = (hl - margin) / totalPlayers; // e.g. 11/2 = 5.5

  let minZ, maxZ;

  if (teamIndex === 0) {
    // Team 0: zones from -11 (near own goal) towards 0 (midfield)
    // Player 0 = deepest defender, Player N = closest to midfield
    minZ = -hl + margin + (zoneDepth * playerIndex);
    maxZ = minZ + zoneDepth;
  } else {
    // Team 1: zones from +11 (near own goal) towards 0 (midfield)
    // Player 0 = deepest defender, Player N = closest to midfield
    maxZ = hl - margin - (zoneDepth * playerIndex);
    minZ = maxZ - zoneDepth;
  }

  // X bounds — full width minus margin to avoid corners
  const maxX = (PITCH.width / 2) - 1.5; // 6.5

  return { minX: -maxX, maxX, minZ, maxZ };
}

/**
 * Creates a player disc/puck mesh with team logo.
 */
export function createPlayer(scene, physics, teamIndex, playerIndex, totalPlayers, logoTexture) {
  const radius = 0.7;
  const height = 0.8;

  const zone = getPlayerZone(teamIndex, playerIndex, totalPlayers);

  // Spawn at center of zone
  const spawnX = (zone.minX + zone.maxX) / 2;
  const spawnZ = (zone.minZ + zone.maxZ) / 2;

  const teamColors = [0x1565c0, 0xc62828];

  // Main cylinder body
  const cylGeo = new THREE.CylinderGeometry(radius, radius, height, 24);
  const cylMat = new THREE.MeshStandardMaterial({
    color: teamColors[teamIndex],
    roughness: 0.3,
    metalness: 0.6,
  });
  const mesh = new THREE.Mesh(cylGeo, cylMat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;

  // Glowing ring
  const ringGeo = new THREE.TorusGeometry(radius, 0.04, 8, 32);
  const ringMat = new THREE.MeshBasicMaterial({
    color: teamIndex === 0 ? 0x42a5f5 : 0xef5350,
    transparent: true,
    opacity: 0.8,
  });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = height / 2;
  mesh.add(ring);

  // Logo disc on top
  const discGeo = new THREE.CircleGeometry(radius * 0.65, 24);
  let discMat;
  if (logoTexture) {
    discMat = new THREE.MeshBasicMaterial({ map: logoTexture, transparent: true });
  } else {
    discMat = new THREE.MeshBasicMaterial({
      color: teamColors[teamIndex],
      transparent: true,
      opacity: 0.6,
    });
  }
  const disc = new THREE.Mesh(discGeo, discMat);
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = height / 2 + 0.01;
  mesh.add(disc);
  mesh.userData.logoDisk = disc;

  scene.add(mesh);

  // Physics body — locked to ground
  const body = physics.createPlayer(radius, height, [spawnX, PLAYER_Y, spawnZ], 50);
  body.linearFactor.set(1, 0, 1);   // NO vertical movement
  body.angularFactor.set(0, 0, 0);  // NO rotation at all

  return { mesh, body, teamIndex, playerIndex, totalPlayers, radius, zone };
}

/**
 * Update logo texture on an existing player.
 */
export function updatePlayerLogo(player, logoTexture) {
  const disc = player.mesh.userData.logoDisk;
  if (disc && logoTexture) {
    disc.material.map = logoTexture;
    disc.material.color.set(0xffffff);
    disc.material.opacity = 1;
    disc.material.needsUpdate = true;
  }
}

/**
 * Apply a flat kick impulse to the football — NO vertical component.
 */
export function kickBall(ballBody, speedMultiplier = 5) {
  const angle = Math.random() * Math.PI * 2;
  const force = speedMultiplier * 3;
  ballBody.velocity.set(
    Math.cos(angle) * force,
    0,  // ZERO vertical velocity
    Math.sin(angle) * force
  );
}

/**
 * Player AI — each player only moves within their assigned zone.
 * They track the ball's X position (left-right) and chase it within their Z strip.
 * This creates a foosball-like feel: organized, fast, no clumping.
 */
export function updatePlayerAI(player, ballBody, chaseForce = 18) {
  const body = player.body;
  const zone = player.zone;
  const bx = ballBody.position.x;
  const bz = ballBody.position.z;

  // Target: follow the ball, but clamped strictly inside own zone
  let targetX = Math.max(zone.minX, Math.min(zone.maxX, bx));
  let targetZ = Math.max(zone.minZ, Math.min(zone.maxZ, bz));

  const px = body.position.x;
  const pz = body.position.z;
  const dx = targetX - px;
  const dz = targetZ - pz;
  const dist = Math.sqrt(dx * dx + dz * dz);

  if (dist > 0.15) {
    const nx = dx / dist;
    const nz = dz / dist;

    // Fast, snappy movement
    const speed = 14 + chaseForce * 0.3;
    body.velocity.x = nx * speed;
    body.velocity.z = nz * speed;
  } else {
    // Close enough — stop drifting
    body.velocity.x *= 0.3;
    body.velocity.z *= 0.3;
  }

  // Hard clamp position to zone (safety net)
  if (body.position.x < zone.minX) { body.position.x = zone.minX; body.velocity.x = 0; }
  if (body.position.x > zone.maxX) { body.position.x = zone.maxX; body.velocity.x = 0; }
  if (body.position.z < zone.minZ) { body.position.z = zone.minZ; body.velocity.z = 0; }
  if (body.position.z > zone.maxZ) { body.position.z = zone.maxZ; body.velocity.z = 0; }

  // Always lock Y
  body.position.y = PLAYER_Y;
  body.velocity.y = 0;
}
