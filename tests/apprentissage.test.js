// SPDX-License-Identifier: EUPL-1.2
// Module « Se former » (0.170.0) : moteur, formation Isocont, exercice en mémoire, suivi du cadre. Données fictives ; npm test
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
process.env.TZ = 'Europe/Paris';
globalThis.self = globalThis;
globalThis.SIC = Object.assign(globalThis.SIC || {}, { rules: require('../app/js/rules.js'), crypto: require('../app/js/crypto.js') });
SIC.model = require('../app/js/model.js'); SIC.comptes = require('../app/js/comptes.js'); SIC.noyauJournal = require('../app/js/noyau-journal.js'); SIC.modules = require('../app/js/modules.js');
SIC.isocont = require('../app/js/module-isocont.js');
require('../app/js/store.js'); require('../app/js/session.js');
const A = require('../app/js/module-apprentissage.js'), FI = require('../app/js/formation-isocont.js'), memoire = require('../app/js/dossier-memoire.js');
const M = SIC.model, MIN = 60000, f = FI.formation;
const ACTIF = { etats: { 'suivi-apprentissage': { etat: 'accord', dpoInforme: '2026-12-01' } } };
const config = (plus) => Object.assign({}, M.CONFIG_DEFAUT, { services: [{ code: 'U1', libelle: 'Unité 1 (fictive)' }], lieuxCSI: { U1: ['CSI 1'] } }, plus);

let n = 0;
/** Exercice joué sans interface : les saisies sont ajoutées au journal, puis l'état est relu. */
function jouer(id, roles, cfg) {
  const ctx = { config: cfg || config(), reglages: Object.entries(cfg || config()).map(([cle, valeur]) => ({ type: 'CONFIG', data: { cle, valeur } })), service: 'U1', debut: Date.now(), maintenant: Date.now(),
    moi: { id: 'i1', nom: 'Agent A (fictif)' }, peut: (t) => f.droits.peut(roles || ['IDE'], t, cfg || config()) };
  const e = A.commencer(f, id, ctx);
  const evts = f.preparer(ctx, e.exercice).map((x) => Object.assign({ v: 1, id: 'x' + String(++n).padStart(6, '0') }, x));
  const relire = () => { ctx.st = M.reduire(evts); return A.avancer(e); };
  relire();
  return { e, ctx, h: (m) => FI.ilya(ctx, m), saisir: (type, data, by) => { evts.push({ v: 1, id: 'x' + String(++n).padStart(6, '0'), at: new Date().toISOString(), by: by || 'i1', type, data }); return relire(); },
    texte: () => A.valeur(e.exercice.etapes[Math.min(e.etape, e.exercice.etapes.length - 1)].consigne, ctx) };
}
const debut = (x, o) => Object.assign({ mesureId: 'M' + (++n), patientId: 'EX-CHARLIE', service: 'U1', typeMesure: 'Isolement', debut: x.h(20), lieu: 'CSI 1', csi: true, psychiatre: 'Dr Arnaud (fictif)' }, o);

test('Niveau 1 : mesure, patient sans fiche ; erreurs expliquées, rien de validé par avance', () => {
  let x = jouer('mesure'); assert.equal(x.e.etape, 0); assert.equal(x.e.erreur, '');
  assert.match(x.saisir('MESURE_DEBUT', debut(x, { debut: Date.now() })).erreur, /heure de début/);
  x = jouer('mesure'); assert.match(x.saisir('MESURE_DEBUT', debut(x, { patientId: 'EX-ALPHA' })).erreur, /autre patient/);
  x = jouer('mesure'); assert.match(x.saisir('MESURE_DEBUT', debut(x, { typeMesure: 'Contention' })).erreur, /pas un isolement/);
  x = jouer('mesure'); assert.match(x.saisir('MESURE_DEBUT', debut(x, { psychiatre: 'Dr Benoît (fictif)' })).erreur, /Dr Arnaud/);
  x = jouer('mesure'); assert.ok(x.saisir('MESURE_DEBUT', debut(x)).fini);
  x = jouer('patient');
  const fiche = { patientId: 'PN', ipp: '900417', nom: 'DELTA', prenom: 'Diane', naissance: '1984-03-12', service: 'U1' };
  x.saisir('PATIENT', Object.assign({}, fiche, { ipp: '900471' })); assert.match(x.e.erreur, /IPP/);
  x.saisir('PATIENT', fiche); assert.equal(x.e.erreur, '');   // fiche juste, mesure encore à saisir
  assert.ok(x.saisir('MESURE_DEBUT', debut(x, { patientId: 'PN', debut: x.h(15), psychiatre: 'Dr Benoît (fictif)' })).fini);
});

test('Niveau 1 : surveillance du poste en cours, tiers, fin', () => {
  let x = jouer('surveillance'); assert.ok(x.ctx.poste || x.texte()); const p = x.ctx.poste || (x.texte(), x.ctx.poste);
  assert.ok(p.debut <= Date.now());
  const pro = (nom, date) => ({ service: 'U1', date: date || p.date, periode: p.periode, nom, fonction: 'IDE' });
  assert.match(x.saisir('PROFESSIONNEL', pro('Agent A (fictif)', '2020-01-01')).erreur, /autre poste/);
  assert.equal(x.saisir('PROFESSIONNEL', pro('Agent A (fictif)')).etape, 1);
  assert.ok(x.saisir('PROFESSIONNEL', pro('Noa Exemple')).fini);
  x = jouer('tiers');
  const t = (o) => Object.assign({ mesureId: 'EX-M1', cycle: 1, statut: 'INFORME', personne: 'Mme Bravo (mère)', informateur: 'PSYCHIATRE', nomInformateur: 'Dr Arnaud (fictif)', date: x.h(30) }, o);
  assert.match(x.saisir('TIERS', t({ personne: '' })).erreur, /BRAVO/);
  assert.equal(x.saisir('TIERS', t()).etape, 1);
  assert.match(x.saisir('TIERS', t({ mesureId: 'EX-M2', date: x.h(10) })).erreur, /Tentative/);
  assert.ok(x.saisir('TIERS', t({ mesureId: 'EX-M2', statut: 'TENTATIVE', date: x.h(10) })).fini);
  x = jouer('fin'); assert.match(x.saisir('MESURE_FIN', { mesureId: 'EX-M2', fin: x.h(15), psychiatre: 'Dr Benoît (fictif)' }).erreur, /autre patient/);
  x = jouer('fin'); assert.ok(x.saisir('MESURE_FIN', { mesureId: 'EX-M1', fin: x.h(15), psychiatre: 'Dr Benoît (fictif)' }).fini);
});

test('Niveau 2 : pause, contention, mesure commencée ailleurs, décompte, rectification, validation', () => {
  let x = jouer('pause');
  assert.match(jouer('pause').saisir('MESURE_FIN', { mesureId: 'EX-M1', fin: Date.now(), psychiatre: 'x' }).erreur, /sortie temporaire/);
  x.saisir('PAUSE', { mesureId: 'EX-M1', debut: x.h(20), reprisePrevue: x.h(20) + 45 * MIN, psychiatre: 'Dr Arnaud (fictif)', motif: 'Repas' }); assert.equal(x.e.etape, 1);
  assert.ok(x.saisir('REPRISE', { mesureId: 'EX-M1', date: x.h(5) }).fini);
  x = jouer('contention'); x.saisir('MESURE_DEBUT', debut(x, { mesureId: 'CT', patientId: 'EX-ALPHA', typeMesure: 'Contention', debut: x.h(60) })); assert.equal(x.e.etape, 1);
  assert.ok(x.saisir('MESURE_FIN', { mesureId: 'CT', fin: x.h(10), psychiatre: 'Dr Arnaud (fictif)' }).fini);
  x = jouer('ailleurs'); assert.match(x.saisir('MESURE_DEBUT', debut(x, { debut: x.h(25), psychiatre: 'Dr Benoît (fictif)' })).erreur, /pas été cochée/);
  x = jouer('ailleurs'); assert.ok(x.saisir('MESURE_DEBUT', debut(x, { debut: x.h(25), debutInitial: x.h(300), lieuInitial: 'Urgences', psychiatre: 'Dr Benoît (fictif)' })).fini);
  x = jouer('decompte'); assert.ok(!x.e.fini); x.ctx.evenements['export:decomptes'] = true; assert.ok(A.avancer(x.e).fini);
  x = jouer('rectifier'); assert.match(x.texte(), /Proposez/);
  assert.match(x.saisir('PROPOSITION', { mesureId: 'EX-M1', champs: { debut: x.h(150) }, motif: 'x' }).erreur, /ne correspond pas/);
  assert.ok(x.saisir('PROPOSITION', { mesureId: 'EX-M1', champs: { debut: x.h(180) }, motif: 'x' }).fini);
  x = jouer('rectifier', ['CADRE']); assert.match(x.texte(), /Corrigez/); assert.ok(x.saisir('CORRECTION', { mesureId: 'EX-M1', champs: { debut: x.h(180) }, motif: 'x' }).fini);
  x = jouer('valider', ['CADRE']); assert.ok(!x.e.fini && !x.e.erreur);
  assert.ok(x.saisir('CORRECTION', { mesureId: 'EX-M1', champs: { debut: x.h(240) - 30 * MIN }, motif: 'x' }).fini);
});

test('Exercices selon le rôle et les réglages ; service sans chambre de soins intensifs ; médecins inventés', () => {
  const ids = (roles, code, cfg) => A.exercices(f, A.niveau(f, code), cfg || config(), roles).map((x) => x.id);
  assert.deepEqual(ids(['IDE'], '1'), ['mesure', 'patient', 'surveillance', 'tiers', 'fin']);
  assert.ok(!ids(['AS'], '1').includes('patient'));
  assert.ok(!ids(['IDE'], '2').includes('valider') && ids(['CADRE'], '2').includes('valider'));
  assert.ok(!ids(['IDE'], '2', config({ pauses: { active: false } })).includes('pause'));
  assert.ok(!ids(['IDE'], '1', config({ identitePatients: { creation: 'import' } })).includes('patient'));
  assert.deepEqual(ids(['DIRECTEUR_SOINS'], '1'), []);
  const x = jouer('mesure', ['IDE'], config({ lieuxCSI: {}, chambres: { U1: { pieces: [{ id: 'c1', nom: '1', type: 'chambre' }] } }, medecins: { liste: [{ id: 'm', nom: 'Dr Réel', fonction: 'psychiatre', services: ['U1'] }] } }));
  assert.equal(x.ctx.lieu, 'CSI (fictif)');
  assert.deepEqual(require('../app/js/chambres.js').lieuxCSI(x.ctx.st.config, 'U1'), ['CSI (fictif)']);
  assert.ok(x.ctx.st.config.medecins.liste.every((m) => /fictif/.test(m.nom)));
});

test('Avancement personnel : niveau réussi une fois tous ses exercices faits, à refaire si la formation change', () => {
  const xs = A.exercices(f, A.niveau(f, '1'), config(), ['AS']); let pref = {}, r;
  xs.forEach((x, i) => { r = A.noter(pref, f, x.id, config(), ['AS'], '2026-12-27T10:00:00Z', 'AP-0001'); pref = r.pref; assert.equal(!!r.niveauReussi, i === xs.length - 1); });
  assert.equal(A.etatNiveau(pref, f, A.niveau(f, '1'), config(), ['AS']).reussi.id, 'AP-0001');
  assert.equal(A.noter(pref, f, 'mesure', config(), ['AS'], 'x', 'AP-0002').niveauReussi, null);   // refaire n'inscrit pas deux fois
  assert.deepEqual(A.aInscrire(pref).map((x) => x.niveau.code), ['1']);
  assert.deepEqual(A.aInscrire(A.marquerInscrit(pref, 'isocont', '1')), []);
  const v = A.niveau(f, '1'); v.version = 2;
  try { const e = A.etatNiveau(pref, f, v, config(), ['AS']); assert.ok(e.aRefaire && !e.reussi && e.faits === 0); } finally { v.version = 1; }
});

test('Suivi : désactivé par défaut, inscrit par l’agent, vérifié par un autre de ses services, rien d’autre de gardé', () => {
  const agent = { id: 'i1', nom: 'Agent A', roles: ['IDE'], services: ['U1'] }, cadre = { id: 'c1', nom: 'Cadre', roles: ['CADRE'], services: ['U1'] };
  const d = { id: 'AP-0001', formation: 'isocont', niveau: '1', version: 1, le: '2026-12-27T10:00:00Z', service: 'U1', nom: 'Agent A' };
  const ctx = (compte, etat, cfg) => ({ etat: etat || A.reduire([]), config: cfg || config({ validations: ACTIF }), compte });
  assert.throws(() => A.controler('APPRENTISSAGE_REUSSI', d, ctx(agent, null, config())), /pas activé/);
  assert.doesNotThrow(() => A.controler('APPRENTISSAGE_REUSSI', d, ctx(agent)));
  assert.throws(() => A.controler('APPRENTISSAGE_REUSSI', Object.assign({}, d, { version: 9 }), ctx(agent)), /inconnu ou modifié/);
  assert.throws(() => A.controler('APPRENTISSAGE_REUSSI', Object.assign({}, d, { service: 'U2' }), ctx(agent)), /vos services/);
  const st = A.reduire([{ v: 1, id: 'e1', at: '2026-12-27T10:00:00Z', by: 'i1', type: 'APPRENTISSAGE_REUSSI', data: d }]);
  assert.throws(() => A.controler('APPRENTISSAGE_VERIFIE', { reussite: 'AP-0001' }, ctx(agent, st)), /autre personne/);
  assert.throws(() => A.controler('APPRENTISSAGE_VERIFIE', { reussite: 'AP-0001' }, ctx({ id: 'c2', roles: ['CADRE'], services: ['U2'] }, st)), /vos services/);
  assert.doesNotThrow(() => A.controler('APPRENTISSAGE_VERIFIE', { reussite: 'AP-0001' }, ctx(cadre, st)));
  const t = A.tableau(st, f, config(), [agent, cadre, { id: 'd1', nom: 'Dir', roles: ['DIRECTEUR_SOINS'], services: ['U1'] }, { id: 'i2', nom: 'B', roles: ['IDE'], services: ['U2'] }], ['U1']);
  assert.deepEqual(t.map((l) => [l.agent, l.niveaux.map((x) => x.etat).join()]), [['i1', 'reussi,afaire'], ['c1', 'afaire,afaire']]);
  assert.ok(!A.droits.peut(['IDE'], 'APPRENTISSAGE_VERIFIE', config()) && A.droits.peut(['CADRE'], 'APPRENTISSAGE_VERIFIE', config()));
  assert.equal(SIC.modules.droitLectureJournal(null, { type: 'APPRENTISSAGE_REUSSI' }), 'APPRENTISSAGE_VERIFIE');
});

test('Exercice ouvert dans une session : données en mémoire seulement, vrai dossier inchangé, retour aux données réelles', async () => {
  const reel = memoire.creer('reel'), dossier = new SIC.Dossier(reel, 'reseau'), s = new SIC.Session(dossier);
  const compter = async (r) => { let k = 0; for await (const x of r.values()) k += x.kind === 'directory' ? await compter(x) : 1; return k; };
  await s.chargerCoffre();
  await s.initialiser({ nom: 'Admin (fictif)', login: 'admin', motDePasse: 'Mot-de-passe-0000!' }, config());
  await s.synchroniser();
  const avant = await compter(reel), services = s.etat.config.services;
  const ctx = { config: s.etat.config, reglages: [{ type: 'CONFIG', data: { cle: 'services', valeur: [{ code: 'U1', libelle: 'Unité 1' }] } }], service: 'U1', debut: Date.now(), maintenant: Date.now(), moi: {}, peut: () => true };
  const e = A.commencer(f, 'fin', ctx);
  await s.ouvrirExercice(memoire.creer('exercice'), f.preparer(ctx, e.exercice));
  assert.ok(s.exercice && s.formation);
  assert.equal(Object.keys(s.etat.mesures).length, 2);
  await s.exporter('decomptes', 'essai.pdf', new Uint8Array([1]), {});
  await s.synchroniser(); assert.ok(s.exercice);   // relecture du coffre : pas confondu avec le jeu de formation commun
  assert.equal(await compter(reel), avant, 'aucun fichier ajouté au vrai dossier');
  await s.fermerFormation();
  assert.ok(!s.exercice && !s.formation); assert.deepEqual(s.etat.config.services, services); assert.equal(Object.keys(s.etat.mesures || {}).length, 0);
});
