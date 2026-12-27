# À documenter (fichier de travail)

Mise à jour des documents reportable (décision du porteur du 11 novembre 2026) : la fusion dans `main` peut se faire sans elle (`CLAUDE.md` § 6). Ce fichier garde tout ce qu'il faudra écrire, pour ne rien perdre. **Chaque nouveau développement y ajoute ses lignes**, sur `main` comme dans une branche. Il est vidé quand le porteur demande la mise à jour des documents.

*Vidé le 26 décembre 2026 (version 0.165.0) : le contenu des versions 0.158.0 à 0.165.0 est repris dans les documents de référence et gardé en détail dans `docs/historique-decisions.md`.*

## Version 0.166.0 — Expertise ordonnée par le juge (26 décembre 2026)

*Déjà à jour : `kit/18` § 4 bis, `kit/23` § 6, `docs/evolutions-futures.md`, `docs/architecture.md` et `docs/reprise.md` (reste à faire), `CHANGELOG.md`.*

- **Décision du porteur** (26 décembre 2026) : ajouter la prolongation de 14 jours, laissée à trancher par la revue générale (0.165.0).
- **Règle** (art. L. 3211-12-1, I, relu sur Légifrance) : expertise ordonnée avant la fin du délai de 12 jours ou de 6 mois ; délai prolongé de 14 jours au plus à compter de l'ordonnance ; hospitalisation complète maintenue jusqu'à la décision du juge.
- **Saisie** : `LEGAUX_FAIT`, `ty` « juge », `etat` « expertise », `date` (ordonnance), `limite` (date fixée par le juge, facultative, dans les 14 jours) ; rangée à part (`expertises`), la décision reste attendue ; retrait par `LEGAUX_ANNULATION` avec motif. Calcul : `prolonger` (`app/js/module-legaux.js`). Mêmes droits que « Noter la réception » (secrétaire, cadre).
- **Choix de Claude, à confirmer** : 14 jours comptés du lendemain de l'ordonnance, jusqu'à la fin du quatorzième jour ; délai jamais raccourci si l'ordonnance est ancienne ; ordonnance postérieure au délai sans effet.
- **À reprendre dans** : `docs/historique-decisions.md`, `docs/architecture.md` § 7 octodecies.
- **À valider** (direction juridique) : cette lecture de l'article (`kit/18` § 4 bis).

## 0.167.0 — Barre et Paramètres par groupes activés par défaut

Demande du porteur du 26 décembre 2026. `groupesBarre.active` vaut oui quand il n'a jamais été réglé (`app/js/groupes-barre.js`) ; un « non » enregistré par l'établissement et le choix de chaque agent sont gardés. Textes déjà corrigés : `CLAUDE.md` § 3, `docs/architecture.md` § 7 quindecies, `kit/03`, `kit/06`, `kit/08`. Reste à faire (PDF régénérés avec la 0.167.1) : captures du guide IDE / AS (elles montrent un bouton par module), entrée du `CHANGELOG.md`, renvois « Administration → … » des guides à compléter par « Paramètres ».

## 0.167.1 — Dépôt transféré à l'organisation GitHub `tessera-sante`

Décision du porteur du 26 décembre 2026 (continuité du projet) : le dépôt passe du compte `rodtrip2` à l'organisation `tessera-sante` ; site publié : `https://tessera-sante.github.io/tessera-sante/`. GitHub redirige les liens du dépôt, pas ceux du site.

- **Déjà fait** : adresses de l'application (À propos), des scripts du kit, du catalogue, de `README.md`, `CLAUDE.md`, de la documentation et du kit ; procédure des copies déjà installées (`kit/03` § 3 bis) ; `kit/21` § 7 ; PDF régénérés.
- **Laissé tel quel** : dépôt `rodtrip2/Suivi-mesures-isocont` (non transféré) ; anciennes entrées du `CHANGELOG.md` ; module d'exemple « pharmacie » (version 1.5.0 figée par ses empreintes : son lien `depot`, redirigé par GitHub, sera corrigé à sa prochaine version).
- **À ne jamais faire** : recréer un dépôt `rodtrip2/tessera-sante`, ce qui supprimerait les redirections de GitHub.
- **À reprendre dans** : `CHANGELOG.md`, `docs/historique-decisions.md`, `docs/reprise.md`.
- **À valider** : autorisation de `https://tessera-sante.github.io` par le proxy (service informatique) ; membres de l'organisation et double authentification exigée (responsable de la sécurité informatique).

## 0.168.0 — Analyse de la sauvegarde du DPI : un dossier par patient (27 décembre 2026)

- **Demande du porteur** (27 décembre 2026) : le premier rapport masquait trop ; ne filtrer que les données des patients et laisser le reste.
- **Rangement reconnu** (décrit par le porteur) : `NOMPRENOMneNOMDENAISSANCE_IPP` ou `NOMPRENOMneeNOMDENAISSANCE_IPP` (espace d'un nom composé remplacé par `_`), puis un dossier par numéro de séjour ; dedans, `documents` (documents du patient, numérisés ou créés dans le DPI) et `autres` (données du DPI, un PDF par sorte de donnée, nommé d'après elle), plus des fichiers `.js` de données et une page de lecture ; à la racine, la liste des patients (`.js`) et les dates des documents.
- **Règles** (`app/js/analyse-dpi/par-patient.js`) : identité tirée du nom du dossier, des fichiers de données (proches et adresse compris) et des en-têtes ; un mot ou un nombre reste lisible s'il est partagé, avec le mot voisin, par au moins trois patients et un quart de ceux qui ont ce document ; sinon `[texte]` ou `[nombre]` ; longs textes : `[texte libre]`. Moins de trois patients : seulement les mots du soin et ceux communs à toute la sauvegarde. Contenu de `documents` jamais ouvert.
- **Choix de Claude, à confirmer** : noms des professionnels masqués aussi (« Saisi par… », « Dr… », prénoms courants) ; mots pouvant être un nom proposés à la relecture, à décocher.
- **PDF imprimés en largeur sur une page en hauteur** : le texte tourné d'un quart ou d'un demi-tour est remis dans le sens de lecture (`pdf-lecture.js`) ; il était écarté, et le document annoncé à tort comme une image.
- **Autre rangement** : règles de la 0.159.0 inchangées.
- **À reprendre dans** : `docs/architecture.md` § 8 (structure de la sauvegarde), `docs/fiche-technique.md`, `docs/evolutions-futures.md` (import de la sauvegarde), `kit/13`, `kit/14`, `kit/22`.

## 0.168.1 — Ouverture incomplète : page rechargée, démarrage refusé (27 décembre 2026)

- **Origine** : rapport d'essais du porteur, première ouverture sur un poste personnel : `js/module-patients.js` non reçu, outil ouvert sans le module Patients (25 modules sur 26) et sans blocage de la connexion.
- **Règle** (`app/js/ouverture.js`, premier fichier de la page) : Tessera ne démarre que si tous les scripts de `index.html` sont reçus ; sinon rechargement automatique, deux fois au plus (compte gardé dans la mémoire de l'onglet, oublié après deux minutes), puis message avec la liste des fichiers. Feuille de style absente : mêmes rechargements, sans bloquer ensuite.
- **Suite de l'outil** (`chargement.js`) : même rechargement, seulement si l'agent n'a encore rien fait dans la page ; sinon le message existant, connexion bloquée.
- **Rapport d'essais** : B02 échoue si un fichier de la page n'est pas reçu et indique les rechargements faits ; B04 échoue si un module de la page n'est pas déclaré.
- **À reprendre dans** : `docs/architecture.md` (socle, chargement), `docs/fiche-technique.md`, `CLAUDE.md` § 5 (chargement en trois temps), `kit/22` ou guide de dépannage (message affiché), `CHANGELOG.md`.

## 0.169.0 — Choix du patient en tête de la fenêtre « Patient » (27 décembre 2026)

- **Demande du porteur** (27 décembre 2026) : la liste des patients en haut à gauche, à la place du mot « Patient », pour ne plus la répéter dans chaque écran.
- **Réalisation** : `U.placerChoixPatient` (`app/js/ui.js`) reçoit le choix commun `RX.choixPatient` (`app/js/ui-prescriptions.js`) ; un module du dossier le déclare par `choixPatient: true` dans son interface. Barre avec un bouton par module : la liste reste dans la page.
- **Règle** : le patient choisi est gardé d'un onglet à l'autre ; s'il n'a rien à y montrer (sorti, module fermé dans son service, aucun suivi légal), l'écran le dit au lieu d'ouvrir le dossier d'un autre patient.
- **Onglets des fenêtres** (demande du porteur du 27 décembre 2026 : ceux de « Unité » dépassaient de l'écran) : à la ligne quand la largeur manque, à partir de 701 points de large ; en dessous (téléphone), une rangée qui défile.
- **Choix de Claude, à confirmer** : écrans de tout le service (Tour du service, Listes, Journal) : « Choisir un patient », qui ouvre son dossier ; rangement par chambre ou par nom au bas de la liste ; Documents légaux : patients avec un suivi légal d'abord, puis les autres ; changer de patient pendant la rédaction d'un document demande confirmation.
- **À reprendre dans** : `docs/architecture.md` § 7 quindecies, `docs/modules.md` (`choixPatient`), `CHANGELOG.md`, captures du guide IDE / AS si le plan de soins y figure.

## 0.170.0 — Se former : formations interactives, première formation sur Isocont (27 décembre 2026)

- **Demande du porteur** (27 décembre 2026) : formations interactives pour les agents ; première formation sur Isocont, à plusieurs niveaux ; chaque agent peut la faire ; elle est tracée et vérifiable par le cadre du service ; d'autres modules ensuite.
- **Module** « Se former » (`apprentissage`, `app/js/module-apprentissage.js`, `ui-apprentissage.js`), actif d'office, groupe Équipe ; distinct de « Formations » (départs en formation). Moteur commun : formation → niveaux → exercices → étapes ; une formation de plus = un fichier `app/js/formation-<module>.js` (`SIC.apprentissage.declarer`).
- **Exercice** : vrais écrans du module, dans un jeu fictif gardé en mémoire (`app/js/dossier-memoire.js`, `Session.ouvrirExercice`), sous une clé jetable. Rien n'est écrit sur le partage, ni dans le jeu de formation commun, ni au journal des exports. Réglages de l'établissement repris, médecins remplacés par des noms inventés. Les étapes vérifient la donnée enregistrée, pas les clics, et expliquent l'erreur.
- **Contenu Isocont** (`app/js/formation-isocont.js`). Niveau 1 : ajouter une mesure, patient sans fiche, surveillance de son poste, tiers prévenu ou tentative, arrêt. Niveau 2 : pause et reprise, contention pendant un isolement, mesure commencée ailleurs, décompte en PDF, rectifier une erreur ; pour le cadre, valider une correction. Un exercice que le rôle ou les réglages ne permettent pas n'est pas proposé (patient sans fiche pour un aide-soignant).
- **Trace** : avancement dans la préférence chiffrée de l'agent (`apprentissage`). Suivi du cadre : fonction soumise à avis `suivi-apprentissage`, **livrée désactivée** (délégué, ressources humaines, représentants du personnel). Saisies `APPRENTISSAGE_REUSSI` (par l'agent, à la fin du niveau : niveau, version, date, service) et `APPRENTISSAGE_VERIFIE` (par le cadre). Ni durée, ni erreurs. Réussites illisibles des autres agents au journal. Conservation : catégorie `apprentissage`, par année civile. Une nouvelle version d'un niveau le rend « à refaire ».
- **Accès** : « apprentissage.suivre » (tous les rôles fournis sauf intervenant extérieur ; à cocher pour un rôle créé par l'établissement), « apprentissage.verifier » (cadre, cadre supérieur). L'exercice demande l'accès au mode formation du compte (ouvert par défaut).
- **Choix de Claude, à confirmer** : contention, mesure commencée ailleurs et validation d'une correction ajoutées au niveau 2 ; aucun ordre imposé entre les niveaux ; bouton « Noter comme vérifié » du cadre ; pas d'attestation imprimable.
- **À reprendre dans** : `docs/architecture.md` (§ 7, nouveau module ; § 3, mode formation), `docs/fiche-technique.md` (données en mémoire), `docs/historique-decisions.md`, `docs/reprise.md`, `docs/modules.md` (déclarer une formation), `kit/05` (registre), `kit/06`, `kit/08`, `kit/12`, `kit/13`, `kit/16`, `kit/17`, `kit/19`, `CHANGELOG.md`.

## 0.170.1 — Texte « réservé au pôle » masqué dans l'export du droit d'accès et la reprise après une panne (27 décembre 2026)

- **Défaut corrigé** : ces deux écrans montraient le texte réservé à un agent d'un autre pôle (modules Transmissions et Observations, livrés désactivés).
- **Règle** : hors du pôle, le texte est remplacé par « Réservé au pôle : texte à demander à un agent du pôle ». Dans la reprise, l'agent ne peut pas noter la ligne « Ressaisi » ni « Rien à ressaisir » : elle attend un agent du pôle. L'administrateur voit tout, comme avant. `aReprendre` masque par défaut si l'appelant ne fournit pas `masquer`.
- **À reprendre dans** : `CHANGELOG.md`, `docs/historique-decisions.md`, `docs/fiche-technique.md`, `kit/13` (droit d'accès), guide du mode secours.

## 0.171.0 — Copie de la sauvegarde du DPI : une archive par sauvegarde, alerte dans Tessera (27 décembre 2026)

- **Demandes du porteur** (27 décembre 2026) : adapter la copie chiffrée sur 7 jours à la vraie sauvegarde ; prévenir si la sauvegarde ne s'est pas faite.
- **Structure reconnue** (`app/js/lecture-dpi.js`) : `data_listePatients.js` à la racine de l'unité (31 colonnes, dont le dossier du patient et ses documents), puis `<PATIENT>_<IPP>/<séjour>/` avec `donneesPatient.js`, `listeAutres.js`, `listeDocuments.js`, `listeFiches.js`, `autres/`, `documents/`, `fiches/`. Fichiers « .js » lus comme du texte, jamais exécutés (`app/js/donnees-js.js`, partagé avec la page d'analyse). Nombre de colonnes différent : rien n'est lu.
- **Gardien** : archive ZIP faite en mémoire, puis chiffrée au format « TESDPI1 » inchangé ; nom `AAAAMMJJ-HHMMSS-<unité, 8><signature, 24>.lot.tdpi`. Attente de deux minutes d'après la date d'écriture et de création ; sauvegarde refusée si le dossier d'un patient cité manque ; documents cités mais absents seulement comptés ; dossier de plusieurs unités refusé. Autres sauvegardes : un fichier chiffré par document, comme avant.
- **Allègement** : tout sur deux jours, puis la dernière archive de chaque jour et de chaque unité ; même règle dans `gardien.ps1`, `miroir-robocopy.ps1` et `sauvegarde-dpi.js`.
- **Tessera** : liste des patients, puis documents ; `SECOURS_SAUVEGARDE` porte `iep` (numéro de séjour) à l'ouverture du dossier d'un patient, jamais son nom. Alerte au cadre du service et à l'administrateur (`bandeau`, `app/js/ui-sauvegarde-dpi.js`), même délai que le gardien.
- **Choix de Claude, à confirmer** : deux jours entiers puis une archive par jour ; numéro de séjour au journal ; délai par défaut laissé à 36 heures.
- **Déjà à jour** : `kit/22` § 6 (PDF à régénérer).
- **À reprendre dans** : `docs/architecture.md` § 7 septdecies, `docs/fiche-technique.md`, `docs/cryptographie.md` (nom et contenu des copies), `kit/05`, `kit/14`, `CHANGELOG.md`.
- **À valider** : essai sur un vrai poste avec la vraie sauvegarde (service informatique) ; numéro de séjour au journal (délégué à la protection des données).

## 0.172.0 — Import des patients et des séjours depuis la sauvegarde du DPI (27 décembre 2026)

- **Demande du porteur** (27 décembre 2026) : mettre à jour les patients depuis la sauvegarde du DPI, après la copie chiffrée (0.171.0).
- **Sources** (`app/js/ui-import-patients.js`) : export CSV ou Excel, dossier de la sauvegarde sur le poste (`depuisDossier`, `app/js/lecture-dpi.js` : seuls les noms des fichiers et la liste des patients sont lus), dernière copie chiffrée (`derniereCopie`, mêmes droits et même trace `SECOURS_SAUVEGARDE` que la lecture), sauvegarde fictive en démonstration.
- **Règles** (`depuisSauvegarde`, `app/js/import-patients.js`) : mêmes règles que l'export, lot annulable ; sauvegarde refusée en entier si le dossier d'un patient manque ; hospitalisations et séances seulement ; dossiers de suivi écartés ; même patient dans deux unités : une fiche, deux séjours ; chambre, lit ou service changés dans Tessera après l'extraction : gardés et signalés ; patient entré dans Tessera après l'extraction : jamais proposé à la sortie.
- **Aussi pour l'export CSV ou Excel** : chaque patient nouveau ou modifié peut être décoché ; un séjour ouvert à la main sans numéro, entré le même jour, est complété au lieu d'être doublé ; un nom qui ne diffère que par les majuscules n'est plus un changement.
- **Réglage** : `importPatients` garde les unités et les lits ; les colonnes mémorisées pour l'export ne sont pas touchées.
- **Choix de Claude, à confirmer** : médecins et proches non importés (les proches sont des données de tiers, sans place prévue dans la fiche) ; import par dossier ouvert à tous ceux qui importent déjà la liste, sans fonction à activer.
- **Déjà à jour** : `kit/06`, `kit/11` § 2 bis (PDF à régénérer).
- **À reprendre dans** : `docs/architecture.md` § 8, `docs/fiche-technique.md`, `kit/05`, `CHANGELOG.md`.
- **À valider** : essai avec la vraie sauvegarde sur un poste de l'établissement (service informatique) ; usage de la sauvegarde du DPI pour mettre à jour les fiches (délégué à la protection des données).

## 0.173.0 — Clé propre au pôle pour les textes réservés des Transmissions et des Observations (27 décembre 2026)

- **Décision du porteur** (27 décembre 2026) : développer la clé propre au pôle, sans accès par bris de glace ; modules toujours livrés désactivés.
- **Mécanisme** (`app/js/reserve-pole.js`, commun aux deux modules) : la saisie principale garde un renvoi `reserve` (pièce, champs) sans le texte ; le texte part dans `TRANSMISSION_RESERVE` ou `OBSERVATION_RESERVE`, au journal `tc-p.<pôle>` ou `om-p.<pôle>` (`sv-<service>` pour un service sans pôle), sous la clé de même nom. Texte réservé écrit en premier ; réuni à l'écran seulement si l'auteur et le patient sont les mêmes. Un texte réservé en clair est refusé à l'enregistrement.
- **Qui a la clé** : les agents affectés à un service du pôle qui lisent le module. Réglage de l'établissement `lecteursReserve` (administrateur seul, vide au départ : tous ces rôles) ; un rôle retiré perd la clé, et une nouvelle est créée. Un cadre supérieur ou un directeur hors du pôle ne l'a pas.
- **Limites à écrire** : l'administrateur et le code de secours peuvent ouvrir ; patient, cible, auteur et heure restent visibles ; un auteur hors du pôle ne peut pas écrire de texte réservé ; un service qui rejoint le pôle lit les anciens textes ; un pôle supprimé laisse ses textes au seul administrateur (recréer le même code les rend) ; les textes réservés saisis avant cette version restent sous la clé du module, masqués à l'écran seulement.
- **À reprendre dans** : `docs/architecture.md` (contrat `cles`, `cles.libelle`, modules cliniques), `docs/fiche-technique.md` (familles de clés ; « réservé au pôle »), `docs/cryptographie.md`, `docs/reprise.md`, `docs/historique-decisions.md`, `kit/05`, `kit/13`, `kit/14` (retirer « sans clé distincte » pour le pôle ; « réservé au service social » reste sans clé), `CLAUDE.md` § 7, `CHANGELOG.md`.
- **À valider** : rôles qui lisent les textes réservés et consigne « une information utile à la sécurité du patient ne reste pas dans un texte réservé » (direction des soins, commission médicale) ; clé remise d'office, accès de l'administrateur, limites ci-dessus (responsable de la sécurité informatique) ; texte réservé dans l'export du droit d'accès (délégué à la protection des données).

## 0.174.0 — Ouverture plus rapide : fichiers de la page demandés ensemble (27 décembre 2026)

- **Origine** : deux rapports d'essais du porteur (poste personnel, Edge, site GitHub) : 19,5 s puis 25,7 s pour charger les scripts, alors que la suite de l'outil arrivait en 0,5 s.
- **Cause** : la règle de sécurité inscrite dans la page (`<meta http-equiv="Content-Security-Policy">`) coupe, dans Edge et Chrome, la demande anticipée des fichiers. Les scripts de `index.html` étaient donc demandés un par un, chacun attendant la fin du précédent : la durée dépend du nombre de fichiers et du délai de réponse du serveur, pas du débit.
- **Correction** : attribut `defer` sur les scripts du corps de la page ; ils sont demandés ensemble et exécutés dans le même ordre, après la lecture de la page. Règle de sécurité inchangée. Les quatre scripts de l'en-tête (`ouverture`, `theme`, `confiance`, `journal-erreurs`) restent immédiats. Contrôle des fichiers manquants de la 0.168.1 inchangé.
- **Mesure** (serveur d'essai local, 100 ms par réponse, HTTP/2, Chromium) : écran affiché en 12,8 s avant, 0,8 s après.
- **Règle pour les développeurs** : tout script ajouté au corps de `index.html` porte `defer` (contrôlé par `tests/ouverture.test.js`).
- **Non modifié** : `analyse-dpi.html` et `cadre-module.html` ont la même règle de sécurité, mais une dizaine de fichiers seulement.
- **À reprendre dans** : `docs/architecture.md` (socle, chargement), `docs/fiche-technique.md` (performances), `docs/modules.md`, `CLAUDE.md` § 5 (chargement en trois temps), `CHANGELOG.md`.

## 0.175.0 — Registre des consultations : Transmissions, Observations, Suivi social, Documents légaux et Information médicale (27 décembre 2026)

- **Défaut corrigé** : ces cinq écrans demandaient une trace à l'ouverture du dossier d'un patient, mais leur code manquait dans `ECRANS` (`app/js/consultations.js`) : la trace était écartée sans message, même avec la fonction `tracabilite-consultations` activée (livrée désactivée, comme les cinq modules).
- **Second défaut corrigé** : si un autre agent se connectait sur le même poste, sans recharger la page, et trouvait le même patient déjà choisi, son ouverture n'était pas tracée. Le repère tient maintenant compte de l'agent (`ui-prescriptions.js`, `ui-legaux.js`).
- **Réglage** `consultations.connus` : écrans proposés quand le réglage a été enregistré. Un écran ajouté par une version suivante est tracé tant que l'administrateur ne l'a pas décoché ; les choix déjà faits sont gardés.
- **Test** : tout écran qui demande une trace doit figurer dans `ECRANS`.
- **Limite** : les ouvertures passées de ces écrans n'ont laissé aucune trace et ne peuvent pas être retrouvées.
- **À reprendre dans** : `docs/architecture.md` § 7 duodecies, `docs/fiche-technique.md` (écrans tracés), `kit/06` (deux passages), `kit/13` (liste des écrans tracés), `docs/historique-decisions.md`, `CHANGELOG.md`.
- **À valider** : cinq écrans de plus tracés d'office (délégué à la protection des données, représentants du personnel).

## 0.176.0 — « Recharger » et « Réessayer » relisent les fichiers sur le serveur (27 décembre 2026)

- **Demande du porteur** (27 décembre 2026) : quand les copies gardées par le navigateur empêchent la mise à jour, Ctrl + F5 résout le problème ; que le bouton fasse de même.
- **Cause** : GitHub Pages autorise le navigateur à garder chaque fichier 10 minutes ; un rechargement ordinaire ne redemande que la page, pas ses scripts, repris du disque ou de la mémoire de l'onglet.
- **Mécanisme** : `SIC.ouverture.rafraichir` (`app/js/ouverture.js`) ouvre `app/rafraichir.html` dans un cadre invisible, puis le retire ; son script `app/js/rafraichir.js` lit `EMPREINTES-SHA256.txt`, redemande chaque fichier au serveur et contrôle son empreinte, ce qui remplace les copies périmées. Aucune consigne reçue de la page, aucun autre site ; abandon après 15 secondes sans avancer. Un script d'arrière-plan (Worker) ne suffit pas, essai fait : la mémoire de l'onglet garde l'ancien fichier. Version pas encore entièrement publiée : pas de rechargement, message « publication en cours ». Boutons du bandeau de version et de l'écran « Tessera n'a pas pu s'ouvrir en entier ».
- **Poste qui garde l'outil hors réseau** : le bouton fait chercher la nouvelle version par `sw.js` ; `updateViaCache: 'none'` pour que `version.js` ne soit plus lu dans une copie.
- **Sécurité, à écrire** : la page garde `connect-src 'none'` ; seule `rafraichir.html` a `connect-src 'self'` (ce même site), sans donnée transmise. Un intranet qui sert `connect-src 'none'` en en-tête pour tous les fichiers la bloque : la page se recharge alors simplement.
- **Sans effet** : outil ouvert depuis un dossier (pas de copie gardée par le navigateur) ; réglages du poste et données jamais touchés.
- **À reprendre dans** : `docs/architecture.md`, `docs/fiche-technique.md` (connexions, `rafraichir.html`), `docs/consignes-isocont.md` § vérification de la version, `kit/10`, `kit/14`, `CHANGELOG.md`.

## 0.176.1 — Évolutions futures : revue annuelle des droits, secret demandé par un mineur (27 décembre 2026)

- **Demande du porteur** (27 décembre 2026) : garder ces deux fonctions pour plus tard. Documentation seulement, aucun écran changé.
- **Déjà à jour** : `docs/evolutions-futures.md` (lots E et F). **Reste à faire** : PDF à régénérer, `CHANGELOG.md`.
