// SPDX-License-Identifier: EUPL-1.2
/*
 * Socle — contrôle de l'ouverture (0.168.1, rapport d'essais du porteur du 27 décembre 2026).
 *
 * Un fichier non reçu (réseau lent ou coupé un instant) ne bloquait pas la page : l'outil s'ouvrait sans le module
 * concerné. Tessera ne démarre plus que si tous les fichiers de la page sont arrivés. Sinon la page se recharge seule
 * (deux fois au plus : les fichiers déjà reçus sont repris du navigateur), puis un message nomme les fichiers absents.
 *
 * Chargé avant tous les autres fichiers, et sans dépendre d'aucun : n'importe lequel peut manquer.
 */
(function (root) {
  'use strict';
  var SIC = root.SIC = root.SIC || {};
  var CLE = 'tessera-ouverture', ESSAIS = 2, OUBLI = 120000, DELAIS = [500, 2500], SILENCE = 15000, INSTALLATION = 60000;
  var doc = root.document, manques = [], demarre = false, enCours = false, avant = lire();

  /** Rechargements déjà faits pour cette ouverture : { n, le, fichiers } ; oubliés après deux minutes. */
  function lire() {
    try {
      var v = JSON.parse(root.sessionStorage.getItem(CLE));
      if (v && v.n > 0 && Array.isArray(v.fichiers) && Math.abs(Date.now() - v.le) < OUBLI) return v;
    } catch (e) { /* mémoire de l'onglet indisponible ou illisible */ }
    return { n: 0, le: 0, fichiers: [] };
  }
  function oublier() { try { root.sessionStorage.removeItem(CLE); } catch (e) { /* mémoire indisponible */ } }
  function noter(f) { if (manques.indexOf(f) < 0) manques.push(f); }
  function scriptsManquants() { return manques.filter(function (f) { return !/\.css$/.test(f); }); }

  /** Recharge la page si un essai reste ; faux sinon (jamais sans mémoire de l'onglet : la page tournerait en boucle). */
  function recharger() {
    if (enCours) return true;
    if (avant.n >= ESSAIS) return false;
    try {
      var v = JSON.stringify({ n: avant.n + 1, le: Date.now(), fichiers: avant.fichiers.concat(manques).slice(-10) });
      root.sessionStorage.setItem(CLE, v);
      if (root.sessionStorage.getItem(CLE) !== v) return false;
    } catch (e) { return false; }
    enCours = true;
    root.setTimeout(function () { root.location.reload(); }, DELAIS[avant.n]);
    return true;
  }

  /** Poste qui garde l'outil hors réseau : c'est sw.js qui tient les fichiers ; on lui fait chercher la version publiée. */
  async function majHorsReseau() {
    var r = await root.navigator.serviceWorker.getRegistration('./');
    if (!r) return null;
    await r.update();
    var w = r.installing || r.waiting;
    if (!w) return { version: null, ecarts: [] };
    return new Promise(function (ok) {
      function suivre() {
        if (w.state === 'activated') ok({ version: null, ecarts: [] });
        else if (w.state === 'redundant') ok({ version: null, ecarts: ['sw.js'] });   // version en cours de publication
      }
      w.addEventListener('statechange', suivre); suivre();
    });
  }
  function relireFichiers(suivi, travail) {
    return new Promise(function (ok) {
      var c = travail.cadre = element('iframe');
      travail.ecoute = function (ev) {
        if (ev.source !== c.contentWindow || ev.origin !== root.location.origin || !ev.data) return;
        if ('fin' in ev.data) ok(ev.data.fin); else suivi(ev.data.faits, ev.data.total);
      };
      root.addEventListener('message', travail.ecoute);
      c.hidden = true; c.src = 'rafraichir.html';
      doc.body.appendChild(c);
    });
  }
  /**
   * Relit les fichiers de l'outil sur le serveur, comme Ctrl + F5 (0.176.0) : un simple rechargement reprend les copies
   * que le navigateur garde encore. À appeler avant de recharger. Rend { version, ecarts } (fichiers qui ne sont pas
   * ceux de la version publiée), ou null si c'est impossible ici (outil ouvert depuis un dossier, serveur muet) : la page
   * se recharge alors simplement. Ne rejette jamais.
   */
  function rafraichir(suivi) {
    var travail = {}, delai;
    return new Promise(function (ok) {
      function rien() { ok(null); }
      function attendre(ms) { root.clearTimeout(delai); delai = root.setTimeout(rien, ms); }
      function avance(faits, total) { attendre(SILENCE); if (suivi) suivi(faits, total); }
      try {
        if (!/^https?:$/.test(root.location.protocol)) return rien();
        var sw = root.navigator.serviceWorker;
        var horsReseau = !!(sw && sw.controller);
        attendre(horsReseau ? INSTALLATION : SILENCE);
        (horsReseau ? majHorsReseau() : relireFichiers(avance, travail)).then(ok, rien);
      } catch (e) { rien(); }
    }).then(function (r) {
      root.clearTimeout(delai);
      if (travail.cadre) { root.removeEventListener('message', travail.ecoute); travail.cadre.remove(); }
      return r;
    });
  }

  function element(nom, texte, classe) {
    var e = doc.createElement(nom);
    if (texte) e.textContent = texte;
    if (classe) e.className = classe;
    return e;
  }
  function afficher(enfants) {
    var app = doc.getElementById('app');
    while (app.firstChild) app.removeChild(app.firstChild);
    enfants.forEach(function (x) { app.appendChild(x); });
  }
  function messageEchec() {
    var carte = element('div', '', 'carte'), liste = element('ul'), b = element('button', 'Recharger la page', 'btn primaire'), ecran = element('div', '', 'ecran');
    scriptsManquants().forEach(function (f) { liste.appendChild(element('li', f)); });
    b.type = 'button';
    b.addEventListener('click', function () {
      b.disabled = true; b.textContent = 'Relecture des fichiers…';
      rafraichir().then(function () { oublier(); root.location.reload(); });
    });
    carte.setAttribute('role', 'alert');
    [element('h1', 'Tessera n’a pas pu s’ouvrir en entier'),
      element('p', 'Une partie de l’outil n’est pas arrivée jusqu’à ce poste. Tessera ne s’ouvre pas incomplet, pour ne pas afficher ni enregistrer des données à moitié. Vos données ne sont pas touchées.'),
      element('p', 'Vérifiez la connexion au réseau, puis rechargez la page. Si le message revient, transmettez cette liste au service informatique :'),
      liste, b].forEach(function (x) { carte.appendChild(x); });
    ecran.appendChild(carte);
    afficher([ecran]);
  }
  function refuser() {
    if (recharger()) afficher([element('div', 'Un fichier de l’outil n’est pas arrivé : nouvel essai…', 'chargement')]);
    else messageEchec();
  }

  if (root.addEventListener && doc) {
    root.addEventListener('error', function (ev) {
      var c = ev.target;
      if (!c || c === root || demarre) return;   // suite de l'outil : suivie par chargement.js
      if (c.tagName === 'SCRIPT' && c.src) noter(c.getAttribute('src'));
      else if (c.tagName === 'LINK' && c.rel === 'stylesheet') noter(c.getAttribute('href'));
    }, true);
    // main.js lui-même absent : personne n'a demandé le démarrage
    root.addEventListener('load', function () { if (!demarre && !enCours && manques.length) refuser(); });
  }

  SIC.ouverture = {
    /** Démarre l'outil si tous les fichiers de la page sont là. Une mise en forme absente se recharge, mais ne bloque pas. */
    demarrer: function (fn) {
      if (manques.length && (scriptsManquants().length || recharger())) return refuser();
      demarre = true;
      fn();
    },
    /**
     * Fichier de la suite non reçu (chargement.js) : page rechargée, sauf si l'agent s'en est déjà servi (mot de passe
     * en cours de frappe, choix d'un dossier). Rend vrai si la page va se recharger.
     */
    suiteIncomplete: function (fichier) {
      noter(fichier);
      var a = root.navigator && root.navigator.userActivation;
      return !!a && !a.hasBeenActive && recharger();
    },
    rafraichir: rafraichir,
    /** Tout est chargé : la prochaine ouverture repart avec tous ses essais. */
    complete: oublier,
    /** Fichiers non reçus depuis cette ouverture. */
    manques: function () { return manques.slice(); },
    /** Rechargements faits avant cette ouverture : { n, fichiers }. */
    rechargements: function () { return { n: avant.n, fichiers: avant.fichiers.slice() }; }
  };
})(typeof self !== 'undefined' ? self : this);
