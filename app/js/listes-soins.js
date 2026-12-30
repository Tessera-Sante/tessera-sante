// SPDX-License-Identifier: EUPL-1.2
/*
 * Listes du module Prescriptions et surveillance (0.132.0, décisions du porteur des 20 au 22 décembre 2026).
 *
 * Six listes séparées, chacune avec ses propres colonnes : traitements (médicaments du livret), dispositifs médicaux,
 * soins, surveillances, examens, protocoles. Les traitements et les dispositifs médicaux ne se mélangent jamais : un
 * fichier de l'une est refusé dans l'autre, et un même code ne peut pas figurer dans les deux.
 *
 * Portée : établissement (« * », administrateur) ou service (cadre de ce service). Un élément du service qui a le même
 * code remplace celui de l'établissement pour ce service ; un élément retiré n'est plus proposé, mais reste au journal
 * (les prescriptions déjà faites gardent leur propre copie du libellé). Import et export en tableur : l'aller-retour
 * redonne les mêmes éléments. Tessera ne fournit aucune liste de médicaments : l'établissement importe son livret.
 * Aucun contrôle de dose ni d'interaction.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./pancarte.js'));
  else (root.SIC = root.SIC || {}).listesSoins = factory(root.SIC.pancarte);
})(typeof self !== 'undefined' ? self : this, function (PA) {
  'use strict';

  /** Voies d'administration : code, libellé, famille (couleur de l'étiquette) et pictogramme. */
  var VOIES = [
    ['PO', 'Per os', 'orale'], ['SL', 'Sublinguale', 'orale'], ['BUC', 'Buccale', 'orale'], ['SNG', 'Sonde gastrique', 'orale'],
    ['IM', 'Intramusculaire', 'injectable'], ['IMLP', 'Intramusculaire, action prolongée', 'injectable'], ['SC', 'Sous-cutanée', 'injectable'], ['ID', 'Intradermique', 'injectable'],
    ['HDC', 'Hypodermoclyse', 'perfusion'], ['IV', 'Intraveineuse périphérique', 'perfusion'], ['IVC', 'Intraveineuse centrale', 'perfusion'], ['IO', 'Intra-osseuse', 'perfusion'], ['PD', 'Péridurale', 'perfusion'],
    ['TD', 'Transdermique', 'peau'], ['CUT', 'Cutanée', 'peau'],
    ['INH', 'Inhalée', 'respiratoire'], ['NEB', 'Nébulisation', 'respiratoire'], ['O2', 'Oxygène', 'respiratoire'], ['NAS', 'Nasale', 'respiratoire'],
    ['OPH', 'Ophtalmique', 'locale'], ['AUR', 'Auriculaire', 'locale'], ['REC', 'Rectale', 'locale'], ['VAG', 'Vaginale', 'locale']
  ].map(function (v) { return { code: v[0], libelle: v[1], famille: v[2] }; });
  var UNITES = ['mg', 'g', 'µg', 'UI', 'ml', 'cp', 'gélule', 'cuillère à café', 'cuillère à soupe', 'goutte', 'sachet', 'patch', 'gomme', 'pastille', 'pot', 'bouffée', 'ampoule', 'seringue préremplie', 'injection', 'unidose', 'suppositoire', 'l/min'];
  var QUI_SOIN = [{ code: 'med', libelle: 'Médecin seulement' }, { code: 'ide', libelle: 'Médecin ou IDE' }, { code: 'as', libelle: 'Médecin, IDE ou AS' }];
  var QUI_EXAMEN = [{ code: 'med', libelle: 'Médecin seulement' }, { code: 'proto', libelle: 'Médecin, ou IDE avec un protocole' }, { code: 'ide', libelle: 'Médecin ou IDE' }];
  var TYPES_EXAMEN = [{ code: 'biologie', libelle: 'Biologie' }, { code: 'imagerie', libelle: 'Imagerie' }, { code: 'autre', libelle: 'Autre examen' }];
  var TYPES_PROTOCOLE = [{ code: 'medical', libelle: 'Médical' }, { code: 'paramedical', libelle: 'Paramédical' }];

  /**
   * Colonnes : { cle, libelle (titre du tableur), type ('texte' par défaut, 'oui', 'choix', 'voies', 'mesures', 'lignes'), max,
   * requis, choix, defaut, alias (autres titres reconnus à l'import) }.
   */
  var CODE = { cle: 'code', libelle: 'Code', max: 40, requis: true, alias: ['reference', 'ref', 'identifiant', 'code produit', 'ucd', 'cip'] };
  // Mesures que le soin ou la surveillance remplit dans la pancarte (0.134.0)
  var MESURES = { cle: 'mesures', libelle: 'Mesures de la pancarte', type: 'mesures', alias: ['mesures', 'pancarte', 'parametres'] };
  var LISTES = [
    { code: 'traitements', libelle: 'Traitements (médicaments)', un: 'un traitement', nom: 'dci', aide: 'Médicaments du livret de l’établissement, sous leur dénomination commune (DCI). Les dispositifs médicaux ont leur propre liste.', colonnes: [CODE,
      { cle: 'dci', libelle: 'DCI', max: 160, requis: true, alias: ['medicament', 'denomination commune', 'denomination', 'libelle', 'nom'] },
      { cle: 'dosage', libelle: 'Dosage et forme', max: 160, alias: ['dosage', 'forme', 'presentation'] },
      { cle: 'voies', libelle: 'Voies', type: 'voies', alias: ['voie', 'voie d administration', 'voies d administration'] },
      { cle: 'quantite', libelle: 'Quantité proposée', max: 12, alias: ['quantite'] },
      { cle: 'unite', libelle: 'Unité', max: 30, alias: ['unite de prise'] },
      { cle: 'ide', libelle: 'Liste IDE', type: 'oui', alias: ['prescriptible ide', 'ide'] },
      { cle: 'entier', libelle: 'Ne pas écraser', type: 'oui', alias: ['ne pas ouvrir', 'ne pas ecraser ni ouvrir'] },
      { cle: 'stupefiant', libelle: 'Stupéfiant', type: 'oui', alias: ['stupefiants'] }] },
    { code: 'dm', libelle: 'Dispositifs médicaux', un: 'un dispositif médical', nom: 'libelle', aide: 'Compresses, pansements, fixations, cathéters… choisis à la prescription d’un soin. Séparés des traitements.', colonnes: [CODE,
      { cle: 'libelle', libelle: 'Dispositif médical', max: 200, requis: true, alias: ['dispositif', 'designation', 'libelle', 'nom'] },
      { cle: 'categorie', libelle: 'Catégorie', max: 80, alias: ['famille', 'type'] }] },
    { code: 'soins', libelle: 'Soins', un: 'un soin', nom: 'libelle', aide: 'Soins prescrits par le médecin ou relevant du rôle propre.', colonnes: [CODE,
      { cle: 'libelle', libelle: 'Soin', max: 200, requis: true, alias: ['libelle', 'nom', 'designation'] },
      { cle: 'qui', libelle: 'Qui peut le prescrire', type: 'choix', choix: QUI_SOIN, defaut: 'ide', alias: ['qui', 'prescripteur'] },
      { cle: 'dm', libelle: 'Dispositifs médicaux à choisir', type: 'oui', alias: ['dispositifs', 'dispositifs medicaux'] }, MESURES] },
    { code: 'surveillances', libelle: 'Surveillances', un: 'une surveillance', nom: 'libelle', aide: 'Mesures et surveillances répétées (paramètres vitaux, hydratation, transit…).', colonnes: [CODE,
      { cle: 'libelle', libelle: 'Surveillance', max: 200, requis: true, alias: ['libelle', 'nom', 'designation'] },
      { cle: 'qui', libelle: 'Qui peut la prescrire', type: 'choix', choix: QUI_SOIN, defaut: 'ide', alias: ['qui', 'prescripteur', 'qui peut le prescrire'] }, MESURES] },
    { code: 'examens', libelle: 'Examens', un: 'un examen', nom: 'libelle', aide: 'Analyses, imagerie et autres examens, avec les agents qui peuvent les demander.', colonnes: [CODE,
      { cle: 'libelle', libelle: 'Examen', max: 200, requis: true, alias: ['libelle', 'nom', 'analyse', 'designation'] },
      { cle: 'type', libelle: 'Type', type: 'choix', choix: TYPES_EXAMEN, defaut: 'autre', alias: ['categorie'] },
      { cle: 'lieu', libelle: 'Réalisé par', max: 120, alias: ['laboratoire', 'service'] },
      { cle: 'qui', libelle: 'Qui peut le demander', type: 'choix', choix: QUI_EXAMEN, defaut: 'med', alias: ['qui', 'prescripteur', 'qui peut le saisir'] }] },
    { code: 'protocoles', libelle: 'Protocoles', un: 'un protocole', nom: 'libelle', aide: 'Soins, surveillances et examens prescrits ensemble (« Appliquer un protocole… »). Un protocole sans contenu reste une référence, citée à la prescription.', colonnes: [CODE,
      { cle: 'libelle', libelle: 'Protocole', max: 200, requis: true, alias: ['libelle', 'nom', 'titre'] },
      { cle: 'type', libelle: 'Type', type: 'choix', choix: TYPES_PROTOCOLE, defaut: 'paramedical', alias: ['categorie'] },
      { cle: 'lignes', libelle: 'Contenu', type: 'lignes', alias: ['prescriptions', 'lignes', 'prescriptions du protocole'] }] }
  ];
  // Proposition de départ, sans marque ni médicament : l'administrateur l'ajoute s'il le souhaite, puis la modifie
  var DEPART = {
    soins: [['SOI-PAN', 'Pansement', 'ide', true], ['SOI-TOI', 'Aide à la toilette', 'as'], ['SOI-STI', 'Stimulation à la toilette', 'as'], ['SOI-ESC', 'Prévention des escarres, changement de position', 'as'], ['SOI-BOU', 'Soin de bouche', 'as'],
      ['SOI-ENT', 'Entretien infirmier', 'ide'], ['SOI-ACC', 'Accompagnement, présence soignante', 'as'], ['SOI-KTP', 'Pose d’un cathéter veineux périphérique', 'med', true], ['SOI-KTR', 'Retrait d’un cathéter veineux périphérique', 'ide', true], ['SOI-SOU', 'Sondage urinaire', 'med', true]]
      .map(function (x) { return { code: x[0], libelle: x[1], qui: x[2], dm: !!x[3] }; }),
    surveillances: [['SUR-PAR', 'Paramètres vitaux', 'as'], ['SUR-TEM', 'Température', 'as'], ['SUR-POU', 'Pouls', 'as'], ['SUR-SAT', 'Saturation en oxygène', 'as'], ['SUR-FR', 'Fréquence respiratoire', 'ide'], ['SUR-GLY', 'Glycémie capillaire', 'ide'],
      ['SUR-POI', 'Poids', 'as'], ['SUR-HYD', 'Hydratation', 'as'], ['SUR-ALI', 'Alimentation', 'as'], ['SUR-TRA', 'Transit', 'as'], ['SUR-DIU', 'Diurèse', 'as'], ['SUR-SOM', 'Sommeil', 'as'], ['SUR-DOU', 'Douleur', 'ide'], ['SUR-CON', 'État de conscience', 'ide'],
      ['SUR-PON', 'Point de ponction', 'ide'], ['SUR-RAP', 'Surveillance rapprochée', 'ide'], ['SUR-SUI', 'Risque suicidaire', 'med'], ['SUR-SEV', 'Sevrage alcoolique', 'ide']]
      .map(function (x) { return { code: x[0], libelle: x[1], qui: x[2], mesures: PA.LIENS[x[0]] || [] }; }),
    examens: [['EXA-NFS', 'Numération formule sanguine', 'biologie'], ['EXA-ION', 'Ionogramme sanguin', 'biologie'], ['EXA-GLY', 'Glycémie veineuse', 'biologie'], ['EXA-LIT', 'Lithiémie', 'biologie'], ['EXA-ECG', 'Électrocardiogramme', 'autre'],
      ['EXA-EEG', 'Électroencéphalogramme', 'autre'], ['EXA-RXT', 'Radiographie du thorax', 'imagerie'], ['EXA-ECH', 'Échographie abdominale', 'imagerie']]
      .map(function (x) { return { code: x[0], libelle: x[1], type: x[2], lieu: '', qui: 'med' }; })
  };
  var MAX_IMPORT = 8000;

  function liste(code) { return LISTES.filter(function (l) { return l.code === code; })[0] || null; }
  function voie(code) { return VOIES.filter(function (v) { return v.code === code; })[0] || null; }
  function texte(v, n) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, n || 200); }
  /** Texte comparable : sans accents, en minuscules, ponctuation remplacée par une espace. */
  function plat(v) { return String(v == null ? '' : v).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); }
  function cleCode(c) { return texte(c, 40).toUpperCase(); }
  function oui(v) { return v === true || ['oui', 'o', 'x', 'vrai', 'true', '1', 'yes'].indexOf(plat(v)) >= 0; }

  /** Voies lues dans un texte (« PO, IM » ou « Per os ; Intramusculaire ») : { codes, inconnues }. */
  function lireVoies(v) {
    var codes = [], inconnues = [];
    (Array.isArray(v) ? v : String(v == null ? '' : v).split(/[;,/|+\n]/)).forEach(function (x) {
      var p = plat(x); if (!p) return;
      var t = VOIES.filter(function (y) { return plat(y.code) === p || plat(y.libelle) === p; })[0]
        || VOIES.filter(function (y) { return { orale: 'PO', sublingual: 'SL', iv: 'IV', intraveineuse: 'IV', intraveineux: 'IV', 'sous cutane': 'SC', 'voie orale': 'PO', patch: 'TD', auriculaire: 'AUR' }[p] === y.code; })[0];
      if (!t) inconnues.push(texte(x, 40)); else if (codes.indexOf(t.code) < 0) codes.push(t.code);
    });
    return { codes: codes, inconnues: inconnues };
  }
  // ------------------------------------------------------------ Contenu d'un protocole (0.193.0)
  var LIGNES_LISTES = [{ code: 'soins', libelle: 'soin' }, { code: 'surveillances', libelle: 'surveillance' }, { code: 'examens', libelle: 'examen' }], MAX_LIGNES = 80;
  function entier(v, max) { v = String(v == null ? '' : v).trim(); return /^\d{1,3}$/.test(v) && +v >= 1 && +v <= max ? +v : 0; }
  /** Heures écrites « 8h, 14 h 30, 20:00 » : { heures (« 08:00 », dans l'ordre), inconnues }. */
  function lireHeures(v) {
    var h = {}, inconnues = [];
    (Array.isArray(v) ? v : String(v == null ? '' : v).split(/[,;+]|\bet\b/)).forEach(function (x) {
      x = String(x).trim(); if (!x) return;
      var m = /^(\d{1,2})\s*(?:h|:)\s*(\d{2})?$/i.exec(x);
      if (m && +m[1] < 24 && +(m[2] || 0) < 60) h[m[1].padStart(2, '0') + ':' + (m[2] || '00')] = 1; else inconnues.push(texte(x, 20));
    });
    return { heures: Object.keys(h).sort(), inconnues: inconnues };
  }
  /** Rythme écrit : « une fois », « chaque jour [à …] », « tous les 7 jours [à …] », « toutes les 4 h » ; null s'il n'est pas compris. */
  function lireRythmeEcrit(t) {
    var p = texte(t, 200), m = /^(.*?)\s+à\s+(.+)$/i.exec(p), hs = m ? lireHeures(m[2]) : { heures: [], inconnues: [] }, base = plat(m ? m[1] : p), n;
    if (hs.inconnues.length) return null;
    if (/^(une( seule)? fois|1 fois)$/.test(base)) return m ? null : { type: 'une' };
    if (/^(chaque jour|tous les jours|par jour)$/.test(base)) return { type: 'heures', heures: hs.heures };
    if ((n = /^tous les (\d+) jours$/.exec(base)) && entier(n[1], 366)) return { type: 'jours', intervalle: +n[1], heures: hs.heures };
    if (!m && (n = /^toutes les (\d+) ?h(eures?)?$/.exec(base)) && entier(n[1], 72)) return { type: 'toutes', intervalle: +n[1] };
    return null;
  }
  function rythmeEcrit(r) {
    var a = r.heures && r.heures.length ? ' à ' + r.heures.join(', ') : '';
    return r.type === 'une' ? 'une fois' : r.type === 'toutes' ? 'toutes les ' + r.intervalle + ' h' : (r.type === 'jours' ? 'tous les ' + r.intervalle + ' jours' : 'chaque jour') + a;
  }
  /**
   * Contenu d'un protocole : [{ liste, element (code), rythme, jours (durée, 0 : sans fin), facultatif, condition, consigne }].
   * Au tableur, une ligne de la cellule par prescription, morceaux séparés par « | » :
   * « surveillance SUR-POI | tous les 7 jours à 08:00 | pendant 30 jours | facultatif | si : … | consigne : … ».
   * Sans heure écrite, l'heure est celle du début choisi à l'application. Rend { lignes, erreurs }.
   */
  function lireLignes(v) {
    var lignes = [], erreurs = [], brutes = Array.isArray(v) ? v : String(v == null ? '' : v).split(/\r?\n/).filter(function (x) { return x.trim(); });
    if (brutes.length > MAX_LIGNES) { erreurs.push('protocole trop long : ' + MAX_LIGNES + ' prescriptions au plus'); brutes = brutes.slice(0, MAX_LIGNES); }
    brutes.forEach(function (b, i) {
      var x = null, faute = '';
      if (typeof b === 'string') {
        var m = b.split('|').map(function (y) { return y.trim(); }), t = /^(soin|surveillance|examen)\s+(.+)$/i.exec(m[0]), r = lireRythmeEcrit(m[1]);
        if (!t) faute = 'commencez par « soin », « surveillance » ou « examen », puis le code';
        else if (!r) faute = 'rythme non compris (' + texte(m[1], 40) + ')';
        else {
          x = { liste: t[1].toLowerCase() + 's', element: t[2], rythme: r };
          m.slice(2).forEach(function (y) {
            var d;
            if (!y) return;
            if ((d = /^pendant (\d+) jours?$/i.exec(y))) x.jours = d[1];
            else if (/^facultati(f|ve)$/i.test(y)) x.facultatif = true;
            else if ((d = /^si\s*:\s*(.+)$/i.exec(y))) x.condition = d[1];
            else if ((d = /^consigne\s*:\s*(.+)$/i.exec(y))) x.consigne = d[1];
            else faute = '« ' + texte(y, 40) + ' » non compris';
          });
        }
      } else x = b && typeof b === 'object' ? b : null;
      if (!faute && x) {
        var ry = x.rythme && typeof x.rythme === 'object' ? x.rythme : {}, q = { type: ry.type }, h = lireHeures(ry.heures || []);
        if (!LIGNES_LISTES.some(function (y) { return y.code === x.liste; }) || !cleCode(x.element)) faute = 'soin, surveillance ou examen à choisir';
        else if (['une', 'heures', 'jours', 'toutes'].indexOf(ry.type) < 0) faute = 'rythme à choisir';
        else if ((ry.type === 'jours' || ry.type === 'toutes') && !(q.intervalle = entier(ry.intervalle, ry.type === 'jours' ? 366 : 72))) faute = ry.type === 'jours' ? 'nombre de jours, de 1 à 366' : 'nombre d’heures, de 1 à 72';
        else if (h.inconnues.length) faute = 'heure non comprise (' + h.inconnues.join(', ') + ')';
        else if (x.jours && !entier(x.jours, 366)) faute = 'durée : de 1 à 366 jours';
        else if (ry.type === 'toutes' && texte(x.condition)) faute = '« toutes les X heures » n’accepte pas de condition';
        if (!faute) {
          if (ry.type === 'heures' || ry.type === 'jours') q.heures = h.heures;
          // « | » sépare les morceaux au tableur : jamais gardé dans un texte
          var net = function (z, n) { return texte(String(z == null ? '' : z).replace(/\|/g, '/'), n); };
          lignes.push({ liste: x.liste, element: cleCode(net(x.element, 40)), rythme: q, jours: entier(x.jours, 366), facultatif: oui(x.facultatif), condition: net(x.condition, 300), consigne: net(x.consigne, 500) });
        }
      } else if (!faute) faute = 'non comprise';
      if (faute) erreurs.push('prescription ' + (i + 1) + ' : ' + faute);
    });
    return { lignes: lignes, erreurs: erreurs };
  }
  function ligneEcrite(x) {
    return [LIGNES_LISTES.filter(function (y) { return y.code === x.liste; })[0].libelle + ' ' + x.element, rythmeEcrit(x.rythme), x.jours ? 'pendant ' + x.jours + (x.jours > 1 ? ' jours' : ' jour') : '', x.facultatif ? 'facultatif' : '', x.condition ? 'si : ' + x.condition : '', x.consigne ? 'consigne : ' + x.consigne : ''].filter(Boolean).join(' | ');
  }

  /** Élément validé : { element, erreurs }. Les colonnes inconnues sont écartées. */
  function lireElement(codeListe, brut) {
    var l = liste(codeListe), e = {}, erreurs = [];
    if (!l) return { element: null, erreurs: ['liste inconnue'] };
    l.colonnes.forEach(function (c) {
      var v = (brut || {})[c.cle];
      if (c.type === 'oui') { if (oui(v)) e[c.cle] = true; return; }
      if (c.type === 'voies') { var r = lireVoies(v); e[c.cle] = r.codes; if (r.inconnues.length) erreurs.push('voie inconnue : ' + r.inconnues.join(', ')); return; }
      if (c.type === 'mesures') { var w = PA.lireCodes(v); e[c.cle] = w.codes; if (w.inconnues.length) erreurs.push('mesure inconnue : ' + w.inconnues.join(', ')); return; }
      if (c.type === 'lignes') { var g = lireLignes(v); e[c.cle] = g.lignes; erreurs.push.apply(erreurs, g.erreurs); return; }
      if (c.type === 'choix') {
        var p = plat(v), t = c.choix.filter(function (x) { return p && (plat(x.code) === p || plat(x.libelle) === p); })[0];
        if (p && !t) erreurs.push('« ' + c.libelle + ' » : valeur inconnue (' + texte(v, 40) + ')');
        e[c.cle] = t ? t.code : c.defaut; return;
      }
      e[c.cle] = c.cle === 'code' ? cleCode(v) : texte(v, c.max);
      if (c.requis && !e[c.cle]) erreurs.push('« ' + c.libelle + ' » manquant');
    });
    return { element: e, erreurs: erreurs };
  }

  // ------------------------------------------------------------ État (journal du module)
  function etatInitial() { return {}; }
  /** Applique une saisie PRESCRIPTIONS_LISTE à l'état { <liste>: { '*' | <service>: { <code>: élément } } }. */
  function appliquer(listes, d, at, by) {
    if (!liste(d.liste) || !d.service) return;
    var parPortee = listes[d.liste] || (listes[d.liste] = {}), el = parPortee[d.service] || (parPortee[d.service] = {});
    if (d.mode === 'retrait') { (d.codes || []).forEach(function (c) { c = cleCode(c); if (c) el[c] = Object.assign({}, el[c] || { code: c }, { retire: true, le: at, par: by }); }); return; }
    var vus = {};
    (Array.isArray(d.elements) ? d.elements : []).slice(0, MAX_IMPORT).forEach(function (x) {
      var r = lireElement(d.liste, x);
      if (!r.element || !r.element.code || !r.element[liste(d.liste).nom]) return;
      vus[r.element.code] = 1; el[r.element.code] = Object.assign(r.element, { le: at, par: by });
    });
    if (d.mode === 'remplacer') Object.keys(el).forEach(function (c) { if (!vus[c] && !el[c].retire) el[c] = Object.assign({}, el[c], { retire: true, le: at, par: by }); });
  }
  /**
   * Éléments proposés pour un service (établissement, puis service) : [élément + portee], triés par nom. `service` « * » :
   * établissement seul. Un élément du service remplace celui de l'établissement ; retiré dans le service, il y est masqué.
   */
  function elements(listes, codeListe, service) {
    var l = liste(codeListe), p = (listes || {})[codeListe] || {}, res = {};
    if (!l) return [];
    function poser(portee) { var x = p[portee] || {}; Object.keys(x).forEach(function (c) { if (x[c].retire) delete res[c]; else res[c] = Object.assign({}, x[c], { portee: portee }); }); }
    poser('*');
    if (service && service !== '*') poser(service);
    return Object.keys(res).map(function (c) { return res[c]; }).sort(function (a, b) { return String(a[l.nom]).localeCompare(String(b[l.nom]), 'fr') || String(a.dosage || '').localeCompare(String(b.dosage || ''), 'fr', { numeric: true }); });
  }
  function trouver(listes, codeListe, service, code) { code = cleCode(code); return elements(listes, codeListe, service).filter(function (x) { return x.code === code; })[0] || null; }
  /** Liste séparée : un traitement ne porte jamais le code d'un dispositif médical, et inversement. */
  function listeOpposee(codeListe) { return { traitements: 'dm', dm: 'traitements' }[codeListe] || null; }
  function codesPris(listes, codeListe) {
    var o = listeOpposee(codeListe), res = {}, p = (o && (listes || {})[o]) || {};
    Object.keys(p).forEach(function (s) { Object.keys(p[s]).forEach(function (c) { if (!p[s][c].retire) res[c] = 1; }); });
    return res;
  }
  /** Recherche par mots, au début des mots d'abord. */
  function chercher(els, codeListe, saisie, max) {
    var nom = liste(codeListe).nom, mots = plat(saisie).split(' ').filter(Boolean);
    if (!mots.length) return els.slice(0, max || 20);
    return els.map(function (e) {
      var t = plat([e[nom], e.dosage || '', e.code, e.categorie || ''].join(' ')), n = plat(e[nom]);
      if (!mots.every(function (m) { return t.indexOf(m) >= 0; })) return null;
      return { e: e, r: n.indexOf(mots[0]) === 0 ? 0 : (' ' + n).indexOf(' ' + mots[0]) >= 0 ? 1 : 2 };
    }).filter(Boolean).sort(function (a, b) { return a.r - b.r; }).slice(0, max || 20).map(function (x) { return x.e; });
  }
  /** Contrôle d'une saisie de liste ; lève une erreur lisible. */
  function controler(listes, d) {
    var l = liste(d.liste);
    if (!l) throw new Error('Liste inconnue.');
    if (['ajouter', 'remplacer', 'retrait'].indexOf(d.mode) < 0) throw new Error('Modification de liste inconnue.');
    if (d.mode === 'retrait') { if (!Array.isArray(d.codes) || !d.codes.length) throw new Error('Choisissez l’élément à retirer.'); return; }
    if (!Array.isArray(d.elements) || !d.elements.length) throw new Error('Aucun élément à enregistrer.');
    if (d.elements.length > MAX_IMPORT) throw new Error('Liste trop longue : ' + MAX_IMPORT + ' éléments au plus.');
    var pris = codesPris(listes, d.liste), vus = {};
    d.elements.forEach(function (x) {
      var r = lireElement(d.liste, x), c = r.element.code;
      if (r.erreurs.length) throw new Error((c ? c + ' : ' : '') + r.erreurs.join(' ; ') + '.');
      if (vus[c]) throw new Error('Code en double : ' + c + '.');
      if (pris[c]) throw new Error('Le code ' + c + ' est déjà dans la liste « ' + liste(listeOpposee(d.liste)).libelle + ' » : traitements et dispositifs médicaux restent séparés.');
      vus[c] = 1;
    });
  }

  // ------------------------------------------------------------ Tableur : export et import
  function valeurTableur(c, v) {
    if (c.type === 'oui') return v ? 'oui' : 'non';
    if (c.type === 'voies') return (v || []).join(', ');
    if (c.type === 'mesures') return (v || []).map(function (x) { return PA.mesure(x) ? PA.mesure(x).libelle.replace(/ \(.*/, '') : ''; }).filter(Boolean).join(', ');
    if (c.type === 'lignes') return (v || []).map(ligneEcrite).join('\n');
    if (c.type === 'choix') { var t = c.choix.filter(function (x) { return x.code === v; })[0]; return t ? t.libelle : ''; }
    return v == null ? '' : String(v);
  }
  /** Lignes du tableur (titres, puis éléments) : la même forme est relue par l'import. */
  function versLignes(codeListe, els) { var l = liste(codeListe); return [l.colonnes.map(function (c) { return c.libelle; })].concat(els.map(function (e) { return l.colonnes.map(function (c) { return valeurTableur(c, e[c.cle]); }); })); }
  /** Colonnes reconnues d'après les titres : { cle: index }. Le titre exact l'emporte sur les autres titres reconnus. */
  function reconnaitre(codeListe, titres) {
    var l = liste(codeListe), t = (titres || []).map(plat), res = {}, pris = {};
    [function (c) { return [plat(c.libelle)]; }, function (c) { return c.alias || []; }].forEach(function (noms) {
      l.colonnes.forEach(function (c) {
        if (res[c.cle] !== undefined) return;
        noms(c).some(function (n) { var i = t.indexOf(n); if (i < 0 || pris[i]) return false; res[c.cle] = i; pris[i] = 1; return true; });
      });
    });
    return res;
  }
  /** Fichier d'une autre liste : la liste à laquelle ses titres correspondent, ou null (traitements et dispositifs surtout). */
  function autreListe(codeListe, titres) {
    var t = (titres || []).map(plat), a = function (re) { return t.some(function (x) { return re.test(x); }); };
    var dm = a(/^dispositifs?( medica(l|ux))?$/) || a(/^(code )?lpp$/), trt = a(/^dci$/) || a(/^voies?( d administration)?$/);
    if (codeListe !== 'dm' && dm && !trt) return 'dm';
    if (codeListe !== 'traitements' && trt && !dm) return 'traitements';
    return null;
  }
  /** Première ligne qui ressemble à des titres (deux cellules remplies au moins), parmi les dix premières ; 0 sinon. */
  function ligneTitres(lignes, codeListe) {
    var mieux = 0, n = 0;
    (lignes || []).slice(0, 10).forEach(function (l, i) { var k = Object.keys(reconnaitre(codeListe, l)).length; if (k > n) { n = k; mieux = i; } });
    return mieux;
  }
  /**
   * Lecture d'un tableau : `colonnes` { cle: index }. Renvoie { elements, rejets: [{ ligne, raison }], nouveaux, modifies,
   * absents } ; `actuels` : éléments de la même portée ; `pris` : codes de la liste opposée.
   */
  function lireTableau(codeListe, lignes, titres, colonnes, actuels, pris) {
    var l = liste(codeListe), res = { elements: [], rejets: [], nouveaux: 0, modifies: 0, inchanges: 0, absents: [] }, vus = {}, par = {};
    (actuels || []).forEach(function (e) { par[e.code] = e; });
    (lignes || []).slice(titres + 1).forEach(function (x, i) {
      if (!x || !x.some(function (c) { return texte(c); })) return;
      var brut = {}, no = titres + i + 2;
      l.colonnes.forEach(function (c) {
        // Apostrophe posée à l'export devant un texte qui serait lu comme une formule (csv.js) : retirée au retour
        if (colonnes[c.cle] !== undefined) { var v = x[colonnes[c.cle]]; brut[c.cle] = typeof v === 'string' ? v.replace(/^'(?=[=+\-@])/, '') : v; }
      });
      var r = lireElement(codeListe, brut), c = r.element.code;
      if (!r.erreurs.length && vus[c]) r.erreurs.push('code en double (' + c + ')');
      if (!r.erreurs.length && pris && pris[c]) r.erreurs.push('code ' + c + ' déjà dans la liste « ' + liste(listeOpposee(codeListe)).libelle + ' »');
      if (!r.erreurs.length && res.elements.length >= MAX_IMPORT) r.erreurs.push('au-delà de ' + MAX_IMPORT + ' éléments');
      if (r.erreurs.length) { res.rejets.push({ ligne: no, raison: r.erreurs.join(' ; ') }); return; }
      vus[c] = 1; res.elements.push(r.element);
      if (!par[c]) res.nouveaux++;
      else if (JSON.stringify(versLignes(codeListe, [par[c]])[1]) === JSON.stringify(versLignes(codeListe, [r.element])[1])) res.inchanges++;
      else res.modifies++;
    });
    res.absents = Object.keys(par).filter(function (c) { return !vus[c]; });
    return res;
  }

  // ------------------------------------------------------------ Kit : plusieurs listes en une fois (0.195.0)
  /** Liste désignée par le nom d'une feuille (« Soins », « 2 - Soins », « Traitements »), ou null. */
  function listeDeFeuille(nom) {
    var p = plat(nom).replace(/[^a-z ]+/g, ' ').replace(/\s+/g, ' ').trim();
    if (p === 'medicaments') return 'traitements';
    var l = LISTES.filter(function (x) { return p === x.code || p === plat(x.libelle).replace(/[^a-z ]+/g, ' ').replace(/\s+/g, ' ').trim(); })[0];
    return l ? l.code : null;
  }
  /**
   * Kit : `feuilles` [{ fichier, nom, lignes }] ; une feuille par liste, reconnue à son nom. Rend { parties (ordre d'enregistrement :
   * les protocoles en dernier, ils citent les autres), ignorees, erreurs }. Une partie : { liste, fichier, nom, res (lireTableau),
   * inconnus (codes cités par un protocole et absents des listes) }.
   */
  function lireKit(feuilles, listes, portee) {
    var r = { parties: [], ignorees: [], erreurs: [] }, vues = {};
    (feuilles || []).forEach(function (f) {
      var code = listeDeFeuille(f.nom);
      if (!code) { r.ignorees.push(f.nom); return; }
      var l = liste(code), lignes = f.lignes || [];
      if (vues[code]) { r.erreurs.push('Deux feuilles pour la liste « ' + l.libelle + ' » : gardez-en une seule.'); return; }
      vues[code] = 1;
      if (!lignes.length) { r.ignorees.push(f.nom + ' (vide)'); return; }
      var t = ligneTitres(lignes, code), col = reconnaitre(code, lignes[t]), manque = l.colonnes.filter(function (c) { return c.requis && col[c.cle] === undefined; });
      if (manque.length) { r.erreurs.push('Feuille « ' + f.nom + ' » : colonne ' + manque.map(function (c) { return '« ' + c.libelle + ' »'; }).join(' et ') + ' introuvable.'); return; }
      var actuels = elements(listes, code, portee).filter(function (e) { return e.portee === portee; });
      r.parties.push({ liste: code, fichier: f.fichier || '', nom: f.nom, res: lireTableau(code, lignes, t, col, actuels, codesPris(listes, code)), inconnus: [] });
    });
    var lus = {};
    r.parties.forEach(function (p) { lus[p.liste] = {}; p.res.elements.forEach(function (e) { lus[p.liste][e.code] = 1; }); });
    if (lus.traitements && lus.dm && Object.keys(lus.traitements).some(function (c) { return lus.dm[c]; })) r.erreurs.push('Un même code est utilisé dans les traitements et dans les dispositifs médicaux.');
    r.parties.forEach(function (p) {
      if (p.liste !== 'protocoles') return;
      var connus = {}, vu = {};
      LIGNES_LISTES.forEach(function (x) { connus[x.code] = Object.assign({}, lus[x.code]); elements(listes, x.code, portee).forEach(function (e) { connus[x.code][e.code] = 1; }); });
      p.res.elements.forEach(function (e) { (e.lignes || []).forEach(function (x) { if (!connus[x.liste][x.element] && !vu[x.element]) { vu[x.element] = 1; p.inconnus.push(x.element); } }); });
    });
    var ordre = LISTES.map(function (x) { return x.code; });
    r.parties.sort(function (a, b) { return ordre.indexOf(a.liste) - ordre.indexOf(b.liste); });
    return r;
  }

  return { LISTES: LISTES, VOIES: VOIES, UNITES: UNITES, DEPART: DEPART, MAX_IMPORT: MAX_IMPORT, liste: liste, voie: voie, plat: plat, cleCode: cleCode, lireVoies: lireVoies, LIGNES_LISTES: LIGNES_LISTES, lireHeures: lireHeures, lireLignes: lireLignes, rythmeEcrit: rythmeEcrit, lireElement: lireElement, etatInitial: etatInitial,
    appliquer: appliquer, elements: elements, trouver: trouver, codesPris: codesPris, chercher: chercher, controler: controler, versLignes: versLignes, valeurTableur: valeurTableur, reconnaitre: reconnaitre, autreListe: autreListe,
    ligneTitres: ligneTitres, lireTableau: lireTableau, listeDeFeuille: listeDeFeuille, lireKit: lireKit };
});
