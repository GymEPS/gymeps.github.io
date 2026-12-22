// Briques de mouvement réutilisées par toutes les figures (angles vus de profil, voir W() dans pose.js).
// Chaque brique renvoie une liste d'images clés commençant à t = 0 ; on les assemble avec chain().
import { KW, chain } from './pose.js';

export const HANDS = ['handR', 'handL'];
export const FEET = ['footR', 'footL'];
export const ALL4 = [...HANDS, ...FEET];
export const up = T => 180 - T; // bras alignés avec le buste (au-dessus de la tête)

export const ST = { lean: 0, T: 0, th: 0, sn: 0, ar: 0, fa: 8, sha: 6, hpa: 0, nk: 0, an: 0, ff: 1, hf: 0, wr: 0, yaw: 0, roll: 0 };
export const ST_UP = { ...ST, ar: 178, fa: 178, sha: 10 };

/** Debout bras en haut → fente avant jambe gauche, bras dans le prolongement du dos. */
export const toLunge = (o = {}) => [
  KW(0, { ...ST_UP, ...o }, { label: 'Départ debout, bras en haut', plant: FEET }),
  KW(0.22, { ...ST_UP, T: 2, thL: 42, snL: -22, thR: -6, snR: -6, ...o }, { plant: ['footR'] }),
  KW(0.5, { ...ST_UP, T: 4, thL: 52, snL: -8, thR: -24, snR: -24, anR: 25, fR: 0.5, ...o }, { label: 'Grande fente avant, regard vers les mains', plant: ['footL'], garde: ['footR'] }), // un VRAI pas : le pied arrière reste, l'autre avance et se pose
];

/** De la fente à l'ATR (appui tendu renversé), mains fixées au sol. */
export const lungeToATR = (o = {}) => [
  KW(0, { lean: 0, T: 4, thL: 52, snL: -8, thR: -24, snR: -24, ar: 176, fa: 176, anR: 25, fR: 0.5, fL: 1, ...o }),
  KW(0.32, { lean: 62, T: 82, thL: 62, snL: -12, thR: -78, snR: -78, ar: up(82), fa: up(82), wr: 70, anR: 40, fR: 0, nk: -10, ...o }, { label: 'Poser les mains loin devant, bras tendus' }),
  KW(0.55, { lean: 108, T: 122, thL: 32, snL: -14, thR: -132, snR: -132, ar: up(122), fa: up(122), wr: 85, hf: 1, anR: 55, nk: -22, ...o }, { label: 'Lancer la jambe arrière tendue', plant: HANDS, garde: ['footL'] }),
  KW(0.85, { lean: 160, T: 168, thL: -96, snL: -96, thR: -170, snR: -170, ar: up(168), fa: up(168), anL: 50, fL: 0, an: 55, ...o }),
  KW(1.1, { lean: 180, T: 180, th: -180, sn: -180, ar: 0, fa: 0, an: 50, ff: 0, hf: 1, wr: 88, nk: -24, ...o }, { label: 'ATR : corps aligné et gainé, jambes serrées' }),
];

/** Retour de l'ATR vers la fente : exactement la montée à l'envers. Le premier pied se pose près des mains et devient le pied AVANT, l'autre jambe se pose derrière. */
export const atrToLunge = (o = {}) => [
  KW(0, { lean: 180, T: 180, th: -180, sn: -180, ar: 0, fa: 0, an: 50, ff: 0, hf: 1, wr: 88, nk: -24, ...o }),
  KW(0.4, { lean: 158, T: 166, thR: -110, snR: -110, thL: -178, snL: -178, ar: up(166), fa: up(166), ...o }, { label: 'Redescendre une jambe après l’autre' }),
  KW(0.82, { lean: 110, T: 124, thR: 30, snR: -14, thL: -132, snL: -132, fR: 0.6, anR: 5, ar: up(124), fa: up(124), nk: -20, ...o }, { plant: [...HANDS, 'footR'] }),
  KW(1.14, { lean: 62, T: 80, thR: 60, snR: -12, thL: -80, snL: -80, anR: 0, fR: 1, anL: 45, fL: 0, ar: up(80), fa: up(80), hf: 0, wr: 40, nk: -5, ...o }, { plant: ['footR'], garde: HANDS }),
  KW(1.58, { ...ST_UP, T: 4, thR: 52, snR: -8, thL: -24, snL: -24, anL: 25, fL: 0.5, ...o }, { plant: FEET }),
  KW(1.85, { ...ST_UP, T: 2, thR: 12, snR: -4, thL: 8, snL: -42, anL: 20, fL: 0, ...o }, { plant: ['footR'] }), // le pied arrière vient rejoindre l'autre
];

/** Debout bras en haut (petite tenue finale). */
export const finish = (dt = 0.5, o = {}, label = 'Finir debout, bras en haut') => [
  KW(0, {}),
  KW(dt, { ...ST_UP, ...o }, { label }),
];

/** Préparation d'un saut sur deux pieds : flexion, bras en arrière. */
export const crouch = (o = {}) => [
  KW(0, { ...ST, ar: 10, fa: 20, ...o }, { label: 'Départ debout' }),
  KW(0.4, { ...ST, lean: 22, T: 30, th: 75, sn: -30, ar: -45, fa: -40, ff: 1, ...o }, { label: 'Fléchir, bras en arrière' }),
];
/** Impulsion : extension complète, bras lancés vers le haut. */
export const takeoff = (o = {}) => KW(0.22, { ...ST, lean: 0, T: 0, th: 0, sn: 0, ar: 175, fa: 175, an: 40, ff: 0, ...o }, { label: 'Impulsion : pousser fort, bras vers le haut' });
/** Réception : les pieds touchent jambes presque tendues (fin du vol), puis on amortit au sol par une petite flexion (genoux ≈ 35°, pas un accroupi), bras devant (« réception corrigée »). */
export const landing = (t, o = {}) => [
  KW(t, { ...ST, lean: 4, T: 6, th: 14, sn: -2, ar: 120, fa: 120, an: 12, ff: 0.7, ...o }, { label: 'Réception : amortir, bras devant', land: true }),
  KW(t + 0.2, { ...ST, lean: 8, T: 12, th: 30, sn: -6, ar: 95, fa: 95, an: 0, ff: 1, ...o }), // PETITE flexion (Gabin 03/12/2026) : on amortit, on ne s'accroupit pas
];

/**
 * Course d'élan (n foulées, impair : le dernier appui est le pied droit) puis sursaut. Réécrite le 21/12/2026 avec de vrais appuis :
 * chaque pied se pose devant le bassin, reste FIXE (plant … garde), pousse derrière, puis courte suspension.
 * pied: false → sursaut d'un pied vers DEUX pieds (saltos, saut de l'ange) ; true → retombée sur le MÊME pied, genou gauche levé, puis fente (roue, rondade, saut de mains).
 */
export function runHurdle(n = 3, { pied = false } = {}) {
  const bras = R => (R ? { arR: -40, faR: -10, arL: 40, faL: 100 } : { arR: 40, faR: 100, arL: -40, faL: -10 });
  const keys = [KW(0, { ...ST, ar: 5, fa: 20, x: 0 }, { label: 'Élan (quelques pas)', drive: true, plant: FEET, course: true }),
    KW(0.3, { ...ST, x: 0.2, lean: 8, T: 10, thL: -14, snL: -32, anL: 25, fL: 0, thR: 42, snR: -15, anR: 10, fR: 0, ...bras(true) }, { plant: [], garde: ['footL'] })];
  let t = 0.38, xf = 0.55;
  for (let i = 0; i < n; i++) {
    const R = i % 2 === 0, S = R ? 'R' : 'L', V = R ? 'L' : 'R', d = 0.2, fin = i === n - 1;
    keys.push(KW(t, { ...ST, x: xf - 0.2, lean: 6, T: 8, ['th' + S]: 24, ['sn' + S]: 4, ['f' + S]: 0.8, ['an' + S]: 0, ['th' + V]: -14, ['sn' + V]: -72, ['an' + V]: 40, ['f' + V]: 0, ...bras(!R) }, { plant: ['foot' + S] }));
    t += d; xf += 0.95 * (i ? 1 : 0.92);
    if (!fin) keys.push(KW(t, { ...ST, x: xf - 0.67, lean: 8, T: 10, ['th' + S]: -18, ['sn' + S]: -40, ['f' + S]: 0, ['an' + S]: 35, ['th' + V]: 45, ['sn' + V]: -18, ['an' + V]: 5, ['f' + V]: 0, ...bras(R) }, { plant: [], garde: ['foot' + S] }));
    t += fin ? 0 : 0.09;
  }
  const x = xf - 0.72;
  keys.push(KW(t, { ...ST, x, lean: 2, T: 4, thL: 64, snL: -4, thR: -14, snR: -18, an: 45, ar: 150, fa: 165, ff: 0 }, { label: 'Sursaut : grand saut vers l’avant, bras en haut', course: false, fly: pied ? 0.62 : 0.85, plant: [] }));
  if (pied) {
    keys.push(KW(t + 0.15, { ...ST, lean: 0, T: 0, thL: 60, snL: 0, thR: 4, snR: -4, an: 40, ar: 176, fa: 176, ff: 0 }));
    keys.push(KW(t + 0.3, { ...ST_UP, lean: 2, T: 2, thR: 14, snR: 0, thL: 58, snL: 0, anL: 40, fL: 0, anR: 5, fR: 0.8 }, { land: true, drive: false, plant: ['footR'], label: 'Se recevoir sur le même pied, bras en haut' }));
  } else {
    keys.push(KW(t + 0.18, { ...ST, lean: 0, T: 0, thL: 30, snL: 10, thR: 0, snR: 0, an: 45, ar: 176, fa: 176, ff: 0 }));
    keys.push(KW(t + 0.36, { ...ST_UP, lean: 2, T: 5, th: 20, sn: 4, ar: 172, fa: 172, an: 15, ff: 0.7 }, { land: true, drive: false, plant: FEET, label: '« Se grandir », bras alignés avec le dos' }));
  }
  return keys;
}

export const seq = chain;
