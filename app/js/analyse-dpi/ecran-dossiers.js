// SPDX-License-Identifier: EUPL-1.2
/*
 * Essai de la lecture des allergies, antécédents, soins et examens (0.189.0) : l'écran. Un patient à la fois ; ce que Tessera a
 * lu, à comparer avec le document d'origine ; puis un seul bilan sans donnée de patient. Rien n'est gardé après la fermeture.
 */
(function () {
  'use strict';
  var A = self.SIC.analyseDpi, N = self.SIC.antecedentsDpi, R = self.SIC.prescriptionsDpi, D = A.dossiers, B = A.prescriptions;
  var NIVEAUX = { oui: ['ok', 'Compris'], relire: ['warn', 'À relire'], non: ['bad', 'Non compris'] };
  function montrer(h, zone, dossiers, enregistrer, recommencer) {
    var verdicts = new Map(), rang = 0, modifie = false, corps = h('div', { class: 'pile' }), texte = h('textarea', { rows: 20, spellcheck: 'false', wrap: 'off', 'aria-label': 'Bilan à relire', 'data-bilan': true }), dit = h('p', { role: 'status', class: 'muted' }), chiffres = h('p', { 'data-chiffres': true }), ouvrir = h('div', { class: 'actions gauche' });
    var choix = h('select', { 'aria-label': 'Patient', onchange: function () { rang = +choix.value; patient(); } }); dossiers.forEach(function (x, i) { choix.append(h('option', { value: i, text: x.patient })); });
    texte.addEventListener('input', function () { modifie = true; });
    function refaire() { texte.value = D.bilan(dossiers, verdicts, self.SIC.VERSION); dit.textContent = modifie ? 'Bilan refait : vos corrections à la main ont été remplacées.' : ''; modifie = false; }
    function resume() {
      var n = { al: 0, an: 0, s: 0, e: 0 }; dossiers.forEach(function (x) { n.al += D.elements(x, 'allergies').length; n.an += D.elements(x, 'antecedents').length; n.s += D.soins(x).length; n.e += D.examens(x).length; });
      chiffres.textContent = 'Lus chez ' + dossiers.length + ' patients : ' + n.al + ' allergies, ' + n.an + ' antécédents, ' + n.s + ' soins et surveillances, ' + n.e + ' examens. Lignes contrôlées par vous : ' + verdicts.size + '.';
    }
    function controle(e) {
      var juste = h('button', { class: 'btn', type: 'button', onclick: function () { noter(verdicts.get(e) === 'juste' ? '' : 'juste'); } }, 'Lecture juste'), faute = h('select', { 'aria-label': 'Signaler une erreur', onchange: function () { noter(faute.value); } }, h('option', { value: '', text: 'Signaler une erreur…' }));
      Object.keys(D.VERDICTS).forEach(function (k) { if (k !== 'juste') faute.append(h('option', { value: k, text: D.VERDICTS[k] })); });
      function afficher() { var v = verdicts.get(e) || ''; juste.setAttribute('aria-pressed', String(v === 'juste')); juste.classList.toggle('primaire', v === 'juste'); faute.value = v === 'juste' ? '' : v; }
      function noter(v) { if (v) verdicts.set(e, v); else verdicts.delete(e); afficher(); resume(); refaire(); }
      afficher(); return h('div', { class: 'actions gauche', role: 'group', 'aria-label': 'Votre contrôle' }, juste, faute);
    }
    function liste(l) { return h('dl', { class: 'rx-compris' }, l.filter(function (x) { return x[1]; }).map(function (x) { return [h('dt', { text: x[0] }), h('dd', { text: x[1] })]; })); }
    function raisons(l) { return l.length ? h('ul', { class: 'rx-raisons' }, l.map(function (t) { return h('li', { text: t }); })) : null; }
    function element(e, x) {
      var v = N.retrouve(e.titre, x.rappel), c = e.raisons.length ? NIVEAUX.relire : ['ok', 'Lu'];
      return h('article', { class: 'rx-lue', 'data-element': true }, h('div', { class: 'rx-face' }, h('strong', { text: e.titre }), ' ', h('span', { class: 'badge ' + c[0], text: c[1] }), raisons(e.raisons.map(function (z) { return N.RAISONS[z]; })),
        liste([['Statut', e.statut], ['Certitude', e.certitude], ['Autre mention', e.autres.join(' ; ')], ['Famille', e.famille], ['Commentaire, recopié', e.commentaire], ['Inactif', e.table ? e.inactif || 'rien de lu dans cette case' : '']].concat((e.cases || []).map(function (c) { return [c.nom || 'Autre case', c.t]; })).concat([ ['Page', String(e.page)], ['En tête des prescriptions', v === null ? '' : v ? 'même nom retrouvé' : 'nom non retrouvé, à comparer']]))), h('div', { class: 'rx-face' }, controle(e)));
    }
    function soin(p) {
      var c = NIVEAUX[p.niveau], d = D.derniere(p), doute = p.faits.some(function (f) { return f.doute; });
      return h('article', { class: 'rx-lue', 'data-soin': true }, h('div', { class: 'rx-face' }, h('h4', { text: 'Dans le DPI, page ' + p.page }), h('strong', { text: p.titre || '(nom introuvable)' }), h('p', { text: p.texte || '(aucune phrase lue)' }), p.mentions.length ? h('p', { class: 'muted', text: p.mentions.join(' ; ') }) : null),
        h('div', { class: 'rx-face' }, h('h4', { text: 'Ce que Tessera comprend' }), h('p', {}, h('span', { class: 'badge ' + c[0], text: c[1] })), raisons(p.raisons.map(function (z) { return R.RAISONS[z][1]; }).concat(doute ? ['réalisations : cases entre deux dates'] : [])),
          liste((p.raisons.indexOf('examen') >= 0 ? [] : B.compris(p)).concat(B.auteurs(p), [['Dates prévues lues', p.faits.length ? p.faits.length + ', dont ' + p.faits.filter(function (f) { return f.valide; }).length + ' validée(s)' : ''], ['Dernière validation', d ? d.valide + (d.par ? ' par ' + d.par : '') + (d.qte ? ' : ' + d.qte : '') + (d.commentaire ? ' (' + d.commentaire + ')' : '') : p.faits.length ? 'aucune lue' : '']])), controle(p)));
    }
    function groupe(titre, etat, l, faire, ecarts) { corps.append(h('h4', { class: 'rx-voie', text: titre })); if (etat) corps.append(h('p', { text: etat })); (ecarts || []).forEach(function (t) { corps.append(h('p', { class: 'alerte-champ', 'data-ecart': true, text: '⚠ ' + t })); }); l.forEach(function (e) { corps.append(faire(e)); }); }
    function patient() {
      var x = dossiers[rang], titre = h('h3', { tabindex: '-1', text: x.patient }), al = x.docs.allergies, ob = x.docs.obstetrique, s = D.soins(x), ex = D.examens(x), pr = x.docs.prescriptions; choix.value = rang; corps.replaceChildren(titre);
      ouvrir.replaceChildren.apply(ouvrir, Object.keys(D.NOMS).filter(function (k) { return x.docs[k]; }).map(function (k) { return h('button', { class: 'btn', type: 'button', onclick: function () { original(x.docs[k]); } }, 'Ouvrir : ' + D.NOMS[k]); }));
      D.alertes(x).forEach(function (t) { corps.append(h('p', { class: 'alerte', text: t })); });
      groupe('Allergies', D.etat(x, 'allergies'), D.elements(x, 'allergies'), function (e) { return element(e, x); }, D.ecarts(x, 'allergies')); groupe('Antécédents', D.etat(x, 'antecedents'), D.elements(x, 'antecedents'), function (e) { return element(e, x); }, D.ecarts(x, 'antecedents'));
      if (ob && ob.doc) groupe('Antécédents obstétricaux', [ob.doc.dit ? 'Le DPI écrit : « ' + ob.doc.dit + ' »' : ''].concat(ob.doc.lignes).filter(Boolean).join(' / ') || 'Rien n’est lu dans ce document.', [], null);
      if (al && al.doc && al.doc.horsTexte.length) corps.append(h('details', { open: true }, h('summary', { text: 'Lignes sans place (' + al.doc.horsTexte.length + ')' }), h('p', { text: al.doc.horsTexte.join(' / ') })));
      if (x.rappel && x.rappel.length) corps.append(h('details', {}, h('summary', { text: 'Rappel écrit en tête des prescriptions' }), x.rappel.map(function (c) { return h('p', { text: c.intitule + ' ' + c.texte }); })));
      var sans = !pr ? 'Aucun document de prescriptions dans la sauvegarde.' : pr.erreur ? 'Document non lu.' : '';
      groupe('Soins et surveillances', sans || (s.length ? '' : 'Aucun soin lu dans le document.'), s, soin); groupe('Examens', sans || (ex.length ? '' : 'Aucun examen lu dans le document.'), ex, soin);
      return titre;
    }
    function aller(d) { rang = (rang + d + dossiers.length) % dossiers.length; patient().focus(); }
    async function original(d) { var w = window.open('', '_blank'); try { var u = URL.createObjectURL(new Blob([await d.lire()], { type: 'application/pdf' })); if (w) w.location = u; setTimeout(function () { URL.revokeObjectURL(u); }, 60000); } catch (e) { if (w) w.close(); dit.textContent = 'Le document n’a pas pu être ouvert.'; } }
    resume(); patient(); refaire();
    zone.replaceChildren(
      h('section', { class: 'panneau pile', 'data-dossiers': true }, h('h2', { text: '2. Contrôler la lecture' }), chiffres,
        h('p', { text: 'Comparez avec les documents d’origine : cinq ou six patients suffisent, en choisissant ceux qui ont des allergies et des antécédents. Tessera recopie les mots du DPI, sans les interpréter et sans aucune alerte.' }),
        h('p', { class: 'alerte', text: 'Cet écran montre des données réelles : ne le photographiez pas et ne le copiez pas. Rien n’entre dans Tessera et rien n’est gardé.' }),
        h('div', { class: 'actions gauche' }, h('button', { class: 'btn', type: 'button', onclick: function () { aller(-1); } }, 'Patient précédent'), choix, h('button', { class: 'btn', type: 'button', onclick: function () { aller(1); } }, 'Patient suivant')), ouvrir, corps),
      h('section', { class: 'panneau pile' }, h('h2', { text: '3. Relire et enregistrer le bilan' }),
        h('p', { text: 'Le bilan ne contient que des nombres, des emplacements et des formes de phrases, sans patient, professionnel, allergie, antécédent, date ni valeur. Lisez-le en entier avant de le transmettre, et effacez tout mot qui serait un nom.' }), texte,
        h('div', { class: 'actions gauche' }, h('button', { class: 'btn primaire', type: 'button', onclick: function () { enregistrer(texte.value, 'essai-lecture-dossiers.txt'); dit.textContent = 'Bilan enregistré dans les téléchargements de ce poste.'; } }, 'Enregistrer le bilan'),
          h('button', { class: 'btn', type: 'button', onclick: async function () { try { await navigator.clipboard.writeText(texte.value); dit.textContent = 'Bilan copié.'; } catch (e) { texte.focus(); texte.select(); dit.textContent = 'Copie refusée par le navigateur : le texte est sélectionné, faites Ctrl + C.'; } } }, 'Copier'),
          h('button', { class: 'btn', type: 'button', onclick: recommencer }, 'Effacer et recommencer')), dit));
  }
  A.ecranDossiers = { montrer: montrer };
})();
