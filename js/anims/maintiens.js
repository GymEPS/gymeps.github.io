// Famille des MAINTIENS (positions tenues 2 secondes).
import { K, KW, chain, hold } from './pose.js';
import { ST, ST_UP, HANDS, ALL4, finish } from './blocks.js';

/** Entrer dans une position, la tenir 2", en sortir. */
function tenue(into, pose, label, { holdT = 2, out, extraProps } = {}) {
  const k = chain(into, hold([pose.shR ? K(0, pose, { label }) : KW(0, pose, { label })], holdT, { label: 'Tenir 2 secondes' }), out || finish(0.7));
  return { keys: k, thumb: into[into.length - 1].t + 0.6, props: extraProps };
}

export const arabesque = () => tenue(
  [KW(0, { ...ST, ar: 10, fa: 20 }, { label: 'Départ debout' }),
    KW(0.7, { ...ST, lean: 22, T: 22, thL: 0, snL: 0, thR: -62, snR: -62, anR: 55, fR: 0, ar: 90, fa: 90, sha: 80, nk: -10 }, { label: 'Monter la jambe arrière tendue, bras écartés' })],
  { lean: 24, T: 22, thL: 0, snL: 0, thR: -68, snR: -68, anR: 55, fR: 0, ar: 90, fa: 90, sha: 82, nk: -10 }, 'Arabesque : jambe arrière décollée, bras écartés');

export const planche = () => tenue(
  [KW(0, { ...ST, ar: 10, fa: 20 }, { label: 'Départ debout' }),
    KW(0.9, { ...ST, lean: 72, T: 78, thL: 0, snL: 0, thR: -88, snR: -88, anR: 55, fR: 0, ar: 120, fa: 120, sha: 70, nk: -25 }, { label: 'Basculer le buste, jambe libre à l’horizontale' })],
  { lean: 80, T: 84, thL: 0, snL: 0, thR: -92, snR: -92, anR: 55, fR: 0, ar: 120, fa: 120, sha: 75, nk: -28 }, 'Planche : jambe libre à l’horizontale, pied d’appui à plat');

export const planchEcart = () => tenue(
  [KW(0, { ...ST, ar: 10, fa: 20 }, { label: 'Départ debout' }),
    KW(0.5, { ...ST, hpa: 28, ar: 90, fa: 90, sha: 85 }, { label: 'Écarter les jambes' }),
    KW(1.1, { ...ST, lean: 75, T: 88, th: 0, sn: 0, hpa: 32, ar: 90, fa: 90, sha: 88, nk: -30 }, { label: 'Buste à l’horizontale' })],
  { ...ST, lean: 78, T: 90, th: 0, sn: 0, hpa: 32, ar: 90, fa: 90, sha: 88, nk: -30 }, 'Jambes écartées, buste à l’horizontale',
  { out: [KW(0, {}), KW(0.6, { ...ST, hpa: 28, ar: 90, fa: 90, sha: 85 }), KW(1.1, { ...ST_UP }, { label: 'Se redresser' })] });

export const attitude = () => tenue(
  [KW(0, { ...ST, ar: 10, fa: 20 }, { label: 'Départ debout' }),
    KW(0.7, { ...ST, lean: 8, T: 6, thL: 0, snL: 0, thR: -48, snR: -140, hpr: 30, anR: 55, fR: 0, arR: 170, faR: 170, arL: 90, faL: 90, shaL: 80, shaR: 15 }, { label: 'Lever la jambe arrière fléchie' })],
  { lean: 10, T: 8, thL: 0, snL: 0, thR: -52, snR: -145, anR: 55, fR: 0, arR: 170, faR: 170, arL: 90, faL: 90 }, 'Attitude : jambe d’appui tendue');

export const equilibreFessier = () => tenue(
  [KW(0, { ...ST, lean: -10, T: -10, th: 138, sn: 42, ar: 40, fa: 40, ff: 1 }, { label: 'Assis, genoux fléchis, pieds au sol' }),
    KW(0.8, { lean: -40, T: -40, th: 135, sn: 135, an: 55, ff: 0, ar: 90, fa: 90, sha: 20, nk: 10 }, { label: 'Fesses au sol : tendre les jambes à 45° minimum' })],
  { lean: -38, T: -38, th: 138, sn: 138, an: 55, ff: 0, ar: 90, fa: 90, sha: 20, nk: 10 }, 'Équilibre sur les fesses, jambes tendues',
  { out: [KW(0, {}), KW(0.7, { lean: -10, T: -10, th: 138, sn: 42, an: 0, ff: 1, ar: 40, fa: 40, sha: 6 }, { label: 'Reposer les pieds' })] });

export const chandelle = () => tenue(
  [KW(0, { ...ST, lean: -90, T: -90, th: 90, sn: 90, ar: 90, fa: 90, ff: 0, hf: 1, an: 40 }, { label: 'Allongé sur le dos, bras au sol', plant: HANDS, sol: ['shR', 'shL'] }),
    KW(0.65, { lean: -140, T: -108, th: 215, sn: 95, ar: 90, fa: 90, an: 45, nk: 25 }, { label: 'Rouler en arrière, genoux vers le front' }),
    KW(1.4, { lean: -165, T: -160, th: 175, sn: 175, ar: 95, fa: 95, an: 55, nk: 60, hf: 1 }, { label: 'Corps aligné vers le plafond, bras au sol' })],
  { lean: -165, T: -160, th: 175, sn: 175, ar: 95, fa: 95, an: 55, nk: 60, hf: 1 }, 'Chandelle : épaules et bras au sol, corps aligné',
  { out: [KW(0, {}), KW(0.7, { lean: -140, T: -108, th: 215, sn: 95, nk: 25 }, { label: 'Plier les genoux, dérouler le dos doucement' }), KW(1.3, { lean: -100, T: -92, th: 140, sn: 60, nk: 8 }), KW(1.9, { lean: -90, T: -90, th: 90, sn: 90, ar: 90, fa: 90, nk: 0 }, { label: 'S’allonger, dos au sol' })] });

export const pont = () => tenue(
  [KW(0, { ...ST, lean: -95, T: -90, th: 140, sn: 0, ar: 240, fa: 30, ff: 1, hf: 1, nk: 0 }, { label: 'Sur le dos, pieds près des fesses, mains à plat près des oreilles', plant: ALL4 }),
    KW(1.0, { lean: -44, T: -150, th: 70, sn: -4, ar: -20, fa: -20, sha: 10, nk: -40 }, { label: 'Pousser bras et jambes : monter le ventre' })],
  { lean: -42, T: -150, th: 70, sn: -4, ar: -20, fa: -20, nk: -45 }, 'Pont : mains et pieds au sol, bras tendus',
  { out: [KW(0, {}), KW(0.9, { lean: -95, T: -90, th: 140, sn: 0, ar: 240, fa: 30, nk: 0 }, { label: 'Redescendre doucement' }), KW(1.3, { lean: -95, T: -90, th: 140, sn: 0 }, { plant: [] })] });

export const equerreGroupee = () => tenue(
  [KW(0, { ...ST, lean: -5, T: 0, th: 138, sn: 42, ar: 0, fa: 0, hf: 1, wr: 80, ff: 1 }, { label: 'Assis genoux fléchis, mains à plat près des hanches', plant: HANDS }),
    KW(0.7, { lean: 0, T: 36, th: 142, sn: 45, ar: 6, fa: 6, an: 45, ff: 0, nk: 20 }, { label: 'Pousser bras tendus : décoller fesses et pieds' })],
  { lean: 0, T: 40, th: 145, sn: 45, ar: 8, fa: 8, an: 45, ff: 0, nk: 25 }, 'Équerre groupée : seules les mains au sol, jambes fléchies',
  { out: [KW(0, {}), KW(0.6, { lean: -5, T: 0, th: 138, sn: 42, ar: 0, fa: 0, an: 0, ff: 1 }, { label: 'Se reposer' }), KW(1.0, {}, { plant: [] })] });

export const equerre = () => tenue(
  [KW(0, { ...ST, lean: -10, T: 0, th: 90, sn: 90, an: 50, ff: 0, ar: 0, fa: 0, hf: 1, wr: 80 }, { label: 'Assis jambes tendues, mains à plat', plant: HANDS }),
    KW(0.8, { lean: 12, T: 27, th: 97, sn: 97, ar: 3, fa: 3, an: 55 }, { label: 'Bras tendus : décoller fesses et pieds' })],
  { lean: 15, T: 30, th: 100, sn: 100, ar: 5, fa: 5, an: 55 }, 'Équerre : seules les mains au sol, jambes tendues',
  { out: [KW(0, {}), KW(0.6, { lean: -10, T: 0, th: 90, sn: 90, ar: 0, fa: 0 }), KW(1.0, {}, { plant: [] })] });

// Positions calculées (22/12/2026) pour que la main tienne VRAIMENT la cheville pendant toute l'extension : la jambe monte au-dessus de l'horizontale.
const Y_TENU = { roll: -7, l1b: 0, l2b: 0, l1f: 0, l2f: 0, hpR: [0, 125, 0], knR: 0, anR: 50, fR: 0, hpL: [0, 0, 0], knL: 0, shR: [-70, 90, 0], elR: 4, shL: [0, 88, 0], elL: 0 };
export const yBalance = () => tenue(
  [KW(0, { ...ST, ar: 10, fa: 20 }, { label: 'Départ debout', plant: ['footR', 'footL'] }),
    K(0.7, { roll: -3, l1f: 6, l2f: 6, hpR: [10, 50, 80], knR: 100, anR: 20, fR: 0, shR: [-10, 50, 0], elR: 3, shL: [0, 60, 0], elL: 0 }, { label: 'Attraper le pied', plant: ['footL'] }),
    K(1.2, { roll: -6, l1b: 12, l2b: 12, l1f: 6, l2f: 6, hpR: [40, 80, 80], knR: 65, anR: 35, shR: [-70, 70, 0], elR: 3, shL: [0, 85, 0] }, { label: 'Tendre la jambe sur le côté' }),
    K(1.7, Y_TENU)],
  Y_TENU, 'Y : jambe libre tendue, cheville tenue dans la main', { out: [KW(0, {}), K(0.5, { roll: -3, l1b: 0, l2b: 0, hpR: [10, 50, 30], knR: 40, anR: 20, shR: [0, 60, 0], shL: [0, 80, 0] }), KW(1.05, { ...ST_UP, l1b: 0, l2b: 0 }, { label: 'Finir debout, bras en haut', plant: ['footR', 'footL'] })] });

export const grandEcart = () => tenue(
  [KW(0, { ...ST, ar: 90, fa: 90, sha: 85 }, { label: 'Départ en fente' }),
    KW(0.6, { ...ST, lean: 4, T: 4, thL: 50, snL: -10, thR: -30, snR: -30, anR: 30, fR: 0.5, ar: 90, fa: 90, sha: 85 }),
    KW(1.6, { lean: 0, T: 0, thL: 90, snL: 90, thR: -90, snR: -90, an: 55, ff: 0, ar: 90, fa: 90, sha: 88 }, { label: 'Glisser jusqu’au sol, jambes tendues' })],
  { lean: 0, T: 0, thL: 90, snL: 90, thR: -90, snR: -90, an: 55, ff: 0, ar: 175, fa: 175, sha: 10 }, 'Grand écart antéro-postérieur',
  { out: [KW(0, {}), KW(0.9, { lean: 4, T: 4, thL: 50, snL: -10, thR: -30, snR: -30, anR: 30, fR: 0.5, anL: 0, fL: 1, ar: 90, fa: 90, sha: 85 }, { label: 'Remonter en fente' }), KW(1.4, { ...ST_UP })] });
