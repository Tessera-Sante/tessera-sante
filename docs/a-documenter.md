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
