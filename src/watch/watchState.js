export const WORLD_CITIES = [
  { code: 'TYO', name: 'Tokyo', tz: 'Asia/Tokyo', utcOffset: 9, lon: 139.7, lat: 35.7, label: 'UTC+9' },
  { code: 'NYC', name: 'New York', tz: 'America/New_York', utcOffset: -5, lon: -74.0, lat: 40.7, label: 'UTC-5' },
  { code: 'LON', name: 'London', tz: 'Europe/London', utcOffset: 0, lon: -0.1, lat: 51.5, label: 'UTC+0' },
  { code: 'PAR', name: 'Paris', tz: 'Europe/Paris', utcOffset: 1, lon: 2.3, lat: 48.9, label: 'UTC+1' },
  { code: 'LAX', name: 'Los Angeles', tz: 'America/Los_Angeles', utcOffset: -8, lon: -118.2, lat: 34.1, label: 'UTC-8' },
  { code: 'DXB', name: 'Dubai', tz: 'Asia/Dubai', utcOffset: 4, lon: 55.3, lat: 25.2, label: 'UTC+4' },
  { code: 'DEL', name: 'New Delhi', tz: 'Asia/Kolkata', utcOffset: 5.5, lon: 77.2, lat: 28.6, label: 'UTC+5:30' },
  { code: 'SIN', name: 'Singapore', tz: 'Asia/Singapore', utcOffset: 8, lon: 103.8, lat: 1.3, label: 'UTC+8' },
  { code: 'SYD', name: 'Sydney', tz: 'Australia/Sydney', utcOffset: 11, lon: 151.2, lat: -33.9, label: 'UTC+11' },
  { code: 'SAO', name: 'São Paulo', tz: 'America/Sao_Paulo', utcOffset: -3, lon: -46.6, lat: -23.5, label: 'UTC-3' },
  { code: 'CAI', name: 'Cairo', tz: 'Africa/Cairo', utcOffset: 2, lon: 31.2, lat: 30.0, label: 'UTC+2' },
  { code: 'HNL', name: 'Honolulu', tz: 'Pacific/Honolulu', utcOffset: -10, lon: -157.8, lat: 21.3, label: 'UTC-10' }
];

export const TIMER_PRESETS = [
  { label: '00:15', seconds: 15 },
  { label: '01:00', seconds: 60 },
  { label: '03:00', seconds: 180 },
  { label: '05:00', seconds: 300 },
  { label: '10:00', seconds: 600 }
];

const MODE_ORDER = ['WT', 'STW', 'TMR'];

function getCityDateParts(city) {
  const now = new Date();
  try {
    const fmt = new Intl.DateTimeFormat('en-US', {
      timeZone: city.tz,
      hour12: false,
      weekday: 'short',
      month: 'numeric',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
    const parts = {};
    for (const p of fmt.formatToParts(now)) {
      parts[p.type] = p.value;
    }
    const hour = parseInt(parts.hour, 10) % 24;
    const minute = parseInt(parts.minute, 10);
    const second = parseInt(parts.second, 10);
    const month = parseInt(parts.month, 10);
    const day = parseInt(parts.day, 10);
    const weekday = (parts.weekday || 'MON').toUpperCase().slice(0, 3);
    return { hour, minute, second, month, day, weekday, ms: now.getMilliseconds() };
  } catch {
    const utcMs = now.getTime() + now.getTimezoneOffset() * 60000;
    const shifted = new Date(utcMs + city.utcOffset * 3600000);
    const days = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
    return {
      hour: shifted.getHours(),
      minute: shifted.getMinutes(),
      second: shifted.getSeconds(),
      month: shifted.getMonth() + 1,
      day: shifted.getDate(),
      weekday: days[shifted.getDay()],
      ms: shifted.getMilliseconds()
    };
  }
}

export class WatchState {
  constructor() {
    this.mode = 'WT'; // 'WT' | 'STW' | 'TMR'
    this.cityIndex = 0; // TYO default
    this.is24Hour = true;

    // LED state
    this.ledOn = false;
    this.ledIntensity = 0; // 0..1 animated smoothly

    // Stopwatch state (in milliseconds)
    this.stwRunning = false;
    this.stwElapsedMs = 0;
    this.stwLastTick = 0;
    this.stwSplitMs = null;
    this.stwLaps = [];

    // Countdown timer state (in milliseconds)
    this.tmrPresetIndex = 1; // 1:00 default
    this.tmrDurationMs = TIMER_PRESETS[this.tmrPresetIndex].seconds * 1000;
    this.tmrRemainingMs = this.tmrDurationMs;
    this.tmrRunning = false;
    this.tmrLastTick = 0;
    this.tmrFinished = false;

    // Button press feedback
    this.lastButtonAction = '';
    this.buttonPressCallbacks = new Set();
    this.listeners = new Set();
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  onButtonPress(fn) {
    this.buttonPressCallbacks.add(fn);
    return () => this.buttonPressCallbacks.delete(fn);
  }

  emit(eventType = 'change') {
    for (const fn of this.listeners) {
      fn(this, eventType);
    }
  }

  get currentCity() {
    return WORLD_CITIES[this.cityIndex];
  }

  getDisplayTime() {
    return getCityDateParts(this.currentCity);
  }

  setMode(mode) {
    if (!MODE_ORDER.includes(mode)) return;
    if (this.mode !== mode) {
      this.mode = mode;
      this.emit('mode');
    }
  }

  cycleMode() {
    const idx = MODE_ORDER.indexOf(this.mode);
    this.mode = MODE_ORDER[(idx + 1) % MODE_ORDER.length];
    this.emit('mode');
  }

  selectCityByCode(code) {
    const idx = WORLD_CITIES.findIndex((c) => c.code === code);
    if (idx !== -1) {
      this.cityIndex = idx;
      if (this.mode !== 'WT') {
        this.mode = 'WT';
      }
      this.emit('city');
    }
  }

  nextCity() {
    this.cityIndex = (this.cityIndex + 1) % WORLD_CITIES.length;
    this.emit('city');
  }

  prevCity() {
    this.cityIndex = (this.cityIndex - 1 + WORLD_CITIES.length) % WORLD_CITIES.length;
    this.emit('city');
  }

  toggle24Hour() {
    this.is24Hour = !this.is24Hour;
    this.emit('format');
  }

  setLed(on) {
    const next = Boolean(on);
    if (this.ledOn !== next) {
      this.ledOn = next;
      this.emit('led');
    }
  }

  toggleLed() {
    this.setLed(!this.ledOn);
  }

  // --- Stopwatch ---
  stwStartStop() {
    this.mode = 'STW';
    if (this.stwRunning) {
      this.tick(performance.now());
      this.stwRunning = false;
      this.stwSplitMs = null;
    } else {
      this.stwRunning = true;
      this.stwLastTick = performance.now();
    }
    this.emit('stw');
  }

  stwLapOrReset() {
    this.mode = 'STW';
    if (this.stwRunning) {
      this.tick(performance.now());
      if (this.stwSplitMs !== null) {
        // Release split view
        this.stwSplitMs = null;
      } else {
        this.stwSplitMs = this.stwElapsedMs;
        this.stwLaps.unshift(this.stwElapsedMs);
        if (this.stwLaps.length > 5) this.stwLaps.pop();
      }
    } else {
      this.stwElapsedMs = 0;
      this.stwSplitMs = null;
      this.stwLaps = [];
    }
    this.emit('stw');
  }

  stwReset() {
    this.mode = 'STW';
    this.stwRunning = false;
    this.stwElapsedMs = 0;
    this.stwSplitMs = null;
    this.stwLaps = [];
    this.emit('stw');
  }

  // --- Countdown Timer ---
  tmrSetDuration(seconds) {
    this.mode = 'TMR';
    const clamped = Math.max(5, Math.min(35999, Math.round(seconds)));
    this.tmrRunning = false;
    this.tmrFinished = false;
    this.tmrDurationMs = clamped * 1000;
    this.tmrRemainingMs = this.tmrDurationMs;
    const pIdx = TIMER_PRESETS.findIndex((p) => p.seconds === clamped);
    if (pIdx !== -1) this.tmrPresetIndex = pIdx;
    this.emit('tmr');
  }

  tmrCyclePreset() {
    this.tmrPresetIndex = (this.tmrPresetIndex + 1) % TIMER_PRESETS.length;
    this.tmrSetDuration(TIMER_PRESETS[this.tmrPresetIndex].seconds);
  }

  tmrStartStop() {
    this.mode = 'TMR';
    if (this.tmrFinished) {
      this.tmrFinished = false;
      this.tmrRemainingMs = this.tmrDurationMs;
    }
    if (this.tmrRunning) {
      this.tick(performance.now());
      this.tmrRunning = false;
    } else {
      if (this.tmrRemainingMs <= 0) {
        this.tmrRemainingMs = this.tmrDurationMs;
      }
      this.tmrRunning = true;
      this.tmrLastTick = performance.now();
    }
    this.emit('tmr');
  }

  tmrReset() {
    this.mode = 'TMR';
    this.tmrRunning = false;
    this.tmrFinished = false;
    this.tmrRemainingMs = this.tmrDurationMs;
    this.emit('tmr');
  }

  /**
   * Simulate pressing one of the 4 physical AE-1200WH buttons:
   * 'adjust' (top-left), 'mode' (bottom-left), 'light' (top-right), 'search' (bottom-right)
   */
  pressButton(buttonId) {
    for (const cb of this.buttonPressCallbacks) {
      cb(buttonId);
    }

    switch (buttonId) {
      case 'light':
        this.toggleLed();
        this.lastButtonAction = this.ledOn ? 'LIGHT: AMBER LED ON' : 'LIGHT: LED OFF';
        break;

      case 'mode':
        this.cycleMode();
        this.lastButtonAction = `MODE: ${this.mode}`;
        break;

      case 'search':
        if (this.mode === 'STW') {
          this.stwStartStop();
          this.lastButtonAction = this.stwRunning ? 'STW: STARTED' : 'STW: STOPPED';
        } else if (this.mode === 'TMR') {
          this.tmrStartStop();
          this.lastButtonAction = this.tmrRunning ? 'TMR: RUNNING' : 'TMR: PAUSED';
        } else {
          this.nextCity();
          this.lastButtonAction = `CITY: ${this.currentCity.code}`;
        }
        break;

      case 'adjust':
        if (this.mode === 'STW') {
          const wasRunning = this.stwRunning;
          this.stwLapOrReset();
          this.lastButtonAction = wasRunning
            ? (this.stwSplitMs !== null ? 'STW: SPLIT FROZEN' : 'STW: LIVE VIEW')
            : 'STW: RESET';
        } else if (this.mode === 'TMR') {
          if (!this.tmrRunning && this.tmrRemainingMs === this.tmrDurationMs && !this.tmrFinished) {
            this.tmrCyclePreset();
            this.lastButtonAction = `TMR: SET ${TIMER_PRESETS[this.tmrPresetIndex].label}`;
          } else {
            this.tmrReset();
            this.lastButtonAction = 'TMR: RESET';
          }
        } else {
          this.toggle24Hour();
          this.lastButtonAction = this.is24Hour ? 'FORMAT: 24H' : 'FORMAT: 12H';
        }
        break;

      default:
        break;
    }

    this.emit('button');
  }

  tick(nowMs, dtSec = 0.016) {
    // Smooth LED intensity ramp
    const targetLed = this.ledOn ? 1 : 0;
    const speed = this.ledOn ? 11.0 : 5.5;
    this.ledIntensity += (targetLed - this.ledIntensity) * Math.min(1, dtSec * speed);
    if (Math.abs(this.ledIntensity - targetLed) < 0.002) {
      this.ledIntensity = targetLed;
    }

    // Stopwatch update
    if (this.stwRunning) {
      const delta = Math.max(0, nowMs - this.stwLastTick);
      this.stwElapsedMs = (this.stwElapsedMs + delta) % (24 * 3600 * 1000);
      this.stwLastTick = nowMs;
    }

    // Timer update
    if (this.tmrRunning) {
      const delta = Math.max(0, nowMs - this.tmrLastTick);
      this.tmrRemainingMs = Math.max(0, this.tmrRemainingMs - delta);
      this.tmrLastTick = nowMs;
      if (this.tmrRemainingMs <= 0) {
        this.tmrRunning = false;
        this.tmrFinished = true;
        this.emit('tmr-done');
      }
    }
  }
}

export function formatStopwatch(ms) {
  const totalCs = Math.floor(ms / 10);
  const cs = totalCs % 100;
  const totalSec = Math.floor(totalCs / 100);
  const sec = totalSec % 60;
  const min = Math.floor(totalSec / 60) % 60;
  const hrs = Math.floor(totalSec / 3600);
  const pad = (n) => String(n).padStart(2, '0');
  return {
    hrs: pad(hrs),
    min: pad(min),
    sec: pad(sec),
    cs: pad(cs),
    text: hrs > 0 ? `${pad(hrs)}:${pad(min)}:${pad(sec)}.${pad(cs)}` : `${pad(min)}:${pad(sec)}.${pad(cs)}`
  };
}

export function formatTimer(ms) {
  const totalSec = Math.ceil(ms / 1000);
  const sec = totalSec % 60;
  const min = Math.floor(totalSec / 60) % 60;
  const hrs = Math.floor(totalSec / 3600);
  const pad = (n) => String(n).padStart(2, '0');
  return {
    hrs: pad(hrs),
    min: pad(min),
    sec: pad(sec),
    text: `${pad(hrs)}:${pad(min)}:${pad(sec)}`
  };
}
