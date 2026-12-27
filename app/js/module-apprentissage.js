// SPDX-License-Identifier: EUPL-1.2
/*
 * Module « Se former » (0.170.0, demande du porteur du 27 décembre 2026) — formations interactives à l'usage de Tessera,
 * à ne pas confondre avec le module Formations (départs en formation des agents).
 *
 * Moteur commun à tous les modules : une formation (`declarer`) a des niveaux, un niveau a des exercices, un exercice a
 * des étapes. L'agent fait l'exercice dans les vrais écrans, sur des données fictives gardées en mémoire (session.js,
 * `ouvrirExercice`) ; chaque étape regarde l'état obtenu, pas les clics. Contenu : `formation-<module>.js`.
 *
 * Trace : l'avancement de l'agent reste dans ses préférences chiffrées. Le suivi par le cadre (niveau réussi, date,
 * version, rien d'autre : ni durée, ni erreurs) est une fonction soumise à avis, livrée désactivée : « suivi-apprentissage ».
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./noyau-journal.js'), require('./droits.js'), require('./model.js'), require('./modules.js'), require('./validations.js'));
  else (root.SIC = root.SIC || {}).apprentissage = factory(root.SIC.noyauJournal, root.SIC.droits, root.SIC.model, root.SIC.modules, root.SIC.validations);
})(typeof self !== 'undefined' ? self : this, function (N, Droits, M, registre, V) {
  'use strict';

  var FONCTION = 'suivi-apprentissage', TYPES = ['APPRENTISSAGE_REUSSI', 'APPRENTISSAGE_VERIFIE'], ID = /^[A-Za-z0-9._-]{4,60}$/;
  var formations = [];

  // ------------------------------------------------------------ Formations déclarées
  /**
   * { id, module, titre, resume, droits (droits du module), niveaux: [{ code, titre, version, exercices: [{ id, titre,
   * requiert: [types de saisie], requiertUn: [l'un de ces types], possible(config), donnees(ctx), etapes: [{ consigne,
   * aide, cible, retenir, verifier(ctx) → { ok, erreur } }] }] }], preparer(ctx, exercice) → saisies fictives }.
   */
  function declarer(f) {
    if (!f || !/^[a-z][a-z0-9-]*$/.test(f.id || '') || formation(f.id)) throw new Error('Formation mal déclarée ou déjà déclarée : ' + (f && f.id));
    var vus = {};
    f.niveaux.forEach(function (n) {
      if (!(n.version >= 1) || !n.exercices.length) throw new Error('Niveau mal déclaré : ' + f.id + ' ' + n.code);
      n.exercices.forEach(function (x) { if (vus[x.id] || !x.etapes.length) throw new Error('Exercice mal déclaré : ' + x.id); vus[x.id] = true; });
    });
    formations.push(f);
    return f;
  }
  function formation(id) { return formations.filter(function (f) { return f.id === id; })[0] || null; }
  function niveau(f, code) { return (f && f.niveaux.filter(function (n) { return n.code === String(code); })[0]) || null; }
  function trouver(f, idExercice) {
    var r = null;
    f.niveaux.forEach(function (n) { n.exercices.forEach(function (x) { if (x.id === idExercice) r = { niveau: n, exercice: x }; }); });
    return r;
  }

  // ------------------------------------------------------------ Exercices ouverts à un rôle
  /** Exercices d'un niveau que ces rôles peuvent faire (droits du module, réglages de l'établissement). */
  function exercices(f, n, config, roles) {
    var peut = function (t) { return f.droits.peut(roles || [], t, config); };
    return n.exercices.filter(function (x) {
      return (x.requiert || []).every(peut) && (!x.requiertUn || x.requiertUn.some(peut)) && (!x.possible || x.possible(config));
    });
  }

  // ------------------------------------------------------------ Avancement personnel (préférence « apprentissage »)
  /** { [formation]: { exercices: { id: { le, version } }, niveaux: { code: { le, version, id, inscrit } } } } : lecture sûre. */
  function lire(pref, id) {
    var p = pref && typeof pref === 'object' ? pref[id] : null;
    return { exercices: Object.assign({}, p && p.exercices), niveaux: Object.assign({}, p && p.niveaux) };
  }
  function exerciceFait(pref, f, n, x) { var e = lire(pref, f.id).exercices[x.id]; return !!e && e.version === n.version; }
  /** État d'un niveau : { total, faits, reussi (trace de la réussite) , aRefaire (réussi dans une version plus ancienne) }. */
  function etatNiveau(pref, f, n, config, roles) {
    var xs = exercices(f, n, config, roles), r = lire(pref, f.id).niveaux[n.code] || null;
    return { total: xs.length, faits: xs.filter(function (x) { return exerciceFait(pref, f, n, x); }).length,
      reussi: r && r.version === n.version ? r : null, aRefaire: !!r && r.version !== n.version };
  }
  /** Avancement après la réussite d'un exercice : { pref, niveauReussi } (nouvel objet ; l'ancien n'est pas modifié). */
  function noter(pref, f, idExercice, config, roles, le, nouvelId) {
    var t = trouver(f, idExercice), l = lire(pref, f.id), res = Object.assign({}, pref);
    l.exercices[idExercice] = { le: le, version: t.niveau.version };
    res[f.id] = l;
    var e = etatNiveau(res, f, t.niveau, config, roles), gagne = !e.reussi && e.total > 0 && e.faits === e.total;
    if (gagne) l.niveaux[t.niveau.code] = { le: le, version: t.niveau.version, id: nouvelId, inscrit: false };
    return { pref: res, niveauReussi: gagne ? t.niveau : null };
  }
  /** Niveaux réussis pas encore inscrits au suivi du cadre. */
  function aInscrire(pref) {
    var res = [];
    formations.forEach(function (f) {
      var l = lire(pref, f.id).niveaux;
      f.niveaux.forEach(function (n) { var r = l[n.code]; if (r && !r.inscrit && r.id) res.push({ formation: f, niveau: n, reussite: r }); });
    });
    return res;
  }
  function marquerInscrit(pref, idFormation, code) {
    var l = lire(pref, idFormation), res = Object.assign({}, pref);
    if (l.niveaux[code]) l.niveaux[code] = Object.assign({}, l.niveaux[code], { inscrit: true });
    res[idFormation] = l;
    return res;
  }

  // ------------------------------------------------------------ Déroulé d'un exercice
  function valeur(v, ctx) { return typeof v === 'function' ? v(ctx) : v; }
  /** Exercice en cours : { formation, niveau, exercice, etape (rang), ctx, erreur, fini }. */
  function commencer(f, idExercice, ctx) {
    var t = trouver(f, idExercice);
    if (!t) throw new Error('Exercice inconnu.');
    ctx.evenements = {};
    return { formation: f, niveau: t.niveau, exercice: t.exercice, etape: 0, ctx: ctx, erreur: '', fini: false };
  }
  /** Passe les étapes réussies d'après l'état actuel (`ctx.st`) ; retient l'erreur expliquée de l'étape en cours. */
  function avancer(e) {
    e.erreur = '';
    while (!e.fini) {
      var r = e.exercice.etapes[e.etape].verifier(e.ctx) || {};
      if (!r.ok) { e.erreur = r.erreur || ''; break; }
      e.etape++;
      if (e.etape >= e.exercice.etapes.length) e.fini = true;
    }
    return e;
  }

  // ------------------------------------------------------------ Suivi (journal du module)
  function appliquer(st, e) {
    var d = e.data || {}, r;
    if (e.type === 'APPRENTISSAGE_REUSSI' && d.id && !st.reussites[d.id]) st.reussites[d.id] = { id: d.id, evt: e.id, agent: e.by, nom: d.nom || '', formation: d.formation, niveau: String(d.niveau), version: +d.version || 1, le: d.le || e.at, service: d.service || '', verifie: null };
    if (e.type === 'APPRENTISSAGE_VERIFIE') { r = st.reussites[d.reussite]; if (r) r.verifie = { par: e.by, nom: d.nom || '', le: e.at }; }
  }
  function reduire(evts) { return N.reduire(evts, { cle: 'apprentissage', etat: function () { return { reussites: {} }; }, appliquer: appliquer }); }
  function active(config) { return V.actif(config, FONCTION); }
  /** Dernière réussite d'un agent pour un niveau. */
  function derniere(st, agent, idFormation, code) {
    return Object.keys((st && st.reussites) || {}).map(function (k) { return st.reussites[k]; })
      .filter(function (r) { return r.agent === agent && r.formation === idFormation && r.niveau === code; })
      .sort(function (a, b) { return b.version - a.version || String(b.le).localeCompare(String(a.le)); })[0] || null;
  }
  /**
   * Tableau du cadre pour des services : [{ agent, nom, niveaux: [{ code, etat: 'reussi' | 'refaire' | 'afaire' | 'sans',
   * reussite }] }] ; « sans » : aucun exercice de ce niveau n'est ouvert à ses rôles.
   */
  function tableau(st, f, config, comptes, services) {
    var connus = {}, sansCompte = {};
    (comptes || []).forEach(function (c) { connus[c.id] = true; });
    // Réussites d'un agent dont le compte n'existe plus : gardées au tableau, sous le nom inscrit avec elles
    Object.keys((st && st.reussites) || {}).forEach(function (k) { var r = st.reussites[k]; if (!connus[r.agent]) sansCompte[r.agent] = { id: r.agent, nom: r.nom || r.agent, roles: [], services: [r.service] }; });
    return (comptes || []).concat(Object.keys(sansCompte).map(function (k) { return sansCompte[k]; })).filter(function (c) { return c.actif !== false && c.id !== 'secours' && (c.services || []).some(function (s) { return services.indexOf(s) >= 0; }); })
      .map(function (c) {
        return { agent: c.id, nom: c.nom, roles: c.roles || [], niveaux: f.niveaux.map(function (n) {
          var r = derniere(st, c.id, f.id, n.code);
          return { code: n.code, reussite: r, etat: r ? (r.version === n.version ? 'reussi' : 'refaire') : exercices(f, n, config, c.roles).length ? 'afaire' : 'sans' };
        }) };
      })
      .filter(function (l) { return l.niveaux.some(function (n) { return n.etat !== 'sans'; }); })
      .sort(function (a, b) { return String(a.nom).localeCompare(String(b.nom), 'fr'); });
  }
  function cibles(st, e) {
    var d = e.data || {}, r = d.reussite && st && st.reussites ? st.reussites[d.reussite] : null, sv = d.service || (r && r.service);
    return sv ? [sv] : [];
  }
  /** Une réussite n'est inscrite que par l'agent lui-même ; elle est vérifiée par un autre, dans un service commun. */
  function controler(type, d, ctx) {
    var st = (ctx && ctx.etat) || { reussites: {} }, cfg = (ctx && ctx.config) || {}, moi = (ctx && ctx.compte) || {};
    if (!active(cfg)) throw new Error('Le suivi des formations par le cadre n’est pas activé dans cet établissement (Validations).');
    if (type === 'APPRENTISSAGE_REUSSI') {
      var f = formation(d.formation), n = niveau(f, d.niveau);
      if (!ID.test(d.id || '') || st.reussites[d.id]) throw new Error('Réussite déjà inscrite ou sans identifiant.');
      if (!n || +d.version !== n.version) throw new Error('Niveau de formation inconnu ou modifié depuis : refaites ce niveau.');
      if (d.service && (moi.services || []).indexOf(d.service) < 0) throw new Error('Choisissez un de vos services.');
      return;
    }
    var r = st.reussites[d.reussite];
    if (!r) throw new Error('Réussite introuvable.');
    if (r.verifie) throw new Error('Réussite déjà vérifiée.');
    if (r.agent === moi.id) throw new Error('Une réussite est vérifiée par une autre personne que l’agent.');
    if ((moi.roles || []).indexOf('ADMIN') < 0 && r.service && (moi.services || []).indexOf(r.service) < 0) throw new Error('Cet agent ne relève pas de vos services.');
  }

  // ------------------------------------------------------------ Droits et contrat
  var ACCES = [
    { code: 'apprentissage.suivre', libelle: 'Se former à Tessera, inscrire ses niveaux réussis au suivi', types: ['APPRENTISSAGE_REUSSI'] },
    { code: 'apprentissage.verifier', libelle: 'Voir et vérifier les niveaux réussis par les agents de ses services', types: ['APPRENTISSAGE_VERIFIE'] }
  ];
  var DROITS = {};
  M.ROLES_FOURNIS.filter(function (r) { return r !== 'INTERVENANT'; }).forEach(function (r) { DROITS[r] = ['APPRENTISSAGE_REUSSI']; });
  ['CADRE', 'CADRE_SUP'].forEach(function (r) { DROITS[r] = TYPES.slice(); });
  var D = Droits.creer({
    roles: M.ROLES, rolesDeService: M.ROLES_DE_SERVICE, droits: DROITS, acces: ACCES, typesAdmin: ['APPRENTISSAGE_VERIFIE'], rolesFournis: M.ROLES_FOURNIS,
    ongletsMasquables: [], rolesJournalComplet: ['CADRE'], module: 'apprentissage', rolesEncadrement: ['CADRE', 'CADRE_SUP'],
    lireAcces: function (r) { return r.accesModules ? r.accesModules.apprentissage : undefined; },
    appartenance: 'acces'
  });
  var contrat = {
    id: 'apprentissage',
    libelle: 'Se former',
    version: '0.1.0',
    dessin: ['M4 5h16v11H4z', 'M10 8.2l4.5 2.3-4.5 2.3z', 'M8 20h8', 'M12 16v4'], theme: 'equipe',
    groupes: [{ groupe: 'equipe', rang: 5 }],
    icone: 'SF',
    acces: ACCES,
    droits: D,
    conservation: { categorie: 'apprentissage', libelle: 'Niveaux réussis par les agents', parAnnee: true, objets: { APPRENTISSAGE_REUSSI: 'id', APPRENTISSAGE_VERIFIE: 'reussite' },
      duree: { libelle: 'Formation à Tessera (niveaux réussis par les agents)', depart: 'fin de l’année civile de la réussite', personnel: true } },
    saisies: { types: TYPES, champ: function () { return null; }, cibles: cibles, reduire: reduire, controler: controler, services: cibles,
      // Un agent ne lit pas les réussites de ses collègues au journal : seulement qui les vérifie
      journalRestreint: { APPRENTISSAGE_REUSSI: 'APPRENTISSAGE_VERIFIE', APPRENTISSAGE_VERIFIE: 'APPRENTISSAGE_VERIFIE' } },
    reglages: { defaut: {}, groupes: [], exclus: [] },
    vues: { onglets: [{ code: 'formation', libelle: 'Mes formations' }, { code: 'suivi', libelle: 'Suivi de l’équipe', droit: 'APPRENTISSAGE_VERIFIE', visible: active }] },
    avis: [{ code: FONCTION, libelle: 'Se former : suivi par le cadre des niveaux réussis par les agents', categorie: 'personnel', interlocuteurs: ['dpo', 'rh', 'representants'], masquerModule: false,
      description: 'Le cadre voit, pour les agents de ses services, les niveaux réussis, leur date et la version de la formation, et peut noter qu’il les a vérifiés. Ni la durée, ni les erreurs, ni les essais ne sont gardés. Désactivé : chaque agent se forme quand même, son avancement reste personnel ; les réussites déjà inscrites sont masquées mais conservées.',
      ou: 'Se former → Suivi de l’équipe ; Rôles et accès' }],
    migrations: [],
    fournitures: [],
    besoins: []
  };

  registre.declarer(contrat);
  return { contrat: contrat, droits: D, ACCES: ACCES, TYPES: TYPES, FONCTION: FONCTION, reduire: reduire, controler: controler, active: active,
    declarer: declarer, formations: function () { return formations.slice(); }, formation: formation, niveau: niveau, exercices: exercices,
    lire: lire, exerciceFait: exerciceFait, etatNiveau: etatNiveau, noter: noter, aInscrire: aInscrire, marquerInscrit: marquerInscrit,
    valeur: valeur, commencer: commencer, avancer: avancer, derniere: derniere, tableau: tableau };
});
