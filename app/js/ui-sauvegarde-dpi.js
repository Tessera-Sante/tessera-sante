// SPDX-License-Identifier: EUPL-1.2
/*
 * Sauvegarde du DPI dans Tessera (0.154.0) : lecture pendant un incident (Secours du DPI → Sauvegarde du DPI), choix de
 * l'administrateur (postes et dossiers, quand la lire, essai des copies). Format et chiffrement : sauvegarde-dpi.js ; copie
 * faite par le gardien du poste qui reçoit la sauvegarde. Un document est déchiffré en mémoire, au moment de l'ouvrir.
 * Sauvegarde entière en une archive (0.171.0) : liste des patients de l'unité, puis leurs documents. Alerte au cadre et à
 * l'administrateur quand aucune nouvelle sauvegarde n'arrive.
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
    return D.grouper(l);
  }
  function montrerTexte(nom, o) { return U.modale(nom, h('pre', { class: 'dpi-document', tabindex: '0', text: D.texte(o) }), [{ texte: 'Fermer' }], { large: true }); }
  /** Lit une copie entière ; ouverture inscrite au journal avant tout affichage : sans trace, pas de lecture. */
  async function lireCopie(sv, x) {
    var o = await s().dossier.lireSauvegardeDpi(D.rangement(sv), x.fichier);
    if (!o) throw new Error('Copie introuvable : elle a peut-être été remplacée par une plus récente. Rouvrez la liste.');
    return s().ouvrirSauvegardeDpi(o, sv);
  }
  /** Dernière sauvegarde entière copiée pour un service, ouverture inscrite au journal : { octets, modifie } (import des patients). */
  async function derniereCopie(sv) {
    var n = (await s().dossier.nomsSauvegardeDpi(D.rangement(sv))).filter(D.estLot).sort(function (a, b) { return D.dateNom(a) - D.dateNom(b); }).pop();
    if (!n) throw new Error('Aucune copie entière de la sauvegarde du DPI pour ce service.');
    var r = await lireCopie(sv, { fichier: n }); await tracer(sv, { fichier: n }, 'lu');
    return r;
  }
  async function tracer(sv, x, forme, iep) {
    var i = S.enCours(s().etatModule(D.CLE) || S.reduire([]), sv);
    await s().enregistrer('SECOURS_SAUVEGARDE', Object.assign({ service: sv, copie: x.fichier, incident: i ? i.id : '', forme: forme, nom: ((s().compteEffectif() || {}).nom || '').slice(0, 80) }, iep ? { iep: iep } : {}));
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
    if (D.estLot(x.fichier)) return ouvrirLot(sv, x);
    return montrer(x.nom, async function (forme) { var r = await lireCopie(sv, x); await tracer(sv, x, forme); return r; });
  }

  // ------------------------------------------------------------ Sauvegarde entière : patients, puis documents
  async function ouvrirLot(sv, x) {
    var zone = h('div', { class: 'pile', 'aria-live': 'polite', 'data-dpi-lot': '' }, h('p', { class: 'muted', text: 'Ouverture de la sauvegarde…' })), source, unites, traces = {};
    U.modale('Sauvegarde du DPI du ' + lib(x.modifie), zone, [{ texte: 'Fermer' }], { large: true });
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
      zone.append(chercher, ul, n); dessiner();
    }
    async function dossier(p) {
      try { if (!traces[p.iep]) { await tracer(sv, x, 'lu', p.iep); traces[p.iep] = 1; } } catch (e) { U.alerte(e.message || String(e)); return; }
      U.vider(zone); zone.append(retour('Tous les patients', liste), h('h3', { text: p.nomComplet + (p.lit ? ', ' + p.lit : '') }));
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
    return o.dpi.sources.map(function (x) { return x.service; }).filter(function (x, i, l) { return l.indexOf(x) === i && (s().peut('CONFIG') || (c.services || []).indexOf(x) >= 0); });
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
    return h('li', { class: 'se-ligne', 'data-dpi': D.estLot(x.fichier) ? 'lot' : 'document' }, h('div', { class: 'se-corps' }, h('b', { text: D.estLot(x.fichier) ? 'Dossiers des patients (' + x.nom.replace(/\.zip$/, '') + ')' : x.nom }), h('small', { class: 'muted', text: 'Sauvegarde du ' + lib(x.modifie) + ', copiée par le poste ' + (x.poste || 'inconnu') + (x.fichiers ? ' : ' + x.patients + ' patient(s), ' + x.fichiers + ' fichier(s)' : '') }),
      x.versions.length ? h('details', {}, h('summary', { text: x.versions.length + (x.versions.length > 1 ? ' versions précédentes' : ' version précédente') }), h('ul', { class: 'se-detail' }, x.versions.map(function (v) { return h('li', { class: 'en-ligne' }, h('span', { text: lib(v.modifie) }), bouton(sv, v, true)); }))) : null), bouton(sv, x));
  }
  function bloc(sv) {
    var zone = h('div', { class: 'pile', 'aria-live': 'polite' }, h('p', { class: 'muted', text: 'Lecture de la liste…' })), chercher = h('input', { type: 'search', placeholder: 'Chercher un document', 'aria-label': 'Chercher un document' });
    documents(sv).then(function (l) {
      var recent = l.reduce(function (t, x) { return x.illisible ? t : Math.max(t, x.t); }, 0);
      U.vider(zone);
      if (!l.length) { zone.appendChild(h('p', { class: 'info', text: 'Aucune copie de la sauvegarde du DPI pour ce service.' })); return; }
      function dessiner() { var q = chercher.value.trim().toLowerCase(), v = l.filter(function (x) { return !q || x.nom.toLowerCase().indexOf(q) >= 0; }); U.vider(ul); v.slice(0, 200).forEach(function (x) { ul.appendChild(ligne(sv, x)); }); n.textContent = v.length > 200 ? '200 documents affichés sur ' + v.length + ' : précisez la recherche.' : v.length ? '' : 'Aucun document ne correspond.'; }
      var ul = h('ul', { class: 'rx-lignes' }), n = h('p', { class: 'muted', role: 'status' });
      if (recent) zone.appendChild(h('p', { class: 'se-etat se-ambre', text: 'Sauvegarde du ' + lib(new Date(recent).toISOString()) + '. Ce qui a été prescrit, donné ou noté dans le DPI après cette heure n’y figure pas.' }));
      if (l.length > 8) { chercher.addEventListener('input', dessiner); zone.appendChild(chercher); }
      zone.append(ul, n); dessiner();
    }).catch(function (e) { U.vider(zone).appendChild(h('p', { class: 'texte-bad', role: 'alert', text: 'Liste non lue : ' + (e.message || e) })); });
    return h('section', { class: 'panneau pile', 'data-sauvegarde-dpi': sv }, h('h2', { text: U.libService(sv) }), zone);
  }
  function vue() {
    var l = services().filter(function (sv) { return U.App.service === '*' || sv === U.App.service; });
    return h('div', { class: 'pile' }, h('div', { class: 'barre' }, h('h1', { text: 'Sauvegarde du DPI' })),
      h('p', { class: 'muted', text: 'Documents de la dernière sauvegarde du DPI reçue par le service, en lecture seule. Chaque ouverture est inscrite au journal, avec votre nom.' }),
      l.length ? l.map(bloc) : h('p', { class: 'info', text: S.options(cfg()).sauvegarde === 'incident' ? 'La sauvegarde du DPI se lit quand le mode secours est activé dans votre service, avec un rôle autorisé.' : 'Votre rôle n’ouvre pas la lecture de la sauvegarde du DPI.' }));
  }

  // ------------------------------------------------------------ Administration
  /** Réglage du module : quand la sauvegarde se lit. */
  function panneauLecture() {
    var o = S.options(cfg()).sauvegarde, sel = h('select', {}, [['incident', 'Seulement quand le mode secours est activé dans le service'], ['toujours', 'À tout moment']].map(function (x) { return h('option', { value: x[0], text: x[1], selected: x[0] === o }); }));
    return h('section', { class: 'panneau pile' }, h('h2', { text: 'Lecture de la sauvegarde du DPI' }), h('p', { class: 'muted', text: 'Fonction « ' + (SIC.validations.fonction(D.FONCTION) || {}).libelle + ' » de l’onglet Validations' + (active() ? '.' : ', désactivée.') + ' Les rôles autorisés se règlent dans Rôles et accès ; les postes et les dossiers, dans Sauvegardes et exports → Gardien des postes.' }), h('label', {}, 'La sauvegarde se lit', sel),
      h('div', { class: 'actions gauche' }, h('button', { class: 'btn primaire', type: 'button', onclick: function () { U.secours.ecrire({ sauvegarde: sel.value }); } }, 'Enregistrer')));
  }
  /** Partie « sauvegarde du DPI » des réglages du gardien : { el, lire() }. `o` : réglages lus (gardien.js). */
  function reglagesPostes(o, frequence) {
    var actifIci = active(), lignes = [], corps = h('div', { class: 'pile' }), freq = frequence(o.frequence, 15), garde = h('input', { type: 'number', min: 1, max: 30, value: String(o.garde) }), delai = h('input', { type: 'number', min: 0, max: 720, value: String(o.delai) }), essai = h('div', { class: 'pile', 'aria-live': 'polite' }), rep = h('p', { class: 'muted' });
    function ajouter(x) {
      var l = { poste: h('input', { type: 'text', maxlength: 60, value: x.poste, placeholder: 'POSTE-IDE-1' }), service: h('select', {}, (cfg().services || []).map(function (y) { return h('option', { value: y.code, text: U.libService(y.code), selected: y.code === x.service }); })), dossier: h('input', { type: 'text', maxlength: 240, value: x.dossier, placeholder: 'C:\\SauvegardeDPI\\unite-1' }) };
      l.el = h('fieldset', { class: 'grille-2', 'data-dpi-source': '' }, h('legend', { text: 'Poste qui reçoit la sauvegarde' }), h('label', {}, 'Nom Windows du poste', l.poste), h('label', {}, 'Service', l.service), h('label', {}, 'Dossier de la sauvegarde de ce service (dossier de l’unité s’il y en a plusieurs)', l.dossier), h('button', { class: 'btn', type: 'button', onclick: function () { lignes.splice(lignes.indexOf(l), 1); l.el.remove(); } }, 'Retirer ce poste'));
      lignes.push(l); corps.appendChild(l.el);
    }
    o.sources.forEach(ajouter);
    async function verifier() {
      U.vider(essai).appendChild(h('p', { class: 'muted', text: 'Vérification…' }));
      var svs = o.sources.map(function (x) { return x.service; }).filter(function (x, i, l) { return l.indexOf(x) === i; }), res = [];
      for (var i = 0; i < svs.length; i++) {
        var rang = D.rangement(svs[i]), dit = U.libService(svs[i]) + ' : ';
        try {
          var noms = (await s().dossier.nomsSauvegardeDpi(rang)).sort(), n = noms.pop();
          if (!n) res.push(['bad', dit + 'aucune copie.']);
          else {
            var r = await s().ouvrirSauvegardeDpi(await s().dossier.lireSauvegardeDpi(rang, n), svs[i]); var pt = 0; if (D.estLot(n)) (await SIC.lectureDpi.lire(SIC.lectureDpi.depuisArchive(r.octets))).forEach(function (u) { pt += u.patients.length; });
            r.octets.fill(0); res.push(['ok', dit + (noms.length + 1) + ' copie(s), la plus récente du ' + lib(r.modifie) + ' s’ouvre et son contenu est intact' + (pt ? ' (' + pt + ' patients).' : '.')]); }
        } catch (e) { res.push(['bad', dit + (e.message || e)]); }
      }
      U.vider(essai); (res.length ? res : [['bad', 'Aucun poste enregistré.']]).forEach(function (x) { essai.appendChild(h('p', { class: x[0] === 'ok' ? 'texte-ok' : 'texte-bad', 'data-dpi-essai': x[0], text: x[1] })); });
    }
    if (actifIci && s().detientCle(D.CLE)) s().cleSauvegardeDpi().then(function (c) { return D.repere(c.publique); }).then(function (r) { rep.textContent = 'Repère de la clé, à comparer avec celui affiché par le gardien : ' + r + '.'; }).catch(function (e) { rep.textContent = e.message; });
    var el = h('div', { class: 'pile', 'data-dpi-postes': '' }, h('h3', { text: 'Sauvegarde du dossier patient informatisé (DPI)' }),
      h('p', { class: 'muted', text: 'Pour ne pas dépendre du seul poste qui reçoit la sauvegarde du DPI. Le gardien de ce poste en fait une copie chiffrée dans les données de Tessera, reprise par les copies locales, le dossier de secours et les clés USB. L’original est seulement lu : il n’est ni modifié, ni déplacé, ni supprimé. La copie se lit dans Secours du DPI.' }),
      actifIci ? [corps, h('div', { class: 'actions gauche' }, h('button', { class: 'btn', type: 'button', onclick: function () { ajouter({ poste: '', service: '', dossier: '' }); } }, 'Ajouter un poste'), h('button', { class: 'btn', type: 'button', onclick: verifier }, 'Vérifier les copies')), essai,
        h('div', { class: 'grille-2' }, h('label', {}, 'Chercher une nouvelle sauvegarde', freq), h('label', {}, 'Garder les anciennes copies (jours)', garde), h('label', {}, 'Prévenir sans nouvelle sauvegarde depuis (heures ; 0 : jamais)', delai)), rep]
        : h('p', { class: 'muted', 'data-dpi-inactif': '', text: 'Fonction désactivée. Elle s’active dans Validations, après les avis demandés par l’établissement.' }));
    return { el: el, lire: function () { return { frequence: +freq.value, garde: garde.value === '' ? NaN : Number(garde.value), delai: delai.value === '' ? NaN : Number(delai.value), sources: lignes.map(function (l) { return { poste: l.poste.value.trim().toUpperCase(), service: l.service.value, dossier: l.dossier.value.trim().replace(/\\+$/, '') }; }) }; } };
  }
  /** Clé remise aux postes au prochain enregistrement, ou null si la fonction est désactivée. */
  async function cleADeposer() { return active() ? s().cleSauvegardeDpi() : null; }

  U.sauvegardeDpi = { derniereCopie: derniereCopie, active: active, services: services, vue: vue, panneauLecture: panneauLecture, reglagesPostes: reglagesPostes, cleADeposer: cleADeposer, bandeau: bandeau };
})();
