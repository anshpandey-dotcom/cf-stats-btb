import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const tmpColor = new THREE.Color();

const PALETTE = {
  glass: 0x1a2532,
  trim: 0x16181c,
  tire: 0x111111,
  rim: 0x9aa0a8,
  shadow: 0x050505,
  head: 0xfff6d8,
  tail: 0xff2a2a,
  indicator: 0xffa21a,
};

function paint(geometry, hex) {
  tmpColor.setHex(hex);
  const count = geometry.attributes.position.count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    colors[i * 3] = tmpColor.r;
    colors[i * 3 + 1] = tmpColor.g;
    colors[i * 3 + 2] = tmpColor.b;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}

function box(w, h, d, x, y, z, hex) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(x, y, z);
  return paint(g, hex);
}

function wedge(w, h, d, x, y, z, hex, { topFront = 0, topBack = 0, topInset = 0 } = {}) {
  const g = new THREE.BoxGeometry(w, h, d);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    if (pos.getY(i) > 0) {
      const zv = pos.getZ(i);
      pos.setZ(i, zv < 0 ? zv + topFront : zv - topBack);
      pos.setX(i, pos.getX(i) * (1 - topInset));
    }
  }
  g.computeVertexNormals();
  g.translate(x, y, z);
  return paint(g, hex);
}

function wheel(r, width, x, y, z) {
  const tire = new THREE.CylinderGeometry(r, r, width, 14);
  tire.rotateZ(Math.PI / 2);
  tire.translate(x, y, z);
  paint(tire, PALETTE.tire);
  const hub = new THREE.CylinderGeometry(r * 0.55, r * 0.55, width + 0.02, 10);
  hub.rotateZ(Math.PI / 2);
  hub.translate(x, y, z);
  paint(hub, PALETTE.rim);
  return [tire, hub];
}

function wheels(r, width, track, front, back) {
  const out = [];
  for (const sx of [-1, 1]) {
    for (const z of [front, back]) out.push(...wheel(r, width, sx * track, r, z));
  }
  return out;
}

function lampPair(width, y, z, w, h, hex) {
  return [box(w, h, 0.06, -width, y, z, hex), box(w, h, 0.06, width, y, z, hex)];
}

const BLUEPRINTS = {
  sedan(body, accent) {
    const parts = [
      box(1.9, 0.55, 4.4, 0, 0.62, 0, body),
      wedge(1.62, 0.55, 2.3, 0, 1.16, 0.25, PALETTE.glass, { topFront: 0.45, topBack: 0.3, topInset: 0.06 }),
      wedge(1.64, 0.08, 1.4, 0, 1.47, 0.3, body, { topInset: 0.02 }),
      box(1.96, 0.18, 0.3, 0, 0.42, -2.15, PALETTE.trim),
      box(1.96, 0.18, 0.3, 0, 0.42, 2.15, PALETTE.trim),
      box(0.04, 0.06, 4.0, -0.96, 0.7, 0, accent),
      box(0.04, 0.06, 4.0, 0.96, 0.7, 0, accent),
      ...wheels(0.38, 0.3, 0.86, -1.35, 1.35),
    ];
    const lights = [...lampPair(0.65, 0.68, -2.21, 0.42, 0.14, PALETTE.head), ...lampPair(0.68, 0.7, 2.21, 0.42, 0.14, PALETTE.tail)];
    return { parts, lights, width: 1.95, length: 4.45, height: 1.5 };
  },

  coupe(body, accent) {
    const parts = [
      wedge(1.92, 0.5, 4.5, 0, 0.55, 0, body, { topFront: 0.35, topInset: 0.03 }),
      wedge(1.5, 0.45, 1.9, 0, 1.02, 0.45, PALETTE.glass, { topFront: 0.6, topBack: 0.45, topInset: 0.1 }),
      box(1.7, 0.06, 0.35, 0, 1.12, 2.05, accent),
      box(0.08, 0.32, 0.12, -0.7, 0.92, 2.05, PALETTE.trim),
      box(0.08, 0.32, 0.12, 0.7, 0.92, 2.05, PALETTE.trim),
      box(1.98, 0.14, 0.3, 0, 0.36, -2.2, PALETTE.trim),
      box(0.5, 0.04, 2.0, 0, 0.81, -1.0, accent),
      ...wheels(0.37, 0.32, 0.86, -1.45, 1.4),
    ];
    const lights = [...lampPair(0.62, 0.6, -2.26, 0.5, 0.1, PALETTE.head), box(1.5, 0.08, 0.06, 0, 0.7, 2.26, PALETTE.tail)];
    return { parts, lights, width: 1.98, length: 4.55, height: 1.25 };
  },

  muscle(body, accent) {
    const parts = [
      box(2.04, 0.62, 4.7, 0, 0.66, 0, body),
      wedge(1.66, 0.5, 2.0, 0, 1.2, 0.55, PALETTE.glass, { topFront: 0.5, topBack: 0.2, topInset: 0.05 }),
      box(0.36, 0.02, 4.72, -0.3, 0.98, 0, accent),
      box(0.36, 0.02, 4.72, 0.3, 0.98, 0, accent),
      box(0.7, 0.16, 1.0, 0, 1.04, -1.3, PALETTE.trim),
      box(2.08, 0.22, 0.3, 0, 0.45, -2.3, PALETTE.rim),
      box(2.08, 0.22, 0.3, 0, 0.45, 2.3, PALETTE.rim),
      ...wheels(0.42, 0.38, 0.9, -1.5, 1.5),
    ];
    const lights = [...lampPair(0.72, 0.75, -2.36, 0.3, 0.22, PALETTE.head), ...lampPair(0.7, 0.78, 2.36, 0.5, 0.12, PALETTE.tail)];
    return { parts, lights, width: 2.08, length: 4.75, height: 1.48 };
  },

  hyper(body, accent) {
    const parts = [
      wedge(2.0, 0.42, 4.6, 0, 0.48, 0, body, { topFront: 0.6, topInset: 0.04 }),
      wedge(1.3, 0.38, 2.0, 0, 0.88, 0.2, PALETTE.glass, { topFront: 0.75, topBack: 0.6, topInset: 0.15 }),
      wedge(1.6, 0.25, 1.2, 0, 0.82, 1.6, body, { topFront: 0.4, topInset: 0.1 }),
      box(2.1, 0.05, 0.5, 0, 1.25, 2.05, accent),
      box(0.06, 0.35, 0.3, -0.75, 1.05, 2.05, PALETTE.trim),
      box(0.06, 0.35, 0.3, 0.75, 1.05, 2.05, PALETTE.trim),
      box(0.12, 0.22, 1.2, -1.0, 0.55, 0.6, PALETTE.trim),
      box(0.12, 0.22, 1.2, 1.0, 0.55, 0.6, PALETTE.trim),
      box(2.04, 0.08, 0.5, 0, 0.3, -2.2, accent),
      ...wheels(0.38, 0.36, 0.9, -1.45, 1.45),
    ];
    const lights = [...lampPair(0.68, 0.52, -2.18, 0.45, 0.06, PALETTE.head), box(1.8, 0.06, 0.06, 0, 0.66, 2.31, PALETTE.tail)];
    return { parts, lights, width: 2.06, length: 4.65, height: 1.3 };
  },

  hatch(body) {
    const parts = [
      box(1.8, 0.62, 3.8, 0, 0.66, 0, body),
      wedge(1.62, 0.62, 2.4, 0, 1.28, 0.55, PALETTE.glass, { topFront: 0.5, topBack: 0.05, topInset: 0.05 }),
      box(1.64, 0.08, 1.8, 0, 1.62, 0.65, body),
      box(1.86, 0.18, 0.26, 0, 0.42, -1.88, PALETTE.trim),
      box(1.86, 0.18, 0.26, 0, 0.42, 1.88, PALETTE.trim),
      ...wheels(0.37, 0.28, 0.8, -1.2, 1.2),
    ];
    const lights = [...lampPair(0.62, 0.75, -1.91, 0.36, 0.16, PALETTE.head), ...lampPair(0.7, 0.95, 1.91, 0.22, 0.3, PALETTE.tail)];
    return { parts, lights, width: 1.85, length: 3.85, height: 1.66 };
  },

  suv(body) {
    const parts = [
      box(2.0, 0.85, 4.7, 0, 0.9, 0, body),
      wedge(1.86, 0.7, 3.4, 0, 1.68, 0.4, PALETTE.glass, { topFront: 0.35, topInset: 0.03 }),
      box(1.88, 0.08, 3.0, 0, 2.06, 0.55, body),
      box(1.4, 0.06, 2.4, 0, 2.14, 0.55, PALETTE.trim),
      box(2.06, 0.26, 0.3, 0, 0.55, -2.35, PALETTE.trim),
      box(2.06, 0.26, 0.3, 0, 0.55, 2.35, PALETTE.trim),
      ...wheels(0.46, 0.34, 0.88, -1.55, 1.55),
    ];
    const lights = [...lampPair(0.7, 1.05, -2.36, 0.4, 0.16, PALETTE.head), ...lampPair(0.82, 1.15, 2.36, 0.2, 0.4, PALETTE.tail)];
    return { parts, lights, width: 2.06, length: 4.75, height: 2.18 };
  },

  truck(body) {
    const parts = [
      box(2.3, 2.6, 6.2, 0, 2.15, 1.2, 0xe8e8e2),
      box(2.32, 0.12, 6.22, 0, 1.0, 1.2, body),
      box(2.2, 1.7, 2.0, 0, 1.55, -3.05, body),
      wedge(2.1, 0.7, 1.2, 0, 2.15, -3.35, PALETTE.glass, { topFront: 0.25, topInset: 0.03 }),
      box(2.2, 0.3, 0.2, 0, 0.62, -4.08, PALETTE.rim),
      box(2.0, 0.5, 8.0, 0, 0.62, -0.1, PALETTE.trim),
      ...wheels(0.52, 0.42, 0.92, -3.2, 2.9),
      ...wheel(0.52, 0.42, -0.92, 0.52, 1.6),
      ...wheel(0.52, 0.42, 0.92, 0.52, 1.6),
    ];
    const lights = [...lampPair(0.8, 0.95, -4.12, 0.36, 0.2, PALETTE.head), ...lampPair(0.95, 0.75, 4.32, 0.24, 0.3, PALETTE.tail), box(2.0, 0.08, 0.06, 0, 3.4, 4.31, PALETTE.indicator)];
    return { parts, lights, width: 2.34, length: 8.5, height: 3.45 };
  },
};

export const PLAYER_MODELS = [
  { id: 'sedan', name: 'Cruiser', price: 0, handling: 1.0, nitro: 1.0, top: 1.0 },
  { id: 'coupe', name: 'Stinger', price: 250, handling: 1.15, nitro: 1.05, top: 1.04 },
  { id: 'muscle', name: 'Brute', price: 600, handling: 0.92, nitro: 1.35, top: 1.08 },
  { id: 'hyper', name: 'Phantom', price: 1200, handling: 1.3, nitro: 1.2, top: 1.14 },
];

export const PLAYER_COLORS = [
  { id: 'crimson', name: 'Crimson', hex: 0xd0242b, accent: 0xf2f2f2, price: 0 },
  { id: 'azure', name: 'Azure', hex: 0x1f6fe0, accent: 0xffffff, price: 60 },
  { id: 'lime', name: 'Toxic Lime', hex: 0x86d12a, accent: 0x161616, price: 120 },
  { id: 'sunset', name: 'Sunset', hex: 0xff8a1f, accent: 0x161616, price: 120 },
  { id: 'midnight', name: 'Midnight', hex: 0x24233a, accent: 0xff2fa0, price: 200 },
  { id: 'pearl', name: 'Pearl', hex: 0xeeeeea, accent: 0x1f6fe0, price: 200 },
];

export const TRAFFIC_TYPES = ['sedan', 'hatch', 'suv', 'sedan', 'hatch', 'truck'];
export const TRAFFIC_COLORS = [0x8d99a6, 0x2b3a55, 0xb8b8b8, 0x6b1f1f, 0xe6e1d3, 0x1e4d3a, 0x3d3d44, 0x9c6b2f];

let bodyMaterial;
let lightMaterial;
const geometryCache = new Map();

export function sharedMaterials() {
  if (!bodyMaterial) {
    bodyMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.35 });
    lightMaterial = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  }
  return { bodyMaterial, lightMaterial };
}

function buildGeometry(type, body, accent) {
  const key = `${type}:${body}:${accent}`;
  let entry = geometryCache.get(key);
  if (entry) return entry;
  const bp = BLUEPRINTS[type](body, accent);
  const shadow = box(bp.width + 0.1, 0.02, bp.length - 0.1, 0, 0.03, 0, PALETTE.shadow);
  entry = {
    body: mergeGeometries([shadow, ...bp.parts]),
    lights: mergeGeometries(bp.lights),
    width: bp.width,
    length: bp.length,
    height: bp.height,
  };
  bp.parts.forEach((g) => g.dispose());
  bp.lights.forEach((g) => g.dispose());
  shadow.dispose();
  geometryCache.set(key, entry);
  return entry;
}

export function createCar(type, body, accent = 0x222222, castShadow = false) {
  const { bodyMaterial: bm, lightMaterial: lm } = sharedMaterials();
  const geo = buildGeometry(type, body, accent);
  const group = new THREE.Group();
  const bodyMesh = new THREE.Mesh(geo.body, bm);
  bodyMesh.castShadow = castShadow;
  const lightMesh = new THREE.Mesh(geo.lights, lm);
  group.add(bodyMesh, lightMesh);
  group.userData.size = { width: geo.width, length: geo.length, height: geo.height };
  return group;
}

export function setCarShadows(group, enabled) {
  group.children[0].castShadow = enabled;
}
