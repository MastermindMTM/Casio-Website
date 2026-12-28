import {
  WORLD_CITIES,
  TIMER_PRESETS,
  formatStopwatch,
  formatTimer
} from '../watch/watchState.js';

export class ShowcaseControls {
  constructor(watchState, interaction, scrollDirector, onThemeChange) {
    this.watchState = watchState;
    this.interaction = interaction;
    this.scrollDirector = scrollDirector;
    this.onThemeChange = onThemeChange;

    // Cache DOM elements
    this.hudLiveReadout = document.getElementById('hud-live-readout');
    this.btnThemeToggle = document.getElementById('btn-theme-toggle');
    this.themeToggleLabel = document.getElementById('theme-toggle-label');
    this.btnResetView = document.getElementById('btn-reset-view');
    this.cityGrid = document.getElementById('city-grid');
    this.wtCityName = document.getElementById('wt-city-name');
    this.wtActiveOffset = document.getElementById('wt-active-offset');
    this.wtLiveClock = document.getElementById('wt-live-clock');
    this.btnFormatToggle = document.getElementById('btn-format-toggle');
    this.formatLabel = document.getElementById('format-label');

    this.btnLedToggle = document.getElementById('btn-led-toggle');
    this.btnLedLabel = document.getElementById('btn-led-label');
    this.ledStatusText = document.getElementById('led-status-text');

    this.chronoLastAction = document.getElementById('chrono-last-action');
    this.tabStw = document.getElementById('tab-stw');
    this.tabTmr = document.getElementById('tab-tmr');
    this.panelStw = document.getElementById('panel-stw');
    this.panelTmr = document.getElementById('panel-tmr');

    this.stwStateBadge = document.getElementById('stw-state-badge');
    this.stwReadout = document.getElementById('stw-readout');
    this.btnStwStart = document.getElementById('btn-stw-start');
    this.btnStwLap = document.getElementById('btn-stw-lap');
    this.btnStwReset = document.getElementById('btn-stw-reset');
    this.stwLapsList = document.getElementById('stw-laps-list');

    this.tmrStateBadge = document.getElementById('tmr-state-badge');
    this.tmrReadout = document.getElementById('tmr-readout');
    this.tmrPresetsEl = document.getElementById('tmr-presets');
    this.btnTmrStart = document.getElementById('btn-tmr-start');
    this.btnTmrReset = document.getElementById('btn-tmr-reset');

    this.navDots = Array.from(document.querySelectorAll('.nav-dot'));

    this._buildCityButtons();
    this._buildTimerPresets();
    this._bindEvents();
    this._initTheme();
    this.syncStaticUI();
  }

  _initTheme() {
    let initial = document.documentElement.getAttribute('data-theme');
    if (initial !== 'light' && initial !== 'dark') {
      try {
        initial = localStorage.getItem('casio-royale-theme') || 'dark';
      } catch {
        initial = 'dark';
      }
    }
    this.setTheme(initial === 'light' ? 'light' : 'dark', false);
  }

  setTheme(theme, persist = true) {
    const mode = theme === 'light' ? 'light' : 'dark';
    this.theme = mode;
    document.documentElement.setAttribute('data-theme', mode);

    if (persist) {
      try {
        localStorage.setItem('casio-royale-theme', mode);
      } catch {
        // Ignore storage errors in private browsing
      }
    }

    if (this.btnThemeToggle) {
      const isLight = mode === 'light';
      this.btnThemeToggle.setAttribute('aria-pressed', String(isLight));
      this.btnThemeToggle.setAttribute(
        'aria-label',
        isLight ? 'Switch to dark mode' : 'Switch to light mode'
      );
      if (this.themeToggleLabel) {
        this.themeToggleLabel.textContent = isLight ? 'DARK' : 'LIGHT';
      }
    }

    if (this.onThemeChange) {
      this.onThemeChange(mode);
    }
  }

  toggleTheme() {
    this.setTheme(this.theme === 'light' ? 'dark' : 'light');
  }

  _buildCityButtons() {
    this.cityButtons = new Map();
    this.cityGrid.innerHTML = '';

    for (const city of WORLD_CITIES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'city-btn';
      btn.dataset.city = city.code;
      btn.setAttribute('role', 'option');
      btn.innerHTML = `
        <span class="city-code">${city.code}</span>
        <span class="city-sub">${city.name}</span>
      `;
      btn.addEventListener('click', () => {
        this.watchState.selectCityByCode(city.code);
      });
      this.cityGrid.appendChild(btn);
      this.cityButtons.set(city.code, btn);
    }
  }

  _buildTimerPresets() {
    this.presetButtons = new Map();
    this.tmrPresetsEl.innerHTML = '';

    for (const preset of TIMER_PRESETS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'preset-btn';
      btn.textContent = preset.label;
      btn.dataset.seconds = String(preset.seconds);
      btn.addEventListener('click', () => {
        this.watchState.tmrSetDuration(preset.seconds);
      });
      this.tmrPresetsEl.appendChild(btn);
      this.presetButtons.set(preset.seconds, btn);
    }
  }

  _bindEvents() {
    if (this.btnThemeToggle) {
      this.btnThemeToggle.addEventListener('click', () => {
        this.toggleTheme();
      });
    }

    this.btnResetView.addEventListener('click', () => {
      this.interaction.resetRotation();
      if (this.scrollDirector) {
        this.scrollDirector.resetHeroSpin();
      }
    });

    this.btnFormatToggle.addEventListener('click', () => {
      this.watchState.toggle24Hour();
    });

    this.btnLedToggle.addEventListener('click', () => {
      this.watchState.toggleLed();
    });

    this.tabStw.addEventListener('click', () => {
      this.watchState.setMode('STW');
    });

    this.tabTmr.addEventListener('click', () => {
      this.watchState.setMode('TMR');
    });

    this.btnStwStart.addEventListener('click', () => {
      this.watchState.stwStartStop();
    });

    this.btnStwLap.addEventListener('click', () => {
      this.watchState.stwLapOrReset();
    });

    this.btnStwReset.addEventListener('click', () => {
      this.watchState.stwReset();
    });

    this.btnTmrStart.addEventListener('click', () => {
      this.watchState.tmrStartStop();
    });

    this.btnTmrReset.addEventListener('click', () => {
      this.watchState.tmrReset();
    });

    this.watchState.subscribe(() => {
      this.syncStaticUI();
    });
  }

  setActiveSection(sectionId) {
    for (const dot of this.navDots) {
      dot.classList.toggle('active', dot.dataset.section === sectionId);
    }
  }

  syncStaticUI() {
    const s = this.watchState;
    const city = s.currentCity;

    // World Time buttons & labels
    this.wtCityName.textContent = `${city.name.toUpperCase()} (${city.code})`;
    this.wtActiveOffset.textContent = city.label;
    this.formatLabel.textContent = s.is24Hour ? '24H' : '12H';

    for (const [code, btn] of this.cityButtons) {
      const active = code === city.code;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    }

    // LED Light & Page Dim state
    document.body.classList.toggle('led-dim-active', s.ledOn);
    this.btnLedToggle.classList.toggle('active', s.ledOn);
    this.btnLedToggle.setAttribute('aria-pressed', String(s.ledOn));
    this.btnLedLabel.textContent = s.ledOn ? 'Turn Off Amber LED' : 'Activate Amber LED';
    this.ledStatusText.textContent = s.ledOn ? 'NIGHT MODE · AMBER LED ON' : 'DAYLIGHT STUDIO';

    // Stopwatch / Countdown tab sync
    const isTmr = s.mode === 'TMR';
    this.tabStw.classList.toggle('active', !isTmr);
    this.tabStw.setAttribute('aria-selected', String(!isTmr));
    this.tabTmr.classList.toggle('active', isTmr);
    this.tabTmr.setAttribute('aria-selected', String(isTmr));
    this.panelStw.classList.toggle('hidden', isTmr);
    this.panelTmr.classList.toggle('hidden', !isTmr);

    // Stopwatch buttons & laps
    this.btnStwStart.textContent = s.stwRunning ? 'Stop' : (s.stwElapsedMs > 0 ? 'Resume' : 'Start');
    this.btnStwLap.textContent = s.stwRunning
      ? (s.stwSplitMs !== null ? 'Release Split' : 'Lap / Split')
      : 'Clear';
    this.stwStateBadge.textContent = s.stwSplitMs !== null
      ? 'SPLIT'
      : s.stwRunning
        ? 'RUNNING'
        : s.stwElapsedMs > 0
          ? 'PAUSED'
          : 'READY';

    this.stwLapsList.innerHTML = '';
    s.stwLaps.forEach((lapMs, i) => {
      const li = document.createElement('li');
      const num = s.stwLaps.length - i;
      li.innerHTML = `<span>SPLIT #${String(num).padStart(2, '0')}</span><strong>${formatStopwatch(lapMs).text}</strong>`;
      this.stwLapsList.appendChild(li);
    });

    // Countdown Timer buttons & presets
    const curSec = Math.round(s.tmrDurationMs / 1000);
    for (const [sec, btn] of this.presetButtons) {
      btn.classList.toggle('active', sec === curSec);
    }

    this.btnTmrStart.textContent = s.tmrRunning
      ? 'Pause'
      : s.tmrFinished
        ? 'Restart'
        : (s.tmrRemainingMs < s.tmrDurationMs ? 'Resume' : 'Start Timer');

    this.tmrStateBadge.textContent = s.tmrFinished
      ? 'TIME UP!'
      : s.tmrRunning
        ? 'COUNTDOWN'
        : 'SET / READY';

    if (s.lastButtonAction) {
      this.chronoLastAction.textContent = s.lastButtonAction;
    }
  }

  /**
   * Called each animation frame to keep live clock/stopwatch/timer numbers crisp
   */
  updateLiveReadouts() {
    const s = this.watchState;
    const t = s.getDisplayTime();
    let h = t.hour;
    let suffix = '';
    if (!s.is24Hour) {
      suffix = h >= 12 ? ' PM' : ' AM';
      h = h % 12 || 12;
    }
    const clockStr = `${String(h).padStart(2, '0')}:${String(t.minute).padStart(2, '0')}:${String(t.second).padStart(2, '0')}${suffix}`;
    this.wtLiveClock.textContent = clockStr;

    const stwFmt = formatStopwatch(s.stwSplitMs !== null ? s.stwSplitMs : s.stwElapsedMs);
    this.stwReadout.textContent = stwFmt.text;

    const tmrFmt = formatTimer(s.tmrRemainingMs);
    this.tmrReadout.textContent = tmrFmt.text;

    // Top HUD live pill reflects active watch mode
    if (s.mode === 'STW') {
      this.hudLiveReadout.textContent = `STW · ${stwFmt.text}`;
    } else if (s.mode === 'TMR') {
      this.hudLiveReadout.textContent = `TMR · ${tmrFmt.text}`;
    } else {
      this.hudLiveReadout.textContent = `WT · ${s.currentCity.code} ${clockStr}`;
    }

    // Show reset view pill whenever user rotated the watch manually
    const moved = this.interaction.hasUserOffset();
    this.btnResetView.classList.toggle('hidden', !moved);
  }
}
