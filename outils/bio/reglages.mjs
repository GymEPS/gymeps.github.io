// Réglages particuliers par animation (site → identifiant). Tout le reste vient de la chorégraphie (js/anims) et du solveur.
//   appuis: [{ p:'wrR', t0, t1 }] impose un appui ; { …, non:true } l'interdit ; libre: [[t0,t1]] lâche les prises ; w: poids du solveur
const pose = (pts, ...plages) => pts.flatMap(p => (plages.length ? plages : [[0, 99]]).map(([t0, t1]) => ({ p, t0, t1 })));
const PIEDS = ['toR', 'heR', 'toL', 'heL'], MR = ['wrR', 'fiR'], ML = ['wrL', 'fiL'];
// allongé sur le dos : le dos est VRAIMENT posé (l'ancien moteur ne posait que les fesses, le reste flottait de 3 à 7 cm)
const dos = (...repos) => [...pose(['m1', 'bt', ...PIEDS]), ...(repos.length ? pose(['nb'], ...repos) : [])];
const cote = pose(['shR', 'hpR', 'knR', 'anR', 'elR']); // couché sur le côté droit
// mountain climber : pied levé pendant sa montée, posé le reste du temps
const mc = S => { const o = []; let a = 1.35; for (let i = S === 'R' ? 0 : 1; i < 6; i += 2) { const t = 1.9 + 0.52 * i; o.push([a, t + 0.05]); a = t + 0.47; } o.push([a, S === 'R' ? 5.45 : 5.75]); return pose(['to' + S], ...o); };
import { bakeDef } from '../../js/engine/skeleton.js';
import { rouladeAvantBloc } from '../../js/anims/roulements.js';
import { surface } from './solveur.mjs';
import { roulade2 } from '../../comparatif/roulade2.mjs';
// le point « fesses » n'existait pas encore dans la roulade validée
const avecFesses = () => { const b = roulade2(); for (const { P } of b.frames) { const u = [P.l1[0] - P.root[0], P.l1[1] - P.root[1]], l = Math.hypot(...u); P.bt = [P.root[0] - (0.06 * u[0] + 0.05 * u[1]) / l, P.root[1] - (0.06 * u[1] - 0.05 * u[0]) / l, 0]; } return b; };
// Slalom : le bassin suit une vraie ligne qui serpente, large de chaque côté des plots (0,75 m demandés : l'équilibre en rend moins ; l'ancien moteur dérivait et passait du mauvais côté).
const serpent = async () => {
  const { bakeDef: cuire } = await import('../../../CrossFitEPS/js/engine/skeleton.js'), { animDef } = await import('../../../CrossFitEPS/js/anims/index.js'), b = cuire(animDef('slalom')), Z = b.frames.map(f => f.P.root[2]);
  const pas = u => { u = Math.max(0, Math.min(1, u)); return u * u * (3 - 2 * u); }, voulu = x => 0.75 * Math.cos(Math.PI * (x - 1.5) / 1.5) * pas((x - 0.2) / 1.2) * (1 - pas((x - 6.1) / 0.7));
  b.frames = b.frames.map((f, i) => { let m = 0, n = 0; for (let j = i - 17; j <= i + 17; j++) { const q = Math.max(0, Math.min(Z.length - 1, j)); m += Z[q]; n++; } const d = voulu(f.P.root[0]) - m / n, P = {}; for (const k in f.P) P[k] = [f.P[k][0], f.P[k][1], f.P[k][2] + d]; return { ...f, P }; });
  return b;
};
const slalomPret = await serpent();
// Roulade depuis le bloc : l'ancien moteur laissait le corps « tomber » lentement au-dessus du tapis. Ici le corps est reposé sur ses vrais appuis
// (cuisses sur le bloc, puis nuque et dos sur le tapis), sans tenir compte des bras.
const surBloc = () => {
  const b = bakeDef(rouladeAvantBloc()), R = { root: 0.1, bt: 0.085, l1: 0.095, l2: 0.1, nb: 0.075, head: 0.11, shR: 0.055, shL: 0.055, hpR: 0.08, hpL: 0.08, knR: 0.05, knL: 0.05, anR: 0.042, anL: 0.042, heR: 0.024, heL: 0.024, toR: 0.016, toL: 0.016 };
  const bas = b.frames.map(({ P }) => Math.min(...Object.keys(R).map(k => surface(b.props, ...P[k], R[k]).d)));
  b.frames = b.frames.map((f, i) => { let m = 0, n = 0; for (let j = i - 4; j <= i + 4; j++) if (bas[j] !== undefined) { m += bas[j]; n++; } const P = {}; for (const k in f.P) P[k] = [f.P[k][0], f.P[k][1] - m / n, f.P[k][2]]; return { ...f, P }; });
  return b;
};
const talons = { appuis: ['anR', 'anL', 'toR', 'toL', 'mtR', 'mtL', 'mkR', 'mkL', 'knR', 'knL', 'hpR', 'hpL', 'root', 'bt', 'm1', 'm2', 'l1', 'l2', 'nb', 'head', 'shR', 'shL'].map(p => ({ p, t0: 1.3, t1: 4.8, non: true })) }; // au mur, ce sont les talons qui touchent, et eux seuls
const tete = { appuis: [{ p: 'head', t0: 0, t1: 99, non: true }, { p: 'shL', t0: 0, t1: 99, non: true }] }; // les mains portent, jamais la tête
export default {
  GymEPS: { 'roulade-avant-bloc': { source: surBloc, appuis: [...['wrR', 'wrL', 'fiR', 'fiL'].map(p => ({ p, t0: 0.6, t1: 1.84 }))], w: { place: 1 } }, 'roulade-avant': { source: avecFesses, direct: true }, 'rondade-saut': { appuis: ['toR', 'toL'].map(p => ({ p, t0: 2.5, t1: 2.62 })) }, 'atr-dos-mur': talons, 'atr-dos-mur+repere-mains': talons, 'rondade-trampo': tete, 'rondade-trampo+obstacle': tete }, // la roulade validée par Gabin, telle quelle
  CrossFitEPS: {
    crunch: { appuis: dos([0, 0.4], [2.3, 2.8], [4.7, 99]) },
    'crunch-oblique': { appuis: dos([0, 0.4], [1.75, 2.0], [3.35, 3.6], [4.95, 5.2], [6.5, 99]) },
    'toucher-talons': { appuis: dos() },
    'pont-fessier': { appuis: pose(['nb', 'shR', 'shL', ...PIEDS]) },
    'pont-fessier-tenu': { appuis: pose(['nb', 'shR', 'shL', ...PIEDS]) },
    'pont-fessier-explosif': { appuis: pose(['nb', 'shR', 'shL']) },
    'developpe-couche-halteres': { appuis: pose(['nb', 'm2', 'bt', ...PIEDS]) },
    'abduction-hanche': { appuis: cote }, 'abduction-tenue': { appuis: cote },
    'gainage-dynamique': { appuis: [...pose([...MR, 'toL'], [0, 0.5], [2.35, 99]), ...pose([...ML, 'toR'], [0, 3.1], [4.95, 99])] },
    // chevilles tenues par le camarade (prise : peut tirer), genoux au sol tout du long
    'nordic-curl': { appuis: [...pose(['knR', 'knL']), ...pose(['anR', 'anL']).map(a => ({ ...a, prise: true })), ...pose([...MR, ...ML], [3.7, 5.9])] },
    'planche-laterale': { appuis: [...pose(['elR', ...MR, 'anR']), ...pose(['hpR'], [0, 0.6], [5.35, 99])] },
    superman: { appuis: pose(['hpR', 'hpL', 'l1']) },
    'plank-jacks': { appuis: [...pose([...MR, ...ML]), ...pose(['toR', 'toL'], [0, 0.76], [0.97, 1.16], [1.37, 1.46], [1.67, 1.86], [2.07, 2.16], [2.37, 2.56], [2.77, 99])] },
    burpee: { appuis: pose(['toR', 'toL'], [2.33, 2.62], [5.95, 6.24]) },
    'burpee-pompe': { appuis: pose(['toR', 'toL'], [2.21, 2.5], [5.71, 6.0]) },
    slalom: { course: true, w: { place: 0.4 }, source: () => slalomPret, appuis: Array.from({ length: 16 }, (_, i) => ({ p: 'to' + 'RL'[i % 2], t0: 0.8 + 0.28 * i, t1: 0.97 + 0.28 * i })) }, ...Object.fromEntries(['navette', 'montees-genoux', 'talons-fesses', 'corde', 'corde-alterne', 'corde-double', 'corde-bras', 'corde-pieds', 'pas-chasses', 'pogo-jumps'].map(i => [i, { course: true }])), // course, sautillés : l'envol entre deux appuis est normal
    'mountain-climber': { appuis: [...pose([...MR, ...ML], [0.65, 6.25]), ...pose(['toR', 'heR'], [0, 0.62]), ...pose(['toL', 'heL'], [0, 0.95]), ...pose(PIEDS, [6.2, 99]), ...mc('R'), ...mc('L')] },
  },
};
