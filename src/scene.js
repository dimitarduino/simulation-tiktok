import * as THREE from 'three';

/**
 * Creates and manages the Three.js scene, camera, renderer, and lighting.
 */
export class SceneManager {
  constructor(container) {
    this.container = container;
    this.ASPECT = 9 / 16; // Portrait 9:16

    // Scene
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x0a0e17, 0.012);

    // Calculate portrait canvas size
    const { w, h } = this._calcSize();

    // Renderer — fixed portrait resolution
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      preserveDrawingBuffer: true, // needed for video recording
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.2;
    container.appendChild(this.renderer.domElement);

    // Camera — top-down angled for portrait TikTok view
    this.camera = new THREE.PerspectiveCamera(
      55,
      this.ASPECT,
      0.1,
      200
    );
    this.camera.position.set(0, 32, 16);
    this.camera.lookAt(0, 0, 1);

    // Lighting
    this._setupLights();

    // Background
    this._setupBackground();

    // Handle resize
    window.addEventListener('resize', () => this._onResize());
  }

  _calcSize() {
    const maxH = window.innerHeight - 20;
    const h = maxH;
    const w = Math.floor(h * this.ASPECT);
    return { w, h };
  }

  _setupLights() {
    // Ambient
    const ambient = new THREE.AmbientLight(0x334466, 1.5);
    this.scene.add(ambient);

    // Main directional light (sun)
    const dirLight = new THREE.DirectionalLight(0xffffff, 2.5);
    dirLight.position.set(10, 25, 10);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.width = 2048;
    dirLight.shadow.mapSize.height = 2048;
    dirLight.shadow.camera.near = 1;
    dirLight.shadow.camera.far = 60;
    dirLight.shadow.camera.left = -20;
    dirLight.shadow.camera.right = 20;
    dirLight.shadow.camera.top = 20;
    dirLight.shadow.camera.bottom = -20;
    this.scene.add(dirLight);

    // Fill light
    const fillLight = new THREE.DirectionalLight(0x4488ff, 0.8);
    fillLight.position.set(-10, 15, -5);
    this.scene.add(fillLight);

    // Rim light for drama
    const rimLight = new THREE.PointLight(0x7c4dff, 1.5, 50);
    rimLight.position.set(0, 20, -15);
    this.scene.add(rimLight);

    // Goal line accent lights
    const goalLight1 = new THREE.PointLight(0x00e5ff, 2, 15);
    goalLight1.position.set(0, 5, -14);
    this.scene.add(goalLight1);

    const goalLight2 = new THREE.PointLight(0xff1744, 2, 15);
    goalLight2.position.set(0, 5, 14);
    this.scene.add(goalLight2);
  }

  _setupBackground() {
    // Dark gradient skybox using a large sphere
    const skyGeo = new THREE.SphereGeometry(80, 32, 32);
    const skyMat = new THREE.ShaderMaterial({
      uniforms: {
        topColor: { value: new THREE.Color(0x0a0e17) },
        bottomColor: { value: new THREE.Color(0x1a1a3e) },
      },
      vertexShader: `
        varying vec3 vWorldPosition;
        void main() {
          vec4 worldPosition = modelMatrix * vec4(position, 1.0);
          vWorldPosition = worldPosition.xyz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 bottomColor;
        varying vec3 vWorldPosition;
        void main() {
          float h = normalize(vWorldPosition).y;
          gl_FragColor = vec4(mix(bottomColor, topColor, max(h, 0.0)), 1.0);
        }
      `,
      side: THREE.BackSide,
    });
    const sky = new THREE.Mesh(skyGeo, skyMat);
    this.scene.add(sky);
  }

  _onResize() {
    const { w, h } = this._calcSize();
    this.camera.aspect = this.ASPECT;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }

  get canvas() {
    return this.renderer.domElement;
  }
}
