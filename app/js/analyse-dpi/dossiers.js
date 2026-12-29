// SPDX-License-Identifier: EUPL-1.2
/*
 * Essai de la lecture des allergies, antécédents, soins, surveillances et examens (0.189.0, demande du porteur du 29 décembre
 * 2026) : lit les documents de chaque patient et prépare un seul bilan, que l'on peut transmettre. Le bilan ne contient que des
 * nombres, des emplacements et des formes de phrases : aucun élément d'allergie ou d'antécédent n'y est écrit, même s'il est
 * fréquent ; un mot n'y figure que s'il appartient au vocabulaire fixe de l'outil, ou, pour une consigne de soin, s'il se trouve
 * en minuscules chez trois patients au moins.
 */
(function (root, fabrique) {
  if (typeof module === 'object' && module.exports) module.exports = fabrique(require('./antecedents-lecture.js'), require('./prescriptions-lecture.js'), require('./prescriptions.js'), require('./pdf-lecture.js'));
  else { root.SIC = root.SIC || {}; var A = root.SIC.analyseDpi = root.SIC.analyseDpi || {}; A.dossiers = fabrique(root.SIC.antecedentsDpi, root.SIC.prescriptionsDpi, A.prescriptions, A.pdf); }
})(typeof self !== 'undefined' ? self : this, function (N, R, B, P) {
  'use strict';
  var PAGES = 200, TAILLE_MAX = 25 * 1024 * 1024, FORMES_MAX = 60, COMMUN = 3;
  var NOMS = { prescriptions: 'Prescriptions et réalisations', allergies: 'Allergies et antécédents', obstetrique: 'Antécédents obstétricaux' };
  // Mots des colonnes et des intitulés de ces documents, en plus du vocabulaire de l'outil
  var MOTS = Object.create(null); 'allergie allergies antecedent antecedents aucun aucune inactif inactive actif active confirme confirmee probable suspecte suspectee certain certaine douteux douteuse null manifestation manifestations commentaire commentaires medical medicale medicaux chirurgical chirurgicale chirurgicaux familial familiale familiaux psychiatrique psychiatriques gynecologique gynecologiques obstetrical obstetricaux personnel personnels alimentaire alimentaires medicamenteuse medicamenteuses environnementale contact respiratoire libelle depuis classes atc composants composant classe severite criticite gravite reaction moderee severe legere non renseignee renseignees renseigne renseignes note notee declaree connue connues traitement'.split(' ').forEach(function (x) { MOTS[x] = 1; });

  function norme(s) { return String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); }
  function propre(t) { return String(t).replace(/\s+/g, ' ').trim(); }
  function mots(t) { return String(t).match(/[\p{L}\p{M}µ]+/gu) || []; }
  function sorte(chemin) { return R.estPrescriptions(chemin) ? 'prescriptions' : N.sorte(chemin); }
  /** Un dossier par patient et par séjour → [{ patient, sejour, docs: { sorte: { doc, erreur, lire } }, rappel }]. */
  async function lireTout(fichiers, options) {
    var o = options || {}, l = fichiers.filter(function (f) { return sorte(f.chemin); }), par = new Map(), n = 0;
    for (var f of l) {
      if (o.arret && o.arret()) break;
      var c = f.chemin.split('/'), i = c.length - 2; if (/^autres$/i.test(c[i])) i--;
      var sejour = /^\d{5,}$/.test(c[i] || '') ? c[i] : '', cle = c.slice(0, i + 1).join('/') || f.chemin, x = par.get(cle), s = sorte(f.chemin);
      if (!x) par.set(cle, x = { patient: (c[sejour ? i - 1 : i] || 'Document ' + (n + 1)).replace(/_(\d{3,})$/, '').replace(/_/g, ' '), docs: {}, rappel: null });
      var d = x.docs[s] = { doc: null, erreur: '', lire: f.lire };
      if (f.taille > TAILLE_MAX) d.erreur = 'trop volumineux';
      else try {
        var pdf = await P.lire(await f.lire(), { pages: PAGES });
        if (pdf.chiffre) d.erreur = 'protégé par mot de passe'; else if (!pdf.lues.some(function (y) { return y.lignes.length; })) d.erreur = 'sans texte lisible';
        else { d.doc = s === 'prescriptions' ? R.lireDocument(pdf) : N.lire(s, pdf); if (s === 'prescriptions') x.rappel = N.lireRappel(pdf); d.illisible = pdf.lues.some(function (y) { return y.illisible > 0.02; }); }
      } catch (e) { d.erreur = 'abîmé ou illisible'; }
      n++; if (o.avancer) await o.avancer(n, l.length);
    }
    return Array.from(par.values());
  }
  function examen(p) { return /^examen/.test(norme(p.categorie)) || /^\d+ examens?(?!\p{L})/iu.test(p.texte); }
  /** Soins et surveillances, puis examens d'un dossier (jamais les traitements). */
  function soins(x) { var d = x.docs.prescriptions; return d && d.doc ? d.doc.prescriptions.filter(function (p) { return !p.traitement && !examen(p); }) : []; }
  function examens(x) { var d = x.docs.prescriptions; return d && d.doc ? d.doc.prescriptions.filter(function (p) { return !p.traitement && examen(p); }) : []; }
  function elements(x, partie) { var d = x.docs.allergies; return d && d.doc ? d.doc[partie].elements : []; }
  /** Ce que dit une partie du document, en français ; jamais « aucune allergie » sans les mots du DPI. */
  function etat(x, partie) {
    var d = x.docs.allergies, p = d && d.doc && d.doc[partie], quoi = partie === 'allergies' ? 'allergie' : 'antécédent';
    if (!d) return 'Aucun document d’allergies et d’antécédents dans la sauvegarde : cela ne veut pas dire qu’il n’y en a pas.';
    if (d.erreur) return 'Document non lu : ' + d.erreur + '.';
    if (!p.trouvee) return 'Partie introuvable dans le document : ouvrez-le.';
    if (p.sens === 'contradiction') return 'Le DPI écrit « ' + p.dit + ' », mais des éléments sont lus : ouvrez le document.';
    if (p.dit) return 'Le DPI écrit : « ' + p.dit + ' »' + (p.sens === 'deux' ? '. Ces deux phrases ne disent pas la même chose : ouvrez le document.' : '');
    // Partie vide (« null ») : le rappel écrit en tête des prescriptions dit ce que le DPI en sait (0.192.0)
    var ra = !p.elements.length && (x.rappel || []).filter(function (c) { return /non renseign|^aucun|^pas d/.test(norme(c.intitule)) && norme(c.intitule).indexOf(quoi === 'allergie' ? 'allergi' : 'antecedent') >= 0; })[0];
    if (ra) return 'Rien n’est écrit dans cette partie du document. En tête des prescriptions, le DPI écrit : « ' + propre(ra.intitule + ' ' + ra.texte) + ' ».';
    return p.elements.length ? p.elements.length + ' ' + quoi + (p.elements.length > 1 ? 's' : '') + ' dans le DPI.' : 'Rien n’est écrit dans cette partie du document : cela ne veut pas dire qu’il n’y en a pas.';
  }
  /** Écarts avec le rappel en tête des prescriptions, montrés en rouge ; ils nomment des éléments : jamais dans le bilan. */
  function ecarts(x, partie) {
    var d = x.docs.allergies, e = d && d.doc && N.ecarts(elements(x, partie), x.rappel, partie === 'allergies' ? 'allergi' : 'antecedent'), r = []; if (!e) return r;
    if (e.reste.length) r.push('Écart à vérifier dans le document : en tête des prescriptions, le DPI écrit « ' + e.reste.join(' ; ') + ' », et tout n’est pas retrouvé ici.');
    if (e.dit) r.push('Écart à vérifier dans le document : en tête des prescriptions, le DPI écrit « ' + e.dit + ' ».');
    else if (e.absents.length) r.push('Non retrouvé en tête des prescriptions : ' + e.absents.join(' ; ') + '.');
    return r;
  }
  function alertes(x) {
    var r = [];
    Object.keys(NOMS).forEach(function (s) {
      var d = x.docs[s]; if (!d) return; if (d.erreur) { r.push(NOMS[s] + ' : document non lu, ' + d.erreur + '.'); return; }
      if (d.doc.tronque) r.push(NOMS[s] + ' : seules les ' + PAGES + ' premières pages sont lues.'); if (d.illisible) r.push(NOMS[s] + ' : certaines lettres sont illisibles.');
      if (s === 'prescriptions' && !d.doc.complet) r.push(NOMS[s] + ' : la fin du document n’a pas été trouvée, il manque peut-être des soins.');
      if (s === 'allergies' && d.doc.horsTexte.length) r.push(NOMS[s] + ' : des lignes n’ont pas trouvé leur place, elles sont montrées plus bas.');
    });
    return r;
  }
  /** Dernière réalisation validée d'un soin, ou null. */
  function derniere(p) { var l = p.faits.filter(function (f) { return f.valide; }); return l[l.length - 1] || null; }

  // ---- Bilan
  var VERDICTS = { juste: 'lecture juste', nom: 'erreur sur le nom', statut: 'erreur sur le statut ou la certitude', texte: 'erreur sur le commentaire ou la consigne', horaires: 'erreur sur les moments ou les dates', fait: 'erreur sur ce qui a été réalisé', melange: 'texte d’un autre élément mélangé', manque: 'un élément du DPI manque à côté', autre: 'autre erreur' };
  function connusDe(dossiers) {
    var m = new Map(), r = Object.create(null);
    dossiers.forEach(function (x, i) { soins(x).forEach(function (p) { mots(p.texte).forEach(function (w) { if (w !== w.toLowerCase()) return; if (!m.has(w)) m.set(w, new Set()); m.get(w).add(i); }); }); });
    m.forEach(function (s, w) { if (s.size >= COMMUN) r[w] = 1; }); return r;
  }
  /** Intitulé ou statut : mots de la liste ci-dessus lisibles, le reste masqué. */
  function court(t, noms) { return String(t).replace(/\d+(?:[.,\/]\d+)*/g, '9').replace(/[\p{L}\p{M}µ]+/gu, function (w) { var n = norme(w); return MOTS[n] && !noms[n] ? w.toLowerCase() : '\u0002'; }).replace(/[^\u0002\p{L}\p{N}\s,;:.()\/-]/gu, '·').replace(/\u0002(?:[\s'’.-]*\u0002)+/g, '\u0002').replace(/\u0002/g, '[texte]').replace(/\s+/g, ' ').trim().slice(0, 120); }
  function pluriel(n, s, p) { return n + ' ' + (n > 1 ? p || s + 's' : s); }
  function mm(x) { return String(Math.round(x)); }

  /** `verdicts` : Map(élément → clé de VERDICTS). */
  function bilan(dossiers, verdicts, version) {
    var L = [], C = connusDe(dossiers), T = {}; verdicts = verdicts || new Map(); function dire(t) { L.push(t || ''); }
    function compter(bloc, k, i) { var m = T[bloc] || (T[bloc] = new Map()), x = m.get(k); if (!x) m.set(k, x = { n: 0, chez: new Set() }); x.n++; x.chez.add(i); }
    function bloc(titre, cle, vide) { var m = T[cle]; if (!m) { if (vide) { dire(); dire(titre + ' : ' + vide); } return; } dire(); dire(titre); Array.from(m).sort(function (a, b) { return b[1].n - a[1].n || (a[0] < b[0] ? -1 : 1); }).slice(0, FORMES_MAX).forEach(function (e) { dire('  ' + e[0] + ' : ' + e[1].n + (e[1].chez.size > 1 ? ' (' + pluriel(e[1].chez.size, 'patient') + ')' : '')); }); if (m.size > FORMES_MAX) dire('  … et ' + (m.size - FORMES_MAX) + ' autres formes'); }
    dossiers.forEach(function (x, i) {
      var noms = Object.create(null); mots(x.patient).forEach(function (w) { if (w.length > 1) noms[norme(w)] = 1; });
      var pr = x.docs.prescriptions; if (pr && pr.doc) pr.doc.prescriptions.forEach(function (p) { p.evenements.forEach(function (e) { mots(e.par).forEach(function (w) { if (w.length > 1) noms[norme(w)] = 1; }); }); p.faits.forEach(function (r) { mots(r.par).forEach(function (w) { if (w.length > 1) noms[norme(w)] = 1; }); }); });
      Object.keys(NOMS).forEach(function (s) { var d = x.docs[s]; compter('docs', NOMS[s] + ' : ' + (!d ? 'absent' : d.erreur ? 'non lu, ' + d.erreur : 'lu'), i); });
      alertes(x).forEach(function (a) { compter('alertes', a, i); });
      function controle(e, quoi) { if (verdicts.has(e)) compter('controle', quoi + ', ' + VERDICTS[verdicts.get(e)], i); }

      // Allergies et antécédents
      var al = x.docs.allergies && x.docs.allergies.doc;
      if (al) {
        ['allergies', 'antecedents'].forEach(function (k) {
          var p = al[k], nom = k === 'allergies' ? 'allergies' : 'antécédents';
          var ec = N.ecarts(p.elements, x.rappel, k === 'allergies' ? 'allergi' : 'antecedent'); compter('ecarts', nom + ' : ' + (!ec ? 'pas de rappel à comparer' : [ec.reste.length ? 'rappel qui en dit plus' : '', ec.dit ? 'rappel qui dit « aucun » ou « non renseigné »' : ec.absents.length ? 'éléments absents du rappel' : ''].filter(Boolean).join(' + ') || 'aucun écart'), i);
          compter('parties', nom + ' : ' + (!p.trouvee ? 'partie introuvable' : p.sens === 'contradiction' ? 'phrase et éléments à la fois' : p.sens === 'deux' ? '« aucune » et « non renseignées » à la fois' : p.sens === 'aucun' ? 'le DPI dit qu’il n’y en a pas' : p.sens ? 'non renseignées ou inconnues' : p.elements.length ? 'avec des éléments' : p.nul ? 'partie vide (« null »)' : 'partie vide'), i);
          p.elements.forEach(function (e) {
            controle(e, k === 'allergies' ? 'allergie' : 'antécédent'); compter('elements', nom + ' : éléments', i); if (e.commentaire) compter('elements', nom + ' : avec un commentaire', i);
            compter('statuts', nom + ' : ' + ([e.statut, e.certitude].concat(e.autres).filter(Boolean).map(function (t) { return court(t, noms); }).join(' + ') || '(aucun)'), i);
            compter('familles', nom + ' : ' + (e.famille ? court(e.famille, noms) : '(aucune)'), i); e.raisons.forEach(function (z) { compter('raisons', nom + ' : ' + N.RAISONS[z], i); });
            var v = N.retrouve(e.titre, x.rappel); compter('rappel', nom + ' : ' + (v === null ? 'pas de rappel à comparer' : v ? 'même nom retrouvé' : N.partage(e.titre, x.rappel) ? 'une partie du nom retrouvée' : 'nom non retrouvé'), i);
          });
        });
        al.horsTexte.forEach(function (t) { compter('hors', court(t, noms), i); });
      }
      ['allergies', 'obstetrique'].forEach(function (s) {
        var d = x.docs[s] && x.docs[s].doc, avant = null; if (!d) return;
        if (s === 'obstetrique') compter('parties', 'antécédents obstétricaux : ' + (d.sens === 'aucun' ? 'le DPI dit qu’il n’y en a pas' : d.lignes.length ? 'avec des lignes' : d.sens || 'vide'), i);
        d.formes.forEach(function (f) {
          // Emplacement, interligne et nature ; le texte n'est lisible que pour un intitulé, une famille ou une phrase du DPI
          var lisible = /^(partie|famille|intitulé|rien|inconnue|recopiée)$/.test(f.nature), ecart = avant && avant.page === f.page ? ', ' + mm(f.y - avant.y) + ' mm dessous' : '';
          if (f.cases) compter('tableau', f.nature + ' : ' + f.cases.map(function (c) { return mm(c.x) + ' mm' + (c.gras ? ' gras' : '') + ' ' + court(c.t, noms); }).join(' | ').slice(0, 260), i);
          compter('mise' + s, f.nature + ' à ' + mm(f.x) + ' mm' + (f.gras ? ', gras' : '') + ecart + (lisible && f.t ? ' : ' + court(f.t, noms) : '') + (f.droite ? ' ; à droite : ' + court(f.droite, noms) : ''), i); avant = f;
        });
      });
      (x.rappel || []).forEach(function (c) { compter('intitules', court(c.intitule, noms) + (c.texte ? ', avec un texte' : ''), i); });

      // Soins, surveillances et examens
      soins(x).concat(examens(x)).forEach(function (p) {
        var ex = examen(p), quoi = ex ? 'examen' : 'soin ou surveillance', f = B.forme(p.texte, C, noms) || '(vide)'; controle(p, quoi);
        compter('soins', quoi + ' : ' + (p.niveau === 'non' ? 'non compris' : p.niveau === 'relire' ? 'compris, à relire' : 'compris'), i); compter('titres', B.forme(p.categorie, null, noms) || '(aucun)', i);
        p.raisons.forEach(function (z) { compter('raisonsSoins', R.RAISONS[z][1] + (ex ? ' (examens)' : ''), i); });
        if (ex) { compter('phrasesExamens', f, i); p.mentions.forEach(function (t) { compter('mentionsExamens', B.forme(t, null, noms), i); }); p.evenements.forEach(function (e) { compter('mentionsExamens', B.forme(e.quoi.toLowerCase(), null, noms) + ' (mention datée)', i); }); }
        else compter(p.posologie.relatifs.length ? 'relatifs' : p.niveau === 'non' ? 'phrasesNon' : 'phrases', f, i);
        if (p.niveau === 'non' || ex) compter(ex ? 'miseExamens' : 'miseSoins', p.lignes.slice(0, 6).map(function (l, k) { return (k ? '+' + (l.page === p.lignes[k - 1].page ? mm(l.y - p.lignes[k - 1].y) : 'page') + ' ' : '') + B.forme(l.t, C, noms); }).join(' | ').slice(0, 260), i);
        compter('titresSoins', (/\[/.test(p.titre) ? 'avec une liste entre crochets' + (/\[[^\]]*$/.test(p.titre) ? (p.raisons.indexOf('champs') >= 0 ? ', coupée, fin introuvable' : ', coupée') : '') : 'sans crochets') + (ex ? ' (examens)' : ''), i);
        compter('realises', quoi + ' : ' + (!p.faits.length ? 'aucune date prévue lue' : derniere(p) ? 'validé au moins une fois' : 'dates prévues, aucune validée'), i);
        p.faits.forEach(function (r) { compter('faits', r.doute ? 'à vérifier (cases entre deux dates)' : r.valide ? 'validée' : 'non validée', i); if (r.qte) compter('qte', B.forme(r.qte, null, noms), i); if (r.commentaire) compter('commentaires', B.forme(r.commentaire, null, noms), i); if (r.prevu) compter('prevus', B.forme(r.prevu, null, noms), i); });
      });
    });
    dire('Essai de la lecture des allergies, antécédents, soins et examens dans la sauvegarde du DPI' + (version ? ' (Tessera ' + version + ')' : ''));
    dire('Sans patient, professionnel, allergie, antécédent, date ni valeur : 9 remplace les nombres, [texte] les mots non reconnus.'); dire(); dire(pluriel(dossiers.length, 'dossier'));
    bloc('DOCUMENTS', 'docs'); bloc('À SIGNALER', 'alertes'); bloc('CONTRÔLÉ À L’ÉCRAN PAR LA PERSONNE', 'controle', 'aucune ligne');
    dire(); dire('=== ALLERGIES ET ANTÉCÉDENTS ==='); bloc('PARTIES', 'parties'); bloc('ÉLÉMENTS', 'elements'); bloc('STATUTS', 'statuts'); bloc('FAMILLES', 'familles'); bloc('RAISONS DE RELIRE', 'raisons'); bloc('NOM RETROUVÉ EN TÊTE DES PRESCRIPTIONS', 'rappel'); bloc('ÉCARTS AVEC LA TÊTE DES PRESCRIPTIONS, PAR PATIENT', 'ecarts'); bloc('INTITULÉS EN TÊTE DES PRESCRIPTIONS', 'intitules'); bloc('LIGNES SANS PLACE', 'hors'); bloc('TABLEAU DES ALLERGIES, CASE PAR CASE', 'tableau'); bloc('EMPLACEMENTS, ALLERGIES ET ANTÉCÉDENTS', 'miseallergies'); bloc('EMPLACEMENTS, ANTÉCÉDENTS OBSTÉTRICAUX', 'miseobstetrique');
    dire(); dire('=== SOINS, SURVEILLANCES ET EXAMENS ==='); bloc('LECTURE', 'soins'); bloc('TITRES DES TABLEAUX', 'titres'); bloc('RAISONS DE RELIRE', 'raisonsSoins'); bloc('NOMS', 'titresSoins'); bloc('PHRASES COMPTÉES DEPUIS LA PRESCRIPTION (H0)', 'relatifs'); bloc('PHRASES NON COMPRISES', 'phrasesNon'); bloc('EMPLACEMENTS DES SOINS NON COMPRIS', 'miseSoins'); bloc('PHRASES COMPRISES', 'phrases'); bloc('PHRASES DES EXAMENS', 'phrasesExamens'); bloc('MENTIONS DES EXAMENS', 'mentionsExamens'); bloc('EMPLACEMENTS DES EXAMENS', 'miseExamens');
    bloc('RÉALISATIONS, PAR SOIN', 'realises'); bloc('RÉALISATIONS, PAR DATE', 'faits'); bloc('DATES PRÉVUES', 'prevus'); bloc('COLONNE QUANTITÉ', 'qte'); bloc('COLONNE COMMENTAIRE', 'commentaires');
    return L.join('\n') + '\n';
  }
  return { lireTout: lireTout, alertes: alertes, ecarts: ecarts, etat: etat, elements: elements, soins: soins, examens: examens, derniere: derniere, bilan: bilan, NOMS: NOMS, VERDICTS: VERDICTS };
});
