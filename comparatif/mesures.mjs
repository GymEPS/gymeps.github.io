// Mesures appliquées de la même façon aux deux roulades, à partir des seules positions des articulations.
import { BODY } from '../js/engine/skeleton.js';
const mix = (a, b, u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
// Répartition des masses du corps (part du poids total, position du centre de masse le long du segment)
const MASS = [['root', 'l1', 0.142, 0], ['l1', 'l2', 0.139, 0.5], ['l2', 'nb', 0.16, 0.5], ['hj', 'head', 0.069, 1]];
for (const S of ['R', 'L']) MASS.push(['sh' + S, 'el' + S, 0.027, 0.5], ['el' + S, 'wr' + S, 0.016, 0.45], ['wr' + S, 'fi' + S, 0.006, 0.4],
  ['hp' + S, 'kn' + S, 0.142, 0.41], ['kn' + S, 'an' + S, 0.043, 0.44], ['an' + S, 'to' + S, 0.014, 0.4]);
const M = MASS.reduce((s, m) => s + m[2], 0);
export function com(P) { const c = [0, 0, 0]; for (const [a, b, m, u] of MASS) { const p = mix(P[a], P[b], u); for (let i = 0; i < 3; i++) c[i] += p[i] * m / M; } return c; }

// points d'appui possibles : [nom, position, rayon]
export function appuis(P) {
  const out = [];
  for (const S of ['R', 'L']) out.push(['pied', P['to' + S], 0.016], ['pied', P['he' + S], 0.024], ['main', P['fi' + S], 0.012], ['main', P['wr' + S], 0.028],
    ['genou', P['kn' + S], 0.05], ['coude', P['el' + S], 0.036]);
  out.push(['tête', P.head, 0.1], ['nuque', P.nb, 0.075], ['nuque', mix(P.nb, P.hj, 0.5), 0.065], ['haut du dos', mix(P.l2, P.nb, 0.5), 0.105], ['haut du dos', P.l2, 0.1],
    ['bas du dos', mix(P.l1, P.l2, 0.5), 0.095], ['bas du dos', P.l1, 0.095], ['fesses', P.root, 0.1]);
  const up = [P.l1[0] - P.root[0], P.l1[1] - P.root[1]], l = Math.hypot(...up) || 1, u = [up[0] / l, up[1] / l];
  out.push(['fesses', [P.root[0] - 0.06 * u[0] - 0.05 * u[1], P.root[1] - 0.06 * u[1] + 0.05 * u[0], 0], 0.085]);
  return out.map(([n, p, r]) => ({ n, x: p[0], cl: p[1] - r }));
}
const G = [0.0044, 0.054, 0.2420, 0.3991, 0.2420, 0.054, 0.0044];
export const lisse = (v, times = 1) => { for (let k = 0; k < times; k++) v = v.map((_, i) => { let s = 0; for (let j = -3; j <= 3; j++) s += G[j + 3] * v[Math.max(0, Math.min(v.length - 1, i + j))]; return s; }); return v; };
const der = (v, fps) => v.map((_, i) => (v[Math.min(v.length - 1, i + 1)] - v[Math.max(0, i - 1)]) * fps / (Math.min(v.length - 1, i + 1) - Math.max(0, i - 1)));

/** Série par image : centre de gravité, point où passe le poids (en tenant compte de l'élan), zone d'appui, écart entre les deux. */
export function analyse(b) {
  const F = b.frames, fps = b.fps, n = F.length;
  const C = F.map(f => com(f.P));
  const cx = lisse(C.map(c => c[0]), 3), cy = lisse(C.map(c => c[1]), 3);
  const vx = der(cx, fps), vy = der(cy, fps), ax = der(vx, fps), ay = der(vy, fps);
  // moment cinétique autour du centre de gravité (plan de profil), par unité de masse
  const pts = MASS.map(([a, bb, m, u]) => F.map(f => mix(f.P[a], f.P[bb], u)));
  let H = new Array(n).fill(0);
  MASS.forEach(([, , m], k) => {
    const x = lisse(pts[k].map(p => p[0]), 3), y = lisse(pts[k].map(p => p[1]), 3), ux = der(x, fps), uy = der(y, fps);
    for (let i = 0; i < n; i++) H[i] += (m / M) * ((x[i] - cx[i]) * (uy[i] - vy[i]) - (y[i] - cy[i]) * (ux[i] - vx[i]));
  });
  const dH = der(lisse(H, 2), fps);
  const out = [];
  for (let i = 0; i < n; i++) {
    const A = appuis(F[i].P).filter(a => a.cl < 0.012);
    const g = Math.max(2, 9.81 + ay[i]);
    const zmp = cx[i] - (cy[i] * ax[i]) / g - dH[i] / g;
    const x0 = A.length ? Math.min(...A.map(a => a.x)) : NaN, x1 = A.length ? Math.max(...A.map(a => a.x)) : NaN;
    const ecart = A.length ? Math.max(0, x0 - zmp, zmp - x1) : 0;
    out.push({ t: F[i].t, com: [cx[i], cy[i]], v: [vx[i], vy[i]], a: [ax[i], ay[i]], zmp, x0, x1, ecart, noms: [...new Set(A.map(a => a.n))], vol: !A.length });
  }
  return out;
}
export function resume(b) {
  const A = analyse(b), F = b.frames, n = F.length, fps = b.fps;
  const P0 = F[0].P;
  let glisse = 0; // glissement (cm) des mains et des pieds pendant qu'ils touchent le sol
  for (const [k, r] of [['wrR', 0.028], ['toR', 0.016]]) for (let i = 1; i < n; i++) {
    const p = F[i - 1].P[k], q = F[i].P[k];
    if (p[1] - r < 0.012 && q[1] - r < 0.012) glisse += Math.abs(q[0] - p[0]) * 100;
  }
  let trav = 0; for (const f of F) for (const a of appuis(f.P)) trav = Math.max(trav, -a.cl * 100);
  // pic d'accélération des articulations
  let pic = 0, rms = 0, cnt = 0;
  for (const k of ['root', 'head', 'knR', 'anR', 'elR', 'wrR', 'l2']) {
    const x = lisse(F.map(f => f.P[k][0]), 1), y = lisse(F.map(f => f.P[k][1]), 1);
    const jx = der(der(der(x, fps), fps), fps), jy = der(der(der(y, fps), fps), fps);
    for (let i = 3; i < n - 3; i++) { const j = Math.hypot(jx[i], jy[i]); rms += j * j; cnt++; pic = Math.max(pic, j); }
  }
  const ordre = []; let mainsDeb = null, mainsFin = null, tete = 0;
  for (const a of A) {
    for (const x of a.noms) if (!ordre.some(o => o.n === x)) ordre.push({ n: x, t: a.t });
    if (a.noms.includes('main')) { mainsDeb ??= a.t; mainsFin = a.t; }
    if (a.noms.includes('tête')) tete += 1 / fps;
  }
  let recul = 0; for (const a of A) recul = Math.min(recul, a.v[0]);
  return {
    duree: b.T, equilibre: 100 * A.filter(a => a.ecart < 0.03).length / n, ecartMoy: 100 * A.reduce((s, a) => s + a.ecart, 0) / n, ecartMax: 100 * Math.max(...A.map(a => a.ecart)),
    glisse, trav, jerk: Math.sqrt(rms / cnt), jerkPic: pic, mainsDeb, mainsFin, tete, recul, ordre: ordre.map(o => `${o.n}@${o.t.toFixed(2)}`).join(' > '),
    avance: F[n - 1].P.anR[0] - P0.anR[0],
  };
}
void BODY;
