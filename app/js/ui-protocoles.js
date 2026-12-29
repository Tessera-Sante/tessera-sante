// SPDX-License-Identifier: EUPL-1.2
/*
 * Module Prescriptions et surveillance — protocoles avec leur contenu, interface (0.193.0). Logique : listes-soins.js
 * (contenu écrit dans la liste), module-prescriptions.js (droits, prescription déjà en cours, champs).
 * Appliquer un protocole : les soins, surveillances et examens qu'il contient sont montrés cochés, les facultatifs à
 * cocher ; l'agent retire, ajoute ou règle, puis signe une fois. Chaque ligne devient une prescription ordinaire, qui cite
 * le protocole, avec les droits de l'agent pour cet élément de la liste.
 */
(function () {
  'use strict';
  var SIC = self.SIC, U = SIC.ui, h = U.h, P = SIC.prescriptions, L = SIC.listesSoins, C = SIC.crypto;
  var RYTHMES = [['une', 'Une seule fois'], ['heures', 'Chaque jour'], ['jours', 'Tous les X jours'], ['toutes', 'Toutes les X heures']];

  function s() { return U.App.session; }
  function cfg() { return U.config(); }
  function listes() { return U.prescriptions.etat().listes; }
  function pluriel(n, mot) { return n + ' ' + mot + (n > 1 ? 's' : ''); }

  // ------------------------------------------------------------ Dans la liste des protocoles
  /** Résumé du contenu pour le tableau ; signale ce qui n'est plus dans les listes de cette portée. */
  function resume(e, portee) {
    var l = e.lignes || [], fac = l.filter(function (x) { return x.facultatif; }).length, abs = l.filter(function (x) { return !L.trouver(listes(), x.liste, portee, x.element); }).map(function (x) { return x.element; });
    if (!l.length) return h('span', { class: 'muted', text: 'Référence seule' });
    return h('span', {}, pluriel(l.length, 'prescription') + (fac ? ', dont ' + pluriel(fac, 'facultative') : ''), abs.length ? h('div', { class: 'rx-attention', text: 'Absent des listes : ' + abs.join(', ') }) : null);
  }
  /** Contenu d'un protocole, une prescription par bloc ; `lire()` rend les lignes et refuse une ligne incomplète. */
  function editeur(lignes, portee) {
    var zone = h('div', { class: 'pile serre' }), l = [];
    function txt(v, libelle, n, court) { return h('input', { type: 'text', maxlength: n, value: v || '', 'aria-label': libelle, class: court ? 'champ-court' : null }); }
    function bloc(d) {
      var r = d.rythme || { type: 'une' }, cle = d.element ? d.liste + ':' + d.element : '', connu = !cle;
      var el = h('select', { 'aria-label': 'Soin, surveillance ou examen' }, h('option', { value: '', text: 'À choisir' }), L.LIGNES_LISTES.map(function (x) {
        return h('optgroup', { label: L.liste(x.code).libelle }, L.elements(listes(), x.code, portee).map(function (e) { var k = x.code + ':' + e.code; if (k === cle) connu = true; return h('option', { value: k, text: e.libelle, selected: k === cle }); }));
      }), connu ? null : h('option', { value: cle, text: d.element + ' (absent des listes)', selected: true }));
      var ry = h('select', { 'aria-label': 'Rythme' }, RYTHMES.map(function (x) { return h('option', { value: x[0], text: x[1], selected: x[0] === r.type }); }));
      var x = { el: el, ry: ry, n: txt(r.intervalle, 'Nombre de jours ou d’heures', 3, true), hs: txt((r.heures || []).join(', '), 'Heures', 200), jours: txt(d.jours || '', 'Durée en jours', 3, true), fac: h('input', { type: 'checkbox', checked: !!d.facultatif }), si: txt(d.condition, 'Seulement si', 300), cons: txt(d.consigne, 'Consigne', 500) };
      x.lN = h('label', {}, 'Nombre', x.n); x.lH = h('label', {}, 'Heures (vide : heure du début)', x.hs); x.lS = h('label', {}, 'Seulement si (facultatif)', x.si);
      function voir() { x.lN.hidden = ['jours', 'toutes'].indexOf(ry.value) < 0; x.lH.hidden = ['jours', 'heures'].indexOf(ry.value) < 0; x.lS.hidden = ry.value === 'toutes'; }
      ry.addEventListener('change', voir); voir();
      return x;
    }
    function deplacer(i, de) { var x = l.splice(i, 1)[0]; l.splice(i + de, 0, x); dessiner(); }
    function dessiner() {
      U.vider(zone);
      zone.append(h('b', { text: 'Contenu du protocole (' + l.length + ')' }), h('p', { class: 'muted', text: 'Ce qui sera prescrit en une fois. Une prescription facultative n’est pas cochée d’office.' }));
      l.forEach(function (x, i) {
        zone.append(h('fieldset', { class: 'rx-proto-ligne' }, h('legend', { text: 'Prescription ' + (i + 1) }), h('div', { class: 'grille-2' }, h('label', {}, 'Soin, surveillance ou examen', x.el), h('label', {}, 'Rythme', x.ry), x.lN, x.lH, h('label', {}, 'Durée en jours (vide : sans fin)', x.jours), x.lS, h('label', {}, 'Consigne (facultative)', x.cons)),
          h('div', { class: 'rx-actions' }, h('label', { class: 'case' }, x.fac, h('span', { text: 'Facultative' })), i ? h('button', { class: 'btn petit', type: 'button', 'aria-label': 'Monter la prescription ' + (i + 1), onclick: function () { deplacer(i, -1); } }, 'Monter') : null,
            i < l.length - 1 ? h('button', { class: 'btn petit', type: 'button', 'aria-label': 'Descendre la prescription ' + (i + 1), onclick: function () { deplacer(i, 1); } }, 'Descendre') : null, h('button', { class: 'btn petit', type: 'button', 'aria-label': 'Retirer la prescription ' + (i + 1), onclick: function () { l.splice(i, 1); dessiner(); } }, 'Retirer'))));
      });
      zone.append(h('div', {}, h('button', { class: 'btn', type: 'button', onclick: function () { l.push(bloc({})); dessiner(); l[l.length - 1].el.focus(); } }, 'Ajouter une prescription')));
    }
    l = (lignes || []).map(bloc); dessiner();
    return { el: zone, lire: function () {
      var r = L.lireLignes(l.map(function (x) {
        var k = x.el.value.indexOf(':'), hs = L.lireHeures(x.hs.value);
        return { liste: x.el.value.slice(0, k), element: x.el.value.slice(k + 1), rythme: { type: x.ry.value, intervalle: x.n.value, heures: x.lH.hidden ? [] : hs.heures.concat(hs.inconnues) }, jours: x.jours.value.trim(), facultatif: x.fac.checked, condition: x.lS.hidden ? '' : x.si.value, consigne: x.cons.value };
      }));
      if (r.erreurs.length) throw new Error('Contenu du protocole, ' + r.erreurs.join(' ; ') + '.');
      return r.lignes;
    } };
  }

  // ------------------------------------------------------------ Appliquer un protocole au patient
  /** Protocoles du service qui ont un contenu. */
  function disponibles(service) { return L.elements(listes(), 'protocoles', service).filter(function (p) { return (p.lignes || []).length; }); }
  function bouton(c) {
    return c.ecrit && P.peutPrescrire(c.roles, cfg()) && disponibles(c.f.service).length ? h('button', { class: 'btn', type: 'button', onclick: function () { modaleAppliquer(c.f, c.sj, c.roles); } }, 'Appliquer un protocole…') : null;
  }
  function modaleAppliquer(f, sj, roles) {
    var RX = U.prescriptions, ps = disponibles(f.service), medecin = P.peutMedecin(roles, cfg()), proto = null, l = [], corps = h('div', { class: 'pile' }), total = h('p', { class: 'info', 'aria-live': 'polite' });
    var debut = RX.champDate('Début', P.local(Date.now()), true), dernier = debut.lire();
    var sel = h('select', { 'aria-label': 'Protocole', onchange: charger }, h('option', { value: '', text: 'Choisir un protocole' }), ps.map(function (p) { return h('option', { value: p.code, text: p.libelle }); }));
    function categorie(x) { return x.ligne.liste === 'examens' ? 'examen' : 'soin'; }
    /** Champs de la ligne : ceux que l'agent a réglés, sinon ceux du protocole. */
    function champs(x) { return x.F ? x.F.lire() : P.valeursLigne(x.ligne, x.e, dernier); }
    function charger() {
      proto = ps.filter(function (p) { return p.code === sel.value; })[0] || null;
      l = P.contenuProtocole(listes(), f.service, proto, roles, cfg(), P.dePatient(RX.etat(), RX.idsDe(f), sj.id), Date.now());
      l.forEach(function (x) { x.ouvert = !!(x.e && x.origine); x.cb = h('input', { type: 'checkbox', disabled: !x.ouvert, checked: x.ouvert && !x.ligne.facultatif && !x.deja, onchange: compter }); x.F = null; x.detail = h('div', { class: 'pile' }); x.texte = h('div'); });
      dessiner();
    }
    function compter() { var n = l.filter(function (x) { return x.cb.checked; }).length; total.hidden = !proto; total.textContent = n ? pluriel(n, 'prescription') + (n > 1 ? ' cochées' : ' cochée') + ' sur ' + l.length + '.' : 'Aucune prescription cochée.'; }
    function ecrire(x) {
      if (!x.e) { x.texte.textContent = 'Absent des listes du service : à ajouter par le cadre ou l’administrateur.'; return; }
      var v; try { v = P.lire(Object.assign({ categorie: categorie(x) }, champs(x))); } catch (e) { return; }
      x.texte.textContent = RX.resume(Object.assign(v, { patientId: f.id, service: f.service })) + (v.fin ? ' · jusqu’au ' + P.libDate(v.fin) : '') + (v.consigne ? ' · consigne : ' + v.consigne : '');
    }
    function regler(x, v) { x.F = RX.formulaire(categorie(x), x.e, v, f.service); x.detail.replaceChildren(x.F.el); }
    function ligne(x) {
      var nom = x.e ? x.e.libelle : x.ligne.element;
      var b = x.ouvert ? h('button', { class: 'btn petit', type: 'button', 'aria-label': 'Régler ' + nom, 'aria-expanded': 'false', onclick: function () {
        if (!x.F) { regler(x, P.valeursLigne(x.ligne, x.e, dernier)); x.cb.checked = true; x.detail.hidden = false; compter(); } else { x.detail.hidden = !x.detail.hidden; ecrire(x); }
        x.texte.hidden = !x.detail.hidden;   // ouverte, la ligne se lit dans ses champs
        b.setAttribute('aria-expanded', x.detail.hidden ? 'false' : 'true'); b.textContent = x.detail.hidden ? 'Régler…' : 'Replier';
      } }, 'Régler…') : null;
      ecrire(x);
      return h('li', { class: 'rx-ligne', 'data-proto-ligne': x.ligne.element }, h('div', { class: 'rx-tete' }, h('label', { class: 'case' }, x.cb, h('b', { text: nom })),
        x.ligne.condition ? h('span', { class: 'badge', text: 'Sous condition' }) : null, x.deja ? h('span', { class: 'badge warn', text: L.plat(x.deja.libelle) === L.plat(nom) ? 'Déjà prescrit' : 'Déjà prescrit : ' + x.deja.libelle }) : null,
        x.e && !x.origine ? h('span', { class: 'badge', text: 'Non ouvert à votre rôle' }) : null, b), x.texte, x.detail);
    }
    function dessiner() {
      U.vider(corps); compter();
      if (!proto) return;
      [['Prescriptions du protocole', false], ['Facultatives, à cocher si utiles', true]].forEach(function (g) {
        var y = l.filter(function (x) { return x.ligne.facultatif === g[1]; });
        if (y.length) corps.append(h('section', { class: 'rx-categorie' }, h('h2', { text: g[0] + ' (' + y.length + ')' }), h('ul', { class: 'rx-lignes' }, y.map(ligne))));
      });
      corps.append(total);
    }
    // Début changé : les lignes suivent, sauf la date qu'un agent a lui-même réglée sur une ligne
    debut.el.addEventListener('focusout', majDebut); debut.el.addEventListener('change', majDebut); debut.el.addEventListener('click', majDebut);
    function majDebut() {
      var n = debut.lire(), avant = dernier;
      if (!n || n === avant) return;
      dernier = n;
      l.forEach(function (x) {
        if (x.F) {
          var v = null; try { v = x.F.lire(); } catch (e) { v = null; }
          if (v && v.debut === avant) {
            var a = P.valeursLigne(x.ligne, x.e, avant), b = P.valeursLigne(x.ligne, x.e, n);
            v.debut = n; if (v.fin === a.fin) v.fin = b.fin;
            if (String(v.rythme.heures || '') === String(a.rythme.heures || '')) v.rythme.heures = b.rythme.heures;
            regler(x, v);
          }
        }
        ecrire(x);
      });
    }
    dessiner();
    return U.modale('Appliquer un protocole — ' + RX.nomP(f), h('div', { class: 'pile' }, h('div', { class: 'grille-2' }, h('label', {}, 'Protocole', sel), debut.el), corps), [{ texte: 'Annuler' }, { texte: medecin ? 'Prescrire et signer' : 'Enregistrer et signer', classe: 'primaire', action: async function () {
      if (!proto) throw new Error('Choisissez un protocole.');
      if (!debut.lire()) throw new Error('Indiquez la date et l’heure de début.');
      majDebut();
      var pris = l.filter(function (x) { return x.cb.checked && !x.fait; }), n = 0;
      if (!pris.length) throw new Error('Cochez au moins une prescription.');
      // Tout est contrôlé avant la première écriture
      var prets = pris.map(function (x) {
        var d; try { d = Object.assign({ categorie: categorie(x) }, champs(x)); } catch (e) { throw new Error('« ' + x.e.libelle + ' » : ' + e.message); }
        var m = P.manque(d, cfg()); if (m) throw new Error('« ' + x.e.libelle + ' » : ' + m);
        return { x: x, d: Object.assign({ id: 'RX-' + C.hex(C.aleatoire(8)), patientId: f.id, sejour: sj.id, service: f.service, nom: RX.moi(), liste: x.ligne.liste, element: x.e.code, libelle: x.e.libelle, qui: x.e.qui || '', origine: x.origine, protocole: (proto.code + ' · ' + proto.libelle).slice(0, 160) }, d) };
      });
      for (var i = 0; i < prets.length; i++) {
        try { await s().enregistrer('PRESCRIPTION', prets[i].d); }
        catch (e) { throw new Error((n ? pluriel(n, 'prescription') + ' déjà enregistrée' + (n > 1 ? 's' : '') + ' ; ' : '') + '« ' + prets[i].x.e.libelle + ' » n’a pas pu l’être : ' + (e.message || e) + ' Enregistrez de nouveau pour la suite.'); }
        // Écrite : jamais une seconde fois si l'agent recommence après un échec
        prets[i].x.fait = true; prets[i].x.cb.checked = false; prets[i].x.cb.disabled = true; n++;
      }
      U.toast(pluriel(n, 'prescription') + (n > 1 ? ' enregistrées.' : ' enregistrée.'));
    } }], { large: true });
  }

  U.protocoles = { resume: resume, editeur: editeur, bouton: bouton, disponibles: disponibles };
})();
