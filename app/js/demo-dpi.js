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
    function mettre(nom, contenu) { l.push({ nom: base + nom, contenu: enc.encode(contenu) }); }
    (o.patients || patients(t, o.naissances)).forEach(function (p) {
      var iep = '7' + p.ipp, rep = (p.nom + p.prenom + (p.sexe === 2 ? 'nee' : 'ne') + p.nomNaissance).replace(/ \(fictif\)/g, '').replace(/ /g, '_').toUpperCase().replace(/(NEE|NE)(?=[A-Z]+$)/, function (x) { return x.toLowerCase(); }) + '_' + p.ipp + '/' + iep;
      var complet = p.nom + ' ' + p.prenom + (p.sexe === 2 ? ' née ' : ' né ') + p.nomNaissance, ne = jour(Date.parse(p.naissance + 'T12:00:00'));
      function doc(libelle, url, type) { return [libelle, heure(t), '4-EVT', url, '.PDF', '', jour(t) + ' - 06:00:00', type || libelle]; }
      var docs = [doc('Allergies et antécédents', 'autres/allergies_et_antecedents.pdf'), doc('Historique prescriptions/réalisations', 'autres/prescriptionsRealisation.pdf'), doc('Courrier d’entrée (fictif)', 'documents/Courrier_entree_' + p.ipp + '.pdf', 'Courrier')];
      docs.forEach(function (d) { mettre(rep + '/' + d[3], pdf([d[0], complet, 'Document entierement fictif'].concat((p.textes || {})[d[3].split('/').pop().replace(/_\d+/g, '')] || []))); });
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
