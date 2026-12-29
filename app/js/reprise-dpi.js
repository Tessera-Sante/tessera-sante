// SPDX-License-Identifier: EUPL-1.2
/*
 * Reprise des prescriptions de la sauvegarde du DPI (0.187.0, décisions du porteur des 28 et 29 décembre 2026) : une prescription lue par
 * analyse-dpi/prescriptions-lecture.js devient une ligne proposée à l'IDE, qui la compare au PDF ; le médecin la signe ensuite.
 * Logique seule, sans interface. Règles :
 *   - ce que Tessera ne sait pas écrire (jours de la semaine, quantité variable, mélange…) reste vide et signalé, jamais arrondi ni deviné ;
 *   - la ligne garde le texte du DPI mot pour mot et ce qui en a été compris (`lu`) : tout écart se voit, et retient la prise jusqu'à la signature ;
 *   - si la phrase n'est comprise qu'en partie, `lu` est nul : le médecin signe avant toute prise ;
 *   - la ligne commence au moment de la reprise ; les prises validées dans le tableau du DPI suivent la ligne (0.190.0), montrées comme telles au
 *     plan, sans être une validation de Tessera ; une prise non validée avant la sauvegarde n'est pas dite en retard ;
 *   - soins, surveillances et examens (0.188.0) : mêmes règles ; une fréquence sans heure reçoit des heures proposées, un soin prévu une seule fois
 *     avant la sauvegarde est mis à part (`ponctuel`), car il a pu être fait ; un examen est recopié, jamais interprété ;
 *   - une nouvelle sauvegarde n'arrête, ne remplace et ne modifie jamais rien d'elle-même.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./posologie.js'), require('./listes-soins.js'), require('./analyse-dpi/prescriptions-lecture.js'));
  else (root.SIC = root.SIC || {}).repriseDpi = factory(root.SIC.posologie, root.SIC.listesSoins, root.SIC.prescriptionsDpi);
})(typeof self !== 'undefined' ? self : this, function (PO, L, R) {
  'use strict';
  var JOUR = 864e5;
  // Heure du service proposée pour un moment écrit dans le DPI ; « nuit » n'en a pas : l'IDE la choisit
  var HEURES = { matin: '08:00', 'matinée': '08:00', 'réveil': '08:00', midi: '12:00', 'goûter': '16:00', soir: '18:00', coucher: '22:00' };
  var FIN_MOMENT = { matin: '11:59', 'matinée': '11:59', 'réveil': '11:59', midi: '14:59', 'goûter': '17:59', soir: '21:59', coucher: '23:59', nuit: '23:59' };
  var UNITES = { cpr: 'cp', dispositif: 'patch' };
  var VOIES = { cutanee: 'CUT', pulmonaire: 'INH', inhalation: 'INH', oculaire: 'OPH', nebulisation: 'NEB', 'sous cutanee': 'SC', 'intra musculaire': 'IM', percutanee: 'TD', 'sonde naso gastrique': 'SNG', 'chaque oeil': 'OPH', 'oeil droit': 'OPH', 'oeil gauche': 'OPH', 'chaque narine': 'NAS', 'chaque oreille': 'AUR', 'oreille droite': 'AUR', 'oreille gauche': 'AUR' };
  /** Voie qui dit aussi où (« chaque œil ») : le lieu reste dans la consigne. */
  function lieu(v) { return /(?:oeil|œil|narine|oreille)/i.test(v || '') ? v : ''; }
  /** Ce qui empêche de tenir la phrase pour comprise en entier : le médecin signe avant toute prise. */
  var DOUTE = ['condition', 'relatif', 'consigne', 'examen', 'titre', 'motif', 'besoin-ajout'];
  var DIRE = {
    champs: 'Le DPI coupe la liste des rubriques de ce soin : relisez la consigne avec le PDF.', signe: 'Un signe du DPI est illisible (« ¿ ») dans la consigne : relisez le PDF.',
    'sans-horaire': 'Le DPI ne donne ni heure ni moment : choisissez les heures ; le médecin signera avant toute prise.',
    relatif: 'Heures comptées depuis la prescription (H0) : choisissez les heures.', condition: 'Moment fixe et condition à la fois : la condition est dans la consigne.',
    consigne: 'La consigne contient un nombre, une étape ou une exception : relisez-la.', dosage: 'Dosage non compris : à saisir.', forme: 'Forme non reconnue : à choisir.',
    'forme-unite': 'La forme et l’unité de prise ne vont pas ensemble.', 'mise-en-page': 'Mise en page inattendue : relisez le PDF.', coupee: 'Prescription coupée par un changement de page : relisez le PDF.',
    evenement: 'Mention datée inconnue : relisez le PDF.', titre: 'Nom du produit à vérifier : il a pu être mal séparé.', motif: 'Un motif est écrit sans « si » : probablement si besoin. Le médecin le confirme en signant.', parties: 'Le DPI écrit deux prescriptions en une, reliées par « ET » : chacune a sa ligne ici, reprenez les deux.', 'fin-partie': 'Aucune date de fin n’est écrite pour cette partie, alors que l’autre en a une : à vérifier.',
    'besoin-ajout': 'Si besoin, en plus de prises fixes du même traitement. Le DPI ne dit pas si le maximum compte ces prises ; Tessera les compte : le médecin précise.', dosages: 'Le DPI écrit deux dosages : les deux sont gardés dans le nom, aucun n’est choisi.', 'injection-lente': 'Injection en quelques minutes : la durée est dans la consigne.'
  };

  function plat(s) { return L.plat(s); }
  function deux(n) { return String(n).padStart(2, '0'); }
  function nb(n) { return String(+(+n).toPrecision(12)).replace('.', ','); }
  function iso(d) { var x = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(d || ''); return x ? x[3] + '-' + x[2] + '-' + x[1] : ''; }
  function heure(a) { var m = /^(\d{1,2})(?:h|:)(\d{2})?$/.exec(a || ''); return m && +m[1] < 24 ? deux(m[1]) + ':' + (m[2] || '00') : ''; }
  function local(t) { var d = new Date(t); return d.getFullYear() + '-' + deux(d.getMonth() + 1) + '-' + deux(d.getDate()) + 'T' + deux(d.getHours()) + ':' + deux(d.getMinutes()); }
  function ms(l) { return new Date(l).getTime(); }
  /** Date d'extraction (« 29/12/2026 - 06:00:00 ») → « 2026-12-29T06:00 ». */
  function dateExtraction(x) { var m = /(\d{2}\/\d{2}\/\d{4})\D+(\d{1,2}):(\d{2})/.exec(x || ''); return m ? iso(m[1]) + 'T' + deux(m[2]) + ':' + m[3] : ''; }
  function voie(v) { var p = plat(String(v || '').replace(/œ/g, 'oe')), l = p ? L.lireVoies([p]).codes : []; return VOIES[p] || l[0] || ''; }
  function unite(u) { return UNITES[u] || u || ''; }

  function dosages(prod, autres) {
    var l = autres || (prod && prod.dosages) || [];
    return PO.lireDosages(l.map(function (d) { var m = /^(?:([\d,]+) )?(ml|h|g|dose)$/.exec(d.par || ''); return { s: l.length > 1 ? d.s : '', v: nb(d.v), u: d.mesure, pu: m ? m[2] : '', pv: m ? m[1] || '1' : '' }; }));
  }
  function forme(rx) {
    var f = (rx.produit && rx.produit.forme) || '';
    return (f === 'comprimé' || f === 'gélule') && /\bL\.?P\b/i.test(rx.titre) ? f + ' à libération prolongée' : f;
  }
  function ouDosages(p) { return p && p.alternatives ? ' ' + p.alternatives.map(function (d) { return String(d.v).replace(/\B(?=(\d{3})+$)/g, ' ').replace('.', ',') + ' ' + d.mesure; }).join(' ou ') : ''; }
  function libelle(rx) { var p = rx.produit; return ((p && p.nom ? p.nom + ouDosages(p) + (p.marque && !/^FICTI/.test(p.marque) ? ' (' + p.marque + ')' : '') : rx.titre) || '').slice(0, 200); }

  // ------------------------------------------------------------ Soins, surveillances, examens
  /** Heures proposées pour « 2 fois par jour » : soins et surveillances seulement, l'IDE les change si besoin. */
  var PAR_JOUR = { 1: ['08:00'], 2: ['08:00', '18:00'], 3: ['08:00', '12:00', '18:00'], 4: ['08:00', '12:00', '18:00', '22:00'] };
  // Nom d'une constante → mesures de la pancarte ; nom entier seulement : « pression artérielle debout » n'est pas reconnue
  var MESURES = [[/^(pression|tension) arterielle$|^ta$|^pa$/, ['pas', 'pad'], 'Pression artérielle'], [/^pouls$|^(frequence|rythme) cardiaque$/, ['fc'], 'Pouls'], [/^temperature( corporelle)?$/, ['temp'], 'Température'], [/^saturation( en (oxygene|o2))?$|^spo2$|^sao2$/, ['spo2'], 'Saturation en oxygène'], [/^(frequence|rythme) respiratoire$/, ['fr'], 'Fréquence respiratoire'],
    [/^glycemie capillaire$|^dextro$/, ['gly'], 'Glycémie capillaire'], [/^(evaluation de la )?douleur$/, ['dou'], 'Douleur'], [/^douleur ?:? ?evaluation$/, ['dou'], 'Douleur : évaluation'], [/^score de glasgow$|^glasgow$/, ['gcs'], 'Score de Glasgow'], [/^poids$/, ['poids'], 'Poids'], [/^taille$/, ['taille'], 'Taille'], [/^diurese$/, ['sor'], 'Diurèse'], [/^selles$/, ['sel'], 'Selles']];
  /** 'traitement', 'examen' ou 'soin' (soins et surveillances). */
  function genre(rx) { return rx.traitement ? 'traitement' : /^examen/.test(plat(rx.categorie)) || /^\d+ examens?(?!\p{L})/iu.test(rx.texte || '') ? 'examen' : 'soin'; }
  /** Nom du DPI sans le détail entre crochets (« PRESSION ARTERIELLE [Systolique / Diastolique…] »). */
  function nomSoin(titre) { return String(titre || '').replace(/\s*\[[^\]]*\]?\s*/g, ' ').replace(/\s+/g, ' ').trim(); }
  function constante(titre) { var n = plat(nomSoin(titre)); return MESURES.filter(function (x) { return x[0].test(n); })[0] || null; }
  function mesures(titre) { var m = constante(titre); return m ? m[1].slice() : []; }
  /**
   * Place d'un soin ou d'un examen dans les listes du service : { liste, element, libelle, mesures, e }. Reconnu au nom entier (avec ou sans
   * les crochets), jamais à un nom voisin ; sinon il garde le nom du DPI, hors liste. `listes` : { soins, surveillances, examens: [éléments] }.
   */
  function placer(rx, listes) {
    var ex = genre(rx) === 'examen', noms = [plat(rx.titre), plat(nomSoin(rx.titre))], r = null, m = ex ? [] : mesures(rx.titre);
    (ex ? ['examens'] : ['surveillances', 'soins']).forEach(function (l) { ((listes || {})[l] || []).forEach(function (e) { if (!r && noms.indexOf(plat(e.libelle)) >= 0) r = { liste: l, element: e.code, libelle: e.libelle, mesures: e.mesures || [], e: e }; }); });
    return r || { liste: ex ? 'examens' : m.length || !/^soin/.test(plat(rx.categorie)) ? 'surveillances' : 'soins', element: '', libelle: (m.length ? constante(rx.titre)[2] : nomSoin(rx.titre) || rx.titre || '').slice(0, 200), mesures: m, e: null };
  }

  /** Rythme et quantités compris d'une posologie : { rythme, prises, quantite, quantites, sansHoraire, manque: [textes] } ; `soin` : soin ou surveillance. */
  function rythme(pos, soin) {
    var r = { rythme: null, prises: [], quantite: '', quantites: null, sansHoraire: false, manque: [] }, p1 = pos.prises[0], pas = /^1 jour sur (\d+)$/.exec(pos.jours || '');
    var unites = pos.prises.map(function (p) { return p.unite; }).filter(function (u, i, l) { return l.indexOf(u) === i; });
    if (!p1) { r.manque.push('Quantité non comprise.'); return r; }
    r.quantite = nb(p1.q);
    if (unites.length > 1) { r.manque.push('Unités différentes selon la prise.'); return r; }
    if (pos.semaine.length) { r.manque.push('Jours de la semaine (' + pos.semaine.join(', ') + ') : Tessera compte en « tous les X jours ».'); return r; }
    if (pos.jours && !pas) { r.manque.push('Rythme « ' + pos.jours + ' » : à traduire avec le médecin.'); return r; }
    if (pos.rythme === 'besoin') {
      var max = pos.max, n = max && max.heures === 24 && max.unite === p1.unite && max.q / p1.q;
      if (pos.prises.length > 1) { r.manque.push('Plusieurs quantités « si besoin ».'); return r; }
      if (max && !(n >= 1 && n % 1 === 0)) r.dose = 'dose maximale cumulée dans le DPI : ' + nb(max.q) + ' ' + max.dit + ' sur ' + max.heures + ' h';
      r.rythme = { type: 'besoin', intervalle: 0, minimum: pos.intervalle || 0, maximum: !r.dose && n ? n : 0 };
      return r;
    }
    if (pos.rythme === 'patch') { if (pos.prises.length > 1 || pos.jours) r.manque.push('Rythme du patch à préciser.'); else r.rythme = { type: 'patch', intervalle: pos.port }; return r; }
    if (pos.rythme === 'toutes') { r.rythme = { type: 'toutes', intervalle: pos.toutes }; return r; }
    if (soin && pos.rythme === 'relatif' && pos.relatifs.length === 1 && !pos.relatifs[0] && !pos.jours && (!pos.duree || /^1 jour$/.test(pos.duree))) { r.rythme = { type: 'une' }; r.unique = true; return r; }
    if (pos.rythme === 'jour') {
      r.sansHoraire = true; for (var i = 0; i < pos.parJour; i++) r.prises.push({ q: nb(p1.q) });
    } else if (pos.rythme === 'heures' || pos.rythme === 'moments') {
      pos.prises.forEach(function (p) { p.quand.forEach(function (q) { r.prises.push(q.h ? { h: q.h, q: nb(p.q) } : { mot: q.m, q: nb(p.q) }); }); });
      if (r.prises.some(function (x) { return x.mot === 'nuit'; })) r.manque.push('« Nuit » : choisissez l’heure.');
    } else { r.manque.push(pos.rythme === 'continu' ? '« En continu » : choisissez quand noter ce soin.' : 'Rythme non compris.'); return r; }
    var hs = {}, proposees = soin && r.sansHoraire ? PAR_JOUR[pos.parJour] || [] : []; r.prises.forEach(function (x, i) { var h = x.h || HEURES[x.mot] || proposees[i]; if (h) { if (hs[h] !== undefined) r.manque.push('Deux prises tombent à ' + h + ' : séparez-les.'); hs[h] = x.q; } });
    r.rythme = Object.assign({ type: pas && +pas[1] > 1 ? 'jours' : 'heures', heures: Object.keys(hs).sort() }, pas && +pas[1] > 1 ? { intervalle: +pas[1] } : {});
    var l = r.rythme.heures; if (l.length > 1 && l.some(function (h) { return hs[h] !== hs[l[0]]; })) r.quantites = hs;
    if (l.length) r.quantite = hs[l[0]];
    return r;
  }

  /** Fin écrite dans le DPI, heure locale : l'heure donnée, sinon la fin du moment ou du jour ; un arrêt prévu l'emporte s'il est plus tôt. */
  function finDe(rx) {
    var f = rx.posologie.fin, a = rx.arretPrevu, x = f && iso(f.date) ? iso(f.date) + 'T' + (heure(f.a) || FIN_MOMENT[f.a] || '23:59') : '', y = a ? iso(a.date) + 'T' + (a.heure || '00:00') : '';
    return x && y ? (x < y ? x : y) : x || y;
  }

  /**
   * Ligne proposée pour une prescription lue. `maintenant` : ms. Rend { champs (prescription), lu (null si la phrase n'est pas comprise en
   * entier), points (à regarder), incomplet, fini (terminée ou arrêtée depuis la sauvegarde) }.
   */
  function proposer(rx, maintenant) {
    var g = genre(rx); if (g === 'examen' && rx.raisons.indexOf('examen') >= 0) return examen(rx, local(maintenant), []);
    var pos = rx.posologie, points = [], t0 = local(maintenant), non = rx.raisons.filter(function (x) { return R.RAISONS[x][0] === 'non'; }), compris = !non.length;
    non.forEach(function (x) { points.push('Non compris : ' + R.RAISONS[x][1] + '. À saisir d’après le PDF.'); });
    rx.raisons.forEach(function (x) { if (DIRE[x] && !(g !== 'traitement' && (x === 'sans-horaire' || x === 'relatif'))) points.push(DIRE[x]); });
    if (g === 'examen' && non.length) return examen(rx, t0, points);
    var ry = compris ? rythme(pos, g !== 'traitement') : { rythme: null, prises: [], quantite: '', quantites: null, manque: [] };
    ry.manque.forEach(function (x) { points.push(x); });
    var c = { categorie: 'traitement', liste: '', element: '', libelle: libelle(rx), origine: 'reprise', dosages: dosages(rx.produit), forme: forme(rx), voie: voie(pos.voie), quantite: ry.quantite, unite: compris && pos.prises[0] ? unite(pos.prises[0].unite) : '', quantites: ry.quantites || undefined, rythme: ry.rythme || { type: 'heures', heures: [] }, debut: t0, fin: finDe(rx) };
    if (g !== 'traitement') {
      ['dosages', 'forme', 'voie', 'quantite', 'unite', 'quantites'].forEach(function (k) { delete c[k]; }); c.categorie = g; c.libelle = (nomSoin(rx.titre) || rx.titre || '').slice(0, 200);
      if (ry.sansHoraire) points.push((c.rythme.heures || []).length ? 'Le DPI ne donne pas d’heure : ' + c.rythme.heures.join(', ') + ' proposé, à changer si besoin.' : 'Le DPI ne donne pas d’heure : choisissez-les.');
      if (compris && pos.rythme === 'relatif' && !ry.unique) points.push('Heures comptées depuis la prescription (H' + pos.relatifs.join(', H') + ') : choisissez le rythme d’après le PDF.');
      if (ry.unique) points.push('Prévu une seule fois' + (pos.debut ? ', le ' + pos.debut.date + (heure(pos.debut.a) ? ' à ' + heure(pos.debut.a) : '') : '') + '.');
    }
    if (rx.produit && rx.produit.alternatives && rx.raisons.indexOf('dosages') < 0) points.push('Le livret nomme ce produit avec deux dosages : les deux sont gardés dans le nom.');
    if (!c.voie && g === 'traitement') points.push('Voie ' + (pos.voie ? '« ' + pos.voie + ' »' : 'non écrite') + ' : à choisir.');
    // Consigne : tout ce que les autres champs ne disent pas, dans les mots du DPI
    var texte = pos.consigne || '', m = (pos.rythme === 'besoin' || pos.sousCondition) && /^((?:si|en cas (?:de |d['’]))(?:[^,;.\n]|[.,](?=\d))*)[,;.]?\s*([\s\S]*)$/i.exec(texte);
    var cond = m ? m[1].replace(/^(?:si(?: besoin)?|en cas (?:de |d['’]))\s*/i, '').trim() : '';
    // « coucher, insomnie » : probablement si besoin (porteur, 29 décembre 2026) ; proposé ainsi, le médecin signe d'abord
    if (rx.raisons.indexOf('motif') >= 0 && /^insomnie[ .]*$/i.test(texte) && c.rythme.heures) { c.rythme.condition = 'insomnie'; texte = ''; }
    if (pos.sousCondition && c.rythme.heures) c.rythme.condition = cond || 'besoin'; else if (m && rx.raisons.indexOf('consigne') < 0) c.rythme.indication = cond;
    if (m && rx.raisons.indexOf('consigne') < 0) texte = m[2];
    c.consigne = [texte, g === 'traitement' && lieu(pos.voie), g !== 'traitement' && pos.prises[0] && pos.prises[0].q !== 1 ? 'quantité dans le DPI : ' + nb(pos.prises[0].q) + ' ' + pos.prises[0].dit : '', ry.dose, pos.sur ? 'à faire sur ' + pos.sur : '', rx.composants.length ? 'composants : ' + rx.composants.join(' + ') : ''].filter(Boolean).join(' ; ');
    c.consigne = c.consigne ? c.consigne[0].toUpperCase() + c.consigne.slice(1) : '';
    if (c.rythme.condition) points.push('Le DPI écrit un moment et une condition : la prise est proposée à son heure, à donner seulement si ' + c.rythme.condition + '. Non donnée, elle ne compte pas en retard.');
    if (c.rythme.type === 'besoin' && !c.rythme.indication) points.push('Indication non écrite dans le DPI : à demander au médecin.');

    // Rythme compté depuis le début : la première prise à venir se déduit de celle du DPI
    var d = pos.debut && iso(pos.debut.date), h = pos.debut && heure(pos.debut.a), dpi = d ? d + 'T' + (h || '00:00') : '', cale = true;
    if (dpi && dpi > t0) c.debut = dpi;
    else if (c.rythme.type === 'toutes') { if (d && h) { var pasH = c.rythme.intervalle * 36e5; c.debut = local(ms(dpi) + Math.ceil((maintenant - ms(dpi)) / pasH) * pasH); points.push('Prochaine prise comptée depuis le ' + pos.debut.date + ' à ' + h + ', toutes les ' + c.rythme.intervalle + ' h : vérifiez avec la dernière prise.'); } else cale = false; }
    else if (c.rythme.type === 'jours') {
      if (d) { var j = Math.round((ms(t0.slice(0, 10) + 'T12:00') - ms(d + 'T12:00')) / JOUR), reste = j % c.rythme.intervalle; if (reste) { var x = new Date(t0.slice(0, 10) + 'T12:00'); x.setDate(x.getDate() + c.rythme.intervalle - reste); c.debut = local(x.getTime()).slice(0, 10) + 'T00:00'; } points.push('Jours comptés depuis le ' + pos.debut.date + ' : vérifiez avec la dernière prise.'); } else cale = false;
    }
    if (!cale) points.push('Le DPI ne donne pas l’heure ou le jour de départ : réglez le début d’après la dernière prise.');
    if (pos.duree && !c.fin) points.push('Durée « ' + pos.duree + ' » sans date de fin : à régler.');
    if (rx.arretPrevu) points.push('Arrêt prévu dans le DPI le ' + rx.arretPrevu.date + '.');
    if (!rx.signee) points.push('Aucune signature lue dans le DPI pour cette prescription.');
    if (!rx.etat) points.push('Dates non lues : vérifiez que la prescription est toujours en cours.');
    if (c.fin && (c.rythme.heures || []).some(function (y) { return y === c.fin.slice(11); })) points.push('Une prise tombe à l’heure exacte de la fin (' + c.fin.slice(11) + ') : elle n’est pas comptée.');

    if (g !== 'traitement') points = points.map(function (x) { return x.replace('Prochaine prise comptée', 'Prochain passage compté').replace('la dernière prise', 'le dernier passage').replace('Une prise tombe', 'Un passage tombe').replace('elle n’est pas comptée', 'il n’est pas compté').replace('avant toute prise', 'avant tout passage'); });
    var entier = compris && !!ry.rythme && (g !== 'traitement' || !!c.voie) && !ry.manque.length && cale && !rx.raisons.some(function (y) { return DOUTE.indexOf(y) >= 0 && !(y === 'relatif' && ry.unique); });
    return { champs: c, points: points, ponctuel: !!ry.unique && !(dpi && dpi > t0), fini: !!c.fin && c.fin <= t0,
      lu: entier ? { dosages: c.dosages, choix: rx.produit && rx.produit.alternatives ? rx.produit.alternatives.map(function (x) { return dosages(null, [x])[0]; }) : undefined, forme: c.forme, voie: c.voie, unite: c.unite, quantite: ry.quantite, rythme: ry.rythme, prises: ry.prises, sansHoraire: ry.sansHoraire, fin: c.fin } : null };
  }

  /** Examen recopié : nom et texte du DPI, une seule fois ; à venir seulement si une date unique, encore à venir, est écrite. */
  function examen(rx, t0, points) {
    var ds = (rx.texte || '').match(/\d{2}\/\d{2}\/\d{4}/g) || [], jour = ds.length === 1 ? iso(ds[0]) : '', h = jour && /\d{2}\/\d{2}\/\d{4}(?: à)? (\d{1,2}[h:]\d{0,2})/.exec(rx.texte), x = jour ? jour + 'T' + ((h && heure(h[1])) || '00:00') : '', avenir = x > t0;
    points.push('Examen recopié sans être interprété : relisez-le avec le PDF.');
    return { champs: { categorie: 'examen', liste: '', element: '', libelle: (rx.titre || '').slice(0, 200), origine: 'reprise', precision: (rx.texte || '').slice(0, 300), jeun: false, rythme: { type: 'une' }, debut: avenir ? x : t0, fin: '', consigne: (rx.texte || '').length > 300 ? rx.texte.slice(0, 1000) : '' }, points: points, ponctuel: !avenir, fini: false, lu: null };
  }

  function creee(rx) { var e = rx.evenements.filter(function (x) { return /cr[ée]{2}e/i.test(x.quoi); })[0]; return e ? iso(e.date) + 'T' + e.heure : ''; }
  // ------------------------------------------------------------ Tableau de droite : prises déjà notées dans le DPI (0.190.0)
  /** « 29/12 08:00 » : l'année est celle qui rapproche le plus de la sauvegarde. */
  function dateDe(t, ref) {
    var m = /(\d{2})\/(\d{2})(?:\/(\d{2,4}))?(?: (\d{1,2})[:h](\d{2}))?/.exec(t || ''), r = ''; if (!m || (!m[3] && !ref)) return '';
    function le(a) { var x = a + '-' + m[2] + '-' + m[1] + 'T' + (m[4] ? deux(m[4]) + ':' + m[5] : '00:00'); return local(ms(x)) === x ? x : ''; }
    if (m[3]) r = le(m[3].length === 2 ? '20' + m[3] : m[3]);
    else [-1, 0, 1].forEach(function (k) { var x = le(+ref.slice(0, 4) + k); if (x && (!r || Math.abs(ms(x) - ms(ref)) < Math.abs(ms(r) - ms(ref)))) r = x; });
    return r ? { t: r, heure: !!m[4] } : '';
  }
  /** Prises validées dans le DPI, sans celles dont la case est douteuse : { prevu, heure, etat, qte, par, note }. `ref` : date de la sauvegarde. */
  function faits(rx, ref) {
    return (rx.faits || []).filter(function (f) { return f.valide && !f.doute; }).map(function (f) {
      var p = dateDe(f.prevu, ref), v = dateDe(f.valide, ref), n = /^(\d+(?:[.,]\d+)?)/.exec(f.qte || ''), non = n ? !(+n[1].replace(',', '.') > 0) : /non (?:administr|donn|fait|pris)|refus/i.test(f.qte + ' ' + f.commentaire);
      return p && p.heure && v ? { prevu: p.t, heure: v.heure ? v.t : p.t, etat: non ? 'nonfait' : 'fait', qte: f.qte, par: f.par, note: f.commentaire } : null;
    }).filter(Boolean);
  }
  /** Agent de Tessera qui porte ce nom, dans un ordre ou l'autre : seulement s'il n'y en a qu'un ; null sinon, et le nom du DPI reste tel quel. */
  function agent(nom, comptes) {
    function mots(s) { return plat(s).replace(/^(?:mr|mme|mlle|m|dr|pr|monsieur|madame|docteur)\.? /, '').split(/[\s'-]+/).filter(Boolean).sort().join(' '); }
    var n = mots(nom), l = n.indexOf(' ') > 0 ? (comptes || []).filter(function (c) { return c.actif !== false && c.id !== 'secours' && mots(c.nom) === n; }) : [];
    return l.length === 1 ? l[0] : null;
  }
  /**
   * Substitut nicotinique (patch, gomme, pastille) : élément de la liste du service ouvert à l'IDE, qui peut le prescrire (décision du porteur,
   * 29 décembre 2026) ; `l` : traitements de la liste. Reconnu à la dénomination et à la forme ; null si la liste ne l'ouvre pas.
   */
  function nicotine(rx, champs, l) {
    var f = { patch: /patch|transdermique/, gomme: /gomme/, pastille: /pastille/ }[champs.unite];
    if (!f || !/^nicotine(?: |$)/.test(plat(rx.produit && rx.produit.nom))) return null;
    return (l || []).filter(function (e) { return e.ide && /^nicotine(?: |$)/.test(plat(e.dci)) && f.test(plat([e.dosage, e.unite].join(' '))) && (!(e.voies || []).length || e.voies.indexOf(champs.voie) >= 0); })[0] || null;
  }

  /** Source gardée avec la ligne : de quoi relire le texte et rouvrir le PDF. `d` : { date, copie, iep, fichier }. */
  function source(rx, lu, d) { return { texte: [rx.composants.length ? 'Composants : ' + rx.composants.join(' ; ') + '. ' : '', rx.texte, rx.partie ? ' (partie ' + rx.partie.rang + ' sur ' + rx.partie.sur + ' de : « ' + rx.partie.entier + ' »)' : ''].join('') || rx.titre, titre: rx.titre, date: d.date, creee: creee(rx), copie: d.copie, iep: d.iep, fichier: d.fichier, page: rx.page, auteurs: R.auteurs(rx).map(function (e) { return { quoi: e.quoi, le: iso(e.date) + 'T' + e.heure, par: e.par }; }), faits: faits(rx, d.date), lu: lu }; }
  function cle(s) { return plat(s.titre) + '|' + plat(s.texte) + '|' + (s.creee || ''); }

  /**
   * Place des prescriptions lues à côté des lignes déjà reprises (`deja` : prescriptions d'origine « reprise », `source` comprise).
   * Rend { lignes: [{ rx, etat: 'nouvelle' | 'changee' | 'deja' | 'finie', p }], absentes: [p] }. Un traitement donné plusieurs fois est
   * reconnu à son texte et à sa date de création, jamais à son seul nom.
   */
  function situer(lues, deja, maintenant) {
    var libres = deja.slice(), l = lues.map(function (rx) { return { rx: rx, etat: rx.etat === 'terminee' || rx.etat === 'arretee' || (finDe(rx) && finDe(rx) <= local(maintenant)) ? 'finie' : 'nouvelle', p: null }; });
    function prendre(f) { for (var i = 0; i < libres.length; i++) if (f(libres[i])) return libres.splice(i, 1)[0]; return null; }
    l.forEach(function (x) { var k = cle(source(x.rx, null, {})); x.p = prendre(function (p) { return p.source && cle(p.source) === k; }); if (x.p && x.etat === 'nouvelle') x.etat = 'deja'; });
    l.forEach(function (x) { if (x.p || x.etat !== 'nouvelle') return; var t = plat(x.rx.titre); x.p = prendre(function (p) { return !p.arret && p.source && plat(p.source.titre) === t; }); if (x.p) x.etat = 'changee'; });
    return { lignes: l, absentes: libres.filter(function (p) { return !p.arret && p.source && p.source.titre; }) };
  }

  // ------------------------------------------------------------ Traitements d'une sauvegarde à l'autre
  /** Ce qui sert à comparer un document lu ; null si sa lecture est incomplète : rien ne se compare alors. */
  function resumer(doc) {
    if (!doc.complet || doc.tronque) return null;
    function un(x) { return { titre: x.titre, t: x.titre + ' : ' + x.texte, page: x.page, signature: x.evenements.map(function (e) { return e.date + e.heure; }).join(' ') }; }
    var tr = doc.prescriptions.filter(function (x) { return x.traitement; }), fini = function (x) { return x.etat === 'terminee' || x.etat === 'arretee'; };
    return { enCours: tr.filter(function (x) { return !fini(x); }).map(un), finis: tr.filter(fini).map(un) };
  }
  /** Traitements en cours : { total, changes: [[avant, après]], disparus, ajoutes, sansSignature (nombre) } ; un traitement arrêté ou terminé dans la récente n'a pas disparu. */
  function comparer(a, b) {
    var plus = b.enCours.slice(), r = { total: a.enCours.length, changes: [], disparus: [], ajoutes: [], sansSignature: 0 };
    function prendre(l, f) { for (var i = 0; i < l.length; i++) if (f(l[i])) return l.splice(i, 1)[0]; return null; }
    var finis = b.finis.slice(), reste = a.enCours.filter(function (x) { return !prendre(plus, function (y) { return plat(y.t) === plat(x.t); }); });
    // Fin ou arrêt notés dans la récente : suite normale, montrée par le DPI lui-même
    reste = reste.filter(function (x) { return !prendre(finis, function (y) { return plat(y.t) === plat(x.t); }); });
    reste.forEach(function (x) {
      var y = prendre(plus, function (z) { return plat(z.titre) === plat(x.titre); });
      if (!y) { r.disparus.push(x); return; }
      if (x.signature && x.signature === y.signature) { r.sansSignature++; y = Object.assign({}, y, { t: y.t + ' (mêmes dates de création et de signature)' }); }
      r.changes.push([x, y]);
    });
    r.ajoutes = plus; return r;
  }

  return { faits: faits, agent: agent, nicotine: nicotine, genre: genre, nomSoin: nomSoin, mesures: mesures, placer: placer, HEURES: HEURES, voie: voie, unite: unite, proposer: proposer, source: source, cle: cle, situer: situer, resumer: resumer, comparer: comparer, dateExtraction: dateExtraction, local: local };
});
