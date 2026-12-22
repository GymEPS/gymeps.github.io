// Le ROULÉ de référence : tiré de la roulade avant validée par Gabin le 21/12/2026 (outils/bio/extraire-roulade.mjs).
// À réutiliser pour TOUTE figure qui roule vers l'avant (roulade, ATR-roulade, saut de l'ange…) : dos rond, mains sur les tibias, relevé sans les mains.
// [temps depuis la nuque au sol, bascule du bassin, lombaires, dorsales, cou, hanche, genou, pointe, bras, coude, poignet]
import { K } from './pose.js';
const T = [
  [0, 141, 35, 42, 64, 83, 28, 30, 82, 126, 90], [0.12, 173, 29, 35, 45, 109, 111, 44, 95, 112, 60], [0.24, 202, 25, 30, 32, 115, 129, 26, 56, 74, 0],
  [0.36, 238, 27, 33, 38, 112, 134, 12, 50, 68, 0], [0.49, 287, 31, 38, 40, 118, 143, 0, 68, 39, 0], [0.59, 327, 28, 34, 30, 118, 142, 0, 110, 22, 0],
  [0.69, 352, 21, 26, 14, 112, 127, 0, 130, 10, 0], [0.84, 370, 13, 16, -4, 92, 94, 0, 123, 4, 0], [1.04, 360, 10, 12, -8, 45, 53, 0, 112, 16, 0], [1.21, 360, 4, 5, -4, 14, 21, 0, 150, 12, 0], [1.4, 360, 0, 0, 0, 0, 0, 0, 176, 0, 0]];
/** Début de la même roulade : debout → mains au sol → nuque au sol (0 → 1,52 s). À enchaîner avec rouler({ de: 0 }) décalé de 1,52 s. */
const E = [
  [0, 0, 0, 0, 0, 0, 0, 0, 176, 8, 0, 1], [0.53, 24, 13, 16, -3, 60, 60, 0, 125, 23, 0, 1], [0.85, 63, 21, 25, -8, 121, 104, 0, 138, 4, 9, 0.8],
  [1.07, 79, 24, 30, 10, 125, 103, 0, 123, 54, 70, 0.3], [1.26, 87, 29, 35, 50, 99, 70, 0, 127, 32, 78, 0], [1.46, 128, 35, 43, 67, 88, 44, 20, 81, 126, 84, 0]];
const LABE = { 0: 'Départ debout, bras en haut', 1.07: 'Poser les mains loin devant, à plat', 1.26: 'Pousser sur les jambes, menton sur la poitrine' };
export const entree = () => E.map(([t, lean, a, b, nk, hp, kn, an, sh, el, wr, ff]) => K(t, { lean, l1: a, l2: b, nk, hp: [hp, 4, 0], kn, an, ff, sh: [sh, 8, 0], el, wr, hf: t > 1 ? 1 : 0 },
  { label: LABE[t], plant: t === 1.07 ? ['handR', 'handL', 'footR', 'footL'] : t === 1.46 ? ['handR', 'handL'] : undefined }));
export const T_NUQUE = 1.52;
const LAB = { 0.12: 'Rouler en boule, dos rond', 0.59: 'Pieds près des fesses, bras devant', 1.04: 'Se relever sans les mains', 1.4: 'Finir debout, bras en haut' };
/** Clés du roulé, à enchaîner avec chain() ; la 1re clé (t = 0) est « nuque au sol ». L = tours déjà faits ; de = 1re ligne prise ; mains = garder les mains posées au début. */
export const rouler = ({ L = 0, de = 0, lent = 1 } = {}) => T.filter(r => r[0] >= de).map(([t, lean, a, b, nk, hp, kn, an, sh, el, wr]) => K((t - de) * lent, {
  lean: L + lean, l1: a, l2: b, nk, hp: [hp, 4, 0], kn, an, ff: t > 0.4 ? 1 : 0, sh: [sh, 8, 0], el, wr, hf: 0,
}, { label: LAB[t], plant: t >= 0.12 ? [] : undefined, roule: t < 0.55 }));
