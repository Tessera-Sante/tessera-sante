// SPDX-License-Identifier: EUPL-1.2
// Reprise des prescriptions de la sauvegarde du DPI (0.187.0) : ce qui n'est pas compris reste vide, tout écart retient la prise.
const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../app/js/analyse-dpi/prescriptions-lecture.js');
const PDF = require('../app/js/analyse-dpi/pdf-lecture.js');
const RD = require('../app/js/reprise-dpi.js');
const PO = require('../app/js/posologie.js');
const P = require('../app/js/module-prescriptions.js');
const DD = require('../app/js/demo-dpi.js');
const T = new Date('2026-12-29T10:00').getTime();
const ev = [{ quoi: 'Prescription créée', date: '20/12/2026', heure: '09:10', par: '' }, { quoi: 'Prescription signée', date: '20/12/2026', heure: '09:12', par: '' }];
const rx = (titre, texte, x) => { const pos = R.lirePosologie(texte), produit = R.lireProduit(titre); return Object.assign({ titre, texte, posologie: pos, produit, composants: [], mentions: [], evenements: ev, arretPrevu: null, signee: true, etat: 'encours', page: 1, raisons: pos.raisons.concat(produit.raisons), traitement: true }, x); };
const future = (r, x, v) => Object.assign(P.lire(Object.assign({}, x.champs, v)), { origine: 'reprise', signature: null, arret: null, source: PO.lireSource(RD.source(r, x.lu, { date: '2026-12-29T06:00', copie: 'c', iep: '1', fichier: 'f.pdf' })) });

test('Ligne comprise : conforme au DPI, administrable avant la signature ; la modifier la retient', () => {
  const r = rx('OXAZEPAM 10 MG CPR SECABLE', 'Voie orale : 1 cpr, à 8h, 2 cpr, à 20h, du 24/12/2026 20h au 13/01/2027 20h30'), x = RD.proposer(r, T), c = x.champs;
  assert.deepEqual([c.libelle, c.forme, c.voie, c.unite, c.quantites, c.rythme, c.debut, c.fin], ['OXAZEPAM', 'comprimé sécable', 'PO', 'cp', { '08:00': '1', '20:00': '2' }, { type: 'heures', heures: ['08:00', '20:00'] }, '2026-12-29T10:00', '2027-01-13T20:30']);
  assert.equal(P.manque(c, {}), ''); assert.deepEqual(P.ecartsDpi(future(r, x)), []); assert.equal(P.attenteSignature(future(r, x), {}), '');
  for (const v of [{ quantites: { '08:00': '1', '20:00': '1' } }, { fin: '' }, { voie: 'SL' }, { rythme: { type: 'heures', heures: ['08:00', '21:00'] } }]) assert.match(P.attenteSignature(future(r, x, v), {}), /diffère du DPI/, JSON.stringify(v));
});

test('Moments : heures du service, déplaçables dans leur tranche ; ni heure ni moment : le médecin signe d’abord', () => {
  const r = rx('LOXAPINE 25 MG CPR', 'Voie orale : 1 cpr, matin, midi, soir, à partir du 22/12/2026 matin'), x = RD.proposer(r, T);
  assert.deepEqual(x.champs.rythme.heures, ['08:00', '12:00', '18:00']); assert.equal(P.attenteSignature(future(r, x, { rythme: { type: 'heures', heures: ['07:30', '12:00', '19:00'] } }), {}), '');
  const s = rx('METFORMINE 500 MG CPR', 'Voie orale : 1 cpr, par jour, à partir du 20/12/2026'), y = RD.proposer(s, T);
  assert.match(P.manque(y.champs, {}), /heure/); assert.match(P.attenteSignature(future(s, y, { rythme: { type: 'heures', heures: ['08:00'] } }), {}), /ni heure ni moment/);
});

test('Si besoin : intervalle, maximum en prises, indication ; un maximum qui ne se divise pas reste écrit dans la consigne', () => {
  const f = (t) => RD.proposer(rx('PARACETAMOL 500 MG GELULE', t), T).champs;
  const a = f('Voie orale : 2 gelule; intervalle entre 2 prises : 8h (mini), dose max cumulée : 6 gelule / 24h, à partir du 22/12/2026 14h, Si douleur légère');
  assert.deepEqual([a.quantite, a.rythme], ['2', { type: 'besoin', intervalle: 0, minimum: 8, maximum: 3, indication: 'douleur légère' }]);
  const b = f('Voie orale : 2 gelule; intervalle entre 2 prises : 8h (mini), dose max cumulée : 3000 mg / 24h, à partir du 22/12/2026 14h, Si douleur'); assert.equal(b.rythme.maximum, 0); assert.match(b.consigne, /maximale cumulée dans le DPI : 3000 mg sur 24 h/);
});

test('Moment et condition (0.190.0) : proposée à son heure, jamais en retard ; condition changée = écart avec le DPI', () => {
  const PS = require('../app/js/plan-soins.js'), f = (t) => { const r = rx('ALIMEMAZINE 40 MG/ML SOL BUV FL 30 ML', t); return [r, RD.proposer(r, T)]; };
  const [r, x] = f('Voie orale : 20 mg, goûter, à partir du 20/12/2026 goûter, si anxiété'); assert.deepEqual(x.champs.rythme, { type: 'heures', heures: ['16:00'], condition: 'anxiété' }); assert.equal(x.champs.consigne, '');
  assert.equal(P.attenteSignature(future(r, x), {}), '', 'conforme au DPI : administrable'); assert.deepEqual(P.ecartsDpi(future(r, x)), []);
  for (const condition of ['', 'agitation']) assert.deepEqual(P.ecartsDpi(future(r, x, { rythme: { type: 'heures', heures: ['16:00'], condition } })).map((e) => e.quoi), ['Condition']);
  const [r2, y] = f('Voie orale : 20 mg, matin, soir, à partir du 20/12/2026, si refus du traitement per os'); assert.equal(y.champs.rythme.condition, 'refus du traitement per os'); assert.equal(P.attenteSignature(future(r2, y), {}), '');
  const [r3, z] = f('Voie orale : 20 mg, soir, à partir du 20/12/2026, si TA > 160 mmHg'); assert.notEqual(P.attenteSignature(future(r3, z), {}), '');
  const p = Object.assign(future(r, x), { id: 'R1', saisie: 's', patientId: 'P', le: '2026-12-29T09:00:00.000Z', versions: [], etats: [] }), o = PS.options({}, 'U1'), le = (h) => new Date('2026-12-29T' + h).getTime(), etat = (h) => PS.plan(PS.etatInitial(), [p], '2026-12-29T00:00', '2026-12-30T00:00', le(h), o).map((i) => i.statut);
  assert.deepEqual([etat('14:00'), etat('16:00'), etat('23:00')], [['avenir'], ['condition'], ['condition']]); assert.deepEqual(PS.attendues(PS.etatInitial(), [p], le('16:00'), o), [], 'jamais dans une validation groupée');
  assert.equal(PS.sousCondition(PS.etatInitial(), [p], le('16:30'), o).length, 1); assert.equal(PS.sousCondition(PS.etatInitial(), [p], le('20:00'), o).length, 0);
  const v = (d) => PS.controler('ADMINISTRATION', { patientId: 'P', prises: [Object.assign({ id: 'A', rx: 'R1', saisie: 's', prevu: '2026-12-29T16:00', heure: '2026-12-29T16:00', etat: 'nonfait' }, d)] }, { st: PS.etatInitial(), prescriptions: { R1: p }, agent: 'a', maintenant: le('16:10'), o, obligatoires: { motifNonAdm: true }, peut: () => true });
  v({}); v({ etat: 'fait', quantite: String(p.quantite) }); assert.throws(() => v({ etat: '' }), /indiquez si la prise/);
});

test('Deux parties et motif sans « si » (0.191.0) : si besoin ajouté et « insomnie » attendent le médecin', () => {
  const partie = (rang, t, plus) => rx('FICTIF 25 MG CPR', t, Object.assign({ partie: { rang, sur: 2, entier: 'texte entier' } }, plus)), un = partie(1, 'Voie orale : 1 cpr, matin, midi, soir, à partir du 22/12/2026 matin'), deux = partie(2, 'Voie orale : 1 cpr; intervalle entre 2 prises : 6h (mini), dose max cumulée : 3 cpr / 24h, à partir du 22/12/2026 18h54', { raisons: ['parties', 'besoin-ajout'] });
  const x = RD.proposer(un, T), y = RD.proposer(deux, T); assert.equal(P.attenteSignature(future(un, x), {}), ''); assert.notEqual(P.attenteSignature(future(deux, y), {}), ''); assert.deepEqual([y.champs.rythme.minimum, y.champs.rythme.maximum], [6, 3]); assert.ok(y.points.some((z) => /le médecin précise/.test(z)));
  assert.match(RD.source(deux, null, { date: '2026-12-29T06:00' }).texte, /partie 2 sur 2 de : « texte entier »/);
  const i = rx('FICTIF 10 MG CPR', 'Voie orale : 1 cpr, coucher, à partir du 23/12/2026 coucher, insomnie'), z = RD.proposer(i, T); assert.equal(z.champs.rythme.condition, 'insomnie'); assert.notEqual(P.attenteSignature(future(i, z), {}), '', 'probablement si besoin : jamais administrable sans signature');
  const k = rx('FICTIF 10 G SACHET', 'Voie orale : 1 sachet, matin, à partir du 23/12/2026 matin, constipation'); assert.equal(RD.proposer(k, T).champs.rythme.condition, undefined);
});

test('Rythmes comptés depuis le début : prochaine prise déduite de celle du DPI, jamais inventée', () => {
  const f = (t) => RD.proposer(rx('VITAMINE 80.000 UI SOL BUV AMP 2 ML', t), T);
  assert.equal(f('Voie orale : 1 ampoul, toutes les 8h, à partir du 28/12/2026 20h').champs.debut, '2026-12-29T12:00');
  const j = f('Voie orale : 1 ampoul, midi, 1j/3, à partir du 25/12/2026 midi'); assert.deepEqual([j.champs.rythme, j.champs.debut.slice(0, 10)], [{ type: 'jours', heures: ['12:00'], intervalle: 3 }, '2026-12-31']);
  assert.equal(f('Voie orale : 1 ampoul, toutes les 8h, à partir du 28/12/2026').lu, null, 'sans heure de départ, le médecin signe d’abord');
});

test('Phrase mal comprise ou non traduisible : rien n’est rempli à la place de l’agent, le médecin signe d’abord', () => {
  for (const t of ['Voie orale : 2 cpr, matin, en décroissance selon le protocole, à partir du 22/12/2026 matin', 'Voie orale : 1 cpr, lundi, jeudi, à 8h, à partir du 22/12/2026 08h', 'Voie orale : 1 à 2 cpr, soir, à partir du 22/12/2026', 'Voie orale : 1 cpr, nuit, à partir du 22/12/2026']) {
    const r = rx('PREDNISOLONE 20 MG CPR', t), x = RD.proposer(r, T); assert.equal(x.lu, null, t); assert.ok(x.points.length, t);
    assert.match(P.attenteSignature(future(r, x), {}), /pas été compris/, t);
  }
  const m = rx('MELANGE SERINGUE', 'Voie intramusculaire : 1 injection, matin, à partir du 22/12/2026', { composants: ['LOXAPINE 50 MG'], raisons: ['composants'] }), y = RD.proposer(m, T);
  assert.equal(y.lu, null); assert.match(y.champs.consigne, /LOXAPINE 50 MG/); assert.match(RD.source(m, null, {}).texte, /^Composants : LOXAPINE/);
});

test('Lecture : unités abrégées, injection lente, arrêt « à partir du », arrêt prévu, signature après un arrêt', async () => {
  assert.deepEqual(['appl', 'pastil', 'bouff', 'lyor', 'recund', 'stylo'].map(R.unite), ['application', 'pastille', 'bouffée', 'lyophilisat', 'unidose', 'stylo']);
  assert.deepEqual(R.lirePosologie('Voie intramusculaire : 1 ampoul sur 2mn, à 10h, à partir du 23/12/2026').raisons, ['injection-lente']);
  assert.deepEqual(R.lirePosologie('Voie intraveineuse : 1 ampoul sur 30 min, à 10h, à partir du 23/12/2026').raisons, ['perfusion']);
  const E = require('../app/js/analyse-dpi/exemples.js'), etat = async (fin) => { const d = R.lireDocument(await PDF.lire(await E.prescriptionsPdf(E.PAR_PATIENT[0], [['voie', 'Voie orale'], { nom: ['LOXAPINE 25 MG CPR'], corps: ['Voie orale : 1 cpr, matin, à partir du', '16/12/2026 matin'].concat(fin) }]), { pages: 9 })); return d.prescriptions[0]; };
  assert.equal((await etat(['Prescription arrêtée à partir du 23/12/2026 à 8h00 par', 'MEDECIN Fictif'])).etat, 'arretee');
  assert.equal((await etat(['Prescription arrêtée le 23/12/2026 à 08:00 par', 'MEDECIN Fictif', 'Prescription signée le 23/12/2026 à 08:05 par', 'MEDECIN Fictif'])).etat, 'arretee', 'signer un arrêt ne fait pas reprendre');
  const p = await etat(['Prescription arrêtée à partir du 30/12/2026 à 8h00 par', 'MEDECIN Fictif']); assert.equal(p.etat, 'encours'); assert.equal(RD.proposer(p, new Date('2026-12-24T10:00').getTime()).champs.fin, '2026-12-30T08:00');
});

test('Sauvegarde suivante : déjà reprise, changée, terminée, absente ; rien n’est remplacé', () => {
  const a = rx('A 1 MG CPR', '1 cpr, matin, à partir du 20/12/2026'), b = rx('B 1 MG CPR', '1 cpr, soir, à partir du 20/12/2026'), b2 = rx('B 1 MG CPR', '2 cpr, soir, à partir du 20/12/2026'), c = rx('C 1 MG CPR', '1 cpr, soir, à partir du 20/12/2026'), n = rx('N 1 MG CPR', '1 cpr, soir, du 20/12/2026 au 21/12/2026');
  const deja = [a, b, c].map((r, i) => ({ id: i, arret: null, source: PO.lireSource(RD.source(r, null, {})) })), s = RD.situer([a, b2, n, rx('B 1 MG CPR', '1 cpr, midi, à partir du 20/12/2026')], deja, T);
  assert.deepEqual(s.lignes.map((x) => x.etat), ['deja', 'changee', 'finie', 'nouvelle']); assert.deepEqual(s.absentes.map((p) => p.id), [2]);
});

test('Comparaison des traitements entre deux sauvegardes', async () => {
  const t = Date.UTC(2026, 11, 29, 6), lire = async (ancien, q) => RD.resumer(R.lireDocument(await PDF.lire(DD.fichiers({ t: ancien ? t - 864e5 : t, reference: t, ancien }).find((x) => x.nom.includes(q) && /prescriptionsR/.test(x.nom)).contenu, { pages: 9 })));
  const a = RD.comparer(await lire(true, 'ALPHA'), await lire(false, 'ALPHA')); assert.deepEqual([a.changes.length, a.disparus.length, a.ajoutes.length, a.sansSignature], [1, 0, 0, 1], 'un arrêt noté par le DPI n’est pas une disparition');
  const b = RD.comparer(await lire(true, 'BRAVO'), await lire(false, 'BRAVO')); assert.deepEqual([b.changes.length, b.sansSignature], [1, 0]);
  assert.equal(RD.resumer({ complet: false, prescriptions: [] }), null);
});

test('Droit de reprendre : IDE ou médecin, fonction activée', () => {
  assert.equal(P.peutReprendre(['IDE'], {}), true); assert.equal(P.peutReprendre(['AS'], {}), false); assert.equal(P.peutReprendre(['MEDECIN'], {}), true);
});

// ---- Soins, surveillances et examens (0.188.0)
const soin = (titre, texte, x) => { const pos = R.lirePosologie(texte); return Object.assign({ titre, texte, categorie: 'Soins', posologie: pos, produit: null, composants: [], mentions: [], evenements: ev, arretPrevu: null, signee: true, etat: 'encours', page: 1, raisons: pos.raisons, traitement: false }, x); };

test('Soin : fréquence sans heure, heures proposées et modifiables, sans attendre le médecin ; quantité jamais comparée', () => {
  const r = soin('TRANSIT', '1 suivi, 2 fois par jour, à partir du 24/12/2026'), x = RD.proposer(r, T), c = x.champs;
  assert.deepEqual([c.categorie, c.rythme.heures, c.voie, c.quantite], ['soin', ['08:00', '18:00'], undefined, undefined]); assert.match(x.points[0], /ne donne pas d’heure/); assert.equal(P.manque(c, {}), '');
  const deplace = future(r, x, { rythme: { type: 'heures', heures: ['09:00', '20:00'] } }); assert.deepEqual(P.ecartsDpi(deplace), []); assert.equal(P.attenteSignature(deplace, {}), '');
  assert.deepEqual(P.ecartsDpi(future(r, x, { rythme: { type: 'heures', heures: ['08:00', '12:00', '18:00'] } })).map((e) => [e.quoi, e.dpi]), [['Passage à 18:00', 'aucun']]);
  assert.match(RD.proposer(soin('X', '2 soin, matin, à partir du 24/12/2026'), T).champs.consigne, /quantité dans le DPI : 2/i);
});

test('Soin prévu une seule fois : à part s’il est antérieur, à son heure s’il est à venir ; H0, H4 non traduits', () => {
  const a = RD.proposer(soin('ENTRETIEN', '1 soin, à H0, à partir du 26/12/2026 10h'), T), b = RD.proposer(soin('ENTRETIEN', '1 soin, à H0, à partir du 30/12/2026 10h'), T);
  assert.deepEqual([a.ponctuel, a.champs.rythme, b.ponctuel, b.champs.debut], [true, { type: 'une' }, false, '2026-12-30T10:00']);
  const c = RD.proposer(soin('X', '1 soin, à H0, H4, à partir du 30/12/2026 10h'), T); assert.equal(c.lu, null); assert.match(P.manque(c.champs, {}), /heure/);
});

test('Examen : recopié, jamais interprété ; médicament « H0 » inchangé', () => {
  const x = RD.proposer(soin('LITHIEMIE', 'Prélèvement à jeun', { categorie: 'Examens de biologie', posologie: R.lirePosologie(''), raisons: ['examen'] }), T);
  assert.deepEqual([x.champs.categorie, x.champs.precision, x.champs.rythme.type, x.lu, x.ponctuel], ['examen', 'Prélèvement à jeun', 'une', null, true]); assert.equal(P.manque(x.champs, {}), '');
  assert.equal(RD.proposer(rx('LOXAPINE 25 MG CPR', 'Voie orale : 1 cpr, à H0, à partir du 30/12/2026 10h'), T).lu, null);
});

test('Place dans les listes : nom entier seulement ; mesures de la pancarte reconnues', () => {
  const l = { soins: [{ code: 'S1', libelle: 'Aide à la toilette', qui: 'as' }], surveillances: [{ code: 'V1', libelle: 'Température', mesures: ['temp'] }], examens: [] };
  assert.equal(RD.placer(soin('AIDE A LA TOILETTE [Précision]', ''), l).element, 'S1'); assert.equal(RD.placer(soin('AIDE A LA TOILETTE AU LIT', ''), l).element, '');
  const p = RD.placer(soin('PRESSION ARTERIELLE [Systolique / Diastolique]', ''), l); assert.deepEqual([p.liste, p.element, p.libelle, p.mesures], ['surveillances', '', 'Pression artérielle', ['pas', 'pad']]);
  assert.deepEqual(RD.mesures('PRESSION ARTERIELLE DEBOUT'), []);
});

test('Rôle propre : une mesure du DPI suit les droits de la surveillance qui la contient, et garde le texte du DPI', () => {
  const st = P.reduire([{ id: 'l', at: '2026-12-29T08:00:00Z', by: 'a', type: 'PRESCRIPTIONS_LISTE', data: { liste: 'surveillances', service: '*', mode: 'ajouter', elements: [{ code: 'V', libelle: 'Paramètres vitaux', qui: 'as', mesures: ['pas', 'pad', 'fc'] }, { code: 'W', libelle: 'Conscience', qui: 'med', mesures: ['gcs'] }] } }]);
  const r = soin('PRESSION ARTERIELLE', '1 suivi, matin, à partir du 24/12/2026 matin'), x = RD.proposer(r, T), src = RD.source(r, x.lu, { date: '2026-12-29T06:00', copie: 'c', iep: '1', fichier: 'f.pdf' });
  const d = (v) => Object.assign({}, x.champs, { id: 'R1', patientId: 'P', sejour: 'S', service: 'U1', origine: 'propre', liste: 'surveillances', element: '', libelle: 'Pression artérielle', mesures: ['pas', 'pad'], source: src }, v), ctx = { config: {}, compte: { id: 'i', roles: ['IDE'], services: ['U1'] }, etat: st, maintenant: T };
  P.controler('PRESCRIPTION', d(), ctx);
  assert.throws(() => P.controler('PRESCRIPTION', d({ mesures: ['gcs'] }), ctx), /réservée au médecin/); assert.throws(() => P.controler('PRESCRIPTION', d({ mesures: [] }), ctx), /réservée au médecin/); assert.throws(() => P.controler('PRESCRIPTION', d({ source: undefined }), ctx), /réservée au médecin/);
  const p = P.reduire([{ id: 'e', at: '2026-12-29T09:00:00Z', by: 'i', type: 'PRESCRIPTION', data: d() }]).prescriptions.R1; assert.equal(p.source.fichier, 'f.pdf'); assert.equal(P.aSigner(p), false);
});

test('Prises notées dans le DPI (0.190.0) : montrées au plan, jamais validées deux fois, comptées pour l’intervalle', () => {
  const PS = require('../app/js/plan-soins.js'), faits = [{ prevu: '29/12 08:00', valide: '29/12 08:05', qte: '1 cpr', commentaire: '', par: 'Mr CASTORET BASILE' }, { prevu: '29/12 12:00', valide: '29/12 11:50', qte: '1 cpr', commentaire: '', par: '' }, { prevu: '29/12 19:00', valide: '', qte: '', commentaire: '', par: '' }, { prevu: '28/12 19:00', valide: '28/12 19:00', qte: '', commentaire: 'refus', par: '' }, { prevu: '28/12 12:00', valide: '28/12 12:00', doute: true, qte: '', commentaire: '', par: '' }];
  const r = rx('FICTIF 5 MG CPR', 'Voie orale : 1 cpr, matin, midi, soir, à partir du 22/12/2026 matin', { faits }), x = RD.proposer(r, T), p = Object.assign(future(r, x), { id: 'R1', saisie: 's', patientId: 'P', le: '2026-12-29T09:00:00.000Z', versions: [], etats: [] });
  assert.deepEqual(p.source.faits.map((f) => [f.prevu, f.heure, f.etat]), [['2026-12-29T08:00', '2026-12-29T08:05', 'fait'], ['2026-12-29T12:00', '2026-12-29T11:50', 'fait'], ['2026-12-28T19:00', '2026-12-28T19:00', 'nonfait']]);
  const o = PS.options({}, 'U1'), items = PS.plan(PS.etatInitial(), [p], '2026-12-29T00:00', '2026-12-30T00:00', T, o); assert.deepEqual(items.map((y) => [y.place.slice(11), y.statut]), [['08:00', 'dpi'], ['12:00', 'dpi'], ['18:00', 'avenir']], 'midi déjà noté dans le DPI : plus attendu');
  const c = { st: PS.etatInitial(), prescriptions: { R1: p }, agent: 'a', maintenant: new Date('2026-12-29T12:00').getTime(), o, obligatoires: {}, peut: () => true };
  assert.throws(() => PS.controler('ADMINISTRATION', { patientId: 'P', prises: [{ id: 'A', rx: 'R1', saisie: 's', prevu: '2026-12-29T12:00', heure: '2026-12-29T12:00', etat: 'fait', quantite: '1' }] }, c), /déjà notée dans le DPI/);
  const b = Object.assign({}, p, { rythme: { type: 'besoin', minimum: 6, maximum: 0 } }); assert.match(PS.blocage(PS.etatInitial(), b, [b], '2026-12-29T13:00'), /impossible/); assert.equal(PS.blocage(PS.etatInitial(), b, [b], '2026-12-29T18:00'), '');
  assert.deepEqual(RD.faits({ faits: [{ prevu: '31/12 08:00', valide: '31/12 08:00' }] }, '2027-01-01T06:00')[0].prevu, '2026-12-31T08:00', 'année la plus proche de la sauvegarde');
});

test('Agent du DPI (0.190.0) : rattaché s’il n’y en a qu’un à ce nom', () => {
  const l = [{ id: 'a', nom: 'Basile Castoret' }, { id: 'b', nom: 'Zoé Double' }, { id: 'c', nom: 'Double Zoé' }];
  assert.deepEqual(['Mr CASTORET BASILE', 'Mme DOUBLE ZOE', 'CASTORET', 'Mr CASTORET B', ''].map((n) => (RD.agent(n, l) || {}).id), ['a', undefined, undefined, undefined, undefined]);
});

test('Patch de nicotine (0.190.0) : posé à toute heure, le suivant 24 h après la pose ; prescription IDE si la liste l’ouvre', () => {
  const PS = require('../app/js/plan-soins.js'), r = rx('NICOTINE 7 MG/24 H (FICTIF) DISPOSITIF TRANSDERMIQUE', 'Voie transdermique : 1 patch sur 24h en continu, à partir du 11/12/2026 7h', { faits: [{ prevu: '28/12 07:00', valide: '28/12 15:00', qte: '1 patch', commentaire: '', par: '' }] }), x = RD.proposer(r, T);
  assert.deepEqual([x.champs.rythme, x.champs.unite, P.manque(x.champs, {})], [{ type: 'patch', intervalle: 24 }, 'patch', '']); const p = Object.assign(future(r, x), { id: 'N', le: '2026-12-29T09:00:00.000Z', versions: [], etats: [] });
  assert.deepEqual(P.ecartsDpi(p), []); assert.deepEqual(PS.horaires(p, [], '2026-12-29T00:00', '2026-12-31T00:00'), ['2026-12-29T15:00', '2026-12-30T15:00'], 'compté depuis la dernière pose du DPI');
  assert.deepEqual(PS.horaires(p, [{ prevu: '', heure: '2026-12-29T11:00', etat: 'fait', signalements: [{ probleme: 'retire' }] }], '2026-12-29T00:00', '2026-12-31T00:00'), ['2026-12-30T11:00'], 'pose avancée, même retirée plus tôt');
  const liste = [{ code: 'T1', dci: 'Nicotine', dosage: 'pastille 1,5 mg', unite: 'pastille', voies: ['BUC'], ide: true }, { code: 'T2', dci: 'Nicotine', dosage: 'dispositif transdermique 21 mg/24 h', unite: 'patch', voies: ['TD'], ide: true }];
  assert.equal(RD.nicotine(r, x.champs, liste).code, 'T2'); assert.equal(RD.nicotine(r, x.champs, liste.map((e) => Object.assign({}, e, { ide: false }))), null);
  assert.equal(RD.nicotine(rx('FICTIF 5 MG CPR', 'Voie orale : 1 cpr, matin, à partir du 01/12/2026'), { unite: 'cp', voie: 'PO' }, liste), null);
});

test('Deux dosages dans le DPI (0.190.0) : gardés dans le nom ; choisir l’un des deux n’est pas un écart', () => {
  const r = rx('FICTIVOL 80.000 OU 100.000 UI SOL BUV AMP 2 ML', 'Voie orale : 1 ampoul, midi, 1j/28, à partir du 15/12/2026 midi'), x = RD.proposer(r, T);
  assert.equal(x.champs.libelle, 'FICTIVOL 80 000 UI ou 100 000 UI'); const v = (n) => P.ecartsDpi(future(r, x, n ? { dosages: [{ v: n, u: 'UI' }] } : {})).length; assert.deepEqual([v(''), v('100000'), v('50000')], [0, 0, 1]);
});
