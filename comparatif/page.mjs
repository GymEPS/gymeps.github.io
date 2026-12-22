import * as THREE from '../js/vendor/three.module.min.js';
import { roulade2 } from './roulade2.mjs'; import { analyse, resume } from './mesures.mjs';
import { Stage3D } from '../js/engine/render3d.js'; import { frameAt, bakeDef } from '../js/engine/skeleton.js'; import { VIEWS } from '../js/engine/render.js'; import { rouladeAvant } from '../js/anims/roulements.js';
const $ = s => document.querySelector(s), B = [bakeDef(rouladeAvant()), roulade2()], A = B.map(analyse), R = B.map(resume);
const TT = Math.max(B[0].T, B[1].T), FIN = 0.8, vide = { knR: [0, .5, 0], knL: [0, .5, 0], root: [0, .5, 0], fiR: [0, 1.98, 0], fiL: [0, 0, 0] };
const fit = (d, h) => ({ frames: [{ P: { ...vide, fiR: [0, h, 0], head: [-d, h / 2, 0], toR: [d, 0, 0], toL: [d, 0, 0] } }], props: [] });
const vue = [{ yaw: VIEWS.profil.yaw, pitch: VIEWS.profil.pitch }]; let t = 0, joue = !matchMedia('(prefers-reduced-motion: reduce)').matches, vit = 0.5, poids = true, sale = true;
const S = B.map((b, k) => {
  const cv = $('#c' + k), st = new Stage3D(b, { suit: k ? '#22d3ee' : '#f59e0b' }), g = cv.getContext('2d');
  const mk = (geo, c) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: c, depthTest: false, transparent: true, opacity: 0.9 })); m.renderOrder = 9; st.scene.add(m); return m; };
  const boule = mk(new THREE.SphereGeometry(0.035, 16, 12), '#ffffff'), disque = mk(new THREE.CylinderGeometry(0.06, 0.06, 0.012, 24), '#4ade80');
  let drag = null; cv.onpointerdown = e => { drag = [e.clientX, e.clientY, vue[0].yaw, vue[0].pitch]; cv.setPointerCapture(e.pointerId); };
  cv.onpointermove = e => { if (!drag) return; vue[0] = { yaw: drag[2] - (e.clientX - drag[0]) * 0.5, pitch: Math.max(-5, Math.min(80, drag[3] + (e.clientY - drag[1]) * 0.4)) }; document.querySelectorAll('[data-v]').forEach(x => x.classList.remove('on')); sale = true; }; cv.onpointerup = cv.onpointercancel = () => { drag = null; };
  return { b, cv, g, st, boule, disque, box: cv.parentElement };
});
function dessine() {
  S.forEach((s, k) => {
    const tt = Math.min(t, s.b.T), i = Math.min(A[k].length - 1, Math.round(tt * 60)), a = A[k][i], f = frameAt(s.b, tt), w = s.cv.clientWidth, h = s.cv.clientHeight, dpr = Math.min(2, devicePixelRatio || 1);
    if (s.cv.width !== Math.round(w * dpr) || s.cv.height !== Math.round(h * dpr)) { s.cv.width = Math.round(w * dpr); s.cv.height = Math.round(h * dpr); }
    const bon = !a.vol && a.ecart < 0.03; s.boule.visible = s.disque.visible = poids;
    s.boule.position.set(a.com[0], a.com[1], 0); s.disque.position.set(Math.max(a.com[0] - 1.2, Math.min(a.com[0] + 1.2, a.zmp)), 0.008, 0); s.disque.material.color.set(bon ? '#4ade80' : '#fb7185');
    const etroit = w < 620; s.st.draw(s.g, w, h, dpr, f, { yaw: vue[0].yaw, pitch: vue[0].pitch, center: [etroit ? f.P.root[0] : 1.45, 0.95, 0], fitB: fit(etroit ? 0.8 : 1.95, 1.98) });
    const p = s.b.phases.filter(q => q.t <= tt + 1e-6).at(-1), ph = s.box.querySelector('.phase'), sl = s.box.querySelector('.sol'); if (ph.textContent !== p.label) ph.textContent = p.label;
    const txt = `<span class="mut">Touche le sol :</span><b>${a.vol ? 'rien' : a.noms.join(', ')}</b><span class="${bon ? 'ok' : 'ko'}">${bon ? 'équilibre possible' : 'équilibre impossible'}</span>`; if (sl.dataset.x !== txt) { sl.innerHTML = txt; sl.dataset.x = txt; }
  });
  $('#t').value = Math.round(1000 * Math.min(1, t / TT));
}
let der = performance.now();
requestAnimationFrame(function boucle(n) { const d = Math.min(0.05, (n - der) / 1000); der = n; if (joue) { t += d * vit; if (t > TT + FIN * vit) t = 0; sale = true; } if (sale) { sale = false; dessine(); } requestAnimationFrame(boucle); });
const maj = () => { $('#play').textContent = joue ? 'Pause' : 'Lecture'; sale = true; };
$('#play').onclick = () => { joue = !joue; maj(); }; $('#t').oninput = e => { joue = false; t = e.target.value / 1000 * TT; maj(); };
document.querySelectorAll('[data-s]').forEach(b => (b.onclick = () => { vit = +b.dataset.s; document.querySelectorAll('[data-s]').forEach(x => x.classList.toggle('on', x === b)); }));
document.querySelectorAll('[data-v]').forEach(b => (b.onclick = () => { vue[0] = { yaw: VIEWS[b.dataset.v].yaw, pitch: VIEWS[b.dataset.v].pitch }; document.querySelectorAll('[data-v]').forEach(x => x.classList.toggle('on', x === b)); sale = true; }));
$('#poids').onclick = e => { poids = !poids; e.target.classList.toggle('on', poids); e.target.setAttribute('aria-pressed', poids); sale = true; }; addEventListener('resize', () => (sale = true)); maj();
window.__cmp = { aller: x => { joue = false; t = x; maj(); dessine(); } };
// ---- images fixes
const q = B[1].temps, D = [
  ['1. Poser les mains', 0.55, q.tM, 'Mains à 38 cm du sol', 'La consigne « poser les mains » s’affiche, mais elles sont en l’air.', 'Mains à plat au sol', 'Doigts devant, bras prêts à porter le corps.'],
  ['2. Pousser sur les jambes', 1.0, (q.tM + q.tP) / 2 + 0.06, 'Toujours pas d’appui', 'Les bras pendent à côté des jambes, rien ne porte le haut du corps.', 'Les mains portent, les jambes poussent', 'Talons levés, bassin qui monte, menton rentré.'],
  ['3. Poser la nuque', 1.46, q.tN + 0.03, 'Nuque et tête touchent en même temps', 'Les avant-bras sont couchés au sol et n’amortissent pas.', 'La nuque se pose, pas la tête', 'Les bras plient et freinent la descente, juste derrière la nuque.'],
  ['4. Rouler en boule', 1.68, (q.tS + q.tF) / 2 - 0.05, 'Bras lancés derrière', 'Le corps s’ouvre au lieu de rester groupé.', 'Boule serrée, dos rond', 'Les mains vont vers les tibias, le dos se déroule vertèbre après vertèbre.'],
  ['5. Se relever', 2.26, q.tF + 0.24, 'Fesses loin derrière les pieds', 'Dans cette position, un élève retombe assis.', 'Poids au-dessus des pieds', 'Buste penché, bras devant : on peut se relever sans les mains.']];
for (const [titre, t0, t1, a0, b0, a1, b1] of D) {
  const d = document.createElement('div'); d.className = 'duo'; d.innerHTML = `<h3>${titre}</h3><figure class="o"><canvas width="640" height="400"></canvas><figcaption><b>${a0}</b>${b0}</figcaption></figure><figure class="n"><canvas width="640" height="400"></canvas><figcaption><b>${a1}</b>${b1}</figcaption></figure>`; $('#duos').append(d);
  [t0, t1].forEach((tt, k) => { const f = frameAt(B[k], tt); S[k].boule.visible = S[k].disque.visible = false; S[k].st.draw(d.querySelectorAll('canvas')[k].getContext('2d'), 640, 400, 1, f, { yaw: VIEWS.profil.yaw, pitch: VIEWS.profil.pitch, center: [f.P.root[0] + 0.1, 0.5, 0], fitB: fit(0.75, 1.0) }); });
}
// ---- mesures
const n = (x, d = 0) => x.toFixed(d).replace('.', ','), vm = A.map(a => Math.max(...a.map(x => Math.hypot(...x.v)))), mains = A.map(a => a.filter(x => x.noms.includes('main')).length / 60), vol = A.map(a => a.filter(x => x.vol).length / 60), dist = B.map(b => b.frames.at(-1).P.root[0] - b.frames[0].P.root[0]);
$('#tab').innerHTML = [['Temps où l’équilibre est possible', n(R[0].equilibre) + ' %', n(R[1].equilibre) + ' %'], ['Durée d’appui des mains au sol', n(mains[0], 2) + ' s', n(mains[1], 2) + ' s'], ['Tête qui touche le sol', n(R[0].tete, 2) + ' s', n(R[1].tete, 2) + ' s'],
  ['Distance parcourue', n(dist[0], 1) + ' m', n(dist[1], 1) + ' m'], ['Vitesse maximale du corps', n(vm[0], 1) + ' m/s', n(vm[1], 1) + ' m/s'], ['Corps en l’air, sans aucun appui', n(vol[0], 2) + ' s', n(vol[1], 2) + ' s'],
  ['Glissement des mains et des pieds posés', n(R[0].glisse) + ' cm', n(R[1].glisse) + ' cm'], ['À-coups (plus petit = plus fluide)', n(R[0].jerk), n(R[1].jerk)]].map(l => `<tr>${l.map(c => `<td>${c}</td>`).join('')}</tr>`).join('');
sale = true;
