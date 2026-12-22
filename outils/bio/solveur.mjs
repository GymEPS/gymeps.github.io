// Base commune des animations (Gym EPS + CrossFit EPS) : « le mouvement doit s'expliquer par ses appuis ».
// Entrée : une chorégraphie cuite (positions des articulations image par image) + le matériel.
// Sortie : le mouvement le plus proche qui respecte la mécanique :
//   somme des forces d'appui = poids + accélérations ; moments équilibrés ; un appui pousse mais ne tire pas (sauf prise) ;
//   frottement limité ; en l'air, chute libre et rotation conservée ; appuis fixes ; longueurs constantes ; rien d'enfoncé ; geste fluide.
// Méthode : moindres carrés non linéaires (Gauss-Newton amorti), matrice bande, 30 images/s. Aucune dépendance.
export const PTS = ['root', 'l1', 'l2', 'nb', 'hj', 'head', 'bt'];
for (const S of ['R', 'L']) for (const k of ['sh', 'el', 'wr', 'fi', 'hp', 'kn', 'an', 'he', 'to']) PTS.push(k + S);
export const NP = PTS.length, NX = NP * 3, I = Object.fromEntries(PTS.map((k, i) => [k, i]));
const G = 9.81;

// longueurs constantes [a, b, souplesse] ; l'épaule monte et descend un peu (haussement)
const OS = [['bt', 'root'], ['bt', 'l1'], ['bt', 'hpR'], ['bt', 'hpL'], ['root', 'l1'], ['l1', 'l2'], ['l2', 'nb'], ['nb', 'hj'], ['hj', 'head'], ['nb', 'head'], ['shR', 'shL'], ['hpR', 'hpL']];
for (const S of ['R', 'L']) OS.push(['sh' + S, 'el' + S], ['el' + S, 'wr' + S], ['wr' + S, 'fi' + S], ['hp' + S, 'kn' + S], ['kn' + S, 'an' + S], ['an' + S, 'he' + S], ['an' + S, 'to' + S], ['he' + S, 'to' + S],
  ['root', 'hp' + S], ['l1', 'hp' + S], ['nb', 'sh' + S], ['l2', 'sh' + S]);
// segments dont on suit la direction (la « pose ») : [a, b, poids]
const POSE = [['root', 'bt', 1], ['root', 'l1', 1], ['l1', 'l2', 1], ['l2', 'nb', 1], ['nb', 'head', 1.2], ['shR', 'shL', 0.8], ['hpR', 'hpL', 1.2]];
for (const S of ['R', 'L']) POSE.push(['sh' + S, 'el' + S, 0.8], ['el' + S, 'wr' + S, 0.8], ['wr' + S, 'fi' + S, 0.8], ['hp' + S, 'kn' + S, 1], ['kn' + S, 'an' + S, 1], ['an' + S, 'to' + S, 1.2], ['an' + S, 'he' + S, 1.2]);
export const MASSES = [['root', 'l1', 0.142, 0], ['l1', 'l2', 0.139, 0.5], ['l2', 'nb', 0.16, 0.5], ['hj', 'head', 0.069, 1]];
for (const S of ['R', 'L']) MASSES.push(['sh' + S, 'el' + S, 0.027, 0.5], ['el' + S, 'wr' + S, 0.016, 0.45], ['wr' + S, 'fi' + S, 0.006, 0.4], ['hp' + S, 'kn' + S, 0.142, 0.41], ['kn' + S, 'an' + S, 0.043, 0.44], ['an' + S, 'to' + S, 0.014, 0.4]);
{ const M = MASSES.reduce((s, m) => s + m[2], 0); MASSES.forEach(m => (m[2] /= M)); }
// points du corps qui peuvent s'appuyer : nom, point a, point b, u, rayon, tolérance de détection
export const CONT = [];
for (const S of ['R', 'L']) CONT.push(['to' + S, 'to' + S, null, 0, 0.016, 0.012], ['he' + S, 'he' + S, null, 0, 0.024, 0.012], ['fi' + S, 'fi' + S, null, 0, 0.012, 0.012], ['wr' + S, 'wr' + S, null, 0, 0.028, 0.014],
  ['kn' + S, 'kn' + S, null, 0, 0.05, 0.012], ['mk' + S, 'kn' + S, 'an' + S, 0.5, 0.045, 0.012], ['an' + S, 'an' + S, null, 0, 0.042, 0.01], ['el' + S, 'el' + S, null, 0, 0.036, 0.012], ['mt' + S, 'hp' + S, 'kn' + S, 0.5, 0.062, 0.015],
  ['sh' + S, 'sh' + S, null, 0, 0.055, 0.02], ['hp' + S, 'hp' + S, null, 0, 0.08, 0.015]);
CONT.push(['nb', 'nb', null, 0, 0.075, 0.015], ['m2', 'l2', 'nb', 0.5, 0.105, 0.015], ['l2', 'l2', null, 0, 0.1, 0.015], ['m1', 'l1', 'l2', 0.5, 0.095, 0.015], ['l1', 'l1', null, 0, 0.095, 0.015], ['root', 'root', null, 0, 0.1, 0.015], ['bt', 'bt', null, 0, 0.085, 0.02], ['head', 'head', null, 0, 0.1, 0.012]);
const FIXES = /^(to|he|fi|wr|kn|el|an)/; // appuis « posés » (ne glissent pas) ; le dos, lui, roule
// distances minimales (le corps ne se traverse pas, genou ≤ 150°, coude ≤ 150°)
const MINI = [['root', 'l2', 0.2], ['l1', 'nb', 0.29], ['root', 'nb', 0.33], ['knR', 'l2', 0.15], ['knL', 'l2', 0.15], ['knR', 'nb', 0.14], ['knL', 'nb', 0.14], ['knR', 'head', 0.14], ['knL', 'head', 0.14], ['anR', 'anL', 0.075], ['knR', 'knL', 0.085], ['toR', 'toL', 0.05],
  ['wrR', 'head', 0.12], ['wrL', 'head', 0.12], ['elR', 'head', 0.125], ['elL', 'head', 0.125], ['hpR', 'anR', 0.2], ['hpL', 'anL', 0.2], ['shR', 'wrR', 0.125], ['shL', 'wrL', 0.125], ['wrR', 'l2', 0.12], ['wrL', 'l2', 0.12], ['wrR', 'wrL', 0.05]];

/** Distance signée et normale entre une sphère et le sol / le matériel (dessus, pente, côtés, arêtes). */
export function surface(props, x, y, z, r) {
  let d = y - r, n = [0, 1, 0], vert = true;
  for (const p of props || []) {
    if (p.k === 'mark' || p.traverse) continue;
    let dd, nn;
    if (p.k === 'wedge') {
      if (x < p.x0 - r || x > p.x1 + r || z < p.z0 - r || z > p.z1 + r) continue;
      const m = (p.h1 - p.h0) / (p.x1 - p.x0), xc = Math.max(p.x0, Math.min(p.x1, x)), l = Math.hypot(1, m);
      dd = (y - (p.h0 + m * (xc - p.x0))) / l - r; nn = [-m / l, 1 / l, 0];
      if (dd < -0.2) continue;
    } else {
      const y0 = p.y0 ?? 0, y1 = p.h;
      const dx = x < p.x0 ? x - p.x0 : x > p.x1 ? x - p.x1 : 0, dy = y < y0 ? y - y0 : y > y1 ? y - y1 : 0, dz = z < p.z0 ? z - p.z0 : z > p.z1 ? z - p.z1 : 0;
      const l = Math.hypot(dx, dy, dz);
      if (l > 1e-9) { dd = l - r; nn = [dx / l, dy / l, dz / l]; }
      else { const c = [[x - p.x0, [-1, 0, 0]], [p.x1 - x, [1, 0, 0]], [y1 - y, [0, 1, 0]], [z - p.z0, [0, 0, -1]], [p.z1 - z, [0, 0, 1]]].sort((a, b) => a[0] - b[0])[0]; dd = -c[0] - r; nn = c[1]; }
    }
    if (dd < d) { d = dd; n = nn; vert = nn[1] > 0.7; }
  }
  return { d, n, vert };
}
const cpos = (X, o, c) => { const a = o + c.a * 3; if (c.b < 0) return [X[a], X[a + 1], X[a + 2]]; const b = o + c.b * 3, u = c.u; return [X[a] * (1 - u) + X[b] * u, X[a + 1] * (1 - u) + X[b + 1] * u, X[a + 2] * (1 - u) + X[b + 2] * u]; };
const CO = CONT.map(([n, a, b, u, r, tol]) => ({ n, a: I[a], b: b ? I[b] : -1, u, r, tol, fixe: FIXES.test(n) }));

const PAIRES = Object.keys(I).filter(k => k.endsWith('R')).map(k => ({ r: I[k] * 3, l: I[k.slice(0, -1) + 'L'] * 3 })), MILIEU = Object.keys(I).filter(k => !/[RL]$/.test(k)).map(k => I[k] * 3);
/** Par image : 1 si la chorégraphie est symétrique (droite = gauche en miroir) pendant au moins 0,2 s autour. */
export const symetrique = (X, n, tol = 0.015) => { const e = Array.from({ length: n }, (_, f) => { const o = f * NX, z = X[o + 2]; return PAIRES.every(q => Math.abs(X[o + q.r] - X[o + q.l]) < tol && Math.abs(X[o + q.r + 1] - X[o + q.l + 1]) < tol && Math.abs(X[o + q.r + 2] + X[o + q.l + 2] - 2 * z) < tol * 2) && MILIEU.every(m => Math.abs(X[o + m + 2] - z) < tol); }); return e.map((v, f) => { for (let g = f - 3; g <= f + 3; g++) if (g >= 0 && g < n && !e[g]) return 0; return 1; }); };
export const W0 = { pose: 1, place: 0.03, os: 400, fluide: 0.012, fixe: 150, haut: 60, enfonce: 200, force: 7, moment: 30, pousse: 6, frott: 3, reg: 0.03, regv: 0.02, mini: 40, mu: 1 };

/** Passe une cuisson 60 i/s en tableau 30 i/s. */
export function versTableau(b, fps = 30) {
  const pas = b.fps / fps, n = Math.floor((b.frames.length - 1) / pas + 1e-6) + 1, X = new Float64Array(n * NX);
  for (let f = 0; f < n; f++) { const P = b.frames[Math.round(f * pas)].P; PTS.forEach((k, i) => { for (let d = 0; d < 3; d++) X[f * NX + i * 3 + d] = P[k][d]; }); }
  return { X, n, fps };
}

/** Appuis détectés sur la chorégraphie : par image, liste { c, n (normale), glisse, prise, d0 }. `prises` : effecteurs tenus (barre, corde, mur lointain). */
export function detecter(R, n, fps, props, opt = {}) {
  const prises = new Set((opt.prises || []).flatMap(e => (e.startsWith('hand') ? ['wr' + e.slice(-1), 'fi' + e.slice(-1)] : ['to' + e.slice(-1), 'he' + e.slice(-1)])));
  const imp = CO.map(() => new Uint8Array(n));
  const on = CO.map((c, k) => {
    const v = new Uint8Array(n);
    for (let f = 0; f < n; f++) { const p = cpos(R, f * NX, c), s = surface(props, ...p, c.r); if (s.d < c.tol + (opt.tolPlus && c.fixe ? opt.tolPlus : 0)) v[f] = 1; }
    for (const o of opt.appuis || []) if (o.p === c.n) for (let f = 0; f < n; f++) { const t = f / fps; if (t >= o.t0 - 1e-6 && t <= o.t1 + 1e-6) { v[f] = o.non ? 0 : 1; imp[k][f] = o.non ? 0 : o.prise ? 2 : 1; } }
    // trous de 1-2 images bouchés, contacts d'une image isolée retirés
    for (let f = 1; f < n - 1; f++) if (!v[f] && v[f - 1] && (v[f + 1] || (f + 2 < n && v[f + 2]))) v[f] = 1;
    for (let f = 0; f < n; f++) if (v[f] && !(f > 0 && v[f - 1]) && !(f < n - 1 && v[f + 1])) v[f] = 0;
    void k; return v;
  });
  const out = [];
  for (let f = 0; f < n; f++) {
    const L = [];
    CO.forEach((c, k) => {
      const tenu = imp[k][f] === 2 || prises.has(c.n) && !(opt.libre || []).some(o => f / fps >= o[0] && f / fps <= o[1]);
      if (!on[k][f] && !tenu) return;
      const p = cpos(R, f * NX, c), s = surface(props, ...p, c.r);
      const g = Math.max(0, f - 1), h = Math.min(n - 1, f + 1), pg = cpos(R, g * NX, c), ph = cpos(R, h * NX, c);
      const vit = Math.hypot(ph[0] - pg[0], ph[1] - pg[1], ph[2] - pg[2]) * fps / (h - g);
      L.push({ k, c, n: s.n, prise: tenu, impose: !!imp[k][f], d0: tenu ? null : imp[k][f] ? 0.001 : Math.max(-0.004, Math.min(c.tol, s.d)), vit: imp[k][f] ? 0 : vit });
    });
    out.push(L);
  }
  return out;
}

/**
 * Planificateur d'appuis : à partir d'une mise en place X, décide pour chaque pied / main / genou quand il est posé (immobile) et quand il fait un pas.
 * Un membre près du sol qui doit changer de place est levé (levee : hauteur minimale en cloche), jamais traîné, sauf glissement voulu (opt.glisse).
 */
export function planifier(X, n, fps, props, opt = {}) {
  const base = detecter(X, n, fps, props, { ...opt, tolPlus: 0.02 }), levee = [], dehors = CO.map(() => new Uint8Array(n));
  const groupes = [['toR', 'heR'], ['toL', 'heL'], ['wrR', 'fiR'], ['wrL', 'fiL'], ['knR'], ['knL'], ['elR'], ['elL']];
  const glisse = f => (opt.glisse || []).some(([a, b]) => f / fps >= a && f / fps <= b);
  for (const G1 of groupes) {
    const ks = G1.map(g => CO.findIndex(c => c.n === g)), ref = CO[ks[0]], P = f => cpos(X, f * NX, ref), pres = new Uint8Array(n), pose = new Uint8Array(n), imp = new Uint8Array(n);
    for (let f = 0; f < n; f++) for (const q of base[f]) if (ks.includes(q.k)) { pres[f] = 1; if (q.impose || q.prise) imp[f] = 1; }
    const seuil = opt.seuil ?? 0.4;
    for (let f = 0; f < n; f++) { if (!pres[f]) continue; const g = Math.max(0, f - 1), h = Math.min(n - 1, f + 1), a = P(g), b = P(h), v = Math.hypot(b[0] - a[0], b[2] - a[2]) * fps / (h - g); pose[f] = imp[f] || glisse(f) || v < seuil ? 1 : 0; }
    const plages = v => { const o = []; for (let f = 0; f < n; f++) if (v[f] && !(f && v[f - 1])) { let g = f; while (g + 1 < n && v[g + 1]) g++; o.push([f, g]); } return o; };
    for (const [a, b] of plages(pose)) if (b - a < 2 && !imp[a] && a > 0 && b < n - 1) for (let f = a; f <= b; f++) pose[f] = 0;
    const R = plages(pose);
    for (let i = 0; i + 1 < R.length; i++) { // trou entre deux poses : pas levé si l'endroit change, sinon même appui
      const [, a] = R[i], [b] = R[i + 1]; let sol = true; for (let f = a; f <= b; f++) if (!pres[f]) sol = false;
      const p = P(a), q = P(b), d = Math.hypot(p[0] - q[0], p[2] - q[2]);
      if (sol && d < 0.05) for (let f = a; f <= b; f++) pose[f] = 1;
      else if (sol && b - a >= 3) for (let f = a + 1; f < b; f++) levee.push({ f, g: G1, h: Math.min(0.05, 0.015 + d * 0.12) * Math.sin(Math.PI * (f - a) / (b - a)) });
    }
    // dérive lente d'un appui long : on le coupe en deux avec un petit pas si l'écart dépasse 7 cm
    for (let f = 0; f < n; f++) for (const k of ks) if (!pose[f]) dehors[k][f] = 1;
  }
  const contacts = base.map((L, f) => L.filter(q => !dehors[q.k][f]).map(q => ({ ...q, vit: glisse(f) ? 9 : 0 })));
  return { contacts, levee };
}

// Cholesky bande en WebAssembly SIMD (source : cholesky.wat, assemblé avec le paquet npm « wabt »)
const WASM = new WebAssembly.Module(Buffer.from('AGFzbQEAAAABEAJgA39/fwF8YAR/f39/AX8DAwIAAQUGAQEBgIAEBwwCAW0CAARjaG9sAAEK4QMC2gECBHsBfAJAA0AgAkEISA0BIAMgAP0ABAAgAf0ABAD98gH98AEhAyAEIAD9AAQQIAH9AAQQ/fIB/fABIQQgBSAA/QAEICAB/QAEIP3yAf3wASEFIAYgAP0ABDAgAf0ABDD98gH98AEhBiAAQcAAaiEAIAFBwABqIQEgAkEIayECDAALCyADIAT98AEgBSAG/fAB/fABIQMgA/0hACAD/SEBoCEHAkADQCACQQBMDQEgByAAKwMAIAErAwCioCEHIABBCGohACABQQhqIQEgAkEBayECDAALCyAHC4ICAgZ/AXwCQANAIAQgAE4NASABIARBAnRqKAIAIQggAyACIARBAnRqKAIAQQN0aiEGIAghBQJAA0AgBSAETg0BIAMgAiAFQQJ0aigCAEEDdGohByABIAVBAnRqKAIAIQkgCSAISARAIAghCQsgBiAFQQN0aiAGIAVBA3RqKwMAIAYgCUEDdGogByAJQQN0aiAFIAlrEAChIAcgBUEDdGorAwCjOQMAIAVBAWohBQwACwsgBiAIQQN0aiEJIAYgBEEDdGorAwAgCSAJIAQgCGsQAKEhCiAKRAAAAAAAAAAAZEUEQEEADwsgBiAEQQN0aiAKnzkDACAEQQFqIQQMAAsLQQEL', 'base64'));
class Bande {
  constructor(N, prem) {
    this.N = N; this.prem = prem; const deb = (this.deb = new Int32Array(N + 1)); let s = 0; for (let i = 0; i < N; i++) { deb[i] = s - prem[i]; s += i - prem[i] + 1; }
    const o = 16 + Math.ceil((8 * N) / 16) * 16, wa = (this.wa = new WebAssembly.Instance(WASM).exports); wa.m.grow(Math.ceil((o + s * 8) / 65536)); this.o = o;
    new Int32Array(wa.m.buffer, 0, N).set(prem); new Int32Array(wa.m.buffer, 4 * N, N).set(deb.subarray(0, N)); this.A = new Float64Array(s); this.L = new Float64Array(wa.m.buffer, o, s);
  }
  zero() { this.A.fill(0); }
  factoriser(lam) { const { N, deb, L } = this; L.set(this.A); for (let i = 0; i < N; i++) L[deb[i] + i] = L[deb[i] + i] * (1 + lam) + 1e-7; return !!this.wa.chol(N, 0, 4 * N, this.o); }
  resoudre(b) {
    const { N, prem, deb, L } = this, x = Float64Array.from(b);
    for (let i = 0; i < N; i++) { const di = deb[i]; let s = x[i]; for (let k = prem[i]; k < i; k++) s -= L[di + k] * x[k]; x[i] = s / L[di + i]; }
    for (let i = N - 1; i >= 0; i--) { const di = deb[i], v = (x[i] /= L[di + i]); for (let k = prem[i]; k < i; k++) x[k] -= L[di + k] * v; }
    return x;
  }
}

/**
 * ref : { X, n, fps } ; opt : { props, prises, appuis, libre, w (poids), iters, lest: [{ a, b, u, m, t0, t1 }] (haltères…), figer (ne calcule que les forces) }
 */
export function resoudre(ref, opt = {}) {
  const w = { ...W0, ...(opt.w || {}) }, { n, fps } = ref, R = opt.pose0 || ref.X, D = ref.X, props = opt.props || [];
  const cont = opt.contacts || detecter(R, n, fps, props, opt), dt2 = fps * fps, figer = !!opt.figer;
  const nF = cont.map(L => L.length), base = new Int32Array(n + 1); for (let f = 0; f < n; f++) base[f + 1] = base[f] + NX + nF[f] * 3;
  const N = base[n], Y = new Float64Array(N);
  for (let f = 0; f < n; f++) { for (let i = 0; i < NX; i++) Y[base[f] + i] = D[f * NX + i]; const nv = cont[f].filter(c => c.n[1] > 0.3).length || cont[f].length; cont[f].forEach((c, j) => { const v = c.n[1] > 0.3 || nv === cont[f].length ? G / nv : 0; for (let d = 0; d < 3; d++) Y[base[f] + NX + j * 3 + d] = c.n[d] * v; }); }
  const lg = OS.map(([a, b]) => { // longueur de référence par image (médiane pour les os, valeur locale pour l'épaule)
    const v = new Float64Array(n); for (let f = 0; f < n; f++) { const p = f * NX + I[a] * 3, q = f * NX + I[b] * 3; v[f] = Math.hypot(R[p] - R[q], R[p + 1] - R[q + 1], R[p + 2] - R[q + 2]); }
    const souple = (a === 'nb' || a === 'l2') && b.startsWith('sh'); if (!souple) { const m = [...v].sort((x, y) => x - y)[n >> 1]; v.fill(m); } return { a: I[a] * 3, b: I[b] * 3, v, w: souple ? 0.25 : 1 };
  });
  const pose = POSE.map(([a, b, p]) => ({ a: I[a] * 3, b: I[b] * 3, p }));
  const masses = MASSES.map(([a, b, m, u]) => ({ a: I[a] * 3, b: I[b] * 3, m, u, t0: -1, t1: 1e9 })).concat((opt.lest || []).map(l => ({ a: I[l.a] * 3, b: I[l.b] * 3, m: l.m, u: l.u, t0: l.t0 ?? -1, t1: l.t1 ?? 1e9 })));
  const mini = MINI.map(([a, b, d]) => ({ a: I[a] * 3, b: I[b] * 3, d }));
  const prem = new Int32Array(N); for (let f = 0; f < n; f++) for (let i = base[f]; i < base[f + 1]; i++) prem[i] = base[Math.max(0, f - 3)];
  const H = new Bande(N, prem), g = new Float64Array(N);
  const idx = new Int32Array(400), cof = new Float64Array(400); let nn = 0, cout = 0, bati = true, detail = {};
  const T = (i, c) => { idx[nn] = i; cof[nn++] = c; };
  const res = (r, nom) => { // ajoute un résidu r de gradient (idx, cof)
    cout += r * r; if (nom) detail[nom] = (detail[nom] || 0) + r * r;
    if (bati) { const A = H.A, deb = H.deb; for (let i = 0; i < nn; i++) { const ii = idx[i], ci = cof[i]; if (!ci) continue; g[ii] += ci * r; const di = deb[ii]; for (let j = 0; j < nn; j++) if (idx[j] <= ii) A[di + idx[j]] += ci * cof[j]; } } nn = 0; };
  const levees = opt.levee ? Array.from({ length: n }, (_, f) => opt.levee.filter(l => l.f === f)) : null;
  const poseF = opt.poseF, h = Math.sqrt(30 / fps);
  function eval_(Y, b) {
    bati = b; cout = 0; detail = {}; nn = 0; if (b) { H.zero(); g.fill(0); }
    for (let f = 0; f < n; f++) {
      const o = base[f], r0 = f * NX;
      if (!figer) {
        const kp = w.pose * (poseF ? poseF[f] : 1);
        for (const q of pose) for (let d = 0; d < 3; d++) { const c = kp * q.p * 3; T(o + q.b + d, c); T(o + q.a + d, -c); res(c * (Y[o + q.b + d] - Y[o + q.a + d] - R[r0 + q.b + d] + R[r0 + q.a + d]), 'pose'); }
        // image symétrique (opt.sym) : la droite et la gauche restent des miroirs de part et d'autre du bassin
        if (opt.sym?.[f]) { const c = w.sym ?? 20, z = o + 2; for (const q of PAIRES) { for (let d = 0; d < 2; d++) { T(o + q.r + d, c); T(o + q.l + d, -c); res(c * (Y[o + q.r + d] - Y[o + q.l + d]), 'sym'); } T(o + q.r + 2, c); T(o + q.l + 2, c); T(z, -2 * c); res(c * (Y[o + q.r + 2] + Y[o + q.l + 2] - 2 * Y[z]), 'sym'); } for (const m of MILIEU) if (o + m + 2 !== z) { T(o + m + 2, c); T(z, -c); res(c * (Y[o + m + 2] - Y[z]), 'sym'); } }
        for (let d = 0; d < 3; d++) { const kv = d === 1 && (opt.vols || []).some(v => f / fps > v[0] && f / fps < v[1]) ? w.place + (w.vol ?? 0.6) : w.place; T(o + d, kv); res(kv * (Y[o + d] - R[r0 + d]), 'place'); }
        for (const q of lg) { const x = Y[o + q.b] - Y[o + q.a], y = Y[o + q.b + 1] - Y[o + q.a + 1], z = Y[o + q.b + 2] - Y[o + q.a + 2], l = Math.hypot(x, y, z) || 1e-9, c = w.os * q.w; T(o + q.b, c * x / l); T(o + q.b + 1, c * y / l); T(o + q.b + 2, c * z / l); T(o + q.a, -c * x / l); T(o + q.a + 1, -c * y / l); T(o + q.a + 2, -c * z / l); res(c * (l - q.v[f]), 'os'); }
        for (const q of mini) { const x = Y[o + q.b] - Y[o + q.a], y = Y[o + q.b + 1] - Y[o + q.a + 1], z = Y[o + q.b + 2] - Y[o + q.a + 2], l = Math.hypot(x, y, z) || 1e-9; if (l >= q.d) continue; const c = w.mini; T(o + q.b, c * x / l); T(o + q.b + 1, c * y / l); T(o + q.b + 2, c * z / l); T(o + q.a, -c * x / l); T(o + q.a + 1, -c * y / l); T(o + q.a + 2, -c * z / l); res(c * (l - q.d), 'mini'); }
        for (const c of CO) { const p = cpos(Y, o, c), s = surface(props, ...p, c.r); if (s.d >= 0 || (opt.ignore && opt.ignore.includes(c.n))) continue; for (let d = 0; d < 3; d++) { T(o + c.a * 3 + d, w.enfonce * s.n[d] * (c.b < 0 ? 1 : 1 - c.u)); if (c.b >= 0) T(o + c.b * 3 + d, w.enfonce * s.n[d] * c.u); } res(w.enfonce * s.d, 'enfonce'); }
        if (f < n - 3) { const o1 = base[f + 1], o2 = base[f + 2], o3 = base[f + 3], c = w.fluide * fps * fps * fps / 1000 * h; for (let i = 0; i < NX; i++) { T(o3 + i, c); T(o2 + i, -3 * c); T(o1 + i, 3 * c); T(o + i, -c); res(c * (Y[o3 + i] - 3 * Y[o2 + i] + 3 * Y[o1 + i] - Y[o + i]), 'fluide'); } }
        if (levees) for (const l of levees[f]) for (const g1 of l.g) { const c = CO.find(q => q.n === g1), p = cpos(Y, o, c), s = surface(props, ...p, c.r); if (s.d >= l.h) continue; for (let d = 0; d < 3; d++) T(o + c.a * 3 + d, 40 * s.n[d]); res(40 * (s.d - l.h), 'levee'); }
        // appuis : fixes et à la bonne hauteur
        for (const k of cont[f]) {
          const c = k.c, p = cpos(Y, o, c), u = c.b < 0 ? 0 : c.u;
          if (!k.prise) { const s = surface(props, ...p, c.r), e = s.d - k.d0; if (k.impose || Math.abs(e) < 0.3) { for (let d = 0; d < 3; d++) { T(o + c.a * 3 + d, w.haut * s.n[d] * (1 - u)); if (c.b >= 0) T(o + c.b * 3 + d, w.haut * s.n[d] * u); } res(w.haut * e, 'haut'); } }
          if (f < n - 1) { const k2 = cont[f + 1].find(q => q.k === k.k); if (k2) {
            const o1 = base[f + 1], p1 = cpos(Y, o1, c), a = cpos(R, r0, c), a1 = cpos(R, r0 + NX, c), fixe = c.fixe && Math.min(k.vit, k2.vit) < 0.45 && !k.glisse, ww = fixe ? w.fixe : c.fixe ? (w.glisse ?? 12) : 5;
            for (let d = 0; d < 3; d++) { const cible = fixe ? 0 : a1[d] - a[d]; T(o1 + c.a * 3 + d, ww * (1 - u)); T(o + c.a * 3 + d, -ww * (1 - u)); if (c.b >= 0) { T(o1 + c.b * 3 + d, ww * u); T(o + c.b * 3 + d, -ww * u); } res(ww * (p1[d] - p[d] - cible), 'fixe'); } } }
        }
      }
      // --- mécanique
      if (f > 0 && f < n - 1) {
        const oa = base[f - 1], ob = base[f + 1], t = f / fps, c0 = [D[r0], D[r0 + 1], D[r0 + 2]];
        const F = [0, 0, 0], M = [0, 0, 0], pos = [], acc = [];
        for (const m of masses) { if (t < m.t0 || t > m.t1) { pos.push(null); acc.push(null); continue; }
          const p = [0, 0, 0], a = [0, 0, 0];
          for (let d = 0; d < 3; d++) { const v = Y[o + m.a + d] * (1 - m.u) + Y[o + m.b + d] * m.u, v0 = Y[oa + m.a + d] * (1 - m.u) + Y[oa + m.b + d] * m.u, v1 = Y[ob + m.a + d] * (1 - m.u) + Y[ob + m.b + d] * m.u; p[d] = v - c0[d]; a[d] = (v0 + v1 - 2 * v) * dt2 + (d === 1 ? G : 0); F[d] += m.m * a[d]; }
          for (let d = 0; d < 3; d++) { const e = (d + 1) % 3, q = (d + 2) % 3; M[d] += m.m * (p[e] * a[q] - p[q] * a[e]); } pos.push(p); acc.push(a); }
        const cp = cont[f].map(k => { const p = cpos(Y, o, k.c); const cr = k.prise ? 0 : k.c.r; return [p[0] - c0[0] - k.n[0] * cr, p[1] - c0[1] - k.n[1] * cr, p[2] - c0[2] - k.n[2] * cr]; });
        const wf = w.force / G, wm = w.moment / G;
        for (let d = 0; d < 3; d++) {
          let r = F[d]; cont[f].forEach((k, j) => { r -= Y[o + NX + j * 3 + d]; T(o + NX + j * 3 + d, -wf); });
          if (!figer) masses.forEach((m, i) => { if (!pos[i]) return; const c = wf * m.m * dt2; T(oa + m.a + d, c * (1 - m.u)); T(oa + m.b + d, c * m.u); T(ob + m.a + d, c * (1 - m.u)); T(ob + m.b + d, c * m.u); T(o + m.a + d, -2 * c * (1 - m.u)); T(o + m.b + d, -2 * c * m.u); });
          res(wf * r, 'force');
          const e = (d + 1) % 3, q = (d + 2) % 3; r = M[d];
          cont[f].forEach((k, j) => { const x = o + NX + j * 3, fe = Y[x + e], fq = Y[x + q], p = cp[j]; r -= p[e] * fq - p[q] * fe; T(x + q, -wm * p[e]); T(x + e, wm * p[q]);
            if (!figer) { const c = k.c, u = c.b < 0 ? 0 : c.u; T(o + c.a * 3 + e, -wm * fq * (1 - u)); T(o + c.a * 3 + q, wm * fe * (1 - u)); if (c.b >= 0) { T(o + c.b * 3 + e, -wm * fq * u); T(o + c.b * 3 + q, wm * fe * u); } } });
          if (!figer) masses.forEach((m, i) => { if (!pos[i]) return; const p = pos[i], a = acc[i], c = wm * m.m;
            for (const [oo, s] of [[oa, 1], [ob, 1], [o, -2]]) for (const [pp, u] of [[m.a, 1 - m.u], [m.b, m.u]]) if (u) { T(oo + pp + q, c * p[e] * dt2 * s * u + (oo === o ? -c * a[e] * u : 0)); T(oo + pp + e, -c * p[q] * dt2 * s * u + (oo === o ? c * a[q] * u : 0)); } });
          res(wm * r, 'moment');
        }
      }
      // --- forces : poussent, frottement limité, douces
      cont[f].forEach((k, j) => {
        const x = o + NX + j * 3, fx = [Y[x], Y[x + 1], Y[x + 2]], N1 = k.n, fn = fx[0] * N1[0] + fx[1] * N1[1] + fx[2] * N1[2];
        for (let d = 0; d < 3; d++) { T(x + d, w.reg / G * 3); res(w.reg / G * 3 * fx[d], 'reg'); }
        if (k.prise) return;
        const c = w.pousse / G * 3;
        if (fn < 0) { for (let d = 0; d < 3; d++) T(x + d, c * N1[d]); res(c * fn, 'pousse'); }
        const ft = fx.map((v, d) => v - fn * N1[d]), lt = Math.hypot(...ft), ex = lt - w.mu * Math.max(0, fn);
        if (ex > 0 && lt > 1e-9) { const c2 = w.frott / G * 3; for (let d = 0; d < 3; d++) T(x + d, c2 * (ft[d] / lt - (fn > 0 ? w.mu * N1[d] : 0))); res(c2 * ex, 'frott'); }
        if (f < n - 1) { const j2 = cont[f + 1].findIndex(q => q.k === k.k); if (j2 >= 0) for (let d = 0; d < 3; d++) { const x2 = base[f + 1] + NX + j2 * 3 + d, c3 = w.regv / G * 3; T(x2, c3); T(x + d, -c3); res(c3 * (Y[x2] - Y[x + d]), 'regv'); } }
      });
      if (!figer && cont[f].length) { // un corps ne pousse pas plus de `charge` fois son poids : l'effort s'étale (impulsion, réception)
        const Z = cont[f].filter(k => !k.prise); let tot = 0; cont[f].forEach((k, j) => { if (!k.prise) for (let d = 0; d < 3; d++) tot += Y[o + NX + j * 3 + d] * k.n[d]; });
        const lim = (opt.charge ?? 3.6) * G; if (Z.length && tot > lim) { const c = (w.charge ?? 6) / G; cont[f].forEach((k, j) => { if (!k.prise) for (let d = 0; d < 3; d++) T(o + NX + j * 3 + d, c * k.n[d]); }); res(c * (tot - lim), 'charge'); }
      }
      if (figer && b) for (let i = o; i < o + NX; i++) H.A[H.deb[i] + i] = 1;
    }
    return cout;
  }
  let lam = 1e-3, E = eval_(Y, true), Yb = Y; const iters = opt.iters ?? 40; let it = 0, calme = 0;
  for (; it < iters; it++) {
    if (!H.factoriser(lam)) { lam = Math.max(lam * 10, 1e-6); continue; }
    const dx = H.resoudre(g); let ok = false;
    for (const s of [1, 0.4]) { const Z = new Float64Array(N); for (let i = 0; i < N; i++) Z[i] = Yb[i] - s * dx[i]; const e = eval_(Z, false); if (e < E) { calme = (E - e) / E < 1e-3 ? calme + 1 : 0; Yb = Z; E = e; ok = true; break; } }
    lam = ok ? Math.max(lam * 0.35, 1e-8) : lam * 8;
    if (calme >= 3 || lam > 1e6) break;
    if (ok) eval_(Yb, true);
  }
  eval_(Yb, false);
  const X = new Float64Array(n * NX), forces = cont.map((Lc, f) => Lc.map((k, j) => ({ p: k.c.n, f: [0, 1, 2].map(d => Yb[base[f] + NX + j * 3 + d]) })));
  for (let f = 0; f < n; f++) for (let i = 0; i < NX; i++) X[f * NX + i] = Yb[base[f] + i];
  return { X, n, fps, cout: E, detail: { ...detail }, it, contacts: cont, forces };
}

/** Contrôle : avec ces positions, quelles forces d'appui faudrait-il ? Renvoie ce qui reste inexpliqué. */
export function controler(ref, opt = {}) {
  const S = resoudre(ref, { ...opt, figer: true, iters: 25 }), { X, n, fps } = S, dt2 = fps * fps, M = MASSES.map(([a, b, m, u]) => ({ a: I[a] * 3, b: I[b] * 3, m, u })).concat((opt.lest || []).map(l => ({ a: I[l.a] * 3, b: I[l.b] * 3, m: l.m, u: l.u, t0: l.t0, t1: l.t1 })));
  const err = [], charge = [];
  for (let f = 1; f < n - 1; f++) {
    const F = [0, 0, 0], Mo = [0, 0, 0], o = f * NX, c0 = [X[o], X[o + 1], X[o + 2]];
    for (const m of M) { if (f / fps < (m.t0 ?? -1) || f / fps > (m.t1 ?? 1e9)) continue; const p = [], a = []; for (let d = 0; d < 3; d++) { const q = k => X[k * NX + m.a + d] * (1 - m.u) + X[k * NX + m.b + d] * m.u; p[d] = q(f) - c0[d]; a[d] = (q(f - 1) + q(f + 1) - 2 * q(f)) * dt2 + (d === 1 ? G : 0); F[d] += m.m * a[d]; } for (let d = 0; d < 3; d++) { const e = (d + 1) % 3, r = (d + 2) % 3; Mo[d] += m.m * (p[e] * a[r] - p[r] * a[e]); } }
    let s = 0;
    S.contacts[f].forEach((k, j) => { const v = S.forces[f][j].f, p = cpos(X, o, k.c).map((x, d) => x - c0[d] - (k.prise ? 0 : k.n[d] * k.c.r)), fn = v[0] * k.n[0] + v[1] * k.n[1] + v[2] * k.n[2], g2 = !k.prise && fn < 0 ? [0, 0, 0] : v; s += Math.hypot(...g2); for (let d = 0; d < 3; d++) { const e = (d + 1) % 3, r = (d + 2) % 3; F[d] -= g2[d]; Mo[d] -= p[e] * g2[r] - p[r] * g2[e]; } });
    err.push([Math.hypot(...F) / G, Math.hypot(...Mo) / G]); charge.push(s / G);
  }
  const bon = err.filter(e => e[0] < 0.15 && e[1] < 0.03).length / err.length;
  return { possible: 100 * bon, force: err.reduce((s, e) => s + e[0], 0) / err.length, moment: 100 * err.reduce((s, e) => s + e[1], 0) / err.length, pic: Math.max(...charge), err, S };
}
