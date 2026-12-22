// node outils/bio/exporter.mjs <site> : range les mouvements calculés (sortie/<site>) dans <site>/js/calcul/, un petit fichier par animation
import fs from 'node:fs'; import path from 'node:path'; import { PTS } from './solveur.mjs';
const site = process.argv[2], ici = import.meta.dirname, dir = path.join(ici, 'sortie', site), but = path.resolve(ici, '../../..', site, 'js/calcul');
const U = p => 'file:///' + path.resolve(ici, '../../..', site, p).replaceAll('\\', '/');
const { animDef, ANIM_IDS } = await import(U('js/anims/index.js')), { POINTS } = await import(U('js/engine/calcul.js')).catch(() => ({ POINTS: PTS }));
if (POINTS.join() !== PTS.join()) throw new Error('ordre des points différent entre calcul.js et solveur.mjs');
const ids = site === 'GymEPS' ? [...new Set([...JSON.stringify(await import(U('js/data/familles.js'))).matchAll(/"([a-z0-9-]+(?:\+[a-z0-9-]+)*)"/g)].map(m => m[1]))].filter(i => animDef(i)) : [...ANIM_IDS];
const coder = (A, n, m, pas) => { const o = []; for (let c = 0; c < m; c++) { let a = 0, b = 0; for (let f = 0; f < n; f++) { const x = Math.round(A[f * m + c] / pas), v = x - 2 * a + b; b = a; a = x; let z = v >= 0 ? v * 2 : -v * 2 - 1; while (z >= 128) { o.push(z & 127 | 128); z >>>= 7; } o.push(z); } } return Buffer.from(o).toString('base64'); };
fs.mkdirSync(but, { recursive: true }); const faits = [];
for (const id of ids) {
  const p = path.join(dir, id + '.json'); if (!fs.existsSync(p)) { console.log('MANQUE', id); continue; } const d = JSON.parse(fs.readFileSync(p));
  const o = { n: d.n, X: coder(d.X, d.n, PTS.length * 3, 5), H: coder(d.tete, d.n, 6, 2), props: d.props, phases: d.phases, thumb: d.thumb, rope: d.rope, charges: d.charges };
  fs.writeFileSync(path.join(but, id.replaceAll('+', '__') + '.js'), '// calculé par outils/bio : ne pas modifier à la main\nexport default ' + JSON.stringify(o) + ';\n'); faits.push(id);
}
fs.writeFileSync(path.join(but, 'index.js'), '// liste des mouvements calculés (outils/bio/exporter.mjs)\nexport const CALCULES = ' + JSON.stringify(faits) + ';\n'); console.log(site, faits.length, 'mouvements');
