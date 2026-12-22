// node outils/bio/calcul.mjs <GymEPS|CrossFitEPS> [id1,id2 | tout] [--p=8] : calcule les animations, écrit outils/bio/sortie/<site>/<id>.json + rapport.json
import { fork } from 'node:child_process'; import { pathToFileURL } from 'node:url'; import path from 'node:path'; import fs from 'node:fs';
import { versTableau, symetrique, resoudre, detecter, planifier, controler, PTS, NX, I, surface, CONT } from './solveur.mjs';
const ici = import.meta.dirname, racine = path.resolve(ici, '../../..'), U = p => pathToFileURL(path.join(racine, p)).href, site = process.argv[2];
const { animDef, ANIM_IDS } = await import(U(site + '/js/anims/index.js')), { bakeDef } = await import(U(site + '/js/engine/skeleton.js'));
const reg = (await import(U('GymEPS/outils/bio/reglages.mjs'))).default[site] || {}, dossier = path.join(ici, 'sortie', site); fs.mkdirSync(dossier, { recursive: true });
const POIDS = { haltere: 0.07, kettlebell: 0.16, ballon: 0.06 }; // part du poids du corps
export function lests(charges = []) { const L = []; for (const c of charges) { const m = POIDS[c.k] ?? 0.05, S = c.main === '2' ? ['R', 'L'] : [c.main === 'L' ? 'L' : 'R']; for (const s of S) { const b = { a: 'wr' + s, b: 'fi' + s, u: 0.45, m: m / S.length }; if (c.vol) L.push({ ...b, t1: c.vol.t0 }, { ...b, t0: c.vol.t1 }); else L.push(b); } } return L; }
const V = { sub: (a, b) => a.map((x, i) => x - b[i]), dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cr: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], n: a => { const l = Math.hypot(...a) || 1; return a.map(x => x / l); } };
const tourne = (u, v, x) => { const c = V.dot(u, v), k = V.cr(u, v), kx = V.cr(k, x), kk = V.dot(k, x) / (1 + c || 1e-9); return x.map((q, i) => q * c + kx[i] + k[i] * kk); };
const der3 = (X, n, i, fps) => { const o = []; for (let f = 0; f < n - 3; f++) { let s = 0; for (let d = 0; d < 3; d++) { const v = X[(f + 3) * NX + i * 3 + d] - 3 * X[(f + 2) * NX + i * 3 + d] + 3 * X[(f + 1) * NX + i * 3 + d] - X[f * NX + i * 3 + d]; s += v * v; } o.push(Math.sqrt(s) * fps ** 3); } return o; };
/** Défauts mesurés : glissement des appuis posés, enfoncement, à-coups, longueur des os. */
function defauts(S, props) {
  const { X, n, fps } = S; let gl = 0, enf = 0, ou = '';
  for (let f = 0; f < n; f++) { for (const [k, r] of [['toR', 0.016], ['toL', 0.016], ['heR', 0.024], ['heL', 0.024], ['fiR', 0.012], ['fiL', 0.012], ['wrR', 0.028], ['wrL', 0.028], ['knR', 0.05], ['knL', 0.05], ['elR', 0.036], ['elL', 0.036], ['head', 0.1], ['root', 0.1], ['l2', 0.1], ['l1', 0.095]]) {
    const o = f * NX + I[k] * 3, s = surface(props, X[o], X[o + 1], X[o + 2], r); if (-s.d > enf) { enf = -s.d; ou = k + '@' + (f / fps).toFixed(2); }
    if (f && /^(to|wr)/.test(k)) { const q = o - NX, s0 = surface(props, X[q], X[q + 1], X[q + 2], r); if (s.d < 0.008 && s0.d < 0.008) gl += Math.hypot(X[o] - X[q], X[o + 2] - X[q + 2]); } } }
  let j = 0, c = 0, jm = 0; for (const k of PTS) for (const v of der3(X, n, I[k], fps)) { j += v * v; c++; jm = Math.max(jm, v); }
  return { glisse: 100 * gl, enfonce: 100 * enf, ou, jerk: Math.sqrt(j / c), jerkMax: jm };
}
/** Chorégraphie « libre » : on enlève les mains / pieds figés de l'ancien moteur ; ils deviennent des consignes d'appui (qui, de quand à quand) pour le solveur. */
function libre(d) {
  if (d.pinAir) return [d, []];
  const T = d.keys.at(-1).t, ap = []; let cur = {}, plant = [], prec = 0;
  for (const k of [...d.keys, { t: T + 0.01, plant: [] }]) {
    const vol = k.fly !== undefined; if (k.plant) plant = k.plant; const v = vol ? [] : plant;
    for (const e in cur) if (!v.includes(e)) { ap.push([e, cur[e], vol || k.garde?.includes(e) ? k.t : Math.max(cur[e] + 0.05, k.t > T ? k.t : prec + (k.t - prec) * (d.lache ?? 0.35))]); delete cur[e]; } // l'appui se quitte au début du mouvement vers la pose suivante
    prec = k.t;
    for (const e of v) if (cur[e] === undefined) cur[e] = k.t;
  }
  const appuis = ap.flatMap(([e, t0, t1]) => { const S = e.slice(-1); return e.startsWith('hand') ? [{ p: 'wr' + S, t0, t1 }, { p: 'fi' + S, t0, t1 }] : [{ p: 'to' + S, t0, t1 }]; });
  // sol: ['shR', 'nb'…] dans une clé = ces points du corps touchent le sol de cette clé à la prochaine clé qui redonne `sol`
  let sc = null; for (const k of [...d.keys, { t: T + 0.01, sol: [] }]) if (k.sol) { if (sc) for (const p of sc.sol) appuis.push({ p, t0: sc.t, t1: k.t }); sc = k; }
  return [{ ...d, keys: d.keys.map(k => (k.plant ? { ...k, plant: [] } : k)) }, appuis];
}
/** Instant d'une ancre de matériel ('land', 'plant:handL', 'fly#2'…), lu dans la chorégraphie d'origine. */
function instant(keys, at) {
  if (typeof at !== 'string') return at;
  const [kN, eff] = at.split(':'), [k, n = '1'] = kN.split('#'), h = keys.filter(q => (k === 'plant' ? q.plant?.includes(eff) : q[k] !== undefined && q[k] !== false));
  return (+n < 0 ? h[h.length + +n] : h[+n - 1])?.t ?? 0;
}
/** Hors des sauts prévus (fly → land), le corps n'est JAMAIS en l'air : tout trou entre deux appuis est comblé (l'appui d'avant tient, celui d'après se pose plus tôt). */
function combler(plan, X, n, vols, courses) {
  const C = plan.contacts, vol = f => vols.some(([a, z]) => f / 30 > a + 0.01 && f / 30 < z - 0.01), course = f => courses.some(([a, z]) => f / 30 >= a && f / 30 <= z);
  const membre = q => q.c.n.slice(0, -1).replace('he', 'to').replace('fi', 'wr') + q.c.n.slice(-1), P = (f, q) => [0, 2].map(d => X[f * NX + q.c.a * 3 + d]);
  for (let f = 0; f < n; f++) {
    if (C[f].length || vol(f) || course(f)) continue; let g = f; while (g + 1 < n && !C[g + 1].length && !vol(g + 1) && !course(g + 1)) g++;
    const av = f > 0 ? C[f - 1] : [], ap = g + 1 < n ? C[g + 1] : [], met = (h, L, vit = 0) => { for (const q of L) if (!C[h].some(o => o.k === q.k)) C[h].push({ ...q, impose: true, vit }); };
    const pas = av.length && ap.length && av.some(q => ap.some(o => membre(o) === membre(q))), loin = pas && av.some(q => ap.some(o => o.k === q.k && Math.hypot(...P(f - 1, q).map((x, d) => x - P(g + 1, o)[d])) > 0.05));
    const mil = !av.length ? f - 1 : !ap.length ? g : (f + g) >> 1;
    for (let h = f; h <= g; h++) { if (pas) met(h, av.filter(q => ap.some(o => o.k === q.k)).length ? av.filter(q => ap.some(o => o.k === q.k)) : h <= mil ? av : ap, loin ? 9 : 0); else { if (h <= mil + 1 && av.length) met(h, av); if (h >= mil && ap.length) met(h, ap); } }
    const poses = new Set(C.slice(f, g + 1).flatMap(L => L.map(q => q.c.n))); plan.levee = (plan.levee || []).filter(l => l.f < f || l.f > g || !l.g.some(p => poses.has(p)));
    f = g;
  }
}
function un(id, passe = 0, cale = {}) {
  const d00 = animDef(id), r = reg[id] || {};
  // matériel ancré : instant fixé d'après la chorégraphie, puis place recalée sur l'endroit où le corps passe VRAIMENT après calcul
  const ancres = (d00.props || []).map((p, i) => (p.at === undefined ? null : { i, t: instant(d00.keys, p.at), ref: p.ref || 'root', dx: p.dx || 0, p }));
  const d0 = { ...d00, props: (d00.props || []).map((p, i) => { if (!ancres[i]) return p; if (cale[i] === undefined) return { ...p, at: ancres[i].t }; return { ...p, at: undefined, x0: cale[i] + p.x0, x1: cale[i] + p.x1 }; }) };
  const [d, plants] = r.ancien ? [d0, []] : libre(d0), b = r.source ? r.source() : bakeDef(d), ref = versTableau(b), av0 = r.source ? ref : versTableau(bakeDef(d0)), opt = { props: b.props || [], prises: d.pinAir, lest: lests(d.charges), iters: 90, ...r, appuis: [...plants, ...(r.appuis || [])] };
  // 1) mise en place : seuls les appuis imposés tiennent le corps ; 2) on en déduit qui est posé et qui fait un pas ; 3) mécanique progressive puis complète
  // clés marquées `roule` : à chaque image, c'est le point le plus bas du DOS qui porte (nuque → épaules → dos → fesses), posé sans glisser
  const ro = []; let r0 = null; for (const k of [...d.keys, { t: 1e9, roule: false }]) if (k.roule !== undefined) { if (k.roule && r0 === null) r0 = k.t; if (!k.roule && r0 !== null) { ro.push([r0, Math.min(k.t, b.T)]); r0 = null; } }
  for (const [t0, t1] of ro) { const DOS = [['nb', 0.075], ['shR', 0.055], ['shL', 0.055], ['l2', 0.1], ['l1', 0.095], ['root', 0.1], ['bt', 0.085]], on = {}; for (let f = Math.ceil(t0 * 30); f <= Math.min(ref.n - 1, Math.floor(t1 * 30)); f++) { const h = DOS.map(([k, r]) => { const o = f * NX + I[k] * 3; return surface(b.props, ref.X[o], ref.X[o + 1], ref.X[o + 2], r).d; }), m = Math.min(...h); DOS.forEach(([k], i) => { if (h[i] < m + 0.012) (on[k] ??= []).push(f); }); }
    for (const p in on) { let a = on[p][0], q = a; for (const f of [...on[p].slice(1), 1e9]) { if (f > q + 2) { if (q > a) opt.appuis.push({ p, t0: a / 30, t1: q / 30 }); a = f; } q = f; } } }
  // en vol (fly → land) : aucun appui, et le bassin suit la hauteur prévue
  let v0 = null; const vols = []; for (const k of d.keys) { if (k.fly !== undefined) v0 = k.t; if (k.land && v0 !== null) { vols.push([v0, k.t]); v0 = null; } }
  for (const [a, z] of vols) for (const p of CONT) opt.appuis.push({ p: p[0], t0: a + 0.05, t1: z - 0.05, non: true });
  opt.sym = r.sym ?? symetrique(ref.X, ref.n);
  opt.vols = vols; if (d.charge) opt.charge = d.charge;
  const C0 = detecter(ref.X, ref.n, ref.fps, opt.props, opt).map(L => L.map(q => (q.impose || q.prise ? q : { ...q, glisse: true })));
  const impose = opt.appuis.some(a => !a.non); let s = ref;
  if (impose && !r.direct) s = resoudre(ref, { ...opt, contacts: C0, w: { ...(r.w || {}), force: 0, moment: 0, glisse: 2, os: 15 }, iters: 25 });
  const plan = r.direct ? { contacts: C0 } : planifier(s.X, s.n, s.fps, opt.props, opt), courses = r.course ? [[0, b.T]] : []; { let c0 = null; for (const k of d.keys) { if (k.course) c0 = k.t; if (k.course === false && c0 !== null) { courses.push([c0, k.t]); c0 = null; } } }
  if (!r.direct && !d.pinAir?.length) combler(plan, s.X, s.n, vols, courses);
  const P0 = { ...opt, ...plan, pose0: ref.X };
  if (!r.direct) for (const [w, iters] of [[{ force: 0, moment: 0, os: 15 }, 20], [{ force: 0.7, moment: 2.5, os: 25 }, 25], [{ force: 2.5, moment: 10, os: 60 }, 25], [{ os: 150 }, 40], [{}, 40]]) s = resoudre(s, { ...P0, w: { ...(r.w || {}), ...w }, iters });
  let trop = false; for (const a of ancres) if (a) { const f = Math.min(s.n - 1, Math.round(a.t * 30)), x = s.X[f * NX + I[a.ref] * 3] + a.dx, e = Math.abs(b.props[a.i].x0 - a.p.x0 - x); cale[a.i] = x; if (e > (a.p.k === 'mark' ? 9 : 0.05)) trop = true; if (a.p.k === 'mark') b.props[a.i] = { ...b.props[a.i], x0: x + a.p.x0, x1: x + a.p.x1 }; }
  if (trop && passe < 3) return un(id, passe + 1, cale);
  const av = controler(av0, { props: opt.props, prises: opt.prises, lest: opt.lest }), ap = r.direct ? av : controler(s, { ...opt, contacts: s.contacts });
  const tete = []; for (let f = 0; f < s.n; f++) { const F = b.frames[f * 2], g = (X, k) => { const o = f * NX + I[k] * 3; return [X[o], X[o + 1], X[o + 2]]; }, u = V.n(V.sub(g(ref.X, 'head'), g(ref.X, 'nb'))), v = V.n(V.sub(g(s.X, 'head'), g(s.X, 'nb'))); tete.push(...tourne(u, v, F.head.fwd), ...tourne(u, v, F.head.up)); }
  let ec = 0; for (let i = 0; i < s.X.length; i++) ec = Math.max(ec, Math.abs(s.X[i] - ref.X[i]));
  const court = q => ({ possible: q.possible, force: q.force, moment: q.moment, pic: q.pic });
  const rap = { id, avant: { ...court(av), ...defauts(av0, opt.props) }, apres: { ...court(ap), ...defauts(s, opt.props) }, ecart: ec, it: s.it, detail: s.detail, T: b.T, pires: ap.err.map((e, i) => [((i + 1) / 30).toFixed(2), e[0], e[1]]).filter(e => e[1] > 0.15 || e[2] > 0.03).map(e => e[0]) };
  // chronologie des appuis : à quels moments chaque point est posé, et ce qui glisse malgré tout
  const chrono = {}; plan.contacts.forEach((L, f) => L.forEach(k => (chrono[k.c.n] ??= []).push(f))); rap.appuis = Object.fromEntries(Object.entries(chrono).map(([k, F]) => { const o = []; let a = F[0], p = F[0], g = 0; const c = plan.contacts[F[0]].find(q => q.c.n === k).c, P = f => [0, 2].map(d => s.X[f * NX + c.a * 3 + d]); for (const f of [...F.slice(1), 1e9]) { if (f !== p + 1) { const u = P(a), v = P(p); o.push(`${(a / 30).toFixed(2)}-${(p / 30).toFixed(2)}${Math.hypot(u[0] - v[0], u[1] - v[1]) > 0.03 ? '!' + (100 * Math.hypot(u[0] - v[0], u[1] - v[1])).toFixed(0) : ''}`); a = f; } p = f; } void g; return [k, o.join(' ')]; }));
  const q = a => Array.from(a, x => Math.round(x * 1e4)); // dixième de millimètre
  fs.writeFileSync(path.join(dossier, id + '.json'), JSON.stringify({ id, n: s.n, fps: 30, X: q(s.X), tete: Array.from(tete, x => Math.round(x * 1e3)), props: b.props || [], phases: b.phases, thumb: b.thumb, rope: b.rope, charges: d.charges, rapport: rap }));
  return rap;
}
export const ligne = r => `${r.id.padEnd(30)} possible ${r.avant.possible.toFixed(0).padStart(3)}→${r.apres.possible.toFixed(0).padStart(3)}%  glisse ${r.avant.glisse.toFixed(0)}→${r.apres.glisse.toFixed(0)}cm  enf ${r.apres.enfonce.toFixed(1)}${r.apres.enfonce > 0.8 ? '(' + r.apres.ou + ')' : ''}  jerk ${r.avant.jerk.toFixed(0)}→${r.apres.jerk.toFixed(0)}  pic ${r.apres.pic.toFixed(1)}g  écart ${(100 * r.ecart).toFixed(0)}cm${r.pires.length ? '  ⚠' + r.pires[0] + '…' + r.pires.at(-1) + '×' + r.pires.length : ''}`;
/** Animations réellement affichées par le site (données), y compris les variantes « animation+matériel » de Gym EPS. */
export async function visibles() {
  if (site !== 'GymEPS') return [...ANIM_IDS];
  const t = JSON.stringify(await import(U(site + '/js/data/familles.js'))), v = new Set([...t.matchAll(/"([a-z0-9-]+(?:\+[a-z0-9-]+)*)"/g)].map(m => m[1]));
  return [...v].filter(i => animDef(i));
}
if (process.send) process.on('message', id => { try { process.send(un(id)); } catch (e) { process.send({ id, erreur: e.stack }); } });
else {
  const ids = !process.argv[3] || process.argv[3] === 'tout' ? await visibles() : process.argv[3].split(','), np = Math.min(ids.length, +(process.argv.find(a => a.startsWith('--p='))?.slice(4) || 8)), fic = path.join(dossier, 'rapport.json');
  const R = fs.existsSync(fic) ? JSON.parse(fs.readFileSync(fic)) : {}; let reste = ids.length;
  for (let i = 0; i < np; i++) { const p = fork(import.meta.filename, [site]); const suite = () => (ids.length ? p.send(ids.shift()) : p.kill()); p.on('message', r => { reste--; if (r.erreur) console.log(r.id, r.erreur); else { R[r.id] = r; console.log(ligne(r)); } if (!reste) fs.writeFileSync(fic, JSON.stringify(R)); suite(); }); suite(); }
}
