// SPDX-License-Identifier: EUPL-1.2
// Impression de documents d'une sauvegarde du DPI (0.181.0) : pages réunies sans perte, documents douteux refusés et nommés.
const test = require('node:test');
const assert = require('node:assert/strict');
const zlib = require('node:zlib');
const A = require('../app/js/pdf-assemblage.js');
const P = require('../app/js/analyse-dpi/pdf-lecture.js');
const demo = require('../app/js/demo-dpi.js');
const S = require('../app/js/module-secours.js');
const oct = (t) => Uint8Array.from(Buffer.from(t, 'latin1'));
const lisible = async (o) => (await P.lire(o, { pages: 100 })).lues.map((p) => p.lignes.map((l) => l.seg.map((s) => s.t).join(' ')).join('\n'));
/** PDF écrit à la main : objets 1 (catalogue), 2 (pages), puis `suite`. */
function pdf(suite, o = {}) {
  const l = [`<< /Type /Catalog /Pages 2 0 R ${o.catalogue || ''} >>`, `<< /Type /Pages /Kids [3 0 R] /Count 1 ${o.pages || ''} >>`].concat(suite); let t = '%PDF-1.4\n'; const pos = [];
  l.forEach((x, i) => { pos.push(t.length); t += `${i + 1} 0 obj\n${x}\nendobj\n`; }); const x = t.length;
  return t + `xref\n0 ${l.length + 1}\n0000000000 65535 f \n` + pos.map((p) => String(p).padStart(10, '0') + ' 00000 n \n').join('') + `trailer\n<< /Size ${l.length + 1} /Root 1 0 R ${o.fin || ''} >>\nstartxref\n${x}\n%%EOF\n`;
}
const flux = (t, d = '') => `<< ${d} /Length ${t.length} >>\nstream\n${t}\nendstream`;
const F = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>', TXT = (t) => flux(`BT /F1 12 Tf 50 700 Td (${t}) Tj ET`);
const page = (d = '') => `<< /Type /Page /Parent 2 0 R /Contents 4 0 R ${d} >>`, HER = '/MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> >>';

test('documents réunis : ordre, mention, recto verso, propriétés héritées', async () => {
  const r = await A.assembler([{ octets: oct(demo.pdf(['Premier'])), mention: 'Sauvegarde é (fictif)' }, { octets: oct(pdf([page(), TXT('Second'), F], { pages: HER })), mention: 'M2' }], { rectoVerso: true, imprimer: true });
  assert.deepEqual([r.refus, r.repris, r.pages], [[], [0, 1], 3]);
  const t = await lisible(r.octets);
  assert.match(t[0], /Premier[\s\S]*Sauvegarde é \(fictif\) · page 1 \/ 1/); assert.equal(t[1], ''); assert.match(t[2], /Second[\s\S]*M2 · page 1 \/ 1/);
  const brut = Buffer.from(r.octets).toString('latin1'); assert.match(brut, /\/S \/Named \/N \/Print/);
  assert.equal((await A.assembler([{ octets: oct(demo.pdf(['x'])) }, { octets: oct(demo.pdf(['y'])) }])).pages, 2);
});

test('dernière version d’un document modifié : jamais l’ancienne', async () => {
  const v1 = pdf([page(HER), TXT('ANCIENNE'), F]), prec = /startxref\n(\d+)/.exec(v1)[1], n = TXT('NOUVELLE');
  const place = v1.length, corps = v1 + `4 0 obj\n${n}\nendobj\n`;
  const v2 = corps + `xref\n4 1\n${String(place).padStart(10, '0')} 00000 n \ntrailer\n<< /Size 6 /Root 1 0 R /Prev ${prec} >>\nstartxref\n${corps.length}\n%%EOF\n`;
  const t = (await lisible((await A.assembler([{ octets: oct(v2) }])).octets)).join(); assert.match(t, /NOUVELLE/); assert.doesNotMatch(t, /ANCIENNE/);
});

test('objets et table compressés, prédicteur compris', async () => {
  const groupe = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>', page(HER), F], nums = [1, 2, 3, 5]; let pos = 0;
  const tete = groupe.map((x, i) => { const r = `${nums[i]} ${pos}`; pos += x.length + 1; return r; }).join(' ') + ' ', z = zlib.deflateSync(Buffer.from(tete + groupe.join(' '))).toString('latin1');
  let t = '%PDF-1.5\n'; const p4 = t.length; t += `4 0 obj\n${TXT('Compact')}\nendobj\n`; const p6 = t.length; t += `6 0 obj\n${flux(z, `/Type /ObjStm /N 4 /First ${tete.length} /Filter /FlateDecode`)}\nendobj\n`; const p7 = t.length;
  const l = [[0, 0, 0], [2, 6, 0], [2, 6, 1], [2, 6, 2], [1, p4, 0], [2, 6, 3], [1, p6, 0], [1, p7, 0]].map((x) => [x[0], x[1] >> 8, x[1] & 255, x[2]]);
  const pred = Buffer.concat(l.map((x, i) => Buffer.from([2].concat(x.map((v, k) => (v - (i ? l[i - 1][k] : 0)) & 255))))), x = zlib.deflateSync(pred).toString('latin1');
  t += `7 0 obj\n${flux(x, '/Type /XRef /Size 8 /W [1 2 1] /Root 1 0 R /Filter /FlateDecode /DecodeParms << /Predictor 12 /Columns 4 >>')}\nendobj\nstartxref\n${p7}\n%%EOF\n`;
  const r = await A.assembler([{ octets: oct(t) }]); assert.deepEqual(r.refus, []); assert.match((await lisible(r.octets))[0], /Compact/);
});

test('annotation visible dessinée dans la page, annotation masquée laissée de côté', async () => {
  const forme = (t) => flux(`BT /F1 9 Tf 2 2 Td (${t}) Tj ET`, '/Type /XObject /Subtype /Form /BBox [0 0 100 20] /Resources << /Font << /F1 5 0 R >> >>');
  const o = pdf([page(HER + ' /Annots [6 0 R 8 0 R]'), TXT('Corps'), F, '<< /Subtype /Stamp /Rect [100 100 300 140] /F 4 /AP << /N 7 0 R >> >>', forme('Signe'), '<< /Subtype /Stamp /Rect [100 200 300 240] /F 2 /AP << /N 9 0 R >> >>', forme('Cache')]);
  const t = (await lisible((await A.assembler([{ octets: oct(o) }])).octets))[0]; assert.match(t, /Signe/); assert.doesNotMatch(t, /Cache/);
});

test('document protégé, abîmé, incomplet à l’affichage : refusé avec sa raison, les autres restent', async () => {
  const bon = oct(demo.pdf(['Bon'])), entier = pdf([page(HER), TXT('x'), F]);
  const l = [oct(pdf([page(HER), TXT('x'), F], { fin: '/Encrypt 5 0 R' })), oct(entier.slice(0, 300)), oct('bonjour'), oct(entier.replace('4 0 obj', '9 0 obj')), oct(pdf([page(HER), TXT('x'), F], { catalogue: '/OCProperties << /D << /OFF [5 0 R] >> >>' })), oct(pdf([page(HER + ' /Annots [6 0 R]'), TXT('x'), F, '<< /Subtype /Widget /FT /Tx /V (Valeur) /Rect [0 0 9 9] >>'])), bon];
  const r = await A.assembler(l.map((octets) => ({ octets }))); assert.deepEqual(r.repris, [6]); assert.equal(r.refus.length, 6);
  assert.match(r.refus[0].raison, /mot de passe/); assert.match(r.refus[4].raison, /masquées/); assert.match(r.refus[5].raison, /formulaire/);
  assert.match((await lisible(r.octets))[0], /Bon/); assert.equal((await A.assembler([{ octets: l[1] }])).octets, null);
});

test('texte simple : pages, accents, caractère impossible signalé', async () => {
  const r = await A.assembler([{ octets: A.depuisTexte(Array.from({ length: 70 }, (_, i) => 'Ligne é (' + i + ')').join('\r\n')) }]); assert.equal(r.pages, 2);
  assert.match((await lisible(r.octets))[1], /Ligne é \(69\)/); assert.equal(A.depuisTexte('dose ≥ 2'), null);
});

test('journal : impression acceptée avec les droits de lecture, nombre de documents contrôlé', () => {
  const E = { etat: 'accord', date: '2026-12-22', auteur: 'Direction (fictif)', dpoInforme: '2026-12-21' }, cfg = { validations: { etats: { 'secours-dpi': E, 'copie-sauvegarde-dpi': E } }, services: [{ code: 'U1', libelle: 'U1' }] };
  const etat = S.reduire([{ v: 1, id: 'e1', at: '2026-12-29T08:00:00.000Z', by: 'ide', type: 'SECOURS_ACTIVATION', data: { id: 'I1', service: 'U1', motif: 'Panne du DPI', debut: '2026-12-29T08:00' } }]);
  const essai = (roles, d, e) => S.controler('SECOURS_SAUVEGARDE', Object.assign({ service: 'U1', copie: '20261229-070000-' + 'a'.repeat(32) + '.tdpi', forme: 'imprime', documents: 3 }, d), { compte: { id: 'x', roles, services: ['U1'] }, etat: e || etat, config: cfg });
  essai(['IDE'], { iep: '7900121' }); assert.throws(() => essai(['AS']), /rôle autorisé/); assert.throws(() => essai(['IDE'], {}, S.reduire([])), /mode secours/);
  for (const documents of [0, -1, 1.5, '3']) assert.throws(() => essai(['IDE'], { documents }), /inconnue/);
});
