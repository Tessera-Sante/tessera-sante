// SPDX-License-Identifier: EUPL-1.2
/*
 * Essai de la comparaison entre deux sauvegardes (0.182.0) : l'écran. Premier relevé gardé en mémoire, second relevé après
 * l'arrivée de la sauvegarde suivante, contrôle de quelques documents, essai d'impression, puis bilan sans donnée de patient.
 */
(function () {
  'use strict';
  var A = self.SIC.analyseDpi, C = A.comparaison, OUVERTURE = ['', 'oui', 'non, il a fallu faire Ctrl + P', 'non, impossible d’imprimer'], PAPIER = ['', 'conforme à l’original', 'page coupée ou décalée', 'texte ou image manquant', 'mention du bas illisible ou gênante', 'pas imprimé'];
  /** `o` : { zone, choisir(faire), lire(titre, faire(options)), enregistrer(texte, nom), probleme(texte) }. Rend la rubrique à placer dans la page. */
  function creer(h, o) {
    var premier = null, dit = h('p', { role: 'status', 'data-releve': true }), un = h('button', { class: 'btn', type: 'button', onclick: function () { o.choisir(relever1); } }, 'Faire le premier relevé'), deux = h('button', { class: 'btn', type: 'button', disabled: true, onclick: function () { o.choisir(relever2); } }, 'Faire le second relevé');
    window.addEventListener('beforeunload', function (ev) { if (premier && !premier.fictif) ev.preventDefault(); });
    function etat() {
      deux.disabled = !premier; un.textContent = premier ? 'Refaire le premier relevé' : 'Faire le premier relevé';
      dit.textContent = premier ? 'Premier relevé fait le ' + new Date(premier.quand).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) + ' : ' + premier.docs.length + ' documents. Laissez cette page ouverte et verrouillez le poste ; faites le second relevé après l’arrivée de la sauvegarde suivante.' : '';
    }
    async function relever(fichiers) {
      var r = await o.lire('Relevé des documents', function (options) { return C.relever(fichiers, options); }); if (!r) return null;
      if (!r.docs.length) { o.probleme(r.coupe ? 'Relevé arrêté.' : 'Aucun document de patient trouvé. Choisissez le dossier qui contient les dossiers des patients (« NOMPRENOM_IPP »).'); return null; }
      if (r.doubles > r.docs.length / 2) { o.probleme('Ce dossier contient plusieurs fois les mêmes documents : choisissez une seule sauvegarde.'); return null; }
      return r;
    }
    async function relever1(fichiers) { var r = await relever(fichiers); if (!r) return; premier = r; etat(); montrer(r, null); }
    async function relever2(fichiers) {
      var a = premier, r = await relever(fichiers); if (!r) return; var c = C.comparer(a, r);
      if (!c.communs) { o.probleme('Aucun patient commun avec le premier relevé : ce n’est pas la même unité.'); return; }
      montrer(a, c);
    }
    async function fictif() { var l = A.exemples.fichiersDeuxSauvegardes(), a = await relever(l[0]); if (!a) return; var b = await relever(l[1]); if (b) montrer(a, C.comparer(a, b)); }

    function montrer(a, c) {
      var b = c ? c.b : a, verdicts = new Map(), reponses = { ouverture: '', papier: '' }, texte = h('textarea', { rows: 24, spellcheck: 'false', wrap: 'off', 'aria-label': 'Bilan à relire', 'data-bilan-comparaison': true }), info = h('p', { role: 'status', class: 'muted' }), modifie = false;
      var nav = /(Edg|Chrome|Firefox)\/(\d+)/.exec((navigator.userAgent.match(/Edg\/\d+/) || [navigator.userAgent])[0]), l = c ? C.exemples(c) : [], rang = 0, corps = h('div', { class: 'pile' });
      texte.addEventListener('input', function () { modifie = true; });
      function refaire() {
        texte.value = C.bilan(a, c, verdicts, [['Fenêtre d’impression ouverte d’elle-même', reponses.ouverture || 'pas essayé'], ['Papier', reponses.papier || 'pas essayé']], self.SIC.VERSION, nav ? nav[0].replace('/', ' ') : '');
        info.textContent = modifie ? 'Bilan refait : vos corrections à la main ont été remplacées.' : ''; modifie = false;
      }
      async function ouvrir(faire) { var w = window.open('', '_blank'); try { var u = URL.createObjectURL(new Blob([await faire()], { type: 'application/pdf' })); if (w) w.location = u; else info.textContent = 'Le navigateur a bloqué le nouvel onglet : autorisez-le, puis recommencez.'; setTimeout(function () { URL.revokeObjectURL(u); }, 600000); } catch (e) { if (w) w.close(); info.textContent = 'Le document n’a pas pu être ouvert : la sauvegarde a peut-être été remplacée depuis le relevé.'; } }
      function voir() {
        var p = l[rang], x = p.ecarts, choix = h('select', { 'aria-label': 'Votre contrôle', onchange: function () { if (choix.value) verdicts.set(p, choix.value); else verdicts.delete(p); refaire(); } }, h('option', { value: '', text: 'Votre contrôle…' }));
        Object.keys(C.VERDICTS).forEach(function (k) { choix.append(h('option', { value: k, text: C.VERDICTS[k] })); }); choix.value = verdicts.get(p) || '';
        function liste(titre, v) { return h('div', { class: 'rx-face' }, h('h4', { text: titre }), v.length ? h('ul', { class: 'rx-raisons' }, v.slice(0, 60).map(function (u) { return h('li', { text: 'Page ' + u.page + ' : ' + u.t }); })) : h('p', { class: 'muted', text: 'Rien.' }), v.length > 60 ? h('p', { class: 'muted', text: '… et ' + (v.length - 60) + ' autres.' }) : null); }
        var titre = h('h3', { tabindex: '-1', text: (rang + 1) + ' sur ' + l.length + ' : ' + p.b.nom + ', ' + p.b.fichier });
        corps.replaceChildren(titre, h('p', { text: C.ETATS[p.etat].replace(/^./, function (z) { return z.toUpperCase(); }) + '.' }),
          h('article', { class: 'rx-lue', 'data-niveau': p.etat === 'contenu' ? 'relire' : 'oui' }, liste('Seulement dans le premier relevé', x.moins.concat(x.paires.map(function (y) { return y[0]; }))), liste('Seulement dans le second relevé', x.plus.concat(x.paires.map(function (y) { return y[1]; })))),
          h('div', { class: 'actions gauche' }, h('button', { class: 'btn', type: 'button', onclick: function () { aller(-1); } }, 'Précédent'), h('button', { class: 'btn', type: 'button', onclick: function () { aller(1); } }, 'Suivant'), h('button', { class: 'btn', type: 'button', onclick: function () { ouvrir(p.b.lire); } }, 'Ouvrir le document du second relevé'), choix));
        return titre;
      }
      function aller(d) { rang = (rang + d + l.length) % l.length; voir().focus(); }
      /** Trois petits documents au plus, un numérisé si possible, réunis comme le fait Tessera. */
      function imprimer() {
        var bons = b.docs.filter(function (d) { return d.impression === 'oui'; }).sort(function (x, y) { return x.pages - y.pages || x.taille - y.taille; }), pris = bons.filter(function (d) { return d.unites && !d.unites.length; }).slice(0, 1); bons.forEach(function (d) { if (pris.length < 3 && pris.indexOf(d) < 0 && !pris.some(function (x) { return x.fichier === d.fichier; })) pris.push(d); });
        if (!pris.length) { info.textContent = 'Aucun document ne peut être réuni pour l’impression.'; return; }
        ouvrir(async function () { var m = []; for (var d of pris) m.push({ octets: await d.lire(), mention: 'Essai d’impression de Tessera, à détruire' }); var r = await self.SIC.pdfAssemblage.assembler(m, { rectoVerso: true, imprimer: true }); if (!r.octets) throw new Error('refus'); return r.octets; });
      }
      function reponse(nom, cle, valeurs) { var s = h('select', { 'aria-label': nom, onchange: function () { reponses[cle] = s.value; refaire(); } }); valeurs.forEach(function (v) { s.append(h('option', { value: v, text: v || 'À renseigner' })); }); return h('label', {}, nom + ' ', s); }
      refaire(); if (l.length) voir();
      o.zone.replaceChildren.apply(o.zone, [
        !c ? h('section', { class: 'panneau pile' }, h('h2', { text: 'Premier relevé fait' }), h('p', { text: 'Il manque le second pour comparer. Laissez cette page ouverte et verrouillez le poste : le texte des documents est gardé en mémoire et disparaît si la page est fermée. Quand la sauvegarde suivante est arrivée, cliquez sur « Faire le second relevé » et choisissez de nouveau le dossier.' })) : null,
        c && c.paires.every(function (p) { return p.etat === 'octets'; }) ? h('p', { class: 'alerte', text: 'Tous les documents sont identiques : c’est sans doute la même sauvegarde. Attendez la suivante, puis refaites le second relevé.' }) : null,
        l.length ? h('section', { class: 'panneau pile', 'data-comparaison': true }, h('h2', { text: 'Contrôler quelques documents' }), h('p', { text: 'Voici ce que Tessera voit comme différent. Contrôlez-en une dizaine et dites si c’est juste.' }), h('p', { class: 'alerte', text: 'Cet écran montre des données réelles : ne le photographiez pas et ne le copiez pas. Rien n’entre dans Tessera et rien n’est gardé.' }), corps) : null,
        h('section', { class: 'panneau pile' }, h('h2', { text: 'Essayer l’impression (facultatif)' }), h('p', { text: 'Réunit trois petits documents au plus, comme le fera Tessera. Ce sont de vrais documents : annulez dans la fenêtre d’impression, ou récupérez et détruisez le papier.' }), h('div', { class: 'actions gauche' }, h('button', { class: 'btn', type: 'button', onclick: imprimer }, 'Essayer l’impression')), reponse('La fenêtre d’impression s’est-elle ouverte d’elle-même ?', 'ouverture', OUVERTURE), reponse('Le papier est-il conforme ?', 'papier', PAPIER)),
        h('section', { class: 'panneau pile' }, h('h2', { text: 'Relire et enregistrer le bilan' }), h('p', { text: 'Le bilan ne contient que des nombres et des formes de lignes, sans patient, professionnel, médicament, date ni dose. Lisez-le en entier avant de le transmettre, et effacez tout mot qui serait un nom.' }), texte,
          h('div', { class: 'actions gauche' }, h('button', { class: 'btn primaire', type: 'button', onclick: function () { o.enregistrer(texte.value, 'essai-comparaison-documents.txt'); info.textContent = 'Bilan enregistré dans les téléchargements de ce poste.'; } }, 'Enregistrer le bilan'), h('button', { class: 'btn', type: 'button', onclick: function () { o.zone.replaceChildren(); } }, 'Fermer ce résultat')), info)
      ].filter(Boolean));
    }
    return [h('h3', { text: 'Essayer la comparaison entre deux sauvegardes' }), h('p', { text: 'Le DPI remplace sa sauvegarde à chaque fois : la page fait un premier relevé des documents, puis un second après l’arrivée de la sauvegarde suivante, et dit ce qui a changé. Tous les documents des patients sont lus, numérisés compris. Le premier relevé donne déjà un bilan.' }),
      h('div', { class: 'actions gauche' }, un, deux, h('button', { class: 'btn', type: 'button', onclick: fictif }, 'Essayer avec deux sauvegardes fictives')), dit];
  }
  A.ecranComparaison = { creer: creer };
})();
