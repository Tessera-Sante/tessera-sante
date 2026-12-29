// SPDX-License-Identifier: EUPL-1.2
// Copie chiffrée de la sauvegarde du DPI (0.154.0) : format, falsifications, périmées, lecture réservée à l'incident. Données fictives
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
globalThis.self = globalThis;
globalThis.SIC = Object.assign(globalThis.SIC || {}, { rules: require('../app/js/rules.js'), crypto: require('../app/js/crypto.js'), validations: require('../app/js/validations.js') });
SIC.noyauJournal = require('../app/js/noyau-journal.js'); SIC.model = require('../app/js/model.js'); SIC.modules = require('../app/js/modules.js');
const D = require('../app/js/sauvegarde-dpi.js'), S = require('../app/js/module-secours.js');
const cle = new Uint8Array(32).fill(9), META = { nom: 'Plan (fictif).pdf', poste: 'POSTE-1', modifie: '2026-12-24T07:00:00Z', fait: '2026-12-24T07:10:00Z' };

test('Une copie se rouvre à l’identique, avec la seule clé de sa génération', async () => {
  const p = await D.paire(cle, 2), autre = await D.paire(cle, 3);
  for (const n of [0, 1, 100, D.BLOC, D.BLOC + 5]) {
    const o = new Uint8Array(n).map((x, i) => i % 251), c = await D.chiffrer(p.publique, 2, 'U1', META, o);
    assert.match(c.nom, D.NOM); assert.match(c.nom, /^20261224-070000-/);
    const r = await D.ouvrir(c.octets, p.privee);
    assert.equal(Buffer.compare(Buffer.from(r.octets), Buffer.from(o)), 0); assert.equal(r.nom, META.nom); assert.equal(r.service, 'U1');
    if (n === 100) { await assert.rejects(D.ouvrir(c.octets, autre.privee), /illisible/); assert.ok(!Buffer.from(c.octets).includes('Plan (fictif)'), 'nom du document chiffré'); }
  }
});

test('Copie abîmée, coupée, prolongée ou recomposée : refusée', async () => {
  const p = await D.paire(cle, 1), o = new Uint8Array(D.BLOC + 40).fill(4), c = (await D.chiffrer(p.publique, 1, 'U1', META, o)).octets, h = D.lireEntete(c);
  const lire = (x, titre) => D.ouvrir(x, p.privee, titre), refuse = (x) => assert.rejects(lire(x), /illisible/);
  for (const i of [20, h.suite + 3, h.suite + 30, c.length - 1, c.length - 60]) { const x = c.slice(); x[i] ^= 1; await refuse(x); }
  await refuse(c.slice(0, c.length - 1)); await refuse(Buffer.concat([c, Buffer.from([0])])); await refuse(new Uint8Array(3));
  // Dernier bloc retiré : le bloc précédent n'est pas marqué comme dernier
  await refuse(c.slice(0, c.length - (16 + 4 + 48 + 32)));
  // Service changé dans l'en-tête : la clé n'est plus la même
  const x = Buffer.from(c); x.write('U2', x.indexOf('"U1"') + 1); await refuse(new Uint8Array(x));
  assert.equal((await lire(c.slice(0, 16384), true)).nom, META.nom, 'titre lu sur le début du fichier');
});

test('Copies périmées : jamais retirées quand le dossier principal est vide, ni dans le délai de garde', () => {
  const n = (j, k) => '202612' + j + '-070000-' + String(k).repeat(32) + '.tdpi', t = Date.UTC(2026, 11, 24, 12);
  assert.deepEqual(D.perimees([], [n('01', 'a')], 7, t), []);
  assert.deepEqual(D.perimees([n('24', 'a')], [n('24', 'a'), n('18', 'b'), n('16', 'c'), 'autre.txt'], 7, t), [n('16', 'c')]);
  assert.deepEqual(D.perimees([n('24', 'a'), n('10', 'd')], [n('10', 'd')], 7, t), [], 'encore présente ici : gardée');
  assert.deepEqual(D.perimees(['20990101-000000-' + 'f'.repeat(32) + '.tdpi'], [n('16', 'c')], 7, t), [], 'date à venir : ignorée');
  assert.equal(D.dateNom('../coffre.json'), null);
  assert.equal(D.rangement('U1'), 'U1'); assert.match(D.rangement('Unité 1/..'), /^x-[0-9a-f]+$/); assert.match(D.rangement('CON'), /^x-/);
});

test('Lecture : rôle autorisé, mode secours activé dans le service, fonction activée', () => {
  const E = { etat: 'accord', date: '2026-12-22', auteur: 'Direction (fictif)', dpoInforme: '2026-12-21' };
  const cfg = { validations: { etats: { 'secours-dpi': E, 'copie-sauvegarde-dpi': E } }, services: [{ code: 'U1', libelle: 'U1' }, { code: 'U2', libelle: 'U2' }] };
  const act = [{ v: 1, id: 'e1', at: '2026-12-24T08:00:00.000Z', by: 'ide', type: 'SECOURS_ACTIVATION', data: { id: 'I1', service: 'U1', motif: 'Panne du DPI', debut: '2026-12-24T08:00' } }];
  const essai = (evts, roles, d, c) => S.controler('SECOURS_SAUVEGARDE', Object.assign({ service: 'U1', copie: '20261224-070000-' + 'a'.repeat(32) + '.tdpi', forme: 'lu' }, d), { compte: { id: 'x', roles, services: ['U1', 'U2'] }, etat: S.reduire(evts), config: c || cfg });
  essai(act, ['IDE']); essai(act, ['MEDECIN']); essai(act, ['CADRE']);
  assert.throws(() => essai([], ['IDE']), /mode secours est activé/);
  assert.throws(() => essai(act, ['IDE'], { service: 'U2' }), /mode secours est activé/);
  assert.throws(() => essai(act, ['AS']), /rôle autorisé/);
  // Ouverture aux aides-soignants par l'établissement (« Rôles et accès », demande du porteur du 24 décembre 2026)
  const avecAS = Object.assign({}, cfg, { roles: { AS: { accesModules: { secours: ['secours.consulter', 'secours.sauvegarde'] } } } });
  essai(act, ['AS'], {}, avecAS);
  assert.throws(() => essai([], ['AS'], {}, avecAS), /mode secours est activé/);
  assert.throws(() => essai(act, ['IDE'], { copie: '../coffre.json' }), /inconnue/);
  assert.throws(() => essai(act, ['IDE'], {}, Object.assign({}, cfg, { validations: { etats: { 'secours-dpi': E } } })), /désactivée/);
  essai([], ['IDE'], {}, Object.assign({}, cfg, { secours: { sauvegarde: 'toujours' } }));
});

const K = require('../app/js/comparaison-documents.js');
const L = require('../app/js/lecture-dpi.js'), DD = require('../app/js/demo-dpi.js'), JS = require('../app/js/donnees-js.js');
const zip = require('../app/js/documents-export.js').zip;

test('Sauvegarde entière : tout sur deux jours, puis la dernière de chaque jour et de chaque unité', () => {
  const n = (j, h, u) => '202612' + j + '-' + h + '0000-' + (u || 'a').repeat(8) + h.repeat(12) + '.lot.tdpi', t = Date.UTC(2026, 11, 24, 20), ici = [n('24', '18')];
  assert.match(n('24', '18'), D.NOM); assert.ok(D.estLot(n('24', '18'))); assert.ok(!D.estLot('20261224-180000-' + 'a'.repeat(32) + '.tdpi'));
  const la = [n('24', '06'), n('23', '06'), n('23', '12'), n('20', '06'), n('20', '18'), n('20', '06', 'b'), n('16', '18')];
  assert.deepEqual(D.perimees(ici, la, 7, t), [n('20', '06'), n('16', '18')]);
  assert.deepEqual(D.perimees([], la, 7, t), [], 'dossier vidé : rien n’est retiré ailleurs');
  const d = (h) => '20261220-' + h + '0000-' + h.repeat(16) + '.tdpi';
  assert.deepEqual(D.perimees(ici, [d('06'), d('18')], 7, t), [], 'documents isolés : règle inchangée');
  assert.equal(D.derniere(la, t), Date.UTC(2026, 11, 24, 6)); assert.equal(D.derniere([], t), 0);
});

test('Lecture d’une sauvegarde entière : unité, patients, documents, dossiers manquants', async () => {
  const f = DD.fichiers({ t: Date.UTC(2026, 11, 24, 5) }), p = await D.paire(cle, 1);
  const c = await D.chiffrer(p.publique, 1, 'U1', Object.assign({ patients: 4, fichiers: f.length }, META), zip(f), true), o = await D.ouvrir(c.octets, p.privee);
  assert.ok(D.estLot(c.nom)); assert.equal(o.patients, 4);
  const s = L.depuisArchive(o.octets), u = await L.lire(s);
  assert.equal(u.length, 1); assert.equal(u[0].libelle, 'PSY FICTIF'); assert.equal(u[0].patients.length, 4); assert.deepEqual(u[0].sansDossier, []); assert.equal(u[0].absents, 0);
  const k = u[0].patients[3]; assert.equal(k.nom, 'KILO (fictif)'); assert.equal(k.prenom, 'Jean Charles'); assert.equal(k.nomNaissance, 'LIMA (fictif)'); assert.equal(k.iep, '7900121'); assert.equal(k.lit, 'HD3-P'); assert.ok(k.present); assert.ok(!u[0].patients[2].present);
  assert.equal(k.documents.length, 3); assert.equal(k.documents.filter((x) => x.numerise).length, 1);
  assert.match(Buffer.from(await s.lire(k.documents[0].fichier)).toString('latin1'), /^%PDF/);
  // Dossier d'un patient absent, document absent : comptés ; plusieurs unités dans un même dossier
  const moins = f.filter((x) => !/900102/.test(x.nom) && !/900121.*Courrier/.test(x.nom)), src = (l) => ({ noms: l.map((x) => x.nom), lire: async (n) => l.find((x) => x.nom === n).contenu });
  const m = await L.lire(src(moins)); assert.equal(m[0].sansDossier.length, 1); assert.ok(m[0].absents >= 1);
  const deux = await L.lire(src(DD.fichiers({ base: 'uf_1/' }).concat(DD.fichiers({ base: 'uf_2/' })))); assert.equal(deux.length, 2); assert.ok(deux[1].patients[0].fiche.startsWith('uf_2/'));
  await assert.rejects(L.lire(src([])), /Aucune liste/);
  await assert.rejects(L.lire(src([{ nom: 'data_listePatients.js', contenu: Buffer.from("var myData=[['0','a']];") }])), /nombre de colonnes/);
});

test('Données lues sans être exécutées ; chemin hors de la sauvegarde refusé', async () => {
  globalThis.execute = 0;
  const v = JS.variables("var a='l\\'eau \\u00e9';\nvar b=[1,['x',null],{c:true}];\nglobalThis.execute=1;var d=(function(){globalThis.execute=2})();");
  assert.equal(v.a, "l'eau é"); assert.equal(v.b[1][0], 'x'); assert.equal(globalThis.execute, 0);
  const f = DD.fichiers(), i = f.findIndex((x) => x.nom === 'data_listePatients.js'), t = Buffer.from(f[i].contenu).toString().replace(/autres\/allergies_et_antecedents\.pdf/, '../../secret.pdf');
  f[i] = { nom: f[i].nom, contenu: Buffer.from(t) }; f.push({ nom: 'secret.pdf', contenu: Buffer.from('x') });
  const u = await L.lire({ noms: f.map((x) => x.nom), lire: async (n) => f.find((x) => x.nom === n).contenu });
  assert.equal(u[0].patients[0].documents[0].fichier, '');
});

test('Sauvegardes regroupées et mises de côté selon la copie choisie', () => {
  const n = (h, u, lot) => '20261224-' + h + '-' + u.repeat(8) + 'c'.repeat(24) + (lot === false ? '' : '.lot') + '.tdpi';
  const l = [n('060000', 'a'), n('061000', 'b'), n('062000', 'a'), n('120000', 'a'), n('115000', 'b'), n('030000', 'd', false), n('031000', 'e', false), 'garde.json'], g = D.sauvegardes(l);
  assert.deepEqual(g.map((x) => x.noms.length), [2, 2, 1, 2], 'deux unités ensemble, jamais deux archives de la même unité');
  assert.equal(g[0].copie, n('120000', 'a')); assert.ok(g.every((x, i) => !i || x.t < g[i - 1].t));
  assert.ok(D.miseDeCote(n('120000', 'a'), g[1].copie)); assert.ok(!D.miseDeCote(g[1].copie, g[1].copie)); assert.ok(!D.miseDeCote(n('120000', 'a'), ''));
});

test('Écarts entre deux sauvegardes : patients, identité, lit, documents', async () => {
  const t = Date.UTC(2026, 11, 24, 5), src = (l) => ({ noms: l.map((x) => x.nom), lire: async (n) => l.find((x) => x.nom === n).contenu });
  const p = DD.patients(t), q = DD.patients(t).filter((x) => x.id !== 'P01'); q[0].lit = 'HD1-P'; q[1].naissance = '2001-01-01'; q.push(Object.assign({}, p[0], { id: 'Z', ipp: '900199', nom: 'ZULU (fictif)' }));
  const a = await L.lire(src(DD.fichiers({ t, patients: p }))), b = await L.lire(src(DD.fichiers({ t, patients: q }).filter((x) => !/900121.*Courrier/.test(x.nom)))), e = L.ecarts(a, b);
  assert.deepEqual([e.avant, e.apres], [4, 4]); assert.deepEqual(e.partis.map((x) => x.ipp), ['900101']); assert.deepEqual(e.arrives.map((x) => x.ipp), ['900199']);
  assert.deepEqual(e.lits.map((x) => [x.avant, x.apres]), [['HD16-F', 'HD1-P']]); assert.deepEqual(e.identites.map((x) => x.champs), [[{ libelle: 'date de naissance', avant: '19/09/2010', apres: '01/01/2001' }]]);
  assert.equal(e.documents.length, 1); assert.deepEqual([e.documents[0].avant, e.documents[0].apres, e.documents[0].disparus.length], [3, 2, 1]);
  assert.equal(e.communs, a[0].patients.filter((x) => x.ipp !== '900101').reduce((n, x) => n + x.documents.filter((d) => d.fichier).length, 0));
  const rien = L.ecarts(a, a); assert.ok(['partis', 'arrives', 'identites', 'lits', 'documents'].every((k) => !rien[k].length));
});

test('Tableau des changements : entrées, sorties, retour, sauvegarde incomplète jamais comparée, unité non lue', async () => {
  const t = Date.UTC(2026, 11, 24, 5), src = (l) => ({ noms: l.map((x) => x.nom), lire: async (n) => l.find((x) => x.nom === n).contenu });
  const lire = (p, f) => L.lire(src(DD.fichiers({ t, patients: p }).filter(f || (() => true)))), P = DD.patients(t), sauf = (...i) => P.filter((x) => !i.includes(x.id));
  const mod = sauf('K').map((x) => (x.id === 'P02' ? Object.assign({}, x, { lit: 'HD1-P', naissance: '1950-01-01' }) : x));
  const j1 = await lire(sauf('K')), j2 = await lire(P, (x) => !/900101.*donneesPatient/.test(x.nom)), j3 = await lire(sauf('P01', 'K')), j4 = await lire(P), j5 = await lire(mod);
  const r = L.tableau([j1, j2, j3, j4, j5].map((unites) => ({ unites })), { identites: 1, absents: 30, nouveaux: 0, documents: 0 }), et = (ipp) => r.lignes.find((x) => x.patient.ipp === ipp).cellules.map((x) => x.etat);
  assert.deepEqual(et('900101'), ['present', 'inconnu', 'sortie', 'retour', 'meme']); assert.deepEqual(et('900121'), ['absent', 'inconnu', 'absent', 'entree', 'sortie']);
  assert.deepEqual(et('900102'), ['present', 'inconnu', 'meme', 'meme', 'change']); assert.deepEqual(et('900105'), ['present', 'inconnu', 'meme', 'meme', 'meme']);
  assert.deepEqual(r.colonnes.map((c) => [c.patients, c.entrees, c.sorties, c.modifies, c.incomplete]), [[3, 0, 0, 0, false], [4, 0, 0, 0, true], [2, 0, 1, 0, false], [4, 2, 0, 0, false], [3, 0, 1, 1, false]]);
  assert.deepEqual(r.colonnes.map((c) => c.alertes.map((a) => a.cle)), [[], [], ['absents'], [], ['identites']]); assert.equal(r.lignes.find((x) => x.patient.ipp === '900105').change, false);
  // Une autre unité seule dans la sauvegarde suivante : personne n'est dit parti
  const autre = JSON.parse(JSON.stringify(j1)); autre[0].code = '999'; autre[0].patients = [];
  assert.deepEqual(L.tableau([{ unites: j1 }, { unites: autre }, { unites: j1 }], {}).lignes.map((x) => x.cellules.map((y) => y.etat).join()), Array(3).fill('present,inconnu,meme'));
});

test('Contenu des documents : identique, édition seule, texte, fichier remplacé, prescriptions lues à part', async () => {
  const t = Date.UTC(2026, 11, 24, 5), src = (l) => ({ noms: l.map((x) => x.nom), lire: async (n) => { lus.push(n); return l.find((x) => x.nom === n).contenu; } }), connus = new Map(); let lus = [];
  const lire = async (textes, f) => { const s = src(DD.fichiers({ t, patients: DD.patients(t).map((p) => Object.assign({}, p, { textes: textes[p.id] })) }).map(f || ((x) => x))); return K.relever(s, await L.lire(s), connus); };
  const al = 'allergies_et_antecedents.pdf', j1 = await lire({ P01: { [al]: ['Imprimé le 23/12/2026 à 06:00', 'Pollen'] }, P02: { [al]: ['Arachide'] } });
  assert.ok(!lus.some((n) => /feuilleAdministration/.test(n)), 'feuille d’administration jamais lue ici');
  const j2 = await lire({ P01: { [al]: ['Imprimé le 24/12/2026 à 06:00', 'Pollen'], 'prescriptionsRealisation.pdf': ['autre'] }, P02: { [al]: ['Arachide', 'Penicilline'] }, P05: { 'Courrier_entree.pdf': ['autre'] }, K: { [al]: ['x'] } }, (x) => (/900121.*allergies/.test(x.nom) ? Object.assign({}, x, { contenu: new Uint8Array([1, 2]) }) : x));
  const r = L.tableau([{ unites: j1 }, { unites: j1 }, { unites: j2 }], {}, K.comparer), c = (ipp, n) => r.lignes.find((x) => x.patient.ipp === ipp).cellules[n];
  assert.equal(c('900102', 1).etat, 'meme'); assert.equal(c('900101', 2).etat, 'meme', 'date d’impression et prescriptions refaites : pas un changement');
  const b = c('900102', 2); assert.equal(b.depuis, 1); assert.deepEqual(b.c.contenus.map((x) => [x.libelle, x.etat, x.plus.map((u) => u.t), x.moins.length]), [['Allergies et antécédents', 'contenu', ['Penicilline'], 0]]);
  assert.deepEqual(c('900105', 2).c.contenus.map((x) => x.etat), ['remplace']); assert.deepEqual(c('900121', 2).c.contenus.map((x) => x.etat), ['illisible']);
  // Sans relevé du contenu : rien n'est dit changé
  assert.equal(L.tableau([{ unites: j1 }, { unites: j2 }], {}).lignes.some((x) => x.change), false);
});

test('Choix de la sauvegarde : pendant l’incident, rôle autorisé, le dernier l’emporte, import signalé', () => {
  const E = { etat: 'accord', date: '2026-12-22', auteur: 'Direction (fictif)', dpoInforme: '2026-12-21' }, cfg = { validations: { etats: { 'secours-dpi': E, 'copie-sauvegarde-dpi': E } }, services: [{ code: 'U1', libelle: 'U1' }] };
  const c = (j) => '202612' + j + '-070000-' + 'a'.repeat(32) + '.lot.tdpi', ev = (id, h, type, data) => ({ v: 1, id, at: '2026-12-24T' + h + ':00.000Z', by: 'ide', type, data: Object.assign({ service: 'U1', incident: 'I1', saisie: 'e1' }, data) });
  const act = ev('e1', '08:00', 'SECOURS_ACTIVATION', { id: 'I1', motif: 'Panne du DPI', debut: '2026-12-24T08:00' }), ch = ev('e2', '08:05', 'SECOURS_CHOIX', { copie: c('22'), motif: 'fictif' }), fin = ev('e4', '09:00', 'SECOURS_ARRET', { heure: '2026-12-24T09:00' });
  const essai = (evts, roles, d, conf) => S.controler('SECOURS_CHOIX', Object.assign({ service: 'U1', incident: 'I1', saisie: 'e1', copie: c('22') }, d), { compte: { id: 'x', roles, services: ['U1'] }, etat: S.reduire(evts), config: conf || cfg });
  essai([act], ['IDE']); essai([act], ['CADRE']); essai([act], ['ADMIN']); essai([act, ch], ['IDE'], { copie: '' }); essai([act, ch], ['IDE'], { copie: c('23') });
  assert.throws(() => essai([act], ['MEDECIN']), /rôle/); assert.throws(() => essai([act], ['AS']), /rôle/);
  essai([act], ['MEDECIN'], {}, Object.assign({}, cfg, { roles: { MEDECIN: { accesModules: { secours: ['secours.choisir'] } } } }));
  assert.throws(() => essai([], ['IDE']), /introuvable/); assert.throws(() => essai([act, fin], ['IDE']), /arrêté/); assert.throws(() => essai([act, ch], ['IDE']), /déjà/);
  assert.throws(() => essai([act], ['IDE'], { copie: '' }), /déjà/); assert.throws(() => essai([act], ['IDE'], { copie: '../coffre.json' }), /inconnue/);
  assert.throws(() => essai([act], ['IDE'], {}, Object.assign({}, cfg, { validations: { etats: { 'secours-dpi': E } } })), /désactivée/);
  let st = S.reduire([act, ch, ev('e3', '08:10', 'SECOURS_SAUVEGARDE', { copie: c('24'), forme: 'import' })]); assert.equal(S.enCours(st, 'U1').copie.copie, c('22')); assert.equal(st.importsDpi[0].copie, c('24'));
  st = S.reduire([act, ch, ev('e3', '08:10', 'SECOURS_CHOIX', { copie: '' })]); assert.equal(S.enCours(st, 'U1').copie, null); assert.equal(S.enCours(st, 'U1').choix.length, 2);
});

class Fichier {
  constructor(name) { this.name = name; this.kind = 'file'; this.data = new Uint8Array(); }
  async getFile() { const d = this.data; return { size: d.length, lastModified: 0, arrayBuffer: async () => d.slice().buffer }; }
  async createWritable() { let t; return { write: async (o) => { t = new Uint8Array(o); }, close: async () => { this.data = t; } }; }
}
class Repertoire {
  constructor(name) { this.name = name; this.kind = 'directory'; this.e = new Map(); }
  async getDirectoryHandle(n, o) { return this.obtenir(n, o, Repertoire); }
  async getFileHandle(n, o) { return this.obtenir(n, o, Fichier); }
  obtenir(n, o, Type) { if (!this.e.has(n)) { if (!(o && o.create)) throw Object.assign(new Error('introuvable'), { name: 'NotFoundError' }); this.e.set(n, new Type(n)); } return this.e.get(n); }
  async *values() { for (const v of [...this.e.values()]) yield v; }
  async removeEntry(n) { if (!this.e.delete(n)) throw Object.assign(new Error('introuvable'), { name: 'NotFoundError' }); }
}

test('Incident en cours : anciennes copies gardées dans les autres dossiers, puis retirées', async () => {
  SIC.sauvegardeDpi = D; require('../app/js/store.js');
  const ici = new SIC.Dossier(new Repertoire('ici'), 'reseau'), la = new SIC.Dossier(new Repertoire('la'), 'reseau'), o = new Uint8Array([1]);
  const n = (j) => new Date(Date.now() - j * 864e5).toISOString().slice(0, 19).replace(/[-:]/g, '').replace('T', '-') + '-' + 'a'.repeat(32) + '.tdpi';
  const recente = n(0), vieille = n(12); await ici.ecrireSauvegardeDpi('U1', recente, o); await la.ecrireSauvegardeDpi('U1', vieille, o);
  assert.equal(await ici.suspensionSauvegardeDpi('U1'), ''); assert.equal(await ici.suspensionSauvegardeDpi('U2'), '');
  await ici.suspendreSauvegardeDpi('U1', 'I1'); assert.equal(await ici.suspensionSauvegardeDpi('U1'), 'I1'); assert.deepEqual(await ici.nomsSauvegardeDpi('U1'), [recente], 'repère jamais pris pour une copie');
  await ici.porterSauvegardesDpi(la, null); assert.deepEqual((await la.nomsSauvegardeDpi('U1')).sort(), [vieille, recente].sort());
  await ici.suspendreSauvegardeDpi('U1', ''); await ici.suspendreSauvegardeDpi('U1', ''); await ici.porterSauvegardesDpi(la, null);
  assert.deepEqual(await la.nomsSauvegardeDpi('U1'), [recente]);
});

test('Changements trop importants entre deux sauvegardes : seuils, sans rien conclure d’autre', () => {
  const n = (k) => Array.from({ length: k }, () => ({})), S = require('../app/js/module-secours.js'), d = S.options({}).ecarts;
  const e = (x) => Object.assign({ avant: 20, apres: 20, partis: [], arrives: [], identites: [], lits: [], documents: [], communs: 100 }, x), cles = (x, s) => L.alertes(e(x), s || d).map((y) => y.cle);
  assert.deepEqual(cles({}), []); assert.deepEqual(cles({ partis: n(5), arrives: n(5), lits: n(20) }), [], '25 % : sous le seuil ; les lits ne comptent pas');
  assert.deepEqual(L.alertes(e({ partis: n(6) }), d), [{ cle: 'absents', n: 6, sur: 20, part: 30, seuil: 30 }]);
  assert.deepEqual(cles({ arrives: n(6) }), ['nouveaux']); assert.deepEqual(cles({ identites: n(1) }), ['identites']); assert.deepEqual(cles({ identites: n(1) }, Object.assign({}, d, { identites: 2 })), []);
  assert.deepEqual(cles({ documents: [{ avant: 40, apres: 5 }, { avant: 5, apres: 10 }] }), ['documentsMoins'], 'un gain chez l’un ne cache pas une perte chez l’autre');
  assert.deepEqual(cles({ documents: [{ avant: 5, apres: 40 }] }), ['documentsPlus']);
  assert.deepEqual(cles({ documents: [{ avant: 9, apres: 9, disparus: ['Feuille de la semaine'] }] }), [], 'document remplacé par un autre : même nombre');
  assert.deepEqual(cles({ avant: 20, apres: 0, partis: n(20) }), ['absents']); assert.deepEqual(cles({ avant: 0, apres: 3, arrives: n(3), communs: 0 }), ['nouveaux']);
  assert.deepEqual(cles({ partis: n(20), arrives: n(20), identites: n(9), documents: [{ avant: 90, apres: 0 }] }, { absents: 0, nouveaux: 0, identites: 0, documents: 0 }), []);
  assert.deepEqual(d, { absents: 30, nouveaux: 30, identites: 1, documents: 30, traitements: 30, signatures: 1 });
  assert.deepEqual(S.options({ secours: { ecarts: { absents: 101, nouveaux: 0, identites: 1.5, documents: '40' } } }).ecarts, { absents: 30, nouveaux: 0, identites: 1, documents: 30, traitements: 30, signatures: 1 });
  const tr = (c, m, s) => ({ traitements: { changes: c, disparus: m, total: 10, sansSignature: s } });
  assert.deepEqual(cles(tr(2, 1, 0)), ['traitements'], '30 % des traitements'); assert.deepEqual(cles(tr(1, 1, 1)), ['signatures']);
});
