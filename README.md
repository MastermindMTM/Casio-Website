# Casio AE-1200WH ("Casio Royale") — 3D Showcase

An interactive 3D web showcase for the cult-classic **Casio AE-1200WH** ("Casio Royale") watch, built with **Vite**, **plain JavaScript**, **Three.js**, and **GSAP ScrollTrigger**.

> **Disclaimer:** Unofficial fan project, not affiliated with Casio.

---

## Features

- **Live Canvas LCD Screen**: High-resolution 1024×1024 `CanvasTexture` rendering authentic 7-segment digits, circular LC analog sub-dial, mode indicators, and a pixel world map with highlighted time-zone bands.
- **5 Scroll-Choreographed Sections** (GSAP ScrollTrigger):
  1. **Hero** — Full watch gently rotating in studio lighting.
  2. **World Time** — Camera zooms toward the world map; picking any of 12 global cities updates the watch's map band, digital clock, and analog sub-dial live.
  3. **LED Light** — Toggle dims the page and studio lighting while illuminating the watch face with dual-corner amber LED glow.
  4. **Stopwatch & Countdown Timer** — Fully working 1/100s stopwatch (start/stop, lap/split, reset) and programmable countdown timer, controllable by **clicking the 3D watch pushers** or using the synchronized on-page buttons.
  5. **Durability** — Rotates to showcase case profile and caseback alongside 100 m water resistance and 10-year CR2025 battery specs.
- **Desktop & Mobile Touch Support**: Drag anywhere on the watch (mouse or touch) to inspect from any angle, click/tap the 3D side pushers, or double-click to reset view.
- **Automatic `.glb` + Procedural Fallback**: Loads `/public/models/watch.glb` if present; otherwise builds a proportionally accurate procedural watch (`45.0 × 42.1 × 12.5 mm`) with separate named parts.

---

## Quick Start

```bash
npm install
npm run dev
```

Build for production:

```bash
npm run build
npm run preview
```

> **Tip:** Append `?fallback=1` to the URL (e.g., `http://127.0.0.1:5173/?fallback=1`) at any time to preview the built-in procedural watch without removing `public/models/watch.glb`.

---

## Replacing the 3D Watch Model (`watch.glb`)

Drop your own `.glb` file at:

```text
public/models/watch.glb
```

Vite serves files in `public/` from the site root, so the loader automatically requests `/models/watch.glb`. If the file is missing or deleted, the app seamlessly falls back to the procedural watch in `src/watch/proceduralWatch.js`.

### Expected Part Names

To take full advantage of live LCD binding, glass shading, and interactive 3D pushers, name your meshes or groups in Blender / your 3D editor as follows (matching is case-insensitive):

| Part Name | Type | Role in Showcase |
| :--- | :--- | :--- |
| `case` | Mesh or Group | Main watch body. Used to compute scale normalization (scaled so case height = `45.0 mm` / `4.5` scene units) and center the watch head at `(0, 0, 0)`. |
| `bezel` | Mesh or Group | Front bezel frame around the display. |
| `crystal` | Mesh | Front acrylic/glass lens. Automatically upgraded to a low-opacity reflective `MeshPhysicalMaterial` (`depthWrite: false`) so the live LCD stays sharp underneath. |
| `screen` | Mesh | Flat LCD plane where the live 1024×1024 `CanvasTexture` is mapped (both `map` and amber `emissiveMap`). |
| `buttons` | Group | Parent group for the watch pushers. See individual button names below. |
| `caseback` | Mesh or Group | Rear stainless steel caseback shown during the Durability scroll section. |
| `strap` | Mesh or Group | Resin strap or metal bracelet. Excluded from case-height scaling so long straps do not shrink the watch head. |

#### Optional Individual Button Names (for Native Pusher Animation)

If you separate the 4 side pushers inside `buttons`, name them:

- `button_adjust` — Top-left pusher (**Lap / Split / Reset / 12H-24H**)
- `button_mode` — Bottom-left pusher (**Cycle WT → STW → TMR**)
- `button_light` — Top-right pusher (**Toggle Amber LED & Page Dim**)
- `button_search` — Bottom-right pusher (**Start / Stop / Next City**)

If a `.glb` does not include separate named pusher meshes, `src/watch/watchLoader.js` automatically fits 4 clickable, animated 3D pushers along the flanks of `case` so every interaction works out of the box.

### Authoring Guidelines for Custom `.glb` Exports

1. **Orientation**: Model the watch upright with the dial facing **`+Z`** and 12 o'clock pointing **`+Y`**. (The loader will also attempt to auto-align models whose dial faces another axis.)
2. **Dimensions**: Real AE-1200WH case proportions are **45.0 mm (H) × 42.1 mm (W) × 12.5 mm (D)**. Export in real-world meters (`0.045 m`) or centimeters; the loader normalizes the `case` height to `4.5` units automatically.
3. **`screen` UV Mapping**: Map `screen` with a single square `0..1 × 0..1` planar UV projection facing `+Z` (top of dial at `V = 1`, bottom at `V = 0`, left at `U = 0`, right at `U = 1`) so the quad-window LCD aligns edge-to-edge.
4. **Crystal Clearance**: Place `crystal` slightly in front of `screen` (e.g., `0.5–1.5 mm`) to avoid z-fighting.

---

## Project Structure

```text
├── index.html
├── public/models/watch.glb
└── src/
    ├── main.js                   # App entry & requestAnimationFrame loop
    ├── styles/main.css           # Dark retro-digital theme, LED dim mode & mobile layout
    ├── watch/
    │   ├── watchState.js         # Mode, world time cities, LED, stopwatch & timer logic
    │   ├── screenCanvas.js       # 1024×1024 live LCD CanvasTexture renderer
    │   ├── proceduralWatch.js    # Fallback 45×42.1×12.5mm procedural watch with named parts
    │   └── watchLoader.js        # GLTFLoader adapter + fallback switcher
    ├── scene/
    │   ├── sceneManager.js       # Three.js renderer, RoomEnvironment & 3-point lighting
    │   ├── interaction.js        # Mouse/touch drag rotation & 3D button raycasting
    │   └── scrollDirector.js     # GSAP ScrollTrigger choreography across 5 sections
    └── ui/
        └── controls.js           # Synchronized city grid, LED toggle, stopwatch & timer UI
```
