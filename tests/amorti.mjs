// Réceptions sur les pieds : node tests/amorti.mjs [id…]
// Pour chaque clé `land: true` où les pieds touchent : flexion maximale des genoux (180° - angle hanche-genou-cheville)
// et descente du bassin dans les 0,3 s qui suivent (après, c’est le mouvement suivant : fente, appel…). Un amorti = PETITE flexion (Gabin, 03/12/2026) : genoux ≤ ~45°,
// bassin qui descend de quelques cm. Au-delà : ⚠.
import { animDef, ANIM_IDS } from '../js/anims/index.js';
import { bakeDef } from '../js/engine/skeleton.js';

const ids = process.argv.slice(2).length ? process.argv.slice(2) : ANIM_IDS;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const angle = (u, v) => (Math.acos(Math.max(-1, Math.min(1, (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / Math.hypot(...u) / Math.hypot(...v)))) * 180) / Math.PI;
const flex = (P, s) => angle(sub(P['kn' + s], P['hp' + s]), sub(P['an' + s], P['kn' + s]));
for (const id of ids) {
  let def;
  try { def = animDef(id); } catch { continue; }
  const lands = def.keys.filter(k => k.land && !(k.plant || []).some(p => p.startsWith('hand')));
  if (!lands.length) continue;
  const F = bakeDef(def).frames;
  for (const k of lands) {
    const W = F.filter(f => f.t >= k.t - 0.001 && f.t <= k.t + 0.3);
    if (!W.length) continue;
    const pieds = Math.min(W[0].P.heR[1], W[0].P.heL[1], W[0].P.toR[1], W[0].P.toL[1]);
    if (pieds > 0.15) continue; // pas une réception sur les pieds
    let fl = 0, at = k.t;
    for (const f of W) { const v = Math.max(flex(f.P, 'R'), flex(f.P, 'L')); if (v > fl) { fl = v; at = f.t; } }
    const y0 = W[0].P.root[1], drop = y0 - Math.min(...W.map(f => f.P.root[1]));
    console.log(`${(fl > 50 ? '⚠ ' : '  ') + id.padEnd(34)} réception @${k.t.toFixed(2)}  genoux ${fl.toFixed(0).padStart(3)}° @${at.toFixed(2)}  bassin -${(drop * 100).toFixed(0)} cm  ${k.label || ''}`);
  }
}
