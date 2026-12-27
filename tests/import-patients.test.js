// Import de la liste des patients du DPI (module Patients, 0.6.4) : données entièrement fictives ; npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const IP = require('../app/js/import-patients.js');
const P = require('../app/js/module-patients.js');

// Export « patients présents » au format décrit (séparateur ;) — tout est fictif
const CSV = [
  'Liste des patients présents (fictif)',
  'IEP;Sexe;Nom prénom;Né·e le;Entrée;RM;RH;Loc.;Médecin responsable;Commentaires',
  '7001;F;DURAND ALICE Née MARTIN;03/04/1980;01/11/2026;UHP1;UHP1;HD412-U;Dr X (fictif);texte libre',
  '7002;M;LEROY JEAN-PAUL Né LEROY;12/12/1975;02/11/2026;UHP1;UHP1;HD410-P;;',
  '7003;F;DE LA FONTAINE MARIE Née DE LA FONTAINE;01/01/1990;03/11/2026;UHP2;UHP2;HD401-F;;',
  '7004;F;BERNARD DUPONT CLAIRE Née ROUX;05/05/1985;04/11/2026;UHP1;UHP1;HD405-U;;',
  '7005;M;PETIT LUC Né PETIT;07/07/1970;05/11/2026;CONSULT;CONSULT;;;',
  '7006;X;SANS UNITE Né SANS;07/07/1970;05/11/2026;ZZZ;ZZZ;;;'
].join('\r\n');

test('Découpage du nom (règles du porteur) et de la localisation', () => {
  assert.deepEqual(IP.decouperNom('DURAND ALICE Née MARTIN'), { nom: 'DURAND', prenom: 'Alice', nomNaissance: 'MARTIN', regle: 3, ambigu: false });
  assert.deepEqual(IP.decouperNom('LEROY JEAN-PAUL Né LEROY'), { nom: 'LEROY', prenom: 'Jean-Paul', nomNaissance: 'LEROY', regle: 2, ambigu: false });
  assert.deepEqual(IP.decouperNom('DE LA FONTAINE MARIE Née DE LA FONTAINE'), { nom: 'DE LA FONTAINE', prenom: 'Marie', nomNaissance: 'DE LA FONTAINE', regle: 2, ambigu: false });
  const d = IP.decouperNom('BERNARD DUPONT CLAIRE Née ROUX');
  assert.equal(d.prenom, 'Claire'); assert.equal(d.nom, 'BERNARD DUPONT'); assert.equal(d.ambigu, true);   // règle 3, plus de deux mots
  assert.deepEqual(IP.decouperLoc('HD412-U'), { chambre: '412', lit: 'U', reconnu: true });
  assert.deepEqual(IP.decouperLoc('HD401-F'), { chambre: '401', lit: 'F', reconnu: true });
  assert.equal(IP.decouperLoc('couloir B').reconnu, false);
  assert.equal(IP.lireJour('03/04/1980'), '1980-04-03');
  assert.equal(IP.lireJour('31/13/1980'), null);
});

function preparer(fiches, unites) {
  const lignes = IP.lireCSV(CSV);
  const m = IP.appliquerModele(lignes, null);
  m.unites = unites || { UHP1: 'U1', UHP2: 'U2', CONSULT: '' };
  return { lignes, m, a: IP.analyser(lignes, m, fiches || {}, { aujourdhui: '2026-11-07' }) };
}

test('Attribution proposée : en-tête repérée sous un titre, colonnes découpées, médecin et commentaires jamais proposés', () => {
  const { m } = preparer();
  assert.equal(m.entete, 1);
  assert.equal(m.colonnes.iep, 'IEP');
  assert.equal(m.colonnes.nomComplet, 'Nom prénom');
  assert.equal(m.colonnes.naissance, 'Né·e le');
  assert.equal(m.colonnes.unite, 'RM');
  assert.equal(m.colonnes.loc, 'Loc.');
  assert.equal(m.colonnes.ipp, null);
  assert.ok(!Object.values(m.colonnes).includes('Médecin responsable') && !Object.values(m.colonnes).includes('Commentaires'));
});

test('Aperçu sur une liste vierge : nouveaux, ambigus, unité écartée, unité sans service, sexe non reconnu', () => {
  const { a } = preparer();
  const st = (n) => a.lignes.find((r) => r.n === n);
  assert.equal(st(3).statut, 'nouveau');
  assert.deepEqual(st(3).valeurs, { iep: '7001', nom: 'DURAND', prenom: 'Alice', nomNaissance: 'MARTIN', sexe: 'F', naissance: '1980-04-03', entree: '2026-11-01', chambre: '412', lit: 'U', service: 'U1' });
  assert.equal(st(6).decoupage.ambigu, true);
  assert.equal(st(7).statut, 'ignoree');                              // CONSULT : écartée
  assert.equal(st(8).statut, 'erreur');                               // ZZZ : sans service
  assert.deepEqual(a.services.sort(), ['U1', 'U2']);
  const s = IP.saisies(a, {}, { at: '2026-11-07T10:00:00.000Z' });
  assert.equal(s.resume.creees, 4);
  assert.equal(s.evenements.filter((e) => e.type === 'SEJOUR').length, 4);
  const pat = s.evenements.find((e) => e.type === 'PATIENT' && e.data.nom === 'BERNARD DUPONT');
  assert.equal(pat.data.decoupageNom, 'BERNARD DUPONT CLAIRE Née ROUX'); // découpage validé gardé pour la fiche
  assert.ok(s.evenements.every((e) => e.data.origine === 'import-dpi'));
  // Découpage corrigé par l'agent avant l'import
  const s2 = IP.saisies(a, { noms: { 6: { nom: 'BERNARD', prenom: 'dupont claire', nomNaissance: 'ROUX' } } });
  assert.ok(s2.evenements.find((e) => e.type === 'PATIENT' && e.data.nom === 'BERNARD' && e.data.prenom === 'Dupont Claire'));
});

test('Second import : rattachement par séjour, rien de nouveau ; saisie manuelle jamais écrasée ; absents proposés à la sortie', () => {
  const at = (j) => new Date(Date.UTC(2026, 10, j)).toISOString();
  let evts = [], k = 0;
  const premier = IP.saisies(preparer().a, {}, { at: at(5) });
  premier.evenements.forEach((e) => evts.push(Object.assign({ id: 'e' + (++k), by: 'u' }, e)));
  // Correction manuelle de la date de naissance d'ALICE dans Tessera ; patient fictif présent hors de la liste
  const alice = Object.values(P.reduire(evts).fiches).find((f) => f.prenom === 'Alice');
  evts.push({ id: 'm1', at: at(6), by: 'u', type: 'PATIENT', data: { patientId: alice.id, naissance: '1980-04-04' } });
  evts.push({ id: 'm2', at: at(6), by: 'u', type: 'PATIENT', data: { patientId: 'PZ', nom: 'PARTI (fictif)', service: 'U1' } });
  evts.push({ id: 'm3', at: at(6), by: 'u', type: 'SEJOUR', data: { patientId: 'PZ', sejourId: 'SZ', entree: '2026-10-01', service: 'U1' } });
  const fiches = P.fiches(evts).fiches;
  const { a } = preparer(fiches);
  const r3 = a.lignes.find((r) => r.n === 3);
  assert.equal(r3.fiche.id, alice.id);
  assert.equal(r3.statut, 'identique');
  assert.deepEqual(r3.ecarts.map((x) => x.champ), ['naissance']);     // signalé, non écrasé
  assert.equal(a.lignes.find((r) => r.n === 6).decoupage.valide, true);
  assert.deepEqual(a.absents.map((x) => x.fiche.id), ['PZ']);
  const s = IP.saisies(a, {});
  assert.equal(s.evenements.length, 0, 'rien à enregistrer');
  const s2 = IP.saisies(a, { sorties: { PZ: '2026-11-07' } });
  assert.deepEqual(s2.evenements.map((e) => [e.type, e.data.sejourId, e.data.sortie]), [['SEJOUR', 'SZ', '2026-11-07']]);
  // Changement de chambre au troisième import
  const csv3 = IP.lireCSV(CSV.replace('HD412-U', 'HD414-P'));
  const m3 = IP.appliquerModele(csv3, IP.modeleAMemoriser(Object.assign({}, preparer().m)));
  const a3 = IP.analyser(csv3, m3, fiches, {});
  const l3 = a3.lignes.find((r) => r.n === 3);
  assert.equal(l3.statut, 'modifie');
  assert.deepEqual(l3.sejour.changements.map((x) => [x.champ, x.apres]), [['chambre', '414'], ['lit', 'P']]);
});

test('Doublon possible (réadmission sans IPP, nouveau numéro de séjour) : rattaché seulement après confirmation', () => {
  const fiches = { PA: { id: 'PA', nom: 'DURAND', prenom: 'Alice', nomNaissance: 'MARTIN', sexe: 'F', naissance: '1980-04-03', service: 'U1', modes: [], sejours: [{ id: 'S0', iep: '6000', entree: '2026-01-01', sortie: '2026-02-01', service: 'U1' }] } };
  const { a } = preparer(fiches);
  const r = a.lignes.find((x) => x.n === 3);
  assert.equal(r.statut, 'doublon');
  assert.deepEqual(r.candidats.map((x) => x.id), ['PA']);
  assert.equal(IP.saisies(a, {}).resume.attente, 1);
  const s = IP.saisies(a, { doublons: { 3: 'PA' } });
  const sej = s.evenements.find((e) => e.type === 'SEJOUR' && e.data.patientId === 'PA');
  assert.equal(sej.data.iep, '7001');                                 // nouveau séjour sur la fiche existante
  assert.ok(!s.evenements.some((e) => e.type === 'PATIENT' && e.data.patientId === 'PA'), 'fiche identique');
});

// ---------------------------------------------------------------- Sauvegarde du DPI (0.172.0)
const LD = require('../app/js/lecture-dpi.js');
const DD = require('../app/js/demo-dpi.js');
const T = new Date(2026, 11, 24, 8, 0).getTime();                      // extraction fictive : ce jour-là à 6 h
const enMemoire = (l) => ({ noms: l.map((f) => f.nom), lire: async (n) => l.find((f) => f.nom === n).contenu });
async function analyserSauvegarde(l, fiches, decisions) {
  const s = IP.depuisSauvegarde(await LD.lire(enMemoire(l)));
  const m = { entete: 0, colonnes: s.colonnes, unites: { 'PSY FICTIF (294000)': 'U1' }, sexes: {}, lits: {} };
  const a = IP.analyser(s.lignes, m, fiches || {}, { aujourdhui: '2026-12-24', extraction: s.extraction });
  return { s, a, r: IP.saisies(a, decisions, { at: new Date(T).toISOString(), extraction: s.extraction }) };
}
const reduire = (evts) => P.fiches(evts.map((e, i) => Object.assign({ id: 'e' + i, by: 'u' }, e))).fiches;

test('Sauvegarde du DPI : patients et séjours créés, puis rien de nouveau au second import', async () => {
  const l = DD.fichiers({ t: T }), { s, a, r } = await analyserSauvegarde(l);
  assert.equal(new Date(s.extraction).getHours(), 6);
  assert.equal(a.compte.nouveau, 4);
  const kilo = a.lignes.find((x) => x.valeurs.ipp === '900121').valeurs;
  assert.equal(kilo.prenom, 'Jean Charles'); assert.equal(kilo.nomNaissance, 'LIMA (FICTIF)'); assert.equal(kilo.sexe, 'M');
  assert.equal(kilo.chambre + '/' + kilo.lit, '3/P'); assert.equal(kilo.iep, '7900121'); assert.equal(kilo.service, 'U1');
  assert.ok(!JSON.stringify(r.evenements).includes('ARNAUD'), 'médecin de la sauvegarde jamais importé');
  const fiches = reduire(r.evenements), b = await analyserSauvegarde(l, fiches);
  assert.equal(b.a.compte.identique, 4); assert.equal(b.r.evenements.length, 0);
  const c = await analyserSauvegarde(l, {}, { ecartees: { [a.lignes[0].n]: true } });
  assert.equal(c.r.resume.creees, 3);                                  // ligne décochée
});

test('Sauvegarde du DPI : un changement fait dans Tessera après l’extraction est gardé, un plus ancien est mis à jour', async () => {
  const l = DD.fichiers({ t: T });
  const fiche = (le) => reduire([
    { at: new Date(T - 5 * 864e5).toISOString(), type: 'PATIENT', data: { patientId: 'PK', ipp: '900121', nom: 'Kilo (fictif)', prenom: 'Jean Charles', service: 'U1' } },
    { at: new Date(T - 5 * 864e5).toISOString(), type: 'SEJOUR', data: { patientId: 'PK', sejourId: 'SK', entree: '2026-12-23', service: 'U1', chambre: '1', lit: 'P' } },
    { at: new Date(le).toISOString(), type: 'SEJOUR', data: { patientId: 'PK', sejourId: 'SK', chambre: '7', lit: 'P' } }]);
  const apres = await analyserSauvegarde(l, fiche(T)), x = apres.a.lignes.find((r) => r.fiche);
  assert.deepEqual(x.ecarts.map((e) => [e.champ, e.avant, e.apres, e.recent]), [['chambre', '7', '3', true]]);
  assert.ok(!x.changements.some((c) => c.champ === 'nom'), 'seules les majuscules diffèrent');
  const sj = apres.r.evenements.find((e) => e.type === 'SEJOUR' && e.data.patientId === 'PK').data;
  assert.equal(sj.sejourId, 'SK', 'séjour ouvert à la main sans numéro : complété, pas doublé'); assert.equal(sj.iep, '7900121'); assert.equal(sj.chambre, undefined);
  const avant = await analyserSauvegarde(l, fiche(T - 2 * 864e5));
  assert.equal(avant.r.evenements.find((e) => e.type === 'SEJOUR' && e.data.patientId === 'PK').data.chambre, '3');
});

test('Sauvegarde du DPI : absents proposés, sauf ceux entrés dans Tessera après l’extraction', async () => {
  const f = (id, le) => [{ at: new Date(le).toISOString(), type: 'PATIENT', data: { patientId: id, nom: id + ' (fictif)', service: 'U1' } }, { at: new Date(le).toISOString(), type: 'SEJOUR', data: { patientId: id, sejourId: 'S' + id, entree: '2026-12-20', service: 'U1' } }];
  const { a } = await analyserSauvegarde(DD.fichiers({ t: T }), reduire(f('ANCIEN', T - 4 * 864e5).concat(f('RECENT', T))));
  assert.deepEqual(a.absents.map((x) => x.fiche.id), ['ANCIEN']);
});

test('Sauvegarde du DPI : incomplète refusée, urgences écartées, même patient dans deux unités en une seule fiche', async () => {
  const l = DD.fichiers({ t: T });
  await assert.rejects(analyserSauvegarde(l.filter((f) => !/900121\/7900121\/donneesPatient/.test(f.nom))), /Sauvegarde incomplète : 1 dossier.*PSY FICTIF/);
  const u = await LD.lire(enMemoire(l));
  const urg = IP.depuisSauvegarde([Object.assign({}, u[0], { patients: u[0].patients.map((p, i) => i ? p : Object.assign({}, p, { type: 'U' })) })]);
  assert.equal(urg.lignes.length, 4); assert.match(urg.avis[0], /1 passage/);
  const deux = IP.depuisSauvegarde([u[0], Object.assign({}, u[0], { code: '294001', libelle: 'JOUR FICTIF', patients: [Object.assign({}, u[0].patients[0], { iep: '8900101', lit: '' })] })]);
  const a = IP.analyser(deux.lignes, { entete: 0, colonnes: deux.colonnes, unites: { 'PSY FICTIF (294000)': 'U1', 'JOUR FICTIF (294001)': 'U2' } }, {}, {});
  const fiches = Object.values(reduire(IP.saisies(a, {}).evenements));
  assert.equal(fiches.length, 4); assert.equal(fiches.find((f) => f.ipp === '900101').sejours.length, 2);
});

test('Sauvegarde du DPI : dossier du poste, à partir de l’unité ou de la racine, sans entrer dans les autres dossiers', async () => {
  const racine = { kind: 'directory', name: 'r', c: {} };
  const poser = (chemin, contenu) => { let d = racine; const p = chemin.split('/'); p.forEach((n, i) => { if (i === p.length - 1) d.c[n] = { kind: 'file', name: n, getFile: async () => new Blob([contenu]) }; else d = d.c[n] = d.c[n] || { kind: 'directory', name: n, c: {} }; }); };
  const animer = (d) => { d.values = async function* () { yield* Object.values(d.c); }; Object.values(d.c).filter((x) => x.c).forEach(animer); };
  DD.fichiers({ t: T, base: 'uf_294000_FICTIF/' }).forEach((f) => poser(f.nom, f.contenu)); poser('profil/a/b/c/historique', 'x'); poser('notes.txt', 'x'); animer(racine);
  const s = await LD.depuisDossier(racine);
  assert.ok(!s.noms.some((n) => /profil|notes/.test(n)));
  assert.equal((await LD.lire(s))[0].patients.length, 4);
  assert.equal((await LD.lire(await LD.depuisDossier(racine.c['uf_294000_FICTIF'])))[0].sansDossier.length, 0);
});
