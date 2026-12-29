// SPDX-License-Identifier: EUPL-1.2
/*
 * Lecture des prescriptions dans la sauvegarde du DPI (0.178.0, demande du porteur du 28 décembre 2026) : le document
 * « Historique prescriptions / réalisations » de chaque patient, rendu par `analyseDpi.pdf.lire`, devient une liste de
 * prescriptions. Règles :
 * - rien n'est deviné : ce qui n'est pas compris est signalé (`raisons`), jamais complété ni arrondi ;
 * - rien n'est omis en silence : une ligne qui ne se rattache à aucune prescription est gardée dans `horsTexte`, et le nombre de
 *   prescriptions est comparé au nombre de tableaux du document ;
 * - le texte du DPI est gardé tel quel (`texte`), à côté de ce qui en est compris (`posologie`) ;
 * - aucun jugement sur une dose : « à vérifier » veut dire « mal lu ou à relire », jamais « dose inhabituelle ».
 * Mise en page lue : un titre de voie centré ; pour chaque prescription, son nom en gras à gauche, puis la posologie écrite en
 * phrase dessous, et à droite les colonnes des réalisations (« À administrer le », « Validé par »…), laissées de côté.
 * Relevé sur de vrais documents (0.185.0) : chaque page reprend en tête le nom du patient et ses allergies ; une prescription
 * coupée par la page y reprend son nom et l'en-tête des réalisations ; « Fin de l'historique » est écrit en bas de la dernière page, à la
 * hauteur de l'étoile de la note (« * La quantité administrée… »).
 */
(function (root, fabrique) {
  if (typeof module === 'object' && module.exports) module.exports = fabrique();
  else (root.SIC = root.SIC || {}).prescriptionsDpi = fabrique();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var MM = 72 / 25.4, DATE = '(\\d{2}\\/\\d{2}\\/\\d{4})';
  var MOMENTS = { matin: 'matin', midi: 'midi', gouter: 'goûter', soir: 'soir', coucher: 'coucher', nuit: 'nuit', reveil: 'réveil', lever: 'réveil', matinee: 'matinée' }, MOMENT = '(matin[ée]e|matin|midi|go[ûu]ter|soir|coucher|nuit|r[ée]veil|lever)';
  // Unités de prise du DPI, souvent abrégées → unité de Tessera ; une unité absente de cette liste est signalée
  var UNITES = { cpr: 'cpr', cp: 'cpr', comprime: 'cpr', gelule: 'gélule', gel: 'gélule', sachet: 'sachet', ampoul: 'ampoule', ampoule: 'ampoule', amp: 'ampoule', goutte: 'goutte', gtte: 'goutte', gt: 'goutte', pot: 'pot', unite: 'unité', ml: 'ml', mg: 'mg', g: 'g', 'µg': 'µg', ui: 'UI', dispositif: 'dispositif', patch: 'dispositif', suppositoire: 'suppositoire', suppo: 'suppositoire', bouffee: 'bouffée', application: 'application', lyoc: 'lyophilisat', lyophilisat: 'lyophilisat', flacon: 'flacon', serprr: 'seringue préremplie', seringue: 'seringue', injection: 'injection', dose: 'dose', unidose: 'unidose', 'cuillere a cafe': 'cuillère à café', suivi: 'suivi', soin: 'soin', examen: 'examen', acte: 'acte', passage: 'passage',
    appl: 'application', pastil: 'pastille', pastille: 'pastille', bouff: 'bouffée', gomme: 'gomme', lyor: 'lyophilisat', recund: 'unidose', stylo: 'stylo' };
  // Forme galénique : [forme, unités de prise attendues, mots du DPI] ; la première reconnue l'emporte
  var FORMES = [
    ['comprimé sécable', ['cpr'], /\bCPR SEC/], ['comprimé orodispersible', ['cpr'], /\bCPR OROD/], ['comprimé effervescent', ['cpr'], /\bCPR EFF/], ['comprimé sécable', ['cpr'], /\bCP SEC/], ['comprimé', ['cpr'], /\bCPR?\b/], ['gélule', ['gélule'], /\bGELULE|^(?!.*(?:%|\/ ?G\b|\bTUBE|\bTB\b|\bFL|\bOPH|\bBUCC|\bVAG|\bINTEST|\bSACHET|\bDERM|\bNASAL|\bUNIDOSE|\bRECTAL|\bSRG|\d ?G\b)).*\bGEL\b/],
    ['lyophilisat oral', ['lyophilisat'], /\bLYO(?!.*\bINJ)/], ['sachet', ['sachet'], /\bSACHET/], ['ampoule buvable', ['ampoule', 'ml'], /\bBUV\b.*\bAMP|\bAMP.*\bBUV\b/], ['solution buvable', ['goutte', 'ml', 'mg', 'dose'], /\b(SOL|SUSP|SIROP)\b.*\bBUV|\bSIROP\b/],
    ['solution filmogène', ['application'], /\bFILMOG[EÈ]NE/], ['suspension injectable', ['ampoule', 'ml', 'mg', 'injection', 'seringue préremplie', 'seringue', 'flacon', 'stylo', 'dose', 'unité'], /\bSUSP\b.*\bINJ/], ['solution injectable', ['ampoule', 'ml', 'mg', 'injection', 'seringue préremplie', 'seringue', 'flacon', 'UI', 'stylo', 'dose', 'unité'], /\bINJ\b|\bSERPRR|\bSERINGUE|\bSRG\b/], ['dispositif transdermique', ['dispositif'], /\bDISPOSITIF|\bPATCH/], ['suppositoire', ['suppositoire'], /\bSUPPO/],
    ['pastille', ['pastille'], /\bPASTIL/], ['gomme à mâcher', ['gomme'], /\bGOMME/], ['collyre', ['goutte', 'unidose'], /\bCOLLYRE/], ['aérosol ou poudre à inhaler', ['bouffée', 'dose', 'unidose'], /\bAEROSOL|\bINHAL|\bNEBUL/], ['crème, gel ou pommade', ['application'], /\bCREME|\bPOMMADE|\bMOUSSE\b|\bGEL\b/]
  ];
  var MESURES = { MG: 'mg', G: 'g', 'µG': 'µg', MCG: 'µg', UI: 'UI', MMOL: 'mmol', MEQ: 'mEq', '%': '%' };
  /** Raisons de relire une ligne ; `non` : la posologie n'est pas comprise ; `relire` : comprise, avec un point à regarder. */
  var RAISONS = {
    'posologie-absente': ['non', 'aucune posologie lue'], quantite: ['non', 'quantité non comprise'], unite: ['non', 'unité inconnue'], rythme: ['non', 'moments ou horaires non compris'], suite: ['non', 'fin de la phrase non comprise'], 'sans-titre': ['non', 'nom de la prescription introuvable'], reste: ['non', 'texte resté après les mentions datées'],
    composants: ['non', 'mélange de plusieurs produits'], perfusion: ['non', 'administration sur une durée'], 'injection-lente': ['relire', 'injection faite en quelques minutes'], 'quantite-variable': ['non', 'quantité variable'],
    'sans-horaire': ['relire', 'ni heure ni moment dans le DPI'], relatif: ['relire', 'heure comptée depuis la prescription (H0)'], condition: ['relire', 'moment ou rythme fixe, et condition qui demande l’avis du médecin'], consigne: ['relire', 'consigne avec un nombre, une étape ou une exception'],
    continu: ['relire', 'en continu, sans heure dans le DPI'], dosage: ['relire', 'dosage non compris'], titre: ['relire', 'nom du produit à vérifier'], motif: ['relire', 'motif écrit sans « si » : probablement si besoin, à confirmer'], parties: ['relire', 'deux prescriptions en une, reliées par « ET »'], 'fin-partie': ['relire', 'date de fin écrite pour l’autre partie seulement'], 'besoin-ajout': ['relire', 'si besoin en plus des prises fixes : le maximum les compte-t-il ?'], dosages: ['relire', 'deux dosages écrits, aucun choisi'], forme: ['relire', 'forme non reconnue'], 'forme-unite': ['relire', 'forme et unité de prise différentes'], 'mise-en-page': ['relire', 'mise en page inattendue'], coupee: ['relire', 'coupée par un changement de page'], evenement: ['relire', 'mention datée inconnue'], champs: ['relire', 'liste des rubriques du DPI coupée : consigne à relire'], signe: ['relire', 'signe illisible (« ¿ ») dans la consigne'], examen: ['relire', 'examen, recopié sans être interprété']
  };
  var JOURS = { lun: 'lundi', mar: 'mardi', mer: 'mercredi', jeu: 'jeudi', ven: 'vendredi', sam: 'samedi', dim: 'dimanche' };
  function sansAccent(s) { return String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); }
  /** Apostrophe perdue par le document (« d¿intensité »), retours à la ligne du DPI, espaces. */
  function propre(s) { return String(s).replace(/<br\s*\/?>/gi, ' ').replace(/&gt;/g, '>').replace(/&lt;/g, '<').replace(/&amp;/g, '&').replace(/(\p{L})¿(?=\p{L})/gu, '$1’').replace(/\s+/g, ' ').trim(); }
  function unite(u) { var n = sansAccent(u).replace(/\(s\)$/, '').trim(); return UNITES[n] || UNITES[n.replace(/s$/, '')] || UNITES[n.replace(/s\b/g, '')] || ''; }
  function nombre(t) { var f = /^(\d+)\/(\d+)$/.exec(t); return f ? (+f[2] ? +f[1] / +f[2] : NaN) : parseFloat(String(t).replace(',', '.')); }
  function heure(h, m) { return +h < 24 && +(m || 0) < 60 ? String(+h).padStart(2, '0') + ':' + String(+(m || 0)).padStart(2, '0') : ''; }

  /** Une seconde posologie (« … 2 cpr, soir ») restée dans la consigne : la phrase n'est pas comprise en entier. */
  function secondePrise(t) { var re = /(?:^|\s)\d+(?:[.,\/]\d+)? ?([\p{L}µ]+), ?(?:à \d|matin|midi|go[ûu]ter|soir|coucher|nuit|r[ée]veil)/giu, m; while ((m = re.exec(t))) if (unite(m[1])) return true; return false; }

  // ---- Posologie écrite en phrase
  // Condition à faire préciser par le médecin : absence, échec, vomissements, seuil d'une mesure. Un refus de traitement n'en est pas une
  // (décision du porteur, 29 décembre 2026) : la prise est proposée, à donner si le patient refuse
  var AUTRE_CONDITION = /absen|impossib|echec|inefficac|vomi|mmhg|[<>]=? ?\d|si (?:le |la |les )?(?:ta|pas (?:<|>)|fc|pouls|tension|glycemie|dextro|poids)(?![a-z])/;
  // Nombres d'une condition ou d'un geste, sans rapport avec la dose : durée d'un geste, échelle de douleur, seuil de fièvre, jours sans selles
  var SANS_DOSE = /(?:environ|pendant) \d+ ?(?:minutes?|min|mn)(?!\p{L})|\((?:EVA|EN)(?: ou EN)? entre \d+ et \d+\)|hyperthermie (?:> ou = à|>=?|≥) ?\d+(?:[.,]\d+)? ?[°·ºo]? ?C?(?!\p{L})|(?<=pas de selles )depuis (?:plus de )?\d+ (?:jours?|h)(?!\p{L})|\(à ne pas dispenser par l.établissement\)|gélules? ouvrables? si besoin(?!\p{L})|ne (?:pas|jamais) (?:l.)?administrer avec du jus de pamplemousse/giu;
  var SYMPTOME = /^(?:douleurs?|insomnie|anxiete|angoisses?|agitation|nausees?|fievre|constipation|cephalees?)(?![a-z])/;
  /** « Voie orale : 1 cpr, à 8h, 2 cpr, à 20h, à partir du 23/12/2026 20h, si douleur » → ce qui en est compris, et `raisons`. */
  function lirePosologie(texte) {
    var s = propre(texte), r = { voie: '', prises: [], jours: '', semaine: [], duree: '', debut: null, fin: null, prevu: false, intervalle: 0, max: null, port: 0, parJour: 0, toutes: 0, relatifs: [], siBesoin: false, sousCondition: false, consigne: '', mentions: [], raisons: [] }, m, prise = null, bloque = false;
    // Mentions de la pharmacie collées à la fin de la phrase : elles ne sont pas une consigne
    s = s.replace(/[\s,;]*(?:(Dispensé par la pharmacie|Non dispensé par l.établissement)|(\(Seringue\)))(?=\s*(?:$|[,;(]|Dispensé|Non dispensé))/giu, function (t, a, b) { r.mentions.push(a || b); return ''; }).trim();
    function dire(x) { if (r.raisons.indexOf(x) < 0) r.raisons.push(x); }
    function prendre(re) { m = re.exec(s); if (m) s = s.slice(m[0].length); return m; }
    function borne(d, x) { return { date: d, a: x ? x.toLowerCase() : '' }; }
    function quand(x) { if (!prise) { dire('rythme'); return; } prise.quand.push(x); }
    function suiteHeures() { return !!prise && prise.quand.length > 0 && !!prise.quand[prise.quand.length - 1].h; }
    if (!s) { dire('posologie-absente'); return r; }
    if (prendre(/^Voies? ([^:]{2,40}?) ?: ?/i)) r.voie = m[1].toLowerCase();
    var FIN = '(?=\\s*(?:[,;.]|$))', INSTANT = '(?: (?:à )?(' + MOMENT.slice(1, -1) + '|\\d{1,2}h(?:\\d{2})?|\\d{1,2}:\\d{2})(?: \\d{1,2}h(?:\\d{2})?)?)?(?![\\p{L}\\d])';
    var reDuree = new RegExp('^(?:pendant )?(\\d+) ?(jours?|j|mois|semaines?|ans?)' + FIN, 'iu'), reMoment = new RegExp('^(?:(?:et|le|au) )?' + MOMENT + '(?=\\s*(?:[,;.]|$)| et )', 'iu'), reHeure = /^(?:et )?(à )?(\d{1,2}) ?h ?(\d{2})?(?=\s*(?:[,;.]|$)| et )/iu;
    var reEntre = new RegExp('^du ' + DATE + INSTANT + ' au ' + DATE + INSTANT, 'iu'), reDepuis = new RegExp('^(prévu )?à partir du ' + DATE + INSTANT, 'iu'), reLe = new RegExp('^le ' + DATE + INSTANT, 'iu'), dates = false;
    while (s && !dates && !bloque) {
      if (prendre(/^[\s,;]+/)) continue;
      if (prendre(reEntre)) { r.debut = borne(m[1], m[2]); r.fin = borne(m[3], m[4]); dates = true; }
      else if (prendre(reDepuis)) { r.prevu = !!m[1]; r.debut = borne(m[2], m[3]); dates = true; }
      else if (prendre(reLe)) { r.debut = borne(m[1], m[2]); r.fin = borne(m[1], m[2]); dates = true; }
      else if (prendre(/^intervalle entre (?:2|deux) prises ?: ?(\d+) ?(?:minutes|min|mn)(?: ?\(mini\))?(?![\p{L}\d])/iu)) { r.intervalle = +m[1] / 60; r.siBesoin = true; if (+m[1] % 15) dire('rythme'); }
      else if (prendre(/^intervalle entre (?:2|deux) prises ?: ?(\d+(?:[.,]\d+)?) ?h(?:eures?)?(?: ?\(mini\))?(?![\p{L}\d])/iu)) { r.intervalle = nombre(m[1]); r.siBesoin = true; }
      else if (prendre(/^dose max(?:\.|imale)?(?: cumulée)? ?: ?(\d+(?:[.,]\d+)?) ?([^\/,;\d]+?) ?\/ ?(\d+) ?h(?:eures?)?(?![\p{L}\d])/iu)) { r.max = { q: nombre(m[1]), unite: unite(m[2]), dit: m[2].trim(), heures: +m[3] }; if (!r.max.unite) dire('unite'); }
      else if (prendre(/^(\d+) ?j ?\/ ?(\d+)(?!\d)/i)) r.jours = m[1] + ' jour' + (+m[1] > 1 ? 's' : '') + ' sur ' + m[2];
      else if (prendre(/^(?:1|un) jour sur (\d+|deux|trois)(?![\p{L}\d])/iu)) r.jours = '1 jour sur ' + ({ deux: 2, trois: 3 }[m[1].toLowerCase()] || m[1]);
      else if (prendre(/^tous les (\d+) ?(?:jours|j)(?![\p{L}\d])/iu)) r.jours = '1 jour sur ' + m[1];
      else if (prendre(/^toutes les (\d+) ?h(?:eures)?(?![\p{L}\d])/iu)) r.toutes = +m[1];
      else if (prendre(/^(?:(\d+) fois )?par jour(?![\p{L}\d])/iu)) r.parJour = +(m[1] || 1);
      else if (prendre(/^(lun|mar|mer|jeu|ven|sam|dim)\.(?=\s*(?:[,;]|$))/i)) r.semaine.push(JOURS[m[1].toLowerCase()]);
      else if (prendre(/^toutes les heures(?![\p{L}\d])/iu)) r.toutes = 1;
      else if (prendre(/^(?:les? )?(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)s?(?![\p{L}\d])/iu)) r.semaine.push(m[1].toLowerCase());
      else if (prendre(/^(?:à )?H ?\+? ?(\d+)(?=\s*(?:[,;.]|$))/)) r.relatifs.push(+m[1]);
      else if (prendre(reDuree)) r.duree = m[1] + ' ' + (/^j/i.test(m[2]) ? 'jour' + (+m[1] > 1 ? 's' : '') : m[2].toLowerCase());
      else if (prendre(reMoment)) quand({ m: MOMENTS[sansAccent(m[1])] });
      // « à 8h, 20h » : une heure seule n'est lue qu'à la suite d'une autre ; ailleurs, « 20h » peut être une durée
      else if ((/^(et )?à /i.test(s) || suiteHeures()) && prendre(reHeure)) { m[4] = heure(m[2], m[3]); if (m[4]) quand({ h: m[4] }); else { dire('rythme'); bloque = true; } }
      // Soins et surveillances seulement : « 1 soin en continu », « 1 soin sur 30mn, à 8h30, prise unique »
      else if (!prise && prendre(/^(\d+) (soin|suivi)s? en continu(?=\s*(?:[,;.]|$))/iu)) { prise = { q: +m[1], unite: m[2].toLowerCase(), dit: m[2], quand: [] }; r.prises.push(prise); r.continu = true; dire('continu'); }
      else if (prise && /^(soin|suivi)$/.test(prise.unite) && prendre(/^prise unique(?=\s*(?:[,;.]|$))/iu)) r.unique = true;
      else if (prendre(/^si besoin(?![\p{L}\d])/iu)) r.siBesoin = true;
      else if (prendre(/^(\d+\/\d+|\d+(?:[.,]\d+)?)(?: ?(?:à|ou|-) ?(\d+(?:[.,]\d+)?))? ?(µ?[^\s,;:.()\d][^,;:()\d]*?)(?= sur \d|\s*(?:[,;(]|$))/u)) {
        // Après une première prise, seule une unité connue ouvre une nouvelle quantité : « 2 heures avant » n'en est pas une
        if (prise && !unite(m[3])) { s = m[0] + s; bloque = true; break; }
        prise = { q: nombre(m[1]), unite: unite(m[3]), dit: m[3].trim(), quand: [] }; r.prises.push(prise);
        if (m[2]) { prise.max = nombre(m[2]); dire('quantite-variable'); } if (!prise.unite) dire('unite'); if (!(prise.q > 0)) dire('quantite');
        if (prendre(/^ sur (\d+(?:[.,]\d+)?) ?(h|min|mn)(?![\p{L}\d])(?: en ([\p{L} ]{3,40}?)(?=\s*(?:[,;]|$)))?/iu)) {
          // Patch gardé 24 h : une durée de port, pas une perfusion (0.190.0)
          if (/transdermique|percutan/i.test(r.voie) && prise.unite === 'dispositif' && /^h/i.test(m[2]) && nombre(m[1]) % 1 === 0 && (!m[3] || /^continu$/i.test(m[3]))) { r.port = nombre(m[1]); continue; }
          var court = /^m/i.test(m[2]); r.sur = m[1] + ' ' + (court ? 'min' : 'h') + (m[3] ? ', ' + m[3] : '');
          // Injection dans un muscle ou sous la peau, en quelques minutes : une injection, pas une perfusion ; la durée reste dite
          // Bouffée inhalée en une minute ou deux : la durée du geste, dite sans être une perfusion
          if (court && nombre(m[1]) <= 15 && /inhal/i.test(r.voie) && prise.unite === 'bouffée') continue;
          dire(court && nombre(m[1]) <= 15 && !m[3] && /intramusculaire|sous[- ]cutan/i.test(r.voie) ? 'injection-lente' : 'perfusion');
        }
      } else bloque = true;
    }
    r.consigne = s.replace(/^[\s,;.]+/, '');
    if (!r.prises.length) dire('quantite');
    var fixes = r.prises.some(function (p) { return p.quand.length; }), rythme = fixes || r.parJour || r.toutes || r.relatifs.length || r.siBesoin || r.continu || r.port;
    // Une quantité sans moment, à côté d'une autre qui en a : rien ne dit quand la donner
    if (r.prises.length > 1 && r.prises.some(function (p) { return !p.quand.length; })) dire('rythme');
    // Une phrase sans date, ou dont les mots avant la date ne sont pas compris, n'est pas comprise en entier
    if (bloque && !dates && !(r.relatifs.length || /^(si|en cas)(?![\p{L}])/iu.test(r.consigne))) dire(rythme ? 'suite' : 'rythme');
    var selon = /^(si|en cas|sur demande)(?!\p{L})/iu.test(r.consigne);
    // « goûter, si anxiété » : deux données, le moment et la condition (décision du porteur, 29 décembre 2026). La prise reste proposée à ce
    // moment, à donner seulement si la condition est remplie. Avec un intervalle ou un maximum en plus, le médecin tranche
    if (fixes && (selon || r.siBesoin)) { if (!r.parJour && !r.relatifs.length && !r.intervalle && !r.max && r.prises.length === 1 && !AUTRE_CONDITION.test(sansAccent(r.consigne))) r.sousCondition = true; else dire('condition'); }
    else if (selon) { if (r.parJour || r.relatifs.length || r.port) dire('condition'); else r.siBesoin = rythme = true; }
    if (!rythme && r.prises.length) dire('rythme');
    if (new RegExp('(?:à partir|\\bdu |\\bau )\\s*' + DATE).test(r.consigne) || secondePrise(r.consigne)) dire('suite');
    // Une condition plus loin dans la phrase (« …, si refus ») change ce qui est à faire ; les premières « si … » sont l'indication
    var libre = r.consigne.replace(SANS_DOSE, ' '), reste = libre; while (/^(?:si|en cas)(?!\p{L})[^,;.]*/iu.test(reste) && reste) reste = reste.replace(/^(?:si|en cas)(?!\p{L})[^,;.]*[,;.]?\s*/iu, '');
    if (/(?:^|[^\p{L}])(?:si|en cas)(?!\p{L})/iu.test(reste)) dire('consigne');
    // « environ 30 minutes » : la durée d'un geste, pas une dose ni une étape
    if (r.consigne && /\d|(?:^|[^\p{L}])(puis|sauf|ensuite|maxi?|maximum|arr[êe]t\p{L}*|augment\p{L}*|dimin\p{L}*|remplac\p{L}*|altern\p{L}*|relais|jusqu\p{L}*|ne pas)(?!\p{L})/iu.test(libre)) dire('consigne');
    if (SYMPTOME.test(sansAccent(r.consigne)) && !r.siBesoin) dire('motif');
    if (r.parJour && !fixes) dire('sans-horaire'); if (r.relatifs.length) dire('relatif');
    r.rythme = r.port && !fixes ? 'patch' : fixes ? (r.prises.some(function (p) { return p.quand.some(function (q) { return q.h; }); }) ? 'heures' : 'moments') : r.siBesoin ? 'besoin' : r.toutes ? 'toutes' : r.relatifs.length ? 'relatif' : r.parJour ? 'jour' : r.continu ? 'continu' : '';
    return r;
  }

  var GALENIQUE = /(^|\s)(CPR?|GELULE|SACHET|SOL|SUSP|INJ|BUV|AMP|FL|PDR|CREME|PATCH|COLLYRE|SUPPO|SIROP|DISPOSITIF|LYOC?|PASTILLE|GOMME)(\s|$)/;
  /** « X 25 MG CPR X 25 MG CPR » : le nom écrit deux fois, au bas d'une page et en haut de la suivante, n'en fait qu'un (0.190.0). */
  function sansDouble(t) { var m = propre(t).split(' '), k = m.length / 2; return k >= 1 && k % 1 === 0 && m.slice(0, k).join(' ') === m.slice(k).join(' ') && /\d|\p{L}{3}/u.test(m.slice(0, k).join(' ')) ? m.slice(0, k).join(' ') : t; }
  function complement(r, titre) { r.dosages = []; r.nom = propre(titre).toUpperCase(); r.marque = ''; r.complement = true; r.raisons = r.raisons.filter(function (z) { return z !== 'dosage'; }); }
  /** Écritures des mesures ramenées à une seule : « IU », « UI ANTIXA » et « U/ML » d'une insuline → UI ; « UG », « µg » → MCG. Rien n'est converti. */
  function mesuresEcrites(t) {
    var r = t.replace(/(\d ?)(?:[Μµ]G|UG)(?![A-ZÀ-Ÿ])/g, '$1MCG').replace(/(\d ?)IU(?![A-ZÀ-Ÿ])/g, '$1UI').replace(/(\d ?UI) ANTI-?XA(?= ?\/)/g, '$1');
    return /\bINSULINE/.test(r) ? r.replace(/(\d ?)U(?= ?\/ ?ML)/g, '$1UI') : r;
  }
  var RESTE = /\d ?(?:M ?UI|UI|U|MG|MCG|G|MMOL|MEQ|%)(?![A-ZÀ-Ÿ\d])/, TOPIQUE = /(?:^|[\s,])(?:TUBE|TB|POT|CREME|POMMADE|GEL|MOUSSE|LOTION)(?![A-ZÀ-Ÿ])/, CONTENANT = /^[\s,.]*(?:(?:TUBE|TB|T|FL|FLAC|FLACON|POT|SACHET|DOSE|BOITE|BTE|PDR|CREME|POMMADE|GEL|LOTION|OPH[A-Z]*|VAGINALE?|BUCCALE?|DERM[A-Z]*|NASALE?)[\s,.]*)+$/;
  // ---- Nom du produit : dosage, mesure et forme séparés
  function lireProduit(titre) {
    var t = propre(titre).toUpperCase(), marque = (/\(([^)]{2,40})\)/.exec(t) || [])[1] || '', entier = t.replace(/\([^)]*\)?/g, ' ').replace(/\s+/g, ' ').trim(), nu = mesuresEcrites(entier), r = { nom: entier, marque: marque, dosages: [], forme: '', unites: [], raisons: [] }, m;
    var re = /(^|[\s\/+])((?:\d{1,3}(?: \d{3})+(?= ?UI))|\d+(?:[.,]\d+)*) ?(MG|MCG|µG|G|UI|MMOL|MEQ|%)(?![A-ZÀ-Ÿ])(?: ?\/ ?(\d+(?:[.,]\d+)?)? ?(ML|H|G|DOSE)(?![A-ZÀ-Ÿ]))?/g, debut = -1, precedent = 0, douteux = false;
    while ((m = re.exec(nu))) {
      var v = m[2], avant = nu.slice(0, m.index + m[1].length);
      if (debut < 0) debut = m.index;
      // « 4 G/0,5 G » : deux substances, pas une dose pour 0,5 g ; « 25.000 UI/100 G » reste rapporté au poids du produit
      if (m[5] === 'G' && m[4] && !/^10{1,2}$/.test(m[4]) && !(m[4] === '1' && m[3] !== 'G')) { re.lastIndex = nu.indexOf('/', m.index + m[1].length + m[2].length); m[4] = m[5] = undefined; }
      // « 0,05 % POMMADE TUBE 15 G » : le contenu du tube n'est pas un dosage
      var entre = nu.slice(precedent, m.index + m[1].length); if (m[3] === 'G' && !m[5] && (TOPIQUE.test(entre) || (r.dosages.length && CONTENANT.test(entre)))) continue;
      // « 80.000 UI » : des milliers ; « 1.250 MG » peut se lire de deux façons ; « 80/400 MG », « 80.000 OU 100.000 » : non tranché
      if (/^\d{1,3}([.,]\d{3})+$/.test(v) && v[0] !== '0') { if (m[3] === 'UI') v = v.replace(/[.,]/g, ''); else douteux = true; } else if (/[.,].*[.,]/.test(v)) douteux = true;
      if (/\d ?\/ ?$/.test(avant) || /\bOU $/.test(avant) || /^ OU \d/.test(nu.slice(re.lastIndex)) || (/\d $/.test(avant) && /^\d{3}(?!\d)/.test(v) && !/^\d+ /.test(v))) douteux = true;
      r.dosages.push({ s: nu.slice(precedent, m.index).replace(/(?:[\s\/+,]|\s-|^-)+$/, '').replace(/^[\s\/+,]+/, ''), v: nombre(v.replace(/ /g, '')), mesure: MESURES[m[3]], par: m[5] ? (m[4] ? m[4].replace('.', ',') + ' ' : '') + ({ ML: 'ml', H: 'h', G: 'g', DOSE: 'dose' })[m[5]] : '' }); precedent = re.lastIndex;
    }
    if (debut > 0) { r.nom = nu.slice(0, debut).replace(/(?:[\s\/+,]|\s-)+$/, ''); r.suite = nu.slice(debut).replace(re, ' ').replace(/\s+/g, ' ').trim(); }
    // « A / B 600 MG/300 MG », « A+B 37,5/325 MG » : autant de dosages que de substances, dans l'ordre écrit (0.192.0)
    var groupe = debut > 0 && !/\bOU \d/.test(nu) && /^(.*?[^\d\s,.\/+-])\s*,? (\d+(?:[.,]\d+)?(?: ?\/ ?\d+(?:[.,]\d+)?)+) ?(MG|MCG|G)(?![A-ZÀ-Ÿ])(?! ?\/)/.exec(nu), subst = (groupe ? groupe[1] : debut > 0 ? nu.slice(0, debut) : '').split(/\s*[\/+:]\s*/).map(function (z) { return z.replace(/[\s,]+$/, '').trim(); });
    if (groupe && subst.length > 1 && subst.every(function (z) { return /[A-Z]{3}/.test(z); }) && groupe[2].split('/').length === subst.length && !/\d{1,3}[.,]\d{3}(?!\d)/.test(groupe[2])) {
      douteux = false; r.dosages = groupe[2].split('/').map(function (v, i) { return { s: subst[i], v: nombre(v.trim()), mesure: MESURES[groupe[3]], par: '' }; });
    } else if (r.dosages.length > 1 && subst.length === r.dosages.length && subst.every(function (z) { return /[A-Z]{3}/.test(z); }) && r.dosages.slice(1).every(function (d) { return !d.s; }) && r.dosages.every(function (d) { return !d.par; })) r.dosages.forEach(function (d, i) { d.s = subst[i]; });
    if (r.dosages.length > 1) r.nom = r.dosages.map(function (d) { return d.s; }).filter(Boolean).join(' / ');   // association : une substance devant chaque dosage
    // « 80.000 OU 100.000 UI » : les deux sont gardés, aucun n'est choisi
    var ou = /(^|\s)(\d{1,3}(?:[. ]\d{3})+|\d+(?:,\d+)?) ?(MG|µG|MCG|G|UI)? OU (\d{1,3}(?:[. ]\d{3})+|\d+(?:,\d+)?) ?(MG|µG|MCG|G|UI)(?![A-ZÀ-Ÿ\/])(?! ?\/)/.exec(nu);
    // Hors UI, « 1.250 » se lit de deux façons : rien n'est retenu
    if (ou && nu.split(' OU ').length === 2 && (ou[5] === 'UI' || !/\./.test(ou[2] + ou[4])) && (!ou[3] || ou[3] === ou[5] || ou[5] !== 'UI')) {
      var valeur = function (v) { return nombre(v.replace(/[. ](?=\d{3})/g, '')); };
      r.alternatives = [[ou[2], ou[3] || ou[5]], [ou[4], ou[5]]].map(function (z) { return { s: '', v: valeur(z[0]), mesure: MESURES[z[1]], par: '' }; });
      r.nom = nu.slice(0, ou.index).trim() || nu; r.suite = nu.slice(ou.index + ou[0].length).trim(); r.dosages = [];
    } else if (douteux || (r.dosages.length && RESTE.test(r.nom))) { r.dosages = []; r.nom = entier; }   // une mesure restée dans le nom : un dosage manque
    // Complément nutritionnel : poids, calories et protéines restent dans le nom, car il existe plusieurs formats (porteur, 29 décembre 2026)
    var nutrition = /\d ?KCAL|\bPROT[EÉ]INE/.test(t); if (nutrition) complement(r, t);
    // « 11,25 MG … SRG 1 ML » : une seringue préremplie, son contenu dans ce volume
    var srg = /\bSRG (\d+(?:[.,]\d+)?) ?ML\b/.exec(nu); if (srg && r.dosages.length === 1 && !r.dosages[0].par) r.dosages[0].par = srg[1].replace('.', ',') + ' ml';
    // Association : un nom qui contient une forme, ou deux fois le même, est mal séparé
    var noms = r.dosages.map(function (d) { return d.s; }); if (r.dosages.length > 1 && noms.some(function (n, i) { return !/[A-Z]{3}/.test(n) || GALENIQUE.test(n) || noms.some(function (z, j) { return j !== i && (z === n || (' ' + z + ' ').indexOf(' ' + n + ' ') >= 0); }); })) r.raisons.push('titre');
    // « 80.000 OU 100.000 UI » : le livret nomme ainsi le produit (porteur, 29 décembre 2026) ; pour une autre mesure, à relire
    if (r.alternatives) { if (r.alternatives.some(function (z) { return z.mesure !== 'UI'; })) r.raisons.push('dosages'); } else if (!r.dosages.length && !nutrition) r.raisons.push('dosage');
    var f = nutrition && /\bCREME|\bCRÈME/.test(t) ? ['crème hyperprotéinée', ['pot']] : FORMES.filter(function (x) { return x[2].test(nu); })[0]; if (f) { r.forme = f[0]; r.unites = f[1]; } else r.raisons.push('forme');
    return r;
  }

  // ---- Soin ou surveillance : nom, champs de saisie du DPI, consigne (0.192.0)
  /**
   * Le DPI écrit entre crochets, après le nom, les champs à remplir lors du soin ; trop longue, la liste se coupe et sa fin passe en tête de la
   * consigne, jusqu'au « ] ». Rend { nom, champs, texte (la phrase sans cette fin), coupee (fin introuvable) }.
   */
  function lireSoin(titre, texte) {
    var t = propre(titre), s = propre(texte), i = t.indexOf('['), r = { nom: t, champs: '', texte: s, coupee: false }; if (i < 0) return r;
    var j = t.indexOf(']', i); r.nom = propre(t.slice(0, i) + ' ' + (j < 0 ? '' : t.slice(j + 1))) || t; r.champs = t.slice(i + 1, j < 0 ? t.length : j).trim(); if (j >= 0) return r;
    // La fin de la liste suit la date, jamais avant : « …, à partir du 20/12/2026 matin, , Odeur , Avis]consigne »
    var k = s.indexOf(']'), c = lirePosologie(s).consigne, d = c ? s.lastIndexOf(c) : -1;
    if (k < 0 || d < 0 || k < d || s.slice(d, k).indexOf('[') >= 0) { r.coupee = !!c; return r; }
    r.champs = propre(r.champs + ' , ' + s.slice(d, k)); r.texte = propre(s.slice(0, d) + s.slice(k + 1)); return r;
  }
  /** Consigne en étapes : les puces du DPI arrivent en « ¿ » ; la précision du nom, répétée à la fin, est retirée. Les mots restent ceux du DPI. */
  function etapes(consigne, nom) {
    var dit = (/\(\s*:\s*([^()]+?)\s*\)/.exec(nom) || [])[1], c = consigne;
    if (dit && sansAccent(c).slice(-dit.length - 3) === ' : ' + sansAccent(dit)) c = c.slice(0, -dit.length - 3).trim();
    return c.replace(/(^|\s*)(?:^|\s)¿\s+(?=\p{L})/gu, '\n- ').trim();
  }

  // ---- Document
  var ENTETE = /^A (faire|administrer) le|^Valid[ée]e? par$/i, MENTION = /^(Dispensé par la pharmacie|Non dispensé|M[ée]dicament [ée]crasable|M[ée]dicament non [ée]crasable|Ne pas [ée]craser|Demandé le|Au plus tard le|\(Seringue\)|\(en cours\)|\(termin[ée]e\))/i;
  var EVENEMENT = new RegExp('^((?:Prescription|Planification)(?: [\\p{L}’\']+){0,5}|(?:Arr[êe]t|Suspen|Annul|Repri|Modifi|Valid|Renouvel|Sign|Termin)\\p{L}*(?: [\\p{L}’\']+){0,3}|\\p{Lu}\\p{Ll}+(?: d[’\']ordonnance)?) (?:le|depuis le|à partir du) ' + DATE + ' à (\\d{1,2}) ?[h:] ?(\\d{2}) par ?(.*)$', 'iu');
  // « 8h, 10h, 12h… » ou « 10 jours, du… » en début de ligne : la suite d'une phrase, pas une nouvelle posologie
  function debutPosologie(t) { return !/^\d+ ?(h\d*|j|jours?|mois|semaines?|ans?|fois)(?![\p{L}\d])/iu.test(t) && /^(Voies? [^:]{2,40}:|\d+(?:[.,\/]\d+)? ?\p{L}[\p{L}. ]{0,28}(,|;| sur \d|$))/iu.test(t); }
  function texteBouts(l) { var r = '', f = null; l.forEach(function (b) { if (r && !/\s$/.test(r) && !/^\s/.test(b.t) && (b.x - f) / (b.corps || 9) > 0.14) r += ' '; r += b.t; f = b.fin; }); return r.replace(/\s+/g, ' ').trim(); }

  /** Lignes du document : { page, gauche, gras, centre, droite }, la colonne de gauche séparée des colonnes de réalisation. */
  function separer(pages) {
    var limite = 0, r = [];
    function bouts(l) { return [].concat.apply([], l.seg.map(function (s) { return s.bouts || [{ x: s.x, fin: s.x + s.t.length * s.corps * 0.5, t: s.t, corps: s.corps, gras: s.gras }]; })); }
    pages.forEach(function (p) { p.lignes.forEach(function (l) { bouts(l).forEach(function (b) { if (/^\s*A (faire|administrer) le/i.test(b.t) && b.x > 40 * MM && (!limite || b.x < limite)) limite = b.x; }); }); });
    limite = (limite || 69 * MM) - 4;
    pages.forEach(function (p, ip) {
      p.lignes.forEach(function (l) {
        var g = [], d = [], b = bouts(l);
        b.forEach(function (x) { var a = g[g.length - 1]; if (x.x < limite || (a && !d.length && a.gras && x.gras && x.x - a.fin < 0.75 * (x.corps || 9) && !ENTETE.test(x.t.trim()))) g.push(x); else d.push(x); });
        if (!b.length) return;
        var x0 = b[0].x, x1 = b[b.length - 1].fin;
        r.push({ page: ip + 1, y: l.y / MM, x: x0 / MM, gauche: texteBouts(g), gras: g.length > 0 && g.every(function (x) { return x.gras || !x.t.trim(); }), droite: d.map(function (x) { return x.t.trim(); }).filter(Boolean), cases: d.filter(function (x) { return x.t.trim(); }).map(function (x) { return { x: x.x / MM, t: x.t.trim() }; }),
          centre: !g.length && b.every(function (x) { return x.gras; }) && x0 > 40 * MM && Math.abs((x0 + x1) / 2 - p.largeur / 2) < 20 * MM ? texteBouts(b) : '' });
      });
    });
    return r;
  }

  /** Lignes écrites avant les mentions datées : nom de la pharmacie, composants, posologie. */
  function avantEvenements(x) { var i = 0; while (i < x.lignes.length && !EVENEMENT_DEBUT.test(x.lignes[i].t)) i++; return x.lignes.slice(0, i); }
  function phrase(x) { return sansAccent(propre(avantEvenements(x).filter(function (y) { return !MENTION.test(y.t); }).map(function (y) { return y.t; }).join(' '))); }
  /**
   * Phrase entière répétée en haut de la page suivante (0.190.0) : la même prescription, quand les mentions « Prescription créée, signée… » ne
   * sont écrites que d'un côté. Écrites des deux côtés, ce sont deux prescriptions : les deux restent.
   */
  function repetee(a, x) { var p = phrase(a); return !!p && p === phrase(x) && !(avantEvenements(a).length < a.lignes.length && avantEvenements(x).length < x.lignes.length); }
  var HAUT = 27;   // mm : le contenu d'une page commence plus bas
  /** `x`, premier de sa page et de même nom, est-il la suite de `a`, coupé par la page ? Oui, sauf s'il commence par une posologie à lui. */
  function suiteDe(a, x) {
    if (!a || x.titre !== a.titre || x.categorie !== a.categorie || x.page <= a.pages[a.pages.length - 1]) return false;
    if (!a.lignes.length || repetee(a, x)) return true;
    var l = x.lignes.filter(function (y) { return !MENTION.test(y.t); })[0]; if (!l || !debutPosologie(l.t)) return true;
    // « 2 cpr, à 20h… » : la suite, quand la phrase de départ commence par « Voie … : » et n'est pas finie
    return !/^Voies? /i.test(l.t) && !/^\d+ (suivi|soin)/i.test(l.t) && a.lignes.some(function (y) { return /^Voies? /i.test(y.t); }) && !a.lignes.some(function (y) { return EVENEMENT_DEBUT.test(y.t); });
  }
  var EVENEMENT_DEBUT = /^(Prescription|Planification) \p{L}+/iu;

  /** Lit le document des prescriptions d'un patient. `doc` : résultat de `analyseDpi.pdf.lire`. */
  function lireDocument(doc) {
    var L = separer(doc.lues), r = { sejour: '', du: '', au: '', imprime: '', pages: doc.pages, complet: false, prescriptions: [], horsTexte: [], tableaux: 0, tronque: doc.lues.length < doc.pages }, cat = '', p = null, ouvert = false, commence = false, prete = false, pageEntete = 0, apresPied = false, enTete = 0, allergies = false, i;
    function nouvelle(l) { p = { categorie: cat, titre: '', lignes: [], faits: [], colonnes: null, page: l.page, pages: [l.page], entete: false, y: l.y }; r.prescriptions.push(p); ouvert = true; }
    function entete(l) { return l.droite.some(function (x) { return ENTETE.test(x) || /A (faire|administrer) le/i.test(x); }); }
    /**
     * Nom de trois lignes ou plus, dont l'en-tête des réalisations est à hauteur des premières : ce qui suit est encore le nom si la posologie
     * arrive avant un autre en-tête (0.190.0).
     */
    function finDuNom(k) {
      if (!p || !p.entete || p.lignes.length || !p.titre || L[k].page !== p.page || !(L[k].y - (p.yNom || 0) < 6)) return false;
      for (var j = k; j < L.length && L[j].page === p.page; j++) { if (L[j].centre || entete(L[j])) return false; if (L[j].gauche && !L[j].gras) return true; }
      return false;
    }
    for (i = 0; i < L.length; i++) {
      var l = L[i], tout = [l.gauche].concat(l.droite).join(' '), m;
      if ((m = /Imprimé le (\d{2}\/\d{2}\/\d{4} \d{1,2}[:h]\d{2})/.exec(tout))) { r.imprime = r.imprime || m[1]; continue; }
      // L'étoile de la note de bas de page peut être à la même hauteur que la fin du document : ce n'est jamais un nom
      if (l.gauche === '*') l.gauche = '';
      if (/Fin de l.{0,2}historique/i.test([l.gauche, l.centre].concat(l.droite).join(' '))) { r.complet = true; continue; }
      if (/^La quantité administrée ne correspond pas/i.test(l.gauche)) { apresPied = true; continue; }
      if (apresPied && /^prescrite$/i.test(l.gauche)) { apresPied = false; continue; }
      if (/^\*?$/.test(l.gauche) && !l.centre && l.droite.every(function (x) { return x === '*'; })) continue;
      if (/^Page \d+( ?\/ ?\d+)?$/i.test(tout.trim())) continue;
      if (!commence) {
        if ((m = /^Séjour ?: ?(\d+)/i.exec(l.gauche))) r.sejour = m[1];
        if ((m = /du (\d{2}\/\d{2}\/\d{4}) (\d{1,2}[:h]\d{2}) au (\d{2}\/\d{2}\/\d{4}) (\d{1,2}[:h]\d{2})/.exec(tout)) && /historique/i.test(tout)) { r.du = m[1] + ' ' + m[2]; r.au = m[3] + ' ' + m[4]; }
        // Premier tableau : un titre de voie, ou un nom en gras suivi de l'en-tête des réalisations
        prete = l.gras && l.x < 14 && L.slice(i, i + 5).some(entete);
        if (!l.centre && !prete) continue;
        commence = true;
      }
      // Haut d'une page suivante : allergies du patient, répétées ; elles ne sont pas la suite d'une prescription
      if (l.page > 1 && enTete !== l.page && enTete !== -l.page) { enTete = l.page; allergies = false; }
      if (enTete === l.page && l.page > 1) {
        if (l.centre || entete(l) || (l.gauche && l.gras)) enTete = -l.page;
        else if (l.gauche && (allergies || (l.y < HAUT && /^(Allergies?|Aucune allergie)(?!\p{L})/iu.test(l.gauche)))) { allergies = true; if (l.y >= HAUT) r.horsTexte.push(l.gauche); continue; }
      }
      if (l.centre && !entete(l)) { cat = propre(l.centre); p = null; ouvert = false; continue; }
      if (l.gauche && l.gras && !MENTION.test(l.gauche)) {
        if ((!ouvert || !p) && !finDuNom(i)) nouvelle(l);
        p.titre += (p.titre ? ' ' : '') + l.gauche; p.yNom = l.y;
      } else if (l.gauche) {
        // Texte avant tout nom : la suite d'une prescription coupée par la page est rattachée ; sinon il est montré à part
        if (p) { ouvert = false; p.lignes.push({ t: l.gauche, page: l.page, y: l.y }); if (p.pages.indexOf(l.page) < 0) p.pages.push(l.page); } else r.horsTexte.push(l.gauche);
      }
      if (entete(l)) {
        if (p && !p.entete && p.titre) { p.entete = true; r.tableaux++; } else if (l.page === pageEntete || !p) { nouvelle(l); p.entete = true; r.tableaux++; }
        ouvert = false; pageEntete = l.page; if (p && !p.colonnes) p.colonnes = l.cases;
      } else if (l.droite.length) { ouvert = false; if (p) p.faits.push({ page: l.page, y: l.y, cases: l.cases }); }
    }
    // Même nom répété en haut de la page suivante : la suite de la même prescription
    var suite = []; r.prescriptions.forEach(function (x) {
      x.titre = sansDouble(x.titre);
      var a = suite[suite.length - 1];
      if (suiteDe(a, x)) { a.lignes = a.lignes.concat(a.lignes.length && repetee(a, x) ? x.lignes.slice(avantEvenements(x).length) : x.lignes); a.faits = a.faits.concat(x.faits); a.colonnes = a.colonnes || x.colonnes; a.pages = a.pages.concat(x.pages); if (a.entete && x.entete) r.tableaux--; a.entete = a.entete || x.entete; } else suite.push(x);
    });
    var au = r.au || r.imprime; r.prescriptions = [].concat.apply([], suite.map(function (x) { return detailler(x, au); }));
    r.ecart = r.tableaux !== suite.length;
    return r;
  }

  /**
   * Colonnes de droite d'un soin ou d'une surveillance (0.189.0) → [{ prevu, valide, qte, commentaire, ecart, doute }]. Une réalisation
   * commence à sa date prévue ; les autres cases, centrées en hauteur, vont à la date la plus proche. `doute` : deux validations pour une
   * même date, ou une case à égale distance de deux dates. `par` : nom écrit dans « Validé par » ; il sert au plan de soins, jamais aux bilans.
   */
  function realisations(faits, colonnes) {
    var X = [69, 91, 120, 141], r = [], INST = /^\d{2}\/\d{2}(?:\/\d{2,4})?(?: |$)/;
    (colonnes || []).forEach(function (c) { var i = /^A (faire|administrer) le/i.test(c.t) ? 0 : /^Valid/i.test(c.t) ? 1 : /^Qt/i.test(c.t) ? 2 : /^Comm/i.test(c.t) ? 3 : -1; if (i >= 0) X[i] = c.x; });
    function colonne(x) { return x > 190 ? 4 : x >= X[3] - 2 ? 3 : x >= X[2] - 2 ? 2 : x >= X[1] - 2 ? 1 : 0; }
    faits.forEach(function (l) { l.cases.forEach(function (c) { if (colonne(c.x) === 0 && INST.test(c.t)) r.push({ page: l.page, y: l.y, prevu: c.t, valide: '', qte: '', commentaire: '', par: '', ecart: false, doute: false }); }); });
    faits.forEach(function (l) {
      var pres = r.filter(function (f) { return f.page === l.page; }).sort(function (a, b) { return Math.abs(a.y - l.y) - Math.abs(b.y - l.y); }), f = pres[0]; if (!f) return;
      l.cases.forEach(function (c) {
        var k = colonne(c.x); if (k === 0) { if (!INST.test(c.t)) f.prevu += ' ' + c.t; return; }
        if (k === 1) return;
        if (pres[1] && Math.abs(Math.abs(pres[1].y - l.y) - Math.abs(f.y - l.y)) < 0.6) f.doute = pres[1].doute = true;
        if (k === 4 || c.t === '*') f.ecart = true;
        else { var n = k === 2 ? 'qte' : 'commentaire'; f[n] = propre(f[n] + ' ' + c.t); }
      });
    });
    // « Validé par » : le nom, puis sa date entre parenthèses, sur deux lignes ou plus ; le bloc entier va à la date prévue la plus proche de son milieu
    // Le nom et la date peuvent être coupés n'importe où (« Mme NOM », « PRENOM (29/12 », « 01:11) ») : la case finit à la parenthèse fermante
    var blocs = [], bl = null, DATEE = /\(?(\d{2}\/\d{2}(?:\/\d{2,4})?(?: \d{1,2}[:h]\d{2})?)\)?/;
    faits.forEach(function (l) { l.cases.forEach(function (c) {
      if (colonne(c.x) !== 1) return;
      if (!bl || bl.page !== l.page || l.y - bl.y1 > 6 || /^(?:Mme|Mr|M\.|Mlle|Dr|Pr) /.test(c.t)) blocs.push(bl = { page: l.page, y0: l.y, y1: l.y, t: '' });
      bl.y1 = l.y; bl.t = propre(bl.t + ' ' + c.t); if (/\)$/.test(bl.t) || (DATEE.test(bl.t) && bl.t.indexOf('(') < 0)) bl = null;
    }); });
    blocs.forEach(function (b) { var m = DATEE.exec(b.t); b.valide = m ? m[1] : ''; b.par = propre(b.t.replace(DATEE, '')); });
    blocs.forEach(function (b) {
      var y = (b.y0 + b.y1) / 2, pres = r.filter(function (f) { return f.page === b.page; }).sort(function (u, v) { return Math.abs(u.y - y) - Math.abs(v.y - y); }), f = pres[0]; if (!f) return;
      if (pres[1] && Math.abs(Math.abs(pres[1].y - y) - Math.abs(f.y - y)) < 0.6) f.doute = pres[1].doute = true;
      // Un bloc à cheval sur deux dates, ou deux validations pour une même date : rien n'est tranché
      var dedans = pres.filter(function (g) { return g.y >= b.y0 - 0.6 && g.y <= b.y1 + 0.6; }); if (dedans.length > 1) dedans.forEach(function (g) { g.doute = true; });
      if (f.valide && b.valide) f.doute = true; else { f.valide = f.valide || b.valide; f.par = propre(f.par + ' ' + b.par); }
    });
    return r;
  }

  /**
   * « 1 cpr, matin…, du … au … ET 1 cpr, goûter, à partir du … » : deux prescriptions en une (0.191.0). Séparées seulement si chaque partie
   * a sa quantité et sa date de début ; sinon la phrase reste entière. La voie, écrite une fois, vaut pour toutes.
   */
  function parties(texte) {
    var l = propre(texte).split(/[\s,;]+ET\s+(?=\d+(?:[.,\/]\d+)? ?[\p{L}µ])/u), v = (/^Voies? [^:]{2,40}?:/i.exec(l[0]) || [])[0]; if (l.length < 2 || !v) return [texte];
    l = l.map(function (t, i) { return i ? v + ' ' + t : t; });
    return l.every(function (t) { var p = lirePosologie(t); return p.debut && p.prises.length; }) ? l : [texte];
  }
  var VERS = { 'réveil': 7, matin: 8, 'matinée': 10, midi: 12, 'goûter': 16, soir: 19, coucher: 21.5, nuit: 23 };
  /** Mentions de fin de tableau : [{ quoi: 'Créée' | 'Planifiée' | 'Signée' | les mots du DPI, date, heure, par }], dans l'ordre du document. */
  function auteurs(x) {
    return x.evenements.map(function (e) { var n = sansAccent(e.quoi); return { quoi: /^prescription creee$/.test(n) ? 'Créée' : /^planification$/.test(n) ? 'Planifiée' : /^prescription signee$/.test(n) ? 'Signée' : e.quoi, date: e.date, heure: e.heure, par: propre(e.par) }; });
  }
  /** Prises du tableau de droite rendues à la partie dont le moment est le plus proche ; sinon à la partie « si besoin », sinon douteuses. */
  function repartir(faits, pl) {
    var r = pl.map(function () { return []; }), besoin = pl.map(function (p) { return p.rythme; }).indexOf('besoin');
    faits.forEach(function (f) {
      var h = / (\d{1,2})[:h](\d{2})/.exec(f.prevu), t = h ? +h[1] + h[2] / 60 : NaN, mieux = -1, d = 1.51;
      pl.forEach(function (p, i) { p.prises.forEach(function (q) { q.quand.forEach(function (z) { var e = Math.abs((z.h ? +z.h.slice(0, 2) + z.h.slice(3) / 60 : VERS[z.m]) - t); if (e < d) { d = e; mieux = i; } }); }); });
      if (mieux < 0) mieux = besoin; if (mieux < 0) { mieux = 0; f = Object.assign({}, f, { doute: true }); } r[mieux].push(f);
    });
    return r;
  }

  /** Lignes d'une prescription → mentions, posologie, évènements datés. Deux posologies sous le même nom donnent deux prescriptions. */
  function detailler(x, au) {
    var blocs = [], b = null, etat = '', n = x.lignes.length, i;
    function bloc() { b = { mentions: [], composants: [], pos: [], posPages: [], ev: [] }; blocs.push(b); etat = 'avant'; } bloc();
    for (i = 0; i < n; i++) {
      var t = propre(x.lignes[i].t), m = EVENEMENT.exec(propre(x.lignes.slice(i, i + 3).map(function (y) { return y.t; }).join(' ')));
      // L'évènement doit commencer sur cette ligne, et la posologie avoir déjà été lue s'il n'est pas d'une sorte connue
      if (m && (/^(Prescription|Planification|Arr|Suspen|Annul|Repri|Modifi|Valid|Renouvel|Sign|Termin)/i.test(m[1]) || b.pos.length) && sansAccent(t).indexOf(sansAccent(m[1].split(' ')[0])) === 0) {
        var par = t.indexOf(' par ') >= 0 ? t.slice(t.indexOf(' par ') + 5) : '', dit = t; b.ev.push({ quoi: m[1], date: m[2], heure: heure(m[3], m[4]), par: par }); etat = 'evenement';
        // Suite de la même mention sur les lignes suivantes, jusqu'au nom compris
        while (i + 1 < n && !EVENEMENT.test(dit)) { dit = propre(dit + ' ' + x.lignes[++i].t); b.ev[b.ev.length - 1].par = (/ par ?(.*)$/.exec(dit) || [0, ''])[1]; }
        continue;
      }
      if ((etat !== 'posologie' || /^(Dispensé par la pharmacie|Non dispensé par l.établissement)$/i.test(t)) && MENTION.test(t)) { b.mentions.push(t); continue; }
      if (/^Composants ?:/i.test(t)) { etat = 'composants'; continue; }
      if (debutPosologie(t) && etat !== 'posologie') { if (etat === 'evenement') bloc(); etat = 'posologie'; }
      else if (etat === 'avant' && !b.pos.length && !/^[-•(]/.test(t)) etat = 'posologie';
      if (etat === 'composants') { if (/^[-•]/.test(t) || !b.composants.length) b.composants.push(t.replace(/^[-•] ?/, '')); else b.composants[b.composants.length - 1] += ' ' + t; }
      else if (etat === 'posologie') { b.pos.push(t); if (b.posPages.indexOf(x.lignes[i].page) < 0) b.posPages.push(x.lignes[i].page); }
      else if (etat === 'evenement') { b.ev[b.ev.length - 1].par = (b.ev[b.ev.length - 1].par + ' ' + t).trim(); if (/\d|[,;:]/.test(t) || t.length > 60) b.reste = true; }
      else b.mentions.push(t);
    }
    var faits = blocs.length === 1 ? realisations(x.faits, x.colonnes) : [];   // deux posologies sous le même nom : rien ne dit à laquelle rattacher une réalisation
    return [].concat.apply([], blocs.map(function (y, k) {
      if (/^examen/i.test(sansAccent(x.categorie)) && !/^\d/.test(y.pos[0] || '')) return { categorie: x.categorie, traitement: false, titre: propre(x.titre), produit: null, mentions: y.mentions, composants: y.composants, faits: faits, lignes: x.lignes, texte: y.pos.join(' '), posologie: lirePosologie(''), evenements: y.ev, page: x.page, rang: k, etat: etatDe({}, y.ev, au), signee: y.ev.some(function (e) { return /sign/i.test(e.quoi); }), raisons: ['examen'], niveau: 'relire' };
      var entier = y.pos.join(' '), l = parties(entier); if (l.length < 2) return une(y, k, entier, faits, null);
      var pl = l.map(lirePosologie), partage = repartir(faits, pl);
      return l.map(function (t, i) { return une(y, k, t, partage[i], { rang: i, entier: propre(entier), autres: pl.filter(function (z, j) { return j !== i; }), pos: pl[i], sur: l.length }); });
    }));
    function une(y, k, texte, faits, part) {
      var pos = lirePosologie(texte), detail = null, soin = /^\d+ (suivi|soin|examen)s?(?!\p{L})/iu.test(texte), traitement = !!pos.voie || (!soin && /voie|injection|perfusion|inhal|traitement|m[ée]dicament/i.test(x.categorie)), seul = y.composants.length === 1 && !!x.titre && sansAccent(y.composants[0]).indexOf(sansAccent(propre(x.titre))) === 0, prod = traitement && (!y.composants.length || seul) ? lireProduit(x.titre) : null;
      if (!traitement) { detail = lireSoin(x.titre, texte); if (detail.texte !== propre(texte)) pos = lirePosologie(detail.texte); pos.consigne = etapes(pos.consigne, detail.nom); }
      // « 1 soin, par jour » : l'IDE choisit l'heure, la phrase est comprise ; « à H0 » seul : une seule fois, à la prescription (0.192.0)
      if (!traitement && pos.rythme === 'jour') pos.raisons = pos.raisons.filter(function (z) { return z !== 'sans-horaire'; });
      if (!traitement && pos.rythme === 'relatif' && pos.relatifs.length === 1 && !pos.relatifs[0] && !pos.jours && /^(1 jour)?$/.test(pos.duree)) { pos.raisons = pos.raisons.filter(function (z) { return z !== 'relatif'; }); pos.uneFois = true; }
      // Soin ou surveillance d'une durée donnée (« 1 soin sur 30 min ») : la durée reste dite, ce n'est pas une perfusion ; « en continu » reste à relire
      if (!traitement && pos.sur && pos.sur.indexOf(',') < 0) pos.raisons = pos.raisons.filter(function (z) { return z !== 'perfusion'; });
      var raisons = pos.raisons.slice(); function dire(z) { if (raisons.indexOf(z) < 0) raisons.push(z); }
      if (detail && detail.coupee) dire('champs'); if (detail && /(^|\s)¿(?=\s|\d|$)/.test(pos.consigne)) dire('signe');
      if (!x.titre) dire('sans-titre'); if (y.reste) dire('reste'); if (y.composants.length && !seul) dire('composants'); if (!x.entete) dire('mise-en-page'); if (y.posPages.length > 1) dire('coupee');
      if (y.ev.some(function (e) { return !/^(Prescription|Planification|Arr|Suspen|Annul|Repri|Modifi|Valid|Renouvel|Sign|Termin)/i.test(e.quoi) && !/d[’']ordonnance/i.test(e.quoi); })) dire('evenement');
      if (prod && /orale/.test(pos.voie) && pos.prises.length && pos.prises.every(function (q) { return q.unite === 'pot'; }) && prod.forme === 'crème, gel ou pommade') { prod.forme = 'crème hyperprotéinée'; prod.unites = ['pot']; complement(prod, x.titre); }
      if (part) {
        dire('parties'); if (!pos.fin && part.autres.some(function (z) { return z.fin; })) dire('fin-partie');
        if (pos.rythme === 'besoin' && part.autres.some(function (z) { return z.rythme !== 'besoin'; })) dire('besoin-ajout');
      }
      if (prod) { prod.raisons.forEach(dire); if (prod.forme && pos.prises.some(function (q) { return q.unite && prod.unites.indexOf(q.unite) < 0; })) dire('forme-unite'); }
      return { categorie: x.categorie, traitement: traitement, titre: propre(x.titre), soin: detail && { nom: detail.nom, champs: detail.champs }, produit: prod, mentions: y.mentions.concat(pos.mentions.filter(function (z) { return y.mentions.indexOf(z) < 0; })), composants: seul ? [] : y.composants, faits: faits, lignes: x.lignes, texte: texte, partie: part ? { rang: part.rang + 1, sur: part.sur, entier: part.entier } : null, posologie: pos, evenements: y.ev, arretPrevu: arret(y.ev) && prevu(arret(y.ev), au) ? arret(y.ev) : null, page: x.page, y: x.y, rang: k, etat: etatDe(pos, y.ev, au), signee: y.ev.some(function (e) { return /sign/i.test(e.quoi); }), raisons: raisons, niveau: raisons.some(function (z) { return RAISONS[z][0] === 'non'; }) ? 'non' : raisons.length ? 'relire' : 'oui' };
    }
  }
  // Heure la plus tardive d'un moment : une prescription n'est dite terminée qu'une fois le moment passé
  var TARD = { matin: '11:59', midi: '14:59', goûter: '17:59', gouter: '17:59', soir: '21:59', coucher: '23:59', nuit: '23:59' };
  function instant(b, tard) { if (!b) return ''; var h = /^(\d{1,2})[h:](\d{2})?$/.exec(b.a), d = b.date.split('/'); return d[2] + '-' + d[1] + '-' + d[0] + ' ' + (h ? heure(h[1], h[2]) : tard ? TARD[b.a] || '23:59' : '00:00'); }
  /** Dernier arrêt (ou suspension, annulation) que rien n'annule ensuite ; une signature après l'arrêt ne fait pas reprendre. */
  function arret(ev) { var r = null; ev.forEach(function (e) { if (/arr[êe]t|annul|suspen/i.test(e.quoi)) r = e; else if (/repri|renouvel/i.test(e.quoi)) r = null; }); return r; }
  /** Arrêt daté d'après la sauvegarde : la prescription est encore en cours. */
  function prevu(e, au) { var m = /^(\d{2}\/\d{2}\/\d{4}) (\d{1,2})[:h](\d{2})/.exec(au || ''); return !!m && instant({ date: e.date, a: e.heure }) > instant({ date: m[1], a: m[2] + ':' + m[3] }); }
  /** État à la date de la sauvegarde : 'arretee', 'terminee', 'avenir', 'encours', ou '' si le document ne permet pas de le dire. */
  function etatDe(pos, ev, au) {
    var a0 = arret(ev); if (a0 && !(prevu(a0, au))) return 'arretee';
    var m = /^(\d{2})\/(\d{2})\/(\d{4}) (\d{1,2})[:h](\d{2})/.exec(au || ''); if (!m || !pos.debut) return '';
    var a = m[3] + '-' + m[2] + '-' + m[1] + ' ' + heure(m[4], m[5]);
    return pos.fin && instant(pos.fin, true) < a ? 'terminee' : instant(pos.debut) > a ? 'avenir' : 'encours';
  }
  /** Le document est-il celui des prescriptions ? (nom donné par le logiciel, avec ou sans accent) */
  function estPrescriptions(chemin) { return /(^|\/)prescriptionsR[ée]alisation[^\/]*\.pdf$/i.test(String(chemin).normalize('NFC')); }
  return { lireDocument: lireDocument, lirePosologie: lirePosologie, lireProduit: lireProduit, lireSoin: lireSoin, auteurs: auteurs, etapes: etapes, estPrescriptions: estPrescriptions, unite: unite, RAISONS: RAISONS, UNITES: UNITES, FORMES: FORMES };
});
