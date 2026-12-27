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
  /** PDF d'une page : textes [x, y, corps, gras, texte], contenu compressé. */
  async function pdf(textes) {
    function ch(s) { return '(' + s.replace(/[\\()]/g, '\\$&') + ')'; }
    var flux = await degonfle(latin('40 60 515 700 re S\n' + textes.map(function (t) { return 'BT /F' + (t[3] ? 2 : 1) + ' ' + t[2] + ' Tf ' + (t[5] || '1 0 0 1') + ' ' + t[0] + ' ' + t[1] + ' Tm ' + ch(t[4]) + ' Tj ET'; }).join('\n')));
    var o = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>', '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> /Contents 4 0 R >>', null,
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>', '<< /Producer (JasperReports) /Author (Quintefeuille) >>'];
    var m = [latin('%PDF-1.4\n')], pos = [], n = 9;
    o.forEach(function (t, i) { pos.push(n); var p = t === null ? [latin((i + 1) + ' 0 obj\n<< /Length ' + flux.length + ' /Filter /FlateDecode >>\nstream\n'), flux, latin('\nendstream\nendobj\n')] : [latin((i + 1) + ' 0 obj\n' + t + '\nendobj\n')]; p.forEach(function (x) { m.push(x); n += x.length; }); });
    m.push(latin('xref\n0 8\n0000000000 65535 f \n' + pos.map(function (p) { return String(p).padStart(10, '0') + ' 00000 n \n'; }).join('') + 'trailer\n<< /Size 8 /Root 1 0 R /Info 7 0 R >>\nstartxref\n' + n + '\n%%EOF\n'));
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
  function autrePdf(titre, p, corps) {
    var t = [[230, 800, 14, 1, titre], [40, 770, 11, 1, p.nom.replace(/_/g, ' ') + ' ' + p.prenom.replace(/_/g, ' ') + (p.femme ? ' née ' : ' né ') + p.naissance.replace(/_/g, ' ')], [480, 770, 11, 0, 'IPP : ' + p.ipp], [40, 750, 11, 0, (p.femme ? 'née' : 'né') + ' le ' + p.ne], [180, 750, 11, 0, p.age + ' ans'], [280, 750, 11, 0, 'Sexe : ' + (p.femme ? 'F' : 'M')]], y = 710;
    corps.forEach(function (l) { l.forEach(function (c) { t.push([c[0], y, 10, c[2] ? 1 : 0, c[1]]); }); y -= 16; });
    t.push([40, 30, 8, 0, 'Imprimé le 24/12/2026 à 06:00 par Mme Bérengère Quintefeuille'], [520, 30, 8, 0, 'Page 1/1']); return pdf(t);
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
  return { fichiers: fichiers, fichiersParPatient: fichiersParPatient, PAR_PATIENT: PAR_PATIENT, NOMS_PAR_PATIENT: NOMS_PAR_PATIENT, NOMS: NOMS, pdf: pdf, degonfle: degonfle };
});
