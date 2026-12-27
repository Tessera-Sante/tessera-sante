// SPDX-License-Identifier: EUPL-1.2
/*
 * Lecture d'une sauvegarde du DPI rangée par patient (0.171.0), structure relevée le 27 décembre 2026 sur le site du mode
 * dégradé de Sillage :
 *   <unité>/data_listePatients.js                      liste des patients (31 colonnes), date d'extraction, code de l'unité
 *   <unité>/<PATIENT>_<IPP>/<séjour>/donneesPatient.js identité et proches
 *   <unité>/<PATIENT>_<IPP>/<séjour>/autres | documents | fiches   documents cités par la liste
 * La sauvegarde vient d'une archive (copie du gardien) ou d'un dossier du poste. Fonctions pures, sans interface : rien n'est
 * exécuté, rien n'est écrit. Une sauvegarde est complète si chaque patient de la liste a son dossier ; un document cité mais
 * absent est seulement compté, car le DPI en cite parfois qu'il ne fournit pas.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./donnees-js.js'), require('./xlsx.js'));
  else (root.SIC = root.SIC || {}).lectureDpi = factory(root.SIC.donneesJs, root.SIC.xlsx);
})(typeof self !== 'undefined' ? self : this, function (J, X) {
  'use strict';
  var LISTE = 'data_listePatients.js', FICHE = 'donneesPatient.js';
  // Colonnes de la liste, dans l'ordre du site ; '' : colonne non reprise
  var COLONNES = ['', 'ud', 'secteur', '', 'lit', 'sexe', 'nomComplet', 'naissance', '', 'ipp', 'entree', 'iep', 'type', 'codeRM', 'libelleRM', 'debutRM', 'codeRH', 'libelleRH', 'debutRH', 'medecin', 'absence', 'nom', 'prenom', 'nomNaissance', '', '', '', '', 'dossier', '', 'documents'];
  var DOCUMENT = ['libelle', 'date', 'niveau', 'url', 'extension', 'detail', 'extraction', 'type'];

  function texte(o) { try { return new TextDecoder('utf-8', { fatal: true }).decode(o); } catch (e) { return new TextDecoder('windows-1252').decode(o); } }
  function net(v) { return v === null || v === undefined || typeof v === 'object' ? '' : String(v).replace(/[\u0000-\u001f]+/g, ' ').trim(); }
  function chemin(p) { return String(p || '').replace(/\\/g, '/').replace(/\/{2,}/g, '/').replace(/^\.?\//, '').replace(/\/$/, ''); }
  function sur(p) { return p && !/(^|\/)\.\.(\/|$)/.test(p); }

  /** Archive ZIP d'une copie : { noms, lire(nom) }. */
  function depuisArchive(octets) {
    var z;
    try { z = X.lireZip(octets.buffer.byteLength === octets.length ? octets.buffer : octets.slice().buffer); } catch (e) { throw new Error('Archive de la sauvegarde illisible.'); }
    return { noms: Object.keys(z), lire: function (n) { return z[n](); } };
  }

  /**
   * Dossier du poste choisi par l'agent (File System Access) : { noms, lire(nom) }. Il choisit le dossier d'une unité ou celui qui
   * les contient : on ne descend entièrement que dans un dossier d'unité, reconnu à sa liste de patients, et à deux niveaux
   * au plus ailleurs. Aucun document n'est lu ici, seuls les noms sont relevés.
   */
  async function depuisDossier(dossier) {
    var parNom = new Map();
    async function descendre(d, prefixe, niveau, unite) {
      var l = []; for await (var x of d.values()) l.push(x);
      unite = unite || l.some(function (y) { return y.kind === 'file' && y.name === LISTE; });
      for (var i = 0; i < l.length; i++) {
        if (l[i].kind === 'file') { if (unite) parNom.set(prefixe + l[i].name, l[i]); }
        else if (unite ? niveau < 8 : niveau < 2) await descendre(l[i], prefixe + l[i].name + '/', niveau + 1, unite);
      }
    }
    await descendre(dossier, '', 0, false);
    return { noms: Array.from(parNom.keys()), lire: async function (n) { return new Uint8Array(await (await parNom.get(n).getFile()).arrayBuffer()); } };
  }
  /** Même chose avec les fichiers d'un sélecteur de dossier ordinaire (navigateur sans accès aux dossiers). */
  function depuisFichiers(liste) {
    var parNom = new Map(); Array.from(liste).forEach(function (f) { parNom.set((f.webkitRelativePath || f.name).split('/').slice(f.webkitRelativePath ? 1 : 0).join('/'), f); });
    return { noms: Array.from(parNom.keys()), lire: async function (n) { return new Uint8Array(await parNom.get(n).arrayBuffer()); } };
  }

  /**
   * Unités d'une sauvegarde : [{ base, code, libelle, extraction, suivi, patients, sansDossier, absents }]. `sansDossier` : noms des
   * dossiers de patients cités et introuvables (sauvegarde incomplète) ; `absents` : nombre de documents cités et introuvables.
   */
  async function lire(source) {
    var parNom = new Map(), r = [], listes = source.noms.filter(function (n) { return n === LISTE || n.slice(-LISTE.length - 1) === '/' + LISTE; }).sort();
    source.noms.forEach(function (n) { parNom.set(n.toLowerCase(), n); });
    if (!listes.length) throw new Error('Aucune liste de patients dans cette sauvegarde (fichier « ' + LISTE + ' » absent).');
    for (var i = 0; i < listes.length; i++) {
      var base = listes[i].slice(0, -LISTE.length), v = J.variables(texte(await source.lire(listes[i])));
      if (!Array.isArray(v.myData)) throw new Error('La liste des patients n’a pas la forme attendue : la présentation de la sauvegarde a peut-être changé.');
      var u = { base: base, code: net(v.UFOuDScode), libelle: net(v.UFOuDSlib), extraction: net(v.dateExtrac), suivi: net(v.dossierDeSuivi) === 'true', patients: [], sansDossier: [], absents: 0 };
      v.myData.forEach(function (l) {
        if (!Array.isArray(l) || !l.length) return;
        if (l.length < COLONNES.length) throw new Error('La liste des patients n’a pas le nombre de colonnes attendu (' + l.length + ' au lieu de ' + COLONNES.length + ') : rien n’est lu, pour ne pas prendre une colonne pour une autre.');
        var p = {};
        COLONNES.forEach(function (c, n) { if (c && c !== 'documents') p[c] = net(l[n]); });
        p.dossier = chemin(p.dossier); p.present = p.absence === '' || p.absence === '0';
        p.fiche = sur(p.dossier) ? parNom.get((base + p.dossier + '/' + FICHE).toLowerCase()) || '' : '';
        if (!p.fiche) u.sansDossier.push(p.dossier || p.ipp);
        p.documents = (Array.isArray(l[30]) ? l[30] : []).filter(Array.isArray).map(function (x) {
          var d = {}; DOCUMENT.forEach(function (c, n) { d[c] = net(x[n]); });
          var c = chemin(d.url); d.fichier = sur(c) && p.dossier ? parNom.get((base + p.dossier + '/' + c).toLowerCase()) || '' : '';
          if (!d.fichier) u.absents++;
          d.numerise = /^documents\//i.test(c);
          return d;
        });
        u.patients.push(p);
      });
      r.push(u);
    }
    return r;
  }

  return { LISTE: LISTE, FICHE: FICHE, COLONNES: COLONNES, depuisArchive: depuisArchive, depuisDossier: depuisDossier, depuisFichiers: depuisFichiers, lire: lire, texte: texte };
});
