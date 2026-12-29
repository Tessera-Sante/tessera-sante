// SPDX-License-Identifier: EUPL-1.2
/*
 * Tableau des changements entre les sauvegardes du DPI (0.181.0, demandes du porteur des 28 et 29 décembre 2026) : une colonne par
 * sauvegarde des 7 derniers jours, une ligne par patient, avec les entrées, les sorties, l'identité, le lit et les documents. Sert à
 * repérer à partir de quelle sauvegarde les données ont changé. Calcul : lecture-dpi.js (`tableau`). Tessera montre, l'agent conclut.
 * Chaque sauvegarde lue est inscrite au journal. Les prescriptions n'y sont pas : leur lecture attend l'essai sur de vrais PDF.
 */
(function () {
  'use strict';
  var SIC = self.SIC, U = SIC.ui, h = U.h, S = U.sauvegardeDpi, L = SIC.lectureDpi, JOURS = 7;
  function s() { return U.App.session; }
  function deux(n) { return String(n).padStart(2, '0'); }
  function jour(t) { var d = new Date(t); return d.getFullYear() + '-' + d.getMonth() + '-' + d.getDate(); }
  function court(t) { var d = new Date(t); return deux(d.getDate()) + '/' + deux(d.getMonth() + 1) + ' ' + deux(d.getHours()) + ':' + deux(d.getMinutes()); }
  function dossiers(n) { return n + (n > 1 ? ' patients' : ' patient'); }

  /** Sauvegardes à montrer, de la plus ancienne à la plus récente : 7 jours avant la dernière, une par jour (la dernière du jour et celle choisie) ou toutes. */
  function retenir(l, choix, toutes) {
    var vus = {}, limite = l.length ? l[0].t - JOURS * 864e5 : 0;
    return l.filter(function (g) { var k = jour(g.t), un = !vus[k]; if (g.t < limite) return false; vus[k] = 1; return toutes || un || g.copie === choix; }).reverse();
  }
  /** Sortie connue de Tessera pour un numéro de séjour : date, '' (séjour connu, sans sortie) ou null (séjour inconnu). */
  function sortieConnue(iep) {
    var p = (s().etat && s().etat.patients) || {}, r = null; if (!iep) return null;
    Object.keys(p).forEach(function (k) { var sj = p[k].sejours || {}; Object.keys(sj).forEach(function (j) { if (sj[j] && sj[j].iep === iep) r = sj[j].sortie || ''; }); });
    return r;
  }

  function cellule(l, x, ouvert) {
    var c = x.c;
    if (x.etat === 'meme') return h('td', { class: 'td-meme', text: 'Inchangé' });
    if (x.etat === 'present') return h('td', { text: 'Présent' });
    if (x.etat === 'entree' || x.etat === 'retour') return h('td', { class: 'td-entree', text: x.etat === 'entree' ? 'Entrée' : 'De nouveau présent' });
    if (x.etat === 'absent') return h('td', { class: 'td-meme', 'aria-label': 'Pas dans cette sauvegarde', text: '–' });
    if (x.etat === 'inconnu') return h('td', { class: 'td-meme', text: 'Non comparé' });
    if (x.etat === 'sortie') { var so = sortieConnue(l.patient.iep); return h('td', { class: so ? 'td-sortie' : 'td-alerte' }, h('b', { text: 'N’y est plus' }), h('small', { text: so ? 'Sortie dans Tessera le ' + U.date(Date.parse(so)) : 'Sortie non connue de Tessera' })); }
    var det = [];
    c.champs.forEach(function (y) { det.push(y.libelle + ' : « ' + (y.avant || 'vide') + ' » puis « ' + (y.apres || 'vide') + ' »'); });
    if (c.documents) { if (c.documents.disparus.length) det.push('Disparus : ' + c.documents.disparus.join(', ')); if (c.documents.ajoutes.length) det.push('Ajoutés : ' + c.documents.ajoutes.join(', ')); }
    return h('td', { class: c.champs.length ? 'td-alerte' : c.documents && c.documents.disparus.length ? 'td-attention' : 'td-change' },
      c.champs.length ? h('b', { text: 'Identité modifiée' }) : null, c.lit ? h('span', { text: 'Lit ' + (c.lit.avant || 'vide') + ' puis ' + (c.lit.apres || 'vide') }) : null, c.documents ? h('span', { text: 'Documents : ' + c.documents.avant + ' puis ' + c.documents.apres }) : null,
      det.length ? h('details', { open: !!ouvert }, h('summary', { text: 'Détail' }), h('ul', {}, det.map(function (y) { return h('li', { text: y }); }))) : null);
  }

  /** `o` : { tout (patients sans changement compris), imprime, lire(g) (choisir cette sauvegarde), sv }. */
  function table(cols, r, o) {
    var choix = S.choisie(o.sv), lue = null; cols.forEach(function (g) { if (!S.deCote(o.sv, g.copie)) lue = g; });
    var lignes = r.lignes.filter(function (l) { return o.tout || l.change; });
    return h('table', { class: 'tableau-dpi', 'data-dpi-tableau': '' }, h('thead', {}, h('tr', {}, h('th', { scope: 'col', text: 'Patient' }), cols.map(function (g, n) {
      var c = r.colonnes[n], b = [];
      if (c.entrees) b.push(c.entrees + ' entrée(s)'); if (c.sorties) b.push(c.sorties + ' absent(s)'); if (c.modifies) b.push(c.modifies + ' modifié(s)');
      return h('th', { scope: 'col', class: c.alertes.length || c.incomplete ? 'td-attention' : '' }, h('b', { text: court(g.t) }), h('small', { text: dossiers(c.patients) + (b.length ? ' : ' + b.join(', ') : '') }),
        c.incomplete ? h('small', { text: 'Incomplète, non comparée' }) : null, c.alertes.length ? h('small', { text: 'Changement important' }) : null,
        S.deCote(o.sv, g.copie) ? h('small', { text: 'Mise de côté' }) : g === lue ? h('small', { text: choix ? 'Choisie' : 'Lue en ce moment' }) : null,
        o.lire && g !== lue && !c.incomplete ? h('button', { class: 'btn petit', type: 'button', 'aria-label': 'Lire la sauvegarde du ' + court(g.t), onclick: function () { o.lire(g); } }, 'Lire celle-ci…') : null);
    }))), h('tbody', {}, lignes.length ? lignes.map(function (l) { return h('tr', {}, h('th', { scope: 'row' }, h('b', { text: (l.patient.nom + ' ' + l.patient.prenom).trim() || l.patient.nomComplet }), h('small', { text: (l.patient.lit ? l.patient.lit + ', ' : '') + 'IPP ' + l.patient.ipp })), l.cellules.map(function (x) { return cellule(l, x, o.imprime); })); })
      : h('tr', {}, h('td', { colspan: cols.length + 1, text: 'Aucun changement entre ces sauvegardes.' }))));
  }
  function alertes(cols, r) {
    var l = []; cols.forEach(function (g, n) { r.colonnes[n].alertes.forEach(function (a) { l.push(court(g.t) + ' : ' + S.ALERTES[a.cle](a) + '.'); }); });
    return l.length ? h('div', { class: 'se-etat se-rouge', role: 'alert', 'data-dpi-tableau-alertes': l.length }, h('p', {}, h('b', { text: 'Changements importants, par rapport à la sauvegarde précédente' })), h('ul', {}, l.map(function (x) { return h('li', { text: x }); })), h('p', { text: 'Cela peut être normal, ou venir d’une sauvegarde incomplète ou falsifiée. Vérifiez avec l’équipe et le service informatique.' })) : null;
  }
  var NOTE = 'Chaque colonne est comparée à la sauvegarde complète précédente. Le contenu des documents (traitements, doses, allergies) n’est pas comparé : l’absence de changement ici ne garantit rien.';

  async function dialogue(sv) {
    var l; try { l = (await S.listeSauvegardes(sv)).filter(function (g) { return S.lots(g).length; }); } catch (e) { U.alerte(e.message || String(e)); return; }
    if (l.length < 2) { U.alerte('Il faut au moins deux sauvegardes entières pour voir les changements.'); return; }
    var lues = {}, ratees = {}, tour = 0, cols = [], r = null, zone = h('div', { class: 'pile' }), etat = h('p', { class: 'muted', role: 'status' });
    var quoi = h('select', { onchange: charger, 'data-dpi-colonnes': '' }, h('option', { value: '', text: 'Une par jour (la dernière du jour)' }), h('option', { value: 'toutes', text: 'Toutes les sauvegardes' })), tout = h('input', { type: 'checkbox', onchange: dessiner });
    function choisir(g) { return S.dialogueChoisir(sv, g.copie).then(function () { if (zone.isConnected) charger(); }); }
    function dessiner() {
      if (!r) return; U.vider(zone);
      var t = table(cols, r, { sv: sv, tout: tout.checked, lire: S.incident(sv) && S.peutChoisir(sv) ? choisir : null }), w = h('div', { class: 'table-wrap', tabindex: '0', role: 'region', 'aria-label': 'Tableau des changements' }, t), n = r.lignes.filter(function (x) { return !x.change; }).length, a = alertes(cols, r);
      if (a) zone.appendChild(a); zone.appendChild(w); w.scrollLeft = w.scrollWidth;   // la plus récente d'abord sous les yeux
      etat.textContent = cols.length + ' sauvegardes, de la plus ancienne à la plus récente.' + (n && !tout.checked ? ' ' + dossiers(n) + ' sans changement, non affiché(s).' : '') + (Object.keys(ratees).length ? ' ' + Object.keys(ratees).length + ' sauvegarde(s) illisible(s), laissée(s) de côté.' : '');
    }
    async function charger() {
      var moi = ++tour, c = S.choisie(sv), voulues = retenir(l, c ? c.copie : '', quoi.value === 'toutes'); r = null; U.vider(zone);
      for (var i = 0; i < voulues.length; i++) {
        var g = voulues[i]; if (lues[g.copie] || ratees[g.copie]) continue;
        etat.textContent = 'Lecture de la sauvegarde ' + (i + 1) + ' sur ' + voulues.length + '…';
        try { lues[g.copie] = await S.lireUnites(sv, g); } catch (e) { console.error(e); ratees[g.copie] = 1; }
        if (moi !== tour || !zone.isConnected) return;
      }
      cols = voulues.filter(function (g) { return lues[g.copie]; });
      if (cols.length < 2) { etat.textContent = ''; zone.appendChild(h('p', { class: 'texte-bad', role: 'alert', text: 'Moins de deux sauvegardes lisibles sur ces 7 jours : rien à comparer.' })); return; }
      r = L.tableau(cols.map(function (g) { return { unites: lues[g.copie] }; }), SIC.secours.options(U.config()).ecarts); dessiner();
    }
    async function imprimer() {
      if (!r) throw new Error('Attendez la fin de la lecture.');
      await S.tracer(sv, { fichier: cols[cols.length - 1].copie }, 'imprime');
      U.imprimer(h('article', { class: 'tableau-dpi-imprime' }, h('h1', { text: 'Changements entre les sauvegardes du DPI : ' + U.libService(sv) }), alertes(cols, r), table(cols, r, { sv: sv, tout: tout.checked, imprime: true }), h('p', { class: 'muted', text: NOTE + (tout.checked ? '' : ' Seuls les patients avec un changement sont imprimés.') + ' Imprimé le ' + U.date(Date.now()) + ' par ' + ((s().compteEffectif() || {}).nom || '') + '.' })));
      return false;
    }
    var p = U.modale('Changements entre les sauvegardes du DPI : ' + U.libService(sv), h('div', { class: 'pile' }, h('p', { class: 'muted', text: 'Les sauvegardes des 7 derniers jours, côte à côte. Chaque lecture est inscrite au journal, avec votre nom.' }),
      h('div', { class: 'grille-2' }, h('label', {}, 'Sauvegardes', quoi), h('label', { class: 'case' }, tout, h('span', { text: 'Montrer aussi les patients sans changement' }))), etat, zone, h('small', { class: 'muted', text: NOTE })), [{ texte: 'Fermer' }, { texte: 'Imprimer', action: imprimer }], { large: true, classe: 'fenetre-tableau-dpi' });
    charger(); return p;
  }

  U.tableauDpi = { dialogue: dialogue, retenir: retenir };
})();
