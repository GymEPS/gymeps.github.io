// Ajuste les réglages de la nouvelle roulade : node comparatif/optimiser.mjs [secondes]
// Il cherche un mouvement équilibré (le poids passe par les appuis), fluide, sans traversée, tête protégée, articulations dans leurs limites.
import { writeFileSync } from 'node:fs';
import { construire, PARAMS } from './roulade2.mjs';
import { analyse, appuis } from './mesures.mjs';
const noms = Object.keys(PARAMS), base = { ...PARAMS };
const ech = k => (/^(th|sp|nk|ta|h\d|k\d|b\d)/.test(k) ? 8 : /^[xy]|pied/.test(k) ? 0.04 : k === 'pt' ? 0.05 : 0.05);
const D2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const seg = (p, a, b) => { const d = [b[0] - a[0], b[1] - a[1]], u = Math.max(0, Math.min(1, ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]) / (d[0] * d[0] + d[1] * d[1] || 1))); return D2(p, [a[0] + d[0] * u, a[1] + d[1] * u]); };
export function cout(p, detail) {
  const c = {}; const plus = (k, v) => (c[k] = (c[k] || 0) + v);
  for (const [a, b, d] of [['tM', 'tP', 0.25], ['tP', 'tN', 0.03], ['tN', 'tL', 0.08], ['tL', 'tS', 0.14], ['tS', 'tF', 0.12], ['tF', 'T', 0.85]]) if (p[b] - p[a] < d) plus('temps', 50 * (d - (p[b] - p[a])));
  if (p.tR < p.tF - 0.02) plus('temps', 30 * (p.tF - 0.02 - p.tR)); if (p.tR > p.tF + 0.1) plus('temps', 30 * (p.tR - p.tF - 0.1));
  if (p.T > 3.2) plus('temps', 20 * (p.T - 3.2)); if (p.tM < 0.75) plus('temps', 30 * (0.75 - p.tM)); if (p.fp < 0.14) plus('temps', 50 * (0.14 - p.fp)); if (p.tN - p.tM > 0.75) plus('temps', 20 * (p.tN - p.tM - 0.75));
  if (c.temps > 8) return 1e4 + c.temps;
  const b = construire(p), F = b.frames, n = F.length, A = analyse(b);
  plus('portee', b.depasse * 18);
  for (let i = 0; i < n; i++) {
    const P = F[i].P, a = A[i], t = F[i].t, g = b.angles[i];
    plus('equilibre', Math.min(a.ecart, 0.5) ** 2 * 60 + Math.min(a.ecart, 0.5) * 1.2); if (a.vol) plus('vol', 0.25);
    if (a.v[0] < -0.02) plus('recul', (-0.02 - a.v[0]) * 0.5);
    for (const q of appuis(P)) { if (q.cl < 0) plus('sol', -q.cl * 45); if (q.n === 'tête' && q.cl < 0.004) plus('tete', (0.004 - q.cl) * 60); if ((q.n === 'coude' || q.n === 'genou') && q.cl < 0.01) plus('coude', (0.01 - q.cl) * 30); }
    // chignon et sommet du crâne
    const h = F[i].head, bun = [P.head[0] + h.up[0] * 0.05 - h.fwd[0] * 0.1, P.head[1] + h.up[1] * 0.05 - h.fwd[1] * 0.1]; if (bun[1] < 0.035) plus('sol', (0.035 - bun[1]) * 6);
    // cuisses / ventre, genoux / visage, bras / jambes
    for (const [x, y] of [['root', 'l1'], ['l1', 'l2'], ['l2', 'nb']]) { const d = seg(P.knR, P[x], P[y]); if (d < 0.145) plus('traverse', (0.145 - d) * 10); }
    { const d = D2(P.knR, P.head); if (d < 0.135) plus('traverse', (0.135 - d) * 12); }
    { const mt = [(P.knR[0] + P.hpR[0]) / 2, (P.knR[1] + P.hpR[1]) / 2], d = seg(mt, P.l1, P.l2); if (d < 0.13) plus('traverse', (0.13 - d) * 8); }
    if (g.genou > 146) plus('limite', (g.genou - 146) * 0.02); if (g.coude > 140) plus('limite', (g.coude - 140) * 0.02); if (g.hanche > 132) plus('limite', (g.hanche - 132) * 0.02); if (g.hanche < -8) plus('limite', (-8 - g.hanche) * 0.02);
  }
  const fps = b.fps;
  for (const [k, w] of [['root', 1], ['head', 0.7], ['nb', 0.7], ['knR', 0.6], ['anR', 0.5], ['elR', 0.4], ['wrR', 0.4]]) for (let i = 2; i < n - 2; i++) for (const j of [0, 1]) {
    const q = m => F[i + m].P[k][j], ac = (q(1) - 2 * q(0) + q(-1)) * fps * fps, je = (q(2) - 2 * q(1) + 2 * q(-1) - q(-2)) / 2 * fps ** 3;
    plus('fluide', w * (ac * ac * 1.2e-5 + Math.min(je * je, 4e6) * 1.2e-8));
  }
  // rester en boule serrée pendant le roulé ; dos vraiment rond ; mains devant les épaules à la pose
  for (let i = 0; i < n; i++) { const t = F[i].t; if (t > p.tN + 0.17 && t < p.tF) { const g = b.angles[i]; if (g.genou < 125) plus('groupe', (125 - g.genou) * 0.05); if (g.hanche < 112) plus('groupe', (112 - g.hanche) * 0.05); } }
  // mains : arrivent d'au-dessus et ne glissent pas ; nuque juste devant les mains ; avant-bras debout ; bras devant pour se relever
  for (let i = 1; i < n; i++) {
    const P = F[i].P, Q = F[i - 1].P, t = F[i].t;
    for (const [k, h] of [['wrR', 0.05], ['fiR', 0.03], ['toR', 0.03]]) { const y = Math.min(P[k][1], Q[k][1]); if (y < h) plus('glisse', Math.abs(P[k][0] - Q[k][0]) * 14); }
    // cheville : le tibia ne peut pas se pencher de plus de 38° sur un pied à plat → il faut lever le talon
    { const lev = Math.atan2(P.heR[1] - P.toR[1] - 0.008, P.toR[0] - P.heR[0]) * 180 / Math.PI, tib = Math.atan2(P.knR[0] - P.anR[0], P.knR[1] - P.anR[1]) * 180 / Math.PI;
      if (t < p.tP || t > p.tF) { const x = tib - lev; if (x > 38) plus('cheville', (x - 38) * 0.02); if (x < -48) plus('cheville', (-48 - x) * 0.02); if (lev > 72) plus('cheville', (lev - 72) * 0.03); } }
    if (t > p.tN - 0.15 && t < p.tF && A[i].v[0] < 0.95) plus('elan', (0.95 - A[i].v[0]) * 1.2);
    if (t > p.tF + 0.06 && t < p.T - 0.35 && P.nb[0] < P.root[0] + 0.08) plus('buste', (P.root[0] + 0.08 - P.nb[0]) * 5);
    if (t < p.tM && P.wrR[1] < 0.35 && P.wrR[0] < p.xM - 0.04) plus('mains', (p.xM - 0.04 - P.wrR[0]) * 4);
    if (t > p.tN - 0.05 && t < p.tS && P.elR[1] < 0.13) plus('mains', (0.13 - P.elR[1]) * 6);
    if (t > p.tF + 0.12 && t < p.T - 0.3) { if (P.wrR[1] < P.shR[1] - 0.12) plus('bras', (P.shR[1] - 0.12 - P.wrR[1]) * 1.5); if (P.wrR[0] < P.shR[0] + 0.25) plus('bras', (P.shR[0] + 0.25 - P.wrR[0]) * 1.5); }
    if (t > p.tM && t < p.tN && P.shR[0] > p.xM + 0.24) plus('nuque', (P.shR[0] - p.xM - 0.24) * 5);
    if (t > p.tS && t < p.tF && P.wrR[1] < 0.09) plus('mains', (0.09 - P.wrR[1]) * 5);
  }
  { const P = F[Math.round(p.tN * fps)].P, d = P.nb[0] - p.xM; if (d > 0.22) plus('nuque', (d - 0.22) * 150); if (d < 0.05) plus('nuque', (0.05 - d) * 150); }
  if (p.tL - p.tN > 0.16) plus('mains', (p.tL - p.tN - 0.16) * 60);
  for (const k of ['sp3', 'sp4', 'sp5']) if (p[k] < 62) plus('style', (62 - p[k]) * 0.05); else if (p[k] > 88) plus('style', (p[k] - 88) * 0.2);
  for (const k of ['nk3', 'nk4', 'nk5']) if (p[k] > 66) plus('style', (p[k] - 66) * 0.2);
  if (p.xM < 0.42) plus('style', (0.42 - p.xM) * 60); if (p.pt < 0.45 || p.pt > 0.8) plus('style', 5);
  for (const k of noms) plus('depart', ((p[k] - base0[k]) / ech(k)) ** 2 * 0.012);
  const s = Object.values(c).reduce((a, b) => a + b, 0);
  if (detail) return [s, c]; return Number.isFinite(s) ? s : 1e5;
}
const base0 = base;
if (process.argv[1]?.includes('optimiser')) {
  const dur = +(process.argv[2] || 45) * 1000, sortie = process.argv[4] || './reglages.mjs', N = noms.length, lam = 28, mu = 12, w = Array.from({ length: mu }, (_, i) => Math.log(mu + 0.5) - Math.log(i + 1)), sw = w.reduce((a, b) => a + b), W = w.map(x => x / sw), mueff = 1 / W.reduce((a, b) => a + b * b, 0);
  let seed = +(process.argv[3] || 7); const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }, gs = () => Math.sqrt(-2 * Math.log(rnd())) * Math.cos(2 * Math.PI * rnd());
  let m = noms.map(k => base[k] / ech(k)), sig = 0.35, C = Array(N).fill(1), ps = Array(N).fill(0), pc = Array(N).fill(0);
  const cs = (mueff + 2) / (N + mueff + 5), cc = 4 / (N + 4), c1 = (2 / ((N + 1.3) ** 2 + mueff)) * (N + 2) / 3, cmu = Math.min(1 - c1, (2 * (mueff - 2 + 1 / mueff) / ((N + 2) ** 2 + mueff)) * (N + 2) / 3), ds = 1 + cs, chi = Math.sqrt(N) * (1 - 1 / (4 * N));
  const obj = v => Object.fromEntries(noms.map((k, i) => [k, v[i] * ech(k)]));
  let best = [cout(base), m]; console.log('départ', cout(base, true)); const t0 = Date.now(); let g = 0;
  while (Date.now() - t0 < dur) {
    const pop = []; for (let i = 0; i < lam; i++) { const z = Array.from({ length: N }, gs), v = m.map((x, j) => x + sig * Math.sqrt(C[j]) * z[j]); pop.push([cout(obj(v)), v, z]); }
    pop.sort((a, b) => a[0] - b[0]); if (pop[0][0] < best[0]) best = [pop[0][0], pop[0][1]];
    const zm = m.map((_, j) => W.reduce((s, wi, i) => s + wi * pop[i][2][j], 0));
    m = m.map((x, j) => x + sig * Math.sqrt(C[j]) * zm[j]); ps = ps.map((x, j) => (1 - cs) * x + Math.sqrt(cs * (2 - cs) * mueff) * zm[j]);
    pc = pc.map((x, j) => (1 - cc) * x + Math.sqrt(cc * (2 - cc) * mueff) * Math.sqrt(C[j]) * zm[j]);
    C = C.map((x, j) => (1 - c1 - cmu) * x + c1 * pc[j] ** 2 + cmu * W.reduce((s, wi, i) => s + wi * x * pop[i][2][j] ** 2, 0));
    sig *= Math.exp((cs / ds) * (Math.hypot(...ps) / chi - 1)); if (++g % 400 === 0) console.log(g, best[0].toFixed(2), sig.toFixed(3));
  }
  const p = obj(best[1]); console.log('fin', cout(p, true));
  writeFileSync(new URL(sortie, import.meta.url), '// Réglages trouvés par optimiser.mjs (temps en s, angles en degrés, distances en m)\nexport default ' + JSON.stringify(Object.fromEntries(noms.map(k => [k, +p[k].toFixed(4)])), null, 1) + ';\n');
}
