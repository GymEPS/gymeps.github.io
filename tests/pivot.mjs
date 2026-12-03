// Tours debout : node tests/pivot.mjs id t0 t1 — pendant la rotation (de t0 à t1), de combien chaque orteil posé
// s'éloigne de sa position de départ (un pivot propre sur la demi-pointe ≈ quelques cm) et hauteur des orteils / talons.
import { animDef } from '../js/anims/index.js';
import { bakeDef } from '../js/engine/skeleton.js';

const [id, a, z] = process.argv.slice(2);
const t0 = +a, t1 = +z;
const F = bakeDef(animDef(id)).frames.filter(f => f.t >= t0 && f.t <= t1);
for (const k of ['toR', 'toL']) {
  const p0 = F[0].P[k];
  let d = 0, yMax = 0;
  for (const f of F) { d = Math.max(d, Math.hypot(f.P[k][0] - p0[0], f.P[k][2] - p0[2])); yMax = Math.max(yMax, f.P[k][1]); }
  console.log(`${id} ${k} : s'éloigne de ${(d * 100).toFixed(1)} cm, hauteur max ${(yMax * 100).toFixed(1)} cm`);
}
const r = F.map(f => f.P.root);
console.log(`bassin : ${(Math.hypot(r.at(-1)[0] - r[0][0], r.at(-1)[2] - r[0][2]) * 100).toFixed(1)} cm ; talons min ${(Math.min(...F.map(f => Math.min(f.P.heR[1], f.P.heL[1]))) * 100).toFixed(1)} cm`);
