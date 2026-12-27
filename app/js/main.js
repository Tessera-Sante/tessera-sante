// SPDX-License-Identifier: EUPL-1.2
(function (root) {
  'use strict';
  var SIC = root.SIC;
  if (!SIC || !SIC.ouverture) {   // le contrôle de l'ouverture n'est pas arrivé lui-même : rien ne dit que le reste est complet
    root.document.getElementById('app').textContent = 'Tessera n’a pas pu s’ouvrir en entier. Rechargez la page.';
    return;
  }
  SIC.ouverture.demarrer(function () {
    SIC.ui.demarrer();
    SIC.ui.version.demarrer();
    SIC.ui.horsReseau.demarrer();
  });
})(self);
