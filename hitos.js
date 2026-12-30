/* Lugares reconocibles del camino. Cada uno se apoya en el punto de ruta más cercano (lado y distancia aproximados, no topográficos).
   armar(h) devuelve un grupo con origen en el centro del lugar, +X hacia afuera de la ruta y +Z a lo largo. */
import * as THREE from 'three';
import * as REAL from './real.js';

const M = {}, mat = (n, color, rough = 0.85, ex = {}) => M[n] || (M[n] = REAL.ensuciar(Object.assign(new THREE.MeshStandardMaterial({ color, roughness: rough, ...ex }), { name: n })));
const hash = (a, b = 0) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
const sua = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
function ruido(x, y) { const i = Math.floor(x), j = Math.floor(y), u = sua(0, 1, x - i), v = sua(0, 1, y - j); return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v; }
const rocaT = REAL.textura('roca_color.jpg', true);
/* piedra: textura proyectada en los tres ejes (tam metros por repetición). extra: GLSL que puede cambiar 'c' usando vP (posición local) y t (textura) */
function piedra(n, color, tam, extra = '', ex = {}) {
  if (M[n]) return M[n]; const m = M[n] = new THREE.MeshStandardMaterial({ color, roughness: 0.94, ...ex });
  m.onBeforeCompile = sh => { sh.uniforms.uRo = { value: rocaT }; sh.vertexShader = 'varying vec3 vP, vNo;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vP = position + vec3(modelMatrix[3].x - floor(modelMatrix[3].x / 512.0) * 512.0, 0.0, 0.0); vNo = normal;');
    sh.fragmentShader = 'uniform sampler2D uRo; varying vec3 vP, vNo;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
  { vec3 b = pow(abs(normalize(vNo)), vec3(4.0)); b /= b.x + b.y + b.z; vec3 q = vP / ${tam.toFixed(1)}; vec3 t = texture2D(uRo, q.zy).rgb * b.x + texture2D(uRo, q.xz).rgb * b.y + texture2D(uRo, q.xy).rgb * b.z; vec3 g = texture2D(uRo, q.zy * 0.13).rgb * b.x + texture2D(uRo, q.xz * 0.13).rgb * b.y + texture2D(uRo, q.xy * 0.13).rgb * b.z;
    float d = clamp(dot(t, vec3(0.33)) * 1.5 + dot(g, vec3(0.33)) * 1.1, 0.25, 1.5); vec3 c = diffuseColor.rgb * d; ${extra} diffuseColor.rgb = c; }`); };
  m.customProgramCacheKey = () => 'piedra' + n; return m;
}
const nuevo = () => { const g = new THREE.Group(); g.pon = (geo, m, x = 0, y = 0, z = 0, ry = 0) => { const q = new THREE.Mesh(geo, m); q.position.set(x, y, z); q.rotation.y = ry; q.castShadow = q.receiveShadow = true; g.add(q); return q; }; g.caja = (w, h, d, m, x, y, z, ry) => g.pon(new THREE.BoxGeometry(w, h, d), m, x, y + h / 2, z, ry); return g; };
/* tronco de pirámide: base w×d, tope w2×d2 */
function tronco(w, d, h, w2, d2 = w2) { const g = new THREE.BoxGeometry(w, h, d).toNonIndexed(), p = g.attributes.position; for (let i = 0; i < p.count; i++) { if (p.getY(i) > 0) { p.setX(i, Math.sign(p.getX(i)) * w2 / 2); p.setZ(i, Math.sign(p.getZ(i)) * d2 / 2); } p.setY(i, p.getY(i) + h / 2); } g.computeVertexNormals(); return g; }
function letrero(txt, w, h, fondo, tinta) { const c = document.createElement('canvas'); c.width = 1024; c.height = Math.round(1024 * h / w); const g = c.getContext('2d'); g.fillStyle = fondo; g.fillRect(0, 0, c.width, c.height); g.strokeStyle = tinta; g.lineWidth = 14; g.strokeRect(22, 22, c.width - 44, c.height - 44); g.fillStyle = tinta; g.textAlign = 'center'; g.textBaseline = 'middle'; txt.forEach(([t, s], i) => { g.font = `700 ${s}px system-ui,sans-serif`; g.fillText(t, 512, c.height * (i + 1) / (txt.length + 1), 940); }); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return new THREE.MeshStandardMaterial({ map: t, roughness: 0.7 }); }
/* mesa de roca: talud abajo, pared vertical estriada arriba */
function mesa(r, h, semilla, m) {
  const n = 220, filas = [[1.75, -0.25], [1.42, 0.06], [1.17, 0.22], [1.03, 0.36], [1, 0.42], [0.97, 0.62], [0.95, 0.64], [0.93, 0.9], [0.9, 0.98], [0.82, 1], [0, 1.005]], P = [], I = [];
  filas.forEach(([k, y], f) => { for (let i = 0; i <= n; i++) { const a = (i % n) / n * Math.PI * 2, cx = Math.cos(a), cz = Math.sin(a), forma = 0.72 + 0.5 * ruido(cx * 1.4 + semilla, cz * 1.4 + semilla * 2), est = f > 2 && f < 10 ? 0.2 * (ruido(a * 7 + semilla, f * 0.15) - 0.5) + 0.11 * (ruido(a * 21 + semilla, 3) - 0.5) : 0.12 * (ruido(cx * 4 + f, cz * 4) - 0.5); const q = r * k * (forma + (k ? est : 0)); P.push(cx * q, y * h + (f < 3 ? 6 * (ruido(cx * 5, cz * 5 + f) - 0.5) : f > 8 ? 5 * ruido(cx * 3 + f, cz * 3) : 0), cz * q * 0.8); } });
  for (let f = 0; f < filas.length - 1; f++) for (let i = 0; i < n; i++) { const a = f * (n + 1) + i, b = a + n + 1; I.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
}
const estratos = () => piedra('estratos', 0xffffff, 34, 'float e = vP.y + 10.0 * (g.r - 0.3) + 5.0 * (t.g - 0.3); float k = 0.5 + 0.28 * sin(e * 0.16) + 0.22 * sin(e * 0.41 + 1.0); c = mix(vec3(0.33, 0.1, 0.045), vec3(0.56, 0.21, 0.095), k) * (0.45 + 0.75 * d);');

function glaciar() {
  const g = nuevo(), nx = 300, nf = 9, nz = 60, W = 1500, D = 1100, P = [], C = [], I = [];
  for (let j = 0; j <= nf + nz; j++) for (let i = 0; i <= nx; i++) { // primero la pared del frente (nf filas), después el lomo
    const z0 = (i / nx - 0.5) * W, q = Math.min(1, j / nf), f = Math.max(0, (j - nf) / nz), z = z0 + (j ? 3.2 * (ruido(z0 * 0.4, j * 1.7) - 0.5) : 0), torre = Math.floor(z0 / 13 + 1.2 * ruido(z0 * 0.03, 9)), corte = 9 * hash(torre, 4) + 5 * ruido(z0 * 0.16, 2);
    const alto = 34 + 12 * hash(torre, 7) + 9 * ruido(z0 * 0.21, 3) + 14 * ruido(z0 * 0.006, 5), x = 45 * ruido(z0 * 0.012, 1) + corte + 70 * (z0 / W * 2) ** 2 + q * q * 7 + 5 * (ruido(z0 * 0.22, q * 5 + 3) - 0.5) + f * D, agujas = f ? 24 * Math.abs(ruido(z0 * 0.09, x * 0.045) - 0.5) + 8 * ruido(z0 * 0.24, x * 0.11) : 0;
    P.push(x, f ? alto + agujas + f * 95 - 6 : -8 + q * (alto + 8), z);
    const grieta = sua(0.35, 0.05, Math.abs(ruido(z0 * 0.13, q * 1.3 + x * 0.02) - 0.5) * 4), k = Math.max(0.08, Math.min(1, 0.45 + 0.55 * ruido(z0 * 0.3, q * 4 + x * 0.05) - 0.5 * grieta + (f ? 0.15 : 0) - (q < 0.15 ? 0.25 : 0))); C.push(0.13 + 0.5 * k, 0.36 + 0.34 * k, 0.55 + 0.21 * k);
  }
  for (let j = 0; j < nf + nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + nx + 1; I.push(a, a + 1, b, a + 1, b + 1, b); }
  let q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); q.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); q.setIndex(I); q = q.toNonIndexed(); q.computeVertexNormals();
  const hielo = M.hielo || (M.hielo = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, side: THREE.DoubleSide })); g.pon(q, hielo);
  const b = new THREE.MeshStandardMaterial({ color: 0x8fb9cc, roughness: 0.35 }); for (let k = 0; k < 34; k++) { const r = 1.5 + 6 * hash(k, 3) ** 2, t = g.pon(new THREE.IcosahedronGeometry(r, 0), b, -25 - 220 * hash(k, 1), -r * 0.35, (hash(k, 2) - 0.5) * 800, k); t.scale.set(1.4, 0.7, 1); }
  return g;
}
function obelisco() { const g = nuevo(), p = mat('Piedra', 0xe9e4d8), o = mat('Dark', 0x23262a); g.pon(new THREE.CylinderGeometry(17, 17.5, 0.8, 48), mat('Losa', 0xa9a49a), 0, 0.1); g.caja(11, 1.6, 11, p, 0, 0, 0); g.pon(tronco(6.8, 6.8, 63, 3.6), p, 0, 1.5); g.pon(tronco(3.6, 3.6, 3.6, 0.35), p, 0, 64.5); for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2; g.caja(1.3, 3, 0.4, o, Math.sin(a) * 3.36, 1.6, Math.cos(a) * 3.36, a); g.caja(0.6, 1, 0.3, o, Math.sin(a) * 1.86, 60, Math.cos(a) * 1.86, a); } return g; }
function mano() {
  const g = nuevo(), m = mat('Hormigon', 0xb59c80, 0.95), falange = (x, y, z, r, l, rx, rz) => { const q = g.pon(new THREE.CapsuleGeometry(r, l, 8, 18), m, 0, 0, 0); q.rotation.set(rz, 0, rx); q.position.set(x, y, z); return q; };
  const palma = g.pon(new THREE.SphereGeometry(1, 32, 24), m, 0, 1.6, 0); palma.scale.set(1.15, 3.6, 3);
  for (const [z, inc, l, r] of [[-2.15, -0.16, 3.2, 0.62], [-0.75, -0.05, 4.1, 0.68], [0.75, 0.05, 3.8, 0.66], [2.1, 0.17, 2.7, 0.56]]) { const s = Math.sin(inc), c = Math.cos(inc), y0 = 4; falange(0, y0 + c * l * 0.3, z + s * l * 0.3, r, l * 0.55, 0, inc); falange(-0.12, y0 + c * l * 0.82, z + s * l * 0.82, r * 0.88, l * 0.45, 0.1, inc); }
  falange(-0.1, 2.5, -3.5, 0.7, 1.9, 0, -0.75); falange(-0.25, 3.9, -4.75, 0.6, 1.2, 0.1, -0.5); g.rotation.y = 0.35; return g;
}
function salar() { const g = nuevo(), s = new THREE.MeshStandardMaterial({ color: 0xc9c8c4, roughness: 0.9 }); { const c = document.createElement('canvas'), N = 512, G = 7; c.width = c.height = N; const k = c.getContext('2d'), im = k.createImageData(N, N), pt = (i, j) => [(i + 0.2 + 0.6 * hash((i + G) % G, (j + G) % G)) / G, (j + 0.2 + 0.6 * hash((j + G) % G + 50, (i + G) % G)) / G]; // celdas de Voronoi que se repiten sin costura
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = x / N, v = y / N, a = Math.floor(u * G), b = Math.floor(v * G); let d1 = 9, d2 = 9; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const [q, w] = pt(a + i, b + j), d = Math.hypot(q - u, w - v) * G; if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; } const e = sua(0.02, 0.16, d2 - d1), z = 205 - 42 * (1 - e) + 8 * hash(x, y), o = (y * N + x) * 4; im.data[o] = z; im.data[o + 1] = z + 2; im.data[o + 2] = z + 5; im.data[o + 3] = 255; }
    k.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(48, 80); t.anisotropy = 16; const costra = new THREE.MeshStandardMaterial({ map: t, roughness: 0.75 }), geo = new THREE.PlaneGeometry(720, 1200).rotateX(-Math.PI / 2); for (const x of [349, -401]) g.pon(geo, costra, x, 0.1, 0).castShadow = false; }
  for (let i = 0; i < 6; i++) for (let j = 0; j < 14; j++) { const r = 1.7 + 0.8 * hash(i, j); g.pon(new THREE.ConeGeometry(r, r * 0.75, 14), s, i * 9 + 3 * hash(j, i), r * 0.33, (j - 7) * 9 + 3 * hash(i, j + 9)); } g.pon(new THREE.BoxGeometry(0.25, 3, 7), letrero([['SALAR DE UYUNI', 110], ['3.656 m s. n. m.', 62]], 7, 3, '#f4f1e8', '#1f6f7f'), -8, 2.6, 0); for (const z of [-3, 3]) g.caja(0.25, 2, 0.25, mat('Madera', 0x6b4a2f), -8, 0, z); return g; }
function machu() {
  const g = nuevo(), p = piedra('inca', 0xc9c2b2, 5), v = piedra('pasto', 0x7fa03c, 7);
  for (let k = 0; k < 9; k++) { const w = 62 - k * 4.5, y = 2.4 * k; g.caja(80 - k * 7, y + 1.35, w * 2, p, k * 3.5 + 29, 0, 0); g.pon(tronco(80 - k * 7, w * 2 - 0.8, 1.05, 73 - k * 7, w * 2 - 8), v, k * 3.5 + 29, y + 1.35, 0); } // muro de piedra y talud de pasto, nueve veces
  g.caja(64, 21.6, 58, p, 82, 0, 0); g.caja(63, 0.3, 57, v, 82, 21.6, 0);
  for (let k = 0; k < 15; k++) { const x = 58 + (k % 5) * 11.5, z = -20 + Math.floor(k / 5) * 19 + 3 * hash(k), w = 7, d = 9, h = 3.2; for (const s of [-1, 1]) { g.caja(0.8, h, d, p, x + s * w / 2, 21.8, z); g.caja(w, h, 0.8, p, x, 21.8, z + s * d / 2); const t = new THREE.BufferGeometry(); t.setAttribute('position', new THREE.Float32BufferAttribute([-w / 2, 0, 0.4, w / 2, 0, 0.4, 0, 3.4, 0.4, w / 2, 0, -0.4, -w / 2, 0, -0.4, 0, 3.4, -0.4, -w / 2, 0, -0.4, -w / 2, 0, 0.4, 0, 3.4, 0.4, -w / 2, 0, -0.4, 0, 3.4, 0.4, 0, 3.4, -0.4, w / 2, 0, 0.4, w / 2, 0, -0.4, 0, 3.4, -0.4, w / 2, 0, 0.4, 0, 3.4, -0.4, 0, 3.4, 0.4], 3)); t.computeVertexNormals(); g.pon(t, p, x, 21.8 + h, z + s * d / 2); } }
  const pico = (x, z, r, h, s) => { const n = 150, P = [], I = [], C = [], F = 54; for (let f = 0; f <= F; f++) for (let i = 0; i <= n; i++) { const a = (i % n) / n * 6.2832, t = f / F, q = r * (1 - t) ** 0.62 * (0.75 + 0.5 * ruido(Math.cos(a) * 2 + s, Math.sin(a) * 2 + t * 3)) + (t < 1 ? r * 0.13 * ruido(Math.cos(a) * 7 + s, Math.sin(a) * 7 + t * 9) + r * 0.05 * ruido(Math.cos(a) * 19, Math.sin(a) * 19 + t * 30) : 0); P.push(Math.cos(a) * q, h * t - 12, Math.sin(a) * q); const w = sua(0.42, 0.62, 0.6 * ruido(Math.cos(a) * 9 + s, t * 26) + 0.4 * ruido(Math.sin(a) * 21, t * 60 + s) - 0.06 * t); C.push(0.15 + 0.34 * w, 0.27 + 0.2 * w, 0.085 + 0.33 * w); } for (let f = 0; f < F; f++) for (let i = 0; i < n; i++) { const a = f * (n + 1) + i, b = a + n + 1; I.push(a, b, a + 1, a + 1, b, b + 1); } const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); o.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); o.setIndex(I); o.computeVertexNormals(); g.pon(o, piedra('pico', 0xffffff, 18, '', { vertexColors: true }), x, 0, z); };
  pico(260, 25, 150, 270, 1); pico(215, -120, 85, 120, 7); return g;
}
function mitad() { const g = nuevo(), p = piedra('andesita', 0xd9c8ae, 4), o = mat('Dark', 0x23262a); g.caja(44, 0.3, 44, mat('Losa', 0xa9a49a), 0, 0, 0); g.caja(18, 1.2, 18, p, 0, 0.3, 0); g.pon(tronco(13, 13, 22, 7.5), p, 0, 1.5); g.caja(9.4, 1.2, 9.4, p, 0, 23.5, 0); g.caja(6, 1.4, 6, p, 0, 24.7, 0); g.pon(new THREE.SphereGeometry(2.6, 32, 20), mat('Rim', 0xb9bcc0, 0.4, { metalness: 0.7 }), 0, 28.4); for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2; g.caja(2.6, 4.2, 0.6, o, Math.sin(a) * 6.25, 1.5, Math.cos(a) * 6.25, a); g.caja(1.4, 14, 0.3, p, Math.sin(a) * 5.15, 6, Math.cos(a) * 5.15, a); } g.caja(43, 0.08, 0.5, new THREE.MeshStandardMaterial({ color: 0xf0c419, roughness: 0.6 }), 0, 0.28, 0); return g; }
function sol() { const g = nuevo(), p = piedra('tezontle', 0x6b5440, 9), e = piedra('escalon', 0x9a836a, 5); let y = -3; for (const [w, w2, h] of [[222, 194, 19], [178, 156, 15], [140, 120, 14], [102, 84, 11], [66, 48, 10]]) { g.pon(tronco(w, w, h, w2), p, 0, y); y += h; } /* cinco cuerpos con su descanso */ g.caja(20, 2, 20, p, 0, y, 0); let x = -112, h = 0; for (let k = 0; k < 66; k++) { g.caja(3.4, 1.4, 13 - k * 0.07, e, x, h - 0.4, 0); h += 1; x += 1.43; } return g; }
function monumento() { const g = nuevo(), m = estratos(); for (const [x, z, r, h, s] of [[330, -260, 105, 215, 3], [470, 230, 95, 235, 11], [900, 10, 170, 220, 21], [-420, 620, 120, 200, 31], [160, 800, 60, 190, 41]]) g.pon(mesa(r, h, s, m), m, x, 0, z, s); return g; }
function polar() { const g = nuevo(), w = mat('Madera', 0x6b4a2f, 0.9); for (const z of [-2.4, 2.4]) g.caja(0.32, 4.4, 0.32, w, 0, 0, z); const q = g.pon(new THREE.BoxGeometry(0.22, 2.9, 5.6), [letrero([['ARCTIC CIRCLE', 118], ['LAT. 66° 33′ N', 74]], 5.6, 2.9, '#5b3b22', '#f4f1e8'), 0, 0, 0, 0, 0].map((x, i) => x || (i === 1 ? null : w)), 0, 2.9, 0); q.material[1] = q.material[0]; g.pon(tronco(2.4, 1.6, 0.9, 1.6, 1), mat('Piedra', 0xe9e4d8), 0.4, 0, 4.6); return g; }

export const HITOS = [ // sep: metros desde la ruta; plano: [radio llano, radio donde vuelve el relieve]; foco: altura a encuadrar; dist: desde dónde vale la foto
  { id: 'glaciar', name: 'Glaciar Perito Moreno', country: 'Argentina', lat: -50.47, lon: -73.03, sep: 430, plano: [400, 520], hondo: 9, agua: 1, foco: 30, armar: glaciar },
  { id: 'obelisco', name: 'Obelisco de Buenos Aires', country: 'Argentina', lat: -34.6037, lon: -58.3816, sep: 34, plano: [60, 130], foco: 34, armar: obelisco },
  { id: 'mano', name: 'Mano del Desierto', country: 'Chile', lat: -24.158, lon: -70.156, sep: 42, plano: [60, 160], foco: 5, armar: mano },
  { id: 'salar', name: 'Salar de Uyuni', country: 'Bolivia', lat: -20.3, lon: -67.0, sep: 26, plano: [2300, 3200], sal: 1, foco: 2, armar: salar },
  { id: 'machu', name: 'Machu Picchu', country: 'Perú', lat: -13.163, lon: -72.545, sep: 85, plano: [150, 330], foco: 45, armar: machu },
  { id: 'mitad', name: 'Mitad del Mundo', country: 'Ecuador', lat: 0, lon: -78.456, sep: 52, plano: [70, 170], foco: 15, armar: mitad },
  { id: 'sol', name: 'Pirámide del Sol', country: 'México', lat: 19.692, lon: -98.844, sep: 190, plano: [210, 360], foco: 28, armar: sol },
  { id: 'monumento', name: 'Monument Valley', country: 'Estados Unidos', lat: 37.0, lon: -110.1, sep: 60, plano: [1300, 2200], tierra: [0.34, 0.15, 0.075], foco: 80, armar: monumento },
  { id: 'golden', name: 'Golden Gate', country: 'Estados Unidos', lat: 37.82, lon: -122.478, sep: 0, puente: 26, plano: [430, 700], foco: 45, armar: null },
  { id: 'polar', name: 'Círculo Polar Ártico', country: 'Estados Unidos', lat: 66.563, lon: -150.8, sep: 11, plano: [30, 90], foco: 3, armar: polar }
];
/* puente colgante sobre la ruta real: pts = [{x, y, z, tx, tz}] cada 10 m, con el centro en el medio */
export function puente(pts, ancho) {
  const g = nuevo(), r = M.naranja || (M.naranja = new THREE.MeshStandardMaterial({ color: 0xb83a16, roughness: 0.6 })), n = pts.length, c = n >> 1, dT = Math.floor(n * 0.29), torres = [c - dT, c + dT], H = 95, W = ancho / 2 + 1.6;
  const lado = (k, s) => { const p = pts[Math.max(0, Math.min(n - 1, k))]; return [p.x - p.tz * W * s, p.y, p.z + p.tx * W * s]; };
  const barra = (a, b, e) => { const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), l = d.length(), q = g.pon(new THREE.BoxGeometry(e, l, e), r, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); q.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); };
  const alto = k => { const p = pts[k].y, [a, b] = torres; if (k < a) return p + (H - 3) * (k / a) ** 1.4 + 1; if (k > b) return p + (H - 3) * ((n - 1 - k) / (n - 1 - b)) ** 1.4 + 1; const t = (k - c) / dT; return p + 5 + (H - 8) * t * t; };
  for (const k of torres) { const p = pts[k], a = Math.atan2(p.tx, p.tz); for (const s of [-1, 1]) { const [x, y, z] = lado(k, s * 1.12); [[0, 34, 5.2], [34, 28, 4.5], [62, 21, 3.8], [83, 13, 3.2]].forEach(([y0, h, e]) => g.pon(new THREE.BoxGeometry(e * 0.72, h, e), r, x, y + y0 + h / 2 - 1, z, a)); g.pon(new THREE.BoxGeometry(5.4, 50, 7), mat('Losa', 0xa9a49a), x, y - 26, z, a); } for (const y of [-3, 30, 58, 79, 92]) g.pon(new THREE.BoxGeometry(W * 2.2, y < 0 ? 2.5 : 4.5, 2.4), r, p.x, p.y + y + 2, p.z, a); }
  for (const s of [-1, 1]) for (let k = 0; k < n - 1; k++) { const a = lado(k, s), b = lado(k + 1, s); barra([a[0], alto(k), a[2]], [b[0], alto(k + 1), b[2]], 0.75); barra([a[0], a[1] + 1.1, a[2]], [b[0], b[1] + 1.1, b[2]], 0.16); barra([a[0], a[1] - 0.9, a[2]], [b[0], b[1] - 0.9, b[2]], 1.5); barra([a[0], a[1] - 1, a[2]], [a[0], alto(k), a[2]], 0.16); }
  for (let k = 0; k < n - 1; k++) { const p = pts[k], q = pts[k + 1], l = Math.hypot(q.x - p.x, q.z - p.z); g.pon(new THREE.BoxGeometry(W * 2, 0.5, l + 0.6), r, (p.x + q.x) / 2, (p.y + q.y) / 2 - 0.62, (p.z + q.z) / 2, Math.atan2(q.x - p.x, q.z - p.z)); }
  return g;
}
