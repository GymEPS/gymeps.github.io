// node outils/bio/ref.mjs <site> id t1,t2… : hauteur au-dessus du support (cm) des points d'appui possibles dans l'ANCIENNE cuisson
import path from 'node:path'; import { pathToFileURL } from 'node:url'; import { surface, CONT } from './solveur.mjs';
const [, , site, id, ts] = process.argv, U = p => pathToFileURL(path.resolve(import.meta.dirname, '../../..', site, p)).href;
const { animDef } = await import(U('js/anims/index.js')), { bakeDef } = await import(U('js/engine/skeleton.js')), d = animDef(id), b = bakeDef(d);
console.log(id, 'pinAir', d.pinAir, 'props', (b.props || []).length, d.keys.slice(0, 3).map(k => JSON.stringify(k.plant) + (k.drive ? ' drive' : '')).join(' | '));
for (const t of ts.split(',')) { const P = b.frames[Math.min(b.frames.length - 1, Math.round(t * 60))].P; console.log(t, CONT.map(([n, a, c, u, r]) => { const p = c ? P[a].map((x, i) => x * (1 - u) + P[c][i] * u) : P[a]; return [n, 100 * surface(b.props, ...p, r).d]; }).filter(q => q[1] < 9).map(q => q[0] + ' ' + q[1].toFixed(1)).join('  ')); }
