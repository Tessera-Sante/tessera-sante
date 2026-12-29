// SPDX-License-Identifier: EUPL-1.2
/*
 * Reprendre les prescriptions de la sauvegarde du DPI (0.187.0) : l'IDE prépare les prescriptions d'un patient, ligne par ligne, texte du DPI
 * d'un côté, ce qui sera au plan de soins de l'autre, et confirme avoir comparé avec le PDF ; le médecin signe ensuite. Le PDF se rouvre
 * depuis cette fenêtre, le plan de soins et la signature. Logique : reprise-dpi.js. Rien n'est coché ni enregistré d'office, rien n'est omis :
 * prescriptions terminées et texte non rattaché sont comptés et montrés.
 * Soins, surveillances et examens (0.188.0) : rangés par titre du DPI, avec une case qui vaut pour tout le groupe comparé au PDF ; ce que la
 * liste du service ouvre à l'IDE relève du rôle propre et n'attend pas la signature du médecin ; le reste est signé par lui.
 */
(function () {
  'use strict';
  var SIC = self.SIC, U = SIC.ui, h = U.h, P = SIC.prescriptions, PO = SIC.posologie, L = SIC.listesSoins, S = U.sauvegardeDpi, RX = U.prescriptions, RD = SIC.repriseDpi, R = SIC.prescriptionsDpi, PAGES = 200;
  function s() { return U.App.session; }
  function cfg() { return U.config(); }
  function fr(d) { return d ? d.split('-').reverse().join('/') : ''; }
  function norme(v) { return L.plat(String(v || '').replace(/\(fictif\)/gi, '')); }
  /** La copie se lit-elle ici, maintenant ? (fonction, rôle, mode secours ou lecture à tout moment) */
  function lisible(sv) { return !!s() && !s().apercu && S.active() && S.services().indexOf(sv) >= 0; }
  function possible(c) { return c.ecrit && P.peutReprendre(c.roles, cfg()) && lisible(c.f.service); }

  // ------------------------------------------------------------ PDF d'origine, à tout moment
  /**
   * Rouvre le PDF d'une ligne reprise, dans la sauvegarde qui a servi ; si cette copie n'est plus gardée, le même document de la plus
   * récente, en le disant. Ouverture inscrite au journal, avec le numéro de séjour.
   */
  function ouvrirPdf(p) {
    var x = p.source, sv = p.service;
    return S.montrer(x.fichier.split('/').pop(), async function (forme) {
      var gs = await S.listeSauvegardes(sv), lots = []; gs.forEach(function (g) { S.lots(g).forEach(function (y) { if (y.fichier === x.copie) lots.unshift(y); else if (!S.deCote(sv, y.fichier)) lots.push(y); }); });
      for (var i = 0; i < lots.length; i++) {
        var src = SIC.lectureDpi.depuisArchive((await S.lireCopie(sv, lots[i])).octets); if (src.noms.indexOf(x.fichier) < 0) continue;
        await S.tracer(sv, lots[i], forme, x.iep);
        if (lots[i].fichier !== x.copie) U.alerte('La sauvegarde du ' + P.libDate(x.date) + ', qui a servi à la reprise, n’est plus gardée. Le PDF ouvert vient de celle du ' + S.dateCopie(lots[i].fichier) + ' : il peut être différent.');
        return { nom: x.fichier, octets: await src.lire(x.fichier) };
      }
      throw new Error('Ce PDF n’est plus dans les sauvegardes gardées. Le texte du DPI reste écrit sur la ligne.');
    });
  }
  /** Bouton « PDF du DPI » d'une ligne reprise ; null si elle n'en a pas, ou si la sauvegarde ne se lit pas ici. */
  function boutonPdf(p) {
    if (!p.source || !p.source.fichier || !lisible(p.service)) return null;
    return h('button', { class: 'btn petit', type: 'button', 'data-dpi-pdf': p.id || '', title: 'Prescriptions du DPI' + (p.source.page ? ', page ' + p.source.page : ''), 'aria-label': 'Ouvrir le PDF du DPI, ' + p.libelle, onclick: function () { ouvrirPdf(p); } }, 'PDF du DPI' + (p.source.page ? ', p. ' + p.source.page : ''));
  }
  function bouton(c) { return possible(c) ? h('button', { class: 'btn', type: 'button', 'data-dpi-reprendre': '', onclick: function () { dialogue(c); } }, 'Reprendre du DPI…') : null; }

  // ------------------------------------------------------------ Lecture du document du patient
  /** Document des prescriptions du patient, dans la sauvegarde à lire : { doc, d (source), avis: [textes] } ; refus par une erreur en clair. */
  async function lireDocument(c) {
    var f = c.f, sv = f.service, tous = (await S.listeSauvegardes(sv)).filter(function (g) { return S.lots(g).length; }), g = tous.filter(function (x) { return !S.deCote(sv, x.copie); })[0], avis = [];
    if (!g) throw new Error('Aucune copie entière de la sauvegarde du DPI pour ce service.');
    if (g !== tous[0]) avis.push('Ce n’est pas la sauvegarde la plus récente : les suivantes ont été mises de côté.');
    var ids = RX.idsDe(f), ipps = ids.map(function (i) { return (RX.fiches()[i] || {}).ipp; }).filter(Boolean), l = S.lots(g), trouve = null;
    for (var i = 0; i < l.length && !trouve; i++) {
      var src = SIC.lectureDpi.depuisArchive((await S.lireCopie(sv, l[i])).octets), us = await SIC.lectureDpi.lire(src);
      us.forEach(function (u) { u.patients.forEach(function (p) { var parIep = c.sj.iep && p.iep === c.sj.iep, parIpp = p.ipp && ipps.indexOf(p.ipp) >= 0; if (parIep || (parIpp && (!trouve || !trouve.parIep))) trouve = { u: u, p: p, src: src, lot: l[i], parIep: !!parIep }; }); });
    }
    if (!trouve) throw new Error('Ce patient n’est pas dans la sauvegarde du ' + U.date(g.t) + '. Vérifiez son IPP et son numéro de séjour dans sa fiche.');
    var p = trouve.p, u = trouve.u;
    if (u.sansDossier.length) throw new Error('La sauvegarde du ' + U.date(g.t) + ' est incomplète (' + u.sansDossier.length + ' dossier(s) de patient manquant(s)) : rien n’est repris. Choisissez-en une autre dans Secours du DPI → Sauvegarde du DPI.');
    if ((f.naissance && p.naissance !== fr(f.naissance)) || (ipps.length && p.ipp && ipps.indexOf(p.ipp) < 0) || ![p.nom, p.nomNaissance].some(function (x) { return norme(x) === norme(f.nom); })) throw new Error('L’identité ne correspond pas. Tessera : ' + RX.nomP(f) + ', né(e) le ' + fr(f.naissance) + '. Sauvegarde : ' + p.nomComplet + ', né(e) le ' + p.naissance + '. Rien n’est repris : corrigez d’abord la fiche.');
    if (!trouve.parIep) { if (c.sj.iep) throw new Error('Le numéro de séjour ne correspond pas (Tessera : ' + c.sj.iep + ', sauvegarde : ' + p.iep + ') : rien n’est repris.'); avis.push('Séjour reconnu par l’IPP seulement : le numéro de séjour manque dans la fiche.'); }
    var piece = p.documents.filter(function (d) { return d.fichier && R.estPrescriptions(d.fichier); })[0];
    if (!piece) throw new Error('Le document des prescriptions de ce patient n’est pas dans la sauvegarde.');
    await S.tracer(sv, trouve.lot, 'lu', p.iep);
    var o = await trouve.src.lire(piece.fichier), doc = R.lireDocument(await SIC.analyseDpi.pdf.lire(o, { pages: PAGES }));
    return { doc: doc, avis: avis, patient: p, d: { date: RD.dateExtraction(u.extraction) || RD.local(g.t), copie: trouve.lot.fichier, iep: p.iep, fichier: piece.fichier } };
  }

  // ------------------------------------------------------------ Une ligne à préparer
  /** Ligne enregistrable fictive, pour dire d'avance ce qu'elle sera au plan. */
  function future(champs, source) { return Object.assign(P.lire(champs), { origine: 'reprise', signature: null, arret: null, source: PO.lireSource(source) }); }
  function face(titre, l) { return h('div', {}, h('small', { class: 'muted', text: titre }), l); }
  /** Listes du service où chercher un soin ou un examen du DPI. */
  function listesDe(sv) { var r = {}; ['soins', 'surveillances', 'examens'].forEach(function (l) { r[l] = L.elements(RX.etat().listes, l, sv); }); return r; }
  /** Soin ou examen à sa place dans les listes, et ce qui dit qui en répond : rôle propre si la liste l'ouvre à l'agent, sinon le médecin signe. */
  function appliquerPlace(c, champs, pl) {
    var e = pl.e || (pl.liste === 'surveillances' ? P.surveillancePour(RX.etat().listes, c.f.service, pl.mesures) : null);
    Object.assign(champs, { liste: pl.liste, element: pl.element, libelle: pl.libelle, qui: (e && e.qui) || '', origine: e && P.origines(c.roles, cfg(), pl.liste, e).indexOf('propre') >= 0 ? 'propre' : 'reprise' });
    if (champs.categorie === 'soin') champs.mesures = pl.mesures;
    return champs;
  }
  /** Champs changés dans Tessera après la lecture : l'agent revoit le résultat avant de cocher. */
  function preparer(c, x, d, maj, auPlan, listes) {
    var r = RD.proposer(x.rx, Date.now()), source = RD.source(x.rx, r.lu, d), champs = r.champs, F = null, erreur = '', g = RD.genre(x.rx), soin = g !== 'traitement', place = soin ? RD.placer(x.rx, listes) : null, nom;
    if (soin) appliquerPlace(c, champs, place); nom = champs.libelle;
    // Traitement marqué « stupéfiant » dans la liste du service : le repère suit
    if (!soin) champs.stupefiant = L.elements(RX.etat().listes, 'traitements', c.f.service).some(function (e) { return e.stupefiant && L.plat(e.dci) && L.plat(x.rx.produit ? x.rx.produit.nom : '') === L.plat(e.dci); });
    // Même nom déjà au plan : dit, pour ne pas donner deux fois le même traitement ; c'est une comparaison de noms, rien d'autre
    var n0 = norme(x.rx.produit ? x.rx.produit.nom : nom), memes = auPlan.filter(function (p) { var n = norme(p.libelle); if (p.categorie !== champs.categorie || p === x.p) return false; if (soin) return n === norme(nom) || (champs.mesures || []).some(function (k) { return SIC.pancarte.mesuresDe(p).indexOf(k) >= 0; }); return n && n0 && (n === n0 || n0.indexOf(n + ' ') === 0 || n.indexOf(n0 + ' ') === 0); });
    // Patch, gomme ou pastille de nicotine que la liste du service ouvre à l'IDE : sa propre prescription (0.190.0)
    var nic = soin ? null : RD.nicotine(x.rx, champs, L.elements(RX.etat().listes, 'traitements', c.f.service));
    if (nic && P.origines(c.roles, cfg(), 'traitements', nic).indexOf('liste') >= 0) { Object.assign(champs, { origine: 'liste', liste: 'traitements', element: nic.code, libelle: nic.dci, qui: 'ide' }); nom = champs.libelle; }
    var droite = h('div'), etat = h('div', { class: 'pile serre', 'aria-live': 'polite' }), tete = h('span', { class: 'badge' }), nomTessera = h('small', { class: 'muted' }), zone = h('div', { class: 'pile', hidden: true });
    var ok = h('input', { type: 'checkbox', onchange: maj }), bt = h('button', { class: 'btn petit', type: 'button', 'aria-expanded': 'false', 'aria-label': 'Modifier ' + nom, onclick: ouvrir }, 'Modifier');
    function lire() { return F ? Object.assign({}, champs, { quantites: undefined }, F.lire(), soin ? {} : { stupefiant: champs.stupefiant }) : champs; }
    /** Autre élément de la liste choisi par l'agent (« Aide à la toilette » pour « TOILETTE AU LAVABO ») ; vide : nom du DPI, hors liste. */
    var choixListe = soin && !place.element && !place.mesures.length ? h('select', { 'aria-label': 'Correspondance dans la liste du service, ' + nom, onchange: function () {
      var v = choixListe.value.split('|'), e = v[1] ? (listes[v[0]] || []).filter(function (y) { return y.code === v[1]; })[0] : null, garde = lire0();
      champs = appliquerPlace(c, Object.assign({}, garde), e ? { liste: v[0], element: e.code, libelle: e.libelle, mesures: e.mesures || [], e: e } : place);
      if (F) { F = null; U.vider(zone); zone.hidden = true; bt.textContent = 'Modifier'; bt.setAttribute('aria-expanded', 'false'); } ok.checked = false; dessiner();
    } }, [h('option', { value: '', text: 'Nom du DPI, hors liste' })].concat((g === 'examen' ? ['examens'] : ['surveillances', 'soins']).map(function (l) { return h('optgroup', { label: L.liste(l).libelle }, (listes[l] || []).map(function (e) { return h('option', { value: l + '|' + e.code, text: e.libelle }); })); }))) : null;
    function lire0() { try { return lire(); } catch (e) { return champs; } }
    function dessiner() {
      var v = champs; erreur = '';
      try { v = lire(); erreur = P.manque(v, cfg()); } catch (e) { erreur = e.message || String(e); }
      nomTessera.textContent = 'Dans Tessera : ' + v.libelle;
      var p = Object.assign(future(v, source), { origine: v.origine }), e = erreur ? null : P.ecartsDpi(p), at = erreur ? '' : P.attenteSignature(p, cfg());
      U.vider(droite).append(h('div', { text: [p.dosage, p.voie ? L.voie(p.voie).libelle : '', p.quantite || p.rythme.type !== 'heures' || (soin && p.rythme.heures.length) ? P.resume(p) : '', (p.mesures || []).length ? 'remplit la pancarte' : ''].filter(Boolean).join(' · ') || 'À saisir' }), h('div', { text: 'Du ' + P.libDate(p.debut) + (p.fin ? ' au ' + P.libDate(p.fin) : ', sans date de fin') }));
      if (source.faits.length) droite.appendChild(h('div', { 'data-dpi-faits': source.faits.length, text: 'Déjà noté dans le DPI : ' + source.faits.slice(-3).map(function (f) { var a = f.par ? RD.agent(f.par, s().comptes) : null; return P.libDate(f.heure) + (f.etat === 'nonfait' ? ' non administré' : '') + (f.qte ? ', ' + f.qte : '') + (f.par ? ', ' + (a ? a.nom + ' (agent de Tessera)' : f.par) : ''); }).join(' ; ') + (source.faits.length > 3 ? ' ; et ' + (source.faits.length - 3) + ' avant' : '') + '.' }));
      if (soin && x.rx.soin && x.rx.soin.champs) droite.appendChild(h('div', { class: 'muted', 'data-dpi-rubriques': true, text: 'Rubriques à remplir dans le DPI quand le soin est coché : ' + x.rx.soin.champs }));
      if (p.consigne) droite.appendChild(h('div', { class: 'rx-consigne', text: 'Consigne : ' + p.consigne }));
      U.vider(etat); ok.disabled = !!erreur; if (erreur) ok.checked = false;
      tete.className = 'badge ' + (erreur ? 'bad' : at ? 'warn' : 'ok'); tete.textContent = erreur ? 'À compléter' : at ? 'Signature d’abord' : v.origine === 'propre' ? 'Rôle propre' : v.origine === 'liste' ? 'Prescription IDE' : soin ? 'À signer ensuite' : 'Administrable';
      if (erreur) etat.appendChild(h('div', { class: 'rx-attention', text: 'À compléter : ' + erreur }));
      else {
        if (e && !e.length && !at) etat.appendChild(h('div', { class: 'rx-conforme', text: 'Correspond au texte du DPI.' }));
        if (e && e.length) etat.appendChild(h('ul', { class: 'rx-ecarts' }, e.map(function (y) { function val(z) { return y.quoi === 'Voie' && L.voie(z) ? L.voie(z).libelle.toLowerCase() : z; } return h('li', { text: y.quoi + ' : ' + val(y.dpi) + ' dans le DPI, ' + val(y.tessera) + ' dans Tessera' }); })));
        if (at) etat.appendChild(h('div', { class: 'rx-attention', text: at[0].toUpperCase() + at.slice(1) }));
      }
      maj();
    }
    /** Réglages fermés tant que l'agent n'a rien à changer ; tout changement décoche la confirmation. */
    function ouvrir() {
      if (!F) { F = RX.formulaire(champs.categorie, null, champs, c.f.service); zone.appendChild(F.el); function change() { ok.checked = false; setTimeout(dessiner, 0); } ['input', 'change'].forEach(function (t) { zone.addEventListener(t, change); }); zone.addEventListener('click', function (e) { if (e.target.closest('button')) change(); }); }
      zone.hidden = !zone.hidden; bt.textContent = zone.hidden ? 'Modifier' : 'Fermer les réglages'; bt.setAttribute('aria-expanded', zone.hidden ? 'false' : 'true'); dessiner();
    }
    var precedente = x.etat === 'changee' ? h('div', { class: 'rx-attention', text: (soin ? 'Cette ligne est déjà' : 'Ce traitement est déjà') + ' dans Tessera avec un autre texte du DPI : « ' + x.p.source.texte + ' » (sauvegarde du ' + P.libDate(x.p.source.date) + '). Tessera ne remplace rien : si vous ajoutez cette ligne, arrêtez l’ancienne, ou voyez avec le médecin.' }) : null;
    var li = h('li', { class: 'rx-ligne rx-face', 'data-dpi-ligne': x.etat }, h('div', { class: 'rx-tete' }, h('b', { text: x.rx.titre }), tete, x.rx.etat === 'avenir' ? h('span', { class: 'badge', text: 'À venir' }) : null, champs.stupefiant ? h('span', { class: 'badge bad', text: 'Stupéfiant' }) : null),
      h('div', { class: 'grille-2' }, face('Écrit dans le DPI, page ' + x.rx.page, [h('div', { text: x.rx.texte || 'Aucune posologie lue' }), x.rx.partie ? h('div', { class: 'muted', 'data-dpi-partie': x.rx.partie.rang, text: 'Partie ' + x.rx.partie.rang + ' sur ' + x.rx.partie.sur + ' de : « ' + x.rx.partie.entier + ' »' }) : null, x.rx.composants.length ? h('div', { text: 'Composants : ' + x.rx.composants.join(' ; ') }) : null, x.rx.mentions.length ? h('small', { class: 'muted', text: x.rx.mentions.join(' · ') }) : null, source.auteurs.length ? h('div', { class: 'muted', 'data-dpi-auteurs': source.auteurs.length, text: PO.libAuteurs(source) }) : null]), h('div', {}, nomTessera, droite, choixListe ? h('label', {}, h('small', { text: 'Correspond dans la liste du service à' }), choixListe) : null)),
      precedente, memes.length ? h('div', { class: 'rx-attention', 'data-dpi-meme-nom': memes.length, text: (soin ? 'Déjà au plan de soins : ' : 'Même nom déjà au plan de soins : ') + memes.map(function (p) { return [p.libelle, p.dosage, RX.resume(p)].filter(Boolean).join(', '); }).join(' ; ') + (soin ? '. Vérifiez qu’il ne s’agit pas du même soin.' : '. Vérifiez qu’il ne s’agit pas du même traitement.') }) : null, r.points.length ? h('ul', { class: 'rx-ecarts', 'data-dpi-points': r.points.length }, r.points.map(function (y) { return h('li', { text: y }); })) : null, etat,
      h('div', { class: 'rx-actions' }, bt), zone, h('label', { class: 'case' }, ok, h('span', { text: 'J’ai comparé cette ligne avec le PDF' })));
    dessiner();
    return { el: li, ligne: x, ponctuel: !!r.ponctuel, propre: function () { return champs.origine !== 'reprise'; }, prete: function () { return !ok.disabled; }, seule: !!memes.length || x.etat === 'changee' || !r.lu, cocher: function (v) { ok.checked = v && !ok.disabled; }, choisie: function () { return ok.checked && !ok.disabled; }, enregistrer: async function () {
      var v = lire(), id = 'RX-' + SIC.crypto.hex(SIC.crypto.aleatoire(8));
      await s().enregistrer('PRESCRIPTION', Object.assign({}, v, { id: id, patientId: c.f.id, sejour: c.sj.id, service: c.f.service, nom: RX.moi(), origine: v.origine, source: source }));
    } };
  }

  // ------------------------------------------------------------ Fenêtre
  function dialogue(c) {
    var zone = h('div', { class: 'pile', 'data-dpi-reprise': '', 'aria-live': 'polite' }, h('p', { class: 'muted', text: 'Lecture des prescriptions dans la sauvegarde…' })), lignes = [], sections = [], lu = null, compte = h('p', { class: 'muted', role: 'status' });
    function maj() { var n = lignes.filter(function (x) { return x.choisie(); }).length; sections.forEach(function (y) { if (y.suivre) y.suivre(); }); compte.textContent = n ? n + ' ligne(s) comparée(s), prête(s) à ajouter.' : 'Cochez les lignes que vous avez comparées avec le PDF.'; }
    function repli(titre, l) { return l.length ? h('details', {}, h('summary', { text: titre + ' (' + l.length + ')' }), h('ul', { class: 'rx-lignes' }, l)) : null; }
    function simple(rx, note) { return h('li', { class: 'rx-ligne' }, h('b', { text: rx.titre || 'Sans nom' }), h('div', { text: rx.texte }), h('small', { class: 'muted', text: 'Page ' + rx.page + (note ? ' · ' + note : '') })); }
    /** Un titre du DPI et ses lignes ; soins et surveillances : une case vaut pour les lignes prêtes du groupe, sauf celles qui sont déjà au plan, changées ou
     mal comprises, à cocher une par une. */
    function section(y) {
      var bloc = y.g === 'soin' && y.l.length > 1, tous = bloc ? h('input', { type: 'checkbox', onchange: function () { var v = tous.checked; y.l.forEach(function (x) { if (!x.seule) x.cocher(v); }); maj(); } }) : null, note = h('small', { class: 'muted' });
      y.suivre = function () {
        var prets = y.l.filter(function (x) { return x.prete(); }), pris = prets.filter(function (x) { return x.choisie(); }).length, reste = y.l.length - prets.length, seules = prets.filter(function (x) { return x.seule; }).length;
        note.textContent = [pris + ' sur ' + y.l.length + ' cochée(s)', reste ? reste + ' à compléter' : '', tous && seules ? seules + ' à cocher une par une' : ''].filter(Boolean).join(', '); if (tous) { var gr = prets.filter(function (x) { return !x.seule; }), p = gr.filter(function (x) { return x.choisie(); }).length; tous.disabled = !gr.length; tous.checked = p > 0 && p === gr.length; tous.indeterminate = p > 0 && p < gr.length; }
      };
      return h('details', { open: y.g === 'traitement', 'data-dpi-genre': y.g }, h('summary', {}, h('b', { text: y.k + ' (' + y.l.length + ') ' }), note), h('div', { class: 'pile' },
        y.g === 'ponctuel' ? h('p', { class: 'rx-attention', text: 'Ces lignes ont pu être faites avant la panne. Vérifiez dans le PDF, colonne « Validé par », et cochez seulement ce qui reste à faire.' }) : null,
        bloc ? h('label', { class: 'case' }, tous, h('span', { text: 'J’ai comparé toutes les lignes de ce groupe avec le PDF' })) : null, h('ul', { class: 'rx-lignes' }, y.l.map(function (x) { return x.el; }))));
    }
    function dessiner() {
      sections = []; var doc = lu.doc, d = lu.d, toutes = P.dePatient(RX.etat(), RX.idsDe(c.f), c.sj.id), auPlan = toutes.filter(function (p) { var e = P.statut(p, Date.now()); return e !== 'arretee' && e !== 'terminee'; }), deja = toutes.filter(function (p) { return p.source; }), listes = listesDe(c.f.service);
      var pl = RD.situer(doc.prescriptions, deja, Date.now()), entier = doc.complet && !doc.tronque;
      function de(e) { return pl.lignes.filter(function (x) { return x.etat === e; }); }
      var aFaire = de('changee').concat(de('nouvelle')); lignes = []; if (entier) aFaire.forEach(function (x) { lignes.push(preparer(c, x, d, maj, auPlan, listes)); });
      // Ce qui n'était prévu qu'une fois, avant la sauvegarde, a pu être fait : à part, sans case de groupe ; ligne faite ou terminée : pas « absente »
      function dit(g, nom) { var l = pl.lignes.filter(function (x) { return RD.genre(x.rx) === g; }), n = function (e) { return l.filter(function (x) { return x.etat === e; }).length; }; return l.length + ' ' + nom + ' dans le PDF : ' + (n('changee') + n('nouvelle')) + ' à reprendre, ' + n('deja') + ' déjà repris, ' + n('finie') + ' terminé(s) ou arrêté(s).'; }
      var ponct = lignes.filter(function (x) { return x.ponctuel; }), courantes = lignes.filter(function (x) { return !x.ponctuel; }), groupes = [], absentes = pl.absentes.filter(function (p) { return P.statut(p, Date.now()) !== 'terminee' && p.rythme.type !== 'une'; });
      courantes.forEach(function (x) { var g = RD.genre(x.ligne.rx), k = g === 'traitement' ? 'Traitements' : x.ligne.rx.categorie || 'Soins'; var y = groupes.filter(function (z) { return z.k === k && z.g === g; })[0]; if (!y) groupes.push(y = { k: k, g: g, l: [] }); y.l.push(x); });
      groupes.sort(function (a, b) { return (b.g === 'traitement') - (a.g === 'traitement') || (a.g === 'examen') - (b.g === 'examen'); }); if (ponct.length) groupes.push({ k: 'Prévus une seule fois avant cette sauvegarde', g: 'ponctuel', l: ponct });
      U.vider(zone).append(h('p', { class: 'se-etat se-ambre', text: 'Sauvegarde du ' + P.libDate(d.date) + '. Ce qui a été prescrit, modifié ou arrêté dans le DPI après cette heure n’y figure pas. Les prises validées dans le tableau du DPI sont montrées au plan de soins ; celles données après la sauvegarde n’y sont pas.' }));
      lu.avis.forEach(function (x) { zone.appendChild(h('p', { class: 'se-etat se-rouge', text: x })); });
      if (!entier) zone.appendChild(h('p', { class: 'se-etat se-rouge', role: 'alert', text: 'Le PDF n’a pas été lu jusqu’à la fin : aucune ligne n’est proposée. Servez-vous du PDF.' }));
      else if (doc.ecart) zone.appendChild(h('p', { class: 'se-etat se-rouge', role: 'alert', text: 'Le nombre de prescriptions lues ne correspond pas au nombre de tableaux du PDF : une ligne a pu être mal séparée. Comparez aussi le nombre de lignes.' }));
      zone.append(h('div', { class: 'actions gauche' }, h('button', { class: 'btn primaire', type: 'button', onclick: function () { ouvrirPdf({ service: c.f.service, source: { fichier: d.fichier, copie: d.copie, iep: d.iep, date: d.date } }); } }, 'Ouvrir le PDF du DPI')),
        h('div', {}, [['traitement', 'traitement(s)'], ['soin', 'soin(s) et surveillance(s)'], ['examen', 'examen(s)']].map(function (x) { return h('div', { text: dit(x[0], x[1]) }); })));
      if (lignes.length) zone.append(h('div', { class: 'pile' }, groupes.map(section)), compte);
      if (absentes.length) zone.appendChild(h('div', { class: 'se-etat se-rouge', 'data-dpi-absentes': absentes.length }, h('p', { text: 'Dans Tessera, mais plus dans les prescriptions en cours de cette sauvegarde. Rien n’est arrêté d’office : voyez avec le médecin.' }), h('ul', {}, absentes.map(function (p) { return h('li', { text: p.libelle + ' : ' + RX.resume(p) }); }))));
      [repli('Déjà repris', de('deja').map(function (x) { return simple(x.rx, x.p.arret ? 'arrêté dans Tessera' : x.p.origine === 'propre' ? 'rôle propre' : x.p.origine === 'liste' ? 'prescription IDE' : x.p.signature ? 'signé dans Tessera' : 'non signé'); })), repli('Terminés ou arrêtés dans le DPI, non proposés', de('finie').map(function (x) { return simple(x.rx, x.rx.etat === 'arretee' ? 'arrêté' : 'terminé'); })),
        repli('Texte du PDF non rattaché à une prescription', doc.horsTexte.map(function (t) { return h('li', { class: 'rx-ligne', text: t }); }))].forEach(function (x) { if (x) zone.appendChild(x); });
      sections = groupes; maj();
    }
    var m = U.modale('Reprendre les prescriptions du DPI : ' + RX.nomP(c.f), h('div', { class: 'pile' }, h('p', { class: 'muted', text: 'Tessera a lu le PDF des prescriptions. Comparez chaque ligne avec ce PDF, complétez-la si besoin, puis cochez-la. Les traitements vont au plan de soins marqués « Non signée », et le médecin les signe. Les soins et surveillances que la liste du service ouvre à l’IDE relèvent du rôle propre : ils n’attendent pas sa signature, comme les patchs, gommes et pastilles de nicotine que cette liste ouvre à l’IDE.' }), zone),
      [{ texte: 'Fermer' }, { texte: 'Ajouter au plan de soins', classe: 'primaire', action: async function () {
        var l = lignes.filter(function (x) { return x.choisie(); }), n = 0;
        if (!l.length) throw new Error('Cochez d’abord les lignes que vous avez comparées avec le PDF.');
        try { for (; n < l.length; n++) await l[n].enregistrer(); }
        catch (e) { if (n) dessiner(); throw new Error((n ? n + ' ligne(s) ajoutée(s), puis : ' : '') + (e.message || e)); }
        U.toast(n + ' ligne(s) ajoutée(s) au plan de soins' + (l.some(function (x) { return !x.propre(); }) ? ', dont ' + l.filter(function (x) { return !x.propre(); }).length + ' à signer par le médecin.' : '.')); if (lignes.length > n) { dessiner(); return false; }
      } }], { large: true });
    lireDocument(c).then(function (x) { lu = x; dessiner(); }).catch(function (e) { U.vider(zone).appendChild(h('p', { class: 'texte-bad', role: 'alert', text: e.message || String(e) })); });
    return m;
  }

  U.repriseDpi = { bouton: bouton, boutonPdf: boutonPdf, ouvrirPdf: ouvrirPdf, dialogue: dialogue };
})();
