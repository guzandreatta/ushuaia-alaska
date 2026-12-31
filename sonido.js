/* Todo el sonido se genera por código (Web Audio): sin archivos ni licencias.
   Sonido funciona con un AudioContext común o con un OfflineAudioContext para probarlo. */
const lim = (x, a, b) => Math.min(b, Math.max(a, x));
const MIDI = n => 440 * 2 ** ((n - 69) / 12);

/* radio: un estilo por región. acordes = [raíz, menor?]; pasos = corcheas por compás */
const ESTILOS = {
  milonga: { nombre: 'Milonga', bpm: 92, pasos: 8, base: 45, acordes: [[0, 1], [5, 1], [7, 0], [0, 1]], bajo: [0, 3, 6], rasgueo: [2, 5, 7], voz: 'cuerda', bombo: [0, 3, 6], tapa: [] },
  andina: { nombre: 'Huayno', bpm: 104, pasos: 8, base: 45, acordes: [[0, 1], [3, 0], [10, 0], [0, 1]], bajo: [0, 4], rasgueo: [2, 3, 6, 7], voz: 'quena', bombo: [0, 4], tapa: [] },
  cumbia: { nombre: 'Cumbia', bpm: 96, pasos: 8, base: 43, acordes: [[0, 1], [7, 0], [7, 0], [0, 1]], bajo: [0, 4, 6], rasgueo: [2, 6], voz: 'acordeon', bombo: [0, 4], tapa: [2, 3, 6, 7] },
  norteno: { nombre: 'Norteña', bpm: 126, pasos: 6, base: 43, acordes: [[0, 0], [0, 0], [7, 0], [0, 0]], bajo: [0], rasgueo: [2, 4], voz: 'acordeon', bombo: [0], tapa: [2, 4] },
  country: { nombre: 'Country', bpm: 108, pasos: 8, base: 40, acordes: [[0, 0], [5, 0], [7, 0], [0, 0]], bajo: [0, 4], rasgueo: [2, 6, 7], voz: 'cuerda', bombo: [0, 4], tapa: [2, 6] },
  folk: { nombre: 'Folk', bpm: 84, pasos: 8, base: 43, acordes: [[0, 0], [9, 1], [5, 0], [7, 0]], bajo: [0, 4], rasgueo: [1, 2, 3, 5, 6, 7], voz: 'cuerda', bombo: [], tapa: [] },
  samba: { nombre: 'Samba', bpm: 100, pasos: 8, base: 43, acordes: [[0, 0], [9, 1], [2, 1], [7, 0]], bajo: [0, 3, 4, 7], rasgueo: [1, 3, 6], voz: 'cuerda', bombo: [4], tapa: [0, 1, 2, 3, 5, 6, 7] }
};
const RADIO = { Argentina: 'milonga', Uruguay: 'milonga', Paraguay: 'milonga', Chile: 'andina', Bolivia: 'andina', 'Perú': 'andina', Ecuador: 'andina', Brasil: 'samba', Guyana: 'samba', 'México': 'norteno', 'Estados Unidos': 'country', 'Canadá': 'folk' };
export const estiloDe = pais => RADIO[pais] || 'cumbia';
export const nombreEstilo = e => ESTILOS[e].nombre;

export class Sonido {
  constructor(ctx) {
    this.c = ctx; const G = (v, a) => { const g = ctx.createGain(); g.gain.value = v; g.connect(a); return g; };
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; comp.connect(ctx.destination);
    this.master = G(0.8, comp); this.fx = G(1, this.master); this.mus = G(0, this.master); this.golpes = G(1, this.master);
    const n = ctx.sampleRate * 3, b = this.ruido = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const capa = (tipo, f, q) => { const s = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = G(0, this.fx); s.buffer = b; s.loop = true; fl.type = tipo; fl.frequency.value = f; fl.Q.value = q; s.connect(fl).connect(g); s.start(0, Math.random() * 2); return { fl: fl.frequency, g: g.gain, s: s.playbackRate }; };
    this.rueda = capa('bandpass', 500, 0.5); this.piedra = capa('bandpass', 1900, 0.8); this.viento = capa('bandpass', 420, 0.7); this.lluvia = capa('highpass', 2600, 0.3); this.techo = capa('bandpass', 900, 0.6); this.otro = capa('bandpass', 700, 0.6);
    // motor: dos osciladores con aspereza, por un filtro que se abre al acelerar
    const m = this.motor = {}, sh = ctx.createWaveShaper(), cur = new Float32Array(257); for (let i = 0; i < 257; i++) cur[i] = Math.tanh((i / 128 - 1) * 2.2); sh.curve = cur;
    m.g = G(0, this.fx); m.fl = ctx.createBiquadFilter(); m.fl.type = 'lowpass'; m.fl.Q.value = 0.8; m.fl.connect(m.g); sh.connect(m.fl);
    m.o = [['sawtooth', 1, 0.5], ['triangle', 0.5, 0.75], ['square', 2, 0.1]].map(([t, k, v]) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = t; g.gain.value = v; o.connect(g).connect(sh); o.start(); return [o.frequency, k]; });
    m.rpm = 800; this.cuerdas = new Map(); this.estilo = null; this.sig = 0; this.paso = 0;
  }
  /* e: { v m/s, acel 0..1, freno 0..1, ripio, campo, lluvia, viento, nieve, van, quieto, otro: { d, v } } */
  actualizar(e, dt) {
    const t = this.c.currentTime, k = 0.09, kmh = Math.abs(e.v) * 3.6, va = Math.min(1, kmh / 110), M = this.motor, a = (p, x, q = k) => p.setTargetAtTime(x, t, q);
    if (e.quieto) { for (const c of [this.rueda, this.piedra, this.viento, this.lluvia, this.techo, this.otro]) a(c.g, 0); a(M.g.gain, 0); return; }
    const MAR = [0, 22, 42, 66, 95, 400]; let g = 1; while (kmh > MAR[g]) g++; const x = lim((kmh - MAR[g - 1] * 0.55) / ((g === 5 ? 150 : MAR[g]) - MAR[g - 1] * 0.55), 0, 1), rpm = (e.van ? 700 : 820) + x * (e.van ? 2100 : 2900) + e.acel * 260;
    M.rpm += (rpm - M.rpm) * Math.min(1, dt * 9); for (const [f, q] of M.o) a(f, M.rpm / 30 * q, 0.03);
    a(M.fl.frequency, Math.max(60, 170 + M.rpm * 0.16 + e.acel * 520)); a(M.g.gain, (0.055 + 0.03 * x + 0.075 * e.acel) * (e.van ? 1.15 : 1));
    a(this.rueda.g, 0.17 * va * (e.campo ? 0.5 : 1) * (1 + 0.5 * e.lluvia)); a(this.rueda.fl, 260 + 520 * va + 700 * e.lluvia);
    a(this.piedra.g, (e.ripio ? 0.2 : e.campo ? 0.12 : 0) * Math.min(1, kmh / 60) * (1 - 0.7 * e.nieve));
    const raf = 0.65 + 0.35 * Math.sin(t * 0.7) * Math.sin(t * 0.23 + 1); a(this.viento.g, 0.012 + 0.1 * va * va + 0.2 * e.viento * raf, 0.3); a(this.viento.fl, 300 + 380 * va + 260 * e.viento * raf, 0.3);
    a(this.lluvia.g, 0.075 * e.lluvia, 0.4); a(this.techo.g, 0.1 * e.lluvia, 0.4);
    const o = e.otro, c = o ? lim(1 - o.d / 70, 0, 1) ** 2 : 0; a(this.otro.g, 0.32 * c * Math.min(1, (o ? o.v : 0) / 15), 0.05); a(this.otro.fl, 450 + 500 * c, 0.05);
  }
  rafaga(f, q, dur, vol, tipo = 'lowpass', cuando = this.c.currentTime, dest = this.golpes) { const c = this.c, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.ruido; fl.type = tipo; fl.frequency.setValueAtTime(f, cuando); fl.Q.value = q; g.gain.setValueAtTime(vol, cuando); g.gain.exponentialRampToValueAtTime(0.0005, cuando + dur); s.connect(fl).connect(g).connect(dest); s.start(cuando, Math.random() * 2, dur + 0.05); return fl; }
  tono(f, dur, vol, tipo = 'sine', cuando = this.c.currentTime, dest = this.golpes, f2 = f, at = 0.006) { const c = this.c, o = c.createOscillator(), g = c.createGain(); o.type = tipo; o.frequency.setValueAtTime(f, cuando); if (f2 !== f) o.frequency.exponentialRampToValueAtTime(f2, cuando + dur); g.gain.setValueAtTime(0.0005, cuando); g.gain.linearRampToValueAtTime(vol, cuando + at); g.gain.setValueAtTime(vol, cuando + Math.max(at, dur * 0.55)); g.gain.exponentialRampToValueAtTime(0.0005, cuando + dur); o.connect(g).connect(dest); o.start(cuando); o.stop(cuando + dur + 0.03); return o; }
  golpe(f) { const v = lim(f / 14, 0.15, 1); this.tono(95, 0.28, 0.7 * v, 'sine', undefined, undefined, 38); this.rafaga(1400, 0.7, 0.35, 0.6 * v); this.rafaga(3800, 3, 0.5, 0.22 * v, 'bandpass'); }
  trueno() { const f = this.rafaga(260, 0.3, 3.4, 0.7); f.frequency.exponentialRampToValueAtTime(60, this.c.currentTime + 3); this.rafaga(1200, 0.5, 0.25, 0.25); }
  bocina(vol = 0.16) { for (const f of [392, 494]) this.tono(f, 0.42, vol, 'sawtooth', undefined, undefined, f, 0.02); }
  camara() { const t = this.c.currentTime; this.rafaga(4200, 2, 0.05, 0.5, 'bandpass', t); this.rafaga(3000, 2, 0.07, 0.4, 'bandpass', t + 0.11); }
  premio() { const t = this.c.currentTime; [72, 76, 79, 84].forEach((n, i) => this.tono(MIDI(n), 0.35, 0.13, 'triangle', t + i * 0.09)); }
  /* cuerda pulsada (Karplus-Strong), una por nota */
  cuerda(n, cuando, vol) {
    let b = this.cuerdas.get(n); const c = this.c;
    if (!b) { const sr = c.sampleRate, N = Math.max(2, Math.round(sr / MIDI(n))), L = Math.floor(sr * 1.6); b = c.createBuffer(1, L, sr); const d = b.getChannelData(0); let q = 0; for (let i = 0; i < N; i++) { q += (Math.random() * 2 - 1 - q) * 0.55; d[i] = q; } for (let i = N; i < L; i++) d[i] = (d[i - N] + d[i - N + 1 < i ? i - N + 1 : i - N]) * 0.4985; for (let i = L - 800; i < L; i++) d[i] *= (L - i) / 800; this.cuerdas.set(n, b); }
    const s = c.createBufferSource(), g = c.createGain(); s.buffer = b; g.gain.value = vol; s.connect(g).connect(this.mus); s.start(cuando);
  }
  voz(tipo, n, cuando, dur, vol) {
    if (tipo === 'cuerda') return this.cuerda(n, cuando, vol * 1.5);
    if (tipo === 'quena') { const o = this.tono(MIDI(n), dur, vol * 0.5, 'sine', cuando, this.mus, undefined, 0.05), l = this.c.createOscillator(), g = this.c.createGain(); l.frequency.value = 5.5; g.gain.value = MIDI(n) * 0.008; l.connect(g).connect(o.frequency); l.start(cuando); l.stop(cuando + dur + 0.05); this.tono(MIDI(n + 12), dur, vol * 0.07, 'triangle', cuando, this.mus, undefined, 0.05); return; }
    for (const d of [1, 1.006]) this.tono(MIDI(n) * d, dur, vol * 0.13, 'square', cuando, this.mus, undefined, 0.03);
  }
  radio(estilo) { // null la apaga
    const t = this.c.currentTime; if (estilo === this.estilo) return; this.mus.gain.setTargetAtTime(estilo ? 0.42 : 0, t, 0.25);
    if (estilo) { this.sig = t + 0.5; this.paso = 0; this.tema(estilo); this.rafaga(2500, 1, 0.35, 0.06, 'bandpass'); } this.estilo = estilo;
  }
  tema(estilo) { // frase A y frase B de 4 compases, que se tocan AABA; al terminar se compone otro
    const E = ESTILOS[estilo], menor = E.acordes[0][1], esc = menor ? [0, 3, 5, 7, 10] : [0, 2, 4, 7, 9]; this.tono0 = [0, 2, -2, 3][Math.floor(Math.random() * 4)];
    const frase = () => { const f = []; let g = 5 + Math.floor(Math.random() * 3); for (let k = 0; k < 4 * E.pasos; k++) { const fin = k >= 4 * E.pasos - 3; if (fin ? k === 4 * E.pasos - 3 : (k % 2 === 0 ? Math.random() < 0.72 : Math.random() < 0.28)) { g = fin ? 5 : lim(g + Math.floor(Math.random() * 5) - 2, 2, 10); f[k] = E.base + 24 + 12 * Math.floor(g / 5) - 12 + esc[g % 5]; } } return f; };
    this.frases = [frase(), frase()];
  }
  programar() { // agenda las notas del próximo cuarto de segundo
    if (!this.estilo) return; const E = ESTILOS[this.estilo], t = this.c.currentTime, d = 30 / E.bpm; if (this.sig < t - 0.3) this.sig = t + 0.05;
    while (this.sig < t + 0.25) {
      const p = this.paso % E.pasos, com = Math.floor(this.paso / E.pasos), vuelta = Math.floor(com / 4) % 8, [r, m] = E.acordes[com % 4], raiz = E.base + this.tono0 + r - (r > 6 ? 12 : 0), T = this.sig + (p % 2 ? d * 0.06 : 0);
      if (E.bajo.includes(p)) this.tono(MIDI(raiz - (p && E.bajo.length < 3 ? 5 : 0)), d * 1.7, 0.42, 'triangle', T, this.mus);
      if (E.rasgueo.includes(p)) [0, m ? 3 : 4, 7, 12].forEach((n, i) => this.cuerda(raiz + 12 + n, T + i * 0.012, 0.2));
      if (E.bombo.includes(p)) this.tono(82, 0.2, 0.4, 'sine', T, this.mus, 44); if (E.tapa.includes(p)) this.rafaga(6500, 0.8, 0.06, 0.1, 'highpass', T, this.mus);
      const q = vuelta % 4 === 2 ? 1 : 0, nota = this.frases[q][this.paso % (4 * E.pasos)]; if (nota && vuelta !== 0) this.voz(E.voz, nota + this.tono0, T, d * 1.5, 0.3);
      this.sig += d; if (++this.paso >= 32 * E.pasos) { this.paso = 0; this.tema(this.estilo); }
    }
  }
}
