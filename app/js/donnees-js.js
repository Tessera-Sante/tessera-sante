// SPDX-License-Identifier: EUPL-1.2
/*
 * Fichiers « .js » de données d'une sauvegarde du DPI : affectations « var nom = valeur; » lues comme du texte, jamais
 * exécutées. Commun à la page d'analyse (analyse-dpi/) et à la lecture dans Tessera (lecture-dpi.js). Les clés d'un objet
 * sont précédées d'une espace, pour qu'aucune (« __proto__ »…) n'ait un sens particulier.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else (root.SIC = root.SIC || {}).donneesJs = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  function lireValeur(L) {
    var t = L.t, r, c, q; blancs(L); c = t[L.p];
    if (c === "'" || c === '"') { q = c; r = ''; for (L.p++; L.p < t.length && t[L.p] !== q; L.p++) { if (t[L.p] !== '\\') { r += t[L.p]; continue; } c = t[++L.p]; if (c === 'u' || c === 'x') { var n = c === 'u' ? 4 : 2, h = t.substr(L.p + 1, n); if (/^[0-9a-f]+$/i.test(h)) { r += String.fromCharCode(parseInt(h, 16)); L.p += n; } } else r += { n: '\n', r: '', t: ' ' }[c] !== undefined ? { n: '\n', r: '', t: ' ' }[c] : c; } L.p++; return r; }
    if (c === '[') { r = []; for (L.p++; ;) { blancs(L); if (L.p >= t.length) return r; if (t[L.p] === ']') { L.p++; return r; } if (t[L.p] === ',') { L.p++; continue; } avancer(L, function () { r.push(lireValeur(L)); }); } }
    if (c === '{') { r = {}; for (L.p++; ;) { blancs(L); if (L.p >= t.length) return r; if (t[L.p] === '}') { L.p++; return r; } if (t[L.p] === ',') { L.p++; continue; } avancer(L, function () { var k = /["']/.test(t[L.p]) ? lireValeur(L) : nu(L); blancs(L); if (t[L.p] === ':') { L.p++; r[' ' + k] = lireValeur(L); } }); } }
    r = nu(L); return r === 'null' || r === 'undefined' ? null : r;
  }
  function avancer(L, f) { var p = L.p; if (++L.n > 200) throw new Error('trop imbriqué'); f(); L.n--; if (L.p === p) L.p++; }
  function nu(L) { var m = /^[^\s,;:\[\]{}'"]+/.exec(L.t.slice(L.p, L.p + 200)); if (!m) return ''; L.p += m[0].length; return m[0]; }
  function blancs(L) { for (;;) { while (L.p < L.t.length && /\s/.test(L.t[L.p])) L.p++; if (L.t.substr(L.p, 2) === '//') { L.p = L.t.indexOf('\n', L.p); if (L.p < 0) L.p = L.t.length; } else if (L.t.substr(L.p, 2) === '/*') { L.p = L.t.indexOf('*/', L.p) + 2; if (L.p < 2) L.p = L.t.length; } else return; } }
  /** Variables du fichier : { nom: valeur }, les premières affectations d'abord ; {} si le fichier n'en contient pas. */
  function variables(t) {
    var r = Object.create(null), re = /(?:^|[;\n\r])\s*(?:var\s+|let\s+|const\s+)?([A-Za-z_$][\w$]*)\s*=\s*(?=['"\[{\d\-tfn])/g, m, L = { t: t, p: 0, n: 0 };
    while ((m = re.exec(t))) { L.p = re.lastIndex; L.n = 0; var v = lireValeur(L); if (!(m[1] in r)) r[m[1]] = v; re.lastIndex = Math.max(re.lastIndex, L.p); }
    return r;
  }
  return { lireValeur: lireValeur, variables: variables };
});
