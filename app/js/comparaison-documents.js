// SPDX-License-Identifier: EUPL-1.2
/*
 * Comparaison du contenu des documents entre deux sauvegardes du DPI (0.186.0, demande du porteur du 29 décembre 2026). Méthode choisie
 * d'après un essai sur deux sauvegardes réelles : un document sans changement est recopié à l'identique, donc une empreinte
 * suffit ; les documents du patient (courriers, numérisations) ne changent pas, un fichier remplacé est donc signalé sans être lu ; la
 * feuille d'administration est refaite à chaque fois et ne se compare pas. Les prescriptions, refaites elles aussi, sont lues : leurs traitements
 * en cours sont comparés un par un (0.187.0). Sans écran, sans jugement :
 * les lignes sont montrées telles quelles.
 */
(function (root, fabrique) {
  if (typeof module === 'object' && module.exports) module.exports = fabrique(require('./analyse-dpi/pdf-lecture.js'), require('./analyse-dpi/prescriptions-lecture.js'), require('./reprise-dpi.js'));
  else (root.SIC = root.SIC || {}).comparaisonDocuments = fabrique(root.SIC.analyseDpi.pdf, root.SIC.prescriptionsDpi, root.SIC.repriseDpi);
})(typeof self !== 'undefined' ? self : this, function (P, R, RD) {
  'use strict';
  var PAGES = 200, TAILLE_MAX = 25 * 1024 * 1024, REFAITS = /(^|\/)(prescriptionsR[ée]alisation|feuilleAdministration)[^\/]*$/i;
  var ETATS = { traitements: 'Traitements en cours différents', prescriptions: 'Prescriptions non lues en entier : non comparées, à ouvrir', contenu: 'Texte modifié', nombres: 'Nombres ou dates modifiés', ordre: 'Mêmes lignes, dans un autre ordre', remplace: 'Fichier remplacé, à ouvrir pour comparer', illisible: 'Modifié, mais illisible par Tessera : à ouvrir pour comparer' };

  function norme(s) { return String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); }
  function gabarit(t) { return norme(t).replace(/\d+/g, '9'); }
  /** Ligne d'édition : date d'impression, numéro de page, début d'une période glissante. */
  function edition(t) { return /imprim|edit(?:e|ion)|genere|extrait|\bpages? *\d|^\s*\d+ *\/ *\d+\s*$|^\s*depuis le [\d\/ ]+$/.test(norme(t)); }

  /** Écarts entre deux listes de textes [{ t }] : { etat, moins, plus, paires: [[avant, après]] }, sans les textes communs. */
  function ecarts(a, b) {
    function compter(l) { var m = new Map(); l.forEach(function (u) { m.set(u.t, (m.get(u.t) || 0) + 1); }); return m; }
    function reste(l, m) { return l.filter(function (u) { var n = m.get(u.t) || 0; if (n) m.set(u.t, n - 1); return !n; }); }
    var moins = reste(a, compter(b)), plus = reste(b, compter(a)), paires = [], libres = new Map();
    if (!moins.length && !plus.length) return { etat: a.every(function (u, i) { return u.t === b[i].t; }) ? 'texte' : 'ordre', moins: [], plus: [], paires: [] };
    plus.forEach(function (u) { var g = gabarit(u.t); if (!libres.has(g)) libres.set(g, []); libres.get(g).push(u); });
    var pris = new Set(); moins = moins.filter(function (u) { var l = libres.get(gabarit(u.t)), v = l && l.shift(); if (!v) return true; paires.push([u, v]); pris.add(v); return false; });
    plus = plus.filter(function (u) { return !pris.has(u); });
    var fond = moins.concat(plus).filter(function (u) { return !edition(u.t); }).length;
    return { etat: fond ? 'contenu' : paires.every(function (p) { return edition(p[1].t); }) ? 'edition' : 'nombres', moins: moins, plus: plus, paires: paires };
  }

  async function empreinte(o) { return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', o)), function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); }
  /** Lignes d'un PDF, cellules d'une même ligne réunies ; null s'il est protégé, abîmé, trop long ou sans texte lisible. */
  async function lignes(octets) {
    try {
      var pdf = await P.lire(octets, { pages: PAGES }), r = []; if (pdf.chiffre || pdf.pages > PAGES || !pdf.lues.length || pdf.lues.some(function (p) { return p.illisible > 0.02; })) return null;
      pdf.lues.forEach(function (p, i) { p.lignes.forEach(function (l) { var t = l.seg.map(function (s) { return s.t; }).filter(Boolean).join(' · '); if (t) r.push({ t: t, page: i + 1 }); }); });
      return r.length ? r : null;
    } catch (e) { return null; }
  }
  /** Traitements d'un document de prescriptions (reprise-dpi.js, `resumer`) ; null s'il n'est pas lu en entier. */
  async function traitements(o, connus) {
    try {
      var k = 'rx ' + await empreinte(o); if (!connus.has(k)) connus.set(k, RD.resumer(R.lireDocument(await P.lire(o, { pages: PAGES })))); return connus.get(k);
    } catch (e) { return null; }
  }
  /**
   * Complète les documents des unités lues par `lectureDpi.lire` : `contenu` = { empreinte, lignes }. `connus` : Map partagée entre les
   * sauvegardes (empreinte → lignes), pour ne lire qu'une fois un document resté identique.
   */
  async function relever(source, unites, connus) {
    for (var u of unites) for (var p of u.patients) for (var d of p.documents) {
      if (d.fichier && R.estPrescriptions(d.fichier)) { d.contenu = { empreinte: '', traitements: await traitements(await source.lire(d.fichier).catch(function () { return null; }), connus) }; continue; }
      if (!d.fichier || REFAITS.test(d.fichier)) continue;
      try {
        var o = await source.lire(d.fichier), e = await empreinte(o); d.contenu = { empreinte: e, lignes: null };
        if (d.numerise || !/\.pdf$/i.test(d.fichier)) continue;
        if (!connus.has(e)) connus.set(e, o.length > TAILLE_MAX ? null : await lignes(o)); d.contenu.lignes = connus.get(e);
      } catch (x) { d.contenu = { empreinte: '', lignes: null }; }
    }
    return unites;
  }
  /** Changement de contenu entre deux versions d'un document : null (identique, ou seule l'édition a changé), sinon { etat, moins, plus, paires }. */
  function comparer(a, b) {
    var x = a.contenu, y = b.contenu, r; if (!x || !y || (x.empreinte && x.empreinte === y.empreinte)) return null;
    if (R.estPrescriptions(b.fichier || '')) {
      if (!x.traitements || !y.traitements) return { etat: 'prescriptions', moins: [], plus: [], paires: [] };
      r = RD.comparer(x.traitements, y.traitements);
      return r.changes.length || r.disparus.length || r.ajoutes.length ? { etat: 'traitements', moins: r.disparus, plus: r.ajoutes, paires: r.changes, sansSignature: r.sansSignature } : null;
    }
    if (b.numerise) return { etat: 'remplace', moins: [], plus: [], paires: [] };
    if (!x.lignes || !y.lignes) return { etat: 'illisible', moins: [], plus: [], paires: [] };
    r = ecarts(x.lignes, y.lignes); if (r.etat === 'texte' || r.etat === 'edition') return null;
    // Les lignes d'édition n'apprennent rien à côté d'un vrai changement
    function utile(u) { return !edition(u.t); }
    return { etat: r.etat, moins: r.moins.filter(utile), plus: r.plus.filter(utile), paires: r.paires.filter(function (p) { return utile(p[1]); }) };
  }
  return { ETATS: ETATS, REFAITS: REFAITS, ecarts: ecarts, edition: edition, gabarit: gabarit, relever: relever, comparer: comparer };
});
