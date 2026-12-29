// SPDX-License-Identifier: EUPL-1.2
/*
 * Sauvegarde du DPI entièrement fictive (0.171.0), rangée comme celle que lit lecture-dpi.js : unité « PSY FICTIF », patients de
 * l'Unité 1 du jeu de démonstration (un lit changé, un patient absent), une entrée et des documents très courts. Sert à la
 * démonstration et aux essais. Chargé à la demande, avec le jeu de démonstration (chargement.js).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else (root.SIC = root.SIC || {}).demoDpi = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var enc = new TextEncoder(), J = 864e5;
  function p2(n) { return String(n).padStart(2, '0'); }
  function jour(t) { var d = new Date(t); return p2(d.getDate()) + '/' + p2(d.getMonth() + 1) + '/' + d.getFullYear(); }
  function heure(t) { var d = new Date(t); return jour(t) + ' ' + p2(d.getHours()) + ':' + p2(d.getMinutes()) + ':00'; }
  function js(v) { return JSON.stringify(v).replace(/[\u0080-\uffff]/g, function (c) { return '\\u' + ('000' + c.charCodeAt(0).toString(16)).slice(-4); }); }
  /** PDF d'une page, texte simple sans accent. */
  function pdf(lignes) {
    var corps = 'BT /F1 11 Tf 50 790 Td 16 TL ' + lignes.map(function (l) { return '(' + l.normalize('NFD').replace(/[^\x20-\x7e]/g, '').replace(/([\\()])/g, '\\$1') + ') Tj T*'; }).join(' ') + ' ET';
    var o = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>', '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>', '<< /Length ' + corps.length + ' >>\nstream\n' + corps + '\nendstream', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
    var t = '%PDF-1.4\n', pos = [];
    o.forEach(function (x, i) { pos.push(t.length); t += (i + 1) + ' 0 obj\n' + x + '\nendobj\n'; });
    var x = t.length;
    return t + 'xref\n0 6\n0000000000 65535 f \n' + pos.map(function (n) { return String(n).padStart(10, '0') + ' 00000 n \n'; }).join('') + 'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n' + x + '\n%%EOF';
  }
  /** PDF de plusieurs pages, textes placés [x mm, y mm depuis le haut, corps, gras, texte] : octets. */
  function pdfPlace(pages) {
    var K = 72 / 25.4, n = 5, o = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [' + pages.map(function (_, i) { return (n + 2 * i) + ' 0 R'; }).join(' ') + '] /Count ' + pages.length + ' >>', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'];
    pages.forEach(function (p, i) {
      var c = p.map(function (t) { return 'BT /F' + (t[3] ? 2 : 1) + ' ' + t[2] + ' Tf 1 0 0 1 ' + (t[0] * K).toFixed(1) + ' ' + ((297 - t[1]) * K).toFixed(1) + ' Tm (' + t[4].replace(/’/g, "'").replace(/([\\()])/g, '\\$1') + ') Tj ET'; }).join('\n');
      o.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ' + (n + 1 + 2 * i) + ' 0 R >>', '<< /Length ' + c.length + ' >>\nstream\n' + c + '\nendstream');
    });
    var t = '%PDF-1.4\n', pos = [];
    o.forEach(function (x, i) { pos.push(t.length); t += (i + 1) + ' 0 obj\n' + x + '\nendobj\n'; });
    var x = t.length; t += 'xref\n0 ' + (o.length + 1) + '\n0000000000 65535 f \n' + pos.map(function (q) { return String(q).padStart(10, '0') + ' 00000 n \n'; }).join('') + 'trailer\n<< /Size ' + (o.length + 1) + ' /Root 1 0 R >>\nstartxref\n' + x + '\n%%EOF';
    return Uint8Array.from(t, function (c) { return c.charCodeAt(0) & 255; });
  }
  /**
   * Document « Historique prescriptions / réalisations » (0.187.0), avec la mise en page du vrai : nom en gras, phrase dessous, réalisations à
   * droite. `l` : [titre de voie] ou [nom, [lignes de posologie], mentions en plus, date de création, prises du tableau : [[prévu, nom, validé, quantité]]] ; `t` : date de la sauvegarde.
   */
  function prescriptions(complet, iep, l, t, ref) {
    var pages = [], p, y, cree = jour(ref - 5 * J), au = heure(t).slice(0, 16);
    function page() { p = []; pages.push(p); p.push([163, 11, 8, 0, 'Imprimé le ' + au]); if (pages.length > 1) p.push([11, 11, 9, 1, complet], [11, 17, 9, 0, 'Allergies non renseignées']); y = 30; }
    page(); p.push([14, 17, 11, 1, 'Historique prescriptions/réalisations du ' + heure(t - 7 * J).slice(0, 16) + ' au ' + au], [14, 23, 9, 1, complet], [14, 28, 9, 0, 'Séjour : ' + iep + ' en cours']); y = 40;
    l.forEach(function (x) {
      if (x.length === 1) { if (y > 230) page(); y += 4; p.push([105 - x[0].length * 0.9, y, 10, 1, x[0]]); y += 8; return; }
      if (y > 225) page();
      p.push([11, y, 9, 1, x[0]], [69, y, 8, 0, /^\d+ (suivi|soin)|^$|^Pr/.test(x[1][0] || '') ? 'A faire le' : 'A administrer le'], [91, y, 8, 0, 'Validé par'], [120, y, 8, 0, 'Qté'], [141, y, 8, 0, 'Commentaire']); y += 5; var haut = y;
      (x[4] || []).forEach(function (f, i) { p.push([69, haut + i * 8, 8, 0, f[0]]); if (f[1]) p.push([91, haut + i * 8, 8, 0, f[1]], [91, haut + i * 8 + 4, 8, 0, '(' + f[2] + ')'], [120, haut + i * 8, 8, 0, f[3]]); });
      x[1].concat(['Prescription créée le ' + (x[3] || cree) + ' à 09:10 par', 'MEDECIN Fictif', 'Prescription signée le ' + (x[3] || cree) + ' à 09:12 par', 'MEDECIN Fictif'], x[2] || []).forEach(function (z) { p.push([11, y, 9, 0, z]); y += 4; });
      y = Math.max(y, haut + (x[4] || []).length * 8) + 6;
    });
    p.push([88, 288, 9, 1, "Fin de l'historique"]); pages.forEach(function (q, i) { q.push([185, 293, 7, 0, 'Page ' + (i + 1) + '/' + pages.length]); });
    return pdfPlace(pages);
  }
  /** Prescriptions fictives d'un patient ; `ancien` : sauvegarde plus ancienne, avec un traitement changé et un autre absent. */
  function traitements(p, t, ancien) {
    var d = function (n) { return jour(t + n * J); }, hier = d(-1).slice(0, 5);
    // Prises notées dans le DPI la veille (0.190.0)
    function prises(l, qte) { return l.map(function (h) { return [hier + ' ' + h + ':00', 'Mme INFIRMIERE FICTIVE', hier + ' ' + h + ':10', qte]; }); }
    var suivi = [['Constantes et paramètres vitaux'], ['PRESSION ARTERIELLE [Systolique / Diastolique]', ['1 suivi, matin, à partir du ' + d(-5) + ' matin']]];
    // Soins, surveillances et examens (0.188.0) : rôle propre, à signer par le médecin, hors liste, prévu une seule fois, sans posologie
    if (p.id === 'P01') suivi = suivi.concat([['TEMPERATURE', ['1 suivi, matin, soir, à partir du ' + d(-5) + ' matin']], ['Soins'], ['AIDE A LA TOILETTE', ['1 soin, par jour, à partir du ' + d(-5)]], ['SOIN DE CONFORT FICTIF ( : huile douce ) [Zone / Durée', ['1 soin, soir, à partir du ' + d(-4) + ' soir, , Avis]huile', 'douce +/- serviette chaude ¿ installation au calme ¿', 'massage des mains : huile douce']], ['ENTRETIEN INFIRMIER', ['1 soin, à H0, à partir du ' + d(-3) + ' 10h']],
      ['Surveillances'], ['RISQUE SUICIDAIRE', ['1 suivi, matin, midi, soir, à partir du ' + d(-5), 'matin']], ['TRANSIT', ['1 suivi, 2 fois par jour, à partir du ' + d(-5)]], ['PROTOCOLE FICTIF SANS POSOLOGIE', []], ['Examens de biologie'], ['LITHIEMIE', ['Prélèvement à jeun, avant la prise du matin (fictif)']]]);
    if (p.id === 'P01') return suivi.concat([['Voie orale'],
      ['LOXAPINE 25 MG (FICTIVE) CPR', ['Voie orale : ' + (ancien ? 1 : 2) + ' cpr, matin, midi, soir, à partir', 'du ' + d(-5) + ' matin'], [], '', prises(['08', '12', '19'], '2 cpr')],
      ['OXAZEPAM 10 MG (FICTIF) CPR SECABLE', ['Voie orale : 1 cpr, à 8h, 2 cpr, à 20h, 20 jours,', 'du ' + d(-5) + ' 20h au ' + d(15) + ' 20h30']],
      ['PARACETAMOL 500 MG (FICTIF) GELULE', ['Voie orale : 2 gelule; intervalle entre 2 prises :', '8h (mini), dose max cumulée : 6 gelule / 24h,', 'à partir du ' + d(-4) + ' 14h, Si douleur', 'd’intensité légère à modérée']],
      ['METFORMINE 500 MG (FICTIVE) CPR', ['Voie orale : 1 cpr, par jour, à partir du ' + d(-5) + ',', 'à prendre au cours d’un repas']],
      ['QUETIAPINE LP 50 MG (FICTIVE) CPR', ['Voie orale : 1 cpr, à 22h, à partir du', d(-3) + ' 22h']],
      ['PREDNISOLONE 20 MG (FICTIVE) CPR ORODISPERSIBLE', ['Voie orale : 2 cpr, matin, en décroissance selon', 'le protocole, à partir du ' + d(-2) + ' matin']],
      ['AMOXICILLINE 1 G (FICTIVE) CPR', ['Voie orale : 1 cpr, matin, soir, 3 jours, du', d(-5) + ' matin au ' + d(-3) + ' soir']],
      ['Injections'], ['MELANGE FICTIF SERINGUE', ['Composants:', '- LOXAPINE 50 MG (FICTIVE) SOL INJ AMP 2 ML', '- EAU POUR PREPARATION INJECTABLE 8 ML', 'Voie intramusculaire : 1 injection, à H0, 1 jour,', 'si agitation']],
      ['Voies diverses (autres)'], ['NICOTINE 21 MG/24 H (FICTIVE) DISPOSITIF', ['Voie transdermique : 1 dispositif, matin, à partir', 'du ' + d(-5) + ' matin'], ancien ? [] : ['Prescription arrêtée à partir du ' + d(-1) + ' à 8h00 par', 'MEDECIN Fictif']]]);
    if (p.id === 'P02') return suivi.concat([['Voie orale'], ['MACROGOL 4000 10 G (FICTIF) PDR PR SOL BUV SACHET', ['Voie orale : ' + (ancien ? 2 : 1) + ' sachet, matin, à partir du', d(-5) + ' matin'], [], ancien ? '' : d(-1)], ['PARACETAMOL 1 G (FICTIF) CPR', ['Voie orale : 1 cpr, à 8h, 1 cpr, à 14h, 1 cpr, à 20h,', 'à partir du ' + d(-5) + ' 08h00']],
      ['ALIMEMAZINE 40 MG/ML (FICTIVE) SOL BUV FL 30 ML', ['Voie orale : 20 mg, goûter, à partir du ' + d(-5), 'goûter, si anxiété']],
      ['HYDROXYZINE 25 MG (FICTIVE) CPR SECABLE', ['Voie orale : 1 cpr, matin, soir, à partir du ' + d(-5), 'matin ET 1 cpr; intervalle entre 2 prises : 6h (mini),', 'dose max cumulée : 3 cpr / 24h, à partir du', d(-5) + ' 18h30']], ['Voies diverses (autres)'],
      ['NICOTINE 7 MG/24 H (FICTIVE) DISPOSITIF TRANSDERMIQUE', ['Voie transdermique : 1 patch sur 24h en continu, à', 'partir du ' + d(-5) + ' 7h'], [], '', prises(['07'], '1 patch')]]);
    return suivi;
  }
  /** Patients de la sauvegarde ; `naissances` : dates connues du jeu de démonstration, { P01: 'AAAA-MM-JJ' }. */
  function patients(t, naissances) {
    var n = naissances || {};
    return [
      { id: 'P01', ipp: '900101', nom: 'ALPHA (fictif)', prenom: 'Camille', nomNaissance: 'ALPHA (fictif)', sexe: 2, naissance: n.P01 || '1985-01-03', lit: 'HD12-P', entree: t - 40 * J, medecin: 'Dr ARNAUD (fictif)', proches: [{ qualite: 'M.', nom: 'ALPHA (fictif)', prenom: 'Lou', lien: 'FRATRIE', tel1: '02 00 00 00 01', confiance: true, aprevenir: true }] },
      { id: 'P02', ipp: '900102', nom: 'BRAVO (fictif)', prenom: 'Dominique', nomNaissance: 'BRAVO (fictif)', sexe: 1, naissance: n.P02 || '1993-06-07', lit: 'HD16-F', entree: t - 35 * J, medecin: 'Dr BENOIT (fictif)', proches: [], textes: { 'allergies_et_antecedents.pdf': ['Arachide : allergie moderee (fictif)', 'Penicilline : allergie severe (fictif)', 'Saisi le 24/12/2026 par une soignante fictive'] } },
      { id: 'P05', ipp: '900105', nom: 'ECHO (fictif)', prenom: 'Noa', nomNaissance: 'ECHO (fictif)', sexe: 2, naissance: n.P05 || '2010-09-19', lit: 'HD10-P', entree: t - 8 * J, medecin: '', absent: true, proches: [{ qualite: 'Mme', nom: 'ECHO (fictif)', prenom: 'Andrea', lien: 'MERE', tel1: '02 00 00 00 02', representantLegal: true, aprevenir: true }] },
      { id: 'K', ipp: '900121', nom: 'KILO (fictif)', prenom: 'Jean Charles', nomNaissance: 'LIMA (fictif)', sexe: 1, naissance: '1961-02-14', lit: 'HD3-P', entree: t - J, medecin: 'Dr CHEN (fictif)', proches: [] }
    ];
  }
  /** Fichiers : [{ nom, contenu }]. `textes` d'un patient : lignes ajoutées à un document, par nom de fichier sans numéro. o : { t, naissances, patients, base }. */
  function fichiers(o) {
    o = o || {};
    var t = o.t || Date.now(), base = o.base || '', l = [], lignes = [];
    function mettre(nom, contenu) { l.push({ nom: base + nom, contenu: typeof contenu === 'string' ? enc.encode(contenu) : contenu }); }
    (o.patients || patients(t, o.naissances)).forEach(function (p) {
      var iep = '7' + p.ipp, rep = (p.nom + p.prenom + (p.sexe === 2 ? 'nee' : 'ne') + p.nomNaissance).replace(/ \(fictif\)/g, '').replace(/ /g, '_').toUpperCase().replace(/(NEE|NE)(?=[A-Z]+$)/, function (x) { return x.toLowerCase(); }) + '_' + p.ipp + '/' + iep;
      var complet = p.nom + ' ' + p.prenom + (p.sexe === 2 ? ' née ' : ' né ') + p.nomNaissance, ne = jour(Date.parse(p.naissance + 'T12:00:00'));
      function doc(libelle, url, type) { return [libelle, heure(t), '4-EVT', url, '.PDF', '', jour(t) + ' - 06:00:00', type || libelle]; }
      var docs = [doc('Allergies et antécédents', 'autres/allergies_et_antecedents.pdf'), doc('Historique prescriptions/réalisations', 'autres/prescriptionsRealisation.pdf'), doc('Courrier d’entrée (fictif)', 'documents/Courrier_entree_' + p.ipp + '.pdf', 'Courrier')];
      docs.forEach(function (d) { if (/prescriptionsRealisation/.test(d[3])) mettre(rep + '/' + d[3], prescriptions(complet, iep, traitements(p, o.reference || t, o.ancien), t, o.reference || t)); else mettre(rep + '/' + d[3], pdf([d[0], complet, 'Document entierement fictif'].concat((p.textes || {})[d[3].split('/').pop().replace(/_\d+/g, '')] || []))); });
      mettre(rep + '/donneesPatient.js', "var dateExtrac='" + jour(t) + " - 06:00:00';\nvar sexePat='" + p.sexe + "';\nvar nomPrenom=" + js(complet) + ";\nvar dateNaissance='" + ne + "';\nvar numIPP='" + p.ipp + "';\nvar numIEP='" + iep + "';\nvar listePersonnesConcernees = " +
        js((p.proches || []).map(function (x) { return Object.assign({ adresse: { rue: '1 rue Fictive', codePostal: '00000', ville: 'Fictiville' }, tel2: '', mail1: '', confiance: false, aprevenir: false, nePasPrevenir: false, representantLegal: false, decede: false, supprime: false }, x); })) + ';\n');
      mettre(rep + '/listeAutres.js', 'var donneesListAutresPatient = ' + js(docs.slice(0, 2)) + ';\n'); mettre(rep + '/listeDocuments.js', 'var donneesListDocPatient = ' + js(docs.slice(2)) + ';\n');
      lignes.push(['0', '294000PSY-FICTIF', 'PSY FICTIF', '294000PSY-FICTIF / PSY FICTIF', p.lit, String(p.sexe), complet, ne, '40 ans', p.ipp, heure(p.entree), iep, 'H', '294000', 'PSY FICTIF', heure(p.entree), '294000', 'PSY FICTIF', heure(p.entree), p.medecin || '', p.absent ? '1' : '0', p.nom, p.prenom, p.nomNaissance, 'autres/prescriptionsRealisation.pdf', '', iep, p.ipp, rep, '', docs]);
    });
    mettre('data_listePatients.js', "var UFOuDScode='294000';\nvar UFOuDSlib='PSY FICTIF';\nvar dateExtrac='" + jour(t) + " - 06:00:00';\nvar dossierDeSuivi='false';\nvar myData = [\n" + lignes.map(js).join(',\n') + '\n];\n');
    mettre('accueil.html', '<html><head><title>Procedure degradee (fictif)</title></head><body></body></html>');
    return l;
  }
  return { fichiers: fichiers, patients: patients, pdf: pdf };
});
