// SPDX-License-Identifier: EUPL-1.2
// Textes « réservés au pôle » sous la clé du pôle (0.173.0, décision du porteur du 27 décembre 2026). Données fictives : npm test
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

class Fichier {
  constructor(name) { this.name = name; this.kind = 'file'; this.data = new Uint8Array(); this.modifie = 0; }
  async getFile() { const d = this.data; return { size: d.length, lastModified: this.modifie, arrayBuffer: async () => d.slice().buffer }; }
  async createWritable() { let tampon; return { write: async (o) => { tampon = new Uint8Array(o); }, close: async () => { this.data = tampon; this.modifie = Date.now() + (Fichier.horloge = (Fichier.horloge || 0) + 1); } }; }
}
class Repertoire {
  constructor(name) { this.name = name; this.kind = 'directory'; this.e = new Map(); }
  async getDirectoryHandle(n, o) { return this.obtenir(n, o, Repertoire); }
  async getFileHandle(n, o) { return this.obtenir(n, o, Fichier); }
  obtenir(n, o, Type) {
    if (!this.e.has(n)) { if (!(o && o.create)) throw Object.assign(new Error('introuvable'), { name: 'NotFoundError' }); this.e.set(n, new Type(n)); }
    return this.e.get(n);
  }
  async *values() { for (const v of [...this.e.values()]) yield v; }
  async *keys() { for (const k of [...this.e.keys()]) yield k; }
  async removeEntry(n) { this.e.delete(n); }
  async isSameEntry(o) { return o === this; }
}

globalThis.self = globalThis;
globalThis.SIC = { rules: require('../app/js/rules.js'), crypto: require('../app/js/crypto.js') };
globalThis.SIC.model = require('../app/js/model.js');
globalThis.SIC.modules = require('../app/js/modules.js');
globalThis.SIC.validations = require('../app/js/validations.js');
globalThis.SIC.champs = require('../app/js/champs.js');
require('../app/js/module-patients.js');
require('../app/js/module-isocont.js');
globalThis.SIC.noyauJournal = require('../app/js/noyau-journal.js');
const RP = globalThis.SIC.reservePole = require('../app/js/reserve-pole.js');
const T = globalThis.SIC.transmissionsCiblees = require('../app/js/module-transmissions.js');
const O = globalThis.SIC.observations = require('../app/js/module-observations.js');
globalThis.SIC.comptes = require('../app/js/comptes.js');
globalThis.SIC.trousseau = require('../app/js/trousseau.js');
require('../app/js/store.js');
require('../app/js/session.js');
const { Dossier, Session } = globalThis.SIC;

const SVS = [{ code: 'U1', libelle: 'U1 (fictif)' }, { code: 'U2', libelle: 'U2 (fictif)' }, { code: 'U3', libelle: 'U3 (fictif)' }];
const POLES = [{ code: 'PA', libelle: 'Pôle A (fictif)', services: ['U1', 'U2'] }], ACCORD = { etat: 'accord', date: '2026-12-26', auteur: 'Direction (fictif)', reference: 'Accord (fictif)', dpoInforme: '2026-12-26' };
const CFG = { services: SVS, poles: POLES, validations: { etats: { transmissions: ACCORD, observations: ACCORD } } };
const co = async (racine, login) => { const s = new Session(new Dossier(racine, 'reseau')); await s.chargerCoffre(); await s.connexionMotDePasse(login, 'mot de passe ' + login); return s; };
const evt = (n, by, x) => ({ id: 'e' + n, at: '2026-12-26T10:00:0' + n + '.000Z', by, type: x[0], data: x[1] });
const K = { patientId: 'P1', sejour: 'S1', service: 'U1', pole: 'PA', nom: 'IDE (fictif)' };
const TR = Object.assign({}, K, { id: 'TC-00000001', heure: T.local(Date.now() - 6e4), cible: 'Anxiété', d: 'Texte sensible (fictif)', a: 'Écoute', actions: [{ libelle: 'Écoute' }], r: '', conf: { d: { pole: true }, a: { pole: true }, r: { pole: true } } });

test('Texte réservé séparé, réuni quel que soit l’ordre, jamais avec le texte d’un autre auteur ou d’un autre patient', () => {
  const x = T.separer('TRANSMISSION', TR, CFG, null, 'R-000000001');
  assert.doesNotMatch(JSON.stringify(x.data), /sensible|Écoute/); assert.deepEqual(x.data.reserve.champs, ['d', 'a']); assert.equal(x.reserve.perimetre, 'PA');
  const a = ['TRANSMISSION', x.data], b = [T.RESERVEE, x.reserve];
  for (const l of [[evt(1, 'u', b), evt(2, 'u', a)], [evt(1, 'u', a), evt(2, 'u', b)]]) {
    const t = T.reduire(l).transmissions['TC-00000001'];
    assert.equal(t.d, 'Texte sensible (fictif)'); assert.equal(t.a, 'Écoute'); assert.equal(t.actions.length, 1);
  }
  const masque = (l) => { const t = T.reduire(l).transmissions['TC-00000001']; assert.equal(t.d, RP.TEXTE); assert.equal(t.a, RP.TEXTE); };
  masque([evt(1, 'u', a)]); masque([evt(1, 'autre', b), evt(2, 'u', a)]); masque([evt(1, 'u', [T.RESERVEE, Object.assign({}, x.reserve, { patientId: 'P2' })]), evt(2, 'u', a)]);
  // Saisie d'avant la 0.173.0 : encore lue
  assert.equal(T.reduire([evt(1, 'u', ['TRANSMISSION', TR])]).transmissions['TC-00000001'].d, 'Texte sensible (fictif)');
});

test('Texte réservé refusé en clair ; complément et rectificatif suivent la même règle', () => {
  const ctx = { compte: { id: 'u', roles: ['IDE'] }, config: CFG, etat: T.reduire([]) };
  assert.throws(() => T.controler('TRANSMISSION', TR, ctx), /clé du pôle/);
  const x = T.separer('TRANSMISSION', TR, CFG, null, 'R-000000001');
  T.controler('TRANSMISSION', x.data, ctx); T.controler(T.RESERVEE, x.reserve, ctx);
  assert.throws(() => T.controler(T.RESERVEE, Object.assign({}, x.reserve, { perimetre: 'sv-U3' }), ctx), /pôle ou référence/);
  const etat = T.reduire([evt(1, 'u', ['TRANSMISSION', x.data])]), sur = Object.assign({}, K, { id: TR.id, saisie: 'e1', texte: 'Autre texte sensible (fictif)' });
  const r = T.separer('TRANSMISSION_RECTIFICATIF', Object.assign({ motif: 'Erreur de saisie' }, sur), CFG, etat, 'R-000000002'), s = T.separer('TRANSMISSION_SUITE', Object.assign({ heure: TR.heure, conf: { pole: true } }, sur), CFG, etat, 'R-000000003');
  T.controler('TRANSMISSION_RECTIFICATIF', r.data, Object.assign({}, ctx, { etat })); T.controler('TRANSMISSION_SUITE', s.data, Object.assign({}, ctx, { etat }));
  const l = [['TRANSMISSION', x.data], [T.RESERVEE, r.reserve], ['TRANSMISSION_RECTIFICATIF', r.data], ['TRANSMISSION_SUITE', s.data]].map((y, i) => evt(i + 1, 'u', y)), t = T.reduire(l).transmissions[TR.id];
  assert.equal(t.rectificatifs[0].texte, 'Autre texte sensible (fictif)'); assert.equal(t.suites[0].texte, RP.TEXTE);
  // Observation et son rectificatif
  const ob = Object.assign({}, K, { id: 'OM-1', heure: TR.heure, nature: 'Évolution', texte: 'Texte sensible (fictif)', conf: { pole: true } }), y = O.separer('OBSERVATION', ob, CFG, null, 'R-000000004'), med = { compte: { id: 'u', roles: ['MEDECIN'] }, config: CFG, etat: O.reduire([]) };
  assert.throws(() => O.controler('OBSERVATION', ob, med), /clé du pôle/); O.controler('OBSERVATION', y.data, med);
  const eo = O.reduire([evt(1, 'u', ['OBSERVATION', y.data])]), z = O.separer('OBSERVATION_RECTIFICATIF', Object.assign({ motif: 'Erreur de saisie' }, sur, { id: 'OM-1' }), CFG, eo, 'R-000000005');
  assert.equal(eo.observations['OM-1'].texte, RP.TEXTE); assert.equal(z.data.texte, '');
  O.controler('OBSERVATION_RECTIFICATIF', z.data, Object.assign({}, med, { etat: eo }));
  assert.equal(O.reduire([evt(1, 'u', [O.RESERVEE, y.reserve]), evt(2, 'u', ['OBSERVATION', y.data])]).observations['OM-1'].texte, 'Texte sensible (fictif)');
});

test('Clé du pôle : agents du pôle seulement, ni « tous services », ni bris de glace ; réglage des rôles ; retrait', async () => {
  const racine = new Repertoire('TesseraSante'), admin = new Session(new Dossier(racine, 'reseau'));
  await admin.initialiser({ nom: 'Admin (fictif)', login: 'admin', motDePasse: 'mot de passe admin' });
  const etat = ACCORD;
  for (const [cle, valeur] of [['services', SVS], ['poles', POLES], ['validations', { etats: { transmissions: etat, observations: etat, 'bris-de-glace': etat } }], ['accesClinique', { '*': { bris: { roles: ['IDE'] } } }]]) await admin.enregistrer('CONFIG', { cle, valeur });
  const compte = (login, role, services) => ({ nom: login + ' (fictif)', login, motDePasse: 'mot de passe ' + login, roles: [role], services });
  await admin.creerClesManquantes();
  assert.ok(admin.coffre.cles['tc-p.PA'] && admin.coffre.cles['tc-p.sv-U3'] && admin.coffre.cles['om-p.PA']);
  await admin.creerComptes([compte('ide.a', 'IDE', ['U1']), compte('as.b', 'AS', ['U2']), compte('ide.c', 'IDE', ['U3']), compte('sup', 'CADRE_SUP', ['U3'])]);
  await admin.enregistrer('PATIENT', { patientId: 'P1', nom: 'ALPHA (fictif)', service: 'U1' });
  await admin.enregistrer('SEJOUR', { patientId: 'P1', sejourId: 'S1', entree: '2026-12-01', service: 'U1' });
  const a = await co(racine, 'ide.a'), x = T.separer('TRANSMISSION', TR, a.etat.config, null, 'R-000000001');
  await a.enregistrer(T.RESERVEE, x.reserve); await a.enregistrer('TRANSMISSION', x.data);
  await assert.rejects(a.enregistrer(T.RESERVEE, Object.assign({}, x.reserve, { piece: 'R-000000009', service: 'U3', perimetre: 'sv-U3' })), /pas la clé|service/);
  const lu = (s) => s.etatModule('transmissions').transmissions[TR.id].d;
  const b = await co(racine, 'as.b'), c = await co(racine, 'ide.c'), sup = await co(racine, 'sup');
  assert.equal(lu(a), 'Texte sensible (fictif)'); assert.equal(lu(b), 'Texte sensible (fictif)');
  assert.equal(lu(c), RP.TEXTE); assert.ok(c.detientCle('transmissions') && !c.detientCle('tc-p.PA')); assert.ok(!sup.detientCle('tc-p.PA'));
  assert.ok(!c.evts.some((e) => /sensible/.test(JSON.stringify(e))), 'aucune trace du texte dans la mémoire d’un agent hors du pôle');
  // Réglage : seuls les infirmiers du pôle ; l'aide-soignant perd la clé, une nouvelle génération est créée
  await admin.synchroniser();
  await admin.enregistrer('CONFIG', { cle: 'transmissions', valeur: { '*': { lecteursReserve: ['IDE'] } } });
  await admin.creerClesManquantes(); await admin.synchroniser();
  assert.equal(admin.coffre.cles['tc-p.PA'].courante, 2);
  assert.equal(lu(await co(racine, 'as.b')), RP.TEXTE); assert.equal(lu(await co(racine, 'ide.a')), 'Texte sensible (fictif)');
});
