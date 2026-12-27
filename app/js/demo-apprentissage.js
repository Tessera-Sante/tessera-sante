// SPDX-License-Identifier: EUPL-1.2
/*
 * Jeu de démonstration — Se former (0.170.0), tout est fictif : un agent a réussi les deux niveaux (le premier vérifié par
 * le cadre), un autre le niveau 1, les autres rien ; suivi activé dans les validations de la démonstration (demo.js).
 */
(function (root) {
  'use strict';
  var SIC = root.SIC = root.SIC || {};
  (SIC.demoParties = SIC.demoParties || []).push({ id: 'apprentissage', module: 'apprentissage', rang: 138, generer: function (c) {
    if (c.reel) return;
    function reussi(h, id, agent, nom, niveau) {
      c.ajouter(c.t(h), 'APPRENTISSAGE_REUSSI', { id: id, formation: 'isocont', niveau: niveau, version: 1, le: new Date(c.t(h)).toISOString(), service: c.U1, nom: nom }, agent);
    }
    reussi(-24 * 9, 'AP-DEMO01', 'demo-a', 'Agent A (fictif)', '1');
    reussi(-24 * 6, 'AP-DEMO02', 'demo-a', 'Agent A (fictif)', '2');
    reussi(-24 * 2, 'AP-DEMO03', 'demo-c', 'Agent C (fictif)', '1');
    c.ajouter(c.t(-24 * 8), 'APPRENTISSAGE_VERIFIE', { reussite: 'AP-DEMO01', nom: 'Agent D (fictif)' }, 'demo-d');
  } });
})(typeof self !== 'undefined' ? self : this);
