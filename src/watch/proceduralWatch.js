import * as THREE from 'three';

function createOctagonShape(width, height, chamfer) {
  const hw = width / 2;
  const hh = height / 2;
  const c = chamfer;
  const s = new THREE.Shape();
  s.moveTo(-hw + c, -hh);
  s.lineTo(hw - c, -hh);
  s.lineTo(hw, -hh + c);
  s.lineTo(hw, hh - c);
  s.lineTo(hw - c, hh);
  s.lineTo(-hw + c, hh);
  s.lineTo(-hw, hh - c);
  s.lineTo(-hw, -hh + c);
  s.closePath();
  return s;
}

function createCasebackTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  // Brushed stainless steel base
  const grad = ctx.createLinearGradient(0, 0, 512, 512);
  grad.addColorStop(0, '#a6afb8');
  grad.addColorStop(0.5, '#c6ced6');
  grad.addColorStop(1, '#8c959f');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Horizontal brushed grain lines
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  for (let y = 0; y < 512; y += 3) {
    ctx.fillRect(0, y, 512, 1);
  }
  ctx.fillStyle = 'rgba(0,0,0,0.05)';
  for (let y = 1; y < 512; y += 5) {
    ctx.fillRect(0, y, 512, 1);
  }

  // Engraved border
  ctx.strokeStyle = 'rgba(30, 36, 42, 0.55)';
  ctx.lineWidth = 4;
  ctx.strokeRect(48, 48, 416, 416);

  // Engraved specs text
  ctx.fillStyle = 'rgba(22, 26, 30, 0.85)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.font = '800 34px "JetBrains Mono", monospace';
  ctx.fillText('CASIO', 256, 130);

  // Module box [3299]
  ctx.strokeStyle = 'rgba(22, 26, 30, 0.85)';
  ctx.lineWidth = 3;
  ctx.strokeRect(126, 174, 96, 42);
  ctx.font = '700 24px "JetBrains Mono", monospace';
  ctx.fillText('3299', 174, 196);
  ctx.fillText('AE-1200WH', 318, 196);

  ctx.font = '700 20px "JetBrains Mono", monospace';
  ctx.fillText('STAINLESS STEEL BACK', 256, 264);

  ctx.font = '800 25px "JetBrains Mono", monospace';
  ctx.fillText('WATER RESISTANT 10 BAR', 256, 314);

  ctx.font = '700 21px "JetBrains Mono", monospace';
  ctx.fillText('100M  ·  10 YEAR BATTERY', 256, 358);

  ctx.font = '600 17px "JetBrains Mono", monospace';
  ctx.fillText('CR2025  ·  UNOFFICIAL FAN MODEL', 256, 408);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createBezelTextTexture(text) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 512, 96);
  ctx.fillStyle = '#d4dbe4';
  ctx.font = '800 44px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 48);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds a procedural Casio AE-1200WH watch matching 45 x 42.1 x 12.5 mm proportions
 * (1 Three.js unit = 10 mm -> 4.50 x 4.21 x 1.25 units).
 * Every major component is a separate named part:
 * case, bezel, crystal, screen, buttons, caseback, strap
 */
export function createProceduralWatch(screenCanvas) {
  const root = new THREE.Group();
  root.name = 'casio_ae1200wh_procedural';

  // Materials
  const resinCaseMat = new THREE.MeshStandardMaterial({
    color: 0x22262c,
    roughness: 0.42,
    metalness: 0.35
  });

  const bezelMat = new THREE.MeshStandardMaterial({
    color: 0x16191e,
    roughness: 0.55,
    metalness: 0.2
  });

  const steelMat = new THREE.MeshStandardMaterial({
    color: 0xbac4cf,
    roughness: 0.28,
    metalness: 0.88
  });

  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x4b535e,
    roughness: 0.35,
    metalness: 0.8
  });

  const strapMat = new THREE.MeshStandardMaterial({
    color: 0x15181d,
    roughness: 0.72,
    metalness: 0.08
  });

  const screenMat = new THREE.MeshStandardMaterial({
    map: screenCanvas.texture,
    emissive: new THREE.Color(0xff9a24),
    emissiveMap: screenCanvas.texture,
    emissiveIntensity: 0.06,
    roughness: 0.38,
    metalness: 0.05
  });

  const crystalMat = new THREE.MeshPhysicalMaterial({
    color: 0xdff0ff,
    transparent: true,
    opacity: 0.14,
    roughness: 0.06,
    metalness: 0.05,
    reflectivity: 0.9,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    depthWrite: false
  });

  // ---------------------------------------------------
  // 1. CASE (45.0 mm H x 42.1 mm W x 12.5 mm D -> 4.50 x 4.21 x 1.25)
  // ---------------------------------------------------
  const caseGroup = new THREE.Group();
  caseGroup.name = 'case';

  const caseShape = createOctagonShape(4.06, 4.34, 0.72);
  const caseGeo = new THREE.ExtrudeGeometry(caseShape, {
    depth: 0.78,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.075,
    bevelSegments: 3
  });
  caseGeo.center();
  const caseBody = new THREE.Mesh(caseGeo, resinCaseMat);
  caseBody.name = 'case_body';
  caseBody.castShadow = true;
  caseBody.receiveShadow = true;
  caseGroup.add(caseBody);

  // Integrated top & bottom lug shoulders
  const lugGeo = new THREE.BoxGeometry(2.42, 0.52, 0.74);
  const topLug = new THREE.Mesh(lugGeo, resinCaseMat);
  topLug.position.set(0, 2.16, -0.06);
  const botLug = new THREE.Mesh(lugGeo, resinCaseMat);
  botLug.position.set(0, -2.16, -0.06);
  caseGroup.add(topLug, botLug);

  // Protective side pusher guards (classic Casio Royale bumper ridges)
  const guardGeo = new THREE.BoxGeometry(0.24, 0.72, 0.56);
  const guardPositions = [
    [-2.04, 1.12, -0.02],
    [-2.04, -1.12, -0.02],
    [2.04, 1.12, -0.02],
    [2.04, -1.12, -0.02]
  ];
  for (const [gx, gy, gz] of guardPositions) {
    const g = new THREE.Mesh(guardGeo, resinCaseMat);
    g.position.set(gx, gy, gz);
    caseGroup.add(g);
  }

  root.add(caseGroup);

  // ---------------------------------------------------
  // 2. BEZEL
  // ---------------------------------------------------
  const bezelGroup = new THREE.Group();
  bezelGroup.name = 'bezel';

  const outerBezelShape = createOctagonShape(3.96, 4.24, 0.68);
  const innerHole = new THREE.Path();
  const hw = 1.48;
  const hh = 1.48;
  const hr = 0.16;
  innerHole.moveTo(-hw + hr, -hh);
  innerHole.lineTo(hw - hr, -hh);
  innerHole.lineTo(hw, -hh + hr);
  innerHole.lineTo(hw, hh - hr);
  innerHole.lineTo(hw - hr, hh);
  innerHole.lineTo(-hw + hr, hh);
  innerHole.lineTo(-hw, hh - hr);
  innerHole.lineTo(-hw, -hh + hr);
  innerHole.closePath();
  outerBezelShape.holes.push(innerHole);

  const bezelGeo = new THREE.ExtrudeGeometry(outerBezelShape, {
    depth: 0.14,
    bevelEnabled: true,
    bevelThickness: 0.035,
    bevelSize: 0.035,
    bevelSegments: 2
  });
  bezelGeo.center();
  const bezelMesh = new THREE.Mesh(bezelGeo, bezelMat);
  bezelMesh.position.z = 0.555;
  bezelGroup.add(bezelMesh);

  // Top & Bottom engraved bezel text strips
  const topLabelMat = new THREE.MeshBasicMaterial({
    map: createBezelTextTexture('WORLD TIME'),
    transparent: true,
    opacity: 0.9
  });
  const botLabelMat = new THREE.MeshBasicMaterial({
    map: createBezelTextTexture('ILLUMINATOR'),
    transparent: true,
    opacity: 0.9
  });
  const topLabel = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.3), topLabelMat);
  topLabel.position.set(0, 1.82, 0.67);
  const botLabel = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.3), botLabelMat);
  botLabel.position.set(0, -1.82, 0.67);
  bezelGroup.add(topLabel, botLabel);

  // 4 corner faux bezel screws
  const screwGeo = new THREE.CylinderGeometry(0.085, 0.085, 0.06, 12);
  screwGeo.rotateX(Math.PI / 2);
  const cornerScrews = [
    [-1.48, 1.72, 0.65],
    [1.48, 1.72, 0.65],
    [-1.48, -1.72, 0.65],
    [1.48, -1.72, 0.65]
  ];
  for (const [sx, sy, sz] of cornerScrews) {
    const screw = new THREE.Mesh(screwGeo, darkMetalMat);
    screw.position.set(sx, sy, sz);
    bezelGroup.add(screw);
  }

  root.add(bezelGroup);

  // ---------------------------------------------------
  // 3. SCREEN (Live CanvasTexture, cleanly in front of caseBody z=0.47)
  // ---------------------------------------------------
  const screenGeo = new THREE.PlaneGeometry(3.04, 3.04);
  const screenMesh = new THREE.Mesh(screenGeo, screenMat);
  screenMesh.name = 'screen';
  screenMesh.position.set(0, 0, 0.492);
  root.add(screenMesh);

  // ---------------------------------------------------
  // 4. CRYSTAL
  // ---------------------------------------------------
  const crystalGeo = new THREE.PlaneGeometry(3.06, 3.06);
  const crystalMesh = new THREE.Mesh(crystalGeo, crystalMat);
  crystalMesh.name = 'crystal';
  crystalMesh.position.set(0, 0, 0.635);
  crystalMesh.renderOrder = 2;
  root.add(crystalMesh);

  // ---------------------------------------------------
  // 5. BUTTONS (4 clickable metallic pushers)
  // ---------------------------------------------------
  const buttonsGroup = new THREE.Group();
  buttonsGroup.name = 'buttons';

  const buttonDefs = [
    { id: 'adjust', name: 'button_adjust', label: 'ADJUST (Lap / Reset)', side: -1, y: 1.12 },
    { id: 'mode', name: 'button_mode', label: 'MODE (WT / STW / TMR)', side: -1, y: -1.12 },
    { id: 'light', name: 'button_light', label: 'LIGHT (Amber LED)', side: 1, y: 1.12 },
    { id: 'search', name: 'button_search', label: 'SEARCH (Start / Stop / City)', side: 1, y: -1.12 }
  ];

  const buttonEntries = [];
  const capGeo = new THREE.BoxGeometry(0.28, 0.44, 0.30);
  const stemGeo = new THREE.CylinderGeometry(0.09, 0.09, 0.22, 16);
  stemGeo.rotateZ(Math.PI / 2);

  for (const def of buttonDefs) {
    const btn = new THREE.Group();
    btn.name = def.name;
    btn.position.set(def.side * 2.18, def.y, -0.02);

    const btnMat = steelMat.clone();
    const cap = new THREE.Mesh(capGeo, btnMat);
    cap.name = `${def.name}_cap`;
    cap.userData.buttonId = def.id;
    cap.userData.buttonLabel = def.label;

    const stem = new THREE.Mesh(stemGeo, darkMetalMat);
    stem.position.x = -def.side * 0.14;
    stem.userData.buttonId = def.id;
    stem.userData.buttonLabel = def.label;

    // Larger invisible hit box for effortless mobile tapping & desktop clicking
    const hitGeo = new THREE.BoxGeometry(0.62, 0.78, 0.72);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    const hitMesh = new THREE.Mesh(hitGeo, hitMat);
    hitMesh.position.x = def.side * 0.05;
    hitMesh.userData.buttonId = def.id;
    hitMesh.userData.buttonLabel = def.label;

    btn.add(cap, stem, hitMesh);
    buttonsGroup.add(btn);

    buttonEntries.push({
      id: def.id,
      label: def.label,
      group: btn,
      cap,
      hitMesh,
      material: btnMat,
      restX: btn.position.x,
      side: def.side,
      pressAmount: 0
    });
  }

  root.add(buttonsGroup);

  // ---------------------------------------------------
  // 6. CASEBACK
  // ---------------------------------------------------
  const casebackGroup = new THREE.Group();
  casebackGroup.name = 'caseback';

  const cbShape = createOctagonShape(3.52, 3.82, 0.58);
  const cbGeo = new THREE.ExtrudeGeometry(cbShape, {
    depth: 0.10,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.025,
    bevelSegments: 2
  });
  cbGeo.center();
  const cbPlate = new THREE.Mesh(cbGeo, steelMat);
  cbPlate.position.z = -0.50;
  casebackGroup.add(cbPlate);

  const engravingMat = new THREE.MeshStandardMaterial({
    map: createCasebackTexture(),
    roughness: 0.34,
    metalness: 0.72
  });
  const engravingPlane = new THREE.Mesh(new THREE.PlaneGeometry(3.12, 3.36), engravingMat);
  engravingPlane.rotation.y = Math.PI;
  engravingPlane.position.z = -0.585;
  casebackGroup.add(engravingPlane);

  // 4 stainless rear screws
  const backScrewGeo = new THREE.CylinderGeometry(0.09, 0.09, 0.05, 14);
  backScrewGeo.rotateX(Math.PI / 2);
  for (const [sx, sy] of [[-1.34, 1.52], [1.34, 1.52], [-1.34, -1.52], [1.34, -1.52]]) {
    const sc = new THREE.Mesh(backScrewGeo, darkMetalMat);
    sc.position.set(sx, sy, -0.58);
    casebackGroup.add(sc);
  }

  root.add(casebackGroup);

  // ---------------------------------------------------
  // 7. STRAP (Curved two-piece ribbed resin strap + buckle)
  // ---------------------------------------------------
  const strapGroup = new THREE.Group();
  strapGroup.name = 'strap';

  const buildStrapHalf = (dirY) => {
    const half = new THREE.Group();
    const segments = 14;
    for (let i = 0; i < segments; i++) {
      const t = i / (segments - 1);
      // Taper width from 2.24 at lugs down to 1.82
      const segW = 2.22 - t * 0.42;
      const segH = 0.44;
      const segD = i < 3 ? 0.34 : 0.24;

      // Gentle wrist curve backward into -Z
      const angle = t * 1.18;
      const radius = 3.55;
      const y = dirY * (2.34 + Math.sin(angle) * radius * 0.92);
      const z = -0.14 - (1 - Math.cos(angle)) * radius * 0.88;

      const link = new THREE.Mesh(new THREE.BoxGeometry(segW, segH, segD), strapMat);
      link.position.set(0, y, z);
      link.rotation.x = dirY * angle * 0.96;

      // Ribbed accordion ridges near lugs
      if (i >= 1 && i <= 3) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(segW + 0.06, 0.14, segD + 0.08), strapMat);
        rib.position.set(0, y, z);
        rib.rotation.x = dirY * angle * 0.96;
        half.add(rib);
      }

      half.add(link);
    }

    // Add tang buckle at end of top strap
    if (dirY === 1) {
      const buckleFrame = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.56, 0.34), steelMat);
      buckleFrame.position.set(0, 5.26, -2.02);
      buckleFrame.rotation.x = 1.15;
      half.add(buckleFrame);
    } else {
      // Strap keeper loop on lower strap
      const keeper = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.44, 0.44), strapMat);
      keeper.position.set(0, -4.18, -0.96);
      keeper.rotation.x = -0.62;
      half.add(keeper);
    }

    return half;
  };

  strapGroup.add(buildStrapHalf(1), buildStrapHalf(-1));
  root.add(strapGroup);

  // Subtle amber LED bounce light right in front of the LCD
  const ledLight = new THREE.PointLight(0xff9b26, 0, 5.2, 2.0);
  ledLight.position.set(0, -0.3, 1.35);
  root.add(ledLight);

  return {
    root,
    isCustomGlb: false,
    parts: {
      case: caseGroup,
      bezel: bezelGroup,
      crystal: crystalMesh,
      screen: screenMesh,
      buttons: buttonsGroup,
      caseback: casebackGroup,
      strap: strapGroup
    },
    buttons: buttonEntries,
    screenMaterial: screenMat,
    ledLight
  };
}
