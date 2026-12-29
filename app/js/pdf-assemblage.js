// SPDX-License-Identifier: EUPL-1.2
/*
 * Plusieurs documents PDF réunis en un seul, pour les imprimer en une fois (0.181.0, demande du porteur du 29 décembre 2026).
 * Les pages sont reprises telles quelles, avec leurs annotations visibles (signature, tampon) dessinées dans la page ; une
 * mention est ajoutée en bas de chacune (origine, date). Rien n'est exécuté : scripts, liens et formulaires ne sont pas repris.
 * La table du fichier est suivie strictement, dernière version de chaque objet : un document qu'on ne peut pas reprendre à
 * coup sûr (protégé, abîmé, calques masqués, formulaire sans apparence) est refusé avec sa raison, jamais imprimé à moitié.
 * Fonctions pures, utilisables sous Node. Lecture des objets : analyse-dpi/pdf-lecture.js.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./analyse-dpi/pdf-lecture.js'), require('./pdf.js'));
  else (root.SIC = root.SIC || {}).pdfAssemblage = factory(root.SIC.analyseDpi.pdf, root.SIC.pdf);
})(typeof self !== 'undefined' ? self : this, function (L, P) {
  'use strict';
  var Lecteur = L.Lecteur, MAX_OBJETS = 2e6, enc = function (t) { var r = new Uint8Array(t.length); for (var i = 0; i < t.length; i++) r[i] = t.charCodeAt(i) & 255; return r; };
  function refus(t) { var e = new Error(t); e.refus = true; return e; }
  function abime() { return refus('fichier abîmé ou d’une forme inconnue'); }
  function entier(x) { return Number.isInteger(x) && x >= 0; }

  // ------------------------------------------------------------ Lecture d'un document par sa table
  /** Prédicteur PNG des tables et groupes d'objets compressés. */
  function predire(o, parms) {
    var p = (parms && parms.Predictor) || 1; if (p === 1) return o;
    if (p < 10 || (parms.Colors || 1) !== 1 || (parms.BitsPerComponent || 8) !== 8) throw abime();
    var c = parms.Columns || 1, n = Math.floor(o.length / (c + 1)), r = new Uint8Array(n * c);
    for (var y = 0; y < n; y++) for (var x = 0, f = o[y * (c + 1)]; x < c; x++) {
      var g = x ? r[y * c + x - 1] : 0, h = y ? r[(y - 1) * c + x] : 0, d = x && y ? r[(y - 1) * c + x - 1] : 0, v = o[y * (c + 1) + 1 + x];
      if (f === 1) v += g; else if (f === 2) v += h; else if (f === 3) v += (g + h) >> 1;
      else if (f === 4) { var q = g + h - d, a = Math.abs(q - g), b = Math.abs(q - h), e = Math.abs(q - d); v += a <= b && a <= e ? g : b <= e ? h : d; }
      else if (f) throw abime();
      r[y * c + x] = v & 255;
    }
    return r;
  }
  /** Document ouvert : { objet(n), deref(x), racine }. Un objet flux est { d, flux (octets tels quels) }. */
  async function ouvrir(donnees) {
    var t = L.latin(donnees), debut = t.slice(0, 1024).indexOf('%PDF-'), places = new Map(), cache = new Map(), groupes = new Map(), racine = null, vues = {};
    if (debut < 0) throw abime();
    var m = /^startxref\s+(\d+)\s+%%EOF/.exec(t.slice(Math.max(0, t.lastIndexOf('startxref')))); if (!m) throw abime();
    /** Objet écrit à une place du fichier : [numéro, valeur]. */
    async function lireA(p, attendu) {
      var e = /^\s*(\d+)\s+\d+\s+obj\b/.exec(t.substr(p, 64)); if (!e || (attendu !== undefined && +e[1] !== attendu)) throw abime();
      var l = new Lecteur(t, p + e[0].length), v = l.lire(); l.passer();
      if (v && v.d && t.substr(l.p, 6) === 'stream') {
        var d = l.p + 6; if (t[d] === '\r') d++; if (t[d] === '\n') d++;
        var n = v.d.Length; if (n && n.ref !== undefined) n = await objet(n.ref);
        if (!entier(n) || !/^\s*endstream/.test(t.substr(d + n, 20))) throw abime();
        return [+e[1], { d: v.d, flux: donnees.subarray(d, d + n) }];
      }
      if (t.substr(l.p, 6) !== 'endobj') throw abime();
      return [+e[1], v];
    }
    /** Contenu décompressé d'une table ou d'un groupe d'objets. */
    async function clair(x) {
      var f = x.d.Filter, a = x.d.DecodeParms; if (Array.isArray(f)) { if (f.length > 1) throw abime(); f = f[0]; if (Array.isArray(a)) a = a[0]; }
      if (!f) return x.flux; if (f.nom !== 'FlateDecode') throw abime();
      return predire(await L.degonfler(x.flux), a && a.d);
    }
    async function objet(n) {
      if (cache.has(n)) return cache.get(n);
      var p = places.get(n), v = null; if (!p || p.libre) return null;
      if (p.groupe === undefined) v = (await lireA(p.place + debut, n))[1];
      else {
        var g = groupes.get(p.groupe);
        if (!g) {
          var q = places.get(p.groupe); if (!q || q.place === undefined) throw abime();
          var o = (await lireA(q.place + debut, p.groupe))[1]; if (!o || !o.flux || !entier(o.d.N) || !entier(o.d.First)) throw abime();
          var s = L.latin(await clair(o)), l = new Lecteur(s); g = { t: s, rang: new Map() };
          for (var i = 0; i < o.d.N; i++) { var k = l.lire(), d = l.lire(); if (!entier(k) || !entier(d)) throw abime(); g.rang.set(k, o.d.First + d); }
          groupes.set(p.groupe, g);
        }
        if (!g.rang.has(n) || g.rang.get(n) >= g.t.length) throw abime();
        v = new Lecteur(g.t, g.rang.get(n)).lire();
      }
      if (v === undefined) throw abime();
      cache.set(n, v); return v;
    }
    async function deref(x) { for (var i = 0; x && x.ref !== undefined; i++) { if (i > 20) throw abime(); x = await objet(x.ref); } return x; }
    function poser(n, v) { if (!places.has(n)) places.set(n, v); if (places.size > MAX_OBJETS) throw abime(); }
    function entete(d) { if (d.Encrypt) throw refus('document protégé par un mot de passe'); if (!racine && d.Root) racine = d.Root; return d.Prev; }
    /** Lit une table et rend la place de la précédente. */
    async function table(p) {
      if (!entier(p) || p + debut >= t.length || vues[p]) throw abime(); vues[p] = 1;
      var l = new Lecteur(t, p + debut), libres = []; l.passer();
      if (t.substr(l.p, 4) === 'xref') {
        l.p += 4;
        for (;;) {
          l.passer(); if (t.substr(l.p, 7) === 'trailer') { l.p += 7; break; }
          var a = l.lire(), nb = l.lire(); if (!entier(a) || !entier(nb) || nb > MAX_OBJETS) throw abime();
          for (var i = 0; i < nb; i++) { var pl = l.lire(); l.lire(); var ty = l.lire(); if (!entier(pl) || !ty || (ty.op !== 'n' && ty.op !== 'f')) throw abime(); if (ty.op === 'n') poser(a + i, { place: pl }); else libres.push(a + i); }
        }
        var tr = l.lire(); if (!tr || !tr.d) throw abime();
        // Fichier mixte (Word) : un objet donné libre par la table peut être décrit par la table compressée de la même version
        if (tr.d.XRefStm !== undefined) await table(tr.d.XRefStm);
        libres.forEach(function (n) { poser(n, { libre: true }); });
        return entete(tr.d);
      }
      var x = (await lireA(p + debut))[1]; if (!x || !x.flux || !Array.isArray(x.d.W) || x.d.W.length < 3) throw abime();
      var o = await clair(x), w = x.d.W, ix = x.d.Index || [0, x.d.Size], z = 0;
      function champ(k, defaut) { if (!w[k]) return defaut; var v = 0; for (var j = 0; j < w[k]; j++) v = v * 256 + o[z++]; return v; }
      for (var b = 0; b + 1 < ix.length; b += 2) for (var c = 0; c < ix[b + 1]; c++) {
        if (z + w[0] + w[1] + w[2] > o.length) throw abime();
        var g = champ(0, 1), f2 = champ(1, 0); champ(2, 0); poser(ix[b] + c, g === 1 ? { place: f2 } : g === 2 ? { groupe: f2 } : { libre: true });
      }
      return entete(x.d);
    }
    // De la table la plus récente à la plus ancienne : la première place trouvée pour un objet est la bonne
    for (var prec = +m[1]; prec !== undefined;) prec = await table(prec);
    racine = await deref(racine); if (!racine || !racine.d) throw abime();
    return { deref: deref, racine: racine.d };
  }

  // ------------------------------------------------------------ Écriture
  var CP1252 = '€\u0081‚ƒ„…†‡ˆ‰Š‹Œ\u008dŽ\u008f\u0090‘’“”•–—˜™š›œ\u009džŸ';
  /** Octet d'un caractère dans l'encodage des polices standard, ou -1. */
  function octet(c) { var n = c.charCodeAt(0), i = CP1252.indexOf(c); return i >= 0 && n > 0x9f ? 0x80 + i : (n >= 32 && n < 127) || (n >= 160 && n < 256) ? n : -1; }
  function coder(t) { return Array.from(t, function (c) { var n = octet(c); return n < 0 ? '?' : (n === 40 || n === 41 || n === 92 ? '\\' : '') + String.fromCharCode(n); }).join(''); }
  function nomPdf(n) { return '/' + n.replace(/[^A-Za-z0-9_.+*-]/g, function (c) { return '#' + ('0' + c.charCodeAt(0).toString(16)).slice(-2); }); }
  function nombre(v) { return Number.isInteger(v) ? String(v) : v.toFixed(8).replace(/0+$/, '').replace(/\.$/, ''); }
  /** Valeur écrite ; `ref(n)` donne le nouveau numéro d'un objet cité. */
  function ecrire(v, ref) {
    if (v === null || v === undefined) return 'null';
    if (typeof v === 'number') return nombre(v); if (typeof v === 'boolean') return String(v);
    if (Array.isArray(v)) return '[' + v.map(function (x) { return ecrire(x, ref); }).join(' ') + ']';
    if (v.neuf !== undefined) return v.neuf + ' 0 R'; if (v.ref !== undefined) return ref(v.ref) + ' 0 R';
    if (v.nom !== undefined) return nomPdf(v.nom);
    if (v.s !== undefined) return '<' + Array.from(v.s, function (c) { return ('0' + c.charCodeAt(0).toString(16)).slice(-2); }).join('') + '>';
    if (v.d) return '<< ' + Object.keys(v.d).map(function (k) { return nomPdf(k) + ' ' + ecrire(v.d[k], ref); }).join(' ') + ' >>';
    throw abime();
  }

  function mul(a, b) { return [a[0] * b[0] + a[1] * b[2], a[0] * b[1] + a[1] * b[3], a[2] * b[0] + a[3] * b[2], a[2] * b[1] + a[3] * b[3], a[4] * b[0] + a[5] * b[2] + b[4], a[4] * b[1] + a[5] * b[3] + b[5]]; }
  function cadre(points) { var x = points.map(function (p) { return p[0]; }), y = points.map(function (p) { return p[1]; }); return [Math.min.apply(null, x), Math.min.apply(null, y), Math.max.apply(null, x), Math.max.apply(null, y)]; }
  /** Rectangle [x0, y0, x1, y1] remis dans l'ordre, ou null. */
  async function rectangle(doc, x) {
    x = await doc.deref(x); if (!Array.isArray(x) || x.length !== 4) return null;
    var r = []; for (var i = 0; i < 4; i++) r.push(await doc.deref(x[i]));
    return r.every(Number.isFinite) ? cadre([[r[0], r[1]], [r[2], r[3]]]) : null;
  }

  /** Pages d'un document, dans l'ordre : [{ page, Resources, MediaBox, CropBox, Rotate, UserUnit }]. */
  async function pages(doc) {
    var r = [], vus = new Set();
    // Calques masqués : la page réunie les montrerait
    var oc = await doc.deref(doc.racine.OCProperties), dc = oc && oc.d ? await doc.deref(oc.d.D) : null;
    if (dc && dc.d) { var off = await doc.deref(dc.d.OFF), etat = await doc.deref(dc.d.BaseState); if ((off && off.length) || (etat && etat.nom === 'OFF')) throw refus('document avec des parties masquées'); }
    async function descendre(x, herite, niveau) {
      var n = await doc.deref(x); if (!n || !n.d || niveau > 60 || vus.has(n)) throw abime(); vus.add(n);
      var h = Object.assign({}, herite); ['Resources', 'MediaBox', 'CropBox', 'Rotate'].forEach(function (k) { if (n.d[k] !== undefined) h[k] = n.d[k]; });
      var enfants = await doc.deref(n.d.Kids);
      if (Array.isArray(enfants)) { for (var i = 0; i < enfants.length; i++) await descendre(enfants[i], h, niveau + 1); return; }
      h.page = n.d; r.push(h);
    }
    await descendre(doc.racine.Pages, {}, 0);
    if (!r.length) throw refus('document sans page');
    return r;
  }
  /** Annotations visibles d'une page : [{ forme (objet cité), matrice }]. */
  async function annotations(doc, page) {
    var l = await doc.deref(page.Annots), r = []; if (!Array.isArray(l)) return r;
    for (var i = 0; i < l.length; i++) {
      var a = await doc.deref(l[i]); if (!a || !a.d) continue; a = a.d;
      var type = ((await doc.deref(a.Subtype)) || {}).nom, drapeaux = (await doc.deref(a.F)) || 0;
      if (type === 'Popup' || type === 'Link' || (drapeaux & 2)) continue;
      var ap = await doc.deref(a.AP), n = ap && ap.d ? ap.d.N : null, o = await doc.deref(n);
      if (o && o.d && !o.flux) { var as = await doc.deref(a.AS); n = as && as.nom !== undefined ? o.d[as.nom] : null; o = await doc.deref(n); if (!o) continue; }   // case non cochée : rien à dessiner
      if (!o || !o.flux) {
        // Champ vide ou sans apparence : on ne sait pas dessiner ce qu'il contient
        var parent = a; for (var k = 0; k < 20 && parent; k++) { var v = await doc.deref(parent.V); if (v && v.s !== '') throw refus('formulaire dont le contenu ne peut pas être repris'); parent = ((await doc.deref(parent.Parent)) || {}).d; }
        if (type !== 'Widget') throw refus('annotation qui ne peut pas être reprise');
        continue;
      }
      var b = await rectangle(doc, o.d.BBox), c = await rectangle(doc, a.Rect), m = await doc.deref(o.d.Matrix); if (!b || !c) throw abime();
      if (!Array.isArray(m)) m = [1, 0, 0, 1, 0, 0];
      var q = cadre([[b[0], b[1]], [b[2], b[1]], [b[0], b[3]], [b[2], b[3]]].map(function (z) { var y = mul([1, 0, 0, 1, z[0], z[1]], m); return [y[4], y[5]]; }));
      if (q[2] === q[0] || q[3] === q[1] || c[2] === c[0] || c[3] === c[1]) continue;
      var sx = (c[2] - c[0]) / (q[2] - q[0]), sy = (c[3] - c[1]) / (q[3] - q[1]);
      if (!n || n.ref === undefined) throw abime();
      r.push({ forme: n, matrice: [sx, 0, 0, sy, c[0] - q[0] * sx, c[1] - q[1] * sy] });
    }
    return r;
  }
  /** Mention en bas de la page, dans le sens où elle est lue. */
  function mention(texte, b, tour) {
    var l = tour % 180 ? b[3] - b[1] : b[2] - b[0], corps = Math.min(7, 7 * (l - 40) / Math.max(1, P.largeur(texte, 7)));
    if (!(corps > 1)) return '';
    var m = tour === 90 ? [0, 1, -1, 0, b[2], b[1]] : tour === 180 ? [-1, 0, 0, -1, b[2], b[3]] : tour === 270 ? [0, -1, 1, 0, b[0], b[3]] : [1, 0, 0, 1, b[0], b[1]];
    return 'q ' + m.map(nombre).join(' ') + ' cm BT 0 g 0 Tr 0 Tc 0 Tw 100 Tz 0 Ts /TesseraMention ' + nombre(corps) + ' Tf 20 10 Td (' + coder(texte) + ') Tj ET Q\n';
  }

  /**
   * Réunit des documents : [{ octets, mention, suite }] → { octets, refus: [{ rang, raison }], repris: [rangs], pages }. `octets` est null si rien
   * n'a pu être repris. `mention` : texte du bas de page, suivi de « page n / total du document ». Options : `rectoVerso`, chaque document
   * commence sur une nouvelle feuille (page blanche ajoutée avant, si le nombre de pages est impair) ; `imprimer`, demande la fenêtre
   * d'impression à l'ouverture.
   */
  async function assembler(documents, options) {
    options = options || {};
    var morceaux = [], pos = 0, places = [], kids = [], refuses = [], repris = [], total = 0;
    function reserver() { places.push(null); return places.length; }
    function ajouter(x) { x = typeof x === 'string' ? enc(x) : x; morceaux.push(x); pos += x.length; }
    function objetNeuf(n, texte, flux) { places[n - 1] = pos; ajouter(n + ' 0 obj\n' + texte); if (flux) { ajouter('\nstream\n'); ajouter(flux); ajouter('\nendstream'); } ajouter('\nendobj\n'); }
    ajouter('%PDF-1.7\n%\xe2\xe3\xcf\xd3\n');
    var catalogue = reserver(), arbre = reserver(), police = reserver();
    async function reprendre(d) {
      var doc = await ouvrir(d.octets), l = await pages(doc), numeros = new Map(), file = [], mes = [];
      function ref(n) { if (!numeros.has(n)) { numeros.set(n, reserver()); file.push(n); } return numeros.get(n); }
      for (var i = 0; i < l.length; i++) {
        var h = l[i], media = await rectangle(doc, h.MediaBox), coupe = await rectangle(doc, h.CropBox), tour = await doc.deref(h.Rotate) || 0; if (!media) throw abime();
        var vue = coupe ? [Math.max(coupe[0], media[0]), Math.max(coupe[1], media[1]), Math.min(coupe[2], media[2]), Math.min(coupe[3], media[3])] : media; if (!(vue[2] > vue[0] && vue[3] > vue[1])) vue = media;
        tour = ((tour % 360) + 360) % 360;
        var res = await doc.deref(h.Resources), rd = Object.assign({}, res && res.d), polices = await doc.deref(rd.Font), formes = await doc.deref(rd.XObject), an = await annotations(doc, h.page), fin = '\nQ\n';
        rd.Font = { d: Object.assign({}, polices && polices.d, { TesseraMention: { neuf: police } }) }; rd.XObject = { d: Object.assign({}, formes && formes.d) };
        an.forEach(function (a, k) { rd.XObject.d['TesseraNote' + k] = a.forme; fin += 'q ' + a.matrice.map(nombre).join(' ') + ' cm /TesseraNote' + k + ' Do Q\n'; });
        if (d.mention) fin += mention(d.mention + ' · page ' + (i + 1) + ' / ' + l.length, vue, tour);
        var brut = await doc.deref(h.page.Contents), corps = Array.isArray(brut) ? brut : brut ? [h.page.Contents] : [], a1 = reserver(), a2 = reserver(), n = reserver();
        var page = { Type: { nom: 'Page' }, Parent: { neuf: arbre }, MediaBox: media, CropBox: vue, Rotate: tour, Resources: { d: rd }, Contents: [{ neuf: a1 }].concat(corps, [{ neuf: a2 }]) };
        if (h.page.Group) page.Group = h.page.Group; if (h.page.UserUnit) page.UserUnit = h.page.UserUnit;
        objetNeuf(a1, '<< /Length 2 >>', enc('q\n')); objetNeuf(a2, '<< /Length ' + fin.length + ' >>', enc(fin)); objetNeuf(n, ecrire({ d: page }, ref));
        if (options.rectoVerso && i === 0 && (kids.length % 2)) { var v = reserver(); objetNeuf(v, ecrire({ d: { Type: { nom: 'Page' }, Parent: { neuf: arbre }, MediaBox: media, CropBox: vue, Rotate: tour, Resources: { d: {} } } })); mes.push(v); }
        mes.push(n);
      }
      while (file.length) {
        var o = file.shift(), x = await doc.deref({ ref: o });
        // L'arbre des pages d'origine n'est jamais repris
        if (x && x.d && x.d.Type && (x.d.Type.nom === 'Page' || x.d.Type.nom === 'Pages')) x = null;
        if (x && x.flux) objetNeuf(numeros.get(o), ecrire({ d: Object.assign({}, x.d, { Length: x.flux.length }) }, ref), x.flux); else objetNeuf(numeros.get(o), ecrire(x, ref));
      }
      return mes;
    }
    for (var i = 0; i < documents.length; i++) {
      var avant = [morceaux.length, pos, places.length];
      try { var mes = await reprendre(documents[i]); kids = kids.concat(mes); repris.push(i); total += mes.length; }
      catch (e) { morceaux.length = avant[0]; pos = avant[1]; places.length = avant[2]; refuses.push({ rang: i, raison: e.refus ? e.message : abime().message }); }
    }
    if (!repris.length) return { octets: null, refus: refuses, repris: repris, pages: 0 };
    objetNeuf(police, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
    objetNeuf(arbre, '<< /Type /Pages /Count ' + kids.length + ' /Kids [' + kids.map(function (n) { return n + ' 0 R'; }).join(' ') + '] >>');
    objetNeuf(catalogue, '<< /Type /Catalog /Pages ' + arbre + ' 0 R' + (options.imprimer ? ' /OpenAction << /Type /Action /S /Named /N /Print >>' : '') + ' >>');
    var xref = pos;
    ajouter('xref\n0 ' + (places.length + 1) + '\n0000000000 65535 f \n' + places.map(function (p) { return String(p).padStart(10, '0') + ' 00000 n \n'; }).join('') + 'trailer\n<< /Size ' + (places.length + 1) + ' /Root ' + catalogue + ' 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');
    var r = new Uint8Array(pos), k = 0; morceaux.forEach(function (x) { r.set(x, k); k += x.length; });
    return { octets: r, refus: refuses, repris: repris, pages: total };
  }

  // ------------------------------------------------------------ Images et textes mis en page
  /** Image JPEG sur une page A4, dans son sens. */
  function depuisImage(jpeg) {
    var i = P.infoJPEG(jpeg), d = new P.Document({ paysage: i.l > i.h, marges: { haut: 10, droite: 10, bas: 10, gauche: 10 } }), im = d.ajouterImage(jpeg);
    var k = Math.min(d.largeurUtile / im.l, (d.F.h - d.mg.h - d.mg.b) / im.h); d.dessinerImage(im.nom, (d.F.l - im.l * k) / 2, d.F.h - d.mg.h - im.h * k, im.l * k, im.h * k);
    return d.octets();
  }
  /** Texte simple en pages A4, chasse fixe pour garder les colonnes ; null si un caractère ne peut pas être écrit. */
  function depuisTexte(texte) {
    var t = String(texte).replace(/^\ufeff/, '').replace(/\r\n?/g, '\n').replace(/\t/g, '    ').replace(/\f/g, '\n'), lignes = [], COL = 94, LIG = 68;
    if (Array.from(t).some(function (c) { return c !== '\n' && octet(c) < 0; })) return null;
    t.replace(/\n+$/, '').split('\n').forEach(function (l) { do { lignes.push(l.slice(0, COL)); l = l.slice(COL); } while (l); });
    var o = ['<< /Type /Catalog /Pages 2 0 R >>', '', '<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>'], kids = [];
    for (var i = 0; i < lignes.length; i += LIG) {
      var f = 'BT /F 9 Tf 11 TL 43 790 Td ' + lignes.slice(i, i + LIG).map(function (l) { return '(' + coder(l) + ') Tj T*'; }).join('\n') + ' ET';
      o.push('<< /Length ' + f.length + ' >>\nstream\n' + f + '\nendstream'); o.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F 3 0 R >> >> /Contents ' + o.length + ' 0 R >>'); kids.push(o.length + ' 0 R');
    }
    o[1] = '<< /Type /Pages /Count ' + kids.length + ' /Kids [' + kids.join(' ') + '] >>';
    var r = '%PDF-1.4\n', pos = o.map(function (x, n) { var p = r.length; r += (n + 1) + ' 0 obj\n' + x + '\nendobj\n'; return p; }), xref = r.length;
    return enc(r + 'xref\n0 ' + (o.length + 1) + '\n0000000000 65535 f \n' + pos.map(function (p) { return String(p).padStart(10, '0') + ' 00000 n \n'; }).join('') + 'trailer\n<< /Size ' + (o.length + 1) + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');
  }

  return { assembler: assembler, depuisImage: depuisImage, depuisTexte: depuisTexte };
});
