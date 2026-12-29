// SPDX-License-Identifier: EUPL-1.2
/*
 * Module Prescriptions et surveillance — ordonnance du patient, interface (0.132.0). Logique : module-prescriptions.js ;
 * listes : ui-listes-soins.js.
 * Choix du patient (liste du service), ordonnance rangée en trois catégories (traitements, soins et surveillances,
 * examens), nouvelle prescription en boîte de dialogue, modification, suspension, reprise, arrêt et historique.
 */
(function () {
  'use strict';
  var SIC = self.SIC, U = SIC.ui, h = U.h, P = SIC.prescriptions, PS = SIC.planSoins, L = SIC.listesSoins, PA = SIC.pancarte, PO = SIC.posologie, AC = SIC.accesClinique, C = SIC.crypto;
  /** Remplace le contenu d'une zone, sans les éléments absents (null). */
  function poser(zone) { zone.replaceChildren.apply(zone, Array.prototype.slice.call(arguments, 1).filter(Boolean)); }
  var choix = { patient: null, tri: 'chambre', toutes: false };
  var BADGES = { cours: 'ok', avenir: 'iso', suspendue: 'warn', terminee: '', arretee: '' };

  function s() { return U.App.session; }
  function cfg() { return U.config(); }
  function st() { try { return s().detientCle('prescriptions') && s().etatModule('prescriptions') || P.reduire([]); } catch (e) { return P.reduire([]); } }
  function fiches() { return (s().etat && s().etat.patients) || {}; }
  function fr(iso) { return iso ? String(iso).slice(0, 10).split('-').reverse().join('/') : ''; }
  function quand(iso) { return new Date(iso).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }); }
  function nomP(f) { return [f.nom, f.prenom].filter(Boolean).join(' '); }
  function sejourEnCours(f) { var r = null; ((f && f.sejours) || []).forEach(function (x) { if (!x.sortie) r = x; }); return r; }
  function rolesDans(sv) { var RS = SIC.rolesServices, u = s().utilisateur; return RS && u && !s().apercu && RS.aDesRoles(cfg(), u) ? RS.rolesDans(Object.assign({}, u, { services: (s().compteEffectif() || u).services }), cfg(), sv) : s().roles(); }
  function present(f) { var c = s().compteEffectif() || {}; return !!sejourEnCours(f) && ((c.services || []).indexOf(f.service) >= 0 || (c.roles || []).indexOf('ADMIN') >= 0); }
  /** Accès de l'agent aux prescriptions du patient : { ok, raison } (rôle lecteur, patients présents, bris de glace). */
  function acces(f, m) {
    var roles = rolesDans(f.service), bris = {};
    try { bris = (s().etatModule('patients') || {}).bris || {}; } catch (e) { bris = {}; }
    return AC.acces({ config: cfg(), roles: roles, lecteur: m ? m.lecteur(roles) : P.droits.peut(roles, P.LECTURE, cfg()), present: present(f), service: f.service, bris: bris, agent: s().utilisateur.id, patientId: f.id, maintenant: Date.now() });
  }
  function moi() { return ((s().compteEffectif() || {}).nom || '').slice(0, 80); }
  function idsDe(f) { return [f.id].concat(Object.keys(fiches()).filter(function (k) { return fiches()[k] && fiches()[k].fusionneDans === f.id; })); }
  /** Prescription en une phrase, seuils dans l'unité réglée pour le service du patient ; `resumeV` : une version antérieure. */
  function unitesDe(p) { return PA.options(cfg(), (fiches()[p.patientId] || {}).service || p.service).unites; }
  function resume(p) { return P.resume(p, unitesDe(p)); }
  function resumeV(v, p) { return v.brut ? P.resume(v.brut, unitesDe(p)) : v.resume; }
  function auteur(id, nom) { return nom || s().nomAuteur(id); }
  /** 'ouvert', 'lecture' (reprise dans le DPI en cours) ou 'ferme' : état du module dans ce service (module Secours, 0.135.0). */
  function ouverture(sv) { return U.secours ? U.secours.ouverture('prescriptions', sv) : 'ouvert'; }
  /** Patients présents des services affichés ; `m` : autre module du dossier (Transmissions), qui partage le choix du patient. */
  function patients(m) {
    var mes = U.App.service !== '*' ? [U.App.service] : s().mesServices(), LP = SIC.listePatients;
    return Object.keys(fiches()).map(function (k) { return fiches()[k]; }).filter(function (f) { return f && !f.fusionneDans && !f.supprime && sejourEnCours(f) && mes.indexOf(f.service) >= 0 && (m ? m.ouverture : ouverture)(f.service) !== 'ferme'; })
      .sort(comparer);
  }
  /** Ordre choisi pour la liste des patients : par chambre (sans chambre en dernier) ou par nom. */
  function comparer(a, b) {
    function chambre(f) { return String((sejourEnCours(f) || {}).chambre || ''); }
    var x = chambre(a), y = chambre(b);
    return (choix.tri === 'chambre' ? (!x - !y) || x.localeCompare(y, 'fr', { numeric: true }) : 0) || nomP(a).localeCompare(nomP(b), 'fr');
  }

  // ------------------------------------------------------------ Formulaire d'une prescription
  /** Date et heure en deux champs, avec « Maintenant » ; `lire()` rend « AAAA-MM-JJTHH:MM » ou ''. */
  function champDate(libelle, v, maintenant) {
    var d = h('input', { type: 'date', value: (v || '').slice(0, 10), 'aria-label': libelle + ' : date' }), t = h('input', { class: 'rx-heure', type: 'time', value: (v || '').slice(11, 16), 'aria-label': libelle + ' : heure' });
    return { el: h('div', { role: 'group', 'aria-label': libelle }, h('b', { text: libelle }), h('div', { class: 'en-ligne rx-quand' }, d, t, maintenant ? h('button', { class: 'btn petit', type: 'button', onclick: function () { var m = P.local(Date.now()); d.value = m.slice(0, 10); t.value = m.slice(11); } }, 'Maintenant') : null)),
      lire: function () { return d.value ? d.value + 'T' + (t.value || (maintenant ? '00:00' : '23:59')) : ''; } };
  }
  /**
   * Liste avec « Autre » ; `groupes` : [[titre, choix]] ou choix simples ; `o` : { vide, long, change }. Une valeur absente de la
   * liste reste écrite telle quelle dans « Autre ».
   */
  function champListe(libelle, choixL, v, o) {
    o = o || {}; v = v || '';
    var max = o.max || 300, sel = h('select', { 'aria-label': libelle }), autre = o.long ? h('textarea', { rows: 2, maxlength: max }) : h('input', { type: 'text', maxlength: max });
    autre.setAttribute('aria-label', libelle + ', autre');
    function plats(l) { return l.reduce(function (r, x) { return r.concat(Array.isArray(x) ? x[1] : [x]); }, []); }
    function opt(x) { return h('option', { value: x, text: x }); }
    function poserChoix(l, val) {
      var connu = !val || plats(l).indexOf(val) >= 0;
      sel.replaceChildren.apply(sel, [h('option', { value: '', text: o.vide || 'À choisir' })].concat(l.map(function (x) { return Array.isArray(x) ? h('optgroup', { label: x[0] }, x[1].map(opt)) : opt(x); }), [h('option', { value: '*', text: 'Autre…' })]));
      sel.value = connu ? val : '*'; autre.value = connu ? '' : val; autre.hidden = connu;
    }
    function lire() { return sel.value === '*' ? autre.value.trim() : sel.value; }
    sel.addEventListener('change', function () { autre.hidden = sel.value !== '*'; if (!autre.hidden) autre.focus(); if (o.change) o.change(); });
    autre.addEventListener('input', function () { if (o.change) o.change(); });
    poserChoix(choixL, v);
    return { el: h('label', {}, libelle, sel, autre), lire: lire, poser: poserChoix };
  }
  /** Dosage : un nombre et sa mesure, par substance ; `change` : appelé à chaque modification. */
  function champDosages(v, change) {
    var zone = h('div', { class: 'pile serre' }), l = [];
    function ligne(d) {
      var x = { s: h('input', { type: 'text', maxlength: 80, value: d.s || '', placeholder: 'substance', 'aria-label': 'Substance' }), v: h('input', { type: 'text', inputmode: 'decimal', maxlength: 12, class: 'champ-court', value: String(d.v || '').replace('.', ','), 'aria-label': 'Dosage' }),
        u: h('select', { 'aria-label': 'Mesure du dosage' }, [h('option', { value: '', text: 'Mesure' })].concat(PO.MESURES.map(function (m) { return h('option', { value: m, text: m, selected: m === d.u }); }))),
        pu: h('select', { 'aria-label': 'Dosage rapporté à' }, PO.PARS.map(function (p) { return h('option', { value: p.code, text: p.libelle, selected: p.code === (d.pu || '') }); })), pv: h('input', { type: 'text', inputmode: 'decimal', maxlength: 8, class: 'champ-court', value: String(d.pv || '').replace('.', ',') }) };
      x.pv.setAttribute('aria-label', 'Dosage : nombre de ml, d’heures, de g ou de doses');
      x.pu.addEventListener('change', function () { x.pv.value = x.pu.value === 'h' ? '24' : x.pu.value ? '1' : ''; dessiner(); change(); });
      [x.s, x.v, x.pv].forEach(function (i) { i.addEventListener('input', change); }); x.u.addEventListener('change', change);
      return x;
    }
    function dessiner() {
      poser(zone, h('b', { text: 'Dosage' }));
      l.forEach(function (x, i) {
        zone.append(h('div', { class: 'en-ligne rx-dosage' }, l.length > 1 ? x.s : '', x.v, x.u, x.pu.value ? [h('span', { text: 'pour' }), x.pv] : '', x.pu, l.length > 1 ? h('button', { class: 'btn petit', type: 'button', 'aria-label': 'Retirer cette substance', onclick: function () { l.splice(i, 1); dessiner(); change(); } }, '✕') : ''));
      });
      if (l.length < 6) zone.append(h('div', {}, h('button', { class: 'btn petit', type: 'button', onclick: function () { l.push(ligne({})); dessiner(); } }, 'Ajouter une substance')));
    }
    l = (v && v.length ? v : [{}]).map(ligne); dessiner();
    return { el: zone, lire: function () { return l.filter(function (x) { return x.v.value.trim() || x.s.value.trim(); }).map(function (x) {
      if (!(PO.nombre(x.v.value) > 0)) throw new Error('Le dosage est un nombre.');
      return { s: l.length > 1 ? x.s.value : '', v: x.v.value, u: x.u.value, pu: x.pu.value, pv: x.pu.value ? x.pv.value : '' };
    }); } };
  }
  /** `change` : appelé quand le rythme ou les heures changent. */
  function champRythme(v, continu, change, patch) {
    change = change || function () {};
    var r = Object.assign({ type: continu ? 'continu' : 'heures', heures: [] }, v), zone = h('div', { class: 'pile serre' }), lire = null;
    var types = P.RYTHMES.filter(function (x) { return (x.code !== 'continu' || continu) && (x.code !== 'patch' || patch); });
    var sel = h('select', { 'aria-label': 'Rythme', onchange: function () { r = Object.assign({}, r, lire(), { type: sel.value }); dessiner(); change(); } }, types.map(function (x) { return h('option', { value: x.code, text: x.libelle, selected: x.code === r.type }); }));
    function heures() {
      var l = {}, puces = h('div', { class: 'rx-heures' }); (r.heures || []).forEach(function (x) { l[x] = 1; });
      function maj() {
        U.vider(puces);
        P.MOMENTS.forEach(function (m) { puces.appendChild(h('button', { type: 'button', class: 'rx-puce' + (l[m.heure] ? ' actif' : ''), 'aria-pressed': l[m.heure] ? 'true' : 'false', onclick: function () { if (l[m.heure]) delete l[m.heure]; else l[m.heure] = 1; maj(); change(); } }, m.libelle + ' ' + m.heure)); });
        Object.keys(l).filter(function (x) { return !P.MOMENTS.some(function (m) { return m.heure === x; }); }).sort().forEach(function (x) { puces.appendChild(h('button', { type: 'button', class: 'rx-puce actif', 'aria-label': 'Retirer ' + x, onclick: function () { delete l[x]; maj(); change(); } }, x + ' ✕')); });
      }
      maj();
      var autre = h('input', { class: 'rx-heure', type: 'time', 'aria-label': 'Autre heure' });
      return { el: h('div', { class: 'pile serre' }, puces, h('div', { class: 'en-ligne' }, autre, h('button', { class: 'btn petit', type: 'button', onclick: function () { if (autre.value) { l[autre.value] = 1; autre.value = ''; maj(); change(); } } }, 'Ajouter cette heure'))),
        // Heure tapée sans « Ajouter » : prise en compte, pour ne pas la perdre
        lire: function () { return Object.keys(l).concat(autre.value ? [autre.value] : []).sort(); } };
    }
    function num(libelle, val) { return h('input', { type: 'text', inputmode: 'decimal', maxlength: 6, class: 'champ-court', 'aria-label': libelle, value: val ? String(val).replace('.', ',') : '' }); }
    function dessiner() {
      U.vider(zone);
      var t = sel.value, H, n, a, b, c;
      function condition() { return champListe('Seulement si (facultatif) : la prise est proposée à son heure, sans être attendue', P.options(cfg()).indications, r.condition); }
      if (t === 'une') { a = condition(); zone.append(a.el); lire = function () { return { type: t, condition: a.lire() }; }; }
      else if (t === 'heures') { H = heures(); a = condition(); zone.append(H.el, a.el); lire = function () { return { type: t, heures: H.lire(), condition: a.lire() }; }; }
      else if (t === 'toutes') { n = num('Nombre d’heures', r.intervalle); zone.append(h('div', { class: 'en-ligne' }, 'Toutes les', n, 'heures, à partir du début')); lire = function () { return { type: t, intervalle: n.value }; }; }
      else if (t === 'patch') { n = num('Heures de port', r.intervalle || 24); zone.append(h('div', { class: 'en-ligne' }, 'Gardé', n, 'heures ; posé à toute heure, le suivant est attendu ce temps après la pose')); lire = function () { return { type: t, intervalle: n.value }; }; }
      else if (t === 'jours') { n = num('Nombre de jours', r.intervalle); H = heures(); zone.append(h('div', { class: 'en-ligne' }, 'Tous les', n, 'jours, à'), H.el, (a = condition()).el); lire = function () { return { type: t, intervalle: n.value, heures: H.lire(), condition: a.lire() }; }; }
      else if (t === 'besoin') {
        a = champListe('Indication' + (P.options(cfg()).obligatoires.indication ? ' (obligatoire)' : ''), P.options(cfg()).indications, r.indication); b = num('Heures entre deux prises', r.minimum); c = num('Prises au plus sur 24 heures', r.maximum);
        zone.append(a.el, h('div', { class: 'en-ligne' }, 'Au moins', b, 'heures entre deux prises ;', c, 'prises au plus sur 24 h'));
        lire = function () { return { type: t, indication: a.lire(), minimum: b.value, maximum: c.value }; };
      } else lire = function () { return { type: t }; };
    }
    dessiner();
    return { el: h('div', { class: 'pile serre' }, h('label', {}, 'Rythme', sel), zone), lire: function () { return lire(); } };
  }
  function champPerfusion(v, dosage) {
    var p = Object.assign({ poche: (/(\d+)\s*ml\b/i.exec(dosage || '') || [])[1] || '', mode: 'debit', valeur: '', materiel: 'gravite', gouttes: 20, ajouts: '' }, v), txt = function (x) { return String(x).replace('.', ','); };
    var poche = h('input', { type: 'text', inputmode: 'decimal', maxlength: 6, value: txt(p.poche) }), valeur = h('input', { type: 'text', inputmode: 'decimal', maxlength: 8, value: txt(p.valeur), 'aria-label': 'Valeur du débit' });
    var mode = h('select', {}, P.MODES_DEBIT.map(function (m) { return h('option', { value: m.code, text: m.libelle, selected: m.code === p.mode }); }));
    var mat = h('select', {}, [['20', 'Perfuseur standard, 20 gouttes/ml'], ['60', 'Microgouttes, 60 gouttes/ml'], ['pompe', 'Pompe']].map(function (m) { return h('option', { value: m[0], text: m[1], selected: p.materiel === 'pompe' ? m[0] === 'pompe' : String(p.gouttes) === m[0] }); }));
    var ajouts = h('input', { type: 'text', maxlength: 300, value: p.ajouts, placeholder: 'électrolytes ajoutés à la poche' }), calc = h('p', { class: 'info', 'aria-live': 'polite' });
    function lire() { return { poche: poche.value, mode: mode.value, valeur: valeur.value, materiel: mat.value === 'pompe' ? 'pompe' : 'gravite', gouttes: mat.value === '60' ? 60 : 20, ajouts: ajouts.value }; }
    function maj() { var d = P.debit(P.lire({ categorie: 'traitement', perfusion: lire() }).perfusion); calc.textContent = d ? 'Conversion : ' + d.formule + '.' : 'Indiquez le volume de la poche et le débit : la conversion s’affiche ici.'; }
    [poche, valeur].forEach(function (x) { x.addEventListener('input', maj); }); [mode, mat].forEach(function (x) { x.addEventListener('change', maj); });
    maj();
    return { el: h('div', { class: 'pile serre' }, h('div', { class: 'grille-2' }, h('label', {}, 'Volume de la poche (ml)', poche), h('label', {}, 'Matériel', mat), h('label', {}, 'Débit prescrit en', mode), h('label', {}, 'Valeur', valeur)), h('label', {}, 'Ajouts (facultatif)', ajouts), calc), lire: lire };
  }
  /** Champs propres à la catégorie et champs communs ; `el` : élément de la liste (null hors liste) ; `v` : valeurs de départ. */
  function formulaire(cat, el, v, service) {
    var parts = [], lecteurs = [], zone = h('div', { class: 'pile' });
    function ajouter(noeud, lire) { parts.push(noeud); if (lire) lecteurs.push(lire); }
    var majQuantites = function () {}, rythmeVu = null, zoneRythme = h('div');
    function poserRythme(continu) { rythmeVu = champRythme(rythmeVu ? (continu || rythmeVu.lire().type !== 'continu' ? rythmeVu.lire() : null) : v.rythme || (cat === 'examen' ? { type: 'une' } : null), continu, majQuantites, cat === 'traitement'); majQuantites(); zoneRythme.replaceChildren(rythmeVu.el); }
    if (cat === 'traitement') {
      // Prescription ancienne ou liste en texte libre : le texte est réparti dans les champs, et reste affiché pour être vérifié
      var ecrit = v.dosage !== undefined ? v.dosage : (el && el.dosage) || '', prod = (v.dosages && v.dosages.length) || v.forme ? v : PO.deviner(ecrit);
      var dosage = champDosages(prod.dosages, function () { majUnites(); }), forme = champListe('Forme', PO.FORMES.map(function (x) { return x.libelle; }), prod.forme, { max: 80, change: function () { majUnites(); } });
      var codes = el && el.voies.length ? el.voies : L.VOIES.map(function (x) { return x.code; });
      var voie = h('select', {}, (codes.length > 1 ? [h('option', { value: '', text: 'À choisir' })] : []).concat(codes.map(function (c) { return h('option', { value: c, text: L.voie(c).libelle, selected: v.voie === c }); })));
      var perf = h('input', { type: 'checkbox', checked: !!v.perfusion }), lignePerf = h('label', { class: 'case' }, perf, h('span', { text: 'Perfusion (poche et débit)' })), zoneDose = h('div'), pf = null;
      var qte = h('input', { type: 'text', inputmode: 'decimal', maxlength: 12, value: v.quantite !== undefined ? v.quantite : (el && el.quantite) || '' }), unite = champListe('Unité', [], v.unite !== undefined ? v.unite : (el && el.unite) || '', { max: 30, change: function () { majQuantites(); } });
      var differentes = h('input', { type: 'checkbox', checked: !!v.quantites }), ligneDiff = h('label', { class: 'case' }, differentes, h('span', { text: 'Quantité différente selon l’heure' })), zoneQ = h('div', { class: 'pile serre' }), conv = h('p', { class: 'info rx-conversion', 'aria-live': 'polite' }), parHeure = Object.assign({}, v.quantites), champQ = h('label', {}, 'Quantité par prise', qte);
      qte.addEventListener('input', function () { majConversion(); }); differentes.addEventListener('change', function () { majQuantites(); });
      var ecr = h('input', { type: 'checkbox', checked: !!v.ecraser, disabled: !!(el && el.entier) });
      /** Ce qui est saisi, sans refus : sert aux unités proposées et à la conversion affichée. */
      var provisoire = function () { var d = []; try { d = PO.lireDosages(dosage.lire()); } catch (e) { d = []; } return { dosages: d, forme: forme.lire(), unite: unite.lire(), quantite: qte.value }; };
      var majUnites = function () {
        var t = provisoire(), f = PO.formeDe(t.forme), l = f ? f.unites.slice() : [], m = t.dosages.length === 1 && t.dosages[0].u !== '%' ? [t.dosages[0].u] : [];
        l = l.concat(m).filter(Boolean);
        unite.poser((l.length ? [['Pour cette forme', l]] : []).concat([['Autres unités', L.UNITES.filter(function (u) { return l.indexOf(u) < 0; })]]), t.unite || (f && !qte.value ? f.unites[0] : ''));
        majQuantites();
      };
      var majConversion = function () {
        var t = provisoire(), hs = differentes.checked && !differentes.disabled ? Object.keys(champsH) : [];
        if (hs.length) { t.rythme = { heures: hs }; t.quantites = {}; hs.forEach(function (x) { t.quantites[x] = champsH[x].value; }); }
        var l = perf.checked ? [] : PO.conversions(t);
        conv.hidden = !l.length; conv.textContent = l.map(function (c) { return c.texte; }).join(' ; ') + '.'; conv.className = (l.some(function (c) { return !c.exact; }) ? 'alerte' : 'info') + ' rx-conversion';
      };
      var champsH = {};
      majQuantites = function () {
        if (!rythmeVu) return;
        Object.keys(champsH).forEach(function (x) { parHeure[x] = champsH[x].value; });
        var r = rythmeVu.lire(), hs = !perf.checked && (r.type === 'heures' || r.type === 'jours') ? r.heures : [];
        differentes.disabled = hs.length < 2; ligneDiff.hidden = hs.length < 2; champsH = {};
        var oui = differentes.checked && hs.length > 1;
        champQ.hidden = oui; zoneQ.hidden = !oui; U.vider(zoneQ);
        if (oui) hs.forEach(function (x) {
          var i = champsH[x] = h('input', { type: 'text', inputmode: 'decimal', maxlength: 12, class: 'champ-court', value: parHeure[x] !== undefined ? parHeure[x] : qte.value, 'aria-label': 'Quantité de ' + x, oninput: majConversion });
          zoneQ.append(h('div', { class: 'en-ligne' }, h('span', { text: 'À ' + x + ' :' }), i, h('span', { text: unite.lire() })));
        });
        majConversion();
      };
      /** Quantités lues : la première heure sert de quantité commune quand elles diffèrent. */
      var lireQ = function () {
        var hs = differentes.checked && !differentes.disabled ? Object.keys(champsH).sort() : [], q = {};
        if (!hs.length) return { quantite: qte.value };
        hs.forEach(function (x) { q[x] = champsH[x].value.trim(); });
        return hs.every(function (x) { return PO.nombre(q[x]) === PO.nombre(q[hs[0]]); }) ? { quantite: q[hs[0]] } : { quantite: q[hs[0]], quantites: q };
      };
      var majDose = function () {
        var fam = voie.value ? L.voie(voie.value).famille : '';
        lignePerf.hidden = fam !== 'perfusion'; if (fam !== 'perfusion') perf.checked = false;
        if (perf.checked) { pf = pf || champPerfusion(v.perfusion, ecrit); zoneDose.replaceChildren(pf.el); }
        else zoneDose.replaceChildren(h('div', { class: 'grille-2' }, champQ, unite.el), ligneDiff, zoneQ, conv);
        poserRythme(perf.checked || voie.value === 'O2');
      };
      voie.addEventListener('change', majDose); perf.addEventListener('change', function () { if (perf.checked) rythmeVu = null; majDose(); });
      ajouter(h('div', { class: 'grille-2 rx-produit' }, dosage.el, forme.el));
      if (ecrit && !(v.dosages && v.dosages.length) && !v.forme) ajouter(h('small', { class: 'muted', text: (v.dosage !== undefined ? 'Écrit avant : « ' : 'Écrit dans la liste : « ') + ecrit + ' ». Vérifiez le dosage, la mesure et la forme.' }));
      ajouter(h('label', {}, 'Voie d’administration', voie)); ajouter(lignePerf);
      ajouter(h('div', {}, h('label', { class: 'case' }, ecr, h('span', { text: 'À écraser ou à ouvrir' })), el && el.entier ? h('small', { class: 'muted', text: 'Selon le livret, ce traitement ne doit être ni écrasé ni ouvert.' }) : null));
      lecteurs.push(function () { var ds = dosage.lire(), fo = forme.lire(); return Object.assign({ dosages: ds, forme: fo, dosage: PO.libProduit({ dosages: PO.lireDosages(ds), forme: fo }), voie: voie.value, unite: perf.checked ? '' : unite.lire() }, perf.checked ? { quantite: '' } : lireQ(), { ecraser: ecr.checked, stupefiant: !!(el && el.stupefiant), perfusion: perf.checked ? pf.lire() : undefined }); });
      majUnites(); majDose();
    } else poserRythme(false);
    if (cat === 'examen') {
      var prec = h('input', { type: 'text', maxlength: 300, value: v.precision || '' }), jeun = h('input', { type: 'checkbox', checked: !!v.jeun });
      ajouter(h('label', {}, 'Précisions (facultatif)', prec)); ajouter(h('label', { class: 'case' }, jeun, h('span', { text: 'Patient à jeun' })), function () { return { precision: prec.value, jeun: jeun.checked }; });
    }
    // La quantité vient après les heures : elle peut être propre à chacune
    ajouter(zoneRythme, function () { return { rythme: rythmeVu.lire() }; });
    if (cat === 'traitement') ajouter(zoneDose);
    if (cat === 'soin') {
      var dms = L.elements(st().listes, 'dm', service), dejaDm = (v.dm || []).filter(function (x) { return !dms.some(function (y) { return y.code === x.code; }); }), pris = {}; (v.dm || []).forEach(function (x) { pris[x.code] = 1; });
      if ((el && el.dm) || (v.dm || []).length) {
        var cases = dejaDm.concat(dms).map(function (x) { return { x: x, cb: h('input', { type: 'checkbox', checked: !!pris[x.code] }) }; });
        ajouter(h('fieldset', {}, h('legend', { text: 'Dispositifs médicaux à utiliser' }), cases.length ? h('div', { class: 'rx-voies-choix' }, cases.map(function (c) { return h('label', { class: 'case' }, c.cb, h('span', { text: c.x.libelle })); })) : h('p', { class: 'muted', text: 'La liste des dispositifs médicaux est vide.' })),
          function () { return { dm: cases.filter(function (c) { return c.cb.checked; }).map(function (c) { return { code: c.x.code, libelle: c.x.libelle }; }) }; });
      }
      // Mesures reliées : celles de la prescription, sinon celles de la liste
      var codes = v.mesures && v.mesures.length ? v.mesures : el ? PA.mesuresDe({ categorie: 'soin', element: el.code, mesures: el.mesures }) : [];
      if (codes.length) {
        var un = PA.options(cfg(), service).unites, bornes = codes.map(function (k) { var y = (v.seuils || {})[k] || {}, champ = function (q, t) { return h('input', { type: 'text', inputmode: 'decimal', maxlength: 6, class: 'champ-court', 'aria-label': PA.mesure(k).libelle + ' : ' + t, value: y[q] !== undefined ? PA.fr(PA.affiche(k, y[q], un)) : '' }); }; return { k: k, bas: champ('bas', 'appeler si moins de'), haut: champ('haut', 'appeler si plus de') }; });
        ajouter(h('fieldset', {}, h('legend', { text: 'Appeler le médecin selon la mesure (facultatif)' }), bornes.map(function (b) { return h('div', { class: 'en-ligne pa-seuil' }, h('span', { text: PA.mesure(b.k).libelle + (PA.mesure(b.k).unite ? ' (' + PA.unite(b.k, un) + ')' : '') + ' : moins de' }), b.bas, 'ou plus de', b.haut); }), h('small', { class: 'muted', text: 'Une mesure hors de ces seuils est signalée à la saisie et sur la pancarte. Remplit la pancarte : ' + codes.map(function (k) { return PA.mesure(k).libelle.toLowerCase(); }).join(', ') + '.' })),
          function () { var r = {}; bornes.forEach(function (b) {
            [b.bas, b.haut].forEach(function (i) { if (i.value.trim() && isNaN(PA.nombre(i.value))) throw new Error(PA.mesure(b.k).libelle + ' : le seuil est un nombre.'); });
            if (b.bas.value.trim() && b.haut.value.trim() && PA.nombre(b.bas.value) >= PA.nombre(b.haut.value)) throw new Error(PA.mesure(b.k).libelle + ' : le seuil bas est inférieur au seuil haut.');
            var ref = function (i) { return i.value.trim() ? PA.interne(b.k, PA.nombre(i.value), un) : ''; };
            r[b.k] = { bas: ref(b.bas), haut: ref(b.haut) };
          }); return { mesures: codes, seuils: r }; });
      }
      var appel = h('input', { type: 'text', maxlength: 300, value: v.appel || '', placeholder: 'seuil ou signe fixé par le prescripteur' });
      ajouter(h('label', {}, codes.length ? 'Autre signe d’appel du médecin (facultatif)' : 'Appeler le médecin si (facultatif)', appel), function () { return { appel: appel.value }; });
    }
    var debut = champDate('Début', v.debut || P.local(Date.now()), true), fin = champDate('Fin (facultative)', v.fin, false);
    ajouter(h('div', { class: 'grille-2' }, debut.el, fin.el), function () { return { debut: debut.lire(), fin: fin.lire() }; });
    if (cat === 'traitement') {
      var consT = champListe('Consigne (facultative)', P.options(cfg()).consignes, v.consigne, { vide: 'Aucune', long: true, max: 1000 });
      ajouter(consT.el, function () { return { consigne: consT.lire() }; });
    } else {
      var consigne = h('textarea', { rows: 2, maxlength: 1000 }); consigne.value = v.consigne || '';
      ajouter(h('label', {}, 'Consigne (facultative)', consigne), function () { return { consigne: consigne.value }; });
    }
    zone.append.apply(zone, parts);
    return { el: zone, lire: function () { return Object.assign.apply(null, [{}].concat(lecteurs.map(function (l) { return l(); }))); } };
  }
  function champProtocole(service, v) {
    var ps = L.elements(st().listes, 'protocoles', service), inp = h('input', { type: 'text', maxlength: 160, list: 'rx-protocoles', value: v || '' });
    return { el: h('label', {}, 'Protocole appliqué' + (P.options(cfg()).obligatoires.protocole ? ' (obligatoire)' : ''), inp, h('datalist', { id: 'rx-protocoles' }, ps.map(function (p) { return h('option', { value: p.code + ' · ' + p.libelle }); }))), lire: function () { return inp.value; } };
  }

  /** `depuis` : { transmission, cible, liste, element, consigne } quand le soin est décidé dans une transmission ciblée. */
  function modaleNouvelle(f, sj, depuis) {
    var roles = rolesDans(f.service), medecin = P.peutMedecin(roles, cfg()), cat = depuis ? 'soin' : 'traitement', F = null, sel = null, origine = null, proto = null, fait = null;
    var segments = h('div', { class: 'segment', role: 'group', 'aria-label': 'Catégorie' }), corps = h('div', { class: 'pile' });
    function categories() {
      return P.CATEGORIES.filter(function (c) { return medecin || c.listes.some(function (l) { return L.elements(st().listes, l, f.service).some(function (e) { return P.origines(roles, cfg(), l, e).length; }); }); });
    }
    function changerCategorie(c) { cat = c; sel = null; F = null; dessinerSegments(); choisir(); }
    function dessinerSegments() { U.vider(segments); categories().forEach(function (c) { segments.appendChild(h('button', { type: 'button', class: 'segment-choix' + (c.code === cat ? ' actif' : ''), 'aria-pressed': c.code === cat ? 'true' : 'false', onclick: function () { changerCategorie(c.code); } }, c.libelle)); }); }
    /** Choix dans la liste ; ce que l'agent ne peut pas prescrire n'est pas proposé. */
    function choisir() {
      var def = P.CATEGORIES.filter(function (c) { return c.code === cat; })[0], res = h('ul', { class: 'rx-resultats', 'aria-label': 'Résultats' }), q = h('input', { type: 'search', placeholder: cat === 'traitement' ? 'Nom du traitement (DCI)' : 'Nom', autocomplete: 'off', oninput: maj });
      function maj() {
        var l = []; U.vider(res);
        def.listes.forEach(function (c) { var els = L.elements(st().listes, c, f.service).filter(function (e) { return P.origines(roles, cfg(), c, e).length; }); L.chercher(els, c, q.value, 12).forEach(function (e) { l.push({ liste: c, e: e }); }); });
        l.slice(0, 20).forEach(function (x) {
          res.appendChild(h('li', {}, h('button', { type: 'button', onclick: function () { retenir(x.liste, x.e); } }, h('b', { text: x.e[L.liste(x.liste).nom] }), x.e.dosage ? ' ' + x.e.dosage : '', x.e.voies && x.e.voies.length ? h('span', { class: 'muted', text: ' · ' + x.e.voies.map(function (v) { return L.voie(v).libelle; }).join(', ') }) : null,
            cat === 'soin' ? h('span', { class: 'muted', text: x.liste === 'surveillances' ? ' · surveillance' : ' · soin' }) : null)));
        });
        if (!l.length) res.appendChild(h('li', { class: 'muted', text: q.value.trim() ? 'Aucun résultat dans la liste.' : 'La liste est vide pour ce service.' }));
      }
      maj();
      poser(corps, h('label', {}, 'Rechercher dans la liste', q), res, medecin ? h('details', { class: 'rx-hors-liste' }, h('summary', { text: 'Prescrire hors liste' }), horsListe()) : null);
      setTimeout(function () { q.focus(); }, 40);
    }
    function horsListe() {
      var nom = h('input', { type: 'text', maxlength: 200 });
      return h('div', { class: 'en-ligne' }, h('label', {}, 'Libellé', nom), h('button', { class: 'btn', type: 'button', onclick: function () { if (nom.value.trim()) retenir('', null, nom.value.trim()); else nom.focus(); } }, 'Continuer'));
    }
    function retenir(liste, e, libelle) {
      sel = { liste: liste, e: e, libelle: e ? e[L.liste(liste).nom] : libelle };
      var os = P.origines(roles, cfg(), liste, e), zoneProto = h('div');
      origine = os[0];
      function majProto() { proto = origine === 'protocole' ? champProtocole(f.service, '') : null; zoneProto.replaceChildren(proto ? proto.el : ''); }
      F = formulaire(cat, e, depuis && depuis.consigne ? { consigne: depuis.consigne } : {}, f.service); majProto();
      fait = cat === 'soin' ? U.planSoins.champFait({ f: f, sj: sj, roles: roles, ecrit: true }, e) : null;
      poser(corps, h('div', { class: 'rx-choisi' }, h('b', { text: sel.libelle }), e ? null : h('span', { class: 'badge warn', text: 'hors liste' }), e && e.stupefiant ? h('span', { class: 'badge bad', text: 'stupéfiant' }) : null, h('button', { class: 'btn petit', type: 'button', onclick: function () { sel = null; F = null; choisir(); } }, 'Changer')),
        os.length > 1 ? h('label', {}, 'Prescription au titre de', h('select', { onchange: function (ev) { origine = ev.target.value; majProto(); } }, os.map(function (o) { return h('option', { value: o, text: P.ORIGINES[o] }); }))) : medecin ? null : h('p', { class: 'muted', text: P.ORIGINES[origine] }),
        zoneProto, F.el, fait ? fait.el : null);
    }
    var cs = categories();
    if (!cs.length) { U.alerte('Aucun élément des listes ne vous est ouvert pour ce service. Le cadre ou l’administrateur complète les listes.'); return; }
    if (depuis && !cs.some(function (c) { return c.code === 'soin'; })) { U.alerte('Aucun soin de la liste ne vous est ouvert pour ce service.'); return; }
    if (!cs.some(function (c) { return c.code === cat; })) cat = cs[0].code;
    dessinerSegments();
    // Soin déjà choisi dans la transmission : ses réglages s'ouvrent directement
    var choisi = depuis && depuis.element ? L.elements(st().listes, depuis.liste, f.service).filter(function (e) { return e.code === depuis.element && P.origines(roles, cfg(), depuis.liste, e).length; })[0] : null;
    if (choisi) retenir(depuis.liste, choisi); else choisir();
    return U.modale('Nouvelle prescription — ' + nomP(f), h('div', { class: 'pile' }, depuis ? h('p', { class: 'info', text: 'Soin décidé dans la transmission « ' + depuis.cible + ' ».' }) : segments, corps), [{ texte: 'Annuler' }, { texte: medecin ? 'Prescrire et signer' : 'Enregistrer et signer', classe: 'primaire', action: async function () {
      if (!sel || !F) throw new Error('Choisissez d’abord ce que vous prescrivez.');
      var id = 'RX-' + C.hex(C.aleatoire(8)), regles = F.lire(), suite = fait ? fait.preparer() : null;
      if (suite && (regles.debut > suite.heure || !regles.debut)) regles.debut = suite.heure;
      await s().enregistrer('PRESCRIPTION', Object.assign({ id: id, patientId: f.id, sejour: sj.id, service: f.service, nom: moi(), categorie: cat, liste: sel.liste, element: sel.e ? sel.e.code : '', libelle: sel.libelle, qui: (sel.e && sel.e.qui) || '', origine: origine, protocole: proto ? proto.lire() : '' }, depuis ? { transmission: depuis.transmission } : {}, regles));
      if (!suite) { U.toast('Prescription enregistrée.'); return; }
      // Le soin est déjà au plan : un refus ici ne doit pas le faire prescrire deux fois
      try { await suite.valider(id); U.toast('Prescrit, et validé comme fait.'); } catch (x) { setTimeout(function () { U.alerte('Le soin est au plan, mais il n’a pas pu être validé comme fait : ' + (x.message || x) + ' Validez-le depuis le plan de soins.'); }, 200); }
    } }], { large: true });
  }
  /** Ligne reprise du DPI : le changement d'un médecin vaut signature ; celui de l'IDE la laisse à signer. */
  function signe(p) { return p.origine === 'reprise' && P.peutMedecin(rolesDans(p.service), cfg()) ? { signe: true } : null; }
  function modaleModifier(f, p) {
    var el = p.element ? L.trouver(st().listes, p.liste, p.service, p.element) : null, F = formulaire(p.categorie, el, p, p.service), proto = p.origine === 'protocole' ? champProtocole(p.service, p.protocole) : null;
    return U.modale('Modifier — ' + p.libelle, h('div', { class: 'pile' }, h('p', { class: 'muted', text: 'Prescription actuelle : ' + [p.dosage, resume(p)].filter(Boolean).join(' · ') + '. Elle reste dans l’historique.' }), proto ? proto.el : null, F.el), [{ texte: 'Annuler' }, { texte: p.origine === 'reprise' && !signe(p) ? 'Modifier sans signer' : 'Modifier et signer', classe: 'primaire', action: async function () {
      await s().enregistrer('PRESCRIPTION_MODIFICATION', Object.assign({ id: p.id, saisie: p.saisie, patientId: p.patientId, sejour: p.sejour, service: p.service, nom: moi(), protocole: proto ? proto.lire() : '' }, signe(p), F.lire()));
      U.toast('Prescription modifiée.');
    } }], { large: true });
  }
  function modaleEtat(p, etat) {
    var oblig = P.options(cfg()).obligatoires.motifArret, motif = h('input', { type: 'text', maxlength: 300 }), verbe = etat === 'arretee' ? 'Arrêter' : 'Suspendre';
    return U.modale(verbe + ' — ' + p.libelle, h('div', { class: 'pile' }, h('p', { text: etat === 'arretee' ? 'L’arrêt est définitif : pour reprendre, il faudra une nouvelle prescription.' : 'La prescription est mise en attente jusqu’à sa reprise.' }), h('label', {}, 'Motif' + (oblig ? ' (obligatoire)' : ' (facultatif)'), motif)),
      [{ texte: 'Annuler' }, { texte: verbe + ' et signer', classe: 'primaire', action: async function () { await s().enregistrer('PRESCRIPTION_ETAT', Object.assign({ id: p.id, saisie: p.saisie, patientId: p.patientId, sejour: p.sejour, service: p.service, etat: etat, motif: motif.value, nom: moi() }, signe(p))); } }]);
  }
  function modaleHistorique(p) {
    var LIB = { suspendue: 'Suspendue', reprise: 'Reprise', arretee: 'Arrêtée' };
    var l = p.versions.map(function (v, i) { return { le: v.le, t: (i ? 'Modifiée : ' : 'Prescrite : ') + [v.dosage, v.voie && L.voie(v.voie) ? L.voie(v.voie).libelle : '', resumeV(v, p)].filter(Boolean).join(' · ') + (v.consigne ? ' · consigne : ' + v.consigne : ''), par: auteur(v.par, v.nom) }; });
    l.push({ le: p.modifieLe || p.le, t: (p.versions.length ? 'Modifiée : ' : 'Prescrite : ') + [p.dosage, p.voie && L.voie(p.voie) ? L.voie(p.voie).libelle : '', resume(p)].filter(Boolean).join(' · ') + (p.consigne ? ' · consigne : ' + p.consigne : ''), par: auteur(p.modifiePar || p.par, p.modifieNom || p.nom) });
    if (p.signature) l.push({ le: p.signature.le, t: 'Signée par le médecin', par: auteur(p.signature.par, p.signature.nom) });
    p.etats.forEach(function (e) { l.push({ le: e.le, t: LIB[e.etat] + (e.motif ? ' : ' + e.motif : ''), par: auteur(e.par, e.nom) }); });
    l.sort(function (a, b) { return String(b.le).localeCompare(String(a.le)); });
    return U.modale('Historique — ' + p.libelle, h('ul', { class: 'rx-historique' }, l.map(function (x) { return h('li', {}, h('b', { text: quand(x.le) }), h('span', { text: x.t }), h('small', { class: 'muted', text: x.par })); })), [{ texte: 'Fermer' }]);
  }

  // ------------------------------------------------------------ Lignes reprises du DPI, à signer (0.179.0)
  async function signer(l) {
    var p = l[0];
    try {
      await s().enregistrer(P.SIGNATURE, { patientId: p.patientId, sejour: p.sejour, service: p.service, nom: moi(), lignes: l.map(function (x) { return { id: x.id, saisie: x.saisie, jusqua: x.modifieLe || x.le }; }) });
      U.toast(l.length > 1 ? l.length + ' prescriptions signées.' : 'Prescription signée.');
    } catch (e) { U.alerte(e.message); }
  }
  /** Ce que la comparaison avec le DPI permet de dire d'une ligne : { texte, ecart }. */
  function constat(p) {
    var l = P.ecartsDpi(p);
    if (!l) return { texte: 'Texte du DPI non compris : comparez vous-même les deux textes.', ecart: true };
    if (l.length) return { texte: (l.length > 1 ? l.length + ' écarts' : 'Un écart') + ' avec le DPI', ecart: true, l: l };
    return p.source.lu.sansHoraire ? { texte: 'Le DPI ne donne ni heure ni moment : les heures sont à vérifier.', ecart: true } : { texte: 'Correspond au texte du DPI.' };
  }
  function valeur(x, v) { return x.quoi === 'Voie' && L.voie(v) ? L.voie(v).libelle.toLowerCase() : v; }
  /** Face à face DPI / Tessera, le même pour l'IDE et pour le médecin ; les lignes qui bloquent une prise sont en tête. */
  function panneauSigner(f, l, roles, ecrit) {
    l = l.filter(P.aSigner);
    if (!l.length) return null;
    var medecin = ecrit && P.peutMedecin(roles, cfg()), bloquees = l.filter(function (p) { return P.attenteSignature(p, cfg()); });
    l = bloquees.concat(l.filter(function (p) { return bloquees.indexOf(p) < 0; }));
    async function tout() {
      var par = {}, n = l.filter(function (p) { return constat(p).ecart; }).length;
      if (!await U.confirmer('Signer les ' + l.length + ' prescriptions reprises du DPI pour ' + nomP(f) + ' ?' + (n ? ' Pour ' + n + ' d’entre elles, un écart ou un point à vérifier est signalé : votre signature vaut pour ce qui est écrit dans Tessera.' : ''))) return;
      // Fiche fusionnée : une signature par ancienne fiche
      l.forEach(function (p) { (par[p.patientId] = par[p.patientId] || []).push(p); });
      for (var k in par) await signer(par[k]);
    }
    return h('section', { class: 'rx-signer', 'aria-label': 'Prescriptions reprises du DPI, à signer' }, h('div', { class: 'rx-tete' }, h('h2', { text: 'Reprises du DPI, non signées (' + l.length + ')' }), medecin && l.length > 1 ? h('button', { class: 'btn primaire', type: 'button', onclick: tout }, 'Tout signer') : null),
      h('p', { class: 'muted', text: (medecin ? 'Comparez chaque ligne avec le texte du DPI, puis signez.' : 'Le médecin doit signer ces lignes.') + (bloquees.length ? ' ' + (bloquees.length > 1 ? bloquees.length + ' lignes attendent' : 'Une ligne attend') + ' sa signature avant toute prise.' : '') }),
      h('ul', { class: 'rx-lignes' }, l.map(function (p) {
        var k = constat(p), at = P.attenteSignature(p, cfg()), agir = ecrit && P.peutAgir(p, roles, cfg());
        return h('li', { class: 'rx-ligne rx-face' + (at ? ' rx-suspendue' : ''), 'data-signer': p.id }, h('div', { class: 'rx-tete' }, h('b', { text: p.libelle }), at ? h('span', { class: 'badge warn', text: 'Signature d’abord' }) : h('span', { class: 'badge', text: 'Non signée' })),
          h('div', { class: 'grille-2' }, h('div', {}, h('small', { class: 'muted', text: 'Écrit dans le DPI' + (p.source && p.source.date ? ', sauvegarde du ' + P.libDate(p.source.date) : '') }), p.source && p.source.titre ? h('div', { text: p.source.titre }) : null, h('div', { text: (p.source && p.source.texte) || '' }), PO.libAuteurs(p.source) ? h('div', { class: 'muted', 'data-dpi-auteurs': true, text: PO.libAuteurs(p.source) }) : null),
            h('div', {}, h('small', { class: 'muted', text: 'Dans Tessera' }), h('div', { text: [p.dosage, p.voie ? L.voie(p.voie).libelle : '', resume(p)].filter(Boolean).join(' · ') }), p.consigne ? h('div', { class: 'rx-consigne', text: 'Consigne : ' + p.consigne }) : null)),
          h('div', { class: k.ecart ? 'rx-attention' : 'rx-conforme', text: k.texte }), k.l ? h('ul', { class: 'rx-ecarts' }, k.l.map(function (x) { return h('li', { text: x.quoi + ' : ' + valeur(x, x.dpi) + ' dans le DPI, ' + valeur(x, x.tessera) + ' dans Tessera' }); })) : null,
          h('div', { class: 'rx-actions' }, U.repriseDpi ? U.repriseDpi.boutonPdf(p) : null, agir ? [medecin ? h('button', { class: 'btn primaire petit', type: 'button', 'aria-label': 'Signer ' + p.libelle, onclick: function () { signer([p]); } }, 'Signer') : null, h('button', { class: 'btn petit', type: 'button', 'aria-label': 'Modifier ' + p.libelle, onclick: function () { modaleModifier(f, p); } }, 'Modifier'), h('button', { class: 'btn petit', type: 'button', 'aria-label': 'Arrêter ' + p.libelle, onclick: function () { modaleEtat(p, 'arretee'); } }, 'Arrêter')] : null));
      })));
  }

  // ------------------------------------------------------------ Ordonnance
  function ligne(f, p, roles, ecrit) {
    var stt = P.statut(p, Date.now()), agir = ecrit && !p.arret && stt !== 'terminee' && P.peutAgir(p, roles, cfg());
    var bouton = function (t, fn, aria) { return h('button', { class: 'btn petit', type: 'button', 'aria-label': aria + ' ' + p.libelle, onclick: fn }, t); };
    return h('li', { class: 'rx-ligne rx-' + stt, 'data-rx': p.id },
      h('div', { class: 'rx-tete' }, h('b', { class: 'rx-nom', text: p.libelle }), p.dosage ? h('span', { text: p.dosage }) : null, p.voie ? U.listesSoins.etiquetteVoie(p.voie) : null,
        h('span', { class: 'badge ' + BADGES[stt], text: P.STATUTS[stt] }), P.aSigner(p) ? h('span', { class: 'badge warn', text: 'Non signée' }) : null, p.stupefiant ? h('span', { class: 'badge bad', text: 'Stupéfiant' }) : null, !p.element && p.origine !== 'propre' ? h('span', { class: 'badge', text: 'Hors liste' }) : null),
      h('div', { text: resume(p) }), p.consigne ? h('div', { class: 'rx-consigne' }, h('b', { text: 'Consigne : ' }), p.consigne) : null, PO.libAuteurs(p.source) ? h('div', { class: 'muted', 'data-dpi-auteurs': true, text: PO.libAuteurs(p.source) }) : null,
      p.suspension && stt === 'suspendue' ? h('div', { class: 'rx-attention', text: 'Suspendue le ' + quand(p.suspension.le) + (p.suspension.motif ? ' : ' + p.suspension.motif : '') }) : null,
      p.arret ? h('div', { text: 'Arrêtée le ' + quand(p.arret.le) + ' par ' + auteur(p.arret.par, p.arret.nom) + (p.arret.motif ? ' : ' + p.arret.motif : '') }) : null,
      h('small', { class: 'muted', text: 'Du ' + P.libDate(p.debut) + (p.fin ? ' au ' + P.libDate(p.fin) : ', sans date de fin') + ' · ' + P.ORIGINES[p.origine] + (p.protocole ? ' (' + p.protocole + ')' : '') + ' · ' + auteur(p.modifiePar || p.par, p.modifieNom || p.nom) + ', ' + quand(p.modifieLe || p.le) + (p.signature ? ' · signée par ' + auteur(p.signature.par, p.signature.nom) + ', ' + quand(p.signature.le) : '') }),
      h('div', { class: 'rx-actions' }, agir ? [bouton('Modifier', function () { modaleModifier(f, p); }, 'Modifier'),
        P.aSigner(p) && !P.peutMedecin(roles, cfg()) ? null : p.suspension ? bouton('Reprendre', async function () { try { await s().enregistrer('PRESCRIPTION_ETAT', Object.assign({ id: p.id, saisie: p.saisie, patientId: p.patientId, sejour: p.sejour, service: p.service, etat: 'reprise', nom: moi() }, signe(p))); } catch (e) { U.alerte(e.message); } }, 'Reprendre') : bouton('Suspendre', function () { modaleEtat(p, 'suspendue'); }, 'Suspendre'),
        bouton('Arrêter', function () { modaleEtat(p, 'arretee'); }, 'Arrêter')] : null, U.repriseDpi && !P.aSigner(p) ? U.repriseDpi.boutonPdf(p) : null, p.versions.length || p.etats.length ? bouton('Historique', function () { modaleHistorique(p); }, 'Historique de') : null, U.transmissionsCiblees.boutonLien(f, { type: 'rx', element: p.id, rx: p.id, libelle: 'Prescription : ' + [p.libelle, p.dosage].filter(Boolean).join(' ') }, true)),
      U.transmissionsCiblees.reperes(f, function (l) { return l.lien.rx === p.id || l.id === p.transmission; }, p.transmission));
  }
  var trace = null;
  /**
   * Écran d'un patient : accès contrôlé et tracé, bandeau, puis `corps({ f, sj, roles, ecrit })`. `boutons(c)` : actions du
   * bandeau. Commun à l'ordonnance et au plan de soins (ui-plan-soins.js).
   */
  function dossier(f, boutons, corps, m) {
    var a = acces(f, m), sj = sejourEnCours(f);
    if (!a.ok) {
      var peutB = AC.peutBriser(cfg(), rolesDans(f.service), f.service) && !s().apercu && U.accesClinique && U.accesClinique.modaleBris;
      return h('div', { class: 'ac-restreint', role: 'note' }, h('b', { text: (m ? m.libelle : 'Prescriptions') + ' : accès restreint' }), h('span', { text: a.raison === 'absent' ? ' (patient non présent dans vos services). ' : ' (votre rôle n’ouvre pas cette lecture). ' }),
        peutB ? h('button', { class: 'btn petit danger', type: 'button', onclick: function () { U.accesClinique.modaleBris(f, U.rendreContenu); } }, 'Bris de glace…') : null);
    }
    // Consultation tracée une fois à l'ouverture du dossier d'un patient, pas à chaque actualisation de l'écran ; l'agent
    // fait partie du repère : le suivant sur le même poste est tracé aussi (0.175.0)
    var cleTrace = s().utilisateur.id + '|' + f.id + '|' + (m ? m.id : 'prescriptions');
    if (trace !== cleTrace) { trace = cleTrace; if (U.tracerConsultation) U.tracerConsultation(f, m ? m.id : 'prescriptions', a.raison === 'bris' ? 'bris de glace' : ''); }
    var roles = rolesDans(f.service), relit = (m ? m.ouverture : ouverture)(f.service) === 'lecture', ecrit = a.raison !== 'bris' && !relit && !s().apercu, t = Date.now(), c = { f: f, sj: sj, roles: roles, ecrit: ecrit }, age = SIC.listePatients && SIC.listePatients.age ? SIC.listePatients.age(f.naissance, t) : null;
    return h('div', { class: 'pile' },
      h('div', { class: 'rx-patient' }, h('b', { text: nomP(f) }), [sj.chambre ? 'Chambre ' + sj.chambre : '', f.naissance ? 'né(e) le ' + fr(f.naissance) + (age !== null && age !== undefined && age !== '' ? ' (' + age + ' ans)' : '') : '', 'entrée le ' + fr(sj.entree) + ' (J' + Math.max(0, Math.round((PS.ms(P.local(t).slice(0, 10) + 'T12:00') - PS.ms(sj.entree.slice(0, 10) + 'T12:00')) / PS.JOUR)) + ')'].concat(U.pancarte.bandeau(c)).filter(Boolean).map(function (x) { return h('span', { text: x }); }),
        h('div', { class: 'rx-actions' }, boutons(c))),
      a.raison === 'bris' ? h('p', { class: 'alerte', text: 'Lecture par bris de glace (tracée) : lecture seule.' }) : null,
      relit ? h('p', { class: 'alerte', text: 'Mode secours arrêté : lecture seule, le temps de tout ressaisir dans le DPI. Les nouvelles saisies se font dans le DPI.' }) : null, corps(c));
  }
  function boutonNouvelle(c) { return c.ecrit && P.peutPrescrire(c.roles, cfg()) ? h('button', { class: 'btn primaire', type: 'button', onclick: function () { modaleNouvelle(c.f, c.sj); } }, 'Nouvelle prescription') : null; }
  function ordonnance(f) { return dossier(f, function (c) { return [boutonNouvelle(c), U.protocoles.bouton(c), U.repriseDpi ? U.repriseDpi.bouton(c) : null]; }, lignesOrdonnance); }
  function lignesOrdonnance(c0) {
    var f = c0.f, roles = c0.roles, ecrit = c0.ecrit, l = P.dePatient(st(), idsDe(f), c0.sj.id), t = Date.now();
    var actives = l.filter(function (p) { var x = P.statut(p, t); return x !== 'arretee' && x !== 'terminee'; }), passees = l.filter(function (p) { return actives.indexOf(p) < 0; });
    return h('div', { class: 'pile' }, panneauSigner(f, l, roles, ecrit),
      P.CATEGORIES.map(function (c) {
        var x = actives.filter(function (p) { return p.categorie === c.code; });
        return h('section', { class: 'rx-categorie', 'data-categorie': c.code }, h('h2', { text: c.libelle + ' (' + x.length + ')' }), x.length ? h('ul', { class: 'rx-lignes' }, x.map(function (p) { return ligne(f, p, roles, ecrit); })) : h('p', { class: 'muted', text: 'Aucune prescription en cours.' }));
      }),
      passees.length ? h('section', { class: 'rx-categorie' }, h('button', { class: 'btn', type: 'button', 'aria-expanded': choix.toutes ? 'true' : 'false', onclick: function () { choix.toutes = !choix.toutes; U.rendreContenu(); } }, (choix.toutes ? 'Masquer' : 'Afficher') + ' les prescriptions arrêtées ou terminées (' + passees.length + ')'),
        choix.toutes ? h('ul', { class: 'rx-lignes' }, passees.map(function (p) { return ligne(f, p, roles, ecrit); })) : null) : null);
  }
  function vueOrdonnance() { return ecranPatient('Prescriptions', ordonnance); }
  /**
   * Patient déjà choisi, s'il est dans les services affichés ; null sinon. Il est gardé d'un onglet à l'autre, même là où il
   * n'a rien à montrer : l'écran ne passe jamais de lui-même au dossier d'un autre patient.
   */
  function patientGarde() {
    var f = choix.patient ? fiches()[choix.patient] : null, svs = U.App.service !== '*' ? [U.App.service] : s().mesServices();
    return f && !f.fusionneDans && !f.supprime && svs.indexOf(f.service) >= 0 ? f : null;
  }
  /**
   * Choix du patient (0.169.0) : en tête de la fenêtre dans le groupe « Patient » de la barre, sinon rendu à la page, dans sa
   * barre de titre. `groupes` : [[titre, fiches]] ; `id` : patient affiché, null pour « Choisir un patient » ; `apres` : suite
   * du choix (par défaut, l'écran est actualisé) ; `quitter` : promesse, faux pour rester sur le patient affiché.
   */
  function choixPatient(groupes, id, apres, quitter) {
    var n = groupes.reduce(function (t, g) { return t + g[1].length; }, 0);
    if (!n) return null;
    var autre = choix.tri === 'nom' ? 'chambre' : 'nom', TRI = '__tri';
    function option(x) { var sj = sejourEnCours(x); return h('option', { value: x.id, text: (sj && sj.chambre ? 'Ch. ' + sj.chambre + ' · ' : '') + nomP(x) + (sj ? '' : ', sorti(e)'), selected: x.id === id }); }
    var sel = h('select', { class: 'rx-choix-patient', 'aria-label': 'Patient', onchange: async function () {
      var v = sel.value;
      if (v === TRI) { choix.tri = autre; U.rendreContenu(); return; }
      if (quitter && !await quitter()) { sel.value = id; return; }
      choix.patient = v; choix.toutes = false; (apres || U.rendreContenu)();
    } }, id ? null : h('option', { value: '', text: 'Choisir un patient', selected: true, disabled: true }),
      groupes.filter(function (g) { return g[1].length; }).map(function (g) { return g[0] ? h('optgroup', { label: g[0] }, g[1].map(option)) : g[1].map(option); }),
      n > 1 ? h('optgroup', { label: 'Liste rangée par ' + choix.tri }, h('option', { value: TRI, text: 'Ranger par ' + autre })) : null);
    return U.placerChoixPatient([sel]) ? null : h('div', { class: 'choix-patient' }, sel);
  }
  /** Onglet qui concerne tout le service : aucun patient affiché, en choisir un ouvre son dossier. */
  function choixVersDossier(ouvrir) { choixPatient([['', patients({ ouverture: function () { return 'ouvert'; } })]], null, ouvrir); }
  /** Écran d'un patient : choix du patient puis contenu, commun aux modules du dossier. */
  function ecranPatient(titre, contenu, m) {
    if (!(m ? m.active() : P.fonctionActive(cfg()))) return h('p', { class: 'muted', text: 'Fonction désactivée par l’établissement (onglet « Validations »).' });
    var svs = U.App.service !== '*' ? [U.App.service] : s().mesServices();
    if (svs.length && svs.every(function (x) { return (m ? m.ouverture : ouverture)(x) === 'ferme'; })) return h('div', { class: 'pile' }, h('h1', { text: titre }), h('p', { class: 'info', text: 'Dans ce service, « ' + (m ? m.libelle : 'Prescriptions et surveillance') + ' » ne s’ouvre que pendant une panne du DPI, quand le mode secours est activé.' }), U.secours.boutonActiver());
    var l = patients(m), garde = patientGarde(), f = garde || l[0] || null, absent = garde && l.indexOf(garde) < 0;
    choix.patient = f ? f.id : null;
    return h('div', { class: 'pile' }, h('div', { class: 'barre' }, h('h1', { text: titre }), choixPatient([['', absent ? l.concat(garde) : l]], choix.patient)),
      absent ? h('p', { class: 'info', text: nomP(f) + (sejourEnCours(f) ? ' : dans ce service, « ' + (m ? m.libelle : 'Prescriptions et surveillance') + ' » ne s’ouvre que pendant une panne du DPI.' : ' n’est plus hospitalisé(e). Choisissez un autre patient.') })
        : f ? contenu(f) : h('p', { class: 'muted', text: 'Aucun patient hospitalisé dans ces services.' }),
      h('small', { class: 'muted', text: 'Le dossier patient informatisé (DPI) reste la référence.' + (m ? '' : ' Tessera ne contrôle ni les doses, ni les interactions, ni les allergies.') }));
  }
  function vueListes() { return h('div', { class: 'pile' }, h('div', { class: 'barre' }, h('h1', { text: 'Listes des prescriptions' })), U.listesSoins.ecran()); }

  /** Rappel au médecin : lignes reprises du DPI encore à signer, pour les patients affichés. */
  function aSignerInfo() {
    if (!P.fonctionActive(cfg()) || s().apercu) return [];
    var l = patients().map(function (f) { return { f: f, n: acces(f).ok && ouverture(f.service) === 'ouvert' && P.peutMedecin(rolesDans(f.service), cfg()) ? P.dePatient(st(), idsDe(f), sejourEnCours(f).id).filter(P.aSigner).length : 0 }; }).filter(function (x) { return x.n; }), n = l.reduce(function (t, x) { return t + x.n; }, 0);
    return n ? [{ id: 'rx-signer-' + l.map(function (x) { return x.f.id + x.n; }).join(','), niveau: 'warn', titre: 'Prescriptions reprises du DPI, à signer : ' + n, detail: l.slice(0, 6).map(function (x) { return nomP(x.f) + ' (' + x.n + ')'; }).join(' ; '), ouvrir: function () { choix.patient = l[0].f.id; U.ouvrirFenetre('prescriptions', 'ordonnance'); } }] : [];
  }

  var LIB = { PRESCRIPTION: 'Prescription', PRESCRIPTION_MODIFICATION: 'Prescription modifiée', PRESCRIPTION_ETAT: 'Prescription suspendue, reprise ou arrêtée', PRESCRIPTION_SIGNATURE: 'Prescriptions reprises du DPI signées', PRESCRIPTIONS_LISTE: 'Liste des prescriptions', PRESCRIPTIONS_IMPRESSION: 'Plan de soins imprimé',
    ADMINISTRATION: 'Administration', ADMINISTRATION_CORRECTION: 'Administration corrigée', ADMINISTRATION_SIGNALEMENT: 'Problème signalé après une prise', ADMINISTRATION_DEPLACEMENT: 'Prise déplacée', PRESCRIPTION_LECTURE: 'Changements de traitement lus',
    MESURE: 'Mesure', MESURE_CORRECTION: 'Mesure corrigée ou retirée' };
  SIC.modules.completerInterface('prescriptions', {
    choixPatient: true,
    // Plan de soins et tour du service : ui-plan-soins.js, chargé ensuite
    vues: { plan: function () { return U.planSoins.vuePlan(); }, tour: function () { return U.planSoins.vueTour(); }, ordonnance: vueOrdonnance, listes: vueListes },
    pastille: function () { return U.planSoins ? U.planSoins.enRetard().length : 0; },
    informations: function () { return aSignerInfo().concat(U.planSoins ? U.planSoins.informations() : []); },
    admin: { onglets: function () { return [['prescriptions-listes', 'Listes', [U.listesSoins.panneauListes()]], ['prescriptions-plan', 'Plan de soins', [U.planSoins.panneauReglages()]], ['prescriptions-pancarte', 'Pancarte', [U.pancarte.panneauReglages()]], ['prescriptions-reglages', 'Champs et signature', [U.listesSoins.panneauObligatoires()]]]; }, cadre: function () { return [U.listesSoins.panneauListes(), U.planSoins.panneauReglages(), U.pancarte.panneauReglages()]; } },
    // Actions croisées (0.136.0) : soin décidé dans une transmission ciblée ; l'agent le choisit dans la liste, le règle et le signe
    formulaires: { 'prescriptions.soin': function (v) {
      var f = fiches()[v.patient], sj = f && sejourEnCours(f), a = f && acces(f);
      if (!f || !sj || !a.ok || a.raison === 'bris' || ouverture(f.service) !== 'ouvert' || s().apercu || !P.peutPrescrire(rolesDans(f.service), cfg())) throw new Error('Vous ne pouvez pas prescrire de soin pour ce patient.');
      return modaleNouvelle(f, sj, { transmission: v.transmission || '', cible: v.cible || '', liste: v.liste || '', element: v.element || '', consigne: v.consigne || '' });
    } },
    // Export du droit d'accès : prescriptions du patient, versions et changements compris
    droitAcces: function (etat, pt) {
      return P.dePatient(etat, pt.id).map(function (p) {
        var adm = U.planSoins.lignesDroitAcces(etat, p);
        return { libelle: 'Prescription du ' + fr(p.le) + ' : ' + p.libelle, entete: ['Date', 'Catégorie', 'Prescription', 'Contenu', 'Début', 'Fin', 'État', 'Modifications', 'Administrations'],
          cellules: [fr(p.le), (P.CATEGORIES.filter(function (c) { return c.code === p.categorie; })[0] || {}).un || '', [p.libelle, p.dosage].filter(Boolean).join(' '), resume(p) + (p.consigne ? ' ; ' + p.consigne : ''), P.libDate(p.debut), P.libDate(p.fin), P.STATUTS[P.statut(p, Date.now())] + (p.arret && p.arret.motif ? ' : ' + p.arret.motif : ''), p.versions.map(function (v) { return fr(v.le) + ' : ' + resumeV(v, p); }).join(' | '), adm] };
      }).concat(U.pancarte.droitAcces(etat, pt.id));
    },
    journal: {
      resume: function (e) {
        var d = e.data || {};
        if (e.type === 'PRESCRIPTIONS_LISTE') { var l = L.liste(d.liste); return (l ? l.libelle : d.liste) + ' (' + (d.service === '*' ? 'établissement' : U.libService(d.service)) + ') : ' + (d.mode === 'retrait' ? (d.codes || []).length + ' élément(s) retiré(s) (' + (d.codes || []).slice(0, 5).join(', ') + ')' : (d.elements || []).length + ' élément(s)' + (d.mode === 'remplacer' ? ', liste remplacée' : ' ajoutés ou modifiés') + (d.fichier ? ' (« ' + d.fichier + ' »)' : '')); }
        if (e.type === P.IMPRESSION) return (d.patients || []).map(function (id) { return fiches()[id] ? nomP(fiches()[id]) : id; }).join(', ') + ' : 24 heures à partir du ' + PS.lib(String(d.de));
        if (e.type === P.SIGNATURE) return (fiches()[d.patientId] ? nomP(fiches()[d.patientId]) : d.patientId) + ' — ' + (d.lignes || []).map(function (x) { return (st().prescriptions[x.id] || {}).libelle || x.id; }).join(', ');
        if (P.TYPES_MESURE.indexOf(e.type) >= 0) return U.pancarte.resumeJournal(e);
        if (P.TYPES_PLAN.indexOf(e.type) >= 0 || e.type === 'PRESCRIPTION_LECTURE') return U.planSoins.resumeJournal(e);
        var f = fiches()[d.patientId], p = st().prescriptions[d.id];
        return (f ? nomP(f) : d.patientId) + ' — ' + (d.libelle || (p && p.libelle) || '') + (e.type === 'PRESCRIPTION_ETAT' ? ' : ' + ({ suspendue: 'suspendue', reprise: 'reprise', arretee: 'arrêtée' }[d.etat] || d.etat) + (d.motif ? ' (' + d.motif + ')' : '') : '');
      },
      action: function (e) { return LIB[e.type] || e.type; }, libelleType: function (t) { return LIB[t] || t; },
      effetAnnulation: function (e) { return e.type === 'PRESCRIPTION' ? 'La prescription disparaît de l’ordonnance ; elle reste au journal.' : 'Le changement est annulé.'; }
    }
  });
  U.prescriptions = { formulaire: formulaire, resume: resume, resumeV: resumeV, modaleNouvelle: modaleNouvelle, acces: acces, ecranPatient: ecranPatient, choixPatient: choixPatient, comparer: comparer, choixVersDossier: choixVersDossier, patientGarde: patientGarde, dossier: dossier, boutonNouvelle: boutonNouvelle, patients: patients, choix: choix, etat: st, idsDe: idsDe, sejourEnCours: sejourEnCours, rolesDans: rolesDans, nomP: nomP, moi: moi, auteur: auteur, quand: quand, champDate: champDate, modaleHistorique: modaleHistorique, fiches: fiches, ouverture: ouverture };
})();
