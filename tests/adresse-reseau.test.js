// SPDX-License-Identifier: EUPL-1.2
// Tessera ouvert par un chemin réseau \\serveur\… : refus expliqué, jamais silencieux (0.176.4) : npm test
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
globalThis.self = globalThis; globalThis.window = globalThis;
globalThis.SIC = { crypto: require('../app/js/crypto.js') };
require('../app/js/store.js');
const D = globalThis.SIC.Dossier;
const lieu = (u) => { const x = new URL(u); return { protocol: x.protocol, host: x.host, pathname: x.pathname }; };

test('Adresse bloquée : chemin réseau seulement, avec le chemin de installer-ce-poste.cmd', () => {
  const b = D.adresseBloquee(lieu('file://serveur/partage/Unit%C3%A9%20A/Tessera/app/index.html'));
  assert.equal(b.installeur, '\\\\serveur\\partage\\Unité A\\Tessera\\installer-ce-poste.cmd');
  assert.match(b.texte, /\\\\serveur\\…/);
  for (const u of ['file:///C:/Tessera/app/index.html', 'file:///T:/app/index.html', 'https://intranet.exemple.fr/tessera/index.html']) assert.equal(D.adresseBloquee(lieu(u)), null, u);
});

test('Choix d’un dossier à une adresse réseau : erreur claire, sans ouvrir le sélecteur', async () => {
  let ouvert = 0; globalThis.showDirectoryPicker = async () => { ouvert++; throw Object.assign(new Error('x'), { name: 'AbortError' }); };
  globalThis.location = lieu('file://serveur/partage/app/index.html');
  await assert.rejects(D.choisirReseau(), (e) => e.name !== 'AbortError' && /installer-ce-poste/.test(e.message));
  await assert.rejects(D.choisirAutre('x'), /installer-ce-poste/);
  assert.equal(ouvert, 0);
  globalThis.location = lieu('file:///C:/Tessera/app/index.html');
  await assert.rejects(D.choisirReseau(), { name: 'AbortError' });
  assert.equal(ouvert, 1);
});

test('Écriture annulée par le navigateur (onabort) : le réglage n’est pas gardé, mais rien ne reste en attente', async () => {
  const t = { error: new Error('Failed to write blobs'), objectStore: () => ({ put: () => setImmediate(() => t.onabort && t.onabort()) }) };
  globalThis.indexedDB = { open: () => { const r = { result: { transaction: () => t } }; setImmediate(() => r.onsuccess()); return r; } };
  const fin = await Promise.race([D.ecrireReglage('dossier', {}).then(() => 'fini'), new Promise((ok) => setTimeout(() => ok('bloqué'), 500))]);
  assert.equal(fin, 'fini');
});
