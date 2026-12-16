import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export function initEfootballTrophy3D(containerEl, initialEventName = 'eFootball Championship Cup') {
  if (!containerEl) return null;

  const isSoftwareGl = (() => {
    try {
      const probe = document.createElement('canvas');
      const gl = probe.getContext('webgl2') || probe.getContext('webgl');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param) || '');
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    } catch {
      return true;
    }
  })();

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance'
    });
  } catch (err) {
    containerEl.innerHTML = `
      <div class="w-full h-full flex flex-col items-center justify-center text-center p-6">
        <div class="w-24 h-24 rounded-full bg-yellow-400/15 border border-yellow-300/40 flex items-center justify-center text-yellow-300 font-display text-2xl font-bold mb-2">CUP</div>
        <div class="text-sm font-bold text-yellow-300">${initialEventName}</div>
        <div class="text-xs text-slate-400 mt-1">Piala Kejuaraan eFootball</div>
      </div>`;
    return null;
  }

  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const width = Math.max(containerEl.clientWidth || 420, 260);
  const height = Math.max(containerEl.clientHeight || 340, 280);
  renderer.setSize(width, height);
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.outline = 'none';

  containerEl.innerHTML = '';
  containerEl.appendChild(renderer.domElement);

  const scene = new THREE.Scene();

  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  pmremGenerator.dispose();

  const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 100);
  camera.position.set(0, 2.35, 6.4);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 1.85, 0);
  controls.enablePan = false;
  controls.enableDamping = !isSoftwareGl;
  controls.dampingFactor = 0.06;
  controls.minDistance = 3.8;
  controls.maxDistance = 9.5;
  controls.minPolarAngle = Math.PI * 0.18;
  controls.maxPolarAngle = Math.PI * 0.56;
  controls.autoRotate = !isSoftwareGl;
  controls.autoRotateSpeed = 1.6;
  controls.update();

  // Three-Point Studio Lighting
  const hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x0f172a, 0.85);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xfff3d6, 2.1);
  keyLight.position.set(4.5, 7.5, 5.2);
  if (!isSoftwareGl) {
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 20;
    const d = 3.5;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
  }
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.45);
  rimLight.position.set(-4.5, 4.2, -4.5);
  scene.add(rimLight);

  const magentaRim = new THREE.PointLight(0xec4899, 1.6, 10);
  magentaRim.position.set(2.4, 2.8, -2.5);
  scene.add(magentaRim);

  // Materials (varied roughness & metalness)
  const goldMat = new THREE.MeshPhysicalMaterial({
    color: 0xfacc15,
    metalness: 0.95,
    roughness: 0.16,
    clearcoat: 0.65,
    clearcoatRoughness: 0.12
  });

  const brushedGoldMat = new THREE.MeshStandardMaterial({
    color: 0xeab308,
    metalness: 0.9,
    roughness: 0.28
  });

  const obsidianMat = new THREE.MeshStandardMaterial({
    color: 0x090f20,
    metalness: 0.25,
    roughness: 0.56
  });

  const royalNavyMat = new THREE.MeshPhysicalMaterial({
    color: 0x10285a,
    metalness: 0.65,
    roughness: 0.24,
    clearcoat: 0.9,
    clearcoatRoughness: 0.08
  });

  const cyanGlowMat = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x0891b2,
    emissiveIntensity: 0.95,
    metalness: 0.35,
    roughness: 0.22
  });

  const silverBallMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    metalness: 0.72,
    roughness: 0.22
  });

  // Procedural Engraved Plaque Texture
  const plaqueCanvas = document.createElement('canvas');
  plaqueCanvas.width = 1024;
  plaqueCanvas.height = 256;
  const pCtx = plaqueCanvas.getContext('2d');
  const plaqueTex = new THREE.CanvasTexture(plaqueCanvas);
  plaqueTex.colorSpace = THREE.SRGBColorSpace;
  plaqueTex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy() || 1);

  function drawPlaque(titleText) {
    const cleanTitle = String(titleText || 'eFootball Championship').toUpperCase().slice(0, 32);
    const grad = pCtx.createLinearGradient(0, 0, 1024, 0);
    grad.addColorStop(0, '#78350f');
    grad.addColorStop(0.25, '#facc15');
    grad.addColorStop(0.5, '#fef08a');
    grad.addColorStop(0.75, '#eab308');
    grad.addColorStop(1, '#78350f');
    pCtx.fillStyle = grad;
    pCtx.fillRect(0, 0, 1024, 256);

    pCtx.strokeStyle = '#090f20';
    pCtx.lineWidth = 10;
    pCtx.strokeRect(18, 18, 988, 220);

    pCtx.fillStyle = '#060b19';
    pCtx.textAlign = 'center';
    pCtx.font = '700 44px "Chakra Petch", sans-serif';
    pCtx.fillText('eFOOTBALL CHAMPIONSHIP TROPHY', 512, 108);

    pCtx.font = '700 34px "Chakra Petch", sans-serif';
    pCtx.fillStyle = '#1e293b';
    pCtx.fillText(cleanTitle, 512, 178);
    plaqueTex.needsUpdate = true;
  }
  drawPlaque(initialEventName);

  const plaqueMat = new THREE.MeshStandardMaterial({
    map: plaqueTex,
    metalness: 0.85,
    roughness: 0.25
  });

  // Ground contact shadow disc
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 256;
  shadowCanvas.height = 256;
  const sCtx = shadowCanvas.getContext('2d');
  const sGrad = sCtx.createRadialGradient(128, 128, 18, 128, 128, 122);
  sGrad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  sGrad.addColorStop(0.6, 'rgba(2, 6, 23, 0.32)');
  sGrad.addColorStop(1, 'rgba(2, 6, 23, 0)');
  sCtx.fillStyle = sGrad;
  sCtx.fillRect(0, 0, 256, 256);
  const shadowTex = new THREE.CanvasTexture(shadowCanvas);
  const contactShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(3.4, 3.4),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.01;
  scene.add(contactShadow);

  // Composite Trophy Group (bottom-center pivot at y = 0)
  const trophyGroup = new THREE.Group();

  // 1. Lower Obsidian Tier
  const baseLower = new THREE.Mesh(new THREE.CylinderGeometry(1.06, 1.2, 0.26, 8), obsidianMat);
  baseLower.position.y = 0.13;
  baseLower.receiveShadow = true;
  trophyGroup.add(baseLower);

  // 2. Gold Base Trim Ring
  const baseTrim = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.07, 0.08, 32), goldMat);
  baseTrim.position.y = 0.29;
  trophyGroup.add(baseTrim);

  // 3. Upper Plinth + Engraved Plaque Collar
  const baseUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.96, 0.42, 32), obsidianMat);
  baseUpper.position.y = 0.54;
  trophyGroup.add(baseUpper);

  const plaqueCylinder = new THREE.Mesh(
    new THREE.CylinderGeometry(0.92, 0.96, 0.26, 48, 1, true, -Math.PI * 0.42, Math.PI * 0.84),
    plaqueMat
  );
  plaqueCylinder.position.y = 0.54;
  trophyGroup.add(plaqueCylinder);

  // 4. Glowing Cyan Collar Ring
  const collarRing = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.038, 16, 48), cyanGlowMat);
  collarRing.rotation.x = Math.PI / 2;
  collarRing.position.y = 0.77;
  trophyGroup.add(collarRing);

  // 5. Sculpted Fluted Pedestal Stem (LatheGeometry)
  const stemPoints = [
    new THREE.Vector2(0.72, 0.78),
    new THREE.Vector2(0.55, 0.94),
    new THREE.Vector2(0.32, 1.24),
    new THREE.Vector2(0.24, 1.54),
    new THREE.Vector2(0.34, 1.72),
    new THREE.Vector2(0.26, 1.84)
  ];
  const stemMesh = new THREE.Mesh(new THREE.LatheGeometry(stemPoints, 36), brushedGoldMat);
  stemMesh.castShadow = true;
  trophyGroup.add(stemMesh);

  // 6. Main Championship Chalice Bowl (LatheGeometry)
  const bowlOuterPts = [
    new THREE.Vector2(0.26, 1.82),
    new THREE.Vector2(0.54, 1.98),
    new THREE.Vector2(0.86, 2.34),
    new THREE.Vector2(1.06, 2.86),
    new THREE.Vector2(1.14, 3.22),
    new THREE.Vector2(1.06, 3.26),
    new THREE.Vector2(0.98, 3.22),
    new THREE.Vector2(0.84, 2.74),
    new THREE.Vector2(0.46, 2.18),
    new THREE.Vector2(0.01, 2.02)
  ];
  const bowlMesh = new THREE.Mesh(new THREE.LatheGeometry(bowlOuterPts, 48), goldMat);
  bowlMesh.castShadow = true;
  trophyGroup.add(bowlMesh);

  // 7. Royal Navy Inner Core Band around Chalice
  const innerShellPts = [
    new THREE.Vector2(0.58, 2.06),
    new THREE.Vector2(0.89, 2.42),
    new THREE.Vector2(1.05, 2.86),
    new THREE.Vector2(1.01, 2.88),
    new THREE.Vector2(0.84, 2.44),
    new THREE.Vector2(0.54, 2.08)
  ];
  const navyAccent = new THREE.Mesh(new THREE.LatheGeometry(innerShellPts, 48), royalNavyMat);
  trophyGroup.add(navyAccent);

  // 8. Double Wing Trophy Handles (Left & Right)
  const handleCurveR = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.44, 1.95, 0),
    new THREE.Vector3(1.18, 2.18, 0),
    new THREE.Vector3(1.52, 2.78, 0),
    new THREE.Vector3(1.36, 3.36, 0),
    new THREE.Vector3(1.05, 3.16, 0)
  ]);
  const handleR = new THREE.Mesh(new THREE.TubeGeometry(handleCurveR, 36, 0.065, 14, false), goldMat);
  handleR.castShadow = true;
  trophyGroup.add(handleR);

  const handleL = handleR.clone();
  handleL.scale.x = -1;
  trophyGroup.add(handleL);

  // 9. Orbiting eFootball Halo Ring
  const haloRing = new THREE.Mesh(new THREE.TorusGeometry(1.38, 0.024, 12, 64), cyanGlowMat);
  haloRing.position.y = 2.68;
  haloRing.rotation.x = Math.PI * 0.42;
  haloRing.rotation.y = Math.PI * 0.14;
  trophyGroup.add(haloRing);

  // 10. Floating Crowned Football Centerpiece
  const ballGroup = new THREE.Group();
  ballGroup.position.y = 3.24;

  const ballSphere = new THREE.Mesh(new THREE.IcosahedronGeometry(0.44, 1), silverBallMat);
  ballSphere.castShadow = true;
  ballGroup.add(ballSphere);

  const ballPanels = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.446, 0),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, wireframe: true })
  );
  ballGroup.add(ballPanels);

  const crownRing = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.032, 12, 36), goldMat);
  crownRing.rotation.x = Math.PI / 2;
  crownRing.position.y = -0.18;
  ballGroup.add(crownRing);

  trophyGroup.add(ballGroup);
  scene.add(trophyGroup);

  // Animation loop with software-WebGL safe pacing
  const clock = new THREE.Clock();
  let frameId = 0;
  let disposed = false;

  function afterDraw(cb) {
    const gl = renderer.getContext();
    if (!gl || typeof gl.fenceSync !== 'function') {
      frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        frameId = window.setTimeout(cb, 80);
      }
    };
    frameId = window.setTimeout(poll, 5);
  }

  function tick() {
    if (disposed) return;
    const elapsed = clock.getElapsedTime();
    ballGroup.position.y = 3.24 + Math.sin(elapsed * 2.1) * 0.06;
    ballGroup.rotation.y = elapsed * 0.65;
    haloRing.rotation.z = elapsed * 0.35;
    controls.update();
    renderer.render(scene, camera);

    if (isSoftwareGl) {
      afterDraw(tick);
    } else {
      frameId = requestAnimationFrame(tick);
    }
  }

  tick();

  const resizeObserver = new ResizeObserver(() => {
    if (disposed) return;
    const w = Math.max(containerEl.clientWidth || 420, 260);
    const h = Math.max(containerEl.clientHeight || 340, 280);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  });
  resizeObserver.observe(containerEl);

  renderer.domElement.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    cancelAnimationFrame(frameId);
    clearTimeout(frameId);
  });

  renderer.domElement.addEventListener('webglcontextrestored', () => {
    if (!disposed) tick();
  });

  return {
    updateTitle(newTitle) {
      drawPlaque(newTitle);
    },
    resetCamera() {
      camera.position.set(0, 2.35, 6.4);
      controls.target.set(0, 1.85, 0);
      controls.update();
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      controls.dispose();
      envTex.dispose();
      plaqueTex.dispose();
      shadowTex.dispose();
      renderer.dispose();
    }
  };
}
