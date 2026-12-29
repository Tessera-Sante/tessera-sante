// SPDX-License-Identifier: EUPL-1.2
/*
 * Essai de la comparaison du contenu des documents entre deux sauvegardes (0.182.0). La sauvegarde du DPI remplace la
 * précédente sur le poste : on fait donc un premier relevé, gardé en mémoire, puis un second après l'arrivée de la suivante.
 * Le bilan que l'on peut transmettre ne contient que des nombres et des formes de lignes : ni patient, ni professionnel, ni
 * médicament, ni date, ni dose. Un mot n'y est écrit que s'il appartient à la liste fixe (masque.js, prescriptions.js), et une
 * forme de ligne que si elle se trouve chez trois patients au moins.
 */
(function (root, fabrique) {
  if (typeof module === 'object' && module.exports) module.exports = fabrique(require('./pdf-lecture.js'), require('./masque.js'), require('./prescriptions-lecture.js'), require('./prescriptions.js'), require('../pdf-assemblage.js'));
  else { var A = root.SIC.analyseDpi; A.comparaison = fabrique(A.pdf, A.masque, root.SIC.prescriptionsDpi, A.prescriptions, root.SIC.pdfAssemblage); }
})(typeof self !== 'undefined' ? self : this, function (P, M, R, B, I) {
  'use strict';
  var COMMUN = 3, PAGES = 200, TAILLE_MAX = 60 * 1024 * 1024, FORMES = 15, EXEMPLES = 40;
  var ETATS = {
    octets: 'fichier strictement identique', texte: 'fichier refait, texte identique', edition: 'seule une ligne d’édition a changé (date d’impression, numéro de page)',
    nombres: 'seuls des nombres ou des dates ont changé', ordre: 'mêmes textes, dans un autre ordre', contenu: 'texte changé',
    image: 'changé, sans texte à comparer (document numérisé)', autre: 'changé, dans un format qui n’est pas un PDF', nonlu: 'changé, non lu (protégé, abîmé ou trop volumineux)'
  };
  var VERDICTS = { juste: 'comparaison juste', manque: 'un changement manque', trop: 'des changements montrés n’en sont pas', autre: 'autre erreur' };

  function norme(s) { return String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); }
  function gabarit(t) { return norme(t).replace(/\d+/g, '9'); }
  function edition(t) { return /imprim|edit(?:e|ion)|genere|extrait|\bpages? *\d|^\s*\d+ *\/ *\d+\s*$/.test(norme(t)); }
  function pluriel(n, s, p) { return n + ' ' + (n > 1 ? p || s + 's' : s); }

  /** Place d'un fichier dans la sauvegarde : { ipp, nom, sejour, sorte, fichier }, ou null s'il n'est pas dans le dossier d'un patient. */
  function situer(chemin) {
    var c = chemin.split('/');
    for (var i = 0; i < c.length - 1; i++) {
      var m = /^(.*\p{L}.*)_(\d{3,})$/u.exec(c[i]); if (!m || /^uf_/i.test(c[i])) continue;
      var j = i + 1, sejour = j < c.length - 1 && /^\d{5,}$/.test(c[j]) ? c[j++] : '';
      return { ipp: m[2], nom: m[1].replace(/_/g, ' '), sejour: sejour, sorte: c.length - 1 > j ? c[j].toLowerCase() : '', fichier: c.slice(j + (c.length - 1 > j ? 1 : 0)).join('/') };
    }
    return null;
  }
  function extension(n) { var m = /\.([a-z0-9]{1,5})$/i.exec(n); return m ? m[1].toLowerCase() : ''; }
  async function empreinte(o) { return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', o)), function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); }

  /** Lit tous les documents des patients. Rien d'autre que le texte et l'empreinte n'est gardé. */
  async function relever(fichiers, options) {
    var o = options || {}, vus = new Set(), r = { quand: Date.now(), docs: [], total: 0, doubles: 0, coupe: false }, l = [];
    fichiers.forEach(function (f) { var s = situer(f.chemin); if (s && !/^(js|css|html?|properties|png|gif|ico)$/.test(extension(s.fichier))) l.push({ f: f, s: s }); });
    r.total = l.length; var debut = Date.now();
    for (var x of l) {
      if (o.arret && o.arret()) { r.coupe = true; break; }
      var s = x.s, d = { cle: [s.ipp, s.sejour, s.sorte, s.fichier].join('/'), ipp: s.ipp, nom: s.nom, sejour: s.sejour, sorte: s.sorte, fichier: s.fichier, ext: extension(s.fichier), taille: x.f.taille, date: x.f.date, lire: x.f.lire, erreur: '', unites: null, pages: 0, impression: '', duree: 0 }, t0 = Date.now();
      if (vus.has(d.cle)) { r.doubles++; continue; } vus.add(d.cle);
      if (d.taille > TAILLE_MAX) d.erreur = 'trop volumineux';
      else try {
        var octets = await x.f.lire(); d.taille = octets.length; d.empreinte = await empreinte(octets);
        if (d.ext === 'pdf') { await lirePdf(d, octets, x.f.chemin); d.duree = Date.now() - t0; await essayer(d, octets); }
      } catch (e) { d.erreur = d.erreur || 'illisible'; }
      r.docs.push(d); if (o.avancer) await o.avancer(r.docs.length, l.length);
    }
    r.duree = Date.now() - debut; return r;
  }
  async function lirePdf(d, octets, chemin) {
    var pdf; try { pdf = await P.lire(octets, { pages: PAGES }); } catch (e) { d.erreur = 'abîmé ou illisible'; return; }
    if (!pdf.chiffre && !pdf.lues.length) { d.erreur = 'abîmé ou illisible'; return; }
    d.pages = pdf.pages; d.logiciel = M.masquer(pdf.createur || pdf.producteur || '', 60); if (pdf.chiffre) { d.erreur = 'protégé par mot de passe'; return; }
    d.lettres = pdf.lues.some(function (p) { return p.illisible > 0.02; }); d.long = pdf.pages > PAGES; d.unites = [];
    pdf.lues.forEach(function (p, i) { p.lignes.forEach(function (l) { l.seg.forEach(function (s) { if (s.t) d.unites.push({ t: s.t, page: i + 1, y: Math.round(l.y), zone: l.y < p.hauteur * 0.12 ? 'en haut' : l.y > p.hauteur * 0.9 ? 'en bas' : 'au milieu' }); }); }); });
    if (R.estPrescriptions(chemin)) try { d.prescriptions = R.lireDocument(pdf).prescriptions.map(function (p) { var c = p.evenements.filter(function (e) { return /cree/.test(norme(e.quoi)); })[0]; return { titre: p.titre, texte: p.texte, creee: c ? c.date + ' ' + c.heure : '' }; }); } catch (e) { /* laissé sans lecture */ }
  }
  /** Le document peut-il être réuni aux autres pour l'impression ? */
  async function essayer(d, octets) { try { var r = await I.assembler([{ octets: octets, mention: 'Essai' }]); d.impression = r.refus.length ? r.refus[0].raison : r.pages === d.pages || d.erreur ? 'oui' : 'nombre de pages différent'; } catch (e) { d.impression = 'erreur imprévue'; } }

  /** Écarts entre deux listes de textes : { etat, moins, plus, paires: [[avant, après]] }, sans les textes communs. */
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
  function lignes(l) { return new Set(l.map(function (u) { return u.page + '/' + u.y; })).size; }

  /** Rapproche deux relevés. Les patients absents de l'un des deux ne sont que comptés. */
  function comparer(a, b) {
    var pa = new Set(a.docs.map(function (d) { return d.ipp; })), pb = new Set(b.docs.map(function (d) { return d.ipp; })), avant = new Map(a.docs.map(function (d) { return [d.cle, d]; }));
    var r = { a: a, b: b, communs: 0, sortis: 0, entres: 0, paires: [], ajoutes: [], disparus: [], renommes: 0 };
    pa.forEach(function (x) { if (pb.has(x)) r.communs++; else r.sortis++; }); pb.forEach(function (x) { if (!pa.has(x)) r.entres++; });
    var seuls = []; b.docs.forEach(function (d) { if (!pa.has(d.ipp)) return; var c = avant.get(d.cle); if (c) { avant.delete(d.cle); r.paires.push(rapprocher(c, d)); } else seuls.push(d); });
    // Même document dont seuls les chiffres du nom ont changé : rapproché s'il n'y a qu'une possibilité de chaque côté
    function forme(d) { return [d.ipp, d.sejour, d.sorte, gabarit(d.fichier)].join('/'); } function ranger(l) { var m = new Map(); l.forEach(function (d) { var k = forme(d); if (!m.has(k)) m.set(k, []); m.get(k).push(d); }); return m; }
    var restes = Array.from(avant.values()).filter(function (d) { return pb.has(d.ipp); }), ma = ranger(restes), mb = ranger(seuls);
    mb.forEach(function (l, k) { var c = ma.get(k); if (c && c.length === 1 && l.length === 1) { r.renommes++; var p = rapprocher(c[0], l[0]); p.renomme = true; r.paires.push(p); ma.delete(k); } else r.ajoutes = r.ajoutes.concat(l); });
    ma.forEach(function (l) { r.disparus = r.disparus.concat(l); }); return r;
  }
  function rapprocher(a, b) {
    var p = { a: a, b: b, etat: '', ecarts: null };
    if (a.empreinte && a.empreinte === b.empreinte) p.etat = 'octets'; else if (a.erreur || b.erreur) p.etat = 'nonlu'; else if (b.ext !== 'pdf') p.etat = 'autre';
    else if (!a.unites.length || !b.unites.length) p.etat = 'image'; else { p.ecarts = ecarts(a.unites, b.unites); p.etat = p.ecarts.etat; }
    return p;
  }
  /** Documents à montrer pour contrôle : les textes changés d'abord, en variant les sortes. */
  function exemples(c) {
    var rang = { contenu: 0, nombres: 1, ordre: 2, edition: 3 }, vus = new Map(), l = c.paires.filter(function (p) { return p.ecarts && rang[p.etat] !== undefined; });
    l.forEach(function (p) { var k = p.etat + '/' + gabarit(p.b.fichier), n = vus.get(k) || 0; p.tour = n; vus.set(k, n + 1); });
    return l.sort(function (x, y) { return x.tour - y.tour || rang[x.etat] - rang[y.etat]; }).slice(0, EXEMPLES);
  }

  // ---- Bilan
  function nomsDe(d) { var r = Object.create(null); (d.nom.match(/[\p{L}\p{M}]+/gu) || []).forEach(function (w) { if (w.length > 1) r[norme(w)] = 1; }); return r; }
  function noter(m, k, ipp) { var x = m.get(k); if (!x) m.set(k, x = { n: 0, chez: new Set() }); x.n++; x.chez.add(ipp); }
  function tri(m) { return Array.from(m).sort(function (a, b) { return b[1].n - a[1].n || (a[0] < b[0] ? -1 : 1); }); }
  function milieu(l) { if (!l.length) return 0; l = l.slice().sort(function (a, b) { return a - b; }); return l[Math.floor(l.length / 2)]; }
  /** Noms de documents lisibles : ceux du logiciel, présents chez trois patients au moins ; les documents du patient ne sont jamais nommés. */
  function nommer(releves) {
    var chez = new Map(), noms = Object.create(null); releves.forEach(function (r) { r.docs.forEach(function (d) { var k = d.sorte + '/' + d.fichier.replace(/\d+/g, '9'); if (!chez.has(k)) chez.set(k, new Set()); chez.get(k).add(d.ipp); Object.assign(noms, nomsDe(d)); }); });
    return function (d) {
      var sorte = /^(autres|documents|fiches)$/.test(d.sorte) ? d.sorte : 'autre dossier', f = d.fichier.replace(/\d+/g, '9');
      if (sorte === 'documents') return 'documents du patient (' + (d.ext || 'sans extension') + ')';
      var sur = chez.get(d.sorte + '/' + f).size >= COMMUN && !f.split(/[^\p{L}\p{M}]+/u).some(function (w) { return noms[norme(w)]; });
      return sorte + '/' + (sur ? f : M.masquer(f, 80));
    };
  }
  /** Bilan transmissible. `c` : résultat de `comparer`, ou null après le premier relevé ; `verdicts` : Map(paire → clé de VERDICTS) ; `reponses` : [question, réponse]. */
  function bilan(a, c, verdicts, reponses, version, navigateur) {
    var L = [], b = c ? c.b : a, nom = nommer(c ? [a, b] : [a]); function dire(t) { L.push(t || ''); }
    function parSorte(l, cle) { var m = new Map(); l.forEach(function (x) { var k = nom(cle(x)); if (!m.has(k)) m.set(k, []); m.get(k).push(x); }); return Array.from(m).sort(function (x, y) { return x[0] < y[0] ? -1 : 1; }); }
    function bloc(titre, m, max, min) { var l = tri(m).filter(function (e) { return e[1].chez.size >= (min || 1); }); if (!l.length) return; dire('    ' + titre); l.slice(0, max).forEach(function (e) { dire('      ' + e[0] + ' : ' + e[1].n + ' (' + pluriel(e[1].chez.size, 'patient') + ')'); }); if (l.length > max) dire('      … et ' + (l.length - max) + ' autres formes'); }
    dire('ESSAI : COMPARER LE CONTENU DES DOCUMENTS DU DPI'); dire('Tessera ' + version + (navigateur ? ', ' + navigateur : '')); dire('Nombres et formes de lignes seulement : [texte] remplace un mot, 9 un nombre, [date] une date.');
    dire(); dire('RELEVÉS'); [a].concat(c ? [b] : []).forEach(function (r, i) {
      dire('  Relevé ' + (i + 1) + ' : ' + pluriel(new Set(r.docs.map(function (d) { return d.ipp; })).size, 'patient') + ', ' + pluriel(r.docs.length, 'document') + ' sur ' + r.total + (r.coupe ? ' (arrêté avant la fin)' : '') + ', ' + Math.round(r.docs.reduce(function (n, d) { return n + d.taille; }, 0) / 1048576) + ' Mo, lu en ' + Math.round(r.duree / 1000) + ' s' + (r.doubles ? ' ; ' + r.doubles + ' en double, écartés' : ''));
    });
    if (c) dire('  Temps entre les deux relevés : ' + Math.max(0, Math.round((b.quand - a.quand) / 3600000)) + ' h ; entre les fichiers les plus récents : ' + Math.round((recent(b) - recent(a)) / 3600000) + ' h');
    dire(); dire('DOCUMENTS (dernier relevé)');
    parSorte(b.docs, function (d) { return d; }).forEach(function (e) {
      var l = e[1], pdfs = l.filter(function (d) { return d.ext === 'pdf'; }), err = new Map(), refus = new Map(), log = new Map(); l.forEach(function (d) { if (d.erreur) noter(err, d.erreur, d.ipp); if (d.impression && d.impression !== 'oui') noter(refus, d.impression, d.ipp); if (d.logiciel) noter(log, d.logiciel, d.ipp); });
      dire('  ' + e[0] + ' : ' + l.length + ' (' + pluriel(new Set(l.map(function (d) { return d.ipp; })).size, 'patient') + '), taille courante ' + Math.max(1, Math.round(milieu(l.map(function (d) { return d.taille; })) / 1024)) + ' Ko');
      if (pdfs.length) dire('    Pages : ' + milieu(pdfs.map(function (d) { return d.pages; })) + ' en général, ' + pdfs.reduce(function (n, d) { return Math.max(n, d.pages); }, 0) + ' au plus ; sans texte (numérisés) : ' + pdfs.filter(function (d) { return d.unites && !d.unites.length; }).length + ' ; lettres illisibles : ' + pdfs.filter(function (d) { return d.lettres; }).length + ' ; lecture : ' + milieu(pdfs.map(function (d) { return d.duree; })) + ' ms en général, ' + pdfs.reduce(function (n, d) { return Math.max(n, d.duree); }, 0) + ' ms au plus');
      if (pdfs.length) dire('    Réunis pour l’impression : ' + pdfs.filter(function (d) { return d.impression === 'oui'; }).length + ' sur ' + pdfs.length);
      bloc('Refusés pour l’impression :', refus, 10); bloc('Non lus :', err, 10); bloc('Produits par :', log, 4, COMMUN);
    });
    if (c) comparaison();
    if (reponses && reponses.length) { dire(); dire('ESSAI D’IMPRESSION'); reponses.forEach(function (r) { dire('  ' + r[0] + ' : ' + r[1]); }); }
    return L.join('\n') + '\n';

    function recent(r) { return r.docs.reduce(function (n, d) { return Math.max(n, d.date || 0); }, 0); }
    function comparaison() {
      dire(); dire('RAPPROCHEMENT'); dire('  Patients : ' + c.communs + ' dans les deux, ' + c.sortis + ' sortis, ' + c.entres + ' entrés');
      dire('  Documents des patients communs : ' + (c.paires.length - c.renommes) + ' de même nom, ' + c.renommes + ' de même nom aux chiffres près, ' + c.ajoutes.length + ' ajoutés, ' + c.disparus.length + ' disparus');
      function dates(l) { return l.filter(function (p) { return p.a.date === p.b.date; }).length + ' sur ' + l.length; }
      dire('  Date du fichier restée la même : ' + dates(c.paires.filter(function (p) { return p.etat === 'octets'; })) + ' pour les fichiers identiques, ' + dates(c.paires.filter(function (p) { return p.etat !== 'octets'; })) + ' pour les fichiers changés');
      parSorte(c.ajoutes, function (d) { return d; }).forEach(function (e) { dire('    ajoutés, ' + e[0] + ' : ' + e[1].length); }); parSorte(c.disparus, function (d) { return d; }).forEach(function (e) { dire('    disparus, ' + e[0] + ' : ' + e[1].length); });
      dire(); dire('CE QUI A CHANGÉ, PAR SORTE DE DOCUMENT');
      parSorte(c.paires, function (p) { return p.b; }).forEach(function (e) {
        var n = new Map(), nb = new Map(), moins = new Map(), plus = new Map(), touchees = [], parts = []; dire('  ' + e[0] + ' : ' + pluriel(e[1].length, 'document comparé', 'documents comparés'));
        e[1].forEach(function (p) {
          noter(n, p.etat, p.b.ipp); if (!p.ecarts) return; var x = p.ecarts, noms = nomsDe(p.b), k = lignes(x.plus.concat(x.paires.map(function (y) { return y[1]; })));
          function forme(u) { return u.zone + ' : ' + B.forme(u.t, null, noms); }
          if (p.etat === 'contenu') { touchees.push(k + lignes(x.moins)); parts.push(Math.round(100 * k / Math.max(1, lignes(p.b.unites)))); }
          x.paires.forEach(function (y) { noter(nb, forme(y[1]), p.b.ipp); }); x.moins.forEach(function (u) { noter(moins, forme(u), p.b.ipp); }); x.plus.forEach(function (u) { noter(plus, forme(u), p.b.ipp); });
        });
        Object.keys(ETATS).forEach(function (k) { if (n.has(k)) dire('    ' + ETATS[k] + ' : ' + n.get(k).n); });
        if (touchees.length) dire('    Texte changé : ' + pluriel(milieu(touchees), 'ligne touchée', 'lignes touchées') + ' en général, ' + Math.max.apply(null, touchees) + ' au plus ; part du document : ' + milieu(parts) + ' % en général');
        bloc('Lignes dont seuls les nombres changent (3 patients au moins) :', nb, FORMES, COMMUN); bloc('Lignes disparues (3 patients au moins) :', moins, FORMES, COMMUN); bloc('Lignes ajoutées (3 patients au moins) :', plus, FORMES, COMMUN);
      });
      prescriptions();
      if (verdicts && verdicts.size) { var v = new Map(); verdicts.forEach(function (k, p) { noter(v, ETATS[p.etat] + ', ' + VERDICTS[k], p.b.ipp); }); dire(); dire('CONTRÔLE À L’ÉCRAN'); tri(v).forEach(function (e) { dire('  ' + e[0] + ' : ' + e[1].n); }); }
    }
    /** Ce qui permet de reconnaître une même prescription d'une sauvegarde à l'autre. */
    function prescriptions() {
      var n = { docs: 0, pareil: 0, texte: 0, titre: 0, plus: 0, moins: 0, doubles: 0, sans: 0 };
      c.paires.forEach(function (p) {
        if (!p.a.prescriptions || !p.b.prescriptions) return; n.docs++; var reste = p.a.prescriptions.slice(), l = p.b.prescriptions.slice(), t = new Set();
        l.forEach(function (x) { if (t.has(x.titre)) n.doubles++; t.add(x.titre); if (!x.creee) n.sans++; });
        [['pareil', function (x, y) { return x.titre === y.titre && x.texte === y.texte && x.creee === y.creee; }], ['texte', function (x, y) { return x.titre === y.titre && x.creee && x.creee === y.creee; }], ['titre', function (x, y) { return x.titre === y.titre; }]].forEach(function (g) {
          l = l.filter(function (x) { var i = reste.findIndex(function (y) { return g[1](x, y); }); if (i < 0) return true; reste.splice(i, 1); n[g[0]]++; return false; });
        });
        n.plus += l.length; n.moins += reste.length;
      });
      if (!n.docs) return; dire(); dire('PRESCRIPTIONS (' + pluriel(n.docs, 'document comparé', 'documents comparés') + ')');
      dire('  Identiques : ' + n.pareil); dire('  Même nom et même date de création, texte changé : ' + n.texte); dire('  Même nom, autre date de création : ' + n.titre); dire('  Ajoutées : ' + n.plus + ' ; disparues : ' + n.moins); dire('  Nom présent plusieurs fois chez le même patient : ' + n.doubles + ' ; sans date de création lue : ' + n.sans);
    }
  }
  return { relever: relever, comparer: comparer, ecarts: ecarts, situer: situer, exemples: exemples, bilan: bilan, ETATS: ETATS, VERDICTS: VERDICTS };
});
