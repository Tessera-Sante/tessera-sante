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
 * Confirmé ») ; puis « Manifestation / Commentaire » et le texte saisi.
 */
(function (root, fabrique) {
  if (typeof module === 'object' && module.exports) module.exports = fabrique();
  else (root.SIC = root.SIC || {}).antecedentsDpi = fabrique();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var MM = 72 / 25.4, ENTETE = 42, DROITE = 150, VALEUR = 28, INTERLIGNE = 6.5;   // mm
  var RAISONS = {
    statut: 'statut absent ou inconnu', famille: 'famille non précisée dans le DPI', limite: 'peut-être deux éléments collés', ligne: 'ligne à la place inattendue', coupe: 'coupé par un changement de page'
  };
  function sansAccent(s) { return String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); }
  function propre(s) { return String(s).replace(/<br\s*\/?>/gi, ' ').replace(/(\p{L})¿(?=\p{L})/gu, '$1’').replace(/\s+/g, ' ').trim(); }
  function sorte(chemin) { var n = sansAccent(String(chemin).split('/').pop()); return /^allergies?_et_antecedents?.*\.pdf$/.test(n) ? 'allergies' : /^antecedents?_obstetri.*\.pdf$/.test(n) ? 'obstetrique' : ''; }
  function bouts(l) { return [].concat.apply([], l.seg.map(function (s) { return s.bouts || [{ x: s.x, fin: s.x + s.t.length * s.corps * 0.5, t: s.t, corps: s.corps, gras: s.gras }]; })); }
  function texte(l) { var r = '', f = null; l.forEach(function (b) { if (r && !/\s$/.test(r) && !/^\s/.test(b.t) && (b.x - f) / (b.corps || 9) > 0.14) r += ' '; r += b.t; f = b.fin; }); return propre(r); }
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
        r.push({ page: ip + 1, y: y, x: b[0].x / MM, t: texte(i.length ? i : g), intitule: i.length > 0, valeur: texte(v), gras: g.length > 0 && g.every(function (x) { return x.gras; }), droite: d.map(function (x) { return propre(x.t); }).join(' ') });
      });
    });
    return r;
  }
  /** Phrase du DPI qui dit qu'il n'y a rien : 'aucun' (le DPI le dit), 'nonRenseigne' ou ''. */
  function rien(t) { var n = sansAccent(t); return /\bnon renseigne|\binconnue?s?\b|\bnon connue?s?\b/.test(n) && /allergi|antecedent/.test(n) ? 'nonRenseigne' : /^(aucune?|pas d)/.test(n) && /allergi|antecedent/.test(n) ? 'aucun' : ''; }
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
    var r = { sorte: 'allergies', pages: doc.pages, tronque: doc.lues.length < doc.pages, allergies: partie(), antecedents: partie(), horsTexte: [], formes: [] }, P = null, fam = null, e = null, fin = null, statuts = [];
    function partie() { return { trouvee: false, dit: '', sens: '', elements: [] }; }
    function raison(x, z) { if (x.raisons.indexOf(z) < 0) x.raisons.push(z); }
    lignes(doc).forEach(function (l) {
      var n = sansAccent(l.t), nature;
      if (l.droite && P) statuts.push({ page: l.page, y: l.y, t: l.droite, p: P }); else if (l.droite) r.horsTexte.push(l.droite);
      if (!l.t && !l.valeur) nature = 'statut';
      else if (l.x > 60 && /^(allergies|antecedents)$/.test(n)) { P = r[n]; P.trouvee = true; fam = null; e = null; nature = 'partie'; }
      else if (!P) { r.horsTexte.push(l.t); nature = 'inconnue'; }
      else if (!e && rien(l.t)) { P.dit = propre(P.dit + ' ' + l.t); P.sens = rien(l.t); nature = 'rien'; }
      else if (l.intitule) { nature = 'intitulé'; if (e) { e.commente = true; e.commentaire = propre(e.commentaire + ' ' + l.valeur); } else r.horsTexte.push(propre(l.t + ' ' + l.valeur)); }
      else if (l.x >= VALEUR && l.x < 60 && !l.gras) { nature = 'suite du commentaire'; if (e && e.commente) e.commentaire = propre(e.commentaire + ' ' + l.t); else if (e) { e.commentaire = propre(e.commentaire + ' ' + l.t); raison(e, 'ligne'); } else r.horsTexte.push(l.t); }
      else if (!l.gras && (n === 'null' || (l.t.length < 60 && l.t === l.t.toUpperCase() && /\p{L}{3}/u.test(l.t)))) { fam = n === 'null' ? '' : l.t; e = null; nature = 'famille'; }
      else if (l.gras && l.x < VALEUR) {
        // Titre sur plusieurs lignes : même page, juste dessous, et rien d'autre entre les deux
        var suite = e && !e.commente && fin && fin.page === l.page && l.y - fin.y < INTERLIGNE; nature = suite ? 'suite de l’élément' : 'élément';
        if (suite) e.titre = propre(e.titre + ' ' + l.t); else { e = { famille: fam || '', titre: l.t, statut: '', certitude: '', autres: [], commentaire: '', page: l.page, y: l.y, raisons: [] }; if (fam === '') raison(e, 'famille'); P.elements.push(e); }
        fin = l;
      } else if (e) { nature = 'inconnue'; e.commentaire = propre(e.commentaire + ' ' + l.t); raison(e, 'ligne'); }
      else { nature = 'inconnue'; r.horsTexte.push(l.t); }
      if (e && l.page > e.page && nature !== 'élément') raison(e, 'coupe');
      r.formes.push({ page: l.page, y: l.y, x: l.x, gras: l.gras, nature: nature, t: l.t, valeur: l.valeur, droite: l.droite });
    });
    // Statut : écrit à droite, à hauteur du titre ou juste au-dessus ; il va au dernier élément commencé à cette hauteur
    statuts.forEach(function (s) {
      var c = s.p.elements.filter(function (x) { return x.page < s.page || (x.page === s.page && x.y - 3 <= s.y); }), x = c[c.length - 1];
      if (x && x.page === s.page) statut(x, s.t); else r.horsTexte.push(s.t);
    });
    [r.allergies, r.antecedents].forEach(function (p) {
      p.elements.forEach(function (x) { if (!x.statut || x.autres.length) raison(x, 'statut'); if (x.deux) raison(x, 'limite'); delete x.deux; delete x.commente; });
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
  function lire(sorteDoc, doc) { return sorteDoc === 'allergies' ? lireAllergies(doc) : lireObstetrique(doc); }
  return { RAISONS: RAISONS, sorte: sorte, lire: lire, lireAllergies: lireAllergies, lireObstetrique: lireObstetrique, lireRappel: lireRappel, retrouve: retrouve };
});
