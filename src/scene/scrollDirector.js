import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

/**
 * Coordinates a single deterministic GSAP ScrollTrigger master timeline across all 5 sections.
 * Guarantees clean reversible transitions even when jumping directly between sections.
 */
export class ScrollDirector {
  constructor(sceneManager, watchState, onSectionChange) {
    this.sceneManager = sceneManager;
    this.watchState = watchState;
    this.onSectionChange = onSectionChange;

    this.activeSection = 'hero';
    this.heroSpinAngle = 0;

    // Animated pose proxy driven by the single master timeline
    this.pose = {
      camX: 0,
      camY: 0,
      camZ: 11.4,
      stageX: 1.85,
      stageY: 0,
      stageZ: 0,
      rotX: 0.08,
      rotY: -0.24,
      rotZ: -0.03,
      idleWeight: 1
    };

    this._setup();
  }

  _getPoses(isMobile) {
    if (isMobile) {
      return {
        hero: {
          camX: 0, camY: 0, camZ: 16.0,
          stageX: 0, stageY: 2.35, stageZ: 0,
          rotX: 0.07, rotY: -0.18, rotZ: -0.02,
          idleWeight: 1
        },
        worldTime: {
          camX: 0.16, camY: 0.18, camZ: 12.6,
          stageX: 0, stageY: 1.95, stageZ: 0,
          rotX: 0.03, rotY: -0.04, rotZ: 0,
          idleWeight: 0
        },
        led: {
          camX: 0, camY: 0, camZ: 13.4,
          stageX: 0, stageY: 2.0, stageZ: 0,
          rotX: -0.07, rotY: 0.30, rotZ: 0.02,
          idleWeight: 0
        },
        chrono: {
          camX: 0, camY: 0, camZ: 13.0,
          stageX: 0, stageY: 2.05, stageZ: 0,
          rotX: 0.01, rotY: 0.0, rotZ: 0,
          idleWeight: 0
        },
        durability: {
          camX: 0, camY: 0, camZ: 15.2,
          stageX: 0, stageY: 2.1, stageZ: 0,
          rotX: 0.14, rotY: Math.PI * 0.92, rotZ: -0.03,
          idleWeight: 0
        }
      };
    }

    // Desktop split-stage framing
    return {
      hero: {
        camX: 0, camY: 0, camZ: 14.2,
        stageX: 2.15, stageY: 0.0, stageZ: 0,
        rotX: 0.08, rotY: -0.28, rotZ: -0.03,
        idleWeight: 1
      },
      worldTime: {
        camX: 0.25, camY: 0.22, camZ: 7.4,
        stageX: -1.3, stageY: -0.05, stageZ: 0,
        rotX: 0.04, rotY: 0.08, rotZ: 0,
        idleWeight: 0
      },
      led: {
        camX: 0, camY: 0, camZ: 8.2,
        stageX: 1.5, stageY: 0.0, stageZ: 0,
        rotX: -0.08, rotY: -0.32, rotZ: 0.03,
        idleWeight: 0
      },
      chrono: {
        camX: 0, camY: 0, camZ: 8.2,
        stageX: -1.55, stageY: 0.0, stageZ: 0,
        rotX: 0.01, rotY: 0.03, rotZ: 0,
        idleWeight: 0
      },
      durability: {
        camX: 0, camY: 0, camZ: 10.2,
        stageX: 1.65, stageY: 0.05, stageZ: 0,
        rotX: 0.14, rotY: Math.PI * 0.94, rotZ: -0.04,
        idleWeight: 0
      }
    };
  }

  _setup() {
    const mm = gsap.matchMedia();

    const buildForBreakpoint = (isMobile) => {
      const p = this._getPoses(isMobile);

      // Start at Hero pose
      Object.assign(this.pose, p.hero);

      // Single master timeline across the entire scrollable container:
      // 100% deterministic and reversible at every scroll position (0.0 -> 1.0)
      const masterTl = gsap.timeline({
        defaults: { ease: 'power1.inOut', duration: 1 },
        scrollTrigger: {
          trigger: '.sections-container',
          start: 'top top',
          end: 'bottom bottom',
          scrub: 0.75
        }
      });

      masterTl
        .to(this.pose, { ...p.worldTime })
        .to(this.pose, { ...p.led })
        .to(this.pose, { ...p.chrono })
        .to(this.pose, { ...p.durability });

      // Active section listeners for nav dots & contextual watch mode
      const sections = [
        { id: 'hero', el: '#section-hero' },
        { id: 'worldTime', el: '#section-world-time' },
        { id: 'led', el: '#section-led' },
        { id: 'chrono', el: '#section-chrono' },
        { id: 'durability', el: '#section-durability' }
      ];

      sections.forEach(({ id, el }) => {
        ScrollTrigger.create({
          trigger: el,
          start: 'top 55%',
          end: 'bottom 45%',
          onEnter: () => this._handleSectionActive(id),
          onEnterBack: () => this._handleSectionActive(id)
        });
      });

      // Subtle card entrance reveals
      gsap.utils.toArray('.section-card').forEach((card) => {
        gsap.fromTo(
          card,
          { y: 22, opacity: 0.85 },
          {
            y: 0,
            opacity: 1,
            duration: 0.6,
            ease: 'power2.out',
            scrollTrigger: {
              trigger: card,
              start: 'top 88%',
              toggleActions: 'play none none reverse'
            }
          }
        );
      });
    };

    mm.add('(max-width: 900px)', () => buildForBreakpoint(true));
    mm.add('(min-width: 901px)', () => buildForBreakpoint(false));
    this.mm = mm;
  }

  _handleSectionActive(id) {
    if (this.activeSection === id) return;
    this.activeSection = id;

    if (id === 'worldTime' && this.watchState.mode !== 'WT') {
      this.watchState.setMode('WT');
    } else if (id === 'chrono' && this.watchState.mode === 'WT') {
      this.watchState.setMode('STW');
    }

    if (this.onSectionChange) {
      this.onSectionChange(id);
    }
  }

  resetHeroSpin() {
    this.heroSpinAngle = 0;
  }

  update(dt, elapsedSec) {
    const { camera, watchStage, watchScrollPivot } = this.sceneManager;

    // Gentle continuous hero rotation that smoothly unwinds to 0 on scroll
    if (this.pose.idleWeight > 0.01) {
      this.heroSpinAngle = (this.heroSpinAngle + dt * 0.32 * this.pose.idleWeight) % (Math.PI * 2);
    }
    // Gentle ±28° showcase sway in Hero so the live face stays front-and-center while slowly rotating
    const idleYaw = Math.sin(this.heroSpinAngle) * 0.48 * this.pose.idleWeight;
    const idleFloatY = Math.sin(elapsedSec * 1.4) * 0.08 * this.pose.idleWeight;

    camera.position.set(this.pose.camX, this.pose.camY, this.pose.camZ);
    camera.lookAt(this.pose.camX * 0.25, this.pose.camY * 0.25, 0);

    watchStage.position.set(this.pose.stageX, this.pose.stageY + idleFloatY, this.pose.stageZ);

    watchScrollPivot.rotation.set(
      this.pose.rotX,
      this.pose.rotY + idleYaw,
      this.pose.rotZ
    );
  }

  refresh() {
    ScrollTrigger.refresh();
  }

  dispose() {
    if (this.mm) this.mm.revert();
  }
}
