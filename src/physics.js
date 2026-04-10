import * as CANNON from 'cannon-es';

/**
 * Creates and manages the Cannon-es physics world.
 */
export class PhysicsWorld {
  constructor() {
    this.world = new CANNON.World({
      gravity: new CANNON.Vec3(0, -30, 0), // strong gravity
    });
    this.world.broadphase = new CANNON.SAPBroadphase(this.world);
    this.world.allowSleep = false;
    this.world.defaultContactMaterial.restitution = 0.7;
    this.world.defaultContactMaterial.friction = 0.3;

    // Material definitions
    this.wallMaterial = new CANNON.Material('wall');
    this.ballMaterial = new CANNON.Material('ball');
    this.playerMaterial = new CANNON.Material('player');
    this.floorMaterial = new CANNON.Material('floor');

    // Contact materials
    const ballWall = new CANNON.ContactMaterial(this.ballMaterial, this.wallMaterial, {
      restitution: 1.4, // Extra bouncy walls
      friction: 0.0,
    });
    const ballFloor = new CANNON.ContactMaterial(this.ballMaterial, this.floorMaterial, {
      restitution: 0.5,
      friction: 0.1, // Less floor friction so ball moves fast
    });
    const playerWall = new CANNON.ContactMaterial(this.playerMaterial, this.wallMaterial, {
      restitution: 0.0, // Players do not bounce off walls
      friction: 0.5,
    });
    const playerBall = new CANNON.ContactMaterial(this.playerMaterial, this.ballMaterial, {
      restitution: 1.5, // Ball blasts off players
      friction: 0.0,
    });
    const playerPlayer = new CANNON.ContactMaterial(this.playerMaterial, this.playerMaterial, {
      restitution: 0.0, // Players do not bounce off each other
      friction: 0.5,
    });

    this.world.addContactMaterial(ballWall);
    this.world.addContactMaterial(ballFloor);
    this.world.addContactMaterial(playerWall);
    this.world.addContactMaterial(playerBall);
    this.world.addContactMaterial(playerPlayer);
  }

  /** Create a static box (wall / floor) */
  createStaticBox(halfExtents, position) {
    const shape = new CANNON.Box(new CANNON.Vec3(...halfExtents));
    const body = new CANNON.Body({ mass: 0, material: this.wallMaterial });
    body.addShape(shape);
    body.position.set(...position);
    this.world.addBody(body);
    return body;
  }

  /** Create a static box with rotation */
  createStaticBoxRotated(halfExtents, position, axis, angle) {
    const shape = new CANNON.Box(new CANNON.Vec3(...halfExtents));
    const body = new CANNON.Body({ mass: 0, material: this.wallMaterial });
    body.addShape(shape);
    body.position.set(...position);
    body.quaternion.setFromAxisAngle(new CANNON.Vec3(...axis), angle);
    this.world.addBody(body);
    return body;
  }

  /** Create the floor */
  createFloor(halfExtents, position) {
    const shape = new CANNON.Box(new CANNON.Vec3(...halfExtents));
    const body = new CANNON.Body({ mass: 0, material: this.floorMaterial });
    body.addShape(shape);
    body.position.set(...position);
    this.world.addBody(body);
    return body;
  }

  /** Create a dynamic sphere (ball) */
  createBall(radius, position, mass = 1) {
    const shape = new CANNON.Sphere(radius);
    const body = new CANNON.Body({ mass, material: this.ballMaterial });
    body.addShape(shape);
    body.position.set(...position);
    body.linearDamping = 0.01; // Extremely low friction so it rolls forever
    body.angularDamping = 0.05;
    this.world.addBody(body);
    return body;
  }

  /** Create a dynamic cylinder (player) */
  createPlayer(radius, height, position, mass = 500) {
    // Use a sphere for collision simplicity (cylinder collision can be expensive)
    const shape = new CANNON.Sphere(radius);
    const body = new CANNON.Body({ mass, material: this.playerMaterial });
    body.addShape(shape);
    body.position.set(...position);
    body.linearDamping = 0.4;
    body.angularDamping = 0.8;
    // Prevent tipping over
    body.fixedRotation = true;
    body.updateMassProperties();
    this.world.addBody(body);
    return body;
  }

  step(dt) {
    this.world.step(1 / 60, dt, 3);
  }

  removeBody(body) {
    this.world.removeBody(body);
  }
}
