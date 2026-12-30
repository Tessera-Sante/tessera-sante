# À documenter (fichier de travail)

Mise à jour des documents reportable (décision du porteur du 11 novembre 2026) : la fusion dans `main` peut se faire sans elle (`CLAUDE.md` § 6). Ce fichier garde tout ce qu'il faudra écrire, pour ne rien perdre. **Chaque nouveau développement y ajoute ses lignes**, sur `main` comme dans une branche. Il est vidé quand le porteur demande la mise à jour des documents.

*Vidé le 27 décembre 2026 (version 0.176.1) : le contenu des versions 0.166.0 à 0.176.1 est repris dans les documents de référence et gardé en détail dans `docs/historique-decisions.md`.*

## 0.195.0 — listes des prescriptions : importer un kit (30 décembre 2026)

- **Demande du porteur** (30 décembre 2026) : « un kit d'import, avec les fichiers et un script qui les importe ». Un script extérieur ne peut pas écrire dans Tessera (données chiffrées, saisies signées par l'agent connecté) : le bouton « Importer un kit… » des listes joue ce rôle.
- **Kit** : un ou plusieurs classeurs .xlsx, une feuille par liste, reconnue à son nom (`listeDeFeuille`, « Médicaments » accepté pour « Traitements ») ; les autres feuilles sont laissées de côté et citées. Bilan par liste avant d'enregistrer, codes cités par un protocole mais absents des listes signalés. Mode « compléter » seulement, jamais de retrait ; protocoles enregistrés en dernier ; relancer le même kit ne change rien.
- **Fichiers** : `listes-soins.js` (`lireKit`), `ui-listes-soins.js` (`modaleKit`). Aucune saisie ni réglage nouveau.
- À reporter : avec la 0.193.0.

## 0.194.0 — sauvegarde du DPI : alerte après 12 heures (29 décembre 2026)

- **Décision du porteur (29 décembre 2026)** : « il faut réduire ce délai à 12 heures » (36 heures jusqu'ici), pour l'alerte « sans nouvelle sauvegarde ».
- **Réglage** `gardien.dpi.delai` : valeur par défaut 12 (bornes inchangées : 0 à 720, 0 : jamais). Un délai déjà enregistré est gardé, même s'il vaut 36 : le changer dans *Sauvegardes et exports → Gardien des postes*. Avertissement ajouté sous le réglage : le délai doit dépasser l'écart habituel entre deux sauvegardes.
- **Fichiers** : `model.js`, `gardien.js`, `demo.js`, `ui-sauvegarde-dpi.js`, `kit/outils/gardien.ps1` et `tester-poste.ps1` (contrôle sur place aligné à 12 heures). Version du gardien inchangée : le délai lui est toujours transmis par Tessera. Déjà corrigés : `kit/22`, `docs/architecture.md`, `docs/reprise.md`.
- À valider : rythme réel des sauvegardes déposées par le DPI (service informatique) ; une seule par jour déclencherait l'alerte tous les jours.
- À reporter : `CHANGELOG.md`, `docs/historique-decisions.md`, PDF du kit 22.

## 0.193.0 — protocoles avec leur contenu, appliqués en une fois (29 décembre 2026)

- **Demande du porteur** (29 décembre 2026) : il transmet des exemples de protocoles infirmiers, la liste de ce que l'IDE peut prescrire et un livret. Lecture retenue par Claude, à confirmer : s'en servir dans Prescriptions et surveillance. Ces éléments sont propres à un établissement : aucun n'est dans le dépôt.
- **Liste « Protocoles »** : nouvelle colonne « Contenu » (soins, surveillances et examens des listes, jamais de médicament ; 80 au plus) avec rythme (une fois, chaque jour, tous les X jours, toutes les X heures), heures (vide : heure du début), durée en jours, facultatif, condition, consigne. Éditeur dans la fenêtre de l'élément ; export et import en tableur, une prescription par ligne de la cellule : « surveillance SUR-POI | tous les 7 jours à 08:00 | pendant 30 jours | facultatif | si : … | consigne : … ». Un protocole sans contenu reste une référence, comme avant. Une faute est nommée et refuse la ligne importée ; un code absent des listes est signalé.
- **« Appliquer un protocole… »** (Prescriptions et Plan de soins) : contenu coché d'office, facultatif à cocher, chaque ligne réglable, une seule signature. Chaque ligne devient une prescription ordinaire qui cite le protocole. Droits inchangés, élément par élément (`origines`) : rôle propre, ou application d'un protocole pour ce que la liste réserve au médecin (soins et surveillances, examens « avec un protocole ») ; le reste est montré fermé. Tout est contrôlé avant la première écriture ; après un échec d'écriture, ce qui est déjà enregistré n'est pas réécrit.
- **« Déjà prescrit »** : même élément, même nom, ou surveillance en cours qui remplit déjà les mêmes mesures ; signalé et non coché, jamais bloqué.
- **Condition sur un soin prévu une seule fois** : `rythme.condition` accepté aussi pour `une` (proposé à son heure, jamais en retard).
- **Fichiers** : `app/js/ui-protocoles.js` (nouveau), `listes-soins.js` (`lireLignes`), `module-prescriptions.js` (`contenuProtocole`, `valeursLigne`, `dejaPrescrite`). Saisie `PRESCRIPTIONS_LISTE` : `lignes` dans un élément de la liste `protocoles`. Aucune saisie ni réglage nouveaux. Une version plus ancienne ignore le contenu : tous les postes à jour.
- **Choix de Claude, à confirmer** : « déjà prescrit » non coché ; pas de médicament dans un protocole ; pas encore de circuit de validation ni de date de validité des protocoles.
- **À valider** : direction des soins et commission médicale (contenu des protocoles, qui les applique).
- **Tests** : `tests/prescriptions.test.js`, parcours des écrans partie 9.
- À reporter : `CHANGELOG.md`, `docs/historique-decisions.md`, `docs/architecture.md` § 7 sexdecies, `kit/17` et guides (prescriptions).

## 0.192.0 — soins, allergies et antécédents du DPI : lecture corrigée (29 décembre 2026)

- Demande du porteur (29 décembre 2026, 17 h 17, d'après un soin de pansement contrôlé à l'écran) : lecture attendue = nom du soin, puis consigne en étapes.
- **Champs du DPI** (`lireSoin`, `prescriptions-lecture.js`) : la liste entre crochets qui suit le nom est celle des champs à remplir. Coupée dans le nom, sa fin arrive en tête de la consigne, jusqu'au « ] » : elle est remise avec la liste. Fin introuvable : ligne à relire (`champs`).
- Porteur, 17 h 19 : ce qui est entre crochets, pour tous les soins, « correspond aux rubriques à remplir lorsqu'on coche le soin ». Elles sont montrées à part, dans l'essai et dans la reprise, et restent dans la source (titre et texte du DPI). « DOULEUR : ÉVALUATION » : titre gardé, rattaché à la mesure de la douleur. Leur saisie dans Tessera n'est pas faite : question posée au porteur.
- **Étapes** (`etapes`) : « ¿ » entre deux espaces et suivi d'un mot = puce, une étape par ligne ; suivi d'un nombre, il peut remplacer un signe de comparaison : à relire (`signe`). Précision du nom répétée à la fin de la consigne : retirée. « +/- » et les autres mots du DPI sont gardés. Le texte du DPI affiché à côté ne change pas.
- **Bilan du porteur sur 26 dossiers** (0.190.0) : causes déduites des emplacements masqués, à confirmer sur de vrais documents.
- **Antécédents, statut** : « Actif » est écrit au-dessus du milieu du titre et la certitude au-dessous ; « Actif » était donné à l'élément du dessus. Rattachement au titre le plus proche en hauteur ; à égale distance : à relire.
- **Allergies** : une allergie disparaissait dans le commentaire de la précédente (signalé par le porteur, 17 h 24, avec la mise en page du DPI). Tableau « Libellé, Sévérité, Depuis, Manifestation/Commentaire, Inactif », familles en bandeau ; un nom en gras ouvre toujours une allergie ; « Classes ATC » et « Composants », en italique dessous, vont à l'allergie concernée ; case « Inactif » recopiée si un texte y est lu.
- **Recoupement** (`ecarts`) : les allergies et antécédents lus sont comparés aux mots écrits en tête des prescriptions ; tout écart est affiché en rouge. Le bilan ne donne que leur nombre.
- **Partie vide (« null »)** : la phrase écrite en tête des prescriptions est citée (« Allergies non renseignées »). « Aucune allergie déclarée » et « Allergies non renseignées » restent deux informations distinctes ; écrites ensemble, les deux sont montrées (`deux`).
- **Soins « par jour »** et « à H0 » une seule fois : ne sont plus à relire (l'IDE choisit l'heure, comme décidé pour la reprise) ; les traitements le restent.
- **Qui a créé, planifié et signé dans le DPI** (demande du porteur, 17 h 32) : `source.auteurs` [{ quoi, le, par }], montré dans l'essai, la reprise, l'ordonnance, la signature et le détail d'une prise. Le signataire du DPI n'est pas toujours un médecin : information seulement, les règles de signature de Tessera ne changent pas. Jamais dans les bilans. À valider : noms de professionnels gardés avec la ligne (délégué à la protection des données), comme pour les prises.
- **« Validé par »** coupé n'importe où sur trois lignes : la case finit à la parenthèse fermante ; toutes les validations du tableau sont gardées, même hors du rythme écrit.
- Bilan : cases du tableau des allergies (emplacements, mots masqués), nom retrouvé en partie.
- Consigne affichée avec ses retours à la ligne dans l'essai, la reprise, l'ordonnance et le plan de soins. Une condition s'arrête à la fin de sa ligne.
- **Nom, dosage et forme d'un produit** (`lireProduit`), contrôlés sur place avec une liste de spécialités qui n'est pas dans le dépôt : le poids d'un tube n'est plus lu comme un dosage ; un gel n'est plus lu comme une gélule ; une association garde un dosage par substance (« A / B 600 MG/300 MG », « A+B 37,5/325 MG »), et « 4 G/0,5 G » n'est plus « 4 g pour 0,5 g » ; « IU », « UG », « µg » et « U/ML » d'une insuline sont reconnus, sans conversion ; une mesure restée non lue rend la ligne à relire (`dosage`).
- À reporter : avec la 0.190.0.

## 0.191.0 — prescriptions du DPI : deux prescriptions en une, noms du livret (29 décembre 2026)

- Demandes du porteur (29 décembre 2026, 16 h 35, d'après cinq lignes contrôlées et le bilan de la 0.190.0) : une phrase « … ET … » contient deux prescriptions ; « 80.000 OU 100.000 UI » est le nom du produit au livret ; le poids et la teneur d'un complément nutritionnel restent dans le nom, car il existe plusieurs formats ; « coucher, insomnie » est « probablement si besoin ».
- **Deux parties** (`partie` { rang, sur, entier }) : séparées seulement si chacune a sa quantité et sa date de début ; phrase entière affichée à côté et gardée dans la source ; prises du tableau rendues à la partie du moment le plus proche. Raisons de relire : `parties`, `fin-partie` (fin écrite pour l'autre partie seulement : rien n'est complété), `besoin-ajout` (si besoin en plus de prises fixes : le médecin signe d'abord, le DPI ne disant pas si le maximum compte les prises fixes ; Tessera les compte).
- **Noms** : deux dosages en UI, plus de relecture demandée ; complément nutritionnel : nom entier, dosage « gardé dans le nom ». « Gélules ouvrables si besoin » et le jus de pamplemousse ne font plus relire.
- **« Insomnie » sans « si »** : reste à relire, médecin d'abord ; proposé à son heure, « seulement si : insomnie ». Autres motifs (douleur, constipation) : rien n'est proposé.
- À valider : date de fin de la seconde partie quand elle n'est pas écrite (porteur) ; maximum et prises fixes (commission médicale, pharmacien).
- À reporter : avec la 0.190.0.

## 0.190.0 — prescriptions du DPI : corrections après les essais du porteur, prises déjà notées, patch (29 décembre 2026)

- Demandes du porteur (29 décembre 2026, d'après des lignes contrôlées à l'écran) : la suite d'une prescription sur la page suivante ne doit pas créer un doublon ; tenir compte des colonnes du tableau (prises déjà administrées, agent) ; deux dosages écrits ; pot de crème hyperprotéinée ; patch de nicotine posé à toute heure, gardé 24 h, que l'IDE peut prescrire comme les gommes et pastilles ; pastille avec intervalle : si besoin ; « goûter, si anxiété » : deux données, le moment et la condition (précision du porteur, 13 h 03) ; « si refus de traitement » : même règle (choix du porteur, 13 h 03) ; nom de traitement en double ; solution filmogène ; suspension injectable en seringue préremplie.
- **Lecture** (`prescriptions-lecture.js`) : phrase entière répétée en haut de page = même prescription, si les mentions datées ne sont que d'un côté ; nom écrit deux fois réuni ; nom de trois lignes ou plus coupé par l'en-tête (cause supposée des documents au nombre de tableaux différent) ; `alternatives` (« 80.000 OU 100.000 UI »), aucun choisi ; formes ajoutées ; un seul composant du même nom n'est pas un mélange ; mentions de la pharmacie retirées de la consigne ; intervalle en minutes.
- **« Compris » plus strict** : nom de produit qui contient une forme ou se répète (`titre`), motif sans « si » (`motif`), condition plus loin dans la consigne, moment avec un intervalle ou un maximum (`condition`). À l'inverse, les nombres d'une échelle de douleur, d'un seuil de fièvre ou de jours sans selles ne font plus relire.
- **Prises du DPI** : `source.faits` (prévu, heure, état, quantité, nom, note), au plan en « noté dans le DPI » (case « D »), distinctes d'une validation ; jamais validées deux fois (deux heures d'écart au plus entre l'heure du DPI et celle du service), comptées pour l'intervalle et le maximum. Case douteuse écartée. Agent rattaché à l'affichage si un seul compte porte ce nom. Le nom n'entre dans aucun bilan.
- **Rythme `patch`** (`intervalle` en heures, 1 à 168) : suivant attendu après la dernière pose, DPI compris ; pose avancée par « + » ; problème `retire`.
- **Nicotine** : patch, gomme ou pastille reconnus dans la liste « Traitements » du service et ouverts à l'IDE → origine `liste`, sans signature du médecin ; sinon, reprise ordinaire.
- **Prise sous condition** : `sousCondition` à la lecture, `rythme.condition` (rythmes `heures` et `jours`) dans la prescription, champ « Seulement si » au formulaire. Au plan, statut `condition` (case « ? ») à partir de l'heure prévue moins l'avance : jamais en retard, jamais dans une validation groupée ni dans le tour du service ; non-administration sans motif obligatoire ; « (☐) » à l'impression. La condition changée ou retirée est un écart avec le DPI. Plusieurs moments : une prise possible à chacun. « soir, si besoin » sans indication était lu comme une prise fixe : corrigé.
- Restent au médecin d'abord : condition d'absence, d'échec, de vomissements ou de seuil (tension, glycémie), et moment avec un intervalle ou un maximum.
- À valider : plusieurs moments et une condition (porteur) ; nom du professionnel du DPI gardé dans la ligne (délégué à la protection des données) ; écart de deux heures (direction des soins).
- À reporter : `CHANGELOG.md`, `docs/historique-decisions.md`, `docs/architecture.md` § 7 sexdecies et § 8, `docs/fiche-technique.md`, `kit` (prescriptions).

## 0.189.0 — allergies, antécédents, soins et examens de la sauvegarde du DPI : lecture et essai (29 décembre 2026)

- Demande du porteur (29 décembre 2026) : « il faut pousser la compréhension des éléments autres que les prescriptions, comme les soins, antécédents, allergies, examens ». Décision du même jour : un soin que la liste du service ouvre à l'IDE relève du rôle propre, sans signature du médecin, même s'il diffère du DPI (écart affiché) ; c'est déjà le fonctionnement de la 0.188.0.
- **Lecture** (`app/js/analyse-dpi/antecedents-lecture.js`) : « Allergies et Antécédents » → famille, élément, statut (actif), certitude (confirmé ou non), commentaire, page ; « Antécédents obstétricaux » recopié ligne à ligne ; rappel écrit en tête des prescriptions, qui sert à contrôler les noms. Mots du DPI recopiés ; lignes sans place montrées ; jamais « aucune allergie » sans les mots du DPI ; aucune alerte ni rapprochement avec un médicament.
- **Soins** (`prescriptions-lecture.js`) : « en continu » et « prise unique » compris pour les soins et les surveillances seulement ; colonnes de réalisation lues (date prévue, validation, quantité, commentaire ; nom de la personne non gardé), avec un doute signalé quand une case tombe entre deux dates.
- **Essai masqué unique** : page `analyse-dpi.html`, « Lire les allergies et les soins d'un dossier » (`dossiers.js`, `ecran-dossiers.js`), bilan `essai-lecture-dossiers.txt` : nombres, emplacements, formes de phrases ; aucun élément d'allergie ou d'antécédent n'y est écrit, même fréquent.
- **Rien n'entre encore dans Tessera** : la mise en page n'est connue que par le relevé masqué du 29 décembre 2026. À décider après le bilan : où afficher allergies et antécédents (fiche du patient, plan de soins), avec le document d'origine et la date de la sauvegarde ; avis du délégué à la protection des données et de la direction des soins.
- Tests : `tests/dossiers-dpi.test.js`, parcours des écrans partie 11.
- À reporter : `CHANGELOG.md`, `docs/historique-decisions.md`, `docs/fiche-technique.md`, `docs/architecture.md` § 8.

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

## 0.179.0 — posologie en champs séparés, quantité par prise, signature du médecin (28 décembre 2026)

- **Demande du porteur** (28 décembre 2026) : étape 2 de la reprise des prescriptions du DPI. Aucun import à cette étape : les lignes « reprises du DPI » n'existent que dans la démonstration, tant que la fonction `reprise-prescriptions-dpi` (étape 3) n'est pas livrée.
- **Dosage, mesure et forme séparés** : nombre, mesure (mg, g, µg…), rapporté à (unité, ml, heures, g, dose), plusieurs substances possibles, forme en liste avec « Autre ». Une ancienne prescription ou une ligne du livret en texte libre est répartie dans les champs, le texte d'origine restant affiché ; ce qui n'est pas reconnu reste écrit tel quel dans la forme.
- **Quantité propre à chaque prise** (1 cp à 8 h, 2 cp à 20 h) : reprise par le plan de soins, la validation, l'impression et l'historique. Une prise passée est comparée à la version de la prescription en vigueur à son heure (avant : toujours à la version actuelle).
- **Conversion** unités / dose affichée avec sa formule, jamais arrondie ; signalée si la forme ne se partage pas ainsi ; n'empêche pas d'enregistrer. Aucune dose jugée ni calculée d'après le patient.
- **Listes** : indications « si besoin » et consignes, réglables par l'établissement, « Autre » toujours ajouté.
- **Lignes reprises du DPI** (origine `reprise`) : préparées par l'IDE, « Non signées », face à face texte du DPI / Tessera avec les écarts écrits ; signature du médecin ligne par ligne ou pour tout le patient ; modifier par le médecin vaut signature ; après la signature, l'IDE ne change plus la ligne. Une ligne changée sur un autre poste avant la signature reste à signer.
- **Avant la signature** : administrable seulement si la ligne est conforme au DPI et si le DPI donne l'heure ou le moment ; « matin, midi, soir » : heures du service, dans la tranche du moment. Réglable (administrateur) : conforme (défaut), conforme même sans heure, aucune prise avant signature. Une ligne qui diffère du DPI, ou dont le texte n'est pas compris, attend toujours le médecin. La prise peut être notée « non administrée » ou déplacée.
- **Fichiers** : `app/js/posologie.js` (nouveau), `module-prescriptions.js`, `plan-soins.js`, `ui-prescriptions.js`, `ui-plan-soins.js`, `ui-listes-soins.js`, `demo-prescriptions.js`.
- **Saisies** : `PRESCRIPTION` et `PRESCRIPTION_MODIFICATION` : `dosages`, `forme`, `quantites` (par heure), `source` { texte, date, lu }, `signe` ; nouvelle saisie `PRESCRIPTION_SIGNATURE` { lignes: [{ id, saisie, jusqua }] }, réservée aux médecins, contrôlée aussi à la lecture du journal. **Réglages** : `prescriptions` : `avantSignature`, `indications`, `consignes`.
- **Mise en place** : tous les postes doivent être à jour ; une version plus ancienne n'affiche que la quantité de la première heure.
- **Choix de Claude, à confirmer** : tranches des moments (matin 5 h à 11 h, midi 11 h à 15 h, goûter 15 h à 17 h 30, soir 17 h à 21 h, coucher à partir de 20 h 30) ; l'IDE peut arrêter une ligne reprise non signée ; les écarts d'indication, de consigne et de dates ne sont pas comparés.
- **À valider** : direction juridique et pharmacien (administrer d'après une ligne reportée par l'IDE et pas encore signée) ; direction des soins et commission médicale (règle avant signature, listes).
- **Tests** : `tests/posologie.test.js`, parcours des écrans partie 9.
- À reporter : `CHANGELOG.md`, `docs/historique-decisions.md`, `docs/architecture.md`, `docs/fiche-technique.md`, `kit/06`, `kit/17`, `kit/18`, `CLAUDE.md` § 7.

## 0.180.0 — changements trop importants entre deux sauvegardes du DPI (28 décembre 2026)

- **Demande du porteur** (28 décembre 2026) : vérifier les changements trop importants entre deux sauvegardes. Première partie : patients, identités et nombre de documents, dans « Comparer deux sauvegardes ». Les prescriptions viendront avec l'étape 3 (reprise), après l'essai sur de vrais PDF.
- **Alerte, jamais un blocage** : en tête du résultat, avec le nombre, la part et le seuil atteint ; le temps entre les deux sauvegardes est rappelé à partir de 2 jours. L'écran dit que cela peut être normal, et, sans alerte, que quelques lignes falsifiées peuvent passer sous les seuils. Aucun jugement sur le contenu des documents ni sur une dose.
- **Réglage** (administrateur, Secours du DPI, « Lecture de la sauvegarde du DPI ») : `secours.ecarts` { absents, nouveaux, documents (en %), identites (en nombre) } ; 0 : jamais signalé.
- **Choix de Claude, à confirmer** : 30 % des patients absents ou nouveaux, une seule identité différente, 30 % de documents en plus ou en moins chez les patients présents dans les deux sauvegardes. Les changements de lit ne sont pas signalés.
- **Limites** : la comparaison se fait à la demande, pas à l'arrivée de chaque sauvegarde ; un document remplacé par un autre ne change pas le nombre.
- **Fichiers** : `app/js/lecture-dpi.js` (`alertes`), `module-secours.js` (`options().ecarts`), `ui-sauvegarde-dpi.js`. Tests : `tests/sauvegarde-dpi.test.js`, parcours des écrans partie 9.
- À reporter : `CHANGELOG.md`, `docs/historique-decisions.md`, `docs/architecture.md`, `kit/06`, `kit/14`, `kit/17`.

## 0.181.0 — imprimer des documents d'une sauvegarde du DPI (29 décembre 2026)

- **Demande du porteur** (29 décembre 2026) : pouvoir imprimer les documents d'une sauvegarde choisie, en sélectionnant les documents.
- **Écran** : *Secours du DPI → Sauvegarde du DPI*, « Imprimer des documents… ». On choisit la sauvegarde (celle à lire est proposée d'abord), puis les documents : patient par patient, par type pour toute l'unité, ou tous. Même bouton dans la liste des patients et dans le dossier d'un patient (ses documents seulement).
- **Une seule impression** : les PDF cochés sont réunis en mémoire dans une nouvelle fenêtre, qui demande l'impression (sinon Ctrl + P). Images et textes sont mis en page. Rien n'est écrit sur le poste, aucune connexion, règles de sécurité de la page inchangées.
- **Bas de chaque page** : date de la sauvegarde, patient, date de naissance, IPP, date de l'impression, nom de l'agent, numéro de page du document. Une sauvegarde mise de côté reste imprimable pour vérification, avec la mention « NE PAS UTILISER POUR SOIGNER » sur chaque page.
- **Recto verso** : chaque document commence sur une nouvelle feuille (coché par défaut), pour ne pas mêler deux patients sur une feuille.
- **Rien d'omis en silence** : un document protégé, abîmé, avec des parties masquées ou un formulaire sans apparence n'est pas repris ; il est nommé à l'écran, avec la raison, à ouvrir et imprimer seul. Un document absent de la sauvegarde ou d'un format non imprimable est montré, non cochable.
- **Droits et journal** : mêmes droits que la lecture (`secours.sauvegarde`, pendant l'incident ou à tout moment selon le réglage). `SECOURS_SAUVEGARDE` accepte la forme `imprime` et `documents` (nombre), une saisie par dossier, écrite avant l'affichage. Les libellés des documents ne sont pas inscrits.
- **Fichiers** : `app/js/pdf-assemblage.js` (réunion des PDF, sans bibliothèque), `app/js/ui-impression-dpi.js` (nouveaux) ; `analyse-dpi/pdf-lecture.js` est maintenant chargé aussi par l'application. Limite : 200 Mo par impression.
- **Choix de Claude, à confirmer** : pas de droit distinct pour imprimer ; recto verso coché par défaut ; mention en bas de page ajoutée aux documents du DPI.
- **À valider** : délégué à la protection des données et direction des soins (papier nominatif : rangement, destruction, qui imprime pendant une panne) ; essai sur de vrais PDF du DPI et une vraie imprimante.
- **Tests** : `tests/impression-dpi.test.js`, parcours des écrans partie 9.
- À reporter : `CHANGELOG.md`, `docs/historique-decisions.md`, `docs/architecture.md`, `docs/fiche-technique.md`, `kit/04`, `kit/06`, `kit/13`, `kit/17`, `CLAUDE.md` § 7.

### 0.181.0, suite — tableau des changements entre les sauvegardes du DPI (29 décembre 2026)

- **Demandes du porteur** (28 et 29 décembre 2026) : comparer toutes les sauvegardes sur 7 jours, sous forme de tableau, avec les entrées et les sorties. D'après la maquette validée le 28 décembre.
- **Écran** : *Secours du DPI → Sauvegarde du DPI*, « Tableau des changements… ». Une colonne par sauvegarde (une par jour, ou toutes), une ligne par patient : entrée, absence, retour, identité modifiée, lit, documents ajoutés ou disparus (détail à déplier). Patients sans changement masqués par défaut. Changements au-dessus des seuils de l'établissement signalés en tête. « Lire celle-ci… » propose la sauvegarde au choix, pendant l'incident et avec le droit de choisir. Impression en paysage.
- **Règles** : chaque sauvegarde est comparée à la précédente complète ; une sauvegarde incomplète n'est jamais comparée ; un patient n'est dit absent que si son unité est dans la sauvegarde ; une absence sans sortie connue de Tessera (d'après le numéro de séjour) est en rouge. Rien n'est bloqué ni conclu.
- **Limites** : le contenu des documents n'est pas comparé ; les écarts de prescriptions viendront avec la reprise (étape 3), après l'essai sur de vrais PDF. « Comparer deux sauvegardes » est gardé.
- **Journal** : une lecture inscrite par sauvegarde ouverte ; `SECOURS_SAUVEGARDE` de forme `imprime` sans `documents` : tableau imprimé.
- **Fichiers** : `app/js/lecture-dpi.js` (`tableau`), `app/js/ui-tableau-dpi.js` (nouveau), `demo-secours.js` (deux sauvegardes fictives de plus). Tests : `tests/sauvegarde-dpi.test.js`, parcours des écrans partie 9.
- **Choix de Claude, à confirmer** : une sauvegarde par jour par défaut ; patients sans changement masqués par défaut.

## 0.182.0 — essai sur place : comparer le contenu des documents du DPI (29 décembre 2026)

- **Demande du porteur** (29 décembre 2026) : comparer aussi le contenu des documents ; d'abord ajouter aux essais prévus sur place ce qu'il faut savoir avant de développer.
- **Écran** : `app/analyse-dpi.html`, « Essayer la comparaison entre deux sauvegardes ». Le DPI remplace sa sauvegarde à chaque fois : premier relevé gardé en mémoire (page laissée ouverte, poste verrouillé), second relevé après l'arrivée de la sauvegarde suivante. Le premier donne déjà un bilan. Essai aussi sur deux sauvegardes fictives.
- **Ce que l'essai mesure, par sorte de document** : fichiers identiques, refaits sans changement, changés seulement par la date d'édition, par des nombres, par l'ordre ou par le texte ; documents numérisés, protégés, abîmés ; stabilité des noms et des dates de fichiers ; temps de lecture ; prescriptions reconnaissables d'une sauvegarde à l'autre ; documents acceptés ou refusés par la réunion pour l'impression. Contrôle de quelques documents à l'écran et essai d'impression facultatif.
- **Bilan** (`essai-comparaison-documents.txt`) : nombres et formes de lignes, sans patient, professionnel, médicament, date ni dose ; une forme de ligne seulement si trois patients au moins l'ont ; mots de la liste fixe seulement. À relire avant de transmettre, jamais dans le dépôt.
- **Nouveau** : cette page ouvre maintenant les dossiers `documents` (numérisés compris), seulement pour cet essai ; le texte reste en mémoire jusqu'à la fermeture. À signaler au délégué à la protection des données et au service informatique avant l'essai.
- **Fichiers** : `app/js/analyse-dpi/comparaison.js`, `app/js/analyse-dpi/ecran-comparaison.js` (nouveaux), `ecran.js`, `exemples.js`. Tests : `tests/comparaison-dpi.test.js`, parcours des écrans partie 11.
- À reporter : `docs/fiche-technique.md`, `kit/14`, `docs/architecture.md`.

## 0.183.0 — sauvegarde du DPI : un dossier pour plusieurs unités (29 décembre 2026)

- **Demande du porteur** (29 décembre 2026) : une sauvegarde peut contenir plusieurs services ; pouvoir indiquer le dossier qui les contient tous.
- **Écran** : *Administration → Sauvegardes et exports → Gardien des postes*, partie « Sauvegarde du dossier patient informatisé » : « Ce dossier contient » un seul service (comme avant) ou plusieurs unités ; « Trouver les unités… » lit seulement les noms des dossiers d'unité ; un service par unité, ou « Ne pas copier ».
- **Règles** : une copie séparée par service (cloisonnement inchangé, dans l'impression, le tableau et la lecture) ; unité absente de la liste jamais copiée, signalée par le gardien ; réglages d'un seul service inchangés ; archives de même nom qu'avant, donc rien n'est recopié en passant d'un réglage à l'autre.
- **Réglage** : `gardien.dpi.sources[].unite` (nom du dossier de l'unité) ; service vide avec `unite` : ne pas copier.
- **Fichiers** : `gardien.js`, `ui-sauvegarde-dpi.js`, `lecture-dpi.js` (`unitesDe`), `kit/outils/gardien.ps1` (0.5.0), `kit/outils/tester-poste.ps1`. Tests : `tests/gardien.test.js`, `tests/gardien-windows.ps1`, parcours partie 2.
- **À savoir** : un gardien plus ancien refuse le dossier à plusieurs unités (il le signale, rien n'est copié) : mettre à jour les outils du dossier réseau d'abord.
- `kit/22` § 6 à jour. À reporter : `CHANGELOG.md`, `docs/historique-decisions.md`, `docs/architecture.md`, `docs/fiche-technique.md`, `kit/14`, `kit/15`, PDF.

## 0.185.0 — lecture des prescriptions corrigée après l'essai sur de vrais documents (29 décembre 2026)

- **Essai du porteur** (29 décembre 2026, bilan masqué, rien de ce bilan n'est dans le dépôt) : sur tous les documents, fin non trouvée et nombre de prescriptions différent du nombre de tableaux.
- **Cause, reproduite sur des exemples fictifs** : « Fin de l'historique » est à la hauteur de l'étoile de la note de bas de page ; l'étoile était prise pour un nom de prescription. Les allergies, répétées en haut de chaque page, se collaient à la prescription en cours et empêchaient de réunir une prescription coupée par la page.
- **Corrections** : étoile et allergies écartées ; prescription coupée réunie, y compris quand seules ses réalisations continuent ; « Dispensé par la pharmacie » séparé de la phrase ; jours abrégés, « toutes les heures », moment suivi d'une heure, unités « gt », « pot », « unité » ; examens recopiés sans interprétation. Une seconde posologie restée dans la consigne rend la ligne « non comprise » ; un texte resté après les mentions datées est signalé.
- **Bilan** : unités inconnues écrites (mots courts en minuscules, hors noms), noms sans en-tête de réalisations rangés par place dans la page.
- **À confirmer** par un nouvel essai : la cause est déduite du bilan, les documents réels n'ont pas été vus.
- **Fichiers** : `app/js/analyse-dpi/prescriptions-lecture.js`, `prescriptions.js`, `exemples.js`. Tests : `tests/prescriptions-dpi.test.js`.
- À reporter : `CHANGELOG.md`, `docs/historique-decisions.md`.

## 0.186.0 — sauvegarde du DPI : comparer le contenu des documents (29 décembre 2026)

- **Demande du porteur** (29 décembre 2026) : comparer aussi le contenu des documents, après un essai sur deux sauvegardes réelles.
- **Ce que l'essai a montré** : un document sans changement est recopié à l'identique ; les documents du patient ne changent jamais ; une seule sorte ne change que par sa date ; les prescriptions et la feuille d'administration sont refaites à chaque sauvegarde et ne se comparent pas ligne à ligne ; tous les PDF ont pu être réunis pour l'impression, fenêtre ouverte d'elle-même, papier conforme.
- **Écran** : *Secours du DPI → Sauvegarde du DPI → Tableau des changements…* : « Contenu modifié » avec les noms des documents, puis « Voir les lignes… » : avant et après côte à côte, et ouverture des deux documents. Imprimé : noms des documents seulement.
- **Règles** : empreinte d'abord, texte ensuite ; lignes d'édition ignorées (date d'impression, page, période glissante) ; document du patient remplacé : signalé en rouge, sans lecture du texte ; document illisible et modifié : signalé ; Tessera montre les lignes sans dire laquelle est juste. Prescriptions et feuille d'administration non comparées, c'est écrit sous le tableau (étape 3 de la reprise, prescription par prescription).
- **Journal** : « Voir les lignes » et chaque document ouvert sont inscrits avec le numéro de séjour (`SECOURS_SAUVEGARDE`, forme `lu`).
- **Fichiers** : `app/js/comparaison-documents.js` (nouveau, calcul partagé avec la page d'analyse), `lecture-dpi.js` (`changements`, `tableau`), `ui-tableau-dpi.js`, `ui-sauvegarde-dpi.js` (`ouvrirPiece`), jeu de démonstration. Tests : `tests/sauvegarde-dpi.test.js`, parcours partie 9.
- **Limites** : texte déplacé d'une ligne à l'autre montré comme retiré puis ajouté ; « Comparer deux sauvegardes » ne compare toujours pas le contenu.
- À reporter : `CHANGELOG.md`, `docs/historique-decisions.md`, `docs/architecture.md`, `docs/fiche-technique.md`, `kit/13`, `kit/17`.

## 0.188.0 — reprendre aussi les soins, les surveillances et les examens (29 décembre 2026)

- **Demande du porteur (29 décembre 2026)** : « il faudrait pouvoir reprendre les soins et examens aussi ». Même fonction soumise à avis, livrée désactivée ; aucun nouveau type de saisie. Remplace la limite « traitements seulement » de la 0.187.0.
- **Fichiers** : `reprise-dpi.js` (`genre`, `placer`, `examen`, rythme d'un soin), `ui-reprise-dpi.js` (groupes par titre du DPI, une case par groupe de soins, correspondance avec la liste du service), `module-prescriptions.js` (`surveillancePour` ; `source` gardée aussi pour l'origine « rôle propre »), `posologie.js` (écarts d'un soin sans quantité), `prescriptions-lecture.js` (durée d'un soin).
- **Règles choisies par Claude, à confirmer** : ce que la liste du service ouvre à l'IDE est repris en « rôle propre », sans signature du médecin, même s'il diffère du DPI (écart affiché) ; le reste est à signer ; soin sans heure : 8 h, 8 h et 18 h, 8 h, 12 h et 18 h, ou 8 h, 12 h, 18 h et 22 h proposés, sans attendre le médecin ; une case vaut pour tout un groupe de soins comparé au PDF, jamais pour les traitements, les examens, ni une ligne déjà au plan, changée ou mal comprise ; soin « H0 » : une seule fois, mis à part s'il date d'avant la sauvegarde ; « H0, H4 » : à saisir ; examen recopié mot pour mot, une seule fois ; nom reconnu dans la liste au nom entier seulement ; constantes reliées à la pancarte.
- **Conseil au cadre** : reprendre dans les listes du service les noms de soins du DPI ; ils sont alors reconnus d'office.
- **Limites** : tableau des changements entre sauvegardes limité aux traitements ; soins « en continu » et jours de la semaine à saisir ; lecture des soins jamais contrôlée ligne par ligne sur de vrais documents.
- **À valider** : reprise en rôle propre et case de groupe (direction des soins).
- À reporter : mêmes documents que la 0.187.0.

## 0.187.0 — reprendre les prescriptions de la sauvegarde du DPI (29 décembre 2026)

- **Décisions du porteur (28 et 29 décembre 2026)** : l'IDE prépare, les lignes vont au plan de soins « Non signée » et sont administrables si elles sont conformes au DPI ; le médecin signe, ligne par ligne ou en une fois ; PDF d'origine toujours accessible ; ligne différente du DPI, ou DPI sans heure ni moment : le médecin signe d'abord (réglable, après avis du pharmacien) ; « matin, midi, soir » : heures du service ; rien n'est arrêté ni remplacé d'office par une nouvelle sauvegarde ; signaler les changements trop importants entre deux sauvegardes ; une sauvegarde peut contenir plusieurs services.
- **Fonction** « Reprise des prescriptions de la sauvegarde du DPI » (`reprise-prescriptions-dpi`), livrée désactivée ; demande « Prescriptions et surveillance » et « Copie chiffrée de la sauvegarde du DPI ». La reprise suit les droits de lecture de la sauvegarde (rôle, mode secours ou lecture à tout moment). Plusieurs unités : le gardien fait une copie par unité rattachée à un service (0.183.0) ; la reprise cherche le patient dans toutes les unités de la sauvegarde du service.
- **Fichiers** : `reprise-dpi.js` (ligne proposée, reconnaissance des lignes déjà reprises, comparaison des traitements), `ui-reprise-dpi.js` (« Reprendre du DPI… » dans Plan de soins et Prescriptions, « PDF du DPI » sur chaque ligne reprise et à la signature) ; `prescriptions-lecture.js` chargé par l'application.
- **Saisie** : `PRESCRIPTION` d'origine `reprise`, dont `source` garde en plus le titre, la date de création, la copie, le numéro de séjour, le fichier et la page ; `lu.fin` (fin écrite dans le DPI) est comparée. Aucun nouveau type de saisie.
- **Règles choisies par Claude, à confirmer** : la ligne commence au moment de la reprise (prises d'avant non reprises) ; goûter 16 h, réveil et matinée 8 h, « nuit » à choisir par l'IDE ; « toutes les X heures » et « 1 jour sur X » comptés depuis le début écrit dans le DPI ; même nom déjà au plan signalé ; identité, IPP ou séjour différents : rien n'est repris ; sauvegarde incomplète ou PDF non lu jusqu'à la fin : rien n'est proposé ; prescription sans signature lue dans le DPI : signalée seulement ; copie qui n'est plus gardée : PDF de la plus récente, en le disant.
- **Limites** : traitements seulement (soins, surveillances et examens comptés et montrés) ; jours de la semaine, quantité variable et mélanges à saisir par l'IDE, signature d'abord ; perfusions à saisir.
- **Lecture** corrigée d'après le second essai réel : unités abrégées (application, pastille, bouffée, gomme, lyophilisat, unidose, stylo), mousse, injection en quelques minutes à relire au lieu d'être refusée, arrêt écrit « à partir du » reconnu, arrêt prévu après la sauvegarde, signature après un arrêt.
- **Tableau des changements** : traitements en cours changés, ajoutés, disparus ; seuils `secours.ecarts.traitements` (30 %) et `signatures` (1 : texte changé avec les mêmes dates de création et de signature), à confirmer.
- **À valider** : administrer d'après une ligne reportée par l'IDE et pas encore signée (direction juridique, commission médicale, pharmacien) ; double saisie (délégué à la protection des données) ; noms de fichiers de la sauvegarde gardés dans la saisie chiffrée (responsable de la sécurité informatique).
- À reporter : `CHANGELOG.md`, `docs/architecture.md`, `docs/fiche-technique.md`, `docs/historique-decisions.md`, `docs/reprise.md`, `CLAUDE.md` § 7, `kit/13`, `kit/14`, `kit/17`, `kit/18`, guide IDE / AS.
