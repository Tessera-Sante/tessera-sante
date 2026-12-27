// SPDX-License-Identifier: EUPL-1.2
/*
 * Dossier en mémoire (0.170.0) : mêmes méthodes qu'un dossier ouvert par le navigateur (File System Access API), sans
 * aucun fichier sur le poste ni sur le partage. Il reçoit les données fictives d'un exercice de formation et disparaît
 * avec lui (session.js, `ouvrirExercice`).
 */
(function (root, fabrique) {
  var f = fabrique();
  if (typeof module === 'object' && module.exports) module.exports = f;
  (root.SIC = root.SIC || {}).dossierMemoire = f;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  function introuvable(nom) { return Object.assign(new Error('Introuvable : ' + nom), { name: 'NotFoundError' }); }
  /** Octets reçus par l'écriture d'un fichier : texte, tableau d'octets ou mémoire brute. */
  function octets(x) {
    if (typeof x === 'string') return new TextEncoder().encode(x);
    if (x instanceof ArrayBuffer) return new Uint8Array(x.slice(0));
    return new Uint8Array(x.buffer.slice(x.byteOffset, x.byteOffset + x.byteLength));
  }
  function Fichier(nom) { this.kind = 'file'; this.name = nom; this._d = new Uint8Array(0); this._t = Date.now(); }
  Fichier.prototype.getFile = async function () {
    var d = this._d;
    return { name: this.name, size: d.length, lastModified: this._t, arrayBuffer: async function () { return d.slice().buffer; }, text: async function () { return new TextDecoder().decode(d); } };
  };
  Fichier.prototype.createWritable = async function () {
    var f = this, parts = [];
    return {
      write: async function (x) { parts.push(octets(x)); },
      close: async function () {
        var n = parts.reduce(function (t, p) { return t + p.length; }, 0), d = new Uint8Array(n), k = 0;
        parts.forEach(function (p) { d.set(p, k); k += p.length; });
        f._d = d; f._t = Date.now();
      },
      abort: async function () { parts = []; }
    };
  };
  Fichier.prototype.isSameEntry = async function (x) { return x === this; };

  function Repertoire(nom) { this.kind = 'directory'; this.name = nom; this._e = new Map(); }
  function obtenir(r, nom, options, Type) {
    var x = r._e.get(nom);
    if (x && !(x instanceof Type)) throw Object.assign(new Error('Type inattendu : ' + nom), { name: 'TypeMismatchError' });
    if (!x) { if (!(options && options.create)) throw introuvable(nom); x = new Type(nom); r._e.set(nom, x); }
    return x;
  }
  Repertoire.prototype.getDirectoryHandle = async function (nom, o) { return obtenir(this, nom, o, Repertoire); };
  Repertoire.prototype.getFileHandle = async function (nom, o) { return obtenir(this, nom, o, Fichier); };
  Repertoire.prototype.removeEntry = async function (nom) { if (!this._e.delete(nom)) throw introuvable(nom); };
  Repertoire.prototype.isSameEntry = async function (x) { return x === this; };
  Repertoire.prototype.queryPermission = Repertoire.prototype.requestPermission = async function () { return 'granted'; };
  Repertoire.prototype.values = async function* () { yield* Array.from(this._e.values()); };
  Repertoire.prototype.keys = async function* () { yield* Array.from(this._e.keys()); };
  Repertoire.prototype.entries = async function* () { yield* Array.from(this._e.entries()); };
  Repertoire.prototype[Symbol.asyncIterator] = Repertoire.prototype.entries;

  return { creer: function (nom) { return new Repertoire(nom || 'memoire'); } };
});
