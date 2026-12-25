/* ==========================================================================
   THERMO-SENTRY Interactive 360° Blender PBR 3D Studio (Three.js r170)
   Loads ./assets/thermo_sentry_3d.glb with full PBR materials, RoomEnvironment
   metallic IBL reflections, OrbitControls 360° orbit/zoom, Open Lid animation,
   Exploded View 6-layer interpolation, live 3D engineering callout leader lines
   with component numbers, direct 3D click selection, and persistent highlights.
   ========================================================================== */

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const container = document.getElementById('threeViewport');
const loadingEl = document.getElementById('threeLoading');
const btnAutoSpin = document.getElementById('btnAutoSpin');
const btnResetCam = document.getElementById('btnResetCam');

// Live 3D Callout DOM elements
const calloutLayer = document.getElementById('threeCalloutLayer');
const calloutSvg = document.getElementById('threeCalloutSvg');
const calloutLineShadow = document.getElementById('calloutLineShadow');
const calloutLine = document.getElementById('calloutLine');
const calloutPulse = document.getElementById('calloutPulse');
const calloutDotOuter = document.getElementById('calloutDotOuter');
const calloutDot = document.getElementById('calloutDot');
const calloutCard = document.getElementById('threeCalloutCard');
const calloutNum = document.getElementById('calloutNum');
const calloutName = document.getElementById('calloutName');
const calloutMat = document.getElementById('calloutMat');

if (container) {
  const scene = new THREE.Scene();

  const camera = new THREE.PerspectiveCamera(
    36,
    Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
    0.05,
    30
  );
  const DEFAULT_CAM_POS = new THREE.Vector3(-0.78, 0.74, 1.12);
  const DEFAULT_TARGET = new THREE.Vector3(0.0, 0.25, 0.0);
  camera.position.copy(DEFAULT_CAM_POS);

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance'
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(container.clientWidth || 720, container.clientHeight || 432);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.14;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);

  // Studio IBL Environment (authentic reflections on 20 SS 304 trays & chrome hardware)
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  scene.environmentIntensity = 0.92;

  // Calibrated 3-point Botanical Studio Lighting
  const hemiLight = new THREE.HemisphereLight(0xf6f3ea, 0x3b4d42, 0.44);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xfff6e6, 2.05);
  keyLight.position.set(-1.6, 2.4, 2.0);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.camera.near = 0.4;
  keyLight.shadow.camera.far = 7.5;
  const d = 1.1;
  keyLight.shadow.camera.left = -d;
  keyLight.shadow.camera.right = d;
  keyLight.shadow.camera.top = d;
  keyLight.shadow.camera.bottom = -d;
  keyLight.shadow.bias = -0.0005;
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight(0xdcf5ee, 0.76);
  fillLight.position.set(1.9, 1.3, 1.4);
  scene.add(fillLight);

  const rimLight = new THREE.DirectionalLight(0xf2ffe8, 1.12);
  rimLight.position.set(0.4, 1.9, -2.0);
  scene.add(rimLight);

  // Soft grounded studio contact shadow floor
  const shadowGeo = new THREE.PlaneGeometry(4.2, 4.2);
  const shadowMat = new THREE.ShadowMaterial({ opacity: 0.36 });
  const shadowFloor = new THREE.Mesh(shadowGeo, shadowMat);
  shadowFloor.rotation.x = -Math.PI / 2;
  shadowFloor.position.y = -0.001;
  shadowFloor.receiveShadow = true;
  scene.add(shadowFloor);

  // Full 360° Interactive OrbitControls
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(DEFAULT_TARGET);
  controls.enableDamping = true;
  controls.dampingFactor = 0.065;
  controls.enablePan = true;
  controls.minDistance = 0.52;
  controls.maxDistance = 3.2;
  controls.maxPolarAngle = Math.PI * 0.495;
  controls.autoRotate = true;
  controls.autoRotateSpeed = 0.95;
  controls.update();

  // Pause auto-spin the moment user interacts directly
  controls.addEventListener('start', () => {
    if (controls.autoRotate) {
      controls.autoRotate = false;
      if (btnAutoSpin) btnAutoSpin.classList.remove('active');
    }
  });

  if (btnAutoSpin) {
    btnAutoSpin.addEventListener('click', () => {
      controls.autoRotate = !controls.autoRotate;
      btnAutoSpin.classList.toggle('active', controls.autoRotate);
    });
  }

  // Smooth camera reset state
  let camGoalPos = null;
  let camGoalTarget = null;

  function resetCamera(exploded = false) {
    if (exploded) {
      camGoalPos = new THREE.Vector3(-1.42, 1.12, 1.94);
      camGoalTarget = new THREE.Vector3(0.0, 0.56, 0.0);
    } else {
      camGoalPos = DEFAULT_CAM_POS.clone();
      camGoalTarget = DEFAULT_TARGET.clone();
    }
  }

  if (btnResetCam) {
    btnResetCam.addEventListener('click', () => resetCamera(targetExplode > 0.2));
  }

  // 3D Layer References & Animation Targets
  const layers = {
    shell: null,
    pu: null,
    pcm: null,
    trays: null,
    lidPivot: null,
    strip: null
  };
  const restPos = {};
  let modelLoaded = false;
  let meshCount = 0;
  let isVisible = true;
  let rootObj = null;

  // Default startup pose: Open Lid 100° so visitor immediately sees TVB-N QR card + 20 SS304 trays!
  let targetExplode = 0.0;
  let currentExplode = 0.0;
  let targetLidOpen = 1.0;
  let currentLidOpen = 1.0;

  // Component pin mapping: 0=Lid, 1=Strip, 2=Trays, 3=SSPCM, 4=PU, 5=HDPE
  const PIN_LAYER_KEYS = ['lidPivot', 'strip', 'trays', 'pcm', 'pu', 'shell'];
  let activePinIdx = 1; // Defaults to Component 02 (visible on Open Lid)
  let pulseStrength = 0.0;
  let lastSideRight = true;
  let smoothCardY = null;

  // Reusable math scratch vectors (zero per-frame GC churn)
  const tmpBox = new THREE.Box3();
  const tmpMeshBox = new THREE.Box3();
  const tmpCenter = new THREE.Vector3();
  const tmpSize = new THREE.Vector3();
  const tmpAnchor = new THREE.Vector3();
  const tmpProj = new THREE.Vector3();
  const tmpCamDir = new THREE.Vector3();

  // Raycaster for direct click-on-3D-component selection
  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();
  let downX = 0;
  let downY = 0;

  renderer.domElement.addEventListener('pointerdown', (e) => {
    downX = e.clientX;
    downY = e.clientY;
  });

  renderer.domElement.addEventListener('pointerup', (e) => {
    if (!modelLoaded || !rootObj) return;
    if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
    const rect = renderer.domElement.getBoundingClientRect();
    pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointerNdc, camera);
    const hits = raycaster.intersectObject(rootObj, true);
    for (const hit of hits) {
      const hitPin = resolvePinFromObject(hit.object);
      if (hitPin !== -1) {
        if (typeof window.onTS3DPinSelect === 'function') {
          window.onTS3DPinSelect(hitPin);
        }
        break;
      }
    }
  });

  function resolvePinFromObject(obj) {
    // Check strip BEFORE lidPivot because strip is a child of lidPivot
    const order = [
      ['strip', 1],
      ['lidPivot', 0],
      ['trays', 2],
      ['pcm', 3],
      ['pu', 4],
      ['shell', 5]
    ];
    for (const [key, idx] of order) {
      if (layers[key] && isDescendant(obj, layers[key])) return idx;
    }
    return -1;
  }

  function isDescendant(child, parent) {
    let cur = child;
    while (cur) {
      if (cur === parent) return true;
      cur = cur.parent;
    }
    return false;
  }

  const loader = new GLTFLoader();
  loader.load(
    './assets/thermo_sentry_3d.glb',
    (gltf) => {
      rootObj = gltf.scene;
      scene.add(rootObj);

      rootObj.traverse((obj) => {
        if (obj.isMesh) {
          meshCount += 1;
          obj.castShadow = true;
          obj.receiveShadow = true;
          if (obj.material && obj.material.isMeshStandardMaterial) {
            obj.material = obj.material.clone();
          }
        }
        if (obj.name === 'Layer06_HDPE_Outer_Shell') layers.shell = obj;
        else if (obj.name === 'Layer05_PU_Insulation_30mm') layers.pu = obj;
        else if (obj.name === 'Layer04_SSPCM_Palm_Plate_3_5kg') layers.pcm = obj;
        else if (obj.name === 'Layer03_20_SS304_Meal_Trays') layers.trays = obj;
        else if (obj.name === 'Layer01_Lid_Hinge_Pivot') layers.lidPivot = obj;
        else if (obj.name === 'Layer02_TVBN_QR_BioStrip') layers.strip = obj;
      });

      Object.entries(layers).forEach(([k, obj]) => {
        if (obj) restPos[k] = obj.position.clone();
      });

      modelLoaded = true;
      applyLayerPose(currentExplode, currentLidOpen);
      if (loadingEl) loadingEl.classList.add('hidden');
      if (calloutLayer) calloutLayer.classList.add('visible');
    },
    undefined,
    (err) => {
      console.error('[THERMO-SENTRY 3D] GLB load error:', err);
      if (loadingEl) loadingEl.textContent = 'WebGL 3D fallback active';
    }
  );

  function applyLayerPose(e, lidAmt) {
    if (!modelLoaded) return;
    if (layers.pu && restPos.pu) layers.pu.position.y = restPos.pu.y + e * 0.23;
    if (layers.pcm && restPos.pcm) layers.pcm.position.y = restPos.pcm.y + e * 0.55;
    if (layers.trays && restPos.trays) layers.trays.position.y = restPos.trays.y + e * 0.62;
    if (layers.lidPivot && restPos.lidPivot) {
      layers.lidPivot.position.y = restPos.lidPivot.y + e * 0.74;
      layers.lidPivot.rotation.x = -(lidAmt * (1.0 - Math.min(1, e * 2.5))) * (100 * Math.PI / 180);
    }
    if (layers.strip && restPos.strip) {
      layers.strip.position.y = restPos.strip.y - e * 0.085;
      layers.strip.rotation.x = -e * (62 * Math.PI / 180);
    }
  }

  function clearAllEmissive() {
    Object.values(layers).forEach((obj) => {
      if (!obj) return;
      obj.traverse((child) => {
        if (child.isMesh && child.material && 'emissive' in child.material) {
          child.material.emissive.setRGB(0, 0, 0);
        }
      });
    });
  }

  function applyActiveHighlight(dt) {
    if (!modelLoaded) return;
    const key = PIN_LAYER_KEYS[activePinIdx];
    const targetObj = key ? layers[key] : null;
    if (!targetObj) return;

    if (pulseStrength > 0) {
      pulseStrength = Math.max(0, pulseStrength - dt * 1.45);
    }
    // Steady unmistakable botanical glow (0.14) + arrival flash pulse (+0.26)
    const glow = 0.14 + Math.sin(pulseStrength * Math.PI) * 0.26;

    targetObj.traverse((child) => {
      if (child.isMesh && child.material && 'emissive' in child.material) {
        if (key === 'lidPivot' && layers.strip && isDescendant(child, layers.strip)) return;
        child.material.emissive.setRGB(0.22 * glow, 0.78 * glow, 0.32 * glow);
      }
    });
  }

  // Compute exact visible surface world anchor for the active 3D component
  function computeLayerWorldAnchor(pinIdx, outVec) {
    const key = PIN_LAYER_KEYS[pinIdx];
    const obj = key ? layers[key] : null;
    if (!obj) return false;

    obj.updateWorldMatrix(true, true);
    tmpBox.makeEmpty();
    obj.traverse((child) => {
      if (!child.isMesh) return;
      if (key === 'lidPivot' && layers.strip && isDescendant(child, layers.strip)) return;
      tmpMeshBox.setFromObject(child);
      if (!tmpMeshBox.isEmpty()) tmpBox.union(tmpMeshBox);
    });
    if (tmpBox.isEmpty()) return false;

    tmpBox.getCenter(tmpCenter);
    tmpBox.getSize(tmpSize);

    // Direction from component center toward camera on XZ plane (so hollow walls anchor on visible front face!)
    tmpCamDir.set(camera.position.x - tmpCenter.x, 0, camera.position.z - tmpCenter.z);
    if (tmpCamDir.lengthSq() > 1e-6) tmpCamDir.normalize();
    else tmpCamDir.set(0, 0, 1);

    const hx = tmpSize.x * 0.5;
    const hz = tmpSize.z * 0.5;

    if (key === 'shell') {
      // Hollow outer green HDPE box -> anchor on visible front wall mid-height
      outVec.set(
        tmpCenter.x + tmpCamDir.x * hx * 0.86,
        tmpBox.min.y + tmpSize.y * 0.44,
        tmpCenter.z + tmpCamDir.z * hz * 0.86
      );
    } else if (key === 'pu') {
      // Hollow cream 3 cm PU foam liner -> anchor on visible upper wall/rim
      outVec.set(
        tmpCenter.x + tmpCamDir.x * hx * 0.84,
        tmpBox.max.y - Math.min(0.035, tmpSize.y * 0.16),
        tmpCenter.z + tmpCamDir.z * hz * 0.84
      );
    } else if (key === 'pcm') {
      // Flat golden-olive 3.5 kg SSPCM plate -> anchor on visible front face
      outVec.set(
        tmpCenter.x + tmpCamDir.x * hx * 0.52,
        tmpCenter.y,
        tmpCenter.z + tmpCamDir.z * hz * 0.52
      );
    } else if (key === 'trays') {
      // 20 SS 304 meal trays stack -> anchor on visible upper-front metallic edge
      outVec.set(
        tmpCenter.x + tmpCamDir.x * hx * 0.56,
        tmpBox.min.y + tmpSize.y * 0.62,
        tmpCenter.z + tmpCamDir.z * hz * 0.56
      );
    } else if (key === 'strip') {
      // TVB-N bio-strip & 4-patch QR card -> dead center of card
      outVec.copy(tmpCenter);
    } else {
      // Lid & silicone gasket -> upper-outer edge of lid away from strip
      outVec.set(
        tmpCenter.x + tmpCamDir.x * hx * 0.42,
        tmpBox.max.y - Math.min(0.04, tmpSize.y * 0.22),
        tmpCenter.z + tmpCamDir.z * hz * 0.35
      );
    }
    return true;
  }

  // Update SVG elbowed engineering leader line & floating numbered badge at 60fps
  function updateCalloutOverlay(dt) {
    if (!modelLoaded || !isVisible || !calloutLayer || !calloutCard || !calloutSvg) return;
    const w = container.clientWidth;
    const h = container.clientHeight;
    if (w < 60 || h < 60) return;

    if (!computeLayerWorldAnchor(activePinIdx, tmpAnchor)) {
      calloutLayer.classList.remove('visible');
      return;
    }

    tmpProj.copy(tmpAnchor).project(camera);
    if (tmpProj.z > 1) {
      calloutLayer.classList.remove('visible');
      return;
    }
    calloutLayer.classList.add('visible');

    const ax = (tmpProj.x * 0.5 + 0.5) * w;
    const ay = (-tmpProj.y * 0.5 + 0.5) * h;

    // Gentle hysteresis so badge doesn't flicker side-to-side when orbiting across center
    if (ax > w * 0.56) lastSideRight = true;
    else if (ax < w * 0.44) lastSideRight = false;

    const cardRect = calloutCard.getBoundingClientRect();
    const cardW = cardRect.width || 210;
    const cardH = cardRect.height || 46;
    const marginX = 14;
    const topSafe = 48;
    const bottomSafe = h - 54;

    // Place card cleanly near left or right viewport margin outside the 3D box
    let cardX = lastSideRight
      ? Math.min(w - cardW - marginX, Math.max(ax + 44, w - cardW - 22))
      : Math.max(marginX, Math.min(ax - 44 - cardW, 22));

    // Guard against crossing over the anchor point on tight mobile widths
    if (lastSideRight && cardX < ax + 18) cardX = w - cardW - marginX;
    if (!lastSideRight && cardX + cardW > ax - 18) cardX = marginX;

    const targetCardY = Math.max(topSafe, Math.min(bottomSafe - cardH, ay - cardH * 0.5 - 12));
    if (smoothCardY === null) smoothCardY = targetCardY;
    else smoothCardY += (targetCardY - smoothCardY) * (1 - Math.exp(-dt * 12));

    const cardY = smoothCardY;
    const cardMidY = cardY + cardH * 0.5;
    const cardEdgeX = lastSideRight ? cardX : cardX + cardW;
    const elbowX = lastSideRight
      ? Math.min(cardEdgeX - 16, ax + Math.max(22, Math.abs(cardMidY - ay) * 0.65))
      : Math.max(cardEdgeX + 16, ax - Math.max(22, Math.abs(cardMidY - ay) * 0.65));

    calloutCard.style.transform = `translate3d(${cardX.toFixed(1)}px, ${cardY.toFixed(1)}px, 0)`;

    const pts = `${ax.toFixed(1)},${ay.toFixed(1)} ${elbowX.toFixed(1)},${cardMidY.toFixed(1)} ${cardEdgeX.toFixed(1)},${cardMidY.toFixed(1)}`;
    calloutSvg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    if (calloutLineShadow) calloutLineShadow.setAttribute('points', pts);
    if (calloutLine) calloutLine.setAttribute('points', pts);
    if (calloutPulse) {
      calloutPulse.setAttribute('cx', ax.toFixed(1));
      calloutPulse.setAttribute('cy', ay.toFixed(1));
    }
    if (calloutDotOuter) {
      calloutDotOuter.setAttribute('cx', ax.toFixed(1));
      calloutDotOuter.setAttribute('cy', ay.toFixed(1));
    }
    if (calloutDot) {
      calloutDot.setAttribute('cx', ax.toFixed(1));
      calloutDot.setAttribute('cy', ay.toFixed(1));
    }
  }

  // Responsive ResizeObserver
  const ro = new ResizeObserver(() => {
    const w = container.clientWidth;
    const h = container.clientHeight;
    if (w > 0 && h > 0) {
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    }
  });
  ro.observe(container);

  // Sync theme lighting
  function applyTheme(dark) {
    scene.environmentIntensity = dark ? 0.92 : 0.78;
    keyLight.intensity = dark ? 2.05 : 1.85;
    hemiLight.intensity = dark ? 0.44 : 0.58;
    shadowMat.opacity = dark ? 0.36 : 0.18;
    renderer.toneMappingExposure = dark ? 1.14 : 1.06;
  }
  applyTheme(document.documentElement.getAttribute('data-theme') === 'dark');

  // Public bridge for app.js
  window.TS3D = {
    setExplode(pct) {
      const next = Math.max(0, Math.min(100, Number(pct))) / 100;
      const wasFlat = targetExplode < 0.15;
      targetExplode = next;
      targetLidOpen = 0.0;
      if (next >= 0.35 && wasFlat) resetCamera(true);
      else if (next < 0.15 && !wasFlat) resetCamera(false);
    },
    setOpenLid(open) {
      targetExplode = 0.0;
      targetLidOpen = open ? 1.0 : 0.0;
      resetCamera(false);
    },
    setActivePin(pinIdx, info = {}, triggerPulse = true) {
      clearAllEmissive();
      activePinIdx = Math.max(0, Math.min(5, Number(pinIdx)));
      if (triggerPulse) pulseStrength = 1.0;
      if (calloutNum && info.num) calloutNum.textContent = info.num;
      if (calloutName && info.title) calloutName.textContent = info.title;
      if (calloutMat && info.matTag !== undefined) calloutMat.textContent = info.matTag;
    },
    highlightPin(pinIdx) {
      clearAllEmissive();
      activePinIdx = Math.max(0, Math.min(5, Number(pinIdx)));
      pulseStrength = 1.0;
    },
    setTheme(dark) {
      applyTheme(dark);
    },
    setVisible(vis) {
      isVisible = Boolean(vis);
    },
    resetCamera() {
      resetCamera(targetExplode > 0.2);
    },
    getState() {
      return {
        loaded: modelLoaded,
        meshCount,
        activePin: activePinIdx,
        calloutVisible: Boolean(calloutLayer && calloutLayer.classList.contains('visible')),
        calloutNum: calloutNum ? calloutNum.textContent : '',
        calloutPoints: calloutLine ? calloutLine.getAttribute('points') : '',
        explodePct: Math.round(currentExplode * 100),
        lidOpen: targetLidOpen > 0.5,
        autoRotate: controls.autoRotate,
        cameraPos: camera.position.toArray().map((n) => Number(n.toFixed(3)))
      };
    }
  };

  let lastTime = performance.now();
  function animate(now) {
    requestAnimationFrame(animate);
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    if (!isVisible) return;

    if (modelLoaded) {
      const k = 1 - Math.exp(-dt * 7.5);
      currentExplode += (targetExplode - currentExplode) * k;
      currentLidOpen += (targetLidOpen - currentLidOpen) * k;
      applyLayerPose(currentExplode, currentLidOpen);
      applyActiveHighlight(dt);
    }

    if (camGoalPos && camGoalTarget) {
      const ck = 1 - Math.exp(-dt * 6.0);
      camera.position.lerp(camGoalPos, ck);
      controls.target.lerp(camGoalTarget, ck);
      if (camera.position.distanceTo(camGoalPos) < 0.015) {
        camGoalPos = null;
        camGoalTarget = null;
      }
    }

    controls.update();
    renderer.render(scene, camera);
    updateCalloutOverlay(dt);
  }
  requestAnimationFrame(animate);
}
