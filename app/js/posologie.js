// SPDX-License-Identifier: EUPL-1.2
/*
 * Prescriptions et surveillance — posologie (0.179.0) : dosage, mesure et forme séparés, quantité propre à chaque prise,
 * conversions, comparaison avec le texte du DPI. Logique seule, sans interface.
 *
 * Règles (décisions du porteur, 28 décembre 2026) :
 *   - le dosage est un nombre, sa mesure et la forme sont choisies dans une liste (« Autre » possible) ;
 *   - la quantité se dit en unités de prise (« 2 gélules ») ou en dose (« 100 mg ») ; la conversion est affichée avec sa
 *     formule, jamais arrondie : si le compte n'est pas exact, c'est écrit ;
 *   - aucune dose n'est calculée d'après le patient ni jugée : les seules comparaisons se font avec ce qui est écrit.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else (root.SIC = root.SIC || {}).posologie = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var MESURES = ['mg', 'g', 'µg', 'UI', 'mmol', 'mEq', '%'];
  /** Dosage rapporté à : rien (une unité de prise), un volume, une durée, un poids de produit, une dose délivrée. */
  var PARS = [{ code: '', libelle: 'par unité' }, { code: 'ml', libelle: 'par ml' }, { code: 'h', libelle: 'par heures' }, { code: 'g', libelle: 'par g' }, { code: 'dose', libelle: 'par dose' }];
  // Forme : unités de prise habituelles, plus petite fraction donnable (0 : toute quantité), mots reconnus dans un texte
  var FORMES = [
    { libelle: 'comprimé sécable', unites: ['cp'], pas: 0.5, mots: /\b(cp|cpr|comprime)s? sec/ }, { libelle: 'comprimé orodispersible', unites: ['cp'], pas: 1, mots: /\b(cp|cpr|comprime)s? oro/ },
    { libelle: 'comprimé effervescent', unites: ['cp'], pas: 1, mots: /\b(cp|cpr|comprime)s? eff/ }, { libelle: 'comprimé à libération prolongée', unites: ['cp'], pas: 1, mots: /\b(cp|cpr|comprime)s? (lp|a liberation prolongee)\b/ },
    { libelle: 'comprimé', unites: ['cp'], pas: 1, mots: /\b(cp|cpr|comprime)s?\b/ }, { libelle: 'gélule à libération prolongée', unites: ['gélule'], pas: 1, mots: /\b(gelule|gel) (lp|a liberation prolongee)\b/ },
    { libelle: 'gélule', unites: ['gélule'], pas: 1, mots: /\bgelule/ }, { libelle: 'lyophilisat oral', unites: ['lyophilisat'], pas: 1, mots: /\blyo/ }, { libelle: 'sachet', unites: ['sachet'], pas: 1, mots: /\bsachet/ },
    { libelle: 'solution buvable', unites: ['ml', 'goutte', 'cuillère à café'], pas: 0, mots: /\b(sol|solution|susp|suspension)\b\.? buv|\bsirop\b/ }, { libelle: 'solution filmogène', unites: ['application'], pas: 1, mots: /\bfilmogene/ }, { libelle: 'suspension injectable', unites: ['seringue préremplie', 'ampoule', 'ml', 'injection'], pas: 0, mots: /\b(susp|suspension)\b\.? inj/ }, { libelle: 'solution injectable', unites: ['ampoule', 'ml', 'injection'], pas: 0, mots: /\b(sol|solution|susp|suspension)\b\.? inj/ },
    { libelle: 'dispositif transdermique', unites: ['patch'], pas: 1, mots: /\bdispositif transdermique|\bpatch/ }, { libelle: 'suppositoire', unites: ['suppositoire'], pas: 1, mots: /\bsuppo/ }, { libelle: 'collyre', unites: ['goutte', 'unidose'], pas: 1, mots: /\bcollyre/ },
    { libelle: 'aérosol', unites: ['bouffée'], pas: 1, mots: /\baerosol/ }, { libelle: 'pastille', unites: ['pastille'], pas: 1, mots: /\bpastil/ }, { libelle: 'gomme à mâcher', unites: ['gomme'], pas: 1, mots: /\bgomme/ }, { libelle: 'crème hyperprotéinée', unites: ['pot'], pas: 0, mots: /\bcreme hyperprot/ },
    { libelle: 'crème, gel ou pommade', unites: ['application'], pas: 1, mots: /\bcreme|\bpommade/ }
  ];
  // Listes proposées, modifiables par l'établissement ; « Autre » est toujours ajouté
  var INDICATIONS = ['Anxiété', 'Agitation', 'Insomnie', 'Douleur légère à modérée', 'Douleur intense', 'Fièvre', 'Nausées ou vomissements', 'Constipation'];
  var CONSIGNES = ['À prendre au cours d’un repas', 'À jeun', 'Au moment du coucher', 'Avec un grand verre d’eau', 'À distance des autres traitements', 'Prise à surveiller'];
  // Tranche d'un moment écrit en toutes lettres : à l'intérieur, l'heure exacte est un réglage du service, pas un écart
  var TRANCHES = { matin: ['05:00', '11:00'], 'réveil': ['05:00', '11:00'], midi: ['11:00', '15:00'], 'goûter': ['15:00', '17:30'], soir: ['17:00', '21:00'], coucher: ['20:30', '23:59'], 'matinée': ['05:00', '12:00'] };
  // Unités dont le contenu ne se déduit pas d'un dosage « par unité »
  var SANS_CONTENU = ['pot', 'goutte', 'ml', 'application', 'cuillère à café', 'cuillère à soupe', 'l/min', 'injection', 'seringue préremplie', ''];

  function texte(v, n) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, n); }
  function nombre(v) { var s = String(v == null ? '' : v).trim().replace(',', '.'); return /^\d+(\.\d+)?$/.test(s) ? +s : NaN; }
  /** Nombre écrit tel quel, à la française : jamais arrondi, sauf l'imprécision du calcul de l'ordinateur. */
  function fr(n) { return String(+n.toPrecision(12)).replace('.', ','); }
  function proche(a, b) { return Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b)); }
  function sansAccent(s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim(); }
  function formeDe(f) { return FORMES.filter(function (x) { return x.libelle === f; })[0] || null; }

  /** Unité au pluriel à partir de 2 (« 25 gouttes », « 1,5 sachet ») ; les abréviations ne changent pas. */
  function accorder(q, u) {
    if (!(nombre(q) >= 2)) return u;
    if (['gélule', 'goutte', 'sachet', 'patch', 'bouffée', 'ampoule', 'injection', 'unidose', 'suppositoire', 'lyophilisat', 'application', 'flacon', 'dose', 'pot', 'pastille', 'gomme'].indexOf(u) >= 0) return u + 's';
    if (u === 'seringue préremplie') return 'seringues préremplies';
    return u.replace(/^cuillère (?=à )/, 'cuillères ');
  }

  // ------------------------------------------------------------ Dosage et forme
  /** Dosages nettoyés : [{ s (substance d'une association), v (nombre), u (mesure), pu, pv }]. */
  function lireDosages(l) {
    return (Array.isArray(l) ? l : []).map(function (d) {
      d = d && typeof d === 'object' ? d : {};
      var pu = PARS.some(function (x) { return x.code === d.pu; }) ? d.pu : '';
      return { s: texte(d.s, 80), v: texte(d.v, 12), u: MESURES.indexOf(d.u) >= 0 ? d.u : '', pu: pu, pv: pu ? texte(d.pv, 8) || '1' : '' };
    }).filter(function (d) { return d.v; }).slice(0, 6);
  }
  function libDosage(d) { return (d.s ? d.s + ' ' : '') + d.v.replace('.', ',') + ' ' + d.u + (d.pu ? '/' + (nombre(d.pv) === 1 ? '' : String(d.pv).replace('.', ',') + ' ') + d.pu : ''); }
  /** « 50 mg, gélule » : texte lu partout où le produit est nommé. */
  function libProduit(t) { return [(t.dosages || []).map(libDosage).join(' + '), t.forme].filter(Boolean).join(', '); }
  /** Refus d'un dosage incomplet ; '' s'il convient. */
  function refusDosages(l) {
    for (var i = 0; i < (l || []).length; i++) {
      if (!(nombre(l[i].v) > 0)) return 'Le dosage est un nombre.';
      if (!l[i].u) return 'Choisissez la mesure du dosage (mg, g…).';
      if (l[i].pu && !(nombre(l[i].pv) > 0)) return 'Dosage : indiquez par combien de ' + l[i].pu + '.';
    }
    return '';
  }
  /** Texte libre d'une liste (« cp LP 50 mg ») → champs proposés ; ce qui n'est pas reconnu reste écrit dans la forme. */
  function deviner(t) {
    t = texte(t, 160);
    var r = { dosages: [], forme: '' }, m = /(\d+(?:[.,]\d+)?) ?(mg|g|µg|UI|mmol|mEq|%)(?![\wÀ-ÿ])(?: ?\/ ?(?:(\d+(?:[.,]\d+)?) ?)?(ml|h|g|dose|bouffée)(?![\wÀ-ÿ]))?/i.exec(t), reste = t;
    // Plusieurs dosages, ou un nombre qui n'est pas un dosage : le texte n'est pas découpé
    if (m && !/\d/.test(t.replace(m[0], ''))) {
      r.dosages = lireDosages([{ v: m[1], u: MESURES.filter(function (u) { return u.toLowerCase() === m[2].toLowerCase(); })[0], pu: m[4] ? (m[4].toLowerCase() === 'bouffée' ? 'dose' : m[4].toLowerCase()) : '', pv: m[3] }]);
      reste = t.replace(m[0], ' ').replace(/\s+/g, ' ').trim();
    }
    if (/\d/.test(reste)) { r.dosages = []; r.forme = texte(t, 80); return r; }
    var f = FORMES.filter(function (x) { return x.mots.test(sansAccent(reste)); })[0];
    r.forme = f ? f.libelle : texte(reste, 80);
    return r;
  }

  // ------------------------------------------------------------ Quantité de chaque prise
  /** Quantités propres aux heures ; null si toutes les prises sont semblables. */
  function lireQuantites(q, heures) {
    if (!q || typeof q !== 'object' || !heures || heures.length < 2) return null;
    var r = {}, n = 0;
    heures.forEach(function (h) { if (Object.prototype.hasOwnProperty.call(q, h)) { r[h] = texte(q[h], 12); n++; } });
    return n ? r : null;
  }
  /** Quantité prescrite à cette heure (« 08:00 »), sinon la quantité commune. */
  function quantiteA(t, heure) { return (t.quantites && t.quantites[heure]) || t.quantite || ''; }
  /** « 2 gélules », ou « 1 cp à 08:00, 2 cp à 20:00 ». */
  function libQuantites(t) {
    function un(q) { return String(q).replace('.', ',') + ' ' + accorder(q, t.unite || ''); }
    return t.quantites ? (t.rythme && t.rythme.heures || Object.keys(t.quantites).sort()).map(function (h) { return un(quantiteA(t, h)) + ' à ' + h; }).join(', ') : un(t.quantite);
  }

  // ------------------------------------------------------------ Conversions : formule affichée, rien n'est arrondi
  /**
   * Ce que contient une unité de prise, seulement quand cela se déduit du dosage : { v, u (mesure), unite, texte } ; null sinon
   * (association, pourcentage, gouttes, dosage par heure…).
   */
  function contenu(t) {
    var l = t.dosages || [], d = l[0];
    if (l.length !== 1 || !(nombre(d.v) > 0) || !d.u || d.u === '%') return null;
    var enDose = t.unite === d.u, f = formeDe(t.forme), unite = enDose ? (d.pu === 'ml' ? 'ml' : d.pu === 'dose' ? 'bouffée' : f ? f.unites[0] : '') : t.unite;
    if (!d.pu) return SANS_CONTENU.indexOf(unite || '') >= 0 || MESURES.indexOf(unite) >= 0 ? null : { v: nombre(d.v), u: d.u, unite: unite, texte: libDosage(d) };
    if ((d.pu === 'ml' && unite === 'ml') || (d.pu === 'dose' && ['bouffée', 'dose'].indexOf(unite) >= 0)) return nombre(d.pv) > 0 ? { v: nombre(d.v) / nombre(d.pv), u: d.u, unite: unite, texte: libDosage(d) } : null;
    return null;
  }
  /** Conversion d'une quantité : { texte, exact } ; null si elle ne se déduit pas du dosage. */
  function conversion(t, q) {
    var c = contenu(t), n = nombre(q), d;
    if (!c || !(n > 0)) return null;
    d = t.dosages[0];
    var diviseur = d.pu && nombre(d.pv) !== 1 ? d.v.replace('.', ',') + ' ' + d.u + ' × ' + String(d.pv).replace('.', ',') + ' ' + d.pu : null, x = t.unite === c.u ? n / c.v : n, f = formeDe(t.forme), pas = f && f.unites.indexOf(c.unite) >= 0 ? f.pas : 0;
    var entier = !pas || proche(x / pas, Math.round(x / pas)), fini = proche(x * 100, Math.round(x * 100));
    if (t.unite === c.u) {
      var debut = fr(n) + ' ' + c.u + (diviseur ? ' ÷ ' + diviseur : ' ÷ ' + fr(nombre(d.v)) + ' ' + d.u) + ' = ';
      return { exact: fini && entier, texte: fini ? debut + fr(x) + ' ' + accorder(fr(x), c.unite) + (entier ? '' : ' : cette forme ne se partage pas ainsi') : debut.replace(/ = $/, '') + ' : pas un nombre exact de ' + accorder(2, c.unite) };
    }
    return { exact: entier, texte: fr(n) + ' ' + accorder(q, c.unite) + ' × ' + d.v.replace('.', ',') + ' ' + c.u + (d.pu && nombre(d.pv) !== 1 ? ' ÷ ' + String(d.pv).replace('.', ',') : '') + ' = ' + fr(n * c.v) + ' ' + c.u + (entier ? '' : ' : cette forme ne se partage pas ainsi') };
  }
  /** Conversions des quantités d'une prescription, sans répétition. */
  function conversions(t) {
    var vus = {}, l = t.quantites && t.rythme && t.rythme.heures ? t.rythme.heures.map(function (h) { return quantiteA(t, h); }) : [t.quantite];
    return l.filter(function (q) { var k = nombre(q); if (vus[k]) return false; vus[k] = 1; return true; }).map(function (q) { return conversion(t, q); }).filter(Boolean);
  }

  // ------------------------------------------------------------ Comparaison avec le texte du DPI
  /**
   * Source d'une ligne reprise du DPI : { texte (mot pour mot), date (de la sauvegarde), lu }. `lu` : ce qui a été compris du
   * texte { dosages, forme, voie, unite, quantite, rythme, prises: [{ h ou mot, q }], sansHoraire } ; null si mal lu.
   */
  /** Prises notées dans le tableau du DPI (0.190.0) : heure prévue, heure de validation, quantité et nom écrits par le DPI. */
  function lireFaits(l) {
    var dh = /^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d$/;
    return (Array.isArray(l) ? l : []).slice(-200).map(function (f) { f = f || {}; return { prevu: dh.test(f.prevu) ? f.prevu : '', heure: dh.test(f.heure) ? f.heure : '', etat: f.etat === 'nonfait' ? 'nonfait' : 'fait', qte: texte(f.qte, 60), par: texte(f.par, 120), note: texte(f.note, 300) }; }).filter(function (f) { return f.prevu && f.heure; });
  }
  /** Mentions du DPI en fin de tableau : [{ quoi (« Créée », « Planifiée », « Signée »…), le, par }]. */
  function lireAuteurs(l) {
    return (Array.isArray(l) ? l : []).slice(0, 20).map(function (e) { e = e || {}; return { quoi: texte(e.quoi, 60), le: /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(e.le) ? e.le : '', par: texte(e.par, 120) }; }).filter(function (e) { return e.quoi; });
  }
  /** « Dans le DPI : créée le … par … ; signée le … par … » ; '' sans mention. Une signature du DPI n'est jamais celle de Tessera. */
  function libAuteurs(s) {
    var l = lireAuteurs(s && s.auteurs); return l.length ? 'Dans le DPI : ' + l.map(function (e) { return e.quoi[0].toLowerCase() + e.quoi.slice(1) + (e.le ? ' le ' + jourHeure(e.le) : '') + (e.par ? ' par ' + e.par : ''); }).join(' ; ') + '.' : '';
  }
  function lireSource(s) {
    if (!s || typeof s !== 'object') return null;
    var l = s.lu && typeof s.lu === 'object' ? s.lu : null, ry = (l && l.rythme) || {};
    function repere(v, n) { return typeof v === 'string' ? v.slice(0, n) : ''; }
    return { texte: texte(s.texte, 1000), titre: texte(s.titre, 200), date: texte(s.date, 16), creee: texte(s.creee, 16), copie: repere(s.copie, 200), iep: texte(s.iep, 40), fichier: repere(s.fichier, 400), page: +s.page > 0 ? Math.floor(+s.page) : 0, auteurs: lireAuteurs(s.auteurs), faits: lireFaits(s.faits), lu: l ? { dosages: lireDosages(l.dosages), forme: texte(l.forme, 80), voie: texte(l.voie, 8), unite: texte(l.unite, 30), quantite: texte(l.quantite, 12), choix: (Array.isArray(l.choix) ? l.choix : []).slice(0, 4).map(function (d) { return lireDosages([d]); }).filter(function (d) { return d.length; }), sansHoraire: l.sansHoraire === true, fin: typeof l.fin === 'string' ? texte(l.fin, 16) : null,
      rythme: { type: texte(ry.type, 10), intervalle: nombre(ry.intervalle) || 0, minimum: nombre(ry.minimum) || 0, maximum: nombre(ry.maximum) || 0, condition: texte(ry.condition, 300) },
      prises: (Array.isArray(l.prises) ? l.prises : []).slice(0, 24).map(function (p) { p = p || {}; return { h: /^([01]\d|2[0-3]):[0-5]\d$/.test(p.h) ? p.h : '', mot: TRANCHES[p.mot] ? p.mot : '', q: texte(p.q, 12) }; }) } : null };
  }
  /** « , seulement si : anxiété » : condition d'une prise prévue à son heure ; '' sans condition. */
  function libCondition(r) { return !r || !r.condition ? '' : r.condition === 'besoin' ? ', seulement si besoin' : ', seulement si : ' + r.condition; }
  /** Deux quantités sont-elles les mêmes, au besoin après conversion ? */
  function memeQuantite(a, qa, b, qb) {
    if (a.unite === b.unite) return nombre(qa) === nombre(qb);
    var x = contenu(a), y = contenu(b);
    function dose(t, c, q) { return t.unite === c.u ? nombre(q) : nombre(q) * c.v; }
    return !!x && !!y && x.u === y.u && proche(dose(a, x, qa), dose(b, y, qb));
  }
  function jourHeure(v) { return v ? v.slice(8, 10) + '/' + v.slice(5, 7) + '/' + v.slice(0, 4) + ' à ' + v.slice(11, 16) : ''; }
  function cleDosages(l) { return (l || []).map(function (d) { return sansAccent(d.s) + '|' + nombre(d.v) + '|' + d.u + '|' + d.pu + '|' + (d.pu ? nombre(d.pv) : ''); }).join('+'); }
  /** Écarts entre une prescription et ce que dit le DPI : [{ quoi, dpi, tessera }]. L'indication et la consigne n'en sont pas. */
  function ecarts(t, lu) {
    var soin = !!t.categorie && t.categorie !== 'traitement', prise = soin ? 'Passage ' : 'Prise ', aucune = soin ? 'aucun' : 'aucune', r = [], dit = function (q, u) { return soin ? 'prévu' : String(q || '?').replace('.', ',') + ' ' + accorder(q, u || ''); };
    function noter(quoi, a, b) { r.push({ quoi: quoi, dpi: a || 'rien', tessera: b || 'rien' }); }
    // Soin, surveillance ou examen : ni quantité ni unité à comparer
    function pareil(a, qa, b, qb) { return soin || memeQuantite(a, qa, b, qb); }
    if (!lu) return r;
    // Deux dosages écrits dans le DPI : l'un des deux, ou aucun, n'est pas un écart
    var choix = (lu.choix || []).length ? lu.choix : null;
    if (choix) { if ((t.dosages || []).length && !choix.some(function (d) { return cleDosages(d) === cleDosages(t.dosages); })) noter('Dosage', choix.map(function (d) { return d.map(libDosage).join(' + '); }).join(' ou '), t.dosages.map(libDosage).join(' + ')); }
    else if (cleDosages(lu.dosages) !== cleDosages(t.dosages)) noter('Dosage', lu.dosages.map(libDosage).join(' + '), (t.dosages || []).map(libDosage).join(' + '));
    if (lu.forme && lu.forme !== t.forme) noter('Forme', lu.forme, t.forme);
    if (lu.voie && lu.voie !== t.voie) noter('Voie', lu.voie, t.voie);
    if (typeof lu.fin === 'string' && lu.fin !== (t.fin || '')) noter('Fin', jourHeure(lu.fin) || 'sans date de fin', jourHeure(t.fin) || 'sans date de fin');
    var ry = t.rythme || {}, type = ry.type === 'jours' && ry.intervalle === 1 ? 'heures' : ry.type, noms = { heures: 'chaque jour', toutes: 'toutes les X heures', jours: 'tous les X jours', une: 'une seule fois', patch: 'patch gardé X heures', besoin: 'si besoin', continu: 'en continu' };
    if (lu.rythme.type !== type) { noter('Rythme', noms[lu.rythme.type], noms[ry.type]); return r; }
    if ((type === 'toutes' || type === 'jours' || type === 'patch') && lu.rythme.intervalle !== ry.intervalle) noter('Intervalle', String(lu.rythme.intervalle), String(ry.intervalle));
    if ((type === 'heures' || type === 'jours') && sansAccent(lu.rythme.condition || '') !== sansAccent(ry.condition || '')) noter('Condition', lu.rythme.condition || 'aucune', ry.condition || 'aucune');
    if (type === 'besoin') {
      if (lu.rythme.minimum !== (ry.minimum || 0)) noter('Heures entre deux prises', String(lu.rythme.minimum || ''), String(ry.minimum || ''));
      if (lu.rythme.maximum !== (ry.maximum || 0)) noter('Prises au plus sur 24 h', String(lu.rythme.maximum || ''), String(ry.maximum || ''));
    }
    if (!lu.prises.length || (type !== 'heures' && type !== 'jours')) {
      var h = t.quantites ? ry.heures : [''];
      h.forEach(function (x) { if (!pareil(lu, lu.quantite, t, quantiteA(t, x))) noter('Quantité' + (x ? ' de ' + x : ''), dit(lu.quantite, lu.unite), dit(quantiteA(t, x), t.unite)); });
      return r;
    }
    var libres = (ry.heures || []).slice();
    // Les heures écrites d'abord, puis les moments, chacun avec la première heure libre de sa tranche
    lu.prises.filter(function (p) { return p.h; }).concat(lu.prises.filter(function (p) { return !p.h; })).forEach(function (p) {
      var i = -1;
      libres.some(function (x, k) { var ok = p.h ? x === p.h : p.mot ? x >= TRANCHES[p.mot][0] && x < TRANCHES[p.mot][1] : true; if (ok) i = k; return ok; });
      var nom = p.h ? 'à ' + p.h : p.mot || 'sans heure';
      if (i < 0) { noter(prise + nom, dit(p.q, lu.unite), aucune); return; }
      var x = libres.splice(i, 1)[0];
      if (!pareil(lu, p.q, t, quantiteA(t, x))) noter('Quantité de ' + x, dit(p.q, lu.unite), dit(quantiteA(t, x), t.unite));
    });
    libres.forEach(function (x) { noter(prise + 'à ' + x, aucune, dit(quantiteA(t, x), t.unite)); });
    return r;
  }

  return { MESURES: MESURES, PARS: PARS, FORMES: FORMES, INDICATIONS: INDICATIONS, CONSIGNES: CONSIGNES, TRANCHES: TRANCHES, nombre: nombre, accorder: accorder, formeDe: formeDe, lireDosages: lireDosages, libDosage: libDosage, libProduit: libProduit, refusDosages: refusDosages, deviner: deviner,
    lireQuantites: lireQuantites, quantiteA: quantiteA, libQuantites: libQuantites, contenu: contenu, libCondition: libCondition, conversion: conversion, conversions: conversions, lireSource: lireSource, libAuteurs: libAuteurs, memeQuantite: memeQuantite, ecarts: ecarts };
});
