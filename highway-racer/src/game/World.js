import * as THREE from 'three';
import { LANES, LANE_WIDTH, ROAD_HALF_WIDTH, VIEW_AHEAD, VIEW_BEHIND, DAY_LENGTH } from './constants.js';

const ROAD_LENGTH = VIEW_AHEAD + VIEW_BEHIND;
const ROAD_CENTER_Z = -(VIEW_AHEAD - VIEW_BEHIND) / 2;
const STRIPE_PERIOD = 12;
const TREE_PERIOD = 120;
const TREE_PERIODS = Math.ceil(ROAD_LENGTH / TREE_PERIOD) + 1;
const MAX_TREES_PER_PERIOD = 70;
const LAMP_SPACING = 40;
const POST_SPACING = 4;
const EDGE_LIGHT_SPACING = 8;

const SKY = {
  dayTop: new THREE.Color(0x2f74d0),
  dayHorizon: new THREE.Color(0xb4dcf7),
  duskTop: new THREE.Color(0x3b3d7a),
  duskHorizon: new THREE.Color(0xff9156),
  nightTop: new THREE.Color(0x03050f),
  nightHorizon: new THREE.Color(0x161a36),
  rainTop: new THREE.Color(0x4a5360),
  rainHorizon: new THREE.Color(0x8a939c),
  glow: new THREE.Color(0xff3cac),
};

const HEMI = {
  day: new THREE.Color(0xd6ecff),
  night: new THREE.Color(0x3c4a78),
  dayGround: new THREE.Color(0x4a5d3a),
  nightGround: new THREE.Color(0x161a26),
};

const tmpA = new THREE.Color();
const tmpB = new THREE.Color();
const matrix = new THREE.Matrix4();
const euler = new THREE.Euler();
const quat = new THREE.Quaternion();
const scaleVec = new THREE.Vector3();
const posVec = new THREE.Vector3();

function smoothstep(a, b, x) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeRoadTexture(maxAnisotropy) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#2b2d31';
  ctx.fillRect(0, 0, 512, 256);
  const rand = seeded(7);
  for (let i = 0; i < 5000; i++) {
    const v = 36 + Math.floor(rand() * 22);
    ctx.fillStyle = `rgb(${v},${v},${v + 3})`;
    ctx.fillRect(rand() * 512, rand() * 256, 2, 2);
  }
  const totalWidth = ROAD_HALF_WIDTH * 2 + 3;
  const toPx = (x) => ((x + totalWidth / 2) / totalWidth) * 512;
  ctx.fillStyle = '#e9e9e2';
  ctx.fillRect(toPx(-ROAD_HALF_WIDTH) - 3, 0, 6, 256);
  ctx.fillRect(toPx(ROAD_HALF_WIDTH) - 3, 0, 6, 256);
  for (let i = 1; i < LANES.length; i++) {
    const x = toPx(LANES[i] - LANE_WIDTH / 2);
    ctx.fillRect(x - 3, 0, 6, 100);
  }
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  for (const lane of LANES) {
    ctx.fillRect(toPx(lane - 0.9) - 6, 0, 14, 256);
    ctx.fillRect(toPx(lane + 0.9) - 8, 0, 14, 256);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(1, ROAD_LENGTH / STRIPE_PERIOD);
  texture.anisotropy = maxAnisotropy;
  return texture;
}

function makeSky() {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      topColor: { value: new THREE.Color() },
      horizonColor: { value: new THREE.Color() },
      glowColor: { value: SKY.glow.clone() },
      glow: { value: 0 },
      sunDir: { value: new THREE.Vector3(0, 1, 0) },
      sunColor: { value: new THREE.Color(1, 0.95, 0.8) },
      stars: { value: 0 },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 horizonColor;
      uniform vec3 glowColor;
      uniform float glow;
      uniform vec3 sunDir;
      uniform vec3 sunColor;
      uniform float stars;
      varying vec3 vDir;
      float hash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 45.164))) * 43758.5453); }
      void main() {
        float h = clamp(vDir.y, -1.0, 1.0);
        vec3 col = mix(horizonColor, topColor, pow(smoothstep(-0.02, 0.6, h), 0.7));
        float band = exp(-abs(h) * 9.0);
        col += glowColor * band * glow;
        float sd = max(dot(vDir, normalize(sunDir)), 0.0);
        col += sunColor * (pow(sd, 900.0) * 3.0 + pow(sd, 12.0) * 0.25);
        vec3 cell = floor(vDir * 220.0);
        float star = step(0.9965, hash(cell)) * smoothstep(0.05, 0.4, h);
        col += vec3(star) * stars;
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  return new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), material);
}

function makeMountains() {
  const geometries = [];
  const rand = seeded(11);
  const group = new THREE.Group();
  const material = new THREE.MeshBasicMaterial({ color: 0x334, fog: false });
  for (let i = 0; i < 46; i++) {
    const angle = (i / 46) * Math.PI * 2 + rand() * 0.1;
    const h = 40 + rand() * 90;
    const r = 60 + rand() * 80;
    const g = new THREE.ConeGeometry(r, h, 5);
    g.translate(Math.cos(angle) * 760, h / 2 - 10, Math.sin(angle) * 760);
    geometries.push(g);
  }
  for (const g of geometries) group.add(new THREE.Mesh(g, material));
  group.userData.material = material;
  return group;
}

export class World {
  constructor(renderer) {
    this.renderer = renderer;
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(0xb4dcf7, 70, 430);
    this.timeOfDay = 0.3;
    this.night = 0;
    this.rain = 0;
    this.rainTarget = 0;
    this.weatherTimer = 50 + Math.random() * 40;
    this.bass = 0;
    this.quality = null;

    this.buildLights();
    this.buildSky();
    this.buildGround();
    this.buildRoad();
    this.buildRoadside();
    this.buildRain();
  }

  buildLights() {
    this.hemi = new THREE.HemisphereLight(0xcfe8ff, 0x3d5530, 1.2);
    this.sun = new THREE.DirectionalLight(0xfff1d6, 2.4);
    this.sun.shadow.mapSize.set(1024, 1024);
    const cam = this.sun.shadow.camera;
    cam.left = -30;
    cam.right = 30;
    cam.top = 40;
    cam.bottom = -40;
    cam.near = 1;
    cam.far = 160;
    this.sun.shadow.bias = -0.0008;
    this.scene.add(this.hemi, this.sun, this.sun.target);
  }

  buildSky() {
    this.sky = makeSky();
    this.mountains = makeMountains();
    this.scene.add(this.sky, this.mountains);
  }

  buildGround() {
    const geometry = new THREE.PlaneGeometry(1600, 1600);
    geometry.rotateX(-Math.PI / 2);
    this.groundMaterial = new THREE.MeshLambertMaterial({ color: 0x4d7a3a });
    this.ground = new THREE.Mesh(geometry, this.groundMaterial);
    this.ground.position.y = -0.05;
    this.ground.receiveShadow = true;
    this.scene.add(this.ground);
  }

  buildRoad() {
    const width = ROAD_HALF_WIDTH * 2 + 3;
    const geometry = new THREE.PlaneGeometry(width, ROAD_LENGTH);
    geometry.rotateX(-Math.PI / 2);
    this.roadTexture = makeRoadTexture(this.renderer.capabilities.getMaxAnisotropy());
    this.roadMaterial = new THREE.MeshStandardMaterial({ map: this.roadTexture, roughness: 0.9, metalness: 0.0 });
    this.road = new THREE.Mesh(geometry, this.roadMaterial);
    this.road.position.set(0, 0, ROAD_CENTER_Z);
    this.road.receiveShadow = true;
    this.scene.add(this.road);

    const shoulder = new THREE.PlaneGeometry(4, ROAD_LENGTH);
    shoulder.rotateX(-Math.PI / 2);
    const shoulderMat = new THREE.MeshLambertMaterial({ color: 0x6d6a5f });
    for (const side of [-1, 1]) {
      const m = new THREE.Mesh(shoulder, shoulderMat);
      m.position.set(side * (width / 2 + 2), -0.01, ROAD_CENTER_Z);
      m.receiveShadow = true;
      this.scene.add(m);
    }
  }

  buildRoadside() {
    const width = ROAD_HALF_WIDTH * 2 + 3;
    const railX = width / 2 + 0.6;

    const railGeo = new THREE.BoxGeometry(0.12, 0.32, ROAD_LENGTH);
    const railMat = new THREE.MeshStandardMaterial({ color: 0xb9bec4, metalness: 0.6, roughness: 0.4 });
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(railGeo, railMat);
      rail.position.set(side * railX, 0.7, ROAD_CENTER_Z);
      this.scene.add(rail);
    }

    this.scrollers = [];

    const postCount = Math.ceil(ROAD_LENGTH / POST_SPACING) + 2;
    const posts = new THREE.InstancedMesh(new THREE.BoxGeometry(0.14, 0.8, 0.14), railMat, postCount * 2);
    let i = 0;
    for (let n = 0; n < postCount; n++) {
      for (const side of [-1, 1]) {
        matrix.makeTranslation(side * (railX + 0.08), 0.4, VIEW_BEHIND - n * POST_SPACING);
        posts.setMatrixAt(i++, matrix);
      }
    }
    this.addScroller(posts, POST_SPACING);

    const edgeCount = Math.ceil(ROAD_LENGTH / EDGE_LIGHT_SPACING) + 2;
    this.edgeMaterial = new THREE.MeshBasicMaterial({ color: 0x4ff3ff, toneMapped: false });
    const edges = new THREE.InstancedMesh(new THREE.BoxGeometry(0.22, 0.08, 0.9), this.edgeMaterial, edgeCount * 2);
    i = 0;
    for (let n = 0; n < edgeCount; n++) {
      for (const side of [-1, 1]) {
        matrix.makeTranslation(side * (ROAD_HALF_WIDTH + 0.35), 0.04, VIEW_BEHIND - n * EDGE_LIGHT_SPACING);
        edges.setMatrixAt(i++, matrix);
      }
    }
    this.addScroller(edges, EDGE_LIGHT_SPACING);

    const lampCount = Math.ceil(ROAD_LENGTH / LAMP_SPACING) + 2;
    const poleGeo = new THREE.CylinderGeometry(0.12, 0.16, 9, 8);
    poleGeo.translate(0, 4.5, 0);
    const armGeo = new THREE.BoxGeometry(2.6, 0.14, 0.18);
    armGeo.translate(-1.2, 9, 0);
    const lampMat = new THREE.MeshStandardMaterial({ color: 0x5a5f66, metalness: 0.5, roughness: 0.5 });
    const poles = new THREE.InstancedMesh(poleGeo, lampMat, lampCount * 2);
    const arms = new THREE.InstancedMesh(armGeo, lampMat, lampCount * 2);
    this.lampHeadMaterial = new THREE.MeshBasicMaterial({ color: 0x777777, toneMapped: false });
    const headGeo = new THREE.BoxGeometry(0.8, 0.16, 0.4);
    headGeo.translate(-2.3, 8.9, 0);
    const heads = new THREE.InstancedMesh(headGeo, this.lampHeadMaterial, lampCount * 2);
    i = 0;
    for (let n = 0; n < lampCount; n++) {
      for (const side of [-1, 1]) {
        const z = VIEW_BEHIND - n * LAMP_SPACING - (side > 0 ? LAMP_SPACING / 2 : 0);
        euler.set(0, side > 0 ? 0 : Math.PI, 0);
        quat.setFromEuler(euler);
        posVec.set(side * (railX + 1.0), 0, z);
        scaleVec.set(1, 1, 1);
        matrix.compose(posVec, quat, scaleVec);
        poles.setMatrixAt(i, matrix);
        arms.setMatrixAt(i, matrix);
        heads.setMatrixAt(i, matrix);
        i++;
      }
    }
    this.addScroller(poles, LAMP_SPACING);
    this.addScroller(arms, LAMP_SPACING);
    this.addScroller(heads, LAMP_SPACING);

    const trunkGeo = new THREE.CylinderGeometry(0.25, 0.35, 2, 6);
    trunkGeo.translate(0, 1, 0);
    const crownGeo = new THREE.ConeGeometry(2.2, 6, 7);
    crownGeo.translate(0, 5, 0);
    const total = MAX_TREES_PER_PERIOD * TREE_PERIODS;
    this.trunks = new THREE.InstancedMesh(trunkGeo, new THREE.MeshLambertMaterial({ color: 0x5a3b22 }), total);
    this.crowns = new THREE.InstancedMesh(crownGeo, new THREE.MeshLambertMaterial({ color: 0x2f6b34 }), total);
    const crownColor = new THREE.Color();
    const rand = seeded(42);
    for (let j = 0; j < MAX_TREES_PER_PERIOD; j++) {
      const side = rand() < 0.5 ? -1 : 1;
      const x = side * (railX + 5 + Math.pow(rand(), 1.6) * 70);
      const z = -rand() * TREE_PERIOD;
      const s = 0.7 + rand() * 0.9;
      const rot = rand() * Math.PI;
      crownColor.setHSL(0.27 + rand() * 0.08, 0.5, 0.36 + rand() * 0.12);
      for (let p = 0; p < TREE_PERIODS; p++) {
        const idx = j * TREE_PERIODS + p;
        euler.set(0, rot, 0);
        quat.setFromEuler(euler);
        posVec.set(x, 0, VIEW_BEHIND + z - p * TREE_PERIOD);
        scaleVec.set(s, s, s);
        matrix.compose(posVec, quat, scaleVec);
        this.trunks.setMatrixAt(idx, matrix);
        this.crowns.setMatrixAt(idx, matrix);
        this.crowns.setColorAt(idx, crownColor);
      }
    }
    this.addScroller(this.trunks, TREE_PERIOD);
    this.addScroller(this.crowns, TREE_PERIOD);
  }

  addScroller(mesh, period) {
    mesh.frustumCulled = false;
    mesh.instanceMatrix.needsUpdate = true;
    const group = new THREE.Group();
    group.add(mesh);
    this.scene.add(group);
    this.scrollers.push({ group, period });
  }

  buildRain() {
    this.rainMax = 2400;
    const positions = new Float32Array(this.rainMax * 6);
    this.rainDrops = new Float32Array(this.rainMax * 3);
    for (let i = 0; i < this.rainMax; i++) this.resetDrop(i, true);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.rainMaterial = new THREE.LineBasicMaterial({ color: 0xaabbd0, transparent: true, opacity: 0, depthWrite: false });
    this.rainLines = new THREE.LineSegments(geometry, this.rainMaterial);
    this.rainLines.frustumCulled = false;
    this.rainLines.visible = false;
    this.scene.add(this.rainLines);
  }

  resetDrop(i, randomHeight) {
    const d = this.rainDrops;
    d[i * 3] = (Math.random() - 0.5) * 60;
    d[i * 3 + 1] = randomHeight ? Math.random() * 26 : 22 + Math.random() * 4;
    d[i * 3 + 2] = -Math.random() * 90 + 12;
  }

  applyQuality(q) {
    this.quality = q;
    this.sun.castShadow = q.shadows;
    this.rainCount = Math.min(this.rainMax, q.rain);
    this.rainLines.geometry.setDrawRange(0, this.rainCount * 2);
    const perPeriod = Math.round(MAX_TREES_PER_PERIOD * (q.trees / 120));
    this.trunks.count = perPeriod * TREE_PERIODS;
    this.crowns.count = perPeriod * TREE_PERIODS;
  }

  setTimeOfDay(t) {
    this.timeOfDay = ((t % 1) + 1) % 1;
  }

  update(dt, { distance, speed, camera, focusX, bass }) {
    this.timeOfDay = (this.timeOfDay + dt / DAY_LENGTH) % 1;
    this.bass = bass;

    this.roadTexture.offset.y = (distance / STRIPE_PERIOD) % 1;
    for (const s of this.scrollers) s.group.position.z = distance % s.period;

    this.updateWeather(dt);
    this.updateSkyAndLights(focusX);
    this.updateRain(dt, speed, camera);

    this.sky.position.copy(camera.position);
    this.mountains.position.set(camera.position.x, 0, camera.position.z);
    this.ground.position.x = camera.position.x;
  }

  updateWeather(dt) {
    this.weatherTimer -= dt;
    if (this.weatherTimer <= 0) {
      if (this.rainTarget > 0) {
        this.rainTarget = 0;
        this.weatherTimer = 60 + Math.random() * 70;
      } else if (Math.random() < 0.55) {
        this.rainTarget = 0.6 + Math.random() * 0.4;
        this.weatherTimer = 30 + Math.random() * 35;
      } else {
        this.weatherTimer = 40 + Math.random() * 40;
      }
    }
    const rate = 0.12 * dt;
    this.rain += Math.max(-rate, Math.min(rate, this.rainTarget - this.rain));
  }

  forceRain(on) {
    this.rainTarget = on ? 1 : 0;
    this.weatherTimer = 45;
  }

  updateSkyAndLights(focusX) {
    const angle = this.timeOfDay * Math.PI * 2;
    const elevation = -Math.cos(angle);
    const day = smoothstep(-0.12, 0.3, elevation);
    const dusk = Math.exp(-Math.pow(elevation / 0.2, 2));
    this.night = 1 - smoothstep(-0.25, 0.08, elevation);
    const rain = this.rain;

    tmpA.copy(SKY.nightTop).lerp(SKY.dayTop, day).lerp(SKY.duskTop, dusk * 0.6);
    tmpB.copy(SKY.nightHorizon).lerp(SKY.dayHorizon, day).lerp(SKY.duskHorizon, dusk * 0.75);
    tmpA.lerp(SKY.rainTop, rain * 0.7 * (0.3 + day * 0.7));
    tmpB.lerp(SKY.rainHorizon, rain * 0.7 * (0.3 + day * 0.7));
    const u = this.sky.material.uniforms;
    u.topColor.value.copy(tmpA);
    u.horizonColor.value.copy(tmpB);
    u.glow.value = (0.12 + this.night * 0.55) * (0.35 + this.bass * 1.6) * (1 - rain * 0.6);
    u.stars.value = this.night * (1 - rain);
    const sunX = Math.sin(angle) * 0.6;
    u.sunDir.value.set(sunX, elevation, -0.8);
    u.sunColor.value.setRGB(1, 0.85 + day * 0.1, 0.65 + day * 0.25).multiplyScalar((1 - rain) * smoothstep(-0.1, 0.05, elevation));

    this.scene.fog.color.copy(tmpB);
    this.scene.fog.near = 60 - rain * 35;
    this.scene.fog.far = 430 - rain * 220;
    this.mountains.userData.material.color.copy(tmpB).multiplyScalar(0.62).lerp(tmpA, 0.15);

    const lightDir = elevation > 0 ? 1 : -1;
    this.sun.position.set(focusX + sunX * 60 * lightDir, Math.max(Math.abs(elevation), 0.25) * 80, -50 * lightDir + 20);
    this.sun.target.position.set(focusX, 0, -15);
    this.sun.intensity = (0.15 + day * 2.4 + dusk * 0.4) * (1 - rain * 0.6);
    this.sun.color.setRGB(1, 0.8 + day * 0.18, 0.6 + day * 0.35);
    if (day < 0.05) this.sun.color.setRGB(0.55, 0.65, 1);
    this.hemi.intensity = 0.9 + day * 0.5;
    this.hemi.color.copy(HEMI.night).lerp(HEMI.day, day);
    this.hemi.groundColor.copy(HEMI.nightGround).lerp(HEMI.dayGround, day);

    this.roadMaterial.roughness = 0.9 - rain * 0.55;
    this.roadMaterial.metalness = rain * 0.25;

    const beat = this.bass;
    const edgeGlow = 0.35 + this.night * 0.9 + beat * 1.6;
    this.edgeMaterial.color.setRGB(0.3 * edgeGlow, 0.95 * edgeGlow, 1.0 * edgeGlow);
    const lamp = 0.45 + this.night * 2.2;
    this.lampHeadMaterial.color.setRGB(lamp, lamp * 0.85, lamp * 0.55);
  }

  updateRain(dt, speed, camera) {
    const active = this.rain > 0.02;
    this.rainLines.visible = active;
    if (!active) return;
    this.rainMaterial.opacity = Math.min(0.55, this.rain * 0.6);
    const fall = 24 * dt;
    const drift = speed * 0.25 * dt;
    const streak = 0.6 + speed * 0.012;
    const pos = this.rainLines.geometry.attributes.position.array;
    const d = this.rainDrops;
    const ox = camera.position.x;
    const n = this.rainCount;
    for (let i = 0; i < n; i++) {
      const k = i * 3;
      d[k + 1] -= fall;
      d[k + 2] += drift;
      if (d[k + 1] < 0 || d[k + 2] > 14) this.resetDrop(i, false);
      const j = i * 6;
      pos[j] = d[k] + ox;
      pos[j + 1] = d[k + 1];
      pos[j + 2] = d[k + 2];
      pos[j + 3] = d[k] + ox;
      pos[j + 4] = d[k + 1] + streak;
      pos[j + 5] = d[k + 2] - streak * 0.35;
    }
    this.rainLines.geometry.attributes.position.needsUpdate = true;
  }
}
