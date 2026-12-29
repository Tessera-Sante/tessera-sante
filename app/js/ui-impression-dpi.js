// SPDX-License-Identifier: EUPL-1.2
/*
 * Imprimer des documents d'une sauvegarde du DPI (0.181.0, demande du porteur du 29 décembre 2026) : l'agent choisit la sauvegarde, coche
 * les documents, patient par patient ou par type pour toute l'unité, et les imprime en une fois. Mêmes droits que la lecture
 * (Secours du DPI → Sauvegarde du DPI) ; chaque dossier imprimé est inscrit au journal avant l'affichage. Les pages sont réunies en
 * mémoire (pdf-assemblage.js), rien n'est écrit sur le poste. Un document qui ne peut pas être repris est nommé, jamais omis
 * en silence.
 */
(function () {
  'use strict';
  var SIC = self.SIC, U = SIC.ui, h = U.h, D = SIC.sauvegardeDpi, A = SIC.pdfAssemblage, S = U.sauvegardeDpi, PLAFOND = 200 * 1024 * 1024;
  function s() { return U.App.session; }
  function quand(t) { return U.date(t); }
  function moi() { return ((s().compteEffectif() || {}).nom || '').slice(0, 80); }
  function nomPatient(p) { return (p.nom ? p.nom + ' ' + p.prenom : p.nomComplet).trim(); }

  /** Image du DPI mise en page (JPEG refait par le navigateur : sens de la photo et couleurs respectés). */
  async function image(octets, type) {
    var b = await createImageBitmap(new Blob([octets], { type: type })), k = Math.min(1, 3500 / Math.max(b.width, b.height)), c = h('canvas', {});
    c.width = Math.max(1, Math.round(b.width * k)); c.height = Math.max(1, Math.round(b.height * k));
    var x = c.getContext('2d'); x.fillStyle = '#ffffff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(b, 0, 0, c.width, c.height); b.close();
    var j = await new Promise(function (ok) { c.toBlob(ok, 'image/jpeg', 0.92); });
    return A.depuisImage(new Uint8Array(await j.arrayBuffer()));
  }
  /** Document en PDF, ou { raison } s'il ne peut pas être imprimé d'ici. */
  async function enPdf(nom, octets) {
    var type = D.affichable(nom);
    if (type === 'application/pdf') return { octets: octets };
    if (type === 'text/plain') { var t = A.depuisTexte(D.texte(octets)); return t ? { octets: t } : { raison: 'texte avec des caractères qui ne peuvent pas être imprimés' }; }
    try { return { octets: await image(octets, type) }; } catch (e) { return { raison: 'image illisible' }; }
  }

  /** Groupes à cocher d'une sauvegarde : [{ titre, sous, iep, copie, mention, docs: [{ libelle, date, type, nom, lire }] }]. */
  async function groupes(sv, g, deja, iep) {
    var r = [], isoles = [];
    for (var i = 0; i < g.copies.length; i++) {
      var x = g.copies[i];
      if (x.illisible) continue;
      if (!D.estLot(x.fichier)) { if (!iep) isoles.push(x); continue; }
      var o = deja && deja.fichier === x.fichier ? deja : null;
      if (!o) { var src = SIC.lectureDpi.depuisArchive((await S.lireCopie(sv, x)).octets); o = { source: src, unites: await SIC.lectureDpi.lire(src) }; await S.tracer(sv, x, 'lu'); }
      o.unites.forEach(function (u) { u.patients.forEach(function (p) { if (!iep || p.iep === iep) r.push(patient(x, o.source, p)); }); });
    }
    r.sort(function (a, b) { return a.lit.localeCompare(b.lit, 'fr', { numeric: true }) || a.titre.localeCompare(b.titre, 'fr'); });
    if (isoles.length) r.push({ titre: 'Documents du service', lit: '', sous: '', docs: isoles.map(function (x) {
      return { libelle: x.nom, date: '', type: x.nom, nom: x.nom, copie: x, iep: '', mention: x.nom, lire: async function () { return (await S.lireCopie(sv, x)).octets; } };
    }) });
    return r;
  }
  function patient(x, source, p) {
    return { titre: (p.lit ? p.lit + ' · ' : '') + nomPatient(p), lit: p.lit, sous: 'Né(e) le ' + p.naissance + ', IPP ' + p.ipp + (p.present ? '' : ', absent de l’unité au moment de la sauvegarde'), docs: p.documents.map(function (d) {
      return { libelle: d.libelle || d.type || 'Document', date: d.date.slice(0, 16), type: d.type || d.libelle || 'Document', nom: d.fichier, copie: x, iep: p.iep, mention: nomPatient(p) + ', né(e) le ' + p.naissance + ', IPP ' + p.ipp, lire: function () { return source.lire(d.fichier); } };
    }) };
  }

  /** Cases d'une sauvegarde : { el, choisis() } ; `dire(n documents, n patients)` à chaque changement. */
  function cases(l, seul, dire) {
    var toutes = [], majs = [], el = h('div', { class: 'pile', 'data-dpi-impression': '' });
    function maj() { majs.forEach(function (f) { f(); }); var c = choisis(), p = {}; c.forEach(function (d) { p[d.rang] = 1; }); dire(c.length, Object.keys(p).length); }
    function choisis() { return toutes.filter(function (d) { return d.el.checked; }); }
    /** Case « tout » d'un ensemble de documents. */
    function commune(docs, libelle) {
      var c = h('input', { type: 'checkbox', onchange: function () { docs.forEach(function (d) { d.el.checked = c.checked; }); maj(); } });
      majs.push(function () { var n = docs.filter(function (d) { return d.el.checked; }).length; c.checked = n > 0 && n === docs.length; c.indeterminate = n > 0 && n < docs.length; });
      return h('label', { class: 'case' }, c, h('span', { text: libelle }));
    }
    var blocs = l.map(function (g, rang) {
      var compte = h('span', { class: 'muted' }), dispo = [];
      var lignes = g.docs.map(function (d) {
        var ok = d.nom && D.affichable(d.nom), c = h('input', { type: 'checkbox', disabled: !ok, onchange: maj }), o = Object.assign({ el: c, rang: rang, patient: g.titre }, d);
        if (ok) { dispo.push(o); toutes.push(o); }
        return h('li', {}, h('label', { class: 'case' }, c, h('span', {}, d.libelle, h('small', { class: 'muted', text: (d.date ? ' du ' + d.date : '') + (ok ? '' : d.nom ? ' : ne s’imprime pas depuis Tessera' : ' : absent de la sauvegarde') }))));
      });
      majs.push(function () { compte.textContent = ' ' + dispo.filter(function (d) { return d.el.checked; }).length + ' sur ' + dispo.length; });
      var b = h('details', { class: 'panneau', open: seul || l.length === 1, 'data-dpi-groupe': g.titre }, h('summary', {}, h('b', { text: g.titre }), compte), h('div', { class: 'pile serre' }, g.sous ? h('small', { class: 'muted', text: g.sous }) : null,
        dispo.length > 1 ? commune(dispo, 'Tous ses documents') : null, lignes.length ? h('ul', { class: 'rx-lignes' }, lignes) : h('p', { class: 'muted', text: 'Aucun document.' })));
      b.cherche = (g.titre + ' ' + g.sous).toLowerCase(); return b;
    });
    if (!seul && l.length > 1) {
      var types = {}; toutes.forEach(function (d) { (types[d.type] = types[d.type] || []).push(d); });
      var noms = Object.keys(types).sort(function (a, b) { return types[b].length - types[a].length || a.localeCompare(b, 'fr'); });
      el.appendChild(h('details', { class: 'panneau', open: true, 'data-dpi-types': '' }, h('summary', {}, h('b', { text: 'Cocher par type, pour tous les patients' })), h('div', { class: 'pile serre' }, commune(toutes, 'Tous les documents (' + toutes.length + ')'), h('ul', { class: 'rx-lignes' }, noms.map(function (t) { return h('li', {}, commune(types[t], t + ' (' + types[t].length + ')')); })))));
      if (l.length > 8) {
        var ch = h('input', { type: 'search', placeholder: 'Chercher un patient', 'aria-label': 'Chercher un patient' });
        ch.addEventListener('input', function () { var q = ch.value.trim().toLowerCase(); blocs.forEach(function (b) { b.hidden = !!q && b.cherche.indexOf(q) < 0; }); }); el.appendChild(ch);
      }
    }
    el.append.apply(el, blocs); maj();
    return { el: el, choisis: choisis };
  }

  /** Réunit les documents cochés, inscrit l'impression au journal, puis les affiche dans `w` (fenêtre déjà ouverte par le clic). */
  async function preparer(sv, choix, rectoVerso, w, dire) {
    var l = [], refus = [], poids = 0, date = quand(Date.now());
    for (var i = 0; i < choix.length; i++) {
      var d = choix[i]; dire('Préparation : document ' + (i + 1) + ' sur ' + choix.length + '…');
      var x = null; try { x = await d.lire(); } catch (e) { refus.push({ doc: d, raison: 'document illisible' }); continue; }
      poids += x.length; if (poids > PLAFOND) throw new Error('Trop de documents à la fois (plus de 200 Mo) : imprimez-les en plusieurs fois.');
      x = await enPdf(d.nom, x);
      if (x.raison) { refus.push({ doc: d, raison: x.raison }); continue; }
      l.push({ doc: d, octets: x.octets, mention: (S.deCote(sv, d.copie.fichier) ? 'SAUVEGARDE MISE DE CÔTÉ, NE PAS UTILISER POUR SOIGNER · ' : '') + 'Sauvegarde du DPI du ' + quand(Date.parse(d.copie.modifie)) + ' · ' + d.mention + ' · imprimé le ' + date + ' par ' + moi() });
    }
    var r = await A.assembler(l, { rectoVerso: rectoVerso, imprimer: true });
    r.refus.forEach(function (y) { refus.push({ doc: l[y.rang].doc, raison: y.raison }); });
    if (r.octets) {
      // Au journal avant l'affichage : sans trace, pas d'impression
      var traces = {}; r.repris.forEach(function (n) { var d = l[n].doc, k = d.copie.fichier + '|' + d.iep; (traces[k] = traces[k] || { doc: d, n: 0 }).n++; });
      for (var k in traces) await S.tracer(sv, traces[k].doc.copie, 'imprime', traces[k].doc.iep, traces[k].n);
      if (w.closed) throw new Error('La fenêtre d’impression a été fermée avant la fin. Recommencez.');
      w.location = URL.createObjectURL(new Blob([r.octets], { type: 'application/pdf' }));
    } else w.close();
    return { imprimes: r.repris.length, pages: r.pages, refus: refus };
  }

  /**
   * Fenêtre de choix. o : { copie (nom d'une copie de la sauvegarde proposée), iep (un seul patient), titre, deja: { fichier, source, unites } }.
   */
  async function dialogue(sv, o) {
    o = o || {};
    var l; try { l = (await S.listeSauvegardes(sv)).filter(function (g) { return g.copies.some(function (x) { return !x.illisible; }); }); } catch (e) { U.alerte(e.message || String(e)); return; }
    if (!l.length) { U.alerte('Aucune sauvegarde lisible pour ce service.'); return; }
    var n = o.copie ? l.findIndex(function (g) { return g.noms.indexOf(o.copie) >= 0; }) : l.findIndex(function (g) { return !S.deCote(sv, g.copie); });
    var sel = h('select', { onchange: charger, 'data-dpi-sauvegarde': '' }, l.map(function (g, i) { return h('option', { value: i, text: S.resume(g) + (S.deCote(sv, g.copie) ? ' (mise de côté)' : ''), selected: i === Math.max(0, n) }); }));
    var zone = h('div', { class: 'pile' }), avis = h('div', {}), etat = h('p', { role: 'status', 'data-dpi-compte': '' }), res = h('div', { 'aria-live': 'polite' }), rv = h('input', { type: 'checkbox', checked: true }), actuel = null, tour = 0;
    async function charger() {
      var moiMeme = ++tour, g = l[+sel.value]; actuel = null; etat.textContent = ''; U.vider(res); U.vider(avis); U.vider(zone).appendChild(h('p', { class: 'muted', text: 'Ouverture de la sauvegarde…' }));
      if (S.deCote(sv, g.copie)) avis.appendChild(h('p', { class: 'se-etat se-rouge', role: 'alert', text: 'Sauvegarde mise de côté : à imprimer pour vérification seulement. Chaque page portera la mention « ne pas utiliser pour soigner ».' }));
      try {
        var gr = await groupes(sv, g, o.deja, o.iep); if (moiMeme !== tour) return;
        actuel = cases(gr, !!o.iep, function (d, p) { etat.textContent = d ? d + ' document(s) coché(s)' + (o.iep ? '' : ', pour ' + p + ' dossier(s)') : 'Aucun document coché.'; });
        U.vider(zone).appendChild(actuel.el);
      } catch (e) { if (moiMeme === tour) U.vider(zone).appendChild(h('p', { class: 'texte-bad', role: 'alert', text: e.message || String(e) })); }
    }
    charger();
    return U.modale(o.titre || 'Imprimer des documents du DPI : ' + U.libService(sv), h('div', { class: 'pile' }, o.iep ? null : h('label', {}, 'Sauvegarde', sel), avis, zone, h('label', { class: 'case' }, rv, h('span', { text: 'Recto verso : commencer chaque document sur une nouvelle feuille' })), etat, res,
      h('small', { class: 'muted', text: 'Chaque page porte en bas la date de la sauvegarde, le patient et votre nom. L’impression est inscrite au journal. Ce qui a été noté dans le DPI après la sauvegarde n’y figure pas : détruisez ces feuilles quand elles ne servent plus.' })), [{ texte: 'Fermer' }, { texte: 'Imprimer', classe: 'primaire', action: async function () {
      var choix = actuel ? actuel.choisis() : []; U.vider(res);
      if (!choix.length) throw new Error('Cochez au moins un document.');
      var w = window.open('', '_blank'); if (!w) throw new Error('Le navigateur a bloqué la nouvelle fenêtre : autorisez les fenêtres de Tessera, puis recommencez.');
      try { w.document.title = 'Impression'; w.document.body.textContent = 'Préparation de l’impression…'; } catch (e) { /* fenêtre vide : sans conséquence */ }
      try {
        var r = await preparer(sv, choix, rv.checked, w, function (t) { etat.textContent = t; });
        etat.textContent = r.imprimes ? r.imprimes + ' document(s) prêt(s), ' + r.pages + ' page(s), dans la nouvelle fenêtre. Si la fenêtre d’impression ne s’ouvre pas seule, appuyez sur Ctrl + P.' : 'Rien n’a été imprimé.';
        if (r.refus.length) res.appendChild(h('div', { class: 'se-etat se-rouge', role: 'alert', 'data-dpi-refus': r.refus.length }, h('p', { text: r.refus.length + ' document(s) ne sont PAS dans l’impression. Ouvrez-les un par un depuis le dossier du patient, puis imprimez-les :' }), h('ul', {}, r.refus.map(function (x) { return h('li', { text: x.doc.patient + ', ' + x.doc.libelle + ' : ' + x.raison }); }))));
        (r.refus.length ? res : etat).scrollIntoView({ block: 'nearest' });
      } catch (e) { w.close(); etat.textContent = 'Rien n’a été imprimé.'; throw e; }
      return false;
    } }], { large: true });
  }

  U.impressionDpi = { dialogue: dialogue };
})();
