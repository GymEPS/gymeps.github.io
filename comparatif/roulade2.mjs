// Roulade avant groupée, refaite de zéro (Opus 5.6, 21/12/2026).
// Le moteur du site n'est pas modifié : ce fichier calcule lui-même les images et les donne au même dessin 3D.
// Principe : appuis d'abord (pieds, mains, dos), corps ensuite. Les pieds et les mains posés sont des points fixes, le dos
// est une courbe ronde qui roule sans glisser ; les réglages ont été ajustés par un calcul d'équilibre (optimiser.mjs).
import { BODY } from '../js/engine/skeleton.js';
import REGLAGES from './reglages.mjs';

const D = Math.PI / 180, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const S5 = u => { u = clamp(u, 0, 1); return u * u * u * (u * (u * 6 - 15) + 10); };
const rot = (v, a) => { const c = Math.cos(a), s = Math.sin(a); return [v[0] * c + v[1] * s, -v[0] * s + v[1] * c]; }; // a > 0 = bascule vers l'avant
const add = (a, b) => [a[0] + b[0], a[1] + b[1]], sub = (a, b) => [a[0] - b[0], a[1] - b[1]], len = a => Math.hypot(a[0], a[1]);

/** Courbe lisse (vitesse ET accélération continues) passant par les points [t, v] ; vitesses imposées aux deux bouts. */
export function courbe(pts, v0 = 0, v1 = 0) {
  const n = pts.length, h = [], a = Array(n).fill(0), b = Array(n).fill(0), c = Array(n).fill(0), d = Array(n).fill(0);
  for (let i = 0; i < n - 1; i++) h.push(pts[i + 1][0] - pts[i][0]);
  b[0] = 1; d[0] = v0; b[n - 1] = 1; d[n - 1] = v1;
  for (let i = 1; i < n - 1; i++) { a[i] = h[i]; b[i] = 2 * (h[i - 1] + h[i]); c[i] = h[i - 1]; d[i] = 3 * (h[i] * (pts[i][1] - pts[i - 1][1]) / h[i - 1] + h[i - 1] * (pts[i + 1][1] - pts[i][1]) / h[i]); }
  for (let i = 1; i < n; i++) { const w = a[i] / b[i - 1]; b[i] -= w * c[i - 1]; d[i] -= w * d[i - 1]; }
  const m = Array(n); m[n - 1] = d[n - 1] / b[n - 1]; for (let i = n - 2; i >= 0; i--) m[i] = (d[i] - c[i] * m[i + 1]) / b[i];
  return t => {
    if (t <= pts[0][0]) return pts[0][1]; if (t >= pts[n - 1][0]) return pts[n - 1][1];
    let i = 0; while (t > pts[i + 1][0]) i++;
    const u = (t - pts[i][0]) / h[i], u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * pts[i][1] + (u3 - 2 * u2 + u) * h[i] * m[i] + (3 * u2 - 2 * u3) * pts[i + 1][1] + (u3 - u2) * h[i] * m[i + 1];
  };
}
const L = { ua: BODY.uarm, fa: BODY.farm, th: BODY.thigh, sh: BODY.shin };
/** Bras ou jambe à 2 segments : on donne la racine et le bout, on trouve le coude / genou (sens de pliage toujours naturel). */
function deux(A, C, l1, l2, sens, depasse) {
  let d = sub(C, A), dl = len(d); const mx = (l1 + l2) * 0.9995;
  if (dl > mx) { depasse.v += dl - mx; d = [d[0] * mx / dl, d[1] * mx / dl]; dl = mx; C = add(A, d); }
  if (dl < 0.09) { depasse.v += 0.09 - dl; dl = 0.09; }
  const x = (l1 * l1 - l2 * l2 + dl * dl) / (2 * dl), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)), u = [d[0] / len(d), d[1] / len(d)];
  return [[A[0] + u[0] * x - sens * u[1] * h, A[1] + u[1] * x + sens * u[0] * h], C];
}
const R_DOS = [0.085, 0.1, 0.095, 0.1, 0.105, 0.075, 0.06];

export const PARAMS = REGLAGES;
export function construire(p, fps = 60) {
  const T = p.T, tM = p.tM, tP = p.tP, tN = p.tN, tF = p.tF; // mains au sol, pieds quittent, nuque au sol, pieds au sol
  const angle = courbe([[0, 0], [tM * 0.5, p.th1], [tM, p.th2], [(tM + tN) / 2, p.th3], [tN, p.th4], [(tN + tF) / 2, p.th5], [tF, p.th6], [tF + (T - tF) * 0.35, p.th7], [tF + (T - tF) * 0.7, p.th8], [T, 360]]);
  const flex = courbe([[0, 0], [tM * 0.5, p.sp1], [tM, p.sp2], [(tM + tN) / 2, p.sp3], [tN, p.sp4], [(tN + tF) / 2, p.sp5], [tF, p.sp6], [tF + (T - tF) * 0.35, p.sp7], [tF + (T - tF) * 0.7, p.sp8], [T, 0]]);
  const cou = courbe([[0, 0], [tM * 0.5, p.nk1], [tM, p.nk2], [(tM + tN) / 2, p.nk3], [tN, p.nk4], [(tN + tF) / 2, p.nk5], [tF, p.nk6], [tF + (T - tF) * 0.4, p.nk7], [T, 0]]);
  const tronc = (t, root) => {
    const a = angle(t), f = flex(t), k = cou(t), a0 = a * D, a1 = (a + f * 0.45) * D, a2 = (a + f) * D, ah = (a + f + k) * D;
    const l1 = add(root, rot([0, 0.06], a0)), l2 = add(l1, rot([0, BODY.spine1], a1)), nb = add(l2, rot([0, BODY.spine2], a2)), hj = add(nb, rot([0, BODY.neck], ah)), head = add(hj, rot([0.012, 0.1], ah));
    const bt = add(root, rot([-0.05, -0.06], a0)), m2 = add(l2, rot([0, BODY.spine2 / 2], a2));
    return { a0, a1, a2, ah, root, l1, l2, nb, hj, head, bt, m2, hp: add(root, rot([0, -0.045], a0)), dos: [[bt, a0], [root, a0], [l1, a1], [l2, a2], [m2, a2], [nb, a2], [hj, ah]] };
  };
  // surface ronde du dos : points serrés entre les vertèbres
  const NS = 8;
  const surface = q => {
    const o = [], c = q.dos;
    for (let i = 0; i < c.length - 1; i++) for (let j = 0; j < NS; j++) {
      const u = j / NS, p0 = c[Math.max(0, i - 1)][0], p1 = c[i][0], p2 = c[i + 1][0], p3 = c[Math.min(c.length - 1, i + 2)][0], w = i === 0 ? 0 : 1;
      const cr = k => { const lin = p1[k] + (p2[k] - p1[k]) * u; const s = 0.5 * (2 * p1[k] + (p2[k] - p0[k]) * u + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * u * u + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * u ** 3); return lin + (s - lin) * w; };
      o.push([cr(0), cr(1), R_DOS[i] + (R_DOS[i + 1] - R_DOS[i]) * u, c[i][1] + (c[i + 1][1] - c[i][1]) * u]);
    }
    return o;
  };
  // ---- 1. le roulé : le dos touche le sol et ne glisse pas (calcul 4 fois plus fin que les images)
  const sub4 = 4, dt = 1 / fps / sub4;
  const n0 = Math.ceil(tN / dt), n1 = Math.floor(tF / dt) + 6;
  const roule = new Map(); let prev = null, x = 0;
  for (let i = n0 - 6; i <= n1; i++) {
    const q = tronc(i * dt, [0, 0]), s = surface(q);
    // point d'appui : moyenne pondérée des points les plus bas (évite que l'appui saute d'une vertèbre à l'autre)
    let y = Infinity; for (const c of s) y = Math.min(y, c[1] - c[2]);
    if (prev) {
      let w = 0, dx = 0;
      for (let k = 0; k < s.length; k++) { const e = Math.exp(-(prev.s[k][1] - prev.s[k][2] - prev.y) / 0.0015); const o = rot([0, 0], 0); void o; const da = s[k][3] - prev.s[k][3]; const v = s[k][0] - prev.s[k][0] - prev.s[k][2] * da; dx -= e * v; w += e; }
      x += dx / w;
    }
    prev = { s, y }; roule.set(i, [x, -y]);
  }
  const rl = t => { const f = t / dt, i = clamp(Math.floor(f), n0 - 6, n1 - 1), u = f - i, a = roule.get(i), b = roule.get(i + 1); return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]; };
  const vit = t => { const e = 2 * dt, a = rl(t - e), b = rl(t + e); return [(b[0] - a[0]) / 2 / e, (b[1] - a[1]) / 2 / e]; };
  // ---- 2. bassin : appel (pieds + mains) → roulé → relevé, raccordés en position et en vitesse
  const dx0 = p.xN - rl(tN)[0], RN = rl(tN), VN = vit(tN), RF = rl(tF), VF = vit(tF), debout = L.th + L.sh + 0.045 + 0.062 + 0.0;
  const X1 = courbe([[0, 0], [tM * 0.5, p.x1], [tM, p.x2], [(tM + tN) / 2, p.x3], [tN, p.xN]], 0, VN[0]);
  const Y1 = courbe([[0, debout], [tM * 0.5, p.y1], [tM, p.y2], [(tM + tN) / 2, p.y3], [tN, RN[1]]], 0, VN[1]);
  const cheville2 = RF[0] + dx0 + p.pied; // où les pieds se reposent
  const X2 = courbe([[tF, RF[0] + dx0], [tF + (T - tF) * 0.25, cheville2 + p.x5], [tF + (T - tF) * 0.55, cheville2 + p.x6], [T, cheville2]], VF[0], 0);
  const Y2 = courbe([[tF, RF[1]], [tF + (T - tF) * 0.25, p.y5], [tF + (T - tF) * 0.55, p.y6], [T, debout]], VF[1], 0);
  const bassin = t => t < tN ? [X1(t), Y1(t)] : t < tF ? add(rl(t), [dx0, 0]) : [X2(t), Y2(t)];
  // ---- 3. pieds : posés (pointe fixe, le talon peut se lever) ou libres
  const talon = courbe([[0, 0], [tM * 0.6, p.ta1], [tM, p.ta2], [(tM + tP) / 2, p.ta3], [tP, p.ta4], [tP + 0.2, 80]]);
  const talon2 = courbe([[tF - 0.12, -12], [tF, p.ta5], [tF + 0.2, 0], [T, 0]]);
  const chev = (tx, b) => { // le pied s'appuie sur la pointe (talon levé) ou sur le talon (pointe levée), jamais dans le tapis
    const an = add([tx, 0], rot([-0.15, 0.062], b * D)), bas = Math.min(an[1] + rot([-0.045, -0.037], b * D)[1] - 0.024, an[1] + rot([0.15, -0.045], b * D)[1] - 0.016);
    return bas < 0 ? [an[0], an[1] - bas] : an;
  };
  const hflex = courbe([[tP, p.h1], [tP + (tF - tP) * 0.4, p.h2], [tP + (tF - tP) * 0.75, p.h3], [tF + 0.1, p.h4]]);
  const genou = courbe([[tP, p.k1], [tP + (tF - tP) * 0.4, p.k2], [tP + (tF - tP) * 0.75, p.k3], [tF + 0.1, p.k4]]);
  const pointe = courbe([[tP, 60], [tP + (tF - tP) * 0.45, 35], [tF, 5]]);
  const polaire = (A, C, a) => { const v = rot(sub(C, A), -a); return [Math.atan2(v[0], -v[1]), len(v)]; }; // 0 = vers le bas du corps, + = vers l'avant
  const cart = (A, q, a) => add(A, rot([Math.sin(q[0]) * q[1], -Math.cos(q[0]) * q[1]], a));
  const pres = (a, ref) => { while (a - ref > Math.PI) a -= 2 * Math.PI; while (a - ref < -Math.PI) a += 2 * Math.PI; return a; };
  const melange = (q, r, w) => [q[0] + (pres(r[0], q[0]) - q[0]) * w, q[1] + (r[1] - q[1]) * w];
  const jambe = (t, q) => {
    // libre
    const hf = hflex(t) * D, kn = genou(t) * D;
    const an = add(add(q.hp, rot([Math.sin(hf) * L.th, -Math.cos(hf) * L.th], q.a0)), rot([Math.sin(hf - kn) * L.sh, -Math.cos(hf - kn) * L.sh], q.a0));
    const orientation = q.a0 - hf + kn + pointe(t) * D; // bascule du pied
    const w1 = 1 - S5((t - tP) / 0.16), w2 = S5((t - (tF - p.fp)) / p.fp);
    if (t <= tP) return { an: chev(0.15, talon(t)), b: talon(t) * D };
    if (t >= tF) return { an: chev(cheville2 + 0.15, talon2(t)), b: talon2(t) * D };
    let pol = polaire(q.hp, an, q.a0), b = orientation; pol[0] = pres(pol[0], 1.6);
    if (w1 > 0) { const c = chev(0.15, talon(t)); pol = melange(pol, polaire(q.hp, c, q.a0), w1); b += (pres(talon(t) * D, b) - b) * w1; }
    if (w2 > 0) { const c = chev(cheville2 + 0.15, talon2(t)); pol = melange(pol, polaire(q.hp, c, q.a0), w2); b += (pres(talon2(t) * D, b) - b) * w2; }
    return { an: cart(q.hp, pol, q.a0), b };
  };
  // ---- 4. mains : en l'air → posées au sol → sur les tibias → devant → en haut
  const tL = p.tL, tS = p.tS, tR = p.tR; // mains quittent le sol, saisissent les tibias, les lâchent
  const bras1 = courbe([[0, 176], [tM * 0.45, p.b1], [tM, p.b2]]), long1 = courbe([[0, 0.507], [tM * 0.45, 0.5], [tM, 0.5]]);
  const bras3 = courbe([[tR, p.b3], [tR + 0.22, p.b4], [tR + (T - tR) * 0.6, p.b5], [T, 176]]), long3 = courbe([[tR, 0.36], [tR + 0.22, 0.49], [tR + (T - tR) * 0.6, 0.503], [T, 0.507]]);
  const bras2 = courbe([[tL, p.b6], [tS, p.b7]]);
  const sol = [p.xM, 0.03], fen = 0.3;
  const main = (t, q, epaule, j) => {
    const tibia = () => { const k = j.kn, a = j.an, u = p.pt; const v = sub(a, k), n = [-v[1], v[0]], l = len(v); return add(add(k, [v[0] * u, v[1] * u]), [n[0] / l * 0.062 * j.s, n[1] / l * 0.062 * j.s]); };
    const P = C => polaire(epaule, C, q.a2);
    if (t < tM) { const w = S5((t - (tM - fen)) / fen); let r = [bras1(t) * D, long1(t)]; if (w > 0) r = melange(r, P(sol), w); return { wr: cart(epaule, r, q.a2), w }; }
    if (t <= tL) return { wr: sol, w: 1 };
    if (t < tS) { const u = (t - tL) / (tS - tL), a = P(sol), b = P(tibia()), m = [bras2(t) * D, 0.4]; let r = melange(a, m, S5(u / 0.7)); r = melange(r, b, S5((u - 0.3) / 0.7)); return { wr: cart(epaule, r, q.a2), w: 1 - S5(u / 0.4) }; }
    const w = 1 - S5((t - tR) / 0.24); let r = [bras3(t) * D, long3(t)]; if (w > 0) r = melange(r, P(tibia()), w);
    return { wr: cart(epaule, r, q.a2), w: 0, pr: w };
  };
  // ---- images
  const n = Math.round(T * fps) + 1, frames = [], depasse = { v: 0 }, angles = [];
  for (let i = 0; i < n; i++) {
    const t = Math.min(T, i / fps), q = tronc(t, bassin(t)), jb = jambe(t, q);
    const [kn, an] = deux(q.hp, jb.an, L.th, L.sh, 1, depasse); jb.an = an;
    let ep = add(q.nb, rot([BODY.shoulder[0], BODY.shoulder[1]], q.a2));
    const j = { kn, an, s: 1 };
    const elev = polaire(ep, main(t, q, ep, j).wr, q.a2)[0] / D; // l'épaule monte avec le bras
    ep = add(ep, rot([0, 0.035 * S5(((elev < -90 ? elev + 360 : elev) - 50) / 120)], q.a2));
    const m = main(t, q, ep, j), [el, wr] = deux(ep, m.wr, L.ua, L.fa, -1, depasse);
    // main : à plat au sol, ou enroulée sur le tibia, ou dans le prolongement de l'avant-bras
    const av = sub(wr, el), al = len(av) || 1; let dir = [av[0] / al, av[1] / al];
    if (m.w > 0) { const a = Math.atan2(dir[1], dir[0]), c = a + (pres(-0.08, a) - a) * m.w; dir = [Math.cos(c), Math.sin(c)]; }
    const fi = add(wr, [dir[0] * BODY.hand, dir[1] * BODY.hand]);
    if (fi[1] < 0.014) fi[1] = 0.014;
    const he = add(an, rot([-0.045, -0.037], jb.b)), to = add(an, rot([0.15, -0.045], jb.b));
    const P = {}, z3 = (v, z) => [v[0], v[1], z];
    for (const k of ['root', 'l1', 'l2', 'nb', 'hj', 'head']) P[k] = z3(q[k], 0);
    // écarts : coudes légèrement ouverts quand ils plient, genoux qui s'écartent à peine
    const plie = clamp(1 - len(sub(wr, ep)) / 0.51, 0, 1), saisie = t > tL && t < tR + 0.24 ? S5((t - tL) / (tS - tL)) * (1 - S5((t - tR) / 0.24)) : 0;
    const zw = 0.165 - saisie * 0.045;
    for (const [s, sg] of [['R', 1], ['L', -1]]) {
      P['sh' + s] = z3(ep, sg * 0.15); P['el' + s] = z3(el, sg * (0.16 + 0.07 * plie)); P['wr' + s] = z3(wr, sg * zw); P['fi' + s] = z3(fi, sg * (zw - 0.05 * saisie));
      P['hp' + s] = z3(q.hp, sg * 0.085); P['kn' + s] = z3(kn, sg * 0.09); P['an' + s] = z3(an, sg * 0.075); P['he' + s] = z3(he, sg * 0.07); P['to' + s] = z3(to, sg * 0.085);
    }
    const up = rot([0, 1], q.ah), fw = rot([1, 0], q.ah);
    frames.push({ t, P, head: { fwd: [fw[0], fw[1], 0], up: [up[0], up[1], 0], right: [0, 0, 1] } });
    const g = (A, B, C) => { const u = sub(B, A), v = sub(C, B); return Math.acos(clamp((u[0] * v[0] + u[1] * v[1]) / (len(u) * len(v) || 1), -1, 1)) / D; };
    angles.push({ genou: g(q.hp, kn, an), coude: g(ep, el, wr), hanche: pres(polaire(q.hp, kn, q.a0)[0], 1.2) / D, bras: elev });
  }
  const phases = [
    { t: 0, label: 'Départ debout, bras en haut' }, { t: tM * 0.45, label: 'S’accroupir, bras devant' }, { t: tM, label: 'Mains à plat au sol, largeur des épaules' },
    { t: (tM + tP) / 2, label: 'Pousser sur les jambes, menton sur la poitrine' }, { t: tN - 0.04, label: 'Les bras amortissent, la nuque se pose' }, { t: tS - 0.08, label: 'Rouler en boule, dos rond' },
    { t: tF, label: 'Pieds près des fesses, bras devant' }, { t: tF + (T - tF) * 0.45, label: 'Se relever sans les mains' }, { t: T - 0.12, label: 'Finir debout, bras en haut' }];
  return { frames, fps, T, props: [], phases, thumb: (tN + tF) / 2, depasse: depasse.v, angles, temps: { tM, tP, tN, tL, tS, tF, tR } };
}
export const roulade2 = () => construire(PARAMS);
