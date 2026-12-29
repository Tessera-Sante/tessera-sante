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

  /**
   * Écarts entre deux sauvegardes lues par `lire`, séjour par séjour : { avant, apres (nombres de patients), partis, arrives,
   * identites: [{ patient, champs: [{ libelle, avant, apres }] }], lits: [{ patient, avant, apres }], documents: [{ patient, avant, apres,
   * disparus }], communs (documents des patients présents dans les deux, dans l'ancienne) }. Un écart peut être normal (sortie, entrée, changement de lit) : rien n'est conclu ici.
   */
  var IDENTITE = [['nom', 'nom'], ['prenom', 'prénom'], ['nomNaissance', 'nom de naissance'], ['naissance', 'date de naissance'], ['sexe', 'sexe'], ['ipp', 'IPP']];
  function ranger(l) { var m = new Map(); l.forEach(function (u) { u.patients.forEach(function (p) { m.set(p.iep || 'ipp ' + p.ipp, p); }); }); return m; }
  function nomSexe(v) { return v === '1' ? 'masculin' : v === '2' ? 'féminin' : v; }
  /** Ce qui change d'une sauvegarde à l'autre pour un même séjour : { champs, lit: { avant, apres } | null, documents: { avant, apres, disparus, ajoutes } | null, communs, contenus: [{ libelle, etat, moins, plus, paires }] }. */
  function changements(p, q, comparer) {
    function presents(x) { return x.documents.filter(function (d) { return d.fichier; }); }
    function absents(l, autre) { var la = {}; autre.forEach(function (d) { la[chemin(d.url).toLowerCase()] = 1; }); return l.filter(function (d) { return !la[chemin(d.url).toLowerCase()]; }).map(function (d) { return d.libelle || d.type || 'Document'; }); }
    var da = presents(p), db = presents(q), disparus = absents(da, db), ajoutes = absents(db, da);
    // Contenu des documents présents dans les deux (0.186.0) : `comparer` vient de comparaison-documents.js
    var contenus = []; if (comparer) { var parUrl = {}; da.forEach(function (d) { parUrl[chemin(d.url).toLowerCase()] = d; }); db.forEach(function (d) { var a = parUrl[chemin(d.url).toLowerCase()], x = a && comparer(a, d); if (x) contenus.push(Object.assign({ libelle: d.libelle || d.type || 'Document', avant: a.fichier, apres: d.fichier, numerise: d.numerise }, x)); }); }
    return { champs: IDENTITE.filter(function (c) { return p[c[0]] !== q[c[0]]; }).map(function (c) { var x = c[0] === 'sexe'; return { libelle: c[1], avant: x ? nomSexe(p.sexe) : p[c[0]], apres: x ? nomSexe(q.sexe) : q[c[0]] }; }),
      lit: p.lit !== q.lit ? { avant: p.lit, apres: q.lit } : null, documents: disparus.length || ajoutes.length || da.length !== db.length ? { avant: da.length, apres: db.length, disparus: disparus, ajoutes: ajoutes } : null, communs: da.length, contenus: contenus };
  }
  /** Traitements en cours lus dans les documents d'un patient (comparaison-documents.js), et ce qui y a changé. */
  function compterTraitements(t, p, contenus) {
    p.documents.forEach(function (d) { if (d.contenu && d.contenu.traitements) t.total += d.contenu.traitements.enCours.length; });
    contenus.forEach(function (x) { if (x.etat === 'traitements') { t.changes += x.paires.length; t.disparus += x.moins.length; t.sansSignature += x.sansSignature; } });
  }
  function ecarts(avant, apres, comparer) {
    var a = ranger(avant), b = ranger(apres), r = { avant: a.size, apres: b.size, partis: [], arrives: [], identites: [], lits: [], documents: [], communs: 0, traitements: { changes: 0, disparus: 0, total: 0, sansSignature: 0 } };
    a.forEach(function (p, k) {
      var q = b.get(k); if (!q) { r.partis.push(p); return; }
      var c = changements(p, q, comparer); r.communs += c.communs; compterTraitements(r.traitements, p, c.contenus);
      if (c.champs.length) r.identites.push({ patient: q, champs: c.champs });
      if (c.lit) r.lits.push({ patient: q, avant: c.lit.avant, apres: c.lit.apres });
      if (c.documents) r.documents.push({ patient: q, avant: c.documents.avant, apres: c.documents.apres, disparus: c.documents.disparus });
    });
    b.forEach(function (q, k) { if (!a.has(k)) r.arrives.push(q); });
    return r;
  }

  /**
   * Changements trop importants entre deux sauvegardes (0.180.0) : `e`, écarts ci-dessus ; `seuils`, réglages de l'établissement
   * (module-secours.js, `options().ecarts` ; 0 : jamais signalé). Rend [{ cle, n, sur, part, seuil }], `part` en %. Seule l'ampleur est regardée :
   * une alerte peut être normale, et l'absence d'alerte ne garantit rien. Rien n'est bloqué.
   */
  function alertes(e, seuils) {
    var r = [], plus = 0, moins = 0;
    e.documents.forEach(function (d) { if (d.apres > d.avant) plus += d.apres - d.avant; else moins += d.avant - d.apres; });
    function part(cle, n, sur, seuil) { var p = sur ? n * 100 / sur : n ? 100 : 0; if (seuil && n && p >= seuil) r.push({ cle: cle, n: n, sur: sur, part: Math.floor(p), seuil: seuil }); }
    part('absents', e.partis.length, e.avant, seuils.absents);
    part('nouveaux', e.arrives.length, e.apres, seuils.nouveaux);
    if (seuils.identites && e.identites.length >= seuils.identites) r.push({ cle: 'identites', n: e.identites.length, seuil: seuils.identites });
    part('documentsMoins', moins, e.communs, seuils.documents);
    part('documentsPlus', plus, e.communs, seuils.documents);
    // Traitements (0.187.0) : seulement quand le contenu des documents a été lu
    var t = e.traitements;
    if (t) { part('traitements', t.changes + t.disparus, t.total, seuils.traitements); if (seuils.signatures && t.sansSignature >= seuils.signatures) r.push({ cle: 'signatures', n: t.sansSignature, seuil: seuils.signatures }); }
    return r;
  }

  /** Noms des dossiers d'unité rangés directement dans un dossier choisi (0.183.0) : ceux qui contiennent une liste de patients. */
  async function unitesDe(dossier) {
    var r = []; for await (var x of dossier.values()) if (x.kind === 'directory') { try { await x.getFileHandle(LISTE); r.push(x.name); } catch (e) { if (e.name !== 'NotFoundError') throw e; } }
    return r.sort();
  }
  /**
   * Tableau des changements sur plusieurs sauvegardes (0.181.0), de la plus ancienne à la plus récente. `liste` : [{ unites }] lues par
   * `lire` ; `seuils` : ceux d'`alertes`. Rend { colonnes: [{ patients, entrees, sorties, modifies, incomplete, alertes }], lignes: [{ patient,
   * cellules: [{ etat, c, depuis (rang de la sauvegarde comparée) }], change }] }. États : `present` (rien à comparer avant), `meme`, `change` (c : changements), `entree`, `retour`,
   * `sortie` (n'y est plus), `absent`, `inconnu` (unité non lue ou sauvegarde incomplète). Une sauvegarde incomplète n'est jamais comparée : la
   * suivante l'est à la dernière complète. Un patient n'est dit parti que si son unité est bien dans la sauvegarde.
   */
  function tableau(liste, seuils, comparer) {
    var cols = liste.map(function (x) {
      var inc = !x.unites.length || x.unites.some(function (u) { return u.sansDossier.length; }), codes = {}, m = new Map();
      if (!inc) x.unites.forEach(function (u) { codes[u.code] = 1; ranger([u]).forEach(function (p, k) { m.set(k, { p: p, unite: u.code }); }); });
      return { m: m, codes: codes, unites: x.unites, sortie: { patients: inc ? x.unites.reduce(function (n, u) { return n + u.patients.length; }, 0) : m.size, entrees: 0, sorties: 0, modifies: 0, incomplete: inc, alertes: [] } };
    });
    var cles = new Map(), dernieres = {};
    cols.forEach(function (c) {
      c.m.forEach(function (x, k) { cles.set(k, x); });
      if (c.sortie.incomplete) return;
      var k = Object.keys(c.codes).sort().join(' ');
      if (dernieres[k]) c.sortie.alertes = alertes(ecarts(dernieres[k].unites, c.unites, comparer), seuils || {});
      dernieres[k] = c;
    });
    var lignes = Array.from(cles.entries()).map(function (e) {
      var avant = null, vuAu = -1, parti = false, change = false, vue = {};   // vue : unités déjà lues avant cette sauvegarde
      var cel = cols.map(function (c, rang) {
        if (c.sortie.incomplete) return { etat: 'inconnu' };
        var x = c.m.get(e[0]), r;
        if (x) {
          if (avant && !parti) { var d = changements(avant.p, x.p, comparer); r = d.champs.length || d.lit || d.documents || d.contenus.length ? { etat: 'change', c: d, depuis: vuAu } : { etat: 'meme' }; if (r.c) c.sortie.modifies++; }
          else if (parti) { r = { etat: 'retour' }; c.sortie.entrees++; }
          else if (vue[x.unite]) { r = { etat: 'entree' }; c.sortie.entrees++; }
          else r = { etat: 'present' };
          avant = x; vuAu = rang; parti = false;
        } else if (!c.codes[(avant || e[1]).unite]) r = { etat: 'inconnu' };
        else if (avant && !parti) { r = { etat: 'sortie' }; parti = true; c.sortie.sorties++; }
        else r = { etat: 'absent' };
        Object.keys(c.codes).forEach(function (u) { vue[u] = 1; });
        if (['change', 'entree', 'retour', 'sortie'].indexOf(r.etat) >= 0) change = true;
        return r;
      });
      return { patient: e[1].p, cellules: cel, change: change };
    });
    lignes.sort(function (a, b) { return a.patient.lit.localeCompare(b.patient.lit, 'fr', { numeric: true }) || a.patient.nomComplet.localeCompare(b.patient.nomComplet, 'fr'); });
    return { colonnes: cols.map(function (c) { return c.sortie; }), lignes: lignes };
  }

  return { ecarts: ecarts, tableau: tableau, unitesDe: unitesDe, alertes: alertes, LISTE: LISTE, FICHE: FICHE, COLONNES: COLONNES, depuisArchive: depuisArchive, depuisDossier: depuisDossier, depuisFichiers: depuisFichiers, lire: lire, texte: texte };
});
