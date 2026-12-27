// SPDX-License-Identifier: EUPL-1.2
// Contrôle de l'ouverture : jamais d'outil démarré sans tous ses fichiers, rechargements limités : npm test
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const APP = path.join(__dirname, '..', 'app');
const CODE = fs.readFileSync(path.join(APP, 'js', 'ouverture.js'), 'utf8');
const PAGE = fs.readFileSync(path.join(APP, 'index.html'), 'utf8');

class Element {
  constructor(nom) { this.tagName = nom.toUpperCase(); this.enfants = []; this.textContent = ''; this.clics = []; }
  get firstChild() { return this.enfants[0]; }
  appendChild(e) { this.enfants.push(e); }
  removeChild(e) { this.enfants.splice(this.enfants.indexOf(e), 1); }
  setAttribute() { }
  addEventListener(n, f) { this.clics.push(f); }
  texte() { return this.textContent + this.enfants.map((e) => e.texte()).join(' '); }
  tous() { return [this].concat(...this.enfants.map((e) => e.tous())); }
}
/** Une ouverture de la page ; `memoire` : celle de l'onglet, gardée d'une ouverture à l'autre (null : refusée). */
function ouvrir(memoire, options = {}) {
  const app = new Element('div'), ecoutes = {}, o = { app, demarrages: 0, recharges: 0 };
  const root = {
    document: { getElementById: () => app, createElement: (n) => new Element(n) },
    addEventListener: (n, f) => { ecoutes[n] = f; },
    setTimeout: (f, d) => { if (d < 10000) f(); }, clearTimeout: () => { }, location: { protocol: options.protocole || 'file:', reload: () => { o.recharges++; } },
    navigator: { userActivation: { hasBeenActive: !!options.agentActif } }
  };
  Object.defineProperty(root, 'sessionStorage', { get() {
    if (!memoire) throw new Error('refusée');
    return { getItem: (k) => (memoire.has(k) ? memoire.get(k) : null), setItem: (k, v) => memoire.set(k, v), removeItem: (k) => memoire.delete(k) };
  } });
  root.self = root;
  vm.runInNewContext(CODE, root);
  o.SIC = root.SIC.ouverture;
  o.perdre = (f) => ecoutes.error({ target: /\.css$/.test(f) ? { tagName: 'LINK', rel: 'stylesheet', getAttribute: () => f } : { tagName: 'SCRIPT', src: f, getAttribute: () => f } });
  o.demarrer = () => o.SIC.demarrer(() => { o.demarrages++; });
  o.finPage = () => ecoutes.load();
  return o;
}

test('Tous les fichiers reçus : démarrage normal', () => {
  const o = ouvrir(new Map()); o.demarrer(); o.finPage();
  assert.deepEqual([o.demarrages, o.recharges], [1, 0]);
});

test('Fichier perdu : rechargé seul, puis démarrage, et le rapport garde la trace', () => {
  const m = new Map(); let o = ouvrir(m);
  o.perdre('js/module-patients.js'); o.demarrer(); o.finPage();
  assert.deepEqual([o.demarrages, o.recharges], [0, 1]);
  o = ouvrir(m); o.demarrer();
  assert.deepEqual([o.demarrages, o.recharges], [1, 0]);
  assert.equal(o.SIC.rechargements().n, 1);
  assert.equal(o.SIC.rechargements().fichiers.join(), 'js/module-patients.js');
  o.SIC.complete();
  assert.equal(m.size, 0);
});

test('Fichier toujours absent : deux rechargements, puis un message, jamais de démarrage', async () => {
  const m = new Map(); let recharges = 0, o;
  for (let i = 0; i < 4; i++) { o = ouvrir(m); o.perdre('js/module-patients.js'); o.demarrer(); o.finPage(); recharges += o.recharges; assert.equal(o.demarrages, 0); }
  assert.equal(recharges, 2);
  assert.match(o.app.texte(), /n’a pas pu s’ouvrir en entier.*js\/module-patients\.js/);
  o.app.tous().find((e) => e.tagName === 'BUTTON').clics[0]();   // « Recharger la page » : essais remis à zéro
  await new Promise((ok) => setTimeout(ok, 10));
  assert.equal(o.recharges, 1);
  assert.equal(m.size, 0);
});

test('Mémoire de l’onglet refusée : message tout de suite, pas de boucle', () => {
  const o = ouvrir(null); o.perdre('js/ui.js'); o.demarrer(); o.finPage();
  assert.deepEqual([o.demarrages, o.recharges], [0, 0]);
  assert.match(o.app.texte(), /js\/ui\.js/);
});

test('main.js lui-même perdu : la fin de la page prend le relais', () => {
  const o = ouvrir(new Map()); o.perdre('js/main.js'); o.finPage();
  assert.deepEqual([o.demarrages, o.recharges], [0, 1]);
});

test('Mise en forme perdue : rechargée, mais ne bloque pas après les essais', () => {
  const m = new Map(); let o, l = [];
  for (let i = 0; i < 3; i++) { o = ouvrir(m); o.perdre('css/app.css'); o.demarrer(); o.finPage(); l.push(o.demarrages, o.recharges); }
  assert.deepEqual(l, [0, 1, 0, 1, 1, 0]);
});

test('Suite de l’outil perdue : rechargée seulement si l’agent n’a encore rien fait', () => {
  let o = ouvrir(new Map()); o.demarrer();
  assert.equal(o.SIC.suiteIncomplete('js/ui-agenda.js'), true); assert.equal(o.recharges, 1);
  o = ouvrir(new Map(), { agentActif: true }); o.demarrer();
  assert.equal(o.SIC.suiteIncomplete('js/ui-agenda.js'), false); assert.equal(o.recharges, 0);
  assert.equal(o.SIC.manques().join(), 'js/ui-agenda.js');
});

test('Relecture des fichiers : impossible depuis un dossier, rendu null sans erreur', async () => {
  assert.equal(await ouvrir(new Map()).SIC.rafraichir(), null);
});

test('Relecture des fichiers : la page garde sa règle de sécurité, seule la page invisible lit ce même site', () => {
  const cadre = fs.readFileSync(path.join(APP, 'rafraichir.html'), 'utf8');
  assert.match(PAGE, /connect-src 'none'/);
  assert.match(cadre, /default-src 'none'; script-src 'self'; connect-src 'self';/);
  assert.deepEqual([...cadre.matchAll(/<script src="([^"]+)"/g)].map((x) => x[1]), ['js/rafraichir.js']);
});

test('Page : contrôle chargé en premier, démarrage en dernier', () => {
  const l = [...PAGE.matchAll(/<script src="([^"]+)"/g)].map((x) => x[1]);
  assert.equal(l[0], 'js/ouverture.js'); assert.equal(l[l.length - 1], 'js/main.js');
  assert.ok(PAGE.indexOf('js/ouverture.js') < PAGE.indexOf('rel="stylesheet"'));
});

test('Page : fichiers demandés ensemble (« defer »), sauf les premiers, qui passent avant l’affichage', () => {
  // La règle de sécurité inscrite dans la page coupe la demande anticipée des fichiers : sans « defer », un par un (0.174.0)
  const [tete, corps] = PAGE.split('<body');
  const noms = (h, r) => [...h.matchAll(r)].map((x) => x[1]);
  assert.deepEqual(noms(tete, /<script src="([^"]+)">/g), ['js/ouverture.js', 'js/theme.js', 'js/confiance.js', 'js/journal-erreurs.js']);
  assert.deepEqual(noms(corps, /<script src="([^"]+)">/g), [], 'fichiers sans « defer »');
  assert.ok(noms(corps, /<script src="([^"]+)" defer>/g).length > 100);
});

test('Chaque fichier module-<id>.js de la page déclare le module <id> (essai B04)', () => {
  const ids = [...PAGE.matchAll(/src="js\/module-([^"]+)\.js"/g)].map((x) => x[1]);
  assert.equal(ids.length, fs.readdirSync(path.join(APP, 'js')).filter((f) => /^module-.*\.js$/.test(f)).length);
  ids.forEach((id) => { assert.match(id, /^[a-z]+$/); assert.match(fs.readFileSync(path.join(APP, 'js', 'module-' + id + '.js'), 'utf8'), new RegExp("\\b(id: |MODULE = )'" + id + "'"), id); });
});
