import * as THREE from 'three';

// ===== Pitch dimensions =====
export const PITCH = {
  width: 16,    // X axis
  length: 24,   // Z axis
  wallHeight: 2.5,
  wallThickness: 0.3,
  goalWidth: 6,
  goalDepth: 2,
  goalHeight: 2.5,
};

/**
 * Build the 3D pitch visuals (floor, walls, goals, markings).
 * No physics — everything is handled with pure math in main.js.
 */
export function createPitchVisuals(scene) {
  // ─── Floor ───
  const floorGeo = new THREE.BoxGeometry(PITCH.width, 0.2, PITCH.length);
  const floorMat = new THREE.MeshStandardMaterial({
    color: 0x1b5e20,
    roughness: 0.85,
    metalness: 0.05,
  });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.position.y = -0.1;
  floor.receiveShadow = true;
  scene.add(floor);

  // ─── Pitch Lines ───
  const lineMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35 });

  // Center line
  const centerLine = new THREE.Mesh(
    new THREE.BoxGeometry(PITCH.width - 0.5, 0.02, 0.06),
    lineMat
  );
  centerLine.position.y = 0.01;
  scene.add(centerLine);

  // Center circle
  const circleMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.25, side: THREE.DoubleSide });
  const centerCircle = new THREE.Mesh(new THREE.RingGeometry(2.8, 3, 48), circleMat);
  centerCircle.rotation.x = -Math.PI / 2;
  centerCircle.position.y = 0.01;
  scene.add(centerCircle);

  // Center dot
  const dot = new THREE.Mesh(new THREE.CircleGeometry(0.2, 16), circleMat.clone());
  dot.material.opacity = 0.5;
  dot.rotation.x = -Math.PI / 2;
  dot.position.y = 0.015;
  scene.add(dot);

  // ─── Walls ───
  const wallMat = new THREE.MeshPhysicalMaterial({
    color: 0x88ccff,
    transparent: true,
    opacity: 0.15,
    roughness: 0.1,
    metalness: 0.3,
    transmission: 0.6,
    thickness: 0.5,
  });

  const hw = PITCH.width / 2;
  const hl = PITCH.length / 2;
  const wh = PITCH.wallHeight;
  const wt = PITCH.wallThickness;
  const sideWallWidth = (PITCH.width - PITCH.goalWidth) / 2;

  const wallConfigs = [
    // Left wall
    { size: [wt, wh, PITCH.length], pos: [-hw - wt / 2, wh / 2, 0] },
    // Right wall
    { size: [wt, wh, PITCH.length], pos: [hw + wt / 2, wh / 2, 0] },
    // Top-left
    { size: [sideWallWidth, wh, wt], pos: [-hw + sideWallWidth / 2, wh / 2, -hl - wt / 2] },
    // Top-right
    { size: [sideWallWidth, wh, wt], pos: [hw - sideWallWidth / 2, wh / 2, -hl - wt / 2] },
    // Bottom-left
    { size: [sideWallWidth, wh, wt], pos: [-hw + sideWallWidth / 2, wh / 2, hl + wt / 2] },
    // Bottom-right
    { size: [sideWallWidth, wh, wt], pos: [hw - sideWallWidth / 2, wh / 2, hl + wt / 2] },
  ];

  wallConfigs.forEach(cfg => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(...cfg.size), wallMat.clone());
    mesh.position.set(...cfg.pos);
    mesh.castShadow = true;
    scene.add(mesh);
  });

  // ─── Neon Edges ───
  const edgeMat = new THREE.MeshBasicMaterial({ color: 0x00e5ff, transparent: true, opacity: 0.6 });
  [
    { size: [PITCH.width + 0.6, 0.05, 0.08], pos: [0, 0.01, -hl] },
    { size: [PITCH.width + 0.6, 0.05, 0.08], pos: [0, 0.01, hl] },
    { size: [0.08, 0.05, PITCH.length], pos: [-hw, 0.01, 0] },
    { size: [0.08, 0.05, PITCH.length], pos: [hw, 0.01, 0] },
  ].forEach(e => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(...e.size), edgeMat);
    mesh.position.set(...e.pos);
    scene.add(mesh);
  });

  // ─── Goals ───
  const goalPostMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3, metalness: 0.8 });
  const postRadius = 0.12;

  [-1, 1].forEach((side, idx) => {
    const gz = side * (hl + PITCH.goalDepth / 2);
    const goalGroup = new THREE.Group();

    // Nets
    const netMat = new THREE.MeshBasicMaterial({
      color: idx === 0 ? 0x00e5ff : 0xff1744,
      transparent: true,
      opacity: 0.15,
      side: THREE.DoubleSide,
      wireframe: true,
    });

    // Back net
    const backNet = new THREE.Mesh(
      new THREE.PlaneGeometry(PITCH.goalWidth, PITCH.goalHeight, 8, 4),
      netMat
    );
    backNet.position.set(0, PITCH.goalHeight / 2, side * PITCH.goalDepth / 2);
    goalGroup.add(backNet);

    // Side nets
    [-1, 1].forEach(s => {
      const sideNet = new THREE.Mesh(
        new THREE.PlaneGeometry(PITCH.goalDepth, PITCH.goalHeight, 4, 4),
        netMat.clone()
      );
      sideNet.rotation.y = Math.PI / 2;
      sideNet.position.set(s * PITCH.goalWidth / 2, PITCH.goalHeight / 2, 0);
      goalGroup.add(sideNet);
    });

    // Top net
    const topNet = new THREE.Mesh(
      new THREE.PlaneGeometry(PITCH.goalWidth, PITCH.goalDepth, 8, 2),
      netMat.clone()
    );
    topNet.rotation.x = Math.PI / 2;
    topNet.position.set(0, PITCH.goalHeight, 0);
    goalGroup.add(topNet);

    // Posts
    const postGeo = new THREE.CylinderGeometry(postRadius, postRadius, PITCH.goalHeight, 8);
    [-1, 1].forEach(s => {
      const post = new THREE.Mesh(postGeo, goalPostMat);
      post.position.set(s * PITCH.goalWidth / 2, PITCH.goalHeight / 2, -side * PITCH.goalDepth / 2);
      post.castShadow = true;
      goalGroup.add(post);
    });

    // Crossbar
    const crossbar = new THREE.Mesh(
      new THREE.CylinderGeometry(postRadius, postRadius, PITCH.goalWidth + postRadius * 2, 8),
      goalPostMat
    );
    crossbar.rotation.z = Math.PI / 2;
    crossbar.position.set(0, PITCH.goalHeight, -side * PITCH.goalDepth / 2);
    crossbar.castShadow = true;
    goalGroup.add(crossbar);

    goalGroup.position.set(0, 0, gz);
    scene.add(goalGroup);
  });

  // ─── Rail Lines (subtle horizontal marks showing where players slide) ───
  const railMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.08 });
  // We'll draw these dynamically... actually, they look better without. Skip for now.
}
