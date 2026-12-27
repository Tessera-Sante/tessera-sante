// SPDX-License-Identifier: EUPL-1.2
/*
 * Relecture des fichiers de l'outil sur le serveur, sans passer par les copies gardées par le navigateur (0.176.0,
 * demande du porteur du 27 décembre 2026) : équivalent de Ctrl + F5 pour les boutons « Recharger » et « Réessayer ».
 *
 * Chargé par `rafraichir.html`, page invisible que `SIC.ouverture.rafraichir` ouvre puis retire. Un cadre, et non un
 * script d'arrière-plan : le navigateur garde aussi les scripts dans la mémoire de l'onglet, que seule une page du même
 * onglet peut renouveler. Il ne reçoit aucune consigne : il lit la liste des empreintes du même dossier, redemande chacun de ces fichiers et contrôle son empreinte. Le
 * navigateur remplace alors ses copies périmées. Ni les réglages du poste, ni les données ne sont touchés.
 */
(function (root) {
  'use strict';
  var LISTE = 'EMPREINTES-SHA256.txt', ENSEMBLE = 8;

  function hex(b) { return Array.prototype.map.call(new Uint8Array(b), function (x) { return ('0' + x.toString(16)).slice(-2); }).join('').toUpperCase(); }

  /** Le fichier reçu est-il celui de la liste ? `mode` : no-cache (le serveur confirme la copie) ou reload (tout redemander). */
  async function conforme(f, mode) {
    var r = await root.fetch(f.chemin, { cache: mode });
    if (!r.ok) return false;
    var octets = await r.arrayBuffer();
    // index.html peut être adapté par l'établissement (dossier des données fixé) : son empreinte diffère alors
    return f.chemin === 'index.html' || hex(await root.crypto.subtle.digest('SHA-256', octets)) === f.empreinte;
  }

  async function relire(dire) {
    if (!root.crypto || !root.crypto.subtle) throw new Error('Empreintes impossibles à calculer à cette adresse (HTTPS requis)');
    var rep = await root.fetch(LISTE, { cache: 'no-store' });
    if (!rep.ok) throw new Error('Liste des fichiers illisible');
    var texte = await rep.text(), v = /^# \S+ \S+ (\d+\.\d+\.\d+)/.exec(texte), file = [], ecarts = [], faits = 0, suivant = 0;
    texte.split(/\r?\n/).forEach(function (l) { var m = /^([0-9A-F]{64})\s+app\/(.+)$/.exec(l); if (m) file.push({ empreinte: m[1], chemin: m[2] }); });
    if (!v || !file.length) throw new Error('Liste des fichiers illisible');
    async function suite() {
      while (suivant < file.length) {
        var f = file[suivant++], ok = false;
        try { ok = await conforme(f, 'no-cache') || await conforme(f, 'reload'); } catch (e) { ok = false; }
        if (!ok) ecarts.push(f.chemin);
        dire({ faits: ++faits, total: file.length });
      }
    }
    await Promise.all(Array.from({ length: ENSEMBLE }, suite));
    return { version: v[1], ecarts: ecarts };
  }

  if (typeof module === 'object' && module.exports) { module.exports = relire; return; }
  function dire(x) { root.parent.postMessage(x, root.location.origin); }
  if (root.parent !== root) relire(dire).then(function (r) { dire({ fin: r }); }, function () { dire({ fin: null }); });
})(typeof self !== 'undefined' ? self : this);
