// SPDX-License-Identifier: EUPL-1.2
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../app/js/analyse-dpi/comparaison.js');
const E = require('../app/js/analyse-dpi/exemples.js');

const u = (...l) => l.map((t, i) => ({ t, page: 1, y: i, zone: 'au milieu' }));

test('écarts : édition, nombres, ordre et texte distingués', () => {
  const e = (a, b) => C.ecarts(u(...a), u(...b));
  assert.equal(e(['a', 'b'], ['a', 'b']).etat, 'texte');
  assert.equal(e(['a', 'b'], ['b', 'a']).etat, 'ordre');
  assert.equal(e(['x', 'Imprimé le 24/12/2026 à 06:00', 'Page 1/2'], ['x', 'Imprimé le 25/12/2026 à 07:12', 'Page 1/3']).etat, 'edition');
  assert.equal(e(['Poids 71 kg'], ['Poids 72 kg']).etat, 'nombres');
  const r = e(['Arachide', 'Imprimé le 24/12'], ['Arachide', 'Pollens', 'Imprimé le 25/12']);
  assert.equal(r.etat, 'contenu'); assert.deepEqual(r.plus.map((x) => x.t), ['Pollens']); assert.equal(r.paires.length, 1);
  // Un même texte répété n'est compté qu'autant de fois qu'il a été ajouté
  assert.equal(e(['1 cp'], ['1 cp', '1 cp']).plus.length, 1);
});

test('place d’un document : patient, séjour et sorte, avec ou sans dossier d’unité', () => {
  assert.deepEqual(C.situer('uf_294_FICTIF/LE_GOUARDECnePETIT_4100/900100200/autres/mls.pdf'), { ipp: '4100', nom: 'LE GOUARDECnePETIT', sejour: '900100200', sorte: 'autres', fichier: 'mls.pdf' });
  assert.equal(C.situer('uf_123/accueil.html'), null); assert.equal(C.situer('data_listePatients.js'), null);
});

test('deux sauvegardes fictives : chaque cas reconnu', async () => {
  const [x, y] = E.fichiersDeuxSauvegardes(), a = await C.relever(x), b = await C.relever(y), c = C.comparer(a, b);
  assert.deepEqual([c.communs, c.sortis, c.entres], [6, 1, 1]); assert.equal(c.ajoutes.length + c.disparus.length, 0);
  const etats = (f) => c.paires.filter((p) => p.b.fichier.startsWith(f)).map((p) => p.etat);
  assert.deepEqual(new Set(etats('diagnostics')), new Set(['edition'])); assert.deepEqual(new Set(etats('observations')), new Set(['octets']));
  assert.deepEqual(etats('allergies'), ['contenu', 'contenu', 'contenu', 'contenu', 'edition', 'edition']); assert.deepEqual(etats('Radio'), ['nonlu']);
  assert.ok(b.docs.filter((d) => d.ext === 'pdf' && !d.erreur).every((d) => d.impression === 'oui'));
  assert.equal(b.docs.find((d) => d.fichier.startsWith('Radio')).erreur, 'abîmé ou illisible');
  assert.equal(b.docs.find((d) => d.fichier.startsWith('Courrier')).unites.length, 0);
});

test('bilan : utile, et sans patient, professionnel, médicament, date ni dose', async () => {
  const [x, y] = E.fichiersDeuxSauvegardes(), a = await C.relever(x), c = C.comparer(a, await C.relever(y)), v = new Map([[C.exemples(c)[0], 'juste']]);
  for (const t of [C.bilan(a, null, null, [], '0.0.0'), C.bilan(a, c, v, [['Papier', 'pas essayé']], '0.0.0')]) {
    const n = t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    const interdits = E.NOMS_PAR_PATIENT.concat('loxapine', 'metformine', 'arachide', 'pollens', '2026', '24/12', '06:0', 'courrier', 'radio', ...E.PAR_PATIENT.map((p) => [p.ipp, p.sejour, p.ne]).flat());
    assert.deepEqual(interdits.filter((m) => n.includes(m)), []);
  }
  const t = C.bilan(a, c, v, [['Papier', 'pas essayé']], '0.0.0');
  assert.match(t, /autres\/allergies_et_antecedents\.pdf : 6 documents comparés/); assert.match(t, /seule une ligne d’édition a changé[^\n]*: 6/);
  assert.match(t, /en bas : Imprim|en bas : imprim|en bas : \[texte\] le \[date\]/i); assert.match(t, /Même nom et même date de création, texte changé : [1-9]/);
  assert.match(t, /CONTRÔLE À L’ÉCRAN\n.*comparaison juste : 1/); assert.match(t, /Papier : pas essayé/);
});

test('relevé arrêté, doublons et fichiers illisibles : dits, jamais bloquants', async () => {
  const [x] = E.fichiersDeuxSauvegardes(); let n = 0;
  assert.equal((await C.relever(x, { arret: () => n++ > 3 })).coupe, true);
  const r = await C.relever(x.slice(0, 2).concat(x.slice(0, 2), [{ chemin: 'A_123/99999/autres/z.pdf', taille: 1, date: 0, lire: async () => { throw new Error('x'); } }]));
  assert.equal(r.doubles, 2); assert.equal(r.docs.at(-1).erreur, 'illisible');
});
