// SPDX-License-Identifier: EUPL-1.2
/*
 * Lecture des allergies et des antécédents dans la sauvegarde du DPI (0.189.0, demande du porteur du 29 décembre 2026) : les
 * documents « Allergies et Antécédents » et « Antécédents obstétricaux », rendus par `analyseDpi.pdf.lire`. Règles :
 * - les mots du DPI sont recopiés tels quels, jamais interprétés ni traduits ; ce qui n'est pas reconnu est signalé (`raisons`) ;
 * - rien n'est omis en silence : une ligne sans place connue est gardée dans `horsTexte` ;
 * - l'absence de donnée n'est jamais dite « aucune allergie » : seuls les mots du DPI le disent (`dit`) ;
 * - aucune alerte et aucun rapprochement avec un médicament (Tessera n'est pas un dispositif médical).
 * Mise en page lue : deux titres centrés (« Allergies », « Antécédents ») ; dessous, une famille en capitales (« MEDICAL », ou « null »
 * quand le DPI n'en a pas) ; chaque élément en gras à gauche, avec à droite son statut (« Actif ») et sa certitude (« Non
 * Confirmé »), écrits au-dessus et au-dessous du milieu du titre ; puis « Manifestation / Commentaire » et le texte saisi. Allergies
 * (0.192.0) : un tableau à colonnes (« Sévérité », « Manifestation/Commentaire », « Inactif »), par famille (« Médicamenteuses »).
 * Sous une allergie, en italique : « Classes ATC : … », « Composants : … ».
 */
(function (root, fabrique) {
  if (typeof module === 'object' && module.exports) module.exports = fabrique();
  else (root.SIC = root.SIC || {}).antecedentsDpi = fabrique();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var MM = 72 / 25.4, ENTETE = 42, DROITE = 150, VALEUR = 28, INTERLIGNE = 6.5;   // mm
  var RAISONS = {
    statut: 'statut absent ou inconnu', famille: 'famille non précisée dans le DPI', limite: 'peut-être deux éléments collés', ligne: 'ligne à la place inattendue', coupe: 'coupé par un changement de page', colonnes: 'colonnes mal séparées : à comparer avec le document'
  };
  function sansAccent(s) { return String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); }
  function propre(s) { return String(s).replace(/<br\s*\/?>/gi, ' ').replace(/(\p{L})¿(?=\p{L})/gu, '$1’').replace(/\s+/g, ' ').trim(); }
  function sorte(chemin) { var n = sansAccent(String(chemin).split('/').pop()); return /^allergies?_et_antecedents?.*\.pdf$/.test(n) ? 'allergies' : /^antecedents?_obstetri.*\.pdf$/.test(n) ? 'obstetrique' : ''; }
  function bouts(l) { return [].concat.apply([], l.seg.map(function (s) { return s.bouts || [{ x: s.x, fin: s.x + s.t.length * s.corps * 0.5, t: s.t, corps: s.corps, gras: s.gras }]; })); }
  function texte(l) { var r = '', f = null; l.forEach(function (b) { if (r && !/\s$/.test(r) && !/^\s/.test(b.t) && (b.x - f) / (b.corps || 9) > 0.14) r += ' '; r += b.t; f = b.fin; }); return propre(r); }
  /** Cases d'une ligne de tableau : morceaux séparés d'un blanc net → [{ x, t, gras }], en mm. */
  function cases(b) {
    var r = [], c = null; b.forEach(function (x) { if (c && (x.x - c.fin) / (x.corps || 9) < 0.8) c.l.push(x); else r.push(c = { x: x.x / MM, l: [x] }); c.fin = x.fin; });
    return r.map(function (z) { return { x: z.x, t: texte(z.l), gras: z.l.every(function (y) { return y.gras; }) }; });
  }
  /** Lignes utiles : { page, y, x, t, gras, valeur, droite }, en mm ; `t` : colonne de gauche ; `valeur` : à la suite d'un intitulé. */
  function lignes(doc) {
    var r = [];
    doc.lues.forEach(function (p, ip) {
      p.lignes.forEach(function (l) {
        var b = bouts(l).filter(function (x) { return x.t.trim(); }); if (!b.length) return;
        var y = l.y / MM, tout = texte(b), n = sansAccent(tout);
        if (/^imprime le /.test(n) || /^page \d+ ?(\/|sur) ?\d+$/.test(n)) return;
        if (y < ENTETE && (/\bipp ?:/.test(n) || /^nee? /.test(n) || /^sexe ?:/.test(n) || /^(allergies et antecedents|antecedents obstetricaux)$/.test(n))) return;
        var g = b.filter(function (x) { return x.x < DROITE * MM; }), d = b.filter(function (x) { return x.x >= DROITE * MM; });
        var i = /^(manifestation|commentaire)/.test(sansAccent(texte(g))) ? g.filter(function (x) { return x.x < VALEUR * MM; }) : [], v = i.length ? g.filter(function (x) { return x.x >= VALEUR * MM; }) : [];
        r.push({ page: ip + 1, y: y, x: b[0].x / MM, t: texte(i.length ? i : g), intitule: i.length > 0, valeur: texte(v), cases: cases(g), gras: g.length > 0 && g.every(function (x) { return x.gras; }), droite: d.map(function (x) { return propre(x.t); }).join(' ') });
      });
    });
    return r;
  }
  /** Phrase du DPI qui dit qu'il n'y a rien : 'aucun' (le DPI le dit), 'nonRenseigne' ou ''. */
  function rien(t) { var n = sansAccent(t); return /\bnon renseigne|\binconnue?s?\b|\bnon connue?s?\b/.test(n) && /allergi|antecedent/.test(n) ? 'nonRenseigne' : /(^|: ?)(aucune?|pas d)/.test(n) && /allergi|antecedent/.test(n) ? 'aucun' : ''; }
  var FAMILLES = /^(allergies? )?(medicamenteuses?|alimentaires?|environnementales?|de contact|contact|respiratoires?|professionnelles?|autres?)$/;
  function statut(e, t) {
    var m, s = t;
    s = s.replace(/(?<!\p{L})non confirm[ée]e?(?!\p{L})/iu, function (x) { e.certitude = x; return ''; });
    if (!e.certitude) s = s.replace(/(?<!\p{L})confirm[ée]e?(?!\p{L})/iu, function (x) { e.certitude = x; return ''; });
    if ((m = /\b(inacti(?:f|ve)|acti(?:f|ve))\b/i.exec(s))) { if (e.statut) e.deux = true; else e.statut = m[1]; s = s.replace(m[0], ''); }
    s = propre(s); if (s) e.autres.push(s);
  }
  /**
   * Document « Allergies et Antécédents » → { allergies, antecedents, horsTexte, pages, tronque }. Chaque partie : { trouvee, dit, sens,
   * elements } ; élément : { famille, titre, statut, certitude, autres, commentaire, page, raisons }.
   */
  function lireAllergies(doc) {
    var r = { sorte: 'allergies', pages: doc.pages, tronque: doc.lues.length < doc.pages, allergies: partie(), antecedents: partie(), horsTexte: [], formes: [] }, P = null, fam = null, e = null, fin = null, statuts = [], table = null, avant = null, rangees = [];
    function partie() { return { trouvee: false, nul: false, dit: '', sens: '', elements: [] }; }
    function raison(x, z) { if (x.raisons.indexOf(z) < 0) x.raisons.push(z); }
    lignes(doc).forEach(function (l) {
      var n = sansAccent(l.t), nature, entete = P === r.allergies && /severite/.test(n) && /manifestation/.test(n), saut = avant && avant.page === l.page ? l.y - avant.y : 99; avant = l;
      if (l.droite && P && (entete || table)) { if (!entete && l.t === '' && !l.valeur) rangees.push({ page: l.page, y: l.y, l: [], d: l.droite, e: null }); } else if (l.droite && P) statuts.push({ page: l.page, y: l.y, t: l.droite, p: P }); else if (l.droite) r.horsTexte.push(l.droite);
      if (!l.t && !l.valeur) nature = 'statut';
      else if (l.x > 60 && /^(allergies|antecedents)$/.test(n)) { P = r[n]; P.trouvee = true; fam = null; e = null; table = null; nature = 'partie'; }
      else if (entete) { table = l.cases.map(function (c) { return { x: c.x, nom: c.t }; }); e = null; nature = 'en-tête'; }
      else if (!P) { r.horsTexte.push(l.t); nature = 'inconnue'; }
      else if (!e && rien(l.t)) { // Deux phrases du DPI (« … : aucune allergie déclarée, … » puis « Allergies non renseignées ») : les deux sont recopiées, aucune n'est choisie
        var z = rien(l.t); P.sens = P.sens && P.sens !== z ? 'deux' : z; P.dit = P.dit ? P.dit + ' » puis « ' + l.t : l.t; nature = 'rien'; }
      else if (table && !l.gras && l.cases.length === 1 && l.x < 11 && !/[\d:]/.test(l.t) && l.t.length < 40 && (FAMILLES.test(n) || (!e || saut > 6.3))) { fam = l.t; e = null; nature = 'famille'; }
      // Ligne du tableau des allergies : un nom en gras dans la première colonne ouvre toujours une allergie. Seul un nom collé au précédent
      // (moins de 4,7 mm) en est la suite, et c'est signalé : une allergie ne doit jamais disparaître dans une autre (porteur, 29 décembre 2026)
      else if (table && l.cases[0] && l.cases[0].gras && l.x < VALEUR) {
        var meme = e && fin && fin.page === l.page && l.y - fin.y < 4.7 && !e.precise; nature = meme ? 'suite de l’élément' : 'élément';
        if (!meme) { e = { famille: fam || '', titre: '', statut: '', certitude: '', autres: [], commentaire: '', cases: [], inactif: '', page: l.page, y: l.y, y1: l.y, table: table, raisons: [] }; P.elements.push(e); if (table.length < 4) raison(e, 'colonnes'); } else { raison(e, 'limite'); e.y1 = l.y; }
        e.titre = propre(e.titre + ' ' + l.cases[0].t); if (l.cases.length > 1 || l.droite) rangees.push({ page: l.page, y: l.y, l: l.cases.slice(1), d: l.droite, e: e }); fin = l;
      }
      else if (table && l.cases.every(function (c) { return c.x >= VALEUR; })) { nature = 'suite des cases'; rangees.push({ page: l.page, y: l.y, l: l.cases, d: l.droite, e: null, table: table }); }
      // Sous l'allergie, en italique : « Classes ATC : … », « Composants : … »
      else if (table && e) {
        nature = 'précision'; e.precise = true; var pr = /^([^:]{3,30}?) ?: ?(.*)$/.exec(propre([l.t, l.valeur].join(' '))), der = e.cases[e.cases.length - 1];
        if (pr) e.cases.push({ nom: pr[1], t: pr[2], sous: true }); else if (der && der.sous) der.t = propre(der.t + ' ' + l.t); else { e.cases.push({ nom: '', t: l.t, sous: true }); raison(e, 'ligne'); }
      }
      else if (l.intitule) { nature = 'intitulé'; if (e) { e.commente = true; e.commentaire = propre(e.commentaire + ' ' + l.valeur); } else r.horsTexte.push(propre(l.t + ' ' + l.valeur)); }
      else if (l.x >= VALEUR && l.x < 60 && !l.gras) { nature = 'suite du commentaire'; if (e && e.commente) e.commentaire = propre(e.commentaire + ' ' + l.t); else if (e) { e.commentaire = propre(e.commentaire + ' ' + l.t); raison(e, 'ligne'); } else r.horsTexte.push(l.t); }
      else if (!l.gras && (n === 'null' || (l.t.length < 60 && l.t === l.t.toUpperCase() && /\p{L}{3}/u.test(l.t)))) { fam = n === 'null' ? '' : l.t; if (n === 'null') P.nul = true; e = null; nature = 'famille'; }
      else if (l.gras && l.x < VALEUR) {
        // Titre sur plusieurs lignes : même page, juste dessous, et rien d'autre entre les deux
        var suite = e && !e.commente && fin && fin.page === l.page && l.y - fin.y < INTERLIGNE; nature = suite ? 'suite de l’élément' : 'élément';
        if (suite) { e.titre = propre(e.titre + ' ' + l.t); e.y1 = l.y; } else { e = { famille: fam || '', titre: l.t, statut: '', certitude: '', autres: [], commentaire: '', page: l.page, y: l.y, y1: l.y, raisons: [] }; if (fam === '') raison(e, 'famille'); P.elements.push(e); }
        fin = l;
      } else if (e) { nature = 'inconnue'; e.commentaire = propre(e.commentaire + ' ' + l.t); raison(e, 'ligne'); }
      else { nature = 'inconnue'; r.horsTexte.push(l.t); }
      if (e && l.page > e.page && nature !== 'élément') raison(e, 'coupe');
      r.formes.push({ page: l.page, y: l.y, x: l.x, gras: l.gras, nature: nature, t: l.t, valeur: l.valeur, droite: l.droite, cases: table || nature === 'en-tête' ? l.cases : null });
    });
    // Cases du tableau : chacune sous la colonne qui commence le plus près avant elle ; un texte sur plusieurs lignes, centré en hauteur, va à
    // l'allergie dont le nom est le plus proche. Loin de tout intitulé ou à mi-hauteur de deux noms : à comparer
    rangees.forEach(function (g) {
      function ecart(x) { return Math.max(x.y - g.y, g.y - x.y1, 0); }
      var c = r.allergies.elements.filter(function (x) { return x.table && x.page === g.page; }).sort(function (a, b) { return ecart(a) - ecart(b); }), x = g.e || c[0];
      if (!x) { r.horsTexte.push(g.l.map(function (z) { return z.t; }).concat(g.d || []).join(' ')); return; }
      if (!g.e && c[1] && ecart(c[1]) - ecart(x) < 0.6) { raison(x, 'colonnes'); raison(c[1], 'colonnes'); }
      if (g.d) x.inactif = propre(x.inactif + ' ' + g.d);
      g.l.forEach(function (z) {
        var k = 0; x.table.forEach(function (t, j) { if (t.x <= z.x + 4) k = j; }); var t = x.table[k], nom = k ? t.nom : ''; if (!k || Math.abs(z.x - t.x) > 8) raison(x, 'colonnes');
        if (/^manifestation/.test(sansAccent(nom))) { x.commentaire = propre(x.commentaire + ' ' + z.t); return; }
        var d = x.cases.filter(function (y) { return !y.sous && y.nom === nom; })[0]; if (d) d.t = propre(d.t + ' ' + z.t); else x.cases.unshift({ nom: nom, t: z.t });
      });
    });
    // Statut et certitude : écrits à droite, l'un au-dessus et l'autre au-dessous du milieu du titre. Ils vont à l'élément dont le titre est le
    // plus proche de leur hauteur (0.192.0) ; avant, « Actif » allait à l'élément du dessus
    statuts.forEach(function (s) {
      function ecart(x) { return Math.max(x.y - s.y, s.y - x.y1, 0); }
      var c = s.p.elements.filter(function (x) { return !x.table && x.page === s.page && ecart(x) <= 5; }).sort(function (a, b) { return ecart(a) - ecart(b); }), x = c[0];
      if (c[1] && ecart(c[1]) - ecart(x) < 0.6) raison(x, 'limite');
      if (x) statut(x, s.t); else r.horsTexte.push(s.t);
    });
    [r.allergies, r.antecedents].forEach(function (p) {
      p.elements.forEach(function (x) { if ((!x.statut && !x.table) || x.autres.length) raison(x, 'statut'); if (x.deux) raison(x, 'limite'); delete x.deux; delete x.commente; });
      // « Allergies non renseignées » en gras, seul : une phrase du DPI, pas un élément
      if (p.dit && p.elements.length) p.sens = 'contradiction';
    });
    return r;
  }
  /** Document « Antécédents obstétricaux » : la phrase du DPI, ou les lignes recopiées. */
  function lireObstetrique(doc) {
    var r = { sorte: 'obstetrique', pages: doc.pages, tronque: doc.lues.length < doc.pages, dit: '', sens: '', lignes: [], formes: [] };
    lignes(doc).forEach(function (l) {
      var t = propre([l.t, l.valeur, l.droite].filter(Boolean).join(' ')), z = !r.lignes.length && rien(t);
      if (z) { r.dit = t; r.sens = z; } else r.lignes.push(t);
      r.formes.push({ page: l.page, y: l.y, x: l.x, gras: l.gras, nature: z ? 'rien' : 'recopiée', t: l.t, valeur: l.valeur, droite: l.droite });
    });
    if (r.dit && r.lignes.length) r.sens = 'contradiction';
    return r;
  }
  /**
   * Rappel en tête du document des prescriptions (« Allergies … », « Antécédents médicaux : … ») : une seconde source, qui sert
   * seulement à contrôler la première. → [{ intitule, texte }]
   */
  function lireRappel(doc) {
    var r = [], c = null, p = doc.lues[0]; if (!p) return r;
    for (var l of p.lignes) {
      var y = l.y / MM; if (y < 41) continue;
      var b = bouts(l).filter(function (x) { return x.t.trim(); }); if (!b.length) continue;
      if (b.every(function (x) { return x.gras; }) || /suivis? infectieux/i.test(texte(b))) break;
      var g = b.filter(function (x) { return x.x < 50 * MM; }), v = b.filter(function (x) { return x.x >= 50 * MM; });
      if (g.length && /^(allergies?|aucune? |ant[ée]c[ée]dents?|pas d)/i.test(texte(g))) { c = { intitule: texte(g), texte: texte(v) }; r.push(c); }
      else if (c) c.texte = propre(c.texte + ' ' + texte(b));
    }
    return r;
  }
  /** Le titre d'un élément se retrouve-t-il dans le rappel ? true, false, ou null sans rappel. Comparé sans accent ni ponctuation. */
  function retrouve(titre, rappel) {
    if (!rappel || !rappel.length) return null; function n(s) { return ' ' + sansAccent(s).replace(/[^a-z0-9]+/g, ' ').trim() + ' '; }
    return n(rappel.map(function (x) { return x.intitule + ' ' + x.texte; }).join(' ')).indexOf(n(titre)) >= 0;
  }
  /**
   * Écarts entre une partie du document et le rappel écrit en tête des prescriptions : { reste: mots du rappel qu'aucun élément lu ne contient,
   * absents: titres introuvables dans le rappel, dit: phrase « aucune… » alors que des éléments sont lus }, ou null sans rappel.
   */
  function ecarts(elements, rappel, quoi) {
    function n(s) { return sansAccent(s).replace(/[^a-z0-9]+/g, ' ').trim(); }
    var l = (rappel || []).filter(function (c) { return n(c.intitule).indexOf(quoi) >= 0; }); if (!l.length) return null;
    var lu = ' ' + elements.map(function (e) { return n([e.titre, e.commentaire, e.famille].concat((e.cases || []).map(function (c) { return c.nom + ' ' + c.t; })).join(' ')); }).join(' ') + ' ';
    var vide = l.filter(function (c) { return /non renseign|^aucun|^pas d/.test(n(c.intitule)); });
    return { reste: l.filter(function (c) { return (n(c.texte).match(/[a-z]{4,}/g) || []).some(function (w) { return lu.indexOf(' ' + w + ' ') < 0; }); }).map(function (c) { return c.texte; }),
      absents: elements.filter(function (e) { return !retrouve(e.titre, l); }).map(function (e) { return e.titre; }), dit: elements.length && vide.length === l.length ? vide[0].intitule : '' };
  }
  /** Un mot du titre au moins (quatre lettres ou plus) se retrouve-t-il dans le rappel ? */
  function partage(titre, rappel) { return (sansAccent(titre).match(/[a-z]{4,}/g) || []).some(function (w) { return retrouve(w, rappel); }); }
  function lire(sorteDoc, doc) { return sorteDoc === 'allergies' ? lireAllergies(doc) : lireObstetrique(doc); }
  return { RAISONS: RAISONS, sorte: sorte, lire: lire, lireAllergies: lireAllergies, lireObstetrique: lireObstetrique, lireRappel: lireRappel, retrouve: retrouve, partage: partage, ecarts: ecarts };
});
