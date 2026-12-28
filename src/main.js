import { WatchState } from './watch/watchState.js';
import { WatchScreenCanvas } from './watch/screenCanvas.js';
import { loadWatchModel } from './watch/watchLoader.js';
import { SceneManager } from './scene/sceneManager.js';
import { WatchInteraction } from './scene/interaction.js';
import { ScrollDirector } from './scene/scrollDirector.js';
import { ShowcaseControls } from './ui/controls.js';
import { MouseFollower } from './ui/mouseFollower.js';

async function init() {
  const canvas = document.getElementById('watch-canvas');
  const tooltipEl = document.getElementById('watch-tooltip');
  const modelBadge = document.getElementById('model-source-badge');

  const watchState = new WatchState();
  const screenCanvas = new WatchScreenCanvas(1024);
  const sceneManager = new SceneManager(canvas);

  // Initial LCD draw before first frame
  screenCanvas.update(watchState, performance.now());

  // Load /models/watch.glb if present, else build procedural AE-1200WH watch
  const watchRig = await loadWatchModel(screenCanvas);
  sceneManager.attachWatch(watchRig.root);

  if (modelBadge) {
    modelBadge.textContent = watchRig.isCustomGlb
      ? '3D Model: /models/watch.glb · Live Canvas LCD'
      : '3D Model: Procedural AE-1200WH (45 × 42.1 × 12.5 mm)';
  }

  // Trigger physical 3D button press animations whenever a button is pressed
  watchState.onButtonPress((buttonId) => {
    watchRig.triggerButtonAnim(buttonId);
  });

  // Wire pointer/touch drag rotation & 3D button raycasting
  const interaction = new WatchInteraction(sceneManager, watchRig, watchState, tooltipEl);

  // Wire GSAP ScrollTrigger choreography across the 5 sections
  let controls = null;
  const scrollDirector = new ScrollDirector(sceneManager, watchState, (sectionId) => {
    if (controls) controls.setActiveSection(sectionId);
  });

  // Wire on-page controls (including Dark / Light theme switching)
  controls = new ShowcaseControls(watchState, interaction, scrollDirector, (theme) => {
    sceneManager.setTheme(theme);
  });

  // Wire precision mouse-follow reticle, phosphor trail, card glare & 3D parallax
  const mouseFollower = new MouseFollower(watchState, watchRig, interaction);

  // Expose minimal debug handle for automated inspection/testing
  window.__CASIO_SHOWCASE__ = {
    watchState,
    watchRig,
    sceneManager,
    interaction,
    scrollDirector,
    mouseFollower,
    setTheme: (theme) => controls.setTheme(theme)
  };

  // Main animation loop
  let lastTime = performance.now();
  const startTime = lastTime;

  function animate(now) {
    requestAnimationFrame(animate);

    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    const elapsedSec = (now - startTime) / 1000;

    watchState.tick(now, dt);
    screenCanvas.update(watchState, now);

    watchRig.updateLed(watchState.ledIntensity);
    watchRig.update(dt);
    sceneManager.setDimFactor(watchState.ledIntensity);

    mouseFollower.update(dt, elapsedSec);
    interaction.setPointerParallax(mouseFollower.normX, mouseFollower.normY);
    sceneManager.setPointerParallax(mouseFollower.normX, mouseFollower.normY);

    scrollDirector.update(dt, elapsedSec);
    interaction.update(dt);
    controls.updateLiveReadouts();

    sceneManager.render();
  }

  requestAnimationFrame(animate);
}

init().catch((err) => {
  console.error('Failed to initialize Casio Royale 3D Showcase:', err);
});
