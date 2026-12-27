// SPDX-License-Identifier: EUPL-1.2
// Relecture des fichiers de l'outil sur le serveur (« Recharger », « Réessayer ») : npm test
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
globalThis.self = globalThis;
const relire = require('../app/js/rafraichir.js');
const empreinte = (t) => createHash('sha256').update(t).digest('hex').toUpperCase();
const LISTE = '# Tessera Santé 9.9.9 — empreintes SHA-256\n' + [['index.html', 'page'], ['js/a.js', 'neuf a'], ['js/b.js', 'neuf b']].map(([n, t]) => empreinte(t) + '  app/' + n).join('\n') + '\n';

/** Serveur fictif : `repondre(chemin, mode)` rend le texte, ou null (absent). */
async function essai(repondre) {
  const demandes = [], garde = globalThis.fetch;
  globalThis.fetch = async (u, o) => {
    demandes.push(u + ' ' + o.cache);
    const t = u === 'EMPREINTES-SHA256.txt' ? LISTE : repondre(u, o.cache);
    return { ok: t !== null, text: async () => t, arrayBuffer: async () => new TextEncoder().encode(t).buffer };
  };
  const pas = [];
  try { return { r: await relire((x) => pas.push(x)), demandes, pas }; } finally { globalThis.fetch = garde; }
}
const NEUF = { 'index.html': 'page adaptée sur place', 'js/a.js': 'neuf a', 'js/b.js': 'neuf b' };

test('Fichiers à jour : une seule demande chacun, page adaptée acceptée, avancement donné', async () => {
  const { r, demandes, pas } = await essai((c) => NEUF[c]);
  assert.deepEqual(r, { version: '9.9.9', ecarts: [] });
  assert.equal(demandes.length, 4);
  assert.deepEqual(pas.pop(), { faits: 3, total: 3 });
});

test('Copie périmée malgré la vérification : fichier entièrement redemandé', async () => {
  const { r, demandes } = await essai((c, mode) => (c === 'js/a.js' && mode === 'no-cache' ? 'ancien a' : NEUF[c]));
  assert.deepEqual(r.ecarts, []);
  assert.ok(demandes.includes('js/a.js reload'));
});

test('Version pas encore entièrement publiée : fichiers en écart nommés', async () => {
  const { r } = await essai((c) => (c === 'js/a.js' ? 'ancien a' : c === 'js/b.js' ? null : NEUF[c]));
  assert.deepEqual(r.ecarts.sort(), ['js/a.js', 'js/b.js']);
});
