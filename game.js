import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { SSAOPass } from 'three/addons/postprocessing/SSAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
/* Ushuaia <-> Alaska, versión PBR. Rutas: Natural Earth (dominio público), simplificadas a ~4 km entre puntos.
   Los assets se cargan desde ./assets con los nombres de la tabla; si falta alguno queda un color de respaldo. */
(function () {
const $ = id => document.getElementById(id);
const MLAT = 110574, MLON = 111320, RAD = Math.PI / 180;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const wrap = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
function hav(lo1, la1, lo2, la2) {
  const a = Math.sin((la2 - la1) * RAD / 2) ** 2 + Math.cos(la1 * RAD) * Math.cos(la2 * RAD) * Math.sin((lo2 - lo1) * RAD / 2) ** 2;
  return 12742000 * Math.asin(Math.sqrt(a));
}
function hash(a, b, c) {
  let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
const money = n => (n < 0 ? '-$' : '$') + Math.abs(Math.round(n)).toLocaleString('es-UY');

/* ---------- constantes de juego ---------- */
const ENDS = { S: { name: 'Ushuaia', lat: -54.8069, lon: -68.3137 }, N: { name: 'Deadhorse', lat: 70.1954, lon: -148.4893 } };
const VEH = {
  auto: { name: 'Auto', vmax: 160, cons: 7.5, tank: 50, acc: 4.2, camp: 0.7, tire: 1, rad: 2.3 },
  moto: { name: 'Moto', vmax: 170, cons: 4.5, tank: 20, acc: 6, camp: 0.8, tire: 1.2, rad: 1.6 },
  camper: { name: 'Camper', vmax: 120, cons: 12, tank: 80, acc: 2.6, camp: 1, tire: 1, rad: 2.6, shower: true }
};
const INCOME = 90, START_MONEY = 600;
const PRICE = { 'Estados Unidos': 1.8, 'Canadá': 1.7, 'Chile': 1.1, 'Argentina': 0.9, 'Uruguay': 1.2, 'Brasil': 1, 'Bolivia': 0.6, 'Perú': 0.7, 'Ecuador': 0.7, 'Colombia': 0.7, 'Panamá': 1, 'Costa Rica': 1.1, 'Nicaragua': 0.6, 'Honduras': 0.6, 'El Salvador': 0.7, 'Guatemala': 0.7, 'México': 0.8, 'Belice': 0.9, 'Venezuela': 0.6, 'Paraguay': 0.7, 'Guyana': 0.8 };
const CLSNAME = ['Autopista', 'Ruta', 'Camino', 'Ferry'];
const ROADW = [12, 9, 7.5];

/* ---------- datos ---------- */
let edges = [], nodeLon, nodeLat, nodeEdges = [], places = [];
const grid = new Map(), pgrid = new Map();
const gkey = (cx, cy) => (cx + 4000) * 8192 + (cy + 2000);
function loadData(d) {
  const q = d.q, nn = d.nodes.length / 2;
  nodeLon = new Float64Array(nn); nodeLat = new Float64Array(nn);
  for (let i = 0; i < nn; i++) { nodeLon[i] = d.nodes[2 * i] / q; nodeLat[i] = d.nodes[2 * i + 1] / q; nodeEdges.push([]); }
  d.edges.forEach((e, id) => {
    const a = e[0], b = e[1], cls = e[2], dl = e[4], n = dl.length / 2 + 2;
    const lon = new Float64Array(n), lat = new Float64Array(n), cum = new Float64Array(n);
    let x = d.nodes[2 * a], y = d.nodes[2 * a + 1];
    lon[0] = x / q; lat[0] = y / q;
    for (let k = 0; k < dl.length / 2; k++) { x += dl[2 * k]; y += dl[2 * k + 1]; lon[k + 1] = x / q; lat[k + 1] = y / q; }
    lon[n - 1] = nodeLon[b]; lat[n - 1] = nodeLat[b];
    let x0 = 999, x1 = -999, y0 = 999, y1 = -999;
    for (let k = 0; k < n; k++) {
      if (k) cum[k] = cum[k - 1] + Math.max(1, hav(lon[k - 1], lat[k - 1], lon[k], lat[k]));
      x0 = Math.min(x0, lon[k]); x1 = Math.max(x1, lon[k]); y0 = Math.min(y0, lat[k]); y1 = Math.max(y1, lat[k]);
    }
    edges.push({ id, a, b, cls, name: d.names[e[3]], lon, lat, cum, len: cum[n - 1], nseg: n - 1, bb: [x0, y0, x1, y1] });
    nodeEdges[a].push(id); if (b !== a) nodeEdges[b].push(id);
    if (cls !== 3) for (let k = 0; k < n - 1; k++) {
      const cx0 = Math.floor(Math.min(lon[k], lon[k + 1]) * 10), cx1 = Math.floor(Math.max(lon[k], lon[k + 1]) * 10);
      const cy0 = Math.floor(Math.min(lat[k], lat[k + 1]) * 10), cy1 = Math.floor(Math.max(lat[k], lat[k + 1]) * 10);
      for (let cx = cx0; cx <= cx1; cx++) for (let cy = cy0; cy <= cy1; cy++) {
        const key = gkey(cx, cy); let arr = grid.get(key); if (!arr) grid.set(key, arr = []); arr.push(id * 512 + k);
      }
    }
  });
  places = d.places.map(p => ({ name: p[0], lat: p[1], lon: p[2], pop: p[3], country: d.countries[p[4]], r: clamp(1000 + Math.sqrt(p[3]) * 220, 1500, 9000) }));
  for (const p of places) {
    const key = gkey(Math.floor(p.lon * 2), Math.floor(p.lat * 2)); let arr = pgrid.get(key); if (!arr) pgrid.set(key, arr = []); arr.push(p);
  }
}
function nearPlaces(lat, lon, ring) {
  const out = [], cx = Math.floor(lon * 2), cy = Math.floor(lat * 2);
  for (let i = -ring; i <= ring; i++) for (let j = -ring; j <= ring; j++) { const a = pgrid.get(gkey(cx + i, cy + j)); if (a) for (const p of a) out.push(p); }
  return out;
}
function nearestPlace(lat, lon, maxRing) {
  for (let ring = 1; ring <= (maxRing || 8); ring *= 2) {
    let best = null, bd = 1e18;
    for (const p of nearPlaces(lat, lon, ring)) { const d = hav(lon, lat, p.lon, p.lat); if (d < bd) { bd = d; best = p; } }
    if (best) return { p: best, d: bd };
  }
  return null;
}
function snapToNetwork(lat, lon) {
  let best = null, bd = 1e18;
  for (let ring = 1; ring <= 6 && !best; ring++) {
    const cx = Math.floor(lon * 10), cy = Math.floor(lat * 10);
    for (let i = -ring; i <= ring; i++) for (let j = -ring; j <= ring; j++) {
      const arr = grid.get(gkey(cx + i, cy + j)); if (!arr) continue;
      for (const v of arr) {
        const e = edges[v >> 9], k = v & 511;
        for (const kk of [k, k + 1]) { const d = hav(lon, lat, e.lon[kk], e.lat[kk]); if (d < bd) { bd = d; best = { e, k: kk }; } }
      }
    }
  }
  return best;
}
/* distancia por ruta hasta la meta (Dijkstra desde la meta) */
let distGoal, nextEdge;
function dijkstra(goalNode) {
  const n = nodeLon.length; distGoal = new Float64Array(n).fill(Infinity); nextEdge = new Int32Array(n).fill(-1);
  const heap = [[0, goalNode]]; distGoal[goalNode] = 0;
  const up = i => { while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const down = i => { for (;;) { let m = i, l = 2 * i + 1, r = l + 1; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } };
  while (heap.length) {
    const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; down(0); }
    const d = top[0], u = top[1]; if (d > distGoal[u]) continue;
    for (const id of nodeEdges[u]) {
      const e = edges[id], w = e.a === u ? e.b : e.a, nd = d + e.len;
      if (nd < distGoal[w]) { distGoal[w] = nd; nextEdge[w] = id; heap.push([nd, w]); up(heap.length - 1); }
    }
  }
}
function nodeNear(lat, lon) {
  let best = 0, bd = 1e18;
  for (let i = 0; i < nodeLon.length; i++) { const d = (nodeLon[i] - lon) ** 2 * 0.3 + (nodeLat[i] - lat) ** 2; if (d < bd) { bd = d; best = i; } }
  return best;
}

/* ---------- biomas ---------- */
const ANDES = [[-56, -68.5], [-50, -73], [-45, -72], [-40, -71.3], [-33, -70], [-27, -68.5], [-20, -68.3], [-15, -71.5], [-10, -76.5], [-5, -79], [0, -78.5], [5, -75.5], [9, -73], [12, -72.5]];
function andesLon(lat) {
  for (let i = 1; i < ANDES.length; i++) if (lat <= ANDES[i][0]) { const a = ANDES[i - 1], b = ANDES[i]; return lerp(a[1], b[1], clamp((lat - a[0]) / (b[0] - a[0]), 0, 1)); }
  return -72.5;
}
function biomeName(lat, lon) {
  if (lat < 12 && lon > -82) {
    if (lat < -54.3) return 'subpolar';
    if (lat < -52) return 'steppeCold';
    const d = lon - andesLon(lat);
    if (Math.abs(d) < 0.9 && lat < 10) return 'andes';
    if (d < 0) return lat < -37 ? 'coldforest' : lat < -31 ? 'mediterranean' : lat < -4 ? 'desertS' : 'jungle';
    if (lat < -38) return 'steppe';
    if (lat < -28) return lon < -65 ? 'scrub' : 'pampa';
    if (lat < -18) return lon < -62 ? 'scrub' : 'savanna';
    return lat < 8 ? 'jungle' : 'savanna';
  }
  if (lat < 18.5) return 'jungle';
  if (lat < 32) return lon < -97.5 ? (lat > 23 ? 'desert' : 'scrub') : 'savanna';
  if (lat < 49) {
    if (lon < -120) return lat > 40 ? 'coldforest' : 'mediterranean';
    if (lon < -104) return (lat < 37 && lon < -108) ? 'desert' : 'rockies';
    return lon < -96 ? 'prairie' : 'forest';
  }
  if (lat < 60) return lon < -113 ? 'rockies' : (lon < -98 && lat < 54) ? 'prairie' : 'boreal';
  if (lat < 67.5) return 'boreal';
  return lat < 68.7 ? 'alaskaMtn' : 'tundra';
}
const BIOME = {
  subpolar: { t: 'forest', g: 0x5d7046, props: [['conifer', 6], ['broadleaf', 4], ['rock', 1]], mtn: 0.8, snow: 1 },
  steppeCold: { t: 'steppe', g: 0x8a8454, props: [['shrub', 5], ['rock', 0.7]], mtn: 0 },
  steppe: { t: 'steppe', g: 0x9a8d5a, props: [['shrub', 5], ['rock', 1]], mtn: 0.05 },
  andes: { t: 'gravel', g: 0x8b7a5e, props: [['rock', 3], ['shrub', 2]], mtn: 1, snow: 1 },
  coldforest: { t: 'forest', g: 0x4f7a3a, props: [['conifer', 9], ['broadleaf', 6]], mtn: 0.4, snow: 1 },
  mediterranean: { t: 'steppe', g: 0x9a9455, props: [['shrub', 3], ['broadleaf', 2]], mtn: 0.3 },
  desertS: { t: 'sand', g: 0xc9a877, props: [['rock', 2.2]], mtn: 0.35 },
  desert: { t: 'sand', g: 0xcaa574, props: [['cactus', 1.6], ['rock', 1.5], ['shrub', 1]], mtn: 0.3 },
  jungle: { t: 'jungle', g: 0x2f6b2c, props: [['broadleaf', 8], ['palm', 4]], mtn: 0.15 },
  pampa: { t: 'grass', g: 0x6f9a3f, props: [['broadleaf', 1.2], ['shrub', 0.5]], mtn: 0 },
  scrub: { t: 'steppe', g: 0x8f8a4e, props: [['shrub', 5], ['broadleaf', 1], ['cactus', 0.4]], mtn: 0.08 },
  savanna: { t: 'grass', g: 0x7f9440, props: [['broadleaf', 2], ['palm', 0.8], ['shrub', 2]], mtn: 0.05 },
  rockies: { t: 'grass', g: 0x6f7f4a, props: [['conifer', 5], ['rock', 1]], mtn: 0.8, snow: 1 },
  prairie: { t: 'steppe', g: 0x9aa64e, props: [['shrub', 0.6], ['broadleaf', 0.3]], mtn: 0 },
  forest: { t: 'forest', g: 0x4c8038, props: [['broadleaf', 7], ['conifer', 2]], mtn: 0.05 },
  boreal: { t: 'forest', g: 0x48693a, props: [['conifer', 9]], mtn: 0.2, snow: 1 },
  alaskaMtn: { t: 'gravel', g: 0x6d7458, props: [['rock', 2], ['conifer', 1]], mtn: 1, snow: 1 },
  tundra: { t: 'tundra', g: 0x8d9070, props: [['shrub', 1.5], ['rock', 0.5]], mtn: 0 }
};

/* ---------- three (PBR) ---------- */
const canvas = $('c');
const isMobile = matchMedia('(pointer:coarse)').matches || innerWidth < 700;
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); }
catch (e) { $('loadTxt').textContent = 'Este navegador no pudo iniciar los gráficos 3D (WebGL). Probá con otro navegador o dispositivo.'; throw e; }
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const maxAniso = renderer.capabilities.getMaxAnisotropy();
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xb7c9d8, 500, 6800);
scene.background = new THREE.Color(0x8ec5ff);
const camera = new THREE.PerspectiveCamera(58, 1, 0.8, 9000);
const hemi = new THREE.HemisphereLight(0xffffff, 0x556644, 1.2); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffffff, 3); sun.castShadow = true;
sun.shadow.mapSize.set(isMobile ? 1024 : 2048, isMobile ? 1024 : 2048);
Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 1, far: 420 });
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.6;
scene.add(sun); scene.add(sun.target);

/* carga de assets con respaldo: si el archivo no existe, queda el color base */
const ASSETS = 'assets/';
const texLoader = new THREE.TextureLoader();
function loadTex(file, { srgb = false, repeat = null, onLoad = null } = {}) {
  const t = texLoader.load(ASSETS + file, tx => { tx.userData.ok = true; if (onLoad) onLoad(tx); }, undefined, () => { t.userData.missing = true; });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; if (repeat) t.repeat.set(repeat[0], repeat[1]);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = Math.min(8, maxAniso);
  return t;
}
/* material PBR a partir de <nombre>_albedo.jpg, _normal.png, _roughness.jpg */
function pbrSet(name, fallback, { repeat = null, roughness = 0.9, extra = {} } = {}) {
  const mat = new THREE.MeshStandardMaterial(Object.assign({ color: fallback, roughness, metalness: 0 }, extra));
  const set = { name, mat, tex: [], loaded: false, fallback };
  set.tex.push(loadTex(name + '_albedo.jpg', { srgb: true, repeat, onLoad: t => { for (const m of set.mats) { m.map = t; m.color.set(0xffffff); m.needsUpdate = true; } set.loaded = true; } }));
  set.tex.push(loadTex(name + '_normal.png', { repeat, onLoad: t => { for (const m of set.mats) { m.normalMap = t; m.needsUpdate = true; } } }));
  set.tex.push(loadTex(name + '_roughness.jpg', { repeat, onLoad: t => { for (const m of set.mats) { m.roughnessMap = t; m.roughness = 1; m.needsUpdate = true; } } }));
  set.mats = [mat];
  return set;
}

/* rutas: asfalto con líneas pintadas encima del albedo (o lienzo de respaldo) */
function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = Math.min(8, maxAniso); return t; }
function paintLines(g, w, h) { g.fillStyle = '#e9e9e2'; g.fillRect(w * 0.045, 0, w * 0.03, h); g.fillRect(w * 0.925, 0, w * 0.03, h); g.fillStyle = '#f0b90b'; g.fillRect(w / 2 - w * 0.02, 0, w * 0.04, h * 0.55); }
const roadMat = [0, 1, 2].map(c => new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: c === 2 ? 0.95 : 0.82, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
roadMat[0].map = roadMat[1].map = canvasTex(256, 512, (g, w, h) => { g.fillStyle = '#4b4d52'; g.fillRect(0, 0, w, h); paintLines(g, w, h); });
roadMat[2].color.set(0x9a8566);
loadTex('asphalt_albedo.jpg', { srgb: true, onLoad: t => {
  const tx = canvasTex(512, 1024, (g, w, h) => { g.drawImage(t.image, 0, 0, w, h / 2); g.drawImage(t.image, 0, h / 2, w, h / 2); g.globalAlpha = 0.92; paintLines(g, w, h); });
  roadMat[0].map = roadMat[1].map = tx; roadMat[0].needsUpdate = roadMat[1].needsUpdate = true;
} });
loadTex('asphalt_normal.png', { repeat: [1, 2], onLoad: t => { for (const m of [roadMat[0], roadMat[1]]) { m.normalMap = t; m.needsUpdate = true; } } });
loadTex('gravel_albedo.jpg', { srgb: true, onLoad: t => { roadMat[2].map = t; roadMat[2].color.set(0xffffff); roadMat[2].needsUpdate = true; } });
loadTex('gravel_normal.png', { onLoad: t => { roadMat[2].normalMap = t; roadMat[2].needsUpdate = true; } });

/* geometría fusionada con color por vértice (respaldo de bajo polígono) */
function part(geo, color, x, y, z, sx, sy, sz) {
  geo = geo.index ? geo.toNonIndexed() : geo;
  if (sx !== undefined) geo.scale(sx, sy, sz);
  geo.translate(x || 0, y || 0, z || 0);
  const n = geo.attributes.position.count, col = new Float32Array(n * 3), c = new THREE.Color(color);
  for (let i = 0; i < n; i++) { col[3 * i] = c.r; col[3 * i + 1] = c.g; col[3 * i + 2] = c.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}
function merge(list) {
  const out = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'uv', 'color']) {
    const size = name === 'uv' ? 2 : 3; let n = 0; for (const g of list) n += g.attributes.position.count * size;
    const arr = new Float32Array(n); let o = 0;
    for (const g of list) { if (g.attributes[name]) arr.set(g.attributes[name].array, o); o += g.attributes.position.count * size; }
    out.setAttribute(name, new THREE.BufferAttribute(arr, size));
  }
  return out;
}
/* sombreado pintado: más oscuro abajo, más claro arriba */
function shade(g, top) { const c = g.attributes.color, p = g.attributes.position; for (let i = 0; i < c.count; i++) { const k = 0.62 + 0.5 * clamp(p.getY(i) / top, 0, 1); c.setXYZ(i, c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k); } return g; }
const vcMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 });
const B = THREE.BoxGeometry, Cy = THREE.CylinderGeometry, Co = THREE.ConeGeometry, Ico = THREE.IcosahedronGeometry;
/* montaña: cono con relieve irregular */
function craggy(seed) {
  const g = new Co(1, 1, 18, 7); const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) + 0.5; if (y > 0.98) continue;
    const a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 + 0.22 * Math.sin(a * 3 + seed * 2 + y * 5) + 0.14 * Math.sin(a * 7 + seed * 5 - y * 9) + 0.08 * Math.sin(a * 13 + y * 17);
    p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); p.setY(i, p.getY(i) - 0.05 * y * (1 - y) * Math.sin(a * 5 + seed));
  }
  g.computeVertexNormals(); return g;
}
/* edificio: caras laterales con la fachada completa, techo liso */
function buildingGeo() {
  const g = new B(1, 1, 1).toNonIndexed(); g.translate(0, 0.5, 0);
  const nrm = g.attributes.normal, uv = g.attributes.uv;
  for (let i = 0; i < nrm.count; i++) if (Math.abs(nrm.getY(i)) > 0.5) uv.setXY(i, 0.012, 0.012);
  return g;
}
const facadeSet = pbrSet('facade', 0xd9cfc0, { extra: { metalness: 0.05 } });
const BCOL = [0xffffff, 0xe9d9bd, 0xd5dde2, 0xf1e3c8, 0xe2b79a, 0xcfdac6];
const GEO = {
  conifer: shade(merge([part(new Cy(0.22, 0.32, 1.6, 6), 0x6b4a2f, 0, 0.8, 0), part(new Co(2.1, 3.4, 8), 0x2f6b3c, 0, 2.9, 0), part(new Co(1.7, 3.0, 8), 0x3a7d45, 0, 4.6, 0), part(new Co(1.25, 2.6, 8), 0x4a9150, 0, 6.2, 0), part(new Co(0.75, 2.0, 8), 0x5ea85c, 0, 7.6, 0)]), 8.6),
  broadleaf: shade(merge([part(new Cy(0.26, 0.4, 2.8, 6), 0x70533a, 0, 1.4, 0), part(new Ico(2.2, 1), 0x5a9e3a, 0, 4.1, 0), part(new Ico(1.7, 1), 0x79b743, -1.5, 4.9, 0.6), part(new Ico(1.6, 1), 0x6cad3f, 1.4, 4.7, -0.7), part(new Ico(1.5, 1), 0x9ccc52, 0.2, 5.9, 0.2)]), 7.4),
  palm: shade(merge([part(new Cy(0.16, 0.26, 6.2, 6), 0x8a7250, 0, 3.1, 0), part(new Ico(2.5, 1), 0x4f9e44, 0, 6.5, 0, 1, 0.28, 1), part(new Ico(1.4, 1), 0x6cb850, 0, 6.9, 0, 1, 0.4, 1)]), 7.2),
  cactus: merge([part(new Cy(0.36, 0.4, 3.4, 6), 0x4e7f47, 0, 1.7, 0), part(new B(1.5, 0.3, 0.3), 0x4e7f47, 0, 1.8, 0), part(new B(0.3, 1, 0.3), 0x4e7f47, 0.7, 2.3, 0), part(new B(0.3, 0.8, 0.3), 0x4e7f47, -0.7, 2.2, 0)]),
  shrub: shade(merge([part(new Ico(0.9, 1), 0x8a9a4c, 0, 0.4, 0, 1, 0.6, 1), part(new Ico(0.6, 1), 0xa3b25a, 0.5, 0.5, 0.2, 1, 0.7, 1)]), 1.1),
  rock: merge([part(new THREE.DodecahedronGeometry(0.9, 0), 0x86827a, 0, 0.35, 0, 1, 0.7, 1)]),
  station: merge([part(new B(14, 4, 8), 0xe8dcc0, 0, 2, 0), part(new B(14.6, 0.5, 8.6), 0xc0392b, 0, 4.2, 0), part(new B(11, 0.4, 9), 0xc0392b, 0, 5, -11), part(new B(0.4, 5, 0.4), 0xdddddd, -5, 2.5, -14), part(new B(0.4, 5, 0.4), 0xdddddd, 5, 2.5, -14), part(new B(0.5, 9, 0.5), 0xdddddd, 10, 4.5, -12), part(new B(3.4, 2, 0.5), 0xffc93c, 10, 9, -12)])
};
BCOL.forEach((c, i) => { GEO['b' + i] = buildingGeo(); });
const CAP = { conifer: 3200, broadleaf: 3200, palm: 900, cactus: 500, shrub: 2600, rock: 1300, b0: 500, b1: 500, b2: 500, b3: 500, b4: 500, b5: 500, station: 6 };
const inst = {};
for (const k in CAP) {
  let mat = vcMat;
  if (k[0] === 'b' && k.length === 2) { mat = facadeSet.mat.clone(); mat.userData.tint = BCOL[+k[1]]; facadeSet.mats.push(mat); }
  const mesh = new THREE.InstancedMesh(GEO[k], mat, CAP[k]);
  mesh.frustumCulled = false; mesh.count = 0; mesh.renderOrder = 2; mesh.castShadow = true; mesh.receiveShadow = true; scene.add(mesh); inst[k] = { mesh, n: 0, cap: CAP[k] };
}
// tinte por edificio una vez que carga la fachada
facadeSet.tex[0].userData.tintHook = true;
const _facadeDone = setInterval(() => { if (facadeSet.loaded || facadeSet.tex[0].userData.missing) { clearInterval(_facadeDone); for (const m of facadeSet.mats) if (m.userData.tint) m.color.setHex(facadeSet.loaded ? m.userData.tint : [0xd9cfc0, 0xc9b79c, 0xb9c4cc, 0xe6e1d6, 0xc98f6b, 0xa9b6a2][BCOL.indexOf(m.userData.tint)]); } }, 300);
for (const m of facadeSet.mats) if (m.userData.tint) m.color.setHex([0xd9cfc0, 0xc9b79c, 0xb9c4cc, 0xe6e1d6, 0xc98f6b, 0xa9b6a2][BCOL.indexOf(m.userData.tint)]);

const M4 = new THREE.Matrix4(), QQ = new THREE.Quaternion(), V1 = new THREE.Vector3(), SC = new THREE.Vector3(), YAX = new THREE.Vector3(0, 1, 0);
const TREES = { conifer: 1, broadleaf: 1, palm: 1, cactus: 1, shrub: 1 };
function put(type, x, z, rot, sx, sy, sz, y) {
  const m = inst[type]; if (m.n >= m.cap) return;
  if (y === undefined) { y = terrainH(x, z, 8); if (y < TI.water + 0.4 || (TREES[type] && TI.snow > -0.5)) return; if (type[0] === 'b') y -= 0.8; }
  QQ.setFromAxisAngle(YAX, rot); M4.compose(V1.set(x, y, z), QQ, SC.set(sx, sy, sz)); m.mesh.setMatrixAt(m.n, M4);
  m.n++;
}

/* vehículos: materiales físicos; si existe assets/models/<tipo>.glb se usa ese modelo */
const VM = {
  glass: new THREE.MeshPhysicalMaterial({ color: 0x0c1519, metalness: 0.9, roughness: 0.06 }),
  tire: new THREE.MeshStandardMaterial({ color: 0x101113, roughness: 0.95 }),
  rim: new THREE.MeshStandardMaterial({ color: 0xc9ccd0, metalness: 1, roughness: 0.25 }),
  white: new THREE.MeshPhysicalMaterial({ color: 0xf1efe6, metalness: 0.2, roughness: 0.4, clearcoat: 0.8, clearcoatRoughness: 0.15 }),
  bag: new THREE.MeshStandardMaterial({ color: 0x4a3622, roughness: 0.9 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x1b1d21, roughness: 0.6, metalness: 0.4 }),
  cloth: new THREE.MeshStandardMaterial({ color: 0x2d3d57, roughness: 0.9 }),
  seat: new THREE.MeshStandardMaterial({ color: 0x2a2623, roughness: 0.8 }),
  jacket: new THREE.MeshStandardMaterial({ color: 0x6f7f4c, roughness: 0.9 }),
  pack: new THREE.MeshStandardMaterial({ color: 0xe0801f, roughness: 0.85 }),
  pack2: new THREE.MeshStandardMaterial({ color: 0x2f6b4a, roughness: 0.85 }),
  roll: new THREE.MeshStandardMaterial({ color: 0x3f7d4f, roughness: 0.9 }),
  head: new THREE.MeshStandardMaterial({ color: 0xfff4d6, emissive: 0xfff0c0, emissiveIntensity: 2.5 }),
  tail: new THREE.MeshStandardMaterial({ color: 0x550808, emissive: 0xff1a0a, emissiveIntensity: 2.2 })
};
const paintCache = {};
const paint = c => paintCache[c] || (paintCache[c] = new THREE.MeshPhysicalMaterial({ color: c, metalness: 0.2, roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.08 }));
const wheelGeo = new Cy(1, 1, 0.3, 18).rotateZ(Math.PI / 2), rimGeo = new Cy(0.55, 0.55, 0.32, 12).rotateZ(Math.PI / 2), boxGeo = new B(1, 1, 1), headGeo = new THREE.SphereGeometry(0.2, 12, 10);
/* vehículos con formas redondeadas: perfiles extruidos, cápsulas y toros. Las geometrías se comparten entre vehículos */
const GC = new Map();
const geoOf = (key, make) => { let g = GC.get(key); if (!g) GC.set(key, g = make()); return g; };
/* perfil lateral (x hacia adelante, y arriba) extruido a lo ancho, con cantos redondeados */
function profGeo(key, pts, width, bevel) {
  return geoOf(key, () => {
    const sh = new THREE.Shape(); pts.forEach((p, i) => i ? sh.lineTo(p[0], p[1]) : sh.moveTo(p[0], p[1])); sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth: width - 2 * bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 6 });
    g.translate(0, 0, -(width - 2 * bevel) / 2); g.rotateY(Math.PI / 2); return g;
  });
}
/* caja de cantos redondeados (ancho x, alto y, largo z) */
function rboxGeo(w, h, d, r) {
  return geoOf(`rb${w},${h},${d},${r}`, () => {
    const sh = new THREE.Shape(), x = w / 2 - r, y = h / 2 - r;
    sh.moveTo(-x, -h / 2 + r); sh.lineTo(x, -h / 2 + r); sh.lineTo(x, y); sh.lineTo(-x, y); sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth: d - 2 * r, bevelEnabled: true, bevelThickness: r, bevelSize: r, bevelSegments: 3 });
    g.translate(0, 0, -(d - 2 * r) / 2); return g;
  });
}
function vehicleMesh(type, color) {
  const g = new THREE.Group(), P = paint(color);
  const add = (geo, mat, x, y, z, shadow) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = shadow !== false; g.add(m); return m; };
  const rbox = (w, h, d, r, x, y, z, mat) => add(rboxGeo(w, h, d, r), mat, x, y, z);
  const cap = (r, len, x, y, z, mat) => add(geoOf(`cp${r},${len}`, () => new THREE.CapsuleGeometry(r, len, 4, 10)), mat, x, y, z);
  const wheel = (x, z, r, wd) => {
    const t = add(geoOf(`ty${r},${wd}`, () => new THREE.TorusGeometry(r - wd / 2, wd / 2, 10, 22).rotateY(Math.PI / 2)), VM.tire, x, r, z);
    add(geoOf(`rm${r},${wd}`, () => new Cy(r - wd + 0.015, r - wd + 0.015, wd * 0.4, 16).rotateZ(Math.PI / 2)), VM.rim, x, r, z, false); return t;
  };
  const lamp = (w, h, x, y, z, mat) => rbox(w, h, 0.08, 0.03, x, y, z, mat);
  if (type === 'moto') {
    const J = VM.jacket, K = VM.dark;
    wheel(0, -0.82, 0.37, 0.16); wheel(0, 0.74, 0.36, 0.18);
    // cuadro, motor, tanque, asiento, horquilla, guardabarros, escape
    rbox(0.3, 0.34, 0.6, 0.08, 0, 0.55, -0.05, K);
    add(geoOf('tank', () => new THREE.SphereGeometry(0.24, 16, 12).scale(0.8, 0.62, 1.25)), P, 0, 0.93, -0.2);
    rbox(0.3, 0.12, 0.74, 0.05, 0, 0.9, 0.42, VM.seat);
    for (const s of [-1, 1]) { const f = cap(0.035, 0.74, s * 0.11, 0.72, -0.7, VM.rim); f.rotation.x = 0.4; }
    add(geoOf('fend', () => new THREE.TorusGeometry(0.42, 0.045, 8, 14, 1.9).rotateY(Math.PI / 2).rotateX(-0.2)), P, 0, 0.37, -0.82).scale.set(2.2, 1, 1);
    add(geoOf('fend', () => null), P, 0, 0.36, 0.74).scale.set(2.4, 1, 1);
    const ex = cap(0.055, 0.62, 0.19, 0.5, 0.5, VM.rim); ex.rotation.x = Math.PI / 2 - 0.18;
    const hb = cap(0.022, 0.68, 0, 1.14, -0.52, K); hb.rotation.z = Math.PI / 2;
    add(geoOf('hl', () => new THREE.SphereGeometry(0.1, 12, 10)), VM.head, 0, 1.0, -0.76, false);
    const ws = rbox(0.34, 0.3, 0.04, 0.015, 0, 1.24, -0.68, VM.glass); ws.rotation.x = -0.4;
    lamp(0.14, 0.07, 0, 0.9, 0.82, VM.tail);
    // piloto
    const hips = cap(0.15, 0.1, 0, 1.03, 0.3, VM.cloth); hips.rotation.z = Math.PI / 2;
    for (const s of [-1, 1]) {
      const th = cap(0.075, 0.36, s * 0.17, 0.98, 0.07, VM.cloth); th.rotation.x = Math.PI / 2 - 0.1;
      const sh = cap(0.06, 0.34, s * 0.2, 0.72, -0.12, VM.cloth); sh.rotation.x = 0.15;
      rbox(0.11, 0.1, 0.26, 0.04, s * 0.2, 0.47, -0.15, K);
      const ua = cap(0.055, 0.26, s * 0.25, 1.5, 0.02, J); ua.rotation.x = 0.9;
      const fa = cap(0.05, 0.26, s * 0.27, 1.28, -0.32, J); fa.rotation.x = 1.25;
    }
    const torso = cap(0.17, 0.36, 0, 1.38, 0.2, J); torso.rotation.x = -0.28;
    add(geoOf('helm', () => new THREE.SphereGeometry(0.165, 16, 14)), VM.white, 0, 1.84, 0.03);
    add(geoOf('visor', () => new THREE.SphereGeometry(0.168, 14, 10, 0, Math.PI * 2, 1.0, 0.75).rotateX(-Math.PI / 2)), VM.glass, 0, 1.84, 0.03, false);
    // mochila, bolsa de dormir, alforjas
    const bp = rbox(0.42, 0.6, 0.3, 0.1, 0, 1.45, 0.5, VM.pack); bp.rotation.x = -0.2;
    const pk = rbox(0.3, 0.3, 0.12, 0.05, 0, 1.36, 0.68, VM.pack2); pk.rotation.x = -0.2;
    const roll = cap(0.1, 0.36, 0, 1.83, 0.56, VM.roll); roll.rotation.z = Math.PI / 2;
    rbox(0.42, 0.26, 0.4, 0.08, 0, 1.0, 0.86, VM.bag);
    for (const s of [-1, 1]) rbox(0.17, 0.32, 0.44, 0.06, s * 0.29, 0.72, 0.64, K);
  } else if (type === 'camper') {
    add(profGeo('van', [[-2.6, 0.42], [-2.68, 0.62], [-2.68, 2.22], [-2.5, 2.38], [1.15, 2.38], [1.7, 2.22], [2.28, 1.46], [2.6, 1.32], [2.72, 0.95], [2.72, 0.5], [2.58, 0.4]], 2.06, 0.1), VM.white, 0, 0, 0);
    add(profGeo('vanStripe', [[-2.69, 1.0], [-2.69, 1.24], [2.66, 1.24], [2.73, 1.0]], 2.09, 0.03), P, 0, 0, 0, false);
    add(profGeo('vanGlass', [[1.2, 1.5], [1.2, 2.26], [1.66, 2.2], [2.22, 1.5]], 2.09, 0.03), VM.glass, 0, 0, 0, false);
    rbox(1.8, 0.86, 0.03, 0.012, 0, 1.9, -2.07, VM.glass).rotation.x = 0.652;
    for (const s of [-1, 1]) { rbox(0.03, 0.5, 1.5, 0.012, s * 1.035, 1.85, 1.2, VM.glass); wheel(s * 0.92, -1.75, 0.42, 0.24); wheel(s * 0.92, 1.7, 0.42, 0.24); lamp(0.34, 0.18, s * 0.72, 1.0, -2.81, VM.head); lamp(0.2, 0.34, s * 0.86, 1.25, 2.77, VM.tail); rbox(0.12, 0.16, 0.08, 0.03, s * 1.12, 1.62, -1.75, VM.white); }
    rbox(1.7, 0.36, 2.6, 0.12, 0, 2.5, 0.7, VM.white); rbox(1.9, 0.14, 0.16, 0.05, 0, 0.5, -2.8, VM.dark); rbox(1.9, 0.14, 0.16, 0.05, 0, 0.5, 2.76, VM.dark); rbox(1.3, 0.5, 0.03, 0.012, 0, 1.8, 2.785, VM.glass);
  } else if (type === 'truck') {
    add(profGeo('cab', [[-0.95, 0.5], [-0.95, 2.75], [-0.75, 2.9], [0.45, 2.9], [0.75, 2.7], [0.98, 1.85], [1.0, 0.55], [0.9, 0.45]], 2.3, 0.1), P, 0, 0, -3.3);
    add(profGeo('cabGlass', [[0.5, 2.0], [0.5, 2.74], [0.78, 2.66], [1.0, 1.9]], 2.33, 0.02), VM.glass, 0, 0, -3.3, false);
    rbox(2.4, 2.7, 6.6, 0.12, 0, 2.2, 1.2, VM.white); rbox(2.2, 0.3, 7.6, 0.08, 0, 0.75, 0.6, VM.dark);
    for (const s of [-1, 1]) { wheel(s * 1.02, -3.3, 0.5, 0.3); wheel(s * 1.02, 2.2, 0.5, 0.3); wheel(s * 1.02, 3.4, 0.5, 0.3); lamp(0.32, 0.18, s * 0.8, 0.95, -4.41, VM.head); lamp(0.26, 0.24, s * 0.95, 1.0, 4.51, VM.tail); }
    rbox(2.0, 0.78, 0.03, 0.012, 0, 2.27, -4.29, VM.glass).rotation.x = 0.26;
  } else {
    add(profGeo('car', [[-1.98, 0.3], [-2.08, 0.48], [-2.06, 0.88], [-1.92, 1.02], [-1.46, 1.42], [-0.3, 1.47], [0.36, 1.43], [1.06, 0.99], [1.86, 0.87], [2.07, 0.72], [2.09, 0.46], [1.96, 0.3]], 1.78, 0.06), P, 0, 0, 0);
    rbox(1.46, 0.5, 0.03, 0.012, 0, 1.275, 1.735, VM.glass).rotation.x = -0.855; rbox(1.5, 0.76, 0.03, 0.012, 0, 1.275, -0.745, VM.glass).rotation.x = 1.009;
    add(profGeo('carGlass', [[-1.86, 1.03], [-1.45, 1.4], [-0.3, 1.445], [0.34, 1.405], [0.99, 1.0]], 1.8, 0.05), VM.glass, 0, 0, 0, false);
    for (const x of [-0.42, -1.5]) rbox(1.82, 0.42, 0.09, 0.03, 0, 1.22, -x - 0.2, P);
    rbox(1.7, 0.16, 0.14, 0.05, 0, 0.42, -2.1, VM.dark); rbox(1.7, 0.16, 0.14, 0.05, 0, 0.42, 2.09, VM.dark); rbox(0.9, 0.12, 0.06, 0.02, 0, 0.64, -2.15, VM.dark);
    for (const s of [-1, 1]) { wheel(s * 0.8, -1.32, 0.34, 0.22); wheel(s * 0.8, 1.3, 0.34, 0.22); lamp(0.42, 0.15, s * 0.6, 0.78, -2.12, VM.head); lamp(0.3, 0.16, s * 0.64, 0.86, 2.11, VM.tail); rbox(0.1, 0.1, 0.16, 0.03, s * 0.98, 1.06, -0.75, P); }
    if (color === 0xc21f1a) { for (const z of [-0.35, 0.75]) rbox(1.5, 0.05, 0.06, 0.02, 0, 1.56, z, VM.dark); rbox(1.05, 0.3, 0.95, 0.1, 0, 1.74, 0.2, VM.bag); }
  }
  return g;
}
const gltfCache = {};
function tryModel(type, group) { // modelos opcionales generados a partir de assets/refs
  const apply = scene_ => { while (group.children.length) group.remove(group.children[0]); const m = scene_.clone(true); m.traverse(o => { if (o.isMesh) o.castShadow = true; }); group.add(m); group.add(headlight); group.add(headlight.target); };
  if (gltfCache[type]) return apply(gltfCache[type]);
  if (gltfCache[type] === null) return;
  gltfCache[type] = null;
  new GLTFLoader().load(ASSETS + 'models/' + type + '.glb', gl => { gltfCache[type] = gl.scene; if (car === group) apply(gl.scene); }, undefined, () => {});
}
let car = null;
const headlight = new THREE.SpotLight(0xfff1cc, 0, 170, 0.5, 0.6, 1.4);

/* posprocesado: SSAO + bloom + ACES/sRGB + SMAA */
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const ssaoPass = new SSAOPass(scene, camera, innerWidth, innerHeight, 16);
ssaoPass.kernelRadius = 1.4; ssaoPass.minDistance = 0.0006; ssaoPass.maxDistance = 0.012;
{ // los planos con transparencia no deben entrar en el pase de normales del SSAO
  const orig = ssaoPass.renderOverride.bind(ssaoPass);
  ssaoPass.renderOverride = (...a) => { grassMesh.visible = flowerMesh.visible = water.visible = false; orig(...a); grassMesh.visible = flowerMesh.visible = water.visible = true; };
}
composer.addPass(ssaoPass);
const bloomPass = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.22, 0.6, 1.0);
composer.addPass(bloomPass);
composer.addPass(new OutputPass());
const smaaPass = new SMAAPass(innerWidth, innerHeight); composer.addPass(smaaPass);
const QUAL = { mode: 'auto', pr: Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2), level: isMobile ? 1 : 2, acc: 0, n: 0 };
try { QUAL.mode = localStorage.getItem('ua_quality') || 'auto'; } catch (e) {}
function applyQuality() {
  const lvl = QUAL.mode === 'alta' ? 2 : QUAL.mode === 'baja' ? 0 : QUAL.level;
  ssaoPass.enabled = lvl >= 2; bloomPass.enabled = lvl >= 1; smaaPass.enabled = lvl >= 1;
  renderer.shadowMap.enabled = true; sun.castShadow = lvl >= 1;
  const pr = lvl === 0 ? Math.min(QUAL.pr, 1) : QUAL.pr;
  renderer.setPixelRatio(pr); composer.setPixelRatio(pr);
  renderer.setSize(innerWidth, innerHeight, false); composer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
}
function governor(dt) { // mantiene el FPS: baja efectos si el cuadro tarda demasiado
  if (QUAL.mode !== 'auto') return; QUAL.acc += dt; QUAL.n++;
  if (QUAL.acc < 3) return; const ms = QUAL.acc / QUAL.n * 1000; QUAL.acc = 0; QUAL.n = 0;
  if (ms > 30) { if (QUAL.level > 0) QUAL.level--; else if (QUAL.pr > 0.75) QUAL.pr = Math.max(0.75, QUAL.pr * 0.85); else return; applyQuality(); }
}
addEventListener('resize', applyQuality); applyQuality();

/* ---------- proyección local ---------- */
let lat0 = 0, lon0 = 0, kx = MLON, WK = 1, MLATK = MLAT; /* WK: escala del viaje (1 m de juego = WK m reales) */
function setOrigin(lat, lon) { lat0 = lat; lon0 = lon; kx = Math.cos(lat * RAD) * MLON / WK; MLATK = MLAT / WK; setNoiseFrame(); }
const LX = lon => (lon - lon0) * kx, LZ = lat => -(lat - lat0) * MLATK;

/* ---------- estado ---------- */
let S = null, running = false, paused = true;
let px = 0, pz = 0, v = 0, heading = 0, steer = 0;
let nav = null, country = '', cityNow = null, placeNear = null;
const pilot = { on: false, target: 0, choice: {} };
const input = { l: 0, r: 0, g: 0, b: 0 };
const curLat = () => lat0 - pz / MLATK, curLon = () => lon0 + px / kx;

/* ---------- terreno con relieve ---------- */
/* ruido 3D (Perlin) evaluado sobre la esfera: el relieve es el mismo sin importar el origen local */
const PERM = new Uint8Array(512);
{ let s = 1337; const p = new Uint8Array(256); for (let i = 0; i < 256; i++) p[i] = i;
  for (let i = 255; i > 0; i--) { s = (Math.imul(s, 1664525) + 1013904223) | 0; const j = (s >>> 8) % (i + 1), t = p[i]; p[i] = p[j]; p[j] = t; }
  for (let i = 0; i < 512; i++) PERM[i] = p[i & 255]; }
function grad3(h, x, y, z) { h &= 15; const u = h < 8 ? x : y, v = h < 4 ? y : (h === 12 || h === 14 ? x : z); return ((h & 1) ? -u : u) + ((h & 2) ? -v : v); }
function n3(x, y, z) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z); x -= X; y -= Y; z -= Z;
  const xi = X & 255, yi = Y & 255, zi = Z & 255;
  const u = x * x * x * (x * (x * 6 - 15) + 10), v = y * y * y * (y * (y * 6 - 15) + 10), w = z * z * z * (z * (z * 6 - 15) + 10);
  const A = PERM[xi] + yi, AA = PERM[A] + zi, AB = PERM[A + 1] + zi, B_ = PERM[xi + 1] + yi, BA = PERM[B_] + zi, BB = PERM[B_ + 1] + zi;
  const a = grad3(PERM[AA], x, y, z), b = grad3(PERM[BA], x - 1, y, z), c = grad3(PERM[AB], x, y - 1, z), d = grad3(PERM[BB], x - 1, y - 1, z);
  const e = grad3(PERM[AA + 1], x, y, z - 1), f = grad3(PERM[BA + 1], x - 1, y, z - 1), g = grad3(PERM[AB + 1], x, y - 1, z - 1), h = grad3(PERM[BB + 1], x - 1, y - 1, z - 1);
  const l1 = a + (b - a) * u, l2 = c + (d - c) * u, l3 = e + (f - e) * u, l4 = g + (h - g) * u, m1 = l1 + (l2 - l1) * v, m2 = l3 + (l4 - l3) * v;
  return m1 + (m2 - m1) * w;
}
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/* parámetros por bioma: [relieve m, montañas m, agua 0-1, pasto 0-1, flores 0-1] */
const BP = { subpolar: [22, 420, 1, 0.8, 0.3], steppeCold: [14, 40, 0.5, 0.55, 0.05], steppe: [14, 60, 0.2, 0.45, 0.03], andes: [26, 650, 0.5, 0.3, 0.1], coldforest: [22, 380, 1, 0.9, 0.5], mediterranean: [18, 200, 0.3, 0.5, 0.2], desertS: [14, 260, 0, 0, 0], desert: [14, 220, 0, 0.06, 0], jungle: [16, 160, 1, 0.9, 0.3], pampa: [6, 0, 0.6, 1, 0.4], scrub: [10, 80, 0.15, 0.4, 0.05], savanna: [10, 60, 0.4, 0.7, 0.15], rockies: [24, 520, 0.9, 0.75, 0.5], prairie: [8, 0, 0.4, 0.9, 0.3], forest: [14, 120, 0.8, 0.9, 0.4], boreal: [16, 260, 1, 0.8, 0.4], alaskaMtn: [24, 600, 0.7, 0.4, 0.15], tundra: [8, 30, 0.9, 0.5, 0.2] };
const GCOL = { subpolar: 0x6f9a4a, steppeCold: 0xa39c58, steppe: 0xaaa05e, andes: 0x958a62, coldforest: 0x5f9c42, mediterranean: 0xa8a455, desertS: 0xd8b983, desert: 0xd5b07a, jungle: 0x3f9236, pampa: 0x86b848, scrub: 0x9f9950, savanna: 0x92ad46, rockies: 0x7aa24c, prairie: 0xa9bb56, forest: 0x5ea340, boreal: 0x62964a, alaskaMtn: 0x838b62, tundra: 0x9da670 };
const latt = new Map(), TB = new Float64Array(8);
function lattNode(i, j) {
  const key = (i + 4000) * 8192 + (j + 2000); let n = latt.get(key);
  if (!n) { const name = biomeName(j * 0.1, i * 0.1), b = BP[name], c = new THREE.Color(GCOL[name]); n = [b[0], b[1], b[2], b[3], b[4], c.r, c.g, c.b]; latt.set(key, n); }
  return n;
}
function bpAt(x, z) { // interpola los parámetros de bioma: las fronteras son degradés de ~11 km
  const fi = (lon0 + x / kx) * 10, fj = (lat0 - z / MLATK) * 10, i = Math.floor(fi), j = Math.floor(fj), u = fi - i, v = fj - j;
  const a = lattNode(i, j), b = lattNode(i + 1, j), c = lattNode(i, j + 1), d = lattNode(i + 1, j + 1);
  for (let k = 0; k < 8; k++) TB[k] = (a[k] * (1 - u) + b[k] * u) * (1 - v) + (c[k] * (1 - u) + d[k] * u) * v;
}
/* posición en la esfera (plano tangente en el origen) para muestrear el ruido */
let P0x = 0, P0y = 0, P0z = 0, Ex = 1, Ez = 0, Nx = 0, Ny = 1, Nz = 0, NPx = 0, NPy = 0, NPz = 0;
function setNoiseFrame() {
  const la = lat0 * RAD, lo = lon0 * RAD, R = 6371000 / WK;
  P0x = R * Math.cos(la) * Math.cos(lo); P0y = R * Math.sin(la); P0z = R * Math.cos(la) * Math.sin(lo);
  Ex = -Math.sin(lo); Ez = Math.cos(lo); Nx = -Math.sin(la) * Math.cos(lo); Ny = Math.cos(la); Nz = -Math.sin(la) * Math.sin(lo);
}
function noisePos(x, z) { NPx = P0x + x * Ex - z * Nx; NPy = P0y - z * Ny; NPz = P0z + x * Ez - z * Nz; }
/* relieve real: teselas de elevación "terrarium" (AWS Terrain Tiles). Si no se pueden bajar, queda el relieve inventado */
const ELEV = { on: false, tiles: new Map(), dirty: false, pending: 0, last: 0, z: 10, zc: 7, lastKey: -1, lastTile: null, stamp: 0 };
let EXV = 1; const EXK = () => EXV;
function elevZoom() { ELEV.z = WK >= 16 ? 6 : WK >= 4 ? 8 : 10; ELEV.zc = ELEV.z - 3; EXV = Math.pow(WK, 0.25); }
const tkey = (z, x, y) => (z * 4096 + x) * 4096 + y;
function reqTile(z, x, y) {
  const n = 1 << z; x = ((x % n) + n) % n; if (y < 0 || y >= n) return null;
  const key = tkey(z, x, y); let t = ELEV.tiles.get(key);
  if (t) { t.stamp = ELEV.stamp; return t; }
  t = { s: 0, d: null, stamp: ELEV.stamp }; ELEV.tiles.set(key, t); ELEV.pending++;
  const img = new Image(); img.crossOrigin = 'anonymous';
  img.onload = () => {
    try {
      const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, 256, 256);
      const p = g.getImageData(0, 0, 256, 256).data, d = new Float32Array(65536);
      for (let i = 0; i < 65536; i++) d[i] = p[4 * i] * 256 + p[4 * i + 1] + p[4 * i + 2] / 256 - 32768;
      t.d = d; t.s = 1; ELEV.dirty = true;
    } catch (e) { t.s = -1; }
    ELEV.pending--;
  };
  img.onerror = () => { t.s = -1; ELEV.pending--; };
  img.src = `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`;
  return t;
}
function texel(z, X, Y) {
  const n = 256 << z; X = ((X % n) + n) % n; if (Y < 0) Y = 0; else if (Y >= n) Y = n - 1;
  const key = tkey(z, X >> 8, Y >> 8); let t = ELEV.lastTile;
  if (key !== ELEV.lastKey) { t = ELEV.tiles.get(key); ELEV.lastKey = key; ELEV.lastTile = t; }
  return t && t.s === 1 ? t.d[((Y & 255) << 8) | (X & 255)] : NaN;
}
function sampleZ(lat, lon, z) {
  const n = 256 << z, s = Math.sin(clamp(lat, -85, 85) * RAD);
  const gx = (lon + 180) / 360 * n - 0.5, gy = (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n - 0.5;
  const x = Math.floor(gx), y = Math.floor(gy), u = gx - x, v = gy - y;
  const a = texel(z, x, y), b = texel(z, x + 1, y), c = texel(z, x, y + 1), d = texel(z, x + 1, y + 1);
  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}
function elevAt(lat, lon) { let e = sampleZ(lat, lon, ELEV.z); if (e !== e) e = sampleZ(lat, lon, ELEV.zc); return e !== e ? 0 : e; }
function elevGame(x, z) { return elevAt(lat0 - z / MLATK, lon0 + x / kx) / WK * EXK(); }
function tileOf(lat, lon, z) { const n = 1 << z, s = Math.sin(clamp(lat, -85, 85) * RAD); return [Math.floor((lon + 180) / 360 * n), Math.floor((0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n)]; }
function ensureTiles() { // pide las teselas alrededor del jugador (finas) y una capa gruesa de respaldo
  const lat = curLat(), lon = curLon(), RT = 22000; ELEV.stamp++;
  const c = tileOf(lat, lon, ELEV.zc); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) reqTile(ELEV.zc, c[0] + i, c[1] + j);
  const a = tileOf(lat + RT / MLATK, lon - RT / kx, ELEV.z), b = tileOf(lat - RT / MLATK, lon + RT / kx, ELEV.z);
  if ((b[0] - a[0] + 1) * (b[1] - a[1] + 1) <= 49) for (let x = a[0]; x <= b[0]; x++) for (let y = a[1]; y <= b[1]; y++) reqTile(ELEV.z, x, y);
  if (ELEV.tiles.size > 110) for (const [k, t] of ELEV.tiles) if (t.stamp < ELEV.stamp - 6) ELEV.tiles.delete(k);
  ELEV.lastKey = -1;
}
function elevCenterReady() { const lat = curLat(), lon = curLon(), c = tileOf(lat, lon, ELEV.zc), t = ELEV.tiles.get(tkey(ELEV.zc, c[0], c[1])); return !!(t && t.s === 1); }
const snowElev = () => clamp(5000 - Math.abs(lat0) * 70, 200, 5000);
const WATER0 = -12;
const waterLevel = () => ELEV.on ? -0.25 : WATER0 - (1 - TB[2]) * 40;
function h0At() { return TB[0] * 0.95 * (n3(NPx / 2600, NPy / 2600, NPz / 2600) + 0.5 * n3(NPx / 1100 + 31, NPy / 1100, NPz / 1100)); }
function roadYAt(x, z) { bpAt(x, z); if (ELEV.on) return Math.max(elevGame(x, z), 1.05) + 0.3; noisePos(x, z); return Math.max(h0At(), waterLevel() + 1.3) + 0.3; }

/* campo de distancia a la ruta (grueso, 50 m) y puntos finos de ruta (cada ~5 m) */
const DFN = 288, DFC = 50, DF = new Float32Array(DFN * DFN); let dfx = 0, dfz = 0, dfReady = false;
let RPn = 0, RPx = new Float32Array(1), RPz = RPx, RPy = RPx, RPw = RPx, RPc = new Int8Array(1); const RPH = new Map();
const NR = { d: 0 };
function rebuildRoadFields() {
  dfx = px; dfz = pz; DF.fill(1e6);
  const half = DFN * DFC / 2;
  let cnt = 0; for (const p of pieces.values()) cnt += Math.ceil(p.len / 5) + p.n + 2;
  RPx = new Float32Array(cnt); RPz = new Float32Array(cnt); RPy = new Float32Array(cnt); RPw = new Float32Array(cnt); RPc = new Int8Array(cnt); RPn = 0; RPH.clear();
  for (const p of pieces.values()) {
    const hw = ROADW[p.e.cls] / 2, near = !(px < p.minx - 1750 || px > p.maxx + 1750 || pz < p.minz - 1750 || pz > p.maxz + 1750);
    for (let k = 0; k < p.n; k++) {
      const x1 = p.xs[k], z1 = p.zs[k], x2 = p.xs[k + 1], z2 = p.zs[k + 1], m = Math.max(1, Math.ceil(p.sl[k] / 40));
      for (let j = 0; j <= m; j++) { const gx = Math.floor((lerp(x1, x2, j / m) - dfx + half) / DFC), gz = Math.floor((lerp(z1, z2, j / m) - dfz + half) / DFC); if (gx >= 0 && gz >= 0 && gx < DFN && gz < DFN) DF[gz * DFN + gx] = 0; }
      if (!near || segDist(px, pz, x1, z1, x2, z2) > 1750) continue;
      const m2 = Math.max(1, Math.ceil(p.sl[k] / 5));
      for (let j = 0; j < m2; j++) {
        const t = j / m2, x = lerp(x1, x2, t), z = lerp(z1, z2, t), i = RPn++;
        RPx[i] = x; RPz[i] = z; RPy[i] = lerp(p.ys[k], p.ys[k + 1], t); RPw[i] = hw; RPc[i] = p.e.cls;
        const key = (Math.floor(x / 36) + 2048) * 4096 + Math.floor(z / 36) + 2048; let arr = RPH.get(key); if (!arr) RPH.set(key, arr = []); arr.push(i);
      }
    }
  }
  const D1 = DFC, D2 = DFC * 1.4142;
  for (let z = 0; z < DFN; z++) for (let x = 0; x < DFN; x++) { const i = z * DFN + x; let d = DF[i];
    if (x > 0) d = Math.min(d, DF[i - 1] + D1); if (z > 0) { d = Math.min(d, DF[i - DFN] + D1); if (x > 0) d = Math.min(d, DF[i - DFN - 1] + D2); if (x < DFN - 1) d = Math.min(d, DF[i - DFN + 1] + D2); } DF[i] = d; }
  for (let z = DFN - 1; z >= 0; z--) for (let x = DFN - 1; x >= 0; x--) { const i = z * DFN + x; let d = DF[i];
    if (x < DFN - 1) d = Math.min(d, DF[i + 1] + D1); if (z < DFN - 1) { d = Math.min(d, DF[i + DFN] + D1); if (x < DFN - 1) d = Math.min(d, DF[i + DFN + 1] + D2); if (x > 0) d = Math.min(d, DF[i + DFN - 1] + D2); } DF[i] = d; }
  dfReady = true;
}
function dfSample(x, z) {
  const half = DFN * DFC / 2, fx = (x - dfx + half) / DFC - 0.5, fz = (z - dfz + half) / DFC - 0.5;
  if (!dfReady || fx < 0 || fz < 0 || fx >= DFN - 1 || fz >= DFN - 1) return 3000;
  const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, o = j * DFN + i;
  return Math.min(3000, (DF[o] * (1 - u) + DF[o + 1] * u) * (1 - v) + (DF[o + DFN] * (1 - u) + DF[o + DFN + 1] * u) * v);
}
function nearRoad(x, z) {
  const cx = Math.floor(x / 36), cz = Math.floor(z / 36); let best = -1, bd = 36 * 36;
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
    const arr = RPH.get((cx + a + 2048) * 4096 + cz + b + 2048); if (!arr) continue;
    for (let q = 0; q < arr.length; q++) { const i = arr[q], dx = RPx[i] - x, dz = RPz[i] - z, d = dx * dx + dz * dz; if (d < bd) { bd = d; best = i; } }
  }
  NR.d = Math.sqrt(bd); return best;
}
/* altura del terreno. cell = tamaño de celda del nivel que la pide (8 = detalle máximo) */
const TI = { h: 0, d: 0, mt: 0, snow: -9, water: 0, hw: 5, cls: -1, ry: 0, onRoad: false };
function terrainH(x, z, cell) {
  bpAt(x, z); noisePos(x, z);
  const real = ELEV.on, h0 = real ? elevGame(x, z) : h0At(); TI.water = waterLevel(); TI.cls = -1; TI.onRoad = false;
  let d = dfSample(x, z), rp = -1;
  if (cell <= 24 && d < 95) { rp = nearRoad(x, z); d = rp >= 0 ? NR.d : Math.max(d, 36); }
  const hw = rp >= 0 ? RPw[rp] : 5;
  let mt = 0; const mask = smooth(Math.max(45, 1.5 * cell), real ? 600 : 1000, d);
  if ((real || TB[1] > 1) && mask > 0) {
    let r1 = 1 - Math.abs(n3(NPx / 1400, NPy / 1400, NPz / 1400)); r1 *= r1;
    const r2 = 1 - Math.abs(n3(NPx / 520 + 3, NPy / 520, NPz / 520));
    const m = Math.max(0, (r1 + 0.45 * r2 * r2 * r1 + 0.03 * n3(NPx / 150, NPy / 150 + 7, NPz / 150) + 0.05) / 1.4);
    if (real) { // el relieve grande viene de los datos; el ruido solo agrega riscos donde la pendiente real es fuerte
      const sl = Math.hypot(elevGame(x + 160, z) - elevGame(x - 160, z), elevGame(x, z + 160) - elevGame(x, z - 160)) / 320;
      mt = 170 * smooth(0.05, 0.32, sl) * mask * m;
    } else mt = TB[1] * mask * m * (0.3 + 0.7 * smooth(-0.25, 0.45, n3(NPx / 5200 + 11, NPy / 5200, NPz / 5200)));
  }
  TI.snow = real ? (h0 * WK / EXK() + mt * 0.8 - snowElev()) / 350 : (mt - snowLine()) / 70;
  let h = h0 + mt;
  if (cell <= 24) h += (n3(NPx / 95 + 5, NPy / 95, NPz / 95) * 1.7 + n3(NPx / 30, NPy / 30 + 9, NPz / 30) * 0.5) * smooth(5, 50, d - hw);
  if (rp >= 0 && d < hw + 28) { const t = smooth(hw + 1.5, hw + 28, d); h = (RPy[rp] - 0.3) * (1 - t) + h * t; TI.cls = RPc[rp]; TI.ry = RPy[rp]; TI.onRoad = d < hw + 1.5; }
  TI.h = h; TI.d = d; TI.mt = mt; TI.hw = hw; return h;
}
function groundY(x, z) { const h = terrainH(x, z, 8); return TI.onRoad ? TI.ry : h; }
const snowLine = () => clamp(900 - Math.abs(lat0) * 15, 120, 900);

/* malla del terreno: 4 niveles concéntricos, cada uno 3 veces más grueso que el anterior */
const TN = isMobile ? 64 : 96;
const terrainMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 });
const C_ROCK = new THREE.Color(0x8a8275), C_SNOW = new THREE.Color(0xf4f7fa), C_SAND = new THREE.Color(0xd9c891), C_DIRT = new THREE.Color(0xa58c66), C_ALP = new THREE.Color(0x86935e), C_BED = new THREE.Color(0x5d6b52);
const LV = [8, 24, 72, 216].map((cell, idx) => {
  const n = TN, nv = (n + 1) * (n + 1), geo = new THREE.BufferGeometry(), pos = new Float32Array(nv * 3), col = new Float32Array(nv * 3), index = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1; index.push(a, c, b, b, c, d); }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setIndex(index);
  const mesh = new THREE.Mesh(geo, terrainMat); mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.renderOrder = 0; scene.add(mesh);
  return { idx, cell, n, half: n * cell / 2, geo, pos, col, mesh, cx: 1e9, cz: 1e9, H: new Float32Array(nv), A: new Float32Array(nv * 8) };
});
function snapOf(L) { return 2 * L.cell; }
function buildLevel(L) {
  const c = L.cell, n = L.n, n1 = n + 1, sn = snapOf(L), cx = Math.round(px / sn) * sn, cz = Math.round(pz / sn) * sn; L.cx = cx; L.cz = cz;
  const H = L.H, A = L.A, pos = L.pos, col = L.col, snow = snowLine();
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
    const x = cx + (i - n / 2) * c, z = cz + (j - n / 2) * c, o = j * n1 + i;
    H[o] = terrainH(x, z, c); const a = o * 8; A[a] = TI.d; A[a + 1] = TI.snow; A[a + 2] = TI.water; A[a + 3] = TI.cls; A[a + 4] = TI.hw; A[a + 5] = TB[5]; A[a + 6] = TB[6]; A[a + 7] = TB[7];
  }
  const F = L.idx > 0 ? LV[L.idx - 1] : null, sink = F ? F.half - (snapOf(L) + snapOf(F)) / 2 - c : -1;
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
    const x = cx + (i - n / 2) * c, z = cz + (j - n / 2) * c, o = j * n1 + i, a = o * 8, h = H[o];
    const sx = (H[j * n1 + Math.min(n, i + 1)] - H[j * n1 + Math.max(0, i - 1)]) / (2 * c), sz = (H[Math.min(n, j + 1) * n1 + i] - H[Math.max(0, j - 1) * n1 + i]) / (2 * c), slope = Math.hypot(sx, sz);
    const d = A[a], sn = A[a + 1], w = A[a + 2], cls = A[a + 3], hw = A[a + 4];
    const lum = 1 + 0.09 * Math.sin(x * 0.011 + z * 0.007) + 0.06 * Math.sin(x * 0.047 - z * 0.039);
    let r = A[a + 5] * lum, g = A[a + 6] * lum, b = A[a + 7] * lum, t;
    t = smooth(-1.5, 0.2, sn) * 0.7; r += (C_ALP.r - r) * t; g += (C_ALP.g - g) * t; b += (C_ALP.b - b) * t;
    t = smooth(0.42, 0.8, slope); r += (C_ROCK.r - r) * t; g += (C_ROCK.g - g) * t; b += (C_ROCK.b - b) * t;
    t = smooth(0, 1, sn + 0.4 * Math.sin(x * 0.02) * Math.cos(z * 0.017)) * (1 - 0.6 * smooth(0.9, 1.5, slope)); r += (C_SNOW.r - r) * t; g += (C_SNOW.g - g) * t; b += (C_SNOW.b - b) * t;
    if (h < w + 1.1) { t = smooth(w + 1.1, w + 0.2, h); r += (C_SAND.r - r) * t; g += (C_SAND.g - g) * t; b += (C_SAND.b - b) * t; t = smooth(w - 0.3, w - 3, h); r += (C_BED.r - r) * t; g += (C_BED.g - g) * t; b += (C_BED.b - b) * t; }
    if (cls >= 0 && d < hw + 7) { t = (1 - smooth(hw + 0.5, hw + 7, d)) * (cls === 2 ? 0.95 : 0.55); r += (C_DIRT.r - r) * t; g += (C_DIRT.g - g) * t; b += (C_DIRT.b - b) * t; }
    let y = h - 0.4 * L.idx; if (F && Math.abs(x - cx) < sink && Math.abs(z - cz) < sink) y -= 35;
    pos[o * 3] = x; pos[o * 3 + 1] = y; pos[o * 3 + 2] = z; col[o * 3] = r; col[o * 3 + 1] = g; col[o * 3 + 2] = b;
  }
  L.geo.attributes.position.needsUpdate = true; L.geo.attributes.color.needsUpdate = true; L.geo.computeVertexNormals();
}
let terrainForce = true;
function terrainReset() { terrainForce = true; for (const L of LV) L.cx = 1e9; grassReset(); }
function updateTerrain() {
  for (const L of LV) {
    const sn = snapOf(L); if (Math.round(px / sn) * sn === L.cx && Math.round(pz / sn) * sn === L.cz) continue;
    buildLevel(L); if (!terrainForce) return;
  }
  terrainForce = false;
}
/* agua: un plano a la altura de los lagos; se ve donde el terreno queda por debajo */
const water = new THREE.Mesh(new THREE.PlaneGeometry(22000, 22000).rotateX(-Math.PI / 2), new THREE.MeshPhysicalMaterial({ color: 0x2c7a94, roughness: 0.08, metalness: 0.2, transparent: true, opacity: 0.88, depthWrite: false }));
water.renderOrder = 0.6; water.frustumCulled = false; scene.add(water);

/* pasto y flores: mechones instanciados alrededor del jugador, con viento en el shader */
const GRK = isMobile ? 10 : 16, GRC = 8, GRPER = isMobile ? 60 : 150, FLPER = isMobile ? 4 : 8;
const grassTime = { value: 0 };
function windMat(mat, amp) {
  mat.onBeforeCompile = sh => { sh.uniforms.uTime = grassTime;
    sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
#ifdef USE_INSTANCING
  float gw = position.y * position.y; float gp = instanceMatrix[3].x * 0.21 + instanceMatrix[3].z * 0.17;
  transformed.x += (sin(uTime * 1.6 + gp) + 0.5 * sin(uTime * 3.1 + gp * 1.7)) * ${amp.toFixed(2)} * gw;
  transformed.z += cos(uTime * 1.3 + gp * 1.3) * ${(amp * 0.6).toFixed(2)} * gw;
#endif`); };
  return mat;
}
function tuftGeo() {
  const P = [], C = [], N = [], blades = 9;
  for (let i = 0; i < blades; i++) {
    const a = i / blades * 6.283 + hash(i, 3, 1) * 0.9, ca = Math.cos(a), sa = Math.sin(a), bx = ca * 0.34 * hash(i, 5, 2), bz = sa * 0.34 * hash(i, 6, 2);
    const h = 0.3 + 0.4 * hash(i, 7, 3), w = 0.032, lean = 0.32 * h, px_ = -sa * w, pz_ = ca * w;
    const v = (ox, oz, y, k) => [bx + ca * lean * k + ox, y, bz + sa * lean * k + oz];
    const bl = v(-px_, -pz_, 0, 0), br = v(px_, pz_, 0, 0), ml = v(-px_ * 0.7, -pz_ * 0.7, h * 0.55, 0.35), mr = v(px_ * 0.7, pz_ * 0.7, h * 0.55, 0.35), tip = v(0, 0, h, 1);
    for (const [q, sh] of [[bl, 0.72], [br, 0.72], [mr, 0.95], [bl, 0.72], [mr, 0.95], [ml, 0.95], [ml, 0.95], [mr, 0.95], [tip, 1.2]]) { P.push(...q); C.push(sh, sh, sh); N.push(0, 1, 0); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); return g;
}
function flowerGeo() {
  const P = [], C = [], N = [], s = 0.065, y = 0.42;
  const quad = (a, b, c, d, k) => { for (const q of [a, b, c, a, c, d]) { P.push(...q); C.push(k, k, k); N.push(0, 1, 0); } };
  quad([-s, y, -s], [s, y, -s], [s, y + 0.05, s], [-s, y + 0.05, s], 1); quad([-s, y - s, 0], [s, y - s, 0], [s, y + s, 0], [-s, y + s, 0], 1);
  quad([-0.012, 0, 0], [0.012, 0, 0], [0.012, y, 0], [-0.012, y, 0], 0.25);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); return g;
}
const grassMesh = new THREE.InstancedMesh(tuftGeo(), windMat(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 1, metalness: 0 }), 0.16), GRK * GRK * GRPER);
const flowerMesh = new THREE.InstancedMesh(flowerGeo(), windMat(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.9, metalness: 0 }), 0.1), GRK * GRK * FLPER);
for (const m of [grassMesh, flowerMesh]) { m.frustumCulled = false; m.renderOrder = 2; m.receiveShadow = true; scene.add(m); }
const grI = new Int32Array(GRK * GRK).fill(1 << 30), grJ = new Int32Array(GRK * GRK).fill(1 << 30), GCOLR = new THREE.Color(), M4g = new THREE.Matrix4(), Qg = new THREE.Quaternion(), Vg = new THREE.Vector3(), Sg = new THREE.Vector3(), UPg = new THREE.Vector3(0, 1, 0);
const FLC = [0xffffff, 0xffe066, 0xff8fb3, 0xb68cff, 0xfff3b0, 0xff7043].map(c => new THREE.Color(c));
function grassReset() { grI.fill(1 << 30); grassMesh.instanceMatrix.array.fill(0); flowerMesh.instanceMatrix.array.fill(0); grassMesh.instanceMatrix.needsUpdate = flowerMesh.instanceMatrix.needsUpdate = true; }
grassMesh.instanceMatrix.array.fill(0); flowerMesh.instanceMatrix.array.fill(0);
function grassCell(i, j, slot) {
  const snow = snowLine();
  for (let k = 0; k < GRPER; k++) {
    const x = (i + hash(i, j, k * 2 + 1)) * GRC, z = (j + hash(i, j, k * 2 + 2)) * GRC, idx = slot * GRPER + k, h = terrainH(x, z, 8);
    let dens = TB[3] * (TI.d < TI.hw + 1.2 ? 0 : TI.d < TI.hw + 5 ? 0.45 : 1); if (h < TI.water + 0.25 || TI.snow > 0) dens = 0;
    if (hash(i, j, k + 500) >= dens) { M4g.makeScale(0, 0, 0); grassMesh.setMatrixAt(idx, M4g); continue; }
    const s = 0.8 + hash(i, j, k + 900) * 0.8;
    Qg.setFromAxisAngle(UPg, hash(i, j, k + 700) * 6.283); M4g.compose(Vg.set(x, h - 0.03, z), Qg, Sg.set(s, s * (0.8 + TB[2] * 0.5), s)); grassMesh.setMatrixAt(idx, M4g);
    const t = hash(i, j, k + 1100), lum = 1.22 + 0.35 * t; grassMesh.setColorAt(idx, GCOLR.setRGB(TB[5] * lum * (1 + 0.12 * t), TB[6] * lum, TB[7] * lum * 0.92));
  }
  for (let k = 0; k < FLPER; k++) {
    const x = (i + hash(i, j, k * 2 + 2001)) * GRC, z = (j + hash(i, j, k * 2 + 2002)) * GRC, idx = slot * FLPER + k, h = terrainH(x, z, 8);
    if (hash(i, j, k + 2500) >= TB[4] || TI.d < TI.hw + 2 || h < TI.water + 0.3 || TI.snow > 0) { M4g.makeScale(0, 0, 0); flowerMesh.setMatrixAt(idx, M4g); continue; }
    const s = 0.8 + hash(i, j, k + 2700) * 0.7; Qg.setFromAxisAngle(UPg, hash(i, j, k + 2900) * 6.283); M4g.compose(Vg.set(x, h, z), Qg, Sg.set(s, s, s)); flowerMesh.setMatrixAt(idx, M4g);
    flowerMesh.setColorAt(idx, FLC[Math.floor(hash(i, j, k + 3100) * FLC.length)]);
  }
}
function updateGrass(dt) {
  grassTime.value += dt;
  const ci = Math.floor(px / GRC), cj = Math.floor(pz / GRC), h = GRK >> 1; let budget = terrainForce ? 1e9 : 14, changed = false;
  for (let r = 0; r <= h && budget > 0; r++) for (let a = -r; a <= r && budget > 0; a++) for (let b = -r; b <= r; b++) {
    if (Math.max(Math.abs(a), Math.abs(b)) !== r) continue;
    const i = ci + a, j = cj + b; if (a >= h || b >= h) continue;
    const slot = ((i % GRK) + GRK) % GRK * GRK + ((j % GRK) + GRK) % GRK;
    if (grI[slot] === i && grJ[slot] === j) continue;
    grI[slot] = i; grJ[slot] = j; grassCell(i, j, slot); changed = true; if (--budget <= 0) break;
  }
  if (changed) { grassMesh.instanceMatrix.needsUpdate = true; flowerMesh.instanceMatrix.needsUpdate = true; if (grassMesh.instanceColor) grassMesh.instanceColor.needsUpdate = true; if (flowerMesh.instanceColor) flowerMesh.instanceColor.needsUpdate = true; }
}
/* ---------- piezas de ruta ---------- */
const pieces = new Map();
const pkey = (eid, i) => eid * 512 + i;
function buildPiece(e, i) {
  const X = k => LX(e.lon[clamp(k, 0, e.nseg)]), Z = k => LZ(e.lat[clamp(k, 0, e.nseg)]);
  const x1 = X(i), z1 = Z(i), x2 = X(i + 1), z2 = Z(i + 1);
  const L = Math.max(1, Math.hypot(x2 - x1, z2 - z1));
  const dirAt = k => {
    let ax = X(k) - X(k - 1), az = Z(k) - Z(k - 1), bx = X(k + 1) - X(k), bz = Z(k + 1) - Z(k);
    const la = Math.hypot(ax, az), lb = Math.hypot(bx, bz);
    if (la > 0.5) { ax /= la; az /= la; } else { ax = az = 0; }
    if (lb > 0.5) { bx /= lb; bz /= lb; } else { bx = bz = 0; }
    let dx = ax + bx, dz = az + bz; const l = Math.hypot(dx, dz);
    if (l < 0.3) { dx = (x2 - x1) / L; dz = (z2 - z1) / L; } else { dx /= l; dz /= l; }
    return [dx * L, dz * L];
  };
  const t1 = dirAt(i), t2 = dirAt(i + 1);
  const n = clamp(Math.ceil(L / 30), 2, 420);
  const xs = new Float32Array(n + 1), zs = new Float32Array(n + 1), ys = new Float32Array(n + 1), sl = new Float32Array(n);
  for (let k = 0; k <= n; k++) {
    const t = k / n, t2_ = t * t, t3 = t2_ * t;
    const h00 = 2 * t3 - 3 * t2_ + 1, h10 = t3 - 2 * t2_ + t, h01 = -2 * t3 + 3 * t2_, h11 = t3 - t2_;
    xs[k] = h00 * x1 + h10 * t1[0] + h01 * x2 + h11 * t2[0];
    zs[k] = h00 * z1 + h10 * t1[1] + h01 * z2 + h11 * t2[1];
    ys[k] = roadYAt(xs[k], zs[k]);
  }
  const w = ROADW[e.cls] / 2, pos = new Float32Array((n + 1) * 6), uv = new Float32Array((n + 1) * 4), nor = new Float32Array((n + 1) * 6), idx = [];
  let dist = 0, minx = 1e9, maxx = -1e9, minz = 1e9, maxz = -1e9;
  for (let k = 0; k <= n; k++) {
    const a = Math.max(0, k - 1), b = Math.min(n, k + 1);
    let dx = xs[b] - xs[a], dz = zs[b] - zs[a]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    if (k) { sl[k - 1] = Math.max(0.01, Math.hypot(xs[k] - xs[k - 1], zs[k] - zs[k - 1])); dist += sl[k - 1]; }
    pos.set([xs[k] + dz * w, ys[k], zs[k] - dx * w, xs[k] - dz * w, ys[k], zs[k] + dx * w], k * 6);
    nor.set([0, 1, 0, 0, 1, 0], k * 6);
    const vv = dist / (e.cls === 2 ? 8 : 16); uv.set([0, vv, 1, vv], k * 4);
    if (k < n) idx.push(2 * k, 2 * k + 1, 2 * k + 2, 2 * k + 1, 2 * k + 3, 2 * k + 2);
    minx = Math.min(minx, xs[k]); maxx = Math.max(maxx, xs[k]); minz = Math.min(minz, zs[k]); maxz = Math.max(maxz, zs[k]);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(idx);
  const mesh = new THREE.Mesh(geo, roadMat[e.cls]); mesh.frustumCulled = false; mesh.renderOrder = 1; mesh.receiveShadow = true; scene.add(mesh);
  return { e, i, n, xs, zs, ys, sl, mesh, minx, maxx, minz, maxz, len: dist };
}
function segDist(x, z, x1, z1, x2, z2) {
  const ux = x2 - x1, uz = z2 - z1, l2 = ux * ux + uz * uz;
  const t = l2 ? clamp(((x - x1) * ux + (z - z1) * uz) / l2, 0, 1) : 0;
  return Math.hypot(x1 + ux * t - x, z1 + uz * t - z);
}
let propsDirty = true, lastPieceX = 1e9, lastPieceZ = 1e9;
function elevUpdate(now) { // cuando llegan teselas nuevas se recalculan rutas, terreno y escenografía
  if (!ELEV.dirty || ELEV.pending > 0 && now - ELEV.last < 4000 || now - ELEV.last < 1500) return;
  ELEV.dirty = false; ELEV.last = now; ELEV.lastKey = -1;
  const was = ELEV.on; ELEV.on = elevCenterReady();
  clearPieces(); lastPieceX = 1e9; updatePieces(true); nav = findNav(400); buildProps(); if (was !== ELEV.on) camSnap = true;
}
function updatePieces(force) {
  if (!force && Math.hypot(px - lastPieceX, pz - lastPieceZ) < 250) return;
  lastPieceX = px; lastPieceZ = pz;
  const R = WK > 1 ? 4200 : 6500, lat = curLat(), lon = curLon(), dLat = R / MLATK, dLon = R / kx;
  const need = new Set();
  for (let cx = Math.floor((lon - dLon) * 10); cx <= Math.floor((lon + dLon) * 10); cx++)
    for (let cy = Math.floor((lat - dLat) * 10); cy <= Math.floor((lat + dLat) * 10); cy++) {
      const arr = grid.get(gkey(cx, cy)); if (!arr) continue;
      for (const key of arr) {
        if (need.has(key)) continue;
        const e = edges[key >> 9], k = key & 511;
        if (segDist(px, pz, LX(e.lon[k]), LZ(e.lat[k]), LX(e.lon[k + 1]), LZ(e.lat[k + 1])) < R) need.add(key);
      }
    }
  let changed = false;
  for (const [key, p] of pieces) if (!need.has(key)) { scene.remove(p.mesh); p.mesh.geometry.dispose(); pieces.delete(key); changed = true; }
  for (const key of need) if (!pieces.has(key)) { pieces.set(key, buildPiece(edges[key >> 9], key & 511)); changed = true; }
  if (changed) propsDirty = true;
  rebuildRoadFields(); if (force) terrainReset();
  ensureTiles();
}
function clearPieces() { for (const p of pieces.values()) { scene.remove(p.mesh); p.mesh.geometry.dispose(); } pieces.clear(); }

/* punto más cercano de la red */
function findNav(maxD) {
  let bd = maxD, best = null;
  for (const p of pieces.values()) {
    if (px < p.minx - bd || px > p.maxx + bd || pz < p.minz - bd || pz > p.maxz + bd) continue;
    const xs = p.xs, zs = p.zs;
    for (let k = 0; k < p.n; k++) {
      const ux = xs[k + 1] - xs[k], uz = zs[k + 1] - zs[k], l2 = ux * ux + uz * uz;
      const t = l2 ? clamp(((px - xs[k]) * ux + (pz - zs[k]) * uz) / l2, 0, 1) : 0;
      const d = Math.hypot(xs[k] + ux * t - px, zs[k] + uz * t - pz);
      if (d < bd) { bd = d; best = best || {}; best.p = p; best.k = k; best.t = t; }
    }
  }
  if (!best) return null;
  const p = best.p, k = best.k, l = p.sl[k];
  const tx = (p.xs[k + 1] - p.xs[k]) / l, tz = (p.zs[k + 1] - p.zs[k]) / l;
  const e = p.e, u = k + best.t;
  return { eid: e.id, e, i: p.i, u, dist: bd, y: lerp(p.ys[k], p.ys[k + 1], best.t), x: lerp(p.xs[k], p.xs[k + 1], best.t), z: lerp(p.zs[k], p.zs[k + 1], best.t), tx, tz,
    s: e.cum[p.i] + (u / p.n) * (e.cum[p.i + 1] - e.cum[p.i]), dir: (Math.sin(heading) * tx - Math.cos(heading) * tz) >= 0 ? 1 : -1 };
}
/* rumbo de salida de una ruta desde un nodo */
function outBearing(e, node) {
  const fromA = e.a === node, k0 = fromA ? 0 : e.nseg, k1 = fromA ? 1 : e.nseg - 1;
  const c = Math.cos(e.lat[k0] * RAD);
  return Math.atan2((e.lon[k1] - e.lon[k0]) * c, e.lat[k1] - e.lat[k0]);
}
function drivable(node, except) { return nodeEdges[node].filter(id => id !== except && edges[id].cls !== 3 && edges[id].a !== edges[id].b); }
function straightest(node, fromEid) {
  const opts = drivable(node, fromEid); if (!opts.length) return -1;
  const inB = outBearing(edges[fromEid], node) + Math.PI; let best = opts[0], bc = -2;
  for (const id of opts) { const c = Math.cos(outBearing(edges[id], node) - inB); if (c > bc) { bc = c; best = id; } }
  return best;
}
function pickPilot(node, fromEid) { const c = pilot.choice[node]; if (c !== undefined && c !== fromEid && edges[c] && (edges[c].a === node || edges[c].b === node)) return c; return straightest(node, fromEid); }
/* avanzar d metros por la red desde st {eid,i,u,dir} */
function advance(st, d, pick) {
  st.lost = st.end = false;
  let p = null;
  for (let guard = 0; guard < 80; guard++) {
    p = pieces.get(pkey(st.eid, st.i)); if (!p) { st.lost = true; return st; }
    if (st.u > p.n) st.u = p.n;
    const k = st.dir > 0 ? Math.min(Math.floor(st.u), p.n - 1) : Math.max(Math.ceil(st.u) - 1, 0);
    const f = st.u - k, sl = p.sl[k], remain = st.dir > 0 ? (1 - f) * sl : f * sl;
    if (d <= remain) { st.u += st.dir * d / sl; break; }
    d -= remain; st.u = st.dir > 0 ? k + 1 : k;
    const e = p.e;
    if (st.dir > 0 && st.u >= p.n) {
      if (st.i + 1 < e.nseg) { st.i++; st.u = 0; }
      else { const nx = pick(e.b, e.id); if (nx < 0) { st.end = true; break; } const ne = edges[nx]; st.eid = nx; st.dir = ne.a === e.b ? 1 : -1; st.i = st.dir > 0 ? 0 : ne.nseg - 1; st.u = st.dir > 0 ? 0 : 1e9; }
    } else if (st.dir < 0 && st.u <= 0) {
      if (st.i > 0) { st.i--; st.u = 1e9; }
      else { const nx = pick(e.a, e.id); if (nx < 0) { st.end = true; break; } const ne = edges[nx]; st.eid = nx; st.dir = ne.a === e.a ? 1 : -1; st.i = st.dir > 0 ? 0 : ne.nseg - 1; st.u = st.dir > 0 ? 0 : 1e9; }
    }
  }
  p = pieces.get(pkey(st.eid, st.i)); if (!p) { st.lost = true; return st; }
  if (st.u > p.n) st.u = p.n;
  const k = clamp(Math.floor(st.u), 0, p.n - 1), f = st.u - k, sl = p.sl[k];
  st.x = lerp(p.xs[k], p.xs[k + 1], f); st.z = lerp(p.zs[k], p.zs[k + 1], f);
  st.tx = (p.xs[k + 1] - p.xs[k]) / sl * st.dir; st.tz = (p.zs[k + 1] - p.zs[k]) / sl * st.dir;
  st.cls = p.e.cls; st.y = lerp(p.ys[k], p.ys[k + 1], f);
  return st;
}

/* ---------- paradores ---------- */
function paradores(e) {
  if (e.par) return e.par;
  const out = []; if (e.cls !== 3) for (let s = 60000; s < e.len - 15000; s += 110000) out.push(s);
  return e.par = out;
}

/* ---------- escenografía ---------- */
let lastPropX = 1e9, lastPropZ = 1e9;
function buildProps() {
  propsDirty = false; lastPropX = px; lastPropZ = pz;
  for (const k in inst) inst[k].n = 0;
  const mask = new Set(), coarse = new Set();
  const mk = (x, z) => (Math.floor(x / 14) + 4096) * 8192 + Math.floor(z / 14) + 4096;
  const ck = (x, z) => (Math.floor(x / 250) + 512) * 1024 + Math.floor(z / 250) + 512;
  for (const p of pieces.values()) {
    for (let k = 0; k < p.n; k++) {
      const x1 = p.xs[k], z1 = p.zs[k], x2 = p.xs[k + 1], z2 = p.zs[k + 1];
      const dmin = segDist(px, pz, x1, z1, x2, z2);
      if (dmin < 6500) { const m = Math.ceil(p.sl[k] / 200); for (let j = 0; j <= m; j++) coarse.add(ck(lerp(x1, x2, j / m), lerp(z1, z2, j / m))); }
      if (dmin > 1700) continue;
      const m = Math.ceil(p.sl[k] / 9);
      for (let j = 0; j <= m; j++) { const x = lerp(x1, x2, j / m), z = lerp(z1, z2, j / m); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) mask.add(mk(x + a * 14, z + b * 14)); }
    }
    // paradores
    const e = p.e;
    for (const s of paradores(e)) if (s >= e.cum[p.i] && s < e.cum[p.i + 1]) {
      const u = (s - e.cum[p.i]) / (e.cum[p.i + 1] - e.cum[p.i]) * p.n, k = clamp(Math.floor(u), 0, p.n - 1), f = u - k;
      const x = lerp(p.xs[k], p.xs[k + 1], f), z = lerp(p.zs[k], p.zs[k + 1], f), tx = (p.xs[k + 1] - p.xs[k]) / p.sl[k], tz = (p.zs[k + 1] - p.zs[k]) / p.sl[k];
      const off = ROADW[e.cls] / 2 + 24;
      put('station', x - tz * off, z + tx * off, Math.atan2(-tz, -tx) + Math.PI / 2 + Math.PI, 1, 1, 1, lerp(p.ys[k], p.ys[k + 1], f) - 0.2);
      for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) mask.add(mk(x - tz * off + a * 14, z + tx * off + b * 14));
    }
  }
  const lat = curLat(), lon = curLon(), R = 1300;
  const CK = Math.sqrt(WK), cities = nearPlaces(lat, lon, 1).filter(c => hav(lon, lat, c.lon, c.lat) < c.r * CK + 1500 * WK);
  const dLat = 0.003 * WK, dLon = 0.003 * WK / Math.cos(lat * RAD);
  const c0 = Math.floor((lon - R / kx) / dLon), c1 = Math.floor((lon + R / kx) / dLon), r0 = Math.floor((lat - R / MLATK) / dLat), r1 = Math.floor((lat + R / MLATK) / dLat);
  for (let cx = c0; cx <= c1; cx++) for (let cy = r0; cy <= r1; cy++) {
    const clon = (cx + 0.5) * dLon, clat = (cy + 0.5) * dLat, x0 = LX(cx * dLon), z0 = LZ(cy * dLat), wX = dLon * kx, wZ = dLat * MLATK;
    if (Math.hypot(LX(clon) - px, LZ(clat) - pz) > R + 250) continue;
    const b = BIOME[biomeName(clat, clon)];
    let cf = 0, city = null;
    for (const c of cities) { const d = hav(clon, clat, c.lon, c.lat); if (d < c.r * CK) { const f = 1 - d / (c.r * CK); if (f > cf) { cf = f; city = c; } } }
    if (city) {
      const nb = Math.floor(cf * 9 + hash(cx, cy, 7) * 2);
      for (let k = 0; k < nb; k++) {
        const x = x0 + hash(cx, cy, k * 3 + 11) * wX, z = z0 - hash(cx, cy, k * 3 + 12) * wZ; if (mask.has(mk(x, z))) continue;
        const big = city.pop > 400 && cf > 0.6, hh = big ? 12 + hash(cx, cy, k + 90) * 50 : 3.5 + hash(cx, cy, k + 90) * (city.pop > 60 ? 9 : 4);
        put('b' + Math.floor(hash(cx, cy, k + 80) * 6), x, z, Math.floor(hash(cx, cy, k + 50) * 4) * Math.PI / 2 + 0.2, 9 + hash(cx, cy, k + 60) * 12, hh, 9 + hash(cx, cy, k + 70) * 12);
      }
    }
    for (let pi = 0; pi < b.props.length; pi++) {
      const type = b.props[pi][0], dens = b.props[pi][1] * (city ? 0.25 : 1);
      const n = Math.floor(dens + hash(cx, cy, 100 + pi));
      for (let k = 0; k < n; k++) {
        const x = x0 + hash(cx, cy, 200 + pi * 40 + k) * wX, z = z0 - hash(cx, cy, 300 + pi * 40 + k) * wZ; if (mask.has(mk(x, z))) continue;
        const sc = 1.1 + hash(cx, cy, 400 + pi * 40 + k) * 1.2;
        put(type, x, z, hash(cx, cy, 500 + k) * 6.28, sc, sc * (0.8 + hash(cx, cy, 600 + k) * 0.5), sc);
      }
    }
  }
  for (const k in inst) { const m = inst[k]; m.mesh.count = m.n; m.mesh.instanceMatrix.needsUpdate = true; }
}

/* ---------- tráfico ---------- */
const npcs = []; let npcTimer = 2;
const NCOL = [0xb23a48, 0x2d6a9f, 0xe0e0e0, 0x30343a, 0xd9a441, 0x4e8f5a, 0x8d5fa8];
function clearNpcs() { for (const n of npcs) scene.remove(n.mesh); npcs.length = 0; }
function spawnNpc() {
  if (!nav || nav.dist > 30) return;
  const st = { eid: nav.eid, i: nav.i, u: nav.u, dir: nav.dir };
  advance(st, 500 + Math.random() * 500, straightest); if (st.lost || st.end) return;
  const oncoming = Math.random() < 0.55; if (oncoming) st.dir = -st.dir;
  const truck = Math.random() < 0.25, mesh = vehicleMesh(truck ? 'truck' : 'auto', NCOL[Math.floor(Math.random() * NCOL.length)]);
  scene.add(mesh);
  npcs.push({ st, v: (truck ? 55 : 70) / 3.6 + Math.random() * 8, mesh, rad: truck ? 4.4 : 2.2 });
}
function updateNpcs(dt) {
  const cls = nav ? nav.e.cls : 2, max = (cls === 0 ? 6 : cls === 1 ? 4 : 2) + (cityNow ? 3 : 0);
  npcTimer -= dt; if (npcTimer < 0) { npcTimer = 1.5 + Math.random() * 4; if (npcs.length < max) spawnNpc(); }
  for (let k = npcs.length - 1; k >= 0; k--) {
    const n = npcs[k]; advance(n.st, n.v * dt, straightest);
    const st = n.st, dx = st.x - px, dz = st.z - pz;
    if (st.lost || st.end || !isFinite(st.x) || dx * dx + dz * dz > 1500 * 1500) { scene.remove(n.mesh); npcs.splice(k, 1); continue; }
    const lane = st.cls === 2 ? 1.9 : 2.3;
    n.x = st.x - st.tz * lane; n.z = st.z + st.tx * lane;
    n.mesh.position.set(n.x, st.y, n.z); n.mesh.rotation.y = -Math.atan2(st.tx, -st.tz);
    const ex = px - n.x, ez = pz - n.z, lon_ = Math.abs(ex * st.tx + ez * st.tz), lat_ = Math.abs(-ex * st.tz + ez * st.tx);
    if (lon_ < n.rad + VEH[S.veh].rad * 0.8 && lat_ < (S.veh === 'moto' ? 1.3 : 1.85)) {
      const rel = Math.hypot(Math.sin(heading) * v - st.tx * n.v, -Math.cos(heading) * v - st.tz * n.v);
      if (rel > 3) { const cost = Math.round(clamp(20 + rel * 4, 30, 300)); pay(cost); toast(`¡Choque! Arreglo: ${money(cost)}`, 4000); }
      v = 0; pilotOff(); scene.remove(n.mesh); npcs.splice(k, 1);
    }
  }
}

/* ---------- HUD ---------- */
let toastT = 0;
function toast(msg, ms) { const t = $('toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), ms || 3200); }
function setBar(id, val) { const el = $(id); el.style.width = clamp(val, 0, 100) + '%'; el.style.background = val > 40 ? 'var(--ok)' : val > 20 ? 'var(--acc)' : 'var(--bad)'; }
function fmtClock(t) { const h = Math.floor(t / 3600) % 24, m = Math.floor(t / 60) % 60; return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0'); }
const dayNum = t => Math.floor(t / 86400) + 1;
function roadLabel(e) { return e.name ? (/^\d/.test(e.name) ? 'Ruta ' + e.name : e.name) : CLSNAME[e.cls]; }
function remainingM() {
  if (!nav) return hav(curLon(), curLat(), ENDS[S.dir].lon, ENDS[S.dir].lat) * 1.3;
  const e = nav.e; return Math.min(distGoal[e.a] + nav.s, distGoal[e.b] + e.len - nav.s);
}
function updateHud() {
  $('day').textContent = 'Día ' + dayNum(S.t); $('clock').textContent = fmtClock(S.t) + (S.scale > 1 ? ' · 1:' + S.scale : '');
  $('money').textContent = money(S.money);
  setBar('bHun', S.hun); setBar('bEne', S.ene); setBar('bBla', S.bla); setBar('bHyg', S.hyg); setBar('bFue', S.fuel / VEH[S.veh].tank * 100);
  $('kmh').textContent = Math.round(Math.abs(v) * 3.6);
  $('pilotTxt').textContent = pilot.on ? `Piloto: ${Math.round(pilot.target * 3.6)} km/h (▲▼ ajusta)` : '';
  $('bPilot').classList.toggle('primary', pilot.on);
}
function updateSlowHud() {
  const lat = curLat(), lon = curLon(), np = nearestPlace(lat, lon, 4);
  placeNear = np; cityNow = np && np.d < np.p.r * Math.sqrt(WK) ? np.p : null;
  if (np && np.p.country !== country) { if (country) toast('Bienvenido a ' + np.p.country, 4000); country = np.p.country; }
  const offroad = !nav || nav.dist > 25;
  $('road').textContent = (offroad ? 'Fuera de ruta' : roadLabel(nav.e)) + (country ? ' · ' + country : '');
  let txt = np ? (cityNow ? 'En ' + np.p.name : `${np.p.name} a ${Math.round(np.d / 1000)} km`) : '';
  if (nav && !offroad) { // próximo parador en el sentido de marcha
    let best = 1e12; for (const s of paradores(nav.e)) { const d = (s - nav.s) * nav.dir; if (d > -300 && d < best) best = d; }
    if (best < 1e11) txt += best < 400 * WK ? ' · Parador acá' : ` · Parador en ${Math.round(best / 1000)} km`;
  }
  $('near').textContent = txt;
  $('goal').textContent = `${ENDS[S.dir].name}: ${Math.round(remainingM() / 1000).toLocaleString('es-UY')} km por ruta`;
  updateJunction();
}
/* cruce próximo */
let junctionKey = '';
function destLabel(e, node) {
  const far = e.a === node ? e.b : e.a, np = nearestPlace(nodeLat[far], nodeLon[far], 1);
  if (np && np.d < 60000) return 'hacia ' + np.p.name;
  const b = outBearing(e, node); return 'al ' + ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'][Math.round(((b / RAD) + 360) % 360 / 45) % 8];
}
function updateJunction() {
  const box = $('junction');
  if (!nav || nav.dist > 25) { if (junctionKey) { box.innerHTML = ''; junctionKey = ''; } return; }
  const e = nav.e, node = nav.dir > 0 ? e.b : e.a, dist = nav.dir > 0 ? e.len - nav.s : nav.s, opts = drivable(node, e.id);
  if (dist > 2500 * WK || opts.length < 2) { if (junctionKey) { box.innerHTML = ''; junctionKey = ''; } return; }
  const sel = pickPilot(node, e.id), key = node + ':' + sel + ':' + Math.round(dist / 100);
  if (key === junctionKey) return; junctionKey = key;
  const inB = outBearing(e, node) + Math.PI;
  box.innerHTML = '';
  opts.map(id => ({ id, rel: wrap(outBearing(edges[id], node) - inB) })).sort((a, b) => a.rel - b.rel).forEach(o => {
    const deg = o.rel / RAD, arrow = deg < -120 ? '↙' : deg < -60 ? '←' : deg < -20 ? '↖' : deg <= 20 ? '↑' : deg <= 60 ? '↗' : deg <= 120 ? '→' : '↘';
    const bt = document.createElement('button'); if (o.id === sel) bt.className = 'on';
    const ar = document.createElement('b'); ar.textContent = arrow; bt.appendChild(ar);
    bt.appendChild(document.createTextNode(`${roadLabel(edges[o.id])} ${destLabel(edges[o.id], node)}`));
    bt.onclick = () => { pilot.choice[node] = o.id; junctionKey = ''; updateJunction(); };
    box.appendChild(bt);
  });
  const d = document.createElement('button'); d.disabled = true; d.textContent = `Cruce en ${(dist / 1000).toFixed(1)} km`; box.prepend(d);
}

/* ---------- tiempo, dinero, necesidades ---------- */
function pay(n) { S.money -= n; S.spent += n; }
function addTime(sec) {
  const d0 = Math.floor(S.t / 86400); S.t += sec; const d1 = Math.floor(S.t / 86400);
  if (d1 > d0) { S.money += INCOME * (d1 - d0); toast(`Día ${d1 + 1}: cobraste ${money(INCOME * (d1 - d0))}`, 4000); }
}
const warned = {};
function warn(key, val, msg) { if (val < 22 && !warned[key]) { warned[key] = 1; toast(msg, 4500); } else if (val > 35) warned[key] = 0; }
function tickNeeds(dt) {
  const h = dt / 3600, veh = VEH[S.veh];
  S.hun = Math.max(0, S.hun - 12.5 * h);
  S.ene = Math.max(0, S.ene - 5.9 * h * veh.tire * (S.hun < 15 ? 1.6 : 1));
  S.bla = S.bla - 20 * h;
  S.hyg = Math.max(0, S.hyg - 1.7 * h);
  warn('hun', S.hun, 'Tenés hambre. Buscá dónde comer.'); warn('ene', S.ene, 'Estás cansado. Buscá dónde dormir.');
  warn('bla', S.bla, 'Necesitás un baño pronto.'); warn('hyg', S.hyg, 'Te vendría bien una ducha.');
  warn('fue', S.fuel / veh.tank * 100, 'Queda poca nafta.');
  if (S.bla <= 0) { S.bla = 100; S.hyg = Math.max(0, S.hyg - 60); toast('No llegaste al baño… Tu higiene se desplomó.', 5000); }
  if (S.ene <= 0) collapse();
}
function collapse() {
  const fast = Math.abs(v) > 8; v = 0; pilotOff();
  let msg = 'Te quedaste dormido. Dormís 6 horas ahí mismo.';
  if (fast) { pay(250); msg = 'Te dormiste al volante y te saliste de la ruta. Arreglo: $250. Dormís 6 horas ahí mismo.'; }
  sleepFor(6, 0.55, msg);
}
function fadeDo(msg, fn) {
  paused = true; const f = $('fade'); f.textContent = msg; f.classList.add('on');
  setTimeout(() => { fn(); save(true); updateHud(); setTimeout(() => { f.classList.remove('on'); if ($('menu').classList.contains('hide') && running) paused = false; else buildMenu(); }, 900); }, 700);
}
function sleepFor(hours, quality, msg, after) {
  fadeDo(msg, () => {
    addTime(hours * 3600);
    S.ene = clamp(S.ene + quality * 100 * hours / 8, 0, 100);
    S.hun = Math.max(12, S.hun - hours * 4); S.bla = Math.max(15, S.bla - hours * 6); S.hyg = Math.max(0, S.hyg - hours * 0.6);
    if (after) after();
  });
}
const priceK = () => PRICE[country] || 0.9;
const smelly = () => S.hyg < 20 ? 1.4 : 1;

/* ---------- menú de parada ---------- */
function ferryOptions() {
  if (!nav) return [];
  const out = [], seenDest = new Set();
  for (const node of [nav.e.a, nav.e.b]) {
    if (Math.hypot(LX(nodeLon[node]) - px, LZ(nodeLat[node]) - pz) > 900) continue;
    const seen = new Set([node]), queue = [[node, 0]];
    while (queue.length) {
      const [n, len] = queue.shift();
      for (const id of nodeEdges[n]) {
        const e = edges[id]; if (e.cls !== 3) continue;
        const w = e.a === n ? e.b : e.a; if (seen.has(w)) continue; seen.add(w);
        if (drivable(w, -1).length) { if (!seenDest.has(w)) { seenDest.add(w); out.push({ node: w, len: len + e.len }); } }
        else if (seen.size < 40) queue.push([w, len + e.len]);
      }
    }
  }
  return out;
}
function teleportToNode(node) {
  clearPieces(); clearNpcs(); setOrigin(nodeLat[node], nodeLon[node]); px = pz = 0; v = 0;
  const id = drivable(node, -1)[0]; if (id !== undefined) heading = outBearing(edges[id], node);
  updatePieces(true); nav = findNav(300); buildProps(); country = ''; updateSlowHud();
}
function buildMenu() {
  const acts = $('mActs'); acts.innerHTML = '';
  const veh = VEH[S.veh], k = priceK(), sm = smelly();
  const atPar = nav && nav.dist < 60 && paradores(nav.e).some(s => Math.abs(s - nav.s) < 450 * WK);
  const city = cityNow, offroad = !nav || nav.dist > 30;
  $('mTitle').textContent = city ? city.name : atPar ? 'Parador de ruta' : 'Al costado del camino';
  $('mSub').textContent = `Día ${dayNum(S.t)}, ${fmtClock(S.t)} · ${money(S.money)} · ${country || ''}` + (sm > 1 ? ' · Recargo por olor: +40%' : '');
  const add = (label, sub, cost, fn, ok) => {
    const b = document.createElement('button'); const l = document.createElement('span'); l.textContent = label;
    if (sub) { const s = document.createElement('small'); s.textContent = sub; l.appendChild(s); }
    const c = document.createElement('em'); c.textContent = cost ? money(cost) : 'Gratis';
    b.append(l, c); b.disabled = ok === false || (cost > 0 && S.money < cost); b.onclick = () => { if (cost) pay(cost); fn(); if (!$('fade').classList.contains('on')) { save(true); updateHud(); buildMenu(); } };
    acts.appendChild(b);
  };
  for (const f of ferryOptions()) {
    const np = nearestPlace(nodeLat[f.node], nodeLon[f.node], 2), hrs = Math.max(0.5, Math.round((f.len / 1000 / 28 + 0.4) * 2) / 2), cost = Math.round(Math.max(15, f.len / 1000 * 0.6) * (S.veh === 'moto' ? 0.6 : S.veh === 'camper' ? 1.3 : 1));
    add(`Ferry ${np && np.d < 80000 ? 'a ' + np.p.name : 'a la otra orilla'}`, `${Math.round(f.len / 1000)} km · ${hrs} h a bordo`, cost, () => {
      fadeDo('A bordo del ferry…', () => { addTime(hrs * 3600); if (hrs >= 5) S.ene = clamp(S.ene + hrs * 5, 0, 100); S.hun = Math.max(25, S.hun - hrs * 5); S.bla = 80; teleportToNode(f.node); });
    });
  }
  if (city || atPar) {
    const ppl = +(1.15 * Math.sqrt(k) * (atPar && !city ? 1.15 : 1)).toFixed(2), need = veh.tank - S.fuel, liters = Math.max(0, Math.min(need, Math.floor(S.money / ppl)));
    add(liters < need - 0.5 ? `Cargar ${Math.round(liters)} L de nafta` : 'Llenar el tanque', `Faltan ${need.toFixed(0)} L · $${ppl.toFixed(2)} por litro`, Math.round(liters * ppl), () => { S.fuel += liters; }, liters >= 1);
  }
  if (city) {
    const hotel = Math.round((28 + Math.min(70, Math.sqrt(city.pop) * 2.2)) * k * sm);
    add('Hotel: dormir 8 horas', 'Cama, ducha y baño', hotel, () => sleepFor(8, 1, `Hotel en ${city.name}. Dormís 8 horas.`, () => { S.hyg = 100; S.bla = 100; S.hun = Math.max(S.hun, 35); }));
    add('Restaurante', 'Comida completa · 45 min', Math.round(13 * k * sm), () => { addTime(2700); S.hun = clamp(S.hun + 85, 0, 100); S.bla = Math.max(S.bla, 70); });
    add('Supermercado', '3 provisiones para comer en ruta', Math.round(11 * k), () => { S.prov += 3; });
    add('Baño público', '', 1, () => { S.bla = 100; }, S.bla < 98);
    add('Ducha en estación de servicio', '20 min', Math.round(4 * k), () => { addTime(1200); S.hyg = 100; }, S.hyg < 98);
  } else if (atPar) {
    add('Menú del parador', 'Comida al paso · 30 min', Math.round(8 * k * sm), () => { addTime(1800); S.hun = clamp(S.hun + 70, 0, 100); });
    add('Provisiones', '3 comidas para la ruta', Math.round(13 * k), () => { S.prov += 3; });
    add('Baño', '', 0, () => { S.bla = 100; }, S.bla < 98);
    add('Ducha', '20 min', Math.round(4 * k), () => { addTime(1200); S.hyg = 100; }, S.hyg < 98);
  }
  if (!city) {
    add(S.veh === 'camper' ? 'Dormir en el camper (8 h)' : S.veh === 'moto' ? 'Armar la carpa (8 h)' : 'Acampar junto al auto (8 h)', `Recuperás ${Math.round(veh.camp * 100)}% del sueño`, 0, () => sleepFor(8, veh.camp, 'Acampás bajo las estrellas. Dormís 8 horas.'));
    if (!atPar) add('Baño en la naturaleza', 'Resuelve, pero no es muy higiénico', 0, () => { S.bla = 100; S.hyg = Math.max(0, S.hyg - 8); }, S.bla < 98);
  } else add('Siesta en el vehículo (2 h)', 'En la ciudad no se puede acampar', 0, () => sleepFor(2, 0.6, 'Una siesta corta…'));
  if (S.prov > 0) add(`Comer provisiones (quedan ${S.prov})`, veh.shower ? 'Cocinás en el camper · 20 min' : 'Algo rápido · 15 min', 0, () => { S.prov--; addTime(veh.shower ? 1200 : 900); S.hun = clamp(S.hun + (veh.shower ? 60 : 45), 0, 100); }, S.hun < 95);
  if (veh.shower) add('Ducha del camper', '15 min', 0, () => { addTime(900); S.hyg = Math.max(S.hyg, 90); }, S.hyg < 88);
  if (S.fuel < 0.5 && !city && !atPar) { const b = document.createElement('button'); b.innerHTML = '<span>Pedir auxilio<small>Te traen 10 L · 2 horas de espera · se puede pagar a deuda</small></span><em>$120</em>'; b.onclick = () => { pay(120); S.fuel += 10; addTime(7200); save(true); updateHud(); buildMenu(); }; acts.appendChild(b); }
  if (offroad) { const b = document.createElement('button'); b.innerHTML = '<span>Volver a la ruta<small>Te remolcan hasta el camino más cercano · 1 hora</small></span><em>$30</em>'; b.onclick = () => { pay(30); addTime(3600); backToRoad(); save(true); updateHud(); buildMenu(); }; acts.appendChild(b); }
  const SCN = { 1: 'tamaño real (1:1)', 5: 'viaje corto (1:5)', 20: 'viaje exprés (1:20)' }; const sb = document.createElement('button'); sb.innerHTML = '<span>Escala: ' + (SCN[S.scale] || '1:' + S.scale) + '<small>Tocá para cambiar. Achica el continente: misma velocidad, menos camino</small></span><em></em>'; sb.onclick = () => { const la = curLat(), lo = curLon(); S.scale = { 1: 5, 5: 20, 20: 1 }[S.scale] || 1; WK = S.scale; elevZoom(); placeAt(la, lo); ensureTiles(); camSnap = true; save(true); updateSlowHud(); updateHud(); buildMenu(); }; acts.appendChild(sb);
  const qb = document.createElement('button'); qb.innerHTML = '<span>Gráficos: ' + ({ auto: 'automático', alta: 'alta', baja: 'baja' })[QUAL.mode] + '<small>Tocá para cambiar (automático, alta, baja)</small></span><em></em>'; qb.onclick = () => { QUAL.mode = { auto: 'alta', alta: 'baja', baja: 'auto' }[QUAL.mode]; try { localStorage.setItem('ua_quality', QUAL.mode); } catch (e) {} if (QUAL.mode === 'auto') QUAL.level = isMobile ? 1 : 2; applyQuality(); buildMenu(); }; acts.appendChild(qb);
  const home = document.createElement('button'); home.innerHTML = '<span>Guardar y volver al inicio</span><em></em>'; home.onclick = () => { save(true); closeMenu(); showStart(); }; acts.appendChild(home);
}
function backToRoad() {
  const sn = snapToNetwork(curLat(), curLon()); if (!sn) return;
  placeAt(sn.e.lat[sn.k], sn.e.lon[sn.k], sn);
}
let stopping = false;
function requestStop() { if (!running || paused) return; pilotOff(); if (Math.abs(v) < 0.5) openMenu(); else { stopping = true; toast('Frenando para parar…', 1500); } }
function openMenu() { stopping = false; v = 0; paused = true; updateSlowHud(); buildMenu(); $('menu').classList.remove('hide'); }
function closeMenu() { $('menu').classList.add('hide'); if (running && !$('fade').classList.contains('on')) paused = false; last = performance.now(); }

/* ---------- piloto ---------- */
function pilotOff() { if (pilot.on) { pilot.on = false; updateHud(); } }
function togglePilot() {
  if (!running || paused) return;
  if (pilot.on) return pilotOff();
  if (!nav || nav.dist > 15) return toast('Acercate a la ruta para activar el piloto');
  pilot.on = true; pilot.target = Math.max(v, 60 / 3.6); updateHud(); toast('Piloto activado: sigue la ruta. En los cruces elegís arriba.');
}

/* ---------- guardado ---------- */
const KEY = 'ushuaia_alaska_v1';
let cloudDoc = null, cloudBusy = false, lastCloud = 0, lastLocal = 0;
function snapshot() { if (!S) return null; S.lat = curLat(); S.lon = curLon(); S.h = heading; S.savedAt = Date.now(); return JSON.parse(JSON.stringify(S)); }
function save(force) {
  if (!S || !running) return; const now = performance.now();
  if (!force && now - lastLocal < 8000) return; lastLocal = now;
  const snap = snapshot();
  try { localStorage.setItem(KEY, JSON.stringify(snap)); } catch (e) {}
  if (cloudDoc && !cloudBusy && (now - lastCloud > (force ? 20000 : 120000))) { lastCloud = now; cloudBusy = true; Promise.resolve().then(() => cloudDoc.set(snap)).catch(() => {}).then(() => { cloudBusy = false; }); }
}
function loadLocal() { try { const s = JSON.parse(localStorage.getItem(KEY)); return s && s.veh && VEH[s.veh] && !s.done ? s : null; } catch (e) { return null; } }
let savedGame = null;
async function initCloud() {
  try {
    if (!window.claude || !window.claude.use) return;
    const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]); if (!db || !user) return;
    const id = await user.id(); if (!id) return;
    cloudDoc = db.doc('data/users/' + id + '/save');
    const snap = await cloudDoc.get();
    if (snap && snap.exists) { const d = snap.data(); if (d && d.veh && VEH[d.veh] && !d.done && (!savedGame || (d.savedAt || 0) > (savedGame.savedAt || 0)) && !running) { savedGame = JSON.parse(JSON.stringify(d)); offerContinue(); } }
  } catch (e) {}
}

/* ---------- inicio ---------- */
function placeAt(lat, lon, sn) {
  clearPieces(); clearNpcs(); setOrigin(lat, lon); px = pz = 0; v = 0;
  updatePieces(true); nav = findNav(400);
  if (sn && nav) { heading = Math.atan2(nav.tx, -nav.tz); const n1 = distGoal[nav.e.b] + nav.e.len - nav.s, n0 = distGoal[nav.e.a] + nav.s; if (n0 < n1) heading += Math.PI; }
  buildProps();
}
function setVehicle(type) {
  if (car) scene.remove(car);
  car = vehicleMesh(type, type === 'camper' ? 0x1f6f7f : 0xc21f1a);
  car.add(headlight); headlight.position.set(0, 1.0, -1.6); car.add(headlight.target); headlight.target.position.set(0, -0.4, -40);
  tryModel(type, car);
  scene.add(car);
}
function startGame(state) {
  S = state; delete S.speed; if (!S.scale) S.scale = 1; WK = S.scale; elevZoom(); pilot.on = false; pilot.choice = {}; country = '';
  const goal = ENDS[S.dir]; dijkstra(nodeNear(goal.lat, goal.lon));
  setVehicle(S.veh); heading = S.h || 0;
  // espera breve a que bajen las teselas de relieve de la zona de partida
  setOrigin(S.lat, S.lon); px = pz = 0; ELEV.on = false; ensureTiles();
  const f = $('fade'); f.textContent = 'Cargando el relieve de la zona…'; f.classList.add('on'); const t0 = performance.now();
  const iv = setInterval(() => {
    if (ELEV.pending > 0 && performance.now() - t0 < 7000) return;
    clearInterval(iv); ELEV.on = elevCenterReady(); ELEV.dirty = false; ELEV.last = performance.now(); f.classList.remove('on'); begin();
  }, 150);
  function begin() {
  if (S.fresh) { delete S.fresh; const sn = snapToNetwork(S.lat, S.lon); placeAt(sn.e.lat[sn.k], sn.e.lon[sn.k], sn); }
    else { placeAt(S.lat, S.lon); heading = S.h || 0; }
    $('start').classList.add('hide'); $('hud').classList.remove('hide');
    running = true; paused = false; last = performance.now(); camSnap = true;
    updateSlowHud(); updateHud(); save(true);
    toast(S.odo < 100 ? `Destino: ${goal.name}. ¡Buen viaje!` : 'Viaje retomado.', 4000);
  }
}
function newState(dir, veh, scale) {
  const from = ENDS[dir === 'N' ? 'S' : 'N'];
  return { v: 1, fresh: 1, scale: scale || 1, dir, veh, lat: from.lat, lon: from.lon, h: 0, t: 8 * 3600, money: START_MONEY, hun: 80, ene: 100, bla: 85, hyg: 100, fuel: VEH[veh].tank, prov: 2, odo: 0, spent: 0 };
}
function offerContinue() {
  if (!savedGame) return; $('contRow').classList.remove('hide');
  $('bCont').textContent = `Continuar viaje · Día ${dayNum(savedGame.t)} · ${Math.round((savedGame.odo || 0) / 1000).toLocaleString('es-UY')} km`;
}
function showStart() {
  running = false; paused = true; $('hud').classList.add('hide'); $('start').classList.remove('hide');
  savedGame = (S && !S.done ? snapshot() : null) || loadLocal(); offerContinue();
}
let selDir = 'N', selVeh = 'moto', selScale = 1;
function wireStart() {
  for (const [boxId, set] of [['oDir', x => selDir = x], ['oVeh', x => selVeh = x], ['oScale', x => selScale = +x]])
    $(boxId).querySelectorAll('button').forEach(b => b.onclick = () => { $(boxId).querySelectorAll('button').forEach(o => o.classList.remove('on')); b.classList.add('on'); set(b.dataset.v); });
  $('bNew').onclick = () => startGame(newState(selDir, selVeh, selScale));
  $('bCont').onclick = () => { if (savedGame) startGame(savedGame); };
}
function win() {
  S.done = 1; lastCloud = -1e9; save(true); running = false; paused = true; try { localStorage.removeItem(KEY); } catch (e) {}
  $('mTitle').textContent = `¡Llegaste a ${ENDS[S.dir].name}!`;
  $('mSub').textContent = `${dayNum(S.t)} días de viaje · ${Math.round(S.odo / 1000).toLocaleString('es-UY')} km · gastaste ${money(S.spent)} · te quedan ${money(S.money)}`;
  $('mActs').innerHTML = ''; $('menu').classList.remove('hide');
  $('mClose').textContent = 'Volver al inicio'; $('mClose').onclick = () => { $('menu').classList.add('hide'); $('mClose').textContent = 'Seguir viaje'; $('mClose').onclick = closeMenu; S = null; showStart(); };
}

/* ---------- mapa ---------- */
const mapS = { open: false, lon: 0, lat: 0, km: 600 };
function drawMap() {
  const c = $('mapc'), dpr = Math.min(window.devicePixelRatio || 1, 2), W = c.clientWidth, H = c.clientHeight;
  if (c.width !== W * dpr) { c.width = W * dpr; c.height = H * dpr; }
  const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = '#0f1722'; g.fillRect(0, 0, W, H);
  const sc = Math.min(W, H) / (mapS.km / 111), cl = Math.cos(mapS.lat * RAD);
  const X = lon => W / 2 + (lon - mapS.lon) * cl * sc, Y = lat => H / 2 - (lat - mapS.lat) * sc;
  const lonSpan = W / 2 / (cl * sc), latSpan = H / 2 / sc, vb = [mapS.lon - lonSpan, mapS.lat - latSpan, mapS.lon + lonSpan, mapS.lat + latSpan];
  const stride = mapS.km > 6000 ? 4 : mapS.km > 2500 ? 2 : 1;
  const stroke = (e, st) => { g.beginPath(); g.moveTo(X(e.lon[0]), Y(e.lat[0])); for (let k = st; k < e.nseg; k += st) g.lineTo(X(e.lon[k]), Y(e.lat[k])); g.lineTo(X(e.lon[e.nseg]), Y(e.lat[e.nseg])); g.stroke(); };
  const vis = e => !(e.bb[2] < vb[0] || e.bb[0] > vb[2] || e.bb[3] < vb[1] || e.bb[1] > vb[3]);
  // ruta más corta a la meta
  if (S && nav && distGoal) {
    g.strokeStyle = 'rgba(111,208,140,.55)'; g.lineWidth = 5; g.lineCap = 'round';
    let node = distGoal[nav.e.a] + nav.s < distGoal[nav.e.b] + nav.e.len - nav.s ? nav.e.a : nav.e.b, guard = 0;
    while (nextEdge[node] >= 0 && guard++ < 5000) { const e = edges[nextEdge[node]]; if (vis(e)) stroke(e, stride); node = e.a === node ? e.b : e.a; }
  }
  const style = [['#ffc93c', 1.7], ['#e8e6df', 0.9], ['#a58a63', 0.9], ['#62c8ff', 1]];
  for (const cls of [2, 1, 3, 0]) {
    if (cls === 2 && mapS.km > 9000) continue;
    g.strokeStyle = style[cls][0]; g.lineWidth = style[cls][1] * (mapS.km < 800 ? 1.6 : 1); g.setLineDash(cls === 3 ? [4, 4] : []);
    for (const e of edges) if (e.cls === cls && vis(e)) stroke(e, stride);
  }
  g.setLineDash([]);
  const minPop = mapS.km > 8000 ? 3000 : mapS.km > 3000 ? 900 : mapS.km > 1200 ? 250 : mapS.km > 400 ? 40 : 0;
  g.font = '12px system-ui,sans-serif'; g.textBaseline = 'middle';
  for (const p of places) {
    if (p.pop < minPop || p.lon < vb[0] || p.lon > vb[2] || p.lat < vb[1] || p.lat > vb[3]) continue;
    const x = X(p.lon), y = Y(p.lat); g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, 2.5, 0, 7); g.fill();
    g.fillStyle = 'rgba(15,23,34,.75)'; const w = g.measureText(p.name).width; g.fillRect(x + 5, y - 8, w + 6, 16); g.fillStyle = '#f4f1e8'; g.fillText(p.name, x + 8, y);
  }
  for (const k of ['S', 'N']) { const p = ENDS[k], x = X(p.lon), y = Y(p.lat); g.fillStyle = S && S.dir === k ? '#6fd08c' : '#ffc93c'; g.beginPath(); g.arc(x, y, 7, 0, 7); g.fill(); g.fillStyle = '#fff'; g.font = 'bold 13px system-ui,sans-serif'; g.fillText(p.name + (S && S.dir === k ? ' (meta)' : ''), x + 11, y); }
  if (S) { const x = X(curLon()), y = Y(curLat()); g.save(); g.translate(x, y); g.rotate(heading); g.fillStyle = '#ff4b3e'; g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -11); g.lineTo(7, 8); g.lineTo(0, 4); g.lineTo(-7, 8); g.closePath(); g.fill(); g.stroke(); g.restore(); }
}
function openMap() { if (!S) return; mapS.open = true; mapS.lon = curLon(); mapS.lat = curLat(); $('map').classList.remove('hide'); drawMap(); }
function closeMap() { mapS.open = false; $('map').classList.add('hide'); }
function wireMap() {
  $('bMap').onclick = openMap; $('mapX').onclick = closeMap;
  const zoom = f => { mapS.km = clamp(mapS.km * f, 40, 26000); drawMap(); };
  $('mapIn').onclick = () => zoom(0.5); $('mapOut').onclick = () => zoom(2); $('mapMe').onclick = () => { mapS.lon = curLon(); mapS.lat = curLat(); drawMap(); };
  const c = $('mapc'); let drag = null; const pts = new Map(); let pinch = 0;
  c.addEventListener('pointerdown', e => { pts.set(e.pointerId, [e.clientX, e.clientY]); drag = [e.clientX, e.clientY]; pinch = 0; c.setPointerCapture(e.pointerId); });
  c.addEventListener('pointermove', e => {
    if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) { mapS.km = clamp(mapS.km * pinch / d, 40, 26000); drawMap(); } pinch = d; drag = null; return; }
    if (!drag) return; const sc = Math.min(c.clientWidth, c.clientHeight) / (mapS.km / 111);
    mapS.lon -= (e.clientX - drag[0]) / (sc * Math.cos(mapS.lat * RAD)); mapS.lat = clamp(mapS.lat + (e.clientY - drag[1]) / sc, -58, 74); drag = [e.clientX, e.clientY]; drawMap();
  });
  const up = e => { pts.delete(e.pointerId); drag = null; pinch = 0; };
  c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
  c.addEventListener('wheel', e => { e.preventDefault(); zoom(e.deltaY > 0 ? 1.25 : 0.8); }, { passive: false });
}

/* ---------- controles ---------- */
function wireControls() {
  const keys = { ArrowLeft: 'l', a: 'l', A: 'l', ArrowRight: 'r', d: 'r', D: 'r', ArrowUp: 'g', w: 'g', W: 'g', ArrowDown: 'b', s: 'b', S: 'b', ' ': 'b' };
  addEventListener('keydown', e => {
    if (keys[e.key]) { if (!input[keys[e.key]] && pilot.on) pilotKey(keys[e.key], e.key === ' '); input[keys[e.key]] = 1; e.preventDefault(); }
    else if (e.key === 'p' || e.key === 'P') togglePilot();
    else if (e.key === 'm' || e.key === 'M') mapS.open ? closeMap() : openMap();
    else if (e.key === 'e' || e.key === 'E') { if (!$('menu').classList.contains('hide')) closeMenu(); else requestStop(); }
    else if (e.key === 'Escape') { if (mapS.open) closeMap(); else if (!$('menu').classList.contains('hide') && running) closeMenu(); }
  });
  addEventListener('keyup', e => { if (keys[e.key]) input[keys[e.key]] = 0; });
  for (const [id, k] of [['tL', 'l'], ['tR', 'r'], ['tG', 'g'], ['tB', 'b']]) {
    const b = $(id);
    const on = e => { e.preventDefault(); if (pilot.on) pilotKey(k, false); input[k] = 1; b.classList.add('act'); };
    const off = e => { e.preventDefault(); input[k] = 0; b.classList.remove('act'); };
    b.addEventListener('pointerdown', on); b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off); b.addEventListener('pointerleave', off);
    b.addEventListener('contextmenu', e => e.preventDefault());
  }
  $('bMenu').onclick = requestStop; $('mClose').onclick = closeMenu; $('bPilot').onclick = togglePilot;
}
function pilotKey(k, hard) {
  if (k === 'g') pilot.target = Math.min(VEH[S.veh].vmax / 3.6, pilot.target + 10 / 3.6);
  else if (k === 'b') { if (hard || pilot.target < 25 / 3.6) pilotOff(); else pilot.target -= 10 / 3.6; }
  else pilotOff();
  updateHud();
}

/* ---------- cielo: fondo e iluminación de entorno desde los panoramas ---------- */
const pmrem = new THREE.PMREMGenerator(renderer);
const SKIES = {
  day: { file: 'sky_day.jpg', fog: new THREE.Color(0xb9cbdb), flat: new THREE.Color(0x8ec5ff), az: 0.1, bg: 1, env: 1 },
  sunset: { file: 'sky_sunset.jpg', fog: new THREE.Color(0xc79a7e), flat: new THREE.Color(0xf0a35e), az: -0.6, bg: 1, env: 0.8 },
  night: { file: 'sky_night.jpg', fog: new THREE.Color(0x070b14), flat: new THREE.Color(0x0b1226), az: 0.8, bg: 0.8, env: 0.35 }
};
for (const k in SKIES) {
  const s = SKIES[k];
  texLoader.load(ASSETS + s.file, t => { t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.SRGBColorSpace; s.tex = t; s.envMap = pmrem.fromEquirectangular(t).texture; skyNow = ''; }, undefined, () => {});
}
let night = 0, skyNow = '';
const fogC = new THREE.Color(0xb9cbdb), sunDir = new THREE.Vector3(0.5, 0.7, 0.2);
function updateSky(dt) {
  const hr = (S.t / 3600) % 24, el = Math.sin((hr - 6) / 12 * Math.PI);
  const key = el > 0.22 ? 'day' : el > -0.12 ? 'sunset' : 'night', s = SKIES[key];
  const dayK = clamp(el * 1.6 + 0.35, 0, 1);
  if (key !== skyNow) {
    skyNow = key;
    if (s.tex) { scene.background = s.tex; scene.environment = s.envMap; } else { scene.background = s.flat; scene.environment = null; }
  }
  scene.backgroundIntensity = s.tex ? s.bg * (key === 'day' ? lerp(0.75, 1, dayK) : 1) : 1;
  scene.environmentIntensity = s.env * (key === 'day' ? lerp(0.7, 1, dayK) : 1);
  fogC.lerp(s.tex ? s.fog : s.flat, clamp((dt || 1) * 0.8, 0, 1)); scene.fog.color.copy(fogC);
  hemi.intensity = s.envMap ? 0.12 : (0.35 + 1.0 * dayK);
  const elev = key === 'day' ? clamp(el, 0.25, 1) * 1.2 : key === 'sunset' ? 0.14 : 0.9;
  sunDir.set(Math.cos(s.az) * Math.cos(elev), Math.sin(elev), Math.sin(s.az) * Math.cos(elev));
  if (key === 'day') { sun.color.setHex(0xfff6e8); sun.intensity = 3.2 * clamp(el * 1.5, 0.5, 1); }
  else if (key === 'sunset') { sun.color.setHex(0xffb070); sun.intensity = 1.6; }
  else { sun.color.setHex(0x8fa8ff); sun.intensity = 0.22; }
  sun.position.set(px + sunDir.x * 180, carY + sunDir.y * 180, pz + sunDir.z * 180); sun.target.position.set(px, carY, pz);
  night = key === 'night' ? 1 : key === 'sunset' ? 0.6 : 0;
  headlight.intensity = night > 0.5 ? 2600 : 0;
  renderer.toneMappingExposure = key === 'night' ? 1.25 : 1.0;
}

/* ---------- bucle ---------- */
let carY = 0, carPitch = 0, waterY = WATER0;
let last = performance.now(), frame = 0, slowT = 0, camSnap = true, fuelCut = false;
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
function reorigin() {
  const lat = curLat(), lon = curLon(); clearPieces(); clearNpcs(); setOrigin(lat, lon); px = pz = 0;
  updatePieces(true); nav = findNav(400); buildProps(); camSnap = true;
}
function sim(dt) {
  const veh = VEH[S.veh];
  // entrada
  let thr = input.g, brk = input.b, st = input.r - input.l;
  const offroad = !nav || nav.dist > ROADW[nav.e.cls] / 2 + 1.5;
  if (stopping) { thr = 0; brk = 1; st = 0; if (Math.abs(v) < 0.4) openMenu(); }
  else if (pilot.on) {
    if (!nav || nav.dist > 40) { pilotOff(); toast('Piloto desactivado: fuera de ruta'); }
    else {
      const a = advance({ eid: nav.eid, i: nav.i, u: nav.u, dir: nav.dir }, 14 + Math.abs(v) * 0.9, pickPilot);
      if (a.lost || !isFinite(a.x)) { thr = 0; }
      else if (a.end) { pilotOff(); brk = 1; toast('Fin del camino'); }
      else {
        const lane = a.cls === 2 ? 1.9 : 2.3, tx = a.x - a.tz * lane, tz = a.z + a.tx * lane;
        st = clamp(wrap(Math.atan2(tx - px, -(tz - pz)) - heading) * 3, -1, 1);
        let target = pilot.target;
        for (const dd of [25 + v * 1.6, 45 + v * 3.2]) { // frenar antes de curvas y cruces
          const b = advance({ eid: nav.eid, i: nav.i, u: nav.u, dir: nav.dir }, dd, pickPilot);
          if (b.lost || !isFinite(b.x)) continue;
          if (b.end) { target = Math.min(target, 8); continue; }
          const ang = Math.abs(wrap(Math.atan2(b.tx, -b.tz) - heading)); if (ang > 0.15) target = Math.min(target, clamp(13 / ang, 7, 60));
        }
        for (const n of npcs) { const dx = n.x - px, dz = n.z - pz, f = dx * Math.sin(heading) - dz * Math.cos(heading), s = Math.abs(dx * Math.cos(heading) + dz * Math.sin(heading)); if (f > 0 && f < 14 + v * 2.2 && s < 2 && n.st.tx * Math.sin(heading) - n.st.tz * Math.cos(heading) > 0) target = Math.min(target, n.v); }
        thr = v < target ? clamp((target - v) * 0.6, 0, 1) : 0; brk = v > target + 0.7 ? clamp((v - target) * 0.5, 0, 1) : 0;
      }
    }
  }
  steer = lerp(steer, st, clamp(dt * 7, 0, 1));
  // motor
  let vmax = veh.vmax / 3.6 * (S.hun <= 0 ? 0.6 : 1); if (nav && nav.e.cls === 2 && !offroad) vmax = Math.min(vmax, 100 / 3.6); if (offroad) vmax = Math.min(vmax, 32 / 3.6);
  const hasFuel = S.fuel > 0;
  if (!hasFuel && !fuelCut) { fuelCut = true; toast('Te quedaste sin nafta. Pará (☰) para pedir auxilio.', 6000); pilotOff(); } else if (hasFuel) fuelCut = false;
  if (thr && hasFuel) v += thr * veh.acc * Math.max(0, 1 - v / vmax) * dt;
  if (brk) { if (v > 0.3) v = Math.max(0, v - brk * 9.5 * dt); else if (!stopping && !pilot.on && hasFuel) v = Math.max(-6, v - 3 * dt); }
  if (!thr && !brk) v -= Math.sign(v) * Math.min(Math.abs(v), (0.35 + Math.abs(v) * 0.012) * dt);
  if (v > vmax) v = Math.max(vmax, v - 12 * dt);
  if (!brk && v < 0 && thr) v = Math.min(0, v + 8 * dt);
  // dirección
  const sp = Math.abs(v), yaw = steer * Math.min(1.5, 5.5 / Math.max(sp, 3.6)) * clamp(sp / 2, 0, 1) * Math.sign(v || 1);
  heading = wrap(heading + yaw * dt + (S.ene < 10 && sp > 5 ? Math.sin(S.t * 0.7) * 0.02 * dt * 8 : 0));
  const dx = Math.sin(heading) * v * dt, dz = -Math.cos(heading) * v * dt; px += dx; pz += dz;
  const moved = Math.abs(v) * dt * WK; S.odo += moved;
  S.fuel = Math.max(0, S.fuel - moved / 100000 * veh.cons * (1 + Math.max(0, sp * 3.6 - 100) * 0.006) - (thr && hasFuel ? 0.00012 * dt * WK : 0));
  addTime(dt * WK); tickNeeds(dt * WK);
}
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.1, (now - last) / 1000); last = now; frame++;
  if (running && S) {
    if (!paused) {
      sim(dt);
      if (!S) return;
      if (Math.hypot(px, pz) > 9000) reorigin();
      elevUpdate(now); updatePieces(false); updateTerrain(); updateGrass(dt);
      if (frame % 3 === 0 || !nav) nav = findNav(260);
      if (propsDirty || Math.hypot(px - lastPropX, pz - lastPropZ) > 170) buildProps();
      updateNpcs(dt);
      slowT -= dt; if (slowT < 0) { slowT = 0.5; updateSlowHud(); save(false); const g = ENDS[S.dir]; if (hav(curLon(), curLat(), g.lon, g.lat) < 1800 * WK) { win(); } if (mapS.open && frame % 4 === 0) drawMap(); }
      if (S) updateHud();
    }
    if (S) {
      updateSky(dt);
      const fx = Math.sin(heading), fz = -Math.cos(heading), sp = Math.abs(v), moto = S.veh === 'moto';
      const gy = nav && nav.dist < ROADW[nav.e.cls] / 2 + 1 ? nav.y : groundY(px, pz);
      carY = camSnap ? gy : lerp(carY, gy, clamp(dt * 12, 0, 1));
      const gA = groundY(px + fx * 2.2, pz + fz * 2.2), gB = groundY(px - fx * 2.2, pz - fz * 2.2);
      carPitch = lerp(carPitch, Math.atan2(gA - gB, 4.4), clamp(dt * 6, 0, 1));
      car.rotation.order = 'YXZ'; car.position.set(px, carY, pz); car.rotation.y = -heading; car.rotation.x = carPitch; car.rotation.z = moto ? -steer * clamp(sp / 25, 0, 1) * 0.5 : 0;
      const back = (S.veh === 'camper' ? 10.5 : moto ? 5.4 : 7.5) + sp * 0.04, up = (S.veh === 'camper' ? 4.2 : moto ? 2.5 : 3.1) + sp * 0.015;
      V1.set(px - fx * back, carY + up, pz - fz * back);
      if (window.__camSide) V1.set(px + fz * 5 + fx * 3.2, carY + 1.6, pz - fx * 5 + fz * 3.2);
      if (camSnap) { camPos.copy(V1); camSnap = false; } else camPos.lerp(V1, clamp(dt * 5, 0, 1));
      const cg = groundY(camPos.x, camPos.z) + 1.1; if (camPos.y < cg) camPos.y = cg;
      camera.position.copy(camPos); camLook.set(px + fx * 7, carY + 1.3, pz + fz * 7); if (window.__camSide) camLook.set(px, carY + 0.9, pz); camera.lookAt(camLook);
      terrainH(px, pz, 8); waterY = lerp(waterY, TI.water, clamp(dt * 0.5, 0, 1)); if (Math.abs(waterY - TI.water) > 20) waterY = TI.water; water.position.set(px, waterY, pz);
      $('lids').style.opacity = S.ene < 12 && !paused ? clamp(0.75 * (0.5 + 0.5 * Math.sin(now / 900)) * (1 - S.ene / 12) + 0.1, 0, 0.85) : 0;
    }
  }
  if (running) governor(dt);
  composer.render(dt);
}

/* ---------- arranque ---------- */
wireStart(); wireControls(); wireMap();
if (window.claude && window.claude.hot && window.claude.hot.snapshot) try { window.claude.hot.snapshot(() => (running ? snapshot() : null) || {}); } catch (e) {}
fetch('roads.json').then(r => r.json()).then(d => {
  loadData(d);
  $('loadTxt').textContent = 'Rutas reales de punta a punta de América. Vos elegís la escala: tamaño real o un continente más chico.';
  $('startBody').classList.remove('hide');
  const hot = window.claude && window.claude.hot && window.claude.hot.data;
  savedGame = (hot && hot.veh && VEH[hot.veh] ? hot : null) || loadLocal(); offerContinue();
  initCloud();
  window.__game = { get S() { return S; }, get nav() { return nav; }, pieces, npcs, edges, set v(x) { v = x; }, get v() { return v; }, pilot, togglePilot, requestStop, QUAL, applyQuality, renderer, LV, terrainH, TI, TB, inst, grassMesh, flowerMesh, buildLevel, ELEV, elevAt, places, placeAt, toRoad() { const n = findNav(5000); if (n) { px = n.x; pz = n.z; nav = findNav(50); } }, teleport(lat, lon) { const sn = snapToNetwork(lat, lon); placeAt(sn.e.lat[sn.k], sn.e.lon[sn.k], sn); }, addTime, inst };
  requestAnimationFrame(loop);
}).catch(err => { $('loadTxt').textContent = 'No se pudieron cargar las rutas. Recargá la página.'; console.error(err); });
})();
