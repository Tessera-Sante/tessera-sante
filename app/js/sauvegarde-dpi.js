// SPDX-License-Identifier: EUPL-1.2
/*
 * Copie chiffrée de la sauvegarde du DPI (0.154.0, décision du porteur du 21 décembre 2026). Le logiciel de l'établissement
 * dépose sa sauvegarde en clair sur un poste ; le gardien de ce poste n'y touche jamais. Il en écrit une copie chiffrée dans
 * `sauvegarde-dpi/<service>/` du dossier des données, reprise par les copies locales, le dossier de secours et les clés.
 * Le gardien n'a que la partie publique d'une paire tirée de la clé du module Secours du DPI : il chiffre, il ne peut pas
 * relire. Tessera ouvre la copie pendant un incident. Une partie publique ne prouve pas l'origine d'un fichier : le poste
 * et l'heure affichés sont ceux que le fichier déclare.
 *
 * Fichier : « TESDPI1\n », longueur de l'en-tête (4 octets, petit-boutiste), en-tête JSON { v, g, eph, service }, puis des
 * blocs { IV (16), longueur (4), AES-256-CBC, HMAC-SHA-256 (32) }. Le bloc 0 donne le nom, la taille et l'empreinte du
 * document. Secret : SHA-256(ECDH P-256 || en-tête) ; clés de chiffrement et de contrôle : HMAC du secret. Le contrôle porte
 * sur le rang du bloc et sur « dernier bloc » : un bloc changé, déplacé ou manquant est refusé. (AES-GCM n'existe pas dans
 * Windows PowerShell 5.1.)
 *
 * Sauvegarde rangée par patient (0.171.0, structure relevée le 27 décembre 2026) : une seule archive ZIP par sauvegarde, nommée
 * « ….lot.tdpi », au lieu d'un fichier par document. Les 8 premiers caractères après la date désignent l'unité du DPI. Toutes
 * les archives des deux derniers jours sont gardées, puis la dernière de chaque jour. Contenu : lecture-dpi.js.
 *
 * Choix pendant un incident (0.177.0, demande du porteur du 28 décembre 2026) : les dernières sauvegardes ont pu être falsifiées sur le
 * serveur du DPI avant d'arriver ici. L'agent en choisit une plus ancienne ; les suivantes sont mises de côté, jamais
 * supprimées. Le contrôle d'une copie prouve qu'elle n'a pas changé depuis sa réception, pas que les données reçues
 * étaient justes. Tant que l'incident dure, `incident.json` (service, sans donnée) suspend le retrait des anciennes copies.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./crypto.js'));
  else (root.SIC = root.SIC || {}).sauvegardeDpi = factory(root.SIC.crypto);
})(typeof self !== 'undefined' ? self : this, function (C) {
  'use strict';
  var DOSSIER = 'sauvegarde-dpi', FONCTION = 'copie-sauvegarde-dpi', CLE = 'secours', MAGIE = 'TESDPI1\n', BLOC = 4194304, GARDE = 7, MEME = 18e5, SUSPENSION = 'incident.json';
  var NOM = /^(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})(\d{2})-[0-9a-f]{32}(\.lot)?\.tdpi$/, ENTIERES = 2;
  var enc = new TextEncoder(), subtle = globalThis.crypto.subtle;
  function abime() { return new Error('Copie illisible : fichier abîmé, incomplet ou modifié. Ouvrez une copie plus ancienne.'); }

  /** Contexte de la paire de clés, pour une génération de la clé du module Secours du DPI. */
  function contexte(g) { return 'sauvegarde-dpi:' + CLE + ':' + g; }
  async function paire(octets, g) { return C.paireDepuisOctets(octets, contexte(g), 'p256'); }
  /** Repère court d'une partie publique, affiché par Tessera et par le gardien : le même des deux côtés. */
  async function repere(publique) { var h = C.hex(new Uint8Array(await subtle.digest('SHA-256', C.deb64(publique)))).toUpperCase(); return h.slice(0, 4) + '-' + h.slice(4, 8) + '-' + h.slice(8, 12); }
  /** Sous-dossier d'un service : son code s'il fait un nom de dossier sûr, sinon son écriture hexadécimale. */
  function rangement(service) { var s = String(service || ''); return /^[A-Za-z0-9_-]{1,40}$/.test(s) && !/^x-/i.test(s) && !/^(con|prn|aux|nul|com\d|lpt\d)$/i.test(s) ? s : 'x-' + C.hex(enc.encode(s)).slice(0, 120); }
  /** Date de la sauvegarde d'origine (ms) d'après le nom du fichier, ou null. */
  function dateNom(nom) { var m = NOM.exec(nom); if (!m) return null; var t = Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6]); return isNaN(t) ? null : t; }
  /** Date (ms) de la copie la plus récente, dates à venir écartées ; 0 sans copie. */
  function derniere(noms, maintenant) { return noms.reduce(function (m, n) { var t = dateNom(n); return t !== null && t <= maintenant + 864e5 ? Math.max(m, t) : m; }, 0); }
  /** Archive d'une sauvegarde entière ? */
  function estLot(nom) { return NOM.test(nom) && /\.lot\.tdpi$/.test(nom); }
  /** Archives en trop : plus vieilles que les deux derniers jours, avec une archive plus récente de la même unité le même jour (UTC). */
  function enTrop(noms, recente) {
    var der = {}; noms = noms.filter(estLot);
    function k(n) { return n.slice(0, 8) + n.slice(16, 24); }
    noms.forEach(function (n) { if (!der[k(n)] || n > der[k(n)]) der[k(n)] = n; });
    return noms.filter(function (n) { return dateNom(n) < recente - ENTIERES * 864e5 && n !== der[k(n)]; });
  }
  /**
   * Copies périmées d'un autre dossier (secours, poste, clé) : absentes ici, et plus vieilles de `jours` que la plus récente
   * d'ici, ou en trop. Sans copie ici, rien n'est périmé : un dossier vidé ne vide pas les autres. Même règle dans
   * miroir-robocopy.ps1.
   */
  function perimees(ici, ailleurs, jours, maintenant) {
    var a = {}, recente = null;
    ici.forEach(function (n) { var t = dateNom(n); a[n] = 1; if (t !== null && t <= maintenant + 864e5 && (recente === null || t > recente)) recente = t; });
    if (recente === null) return [];
    var trop = enTrop(ici.concat(ailleurs), recente);
    return ailleurs.filter(function (n) { var t = dateNom(n); return !a[n] && t !== null && (t < recente - jours * 864e5 || trop.indexOf(n) >= 0); });
  }

  /**
   * Copies rangées par sauvegarde, de la plus récente à la plus ancienne : [{ copie (nom de la plus récente du groupe), t, noms }].
   * Une même sauvegarde peut compter plusieurs unités, ou plusieurs documents isolés : copies datées de moins de 30 minutes
   * avant la plus récente du groupe, jamais deux archives de la même unité.
   */
  function sauvegardes(noms) {
    var r = [];
    noms.filter(function (n) { return dateNom(n) !== null; }).sort(function (a, b) { return dateNom(b) - dateNom(a) || (a < b ? 1 : -1); }).forEach(function (n) {
      var t = dateNom(n), g = r[r.length - 1], u = estLot(n) ? n.slice(16, 24) : '';
      if (!g || g.t - t > MEME || (u && g.unites[u])) r.push(g = { copie: n, t: t, noms: [], unites: {} });
      g.noms.push(n); if (u) g.unites[u] = 1;
    });
    return r.map(function (g) { return { copie: g.copie, t: g.t, noms: g.noms }; });
  }
  /** Copie plus récente que la sauvegarde choisie, donc mise de côté ? Sans choix (''), aucune ne l'est. */
  function miseDeCote(nom, choix) { var t = choix ? dateNom(choix) : null; return t !== null && dateNom(nom) > t; }

  function u32(n) { return new Uint8Array([n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255]); }
  function lireU32(o, i) { return (o[i] | (o[i + 1] << 8) | (o[i + 2] << 16) | (o[i + 3] << 24)) >>> 0; }
  function joindre(l) { var n = 0, r; l.forEach(function (x) { n += x.length; }); r = new Uint8Array(n); n = 0; l.forEach(function (x) { r.set(x, n); n += x.length; }); return r; }
  async function cles(privee, publique, entete) {
    var z = new Uint8Array(await subtle.deriveBits({ name: 'ECDH', public: publique }, privee, 256));
    var s = new Uint8Array(await subtle.digest('SHA-256', joindre([z, entete]))); z.fill(0);
    var k = await subtle.importKey('raw', s, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']); s.fill(0);
    async function tirer(usage) { return new Uint8Array(await subtle.sign('HMAC', k, enc.encode(usage))); }
    var c = await tirer('Tessera sauvegarde DPI chiffrement'), m = await tirer('Tessera sauvegarde DPI controle');
    var r = { aes: await subtle.importKey('raw', c, 'AES-CBC', false, ['encrypt', 'decrypt']), mac: await subtle.importKey('raw', m, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']) };
    c.fill(0); m.fill(0);
    return r;
  }
  function controle(rang, dernier, iv, ct) { return joindre([u32(rang), new Uint8Array([dernier ? 1 : 0]), iv, ct]); }

  /** En-tête d'un fichier : { v, g, eph, service, octets, suite } ; erreur si ce n'est pas une copie de sauvegarde. */
  function lireEntete(o) {
    if (o.length < 12 || new TextDecoder().decode(o.subarray(0, 8)) !== MAGIE) throw abime();
    var n = lireU32(o, 8), h;
    if (n < 2 || n > 4096 || 12 + n > o.length) throw abime();
    try { h = JSON.parse(new TextDecoder().decode(o.subarray(12, 12 + n))); } catch (e) { throw abime(); }
    if (!h || h.v !== 1 || !Number.isInteger(h.g) || h.g < 1 || typeof h.eph !== 'string' || typeof h.service !== 'string') throw abime();
    return { v: 1, g: h.g, eph: h.eph, service: h.service, octets: o.slice(12, 12 + n), suite: 12 + n };
  }
  /**
   * Ouvre une copie avec la partie privée de sa génération. Renvoie { nom, poste, modifie, fait, taille, octets } ;
   * `titre` vrai : le bloc 0 seulement (liste des documents), sans `octets`.
   */
  async function ouvrir(o, privee, titre) {
    var h = lireEntete(o), k, i = h.suite, rang = 0, blocs = [], meta = null, fini = false;
    try { k = await cles(privee, await C.importerPublique(h.eph), h.octets); } catch (e) { throw abime(); }
    while (i < o.length) {
      if (i + 20 > o.length) throw abime();
      var iv = o.subarray(i, i + 16), n = lireU32(o, i + 16);
      if (n < 16 || n > BLOC + 16 || i + 20 + n + 32 > o.length) throw abime();
      var ct = o.subarray(i + 20, i + 20 + n), mac = o.subarray(i + 20 + n, i + 52 + n);
      i += 52 + n; fini = !titre && i === o.length;
      if (!(await subtle.verify('HMAC', k.mac, mac, controle(rang, fini, iv, ct)))) throw abime();
      var clair = new Uint8Array(await subtle.decrypt({ name: 'AES-CBC', iv: iv }, k.aes, ct));
      if (rang) blocs.push(clair);
      else {
        try { meta = JSON.parse(new TextDecoder().decode(clair)); } catch (e) { throw abime(); }
        if (titre) break;
      }
      rang++;
    }
    if (!meta || (!titre && (!fini || rang < 2))) throw abime();
    var r = { nom: String(meta.nom || '').replace(/[\u0000-\u001f]/g, '').slice(0, 260), poste: String(meta.poste || '').slice(0, 60), modifie: String(meta.modifie || ''), fait: String(meta.fait || ''), taille: +meta.taille || 0, service: h.service, fichiers: +meta.fichiers || 0, patients: +meta.patients || 0, absents: +meta.absents || 0 };
    if (titre) return r;
    r.octets = joindre(blocs);
    if (r.octets.length !== r.taille || C.hex(new Uint8Array(await subtle.digest('SHA-256', r.octets))) !== String(meta.sha256).toLowerCase()) throw abime();
    return r;
  }
  /** Même fichier que celui du gardien (démonstration et essais). `meta` : { nom, poste, modifie, fait } ; `lot` : archive. Renvoie { nom, octets }. */
  async function chiffrer(publique, g, service, meta, octets, lot) {
    var p = await subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']), sha = C.hex(new Uint8Array(await subtle.digest('SHA-256', octets)));
    var h = enc.encode(JSON.stringify({ v: 1, g: g, eph: C.b64(new Uint8Array(await subtle.exportKey('raw', p.publicKey))), service: service }));
    var k = await cles(p.privateKey, await C.importerPublique(publique), h), r = [enc.encode(MAGIE), u32(h.length), h], l = [enc.encode(JSON.stringify(Object.assign({}, meta, { taille: octets.length, sha256: sha })))], i = 0;
    do { l.push(octets.subarray(i, i + BLOC)); i += BLOC; } while (i < octets.length);
    for (var n = 0; n < l.length; n++) {
      var iv = C.aleatoire(16), ct = new Uint8Array(await subtle.encrypt({ name: 'AES-CBC', iv: iv }, k.aes, l[n]));
      r.push(iv, u32(ct.length), ct, new Uint8Array(await subtle.sign('HMAC', k.mac, controle(n, n === l.length - 1, iv, ct))));
    }
    return { nom: nomFichier(meta.modifie, C.hex(new Uint8Array(await subtle.digest('SHA-256', enc.encode(String(meta.nom).toLowerCase() + '|' + sha)))).slice(0, 32), lot), octets: joindre(r) };
  }
  function nomFichier(iso, suite, lot) { return new Date(iso).toISOString().slice(0, 19).replace(/[-:]/g, '').replace('T', '-') + '-' + suite + (lot ? '.lot' : '') + '.tdpi'; }

  // ------------------------------------------------------------ Affichage
  /** Ce que Tessera sait montrer sans écrire le document en clair sur le poste ; '' sinon (téléchargement seulement). */
  function affichable(nom) {
    var e = String(nom).split('.').pop().toLowerCase();
    return e === 'pdf' ? 'application/pdf' : /^(png|jpe?g|gif|webp)$/.test(e) ? 'image/' + (e === 'jpg' ? 'jpeg' : e) : /^(txt|csv|xml|json|log)$/.test(e) ? 'text/plain' : '';
  }
  /** Texte d'un document : UTF-8, sinon l'encodage habituel de Windows. */
  function texte(o) { try { return new TextDecoder('utf-8', { fatal: true }).decode(o); } catch (e) { return new TextDecoder('windows-1252').decode(o); } }
  /** Dernière version de chaque document d'abord ; `versions` : les précédentes, de la plus récente à la plus ancienne. */
  function grouper(l) {
    var par = {}, r = [];
    l.slice().sort(function (a, b) { return b.t - a.t; }).forEach(function (x) {
      var k = x.illisible ? '?' + x.fichier : x.nom.toLowerCase();
      if (par[k]) par[k].versions.push(x); else r.push(par[k] = Object.assign({ versions: [] }, x));
    });
    return r;
  }

  return { DOSSIER: DOSSIER, FONCTION: FONCTION, CLE: CLE, NOM: NOM, BLOC: BLOC, GARDE: GARDE, SUSPENSION: SUSPENSION, sauvegardes: sauvegardes, miseDeCote: miseDeCote, contexte: contexte, paire: paire, repere: repere, rangement: rangement, dateNom: dateNom, derniere: derniere, estLot: estLot, enTrop: enTrop, perimees: perimees,
    lireEntete: lireEntete, ouvrir: ouvrir, chiffrer: chiffrer, affichable: affichable, texte: texte, grouper: grouper };
});
