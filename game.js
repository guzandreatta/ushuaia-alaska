import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { SSAOPass } from 'three/addons/postprocessing/SSAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import * as REAL from './real.js';
import * as VIDA from './vida.js';
import { Sonido, estiloDe, nombreEstilo } from './sonido.js';
import { HITOS, puente } from './hitos.js';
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
  auto: { name: 'Jeep', vmax: 160, cons: 7.5, tank: 50, acc: 4.4, ejes: 2.8, lat: 8, campo: 75, camp: 0.7, tire: 1, rad: 2.4, cir: [1.4, -1.4] },
  camper: { name: 'Motorhome', vmax: 120, cons: 12, tank: 80, acc: 2.5, ejes: 4, lat: 6, campo: 40, camp: 1, tire: 1, rad: 4, cir: [2.9, 1, -1, -2.9], shower: true }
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
    { const sn = snapToNetwork(p.lat, p.lon), d = sn ? hav(p.lon, p.lat, sn.e.lon[sn.k], sn.e.lat[sn.k]) : 1e9; p.rc = d < 15000 ? Math.max(p.r, d + 1000) : p.r; } // rc: desde dónde ya estás "en" la ciudad; llega siempre hasta la ruta más cercana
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
let distGoal, nextEdge; // hacia la meta del viaje
function dijkstra(semillas) { // semillas: [distancia, nodo, arista hacia el destino o -1]
  const n = nodeLon.length, dist = new Float64Array(n).fill(Infinity), sig = new Int32Array(n).fill(-1);
  const heap = []; for (const [d, u, id] of semillas.sort((a, b) => a[0] - b[0])) if (d < dist[u]) { dist[u] = d; sig[u] = id; heap.push([d, u]); }
  const up = i => { while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const down = i => { for (;;) { let m = i, l = 2 * i + 1, r = l + 1; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } };
  while (heap.length) {
    const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; down(0); }
    const d = top[0], u = top[1]; if (d > dist[u]) continue;
    for (const id of nodeEdges[u]) {
      const e = edges[id], w = e.a === u ? e.b : e.a, nd = d + e.len;
      if (nd < dist[w]) { dist[w] = nd; sig[w] = id; heap.push([nd, w]); up(heap.length - 1); }
    }
  }
  return { d: dist, n: sig };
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
scene.fog = new THREE.Fog(0xb7c9d8, 500, 9500);
scene.background = new THREE.Color(0x8ec5ff);
const camera = new THREE.PerspectiveCamera(58, 1, 0.8, 12000);
const hemi = new THREE.HemisphereLight(0xffffff, 0x556644, 1.2); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffffff, 3); sun.castShadow = true;
sun.shadow.mapSize.set(isMobile ? 1024 : 2048, isMobile ? 1024 : 2048);
Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 1, far: 420 });
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.12; // más alto despega la sombra de las ruedas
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
/* rutas: asfalto con líneas pintadas encima del albedo (o lienzo de respaldo) */
function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = Math.min(8, maxAniso); return t; }
function paintLines(g, w, h) { g.fillStyle = '#e9e9e2'; g.fillRect(w * 0.045, 0, w * 0.03, h); g.fillRect(w * 0.925, 0, w * 0.03, h); g.fillStyle = '#f0b90b'; g.fillRect(w / 2 - w * 0.02, 0, w * 0.04, h * 0.55); }
const roadMat = [0, 1, 2].map(c => new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: c === 2 ? 0.95 : 0.82, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
roadMat[0].map = roadMat[1].map = canvasTex(256, 512, (g, w, h) => { g.fillStyle = '#4b4d52'; g.fillRect(0, 0, w, h); paintLines(g, w, h); });
roadMat[2].color.set(0x9a8566); roadMat.forEach((m, c) => REAL.rutaReal(m, c === 2)); const banqMat = REAL.banquina(), cordonMat = REAL.calzada();
loadTex('asphalt_albedo.jpg', { srgb: true, onLoad: t => {
  const tx = canvasTex(512, 1024, (g, w, h) => { g.drawImage(t.image, 0, 0, w, h / 2); g.drawImage(t.image, 0, h / 2, w, h / 2); g.globalAlpha = 0.92; paintLines(g, w, h); });
  roadMat[0].map = roadMat[1].map = tx; roadMat[0].needsUpdate = roadMat[1].needsUpdate = true;
} });
loadTex('asphalt_normal.png', { repeat: [1, 2], onLoad: t => { for (const m of [roadMat[0], roadMat[1]]) { m.normalMap = t; m.needsUpdate = true; } } });
loadTex('gravel_albedo.jpg', { srgb: true, onLoad: t => { roadMat[2].map = t; roadMat[2].color.set(0x8f9bb0); roadMat[2].needsUpdate = true; } });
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
const BCOL = [0xd2ccbd, 0xc4b08c, 0xa9b0b2, 0xd6cbb0, 0xb08a70, 0xbdbab0];
const GEO = {
  conifer: shade(merge([part(new Cy(0.22, 0.32, 1.6, 6), 0x6b4a2f, 0, 0.8, 0), part(new Co(2.1, 3.4, 8), 0x2f6b3c, 0, 2.9, 0), part(new Co(1.7, 3.0, 8), 0x3a7d45, 0, 4.6, 0), part(new Co(1.25, 2.6, 8), 0x4a9150, 0, 6.2, 0), part(new Co(0.75, 2.0, 8), 0x5ea85c, 0, 7.6, 0)]), 8.6),
  broadleaf: shade(merge([part(new Cy(0.26, 0.4, 2.8, 6), 0x70533a, 0, 1.4, 0), part(new Ico(2.2, 1), 0x5a9e3a, 0, 4.1, 0), part(new Ico(1.7, 1), 0x79b743, -1.5, 4.9, 0.6), part(new Ico(1.6, 1), 0x6cad3f, 1.4, 4.7, -0.7), part(new Ico(1.5, 1), 0x9ccc52, 0.2, 5.9, 0.2)]), 7.4),
  lejos: shade(merge([part(new Cy(0.26, 0.4, 2.8, 4, 1, true), 0x70533a, 0, 1.4, 0), part(new Ico(2.35, 0), 0x5a9e3a, 0, 4.1, 0), part(new Ico(1.9, 0), 0x79b743, -1.4, 4.9, 0.5), part(new Ico(1.8, 0), 0x86bb48, 1.1, 5.2, -0.5)]), 7.4), // árbol liviano para la distancia
  palm: VIDA.palmera(),
  cactus: merge([part(new Cy(0.36, 0.4, 3.4, 6), 0x4e7f47, 0, 1.7, 0), part(new B(1.5, 0.3, 0.3), 0x4e7f47, 0, 1.8, 0), part(new B(0.3, 1, 0.3), 0x4e7f47, 0.7, 2.3, 0), part(new B(0.3, 0.8, 0.3), 0x4e7f47, -0.7, 2.2, 0)]),
  shrub: shade(merge([part(new Ico(0.9, 1), 0x8a9a4c, 0, 0.4, 0, 1, 0.6, 1), part(new Ico(0.6, 1), 0xa3b25a, 0.5, 0.5, 0.2, 1, 0.7, 1)]), 1.1),
  rock: merge([part(new THREE.DodecahedronGeometry(0.9, 0), 0x86827a, 0, 0.35, 0, 1, 0.7, 1)]),
  station: merge([part(new B(14, 4, 8), 0xe8dcc0, 0, 2, 0), part(new B(14.6, 0.5, 8.6), 0xc0392b, 0, 4.2, 0), part(new B(11, 0.4, 9), 0xc0392b, 0, 5, -11), part(new B(0.4, 5, 0.4), 0xdddddd, -5, 2.5, -14), part(new B(0.4, 5, 0.4), 0xdddddd, 5, 2.5, -14), part(new B(0.5, 9, 0.5), 0xdddddd, 10, 4.5, -12), part(new B(3.4, 2, 0.5), 0xffc93c, 10, 9, -12)])
};
GEO.losa = part(new B(1, 1, 1).translate(0, 0.5, 0), 0xa9a498); GEO.cornisa = part(new B(1, 1, 1).translate(0, 0.5, 0), 0x77746c); GEO.chim = merge([part(new B(1, 1, 1).translate(0, 0.5, 0), 0x6b5a50), part(new B(1.25, 0.08, 1.25), 0x4b4843, 0, 0.96, 0)]);
GEO.poste = merge([part(new Cy(0.1, 0.15, 9.4, 8), 0x5a4a3a, 0, 4.2, 0), part(new B(2.2, 0.12, 0.1), 0x4c4034, 0, 8.3, 0.12), ...[-1, 0, 1].map(s => part(new Cy(0.045, 0.06, 0.2, 6), 0x7d8a86, s, 8.46, 0.12)), part(new B(0.05, 1.1, 0.05).rotateZ(0.75), 0x4c4034, 0.4, 7.95, 0.12), part(new B(0.05, 1.1, 0.05).rotateZ(-0.75), 0x4c4034, -0.4, 7.95, 0.12)]);
GEO.farol = merge([part(new Cy(0.06, 0.1, 7.4, 8), 0x3a4044, 0, 3.7, 0), part(new B(1.9, 0.08, 0.08), 0x3a4044, 0.9, 7.35, 0), part(new B(0.62, 0.1, 0.24), 0x3a4044, 1.75, 7.36, 0), part(new B(0.5, 0.05, 0.18), 0xffffff, 1.75, 7.29, 0)]);
GEO.mojon = merge([part(new B(0.11, 1.15, 0.05), 0xd9d8d2, 0, 0.42, 0), part(new B(0.115, 0.16, 0.055), 0x15161a, 0, 0.84, 0), part(new B(0.06, 0.1, 0.065), 0xc22a1a, 0, 0.84, 0)]);
GEO.semA = GEO.semB = VIDA.semaforoGeo(); GEO.toldo = VIDA.toldoGeo();
BCOL.forEach((c, i) => { GEO['b' + i] = buildingGeo(); });
{ const g = new B(1, 1, 1).toNonIndexed(), p = g.attributes.position; for (let i = 0; i < p.count; i++) { if (p.getY(i) > 0) p.setZ(i, 0); p.setY(i, p.getY(i) + 0.5); } g.computeVertexNormals(); GEO.gablete = g; // el triángulo del frente va aparte, con el color de la pared; el techo son solo las dos aguas y la base
  const nn = g.attributes.normal, idx = []; for (let i = 0; i < nn.count; i += 3) if (Math.abs(nn.getX(i)) < 0.9) idx.push(i, i + 1, i + 2);
  const t = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'uv']) { const a = g.attributes[k], q = a.itemSize; t.setAttribute(k, new THREE.Float32BufferAttribute(idx.flatMap(i => Array.from(a.array.slice(i * q, i * q + q))), q)); } GEO.techo = t; }
for (const [k, u0, u1, v1] of [['c1', 0.25, 0.6, 0.16], ['c2', 0.25, 0.6, 0.31], ['g1', 0, 1, 0.16], ['g2', 0, 1, 0.31]]) { // casas y galpones: 1 o 2 filas de ventanas de la misma fachada
  const g = buildingGeo(), uv = g.attributes.uv, n = g.attributes.normal; for (let i = 0; i < uv.count; i++) if (Math.abs(n.getY(i)) < 0.5) uv.setXY(i, lerp(u0, u1, uv.getX(i)), uv.getY(i) * v1); GEO[k] = g;
} // techo a dos aguas
const CAP = { conifer: 3200, broadleaf: 3200, lejos: 3200, palm: 900, cactus: 500, shrub: 2600, rock: 1300, b0: 500, b1: 500, b2: 500, b3: 500, b4: 500, b5: 500, techo: 3000, c1: 2500, c2: 2000, g1: 700, g2: 700, station: 6, cornisa: 5000, losa: 9000, gablete: 4200, chim: 1800, poste: 90, mojon: 160, farol: 1400, semA: 60, semB: 60, toldo: 900 };
if (!isMobile) { CAP.lejos = 4200; for (let i = 0; i < 6; i++) CAP['b' + i] = 1400; CAP.techo = 4200; CAP.losa = 16000; CAP.cornisa = 9000; CAP.c1 = CAP.c2 = 3500; }
const inst = {}, casaMat = REAL.fachada(new THREE.MeshStandardMaterial({ roughness: 0.85 }));
for (const k in CAP) {
  let mat = vcMat;
  if (k[0] === 'b' && k.length === 2) mat = REAL.fachada(new THREE.MeshStandardMaterial({ color: BCOL[+k[1]], roughness: 0.85 }));
  else if (k.length === 2) mat = casaMat;
  if (k === 'techo') { mat = REAL.techoReal(); mat.side = THREE.DoubleSide; }
  if (k === 'gablete') mat = new THREE.MeshStandardMaterial({ roughness: 0.9 });
  if (k === 'farol') mat = REAL.farol(vcMat); if (k === 'semA') mat = VIDA.semaforoMat('x'); if (k === 'semB') mat = VIDA.semaforoMat('y'); if (k === 'toldo') mat = VIDA.toldoMat; if (k === 'palm') mat = VIDA.palmeraMat;
  if (k === 'shrub') [GEO.shrub, mat] = REAL.arbusto();
  if (k === 'rock') [GEO.rock, mat] = REAL.roca();
  const mesh = new THREE.InstancedMesh(GEO[k], mat, CAP[k]);
  mesh.frustumCulled = false; mesh.count = 0; mesh.renderOrder = k.length === 2 || k === 'techo' ? -1 : 2; mesh.castShadow = true; mesh.receiveShadow = true; scene.add(mesh); inst[k] = { mesh, n: 0, cap: CAP[k] };
}
const M4 = new THREE.Matrix4(), QQ = new THREE.Quaternion(), V1 = new THREE.Vector3(), SC = new THREE.Vector3(), YAX = new THREE.Vector3(0, 1, 0);
const TREES = { lejos: 1, conifer: 1, broadleaf: 1, palm: 1, cactus: 1, shrub: 1 };
/* cosas que se chocan: cajas giradas (edificios) y círculos (árboles sueltos, rocas), en celdas de 40 m */
const solidos = new Map();
function solido(q, R) { for (let a = Math.floor((q.x - R) / 40); a <= Math.floor((q.x + R) / 40); a++) for (let b = Math.floor((q.z - R) / 40); b <= Math.floor((q.z + R) / 40); b++) { const k = a * 8192 + b; let l = solidos.get(k); if (!l) solidos.set(k, l = []); l.push(q); } }
function put(type, x, z, rot, sx, sy, sz, y) {
  const m = inst[type]; if (m.n >= m.cap) return;
  if (y === undefined) { y = terrainH(x, z, 8); if (y < TI.water + 0.4 || (TREES[type] && TI.snow > -0.5)) return; if (type[0] === 'b' && type.length === 2) y -= 0.8; }
  QQ.setFromAxisAngle(YAX, rot); M4.compose(V1.set(x, y, z), QQ, SC.set(sx, sy, sz)); m.mesh.setMatrixAt(m.n, M4);
  m.n++;
  if (Math.abs(x - px) < 600 && Math.abs(z - pz) < 600) { if (/^[bcg]\d$/.test(type)) solido({ x, z, c: Math.cos(rot), s: Math.sin(rot), hx: sx / 2, hz: sz / 2 }, Math.hypot(sx, sz) / 2); else if (/conifer|broadleaf|palm|cactus/.test(type)) solido({ x, z, r: 0.35 * sx }, 1); else if (type === 'rock' && sx > 0.7) solido({ x, z, r: 0.7 * sx }, sx); }
}

/* vehículos: materiales físicos; si existe assets/models/<tipo>.glb se usa ese modelo */
const VM = {
  glass: new THREE.MeshPhysicalMaterial({ color: 0x0c1519, metalness: 0.9, roughness: 0.06 }),
  tire: new THREE.MeshStandardMaterial({ color: 0x101113, roughness: 0.95 }),
  rim: new THREE.MeshStandardMaterial({ color: 0xc9ccd0, metalness: 1, roughness: 0.25 }),
  white: new THREE.MeshPhysicalMaterial({ color: 0xf1efe6, metalness: 0.2, roughness: 0.4, clearcoat: 0.8, clearcoatRoughness: 0.15 }),
  bag: new THREE.MeshStandardMaterial({ color: 0x4a3622, roughness: 0.9 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x1b1d21, roughness: 0.6, metalness: 0.4 }),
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
  if (type === 'camper') {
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
    if (color === PCOL.auto) { for (const z of [-0.35, 0.75]) rbox(1.5, 0.05, 0.06, 0.02, 0, 1.56, z, VM.dark); rbox(1.05, 0.3, 0.95, 0.1, 0, 1.74, 0.2, VM.bag); }
  }
  return g;
}
/* modelos .glb hechos con tools/blender: se cargan una sola vez y se clonan. Si falta el archivo, queda el modelo por código */
const gltfCache = {}, gltfLoads = {}, gltfPaint = {};
function loadModel(type) { return gltfLoads[type] || (gltfLoads[type] = new GLTFLoader().loadAsync(ASSETS + 'models/' + type + '.glb').then(gl => { gl.scene.traverse(o => { if (!o.isMesh) return; const m = o.material; if (/^Glass/.test(m.name)) { m.transparent = false; m.opacity = 1; m.depthWrite = true; m.color.setHex(0x0c1519); m.metalness = 0.5; m.roughness = 0.07; } REAL.ensuciar(m); }); // vidrios polarizados: reflejan y no dejan ver adentro
  return gltfCache[type] = gl.scene; }, () => null)); }
function cloneModel(type, color) { // comparte geometrías; el material "Paint" se tiñe, con una copia por color
  const m = gltfCache[type].clone(true);
  m.traverse(o => { if (!o.isMesh) return; o.castShadow = true; if (o.material.name === 'Paint') { if (!gltfPaint[color]) { const c = gltfPaint[color] = o.material.clone(); c.userData = {}; REAL.ensuciar(c); c.color.setHex(color); } o.material = gltfPaint[color]; } });
  return m;
}
/* sombra de contacto: mancha suave debajo del vehículo, para que se vea apoyado también con el cielo nublado */
const contactoMat = (() => {
  const c = document.createElement('canvas'); c.width = 64; c.height = 128; const x = c.getContext('2d'), im = x.createImageData(64, 128);
  for (let j = 0; j < 128; j++) for (let i = 0; i < 64; i++) { const u = Math.abs(i - 31.5) / 32, w = Math.abs(j - 63.5) / 64, a = clamp((1 - u) / 0.42, 0, 1), b = clamp((1 - w) / 0.2, 0, 1); im.data[(j * 64 + i) * 4 + 3] = 255 * a * a * (3 - 2 * a) * b * b * (3 - 2 * b); }
  x.putImageData(im, 0, 0);
  return new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), color: 0x000000, transparent: true, opacity: 0.62, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
})(), contactoGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
function contacto(m, ancho, largo, z) { const o = new THREE.Mesh(contactoGeo, contactoMat); o.scale.set(ancho, 1, largo); o.position.set(0, 0.06, z || 0); o.renderOrder = 6; m.add(o); return m; }
const ARCH = { auto: 'defender', camper: 'motorhome' }; // archivo .glb del vehículo del jugador
function tryModel(type, group) { // vehículo del jugador: reemplaza las piezas por código cuando el modelo está listo
  loadModel(ARCH[type]).then(src => {
    if (!src || car !== group) return;
    group.clear(); const m = modeloJugador(type); group.add(m, headlight, headlight.target);
    const ruedas = ['FL', 'FR', 'ML', 'MR', 'RL', 'RR'].map(k => m.getObjectByName('Wheel_' + k)).filter(Boolean); group.userData.partes = { ruedas, caja: ['Body', 'Luggage', 'Spare'].map(k => m.getObjectByName(k)).filter(Boolean), radio: ruedas[0] ? ruedas[0].position.y : 0.4 };
    headlight.position.z = Math.min(-1.6, new THREE.Box3().setFromObject(src).min.z - 0.05); // el faro sale de la trompa, no de adentro de la carrocería
  });
}
/* tráfico: 10 autos en trafico.glb, un nodo por auto. El número es cuánto se repite cada uno */
const AUTOS = { sedan: 5, hatchback: 5, wagon: 3, pickup: 5, suv: 3, compact: 3, minivan: 2, offroad: 2, coupe: 1, sport: 0.2 }, npcMat = {};
function autoNpc(color, cual) {
  if (!cual) { let r = Math.random() * Object.values(AUTOS).reduce((a, b) => a + b); for (cual in AUTOS) if ((r -= AUTOS[cual]) < 0) break; }
  const m = gltfCache.trafico.getObjectByName(cual).clone(true); m.position.set(0, 0, 0);
  m.traverse(o => {
    if (!o.isMesh) return; o.castShadow = true; if (!/^NpcPaint/.test(o.material.name)) return;
    const id = o.material.name + color; if (!npcMat[id]) { const c = npcMat[id] = o.material.clone(); c.userData = {}; REAL.pintarNpc(REAL.ensuciar(c), new THREE.Color(color)); } o.material = npcMat[id];
  });
  const L = new THREE.Box3().setFromObject(m).getSize(V1).z; return contacto(m, 2.5, L + 0.7);
}
function semiNpc(color) { return VIDA.camionLargo(cloneModel('reparto', color), contacto); }
const CAJAS = [0xe4e2db, 0xe4e2db, 0xe4e2db, 0xc9c5b8, 0xa9b0b4, 0x8fa3ad, 0xb9a57e];
function npcMesh(type, color, cual) {
  if (type === 'auto' && gltfCache.trafico) return autoNpc(color, cual);
  if (type === 'truck' && gltfCache.reparto) { // camión de reparto: cabina del color pedido y furgón claro
    const m = cloneModel('reparto', color), c = CAJAS[Math.floor(Math.random() * CAJAS.length)]; m.userData.largo = 6;
    m.traverse(o => { if (o.isMesh && o.material.name === 'Caja') { const id = 'Caja' + c; if (!npcMat[id]) { const q = npcMat[id] = o.material.clone(); q.userData = {}; REAL.ensuciar(q); q.color.setHex(c); } o.material = npcMat[id]; } }); return contacto(m, 2.7, 6.7);
  }
  const som = m => type === 'truck' ? contacto(m, 3, 9.6) : contacto(m, 2.4, 5);
  if (!gltfCache[type]) return som(vehicleMesh(type, color));
  const m = cloneModel(type, color), bag = m.getObjectByName('Luggage'); if (bag) bag.removeFromParent(); // el equipaje es solo del auto del jugador
  m.traverse(o => { if (o.isMesh && o.material.name === 'Accent') o.material = VM.rim; }); // y los detalles lima también
  return som(m);
}
loadModel('trafico'); loadModel('reparto');
loadModel('station').then(src => { // parador: una malla instanciada por material, todas con las mismas posiciones
  if (!src) return;
  const st = inst.station, old = st.mesh; st.parts = []; src.updateMatrixWorld(true);
  src.traverse(o => {
    if (!o.isMesh) return; if (o.material.map) REAL.sinQuemar(o.material);
    const m = new THREE.InstancedMesh(o.geometry.clone().applyMatrix4(o.matrixWorld), o.material, st.cap);
    m.instanceMatrix = old.instanceMatrix; m.count = old.count; m.frustumCulled = false; m.renderOrder = old.renderOrder; m.castShadow = m.receiveShadow = true;
    scene.add(m); st.parts.push(m);
  });
  scene.remove(old); st.mesh = st.parts[0];
});
const PCOL = { auto: 0x5d6163, camper: 0x1f6f7f }; // color del vehículo del jugador
let car = null;
const headlight = new THREE.SpotLight(0xfff1cc, 0, 170, 0.5, 0.6, 1.4);
const luzParador = new THREE.PointLight(0xffedc8, 0, 60, 1); scene.add(luzParador);

/* posprocesado: SSAO + bloom + ACES/sRGB + SMAA */
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const ssaoPass = new SSAOPass(scene, camera, innerWidth, innerHeight, 16);
ssaoPass.kernelRadius = 1.4; ssaoPass.minDistance = 0.0006; ssaoPass.maxDistance = 0.012;
{ // los planos con transparencia no deben entrar en el pase de normales del SSAO
  const orig = ssaoPass.renderOverride.bind(ssaoPass);
  ssaoPass.renderOverride = (...a) => { const oc = [grassMesh, flowerMesh, lupinos, piedras, cables, water, inst.shrub.mesh, ...bosque.mallas, ...gente.mallas], ve = oc.map(m => m.visible); for (const m of oc) m.visible = false; orig(...a); oc.forEach((m, i) => { m.visible = ve[i]; }); };
}
{ const f = ssaoPass.setSize.bind(ssaoPass); ssaoPass.setSize = (w, h) => f(Math.ceil(w / 2), Math.ceil(h / 2)); } // a media resolución: casi igual a la vista y mucho más barato
composer.addPass(ssaoPass);
const bloomPass = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.22, 0.6, 1.0);
composer.addPass(bloomPass);
composer.addPass(new OutputPass());
const smaaPass = new SMAAPass(innerWidth, innerHeight); composer.addPass(smaaPass);
const QUAL = { mode: 'auto', pr: Math.min(window.devicePixelRatio || 1, 1.5), level: isMobile ? 1 : 2, acc: 0, n: 0 };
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
let px = 0, pz = 0, v = 0, heading = 0, steer = 0; // v: velocidad hacia adelante
let vLat = 0, giroV = 0, carril = 2.3, acelX = 0, acelY = 0, cabeceo = 0, rolido = 0, camYaw = 0, golpeT = 0;
let ayuda = true; try { ayuda = localStorage.getItem('ua_ayuda') !== 'no'; } catch (e) {}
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
const latt = new Map(), TB = new Float64Array(10); // ..., [8] densidad de árboles, [9] proporción de coníferas
function lattNode(i, j) {
  const key = (i + 4000) * 8192 + (j + 2000); let n = latt.get(key);
  if (!n) { const name = biomeName(j * 0.1, i * 0.1), b = BP[name], c = new THREE.Color(GCOL[name]), q = {}, pr = BIOME[name].props; c.getHSL(q); c.setHSL(q.h - 0.02 * (q.h > 0.2), q.s * 0.62, q.l * 0.66); // tonos naturales
    const hoja = (pr.find(e => e[0] === 'broadleaf') || [0, 0])[1], con = (pr.find(e => e[0] === 'conifer') || [0, 0])[1];
    n = [b[0], b[1], b[2], b[3], b[4], c.r, c.g, c.b, Math.min(1, (hoja + con) / 9), con / (hoja + con || 1)]; latt.set(key, n); }
  return n;
}
function bpAt(x, z) { // interpola los parámetros de bioma: las fronteras son degradés de ~11 km
  const fi = (lon0 + x / kx) * 10, fj = (lat0 - z / MLATK) * 10, i = Math.floor(fi), j = Math.floor(fj), u = fi - i, v = fj - j;
  const a = lattNode(i, j), b = lattNode(i + 1, j), c = lattNode(i, j + 1), d = lattNode(i + 1, j + 1);
  for (let k = 0; k < 10; k++) TB[k] = (a[k] * (1 - u) + b[k] * u) * (1 - v) + (c[k] * (1 - u) + d[k] * u) * v;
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
/* zona piloto con datos propios (tools/geo): altura de Copernicus, suelo de ESA WorldCover, calles y edificios de OpenStreetMap.
   Reemplaza a las teselas, que en la costa de Ushuaia traen picos falsos de más de 1.000 m */
const ZONA = { d: null, w: 0, h: 0, c: 0 };
const ZSUELO = {}; // clase: [pasto, flores, color]
for (const [k, g, f, c, t] of [[10, 0.3, 0.05, 0x39421f, 1], [20, 0.6, 0.15, 0x5d6138, 0.12], [30, 0.95, 0.25, 0x61673c, 0.03], [40, 0.95, 0.2, 0x61673c, 0], [50, 0.04, 0, 0x5f5c54, 0.05], [60, 0.08, 0.03, 0x625d54, 0], [70, 0, 0, 0xdfe6ec, 0], [80, 0, 0, 0x24404a, 0], [90, 0.95, 0.1, 0x5f6838, 0.02], [95, 0.9, 0.1, 0x5f6838, 0.02], [100, 0.45, 0.2, 0x69693f, 0]]) { const q = new THREE.Color(c); ZSUELO[k] = [g, f, q.r, q.g, q.b, t, 0.06]; }
function zonaAt(lat, lon) { // deja en ZONA el peso (0 afuera, 1 adentro, degradé de ~1,5 km), la altura real y la clase de suelo
  const D = ZONA.d; ZONA.w = ZONA.c = 0; if (!D) return 0;
  const fx = (lon - D.W) / (D.E - D.W) * D.nx - 0.5, fy = (D.N - lat) / (D.N - D.S) * D.ny - 0.5, m = Math.min(fx, fy, D.nx - 2 - fx, D.ny - 2 - fy); if (!(m > 0)) return 0;
  const x = Math.floor(fx), y = Math.floor(fy), u = fx - x, v = fy - y, o = y * D.nx + x, H = D.h;
  ZONA.h = (H[o] * (1 - u) + H[o + 1] * u) * (1 - v) + (H[o + D.nx] * (1 - u) + H[o + D.nx + 1] * u) * v;
  const j = 0.45 * Math.sin(fx * 9.1 + fy * 5.3), k = 0.45 * Math.sin(fy * 8.3 - fx * 6.1); // bordes irregulares en vez de píxeles
  ZONA.c = D.c[Math.round(fy + k) * D.nx + Math.round(fx + j)] || 0;
  return ZONA.w = Math.min(1, m / 33);
}
const ocupKey = (lon, lat) => Math.floor((lon + 180) * 5880) * 1e7 + Math.floor((lat + 90) * 10000);
async function loadZona() {
  const [j, img] = await Promise.all([fetch(ASSETS + 'zonas/ushuaia.json').then(r => r.json()), new THREE.ImageLoader().loadAsync(ASSETS + 'zonas/ushuaia.png')]);
  const nx = img.width, ny = img.height, c = document.createElement('canvas'); c.width = nx; c.height = ny;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0); const p = g.getImageData(0, 0, nx, ny).data, h = new Float32Array(nx * ny), k = new Uint8Array(nx * ny);
  for (let i = 0; i < nx * ny; i++) { h[i] = (p[4 * i] * 256 + p[4 * i + 1]) / 4 - 64; k[i] = p[4 * i + 2]; }
  const [W, S_, E, N] = j.bbox;
  const calles = j.calles.map(a => a.map((q, i) => i & 1 ? S_ + q / 1e5 : W + q / 1e5)), edif = j.edif.map(b => [W + b[0] / 1e6, S_ + b[1] / 1e6, b[2] / 10, b[3] / 10, b[4] * RAD, b[5] / 10]);
  const ocup = new Set(); // celdas de ~11 m con calles o edificios: ahí no crecen árboles
  for (const c of calles) for (let i = 0; i + 3 < c.length; i += 2) { const n = Math.ceil(Math.hypot((c[i + 2] - c[i]) * 64000, (c[i + 3] - c[i + 1]) * 111000) / 8) || 1; for (let q = 0; q <= n; q++) ocup.add(ocupKey(lerp(c[i], c[i + 2], q / n), lerp(c[i + 1], c[i + 3], q / n))); }
  for (const b of edif) { const r = Math.min(3, Math.ceil(Math.max(b[2], b[3]) / 22)); for (let a = -r; a <= r; a++) for (let e = -r; e <= r; e++) ocup.add(ocupKey(b[0] + a * 0.00017, b[1] + e * 0.0001)); }
  ZONA.d = { W, S: S_, E, N, nx, ny, h, c: k, calles, edif, ocup }; ELEV.dirty = true;
}
let EXV = 1; const EXK = () => EXV;
function elevZoom() { ELEV.z = WK >= 16 ? 6 : WK >= 4 ? 8 : 10; ELEV.zc = ELEV.z - 3; EXV = Math.pow(WK, 0.25); suavizarRutas(); }
/* a escala reducida las curvas reales quedan comprimidas en esquinas: se promedia el trazado en ~80 m de juego, sin mover las puntas */
let suaveWK = 1;
function suavizarRutas() {
  if (suaveWK === WK) return; suaveWK = WK;
  for (const e of edges) {
    if (e.nseg < 3 || e.cls === 3) continue; if (!e.lon0) { if (e.len / e.nseg / WK > 60) continue; e.lon0 = e.lon; e.lat0 = e.lat; e.cum0 = e.cum; }
    if (WK === 1 || e.cum0[e.nseg] / e.nseg / WK > 60) { e.lon = e.lon0; e.lat = e.lat0; e.cum = e.cum0; e.len = e.cum[e.nseg]; continue; }
    const n = e.nseg, A = e.lon0, B = e.lat0, C = e.cum0, lon = A.slice(), lat = B.slice(), cum = new Float64Array(n + 1);
    for (let k = 1; k < n; k++) {
      const W = Math.min(80 * WK, C[k], C[n] - C[k]); let a = 0, b = 0, w = 0;
      for (let j = -8; j <= 8; j++) { const q = 1 - Math.abs(j) / 9, m = C[k] + W * j / 8; let i = k; while (i > 0 && C[i] > m) i--; while (i < n - 1 && C[i + 1] < m) i++; const f = clamp((m - C[i]) / (C[i + 1] - C[i]), 0, 1); a += q * lerp(A[i], A[i + 1], f); b += q * lerp(B[i], B[i + 1], f); w += q; }
      lon[k] = a / w; lat[k] = b / w;
    }
    for (let k = 1; k <= n; k++) cum[k] = cum[k - 1] + Math.max(1, hav(lon[k - 1], lat[k - 1], lon[k], lat[k]));
    e.lon = lon; e.lat = lat; e.cum = cum; e.len = cum[n];
  }
}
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
function elevAt(lat, lon) { const w = zonaAt(lat, lon); if (w === 1) return ZONA.h; const e = elevTesela(lat, lon); return w ? lerp(e, ZONA.h, w) : e; }
function elevTesela(lat, lon) { let e = sampleZ(lat, lon, ELEV.z); if (e !== e) e = sampleZ(lat, lon, ELEV.zc); return e !== e ? 0 : e; }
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
function elevCenterReady() { const lat = curLat(), lon = curLon(); if (zonaAt(lat, lon) === 1) return true; const c = tileOf(lat, lon, ELEV.zc), t = ELEV.tiles.get(tkey(ELEV.zc, c[0], c[1])); return !!(t && t.s === 1); }
const snowElev = () => clamp(5000 - Math.abs(lat0) * 70, 200, 5000);
const WATER0 = -12;
const waterLevel = () => ELEV.on ? (HIT && HIT.h.agua ? HIT.y - 3.2 : -0.25) : WATER0 - (1 - TB[2]) * 40;
function h0At() { return TB[0] * 0.95 * (n3(NPx / 2600, NPy / 2600, NPz / 2600) + 0.5 * n3(NPx / 1100 + 31, NPy / 1100, NPz / 1100)); }
let HIT = null; // hito cercano: { h, x, z (en la ruta), cx, cz (centro), ox, oz (hacia afuera), y, r1, r2 }
function roadYAt(x, z) {
  bpAt(x, z); noisePos(x, z); let y = Math.max(ELEV.on ? elevGame(x, z) : h0At(), waterLevel() + 1.3) + 0.3;
  return yHito(x, z, y);
}
function yHito(x, z, y) { if (HIT && !HIT.h.hondo) { const q = Math.hypot(x - HIT.cx, z - HIT.cz); if (q < HIT.r2) y = HIT.h.puente ? lerp(y, HIT.h.puente, 1 - smooth(HIT.r1 * 0.55, HIT.r2, q)) : lerp(y, HIT.y + 0.3, 1 - smooth(HIT.r1, HIT.r2, q)); }
  return y;
}
const hitoCache = new Map();
function hitoPos(h) { // punto de ruta más cercano al lugar y dirección hacia afuera, según la escala
  const key = h.id + WK; let p = hitoCache.get(key); if (p) return p;
  const sn = snapToNetwork(h.lat, h.lon); if (!sn) { hitoCache.set(key, p = { nada: 1 }); return p; }
  const { e, k } = sn, c = Math.cos(e.lat[k] * RAD), dir = (a, b) => { const x = (e.lon[b] - e.lon[a]) * c, z = -(e.lat[b] - e.lat[a]), l = Math.hypot(x, z) || 1; return [x / l, z / l]; };
  const a = dir(Math.max(0, k - 1), Math.max(1, k)), b = dir(Math.min(e.nseg - 1, k), Math.min(e.nseg, k + 1)); let tx = a[0] + b[0], tz = a[1] + b[1]; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
  const vx = (h.lon - e.lon[k]) * c, vz = -(h.lat - e.lat[k]), fin = (k === 0 && nodeEdges[e.a].length < 2) || (k === e.nseg && nodeEdges[e.b].length < 2), sg = Math.sign(-vx * tz + vz * tx) || 1;
  const [ox, oz] = fin ? (k ? [tx, tz] : [-tx, -tz]) : [-tz * sg, tx * sg]; // si la ruta termina ahí, el lugar queda de frente
  p = { lat: e.lat[k], lon: e.lon[k], ox, oz }; hitoCache.set(key, p); return p;
}
function buscarHito() { // devuelve true si cambió el hito activo
  let c = null, bd = 5200; for (const h of HITOS) { const p = hitoPos(h); if (p.nada) continue; const d = Math.hypot(LX(p.lon) - px, LZ(p.lat) - pz) - (HIT && HIT.h === h ? 800 : 0); if (d < bd) { bd = d; c = h; } }
  const antes = HIT && HIT.h; HIT = null; if (!c) return !!antes;
  const p = hitoPos(c), x = LX(p.lon), z = LZ(p.lat), y = roadYAt(x, z) - 0.3; HIT = { h: c, x, z, ox: p.ox, oz: p.oz, cx: x + p.ox * c.sep, cz: z + p.oz * c.sep, y, r1: c.plano[0], r2: c.plano[1] }; return antes !== c;
}
const lugares3D = new Map(); let lugar3D = null;
function ponerLugar() { // arma o acomoda el modelo del hito activo
  if (lugar3D) scene.remove(lugar3D); lugar3D = null; if (!HIT) return; const h = HIT.h;
  if (h.puente) { // sigue la ruta real, un punto cada 10 m
    const g = px, q = pz; px = HIT.x; pz = HIT.z; const n = findNav(300); px = g; pz = q; if (!n) return; const lado = d => { const o = [], st = { eid: n.eid, i: n.i, u: n.u, dir: d }; for (let k = 0; k < 42; k++) { advance(st, k ? 10 : 0.01, straightest); if (st.lost || st.end) break; o.push({ x: st.x, y: st.y, z: st.z, tx: st.tx * d, tz: st.tz * d }); } return o; };
    const a = lado(-1), b = lado(1), m = Math.min(a.length, b.length); if (m < 20) return; lugar3D = puente([...a.slice(1, m).reverse(), ...b.slice(0, m)], ROADW[n.e.cls]); scene.add(lugar3D); return;
  }
  lugar3D = lugares3D.get(h.id); if (!lugar3D) lugares3D.set(h.id, lugar3D = new THREE.Group().add(h.armar())); // el grupo de afuera orienta; el de adentro puede tener su propio giro
  lugar3D.position.set(HIT.cx, HIT.y, HIT.cz); lugar3D.rotation.y = Math.atan2(-HIT.oz, HIT.ox); scene.add(lugar3D);
}

/* campo de distancia a la ruta (grueso, 50 m) y puntos finos de ruta (cada ~5 m) */
const DFN = 288, DFC = 50, DF = new Float32Array(DFN * DFN); let DY = new Float32Array(DFN * DFN), DY2 = new Float32Array(DFN * DFN); const DYn = new Uint16Array(DFN * DFN); /* DY: cuánto sube o baja el terreno para acompañar a la ruta más cercana */ let dfx = 0, dfz = 0, dfReady = false;
let RPn = 0, RPx = new Float32Array(1), RPz = RPx, RPy = RPx, RPw = RPx, RPgx = RPx, RPgz = RPx, RPc = new Int8Array(1); const RPH = new Map();
const RPR = 3700; // radio con la ruta exacta: cubre hasta el último árbol que se planta (esquina de 2.400 m) más lo que se avanza entre recálculos
const NR = { d: 0, y: 0, bajo: 0 }; // bajo: la ruta más baja de las cercanas, para que en un cruce el suelo no tape ninguna
function rebuildRoadFields() {
  dfx = px; dfz = pz; DF.fill(1e6); DY.fill(0); DYn.fill(0);
  const half = DFN * DFC / 2;
  let cnt = 0; for (const p of pieces.values()) cnt += Math.ceil(p.len / 5) + p.n + 2;
  RPx = new Float32Array(cnt); RPz = new Float32Array(cnt); RPy = new Float32Array(cnt); RPw = new Float32Array(cnt); RPgx = new Float32Array(cnt); RPgz = new Float32Array(cnt); RPc = new Int8Array(cnt); RPn = 0; RPH.clear();
  for (const p of pieces.values()) {
    const hw = ROADW[p.e.cls] / 2, near = !(px < p.minx - RPR || px > p.maxx + RPR || pz < p.minz - RPR || pz > p.maxz + RPR);
    for (let k = 0; k < p.n; k++) {
      const x1 = p.xs[k], z1 = p.zs[k], x2 = p.xs[k + 1], z2 = p.zs[k + 1], m = Math.max(1, Math.ceil(p.sl[k] / 40));
      for (let j = 0; j <= m; j++) { const gx = Math.floor((lerp(x1, x2, j / m) - dfx + half) / DFC), gz = Math.floor((lerp(z1, z2, j / m) - dfz + half) / DFC); if (gx >= 0 && gz >= 0 && gx < DFN && gz < DFN) { const c = gz * DFN + gx; DF[c] = 0; DY[c] += lerp(p.dy[k], p.dy[k + 1], j / m); DYn[c]++; } }
      if (!near || segDist(px, pz, x1, z1, x2, z2) > RPR) continue;
      const m2 = Math.max(1, Math.ceil(p.sl[k] / 5));
      for (let j = 0; j < m2; j++) {
        const t = j / m2, x = lerp(x1, x2, t), z = lerp(z1, z2, t), i = RPn++;
        RPx[i] = x; RPz[i] = z; RPy[i] = lerp(p.ys[k], p.ys[k + 1], t); RPw[i] = hw; RPc[i] = p.e.cls; { const g = (p.ys[k + 1] - p.ys[k]) / (p.sl[k] * p.sl[k]); RPgx[i] = (x2 - x1) * g; RPgz[i] = (z2 - z1) * g; }
        const key = (Math.floor(x / 64) + 2048) * 4096 + Math.floor(z / 64) + 2048; let arr = RPH.get(key); if (!arr) RPH.set(key, arr = []); arr.push(i);
      }
    }
  }
  const D1 = DFC, D2 = DFC * 1.4142;
  for (let i = 0; i < DFN * DFN; i++) if (DYn[i] > 1) DY[i] /= DYn[i];
  const paso = (i, j, c) => { const d = DF[j] + c; if (d < DF[i]) { DF[i] = d; DY[i] = DY[j]; } };
  for (let z = 0; z < DFN; z++) for (let x = 0; x < DFN; x++) { const i = z * DFN + x; if (x > 0) paso(i, i - 1, D1); if (z > 0) { paso(i, i - DFN, D1); if (x > 0) paso(i, i - DFN - 1, D2); if (x < DFN - 1) paso(i, i - DFN + 1, D2); } }
  for (let z = DFN - 1; z >= 0; z--) for (let x = DFN - 1; x >= 0; x--) { const i = z * DFN + x; if (x < DFN - 1) paso(i, i + 1, D1); if (z < DFN - 1) { paso(i, i + DFN, D1); if (x < DFN - 1) paso(i, i + DFN + 1, D2); if (x > 0) paso(i, i + DFN - 1, D2); } }
  for (let q = 0; q < 6; q++) { // sin saltos a mitad de camino entre dos rutas
    DY2.set(DY); for (let z = 1; z < DFN - 1; z++) for (let x = 1; x < DFN - 1; x++) { const i = z * DFN + x, f = DF[i] < 50 ? 0.25 : 1; DY2[i] = lerp(DY[i], (DY[i] * 2 + DY[i - 1] + DY[i + 1] + DY[i - DFN] + DY[i + DFN]) / 6, f); } [DY, DY2] = [DY2, DY];
  }
  dfReady = true; sueloV++; buscarExplanadas(); buscarCiudades();
}
function dySample(x, z) { // desplazamiento del terreno, que se apaga lejos de la ruta: cuanto más grande, más tendida la ladera
  const half = DFN * DFC / 2, fx = (x - dfx + half) / DFC - 0.5, fz = (z - dfz + half) / DFC - 0.5; if (!dfReady || fx < 0 || fz < 0 || fx >= DFN - 1 || fz >= DFN - 1) return 0;
  const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, o = j * DFN + i, y = (DY[o] * (1 - u) + DY[o + 1] * u) * (1 - v) + (DY[o + DFN] * (1 - u) + DY[o + DFN + 1] * u) * v; if (Math.abs(y) < 0.05) return 0;
  const d = (DF[o] * (1 - u) + DF[o + 1] * u) * (1 - v) + (DF[o + DFN] * (1 - u) + DF[o + DFN + 1] * u) * v; return y * (1 - smooth(40, 200 + 3 * Math.abs(y), d));
}
function dfSample(x, z) {
  const half = DFN * DFC / 2, fx = (x - dfx + half) / DFC - 0.5, fz = (z - dfz + half) / DFC - 0.5;
  if (!dfReady || fx < 0 || fz < 0 || fx >= DFN - 1 || fz >= DFN - 1) return 3000;
  const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, o = j * DFN + i;
  return Math.min(3000, (DF[o] * (1 - u) + DF[o + 1] * u) * (1 - v) + (DF[o + DFN] * (1 - u) + DF[o + DFN + 1] * u) * v);
}
function nearRoad(x, z) { // punto de ruta más cercano. La altura es un promedio por distancia: sin saltos donde cambia cuál es el más cercano
  const cx = Math.floor(x / 64), cz = Math.floor(z / 64); let best = -1, bd = 64 * 64, bajo = 1e9, sy = 0, sw = 0;
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
    const arr = RPH.get((cx + a + 2048) * 4096 + cz + b + 2048); if (!arr) continue;
    for (let q = 0; q < arr.length; q++) {
      const i = arr[q], dx = x - RPx[i], dz = z - RPz[i], d = dx * dx + dz * dz; if (d >= 4096) continue; if (d < bd) { bd = d; best = i; }
      const y = RPy[i] + clamp(dx * RPgx[i] + dz * RPgz[i], -1.5, 1.5), f = 1 - d / 4096, w = f * f / ((d + 2) * (d + 2) * (d + 2)); sy += y * w; sw += w;
      const e = Math.sqrt(d) - 9, c = e > 0 ? y + e * e * 0.12 : y; if (c < bajo) bajo = c;
    }
  }
  NR.d = Math.sqrt(bd); if (best >= 0) { NR.y = sy / sw; NR.bajo = Math.min(NR.y, bajo); } return best;
}
/* altura del terreno. cell = tamaño de celda del nivel que la pide (8 = detalle máximo) */
const TI = { zc: 0, h: 0, d: 0, mt: 0, snow: -9, water: 0, hw: 5, cls: -1, ry: 0, onRoad: false, urb: 0, cua: 0 };
/* ciudades: una cuadrícula de manzanas de CIU.P metros, alineada con la ruta que pasa por el centro (que hace de avenida, en y = 0).
   El dibujo del suelo (calles, veredas, sendas) lo hace sueloReal con las mismas medidas */
const CIU = { P: 112, a: null, x: 0, z: 0, c: 1, s: 0, l: [] };
function gridDe(m) { // origen y dirección de la cuadrícula de una ciudad
  const sn = m.c.red || (m.c.red = snapToNetwork(m.c.lat, m.c.lon) || {}), g = { x: m.x, z: m.z, c: 1, s: 0 }; if (!sn.e) return g;
  const { e, k } = sn, a = Math.max(0, k - 1), b = Math.min(e.nseg, k + 1), tx = LX(e.lon[b]) - LX(e.lon[a]), tz = LZ(e.lat[b]) - LZ(e.lat[a]), l = Math.hypot(tx, tz); if (l) { g.c = tx / l; g.s = tz / l; }
  if (Math.hypot(LX(e.lon[k]) - m.x, LZ(e.lat[k]) - m.z) < m.r) { g.x = LX(e.lon[k]); g.z = LZ(e.lat[k]); } return g;
}
function buscarCiudades() {
  const lat = curLat(), lon = curLon(), CK = Math.sqrt(WK); CIU.l = nearPlaces(lat, lon, WK > 5 ? 2 : 1).map(c => ({ c, x: LX(c.lon), z: LZ(c.lat), r: c.r * CK / WK, pop: c.pop })).filter(q => Math.hypot(q.x - px, q.z - pz) < q.r + 3500);
  let m = null, bv = 0; for (const q of CIU.l) { const f = (1.25 - Math.hypot(q.x - px, q.z - pz) / (q.r + 1500)) * Math.sqrt(q.pop + 20) * (q.c === CIU.a ? 1.6 : 1); if (f > bv) { bv = f; m = q; } }
  if (!m) { CIU.a = null; REAL.URB.value.z = 0; return; } CIU.a = m.c; const G0 = gridDe(m), tx = G0.c, tz = G0.s; CIU.x = G0.x; CIU.z = G0.z;
  if (CIU.pais !== m.c.country) { CIU.pais = m.c.country; const G = CIU.reg = VIDA.regionDe(CIU.pais); G.torres.forEach((c, i) => inst['b' + i].mesh.material.color.setHex(c)); G.col = G.col || G.casas.map(c => new THREE.Color(c)); REAL.REG.value.set(G.vidrio, G.ladrillo); }
  CIU.sem = Math.round(m.c.lat * 100) * 131 + Math.round(m.c.lon * 100); CIU.c = tx; CIU.s = tz; /* sem: cada ciudad con su propia distribución */ REAL.CIU.value.set(CIU.x, CIU.z, tx, tz); REAL.URB.value.set(m.x, m.z, urbEn(m.x, m.z) > 0 ? m.r : 0, smooth(60, 700, m.pop));
}
const medioAncho = k => k === 0 ? 13 : k % 4 === 0 ? 10 : 7, esPlaza = (i, j) => ((i * 7 + j * 13) % 19 + 19) % 19 === 0;
const VER = 4; // ancho de vereda
function urbEn(x, z) { let f = 0; for (const q of CIU.l) { const g = 1 - Math.hypot(x - q.x, z - q.z) / q.r; if (g > f) f = g; } return f && WK === 1 && zonaAt(lat0 - z / MLATK, lon0 + x / kx) > 0 ? 0 : f; }
/* qué hay en ese punto de la cuadrícula: 0 calle, 1 vereda, 2 manzana, 3 plaza */
function enCuadra(x, z) {
  const dx = x - CIU.x, dz = z - CIU.z, u = dx * CIU.c + dz * CIU.s, w = -dx * CIU.s + dz * CIU.c, P = CIU.P, i = Math.round(u / P), j = Math.round(w / P), m = Math.min(Math.abs(u - i * P) - medioAncho(i), Math.abs(w - j * P) - medioAncho(j));
  return m < 0 ? 0 : m < VER ? 1 : esPlaza(Math.floor(u / P), Math.floor(w / P)) ? 3 : 2;
}

/* explanadas: el suelo se nivela en cada parador, siguiendo la pendiente de la ruta. En coordenadas del parador, u va a lo largo de la ruta y w se aleja de ella */
let sueloV = 0; // cambia cada vez que se rehace el terreno
const EXPL = [], EX = { u: 25, w0: -24.5, w1: 21 };
function buscarExplanadas() {
  EXPL.length = 0;
  for (const p of pieces.values()) for (const s of paradores(p.e)) if (s >= p.e.cum[p.i] && s < p.e.cum[p.i + 1]) {
    const f0 = (s - p.e.cum[p.i]) / (p.e.cum[p.i + 1] - p.e.cum[p.i]) * p.n, k = clamp(Math.floor(f0), 0, p.n - 1), f = f0 - k, tx = (p.xs[k + 1] - p.xs[k]) / p.sl[k], tz = (p.zs[k + 1] - p.zs[k]) / p.sl[k], off = ROADW[p.e.cls] / 2 + 24;
    EXPL.push({ x: lerp(p.xs[k], p.xs[k + 1], f) - tz * off, z: lerp(p.zs[k], p.zs[k + 1], f) + tx * off, tx, tz, y: lerp(p.ys[k], p.ys[k + 1], f), g: clamp((p.ys[k + 1] - p.ys[k]) / p.sl[k], -0.09, 0.09) });
  }
}
function terrainH(x, z, cell) {
  bpAt(x, z); noisePos(x, z);
  const real = ELEV.on, h0 = real ? elevGame(x, z) : h0At(); TI.water = waterLevel(); TI.cls = -1; TI.onRoad = false; TI.pl = 0; TI.urb = CIU.l.length ? urbEn(x, z) : 0;
  const zw = real ? ZONA.w : 0, zc = zw > 0.5 ? (ZONA.c === 80 && h0 > -0.6 && h0 < 4 ? 60 : ZONA.c) : 0, zs = ZSUELO[zc]; TI.zc = zc;
  if (zs) for (let k = 0; k < 7; k++) TB[3 + k] = zs[k];
  let d = dfSample(x, z), rp = -1;
  if (cell <= 24 && d < 135) { rp = nearRoad(x, z); d = rp >= 0 ? NR.d : Math.max(d, 64); }
  const hw = rp >= 0 ? RPw[rp] : 5;
  let mt = 0; const mask = smooth(Math.max(45, 1.5 * cell), real ? 600 : 1000, d);
  if ((real || TB[1] > 1) && mask > 0 && zw < 1) { // en la zona piloto el dato real ya trae los riscos
    let r1 = 1 - Math.abs(n3(NPx / 1400, NPy / 1400, NPz / 1400)); r1 *= r1;
    const r2 = 1 - Math.abs(n3(NPx / 520 + 3, NPy / 520, NPz / 520));
    const m = Math.max(0, (r1 + 0.45 * r2 * r2 * r1 + 0.03 * n3(NPx / 150, NPy / 150 + 7, NPz / 150) + 0.05) / 1.4);
    if (real) { // el relieve grande viene de los datos; el ruido solo agrega riscos donde la pendiente real es fuerte
      const sl = Math.hypot(elevGame(x + 160, z) - elevGame(x - 160, z), elevGame(x, z + 160) - elevGame(x, z - 160)) / 320;
      mt = 170 * smooth(0.05, 0.32, sl) * mask * m * (1 - zw);
    } else mt = TB[1] * mask * m * (0.3 + 0.7 * smooth(-0.25, 0.45, n3(NPx / 5200 + 11, NPy / 5200, NPz / 5200)));
  }
  TI.snow = real ? (h0 * WK / EXK() + mt * 0.8 - snowElev()) / 350 : (mt - snowLine()) / 70;
  if (zc === 70) TI.snow = Math.max(TI.snow, 0.9);
  let h = h0 + mt; const sube = dySample(x, z);
  if (sube) { const w = TI.water, seco = h > w + 0.5; h += sube; if (seco) h = Math.max(h, w + 0.8); else if (sube > 0 && d > 60) h = Math.min(h, Math.max(h - sube, w - 0.5)); } // ni inventa lagunas ni seca el mar
  if (cell <= 24) h += (n3(NPx / 95 + 5, NPy / 95, NPz / 95) * 1.7 + n3(NPx / 30, NPy / 30 + 9, NPz / 30) * 0.5) * smooth(5, 50, d - hw) * (1 - 0.7 * zw);
  let fin = hw + (WK > 1 ? 56 : 28); // talud: más largo a escala reducida, donde el relieve es más abrupto
  let sinTalud = 1;
  if (HIT) { const q = Math.hypot(x - HIT.cx, z - HIT.cz), H_ = HIT.h; if (q < HIT.r2) {
    const k = 1 - smooth(HIT.r1, HIT.r2, q); h = lerp(h, H_.puente ? -16 : HIT.y - (H_.hondo || 0), k); mt *= 1 - k; TB[8] *= 1 - k; TI.snow = lerp(TI.snow, H_.sal ? 2 : -3, k); if (H_.puente) sinTalud = smooth(HIT.r1 * 0.8, HIT.r1, q);
    if (H_.tierra) for (let c = 0; c < 3; c++) TB[5 + c] = lerp(TB[5 + c], H_.tierra[c], k); } }
  if (TI.urb > 0) { const k = smooth(0.03, 0.12, TI.urb), q = k > 0.3 ? enCuadra(x, z) : 2; TB[3] = q === 3 ? 0.9 : TB[3] * (1 - k); TB[4] = q === 3 ? 0.12 : TB[4] * (1 - k); TB[8] *= 1 - k; TI.cua = q; }
  for (const q of EXPL) {
    const dx = x - q.x, dz = z - q.z; if (dx * dx + dz * dz > 9000) continue; const u = dx * q.tx + dz * q.tz, w = -dx * q.tz + dz * q.tx, fu = Math.abs(u) - EX.u, fw = Math.max(EX.w0 - w, w - EX.w1), a = Math.hypot(Math.max(0, fu), Math.max(0, fw)), k = 1 - smooth(10, WK > 1 ? 46 : 38, a); if (k <= 0) continue;
    const y = q.y + q.g * clamp(u, -40, 40); h = lerp(h, y - 0.4, k); mt *= 1 - k; TB[8] *= 1 - k; fin = lerp(fin, hw + 28, k);
    TI.pl = clamp(-Math.max(fu, fw) / 1.5, 0, 1); TI.py = y; if (TI.pl > 0) TB[3] = TB[4] = 0; break;
  }
  if (rp >= 0 && d < fin && sinTalud > 0) { const t = smooth(hw + Math.max(1.5, Math.min(1.45 * cell, 24)), fin, d); // plano hasta una celda más allá del borde: ningún triángulo cruza la ruta
    h = lerp(h, (NR.bajo - 0.45) * (1 - t) + h * t, sinTalud); TI.cls = RPc[rp]; TI.ry = NR.y; TI.onRoad = d < hw + 1.5; }
  TI.h = h; TI.d = d; TI.mt = mt; TI.hw = hw; return h;
}
function groundY(x, z) {
  const h = terrainH(x, z, 8); if (TI.pl > 0) { const y = TI.cls >= 0 ? lerp(TI.ry, TI.py, smooth(TI.hw + 11.6, TI.hw + 28, TI.d)) : TI.py; return lerp(TI.cls >= 0 && TI.d < TI.hw + 2.4 ? TI.ry : h, y, TI.pl); } // playa del parador: del asfalto se entra sin escalón
  return TI.cls >= 0 && TI.d < TI.hw + 2.4 ? lerp(TI.ry, h, clamp((TI.d - TI.hw) / 2.4, 0, 1)) : h; // del asfalto al campo se baja por la banquina, sin escalón
}
const snowLine = () => clamp(900 - Math.abs(lat0) * 15, 120, 900);

/* malla del terreno: 4 niveles concéntricos, cada uno 3 veces más grueso que el anterior */
const TN = isMobile ? 64 : 96;
const terrainMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 });
const C_ROCK = new THREE.Color(0x6a645b), C_SNOW = new THREE.Color(0xe6ecf1), C_SAND = new THREE.Color(0x7c7566), C_DIRT = new THREE.Color(0x655c4c), C_ALP = new THREE.Color(0x5f6440), C_BED = new THREE.Color(0x2c3a36);
REAL.sueloReal(terrainMat);
const LV = [8, 24, 72, 216].map((cell, idx) => {
  const n = TN, nv = (n + 1) * (n + 1), geo = new THREE.BufferGeometry(), peso = new Float32Array(nv * 4), urb = new Float32Array(nv), pos = new Float32Array(nv * 3), col = new Float32Array(nv * 3), index = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1; index.push(a, c, b, b, c, d); }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setAttribute('peso', new THREE.BufferAttribute(peso, 4)); geo.setAttribute('urb', new THREE.BufferAttribute(urb, 1)); geo.setIndex(index);
  const mesh = new THREE.Mesh(geo, terrainMat); mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.renderOrder = idx * 0.01; scene.add(mesh);
  return { idx, cell, n, half: n * cell / 2, geo, pos, col, peso, urb, mesh, cx: 1e9, cz: 1e9, H: new Float32Array(nv), A: new Float32Array(nv * 10) };
});
function snapOf(L) { return 2 * L.cell; }
function buildLevel(L) {
  const c = L.cell, n = L.n, n1 = n + 1, sn = snapOf(L), cx = Math.round(px / sn) * sn, cz = Math.round(pz / sn) * sn; L.cx = cx; L.cz = cz;
  const H = L.H, A = L.A, pos = L.pos, col = L.col, snow = snowLine();
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
    const x = cx + (i - n / 2) * c, z = cz + (j - n / 2) * c, o = j * n1 + i;
    H[o] = terrainH(x, z, c); L.urb[o] = TI.urb; const a = o * 10; A[a + 8] = TB[8]; A[a + 9] = TB[3]; A[a] = TI.d; A[a + 1] = TI.snow; A[a + 2] = TI.water; A[a + 3] = TI.cls; A[a + 4] = TI.hw; A[a + 5] = TB[5]; A[a + 6] = TB[6]; A[a + 7] = TB[7];
  }
  const F = L.idx > 0 ? LV[L.idx - 1] : null, sink = F ? F.half - (snapOf(L) + snapOf(F)) / 2 - c : -1;
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
    const x = cx + (i - n / 2) * c, z = cz + (j - n / 2) * c, o = j * n1 + i, a = o * 10, h = H[o];
    const sx = (H[j * n1 + Math.min(n, i + 1)] - H[j * n1 + Math.max(0, i - 1)]) / (2 * c), sz = (H[Math.min(n, j + 1) * n1 + i] - H[Math.max(0, j - 1) * n1 + i]) / (2 * c), slope = Math.hypot(sx, sz);
    const d = A[a], sn = A[a + 1], w = A[a + 2], cls = A[a + 3], hw = A[a + 4];
    const lum = 1 + 0.09 * Math.sin(x * 0.011 + z * 0.007) + 0.06 * Math.sin(x * 0.047 - z * 0.039);
    let r = A[a + 5] * lum, g = A[a + 6] * lum, b = A[a + 7] * lum, t, pb = smooth(0.25, 0.8, A[a + 8]), pr = 0, pg = (1 - smooth(0.04, 0.4, A[a + 9])) * (1 - pb), pn = 0; // pesos: bosque, roca, grava, nieve
    t = smooth(-1.5, 0.2, sn) * 0.7; r += (C_ALP.r - r) * t; g += (C_ALP.g - g) * t; b += (C_ALP.b - b) * t;
    t = smooth(0.42, 0.8, slope); pr = t; r += (C_ROCK.r - r) * t; g += (C_ROCK.g - g) * t; b += (C_ROCK.b - b) * t;
    t = smooth(0, 1, sn + 0.4 * Math.sin(x * 0.02) * Math.cos(z * 0.017)) * (1 - 0.6 * smooth(0.9, 1.5, slope)); pn = t; r += (C_SNOW.r - r) * t; g += (C_SNOW.g - g) * t; b += (C_SNOW.b - b) * t;
    if (h < w + 1.1) { t = smooth(w + 1.1, w + 0.2, h); pg = Math.max(pg, t); r += (C_SAND.r - r) * t; g += (C_SAND.g - g) * t; b += (C_SAND.b - b) * t; t = smooth(w - 0.3, w - 3, h); r += (C_BED.r - r) * t; g += (C_BED.g - g) * t; b += (C_BED.b - b) * t; }
    if (cls >= 0 && d < hw + 7) { t = (1 - smooth(hw + 0.5, hw + 7, d)) * (cls === 2 ? 0.95 : 0.7); pg = Math.max(pg, t); r += (C_DIRT.r - r) * t; g += (C_DIRT.g - g) * t; b += (C_DIRT.b - b) * t; }
    { const q = L.peso, k = o * 4; q[k + 3] = pn; q[k + 1] = pr * (1 - pn); q[k + 2] = pg * (1 - pr) * (1 - pn); q[k] = Math.min(pb, 1 - pg) * (1 - pr) * (1 - pn); }
    let y = h - 0.4 * L.idx; if (F && Math.abs(x - cx) < sink && Math.abs(z - cz) < sink) y -= 3000; // bien abajo: en un valle angosto, un triángulo de 216 m apenas hundido asoma sobre la ruta
    pos[o * 3] = x; pos[o * 3 + 1] = y; pos[o * 3 + 2] = z; col[o * 3] = r; col[o * 3 + 1] = g; col[o * 3 + 2] = b;
  }
  L.geo.attributes.position.needsUpdate = true; L.geo.attributes.color.needsUpdate = L.geo.attributes.peso.needsUpdate = L.geo.attributes.urb.needsUpdate = true; L.geo.computeVertexNormals();
}
let terrainForce = true;
function terrainReset() { terrainForce = true; for (const L of LV) L.cx = 1e9; grassReset(); bosque.reset(); }
function updateTerrain() {
  for (const L of LV) {
    const sn = snapOf(L); if (Math.round(px / sn) * sn === L.cx && Math.round(pz / sn) * sn === L.cz) continue;
    buildLevel(L); if (!terrainForce) return;
  }
  terrainForce = false;
}
/* agua: un plano a la altura de los lagos; se ve donde el terreno queda por debajo */
const water = new THREE.Mesh(new THREE.PlaneGeometry(22000, 22000).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x0e2a33, roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.94, depthWrite: false }));
REAL.aguaReal(water.material); water.renderOrder = 0.6; water.frustumCulled = false; scene.add(water);

/* pasto y flores: mechones instanciados alrededor del jugador, con viento en el shader */
const GRK = isMobile ? 10 : 16, GRC = 8, GRPER = isMobile ? 60 : 150, FLPER = isMobile ? 4 : 8;
const grassTime = { value: 0 }, grassPos = { value: new THREE.Vector2() };
function windMat(mat, amp) {
  mat.onBeforeCompile = sh => { sh.uniforms.uTime = grassTime; sh.uniforms.uPos = grassPos;
    sh.vertexShader = 'uniform float uTime; uniform vec2 uPos;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
#ifdef USE_INSTANCING
  transformed *= 1.0 - smoothstep(0.55, 1.0, distance(instanceMatrix[3].xz, uPos) / ${(GRK * GRC / 2).toFixed(1)}); // se achica hacia el borde: sin corte
  float gw = position.y * position.y; float gp = instanceMatrix[3].x * 0.21 + instanceMatrix[3].z * 0.17;
  transformed.x += (sin(uTime * 1.6 + gp) + 0.5 * sin(uTime * 3.1 + gp * 1.7)) * ${amp.toFixed(2)} * gw;
  transformed.z += cos(uTime * 1.3 + gp * 1.3) * ${(amp * 0.6).toFixed(2)} * gw;
#endif`); };
  { const v = mat.onBeforeCompile; mat.onBeforeCompile = sh => { v(sh); if (amp) sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize(vNormal);'); }; } // la hoja se ilumina igual de los dos lados
  mat.customProgramCacheKey = () => 'viento' + amp; return mat;
}
function tuftGeo() {
  const P = [], C = [], N = [], blades = 24;
  for (let i = 0; i < blades; i++) {
    const a = i / blades * 6.283 + hash(i, 3, 1) * 0.9, ca = Math.cos(a), sa = Math.sin(a), bx = ca * 0.42 * hash(i, 5, 2), bz = sa * 0.42 * hash(i, 6, 2);
    const h = 0.14 + 0.3 * hash(i, 7, 3), w = 0.0045 + 0.005 * hash(i, 8, 4), lean = (0.35 + 0.6 * hash(i, 9, 5)) * h, px_ = -sa * w, pz_ = ca * w;
    const v = (ox, oz, y, k) => [bx + ca * lean * k + ox, y, bz + sa * lean * k + oz];
    const bl = v(-px_, -pz_, 0, 0), br = v(px_, pz_, 0, 0), ml = v(-px_ * 0.7, -pz_ * 0.7, h * 0.55, 0.35), mr = v(px_ * 0.7, pz_ * 0.7, h * 0.55, 0.35), tip = v(0, 0, h, 1);
    for (const [q, sh] of [[bl, 0.7], [br, 0.7], [mr, 1.1], [bl, 0.7], [mr, 1.1], [ml, 1.1], [ml, 1.1], [mr, 1.1], [tip, 1.6]]) { P.push(...q); C.push(sh, sh, sh); N.push(0, 1, 0); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); return g;
}
/* flores: el pétalo toma el color de cada planta (tinte 1); tallo, hojas y centro tienen color propio */
function florGeo(armar) {
  const P = [], C = [], N = [], T = [], tri = (a, b, c, col, t) => { for (const q of [a, b, c]) { P.push(...q); C.push(...col); N.push(0, 1, 0); T.push(t); } };
  armar(tri, (a, b, w, col) => { for (const [x, z] of [[w, 0], [0, w]]) { tri([a[0] - x, a[1], a[2] - z], [a[0] + x, a[1], a[2] + z], [b[0] + x, b[1], b[2] + z], col, 0); tri([a[0] - x, a[1], a[2] - z], [b[0] + x, b[1], b[2] + z], [b[0] - x, b[1], b[2] - z], col, 0); } });
  const g = new THREE.BufferGeometry(); for (const [k, v, n] of [['position', P, 3], ['color', C, 3], ['normal', N, 3], ['aT', T, 1]]) g.setAttribute(k, new THREE.Float32BufferAttribute(v, n)); return g;
}
const VTALLO = [0.09, 0.16, 0.045], VHOJA = [0.075, 0.15, 0.05];
const margaritaGeo = () => florGeo((tri, tallo) => { // mata de margaritas
  for (let i = 0; i < 6; i++) {
    const a = i * 2.4, r = 0.05 + 0.12 * hash(i, 1, 41), h = 0.17 + 0.17 * hash(i, 2, 41), x = Math.cos(a) * r, z = Math.sin(a) * r, R = 0.024 + 0.012 * hash(i, 3, 41), ix = Math.cos(a) * 0.4, iz = Math.sin(a) * 0.4; tallo([x * 0.3, 0, z * 0.3], [x, h, z], 0.0022, VTALLO);
    const p = (b, q, y) => { const u = Math.cos(b) * q, v = Math.sin(b) * q; return [x + u, h + y - (u * ix + v * iz), z + v]; };
    for (let k = 0; k < 9; k++) { const b = k / 9 * 6.283 + i, w = 0.3, l = 0.85 + 0.15 * (k % 2); tri(p(b, R * 0.2, 0), p(b - w, R * 0.8, 0.003), p(b, R * l * 1.15, 0.001), [l, l, l], 1); tri(p(b, R * 0.2, 0), p(b, R * l * 1.15, 0.001), p(b + w, R * 0.8, 0.003), [l, l, l], 1); }
    for (let k = 0; k < 5; k++) tri(p(0, 0, 0.008), p((k + 1) * 1.2566, R * 0.36, 0.004), p(k * 1.2566, R * 0.36, 0.004), [0.75, 0.42, 0.03], 0);
  }
  for (let i = 0; i < 12; i++) { const a = i * 2.1, l = 0.09 + 0.07 * hash(i, 4, 41), c = Math.cos(a), d = Math.sin(a); tri([c * 0.02 - d * 0.012, 0.01, d * 0.02 + c * 0.012], [c * 0.02 + d * 0.012, 0.01, d * 0.02 - c * 0.012], [c * l, 0.05 + 0.07 * hash(i, 5, 41), d * l], VHOJA, 0); }
});
const lupinoGeo = () => florGeo((tri, tallo) => { // lupino: espigas de flores apretadas y hojas en abanico
  for (let s = 0; s < 3; s++) {
    const a = s * 2.1, x = Math.cos(a) * 0.1, z = Math.sin(a) * 0.1, H = [0.78, 0.62, 0.5][s], h0 = H * 0.48, n = 13; tallo([x * 0.3, 0, z * 0.3], [x, H, z], 0.005, VTALLO);
    for (let k = 0; k < n; k++) { const f = k / (n - 1), y = lerp(h0, H, f), r = 0.05 * (1 - f * 0.82), l = 0.7 + 0.45 * f; for (let q = 0; q < 6; q++) { const b = q * 1.047 + k * 0.6, c = Math.cos(b), d = Math.sin(b), w = 0.42 * r, u = 0.021 * (1 - 0.5 * f), A = [x + c * r * 0.25, y, z + d * r * 0.25], Z = [x + c * r, y + u * 1.4, z + d * r], m = [x + c * r * 0.8 - d * w, y + u * 0.1, z + d * r * 0.8 + c * w], o = [x + c * r * 0.8 + d * w, y + u * 0.1, z + d * r * 0.8 - c * w], kk = l * (q % 2 ? 1 : 0.78); tri(A, m, Z, [kk, kk, kk], 1); tri(A, Z, o, [kk * 1.2, kk * 1.2, kk * 1.2], 1); } }
  }
  for (let i = 0; i < 7; i++) { const a = i * 0.9 + 0.3, r = 0.13 + 0.1 * hash(i, 6, 41), h = 0.14 + 0.2 * hash(i, 7, 41), x = Math.cos(a) * r, z = Math.sin(a) * r; tallo([0, 0, 0], [x, h, z], 0.003, VTALLO); for (let k = 0; k < 7; k++) { const b = k * 0.898, c = Math.cos(b), d = Math.sin(b), l = 0.085; tri([x, h, z], [x + c * l * 0.7 - d * 0.013, h + 0.022, z + d * l * 0.7 + c * 0.013], [x + c * l, h + 0.012, z + d * l], VHOJA, 0); tri([x, h, z], [x + c * l, h + 0.012, z + d * l], [x + c * l * 0.7 + d * 0.013, h + 0.022, z + d * l * 0.7 - c * 0.013], VHOJA, 0); } }
});
function florMat(amp) { const m = windMat(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.8, metalness: 0 }), amp), v = m.onBeforeCompile; m.onBeforeCompile = sh => { v(sh); sh.vertexShader = 'attribute float aT;\n' + sh.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\n vColor.rgb = mix(color.rgb, vColor.rgb, aT);'); }; m.customProgramCacheKey = () => 'flor' + amp; return m; }
const grassMesh = new THREE.InstancedMesh(tuftGeo(), windMat(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 1, metalness: 0 }), 0.16), GRK * GRK * GRPER);
const flowerMesh = new THREE.InstancedMesh(margaritaGeo(), florMat(0.1), GRK * GRK * FLPER), lupinos = new THREE.InstancedMesh(lupinoGeo(), florMat(0.09), GRK * GRK * FLPER);
/* piedras sueltas: muchas en la banquina, pocas en el campo */
const PIPER = isMobile ? 10 : 30, piedras = new THREE.InstancedMesh(new Ico(1, 0).scale(1, 0.62, 0.85), windMat(new THREE.MeshStandardMaterial({ roughness: 0.95 }), 0), GRK * GRK * PIPER);
for (const m of [grassMesh, flowerMesh, lupinos, piedras]) { m.frustumCulled = false; m.renderOrder = 2; m.receiveShadow = true; scene.add(m); }
/* cada planta tiene su lugar fijo por celda en una malla que no se dibuja; a la visible pasan solo las que existen, así la placa no procesa lugares vacíos */
const guardar = m => { const q = new THREE.InstancedMesh(m.geometry, m.material, m.instanceMatrix.count); for (const w of [q, m]) { w.setColorAt(0, new THREE.Color(1, 1, 1)); w.instanceMatrix.array.fill(0); } m.count = 0; return q; };
const pastoQ = guardar(grassMesh), floresQ = guardar(flowerMesh), lupinosQ = guardar(lupinos), piedrasQ = guardar(piedras), PLANTAS = [[pastoQ, grassMesh], [floresQ, flowerMesh], [lupinosQ, lupinos], [piedrasQ, piedras]];
function compactar(q, m) {
  const A = q.instanceMatrix.array, C = q.instanceColor.array, B = m.instanceMatrix.array, D = m.instanceColor.array; let n = 0;
  for (let i = 0, t = q.instanceMatrix.count; i < t; i++) { const o = i * 16; if (A[o + 5] === 0) continue; const p = n * 16; for (let k = 0; k < 16; k++) B[p + k] = A[o + k]; D[n * 3] = C[i * 3]; D[n * 3 + 1] = C[i * 3 + 1]; D[n * 3 + 2] = C[i * 3 + 2]; n++; }
  m.count = n; for (const [a, w] of [[m.instanceMatrix, 16], [m.instanceColor, 3]]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * w); a.needsUpdate = true; }
}
const grI = new Int32Array(GRK * GRK).fill(1 << 30), grJ = new Int32Array(GRK * GRK).fill(1 << 30), GCOLR = new THREE.Color(), M4g = new THREE.Matrix4(), Qg = new THREE.Quaternion(), Vg = new THREE.Vector3(), Sg = new THREE.Vector3(), UPg = new THREE.Vector3(0, 1, 0);
const FLC = [0xf4f2ea, 0xf4f2ea, 0xe9e4d2, 0xf0c022].map(c => new THREE.Color(c)), LUC = [0x5a3fa8, 0x6d4bb8, 0x7a4fb0, 0xc06a9c, 0xa58fd0].map(c => new THREE.Color(c));
function grassReset() { grI.fill(1 << 30); for (const [q, m] of PLANTAS) { q.instanceMatrix.array.fill(0); m.count = 0; } }
function grassCell(i, j, slot) {
  const snow = snowLine();
  for (let k = 0; k < GRPER; k++) {
    const x = (i + hash(i, j, k * 2 + 1)) * GRC, z = (j + hash(i, j, k * 2 + 2)) * GRC, idx = slot * GRPER + k, h = terrainH(x, z, 8);
    let dens = (TB[3] > 0.02 ? 0.3 + 0.7 * TB[3] : 0) * smooth(1.3, 5, TI.d - TI.hw + 2 * (hash(i, j, k + 300) - 0.5)); if (h < TI.water + 0.25 || TI.snow > 0) dens = 0;
    if (hash(i, j, k + 500) >= dens) { M4g.makeScale(0, 0, 0); pastoQ.setMatrixAt(idx, M4g); continue; }
    const s = (0.8 + hash(i, j, k + 900) * 0.8) * (0.7 + 0.9 * smooth(0.35, 0.8, 0.5 + 0.28 * Math.sin(x * 0.31 + 1.7 * Math.sin(z * 0.13)) + 0.28 * Math.sin(z * 0.37 + x * 0.09))); // en manchones
    Qg.setFromAxisAngle(UPg, hash(i, j, k + 700) * 6.283); M4g.compose(Vg.set(x, h - 0.03, z), Qg, Sg.set(s, s * (0.8 + TB[2] * 0.5), s)); pastoQ.setMatrixAt(idx, M4g);
    const t = hash(i, j, k + 1100), lum = 1.22 + 0.35 * t; pastoQ.setColorAt(idx, GCOLR.setRGB(lerp(TB[5] * lum, 0.36, t * 0.6), lerp(TB[6] * lum * 1.05, 0.29, t * 0.6), lerp(TB[7] * lum * 0.8, 0.14, t * 0.6)));
  }
  for (let k = 0; k < PIPER; k++) {
    const x = (i + hash(i, j, k * 2 + 4001)) * GRC, z = (j + hash(i, j, k * 2 + 4002)) * GRC, idx = slot * PIPER + k, h = groundY(x, z), f = TI.d - TI.hw, q = hash(i, j, k + 4500);
    if (TI.pl > 0 || TI.urb > 0.08 || q > (f < 0.05 ? 0 : f < 3.6 ? 1 - 0.18 * f : 0.05) || TI.snow > 0 || h < TI.water) { M4g.makeScale(0, 0, 0); piedrasQ.setMatrixAt(idx, M4g); continue; }
    const t = hash(i, j, k + 4700), s = f < 1.2 ? 0.02 + 0.045 * t * t : 0.03 + 0.15 * t * t * t; Qg.setFromAxisAngle(UPg, t * 40); M4g.compose(Vg.set(x, h + s * 0.15, z), Qg, Sg.set(s, s, s * (0.7 + 0.5 * q))); piedrasQ.setMatrixAt(idx, M4g);
    const l = 0.17 + 0.2 * hash(i, j, k + 4900); piedrasQ.setColorAt(idx, GCOLR.setRGB(l * 1.06, l, l * 0.9));
  }
  // flores en manchones: los lupinosQ crecen juntos y solo en climas fríos
  const lup = Math.abs(lat0) > 38 && hash(i, j, 2300) < 0.24, mancha = smooth(0.35, 0.75, 0.5 + 0.3 * Math.sin(i * 0.9 + j * 0.37) + 0.3 * Math.sin(j * 1.1 - i * 0.5)), mx = hash(i, j, 2301), mz = hash(i, j, 2302);
  for (let k = 0; k < FLPER; k++) {
    const u = hash(i, j, k * 2 + 2001), w = hash(i, j, k * 2 + 2002), x = (i + (lup ? clamp(mx + (u - 0.5) * 0.45, 0, 1) : u)) * GRC, z = (j + (lup ? clamp(mz + (w - 0.5) * 0.45, 0, 1) : w)) * GRC, idx = slot * FLPER + k, h = terrainH(x, z, 8);
    M4g.makeScale(0, 0, 0); floresQ.setMatrixAt(idx, M4g); lupinosQ.setMatrixAt(idx, M4g);
    if (hash(i, j, k + 2500) >= TB[4] * (lup ? 2.5 : 0.4 + 1.6 * mancha) || TI.d < TI.hw + (lup ? 3.2 : 2) || h < TI.water + 0.3 || TI.snow > 0) continue;
    const m = lup ? lupinosQ : floresQ, s = 0.75 + hash(i, j, k + 2700) * 0.6, t = hash(i, j, k + 3100); Qg.setFromAxisAngle(UPg, hash(i, j, k + 2900) * 6.283); M4g.compose(Vg.set(x, h - 0.02, z), Qg, Sg.set(s, s, s)); m.setMatrixAt(idx, M4g);
    const pal = lup ? LUC : FLC; m.setColorAt(idx, pal[Math.floor(t * pal.length)]);
  }
}
function updateGrass(dt) {
  grassTime.value += dt; grassPos.value.set(px, pz); REAL.tiempo.value += dt;
  const ci = Math.floor(px / GRC), cj = Math.floor(pz / GRC), h = GRK >> 1; let budget = terrainForce ? 1e9 : 14, changed = false;
  for (let r = 0; r <= h && budget > 0; r++) for (let a = -r; a <= r && budget > 0; a++) for (let b = -r; b <= r; b++) {
    if (Math.max(Math.abs(a), Math.abs(b)) !== r) continue;
    const i = ci + a, j = cj + b; if (a >= h || b >= h) continue;
    const slot = ((i % GRK) + GRK) % GRK * GRK + ((j % GRK) + GRK) % GRK;
    if (grI[slot] === i && grJ[slot] === j) continue;
    grI[slot] = i; grJ[slot] = j; grassCell(i, j, slot); changed = true; if (--budget <= 0) break;
  }
  if (changed) for (const [q, m] of PLANTAS) compactar(q, m);
}
/* bosque: árboles escaneados sembrados por celdas, según la densidad del bioma o el suelo real */
function sembrar(i, j, q, o) {
  if (!S) return; const A = q.a.array, B_ = q.b.array, cen = nearPlaces(lat0 - (j + 0.5) * q.celda / MLATK, lon0 + (i + 0.5) * q.celda / kx, 1); let urb = 1;
  for (const c of cen) if (Math.hypot(LX(c.lon) - (i + 0.5) * q.celda, LZ(c.lat) - (j + 0.5) * q.celda) * Math.sqrt(WK) < c.r * 0.8) urb = 0.12;
  for (let k = 0; k < q.por; k++) {
    const x = (i + hash(i, j, q.semilla + k * 2)) * q.celda, z = (j + hash(i, j, q.semilla + k * 2 + 1)) * q.celda; if (dfSample(x, z) < 12) continue;
    const h = terrainH(x, z, 8), claro = TI.zc ? 1 : smooth(-0.25, 0.25, n3(NPx / 340, NPy / 340, NPz / 340)); // claros en el bosque
    const enU = TI.urb > 0.05; if (enU) { const c = enCuadra(x, z); if (c !== 1 && c !== 3 || hash(i, j, q.semilla + k + 5000) > (c === 1 ? 0.55 : 0.2) || TI.pl > 0 || HIT && Math.hypot(x - HIT.cx, z - HIT.cz) < HIT.r1) continue; } else if (hash(i, j, q.semilla + k + 5000) >= TB[8] * claro * (TI.zc ? 1 : urb)) continue; if (TI.d < 52 && CIU.l.length && enAfueras(x, z) || h < TI.water + 0.8 || TI.snow > -0.4 || TI.d < TI.hw + 6.5 || TI.zc && WK === 1 && ZONA.d.ocup.has(ocupKey(lon0 + x / kx, lat0 - z / MLATK))) continue;
    const t = hash(i, j, q.semilla + k + 7000), con = !enU && hash(i, j, q.semilla + k + 9000) < TB[9] ? 1 : 0, n = o + k * 4;
    const alto = (enU ? 6.5 : con ? 12 : 9) * (0.6 + 0.75 * t); if (Math.hypot(terrainH(x + 5, z, 8) - h, terrainH(x, z + 5, 8) - h) > 4.6) continue; // en paredes de roca no crece nada
    A[n] = x; A[n + 1] = h - (con ? 0.02 : 0.12) * alto - 0.1; A[n + 2] = z; A[n + 3] = alto; /* el tronco pelado queda más corto */ B_[n] = t * 60; B_[n + 1] = con; B_[n + 2] = 0.8 + 0.45 * hash(i, j, q.semilla + k + 11000);
  }
}
const bosque = new REAL.Bosque(scene, isMobile ? [[60, 8, 14, 1], [220, 10, 60, 40000]] : [[60, 14, 24, 1], [200, 24, 90, 40000]], sembrar);

/* ---------- piezas de ruta ---------- */
const pieces = new Map();
const pkey = (eid, i) => eid * 512 + i;
/* perfil de la ruta: los datos de altura dan subidas de hasta 90 %, porque el trazado simplificado cruza laderas por donde la ruta real va en zigzag.
   Se limita la pendiente: en cada punto, promedio entre la envolvente de arriba y la de abajo con esa pendiente máxima. El terreno acompaña (ver DY) */
const PASO = 20, VENT = 280, pendMax = () => WK > 1 ? 0.12 : 0.09; let perfV = 0; const cruceY = new Map();
function ejeRuta(e, s) { // punto de la ruta dibujada, que entre dos datos va en curva y no en línea recta
  let j = 0, b = e.nseg; while (b - j > 1) { const m = (j + b) >> 1; if (e.cum[m] <= s) j = m; else b = m; }
  const X = k => LX(e.lon[clamp(k, 0, e.nseg)]), Z = k => LZ(e.lat[clamp(k, 0, e.nseg)]), x1 = X(j), z1 = Z(j), x2 = X(j + 1), z2 = Z(j + 1), L = Math.max(1, Math.hypot(x2 - x1, z2 - z1));
  const dir = k => { let ax = X(k) - X(k - 1), az = Z(k) - Z(k - 1), bx = X(k + 1) - X(k), bz = Z(k + 1) - Z(k); const la = Math.hypot(ax, az), lb = Math.hypot(bx, bz); if (la > 0.5) { ax /= la; az /= la; } else ax = az = 0; if (lb > 0.5) { bx /= lb; bz /= lb; } else bx = bz = 0; const dx = ax + bx, dz = az + bz, l = Math.hypot(dx, dz); return l < 0.3 ? [x2 - x1, z2 - z1] : [dx / l * L, dz / l * L]; };
  const t = clamp((s - e.cum[j]) / (e.cum[j + 1] - e.cum[j] || 1), 0, 1), a = dir(j), c = dir(j + 1), t2 = t * t, t3 = t2 * t, A = 2 * t3 - 3 * t2 + 1, B = t3 - 2 * t2 + t, D = t3 - t2;
  return [A * x1 + B * a[0] + (1 - A) * x2 + D * c[0], A * z1 + B * a[1] + (1 - A) * z2 + D * c[1]];
}
function alturaCruce(n) { // todas las rutas que llegan a un cruce usan la misma altura, promediada alrededor
  let y = cruceY.get(n); if (y !== undefined) return y; const x = LX(nodeLon[n]), z = LZ(nodeLat[n]); y = roadYAt(x, z) * 2; let w = 2;
  for (const R of [60, 140]) for (let k = 0; k < 8; k++) { y += roadYAt(x + Math.cos(k * 0.7854) * R, z + Math.sin(k * 0.7854) * R); w++; } cruceY.set(n, y /= w); return y;
}
function perfil(e, m) { // altura de la ruta a m metros de juego del comienzo de la arista
  const len = e.len / WK, N = Math.ceil(len / PASO), g = pendMax(); if (!e.pf || e.pf.v !== perfV) e.pf = { v: perfV, r: new Map(), y: new Map() };
  const raw = k => { let y = e.pf.r.get(k); if (y === undefined) { const o = ejeRuta(e, Math.min(k * PASO, len) * WK); e.pf.r.set(k, y = roadYAt(o[0], o[1])); } return y; };
  const en = k => {
    let y = e.pf.y.get(k); if (y !== undefined) return y; const s = Math.min(k * PASO, len), ya = alturaCruce(e.a), yb = alturaCruce(e.b);
    if (Math.abs(ya - yb) >= g * len) y = lerp(ya, yb, s / len); // tramo corto entre dos cruces: pendiente pareja
    else { let up = -1e9, lo = 1e9; for (let j = Math.max(0, k - VENT), f = Math.min(N, k + VENT); j <= f; j++) { const h = raw(j), d = g * PASO * Math.abs(j - k); if (h - d > up) up = h - d; if (h + d < lo) lo = h + d; } y = clamp((up + lo) / 2, Math.max(ya - g * s, yb - g * (len - s)), Math.min(ya + g * s, yb + g * (len - s))); }
    e.pf.y.set(k, y); return y;
  };
  const u = clamp(m, 0, len) / PASO, k = Math.min(Math.floor(u), N - 1); return lerp(en(k), en(k + 1), clamp((clamp(m, 0, len) - k * PASO) / (Math.min((k + 1) * PASO, len) - k * PASO || 1), 0, 1));
}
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
  const llanos = paradores(e).filter(s => s > e.cum[i] - 260 * WK && s < e.cum[i + 1] + 260 * WK).map(s => { const Y = d => perfil(e, s / WK + d), P = d => (2 * Y(d) + Y(d - 14) + Y(d + 14)) / 4, a = P(-40), b = P(40); return { m: s / WK, y: (a + b) / 2, a, b }; }); // frente a un parador la ruta va a nivel
  const n = clamp(Math.ceil(L / 30), 2, 420);
  const xs = new Float32Array(n + 1), zs = new Float32Array(n + 1), ys = new Float32Array(n + 1), dy = new Float32Array(n + 1), sl = new Float32Array(n); // dy: cuánto se aparta la ruta del relieve de los datos
  for (let k = 0; k <= n; k++) {
    const t = k / n, t2_ = t * t, t3 = t2_ * t;
    const h00 = 2 * t3 - 3 * t2_ + 1, h10 = t3 - 2 * t2_ + t, h01 = -2 * t3 + 3 * t2_, h11 = t3 - t2_;
    xs[k] = h00 * x1 + h10 * t1[0] + h01 * x2 + h11 * t2[0];
    zs[k] = h00 * z1 + h10 * t1[1] + h01 * z2 + h11 * t2[1];
    // perfil suavizado a lo largo de la ruta; en las puntas de la arista no, para que los cruces queden a la misma altura
    const m = lerp(e.cum[i], e.cum[i + 1], t) / WK, f = clamp(Math.min(m, e.len / WK - m) / 90, 0, 1); let y = perfil(e, m), w = 1;
    if (f > 0) for (const d of WK > 1 ? [12, 25, 40, 58] : [14, 28]) for (const g of [d * f, -d * f]) { const q = 1 - d / (WK > 1 ? 70 : 42); y += q * perfil(e, m + g); w += q; }
    ys[k] = y / w; for (const q of llanos) { const D = m - q.m, a = Math.abs(D); if (a < 260) ys[k] = lerp(q.y, ys[k] + (q.y - (D > 0 ? q.b : q.a)) * (1 - smooth(40, 260, a)), smooth(34, 48, a)); }
    ys[k] = yHito(xs[k], zs[k], ys[k]); dy[k] = ys[k] - roadYAt(xs[k], zs[k]);
  }
  const w = ROADW[e.cls] / 2, pos = new Float32Array((n + 1) * 6), uv = new Float32Array((n + 1) * 4), nor = new Float32Array((n + 1) * 6), idx = [];
  let dist = 0, minx = 1e9, maxx = -1e9, minz = 1e9, maxz = -1e9;
  for (let k = 0; k <= n; k++) {
    const a = Math.max(0, k - 1), b = Math.min(n, k + 1);
    let dx = xs[b] - xs[a], dz = zs[b] - zs[a]; if (k === 0 || k === n) [dx, dz] = k ? t2 : t1; // misma dirección que la pieza vecina: sin cortes en la unión
    const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    if (k) { sl[k - 1] = Math.max(0.01, Math.hypot(xs[k] - xs[k - 1], zs[k] - zs[k - 1])); dist += sl[k - 1]; }
    pos.set([xs[k] + dz * w, ys[k], zs[k] - dx * w, xs[k] - dz * w, ys[k], zs[k] + dx * w], k * 6);
    nor.set([0, 1, 0, 0, 1, 0], k * 6);
    const vv = dist / (e.cls === 2 ? 8 : 16); uv.set([0, vv, 1, vv], k * 4);
    if (k < n) idx.push(2 * k, 2 * k + 1, 2 * k + 2, 2 * k + 1, 2 * k + 3, 2 * k + 2);
    minx = Math.min(minx, xs[k]); maxx = Math.max(maxx, xs[k]); minz = Math.min(minz, zs[k]); maxz = Math.max(maxz, zs[k]);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(idx);
  const mesh = new THREE.Mesh(geo, roadMat[e.cls]); mesh.renderOrder = 1; mesh.receiveShadow = true; scene.add(mesh);
  { // banquina a los dos lados: va aparte y se dibuja antes, así en los cruces queda debajo del asfalto
    const an = 2.1, bp = new Float32Array((n + 1) * 12), bu = new Float32Array((n + 1) * 8), bn = new Float32Array((n + 1) * 12).fill(0), bi = [];
    for (let k = 0; k <= n; k++) {
      const L_ = pos.subarray(k * 6, k * 6 + 3), R_ = pos.subarray(k * 6 + 3, k * 6 + 6), ux = (L_[0] - R_[0]) / (2 * w), uz = (L_[2] - R_[2]) / (2 * w), y = L_[1];
      bp.set([L_[0] + ux * an, y - 0.42, L_[2] + uz * an, L_[0] - ux * 0.25, y, L_[2] - uz * 0.25, R_[0] + ux * 0.25, y, R_[2] + uz * 0.25, R_[0] - ux * an, y - 0.42, R_[2] - uz * an], k * 12);
      bu.set([1, 0, 0, 0, 0, 0, 1, 0], k * 8); for (let q = 0; q < 4; q++) bn[k * 12 + q * 3 + 1] = 1;
      if (k < n) for (const o of [0, 2]) { const a = 4 * k + o; bi.push(a, a + 1, a + 4, a + 1, a + 5, a + 4); }
    }
    const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.BufferAttribute(bp, 3)); bg.setAttribute('normal', new THREE.BufferAttribute(bn, 3)); bg.setAttribute('uv', new THREE.BufferAttribute(bu, 2)); bg.setIndex(bi);
    const med = n >> 1, b = new THREE.Mesh(bg, CIU.l.length && urbEn(xs[med], zs[med]) > 0.08 ? cordonMat : banqMat); b.renderOrder = 0.9; b.receiveShadow = true; mesh.add(b);
  }
  for (const q of [i === 0 ? 0 : -1, i === e.nseg - 1 ? n : -1]) if (q >= 0) { // disco de asfalto en las puntas: tapa la cuña que queda donde dos tramos se unen en ángulo
    const o = q ? q - 1 : 1, l = Math.hypot(xs[o] - xs[q], zs[o] - zs[q]) || 1, gx = (xs[o] - xs[q]) / l, gz = (zs[o] - zs[q]) / l, g = (ys[o] - ys[q]) / l, dp = [xs[q], ys[q], zs[q]], du = [0.36, dist], di = [];
    for (let k = 0; k <= 20; k++) { const a = k / 20 * 6.2832, x = Math.cos(a) * w * 0.985, z = Math.sin(a) * w * 0.985; dp.push(xs[q] + x, ys[q] + (x * gx + z * gz) * g, zs[q] + z); du.push(0.36, dist); if (k) di.push(0, k + 1, k); }
    const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.Float32BufferAttribute(dp, 3)); dg.setAttribute('normal', new THREE.Float32BufferAttribute(dp.map((_, k) => k % 3 === 1 ? 1 : 0), 3)); dg.setAttribute('uv', new THREE.Float32BufferAttribute(du, 2)); dg.setIndex(di);
    const m = new THREE.Mesh(dg, roadMat[e.cls]); m.renderOrder = 0.95; m.receiveShadow = true; mesh.add(m);
  }
  return { e, i, n, xs, zs, ys, dy, sl, mesh, minx, maxx, minz, maxz, len: dist };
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
  lastPieceX = px; lastPieceZ = pz; const otro = buscarHito(); if (otro && !force) { clearPieces(); force = true; }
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
  for (const [key, p] of pieces) if (!need.has(key)) { quitarPieza(p); pieces.delete(key); changed = true; }
  for (const key of need) if (!pieces.has(key)) { const p = buildPiece(edges[key >> 9], key & 511); p.eid = key >> 9; pieces.set(key, p); changed = true; }
  if (changed) propsDirty = true;
  rebuildRoadFields(); if (force) { terrainReset(); ponerLugar(); if (otro) waterY = waterLevel(); }
  ensureTiles();
}
function quitarPieza(p) { scene.remove(p.mesh); p.mesh.traverse(o => o.geometry.dispose()); }
function clearPieces() { for (const p of pieces.values()) { quitarPieza(p); } pieces.clear(); perfV++; cruceY.clear(); }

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
  return { eid: e.id, e, i: p.i, u, dist: bd, y: lerp(p.ys[k], p.ys[k + 1], best.t), x: lerp(p.xs[k], p.xs[k + 1], best.t), z: lerp(p.zs[k], p.zs[k + 1], best.t), tx, tz, pen: (p.ys[k + 1] - p.ys[k]) / l,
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
function pickPilot(node, fromEid) { const c = pilot.choice[node]; if (c !== undefined && c !== fromEid && edges[c] && (edges[c].a === node || edges[c].b === node)) return c; if (ruta) { const id = ruta.n[node]; if (id >= 0 && id !== fromEid && edges[id].cls !== 3) return id; } return straightest(node, fromEid); }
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
  const out = []; if (e.cls !== 3) for (let s = 60000; s < e.len - 15000; s += 110000) { // en el tramo más recto de los alrededores (hasta 6 km), para que la playa quede pareja contra la ruta
    let mejor = s, menos = 1e9;
    for (let q = 0; q <= 24; q++) { const c = s + (q % 2 ? 1 : -1) * Math.ceil(q / 2) * 500; if (c < 5000 || c > e.len - 5000) continue; const a = puntoEn(e, c - 600), b = puntoEn(e, c), d = puntoEn(e, c + 600), m = puntoEn(e, c - 60), n = puntoEn(e, c + 60), kc = Math.cos(b.lat * RAD), giro = (p, o, t) => Math.abs(wrap(Math.atan2((t.lon - o.lon) * kc, t.lat - o.lat) - Math.atan2((o.lon - p.lon) * kc, o.lat - p.lat))), v = giro(a, b, d) + 2 * giro(m, b, n) + q * 0.004; if (v < menos) { menos = v; mejor = c; } }
    out.push(mejor);
  }
  return e.par = out;
}

const estaciones = []; // dónde está dibujado cada parador cercano (lo llena buildProps)
const enParador = () => estaciones.some(q => Math.hypot(q[0] - px, q[1] - pz) < 60);
function paradorAdelante(max) { // el próximo parador en el sentido de marcha, si está a menos de max metros de juego
  if (!nav || nav.dist > 25) return null; let best = null;
  for (const s of paradores(nav.e)) { const d = (s - nav.s) * nav.dir / WK; if (d > 0 && d < max && (!best || d < best.d)) best = { e: nav.e, s, d }; } return best;
}

/* ---------- escenografía ---------- */
let lastPropX = 1e9, lastPropZ = 1e9;
const CCOL = [0xe6dfd0, 0xc9b182, 0x8d9ea8, 0xa96a50, 0x8c9b80, 0xcfcabd, 0x8e4a40, 0x74869a, 0xd8cba6, 0x80654c].map(c => new THREE.Color(c));
const TCOL = [0x8a4034, 0x4c6656, 0x83878b, 0x455b70, 0x7b5a45, 0xa9adae, 0x5a3a35].map(c => new THREE.Color(c));
const calleMat = REAL.calleReal(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
let calleMesh = null;
const LUGARES = [['presidio', -54.803345, -68.297118, 0], ['barco', -54.809698, -68.308084, -0.98], ['cartel', -54.809463, -68.31273, 1.985]], lugarObj = {}; // modelo, lat, lon, giro
function buildZona(mask, mk) { // ciudad real: calles, edificios y lugares (solo en tamaño real)
  if (calleMesh) { scene.remove(calleMesh); calleMesh.geometry.dispose(); calleMesh = null; }
  const on = WK === 1 && ZONA.d && ELEV.on && zonaAt(curLat(), curLon()) > 0;
  for (const [type, lat, lon, rot] of LUGARES) {
    const x = LX(lon), z = LZ(lat), o = lugarObj[type], ver = on && Math.hypot(x - px, z - pz) < 5000; if (o) o.visible = !!ver; if (!ver) continue;
    if (!o) { if (!gltfLoads[type]) loadModel(type).then(src => { if (src) { const m = lugarObj[type] = src; m.traverse(q => { if (q.isMesh) q.castShadow = q.receiveShadow = true; }); m.visible = false; scene.add(m); propsDirty = true; } }); continue; }
    o.position.set(x, type === 'barco' ? waterLevel() - 1.6 : terrainH(x, z, 8) - 0.15, z); o.rotation.y = rot;
  }
  if (!on) return;
  const pos = [], idx = [], R = 1000;
  for (const c of ZONA.d.calles) {
    const x0 = LX(c[0]), z0 = LZ(c[1]); if (Math.hypot(x0 - px, z0 - pz) > R + 1500) continue;
    for (let i = 0; i + 3 < c.length; i += 2) {
      const x1 = LX(c[i]), z1 = LZ(c[i + 1]), x2 = LX(c[i + 2]), z2 = LZ(c[i + 3]), l = Math.hypot(x2 - x1, z2 - z1); if (l < 0.5 || segDist(px, pz, x1, z1, x2, z2) > R) continue;
      const n = Math.ceil(l / 8), nx = (z2 - z1) / l * 3.2, nz = -(x2 - x1) / l * 3.2;
      for (let k = 0; k <= n; k++) { const x = lerp(x1, x2, k / n), z = lerp(z1, z2, k / n), b = pos.length / 3; terrainH(x, z, 8); const tapa = TI.d < TI.hw + 1; for (const s of [1, -1]) pos.push(x + nx * s, terrainH(x + nx * s, z + nz * s, 8) + 0.14, z + nz * s); if (k && !tapa) idx.push(b - 2, b - 1, b, b - 1, b + 1, b); if (k % 2 === 0) mask.add(mk(x, z)); }
    }
  }
  if (pos.length) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((q, i) => i % 3 === 1 ? 1 : 0), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(Array.from({ length: pos.length / 3 * 2 }, (_, i) => i % 4 === 2 ? 1 : 0), 2)); g.setIndex(idx);
    calleMesh = new THREE.Mesh(g, calleMat); calleMesh.frustumCulled = false; calleMesh.renderOrder = 0.8; calleMesh.receiveShadow = true; scene.add(calleMesh);
  }
  ZONA.d.edif.forEach(([lon, lat, w, d, rot, h], i) => {
    const x = LX(lon), z = LZ(lat); if (Math.hypot(x - px, z - pz) > 1400) return;
    const ap = apoyo(x, z, rot, w, d, 0, 7); if (!ap) return; const y = ap.y, base = 0.5 + 0.07 * Math.max(w, d), chico = w * d < 260 && h < 9; // base enterrada: la ciudad está en pendiente
    const tipo = h >= 9 ? 'b' + i % 6 : (Math.max(w, d) > 18 ? 'g' : 'c') + (h < 5 ? 1 : 2), m = inst[tipo]; if (m.n >= m.cap) return;
    put(tipo, x, z, rot, w, h + base, d, y - base); zocalo(x, z, rot, w, d, y - base, ap.mn); if (h < 9) m.mesh.setColorAt(m.n - 1, CCOL[Math.floor(hash(i, 1, 1) * CCOL.length)]); mask.add(mk(x, z));
    if (h >= 9) volumenes(tipo, x, z, rot, w, d, y, h, i);
    else if (chico && hash(i, 5, 5) < 0.6) { const u = (hash(i, 6, 6) - 0.5) * 0.6, L = Math.max(w, d) * u, g = rot + (w < d ? Math.PI / 2 : 0); put('chim', x + Math.cos(g) * L, z - Math.sin(g) * L, rot, 0.55, 1.3, 0.55, y + h + Math.min(w, d) * 0.22); }
    if (h < 9 && Math.min(w, d) < 34) dosAguas(x, z, rot, w, d, y + h, chico ? 0.32 : 0.14, 0.7, i, CCOL[Math.floor(hash(i, 1, 1) * CCOL.length)]); // galpones: poca pendiente
  });
  for (const k of ['techo', 'gablete', 'c1', 'c2', 'g1', 'g2']) if (inst[k].mesh.instanceColor) inst[k].mesh.instanceColor.needsUpdate = true;
}
/* piso de un edificio según el terreno que pisa (con margen alrededor); null si hay demasiada pendiente o agua */
function apoyo(x, z, rot, w, d, margen, tope) {
  const c = Math.cos(rot), s = Math.sin(rot); let mn = 1e9, mx = -1e9;
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const u = a * (w / 2 + margen), k = b * (d / 2 + margen), h = terrainH(x + u * c + k * s, z - u * s + k * c, 8); if (h < TI.water + 0.4) return null; mn = Math.min(mn, h); mx = Math.max(mx, h); if (mx - mn > tope) return null; }
  return { mn, y: lerp(mn, mx, 0.7) };
}
/* zócalo de hormigón que baja hasta el suelo en el lado más bajo de la ladera */
function zocalo(x, z, rot, w, d, y, mn) { if (mn - 0.3 < y) put('cornisa', x, z, rot, w + 0.12, y - mn + 0.6, d + 0.12, mn - 0.5); }
/* volumen de los edificios altos: cornisa, piso retirado, tanque, balcones o molduras por piso, y entrada con alero. y: nivel del piso; h: alto */
function dosAguas(x, z, rot, w, d, y, pend, vuelo, i, color) {
  const t = inst.techo, g = inst.gablete, a = Math.max(w, d), b = Math.min(w, d), gi = rot + (w < d ? Math.PI / 2 : 0); if (t.n >= t.cap || g.n >= g.cap) return;
  put('techo', x, z, gi, a + vuelo, b * pend, b + vuelo, y - 0.02); t.mesh.setColorAt(t.n - 1, TCOL[Math.floor(hash(i, 2, 2) * TCOL.length)]);
  put('gablete', x, z, gi, a - 0.02, (b * pend) * b / (b + vuelo), b, y - 0.06); g.mesh.setColorAt(g.n - 1, color);
}
function volumenes(tipo, x, z, rot, w, d, y, h, i) {
  const c = Math.cos(rot), s = Math.sin(rot), en = (u, k) => [x + u * c + k * s, z - u * s + k * c], caja = (t, u, k, sx, sy, sz, yy) => { const q = en(u, k); put(t, q[0], q[1], rot, sx, sy, sz, yy); }, H = q => hash(i, q, 7);
  let top = y + h; caja('cornisa', 0, 0, w + 0.5, 0.34, d + 0.5, top - 0.1);
  let tu = (H(1) - 0.5) * w * 0.4, tk = (H(2) - 0.5) * d * 0.4;
  if (H(3) < 0.6 && Math.min(w, d) > 8) { // último piso retirado
    const a = w * (0.45 + 0.25 * H(4)), b = d * (0.45 + 0.25 * H(5)), base = 0.5 + 0.07 * Math.max(a, b); tu = (H(1) - 0.5) * (w - a) * 0.8; tk = (H(2) - 0.5) * (d - b) * 0.8;
    caja(tipo, tu, tk, a, 2.9 + base, b, top - base); top += 2.9; caja('cornisa', tu, tk, a + 0.4, 0.26, b + 0.4, top - 0.08);
  }
  caja('chim', tu, tk, 1.6 + 1.6 * H(6), 1.5 + H(8), 2.2, top);
  if (Math.hypot(x - px, z - pz) > 650) return;
  const pisos = Math.max(1, Math.floor(h / 2.9 + 0.25)), fh = h / pisos, balc = H(9) < 0.5 && pisos < 12, lx = w >= d, L = lx ? w : d, F = (lx ? d : w) / 2, n = Math.min(pisos, 14); // mismos pisos que dibuja la fachada
  for (let p = 1; p < n; p++) {
    if (!balc) { caja('losa', 0, 0, w + 0.22, 0.16, d + 0.22, y + p * fh - 0.08); continue; }
    for (const lado of [1, -1]) { const m = L > 16 ? 2 : 1, an = L / m * 0.62; for (let q = 0; q < m; q++) { const u = m > 1 ? (q - 0.5) * L / 2 : 0, k = lado * (F + 0.55), k2 = lado * (F + 1.08);
      if (lx) { caja('losa', u, k, an, 0.14, 1.15, y + p * fh); caja('losa', u, k2, an, 0.82, 0.08, y + p * fh); } else { caja('losa', k, u, 1.15, 0.14, an, y + p * fh); caja('losa', k2, u, 0.08, 0.82, an, y + p * fh); } } }
  }
  const lado = H(10) < 0.5 ? 1 : -1, e = Math.min(5, L * 0.4), k = lado * (F + 0.9); // alero de la planta baja
  if (lx) caja('losa', 0, k, e, 0.2, 1.9, y + Math.min(fh, 3) - 0.1); else caja('losa', k, 0, 1.9, 0.2, e, y + Math.min(fh, 3) - 0.1);
}
/* al costado de la ruta: mojones con reflectivo y tendido eléctrico. La posición sale de los metros de la ruta, así no cambia al rearmar la escena */
const cables = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0x16171a })); cables.frustumCulled = false; scene.add(cables);
function libre(x, z, r) { for (const q of solidos.get(Math.floor(x / 40) * 8192 + Math.floor(z / 40)) || []) { if (q.r) continue; const dx = x - q.x, dz = z - q.z; if (Math.abs(dx * q.c - dz * q.s) < q.hx + r && Math.abs(dx * q.s + dz * q.c) < q.hz + r) return false; } return true; }
function costados() {
  const P = new Map(), cab = [], ya = { mojon: [], poste: [] };
  for (const p of pieces.values()) {
    if (p.e.cls > 1 || segDist(px, pz, p.xs[0], p.zs[0], p.xs[p.n], p.zs[p.n]) > 1100) continue;
    const a = p.e.cum[p.i] / WK, b = p.e.cum[p.i + 1] / WK, hw = ROADW[p.e.cls] / 2;
    for (const [paso, off, tipo] of [[50, hw + 1.5, 'mojon'], [48, hw + 8.5, 'poste']]) for (let k = Math.ceil(a / paso); k * paso < b; k++) {
      const u = (k * paso - a) / (b - a) * p.n, q = clamp(Math.floor(u), 0, p.n - 1), f = u - q, tx = (p.xs[q + 1] - p.xs[q]) / p.sl[q], tz = (p.zs[q + 1] - p.zs[q]) / p.sl[q], g = tipo === 'poste' ? 1 : k % 2 ? 1 : -1;
      const x = lerp(p.xs[q], p.xs[q + 1], f) - tz * off * g, z = lerp(p.zs[q], p.zs[q + 1], f) + tx * off * g; if (Math.hypot(x - px, z - pz) > 1000) continue;
      if (tipo === 'poste' && hash(p.eid, Math.floor(k / 25), 77) < 0.35) continue; if (CIU.l.length && urbEn(p.xs[q], p.zs[q]) > 0.08) continue;
      const y = groundY(x, z); if (y < TI.water + 0.4 || TI.pl > 0 || TI.urb > 0.08 || TI.d < TI.hw + 1 || !libre(x, z, 1.2)) continue; // ni en la playa de un parador, ni en el agua, ni sobre otra ruta, ni dentro de una casa
      if (ya[tipo].some(q => Math.hypot(q[0] - x, q[1] - z) < 24)) continue; ya[tipo].push([x, z]); // donde se juntan dos tramos no se repiten
      const n0 = inst[tipo].n; put(tipo, x, z, Math.atan2(-tx, -tz), 1, 1, 1, y); if (inst[tipo].n === n0) continue;
      if (tipo === 'poste') { P.set(p.eid + ':' + k, [x, y, z, -tz, tx]); if (Math.hypot(x - px, z - pz) < 600) solido({ x, z, r: 0.18 }, 1); }
    }
  }
  for (const [id, A] of P) {
    const [e, k] = id.split(':'), B1 = P.get(e + ':' + (+k + 1)), B2 = B1 || (EXPL.some(q => Math.hypot(q.x - A[0], q.z - A[2]) < 90) ? P.get(e + ':' + (+k + 2)) : null); if (!B2 || Math.hypot(A[0] - B2[0], A[2] - B2[2]) > (B1 ? 75 : 110)) continue; // frente a un parador falta un poste
    for (const s of [-1, 0, 1]) for (let i = 0; i < 8; i++) for (const t of [i / 8, (i + 1) / 8]) cab.push(lerp(A[0] + A[3] * s, B2[0] + B2[3] * s, t), lerp(A[1], B2[1], t) + 8.55 - 4 * 1.1 * t * (1 - t), lerp(A[2] + A[4] * s, B2[2] + B2[4] * s, t));
  }
  cables.geometry.dispose(); cables.geometry = new THREE.BufferGeometry(); cables.geometry.setAttribute('position', new THREE.Float32BufferAttribute(cab, 3)); cables.visible = cab.length > 0;
}
/* carteles de ruta: velocidad, destinos, número de ruta y aviso de curva, cada 700 m y para las dos manos */
const senales = new VIDA.Senales(scene);
function destinos(lat, lon, fx, fz, pais) {
  const l = []; for (const p of nearPlaces(lat, lon, 4)) { const d = hav(lon, lat, p.lon, p.lat); if (d < 4000 || d > 260000) continue; const ex = (p.lon - lon) * Math.cos(lat * RAD) * MLON, ez = (lat - p.lat) * MLAT, co = (ex * fx + ez * fz) / Math.hypot(ex, ez); if (co > 0.8) l.push([p, d, Math.sqrt(p.pop + 8) / (d + 25000) * co * co]); }
  l.sort((a, b) => b[2] - a[2]); return l.slice(0, 2).sort((a, b) => a[1] - b[1]).map(([p, d]) => [p.name, Math.max(1, Math.round(d * 1.12 / (pais === 'Estados Unidos' ? 1609 : 1000)))]);
}
function carteles() {
  senales.vaciar(); const ya = [];
  for (const p of pieces.values()) if (p.e.cls <= 2 && CIU.l.length) for (let q = 0; q < p.n; q++) { // bienvenida: donde la ruta entra a la ciudad
    const x0 = p.xs[q], z0 = p.zs[q], x1 = p.xs[q + 1], z1 = p.zs[q + 1]; if (Math.hypot(x0 - px, z0 - pz) > 1000) continue;
    for (const c of CIU.l) {
      const R = c.r * ANCHO_CIU + 25, a = Math.hypot(x0 - c.x, z0 - c.z) - R, b = Math.hypot(x1 - c.x, z1 - c.z) - R; if (a > 0 === b > 0) continue; const g = a > 0 ? 1 : -1, f = a / (a - b), tx = (x1 - x0) / p.sl[q] * g, tz = (z1 - z0) / p.sl[q] * g, off = ROADW[p.e.cls] / 2 + 4, x = lerp(x0, x1, f) - tz * off, z = lerp(z0, z1, f) + tx * off; if (urbEn(x, z) > 0.06 || ya.some(e => Math.hypot(e[0] - x, e[1] - z) < 60)) continue;
      const y = groundY(x, z); if (y < TI.water + 0.4 || TI.pl > 0 || TI.d < TI.hw + 2 || !libre(x, z, 2.5)) continue; ya.push([x, z]); const rot = Math.atan2(-tx, -tz); senales.poner('bienvenida', { n: c.c.name }, c.c.country, x, y, z, rot); for (const e of [-1.1, 1.1]) solido({ x: x + Math.cos(rot) * e, z: z - Math.sin(rot) * e, r: 0.08 }, 1);
    }
  }
  for (const p of pieces.values()) {
    if (p.e.cls > 2 || segDist(px, pz, p.xs[0], p.zs[0], p.xs[p.n], p.zs[p.n]) > 900) continue; const a = p.e.cum[p.i] / WK, b = p.e.cum[p.i + 1] / WK, hw = ROADW[p.e.cls] / 2;
    for (const g of [1, -1]) for (let k = Math.ceil((a - 120 * g) / 350); k * 350 + 120 * g < b; k++) {
      const u = (k * 350 + 120 * g - a) / (b - a) * p.n; if (u < 0) continue; const q = clamp(Math.floor(u), 0, p.n - 1), f = u - q, tx = (p.xs[q + 1] - p.xs[q]) / p.sl[q] * g, tz = (p.zs[q + 1] - p.zs[q]) / p.sl[q] * g, off = hw + 2.7, x = lerp(p.xs[q], p.xs[q + 1], f) - tz * off, z = lerp(p.zs[q], p.zs[q + 1], f) + tx * off; if (Math.hypot(x - px, z - pz) > 850) continue; // t: sentido de marcha del que lo lee
      let tipo = null, d = null; const ad = advance({ eid: p.eid, i: p.i, u, dir: g }, 110, straightest), gi = ad.lost || ad.end || !isFinite(ad.tx) ? 0 : tx * ad.tz - tz * ad.tx;
      if (Math.abs(gi) > 0.5) { tipo = 'curva'; d = { l: gi > 0 ? 1 : -1 }; } else if (k % 2) continue;
      const lat = lat0 - z / MLATK, lon = lon0 + x / kx, np = nearestPlace(lat, lon, 4), pais = np ? np.p.country : country; if (!tipo) { const t = ((k >> 1) % 3 + 3) % 3, n = p.e.name && (p.e.name.match(/\d+/) || [])[0]; if (t === 1 && n) { tipo = 'ruta'; d = { n }; } else if (t === 2) { const l = destinos(lat, lon, tx, tz, pais); if (l.length) { tipo = 'destino'; d = { l }; } } if (!tipo) { tipo = 'vel'; d = { cls: Math.min(2, p.e.cls) }; } }
      const y = groundY(x, z); if (y < TI.water + 0.4 || TI.pl > 0 || TI.urb > 0.08 || TI.d < TI.hw + 1.8 || !libre(x, z, 1.5) || ya.some(e => Math.hypot(e[0] - x, e[1] - z) < 40)) continue; ya.push([x, z]);
      const rot = Math.atan2(-tx, -tz); senales.poner(tipo, d, pais, x, y, z, rot); for (const e of tipo === 'destino' ? [-1.1, 1.1] : [0]) solido({ x: x + Math.cos(rot) * e, z: z - Math.sin(rot) * e, r: 0.08 }, 1);
    }
  }
}
/* edificios de las ciudades: cada manzana se llena por el borde, pegados unos a otros y contra la vereda, con el centro libre */
const comercios = new VIDA.Comercios(scene, isMobile ? 260 : 800), parados = new VIDA.Estacionados(scene, isMobile), MC = new THREE.Matrix4(), CARA = [Math.PI, 0, -Math.PI / 2, Math.PI / 2]; // CARA: giro para mirar a -w, +w, -u, +u
loadModel('trafico').then(q => { if (q) parados.preparar((c, t) => autoNpc(c, t)); });
function manzanas() {
  comercios.n = 0; parados.vaciar(); VIDA.SEM.l = []; if (!CIU.a) return comercios.listo(); const REG = CIU.reg, CASAC = REG.col; const P = CIU.P, R = isMobile ? 800 : 1250, c = CIU.c, s_ = CIU.s, rot = Math.atan2(-s_, c), ox = px - CIU.x, oz = pz - CIU.z, u0 = ox * c + oz * s_, w0 = -ox * s_ + oz * c;
  const mundo = (u, w) => [CIU.x + u * c - w * s_, CIU.z + u * s_ + w * c], L = []; for (let i = Math.floor((u0 - R) / P); i <= Math.floor((u0 + R) / P); i++) for (let j = Math.floor((w0 - R) / P); j <= Math.floor((w0 + R) / P); j++) { const d = Math.hypot((i + 0.5) * P - u0, (j + 0.5) * P - w0); if (d < R) L.push([d, i, j]); }
  L.sort((a, b) => a[0] - b[0]); const Y = new Float32Array(9);
  for (const [dist, i, j] of L) {
    const m = mundo((i + 0.5) * P, (j + 0.5) * P), f = urbEn(m[0], m[1]); if (f < 0.05 || esPlaza(i, j)) continue; const H = k => hash(i * 7 + 3 + CIU.sem, j * 5 + 1, k), pop = CIU.l.reduce((a, q) => Math.hypot(q.x - m[0], q.z - m[1]) < q.r && q.pop > a ? q.pop : a, 0);
    const a0 = i * P + medioAncho(i) + VER, a1 = (i + 1) * P - medioAncho(i + 1) - VER, b0 = j * P + medioAncho(j) + VER, b1 = (j + 1) * P - medioAncho(j + 1) - VER, W = a1 - a0, D = b1 - b0; let mn = 1e9, mx = -1e9, agua = false;
    for (let q = 0; q < 9; q++) { const g = mundo(a0 + W * (q % 3) / 2, b0 + D * Math.floor(q / 3) / 2); Y[q] = terrainH(g[0], g[1], 8); if (Y[q] < TI.water + 0.5) agua = true; mn = Math.min(mn, Y[q]); mx = Math.max(mx, Y[q]); } if (agua || mx - mn > 42) continue;
    const suelo = (u, w) => { const x = clamp((u - a0) / W, 0, 1) * 2, z = clamp((w - b0) / D, 0, 1) * 2, p = Math.min(1, Math.floor(x)), q = Math.min(1, Math.floor(z)), k = q * 3 + p; return lerp(lerp(Y[k], Y[k + 1], x - p), lerp(Y[k + 3], Y[k + 4], x - p), z - q); };
    const centro = smooth(0.3, 0.75, f) * smooth(60, 1500, pop), barrio = 5 + 6 * smooth(20, 500, pop), casas = f < 0.22 + 0.5 * (1 - smooth(30, 800, pop)), ralo = smooth(0.05, 0.25, f), lotes = []; let n = 0;
    const fondo = casas ? 14 : 22 + 5 * H(1), fila = (largo, paso) => { const k = Math.max(1, Math.round(largo / paso)), q = []; let t = 0; for (let g = 0; g < k; g++) { const w = 0.7 + 0.6 * H(20 + n * 3 + g); q.push(w); t += w; } return q.map(w => w / t * largo); };
    for (const lado of [0, 1]) { let u = a0; for (const w of fila(W, casas ? 13 : 21)) { lotes.push([u + w / 2, lado ? b1 - fondo / 2 : b0 + fondo / 2, w, fondo, lado]); u += w; n++; } }
    for (const lado of [0, 1]) { let u = b0 + fondo; for (const w of fila(D - 2 * fondo, casas ? 13 : 21)) { lotes.push([lado ? a1 - fondo / 2 : a0 + fondo / 2, u + w / 2, fondo, w, 2 + lado]); u += w; n++; } }
    lotes.forEach(([u, w, sx, sz, cara], k) => {
      if (H(100 + k) > 0.35 + 0.65 * ralo) return; const g = mundo(u, w), x = g[0], z = g[1];
      if (HIT && Math.hypot(x - HIT.cx, z - HIT.cz) < (HIT.h.id === 'obelisco' ? 42 : Math.min(HIT.r1, 260)) || EXPL.some(q => Math.hypot(q.x - x, q.z - z) < 48)) return;
      if (dfSample(x, z) < 130) for (const [a, b] of [[0, 0], [-1, -1], [1, -1], [-1, 1], [1, 1], [0, -1], [0, 1], [-1, 0], [1, 0]]) { const e = mundo(u + a * sx / 2, w + b * sz / 2), rp = nearRoad(e[0], e[1]); if (rp >= 0 && NR.d < RPw[rp] + 3.5) return; }
      const eq = [suelo(u - sx / 2, w - sz / 2), suelo(u + sx / 2, w - sz / 2), suelo(u - sx / 2, w + sz / 2), suelo(u + sx / 2, w + sz / 2)], bajo = Math.min(...eq); if (Math.max(...eq) - bajo > 8) return; // en cuesta fuerte no se construye
      const q = H(200 + k), id = Math.abs(i * 911 + j * 357 + k), y = suelo(u, w); let h = casas ? 3.4 + 3.4 * q * q : lerp(barrio * (0.7 + 0.6 * q), (21 + 17 * q) * REG.alto, centro); if (centro > 0.55 && H(300 + k) < REG.torre) h = 46 + 38 * q; if (h > 7 && h < 9.2) h = 9.2;
      const ht = h + 0.5 + 0.07 * Math.max(sx, sz), base = y - 0.5 - 0.07 * Math.max(sx, sz) + 0.3;
      if (h < 9) { // casa o local bajo
        const t = h < 5 ? 'c1' : 'c2', mm = inst[t]; if (mm.n >= mm.cap) return; const jar = casas ? 0.86 : 1; put(t, x, z, rot, sx * jar, ht, sz * jar, base); mm.mesh.setColorAt(mm.n - 1, CASAC[Math.floor(H(400 + k) * CASAC.length)]);
        if (!casas || H(600 + k) > REG.techo) put('cornisa', x, z, rot, sx * jar + 0.24, 0.3, sz * jar + 0.24, y + 0.3 + h - 0.05); else if (dist < 900) dosAguas(x, z, rot, sx * jar, sz * jar, y + 0.3 + h, 0.3, 0.6, id, CASAC[Math.floor(H(400 + k) * CASAC.length)]);
      } else { const t = 'b' + Math.floor(H(400 + k) * 6); if (inst[t].n >= inst[t].cap) return; put(t, x, z, rot, sx, ht, sz, base); if (dist < 700) volumenes(t, x, z, rot, sx, sz, y + 0.3, h, id); else put('cornisa', x, z, rot, sx + 0.3, 0.3, sz + 0.3, y + 0.3 + h - 0.1); }
      if (dist < 620 && Math.max(...eq) - bajo < 2.5 && H(700 + k) < (casas ? 0.1 : 0.35 + 0.4 * centro)) { // local a la calle
        const jar = casas ? 0.86 : 1, lar = Math.min(6.5, (cara < 2 ? sx : sz) * 0.6), fo = (cara < 2 ? sz : sx) / 2 * jar, s = cara % 2 ? 1 : -1, en = (d, h_) => { const o = cara < 2 ? mundo(u, w + s * (fo + d)) : mundo(u + s * (fo + d), w); return V1.set(o[0], y + h_, o[1]); };
        QQ.setFromAxisAngle(YAX, rot + CARA[cara]); comercios.poner(MC.compose(en(0.14, 2.88), QQ, SC.set(lar, lar > 4 ? 0.95 : 0.8, 0.2)), REG.idioma, Math.floor(H(800 + k) * 16));
        const tm = inst.toldo; if (H(900 + k) < 0.55 && tm.n < tm.cap) { const p = en(0.05, 1.98); put('toldo', p.x, p.z, rot + CARA[cara], lar, 1, 1.25, p.y); tm.mesh.setColorAt(tm.n - 1, VIDA.TOLDOS[Math.floor(H(950 + k) * 6)]); }
      }
      if (bajo < base + 0.4) zocalo(x, z, rot, sx, sz, base, bajo - 0.6);
    });
  }
  afueras();
  // faroles: cada 28 m en las dos veredas de cada calle. farolLuz (real.js) dibuja la luz en el piso con estas mismas medidas
  for (const [dist, i, j] of L) {
    if (dist > 480) break; const e = [i * P + medioAncho(i) + 0.6, (i + 1) * P - medioAncho(i + 1) - 0.6, j * P + medioAncho(j) + 0.6, (j + 1) * P - medioAncho(j + 1) - 0.6];
    for (let l = 0; l < 4; l++) for (let k = 0; k < 4; k++) {
      const t = k * 28 + 14, u = l < 2 ? e[l] : i * P + t, w = l < 2 ? j * P + t : e[l]; if (l > 1 && (u < e[0] + 6 || u > e[1] - 6)) continue; if (u < e[0] || u > e[1] || w < e[2] || w > e[3]) continue; const [x, z] = mundo(u, w); if (urbEn(x, z) < 0.08) continue;
      const rp = nearRoad(x, z); if (rp >= 0 && NR.d < RPw[rp] + 1.6 || EXPL.some(q => Math.hypot(q.x - x, q.z - z) < 40) || HIT && Math.hypot(x - HIT.cx, z - HIT.cz) < 20) continue;
      put('farol', x, z, rot + [Math.PI, 0, Math.PI / 2, -Math.PI / 2][l], 1, 1, 1); solido({ x, z, r: 0.14 }, 1);
    }
  }
  // autos estacionados contra el cordón, mirando en el sentido de su mano
  for (const [dist, i, j] of L) {
    if (dist > 430) break; const lados = [[i * P + medioAncho(i) - 1.15, 0, 0], [(i + 1) * P - medioAncho(i + 1) + 1.15, 0, Math.PI], [j * P + medioAncho(j) - 1.15, 1, -Math.PI / 2], [(j + 1) * P - medioAncho(j + 1) + 1.15, 1, Math.PI / 2]], d0 = [j * P + medioAncho(j) + 9, i * P + medioAncho(i) + 9], d1 = [(j + 1) * P - medioAncho(j + 1) - 9, (i + 1) * P - medioAncho(i + 1) - 9];
    lados.forEach(([f, eje, g], l) => { for (let t = d0[eje], k = 0; t < d1[eje]; t += 6, k++) {
      const h = hash(i * 31 + l, j, k + 40), [x, z] = eje ? mundo(t, f) : mundo(f, t), ur = urbEn(x, z); if (ur < 0.08 || h > 0.2 + 0.5 * ur) continue; const rp = nearRoad(x, z);
      if (rp >= 0 && NR.d < RPw[rp] + 3.2 || EXPL.some(q => Math.hypot(q.x - x, q.z - z) < 45) || HIT && Math.hypot(x - HIT.cx, z - HIT.cz) < 24) continue;
      const a = rot + g, sx = Math.sin(a), cz = Math.cos(a), y0 = terrainH(x - sx * 1.4, z - cz * 1.4, 8), y1 = terrainH(x + sx * 1.4, z + cz * 1.4, 8), y = (y0 + y1) / 2; if (y < TI.water + 0.5 || Math.abs(y0 - y1) > 0.9) continue; // y0: trompa
      parados.poner(x, y + 0.02, z, a, Math.atan2(y0 - y1, 2.8), Math.floor(hash(i, j * 17 + l, k + 90) * 10)); solido({ x, z, c: Math.cos(a), s: Math.sin(a), hx: 0.88, hz: 2.1 }, 2.3);
    } });
  }
  // semáforos: donde la ruta de entrada, que hace de avenida, cruza otra avenida
  for (let i = Math.ceil((u0 - 900) / P / 4) * 4; i * P < u0 + 900; i += 4) {
    const q = mundo(i * P, 0), rp = nearRoad(q[0], q[1]); if (urbEn(q[0], q[1]) < 0.25 || rp < 0 || NR.d > 9 || EXPL.some(e => Math.hypot(e.x - q[0], e.z - q[1]) < 60)) continue; const mx = medioAncho(i), mz = medioAncho(0); VIDA.SEM.l.push({ x: q[0], z: q[1], c, s: s_, mx, mz });
    for (const [du, dw, g, t] of [[-mx - 0.9, mz + 0.8, -Math.PI / 2, 'semA'], [mx + 0.9, -mz - 0.8, Math.PI / 2, 'semA'], [mx + 0.8, mz + 0.9, 0, 'semB'], [-mx - 0.8, -mz - 0.9, Math.PI, 'semB']]) { const e = mundo(i * P + du, dw), r2 = nearRoad(e[0], e[1]); if (r2 >= 0 && NR.d < RPw[r2] + 1.2) continue; put(t, e[0], e[1], rot + g, 1, 1, 1); solido({ x: e[0], z: e[1], r: 0.16 }, 1); }
  }
  comercios.listo(); if (inst.toldo.mesh.instanceColor) inst.toldo.mesh.instanceColor.needsUpdate = true;
  for (const k of ['techo', 'gablete', 'c1', 'c2', 'g1']) if (inst[k].mesh.instanceColor) inst[k].mesh.instanceColor.needsUpdate = true;
}
/* gente: recorridos por la vereda alrededor de cada manzana. Donde la vereda se corta (una ruta, un parador, agua) van y vuelven por el tramo libre */
const gente = new VIDA.Gente(scene, isMobile), recorridos = new Map(); let genteX = 1e9, genteZ = 1e9, genteK = '', genteV = -1;
gente.cargar(new GLTFLoader(), ASSETS + 'models/').catch(e => console.warn('Sin gente', e));
function tramoLibre(pts, libreEn, cerrado) { // puntos [x, z] -> el tramo libre más largo, con altura
  const ok = pts.map(([x, z]) => libreEn(x, z)), n = pts.length; if (cerrado && ok.every(Boolean)) return { i: 0, l: n + 1, cerrado };
  let bi = 0, bl = 0; for (let i = 0, l = 0; i < (cerrado ? 2 * n : n); i++) { l = ok[i % n] ? l + 1 : 0; if (l > bl && l <= n) { bl = l; bi = i - l + 1; } } return bl >= 8 ? { i: bi, l: bl, cerrado: false } : null;
}
function recorrido(k, pts, cerrado, libreEn, n) {
  const t = tramoLibre(pts, libreEn, cerrado); if (!t) return null; const p = []; for (let i = 0; i < t.l; i++) { const [x, z] = pts[(t.i + i) % pts.length]; p.push(x, groundY(x, z) + 0.02, z); }
  const m = t.l >> 1, paso = Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]); return { k, p, paso, largo: (t.l - 1) * paso, cerrado: t.cerrado, n: t.cerrado ? n : Math.ceil(n * t.l / pts.length), x: p[m * 3], z: p[m * 3 + 2] };
}
function sembrarGente() {
  const key = lat0 + '|' + lon0 + '|' + (CIU.a ? CIU.a.name : '') + '|' + WK; if (key !== genteK) { genteK = key; recorridos.clear(); gente.corre.clear(); genteX = 1e9; }
  if (Math.hypot(px - genteX, pz - genteZ) < 30 && genteV === sueloV) return; let faltan = 0, cupo = recorridos.size ? 1 : 1e9; const R = gente.R + 90, L = []; for (const [k, r] of recorridos) if (Math.hypot(r.cx - px, r.cz - pz) > R + 150) recorridos.delete(k);
  if (CIU.a) { const P = CIU.P, c = CIU.c, s = CIU.s, ox = px - CIU.x, oz = pz - CIU.z, u0 = ox * c + oz * s, w0 = -ox * s + oz * c, mundo = (u, w) => [CIU.x + u * c - w * s, CIU.z + u * s + w * c];
    const pasa = (x, z) => { const rp = nearRoad(x, z); if (rp >= 0 && NR.d < RPw[rp] + 1.6 || EXPL.some(q => Math.hypot(q.x - x, q.z - z) < 42) || HIT && Math.hypot(x - HIT.cx, z - HIT.cz) < 18) return false; terrainH(x, z, 8); return TI.urb > 0.07 && terrainH(x, z, 8) > TI.water + 0.5; };
    for (let i = Math.floor((u0 - R) / P); i <= Math.floor((u0 + R) / P); i++) for (let j = Math.floor((w0 - R) / P); j <= Math.floor((w0 + R) / P); j++) {
      const m = mundo((i + 0.5) * P, (j + 0.5) * P), d = Math.hypot(m[0] - px, m[1] - pz), k = (i + 512) * 1024 + j + 512; if (d > R) continue;
      const viejo = recorridos.get(k); if (!viejo || viejo.v !== sueloV) if (cupo-- <= 0) faltan++; else { const f = urbEn(m[0], m[1]); let r = null; if (f > 0.08) { const pop = CIU.l.reduce((a, q) => Math.hypot(q.x - m[0], q.z - m[1]) < q.r && q.pop > a ? q.pop : a, 0), ce = smooth(0.25, 0.7, f) * smooth(40, 900, pop), a0 = i * P + medioAncho(i) + 1.9, a1 = (i + 1) * P - medioAncho(i + 1) - 1.9, b0 = j * P + medioAncho(j) + 1.9, b1 = (j + 1) * P - medioAncho(j + 1) - 1.9, W = a1 - a0, D = b1 - b0, n = Math.round((W + D) * 2 / 2.5), pts = [];
          for (let q = 0; q < n; q++) { const t = q / n * 2 * (W + D); pts.push(t < W ? mundo(a0 + t, b0) : t < W + D ? mundo(a1, b0 + t - W) : t < 2 * W + D ? mundo(a1 - (t - W - D), b1) : mundo(a0, b1 - (t - 2 * W - D))); } r = recorrido(k, pts, true, pasa, 3 + Math.round(6 * f + 30 * ce)); } r = r || {}; r.cx = m[0]; r.cz = m[1]; r.v = sueloV; recorridos.set(k, r); }
      const r = recorridos.get(k); if (r && r.p) L.push([d, r]);
    } }
  EXPL.forEach((q, i) => { if (Math.hypot(q.x - px, q.z - pz) > R) return; const pts = []; for (let u = -12; u <= 18; u += 2) pts.push([q.x + u * q.tx - 4.9 * q.tz, q.z + u * q.tz + 4.9 * q.tx]); // por delante del local
    const k = 2e6 + Math.abs(Math.round(q.x * 7 + q.z * 13)) % 90000, r = recorrido(k, pts, false, (x, z) => libre(x, z, 0.4), 3); if (r) L.push([Math.hypot(q.x - px, q.z - pz), r]); }); // en los paradores, unos pocos
  if (!faltan) { genteX = px; genteZ = pz; genteV = sueloV; } // si falta alguno, sigue en el próximo cuadro
  gente.poner(L.sort((a, b) => a[0] - b[0]).map(q => q[1]));
}
const AUTOSG = [];
function andarGente(dt) {
  sembrarGente(); AUTOSG.length = 0; const r = VEH[S.veh].rad; AUTOSG.push({ x: px, z: pz, tx: Math.sin(heading) * (v < 0 ? -1 : 1), tz: -Math.cos(heading) * (v < 0 ? -1 : 1), v, frente: r, atras: r }); for (const n of npcs) if (Math.hypot(n.x - px, n.z - pz) < gente.R) AUTOSG.push({ x: n.x, z: n.z, tx: Math.sin(n.giro), tz: -Math.cos(n.giro), v: n.golpe ? Math.hypot(n.vx, n.vz) : n.v, frente: n.rad, atras: n.cola || n.rad });
  const h = S.t / 3600 % 24, hora = h < 6 ? 0.1 : h < 8 ? lerp(0.1, 1, (h - 6) / 2) : h < 20 ? 1 : lerp(1, 0.25, (h - 20) / 4); gente.andar(dt, px, pz, AUTOSG, hora * (1 - 0.55 * clamp(CL.llu + CL.nie, 0, 1))); // de noche y con lluvia hay menos
}
/* afueras: galpones, talleres y casas sueltas al costado de la ruta antes de entrar. Cada vez menos al alejarse */
const ANCHO_CIU = 0.95; // la ciudad dibujada termina a esta parte del radio
const cintaDe = pop => clamp(220 + Math.sqrt(pop) * 14, 250, 900), enAfueras = (x, z) => CIU.l.some(c => { const d = Math.hypot(x - c.x, z - c.z) - c.r * ANCHO_CIU; return d > 0 && d < cintaDe(c.pop); });
function afueras() {
  const REG = CIU.reg, cas = REG.col, paso = 36; if (!CIU.l.length) return;
  for (const p of pieces.values()) {
    if (p.e.cls > 2 || segDist(px, pz, p.xs[0], p.zs[0], p.xs[p.n], p.zs[p.n]) > 1100) continue; const a = p.e.cum[p.i] / WK, b = p.e.cum[p.i + 1] / WK, hw = ROADW[p.e.cls] / 2;
    for (let k = Math.ceil(a / paso); k * paso < b; k++) {
      const u = (k * paso - a) / (b - a) * p.n, q = clamp(Math.floor(u), 0, p.n - 1), f = u - q, tx = (p.xs[q + 1] - p.xs[q]) / p.sl[q], tz = (p.zs[q + 1] - p.zs[q]) / p.sl[q], rx = lerp(p.xs[q], p.xs[q + 1], f), rz = lerp(p.zs[q], p.zs[q + 1], f); if (Math.hypot(rx - px, rz - pz) > 1100) continue;
      let D = 1e9, pop = 0; for (const c of CIU.l) { const d = Math.hypot(rx - c.x, rz - c.z) - c.r * ANCHO_CIU; if (d < D) { D = d; pop = c.pop; } } const cinta = cintaDe(pop); if (D < 12 || D > cinta) continue;
      for (const g of [1, -1]) {
        const H = n => hash(p.eid * 7 + k, g * 3 + 11, n), cerca = 1 - D / cinta; if (H(1) > 0.12 + 0.7 * cerca) continue;
        const gal = H(2) < (pop > 40 ? 0.25 + 0.4 * cerca : 0.15), sx = gal ? 16 + 13 * H(3) : 8 + 4 * H(3), sz = gal ? 13 + 7 * H(4) : 7 + 3 * H(4), off = hw + (gal ? 13 : 10) + 9 * H(5) + sz / 2, x = rx - tz * off * g, z = rz + tx * off * g, rot = Math.atan2(-tz, tx);
        if (urbEn(x, z) > 0.03 || EXPL.some(e => Math.hypot(e.x - x, e.z - z) < 75) || HIT && Math.hypot(x - HIT.cx, z - HIT.cz) < Math.min(HIT.r1, 260) || WK === 1 && zonaAt(lat0 - z / MLATK, lon0 + x / kx) > 0 || !libre(x, z, Math.hypot(sx, sz) / 2 + 1)) continue;
        const rp = nearRoad(x, z); if (rp >= 0 && NR.d < RPw[rp] + Math.hypot(sx, sz) / 2 + 2) continue; const ap = apoyo(x, z, rot, sx, sz, 1, 3); if (!ap) continue;
        const h = gal ? 4.6 + 2.2 * H(6) : 3.1 + 0.6 * H(6), en = 0.5 + 0.07 * Math.max(sx, sz), t = gal ? 'g1' : 'c1', m = inst[t]; if (m.n >= m.cap) return; const col = cas[Math.floor(H(7) * cas.length)];
        put(t, x, z, rot, sx, h + en, sz, ap.y - en + 0.2); m.mesh.setColorAt(m.n - 1, col); zocalo(x, z, rot, sx, sz, ap.y - en + 0.2, ap.mn); dosAguas(x, z, rot, sx, sz, ap.y + 0.2 + h, gal ? 0.16 : 0.34, 0.5, k * 5 + g + 1, col);
        if (gal && H(8) < 0.7 || !gal && H(8) < 0.12) { const d = sz / 2 + 0.14, lar = Math.min(6, sx * 0.5); QQ.setFromAxisAngle(YAX, rot + (g > 0 ? Math.PI : 0)); comercios.poner(MC.compose(V1.set(x + tz * d * g, ap.y + (gal ? 3.7 : 2.6), z - tx * d * g), QQ, SC.set(lar, 0.95, 0.2)), REG.idioma, [11, 3, 15, 14, 8, 11, 2, 5][Math.floor(H(9) * 8)]); } // repuestos, ferretería, lavadero, comidas, hotel...
      }
    }
  }
}
/* siluetas: lo que queda más allá de manzanas(), hasta varios kilómetros, para que la ciudad se vea venir. Se calcula de a poco y buildProps esconde lo que ya está dibujado de cerca */
const SIL = { lim: isMobile ? 3800 : 7000, cap: isMobile ? 3500 : 12000, l: [], key: '', x: 1e9, z: 1e9, gen: null };
SIL.mesh = new THREE.InstancedMesh(GEO.b0, casaMat, SIL.cap); SIL.mesh.setColorAt(0, new THREE.Color(1, 1, 1)); SIL.mesh.count = 0; SIL.mesh.frustumCulled = false; scene.add(SIL.mesh);
function* calcularSiluetas(out) {
  const ck = Math.sqrt(WK), P = CIU.P, l = nearPlaces(curLat(), curLon(), WK > 5 ? 3 : 1).map(c => ({ c, x: LX(c.lon), z: LZ(c.lat), r: c.r * ck / WK, pop: c.pop })).filter(q => q.pop > 15 && Math.hypot(q.x - px, q.z - pz) < q.r + SIL.lim), ox = px, oz = pz;
  for (const q of l) {
    const G = q.c === CIU.a ? CIU : gridDe(q), REG = VIDA.regionDe(q.c.country), sem = Math.round(q.c.lat * 100) * 131 + Math.round(q.c.lon * 100), rot = Math.atan2(-G.s, G.c), cT = REG.colT || (REG.colT = REG.torres.map(c => new THREE.Color(c))), cC = REG.col || (REG.col = REG.casas.map(c => new THREE.Color(c))), n = Math.ceil((q.r + Math.hypot(G.x - q.x, G.z - q.z)) / P);
    for (let i = -n; i < n; i++) for (let j = -n; j < n; j++) {
      const u = (i + 0.5) * P, w = (j + 0.5) * P, mx = G.x + u * G.c - w * G.s, mz = G.z + u * G.s + w * G.c, dc = Math.hypot(mx - q.x, mz - q.z), f = 1 - dc / q.r, d = Math.hypot(mx - ox, mz - oz); if (f < 0.05 || d > SIL.lim || d < 850 || esPlaza(i, j)) continue;
      if (l.some(o => o !== q && 1 - Math.hypot(mx - o.x, mz - o.z) / o.r > f)) continue; if (WK === 1 && zonaAt(lat0 - mz / MLATK, lon0 + mx / kx) > 0) continue;
      const casas = f < 0.22 + 0.5 * (1 - smooth(30, 800, q.pop)), H = k => hash(i * 7 + 3 + sem, j * 5 + 1, k); if (casas ? d > 4200 : d > 4500 && (i + j) % 2) continue;
      const y = terrainH(mx, mz, 72); if (y < TI.water + 1) continue; let mn = y, mx_ = y; for (const [a, b] of [[45, 45], [-45, 45], [45, -45], [-45, -45]]) { const h = terrainH(mx + a, mz + b, 72); mn = Math.min(mn, h); mx_ = Math.max(mx_, h); } if (mx_ - mn > 15) { yield; continue; } // ni en laderas ni en cumbres
      const centro = smooth(0.3, 0.75, f) * smooth(60, 1500, q.pop), barrio = 5 + 6 * smooth(20, 500, q.pop), hu = 20, B = [];
      if (casas) for (let k = 0; k < (d < 2400 ? 7 : 3); k++) { const t = H(k + 10) * 2 - 1, e = (k & 1 ? 1 : -1) * 36; B.push(k & 2 ? [t * 36, e, 11, 9, 3.6 + 2 * H(k + 20), 0] : [e, t * 36, 9, 11, 3.6 + 2 * H(k + 20), 0]); }
      else { const alto = k => Math.max(9.2, lerp(barrio * (0.7 + 0.6 * H(k)), (21 + 17 * H(k)) * REG.alto, centro)); B.push([-hu, 0, 42, 84, alto(1), 1], [hu + 2, -hu, 42, 42, alto(2), 1], [hu + 2, hu + 2, 42, 42, alto(3), 1]); if (centro > 0.55) for (let k = 0; k < 2; k++) if (H(k + 30) < REG.torre * 7) B.push([(k ? 1 : -1) * (22 + 12 * H(k + 40)), (H(k + 50) * 2 - 1) * 32, 21, 23, 46 + 38 * H(k + 60), 1]); }
      for (const [a, b, sx, sz, h, t] of B) { const en = 0.5 + 0.07 * Math.max(sx, sz) + 6, pal = t ? cT : cC; out.push({ mx, mz, d, m: new THREE.Matrix4().compose(V1.set(mx + a * G.c - b * G.s, y - en, mz + a * G.s + b * G.c), QQ.setFromAxisAngle(YAX, rot), SC.set(sx, h + en, sz)), c: pal[Math.floor(H(a * 3 + b + 400) * pal.length)] }); }
      yield;
    }
  }
}
function andarSiluetas() {
  const key = lat0 + '|' + lon0 + '|' + WK + '|' + (CIU.a ? CIU.a.name : '') + '|' + ELEV.on;
  if (!SIL.gen && (key !== SIL.key || Math.hypot(px - SIL.x, pz - SIL.z) > 400)) { if (key.split('|').slice(0, 3).join() !== SIL.key.split('|').slice(0, 3).join()) { SIL.l = []; ponerSiluetas(); } SIL.key = key; SIL.x = px; SIL.z = pz; SIL.out = []; SIL.gen = calcularSiluetas(SIL.out); }
  else if (SIL.gen && key !== SIL.key) { SIL.gen = null; SIL.key = ''; return; }
  if (!SIL.gen) return; const t = performance.now(); let n = 0; while (true) { if (SIL.gen.next().done) { SIL.gen = null; SIL.l = SIL.out.sort((a, b) => a.d - b.d); ponerSiluetas(); return; } if (++n % 8 === 0 && performance.now() - t > 1.6) return; }
}
function ponerSiluetas() {
  const R = (isMobile ? 800 : 1250), m = SIL.mesh; let n = 0; for (const q of SIL.l) { if (n >= SIL.cap) break; if (CIU.a && Math.hypot(q.mx - lastPropX, q.mz - lastPropZ) < R) continue; m.setMatrixAt(n, q.m); m.setColorAt(n++, q.c); }
  m.count = n; m.visible = n > 0; m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true;
}
/* piso de los paradores: una grilla apoyada en groundY, así el auto pisa justo lo que se ve */
const QP = new THREE.Quaternion(); let playaMesh = null;
function playas() {
  if (playaMesh) { scene.remove(playaMesh); playaMesh.geometry.dispose(); playaMesh = null; }
  const pos = [], uv = [], idx = [], U = [], W = []; for (let u = -EX.u; u <= EX.u; u += 2.5) U.push(u); for (let w = EX.w0; w <= EX.w1; w += 1.75) W.push(w);
  for (const q of EXPL) {
    if (Math.hypot(q.x - px, q.z - pz) > 1500) continue; const b = pos.length / 3;
    W.forEach((w, j) => U.forEach((u, i) => { const x = q.x + u * q.tx - w * q.tz, z = q.z + u * q.tz + w * q.tx; pos.push(x, groundY(x, z) + (j ? 0.03 : -0.05), z); uv.push(clamp(Math.min(EX.u - Math.abs(u), EX.w1 - w) / 12, 0, 0.5), 0); // el borde de afuera se deshace en tierra
      if (i && j) { const n = U.length, a = b + j * n + i; idx.push(a - n - 1, a, a - n, a - n - 1, a - 1, a); } }));
  }
  if (!pos.length) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  playaMesh = new THREE.Mesh(g, calleMat); playaMesh.frustumCulled = false; playaMesh.renderOrder = 0.8; playaMesh.receiveShadow = true; scene.add(playaMesh);
}
function buildProps() {
  propsDirty = false; lastPropX = px; lastPropZ = pz;
  for (const k in inst) inst[k].n = 0; solidos.clear(); estaciones.length = 0;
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
  }
  for (const q of EXPL) { // paradores
    estaciones.push([q.x, q.z]); const rot = Math.atan2(-q.tz, q.tx), m = inst.station; if (m.n >= m.cap) continue;
    QP.setFromAxisAngle(YAX, rot); QQ.setFromAxisAngle(V1.set(0, 0, 1), Math.atan(q.g)); QQ.premultiply(QP); M4.compose(V1.set(q.x, q.y, q.z), QQ, SC.set(1, 1, 1)); m.mesh.setMatrixAt(m.n++, M4); // acompaña la pendiente de la playa
    for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) mask.add(mk(q.x + a * 14, q.z + b * 14));
    if (Math.hypot(q.x - px, q.z - pz) < 700) for (const [u, w, hx, hz] of [[4, 12.2, 12.9, 6.3], [-11.7, -17.3, 0.6, 1.6], ...[8.2, 0.5, -7.2].flatMap(u => [[u, -7.8, 1.35, 0.75], [u, -0.8, 1.35, 0.75]])]) solido({ x: q.x + u * q.tx - w * q.tz, z: q.z + u * q.tz + w * q.tx, c: Math.cos(rot), s: Math.sin(rot), hx, hz }, Math.hypot(hx, hz)); // local, tótem y surtidores
  }
  playas();
  if (HIT) { // alrededor del hito no hay casas ni árboles, y el monumento se choca
    const R = Math.min(HIT.r1, HIT.h.id === 'obelisco' ? 40 : 260); for (let a = -R; a <= R; a += 14) for (let b = -R; b <= R; b += 14) if (a * a + b * b < R * R) mask.add(mk(HIT.cx + a, HIT.cz + b));
    const L = { obelisco: 5.6, mitad: 9.2, sol: 111, mano: 2.6, polar: 2.8 }[HIT.h.id]; if (L) solido({ x: HIT.cx, z: HIT.cz, c: HIT.ox, s: -HIT.oz, hx: HIT.h.id === 'polar' ? 0.3 : L, hz: L }, L * 1.5);
  }
  buildZona(mask, mk);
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
    if (ELEV.on && zonaAt(clat, clon) === 1) { // vegetación según el suelo real: bosque de lenga, casi sin coníferas
      const dc = Math.hypot(LX(clon) - px, LZ(clat) - pz), n = (dc < 700 ? 90 : 36) >> (isMobile ? 1 : 0);
      for (let k = 0; k < n; k++) {
        const x = x0 + hash(cx, cy, k * 3 + 1200) * wX, z = z0 - hash(cx, cy, k * 3 + 1201) * wZ, q = hash(cx, cy, k * 3 + 1202); if (mask.has(mk(x, z))) continue;
        zonaAt(lat0 - z / MLATK, lon0 + x / kx); const c = ZONA.c, sc = 0.9 + hash(cx, cy, k + 1700) * 0.9;
        const type = c === 60 || c === 70 ? (q < 0.12 ? 'rock' : 0) : c === 20 && q < 0.3 || c === 10 && q < 0.25 || (c === 30 || c === 100) && q < 0.06 ? 'shrub' : 0;
        if (type) put(type, x, z, q * 60, sc, sc * (0.85 + hash(cx, cy, k + 1900) * 0.5), sc);
      }
      if (WK === 1) continue;
    }
    if (!(ELEV.on && zonaAt(clat, clon) === 1)) for (let pi = 0; pi < b.props.length; pi++) {
      if (b.props[pi][0] === 'conifer' || b.props[pi][0] === 'broadleaf') continue; // los árboles los siembra el bosque
      if (city && cf > 0.06) continue; const type = b.props[pi][0], dens = b.props[pi][1] * (city ? 0.25 : 1);
      const n = Math.floor(dens + hash(cx, cy, 100 + pi));
      for (let k = 0; k < n; k++) {
        const x = x0 + hash(cx, cy, 200 + pi * 40 + k) * wX, z = z0 - hash(cx, cy, 300 + pi * 40 + k) * wZ; if (mask.has(mk(x, z))) continue;
        const sc = 1.1 + hash(cx, cy, 400 + pi * 40 + k) * 1.2;
        put(type, x, z, hash(cx, cy, 500 + k) * 6.28, sc, sc * (0.8 + hash(cx, cy, 600 + k) * 0.5), sc);
      }
    }
  }
  manzanas(); costados(); carteles(); ponerSiluetas(); // al final: ya se sabe dónde quedó cada edificio
  for (const k in inst) { const m = inst[k]; for (const q of m.parts || [m.mesh]) q.count = m.n; m.mesh.instanceMatrix.needsUpdate = true; }
}

/* ---------- tráfico ---------- */
const npcs = []; let npcTimer = 2;
const NCOL = [0xe6e6e2, 0xe6e6e2, 0xb4b8bb, 0xb4b8bb, 0x55595e, 0x55595e, 0x1b1d20, 0x8e1f26, 0x27466e, 0x6f8ea6, 0x2f4a38, 0xa8926a, 0xc08a2c]; // los más comunes, repetidos
function clearNpcs() { for (const n of npcs) scene.remove(n.mesh); npcs.length = 0; }
function spawnNpc() {
  if (!nav || nav.dist > 30) return;
  const st = { eid: nav.eid, i: nav.i, u: nav.u, dir: nav.dir };
  advance(st, 500 + Math.random() * 500, straightest); if (st.lost || st.end) return;
  if (Math.random() < 0.55) st.dir = -st.dir;
  const truck = Math.random() < 0.25, largo = truck && gltfCache.reparto && nav.e.cls < 2 && Math.random() < (cityNow ? 0.2 : 0.55), col = NCOL[Math.floor(Math.random() * NCOL.length)], mesh = largo ? semiNpc(col) : npcMesh(truck ? 'truck' : 'auto', col), vd = (truck ? 62 : 78) / 3.6 + Math.random() * 7;
  scene.add(mesh); const ruedas = []; mesh.traverse(o => { if (/^Wheel_/.test(o.name)) ruedas.push(o); });
  const corto = mesh.userData.largo === 6; mesh.rotation.order = 'YXZ'; VIDA.luces(mesh); npcs.push({ st, v: vd, vd, la: 0, masa: largo ? 9 : truck ? (corto ? 3 : 6) : 1, acop: mesh.userData.acoplado, cir: largo ? [2.2, 0, -2.2, -4.4, -6.6, -8.8, -11, -12] : truck ? (corto ? [2, 0.7, -0.7, -2] : [3.4, 1.2, -1.2, -3.4]) : [1.15, -1.15], mesh, ruedas, rad: largo ? 3.6 : truck ? (corto ? 3.1 : 4.4) : 2.2, cola: largo ? 12.6 : 0, espera: 0, pasa: 0, boc: 0 });
}
/* cada vehículo mira quién tiene adelante: frena, toca bocina, se corre a la banquina o pasa al que está detenido */
function manejarNpc(n, dt) {
  const st = n.st, carr = st.cls === 2 ? 1.9 : 2.3, mano = n.pasa ? -carr : carr, yo = { x: px, z: pz, vx: Math.sin(heading) * v + Math.cos(heading) * vLat, vz: -Math.cos(heading) * v + Math.sin(heading) * vLat, rad: VEH[S.veh].rad, yo: 1, rojo: VIDA.semaforoAdelante(px, pz, Math.sin(heading), -Math.cos(heading), 0) < 40 }; n.rojo = 0;
  let vt = n.vd * (1 - 0.18 * CL.moj - 0.4 * CL.suelo - 0.35 * CL.nieb), corre = 0, frente = 1e9, tapa = null;
  { const c = { ...st }; advance(c, 14 + n.v * 1.3, straightest); if (!c.lost && !c.end && isFinite(c.tx)) { const an = Math.acos(clamp(c.tx * st.tx + c.tz * st.tz, -1, 1)); if (an > 0.12) vt = Math.min(vt, Math.max(5, Math.sqrt(4.5 * (14 + n.v * 1.3) / an))); } else if (c.end) vt = Math.min(vt, 6); }
  for (const o of [yo, ...npcs]) {
    if (o === n || !isFinite(o.x)) continue; const dx = o.x - n.x, dz = o.z - n.z, f = dx * st.tx + dz * st.tz, s = -dx * st.tz + dz * st.tx + n.la, va = (o.vx || 0) * st.tx + (o.vz || 0) * st.tz; if (f < -9 || f > 130) continue; // s: posición respecto del eje de la ruta
    if (va < -2 && f > 0) { frente = Math.min(frente, f); if (Math.abs(s - n.la) < 2.8 && f < 90) { corre = clamp(s + (s > n.la + 0.3 ? -2.9 : 2.9), -4, 5.6) - mano; vt = Math.min(vt, 13); /* esquiva por el lado con más lugar */ if (o.yo && n.boc <= 0 && f < 60) { n.boc = 4; if (SON) SON.bocina(0.05 + 0.13 * (1 - f / 75)); } } if (Math.abs(s - n.la) < 1.3 && f < 32) vt = 0; continue; }
    const libre = f - n.rad - (o.cola || o.rad) - 2.5; if (f > 0 && Math.abs(s - n.la) < 1.75) { vt = Math.min(vt, Math.sqrt(Math.max(0, 2 * 3.6 * (libre - n.v * 0.5))) + Math.max(0, va)); if (va < 3 && libre < 22) { if (o.rojo) n.rojo = 1; else tapa = o; } } if (n.pasa && Math.abs(s - carr) < 1.9) n.pasa = 0.8;
  }
  { const l = VIDA.semaforoAdelante(n.x, n.z, st.tx, st.tz, n.v * n.v / 7) - n.rad; if (l < 100) { vt = Math.min(vt, Math.sqrt(Math.max(0, 7 * (l - 0.4 - n.v * 0.3)))); n.rojo = 1; } if (n.rojo) tapa = null; }
  n.boc -= dt; n.espera = tapa ? n.espera + dt : 0; if (tapa && n.espera > 1.2 && n.boc <= 0 && tapa.yo) { n.boc = 7; if (SON) SON.bocina(0.1); }
  if (n.espera > 2.6 && frente > 110) { n.pasa = 3.5; n.espera = 0; } if (n.pasa) { n.pasa = Math.max(0, n.pasa - dt); if (frente < 70 && !tapa) n.pasa = 0; vt = Math.min(vt < 1 ? 6 : vt, 11); }
  n.v = Math.max(0, n.v + clamp(vt - n.v, -7.5 * dt * (1 - 0.4 * CL.suelo), 1.9 * dt)); const la0 = n.la, giro = corre ? 2.6 : 2; n.la += clamp(mano + corre - n.la, -giro * dt, giro * dt) * Math.min(1, n.v / 4); n.gira = Math.atan2((n.la - la0) / dt, Math.max(4, n.v));
}
function updateNpcs(dt) {
  if (dt <= 0) return; const cls = nav ? nav.e.cls : 2, max = (cls === 0 ? 6 : cls === 1 ? 4 : 2) + (cityNow ? (isMobile ? 3 : 7) : 0); VIDA.andarSemaforos(dt);
  npcTimer -= dt; if (npcTimer < 0) { npcTimer = (cityNow ? 0.8 : 1.5) + Math.random() * (cityNow ? 2 : 4); if (npcs.length < max) spawnNpc(); }
  let cerca = null;
  for (let k = npcs.length - 1; k >= 0; k--) {
    const n = npcs[k], st = n.st; let y, tx, tz;
    if (n.golpe) { // después de un choque resbala, gira y queda detenido; a los segundos se corre a la banquina
      const sp = Math.hypot(n.vx, n.vz), f = Math.max(0, 1 - 6.5 * dt / Math.max(0.01, sp)); n.vx *= f; n.vz *= f; n.x += n.vx * dt; n.z += n.vz * dt; n.giro += n.w * dt; n.w *= Math.exp(-dt * 2.2); n.v = 0; n.golpe += dt;
      if (n.golpe > 4 && n.golpe < 9 && sp < 0.5) { const e = -(n.x - st.x) * st.tz + (n.z - st.z) * st.tx, q = clamp((ROADW[st.cls] / 2 + 2.6) - e, 0, 1.6 * dt); n.x -= st.tz * q; n.z += st.tx * q; }
      tx = Math.sin(n.giro); tz = -Math.cos(n.giro); y = groundY(n.x, n.z); if (Math.hypot(n.x - st.x, n.z - st.z) < ROADW[st.cls] / 2) y = Math.max(y, st.y);
    } else {
      if (n.la === 0) { advance(st, 0.01, straightest); n.la = st.cls === 2 ? 1.9 : 2.3; n.x = st.x - st.tz * n.la; n.z = st.z + st.tx * n.la; } manejarNpc(n, dt); advance(st, n.v * dt, straightest);
      n.x = st.x - st.tz * n.la; n.z = st.z + st.tx * n.la; n.vx = st.tx * n.v; n.vz = st.tz * n.v; const g = Math.atan2(st.tx, -st.tz) + (n.gira || 0); n.giro = g; tx = Math.sin(g); tz = -Math.cos(g); y = st.y;
    }
    const dx = n.x - px, dz = n.z - pz, d = Math.hypot(dx, dz); if (st.lost || (st.end && !n.golpe) || !isFinite(st.x) || !isFinite(d) || d > (n.golpe ? 700 : 1500)) { scene.remove(n.mesh); npcs.splice(k, 1); continue; }
    n.mesh.position.set(n.x, y, n.z); n.mesh.rotation.y = -n.giro;
    if (d < 500) { const l = n.acop ? 5 : 1.6, a = groundY(n.x + tx * 1.6, n.z + tz * 1.6), b = groundY(n.x - tx * l, n.z - tz * l), c = Math.atan2(a - b, l + 1.6); n.cab = n.cab === undefined ? c : lerp(n.cab, c, Math.min(1, dt * 6)); n.mesh.rotation.x = n.golpe ? n.mesh.rotation.x : n.cab; } // acompaña la pendiente
    if (n.acop) { if (n.gA === undefined) n.gA = n.giro; n.gA += Math.sin(n.giro - n.gA) * n.v / 9 * dt; const q = clamp(wrap(n.giro - n.gA), -1.2, 1.2); n.gA = n.giro - q; n.acop.rotation.y = q; } // el acoplado sigue al camión con retraso en las curvas for (const w of n.ruedas) w.rotation.x -= n.v / (w.position.y || 0.42) * dt; if (!cerca || d < cerca.d) cerca = { d, v: Math.hypot(n.vx - Math.sin(heading) * v, n.vz + Math.cos(heading) * v) };
    if (d < (n.cola || n.rad) + 5) for (const a of VEH[S.veh].cir) for (const b of n.cir) { // círculos contra círculos
      const x = px + Math.sin(heading) * a, z = pz - Math.cos(heading) * a, ex = x - n.x - tx * b, ez = z - n.z - tz * b, l = Math.hypot(ex, ez), R = n.masa > 1 ? 2.1 : 1.85; if (l >= R || l < 0.01) continue;
      const fza = rebotar(ex / l, ez / l, R - l, n); if (fza > 1.2) { n.golpe = n.golpe && n.golpe < 4 ? n.golpe : 0.01; n.w = clamp(n.w || 0, -1, 1) + (tx * ez - tz * ex) / l * Math.sign(b) * fza * 0.14 / n.masa; }
    }
  }
  otroCerca = cerca;
}
let otroCerca = null;

/* ---------- clima ----------
   Sale del bioma, la altura y la hora, siempre igual para el mismo lugar y momento: por eso el pronóstico del plan se cumple. */
const CLIMA = { subpolar: [0.3, 0.2, 0.06, 0.16], steppeCold: [0.2, 0.1, 0.03, 0.4], steppe: [0.2, 0.07, 0.02, 0.42], pampa: [0.2, 0.18, 0.1, 0.06], andes: [0.2, 0.18, 0.06, 0.2], coldforest: [0.24, 0.34, 0.12, 0.03], mediterranean: [0.15, 0.12, 0.17, 0.05], desertS: [0.08, 0, 0.14, 0.14], desert: [0.1, 0.04, 0, 0.2], jungle: [0.24, 0.34, 0.08, 0], scrub: [0.18, 0.12, 0.02, 0.1], savanna: [0.2, 0.22, 0.04, 0.04], prairie: [0.2, 0.2, 0.05, 0.16], rockies: [0.24, 0.22, 0.06, 0.1], forest: [0.22, 0.24, 0.1, 0.04], boreal: [0.26, 0.24, 0.08, 0.05], alaskaMtn: [0.26, 0.26, 0.1, 0.12], tundra: [0.28, 0.18, 0.16, 0.18] }; // nublado, lluvia, niebla, viento
const CL = { nub: 0, llu: 0, nie: 0, nieb: 0, vie: 0, dir: 0, raf: 1, temp: 12, moj: 0, suelo: 0, tipo: 'despejado' }, CNOM = { despejado: ['☀️', 'despejado'], nublado: ['☁️', 'nublado'], lluvia: ['🌧️', 'lluvia'], nieve: ['🌨️', 'nieve'], niebla: ['🌫️', 'niebla'], viento: ['💨', 'viento fuerte'] };
let climaT = 0, climaObj = null, rayo = 0, truenoT = -1, climaFijo = null;
function climaEn(lat, lon, t) {
  const turno = Math.floor(t / 10800), a = Math.floor(lat / 1.5), b = Math.floor(lon / 2), q = CLIMA[biomeName(lat, lon)] || [0.2, 0.15, 0.05, 0.05], r = hash(a, b, turno * 7 + 1), f = 0.55 + 0.45 * hash(a, b, turno * 7 + 2), hr = (t / 3600) % 24;
  const temp = Math.round(31 - 0.38 * Math.abs(lat) - 0.005 * Math.max(0, elevAt(lat, lon)) + 9 * (hash(a, b, Math.floor(t / 86400) + 900) - 0.5) + 4 * Math.sin((hr - 9) / 12 * Math.PI)), dir = hash(a, b, Math.floor(t / 86400) + 77) * 6.28;
  let tipo = r < q[1] ? 'lluvia' : r < q[1] + q[2] ? 'niebla' : r < q[1] + q[2] + q[3] ? 'viento' : r < q[0] + q[1] + q[2] + q[3] ? 'nublado' : 'despejado'; if (climaFijo) tipo = climaFijo; else if (tipo === 'lluvia' && temp < 3) tipo = 'nieve';
  const c = { tipo, temp, dir, nub: 0.08, llu: 0, nie: 0, nieb: 0, vie: 0.06 }; if (tipo === 'nublado') c.nub = 0.75; if (tipo === 'lluvia') { c.llu = f; c.nub = 1; c.vie = 0.3 * f; } if (tipo === 'nieve') { c.nie = f; c.nub = 1; c.vie = 0.2; } if (tipo === 'niebla') { c.nieb = f; c.nub = 0.9; c.vie = 0; } if (tipo === 'viento') { c.vie = f; c.nub = 0.35; } return c;
}
function updateClima(dt, ya) {
  climaT -= dt; if (climaT <= 0 || !climaObj || ya) { climaT = 2; const c = climaEn(curLat(), curLon(), S.t); if (climaObj && c.tipo !== climaObj.tipo && !ya && !['despejado', 'nublado'].includes(c.tipo)) toast({ lluvia: 'Empieza a llover: el asfalto agarra menos.', nieve: 'Está nevando: frená con tiempo.', niebla: 'Entrás en un banco de niebla.', viento: 'Viento fuerte de costado: agarrá bien el volante.' }[c.tipo], 4500); climaObj = c; }
  const o = climaObj, k = ya ? 1 : 1 - Math.exp(-dt / 7); for (const q of ['nub', 'llu', 'nie', 'nieb', 'vie']) CL[q] = lerp(CL[q], o[q], k); CL.dir += wrap(o.dir - CL.dir) * k; CL.temp = o.temp; CL.tipo = o.tipo;
  CL.moj = clamp(ya ? +(o.llu > 0) : CL.moj + (CL.llu > 0.1 ? dt / 14 : -dt / 70), 0, 1); CL.suelo = clamp(ya ? +(o.nie > 0) * 0.9 : CL.suelo + (CL.nie > 0.1 ? dt / 35 : -dt / 60), 0, 0.95); REAL.MOJ.value = CL.moj; REAL.NIE.value = CL.suelo;
  const t = grassTime.value; CL.raf = 0.6 + 0.5 * Math.sin(t * 0.8) * Math.sin(t * 0.31 + 2); rayo = Math.max(0, rayo - dt * 5); if (truenoT > 0 && (truenoT -= dt) <= 0 && SON) SON.trueno();
  if (CL.llu > 0.8 && CL.temp > 9 && truenoT <= 0 && Math.random() < dt / 16) { rayo = 1; truenoT = 0.6 + Math.random() * 2.5; }
}
function pronostico(pts) { // qué clima toca en cada parte del camino, a la hora en que se pasaría
  const out = []; for (let k = 0; k <= 8; k++) { const q = pts[Math.floor((pts.length - 1) * k / 8)], c = climaEn(q.lat, q.lon, S.t + q.t * 1.15); if (!out.length || out[out.length - 1].tipo !== c.tipo) out.push({ tipo: c.tipo, m: q.m }); }
  const malos = out.filter(o => !['despejado', 'nublado'].includes(o.tipo)); if (!malos.length) return 'Buen tiempo en todo el camino.';
  return malos.slice(0, 3).map(o => { const t = CNOM[o.tipo]; return `${t[0]} ${t[1]} ${o.m < 5000 ? 'al salir' : 'a los ' + fmtKm(o.m)}`; }).join(', ') + '.';
}
const cielo = new REAL.Cielo(scene);

/* ---------- sonido ---------- */
let SON = null, sonidoOn = true, radioOn = false; try { sonidoOn = localStorage.getItem('ua_sonido') !== 'no'; radioOn = localStorage.getItem('ua_radio') === 'si'; } catch (e) {}
function prenderSonido() { if (SON || !sonidoOn) return; try { SON = new Sonido(new (window.AudioContext || window.webkitAudioContext)()); } catch (e) { sonidoOn = false; } }
for (const e of ['pointerdown', 'keydown']) addEventListener(e, () => { prenderSonido(); if (SON && sonidoOn && SON.c.state === 'suspended' && !document.hidden) SON.c.resume(); }); // el navegador exige un toque antes de sonar
document.addEventListener('visibilitychange', () => { if (SON) document.hidden || !sonidoOn ? SON.c.suspend() : SON.c.resume(); });
function cambiarRadio() { radioOn = !radioOn; try { localStorage.setItem('ua_radio', radioOn ? 'si' : 'no'); } catch (e) {} toast(!sonidoOn && radioOn ? 'El sonido está apagado: prendelo en Parar.' : radioOn ? '📻 ' + nombreEstilo(estiloDe(country)) : 'Radio apagada', 2200); $('bRadio').classList.toggle('primary', radioOn); }
function sonar(dt) {
  if (!SON || !sonidoOn) return; const off = !nav || nav.dist > ROADW[nav.e.cls] / 2 + 1.5, q = !running || paused;
  SON.actualizar({ v: Math.hypot(v, vLat), acel: input.g || (pilot.on ? clamp(acelX * 0.35 + 0.3, 0, 1) : 0), freno: input.b, ripio: !off && nav.e.cls === 2, campo: off, lluvia: CL.llu, viento: CL.vie, nieve: CL.suelo, van: S && S.veh === 'camper', quieto: q, otro: otroCerca }, dt);
  SON.radio(radioOn && running && S ? estiloDe(country) : null); SON.programar();
}

/* ---------- fotos y álbum ---------- */
let album = {}; try { album = JSON.parse(localStorage.getItem('ua_album')) || {}; } catch (e) {}
const hitoCerca = () => HIT && Math.hypot(px - HIT.x, pz - HIT.z) < (HIT.r1 > 1000 ? 900 : 420) ? HIT.h : null;
function sacarFoto(h) {
  const dx = HIT.h.sep ? HIT.cx - px : 0, dz = HIT.h.sep ? HIT.cz - pz : 0, a0 = HIT.h.sep ? Math.atan2(dx, -dz) : heading, d = HIT.h.sep ? Math.hypot(dx, dz) : 160, a = a0 + 0.3, pos = camera.position.clone(), rot = camera.quaternion.clone(), fov = camera.fov, asp = camera.aspect; // encuadra el vehículo adelante y el lugar atrás
  camera.position.set(px - Math.sin(a) * 9.5, 0, pz + Math.cos(a) * 9.5); camera.position.y = Math.max(carY + 1.9, groundY(camera.position.x, camera.position.z) + 1.4);
  const ang = Math.atan2(HIT.y + h.foco * 1.9 - camera.position.y, d + 9); camera.fov = clamp(ang / RAD * 1.75, 46, 82); camera.lookAt(camera.position.x + Math.sin(a0) * 50, camera.position.y + Math.tan(clamp(ang * 0.42, 0.02, 0.55)) * 50, camera.position.z - Math.cos(a0) * 50); camera.updateProjectionMatrix();
  const col = hito && hito.visible; if (hito) hito.visible = false; composer.render(0); const c = document.createElement('canvas'), W = 720, H = 480, sw = canvas.width, sh = canvas.height, k = Math.max(W / sw, H / sh); c.width = W; c.height = H; c.getContext('2d').drawImage(canvas, (W - sw * k) / 2, (H - sh * k) / 2, sw * k, sh * k); if (hito) hito.visible = col;
  camera.position.copy(pos); camera.quaternion.copy(rot); camera.fov = fov; camera.aspect = asp; camera.updateProjectionMatrix();
  const img = c.toDataURL('image/jpeg', 0.8), nueva = !album[h.id]; album[h.id] = { img, dia: dayNum(S.t), hora: fmtClock(S.t), clima: CL.tipo }; try { localStorage.setItem('ua_album', JSON.stringify(album)); } catch (e) { toast('No queda lugar para guardar la foto en este navegador.'); }
  if (SON) SON.camara(); $('fotoImg').src = img; $('fotoTxt').textContent = h.name; $('fotoSub').textContent = `Día ${dayNum(S.t)}, ${fmtClock(S.t)} · ${h.country}` + (nueva ? ` · foto nueva: +${money(30)}` : ''); $('foto').classList.remove('hide'); $('fotoX').focus();
  if (nueva) S.money += 30; const m = misionDe('foto'); if (m && m.hito === h.id) cumplirMision('¡Qué postal!'); save(true); updateHud();
}
function verAlbum() {
  const n = HITOS.filter(h => album[h.id]).length, box = $('albumLis'); $('albumT').textContent = `Álbum del viaje: ${n} de ${HITOS.length}`; box.innerHTML = '';
  for (const h of HITOS) { const f = album[h.id], d = document.createElement('figure'), c = document.createElement('figcaption'), s = document.createElement('small'); if (f && /^data:image\/jpeg/.test(f.img)) { const i = document.createElement('img'); i.src = f.img; i.alt = h.name; d.append(i); } else { const v = document.createElement('div'); v.textContent = '?'; d.append(v); } c.textContent = h.name; s.textContent = f ? `Día ${f.dia}, ${f.hora}` : h.country; c.append(s); d.append(c); box.append(d); }
  $('album').classList.remove('hide'); $('albumX').focus();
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
  $('money').textContent = money(S.money); $('clima').textContent = `${CNOM[CL.tipo][0]} ${CL.temp}°`; $('clima').title = CNOM[CL.tipo][1];
  setBar('bHun', S.hun); setBar('bEne', S.ene); setBar('bBla', S.bla); setBar('bHyg', S.hyg); setBar('bFue', S.fuel / VEH[S.veh].tank * 100);
  $('kmh').textContent = Math.round(Math.abs(v) * 3.6);
  $('pilotTxt').textContent = pilot.on ? `Piloto: ${Math.round(pilot.target * 3.6)} km/h (▲▼ ajusta)` : '';
  $('bPilot').classList.toggle('primary', pilot.on);
}
function updateSlowHud() {
  const lat = curLat(), lon = curLon(), np = nearestPlace(lat, lon, 4);
  placeNear = np; cityNow = np && np.d < radio(np.p) ? np.p : null;
  if (np && np.p.country !== country) { if (country) toast('Bienvenido a ' + np.p.country, 4000); country = np.p.country; }
  const offroad = !nav || nav.dist > 25;
  $('road').textContent = (offroad ? 'Fuera de ruta' : roadLabel(nav.e)) + (country ? ' · ' + country : '');
  let txt = np ? (cityNow ? 'En ' + np.p.name : `${np.p.name} a ${Math.round(np.d / 1000)} km`) : '';
  if (nav && !offroad) { // próximo parador en el sentido de marcha
    let best = 1e12; for (const s of paradores(nav.e)) { const d = (s - nav.s) * nav.dir; if (d > 0 && d < best) best = d; }
    if (enParador()) txt += ' · Parador acá'; else if (best < 1e11) txt += best < 1000 * WK ? ` · Parador a ${Math.max(50, Math.round(best / WK / 50) * 50)} m` : ` · Parador en ${Math.round(best / 1000)} km`;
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
  S.t += sec; // el día se cobra al cerrar la jornada, según la misión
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
  setTimeout(() => { fn(); save(true); updateHud(); setTimeout(() => { f.classList.remove('on'); if (running && S.t >= S.plan.fin - 7200) abrirPlan(); else if ($('menu').classList.contains('hide') && running) paused = false; else buildMenu(); }, 900); }, 700);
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
    if (Math.hypot(LX(nodeLon[node]) - px, LZ(nodeLat[node]) - pz) > 250) continue; // el ferry se toma en el muelle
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
  const atPar = enParador();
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
  accionesMision(add);
  for (const f of ferryOptions()) {
    const np = nearestPlace(nodeLat[f.node], nodeLon[f.node], 2), hrs = Math.max(0.5, Math.round((f.len / 1000 / 28 + 0.4) * 2) / 2), cost = Math.round(Math.max(15, f.len / 1000 * 0.6) * (S.veh === 'camper' ? 1.3 : 1));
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
    add('Restaurante', 'Comida completa · 45 min', Math.round(13 * k * sm), () => { addTime(2700); S.hun = clamp(S.hun + 85, 0, 100); S.bla = Math.max(S.bla, 70); const m = misionDe('plato'); if (m && enLugar(m.lugar)) cumplirMision('Riquísimo.'); });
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
    add(S.veh === 'camper' ? 'Dormir en el motorhome (8 h)' : 'Acampar junto al jeep (8 h)', `Recuperás ${Math.round(veh.camp * 100)}% del sueño`, 0, () => sleepFor(8, veh.camp, 'Acampás bajo las estrellas. Dormís 8 horas.'));
    if (!atPar) add('Baño en la naturaleza', 'Resuelve, pero no es muy higiénico', 0, () => { S.bla = 100; S.hyg = Math.max(0, S.hyg - 8); }, S.bla < 98);
  } else add('Siesta en el vehículo (2 h)', 'En la ciudad no se puede acampar', 0, () => sleepFor(2, 0.6, 'Una siesta corta…'));
  if (S.prov > 0) add(`Comer provisiones (quedan ${S.prov})`, veh.shower ? 'Cocinás en el motorhome · 20 min' : 'Algo rápido · 15 min', 0, () => { S.prov--; addTime(veh.shower ? 1200 : 900); S.hun = clamp(S.hun + (veh.shower ? 60 : 45), 0, 100); }, S.hun < 95);
  if (veh.shower) add('Ducha del motorhome', '15 min', 0, () => { addTime(900); S.hyg = Math.max(S.hyg, 90); }, S.hyg < 88);
  if (S.fuel < 0.5 && !city && !atPar) { const b = document.createElement('button'); b.innerHTML = '<span>Pedir auxilio<small>Te traen 10 L · 2 horas de espera · se puede pagar a deuda</small></span><em>$120</em>'; b.onclick = () => { pay(120); S.fuel += 10; addTime(7200); save(true); updateHud(); buildMenu(); }; acts.appendChild(b); }
  if (offroad) { const b = document.createElement('button'); b.innerHTML = '<span>Volver a la ruta<small>Te remolcan hasta el camino más cercano · 1 hora</small></span><em>$30</em>'; b.onclick = () => { pay(30); addTime(3600); backToRoad(); save(true); updateHud(); buildMenu(); }; acts.appendChild(b); }
  if (GAR.abierto) { acts.append(GAR.el); verGaraje(S.veh); }
  { const b = document.createElement('button'); b.innerHTML = '<span>Colores del vehículo<small>' + (GAR.abierto ? 'Tocá para cerrar' : 'Carrocería y detalles') + '</small></span><em>Gratis</em>'; b.onclick = () => { GAR.abierto = !GAR.abierto; if (!GAR.abierto) save(true); buildMenu(); if (GAR.abierto) GAR.el.scrollIntoView({ block: 'nearest' }); }; acts.appendChild(b); }
  const SCN = { 1: 'tamaño real (1:1)', 5: 'viaje corto (1:5)', 20: 'viaje exprés (1:20)' }; const sb = document.createElement('button'); sb.innerHTML = '<span>Escala: ' + (SCN[S.scale] || '1:' + S.scale) + '<small>Tocá para cambiar. Achica el continente: misma velocidad, menos camino</small></span><em></em>'; sb.onclick = () => { const la = curLat(), lo = curLon(); S.scale = { 1: 5, 5: 20, 20: 1 }[S.scale] || 1; const enRuta = nav && nav.dist < 25; WK = S.scale; elevZoom(); if (enRuta) { const sn = snapToNetwork(la, lo); placeAt(sn.e.lat[sn.k], sn.e.lon[sn.k], sn); } else placeAt(la, lo); if (ruta && S.plan && !S.plan.pend) ruta = rutaA(S.plan.lugar); ensureTiles(); camSnap = true; save(true); updateSlowHud(); updateHud(); buildMenu(); }; acts.appendChild(sb);
  const qb = document.createElement('button'); qb.innerHTML = '<span>Gráficos: ' + ({ auto: 'automático', alta: 'alta', baja: 'baja' })[QUAL.mode] + '<small>Tocá para cambiar (automático, alta, baja)</small></span><em></em>'; qb.onclick = () => { QUAL.mode = { auto: 'alta', alta: 'baja', baja: 'auto' }[QUAL.mode]; try { localStorage.setItem('ua_quality', QUAL.mode); } catch (e) {} if (QUAL.mode === 'auto') QUAL.level = isMobile ? 1 : 2; applyQuality(); buildMenu(); }; acts.appendChild(qb);
  { const b = document.createElement('button'); b.innerHTML = `<span>Álbum de fotos<small>${Object.keys(album).length} de ${HITOS.length} lugares</small></span><em></em>`; b.onclick = verAlbum; acts.appendChild(b); const q = document.createElement('button'); q.innerHTML = '<span>Sonido: ' + (sonidoOn ? 'sí' : 'no') + '<small>Motor, clima, tráfico y radio</small></span><em></em>'; q.onclick = () => { sonidoOn = !sonidoOn; try { localStorage.setItem('ua_sonido', sonidoOn ? 'si' : 'no'); } catch (e) {} if (sonidoOn) { prenderSonido(); if (SON) SON.c.resume(); } else if (SON) SON.c.suspend(); buildMenu(); }; acts.appendChild(q); }
  const ab = document.createElement('button'); ab.innerHTML = '<span>Ayuda de manejo: ' + (ayuda ? 'sí' : 'no') + '<small>Sigue las curvas y frena antes de las cerradas. Vos doblás cuando quieras</small></span><em></em>'; ab.onclick = () => { ayuda = !ayuda; try { localStorage.setItem('ua_ayuda', ayuda ? 'si' : 'no'); } catch (e) {} buildMenu(); }; acts.appendChild(ab);
  const home = document.createElement('button'); home.innerHTML = '<span>Guardar y volver al inicio</span><em></em>'; home.onclick = () => { save(true); closeMenu(); showStart(); }; acts.appendChild(home);
}
function backToRoad() {
  const sn = snapToNetwork(curLat(), curLon()); if (!sn) return;
  placeAt(sn.e.lat[sn.k], sn.e.lon[sn.k], sn);
}
let stopping = false, paradaEn = null; // paradaEn: parador al que se llega antes de frenar
function requestStop() { if (!running || paused) return; pilotOff(); if (Math.abs(v) < 0.5) openMenu(); else { stopping = true; paradaEn = enParador() || v < 0 ? null : paradorAdelante(400); toast(paradaEn ? `Parás en el parador, a ${Math.max(10, Math.round(paradaEn.d / 10) * 10)} m` : 'Frenando para parar…', 2200); } }
function openMenu() { stopping = false; paradaEn = null; v = 0; paused = true; updateSlowHud(); buildMenu(); $('menu').classList.remove('hide'); }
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
function migrar(s) { if (s && s.veh === 'moto') { s.veh = 'auto'; s.fuel = (s.fuel || 0) / 20 * VEH.auto.tank; } return s; } // las partidas viejas en moto siguen en jeep, con el tanque en la misma proporción
function loadLocal() { try { const s = migrar(JSON.parse(localStorage.getItem(KEY))); return s && s.veh && VEH[s.veh] && !s.done ? s : null; } catch (e) { return null; } }
let savedGame = null;
async function initCloud() {
  try {
    if (!window.claude || !window.claude.use) return;
    const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]); if (!db || !user) return;
    const id = await user.id(); if (!id) return;
    cloudDoc = db.doc('data/users/' + id + '/save');
    const snap = await cloudDoc.get();
    if (snap && snap.exists) { const d = migrar(snap.data()); if (d && d.veh && VEH[d.veh] && !d.done && (!savedGame || (d.savedAt || 0) > (savedGame.savedAt || 0)) && !running) { savedGame = JSON.parse(JSON.stringify(d)); offerContinue(); } }
  } catch (e) {}
}

/* ---------- plan del día y misión ----------
   Cada jornada termina al dormir de noche o a las 5:00. Ahí se paga el día y hay que armar el plan siguiente. */
let ruta = null, planUI = null; // ruta: caminos más cortos hacia el destino de hoy
const KMH = [95, 80, 50, 28], radio = p => p.rc * Math.sqrt(WK), finJornada = t => Math.floor(t / 86400) * 86400 + 29 * 3600;
const fmtDur = s => { const m = Math.max(5, Math.round(s / 300) * 5); return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + String(m % 60).padStart(2, '0') : ''); };
const fmtKm = m => Math.max(1, Math.round(m / 1000)).toLocaleString('es-UY') + ' km';
const fmtHora = t => fmtClock(t) + (dayNum(t) > dayNum(S.t) ? ' de mañana' : '');
const rutaMeta = () => ({ d: distGoal, n: nextEdge });
function rutaA(p) { const sn = snapToNetwork(p.lat, p.lon); if (!sn) return null; const { e, k } = sn; return { ...dijkstra([[e.cum[k], e.a, e.id], [e.len - e.cum[k], e.b, e.id]]), e, s: e.cum[k] }; }
function desde() { if (nav) return nav; const sn = snapToNetwork(curLat(), curLon()); return sn && { e: sn.e, s: sn.e.cum[sn.k] }; }
function tramos(R) { // de donde está el jugador hasta el final de R: [{ e, s0, s1 }], en metros sobre cada ruta
  const o = desde(), out = []; if (!o || !R) return out;
  if (R.e === o.e) return [{ e: o.e, s0: o.s, s1: R.s }];
  const da = R.d[o.e.a] + o.s, db = R.d[o.e.b] + o.e.len - o.s; if (!isFinite(Math.min(da, db))) return out;
  let node = da < db ? o.e.a : o.e.b; out.push({ e: o.e, s0: o.s, s1: da < db ? 0 : o.e.len });
  for (let guard = 0; R.n[node] >= 0 && guard < 5000; guard++) {
    const e = edges[R.n[node]], s0 = e.a === node ? 0 : e.len; if (e === R.e) { out.push({ e, s0, s1: R.s }); break; }
    out.push({ e, s0, s1: e.len - s0 }); node = e.a === node ? e.b : e.a;
  }
  return out;
}
const largo = R => tramos(R).reduce((a, t) => a + Math.abs(t.s1 - t.s0), 0);
function puntoEn(e, s) { let a = 0, b = e.nseg; while (b - a > 1) { const m = (a + b) >> 1; if (e.cum[m] <= s) a = m; else b = m; } const f = clamp((s - e.cum[a]) / (e.cum[b] - e.cum[a]), 0, 1); return { lat: lerp(e.lat[a], e.lat[b], f), lon: lerp(e.lon[a], e.lon[b], f) }; }
function recorrer(R, maxM) { // un punto cada 500 m, con distancia y tiempo de manejo acumulados
  const pts = []; let m = 0, t = 0;
  for (const { e, s0, s1 } of tramos(R)) {
    const L = Math.abs(s1 - s0), dir = s1 < s0 ? -1 : 1, seg = 3.6 / KMH[e.cls];
    for (let d = 0; d < L; d += e.cls === 3 ? 1e9 : 500) pts.push({ ...puntoEn(e, s0 + dir * d), e, s: s0 + dir * d, m: m + d, t: t + d * seg });
    m += L; t += L * seg + (e.cls === 3 ? 1800 : 0); if (m > maxM) break;
  }
  pts.m = m; pts.t = t; return pts;
}
function ciudades(pts) {
  const out = new Map(); for (const q of pts) { if (q.e.cls === 3) continue; const np = nearestPlace(q.lat, q.lon, 1); if (np && np.d < radio(np.p) && np.p !== cityNow && !out.has(np.p)) out.set(np.p, { p: np.p, m: q.m, t: q.t }); }
  return [...out.values()].filter(c => c.m > 8000);
}
const enLugar = p => (cityNow && cityNow.name === p.name) || hav(curLon(), curLat(), p.lon, p.lat) < radio(p);

const MISIONES = ['foto', 'entrega', 'auxilio', 'plato', 'cuidado', 'limpio'], PREMIO_MISION = 45;
const PLATO = { 'Estados Unidos': 'costillas ahumadas', 'Canadá': 'poutine', 'Chile': 'curanto', 'Argentina': 'cordero al asador', 'Uruguay': 'chivito', 'Brasil': 'feijoada', 'Bolivia': 'salteñas', 'Perú': 'ceviche', 'Ecuador': 'hornado', 'Colombia': 'bandeja paisa', 'Panamá': 'sancocho', 'Costa Rica': 'casado', 'Nicaragua': 'gallo pinto', 'Honduras': 'baleadas', 'El Salvador': 'pupusas', 'Guatemala': 'pepián', 'México': 'tacos al pastor', 'Belice': 'rice and beans', 'Venezuela': 'arepas', 'Paraguay': 'sopa paraguaya', 'Guyana': 'pepperpot' };
const ENCARGOS = ['una caja de repuestos', 'medicamentos para la salita', 'un paquete de cartas', 'una guitarra recién arreglada'];
function armarMision(pts, lugar) { // una por día, rotando; el lugar sale de la ruta elegida
  const paso = HITOS.filter(h => !album[h.id]).map(h => { const p = hitoPos(h); return p.nada ? null : [h, p, pts.find(q => q.m > 2500 && hav(q.lon, q.lat, p.lon, p.lat) < 900) || (h.id === lugar.id ? pts[pts.length - 1] : null)]; }).find(x => x && x[2]);
  if (paso) return { tipo: 'foto', premio: PREMIO_MISION, hito: paso[0].id, lat: paso[1].lat, lon: paso[1].lon, txt: `Sacá una foto de ${paso[0].name}, a unos ${fmtKm(paso[2].m)}.` };
  const n = S.dias || 0, tipo = MISIONES[n % MISIONES.length], min = Math.min(pts.m * 0.45, 20000 * WK), corta = ({ name, lat, lon, rc, country }) => ({ name, lat, lon, rc, country });
  const base = { tipo, premio: PREMIO_MISION };
  if (tipo === 'foto' || tipo === 'auxilio') {
    const q = pts.find(q => q.m >= min && q.e.cls !== 3) || pts[pts.length >> 1], c = q.e.cum; let k = 0; for (let i = 1; i <= q.e.nseg; i++) if (Math.abs(c[i] - q.s) < Math.abs(c[k] - q.s)) k = i; // en un vértice: por ahí la ruta pasa seguro
    const km = fmtKm(q.m + Math.abs(c[k] - q.s) * (pts.find(o => o.e === q.e && o.m > q.m && Math.abs(o.s - c[k]) < Math.abs(q.s - c[k])) ? 1 : -1));
    return { ...base, lat: q.e.lat[k], lon: q.e.lon[k], txt: tipo === 'foto' ? `Pará en el mirador, a unos ${km}, y sacá una foto.` : `Hay alguien varado a unos ${km}. Pará y dale una mano.` };
  }
  if (tipo === 'cuidado') { const meta = Math.min(pts.m * 0.6, 25000 * WK); return { ...base, meta, o0: S.odo, txt: `Manejá ${fmtKm(meta)} seguidos sin chocar ni salirte de la ruta.` }; }
  if (tipo === 'limpio') return { ...base, lugar: corta(lugar), txt: `Presentate en ${lugar.name} con la higiene arriba de 80% y el sueño arriba de 50%.` };
  const c = ciudades(pts).find(c => c.m >= min * 0.5), p = corta(c ? c.p : lugar);
  return { ...base, lugar: p, txt: tipo === 'plato' ? `Probá ${PLATO[p.country] || 'el plato típico'} en un restaurante de ${p.name}.` : `Entregá ${ENCARGOS[(n / MISIONES.length | 0) % ENCARGOS.length]} en ${p.name}.` };
}
const misionDe = tipo => { const P = S && S.plan, m = P && !P.pend && P.m; return m && !m.hecha && m.tipo === tipo ? m : null; };
function cumplirMision(msg) { const m = S.plan.m; m.hecha = 1; S.money += m.premio; if (SON) SON.premio(); toast(`${msg} Misión cumplida: +${money(m.premio)}`, 5000); ponerHito(); textoPlan(); }
function errorManejo() { const m = misionDe('cuidado'); if (m) m.o0 = S.odo; }

/* columna de luz (y vehículo varado) en el punto de la misión */
let hito = null; const hitoGeo = new THREE.CylinderGeometry(0.9, 0.9, 70, 16, 1, true).translate(0, 35, 0), hitoMat = new THREE.MeshBasicMaterial({ color: 0xffc93c, transparent: true, opacity: 0.38, depthWrite: false, side: THREE.DoubleSide });
function ponerHito() {
  const m = misionDe('foto') || misionDe('auxilio'); let n = null;
  if (m) { const x = LX(m.lon), z = LZ(m.lat); if (Math.hypot(x - px, z - pz) < 4000) { const a = px, b = pz; px = x; pz = z; n = findNav(600); px = a; pz = b; } }
  if (!n) { if (hito) scene.remove(hito); hito = null; return; }
  if (!hito || hito.userData.m !== m) {
    if (hito) scene.remove(hito); hito = new THREE.Group(); hito.userData.m = m; hito.add(new THREE.Mesh(hitoGeo, hitoMat));
    if (m.tipo === 'auxilio') hito.add(npcMesh('auto', 0x8a3a2c)); scene.add(hito);
  }
  let s = Math.sign((n.x - px) * n.tx + (n.z - pz) * n.tz) || 1; if (m.lado === undefined) m.lado = s; s = m.lado; // siempre a la derecha según se llega
  const w = ROADW[n.e.cls] / 2 + 2.2, x = n.x - n.tz * w * s, z = n.z + n.tx * w * s;
  hito.position.set(x, groundY(x, z), z); hito.rotation.y = -Math.atan2(n.tx * s, -n.tz * s);
  const d = Math.hypot(x - px, z - pz); if (d < 900 && !m.aviso) { m.aviso = 1; toast(m.hito ? 'Ya se ve el lugar. Frená y tocá Parar para sacar la foto.' : m.tipo === 'foto' ? 'Mirador adelante. Frená al lado de la luz y tocá Parar.' : 'Hay un vehículo varado adelante. Frená al lado de la luz y tocá Parar.', 6000); }
}
const enHito = () => hito && Math.hypot(hito.position.x - px, hito.position.z - pz) < 150;
function accionesMision(add) {
  { const h = hitoCerca(); if (h) add(`Sacar foto: ${h.name}`, album[h.id] ? 'Reemplaza la del álbum' : 'Queda en el álbum', 0, () => sacarFoto(h)); }
  if (enHito() && misionDe('foto') && !misionDe('foto').hito) add('Misión: sacar la foto', '10 min', 0, () => { addTime(600); cumplirMision('¡Qué vista!'); });
  if (enHito() && misionDe('auxilio')) add('Misión: ayudar con la rueda', '30 min · te ensuciás un poco', 0, () => { addTime(1800); S.hyg = Math.max(0, S.hyg - 10); cumplirMision('Rueda cambiada.'); });
  const m = misionDe('entrega'); if (m && enLugar(m.lugar)) add('Misión: entregar el encargo', '10 min', 0, () => { addTime(600); cumplirMision('Encargo entregado.'); });
}

/* seguimiento: se llama 2 veces por segundo mientras se maneja */
function tickPlan() {
  const P = S.plan; if (!P || P.pend || S.t >= P.fin) return abrirPlan();
  if (!P.hecho && ruta && nav) {
    P.falta = largo(ruta);
    if (enLugar(P.lugar) || P.falta < 1500) {
      P.hecho = 1; P.tarde = S.t > P.hora; ruta = null; const pago = P.sinPremio ? 0 : Math.round(P.premio * (P.tarde ? 0.5 : 1)); P.pago = pago; S.money += pago;
      toast(`Llegaste a ${P.lugar.name} ${P.tarde ? 'tarde, a las ' + fmtClock(S.t) : 'a horario'}${pago ? ': +' + money(pago) : ''}.`, 6000); save(true);
    }
  }
  if (!nav || nav.dist > 25) errorManejo();
  let m = misionDe('cuidado'); if (m && S.odo - m.o0 >= m.meta) cumplirMision('Manejo impecable.');
  m = misionDe('limpio'); if (m && enLugar(m.lugar) && S.hyg >= 80 && S.ene >= 50) cumplirMision('Impecable presencia.');
  ponerHito(); textoPlan();
}
function textoPlan() {
  const P = S.plan; if (!P || P.pend) return; let sub;
  if (P.hecho) sub = P.tarde ? 'Llegaste tarde' : 'Llegaste a horario';
  else {
    const eta = S.t + (P.falta === undefined ? P.est : P.est * P.falta / Math.max(1, P.km)), t = ruta && tramos(ruta), f = t && t[1] && t[1].e.cls === 3 && Math.abs(t[0].s1 - t[0].s0) < 900 * WK;
    sub = f ? 'Seguís en ferry: pará y subite' : fmtKm(P.falta === undefined ? P.km : P.falta) + ' · ' + (S.t > P.hora ? 'ya es tarde' : eta > P.hora ? 'vas atrasado' : 'vas bien');
  }
  $('dPlan').textContent = P.lugar.name + ' · ' + fmtClock(P.hora); $('dPlanS').textContent = sub;
  const m = P.m; $('dMis').textContent = m.hecha ? 'Misión cumplida' : 'Misión'; $('dMisS').textContent = m.txt + (m.tipo === 'cuidado' && !m.hecha ? ` Vas ${Math.floor((S.odo - m.o0) / 1000)} km.` : ''); $('dia').classList.toggle('ok', !!m.hecha);
}

/* pantalla del plan, sobre el mapa */
function cerrarJornada() {
  const P = S.plan, dias = Math.max(1, Math.round((S.t - P.t0) / 86400)), pago = Math.round(INCOME * dias * (P.m.hecha ? 1 : 0.5)); S.money += pago; S.dias = (S.dias || 0) + 1;
  const res = [P.hecho ? `Llegaste a ${P.lugar.name} ${P.tarde ? 'tarde' : 'a horario'}${P.pago ? ' (+' + money(P.pago) + ')' : ''}.` : `No llegaste a ${P.lugar.name}.`, P.m.hecha ? `Misión cumplida: cobraste el día completo, ${money(pago)}.` : `Misión sin cumplir: cobraste medio día, ${money(pago)}.`].join(' ');
  S.plan = { pend: 1, res, t0: S.t, fin: finJornada(S.t) };
}
function abrirPlan() {
  if (!S.plan) S.plan = { pend: 1, t0: S.t, fin: finJornada(S.t) }; else if (!S.plan.pend) cerrarJornada(); else if (S.t >= S.plan.fin) S.plan.fin = finJornada(S.t);
  paused = true; ruta = null; ponerHito(); $('menu').classList.add('hide'); updateSlowHud(); updateHud(); save(true); planUI = {};
  const pts = recorrer(rutaMeta(), 1.2e6), cs = ciudades(pts), G = ENDS[S.dir], ops = [], queda = S.plan.fin - S.t;
  const meta = pts.m < 1.2e6 && (cs.find(c => c.p.name === G.name) || { p: { ...G, rc: 3000, country: S.dir === 'N' ? 'Estados Unidos' : 'Argentina' }, m: pts.m, t: pts.t });
  for (const [a, b] of [[8, 45], [45, 100], [100, 180], [180, 300], [300, 450], [450, 650], [650, 1200]]) { const x = cs.filter(c => c.m >= a * 1000 && c.m < b * 1000 && c.t < queda).sort((p, q) => q.p.pop - p.p.pop)[0]; if (x) ops.push(x); }
  if (meta && meta.t < queda && !ops.includes(meta)) ops.push(meta); // cerca del final, la meta siempre es una opción
  if (!ops.length && (cs[0] || meta)) ops.push(cs[0] || meta);
  for (const c of ops) { const R = rutaA(c.p), q = R && recorrer(R, 1e9); if (q && q.length) { c.m = q.m; c.t = q.t; } } // hasta el centro, como en el detalle
  { const usados = new Set(ops.map(c => c.p.name)), hs = HITOS.filter(h => !album[h.id] && !usados.has(h.name) && hav(curLon(), curLat(), h.lon, h.lat) < 1.1e6 && !hitoPos(h).nada).map(h => { const R = rutaA(hitoPos(h)), q = R && recorrer(R, 1.6e6); h.rc = 1200; return q && q.length && q.m > 5000 && q.t < queda ? { p: h, m: q.m, t: q.t } : null; }).filter(Boolean).sort((a, b) => a.m - b.m).slice(0, 2); ops.push(...hs); }
  planUI.lim = Math.max(queda, ops.length ? ops[0].t * 1.2 : 0);
  $('pT').textContent = `Día ${dayNum(S.t)}, ${fmtClock(S.t)}. ¿Hasta dónde llegás hoy?`; $('pRes').textContent = S.plan.res || ''; $('pRes').classList.toggle('hide', !S.plan.res);
  const box = $('pLis'); box.innerHTML = '';
  for (const c of ops) { const b = document.createElement('button'), l = document.createElement('span'), s = document.createElement('small'); l.textContent = (c.p.id ? '📷 ' : '') + c.p.name; s.textContent = `${fmtKm(c.m)} · ${fmtDur(c.t)} de manejo`; l.append(s); b.append(l); b.dataset.n = c.p.name; b.onclick = () => elegirDestino(c.p); box.append(b); }
  mapS.open = true; mapS.lon = curLon(); mapS.lat = curLat(); $('map').classList.add('plan'); $('map').classList.remove('hide');
  const ideal = clamp(50000 * WK, 0, 450000), ini = ops.slice().sort((a, b) => Math.abs(a.m - ideal) - Math.abs(b.m - ideal))[0];
  $('planOk').disabled = true; if (ini) elegirDestino(ini.p); else drawMap();
  $('plan').scrollTop = 0; $('planOk').focus({ preventScroll: true });
}
function elegirDestino(p) {
  const R = rutaA(p.id ? hitoPos(p) : p), pts = R && recorrer(R, 1e9); if (!pts || !pts.length) return toast(`No hay ruta hasta ${p.name}.`);
  if (pts.m < 5000 || p === cityNow) return toast(`Ya estás en ${p.name}. Elegí otro lugar.`);
  if (pts.t > planUI.lim) return toast(`${p.name} queda a ${fmtKm(pts.m)}: hoy no llegás. Elegí algo más cerca.`);
  const prev = S.plan.m, H = 1800; Object.assign(planUI, { p, R, pts, m: prev && prev.hecha ? prev : armarMision(pts, p) });
  const h = $('pH'), min = Math.ceil((S.t + pts.t * 0.9) / H) * H; h.min = min; h.max = Math.max(min + 3 * 3600, Math.floor(S.t / 86400) * 86400 + 26 * 3600); h.step = H; h.value = Math.min(h.max, Math.ceil((S.t + pts.t * 1.4 + 1200) / H) * H);
  $('pLis').querySelectorAll('button').forEach(b => { const on = b.dataset.n === p.name; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  $('pDes').textContent = `${p.name} (${p.country})`; $('pMis').textContent = planUI.m.txt; $('pCli').textContent = pronostico(pts); $('planOk').disabled = false; textoHora();
  // encuadre: toda la ruta del día a la vista
  let a = curLat(), b = a, c = curLon(), d = c; for (const q of pts) { a = Math.min(a, q.lat); b = Math.max(b, q.lat); c = Math.min(c, q.lon); d = Math.max(d, q.lon); }
  const W = $('mapc').clientWidth, HH = $('mapc').clientHeight; mapS.lat = (a + b) / 2; mapS.lon = (c + d) / 2; const cl = Math.cos(mapS.lat * RAD);
  mapS.km = clamp(Math.min(W, HH) * 111 / Math.min(HH * 0.72 / Math.max(b - a, 0.01), W * 0.72 / Math.max((d - c) * cl, 0.01)), 40, 26000); drawMap();
}
function premioPlan() { const { pts } = planUI, h = +$('pH').value; return Math.round((20 + pts.m / 1000 * 0.08) * clamp(1.7 - 0.45 * (h - S.t) / (pts.t + 1800), 0.5, 1.35)); }
function textoHora() {
  const { pts } = planUI, h = +$('pH').value, sobra = h - S.t - pts.t; $('pHt').textContent = fmtHora(h); $('pH').setAttribute('aria-valuetext', fmtHora(h));
  $('pInfo').textContent = `${fmtKm(pts.m)}, unas ${fmtDur(pts.t)} de manejo. ` + (sobra < 900 ? 'No te queda margen para parar.' : `Te sobran ${fmtDur(sobra)} para paradas.`) + (S.plan.hecho || S.plan.sinPremio ? ' El premio de hoy ya lo cobraste.' : ` Si llegás a tiempo ganás ${money(premioPlan())}; tarde, la mitad.`);
}
function confirmarPlan() {
  if (!planUI || !planUI.R) return; const { p, R, pts, m } = planUI, V = S.plan;
  S.plan = { lugar: { name: p.name, lat: p.id ? hitoPos(p).lat : p.lat, lon: p.id ? hitoPos(p).lon : p.lon, rc: p.rc, country: p.country }, hora: +$('pH').value, premio: premioPlan(), sinPremio: V.hecho || V.sinPremio ? 1 : 0, km: pts.m, est: pts.t, m, t0: V.t0, fin: V.fin };
  ruta = R; planUI = null; pilot.choice = {}; closeMap(); $('map').classList.remove('plan'); paused = false; last = performance.now(); updateSlowHud(); updateHud(); textoPlan(); save(true);
}

/* ---------- colores del vehículo ---------- */
const PALETA = [['Blanco hueso', 0xf3efe4], ['Arena', 0xb89f74], ['Grafito', 0x5d6163], ['Negro', 0x17191c], ['Rojo', 0xa3222b], ['Naranja', 0xd9651e], ['Ocre', 0xc97a24], ['Mostaza', 0xd9a21b], ['Lima', 0x9be01d], ['Verde bosque', 0x2f5a3c], ['Petróleo', 0x1f6f7f], ['Celeste', 0x7db7d6], ['Azul', 0x23407f]];
const PARTES = { auto: { a: ['Paint'], b: ['Accent', 'RimPaint'] }, camper: { a: [], b: [] } }; // materiales del .glb que pinta cada color. El motorhome se pinta por máscara (material Coach)
const colores = { auto: { a: 0xb89f74, b: 0xf3efe4 }, camper: { a: 0xc97a24, b: 0xf3efe4 } }, matJug = {}, tinte = {};
for (const t in colores) tinte[t] = { a: new THREE.Color(), b: new THREE.Color() };
try { const c = JSON.parse(localStorage.getItem('ua_colores2')); for (const t in colores) for (const k of ['a', 'b']) if (c && c[t] && Number.isInteger(c[t][k])) colores[t][k] = c[t][k]; } catch (e) {}
function modeloJugador(type) { // materiales propios: cambiar el color no toca al tráfico
  const m = gltfCache[ARCH[type]] ? cloneModel(ARCH[type], PCOL[type]) : vehicleMesh(type, PCOL[type]);
  for (const k of ['a', 'b']) tinte[type][k].setHex(colores[type][k]);
  m.traverse(o => {
    if (o.isMesh && /^Coach/.test(o.material.name)) { const id = type + o.material.name; if (!matJug[id]) { const c = matJug[id] = o.material.clone(); c.userData = { t: type }; REAL.pintarPorMascara(REAL.ensuciar(c), ASSETS + 'models/motorhome_mascara.png', tinte[type]); } o.material = matJug[id]; return; }
    if (!o.isMesh) return; const k = o.material === paint(PCOL[type]) ? 'a' : ['a', 'b'].find(k => PARTES[type][k].includes(o.material.name)); if (!k) return;
    const id = type + k + o.material.name; if (!matJug[id]) { const c = matJug[id] = o.material.clone(); c.userData = { t: type, k }; if (o.material.name) REAL.ensuciar(c); }
    o.material = matJug[id]; o.material.color.setHex(colores[type][k]);
  });
  return type === 'camper' ? contacto(m, 3.1, 8.8, 0.05) : contacto(m, 2.5, 5.4, 0.1);
}
function pintar(type, k, hex) {
  colores[type][k] = hex; tinte[type][k].setHex(hex); for (const id in matJug) { const m = matJug[id]; if (m.userData.t === type && m.userData.k === k) m.color.setHex(hex); }
  try { localStorage.setItem('ua_colores2', JSON.stringify(colores)); } catch (e) {} if (S && S.veh === type) S.col2 = { ...colores[type] };
}
const GAR = { el: $('garage'), cv: $('garCv'), type: '', car: null, ang: 0.6 };
function verGaraje(type) {
  GAR.type = type;
  for (const k of ['a', 'b']) {
    const box = $('gar_' + k); box.innerHTML = '';
    const marcar = () => { let hay = false; box.querySelectorAll('button').forEach(b => { const on = +b.dataset.c === colores[type][k]; hay = hay || on; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); inp.value = '#' + colores[type][k].toString(16).padStart(6, '0'); inp.classList.toggle('on', !hay); };
    for (const [n, c] of PALETA) { const b = document.createElement('button'); b.type = 'button'; b.dataset.c = c; b.title = n; b.setAttribute('aria-label', n); b.style.background = '#' + c.toString(16).padStart(6, '0'); b.onclick = () => { pintar(type, k, c); marcar(); }; box.append(b); }
    const inp = document.createElement('input'); inp.type = 'color'; inp.title = 'Otro color'; inp.setAttribute('aria-label', 'Otro color'); inp.oninput = () => { pintar(type, k, parseInt(inp.value.slice(1), 16)); marcar(); }; box.append(inp); marcar();
  }
  loadModel(ARCH[type]).then(() => { if (GAR.type !== type) return; if (!GAR.sc) armarGaraje(); if (GAR.car) GAR.sc.remove(GAR.car); GAR.sc.add(GAR.car = modeloJugador(type)); });
}
function armarGaraje() {
  const s = GAR.sc = new THREE.Scene(); s.background = new THREE.Color(0x1a2029); s.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture; s.environmentIntensity = 0.7;
  const l = new THREE.DirectionalLight(0xffffff, 1.6); l.position.set(4, 7, -5); s.add(l);
  const p = new THREE.Mesh(new THREE.CircleGeometry(4.6, 64).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x39424e, roughness: 0.9 })); s.add(p); GAR.cam = new THREE.PerspectiveCamera(26, 2, 0.1, 60);
}
const quieto = matchMedia('(prefers-reduced-motion:reduce)').matches, tamR = new THREE.Vector2();
function dibujarGaraje(dt) { // usa el mismo renderer y copia el resultado: sin un segundo contexto WebGL
  const cv = GAR.cv, w = cv.clientWidth, h = cv.clientHeight; if (!GAR.car || !w) return false;
  const lej = GAR.type === 'camper' ? 15.5 : 11;
  if (!quieto) GAR.ang += dt * 0.45; GAR.cam.aspect = w / h; GAR.cam.position.set(Math.sin(GAR.ang) * lej, lej * 0.27, -Math.cos(GAR.ang) * lej); GAR.cam.lookAt(0, GAR.type === 'camper' ? 1.25 : 0.95, 0); GAR.cam.updateProjectionMatrix();
  const pr = renderer.getPixelRatio(), W = Math.round(w * pr), H = Math.round(h * pr); if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  renderer.getSize(tamR); renderer.setRenderTarget(null); renderer.setViewport(0, 0, w, h); renderer.render(GAR.sc, GAR.cam);
  cv.getContext('2d').drawImage(renderer.domElement, 0, renderer.domElement.height - H, W, H, 0, 0, W, H); renderer.setViewport(0, 0, tamR.x, tamR.y); return true;
}

/* ---------- inicio ---------- */
function placeAt(lat, lon, sn) {
  clearPieces(); clearNpcs(); setOrigin(lat, lon); px = pz = 0; v = vLat = giroV = steer = 0; carril = 2.3; if (S) updateClima(0, true);
  updatePieces(true); nav = findNav(400);
  if (sn && nav) { heading = Math.atan2(nav.tx, -nav.tz); const n1 = distGoal[nav.e.b] + nav.e.len - nav.s, n0 = distGoal[nav.e.a] + nav.s; if (n0 < n1) heading += Math.PI; const l = nav.e.cls === 2 ? 1.6 : 2.3; px += Math.cos(heading) * l; pz += Math.sin(heading) * l; nav = findNav(400) || nav; } // en su mano, no en el medio
  buildProps();
}
function setVehicle(type) {
  if (car) scene.remove(car);
  car = modeloJugador(type);
  car.add(headlight); headlight.position.set(0, 1.0, -1.6); car.add(headlight.target); headlight.target.position.set(0, -0.4, -40);
  tryModel(type, car);
  scene.add(car);
}
function startGame(state) {
  S = state; delete S.speed; if (!S.scale) S.scale = 1; WK = S.scale; elevZoom(); pilot.on = false; pilot.choice = {}; country = '';
  const goal = ENDS[S.dir]; { const G = dijkstra([[0, nodeNear(goal.lat, goal.lon), -1]]); distGoal = G.d; nextEdge = G.n; }
  if (S.col2) Object.assign(colores[S.veh], S.col2); else S.col2 = { ...colores[S.veh] };
  setVehicle(S.veh); heading = S.h || 0; ruta = null;
  // espera breve a que bajen las teselas de relieve de la zona de partida
  setOrigin(S.lat, S.lon); px = pz = 0; ELEV.on = false; ensureTiles();
  const f = $('fade'); f.textContent = 'Cargando el relieve de la zona…'; f.classList.add('on'); const t0 = performance.now();
  const iv = setInterval(() => {
    if (ELEV.pending > 0 && performance.now() - t0 < 7000) return;
    clearInterval(iv); ELEV.on = elevCenterReady(); ELEV.dirty = false; ELEV.last = performance.now(); f.classList.remove('on'); begin();
  }, 150);
  function begin() {
  if (S.fresh) { delete S.fresh; const sn = snapToNetwork(S.lat, S.lon); placeAt(sn.e.lat[sn.k], sn.e.lon[sn.k], sn); }
    else { placeAt(S.lat, S.lon); heading = S.h || 0; if (!nav && zonaAt(S.lat, S.lon)) { const sn = snapToNetwork(S.lat, S.lon); if (sn) placeAt(sn.e.lat[sn.k], sn.e.lon[sn.k], sn); } } // la RN3 de Ushuaia se corrigió: las partidas viejas vuelven a la ruta
    $('start').classList.add('hide'); $('hud').classList.remove('hide');
    running = true; paused = false; last = performance.now(); camSnap = true;
    updateSlowHud(); updateHud(); save(true);
    if (!S.plan || S.plan.pend || S.t >= S.plan.fin) abrirPlan(); else { if (!S.plan.hecho) ruta = rutaA(S.plan.lugar); textoPlan(); toast('Viaje retomado.', 4000); }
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
  $('garAca').append(GAR.el); GAR.abierto = false; verGaraje(selVeh);
  savedGame = (S && !S.done ? snapshot() : null) || loadLocal(); offerContinue();
}
let selDir = 'N', selVeh = 'auto', selScale = 1;
function wireStart() {
  for (const [boxId, set] of [['oDir', x => selDir = x], ['oVeh', x => { selVeh = x; verGaraje(x); }], ['oScale', x => selScale = +x]])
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
  if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) { c.width = W * dpr; c.height = H * dpr; }
  const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = '#0f1722'; g.fillRect(0, 0, W, H);
  const sc = Math.min(W, H) / (mapS.km / 111), cl = Math.cos(mapS.lat * RAD);
  const X = lon => W / 2 + (lon - mapS.lon) * cl * sc, Y = lat => H / 2 - (lat - mapS.lat) * sc;
  const lonSpan = W / 2 / (cl * sc), latSpan = H / 2 / sc, vb = [mapS.lon - lonSpan, mapS.lat - latSpan, mapS.lon + lonSpan, mapS.lat + latSpan];
  const stride = mapS.km > 6000 ? 4 : mapS.km > 2500 ? 2 : 1;
  const stroke = (e, st) => { g.beginPath(); g.moveTo(X(e.lon[0]), Y(e.lat[0])); for (let k = st; k < e.nseg; k += st) g.lineTo(X(e.lon[k]), Y(e.lat[k])); g.lineTo(X(e.lon[e.nseg]), Y(e.lat[e.nseg])); g.stroke(); };
  const vis = e => !(e.bb[2] < vb[0] || e.bb[0] > vb[2] || e.bb[3] < vb[1] || e.bb[1] > vb[3]);
  // ruta más corta a la meta
  if (S && distGoal) {
    const camino = (R, color, w) => { g.strokeStyle = color; g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; for (const { e, s0, s1 } of tramos(R)) { if (!vis(e)) continue; const lo = Math.min(s0, s1), hi = Math.max(s0, s1), a = puntoEn(e, lo), b = puntoEn(e, hi); g.beginPath(); g.moveTo(X(a.lon), Y(a.lat)); for (let k = 0; k <= e.nseg; k += stride) if (e.cum[k] > lo && e.cum[k] < hi) g.lineTo(X(e.lon[k]), Y(e.lat[k])); g.lineTo(X(b.lon), Y(b.lat)); g.stroke(); } };
    camino(rutaMeta(), 'rgba(111,208,140,.4)', 4); const R = planUI ? planUI.R : ruta; if (R) camino(R, '#2f8cff', 7);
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
  for (const h of HITOS) { const x = X(h.lon), y = Y(h.lat); if (x < -20 || y < -20 || x > W + 20 || y > H + 20) continue; g.fillStyle = album[h.id] ? '#6fd08c' : '#ff9d5c'; g.strokeStyle = '#0f1722'; g.lineWidth = 2; g.beginPath(); for (let k = 0; k < 10; k++) { const a = k * Math.PI / 5 - Math.PI / 2, q = k % 2 ? 4 : 9; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); g.fill(); g.stroke(); if (mapS.km < 5000) { g.font = 'bold 12px system-ui,sans-serif'; g.fillStyle = '#ffd3b0'; g.fillText(h.name, x + 12, y + 14); } }
  { const P = S && S.plan, D = planUI ? planUI.p : P && !P.pend && !P.hecho && P.lugar, m = planUI ? planUI.m : P && !P.pend && P.m; // destino del día y misión
    const pin = (q, color, txt) => { const x = X(q.lon), y = Y(q.lat); g.fillStyle = color; g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 8, 0, 7); g.fill(); g.stroke(); g.font = 'bold 13px system-ui,sans-serif'; const w = g.measureText(txt).width, l = x + w + 26 > W; g.fillStyle = 'rgba(15,23,34,.9)'; g.fillRect(l ? x - w - 20 : x + 12, y - 10, w + 8, 20); g.fillStyle = '#fff'; g.fillText(txt, l ? x - w - 16 : x + 16, y); };
    if (D) pin(D, '#2f8cff', D.name + (D.name === ENDS[S.dir].name ? ' (meta)' : '')); if (m && !m.hecha && (m.lat !== undefined || (m.lugar && D && m.lugar.name !== D.name))) pin(m.lat !== undefined ? m : m.lugar, '#ffc93c', m.lugar ? 'Misión: ' + m.lugar.name : 'Misión'); }
  if (salto) { const x = X(salto.lon), y = Y(salto.lat); g.strokeStyle = '#fff'; g.fillStyle = '#2f8cff'; g.lineWidth = 3; g.beginPath(); g.arc(x, y, 9, 0, 7); g.fill(); g.stroke(); }
  if (S) { const x = X(curLon()), y = Y(curLat()); g.save(); g.translate(x, y); g.rotate(heading); g.fillStyle = '#ff4b3e'; g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -11); g.lineTo(7, 8); g.lineTo(0, 4); g.lineTo(-7, 8); g.closePath(); g.fill(); g.stroke(); g.restore(); }
}
/* salto a otro punto de la ruta: se toca el mapa, se confirma y se viaja */
let salto = null;
const pantalla = () => { const c = $('mapc'), W = c.clientWidth, H = c.clientHeight, sc = Math.min(W, H) / (mapS.km / 111), cl = Math.cos(mapS.lat * RAD); return { X: lon => W / 2 + (lon - mapS.lon) * cl * sc, Y: lat => H / 2 - (lat - mapS.lat) * sc }; };
function lugarEn(sx, sy, tol) { const { X, Y } = pantalla(); let lugar = null, bl = tol; for (const p of [...places, ...HITOS]) { const d = Math.hypot(X(p.lon) - sx, Y(p.lat) - sy) - (p.id ? 9 : Math.min(8, p.pop / 400)); if (d < bl) { bl = d; lugar = p; } } return lugar; }
function buscarSalto(sx, sy) { // vértice de ruta más cercano al toque, en píxeles; las ciudades atraen el dedo
  const { X, Y } = pantalla(), lugar = lugarEn(sx, sy, 16);
  if (lugar) { sx = X(lugar.lon); sy = Y(lugar.lat); }
  let best = null, bd = 30;
  for (const e of edges) { if (e.cls === 3 || !isFinite(Math.min(distGoal[e.a], distGoal[e.b]))) continue; for (let k = 0; k <= e.nseg; k++) { const d = Math.hypot(X(e.lon[k]) - sx, Y(e.lat[k]) - sy); if (d < bd) { bd = d; best = { e, k }; } } }
  return best;
}
function tramoPerdido(falta) { // ciudades grandes entre acá y el destino, siguiendo la ruta a la meta
  const vistos = new Map(); let node = distGoal[nav.e.a] + nav.s < distGoal[nav.e.b] + nav.e.len - nav.s ? nav.e.a : nav.e.b, guard = 0;
  while (nextEdge[node] >= 0 && guard++ < 5000) { const e = edges[nextEdge[node]]; node = e.a === node ? e.b : e.a; if (distGoal[node] <= falta) break; const n = nearestPlace(nodeLat[node], nodeLon[node], 1); if (n && n.d < 15000 && n.p !== cityNow) vistos.set(n.p.name, n.p.pop); }
  return [...vistos].sort((a, b) => b[1] - a[1]).slice(0, 3).map(p => p[0]);
}
function pedirSalto(sx, sy) {
  if (planUI) { const p = lugarEn(sx, sy, 24); return p ? elegirDestino(p) : toast('Tocá una ciudad para elegirla como destino.'); }
  if (!running || !nav || !distGoal) return toast('Volvé a la ruta para poder saltar.');
  const sn = buscarSalto(sx, sy); if (!sn) return toast('Tocá más cerca de una ruta o de una ciudad.');
  const { e, k } = sn, lat = e.lat[k], lon = e.lon[k], meta = ENDS[S.dir];
  if (hav(lon, lat, meta.lon, meta.lat) < 5000 * Math.max(1, WK * 0.6)) return toast('A la meta se llega manejando. Podés saltar hasta un poco antes.');
  const falta = Math.min(distGoal[e.a] + e.cum[k], distGoal[e.b] + e.len - e.cum[k]), dif = remainingM() - falta, km = Math.round(Math.abs(dif) / 1000).toLocaleString('es-UY');
  const np = nearestPlace(lat, lon, 4), donde = np ? (np.d < 8000 ? np.p.name : 'un punto a ' + Math.round(np.d / 1000) + ' km de ' + np.p.name) + ' (' + np.p.country + ')' : 'ese punto', por = dif > 0 ? tramoPerdido(falta) : [];
  salto = { sn, lat, lon, pausa: salto ? salto.pausa : paused }; paused = true; drawMap();
  $('saltoT').textContent = '¿Saltar hasta ' + donde + '?';
  $('saltoD').textContent = dif > 1000 ? `Te perderías un tramo emocionante del viaje: unos ${km} km de ruta${por.length ? ', con ' + por.join(', ').replace(/, ([^,]*)$/, ' y $1') + ' en el camino' : ''}. Los kilómetros salteados no suman al cuentakilómetros.`
    : dif < -1000 ? `Quedarías unos ${km} km más lejos de ${meta.name}. Los kilómetros salteados no suman al cuentakilómetros.` : 'Queda más o menos a la misma distancia de ' + meta.name + ' que donde estás.';
  $('saltoD').textContent += ' Al llegar armás un plan nuevo para hoy.';
  $('salto').classList.remove('hide'); $('saltoNo').focus();
}
function cancelarSalto() { if (!salto) return; paused = salto.pausa; salto = null; $('salto').classList.add('hide'); drawMap(); }
function saltar() {
  const { sn, lat, lon } = salto; salto = null; $('salto').classList.add('hide'); closeMap(); $('menu').classList.add('hide'); pilot.on = false; pilot.choice = {};
  const f = $('fade'), t0 = performance.now(); f.textContent = 'Viajando…'; f.classList.add('on');
  setTimeout(() => {
    placeAt(lat, lon, sn); // pide el relieve del lugar; se vuelve a armar todo cuando llega
    const iv = setInterval(() => {
      if (ELEV.pending > 0 && performance.now() - t0 < 7000) return; clearInterval(iv);
      ELEV.on = elevCenterReady(); ELEV.dirty = false; ELEV.last = performance.now(); placeAt(lat, lon, sn); camSnap = true; f.classList.remove('on'); S.plan.pend = 1; S.plan.res = ''; abrirPlan();
    }, 150);
  }, 500);
}
function openMap() { if (!S) return; mapS.open = true; mapS.lon = curLon(); mapS.lat = curLat(); $('map').classList.remove('hide'); drawMap(); }
function closeMap() { if (planUI) return; cancelarSalto(); mapS.open = false; $('map').classList.add('hide'); }
function wireMap() {
  $('bMap').onclick = openMap; $('mapX').onclick = closeMap;
  const zoom = f => { mapS.km = clamp(mapS.km * f, 40, 26000); drawMap(); };
  $('mapIn').onclick = () => zoom(0.5); $('mapOut').onclick = () => zoom(2); $('mapMe').onclick = () => { mapS.lon = curLon(); mapS.lat = curLat(); drawMap(); };
  const c = $('mapc'); let drag = null, toque = null; const pts = new Map(); let pinch = 0;
  $('saltoSi').onclick = saltar; $('saltoNo').onclick = cancelarSalto;
  c.addEventListener('pointerdown', e => { pts.set(e.pointerId, [e.clientX, e.clientY]); drag = [e.clientX, e.clientY]; toque = pts.size === 1 ? [e.clientX, e.clientY] : null; pinch = 0; c.setPointerCapture(e.pointerId); });
  c.addEventListener('pointermove', e => {
    if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) { mapS.km = clamp(mapS.km * pinch / d, 40, 26000); drawMap(); } pinch = d; drag = null; return; }
    if (toque) { if (Math.hypot(e.clientX - toque[0], e.clientY - toque[1]) < 7) return; toque = null; }
    if (!drag) return; const sc = Math.min(c.clientWidth, c.clientHeight) / (mapS.km / 111);
    mapS.lon -= (e.clientX - drag[0]) / (sc * Math.cos(mapS.lat * RAD)); mapS.lat = clamp(mapS.lat + (e.clientY - drag[1]) / sc, -58, 74); drag = [e.clientX, e.clientY]; drawMap();
  });
  const up = e => { pts.delete(e.pointerId); drag = null; pinch = 0; };
  c.addEventListener('pointerup', e => { const t = toque; toque = null; up(e); if (t) { const r = c.getBoundingClientRect(); pedirSalto(t[0] - r.left, t[1] - r.top); } }); c.addEventListener('pointercancel', up);
  c.addEventListener('wheel', e => { e.preventDefault(); zoom(e.deltaY > 0 ? 1.25 : 0.8); }, { passive: false });
}

/* ---------- controles ---------- */
function wireControls() {
  const keys = { ArrowLeft: 'l', a: 'l', A: 'l', ArrowRight: 'r', d: 'r', D: 'r', ArrowUp: 'g', w: 'g', W: 'g', ArrowDown: 'b', s: 'b', S: 'b', ' ': 'b' };
  addEventListener('keydown', e => {
    if (keys[e.key]) { if (paused) return; // con un panel abierto, las teclas son del panel
      if (!input[keys[e.key]] && pilot.on) pilotKey(keys[e.key], e.key === ' '); input[keys[e.key]] = 1; e.preventDefault(); }
    else if (!$('foto').classList.contains('hide') || !$('album').classList.contains('hide')) { if (e.key === 'Escape') { $('foto').classList.add('hide'); $('album').classList.add('hide'); } }
    else if (e.key === 'p' || e.key === 'P') togglePilot();
    else if (e.key === 'r' || e.key === 'R') { if (running) cambiarRadio(); }
    else if (e.key === 'h' || e.key === 'H') { if (SON && sonidoOn && running && !paused) SON.bocina(); }
    else if (e.key === 'm' || e.key === 'M') mapS.open ? closeMap() : openMap();
    else if (e.key === 'e' || e.key === 'E') { if (!$('menu').classList.contains('hide')) closeMenu(); else requestStop(); }
    else if (e.key === 'Escape') { if (salto) cancelarSalto(); else if (mapS.open) closeMap(); else if (!$('menu').classList.contains('hide') && running) closeMenu(); }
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
  day: { file: 'real/cielo_dia.jpg', hdr: 'real/cielo_dia.hdr', fog: new THREE.Color(0x9fb0c3), flat: new THREE.Color(0x8ec5ff), u: 0.622, bg: 1, env: 1 },
  sunset: { file: 'real/cielo_tarde.jpg', hdr: 'real/cielo_tarde.hdr', fog: new THREE.Color(0x9c8c80), flat: new THREE.Color(0xf0a35e), u: 0.465, bg: 1, env: 0.8 },
  night: { file: 'sky_night.jpg', fog: new THREE.Color(0x070b14), flat: new THREE.Color(0x0b1226), az: 0.8, bg: 0.8, env: 0.35 }
};
for (const k in SKIES) {
  const s = SKIES[k];
  texLoader.load(ASSETS + s.file, t => { t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.SRGBColorSpace; s.tex = t; if (!s.envMap) s.envMap = pmrem.fromEquirectangular(t).texture; skyNow = ''; }, undefined, () => {});
  if (s.hdr) new RGBELoader().load(ASSETS + s.hdr, t => { t.mapping = THREE.EquirectangularReflectionMapping; s.envMap = pmrem.fromEquirectangular(t).texture; t.dispose(); skyNow = ''; }, undefined, () => {}); // luz con el rango real del cielo
}
let night = 0, skyNow = '';
const fogT = new THREE.Color(), fogC = new THREE.Color(0xb9cbdb), sunDir = new THREE.Vector3(0.5, 0.7, 0.2);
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
  const elev = key === 'day' ? lerp(0.35, 0.95, clamp(el, 0, 1)) : key === 'sunset' ? 0.185 : 0.9;
  const az = s.u === undefined ? s.az : (lat0 < 0 ? -1 : 1) * Math.PI * clamp((hr - 6) / 12, -0.03, 1.03); // sale por el este y pasa por el norte (o el sur, en el hemisferio norte)
  if (s.u !== undefined) { scene.backgroundRotation.y = scene.environmentRotation.y = s.u - az; } else { scene.backgroundRotation.y = scene.environmentRotation.y = 0; }
  sunDir.set(Math.cos(az) * Math.cos(elev), Math.sin(elev), Math.sin(az) * Math.cos(elev));
  if (key === 'day') { sun.color.setHex(0xfff6e8); sun.intensity = 3.2 * clamp(el * 1.5, 0.5, 1); }
  else if (key === 'sunset') { sun.color.setHex(0xffb070); sun.intensity = 1.6; }
  else { sun.color.setHex(0x8fa8ff); sun.intensity = 0.22; }
  sun.position.set(px + sunDir.x * 180, carY + sunDir.y * 180, pz + sunDir.z * 180); sun.target.position.set(px, carY, pz);
  night = key === 'night' ? 1 : key === 'sunset' ? 0.6 : 0;
  { let q = null, bd = 700; for (const e of EXPL) { const d = Math.hypot(e.x - px, e.z - pz); if (d < bd) { bd = d; q = e; } } // luz del techo del parador más cercano
    luzParador.intensity = q && night > 0.5 ? 9 : 0; if (q) luzParador.position.set(q.x + 0.5 * q.tx + 4.5 * q.tz, q.y + 5.7, q.z + 0.5 * q.tz - 4.5 * q.tx); }
  headlight.intensity = night > 0.5 ? 2600 : 0; REAL.NOC.value = night; senales.noche(night); VIDA.nocheTrafico(night);
  renderer.toneMappingExposure = key === 'night' ? 1.25 : 1.0;
  { const g = CL.nub, luz = key === 'day' ? 1 : key === 'sunset' ? 0.5 : 0.045; fogT.setRGB(0.5, 0.54, 0.59).multiplyScalar(luz * (1 - 0.25 * CL.llu + 0.25 * CL.nieb + 0.2 * CL.nie)); scene.fog.color.lerp(fogT, clamp(g * 0.95, 0, 1)); if (rayo > 0) scene.fog.color.lerp(fogT.setRGB(1, 1, 1), rayo * 0.5);
    scene.fog.far = 9500 * 0.78 ** g * 0.34 ** CL.llu * 0.13 ** CL.nie * 0.03 ** CL.nieb; sun.intensity *= 1 - 0.88 * clamp(g * 1.1 - 0.1, 0, 1); scene.environmentIntensity *= 1 - 0.3 * g + rayo; hemi.intensity += (0.35 * g * luz) + rayo;
    cielo.update(paused ? 0 : dt || 0, CL, camera.position, scene.fog.color, Math.sin(heading) * v, -Math.cos(heading) * v, renderer.getPixelRatio()); if (CL.llu > 0.35 || CL.nieb > 0.35 || CL.nie > 0.35) headlight.intensity = Math.max(headlight.intensity, 900); }
}

/* ---------- bucle ---------- */
let carY = 0, carPitch = 0, carRoll = 0, waterY = WATER0;
let last = performance.now(), frame = 0, slowT = 0, camSnap = true, fuelCut = false;
const camBase = 58, camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
function reorigin() {
  const lat = curLat(), lon = curLon(); clearPieces(); clearNpcs(); setOrigin(lat, lon); px = pz = 0;
  updatePieces(true); nav = findNav(400); buildProps(); camSnap = true;
}
/* ---------- física ----------
   Velocidad con parte frontal (v) y lateral (vLat). El volante pide una curva, el agarre del suelo pone el límite y lo que no agarra, patina. */
const curvaMax = (sp, sup) => { const g = VEH[S.veh]; return Math.min(0.62 / g.ejes, 0.86 * g.lat * sup.ag / Math.max(1, sp * sp)); };
function apuntar(a, lado, sup) { // volante necesario para pasar por el punto a, corrido hacia su mano
  const dx = a.x - a.tz * lado - px, dz = a.z + a.tx * lado - pz, al = clamp(wrap(Math.atan2(dx, -dz) - heading), -1.5, 1.5);
  return clamp(2 * Math.sin(al) / Math.max(4, Math.hypot(dx, dz)) / curvaMax(Math.abs(v), sup), -1, 1);
}
function velCurva(sup) { // velocidad máxima ahora para llegar bien a las curvas que vienen
  const c = { eid: nav.eid, i: nav.i, u: nav.u, dir: nav.dir }, L = VEH[S.veh].lat * sup.ag * 0.62; let m = 0, tx = nav.tx * nav.dir, tz = nav.tz * nav.dir, vm = 99; const paso = 8 + Math.abs(v) * 0.32;
  for (let k = 0; k < 9; k++) { advance(c, paso, pickPilot); if (c.lost || !isFinite(c.tx)) break; if (c.end) { vm = Math.min(vm, Math.sqrt(25 + 6 * m)); break; }
    const an = Math.acos(clamp(tx * c.tx + tz * c.tz, -1, 1)); if (an > 0.02) vm = Math.min(vm, Math.sqrt(Math.max(16, L * paso / an) + 2 * 3.2 * m)); m += paso; tx = c.tx; tz = c.tz; }
  return vm;
}
function mover(h, thr, brk, st, auto, vmax, veh, sup) {
  const sp = Math.abs(v), dv = st - steer, vol = (auto ? 9 : Math.abs(st) < Math.abs(steer) || st * steer < 0 ? 5.5 : 3) * h; steer += clamp(dv, -vol, vol);
  giroV += (steer * curvaMax(sp, sup) * v - giroV) * (1 - Math.exp(-h / 0.1)); const d = giroV * h; heading = wrap(heading + d);
  { const c = Math.cos(d), s = Math.sin(d), a = v * c + vLat * s; vLat = vLat * c - v * s; v = a; } // la inercia no gira con la trompa
  const ag = veh.lat * sup.ag * (brk > 0.9 && sp > 8 ? 0.85 : 1) * h; vLat -= clamp(vLat * (1 - Math.exp(-h * (4 + 9 * sup.ag))), -ag * 1.15, ag * 1.15);
  if (CL.vie > 0.1 && sp > 4) vLat += (Math.cos(CL.dir) * Math.cos(heading) + Math.sin(CL.dir) * Math.sin(heading)) * CL.vie * CL.raf * (S.veh === 'camper' ? 3.4 : 1.8) * h; // viento de costado
  const pend = 9.8 * 0.5 * Math.sin(carPitch); // carPitch > 0: subida
  let a = -pend;
  if (thr) a += v < -0.2 ? sup.freno * thr : v < vmax ? thr * veh.acc * (1 + 0.7 * clamp(1 - sp / 9, 0, 1)) * (1 - (sp / vmax) ** 2) : 0;
  const reversa = brk && v <= 0.3 && !stopping && !pilot.on && S.fuel > 0; if (reversa && v > -6) a -= 3;
  let roce = (sup.roce + 0.0005 * sp * sp) * (thr ? 0.3 : 1) + (brk && !reversa ? brk * sup.freno : 0) + (sp > vmax ? 5 : 0);
  if (!thr && !reversa && sp < 0.5) { v = 0; vLat *= 0.8; } // quieto en la pendiente: freno puesto
  else { v += a * h; const f = roce * h; v = Math.abs(v) <= f ? 0 : v - Math.sign(v) * f; }
  px += (Math.sin(heading) * v + Math.cos(heading) * vLat) * h; pz += (-Math.cos(heading) * v + Math.sin(heading) * vLat) * h;
}
function rebotar(nx, nz, prof, o) { // saca al vehículo del obstáculo y le quita la velocidad que iba contra él. o: otro vehículo { vx, vz, masa }, que recibe su parte
  px += nx * prof; pz += nz * prof; const sh = Math.sin(heading), ch = Math.cos(heading), wx = sh * v + ch * vLat, wz = -ch * v + sh * vLat, vn = (wx - (o ? o.vx : 0)) * nx + (wz - (o ? o.vz : 0)) * nz; if (vn >= 0) return 0;
  const J = -1.25 * vn, m = S.veh === 'camper' ? 1.5 : 1, k = o ? o.masa / (m + o.masa) : 1, ax = wx + J * k * nx, az = wz + J * k * nz; v = (ax * sh - az * ch) * 0.96; vLat = (ax * ch + az * sh) * 0.96; giroV *= 0.5; if (o) { o.vx -= J * (1 - k) * nx; o.vz -= J * (1 - k) * nz; }
  if (vn < -1.5 && SON) SON.golpe(-vn);
  if (vn < (o ? -3 : -4) && golpeT <= 0) { golpeT = 1.5; const cost = Math.round(clamp(-vn * 7, 30, 220)); pay(cost); errorManejo(); if (o) pilotOff(); toast(`${o ? '¡Choque!' : '¡Golpe!'} Arreglo: ${money(cost)}`, 3500); }
  return -vn;
}
function chocar(offroad) {
  if (HIT && HIT.h.puente && nav && Math.hypot(px - HIT.x, pz - HIT.z) < HIT.r1) { const lim = ROADW[nav.e.cls] / 2 - 0.4, d = nav.dist; if (d > lim) rebotar((nav.x - px) / d, (nav.z - pz) / d, Math.min(1, d - lim)); return; } // baranda
  if (!offroad) return; // sobre la ruta no hay obstáculos fijos
  const hx = Math.sin(heading), hz = -Math.cos(heading), R = 0.95;
  for (const l of VEH[S.veh].cir) {
    let x = px + hx * l, z = pz + hz * l; const circulo = (cx, cz, r) => { const dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz); if (d < r + R && d > 0.001) { const p = r + R - d; rebotar(dx / d, dz / d, p); x += dx / d * p; z += dz / d * p; } };
    bosque.troncos(x, z, circulo);
    for (const q of solidos.get(Math.floor(x / 40) * 8192 + Math.floor(z / 40)) || []) {
      if (q.r) { circulo(q.x, q.z, q.r); continue; }
      const dx = x - q.x, dz = z - q.z, u = dx * q.c - dz * q.s, w = dx * q.s + dz * q.c, cu = clamp(u, -q.hx, q.hx), cw = clamp(w, -q.hz, q.hz); let nu = u - cu, nw = w - cw, d = Math.hypot(nu, nw), p = R - d; if (p <= 0) continue;
      if (d < 0.001) { const pu = q.hx - Math.abs(u), pw = q.hz - Math.abs(w); if (pu < pw) { nu = Math.sign(u) || 1; nw = 0; p = pu + R; } else { nu = 0; nw = Math.sign(w) || 1; p = pw + R; } d = 1; }
      nu /= d; nw /= d; const nx = nu * q.c + nw * q.s, nz = -nu * q.s + nw * q.c; rebotar(nx, nz, p); x += nx * p; z += nz * p;
    }
  }
  if (groundY(px, pz) < TI.water - 0.7) { // agua honda: no se entra
    const e = 3, gx = groundY(px + e, pz) - groundY(px - e, pz), gz = groundY(px, pz + e) - groundY(px, pz - e), l = Math.hypot(gx, gz); if (l > 0.001) rebotar(gx / l, gz / l, 0.35); else v = 0;
  }
}
function sim(dt) {
  const veh = VEH[S.veh];
  // entrada
  let thr = input.g, brk = input.b, st = input.r - input.l;
  const offroad = !nav || nav.dist > ROADW[nav.e.cls] / 2 + 1.5;
  const sup = offroad && !(groundY(px, pz), TI.pl > 0.5) ? { ag: 0.62, freno: 5, roce: 0.9 } : nav && nav.e.cls === 2 ? { ag: 0.76, freno: 6, roce: 0.5 } : { ag: 1, freno: 9, roce: 0.32 };
  sup.ag *= 1 - 0.27 * CL.moj * (1 - CL.suelo) - 0.5 * CL.suelo; sup.freno *= 1 - 0.22 * CL.moj * (1 - CL.suelo) - 0.45 * CL.suelo;
  let auto = false;
  if (stopping && paradaEn) { // sigue hasta el parador y frena justo ahí
    const d = nav && nav.e === paradaEn.e && nav.dist < 25 ? (paradaEn.s - nav.s) * nav.dir / WK : 0;
    if (d < 3 || S.fuel <= 0) paradaEn = null; else { const vq = Math.sqrt(2 * 3.2 * d); thr = v < Math.min(vq, 13) ? 0.5 : 0; brk = v > vq ? clamp((v - vq) * 0.6 + 0.3, 0, 1) : 0; }
  }
  if (stopping && !paradaEn) { thr = 0; brk = 0.75; if (Math.abs(v) < 0.4) openMenu(); }
  if (pilot.on) {
    if (!nav || nav.dist > 40) { pilotOff(); toast('Piloto desactivado: fuera de ruta'); }
    else {
      const a = advance({ eid: nav.eid, i: nav.i, u: nav.u, dir: nav.dir }, 7 + Math.abs(v) * 0.75, pickPilot); carril = nav.e.cls === 2 ? 1.9 : 2.3; auto = true;
      if (a.lost || !isFinite(a.x)) { thr = 0; }
      else if (a.end) { pilotOff(); brk = 1; toast('Fin del camino'); }
      else {
        st = apuntar(a, carril, sup); let target = Math.min(pilot.target, velCurva(sup));
        for (const n of npcs) { const dx = n.x - px, dz = n.z - pz, f = dx * Math.sin(heading) - dz * Math.cos(heading), s = Math.abs(dx * Math.cos(heading) + dz * Math.sin(heading)); if (f > 0 && f < 14 + v * 2.2 && s < 2 && n.st.tx * Math.sin(heading) - n.st.tz * Math.cos(heading) > 0) target = Math.min(target, n.v); }
        { const l = VIDA.semaforoAdelante(px, pz, Math.sin(heading), -Math.cos(heading), v * v / 7) - VEH[S.veh].rad; if (l < 100) target = Math.min(target, Math.sqrt(Math.max(0, 6 * (l - 0.5 - v * 0.4)))); } // semáforo en rojo
        thr = v < target ? clamp((target - v) * 0.6, 0, 1) : 0; brk = v > target + 0.7 ? clamp((v - target) * 0.5, 0, 1) : 0;
      }
    }
  } else if (ayuda && nav && v > 3 && nav.dist < ROADW[nav.e.cls] / 2 + 3) { // ayuda: sigue la curva sola y afloja antes de las cerradas; el jugador siempre manda
    const tx = nav.tx * nav.dir, tz = nav.tz * nav.dir, lado = (pz - nav.z) * tx - (px - nav.x) * tz, lim = ROADW[nav.e.cls] / 2 - 1.3, propio = nav.e.cls === 2 ? 1.6 : 2.3;
    if (Math.sin(heading) * tx - Math.cos(heading) * tz > 0.5) {
      if (st) carril = clamp(lado, -lim, lim); else carril += (propio - carril) * Math.min(1, dt * 0.35); // al soltar, vuelve de a poco a su mano
      const a = advance({ eid: nav.eid, i: nav.i, u: nav.u, dir: nav.dir }, 7 + v * 0.75, pickPilot);
      if (!a.lost && !a.end && isFinite(a.x)) { const g = apuntar(a, carril, sup); if (st) st = clamp(st * (v > 12 ? 0.7 : 1) + g * 0.4, -1, 1); else { st = g; auto = true; } }
      if (!stopping || paradaEn) { const vc = velCurva(sup); if (v > vc) { thr = 0; brk = Math.max(brk, clamp((v - vc) * 0.35, 0, 0.8)); } }
    }
  } else if (st && v > 12) st *= 0.75;
  // motor
  let vmax = veh.vmax / 3.6 * (S.hun <= 0 ? 0.6 : 1); if (nav && nav.e.cls === 2 && !offroad) vmax = Math.min(vmax, 110 / 3.6); if (offroad) vmax = Math.min(vmax, veh.campo / 3.6);
  const hasFuel = S.fuel > 0;
  if (!hasFuel && !fuelCut) { fuelCut = true; toast('Te quedaste sin nafta. Pará (☰) para pedir auxilio.', 6000); pilotOff(); } else if (hasFuel) fuelCut = false;
  if (!hasFuel) thr = 0; const v0 = v, n = Math.max(1, Math.ceil(dt / 0.012)); for (let k = 0; k < n; k++) mover(dt / n, thr, brk, st, auto, vmax, veh, sup);
  if (S.ene < 10 && Math.abs(v) > 5) heading = wrap(heading + Math.sin(S.t * 0.7) * 0.02 * dt * 8);
  acelX = lerp(acelX, (v - v0) / dt, clamp(dt * 8, 0, 1)); acelY = lerp(acelY, giroV * v, clamp(dt * 8, 0, 1)); golpeT -= dt;
  chocar(offroad); const sp = Math.hypot(v, vLat);
  const moved = sp * dt * WK; S.odo += moved;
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
      elevUpdate(now); updatePieces(false); { const todo = terrainForce; updateTerrain(); updateGrass(dt); bosque.update(px, pz, todo); }
      if (frame % 3 === 0 || !nav) nav = findNav(260);
      if (propsDirty || Math.hypot(px - lastPropX, pz - lastPropZ) > 170) buildProps();
      updateClima(dt); updateNpcs(dt); parados.acercar(px, pz); andarSiluetas(); andarGente(dt);
      slowT -= dt; if (slowT < 0) { slowT = 0.5; updateSlowHud(); save(false); tickPlan(); const g = ENDS[S.dir]; if (hav(curLon(), curLat(), g.lon, g.lat) < 1800 * WK) { win(); } if (mapS.open && frame % 4 === 0) drawMap(); }
      if (S) updateHud();
    }
    if (S) {
      updateSky(dt);
      const fx = Math.sin(heading), fz = -Math.cos(heading), sp = Math.abs(v);
      const enR = nav && nav.dist < ROADW[nav.e.cls] / 2, dd = clamp(dt, 0, 0.05), gy = enR ? nav.y + nav.pen * ((px - nav.x) * nav.tx + (pz - nav.z) * nav.tz) : groundY(px, pz);
      carY = camSnap ? gy : lerp(carY, gy, 1 - Math.exp(-dt * 18));
      const lados = enR ? 0 : Math.atan2(groundY(px - fz * 0.9, pz + fx * 0.9) - groundY(px + fz * 0.9, pz - fx * 0.9), 1.8);
      const pt = enR ? Math.atan(nav.pen * (fx * nav.tx + fz * nav.tz)) : Math.atan2(groundY(px + fx * 1.4, pz + fz * 1.4) - groundY(px - fx * 1.4, pz - fz * 1.4), 2.8);
      carPitch = lerp(carPitch, pt, 1 - Math.exp(-dt * 9)); carRoll = lerp(carRoll, lados, 1 - Math.exp(-dt * 9));
      car.rotation.order = 'YXZ'; car.position.set(px, carY, pz); car.rotation.y = -heading; car.rotation.x = carPitch; car.rotation.z = carRoll;
      { // la carrocería se inclina al frenar, acelerar y doblar; las ruedas giran y doblan
        const k = 1 - Math.exp(-dd * 7), camp = enR && nav.e.cls !== 2 ? 0 : Math.min(1, sp / 12) * 0.008; cabeceo = lerp(cabeceo, clamp(acelX * 0.0075, -0.055, 0.04) + camp * Math.sin(S.odo / WK * 1.7), k); rolido = lerp(rolido, clamp(acelY * 0.0085, -0.07, 0.07) + camp * Math.sin(S.odo / WK * 1.1 + 2), k);
        const P = car.userData.partes; if (P) { for (const o of P.caja) o.rotation.set(paused ? 0 : cabeceo, 0, paused ? 0 : rolido); for (const w of P.ruedas) { w.rotation.order = 'YXZ'; if (!paused) w.rotation.x -= v / P.radio * dd; if (w.position.z < 0) w.rotation.y = -Math.atan(VEH[S.veh].ejes * steer * curvaMax(sp, { ag: 1 })); } }
      }
      camYaw = camSnap ? heading : camYaw + wrap(heading - camYaw) * (1 - Math.exp(-dt * 4.2)); const cx = Math.sin(camYaw), cz = -Math.cos(camYaw);
      const back = (S.veh === 'camper' ? 12.5 : 8) + sp * 0.03, up = (S.veh === 'camper' ? 4.7 : 3.2) + sp * 0.012;
      V1.set(px - cx * back, carY + up, pz - cz * back);
      { const f = camBase + 9 * clamp(sp / 42, 0, 1); if (Math.abs(f - camera.fov) > 0.05) { camera.fov = lerp(camera.fov, f, clamp(dt * 3, 0, 1)); camera.updateProjectionMatrix(); } }
      if (window.__camSide) V1.set(px + fz * 5 + fx * 3.2, carY + 1.6, pz - fx * 5 + fz * 3.2);
      if (camSnap) { camPos.copy(V1); camSnap = false; } else { camPos.x = V1.x; camPos.z = V1.z; camPos.y = lerp(camPos.y, V1.y, 1 - Math.exp(-dt * 7)); }
      const cg = groundY(camPos.x, camPos.z) + 1.1; if (camPos.y < cg) camPos.y = cg;
      camera.position.copy(camPos); camLook.set(px + cx * 7, lerp(camLook.y || carY + 1.3, carY + 1.3, 1 - Math.exp(-dt * 9)), pz + cz * 7); if (window.__camSide) camLook.set(px, carY + 0.9, pz); camera.lookAt(camLook);
      terrainH(px, pz, 8); waterY = lerp(waterY, TI.water, clamp(dt * 0.5, 0, 1)); if (Math.abs(waterY - TI.water) > 20) waterY = TI.water; water.position.set(px, waterY, pz);
      $('lids').style.opacity = S.ene < 12 && !paused ? clamp(0.75 * (0.5 + 0.5 * Math.sin(now / 900)) * (1 - S.ene / 12) + 0.1, 0, 0.85) : 0;
    }
  }
  if (running) governor(dt); sonar(dt);
  if (!dibujarGaraje(dt) || running) composer.render(dt);
}

/* ---------- arranque ---------- */
wireStart(); wireControls(); wireMap(); verGaraje(selVeh); $('pH').oninput = textoHora; $('planOk').onclick = confirmarPlan; $('bRadio').onclick = cambiarRadio; $('bRadio').classList.toggle('primary', radioOn); $('fotoX').onclick = () => $('foto').classList.add('hide'); $('albumX').onclick = () => $('album').classList.add('hide');
if (window.claude && window.claude.hot && window.claude.hot.snapshot) try { window.claude.hot.snapshot(() => (running ? snapshot() : null) || {}); } catch (e) {}
loadZona().catch(e => console.warn('Sin datos de la zona piloto', e));
fetch('roads.json').then(r => r.json()).then(d => {
  loadData(d);
  $('loadTxt').textContent = 'Rutas reales de punta a punta de América. Vos elegís la escala: tamaño real o un continente más chico.';
  $('startBody').classList.remove('hide');
  const hot = migrar(window.claude && window.claude.hot && window.claude.hot.data);
  savedGame = (hot && hot.veh && VEH[hot.veh] ? hot : null) || loadLocal(); offerContinue();
  initCloud();
  window.__game = { gente, recorridos, SIL, buildProps, solidos, VIDA, CIU, parados, comercios, senales, semiNpc, scene, camera, npcMesh, ZONA, zonaAt, get S() { return S; }, get nav() { return nav; }, pieces, npcs, edges, set v(x) { v = x; }, get v() { return v; }, pilot, togglePilot, requestStop, QUAL, applyQuality, renderer, LV, terrainH, groundY, EXPL, paradores, auto(x, z, h) { px = x; pz = z; heading = h; v = vLat = 0; camSnap = true; nav = findNav(60); }, pos: () => ({ x: px, y: carY, z: pz }), TI, TB, inst, grassMesh, flowerMesh, buildLevel, ELEV, elevAt, places, placeAt, toRoad() { const n = findNav(5000); if (n) { px = n.x; pz = n.z; nav = findNav(50); } }, teleport(lat, lon) { const sn = snapToNetwork(lat, lon); placeAt(sn.e.lat[sn.k], sn.e.lon[sn.k], sn); }, addTime, inst };
  requestAnimationFrame(loop);
}).catch(err => { $('loadTxt').textContent = 'No se pudieron cargar las rutas. Recargá la página.'; console.error(err); });
})();
