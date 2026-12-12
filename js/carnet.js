// Comptes élèves, « Mes niveaux » (les 6 familles), « Mes fiches » et espace professeur (tableau de réussite).
// Repris de CrossFit EPS (demande de Gabin 02/12/2026). Tout passe par des fonctions Supabase
// (supabase/gymeps-comptes.sql) : les tables sont fermées au public, chaque fonction vérifie le jeton de session.
// Données d'élèves mineurs : rien n'est envoyé ailleurs.
import { PAGES, CLASSES } from './data/carnet.js';
import { FAMILLES, NIVEAUX, figureDuCode, lettreDuCode } from './data/familles.js';

const SUPA = { url: 'https://vvsmienmspftdzqykhnt.supabase.co', key: 'sb_publishable_D0cEBEyEtCTA6Ys1xsQKoA_-uN-BEEN' };
// Plusieurs élèves connectés sur la même tablette : chaque élève garde SA session ; la tablette en retient la liste
// (sessionStorage : tout s'efface en fermant l'onglet) et un « élève actif ». Durées (demande de Gabin 03/12/2026) :
// élève déconnecté automatiquement au bout de 5 h (un camarade ne peut plus ouvrir son compte après le cours),
// professeur au bout d'un mois (gardé sur l'appareil, localStorage) ; case « C'est ma tablette » : 1 an (08/12/2026). Le serveur applique les mêmes durées.
const KEY = 'gymeps:groupe';
const KEY_PERSO = 'gymeps:session';   // localStorage : le compte gardé sur l'appareil (professeur 1 mois, ou case « C'est ma tablette » 1 an)
const MAX_GROUPE = 6;
const DUREE_ELEVE = 5 * 3600e3, DUREE_PROF = 30 * 24 * 3600e3;
// case « C'est ma tablette, rester connecté » (demande de Gabin 08/12/2026) : 1 an, élève ou professeur, gardé sur l'appareil
const DUREE_PERSO = 365 * 24 * 3600e3;
const valide = c => c && c.jeton && !(c.fin && c.fin < Date.now());
const NIV = '__niveaux';     // « page » spéciale de la file d'attente : les niveaux des 6 familles
const LETTRES = Object.keys(NIVEAUX);
let ctx = null;              // { app, $, esc, setAccent }
let groupe = [];
let moi = null;

const memeEleve = (a, b) => a.prenom.toLowerCase() === b.prenom.toLowerCase() && a.nom.toLowerCase() === b.nom.toLowerCase();
function sauverGroupe() {
  try { sessionStorage.setItem(KEY, JSON.stringify({ comptes: groupe.map(({ jeton, prenom, nom, admin, fin, perso }) => ({ jeton, prenom, nom, admin, fin, perso })), actif: groupe.indexOf(moi) })); } catch { /* navigation privée */ }
}
function lireGroupe() {
  try {
    const g = JSON.parse(sessionStorage.getItem(KEY) || 'null');
    if (g && Array.isArray(g.comptes) && g.comptes.filter(valide).length) { groupe = g.comptes.filter(valide); moi = groupe[g.actif] || groupe[0] || null; return; }
  } catch { /* */ }
  try { const s = JSON.parse(localStorage.getItem(KEY_PERSO) || 'null'); if (valide(s)) { groupe = [{ ...s, perso: true }]; moi = groupe[0]; } else if (s) localStorage.removeItem(KEY_PERSO); } catch { /* */ }
}
function ajouterCompte(r, longue = false) {
  const i = groupe.findIndex(c => memeEleve(c, r));
  const admin = !!r.admin;
  const perso = admin || longue;
  const c = { jeton: r.jeton, prenom: r.prenom, nom: r.nom, admin, perso, fin: Date.now() + (longue ? DUREE_PERSO : admin ? DUREE_PROF : DUREE_ELEVE) };
  if (i >= 0) groupe[i] = c; else groupe.push(c);
  moi = c;
  if (perso) { try { localStorage.setItem(KEY_PERSO, JSON.stringify({ jeton: c.jeton, prenom: c.prenom, nom: c.nom, admin, fin: c.fin })); } catch { /* */ } }
  sauverGroupe(); majMenu();
}
function retirerCompte(c) {
  groupe = groupe.filter(x => x !== c);
  // on compare aussi le jeton : après un rechargement de page, le compte gardé sur l'appareil doit partir quand même
  try { const s = JSON.parse(localStorage.getItem(KEY_PERSO) || 'null'); if (c.perso || (s && s.jeton === c.jeton)) localStorage.removeItem(KEY_PERSO); } catch { /* */ }
  if (moi === c) moi = groupe[0] || null;
  sauverGroupe(); majMenu();
}
function choisir(c) { moi = c; sauverGroupe(); majMenu(); }
export const connecte = () => moi;

async function rpc(nom, args) {
  const r = await fetch(`${SUPA.url}/rest/v1/rpc/${nom}`, {
    method: 'POST',
    headers: { apikey: SUPA.key, Authorization: 'Bearer ' + SUPA.key, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  });
  const txt = await r.text();
  let data = null;
  try { data = JSON.parse(txt); } catch { /* */ }
  if (!r.ok) {
    const msg = (data && (data.message || data.hint)) || 'Problème de connexion au serveur';
    const err = new Error(msg); err.session = /session/.test(msg); throw err;
  }
  if (data && data.erreur) throw new Error(data.erreur);
  return data;
}
/** Appel au nom d'un compte précis (par défaut l'élève actif) ; session expirée → ce compte est retiré de la tablette. */
const appel = async (nom, args = {}, compte = moi) => {
  try { return await rpc(nom, { p_jeton: compte && compte.jeton, ...args }); }
  catch (e) {
    if (e.session && compte) { retirerCompte(compte); if (!moi) location.hash = '#/connexion'; }
    throw e;
  }
};

// ------------------------------------------------------------------ enregistrements en attente (réseau fragile)
// Chaque fiche (ou les niveaux) est rangée ici sous le jeton de SON élève, puis envoyée ; en cas d'échec réseau on
// réessaie toutes les 5 s. Rien ne se perd si on change d'élève ou de page pendant l'envoi.
const attente = new Map();   // `${jeton}|${page}` → { compte, page, donnees, cb }
let envoiEnCours = false, relance = null;
function aEnvoyer(compte, page, donnees, cb) {
  attente.set(compte.jeton + '|' + page, { compte, page, donnees, cb });
  envoyer();
}
async function envoyer() {
  if (envoiEnCours) return;
  envoiEnCours = true;
  clearTimeout(relance);
  let echec = false;
  for (const [k, it] of [...attente]) {
    try {
      const cache = cacheDe(it.compte);
      if (it.page === NIV) {
        const r = await appel('gymeps_niveaux', { p_niveaux: it.donnees }, it.compte);
        if (attente.get(k) === it) { attente.delete(k); cache.niveaux = r.niveaux || cache.niveaux; }
      } else {
        await appel('gymeps_enregistrer', { p_page: it.page, p_donnees: it.donnees }, it.compte);
        if (attente.get(k) === it) attente.delete(k);
        cache.pages[it.page] = { donnees: it.donnees, maj: new Date().toISOString() };
      }
      it.cb && it.cb('ok');
    } catch (e) {
      if (e.session || /page|donn|trop|espace|niveau/i.test(e.message)) { attente.delete(k); it.cb && it.cb('erreur', e.message); }
      else { echec = true; it.cb && it.cb('reseau'); }
    }
  }
  envoiEnCours = false;
  if (echec) relance = setTimeout(envoyer, 5000);
  else if (attente.size) envoyer();
}
window.addEventListener('beforeunload', ev => { if (attente.size) { ev.preventDefault(); ev.returnValue = ''; } });
window.addEventListener('online', () => envoyer());

// carnets déjà chargés (un par élève) : { niveaux, pages }
const caches = new Map();
const cacheDe = c => { if (!caches.has(c.jeton)) caches.set(c.jeton, { niveaux: {}, pages: {} }); return caches.get(c.jeton); };
/** Niveaux affichés d'un élève : ceux en attente d'envoi, sinon ceux du serveur → { famille: 'C' }. */
function niveauxDe(c) {
  const a = attente.get(c.jeton + '|' + NIV);
  if (a) return { ...a.donnees };
  const n = cacheDe(c).niveaux || {};
  return Object.fromEntries(Object.entries(n).map(([f, v]) => [f, v && v.niv]).filter(([, v]) => v));
}

// ------------------------------------------------------------------ menu
export function majMenu() {
  const a = document.querySelector('[data-nav="carnet"]');
  if (!a) return;
  a.href = moi ? (moi.admin ? '#/admin' : '#/carnet') : '#/connexion';
  const n = groupe.length;
  a.querySelector('.nav-d').textContent = moi ? (moi.admin ? 'Espace professeur' : n > 1 ? `Mon compte (${n})` : 'Mon compte') : 'Se connecter';
  a.querySelector('.nav-m').textContent = moi ? (moi.admin ? 'Prof' : n > 1 ? `Compte (${n})` : 'Compte') : 'Connexion';
}

export async function initCarnet(c) {
  ctx = c;
  lireGroupe();
  majMenu();
  await Promise.all(groupe.map(async g => {
    try { Object.assign(g, await rpc('gymeps_moi', { p_jeton: g.jeton })); } catch (e) { if (e.session) retirerCompte(g); }
  }));
  sauverGroupe();
  majMenu();
  setInterval(purger, 60e3);
}
/** Toutes les minutes : les comptes dont le temps est écoulé (5 h élève, 1 mois professeur) quittent la tablette. */
function purger() {
  const fini = groupe.filter(c => !valide(c));
  if (!fini.length) return;
  for (const c of fini) { caches.delete(c.jeton); retirerCompte(c); }
  if (/^#\/(carnet|admin)/.test(location.hash)) {
    if (!moi) location.hash = '#/connexion'; else window.dispatchEvent(new HashChangeEvent('hashchange'));
  }
}

/** Bandeau « sur cette tablette » : un bouton par élève connecté. */
function barreGroupe() {
  const esc = ctx.esc;
  if (!groupe.length) return '';
  return `<div class="tab-groupe" role="group" aria-label="Élèves connectés sur cette tablette">
    <span class="tg-titre">Sur cette tablette :</span>
    ${groupe.map((c, i) => `<button class="tg-eleve ${c === moi ? 'on' : ''}" data-g="${i}" aria-pressed="${c === moi}">${c.admin ? '🧑‍🏫' : '👤'} ${esc(c.prenom)} ${esc(c.nom.slice(0, 1))}.</button>`).join('')}
    ${groupe.length < MAX_GROUPE ? '<a class="tg-ajout" href="#/connexion">＋ Ajouter un élève</a>' : ''}
  </div>`;
}
function brancherGroupe(recharger) {
  ctx.app.querySelectorAll('[data-g]').forEach(b => (b.onclick = () => {
    const c = groupe[+b.dataset.g];
    if (!c || c === moi) return;
    choisir(c);
    const surAdmin = location.hash.startsWith('#/admin');
    if (c.admin && !surAdmin) location.hash = '#/admin';
    else if (!c.admin && surAdmin) location.hash = '#/carnet';
    else recharger();
  }));
}

// ------------------------------------------------------------------ connexion / inscription
export function pageConnexion() {
  const { app, $, esc, setAccent } = ctx;
  setAccent('#22c55e');
  const plein = groupe.length >= MAX_GROUPE;
  app.innerHTML = `
    <nav class="crumbs page-enter"><a href="#/">Accueil</a> › <span>Connexion</span></nav>
    <div class="page-head page-enter"><div><h1>Mon <em>compte</em></h1>
      <p>${groupe.length ? 'Chaque élève du groupe se connecte à son tour, sur cette même tablette. Ensuite, on remplit les niveaux et les fiches de tout le groupe sur un seul écran.' : 'Connecte-toi au début de la séance. La première fois, crée ton compte : ton prénom, ton nom, ta classe et un code PIN de 4 chiffres que tu choisis (et que tu retiens !). Tout le groupe peut se connecter sur la même tablette, l’un après l’autre.'}</p></div></div>
    ${groupe.length ? `<div class="panel tg-liste page-enter"><h2>Connectés sur cette tablette (${groupe.length}/${MAX_GROUPE})</h2>
      <div class="tg-noms">${groupe.map(c => `<span class="tg-nom">✓ ${esc(c.prenom)} ${esc(c.nom)}</span>`).join('')}</div>
      <a class="seq-go tg-ouvrir" href="${moi && moi.admin ? '#/admin' : '#/carnet'}">📒 C’est bon, on y va</a></div>` : ''}
    <div class="auth page-enter">
      ${plein ? `<p class="warn">La tablette a déjà ${MAX_GROUPE} élèves connectés. Ouvrez les comptes, ou déconnectez quelqu’un.</p>` : `
      <div class="auth-tabs" role="tablist">
        <button role="tab" aria-selected="true" data-tab="connexion">Je me connecte</button>
        <button role="tab" aria-selected="false" data-tab="inscription">Je crée mon compte</button>
      </div>
      <form class="panel auth-form" id="auth-form" autocomplete="off">
        <label><span>Prénom</span><input name="prenom" required maxlength="40" autocomplete="off" autocapitalize="words"></label>
        <label><span>Nom de famille</span><input name="nom" required maxlength="40" autocomplete="off" autocapitalize="words"></label>
        <label class="auth-classe" hidden><span>Ma classe</span>
          <select name="classe"><option value="">— choisis ta classe —</option>${CLASSES.map(c => `<option>${esc(c)}</option>`).join('')}<option value="autre">Autre classe…</option></select>
          <input name="classe2" maxlength="20" placeholder="Écris ta classe" hidden autocomplete="off"></label>
        ${groupe.length ? '' : '<label class="auth-check auth-perso"><input type="checkbox" name="longue"><span>📱 C’est ma tablette : rester connecté <small class="muted">(1 an, sans retaper le code. Seulement sur TA tablette ou TON téléphone, jamais sur une tablette du lycée)</small></span></label>'}
        <label><span>Code PIN <small class="muted">(4 chiffres)</small></span><input name="mdp" type="password" inputmode="none" readonly autocomplete="off" class="pin-in" required maxlength="4" placeholder="• • • •"></label>
        <label class="auth-confirm" hidden><span>Retape ton code PIN</span><input name="mdp2" type="password" inputmode="none" readonly autocomplete="off" class="pin-in" maxlength="4" placeholder="• • • •"></label>
        <div class="pinpad" id="pinpad" hidden role="group" aria-label="Pavé numérique du code PIN">
          ${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button type="button" data-chiffre="${n}">${n}</button>`).join('')}
          <button type="button" data-efface aria-label="Effacer le dernier chiffre">⌫</button>
          <button type="button" data-chiffre="0">0</button>
          <button type="button" data-ferme aria-label="Fermer le pavé">✓</button>
        </div>
        <p class="muted auth-duree">Déconnexion automatique au bout de 5 heures.</p>
        <button type="submit" class="seq-go auth-go">Se connecter</button>
        <p class="auth-msg" id="auth-msg" role="status"></p>
      </form>`}
      <p class="muted small auth-privacy">🔒 Tes niveaux et tes fiches ne sont visibles que par toi et par ton professeur. Ton code est chiffré : personne ne peut le lire. Tes réponses restent dans la base de données du site et ne servent à rien d’autre.</p>
    </div>`;
  const form = $('#auth-form');
  if (!form) return;
  const caseLongue = form.longue, duree = form.querySelector('.auth-duree');
  if (caseLongue && duree) caseLongue.onchange = () => { duree.textContent = caseLongue.checked ? 'Tu restes connecté(e) 1 an sur cet appareil.' : 'Déconnexion automatique au bout de 5 heures.'; };
  let mode = 'connexion';
  const setMode = m => {
    mode = m;
    app.querySelectorAll('[data-tab]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === m)));
    form.querySelector('.auth-confirm').hidden = m !== 'inscription';
    form.querySelector('.auth-classe').hidden = m !== 'inscription';
    form.mdp2.required = m === 'inscription';
    if (m !== 'inscription') form.mdp2.value = '';
    form.querySelector('.auth-go').textContent = m === 'inscription' ? 'Créer mon compte' : 'Se connecter';
    $('#auth-msg').textContent = '';
  };
  form.classe.onchange = () => { form.classe2.hidden = form.classe.value !== 'autre'; if (!form.classe2.hidden) form.classe2.focus(); };
  // ---- pavé numérique du site (les iPad ouvrent sinon le clavier complet pour un champ de code)
  const pad = $('#pinpad');
  let cible = null;
  const ouvrirPad = i => {
    cible = i;
    for (const x of [form.mdp, form.mdp2]) x.classList.toggle('pin-actif', x === i);
    i.closest('label').after(pad);
    pad.hidden = false;
    document.activeElement && document.activeElement.blur && document.activeElement.blur();
  };
  function fermerPad() { pad.hidden = true; cible = null; for (const x of [form.mdp, form.mdp2]) x.classList.remove('pin-actif'); }
  const vibre = () => { try { navigator.vibrate && navigator.vibrate(12); } catch { /* */ } };
  const taper = c => {
    if (!cible) return;
    if (c === 'efface') cible.value = cible.value.slice(0, -1);
    else if (cible.value.length < 4) cible.value += c;
    vibre();
    if (cible.value.length < 4 || c === 'efface') return;
    if (mode === 'inscription' && cible === form.mdp) { ouvrirPad(form.mdp2); return; }
    fermerPad();
    if (form.prenom.value.trim() && form.nom.value.trim()) form.requestSubmit();
  };
  for (const i of [form.mdp, form.mdp2]) {
    i.addEventListener('pointerdown', ev => { ev.preventDefault(); ouvrirPad(i); });
    i.addEventListener('focus', () => ouvrirPad(i));
  }
  pad.addEventListener('pointerdown', ev => ev.preventDefault());
  pad.addEventListener('click', ev => {
    const b = ev.target.closest('button'); if (!b) return;
    if (b.dataset.chiffre !== undefined) taper(b.dataset.chiffre);
    else if (b.hasAttribute('data-efface')) taper('efface');
    else fermerPad();
  });
  form.addEventListener('keydown', ev => {
    if (!cible) return;
    if (/^[0-9]$/.test(ev.key)) { ev.preventDefault(); taper(ev.key); }
    else if (ev.key === 'Backspace') { ev.preventDefault(); taper('efface'); }
    else if (ev.key === 'Escape') fermerPad();
  });
  for (const i of [form.prenom, form.nom, form.classe, form.classe2]) i.addEventListener('focus', fermerPad);
  app.querySelectorAll('[data-tab]').forEach(b => (b.onclick = () => setMode(b.dataset.tab)));
  form.onsubmit = async ev => {
    ev.preventDefault();
    const fd = new FormData(form);
    const prenom = (fd.get('prenom') || '').trim(), nom = (fd.get('nom') || '').trim(), mdp = fd.get('mdp') || '';
    const classe = fd.get('classe') === 'autre' ? (fd.get('classe2') || '').trim() : (fd.get('classe') || '');
    const msg = $('#auth-msg');
    const longue = !!fd.get('longue');
    if (!prenom || !nom) { msg.textContent = 'Écris ton prénom et ton nom.'; return; }
    if (mode === 'inscription' && !classe) { msg.textContent = 'Choisis ta classe.'; fermerPad(); form.classe.focus(); return; }
    if (!/^\d{4}$/.test(mdp)) { msg.textContent = 'Le code PIN, c’est 4 chiffres.'; return; }
    if (mode === 'inscription' && mdp !== fd.get('mdp2')) { msg.textContent = 'Les deux codes ne sont pas pareils : retape-le.'; form.mdp2.value = ''; ouvrirPad(form.mdp2); return; }
    const btn = form.querySelector('.auth-go');
    btn.disabled = true; msg.textContent = '…';
    try {
      const r = mode === 'inscription'
        ? await rpc('gymeps_inscription', { p_prenom: prenom, p_nom: nom, p_classe: classe, p_mdp: mdp, p_longue: longue })
        : await rpc('gymeps_connexion', { p_prenom: prenom, p_nom: nom, p_mdp: mdp, p_longue: longue });
      ajouterCompte(r, longue);
      if (r.admin) { location.hash = '#/admin'; return; }
      pageConnexion();
      const m2 = $('#auth-msg');
      if (m2) { m2.classList.add('ok'); m2.textContent = `✓ ${r.prenom} est connecté(e). Élève suivant, ou « C’est bon, on y va ».`; }
    } catch (e) {
      btn.disabled = false;
      msg.textContent = e.message;
      form.mdp.value = ''; if (mode === 'inscription') form.mdp2.value = '';
      ouvrirPad(form.mdp);
    }
  };
}

function boutonsCompte() {
  return `<div class="carnet-who"><span>👤 <b>${ctx.esc(moi.prenom)} ${ctx.esc(moi.nom)}</b>${moi.admin ? ' · professeur' : ''}</span>
    <button class="chip" id="cf-mdp">🔑 Changer mon code PIN</button>
    <button class="chip cf-out" id="cf-out">Déconnecter ${ctx.esc(moi.prenom)}</button>
    ${groupe.length > 1 ? '<button class="chip cf-out" id="cf-tous">Tout le monde se déconnecte</button>' : ''}
    <button class="chip cf-out" id="cf-partout" title="Ferme aussi les sessions restées ouvertes sur d’autres tablettes">Se déconnecter partout</button></div>`;
}
function brancherCompte(recharger) {
  const { $ } = ctx;
  const quitter = async (c, fn = 'gymeps_deconnexion') => {
    if ([...attente.values()].some(it => it.compte === c)) await envoyer();
    try { await rpc(fn, { p_jeton: c.jeton }); } catch { /* */ }
    caches.delete(c.jeton);
    retirerCompte(c);
  };
  $('#cf-out').onclick = async () => { await quitter(moi); if (moi) recharger(); else location.hash = '#/connexion'; };
  $('#cf-partout').onclick = async () => { await quitter(moi, 'gymeps_deconnexion_partout'); if (moi) recharger(); else location.hash = '#/connexion'; };
  const tous = $('#cf-tous');
  if (tous) tous.onclick = async () => {
    if (!confirm('Déconnecter tous les élèves de cette tablette ?')) return;
    await envoyer();
    for (const c of [...groupe]) await quitter(c);
    location.hash = '#/connexion';
  };
  $('#cf-mdp').onclick = async () => {
    const ancien = prompt(`${moi.prenom}, ton code actuel :`); if (ancien === null) return;
    const nouveau = (prompt('Ton nouveau code PIN (4 chiffres) :') || '').trim(); if (!nouveau) return;
    if (!/^\d{4}$/.test(nouveau)) { alert('Le code PIN, c’est 4 chiffres.'); return; }
    if ((prompt('Retape ton nouveau code PIN :') || '').trim() !== nouveau) { alert('Les deux codes ne sont pas pareils : rien n’a changé.'); return; }
    try { await appel('gymeps_changer_mdp', { p_ancien: ancien, p_nouveau: nouveau }); alert('Code PIN changé ✓'); } catch (e) { alert(e.message); }
  };
}

// ------------------------------------------------------------------ niveaux des 6 familles
/** Boutons A1, A2… E3 d'une famille (une figure = un code, de la plus simple à la plus difficile dans chaque niveau, demande
 * de Gabin 09/12/2026) ; `nomChamp` = nom du groupe de boutons radio. Un ancien niveau « C » (lettre seule) s'affiche en texte. */
function choixNiveau(f, v, nomChamp) {
  return `<div class="lv-pick" role="radiogroup" aria-label="${ctx.esc(f.titre)}">${f.elements.map((e, i) => {
    const nouveau = i > 0 && f.elements[i - 1].niv !== e.niv;
    return `<label class="${nouveau ? 'lv-new' : ''}" title="${ctx.esc(e.code + ' : ' + e.nom)}"><input type="radio" name="${nomChamp}" value="${e.code}" ${v === e.code ? 'checked' : ''}><span style="--lc:${NIVEAUX[e.niv].couleur}">${e.code}</span></label>`;
  }).join('')}</div>`;
}
/** Texte sous les boutons : « B2 · Trépied » (ou ancien niveau « C · Confirmé »). */
const texteNiveau = (f, v) => { const e = figureDuCode(f.id, v); return e ? `${v} · ${e.nom}` : lettreDuCode(v) ? `${v} · ${NIVEAUX[v[0]].nom} (ancien niveau : choisis la figure)` : ''; };
const legendeNiveaux = () => `<p class="lv-legende">${LETTRES.map(n => `<span><i style="background:${NIVEAUX[n].couleur}">${n}</i> ${ctx.esc(NIVEAUX[n].nom)}</span>`).join('')}</p>`;
/** Toucher une 2e fois le bouton déjà choisi l'enlève (erreur de doigt). */
function brancherDecocher(form) {
  let etait = null;
  const sel = '.lv-pick label, .rs-pick label';
  form.addEventListener('pointerdown', ev => { const l = ev.target.closest(sel); etait = l && l.querySelector('input').checked ? l : null; });
  form.addEventListener('click', ev => {
    const l = ev.target.closest(sel);
    if (l && l === etait) { ev.preventDefault(); const i = l.querySelector('input'); i.checked = false; i.dispatchEvent(new Event('input', { bubbles: true })); }
    etait = null;
  });
}

async function chargerCarnets(liste) {
  const manquants = liste.filter(c => !c.admin && !caches.has(c.jeton));
  await Promise.all(manquants.map(async c => {
    const r = await appel('gymeps_carnet', {}, c);
    caches.set(c.jeton, { niveaux: r.niveaux || {}, pages: r.pages || {} });
  }));
}
function oups(e, recharger) {
  const { app, $, esc } = ctx;
  app.innerHTML = `${barreGroupe()}<div class="page-head"><div><h1>Oups</h1><p>${esc(e.message)}</p><p><button class="chip" id="cf-re">↻ Réessayer</button></p></div></div>`;
  brancherGroupe(recharger); const re = $('#cf-re'); if (re) re.onclick = recharger;
}

/** Mes niveaux (un élève) ou niveaux du groupe (tous les élèves de la tablette). */
async function pageNiveaux(vueGroupe) {
  const { app, $, esc } = ctx;
  const ici = location.hash;
  const recharger = () => pageNiveaux(vueGroupe);
  const liste = vueGroupe ? groupe.filter(c => !c.admin) : [moi];
  if (!liste.length) { location.replace('#/carnet'); return; }
  if (liste.some(c => !caches.has(c.jeton))) {
    app.innerHTML = `<nav class="crumbs page-enter"><a href="#/">Accueil</a> › <span>Niveaux</span></nav>${barreGroupe()}<p class="muted">Chargement…</p>`;
    brancherGroupe(recharger);
    try { await chargerCarnets(liste); } catch (e) { if (location.hash === ici) oups(e, recharger); return; }
    if (location.hash !== ici || (!vueGroupe && moi !== liste[0])) return;
  }
  const avant = liste.map(niveauxDe);
  const dateDe = (c, f) => { const v = (cacheDe(c).niveaux || {})[f.id]; return v && v.date ? new Date(v.date).toLocaleDateString('fr-FR') : ''; };
  const famBloc = f => `<section class="panel lv-fam" style="--fc:${f.couleur}"><h2>${esc(f.titre)}</h2>
    ${liste.map((c, k) => `<div class="lv-el">${vueGroupe ? `<b class="gr-nom">${esc(c.prenom)} ${esc(c.nom.slice(0, 1))}.</b>` : ''}${choixNiveau(f, avant[k][f.id], `${k}:${f.id}`)}<small class="muted lv-info" data-i="${k}:${f.id}">${avant[k][f.id] ? esc(texteNiveau(f, avant[k][f.id])) + (dateDe(c, f) ? ' · validé le ' + dateDe(c, f) : '') : 'pas encore de niveau'}</small></div>`).join('')}
  </section>`;
  app.innerHTML = `
    <nav class="crumbs page-enter"><a href="#/">Accueil</a> › <a href="#/carnet">Mon compte</a> › <span>${vueGroupe ? 'Niveaux du groupe' : 'Mes niveaux'}</span></nav>
    ${barreGroupe()}
    <div class="page-head page-enter"><div><h1>${vueGroupe ? 'Niveaux <em>du groupe</em>' : `Mes <em>niveaux</em>`}</h1>
      <p>${vueGroupe ? liste.map(c => `${esc(c.prenom)} ${esc(c.nom)}`).join(', ') + '. ' : ''}Pour chaque famille, touche le <b>plus haut niveau validé par ton professeur</b>. Ça s’enregistre tout seul. Les figures de chaque niveau sont rangées de la plus simple à la plus difficile : A1, A2… Touche une 2e fois un code pour l’enlever.</p>
      ${!vueGroupe && groupe.filter(c => !c.admin).length > 1 ? '<p><a class="chip" href="#/carnet/niveaux/groupe">👥 Remplir pour tout le groupe</a></p>' : ''}</div></div>
    ${legendeNiveaux()}
    <form class="lv-page page-enter" id="lv-form" autocomplete="off">
      ${FAMILLES.map(famBloc).join('')}
      <div class="cf-save gr-save"><button type="submit" class="seq-go">💾 Enregistrer</button>
        <div class="gr-etats" role="status">${liste.map((c, k) => `<span class="gr-etat" data-k="${k}">${esc(c.prenom)} ${esc(c.nom.slice(0, 1))}. <i></i></span>`).join('')}</div></div>
    </form>`;
  brancherGroupe(recharger);
  const form = $('#lv-form');
  brancherDecocher(form);
  const lire = k => { const fd = new FormData(form); return Object.fromEntries(FAMILLES.map(f => [f.id, fd.get(`${k}:${f.id}`) || ''])); };
  const derniers = liste.map((_, k) => JSON.stringify(lire(k)));
  const afficher = k => (s, m) => {
    const e = form.querySelector(`.gr-etat[data-k="${k}"] i`); if (!e) return;
    e.textContent = s === 'ok' ? '✓' : s === 'reseau' ? '⏳ pas de réseau, on réessaie' : '⚠️ ' + m;
  };
  let minuterie = null;
  const enregistrer = () => {
    clearTimeout(minuterie); minuterie = null;
    liste.forEach((c, k) => {
      const d = lire(k), s = JSON.stringify(d);
      if (s === derniers[k]) return;
      derniers[k] = s;
      const e = form.querySelector(`.gr-etat[data-k="${k}"] i`); if (e) e.textContent = '…';
      aEnvoyer(c, NIV, d, afficher(k));
    });
  };
  form.addEventListener('input', ev => {
    const i = ev.target;
    if (i.type === 'radio') {
      const info = form.querySelector(`[data-i="${i.name}"]`);
      if (info) info.textContent = i.checked ? texteNiveau(FAMILLES.find(f => f.id === i.name.split(':').pop()), i.value) + ' · aujourd’hui' : 'pas encore de niveau';
    }
    clearTimeout(minuterie); minuterie = setTimeout(enregistrer, 600);
  });
  form.onsubmit = ev => { ev.preventDefault(); enregistrer(); };
  const avantDeQuitter = () => { if (minuterie) enregistrer(); };
  app.querySelectorAll('[data-g], .tg-ajout').forEach(b => b.addEventListener('pointerdown', avantDeQuitter));
  window.addEventListener('hashchange', avantDeQuitter, { once: true });
}

// ------------------------------------------------------------------ fiches
const FIGURES = [...new Set(FAMILLES.flatMap(f => f.elements.map(e => e.nom)))].sort((a, b) => a.localeCompare(b, 'fr'));
const listeFigures = () => `<datalist id="cf-figs">${FIGURES.map(n => `<option value="${ctx.esc(n)}">`).join('')}</datalist>`;
const REUSSITE = [['Réussi', '#22c55e'], ['Presque', '#f59e0b'], ['Pas encore', '#ef4444']];
function champ(col, val, nomChamp, lecture) {
  const v = val ?? '';
  const esc = ctx.esc;
  if (lecture) {
    if (col.type === 'lettre' && NIVEAUX[v]) return `<span class="tag" style="background:${NIVEAUX[v].couleur}">${esc(v)}</span>`;
    return v === '' ? '<span class="muted">—</span>' : esc(v);
  }
  if (col.type === 'lettre') return `<div class="lv-pick" role="radiogroup" aria-label="${esc(col.label)}">${LETTRES.map(n => `<label><input type="radio" name="${nomChamp}" value="${n}" ${v === n ? 'checked' : ''}><span style="--lc:${NIVEAUX[n].couleur}">${n}</span></label>`).join('')}</div>`;
  if (col.type === 'reussite') return `<div class="rs-pick" role="radiogroup" aria-label="${esc(col.label)}">${REUSSITE.map(([n, c]) => `<label><input type="radio" name="${nomChamp}" value="${n}" ${v === n ? 'checked' : ''}><span style="--c:${c}">${n}</span></label>`).join('')}</div>`;
  if (col.type === 'figure') return `<input name="${nomChamp}" list="cf-figs" maxlength="80" value="${esc(v)}" aria-label="${esc(col.label)}">`;
  return `<input name="${nomChamp}" maxlength="200" value="${esc(v)}" aria-label="${esc(col.label)}">`;
}
/** HTML d'une fiche (formulaire, ou lecture seule pour le professeur). */
function pageHTML(p, donnees = {}, lecture = false) {
  const esc = ctx.esc;
  return p.blocs.map(b => {
    if (b.type === 'texte') {
      const v = donnees[b.id] ?? '';
      return `<div class="cf-bloc"><h3>${esc(b.label)}</h3>${lecture ? `<p class="cf-lu">${v ? esc(v) : '<span class="muted">—</span>'}</p>` : `<textarea name="${b.id}" rows="3" maxlength="1500">${esc(v)}</textarea>`}</div>`;
    }
    const t = donnees[b.id] || {};
    return `<div class="cf-bloc">${b.titre ? `<h3>${esc(b.titre)}</h3>` : ''}
      <div class="cf-table" style="--cols:${b.colonnes.length}">
        <div class="cf-row cf-head"><span></span>${b.colonnes.map(c => `<span>${esc(c.label)}</span>`).join('')}</div>
        ${b.lignes.map((l, i) => `<div class="cf-row"><b>${esc(l)}</b>${b.colonnes.map(c => `<span class="cf-cell" data-l="${esc(c.label)}">${champ(c, (t[i] || {})[c.id], `${b.id}.${i}.${c.id}`, lecture)}</span>`).join('')}</div>`).join('')}
      </div></div>`;
  }).join('');
}
function lireValeurs(get, p) {
  const out = {};
  for (const b of p.blocs) {
    if (b.type === 'texte') { const v = (get(b.id) || '').toString().trim(); if (v) out[b.id] = v; continue; }
    const t = {};
    b.lignes.forEach((_, i) => {
      const row = {};
      for (const c of b.colonnes) { const v = (get(`${b.id}.${i}.${c.id}`) || '').toString().trim(); if (v) row[c.id] = v; }
      if (Object.keys(row).length) t[i] = row;
    });
    if (Object.keys(t).length) out[b.id] = t;
  }
  return out;
}

/** #/carnet : accueil du compte ; #/carnet/niveaux[/groupe] ; #/carnet/<fiche>[/groupe]. */
export async function pageCarnet(pageId, vue) {
  const { app, $, esc, setAccent } = ctx;
  setAccent('#22c55e');
  if (!moi) { location.replace('#/connexion'); return; }
  if (pageId === 'niveaux') return pageNiveaux(vue === 'groupe');
  if (vue === 'groupe') return pageGroupe(pageId);
  if (moi.admin && groupe.length === 1) { location.replace('#/admin'); return; }
  if (moi.admin) { const el = groupe.find(c => !c.admin); if (el) choisir(el); }
  const nbEleves = groupe.filter(c => !c.admin).length;
  const compte = moi;
  const recharger = () => pageCarnet(pageId);
  if (!caches.has(compte.jeton)) {
    app.innerHTML = `<nav class="crumbs page-enter"><a href="#/">Accueil</a> › <span>Mon compte</span></nav>${barreGroupe()}<p class="muted">Chargement du compte de ${esc(compte.prenom)}…</p>`;
    brancherGroupe(recharger);
    try { await chargerCarnets([compte]); } catch (e) { if (moi === compte) oups(e, recharger); return; }
    if (moi !== compte) return;
  }
  const carnet = cacheDe(compte);
  const p = PAGES.find(x => x.id === pageId);
  if (!p) {
    const nv = niveauxDe(compte);
    app.innerHTML = `
      <nav class="crumbs page-enter"><a href="#/">Accueil</a> › <span>Mon compte</span></nav>
      ${barreGroupe()}
      <div class="page-head page-enter"><div><h1>Compte de <em>${esc(compte.prenom)}</em></h1><p>Tes niveaux dans les 6 familles et les fiches que ton professeur te demande de remplir.</p></div></div>
      ${nbEleves > 1 ? `<div class="panel gr-entree page-enter"><h2>👥 Remplir pour tout le groupe</h2><p class="muted">Les ${nbEleves} élèves de la tablette sur un seul écran : chacun remplit sa ligne, tout part dans le compte de chacun.</p>
        <div class="gr-entree-btns"><a class="seq-go" href="#/carnet/niveaux/groupe">🏅 Niveaux du groupe</a>${[...PAGES].reverse().map(q => `<a class="seq-go" href="#/carnet/${q.id}/groupe">📝 ${esc(q.titre)}</a>`).join('')}</div></div>` : ''}
      <div class="section-title"><h2>Mes niveaux</h2></div>
      <a class="panel lv-resume page-enter" href="#/carnet/niveaux">
        ${FAMILLES.map(f => `<span class="lv-r" style="--fc:${f.couleur}"><small>${esc(f.court || f.titre)}</small>${lettreDuCode(nv[f.id]) ? `<b class="tag" style="background:${NIVEAUX[lettreDuCode(nv[f.id])].couleur}">${nv[f.id]}</b>` : '<b class="muted">—</b>'}</span>`).join('')}
        <span class="arrow">Mettre à jour ›</span></a>
      <div class="section-title"><h2>Mes fiches</h2></div>
      <div class="grid info-grid page-enter">${PAGES.map(q => {
        const d = carnet.pages[q.id];
        return `<a class="info-card" href="#/carnet/${q.id}"><span class="ico">${d ? '✅' : '📝'}</span><div><h3>${esc(q.titre)}</h3><p>${esc(q.sous)} · ${d ? 'remplie le ' + new Date(d.maj).toLocaleDateString('fr-FR') : 'à remplir'}</p></div></a>`;
      }).reverse().join('') || '<p class="muted">Pas encore de fiche à remplir.</p>'}</div>
      ${boutonsCompte()}`;
    brancherGroupe(recharger); brancherCompte(recharger);
    return;
  }
  const enAttente = attente.get(compte.jeton + '|' + p.id);
  const d = (enAttente && enAttente.donnees) || (carnet.pages[p.id] || {}).donnees || {};
  app.innerHTML = `
    <nav class="crumbs page-enter"><a href="#/">Accueil</a> › <a href="#/carnet">Mon compte</a> › <span>${esc(p.titre)}</span></nav>
    ${barreGroupe()}
    <div class="page-head page-enter"><div><h1>${esc(p.titre)}</h1><p>${esc(p.sous)} · <b class="cf-proprio">${esc(compte.prenom)} ${esc(compte.nom)}</b></p>
      ${nbEleves > 1 ? `<p><a class="chip" href="#/carnet/${p.id}/groupe">👥 Remplir pour tout le groupe</a></p>` : ''}</div></div>
    <form class="panel cf-page page-enter" id="cf-form" autocomplete="off">
      <label class="cf-date"><span>Date</span><input type="date" name="date" value="${esc(d.date || new Date().toISOString().slice(0, 10))}"></label>
      <p class="cf-consigne">${esc(p.consigne)}</p>
      ${pageHTML(p, d)}
      ${listeFigures()}
      <div class="cf-save"><button type="submit" class="seq-go">💾 Enregistrer</button><span class="muted" id="cf-etat" role="status">${enAttente ? 'En attente d’envoi…' : carnet.pages[p.id] ? 'Enregistré ✓' : ''}</span></div>
    </form>`;
  brancherGroupe(recharger);
  const form = $('#cf-form'), etat = $('#cf-etat');
  brancherDecocher(form);
  let minuterie = null;
  const afficher = (s, m) => {
    if (!etat.isConnected) return;
    etat.textContent = s === 'ok' ? 'Enregistré ✓ ' + new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
      : s === 'reseau' ? '⚠️ Pas de réseau : tes réponses sont gardées, on réessaie toutes les 5 s…'
        : '⚠️ Pas enregistré : ' + m;
  };
  const enregistrer = () => {
    clearTimeout(minuterie); minuterie = null;
    etat.textContent = 'Enregistrement…';
    const fd = new FormData(form);
    aEnvoyer(compte, p.id, { ...lireValeurs(n => fd.get(n), p), date: form.date.value }, afficher);
  };
  form.addEventListener('input', () => { etat.textContent = 'Modifications…'; clearTimeout(minuterie); minuterie = setTimeout(enregistrer, 1200); });
  form.onsubmit = ev => { ev.preventDefault(); enregistrer(); };
  const avantDeQuitter = () => { if (minuterie) enregistrer(); };
  app.querySelectorAll('[data-g], .tg-ajout').forEach(b => b.addEventListener('pointerdown', avantDeQuitter));
  window.addEventListener('hashchange', avantDeQuitter, { once: true });
}

// ------------------------------------------------------------------ fiche du groupe (tous les élèves de la tablette sur un écran)
// Construite toute seule à partir de la fiche : colonnes `commun: true` = une case pour le groupe (recopiée chez chacun
// SEULEMENT si on la modifie ici), le reste = une ligne par élève. Chaque élève est enregistré à son nom.
const estCommun = c => !!c.commun;
function valeurDe(d, nom) {
  const [b, i, c] = nom.split('.');
  const v = c === undefined ? d[b] : ((d[b] || {})[i] || {})[c];
  return v === undefined || v === null ? '' : String(v);
}
async function pageGroupe(pageId) {
  const { app, $, esc } = ctx;
  const p = PAGES.find(x => x.id === pageId);
  const ici = location.hash;
  const recharger = () => pageGroupe(pageId);
  if (!p || groupe.filter(c => !c.admin).length < 1) { location.replace('#/carnet'); return; }
  if (groupe.some(c => !c.admin && !caches.has(c.jeton))) {
    app.innerHTML = `<nav class="crumbs page-enter"><a href="#/">Accueil</a> › <a href="#/carnet">Mon compte</a> › <span>Groupe</span></nav><p class="muted">Chargement des comptes du groupe…</p>`;
    try { await chargerCarnets(groupe); } catch (e) { if (location.hash === ici) oups(e, recharger); return; }
    if (location.hash !== ici) return;
  }
  const liste = groupe.filter(c => !c.admin && caches.has(c.jeton));
  const donneesDe = c => { const a = attente.get(c.jeton + '|' + p.id); return JSON.parse(JSON.stringify((a && a.donnees) || (cacheDe(c).pages[p.id] || {}).donnees || {})); };
  const avant = liste.map(donneesDe);
  const communs = new Map();
  const premier = nom => avant.map(d => valeurDe(d, nom)).find(v => v !== '') || '';
  communs.set('date', premier('date') || new Date().toISOString().slice(0, 10));
  for (const b of p.blocs) if (b.type === 'tableau') b.lignes.forEach((_, i) => b.colonnes.forEach(c => { if (estCommun(c)) communs.set(`${b.id}.${i}.${c.id}`, premier(`${b.id}.${i}.${c.id}`)); }));
  const nomCourt = c => `${esc(c.prenom)} ${esc(c.nom.slice(0, 1))}.`;
  const cellule = (label, html) => `<div class="gr-cell"><small>${esc(label)}</small>${html}</div>`;
  const ligneEleve = (k, html) => `<div class="gr-el"><b class="gr-nom">${nomCourt(liste[k])}</b><div class="gr-cells">${html}</div></div>`;
  const blocHTML = b => {
    if (b.type === 'texte') return `<section class="cf-bloc gr-bloc"><h3>${esc(b.label)}</h3>
      <div class="gr-els">${liste.map((_, k) => ligneEleve(k, `<textarea name="${k}:${b.id}" rows="2" maxlength="1500" aria-label="${esc(b.label)}">${esc(valeurDe(avant[k], b.id))}</textarea>`)).join('')}</div></section>`;
    return `<section class="cf-bloc gr-bloc">${b.titre ? `<h3>${esc(b.titre)}</h3>` : ''}${b.lignes.map((l, i) => {
      const com = b.colonnes.filter(estCommun), ind = b.colonnes.filter(c => !estCommun(c));
      return `<div class="gr-atelier"><h4>${esc(l)}</h4>
        ${com.length ? `<div class="gr-commun">${com.map(c => cellule(`${c.label} · pour tout le groupe`, champ(c, communs.get(`${b.id}.${i}.${c.id}`), `g:${b.id}.${i}.${c.id}`, false))).join('')}</div>` : ''}
        ${ind.length ? `<div class="gr-els">${liste.map((_, k) => ligneEleve(k, ind.map(c => cellule(c.label, champ(c, valeurDe(avant[k], `${b.id}.${i}.${c.id}`), `${k}:${b.id}.${i}.${c.id}`, false))).join(''))).join('')}</div>` : ''}
      </div>`;
    }).join('')}</section>`;
  };
  app.innerHTML = `
    <nav class="crumbs page-enter"><a href="#/">Accueil</a> › <a href="#/carnet">Mon compte</a> › <span>${esc(p.titre)} · groupe</span></nav>
    ${barreGroupe()}
    <div class="page-head page-enter"><div><h1>${esc(p.titre)} <em>· le groupe</em></h1><p>${liste.map(c => `${esc(c.prenom)} ${esc(c.nom)}`).join(', ')}</p></div></div>
    <form class="panel cf-page gr-page page-enter" id="cf-form" autocomplete="off">
      <label class="cf-date"><span>Date</span><input type="date" name="g:date" value="${esc(communs.get('date'))}"></label>
      <p class="cf-consigne">${esc(p.consigne)} <b>Chacun remplit sa ligne.</b></p>
      ${p.blocs.map(blocHTML).join('')}
      ${listeFigures()}
      <div class="cf-save gr-save"><button type="submit" class="seq-go">💾 Enregistrer</button>
        <div class="gr-etats" role="status">${liste.map((c, k) => `<span class="gr-etat" data-k="${k}">${nomCourt(c)} <i>${(cacheDe(c).pages[p.id] ? '✓' : '')}</i></span>`).join('')}</div></div>
    </form>`;
  brancherGroupe(recharger);
  const form = $('#cf-form');
  brancherDecocher(form);
  const construire = k => {
    const fd = new FormData(form);
    const get = nom => {
      if (communs.has(nom)) {
        const v = (fd.get('g:' + nom) ?? '').toString();
        const mien = valeurDe(avant[k], nom);
        return v !== communs.get(nom) ? v : (mien !== '' ? mien : v);
      }
      return fd.get(`${k}:${nom}`);
    };
    return { ...lireValeurs(get, p), date: get('date') };
  };
  const derniers = liste.map((_, k) => JSON.stringify(construire(k)));
  const afficher = k => (s, m) => {
    const e = form.querySelector(`.gr-etat[data-k="${k}"] i`); if (!e) return;
    e.textContent = s === 'ok' ? '✓' : s === 'reseau' ? '⏳' : '⚠️';
    e.title = s === 'erreur' ? m : s === 'reseau' ? 'Pas de réseau : on réessaie toutes les 5 s' : '';
  };
  let minuterie = null;
  const enregistrer = () => {
    clearTimeout(minuterie); minuterie = null;
    liste.forEach((c, k) => {
      const d = construire(k), s = JSON.stringify(d);
      if (s === derniers[k]) return;
      derniers[k] = s;
      const e = form.querySelector(`.gr-etat[data-k="${k}"] i`); if (e) e.textContent = '…';
      aEnvoyer(c, p.id, d, afficher(k));
    });
  };
  form.addEventListener('input', () => { clearTimeout(minuterie); minuterie = setTimeout(enregistrer, 1200); });
  form.onsubmit = ev => { ev.preventDefault(); enregistrer(); };
  const avantDeQuitter = () => { if (minuterie) enregistrer(); };
  app.querySelectorAll('[data-g], .tg-ajout').forEach(b => b.addEventListener('pointerdown', avantDeQuitter));
  window.addEventListener('hashchange', avantDeQuitter, { once: true });
}

// ------------------------------------------------------------------ espace professeur
let filtreClasse = '';       // classe affichée dans le tableau de réussite (gardée pendant la visite)
let voirAnciens = true;
let famValider = '';          // famille affichée dans « Valider » (gardée pendant la visite)
const lettreDe = (niveaux, f) => { const n = niveaux && niveaux[f] && niveaux[f].niv; return lettreDuCode(n) ? n : ''; }; // code « B2 » (ou ancienne lettre seule)
const tagNiv = n => n ? `<span class="tag" style="background:${NIVEAUX[n[0]].couleur}">${n}</span>` : '<span class="muted">—</span>';

export async function pageAdmin(vue, id) {
  const { app, $, esc, setAccent } = ctx;
  setAccent('#a78bfa');
  if (!moi) { location.replace('#/connexion'); return; }
  if (!moi.admin) { location.replace('#/carnet'); return; }
  app.innerHTML = `<nav class="crumbs page-enter"><a href="#/">Accueil</a> › <span>Espace professeur</span></nav><p class="muted">Chargement…</p>`;
  let data;
  try { data = await appel('gymeps_admin_liste'); } catch (e) { app.innerHTML = `<div class="page-head"><div><h1>Oups</h1><p>${esc(e.message)}</p></div></div>`; return; }
  const eleves = data.eleves || [], anciens = data.anciens || [];
  for (const e of [...eleves, ...anciens]) e.niveaux = e.niveaux || {};
  const date = s => s ? new Date(s).toLocaleDateString('fr-FR') : '—';
  const onglets = actif => `<nav class="filters static ad-onglets">
    <a class="chip ${actif === 'reussite' ? 'on' : ''}" href="#/admin">🏅 Tableau de réussite</a>
    <a class="chip ${actif === 'valider' ? 'on' : ''}" href="#/admin/valider">✅ Valider en séance</a>
    <a class="chip ${actif === 'bilan' ? 'on' : ''}" href="#/admin/bilan">📊 Bilan de classe</a>
    <a class="chip ${actif === 'fiches' ? 'on' : ''}" href="#/admin/fiches">📝 Fiches</a>
    <a class="chip ${actif === 'eleves' ? 'on' : ''}" href="#/admin/eleves">👥 Élèves (${eleves.length})</a></nav>`;
  const tete = (titre, sous) => `
    <nav class="crumbs page-enter"><a href="#/">Accueil</a> › <span>Espace professeur</span></nav>
    <div class="page-head page-enter"><div><h1>${titre}</h1><p>${sous}</p></div></div>
    ${barreGroupe()}`;

  // ---- un élève : niveaux (modifiables par le professeur), classe, code, fiches
  if (vue === 'eleve') {
    const el = eleves.find(x => x.id === id);
    if (!el) { app.innerHTML = '<p>Élève introuvable.</p>'; return; }
    app.innerHTML = `
      <nav class="crumbs page-enter"><a href="#/">Accueil</a> › <a href="#/admin">Espace professeur</a> › <span>${esc(el.prenom)} ${esc(el.nom)}</span></nav>
      <div class="page-head page-enter"><div><h1>${esc(el.prenom)} <em>${esc(el.nom)}</em></h1><p>${esc(el.classe || 'classe non renseignée')} · compte créé le ${date(el.cree)} · dernière connexion ${date(el.connexion)}${el.bloque ? ' · <b>🔒 bloqué (trop de codes faux)</b>' : ''}</p></div></div>
      <div class="carnet-who"><button class="chip" id="ad-classe">🏫 Changer la classe</button><button class="chip" id="ad-debloq" title="Un camarade a tapé de faux codes : l’élève garde son code">🔓 Débloquer</button><button class="chip" id="ad-mdp">🔑 Nouveau code PIN</button><button class="chip cf-out" id="ad-del">🗑 Supprimer ce compte</button></div>
      ${legendeNiveaux()}
      <form class="lv-page" id="ad-niv"><section class="panel"><h2>Niveaux <small class="muted" id="ad-niv-etat"></small></h2>
        ${FAMILLES.map(f => `<div class="lv-el lv-el-ad" style="--fc:${f.couleur}"><b class="gr-nom">${esc(f.court || f.titre)}</b>${choixNiveau(f, lettreDe(el.niveaux, f.id), f.id)}<small class="muted">${el.niveaux[f.id] && el.niveaux[f.id].date ? 'le ' + new Date(el.niveaux[f.id].date).toLocaleDateString('fr-FR') : ''}</small></div>`).join('')}
      </section></form>
      ${PAGES.map(p => {
        const d = el.pages[p.id];
        return `<section class="panel cf-page"><h2>${esc(p.titre)}</h2>${d ? `<p class="muted small">Date : ${esc(d.donnees.date || '—')} · enregistré le ${date(d.maj)}</p>${pageHTML(p, d.donnees, true)}` : '<p class="muted">Pas encore remplie.</p>'}</section>`;
      }).join('')}`;
    const fn = $('#ad-niv'), etat = $('#ad-niv-etat');
    brancherDecocher(fn);
    let minut = null;
    fn.addEventListener('input', () => {
      clearTimeout(minut); etat.textContent = '…';
      minut = setTimeout(async () => {
        const fd = new FormData(fn);
        try { await appel('gymeps_admin_niveaux', { p_compte: el.id, p_niveaux: Object.fromEntries(FAMILLES.map(f => [f.id, fd.get(f.id) || ''])) }); etat.textContent = 'enregistré ✓'; }
        catch (e) { etat.textContent = '⚠️ ' + e.message; }
      }, 600);
    });
    $('#ad-classe').onclick = async () => {
      const c = prompt(`Classe de ${el.prenom} ${el.nom} :`, el.classe || CLASSES[0] || ''); if (c === null) return;
      try { await appel('gymeps_admin_classe', { p_compte: el.id, p_classe: c.trim() }); pageAdmin('eleve', id); } catch (e) { alert(e.message); }
    };
    $('#ad-debloq').onclick = async () => {
      try { await appel('gymeps_admin_debloquer', { p_compte: el.id }); alert(`${el.prenom} est débloqué(e) ✓ Son code ne change pas.`); } catch (e) { alert(e.message); }
    };
    $('#ad-mdp').onclick = async () => {
      const n = (prompt(`Nouveau code PIN pour ${el.prenom} ${el.nom} (4 chiffres) :`) || '').trim(); if (!n) return;
      if (!/^\d{4}$/.test(n)) { alert('Le code PIN, c’est 4 chiffres.'); return; }
      try { await appel('gymeps_admin_mdp', { p_compte: el.id, p_nouveau: n }); alert(`Code changé ✓ Donne le code ${n} à l’élève (son compte est aussi débloqué).`); } catch (e) { alert(e.message); }
    };
    $('#ad-del').onclick = async () => {
      if (!confirm(`Supprimer définitivement le compte, les niveaux et les fiches de ${el.prenom} ${el.nom} ? On ne pourra pas revenir en arrière.`)) return;
      try { await appel('gymeps_admin_supprimer', { p_compte: el.id }); location.hash = '#/admin/eleves'; } catch (e) { alert(e.message); }
    };
    return;
  }

  // ---- une fiche, toute la classe
  if (vue === 'page') {
    const p = PAGES.find(x => x.id === id);
    if (!p) { app.innerHTML = '<p>Fiche introuvable.</p>'; return; }
    const remplis = eleves.filter(e => e.pages[p.id]);
    app.innerHTML = `
      <nav class="crumbs page-enter"><a href="#/">Accueil</a> › <a href="#/admin/fiches">Espace professeur</a> › <span>${esc(p.titre)}</span></nav>
      <div class="page-head page-enter"><div><h1>${esc(p.titre)}</h1><p>${remplis.length} élève(s) sur ${eleves.length} ont rempli cette fiche.</p></div></div>
      <nav class="filters static ad-sauts"><a class="chip on" href="#fiche-vierge">📄 Fiche vierge</a>${remplis.length ? '<a class="chip" href="#fiches-eleves">👥 Fiches des élèves</a>' : ''}</nav>
      <form class="panel cf-page cf-vierge page-enter" id="fiche-vierge" autocomplete="off">
        <div class="cf-vierge-tete"><h2>Fiche vierge <small class="muted">(exemple à montrer : rien n’est enregistré)</small></h2><button type="button" class="chip" id="cf-vider">🧽 Effacer</button></div>
        <p class="muted small">${esc(p.sous)}</p>
        <p class="cf-consigne">${esc(p.consigne)}</p>
        ${pageHTML(p, {})}
        ${listeFigures()}
      </form>
      <div class="section-title" id="fiches-eleves"><h2>Fiches des élèves</h2></div>
      ${remplis.map(e => `<section class="panel cf-page"><h2><a href="#/admin/eleve/${e.id}">${esc(e.prenom)} ${esc(e.nom)}</a> <small class="muted">${esc(e.classe || '')}</small></h2><p class="muted small">Date : ${esc(e.pages[p.id].donnees.date || '—')}</p>${pageHTML(p, e.pages[p.id].donnees, true)}</section>`).join('') || '<p class="muted">Personne pour l’instant.</p>'}`;
    const vierge = $('#fiche-vierge');
    vierge.onsubmit = ev => ev.preventDefault();
    brancherDecocher(vierge);
    $('#cf-vider').onclick = () => vierge.reset();
    app.querySelectorAll('.ad-sauts a').forEach(a => (a.onclick = ev => { ev.preventDefault(); document.querySelector(a.getAttribute('href'))?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }));
    return;
  }

  // ---- fiches : une carte par fiche
  if (vue === 'fiches') {
    app.innerHTML = `${tete('Espace <em>professeur</em>', 'Les fiches données aux élèves : touche une fiche pour voir la fiche vierge et les réponses de toute la classe.')}${onglets('fiches')}
      <div class="grid info-grid">${PAGES.map(p => `<a class="info-card" href="#/admin/page/${p.id}"><span class="ico">📄</span><div><h3>${esc(p.titre)}</h3><p>${esc(p.sous)} · ${eleves.filter(e => e.pages[p.id]).length} / ${eleves.length} remplie(s)</p></div></a>`).join('') || '<p class="muted">Pas encore de fiche.</p>'}</div>
      ${boutonsCompte()}`;
    brancherCompte(() => pageAdmin('fiches')); brancherGroupe(() => pageAdmin('fiches'));
    return;
  }

  // ---- élèves : liste
  if (vue === 'eleves') {
    app.innerHTML = `${tete('Espace <em>professeur</em>', `${eleves.length} élève(s) inscrit(s). Touche un élève pour voir ses niveaux et ses fiches, changer sa classe ou son code.`)}${onglets('eleves')}
      <div class="section-title"><h2>Élèves</h2><input class="ad-search" id="ad-q" type="search" placeholder="Chercher un élève…" aria-label="Chercher un élève"></div>
      <div class="ad-list" id="ad-list">${eleves.map(e => `<a class="ad-row" href="#/admin/eleve/${e.id}" data-k="${esc((e.prenom + ' ' + e.nom + ' ' + (e.classe || '')).toLowerCase())}"><b>${esc(e.nom)} ${esc(e.prenom)}</b><span>${esc(e.classe || '—')} · ${Object.keys(e.pages).length} fiche(s) · connexion ${date(e.connexion)}${e.bloque ? ' · 🔒 bloqué' : ''}</span><span class="arrow">›</span></a>`).join('') || '<p class="muted">Aucun élève inscrit pour l’instant.</p>'}</div>
      ${boutonsCompte()}`;
    brancherCompte(() => pageAdmin('eleves')); brancherGroupe(() => pageAdmin('eleves'));
    $('#ad-q').oninput = ev => { const q = ev.target.value.toLowerCase().trim(); app.querySelectorAll('.ad-row').forEach(r => (r.hidden = q && !r.dataset.k.includes(q))); };
    return;
  }

  const classesDe = liste => [...new Set(liste.map(e => e.classe || ''))].sort((a, b) => a.localeCompare(b, 'fr'));
  const choixClasse = (liste, total) => `<label>Classe <select id="rt-classe"><option value="">Toutes (${total})</option>${classesDe(liste).map(c => `<option value="${esc(c)}" ${c === filtreClasse ? 'selected' : ''}>${esc(c || 'sans classe')}</option>`).join('')}</select></label>`;

  // ---- valider en séance (demande de Gabin 12/12/2026) : une famille, toute la classe, un geste par élève
  if (vue === 'valider') {
    if (filtreClasse && !classesDe(eleves).includes(filtreClasse)) filtreClasse = '';
    if (!FAMILLES.some(f => f.id === famValider)) famValider = FAMILLES[0].id;
    const dessiner = () => {
      const f = FAMILLES.find(x => x.id === famValider);
      const liste = eleves.filter(e => !filtreClasse || (e.classe || '') === filtreClasse)
        .sort((a, b) => a.nom.localeCompare(b.nom, 'fr') || a.prenom.localeCompare(b.prenom, 'fr'));
      const info = e => { const v = lettreDe(e.niveaux, f.id), d = e.niveaux[f.id] && e.niveaux[f.id].date; return v ? esc(texteNiveau(f, v)) + (d ? ' · le ' + new Date(d).toLocaleDateString('fr-FR') : '') : 'pas encore de niveau'; };
      app.innerHTML = `${tete('Valider <em>en séance</em>', 'Choisis la famille, puis touche pour chaque élève le code de la figure la plus difficile qu’il vient de réussir. Ça s’enregistre tout seul. Touche une 2e fois un code pour l’enlever.')}${onglets('valider')}
        <div class="rt-outils">${choixClasse(eleves, eleves.length)}<input class="ad-search" id="va-q" type="search" placeholder="Chercher un élève…" aria-label="Chercher un élève"></div>
        <nav class="filters static va-fams">${FAMILLES.map(x => `<button type="button" class="chip ${x.id === f.id ? 'on' : ''}" data-fam="${x.id}" style="--fc:${x.couleur}">${esc(x.court || x.titre)}</button>`).join('')}</nav>
        ${legendeNiveaux()}
        <form class="lv-page" id="va-form" autocomplete="off"><section class="panel lv-fam" style="--fc:${f.couleur}"><h2>${esc(f.titre)}</h2>
          ${liste.map(e => `<div class="lv-el va-el" data-k="${esc((e.prenom + ' ' + e.nom).toLowerCase())}"><b class="gr-nom">${esc(e.prenom)} ${esc(e.nom)}</b>${choixNiveau(f, lettreDe(e.niveaux, f.id), 'v:' + e.id)}<small class="muted lv-info" data-i="${e.id}">${info(e)}</small></div>`).join('') || '<p class="muted">Aucun élève dans cette classe.</p>'}
        </section></form>
        ${boutonsCompte()}`;
      brancherCompte(() => pageAdmin('valider')); brancherGroupe(() => pageAdmin('valider'));
      $('#rt-classe').onchange = ev => { filtreClasse = ev.target.value; dessiner(); };
      $('#va-q').oninput = ev => { const q = ev.target.value.toLowerCase().trim(); app.querySelectorAll('.va-el').forEach(r => (r.hidden = q && !r.dataset.k.includes(q))); };
      app.querySelectorAll('[data-fam]').forEach(b => (b.onclick = () => { famValider = b.dataset.fam; dessiner(); }));
      const form = $('#va-form');
      form.onsubmit = ev => ev.preventDefault();
      brancherDecocher(form);
      const minut = {};
      form.addEventListener('input', ev => {
        const i = ev.target; if (i.type !== 'radio') return;
        const id = i.name.slice(2), el = eleves.find(x => x.id === id), etat = form.querySelector(`[data-i="${id}"]`);
        const val = (new FormData(form).get(i.name)) || '';
        if (etat) etat.textContent = '…';
        clearTimeout(minut[id]);
        minut[id] = setTimeout(async () => {
          try {
            await appel('gymeps_admin_niveaux', { p_compte: id, p_niveaux: { [f.id]: val } }); // les autres familles ne bougent pas
            if (val) el.niveaux[f.id] = { niv: val, date: new Date().toISOString().slice(0, 10) }; else delete el.niveaux[f.id];
            if (etat) etat.textContent = (val ? texteNiveau(f, val) + ' · aujourd’hui' : 'pas encore de niveau') + ' ✓';
          } catch (e) { if (etat) etat.textContent = '⚠️ ' + e.message; }
        }, 500);
      });
    };
    dessiner();
    return;
  }

  // ---- bilan de classe (demande de Gabin 12/12/2026) : où les élèves bloquent, figure par figure
  if (vue === 'bilan') {
    const tous = [...eleves, ...(voirAnciens ? anciens : [])];
    if (filtreClasse && !classesDe(tous).includes(filtreClasse)) filtreClasse = '';
    const vus = tous.filter(e => !filtreClasse || (e.classe || '') === filtreClasse);
    const N = vus.length;
    // rang de la figure la plus difficile validée (-1 = rien) ; ancienne lettre seule = 1re figure de ce niveau
    const rangDe = (f, e) => { const v = lettreDe(e.niveaux, f.id); if (!v) return -1; const k = f.elements.findIndex(x => x.code === v); return k >= 0 ? k : f.elements.findIndex(x => x.niv === v[0]); };
    const stats = FAMILLES.map(f => {
      const rangs = vus.map(e => rangDe(f, e));
      const figs = f.elements.map((e, i) => ({ e, ok: rangs.filter(r => r >= i).length, suivant: i ? rangs.filter(r => r === i - 1).length : 0 })); // sans niveau : pas compté comme « bloqué »
      const bloque = figs.reduce((m, x) => (x.suivant > (m ? m.suivant : 0) ? x : m), null);
      return { f, figs, bloque, sans: rangs.filter(r => r < 0).length };
    });
    const pct = n => (N ? Math.round(100 * n / N) : 0);
    const points = stats.filter(s => s.bloque).sort((a, b) => b.bloque.suivant - a.bloque.suivant);
    app.innerHTML = `${tete('Bilan <em>de classe</em>', 'Pour chaque figure : combien d’élèves l’ont validée, et pour combien c’est la prochaine étape. Les figures où le plus d’élèves attendent sont celles à retravailler.')}${onglets('bilan')}
      <div class="rt-outils">${choixClasse(tous, tous.length)}${anciens.length ? `<label class="auth-check"><input type="checkbox" id="rt-anciens" ${voirAnciens ? 'checked' : ''}><span>Avec les ${anciens.length} élève(s) de l’ancien formulaire</span></label>` : ''}</div>
      ${N ? `<section class="panel bi-points"><h2>🎯 À retravailler en priorité</h2><p class="muted small">Dans chaque famille, la figure qui est la prochaine étape du plus grand nombre d’élèves (${N} élève(s)).</p>
        <ol>${points.map(s => `<li style="--fc:${s.f.couleur}"><b>${esc(s.f.court || s.f.titre)}</b> : ${tagNiv(s.bloque.e.code)} <a href="#/element/${s.bloque.e.id}">${esc(s.bloque.e.nom)}</a> <span class="muted">· prochaine étape de ${s.bloque.suivant} élève(s)</span></li>`).join('') || '<li class="muted">Aucun niveau enregistré.</li>'}</ol></section>
      ${stats.map(s => `<section class="panel bi-fam" style="--fc:${s.f.couleur}"><h2>${esc(s.f.titre)} <small class="muted">${s.sans ? `· ${s.sans} sans niveau` : ''}</small></h2>
        ${s.figs.map(x => `<div class="bi-row ${s.bloque && x === s.bloque ? 'bi-bloque' : ''}">${tagNiv(x.e.code)}<a class="bi-nom" href="#/element/${x.e.id}">${esc(x.e.nom)}</a>
          <div class="bi-bar" title="${x.ok} élève(s) sur ${N}"><i style="width:${pct(x.ok)}%"></i></div><span class="bi-ok">${x.ok}/${N}</span>
          <span class="bi-suiv">${x.suivant ? `🎯 ${x.suivant}` : ''}</span></div>`).join('')}</section>`).join('')}` : '<p class="muted">Aucun élève dans cette classe.</p>'}
      <p class="muted small">Barre = élèves qui ont validé cette figure ou une plus difficile de la famille. 🎯 = élèves pour qui c’est la prochaine figure (ceux qui n’ont encore aucun niveau dans la famille ne sont pas comptés). Un ancien niveau sans code (« C » seul) compte comme la 1re figure de ce niveau.</p>
      ${boutonsCompte()}`;
    brancherCompte(() => pageAdmin('bilan')); brancherGroupe(() => pageAdmin('bilan'));
    $('#rt-classe').onchange = ev => { filtreClasse = ev.target.value; pageAdmin('bilan'); };
    const an = $('#rt-anciens'); if (an) an.onchange = () => { voirAnciens = an.checked; pageAdmin('bilan'); };
    return;
  }

  // ---- tableau de réussite (page d'accueil de l'espace professeur)
  const lignes = [
    ...eleves.map(e => ({ ...e, compte: true })),
    ...(voirAnciens ? anciens.map(e => ({ ...e, compte: false })) : []),
  ];
  const classes = [...new Set([...eleves, ...anciens].map(e => e.classe || ''))].sort((a, b) => a.localeCompare(b, 'fr'));
  if (filtreClasse && !classes.includes(filtreClasse)) filtreClasse = '';
  const vues = lignes.filter(e => !filtreClasse || (e.classe || '') === filtreClasse)
    .sort((a, b) => a.nom.localeCompare(b.nom, 'fr') || a.prenom.localeCompare(b.prenom, 'fr'));
  const compteDe = (f, n) => vues.filter(e => lettreDe(e.niveaux, f.id)[0] === n).length;
  app.innerHTML = `${tete('Tableau <em>de réussite</em>', 'Le plus haut niveau validé par chaque élève dans les 6 familles. Mis à jour dès qu’un élève enregistre ses niveaux. Touche un élève pour le détail.')}${onglets('reussite')}
    <div class="rt-outils">
      <label>Classe <select id="rt-classe"><option value="">Toutes (${lignes.length})</option>${classes.map(c => `<option value="${esc(c)}" ${c === filtreClasse ? 'selected' : ''}>${esc(c || 'sans classe')}</option>`).join('')}</select></label>
      ${anciens.length ? `<label class="auth-check"><input type="checkbox" id="rt-anciens" ${voirAnciens ? 'checked' : ''}><span>Avec les ${anciens.length} élève(s) de l’ancien formulaire, pas encore inscrits</span></label>` : ''}
      <button class="chip" id="rt-csv">⬇️ Télécharger (tableur)</button>
    </div>
    ${legendeNiveaux()}
    <div class="rt-wrap"><table class="rt">
      <thead><tr><th>Élève</th><th>Classe</th>${FAMILLES.map(f => `<th style="--fc:${f.couleur}">${esc(f.court || f.titre)}</th>`).join('')}</tr></thead>
      <tbody>${vues.map(e => `<tr class="${e.compte ? '' : 'rt-ancien'}"><td>${e.compte ? `<a href="#/admin/eleve/${e.id}">${esc(e.nom)} ${esc(e.prenom)}</a>` : `${esc(e.nom)} ${esc(e.prenom)} <small class="muted" title="Résultat envoyé avec l’ancien formulaire : sera relié au compte quand l’élève s’inscrira">(sans compte)</small>`}</td><td>${esc(e.classe || '—')}</td>${FAMILLES.map(f => `<td>${tagNiv(lettreDe(e.niveaux, f.id))}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${FAMILLES.length + 2}" class="muted">Aucun élève pour l’instant.</td></tr>`}</tbody>
      ${vues.length ? `<tfoot>${LETTRES.map(n => `<tr><th colspan="2">${tagNiv(n)} ${esc(NIVEAUX[n].nom)}</th>${FAMILLES.map(f => `<td>${compteDe(f, n) || ''}</td>`).join('')}</tr>`).join('')}
        <tr><th colspan="2">Pas de niveau</th>${FAMILLES.map(f => `<td>${vues.filter(e => !lettreDe(e.niveaux, f.id)).length || ''}</td>`).join('')}</tr></tfoot>` : ''}
    </table></div>
    ${boutonsCompte()}`;
  brancherCompte(() => pageAdmin()); brancherGroupe(() => pageAdmin());
  $('#rt-classe').onchange = ev => { filtreClasse = ev.target.value; pageAdmin(); };
  const an = $('#rt-anciens'); if (an) an.onchange = () => { voirAnciens = an.checked; pageAdmin(); };
  $('#rt-csv').onclick = () => {
    const q = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const csv = [['Nom', 'Prénom', 'Classe', ...FAMILLES.map(f => f.titre), 'Compte'].map(q).join(';'),
      ...vues.map(e => [e.nom, e.prenom, e.classe || '', ...FAMILLES.map(f => lettreDe(e.niveaux, f.id)), e.compte ? 'oui' : 'non'].map(q).join(';'))].join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
    a.download = `gym-eps-reussite${filtreClasse ? '-' + filtreClasse.replace(/\s+/g, '-') : ''}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
}
