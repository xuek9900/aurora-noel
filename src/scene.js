import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const TAU = Math.PI * 2;
const PALETTES = {
  aurora: { sky: 0x071d1e, auroraA: 0x58d6bd, auroraB: 0xa0e5d5, star: 0xf3cf8b },
  berry: { sky: 0x1d1519, auroraA: 0xd76f78, auroraB: 0xf1b69f, star: 0xffd39a },
  gold: { sky: 0x1d1c16, auroraA: 0xd8b76b, auroraB: 0xf0e2b3, star: 0xffe2a1 },
};
const TREE_PARTICLE_PALETTES = {
  aurora: [[2.55, 2, 0.88], [0.82, 2.05, 1.18], [3.15, 2.95, 2.35], [0.48, 1.38, 0.76], [3.65, 1.72, 1.15]],
  berry: [[2.55, 1.85, 1.1], [2.1, 0.72, 0.85], [3.15, 2.55, 2.4], [1.2, 0.32, 0.45], [3.4, 1.35, 1.5]],
  gold: [[2.7, 2.15, 0.9], [2, 1.55, 0.58], [3.2, 3, 2.35], [1.25, 0.9, 0.3], [3.65, 2, 1]],
};

function seededRandom(seed = 24122026) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeGlowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, 'rgba(255,255,255,1)');
  gradient.addColorStop(0.12, 'rgba(255,255,255,0.95)');
  gradient.addColorStop(0.38, 'rgba(255,255,255,0.3)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

function makeSnowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.translate(64, 64);
  ctx.strokeStyle = 'rgba(255,255,255,0.96)';
  ctx.lineCap = 'round';
  ctx.shadowColor = 'rgba(225,248,255,0.7)';
  ctx.shadowBlur = 5;
  for (let branch = 0; branch < 6; branch += 1) {
    ctx.save();
    ctx.rotate(branch * Math.PI / 3);
    ctx.lineWidth = 5.5;
    ctx.beginPath();
    ctx.moveTo(0, 3);
    ctx.lineTo(0, -48);
    ctx.stroke();
    ctx.lineWidth = 4;
    for (const y of [-20, -34]) {
      const length = y === -20 ? 12 : 9;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(-length, y - length * 0.72);
      ctx.moveTo(0, y);
      ctx.lineTo(length, y - length * 0.72);
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.beginPath();
  ctx.arc(0, 0, 6, 0, TAU);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function makeStarTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 96;
  const ctx = canvas.getContext('2d');
  const glow = ctx.createRadialGradient(48, 48, 0, 48, 48, 46);
  glow.addColorStop(0, 'rgba(255,255,255,0.45)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 96, 96);
  ctx.beginPath();
  ctx.moveTo(48, 5);
  ctx.quadraticCurveTo(52, 42, 91, 48);
  ctx.quadraticCurveTo(52, 54, 48, 91);
  ctx.quadraticCurveTo(44, 54, 5, 48);
  ctx.quadraticCurveTo(44, 42, 48, 5);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  return new THREE.CanvasTexture(canvas);
}

// Adapted from Galaxy Christmas Tree's handwritten fireworks finale:
// https://zwxll.github.io/galaxy-christmas-tree/
const CHRISTMAS_TEXT_FONT = '"Long Cang", "STKaiti", "Kaiti SC", "KaiTi", "Songti SC", "Noto Serif SC", Georgia, serif';

function loadChristmasTextFont(text) {
  if (!document.fonts?.load) return Promise.resolve(false);
  const characters = Array.from(new Set(Array.from(`鍦ｈ癁蹇箰${text}`).filter((character) => !/\s/.test(character))));
  return Promise.all(characters.map((character) => document.fonts.load('400 24px "Long Cang"', character)))
    .then((results) => results.some((faces) => faces.some((face) => face.status === 'loaded')))
    .catch(() => false);
}

function makeChristmasTextPositions(count, greeting) {
  const canvas = document.createElement('canvas');
  canvas.width = 1600;
  canvas.height = 900;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const titleFontSize = 200;
  const greetingFontSize = titleFontSize * 2 / 3;
  const message = (typeof greeting === 'string' && greeting.trim() ? greeting.trim() : '鎰夸綘蹇冩効鎴愮湡銆�')
    .replace(/\s+/g, ' ');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  const drawGlyphText = (text, x, y, maxWidth) => {
    ctx.fillText(text, x, y, maxWidth);
    ctx.strokeText(text, x, y, maxWidth);
  };
  ctx.font = `400 ${titleFontSize}px ${CHRISTMAS_TEXT_FONT}`;
  ctx.lineWidth = Math.max(0.65, titleFontSize * 0.009);
  drawGlyphText('鍦ｈ癁蹇箰', canvas.width / 2, 140, 1320);

  ctx.font = `400 ${greetingFontSize}px ${CHRISTMAS_TEXT_FONT}`;
  ctx.lineWidth = Math.max(0.65, greetingFontSize * 0.009);
  const characters = Array.from(message);
  let splitIndex = Math.ceil(characters.length / 2);
  let bestScore = Infinity;
  for (let index = 1; index < characters.length; index += 1) {
    const left = characters.slice(0, index).join('');
    const right = characters.slice(index).join('');
    let score = Math.abs(ctx.measureText(left).width - ctx.measureText(right).width);
    if (/^[锛屻€傦紒锛燂紱銆乚/.test(right)) score += 500;
    if (/[锛屻€傦紒锛燂紱]$/.test(left)) score *= 0.8;
    if (score < bestScore) {
      bestScore = score;
      splitIndex = index;
    }
  }
  const greetingLines = [
    characters.slice(0, splitIndex).join(''),
    characters.slice(splitIndex).join(''),
  ];
  greetingLines.forEach((text, index) => {
    drawGlyphText(text, canvas.width / 2, 340 + index * greetingFontSize * 1.3, 1320);
  });

  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  const samples = [];
  let minX = canvas.width;
  let maxX = 0;
  let minY = canvas.height;
  let maxY = 0;
  const sampleStep = Math.max(1, Math.floor(Math.sqrt(canvas.width * canvas.height / 36000)));
  const alphaAt = (x, y) => pixels[(y * canvas.width + x) * 4 + 3];
  for (let y = 0; y < canvas.height; y += sampleStep) {
    for (let x = 0; x < canvas.width; x += sampleStep) {
      if (alphaAt(x, y) <= 120) continue;
      samples.push([x, y]);
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
    }
  }
  const positions = new Float32Array(count * 3);
  // Preserve the reference's total glow when the requested particle count exceeds its glyph samples.
  positions.textWeight = Math.min(1, samples.length / count);
  positions.textSampleCount = samples.length;
  positions.textSampleStep = sampleStep;
  const textRand = seededRandom(25122026);
  for (let i = samples.length - 1; i > 0; i -= 1) {
    const target = Math.floor(textRand() * (i + 1));
    [samples[i], samples[target]] = [samples[target], samples[i]];
  }
  const sourceWidth = Math.max(1, maxX - minX);
  const sourceHeight = Math.max(1, maxY - minY);
  const textWidth = Math.min(5.25, 2 * sourceWidth / sourceHeight);
  const textHeight = textWidth * sourceHeight / sourceWidth;
  for (let i = 0; i < count; i += 1) {
    const sample = samples[i % samples.length] || [canvas.width / 2, canvas.height / 2];
    positions[i * 3] = ((sample[0] - minX) / sourceWidth - 0.5) * textWidth;
    positions[i * 3 + 1] = 3.75 + (0.5 - (sample[1] - minY) / sourceHeight) * textHeight;
    positions[i * 3 + 2] = 0.28 + (textRand() - 0.5) * 0.075;
  }
  return positions;
}

function makeLabelTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#f2d69d';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '500 54px Georgia, serif';
  ctx.fillText('A U R O R A   路   N O 脣 L', 384, 80);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function starGeometry(outer = 0.34, inner = 0.15, depth = 0.1) {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i += 1) {
    const radius = i % 2 === 0 ? outer : inner;
    const angle = Math.PI / 2 + i * Math.PI / 5;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
  geometry.center();
  return geometry;
}

function createMeteor(initialCooldown) {
  const positions = new Float32Array(12);
  const geometry = new THREE.BufferGeometry();
  const positionAttribute = new THREE.BufferAttribute(positions, 3);
  positionAttribute.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', positionAttribute);
  geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 1, 1, 0, 1, 1]), 2));
  geometry.setIndex([0, 1, 2, 2, 1, 3]);
  const uniforms = {
    uColor: { value: new THREE.Color(1, 0.9, 0.7) },
    uOpacity: { value: 0 },
  };
  const material = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    uniforms,
    vertexShader: `
      out vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      in vec2 vUv;
      out vec4 fragColor;
      void main() {
        float side = (vUv.y - 0.5) * 2.0;
        float along = clamp(vUv.x, 0.0, 1.0);
        float headGlow = exp(-pow((along - 0.94) * 18.0, 2.0)) * exp(-side * side * 5.0);
        float tail = pow(along, 2.3) * smoothstep(0.0, 0.12, along);
        float core = exp(-side * side * (10.5 - 5.5 * along));
        vec3 color = uColor * (tail * core * 0.72 + headGlow * 1.1)
          + vec3(1.0, 0.96, 0.90) * (headGlow * 1.45 + tail * core * 0.35 * pow(along, 4.0));
        fragColor = vec4(color * uOpacity, 1.0);
      }
    `,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    side: THREE.DoubleSide,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
    blendEquationAlpha: THREE.AddEquation,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.visible = false;
  const startPosition = new THREE.Vector3();
  const direction = new THREE.Vector3();
  const head = new THREE.Vector3();
  const tail = new THREE.Vector3();
  const forwardXZ = new THREE.Vector3();
  const rightXZ = new THREE.Vector3();
  const viewDirection = new THREE.Vector3();
  const side = new THREE.Vector3();
  let active = false;
  let cooldown = initialCooldown;
  let age = 0;
  let duration = 1.4;
  let speed = 24;
  let trailLength = 16;
  let halfWidth = 0.22;

  function spawn(camera) {
    forwardXZ.set(-camera.position.x, 0, -camera.position.z);
    if (forwardXZ.lengthSq() < 0.0001) forwardXZ.set(0, 0, -1);
    else forwardXZ.normalize();
    rightXZ.set(-forwardXZ.z, 0, forwardXZ.x);
    const distance = 26 + Math.random() * 11;
    const sign = Math.random() < 0.5 ? 1 : -1;
    const lateral = sign * (7 + Math.random() * 9);
    startPosition.copy(forwardXZ).multiplyScalar(distance).addScaledVector(rightXZ, lateral);
    startPosition.y = 11.5 + Math.random() * 7.5;
    const horizontal = -sign * (15 + Math.random() * 11);
    const vertical = -(5 + Math.random() * 4.5);
    const depth = (Math.random() - 0.5) * 6;
    direction.set(0, vertical, 0).addScaledVector(rightXZ, horizontal).addScaledVector(forwardXZ, depth).normalize();
    duration = 1.2 + Math.random() * 0.45;
    speed = 21 + Math.random() * 9;
    trailLength = 13 + Math.random() * 6;
    halfWidth = 0.18 + Math.random() * 0.08;
    age = 0;
    active = true;
    mesh.visible = true;
  }

  return {
    mesh,
    get active() { return active; },
    update(dt, camera, color) {
      if (!active) {
        cooldown -= dt;
        if (cooldown > 0) return;
        spawn(camera);
      }
      age += dt;
      const progress = age / duration;
      if (progress >= 1) {
        active = false;
        mesh.visible = false;
        cooldown = 6.5 + Math.random() * 5;
        return;
      }
      const fadeIn = Math.min(1, progress / 0.15);
      const fadeOut = 1 - Math.max(0, Math.min(1, (progress - 0.65) / 0.35));
      uniforms.uOpacity.value = fadeIn * fadeIn * fadeOut * fadeOut * 0.95;
      if (color) uniforms.uColor.value.copy(color);
      const distance = speed * age;
      head.copy(startPosition).addScaledVector(direction, distance);
      const length = Math.min(trailLength, distance * 0.85 + 0.6);
      tail.copy(head).addScaledVector(direction, -length);
      viewDirection.subVectors(camera.position, head).normalize();
      side.crossVectors(direction, viewDirection);
      if (side.lengthSq() < 0.000001) side.set(0, 1, 0);
      else side.normalize();
      side.multiplyScalar(halfWidth);
      positions[0] = tail.x - side.x;
      positions[1] = tail.y - side.y;
      positions[2] = tail.z - side.z;
      positions[3] = tail.x + side.x;
      positions[4] = tail.y + side.y;
      positions[5] = tail.z + side.z;
      positions[6] = head.x - side.x;
      positions[7] = head.y - side.y;
      positions[8] = head.z - side.z;
      positions[9] = head.x + side.x;
      positions[10] = head.y + side.y;
      positions[11] = head.z + side.z;
      positionAttribute.needsUpdate = true;
    },
  };
}

export function createChristmasScene(container, { onReady, onError, onMorphChange, greeting = '' } = {}) {
  const rand = seededRandom();
  const glowTexture = makeGlowTexture();
  const starTexture = makeStarTexture();
  const scene = new THREE.Scene();
  const initialPalette = PALETTES.aurora;
  scene.background = null;
  scene.fog = new THREE.FogExp2(initialPalette.sky, 0.018);

  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' });
  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.6));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.96;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.tabIndex = 0;
  renderer.domElement.setAttribute('aria-label', '涓夌淮闆悆灏忛晣銆傛嫋鍔ㄦ棆杞紝婊氳疆缂╂斁锛屼篃鍙娇鐢ㄦ梺杈圭殑鏂瑰悜鎸夐挳銆�');
  container.appendChild(renderer.domElement);

  const camera = new THREE.PerspectiveCamera(38, 1, 0.5, 80);
  camera.position.set(0, 1.6, 18.6);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, -0.05, 0);
  controls.enableDamping = true;
  controls.dampingFactor = 0.055;
  controls.enablePan = false;
  controls.minDistance = 10;
  controls.maxDistance = 22;
  controls.minPolarAngle = Math.PI * 0.28;
  controls.maxPolarAngle = Math.PI * 0.65;
  controls.autoRotateSpeed = 0.38;
  controls.update();
  controls.saveState();

  const world = new THREE.Group();
  scene.add(world);
  const sky = new THREE.Group();
  scene.add(sky);

  const hemi = new THREE.HemisphereLight(0xbde8df, 0x10282b, 1.05);
  scene.add(hemi);
  const moonLight = new THREE.DirectionalLight(0xc8f2e9, 1.55);
  moonLight.position.set(-5, 10, 7);
  moonLight.castShadow = true;
  moonLight.shadow.mapSize.set(1024, 1024);
  moonLight.shadow.camera.left = -7;
  moonLight.shadow.camera.right = 7;
  moonLight.shadow.camera.top = 7;
  moonLight.shadow.camera.bottom = -7;
  scene.add(moonLight);
  const warmLight = new THREE.PointLight(0xffc576, 7, 11, 2);
  warmLight.position.set(0, 0.3, 2.4);
  world.add(warmLight);
  const fillLight = new THREE.PointLight(0x68cbb7, 5, 16, 2);
  fillLight.position.set(3, 3, -2);
  world.add(fillLight);

  const materials = {
    snow: new THREE.MeshStandardMaterial({ color: 0xe3eee6, roughness: 0.88, metalness: 0.02 }),
    snowSoft: new THREE.MeshStandardMaterial({ color: 0xcbded8, roughness: 0.95 }),
    pine: new THREE.MeshStandardMaterial({ color: 0x246f5b, emissive: 0x0c3228, emissiveIntensity: 0.38, roughness: 0.82 }),
    pineDark: new THREE.MeshStandardMaterial({ color: 0x174f42, emissive: 0x0a2a22, emissiveIntensity: 0.32, roughness: 0.9 }),
    wood: new THREE.MeshStandardMaterial({ color: 0x4b3029, roughness: 0.92 }),
    gold: new THREE.MeshStandardMaterial({ color: 0xb79556, metalness: 0.78, roughness: 0.28 }),
    base: new THREE.MeshStandardMaterial({ color: 0x123d3d, metalness: 0.62, roughness: 0.3 }),
    window: new THREE.MeshBasicMaterial({ color: 0xffd48a, toneMapped: false }),
    windowFrame: new THREE.MeshStandardMaterial({ color: 0x2b3130, roughness: 0.85 }),
  };

  // The snow globe and its machined, double-tier pedestal.
  const globeCenter = 0.8;
  const globeRadius = 4;
  const base = new THREE.Group();
  const baseTop = new THREE.Mesh(new THREE.CylinderGeometry(3.18, 3.42, 0.62, 96), materials.base);
  baseTop.position.y = -3.46;
  baseTop.castShadow = true;
  base.add(baseTop);
  const baseBottom = new THREE.Mesh(new THREE.CylinderGeometry(3.42, 3.16, 0.48, 96), materials.base);
  baseBottom.position.y = -4.0;
  baseBottom.castShadow = true;
  base.add(baseBottom);
  for (const [radius, y, tube] of [[3.18, -3.14, 0.055], [3.4, -3.78, 0.025], [3.2, -4.22, 0.035]]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 10, 128), materials.gold);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = y;
    base.add(ring);
  }
  const label = new THREE.Mesh(
    new THREE.CylinderGeometry(3.43, 3.43, 0.48, 48, 1, true, -0.42, 0.84),
    new THREE.MeshBasicMaterial({ map: makeLabelTexture(), transparent: true, depthWrite: false, toneMapped: false }),
  );
  label.position.y = -3.56;
  label.renderOrder = 2;
  base.add(label);
  world.add(base);

  const groundShadow = new THREE.Mesh(
    new THREE.CircleGeometry(5.8, 96),
    new THREE.MeshBasicMaterial({ color: 0x020d0e, transparent: true, opacity: 0.42, depthWrite: false }),
  );
  groundShadow.rotation.x = -Math.PI / 2;
  groundShadow.position.y = -4.27;
  groundShadow.scale.y = 0.34;
  world.add(groundShadow);

  const snowGround = new THREE.Mesh(new THREE.SphereGeometry(3.5, 64, 32), materials.snow);
  snowGround.scale.set(1, 0.29, 1);
  snowGround.position.y = -2.18;
  snowGround.receiveShadow = true;
  world.add(snowGround);

  const village = new THREE.Group();
  world.add(village);
  const groundY = -1.5;

  function createHouse({ x, z, scale = 1, rotation = 0, color = 0x7b3436 }) {
    const house = new THREE.Group();
    const wallMaterial = new THREE.MeshStandardMaterial({ color, roughness: 0.88 });
    const width = 1.18;
    const height = 1.08;
    const depth = 1.02;
    const walls = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), wallMaterial);
    walls.position.y = height / 2;
    walls.castShadow = true;
    walls.receiveShadow = true;
    house.add(walls);

    const roof = new THREE.Mesh(new THREE.ConeGeometry(0.94, 0.7, 4), materials.snow);
    roof.position.y = height + 0.29;
    roof.rotation.y = Math.PI / 4;
    roof.castShadow = true;
    house.add(roof);
    const roofEdge = new THREE.Mesh(new THREE.ConeGeometry(0.84, 0.58, 4), materials.wood);
    roofEdge.position.y = height + 0.19;
    roofEdge.rotation.y = Math.PI / 4;
    house.add(roofEdge);

    const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.58, 0.2), wallMaterial);
    chimney.position.set(0.32, height + 0.42, -0.12);
    chimney.castShadow = true;
    house.add(chimney);
    const chimneySnow = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.07, 0.25), materials.snow);
    chimneySnow.position.set(0.32, height + 0.73, -0.12);
    house.add(chimneySnow);

    const addWindow = (wx, wy, wz, side = false) => {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.38, 0.035), materials.windowFrame);
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.29), materials.window);
      frame.position.set(wx, wy, wz);
      pane.position.set(wx, wy, wz + 0.032);
      if (side) {
        frame.rotation.y = Math.PI / 2;
        pane.rotation.y = Math.PI / 2;
        pane.position.x += 0.032;
        pane.position.z = wz;
      }
      house.add(frame, pane);
      const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.31, 0.04), materials.windowFrame);
      mullion.position.copy(frame.position);
      mullion.position.z += side ? 0 : 0.025;
      mullion.position.x += side ? 0.025 : 0;
      mullion.rotation.y = side ? Math.PI / 2 : 0;
      house.add(mullion);
    };
    addWindow(-0.3, 0.64, depth / 2 + 0.01);
    addWindow(0.3, 0.64, depth / 2 + 0.01);
    addWindow(width / 2 + 0.01, 0.64, 0, true);

    const door = new THREE.Mesh(new THREE.PlaneGeometry(0.29, 0.49), materials.wood);
    door.position.set(0, 0.25, depth / 2 + 0.035);
    house.add(door);
    const doorLight = new THREE.Mesh(new THREE.CircleGeometry(0.035, 16), materials.window);
    doorLight.position.set(0.085, 0.26, depth / 2 + 0.041);
    house.add(doorLight);

    house.position.set(x, groundY, z);
    house.rotation.y = rotation;
    house.scale.setScalar(scale);
    village.add(house);
    return house;
  }

  [
    { x: -1.9, z: 0.65, scale: 0.92, rotation: 0.35, color: 0x854346 },
  ].forEach(createHouse);



  // The reference tree's soft-core light particles, scaled to the snow globe.
  const tree = new THREE.Group();
  tree.position.set(0, groundY - 0.03, -0.12);
  village.add(tree);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.2, 0.8, 12), materials.wood);
  trunk.position.y = 0.4;
  trunk.castShadow = true;
  tree.add(trunk);

  function particlePointScale() {
    const height = container.clientHeight || window.innerHeight;
    return (height * renderer.getPixelRatio())
      / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5)));
  }
  // Galaxy Christmas Tree 鐨勮灪鏃嬪垎灞傜粨鏋勶紝鎸夋瘮渚嬫敹杩涙按鏅剁悆銆�
  const particleTreeMaterial = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPointScale: { value: particlePointScale() },
      uPixelRatio: { value: renderer.getPixelRatio() },
      uMotion: { value: 1 },
      uOpacity: { value: 0.96 },
      uPulse: { value: 1 },
      uDensity: { value: 0.82 },
      uMorph: { value: 0 },
      uTextYaw: { value: 0 },
      uTextTime: { value: 0 },
      uTextExit: { value: 0 },
      uTextIntro: { value: 1 },
      uTextColor: { value: new THREE.Color('#ffc45f') },
      uTextOpacity: { value: 1.0 },
      uPalette: { value: TREE_PARTICLE_PALETTES.aurora.map((rgb) => new THREE.Color(...rgb)) },
    },
    vertexShader: `
      uniform float uTime;
      uniform float uPointScale;
      uniform float uPixelRatio;
      uniform float uMotion;
      uniform float uOpacity;
      uniform float uPulse;
      uniform float uMorph;
      uniform float uTextYaw;
      uniform float uTextTime;
      uniform float uTextExit;
      uniform float uTextIntro;
      uniform vec3 uPalette[5];
      attribute vec3 aColorSpec;
      attribute vec3 aTextPosition;
      attribute float aTextWeight;
      attribute float aSize;
      attribute float aPhase;
      attribute float aKind;
      attribute float aSpeed;
      attribute float aTextOnly;
      attribute float aTextVisible;
      varying vec3 vColor;
      varying float vPhase;
      varying float vSpeed;
      varying float vKind;
      varying float vBoost;
      varying float vTextAlpha;
      varying float vMorph;
      varying float vTextSeed;
      varying float vTextCore;
      vec2 rotate2d(vec2 value, float angle) {
        float c = cos(angle);
        float s = sin(angle);
        return mat2(c, -s, s, c) * value;
      }
      vec3 roleColor(float role, float secondaryBlend, float yPos) {
        int index = int(clamp(floor(role + 0.5), 0.0, 4.0));
        vec3 primary = uPalette[0];
        vec3 base = primary;
        if (index == 1) base = uPalette[1];
        else if (index == 2) base = uPalette[2];
        else if (index == 3) base = uPalette[3];
        else if (index == 4) base = uPalette[4];
        base = mix(base, primary, secondaryBlend * 0.45);
        float crown = smoothstep(3.35, 3.82, yPos);
        return mix(base, primary * 1.18 + vec3(0.10, 0.07, 0.02), crown * 0.36);
      }
      void main() {
        vec3 p = position;
        p.xz = rotate2d(p.xz, uTime * 0.13 * uMotion * (1.0 - uMorph));
        float taper = clamp((3.84 - p.y) / 0.98, 0.0, 1.0);
        p.xz += 0.01 * taper * uMotion * (1.0 - uMorph) * vec2(
          sin(uTime * 2.4 + aPhase), cos(uTime * 2.2 + aPhase)
        );
        float textSeed = fract(aPhase * 0.159154943 + 0.17);
        float seedAngle = textSeed * 6.283185307;
        vec3 textPosition = aTextPosition;
        textPosition.y = 3.75 + (textPosition.y - 3.75) * (1.0 - 0.16 * uTextIntro);
        textPosition.x += cos(seedAngle) * 0.28 * uTextExit;
        textPosition.y += (0.12 + sin(seedAngle) * 0.24) * uTextExit;
        textPosition.xz = rotate2d(textPosition.xz, uTextYaw);
        float morph = uMorph * uMorph * (3.0 - 2.0 * uMorph);
        float introAlpha = 0.48 + 0.52 * clamp(uTextTime / 0.22, 0.0, 1.0);
        vTextAlpha = mix(1.0 - aTextOnly, aTextVisible * aTextWeight * introAlpha * (1.0 - uTextExit), morph);
        float flightArc = sin(morph * 3.1415926);
        p = mix(p, textPosition, morph);
        p.y += flightArc * (0.72 + 0.32 * sin(aPhase));
        p.x += flightArc * 0.14 * sin(aPhase * 2.3 + uTime * 0.8) * uMotion;
        vBoost = 0.0;
        if (aKind < 2.5) {
          float h = clamp((p.y - 0.48) / 3.36, 0.0, 1.0);
          float c1 = fract(uTime * 0.31);
          float c2 = fract(uTime * 0.31 + 0.5);
          float d1 = h - c1;
          float d2 = h - c2;
          if (d1 > 0.5) d1 -= 1.0; else if (d1 < -0.5) d1 += 1.0;
          if (d2 > 0.5) d2 -= 1.0; else if (d2 < -0.5) d2 += 1.0;
          float w1 = exp(-pow(d1 * (d1 > 0.0 ? 28.0 : 10.5), 2.0));
          float w2 = exp(-pow(d2 * (d2 > 0.0 ? 28.0 : 10.5), 2.0)) * 0.65;
          vBoost = (w1 + w2) * uPulse * (aKind > 1.5 ? 0.92 : 0.52) * (1.0 - morph);
        }
        vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
        vec4 clip = projectionMatrix * mvPosition;
        gl_Position = clip;
        float size = aSize * uPointScale / max(clip.w, 0.1);
        if (aKind < 1.5) size *= 1.12;
        if (vBoost > 0.01) size *= 1.0 + min(0.55, vBoost * 0.30);
        float maxSize = aKind > 9.5 ? 18.0 : 12.0;
        float treePointSize = clamp(size, 1.25, maxSize);
        float textCoreSize = 0.9 + textSeed * 0.8;
        float textGlowSize = 7.6 + uTextIntro * 4.0;
        float textPointCssSize = textSeed > 0.93 ? max(textCoreSize, textGlowSize) : textCoreSize;
        float textPointSize = textPointCssSize * uPixelRatio;
        vTextCore = textCoreSize / textPointCssSize;
        gl_PointSize = mix(treePointSize, textPointSize, morph);
        vec3 color = roleColor(aColorSpec.x, aColorSpec.z, p.y) * aColorSpec.y * uOpacity;
        vec4 axisClip = projectionMatrix * vec4(modelViewMatrix[3].xyz + modelViewMatrix[1].xyz * p.y, 1.0);
        float facing = clamp((axisClip.w - clip.w) / max(length(p.xz), 0.05), -1.0, 1.0);
        float facingLight = 1.0;
        if (aKind < 2.5 || (aKind > 7.5 && aKind < 8.5)) {
          facingLight = 0.48 + 0.52 * smoothstep(-0.65, 0.65, facing);
        } else if ((aKind > 2.5 && aKind < 3.5) || (aKind > 10.5 && aKind < 11.5)) {
          facingLight = 0.78 + 0.22 * smoothstep(-0.65, 0.65, facing);
        }
        color *= mix(facingLight, 1.0, morph);
        color = mix(color, vec3(2.2, 2.0, 1.55), morph);
        float depth = clamp((clip.w - 8.0) / 28.0, 0.0, 1.0);
        color *= mix(mix(1.12, 0.72, depth), 1.0, morph);
        vColor = color;
        vPhase = aPhase;
        vSpeed = aSpeed;
        vKind = mix(aKind, 3.0, morph);
        vMorph = morph;
        vTextSeed = textSeed;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uDensity;
      uniform vec3 uTextColor;
      uniform float uTextOpacity;
      varying vec3 vColor;
      varying float vPhase;
      varying float vSpeed;
      varying float vKind;
      varying float vBoost;
      varying float vTextAlpha;
      varying float vMorph;
      varying float vTextSeed;
      varying float vTextCore;
      void main() {
        vec2 p = gl_PointCoord * 2.0 - 1.0;
        float rr = dot(p, p);
        if (vMorph > 0.995) {
          float crystalDistance = max(abs(p.x), abs(p.y));
          float square = 1.0 - step(vTextCore, crystalDistance);
          float body = square * (0.34 + 0.22 * (1.0 - crystalDistance / max(vTextCore, 0.001)));
          float edge = square * smoothstep(vTextCore * 0.62, vTextCore * 0.96, crystalDistance);
          float facet = exp(-abs(p.x + p.y * 0.62 + (vTextSeed - 0.5) * 0.7) * 28.0) * square;
          float crossFacet = exp(-abs(p.y - p.x * 0.35 - (vTextSeed - 0.5) * 0.5) * 38.0) * square * 0.45;
          float sweep = pow(max(0.0, sin(uTime * 1.7 + vTextSeed * 47.0)), 18.0);
          vec2 glintPoint = p - vec2(-0.24, 0.30);
          float glint = exp(-dot(glintPoint, glintPoint) * 30.0) * sweep * square;
          float halo = 0.0;
          if (vTextSeed > 0.93) {
            halo = pow(max(0.0, 1.0 - sqrt(rr)), 2.4) * 0.65;
          }
          if (square + halo < 0.003) discard;
          float flicker = 0.80 + 0.18 * cos(uTime * 5.0 + vTextSeed * 31.0);
          vec3 crystalLight = uTextColor * (8.0 * body + 6.0 * edge + 3.5 * (facet + crossFacet));
          vec3 textEmission = crystalLight * flicker
            + vec3(1.0, 0.91, 0.62) * glint * 2.4
            + uTextColor * halo * 0.7;
          gl_FragColor = vec4(textEmission * uDensity * vTextAlpha, uTextOpacity);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          return;
        }
        if (rr > 1.0) discard;
        float glow = 0.0;
        float gain = 0.46;
        float pulse = 0.84 + 0.16 * sin(uTime * (1.5 + vSpeed) + vPhase * 7.2);
        if (vKind < 3.5 || (vKind > 7.5 && vKind < 8.5)) {
          float expK = vKind > 1.5 && vKind < 2.5 ? 18.0 : 13.0;
          float haloK = vKind > 7.5 ? 0.045 : (vKind < 1.5 ? 0.035 : 0.018);
          glow = 0.92 * exp(-rr * expK) + haloK * exp(-rr * 2.8);
          if (vKind < 1.5) gain = 0.34;
          else if (vKind < 2.5) gain = 0.38;
          else if (vKind < 3.5) gain = 0.42;
          else gain = 0.33;
        } else if (vKind > 9.5 && vKind < 10.5) {
          float crossRay = exp(-abs(p.x) * 30.0) * exp(-abs(p.y) * 2.6)
            + exp(-abs(p.y) * 30.0) * exp(-abs(p.x) * 2.6);
          glow = 1.05 * exp(-rr * 35.0) + 0.20 * crossRay;
          pulse = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(uTime * (1.4 + vSpeed) + vPhase), 5.0);
          gain = 1.12;
        } else if (vKind > 10.5 && vKind < 11.5) {
          glow = 0.95 * exp(-rr * 9.0) + 0.07 * exp(-rr * 2.7);
          pulse = 0.80 + 0.20 * sin(uTime * (1.1 + vSpeed) + vPhase);
          gain = 0.80;
        } else {
          glow = 0.95 * exp(-rr * 7.0) + 0.025 * exp(-rr * 2.0);
        }
        vec3 emission = vColor * glow;
        if (vKind > 10.5 && vKind < 11.5) {
          emission += vec3(1.0, 0.94, 0.95) * 0.50 * exp(-rr * 40.0);
        }
        if (vBoost > 0.01) emission += vColor * 0.72 * glow * vBoost;
        gl_FragColor = vec4(emission * pulse * gain * uDensity * vTextAlpha, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
  });
  const treeParticleRand = seededRandom(2026);
  const particleRange = (min, max) => min + (max - min) * treeParticleRand();
  const particleNormal = (mean = 0, deviation = 1) => {
    const a = Math.max(1e-7, treeParticleRand());
    return mean + deviation * Math.sqrt(-2 * Math.log(a)) * Math.cos(TAU * treeParticleRand());
  };
  const particlePick = (values, weights) => {
    let value = treeParticleRand();
    for (let i = 0; i < values.length; i += 1) {
      value -= weights[i];
      if (value <= 0) return values[i];
    }
    return values[values.length - 1];
  };
  const ease = (value) => {
    const x = THREE.MathUtils.clamp(value, 0, 1);
    return x * x * (3 - 2 * x);
  };
  const treeParticleBase = 0.48;
  const treeParticleScale = 3.36 / (9.5 - 0.88);
  const treeParticleRadiusAt = (y) => {
    const t = THREE.MathUtils.clamp((y - treeParticleBase) / 3.36, 0, 1);
    return 3.72 * treeParticleScale * Math.pow(Math.max(0, 1 - t), 0.9);
  };
  const spiralPoint = (t, phase = 0) => {
    const remaining = Math.max(0, 1 - t);
    return [
      3.72 * Math.pow(remaining, 0.9),
      TAU * 4.85 * t + 0.35 + phase,
      0.88 + (9.5 - 0.88) * t,
    ];
  };
  const branchWidth = (t) => {
    const remaining = Math.max(0, 1 - t);
    const width = 0.32 + 0.095 * Math.pow(Math.sin(t * TAU * 2.4 + 0.6), 2);
    return Math.min(width * Math.sqrt(remaining), 0.72 * (9.5 - 0.88) / 0.9 * remaining);
  };
  const arcSamples = 1600;
  const spiralLengths = new Float64Array(arcSamples + 1);
  let previousSpiralPoint = spiralPoint(0);
  let previousVector = new THREE.Vector3(
    previousSpiralPoint[0] * Math.cos(previousSpiralPoint[1]),
    previousSpiralPoint[2],
    previousSpiralPoint[0] * Math.sin(previousSpiralPoint[1]),
  );
  for (let i = 1; i <= arcSamples; i += 1) {
    const point = spiralPoint(i / arcSamples);
    const vector = new THREE.Vector3(point[0] * Math.cos(point[1]), point[2], point[0] * Math.sin(point[1]));
    spiralLengths[i] = spiralLengths[i - 1] + vector.distanceTo(previousVector);
    previousVector = vector;
  }
  const sampleSpiral = (min = 0, max = 1) => {
    let low = Math.max(0, Math.floor(min * arcSamples));
    let high = Math.min(arcSamples, Math.ceil(max * arcSamples));
    const target = particleRange(spiralLengths[low], spiralLengths[high]);
    while (low + 1 < high) {
      const middle = (low + high) >> 1;
      if (spiralLengths[middle] < target) low = middle;
      else high = middle;
    }
    const span = Math.max(1e-9, spiralLengths[high] - spiralLengths[low]);
    return THREE.MathUtils.clamp((low + (target - spiralLengths[low]) / span) / arcSamples, min, max);
  };
  const particlePositions = [];
  const particleSpecs = [];
  const particleSizes = [];
  const particlePhases = [];
  const particleKinds = [];
  const particleSpeeds = [];
  const addParticle = (x, y, z, role, brightness, blend, size, kind, speed = 0) => {
    particlePositions.push(x * treeParticleScale, treeParticleBase + (y - 0.88) * treeParticleScale, z * treeParticleScale);
    particleSpecs.push(role, brightness, blend);
    particleSizes.push(size * treeParticleScale * 1.08);
    particlePhases.push(particleRange(0, TAU));
    particleKinds.push(kind);
    particleSpeeds.push(speed);
  };
  const qualityCount = (count) => Math.max(1, Math.round(count * 0.3));
  for (let i = 0; i < qualityCount(50000); i += 1) {
    const t = sampleSpiral();
    const [radius, angle, y] = spiralPoint(t);
    const width = branchWidth(t);
    const offset = particleRange(-1, 1) * width;
    const curve = -0.9 * 3.72 / (9.5 - 0.88) * Math.pow(Math.max(0.001, 1 - t), -0.1);
    const r = radius + offset * -0.38 + particleNormal(0, 0.032 * Math.sqrt(1 - t) + 0.002);
    const a = angle + particleNormal(0, 0.024);
    const py = y + offset * (1 - curve * 0.04) + particleNormal(0, 0.025 * Math.sqrt(1 - t) + 0.002);
    const role = particlePick([1, 0, 2], [0.56, 0.28, 0.16]);
    const brightness = particleRange(0.48, 0.96) * (0.45 + 0.55 * ease(t / 0.14));
    addParticle(r * Math.cos(a), py, r * Math.sin(a), role, brightness, 0.25, particleRange(0.045, 0.095), 1);
  }
  for (let i = 0; i < qualityCount(18000); i += 1) {
    const t = sampleSpiral();
    const [radius, angle, y] = spiralPoint(t);
    const width = branchWidth(t);
    const layer = [-0.75, -0.28, 0.33, 0.78][Math.floor(treeParticleRand() * 4)] + particleNormal(0, 0.11);
    const r = radius - layer * width * 0.38 + particleNormal(0, 0.022 * Math.sqrt(1 - t) + 0.001);
    const py = y + layer * width + particleNormal(0, 0.017 * Math.sqrt(1 - t) + 0.001);
    const brightness = particleRange(0.85, 1.15) * (0.4 + 0.6 * ease(t / 0.12));
    addParticle(r * Math.cos(angle), py, r * Math.sin(angle), 2, brightness, 0.3, particleRange(0.048, 0.092), 2);
  }
  for (let i = 0; i < qualityCount(20000); i += 1) {
    const t = sampleSpiral(0, 0.94);
    const [radius, angle, y] = spiralPoint(t);
    const spread = (0.28 + 0.42 * (1 - t)) * Math.pow(treeParticleRand(), 0.6);
    const r = radius + spread * 0.2 + particleNormal(0, 0.12 * Math.sqrt(1 - t));
    const a = angle + particleNormal(0, 0.023);
    const py = y - spread + particleNormal(0, 0.1 * Math.sqrt(1 - t));
    const role = particlePick([1, 3, 0], [0.45, 0.4, 0.15]);
    addParticle(r * Math.cos(a), py, r * Math.sin(a), role, particleRange(0.35, 0.85), 0.15, particleRange(0.042, 0.095), 8);
  }
  for (let i = 0; i < qualityCount(2000); i += 1) {
    const t = sampleSpiral(0.81, 1);
    const [radius, angle, y] = spiralPoint(t, Math.PI);
    const py = y + particleRange(-0.5, 0.5) * branchWidth(t);
    const r = radius + particleNormal(0, 0.014 * Math.sqrt(1 - t));
    addParticle(r * Math.cos(angle), py, r * Math.sin(angle), 0, 0.85 * ease((t - 0.81) / 0.075), 0.25, particleRange(0.048, 0.087), 2);
  }
  for (let i = 0; i < qualityCount(25000); i += 1) {
    const t = Math.pow(treeParticleRand(), 1.25) * 0.96;
    const [radius, , y] = spiralPoint(t);
    const angle = particleRange(0, TAU);
    const r = radius * Math.sqrt(particleRange(0.035, 1));
    const role = particlePick([1, 3, 0], [0.46, 0.38, 0.16]);
    addParticle(r * Math.cos(angle), y, r * Math.sin(angle), role, particleRange(0.32, 0.82), 0.15, particleRange(0.04, 0.096), 3);
  }
  for (let i = 0; i < qualityCount(650); i += 1) {
    const t = Math.pow(treeParticleRand(), 1.45) * 0.93;
    const [radius, , y] = spiralPoint(t);
    const angle = particleRange(0, TAU);
    const r = radius * Math.sqrt(particleRange(0.04, 0.96));
    const role = particlePick([2, 4, 1, 0], [0.33, 0.31, 0.28, 0.08]);
    const size = treeParticleRand() < 0.055 ? particleRange(0.34, 0.44) : particleRange(0.16, 0.33);
    addParticle(r * Math.cos(angle), y, r * Math.sin(angle), role, 1.15, 0.2, size, 11, particleRange(0.15, 0.8));
  }
  for (let i = 0; i < qualityCount(160); i += 1) {
    const t = Math.pow(treeParticleRand(), 1.25) * 0.92;
    const [radius, , y] = spiralPoint(t);
    const r = radius * particleRange(0.45, 1.03);
    const angle = particleRange(0, TAU);
    const role = particlePick([2, 4, 0], [1, 1, 1]);
    addParticle(r * Math.cos(angle), y, r * Math.sin(angle), role, 1.35, 0.25, particleRange(0.33, 0.6), 10, particleRange(0.2, 1.3));
  }
  const treeParticleCount = particleKinds.length;
  const treeTextParticleTarget = 30000;
  const treeTextPositionCount = Math.max(treeParticleCount, treeTextParticleTarget);
  const particleTextOnly = new Float32Array(treeTextPositionCount);
  const particleTextVisible = new Float32Array(treeTextPositionCount);
  particleTextVisible.fill(1, 0, treeTextParticleTarget);
  for (let i = treeParticleCount; i < treeTextParticleTarget; i += 1) {
    const source = Math.floor(treeParticleRand() * treeParticleCount);
    for (let axis = 0; axis < 3; axis += 1) {
      particlePositions.push(particlePositions[source * 3 + axis]);
      particleSpecs.push(particleSpecs[source * 3 + axis]);
    }
    particleSizes.push(particleSizes[source]);
    particlePhases.push(particlePhases[source]);
    particleKinds.push(particleKinds[source]);
    particleSpeeds.push(particleSpeeds[source]);
    particleTextOnly[i] = 1;
  }
  let currentGreeting = (typeof greeting === 'string' && greeting.trim() ? greeting.trim() : '鎰夸綘蹇冩効鎴愮湡銆�').slice(0, 60);
  const treeTextPositions = makeChristmasTextPositions(treeTextPositionCount, currentGreeting);
  const treeTextWeights = new Float32Array(treeTextPositionCount).fill(treeTextPositions.textWeight);
  let treeTextSampleCount = treeTextPositions.textSampleCount;
  let treeTextSampleStep = treeTextPositions.textSampleStep;
  const particleTreeGeometry = new THREE.BufferGeometry();
  particleTreeGeometry.setAttribute('position', new THREE.Float32BufferAttribute(particlePositions, 3));
  particleTreeGeometry.setAttribute('aTextPosition', new THREE.BufferAttribute(treeTextPositions, 3));
  particleTreeGeometry.setAttribute('aTextWeight', new THREE.BufferAttribute(treeTextWeights, 1));
  particleTreeGeometry.setAttribute('aColorSpec', new THREE.Float32BufferAttribute(particleSpecs, 3));
  particleTreeGeometry.setAttribute('aSize', new THREE.Float32BufferAttribute(particleSizes, 1));
  particleTreeGeometry.setAttribute('aPhase', new THREE.Float32BufferAttribute(particlePhases, 1));
  particleTreeGeometry.setAttribute('aKind', new THREE.Float32BufferAttribute(particleKinds, 1));
  particleTreeGeometry.setAttribute('aSpeed', new THREE.Float32BufferAttribute(particleSpeeds, 1));
  particleTreeGeometry.setAttribute('aTextOnly', new THREE.BufferAttribute(particleTextOnly, 1));
  particleTreeGeometry.setAttribute('aTextVisible', new THREE.BufferAttribute(particleTextVisible, 1));
  particleTreeGeometry.computeBoundingSphere();
  const particleTree = new THREE.Points(particleTreeGeometry, particleTreeMaterial);
  particleTree.frustumCulled = false;
  particleTree.renderOrder = 1;
  tree.add(particleTree);
  let christmasTextFontLoaded = false;
  let christmasTextFontRevision = 0;
  function refreshChristmasTextPositions() {
    const positions = makeChristmasTextPositions(treeTextPositionCount, currentGreeting);
    const attribute = particleTreeGeometry.attributes.aTextPosition;
    attribute.array.set(positions);
    attribute.needsUpdate = true;
    const weightAttribute = particleTreeGeometry.attributes.aTextWeight;
    weightAttribute.array.fill(positions.textWeight);
    weightAttribute.needsUpdate = true;
    treeTextSampleCount = positions.textSampleCount;
    treeTextSampleStep = positions.textSampleStep;
  }
  function prepareChristmasTextFont() {
    const revision = ++christmasTextFontRevision;
    loadChristmasTextFont(currentGreeting).then((loaded) => {
      if (revision !== christmasTextFontRevision) return;
      christmasTextFontLoaded = loaded;
      if (loaded) refreshChristmasTextPositions();
    });
  }
  prepareChristmasTextFont();
  let treePulseStart = -100;

  const garlandPositions = [];
  const garlandColors = [];
  const goldColor = new THREE.Color(0xffd98d);
  const berryColor = new THREE.Color(0xe9827d);
  const iceColor = new THREE.Color(0x9be6d5);
  for (let i = 0; i < 360; i += 1) {
    const progress = i / 359;
    const angle = progress * TAU * 6.2;
    const y = 0.62 + progress * 3.22;
    const radius = treeParticleRadiusAt(y) + 0.06;
    garlandPositions.push(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
    const color = i % 9 === 0 ? berryColor : i % 5 === 0 ? iceColor : goldColor;
    garlandColors.push(color.r, color.g, color.b);
  }
  const garlandGeometry = new THREE.BufferGeometry();
  garlandGeometry.setAttribute('position', new THREE.Float32BufferAttribute(garlandPositions, 3));
  garlandGeometry.setAttribute('color', new THREE.Float32BufferAttribute(garlandColors, 3));
  const garlandHalo = new THREE.Points(garlandGeometry, new THREE.PointsMaterial({
    size: 0.2, map: glowTexture, vertexColors: true, transparent: true, opacity: 0.12,
    depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
  }));
  tree.add(garlandHalo);
  const garland = new THREE.Points(garlandGeometry, new THREE.PointsMaterial({
    size: 0.075, map: glowTexture, vertexColors: true, transparent: true, opacity: 0.82,
    depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
  }));
  tree.add(garland);
  const garlandLight = new THREE.PointLight(0xffd28a, 3, 5.5, 2);
  garlandLight.position.set(0, 2.2, 1.8);
  tree.add(garlandLight);
  const star = new THREE.Sprite(new THREE.SpriteMaterial({
    map: starTexture, color: 0xffd98d, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, toneMapped: false,
  }));
  star.position.y = 4.1;
  star.scale.set(0.82, 0.82, 1);
  tree.add(star);

  // Evenly spaced baubles and soft star glints follow a golden-angle spiral around the tree.
  const ornamentCount = 42;
  const ornamentGeometry = new THREE.SphereGeometry(0.07, 12, 8);
  const ornamentMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.58, roughness: 0.22 });
  const ornaments = new THREE.InstancedMesh(ornamentGeometry, ornamentMaterial, ornamentCount);
  const ornamentDummy = new THREE.Object3D();
  const ornamentGlowPositions = [];
  const ornamentGlowColors = [];
  const glintPositions = [[], [], []];
  const glintColors = [[], [], []];
  const ornamentPalette = [goldColor, berryColor, iceColor];
  for (let i = 0; i < ornamentCount; i += 1) {
    const progress = (i + 0.5) / ornamentCount;
    const angle = i * 2.399963229728653;
    const y = 0.7 + progress * 3.08;
    const radius = treeParticleRadiusAt(y) + 0.055;
    const position = new THREE.Vector3(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
    const color = ornamentPalette[i % ornamentPalette.length];
    ornamentDummy.position.copy(position);
    ornamentDummy.scale.setScalar(0.86 + (i % 3) * 0.12);
    ornamentDummy.updateMatrix();
    ornaments.setMatrixAt(i, ornamentDummy.matrix);
    ornaments.setColorAt(i, color);
    ornamentGlowPositions.push(position.x, position.y, position.z);
    ornamentGlowColors.push(color.r, color.g, color.b);
    const glintGroup = i % 3;
    glintPositions[glintGroup].push(position.x * 1.012, position.y + 0.025, position.z * 1.012);
    glintColors[glintGroup].push(color.r, color.g, color.b);
  }
  ornaments.instanceMatrix.needsUpdate = true;
  if (ornaments.instanceColor) ornaments.instanceColor.needsUpdate = true;
  tree.add(ornaments);
  const ornamentGlowGeometry = new THREE.BufferGeometry();
  ornamentGlowGeometry.setAttribute('position', new THREE.Float32BufferAttribute(ornamentGlowPositions, 3));
  ornamentGlowGeometry.setAttribute('color', new THREE.Float32BufferAttribute(ornamentGlowColors, 3));
  const ornamentGlow = new THREE.Points(ornamentGlowGeometry, new THREE.PointsMaterial({
    size: 0.24, map: glowTexture, vertexColors: true, transparent: true, opacity: 0.36,
    depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
  }));
  tree.add(ornamentGlow);
  const decorationTwinkles = glintPositions.map((positions, index) => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(glintColors[index], 3));
    const material = new THREE.PointsMaterial({
      size: 0.24 + index * 0.035, map: starTexture, vertexColors: true, transparent: true, opacity: 0.5,
      depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    });
    const points = new THREE.Points(geometry, material);
    tree.add(points);
    return { points, phase: index * 2.1 };
  });

  // Warm fireflies drift inside the glass, mostly in the open space around the tree.
  const fireflyCount = 28;
  const fireflyPositions = new Float32Array(fireflyCount * 3);
  const fireflyBase = new Float32Array(fireflyCount * 3);
  const fireflyColors = new Float32Array(fireflyCount * 3);
  const fireflyPhases = new Float32Array(fireflyCount);
  const fireflySpeeds = new Float32Array(fireflyCount);
  const fireflyColor = new THREE.Color(0xffe6a3);
  for (let i = 0; i < fireflyCount; i += 1) {
    const y = -0.95 + rand() * 4.25;
    const glassLimit = Math.sqrt(Math.max(0.1, (globeRadius - 0.35) ** 2 - (y - globeCenter) ** 2));
    const outerRadius = Math.min(2.8, glassLimit * 0.82);
    const innerRadius = Math.min(1.5, outerRadius * 0.72);
    const radius = innerRadius + rand() * Math.max(0.05, outerRadius - innerRadius);
    const angle = rand() * TAU;
    const index = i * 3;
    fireflyBase[index] = Math.cos(angle) * radius;
    fireflyBase[index + 1] = y;
    fireflyBase[index + 2] = Math.sin(angle) * radius;
    fireflyPositions[index] = fireflyBase[index];
    fireflyPositions[index + 1] = y;
    fireflyPositions[index + 2] = fireflyBase[index + 2];
    fireflyColors[index] = fireflyColor.r;
    fireflyColors[index + 1] = fireflyColor.g;
    fireflyColors[index + 2] = fireflyColor.b;
    fireflyPhases[i] = rand() * TAU;
    fireflySpeeds[i] = 0.55 + rand() * 0.65;
  }
  const fireflyGeometry = new THREE.BufferGeometry();
  fireflyGeometry.setAttribute('position', new THREE.BufferAttribute(fireflyPositions, 3).setUsage(THREE.DynamicDrawUsage));
  fireflyGeometry.setAttribute('color', new THREE.BufferAttribute(fireflyColors, 3).setUsage(THREE.DynamicDrawUsage));
  const fireflyMaterial = new THREE.PointsMaterial({
    size: 0.23, map: glowTexture, vertexColors: true, transparent: true, opacity: 0.9,
    depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
  });
  const fireflies = new THREE.Points(fireflyGeometry, fireflyMaterial);
  fireflies.renderOrder = 4;
  const fireflyHalo = new THREE.Points(fireflyGeometry, new THREE.PointsMaterial({
    size: 0.52, map: glowTexture, vertexColors: true, transparent: true, opacity: 0.15,
    depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
  }));
  fireflyHalo.renderOrder = 4;
  world.add(fireflyHalo, fireflies);

  // Two stockings and three candied-hawthorn skewers hang from the front branches.
  const hangingOrnaments = [];
  const cuffMaterial = new THREE.MeshStandardMaterial({ color: 0xf2eee2, roughness: 0.92 });
  const loopMaterial = new THREE.MeshStandardMaterial({ color: 0xd8b46c, metalness: 0.62, roughness: 0.32 });
  const candyMaterial = new THREE.MeshPhysicalMaterial({
    color: 0xc62f3c, roughness: 0.16, metalness: 0.02,
    clearcoat: 1, clearcoatRoughness: 0.08,
  });
  const sugarHighlightMaterial = new THREE.MeshBasicMaterial({
    color: 0xfff3df, transparent: true, opacity: 0.72, depthWrite: false, toneMapped: false,
  });

  function registerOrnament(ornament, position, scale, tilt, phase) {
    ornament.position.set(...position);
    ornament.scale.setScalar(scale);
    ornament.rotation.z = tilt;
    ornament.userData.baseTilt = tilt;
    ornament.userData.phase = phase;
    tree.add(ornament);
    hangingOrnaments.push(ornament);
  }

  function createStocking(color, position, scale, tilt, phase) {
    const stocking = new THREE.Group();
    const shape = new THREE.Shape();
    shape.moveTo(-0.19, 0);
    shape.lineTo(0.19, 0);
    shape.lineTo(0.16, -0.42);
    shape.quadraticCurveTo(0.18, -0.54, 0.39, -0.58);
    shape.quadraticCurveTo(0.6, -0.61, 0.56, -0.8);
    shape.quadraticCurveTo(0.52, -1, 0.23, -0.97);
    shape.lineTo(-0.08, -0.84);
    shape.quadraticCurveTo(-0.3, -0.76, -0.24, -0.57);
    shape.lineTo(-0.18, -0.36);
    shape.closePath();
    const body = new THREE.Mesh(
      new THREE.ExtrudeGeometry(shape, {
        depth: 0.1, bevelEnabled: true, bevelSegments: 2,
        bevelSize: 0.025, bevelThickness: 0.025, curveSegments: 12,
      }),
      new THREE.MeshStandardMaterial({ color, roughness: 0.72 }),
    );
    body.position.z = -0.05;
    stocking.add(body);

    const cuff = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.19, 0.18), cuffMaterial);
    cuff.position.set(0, -0.035, 0.035);
    stocking.add(cuff);
    for (let rib = -2; rib <= 2; rib += 1) {
      const stitch = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.145, 0.012), materials.snowSoft);
      stitch.position.set(rib * 0.075, -0.035, 0.132);
      stocking.add(stitch);
    }
    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.012, 8, 24), loopMaterial);
    loop.position.set(-0.1, 0.105, 0.02);
    stocking.add(loop);
    const stitch = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.009, 6, 24), loopMaterial);
    stitch.position.set(0.015, -0.36, 0.095);
    stocking.add(stitch);
    registerOrnament(stocking, position, scale, tilt, phase);
  }

  const candyGeometry = new THREE.SphereGeometry(0.16, 24, 16);
  const highlightGeometry = new THREE.SphereGeometry(0.026, 10, 8);
  function createTanghulu(position, scale, tilt, phase) {
    const tanghulu = new THREE.Group();
    const skewer = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.011, 1.26, 8), materials.wood);
    skewer.position.y = -0.43;
    tanghulu.add(skewer);
    for (let fruit = 0; fruit < 3; fruit += 1) {
      const y = -0.25 - fruit * 0.29;
      const candy = new THREE.Mesh(candyGeometry, candyMaterial);
      candy.position.set(0, y, 0);
      candy.scale.set(1, 0.94, 1);
      tanghulu.add(candy);
      const highlight = new THREE.Mesh(highlightGeometry, sugarHighlightMaterial);
      highlight.position.set(-0.055, y + 0.055, 0.142);
      tanghulu.add(highlight);
    }
    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.011, 8, 24), loopMaterial);
    loop.position.y = 0.12;
    tanghulu.add(loop);
    registerOrnament(tanghulu, position, scale, tilt, phase);
  }

  createStocking(0xa83242, [-0.45, 2.15, 0.76], 0.64, -0.12, 0.4);
  createStocking(0x237165, [0.52, 1.55, 1.02], 0.58, 0.11, 2.1);
  createTanghulu([-0.95, 2.22, 0.45], 0.62, -0.18, 1.2);
  createTanghulu([0.86, 2.15, 0.58], 0.66, 0.16, 2.8);
  createTanghulu([0, 1.2, 1.25], 0.68, -0.055, 4.1);

  const giftColors = [0x873a43, 0xc9a76c, 0x2f6b60, 0xd7cbb4];
  for (let i = 0; i < 7; i += 1) {
    const angle = (i / 7) * TAU + 0.25;
    const gift = new THREE.Group();
    const size = 0.28 + rand() * 0.22;
    const box = new THREE.Mesh(new THREE.BoxGeometry(size, size * 0.82, size), new THREE.MeshStandardMaterial({ color: giftColors[i % giftColors.length], roughness: 0.7 }));
    box.position.y = size * 0.41;
    box.castShadow = true;
    gift.add(box);
    const ribbon = new THREE.Mesh(new THREE.BoxGeometry(size * 0.16, size * 0.85, size * 1.025), materials.gold);
    ribbon.position.set(0, size * 0.42, 0);
    gift.add(ribbon);
    gift.position.set(Math.cos(angle) * (0.65 + rand() * 0.65), 0, Math.sin(angle) * (0.65 + rand() * 0.65));
    gift.rotation.y = rand() * TAU;
    tree.add(gift);
  }

  // The double swing shares the open snow on the right of the tree.
  function cylinderBetween(group, start, end, radius, material, segments = 10) {
    const from = new THREE.Vector3(...start);
    const to = new THREE.Vector3(...end);
    const direction = to.clone().sub(from);
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius, direction.length(), segments),
      material,
    );
    mesh.position.copy(from).add(to).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
    group.add(mesh);
    return mesh;
  }

  const swing = new THREE.Group();
  swing.position.set(1.72, groundY + 0.02, 1.22);
  swing.rotation.y = -0.32;
  swing.scale.setScalar(0.72);
  village.add(swing);
  const swingWood = new THREE.MeshStandardMaterial({ color: 0x76503b, roughness: 0.72, metalness: 0.04 });
  const swingWoodLight = new THREE.MeshStandardMaterial({ color: 0xa77a50, roughness: 0.66, metalness: 0.05 });
  const ropeMaterial = new THREE.MeshStandardMaterial({ color: 0xc6ab79, roughness: 0.95 });
  const swingFrame = new THREE.Group();
  swing.add(swingFrame);
  for (const side of [-1, 1]) {
    const x = side * 0.88;
    for (const depth of [-1, 1]) {
      const post = cylinderBetween(swingFrame, [x, 0, depth * 0.4], [x, 1.92, 0], 0.055, swingWood, 12);
      post.castShadow = true;
      const footSnow = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 8), materials.snow);
      footSnow.position.set(x, 0.025, depth * 0.4);
      footSnow.scale.set(1.35, 0.42, 1.35);
      swingFrame.add(footSnow);
    }
    cylinderBetween(swingFrame, [x, 0.64, -0.28], [x, 0.64, 0.28], 0.026, swingWoodLight, 10);
    const topSnow = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 8), materials.snow);
    topSnow.position.set(x, 1.96, 0);
    topSnow.scale.set(1.1, 0.45, 1.1);
    swingFrame.add(topSnow);
  }
  const crossbar = cylinderBetween(swingFrame, [-1.05, 1.93, 0], [1.05, 1.93, 0], 0.068, swingWoodLight, 14);
  crossbar.castShadow = true;
  const crossbarSnow = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.035, 0.105), materials.snow);
  crossbarSnow.position.set(0, 2.005, -0.005);
  swingFrame.add(crossbarSnow);
  for (const side of [-1, 1]) {
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.085, 14, 10), materials.gold);
    finial.position.set(side * 1.075, 1.93, 0);
    swingFrame.add(finial);
  }

  const swingShadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.92, 40),
    new THREE.MeshBasicMaterial({ color: 0x071616, transparent: true, opacity: 0.16, depthWrite: false }),
  );
  swingShadow.rotation.x = -Math.PI / 2;
  swingShadow.position.set(0, 0.018, 0.06);
  swingShadow.scale.set(1.2, 0.72, 1);
  swing.add(swingShadow);

  const swingPivot = new THREE.Group();
  swingPivot.position.y = 1.87;
  swingPivot.rotation.x = 0.065;
  swing.add(swingPivot);
  for (const x of [-0.5, 0.5]) {
    for (const z of [-0.18, 0.18]) {
      cylinderBetween(swingPivot, [x, 0, 0], [x, -1.37, z], 0.012, ropeMaterial, 8);
    }
  }
  const benchSeat = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.1, 0.44), swingWoodLight);
  benchSeat.position.set(0, -1.39, 0);
  swingPivot.add(benchSeat);
  for (const x of [-0.52, 0.52]) {
    cylinderBetween(swingPivot, [x, -1.36, -0.18], [x, -0.82, -0.24], 0.026, swingWood, 10);
  }
  const benchBack = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.3, 0.065), swingWoodLight);
  benchBack.position.set(0, -0.99, -0.24);
  swingPivot.add(benchBack);
  for (const y of [-1.08, -0.96, -0.84]) {
    const backSlat = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.025, 0.025), materials.gold);
    backSlat.position.set(0, y, -0.197);
    swingPivot.add(backSlat);
  }

  const skinMaterial = new THREE.MeshStandardMaterial({ color: 0xf1c5a5, roughness: 0.78 });
  const mittenMaterial = new THREE.MeshStandardMaterial({ color: 0xf4dfbd, roughness: 0.85 });
  const bootMaterial = new THREE.MeshStandardMaterial({ color: 0x302b2b, roughness: 0.9 });
  const eyeMaterial = new THREE.MeshBasicMaterial({ color: 0x292526 });
  const trouserMaterials = [
    new THREE.MeshStandardMaterial({ color: 0x313d4b, roughness: 0.9 }),
    new THREE.MeshStandardMaterial({ color: 0x4a343c, roughness: 0.9 }),
  ];
  const headGeometry = new THREE.SphereGeometry(0.12, 20, 14);
  const handGeometry = new THREE.SphereGeometry(0.042, 12, 8);
  const eyeGeometry = new THREE.SphereGeometry(0.011, 8, 6);
  const swingScarves = [];

  // Batch static details by material while preserving each animated group's transform.
  function mergeSwingMeshes(group, recursive = true, excluded = new Set()) {
    group.updateWorldMatrix(true, true);
    const inverse = group.matrixWorld.clone().invert();
    const buckets = new Map();
    const visit = (object) => {
      if (excluded.has(object)) return;
      if (object !== group && object.isMesh && !Array.isArray(object.material)) {
        const matrix = inverse.clone().multiply(object.matrixWorld);
        const geometry = object.geometry.clone().applyMatrix4(matrix);
        if (!buckets.has(object.material)) buckets.set(object.material, []);
        buckets.get(object.material).push({ mesh: object, geometry });
      }
      if (recursive || object === group) object.children.forEach(visit);
    };
    visit(group);
    buckets.forEach((entries, material) => {
      if (entries.length < 2) {
        entries[0].geometry.dispose();
        return;
      }
      const merged = mergeGeometries(entries.map((entry) => entry.geometry), false);
      if (!merged) {
        entries.forEach((entry) => entry.geometry.dispose());
        return;
      }
      const combined = new THREE.Mesh(merged, material);
      combined.castShadow = entries.some((entry) => entry.mesh.castShadow);
      combined.receiveShadow = entries.some((entry) => entry.mesh.receiveShadow);
      entries.forEach((entry) => {
        entry.mesh.removeFromParent();
        entry.geometry.dispose();
      });
      group.add(combined);
    });
  }

  function createSwingPartner({ x, coatColor, hatColor, hairColor, trouserIndex }) {
    const person = new THREE.Group();
    const personScale = 0.8;
    person.position.set(x, -1.32, 0.035);
    person.scale.setScalar(personScale);
    person.rotation.z = x < 0 ? -0.045 : 0.045;
    swingPivot.add(person);
    const coatMaterial = new THREE.MeshStandardMaterial({ color: coatColor, roughness: 0.76 });
    const hatMaterial = new THREE.MeshStandardMaterial({ color: hatColor, roughness: 0.88 });
    const hairMaterial = new THREE.MeshStandardMaterial({ color: hairColor, roughness: 0.92 });
    const trouserMaterial = trouserMaterials[trouserIndex];

    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.135, 0.25, 5, 12), coatMaterial);
    torso.position.set(0, 0.28, 0);
    torso.scale.set(1, 1, 0.86);
    person.add(torso);
    for (const buttonY of [0.19, 0.31]) {
      const button = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 6), materials.gold);
      button.position.set(0, buttonY, 0.124);
      person.add(button);
    }

    const head = new THREE.Group();
    head.position.set(0, 0.65, 0.015);
    head.rotation.z = x < 0 ? -0.075 : 0.075;
    person.add(head);
    const hair = new THREE.Mesh(headGeometry, hairMaterial);
    hair.position.z = -0.018;
    head.add(hair);
    const face = new THREE.Mesh(new THREE.SphereGeometry(0.111, 20, 14), skinMaterial);
    face.position.z = 0.027;
    head.add(face);
    for (const eyeX of [-0.038, 0.038]) {
      const eye = new THREE.Mesh(eyeGeometry, eyeMaterial);
      eye.position.set(eyeX, 0.014, 0.132);
      head.add(eye);
    }
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 6), skinMaterial);
    nose.position.set(0, -0.016, 0.143);
    head.add(nose);
    const hat = new THREE.Mesh(new THREE.SphereGeometry(0.13, 20, 12, 0, TAU, 0, Math.PI / 2), hatMaterial);
    hat.position.y = 0.06;
    head.add(hat);
    const hatBrim = new THREE.Mesh(new THREE.TorusGeometry(0.123, 0.024, 8, 24), mittenMaterial);
    hatBrim.rotation.x = Math.PI / 2;
    hatBrim.position.y = 0.064;
    head.add(hatBrim);
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.042, 12, 8), mittenMaterial);
    pom.position.set(x < 0 ? -0.025 : 0.025, 0.205, 0);
    head.add(pom);

    const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.116, 0.033, 8, 24), mittenMaterial);
    scarf.rotation.x = Math.PI / 2;
    scarf.position.set(0, 0.485, 0.005);
    person.add(scarf);
    const scarfTail = new THREE.Group();
    scarfTail.position.set(x < 0 ? 0.07 : -0.07, 0.47, 0.12);
    const scarfCloth = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.22, 0.028), mittenMaterial);
    scarfCloth.position.y = -0.1;
    scarfTail.add(scarfCloth);
    person.add(scarfTail);
    swingScarves.push({ mesh: scarfTail, phase: x < 0 ? 0 : 1.4 });

    for (const legX of [-0.07, 0.07]) {
      cylinderBetween(person, [legX, 0.035, 0.025], [legX, 0.02, 0.38], 0.047, trouserMaterial, 10);
      cylinderBetween(person, [legX, 0.02, 0.38], [legX, -0.32, 0.4], 0.041, trouserMaterial, 10);
      const boot = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.1, 0.18), bootMaterial);
      boot.position.set(legX, -0.35, 0.45);
      person.add(boot);
    }

    const innerDirection = x < 0 ? 1 : -1;
    cylinderBetween(person, [innerDirection * 0.11, 0.4, 0.035], [-x / personScale, 0.055, 0.25], 0.043, coatMaterial, 10);
    const innerHand = new THREE.Mesh(handGeometry, mittenMaterial);
    innerHand.position.set(-x / personScale, 0.055, 0.25);
    person.add(innerHand);
    cylinderBetween(person, [-innerDirection * 0.11, 0.39, 0.015], [-innerDirection * 0.16, 0.075, 0.17], 0.043, coatMaterial, 10);
    const outerHand = new THREE.Mesh(handGeometry, mittenMaterial);
    outerHand.position.set(-innerDirection * 0.16, 0.075, 0.17);
    person.add(outerHand);
    if (x < 0) {
      // The girl in red carries a miniature three-fruit tanghulu in her right hand.
      const heldCandy = new THREE.Group();
      heldCandy.position.copy(outerHand.position);
      heldCandy.rotation.z = 0.18;
      heldCandy.scale.setScalar(0.46);
      const skewer = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.012, 0.92, 8), materials.wood);
      skewer.position.y = 0.27;
      heldCandy.add(skewer);
      for (let fruit = 0; fruit < 3; fruit += 1) {
        const y = 0.16 + fruit * 0.22;
        const candy = new THREE.Mesh(candyGeometry, candyMaterial);
        candy.position.set(0, y, 0);
        heldCandy.add(candy);
        const highlight = new THREE.Mesh(highlightGeometry, sugarHighlightMaterial);
        highlight.position.set(-0.055, y + 0.055, 0.142);
        heldCandy.add(highlight);
      }
      person.add(heldCandy);
    }
    return person;
  }

  const leftPartner = createSwingPartner({ x: -0.2, coatColor: 0xa9444f, hatColor: 0xb84f57, hairColor: 0x4b3028, trouserIndex: 0 });
  const rightPartner = createSwingPartner({ x: 0.2, coatColor: 0x397b70, hatColor: 0x4c8f81, hairColor: 0x2e2525, trouserIndex: 1 });
  mergeSwingMeshes(swingFrame);
  mergeSwingMeshes(swingPivot, false);
  const scarfGroups = new Set(swingScarves.map(({ mesh }) => mesh));
  mergeSwingMeshes(leftPartner, true, scarfGroups);
  mergeSwingMeshes(rightPartner, true, scarfGroups);
  const swingWarmth = new THREE.PointLight(0xffd29a, 0.85, 2.8, 2);
  swingWarmth.position.set(0, 1.05, 0.65);
  swing.add(swingWarmth);

  // A non-rendered sphere handles click raycasts without drawing a transparent overlay.
  const glass = new THREE.Mesh(
    new THREE.SphereGeometry(globeRadius, 64, 48),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  glass.position.y = globeCenter;
  world.add(glass);
  // A single Fresnel shell restores the glass globe without a second transparent layer.
  const rim = new THREE.Mesh(new THREE.SphereGeometry(globeRadius * 1.003, 96, 64), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vView;
      void main() {
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vView = normalize(-mvPosition.xyz);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vNormal;
      varying vec3 vView;
      void main() {
        float fresnel = pow(1.0 - abs(dot(vNormal, vView)), 3.2);
        gl_FragColor = vec4(0.55, 0.9, 0.82, fresnel * 0.16);
      }
    `,
  }));
  rim.position.y = globeCenter;
  rim.renderOrder = 5;
  world.add(rim);

  // Shader-driven aurora ribbons, deliberately teal/berry rather than a generic purple gradient.
  const auroraMaterials = [];
  for (let i = 0; i < 3; i += 1) {
    const material = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 }, uOffset: { value: i * 1.73 },
        uColorA: { value: new THREE.Color(initialPalette.auroraA) },
        uColorB: { value: new THREE.Color(initialPalette.auroraB) },
      },
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: `
        uniform float uTime;
        uniform float uOffset;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec3 p = position;
          p.y += sin(p.x * 0.48 + uTime * 0.12 + uOffset) * 0.72;
          p.y += sin(p.x * 0.17 - uTime * 0.08 + uOffset) * 0.42;
          p.z += sin(p.x * 0.28 + uOffset) * 0.8;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uColorA;
        uniform vec3 uColorB;
        uniform float uTime;
        uniform float uOffset;
        varying vec2 vUv;
        void main() {
          float edge = pow(sin(vUv.y * 3.1415926), 2.2);
          float ends = smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.82, vUv.x);
          float curtain = 0.48 + 0.52 * sin(vUv.y * 28.0 + vUv.x * 9.0 + uOffset);
          float drift = 0.82 + 0.18 * sin(vUv.x * 13.0 - uTime * 0.16);
          float alpha = edge * ends * (0.025 + curtain * 0.045) * drift;
          vec3 color = mix(uColorA, uColorB, vUv.y);
          gl_FragColor = vec4(color, alpha);
        }
      `,
    });
    const ribbon = new THREE.Mesh(new THREE.PlaneGeometry(24, 6, 96, 12), material);
    ribbon.position.set(0, 3.4 + i * 1.0, -30 - i * 1.5);
    ribbon.rotation.z = -0.09 + i * 0.055;
    sky.add(ribbon);
    auroraMaterials.push(material);
  }



  const starPositions = [];
  for (let i = 0; i < 1000; i += 1) {
    starPositions.push((rand() - 0.5) * 56, (rand() - 0.5) * 34, -25 - rand() * 35);
  }
  const starFieldGeometry = new THREE.BufferGeometry();
  starFieldGeometry.setAttribute('position', new THREE.Float32BufferAttribute(starPositions, 3));
  const starField = new THREE.Points(starFieldGeometry, new THREE.PointsMaterial({
    color: 0xe8e7cf, size: 0.16, map: glowTexture, transparent: true, opacity: 0.72,
    depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true,
  }));
  sky.add(starField);

  // One continuous 3D snowfall crosses the glass and covers the whole scene.
  const snowCount = 489;
  const SNOW_FIELD_WIDTH = 16;
  const SNOW_FIELD_DEPTH = 14;
  const SNOW_TOP = 7.4;
  const SNOW_BOTTOM = -4.24;
  const snowPositions = new Float32Array(snowCount * 3);
  const snowSizes = new Float32Array(snowCount);
  const snowSpeeds = new Float32Array(snowCount);
  const snowPhases = new Float32Array(snowCount);
  const snowSways = new Float32Array(snowCount);
  const snowFrequencies = new Float32Array(snowCount);
  const snowDrifts = new Float32Array(snowCount);
  const snowFloorAt = (x, z) => {
    const radius = Math.hypot(x, z);
    if (radius < 3.42) {
      return -2.155 + Math.sqrt(Math.max(0, 1 - (radius / 3.5) ** 2)) * 1.015;
    }
    return SNOW_BOTTOM;
  };
  const resetFlake = (i, initial = false) => {
    snowPositions[i * 3] = (rand() - 0.5) * SNOW_FIELD_WIDTH;
    snowPositions[i * 3 + 1] = initial
      ? SNOW_BOTTOM + rand() * (SNOW_TOP - SNOW_BOTTOM)
      : SNOW_TOP + rand() * 1.2;
    snowPositions[i * 3 + 2] = (rand() - 0.5) * SNOW_FIELD_DEPTH;
    snowSpeeds[i] = (0.22 + rand() * 0.38) * (4 / 3);
    snowPhases[i] = rand() * TAU;
    snowSways[i] = 0.08 + rand() * 0.18;
    snowFrequencies[i] = 0.45 + rand() * 0.7;
    snowDrifts[i] = 0.65 + rand() * 0.7;
  };
  for (let i = 0; i < snowCount; i += 1) {
    // A power distribution yields many small flakes and only a few large ones.
    snowSizes[i] = 0.38 + Math.pow(rand(), 2.4) * 1.45;
    resetFlake(i, true);
  }
  const snowGeometry = new THREE.BufferGeometry();
  snowGeometry.setAttribute('position', new THREE.BufferAttribute(snowPositions, 3));
  snowGeometry.setAttribute('aSize', new THREE.Float32BufferAttribute(snowSizes, 1));
  const snowTexture = makeSnowTexture();
  const snowMaterial = new THREE.PointsMaterial({
    color: 0xf4f8f2, size: 0.46, map: snowTexture, transparent: true, opacity: 0.86,
    alphaTest: 0.02, depthWrite: false, sizeAttenuation: true, toneMapped: false,
  });
  snowMaterial.onBeforeCompile = (shader) => {
    shader.vertexShader = `attribute float aSize;\n${shader.vertexShader}`
      .replace('gl_PointSize = size;', 'gl_PointSize = size * aSize;');
  };
  snowMaterial.customProgramCacheKey = () => 'aurora-snow-random-size-v1';
  const snow = new THREE.Points(snowGeometry, snowMaterial);
  snow.frustumCulled = false;
  snow.renderOrder = 3;
  world.add(snow);

  const wishGroup = new THREE.Group();
  scene.add(wishGroup);
  let wishTotal = 0;
  const wishStars = [];
  const bursts = [];
  let currentStarColor = new THREE.Color(initialPalette.star);
  const meteors = [1.5, 4, 6.5].map((cooldown) => createMeteor(cooldown));
  scene.add(...meteors.map((meteor) => meteor.mesh));

  // Reusable rockets and sparks keep the celebration outside the glass globe.
  const fireworkRand = seededRandom(17122026);
  const FIREWORK_SPARK_COUNT = 144;
  const FIREWORK_TRAIL_POINTS = 28;
  const fireworkColors = [];
  let fireworkLaunches = 0;
  let nextFireworkIn = 0.65;
  let previousFireworkHue = fireworkRand();

  function createFirework() {
    const trailPositions = new Float32Array(FIREWORK_TRAIL_POINTS * 3);
    const trailColors = new Float32Array(FIREWORK_TRAIL_POINTS * 3);
    for (let i = 0; i < FIREWORK_TRAIL_POINTS; i += 1) {
      const fade = (i / (FIREWORK_TRAIL_POINTS - 1)) ** 1.7;
      trailColors[i * 3] = fade;
      trailColors[i * 3 + 1] = fade;
      trailColors[i * 3 + 2] = fade;
    }
    const trailGeometry = new THREE.BufferGeometry();
    trailGeometry.setAttribute('position', new THREE.BufferAttribute(trailPositions, 3).setUsage(THREE.DynamicDrawUsage));
    trailGeometry.setAttribute('color', new THREE.BufferAttribute(trailColors, 3));
    const trailMaterial = new THREE.LineBasicMaterial({
      color: 0xffffff, vertexColors: true, transparent: true, opacity: 0.9,
      blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    });
    const trail = new THREE.Line(trailGeometry, trailMaterial);
    trail.frustumCulled = false;
    const trailGlowMaterial = new THREE.PointsMaterial({
      color: 0xffffff, size: 0.36, map: glowTexture, vertexColors: true,
      transparent: true, opacity: 0.82, blending: THREE.AdditiveBlending,
      depthWrite: false, toneMapped: false,
    });
    const trailGlow = new THREE.Points(trailGeometry, trailGlowMaterial);
    trailGlow.frustumCulled = false;

    const rocketGeometry = new THREE.BufferGeometry();
    rocketGeometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3), 3).setUsage(THREE.DynamicDrawUsage));
    const rocketMaterial = new THREE.PointsMaterial({
      color: 0xffffff, size: 1.04, map: glowTexture, transparent: true, opacity: 1,
      blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    });
    const rocket = new THREE.Points(rocketGeometry, rocketMaterial);
    rocket.frustumCulled = false;

    const burstGeometry = new THREE.BufferGeometry();
    burstGeometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(FIREWORK_SPARK_COUNT * 3), 3).setUsage(THREE.DynamicDrawUsage));
    burstGeometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(FIREWORK_SPARK_COUNT * 3), 3));
    const burstMaterial = new THREE.PointsMaterial({
      size: 0.52, map: glowTexture, vertexColors: true, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    });
    const burst = new THREE.Points(burstGeometry, burstMaterial);
    burst.frustumCulled = false;
    const flash = new THREE.Sprite(new THREE.SpriteMaterial({
      color: 0xffffff, map: glowTexture, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    }));
    flash.visible = false;

    const group = new THREE.Group();
    group.visible = false;
    group.add(trail, trailGlow, rocket, burst, flash);
    scene.add(group);
    return {
      group, trail, trailGlow, trailGlowMaterial, rocket, burst, flash, trailMaterial, rocketMaterial, burstMaterial,
      velocities: new Float32Array(FIREWORK_SPARK_COUNT * 3),
      start: new THREE.Vector3(), target: new THREE.Vector3(), head: new THREE.Vector3(),
      phase: 'idle', age: 0, duration: 1, life: 2.6, spread: 1, color: new THREE.Color(),
    };
  }

  const fireworks = Array.from({ length: 5 }, createFirework);

  function launchFirework() {
    const firework = fireworks.find((item) => item.phase === 'idle');
    if (!firework) return;
    const compact = container.clientWidth < 600;
    const startAngle = fireworkRand() * TAU;
    const startRadius = (compact ? 3.8 : 4.7) + fireworkRand() * (compact ? 1.3 : 1.8);
    const targetAngle = startAngle + (fireworkRand() - 0.5) * 0.9;
    const targetRadius = (compact ? 3.65 : 4.45) + fireworkRand() * (compact ? 1.45 : 2.0);
    firework.start.set(
      Math.cos(startAngle) * startRadius,
      -2.15 + fireworkRand() * 0.45,
      Math.sin(startAngle) * startRadius,
    );
    firework.target.set(
      Math.cos(targetAngle) * targetRadius,
      2.0 + fireworkRand() * 2.45,
      Math.sin(targetAngle) * targetRadius,
    );
    firework.head.copy(firework.start);
    firework.phase = 'rocket';
    firework.age = 0;
    firework.duration = 1.15 + fireworkRand() * 0.45;
    firework.life = 2.35 + fireworkRand() * 0.5;
    const hue = (previousFireworkHue + 0.18 + fireworkRand() * 0.64) % 1;
    previousFireworkHue = hue;
    firework.color.setHSL(hue, 0.82, 0.64);
    firework.trailMaterial.color.copy(firework.color);
    firework.trailGlowMaterial.color.copy(firework.color);
    firework.rocketMaterial.color.copy(firework.color);
    firework.flash.material.color.copy(firework.color);
    firework.group.visible = true;
    firework.trail.visible = true;
    firework.trailGlow.visible = true;
    firework.rocket.visible = true;
    firework.burst.visible = false;
    firework.flash.visible = false;
    firework.burstMaterial.opacity = 0;
    const trailPositions = firework.trail.geometry.attributes.position.array;
    for (let i = 0; i < FIREWORK_TRAIL_POINTS; i += 1) firework.start.toArray(trailPositions, i * 3);
    firework.trail.geometry.attributes.position.needsUpdate = true;
    const colors = firework.burst.geometry.attributes.color.array;
    const sparkColor = new THREE.Color();
    for (let i = 0; i < FIREWORK_SPARK_COUNT; i += 1) {
      sparkColor.setHSL((hue + (fireworkRand() - 0.5) * 0.075 + 1) % 1, 0.74 + fireworkRand() * 0.2, 0.57 + fireworkRand() * 0.25);
      sparkColor.multiplyScalar(1.45 + fireworkRand() * 0.9);
      sparkColor.toArray(colors, i * 3);
    }
    firework.burst.geometry.attributes.color.needsUpdate = true;
    fireworkLaunches += 1;
    fireworkColors.push(`#${firework.color.getHexString()}`);
    if (fireworkColors.length > 8) fireworkColors.shift();
  }

  function explodeFirework(firework) {
    firework.phase = 'burst';
    firework.age = 0;
    firework.spread = 0.65 + fireworkRand() * 1.2;
    firework.trail.visible = false;
    firework.trailGlow.visible = false;
    firework.rocket.visible = false;
    firework.burst.visible = true;
    firework.flash.visible = true;
    firework.flash.position.copy(firework.target);
    firework.flash.scale.set(0.7, 0.7, 1);
    firework.flash.material.opacity = 1;
    firework.burstMaterial.opacity = 1;
    const positions = firework.burst.geometry.attributes.position.array;
    for (let i = 0; i < FIREWORK_SPARK_COUNT; i += 1) {
      firework.target.toArray(positions, i * 3);
      const y = fireworkRand() * 2 - 0.8;
      const angle = fireworkRand() * TAU;
      const radial = Math.sqrt(Math.max(0, 1 - y * y));
      const speed = (0.72 + fireworkRand() * 1.9) * firework.spread;
      firework.velocities[i * 3] = Math.cos(angle) * radial * speed;
      firework.velocities[i * 3 + 1] = y * speed;
      firework.velocities[i * 3 + 2] = Math.sin(angle) * radial * speed;
    }
    firework.burst.geometry.attributes.position.needsUpdate = true;
  }

  function updateFireworks(dt) {
    nextFireworkIn -= dt;
    if (nextFireworkIn <= 0) {
      launchFirework();
      nextFireworkIn = (2.7 + fireworkRand() * 2.6) * 0.5625;
    }
    fireworks.forEach((firework) => {
      if (firework.phase === 'idle') return;
      firework.age += dt;
      if (firework.phase === 'rocket') {
        const progress = Math.min(1, firework.age / firework.duration);
        const eased = progress * progress * (3 - 2 * progress);
        firework.head.lerpVectors(firework.start, firework.target, eased);
        firework.head.x += Math.sin(progress * Math.PI) * Math.sign(firework.target.x) * 0.18;
        firework.rocket.geometry.attributes.position.array.set(firework.head.toArray());
        firework.rocket.geometry.attributes.position.needsUpdate = true;
        const trail = firework.trail.geometry.attributes.position;
        trail.array.copyWithin(0, 3);
        firework.head.toArray(trail.array, trail.array.length - 3);
        trail.needsUpdate = true;
        if (progress >= 1) explodeFirework(firework);
      } else {
        const positions = firework.burst.geometry.attributes.position.array;
        const drag = Math.exp(-0.3 * dt);
        for (let i = 0; i < FIREWORK_SPARK_COUNT; i += 1) {
          const index = i * 3;
          firework.velocities[index] *= drag;
          firework.velocities[index + 1] = firework.velocities[index + 1] * drag - 0.52 * dt;
          firework.velocities[index + 2] *= drag;
          positions[index] += firework.velocities[index] * dt;
          positions[index + 1] += firework.velocities[index + 1] * dt;
          positions[index + 2] += firework.velocities[index + 2] * dt;
        }
        firework.burst.geometry.attributes.position.needsUpdate = true;
        const remaining = Math.max(0, 1 - firework.age / firework.life);
        firework.burstMaterial.opacity = remaining ** 0.9;
        firework.burstMaterial.size = 0.34 + remaining * 0.2;
        const flashProgress = Math.min(1, firework.age / 0.36);
        firework.flash.visible = flashProgress < 1;
        firework.flash.material.opacity = (1 - flashProgress) * 0.9;
        firework.flash.scale.setScalar(0.7 + flashProgress * 2.1);
        if (firework.age >= firework.life) {
          firework.phase = 'idle';
          firework.group.visible = false;
        }
      }
    });
  }

  const WISH_TRAIL_POINTS = 36;

  function createWishTrail(position) {
    const positions = new Float32Array(WISH_TRAIL_POINTS * 3);
    const colors = new Float32Array(WISH_TRAIL_POINTS * 3);
    for (let i = 0; i < WISH_TRAIL_POINTS; i += 1) {
      positions[i * 3] = position.x;
      positions[i * 3 + 1] = position.y;
      positions[i * 3 + 2] = position.z;
      const fade = (i / (WISH_TRAIL_POINTS - 1)) ** 1.8;
      colors[i * 3] = fade;
      colors[i * 3 + 1] = fade;
      colors[i * 3 + 2] = fade * 0.92;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const lineMaterial = new THREE.LineBasicMaterial({
      color: currentStarColor, vertexColors: true, transparent: true, opacity: 0.62,
      blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    });
    const pointsMaterial = new THREE.PointsMaterial({
      color: currentStarColor, size: 0.16, map: glowTexture, vertexColors: true,
      transparent: true, opacity: 0.58, blending: THREE.AdditiveBlending,
      depthWrite: false, toneMapped: false,
    });
    const line = new THREE.Line(geometry, lineMaterial);
    const points = new THREE.Points(geometry, pointsMaterial);
    line.frustumCulled = false;
    points.frustumCulled = false;
    line.renderOrder = 3;
    points.renderOrder = 3;
    const group = new THREE.Group();
    group.add(line, points);
    wishGroup.add(group);
    return { group, geometry, lineMaterial, pointsMaterial, lastSample: -1 };
  }

  function updateWishTrail(sprite) {
    const trail = sprite.userData.trail;
    const positions = trail.geometry.attributes.position.array;
    if (elapsed - trail.lastSample >= 1 / 30) {
      positions.copyWithin(0, 3);
      trail.lastSample = elapsed;
    }
    const head = positions.length - 3;
    positions[head] = sprite.position.x;
    positions[head + 1] = sprite.position.y;
    positions[head + 2] = sprite.position.z;
    trail.geometry.attributes.position.needsUpdate = true;
  }

  function removeWishStar(sprite) {
    wishGroup.remove(sprite);
    sprite.material.dispose();
    const trail = sprite.userData.trail;
    wishGroup.remove(trail.group);
    trail.geometry.dispose();
    trail.lineMaterial.dispose();
    trail.pointsMaterial.dispose();
  }

  function addWish() {
    treePulseStart = elapsed;
    const angle = wishTotal * 2.39996 + 0.4;
    const radius = 4.8 + (wishTotal % 4) * 0.34;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: starTexture, color: currentStarColor, transparent: true, opacity: 0.95,
      blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    }));
    sprite.position.set(Math.cos(angle) * radius, 1.8 + (wishTotal % 5) * 0.72, Math.sin(angle) * 1.5 - 1.5);
    const size = 0.42 + (wishTotal % 3) * 0.08;
    sprite.scale.set(size, size, 1);
    sprite.renderOrder = 4;
    sprite.userData.baseSize = size;
    sprite.userData.phase = rand() * TAU;
    sprite.userData.baseAngle = angle;
    sprite.userData.orbitRadius = radius;
    sprite.userData.baseY = sprite.position.y;
    sprite.userData.orbitSpeed = 0.18 + (wishTotal % 4) * 0.012;
    sprite.userData.trail = createWishTrail(sprite.position);
    wishGroup.add(sprite);
    wishStars.push(sprite);
    wishTotal += 1;
    if (wishStars.length > 30) removeWishStar(wishStars.shift());
    createBurst(sprite.position, 0.8);
  }

  function createBurst(position, strength = 1) {
    const count = 64;
    const positions = new Float32Array(count * 3);
    const velocities = [];
    for (let i = 0; i < count; i += 1) {
      positions[i * 3] = position.x;
      positions[i * 3 + 1] = position.y;
      positions[i * 3 + 2] = position.z;
      const direction = new THREE.Vector3(rand() - 0.5, rand() - 0.25, rand() - 0.5).normalize();
      direction.multiplyScalar((0.55 + rand() * 1.25) * strength);
      velocities.push(direction);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    const material = new THREE.PointsMaterial({
      color: currentStarColor, size: 0.13, map: glowTexture, transparent: true,
      opacity: 1, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    });
    const points = new THREE.Points(geometry, material);
    scene.add(points);
    bursts.push({ points, velocities, age: 0 });
  }

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let pointerStart = null;
  renderer.domElement.addEventListener('pointerdown', (event) => {
    pointerStart = { x: event.clientX, y: event.clientY };
  });
  renderer.domElement.addEventListener('pointerup', (event) => {
    if (!pointerStart || Math.hypot(event.clientX - pointerStart.x, event.clientY - pointerStart.y) > 6) return;
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(pointer, camera);
    const hit = raycaster.intersectObject(glass, false)[0];
    createBurst(hit ? hit.point : new THREE.Vector3(0, 3.5, 2));
  });

  function rotate(direction) {
    const spherical = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target));
    spherical.theta += direction * 0.38;
    camera.position.copy(new THREE.Vector3().setFromSpherical(spherical).add(controls.target));
    controls.update();
  }
  function zoom(direction) {
    const offset = camera.position.clone().sub(controls.target);
    const distance = THREE.MathUtils.clamp(offset.length() * (direction > 0 ? 0.9 : 1.1), controls.minDistance, controls.maxDistance);
    camera.position.copy(offset.setLength(distance).add(controls.target));
    controls.update();
  }
  renderer.domElement.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      rotate(event.key === 'ArrowLeft' ? -1 : 1);
    }
    if (event.key === '+' || event.key === '=' || event.key === '-') {
      event.preventDefault();
      zoom(event.key === '-' ? -1 : 1);
    }
  });

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let paused = reducedMotion;
  let motionEnabled = false;
  controls.autoRotate = motionEnabled;
  let elapsed = 0;
  let previousTime = performance.now();
  let frameCount = 0;
  let fps = 0;
  let fpsStart = previousTime;
  let ready = false;
  const treeMorph = { active: false, phase: 'idle', elapsed: 0, progress: 0 };
  const treeMorphDecorations = [
    trunk, garlandHalo, garland, star, ornaments, ornamentGlow,
    ...decorationTwinkles.map((twinkle) => twinkle.points), ...hangingOrnaments,
  ];

  function morphTree() {
    if (treeMorph.active) return false;
    treeMorph.active = true;
    treeMorph.phase = 'gathering';
    treeMorph.elapsed = 0;
    treeMorphDecorations.forEach((item) => { item.visible = false; });
    onMorphChange?.(true, treeMorph.phase);
    return true;
  }

  function updateTreeMorph(dt) {
    if (!treeMorph.active) return;
    const transitionDuration = reducedMotion ? 0.12 : 1.35;
    treeMorph.elapsed += dt;
    if (treeMorph.phase === 'gathering') {
      treeMorph.progress = ease(treeMorph.elapsed / transitionDuration);
      if (treeMorph.elapsed >= transitionDuration) {
        treeMorph.phase = 'holding';
        treeMorph.elapsed = 0;
        treeMorph.progress = 1;
        onMorphChange?.(true, treeMorph.phase);
      }
    } else if (treeMorph.phase === 'holding') {
      treeMorph.progress = 1;
      if (treeMorph.elapsed >= 5) {
        treeMorph.phase = 'returning';
        treeMorph.elapsed = 0;
        onMorphChange?.(true, treeMorph.phase);
      }
    } else {
      treeMorph.progress = 1 - ease(treeMorph.elapsed / transitionDuration);
      if (treeMorph.elapsed >= transitionDuration) {
        treeMorph.active = false;
        treeMorph.phase = 'idle';
        treeMorph.elapsed = 0;
        treeMorph.progress = 0;
        treeMorphDecorations.forEach((item) => { item.visible = true; });
        onMorphChange?.(false, treeMorph.phase);
      }
    }
    const textTime = treeMorph.phase === 'gathering' ? 0
      : treeMorph.phase === 'holding' ? treeMorph.elapsed : 5 + treeMorph.elapsed;
    const textExit = treeMorph.phase === 'returning'
      ? THREE.MathUtils.clamp(treeMorph.elapsed / (reducedMotion ? 0.12 : 1.05), 0, 1) : 0;
    particleTreeMaterial.uniforms.uMorph.value = treeMorph.progress;
    particleTreeMaterial.uniforms.uTextTime.value = textTime;
    particleTreeMaterial.uniforms.uTextExit.value = textExit;
    particleTreeMaterial.uniforms.uTextIntro.value = reducedMotion ? 0 : Math.exp(-textTime * 5);
  }

  function resize() {
    const { width, height } = container.getBoundingClientRect();
    if (!width || !height) return;
    camera.aspect = width / height;
    camera.fov = camera.aspect < 0.85 ? 52 : 38;
    // Fill the complete main region and center the globe at every viewport width.
    camera.clearViewOffset();
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, width < 600 ? 1.35 : 1.6));
    renderer.setSize(width, height, false);
    particleTreeMaterial.uniforms.uPointScale.value = particlePointScale();
    particleTreeMaterial.uniforms.uPixelRatio.value = renderer.getPixelRatio();
  }
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(container);
  resize();

  // The village and lights are static, so camera rotation never needs a new shadow map.
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;

  function render(now) {
    const dt = Math.min((now - previousTime) / 1000, 0.05);
    previousTime = now;
    if (!paused) {
      elapsed += dt;
      const wind = Math.sin(elapsed * 0.23) * 0.075 + Math.sin(elapsed * 0.11 + 1.4) * 0.035;
      for (let i = 0; i < snowCount; i += 1) {
        const index = i * 3;
        const phase = snowPhases[i];
        const frequency = snowFrequencies[i];
        const sway = snowSways[i];
        const y = snowPositions[index + 1] - snowSpeeds[i] * dt;
        let x = snowPositions[index] + (
          Math.sin(elapsed * frequency + phase) * sway
          + Math.sin(elapsed * frequency * 1.73 + phase * 1.37) * sway * 0.28
          + wind * snowDrifts[i]
        ) * dt;
        let z = snowPositions[index + 2] + (
          Math.cos(elapsed * frequency * 0.82 + phase) * sway * 0.55
          + Math.sin(elapsed * 0.31 + phase) * sway * 0.16
        ) * dt;
        if (x > SNOW_FIELD_WIDTH / 2) x -= SNOW_FIELD_WIDTH;
        else if (x < -SNOW_FIELD_WIDTH / 2) x += SNOW_FIELD_WIDTH;
        if (z > SNOW_FIELD_DEPTH / 2) z -= SNOW_FIELD_DEPTH;
        else if (z < -SNOW_FIELD_DEPTH / 2) z += SNOW_FIELD_DEPTH;
        snowPositions[index] = x;
        snowPositions[index + 1] = y;
        snowPositions[index + 2] = z;
        if (y < snowFloorAt(x, z)) resetFlake(i);
      }
      snowGeometry.attributes.position.needsUpdate = true;
      hangingOrnaments.forEach((ornament) => {
        ornament.rotation.z = ornament.userData.baseTilt
          + Math.sin(elapsed * 0.72 + ornament.userData.phase) * 0.018;
      });
      const swingAngle = Math.sin(elapsed * 1.05 + 0.45) * 0.14 + Math.sin(elapsed * 0.52) * 0.025;
      swingPivot.rotation.x = swingAngle;
      swingShadow.material.opacity = 0.13 + Math.abs(swingAngle) * 0.22;
      swingScarves.forEach(({ mesh, phase }) => {
        mesh.rotation.x = -swingAngle * 0.65 + Math.sin(elapsed * 1.05 + phase) * 0.035;
      });
      particleTreeMaterial.uniforms.uTime.value = elapsed;
      particleTreeMaterial.uniforms.uMotion.value = reducedMotion ? 0 : 1;
      const treePulseAge = elapsed - treePulseStart;
      const wishPulse = treePulseAge >= 0 && treePulseAge < 2.8 ? 1 - treePulseAge / 2.8 : 0;
      particleTreeMaterial.uniforms.uPulse.value = 1 + wishPulse * 0.35;
      garland.rotation.y = elapsed * 0.035;
      garlandHalo.rotation.y = garland.rotation.y;
      garland.material.opacity = 0.92 + Math.sin(elapsed * 1.35) * 0.07;
      garlandHalo.material.opacity = 0.19 + Math.sin(elapsed * 0.9 + 0.8) * 0.04;
      decorationTwinkles.forEach((twinkle, index) => {
        twinkle.points.material.opacity = 0.22 + 0.5 * (0.5 + 0.5 * Math.sin(elapsed * (0.72 + index * 0.1) + twinkle.phase));
      });
      for (let i = 0; i < fireflyCount; i += 1) {
        const index = i * 3;
        const phase = fireflyPhases[i];
        const speed = fireflySpeeds[i];
        fireflyPositions[index] = fireflyBase[index]
          + Math.sin(elapsed * speed + phase) * 0.22
          + Math.sin(elapsed * 0.37 + phase * 1.4) * 0.07;
        fireflyPositions[index + 1] = fireflyBase[index + 1] + Math.sin(elapsed * speed * 0.72 + phase * 1.3) * 0.17;
        fireflyPositions[index + 2] = fireflyBase[index + 2]
          + Math.cos(elapsed * speed * 0.83 + phase) * 0.2
          + Math.sin(elapsed * 0.29 + phase) * 0.06;
        const pulse = 0.5 + 0.5 * Math.sin(elapsed * (1.05 + speed * 0.5) + phase * 1.7);
        const brightness = 0.32 + pulse * pulse * 0.68;
        fireflyColors[index] = fireflyColor.r * brightness;
        fireflyColors[index + 1] = fireflyColor.g * brightness;
        fireflyColors[index + 2] = fireflyColor.b * brightness;
      }
      fireflyGeometry.attributes.position.needsUpdate = true;
      fireflyGeometry.attributes.color.needsUpdate = true;
      fireflyHalo.material.opacity = 0.13 + Math.sin(elapsed * 0.6) * 0.025;
      auroraMaterials.forEach((material) => { material.uniforms.uTime.value = elapsed; });
      meteors.forEach((meteor) => meteor.update(dt, camera, currentStarColor));
      updateFireworks(dt);
      wishStars.forEach((sprite) => {
        const data = sprite.userData;
        const angle = data.baseAngle + elapsed * data.orbitSpeed;
        sprite.position.set(
          Math.cos(angle) * data.orbitRadius,
          data.baseY + Math.sin(elapsed * 0.62 + data.phase) * 0.32,
          Math.sin(angle) * 1.65 - 1.5,
        );
        const pulse = 1 + Math.sin(elapsed * 1.5 + data.phase) * 0.16;
        sprite.scale.setScalar(data.baseSize * pulse);
        updateWishTrail(sprite);
      });
      for (let b = bursts.length - 1; b >= 0; b -= 1) {
        const burst = bursts[b];
        burst.age += dt;
        const positions = burst.points.geometry.attributes.position.array;
        burst.velocities.forEach((velocity, i) => {
          positions[i * 3] += velocity.x * dt;
          positions[i * 3 + 1] += velocity.y * dt;
          positions[i * 3 + 2] += velocity.z * dt;
          velocity.y -= 0.18 * dt;
        });
        burst.points.geometry.attributes.position.needsUpdate = true;
        burst.points.material.opacity = Math.max(0, 1 - burst.age / 1.65);
        if (burst.age > 1.65) {
          scene.remove(burst.points);
          burst.points.geometry.dispose();
          burst.points.material.dispose();
          bursts.splice(b, 1);
        }
      }
    }
    updateTreeMorph(dt);
    particleTreeMaterial.uniforms.uTextYaw.value = Math.atan2(
      camera.position.x - tree.position.x,
      camera.position.z - tree.position.z,
    );
    controls.update();
    // Anchor snowfall to the view so orbiting the village never sweeps flakes across the screen.
    snow.position.copy(camera.position);
    snow.quaternion.copy(camera.quaternion);
    snow.translateZ(-18.6);
    snow.translateY(-(SNOW_TOP + SNOW_BOTTOM) * 0.5);
    // Keep the distant sky behind the subject throughout a full 360掳 orbit.
    sky.position.copy(camera.position);
    sky.quaternion.copy(camera.quaternion);
    renderer.render(scene, camera);
    frameCount += 1;
    if (now - fpsStart >= 1000) {
      fps = Math.round((frameCount * 1000) / (now - fpsStart));
      frameCount = 0;
      fpsStart = now;
    }
    if (!ready) {
      ready = true;
      onReady?.();
    }
  }
  renderer.setAnimationLoop(render);

  renderer.domElement.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    renderer.setAnimationLoop(null);
    onError?.('鍥惧舰娓叉煋鏆傛椂涓柇锛岃鍒锋柊椤甸潰閲嶆柊鐐逛寒灏忛晣銆�');
  });

  return {
    addWish,
    morphTree,
    rotate,
    zoom,
    setSnow(enabled) { snow.visible = enabled; },
    setMotion(enabled) { motionEnabled = enabled; controls.autoRotate = enabled; },
    getMotionEnabled() { return motionEnabled; },
    setGreeting(value) {
      currentGreeting = (typeof value === 'string' && value.trim() ? value.trim() : '鎰夸綘蹇冩効鎴愮湡銆�').slice(0, 60);
      refreshChristmasTextPositions();
      prepareChristmasTextFont();
    },
    setTheme(name) {
      const palette = PALETTES[name] || PALETTES.aurora;
      scene.fog.color.setHex(palette.sky);
      currentStarColor = new THREE.Color(palette.star);
      wishStars.forEach((sprite) => {
        sprite.material.color.copy(currentStarColor);
        sprite.userData.trail.lineMaterial.color.copy(currentStarColor);
        sprite.userData.trail.pointsMaterial.color.copy(currentStarColor);
      });
      auroraMaterials.forEach((material) => {
        material.uniforms.uColorA.value.setHex(palette.auroraA);
        material.uniforms.uColorB.value.setHex(palette.auroraB);
      });
      fillLight.color.setHex(palette.auroraA);
      const particlePalette = TREE_PARTICLE_PALETTES[name] || TREE_PARTICLE_PALETTES.aurora;
      particleTreeMaterial.uniforms.uPalette.value.forEach((color, index) => color.setRGB(...particlePalette[index]));
    },
    reset() { controls.reset(); },
    clearWishes() {
      wishStars.forEach(removeWishStar);
      wishStars.length = 0;
      wishTotal = 0;
    },
    getStats() {
      let snowRadiusSum = 0;
      let snowMaxRadius = 0;
      let snowInsideCount = 0;
      let snowMinY = Infinity;
      let snowMaxY = -Infinity;
      let snowMinScale = Infinity;
      let snowMaxScale = 0;
      let snowSmallCount = 0;
      let snowLargeCount = 0;
      let snowSpeedSum = 0;
      for (let i = 0; i < snowCount; i += 1) {
        const x = snowPositions[i * 3];
        const y = snowPositions[i * 3 + 1];
        const z = snowPositions[i * 3 + 2];
        const radius = Math.hypot(x, z);
        const scale = snowSizes[i];
        snowRadiusSum += radius;
        snowMaxRadius = Math.max(snowMaxRadius, radius);
        snowMinY = Math.min(snowMinY, y);
        snowMaxY = Math.max(snowMaxY, y);
        snowMinScale = Math.min(snowMinScale, scale);
        snowMaxScale = Math.max(snowMaxScale, scale);
        snowSpeedSum += snowSpeeds[i];
        if (scale < 0.8) snowSmallCount += 1;
        if (scale > 1.3) snowLargeCount += 1;
        if (x * x + (y - globeCenter) ** 2 + z * z <= globeRadius ** 2) snowInsideCount += 1;
      }
      const primaryWish = wishStars[0];
      let primaryWishTrailSpread = 0;
      if (primaryWish) {
        const positions = primaryWish.userData.trail.geometry.attributes.position.array;
        const head = positions.length - 3;
        primaryWishTrailSpread = Math.hypot(
          positions[head] - positions[0],
          positions[head + 1] - positions[1],
          positions[head + 2] - positions[2],
        );
      }
      snow.updateMatrixWorld();
      const snowScreenAnchors = [0, 121, 242, 363, 488].map((index) => {
        const point = new THREE.Vector3().fromArray(snowPositions, index * 3)
          .applyMatrix4(snow.matrixWorld).project(camera);
        return [Number(point.x.toFixed(4)), Number(point.y.toFixed(4))];
      });
      return {
        fps, drawCalls: renderer.info.render.calls, triangles: renderer.info.render.triangles,
        snowCount, snowMaxRadius: Number(snowMaxRadius.toFixed(3)),
        snowMeanRadius: Number((snowRadiusSum / snowCount).toFixed(3)),
        snowInsideCount, snowOutsideCount: snowCount - snowInsideCount,
        snowMinY: Number(snowMinY.toFixed(3)), snowMaxY: Number(snowMaxY.toFixed(3)),
        snowFieldWidth: SNOW_FIELD_WIDTH, snowFieldDepth: SNOW_FIELD_DEPTH,
        snowMinScale: Number(snowMinScale.toFixed(3)), snowMaxScale: Number(snowMaxScale.toFixed(3)),
        snowSmallCount, snowLargeCount, snowMeanSpeed: Number((snowSpeedSum / snowCount).toFixed(3)),
        snowScreenLocked: true, snowScreenAnchors,
        wishes: wishTotal, activeBursts: bursts.length,
        wishTrailCount: wishStars.length, wishTrailPoints: WISH_TRAIL_POINTS,
        primaryWishStar: primaryWish?.position.toArray() || null,
        primaryWishTrailSpread: Number(primaryWishTrailSpread.toFixed(4)),
        fireflyCount, treeOrnamentCount: ornamentCount,
        treeParticleCount, treeIsParticle: true,
        treeTextParticleCount: treeTextPositions.length / 3,
        treeTextVisibleParticleCount: particleTextVisible.reduce((total, visible) => total + visible, 0),
        treeTextOnlyParticleCount: Math.max(0, treeTextParticleTarget - treeParticleCount),
        treeTextHiddenBaseParticleCount: Math.max(0, treeParticleCount - treeTextParticleTarget),
        treeTextDensity: 1,
        treeTextBrightness: 1, treeTextColor: '#ffc45f',
        treeTextOpacity: particleTreeMaterial.uniforms.uTextOpacity.value,
        treeTextCrystalFacets: true,
        treeTextEdgeRatio: 0, treeTextSampleStep, treeTextSampleCount,
        treeTextWeight: Number(treeTextWeights[0].toFixed(4)), treeTextAlphaThreshold: 120,
        treeTextMinPointSize: 0.9, treeTextMaxPointSize: 1.7, treeTextGlowRatio: 0.07,
        treeTextFont: 'Long Cang', treeTextFontLoaded: christmasTextFontLoaded,
        treeTextParticleShape: 'square', treeTextStrokeRatio: 0.009,
        treeGreeting: currentGreeting, treeTitleFontSize: 200,
        treeGreetingFontSize: 200 * 2 / 3, treeGreetingLineCount: 2,
        treeMorphActive: treeMorph.active, treeMorphPhase: treeMorph.phase,
        treeMorphProgress: Number(treeMorph.progress.toFixed(3)),
        treeTextTime: Number(particleTreeMaterial.uniforms.uTextTime.value.toFixed(3)),
        treeTextExit: Number(particleTreeMaterial.uniforms.uTextExit.value.toFixed(3)),
        treeTextIntro: Number(particleTreeMaterial.uniforms.uTextIntro.value.toFixed(3)),
        treePulse: Number(particleTreeMaterial.uniforms.uPulse.value.toFixed(3)),
        treeParticleFlowSpeed: 0.13, treeParticleWaveAmplitude: 0.01,
        treeParticleWaveFrequency: 2.4, treeParticleGlowSpeed: 0.31,
        fireworkRocketSize: fireworks[0].rocketMaterial.size,
        fireworkTrailGlowSize: fireworks[0].trailGlowMaterial.size,
        houseCount: 1,
        swingCount: 1, coupleCount: 2, swingAngle: Number(swingPivot.rotation.x.toFixed(4)),
        swingPosition: swing.position.toArray(),
        meteorCount: meteors.length, activeMeteors: meteors.filter((meteor) => meteor.active).length,
        fireworkLaunches, fireworkColors: [...fireworkColors],
        activeFireworkRockets: fireworks.filter((item) => item.phase === 'rocket').length,
        activeFireworkBursts: fireworks.filter((item) => item.phase === 'burst').length,
        fireworkStates: fireworks.filter((item) => item.phase !== 'idle').map((item) => ({
          phase: item.phase, age: Number(item.age.toFixed(3)), color: `#${item.color.getHexString()}`,
          spread: Number(item.spread.toFixed(3)),
          position: (item.phase === 'rocket' ? item.head : item.target).toArray(),
          opacity: Number((item.phase === 'rocket' ? item.rocketMaterial : item.burstMaterial).opacity.toFixed(3)),
          size: Number((item.phase === 'rocket' ? item.rocketMaterial : item.burstMaterial).size.toFixed(3)),
        })),
        camera: camera.position.toArray(),
      };
    },
    restoreWishes(count) { for (let i = 0; i < Math.min(count, 30); i += 1) addWish(); },
  };
}
