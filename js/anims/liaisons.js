// Famille des LIAISONS et éléments CHORÉGRAPHIQUES.
import { K, KW, chain, hold } from './pose.js';
import { ST, ST_UP, HANDS, ALL4, finish } from './blocks.js';
import { fk, REST } from '../engine/skeleton.js';

/** Rotations en appui sur les mains (03/12/2026 : le corps glissait et finissait pieds en l'air, une main décollée) :
 * pour chaque clé, place le bassin (canaux x / z) pour que la main d'appui (pivots[i] = 'wrR' ou 'wrL') reste
 * exactement où elle est posée ; à utiliser avec drive (le corps suit ces canaux, les pieds pivotent au sol). */
export function caler(keys, pivots) {
  let cur = { ...REST }, W = null, prevEff = null, prevP = null;
  keys.forEach((k, i) => {
    cur = { ...cur, ...k.c };
    const eff = pivots[i];
    const P = fk({ ...cur, x: 0, z: 0 }, [0, 1, 0]).P;
    if (W === null) W = [P[eff][0], P[eff][2]];
    else if (eff !== prevEff) W = [prevP[eff][0], prevP[eff][2]]; // nouvelle main d'appui : là où elle s'est posée
    const x = W[0] - (P[eff][0] - P.root[0]), z = W[1] - (P[eff][2] - P.root[2]);
    k.c = { ...k.c, x, z };
    cur = { ...cur, x, z };
    prevEff = eff;
    prevP = fk(cur, [x, 1, z]).P;
  });
  return keys;
}

const RELEVE = { an: 38, ff: 0, th: -5, sn: -5, hpa: -5 }; // sur demi-pointes : pieds serrés, bassin au-dessus de la plante des pieds
const SIDE = { ar: 90, fa: 90, sha: 86 };
// Tours debout (03/12/2026, bug signalé par Gabin : le corps tournait autour d'un orteil, bassin qui partait de 35 cm,
// jambes en biais, l'autre pied qui glissait) : pendant la rotation, le corps tourne sur SON axe (drive : pas de point
// d'appui fixe) et les pieds pivotent sur leurs demi-pointes (slide : pas de verrouillage automatique).
const PIVOT = { drive: true, slide: true };
const POSE_PIEDS = { drive: false, slide: false };

export const grandBattement = () => ({
  keys: [
    KW(0, { ...ST, ...SIDE }, { label: 'Debout, bras écartés' }),
    KW(0.45, { ...ST, ...SIDE, thR: 112, snR: 112, anR: 55, fR: 0 }, { label: 'Lancer la jambe tendue au-dessus de l’horizontale' }),
    KW(0.9, { ...ST, ...SIDE }, { label: 'Redescendre en contrôlant' }),
    KW(1.4, { ...ST, ...SIDE, thL: 112, snL: 112, anL: 55, fL: 0 }, { label: 'Puis l’autre jambe' }),
    KW(1.85, { ...ST, ...SIDE }),
    KW(2.3, { ...ST_UP }),
  ],
  thumb: 0.45,
});

export const demiTourPointes = () => ({
  keys: [
    KW(0, { ...ST, hpa: -5, ...SIDE }, { label: 'Debout, bras écartés' }),
    KW(0.4, { ...ST, hpa: -5, ...SIDE, ...RELEVE }, { label: 'Monter sur demi-pointes', ...PIVOT }),
    KW(1.2, { ...ST, hpa: -5, ar: 175, fa: 175, sha: 10, ...RELEVE, yaw: 180 }, { label: 'Demi-tour sur demi-pointes, corps gainé' }),
    KW(1.6, { ...ST, hpa: -5, ...SIDE, ...RELEVE, yaw: 180 }, POSE_PIEDS),
    KW(2.0, { ...ST, hpa: -5, ...SIDE, yaw: 180 }, { label: 'Reposer les talons' }),
  ],
  thumb: 0.9,
});

export const pasChasses = () => {
  const k = [KW(0, { ...ST, ...SIDE }, { label: 'Debout, bras écartés sur le côté' })];
  let t = 0;
  for (let i = 0; i < 2; i++) {
    k.push(KW(t + 0.3, { ...ST, ...SIDE, thL: 35, snL: 20, thR: -10, snR: -10, fL: 0.3, anL: 20 }, { label: i === 0 ? 'Pas en avant' : undefined }));
    k.push(KW(t + 0.45, { ...ST, ...SIDE, lean: 4, thL: 10, snL: 10, thR: -10, snR: -10, an: 50, ff: 0 }, { label: i === 0 ? 'Chassé : le pied arrière rejoint l’autre en l’air' : undefined, fly: 0.3 }));
    k.push(KW(t + 0.62, { ...ST, ...SIDE, thL: 25, snL: 25, thR: -5, snR: -5, anL: 20, fL: 0, fR: 1 }, { land: true }));
    t += 0.62;
  }
  k.push(KW(t + 0.4, { ...ST, ...SIDE }));
  k.push(KW(t + 0.8, { ...ST_UP }));
  return { keys: k, thumb: 0.45 };
};

const PLANK = { lean: 74, T: 74, th: -74, sn: -74, ar: 0, fa: 0, an: 0, ff: 0, hf: 1, wr: 85, nk: -10 };

export const ressortGroupe = () => ({
  keys: chain(
    [KW(0, PLANK, { label: 'Appui facial (planche), bras tendus', plant: ALL4 }),
      KW(0.35, { ...PLANK, lean: 96, T: 80, th: -40, sn: -100 }, { label: 'Temps de ressort : pousser des pieds', plant: HANDS }),
      KW(0.6, { lean: 85, T: 95, th: 50, sn: -60, ar: 4, fa: 4, an: 20, ff: 0.5, nk: -10 }, { label: 'Ramener les genoux groupés' }),
      KW(0.8, { lean: 40, T: 75, th: 88, sn: -25, ar: 18, fa: 18, an: 0, ff: 1 }, { label: 'Retour accroupi, pieds entre les mains', plant: ALL4 })],
    hold([KW(0, {})], 0.5),
    [KW(0, {}), KW(0.5, { ...ST, lean: 22, T: 42, th: 82, sn: -32, ar: 55, fa: 60, hf: 0, wr: 0 }, { plant: [] }), KW(1.0, { ...ST_UP }, { label: 'Se relever' })],
  ),
  thumb: 0.6,
});

export const ressortTendu = () => ({
  keys: chain(
    [KW(0, PLANK, { label: 'Appui facial, bras tendus', plant: ALL4 }),
      KW(0.35, { ...PLANK, lean: 110, T: 96, th: -50, sn: -50, an: 40 }, { label: 'Temps de ressort : bassin haut', plant: HANDS }),
      KW(0.65, { lean: 120, T: 112, th: 10, sn: 10, ar: 8, fa: 8, an: 10, ff: 0.6, nk: -10 }, { label: 'Jambes tendues tout au long' }),
      KW(0.85, { lean: 112, T: 118, th: 4, sn: 4, ar: 10, fa: 10, an: 0, ff: 1 }, { label: 'Pieds près des mains, jambes tendues', plant: ALL4 })],
    hold([KW(0, {})], 0.4),
    [KW(0, {}), KW(0.4, { ...ST, lean: 62, T: 76, ar: 60, fa: 60, hf: 0, wr: 0 }, { plant: [] }), KW(1.0, { ...ST_UP }, { label: 'Se redresser' })],
  ),
  thumb: 0.6,
});

/** Demi-tour (ou tour complet) en appui : appui facial → appui dorsal (→ appui facial). */
export const tourAppui = (deg = 180) => {
  const plank = { lean: 74, sp: 0, nk: -10, hp: [0, 0, 0], kn: 0, an: 0, ff: 0, sh: [74, 6, 0], el: 0, hf: 1, wr: 85 };
  const k = [K(0, { ...plank, yaw: 0 }, { label: 'Appui facial : corps tendu, bras tendus', plant: HANDS, drive: true, slide: true })];
  const piv = ['wrR'];
  const steps = [
    [90, { lean: 64, shR: [0, 72, 0], shL: [0, 100, 0], hR: 1, hL: 0 }, ['handR'], 'Lever une main et tourner, corps gainé (appui latéral)'],
    [180, { lean: 68, sh: [-64, 6, 0], hf: 1, nk: 10 }, HANDS, 'Appui dorsal : bras tendus, bassin haut (corps gainé)'],
    [270, { lean: 64, shL: [0, 72, 0], shR: [0, 100, 0], hL: 1, hR: 0, nk: -10 }, ['handL'], 'Tourner sur l’autre main'],
    [360, { sh: [74, 6, 0], hf: 1, nk: -10 }, HANDS, 'Retour en appui facial'],
  ];
  let t = 0.3;
  for (const [y, p, plant, label] of steps) {
    if (y > deg) break;
    t += 0.55;
    k.push(K(t, { ...plank, ...p, yaw: y }, { plant, label }));
    piv.push(y <= 180 ? 'wrR' : 'wrL');
    if (y % 180 === 0) { t += 0.5; k.push(K(t, {}, {})); piv.push(piv.at(-1)); }
  }
  return { keys: caler(k, piv), thumb: 0.85 };
};

/** Tour enveloppé (réécrit le 03/12/2026 : le pied d'appui glissait pendant l'élan) : poids sur la jambe droite, demi-pointe,
 * la jambe libre s'enroule devant la jambe d'appui, bras serrés ; le corps tourne sur la plante du pied d'appui. */
const APPUI_D = { hpaR: -6, thR: -5, snR: -5, anR: 38, fR: 0 }; // pied droit sous le bassin, sur demi-pointe
const ENROULE = { thL: 15, snL: 15, hpaL: -14, anL: 40, fL: 0 }; // jambe libre croisée devant
const ENVELOPPE = { ar: 70, fa: 110, sha: 20 };
export const tourEnveloppe = () => ({
  keys: [
    KW(0, { ...ST, hpa: -5, ...SIDE }, { label: 'Debout pieds serrés, bras écartés' }),
    KW(0.35, { ...ST, ...SIDE, th: 15, sn: -15, hpa: -5 }, { label: 'Préparation : genoux fléchis', ...PIVOT }),
    KW(0.65, { ...ST, ...SIDE, x: 0.12, ...APPUI_D, hpaL: 35, thL: 0, snL: 0, anL: 40, fL: 0 }, { label: 'Monter sur demi-pointe, jambe libre ouverte' }),
    KW(1.05, { ...ST, x: 0.12, ...ENVELOPPE, ...APPUI_D, ...ENROULE, yaw: 200 }, { label: 'Tourner : la jambe libre s’enroule devant, bras serrés (enveloppés)' }),
    KW(1.4, { ...ST, x: 0.12, ...ENVELOPPE, ...APPUI_D, ...ENROULE, yaw: 360 }, { label: 'Finir le tour gainé', ...POSE_PIEDS }),
    KW(1.8, { ...ST, x: 0.12, ...SIDE, hpa: -5, yaw: 360 }, { label: 'Reposer le pied, bras écartés' }),
  ],
  thumb: 1.05,
});

/** Demi-tour (½) ou tour (1/1) sur un pied, jambe libre fixe (retirée), puis retour devant. */
export const tourPied = (deg = 180) => ({
  keys: [
    KW(0, { ...ST, ...SIDE }, { label: 'Debout, bras écartés' }),
    KW(0.4, { ...ST, ...SIDE, th: 15, sn: -15, hpaL: -6, hpaR: 6 }, { label: 'Préparation : genoux fléchis, poids sur la jambe d’appui', ...PIVOT }),
    KW(0.75, { ...ST, ar: 175, fa: 175, sha: 8, anL: 40, fL: 0, hpaL: -6, thL: -5, snL: -5, thR: 80, snR: -60, hpaR: 40, anR: 55, fR: 0, x: 0.12, yaw: 0 }, { label: 'Monter sur demi-pointe, jambe libre fixe' }),
    KW(0.75 + deg / 300, { ...ST, ar: 175, fa: 175, sha: 8, anL: 40, fL: 0, hpaL: -6, thL: -5, snL: -5, thR: 80, snR: -60, hpaR: 40, anR: 55, fR: 0, x: 0.12, yaw: deg }, POSE_PIEDS),
    KW(1.15 + deg / 300, { ...ST, ...SIDE, x: 0.12, anL: 30, fL: 0, thR: 30, snR: 30, anR: 50, fR: 0, yaw: deg }, { label: 'Ramener la jambe libre devant' }),
    KW(1.6 + deg / 300, { ...ST, ...SIDE, x: 0.12, yaw: deg }),
  ],
  thumb: 0.95,
});

/** Cercles d'une jambe (réécrit le 03/12/2026 : la jambe libre passait sous le sol et soulevait tout le corps).
 * Accroupi bas sur la jambe gauche, mains au sol devant (buste tourné vers la droite), la jambe droite TENDUE balaie le sol
 * tout autour de la hanche : elle passe sous la main droite puis sous la main gauche (on lève la main au passage),
 * puis sous le pied d'appui (petit sautillé), puis derrière, et revient sur le côté.
 * CERCLE = [direction vue de dessus (0 = devant, 90 = côté droit), flexion, écart] de la hanche droite, calculés pour que
 * le bout du pied reste à ~3 cm du sol (calcul fait le 03/12/2026 avec fk). */
const ACCROUPI = { lean: 30, T: 55, spt: -40, spb: 25, thL: 115, snL: -50, hpaL: 20, anL: 0, fL: 1, ar: 5, fa: 5, arL: 35, faL: 35, hf: 1, wr: 80 };
const JAMBE_LIBRE = { knR: 0, anR: 50, fR: 0 };
const CERCLE = [[90, 5, 83], [75, 35, 83], [60, 65, 83], [45, 95, 80], [30, 115, 50], [15, 116, 20], [0, 117, 0], [345, 116, -15], [330, 116, -30],
  [315, 115, -45], [300, 113, -60], [285, 106, -75], [270, 76, -83], [255, 46, -82], [240, 16, -83], [225, -14, -82], [210, -52, -75], [195, -55, -22],
  [180, -55, 0], [165, -55, 15], [150, -55, 30], [135, -53, 45], [120, -51, 59], [105, -43, 73]];
export const cerclesJambe = (n = 2) => {
  const dt = 0.06;
  const k = [KW(0, { ...ACCROUPI, ...JAMBE_LIBRE, hpR: [5, 83, 0] }, { label: 'Accroupi sur une jambe, mains au sol, jambe libre tendue sur le côté', plant: ['footL', 'handR', 'handL'], ...PIVOT })];
  let t = 0.4;
  k.push(KW(t, { ...ACCROUPI, ...JAMBE_LIBRE, hpR: [5, 83, 0] }, { plant: ['footL', 'handR', 'handL'] }));
  for (let c = 0; c < n; c++) {
    for (const [phi, f, a] of [...CERCLE.slice(1), [90, -15, 82]]) { // fin du tour : même direction que le départ, sans à-coup
      // fenêtres de passage (main droite, main gauche, pied d'appui) : la jambe y ralentit et l'appui se lâche une clé
      // plus tôt (un appui met ~0,25 s à se lâcher : sans ça, doigts / genou passaient sous le sol)
      const mainD = phi <= 85 && phi >= 55, mainG = phi <= 30 || phi >= 350, saut = phi <= 330 && phi >= 265;
      const lacheD = phi <= 100 && phi >= 55, lacheG = phi <= 45 || phi >= 350, lacheP = phi <= 345 && phi >= 265;
      t += lacheD || lacheG || lacheP ? 0.09 : dt;
      const p = { ...ACCROUPI, ...JAMBE_LIBRE, hpR: [f, a, 0] };
      if (mainD) Object.assign(p, { arR: 35, faR: 35, hR: 0 });
      if (mainG) Object.assign(p, { arL: 55, faL: 55, hL: 0 });
      if (saut) Object.assign(p, { thL: 125, snL: -45, anL: 0 }); // le pied d'appui se soulève sur place (petit sautillé)
      const plant = [...(lacheP ? [] : ['footL']), ...(lacheD ? [] : ['handR']), ...(lacheG ? [] : ['handL'])];
      const label = c > 0 ? undefined : phi === 60 ? 'La jambe tendue passe sous la main droite : on la lève' : phi === 0 ? 'Puis sous la main gauche' : phi === 300 ? 'Puis sous le pied d’appui : petit sautillé' : phi === 180 ? 'Elle passe derrière et revient sur le côté' : undefined;
      k.push(KW(t, p, { plant, label }));
    }
  }
  t += dt;
  k.push(KW(t, { ...ACCROUPI, ...JAMBE_LIBRE, hpR: [5, 83, 0] }, { plant: ['footL', 'handR', 'handL'] }));
  // ramener la jambe : d'abord plier le genou, cuisse toujours sur le côté (sinon le pied passerait sous le sol)
  k.push(KW(t + 0.35, { ...ACCROUPI, hpR: [40, 83, 90], knR: 165, anR: 20, fR: 0 }, { plant: ['footL', 'handR', 'handL'], label: 'Ramener la jambe libre en pliant le genou' }));
  k.push(KW(t + 0.7, { ...ACCROUPI, thR: 115, snR: -50, hpaR: 20, anR: 0, fR: 1 }, { plant: ['footL', 'footR', 'handR', 'handL'], ...POSE_PIEDS }));
  k.push(KW(t + 0.95, { ...ACCROUPI, thR: 115, snR: -50, hpaR: 20, anR: 0, fR: 1 }, { plant: ['footL', 'footR', 'handR', 'handL'] }));
  k.push(KW(t + 1.65, { ...ST_UP }, { plant: [], label: 'Se relever' }));
  return { keys: k, thumb: 0.4 + 4 * dt };
};

/** Cercle des jambes serrées : en appui sur les MAINS seulement, fesses décollées, pieds en l'air (demande de Gabin) ;
 * les jambes font le tour : appui facial → passage sous une main levée → appui dorsal (bassin haut) → sous l'autre main → appui facial. */
export const cercleJambes = (lv = 0.86) => {
  const LV = lv * 100;
  const sup = { lean: LV, sp: 0, nk: -10, hp: [14, 0, 0], kn: 0, an: 40, ff: 0, sh: [LV, 6, 0], el: 0, hf: 1, wr: 85 };
  const k = [K(0, { ...sup, yaw: 0 }, { label: 'Appui sur les mains, fesses et pieds décollés, jambes serrées tendues', plant: HANDS, drive: true, slide: true })];
  const piv = ['wrR'];
  const steps = [
    [90, { shR: [0, 88, 0], shL: [0, 100, 0], hR: 1, hL: 0 }, ['handR'], 'Lancer les jambes sur le côté : lever une main pour les laisser passer'],
    [180, { sh: [-LV, 6, 0], hp: [-14, 0, 0], hf: 1, nk: 10 }, HANDS, 'Appui dorsal : bras tendus, bassin haut'],
    [270, { shL: [0, 88, 0], shR: [0, 100, 0], hL: 1, hR: 0, nk: -10 }, ['handL'], 'Les jambes passent sous l’autre main'],
    [360, { sh: [LV, 6, 0], hf: 1, nk: -10 }, HANDS, 'Retour en appui facial : le cercle est fini'],
  ];
  let t = 0.35;
  for (const [y, p, plant, label] of steps) { t += 0.45; k.push(K(t, { ...sup, ...p, yaw: y }, { plant, label })); piv.push(y <= 180 ? 'wrR' : 'wrL'); }
  k.push(K(t + 0.5, {}, {})); piv.push('wrL');
  return { keys: caler(k, piv), thumb: 1.1 };
};
