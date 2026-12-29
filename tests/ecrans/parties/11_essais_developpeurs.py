# SPDX-License-Identifier: EUPL-1.2
"""Parcours des écrans, partie 11 : options pour les développeurs, batterie d'essais complète de Tessera, rapport.
Lancée par tests/ecrans/parcours.py (données fictives uniquement) ; repart d'une démonstration neuve."""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from commun import *

with parcours() as (a, ctx, nav):
    a.evaluate("() => { const A = SIC.ui.App; A.sousOngletAdmin = 'developpeurs'; SIC.ui.ouvrirFenetre('admin', 'admin'); }"); time.sleep(1.5)
    verifier(a.locator('[data-essais]').count() == 1 and a.locator('[data-essais-donnees]').is_disabled(), 'essais : page des développeurs, dossier des données non proposé en démonstration')
    a.evaluate('SIC.ui.App.session.synchroniser()'); a.evaluate('() => { window.__ids = new Set(SIC.ui.App.session.evts.map(e => e.id)); }')
    a.locator('[data-essais-lancer]').click(); time.sleep(1)
    verifier(a.locator('.essais-voile progress').count() == 1, 'essais : avancement affiché')
    for _ in range(260):
        if a.locator('.essais-voile').count() == 0: break
        time.sleep(1)
    verifier(a.locator('.essais-voile').count() == 0 and a.locator('[data-essais-resultats]').count() == 1, 'essais : terminés, résultats affichés')
    l = a.evaluate('SIC.ui.essais.dernier().res')
    print('\n'.join('  ' + x['etat'] + ' ' + x['code'] + ' ' + x['titre'] + ' | ' + x['detail'][:600].replace('\n', ' / ') for x in l), flush=True)
    # Refus provoqués par l'essai A07 (connexion sortante, code ajouté) : attendus, les autres erreurs comptent
    erreurs[:] = [e for e in erreurs if 'version.js?essai=1' not in e and "'TrustedScript' assignment" not in e]
    ko = [x['code'] for x in l if x['etat'] == 'echec']
    verifier(not ko, 'essais : aucun échec sur ce navigateur (' + ', '.join(ko) + ')')
    faits = {x['code'] for x in l if x['etat'] in ('ok', 'attention', 'info')}
    verifier({'A05', 'A07', 'B02', 'B04', 'C07', 'D06', 'F12', 'F17', 'G01', 'G04', 'H03', 'I01', 'J04'} <= faits, 'essais : navigateur, socle, stockage, parcours, modules, exports, écrans et données en service essayés')
    ajoutees = a.evaluate("SIC.ui.App.session.evts.filter(e => !window.__ids.has(e.id)).map(e => e.type + ' ' + (e.data.action || e.data.cle || '') + ' ' + e.at)")
    verifier(not ajoutees, 'essais : aucune saisie ajoutée aux données en service (' + ', '.join(ajoutees) + ')')
    verifier(a.evaluate("(async () => { const r = await navigator.storage.getDirectory(); let n = 0; for await (const x of r.keys()) if (x.startsWith('essai-')) n++; return n; })()") == 0, 'essais : dossiers provisoires effacés')
    verifier(a.evaluate('SIC.ui.App.sousOngletAdmin') == 'developpeurs' and a.locator('[data-essais]').count() == 1, 'essais : retour à l’écran de départ')
    capture(a, 'essais-resultats')
    with a.expect_download() as d: a.get_by_role('button', name='Enregistrer le rapport').click()
    t = open(d.value.path(), encoding='utf-8-sig').read()
    noms = [x for x in a.evaluate("SIC.ui.App.session.comptes.map(c => c.nom)") if len(x) > 6]
    verifier(t.startswith('Tessera Santé : rapport') and d.value.suggested_filename.endswith('.txt') and not any(x in t for x in noms) and 'localhost' not in t, 'essais : rapport enregistré, sans nom d’agent ni adresse')
    print('Fichier non reçu à l’ouverture (0.168.1) : page rechargée seule, puis message, jamais d’outil incomplet')
    pertes = {'reste': 1, 'fichier': 'module-patients.js'}
    def perdre(route):
        if pertes['reste'] > 0 and route.request.url.endswith('/' + pertes['fichier']): pertes['reste'] -= 1; route.abort()
        else: route.continue_()
    c2 = nav.new_context(locale='fr-FR'); o = c2.new_page(); o.route('**/*.js', perdre); o.goto(ARGS.url)
    o.get_by_role('button', name='Mode démonstration (données fictives)').wait_for(timeout=30000)
    verifier(o.evaluate("SIC.modules.liste().some(m => m.id === 'patients') && SIC.ouverture.rechargements().n === 1"), 'ouverture : fichier perdu une fois, page rechargée, module Patients présent')
    o.evaluate('SIC.chargement.pret().then(() => true)'); time.sleep(1); pertes.update(reste=1, fichier='ui-agenda.js'); o.goto(ARGS.url)
    # Rien évaluer avant le rechargement : evaluate compte comme une action de l'agent, et time.sleep suspend les fichiers interceptés
    o.wait_for_timeout(8000)
    verifier(attendre_vrai(o, "SIC.ouverture && SIC.ouverture.rechargements().n === 1 && SIC.chargement.etat().fin && !SIC.chargement.etat().erreur"), 'ouverture : écran de module perdu une fois, page rechargée')
    pertes.update(reste=99, fichier='module-patients.js'); o.goto(ARGS.url); alerte = o.get_by_role('alert'); alerte.wait_for(timeout=30000)
    verifier('js/module-patients.js' in alerte.inner_text() and o.get_by_role('button', name='Mode démonstration (données fictives)').count() == 0, 'ouverture : fichier toujours absent, outil non démarré, fichier nommé'); capture(o, 'ouverture-incomplete')
    pertes['reste'] = 0; o.get_by_role('button', name='Recharger la page').click(); o.get_by_role('button', name='Mode démonstration (données fictives)').wait_for(timeout=30000)
    verifier(o.get_by_role('alert').count() == 0, 'ouverture : fichier revenu, outil ouvert'); c2.close()
    print('Copies périmées du navigateur (0.176.0) : relecture sur le serveur, comme Ctrl + F5')
    import functools, http.server, threading
    publie = {'ancien': True}
    class Site(http.server.SimpleHTTPRequestHandler):   # comme GitHub Pages : chaque fichier gardé dix minutes par le navigateur
        def log_message(self, *x): pass
        def end_headers(self): self.send_header('Cache-Control', 'max-age=600'); super().end_headers()
        def do_GET(self):
            if not (publie['ancien'] and self.path.endswith('/js/version.js')): return super().do_GET()
            b = b"(self.SIC = self.SIC || {}).VERSION = '0.0.1';"
            self.send_response(200); self.send_header('Content-Type', 'text/javascript'); self.send_header('Content-Length', str(len(b))); self.end_headers(); self.wfile.write(b)
    site = http.server.ThreadingHTTPServer(('localhost', 0), functools.partial(Site, directory=RACINE)); threading.Thread(target=site.serve_forever, daemon=True).start()
    c3 = nav.new_context(locale='fr-FR'); o = c3.new_page(); o.goto('http://localhost:%d/app/' % site.server_port); pret = o.get_by_role('button', name='Mode démonstration (données fictives)'); pret.wait_for(timeout=30000)
    r = o.evaluate('SIC.ouverture.rafraichir()')
    verifier(r and r['ecarts'] == ['js/version.js'], 'relecture : version pas encore entièrement publiée, reconnue')
    publie['ancien'] = False; o.reload(); pret.wait_for(timeout=30000)
    verifier(o.evaluate('SIC.VERSION') == '0.0.1', 'relecture : un simple rechargement garde l’ancien fichier')
    o.evaluate("localStorage.setItem('essai-garde', '1')"); r = o.evaluate('SIC.ouverture.rafraichir()'); o.reload(); pret.wait_for(timeout=30000)
    verifier(r and r['ecarts'] == [] and o.evaluate('SIC.VERSION') == r['version'], 'relecture : nouvelle version chargée')
    verifier(o.evaluate("localStorage.getItem('essai-garde')") == '1', 'relecture : réglages du poste gardés'); c3.close(); site.shutdown()
    # Avant la connexion : mêmes essais, sans les écrans ni les données en service
    a.evaluate('SIC.ui.verrouiller()'); time.sleep(1.5)
    a.get_by_role('button', name='Essais de l’outil sur ce poste').click(); time.sleep(1); dp = a.locator('dialog[open]')
    verifier(dp.locator('fieldset input').count() == 7, 'essais avant la connexion : sept groupes proposés')
    for i in range(7):
        if 'Chiffrement' not in dp.locator('fieldset label').nth(i).inner_text(): dp.locator('fieldset input').nth(i).uncheck()
    dp.locator('[data-essais-lancer]').click(); a.locator('dialog[open] [data-essais-resultats]').wait_for(timeout=60000)
    verifier('0 échec' in dp.locator('[data-essais-resultats]').inner_text(), 'essais avant la connexion : chiffrement essayé'); capture(a, 'essais-avant-connexion')

    print('Analyse de la sauvegarde du DPI (0.159.0) : page autonome, sauvegarde fictive')
    b = ctx.new_page(); b.on('pageerror', lambda e: erreurs.append('analyse : ' + str(e))); b.on('console', lambda m: erreurs.append('analyse : ' + m.text) if m.type == 'error' else None)
    b.goto(ARGS.url + 'analyse-dpi.html'); b.get_by_role('button', name='Essayer avec des fichiers fictifs en vrac').click()
    r = b.locator('[data-rapport]'); r.wait_for(timeout=30000); t = r.input_value()
    verifier('SORTE 1 : PDF' in t and 'prescripteur' in t and 'HL7 version 2' in t, 'analyse : rapport préparé, formats reconnus')
    verifier(b.evaluate("() => { const t = document.querySelector('[data-rapport]').value.normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').toLowerCase(); return SIC.analyseDpi.exemples.NOMS.filter(n => t.includes(n)).join(); }") == '', 'analyse : aucun nom, produit ni numéro dans le rapport')
    b.locator('[data-intitules] label', has_text='Référent Quintefeuille').locator('input').check(); verifier('Référent Quintefeuille' in r.input_value(), 'analyse : intitulé lisible seulement une fois coché')
    b.locator('[data-intitules] label', has_text='Référent Quintefeuille').locator('input').uncheck(); verifier('Quintefeuille' not in r.input_value(), 'analyse : intitulé décoché, de nouveau masqué')
    with b.expect_download() as d: b.get_by_role('button', name='Enregistrer le rapport').click()
    verifier(d.value.suggested_filename == 'analyse-sauvegarde-dpi.txt', 'analyse : rapport enregistré'); capture(b, 'analyse-sauvegarde-dpi')
    b.get_by_role('button', name='Essayer avec une sauvegarde fictive').click(); b.get_by_role('heading', name='2. Relire les mots laissés lisibles').wait_for(timeout=30000)
    t = r.input_value(); verifier('8 dossiers de patients' in t and 'Criticité' in t and 'prescriptionsRealisation.pdf' in t and '[professionnel]' in t, 'analyse par patient : textes du logiciel lisibles')
    verifier(b.evaluate("() => { const t = document.querySelector('[data-rapport]').value.normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').toLowerCase(), E = SIC.analyseDpi.exemples; return E.NOMS_PAR_PATIENT.concat(...E.PAR_PATIENT.map(p => [p.ipp, p.sejour, p.ne, p.tel])).filter(n => t.includes(n)).join(); }") == '', 'analyse par patient : aucune donnée de patient dans le rapport')
    b.locator('[data-intitules] label', has_text='Criticité').locator('input').uncheck(); verifier('Criticité' not in r.input_value(), 'analyse par patient : mot décoché, masqué'); capture(b, 'analyse-sauvegarde-dpi-patients')

    print('Allergies, antécédents, soins et examens de la sauvegarde du DPI (0.189.0) : essai sur des documents fictifs')
    b.get_by_role('button', name='Essayer avec des dossiers fictifs').click(); z = b.locator('[data-dossiers]'); z.wait_for(timeout=30000)
    verifier('Lus chez 5 patients : 3 allergies, 5 antécédents, 20 soins et surveillances, 5 examens' in z.locator('[data-chiffres]').inner_text(), 'dossiers : éléments lus et comptés')
    verifier('Rubriques à remplir' in z.inner_text() and '\n- désinfection du site\n- Peau autour : crème.' in z.inner_text(), 'dossiers : consigne d’un soin séparée des champs du DPI, en étapes (0.192.0)')
    verifier('SUBSTANCE FICTIVE' in z.inner_text() and 'Signée dans le DPI' in z.inner_text() and z.locator('[data-ecart]').count() <= 1 and 'Modérée' in z.inner_text() and 'Non Confirmé' in z.inner_text() and 'Dernière validation' in z.inner_text(), 'dossiers : statut, certitude et dernière validation affichés')
    z.get_by_role('button', name='Lecture juste').first.click(); bilan = b.locator('[data-bilan]'); t = bilan.input_value()
    verifier('allergie, lecture juste : 1' in t and 'arachide' not in t.lower() and 'asthme' not in t.lower(), 'dossiers : contrôle repris, aucun élément écrit dans le bilan')
    z.get_by_label('Patient', exact=True).select_option('4'); verifier('cela ne veut pas dire qu’il n’y en a pas' in z.inner_text(), 'dossiers : une absence n’est jamais dite « aucune allergie »'); capture(b, 'analyse-allergies-soins')

    print('Lecture des prescriptions de la sauvegarde du DPI (0.178.0) : essai sur des documents fictifs')
    b.get_by_role('button', name='Essayer avec des prescriptions fictives').click(); z = b.locator('[data-prescriptions]'); z.wait_for(timeout=30000)
    verifier('20 traitements lus chez 4 patients' in z.locator('[data-chiffres]').inner_text(), 'prescriptions : traitements lus et comptés')
    verifier(z.locator('.rx-lue').count() == 3 and '1 cpr : 08:00 ; 2 cpr : 20:00' in z.inner_text(), 'prescriptions : quantité propre à chaque prise, à côté du texte du DPI')
    z.get_by_role('button', name='Lecture juste').first.click(); bilan = b.locator('[data-bilan]'); verifier('lecture juste, dite comprise : 1' in bilan.input_value(), 'prescriptions : contrôle de la personne repris dans le bilan')
    z.get_by_role('button', name='Patient suivant').click(); verifier('ni heure ni moment dans le DPI' in z.inner_text() and 'coupée par un changement de page' in z.inner_text(), 'prescriptions : lignes à relire signalées')
    z.get_by_label('Patient', exact=True).select_option('3'); verifier('patch gardé 24 h' in z.inner_text() and 'crème hyperprotéinée' in z.inner_text() and z.locator('[data-prises]').count() == 4, 'prescriptions : patch, pot et tableau des prises lus (0.190.0)'); verifier(z.inner_text().count('Phrase entière :') == 2 and '2 sur 2 de la même prescription' in z.inner_text(), 'prescriptions : deux prescriptions en une, reliées par « ET » (0.191.0)'); z.get_by_label('Patient', exact=True).select_option('1')
    z.get_by_label('Montrer aussi les soins et les surveillances').check(); verifier(z.locator('.rx-lue').count() == 4, 'prescriptions : soins et surveillances affichés sur demande')
    verifier(b.evaluate("() => { const t = document.querySelector('[data-bilan]').value.normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').toLowerCase(), E = SIC.analyseDpi.exemples; return E.NOMS_PAR_PATIENT.concat('loxapine', 'metformine', '2026').filter(n => t.includes(n)).join(); }") == '', 'prescriptions : aucune donnée de patient ni médicament dans le bilan'); capture(b, 'lecture-prescriptions-dpi')
    with b.expect_download() as d: b.get_by_role('button', name='Enregistrer le bilan').click()
    verifier(d.value.suggested_filename == 'essai-lecture-prescriptions.txt', 'prescriptions : bilan enregistré')

    print('Comparaison du contenu des documents entre deux sauvegardes du DPI (0.182.0) : essai sur des documents fictifs')
    b.get_by_role('button', name='Essayer avec deux sauvegardes fictives').click(); z = b.locator('[data-comparaison]'); z.wait_for(timeout=30000)
    verifier('Pollens' in z.inner_text() and 'Seulement dans le second relevé' in z.inner_text(), 'comparaison : ligne ajoutée montrée')
    z.get_by_label('Votre contrôle').select_option('juste'); bilan = b.locator('[data-bilan-comparaison]'); verifier('comparaison juste : 1' in bilan.input_value(), 'comparaison : contrôle repris dans le bilan')
    b.get_by_label('Le papier est-il conforme').select_option('conforme à l’original'); verifier('Papier : conforme' in bilan.input_value(), 'comparaison : essai d’impression repris dans le bilan')
    verifier(b.evaluate("() => { const t = document.querySelector('[data-bilan-comparaison]').value.normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').toLowerCase(), E = SIC.analyseDpi.exemples; return E.NOMS_PAR_PATIENT.concat('loxapine', 'pollens', '2026').filter(n => t.includes(n)).join(); }") == '', 'comparaison : aucune donnée de patient ni médicament dans le bilan'); capture(b, 'comparaison-documents-dpi')
    with b.expect_download() as d: b.get_by_role('button', name='Enregistrer le bilan').click()
    verifier(d.value.suggested_filename == 'essai-comparaison-documents.txt', 'comparaison : bilan enregistré')
    b.close()
