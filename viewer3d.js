/* ==========================================================================
   THERMO-SENTRY Interactive 360° Blender PBR 3D Studio (Three.js r170)
   Loads ./assets/thermo_sentry_3d.glb with full PBR materials, RoomEnvironment
   metallic IBL reflections, OrbitControls 360° orbit/zoom, Open Lid animation,
   Exploded View 6-layer interpolation, and Inspector Pin highlight pulses.
   ========================================================================== */

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const container = document.getElementById('threeViewport');
const loadingEl = document.getElementById('threeLoading');
const btnAutoSpin = document.getElementById('btnAutoSpin');
const btnResetCam = document.getElementById('btnResetCam');

if (container) {
  const scene = new THREE.Scene();

  const camera = new THREE.PerspectiveCamera(
    36,
    Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
    0.05,
    30
  );
  const DEFAULT_CAM_POS = new THREE.Vector3(-0.74, 0.72, 1.06);
  const DEFAULT_TARGET = new THREE.Vector3(0.0, 0.25, 0.0);
  camera.position.copy(DEFAULT_CAM_POS);

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance'
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(container.clientWidth || 720, container.clientHeight || 430);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);

  // Studio IBL Environment (authentic reflections on 20 SS 304 trays & chrome hardware)
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  scene.environmentIntensity = 0.78;

  // Calibrated 3-point Botanical Studio Lighting
  const hemiLight = new THREE.HemisphereLight(0xf6f3ea, 0x3b4d42, 0.55);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xfff6e6, 1.85);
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

  const fillLight = new THREE.DirectionalLight(0xdcf5ee, 0.72);
  fillLight.position.set(1.9, 1.3, 1.4);
  scene.add(fillLight);

  const rimLight = new THREE.DirectionalLight(0xf2ffe8, 1.05);
  rimLight.position.set(0.4, 1.9, -2.0);
  scene.add(rimLight);

  // Soft grounded studio contact shadow floor
  const shadowGeo = new THREE.PlaneGeometry(4.2, 4.2);
  const shadowMat = new THREE.ShadowMaterial({ opacity: 0.18 });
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
  controls.autoRotateSpeed = 1.05;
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
      camGoalPos = new THREE.Vector3(-1.18, 0.98, 1.56);
      camGoalTarget = new THREE.Vector3(0.0, 0.48, 0.0);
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

  // Default startup pose: Open Lid 100° so visitor immediately sees TVB-N QR card + 20 SS304 trays!
  let targetExplode = 0.0;
  let currentExplode = 0.0;
  let targetLidOpen = 1.0;
  let currentLidOpen = 1.0;

  // Pin highlight pulse state (0=Lid, 1=Strip, 2=Trays, 3=SSPCM, 4=PU, 5=HDPE)
  const PIN_LAYER_KEYS = ['lidPivot', 'strip', 'trays', 'pcm', 'pu', 'shell'];
  let pulseLayerKey = null;
  let pulseStrength = 0.0;

  const loader = new GLTFLoader();
  loader.load(
    './assets/thermo_sentry_3d.glb',
    (gltf) => {
      const root = gltf.scene;
      scene.add(root);

      root.traverse((obj) => {
        if (obj.isMesh) {
          meshCount += 1;
          obj.castShadow = true;
          obj.receiveShadow = true;
          // Clone material if needed so highlight pulses never leak across unrelated layers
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
      // Negative X rotation swings lid cleanly UPWARD on its rear hinges (-100 deg)
      layers.lidPivot.rotation.x = -(lidAmt * (1.0 - Math.min(1, e * 2.5))) * (100 * Math.PI / 180);
    }
    if (layers.strip && restPos.strip) {
      layers.strip.position.y = restPos.strip.y - e * 0.085;
      layers.strip.rotation.x = -e * (62 * Math.PI / 180);
    }
  }

  function applyHighlightPulse(dt) {
    if (!modelLoaded || !pulseLayerKey || pulseStrength <= 0.001) return;
    pulseStrength = Math.max(0, pulseStrength - dt * 1.15);
    const targetObj = layers[pulseLayerKey];
    if (!targetObj) return;
    const glow = Math.sin(pulseStrength * Math.PI) * 0.32;
    targetObj.traverse((child) => {
      if (child.isMesh && child.material && 'emissive' in child.material) {
        if (pulseLayerKey === 'lidPivot' && layers.strip && isDescendant(child, layers.strip)) return;
        child.material.emissive.setRGB(0.08 * glow, 0.72 * glow, 0.42 * glow);
      }
    });
    if (pulseStrength <= 0.001) pulseLayerKey = null;
  }

  function isDescendant(child, parent) {
    let cur = child;
    while (cur) {
      if (cur === parent) return true;
      cur = cur.parent;
    }
    return false;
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
    hemiLight.intensity = dark ? 0.42 : 0.58;
    shadowMat.opacity = dark ? 0.38 : 0.18;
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
    highlightPin(pinIdx) {
      // Clear any previous emissive residue cleanly
      if (pulseLayerKey && layers[pulseLayerKey]) {
        layers[pulseLayerKey].traverse((c) => {
          if (c.isMesh && c.material && 'emissive' in c.material) c.material.emissive.setRGB(0, 0, 0);
        });
      }
      pulseLayerKey = PIN_LAYER_KEYS[pinIdx] || null;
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
      applyHighlightPulse(dt);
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
  }
  requestAnimationFrame(animate);
}
