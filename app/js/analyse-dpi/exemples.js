// SPDX-License-Identifier: EUPL-1.2
/*
 * Sauvegarde fictive (0.159.0) : quelques patients inventés, un document par format courant, pour essayer l'analyse avant de
 * l'utiliser sur une vraie sauvegarde. Rien ici ne reprend la forme réelle de la sauvegarde d'un DPI. Sert aussi aux tests :
 * `NOMS` liste les mots qui ne doivent jamais apparaître dans le rapport.
 */
(function (root, fabrique) {
  if (typeof module === 'object' && module.exports) module.exports = fabrique();
  else { root.SIC = root.SIC || {}; (root.SIC.analyseDpi = root.SIC.analyseDpi || {}).exemples = fabrique(); }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var PATIENTS = [
    { nom: 'DUBREUIL-FICTIF', prenom: 'Anselme', ne: '14/03/1958', ipp: '900412377', ch: '12', trait: [['LOXAPINE FICTIVE 25 mg', '1 cp', 'Matin, soir'], ['PARACÉTAMOL FICTIF 1 g', '1 cp', 'Si besoin']], note: 'Agité cette nuit, vu avec le Dr Quintefeuille.' },
    { nom: 'VANDERMEULEN', prenom: 'Océane', ne: '02/11/1991', ipp: '900558120', ch: '7', trait: [['SERTRALINE FICTIVE 50 mg', '1 gél', 'Matin']], note: 'A téléphoné à sa sœur Bérengère.' },
    { nom: "N'GUESSAN", prenom: 'Zoé Églantine', ne: '30/06/1974', ipp: '900731094', ch: '21', trait: [['VALPROATE FICTIF 500 mg', '2 cp', 'Midi, soir']], note: 'Permission le 12, retour prévu à 18:30.' }
  ];
  var NOMS = ['dubreuil', 'fictif', 'fictive', 'anselme', 'vandermeulen', 'oceane', 'guessan', 'zoe', 'eglantine', 'quintefeuille', 'berengere', 'loxapine', 'paracetamol', 'sertraline', 'valproate', '900412377', '900558120', '900731094', '1958', '1991', '1974'];
  var enc = new TextEncoder();
  async function degonfle(s, sens) { return new Uint8Array(await new Response(new Blob([s]).stream().pipeThrough(new CompressionStream(sens || 'deflate'))).arrayBuffer()); }
  function latin(s) { return Uint8Array.from(s, function (c) { return c.charCodeAt(0) & 255; }); }
  function joindre(l) { var n = 0, r; l.forEach(function (x) { n += x.length; }); r = new Uint8Array(n); n = 0; l.forEach(function (x) { r.set(x, n); n += x.length; }); return r; }
  /** PDF : textes [x, y, corps, gras, texte] d'une page, ou une liste de pages ; contenu compressé. */
  async function pdf(textes) {
    function ch(s) { return '(' + s.replace(/[\\()]/g, '\\$&') + ')'; }
    var pages = textes.length && Array.isArray(textes[0][0]) ? textes : [textes], n = 9, m = [latin('%PDF-1.4\n')], pos = [], o = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [' + pages.map(function (_, i) { return (6 + 2 * i) + ' 0 R'; }).join(' ') + '] /Count ' + pages.length + ' >>',
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>', '<< /Producer (JasperReports) /Author (Quintefeuille) >>'];
    for (var i = 0; i < pages.length; i++) {
      o.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ' + (7 + 2 * i) + ' 0 R >>');
      o.push(await degonfle(latin('40 60 515 700 re S\n' + pages[i].map(function (t) { return 'BT /F' + (t[3] ? 2 : 1) + ' ' + t[2] + ' Tf ' + (t[5] || '1 0 0 1') + ' ' + t[0] + ' ' + t[1] + ' Tm ' + ch(t[4]) + ' Tj ET'; }).join('\n'))));
    }
    o.forEach(function (t, i) { pos.push(n); var p = typeof t !== 'string' ? [latin((i + 1) + ' 0 obj\n<< /Length ' + t.length + ' /Filter /FlateDecode >>\nstream\n'), t, latin('\nendstream\nendobj\n')] : [latin((i + 1) + ' 0 obj\n' + t + '\nendobj\n')]; p.forEach(function (x) { m.push(x); n += x.length; }); });
    m.push(latin('xref\n0 ' + (o.length + 1) + '\n0000000000 65535 f \n' + pos.map(function (p) { return String(p).padStart(10, '0') + ' 00000 n \n'; }).join('') + 'trailer\n<< /Size ' + (o.length + 1) + ' /Root 1 0 R /Info 5 0 R >>\nstartxref\n' + n + '\n%%EOF\n'));
    return joindre(m);
  }
  function planPdf(p) {
    var t = [[40, 800, 14, 1, 'Plan de soins'], [400, 800, 9, 0, 'Édité le 24/12/2026 à 06:00'], [40, 775, 10, 0, 'Nom : ' + p.nom + '  Prénom : ' + p.prenom], [330, 775, 10, 0, 'Né(e) le : ' + p.ne], [40, 760, 10, 0, 'IPP : ' + p.ipp], [330, 760, 10, 0, 'Chambre : ' + p.ch],
      [40, 730, 10, 1, 'Médicament'], [260, 730, 10, 1, 'Dose'], [340, 730, 10, 1, 'Moments de prise'], [470, 730, 10, 1, 'Prescripteur']], y = 712;
    p.trait.forEach(function (m) { t.push([40, y, 10, 0, m[0]], [260, y, 10, 0, m[1]], [340, y, 10, 0, m[2]], [470, y, 10, 0, 'Dr Quintefeuille']); y -= 16; });
    t.push([40, y - 20, 10, 1, 'Transmissions'], [40, y - 36, 10, 0, p.note], [280, 40, 8, 0, 'page 1/1']);
    return pdf(t);
  }
  /** Fichiers de la sauvegarde fictive, sous la forme attendue par `analyser`. */
  function fichiers() {
    var date = new Date(2026, 11, 24, 6, 5).getTime(), l = [];
    function ajouter(chemin, faire) { var o = null; l.push({ chemin: chemin, taille: 0, date: date, lire: async function () { if (!o) { o = await faire(); if (typeof o === 'string') o = enc.encode(o); } return o; } }); }
    PATIENTS.forEach(function (p) {
      var base = 'Unité ' + (p.ch > 9 ? 1 : 2) + '/' + p.nom + ' ' + p.prenom + '/';
      ajouter(base + 'plan_soins_' + p.nom + '_' + p.ipp + '.pdf', function () { return planPdf(p); });
      ajouter(base + 'transmissions_' + p.ipp + '.html', function () { return '<!doctype html><html><head><title>Transmissions ' + p.nom + '</title><style>p{color:red}</style></head><body><h1>Transmissions</h1><p>Patient&nbsp;: ' + p.nom + ' ' + p.prenom + '</p><table><tr><th>Date</th><th>Cible</th><th>Donnée</th></tr><tr><td>23/12/2026 21:10</td><td>Sommeil</td><td>' + p.note + '</td></tr></table></body></html>'; });
      ajouter('echange/' + p.ipp + '.xml', function () { return '<?xml version="1.0" encoding="UTF-8"?><ClinicalDocument xmlns="urn:hl7-org:v3"><recordTarget><patientRole><id extension="' + p.ipp + '"/><patient><name><given>' + p.prenom + '</given><family>' + p.nom + '</family></name><birthTime value="' + p.ne.split('/').reverse().join('') + '"/></patient></patientRole></recordTarget></ClinicalDocument>'; });
    });
    ajouter('liste_patients.csv', function () { return 'IPP;Nom;Prénom;Date de naissance;Chambre;Référent Quintefeuille\r\n' + PATIENTS.map(function (p) { return [p.ipp, p.nom, p.prenom, p.ne, p.ch, 'Oui'].join(';'); }).join('\r\n') + '\r\n'; });
    ajouter('mouvements.hl7', function () { return PATIENTS.map(function (p) { return 'MSH|^~\\&|DPI|UF1|||20261224060000||ADT^A01|' + p.ipp + '|P|2.5\rPID|1||' + p.ipp + '||' + p.nom + '^' + p.prenom + '||' + p.ne.split('/').reverse().join('') + '|F\rPV1|1|I|UF1^' + p.ch; }).join('\r'); });
    ajouter('LISEZMOI.txt', function () { return 'Sauvegarde du 24/12/2026 (fictif)\r\nProcédure dégradée : appeler Mme Bérengère Quintefeuille au 02 99 99 99 99\r\n'; });
    return l;
  }
  // ---- Sauvegarde rangée par patient (0.168.0) : NOMPRENOMneNOMDENAISSANCE_IPP / séjour / documents | autres | fichiers .js
  var PAR_PATIENT = [['DUBREUIL', 'ANSELME', 'DUBREUIL', 0], ['VANDERMEULEN', 'OCEANE', 'TASSILOT', 1], ['NGUESSAN', 'ZOE_EGLANTINE', 'NGUESSAN', 1], ['LE_GOUARDEC', 'TANCREDE', 'LE_GOUARDEC', 0], ['PETIT', 'ROSEMONDE', 'BLANCHETON', 1], ['QUERVILLE', 'ALDEBERT', 'QUERVILLE', 0], ['OSTROVSKI', 'IPHIGENIE', 'MARCASSOU', 1], ['ZORGLUBAIN', 'BARNABE', 'ZORGLUBAIN', 0]].map(function (p, i) {
    return { nom: p[0], prenom: p[1], naissance: p[2], femme: p[3], ipp: String(4100 + i * 98317), sejour: String(900100200 + i * 7919), ne: String(3 + i * 3).padStart(2, '0') + '/0' + (i + 1) + '/19' + (48 + i * 6), age: 78 - i * 6, lit: 'B1' + i + '-P', tel: '06 1' + i + ' 22 33 4' + i, proche: ['Hildegarde', 'Philibert', 'Cunégonde', 'Théodule', 'Radegonde', 'Isidore', 'Ermeline', 'Gontran'][i], rue: ['Mimosas', 'Glycines', 'Tisserands', 'Lavandières', 'Remparts', 'Alouettes', 'Meuniers', 'Violettes'][i], note: ['A parlé de son frère marin à Cancale.', 'Refuse de voir son mari depuis dimanche.', 'Dort mal, inquiète pour ses deux chats.', 'Souhaite reprendre la menuiserie.', 'Pleure en évoquant sa fille aînée.', 'A cassé une chaise après un appel.', 'Demande un prêtre orthodoxe ce soir.', 'Chante la nuit dans le couloir.'][i] };
  });
  var NOMS_PAR_PATIENT = ['dubreuil', 'anselme', 'vandermeulen', 'oceane', 'tassilot', 'nguessan', 'eglantine', 'gouardec', 'tancrede', 'petit', 'rosemonde', 'blancheton', 'querville', 'aldebert', 'ostrovski', 'iphigenie', 'marcassou', 'zorglubain', 'barnabe', 'hildegarde', 'philibert', 'cunegonde', 'theodule', 'mimosas', 'glycines', 'remparts', 'cancale', 'menuiserie', 'orthodoxe', 'chats', 'quintefeuille', 'berengere', 'philomene', 'ragondeau'];
  function autrePdf(titre, p, corps, heure) {
    var t = [[230, 800, 14, 1, titre], [40, 770, 11, 1, p.nom.replace(/_/g, ' ') + ' ' + p.prenom.replace(/_/g, ' ') + (p.femme ? ' née ' : ' né ') + p.naissance.replace(/_/g, ' ')], [480, 770, 11, 0, 'IPP : ' + p.ipp], [40, 750, 11, 0, (p.femme ? 'née' : 'né') + ' le ' + p.ne], [180, 750, 11, 0, p.age + ' ans'], [280, 750, 11, 0, 'Sexe : ' + (p.femme ? 'F' : 'M')]], y = 710;
    corps.forEach(function (l) { l.forEach(function (c) { t.push([c[0], y, 10, c[2] ? 1 : 0, c[1]]); }); y -= 16; });
    t.push([40, 30, 8, 0, 'Imprimé le ' + (heure || '24/12/2026 à 06:00') + ' par Mme Bérengère Quintefeuille'], [520, 30, 8, 0, 'Page 1/1']); return pdf(t);
  }
  function js(v) { return JSON.stringify(v).replace(/[\u0080-\uffff]/g, function (c) { return '\\u' + ('000' + c.charCodeAt(0).toString(16)).slice(-4); }); }
  function fichiersParPatient() {
    var date = new Date(2026, 11, 24, 6, 5).getTime(), l = [], tous = [];
    function ajouter(chemin, faire) { l.push({ chemin: chemin, taille: 2048, date: date, lire: async function () { var o = await faire(); return typeof o === 'string' ? enc.encode(o) : o; } }); }
    PAR_PATIENT.forEach(function (p, i) {
      var base = p.nom + p.prenom + (p.femme ? 'nee' : 'ne') + p.naissance + '_' + p.ipp + '/' + p.sejour + '/', nomComplet = p.nom.replace(/_/g, ' ') + ' ' + p.prenom.replace(/_/g, ' ') + (p.femme ? ' née ' : ' né ') + p.naissance.replace(/_/g, ' ');
      var autres = [['Historique prescriptions/réalisation', '24/12/2026 06:00:00', 'généré le 24/12/2026', 'autres/prescriptionsRealisation.pdf', '.pdf'], ['Allergies et antécédents', '24/12/2026 06:00:00', 'généré le 24/12/2026', 'autres/allergies_et_antecedents.pdf', '.pdf']];
      ajouter(base + 'autres/allergies_et_antecedents.pdf', function () { return autrePdf('Allergies et antécédents', p, [[[250, 'Allergies']], [[40, 'Libellé'], [160, 'Criticité'], [300, 'Réaction/Commentaire']], [[40, i % 2 ? 'Pollens' : 'Arachide', 1], [160, 'Modérée']], [[40, 'Saisi par RAGONDEAU Philomène le 20/12/2026']]]); });
      ajouter(base + 'autres/prescriptionsRealisation.pdf', function () { return autrePdf('Historique prescriptions/réalisation', p, [[[40, 'Resp. médicale', 1], [160, '294000'], [300, 'Hébergement'], [420, 'PSY_FICTIF']], [[40, 'LOXAPINE FICTIVE 25 mg cp', 1], [300, 'Horaire prévu'], [420, 'Validé par']], [[40, '1 cp, matin, midi, soir, 5 jours, voie orale'], [300, '23/12 08:00'], [420, 'RAGONDEAU Philomène']], [[40, i === 2 ? 'ZIPRASIDONE RARISSIME 40 mg' : 'PARACETAMOL FICTIF 1 g', 1], [300, 'si besoin']]]); });
      ajouter(base + 'autres/observations.pdf', function () { return autrePdf('Observations', p, [[[40, '23/12/2026 18:40 - Médecin : Observation de suivi.', 1]], [[40, p.note]], [[40, 'Saisie par Dr Quintefeuille (médecin)']]]); });
      ajouter(base + 'documents/Courrier_' + p.nom + '_12_12_2026_' + (5550000 + i) + '.pdf', async function () { throw new Error('jamais ouvert'); });
      ajouter(base + 'donneesPatient.js', function () { return "var dateMaj='24/12/2026 - 06:00:00';\nvar nomPrenom=" + js(nomComplet) + ";\nvar dateNaissance='" + p.ne + "';\nvar age='" + p.age + " ans';\nvar numIPP='" + p.ipp + "';\nvar numIEP='" + p.sejour + "';\nvar codeUF='294000';\nvar nomUF='PSY FICTIF';\nvar listeContacts=" + js([{ type: 'Personne de confiance', nom: p.nom, prenom: p.proche, prioritaire: false, adresse: { ligne1: (i + 2) + ' rue des ' + p.rue, codePostal: '53200', ville: 'Fictiville' }, tel: p.tel }]) + ';\n'; });
      ajouter(base + 'listeAutres.js', function () { return 'var donneesListAutresPatient = [\n' + autres.map(js).join(',\n') + '\n];'; });
      tous.push([String(i + 1), '294000-M', 'PSY FICTIF', p.lit, nomComplet, p.ne, p.age + ' ans', p.ipp, '12/12/2026 10:15:00', p.sejour, autres]);
    });
    ajouter('data_listePatients.js', function () { return "var codeUFCourante='294000';\nvar dataListe = [\n" + tous.map(js).join(',\n') + '\n];'; });
    ajouter('infoDates.properties', function () { return '-- Dates des documents --\n' + PAR_PATIENT.map(function (p) { return 'date-maj-allergies-' + p.ipp + '=1766556000000\nversion-patient-' + p.ipp + '=' + p.age; }).join('\n') + '\n'; });
    ajouter('index.html', function () { return '<html><head><title>Procédure dégradée (fictif)</title><script>var x=1</script></head><body></body></html>'; });
    return l;
  }
  // ---- Documents « Historique prescriptions / réalisations » fictifs (0.178.0), pour essayer leur lecture. Mise en page en mm.
  /** Contenu d'un document : ['voie', titre], ['page'] ou { nom: [lignes], corps: [lignes], faits: n, page: rang de la ligne qui passe à la page suivante, repete: la phrase y est répétée }. */
  function prescriptionsPdf(p, contenu, rappel) {
    var pages = [], t, y, courant = null, K = 72 / 25.4, nom = p.nom.replace(/_/g, ' ') + ' ' + p.prenom.replace(/_/g, ' ') + (p.femme ? ' née ' : ' né ') + p.naissance.replace(/_/g, ' ') + (p.femme ? ' née' : ' né') + ' le ' + p.ne;
    function ecrire(x, haut, corps, gras, texte) { t.push([Math.round(x * K * 10) / 10, Math.round((297 - haut) * K * 10) / 10, corps, gras, texte]); }
    function page() { if (t) pied(); t = []; pages.push(t); y = 28; if (pages.length > 1) { ecrire(11, 11, 9, 1, nom + ' - 71 kg'); ecrire(163, 11, 8, 0, 'Imprimé le 24/12/2026 06:00'); (p.allergies || ['Allergies non renseignées']).forEach(function (a, i) { ecrire(11, 17 + i * 3, 9, 0, a); }); if (courant) tete(courant); } else { ecrire(162, 11, 8, 0, 'Imprimé le 24/12/2026 06:00'); ecrire(14, 17, 12, 1, 'Historique prescriptions/réalisations du 17/12/2026 06:00 au 24/12/2026 06:00'); ecrire(14, 23, 9, 1, nom + ' - 71 kg'); ecrire(14, 28, 9, 0, 'Séjour : ' + p.sejour + ' en cours depuis le 12/12/2026'); ecrire(14, 34, 9, 1, 'Responsabilité médicale'); ecrire(64, 34, 9, 0, '294000'); ecrire(155, 39, 9, 1, 'Lit'); ecrire(163, 39, 9, 0, p.lit); (rappel || [['Allergies non renseignées']]).forEach(function (r, i) { if (r[0]) ecrire(11, 46 + i * 3.5, 9, 0, r[0]); if (r[1]) ecrire(55, 46 + i * 3.5, 9, 0, r[1]); }); y = 60; } }
    // Prescription coupée par la page : son nom et l'en-tête des réalisations sont répétés en haut de la page suivante
    function tete(c) { c.nom.forEach(function (l) { ecrire(11, y, 9, 1, l); y += 4; }); ecrire(69, y, 8, 0, 'A administrer le'); ecrire(91, y, 8, 0, 'Validé par'); ecrire(120, y, 8, 0, 'Qté'); ecrire(141, y, 8, 0, 'Commentaire'); y += 6; }
    function pied() { ecrire(11, 288, 8, 1, '*'); ecrire(14, 287, 7, 0, 'La quantité administrée ne correspond pas à la quantité'); ecrire(14, 289.5, 7, 0, 'prescrite'); }
    page();
    contenu.forEach(function (c) {
      if (c[0] === 'voie') { if (y > 250) page(); y += 6; ecrire(105 - c[1].length * 0.9, y, 10, 1, c[1]); y += 9; return; }
      if (c[0] === 'page') { page(); return; }
      if (y > 235) page();
      tete(c);
      var n = Math.max.apply(null, [c.corps.length, c.faits || 0].concat((c.cases || []).map(function (z) { return z[0] + 1; }))), i;
      for (i = 0; i < n; i++) {
        if (c.page === i) { courant = c; page(); courant = null; if (c.repete) c.corps.slice(0, c.repete).forEach(function (l, k) { ecrire(11, y + k * 3, 9, 0, l); }); }
        if (c.corps[i]) ecrire(11, y + (c.repete && i >= c.page ? c.repete * 3 : 0), 9, 0, c.corps[i]);
        if (i < (c.faits || 0)) { ecrire(69, y, 8, 0, '23/12 ' + String(8 + i * 4).padStart(2, '0') + ':00'); ecrire(91, y, 8, 0, 'RAGONDEAU Philomène'); ecrire(120, y, 8, 0, i ? 'Non administré' : '1 cpr'); if (i) { ecrire(141, y, 8, 0, 'refus du patient'); ecrire(196, y, 8, 1, '*'); } }
        (c.cases || []).forEach(function (z) { if (z[0] === i) ecrire(z[1], y + (z[3] || 0), 8, 0, z[2]); });
        y += 3;
      }
      y += 6;
    });
    ecrire(88, 288, 9, 1, "Fin de l'historique"); pied(); return pdf(pages);
  }
  var SIGNEE = ['Prescription créée le 22/12/2026 à 09:10 par', 'QUINTEFEUILLE Bérengère', 'Prescription signée le 22/12/2026 à 09:12 par', 'QUINTEFEUILLE Bérengère'];
  function contenuPrescriptions(i) {
    var suivi = [['voie', 'Constantes et paramètres vitaux'], { nom: ['PRESSION ARTÉRIELLE [Systolique / Diastolique / PAM /', 'Précision , Commentaire]'], corps: ['1 suivi, matin, à partir du 12/12/2026 matin'].concat(SIGNEE), faits: 2 }];
    var lox = { nom: ['LOXAPINE 25 MG (FICTIVE) CPR'], corps: ['Dispensé par la pharmacie', 'Voie orale : 1 cpr, matin, midi, soir, 10 jours,', 'du 22/12/2026 matin au 31/12/2026 soir'].concat(SIGNEE), faits: 3 };
    return [
      suivi.concat([['voie', 'Voie orale'], lox, { nom: ['OXAZEPAM 10 MG (FICTIF) CPR SECABLE'], corps: ['Dispensé par la pharmacie', 'Voie orale : 1 cpr, à 8h, 2 cpr, à 20h, à partir', 'du 23/12/2026 20h'].concat(SIGNEE), faits: 2 },
        { nom: ['PARACETAMOL 500 MG (FICTIF) GELULE'], corps: ['Voie orale : 2 gelule; intervalle entre 2 prises :', '8h (mini), dose max cumulée : 6 gelule / 24h,', 'à partir du 22/12/2026 14h, Si douleur', 'd¿intensité légère à modérée'].concat(SIGNEE) }]),
      suivi.concat([['voie', 'Voie orale'], { nom: ['METFORMINE 500 MG (FICTIVE) CPR'], corps: ['Voie orale : 1 cpr, par jour, à partir du 20/12/2026,', 'à prendre au cours d¿un repas'].concat(SIGNEE), faits: 1 },
        ['page'], { nom: ['QUETIAPINE LP 50 MG (FICTIVE) CPR'], corps: ['Voie orale : 1 cpr, à 22h, à partir du', '21/12/2026 22h'].concat(SIGNEE), page: 1 },
        { nom: ['CHOLECALCIFEROL 80.000 OU 100.000 UI SOL BUV', 'AMP 2 ML'], corps: ['Voie orale : 1 ampoul, midi, 1j/28, 3 mois, du', '15/12/2026 midi au 15/03/2027 midi'].concat(SIGNEE) }]),
      suivi.concat([['voie', 'Voie orale'], { nom: ['LOXAPINE 25 MG/ML (FICTIVE) SOL BUV FL 60 ML'], corps: ['Voie orale : 25 gouttes, soir, coucher, si besoin,', 'à partir du 19/12/2026 soir, si insomnie'].concat(SIGNEE) },
        { nom: ['LEVODOPA 100 MG / CARBIDOPA 10 MG CPR SECABLE'], corps: ['Voie orale : 1 cpr, matin, midi, soir, à partir du', '16/12/2026 matin'].concat(SIGNEE), faits: 3 },
        { nom: ['AMOXICILLINE 1 G (FICTIVE) CPR'], corps: ['Voie orale : 1 cpr, matin, soir, 5 jours, du', '19/12/2026 matin au 23/12/2026 soir'].concat(SIGNEE) },
        ['voie', 'Injections'], { nom: ['MELANGE FICTIF SERINGUE'], corps: ['Composants:', '- LOXAPINE 50 MG (FICTIVE) SOL INJ AMP 2 ML', '- EAU POUR PREPARATION INJECTABLE 8 ML', 'Voie intramusculaire : 1 injection, à H0, 1 jour,', 'si agitation'].concat(SIGNEE) }]),
      suivi.concat([['voie', 'Voie orale'], { nom: ['PREDNISOLONE 20 MG (FICTIVE) CPR ORODISPERSIBLE'], corps: ['Voie orale : 2 cpr, matin, en décroissance selon', 'le protocole, à partir du 22/12/2026 matin'].concat(SIGNEE) },
        { nom: ['MACROGOL 4000 SANS E 10 G PDR PR SOL BUV', 'SACHET'], corps: ['Voie orale : 2 sachet, matin, à partir du', '16/12/2026 matin'].concat(SIGNEE, ['Prescription arrêtée le 23/12/2026 à 11:00 par', 'QUINTEFEUILLE Bérengère']) },
        ['voie', 'Voies diverses (autres)'], { nom: ['NICOTINE 21 MG/24 H (FICTIVE) DISPOSITIF'], corps: ['Voie transdermique : 1 dispositif, matin, à partir', 'du 16/12/2026 matin'].concat(SIGNEE), faits: 1 }],
        // Formes relevées à l'écran par le porteur (0.190.0), réécrites avec des noms et des dates inventés
        [['voie', 'Voie orale'], { nom: ['PRODUIT FICTIF CREME (190KCAL, 12.5GDE PROTEINES', '125G) VANILLE'], corps: ['Voie orale : 1 pot, goûter, à partir du 20/12/2026', 'goûter'].concat(SIGNEE), cases: [[0, 69, '23/12 16:00'], [0, 91, 'Mme RAGONDEAU PHILOMENE'], [1, 91, '(23/12 16:20)'], [0, 120, '1 pot']] },
        { nom: ['ALIMEMAZINE 40 MG/ML (FICTIVE) SOL BUV FL 30 ML'], corps: ['Voie orale : 20 mg, goûter, à partir du 20/12/2026', 'goûter, si anxiété'].concat(SIGNEE) },
        { nom: ['NICOTINE 1,5 MG (FICTIVE) PASTILLE'], corps: ['Voie buccale : 1 pastil; intervalle entre 2 prises :', '2h (mini), dose max cumulée : 12 pastil / 24h,', 'à partir du 20/12/2026 9h, La pastille doit être sucée', 'lentement (environ 30 minutes)'].concat(SIGNEE) },
        { nom: ['NICOTINE 7 MG/24 H (FICTIVE) DISPOSITIF TRANSDERMIQUE'], corps: ['Voie transdermique : 1 patch sur 24h en continu, à', 'partir du 20/12/2026 7h'].concat(SIGNEE), cases: [[0, 69, '23/12 07:00'], [0, 91, 'Mr CASTORET BASILE'], [1, 91, '(23/12 07:10)'], [0, 120, '1 patch'], [4, 69, '24/12 07:00']] },
        // Deux prescriptions en une, reliées par « ET » (0.191.0)
        { nom: ['HYDROXYZINE 25 MG (FICTIVE) CPR SECABLE'], corps: ['Voie orale : 1 cpr, matin, soir, 20 jours, du', '10/12/2026 matin au 29/12/2026 soir ET 1 cpr,', 'goûter, à partir du 15/12/2026 goûter'].concat(SIGNEE) },
        // Coupée par la page, la phrase entière est répétée sur la page suivante
        { nom: ['MELATONINE 2 MG (FICTIVE) CPR'], corps: ['Voie orale : 1 cpr, matin, midi, soir, 23 jours,', 'du 20/12/2026 soir au 12/01/2027 midi'].concat(SIGNEE), page: 2, repete: 2, cases: [[0, 69, '23/12 08:00'], [0, 91, 'Mme RAGONDEAU PHILOMENE'], [1, 91, '(23/12 08:05)'], [0, 120, '1 cpr'], [3, 69, '24/12 08:00']] }])
    ][i % 4];
  }
  /** Sauvegarde fictive réduite aux documents de prescriptions. */
  function fichiersPrescriptions() {
    return PAR_PATIENT.slice(0, 4).map(function (p, i) { return { chemin: p.nom + p.prenom + (p.femme ? 'nee' : 'ne') + p.naissance + '_' + p.ipp + '/' + p.sejour + '/autres/prescriptionsRealisation.pdf', taille: 9000, date: new Date(2026, 11, 24, 6, 0).getTime(), lire: function () { return prescriptionsPdf(p, contenuPrescriptions(i)); } }; });
  }
  // ---- Allergies, antécédents, soins et examens fictifs (0.189.0)
  /** « Allergies et Antécédents » : [partie], { famille }, { titre: [lignes], droite: [statut, certitude], texte }, { dit } ou ['page']. */
  function allergiesPdf(p, contenu, titre) {
    var K = 72 / 25.4, pages = [], t, y;
    function ecrire(x, haut, corps, gras, texte) { t.push([Math.round(x * K * 10) / 10, Math.round((297 - haut) * K * 10) / 10, corps, gras, texte]); }
    function page() { t = []; pages.push(t); ecrire(71, 14, 14, 1, titre || 'Allergies et Antécédents'); ecrire(11, 24, 10, 1, p.nom.replace(/_/g, ' ') + ' ' + p.prenom.replace(/_/g, ' ')); ecrire(166, 24, 10, 0, 'IPP : ' + p.ipp); ecrire(11, 29, 10, 0, (p.femme ? 'Née ' : 'Né ') + p.naissance.replace(/_/g, ' ')); ecrire(11, 35, 10, 0, (p.femme ? 'Née' : 'Né') + ' le ' + p.ne); ecrire(54, 35, 10, 0, p.age + ' ans'); ecrire(89, 35, 10, 0, 'Sexe : ' + (p.femme ? 'F' : 'M')); y = 50; }
    page();
    contenu.forEach(function (c) {
      if (c[0] === 'page') { page(); return; }
      if (c[0]) { ecrire(c[0].length > 9 ? 92 : 96, y, 12, 0, c[0]); y += 9; return; }
      if (c.famille) { ecrire(9, y, 10, 0, c.famille); y += 7; return; }
      if (c.dit) { ecrire(c.x || 9, y, 9, 0, c.dit); y += 8; return; }
      // Statut et certitude de part et d'autre du milieu du titre, comme dans le document du DPI (0.192.0)
      if (c.ligne) { c.ligne.forEach(function (z) { ecrire(z[0], y + (z[3] || 0), 8, z[2] ? 1 : 0, z[1]); }); y += c.haut || 7; return; }
      var milieu = y + (c.titre.length - 1) * 2.75; (c.droite || []).forEach(function (d, i) { ecrire(173, milieu - 3.2 + i * 5.2, 8, 0, d); });
      c.titre.forEach(function (l, i) { ecrire(8, y + i * 5.5, 9, 1, l); }); y += c.texte ? c.titre.length * 5.5 + 0.5 : c.titre.length * 5.5 + 7.5;
      if (c.texte) { ecrire(10, y, 8, 0, 'Manifestation /'); ecrire(10, y + 3.5, 8, 0, 'Commentaire'); c.texte.forEach(function (l, i) { ecrire(36, y + i * 3.5, 8, 0, l); }); y += Math.max(2, c.texte.length) * 3.5 + 6; }
    });
    pages.forEach(function (q, i) { t = q; ecrire(11, 287, 8, 0, 'Imprimé le 24/12/2026 à 06:00'); ecrire(182, 287, 8, 0, 'Page ' + (i + 1) + '/' + pages.length); });
    return pdf(pages);
  }
  var TABLEAU = { ligne: [[9, 'Libellé'], [49, 'Sévérité'], [74, 'Depuis'], [98, 'Manifestation/Commentaire'], [173, 'Inactif']] };
  function contenuAllergies(i) {
    return [
      [['Allergies'], TABLEAU, { ligne: [[9, 'Medicamenteuses']], haut: 6 }, { ligne: [[8, 'PENICILLINE (FICTIVE)', 1]], haut: 5.8 },
        { ligne: [[8, 'PRODUIT FICTIF', 1], [49, 'Modérée'], [98, 'Urticaire du visage, selon le patient']], haut: 5.2 }, { ligne: [[8, 'Classes ATC :'], [30, 'CLASSE FICTIVE']], haut: 5 }, { ligne: [[8, 'Composants :'], [30, 'SUBSTANCE FICTIVE']], haut: 7 },
        { ligne: [[9, 'Alimentaires']], haut: 6 }, { ligne: [[8, 'ARACHIDE (FICTIF)', 1]], haut: 12 },
        ['Antécédents'], { famille: 'MEDICAL' }, { titre: ['Hypothyroïdie substituée depuis 2015, suivie par le', 'médecin traitant (fictif)'], droite: ['Actif', 'Confirmé'] }, { titre: ['Asthme (fictif)'], droite: ['Inactif', 'Non Confirmé'], texte: ['Dernière crise en 2008'] }, ['page'], { famille: 'CHIRURGICAL' }, { titre: ['Appendicectomie 1998 (fictif)'], droite: ['Actif', 'Confirmé'] }],
      [['Allergies'], { famille: 'null' }, ['Antécédents'], { dit: 'Antécédents non renseignés.' }],
      [['Allergies'], { dit: 'Constat : aucune allergie déclarée, le 22/12/2026' }, ['Antécédents'], { famille: 'MEDICAL' }, { titre: ['Migraine (fictif)'], droite: ['En sommeil'] }],
      [['Allergies'], ['Antécédents'], { famille: 'CHIRURGICAL' }, { titre: ['Fracture du poignet 2011 (fictif)'], droite: ['Actif', 'Non Confirmé'] }]
    ][i % 4];
  }
  function contenuSoins(i) {
    var fait = [[0, 69, '23/12/2026 08:00'], [0, 91, 'RAGONDEAU Philomène', -1.5], [0, 91, '(23/12/2026 08:10)', 1.2], [0, 120, '37,2 °C'], [3, 69, '24/12/2026 08:00']];
    return [
      ['voie', 'Constantes et paramètres vitaux'], { nom: ['TEMPÉRATURE [Température]'], corps: ['1 suivi, matin, à partir du 12/12/2026 matin'].concat(SIGNEE), cases: fait },
      ['voie', 'Soins'], { nom: ['PERSONNE DE CONFIANCE : INFO DONNÉE'], corps: ['1 soin, à H0, 1 jour, , si patient souhaite', 'désigner une personne, le préciser'].concat(SIGNEE), cases: i % 2 ? [] : [[0, 69, '22/12/2026 09:15'], [0, 91, 'RAGONDEAU Philomène', -1.5], [0, 91, '(22/12/2026 10:00)', 1.2], [0, 120, '1 soin']] },
      { nom: ['PRÉCAUTIONS RISQUE SUICIDAIRE'], corps: ['1 soin en continu, à partir du 22/12/2026 9h'].concat(SIGNEE) },
      // Liste des champs coupée par le DPI, sa fin en tête de la consigne ; puces écrites « ¿ » (0.192.0)
      { nom: ['SOIN DE DRAIN FICTIF ( : compresse sèche ) [Site /', 'Aspect , Volume / Couleur'], corps: ['1 soin, matin, à partir du 20/12/2026 matin, , Odeur ,', 'Avis demandé]compresse sèche +/- bande ¿', 'désinfection du site ¿ Peau autour : crème.', '¿ pose du recueil : compresse sèche'].concat(SIGNEE) },
      ['voie', 'Examen(s) de biologie'], { nom: ['BILAN SANGUIN FICTIF (NFS, IONO)'], corps: ['Demandé le 22/12/2026', 'Au plus tard le 24/12/2026'].concat(SIGNEE) }
    ];
  }
  /** Sauvegarde fictive : pour quatre patients, allergies, antécédents, soins et examens ; le dernier n'a pas de document d'allergies. */
  function fichiersDossiers() {
    var l = [];
    PAR_PATIENT.slice(0, 5).forEach(function (p, i) {
      var base = p.nom + p.prenom + (p.femme ? 'nee' : 'ne') + p.naissance + '_' + p.ipp + '/' + p.sejour + '/autres/';
      function ajouter(nom, faire) { l.push({ chemin: base + nom, taille: 9000, date: new Date(2026, 11, 24, 6, 0).getTime(), lire: faire }); }
      ajouter('prescriptionsRealisation.pdf', function () { return prescriptionsPdf(p, contenuSoins(i), i ? null : [['Allergies médicamenteuses :', 'PENICILLINE (FICTIVE), PRODUIT FICTIF'], ['Allergies alimentaires :', 'ARACHIDE (FICTIF)'], ['Antécédents médicaux :', 'Hypothyroïdie substituée depuis 2015, suivie'], ['', 'par le médecin traitant (fictif), Asthme (fictif)']]); });
      if (i < 4) ajouter('allergies_et_antecedents.pdf', function () { return allergiesPdf(p, contenuAllergies(i)); });
      if (i === 1) ajouter('antecedents_obstetricaux.pdf', function () { return allergiesPdf(p, [{ dit: 'Aucun antécédent obstétrical noté', x: 7 }], 'Antécédents obstétricaux'); });
    });
    return l;
  }
  /** Deux sauvegardes fictives successives (0.182.0) : documents refaits, changés, identiques, numérisés, abîmés ; une sortie et une entrée. */
  function fichiersDeuxSauvegardes() {
    return [0, 1].map(function (s) {
      var l = [], date = new Date(2026, 11, 24 + s, 6, 5).getTime(), quand = (24 + s) + '/12/2026 à 06:0' + s;
      PAR_PATIENT.slice(s, 7 + s).forEach(function (p, k) {
        var i = k + s, base = p.nom + p.prenom + (p.femme ? 'nee' : 'ne') + p.naissance + '_' + p.ipp + '/' + p.sejour + '/';
        function ajouter(nom, faire) { l.push({ chemin: base + nom, taille: 2048, date: date, lire: faire }); }
        ajouter('autres/allergies_et_antecedents.pdf', function () { return autrePdf('Allergies et antécédents', p, [[[250, 'Allergies']], [[40, 'Libellé'], [160, 'Criticité']], [[40, 'Arachide', 1], [160, 'Modérée']]].concat(s && i < 5 ? [[[40, 'Pollens', 1], [160, 'Modérée']], [[40, 'Saisi le 24/12/2026 par RAGONDEAU Philomène']]] : []), quand); });
        ajouter('autres/diagnostics.pdf', function () { return autrePdf('Diagnostics', p, [[[40, 'Diagnostic principal'], [300, 'F99 (fictif)']]], quand); });
        ajouter('autres/observations.pdf', function () { return autrePdf('Observations', p, [[[40, p.note]]]); });
        ajouter('autres/prescriptionsRealisation.pdf', function () { var c = JSON.parse(JSON.stringify(contenuPrescriptions(i))); if (s) c.forEach(function (x) { if (x.corps) x.corps = x.corps.map(function (t) { return t.replace('1 cpr, matin, midi, soir', '2 cpr, matin, midi, soir'); }); }); return prescriptionsPdf(p, c); });
        ajouter('documents/Courrier_' + p.nom + '_' + (5550000 + i) + '.pdf', function () { return pdf([[40, 800, 10, 0, ' ']]); });
        if (i === 2) ajouter('documents/Radio_' + p.nom + '.pdf', async function () { return enc.encode('%PDF-1.4 abîmé (fictif) ' + s); });
        ajouter('donneesPatient.js', async function () { return enc.encode('var a=1;'); });
      });
      return l;
    });
  }
  return { fichiersDossiers: fichiersDossiers, allergiesPdf: allergiesPdf, contenuAllergies: contenuAllergies, contenuSoins: contenuSoins, fichiersDeuxSauvegardes: fichiersDeuxSauvegardes, fichiersPrescriptions: fichiersPrescriptions, prescriptionsPdf: prescriptionsPdf, fichiers: fichiers, fichiersParPatient: fichiersParPatient, PAR_PATIENT: PAR_PATIENT, NOMS_PAR_PATIENT: NOMS_PAR_PATIENT, NOMS: NOMS, pdf: pdf, degonfle: degonfle };
});
