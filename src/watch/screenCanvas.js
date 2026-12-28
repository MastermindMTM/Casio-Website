import * as THREE from 'three';
import { formatStopwatch, formatTimer } from './watchState.js';

// Authentic pixel-art world map grid (28 cols x 14 rows) for the Casio AE-1200WH LCD
const WORLD_MAP_GRID = [
  '0000111000000000110000000000',
  '0011111110000111111111110000',
  '0111111100001111111111111100',
  '0011111000001111111111111000',
  '0001110000000111111111110000',
  '0000110000001111110111100000',
  '0000011000001111110011100000',
  '0000001110001111100001010000',
  '0000001111000111100000110000',
  '0000001111000011000000001100',
  '0000000110000011000000111110',
  '0000000110000010000000111110',
  '0000000100000000000000000100',
  '0000000000000000000000000000'
];

// 7-segment bitmask: [a(top), b(tr), c(br), d(bot), e(bl), f(tl), g(mid)]
const SEG_MAP = {
  '0': [1, 1, 1, 1, 1, 1, 0],
  '1': [0, 1, 1, 0, 0, 0, 0],
  '2': [1, 1, 0, 1, 1, 0, 1],
  '3': [1, 1, 1, 1, 0, 0, 1],
  '4': [0, 1, 1, 0, 0, 1, 1],
  '5': [1, 0, 1, 1, 0, 1, 1],
  '6': [1, 0, 1, 1, 1, 1, 1],
  '7': [1, 1, 1, 0, 0, 0, 0],
  '8': [1, 1, 1, 1, 1, 1, 1],
  '9': [1, 1, 1, 1, 0, 1, 1],
  '-': [0, 0, 0, 0, 0, 0, 1],
  ' ': [0, 0, 0, 0, 0, 0, 0]
};

function drawSegmentH(ctx, x, y, len, thick) {
  const half = thick / 2;
  ctx.beginPath();
  ctx.moveTo(x + half, y);
  ctx.lineTo(x + len - half, y);
  ctx.lineTo(x + len, y + half);
  ctx.lineTo(x + len - half, y + thick);
  ctx.lineTo(x + half, y + thick);
  ctx.lineTo(x, y + half);
  ctx.closePath();
  ctx.fill();
}

function drawSegmentV(ctx, x, y, len, thick) {
  const half = thick / 2;
  ctx.beginPath();
  ctx.moveTo(x + half, y);
  ctx.lineTo(x + thick, y + half);
  ctx.lineTo(x + thick, y + len - half);
  ctx.lineTo(x + half, y + len);
  ctx.lineTo(x, y + len - half);
  ctx.lineTo(x, y + half);
  ctx.closePath();
  ctx.fill();
}

function drawSevenSegmentDigit(ctx, char, x, y, w, h, thick, onColor, offColor) {
  const bits = SEG_MAP[char] || SEG_MAP[' '];
  const gap = Math.max(2, thick * 0.2);
  const hLen = w - thick - gap * 2;
  const vLen = (h - thick) / 2 - gap * 1.4;
  const midY = y + (h - thick) / 2;

  const segs = [
    () => drawSegmentH(ctx, x + thick * 0.5 + gap, y, hLen, thick), // a
    () => drawSegmentV(ctx, x + w - thick, y + thick * 0.5 + gap * 0.7, vLen, thick), // b
    () => drawSegmentV(ctx, x + w - thick, midY + thick * 0.5 + gap * 0.7, vLen, thick), // c
    () => drawSegmentH(ctx, x + thick * 0.5 + gap, y + h - thick, hLen, thick), // d
    () => drawSegmentV(ctx, x, midY + thick * 0.5 + gap * 0.7, vLen, thick), // e
    () => drawSegmentV(ctx, x, y + thick * 0.5 + gap * 0.7, vLen, thick), // f
    () => drawSegmentH(ctx, x + thick * 0.5 + gap, midY, hLen, thick) // g
  ];

  for (let i = 0; i < 7; i++) {
    ctx.fillStyle = bits[i] ? onColor : offColor;
    segs[i]();
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export class WatchScreenCanvas {
  constructor(size = 1024) {
    this.size = size;
    this.canvas = document.createElement('canvas');
    this.canvas.width = size;
    this.canvas.height = size;
    this.ctx = this.canvas.getContext('2d');

    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 8;
    this.texture.minFilter = THREE.LinearMipmapLinearFilter;
    this.texture.magFilter = THREE.LinearFilter;

    this._lastDrawKey = '';
  }

  /**
   * Renders the complete Casio AE-1200WH Module 3299 dial & live LCD.
   */
  update(watchState, nowMs) {
    const ctx = this.ctx;
    const S = this.size;
    const led = watchState.ledIntensity;
    const time = watchState.getDisplayTime();
    const blinkOn = Math.floor(nowMs / 500) % 2 === 0;
    const fastBlink = Math.floor(nowMs / 250) % 2 === 0;

    // Color palette transitions smoothly between reflective sage LCD & warm amber LED
    const lcdBg = this._lerpColor([164, 173, 152], [255, 168, 44], led);
    const lcdBgDeep = this._lerpColor([138, 148, 128], [219, 114, 14], led);
    const inkColor = this._lerpColor([18, 24, 18], [24, 12, 4], led);
    const ghostColor = led > 0.1
      ? `rgba(45, 20, 4, ${0.09 + led * 0.04})`
      : 'rgba(18, 26, 18, 0.085)';

    // 1. Dark inner dial surround (the black frame visible under the crystal)
    ctx.fillStyle = '#0e1114';
    ctx.fillRect(0, 0, S, S);

    // Subtle brushed dark texture gradient on inner mask
    const frameGrad = ctx.createLinearGradient(0, 0, S, S);
    frameGrad.addColorStop(0, '#181c22');
    frameGrad.addColorStop(0.5, '#0c0f12');
    frameGrad.addColorStop(1, '#14181e');
    ctx.fillStyle = frameGrad;
    ctx.fillRect(0, 0, S, S);

    // Inner chamfered faceplate outline
    ctx.strokeStyle = 'rgba(210, 220, 230, 0.16)';
    ctx.lineWidth = 4;
    roundRect(ctx, 26, 26, S - 52, S - 52, 34);
    ctx.stroke();

    // Top silkscreen legend
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#d4dbe2';
    ctx.font = '700 32px "JetBrains Mono", "Consolas", monospace';
    ctx.fillText('CASIO', S * 0.25, 68);

    ctx.fillStyle = '#ff9c2a';
    ctx.font = '700 22px "JetBrains Mono", "Consolas", monospace';
    ctx.fillText('WORLD TIME', S * 0.67, 62);

    ctx.fillStyle = '#9aa6b4';
    ctx.font = '600 16px "JetBrains Mono", "Consolas", monospace';
    ctx.fillText('5 ALARMS  ·  10 YEAR BATTERY', S * 0.67, 89);

    // 2. LCD Panel Well (recessed area)
    const padX = 56;
    const lcdTop = 114;
    const lcdW = S - padX * 2;
    const lcdH = S - 210;

    // Outer LCD bezel shadow
    ctx.fillStyle = '#050608';
    roundRect(ctx, padX - 8, lcdTop - 8, lcdW + 16, lcdH + 16, 22);
    ctx.fill();

    // LCD base surface gradient
    const bgGrad = ctx.createLinearGradient(padX, lcdTop, padX, lcdTop + lcdH);
    bgGrad.addColorStop(0, lcdBg);
    bgGrad.addColorStop(1, lcdBgDeep);
    ctx.fillStyle = bgGrad;
    roundRect(ctx, padX, lcdTop, lcdW, lcdH, 16);
    ctx.fill();

    // Dual amber LED radial illumination (bottom-left & bottom-right authentic hotspots)
    if (led > 0.01) {
      ctx.save();
      roundRect(ctx, padX, lcdTop, lcdW, lcdH, 16);
      ctx.clip();

      const gLeft = ctx.createRadialGradient(
        padX + lcdW * 0.12, lcdTop + lcdH * 0.92, 10,
        padX + lcdW * 0.18, lcdTop + lcdH * 0.78, lcdW * 0.72
      );
      gLeft.addColorStop(0, `rgba(255, 222, 110, ${0.88 * led})`);
      gLeft.addColorStop(0.35, `rgba(255, 152, 24, ${0.62 * led})`);
      gLeft.addColorStop(1, 'rgba(255, 110, 0, 0)');
      ctx.fillStyle = gLeft;
      ctx.fillRect(padX, lcdTop, lcdW, lcdH);

      const gRight = ctx.createRadialGradient(
        padX + lcdW * 0.88, lcdTop + lcdH * 0.92, 10,
        padX + lcdW * 0.82, lcdTop + lcdH * 0.78, lcdW * 0.72
      );
      gRight.addColorStop(0, `rgba(255, 222, 110, ${0.88 * led})`);
      gRight.addColorStop(0.35, `rgba(255, 152, 24, ${0.62 * led})`);
      gRight.addColorStop(1, 'rgba(255, 110, 0, 0)');
      ctx.fillStyle = gRight;
      ctx.fillRect(padX, lcdTop, lcdW, lcdH);

      ctx.restore();
    }

    // Subtle LCD inner bevel drop-shadow
    ctx.save();
    roundRect(ctx, padX, lcdTop, lcdW, lcdH, 16);
    ctx.clip();
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.28)';
    ctx.lineWidth = 10;
    roundRect(ctx, padX + 2, lcdTop + 2, lcdW - 4, lcdH - 4, 15);
    ctx.stroke();

    // 3. Classic AE-1200WH 4-window divider ribs
    const splitY = lcdTop + lcdH * 0.48;
    const dialBoxRight = padX + lcdW * 0.35;
    const statusBoxRight = padX + lcdW * 0.50;

    // Horizontal main divider bar
    ctx.fillStyle = '#15191e';
    ctx.fillRect(padX, splitY - 12, lcdW, 24);
    // Vertical dividers in upper half
    ctx.fillRect(dialBoxRight - 8, lcdTop, 16, splitY - lcdTop);
    ctx.fillRect(statusBoxRight - 8, lcdTop, 16, splitY - lcdTop);

    // Subtle silkscreen divider accents
    ctx.fillStyle = 'rgba(215, 224, 232, 0.75)';
    ctx.font = '700 13px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillText('LC ANALOG', padX + 18, splitY);
    ctx.textAlign = 'center';
    ctx.fillText('MODE', (dialBoxRight + statusBoxRight) * 0.5, splitY);
    ctx.textAlign = 'right';
    ctx.fillText('TIME ZONE MAP · MODULE 3299', padX + lcdW - 18, splitY);

    // 4. TOP-LEFT: Circular LC Analog Clock
    this._drawAnalogSubDial(
      ctx,
      padX + (dialBoxRight - padX) * 0.5 - 2,
      lcdTop + (splitY - lcdTop - 10) * 0.5,
      Math.min((dialBoxRight - padX) * 0.42, (splitY - lcdTop) * 0.41),
      time,
      inkColor,
      ghostColor
    );

    // 5. TOP-MIDDLE: Mode & Status Indicators
    this._drawStatusPanel(
      ctx,
      dialBoxRight + 10,
      lcdTop + 14,
      statusBoxRight - dialBoxRight - 20,
      splitY - lcdTop - 32,
      watchState,
      inkColor,
      ghostColor,
      blinkOn
    );

    // 6. TOP-RIGHT: World Time Pixel Map
    this._drawWorldMap(
      ctx,
      statusBoxRight + 14,
      lcdTop + 16,
      padX + lcdW - statusBoxRight - 28,
      splitY - lcdTop - 36,
      watchState,
      inkColor,
      ghostColor,
      blinkOn
    );

    // 7. BOTTOM WINDOW: Main 7-Segment Readout
    this._drawBottomDisplay(
      ctx,
      padX + 20,
      splitY + 20,
      lcdW - 40,
      lcdTop + lcdH - splitY - 34,
      watchState,
      time,
      inkColor,
      ghostColor,
      blinkOn,
      fastBlink
    );

    ctx.restore();

    // Bottom silkscreen legends (tucked inward to clear octagonal bezel chamfers)
    const botY = lcdTop + lcdH + 46;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#c9d2dc';
    ctx.font = '700 20px "JetBrains Mono", monospace';
    ctx.fillText('WR100M', padX + 94, botY);

    ctx.textAlign = 'center';
    ctx.fillStyle = led > 0.2 ? '#ffb648' : '#d89b44';
    ctx.font = '700 24px "JetBrains Mono", monospace';
    ctx.fillText('ILLUMINATOR', S * 0.5, botY);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#9aa6b4';
    ctx.font = '700 18px "JetBrains Mono", monospace';
    ctx.fillText('AE-1200', S - padX - 94, botY);

    // Corner button direction arrows on faceplate
    ctx.fillStyle = 'rgba(200, 210, 222, 0.55)';
    ctx.font = '700 14px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillText('◀ ADJUST', 36, lcdTop + 52);
    ctx.fillText('◀ MODE', 36, lcdTop + lcdH - 46);
    ctx.textAlign = 'right';
    ctx.fillText('LIGHT ▶', S - 36, lcdTop + 52);
    ctx.fillText('SEARCH ▶', S - 36, lcdTop + lcdH - 46);

    this.texture.needsUpdate = true;
  }

  _drawAnalogSubDial(ctx, cx, cy, r, time, ink, ghost) {
    // Dark circular ring around LC analog sub-dial
    ctx.strokeStyle = '#15191e';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(cx, cy, r + 10, 0, Math.PI * 2);
    ctx.stroke();

    // 12 hour markers
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
      const major = i % 3 === 0;
      const rInner = major ? r * 0.74 : r * 0.83;
      const rOuter = r * 0.96;
      ctx.strokeStyle = ink;
      ctx.lineWidth = major ? 6 : 3.5;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * rInner, cy + Math.sin(a) * rInner);
      ctx.lineTo(cx + Math.cos(a) * rOuter, cy + Math.sin(a) * rOuter);
      ctx.stroke();
    }

    // Ghosted inner LC segments
    ctx.strokeStyle = ghost;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.55, 0, Math.PI * 2);
    ctx.stroke();

    // Hour hand
    const hrAngle = (((time.hour % 12) + time.minute / 60) / 12) * Math.PI * 2 - Math.PI / 2;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 9;
    ctx.lineCap = 'butt';
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(hrAngle) * r * 0.50, cy + Math.sin(hrAngle) * r * 0.50);
    ctx.stroke();

    // Minute hand
    const minAngle = ((time.minute + time.second / 60) / 60) * Math.PI * 2 - Math.PI / 2;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(minAngle) * r * 0.76, cy + Math.sin(minAngle) * r * 0.76);
    ctx.stroke();

    // Second dot indicator along outer track
    const secAngle = (time.second / 60) * Math.PI * 2 - Math.PI / 2;
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(secAngle) * r * 0.66, cy + Math.sin(secAngle) * r * 0.66, 5, 0, Math.PI * 2);
    ctx.fill();

    // Center pivot
    ctx.beginPath();
    ctx.arc(cx, cy, 7, 0, Math.PI * 2);
    ctx.fill();
  }

  _drawStatusPanel(ctx, x, y, w, h, state, ink, ghost, blinkOn) {
    const items = [
      { label: 'WT', active: state.mode === 'WT' },
      { label: 'STW', active: state.mode === 'STW' },
      { label: 'TMR', active: state.mode === 'TMR' },
      { label: 'LED', active: state.ledOn },
      { label: '24H', active: state.is24Hour }
    ];

    const rowH = h / items.length;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    items.forEach((item, i) => {
      const ry = y + i * rowH + rowH * 0.5;
      if (item.active) {
        ctx.fillStyle = ink;
        roundRect(ctx, x + 6, ry - 18, w - 12, 36, 5);
        ctx.fill();
        ctx.fillStyle = state.ledIntensity > 0.3 ? '#ffb94d' : '#a8b29b';
        ctx.font = '800 21px "JetBrains Mono", monospace';
        ctx.fillText(item.label, x + w * 0.5, ry + 1);
      } else {
        ctx.fillStyle = ghost;
        ctx.font = '700 20px "JetBrains Mono", monospace';
        ctx.fillText(item.label, x + w * 0.5, ry + 1);
      }
    });

    // Running pulse bar at top right of status box
    if ((state.stwRunning || state.tmrRunning) && blinkOn) {
      ctx.fillStyle = ink;
      ctx.fillRect(x + 8, y - 4, w - 16, 5);
    }
  }

  _drawWorldMap(ctx, x, y, w, h, state, ink, ghost, blinkOn) {
    const rows = WORLD_MAP_GRID.length;
    const cols = WORLD_MAP_GRID[0].length;
    const cellW = w / cols;
    const cellH = (h - 32) / rows;
    const mapY = y + 26;

    // Header line inside map window
    ctx.textBaseline = 'middle';
    ctx.font = '800 20px "JetBrains Mono", monospace';
    ctx.fillStyle = ink;
    ctx.textAlign = 'left';
    ctx.fillText(state.currentCity.code, x + 4, y + 10);
    ctx.textAlign = 'right';
    ctx.fillText(state.currentCity.label, x + w - 4, y + 10);

    // Map longitude (-180..180) to column index (0..cols-1)
    const activeCol = Math.max(
      0,
      Math.min(cols - 1, Math.round(((state.currentCity.lon + 180) / 360) * (cols - 1)))
    );
    const activeRow = Math.max(
      1,
      Math.min(rows - 2, Math.round(((75 - state.currentCity.lat) / 135) * (rows - 1)))
    );

    // Highlight active timezone column band
    ctx.fillStyle = state.ledIntensity > 0.25 ? 'rgba(30, 12, 0, 0.20)' : 'rgba(18, 26, 18, 0.16)';
    ctx.fillRect(x + Math.max(0, activeCol - 0.5) * cellW, mapY, cellW * 2, h - 32);

    // Draw map pixels
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const isLand = WORLD_MAP_GRID[r][c] === '1';
        const inZone = Math.abs(c - activeCol) <= 1;
        const px = x + c * cellW + 1.5;
        const py = mapY + r * cellH + 1.5;
        const pw = Math.max(2, cellW - 3);
        const ph = Math.max(2, cellH - 3);

        if (isLand) {
          ctx.fillStyle = inZone ? ink : 'rgba(18, 24, 18, 0.52)';
          ctx.fillRect(px, py, pw, ph);
        } else {
          ctx.fillStyle = ghost;
          ctx.fillRect(px + pw * 0.3, py + ph * 0.3, pw * 0.4, ph * 0.4);
        }
      }
    }

    // Blinking city target crosshair on map
    if (blinkOn || state.mode === 'WT') {
      const mx = x + (activeCol + 0.5) * cellW;
      const my = mapY + (activeRow + 0.5) * cellH;
      ctx.strokeStyle = ink;
      ctx.lineWidth = 3;
      ctx.strokeRect(mx - cellW * 0.85, my - cellH * 0.85, cellW * 1.7, cellH * 1.7);
      if (blinkOn) {
        ctx.fillStyle = ink;
        ctx.fillRect(mx - 4, my - 4, 8, 8);
      }
    }
  }

  _drawBottomDisplay(ctx, x, y, w, h, state, time, ink, ghost, blinkOn, fastBlink) {
    // Sub-header row: mode/day/date/city info
    const subY = y + 28;
    ctx.textBaseline = 'middle';
    ctx.fillStyle = ink;

    if (state.mode === 'WT') {
      ctx.font = '800 32px "JetBrains Mono", monospace';
      ctx.textAlign = 'left';
      ctx.fillText(`${time.weekday}  ${state.currentCity.code}`, x + 10, subY);

      ctx.font = '700 28px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(state.currentCity.name.toUpperCase(), x + w * 0.54, subY);

      ctx.font = '800 32px "JetBrains Mono", monospace';
      ctx.textAlign = 'right';
      ctx.fillText(`${String(time.month).padStart(2, '0')}-${String(time.day).padStart(2, '0')}`, x + w - 10, subY);

      // Hours / Minutes / Seconds
      let displayHour = time.hour;
      let ampm = '';
      if (!state.is24Hour) {
        ampm = displayHour >= 12 ? 'PM' : 'AM';
        displayHour = displayHour % 12 || 12;
      }

      const hh = String(displayHour).padStart(2, '0');
      const mm = String(time.minute).padStart(2, '0');
      const ss = String(time.second).padStart(2, '0');

      if (ampm) {
        ctx.font = '800 24px "JetBrains Mono", monospace';
        ctx.textAlign = 'left';
        ctx.fillText(ampm, x + 10, y + 92);
      }

      this._drawMainDigits(ctx, x, y + 66, w, h - 76, hh, mm, ss, blinkOn, ':', ink, ghost);
    } else if (state.mode === 'STW') {
      const shownMs = state.stwSplitMs !== null ? state.stwSplitMs : state.stwElapsedMs;
      const fmt = formatStopwatch(shownMs);

      ctx.font = '800 32px "JetBrains Mono", monospace';
      ctx.textAlign = 'left';
      ctx.fillText('STW', x + 10, subY);

      ctx.font = '800 26px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      const statusText = state.stwSplitMs !== null
        ? 'SPLIT FROZEN'
        : state.stwRunning
          ? 'CHRONO RUN'
          : (state.stwElapsedMs > 0 ? 'STOPPED' : 'READY 1/100S');
      ctx.fillText(statusText, x + w * 0.52, subY);

      ctx.font = '800 30px "JetBrains Mono", monospace';
      ctx.textAlign = 'right';
      ctx.fillText(`H:${fmt.hrs}`, x + w - 10, subY);

      this._drawMainDigits(ctx, x, y + 66, w, h - 76, fmt.min, fmt.sec, fmt.cs, true, ':', ink, ghost, '.');
    } else if (state.mode === 'TMR') {
      const fmt = formatTimer(state.tmrRemainingMs);

      ctx.font = '800 32px "JetBrains Mono", monospace';
      ctx.textAlign = 'left';
      ctx.fillText('TMR', x + 10, subY);

      ctx.font = '800 26px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      const statusText = state.tmrFinished
        ? (fastBlink ? 'TIME UP!!' : '00:00:00')
        : state.tmrRunning
          ? 'COUNTDOWN'
          : 'PAUSED / SET';
      ctx.fillText(statusText, x + w * 0.52, subY);

      ctx.font = '800 28px "JetBrains Mono", monospace';
      ctx.textAlign = 'right';
      const totalPreset = formatTimer(state.tmrDurationMs);
      ctx.fillText(`SET ${totalPreset.min}:${totalPreset.sec}`, x + w - 10, subY);

      const flashOff = state.tmrFinished && !fastBlink;
      this._drawMainDigits(
        ctx,
        x,
        y + 66,
        w,
        h - 76,
        flashOff ? '  ' : fmt.hrs,
        flashOff ? '  ' : fmt.min,
        flashOff ? '  ' : fmt.sec,
        !state.tmrRunning || blinkOn,
        ':',
        ink,
        ghost
      );
    }
  }

  _drawMainDigits(ctx, x, y, w, h, left2, mid2, right2, colonOn, sepChar, ink, ghost, rightSep = '') {
    const bigH = Math.min(h * 0.90, 215);
    const bigW = Math.min(w * 0.145, 118);
    const thick = Math.max(12, bigW * 0.175);
    const gap = bigW * 0.16;
    const colonW = bigW * 0.34;

    const smallH = bigH * 0.62;
    const smallW = bigW * 0.68;
    const smallThick = Math.max(9, smallW * 0.18);
    const smallGap = smallW * 0.16;

    const totalW =
      bigW * 4 + gap * 2 + colonW + smallGap * 2.2 + smallW * 2;
    let curX = x + (w - totalW) * 0.5;
    const baseY = y + (h - bigH) * 0.52;

    // Left 2 digits (HH or MM)
    drawSevenSegmentDigit(ctx, left2[0], curX, baseY, bigW, bigH, thick, ink, ghost);
    curX += bigW + gap;
    drawSevenSegmentDigit(ctx, left2[1], curX, baseY, bigW, bigH, thick, ink, ghost);
    curX += bigW;

    // Colon
    const cx = curX + colonW * 0.5;
    ctx.fillStyle = colonOn ? ink : ghost;
    const dotSize = thick * 0.92;
    ctx.fillRect(cx - dotSize * 0.5, baseY + bigH * 0.28 - dotSize * 0.5, dotSize, dotSize);
    ctx.fillRect(cx - dotSize * 0.5, baseY + bigH * 0.72 - dotSize * 0.5, dotSize, dotSize);
    curX += colonW;

    // Middle 2 digits (MM or SS)
    drawSevenSegmentDigit(ctx, mid2[0], curX, baseY, bigW, bigH, thick, ink, ghost);
    curX += bigW + gap;
    drawSevenSegmentDigit(ctx, mid2[1], curX, baseY, bigW, bigH, thick, ink, ghost);
    curX += bigW + smallGap * 1.3;

    // Optional decimal dot for stopwatch 1/100s
    const smallY = baseY + (bigH - smallH);
    if (rightSep === '.') {
      ctx.fillStyle = ink;
      ctx.fillRect(curX - smallGap * 0.8, baseY + bigH - smallThick, smallThick * 0.95, smallThick * 0.95);
    }

    // Right 2 smaller digits (SS or cc)
    drawSevenSegmentDigit(ctx, right2[0], curX, smallY, smallW, smallH, smallThick, ink, ghost);
    curX += smallW + smallGap;
    drawSevenSegmentDigit(ctx, right2[1], curX, smallY, smallW, smallH, smallThick, ink, ghost);
  }

  _lerpColor(a, b, t) {
    const r = Math.round(a[0] + (b[0] - a[0]) * t);
    const g = Math.round(a[1] + (b[1] - a[1]) * t);
    const bl = Math.round(a[2] + (b[2] - a[2]) * t);
    return `rgb(${r}, ${g}, ${bl})`;
  }
}
