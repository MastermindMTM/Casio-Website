const INTERACTIVE_UI_SELECTOR =
  'button, a, input, select, textarea, [role="tab"], [role="option"], .nav-dot';

const PUSHER_TAG_MAP = {
  adjust: 'ADJ // PUSH',
  light: 'LGT // LED',
  mode: 'MOD // CYCLE',
  search: 'SRC // EXEC'
};

/**
 * Multi-layered Casio Royale mouse-follow animation system:
 * 1. Spring-damped horology bezel reticle with velocity stretch & micro-telemetry
 * 2. Tapered phosphor ribbon trail + micro-sparks + click sonar ripples on a 2D canvas
 * 3. Ambient dot-grid spotlight & per-card glass specular glare
 * 4. Exposes smoothed normalized coordinates (-1..1) for 3D watch/light parallax
 */
export class MouseFollower {
  constructor(watchState, watchRig, interaction) {
    this.watchState = watchState;
    this.watchRig = watchRig;
    this.interaction = interaction;

    this.enabled = typeof window !== 'undefined';
    this.reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // Pointer state (raw & smoothed)
    this.active = false;
    this.rawX = window.innerWidth * 0.5;
    this.rawY = window.innerHeight * 0.5;
    this.ringX = this.rawX;
    this.ringY = this.rawY;
    this.glowX = this.rawX;
    this.glowY = this.rawY;

    // Normalized parallax coordinates (-1..1), smoothly damped
    this.normX = 0;
    this.normY = 0;
    this.targetNormX = 0;
    this.targetNormY = 0;

    this.bezelAngle = 0;
    this.lastMoveTime = 0;
    this.isHoverUI = false;

    // Trail ribbon, micro-sparks, and click ripples
    this.trail = [];
    this.sparks = [];
    this.ripples = [];
    this.sparkCarry = 0;

    // DOM elements
    this.trailCanvas = document.getElementById('mouse-trail-canvas');
    this.ctx = this.trailCanvas ? this.trailCanvas.getContext('2d') : null;
    this.spotlightEl = document.getElementById('cursor-spotlight');
    this.reticleEl = document.getElementById('cursor-reticle');
    this.bezelSvg = this.reticleEl ? this.reticleEl.querySelector('.reticle-bezel') : null;
    this.telemetryEl = this.reticleEl ? this.reticleEl.querySelector('.reticle-telemetry') : null;
    this.cards = Array.from(document.querySelectorAll('.section-card'));

    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    if (this.enabled) {
      this._resizeCanvas();
      this._bindEvents();
    } else {
      if (this.reticleEl) this.reticleEl.classList.add('disabled');
      if (this.spotlightEl) this.spotlightEl.classList.add('disabled');
      if (this.trailCanvas) this.trailCanvas.style.display = 'none';
    }
  }

  _bindEvents() {
    this._onPointerMove = this._handlePointerMove.bind(this);
    this._onPointerDown = this._handlePointerDown.bind(this);
    this._onPointerLeave = this._handlePointerLeave.bind(this);
    this._onResize = this._resizeCanvas.bind(this);

    window.addEventListener('pointermove', this._onPointerMove, { passive: true });
    window.addEventListener('pointerdown', this._onPointerDown, { passive: true });
    document.addEventListener('mouseleave', this._onPointerLeave);
    window.addEventListener('blur', this._onPointerLeave);
    window.addEventListener('resize', this._onResize);
  }

  _resizeCanvas() {
    if (!this.trailCanvas || !this.ctx) return;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.trailCanvas.width = Math.floor(w * this.dpr);
    this.trailCanvas.height = Math.floor(h * this.dpr);
    this.trailCanvas.style.width = `${w}px`;
    this.trailCanvas.style.height = `${h}px`;
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  _handlePointerMove(e) {
    if (e.pointerType === 'touch') {
      this._handlePointerLeave();
      return;
    }

    const prevX = this.rawX;
    const prevY = this.rawY;
    this.rawX = e.clientX;
    this.rawY = e.clientY;
    this.lastMoveTime = performance.now();

    if (!this.active) {
      this.active = true;
      this.ringX = this.rawX;
      this.ringY = this.rawY;
      this.glowX = this.rawX;
      this.glowY = this.rawY;
      if (this.reticleEl) this.reticleEl.classList.add('visible');
      if (this.spotlightEl) this.spotlightEl.classList.add('visible');
    }

    const w = window.innerWidth || 1;
    const h = window.innerHeight || 1;
    this.targetNormX = (this.rawX / w) * 2 - 1;
    this.targetNormY = (this.rawY / h) * 2 - 1;

    // Detect interactive UI hover
    this.isHoverUI = Boolean(
      e.target && e.target.closest && e.target.closest(INTERACTIVE_UI_SELECTOR)
    );

    // Push point to luminous ribbon trail
    const dist = Math.hypot(this.rawX - prevX, this.rawY - prevY);
    if (dist > 1.2) {
      this.trail.push({
        x: this.rawX,
        y: this.rawY,
        life: 1.0
      });
      if (this.trail.length > 28) {
        this.trail.shift();
      }

      // Spawn crisp retro-digital micro-ticks on brisk cursor sweeps
      this.sparkCarry += dist;
      if (!this.reducedMotion && dist > 7 && this.sparkCarry > 22 && this.sparks.length < 44) {
        this.sparkCarry = 0;
        const moveAngle = Math.atan2(this.rawY - prevY, this.rawX - prevX);
        const spread = (Math.random() - 0.5) * 1.5;
        const speed = 22 + Math.random() * 52;
        this.sparks.push({
          x: this.rawX + (Math.random() - 0.5) * 8,
          y: this.rawY + (Math.random() - 0.5) * 8,
          vx: Math.cos(moveAngle + Math.PI + spread) * speed,
          vy: Math.sin(moveAngle + Math.PI + spread) * speed,
          size: Math.random() > 0.4 ? 2.6 : 3.6,
          life: 1.0,
          decay: 1.65 + Math.random() * 1.0,
          isAmber: Math.random() > 0.3
        });
      }
    }

    // Update per-card specular spotlight coordinates
    for (let i = 0; i < this.cards.length; i++) {
      const card = this.cards[i];
      const rect = card.getBoundingClientRect();
      const pad = 160;
      const near =
        this.rawX >= rect.left - pad &&
        this.rawX <= rect.right + pad &&
        this.rawY >= rect.top - pad &&
        this.rawY <= rect.bottom + pad;

      if (near) {
        card.style.setProperty('--card-mx', `${(this.rawX - rect.left).toFixed(1)}px`);
        card.style.setProperty('--card-my', `${(this.rawY - rect.top).toFixed(1)}px`);
        card.classList.add('is-lit');
      } else if (card.classList.contains('is-lit')) {
        card.classList.remove('is-lit');
      }
    }
  }

  _handlePointerDown(e) {
    if (e.pointerType === 'touch') return;

    this.ripples.push({
      x: e.clientX,
      y: e.clientY,
      radius: 10,
      maxRadius: this.watchRig && this.watchRig.hoveredButtonId ? 76 : 60,
      life: 1.0,
      isAccent: Boolean(
        (this.watchRig && this.watchRig.hoveredButtonId) || this.isHoverUI
      )
    });

    if (this.reticleEl) {
      this.reticleEl.classList.remove('is-pulse');
      // Force reflow so rapid clicks re-trigger pulse
      void this.reticleEl.offsetWidth;
      this.reticleEl.classList.add('is-pulse');
    }
  }

  _handlePointerLeave() {
    this.active = false;
    this.isHoverUI = false;
    this.targetNormX = 0;
    this.targetNormY = 0;

    if (this.reticleEl) this.reticleEl.classList.remove('visible');
    if (this.spotlightEl) this.spotlightEl.classList.remove('visible');
    for (let i = 0; i < this.cards.length; i++) {
      this.cards[i].classList.remove('is-lit');
    }
  }

  update(dt, elapsedSec) {
    // Always smooth normalized parallax coordinates (even when returning to 0 on leave)
    const normEase = 1 - Math.exp(-dt * 6.5);
    this.normX += (this.targetNormX - this.normX) * normEase;
    this.normY += (this.targetNormY - this.normY) * normEase;

    if (!this.enabled) return;

    const prevRingX = this.ringX;
    const prevRingY = this.ringY;

    const ringEase = 1 - Math.exp(-dt * 14);
    const glowEase = 1 - Math.exp(-dt * 7.5);
    this.ringX += (this.rawX - this.ringX) * ringEase;
    this.ringY += (this.rawY - this.ringY) * ringEase;
    this.glowX += (this.rawX - this.glowX) * glowEase;
    this.glowY += (this.rawY - this.glowY) * glowEase;

    const dx = this.ringX - prevRingX;
    const dy = this.ringY - prevRingY;
    const stepDist = Math.hypot(dx, dy);
    const speed = dt > 0 ? stepDist / dt : 0;

    // Spin bezel slowly at rest + faster proportional to cursor movement
    this.bezelAngle = (this.bezelAngle + dt * 14 + stepDist * 0.65) % 360;

    // Update ambient background spotlight
    if (this.spotlightEl && this.active) {
      this.spotlightEl.style.transform = `translate3d(${this.glowX.toFixed(1)}px, ${this.glowY.toFixed(1)}px, 0) translate(-50%, -50%)`;
    }

    // Update precision horology reticle
    if (this.reticleEl && this.active) {
      const hoveredPusher = this.watchRig ? this.watchRig.hoveredButtonId : null;
      const isDragging = Boolean(this.interaction && this.interaction.isDragging);

      this.reticleEl.classList.toggle('is-hover-ui', this.isHoverUI && !isDragging);
      this.reticleEl.classList.toggle('is-hover-pusher', Boolean(hoveredPusher) && !isDragging);
      this.reticleEl.classList.toggle('is-dragging', isDragging);

      // Velocity-reactive subtle stretch along travel vector
      const stretch = Math.min(0.22, speed / 4200);
      const scaleX = 1 + stretch;
      const scaleY = 1 - stretch * 0.55;
      const moveDeg = stepDist > 0.35 ? (Math.atan2(dy, dx) * 180) / Math.PI : 0;

      this.reticleEl.style.transform = `translate3d(${this.ringX.toFixed(2)}px, ${this.ringY.toFixed(2)}px, 0)`;

      if (this.bezelSvg) {
        if (stretch > 0.015 && !hoveredPusher && !this.isHoverUI && !isDragging) {
          this.bezelSvg.style.transform = `rotate(${moveDeg.toFixed(1)}deg) scale(${scaleX.toFixed(3)}, ${scaleY.toFixed(3)}) rotate(${(this.bezelAngle - moveDeg).toFixed(1)}deg)`;
        } else {
          this.bezelSvg.style.transform = `rotate(${this.bezelAngle.toFixed(1)}deg)`;
        }
      }

      // Micro telemetry readout beside reticle
      if (this.telemetryEl) {
        const idleMs = performance.now() - this.lastMoveTime;
        if (isDragging) {
          this.telemetryEl.textContent = 'ROTATE 360°';
          this.telemetryEl.classList.add('active');
        } else if (hoveredPusher) {
          this.telemetryEl.textContent = PUSHER_TAG_MAP[hoveredPusher] || 'PUSH';
          this.telemetryEl.classList.add('active');
        } else if (idleMs < 950) {
          const az = Math.round(this.normX * 180);
          const el = Math.round(-this.normY * 90);
          const azStr = `${az >= 0 ? '+' : '-'}${String(Math.abs(az)).padStart(3, '0')}°`;
          const elStr = `${el >= 0 ? '+' : '-'}${String(Math.abs(el)).padStart(2, '0')}°`;
          this.telemetryEl.textContent = `${azStr} ${elStr}`;
          this.telemetryEl.classList.add('active');
        } else {
          this.telemetryEl.classList.remove('active');
        }
      }
    }

    // Draw 2D canvas phosphor ribbon, sparks, and sonar ripples
    this._renderCanvas(dt, elapsedSec);
  }

  _renderCanvas(dt) {
    if (!this.ctx || !this.trailCanvas) return;
    const ctx = this.ctx;
    const w = window.innerWidth;
    const h = window.innerHeight;
    ctx.clearRect(0, 0, w, h);

    const led = this.watchState ? this.watchState.ledIntensity : 0;
    const isLight =
      document.documentElement.getAttribute('data-theme') === 'light' && led < 0.25;

    // Blend base trail palette from dark-mode sage or light-mode horology olive toward amber LED
    const baseR = isLight ? 56 : 179;
    const baseG = isLight ? 80 : 194;
    const baseB = isLight ? 50 : 160;
    const amberR = isLight ? 212 : 255;
    const amberG = isLight ? 106 : 156;
    const amberB = isLight ? 0 : 42;

    const sageR = Math.round(baseR + (amberR - baseR) * led);
    const sageG = Math.round(baseG + (amberG - baseG) * led);
    const sageB = Math.round(baseB + (amberB - baseB) * led);

    // 1. Decay & draw luminous tapered ribbon trail
    for (let i = this.trail.length - 1; i >= 0; i--) {
      this.trail[i].life -= dt * 2.5;
      if (this.trail[i].life <= 0) {
        this.trail.splice(i, 1);
      }
    }

    if (this.trail.length > 2) {
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (let i = 1; i < this.trail.length; i++) {
        const p0 = this.trail[i - 1];
        const p1 = this.trail[i];
        const ratio = i / this.trail.length;
        const alpha = Math.max(0, p1.life) * ratio * (0.48 + led * 0.24);
        if (alpha <= 0.005) continue;

        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.lineWidth = 1.0 + ratio * 3.0;
        ctx.strokeStyle =
          led > 0.25 || ratio > 0.62
            ? `rgba(${amberR}, ${amberG}, ${amberB}, ${alpha.toFixed(3)})`
            : `rgba(${sageR}, ${sageG}, ${sageB}, ${alpha.toFixed(3)})`;
        ctx.stroke();
      }
    }

    // 2. Update & draw crisp pixel/diamond micro-sparks
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.life -= dt * s.decay;
      if (s.life <= 0) {
        this.sparks.splice(i, 1);
        continue;
      }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vx *= Math.pow(0.18, dt);
      s.vy *= Math.pow(0.18, dt);

      const alpha = s.life * (0.85 + led * 0.15);
      const sz = s.size * (0.55 + s.life * 0.45);
      ctx.fillStyle =
        s.isAmber || led > 0.35
          ? `rgba(${amberR}, ${Math.min(255, amberG + 18)}, ${Math.min(255, amberB + 24)}, ${alpha.toFixed(3)})`
          : `rgba(${sageR}, ${sageG}, ${sageB}, ${alpha.toFixed(3)})`;
      ctx.fillRect(s.x - sz * 0.5, s.y - sz * 0.5, sz, sz);
    }

    // 3. Update & draw click horology sonar ripples
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const r = this.ripples[i];
      r.life -= dt * 1.75;
      if (r.life <= 0) {
        this.ripples.splice(i, 1);
        continue;
      }
      const easeOut = 1 - Math.pow(1 - (1 - r.life), 3);
      const radius = r.radius + (r.maxRadius - r.radius) * easeOut;
      const alpha = r.life * 0.78;

      const strokeColor =
        r.isAccent || led > 0.3
          ? `rgba(${amberR}, ${amberG}, ${amberB}, ${alpha.toFixed(3)})`
          : `rgba(${sageR}, ${sageG}, ${sageB}, ${alpha.toFixed(3)})`;

      ctx.beginPath();
      ctx.arc(r.x, r.y, radius, 0, Math.PI * 2);
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = strokeColor;
      ctx.stroke();

      // Four miniature cardinal watch ticks on the expanding sonar ring
      const tickLen = 5.5 * r.life;
      ctx.beginPath();
      for (let t = 0; t < 4; t++) {
        const a = (t * Math.PI) / 2;
        const c = Math.cos(a);
        const s = Math.sin(a);
        ctx.moveTo(r.x + c * (radius - tickLen), r.y + s * (radius - tickLen));
        ctx.lineTo(r.x + c * (radius + tickLen), r.y + s * (radius + tickLen));
      }
      ctx.stroke();
    }
  }

  dispose() {
    if (!this.enabled) return;
    window.removeEventListener('pointermove', this._onPointerMove);
    window.removeEventListener('pointerdown', this._onPointerDown);
    document.removeEventListener('mouseleave', this._onPointerLeave);
    window.removeEventListener('blur', this._onPointerLeave);
    window.removeEventListener('resize', this._onResize);
  }
}
