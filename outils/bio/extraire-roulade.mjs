// Tire de la roulade validée (comparatif/roulade2.mjs) une table de poses K() réutilisable par toutes les roulades.
import { roulade2 } from '../../comparatif/roulade2.mjs';
const b = roulade2(), q = b.temps, D = 180 / Math.PI; let mem = {};
const ang = (A, B, v0) => { const d = [B[0] - A[0], B[1] - A[1]]; return v0 === 'haut' ? Math.atan2(d[0], d[1]) * D : Math.atan2(d[0], -d[1]) * D; }; // haut : 0 = vertical, + = vers l'avant ; bas : 0 = vers le bas, + = vers l'avant
const suit = (k, a) => { if (mem[k] !== undefined) { while (a - mem[k] > 180) a -= 360; while (a - mem[k] < -180) a += 360; } return (mem[k] = a); };
const L = [];
for (let i = 0; i < b.frames.length; i++) { const P = b.frames[i].P;
  const lean = suit('l', ang(P.root, P.l1, 'haut')), c1 = suit('c', ang(P.l1, P.l2, 'haut')), c2 = suit('d', ang(P.l2, P.nb, 'haut')), t = suit('t', ang(P.nb, P.hj, 'haut'));
  const th = ang(P.hpR, P.knR), sn = ang(P.knR, P.anR), ar = ang(P.shR, P.elR), fa = ang(P.elR, P.wrR), m = ang(P.wrR, P.fiR), pied = ang(P.anR, P.toR);
  L.push({ t: b.frames[i].t, lean, l1: c1 - lean, l2: c2 - c1, nk: t - c2, hp: suit('h', th + lean), kn: suit('k', th - sn), an: 90 - 17 - (pied - sn) , sh: suit('s', ar + c2), el: suit('e', fa - ar), wr: suit('w', m - fa) }); }
const n = x => +(((x + 540) % 360 + 360) % 360 - 180).toFixed(0);
console.log(q);
const pas = [0, q.tM * 0.5, q.tM * 0.8, q.tM, (q.tM + q.tP) / 2, q.tP, q.tN, q.tN + 0.12, q.tN + 0.24, q.tN + 0.36, q.tF, q.tF + 0.1, q.tF + 0.2, q.tF + 0.35, q.tF + 0.55, q.tF + 0.72, b.T];
for (const t of pas) { const a = L[Math.min(L.length - 1, Math.round(t * 60))]; console.log(`  [${(t - q.tN).toFixed(2)}, ${a.lean.toFixed(0)}, ${n(a.l1)}, ${n(a.l2)}, ${n(a.nk)}, ${n(a.hp)}, ${n(a.kn)}, ${n(a.an)}, ${((a.sh % 360 + 450) % 360 - 90).toFixed(0)}, ${n(a.el)}, ${n(a.wr)}],`); }
