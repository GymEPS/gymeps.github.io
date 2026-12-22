// Enchaînement : les mouvements calculés joués à la suite. Entre deux figures, on se redresse et on se retourne en deux petits pas.
import { bakeDef, REST } from './skeleton.js';
import { K } from '../anims/pose.js';
import { animDef } from '../anims/index.js';
import { resultat, ajuster } from './calcul.js';

const DEBOUT = { sp: 0, nk: 0, sh: [0, 8, 0], el: 10, wr: 0, hp: [0, 0, 0], kn: 0, an: 0, ff: 1, hf: 0, roll: 0 };
const rond = a => Math.round(a / 360) * 360, doux = u => u * u * (3 - 2 * u);
const pieds = P => [0, 2].map(c => (P.toR[c] + P.toL[c] + P.heR[c] + P.heL[c]) / 4);
const place = (P, dx, dz) => { const o = {}; for (const k in P) o[k] = [P[k][0] + dx, P[k][1], P[k][2] + dz]; return o; };

export function enchainer(items) {
  const frames = [], phases = [], props = []; let cur = null, fin = null;
  items.forEach((it, i) => {
    const def = animDef(it.anim); if (!def) return;
    const b = resultat(it.anim) || bakeDef(def), dep = { ...REST, ...def.keys[0].c }; let dx = 0, dz = 0;
    if (fin) {
      const B0 = b.frames[0], L = rond(cur.lean), Y = rond(cur.yaw), y = u => cur.yaw + (Y + (dep.yaw || 0) - cur.yaw) * u;
      const cible = { ...dep, lean: L + (dep.lean || 0), yaw: y(1) }, base = { ...cur }; for (const q of [cible, base]) { delete q.x; delete q.z; }
      const accroupi = v => ({ ...DEBOUT, lean: L + 15, yaw: y(v), hp: [95, 6, 0], kn: 105, sp: 22, sh: [60, 10, 0] }), assis = v => ({ ...DEBOUT, lean: L - 12, yaw: y(v), hp: [133, 6, 0], kn: 118, sp: 22, nk: 10, sh: [55, 12, 0], ff: 0 });
      // 1) se relever si la figure finit au sol ; 2) demi-tour en deux petits pas ; 3) descendre si la suivante part du sol
      const cles = [[0, base]]; let t = 0; const suit = (d, c) => { t += d; cles.push([t, c]); };
      if (fin.P.root[1] < 0.3 && fin.P.nb[1] < 0.35) suit(0.75, assis(0));
      if (fin.P.root[1] < 0.7) { suit(0.5, accroupi(0)); suit(0.1, accroupi(0)); }
      const debout = t;
      suit(0.6, { ...DEBOUT, lean: L, yaw: y(0.35), hpR: [28, 4, 0], knR: 48 }); const finReprise = 0.4;
      suit(0.28, { ...DEBOUT, lean: L, yaw: y(0.7) }); suit(0.28, { ...DEBOUT, lean: L, yaw: y(1), hpL: [28, 4, 0], knL: 48 });
      const bas = B0.P.root[1], allonge = bas < 0.3 && B0.P.nb[1] < 0.35;
      if (bas < 0.45) { suit(0.25, { ...DEBOUT, lean: L, yaw: y(1) }); suit(0.45, accroupi(1)); if (bas < 0.3 && !(dep.lean > 0)) suit(0.6, assis(1)); if (allonge && dep.lean < -120) suit(0.5, { ...DEBOUT, lean: L - 100, yaw: y(1), hp: [115, 6, 0], kn: 90, sp: 30, nk: 30, ff: 0 }); }
      const debutPose = t - (bas < 0.45 ? 0 : 0.1); suit(bas < 0.45 ? 0.85 : 0.62, cible); suit(0.12, cible);
      const T = bakeDef({ keys: cles.map(([q, c]) => (c === base || c === cible ? { t: q, c } : { ...K(q, c), t: q })) });
      const A = T.frames[0], Z = T.frames[T.frames.length - 1], a = [fin.P.root[0] - A.P.root[0], 0, fin.P.root[2] - A.P.root[2]];
      const zp = pieds(Z.P), bp = pieds(B0.P); dx = zp[0] + a[0] - bp[0]; dz = zp[1] + a[2] - bp[1]; const o = [dx, 0, dz];
      T.frames.forEach((f, n) => {
        if (!n) return; const s0 = 1 - doux(Math.min(1, f.t / finReprise)), s1 = doux(Math.max(0, Math.min(1, (f.t - debutPose) / (T.T - debutPose)))), P = {};
        for (const p in fin.P) P[p] = [0, 1, 2].map(c => f.P[p][c] + a[c] + s0 * (fin.P[p][c] - A.P[p][c] - a[c]) + s1 * (B0.P[p][c] + o[c] - Z.P[p][c] - a[c]));
        ajuster(P, B0.P);
        const h = q => [0, 1, 2].map(c => f.head[q][c] + s0 * (fin.head[q][c] - A.head[q][c]) + s1 * (B0.head[q][c] - Z.head[q][c]));
        frames.push({ t: frames.length / 60, P, head: { fwd: h('fwd'), up: h('up'), right: h('right') } });
      });
    }
    phases.push({ t: frames.length / 60, label: `${phases.length + 1}. ${it.nom}` });
    for (const f of fin ? b.frames.slice(1) : b.frames) frames.push({ t: frames.length / 60, P: place(f.P, dx, dz), head: f.head });
    // matériel : visible seulement pendant sa figure (sinon les figures d'avant passeraient au travers)
    const debutFig = frames.length / 60 - (b.frames.length - (fin ? 1 : 0)) / 60, finFig = frames.length / 60;
    for (const p of b.props || []) { const q = { ...p, de: fin ? debutFig - 0.5 : 0, a: i === items.length - 1 ? 1e9 : finFig }; for (const [a, d] of [['x0', dx], ['x1', dx], ['z0', dz], ['z1', dz]]) if (q[a] !== undefined) q[a] += d; props.push(q); }
    cur = { ...REST }; for (const q of def.keys) Object.assign(cur, q.c);
    fin = frames[frames.length - 1];
  });
  phases.push({ t: frames.length / 60, label: 'Fin : salut !' });
  for (let j = 0; j < 36; j++) frames.push({ ...fin, t: frames.length / 60 });
  return { frames, fps: 60, T: (frames.length - 1) / 60, props, phases, thumb: 1 };
}
