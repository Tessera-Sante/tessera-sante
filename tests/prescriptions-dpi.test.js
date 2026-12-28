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
  assert.deepEqual(R.lirePosologie('1 cpr, coucher, à partir du 22/12/2026 soir, si insomnie').raisons, ['condition']);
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
  for (const t of ['FICTIF 1.250 MG CPR', 'FICTIF 80/400 MG CPR', 'FICTIF 80.000 OU 100.000 UI SOL BUV AMP 2 ML', 'FICTIF CPR']) assert.ok(R.lireProduit(t).raisons.includes('dosage') && !R.lireProduit(t).dosages.length, t);
});

test('document : prescriptions de la sauvegarde fictive, pages coupées, mélange, arrêt', async () => {
  const l = await B.lireTout(E.fichiersPrescriptions()), tout = l.flatMap((x) => x.doc.prescriptions), par = (n) => tout.find((p) => p.titre.startsWith(n));
  assert.equal(l.length, 4); l.forEach((x) => assert.deepEqual(B.alertes(x), [], x.patient));
  assert.equal(tout.filter((p) => p.traitement).length, 13);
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
  assert.match(t, /TRAITEMENTS : 13/); assert.match(t, /lecture juste, dite comprise : 1/); assert.match(t, /9 cpr, matin, midi, soir, 9 jours, du \[date\] matin au \[date\] soir/);
});

test('sauvegarde : seul le document des prescriptions est lu ; un document illisible est signalé', async () => {
  assert.ok(R.estPrescriptions('A_1/900/autres/prescriptionsRéalisation.pdf') && !R.estPrescriptions('A_1/900/documents/Courrier.pdf'));
  const l = await B.lireTout([{ chemin: 'A_1/90000/documents/x.pdf', lire: async () => { throw new Error('jamais ouvert'); } }, { chemin: 'FICTIF_123/90000/autres/prescriptionsRealisation.pdf', taille: 3, lire: async () => new Uint8Array([1, 2, 3]) }]);
  assert.deepEqual(l.map((x) => [x.patient, x.erreur]), [['FICTIF', 'abîmé ou illisible']]);
});
