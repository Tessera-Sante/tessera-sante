// SPDX-License-Identifier: EUPL-1.2
/*
 * Textes « réservés au pôle » sous leur propre clé (0.173.0, décision du porteur du 27 décembre 2026). Commun aux modules
 * Transmissions et Observations.
 *
 * Une saisie dont un texte est réservé est écrite en deux parties : la saisie du module, sans ce texte, qui porte
 * `reserve` { piece, champs }, et une saisie « <TYPE>_RESERVE » avec le texte, rangée dans le journal de la clé du pôle
 * (`<préfixe><pôle>` ; service sans pôle : `<préfixe>sv-<service>`). Le texte est écrit en premier : une coupure ne laisse
 * jamais une mention sans texte. Sans la clé, chaque écran ne reçoit que `TEXTE` à la place du contenu.
 * Clé remise aux agents affectés à un service du pôle qui lisent le module (réglage `lecteursReserve` de l'établissement
 * pour la limiter à des rôles) ; ni les rôles « tous services », ni le bris de glace ne l'ouvrent. Le texte écrit avant
 * cette version, resté dans la saisie du module, est encore lu et masqué à l'écran.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./champs.js'));
  else (root.SIC = root.SIC || {}).reservePole = factory(root.SIC.champs);
})(typeof self !== 'undefined' ? self : this, function (CH) {
  'use strict';
  var TEXTE = '[Réservé au pôle : texte à demander à un agent du pôle]', MOTIF = /^[A-Za-z0-9-]{8,60}$/;
  function objet(x) { return x && typeof x === 'object' && !Array.isArray(x) ? x : {}; }
  function perimetre(config, service) { return CH.perimetreDe(config, service); }
  /** Renvoi d'une saisie vers son texte réservé : { piece, champs }, ou null. */
  function lire(d, champs) {
    var r = objet(objet(d).reserve), l = (Array.isArray(r.champs) ? r.champs : []).filter(function (k) { return champs.indexOf(k) >= 0; });
    return MOTIF.test(String(r.piece || '')) && l.length ? { piece: r.piece, champs: l } : null;
  }
  /** Rôles qui lisent les textes réservés, parmi ceux qui lisent le module (réglage de l'établissement ; vide : tous). */
  function lecteurs(config, module) { var l = objet(objet(config && config[module])['*']).lecteursReserve; return Array.isArray(l) ? l.filter(function (x) { return typeof x === 'string' && x; }) : []; }

  /** `cles` du contrat d'un module. `o` : { module, libelle, prefixe, type, lecture, droits(), active(config) }. */
  function cles(o) {
    return {
      prefixes: [o.prefixe],
      noms: function (config, comptes, avecEtat) { return avecEtat && o.active(config) ? CH.perimetres(config).map(function (p) { return o.prefixe + p; }) : []; },
      remise: function (nom, compte, config, membre) {
        var sv = CH.servicesDuPerimetre(config, String(nom).slice(o.prefixe.length)), roles = (compte && compte.roles) || [], l = lecteurs(config, o.module);
        return !!membre && ((compte && compte.services) || []).some(function (x) { return sv.indexOf(x) >= 0; }) && o.droits().peut(l.length ? roles.filter(function (r) { return l.indexOf(r) >= 0; }) : roles, o.lecture, config);
      },
      journal: function (type, data) { return type === o.type ? o.prefixe + String(objet(data).perimetre || '') : null; },
      libelle: function (nom) { return o.libelle + ' : textes réservés au pôle (' + String(nom).slice(o.prefixe.length).replace(/^sv-/, '') + ')'; }
    };
  }

  /** Sépare une saisie : { data (sans les textes réservés), reserve (données de la saisie réservée, ou null) }. `champs` : textes à réserver. */
  function separer(data, champs, config, piece) {
    var l = champs.filter(function (k) { return String(data[k] == null ? '' : data[k]).trim(); });
    if (!l.length) return { data: data, reserve: null };
    var x = Object.assign({}, data, { reserve: { piece: piece, champs: l } }), c = {};
    l.forEach(function (k) { c[k] = data[k]; x[k] = ''; if (k === 'a') { c.actions = data.actions || []; x.actions = []; } });
    return { data: x, reserve: { patientId: data.patientId, sejour: data.sejour, service: data.service, pole: data.pole, id: data.id, nom: data.nom, piece: piece, perimetre: perimetre(config, data.service), champs: c } };
  }

  // Reconstitution : le texte et sa mention viennent de deux journaux, dans n'importe quel ordre. Même auteur, même patient.
  function reunir(st, piece) {
    var t = st.reserves[piece], m = st.renvois[piece];
    if (!t || !m || t.par !== m.par || t.patientId !== m.patientId) return;
    m.champs.forEach(function (k) { if (t.champs[k]) { m.x[k] = t.champs[k]; if (k === 'a') m.x.actions = t.champs.actions || []; } });
  }
  function etat(st) { st.reserves = {}; st.renvois = {}; return st; }
  /** Une saisie du module renvoie à un texte réservé : `x`, l'élément à compléter. */
  function renvoyer(st, e, r, x) { if (r && !st.renvois[r.piece]) { st.renvois[r.piece] = { par: e.by, patientId: e.data.patientId, champs: r.champs, x: x }; reunir(st, r.piece); } }
  /** Le texte réservé lui-même ; `lus` : ses champs, contrôlés par le module. */
  function recevoir(st, e, lus) { var p = String(objet(e.data).piece || ''); if (MOTIF.test(p) && !st.reserves[p]) { st.reserves[p] = { par: e.by, patientId: e.data.patientId, champs: lus }; reunir(st, p); } }

  /** Contrôle de la saisie réservée avant son enregistrement ; `lus` : ses champs, contrôlés par le module. */
  function controler(d, lus, config) {
    if (!MOTIF.test(String(d.piece || '')) || d.perimetre !== perimetre(config, d.service)) throw new Error('Texte réservé au pôle : pôle ou référence inconnus.');
    if (!Object.keys(lus).some(function (k) { return k !== 'actions' && lus[k]; })) throw new Error('Texte réservé au pôle : texte vide.');
  }
  /** Un texte réservé ne part jamais sous la seule clé du module. */
  function refuserEnClair(d, champs) { if (champs.some(function (k) { return String(d[k] == null ? '' : d[k]).trim(); })) throw new Error('Texte réservé au pôle : il doit être enregistré sous la clé du pôle. Rechargez la page, puis recommencez.'); }

  return { TEXTE: TEXTE, perimetre: perimetre, lire: lire, lecteurs: lecteurs, cles: cles, separer: separer, etat: etat, renvoyer: renvoyer, recevoir: recevoir, controler: controler, refuserEnClair: refuserEnClair };
});
