// Figures DEBOUT (tours, battements, pas) : node tests/debout.mjs id…
// Pour chaque image : inclinaison du buste (bassin → base du cou, par rapport à la verticale), écart entre les chevilles,
// hauteur des talons / orteils. Signale : buste penché de plus de 15° sans raison, jambes qui se croisent ou s'écartent
// brusquement, appui qui décolle (aucun pied à moins de 2 cm du sol hors vol), bassin qui se promène.
import { animDef } from '../js/anims/index.js';
import { bakeDef } from '../js/engine/skeleton.js';

const ids = process.argv.slice(2);
const deg = r => (r * 180) / Math.PI;
for (const id of ids) {
  const b = bakeDef(animDef(id));
  const F = b.frames;
  let tiltMax = 0, tiltAt = 0, airMax = 0, airAt = 0, cross = [], ecartMin = 9, ecartMax = 0;
  const r0 = F[0].P.root;
  let derive = 0;
  for (const f of F) {
    const P = f.P;
    const v = [P.nb[0] - P.root[0], P.nb[1] - P.root[1], P.nb[2] - P.root[2]];
    const tilt = deg(Math.acos(v[1] / Math.hypot(...v)));
    if (tilt > tiltMax) { tiltMax = tilt; tiltAt = f.t; }
    const low = Math.min(P.toR[1], P.toL[1], P.heR[1], P.heL[1]);
    if (low > airMax) { airMax = low; airAt = f.t; }
    const ecart = Math.hypot(P.anR[0] - P.anL[0], P.anR[2] - P.anL[2]);
    ecartMin = Math.min(ecartMin, ecart); ecartMax = Math.max(ecartMax, ecart);
    // jambes croisées : la cheville droite passe du côté gauche du bassin (repère du bassin : hanche G - hanche D)
    const hx = [P.hpL[0] - P.hpR[0], P.hpL[2] - P.hpR[2]];
    const ax = [P.anL[0] - P.anR[0], P.anL[2] - P.anR[2]];
    if (hx[0] * ax[0] + hx[1] * ax[1] < -0.02 * Math.hypot(...hx)) cross.push(f.t.toFixed(2));
    derive = Math.max(derive, Math.hypot(P.root[0] - r0[0], P.root[2] - r0[2]));
  }
  console.log(`${id.padEnd(20)} buste penché max ${tiltMax.toFixed(0).padStart(3)}° @${tiltAt.toFixed(2)}  pied le plus bas max ${(airMax * 100).toFixed(1)} cm @${airAt.toFixed(2)}  écart chevilles ${(ecartMin * 100).toFixed(0)}–${(ecartMax * 100).toFixed(0)} cm  bassin s'éloigne de ${(derive * 100).toFixed(0)} cm${cross.length ? '  ⚠ jambes croisées ' + cross.slice(0, 4).join(' ') + (cross.length > 4 ? '…' : '') : ''}`);
}
