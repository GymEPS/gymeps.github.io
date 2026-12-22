// Famille des RENVERSEMENTS : placement du dos, trépied, ATR et ses variantes.
import { K, KW, chain, hold } from './pose.js';
import { ST, ST_UP, HANDS, ALL4, up, toLunge, lungeToATR, atrToLunge, finish } from './blocks.js';
import { caler } from './liaisons.js';
import { rouler } from './roule.js';

const SQUAT = { ...ST, lean: 22, T: 42, th: 82, sn: -32, ar: 55, fa: 60, ff: 1 };
const HANDS_DOWN = { ...ST, lean: 40, T: 78, th: 92, sn: -24, ar: 14, fa: 14, hf: 1, wr: 80, ff: 1, nk: -10 };
const TUCK_INV = { lean: 178, T: 180, th: -42, sn: -178, ar: 0, fa: 0, an: 45, ff: 0, hf: 1, wr: 88, nk: -26 };
const ATR = { lean: 180, T: 180, th: -180, sn: -180, ar: 0, fa: 0, an: 50, ff: 0, hf: 1, wr: 88, nk: -24 };

/** Accroupi → mains au sol → bassin au-dessus des épaules, corps groupé (placement du dos). */
const squatToTuck = () => [
  KW(0, SQUAT, { label: 'Départ accroupi' }),
  KW(0.5, HANDS_DOWN, { label: 'Mains à plat, écartement des épaules', plant: ALL4 }),
  KW(0.95, { lean: 110, T: 128, th: 40, sn: -100, ar: 2, fa: 2, an: 30, ff: 0.3, nk: -20 }, { plant: HANDS }),
  KW(1.4, TUCK_INV, { label: 'Monter le bassin au-dessus des épaules, dos droit, corps groupé' }),
];
const tuckToSquat = () => [
  KW(0, TUCK_INV),
  KW(0.5, { lean: 110, T: 128, th: 40, sn: -100, an: 20, ff: 0.3 }),
  KW(0.95, HANDS_DOWN, { plant: ALL4, label: 'Reposer les pieds' }),
  KW(1.4, { ...SQUAT, hf: 0, wr: 0 }, { plant: [] }),
];

export const placementDos = () => ({
  keys: chain(squatToTuck(), hold([KW(0, TUCK_INV)], 1.6, { label: 'Tenir 2 secondes' }), tuckToSquat()),
  thumb: 2.2,
});

export const trepied = () => ({
  keys: chain(
    [KW(0, SQUAT, { label: 'Départ accroupi' }),
      KW(0.5, { ...HANDS_DOWN, lean: 52, T: 96, ar: 40, fa: 40, nk: 20 }, { label: 'Mains et front au sol : un triangle', plant: HANDS }),
      KW(1.0, { lean: 120, T: 150, th: 40, sn: -110, ar: -95, fa: 0, an: 30, ff: 0.2, nk: 0 }, { plant: HANDS }),
      KW(1.5, { lean: 182, T: 182, th: -45, sn: -175, ar: -112, fa: 0, an: 45, ff: 0, nk: 0 }, { label: 'Monter les genoux groupés' }),
      KW(2.1, { lean: 182, T: 182, th: -180, sn: -180, ar: -112, fa: 0, an: 55, nk: 0 }, { label: 'Tendre les jambes : corps aligné' })],
    hold([KW(0, {})], 1.6, { label: 'Tenir 2 secondes' }),
    [KW(0, {}), KW(0.5, { lean: 182, T: 182, th: -45, sn: -175 }),
      KW(1.0, { lean: 120, T: 150, th: 40, sn: -110, ar: -95, fa: 0, an: 20, ff: 0.2 }),
      KW(1.5, { ...HANDS_DOWN, lean: 52, T: 96, ar: 40, fa: 40, nk: 20 }, { plant: ALL4, label: 'Redescendre groupé' }),
      KW(1.95, { ...SQUAT }, { plant: [] })],
  ),
  thumb: 2.6,
});

export const placementDosATR = ({ straight = false } = {}) => ({
  keys: chain(
    straight
      ? [KW(0, { ...ST, lean: 70, T: 100, th: 0, sn: 0, ar: 12, fa: 12, ff: 1, hf: 1, wr: 80 }, { label: 'Départ jambes tendues, mains au sol', plant: ALL4 }),
        KW(0.7, { lean: 110, T: 150, th: -20, sn: -20, hpa: 40, ar: 4, fa: 4, an: 40, ff: 0.2, nk: -18 }, { plant: HANDS, label: 'Monter le bassin, jambes tendues écartées' }),
        KW(1.4, { lean: 165, T: 178, th: -110, sn: -110, hpa: 45, ar: 0, fa: 0, an: 50, ff: 0, nk: -22 }, { label: 'Placement du dos : bras et dos alignés' }),
        KW(2.0, { ...ATR, hpa: 0 }, { label: 'Serrer les jambes à la verticale' })]
      : [...squatToTuck(), KW(2.0, { ...ATR }, { label: 'Tendre les jambes vers le haut : ATR' })],
    hold([KW(0, {})], 1.1, { label: 'Tenir' }),
    [KW(0, {}), KW(0.55, { ...TUCK_INV }, { label: 'Regrouper et redescendre' }), ...tuckToSquat().slice(1).map(k => ({ ...k, t: k.t + 0.55 }))],
  ),
  thumb: 2.4,
});

export const atrRevenir = ({ holdT = 0.25, label = 'Passer par l’ATR, bien gainé' } = {}) => ({
  keys: chain(toLunge(), lungeToATR(), hold([KW(0, ATR)], holdT, { label }), atrToLunge(), finish(0.45)),
  thumb: 1.75,
});
export const atrTenu = () => atrRevenir({ holdT: 2.0, label: 'Tenir 2 secondes immobile' });

export const atrRoulade = ({ props } = {}) => ({
  keys: chain(
    toLunge(), lungeToATR(), hold([KW(0, ATR)], 0.35, { label: 'ATR aligné, jambes serrées' }),
    [KW(0, ATR),
      K(0.4, { lean: 184, sp: 8, nk: 25, hp: [2, 0, 0], kn: 0, an: 50, ff: 0, sh: [170, 8, 0], el: 25, wr: 80, hf: 1 }, { label: 'Déséquilibrer vers l’avant, rentrer la tête' }),
      K(0.8, { lean: 176, sp: 42, nk: 60, hp: [35, 0, 0], kn: 0, an: 50, sh: [110, 8, 0], el: 118, wr: 88 }, { label: 'Plier les bras, poser la nuque' }),
      K(1.0, { lean: 186, sp: 58, nk: 45, hp: [85, 2, 0], kn: 40, an: 45, sh: [95, 8, 0], el: 100, wr: 60, hf: 0.4 }, { plant: [], roule: true, label: 'Rouler dos rond' })],
    rouler({ de: 0.24 }).map((k, i) => (i ? { ...k, t: k.t + 0.2 } : { ...k, t: 0.2 })).reduce((o, k) => [...o, k], [K(0, {})]),
  ),
  props, thumb: 1.7,
});

/** Valse : tour sur les mains en ATR (deg = 180 ou 360). */
export const atrValse = (deg = 180) => {
  // 09/12/2026 (bug signalé par Gabin) : les mains glissaient et se soulevaient, le corps partait de 40 cm. Maintenant le corps
  // pivote sur la main d'appui, qui reste fixe (caler + drive) ; l'autre main se décolle (coude un peu plié), tourne, se repose.
  const turn = [KW(0, ATR, { plant: HANDS, drive: true, slide: true })];
  const piv = ['wrL'];
  const steps = deg / 90;
  let t = 0;
  for (let i = 1; i <= steps; i++) {
    const S = i % 2 ? 'L' : 'R', F = S === 'L' ? 'R' : 'L';
    const libre = { ['ar' + F]: 6, ['fa' + F]: 40 };
    t += 0.12;
    turn.push(KW(t, { ...ATR, ...libre, yaw: 90 * (i - 1) }, { plant: ['hand' + S], label: i === 1 ? 'Tourner sur une main, l’autre main se déplace' : undefined }));
    t += 0.35;
    turn.push(KW(t, { ...ATR, ...libre, yaw: 90 * i }, { plant: ['hand' + S] }));
    t += 0.15;
    turn.push(KW(t, { ...ATR, yaw: 90 * i }, { plant: HANDS }));
    piv.push('wr' + S, 'wr' + S, 'wr' + S);
  }
  turn.push(KW(t + 0.15, { ...ATR, yaw: deg }, { plant: HANDS }));
  piv.push(piv.at(-1));
  caler(turn, piv);
  turn[turn.length - 1] = { ...turn.at(-1), drive: false, slide: false };
  // Le corps tourne d'abord sur lui-même (yaw) puis s'incline (lean) : après un DEMI-tour, le ventre regarde l'autre côté,
  // donc on redescend en inclinant dans l'autre sens (lean → 360 - lean), sinon les jambes tombent côté dos et le corps s'écrase.
  const retour = deg % 360 === 180 ? k => (k.c.lean === undefined ? k : { ...k, c: { ...k.c, lean: 360 - k.c.lean } }) : k => k;
  return {
    keys: chain(toLunge(), lungeToATR(), [KW(0, ATR), ...turn], atrToLunge({ yaw: deg }).map(retour), finish(0.45, { yaw: deg }).map(retour)),
    thumb: 1.9,
  };
};

/** Healy : ATR, ½ tour en avant sur un bras, arrivée en appui dorsal. */
// 09/12/2026 (bug signalé par Gabin) : les bras passaient par-devant à la descente (épaules qui tournaient de 216°, coudes
// retournés) et les mains finissaient en l'air. Maintenant : pivot sur la main gauche, mains tenues au sol (caler + drive),
// et l'épaule continue de s'ouvrir dans le même sens (180 → 236 → 286°) : les bras restent derrière, en appui.
export const atrHealy = () => {
  const k = [KW(0, ATR, { label: 'ATR', plant: HANDS, drive: true, slide: true }),
    K(0.45, { lean: 186, sp: 0, hp: [0, 0, 0], kn: 0, yaw: 90, sh: [180, 8, 0], shR: [180, 30, 0], el: 0, hf: 1, an: 50, ff: 0 }, { plant: ['handL'], label: 'Pivoter en avant sur un bras, corps tendu' }),
    K(0.85, { lean: 176, yaw: 180, sh: [176, 8, 0], hR: 1 }, { plant: HANDS }),
    K(1.35, { lean: 120, yaw: 180, sp: 0, hp: [8, 0, 0], sh: [236, 8, 0], el: 0, nk: 10, an: 40 }, { label: 'Descendre corps tendu' }),
    K(1.75, { lean: 69, yaw: 180, sp: 0, hp: [0, 0, 0], sh: [278, 6, 0], el: 0, hf: 1, an: 5, ff: 0, nk: 10 }, { label: 'Arriver en appui dorsal, bras tendus' })];
  caler(k, k.map(() => 'wrL'));
  return { keys: chain(toLunge(), lungeToATR(), k, hold([K(0, {}, { drive: false, slide: false })], 0.7)), thumb: 1.9 };
};

/** ATR face au mur (fiche « ATR » niveau A) : le mur et le bloc triangulaire sont DERRIÈRE l'élève (côté -x).
 * Mains au sol, les pieds montent le plan incliné puis le mur ; ventre face au mur, seuls les pieds le touchent ; on redescend par le même chemin, SANS roulade (demande de Gabin 03/12/2026 : pas le matériel pour rouler). */
const MUR_FACE = -0.48; // face du mur (les orteils le touchent en ATR, rien ne le traverse : voir tests/anims.test.mjs)
export const atrFaceMur = () => ({
  props: [
    { k: 'box', x0: MUR_FACE - 0.15, x1: MUR_FACE, z0: -0.9, z1: 0.9, h: 2.2, color: '#475569', solid: false, wall: true },
    { k: 'wedge', x0: MUR_FACE, x1: MUR_FACE + 0.45, z0: -0.4, z1: 0.4, h0: 0.4, h1: 0, color: '#0ea5e9' },
  ],
  keys: chain(
    [KW(0, { lean: 172, T: 174, th: -25, sn: -35, ar: 6, fa: 6, hf: 1, wr: 88, ff: 0.5, an: 10, nk: -20 }, { label: 'Mains au sol, pieds sur le plan incliné', plant: ALL4 }),
      KW(0.35, {}, { plant: HANDS }),
      KW(0.75, { lean: 178, T: 182, th: -45, sn: -150, ar: -2, fa: -2, an: 20, ff: 0, nk: -20 }, { label: 'Monter les pieds contre le mur' }),
      KW(1.15, { lean: 176, T: 180, th: -110, sn: -170, ar: 2, fa: 2, an: 35, nk: -20 }),
      KW(1.8, { lean: 162, T: 162, th: -162, sn: -162, ar: 18, fa: 18, an: 45, nk: -22 }, { label: 'Pousser sur les bras tendus, ventre face au mur' })],
    hold([KW(0, {})], 1.5, { label: 'Tenir 3 secondes, regarder les mains' }),
    [KW(0, {}),
      KW(0.6, { lean: 176, T: 180, th: -110, sn: -170, ar: 2, fa: 2, an: 35, nk: -20 }, { label: 'Redescendre les pieds le long du mur, sans rouler' }),
      KW(1.1, { x: 0, lean: 178, T: 182, th: -45, sn: -150, ar: -2, fa: -2, an: 20, ff: 0, nk: -20 }, { plant: HANDS, drive: true }), // bassin piloté jusqu'à la fin : les pieds quittent le plan incliné et viennent au sol près des mains
      KW(1.6, { x: 0, lean: 172, T: 174, th: -25, sn: -35, ar: 6, fa: 6, an: 30, ff: 0, nk: -20 }, { label: 'Pieds sur le plan incliné', plant: HANDS }),
      KW(1.8, { x: 0 }, { plant: HANDS, slide: true }),
      KW(2.1, { x: 0, lean: 145, T: 152, th: 10, sn: -95, ar: 6, fa: 6, an: 45, ff: 0, nk: -15 }, { label: 'Plier les genoux, ramener les pieds au sol près des mains' }),
      KW(2.5, { x: -0.15, lean: 120, T: 132, th: 40, sn: -100, ar: 4, fa: 4, an: 20, ff: 0.3, nk: -12 }),
      KW(2.9, { x: -0.42, ...HANDS_DOWN }, { label: 'Pieds au sol près des mains' }),
      KW(3.4, { x: -0.42, ...SQUAT, hf: 0, wr: 0 }, { plant: [], label: 'Se relever' }),
      KW(4.0, { x: -0.24, ...ST }, { drive: false })],
  ),
  thumb: 2.6,
});

/** Placement du dos sur le bloc puis ATR dos au mur. */
export const placementDosAtrMur = () => ({
  props: [
    { k: 'box', x0: -1.3, x1: -0.6, z0: -0.4, z1: 0.4, h: 0.42, color: '#0ea5e9' },
    { k: 'box', x0: 0.25, x1: 0.49, z0: -0.9, z1: 0.9, h: 2.0, color: '#64748b', solid: false, wall: true },
  ],
  keys: chain(
    [KW(0, { lean: 182, T: 182, th: -58, sn: -58, ar: 0, fa: 0, hf: 1, wr: 88, ff: 0, an: 10, nk: -22 }, { label: 'Pieds sur le bloc, jambes tendues : dos et bras alignés', plant: ALL4 })],
    hold([KW(0, {})], 1.4, { label: 'Tenir 3 secondes (placement du dos)' }),
    [KW(0, {}),
      KW(0.6, { lean: 182, T: 182, thR: -178, snR: -178, thL: -58, snL: -58, anR: 50 }, { label: 'Monter une jambe…', plant: ['handR', 'handL', 'footL'] }),
      KW(1.2, { ...ATR, lean: 186, T: 186, th: -186, sn: -186 }, { label: '… puis l’autre : pieds contre le tapis au mur', plant: HANDS })],
    hold([KW(0, {})], 1.4, { label: 'Tenir 3 secondes' }),
    [KW(0, {}), KW(0.6, { lean: 182, T: 182, thR: -178, snR: -178, thL: -58, snL: -58, anL: 10 }, { label: 'Redescendre sur le bloc' }),
      KW(1.2, { lean: 182, T: 182, th: -58, sn: -58, an: 10 }, { plant: ALL4 })],
  ),
  thumb: 2.9,
});

/** ATR dos au mur (arrivée des talons contre le tapis au mur). */
export const atrDosMur = () => ({
  props: [{ k: 'box', x0: 2.4, x1: 2.7, z0: -0.9, z1: 0.9, h: 2.0, color: '#64748b', solid: false, wall: true }], // tapis au mur : les talons le touchent en ATR
  keys: chain(toLunge(), lungeToATR(), [KW(0, ATR), KW(0.25, { ...ATR, lean: 188, T: 190, th: -186, sn: -186 }, { label: 'Pieds contre le tapis au mur' })],
    hold([KW(0, {})], 2.4, { label: 'Tenir 3 secondes, regarder les mains' }), atrToLunge(), finish(0.4)),
  thumb: 2.0,
});

/** ATR puis tomber à plat dos, corps gainé. */
export const atrPlatDos = ({ impulsion = false } = {}) => ({
  charge: 9, // réception à plat : grand choc court, réparti sur tout le dos
  props: [{ k: 'box', at: impulsion ? 'land' : 'plant:handL', ref: 'wrL', dx: 0.32, x0: 0, x1: 2.2, z0: -0.7, z1: 0.7, h: 0.12, color: '#2563eb' }],
  keys: chain(
    toLunge(),
    impulsion
      ? [KW(0, { lean: 0, T: 4, thL: 52, snL: -8, thR: -24, snR: -24, ar: 176, fa: 176, anR: 25, fR: 0.5 }),
        KW(0.32, { lean: 62, T: 82, thL: 62, snL: -12, thR: -78, snR: -78, ar: up(82), fa: up(82), wr: 70, anR: 40, fR: 0 }, { label: 'Lancer fort la jambe arrière' }),
        KW(0.55, { lean: 112, T: 125, thL: 30, snL: -14, thR: -135, snR: -135, ar: up(125), fa: up(125), wr: 85, hf: 1, anR: 55 }, { label: 'Pousser fort dans les épaules : franchir la marque', plant: HANDS }),
        KW(0.85, { lean: 160, T: 168, thL: -96, snL: -96, thR: -170, snR: -170, ar: up(168), fa: up(168), anL: 50, fL: 0 }, { plant: [] , fly: 0.25 }),
        KW(1.05, { ...ATR }, { land: true, plant: HANDS, label: 'Arriver en ATR, bras tendus, gainé' })]
      : lungeToATR(),
    [KW(0, ATR),
      KW(0.5, { ...ATR, lean: 200, T: 200, th: -200, sn: -200, ar: up(200), fa: up(200), nk: 5 }, { label: 'Rester gainé : bras, dos, jambes alignés' }),
      KW(0.9, { ...ATR, lean: 236, T: 236, th: -236, sn: -236, ar: up(236), fa: up(236), nk: 15 }),
      KW(1.2, { ...ATR, lean: 264, T: 264, th: -264, sn: -264, ar: up(264), fa: up(264), hf: 0, wr: 0, nk: 10 }, { plant: [], label: 'Arriver sur le dos d’un bloc', garde: HANDS }),
      KW(1.34, { ...ATR, lean: 270, T: 270, th: -270, sn: -270, ar: up(270), fa: up(270), hf: 0, wr: 0, nk: 0, an: 40 }, { sol: ['shR', 'shL', 'm2', 'l1', 'bt', 'heR', 'heL'] })],
    hold([KW(0, {})], 0.8),
  ),
  thumb: 1.95,
});

/** ATR puis tomber à plat ventre (préparation du flip). */
export const atrPlatVentre = () => ({
  props: [{ k: 'wedge', x0: -1.0, x1: -0.2, z0: -0.45, z1: 0.45, h0: 0.6, h1: 0.6, color: '#0ea5e9' }, { k: 'box', x0: -0.2, x1: 2.0, z0: -0.7, z1: 0.7, h: 0.12, color: '#2563eb' }],
  keys: chain(
    [KW(0, { lean: 200, T: 210, thR: -150, snR: -150, thL: -120, snL: -200, ar: 0, fa: 0, hf: 1, wr: 88, an: 40, ff: 0, nk: -20, yaw: 180 }, { label: 'Mains au sol, un pied sur le bloc', plant: HANDS }),
      KW(0.7, { ...ATR, yaw: 180 }, { label: 'ATR : regarder les mains, « se grandir »' })],
    hold([KW(0, {})], 0.5),
    [KW(0, {}),
      KW(0.45, { ...ATR, yaw: 180, lean: 220, T: 220, th: -220, sn: -220, ar: up(220), fa: up(220) }, { label: 'Tomber à plat ventre, corps gainé et aligné' }),
      KW(0.75, { ...ATR, yaw: 180, lean: 262, T: 262, th: -262, sn: -262, ar: up(262), fa: up(262), hf: 0, wr: 0 }, { plant: [] }),
      KW(0.95, { ...ATR, yaw: 180, lean: 270, T: 270, th: -270, sn: -270, ar: up(270), fa: up(270), hf: 0 })],
    hold([KW(0, {})], 0.6),
  ),
  thumb: 1.0,
});
