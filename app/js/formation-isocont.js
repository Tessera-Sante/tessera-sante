// SPDX-License-Identifier: EUPL-1.2
/*
 * Formation « Isolement et contention » (0.170.0, demande du porteur du 27 décembre 2026) : contenu des exercices, joués
 * par le moteur de module-apprentissage.js dans les vrais écrans d'Isocont. Patients, médecins et proches inventés.
 *   Niveau 1 : reporter une mesure, un patient sans fiche, la surveillance de son poste, l'information du tiers, la fin.
 *   Niveau 2 : pause, contention pendant un isolement, mesure commencée ailleurs, décompte, rectification d'une erreur.
 * Une consigne qui change ce que l'agent apprend : augmenter `version` du niveau, qui devient « à refaire ».
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./model.js'), require('./module-apprentissage.js'), require('./module-isocont.js'), require('./chambres.js'), require('./identite.js'));
  else (root.SIC = root.SIC || {}).formationIsocont = factory(root.SIC.model, root.SIC.apprentissage, { contrat: root.SIC.modules.obtenir('isocont') }, root.SIC.chambres, root.SIC.identite);
})(typeof self !== 'undefined' ? self : this, function (M, A, ISO, CH, ID) {
  'use strict';
  var MIN = 60000, H = 60 * MIN, J = 24 * H;
  var ARNAUD = 'Dr Arnaud (fictif)', BENOIT = 'Dr Benoît (fictif)', PAR = 'demo';
  var PATIENTS = {
    ALPHA: { id: 'EX-ALPHA', ipp: '900401', nom: 'ALPHA', prenom: 'Camille', naissance: '1985-02-14' },
    BRAVO: { id: 'EX-BRAVO', ipp: '900402', nom: 'BRAVO', prenom: 'Dominique', naissance: '1993-06-21' },
    CHARLIE: { id: 'EX-CHARLIE', ipp: '900403', nom: 'CHARLIE', prenom: 'Sacha', naissance: '1978-11-08' }
  };
  var DELTA = { ipp: '900417', nom: 'DELTA', prenom: 'Diane', naissance: '1984-03-12' };

  // ------------------------------------------------------------ Outils des consignes et des vérifications
  function norm(t) { return String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim(); }
  function p2(n) { return String(n).padStart(2, '0'); }
  /** Heure ronde (5 minutes), `minutes` avant le début de l'exercice : la même du début à la fin. */
  function ilya(ctx, minutes) { return Math.floor((ctx.debut - minutes * MIN) / (5 * MIN)) * 5 * MIN; }
  /** « le 27/12 à 14:05 », comme dans les champs de date des écrans. */
  function heure(t) { var d = new Date(t); return 'le ' + p2(d.getDate()) + '/' + p2(d.getMonth() + 1) + ' à ' + p2(d.getHours()) + ':' + p2(d.getMinutes()); }
  function memeHeure(a, b) { return typeof a === 'number' && Math.abs(a - b) < MIN; }
  function mesures(ctx, patientId, type) { return M.listeMesures(ctx.st).filter(function (m) { return m.patientId === patientId && (!type || m.type === type); }); }
  function mesure(ctx, id) { return M.listeMesures(ctx.st).filter(function (m) { return m.id === id; })[0] || { pauses: [], tiers: [] }; }
  function ok() { return { ok: true }; }
  function non(texte) { return { ok: false, erreur: texte || '' }; }
  var RECOMMENCER = ' En réel, vous corrigeriez la saisie ; ici, utilisez « Recommencer ».';
  /** Première erreur d'une liste [condition fausse, explication]. */
  function controle(liste) { for (var i = 0; i < liste.length; i++) if (!liste[i][0]) return non(liste[i][1] + RECOMMENCER); return ok(); }
  function dossier(p) { return p.nom + ' ' + p.prenom + ' (fictif)'; }
  function modeContraint(config) { return (config.modesHospitalisation || []).filter(function (x) { return M.estContrainte(config, x.code); })[0] || null; }
  function lieuxDe(config, sv) { return CH.lieuxCSI(config, sv) || []; }

  // ------------------------------------------------------------ Données fictives d'un exercice
  /** Réglages de l'établissement repris (`ctx.reglages` : saisies CONFIG du jeu fictif), puis patients de l'exercice. */
  function preparer(ctx, exercice) {
    var res = [], cfg = ctx.config, sv = ctx.service, at = new Date(ctx.debut - 60 * J).toISOString();
    function regler(cle, v) { res.push({ at: at, by: PAR, type: 'CONFIG', data: { cle: cle, valeur: v } }); }
    var ecrases = { medecins: 1, psychiatres: 1, alertes: 1, lieuxCSI: 1, chambres: 1 };
    (ctx.reglages || []).forEach(function (e) { if (!ecrases[e.data.cle]) regler(e.data.cle, e.data.valeur); });
    // Médecins inventés : jamais les noms des médecins de l'établissement dans un exercice
    regler('medecins', { liste: [
      { id: 'ex-arnaud', nom: ARNAUD, fonction: 'psychiatre', services: [sv], statut: 'titulaire' },
      { id: 'ex-benoit', nom: BENOIT, fonction: 'psychiatre', services: [sv], statut: 'titulaire' }] });
    regler('psychiatres', [ARNAUD, BENOIT]);
    // Service sans chambre de soins intensifs : une chambre inventée, le temps de l'exercice
    var lieux = Object.assign({}, cfg.lieuxCSI), plan = Object.assign({}, cfg.chambres);
    ctx.lieu = lieuxDe(cfg, sv)[0];
    if (!ctx.lieu) { ctx.lieu = 'CSI (fictif)'; lieux[sv] = [ctx.lieu]; delete plan[sv]; }
    regler('lieuxCSI', lieux); regler('chambres', plan);
    ctx.mode = (modeContraint(cfg) || {}).code;
    Object.keys(PATIENTS).forEach(function (k) {
      var p = PATIENTS[k], t = ctx.debut - 12 * J;
      res.push({ at: new Date(t).toISOString(), by: PAR, type: 'PATIENT', data: { patientId: p.id, ipp: p.ipp, nom: p.nom, prenom: p.prenom, naissance: p.naissance, protection: '', service: sv } });
      res.push({ at: new Date(t).toISOString(), by: PAR, type: 'MODE_HOSPI', data: { patientId: p.id, mode: ctx.mode, date: t } });
    });
    return res.concat(exercice.donnees ? exercice.donnees(ctx) : []);
  }
  /** Isolement déjà en cours (saisi à l'heure de son début). */
  function isolement(ctx, id, patient, debut, psychiatre) {
    return { at: new Date(debut).toISOString(), by: PAR, type: 'MESURE_DEBUT', data: { mesureId: id, patientId: patient.id, service: ctx.service, typeMesure: 'Isolement', debut: debut, lieu: ctx.lieu, csi: true, psychiatre: psychiatre || ARNAUD, modeHospi: ctx.mode } };
  }
  function ligne(patient, bouton) { return { onglet: 'mesures', ligne: patient.nom + ' ' + patient.prenom, bouton: bouton }; }

  /** Nouvelle mesure : erreurs communes à plusieurs exercices. `o` : { patientId, type, debut, psychiatre }. */
  function nouvelleMesure(ctx, o) {
    var tout = mesures(ctx, o.patientId).filter(function (m) { return (o.dejaLa || []).indexOf(m.id) < 0; });
    if (!tout.length) {
      var autre = M.listeMesures(ctx.st).filter(function (m) { return m.creePar !== PAR && m.patientId !== o.patientId; })[0];
      return autre ? non('La mesure a été enregistrée pour un autre patient. Vérifiez toujours le nom dans la liste « Patient » avant d’enregistrer.' + RECOMMENCER) : non();
    }
    var m = tout.filter(function (x) { return x.type === o.type; })[0];
    if (!m) return non('La mesure est enregistrée, mais ce n’est pas ' + (o.type === 'Isolement' ? 'un isolement' : 'une contention') + ' : regardez « Type de mesure ».' + RECOMMENCER);
    return controle([
      [memeHeure(m.debut, o.debut), 'L’heure de début ne correspond pas : il faut l’heure de ' + (o.arrivee ? 'l’arrivée dans le service' : 'la décision') + ' (' + heure(o.debut) + '), pas celle de la saisie.'],
      [norm(m.lieu) === norm(ctx.lieu), 'Le lieu attendu est « ' + ctx.lieu + ' ».'],
      [norm(m.psychiatreDebut) === norm(o.psychiatre), 'Le psychiatre décisionnaire est le ' + o.psychiatre + '.']
    ]);
  }

  // ------------------------------------------------------------ Niveau 1
  /** Poste de surveillance en cours dans le service, sinon le dernier commencé. */
  function posteActuel(ctx) {
    var ps = M.postesSurveillance(ctx.st, ctx.service, ctx.maintenant, 7).filter(function (p) { return p.debut <= ctx.maintenant; });
    return ps.filter(function (p) { return p.fin > ctx.maintenant; })[0] || ps.sort(function (a, b) { return b.debut - a.debut; })[0] || null;
  }
  /** Poste de l'exercice, retenu une fois pour toutes (l'exercice peut chevaucher une relève). */
  function poste(ctx) { if (!ctx.poste) ctx.poste = posteActuel(ctx); return ctx.poste || { libelle: '', date: '', periode: '' }; }
  function inscrits(ctx, nom) { return ctx.st.professionnels.filter(function (x) { return x.service === ctx.service && norm(x.nom).indexOf(norm(nom)) >= 0; }); }
  function auPoste(ctx, nom) { var p = poste(ctx); return inscrits(ctx, nom).some(function (x) { return x.date === p.date && x.periode === p.periode; }); }

  var MESURE = {
    id: 'mesure', titre: 'Ajouter une mesure', requiert: ['MESURE_DEBUT'],
    etapes: [{
      consigne: function (c) { return 'Le ' + ARNAUD + ' vient de décider l’isolement de ' + dossier(PATIENTS.CHARLIE) + ', ' + heure(ilya(c, 20)) + ', en ' + c.lieu + '. Reportez cette décision.'; },
      aide: 'Fenêtre Isolement et contention, onglet « Mesures », bouton « + Nouvelle mesure ». Le formulaire propose l’heure actuelle : remplacez-la par celle de la décision.',
      cible: { onglet: 'mesures', bouton: '+ Nouvelle mesure' },
      retenir: 'Vous reportez une décision médicale : la prescription reste dans le dossier patient. L’heure compte, car les échéances du juge partent du début de la mesure.',
      verifier: function (c) { return nouvelleMesure(c, { patientId: PATIENTS.CHARLIE.id, type: 'Isolement', debut: ilya(c, 20), psychiatre: ARNAUD }); }
    }]
  };
  var PATIENT = {
    id: 'patient', titre: 'Ajouter une mesure pour un patient sans fiche', requiert: ['MESURE_DEBUT', 'PATIENT'],
    possible: function (config) { return !ID || ID.creationLibre(config); },
    etapes: [{
      consigne: function (c) {
        return dossier(DELTA) + ' arrive dans le service et n’a pas encore de fiche : IPP ' + DELTA.ipp + ', né(e) le 12/03/1984, mode « ' + c.mode + ' ». Le ' + BENOIT + ' décide son isolement ' + heure(ilya(c, 15)) + ', en ' + c.lieu + '. Créez la fiche et la mesure en une seule fois.';
      },
      aide: 'Même bouton « + Nouvelle mesure ». Dans la liste « Patient », choisissez « + Nouveau patient » : les champs de la fiche apparaissent.',
      cible: { onglet: 'mesures', bouton: '+ Nouvelle mesure' },
      retenir: 'Cherchez d’abord le patient dans la liste. Une date de naissance ou un IPP faux crée un doublon : relisez-les sur le dossier patient.',
      verifier: function (c) {
        var p = Object.keys(c.st.patients).map(function (k) { return c.st.patients[k]; }).filter(function (x) { return norm(x.nom).indexOf('delta') === 0 || x.ipp === DELTA.ipp; })[0];
        if (!p) return nouvelleMesure(c, { patientId: '-', type: 'Isolement' });
        var r = controle([
          [norm(p.nom) === 'delta' && norm(p.prenom) === 'diane', 'Le patient s’appelle DELTA Diane : vérifiez le nom et le prénom.'],
          [p.ipp === DELTA.ipp, 'L’IPP ne correspond pas : ' + DELTA.ipp + '.'],
          [p.naissance === DELTA.naissance, 'La date de naissance ne correspond pas : 12/03/1984.'],
          [!p.service || p.service === c.service, 'La fiche a été créée dans un autre service.']
        ]);
        return r.ok ? nouvelleMesure(c, { patientId: p.id, type: 'Isolement', debut: ilya(c, 15), psychiatre: BENOIT }) : r;
      }
    }]
  };
  var SURVEILLANCE = {
    id: 'surveillance', titre: 'Remplir la surveillance de son poste', requiert: ['PROFESSIONNEL'],
    donnees: function (c) { return [isolement(c, 'EX-M1', PATIENTS.BRAVO, ilya(c, 26 * 60))]; },
    etapes: [{
      consigne: function (c) { return dossier(PATIENTS.BRAVO) + ' est à l’isolement en ' + c.lieu + ' depuis hier. Vous surveillez pendant le poste en cours (« ' + poste(c).libelle + ' ») : inscrivez-vous.'; },
      aide: 'Onglet « Surveillance », ligne du poste en cours, bouton « M’ajouter ».',
      cible: function (c) { var p = poste(c); return { onglet: 'surveillance', dans: '.poste', contient: [p.libelle], jour: p.debut, bouton: 'M’ajouter' }; },
      retenir: 'Le registre exige le nom des professionnels chargés de la surveillance : inscrivez-vous pendant votre poste, pas le lendemain.',
      verifier: function (c) {
        if (auPoste(c, c.moi.nom)) return ok();
        return inscrits(c, c.moi.nom).length ? non('Vous vous êtes inscrit(e) sur un autre poste : cherchez la ligne « ' + poste(c).libelle + ' » du poste en cours.') : non();
      }
    }, {
      consigne: 'Noa EXEMPLE (fictif), en renfort et sans compte dans Tessera, surveille avec vous sur le même poste. Inscrivez cette personne aussi.',
      aide: 'Sur la même ligne, bouton « Ajouter », puis « Autre personne » : écrivez le nom et choisissez la fonction.',
      cible: function (c) { var p = poste(c); return { onglet: 'surveillance', dans: '.poste', contient: [p.libelle], jour: p.debut, bouton: 'Ajouter' }; },
      retenir: 'Un collègue avec un compte se coche dans la liste ; une personne sans compte s’ajoute par son nom.',
      verifier: function (c) {
        if (auPoste(c, 'exemple')) return ok();
        return inscrits(c, 'exemple').length ? non('Noa EXEMPLE est inscrit(e) sur un autre poste que « ' + poste(c).libelle + ' ».') : non();
      }
    }]
  };
  var TIERS = {
    id: 'tiers', titre: 'Indiquer si le tiers a été prévenu', requiert: ['TIERS'],
    donnees: function (c) { return [isolement(c, 'EX-M1', PATIENTS.BRAVO, ilya(c, 26 * 60)), isolement(c, 'EX-M2', PATIENTS.ALPHA, ilya(c, 30 * 60), BENOIT)]; },
    etapes: [{
      consigne: function (c) { return 'Le ' + ARNAUD + ' a prévenu par téléphone la mère de ' + dossier(PATIENTS.BRAVO) + ', Mme BRAVO, ' + heure(ilya(c, 30)) + '. Indiquez-le.'; },
      aide: 'Onglet « Mesures », ligne du patient, bouton « Tiers ». Résultat « Tiers informé », puis le nom et le lien de la personne, qui l’a informée et quand.',
      cible: ligne(PATIENTS.BRAVO, 'Tiers'),
      retenir: 'Le médecin informe un proche à chaque renouvellement. Notez toujours qui a été prévenu, par qui et à quelle heure.',
      verifier: function (c) {
        var l = mesure(c, 'EX-M1').tiers; if (!l.length) return mesure(c, 'EX-M2').tiers.length ? non('L’information a été saisie pour l’autre patient.' + RECOMMENCER) : non();
        var t = l[l.length - 1];
        return controle([
          [t.statut === 'INFORME', 'Le proche a bien été joint : le résultat est « Tiers informé ».'],
          [norm(t.personne).indexOf('bravo') >= 0 || norm(t.personne).indexOf('mere') >= 0, 'Écrivez la personne prévenue et son lien : Mme BRAVO (mère).'],
          [t.informateur === 'PSYCHIATRE' && norm(t.nomInformateur) === norm(ARNAUD), 'C’est le ' + ARNAUD + ' qui a prévenu la mère.'],
          [memeHeure(t.date, ilya(c, 30)), 'L’heure est celle de l’appel (' + heure(ilya(c, 30)) + ').']
        ]);
      }
    }, {
      consigne: function (c) { return 'Pour ' + dossier(PATIENTS.ALPHA) + ', le ' + BENOIT + ' a appelé M. ALPHA (père) ' + heure(ilya(c, 10)) + ' : pas de réponse. Indiquez-le aussi.'; },
      aide: 'Même bouton « Tiers », sur la ligne de ce patient. Choisissez le résultat « Tentative sans succès ».',
      cible: ligne(PATIENTS.ALPHA, 'Tiers'),
      retenir: 'Une tentative sans succès se note aussi : elle montre la démarche, et l’information reste à refaire. Il existe également « Pas de tiers identifié » et « Refus du patient ».',
      verifier: function (c) {
        var l = mesure(c, 'EX-M2').tiers; if (!l.length) return non();
        var t = l[l.length - 1];
        return controle([[t.statut === 'TENTATIVE', 'Personne n’a répondu : le résultat est « Tentative sans succès ».'], [memeHeure(t.date, ilya(c, 10)), 'L’heure est celle de l’appel (' + heure(ilya(c, 10)) + ').']]);
      }
    }]
  };
  var FIN = {
    id: 'fin', titre: 'Arrêter une mesure', requiert: ['MESURE_FIN'],
    donnees: function (c) { return [isolement(c, 'EX-M1', PATIENTS.BRAVO, ilya(c, 9 * 60)), isolement(c, 'EX-M2', PATIENTS.ALPHA, ilya(c, 30 * 60), BENOIT)]; },
    etapes: [{
      consigne: function (c) { return 'Le ' + BENOIT + ' met fin à l’isolement de ' + dossier(PATIENTS.BRAVO) + ' ' + heure(ilya(c, 15)) + '. Enregistrez la fin de la mesure.'; },
      aide: 'Onglet « Mesures », ligne du patient, bouton « Fin ». Vérifiez l’heure et le psychiatre : ce n’est pas celui qui avait décidé le début.',
      cible: ligne(PATIENTS.BRAVO, 'Fin'),
      retenir: 'Saisissez la fin dès la décision : tant qu’elle manque, la durée et les échéances du juge continuent de courir.',
      verifier: function (c) {
        var m = mesure(c, 'EX-M1');
        if (typeof m.fin !== 'number') return typeof mesure(c, 'EX-M2').fin === 'number' ? non('C’est la mesure de l’autre patient qui a été arrêtée.' + RECOMMENCER) : non();
        return controle([[memeHeure(m.fin, ilya(c, 15)), 'L’heure de fin est celle de la décision (' + heure(ilya(c, 15)) + ').'], [norm(m.psychiatreFin) === norm(BENOIT), 'La fin a été décidée par le ' + BENOIT + '.']]);
      }
    }]
  };

  // ------------------------------------------------------------ Niveau 2
  var PAUSE = {
    id: 'pause', titre: 'Faire une pause dans la mesure', requiert: ['PAUSE', 'REPRISE'],
    possible: function (config) { return M.optionsPauses(config).active; },
    donnees: function (c) { return [isolement(c, 'EX-M1', PATIENTS.ALPHA, ilya(c, 20 * 60))]; },
    etapes: [{
      consigne: function (c) { return 'Le ' + ARNAUD + ' autorise ' + dossier(PATIENTS.ALPHA) + ' à sortir pour la douche et le repas ' + heure(ilya(c, 20)) + ', pour 45 minutes. Enregistrez la pause.'; },
      aide: 'Onglet « Mesures », ligne du patient, bouton « Pause ». Début : l’heure de sortie ; durée : 0 h 45 min.',
      cible: ligne(PATIENTS.ALPHA, 'Pause'),
      retenir: 'Une pause est une levée temporaire décidée par le psychiatre. Ce n’est pas la fin de la mesure pour le service, mais elle ouvre une nouvelle entrée au registre à la reprise.',
      verifier: function (c) {
        var m = mesure(c, 'EX-M1'), p = m.pauses[m.pauses.length - 1];
        if (!p) return typeof m.fin === 'number' ? non('Vous avez mis fin à la mesure : le psychiatre a seulement autorisé une sortie temporaire.' + RECOMMENCER) : non();
        return controle([[memeHeure(p.debut, ilya(c, 20)), 'La pause commence à la sortie du patient (' + heure(ilya(c, 20)) + ').'], [memeHeure(p.reprisePrevue, ilya(c, 20) + 45 * MIN), 'La pause est prévue pour 45 minutes.']]);
      }
    }, {
      consigne: function (c) { return dossier(PATIENTS.ALPHA) + ' revient plus tôt que prévu et réintègre l’isolement ' + heure(ilya(c, 5)) + '. Enregistrez la reprise.'; },
      aide: 'Le bouton « Pause » est devenu « Reprise », sur la même ligne.',
      cible: ligne(PATIENTS.ALPHA, 'Reprise'),
      retenir: 'Notez l’heure réelle du retour, même différente de l’heure prévue. Si le patient ne réintègre pas l’isolement, saisissez la fin de la mesure.',
      verifier: function (c) {
        var m = mesure(c, 'EX-M1'), p = m.pauses[m.pauses.length - 1];
        if (typeof m.fin === 'number') return non('La mesure a été arrêtée : elle devait reprendre.' + RECOMMENCER);
        if (!p || p.reprise === null) return non();
        return controle([[memeHeure(p.reprise, ilya(c, 5)), 'L’heure de reprise est celle du retour (' + heure(ilya(c, 5)) + ').']]);
      }
    }]
  };
  var CONTENTION = {
    id: 'contention', titre: 'Contention pendant un isolement', requiert: ['MESURE_DEBUT', 'MESURE_FIN'],
    donnees: function (c) { return [isolement(c, 'EX-M1', PATIENTS.ALPHA, ilya(c, 5 * 60))]; },
    etapes: [{
      consigne: function (c) { return dossier(PATIENTS.ALPHA) + ' est à l’isolement en ' + c.lieu + '. Le ' + ARNAUD + ' décide une contention ' + heure(ilya(c, 60)) + '. Enregistrez-la.'; },
      aide: 'Bouton « + Nouvelle mesure », le même patient, type « Contention ». L’isolement en cours reste ouvert : ce sont deux mesures.',
      cible: { onglet: 'mesures', bouton: '+ Nouvelle mesure' },
      retenir: 'La contention est une mesure à part, avec ses propres échéances, plus courtes que celles de l’isolement.',
      verifier: function (c) {
        if (typeof mesure(c, 'EX-M1').fin === 'number') return non('L’isolement a été arrêté : il devait continuer.' + RECOMMENCER);
        return nouvelleMesure(c, { patientId: PATIENTS.ALPHA.id, type: 'Contention', debut: ilya(c, 60), psychiatre: ARNAUD, dejaLa: ['EX-M1'] });
      }
    }, {
      consigne: function (c) { return 'Le ' + ARNAUD + ' lève la contention ' + heure(ilya(c, 10)) + ' ; l’isolement continue. Enregistrez la fin de la contention seulement.'; },
      aide: 'Le patient a deux lignes dans « Mesures » : utilisez « Fin » sur la ligne « Contention ».',
      cible: { onglet: 'mesures', ligne: 'ALPHA Camille', contient: ['Contention'], bouton: 'Fin' },
      retenir: 'Avant d’enregistrer une fin, relisez le type de mesure en haut de la fenêtre.',
      verifier: function (c) {
        if (typeof mesure(c, 'EX-M1').fin === 'number') return non('C’est l’isolement qui a été arrêté : il devait continuer.' + RECOMMENCER);
        var m = mesures(c, PATIENTS.ALPHA.id, 'Contention')[0];
        if (!m || typeof m.fin !== 'number') return non();
        return controle([[memeHeure(m.fin, ilya(c, 10)), 'L’heure de fin est celle de la décision (' + heure(ilya(c, 10)) + ').']]);
      }
    }]
  };
  var AILLEURS = {
    id: 'ailleurs', titre: 'Mesure commencée avant l’arrivée dans le service', requiert: ['MESURE_DEBUT'],
    possible: function (config) { return M.optionsCas(config).debutAilleurs; },
    etapes: [{
      consigne: function (c) { return dossier(PATIENTS.CHARLIE) + ' arrive des urgences déjà à l’isolement, décidé là-bas ' + heure(ilya(c, 5 * 60)) + '. Arrivée en ' + c.lieu + ' ' + heure(ilya(c, 25)) + ' ; le ' + BENOIT + ' maintient la mesure. Enregistrez-la.'; },
      aide: 'Bouton « + Nouvelle mesure », puis cochez « La mesure a débuté avant l’arrivée dans le service » : deux champs apparaissent, pour la décision initiale et le lieu d’origine.',
      cible: { onglet: 'mesures', bouton: '+ Nouvelle mesure' },
      retenir: 'Les échéances du juge partent de la décision initiale, même prise ailleurs. Le registre du service part de l’arrivée.',
      verifier: function (c) {
        var m = mesures(c, PATIENTS.CHARLIE.id, 'Isolement')[0];
        if (m && m.debutInitial === null) return non('La case « La mesure a débuté avant l’arrivée dans le service » n’a pas été cochée : les échéances partiraient de l’arrivée, trop tard.' + RECOMMENCER);
        var r = nouvelleMesure(c, { patientId: PATIENTS.CHARLIE.id, type: 'Isolement', debut: ilya(c, 25), psychiatre: BENOIT, arrivee: true });
        return r.ok ? controle([[memeHeure(m.debutInitial, ilya(c, 5 * 60)), 'La décision initiale date des urgences (' + heure(ilya(c, 5 * 60)) + ').'], [!!m.lieuInitial, 'Indiquez le lieu d’origine : les urgences.']]) : r;
      }
    }]
  };
  var DECOMPTE = {
    id: 'decompte', titre: 'Exporter un décompte', requiert: ['JLD'],
    donnees: function (c) { return [isolement(c, 'EX-M1', PATIENTS.ALPHA, ilya(c, 30 * 60))]; },
    etapes: [{
      consigne: 'Le bureau des soins demande le décompte des heures d’isolement de ' + dossier(PATIENTS.ALPHA) + '. Enregistrez-le en PDF.',
      aide: 'Onglet « Mesures », ligne du patient, bouton « Décompte ». Relisez l’aperçu, puis « Enregistrer en PDF ».',
      cible: ligne(PATIENTS.ALPHA, 'Décompte'),
      retenir: 'Le décompte est calculé à l’heure de référence indiquée en haut de la fenêtre. En réel, le fichier est rangé dans le dossier des exports du service (bouton « Exports »).',
      verifier: function (c) { return c.evenements['export:decomptes'] ? ok() : non(); }
    }]
  };
  var RECTIFIER = {
    id: 'rectifier', titre: 'Rectifier une erreur', requiertUn: ['CORRECTION', 'PROPOSITION'],
    donnees: function (c) { return [isolement(c, 'EX-M1', PATIENTS.BRAVO, ilya(c, 2 * 60))]; },
    etapes: [{
      consigne: function (c) {
        return 'L’isolement de ' + dossier(PATIENTS.BRAVO) + ' a été saisi avec un début ' + heure(ilya(c, 2 * 60)) + '. La décision a en réalité été prise ' + heure(ilya(c, 3 * 60)) + '. ' +
          (c.peut('CORRECTION') ? 'Corrigez le début.' : 'Proposez la correction au cadre.');
      },
      aide: function (c) { return 'Onglet « Mesures », ligne du patient, bouton « Détail », puis « ' + (c.peut('CORRECTION') ? 'Corriger…' : 'Proposer une correction…') + ' » en bas de la fenêtre. Le motif est obligatoire.'; },
      cible: ligne(PATIENTS.BRAVO, 'Détail'),
      retenir: 'Rien n’est effacé : la saisie d’origine, la correction, son auteur et son motif restent au journal. N’arrêtez pas une mesure pour la ressaisir.',
      verifier: function (c) {
        var m = mesure(c, 'EX-M1'), voulu = ilya(c, 3 * 60);
        if (typeof m.fin === 'number') return non('La mesure a été arrêtée : il fallait corriger son début.' + RECOMMENCER);
        if (memeHeure(m.debut, voulu)) return ok();
        var ps = M.propositionsEnAttente(c.st, function (x) { return x.id === 'EX-M1'; });
        if (ps.some(function (p) { return memeHeure(p.champs.debut, voulu); })) return ok();
        return ps.length || !memeHeure(m.debut, ilya(c, 2 * 60)) ? non('Le nouveau début ne correspond pas : la décision date ' + heure(voulu).replace(/^le /, 'du ') + '. Refaites la correction.') : non();
      }
    }]
  };
  var VALIDER = {
    id: 'valider', titre: 'Valider une correction proposée', requiert: ['CORRECTION'],
    donnees: function (c) {
      var t = ilya(c, 4 * 60);
      return [isolement(c, 'EX-M1', PATIENTS.CHARLIE, t), { at: new Date(ilya(c, 60)).toISOString(), by: PAR, type: 'PROPOSITION', data: { mesureId: 'EX-M1', champs: { debut: t - 30 * MIN }, motif: 'Heure relue dans le dossier patient (fictif)' } }];
    },
    etapes: [{
      consigne: function () { return 'Un agent propose de corriger le début de l’isolement de ' + dossier(PATIENTS.CHARLIE) + '. Vous avez vérifié l’heure dans le dossier patient : validez la correction.'; },
      aide: 'Onglet « Mesures », ligne marquée « Correction proposée », bouton « Détail », puis « Examiner ».',
      cible: ligne(PATIENTS.CHARLIE, 'Détail'),
      retenir: 'La mesure garde ses anciennes valeurs tant que vous n’avez pas tranché. Un refus demande un motif, lu par l’agent.',
      verifier: function (c) {
        if (memeHeure(mesure(c, 'EX-M1').debut, ilya(c, 4 * 60) - 30 * MIN)) return ok();
        return M.propositionsEnAttente(c.st, function (x) { return x.id === 'EX-M1'; }).length ? non() : non('La correction n’a pas été appliquée : elle devait être validée.' + RECOMMENCER);
      }
    }]
  };

  var formation = A.declarer({
    id: 'isocont', module: 'isocont', titre: 'Isolement et contention',
    resume: 'Reporter les décisions médicales, tenir la surveillance et l’information du tiers, traiter les cas particuliers.',
    droits: ISO.contrat.droits,
    /** Service sans mode de soins sans consentement réglé : les exercices n'auraient pas de sens. */
    possible: function (config) { return !!modeContraint(config); },
    preparer: preparer,
    niveaux: [
      { code: '1', titre: 'Les gestes du poste', version: 1, exercices: [MESURE, PATIENT, SURVEILLANCE, TIERS, FIN] },
      { code: '2', titre: 'Les cas particuliers', version: 1, exercices: [PAUSE, CONTENTION, AILLEURS, DECOMPTE, RECTIFIER, VALIDER] }
    ]
  });
  return { formation: formation, PATIENTS: PATIENTS, DELTA: DELTA, ilya: ilya };
});
