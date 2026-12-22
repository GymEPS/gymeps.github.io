// node outils/bio/flotte.mjs <site> [ids] : passages où RIEN ne touche alors que la chorégraphie ne prévoit pas de saut (fly → land), et sauts prévus qui restent au sol
import fs from 'node:fs'; import path from 'node:path'; import { pathToFileURL } from 'node:url'; import { CONT, surface, NX, I } from './solveur.mjs';
const [, , site, l] = process.argv, dir = path.join(import.meta.dirname, 'sortie', site), { animDef } = await import(pathToFileURL(path.resolve(import.meta.dirname, '../../..', site, 'js/anims/index.js')).href);
const ids = l ? l.split(',') : fs.readdirSync(dir).filter(f => f.endsWith('.json') && f !== 'rapport.json').map(f => f.slice(0, -5));
for (const id of ids) {
  const d = JSON.parse(fs.readFileSync(path.join(dir, id + '.json'))), def = animDef(id); if (!def || def.pinAir?.length) continue;
  const vols = []; let v = null; for (const k of def.keys) { if (k.fly !== undefined) v = k.t; if (k.land && v !== null) { vols.push([v, k.t]); v = null; } }
  const air = [], hmin = []; for (let f = 0; f < d.n; f++) { let m = 9; for (const [, a, b, u, r] of CONT) { const p = [0, 1, 2].map(i => { const x = d.X[f * NX + (typeof a === 'number' ? a : I[a] * 3) + i], y = b === undefined || b === null || b === -1 || b === '' ? x : d.X[f * NX + (typeof b === 'number' ? b : I[b] * 3) + i]; return (x + (y - x) * (u || 0)) / 1e4; }); m = Math.min(m, surface(d.props, ...p, r).d); } hmin.push(m); air.push(m > 0.02); }
  const o = []; for (let f = 0; f < d.n; f++) if (air[f] && !air[f - 1]) { let g = f; while (air[g + 1]) g++; const a = f / 30, b = g / 30; if (!vols.some(([x, y]) => a > x - 0.12 && b < y + 0.17)) o.push(`${a.toFixed(2)}-${b.toFixed(2)} (${(100 * Math.max(...hmin.slice(f, g + 1))).toFixed(0)} cm)`); }
  const sol = vols.filter(([a, b]) => b - a > 0.2 && !air.slice(Math.round(a * 30), Math.round(b * 30) + 1).some(Boolean)).map(q => q.map(x => x.toFixed(2)).join('-'));
  if (o.length || sol.length) console.log(id.padEnd(32), o.length ? 'EN L’AIR ' + o.join(' ') : '', sol.length ? 'NE SAUTE PAS ' + sol.join(' ') : '');
}
