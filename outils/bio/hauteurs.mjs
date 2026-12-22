// node outils/bio/hauteurs.mjs <site> id t1,t2… : hauteur (cm) des points du corps dans le résultat calculé
import fs from 'node:fs'; import path from 'node:path'; import { PTS, NX, I } from './solveur.mjs';
const [, , site, id, ts] = process.argv, d = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'sortie', site, id + '.json')));
for (const t of ts.split(',')) { const f = Math.min(d.n - 1, Math.round(t * 30)); console.log(t.padStart(5), ['head', 'nb', 'l2', 'l1', 'root', 'bt', 'shR', 'shL', 'elR', 'elL', 'wrR', 'wrL', 'hpR', 'hpL', 'knR', 'knL', 'heR', 'heL', 'toR', 'toL'].map(k => k + ' ' + (d.X[f * NX + I[k] * 3 + 1] / 100).toFixed(0)).join('  ')); }
