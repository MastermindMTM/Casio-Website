import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export class SceneManager {
  constructor(canvas) {
    this.canvas = canvas;

    this.scene = new THREE.Scene();

    this.camera = new THREE.PerspectiveCamera(
      34,
      window.innerWidth / window.innerHeight,
      0.1,
      100
    );
    this.camera.position.set(0, 0, 10.8);

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance'
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    // Studio environment map for crisp metallic reflections
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envRT = pmrem.fromScene(roomEnv, 0.04);
    this.scene.environment = this.envRT.texture;
    roomEnv.dispose();
    pmrem.dispose();

    // 3-point studio lighting
    this.hemiLight = new THREE.HemisphereLight(0xdce8ff, 0x10141c, 0.55);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xfff5e8, 1.85);
    this.keyLight.position.set(5.5, 6.5, 8.0);
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(0x7cb8ff, 1.15);
    this.rimLight.position.set(-7.0, 2.5, -5.5);
    this.scene.add(this.rimLight);

    this.fillLight = new THREE.DirectionalLight(0xdbe7ff, 0.55);
    this.fillLight.position.set(-4.0, -4.0, 5.0);
    this.scene.add(this.fillLight);

    // Base studio light positions for dynamic mouse-follow specular glint
    this.baseKeyPos = this.keyLight.position.clone();
    this.baseRimPos = this.rimLight.position.clone();

    // Base intensities for smooth night-dimming during LED showcase (adjusted per dark/light theme)
    this.theme = 'dark';
    this.baseLights = {
      hemi: 0.55,
      key: 1.85,
      rim: 1.15,
      fill: 0.55,
      envIntensity: 0.85
    };
    this.scene.environmentIntensity = this.baseLights.envIntensity;

    // Nested pivot hierarchy so GSAP scroll, idle hero spin, and user drag never clash
    this.watchStage = new THREE.Group();
    this.watchStage.name = 'watch_stage';
    this.watchScrollPivot = new THREE.Group();
    this.watchScrollPivot.name = 'watch_scroll_pivot';
    this.watchUserPivot = new THREE.Group();
    this.watchUserPivot.name = 'watch_user_pivot';

    this.watchStage.add(this.watchScrollPivot);
    this.watchScrollPivot.add(this.watchUserPivot);
    this.scene.add(this.watchStage);

    this._onResize = this.resize.bind(this);
    window.addEventListener('resize', this._onResize);
  }

  attachWatch(watchRoot) {
    this.watchUserPivot.clear();
    this.watchUserPivot.add(watchRoot);
  }

  setTheme(theme) {
    this.theme = theme === 'light' ? 'light' : 'dark';
    if (this.theme === 'light') {
      // Bright daylight studio lighting for crisp steel & matte bezel contrast on light canvas
      this.baseLights = {
        hemi: 0.92,
        key: 2.1,
        rim: 0.95,
        fill: 0.85,
        envIntensity: 1.02
      };
      this.hemiLight.color.setHex(0xffffff);
      this.hemiLight.groundColor.setHex(0xc8d2e0);
      this.rimLight.color.setHex(0x9bc4f2);
      this.renderer.toneMappingExposure = 1.08;
    } else {
      // Moody dark studio lighting
      this.baseLights = {
        hemi: 0.55,
        key: 1.85,
        rim: 1.15,
        fill: 0.55,
        envIntensity: 0.85
      };
      this.hemiLight.color.setHex(0xdce8ff);
      this.hemiLight.groundColor.setHex(0x10141c);
      this.rimLight.color.setHex(0x7cb8ff);
      this.renderer.toneMappingExposure = 1.12;
    }
  }

  setDimFactor(ledIntensity) {
    // Dim studio lighting smoothly when LED amber mode is active
    const factor = 1 - ledIntensity * 0.78;
    this.hemiLight.intensity = this.baseLights.hemi * factor;
    this.keyLight.intensity = this.baseLights.key * factor;
    this.rimLight.intensity = this.baseLights.rim * (1 - ledIntensity * 0.55);
    this.fillLight.intensity = this.baseLights.fill * factor;
    this.scene.environmentIntensity = this.baseLights.envIntensity * (1 - ledIntensity * 0.72);
  }

  setPointerParallax(nx, ny) {
    // Subtly sweep key & rim lights with the cursor for live metallic & crystal reflections
    this.keyLight.position.set(
      this.baseKeyPos.x + nx * 2.4,
      this.baseKeyPos.y - ny * 1.9,
      this.baseKeyPos.z
    );
    this.rimLight.position.set(
      this.baseRimPos.x - nx * 1.8,
      this.baseRimPos.y + ny * 1.4,
      this.baseRimPos.z
    );
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    window.removeEventListener('resize', this._onResize);
    this.envRT.dispose();
    this.renderer.dispose();
  }
}
