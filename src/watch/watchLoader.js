import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { createProceduralWatch } from './proceduralWatch.js';

const WATCH_TARGET_HEIGHT = 4.5; // 45.0 mm = 4.50 Three.js units

// Normalize names ignoring dots/spaces since Three.js GLTFLoader sanitizes '.' in node names
function normName(str) {
  return (str || '').toLowerCase().replace(/[\s.]/g, '');
}

function findNode(root, candidates, { meshOnly = false } = {}) {
  const normCandidates = candidates.map(normName);
  for (const target of normCandidates) {
    let found = null;
    root.traverse((obj) => {
      if (found) return;
      if (meshOnly && !obj.isMesh) return;
      if (normName(obj.name) === target) {
        found = obj;
      }
    });
    if (found) return found;
  }
  return null;
}

function createGlbScreenMaterial(screenCanvas) {
  return new THREE.MeshStandardMaterial({
    map: screenCanvas.texture,
    emissive: new THREE.Color(0xff9a24),
    emissiveMap: screenCanvas.texture,
    emissiveIntensity: 0.08,
    roughness: 0.34,
    metalness: 0.04
  });
}

function createGlassMaterial() {
  return new THREE.MeshPhysicalMaterial({
    color: 0xe6f2ff,
    transparent: true,
    opacity: 0.1,
    roughness: 0.07,
    metalness: 0.04,
    reflectivity: 0.85,
    clearcoat: 0.9,
    clearcoatRoughness: 0.06,
    depthWrite: false
  });
}

/**
 * Normalizes and adapts an imported GLB watch model so that:
 * - Dial faces +Z, top faces +Y
 * - Watch head is centered at (0,0,0) and scaled to 45 mm height (4.5 units)
 * - Live CanvasTexture is mapped cleanly inside the bezel without occlusion
 * - 4 clickable 3D buttons align directly onto the watch pushers
 */
function adaptLoadedGlb(gltfScene, screenCanvas) {
  const root = new THREE.Group();
  root.name = 'casio_ae1200wh_glb';

  const alignGroup = new THREE.Group();
  alignGroup.name = 'glb_aligned_wrapper';
  alignGroup.add(gltfScene);
  root.add(alignGroup);

  gltfScene.updateMatrixWorld(true);

  // Detect key meshes (supports both README standard names and Sketchfab casio_watch.glb names)
  const namedScreen = findNode(gltfScene, ['screen', 'lcd', 'display'], { meshOnly: true });
  const sketchfabDial = findNode(gltfScene, ['Watch_in_details_Material_0', 'Watch_in_details']);
  const sketchfabInner = findNode(gltfScene, ['watch_in_Material.002_0', 'watch_in']);
  const namedCrystal = findNode(gltfScene, ['crystal', 'glass', 'Watch_Material.003_0'], { meshOnly: true });
  const namedCase =
    findNode(gltfScene, ['case', 'Watch_Material.001_0'], { meshOnly: true }) ||
    findNode(gltfScene, ['case']);
  const namedBezel =
    findNode(gltfScene, ['bezel', 'Watch_Material.002_0'], { meshOnly: true }) ||
    findNode(gltfScene, ['bezel']);
  const namedCaseback = findNode(gltfScene, ['caseback']);
  const namedStrap = findNode(gltfScene, ['strap', 'Strap_Out_Material.001_0']);
  const namedButtons = findNode(gltfScene, ['buttons']);

  const isSketchfabModel = Boolean(sketchfabDial && sketchfabInner);

  // 1. Align watch dial orientation to face +Z with +Y up
  const orientRef = namedScreen || sketchfabDial || namedCrystal;
  if (orientRef) {
    const q = new THREE.Quaternion();
    orientRef.getWorldQuaternion(q);
    const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(q).normalize();
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(q).normalize();

    if (fwd.z < 0.995 || up.y < 0.995) {
      const right = new THREE.Vector3().crossVectors(up, fwd).normalize();
      const orthoUp = new THREE.Vector3().crossVectors(fwd, right).normalize();
      const basis = new THREE.Matrix4().makeBasis(right, orthoUp, fwd);
      const alignQuat = new THREE.Quaternion().setFromRotationMatrix(basis).invert();
      alignGroup.quaternion.copy(alignQuat);
    }
  }

  root.updateMatrixWorld(true);

  // 2. Measure the watch case (head) bounding box so scaling matches 45mm case height
  const headBox = new THREE.Box3();
  if (namedCase) {
    headBox.setFromObject(namedCase);
    if (namedBezel) headBox.expandByObject(namedBezel);
  } else {
    headBox.setFromObject(gltfScene);
  }

  const headSize = new THREE.Vector3();
  headBox.getSize(headSize);

  const scaleFactor = headSize.y > 0.001 ? WATCH_TARGET_HEIGHT / headSize.y : 1;
  alignGroup.scale.setScalar(scaleFactor);
  root.updateMatrixWorld(true);

  // Re-center watch head at (0, 0, 0)
  const scaledHeadBox = new THREE.Box3();
  if (namedCase) {
    scaledHeadBox.setFromObject(namedCase);
    if (namedBezel) scaledHeadBox.expandByObject(namedBezel);
  } else {
    scaledHeadBox.setFromObject(gltfScene);
  }
  const scaledCenter = new THREE.Vector3();
  const scaledSize = new THREE.Vector3();
  scaledHeadBox.getCenter(scaledCenter);
  scaledHeadBox.getSize(scaledSize);

  alignGroup.position.sub(scaledCenter);
  root.updateMatrixWorld(true);

  // 3. Tune materials for dark studio showcase lighting (prevent blown-out metallic highlights)
  gltfScene.traverse((obj) => {
    if (!obj.isMesh) return;
    obj.castShadow = true;
    obj.receiveShadow = true;

    const lname = normName(obj.name);
    const m = obj.material;
    if (!m || !m.isMeshStandardMaterial) return;

    if (lname.includes('material001')) {
      // Brushed stainless steel case & bracelet
      m.color.setHex(0x8c96a2);
      m.metalness = 0.78;
      m.roughness = 0.34;
      m.envMapIntensity = 0.85;
    } else if (lname.includes('material002')) {
      // Matte dark resin bezel & inner dial surround
      m.color.setHex(0x161a20);
      m.metalness = 0.16;
      m.roughness = 0.48;
      m.envMapIntensity = 0.65;
    } else if (lname.includes('text')) {
      // Authentic dark-engraved bezel lettering on silver case (matches original Material.005)
      m.color.setHex(0x161a20);
      m.metalness = 0.15;
      m.roughness = 0.55;
    }
  });

  // 4. Crystal glass tuning
  if (namedCrystal && namedCrystal.isMesh) {
    namedCrystal.material = createGlassMaterial();
    namedCrystal.renderOrder = 3;
  }

  // 5. Bind Live CanvasTexture Screen cleanly inside the bezel aperture
  const screenMat = createGlbScreenMaterial(screenCanvas);
  let activeScreenMesh = null;

  if (namedScreen && namedScreen.isMesh) {
    namedScreen.material = screenMat;
    activeScreenMesh = namedScreen;
  } else {
    const apertureBox = new THREE.Box3();
    if (sketchfabInner) {
      apertureBox.setFromObject(sketchfabInner);
    } else if (namedCrystal) {
      apertureBox.setFromObject(namedCrystal);
    } else if (sketchfabDial) {
      apertureBox.setFromObject(sketchfabDial);
    }

    if (sketchfabDial) {
      sketchfabDial.visible = false;
    }

    const apSize = new THREE.Vector3();
    const apCenter = new THREE.Vector3();
    apertureBox.getSize(apSize);
    apertureBox.getCenter(apCenter);

    // Fit an octagonal chamfered planar LCD mesh cleanly inside watch_in's octagonal bezel
    const w = apSize.x * 0.94;
    const h = apSize.y * 0.94;
    const hw = w / 2;
    const hh = h / 2;
    const ch = Math.min(w, h) * 0.145;
    const octShape = new THREE.Shape();
    octShape.moveTo(-hw + ch, -hh);
    octShape.lineTo(hw - ch, -hh);
    octShape.lineTo(hw, -hh + ch);
    octShape.lineTo(hw, hh - ch);
    octShape.lineTo(hw - ch, hh);
    octShape.lineTo(-hw + ch, hh);
    octShape.lineTo(-hw, hh - ch);
    octShape.lineTo(-hw, -hh + ch);
    octShape.closePath();

    const octGeo = new THREE.ShapeGeometry(octShape);
    // Normalize ShapeGeometry UVs cleanly to [0..1, 0..1]
    const posAttr = octGeo.attributes.position;
    const uvArr = new Float32Array(posAttr.count * 2);
    for (let i = 0; i < posAttr.count; i++) {
      uvArr[i * 2] = (posAttr.getX(i) + hw) / w;
      uvArr[i * 2 + 1] = (posAttr.getY(i) + hh) / h;
    }
    octGeo.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));

    const plane = new THREE.Mesh(octGeo, screenMat);
    plane.name = 'screen';

    // Sit cleanly inside the bezel recess: slightly behind the crystal front face
    let screenZ = apertureBox.max.z - 0.045;
    if (namedCrystal) {
      const cBox = new THREE.Box3().setFromObject(namedCrystal);
      screenZ = cBox.min.z - 0.04;
    }
    plane.position.set(apCenter.x, apCenter.y, screenZ);
    root.add(plane);
    activeScreenMesh = plane;
  }

  // 6. Wire 4 clickable 3D buttons aligned directly onto the watch's actual side pushers
  const yRatio = isSketchfabModel ? 0.147 : 0.245;
  const xRatio = isSketchfabModel ? 0.478 : 0.505;
  const zOffset = isSketchfabModel ? 0.08 : 0.0;

  const buttonDefs = [
    { id: 'adjust', name: 'button_adjust', label: 'ADJUST · Lap / Reset', side: -1, yRatio },
    { id: 'mode', name: 'button_mode', label: 'MODE · WT / STW / TMR', side: -1, yRatio: -yRatio },
    { id: 'light', name: 'button_light', label: 'LIGHT · Amber LED', side: 1, yRatio },
    { id: 'search', name: 'button_search', label: 'SEARCH · Start / Stop / City', side: 1, yRatio: -yRatio }
  ];

  const buttonsGroup = new THREE.Group();
  buttonsGroup.name = 'buttons_interactive';
  root.add(buttonsGroup);

  const buttonEntries = [];

  for (const def of buttonDefs) {
    const existing = findNode(gltfScene, [def.name, def.id]);
    if (existing) {
      existing.traverse((child) => {
        if (child.isMesh) {
          child.userData.buttonId = def.id;
          child.userData.buttonLabel = def.label;
        }
      });
      const bBox = new THREE.Box3().setFromObject(existing);
      const bCenter = new THREE.Vector3();
      const bSize = new THREE.Vector3();
      bBox.getCenter(bCenter);
      bBox.getSize(bSize);

      const hitMesh = new THREE.Mesh(
        new THREE.BoxGeometry(
          Math.max(0.55, bSize.x * 1.45),
          Math.max(0.65, bSize.y * 1.45),
          Math.max(0.65, bSize.z * 1.45)
        ),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hitMesh.position.copy(bCenter);
      hitMesh.userData.buttonId = def.id;
      hitMesh.userData.buttonLabel = def.label;
      buttonsGroup.add(hitMesh);

      buttonEntries.push({
        id: def.id,
        label: def.label,
        group: existing,
        cap: existing,
        hitMesh,
        material: existing.material || null,
        hoverHalo: null,
        restX: existing.position.x,
        side: def.side,
        pressAmount: 0
      });
    } else {
      // Align invisible hitboxes + hover-only amber highlight rings directly over the GLB's native pushers
      const btn = new THREE.Group();
      btn.name = def.name;
      const bx = def.side * (scaledSize.x * xRatio);
      const by = def.yRatio * scaledSize.y;
      btn.position.set(bx, by, zOffset);

      // Subtle amber highlight cap shown ONLY on hover/press (never floating gray blocks at rest)
      const haloMat = new THREE.MeshBasicMaterial({
        color: 0xffa63a,
        transparent: true,
        opacity: 0.0,
        depthWrite: false
      });
      const hoverHalo = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.56, 0.44), haloMat);
      hoverHalo.position.x = def.side * 0.04;
      hoverHalo.visible = false;

      // Generous invisible raycast hit volume right around the silver pusher
      const hitMesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.85, 0.92, 0.95),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hitMesh.position.x = def.side * 0.06;
      hitMesh.userData.buttonId = def.id;
      hitMesh.userData.buttonLabel = def.label;

      btn.add(hoverHalo, hitMesh);
      buttonsGroup.add(btn);

      buttonEntries.push({
        id: def.id,
        label: def.label,
        group: btn,
        cap: null,
        hitMesh,
        material: null,
        hoverHalo,
        haloMat,
        restX: btn.position.x,
        side: def.side,
        pressAmount: 0
      });
    }
  }

  // Warm amber bounce light right in front of the LCD
  const ledLight = new THREE.PointLight(0xff9b26, 0, 5.5, 2.0);
  ledLight.position.set(0, -0.25, 1.55);
  root.add(ledLight);

  return {
    root,
    isCustomGlb: true,
    parts: {
      case: namedCase,
      bezel: namedBezel,
      crystal: namedCrystal,
      screen: activeScreenMesh,
      buttons: namedButtons || buttonsGroup,
      caseback: namedCaseback,
      strap: namedStrap
    },
    buttons: buttonEntries,
    screenMaterial: screenMat,
    ledLight
  };
}

/**
 * Loads /models/watch.glb if present, otherwise builds the procedural AE-1200WH watch.
 * Pass ?fallback=1 in the URL to preview the procedural watch without removing watch.glb.
 */
export async function loadWatchModel(screenCanvas) {
  const params = new URLSearchParams(window.location.search);
  const forceFallback = params.get('fallback') === '1';

  let watchRig = null;

  if (!forceFallback) {
    try {
      const url = '/models/watch.glb';
      const resp = await fetch(url);
      const contentType = (resp.headers.get('content-type') || '').toLowerCase();
      if (resp.ok && !contentType.includes('text/html')) {
        const buffer = await resp.arrayBuffer();
        const loader = new GLTFLoader();
        const gltf = await loader.parseAsync(buffer, '/');
        watchRig = adaptLoadedGlb(gltf.scene, screenCanvas);
      }
    } catch {
      // Cleanly fall back to procedural watch
    }
  }

  if (!watchRig) {
    watchRig = createProceduralWatch(screenCanvas);
  }

  watchRig.hoveredButtonId = null;

  watchRig.triggerButtonAnim = (buttonId) => {
    const entry = watchRig.buttons.find((b) => b.id === buttonId);
    if (entry) {
      entry.pressAmount = 1.0;
    }
  };

  watchRig.setHoveredButton = (buttonId) => {
    watchRig.hoveredButtonId = buttonId;
    for (const b of watchRig.buttons) {
      const active = b.id === buttonId;
      if (b.material && b.material.emissive) {
        b.material.emissive.setHex(active ? 0xff9c2a : 0x000000);
        b.material.emissiveIntensity = active ? 0.55 : 0;
      }
      if (b.hoverHalo && b.haloMat) {
        b.hoverHalo.visible = active || b.pressAmount > 0.01;
        b.haloMat.opacity = active ? 0.42 : 0.0;
      }
    }
  };

  watchRig.updateLed = (intensity) => {
    if (watchRig.screenMaterial) {
      watchRig.screenMaterial.emissiveIntensity = 0.08 + intensity * 1.15;
    }
    if (watchRig.ledLight) {
      watchRig.ledLight.intensity = intensity * 5.2;
    }
  };

  watchRig.update = (dt) => {
    for (const b of watchRig.buttons) {
      if (b.pressAmount > 0.001) {
        b.pressAmount = Math.max(0, b.pressAmount - dt * 5.2);
        const inward = Math.sin(b.pressAmount * Math.PI) * 0.11;
        b.group.position.x = b.restX - b.side * inward;
        if (b.hoverHalo && b.haloMat) {
          b.hoverHalo.visible = true;
          b.haloMat.opacity = Math.max(
            watchRig.hoveredButtonId === b.id ? 0.42 : 0,
            b.pressAmount * 0.65
          );
        }
      } else {
        b.group.position.x = b.restX;
        if (b.hoverHalo && b.haloMat && watchRig.hoveredButtonId !== b.id) {
          b.hoverHalo.visible = false;
          b.haloMat.opacity = 0;
        }
      }
    }
  };

  return watchRig;
}
