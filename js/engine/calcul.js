// Mouvements CALCULÉS (nouvelle base du 22/12/2026) : chaque animation est résolue à l'avance par outils/bio (équilibre des forces,
// appuis fixes, gravité pendant les vols, longueur des os constante), puis rangée dans js/calcul/<nom>.js. Le site ne fait que la relire.
// Si un fichier ne se charge pas (réseau), le lecteur retombe tout seul sur l'ancien calcul (skeleton.js) : jamais de page vide.
import { CALCULES } from '../calcul/index.js';
import { surfaceAt } from './skeleton.js';

export const POINTS = ['root', 'l1', 'l2', 'nb', 'hj', 'head', 'bt', 'shR', 'elR', 'wrR', 'fiR', 'hpR', 'knR', 'anR', 'heR', 'toR', 'shL', 'elL', 'wrL', 'fiL', 'hpL', 'knL', 'anL', 'heL', 'toL'];
// os et liaisons rigides (numéros des points)
const LIENS = [['l1', 'root'], ['l2', 'l1'], ['nb', 'l2'], ['hj', 'nb'], ['head', 'hj'], ['head', 'nb'], ['bt', 'root'], ['bt', 'l1'], ['shR', 'shL'], ['hpR', 'hpL'],
  ...['R', 'L'].flatMap(S => [['sh' + S, 'nb'], ['sh' + S, 'l2'], ['hp' + S, 'root'], ['hp' + S, 'l1'], ['fi' + S, 'wr' + S], ['he' + S, 'an' + S], ['to' + S, 'an' + S], ['to' + S, 'he' + S], ['wr' + S, 'el' + S], ['an' + S, 'kn' + S], ['el' + S, 'sh' + S], ['kn' + S, 'hp' + S]])].map(q => q.map(n => POINTS.indexOf(n)));
const RAYON = POINTS.map(p => (/^(kn|el)/.test(p) ? 0.03 : /^(wr|an)/.test(p) ? 0.025 : /^(fi|he|to)/.test(p) ? 0.01 : -1)); // tronc et tête : non concernés
const connus = new Set(CALCULES), prets = new Map(), encours = new Map();
let apres = null; // CrossFit : pose les charges tenues dans les mains
export const surDecodage = f => { apres = f; };
export const fichier = id => id.replaceAll('+', '__');

/** Suite de nombres : octets « varint » en base 64, écarts du 2e ordre (un mouvement régulier donne des petits nombres). */
function lire(txt, n, m, pas) {
  const s = atob(txt), out = new Float32Array(n * m); let i = 0;
  for (let c = 0; c < m; c++) {
    let a = 0, b = 0;
    for (let f = 0; f < n; f++) {
      let z = 0, d = 0, o; do { o = s.charCodeAt(i++); z |= (o & 127) << d; d += 7; } while (o > 127);
      const x = (z & 1 ? -(z + 1) / 2 : z / 2) + 2 * a - b; b = a; a = x; out[f * m + c] = x * pas;
    }
  }
  return out;
}
const unit = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); };
const vect = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

export function decoder(d) {
  const m = POINTS.length * 3, X = lire(d.X, d.n, m, 0.0005), H = lire(d.H, d.n, 6, 0.002), frames = [];
  // 30 → 60 images par seconde, courbe passant par toutes les images calculées (ralenti fluide)
  const val = (A, w, f, c, moitie) => {
    const g = i => A[Math.max(0, Math.min(d.n - 1, i)) * w + c];
    return moitie ? (9 * (g(f) + g(f + 1)) - g(f - 1) - g(f + 2)) / 16 : g(f);
  };
  for (let k = 0; k < 2 * d.n - 1; k++) {
    const f = k >> 1, moitie = k & 1, P = {};
    if (!moitie) POINTS.forEach((p, i) => { P[p] = [0, 1, 2].map(c => val(X, m, f, i * 3 + c, 0)); });
    else {
      // image intermédiaire : entre ses deux voisines, puis chaque OS reprend sa longueur en déplaçant ses bouts le moins possible.
      // Ses points ne descendent jamais plus bas que dans les deux images voisines (rien ne rentre dans le sol ou le matériel).
      const A = f * m, B = A + m, V = POINTS.map((p, q) => [0, 1, 2].map(c => val(X, m, f, q * 3 + c, 1)));
      const bas = POINTS.map((p, q) => Math.min(X[A + q * 3 + 1], X[B + q * 3 + 1]) - 0.002), fixe = POINTS.map((p, q) => Math.hypot(...[0, 1, 2].map(c => X[A + q * 3 + c] - X[B + q * 3 + c])) < 0.006);
      // mains et pieds : jamais sous la surface à l'endroit exact où ils passent (bord d'un tapis, plan incliné)
      POINTS.forEach((p, q) => {
        if (!/^(wr|fi|an|he|to)/.test(p)) return;
        const haut = o => X[o + q * 3 + 1] - surfaceAt(d.props, X[o + q * 3], X[o + q * 3 + 2]), y = surfaceAt(d.props, V[q][0], V[q][2]) + Math.min(haut(A), haut(B), 0.03) - 0.002;
        if (y > bas[q] && y - V[q][1] < 0.07) bas[q] = y;
      });
      const L = LIENS.map(([a, b]) => (Math.hypot(...[0, 1, 2].map(c => X[A + a * 3 + c] - X[A + b * 3 + c])) + Math.hypot(...[0, 1, 2].map(c => X[B + a * 3 + c] - X[B + b * 3 + c]))) / 2);
      const blocs = (d.props || []).filter(b => b.k === 'box' && !b.deco && b.h > 0.15);
      for (let it = 0; it < 25; it++) {
        LIENS.forEach(([a, b], n) => {
          const p = V[a], q = V[b], v = [p[0] - q[0], p[1] - q[1], p[2] - q[2]], l = Math.hypot(...v) || 1, ga = fixe[a] ? 0.02 : 1, gb = fixe[b] ? 0.02 : 1, e = (l - L[n]) / l / (ga + gb);
          for (let c = 0; c < 3; c++) { p[c] -= v[c] * e * ga; q[c] += v[c] * e * gb; }
        });
        if (it < 22) V.forEach((p, q) => { if (p[1] < bas[q]) p[1] = bas[q]; });
        // coin d'un bloc coupé entre deux images : le point ressort par la face la plus proche
        if (it < 23) for (const b of blocs) V.forEach((p, q) => {
          const r = RAYON[q]; if (r < 0) return; const g = p[0] - b.x0 + r, e = b.x1 + r - p[0], h = b.h + r - p[1];
          if (g <= 0 || e <= 0 || h <= 0 || p[2] < b.z0 || p[2] > b.z1 || p[1] < (b.y0 ?? 0)) return;
          const m = Math.min(g, e, h); if (m > 0.12) return;
          if (m === h) p[1] += h; else p[0] += m === e ? e : -g;
        });
      }
      POINTS.forEach((p, q) => { P[p] = V[q]; });
    }
    const fwd = unit([0, 1, 2].map(c => val(H, 6, f, c, moitie))), u = [3, 4, 5].map(c => val(H, 6, f, c, moitie)), dt = u[0] * fwd[0] + u[1] * fwd[1] + u[2] * fwd[2], up = unit(u.map((x, c) => x - dt * fwd[c]));
    frames.push({ t: k / 60, P, head: { fwd, up, right: vect(fwd, up) } });
  }
  const b = { frames, fps: 60, T: (d.n - 1) / 30, props: d.props, phases: d.phases, thumb: d.thumb, rope: d.rope };
  if (apres) apres(b, d);
  return b;
}

/** Mélange de deux poses : chaque os reprend sa longueur (mesurée sur `modele`), rien sous le sol. */
const EPAIS = { root: 0.1, l1: 0.085, l2: 0.085, nb: 0.07, hj: 0.06, head: 0.1, bt: 0.08, sh: 0.05, hp: 0.075, kn: 0.05, el: 0.035, an: 0.035, wr: 0.028, he: 0.022, to: 0.015, fi: 0.01 };
export function ajuster(P, modele) {
  const V = POINTS.map(p => P[p]), M = POINTS.map(p => modele[p]), bas = POINTS.map(p => EPAIS[p] ?? EPAIS[p.slice(0, 2)]);
  const L = LIENS.map(([a, b]) => Math.hypot(M[a][0] - M[b][0], M[a][1] - M[b][1], M[a][2] - M[b][2]));
  for (let it = 0; it < 40; it++) {
    LIENS.forEach(([a, b], n) => { const p = V[a], q = V[b], v = [p[0] - q[0], p[1] - q[1], p[2] - q[2]], l = Math.hypot(...v) || 1, e = (l - L[n]) / l / 2; for (let c = 0; c < 3; c++) { p[c] -= v[c] * e; q[c] += v[c] * e; } });
    if (it < 37) V.forEach((p, q) => { if (p[1] < bas[q]) p[1] = bas[q]; });
  }
  return P;
}

/** Résultat déjà chargé, ou null. */
export const resultat = id => prets.get(id) || null;

/** Charge les mouvements demandés (≈ 5 Ko chacun). Ne bloque jamais plus de `max` ms. */
export function charger(ids, max = 6000) {
  const l = [...new Set(ids)].filter(id => connus.has(id) && !prets.has(id)).map(id => {
    if (!encours.has(id)) encours.set(id, import(`../calcul/${fichier(id)}.js`).then(m => { prets.set(id, decoder(m.default)); }).catch(e => { encours.delete(id); console.warn('Mouvement', id, e); }));
    return encours.get(id);
  });
  if (!l.length) return Promise.resolve();
  let m; return Promise.race([Promise.all(l), new Promise(r => { m = setTimeout(r, max); })]).finally(() => clearTimeout(m));
}
/** Identifiants d'animation cités dans une fiche. */
export const animsDe = (...objs) => [...JSON.stringify(objs, (k, v) => (k === 'fam' ? undefined : v)).matchAll(/"anim":"([^"]+)"/g)].map(q => q[1]);
