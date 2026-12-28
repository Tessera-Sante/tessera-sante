// SPDX-License-Identifier: EUPL-1.2
/*
 * Module Patients — écran d'import de la liste des patients exportée du DPI (logique : import-patients.js).
 * Fichier lu dans le navigateur, jamais copié sur le partage ; saisies enregistrées en un lot annulable (journal du
 * module Patients) ; modèle d'import mémorisé sans aucune donnée de patient.
 * Source au choix (0.172.0) : export de la liste, dossier de la sauvegarde du DPI (seule la liste des patients y est lue) ou
 * dernière copie chiffrée de cette sauvegarde.
 */
(function () {
  'use strict';
  var SIC = self.SIC, U = SIC.ui, h = U.h, IP = SIC.importPatients;
  var NON_FOURNI = '';

  function jj(d) { return d ? d.split('-').reverse().join('/') : ''; }
  function libFiche(f) { return (f.nom || '?') + ' ' + (f.prenom || '') + (f.naissance ? ' (né(e) le ' + jj(f.naissance) + ')' : '') + (f.ipp ? ' — IPP ' + f.ipp : ''); }

  function ouvrir() {
    var lignes = null, modele = null, analyse = null, sauvegarde = null, origine = null;
    var cfg = U.config(), memorises = (cfg.importPatients && cfg.importPatients.modeles) || {};
    var fichier = h('input', { type: 'file', accept: '.csv,.txt,.xlsx,.xlsm' });
    var svDefaut = h('select', {}, U.services().map(function (s) { return h('option', { value: s.code, text: s.libelle, selected: s.code === U.App.service }); }));
    var selModele = h('select', {}, [h('option', { value: '*', text: 'Modèle de l’établissement' })].concat(U.services().map(function (s) { return h('option', { value: s.code, text: 'Modèle du service ' + s.libelle }); })));
    var memoriser = h('input', { type: 'checkbox', checked: true });
    var zoneColonnes = h('div', { class: 'pile' }), zoneApercu = h('div', { class: 'pile' });
    var decisions = { doublons: {}, noms: {}, sorties: {}, ecartees: {} };
    function ln(r) { return sauvegarde ? '' : 'Ligne ' + r.n + ' : '; }

    async function lire() {
      var f = fichier.files[0]; sauvegarde = null;
      U.vider(zoneColonnes); U.vider(zoneApercu); analyse = null;
      if (!f) return;
      try {
        if (/\.(csv|txt)$/i.test(f.name)) {
          var octets = new Uint8Array(await f.arrayBuffer()), texte;
          try { texte = new TextDecoder('utf-8', { fatal: true }).decode(octets); } catch (e) { texte = new TextDecoder('windows-1252').decode(octets); }
          lignes = IP.lireCSV(texte);
        } else {
          var cl = await SIC.xlsx.lire(await f.arrayBuffer());
          lignes = cl.feuilles[Object.keys(cl.feuilles)[0]] || [];
        }
      } catch (e) { zoneColonnes.appendChild(h('div', { class: 'erreur', text: 'Fichier illisible : ' + e.message })); return; }
      var m = memorises[selModele.value] || memorises['*'];
      modele = IP.appliquerModele(lignes, m);
      dessinerColonnes();
    }

    // ---- Sauvegarde du DPI : colonnes connues, seules les unités et les lits sont à faire correspondre
    function modeleSauvegarde() {
      var m = memorises[selModele.value] || memorises['*'] || {};
      return { entete: 0, colonnes: sauvegarde.colonnes, unites: Object.assign({}, m.unites || {}), sexes: {}, lits: Object.assign({}, m.lits || {}) };
    }
    /** `ouvrirSource` rend la source (lecture-dpi.js) ; `service` : service de la copie, proposé pour son unité. */
    async function lireSauvegarde(ouvrirSource, service) {
      origine = null;
      U.vider(zoneColonnes).appendChild(h('p', { class: 'muted', role: 'status', text: 'Lecture de la sauvegarde…' })); U.vider(zoneApercu); analyse = null; lignes = null; fichier.value = '';
      try {
        var x = await ouvrirSource(); sauvegarde = IP.depuisSauvegarde(await SIC.lectureDpi.lire(x)); lignes = sauvegarde.lignes; modele = modeleSauvegarde();
      } catch (e) { sauvegarde = null; U.vider(zoneColonnes).appendChild(h('div', { class: 'erreur', role: 'alert', text: e.message || String(e) })); return; }
      var un = IP.valeursDistinctes(lignes, modele, 'unite');
      if (service && un.length === 1 && modele.unites[un[0].valeur] === undefined) modele.unites[un[0].valeur] = service;
      dessinerColonnes();
      if (un.length && un.every(function (u) { return modele.unites[u.valeur] !== undefined; })) apercu();
    }
    async function choisirDossier() {
      if (!window.showDirectoryPicker) { dossierSimple.click(); return; }
      var d; try { d = await window.showDirectoryPicker({ id: 'sauvegarde-dpi', mode: 'read' }); } catch (e) { if (e.name !== 'AbortError') dossierSimple.click(); return; }
      lireSauvegarde(function () { return SIC.lectureDpi.depuisDossier(d); });
    }
    var dossierSimple = h('input', { type: 'file', webkitdirectory: true, multiple: true, hidden: true, onchange: function () { var l = Array.from(dossierSimple.files); dossierSimple.value = ''; if (l.length) lireSauvegarde(async function () { return SIC.lectureDpi.depuisFichiers(l); }); } });
    function fictive() {
      var st = U.st().patients, n = {}; ['P01', 'P02', 'P05'].forEach(function (k) { n[k] = (st[k] || {}).naissance; });
      var l = SIC.demoDpi.fichiers({ naissances: n });
      return { noms: l.map(function (f) { return f.nom; }), lire: async function (x) { return l.filter(function (f) { return f.nom === x; })[0].contenu; } };
    }

    function dessinerColonnes() {
      U.vider(zoneColonnes); U.vider(zoneApercu); analyse = null;
      var entetes = (lignes[modele.entete] || []).map(function (x) { return x == null ? '' : String(x).trim(); });
      var exemple = lignes[modele.entete + 1] || [];
      function selCol(cle) {
        var sel = h('select', { 'aria-label': 'Colonne pour ' + cle, onchange: function () { modele.colonnes[cle] = sel.value || null; dessinerColonnes(); } },
          [h('option', { value: NON_FOURNI, text: 'Non fourni par l’export : à renseigner dans Tessera' })].concat(entetes.filter(Boolean).map(function (e) { return h('option', { value: e, text: e, selected: e === modele.colonnes[cle] }); })));
        return sel;
      }
      if (sauvegarde) zoneColonnes.append(h('ul', { 'data-import-sauvegarde': '' }, sauvegarde.avis.map(function (t) { return h('li', { text: t }); })),
        h('small', { class: 'muted', text: 'Repris : identité, séjour, chambre et lit. Les médecins, les proches et les documents ne sont pas importés.' }));
      else {
      zoneColonnes.appendChild(h('h3', { text: 'Colonnes (en-tête trouvée ligne ' + (modele.entete + 1) + ', ' + (lignes.length - modele.entete - 1) + ' ligne(s))' }));
      zoneColonnes.appendChild(h('div', { class: 'table-wrap' }, h('table', {},
        h('thead', {}, h('tr', {}, ['Champ de la fiche', 'Colonne de l’export', 'Exemple (1re ligne)'].map(function (t) { return h('th', { text: t }); }))),
        h('tbody', {}, IP.CHAMPS.map(function (c) {
          var i = entetes.indexOf(modele.colonnes[c.cle]);
          return h('tr', {}, h('td', { text: c.libelle }), h('td', {}, selCol(c.cle)), h('td', {}, h('small', { class: 'muted', text: i >= 0 ? String(exemple[i] == null ? '' : exemple[i]) : '—' })));
        })))));
      zoneColonnes.appendChild(h('small', { class: 'muted', text: 'Une même colonne peut servir à plusieurs champs. Le médecin responsable et les commentaires de l’export ne sont jamais importés (risque de données cliniques). Un champ « à renseigner dans Tessera » n’est jamais modifié par l’import.' }));
      }
      // Unités du DPI → services
      var unites = IP.valeursDistinctes(lignes, modele, 'unite');
      if (unites.length) {
        zoneColonnes.appendChild(h('h3', { text: sauvegarde ? 'Unités de la sauvegarde → services' : 'Unités de l’export → services' }));
        zoneColonnes.appendChild(h('div', { class: 'grille-2' }, unites.map(function (u) {
          var cur = modele.unites[u.valeur];
          var sel = h('select', { onchange: function () { modele.unites[u.valeur] = sel.value === '?' ? undefined : sel.value; } },
            [h('option', { value: '?', text: 'À choisir', selected: cur === undefined }), h('option', { value: '', text: 'Écarter de l’import', selected: cur === '' })]
              .concat(U.tousServices().map(function (s) { return h('option', { value: s.code, text: s.libelle, selected: cur === s.code }); })));
          return h('label', {}, u.valeur + ' (' + u.lignes + ' ligne(s))', sel);
        })));
      }
      // Valeurs de sexe non reconnues
      var sexes = IP.valeursDistinctes(lignes, modele, 'sexe').filter(function (x) { return IP.lireSexe(x.valeur) === null; });
      if (sexes.length) {
        zoneColonnes.appendChild(h('h3', { text: 'Valeurs du sexe à faire correspondre' }));
        zoneColonnes.appendChild(h('div', { class: 'grille-2' }, sexes.map(function (x) {
          var cur = modele.sexes[x.valeur];
          var sel = h('select', { onchange: function () { modele.sexes[x.valeur] = sel.value; } }, [['', 'Non renseigné'], ['F', 'Féminin'], ['M', 'Masculin'], ['I', 'Indéterminé']].map(function (o) { return h('option', { value: o[0], text: o[1], selected: (cur || '') === o[0] }); }));
          if (cur === undefined) modele.sexes[x.valeur] = '';
          return h('label', {}, '« ' + x.valeur + ' »', sel);
        })));
      }
      zoneColonnes.appendChild(h('div', { class: 'actions gauche' }, h('button', { class: 'btn primaire', type: 'button', onclick: apercu }, 'Voir l’aperçu')));
    }

    function apercu() {
      if (!modele.colonnes.nom && !modele.colonnes.nomComplet) { SIC.ui.alerte('Attribuez au moins la colonne du nom.'); return; }
      decisions = { doublons: {}, noms: {}, sorties: {}, ecartees: {} };
      analyse = IP.analyser(lignes, modele, U.st().patients, { aujourdhui: sauvegarde && sauvegarde.extraction ? SIC.model.dateLocaleISO(sauvegarde.extraction) : new Date().toISOString().slice(0, 10), extraction: sauvegarde ? sauvegarde.extraction : 0, service: modele.colonnes.unite ? null : svDefaut.value, config: U.config() });
      U.vider(zoneApercu);
      var c = analyse.compte;
      zoneApercu.appendChild(h('h3', { text: 'Aperçu' }));
      zoneApercu.appendChild(h('p', { text: [(c.nouveau || 0) + ' nouveau(x) patient(s)', (c.modifie || 0) + ' fiche(s) ou séjour(s) mis à jour', (c.identique || 0) + ' sans changement', (c.doublon || 0) + ' doublon(s) possible(s) à confirmer', (c.erreur || 0) + ' ligne(s) en erreur', (c.ignoree || 0) + ' ligne(s) écartée(s)', analyse.absents.length + ' patient(s) absent(s) de la liste'].join(' · ') }));
      function section(titre, items, rendu) { if (items.length) zoneApercu.appendChild(h('details', { open: true }, h('summary', { text: titre + ' (' + items.length + ')' }), h('ul', {}, items.map(rendu)))); }
      // Lits de l'export à rattacher aux lits existants (0.29.0) ; correspondance mémorisée avec le modèle d'import
      var inconnus = {}; analyse.lignes.forEach(function (r) { if (r.litInconnu) { var k = r.litInconnu.service + '|' + r.litInconnu.brut; (inconnus[k] = inconnus[k] || { x: r.litInconnu, n: 0 }).n++; } });
      if (Object.keys(inconnus).length) {
        modele.lits = modele.lits || {};
        zoneApercu.appendChild(h('h3', { text: 'Lits de l’export à rattacher aux lits du service' }));
        zoneApercu.appendChild(h('div', { class: 'grille-2' }, Object.keys(inconnus).map(function (k) {
          var x = inconnus[k].x, sel = h('select', { 'aria-label': 'Lit pour ' + x.libelle, onchange: function () { modele.lits[k] = sel.value || undefined; } },
            [h('option', { value: '', text: 'À choisir' }), h('option', { value: '__garder', text: 'Garder tel quel (hors de la liste)' })]
              .concat(SIC.chambres.lits(U.config(), x.service).map(function (l) { return h('option', { value: l.cle, text: l.libelle }); })));
          return h('label', {}, '« ' + x.libelle + ' » (' + U.libService(x.service) + ', ' + inconnus[k].n + ' ligne(s))', sel);
        })));
        zoneApercu.appendChild(h('div', { class: 'actions gauche' }, h('button', { class: 'btn', type: 'button', onclick: apercu }, 'Appliquer les correspondances')));
      }
      var L = analyse.lignes;
      /** Ligne cochée d'avance ; décochée, elle n'est pas importée. */
      function aCocher(r, texte) { var cb = h('input', { type: 'checkbox', checked: true, onchange: function () { if (cb.checked) delete decisions.ecartees[r.n]; else decisions.ecartees[r.n] = true; } }); return h('li', {}, h('label', { class: 'case' }, cb, h('span', { text: texte }))); }
      section('Nouveaux patients', L.filter(function (r) { return r.statut === 'nouveau'; }), function (r) { return aCocher(r, ln(r) + libFiche(r.valeurs) + (r.valeurs.chambre ? ', chambre ' + r.valeurs.chambre + (r.valeurs.lit ? ' lit ' + r.valeurs.lit : '') : '')); });
      section('Fiches ou séjours mis à jour', L.filter(function (r) { return r.statut === 'modifie'; }), function (r) {
        var ch = r.changements.concat(r.sejour ? r.sejour.changements : []);
        return aCocher(r, libFiche(r.fiche) + ' : ' + ch.map(function (x) { return x.libelle + ' ' + (x.avant || '—') + ' → ' + x.apres; }).join(', '));
      });
      section(sauvegarde ? 'Valeurs corrigées ou plus récentes dans Tessera, gardées' : 'Valeurs corrigées dans Tessera, gardées (écart avec l’export)', L.filter(function (r) { return r.ecarts && r.ecarts.length; }), function (r) {
        return h('li', { text: libFiche(r.fiche) + ' : ' + r.ecarts.map(function (x) { return x.libelle + ' ' + x.avant + ' dans Tessera, ' + x.apres + (sauvegarde ? ' dans la sauvegarde' : ' dans l’export') + (x.recent ? ', plus ancienne' : ''); }).join(', ') });
      });
      section('Doublons possibles : à confirmer', L.filter(function (r) { return r.statut === 'doublon'; }), function (r) {
        var sel = h('select', { onchange: function () { decisions.doublons[r.n] = sel.value; } },
          [h('option', { value: '', text: 'À choisir (ligne non importée)' })].concat(r.candidats.map(function (f) { return h('option', { value: f.id, text: 'Même patient que ' + libFiche(f) }); }),
            [h('option', { value: 'nouveau', text: 'Autre patient : nouvelle fiche' }), h('option', { value: 'ignorer', text: 'Ne pas importer cette ligne' })]));
        return h('li', {}, h('div', { text: ln(r) + libFiche(r.valeurs) + (r.valeurs.iep ? ', séjour ' + r.valeurs.iep : '') }), sel);
      });
      section('Découpages du nom à vérifier', L.filter(function (r) { return r.decoupage && r.decoupage.ambigu && r.statut !== 'erreur' && r.statut !== 'ignoree'; }), function (r) {
        var n = h('input', { type: 'text', value: r.valeurs.nom }), p = h('input', { type: 'text', value: r.valeurs.prenom }), nn = h('input', { type: 'text', value: r.valeurs.nomNaissance || '' });
        function maj() { decisions.noms[r.n] = { nom: n.value, prenom: p.value, nomNaissance: nn.value }; }
        [n, p, nn].forEach(function (x) { x.addEventListener('input', maj); });
        return h('li', {}, h('div', { text: 'Ligne ' + r.n + ' : « ' + r.decoupage.brut + ' »' }),
          h('div', { class: 'grille-3' }, h('label', {}, 'Nom', n), h('label', {}, 'Prénom', p), h('label', {}, 'Nom de naissance', nn)));
      });
      section('Lignes en erreur (non importées)', L.filter(function (r) { return r.statut === 'erreur' || (r.erreurs.length && r.statut !== 'ignoree'); }), function (r) { return h('li', { text: (sauvegarde ? libFiche(r.valeurs) + ' : ' : ln(r)) + r.erreurs.join(' ; ') }); });
      section('Absents de la liste : sortie proposée', analyse.absents, function (a) {
        var cb = h('input', { type: 'checkbox', onchange: function () { if (cb.checked) decisions.sorties[a.fiche.id] = date.value; else delete decisions.sorties[a.fiche.id]; } });
        var date = h('input', { type: 'date', value: a.sortie, onchange: function () { if (cb.checked) decisions.sorties[a.fiche.id] = date.value; } });
        return h('li', {}, h('label', { class: 'case' }, cb, h('span', { text: libFiche(a.fiche) + ' — séjour depuis le ' + jj(a.sejours[0] && a.sejours[0].entree) + ' : enregistrer la sortie le ' })), date);
      });
      zoneApercu.appendChild(h('label', { class: 'case' }, memoriser, h('span', {}, (sauvegarde ? 'Mémoriser les correspondances' : 'Mémoriser les colonnes et les correspondances') + ' (sans aucune donnée de patient) : ', selModele)));
    }

    var copies = U.sauvegardeDpi ? U.sauvegardeDpi.services() : [];
    var sources = h('fieldset', { class: 'pile' }, h('legend', { text: 'Depuis la sauvegarde du DPI' }), h('small', { class: 'muted', text: 'Choisissez le dossier de l’unité, ou celui qui contient toutes les unités. Seule la liste des patients est lue ; une sauvegarde incomplète est refusée.' }),
      h('div', { class: 'actions gauche' }, h('button', { class: 'btn', type: 'button', onclick: choisirDossier }, 'Dossier de la sauvegarde…'),
        copies.map(function (sv) { return h('button', { class: 'btn', type: 'button', onclick: function () { lireSauvegarde(async function () { var c = await U.sauvegardeDpi.derniereCopie(sv); origine = { service: sv, copie: c.copie }; return SIC.lectureDpi.depuisArchive(c.octets); }, sv); } }, (U.sauvegardeDpi.choisie(sv) ? 'Copie choisie pendant l’incident (' : 'Dernière copie chiffrée (') + U.libService(sv) + ')'); }),
        U.App.dossier && U.App.dossier.mode === 'demo' && SIC.demoDpi ? h('button', { class: 'btn', type: 'button', onclick: function () { lireSauvegarde(async function () { return fictive(); }); } }, 'Sauvegarde fictive') : null), dossierSimple);
    U.modale('Importer la liste des patients (DPI)', h('div', { class: 'pile' },
      h('p', { class: 'muted', text: 'Liste des patients venant du dossier patient informatisé (DPI) : un export (CSV ou Excel), ou la sauvegarde reçue par le service. Elle est lue sur ce poste et n’est jamais recopiée sur le partage. Rien n’est enregistré avant « Importer ».' }),
      sources,
      h('div', { class: 'grille-2' }, h('label', {}, 'Fichier (.csv, .xlsx)', fichier), h('label', {}, 'Service (si l’export n’a pas de colonne d’unité)', svDefaut)),
      zoneColonnes, zoneApercu), [
      { texte: 'Fermer' },
      { texte: 'Importer', classe: 'primaire', action: async function () {
        if (!analyse) throw new Error('Choisissez un fichier ou une sauvegarde, puis affichez l’aperçu.');
        var r = IP.saisies(analyse, decisions, { extraction: sauvegarde ? sauvegarde.extraction : 0 });
        var att = r.resume.attente ? '\n' + r.resume.attente + ' doublon(s) possible(s) sans décision ne seront pas importés.' : '';
        if (!r.evenements.length && !memoriser.checked) throw new Error('Rien à importer.' + att);
        if (r.evenements.length && !await SIC.ui.confirmer('Enregistrer : ' + r.resume.creees + ' nouvelle(s) fiche(s), ' + r.resume.modifiees + ' fiche(s) mise(s) à jour, ' + r.resume.sejours + ' séjour(s), ' + r.resume.sorties + ' sortie(s) ?' + att + '\n\nL’import est annulable depuis le journal.')) return false;
        if (r.evenements.length) await U.App.session.enregistrerLot(r.evenements, { libelle: sauvegarde ? 'Import des patients depuis la sauvegarde du DPI' : 'Import de la liste des patients (DPI)' });
        // Sauvegarde d'origine gardée au journal, pour signaler l'import si elle est ensuite mise de côté (0.177.0)
        if (r.evenements.length && sauvegarde && origine) { try { await U.sauvegardeDpi.noterImport(origine.service, origine.copie); } catch (e) { SIC.ui.alerte('Import fait, mais la sauvegarde utilisée n’est pas inscrite au journal : ' + (e.message || e)); } }
        if (memoriser.checked) {
          var modeles = JSON.parse(JSON.stringify(memorises));
          // Sauvegarde : les colonnes mémorisées pour l'export CSV ou Excel sont gardées
          var deja = modeles[selModele.value] || {};
          modeles[selModele.value] = sauvegarde ? Object.assign({ colonnes: {}, sexes: {} }, deja, { unites: Object.assign({}, deja.unites, modele.unites), lits: Object.assign({}, deja.lits, modele.lits) }) : IP.modeleAMemoriser(modele);
          await U.App.session.enregistrer('CONFIG', { cle: 'importPatients', valeur: { modeles: modeles } });
        }
        U.toast(r.evenements.length ? 'Liste importée.' : 'Modèle mémorisé.');
      } }], { large: true });
    fichier.addEventListener('change', lire);
    selModele.addEventListener('change', function () { if (sauvegarde) { modele = modeleSauvegarde(); dessinerColonnes(); return; } if (lignes) { var m = memorises[selModele.value]; if (m) { modele = IP.appliquerModele(lignes, m); dessinerColonnes(); } } });
  }

  U.importPatients = { ouvrir: ouvrir };
})();
