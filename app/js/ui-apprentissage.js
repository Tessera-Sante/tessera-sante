// SPDX-License-Identifier: EUPL-1.2
/*
 * Module « Se former » — interface (0.170.0). Logique : module-apprentissage.js ; contenu : formation-<module>.js.
 * « Mes formations » (niveaux, exercices, avancement), panneau de consignes affiché en haut des vrais écrans pendant un
 * exercice (à la place du bandeau du mode formation) et rappelé dans chaque fenêtre ouverte, suivi de l'équipe pour le cadre.
 */
(function () {
  'use strict';
  var SIC = self.SIC, U = SIC.ui, h = U.h, A = SIC.apprentissage, C = SIC.crypto, CLE = 'apprentissage';
  var enCours = null, avant = null, aideOuverte = false;

  function s() { return U.App.session; }
  function cfg() { return U.config(); }
  function pref() { return (s() && s().preferences && s().preferences[CLE]) || {}; }
  function roles() { return s().roles(); }
  function lisible(iso) { return iso ? new Date(iso).toLocaleDateString('fr-FR') : ''; }
  function nouvelId() { return 'AP-' + C.hex(C.aleatoire(6)).toUpperCase(); }
  function services() { return U.services().map(function (x) { return x.code; }); }
  function lectureSeule() { return !!s().apercu; }

  // ------------------------------------------------------------ Exercice
  /** Service de l'exercice : celui affiché s'il a le module, sinon le premier des services de l'agent qui l'a. */
  function serviceExercice(f) {
    var ok = services().filter(function (c) { return f.droits.serviceActif(cfg(), c); });
    return ok.indexOf(U.App.service) >= 0 ? U.App.service : ok[0] || null;
  }
  /** Formation ouverte à cet agent ; sinon, la raison en clair. */
  function empechement(f) {
    if (!s().modulesAccessibles().some(function (m) { return m.id === f.module; })) return 'Vous n’avez pas accès à ce module : cette formation ne vous concerne pas.';
    if (!serviceExercice(f)) return 'Ce module n’est activé dans aucun de vos services.';
    if (f.possible && !f.possible(cfg())) return 'Les modes de soins sans consentement ne sont pas réglés dans l’établissement : l’administrateur doit d’abord les renseigner.';
    if (!f.niveaux.some(function (n) { return A.exercices(f, n, cfg(), roles()).length; })) return 'Votre rôle ne saisit rien dans ce module : aucun exercice à faire.';
    if (!s().accesFormation()) return 'L’accès au mode formation est désactivé pour votre compte : demandez à l’administrateur de le rétablir.';
    return '';
  }
  /** Message de confirmation d'avant le changement de données : son bouton « Annuler » n'a plus d'objet. */
  function retirerMessages() { Array.prototype.forEach.call(document.querySelectorAll('.toast'), function (x) { x.remove(); }); }
  async function ouvrir(f, id) {
    if (lectureSeule()) throw new Error('Quittez d’abord l’aperçu d’un rôle.');
    if (s().formation && !s().exercice) throw new Error('Passez d’abord aux données réelles (bouton en haut de l’écran) : l’exercice a ses propres patients fictifs.');
    if (!s().exercice) avant = { service: U.App.service, config: s().etat.config };
    var config = avant.config, sv = s().exercice && enCours ? enCours.ctx.service : serviceExercice(f);
    await SIC.chargement.demo();   // réglages de l'établissement repris comme pour le jeu de formation
    var reglages = SIC.donneesFictives({ config: config }).filter(function (e) { return e.type === 'CONFIG'; });
    var c = s().compteEffectif() || {}, maintenant = Date.now();
    var ctx = { config: config, reglages: reglages, service: sv, debut: maintenant, maintenant: maintenant, moi: { id: c.id, nom: c.nom }, peut: function (t) { return s().peut(t); } };
    var e = A.commencer(f, id, ctx), saisies = f.preparer(ctx, e.exercice);
    enCours = null;
    retirerMessages();
    await s().ouvrirExercice(SIC.dossierMemoire.creer('exercice'), saisies);
    enCours = e; aideOuverte = false;
    U.App.service = sv;
    U.ouvrirFenetre(f.module);
    window.scrollTo(0, 0);
  }
  async function lancer(f, id) { try { await ouvrir(f, id); } catch (e) { if (s() && s().exercice && !enCours) await quitter(); SIC.ui.alerte(e.message); } }

  async function quitter() {
    enCours = null; retirerMessages();
    await s().fermerFormation();
    if (avant) U.App.service = avant.service;
    avant = null;
    await inscrire();
    U.ouvrirFenetre('apprentissage', 'formation');
  }

  /** Note la réussite dans les préférences de l'agent (aucune donnée de l'exercice, ni durée, ni erreurs). */
  async function noterReussite(e) {
    var r = A.noter(pref(), e.formation, e.exercice.id, e.ctx.config, roles(), new Date().toISOString(), nouvelId());
    e.niveauReussi = r.niveauReussi;
    try { await s().enregistrerPreference(CLE, r.pref); }
    catch (x) { e.nonNote = true; }
    U.rendreContenu();
  }
  /** Inscrit au suivi du cadre les niveaux réussis (fonction activée, données réelles). Retourne le nombre d'inscriptions. */
  async function inscrire() {
    var S = s(), n = 0;
    if (!S || S.formation || !A.active(cfg()) || lectureSeule() || !S.ouvert('apprentissage')) return 0;
    var l = A.aInscrire(pref()), miens = services();
    for (var i = 0; i < l.length; i++) {
      var x = l[i], connu = (S.etatModule('apprentissage') || { reussites: {} }).reussites[x.reussite.id];
      if (!connu && x.reussite.version !== x.niveau.version) continue;
      try {
        if (!connu) await S.enregistrer('APPRENTISSAGE_REUSSI', { id: x.reussite.id, formation: x.formation.id, niveau: x.niveau.code, version: x.niveau.version, le: x.reussite.le, service: miens.indexOf(U.App.service) >= 0 ? U.App.service : miens[0] || '', nom: (S.compteEffectif() || {}).nom || '' });
        await S.enregistrerPreference(CLE, A.marquerInscrit(pref(), x.formation.id, x.niveau.code)); n++;
      } catch (e) { SIC.ui.alerte('Niveau réussi, mais pas encore inscrit au suivi : ' + e.message + ' Vous pourrez l’inscrire depuis « Mes formations ».'); return n; }
    }
    return n;
  }

  // ------------------------------------------------------------ Panneau de consignes
  /** Compare l'état des données de l'exercice à ce qui est attendu ; étape suivante si la saisie est juste. */
  function evaluer() {
    var e = enCours, S = s();
    if (!e || !S.exercice || !S.etat) return;
    e.ctx.st = S.etatModule(e.formation.module) || S.etat; e.ctx.maintenant = Date.now();
    if (e.fini) return;
    var rang = e.etape;
    A.avancer(e);
    if (e.etape !== rang) { aideOuverte = false; e.acquis = e.exercice.etapes[e.etape - 1].retenir; }
    if (e.fini) setTimeout(function () { noterReussite(e); }, 0);
  }
  function etape() { return enCours.exercice.etapes[enCours.etape]; }
  function texteDe(v) { return U.lieu(A.valeur(v, enCours.ctx) || ''); }

  /** Exercices du niveau encore à faire, à partir de celui qui suit. */
  function restants() {
    var e = enCours, xs = A.exercices(e.formation, e.niveau, e.ctx.config, roles());
    var k = xs.indexOf(e.exercice);
    return xs.slice(k + 1).concat(xs.slice(0, Math.max(0, k))).filter(function (x) { return x.id !== e.exercice.id && !A.exerciceFait(pref(), e.formation, e.niveau, x); });
  }
  function bouton(texte, action, classe) { return h('button', { type: 'button', class: 'btn petit ' + (classe || ''), onclick: action }, texte); }

  function bandeau() {
    var S = s();
    if (!S.exercice) return null;
    if (!enCours) return h('div', { class: 'exo', role: 'status' }, h('span', { text: 'Préparation de l’exercice…' }));
    evaluer();
    var e = enCours, n = e.exercice.etapes.length, suite = e.fini ? restants()[0] : null;
    var tete = h('div', { class: 'exo-tete' },
      h('span', { class: 'exo-marque', text: 'EXERCICE · patients fictifs' }),
      h('b', { text: e.formation.titre + ', niveau ' + e.niveau.code + ' : ' + e.exercice.titre }),
      n > 1 && !e.fini ? h('span', { class: 'exo-rang', text: 'Étape ' + (e.etape + 1) + ' sur ' + n }) : null);
    if (e.fini) {
      return h('section', { class: 'exo reussi', 'aria-label': 'Exercice', 'data-exercice': e.exercice.id, 'data-fini': 'oui' }, tete,
        h('p', { class: 'exo-consigne', role: 'status' }, h('b', { text: 'Réussi. ' }), e.niveauReussi ? 'Vous avez terminé le niveau ' + e.niveau.code + ', « ' + e.niveau.titre + ' ».' : ''),
        h('p', { class: 'exo-retenir' }, h('b', { text: 'À retenir : ' }), U.lieu(e.acquis || '')),
        e.nonNote ? h('p', { class: 'exo-erreur', text: 'Votre avancement n’a pas pu être enregistré (dossier du réseau inaccessible) : l’exercice sera à refaire.' }) : null,
        h('div', { class: 'exo-actions' },
          suite ? bouton('Exercice suivant : ' + suite.titre, function () { lancer(e.formation, suite.id); }, 'primaire') : null,
          bouton('Refaire', function () { lancer(e.formation, e.exercice.id); }),
          bouton(suite ? 'Arrêter là' : 'Terminer', quitter, suite ? '' : 'primaire')));
    }
    var x = etape(), aide = h('p', { class: 'exo-aide', hidden: !aideOuverte, text: texteDe(x.aide) });
    var bAide = bouton(aideOuverte ? 'Masquer l’aide' : 'Aide', function () { aideOuverte = !aideOuverte; aide.hidden = !aideOuverte; bAide.textContent = aideOuverte ? 'Masquer l’aide' : 'Aide'; bAide.setAttribute('aria-expanded', String(aideOuverte)); });
    bAide.setAttribute('aria-expanded', String(aideOuverte));
    return h('section', { class: 'exo', 'aria-label': 'Exercice', 'data-exercice': e.exercice.id, 'data-etape': String(e.etape + 1) }, tete,
      e.etape && e.acquis ? h('p', { class: 'exo-retenir' }, h('b', { text: 'Étape réussie. À retenir : ' }), U.lieu(e.acquis)) : null,
      h('p', { class: 'exo-consigne', text: texteDe(x.consigne) }),
      e.erreur ? h('p', { class: 'exo-erreur', role: 'alert', text: U.lieu(e.erreur) }) : null,
      aide,
      h('div', { class: 'exo-actions' }, bouton('Montrer où cliquer', montrer, 'primaire'), bAide,
        bouton('Recommencer', function () { lancer(e.formation, e.exercice.id); }), bouton('Quitter l’exercice', quitter)));
  }
  /** Consigne rappelée en haut d'une fenêtre ouverte pendant l'exercice (le panneau est derrière). */
  function rappel() {
    if (!s() || !s().exercice || !enCours || enCours.fini) return null;
    return h('div', { class: 'exo-rappel' }, h('b', { text: 'Exercice : ' }), texteDe(etape().consigne));
  }

  // ------------------------------------------------------------ « Montrer où cliquer »
  function contient(el, mots) { var t = el.textContent; return mots.every(function (m) { return !m || t.indexOf(m) >= 0; }); }
  /** Ouvre le bon onglet, amène le bouton à l'écran et l'entoure quelques secondes. */
  function montrer() {
    var c = A.valeur(etape().cible, enCours.ctx) || {};
    U.App.service = enCours.ctx.service;
    U.ouvrirFenetre(enCours.formation.module, c.onglet);
    var zone = document.getElementById('contenu');
    if (c.ligne || c.dans) {
      var jour = c.jour ? new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).format(c.jour) : '';
      zone = Array.prototype.filter.call(zone.querySelectorAll(c.dans || 'tr'), function (x) { return contient(x, [c.ligne, jour].concat((c.contient || []).map(U.lieu))); })[0];
    }
    var b = zone && Array.prototype.filter.call(zone.querySelectorAll('button'), function (x) { return x.textContent.trim() === c.bouton; })[0];
    if (!b) { U.toast('Le bouton « ' + c.bouton + ' » n’est pas affiché ici : ouvrez l’aide de l’exercice.'); return; }
    b.scrollIntoView({ block: 'center', inline: 'center' });
    b.classList.add('exo-montre'); b.focus({ preventScroll: true });
    setTimeout(function () { b.classList.remove('exo-montre'); }, 6000);
  }

  // Exports faits pendant l'exercice : signalés à l'étape en cours (décompte)
  var exporter = SIC.Session.prototype.exporter;
  SIC.Session.prototype.exporter = async function (categorie) {
    var r = await exporter.apply(this, arguments);
    if (this.exercice && enCours) { 
      enCours.ctx.evenements['export:' + categorie] = true;
      // Fenêtre d'export encore ouverte : le panneau de consignes est derrière elle
      Array.prototype.forEach.call(document.querySelectorAll('.exo-rappel'), function (x) { x.textContent = 'Fichier produit. Fermez cette fenêtre pour continuer l’exercice.'; });
      setTimeout(U.rendreContenu, 0);
    }
    return r;
  };

  // ------------------------------------------------------------ Mes formations
  function badgeNiveau(e) {
    if (e.reussi) return h('span', { class: 'badge ok', text: 'Réussi le ' + lisible(e.reussi.le) });
    if (e.aRefaire) return h('span', { class: 'badge warn', text: 'À refaire : la formation a changé' });
    return h('span', { class: 'badge', text: e.faits + ' sur ' + e.total });
  }
  function carteNiveau(f, n) {
    var xs = A.exercices(f, n, cfg(), roles()), e = A.etatNiveau(pref(), f, n, cfg(), roles());
    if (!xs.length) return null;
    var prochain = xs.filter(function (x) { return !A.exerciceFait(pref(), f, n, x); })[0];
    return h('section', { class: 'panneau exo-niveau', 'data-niveau': n.code },
      h('div', { class: 'exo-niveau-tete' }, h('h3', { text: 'Niveau ' + n.code + ' : ' + n.titre }), badgeNiveau(e)),
      h('ol', { class: 'exo-liste' }, xs.map(function (x) {
        var fait = A.exerciceFait(pref(), f, n, x);
        return h('li', { class: fait ? 'fait' : '' }, h('span', { class: 'exo-nom', text: x.titre }), fait ? h('span', { class: 'badge ok', text: 'Fait' }) : null,
          h('button', { type: 'button', class: 'btn petit' + (x === prochain ? ' primaire' : ''), 'data-commencer': x.id, 'aria-label': (fait ? 'Refaire : ' : 'Commencer : ') + x.titre, disabled: lectureSeule(), onclick: function () { lancer(f, x.id); } }, fait ? 'Refaire' : 'Commencer'));
      })));
  }
  function vueFormation() {
    var actif = A.active(cfg()), attente = actif ? A.aInscrire(pref()).filter(function (x) { return x.reussite.version === x.niveau.version; }) : [];
    return h('div', { class: 'pile' },
      h('div', { class: 'barre' }, h('h1', { text: 'Mes formations' })),
      h('p', { class: 'muted', text: 'Vous vous exercez dans les vrais écrans de Tessera, avec des patients inventés. Rien de ce que vous faites dans un exercice n’est enregistré dans le service : vous pouvez vous tromper et recommencer.' }),
      h('p', { class: 'info', text: actif ? 'Quand vous réussissez un niveau, le cadre de votre service voit le niveau et la date. Le temps passé et les erreurs ne sont pas gardés.' : 'Votre avancement est personnel : vous seul(e) le voyez. Le temps passé et les erreurs ne sont pas gardés.' }),
      attente.length && !lectureSeule() ? h('div', { class: 'alerte exo-attente' }, h('span', { text: attente.map(function (x) { return x.formation.titre + ', niveau ' + x.niveau.code; }).join(' ; ') + ' : pas encore inscrit au suivi du cadre.' }), ' ',
        bouton('Inscrire au suivi', async function () { if (await inscrire()) U.toast('Réussite inscrite au suivi.'); U.rendreContenu(); }, 'primaire')) : null,
      A.formations().map(function (f) {
        var non = empechement(f);
        return h('section', { class: 'pile' }, h('h2', { text: f.titre }), h('p', { class: 'muted', text: U.lieu(f.resume) }),
          non ? h('div', { class: 'panneau vide', text: non }) : h('div', { class: 'exo-niveaux' }, f.niveaux.map(function (n) { return carteNiveau(f, n); })));
      }));
  }

  // ------------------------------------------------------------ Suivi de l'équipe
  function vueSuivi() {
    var etat = s().etatModule('apprentissage') || { reussites: {} }, svs = U.App.service === '*' ? services() : [U.App.service];
    function cellule(l, n) {
      if (n.etat === 'sans') return h('span', { class: 'muted', title: 'Aucun exercice de ce niveau n’est ouvert à ce rôle', text: 'Sans objet' });
      if (n.etat === 'afaire') return h('span', { class: 'badge', text: 'À faire' });
      var r = n.reussite;
      return h('div', { class: 'pile serre' },
        h('span', { class: 'badge ' + (n.etat === 'reussi' ? 'ok' : 'warn'), text: (n.etat === 'reussi' ? 'Réussi le ' : 'À refaire, réussi le ') + lisible(r.le) }),
        r.verifie ? h('small', { class: 'muted', text: 'Vérifié le ' + lisible(r.verifie.le) + ' par ' + (r.verifie.nom || s().nomAuteur(r.verifie.par)) })
          : l.agent !== s().utilisateur.id && s().peut('APPRENTISSAGE_VERIFIE') && !lectureSeule() ? bouton('Noter comme vérifié', async function () {
            try { await s().enregistrer('APPRENTISSAGE_VERIFIE', { reussite: r.id, nom: (s().compteEffectif() || {}).nom || '' }); U.toast('Vérification notée.'); U.rendreContenu(); } catch (e) { SIC.ui.alerte(e.message); }
          }) : null);
    }
    return h('div', { class: 'pile' },
      h('div', { class: 'barre' }, h('h1', { text: 'Suivi de l’équipe' })),
      h('p', { class: 'muted', text: 'Niveaux réussis par les agents de vos services, inscrits par Tessera à la fin de l’exercice. Ni le temps passé ni les erreurs ne sont gardés. Une réussite montre que l’agent a su faire la saisie, pas une évaluation professionnelle.' }),
      A.formations().map(function (f) {
        var ls = A.tableau(etat, f, cfg(), s().comptes || [], svs);
        return h('section', { class: 'panneau' }, h('h2', { text: f.titre }),
          ls.length ? h('div', { class: 'table-wrap' }, h('table', { 'data-suivi': f.id },
            h('thead', {}, h('tr', {}, h('th', { text: 'Agent' }), h('th', { text: 'Rôle' }), f.niveaux.map(function (n) { return h('th', { text: 'Niveau ' + n.code + ' : ' + n.titre }); }))),
            h('tbody', {}, ls.map(function (l) {
              return h('tr', {}, h('td', { text: l.nom }), h('td', { text: l.roles.map(function (r) { return SIC.model.libRole(cfg(), r); }).join(', ') }), l.niveaux.map(function (n) { return h('td', {}, cellule(l, n)); }));
            })))) : h('div', { class: 'vide', text: 'Aucun agent concerné dans ce service.' }));
      }));
  }

  // ------------------------------------------------------------ Journal
  var LIB = { APPRENTISSAGE_REUSSI: 'Niveau de formation réussi', APPRENTISSAGE_VERIFIE: 'Réussite vérifiée' };
  function resume(e) {
    var d = e.data || {}, r = e.type === 'APPRENTISSAGE_VERIFIE' ? ((s().etatModule('apprentissage') || { reussites: {} }).reussites[d.reussite] || {}) : d;
    var f = A.formation(r.formation);
    return (f ? f.titre : r.formation || '') + ', niveau ' + (r.niveau || '?') + (e.type === 'APPRENTISSAGE_VERIFIE' && r.nom ? ' (' + r.nom + ')' : '');
  }
  SIC.modules.completerInterface('apprentissage', {
    vues: { formation: vueFormation, suivi: vueSuivi },
    journal: { resume: resume, action: function (e) { return LIB[e.type] || e.type; }, libelleType: function (t) { return LIB[t] || t; }, effetAnnulation: function () { return 'La saisie est retirée du suivi ; l’avancement personnel de l’agent est gardé.'; } }
  });
  U.apprentissage = { bandeau: bandeau, rappel: rappel, lancer: lancer, quitter: quitter, enCours: function () { return enCours; } };
})();
