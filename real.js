/* Materiales y vegetación realistas. Texturas y árboles de Poly Haven (CC0), generados con tools/geo/texturas.py y tools/blender/arboles.py */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
const DIR = 'assets/real/', TL = new THREE.TextureLoader();
export const tiempo = { value: 0 }, MOJ = { value: 0 }, NIE = { value: 0 }; // reloj, suelo mojado y nieve caída (0 a 1), compartidos por los materiales
/* three reutiliza un shader si el código de onBeforeCompile es igual, aunque cambien sus parámetros: cada variante lleva su clave */
const clave = (m, k) => { m.customProgramCacheKey = () => k; };
let nFollaje = 0;

/* bruma con pérdida exponencial: nítido cerca, azulado lejos */
THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
  #ifdef FOG_EXP2
    float fogFactor = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
  #else
    float fogFactor = 1.0 - exp(-pow(vFogDepth / (fogFar * 0.8), 1.5));
  #endif
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogFactor);
#endif`;

export function textura(file, srgb, aniso = 8) {
  const t = TL.load(DIR + file); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t;
}
/* tira vertical de capas cuadradas -> textura en capas */
async function capas(file, srgb) {
  const img = await new THREE.ImageLoader().loadAsync(DIR + file), w = img.width, n = img.height / w, c = document.createElement('canvas'); c.width = w; c.height = img.height;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
  const t = new THREE.DataArrayTexture(new Uint8Array(g.getImageData(0, 0, w, img.height).data.buffer), w, w, n);
  t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
}

/* suelo: 5 capas (pasto, bosque, roca, grava, nieve) mezcladas por vértice y teñidas con el color del mapa */
export const CIU = { value: new THREE.Vector4(0, 0, 1, 0) }; // cuadrícula de la ciudad: origen y dirección
export function sueloReal(mat) {
  Promise.all([capas('suelo_color.jpg', true), capas('suelo_normal.jpg', false)]).then(([a, n]) => {
    mat.onBeforeCompile = sh => {
      sh.uniforms.uA = { value: a }; sh.uniforms.uN = { value: n }; sh.uniforms.uMoj = MOJ; sh.uniforms.uNie = NIE; conFarol(sh);
      sh.vertexShader = 'uniform float uMoj, uNie; attribute float urb; varying float vUrb; attribute vec4 peso; varying vec4 vPeso; varying vec3 vW; varying vec3 vWN;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vUrb = urb; vPeso = mix(peso, vec4(0.0, 0.0, 0.0, 1.0), uNie * 0.95 * smoothstep(0.55, 0.85, normal.y)); vW = position; vWN = normal; vColor.rgb = mix(vColor.rgb * (1.0 - 0.32 * uMoj), vec3(0.8, 0.84, 0.88), uNie * 0.9 * smoothstep(0.55, 0.85, normal.y));');
      sh.fragmentShader = `precision highp sampler2DArray; uniform sampler2DArray uA, uN; uniform float uMoj, uNie; ${FAROL} varying float vUrb; varying vec4 vPeso; varying vec3 vW; varying vec3 vWN; vec3 gN; float gR, gD;
void capa(float l, vec2 uv, float w, inout vec3 c, inout vec3 n, inout float t) {
  if (w < 0.02) return;
  vec2 dx = dFdx(uv), dy = dFdy(uv), u2 = mat2(0.8, 0.6, -0.6, 0.8) * uv * 0.23 + 0.37;
  vec3 a = textureGrad(uA, vec3(uv, l), dx, dy).rgb * 4.0, b = textureGrad(uA, vec3(u2, l), dx * 0.23, dy * 0.23).rgb * 4.0; // dos escalas: no se nota la repetición
  a = mix(a, a * b, 0.4); a = mix(vec3(dot(a, vec3(0.3, 0.6, 0.1))), a, 0.6); a = mix(vec3(1.0), a, l > 2.5 ? 0.6 : 0.85); float k = w * (0.25 + clamp(dot(a, vec3(0.33)), 0.0, 1.5));
  c += a * k; if (gD < 260.0) n += (textureGrad(uN, vec3(uv, l), dx, dy).rgb * 2.0 - 1.0) * k; t += k;
}
` + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
  { vec3 g0 = normalize(vWN), c = vec3(0.0), n = vec3(0.0); float t = 0.0001; vec4 p = clamp(vPeso, 0.0, 1.0); vec2 q = vW.xz; gD = length(vViewPosition);
    capa(0.0, q / 3.2, clamp(1.0 - p.x - p.y - p.z - p.w, 0.0, 1.0), c, n, t); capa(1.0, q / 3.6, p.x, c, n, t); capa(3.0, q / 2.1, p.z, c, n, t); capa(4.0, q / 5.0, p.w, c, n, t);
    vec3 an = abs(g0); an = an * an * an * an; an /= an.x + an.y + an.z; capa(2.0, q / 9.0, p.y * an.y, c, n, t); capa(2.0, vW.xy / 9.0, p.y * an.z, c, n, t); capa(2.0, vW.zy / 9.0, p.y * an.x, c, n, t);
    c /= t; n /= t; float lejos = smoothstep(60.0, 900.0, length(vViewPosition));
    float mac = texture(uA, vec3(q / 410.0, 3.0)).g * 4.0 * 0.5 + texture(uA, vec3(q.yx / 1370.0, 1.0)).g * 4.0 * 0.5;
    diffuseColor.rgb *= c * mix(1.0, mac, 0.45);
    gN = normalize(g0 + vec3(n.x, 0.0, -n.y) * mix(0.9, 0.25, lejos)); gR = mix(0.95, 0.55, p.w);
    float ur = smoothstep(0.05, 0.075, vUrb + (texture(uA, vec3(q / 37.0, 3.0)).g - 0.25) * 0.05) * smoothstep(0.93, 0.965, g0.y); // en laderas fuertes no hay calles
    if (ur > 0.01) { // ciudad: calles, sendas, veredas y patios. Mismas medidas que CIU, medioAncho y VER en game.js
      vec2 d = q - uCiu.xy, l = vec2(dot(d, uCiu.zw), dot(d, vec2(-uCiu.w, uCiu.z))), id = floor(l / 112.0 + 0.5), e = l - id * 112.0, a = abs(e), bl = floor(l / 112.0);
      vec2 mw = mix(mix(vec2(7.0), vec2(10.0), 1.0 - step(0.5, mod(id, 4.0))), vec2(13.0), 1.0 - step(0.5, abs(id))), s = a - mw; float m = min(s.x, s.y), fw = max(fwidth(l.x), fwidth(l.y)) + 0.001, det = 1.0 - smoothstep(0.15, 0.7, fw);
      vec3 gr = texture(uA, vec3(q / 2.3, 3.0)).rgb * 4.0, gr2 = texture(uA, vec3(q / 23.0, 1.0)).rgb * 4.0; float lu = dot(gr, vec3(0.333)), lu2 = dot(gr2, vec3(0.333));
      vec3 asf = vec3(0.058, 0.058, 0.062) * mix(1.0, lu, 0.35) * mix(1.0, lu2, 0.4), ver = vec3(0.27, 0.262, 0.245) * mix(1.0, lu, 0.2) * mix(1.0, lu2, 0.3), pat = mix(vec3(0.085, 0.09, 0.045), vec3(0.13, 0.125, 0.115), smoothstep(0.25, 0.6, vUrb) * uUrb.w) * mix(1.0, lu, 0.4) * mix(1.0, lu2, 0.4);
      vec2 jn = abs(fract(l / 1.2) - 0.5); ver *= 1.0 - 0.25 * det * smoothstep(0.47, 0.49, max(jn.x, jn.y));
      float enX = step(s.x, 0.0), enY = step(s.y, 0.0), cr = enX * enY; // enX: sobre una calle que corre a lo largo de y
      vec2 c1 = enX > 0.5 ? vec2(e.x, s.y) : vec2(e.y, s.x); float md = enX > 0.5 ? mw.x : mw.y; // c1.x: a través de la calle; c1.y: metros desde la esquina
      float an = step(9.0, md), pint = 0.0; if (cr < 0.5) {
        pint = step(1.2, c1.y) * step(c1.y, 4.2) * step(abs(c1.x), md - 0.6) * step(0.5, fract(c1.x / 1.1)); // senda peatonal
        pint = max(pint, step(5.2, c1.y) * step(c1.y, 5.7) * step(abs(c1.x), md - 0.6)); // línea de frenado
        float raya = an > 0.5 ? max(1.0 - step(0.08, abs(abs(c1.x) - 0.18)), (1.0 - step(0.07, abs(abs(c1.x) - md * 0.5))) * step(0.5, fract(l.x * enY / 6.0 + l.y * enX / 6.0))) : (1.0 - step(0.07, abs(c1.x))) * step(0.5, fract((l.x * enY + l.y * enX) / 6.0)); pint = max(pint, raya * step(7.0, c1.y)); }
      asf = mix(asf, vec3(0.5, 0.49, 0.45), pint * (1.0 - smoothstep(0.1, 0.55, fw)) * (0.55 + 0.4 * clamp(lu, 0.0, 1.0)));
      float plaza = 1.0 - step(0.5, mod(mod(bl.x * 7.0 + bl.y * 13.0, 19.0) + 19.0, 19.0)); vec2 pc = abs(l - (bl + 0.5) * 112.0); float cam = max(1.0 - smoothstep(1.6, 1.9, abs(pc.x - pc.y)), 1.0 - smoothstep(9.0, 9.4, length(pc)));
      vec3 cen = mix(pat, mix(vec3(0.085, 0.12, 0.04) * mix(1.0, lu, 0.6), vec3(0.3, 0.24, 0.17), cam), plaza);
      vec3 ciu = m < 0.0 ? asf : m < 4.0 ? mix(vec3(0.36, 0.355, 0.34), ver, smoothstep(0.22, 0.22 + fw, m)) : cen; ciu *= 1.0 - 0.35 * (1.0 - smoothstep(0.0, 0.5, -m)) * step(m, 0.0) * det; // mugre contra el cordón
      ciu = mix(ciu * (1.0 - 0.35 * uMoj), vec3(0.75, 0.79, 0.83), uNie * (m < 0.0 ? 0.55 : 0.9)); diffuseColor.rgb = mix(diffuseColor.rgb, ciu, ur); gN = normalize(mix(gN, g0, ur * 0.85)); gR = mix(gR, m < 0.0 ? 0.9 - 0.45 * uMoj : 0.88, ur);
    } }`)
        .replace('#include <emissivemap_fragment>', LUZ_PISO)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = gR;')
        .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(gN, 0.0)).xyz);');
    };
    mat.needsUpdate = true;
  }).catch(e => console.warn('Suelo sin texturas', e));
}

/* agua: tres trenes de olas que se desplazan; lejos se alisa para no titilar */
export function aguaReal(mat) {
  const n = textura('agua_normal.jpg', false);
  mat.onBeforeCompile = sh => {
    sh.uniforms.uO = { value: n }; sh.uniforms.uTime = tiempo;
    sh.vertexShader = 'varying vec3 vW;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vW = (modelMatrix * vec4(position, 1.0)).xyz;');
    sh.fragmentShader = 'uniform sampler2D uO; uniform float uTime; varying vec3 vW;\n' + sh.fragmentShader
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n float dA = length(vViewPosition); roughnessFactor = mix(0.07, 0.34, smoothstep(80.0, 3000.0, dA));')
      .replace('#include <normal_fragment_maps>', `vec2 q = vW.xz; float t = uTime;
  vec2 o = (texture2D(uO, q / 11.0 + t * vec2(0.035, 0.021)).xy - 0.5) * 0.9 + (texture2D(uO, q.yx / 37.0 - t * vec2(0.013, 0.019)).xy - 0.5) * 1.1 + (texture2D(uO, q / 143.0 + t * vec2(0.006, -0.004)).xy - 0.5) * 0.9;
  o *= mix(0.34, 0.1, smoothstep(60.0, 2500.0, dA)); normal = normalize((viewMatrix * vec4(normalize(vec3(o.x, 1.0, o.y)), 0.0)).xyz);`);
  };
}

export function techoReal() {
  const m = new THREE.MeshStandardMaterial({ map: textura('techo_color.jpg', true), normalMap: textura('techo_normal.jpg', false), roughness: 0.55, metalness: 0.35 });
  m.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
#ifdef USE_INSTANCING
  vMapUv = vNormalMapUv = vec2(position.x * length(instanceMatrix[0].xyz), position.z * length(instanceMatrix[2].xyz)) / 2.2;
#endif`); };
  return m;
}

/* fachadas: cada edificio saca de su posición el material, el ritmo de ventanas, la puerta y las cortinas. Todo se mide en metros, así nada se estira.
   Capas de muro_color.jpg: 0 tablas, 1 chapa, 2 revoque, 3 ladrillo */
export const URB = { value: new THREE.Vector4() }; // ciudad más cercana: centro, radio y qué tan grande es (0..1)
/* luz de los faroles sobre el piso. Mismas medidas que manzanas() en game.js */
const FAROL = `uniform vec4 uCiu; uniform vec4 uUrb; uniform float uNoc;
float enUrb(vec2 q) { return uUrb.z > 0.0 ? 1.0 - smoothstep(0.86, 0.92, length(q - uUrb.xy) / uUrb.z) : 0.0; }
vec3 farolLuz(vec2 q) { if (uNoc < 0.01 || uUrb.z <= 0.0) return vec3(0.0);
  vec2 d = q - uCiu.xy, l = vec2(dot(d, uCiu.zw), dot(d, vec2(-uCiu.w, uCiu.z))), id = floor(l / 112.0 + 0.5), a = abs(l - id * 112.0), t = mod(l, 28.0) - 14.0;
  vec2 mw = mix(mix(vec2(7.0), vec2(10.0), 1.0 - step(0.5, mod(id, 4.0))), vec2(13.0), 1.0 - step(0.5, abs(id))) - 1.1;
  float x = length(vec2(a.x - mw.x, t.y)), y = length(vec2(a.y - mw.y, t.x)); return vec3(1.0, 0.72, 0.42) * (exp(-x * x / 70.0) + exp(-y * y / 70.0) + 0.06) * enUrb(q) * uNoc * 2.6; }
`;
const conFarol = sh => { sh.uniforms.uCiu = CIU; sh.uniforms.uUrb = URB; sh.uniforms.uNoc = NOC; };
const LUZ_PISO = '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * farolLuz(vW.xz);';
export function farol(base) { const m = base.clone(); m.onBeforeCompile = sh => { sh.uniforms.uNoc = NOC; sh.fragmentShader = 'uniform float uNoc;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += vec3(1.0, 0.78, 0.5) * step(0.9, vColor.r) * uNoc * 3.0;'); }; clave(m, 'farol'); return m; }
/* franja entre la ruta y la calle de la ciudad: el mismo asfalto que dibuja sueloReal */
export function calzada() {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
  m.onBeforeCompile = sh => { sh.uniforms.uD = { value: desg }; sh.uniforms.uMoj = MOJ; sh.uniforms.uNie = NIE; conFarol(sh);
    sh.vertexShader = 'varying vec3 vW;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vW = position;');
    sh.fragmentShader = 'uniform sampler2D uD; uniform float uMoj, uNie; varying vec3 vW;\n' + FAROL + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
  { float g = texture2D(uD, vW.xz / 7.0).g, n = texture2D(uD, vW.xz / 2.3).b; diffuseColor.rgb = mix(vec3(0.058, 0.058, 0.062) * (0.6 + 0.45 * g + 0.35 * n) * (1.0 - 0.4 * uMoj), vec3(0.72, 0.77, 0.83), uNie * 0.55); }`).replace('#include <emissivemap_fragment>', LUZ_PISO); };
  clave(m, 'calzada'); return m;
}
export const REG = { value: new THREE.Vector2(0.25, 0.25) }; // región: parte de torres vidriadas y parte de edificios de ladrillo
export const NOC = { value: 0 }; // 0 de día, 1 de noche: prende ventanas
let muros = null;
export function fachada(mat) {
  muros = muros || Promise.all([capas('muro_color.jpg', true), capas('muro_normal.jpg', false)]);
  muros.then(([a, n]) => {
    clave(mat, 'fachada');
    mat.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, { uA: { value: a }, uN: { value: n }, uD: { value: desg }, uNoc: NOC, uMoj: MOJ, uReg: REG });
      sh.vertexShader = 'varying vec2 vF; varying vec3 vA; varying vec3 vTg; varying vec3 vUp; flat varying vec4 vS; flat varying float vTe;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
#ifdef USE_INSTANCING
  { vec3 es = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz)); bool lx = abs(normal.x) > 0.5; float ma = max(es.x, es.z);
    vec3 tg = lx ? vec3(0.0, 0.0, -sign(normal.x)) : vec3(sign(normal.z), 0.0, 0.0);
    vA = vec3(lx ? es.z : es.x, es.y, 0.5 + 0.07 * ma); vF = vec2(dot(position, tg) * vA.x, position.y * es.y); vTe = step(0.5, abs(normal.y));
    vec2 q = floor(instanceMatrix[3].xz * 2.0); vS = vec4(fract(sin(dot(q, vec2(12.9898, 78.233))) * 43758.5453), fract(sin(dot(q, vec2(39.346, 11.135))) * 24634.6345), (lx ? 2.0 : 0.0) + step(0.0, normal.x + normal.z), step(18.0, ma) * step(es.y - vA.z, 8.9));
    vTg = mat3(modelViewMatrix) * (mat3(instanceMatrix) * tg / vec3(1.0)); vUp = mat3(viewMatrix) * vec3(0.0, 1.0, 0.0); }
#endif`);
      sh.fragmentShader = `precision highp sampler2DArray; uniform sampler2DArray uA, uN; uniform sampler2D uD; uniform float uNoc, uMoj; uniform vec2 uReg; varying vec2 vF; varying vec3 vA; varying vec3 vTg; varying vec3 vUp; flat varying vec4 vS; flat varying float vTe;
vec3 gNo, gEm; float gRu, gMe;
float hs(vec2 p) { return fract(sin(dot(p + vS.xy * 91.7, vec2(127.1, 311.7))) * 43758.5453); }
float caja(vec2 p, vec2 a, vec2 b, vec2 w) { vec2 q = smoothstep(a - w, a + w, p) * (1.0 - smoothstep(b - w, b + w, p)); return q.x * q.y; } // rectángulo con borde suave
` + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
  { gEm = vec3(0.0); gNo = vec3(0.0, 0.0, 1.0); gMe = 0.0; gRu = 0.9; vec3 mancha = texture2D(uD, vF / 5.3 + vS.xy).rgb;
  if (vTe > 0.5) diffuseColor.rgb = vec3(0.13, 0.13, 0.135) * (0.7 + 0.6 * mancha.g);
  else {
    float alto = vA.y - vA.z, y = vF.y - vA.z, galpon = vS.w, torre = step(8.9, alto), r1 = vS.x, r2 = vS.y, r3 = fract(r1 * 17.3 + r2 * 5.1), r4 = fract(r1 * 31.7 + r2 * 9.7);
    float capa = galpon > 0.5 ? (r1 < 0.75 ? 1.0 : 2.0) : torre > 0.5 ? (r1 < 0.92 - uReg.y ? 2.0 : r1 < 0.92 ? 3.0 : 1.0) : 0.0, muroV = torre * step(26.0, alto) * step(fract(r1 * 7.7 + r2 * 3.3), uReg.x); if (muroV > 0.5) capa = 2.0; else capa = galpon + torre > 0.5 ? capa : (r1 < 0.42 ? 0.0 : r1 < 0.74 ? 1.0 : r1 < 0.92 ? 2.0 : 3.0);
    vec2 uv = vF / (capa == 1.0 ? 1.9 : capa == 3.0 ? 2.4 : 2.6) + vS.xy; vec3 t = texture(uA, vec3(uv, capa)).rgb * 4.0, base = diffuseColor.rgb;
    if (capa == 3.0) base = mix(base, vec3(0.27, 0.12, 0.08), 0.8);
    vec3 c = base * mix(vec3(1.0), t, capa == 2.0 ? 0.28 : capa == 3.0 ? 0.55 : 0.85); gNo = texture(uN, vec3(uv, capa)).rgb * 2.0 - 1.0; gRu = capa == 1.0 ? 0.5 : 0.88; gMe = capa == 1.0 ? 0.15 : 0.0;
    vec2 w = fwidth(vF) * 0.75 + 0.002; float lej = clamp(max(w.x, w.y) * 5.0, 0.0, 1.0); gNo = normalize(mix(gNo, vec3(0.0, 0.0, 1.0), lej));
    c *= mix(1.0, 0.72 + 0.5 * mancha.g, 0.35); c *= 1.0 - 0.42 * (1.0 - smoothstep(0.0, 1.3 + mancha.b, y)) * (0.5 + mancha.g); // salpicado cerca del piso
    vec3 blanco = vec3(0.62, 0.61, 0.57), marco = r3 < 0.6 ? blanco : r3 < 0.85 ? vec3(0.045) : vec3(0.16, 0.075, 0.035);
    if (capa < 1.5 && torre + galpon < 0.5) c = mix(c, blanco * (0.7 + 0.5 * mancha.g), smoothstep(vA.x * 0.5 - 0.13 - w.x, vA.x * 0.5 - 0.13 + w.x, abs(vF.x))); // esquineros
    // grilla de ventanas
    float pisos = max(1.0, floor(alto / 2.9 + 0.25)), fh = alto / pisos, cols = max(1.0, floor(vA.x / (galpon > 0.5 ? 5.0 : 2.5 + 1.5 * r2) + 0.25)), cw = vA.x / cols;
    vec2 id = vec2(floor((vF.x + vA.x * 0.5) / cw), floor(y / fh)), p = vec2(vF.x + vA.x * 0.5 - (id.x + 0.5) * cw, y - id.y * fh); vec2 idf = id + vS.z * vec2(37.0, 0.0);
    float col0 = floor(cols * (0.25 + 0.5 * r4)), frente = floor(r2 * 3.99), esP = step(abs(id.x - col0), 0.1) * step(abs(vS.z - frente), 0.1);
    vec3 vd = normalize(-vViewPosition), tg = normalize(vTg), up = normalize(vUp); float dz = max(0.3, abs(dot(vd, normalize(vNormal)))); vec2 par = vec2(dot(vd, tg), dot(vd, up)) / dz; // hacia dónde se corre lo que está más adentro
    float local_ = torre * step(id.y, 0.5) * step(r4, 0.55), an = muroV > 0.5 ? cw * 0.47 : min(cw * 0.36, local_ > 0.5 ? 1.5 : galpon > 0.5 ? 0.95 : 0.42 + 0.42 * r3), y0 = muroV > 0.5 ? 0.28 : local_ > 0.5 ? 0.45 : galpon > 0.5 ? fh * 0.6 : 0.95, y1 = muroV > 0.5 ? fh - 0.22 : min(fh - 0.35, local_ > 0.5 ? 2.55 : galpon > 0.5 ? fh * 0.6 + 0.8 : 1.95 + 0.35 * r4);
    float hay = step(-0.1, id.y) * step(galpon > 0.5 ? 0.45 : torre > 0.5 ? 0.04 : 0.2, hs(idf)); float pu = esP * step(id.y, 0.5);
    if (pu > 0.5) {
      float mw = galpon > 0.5 ? min(1.7, cw * 0.42) : 0.47, mh = galpon > 0.5 ? min(3.1, alto * 0.75) : 2.08; float m1 = caja(p, vec2(-mw - 0.1, -4.0), vec2(mw + 0.1, mh + 0.1), w), m2 = caja(p, vec2(-mw, -4.0), vec2(mw, mh), w);
      vec3 pc = r4 < 0.35 ? vec3(0.2, 0.05, 0.035) : r4 < 0.6 ? vec3(0.04, 0.09, 0.08) : r4 < 0.8 ? vec3(0.17, 0.09, 0.045) : vec3(0.4); pc *= 0.75 + 0.5 * mancha.g;
      float pan = galpon > 0.5 ? smoothstep(0.35, 0.5, abs(fract(p.y * 2.2) - 0.5)) : caja(p, vec2(-0.32, 0.25), vec2(0.32, 0.95), w) * 0.6; pc *= 1.0 - 0.35 * pan;
      float vid = galpon > 0.5 ? 0.0 : caja(p, vec2(-0.28, 1.2), vec2(0.28, 1.85), w); pc = mix(pc, vec3(0.02, 0.025, 0.03), vid);
      pc *= 1.0 - 0.55 * smoothstep(mh - 0.14, mh, p.y); c = mix(mix(c, marco, m1), pc, m2); gNo = mix(gNo, vec3(0.0, 0.0, 1.0), m1); gRu = mix(gRu, vid > 0.5 ? 0.1 : 0.55, m2); gEm += vec3(1.0, 0.62, 0.28) * vid * m2 * uNoc * 0.8;
    } else if (id.y >= 0.0) {
      vec2 a = vec2(-an, y0), b = vec2(an, y1), g = vec2(0.075); float mar = caja(p, a - g, b + g, w) * hay, hue = caja(p, a, b, w) * hay;
      vec2 q = p + par * 0.09; float vid = caja(q, a + 0.045, b - 0.045, w); // el vidrio está 9 cm hacia adentro
      float ho = an > 0.62 ? 1.0 - smoothstep(0.022, 0.022 + w.x, abs(abs(q.x) - (an > 1.1 ? an * 0.36 : 0.0))) : 0.0, tr = r2 > 0.5 && torre + galpon < 0.5 ? 1.0 - smoothstep(0.02, 0.02 + w.y, abs(q.y - mix(y0, y1, 0.62))) : 0.0; vid *= 1.0 - max(ho, tr);
      vec2 z = p + par * 0.35; float h2 = hs(idf + 7.0), h3 = hs(idf + 19.0), cor = h2 < 0.55 ? smoothstep(an * (0.2 + 0.6 * h3) - 0.03, an * (0.2 + 0.6 * h3), abs(z.x)) : h2 < 0.7 ? step(mix(y0, y1, h3 * 0.8), z.y) : 0.0; cor *= step(local_ + galpon, 0.5);
      vec3 tela = mix(vec3(0.34, 0.32, 0.28), vec3(0.3, 0.2, 0.15), h3) * (0.75 + 0.25 * sin(z.x * 55.0) * (1.0 - lej)), fondo = vec3(0.012, 0.014, 0.017) * (1.0 + 1.5 * (1.0 - (p.y - y0) / (y1 - y0))); fondo = mix(fondo, tela * 0.42, cor);
      float luz = step(hs(idf + 31.0), local_ > 0.5 ? 0.6 : galpon > 0.5 ? 0.12 : 0.4) * uNoc; vec3 cal = mix(vec3(1.0, 0.55, 0.22), vec3(1.0, 0.8, 0.55), h3);
      vec3 jam = marco * 0.55; vec3 in_ = mix(jam, fondo, vid); in_ *= 1.0 - 0.5 * smoothstep(y1 - 0.16, y1, p.y);
      float ch = (1.0 - hue) * hay * smoothstep(0.55, 0.75, texture2D(uD, vec2(vF.x * 0.9, y * 0.06) + vS.yx).b + 0.12) * caja(p, vec2(-an - 0.05, y0 - 1.1), vec2(an + 0.05, y0), w + 0.05); c *= 1.0 - 0.38 * ch; // chorreado bajo la ventana
      c *= 1.0 - 0.35 * hay * caja(p, vec2(-an - 0.14, y0 - 0.22), vec2(an + 0.14, y0 - 0.12), w + 0.03); // sombra del alféizar
      c = mix(c, marco * (0.8 + 0.3 * mancha.g), mar); c = mix(c, marco * 1.15 + 0.02, hay * caja(p, vec2(-an - 0.14, y0 - 0.13), vec2(an + 0.14, y0 - 0.04), w)); c = mix(c, in_, hue);
      float v = vid * hue; gNo = normalize(mix(gNo, vec3((hs(idf + 3.0) - 0.5) * 0.03, (hs(idf + 5.0) - 0.5) * 0.03, 1.0), mar)); gRu = mix(gRu, mix(0.5, 0.05, v), mar); gMe = mix(gMe, 0.35 * v * (1.0 - cor), mar);
      gEm += cal * v * luz * mix(0.55, 0.9, cor) * (0.65 + 0.35 * smoothstep(y0, y1, p.y));
    }
    float zoc = 1.0 - smoothstep(0.28 - w.y, 0.28 + w.y, y); if (pu < 0.5 || abs(p.x) > 1.8) { c = mix(c, vec3(0.3, 0.29, 0.27) * (0.65 + 0.6 * mancha.g), zoc); gRu = mix(gRu, 0.92, zoc); }
    c *= 1.0 - 0.4 * smoothstep(vA.y - 0.45, vA.y - 0.02, vF.y); // sombra del alero
    diffuseColor.rgb = c * (1.0 - 0.18 * uMoj); gRu = mix(gRu, gRu * 0.75, uMoj);
  } }`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = gRu;')
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor = gMe;')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n if (vTe < 0.5) normal = normalize(normalize(vTg) * gNo.x + normalize(vUp) * gNo.y + normal * max(gNo.z, 0.2));')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += gEm;');
    };
    mat.needsUpdate = true;
  }).catch(e => console.warn('Fachadas sin texturas', e));
  return mat;
}

/* ---------- árboles ---------- */
const atlas = textura('arboles.webp', true, 4); atlas.flipY = false;
const VIENTO = 'uniform float uTime;\n';
function follaje(extraV = s => s, luz = 1.0) { // luz con normales de copa (no de lámina) y opacidad compensada en los mipmaps
  const m = new THREE.MeshStandardMaterial({ map: atlas, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.85 }); clave(m, 'follaje' + nFollaje++);
  m.onBeforeCompile = sh => {
    sh.uniforms.uTime = tiempo; Object.assign(sh.uniforms, m.userData.uni || {});
    sh.vertexShader = extraV(VIENTO + sh.vertexShader);
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
  { vec2 q = vMapUv * vec2(2048.0, 1024.0); float lod = 0.5 * log2(max(dot(dFdx(q), dFdx(q)), dot(dFdy(q), dFdy(q)))); diffuseColor.a *= 1.0 + max(0.0, lod) * 0.28; diffuseColor.rgb = max(vec3(0.0), mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1))), diffuseColor.rgb, 1.45)) * vec3(0.78, 0.84, 0.6) * float(${luz}); }`)
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize(normalize(vNormal) + normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz) * 0.7);');
  };
  return m;
}
export const CERCA = 94; // hasta acá se arma la malla completa; entre 66 y 79 m de la cámara se funde de a poco con la lámina
const FUNDE = 'smoothstep(66.0, 79.0, distance(cameraPosition.xz, CENTRO))', RUIDO = 'fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715))))';
const centro = { value: new THREE.Vector2(1e9, 1e9) };
function laminas() { // una lámina de 1x1 que gira hacia la cámara
  const P = [], N = [], U = []; for (const [x, y] of [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]]) { P.push(x, y, 0); N.push(0, 1, 0); U.push(x + 0.5, y); }
  return [P, N, U, [0, 1, 2, 0, 2, 3]];
}
/* anillo de celdas alrededor del jugador: cada celda se siembra una sola vez y se recicla al alejarse */
export class Bosque {
  constructor(scene, anillos, sembrar) {
    this.sembrar = sembrar; this.anillos = anillos.map(([celda, n, por, semilla]) => {
      const cap = n * n * por, [P, N, U, I] = laminas(), g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I);
      const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4), b = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); g.setAttribute('iP', a); g.setAttribute('iQ', b); g.instanceCount = cap; // iP: x, y, z, alto; iQ: giro, especie, tono, -
      const mat = follaje(s => 'attribute vec4 iP; attribute vec4 iQ; varying float vFu; varying vec4 vT; varying vec2 vL;\n' + s
        .replace('#include <uv_vertex>', `#include <uv_vertex>
  float az = fract(iQ.x * 7.31), ux = fract(iQ.x * 3.17) < 0.5 ? uv.x : 1.0 - uv.x; // espejo y, en el abeto, dos fotos distintas
  vMapUv = vec2(ux * 0.244 + 0.003 + iQ.y * 0.5 + (iQ.y > 0.5 && az < 0.5 ? 0.25 : 0.0), (1.0 - uv.y) * 0.498); vT = vec4(iQ.z, az, fract(iQ.x * 11.7), iQ.y); vL = position.xy;`)
        .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
  vec2 aC = normalize(cameraPosition.xz - iP.xz + 0.001); vec3 der = vec3(aC.y, 0.0, -aC.x); objectNormal = normalize(der * position.x * 1.7 + vec3(0.0, position.y * 0.9 - 0.25, 0.0) + vec3(aC.x, 0.0, aC.y) * 0.55);`)
        .replace('#include <begin_vertex>', `vFu = ${FUNDE.replace('CENTRO', 'iP.xz')}; float hA = iP.w * step(0.001, vFu); vec3 transformed = iP.xyz + (der * position.x * (0.9 + 0.4 * fract(iQ.x * 5.3)) + vec3(0.0, position.y, 0.0)) * hA;`), 0.66);
      const cmp = mat.onBeforeCompile; mat.onBeforeCompile = sh => { cmp(sh); sh.fragmentShader = 'varying float vFu; varying vec4 vT; varying vec2 vL;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
  { if (vFu <= ${RUIDO}) discard; vec2 q = vL * vec2(5.0, 6.0) + vT.yz * 40.0; float gr = 0.5 + 0.25 * sin(q.x + 1.7 * sin(q.y * 0.8)) + 0.25 * sin(q.y * 1.3 + 1.3 * sin(q.x * 1.4)); // masas de hojas: huecos en sombra
    float bo = 0.008 + 1.5 * fwidth(vL.y); diffuseColor.a *= step(vL.y, 1.0 - bo) * step(bo, vL.y); // el borde de la foto vecina no se filtra
    float copa = smoothstep(0.12, 0.95, vL.y); diffuseColor.rgb *= vT.x * mix(mix(0.34, 0.7, vT.w), 1.0, copa) * mix(0.62, 1.12, gr) * mix(1.0, 1.45, vT.w);
    diffuseColor.rgb *= mix(vec3(0.86, 0.95, 0.9), vec3(1.14, 1.02, 0.72), vT.z * (1.0 - vT.w)); }`); };
      const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = 2; scene.add(mesh);
      return { celda, n, por, semilla, a, b, mesh, I: new Int32Array(n * n).fill(1 << 30), J: new Int32Array(n * n).fill(1 << 30) };
    });
    this.cerca = []; this.mallas = [this.anillos[0].mesh, ...this.anillos.slice(1).map(q => q.mesh)]; this.sucio = true;
    for (const [i, nom] of ['lenga', 'abeto'].entries()) new GLTFLoader().load(DIR + nom + '.glb', gl => {
      let geo; gl.scene.traverse(o => { if (o.isMesh) geo = o.geometry; });
      const mat = follaje(s => 'varying float vFu;\n' + s.replace('#include <begin_vertex>', `#include <begin_vertex>
  vFu = 0.0;
#ifdef USE_INSTANCING
  vFu = ${FUNDE.replace('CENTRO', 'instanceMatrix[3].xz')};
  float gp = instanceMatrix[3].x * 0.13 + instanceMatrix[3].z * 0.11, gw = position.y * 0.0065; transformed.x += (sin(uTime * 1.1 + gp) + 0.4 * sin(uTime * 2.7 + gp + position.z)) * gw; transformed.z += cos(uTime * 0.9 + gp + position.x * 0.5) * gw;
#endif`)), cmp = mat.onBeforeCompile; mat.onBeforeCompile = sh => { cmp(sh); sh.fragmentShader = 'varying float vFu;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>\n if (vFu > ${RUIDO}) discard;`); };
      const m = new THREE.InstancedMesh(geo, mat, 420);
      m.material.vertexColors = !!geo.attributes.color; m.count = 0; m.frustumCulled = false; m.castShadow = true; m.renderOrder = 2; scene.add(m); this.cerca[i] = m; // color por vértice: sombra dentro de la copa this.mallas.push(m); this.sucio = true; m.setColorAt(0, new THREE.Color(1, 1, 1));
    }, undefined, e => console.warn('Sin árbol cercano', nom, e));
  }
  troncos(x, z, fn) { // llama fn(x, z, radio) por cada árbol de las celdas vecinas
    for (const q of this.anillos) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const i = Math.floor((x + a * 3) / q.celda), j = Math.floor((z + b * 3) / q.celda); if ((a && i === Math.floor(x / q.celda)) || (b && j === Math.floor(z / q.celda))) continue;
      const s = ((i % q.n) + q.n) % q.n * q.n + ((j % q.n) + q.n) % q.n; if (q.I[s] !== i || q.J[s] !== j) continue; const A = q.a.array; for (let k = s * q.por * 4, e = k + q.por * 4; k < e; k += 4) if (A[k + 3] && Math.abs(A[k] - x) < 3 && Math.abs(A[k + 2] - z) < 3) fn(A[k], A[k + 2], 0.12 + A[k + 3] * 0.022); }
  }
  reset() { for (const q of this.anillos) { q.I.fill(1 << 30); q.a.array.fill(0); q.a.needsUpdate = true; } this.sucio = true; }
  update(px, pz, todo) {
    for (const q of this.anillos) {
      const ci = Math.floor(px / q.celda), cj = Math.floor(pz / q.celda), h = q.n >> 1; let cupo = todo ? 1e9 : 2;
      for (let r = 0; r <= h && cupo > 0; r++) for (let a = -r; a <= r && cupo > 0; a++) for (let b = -r; b <= r; b++) {
        if (Math.max(Math.abs(a), Math.abs(b)) !== r || a >= h || b >= h) continue;
        const i = ci + a, j = cj + b, s = ((i % q.n) + q.n) % q.n * q.n + ((j % q.n) + q.n) % q.n; if (q.I[s] === i && q.J[s] === j) continue;
        q.I[s] = i; q.J[s] = j; const o = s * q.por * 4; q.a.array.fill(0, o, o + q.por * 4); this.sembrar(i, j, q, o);
        q.a.addUpdateRange(o, q.por * 4); q.b.addUpdateRange(o, q.por * 4); q.a.needsUpdate = q.b.needsUpdate = true; if (r * q.celda < CERCA + q.celda) this.sucio = true; if (--cupo <= 0) break;
      }
    }
    if (this.cerca[0] && this.cerca[1] && (this.sucio || Math.hypot(px - centro.value.x, pz - centro.value.y) > 7)) this.acercar(px, pz);
  }
  acercar(px, pz) {
    this.sucio = false; centro.value.set(px, pz); const n = [0, 0], M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), V = new THREE.Vector3(), E = new THREE.Vector3(), C = new THREE.Color();
    for (const q of this.anillos) { const A = q.a.array, B = q.b.array; for (let k = 0; k < A.length; k += 4) { if (!A[k + 3] || Math.hypot(A[k] - px, A[k + 2] - pz) >= CERCA) continue; const e = B[k + 1], m = this.cerca[e]; if (n[e] >= 420) continue; const s = A[k + 3] / (e ? 12 : 9); M.compose(V.set(A[k], A[k + 1], A[k + 2]), Q.setFromAxisAngle(Y, -B[k]), E.set(s, s, s)); m.setMatrixAt(n[e], M); m.setColorAt(n[e]++, C.setScalar(B[k + 2] * (e ? 0.75 : 1))); } }
    this.cerca.forEach((m, e) => { m.count = n[e]; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; });
  }
}
/* arbusto: racimos de hojas cruzados */
export function arbusto() {
  const P = [], N = [], U = [];
  for (let i = 0; i < 6; i++) { const a = i * 1.05, c = Math.cos(a), s = Math.sin(a), w = 0.75 + 0.2 * (i % 3), ox = c * 0.25, oz = s * 0.25; for (const [x, y] of [[-1, 0], [1, 0], [1, 1], [-1, 0], [1, 1], [-1, 1]]) { P.push(ox + x * w * s, y * w * 1.35 - 0.12, oz - x * w * c); N.push(x * s * 0.7, 0.75, -x * c * 0.7); U.push((x + 1) / 2 * 0.24 + 0.005, 1 - y * 0.49 - 0.005); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); return [g, follaje()];
}
export function roca() {
  const g = new THREE.IcosahedronGeometry(1, 3), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 0.8 + 0.16 * Math.sin(x * 3.1 + z * 1.7) + 0.1 * Math.sin(y * 5.3 + x * 4.1) + 0.05 * Math.sin(z * 11 + y * 9); p.setXYZ(i, x * k * 1.1, y * k * 0.75 + 0.2, z * k); }
  g.computeVertexNormals(); return [g, new THREE.MeshStandardMaterial({ map: textura('roca_color.jpg', true), roughness: 0.92 })];
}

/* ---------- desgaste: ruta y vehículos ---------- */
const desg = textura('desgaste.jpg', false);
/* ruta: v = metros sobre la ruta, u = 0..1 de borde a borde. ripio: camino de tierra con huellas */
export function rutaReal(mat, ripio) {
  clave(mat, 'ruta' + !!ripio);
  mat.onBeforeCompile = sh => {
    sh.uniforms.uD = { value: desg }; sh.uniforms.uMoj = MOJ; sh.uniforms.uNie = NIE; conFarol(sh);
    sh.vertexShader = 'varying vec3 vW; varying vec2 vR;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vW = position; vR = uv;');
    sh.fragmentShader = `uniform sampler2D uD; uniform float uMoj, uNie; varying vec3 vW; varying vec2 vR; float gG;\n${FAROL}\n#define RIPIO ${ripio ? 1 : 0}\n` + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
  { vec3 g = texture2D(uD, vW.xz / 7.0).rgb, m = texture2D(uD, vW.zx / 61.0 + 0.3).rgb, n = texture2D(uD, vW.xz / 2.3).rgb; float b = min(vR.x, 1.0 - vR.x);
    float carril = abs(abs(vR.x - 0.5) - 0.25), huella = exp(-pow((carril - 0.095 + (m.b - 0.5) * 0.03) / 0.05, 2.0)); // dos huellas por carril, de borde difuso
    vec3 c = diffuseColor.rgb; float edge = b + (g.g - 0.5) * 0.05 + (n.b - 0.5) * 0.03;
#if RIPIO
    c *= mix(1.22, 0.74, huella * (0.55 + 0.6 * m.g)); c *= 0.72 + 0.56 * g.g; c *= 0.8 + 0.4 * n.b; gG = 0.97;
    diffuseColor.a *= smoothstep(-0.01, 0.055, edge);
#else
    float pint = smoothstep(0.24, 0.4, max(c.r, c.g)), gris = 0.088;             // pintura: gastada por manchas y por las ruedas
    float gasto = smoothstep(0.36, 0.7, g.g * 0.55 + n.b * 0.3 + m.g * 0.3 - 0.08);
    c = mix(c, vec3(gris), pint * gasto * 0.85); c = mix(c, c * vec3(0.8, 0.78, 0.72), pint);
    float base = 1.0 - pint * (1.0 - gasto);
    c *= mix(1.0, 0.72 + 0.62 * m.g, base); c *= mix(1.0, 0.9, huella * base * smoothstep(0.25, 0.7, m.g + (g.b - 0.5) * 0.4)); c *= mix(1.0, 0.82 + 0.36 * n.b, base);
    float parche = step(0.66, texture2D(uD, floor(vec2(vR.x * 2.0, vR.y * 1.7)) * vec2(0.37, 0.113) + 0.05).g) * step(0.06, b);  // bacheos más oscuros
    c *= mix(1.0, 0.74, parche * base);
    c *= mix(0.32, 1.0, g.r);                                                        // grietas
    float polvo = (1.0 - smoothstep(0.0, 0.085, edge)) * 0.75 + smoothstep(0.58, 0.85, m.g) * 0.18; polvo *= 1.0 - 0.9 * enUrb(vW.xz); // en la ciudad no hay tierra en el borde
    c = mix(c, vec3(0.2, 0.17, 0.13) * (0.7 + 0.6 * n.b), clamp(polvo, 0.0, 0.85)); gG = mix(0.93, 0.85, huella * base * (1.0 - polvo));
    diffuseColor.a *= smoothstep(-0.012, 0.004, edge);
#endif
    float charco = uMoj * smoothstep(0.56, 0.66, m.g + 0.12 * huella) * step(0.03, b); c *= mix(1.0, 0.55, uMoj); c = mix(c, c * 0.6, charco); gG = mix(gG, 0.34, uMoj * 0.75); gG = mix(gG, 0.04, charco);
    float nv = uNie * (1.0 - 0.8 * huella) * smoothstep(0.15, 0.5, g.g + 0.35 * uNie); c = mix(c, vec3(0.72, 0.77, 0.83) * (0.85 + 0.3 * n.b), nv); gG = mix(gG, 0.9, nv);
    diffuseColor.rgb = c; }`)
      .replace('#include <emissivemap_fragment>', LUZ_PISO)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = gG;');
  };
  mat.needsUpdate = true;
}
/* calles de la ciudad: asfalto gastado con parches de ripio y bordes de tierra. u = 0..1 de borde a borde */
export function calleReal(m) {
  clave(m, 'calle'); m.map = TL.load('assets/asphalt_albedo.jpg'); m.map.wrapS = m.map.wrapT = THREE.RepeatWrapping; m.map.colorSpace = THREE.SRGBColorSpace; m.map.anisotropy = 8;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { uD: { value: desg }, uMoj: MOJ, uNie: NIE });
    sh.vertexShader = 'varying vec3 vW; varying float vB;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vW = position; vB = uv.x;').replace('#include <uv_vertex>', '#include <uv_vertex>\n vMapUv = position.xz / 4.0;');
    sh.fragmentShader = 'uniform sampler2D uD; uniform float uMoj, uNie; varying vec3 vW; varying float vB;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
  { vec3 g = texture2D(uD, vW.xz / 6.5).rgb, k = texture2D(uD, vW.zx / 47.0).rgb, n = texture2D(uD, vW.xz / 2.1).rgb; float b = min(vB, 1.0 - vB) + (g.g - 0.5) * 0.09 + (n.b - 0.5) * 0.05;
    vec3 a = diffuseColor.rgb * (0.62 + 0.75 * k.g) * mix(0.45, 1.0, g.r), t = vec3(0.21, 0.18, 0.14) * (0.6 + 0.8 * n.b); a = mix(a, t, clamp(1.0 - smoothstep(0.05, 0.16, b) + smoothstep(0.6, 0.72, k.g + (g.g - 0.5) * 0.25), 0.0, 0.92));
    diffuseColor.rgb = mix(a * (1.0 - 0.4 * uMoj), vec3(0.72, 0.77, 0.83), uNie * 0.75); diffuseColor.a = smoothstep(-0.01, 0.05, b); }`);
  };
  return m;
}
/* banquina: ripio que se deshace hacia el campo. u = 0 contra el asfalto, 1 afuera */
export function banquina() {
  const m = new THREE.MeshStandardMaterial({ color: 0x7d7364, roughness: 0.96, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1.5, polygonOffsetUnits: -1.5 });
  m.map = TL.load('assets/gravel_albedo.jpg', t => { t.needsUpdate = true; }); m.map.wrapS = m.map.wrapT = THREE.RepeatWrapping; m.map.colorSpace = THREE.SRGBColorSpace; m.map.anisotropy = 4;
  m.onBeforeCompile = sh => {
    sh.uniforms.uD = { value: desg }; sh.uniforms.uMoj = MOJ; sh.uniforms.uNie = NIE;
    sh.vertexShader = 'varying vec3 vW; varying float vB;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vW = position; vB = uv.x;').replace('#include <uv_vertex>', '#include <uv_vertex>\n vMapUv = position.xz / 2.4;');
    sh.fragmentShader = 'uniform sampler2D uD; uniform float uMoj, uNie; varying vec3 vW; varying float vB;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
  { vec3 g = texture2D(uD, vW.xz / 6.0).rgb, n = texture2D(uD, vW.zx / 1.9).rgb; diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.333))), diffuseColor.rgb, 0.25) * (0.7 + 0.6 * g.g); diffuseColor.rgb = mix(diffuseColor.rgb * (1.0 - 0.4 * uMoj), vec3(0.76, 0.81, 0.87), uNie * 0.9);
    diffuseColor.a = 1.0 - smoothstep(0.3, 0.95, vB + (g.g - 0.5) * 0.9 + (n.b - 0.5) * 0.5); }`);
  };
  return m;
}
/* vehículos: polvo que sube desde abajo, manchas y brillo desparejo. Los brillos y los vidrios transparentes quedan limpios */
const LIMPIO = /HeadLight|TailLight|Windshield|Indicator/;
/* pintura por máscara: R tiñe la carrocería y G las franjas. La textura trae esas zonas en gris (blanco = 0.6), así el desgaste se conserva con cualquier color */
const mascaras = {};
export function pintarPorMascara(m, url, tinte) {
  const t = mascaras[url] || (mascaras[url] = new THREE.TextureLoader().load(url, x => { x.needsUpdate = true; })); t.flipY = false; t.anisotropy = 8;
  const antes = m.onBeforeCompile;
  m.onBeforeCompile = sh => {
    antes(sh); sh.uniforms.uMas = { value: t }; sh.uniforms.uCa = { value: tinte.a }; sh.uniforms.uCb = { value: tinte.b };
    sh.fragmentShader = 'uniform sampler2D uMas; uniform vec3 uCa; uniform vec3 uCb;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
  { vec2 k = texture2D(uMas, vMapUv).rg; diffuseColor.rgb = mix(diffuseColor.rgb, min(diffuseColor.rgb / 0.6, 1.4) * (uCa * k.r + uCb * k.g) / max(k.r + k.g, 0.001), min(k.r + k.g, 1.0)); }`);
  };
  m.customProgramCacheKey = () => 'mascara' + m.name; return m;
}
/* autos del tráfico: la máscara viene en el canal R del mapa de rugosidad y metal */
export function pintarNpc(m, color) {
  const antes = m.onBeforeCompile;
  m.onBeforeCompile = sh => { antes(sh); sh.uniforms.uCa = { value: color }; sh.fragmentShader = 'uniform vec3 uCa;\n' + sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb = mix(diffuseColor.rgb, min(diffuseColor.rgb / 0.6, 1.5) * uCa, texture2D(roughnessMap, vRoughnessMapUv).r);'); };
  m.customProgramCacheKey = () => 'npc'; return m;
}
/* chapas y paredes claras: comprime la luz muy fuerte, para que los faros no las quemen */
export function sinQuemar(m) {
  const antes = m.onBeforeCompile, clave0 = m.customProgramCacheKey; m.color.setScalar(0.85);
  m.onBeforeCompile = (sh, r) => { antes.call(m, sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', '{ float L = max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b)); if (L > 0.6) outgoingLight *= (0.6 + 0.45 * (1.0 - exp(-(L - 0.6) / 1.2))) / L; }\n#include <opaque_fragment>'); };
  m.customProgramCacheKey = () => clave0.call(m) + 'sq'; m.needsUpdate = true;
}
export function ensuciar(m) {
  if (LIMPIO.test(m.name) || m.transparent || m.userData.sucio) return m; m.userData.sucio = true;
  const rueda = /^(Tire|Rim|CoachWheel)/.test(m.name) ? 1 : 0, vid = m.name === 'Glass' ? 0.35 : 1; // las ruedas tienen su propio centro: polvo parejo
  m.onBeforeCompile = sh => {
    sh.uniforms.uD = { value: desg }; sh.uniforms.uS = { value: new THREE.Vector2(rueda, vid) };
    sh.vertexShader = 'varying vec3 vO; varying vec3 vON;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vO = position; vON = normal;');
    sh.fragmentShader = 'uniform sampler2D uD; uniform vec2 uS; varying vec3 vO; varying vec3 vON; float gP;\n' + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
  { vec3 a = abs(normalize(vON)); vec2 q = a.x > a.y && a.x > a.z ? vO.zy : a.y > a.z ? vO.xz : vO.xy; vec3 g = texture2D(uD, q / 1.7 + 0.21).rgb, n = texture2D(uD, q / 0.33).rgb;
    float bajo = mix(1.0 - smoothstep(0.15, 1.05, vO.y + (g.g - 0.5) * 0.7), 0.12, uS.x);
    gP = clamp((bajo * 0.62 + smoothstep(0.5, 0.9, g.g) * 0.22 + 0.05) * (0.65 + 0.7 * n.b), 0.0, 0.8) * uS.y;
    diffuseColor.rgb *= 0.86 + 0.28 * n.g; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.27, 0.225, 0.165) * (0.75 + 0.5 * n.b), gP); }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, 0.95, gP);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor *= 1.0 - gP;')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\n material.clearcoat *= 1.0 - gP; material.clearcoatRoughness = mix(material.clearcoatRoughness, 0.45, 0.3 + gP);\n#endif');
  };
  return m;
}

/* ---------- clima ---------- */
export class Cielo { // capa de nubes y precipitación alrededor de la cámara
  constructor(scene) {
    const u = this.u = { uK: { value: 0 }, uC: { value: new THREE.Color(1, 1, 1) }, uD: { value: desg }, uT: tiempo, uV: { value: new THREE.Vector2(1, 0) } };
    this.nubes = new THREE.Mesh(new THREE.SphereGeometry(10500, 32, 16, 0, 6.2832, 0, 1.75), new THREE.ShaderMaterial({ uniforms: u, side: THREE.BackSide, transparent: true, depthWrite: false, fog: false,
      vertexShader: 'varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform float uK, uT; uniform vec3 uC; uniform vec2 uV; uniform sampler2D uD; varying vec3 vP;
void main() { vec3 d = normalize(vP); float h = max(d.y, 0.0); vec2 q = d.xz / (h + 0.16), w = uV * uT * 0.0012; float a = texture2D(uD, q * 0.055 + w).g, b = texture2D(uD, q * 0.17 + w * 2.2 + 0.4).g, f = a * 0.68 + b * 0.32;
  vec3 c = uC * mix(1.0, 0.5 + 0.85 * f, smoothstep(0.02, 0.35, h)); float t = clamp(uK * 1.7 - 0.35 + (f - 0.5) * 1.6 * (1.0 - uK), 0.0, 1.0); gl_FragColor = vec4(c, mix(t, uK, smoothstep(0.12, 0.0, h))); }` }));
    this.nubes.frustumCulled = false; this.nubes.renderOrder = -5; scene.add(this.nubes);
    const caja = new THREE.Vector3(44, 26, 44), pos = (n, dos) => { const a = new Float32Array(n * (dos ? 6 : 3)), e = new Float32Array(n * (dos ? 2 : 1)); for (let i = 0; i < n; i++) { const p = [Math.random() * 44, Math.random() * 26, Math.random() * 44]; a.set(p, i * (dos ? 6 : 3)); if (dos) { a.set(p, i * 6 + 3); e[i * 2 + 1] = 1; } else e[i] = Math.random(); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a, 3)); g.setAttribute('e', new THREE.BufferAttribute(e, 1)); return g; };
    this.p = { uCam: { value: new THREE.Vector3() }, uVel: { value: new THREE.Vector3(0, -17, 0) }, uRel: { value: new THREE.Vector3(0, -17, 0) }, uOff: { value: new THREE.Vector3() }, uCol: u.uC, uPx: { value: 1 } };
    const envuelve = 'uniform vec3 uCam, uRel, uOff; uniform float uPx; attribute float e; varying float vA; vec3 en(vec3 p) { vec3 c = vec3(44.0, 26.0, 44.0); return mod(p + uOff - uCam, c) - c * 0.5 + uCam; }\n';
    this.gotas = new THREE.LineSegments(pos(3600, true), new THREE.ShaderMaterial({ uniforms: this.p, transparent: true, depthWrite: false, fog: false, vertexShader: envuelve + 'void main() { vec3 p = en(position); float d = distance(p, uCam); vA = smoothstep(1.2, 4.0, d) * smoothstep(22.0, 9.0, d); p -= uRel * e * 0.028; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }', fragmentShader: 'uniform vec3 uCol; varying float vA; void main() { gl_FragColor = vec4(uCol * 1.15 + 0.05, vA * 0.34); }' }));
    this.copos = new THREE.Points(pos(4200, false), new THREE.ShaderMaterial({ uniforms: this.p, transparent: true, depthWrite: false, fog: false, vertexShader: envuelve + 'uniform float uT2; void main() { vec3 p = en(position + vec3(sin(uOff.y * 0.6 + e * 40.0), 0.0, cos(uOff.y * 0.5 + e * 30.0)) * 0.5); vec4 m = viewMatrix * vec4(p, 1.0); vA = smoothstep(1.0, 3.0, -m.z) * smoothstep(22.0, 12.0, length(m.xyz)); gl_PointSize = uPx * (26.0 + 26.0 * e) / max(1.0, -m.z); gl_Position = projectionMatrix * m; }', fragmentShader: 'uniform vec3 uCol; varying float vA; void main() { float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(uCol * 1.1 + 0.18, vA * 0.85 * smoothstep(0.5, 0.15, d)); }' }));
    for (const m of [this.gotas, this.copos]) { m.frustumCulled = false; m.renderOrder = 5; m.visible = false; scene.add(m); }
  }
  /* c: estado del clima; col: color de la bruma; (vx, vz): velocidad del vehículo */
  update(dt, c, cam, col, vx, vz, px) {
    this.u.uK.value = c.nub; this.u.uC.value.copy(col); this.nubes.visible = c.nub > 0.02; this.nubes.position.copy(cam); this.u.uV.value.set(Math.cos(c.dir), Math.sin(c.dir)).multiplyScalar(1 + 5 * c.vie);
    const cae = c.nie > c.llu ? -1.7 : -17, wx = Math.cos(c.dir) * c.vie * 8, wz = Math.sin(c.dir) * c.vie * 8; this.p.uOff.value.x += wx * dt; this.p.uOff.value.y += cae * dt; this.p.uOff.value.z += wz * dt; this.p.uRel.value.set(wx - vx, cae, wz - vz); this.p.uCam.value.copy(cam); this.p.uPx.value = px;
    this.gotas.visible = c.llu > 0.03; this.gotas.geometry.setDrawRange(0, 2 * Math.floor(3600 * Math.min(1, c.llu))); this.copos.visible = c.nie > 0.03; this.copos.geometry.setDrawRange(0, Math.floor(4200 * Math.min(1, c.nie)));
  }
}
