// SPDX-License-Identifier: EUPL-1.2
/*
 * Essai de la lecture des prescriptions (0.178.0) : l'écran. À gauche le texte du DPI, à droite ce que Tessera en comprend ;
 * la personne dit si la lecture est juste, puis relit et enregistre un bilan sans donnée de patient. Rien n'est gardé après la
 * fermeture, rien n'entre dans Tessera.
 */
(function () {
  'use strict';
  var A = self.SIC.analyseDpi, R = self.SIC.prescriptionsDpi, B = A.prescriptions;
  var NIVEAUX = { oui: ['ok', 'Compris'], relire: ['warn', 'À relire'], non: ['bad', 'Non compris'] }, ETATS = { encours: 'en cours', terminee: 'terminée', arretee: 'arrêtée', avenir: 'à venir' };
  /** `h` : aide de construction ; `zone` : où afficher ; `lectures` : résultat de `lireTout` ; `enregistrer(texte, nom)`. */
  function montrer(h, zone, lectures, enregistrer, recommencer) {
    var verdicts = new Map(), rang = 0, soins = false, aVoir = false, corps = h('div', { class: 'pile' }), texte = h('textarea', { rows: 20, spellcheck: 'false', wrap: 'off', 'aria-label': 'Bilan à relire', 'data-bilan': true }), dit = h('p', { role: 'status', class: 'muted' }), modifie = false;
    var choix = h('select', { 'aria-label': 'Patient', onchange: function () { rang = +choix.value; patient(); } }), chiffres = h('p', { 'data-chiffres': true });
    lectures.forEach(function (x, i) { choix.append(h('option', { value: i, text: x.patient + (x.doc ? '' : ' (non lu)') })); });
    texte.addEventListener('input', function () { modifie = true; });
    function refaire() { texte.value = B.bilan(lectures, verdicts, self.SIC.VERSION); dit.textContent = modifie ? 'Bilan refait : vos corrections à la main ont été remplacées.' : ''; modifie = false; }
    function resume() {
      var n = { oui: 0, relire: 0, non: 0 }, t = 0; lectures.forEach(function (x) { if (x.doc) x.doc.prescriptions.forEach(function (p) { if (p.traitement) { n[p.niveau]++; t++; } }); });
      chiffres.textContent = t + ' traitements lus chez ' + lectures.length + ' patients : ' + n.oui + ' compris, ' + n.relire + ' à relire, ' + n.non + ' non compris. Lignes contrôlées par vous : ' + verdicts.size + '.';
    }
    /** Colonnes de droite du DPI (0.190.0) : ce qui y est lu, pour le contrôler ; les noms restent à l'écran, jamais dans le bilan. */
    function prises(p) {
      var n = p.faits.length, v = p.faits.filter(function (f) { return f.valide; }).length; if (!n) return null;
      return h('details', { 'data-prises': n }, h('summary', { text: 'Tableau de droite : ' + n + (n > 1 ? ' dates prévues, ' : ' date prévue, ') + v + (v > 1 ? ' validées' : ' validée') }), h('ul', { class: 'rx-raisons' }, p.faits.map(function (f) {
        return h('li', { text: 'Prévu le ' + f.prevu + ' : ' + (f.valide ? 'validé le ' + f.valide + (f.par ? ' par ' + f.par : '') : 'pas de validation') + (f.qte ? ', ' + f.qte : '') + (f.commentaire ? ' (' + f.commentaire + ')' : '') + (f.doute ? ' ; à vérifier, case entre deux dates' : '') }); })));
    }
    function ligne(p) {
      var c = NIVEAUX[p.niveau], groupe = h('div', { class: 'actions gauche', role: 'group', 'aria-label': 'Votre contrôle' });
      var juste = h('button', { class: 'btn', type: 'button', onclick: function () { noter(verdicts.get(p) === 'juste' ? '' : 'juste'); } }, 'Lecture juste');
      var faute = h('select', { 'aria-label': 'Signaler une erreur', onchange: function () { noter(faute.value); } }, h('option', { value: '', text: 'Signaler une erreur…' }));
      Object.keys(B.VERDICTS).forEach(function (k) { if (k !== 'juste') faute.append(h('option', { value: k, text: B.VERDICTS[k] })); });
      function afficher() { var v = verdicts.get(p) || ''; juste.setAttribute('aria-pressed', String(v === 'juste')); juste.classList.toggle('primaire', v === 'juste'); faute.value = v === 'juste' ? '' : v; }
      function noter(v) { if (v) verdicts.set(p, v); else verdicts.delete(p); afficher(); resume(); refaire(); }
      groupe.append(juste, faute); afficher();
      return h('article', { class: 'rx-lue', 'data-niveau': p.niveau },
        h('div', { class: 'rx-face' }, h('h4', { text: 'Dans le DPI, page ' + p.page }), h('strong', { text: p.titre || '(nom introuvable)' }), h('p', { text: p.texte || '(aucune posologie lue)' }), p.partie ? h('p', { class: 'muted', text: 'Phrase entière : ' + p.partie.entier }) : null, p.composants.length ? h('p', { text: 'Composants : ' + p.composants.join(' + ') }) : null, p.mentions.length ? h('p', { class: 'muted', text: p.mentions.join(' ; ') }) : null,
          h('p', { class: 'muted', text: p.evenements.map(function (e) { return e.quoi + ' le ' + e.date + ' à ' + e.heure + (e.par ? ' par ' + e.par : ''); }).join(' ; ') || 'Aucune mention datée lue' })),
        h('div', { class: 'rx-face' }, h('h4', { text: 'Ce que Tessera comprend' }), h('p', {}, h('span', { class: 'badge ' + c[0], text: c[1] }), ' ', h('span', { class: 'muted', text: ETATS[p.etat] ? ETATS[p.etat] + ' à la date de la sauvegarde' : '' })),
          p.raisons.length ? h('ul', { class: 'rx-raisons' }, p.raisons.map(function (z) { return h('li', { text: R.RAISONS[z][1] }); })) : null,
          h('dl', { class: 'rx-compris' }, B.compris(p).concat(B.auteurs(p)).map(function (x) { return [h('dt', { text: x[0] }), h('dd', { text: x[1] || 'non compris' })]; })), prises(p), groupe));
    }
    function patient() {
      var x = lectures[rang], l = x.doc ? x.doc.prescriptions : [], n = l.length, vus = l.filter(function (p) { return (soins || p.traitement) && (!aVoir || p.niveau !== 'oui'); }), cat = null, titre = h('h3', { tabindex: '-1', text: x.patient }); choix.value = rang;
      corps.replaceChildren(titre, h('p', { class: 'muted', text: n ? n + (n > 1 ? ' prescriptions dans le document, ' : ' prescription dans le document, ') + vus.length + (vus.length > 1 ? ' affichées.' : ' affichée.') : 'Aucune prescription à afficher.' }));
      B.alertes(x).forEach(function (t) { corps.append(h('p', { class: 'alerte', text: t })); });
      if (x.doc && x.doc.horsTexte.length) corps.append(h('details', {}, h('summary', { text: 'Lignes sans prescription (' + x.doc.horsTexte.length + ')' }), h('p', { text: x.doc.horsTexte.join(' / ') })));
      vus.forEach(function (p) { if (p.categorie !== cat) { cat = p.categorie; if (cat) corps.append(h('h4', { class: 'rx-voie', text: cat })); } corps.append(ligne(p)); });
      return titre;
    }
    function aller(d) { rang = (rang + d + lectures.length) % lectures.length; patient().focus(); }
    /** Le PDF s'ouvre dans un autre onglet, pour contrôler contre le document d'origine. */
    async function original() { var w = window.open('', '_blank'); try { var u = URL.createObjectURL(new Blob([await lectures[rang].lire()], { type: 'application/pdf' })); if (w) w.location = u; setTimeout(function () { URL.revokeObjectURL(u); }, 60000); } catch (e) { if (w) w.close(); dit.textContent = 'Le document n’a pas pu être ouvert.'; } }
    function option(t, faire) { return h('label', { class: 'case' }, h('input', { type: 'checkbox', onchange: function (ev) { faire(ev.target.checked); patient(); } }), h('span', { text: t })); }
    resume(); patient(); refaire();
    zone.replaceChildren(
      h('section', { class: 'panneau pile', 'data-prescriptions': true }, h('h2', { text: '2. Contrôler la lecture' }), chiffres,
        h('p', { text: 'Comparez avec le document d’origine, patient par patient, et dites si la lecture est juste. « Compris » veut dire que la phrase a été lue en entier, pas qu’elle est juste : contrôlez aussi ces lignes. Tessera ne juge jamais une dose.' }),
        h('p', { class: 'alerte', text: 'Cet écran montre des données réelles : ne le photographiez pas et ne le copiez pas. Rien n’entre dans Tessera et rien n’est gardé.' }),
        h('div', { class: 'actions gauche' }, h('button', { class: 'btn', type: 'button', onclick: function () { aller(-1); } }, 'Patient précédent'), choix, h('button', { class: 'btn', type: 'button', onclick: function () { aller(1); } }, 'Patient suivant'), h('button', { class: 'btn', type: 'button', onclick: original }, 'Ouvrir le document d’origine')),
        h('div', { class: 'actions gauche' }, option('Seulement les lignes à relire ou non comprises', function (v) { aVoir = v; }), option('Montrer aussi les soins et les surveillances', function (v) { soins = v; })), corps),
      h('section', { class: 'panneau pile' }, h('h2', { text: '3. Relire et enregistrer le bilan' }),
        h('p', { text: 'Le bilan ne contient que des nombres et des formes de phrases, sans patient, professionnel, médicament, date ni dose. Lisez-le en entier avant de le transmettre, et effacez tout mot qui serait un nom.' }), texte,
        h('div', { class: 'actions gauche' }, h('button', { class: 'btn primaire', type: 'button', onclick: function () { enregistrer(texte.value, 'essai-lecture-prescriptions.txt'); dit.textContent = 'Bilan enregistré dans les téléchargements de ce poste.'; } }, 'Enregistrer le bilan'),
          h('button', { class: 'btn', type: 'button', onclick: async function () { try { await navigator.clipboard.writeText(texte.value); dit.textContent = 'Bilan copié.'; } catch (e) { texte.focus(); texte.select(); dit.textContent = 'Copie refusée par le navigateur : le texte est sélectionné, faites Ctrl + C.'; } } }, 'Copier'),
          h('button', { class: 'btn', type: 'button', onclick: recommencer }, 'Effacer et recommencer')), dit));
  }
  A.ecranPrescriptions = { montrer: montrer };
})();
