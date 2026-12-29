// SPDX-License-Identifier: EUPL-1.2
/*
 * Essai de la lecture des prescriptions sur une sauvegarde (0.178.0) : lit le document des prescriptions de chaque patient et
 * prépare un bilan que l'on peut transmettre. Le bilan ne contient que des nombres et des formes de phrases : ni patient, ni
 * professionnel, ni nom de médicament, ni date, ni dose. Un mot n'y est écrit que s'il appartient au vocabulaire fixe
 * ci-dessous ou s'il se trouve, en minuscules, chez trois patients au moins ; sinon [texte].
 */
(function (root, fabrique) {
  if (typeof module === 'object' && module.exports) module.exports = fabrique(require('./prescriptions-lecture.js'), require('./pdf-lecture.js'), require('./masque.js'));
  else { root.SIC = root.SIC || {}; var A = root.SIC.analyseDpi = root.SIC.analyseDpi || {}; A.prescriptions = fabrique(root.SIC.prescriptionsDpi, A.pdf, A.masque); }
})(typeof self !== 'undefined' ? self : this, function (R, P, M) {
  'use strict';
  var COMMUN = 3, PAGES = 200, TAILLE_MAX = 25 * 1024 * 1024, FORMES_MAX = 60;
  // Mots des phrases de posologie et des formes galéniques, en plus du vocabulaire du soin (masque.js)
  var MOTS = Object.create(null); ('cpr gelule sachet ampoul ampoule goutte gouttes dispositif suppositoire bouffee application lyoc flacon serprr seringue injection suivi suivis matin midi gouter soir coucher nuit reveil lever si besoin puis sauf ensuite partir du au a le la les l d un une des de et en ou avec sans par pour sur jour jours mois semaine semaines heure heures entre prises dose max mini cumulee intervalle continu prevu tous toutes fois lundi mardi mercredi jeudi vendredi samedi dimanche ' +
    'secable orodispersible orodisp effervescent effer efferv pellicule enrobe lp sol buv inj amp fl pdr pr susp sirop gel creme pommade tube patch collyre aerosol lyo suppo ovule bain bouche dispersible fin cours suivant selon protocole resultat repas jeun douleur insomnie anxiete agitation creee signee modifiee arretee annulee suspendue validee renouvelee terminee planification relative injections transdermique intramusculaire intraveineuse diverses prendre examens biologie ovules composants angoisse constipation nausees fievre matinee comp cp pell bicouche nasal nasale buccal buccale rectal rectale pulv pulverisation pulverisateur cutanee unidose recipient stylo prerempli glob granule granules gran gastro resistant lm prolongee modifiee microgranules tamponnee pot application applications demande demandee plus tard lavement mousse lotion shampooing huile').split(' ').forEach(function (x) { MOTS[x] = 1; });

  /** Documents de prescriptions de la sauvegarde → [{ patient, chemin, doc, erreur, autreSejour, lire }]. */
  async function lireTout(fichiers, options) {
    var o = options || {}, l = fichiers.filter(function (f) { return R.estPrescriptions(f.chemin); }), r = [], n = 0;
    for (var f of l) {
      if (o.arret && o.arret()) break;
      var c = f.chemin.split('/'), i = c.length - 2; if (/^autres$/i.test(c[i])) i--;
      var sejour = /^\d{5,}$/.test(c[i] || '') ? c[i] : '', x = { patient: (c[sejour ? i - 1 : i] || 'Document ' + (n + 1)).replace(/_(\d{3,})$/, '').replace(/_/g, ' '), chemin: f.chemin, doc: null, erreur: '', autreSejour: false, lire: f.lire };
      if (f.taille > TAILLE_MAX) x.erreur = 'trop volumineux';
      else try {
        var pdf = await P.lire(await f.lire(), { pages: PAGES });
        if (pdf.chiffre) x.erreur = 'protégé par mot de passe'; else if (!pdf.lues.some(function (y) { return y.lignes.length; })) x.erreur = 'sans texte lisible';
        else { x.doc = R.lireDocument(pdf); x.autreSejour = !!(sejour && x.doc.sejour && x.doc.sejour !== sejour); x.illisible = pdf.lues.some(function (y) { return y.illisible > 0.02; }); }
      } catch (e) { x.erreur = 'abîmé ou illisible'; }
      r.push(x); n++; if (o.avancer) await o.avancer(n, l.length);
    }
    return r;
  }
  /** Points à dire sur un document entier, en français. */
  function alertes(x) {
    if (x.erreur) return ['Document non lu : ' + x.erreur + '.']; var d = x.doc, r = [];
    if (!d.complet) r.push('La fin du document n’a pas été trouvée : il manque peut-être des prescriptions.');
    if (d.tronque) r.push('Document trop long : seules les ' + PAGES + ' premières pages sont lues.');
    if (!d.prescriptions.length) r.push('Aucune prescription trouvée.');
    if (d.ecart) r.push('Le nombre de prescriptions lues ne correspond pas au nombre de tableaux du document.');
    if (d.horsTexte.length) r.push('Des lignes ne se rattachent à aucune prescription.');
    if (x.autreSejour) r.push('Le numéro de séjour écrit dans le document n’est pas celui du dossier.');
    if (x.illisible) r.push('Certaines lettres du document sont illisibles.');
    return r;
  }

  // ---- Bilan
  function norme(s) { return String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); }
  function mots(t) { return String(t).match(/[\p{L}\p{M}µ]+/gu) || []; }
  /** Mots écrits en minuscules chez au moins trois patients. */
  function communs(lectures) {
    var m = new Map(), r = Object.create(null);
    lectures.forEach(function (x, i) { if (x.doc) x.doc.prescriptions.forEach(function (p) { mots(p.texte).forEach(function (w) { if (w !== w.toLowerCase()) return; var s = m.get(w); if (!s) m.set(w, s = new Set()); s.add(i); }); }); });
    m.forEach(function (s, w) { if (s.size >= COMMUN) r[w] = 1; }); return r;
  }
  /** Forme d'une phrase : dates, nombres et mots inconnus remplacés. `noms` : mots du nom du patient ou d'un professionnel, toujours masqués. */
  function forme(t, connus, noms) {
    return String(t).replace(/\d{1,2}\/\d{1,2}(?:\/\d{2,4})?/g, '\u0001').replace(/\d+(?:[.,]\d+)*/g, '9').replace(/[\p{L}\p{M}µ]+/gu, function (w) {
      var n = norme(w); if (noms && noms[n]) return '\u0002';
      return MOTS[n] || R.UNITES[n] || (w.length > 1 && w === w.toLowerCase() && (M.connu(w) || (connus && connus[w]))) || /^(h|j|H|EVA|EN|MG|G|ML|UI|MCG|MMOL|MEQ|µG)$/.test(w) || (w.length > 1 && M.connu(w)) ? w.toLowerCase() : '\u0002';
    }).replace(/[^\u0001\u0002\p{L}\p{N}\s,;:.()\/%+=<>'’-]/gu, '·').replace(/\u0002(?:[\s'’.-]*\u0002)+/g, '\u0002').replace(/\u0001/g, '[date]').replace(/\u0002/g, '[texte]').replace(/\s+/g, ' ').trim().slice(0, 260);
  }
  /** Nom du médicament remplacé par [nom] ; la suite (dosage, forme) est masquée comme une phrase. */
  function formeTitre(p, noms) { var t = p.titre.toUpperCase().replace(/\([^)]*\)?/g, '([nom])'), i = t.search(/\d+(?:[.,]\d+)* ?(MG|MCG|µG|G|UI|MMOL|MEQ|%)(?![A-Z])/); return i < 0 ? '[nom sans dosage] ' + (t.match(/(CPR|GELULE|SACHET|SOL|INJ|BUV|AMP|FL|PDR|CREME|GEL|PATCH|COLLYRE|SUPPO|SIROP)\b.*$/) ? forme(t.match(/(CPR|GELULE|SACHET|SOL|INJ|BUV|AMP|FL|PDR|CREME|GEL|PATCH|COLLYRE|SUPPO|SIROP)\b.*$/)[0], null, noms) : '') : '[nom] ' + forme(t.slice(i).replace(/\(\[nom\]\)/gi, '()'), null, noms); }
  function pluriel(n, s, p) { return n + ' ' + (n > 1 ? p || s + 's' : s); }
  function compter(m, k, i) { var x = m.get(k); if (!x) m.set(k, x = { n: 0, chez: new Set() }); x.n++; x.chez.add(i); }
  function tri(m) { return Array.from(m).sort(function (a, b) { return b[1].n - a[1].n || (a[0] < b[0] ? -1 : 1); }); }
  var VERDICTS = { juste: 'lecture juste', nom: 'erreur sur le nom, le dosage ou la forme', quantite: 'erreur sur la quantité', horaires: 'erreur sur les moments ou les horaires', dates: 'erreur sur les dates ou la durée', melange: 'texte d’une autre prescription mélangé', autre: 'autre erreur' };

  /** Bilan transmissible. `verdicts` : Map(prescription → clé de VERDICTS), ce que la personne a contrôlé à l'écran. */
  function bilan(lectures, verdicts, version) {
    var L = [], C = communs(lectures), lus = lectures.filter(function (x) { return x.doc; }), niveaux = { oui: 0, relire: 0, non: 0 }, soins = { oui: 0, relire: 0, non: 0 }, etats = new Map(), raisons = new Map(), rythmes = new Map(), unites = new Map(), voies = new Map(), formesG = new Map(), dits = new Map(), titres = new Map(), non = new Map(), relire = new Map(), oui = new Map(), sansEntete = new Map(), prises = new Map(), hors = new Map(), al = new Map(), v = new Map(), nt = 0, erreurs = new Map();
    verdicts = verdicts || new Map(); function dire(t) { L.push(t || ''); }
    function bloc(titre, m, max) { if (!m.size) return; dire(); dire(titre); tri(m).slice(0, max || 100).forEach(function (e) { dire('  ' + e[0] + ' : ' + e[1].n + (e[1].chez.size > 1 ? ' (' + pluriel(e[1].chez.size, 'patient') + ')' : '')); }); if (m.size > (max || 100)) dire('  … et ' + (m.size - (max || 100)) + ' autres formes'); }
    lectures.forEach(function (x, i) {
      if (x.erreur) compter(erreurs, x.erreur, i); else alertes(x).forEach(function (a) { compter(al, a, i); }); if (!x.doc) return;
      // Noms propres à ce document : patient et professionnels des mentions datées
      var noms = Object.create(null); mots(x.patient).forEach(function (w) { if (w.length > 1) noms[norme(w)] = 1; }); x.doc.prescriptions.forEach(function (p) { p.evenements.forEach(function (e) { mots(e.par).forEach(function (w) { if (w.length > 1) noms[norme(w)] = 1; }); }); p.faits.forEach(function (r) { mots(r.par).forEach(function (w) { if (w.length > 1) noms[norme(w)] = 1; }); }); });
      x.doc.horsTexte.forEach(function (t) { compter(hors, forme(t, C, noms), i); });
      x.doc.prescriptions.forEach(function (p) {
        (p.traitement ? niveaux : soins)[p.niveau]++; if (verdicts.has(p)) compter(v, VERDICTS[verdicts.get(p)] + (p.niveau === 'oui' ? ', dite comprise' : ', dite à vérifier'), i);
        compter(voies, forme(p.categorie, C, noms) || '(aucun)', i); if (p.raisons.indexOf('mise-en-page') >= 0) compter(sansEntete, (p.y < 40 ? 'en haut de la page' : p.y > 230 ? 'en bas de la page' : 'au milieu de la page') + (p.texte ? ', avec une phrase' : ', sans phrase'), i); p.raisons.forEach(function (z) { compter(raisons, R.RAISONS[z][1] + (p.traitement ? '' : ' (soins et surveillances)'), i); });
        p.evenements.forEach(function (e) { compter(dits, forme(e.quoi.toLowerCase(), C, noms), i); });
        var f = forme(p.texte, C, noms) || '(vide)'; if (!p.traitement) { if (p.niveau === 'non') compter(non, 'soin ou surveillance : ' + f, i); return; }
        nt++; compter(etats, { encours: 'en cours', terminee: 'terminée', arretee: 'arrêtée', avenir: 'à venir' }[p.etat] || 'impossible à dire', i);
        p.faits.forEach(function (r) { compter(prises, r.doute ? 'à vérifier (cases entre deux dates)' : r.valide ? 'validée' + (r.par ? ', avec un nom' : ', sans nom') : 'non validée', i); });
        compter(rythmes, { moments: 'moments (matin, midi…)', heures: 'heures écrites', besoin: 'si besoin', toutes: 'toutes les X heures', relatif: 'compté depuis la prescription', jour: 'par jour, sans moment', patch: 'patch gardé un nombre d’heures' }[p.posologie.rythme] || 'non compris', i);
        p.posologie.prises.forEach(function (q) { compter(unites, q.unite ? forme(q.dit, C, noms) + ' = ' + q.unite : (/^[a-zà-ÿ]{1,10}$/.test(q.dit) && !noms[norme(q.dit)] ? q.dit : forme(q.dit, C, noms)) + ' = inconnue', i); });
        if (p.produit) { compter(formesG, p.produit.forme || 'non reconnue', i); if (p.produit.raisons.length) compter(titres, formeTitre(p, noms), i); }
        compter(p.niveau === 'non' ? non : p.niveau === 'relire' ? relire : oui, f, i);
      });
    });
    dire('Essai de la lecture des prescriptions dans la sauvegarde du DPI' + (version ? ' (Tessera ' + version + ')' : ''));
    dire('Sans patient, professionnel, médicament, date ni dose : 9 remplace les nombres, [texte] les mots non reconnus.'); dire();
    dire('DOCUMENTS'); dire('  ' + pluriel(lectures.length, 'document') + ', ' + pluriel(lus.length, 'lu') + ', ' + pluriel(lus.reduce(function (a, x) { return a + x.doc.pages; }, 0), 'page'));
    tri(erreurs).forEach(function (e) { dire('  Non lu, ' + e[0] + ' : ' + e[1].n); }); tri(al).forEach(function (e) { dire('  ' + e[0] + ' ' + pluriel(e[1].n, 'document')); });
    dire(); dire('TRAITEMENTS : ' + nt); dire('  compris : ' + niveaux.oui); dire('  compris, avec un point à relire : ' + niveaux.relire); dire('  non compris : ' + niveaux.non);
    dire('SOINS ET SURVEILLANCES : ' + (soins.oui + soins.relire + soins.non)); dire('  compris : ' + (soins.oui + soins.relire) + ' ; non compris : ' + soins.non);
    bloc('CONTRÔLÉ À L’ÉCRAN PAR LA PERSONNE', v); if (!v.size) { dire(); dire('CONTRÔLÉ À L’ÉCRAN PAR LA PERSONNE : aucune ligne'); }
    bloc('RAISONS DE RELIRE', raisons); bloc('NOMS SANS EN-TÊTE DE RÉALISATIONS', sansEntete); bloc('ÉTAT À LA DATE DE LA SAUVEGARDE', etats); bloc('PRISES DU TABLEAU', prises); bloc('RYTHMES', rythmes); bloc('UNITÉS DE PRISE', unites); bloc('FORMES GALÉNIQUES', formesG); bloc('TITRES DES TABLEAUX', voies); bloc('MENTIONS DATÉES', dits);
    bloc('NOMS DONT LE DOSAGE OU LA FORME N’EST PAS RECONNU', titres, FORMES_MAX); bloc('PHRASES NON COMPRISES', non, FORMES_MAX); bloc('PHRASES COMPRISES, À RELIRE', relire, FORMES_MAX); bloc('PHRASES COMPRISES', oui, FORMES_MAX); bloc('LIGNES RATTACHÉES À AUCUNE PRESCRIPTION', hors, FORMES_MAX);
    return L.join('\n') + '\n';
  }

  // ---- Ce qui est compris, en mots simples
  function fr(n) { return String(n).replace('.', ','); }
  function dose(q) { return fr(q.q) + (q.max ? ' à ' + fr(q.max) : '') + ' ' + (q.unite || q.dit); }
  function borne(b) { return b.date + (b.a ? ' ' + b.a : ''); }
  /** Lignes [intitulé, valeur] de ce que Tessera a compris ; une valeur vide se lit « non compris ». */
  function compris(p) {
    var r = [], o = p.posologie, d = p.produit;
    if (p.partie) r.push(['Partie', p.partie.rang + ' sur ' + p.partie.sur + ' de la même prescription']);
    if (d) { r.push(['Produit', d.nom + (d.marque ? ' (' + d.marque + ')' : '')]); r.push(['Dosage', d.complement ? 'gardé dans le nom' : (d.alternatives || d.dosages).map(function (x) { return (d.dosages.length > 1 && x.s ? x.s.toLowerCase() + ' ' : '') + fr(x.v) + ' ' + x.mesure + (x.par ? ' par ' + x.par.replace(/^1 /, '') : ''); }).join(d.alternatives ? ' ou ' : ' + ')]); r.push(['Forme', d.forme]); }
    if (p.soin) { r.push(['Nom', p.soin.nom]); }
    if (p.composants.length) r.push(['Composants', p.composants.join(' + ')]);
    if (o.voie || p.traitement) r.push(['Voie', o.voie]);
    var prises = o.prises.map(function (q) { return dose(q) + (q.quand.length ? ' : ' + q.quand.map(function (x) { return x.h || x.m; }).join(', ') : ''); }).join(' ; ');
    r.push(['Prises', prises + (o.sur ? ' sur ' + o.sur : '')]);
    var ry = [o.sousCondition ? 'à ce moment, seulement si la condition est remplie' : o.siBesoin ? 'si besoin' : '', o.port ? 'patch gardé ' + o.port + ' h, posé à toute heure' : '', o.parJour ? (o.parJour > 1 ? o.parJour + ' fois ' : '') + 'par jour, sans moment écrit' : '', o.toutes ? 'toutes les ' + o.toutes + ' h' : '', o.uneFois ? 'une seule fois, à la prescription (H0)' : o.relatifs.length ? 'à compter de la prescription : ' + o.relatifs.map(function (x) { return 'H' + x; }).join(', ') : '', o.jours, o.semaine.join(', ')].filter(Boolean).join(' ; ');
    if (ry) r.push(['Rythme', ry]);
    if (o.intervalle) r.push(['Entre deux prises', fr(o.intervalle) + ' h au moins']); if (o.max) r.push(['Maximum', fr(o.max.q) + ' ' + (o.max.unite || o.max.dit) + ' en ' + o.max.heures + ' h']);
    if (o.duree) r.push(['Durée', o.duree]); if (o.debut) r.push(['Dates', o.fin ? 'du ' + borne(o.debut) + ' au ' + borne(o.fin) : 'à partir du ' + borne(o.debut)]);
    if (o.consigne) r.push(['Consigne, recopiée', o.consigne]);
    if (p.soin && p.soin.champs) r.push(['Rubriques à remplir', p.soin.champs]);
    return r;
  }
  /** Qui a créé, planifié, signé : lignes [intitulé, valeur], à l'écran seulement, jamais dans le bilan. */
  function auteurs(p) {
    var l = R.auteurs(p).map(function (e) { return [e.quoi + ' dans le DPI', 'le ' + e.date + ' à ' + e.heure + (e.par ? ' par ' + e.par : ', nom non lu')]; });
    if (!p.signee) l.push(['Signée dans le DPI', 'aucune signature lue']); return l;
  }
  return { lireTout: lireTout, alertes: alertes, bilan: bilan, compris: compris, auteurs: auteurs, forme: forme, VERDICTS: VERDICTS };
});
