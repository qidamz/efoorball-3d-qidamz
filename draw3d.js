import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const _vec3 = new THREE.Vector3();

function loadLogoImage(src) {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function createProceduralPitchTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 640;
  const ctx = canvas.getContext('2d');

  // Alternating mowing stripes
  const stripeCount = 12;
  const stripeW = canvas.width / stripeCount;
  for (let i = 0; i < stripeCount; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#166534' : '#15803d';
    ctx.fillRect(i * stripeW, 0, stripeW, canvas.height);
  }

  // Subtle turf grain
  ctx.fillStyle = 'rgba(255,255,255,0.03)';
  for (let i = 0; i < 900; i++) {
    ctx.fillRect(Math.random() * canvas.width, Math.random() * canvas.height, 2, 2);
  }

  // Pitch markings
  const padX = 54;
  const padY = 44;
  const fw = canvas.width - padX * 2;
  const fh = canvas.height - padY * 2;
  const midX = canvas.width / 2;
  const midY = canvas.height / 2;

  ctx.strokeStyle = 'rgba(248, 250, 252, 0.92)';
  ctx.lineWidth = 5;
  ctx.strokeRect(padX, padY, fw, fh);

  // Halfway line & center circle
  ctx.beginPath();
  ctx.moveTo(midX, padY);
  ctx.lineTo(midX, padY + fh);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(midX, midY, 82, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.arc(midX, midY, 6, 0, Math.PI * 2);
  ctx.fill();

  // Left & right penalty boxes
  const boxW = 148;
  const boxH = 290;
  const goalBoxW = 54;
  const goalBoxH = 146;

  ctx.strokeRect(padX, midY - boxH / 2, boxW, boxH);
  ctx.strokeRect(padX, midY - goalBoxH / 2, goalBoxW, goalBoxH);
  ctx.strokeRect(padX + fw - boxW, midY - boxH / 2, boxW, boxH);
  ctx.strokeRect(padX + fw - goalBoxW, midY - goalBoxH / 2, goalBoxW, goalBoxH);

  // Penalty arcs
  ctx.beginPath();
  ctx.arc(padX + 105, midY, 68, -0.68, 0.68);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(padX + fw - 105, midY, 68, Math.PI - 0.68, Math.PI + 0.68);
  ctx.stroke();

  // Corner arcs
  const rC = 20;
  [
    [padX, padY, 0, Math.PI / 2],
    [padX + fw, padY, Math.PI / 2, Math.PI],
    [padX + fw, padY + fh, Math.PI, Math.PI * 1.5],
    [padX, padY + fh, Math.PI * 1.5, Math.PI * 2]
  ].forEach(([cx, cy, a0, a1]) => {
    ctx.beginPath();
    ctx.arc(cx, cy, rC, a0, a1);
    ctx.stroke();
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createDrawAudioEngine() {
  let ctx = null;
  let enabled = true;

  function ensureCtx() {
    if (!enabled) return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!ctx) ctx = new AudioCtx();
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  return {
    setEnabled(val) {
      enabled = Boolean(val);
    },
    isEnabled() {
      return enabled;
    },
    playSpinTick(step = 0) {
      const c = ensureCtx();
      if (!c) return;
      const now = c.currentTime;
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = 'triangle';
      const freq = 260 + (step % 8) * 55;
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.18, now + 0.06);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.055, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(now);
      osc.stop(now + 0.085);
    },
    playRevealBurst() {
      const c = ensureCtx();
      if (!c) return;
      const now = c.currentTime;
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
        const osc = c.createOscillator();
        const gain = c.createGain();
        osc.type = idx === 0 ? 'sawtooth' : 'triangle';
        const t0 = now + idx * 0.045;
        osc.frequency.setValueAtTime(freq, t0);
        gain.gain.setValueAtTime(0.001, t0);
        gain.gain.exponentialRampToValueAtTime(idx === 0 ? 0.05 : 0.065, t0 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.42);
        osc.connect(gain);
        gain.connect(c.destination);
        osc.start(t0);
        osc.stop(t0 + 0.45);
      });
    },
    playFinale() {
      const c = ensureCtx();
      if (!c) return;
      const now = c.currentTime;
      [440, 554.37, 659.25, 880].forEach((freq, idx) => {
        const osc = c.createOscillator();
        const gain = c.createGain();
        osc.type = 'triangle';
        const t0 = now + idx * 0.08;
        osc.frequency.setValueAtTime(freq, t0);
        gain.gain.setValueAtTime(0.001, t0);
        gain.gain.exponentialRampToValueAtTime(0.08, t0 + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.65);
        osc.connect(gain);
        gain.connect(c.destination);
        osc.start(t0);
        osc.stop(t0 + 0.68);
      });
    },
    dispose() {
      if (ctx) {
        try { ctx.close(); } catch {}
        ctx = null;
      }
    }
  };
}

export function createGroupDrawTheater(containerEl, options = {}) {
  if (!containerEl) return null;

  const {
    tournamentName = 'eFootball Championship',
    groups = [], // [{ group: 'A', items: [{ playerName, clubName, playstyle, logoUrl }] }]
    onProgress = null,
    onComplete = null
  } = options;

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
      powerPreference: 'high-performance'
    });
  } catch {
    return null;
  }

  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const width = Math.max(containerEl.clientWidth || 800, 320);
  const height = Math.max(containerEl.clientHeight || 480, 320);
  renderer.setSize(width, height);
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.outline = 'none';

  containerEl.innerHTML = '';
  containerEl.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x030712);
  scene.fog = new THREE.FogExp2(0x030712, 0.026);

  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  pmremGenerator.dispose();

  const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 120);
  camera.position.set(0, 4.35, 11.4);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 2.15, -0.5);
  controls.enablePan = false;
  controls.enableDamping = !isSoftwareGl;
  controls.dampingFactor = 0.06;
  controls.minDistance = 6.5;
  controls.maxDistance = 16.5;
  controls.minPolarAngle = Math.PI * 0.14;
  controls.maxPolarAngle = Math.PI * 0.48;
  controls.update();

  // Studio + Stadium Lighting
  const hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x090f20, 0.78);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xfff5dc, 1.9);
  keyLight.position.set(5, 10, 7);
  if (!isSoftwareGl) {
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    const d = 8.5;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
  }
  scene.add(keyLight);

  const stageSpotlightL = new THREE.SpotLight(0x38bdf8, 42, 26, Math.PI / 5, 0.55, 1.4);
  stageSpotlightL.position.set(-7.8, 6.2, -3.5);
  stageSpotlightL.target.position.set(0, 1.8, 0.6);
  scene.add(stageSpotlightL);
  scene.add(stageSpotlightL.target);

  const stageSpotlightR = new THREE.SpotLight(0xfde047, 42, 26, Math.PI / 5, 0.55, 1.4);
  stageSpotlightR.position.set(7.8, 6.2, -3.5);
  stageSpotlightR.target.position.set(0, 1.8, 0.6);
  scene.add(stageSpotlightR);
  scene.add(stageSpotlightR.target);

  const revealRimLight = new THREE.PointLight(0xec4899, 6, 12);
  revealRimLight.position.set(0, 2.6, 2.2);
  scene.add(revealRimLight);

  // Dark Arena Floor (surrounding stadium base)
  const arenaFloor = new THREE.Mesh(
    new THREE.CircleGeometry(42, 64),
    new THREE.MeshStandardMaterial({ color: 0x040916, roughness: 0.88, metalness: 0.15 })
  );
  arenaFloor.rotation.x = -Math.PI / 2;
  arenaFloor.position.y = -0.32;
  arenaFloor.receiveShadow = true;
  scene.add(arenaFloor);

  // ==================== 1. 3D STADIUM PITCH PLINTH (Composite) ====================
  const pitchGroup = new THREE.Group();
  const pitchTex = createProceduralPitchTexture();
  pitchTex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy() || 1);

  const plinthMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.65, metalness: 0.35 });
  const pitchPlinth = new THREE.Mesh(new THREE.BoxGeometry(11.8, 0.44, 7.4), plinthMat);
  pitchPlinth.position.y = -0.1;
  pitchPlinth.receiveShadow = true;
  pitchGroup.add(pitchPlinth);

  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x0891b2,
    emissiveIntensity: 0.75,
    metalness: 0.5,
    roughness: 0.25
  });
  const pitchTrim = new THREE.Mesh(new THREE.BoxGeometry(11.9, 0.06, 7.5), trimMat);
  pitchTrim.position.y = 0.11;
  pitchGroup.add(pitchTrim);

  const turfMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(11.2, 6.8),
    new THREE.MeshStandardMaterial({ map: pitchTex, roughness: 0.82, metalness: 0.05 })
  );
  turfMesh.rotation.x = -Math.PI / 2;
  turfMesh.position.y = 0.145;
  turfMesh.receiveShadow = true;
  pitchGroup.add(turfMesh);

  // 3D Goals (Left & Right)
  const postMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, metalness: 0.5, roughness: 0.25 });
  const netMat = new THREE.MeshBasicMaterial({ color: 0xcbd5e1, wireframe: true, transparent: true, opacity: 0.32 });

  function buildGoal(sideSign) {
    const g = new THREE.Group();
    const xPos = sideSign * 4.98;
    const postGeo = new THREE.CylinderGeometry(0.032, 0.032, 0.72, 10);
    const p1 = new THREE.Mesh(postGeo, postMat);
    p1.position.set(xPos, 0.5, -0.82);
    const p2 = new THREE.Mesh(postGeo, postMat);
    p2.position.set(xPos, 0.5, 0.82);
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 1.68, 10), postMat);
    bar.rotation.x = Math.PI / 2;
    bar.position.set(xPos, 0.86, 0);
    const net = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.7, 1.6), netMat);
    net.position.set(xPos + sideSign * 0.23, 0.5, 0);
    g.add(p1, p2, bar, net);
    return g;
  }
  pitchGroup.add(buildGoal(-1), buildGoal(1));

  // Corner Flags
  const flagPoleMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.5, roughness: 0.3 });
  const flagClothMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.6, side: THREE.DoubleSide });
  [[-4.96, -2.9], [4.96, -2.9], [-4.96, 2.9], [4.96, 2.9]].forEach(([fx, fz]) => {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.38, 8), flagPoleMat);
    pole.position.set(fx, 0.33, fz);
    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.1), flagClothMat);
    cloth.position.set(fx + 0.08, 0.46, fz);
    pitchGroup.add(pole, cloth);
  });

  scene.add(pitchGroup);

  // ==================== 2. TWIN STADIUM FLOODLIGHT TOWERS & BEAMS ====================
  const towerDarkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.75, roughness: 0.35 });
  const lampHeadMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xe0f2fe,
    emissiveIntensity: 2.2,
    roughness: 0.2
  });
  const beamMatL = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide
  });
  const beamMatR = new THREE.MeshBasicMaterial({
    color: 0xfde047,
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide
  });

  function buildFloodlightTower(xPos, zPos, beamMaterial) {
    const tower = new THREE.Group();
    tower.position.set(xPos, -0.3, zPos);

    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.18, 6.2, 12), towerDarkMat);
    mast.position.y = 3.1;
    tower.add(mast);

    const panel = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.95, 0.22), towerDarkMat);
    panel.position.set(0, 6.2, 0.1);
    panel.lookAt(0, 1.5, 1.5);
    tower.add(panel);

    // 4x2 glowing LED pods
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 4; c++) {
        const bulb = new THREE.Mesh(new THREE.CircleGeometry(0.12, 12), lampHeadMat);
        bulb.position.set(-0.54 + c * 0.36, -0.2 + r * 0.4, 0.12);
        panel.add(bulb);
      }
    }

    // Volumetric light beam cone aimed at center stage
    const beamPivot = new THREE.Group();
    beamPivot.position.set(0, 6.0, 0.2);
    const beamCone = new THREE.Mesh(new THREE.ConeGeometry(2.65, 9.6, 28, 1, true), beamMaterial);
    beamCone.position.y = -4.8;
    beamPivot.add(beamCone);
    beamPivot.lookAt(0 - xPos, 1.6, 0.6 - zPos);
    beamPivot.rotateX(-Math.PI / 2);
    tower.add(beamPivot);

    scene.add(tower);
    return { tower, beamPivot };
  }

  const towerL = buildFloodlightTower(-7.8, -3.5, beamMatL);
  const towerR = buildFloodlightTower(7.8, -3.5, beamMatR);

  // ==================== 3. GIANT BROADCAST SCOREBOARD SCREEN ====================
  const boardGroup = new THREE.Group();
  boardGroup.position.set(0, 3.65, -3.95);

  const boardFrameMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f172a,
    metalness: 0.85,
    roughness: 0.24,
    clearcoat: 0.8
  });
  const boardFrame = new THREE.Mesh(new THREE.BoxGeometry(7.9, 4.3, 0.24), boardFrameMat);
  boardGroup.add(boardFrame);

  const boardTopHeader = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.42, 0.3), trimMat);
  boardTopHeader.position.set(0, 2.26, 0.04);
  boardGroup.add(boardTopHeader);

  const boardCanvas = document.createElement('canvas');
  boardCanvas.width = 1280;
  boardCanvas.height = 680;
  const bCtx = boardCanvas.getContext('2d');
  const boardTex = new THREE.CanvasTexture(boardCanvas);
  boardTex.colorSpace = THREE.SRGBColorSpace;
  boardTex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy() || 1);

  const boardScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(7.52, 3.92),
    new THREE.MeshBasicMaterial({ map: boardTex })
  );
  boardScreen.position.z = 0.135;
  boardGroup.add(boardScreen);
  scene.add(boardGroup);

  // Prepare draw sequence strictly Group A -> Group B -> Group C -> Group D -> ...
  const orderedGroups = (groups || []).slice().sort((a, b) => String(a.group).localeCompare(String(b.group)));
  const revealedMap = new Map();
  orderedGroups.forEach(g => revealedMap.set(g.group, []));

  const drawSequence = [];
  orderedGroups.forEach(g => {
    (g.items || []).forEach((item, idx) => {
      drawSequence.push({
        group: g.group,
        slotIndex: idx,
        totalInGroup: (g.items || []).length,
        playerName: item.playerName || 'Player',
        clubName: item.clubName || 'Club',
        playstyle: item.playstyle || 'Quick Counter',
        logoUrl: item.logoUrl || ''
      });
    });
  });

  function renderScoreboardCanvas(activePick = null) {
    const grad = bCtx.createLinearGradient(0, 0, 1280, 680);
    grad.addColorStop(0, '#041033');
    grad.addColorStop(0.5, '#0a2159');
    grad.addColorStop(1, '#180d42');
    bCtx.fillStyle = grad;
    bCtx.fillRect(0, 0, 1280, 680);

    // Header bar
    bCtx.fillStyle = 'rgba(255,255,255,0.08)';
    bCtx.fillRect(0, 0, 1280, 86);
    bCtx.fillStyle = '#fde047';
    bCtx.textAlign = 'center';
    bCtx.font = '700 32px "Chakra Petch", sans-serif';
    bCtx.fillText(`OFFICIAL 3D GROUP DRAW — ${String(tournamentName).toUpperCase().slice(0, 34)}`, 640, 42);
    bCtx.fillStyle = '#67e8f9';
    bCtx.font = '600 20px "Plus Jakarta Sans", sans-serif';
    bCtx.fillText(
      activePick
        ? `SEDANG DRAWING: GRUP ${activePick.group} • SLOT ${activePick.slotIndex + 1} (${activePick.clubName.toUpperCase()})`
        : 'HASIL DRAWING FASE GRUP • TRANSPARAN & FAIR PLAY',
      640,
      72
    );

    const visibleGroups = orderedGroups.slice(0, 8);
    const cols = visibleGroups.length <= 2 ? visibleGroups.length || 1 : Math.min(4, visibleGroups.length);
    const rows = Math.ceil(visibleGroups.length / cols) || 1;
    const padX = 28;
    const topY = 104;
    const gapX = 20;
    const gapY = 18;
    const cardW = (1280 - padX * 2 - gapX * (cols - 1)) / cols;
    const cardH = (680 - topY - 22 - gapY * (rows - 1)) / rows;

    visibleGroups.forEach((g, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const x = padX + col * (cardW + gapX);
      const y = topY + row * (cardH + gapY);
      const isCurrentGrp = activePick && activePick.group === g.group;

      bCtx.fillStyle = isCurrentGrp ? 'rgba(34, 211, 238, 0.14)' : 'rgba(6, 11, 25, 0.78)';
      bCtx.fillRect(x, y, cardW, cardH);
      bCtx.strokeStyle = isCurrentGrp ? '#fde047' : 'rgba(148, 163, 184, 0.35)';
      bCtx.lineWidth = isCurrentGrp ? 3 : 1.5;
      bCtx.strokeRect(x, y, cardW, cardH);

      bCtx.fillStyle = isCurrentGrp ? '#fde047' : '#e2e8f0';
      bCtx.textAlign = 'center';
      bCtx.font = '700 24px "Chakra Petch", sans-serif';
      bCtx.fillText(`GRUP ${g.group}`, x + cardW / 2, y + 32);

      bCtx.strokeStyle = 'rgba(255,255,255,0.22)';
      bCtx.beginPath();
      bCtx.moveTo(x + 14, y + 42);
      bCtx.lineTo(x + cardW - 14, y + 42);
      bCtx.stroke();

      const revealedItems = revealedMap.get(g.group) || [];
      const slotCount = Math.max(4, (g.items || []).length);
      const rowH = Math.min(46, (cardH - 54) / slotCount);

      for (let s = 0; s < slotCount; s++) {
        const ry = y + 52 + s * rowH;
        const it = revealedItems[s];
        bCtx.textAlign = 'left';
        if (it) {
          const isJustAdded = isCurrentGrp && s === revealedItems.length - 1;
          bCtx.fillStyle = isJustAdded ? '#fde047' : '#ffffff';
          bCtx.font = '700 17px "Chakra Petch", sans-serif';
          bCtx.fillText(`${s + 1}. ${String(it.clubName).toUpperCase().slice(0, 15)}`, x + 16, ry + 18);
          bCtx.fillStyle = '#93c5fd';
          bCtx.font = '500 13px "Plus Jakarta Sans", sans-serif';
          bCtx.fillText(`   ${String(it.playerName).slice(0, 18)}`, x + 16, ry + 34);
        } else {
          bCtx.fillStyle = 'rgba(148, 163, 184, 0.42)';
          bCtx.font = '600 15px "Plus Jakarta Sans", sans-serif';
          bCtx.fillText(`${s + 1}. • • •`, x + 16, ry + 22);
        }
      }
    });

    boardTex.needsUpdate = true;
  }

  renderScoreboardCanvas(null);

  // ==================== 4. GACHA ENERGY CAPSULE (SPIN PHASE) ====================
  const gachaCapsule = new THREE.Group();
  gachaCapsule.position.set(0, 1.85, 0.75);

  const capsuleCoreMat = new THREE.MeshPhysicalMaterial({
    color: 0x22d3ee,
    emissive: 0x06b6d4,
    emissiveIntensity: 1.4,
    metalness: 0.35,
    roughness: 0.12,
    clearcoat: 1.0
  });
  const capsuleCore = new THREE.Mesh(new THREE.IcosahedronGeometry(0.55, 1), capsuleCoreMat);
  gachaCapsule.add(capsuleCore);

  const ringGoldMat = new THREE.MeshPhysicalMaterial({
    color: 0xfacc15,
    metalness: 0.95,
    roughness: 0.14,
    clearcoat: 0.8
  });
  const ringMagentaMat = new THREE.MeshStandardMaterial({
    color: 0xec4899,
    emissive: 0xdb2777,
    emissiveIntensity: 0.9,
    metalness: 0.7,
    roughness: 0.2
  });

  const orbitRing1 = new THREE.Mesh(new THREE.TorusGeometry(0.86, 0.045, 16, 48), ringGoldMat);
  const orbitRing2 = new THREE.Mesh(new THREE.TorusGeometry(1.06, 0.032, 14, 48), ringMagentaMat);
  orbitRing2.rotation.x = Math.PI / 2;
  const orbitRing3 = new THREE.Mesh(new THREE.TorusGeometry(1.24, 0.025, 12, 48), trimMat);
  orbitRing3.rotation.y = Math.PI / 3;
  gachaCapsule.add(orbitRing1, orbitRing2, orbitRing3);
  scene.add(gachaCapsule);

  // Shockwave burst ring
  const shockRingMat = new THREE.MeshBasicMaterial({
    color: 0xfde047,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const shockRing = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.72, 40), shockRingMat);
  shockRing.position.set(0, 1.85, 0.8);
  scene.add(shockRing);

  // ==================== 5. 3D REVEAL CARD (LOGO TIM + NAMA PLAYER) ====================
  const cardGroup = new THREE.Group();
  cardGroup.position.set(0, 1.92, 1.25);
  cardGroup.visible = false;

  const cardBackMat = new THREE.MeshPhysicalMaterial({
    color: 0xfacc15,
    metalness: 0.92,
    roughness: 0.18,
    clearcoat: 0.85
  });
  const cardBody = new THREE.Mesh(new THREE.BoxGeometry(2.38, 3.24, 0.1), cardBackMat);
  cardGroup.add(cardBody);

  const cardTopCrown = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.18, 0.14), trimMat);
  cardTopCrown.position.set(0, 1.66, 0);
  cardGroup.add(cardTopCrown);

  const cardCanvas = document.createElement('canvas');
  cardCanvas.width = 512;
  cardCanvas.height = 700;
  const cCtx = cardCanvas.getContext('2d');
  const cardTex = new THREE.CanvasTexture(cardCanvas);
  cardTex.colorSpace = THREE.SRGBColorSpace;
  cardTex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy() || 1);

  const cardFront = new THREE.Mesh(
    new THREE.PlaneGeometry(2.2, 3.04),
    new THREE.MeshBasicMaterial({ map: cardTex })
  );
  cardFront.position.z = 0.056;
  cardGroup.add(cardFront);

  const cardBackFace = new THREE.Mesh(
    new THREE.PlaneGeometry(2.2, 3.04),
    new THREE.MeshStandardMaterial({ color: 0x09132b, metalness: 0.7, roughness: 0.25 })
  );
  cardBackFace.rotation.y = Math.PI;
  cardBackFace.position.z = -0.056;
  cardGroup.add(cardBackFace);

  scene.add(cardGroup);

  function drawRevealCardTexture(pick, logoImg) {
    const bgGrad = cCtx.createLinearGradient(0, 0, 512, 700);
    bgGrad.addColorStop(0, '#0b183d');
    bgGrad.addColorStop(0.45, '#19104c');
    bgGrad.addColorStop(1, '#040917');
    cCtx.fillStyle = bgGrad;
    cCtx.fillRect(0, 0, 512, 700);

    // Diagonal eFootball accent beams
    cCtx.fillStyle = 'rgba(236, 72, 153, 0.22)';
    cCtx.beginPath();
    cCtx.moveTo(0, 160);
    cCtx.lineTo(512, 40);
    cCtx.lineTo(512, 180);
    cCtx.lineTo(0, 300);
    cCtx.closePath();
    cCtx.fill();

    cCtx.fillStyle = 'rgba(34, 211, 238, 0.18)';
    cCtx.beginPath();
    cCtx.moveTo(0, 420);
    cCtx.lineTo(512, 300);
    cCtx.lineTo(512, 420);
    cCtx.lineTo(0, 540);
    cCtx.closePath();
    cCtx.fill();

    // Inner gold frame
    cCtx.strokeStyle = '#fde047';
    cCtx.lineWidth = 8;
    cCtx.strokeRect(18, 18, 476, 664);

    // Group badge pill header
    cCtx.fillStyle = '#fde047';
    cCtx.fillRect(106, 36, 300, 56);
    cCtx.fillStyle = '#060b19';
    cCtx.textAlign = 'center';
    cCtx.font = '700 32px "Chakra Petch", sans-serif';
    cCtx.fillText(`GRUP ${pick.group} • SLOT ${pick.slotIndex + 1}`, 256, 75);

    // Glowing emblem halo circle
    const halo = cCtx.createRadialGradient(256, 265, 24, 256, 265, 148);
    halo.addColorStop(0, 'rgba(34, 211, 238, 0.55)');
    halo.addColorStop(0.6, 'rgba(236, 72, 153, 0.22)');
    halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
    cCtx.fillStyle = halo;
    cCtx.beginPath();
    cCtx.arc(256, 265, 148, 0, Math.PI * 2);
    cCtx.fill();

    // Crest container circle
    cCtx.fillStyle = 'rgba(6, 11, 25, 0.85)';
    cCtx.beginPath();
    cCtx.arc(256, 265, 112, 0, Math.PI * 2);
    cCtx.fill();
    cCtx.strokeStyle = '#22d3ee';
    cCtx.lineWidth = 5;
    cCtx.stroke();

    if (logoImg) {
      const maxDim = 166;
      const ratio = Math.min(maxDim / (logoImg.width || maxDim), maxDim / (logoImg.height || maxDim));
      const dw = (logoImg.width || maxDim) * ratio;
      const dh = (logoImg.height || maxDim) * ratio;
      cCtx.drawImage(logoImg, 256 - dw / 2, 265 - dh / 2, dw, dh);
    } else {
      const initials = String(pick.clubName || 'EF')
        .split(/\s+/)
        .map(w => w[0])
        .join('')
        .toUpperCase()
        .slice(0, 3);
      cCtx.fillStyle = '#fde047';
      cCtx.font = '700 68px "Chakra Petch", sans-serif';
      cCtx.fillText(initials || 'EF', 256, 288);
    }

    // Club name
    cCtx.fillStyle = '#ffffff';
    cCtx.font = '700 40px "Chakra Petch", sans-serif';
    cCtx.fillText(String(pick.clubName || 'CLUB').toUpperCase().slice(0, 18), 256, 462);

    // Divider
    cCtx.strokeStyle = 'rgba(253, 224, 71, 0.55)';
    cCtx.lineWidth = 3;
    cCtx.beginPath();
    cCtx.moveTo(64, 486);
    cCtx.lineTo(448, 486);
    cCtx.stroke();

    // Player label & name
    cCtx.fillStyle = '#67e8f9';
    cCtx.font = '700 20px "Plus Jakarta Sans", sans-serif';
    cCtx.fillText('MANAGER / PLAYER', 256, 524);

    cCtx.fillStyle = '#fde047';
    cCtx.font = '700 36px "Chakra Petch", sans-serif';
    cCtx.fillText(String(pick.playerName || 'PLAYER').toUpperCase().slice(0, 20), 256, 574);

    // Playstyle footer
    cCtx.fillStyle = 'rgba(236, 72, 153, 0.9)';
    cCtx.fillRect(76, 610, 360, 42);
    cCtx.fillStyle = '#ffffff';
    cCtx.font = '700 20px "Plus Jakarta Sans", sans-serif';
    cCtx.fillText(String(pick.playstyle || 'OFFICIAL PARTICIPANT').toUpperCase(), 256, 638);

    cardTex.needsUpdate = true;
  }

  // ==================== 6. INSTANCED SPARK PARTICLES (48 SHARDS) ====================
  const PARTICLE_COUNT = 48;
  const sparkGeo = new THREE.OctahedronGeometry(0.065, 0);
  const sparkMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const sparks = new THREE.InstancedMesh(sparkGeo, sparkMat, PARTICLE_COUNT);
  sparks.frustumCulled = false;
  sparks.visible = false;
  const sparkStates = [];
  const dummyObj = new THREE.Object3D();
  const palette = [new THREE.Color(0xfde047), new THREE.Color(0x22d3ee), new THREE.Color(0xec4899), new THREE.Color(0xffffff)];
  for (let i = 0; i < PARTICLE_COUNT; i++) {
    sparks.setColorAt(i, palette[i % palette.length]);
    sparkStates.push({
      pos: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      rotSpeed: (Math.random() - 0.5) * 8,
      scale: 0.7 + Math.random() * 0.7
    });
  }
  if (sparks.instanceColor) sparks.instanceColor.needsUpdate = true;
  scene.add(sparks);

  function triggerSparkBurst() {
    sparks.visible = true;
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const s = sparkStates[i];
      s.pos.set(0, 1.9, 1.1);
      const angle = Math.random() * Math.PI * 2;
      const speed = 1.8 + Math.random() * 4.2;
      s.vel.set(Math.cos(angle) * speed, 1.2 + Math.random() * 3.6, Math.sin(angle) * speed * 0.65);
    }
  }

  // Preload club logos asynchronously
  const logoImgCache = new Map();
  Promise.all(
    Array.from(new Set(drawSequence.map(d => d.logoUrl).filter(Boolean))).map(async url => {
      const img = await loadLogoImage(url);
      if (img) logoImgCache.set(url, img);
    })
  ).then(() => {
    if (currentPickIndex >= 0 && currentPickIndex < drawSequence.length && phase === 'reveal') {
      const pick = drawSequence[currentPickIndex];
      drawRevealCardTexture(pick, logoImgCache.get(pick.logoUrl) || null);
    }
  });

  // ==================== ANIMATION STATE MACHINE ====================
  const audio = createDrawAudioEngine();
  let currentPickIndex = 0;
  let phase = drawSequence.length ? 'spin' : 'done'; // 'spin' | 'reveal' | 'done'
  let phaseTimer = 0;
  let lastSpinTickStep = -1;
  let speedMultiplier = 1;
  let paused = false;
  let disposed = false;
  let frameId = 0;

  const SPIN_DURATION = 0.85;
  const REVEAL_DURATION = 1.55;

  function notifyHud() {
    const activePick = drawSequence[Math.min(currentPickIndex, Math.max(0, drawSequence.length - 1))] || null;
    onProgress?.({
      index: Math.min(currentPickIndex + (phase === 'done' ? 0 : 1), drawSequence.length),
      total: drawSequence.length,
      phase,
      paused,
      speed: speedMultiplier,
      activePick
    });
  }

  function enterRevealForCurrentPick() {
    const pick = drawSequence[currentPickIndex];
    if (!pick) {
      phase = 'done';
      notifyHud();
      return;
    }
    phase = 'reveal';
    phaseTimer = 0;

    // Push into revealedMap if not yet added
    const arr = revealedMap.get(pick.group) || [];
    if (!arr.some(x => x.slotIndex === pick.slotIndex)) {
      arr.push(pick);
      revealedMap.set(pick.group, arr);
    }

    drawRevealCardTexture(pick, logoImgCache.get(pick.logoUrl) || null);
    renderScoreboardCanvas(pick);

    gachaCapsule.visible = false;
    cardGroup.visible = true;
    cardGroup.scale.setScalar(0.18);
    cardGroup.rotation.y = Math.PI * 2;
    shockRing.scale.setScalar(0.5);
    shockRingMat.opacity = 0.95;

    triggerSparkBurst();
    audio.playRevealBurst();
    notifyHud();
  }

  function advanceToNextPick() {
    currentPickIndex++;
    if (currentPickIndex >= drawSequence.length) {
      phase = 'done';
      gachaCapsule.visible = false;
      cardGroup.visible = false;
      sparks.visible = false;
      renderScoreboardCanvas(null);
      audio.playFinale();
      notifyHud();
      onComplete?.();
      return;
    }
    phase = 'spin';
    phaseTimer = 0;
    lastSpinTickStep = -1;
    gachaCapsule.visible = true;
    cardGroup.visible = false;
    sparks.visible = false;
    notifyHud();
  }

  function skipToComplete() {
    drawSequence.forEach(pick => {
      const arr = revealedMap.get(pick.group) || [];
      if (!arr.some(x => x.slotIndex === pick.slotIndex)) {
        arr.push(pick);
        revealedMap.set(pick.group, arr);
      }
    });
    currentPickIndex = drawSequence.length;
    phase = 'done';
    gachaCapsule.visible = false;
    cardGroup.visible = false;
    sparks.visible = false;
    renderScoreboardCanvas(null);
    notifyHud();
    onComplete?.();
  }

  notifyHud();

  // ==================== RENDER LOOP (Software-WebGL Safe) ====================
  const clock = new THREE.Clock();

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
    const rawDelta = Math.min(clock.getDelta(), 0.12);
    const dt = paused ? 0 : rawDelta * speedMultiplier;
    const elapsed = clock.getElapsedTime();

    // Gentle spotlight beam sweep
    beamMatL.opacity = 0.12 + Math.sin(elapsed * 2.2) * 0.035;
    beamMatR.opacity = 0.12 + Math.cos(elapsed * 2.2) * 0.035;

    if (!paused && phase === 'spin') {
      phaseTimer += dt;
      const tNorm = Math.min(1, phaseTimer / SPIN_DURATION);
      const spinVel = 4 + tNorm * 16;
      capsuleCore.rotation.y += dt * spinVel;
      capsuleCore.rotation.x += dt * (spinVel * 0.5);
      orbitRing1.rotation.z += dt * spinVel * 0.8;
      orbitRing2.rotation.y -= dt * spinVel * 0.9;
      orbitRing3.rotation.x += dt * spinVel * 0.7;
      gachaCapsule.scale.setScalar(0.92 + Math.sin(elapsed * 18) * 0.08 + tNorm * 0.28);

      const step = Math.floor(phaseTimer * 10);
      if (step !== lastSpinTickStep) {
        lastSpinTickStep = step;
        audio.playSpinTick(step);
      }
      if (phaseTimer >= SPIN_DURATION) {
        enterRevealForCurrentPick();
      }
    } else if (!paused && phase === 'reveal') {
      phaseTimer += dt;
      const tNorm = Math.min(1, phaseTimer / REVEAL_DURATION);

      // Exponential damping zoom & spin settle
      const targetScale = 1.0;
      const nextScale = THREE.MathUtils.damp(cardGroup.scale.x, targetScale, 8.5, rawDelta * speedMultiplier);
      cardGroup.scale.setScalar(nextScale);
      cardGroup.rotation.y = THREE.MathUtils.damp(cardGroup.rotation.y, 0, 7.5, rawDelta * speedMultiplier);
      cardGroup.position.y = 1.92 + Math.sin(elapsed * 2.8) * 0.04;

      if (shockRingMat.opacity > 0.01) {
        shockRing.scale.addScalar(dt * 7.5);
        shockRingMat.opacity = Math.max(0, shockRingMat.opacity - dt * 1.9);
      }

      if (sparks.visible) {
        for (let i = 0; i < PARTICLE_COUNT; i++) {
          const s = sparkStates[i];
          s.vel.y -= dt * 4.5;
          s.pos.addScaledVector(s.vel, dt);
          dummyObj.position.copy(s.pos);
          dummyObj.rotation.x += dt * s.rotSpeed;
          dummyObj.rotation.y += dt * s.rotSpeed;
          dummyObj.scale.setScalar(Math.max(0.01, s.scale * (1 - tNorm * 0.75)));
          dummyObj.updateMatrix();
          sparks.setMatrixAt(i, dummyObj.matrix);
        }
        sparks.instanceMatrix.needsUpdate = true;
      }

      if (phaseTimer >= REVEAL_DURATION) {
        advanceToNextPick();
      }
    } else if (phase === 'done') {
      // Gentle showcase camera drift around scoreboard & pitch
      _vec3.set(Math.sin(elapsed * 0.35) * 1.4, 4.1, 10.6);
      camera.position.lerp(_vec3, Math.min(1, rawDelta * 1.6));
      controls.target.set(0, 2.35, -1.2);
    }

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
    const w = Math.max(containerEl.clientWidth || 800, 320);
    const h = Math.max(containerEl.clientHeight || 480, 320);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  });
  resizeObserver.observe(containerEl);

  return {
    togglePause() {
      paused = !paused;
      notifyHud();
      return paused;
    },
    setSpeed(mult) {
      speedMultiplier = Number(mult) || 1;
      notifyHud();
    },
    nextPick() {
      if (phase === 'spin') {
        enterRevealForCurrentPick();
      } else if (phase === 'reveal') {
        advanceToNextPick();
      }
    },
    replay() {
      orderedGroups.forEach(g => revealedMap.set(g.group, []));
      currentPickIndex = 0;
      paused = false;
      phase = drawSequence.length ? 'spin' : 'done';
      phaseTimer = 0;
      lastSpinTickStep = -1;
      gachaCapsule.visible = drawSequence.length > 0;
      cardGroup.visible = false;
      sparks.visible = false;
      camera.position.set(0, 4.35, 11.4);
      controls.target.set(0, 2.15, -0.5);
      renderScoreboardCanvas(null);
      notifyHud();
    },
    skipToEnd() {
      skipToComplete();
    },
    toggleSound() {
      const next = !audio.isEnabled();
      audio.setEnabled(next);
      return next;
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      controls.dispose();
      audio.dispose();
      envTex.dispose();
      pitchTex.dispose();
      boardTex.dispose();
      cardTex.dispose();
      renderer.dispose();
    }
  };
}
