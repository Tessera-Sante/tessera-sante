// SPDX-License-Identifier: EUPL-1.2
/*
 * Sauvegarde du DPI dans Tessera (0.154.0) : lecture pendant un incident (Secours du DPI → Sauvegarde du DPI), choix de
 * l'administrateur (postes et dossiers, quand la lire, essai des copies). Format et chiffrement : sauvegarde-dpi.js ; copie
 * faite par le gardien du poste qui reçoit la sauvegarde. Un document est déchiffré en mémoire, au moment de l'ouvrir.
 * Sauvegarde entière en une archive (0.171.0) : liste des patients de l'unité, puis leurs documents. Alerte au cadre et à
 * l'administrateur quand aucune nouvelle sauvegarde n'arrive.
 * Choix de la sauvegarde à lire (0.177.0) : à l'activation du mode secours, puis à tout moment de l'incident ; les suivantes
 * sont mises de côté. Comparaison de deux sauvegardes : Tessera montre les écarts, signale ceux qui dépassent les seuils de
 * l'établissement (0.180.0), l'agent conclut.
 */
(function () {
  'use strict';
  var SIC = self.SIC, U = SIC.ui, h = U.h, D = SIC.sauvegardeDpi, S = SIC.secours, TITRE = 16384;
  function s() { return U.App.session; }
  function cfg() { return U.config(); }
  function lib(iso) { var t = Date.parse(iso); return isNaN(t) ? 'date inconnue' : U.date(t); }
  function active() { return SIC.validations.actif(cfg(), D.FONCTION); }
  /** Services dont l'agent peut lire la sauvegarde maintenant. */
  function services() {
    if (!s() || s().formation || !active() || !U.secours.actif() || !s().detientCle(D.CLE)) return [];
    var st = s().etatModule(D.CLE) || S.reduire([]);
    return U.secours.mesServices().filter(function (sv) { return S.peutLireSauvegarde(st, cfg(), sv, U.prescriptions.rolesDans(sv)); });
  }

  // ------------------------------------------------------------ Documents d'un service
  var titres = {};
  async function documents(sv) {
    var rang = D.rangement(sv), noms = await s().dossier.nomsSauvegardeDpi(rang), l = [];
    for (var i = 0; i < noms.length; i++) {
      var k = rang + '/' + noms[i], x = titres[k];
      if (!x) {
        try { x = await s().ouvrirSauvegardeDpi(await s().dossier.lireSauvegardeDpi(rang, noms[i], TITRE), sv, true); x.fichier = noms[i]; x.t = D.dateNom(noms[i]); titres[k] = x; }
        catch (e) { x = { illisible: true, fichier: noms[i], t: D.dateNom(noms[i]), nom: '' }; }
      }
      l.push(x);
    }
    return l;
  }
  // ------------------------------------------------------------ Sauvegarde choisie pendant l'incident (0.177.0)
  function etatSecours() { return s().etatModule(D.CLE) || S.reduire([]); }
  function incident(sv) { return S.enCours(etatSecours(), sv); }
  /** Choix en vigueur dans un service : { copie, motif, le, par, nom }, ou null (la plus récente). */
  function choisie(sv) { var i = incident(sv); return i && i.copie; }
  function deCote(sv, nom) { var c = choisie(sv); return !!c && D.miseDeCote(nom, c.copie); }
  function auteur(x) { return x.nom || s().nomAuteur(x.par); }
  function dateCopie(nom) { return U.date(D.dateNom(nom)); }
  function peutChoisir(sv) { return !!s() && !s().formation && !s().apercu && active() && s().detientCle(D.CLE) && S.droits.peut(U.prescriptions.rolesDans(sv), 'SECOURS_CHOIX', cfg()); }
  var INTACTE = 'Tessera vérifie qu’une copie n’a pas changé depuis sa réception. Il ne peut pas savoir si les données étaient justes en arrivant du DPI.';
  /** Sauvegardes d'un service, avec ce que leurs copies déclarent : [{ copie, t, noms, copies }]. */
  async function listeSauvegardes(sv) {
    var l = await documents(sv), par = {}; l.forEach(function (x) { par[x.fichier] = x; });
    return D.sauvegardes(l.map(function (x) { return x.fichier; })).map(function (g) { g.copies = g.noms.map(function (n) { return par[n]; }); return g; });
  }
  function lots(g) { return g.copies.filter(function (x) { return !x.illisible && D.estLot(x.fichier); }); }
  function resume(g) {
    var l = lots(g), n = g.copies.length - l.length, abimees = g.copies.filter(function (x) { return x.illisible; }).length, r = [];
    if (l.length) r.push(l.reduce(function (m, x) { return m + x.patients; }, 0) + ' patient(s), ' + l.reduce(function (m, x) { return m + x.fichiers; }, 0) + ' fichier(s)');
    if (n - abimees > 0) r.push(n - abimees + ' document(s)');
    if (abimees) r.push(abimees + ' copie(s) illisible(s)');
    return U.date(g.t) + ' : ' + r.join(', ');
  }
  /** Champs du choix : { el, lire() } ; lire() rend { copie, motif }, `copie` vide pour la plus récente. `actuelle` : copie en vigueur. */
  function champsChoix(l, actuelle) {
    // Copie choisie retirée ou absente de ce poste : la sauvegarde qui la précède est celle qui se lit
    var ici = actuelle ? l.filter(function (g) { return !D.miseDeCote(g.copie, actuelle); })[0] : l[0];
    var sel = h('select', { onchange: maj, 'data-dpi-choix': '' }, l.map(function (g, n) { return h('option', { value: n ? g.copie : '', text: resume(g) + (n ? '' : ' (la plus récente)'), selected: g === ici, disabled: n > 0 && g.copies.every(function (x) { return x.illisible; }) }); }));
    var motif = h('select', { onchange: maj }, [h('option', { value: '', text: 'Non précisé' })].concat(S.MOTIFS_COPIE.map(function (m) { return h('option', { value: m, text: m }); }), [h('option', { value: 'autre', text: 'Autre' })]));
    var prec = h('input', { type: 'text', maxlength: 200 }), lPrec = h('label', {}, 'Préciser', prec), lMotif = h('label', {}, 'Pourquoi une sauvegarde plus ancienne (facultatif)', motif);
    var effet = h('p', { class: 'se-etat se-ambre', 'aria-live': 'polite' });
    function maj() {
      lMotif.hidden = effet.hidden = !sel.value; lPrec.hidden = !sel.value || motif.value !== 'autre';
      effet.textContent = sel.value ? 'Tout le service lira la sauvegarde du ' + dateCopie(sel.value) + '. Les plus récentes sont mises de côté, pas supprimées. Ce qui a été prescrit, donné ou noté dans le DPI après cette date n’y figure pas.' : '';
    }
    maj();
    return { el: h('div', { class: 'pile' }, h('label', {}, 'Sauvegarde du DPI à lire', sel), lMotif, lPrec, effet, h('small', { class: 'muted', text: 'En cas d’attaque du serveur du DPI, les dernières sauvegardes ont pu être falsifiées avant d’arriver ici : choisissez-en une d’avant l’attaque. ' + INTACTE })),
      lire: function () { return { copie: sel.value, motif: sel.value ? (motif.value === 'autre' ? prec.value.trim() : motif.value) : '' }; } };
  }
  /** Choix proposé dans la fenêtre d'activation : { el, lire() }, ou null (fonction désactivée, rôle, moins de deux sauvegardes). */
  async function choixActivation(sv) {
    if (!sv || !peutChoisir(sv) || !s().dossier.nomsSauvegardeDpi) return null;
    var l = await listeSauvegardes(sv);
    return l.length > 1 ? champsChoix(l, '') : null;
  }
  async function enregistrerChoix(sv, v) {
    var i = incident(sv); if (!i) throw new Error('Le mode secours n’est pas activé dans ce service.');
    await s().enregistrer('SECOURS_CHOIX', { incident: i.id, saisie: i.saisie, service: sv, copie: v.copie, motif: v.motif, nom: ((s().compteEffectif() || {}).nom || '').slice(0, 80) });
  }
  /** `proposee` : copie déjà désignée (tableau des changements). */
  async function dialogueChoisir(sv, proposee) {
    var l; try { l = await listeSauvegardes(sv); } catch (e) { U.alerte(e.message || String(e)); return; }
    var c = choisie(sv), f = champsChoix(l, proposee || (c ? c.copie : ''));
    return U.modale('Choisir la sauvegarde du DPI : ' + U.libService(sv), h('div', { class: 'pile' }, f.el), [{ texte: 'Annuler' }, { texte: 'Lire cette sauvegarde', classe: 'primaire', action: async function () {
      await enregistrerChoix(sv, f.lire()); U.toast('Sauvegarde à lire enregistrée pour tout le service.'); U.rendreContenu();
    } }], { large: true });
  }
  /** Imports de patients faits depuis une sauvegarde maintenant mise de côté : signalés, jamais annulés d'office. */
  function avisImports(sv) {
    var l = (etatSecours().importsDpi || []).filter(function (x) { return x.service === sv && deCote(sv, x.copie); });
    return l.length ? h('div', { class: 'se-etat se-rouge', role: 'alert', 'data-dpi-imports': '' }, h('p', { text: 'Des patients ont été importés depuis une sauvegarde mise de côté. Tessera ne l’annule pas de lui-même : relisez ces fiches, ou annulez l’import depuis le journal.' }), h('ul', {}, l.map(function (x) { return h('li', { text: 'Import du ' + lib(x.le) + ' par ' + auteur(x) + ', sauvegarde du ' + dateCopie(x.copie) }); }))) : null;
  }
  async function noterImport(sv, copie) { await tracer(sv, { fichier: copie }, 'import'); }

  // ------------------------------------------------------------ Comparer deux sauvegardes
  /** `connus` : Map partagée ; fournie, le contenu des documents est relevé pour être comparé (comparaison-documents.js). */
  async function lireUnites(sv, g, connus) {
    var r = [], l = lots(g);
    for (var i = 0; i < l.length; i++) { var o = await lireCopie(sv, l[i]); await tracer(sv, l[i], 'lu'); var src = SIC.lectureDpi.depuisArchive(o.octets), un = await SIC.lectureDpi.lire(src); if (connus) await SIC.comparaisonDocuments.relever(src, un, connus); r = r.concat(un); }
    return r;
  }
  /** Ouvre un document d'une des sauvegardes comparées ; lecture inscrite au journal, avec le numéro de séjour. */
  function ouvrirPiece(sv, g, fichier, iep) {
    return montrer(fichier.split('/').pop(), async function (forme) {
      for (var x of lots(g)) { var src = SIC.lectureDpi.depuisArchive((await lireCopie(sv, x)).octets); if (src.noms.indexOf(fichier) >= 0) { await tracer(sv, x, forme, iep); return { nom: fichier, octets: await src.lire(fichier) }; } }
      throw new Error('Document introuvable dans cette sauvegarde.');
    });
  }
  var ALERTES = {
    absents: function (x) { return x.n + ' patient(s) sur ' + x.sur + ' (' + x.part + ' %) ne sont plus dans la récente'; },
    nouveaux: function (x) { return x.n + ' patient(s) sur ' + x.sur + ' (' + x.part + ' %) n’étaient pas dans l’ancienne'; },
    identites: function (x) { return x.n + ' patient(s) avec une identité différente pour un même séjour'; },
    documentsMoins: function (x) { return x.n + ' document(s) en moins, pour ' + x.sur + ' dans l’ancienne (' + x.part + ' %), chez les patients présents dans les deux'; },
    documentsPlus: function (x) { return x.n + ' document(s) en plus, pour ' + x.sur + ' dans l’ancienne (' + x.part + ' %), chez les patients présents dans les deux'; }
  };
  ALERTES.traitements = function (x) { return x.n + ' traitement(s) en cours changé(s) ou disparu(s), sur ' + x.sur + ' (' + x.part + ' %)'; };
  ALERTES.signatures = function (x) { return x.n + ' traitement(s) au texte changé, avec les mêmes dates de création et de signature'; };
  /** Changements au-dessus des seuils (0.180.0) : signalés, jamais bloquants, sans conclure. `jours` : temps entre les deux sauvegardes. */
  function blocAlertes(e, jours) {
    var seuils = S.options(cfg()).ecarts, l = SIC.lectureDpi.alertes(e, seuils);
    if (!Object.keys(seuils).some(function (k) { return seuils[k]; })) return null;
    if (!l.length) return h('p', { class: 'se-etat', 'data-dpi-alertes': '0', text: 'Aucun changement au-dessus des seuils de l’établissement. Ce n’est pas une garantie : quelques lignes falsifiées peuvent passer sous les seuils.' });
    return h('div', { class: 'se-etat se-rouge', role: 'alert', 'data-dpi-alertes': l.length }, h('p', {}, h('b', { text: 'Changements importants entre ces deux sauvegardes' })),
      h('ul', {}, l.map(function (x) { return h('li', { text: ALERTES[x.cle](x) + ' (signalé à partir de ' + x.seuil + (x.cle === 'identites' || x.cle === 'signatures' ? '' : ' %') + ').' }); })),
      h('p', { text: (jours >= 2 ? jours + ' jours séparent ces sauvegardes : plus ce temps est long, plus des changements sont normaux. ' : '') + 'Cela peut s’expliquer (entrées, sorties, correction d’une identité) ou venir d’une sauvegarde incomplète ou falsifiée. Vérifiez avec l’équipe et le service informatique avant de vous fier à la récente. Rien n’est bloqué.' }));
  }
  function tableauEcarts(e, jours) {
    function p(x) { return (x.lit ? x.lit + ' · ' : '') + x.nomComplet; }
    function groupe(titre, l, dire) { return h('details', { open: l.length > 0 && l.length <= 15 }, h('summary', { text: titre + ' : ' + l.length }), l.length ? h('ul', {}, l.map(function (x) { return h('li', { text: dire(x) }); })) : null); }
    return h('div', { class: 'pile', 'data-dpi-ecarts': '' }, h('p', { text: e.avant + ' patient(s) dans l’ancienne, ' + e.apres + ' dans la récente.' }), blocAlertes(e, jours),
      groupe('Identité différente pour un même séjour', e.identites, function (x) { return p(x.patient) + ' : ' + x.champs.map(function (c) { return c.libelle + ' « ' + (c.avant || 'vide') + ' » puis « ' + (c.apres || 'vide') + ' »'; }).join(', '); }),
      groupe('Patients absents de la récente', e.partis, p), groupe('Patients nouveaux dans la récente', e.arrives, p),
      groupe('Lit différent', e.lits, function (x) { return x.patient.nomComplet + ' : ' + (x.avant || 'sans lit') + ' puis ' + (x.apres || 'sans lit'); }),
      groupe('Documents en plus ou en moins', e.documents, function (x) { return p(x.patient) + ' : ' + x.avant + ' document(s) puis ' + x.apres + (x.disparus.length ? ' ; absents de la récente : ' + x.disparus.slice(0, 10).join(', ') + (x.disparus.length > 10 ? '…' : '') : ''); }),
      h('p', { class: 'se-etat se-ambre', text: 'Un écart peut être normal : sortie, entrée, changement de lit, document ajouté. L’absence d’écart ne prouve rien non plus : le contenu des documents n’est pas comparé ici (voir « Tableau des changements… »). Ouvrez-les et vérifiez auprès du patient, du médecin ou de la pharmacie.' }));
  }
  async function dialogueComparer(sv) {
    var l; try { l = (await listeSauvegardes(sv)).filter(function (g) { return lots(g).length; }); } catch (e) { U.alerte(e.message || String(e)); return; }
    if (l.length < 2) { U.alerte('Il faut au moins deux sauvegardes entières pour comparer.'); return; }
    var c = choisie(sv), lue = Math.max(0, c ? l.findIndex(function (g) { return !D.miseDeCote(g.copie, c.copie); }) : 0), zone = h('div', { class: 'pile', 'aria-live': 'polite' });
    function choix(n) { return h('select', {}, l.map(function (g, i) { return h('option', { value: i, text: resume(g), selected: i === n }); })); }
    var a = choix(lue ? lue : 1), b = choix(0), bt = h('button', { class: 'btn primaire', type: 'button', onclick: async function () {
      var i = +a.value, j = +b.value; U.vider(zone);
      if (i === j) { zone.appendChild(h('p', { class: 'texte-bad', role: 'alert', text: 'Choisissez deux sauvegardes différentes.' })); return; }
      zone.appendChild(h('p', { class: 'muted', text: 'Lecture des deux sauvegardes…' })); bt.disabled = true;
      try { var e = SIC.lectureDpi.ecarts(await lireUnites(sv, l[Math.max(i, j)]), await lireUnites(sv, l[Math.min(i, j)])); U.vider(zone).appendChild(tableauEcarts(e, Math.round(Math.abs(l[i].t - l[j].t) / 864e5))); }
      catch (x) { U.vider(zone).appendChild(h('p', { class: 'texte-bad', role: 'alert', text: x.message || String(x) })); }
      bt.disabled = false;
    } }, 'Comparer');
    return U.modale('Comparer deux sauvegardes du DPI : ' + U.libService(sv), h('div', { class: 'pile' }, h('p', { class: 'muted', text: 'Pour repérer ce qui a changé d’une sauvegarde à l’autre. Les deux lectures sont inscrites au journal, avec votre nom.' }), h('div', { class: 'grille-2' }, h('label', {}, 'Première sauvegarde', a), h('label', {}, 'Seconde sauvegarde', b)), h('div', { class: 'actions gauche' }, bt), zone), [{ texte: 'Fermer' }], { large: true });
  }

  // ------------------------------------------------------------ Anciennes copies gardées tant que l'incident dure
  var garde = { t: 0, session: null };
  /** Pose ou retire le repère lu par le gardien et par robocopy ; au plus toutes les 10 minutes, sauf `force`. Sans effet sur l'écran. */
  async function tenirGarde(force) {
    var x = s(); if (!x || !x.etat || x.formation || x.apercu || !active() || !U.secours.actif() || !x.detientCle(D.CLE) || !x.dossier || !x.dossier.suspendreSauvegardeDpi) return;
    if (!force && garde.session === x && Date.now() - garde.t < 6e5) return;
    garde = { t: Date.now(), session: x };
    var l = U.secours.mesServices();
    for (var n = 0; n < l.length; n++) {
      try {
        var rang = D.rangement(l[n]), st = etatSecours(), i = S.enCours(st, l[n]), pose = await x.dossier.suspensionSauvegardeDpi(rang);
        if (i) { if (pose !== i.id && (await x.dossier.nomsSauvegardeDpi(rang)).length) await x.dossier.suspendreSauvegardeDpi(rang, i.id); }
        else if (pose) { var fini = st.incidents[st.alias[pose] || pose]; if (fini && fini.arret) await x.dossier.suspendreSauvegardeDpi(rang, ''); }   // incident inconnu ici : saisies pas encore reçues, repère laissé
      } catch (e) { console.error(e); }
    }
  }

  function montrerTexte(nom, o) { return U.modale(nom, h('pre', { class: 'dpi-document', tabindex: '0', text: D.texte(o) }), [{ texte: 'Fermer' }], { large: true }); }
  /** Lit une copie entière ; ouverture inscrite au journal avant tout affichage : sans trace, pas de lecture. */
  async function lireCopie(sv, x) {
    var o = await s().dossier.lireSauvegardeDpi(D.rangement(sv), x.fichier);
    if (!o) throw new Error('Copie introuvable : elle a peut-être été remplacée par une plus récente. Rouvrez la liste.');
    return s().ouvrirSauvegardeDpi(o, sv);
  }
  /** Sauvegarde entière à lire pour un service (la choisie, sinon la dernière), ouverture inscrite au journal : { octets, modifie, copie } (import des patients). */
  async function derniereCopie(sv) {
    var n = (await s().dossier.nomsSauvegardeDpi(D.rangement(sv))).filter(function (x) { return D.estLot(x) && !deCote(sv, x); }).sort(function (a, b) { return D.dateNom(a) - D.dateNom(b); }).pop();
    if (!n) throw new Error('Aucune copie entière de la sauvegarde du DPI pour ce service.');
    var r = await lireCopie(sv, { fichier: n }); await tracer(sv, { fichier: n }, 'lu'); r.copie = n;
    return r;
  }
  async function tracer(sv, x, forme, iep, documents) {
    var i = S.enCours(s().etatModule(D.CLE) || S.reduire([]), sv);
    await s().enregistrer('SECOURS_SAUVEGARDE', Object.assign({ service: sv, copie: x.fichier, incident: i ? i.id : '', forme: forme, nom: ((s().compteEffectif() || {}).nom || '').slice(0, 80) }, iep ? { iep: iep } : {}, documents ? { documents: documents } : {}));
  }
  /**
   * Ouvre un document. `lire()` rend { nom, octets } et a déjà inscrit l'ouverture au journal ; `aCote(nœud, titre)` affiche
   * dans la fenêtre ouverte au lieu d'en ouvrir une autre.
   */
  async function montrer(nom, lire, aCote) {
    var type = D.affichable(nom), w = null;
    if (!type && !await U.confirmer('« ' + nom + ' » ne peut pas être affiché dans Tessera : il va être téléchargé en clair sur ce poste. Supprimez-le après lecture. Continuer ?')) return;
    if (type === 'application/pdf') w = window.open('', '_blank');
    try {
      var r = await lire(type ? 'lu' : 'telecharge');
      if (!type) { U.telechargerOctets(r.nom.split(/[\\/]/).pop(), r.octets, 'application/octet-stream'); return; }
      if (type === 'application/pdf') { if (w) { w.location = URL.createObjectURL(new Blob([r.octets], { type: type })); return; } throw new Error('Le navigateur a bloqué la nouvelle fenêtre : autorisez les fenêtres de Tessera, puis recommencez.'); }
      if (type === 'text/plain') { if (aCote) aCote(h('pre', { class: 'dpi-document', tabindex: '0', text: D.texte(r.octets) }), nom); else montrerTexte(r.nom, r.octets); return; }
      var b = ''; for (var n = 0; n < r.octets.length; n += 32768) b += String.fromCharCode.apply(null, r.octets.subarray(n, n + 32768));
      var img = h('img', { class: 'doc-fichier-image', src: 'data:' + type + ';base64,' + btoa(b), alt: nom });
      if (aCote) aCote(img, nom); else U.modale(r.nom, img, [{ texte: 'Fermer' }], { large: true });
    } catch (e) { if (w) w.close(); U.alerte(e.message || String(e)); }
  }
  async function ouvrir(sv, x) {
    if (deCote(sv, x.fichier) && !await U.confirmer('Cette sauvegarde a été mise de côté par ' + auteur(choisie(sv)) + (choisie(sv).motif ? ' (' + choisie(sv).motif + ')' : '') + '. Ne vous en servez pas pour soigner. L’ouvrir pour vérification ?')) return;
    if (D.estLot(x.fichier)) return ouvrirLot(sv, x);
    return montrer(x.nom, async function (forme) { var r = await lireCopie(sv, x); await tracer(sv, x, forme); return r; });
  }

  // ------------------------------------------------------------ Sauvegarde entière : patients, puis documents
  async function ouvrirLot(sv, x) {
    var zone = h('div', { class: 'pile', 'aria-live': 'polite', 'data-dpi-lot': '' }, h('p', { class: 'muted', text: 'Ouverture de la sauvegarde…' })), source, unites, traces = {};
    U.modale('Sauvegarde du DPI du ' + lib(x.modifie), deCote(sv, x.fichier) ? h('div', { class: 'pile' }, h('p', { class: 'se-etat se-rouge', text: 'Sauvegarde mise de côté : à ouvrir pour vérification seulement.' }), zone) : zone, [{ texte: 'Fermer' }], { large: true });
    function retour(texte, faire) { return h('div', { class: 'actions gauche' }, h('button', { class: 'btn', type: 'button', onclick: faire }, texte)); }
    function libPatient(p) { return (p.nom || p.nomComplet) + ' ' + p.prenom; }
    function liste() {
      var ul = h('ul', { class: 'rx-lignes' }), n = h('p', { class: 'muted', role: 'status' }), chercher = h('input', { type: 'search', placeholder: 'Chercher un patient', 'aria-label': 'Chercher un patient' });
      function dessiner() {
        var q = chercher.value.trim().toLowerCase(), l = []; U.vider(ul);
        unites.forEach(function (u) { u.patients.forEach(function (p) { if (!q || (p.nomComplet + ' ' + libPatient(p) + ' ' + p.lit + ' ' + p.ipp).toLowerCase().indexOf(q) >= 0) l.push(p); }); });
        l.sort(function (a, b) { return a.lit.localeCompare(b.lit, 'fr', { numeric: true }) || libPatient(a).localeCompare(libPatient(b), 'fr'); }).forEach(function (p) {
          ul.appendChild(h('li', { class: 'se-ligne', 'data-dpi': 'patient' }, h('div', { class: 'se-corps' }, h('b', { text: (p.lit ? p.lit + ' · ' : '') + p.nomComplet }), h('small', { class: 'muted', text: 'Né(e) le ' + p.naissance + ', IPP ' + p.ipp + ', entrée le ' + p.entree.slice(0, 16) + (p.present ? '' : ', absent de l’unité au moment de la sauvegarde') })), h('button', { class: 'btn petit primaire', type: 'button', 'aria-label': 'Voir le dossier de ' + p.nomComplet, onclick: function () { dossier(p); } }, 'Voir le dossier')));
        });
        n.textContent = l.length ? '' : 'Aucun patient ne correspond.';
      }
      chercher.addEventListener('input', dessiner); U.vider(zone);
      unites.forEach(function (u) { zone.appendChild(h('p', { class: 'se-etat se-ambre', text: u.libelle + ' : ' + u.patients.length + ' patient(s), extraction du ' + u.extraction + '. Ce qui a été noté dans le DPI après cette heure n’y figure pas.' + (u.absents ? ' ' + u.absents + ' document(s) annoncé(s) par le DPI ne sont pas dans la sauvegarde.' : '') })); });
      zone.append(h('div', { class: 'actions gauche' }, h('button', { class: 'btn', type: 'button', onclick: function () { imprimer(); } }, 'Imprimer des documents…')), chercher, ul, n); dessiner();
    }
    /** Documents à cocher : ceux de l'unité, ou d'un seul patient. */
    function imprimer(p) { return U.impressionDpi.dialogue(sv, { copie: x.fichier, iep: p ? p.iep : '', titre: p ? 'Imprimer des documents : ' + p.nomComplet : '', deja: { fichier: x.fichier, source: source, unites: unites } }); }
    async function dossier(p) {
      try { if (!traces[p.iep]) { await tracer(sv, x, 'lu', p.iep); traces[p.iep] = 1; } } catch (e) { U.alerte(e.message || String(e)); return; }
      var haut = retour('Tous les patients', liste); if (p.iep && p.documents.some(function (d) { return d.fichier; })) haut.appendChild(h('button', { class: 'btn', type: 'button', onclick: function () { imprimer(p); } }, 'Imprimer des documents…'));
      U.vider(zone); zone.append(haut, h('h3', { text: p.nomComplet + (p.lit ? ', ' + p.lit : '') }));
      [['Données du DPI', false], ['Documents du patient', true]].forEach(function (g) {
        var l = p.documents.filter(function (d) { return d.numerise === g[1]; }); if (!l.length) return;
        zone.append(h('h4', { text: g[0] }), h('ul', { class: 'rx-lignes' }, l.map(function (d) {
          return h('li', { class: 'se-ligne', 'data-dpi': d.fichier ? 'piece' : 'absent' }, h('div', { class: 'se-corps' }, h('b', { text: d.libelle || d.type || 'Document' }), h('small', { class: 'muted', text: d.date ? 'Du ' + d.date.slice(0, 16) : '' })),
            d.fichier ? h('button', { class: 'btn petit primaire', type: 'button', 'aria-label': 'Ouvrir ' + d.libelle, onclick: function () { piece(p, d); } }, 'Ouvrir') : h('small', { class: 'muted', text: 'Absent de la sauvegarde' }));
        })));
      });
      if (!p.documents.length) zone.appendChild(h('p', { class: 'muted', text: 'Aucun document pour ce patient.' }));
    }
    function piece(p, d) {
      return montrer(d.fichier.split('/').pop(), async function (forme) { if (forme !== 'lu') await tracer(sv, x, forme, p.iep); return { nom: d.fichier, octets: await source.lire(d.fichier) }; }, function (corps) {
        U.vider(zone); zone.append(retour('Dossier de ' + p.nomComplet, function () { dossier(p); }), h('h3', { text: d.libelle }), corps);
      });
    }
    try { source = SIC.lectureDpi.depuisArchive((await lireCopie(sv, x)).octets); unites = await SIC.lectureDpi.lire(source); await tracer(sv, x, 'lu'); liste(); }
    catch (e) { U.vider(zone).appendChild(h('p', { class: 'texte-bad', role: 'alert', text: e.message || String(e) })); }
  }

  // ------------------------------------------------------------ Alerte : aucune nouvelle sauvegarde
  var suivi = { t: 0, l: [], session: null };
  function concernes() {
    var o = SIC.gardien.options(cfg()), c = s().compteEffectif() || {}, roles = c.roles || [];
    if (!o.actif || !o.dpi.delai || !SIC.gardien.dpiActive(cfg()) || !o.dpiDepose || s().formation || s().apercu) return [];
    if (!s().peut('CONFIG') && !roles.some(function (r) { return /^CADRE/.test(r); })) return [];
    return o.dpi.sources.map(function (x) { return x.service; }).filter(function (x, i, l) { return x && l.indexOf(x) === i && (s().peut('CONFIG') || (c.services || []).indexOf(x) >= 0); });
  }
  /** Bandeau du cadre et de l'administrateur, rempli après la lecture des noms des copies (au plus toutes les 10 minutes) ; null s'ils n'en ont pas. */
  function bandeau() {
    if (!s() || !s().etat || !s().dossier || !s().dossier.nomsSauvegardeDpi) return null;
    var l = concernes(), o = SIC.gardien.options(cfg()), el = h('div', { class: 'se-bandeaux', 'data-dpi-alerte': '' });
    if (!l.length) return null;
    function dire() { U.vider(el); suivi.l.forEach(function (x) { el.appendChild(h('div', { class: 'se-bandeau se-ambre', role: 'status' }, h('span', {}, h('b', { text: 'Sauvegarde du DPI (' + U.libService(x.service) + ') ' }), x.t ? 'aucune nouvelle copie depuis celle du ' + lib(new Date(x.t).toISOString()) + '. Prévenez le service informatique, et vérifiez que le poste qui la reçoit est allumé, avec une session ouverte.' : 'aucune copie reçue. Vérifiez le poste et le dossier dans les réglages du gardien.'))); }); }
    if (suivi.session === s() && Date.now() - suivi.t < 6e5) { dire(); return el; }
    suivi = { t: Date.now(), l: suivi.session === s() ? suivi.l : [], session: s() }; dire();
    Promise.all(l.map(async function (sv) { return { service: sv, t: D.derniere(await s().dossier.nomsSauvegardeDpi(D.rangement(sv)), Date.now()) }; })).then(function (r) {
      var limite = Date.now() - o.dpi.delai * 36e5; suivi.l = r.filter(function (x) { return x.t ? x.t < limite : Date.parse(o.enregistreLe) < limite; }); dire();
    }).catch(function () { /* dossier injoignable : déjà signalé ailleurs */ });
    return el;
  }

  function bouton(sv, x, petit) { return h('button', { class: 'btn petit' + (petit ? '' : ' primaire'), type: 'button', disabled: !!s().apercu, 'aria-label': 'Ouvrir ' + x.nom + ', sauvegarde du ' + lib(x.modifie), onclick: function () { ouvrir(sv, x); } }, 'Ouvrir'); }
  function ligne(sv, x) {
    if (x.illisible) return h('li', { class: 'se-ligne', 'data-dpi': 'illisible' }, h('div', { class: 'se-corps' }, h('b', { text: 'Copie illisible' }), h('small', { class: 'muted', text: 'Sauvegarde du ' + lib(new Date(x.t).toISOString()) + ' : fichier abîmé ou modifié, ou clé pas encore remise.' })));
    return h('li', { class: 'se-ligne', 'data-dpi': D.estLot(x.fichier) ? 'lot' : 'document' }, h('div', { class: 'se-corps' }, h('b', { text: D.estLot(x.fichier) ? 'Dossiers des patients (' + x.nom.replace(/\.zip$/, '') + ')' : x.nom }), h('small', { class: 'muted', text: 'Sauvegarde du ' + lib(x.modifie) + ', copiée ' + (x.fait ? 'le ' + lib(x.fait) + ' ' : '') + 'par le poste ' + (x.poste || 'inconnu') + (x.fichiers ? ' : ' + x.patients + ' patient(s), ' + x.fichiers + ' fichier(s)' : '') }),
      x.versions.length ? h('details', {}, h('summary', { text: x.versions.length + (x.versions.length > 1 ? ' versions précédentes' : ' version précédente') }), h('ul', { class: 'se-detail' }, x.versions.map(function (v) { return h('li', { class: 'en-ligne' }, h('span', { text: lib(v.modifie) }), bouton(sv, v, true)); }))) : null), bouton(sv, x));
  }
  function bloc(sv) {
    var zone = h('div', { class: 'pile', 'aria-live': 'polite' }, h('p', { class: 'muted', text: 'Lecture de la liste…' })), chercher = h('input', { type: 'search', placeholder: 'Chercher un document', 'aria-label': 'Chercher un document' });
    documents(sv).then(function (tout) {
      var ecartees = D.grouper(tout.filter(function (x) { return deCote(sv, x.fichier); })), l = D.grouper(tout.filter(function (x) { return !deCote(sv, x.fichier); })), c = choisie(sv);
      var recent = l.reduce(function (t, x) { return x.illisible ? t : Math.max(t, x.t); }, 0);
      U.vider(zone);
      if (c) zone.appendChild(h('div', { class: 'se-etat se-rouge', 'data-dpi-choisie': '' }, h('p', { text: 'Sauvegarde choisie par ' + auteur(c) + ' le ' + lib(c.le) + (c.motif ? ', motif : ' + c.motif : '') + '. Les plus récentes sont mises de côté.' + (tout.some(function (x) { return x.fichier === c.copie; }) ? '' : ' La copie choisie (' + dateCopie(c.copie) + ') n’est pas dans ce dossier : celle d’avant est montrée.') })));
      var imports = avisImports(sv), deux = D.sauvegardes(tout.map(function (x) { return x.fichier; })).length > 1; if (imports) zone.appendChild(imports);
      if (tout.some(function (x) { return !x.illisible; })) zone.appendChild(h('div', { class: 'actions gauche' }, h('button', { class: 'btn', type: 'button', disabled: !!s().apercu, onclick: function () { U.impressionDpi.dialogue(sv); } }, 'Imprimer des documents…'), !deux ? null : incident(sv) && peutChoisir(sv) ? h('button', { class: 'btn', type: 'button', onclick: function () { dialogueChoisir(sv); } }, 'Choisir une autre sauvegarde…') : null, !deux ? null : h('button', { class: 'btn', type: 'button', disabled: !!s().apercu, onclick: function () { dialogueComparer(sv); } }, 'Comparer deux sauvegardes…'), !deux ? null : h('button', { class: 'btn', type: 'button', disabled: !!s().apercu, onclick: function () { U.tableauDpi.dialogue(sv); } }, 'Tableau des changements…')));
      if (ecartees.length) zone.appendChild(h('details', { 'data-dpi-ecartees': '' }, h('summary', { text: 'Sauvegardes mises de côté' }), h('ul', { class: 'rx-lignes' }, ecartees.map(function (x) { return ligne(sv, x); }))));
      if (!l.length) { zone.appendChild(h('p', { class: 'info', text: 'Aucune copie de la sauvegarde du DPI pour ce service.' })); return; }
      function dessiner() { var q = chercher.value.trim().toLowerCase(), v = l.filter(function (x) { return !q || x.nom.toLowerCase().indexOf(q) >= 0; }); U.vider(ul); v.slice(0, 200).forEach(function (x) { ul.appendChild(ligne(sv, x)); }); n.textContent = v.length > 200 ? '200 documents affichés sur ' + v.length + ' : précisez la recherche.' : v.length ? '' : 'Aucun document ne correspond.'; }
      var ul = h('ul', { class: 'rx-lignes' }), n = h('p', { class: 'muted', role: 'status' });
      if (recent) zone.appendChild(h('p', { class: 'se-etat se-ambre', text: 'Sauvegarde du ' + lib(new Date(recent).toISOString()) + '. Ce qui a été prescrit, donné ou noté dans le DPI après cette heure n’y figure pas. ' + INTACTE }));
      if (l.length > 8) { chercher.addEventListener('input', dessiner); zone.appendChild(chercher); }
      zone.append(ul, n); dessiner();
    }).catch(function (e) { U.vider(zone).appendChild(h('p', { class: 'texte-bad', role: 'alert', text: 'Liste non lue : ' + (e.message || e) })); });
    return h('section', { class: 'panneau pile', 'data-sauvegarde-dpi': sv }, h('h2', { text: U.libService(sv) }), zone);
  }
  function vue() {
    var l = services().filter(function (sv) { return U.App.service === '*' || sv === U.App.service; });
    return h('div', { class: 'pile' }, h('div', { class: 'barre' }, h('h1', { text: 'Sauvegarde du DPI' })),
      h('p', { class: 'muted', text: 'Documents de la dernière sauvegarde du DPI reçue par le service, ou de celle choisie pendant l’incident, en lecture seule. Chaque ouverture et chaque impression sont inscrites au journal, avec votre nom.' }),
      l.length ? l.map(bloc) : h('p', { class: 'info', text: S.options(cfg()).sauvegarde === 'incident' ? 'La sauvegarde du DPI se lit quand le mode secours est activé dans votre service, avec un rôle autorisé.' : 'Votre rôle n’ouvre pas la lecture de la sauvegarde du DPI.' }));
  }

  // ------------------------------------------------------------ Administration
  /** Réglage du module : quand la sauvegarde se lit. */
  function panneauLecture() {
    var o = S.options(cfg()).sauvegarde, sel = h('select', {}, [['incident', 'Seulement quand le mode secours est activé dans le service'], ['toujours', 'À tout moment']].map(function (x) { return h('option', { value: x[0], text: x[1], selected: x[0] === o }); }));
    var e = S.options(cfg()).ecarts, seuils = [['absents', 'Patients absents de la récente (% de l’ancienne)'], ['nouveaux', 'Patients nouveaux dans la récente (% de la récente)'], ['identites', 'Identités différentes (nombre de patients)'], ['documents', 'Documents en plus ou en moins (% de l’ancienne)'], ['traitements', 'Traitements en cours changés ou disparus (% de l’ancienne)'], ['signatures', 'Traitements changés sans nouvelle signature (nombre)']]
      .map(function (x) { return { cle: x[0], libelle: x[1], el: h('input', { type: 'number', min: 0, max: S.ECARTS[x[0]].max, step: 1, value: String(e[x[0]]), 'data-seuil': x[0] }) }; });
    function enregistrer() {
      var v = {};
      for (var i = 0; i < seuils.length; i++) { var x = seuils[i], n = x.el.value === '' ? NaN : Number(x.el.value); if (!S.seuilValide(x.cle, n)) { U.alerte('« ' + x.libelle + ' » : nombre entier de 0 à ' + S.ECARTS[x.cle].max + '.'); return; } v[x.cle] = n; }
      return U.secours.ecrire({ sauvegarde: sel.value, ecarts: v });
    }
    return h('section', { class: 'panneau pile' }, h('h2', { text: 'Lecture de la sauvegarde du DPI' }), h('p', { class: 'muted', text: 'Fonction « ' + (SIC.validations.fonction(D.FONCTION) || {}).libelle + ' » de l’onglet Validations' + (active() ? '.' : ', désactivée.') + ' Les rôles autorisés se règlent dans Rôles et accès ; les postes et les dossiers, dans Sauvegardes et exports → Gardien des postes.' }), h('label', {}, 'La sauvegarde se lit', sel),
      h('h3', { text: 'Changements à signaler entre deux sauvegardes' }), h('p', { class: 'muted', text: 'Quand un agent compare des sauvegardes, Tessera signale un changement à partir de ces valeurs (0 : jamais). Les traitements sont comparés dans le tableau des changements. C’est une alerte, jamais un blocage. Dans une petite unité, un seul départ pèse beaucoup : augmentez les pourcentages si l’alerte apparaît trop souvent.' }),
      h('div', { class: 'grille-2' }, seuils.map(function (x) { return h('label', {}, x.libelle, x.el); })),
      h('div', { class: 'actions gauche' }, h('button', { class: 'btn primaire', type: 'button', onclick: enregistrer }, 'Enregistrer')));
  }
  /** Partie « sauvegarde du DPI » des réglages du gardien : { el, lire() }. `o` : réglages lus (gardien.js). */
  function reglagesPostes(o, frequence) {
    var actifIci = active(), lignes = [], corps = h('div', { class: 'pile' }), freq = frequence(o.frequence, 15), garde = h('input', { type: 'number', min: 1, max: 30, value: String(o.garde) }), delai = h('input', { type: 'number', min: 0, max: 720, value: String(o.delai) }), essai = h('div', { class: 'pile', 'aria-live': 'polite' }), rep = h('p', { class: 'muted' });
    var AUCUN = '\u0001';   // choix « Ne pas copier », jamais un code de service
    function choixService(service, vide) { return (vide || []).concat((cfg().services || []).map(function (y) { return { v: y.code, t: U.libService(y.code) }; })).map(function (y) { return h('option', { value: y.v, text: y.t, selected: y.v === service }); }); }
    function ajouter(x) {
      var plusieurs = !!x.unites, l = { unites: [], poste: h('input', { type: 'text', maxlength: 60, value: x.poste, placeholder: 'POSTE-IDE-1' }), dossier: h('input', { type: 'text', maxlength: 240, value: x.dossier, placeholder: 'C:\\SauvegardeDPI' }), service: h('select', {}, choixService(x.service)),
        sorte: h('select', { onchange: montrer }, h('option', { value: 'service', text: 'Un seul service', selected: !plusieurs }), h('option', { value: 'unites', text: 'Plusieurs unités, un dossier pour chacune', selected: plusieurs })) };
      var nomDossier = h('span', {}), lService = h('label', {}, 'Service', l.service), liste = h('div', { class: 'pile' }), dit = h('p', { class: 'muted', role: 'status' });
      var zone = h('div', { class: 'pile large', 'data-dpi-unites': '' }, h('p', { class: 'muted', text: 'Chaque unité est copiée à part, pour son seul service. Une unité qui n’est pas dans cette liste n’est pas copiée : le gardien la signale.' }), liste,
        h('div', { class: 'actions gauche' }, h('button', { class: 'btn', type: 'button', onclick: trouver }, 'Trouver les unités…'), h('button', { class: 'btn', type: 'button', onclick: function () { unite({ unite: '', service: null }); } }, 'Ajouter une unité')), dit);
      function montrer() { var p = l.sorte.value === 'unites'; lService.hidden = p; zone.hidden = !p; nomDossier.textContent = p ? 'Dossier qui contient toutes les unités' : 'Dossier de la sauvegarde de ce service'; }
      function unite(y) {
        var u = { nom: h('input', { type: 'text', maxlength: 120, value: y.unite }), service: h('select', {}, choixService(y.service === '' ? AUCUN : y.service || '', [{ v: '', t: 'À choisir' }, { v: AUCUN, t: 'Ne pas copier' }])) };
        u.el = h('div', { class: 'grille-3', 'data-dpi-unite': '' }, h('label', {}, 'Dossier de l’unité', u.nom), h('label', {}, 'Service de l’unité', u.service), h('div', { class: 'actions gauche' }, h('button', { class: 'btn', type: 'button', onclick: function () { l.unites.splice(l.unites.indexOf(u), 1); u.el.remove(); } }, 'Retirer cette unité')));
        l.unites.push(u); liste.appendChild(u.el);
      }
      /** Sur le poste qui reçoit la sauvegarde : seuls les noms des dossiers d'unité sont lus. */
      async function trouver() {
        if (!window.showDirectoryPicker) { dit.textContent = 'Ce navigateur ne permet pas de choisir un dossier : ajoutez les unités à la main.'; return; }
        var d, n = 0, vues = 0; try { d = await window.showDirectoryPicker({ id: 'sauvegarde-dpi', mode: 'read' }); } catch (e) { if (e.name !== 'AbortError') dit.textContent = 'Le dossier n’a pas pu être ouvert.'; return; }
        try { for (var nom of await SIC.lectureDpi.unitesDe(d)) { vues++; if (!l.unites.some(function (u) { return u.nom.value.trim().toLowerCase() === nom.toLowerCase(); })) { unite({ unite: nom, service: null }); n++; } } }
        catch (e) { dit.textContent = 'Le dossier n’a pas pu être lu.'; return; }
        dit.textContent = !vues ? 'Aucune unité dans ce dossier : choisissez celui qui contient les dossiers des unités.' : n ? n + (n > 1 ? ' unités ajoutées' : ' unité ajoutée') + ' : choisissez le service de chacune.' : 'Toutes les unités de ce dossier sont déjà dans la liste.';
      }
      l.el = h('fieldset', { class: 'grille-2', 'data-dpi-source': '' }, h('legend', { text: 'Poste qui reçoit la sauvegarde' }), h('label', {}, 'Nom Windows du poste', l.poste), h('label', {}, 'Ce dossier contient', l.sorte), h('label', {}, nomDossier, l.dossier), lService, zone, h('button', { class: 'btn', type: 'button', onclick: function () { lignes.splice(lignes.indexOf(l), 1); l.el.remove(); } }, 'Retirer ce poste'));
      (x.unites || []).forEach(unite); montrer(); lignes.push(l); corps.appendChild(l.el);
    }
    // Un cadre par poste et par dossier : les unités d'un même dossier sont réunies
    var groupes = [], parDossier = {};
    o.sources.forEach(function (x) {
      if (x.unite === undefined) { groupes.push(x); return; }
      var k = x.poste + '|' + x.dossier.toLowerCase(), g = parDossier[k]; if (!g) groupes.push(g = parDossier[k] = { poste: x.poste, service: '', dossier: x.dossier, unites: [] }); g.unites.push({ unite: x.unite, service: x.service });
    });
    groupes.forEach(ajouter);
    async function verifier() {
      U.vider(essai).appendChild(h('p', { class: 'muted', text: 'Vérification…' }));
      var svs = o.sources.map(function (x) { return x.service; }).filter(function (x, i, l) { return x && l.indexOf(x) === i; }), res = [];
      for (var i = 0; i < svs.length; i++) {
        var rang = D.rangement(svs[i]), dit = U.libService(svs[i]) + ' : ';
        try {
          var noms = (await s().dossier.nomsSauvegardeDpi(rang)).sort(), n = noms.pop();
          if (!n) res.push(['bad', dit + 'aucune copie.']);
          else {
            var r = await s().ouvrirSauvegardeDpi(await s().dossier.lireSauvegardeDpi(rang, n), svs[i]); var pt = 0; if (D.estLot(n)) (await SIC.lectureDpi.lire(SIC.lectureDpi.depuisArchive(r.octets))).forEach(function (u) { pt += u.patients.length; });
            r.octets.fill(0); res.push(['ok', dit + (noms.length + 1) + ' copie(s), la plus récente du ' + lib(r.modifie) + ' s’ouvre et son contenu est intact depuis sa réception' + (pt ? ' (' + pt + ' patients).' : '.')]); }
        } catch (e) { res.push(['bad', dit + (e.message || e)]); }
      }
      U.vider(essai); (res.length ? res : [['bad', 'Aucun poste enregistré.']]).forEach(function (x) { essai.appendChild(h('p', { class: x[0] === 'ok' ? 'texte-ok' : 'texte-bad', 'data-dpi-essai': x[0], text: x[1] })); });
    }
    if (actifIci && s().detientCle(D.CLE)) s().cleSauvegardeDpi().then(function (c) { return D.repere(c.publique); }).then(function (r) { rep.textContent = 'Repère de la clé, à comparer avec celui affiché par le gardien : ' + r + '.'; }).catch(function (e) { rep.textContent = e.message; });
    var el = h('div', { class: 'pile', 'data-dpi-postes': '' }, h('h3', { text: 'Sauvegarde du dossier patient informatisé (DPI)' }),
      h('p', { class: 'muted', text: 'Pour ne pas dépendre du seul poste qui reçoit la sauvegarde du DPI. Le gardien de ce poste en fait une copie chiffrée dans les données de Tessera, reprise par les copies locales, le dossier de secours et les clés USB. L’original est seulement lu : il n’est ni modifié, ni déplacé, ni supprimé. La copie se lit dans Secours du DPI.' }),
      actifIci ? [corps, h('div', { class: 'actions gauche' }, h('button', { class: 'btn', type: 'button', onclick: function () { ajouter({ poste: '', service: '', dossier: '' }); } }, 'Ajouter un poste ou un dossier'), h('button', { class: 'btn', type: 'button', onclick: verifier }, 'Vérifier les copies')), essai,
        h('div', { class: 'grille-2' }, h('label', {}, 'Chercher une nouvelle sauvegarde', freq), h('label', {}, 'Garder les anciennes copies (jours, 30 au plus)', garde), h('label', {}, 'Prévenir sans nouvelle sauvegarde depuis (heures ; 0 : jamais)', delai)), h('small', { class: 'muted', text: 'Une falsification plus ancienne que cette durée toucherait toutes les copies : plus elle est longue, plus vous pourrez remonter avant une attaque. Pendant un incident, aucune ancienne copie n’est retirée.' }), h('small', { class: 'muted', text: 'Le délai d’alerte doit dépasser l’écart habituel entre deux sauvegardes du DPI : avec une seule sauvegarde par jour, 12 heures préviendraient tous les jours (choisir par exemple 36 heures).' }), rep]
        : h('p', { class: 'muted', 'data-dpi-inactif': '', text: 'Fonction désactivée. Elle s’active dans Validations, après les avis demandés par l’établissement.' }));
    return { el: el, lire: function () { return { frequence: +freq.value, garde: garde.value === '' ? NaN : Number(garde.value), delai: delai.value === '' ? NaN : Number(delai.value), sources: [].concat.apply([], lignes.map(function (l) {
        var poste = l.poste.value.trim().toUpperCase(), dossier = l.dossier.value.trim().replace(/\\+$/, ''); if (l.sorte.value !== 'unites') return [{ poste: poste, service: l.service.value, dossier: dossier }];
        return (l.unites.length ? l.unites : [{ nom: { value: '' }, service: { value: AUCUN } }]).map(function (u) { return { poste: poste, service: u.service.value === '' ? null : u.service.value === AUCUN ? '' : u.service.value, dossier: dossier, unite: u.nom.value.trim() }; });
      })) }; } };
  }
  /** Clé remise aux postes au prochain enregistrement, ou null si la fonction est désactivée. */
  async function cleADeposer() { return active() ? s().cleSauvegardeDpi() : null; }

  U.sauvegardeDpi = { montrer: montrer, ouvrirPiece: ouvrirPiece, lireUnites: lireUnites, lots: lots, incident: incident, peutChoisir: peutChoisir, dialogueChoisir: dialogueChoisir, ALERTES: ALERTES, listeSauvegardes: listeSauvegardes, resume: resume, deCote: deCote, lireCopie: lireCopie, tracer: tracer, choisie: choisie, dateCopie: dateCopie, choixActivation: choixActivation, enregistrerChoix: enregistrerChoix, noterImport: noterImport, tenirGarde: tenirGarde, derniereCopie: derniereCopie, active: active, services: services, vue: vue, panneauLecture: panneauLecture, reglagesPostes: reglagesPostes, cleADeposer: cleADeposer, bandeau: bandeau };
})();
