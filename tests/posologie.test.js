// SPDX-License-Identifier: EUPL-1.2
// Posologie structurée, quantité par prise, signature des lignes reprises du DPI (0.179.0). Données fictives.
'use strict';
const test = require('node:test'), assert = require('node:assert');
const PO = require('../app/js/posologie.js'), P = require('../app/js/module-prescriptions.js'), PS = require('../app/js/plan-soins.js');

const mg = (v, x) => [Object.assign({ v, u: 'mg' }, x)];
test('Texte d’une liste réparti en dosage, mesure et forme ; le reste gardé tel quel', () => {
  const d = (t) => { const r = PO.deviner(t); return [r.dosages.map(PO.libDosage).join('+'), r.forme]; };
  assert.deepEqual(d('cp LP 50 mg'), ['50 mg', 'comprimé à libération prolongée']);
  assert.deepEqual(d('cp sécable 1 mg'), ['1 mg', 'comprimé sécable']);
  assert.deepEqual(d('sol. inj. 50 mg/2 ml'), ['50 mg/2 ml', 'solution injectable']);
  assert.deepEqual(d('dispositif transdermique 21 mg/24 h'), ['21 mg/24 h', 'dispositif transdermique']);
  assert.deepEqual(d('poche 500 ml'), ['', 'poche 500 ml']);
  assert.deepEqual(d('cp 500 mg/30 mg'), ['', 'cp 500 mg/30 mg']);   // association : non découpée
  assert.deepEqual(d('gaz médical'), ['', 'gaz médical']);
});
test('Conversions : formule affichée, jamais arrondie', () => {
  const g = { dosages: PO.lireDosages(mg('50')), forme: 'gélule', unite: 'gélule' };
  assert.deepEqual(PO.conversion(g, '2'), { exact: true, texte: '2 gélules × 50 mg = 100 mg' });
  assert.equal(PO.conversion(Object.assign({}, g, { unite: 'mg' }), '100').texte, '100 mg ÷ 50 mg = 2 gélules');
  const x = PO.conversion(Object.assign({}, g, { unite: 'mg' }), '75'); assert.equal(x.exact, false); assert.match(x.texte, /1,5 gélule : cette forme ne se partage pas/);
  assert.match(PO.conversion({ dosages: PO.lireDosages(mg('30')), forme: 'comprimé', unite: 'mg' }, '100').texte, /pas un nombre exact/);
  assert.equal(PO.conversion({ dosages: PO.lireDosages(mg('40', { pu: 'ml' })), forme: 'solution buvable', unite: 'ml' }, '2,5').texte, '2,5 ml × 40 mg = 100 mg');
  assert.equal(PO.conversion({ dosages: PO.lireDosages(mg('50', { pu: 'ml', pv: '2' })), forme: 'solution injectable', unite: 'mg' }, '25').texte, '25 mg ÷ 50 mg × 2 ml = 1 ml');
  assert.equal(PO.conversion({ dosages: PO.lireDosages(mg('40', { pu: 'ml' })), unite: 'goutte' }, '10'), null);
  assert.equal(PO.conversion({ dosages: PO.lireDosages(mg('0,1')), forme: 'comprimé', unite: 'cp' }, '3').texte, '3 cp × 0,1 mg = 0,3 mg');
});

const T0 = '2026-12-28T06:00:00', K = { patientId: 'P1', sejour: 'S1', service: 'U1' }, ACTIF = {};
const agent = (r, id) => ({ id: id || r, roles: [r], services: ['U1'] });
const ev = (at, id, type, data, by) => ({ v: 1, id, at: new Date(at).toISOString(), by: by || 'IDE', type, data });
const base = (x) => Object.assign({ id: 'R1', nom: 'Fictif', categorie: 'traitement', liste: '', element: '', libelle: 'Produit (fictif)', dosages: mg('50'), forme: 'comprimé', voie: 'PO', quantite: '1', unite: 'cp', rythme: { type: 'heures', heures: ['08:00', '20:00'] }, debut: '2026-12-28T06:00', origine: 'medicale' }, K, x);
const LU = { dosages: mg('50'), forme: 'comprimé', voie: 'PO', unite: 'cp', rythme: { type: 'heures' }, prises: [{ mot: 'matin', q: '1' }, { h: '20:00', q: '2' }] };
const rep = (x, lu) => base(Object.assign({ origine: 'reprise', quantites: { '08:00': '1', '20:00': '2' }, source: { texte: '1 cpr, matin, 2 cpr, à 20h', date: '2026-12-28T04:00', lu: Object.assign({}, LU, lu) } }, x));
const ctx = (r, etat, at, config) => ({ compte: agent(r), etat, config: config || ACTIF, maintenant: new Date(at || '2026-12-28T20:05').getTime() });

test('Quantité propre à chaque prise, et version en vigueur à l’heure prévue', () => {
  const st = P.reduire([ev(T0, 'e1', 'PRESCRIPTION', base({ quantites: { '08:00': '1', '20:00': '2' } }), 'MEDECIN'), ev('2026-12-28T21:00', 'e2', 'PRESCRIPTION_MODIFICATION', Object.assign(base({ quantite: '3', debut: '2026-12-28T06:00' }), { saisie: 'e1' }), 'MEDECIN')]), p = st.prescriptions.R1;
  assert.equal(p.dosage, '50 mg, comprimé');
  assert.equal(p.versions[0].resume, '1 cp à 08:00, 2 cp à 20:00 · chaque jour');
  assert.equal(P.resume(p), '3 cp · chaque jour à 08:00, 20:00');
  assert.deepEqual(['2026-12-28T08:00', '2026-12-28T20:00', '2026-12-29T08:00'].map((t) => PS.doseA(p, t).quantite), ['1', '2', '3']);
  const prise = (q, j) => ({ ...K, nom: 'x', prises: [{ id: 'A1', rx: 'R1', saisie: 'e1', prevu: '2026-12-28T20:00', heure: '2026-12-28T20:05', etat: 'fait', quantite: q, justification: j }] });
  P.controler('ADMINISTRATION', prise('2'), ctx('IDE', st, '2026-12-28T22:00'));
  assert.throws(() => P.controler('ADMINISTRATION', prise('3'), ctx('IDE', st, '2026-12-28T22:00')), /diffère de la prescription/);
});
test('Quantités : contrôle, et ancienne prescription en texte libre inchangée', () => {
  const st = P.reduire([]), med = ctx('MEDECIN', st);
  P.controler('PRESCRIPTION', base({ quantites: { '08:00': '1', '20:00': '2' } }), med);
  assert.throws(() => P.controler('PRESCRIPTION', base({ quantites: { '08:00': '1', '20:00': '' } }), med), /quantité de la prise de 20:00/);
  assert.throws(() => P.controler('PRESCRIPTION', base({ dosages: [{ v: '50' }] }), med), /mesure du dosage/);
  assert.equal(P.lire(base({ dosages: undefined, forme: undefined, dosage: 'cp 50 mg' })).dosage, 'cp 50 mg');
});
test('Écarts avec le DPI : heure dans la tranche du moment, unités converties', () => {
  const e = (x, lu) => PO.ecarts(P.lire(rep(x, lu)), PO.lireSource({ texte: 'x', lu: Object.assign({}, LU, lu) }).lu).map((y) => y.quoi);
  assert.deepEqual(e(), []);
  assert.deepEqual(e({ unite: 'mg', quantites: { '08:00': '50', '20:00': '100' } }), []);
  assert.deepEqual(e({ quantites: { '08:00': '1', '20:00': '1' } }), ['Quantité de 20:00']);
  assert.deepEqual(e({ rythme: { type: 'heures', heures: ['08:00', '19:00'] }, quantites: { '08:00': '1', '19:00': '2' } }), ['Prise à 20:00', 'Prise à 19:00']);
  assert.deepEqual(e({ dosages: mg('100') }), ['Dosage']);
  assert.deepEqual(e({ rythme: { type: 'besoin' } }), ['Rythme']);
  assert.deepEqual(e({ rythme: { type: 'besoin', minimum: 6, maximum: 4 }, quantites: null }, { prises: [], quantite: '1', rythme: { type: 'besoin', minimum: 6, maximum: 3 } }), ['Prises au plus sur 24 h']);
});
test('Ligne reprise du DPI : administrable si conforme, sinon le médecin signe d’abord', () => {
  const un = (x, lu) => P.reduire([ev(T0, 'e1', 'PRESCRIPTION', rep(x, lu))]);
  const prise = (etat) => ({ ...K, nom: 'x', prises: [{ id: 'A1', rx: 'R1', saisie: 'e1', prevu: '2026-12-28T20:00', heure: '2026-12-28T20:05', etat, quantite: etat === 'fait' ? '2' : '', motif: 'Attente de signature' }] });
  P.controler('ADMINISTRATION', prise('fait'), ctx('IDE', un()));
  assert.throws(() => P.controler('ADMINISTRATION', prise('fait'), ctx('IDE', un(), null, { prescriptions: { avantSignature: 'aucune' } })), /non signée/);
  const diff = un({ forme: 'gélule' }); assert.throws(() => P.controler('ADMINISTRATION', prise('fait'), ctx('IDE', diff)), /diffère du DPI \(forme\)/);
  P.controler('ADMINISTRATION', prise('nonfait'), ctx('IDE', diff));
  const sh = un({}, { sansHoraire: true }); assert.throws(() => P.controler('ADMINISTRATION', prise('fait'), ctx('IDE', sh)), /ni heure ni moment/);
  P.controler('ADMINISTRATION', prise('fait'), ctx('IDE', sh, null, { prescriptions: { avantSignature: 'sansHeure' } }));
  const illisible = P.reduire([ev(T0, 'e1', 'PRESCRIPTION', rep({ source: { texte: 'x' } }))]); assert.match(P.attenteSignature(illisible.prescriptions.R1, {}), /pas été compris/);
});
test('Signature : médecin seulement, pour ce qu’il a lu ; ensuite l’IDE ne change plus la ligne', () => {
  const e1 = ev(T0, 'e1', 'PRESCRIPTION', rep({ forme: 'gélule' })), k = { ...K, id: 'R1', saisie: 'e1' }, sig = (j) => ({ ...K, nom: 'Dr', lignes: [{ id: 'R1', saisie: 'e1', jusqua: j }] });
  let st = P.reduire([e1]);
  assert.throws(() => P.controler(P.SIGNATURE, sig(e1.at), ctx('IDE', st)), /Seul un médecin/);
  assert.throws(() => P.controler(P.SIGNATURE, sig('2026-12-27'), ctx('MEDECIN', st)), /vient de changer/);
  P.controler(P.SIGNATURE, sig(e1.at), ctx('MEDECIN', st));
  const s1 = ev('2026-12-28T08:00', 's1', P.SIGNATURE, sig(e1.at), 'MEDECIN'), modif = (id, at, x, by) => ev(at, id, 'PRESCRIPTION_MODIFICATION', Object.assign(rep(), k, x), by);
  // L'IDE a changé la ligne sur un autre poste avant la signature : la signature ne vaut pas
  assert.equal(P.reduire([e1, modif('m0', '2026-12-28T07:00'), s1]).prescriptions.R1.signature, null);
  st = P.reduire([e1, s1, modif('m1', '2026-12-28T09:00', { quantite: '9', quantites: null })]);
  assert.equal(st.prescriptions.R1.signature.par, 'MEDECIN'); assert.equal(st.prescriptions.R1.versions.length, 0); assert.equal(P.attenteSignature(st.prescriptions.R1, {}), '');
  assert.throws(() => P.controler('PRESCRIPTION_MODIFICATION', Object.assign(rep(), k), ctx('IDE', st)), /Seul un médecin/);
  assert.throws(() => P.controler('PRESCRIPTION_MODIFICATION', Object.assign(rep(), k, { signe: true }), ctx('IDE', P.reduire([e1]))), /Seul un médecin/);
  // Modifier par un médecin vaut signature
  assert.ok(P.reduire([e1, modif('m2', '2026-12-28T09:00', { signe: true }, 'MEDECIN')]).prescriptions.R1.signature);
  const trouver = (id) => (id === 'e1' ? e1 : null), droit = (t, d, r) => P.droitSaisie(t, d, [r], {}, trouver);
  assert.equal(droit(P.SIGNATURE, sig(e1.at), 'IDE'), false); assert.equal(droit(P.SIGNATURE, sig(e1.at), 'MEDECIN'), true);
  assert.equal(droit('PRESCRIPTION_MODIFICATION', { ...k, signe: true }, 'IDE'), false); assert.equal(droit('PRESCRIPTION_MODIFICATION', k, 'IDE'), true); assert.equal(droit('PRESCRIPTION', e1.data, 'AS'), false);
  assert.throws(() => P.controler('PRESCRIPTION_ETAT', { ...k, etat: 'suspendue' }, ctx('IDE', P.reduire([e1]))), /suspend/);
});
