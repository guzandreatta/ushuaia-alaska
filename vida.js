import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { NOC } from './real.js';
/* lo que da vida a rutas y ciudades: estilo por región, autos estacionados, semáforos, comercios, carteles de ruta, palmeras y el camión con acoplado */

/* ---------- regiones ---------- */
/* torres y casas: colores. vidrio: parte de las torres altas con frente vidriado. ladrillo: parte de los edificios de ladrillo. techo: casas con techo a dos aguas.
   alto y torre: altura del centro y cantidad de torres */
export const REGIONES = {
  plata: { torres: [0xd2ccbd, 0xc4b08c, 0xa9b0b2, 0xd6cbb0, 0xb08a70, 0xbdbab0], casas: [0xe2dccb, 0xd8c9a4, 0xc9b89a, 0xcfcabd, 0xb9c0c0, 0xd9b79a, 0xb98a72, 0xe8e6de], vidrio: 0.25, ladrillo: 0.25, techo: 0.55, alto: 1, torre: 0.09, idioma: 'es' },
  andes: { torres: [0xc98f66, 0xb9714c, 0xd9c7a0, 0xc7a98a, 0xa9b0b2, 0xd2b48c], casas: [0xb5694a, 0xc07a55, 0xa85c40, 0xd8c39a, 0xc98f66, 0xe0d6c0, 0xb98a72, 0xcfa27a], vidrio: 0.2, ladrillo: 0.55, techo: 0.2, alto: 0.72, torre: 0.06, idioma: 'es' },
  caribe: { torres: [0xe8dcc0, 0xe0b070, 0xd98f78, 0x9cc4bc, 0xe6cf8a, 0xd9d6cc], casas: [0xe5a93c, 0xd9694a, 0x4fa3a0, 0xe8d9b0, 0x6f9fce, 0xd98fa0, 0xe9e4d6, 0x9dbb6a], vidrio: 0.25, ladrillo: 0.12, techo: 0.2, alto: 0.7, torre: 0.07, idioma: 'es' },
  brasil: { torres: [0xe9e6dc, 0xdcd7c8, 0xcfd6d6, 0xe6d3b0, 0xc9d2c4, 0xd8b9a0], casas: [0xeeeade, 0xe6cf9a, 0xd9a07a, 0x9fc0c8, 0xe9d9c0, 0xc98f66, 0xd6ddc8, 0xe8e2d4], vidrio: 0.3, ladrillo: 0.08, techo: 0.6, alto: 1.15, torre: 0.2, idioma: 'pt' },
  norte: { torres: [0x9a6a54, 0xb9b2a2, 0x8b8f92, 0xa98468, 0xc6c1b4, 0x7d8a92], casas: [0xe9e7e0, 0xb9c4c9, 0x9fb0a0, 0xd9cfb8, 0x8c9aa8, 0xc7b8a0, 0xa35c4a, 0xe3dcc6], vidrio: 0.75, ladrillo: 0.45, techo: 1, alto: 1.1, torre: 0.16, idioma: 'en' },
};
const PAIS = { Argentina: 'plata', Uruguay: 'plata', Chile: 'plata', Paraguay: 'plata', Bolivia: 'andes', 'Perú': 'andes', Ecuador: 'andes', Brasil: 'brasil', 'Estados Unidos': 'norte', 'Canadá': 'norte' };
export const regionDe = pais => REGIONES[PAIS[pais] || 'caribe'];

const geo = (P, C, I) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); if (C) g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); if (I) g.setIndex(I); g.computeVertexNormals(); return g; };
const caja = (w, h, d, x, y, z, color, rz = 0) => { const g = new THREE.BoxGeometry(w, h, d); if (rz) g.rotateZ(rz); g.translate(x, y, z); return tenir(g, color); };
function tenir(g, color) { const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; }
const lienzo = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
const texDe = c => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };

/* ---------- palmera: tronco curvo y hojas arqueadas con folíolos ---------- */
export function palmera() {
  const P = [], C = [], tri = (a, b, c, k) => { P.push(...a, ...b, ...c); for (const q of k) C.push(...q); };
  const eje = t => [0.55 * t * t, 6.6 * t, 0.12 * Math.sin(t * 4)], cor = [0.3, 0.24, 0.17], osc = [0.17, 0.13, 0.09];
  for (let i = 0; i < 9; i++) for (let k = 0; k < 7; k++) { // tronco con anillos
    const a = k / 7 * 6.2832, b = (k + 1) / 7 * 6.2832, A = eje(i / 9), B = eje((i + 1) / 9), r0 = 0.2 - 0.09 * i / 9 + (i ? 0 : 0.08), r1 = 0.175 - 0.09 * i / 9, p = (E, r, w) => [E[0] + Math.cos(w) * r, E[1], E[2] + Math.sin(w) * r];
    tri(p(A, r0, a), p(B, r1, a), p(B, r1, b), [osc, cor, cor]); tri(p(A, r0, a), p(B, r1, b), p(A, r0, b), [osc, cor, osc]);
  }
  const T = eje(1);
  for (let h = 0; h < 15; h++) {
    const az = h * 2.4, sube = 0.95 - (h / 15) * 1.25, L = 2.7 + 0.5 * Math.sin(h * 5), cx = Math.cos(az), cz = Math.sin(az), seca = h > 12, n = 12;
    const pt = t => { const r = L * t * (1 - 0.18 * t), y = L * (sube * t - 1.05 * t * t * (0.75 + 0.3 * (1 - sube))) + 0.05; return [T[0] + cx * r, T[1] + y, T[2] + cz * r]; };
    for (let i = 1; i < n; i++) {
      const t = i / n, A = pt(t - 0.045), B = pt(t + 0.045), lar = 0.85 * Math.sin(Math.PI * Math.min(1, 0.16 + t * 0.86)) + 0.1, v = 0.75 + 0.35 * t, c0 = seca ? [0.2, 0.15, 0.07] : [0.05 * v, 0.1 * v, 0.022 * v], c1 = seca ? [0.3, 0.23, 0.11] : [0.12 * v, 0.2 * v, 0.045 * v];
      for (const l of [1, -1]) { const x = (A[0] + B[0]) / 2 - cz * l * lar + cx * 0.32, z = (A[2] + B[2]) / 2 + cx * l * lar + cz * 0.32; tri(A, B, [x, (A[1] + B[1]) / 2 - lar * 0.42, z], [c0, c0, c1]); }
    }
  }
  const g = geo(P, C); { const N = g.attributes.normal; for (let i = 63 * 6; i < N.count; i++) { N.setXYZ(i, N.getX(i) * 0.4, Math.abs(N.getY(i)) * 0.6 + 0.5, N.getZ(i) * 0.4); } N.needsUpdate = true; g.normalizeNormals(); }
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); return g;
}
export const palmeraMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide });

/* ---------- semáforos: toda la ciudad cambia a la vez. est: 0 verde, 1 amarillo, 2 rojo, para la avenida (x) y las transversales (y) ---------- */
export const SEM = { est: { value: new THREE.Vector2(0, 2) }, t: 0, l: [] };
export function andarSemaforos(dt) { SEM.t = (SEM.t + dt) % 30; const t = SEM.t; SEM.est.value.set(t < 16 ? 0 : t < 18.5 ? 1 : 2, t < 20 ? 2 : t < 26.5 ? 0 : t < 29 ? 1 : 2); }
/* metros libres hasta el semáforo que hay que respetar, o 1e9. t: dirección de marcha; freno: metros que necesita para parar */
export function semaforoAdelante(x, z, tx, tz, freno) {
  let m = 1e9;
  for (const q of SEM.l) {
    const dx = q.x - x, dz = q.z - z, f = dx * tx + dz * tz; if (f < 0 || f > 110 || Math.abs(dx * tz - dz * tx) > 13) continue;
    const a = Math.abs(tx * q.c + tz * q.s) > 0.72, e = a ? SEM.est.value.x : SEM.est.value.y, libre = f - (a ? q.mx : q.mz) - 5.5; if (e === 0 || libre < -1.5 || (e === 1 && libre < freno)) continue; m = Math.min(m, Math.max(0, libre));
  }
  return m;
}
export const semaforoGeo = () => { // el poste va a la derecha del que mira hacia -z; las luces miran a +z
  const N = 0x23272a, cab = (x, y) => [caja(0.34, 1.02, 0.26, x, y, 0, N), caja(0.5, 1.18, 0.03, x, y, -0.08, 0x111315), ...[[0.32, 0xff0000], [0, 0xffff00], [-0.32, 0x00ff00]].map(([d, c]) => { const g = new THREE.CylinderGeometry(0.115, 0.115, 0.05, 12); g.rotateX(Math.PI / 2); g.translate(x, y + d, 0.14); return tenir(g, c); })], pie = new THREE.CylinderGeometry(0.09, 0.13, 6, 8); pie.translate(0, 3, 0);
  return mergeGeometries([tenir(pie, 0x4a5054), caja(6.4, 0.11, 0.11, -3.2, 5.85, 0, 0x4a5054), ...cab(-6.2, 5.45), ...cab(-3.2, 5.45), ...cab(0, 3)].map(g => g.index ? g.toNonIndexed() : g));
};
export function semaforoMat(cual) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }); m.customProgramCacheKey = () => 'semaforo' + cual;
  m.onBeforeCompile = sh => { sh.uniforms.uSem = SEM.est; sh.fragmentShader = 'uniform vec2 uSem;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  { float e = uSem.${cual}; vec3 k = vColor.rgb; float r = step(0.9, k.r) * (1.0 - step(0.1, k.g)), a = step(0.9, k.r) * step(0.9, k.g), g = step(0.9, k.g) * (1.0 - step(0.1, k.r)), luz = r + a + g;
    float on = r * step(1.5, e) + a * step(0.5, e) * step(e, 1.5) + g * step(e, 0.5); vec3 c = r * vec3(1.0, 0.05, 0.03) + a * vec3(1.0, 0.55, 0.04) + g * vec3(0.06, 1.0, 0.45);
    diffuseColor.rgb = mix(diffuseColor.rgb, c * 0.05, luz); totalEmissiveRadiance += c * on * 2.6; }`); };
  return m;
}

/* ---------- comercios: letreros sobre la vereda. Rubros genéricos, sin marcas ---------- */
const RUBROS = {
  es: ['PANADERÍA', 'FARMACIA', 'KIOSCO', 'FERRETERÍA', 'LIBRERÍA', 'CAFÉ', 'VERDULERÍA', 'PELUQUERÍA', 'HOTEL', 'ZAPATERÍA', 'ÓPTICA', 'REPUESTOS', 'HELADERÍA', 'BAZAR', 'COMIDAS', 'LAVADERO'],
  pt: ['PADARIA', 'FARMÁCIA', 'LANCHONETE', 'FERRAGENS', 'LIVRARIA', 'CAFÉ', 'HORTIFRÚTI', 'SALÃO', 'HOTEL', 'CALÇADOS', 'ÓTICA', 'AUTOPEÇAS', 'SORVETES', 'BAZAR', 'RESTAURANTE', 'LAVANDERIA'],
  en: ['BAKERY', 'PHARMACY', 'NEWS', 'HARDWARE', 'BOOKS', 'COFFEE', 'GROCERY', 'BARBER', 'HOTEL', 'SHOES', 'OPTICIAN', 'AUTO PARTS', 'ICE CREAM', 'THRIFT', 'DINER', 'LAUNDRY'],
};
const FONDOS = ['#8e2b22', '#1f6b45', '#e0b02a', '#2b3f6b', '#efe9da', '#4a2f22', '#3f7d3a', '#1b1d20', '#6b1f3a', '#d9d5c8', '#1f6f7f', '#c9551e', '#e8c7cf', '#5b3f7a', '#b5301f', '#2f7db5'];
export class Comercios {
  constructor(scene, cap) {
    const [c, g] = lienzo(2048, 1536), id = ['es', 'pt', 'en']; g.textAlign = 'center'; g.textBaseline = 'middle';
    id.forEach((k, f) => RUBROS[k].forEach((t, i) => { const x = i % 4 * 512, y = (f * 4 + (i >> 2)) * 128, claro = /^#(e|d)/.test(FONDOS[i]); g.fillStyle = FONDOS[i]; g.fillRect(x, y, 512, 128); g.strokeStyle = claro ? '#3a2a20' : '#efe6d0'; g.lineWidth = 5; g.strokeRect(x + 10, y + 10, 492, 108); g.fillStyle = claro ? '#2a211b' : '#f7f1e2'; let p = 76; do { g.font = `${i % 3 ? 'bold' : '900'} ${p}px ${['Georgia, serif', 'Arial, sans-serif', '"Trebuchet MS", sans-serif'][i % 3]}`; p -= 4; } while (g.measureText(t).width > 440); g.fillText(t, x + 256, y + 68); }));
    const b = new THREE.BoxGeometry(1, 1, 1), uv = b.attributes.uv; for (let i = 0; i < uv.count; i++) if (i < 16 || i > 19) uv.setXY(i, 0.012, 0.5); // solo el frente (+z) lleva texto
    this.c = new THREE.InstancedBufferAttribute(new Float32Array(cap * 2), 2); b.setAttribute('iC', this.c);
    const m = new THREE.MeshStandardMaterial({ map: texDe(c), roughness: 0.6 }); m.customProgramCacheKey = () => 'comercio';
    m.onBeforeCompile = sh => { sh.uniforms.uNoc = NOC; sh.vertexShader = 'attribute vec2 iC;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n vMapUv = vec2((iC.x + uv.x) / 4.0, 1.0 - (iC.y + 1.0 - uv.y) / 12.0);'); sh.fragmentShader = 'uniform float uNoc;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * uNoc * 0.75;'); };
    this.malla = new THREE.InstancedMesh(b, m, cap); this.malla.count = 0; this.malla.frustumCulled = false; this.malla.receiveShadow = true; scene.add(this.malla); this.cap = cap; this.n = 0;
  }
  poner(M, idioma, i) { if (this.n >= this.cap) return; this.malla.setMatrixAt(this.n, M); this.c.setXY(this.n++, i % 4, ['es', 'pt', 'en'].indexOf(idioma) * 4 + (i >> 2)); }
  listo() { this.malla.count = this.n; this.malla.instanceMatrix.needsUpdate = this.c.needsUpdate = true; }
}
export const TOLDOS = [0x9c2f28, 0x2f6b4a, 0x2f4f7d, 0xd9cfae, 0xc98a2a, 0x4a4d52].map(c => new THREE.Color(c));
export const toldoGeo = () => { const P = [], q = (a, b, c, d) => P.push(...a, ...b, ...c, ...a, ...c, ...d), y = 0.42; q([-0.5, y, 0], [-0.5, 0, 1], [0.5, 0, 1], [0.5, y, 0]); q([-0.5, 0, 1], [-0.5, -0.2, 1], [0.5, -0.2, 1], [0.5, 0, 1]); P.push(-0.5, y, 0, -0.5, 0, 0, -0.5, 0, 1, 0.5, y, 0, 0.5, 0, 1, 0.5, 0, 0); return geo(P); };
export const toldoMat = new THREE.MeshStandardMaterial({ roughness: 0.85, side: THREE.DoubleSide });

/* ---------- autos estacionados: cerca, los modelos del tráfico; lejos, una versión de pocas caras ---------- */
const ESTAC = [['sedan', 0xe6e6e2], ['hatchback', 0x8e1f26], ['wagon', 0x55595e], ['pickup', 0xe6e6e2], ['suv', 0x1b1d20], ['compact', 0xc08a2c], ['minivan', 0xb4b8bb], ['sedan', 0x27466e], ['hatchback', 0xb4b8bb], ['pickup', 0x2f4a38]];
export class Estacionados {
  constructor(scene, movil) {
    this.scene = scene; this.l = []; this.tipos = null; this.R = movil ? 45 : 85; this.max = movil ? 14 : 60; this.x = 1e9; this.z = 1e9; this.cap = movil ? 500 : 1500;
    const P = [], C = [], perfil = [[-2.05, 0.35], [-2.1, 0.72], [-1.15, 0.92], [-0.55, 1.4], [0.95, 1.42], [1.65, 0.95], [2.05, 0.9], [2.1, 0.35]], tri = (a, b, c, k) => { P.push(...a, ...b, ...c); for (let i = 0; i < 3; i++) C.push(...k); }; // z, y
    for (let i = 0; i < perfil.length; i++) { const [z0, y0] = perfil[i], [z1, y1] = perfil[(i + 1) % perfil.length], a = y0 > 1 ? 0.68 : 0.88, b = y1 > 1 ? 0.68 : 0.88, k = (i === 2 || i === 4) ? [0.03, 0.04, 0.05] : i === 7 ? [0.03, 0.03, 0.03] : [1, 1, 1]; tri([-a, y0, z0], [-b, y1, z1], [b, y1, z1], k); tri([-a, y0, z0], [b, y1, z1], [a, y0, z0], k); }
    for (const s of [-1, 1]) { const p = perfil.map(([z, y]) => [s * (y > 1 ? 0.68 : 0.88), y, z]), f = (a, b, c, k) => s > 0 ? tri(a, b, c, k) : tri(a, c, b, k), w = [1, 1, 1], v = [0.03, 0.04, 0.05]; f(p[0], p[1], p[6], w); f(p[0], p[6], p[7], w); f(p[1], p[2], p[5], w); f(p[1], p[5], p[6], w); f(p[2], p[3], p[4], v); f(p[2], p[4], p[5], v);
      for (const z of [-1.3, 1.3]) for (let k = 0; k < 8; k++) { const a = k / 8 * 6.2832, b = (k + 1) / 8 * 6.2832, x = s * 0.9; f([x, 0.32, z], [x, 0.32 + Math.sin(a) * 0.32, z + Math.cos(a) * -0.32 * s * s], [x, 0.32 + Math.sin(b) * 0.32, z + Math.cos(b) * -0.32], [0.03, 0.03, 0.03]); } }
    this.lejos = new THREE.InstancedMesh(geo(P, C), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.15, side: THREE.DoubleSide }), this.cap); this.lejos.setColorAt(0, new THREE.Color(1, 1, 1)); this.lejos.count = 0; this.lejos.frustumCulled = false; this.lejos.receiveShadow = true; scene.add(this.lejos);
    this.col = ESTAC.map(q => new THREE.Color(q[1]));
  }
  preparar(hacer) { // hacer(color, tipo): un auto del tráfico armado. Se juntan sus piezas por material en mallas instanciadas
    this.tipos = ESTAC.map(([t, c]) => {
      const m = hacer(c, t), g = new Map(); m.updateMatrixWorld(true);
      m.traverse(o => { if (!o.isMesh) return; const q = o.geometry.clone(); for (const k of Object.keys(q.attributes)) if (!['position', 'normal', 'uv'].includes(k)) q.deleteAttribute(k); q.applyMatrix4(o.matrixWorld); if (!g.has(o.material)) g.set(o.material, []); g.get(o.material).push(q.index ? q.toNonIndexed() : q); });
      let mat = null; return [...g].map(([ma, l]) => { const i = new THREE.InstancedMesh(mergeGeometries(l), ma, 14); if (mat) i.instanceMatrix = mat; else mat = i.instanceMatrix; i.count = 0; i.frustumCulled = false; i.visible = false; i.castShadow = !ma.transparent; i.receiveShadow = true; if (ma.transparent) i.renderOrder = 6; this.scene.add(i); return i; });
    });
    this.x = 1e9;
  }
  vaciar() { this.l.length = 0; this.x = 1e9; }
  poner(x, y, z, rot, cab, k) { if (this.l.length < this.cap) this.l.push({ x, z, k: k % ESTAC.length, m: new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(cab, rot, 0, 'YXZ')), new THREE.Vector3(1, 1, 1)) }); }
  acercar(px, pz) {
    if (Math.hypot(px - this.x, pz - this.z) < 12) return; this.x = px; this.z = pz; const n = ESTAC.map(() => 0); let tot = 0, f = 0;
    for (const q of this.l) q.d = Math.hypot(q.x - px, q.z - pz); this.l.sort((a, b) => a.d - b.d);
    for (const q of this.l) { if (this.tipos && q.d < this.R && tot < this.max && n[q.k] < 14) { this.tipos[q.k][0].setMatrixAt(n[q.k]++, q.m); tot++; } else { this.lejos.setMatrixAt(f, q.m); this.lejos.setColorAt(f++, this.col[q.k]); } }
    this.lejos.count = f; this.lejos.visible = f > 0; this.lejos.instanceMatrix.needsUpdate = this.lejos.instanceColor.needsUpdate = true;
    if (this.tipos) this.tipos.forEach((l, k) => { for (const m of l) { m.count = n[k]; m.visible = n[k] > 0; } l[0].instanceMatrix.needsUpdate = true; });
  }
}

/* ---------- carteles de ruta, con la forma y las unidades de cada país ---------- */
const esNorte = p => p === 'Estados Unidos', texS = new Map();
const VEL = { 'Estados Unidos': [65, 55, 35], 'Canadá': [100, 90, 60], Argentina: [120, 110, 60], Chile: [120, 100, 60], Brasil: [110, 80, 60], 'México': [110, 90, 60], Uruguay: [110, 90, 60] };
const DEPARTAMENTO = { Argentina: ['escudo', '#fff', '#111'], Uruguay: ['escudo', '#fff', '#111'], Chile: ['escudo', '#fff', '#111'], Brasil: ['escudo', '#fff', '#111'], 'Estados Unidos': ['us', '#111', '#fff'], 'Canadá': ['canada', '#fff', '#111'], 'México': ['escudo', '#fff', '#111'] };
function dibujar(tipo, d, pais) { // devuelve { tex, w, h, y }
  const id = [tipo, pais, JSON.stringify(d)].join('|'); if (texS.has(id)) return texS.get(id);
  const F = 'Arial, "Helvetica Neue", sans-serif'; let c, g, w, h, y = 2.3; const cabe = (t, max, p0, peso = 'bold') => { let p = p0; do { g.font = `${peso} ${p}px ${F}`; p -= 3; } while (g.measureText(t).width > max && p > 14); }, red = (x0, y0, a, b, r) => { g.beginPath(); g.roundRect(x0, y0, a, b, r); };
  const ini = (W, H) => { [c, g] = lienzo(W, H); g.textAlign = 'center'; g.textBaseline = 'middle'; };
  if (tipo === 'vel') {
    const n = String((VEL[pais] || [100, 80, 50])[d.cls] || 60);
    if (esNorte(pais) || pais === 'Canadá') { ini(256, 320); w = 0.95; h = 1.19; red(4, 4, 248, 312, 22); g.fillStyle = '#f4f4f0'; g.fill(); red(14, 14, 228, 292, 16); g.strokeStyle = '#111'; g.lineWidth = 7; g.stroke(); g.fillStyle = '#111'; if (esNorte(pais)) { g.font = `bold 50px ${F}`; g.fillText('SPEED', 128, 60); g.fillText('LIMIT', 128, 110); g.font = `bold 150px ${F}`; g.fillText(n, 128, 222); } else { cabe('MAXIMUM', 205, 50); g.fillText('MAXIMUM', 128, 66); cabe(n, 210, 150); g.fillText(n, 128, 175); g.font = `bold 40px ${F}`; g.fillText('km/h', 128, 270); } }
    else { ini(256, 256); w = h = 0.95; g.beginPath(); g.arc(128, 128, 124, 0, 7); g.fillStyle = '#c41e24'; g.fill(); g.beginPath(); g.arc(128, 128, 96, 0, 7); g.fillStyle = '#f6f6f2'; g.fill(); g.fillStyle = '#111'; cabe(n, 150, 120); g.fillText(n, 128, 134); }
  } else if (tipo === 'curva') { // rombo amarillo; d.l: -1 izquierda, 1 derecha
    ini(256, 256); w = h = 1.35; g.translate(128, 128); g.save(); g.rotate(Math.PI / 4); red(-86, -86, 172, 172, 16); g.fillStyle = '#f2b90f'; g.fill(); red(-78, -78, 156, 156, 12); g.strokeStyle = '#111'; g.lineWidth = 6; g.stroke(); g.restore(); g.scale(d.l, 1); g.strokeStyle = g.fillStyle = '#111'; g.lineWidth = 20; g.beginPath(); g.moveTo(-26, 58); g.lineTo(-26, 12); g.quadraticCurveTo(-26, -22, 12, -22); g.stroke(); g.beginPath(); g.moveTo(10, -50); g.lineTo(50, -22); g.lineTo(10, 6); g.fill();
  } else if (tipo === 'ruta') { // número de ruta
    const [f, fondo, tinta] = DEPARTAMENTO[pais] || ['escudo', '#fff', '#111'], n = d.n; ini(256, 256); w = h = 0.9; g.fillStyle = fondo; g.strokeStyle = tinta;
    if (f === 'us') { red(2, 2, 252, 252, 16); g.fill(); g.fillStyle = '#f6f6f2'; g.beginPath(); g.moveTo(128, 30); g.quadraticCurveTo(80, 52, 50, 26); g.quadraticCurveTo(12, 78, 36, 124); g.quadraticCurveTo(52, 196, 128, 232); g.quadraticCurveTo(204, 196, 220, 124); g.quadraticCurveTo(244, 78, 206, 26); g.quadraticCurveTo(176, 52, 128, 30); g.fill(); g.fillStyle = '#111'; }
    else { g.beginPath(); g.moveTo(24, 26); g.lineTo(232, 26); g.lineTo(232, 140); g.quadraticCurveTo(222, 214, 128, 246); g.quadraticCurveTo(34, 214, 24, 140); g.closePath(); g.fill(); g.lineWidth = 9; g.stroke(); g.fillStyle = tinta; const t = pais === 'Brasil' ? 'BR' : pais === 'México' ? 'MÉXICO' : pais === 'Canadá' ? '' : 'RUTA'; if (t) { cabe(t, 170, 38); g.fillText(t, 128, 58); } }
    cabe(n, 158, 104); g.fillText(n, 128, 138);
  } else if (tipo === 'bienvenida') {
    ini(768, 288); w = 4.4; h = 1.65; y = 2.5; const norte = pais === 'Estados Unidos' || pais === 'Canadá', br = pais === 'Brasil'; red(3, 3, 762, 282, 26); g.fillStyle = norte ? '#0b5a3a' : br ? '#1c5f86' : '#1d4e89'; g.fill(); red(13, 13, 742, 262, 19); g.strokeStyle = '#f2f0e4'; g.lineWidth = 6; g.stroke(); g.fillStyle = norte ? '#f2f0e4' : '#f3cf5b'; g.font = `bold 46px ${F}`; g.fillText(norte ? 'WELCOME TO' : br ? 'BEM-VINDO A' : 'BIENVENIDOS A', 384, 76); g.fillStyle = '#fbfaf4'; cabe(d.n, 680, 104); g.fillText(d.n, 384, 180);
  } else { // destino: hasta dos localidades con su distancia
    const l = d.l, W = 640, H = 84 * l.length + 44; ini(W, H); w = 3.6; h = w * H / W; y = 2.6; red(3, 3, W - 6, H - 6, 22); g.fillStyle = pais === 'Chile' || pais === 'Perú' ? '#0c5a34' : '#0b6b3a'; g.fill(); red(12, 12, W - 24, H - 24, 16); g.strokeStyle = '#f2f4ee'; g.lineWidth = 5; g.stroke(); g.fillStyle = '#f5f7f1';
    l.forEach(([t, k], i) => { const yy = 64 + i * 84; cabe(t, 420, 58); g.textAlign = 'left'; g.fillText(t, 34, yy); g.textAlign = 'right'; g.font = `bold 58px ${F}`; g.fillText(String(k), W - 34, yy); });
  }
  const r = { mat: new THREE.MeshStandardMaterial({ map: texDe(c), alphaTest: 0.5, roughness: 0.55, emissive: 0xffffff, emissiveIntensity: 0 }), w, h, y }; r.mat.emissiveMap = r.mat.map;
  if (texS.size > 70) { const [k, v] = texS.entries().next().value; v.mat.map.dispose(); v.mat.dispose(); texS.delete(k); } texS.set(id, r); return r;
}
const plano = new THREE.PlaneGeometry(1, 1), dorsoG = new THREE.PlaneGeometry(1, 1).rotateY(Math.PI), dorsoM = new THREE.MeshStandardMaterial({ color: 0x8d9396, roughness: 0.6, metalness: 0.4 }), pieG = new THREE.CylinderGeometry(0.04, 0.04, 1, 6).translate(0, 0.5, 0);
export class Senales {
  constructor(scene) { this.g = new THREE.Group(); scene.add(this.g); this.nueve = 0; }
  vaciar() { this.g.clear(); }
  poner(tipo, d, pais, x, y, z, rot) {
    const r = dibujar(tipo, d, pais), g = new THREE.Group(), al = r.y - r.h / 2, a = new THREE.Mesh(plano, r.mat), b = new THREE.Mesh(tipo === 'vel' && r.w === r.h || tipo === 'curva' ? discoG : dorsoG, dorsoM); // atrás, chapa gris
    a.scale.set(r.w, r.h, 1); a.position.set(0, al + r.h / 2, 0.06); b.scale.set(r.w * 0.99, r.h * 0.99, 1); b.position.set(0, al + r.h / 2, 0.045); if (tipo === 'curva') { b.scale.set(r.w * 0.95, r.h * 0.95, 1); } a.castShadow = true; a.receiveShadow = true;
    for (const u of r.w > 2 ? [-1.1, 1.1] : [0]) { const p = new THREE.Mesh(pieG, dorsoM); p.scale.y = al + r.h * 0.8 + 0.5; p.position.set(u, -0.5, 0); p.castShadow = true; g.add(p); }
    g.add(a, b); g.position.set(x, y, z); g.rotation.y = rot; this.g.add(g); return g;
  }
  noche(n) { if (Math.abs(n - this.nueve) < 0.01) return; this.nueve = n; for (const r of texS.values()) r.mat.emissiveIntensity = 0.16 * n; } // reflectivo
}
const discoG = new THREE.CircleGeometry(0.5, 4).rotateY(Math.PI);

/* ---------- camión con acoplado: cabina del camión de reparto, estirada, y semirremolque ---------- */
let furgon = null;
function recortar(o) { // saca el armazón del furgón, que en el modelo viene unido al chasis
  const g = o.geometry.clone(), p = g.attributes.position, I = g.index.array, k = []; for (let i = 0; i < I.length; i += 3) { let z = 0, y = 0; for (let j = 0; j < 3; j++) { z = Math.max(z, p.getZ(I[i + j])); y = Math.max(y, p.getY(I[i + j])); } if (z > -0.9 && y > 0.82 || z > 2.5) continue; k.push(I[i], I[i + 1], I[i + 2]); } g.setIndex(k); return g;
}
const COLS = [0xe6e4dc, 0xd9d6cc, 0xb9c0c4, 0x9a3b2c, 0x2f5a86, 0xd9b04a];
function acoplado(color) {
  if (!furgon) {
    const [c, g] = lienzo(1024, 256); g.fillStyle = '#fff'; g.fillRect(0, 0, 1024, 256); for (let i = 0; i < 64; i++) { g.fillStyle = 'rgba(0,0,0,0.16)'; g.fillRect(i * 16, 0, 2, 256); g.fillStyle = 'rgba(0,0,0,0.05)'; g.fillRect(i * 16 + 2, 0, 5, 256); }
    const s = g.createLinearGradient(0, 0, 0, 256); s.addColorStop(0, 'rgba(60,50,40,0.12)'); s.addColorStop(0.6, 'rgba(60,50,40,0)'); s.addColorStop(1, 'rgba(60,45,30,0.45)'); g.fillStyle = s; g.fillRect(0, 0, 1024, 256);
    const L = 12.4, z0 = -1.2, zc = z0 + L / 2, gris = 0x2b2e31, ru = [], ej = [L + z0 - 4.6, L + z0 - 3.3, L + z0 - 2].map(z => z);
    for (const z of ej) for (const l of [1, -1]) { const q = new THREE.CylinderGeometry(0.5, 0.5, 0.52, 16); q.rotateZ(Math.PI / 2); q.translate(l * 0.95, 0.5, z); ru.push(tenir(q, 0x141517)); const d = new THREE.CylinderGeometry(0.26, 0.26, 0.56, 12); d.rotateZ(Math.PI / 2); d.translate(l * 0.95, 0.5, z); ru.push(tenir(d, 0x8d9296)); }
    const cm = mergeGeometries([caja(0.2, 0.32, L - 0.4, 0.45, 1.0, zc, gris), caja(0.2, 0.32, L - 0.4, -0.45, 1.0, zc, gris), caja(0.12, 0.95, 0.12, 0.7, 0.55, 2.4, gris), caja(0.12, 0.95, 0.12, -0.7, 0.55, 2.4, gris), caja(0.06, 0.06, 5, 1.15, 0.65, 4.6, 0x9a9ea0), caja(0.06, 0.06, 5, -1.15, 0.65, 4.6, 0x9a9ea0), caja(2.3, 0.1, 0.1, 0, 0.55, L + z0 - 0.15, 0xb0b3b5), caja(2.5, 0.12, 0.05, 0, 1.2, L + z0 + 0.03, 0xc8ccce), ...[-1, 1].flatMap(l => [caja(0.34, 0.16, 0.05, l * 1.0, 0.95, L + z0 + 0.03, 0xff0000), caja(0.05, 2.5, 0.04, l * 0.35, 2.55, L + z0 + 0.03, 0x70757a), caja(0.06, 0.1, 0.05, l * 1.2, 3.85, L + z0 + 0.03, 0xff0000)]), ...ru].map(q => q.index ? q.toNonIndexed() : q));
    const mm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }); mm.customProgramCacheKey = () => 'acoplado'; mm.onBeforeCompile = sh => { sh.uniforms.uNoc = NOC; sh.fragmentShader = 'uniform float uNoc;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += vec3(1.0, 0.04, 0.02) * step(0.9, vColor.r) * (1.0 - step(0.1, vColor.g)) * (0.12 + 1.6 * uNoc);'); };
    furgon = { caja: new THREE.BoxGeometry(2.55, 2.75, L).translate(0, 2.55, zc), chasis: cm, mm, tex: texDe(c), mats: {} };
  }
  const m = furgon.mats[color] || (furgon.mats[color] = new THREE.MeshStandardMaterial({ map: furgon.tex, color, roughness: 0.6, metalness: 0.1 })), g = new THREE.Group(); for (const [a, b] of [[furgon.caja, m], [furgon.chasis, furgon.mm]]) { const o = new THREE.Mesh(a, b); o.castShadow = o.receiveShadow = true; g.add(o); } return g;
}
let cab = null;
export function camionLargo(m, sombra) { // m: camión de reparto ya pintado
  const c = m.getObjectByName('Body'), fuera = []; c.traverse(o => { if (!o.isMesh) return; const n = o.material.name; if (n === 'Caja' || /^TailLight/.test(n)) fuera.push(o); else if (n === 'Chasis') { cab = cab || recortar(o); o.geometry = cab; } }); for (const o of fuera) o.removeFromParent();
  c.scale.set(1.14, 1.3, 1.22); m.traverse(o => { if (/^Wheel_/.test(o.name)) { o.position.set(o.position.x * 1.1, o.position.y * 1.3, o.position.z * 1.22); o.scale.setScalar(1.3); } });
  const pint = []; c.traverse(o => { if (o.isMesh && o.material.name === 'Paint') pint.push(o.material); }); const d = new THREE.Mesh(deflector, pint[0]); d.castShadow = true; m.add(d);
  const a = acoplado(COLS[Math.floor(Math.random() * COLS.length)]); a.position.z = 1.55; m.add(a); m.userData.acoplado = a; m.userData.largo = 15; sombra(m, 2.9, 7.4); sombra(a, 2.9, 13, 5); return m;
}
const deflector = (() => { const s = new THREE.Shape(); s.moveTo(1.35, 2.7); s.lineTo(2.35, 2.75); s.lineTo(1.35, 3.75); const g = new THREE.ExtrudeGeometry(s, { depth: 2, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.08, bevelSegments: 2 }); g.translate(0, 0, -1); g.rotateY(Math.PI / 2); return g; })(); // la x del perfil queda hacia adelante (-z)

/* ---------- luces del tráfico: faros y traseras que se ven de noche ---------- */
const faroG = new THREE.CircleGeometry(0.13, 12).rotateY(Math.PI), rojoG = new THREE.PlaneGeometry(0.26, 0.13), faroM = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 4.6, 3.7) }), rojoM = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 0.04, 0.02) });
faroM.visible = rojoM.visible = false;
export function luces(m) { // m mira a -z, sin girar todavía
  const b = new THREE.Box3(), q = new THREE.Box3(), ac = m.userData.acoplado; m.updateMatrixWorld(true); m.traverse(o => { if (o.isMesh && !o.material.transparent && !(ac && o.parent === ac)) b.union(q.setFromObject(o)); });
  const an = Math.min(0.95, (b.max.x - b.min.x) / 2 * 0.7), y = b.max.y > 2 ? 0.85 : 0.68, pon = (g, ma, x, z) => { const o = new THREE.Mesh(g, ma); o.position.set(x, y, z); m.add(o); };
  for (const l of [-1, 1]) { pon(faroG, faroM, l * an, b.min.z - 0.02); if (!ac) pon(rojoG, rojoM, l * an, b.max.z + 0.02); } return m;
}
export const nocheTrafico = n => { faroM.visible = rojoM.visible = n > 0.4; };

/* ---------- gente: caminan por la vereda. La posición de cada persona sale del tiempo y de su recorrido, y la caminata de matrices de huesos ya calculadas (tools/personas) ---------- */
const CUADROS = 36, HUESOS = 16, CICLO = 1.2, PASO = 1.41; // segundos por ciclo y m/s: con esta velocidad los pies no patinan
export class Gente {
  constructor(scene, movil) { this.scene = scene; this.max = movil ? 36 : 170; this.R = movil ? 80 : 150; this.cap = movil ? 8 : 24; this.t = 0; this.v = []; this.mallas = []; this.n = 0; }
  async cargar(loader, dir) {
    const [gl, b] = await Promise.all([loader.loadAsync(dir + 'gente.glb'), fetch(dir + 'gente_huesos.bin').then(r => { if (!r.ok) throw new Error('gente_huesos ' + r.status); return r.arrayBuffer(); })]), N = 18;
    const tex = new THREE.DataTexture(new Uint16Array(b), HUESOS * 3, CUADROS * N, THREE.RGBAFormat, THREE.HalfFloatType); tex.needsUpdate = true;
    const piel = (sh, k, sombra) => { sh.uniforms.uHue = { value: tex }; sh.vertexShader = `uniform highp sampler2D uHue; attribute vec4 skinIndex; attribute vec4 skinWeight; attribute float iFase;
mat4 huesoG() { int f = ${k * CUADROS} + int(mod(floor(iFase * ${CUADROS}.0), ${CUADROS}.0)); mat3x4 m = mat3x4(0.0); for (int q = 0; q < 4; q++) { float w = skinWeight[q]; int c = int(skinIndex[q] + 0.5) * 3; m += w * mat3x4(texelFetch(uHue, ivec2(c, f), 0), texelFetch(uHue, ivec2(c + 1, f), 0), texelFetch(uHue, ivec2(c + 2, f), 0)); } return mat4(vec4(m[0].x, m[1].x, m[2].x, 0.0), vec4(m[0].y, m[1].y, m[2].y, 0.0), vec4(m[0].z, m[1].z, m[2].z, 0.0), vec4(m[0].w, m[1].w, m[2].w, 1.0)); }
` + sh.vertexShader.replace('#include <beginnormal_vertex>', sombra ? '#include <beginnormal_vertex>' : 'mat4 mG = huesoG();\n#include <beginnormal_vertex>\n objectNormal = normalize(mat3(mG) * objectNormal);').replace('#include <begin_vertex>', `#include <begin_vertex>\n transformed = (${sombra ? 'huesoG()' : 'mG'} * vec4(transformed, 1.0)).xyz;`); };
    for (let k = 0; k < N; k++) {
      const o = gl.scene.getObjectByName('persona' + k), g = o.geometry, mat = o.material.clone(), prof = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); g.setAttribute('iFase', new THREE.InstancedBufferAttribute(new Float32Array(this.cap), 1).setUsage(THREE.DynamicDrawUsage));
      mat.onBeforeCompile = sh => piel(sh, k); mat.customProgramCacheKey = () => 'gente' + k; prof.onBeforeCompile = sh => piel(sh, k, 1); prof.customProgramCacheKey = () => 'genteS' + k;
      const m = new THREE.InstancedMesh(g, mat, this.cap); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.customDepthMaterial = prof; m.count = 0; m.visible = false; m.frustumCulled = false; m.castShadow = m.receiveShadow = true; this.scene.add(m); this.mallas.push(m);
    }
  }
  /* recorridos: { x, z, k, n, cerrado, p: [x, y, z, ...] cada 2 m, largo }. Se conservan los que ya estaban, para que nadie salte de lugar */
  poner(rec) { this.v = rec; }
  andar(dt, px, pz, autos, cuanta) {
    if (!this.mallas.length) return; this.t += dt; const n = this.mallas.map(() => 0), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), E = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0); let tot = 0; this.lista = [];
    for (const r of this.v) {
      if (Math.hypot(r.x - px, r.z - pz) > this.R + 80) continue; const c = Math.ceil(r.n * cuanta);
      for (let i = 0; i < c && tot < this.max; i++) {
        const h = q => { const s = Math.sin((r.k % 9973) * 12.9898 + i * 78.233 + q * 37.719) * 43758.5453; return s - Math.floor(s); }, tipo = Math.floor(h(1) * 18), L = r.largo, vel = PASO * (0.88 + 0.24 * h(2)), alto = 0.94 + 0.12 * h(3); if (n[tipo] >= this.cap) continue;
        let s = h(4) * 2 * L + this.t * vel, dir = h(5) < 0.5 ? 1 : -1; if (r.cerrado) s = ((s * dir) % L + L) % L; else { s %= 2 * L; if (s > L) { s = 2 * L - s; dir = -1; } else dir = 1; }
        const q = Math.min(r.p.length / 3 - 2, Math.floor(s / r.paso)), f = s / r.paso - q, a = q * 3, p = r.p, tx = p[a + 3] - p[a], tz = p[a + 5] - p[a + 2], l = Math.hypot(tx, tz) || 1, lado = (h(6) - 0.5) * 0.9 + 0.25 * dir; let x = p[a] + tx * f - tz / l * lado, z = p[a + 2] + tz * f + tx / l * lado; const y = p[a + 1] + (p[a + 4] - p[a + 1]) * f; if (Math.hypot(x - px, z - pz) > this.R) continue;
        const id = r.k * 64 + i; let e = this.corre.get(id), giro = Math.atan2(-tx * dir, -tz * dir), ap = 0; // se aparta de los autos que se le vienen encima
        for (const o of autos) { const ex = x + (e ? e.x : 0) - o.x, ez = z + (e ? e.z : 0) - o.z, ad = ex * o.tx + ez * o.tz, la = -ex * o.tz + ez * o.tx; if (ad > -o.atras - 1 && ad < o.frente + 1.5 + Math.abs(o.v) * 0.9 && Math.abs(la) < 2.1) { if (!e) this.corre.set(id, e = { x: 0, z: 0 }); const g = la >= 0 ? 1 : -1, d = (Math.abs(o.v) > 0.5 ? 5.5 : 2.5) * dt, falta = 2.1 - Math.abs(la), m = Math.abs(ad) < o.frente + 0.6 ? falta : Math.min(d, falta); e.x -= o.tz * g * m; e.z += o.tx * g * m; ap = 1; } }
        if (e) { x += e.x; z += e.z; if (!ap) { const l2 = Math.hypot(e.x, e.z), k2 = Math.max(0, 1 - 0.9 * dt / Math.max(0.01, l2)); e.x *= k2; e.z *= k2; if (l2 < 0.02) this.corre.delete(id); } }
        const m = this.mallas[tipo]; m.setMatrixAt(n[tipo], M.compose(P.set(x, y, z), Q.setFromAxisAngle(Y, giro), E.setScalar(alto))); m.geometry.attributes.iFase.array[n[tipo]++] = (this.t * vel / PASO / alto / CICLO + h(7)) % 1; tot++; this.lista.push([x, z]);
      }
    }
    this.n = tot; this.mallas.forEach((m, k) => { m.count = n[k]; m.visible = n[k] > 0; if (n[k]) m.instanceMatrix.needsUpdate = m.geometry.attributes.iFase.needsUpdate = true; });
  }
  corre = new Map();
}
