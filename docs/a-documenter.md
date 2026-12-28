# À documenter (fichier de travail)

Mise à jour des documents reportable (décision du porteur du 11 novembre 2026) : la fusion dans `main` peut se faire sans elle (`CLAUDE.md` § 6). Ce fichier garde tout ce qu'il faudra écrire, pour ne rien perdre. **Chaque nouveau développement y ajoute ses lignes**, sur `main` comme dans une branche. Il est vidé quand le porteur demande la mise à jour des documents.

*Vidé le 27 décembre 2026 (version 0.176.1) : le contenu des versions 0.166.0 à 0.176.1 est repris dans les documents de référence et gardé en détail dans `docs/historique-decisions.md`.*

## 0.176.2 — fichiers `.cmd` téléchargés depuis GitHub (28 décembre 2026)

- **Défaut** : `installer-tessera.cmd` téléchargé depuis la page GitHub du dépôt (« Download raw file ») était inutilisable : commandes coupées au milieu des mots, rien d'installé. Cause : l'attribut `text eol=crlf` rangeait les fichiers `.cmd` en LF dans le dépôt ; le site publié et l'archive les donnaient en CRLF, pas le fichier brut. Les quatre fichiers `.cmd` étaient concernés.
- **Correction** : `.gitattributes` passe à `*.cmd -text` (fichiers gardés tels quels, en CRLF) ; contenu des scripts et empreintes des outils inchangés.
- **Tests** : `tests/outils-partage.test.js` (CRLF des quatre fichiers) ; `tests/outils-windows.ps1` lance réellement `installer-tessera.cmd` et `mettre-a-jour-tessera.cmd` par cmd.exe, depuis un disque et depuis un chemin réseau.
- À reporter : `CHANGELOG.md`, `docs/historique-decisions.md`, PDF du guide d'installation (`kit/03`, § 3 bis : lien de téléchargement ajouté).
- Message « Les chemins d'accès UNC ne sont pas pris en charge » : sans conséquence, à signaler dans `kit/03` § 3 bis.

## 0.176.3 — avancement lisible de l'installation (28 décembre 2026)

- Retour du porteur (vidéo) : pendant le téléchargement, le bandeau de PowerShell « Écriture de la demande Web » clignotait et repartait de zéro à chaque fichier, sans dire où en était l'installation.
- **Correction** : `mettre-a-jour-outil.ps1` affiche une seule ligne (« Téléchargement de Tessera : 45 fichiers sur 275 »), de même pour les outils, puis annonce la copie dans le dossier réseau ; bandeau retiré aussi des deux fichiers `.cmd`. Sortie gardée dans un fichier (tâche planifiée) : dernière ligne seulement.
- **Un seul téléchargement** : la vérification garde ses fichiers dans le dossier temporaire du compte (`TesseraSante-telechargement`), l'installation qui suit les reprend puis les efface. La liste des empreintes est reprise sur le site à chaque fois ; un fichier gardé ne sert que si son empreinte est celle de cette liste ; contrôles avant et après la copie inchangés. Si l'on répond « Non », les fichiers (application seule, aucune donnée) restent jusqu'au prochain lancement.
- Tests : `tests/outils-partage.test.js`, `tests/outils-windows.ps1` (installation par téléchargement, fichier gardé modifié).
- À reporter : `CHANGELOG.md`, `docs/historique-decisions.md`, `kit/14` et `kit/15` (fichiers gardés entre la vérification et l'installation).

## 0.176.4 — Tessera ouvert par un chemin réseau `\\serveur\…` (28 décembre 2026)

- **Défaut** (signalé par le porteur) : `index.html` ouvert depuis le partage par son chemin `\\serveur\…`, le choix du dossier de données ne produisait rien. Cause reproduite sous Windows avec Edge 159 : à une adresse `file://serveur/…`, le navigateur n'accorde jamais l'écriture dans un dossier ; le sélecteur se referme en `AbortError`, sans demande d'autorisation, et Tessera traitait cela comme une annulation. Même refus pour un dossier du disque ou en lecture seule. Ouvert depuis `C:\…` ou une lettre de lecteur, Tessera ouvre sans difficulté des données placées sur `\\serveur\…`.
- **Correction** : `Dossier.adresseBloquee` (`app/js/store.js`) ; écran d'accueil avec l'explication, les deux façons d'ouvrir Tessera et le chemin de `installer-ce-poste.cmd` à copier ; message à l'accueil quand aucun dossier n'est ouvert (annulation ou autorisation refusée) ; essai A03 en échec à cette adresse ; écriture annulée par le navigateur (`onabort`) ne laisse plus Tessera en attente sans fin.
- **Mode démonstration** : jamais disponible depuis un fichier (`file:`), le navigateur n'y donnant pas de stockage de dossiers ; message clair, et essais D « non essayés » au lieu d'un échec trompeur.
- **Essais de l'outil depuis un fichier** (second rapport du porteur, poste installé) : F11 et F15 suivent maintenant le lieu du parcours (dossier d'essai du dossier des données, comme F01) au lieu du stockage du navigateur ; le parcours sans dossier des données et le jeu fictif (G) se font en mémoire. La vraie copie de secours et la vraie restauration n'emploient pas le stockage du navigateur : elles n'étaient pas touchées.
- **Installation** : `mettre-a-jour-outil.ps1` et `kit/03` (§ 3 et § 3 bis) n'indiquent plus d'ouvrir `index.html` par le réseau, mais `installer-ce-poste.cmd` puis le raccourci.
- À reporter : `CHANGELOG.md`, `docs/historique-decisions.md`, `docs/fiche-technique.md`, `kit/10`, `kit/15` (ouverture par le partage : copie sur le poste ou lettre de lecteur), PDF de `kit/03`.

## 0.176.5 — copies de la sauvegarde du DPI protégées contre un remplacement (28 décembre 2026)

- **Défaut** : `miroir-robocopy.ps1` protégeait les saisies et les fichiers joints, pas les copies chiffrées de la sauvegarde du DPI (`sauvegarde-dpi/*.tdpi`). Une copie abîmée dans le dossier principal, plus récente, remplaçait la bonne dans le dossier de secours, la copie d'un poste ou une clé USB branchée. La copie faite par Tessera n'était pas concernée.
- **Correction** : une copie `.tdpi` existante n'est plus jamais remplacée ; une copie interrompue (fichier vide) est refaite ; `garde.json` (durée de garde) reste mis à jour.
- **Choix de Claude, à confirmer** : la différence est notée au journal du script, sans compter dans les saisies changées ni suspendre la copie, car le gardien peut refaire une copie sous le même nom avec un autre chiffrement.
- **Tests** : `tests/miroir-windows.ps1`, défaut reproduit avant la correction.
- **Déjà à jour** : `kit/22` § 6 (PDF à régénérer). À reporter : `CHANGELOG.md`, `docs/historique-decisions.md`, `docs/fiche-technique.md`, `kit/09` § 1, `kit/14`.
- **Mise en place** : relancer la mise à jour des outils ; une tâche planifiée installée par l'assistant garde l'ancien script jusqu'à sa réinstallation.

## 0.177.0 — choisir la sauvegarde du DPI en mode secours (28 décembre 2026)

- **Demande du porteur** (28 décembre 2026) : pouvoir choisir parmi les sauvegardes en activant le mode secours, au cas où les dernières auraient été falsifiées directement sur le serveur.
- **Choix** : dans la fenêtre d'activation (la plus récente par défaut), puis dans *Secours du DPI → Sauvegarde du DPI* tant que l'incident dure. Il vaut pour tout le service ; les sauvegardes plus récentes sont **mises de côté**, jamais supprimées, et restent ouvrables pour vérification après un avertissement. Bandeau, page « Incident » (tous les choix, auteur, heure, motif) et journal le rappellent. Motif proposé en liste avec « Autre », facultatif.
- **Ce que l'écran dit** : une copie intacte n'a pas changé depuis sa réception ; cela ne prouve pas que les données reçues étaient justes.
- **Comparer deux sauvegardes** : patients absents ou nouveaux, identité différente pour un même séjour, lits, nombre de documents. Le contenu des documents n'est pas comparé et Tessera ne conclut pas. Les deux lectures sont inscrites au journal.
- **Import des patients** : fait depuis la sauvegarde choisie. Un import déjà fait depuis une sauvegarde ensuite mise de côté est signalé (fiches à relire, import annulable depuis le journal), jamais annulé d'office. Un import fait depuis le dossier du poste, ou avant la 0.177.0, n'est pas relié à une copie : il n'est pas signalé.
- **Garde pendant l'incident** : aucune ancienne copie n'est retirée tant que le mode secours est activé (repère `sauvegarde-dpi/<service>/incident.json`, sans donnée, posé par Tessera ouvert ; lu par `gardien.ps1`, `miroir-robocopy.ps1` et la copie faite par Tessera ; sans effet après 90 jours). Le retrait reprend après l'arrêt.
- **Limite** : une falsification plus ancienne que la durée de garde (7 jours par défaut, 30 au plus, *Gardien des postes*) toucherait toutes les copies ; au-delà de deux jours, seule la dernière sauvegarde de chaque jour est gardée.
- **Saisies** : `SECOURS_CHOIX` { incident, saisie, service, copie (vide : la plus récente), motif } ; `SECOURS_SAUVEGARDE` accepte la forme `import`. **Accès** : `secours.choisir` (IDE et cadre par défaut, comme l'activation ; administrateur). Un rôle dont les accès au module ont été personnalisés doit recevoir ce droit dans *Rôles et accès*.
- **Choix de Claude, à confirmer** : rôles par défaut (le médecin lit, mais ne choisit pas) ; garde suspendue pendant l'incident ; limite de 90 jours.
- **À valider** : direction des soins et commission médicale (qui choisit, conduite à tenir sur les soins faits d'après une sauvegarde ensuite écartée) ; délégué à la protection des données (garde prolongée pendant l'incident) ; responsable de la sécurité informatique (repère en clair, durée de garde).
- **Mise en place** : relancer la mise à jour des outils pour que le gardien et la copie robocopy tiennent compte du repère.
- **Tests** : `tests/sauvegarde-dpi.test.js`, `tests/gardien-windows.ps1`, parcours des écrans partie 9. Démonstration : sauvegarde fictive de la veille ajoutée.
- À reporter : `CHANGELOG.md`, `docs/historique-decisions.md`, `docs/architecture.md`, `docs/fiche-technique.md`, `kit/04`, `kit/06`, `kit/13`, `kit/14`, `kit/17`, `kit/22` § 6 (et PDF), `CLAUDE.md` § 7.

## 0.178.0 — lire les prescriptions dans la sauvegarde du DPI : essai sur place (28 décembre 2026)

- **Demande du porteur** (28 décembre 2026, après la maquette) : reprendre les prescriptions de la sauvegarde du DPI dans le module Prescriptions et surveillance, en trois étapes, une demande de fusion chacune : (1) lecture des PDF, à essayer sur de vrais fichiers ; (2) évolution du module (dosage, mesure et forme séparés, quantité par prise, signature du médecin) ; (3) reprise complète, livrée désactivée, après l'essai. Cette version est l'étape 1 : **rien n'entre dans Tessera**.
- **Écran** : `app/analyse-dpi.html`, « Lire les prescriptions d'un dossier » (et « Essayer avec des prescriptions fictives »). À gauche le texte du DPI, à droite ce que Tessera en comprend ; la personne dit si la lecture est juste ou quelle erreur elle voit ; ouverture du document d'origine dans un autre onglet.
- **Bilan transmissible** : nombres et formes de phrases seulement ; ni patient, ni professionnel, ni médicament, ni date, ni dose ; à relire avant de le transmettre.
- **Fichiers** : `app/js/analyse-dpi/prescriptions-lecture.js` (lecture, sans écran, réutilisable à l'étape 3), `app/js/analyse-dpi/prescriptions.js` (lecture d'un dossier, bilan), `app/js/analyse-dpi/ecran-prescriptions.js` ; `pdf-lecture.js` garde les textes d'origine d'une ligne (`bouts`) pour séparer deux colonnes qui se touchent. Aucune saisie, aucun réglage.
- **Règles** : rien n'est deviné (posologie, unité, dosage ambigu comme « 80/400 mg » ou « 80.000 ou 100.000 UI » : signalés) ; rien n'est omis en silence (lignes orphelines montrées, prescriptions comparées au nombre de tableaux, fin du document vérifiée) ; « compris » veut dire « phrase lue en entier », pas « juste » ; aucun jugement sur une dose.
- **Limites** : mise en page déduite d'un relevé masqué, à confirmer sur de vrais documents ; administrations (colonnes de droite) non lues ; mélanges et perfusions reconnus mais non détaillés.
- **Tests** : `tests/prescriptions-dpi.test.js`, parcours des écrans partie 11.
- À reporter : `CHANGELOG.md`, `docs/historique-decisions.md`, `docs/architecture.md`, `docs/fiche-technique.md`, `kit/06`, `kit/14`.
