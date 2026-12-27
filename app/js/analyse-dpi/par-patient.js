// SPDX-License-Identifier: EUPL-1.2
/*
 * Analyse de la sauvegarde du DPI, un dossier par patient (0.168.0, demande du porteur du 27 décembre 2026 : « filtrer uniquement
 * les données patients et laisser le reste »). Quand la sauvegarde est rangée ainsi
 *   NOMPRENOMneNOMDENAISSANCE_IPP / numéro de séjour / documents | autres | …
 * l'outil connaît l'identité de chaque patient (nom du dossier, fichiers de données) et peut comparer les patients entre eux :
 * - identité d'un patient (nom, adresse, proches, numéros) : toujours remplacée par [patient], partout ;
 * - dates, heures, âges, téléphones : remplacés par leur sorte ; nombres : [nombre], sauf s'ils sont communs aux patients ;
 * - noms de professionnels (« Saisi par… », « Dr… ») : remplacés par [professionnel] ;
 * - le reste est lisible seulement s'il est commun à plusieurs patients, avec le mot d'avant ou d'après : c'est alors un
 *   texte du logiciel, pas une donnée. Ce qui n'appartient qu'à un ou deux patients devient [texte].
 * Le contenu du dossier « documents » (courriers, documents numérisés) n'est ni ouvert ni décrit.
 */
(function (root, fabrique) {
  if (typeof module === 'object' && module.exports) module.exports = fabrique(require('./masque.js'), require('./analyse.js'));
  else { root.SIC = root.SIC || {}; var A = root.SIC.analyseDpi = root.SIC.analyseDpi || {}; A.parPatient = fabrique(A.masque, A.analyse); }
})(typeof self !== 'undefined' ? self : this, function (M, A) {
  'use strict';
  var COMMUN = 3, PART = 0.25, LIGNES = 160;
  var DOSSIER = /^(.*\p{L}.*)_(\d{3,})$/u, SEJOUR = /^\d{5,}$/, RACINE = '\u0000racine';
  var PRENOMS = Object.create(null);
  ('adele adrien agathe agnes alain albert alex alexandra alexandre alexis alice aline amandine amelie anais andre andree angelique anne annie anthony antoine arlette armelle arnaud arthur audrey aurelie aurelien axel baptiste beatrice benedicte benjamin benoit bernadette bernard bertrand brigitte bruno camille carine carole caroline catherine cecile cedric celine chantal charles charlotte chloe christelle christian christiane christine christophe claire claude claudine clement colette coralie corinne cyril damien daniel daniele danielle david deborah delphine denis denise didier dominique dorothee eddy edith eliane elisabeth elise elodie emilie emma emmanuel emmanuelle eric estelle etienne eva evelyne fabien fabienne fabrice fanny fatima felix florence florent florian france franck francois francoise frederic frederique gabriel gaelle genevieve georges geraldine gerard germaine ghislaine gilbert gilles gisele gregory guillaume guy helene henri herve hubert hugo ingrid irene isabelle jacqueline jacques jean jeanne jeannine jennifer jeremy jerome jessica joel joelle johanna jonathan jose joseph josette josiane jules julia julie julien juliette justine karine katia kevin laetitia laura laure laurence laurent lea lionel lisa louis louise luc lucas lucie lucien lucienne ludovic lydie madeleine magali manon marc marcel marcelle margaux marie marina marine marion marthe martin martine mathieu mathilde matthieu maud maurice maxime melanie melissa michel micheline michele michelle mickael mireille mohamed monique morgane muriel myriam nadege nadia nadine nathalie nathan nicolas nicole noemie noel odette odile olivia olivier pascal pascale patrice patricia patrick paul paulette pauline philippe pierre pierrette quentin raphael raymond raymonde regine regis remi remy renaud rene renee richard robert roger roland romain roselyne sabine sabrina samuel sandra sandrine sarah sebastien serge severine simon simone solange sonia sophie stephane stephanie suzanne sylvain sylvie tanguy theo therese thibault thierry thomas tiphaine valentin valerie vanessa veronique victor vincent virginie viviane xavier yann yannick yolande yves yvette yvonne zoe').split(' ').forEach(function (x) { PRENOMS[x] = 1; });
  function norme(s) { return M.cle(s); }
  function ajouter(m, k, u) { var s = m.get(k); if (!s) m.set(k, s = new Set()); s.add(u); }

  /** Dossiers de patients reconnus : { patients: Map(dossier → identité), rang } ; null si la sauvegarde n'est pas rangée ainsi. */
  function reconnaitre(fichiers) {
    for (var rang = 0; rang < 4; rang++) {
      var vus = new Map();
      fichiers.forEach(function (f) {
        var p = f.chemin.split('/'), m = p.length > rang + 1 && DOSSIER.exec(p[rang].normalize('NFC')); if (!m || (p.length > rang + 2 && !SEJOUR.test(p[rang + 1]))) return;
        var i = vus.get(p[rang]); if (!i) vus.set(p[rang], i = identite(m[1], m[2])); if (p.length > rang + 2) i.nombres.add(p[rang + 1]);
      });
      if (vus.size >= COMMUN) return { patients: vus, rang: rang };
    }
    return null;
  }
  function identite(nom, ipp) {
    var i = { mots: new Set(), nombres: new Set([ipp]) }, m = /^(.+?\p{Lu}[^\p{Lu}\p{Ll}]*)n[ée]{1,2}(\p{Lu}.*)$/u.exec(nom) || [0, nom, ''];
    [nom, m[1], m[2]].forEach(function (t) { mettre(i, t); mettre(i, t.replace(/[_\s'’-]+/g, '')); });
    // « DUPONTJEAN » né « DUPONT » : le prénom est ce qui reste
    var n = norme(m[1]).replace(/[_\s'’-]+/g, ''), d = norme(m[2]).replace(/[_\s'’-]+/g, ''); if (d && n.indexOf(d) === 0 && n.length - d.length > 1) i.mots.add(n.slice(d.length));
    return i;
  }
  function mots(t) { return String(t).normalize('NFC').match(/[\p{L}\p{M}]+/gu) || []; }
  function mettre(i, t) { mots(t).forEach(function (x) { var n = norme(x); if (n.length > 1 && !/^(de|du|des|la|le|les|et|ne|nee)$/.test(n)) i.mots.add(n); }); }

  // ---- Fichiers « .js » de données : affectations « var nom = valeur; » lues sans être exécutées
  function lireValeur(L) {
    var t = L.t, r, c, q; blancs(L); c = t[L.p];
    if (c === "'" || c === '"') { q = c; r = ''; for (L.p++; L.p < t.length && t[L.p] !== q; L.p++) { if (t[L.p] !== '\\') { r += t[L.p]; continue; } c = t[++L.p]; if (c === 'u' || c === 'x') { var n = c === 'u' ? 4 : 2, h = t.substr(L.p + 1, n); if (/^[0-9a-f]+$/i.test(h)) { r += String.fromCharCode(parseInt(h, 16)); L.p += n; } } else r += { n: '\n', r: '', t: ' ' }[c] !== undefined ? { n: '\n', r: '', t: ' ' }[c] : c; } L.p++; return r; }
    if (c === '[') { r = []; for (L.p++; ;) { blancs(L); if (L.p >= t.length) return r; if (t[L.p] === ']') { L.p++; return r; } if (t[L.p] === ',') { L.p++; continue; } avancer(L, function () { r.push(lireValeur(L)); }); } }
    if (c === '{') { r = {}; for (L.p++; ;) { blancs(L); if (L.p >= t.length) return r; if (t[L.p] === '}') { L.p++; return r; } if (t[L.p] === ',') { L.p++; continue; } avancer(L, function () { var k = /["']/.test(t[L.p]) ? lireValeur(L) : nu(L); blancs(L); if (t[L.p] === ':') { L.p++; r[' ' + k] = lireValeur(L); } }); } }
    r = nu(L); return r === 'null' || r === 'undefined' ? null : r;
  }
  function avancer(L, f) { var p = L.p; if (++L.n > 200) throw new Error('trop imbriqué'); f(); L.n--; if (L.p === p) L.p++; }
  function nu(L) { var m = /^[^\s,;:\[\]{}'"]+/.exec(L.t.slice(L.p, L.p + 200)); if (!m) return ''; L.p += m[0].length; return m[0]; }
  function blancs(L) { for (;;) { while (L.p < L.t.length && /\s/.test(L.t[L.p])) L.p++; if (L.t.substr(L.p, 2) === '//') { L.p = L.t.indexOf('\n', L.p); if (L.p < 0) L.p = L.t.length; } else if (L.t.substr(L.p, 2) === '/*') { L.p = L.t.indexOf('*/', L.p) + 2; if (L.p < 2) L.p = L.t.length; } else return; } }
  /** Feuilles d'un fichier de données : [{ chemin, v, rang }] ; `rang` : la ligne de premier niveau, pour savoir de quel patient on parle. */
  function lireDonnees(t) {
    var r = [], re = /(?:^|[;\n\r{])\s*(?:var\s+|let\s+|const\s+)?([A-Za-z_$][\w$.]*(?:\[\w*\])?)\s*=\s*(?=['"\[{\d\-tfn])/g, m, L = { t: t, p: 0, n: 0 }, lignes = 0;
    function descendre(v, chemin, rang) {
      if (Array.isArray(v)) { var indexe = v.some(function (x) { return x === null || typeof x !== 'object'; }); v.forEach(function (x, i) { descendre(x, chemin.concat(indexe ? '#' + (i + 1) : '[]'), chemin.length === 1 && !indexe ? ++lignes : rang); }); }
      else if (v && typeof v === 'object') Object.keys(v).forEach(function (k) { descendre(v[k], chemin.concat(k.slice(1)), rang); });
      else r.push({ chemin: chemin, v: v === null ? '' : String(v).replace(/<[^>]*>/g, ' ').trim(), rang: rang });
    }
    if (/^\s*\[/.test(t)) { try { descendre(lireValeur(L), ['(liste)'], 0); } catch (e) { return null; } return r.length ? r : null; }
    while ((m = re.exec(t))) { L.p = re.lastIndex; L.n = 0; try { descendre(lireValeur(L), [m[1]], 0); } catch (e) { return r.length ? r : null; } re.lastIndex = Math.max(re.lastIndex, L.p); }
    return r.length ? r : null;
  }

  // ---- Texte → suite de jetons : { s: sorte, t: texte } ; sortes : mot, nombre, signe, ou une sorte masquée entre crochets
  var JETONS = /[\w.+-]+@[\w.-]+\.\w+|(?:\+33\s?|0)\d(?:[ .-]?\d{2}){4}(?!\d)|(?<!\d)(?:\d{1,2}[\/.\-_]\d{1,2}[\/.\-_](?:\d{4}|\d{2})|\d{4}-\d{2}-\d{2})(?!\d)|(?<!\d)\d{1,2}\s?(?:h\s?\d{2}|:\d{2}(?::\d{2})?)(?!\d)|(?<![\d\/])\d{1,2}\/\d{2}(?![\d\/])|(?<!\d)\d{1,3}\s(?:ans|mois)(?!\p{L})|\p{N}+(?:[.,]\p{N}+)?|[\p{L}\p{M}]+|[^\p{L}\p{M}\p{N}]+/gu;
  function capitale(x) { return /^\p{Lu}/u.test(x); }
  function creer(patients) {
    var tous = new Map(), nombres = new Map(), pros = new Set(), lieux = new Set(), basses = new Map();
    function recenser() { tous.clear(); nombres.clear(); patients.forEach(function (i, k) { i.mots.forEach(function (x) { ajouter(tous, x, k); }); i.nombres.forEach(function (x) { nombres.set(x, k); }); }); }
    function minuscule(n) { var s = basses.get(n); return !!s && s.size >= COMMUN; }
    function estPatient(x) { var n = norme(x); if (!tous.has(n)) return false; if (capitale(x)) return n.length > 2 || x === x.toUpperCase(); return n.length > 2 && !M.connu(n) && !minuscule(n); }
    /** Mots vus en minuscules : un mot jamais écrit ainsi, chez aucun patient, peut être un nom. */
    function apprendre(t, u) { mots(t).forEach(function (x) { if (!capitale(x)) ajouter(basses, norme(x), u); }); }
    function nomPossible(x) { return capitale(x) && x.length > 1 && !M.connu(x) && !minuscule(norme(x)); }
    /** Nom d'une unité ou d'un service (« PSY_HC ») : pas un nom de personne, sauf s'il contient un prénom. */
    function lieu(t) { var w = mots(t); if (!w.some(function (x) { return PRENOMS[norme(x)]; })) w.forEach(function (x) { lieux.add(norme(x)); }); }
    /** Noms après « Saisi par », « Dr »… et autour d'un prénom courant. */
    function relever(t) {
      var re = /(?:^|[^\p{L}])(?:par|dr|docteur|pr|mme|mlle|monsieur|madame|m\.)\s*[.:]?\s*((?:[\p{L}'’\-]+\.?[ ,]*){1,4})/giu, m;
      while ((m = re.exec(t))) { var l = mots(m[1]), i; for (i = 0; i < l.length && nomPossible(l[i]); i++) pros.add(norme(l[i])); re.lastIndex = m.index + 1 + m[0].length - m[1].length; }
      var w = mots(t); w.forEach(function (x, i) { if (PRENOMS[norme(x)] && nomPossible(x)) { pros.add(norme(x)); [w[i - 1], w[i + 1]].forEach(function (y) { if (y && nomPossible(y) && y.length > 2) pros.add(norme(y)); }); } });
      // « DUPONT Marie » ou « Marie DUPONT » dans une phrase : un mot en capitales à côté d'un mot à majuscule
      (t.match(/[\p{L}\p{M}'’\-]+ (?=([\p{L}\p{M}'’\-]+))/gu) || []).forEach(function (x) { var a = x.trim(), b = t.slice(t.indexOf(x) + x.length).match(/^[\p{L}\p{M}'’\-]+/u); b = b ? b[0] : ''; if (a.length > 2 && b.length > 2 && nomPossible(a) && nomPossible(b) && (a === a.toUpperCase()) !== (b === b.toUpperCase())) [a, b].forEach(function (y) { mots(y).forEach(function (z) { if (z.length > 2) pros.add(norme(z)); }); }); });
      // « DUPONT Marie », seul dans sa case : deux à quatre mots qui ne sont jamais écrits en minuscules
      if (w.length > 1 && w.length < 5 && !/\p{N}|_/u.test(t) && w.every(function (x) { return nomPossible(x) && !lieux.has(norme(x)); })) w.forEach(function (x) { if (x.length > 2) pros.add(norme(x)); });
    }
    function typer(t) {
      var r = [];
      function poser(s, x) { var d = r[r.length - 1], e = r[r.length - 2]; if (s[0] === '[' && s !== '[date]' && s !== '[heure]') { if (d && d.s === s) return; if (e && e.s === s && d.s === 'signe' && /^[\s'’.,\-_]+$/.test(d.t)) { r.pop(); return; } } r.push({ s: s, t: x }); }
      (String(t).normalize('NFC').match(JETONS) || []).forEach(function (x) {
        if (/^[^\p{L}\p{M}\p{N}]/u.test(x) && !/^\+33/.test(x)) poser('signe', x.replace(/\s+/g, ' '));
        else if (x.indexOf('@') > 0) poser('[courriel]', x);
        else if (/^\p{N}/u.test(x) || /^\+33/.test(x)) {
          var c = x.replace(/\D/g, '');
          if (nombres.has(x)) poser('[numéro du patient]', x);
          else if (/^\d{1,2}([\/.\-_])\d{1,2}\1\d{2,4}$|^\d{1,2}\/\d{2}$|^\d{4}-\d{2}-\d{2}$/.test(x)) poser('[date]', x);
          else if (/^\d{1,2}\s?(h\s?\d{2}|:\d{2}(:\d{2})?)$/.test(x)) poser('[heure]', x);
          else if (/(ans|mois)$/.test(x)) poser('[âge]', x);
          else if (/^(\+33|0)/.test(x) && c.length >= 10) poser('[téléphone]', x);
          else if (/^1[5-9]\d{11}$/.test(x)) poser('[date en millisecondes]', x);
          else poser('nombre', x);
        } else if (estPatient(x)) poser('[patient]', x);
        else if (pros.has(norme(x)) && nomPossible(x) && !lieux.has(norme(x))) poser('[professionnel]', x);
        else poser('mot', x);
      });
      return r;
    }
    return { recenser: recenser, apprendre: apprendre, relever: relever, lieu: lieu, typer: typer, nomPossible: nomPossible, nombres: nombres, minuscule: minuscule, tous: tous, pros: pros };
  }

  // ---- Ce qui est commun aux patients
  function Commun() { this.vus = new Map(); this.unites = new Set(); }
  function cles(j) {
    var u = j.filter(function (x) { return x.s !== 'signe'; }), r = [];
    function n(x) { return !x ? '|' : x.s === 'mot' ? norme(x.t) : x.s === 'nombre' ? '#' : x.s; }
    u.forEach(function (x, i) { if (x.s === 'mot') r.push([x, [n(u[i - 1]) + '>' + n(x), n(x) + '<' + n(u[i + 1])]]); else if (x.s === 'nombre') r.push([x, [n(u[i - 1]) + '=' + x.t + '=' + n(u[i + 1])]]); });
    return r;
  }
  Commun.prototype.noter = function (j, u) { var c = this; c.unites.add(u); cles(j).forEach(function (x) { x[1].forEach(function (k) { ajouter(c.vus, k, u); }); }); };
  Commun.prototype.seuil = function () { return Math.max(COMMUN, Math.ceil(this.unites.size * PART)); };
  Commun.prototype.lisibles = function (j) { var c = this, s = c.seuil(), r = new Set(); cles(j).forEach(function (x) { if (x[1].some(function (k) { var v = c.vus.get(k); return v && v.size >= s; })) r.add(x[0]); }); return r; };

  // ---- Lecture
  async function analyser(fichiers, options, rec) {
    var o = options || {}, T = creer(rec.patients), docs = [], fait = 0, releve = { mode: 'patients', n: fichiers.length, patients: rec.patients.size, sejours: 0, taille: 0, familles: [], arrete: false, moments: new Map() }, sejours = new Set();
    for (var f of fichiers) {
      if (o.arret && o.arret()) { releve.arrete = true; break; }
      var p = f.chemin.split('/').slice(rec.rang), chezLui = rec.patients.has(p[0]) && p.length > 1, u = chezLui ? p[0] : RACINE, reste = chezLui ? p.slice(1) : p; releve.taille += f.taille || 0;
      if (f.date) { var h = Math.floor(f.date / 36e5) * 36e5; releve.moments.set(h, (releve.moments.get(h) || 0) + 1); }
      if (chezLui && SEJOUR.test(reste[0]) && reste.length > 1) { sejours.add(u + '/' + reste[0]); reste = ['[séjour]'].concat(reste.slice(1)); }
      var d = { u: u, dossier: reste.slice(0, -1).join('/'), nom: reste[reste.length - 1].normalize('NFC'), taille: f.taille || 0, libre: chezLui && /(^|\/)documents(\/|$)/i.test(reste.slice(0, -1).join('/')) };
      if (!d.libre) {
        if (d.taille > A.TAILLE_MAX) d.erreur = 'trop volumineux, laissé de côté';
        else try { d.lu = await A.lireDocument(await f.lire(), f.chemin); if (d.lu.texte && /^(js|json)$/.test(A.extension(d.nom))) { d.feuilles = lireDonnees(d.lu.texte); if (d.feuilles) d.lu.type = 'Données (.js)'; } delete d.lu.texte; } catch (e) { d.erreur = 'abîmé, protégé ou d’un format non pris en charge'; }
      }
      docs.push(d); fait++; if (o.avancer) await o.avancer(fait, fichiers.length);
    }
    releve.lus = fait; releve.sejours = sejours.size;
    identites(docs, rec.patients); T.recenser();
    // De quel patient parle une ligne d'un fichier commun : celui dont le numéro y figure
    function unite(d, textes, defaut) { if (d.u !== RACINE) return d.u; for (var t of textes) { var l = String(t).match(/\d+/g) || []; for (var n of l) if (T.nombres.has(n)) return T.nombres.get(n); } return defaut; }
    docs.forEach(function (d) {
      if (d.feuilles) { var g = new Map(); d.feuilles.forEach(function (x) { if (!g.has(x.rang)) g.set(x.rang, []); g.get(x.rang).push(x.v); }); d.feuilles.forEach(function (x) { if (x.u === undefined) { var l = g.get(x.rang); if (l.u === undefined) l.u = unite(d, l, RACINE); x.u = l.u; } T.apprendre(x.v, x.u); }); }
      else if (d.lu) lignes(d).forEach(function (l) { l.u = unite(d, l.seg.map(function (s) { return s.t; }), RACINE); l.seg.forEach(function (s) { T.apprendre(s.t, l.u); }); });
    });
    docs.forEach(function (d) { if (d.feuilles) d.feuilles.forEach(function (x) { if (/(UF|RM|unite|service|pole)/.test(x.chemin[x.chemin.length - 1])) T.lieu(x.v); }); });
    docs.forEach(function (d) { if (d.feuilles) d.feuilles.forEach(function (x) { T.relever(x.v); }); else if (d.lu) lignes(d).forEach(function (l) { l.seg.forEach(function (s) { T.relever(s.t); }); }); });
    // Familles : même emplacement et même nom de fichier, une fois l'identité, les dates et les numéros retirés
    var fam = new Map(), partout = new Map();
    docs.forEach(function (d) {
      var ext = A.extension(d.nom), nom = T.typer(ext ? d.nom.slice(0, -ext.length - 1) : d.nom), forme = nom.map(function (x) { return x.s === 'signe' || x.s === 'mot' ? x.t : x.s === 'nombre' ? '[nombre]' : x.s; }).join(''), k = d.libre ? d.dossier : d.dossier + '/' + norme(forme) + '.' + ext, x = fam.get(k);
      if (!x) fam.set(k, x = { dossier: d.dossier, forme: forme, nom: nom, ext: ext, libre: d.libre, racine: d.u === RACINE, docs: [], unites: new Set(), types: new Map(), notes: new Map(), logiciels: new Set(), pages: [], commun: new Commun(), chemins: new Map(), segments: new Map() });
      x.docs.push(d); x.unites.add(d.u); if (!d.lu) return;
      x.types.set(d.lu.type, (x.types.get(d.lu.type) || 0) + 1); (d.lu.notes || []).forEach(function (n) { x.notes.set(n, (x.notes.get(n) || 0) + 1); }); (d.lu.logiciels || []).forEach(function (l) { x.logiciels.add(M.masquer(l, 80)); }); if (d.lu.pages) x.pages.push(d.lu.pages);
      if (d.feuilles) d.feuilles.forEach(function (v) { var c = v.chemin.join('\u0001'), y = x.chemins.get(c); if (!y) { if (x.chemins.size > 4000) return; x.chemins.set(c, y = { chemin: v.chemin, commun: new Commun(), valeurs: [], n: 0, unites: new Set() }); } y.n++; y.unites.add(v.u); v.j = T.typer(v.v); y.commun.noter(v.j, v.u); if (v.v && y.valeurs.length < 5000) y.valeurs.push(v); v.j.forEach(function (w) { if (w.s === 'mot') ajouter(partout, norme(w.t), v.u); }); });
      else lignes(d).forEach(function (l) { l.seg.forEach(function (s) { s.j = T.typer(s.t); s.u = l.u; x.commun.noter(s.j, l.u); s.j.forEach(function (w) { if (w.s === 'mot') ajouter(partout, norme(w.t), l.u); }); }); });
    });
    releve.familles = Array.from(fam.values()).sort(function (a, b) { return (a.racine ? 0 : 1) - (b.racine ? 0 : 1) || (a.dossier < b.dossier ? -1 : a.dossier > b.dossier ? 1 : a.forme < b.forme ? -1 : 1); });
    releve.outils = { nomPossible: T.nomPossible, partout: partout, minuscule: T.minuscule }; return releve;
  }
  function lignes(d) { return d.lu.lignes || (d.lu.tables ? [].concat.apply([], d.lu.tables.map(function (t) { return [{ seg: t.entete.filter(Boolean).map(function (x) { return { t: x }; }) }]; })) : []); }

  /** Complète l'identité de chaque patient avec les fichiers de données et les en-têtes « NOM Prénom né(e) NOM ». */
  function identites(docs, patients) {
    var valeurs = new Map(), PERSO = /naiss|adresse|rue|ville|postal|t[ée]l|phone|mail|contact|proche|famille|conjoint|lien|pr[ée]nom|patient|(^|[^a-z])nom/i;
    docs.forEach(function (d) { if (d.feuilles) d.feuilles.forEach(function (x) { if (x.v) ajouter(valeurs, x.chemin.join('/') + '\u0001' + x.v, d.u); }); });
    var parNombre = new Map(); patients.forEach(function (i) { i.nombres.forEach(function (n) { parNombre.set(n, i); }); });
    docs.forEach(function (d) {
      var i = patients.get(d.u);
      if (d.feuilles) {
        var rangs = new Map(); if (!i) d.feuilles.forEach(function (x) { if (parNombre.has(x.v)) rangs.set(x.rang, parNombre.get(x.v)); });
        d.feuilles.forEach(function (x) {
          var c = x.chemin.join('/'), a = i || rangs.get(x.rang); if (!a || !x.v) return;
          // Une valeur partagée par beaucoup de patients (nom de l'unité, du service) n'identifie personne
          if (i && !/liste|donn[ée]es?List/i.test(x.chemin[0] + '') || /contact|adresse/i.test(c) || /patient$/i.test(c)) { if (PERSO.test(c) && valeurs.get(c + '\u0001' + x.v).size < Math.max(COMMUN, patients.size * PART)) retenir(a, x.v, /adresse|rue/i.test(c)); }
          if (/^(num\w*|ipp|iep|nda|ins)$|ipp$|iep$/i.test(x.chemin[x.chemin.length - 1]) && /^\d{4,}$/.test(x.v)) a.nombres.add(x.v);
          entete(a, x.v);
        });
      } else if (i && d.lu) lignes(d).forEach(function (l) { l.seg.forEach(function (s) { entete(i, s.t); }); });
    });
    function retenir(i, t, adresse) { mots(t).forEach(function (x) { var n = norme(x); if (n.length < 2 || M.connu(n) || /^(de|du|des|la|le|les|et|ne|nee|false|true|null|mr?|mme|mlle)$/.test(n) || (adresse && /^(rue|avenue|av|place|route|chemin|impasse|allee|boulevard|bd|bis|ter|lieu|dit|residence|appartement|apt|batiment|bat|etage|cedex|saint|sainte|st|ste)$/.test(n))) return; i.mots.add(n); }); (String(t).match(/\d[\d .]{3,}\d/g) || []).forEach(function (x) { if (!/^\d{1,2}[ .]\d{1,2}[ .]\d{2,4}$/.test(x)) i.nombres.add(x.replace(/[ .]/g, '')); }); }
    function entete(i, t) { var m = /^\s*([^:]{2,70}?)\s+n[ée]{1,2}(?:\(e\))?\s+(?!le\b)([^:\d]{2,50})/iu.exec(t); if (m) (m[1] + ' ' + m[2]).split(/\s+/).forEach(function (x) { mots(x).forEach(function (y) { var n = norme(y); if (capitale(y) && n.length > 1 && !M.connu(n) && !/^(de|du|des|la|le|les|et|mr|mme|mlle|ne|nee|en)$/.test(n)) i.mots.add(n); }); }); }
  }

  // ---- Écrire
  /** Texte lisible d'une suite de jetons. `commun` : ce qui est partagé ; `refus` : mots décochés à la relecture ; `vu` : appelé pour chaque mot laissé. */
  function ecrire(j, commun, O, refus, vu) {
    var bons = commun.lisibles(j), peu = commun.unites.size < COMMUN, nb = j.filter(function (x) { return x.s === 'mot'; }).length, r = '', masque = false, laisses = 0;
    // Trop peu de patients pour comparer : intitulés courts seulement, avec les mots du soin ou communs à toute la sauvegarde
    function lisible(x) { if (!peu) return bons.has(x); if (x.s !== 'mot' || nb > 6) return false; var p = O.partout.get(norme(x.t)); return !!M.connu(x.t) || (!!p && p.size >= COMMUN && O.minuscule(norme(x.t))); }
    var l = j.map(function (x) { var ok = (x.s === 'mot' || x.s === 'nombre') && lisible(x) && !(x.s === 'mot' && refus.has(norme(x.t))); if (ok && x.s === 'mot') laisses++; return ok; });
    if (nb > 12 && laisses < nb * 0.6) return '[texte libre]';
    j.forEach(function (x, i) {
      if (x.s === 'signe') { if (!(masque && l.muet)) r += x.t; l.attente = x.t; return; }
      if (l[i]) { r += x.t; masque = false; if (vu && x.s === 'mot') vu(x.t); return; }
      var s = x.s === 'mot' ? '[texte]' : x.s === 'nombre' ? '[nombre]' : x.s;
      if (s === '[texte]' && masque) { r = r.replace(/\[texte\][^\[\]\p{L}\p{N}]*$/u, ''); }
      r += s; masque = s === '[texte]';
    });
    return r.replace(/\s+/g, ' ').trim();
  }
  function plusFrequents(m, n) { return Array.from(m).sort(function (a, b) { return b[1] - a[1] || (a[0] < b[0] ? -1 : 1); }).slice(0, n); }
  function pluriel(n, s, p) { return n.toLocaleString('fr-FR') + ' ' + (n > 1 ? p || s + 's' : s); }
  function etendue(a, b) { return a === b ? a : 'de ' + a + ' à ' + b; }
  function poids(n) { return n >= 1048576 ? (n / 1048576).toFixed(1).replace('.', ',') + ' Mo' : Math.max(1, Math.round(n / 1024)) + ' Ko'; }

  /** Rapport. `refus` : mots décochés (clés de aRelire). */
  function rapport(releve, refus, version, vu) {
    var L = [], O = releve.outils; refus = refus || new Set(); function dire(t) { L.push(t || ''); }
    function valeurs(jetons, commun) {
      // Une valeur n'est citée que si elle est partagée par trois patients au moins, une fois masquée ; sinon sa sorte
      var m = new Map(); jetons.forEach(function (x) { var t = ecrire(x.j, commun, O, refus, vu); ajouter(m, t, x.u); }); return plusFrequents(new Map(Array.from(m, function (e) { return [e[0], e[1].size]; })), 6);
    }
    dire('Analyse de la sauvegarde du DPI : un dossier par patient' + (version ? ' (Tessera ' + version + ')' : ''));
    dire('Entre crochets : ce qui a été masqué. Le reste est commun à plusieurs patients.'); dire();
    dire('DOSSIER'); dire('  ' + pluriel(releve.n, 'fichier') + (releve.taille ? ', ' + poids(releve.taille) : '') + ' ; ' + pluriel(releve.patients, 'dossier de patient', 'dossiers de patients') + ' ; ' + pluriel(releve.sejours, 'séjour') + (releve.arrete ? ' (analyse arrêtée avant la fin)' : ''));
    dire('  Rangement : NOM PRÉNOM né(e) NOM DE NAISSANCE _ IPP / numéro de séjour / …');
    Array.from(releve.moments).sort(function (a, b) { return b[0] - a[0]; }).slice(0, 6).forEach(function (m) { dire('  Écrits le ' + new Date(m[0]).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit' }) + ' : ' + pluriel(m[1], 'fichier')); });
    releve.familles.forEach(function (f, n) {
      var t = f.docs.map(function (d) { return d.taille; }).sort(function (a, b) { return a - b; }), ext = f.ext ? '.' + (/^[a-z0-9]{1,5}$/.test(f.ext) && (f.docs.length > 2 || /^(js|html?|properties|pdf|txt|xml|json|css|png|gif|jpg)$/.test(f.ext)) ? f.ext : '[extension]') : '';
      // Noms de fichiers du logiciel : lisibles ; seuls les mots qui peuvent être un nom sont vérifiés
      var nom = f.libre ? '' : f.nom.map(function (x) { if (x.s === 'signe') return x.t; if (x.s === 'nombre') return '[nombre]'; if (x.s !== 'mot') return x.s; if (refus.has(norme(x.t)) || (!f.racine && f.unites.size < COMMUN && O.nomPossible(x.t))) return '[texte]'; if (vu) vu(x.t); return x.t; }).join('');
      dire(); dire((n + 1) + '. ' + (f.racine ? '(racine)/' : '(patient)/') + (f.dossier ? dossierLisible(f.dossier) + '/' : '') + (f.libre ? '…' : nom + ext));
      dire('  ' + pluriel(f.docs.length, 'fichier') + (f.racine ? '' : ', chez ' + pluriel(f.unites.size, 'patient')) + (t[t.length - 1] ? ', ' + etendue(poids(t[0]), poids(t[t.length - 1])) : '') + (f.pages.length ? ' ; ' + etendue(String(Math.min.apply(null, f.pages)), String(Math.max.apply(null, f.pages))) + ' page(s)' : ''));
      if (f.libre) { var e = new Map(); f.docs.forEach(function (d) { var x = A.extension(d.nom); e.set(x, (e.get(x) || 0) + 1); }); dire('  Documents propres au patient : ni ouverts, ni décrits. Sortes : ' + plusFrequents(e, 8).map(function (x) { return (/^(pdf|docx?|xlsx?|odt|rtf|txt|html?|jpe?g|png|tiff?|zip)$/.test(x[0]) ? x[0] : 'autre') + ' (' + x[1] + ')'; }).join(', ')); return; }
      dire('  ' + plusFrequents(f.types, 4).map(function (x) { return x[0]; }).concat(plusFrequents(f.notes, 8).map(function (x) { return x[0]; })).join(' ; ')); if (f.logiciels.size) dire('  Produit par : ' + Array.from(f.logiciels).slice(0, 4).join(' ; '));
      var er = f.docs.filter(function (d) { return d.erreur; }); if (er.length) dire('  Non lus : ' + er.length + ' (' + Array.from(new Set(er.map(function (d) { return d.erreur; }))).join(' ; ') + ')');
      if (f.chemins.size) {
        dire('  Données (nombre de valeurs) = exemples de formes :');
        Array.from(f.chemins.values()).slice(0, 400).forEach(function (c) { var v = valeurs(c.valeurs, c.commun); dire('    ' + c.chemin.map(function (x, i) { return x[0] === '#' || x === '[]' ? x : cleLisible(x, i, c); }).join(' > ') + ' (' + c.n + ')' + (v.length ? ' = ' + v.map(function (y) { return y[0] + (y[1] > 1 ? ' {' + pluriel(y[1], 'patient') + '}' : ''); }).join(' ; ') : ' : vide')); });
        return;
      }
      var formes = new Map(), modele = null, max = -1;
      f.docs.forEach(function (d) { if (!d.lu || d.feuilles) return; var s = new Set(); d.formes = lignes(d).map(function (l) { return l.seg.map(function (x) { var y = ecrire(x.j, f.commun, O, refus, vu); ajouter(formes, y, x.u); s.add(y); return { x: x.x, gras: x.gras, t: y }; }); }); if (s.size > max) { max = s.size; modele = d; } });
      if (!modele || max < 1) return;
      var dit = new Set(), ecrites = 0, reste = 0, repris = new Set(), page = 0;
      dire('  Mise en page d’un document' + (modele.lu.type === 'PDF' ? ' ([distance du haut] distance de la gauche, en mm ; * : gras)' : '') + ', chaque forme de ligne une seule fois :');
      lignes(modele).forEach(function (l, i) {
        var forme = modele.formes[i].map(function (s) { return s.t; }).join(' | '); if (dit.has(forme) || /^(\[texte( libre)?\][ |]*)+$/.test(forme) && dit.has('[t]')) { reste++; return; } dit.add(forme); if (/^(\[texte( libre)?\][ |]*)+$/.test(forme)) dit.add('[t]');
        if (ecrites >= LIGNES) { reste++; return; } if (l.page && l.page !== page) { page = l.page; dire('    page ' + page); } ecrites++; modele.formes[i].forEach(function (s) { repris.add(s.t); });
        dire('    ' + (l.y !== undefined ? '[' + l.y + '] ' : '') + modele.formes[i].map(function (s) { return (s.x !== undefined ? s.x + (s.gras ? '* ' : ' ') : '') + s.t; }).join('  |  '));
      });
      if (reste) dire('    (' + pluriel(reste, 'ligne') + ' de forme déjà vue ou non reprise' + (reste > 1 ? 's' : '') + ')');
      var autres = Array.from(formes, function (e) { return [e[0], e[1].size]; }).filter(function (e) { return e[1] >= COMMUN && !repris.has(e[0]) && /\p{L}/u.test(e[0].replace(/\[[^\]]*\]/g, '')); });
      if (autres.length) { dire('  Autres textes et valeurs courantes (nombre de patients, 3 au moins) :'); plusFrequents(new Map(autres), 250).forEach(function (e) { dire('    ' + e[0] + ' (' + e[1] + ')'); }); }
    });
    return L.join('\n') + '\n';
    function dossierLisible(d) { return d.split('/').map(function (x) { return x === '[séjour]' ? x : /^\p{L}{2,20}$/u.test(x) && releve.familles.filter(function (f) { return f.dossier.split('/').indexOf(x) >= 0; }).reduce(function (a, f) { return Math.max(a, f.unites.size); }, 0) >= COMMUN ? x : M.masquer(x); }).join('/'); }
    // Nom d'une donnée : écrit par le logiciel ; une clé vue chez moins de trois patients repasse par la liste de mots, sauf nom de variable
    function cleLisible(x, i, c) { if (refus.has(norme(x))) return '[texte]'; if (vu) vu(x); return i === 0 || c.unites.size >= COMMUN ? x.replace(/\d{4,}/g, '[nombre]') : M.masquer(x, 60, true); }
  }
  /** Mots laissés lisibles qui pourraient être un nom (jamais écrits en minuscules dans la sauvegarde), à faire vérifier. */
  function aRelire(releve) {
    var r = new Map(); rapport(releve, new Set(), '', function (x) { mots(x).forEach(function (y) { if (y.length > 1 && releve.outils.nomPossible(y)) r.set(norme(y), y); }); });
    return Array.from(r, function (e) { return { cle: e[0], t: e[1], docs: (releve.outils.partout.get(e[0]) || { size: 0 }).size }; }).sort(function (a, b) { return a.t.localeCompare(b.t); });
  }
  return { reconnaitre: reconnaitre, analyser: analyser, rapport: rapport, aRelire: aRelire, lireDonnees: lireDonnees };
});
