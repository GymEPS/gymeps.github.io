// node outils/bio/voir.mjs <site> id1,id2 : détail des conflits restants
import fs from 'node:fs'; const [site, ids] = process.argv.slice(2), r = JSON.parse(fs.readFileSync(import.meta.dirname + '/sortie/' + site + '/rapport.json'));
for (const id of ids.split(',')) console.log(id, r[id].it, Object.entries(r[id].detail).filter(e => e[1] > 1).map(e => e[0] + ':' + e[1].toFixed(0)).join(' '), '|', r[id].pires.join(' ').slice(0, 260));
if (process.argv[4]) for (const id of ids.split(',')) console.log(id, r[id].appuis);
