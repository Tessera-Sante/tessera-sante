// SPDX-License-Identifier: EUPL-1.2
// Lecture des prescriptions de la sauvegarde du DPI (0.178.0) : rien n'est deviné, rien n'est omis, rien ne sort dans le bilan.
const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../app/js/analyse-dpi/prescriptions-lecture.js');
const P = require('../app/js/analyse-dpi/pdf-lecture.js');
const E = require('../app/js/analyse-dpi/exemples.js');
const B = require('../app/js/analyse-dpi/prescriptions.js');
const prises = (t) => R.lirePosologie(t).prises.map((p) => p.q + ' ' + p.unite + ' ' + p.quand.map((x) => x.h || x.m).join('+')).join(' ; ');
const lire = async (contenu) => R.lireDocument(await P.lire(await E.prescriptionsPdf(E.PAR_PATIENT[0], contenu), { pages: 200 }));

test('posologie : moments, heures, quantité par prise, durée et dates', () => {
  const a = R.lirePosologie('Voie orale : 1 cpr, matin, midi, soir, 10 jours, du 22/12/2026 matin au 31/12/2026 soir');
  assert.deepEqual([a.voie, a.duree, a.debut, a.fin, a.raisons], ['orale', '10 jours', { date: '22/12/2026', a: 'matin' }, { date: '31/12/2026', a: 'soir' }, []]);
  assert.equal(prises('1 cpr, matin, midi, soir, à partir du 22/12/2026 matin'), '1 cpr matin+midi+soir');
  assert.equal(prises('Voie orale : 1 cpr, à 8h, 2 cpr, à 20h, à partir du 23/12/2026 20h'), '1 cpr 08:00 ; 2 cpr 20:00');
  assert.equal(prises('1 cpr, à 8h, 20h, à partir du 23/12/2026 20h'), '1 cpr 08:00+20:00', 'une heure de la liste n’est jamais prise pour une durée');
  assert.equal(prises('0,5 cpr, à 8h30, à partir du 23/12/2026 08:30'), '0.5 cpr 08:30');
  const b = R.lirePosologie('Voie orale : 1 ampoul, midi, 1j/28, 3 mois, du 01/12/2026 midi au 01/03/2027 midi'); assert.deepEqual([b.jours, b.duree, b.prises[0].unite], ['1 jour sur 28', '3 mois', 'ampoule']);
});

test('posologie : si besoin, intervalle et maximum', () => {
  const a = R.lirePosologie('Voie orale : 2 gelule; intervalle entre 2 prises : 8h (mini), dose max cumulée : 6 gelule / 24h, à partir du 22/12/2026 14h, Si douleur d¿intensité légère');
  assert.deepEqual([a.rythme, a.intervalle, a.max.q, a.max.unite, a.max.heures, a.raisons], ['besoin', 8, 6, 'gélule', 24, []]); assert.match(a.consigne, /d’intensité/);
  const b = R.lirePosologie('1 cpr, coucher, à partir du 22/12/2026 soir, si insomnie'); assert.deepEqual([b.rythme, b.sousCondition, b.raisons], ['moments', true, []], 'un moment et un symptôme : deux données, gardées toutes les deux');
  assert.deepEqual(R.lirePosologie('1 cpr, matin, midi, soir, à partir du 22/12/2026 soir, si agitation').raisons, [], 'plusieurs moments : une prise possible à chacun');
  for (const t of ['1 cpr, soir, à partir du 22/12/2026 soir, si refus de traitement per os', '1 cpr, soir, si besoin, à partir du 22/12/2026 soir']) { const x = R.lirePosologie(t); assert.deepEqual([x.sousCondition, x.raisons], [true, []], t); }
  assert.ok(R.lirePosologie('1 cpr, soir, intervalle entre 2 prises : 4h (mini), à partir du 22/12/2026 soir').raisons.includes('condition'), 'moment et intervalle : jamais lu comme une prise fixe');
  for (const t of ['si TA > 160 mmHg', 'si refus ou vomissements']) assert.ok(R.lirePosologie('1 cpr, soir, à partir du 22/12/2026 soir, ' + t).raisons.includes('condition'), t);
});

test('posologie : ce qui n’est pas compris est signalé, jamais complété', () => {
  const non = { '': 'posologie-absente', 'Voie orale : 1 cpr, à 22': 'rythme', 'Voie orale : 1 cpr, à 25h, à partir du 01/12/2026': 'rythme', 'Voie orale : 1 zorgl, matin, à partir du 01/12/2026': 'unite', '1 cpr, matin, puis 2 cpr le lendemain, à partir du 12/12/2026': 'suite', '1 à 2 cpr, soir, à partir du 12/12/2026': 'quantite-variable', '1 cpr, à partir du 12/12/2026': 'rythme', '1 cpr, 2 cpr, soir, à partir du 12/12/2026': 'rythme', 'Voie intraveineuse : 50 ml sur 1h en perfusion, à 8h, à partir du 12/12/2026 8h': 'perfusion', '1 cpr, à 8h, 2 heures avant le repas': 'suite', 'Voie orale : matin, à partir du 12/12/2026': 'quantite' };
  for (const [t, raison] of Object.entries(non)) { const r = R.lirePosologie(t).raisons; assert.ok(r.includes(raison), t + ' → ' + r); assert.equal(R.RAISONS[raison][0], 'non'); }
  assert.deepEqual(R.lirePosologie('1 cpr, par jour, à partir du 20/12/2026').raisons, ['sans-horaire']);
  assert.deepEqual(R.lirePosologie('1 cpr, soir, à partir du 12/12/2026 soir, puis 2 cpr').raisons, ['consigne']);
});

test('produit : dosage, mesure et forme séparés ; un dosage ambigu n’est pas tranché', () => {
  const d = (t) => { const p = R.lireProduit(t); return [p.nom, p.dosages.map((x) => x.v + ' ' + x.mesure + (x.par && ' par ' + x.par)).join(' + '), p.forme]; };
  assert.deepEqual(d('PARACETAMOL 500 MG (FICTIF) GELULE'), ['PARACETAMOL', '500 mg', 'gélule']);
  assert.deepEqual(d('LOXAPINE 25 MG/ML (FICTIVE) SOL BUV FL 60 ML'), ['LOXAPINE', '25 mg par ml', 'solution buvable']);
  assert.deepEqual(d('MACROGOL 4000 SANS E 10 G PDR PR SOL BUV SACHET'), ['MACROGOL 4000 SANS E', '10 g', 'sachet']);
  assert.deepEqual(d('NICOTINE 21 MG/24 H DISPOSITIF'), ['NICOTINE', '21 mg par 24 h', 'dispositif transdermique']);
  assert.deepEqual(d('LEVODOPA 100 MG / CARBIDOPA 10 MG CPR SECABLE'), ['LEVODOPA / CARBIDOPA', '100 mg + 10 mg', 'comprimé sécable']);
  assert.deepEqual(d('DIGOXINE 0.125 MG CPR'), ['DIGOXINE', '0.125 mg', 'comprimé']); assert.equal(d('CHOLECALCIFEROL 80.000 UI SOL BUV AMP')[1], '80000 UI', 'milliers, jamais 80 UI');
  for (const t of ['FICTIF 1.250 MG CPR', 'FICTIF 80/400 MG CPR', 'FICTIF 1.250 OU 2.500 MG CPR', 'FICTIF CPR']) assert.ok(R.lireProduit(t).raisons.includes('dosage') && !R.lireProduit(t).dosages.length, t);
});

test('produit : contenu d’un tube, associations et écritures des mesures (exemples inventés)', () => {
  const d = (t) => { const p = R.lireProduit(t); return [p.nom, p.dosages.map((x) => (x.s && p.dosages.length > 1 ? x.s + ' ' : '') + x.v + ' ' + x.mesure + (x.par && ' par ' + x.par)).join(' + '), p.forme]; };
  assert.deepEqual(d('FICTICREME 0,05% POMMADE TUBE 15 G'), ['FICTICREME', '0.05 %', 'crème, gel ou pommade'], 'le poids du tube n’est pas un dosage');
  assert.deepEqual(d('FICTIGEL 0,2% GEL OPH TB 10G'), ['FICTIGEL', '0.2 %', 'crème, gel ou pommade'], 'un gel n’est pas une gélule');
  assert.deepEqual(d('FICTIMOL / INVENTINE 600 MG/300 MG CPR'), ['FICTIMOL / INVENTINE', 'FICTIMOL 600 mg + INVENTINE 300 mg', 'comprimé']);
  assert.deepEqual(d('FICTIMOL+INVENTINE 37,5/325 MG CPR'), ['FICTIMOL / INVENTINE', 'FICTIMOL 37.5 mg + INVENTINE 325 mg', 'comprimé']);
  assert.deepEqual(d('FICTIMOL / INVENTINE 4G/0,5G PDR INJ').slice(0, 2), ['FICTIMOL / INVENTINE', 'FICTIMOL 4 g + INVENTINE 0.5 g'], 'jamais 4 g pour 0,5 g');
  assert.deepEqual(d('FICTIVITE 70 MG/5600 IU CPR')[1].match(/5600 UI/)[0], '5600 UI');
  assert.equal(d('FICTIPOIETINE 300 µg SOL INJ SRG 0,6 ML')[1], '300 µg par 0,6 ml');
  assert.deepEqual(d('INSULINE FICTIVE 100 U/ML STYLO INJ 3 ML'), ['INSULINE FICTIVE', '100 UI par ml', 'solution injectable']);
  for (const t of ['FICTIMOL 1,5MUI/250MG CPR', 'FICTIMOL G5% / KCL 0,2% SOL INJ']) assert.ok(R.lireProduit(t).raisons.includes('dosage') && !R.lireProduit(t).dosages.length, t + ' : un dosage non lu se dit');
  for (const t of ['FICTIMOL INVENTINE 500 MG/62,5 MG CPR', 'FICTIMARQUE 800/160MG CPR']) assert.ok(R.lireProduit(t).raisons.length, t + ' : substances non séparées, à relire');
});

test('document : prescriptions de la sauvegarde fictive, pages coupées, mélange, arrêt', async () => {
  const l = await B.lireTout(E.fichiersPrescriptions()), tout = l.flatMap((x) => x.doc.prescriptions), par = (n) => tout.find((p) => p.titre.startsWith(n));
  assert.equal(l.length, 4); l.forEach((x) => assert.deepEqual(B.alertes(x), [], x.patient));
  assert.equal(tout.filter((p) => p.traitement).length, 20);
  assert.equal(par('LOXAPINE 25 MG (').texte, 'Voie orale : 1 cpr, matin, midi, soir, 10 jours, du 22/12/2026 matin au 31/12/2026 soir', 'les colonnes de réalisation ne se mêlent pas à la phrase');
  assert.deepEqual([par('QUETIAPINE').raisons, par('QUETIAPINE').texte], [['coupee'], 'Voie orale : 1 cpr, à 22h, à partir du 21/12/2026 22h']);
  assert.deepEqual([par('AMOXICILLINE').etat, par('MACROGOL').etat, par('LEVODOPA').etat], ['terminee', 'arretee', 'encours']);
  assert.ok(par('MELANGE').raisons.includes('composants') && par('MELANGE').composants.length === 2); assert.equal(par('PREDNISOLONE').niveau, 'non');
  assert.ok(tout.every((p) => p.signee));
});

test('document : ligne orpheline, posologies multiples et fin manquante sont dites', async () => {
  const deux = await lire([['voie', 'Voie orale'], { nom: ['FICTIF 5 MG CPR'], corps: ['Voie orale : 1 cpr, matin, à partir du 01/12/2026', 'Prescription signée le 01/12/2026 à 09:00 par', 'QUINTEFEUILLE', 'Voie orale : 2 cpr, soir, à partir du 02/12/2026'] }]);
  assert.deepEqual(deux.prescriptions.map((p) => p.posologie.prises[0].q), [1, 2], 'deux posologies sous un même nom : aucune perdue');
  const orphelin = await lire([['voie', 'Voie orale'], { nom: [], corps: ['Voie orale : 1 cpr, matin, à partir du 01/12/2026'] }]);
  assert.ok(orphelin.prescriptions.length === 1 && orphelin.prescriptions[0].raisons.includes('sans-titre'));
  const meme = await lire([['voie', 'Voie orale'], { nom: ['FICTIF 5 MG CPR'], corps: ['Voie orale : 1 cpr, matin, à partir du 01/12/2026'] }, { nom: ['FICTIF 5 MG CPR'], corps: ['Voie orale : 2 cpr, soir, à partir du 01/12/2026'] }]);
  assert.equal(meme.prescriptions.length, 2);
  assert.match(B.alertes({ doc: { ...meme, complet: false } }).join(), /fin du document/);
});

test('bilan : ni patient, ni professionnel, ni médicament, ni date', async () => {
  const l = await B.lireTout(E.fichiersPrescriptions()), p = l[0].doc.prescriptions.find((x) => x.traitement);
  p.texte += ' voir Mme Quintefeuille'; const t = B.bilan(l, new Map([[p, 'juste']]), 'essai'), plat = t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  for (const n of E.NOMS_PAR_PATIENT.concat('loxapine', 'oxazepam', 'metformine', 'levodopa', '2026', ...E.PAR_PATIENT.map((x) => x.sejour))) assert.ok(!plat.includes(n), n);
  assert.match(t, /TRAITEMENTS : 20/); assert.match(t, /lecture juste, dite comprise : 1/); assert.match(t, /9 cpr, matin, midi, soir, 9 jours, du \[date\] matin au \[date\] soir/);
});

test('sauvegarde : seul le document des prescriptions est lu ; un document illisible est signalé', async () => {
  assert.ok(R.estPrescriptions('A_1/900/autres/prescriptionsRéalisation.pdf') && !R.estPrescriptions('A_1/900/documents/Courrier.pdf'));
  const l = await B.lireTout([{ chemin: 'A_1/90000/documents/x.pdf', lire: async () => { throw new Error('jamais ouvert'); } }, { chemin: 'FICTIF_123/90000/autres/prescriptionsRealisation.pdf', taille: 3, lire: async () => new Uint8Array([1, 2, 3]) }]);
  assert.deepEqual(l.map((x) => [x.patient, x.erreur]), [['FICTIF', 'abîmé ou illisible']]);
});

test('document réel (0.185.0) : allergies en haut de page, prescription coupée, fin au niveau de l’étoile', async () => {
  const p = Object.assign({}, E.PAR_PATIENT[0], { allergies: ['Allergies médicamenteuses : PENICILLINE (fictif), IODE', '(fictif), 2 autres'] }), signe = ['Prescription signée le 01/12/2026 à 09:00 par', 'QUINTEFEUILLE'];
  const lis = async (c) => R.lireDocument(await P.lire(await E.prescriptionsPdf(p, [['voie', 'Voie orale']].concat(c)), { pages: 200 }));
  const phrase = await lis([{ nom: ['FICTIF 5 MG GELULE'], corps: ['Voie orale : 2 gelule; intervalle entre 2 prises :', '8h (mini), dose max cumulée : 6 gelule / 24h, à', 'partir du 01/12/2026 14h, si douleur (EN', 'entre 1 et 4)'].concat(signe), page: 3 }, { nom: ['AUTRE 5 MG CPR'], corps: ['Voie orale : 1 cpr, matin, à partir du 01/12/2026'].concat(signe) }]);
  assert.deepEqual([phrase.complet, phrase.ecart, phrase.horsTexte, phrase.prescriptions.length], [true, false, [], 2]);
  assert.equal(phrase.prescriptions[0].texte, 'Voie orale : 2 gelule; intervalle entre 2 prises : 8h (mini), dose max cumulée : 6 gelule / 24h, à partir du 01/12/2026 14h, si douleur (EN entre 1 et 4)');
  assert.ok(phrase.prescriptions[0].raisons.includes('coupee') && phrase.prescriptions[0].signee);
  // Coupée après la phrase, ou seulement dans les réalisations : une seule prescription, sans allergie dans le nom du signataire
  for (const page of [1, 2, 5]) { const d = await lis([{ nom: ['FICTIF 5 MG CPR'], corps: ['Voie orale : 1 cpr, matin, à partir du 01/12/2026'].concat(signe), faits: 7, page }]); assert.deepEqual([d.prescriptions.length, d.ecart, d.prescriptions[0].niveau, d.prescriptions[0].evenements.map((e) => e.par)], [1, false, 'oui', ['QUINTEFEUILLE']], 'page ' + page); }
  // Suite qui commence par une quantité ou une liste d'heures : même prescription ; phrase complète après une signature : une autre
  const q = await lis([{ nom: ['FICTIF 5 MG CPR'], corps: ['Voie orale : 1 cpr, à 8h,', '2 cpr, à 20h, à partir du 01/12/2026 20h'], page: 1 }]); assert.deepEqual(q.prescriptions.map((x) => x.posologie.prises.map((y) => y.q)), [[1, 2]]);
  const h = await lis([{ nom: ['PASSAGE FICTIF'], corps: ['1 soin, à 0h, 2h, 4h,', '6h, 8h, à partir du 01/12/2026 0h'], page: 1 }]); assert.deepEqual(h.prescriptions.map((x) => x.posologie.prises[0].quand.length), [5]);
  const autre = await lis([{ nom: ['FICTIF 5 MG CPR'], corps: ['Voie orale : 1 cpr, matin, à partir du 01/12/2026'].concat(signe, ['Voie orale : 3 cpr, soir, à partir du 02/12/2026']), page: 3 }]); assert.deepEqual(autre.prescriptions.map((x) => x.posologie.prises[0].q), [1, 3]);
});

test('posologie (0.185.0) : jours abrégés, toutes les heures, seconde posologie jamais prise pour une consigne', () => {
  assert.deepEqual(R.lirePosologie('1 suivi, matin, lun., jeu., à partir du 01/12/2026 matin').semaine, ['lundi', 'jeudi']);
  assert.deepEqual([R.lirePosologie('1 soin, toutes les heures, à partir du 01/12/2026 14h30').toutes, R.lirePosologie('1 cpr, nuit, à partir du 01/12/2026 nuit 2h, si angoisse').consigne], [1, 'si angoisse']);
  assert.ok(R.lirePosologie('1 cpr, matin, 3 jours, du 01/12/2026 matin au 03/12/2026 matin 2 cpr, matin, 3 jours').raisons.includes('suite'));
  assert.ok(R.lirePosologie('1 zorgl, matin, à partir du 01/12/2026').raisons.includes('unite'));
});

test('retours du porteur (0.190.0) : double dosage, pot, filmogène, seringue préremplie, noms mal séparés', () => {
  const d = R.lireProduit('FICTIVOL 80.000 OU 100.000 UI SOL BUV AMP 2 ML'); assert.deepEqual([d.nom, d.dosages, d.alternatives.map((x) => x.v), d.raisons], ['FICTIVOL', [], [80000, 100000], []]); assert.deepEqual(R.lireProduit('FICTIF 5 MG OU 10 MG CPR').raisons, ['dosages'], 'hors UI : à relire');
  const pot = R.lireProduit('PRODUIT FICTIF CREME (190KCAL, 12.5GDE PROTEINES 125G) VANILLE'); assert.equal(pot.nom, 'PRODUIT FICTIF CREME (190KCAL, 12.5GDE PROTEINES 125G) VANILLE', 'poids et teneur gardés dans le nom'); assert.deepEqual([pot.forme, pot.unites, pot.raisons], ['crème hyperprotéinée', ['pot'], []]);
  assert.equal(R.lireProduit('FICTIF 8% (MARQUE) SOL FILMOGENE FL 3 ML').forme, 'solution filmogène');
  const s = R.lireProduit('FICTIVINE LP 11,25 MG (MARQUE) SUSP INJ SRG 1 ML'); assert.deepEqual([s.forme, s.dosages[0].v, s.dosages[0].par, s.raisons], ['suspension injectable', 11.25, '1 ml', []]);
  assert.ok(R.lireProduit('FICTIF 25 MG CPR AUTRE 25 MG CPR').raisons.includes('titre')); assert.deepEqual(R.lireProduit('LEVODOPA 100 MG / CARBIDOPA 10 MG CPR').raisons, []);
});

test('retours du porteur (0.190.0) : patch porté 24 h, pastille, mentions de la pharmacie, motif sans « si »', () => {
  const p = R.lirePosologie('Voie transdermique : 1 patch sur 24h en continu, à partir du 11/12/2026 7h'); assert.deepEqual([p.rythme, p.port, p.raisons], ['patch', 24, []]);
  assert.ok(R.lirePosologie('Voie intraveineuse : 1 flacon sur 24h en continu, à partir du 11/12/2026 7h').raisons.includes('perfusion'));
  const q = R.lirePosologie('Voie buccale : 1 pastil; intervalle entre 2 prises : 2h (mini), dose max cumulée : 12 pastil / 24h, à partir du 11/12/2026 7h, à sucer lentement (environ 30 minutes)'); assert.deepEqual([q.rythme, q.intervalle, q.max.q, q.raisons], ['besoin', 2, 12, []]);
  const f = R.lirePosologie('Voie sous-cutanee : 1 serprr, à 15h, à partir du 08/12/2026 15h Dispensé par la pharmacie (Seringue)'); assert.deepEqual([f.consigne, f.mentions, f.raisons], ['', ['Dispensé par la pharmacie', '(Seringue)'], []]);
  const dit = (t) => R.lirePosologie('1 cpr, matin, à partir du 01/12/2026 matin, ' + t).raisons;
  assert.deepEqual([dit('douleur'), dit('en rupture : gélules ouvrables si besoin'), dit('à prendre au cours d’un repas')], [['motif'], [], []]); assert.deepEqual([dit('ne pas administrer avec du jus de pamplemousse.'), dit('ne pas dépasser 3 jours')], [[], ['consigne']]);
  assert.deepEqual(R.lirePosologie('2 gelule; intervalle entre 2 prises : 6h (mini), à partir du 01/12/2026 9h, si douleur (EVA ou EN entre 1 et 4) ou hyperthermie &gt; ou = à 38·C').raisons, []);
});

test('deux prescriptions en une, reliées par « ET » (0.191.0) : deux lignes, prises rendues à la bonne partie, rien d’inventé', async () => {
  const signe = ['Prescription signée le 01/12/2026 à 09:00 par', 'QUINTEFEUILLE'], un = (corps, cases, nom) => lire([['voie', 'Voie orale'], { nom: [nom || 'FICTIF 10 MG CPR'], corps: corps.concat(signe), cases: cases || [] }]);
  const a = await un(['Voie orale : 1 cpr, matin, midi, soir, 20 jours, du', '05/12/2026 matin au 24/12/2026 soir ET 1 cpr,', 'goûter, à partir du 10/12/2026 goûter'], [[0, 69, '23/12 12:00'], [0, 91, 'Mme RAGONDEAU'], [1, 91, '(23/12 12:05)'], [3, 69, '23/12 16:00'], [6, 69, '23/12 19:00']]);
  assert.deepEqual([a.prescriptions.length, a.ecart], [2, false]); const [p, q] = a.prescriptions;
  assert.deepEqual([p.posologie.prises[0].quand.length, p.posologie.fin.date, p.raisons], [3, '24/12/2026', ['parties']]); assert.deepEqual([q.posologie.prises[0].quand, q.posologie.voie, q.posologie.fin, q.raisons], [[{ m: 'goûter' }], 'orale', null, ['parties', 'fin-partie']]);
  assert.deepEqual([p, q].map((x) => x.faits.map((f) => f.prevu)), [['23/12 12:00', '23/12 19:00'], ['23/12 16:00']]); assert.equal(p.partie.entier, q.partie.entier); assert.match(q.partie.entier, /soir ET 1 cpr, goûter/);
  const b = await un(['Voie orale : 25 mg, matin, midi, soir, à partir', 'du 20/12/2026 soir', 'Dispensé par la pharmacie', 'ET', '25 mg; intervalle entre 2 prises : 6h (mini),', 'dose max cumulée : 75 mg / 24h, à partir du', '20/12/2026 18h54'], [], 'FICTIF 25 MG/ML SOL BUV FL 60 ML');
  assert.deepEqual(b.prescriptions.map((x) => [x.posologie.rythme, x.posologie.intervalle, x.raisons]), [['moments', 0, ['parties']], ['besoin', 6, ['parties', 'besoin-ajout']]]); assert.equal(b.prescriptions[1].posologie.max.q, 75);
  const c = await un(['Voie orale : 1 cpr, matin ET 2 cpr, soir, à partir du', '20/12/2026 matin']); assert.equal(c.prescriptions.length, 1, 'sans date propre à chaque partie : non séparées'); assert.equal(c.prescriptions[0].niveau, 'non');
});

test('document (0.190.0) : phrase répétée après la page, nom en double, nom de trois lignes, un seul composant', async () => {
  const signe = ['Prescription signée le 01/12/2026 à 09:00 par', 'QUINTEFEUILLE'], phrase = ['Voie orale : 1 cpr, matin, soir, 23 jours, du', '20/12/2026 soir au 12/01/2027 matin'];
  const un = await lire([['voie', 'Voie orale'], { nom: ['FICTIF 5 MG CPR'], corps: phrase.concat(signe), page: 2, repete: 2, cases: [[0, 69, '23/12 08:00'], [0, 91, 'Mme RAGONDEAU'], [1, 91, '(23/12 08:05)'], [0, 120, '1 cpr'], [3, 69, '23/12 19:00']] }]);
  assert.deepEqual([un.prescriptions.length, un.ecart, un.prescriptions[0].niveau, un.prescriptions[0].signee], [1, false, 'oui', true]); assert.equal(un.prescriptions[0].texte, phrase.join(' '));
  assert.deepEqual(un.prescriptions[0].faits.map((x) => [x.prevu, x.valide, x.par]), [['23/12 08:00', '23/12 08:05', 'Mme RAGONDEAU'], ['23/12 19:00', '', '']]);
  const deux = await lire([['voie', 'Voie orale'], { nom: ['FICTIF 5 MG CPR'], corps: phrase.concat(signe) }, ['page'], { nom: ['FICTIF 5 MG CPR'], corps: phrase.concat(signe) }]); assert.equal(deux.prescriptions.length, 2, 'signées toutes les deux : deux prescriptions');
  const nom = await lire([['voie', 'Voie orale'], { nom: ['FICTIF 25 MG (MARQUE) CPR', 'FICTIF 25 MG (MARQUE) CPR'], corps: ['Voie orale : 1 cpr, matin, à partir du 01/12/2026'].concat(signe) }]);
  assert.deepEqual([nom.prescriptions[0].titre, nom.prescriptions[0].produit.dosages.length], ['FICTIF 25 MG (MARQUE) CPR', 1]);
  const c = await lire([['voie', 'Injections'], { nom: ['FICTIVINE LP 11,25 MG SUSP INJ SRG 1 ML'], corps: ['Composants:', '- FICTIVINE LP 11,25 MG SUSP INJ SRG 1 ML 1 serprr', 'Voie intramusculaire : 1 serprr, à 15h, 1j/91, à partir', 'du 08/12/2026 15h'].concat(signe) }]);
  assert.deepEqual([c.prescriptions[0].niveau, c.prescriptions[0].composants], ['oui', []]);
  const seg = (y, x, t, gras) => ({ y: y * 72 / 25.4, seg: [{ x: x * 72 / 25.4, t, corps: 9, gras }] }), long = { pages: 1, lues: [{ largeur: 595, lignes: [seg(40, 90, 'Soins', true), seg(48, 11, 'SOIN FICTIF AU NOM', true), seg(48.5, 69, 'A faire le', false), seg(52, 11, 'TRES LONG', true), seg(56, 11, '1 soin, matin, à partir du 01/12/2026', false)] }] };
  const l = R.lireDocument(long); assert.deepEqual([l.prescriptions.map((x) => x.titre), l.ecart], [['SOIN FICTIF AU NOM TRES LONG'], false]);
});
