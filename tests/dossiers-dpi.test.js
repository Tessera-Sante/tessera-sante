// SPDX-License-Identifier: EUPL-1.2
// Allergies, antécédents, soins et examens de la sauvegarde du DPI (0.189.0) : mots du DPI recopiés, rien d'omis, rien dans le bilan.
const test = require('node:test');
const assert = require('node:assert/strict');
const N = require('../app/js/analyse-dpi/antecedents-lecture.js');
const R = require('../app/js/analyse-dpi/prescriptions-lecture.js');
const P = require('../app/js/analyse-dpi/pdf-lecture.js');
const E = require('../app/js/analyse-dpi/exemples.js');
const D = require('../app/js/analyse-dpi/dossiers.js');
const RD = require('../app/js/reprise-dpi.js');
const lire = async (contenu) => N.lireAllergies(await P.lire(await E.allergiesPdf(E.PAR_PATIENT[0], contenu), { pages: 200 }));

test('allergies et antécédents : famille, statut, certitude, commentaire et titre sur deux lignes', async () => {
  const d = await lire(E.contenuAllergies(0)), a = d.allergies.elements, b = d.antecedents.elements;
  assert.deepEqual(a.map((x) => [x.famille, x.titre, x.commentaire, x.cases.map((c) => c.nom + '=' + c.t).join(), x.raisons.join()]), [['Medicamenteuses', 'PENICILLINE (FICTIVE)', '', '', ''],
    ['Medicamenteuses', 'PRODUIT FICTIF', 'Urticaire du visage, selon le patient', 'Sévérité=Modérée,Classes ATC=CLASSE FICTIVE,Composants=SUBSTANCE FICTIVE', ''], ['Alimentaires', 'ARACHIDE (FICTIF)', '', '', '']], 'une ligne du tableau, une allergie');
  assert.deepEqual(b.map((x) => [x.famille, x.titre, x.statut, x.page, x.raisons.length]), [['MEDICAL', 'Hypothyroïdie substituée depuis 2015, suivie par le médecin traitant (fictif)', 'Actif', 1, 0], ['MEDICAL', 'Asthme (fictif)', 'Inactif', 1, 0], ['CHIRURGICAL', 'Appendicectomie 1998 (fictif)', 'Actif', 2, 0]]);
  assert.deepEqual(d.horsTexte, []);
});

test('une absence n’est jamais dite « aucune allergie » sans les mots du DPI', async () => {
  const x = (d) => ({ docs: { allergies: { doc: d } } });
  const non = await lire([['Allergies'], { dit: 'Allergies non renseignées.' }, ['Antécédents'], { dit: 'Antécédents non renseignés.' }]), nul = await lire(E.contenuAllergies(1)), aucune = await lire(E.contenuAllergies(2)), vide = await lire(E.contenuAllergies(3));
  assert.deepEqual([non.allergies.sens, non.antecedents.sens, aucune.allergies.sens, vide.allergies.sens], ['nonRenseigne', 'nonRenseigne', 'aucun', '']);
  assert.match(D.etat(x(vide), 'allergies'), /cela ne veut pas dire/); assert.match(D.etat({ docs: {} }, 'allergies'), /cela ne veut pas dire/); assert.match(D.etat(x(aucune), 'allergies'), /Le DPI écrit : « Constat : aucune allergie déclarée, le/);
  assert.match(D.etat(x(nul), 'allergies'), /cela ne veut pas dire/); assert.match(D.etat(Object.assign(x(nul), { rappel: [{ intitule: 'Antécédents non renseignés', texte: '' }, { intitule: 'Allergies non renseignées', texte: '' }] }), 'allergies'), /En tête des prescriptions, le DPI écrit : « Allergies non renseignées »/);
  const les2 = await lire([['Allergies'], { dit: 'Constat : aucune allergie déclarée, le 22/12/2026' }, { dit: 'Allergies non renseignées.' }]); assert.equal(les2.allergies.sens, 'deux'); assert.match(D.etat(x(les2), 'allergies'), /aucune allergie déclarée.*Allergies non renseignées.*ne disent pas la même chose/);
  const deux = await lire([['Allergies'], { dit: 'Allergies non renseignées' }, { titre: ['LATEX (FICTIF)'], droite: ['Actif', 'Confirmé'] }]); assert.equal(deux.allergies.sens, 'contradiction'); assert.match(D.etat(x(deux), 'allergies'), /mais des éléments sont lus/);
});

test('ce qui n’est pas reconnu est signalé ou gardé à part, jamais perdu', async () => {
  const d = await lire([{ dit: 'Texte avant toute partie' }, ['Allergies'], { titre: ['LATEX (FICTIF)'], droite: ['Statut nouveau'] }, { dit: 'phrase inattendue en minuscules' }]);
  assert.deepEqual(d.horsTexte, ['Texte avant toute partie']); const e = d.allergies.elements[0];
  assert.deepEqual([e.autres, e.commentaire, e.raisons.sort()], [['Statut nouveau'], 'phrase inattendue en minuscules', ['ligne', 'statut']]);
});

test('soins : en continu, prise unique, réalisations rattachées à leur date', async () => {
  const c = R.lirePosologie('1 soin en continu, à partir du 22/12/2026 9h'); assert.deepEqual([c.rythme, c.raisons], ['continu', ['continu']]);
  assert.deepEqual(R.lirePosologie('1 cpr en continu, à partir du 22/12/2026 9h').raisons.includes('unite'), true, 'jamais pour un traitement');
  const u = R.lirePosologie('1 soin sur 30mn, à 8h30, prise unique, le 22/12/2026 8h30'); assert.deepEqual([u.unique, u.prises[0].quand[0].h, u.fin.date], [true, '08:30', '22/12/2026']);
  const x = R.lireDocument(await P.lire(await E.prescriptionsPdf(E.PAR_PATIENT[0], E.contenuSoins(0)), { pages: 200 })).prescriptions;
  assert.deepEqual(x[0].faits.map((f) => [f.prevu, f.valide, f.qte, f.doute]), [['23/12/2026 08:00', '23/12/2026 08:10', '37,2 °C', false], ['24/12/2026 08:00', '', '', false]]);
  const sp = RD.proposer(x[2], Date.parse('2026-12-24T10:00')); assert.equal(sp.lu, null); assert.match(sp.points.join(), /En continu/, 'l’IDE choisit quand noter le soin');
  assert.match(x[0].faits[0].par, /RAGONDEAU/, 'nom de la colonne « Validé par », absent du bilan (essai suivant)');
  const ambigu = R.lireDocument(await P.lire(await E.prescriptionsPdf(E.PAR_PATIENT[0], [['voie', 'Soins'], { nom: ['SOIN FICTIF'], corps: ['1 soin, matin, à partir du 12/12/2026 matin'], cases: [[0, 69, '23/12/2026 08:00'], [1, 120, 'entre deux'], [2, 69, '24/12/2026 08:00']] }]), { pages: 200 }));
  assert.ok(ambigu.prescriptions[0].faits.every((f) => f.doute));
});

test('une allergie ne disparaît jamais dans une autre : tableau et rappel comparés (0.192.0)', async () => {
  const T = E.contenuAllergies(0)[1], tab = (...l) => lire([['Allergies'], T, { ligne: [[9, 'Medicamenteuses']], haut: 6 }, ...l]);
  // Commentaire sur trois lignes, centré : à l'allergie de sa hauteur, pas à celle du dessus
  const d = await tab({ ligne: [[8, 'UN FICTIF', 1]], haut: 10 }, { ligne: [[8, 'DEUX FICTIF', 1], [98, 'deux'], [98, 'un', 0, -3.5], [98, 'trois', 0, 3.5]], haut: 9.5 }, { ligne: [[8, 'TROIS FICTIF', 1], [173, 'Oui']], haut: 6 });
  assert.deepEqual(d.allergies.elements.map((x) => [x.titre, x.commentaire, x.inactif]), [['UN FICTIF', '', ''], ['DEUX FICTIF', 'un deux trois', ''], ['TROIS FICTIF', '', 'Oui']]);
  const env = await lire([['Allergies'], T, { ligne: [[9, 'Environnementales']], haut: 6 }, { ligne: [[8, 'POUSSIERE FICTIVE', 1]], haut: 5.4 }, { ligne: [[8, 'POLLEN FICTIF', 1]], haut: 12 }, ['Antécédents'], { famille: 'null' }]);
  assert.deepEqual(env.allergies.elements.map((x) => [x.famille, x.titre, x.raisons.length]), [['Environnementales', 'POUSSIERE FICTIVE', 0], ['Environnementales', 'POLLEN FICTIF', 0]], 'deux lignes qui se suivent, sans rien d’autre');
  const colle = await tab({ ligne: [[8, 'NOM TRES LONG', 1]], haut: 3.6 }, { ligne: [[8, 'SUITE FICTIVE', 1]], haut: 6 }); assert.deepEqual(colle.allergies.elements.map((x) => [x.titre, x.raisons.join()]), [['NOM TRES LONG SUITE FICTIVE', 'limite']]);
  const x = (rappel) => ({ rappel, docs: { allergies: { doc: d } } }), ra = (t) => [{ intitule: 'Allergies médicamenteuses :', texte: t }];
  assert.deepEqual(D.ecarts(x(ra('UN FICTIF, DEUX FICTIF, TROIS FICTIF')), 'allergies'), []); assert.match(D.ecarts(x(ra('UN FICTIF, DEUX FICTIF, TROIS FICTIF, OUBLIEE')), 'allergies').join(), /Écart à vérifier.*OUBLIEE/);
  assert.match(D.ecarts(x([{ intitule: 'Allergies non renseignées', texte: '' }]), 'allergies').join(), /Écart à vérifier.*non renseignées/); assert.match(D.ecarts(x(ra('UN FICTIF')), 'allergies').join(), /Non retrouvé.*DEUX FICTIF/);
  assert.match(D.ecarts({ rappel: ra('OUBLIEE'), docs: { allergies: { doc: await lire([['Allergies'], { famille: 'null' }]) } } }, 'allergies').join(), /OUBLIEE/, 'partie vide, mais rappel rempli');
  const b = D.bilan([Object.assign(x(ra('OUBLIEE')), { patient: 'X' })], null, '0'); assert.match(b, /rappel qui en dit plus/); assert.ok(!/oubliee/i.test(b));
});

test('statut et certitude vont au titre dont ils entourent le milieu, jamais à l’élément voisin (0.192.0)', async () => {
  const el = (n, s, c) => ({ titre: [].concat(n), droite: [s, c] });
  const d = await lire([['Antécédents'], { famille: 'MEDICAL' }, el('Un (fictif)', 'Actif', 'Confirmé'), el('Deux (fictif)', 'Inactif', 'Non Confirmé'), el(['Trois, sur quatre lignes', 'deuxième', 'troisième', 'quatrième (fictif)'], 'Actif', 'Non Confirmé'), el('Quatre (fictif)', 'Inactif', 'Confirmé')]);
  assert.deepEqual(d.antecedents.elements.map((x) => [x.titre.split(' ')[0].replace(',', ''), x.statut, x.certitude, x.raisons.length]), [['Un', 'Actif', 'Confirmé', 0], ['Deux', 'Inactif', 'Non Confirmé', 0], ['Trois', 'Actif', 'Non Confirmé', 0], ['Quatre', 'Inactif', 'Confirmé', 0]]);
  assert.deepEqual(d.horsTexte, []);
});

test('antécédents : cadres du DPI, code et libellé sur une ou deux lignes (0.192.0)', async () => {
  // Hauteurs relevées sur la mise en page du DPI ; contenu inventé
  const un = (t, s, c) => ({ ligne: [[8, t, 1], [173, s, 0, -2.6], [173, c, 0, 2.4]], haut: 10.9 }), deux = (t, u, s, c) => ({ ligne: [[8, t, 1], [8, u, 1, 4.8], [173, s, 0, -0.5], [173, c, 0, 4.2]], haut: 13.4 });
  const d = await lire([['Antécédents'], { famille: 'MEDICAL' }, un('Z991 - Exemple fictif', 'Actif', 'Non Confirmé'), deux('Z992 - Autre exemple, (sans mention de complication', 'fictive)', 'Inactif', 'Confirmé'), deux('Z993 - Troisième exemple, libellé', 'long (fictif)', 'Actif', 'Non Confirmé'), un('Z994 - Dernier (fictif)', 'Inactif', 'Confirmé')]);
  assert.deepEqual(d.antecedents.elements.map((x) => [x.titre, x.statut, x.certitude, x.raisons.length]), [['Z991 - Exemple fictif', 'Actif', 'Non Confirmé', 0], ['Z992 - Autre exemple, (sans mention de complication fictive)', 'Inactif', 'Confirmé', 0], ['Z993 - Troisième exemple, libellé long (fictif)', 'Actif', 'Non Confirmé', 0], ['Z994 - Dernier (fictif)', 'Inactif', 'Confirmé', 0]]);
  assert.deepEqual(d.horsTexte, []);
});

test('soins : validations sur trois lignes, à d’autres heures que le rythme ; qui a planifié et signé (0.192.0)', async () => {
  const nom = (i, a, b, h) => [[i, 91, a, -2.9], [i, 91, b + ' (29/12', 0], [i, 91, h + ')', 2.9], [i, 120, '1 soin', 0]];
  const cases = [[0, 69, '29/12 00:00'], [2, 69, '29/12 01:11'], [4, 69, '29/12 04:40'], [6, 69, '29/12 07:51'], [7, 69, '29/12 19:51']].concat(nom(0, 'Mme EXEMPLE', 'FICTIVE', '01:11'), nom(2, 'Mme EXEMPLE', 'FICTIVE', '01:11'), nom(4, 'Mr INVENTE', 'FICTIF', '04:45'));
  const p = R.lireDocument(await P.lire(await E.prescriptionsPdf(E.PAR_PATIENT[0], [['voie', 'Soins'], { nom: ['SOIN FICTIF'], corps: ['1 soin, toutes les 12 heures, à partir du', '23/12/2026 19h51', 'Planification le 23/12/2026 à 19h51 par Mme PLANIF FICTIVE', 'Prescription signée le 23/12/2026 à 18h49 par Dr SIGNE FICTIF'], cases }, { nom: ['AUTRE FICTIF'], corps: ['1 soin, à H0,', 'Prescription créée le 23/12/2026 à 19h51 par Mme PLANIF FICTIVE', 'Prescription signée le 23/12/2026 à 19h51 par Mme PLANIF FICTIVE'] }]), { pages: 200 })).prescriptions;
  assert.deepEqual(p[0].faits.map((f) => [f.prevu, f.valide, f.par, f.qte, f.doute]), [['29/12 00:00', '29/12 01:11', 'Mme EXEMPLE FICTIVE', '1 soin', false], ['29/12 01:11', '29/12 01:11', 'Mme EXEMPLE FICTIVE', '1 soin', false], ['29/12 04:40', '29/12 04:45', 'Mr INVENTE FICTIF', '1 soin', false], ['29/12 07:51', '', '', '', false], ['29/12 19:51', '', '', '', false]]);
  assert.deepEqual([p[0].posologie.toutes, p[0].raisons], [12, []], 'le rythme vient du texte, pas du tableau');
  assert.deepEqual(R.auteurs(p[0]).map((e) => [e.quoi, e.heure, e.par]), [['Planifiée', '19:51', 'Mme PLANIF FICTIVE'], ['Signée', '18:49', 'Dr SIGNE FICTIF']]); assert.deepEqual(R.auteurs(p[1]).map((e) => e.quoi), ['Créée', 'Signée']);
  const PO = require('../app/js/posologie.js'), s = PO.lireSource(RD.source(p[0], null, { date: '2026-12-29T06:00' })); assert.equal(s.faits.length, 3, 'aucune validation perdue'); assert.equal(s.faits[2].heure, '2026-12-29T04:45');
  assert.equal(PO.libAuteurs(s), 'Dans le DPI : planifiée le 23/12/2026 à 19:51 par Mme PLANIF FICTIVE ; signée le 23/12/2026 à 18:49 par Dr SIGNE FICTIF.'); assert.equal(PO.libAuteurs(null), '');
});

test('soins « par jour » ou « à H0 » : compris, l’IDE choisit l’heure (0.192.0)', async () => {
  const lu = async (corps, voie) => R.lireDocument(await P.lire(await E.prescriptionsPdf(E.PAR_PATIENT[0], [['voie', voie || 'Soins'], { nom: ['FICTIF 5 MG CPR'], corps: [corps] }]), { pages: 200 })).prescriptions[0];
  assert.deepEqual((await lu('1 soin, par jour, à partir du 20/12/2026 9h')).raisons, []); assert.deepEqual((await lu('1 soin, à H0, 1 jour,')).raisons, []);
  assert.ok((await lu('1 suivi, à H0, 3 jours,')).raisons.includes('relatif')); assert.ok((await lu('Voie orale : 1 cpr, par jour, à partir du 20/12/2026', 'Voie orale')).raisons.includes('sans-horaire'), 'traitement : toujours à relire');
});

test('soins : liste des champs du DPI coupée, consigne en étapes (0.192.0)', async () => {
  const x = R.lireDocument(await P.lire(await E.prescriptionsPdf(E.PAR_PATIENT[0], E.contenuSoins(0)), { pages: 200 })).prescriptions.find((p) => /DRAIN/.test(p.titre));
  const attendu = 'compresse sèche +/- bande\n- désinfection du site\n- Peau autour : crème.\n- pose du recueil';
  assert.deepEqual([x.soin.nom, x.soin.champs, x.posologie.consigne, x.raisons], ['SOIN DE DRAIN FICTIF ( : compresse sèche )', 'Site / Aspect , Volume / Couleur , Odeur , Avis demandé', attendu, []]);
  assert.match(x.texte, /Avis demandé\]compresse/, 'texte du DPI affiché tel quel');
  const c = RD.proposer(x, Date.parse('2026-12-24T10:00')).champs; assert.deepEqual([c.libelle, c.consigne], ['SOIN DE DRAIN FICTIF ( : compresse sèche )', 'C' + attendu.slice(1)]);
  const lu = async (nom, corps) => R.lireDocument(await P.lire(await E.prescriptionsPdf(E.PAR_PATIENT[0], [['voie', 'Soins'], { nom: [nom], corps: [corps] }]), { pages: 200 })).prescriptions[0];
  assert.ok((await lu('SOIN FICTIF [Site / Aspect', '1 soin, matin, à partir du 20/12/2026, laver')).raisons.includes('champs'), 'fin de la liste introuvable : à relire');
  assert.ok((await lu('SOIN FICTIF [Site]', '1 soin, matin, à partir du 20/12/2026, prévenir : TA ¿ 160')).raisons.includes('signe'), '« ¿ » devant un nombre n’est jamais une puce');
  const d = await lu('DOULEUR : ÉVALUATION [Echelle / Intensité , Commentaire]', '1 suivi, matin, à partir du 20/12/2026'), q = RD.placer(d, {});
  assert.deepEqual([d.soin.nom, d.soin.champs, q.libelle, q.mesures], ['DOULEUR : ÉVALUATION', 'Echelle / Intensité , Commentaire', 'Douleur : évaluation', ['dou']]);
  assert.deepEqual((await lu('SOIN FICTIF [Site]', '1 soin, matin, à partir du 20/12/2026, laver [eau]')).posologie.consigne, 'laver [eau]');
});

test('bilan : aucun patient, élément, date ni valeur, même pour un antécédent fréquent', async () => {
  const l = await D.lireTout(E.fichiersDossiers()); assert.equal(l.length, 5); assert.equal(N.retrouve('ARACHIDE (FICTIF)', l[0].rappel), true); assert.equal(N.retrouve('LATEX (FICTIF)', l[0].rappel), false);
  const v = new Map([[l[0].docs.allergies.doc.allergies.elements[0], 'juste']]), t = D.bilan(l, v, '0'), bas = t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  assert.match(t, /allergie, lecture juste : 1/); assert.match(t, /actif \+ non confirmé/);
  ['arachide', 'penicilline', 'asthme', 'migraine', 'hypothyroidie', 'fracture', 'urticaire', 'confiance :', 'fictif'].concat(E.NOMS_PAR_PATIENT, E.PAR_PATIENT.map((p) => p.ipp)).forEach((n) => assert.ok(!bas.includes(n), n));
  assert.doesNotMatch(t, /\d{2}\/\d{2}/); assert.doesNotMatch(t, /37/);
  // Un même antécédent chez tous les patients reste masqué
  const commun = await Promise.all(E.PAR_PATIENT.slice(0, 5).map(async (p) => ({ patient: p.nom, rappel: null, docs: { allergies: { doc: await lire([['Allergies'], ['Antécédents'], { titre: ['tabagisme sevré'], droite: ['Actif', 'Confirmé'], texte: ['tabagisme sevré'] }]) } } })));
  assert.doesNotMatch(D.bilan(commun, null, '0'), /tabagisme|sevr/);
});
