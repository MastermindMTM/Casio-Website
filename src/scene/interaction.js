import * as THREE from 'three';

const UI_BLOCK_SELECTOR = 'button, a, input, select, textarea, label, [data-ui-interactive]';

export class WatchInteraction {
  constructor(sceneManager, watchRig, watchState, tooltipEl) {
    this.sceneManager = sceneManager;
    this.watchRig = watchRig;
    this.watchState = watchState;
    this.tooltipEl = tooltipEl;

    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();

    // Smooth manual drag rotation state
    this.targetRotX = 0;
    this.targetRotY = 0;
    this.currentRotX = 0;
    this.currentRotY = 0;

    // Subtle mouse-follow 3D watch tilt (never affects manual drag offset)
    this.parallaxTargetX = 0;
    this.parallaxTargetY = 0;
    this.parallaxRotX = 0;
    this.parallaxRotY = 0;

    this.isDragging = false;
    this.dragMoved = false;
    this.activePointerId = null;
    this.startX = 0;
    this.startY = 0;
    this.lastX = 0;
    this.lastY = 0;

    // Touch gesture disambiguation (allow vertical page scroll unless user drags horizontally or directly on the watch)
    this.touchStartedOnWatch = false;
    this.touchAxisLocked = null; // 'rotate' | 'scroll' | null

    this.buttonTargets = [];
    for (const b of watchRig.buttons) {
      if (b.hitMesh) this.buttonTargets.push(b.hitMesh);
      if (b.cap) this.buttonTargets.push(b.cap);
    }

    this._bindEvents();
  }

  _bindEvents() {
    this._onPointerDown = this.handlePointerDown.bind(this);
    this._onPointerMove = this.handlePointerMove.bind(this);
    this._onPointerUp = this.handlePointerUp.bind(this);
    this._onTouchMove = this.handleTouchMove.bind(this);
    this._onDblClick = this.handleDoubleClick.bind(this);

    window.addEventListener('pointerdown', this._onPointerDown);
    window.addEventListener('pointermove', this._onPointerMove);
    window.addEventListener('pointerup', this._onPointerUp);
    window.addEventListener('pointercancel', this._onPointerUp);
    window.addEventListener('touchmove', this._onTouchMove, { passive: false });
    window.addEventListener('dblclick', this._onDblClick);
  }

  _updateNDC(clientX, clientY) {
    this.pointer.x = (clientX / window.innerWidth) * 2 - 1;
    this.pointer.y = -(clientY / window.innerHeight) * 2 + 1;
  }

  _raycastButtons(clientX, clientY) {
    this._updateNDC(clientX, clientY);
    this.raycaster.setFromCamera(this.pointer, this.sceneManager.camera);
    const hits = this.raycaster.intersectObjects(this.buttonTargets, true);
    for (const h of hits) {
      let obj = h.object;
      while (obj) {
        if (obj.userData && obj.userData.buttonId) {
          return {
            id: obj.userData.buttonId,
            label: obj.userData.buttonLabel || obj.userData.buttonId
          };
        }
        obj = obj.parent;
      }
    }
    return null;
  }

  _raycastWatch(clientX, clientY) {
    this._updateNDC(clientX, clientY);
    this.raycaster.setFromCamera(this.pointer, this.sceneManager.camera);
    const hits = this.raycaster.intersectObject(this.watchRig.root, true);
    return hits.length > 0;
  }

  handlePointerDown(e) {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (e.target && e.target.closest && e.target.closest(UI_BLOCK_SELECTOR)) {
      return;
    }

    this.activePointerId = e.pointerId;
    this.startX = e.clientX;
    this.startY = e.clientY;
    this.lastX = e.clientX;
    this.lastY = e.clientY;
    this.dragMoved = false;

    if (e.pointerType === 'touch') {
      this.touchStartedOnWatch = this._raycastWatch(e.clientX, e.clientY);
      this.touchAxisLocked = null;
      this.isDragging = this.touchStartedOnWatch;
    } else {
      this.isDragging = true;
      document.body.classList.add('is-dragging-watch');
    }
  }

  handlePointerMove(e) {
    // Hover detection for 3D watch buttons on desktop
    if (!this.isDragging && e.pointerType === 'mouse') {
      const blocked = e.target && e.target.closest && e.target.closest(UI_BLOCK_SELECTOR);
      const hit = blocked ? null : this._raycastButtons(e.clientX, e.clientY);
      if (hit) {
        this.watchRig.setHoveredButton(hit.id);
        document.body.style.cursor = 'pointer';
        this._showTooltip(hit.label, e.clientX, e.clientY);
      } else {
        if (this.watchRig.hoveredButtonId) {
          this.watchRig.setHoveredButton(null);
        }
        document.body.style.cursor = '';
        this._hideTooltip();
      }
      return;
    }

    if (!this.isDragging || e.pointerId !== this.activePointerId) return;

    const totalDx = e.clientX - this.startX;
    const totalDy = e.clientY - this.startY;
    const dx = e.clientX - this.lastX;
    const dy = e.clientY - this.lastY;
    this.lastX = e.clientX;
    this.lastY = e.clientY;

    if (Math.hypot(totalDx, totalDy) > 6) {
      this.dragMoved = true;
      this._hideTooltip();
    }

    if (e.pointerType === 'touch') {
      if (!this.touchAxisLocked && Math.hypot(totalDx, totalDy) > 8) {
        // Horizontal drag or drag directly started on watch rotates; vertical off-watch scrolls
        if (Math.abs(totalDx) >= Math.abs(totalDy) * 0.85 || this.touchStartedOnWatch) {
          this.touchAxisLocked = 'rotate';
        } else {
          this.touchAxisLocked = 'scroll';
          this.isDragging = false;
          return;
        }
      }
      if (this.touchAxisLocked === 'scroll') return;
    }

    const sensitivity = e.pointerType === 'touch' ? 0.0085 : 0.0068;
    this.targetRotY += dx * sensitivity;
    this.targetRotX = Math.max(-1.15, Math.min(1.15, this.targetRotX + dy * sensitivity));
  }

  handleTouchMove(e) {
    if (this.isDragging && this.touchAxisLocked === 'rotate') {
      e.preventDefault();
    }
  }

  handlePointerUp(e) {
    if (this.activePointerId !== null && e.pointerId !== this.activePointerId) return;

    const wasTap = !this.dragMoved && this.activePointerId !== null;
    this.isDragging = false;
    this.activePointerId = null;
    this.touchAxisLocked = null;
    document.body.classList.remove('is-dragging-watch');

    if (wasTap) {
      const blocked = e.target && e.target.closest && e.target.closest(UI_BLOCK_SELECTOR);
      if (!blocked) {
        const hit = this._raycastButtons(e.clientX, e.clientY);
        if (hit) {
          this.watchState.pressButton(hit.id);
        }
      }
    }
  }

  handleDoubleClick(e) {
    if (e.target && e.target.closest && e.target.closest(UI_BLOCK_SELECTOR)) return;
    if (this._raycastButtons(e.clientX, e.clientY)) return;
    this.resetRotation();
  }

  resetRotation() {
    this.targetRotX = 0;
    this.targetRotY = 0;
  }

  hasUserOffset() {
    return Math.abs(this.targetRotX) > 0.03 || Math.abs(this.targetRotY) > 0.03;
  }

  setPointerParallax(nx, ny) {
    // Gently angle the watch toward the pointer when not actively dragging
    if (this.isDragging) {
      this.parallaxTargetX = 0;
      this.parallaxTargetY = 0;
    } else {
      this.parallaxTargetY = nx * 0.11;
      this.parallaxTargetX = ny * 0.075;
    }
  }

  update(dt) {
    const smooth = 1 - Math.exp(-dt * 11);
    this.currentRotX += (this.targetRotX - this.currentRotX) * smooth;
    this.currentRotY += (this.targetRotY - this.currentRotY) * smooth;

    const parallaxSmooth = 1 - Math.exp(-dt * 7.5);
    this.parallaxRotX += (this.parallaxTargetX - this.parallaxRotX) * parallaxSmooth;
    this.parallaxRotY += (this.parallaxTargetY - this.parallaxRotY) * parallaxSmooth;

    this.sceneManager.watchUserPivot.rotation.x = this.currentRotX + this.parallaxRotX;
    this.sceneManager.watchUserPivot.rotation.y = this.currentRotY + this.parallaxRotY;
  }

  _showTooltip(text, x, y) {
    if (!this.tooltipEl) return;
    this.tooltipEl.textContent = text;
    this.tooltipEl.style.left = `${x + 14}px`;
    this.tooltipEl.style.top = `${y - 12}px`;
    this.tooltipEl.classList.add('visible');
  }

  _hideTooltip() {
    if (!this.tooltipEl) return;
    this.tooltipEl.classList.remove('visible');
  }

  dispose() {
    window.removeEventListener('pointerdown', this._onPointerDown);
    window.removeEventListener('pointermove', this._onPointerMove);
    window.removeEventListener('pointerup', this._onPointerUp);
    window.removeEventListener('pointercancel', this._onPointerUp);
    window.removeEventListener('touchmove', this._onTouchMove);
    window.removeEventListener('dblclick', this._onDblClick);
  }
}
