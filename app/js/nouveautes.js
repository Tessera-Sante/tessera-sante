// SPDX-License-Identifier: EUPL-1.2
/*
 * « Ce qui a changé » (0.155.0, décision du porteur du 24 décembre 2026) : après une mise à jour, chaque agent voit une fois
 * les nouveautés qui le concernent. Ce fichier contient les textes et le tri ; affichage : ui-nouveautes.js.
 * À compléter à chaque version qui change un écran : la plus récente en tête, une phrase par nouveauté, en vocabulaire du
 * soin, avec l'endroit où la trouver. Champs d'une ligne : `texte` ; `roles` (absent : tous) ; `module` (fenêtre à laquelle
 * l'agent doit avoir accès), `onglet`, `sous` (rubrique des réglages généraux) ; `fonction` (fonction soumise à avis qui doit être activée).
 */
(function (root, fabrique) {
  if (typeof module === 'object' && module.exports) module.exports = fabrique();
  else (root.SIC = root.SIC || {}).nouveautes = fabrique();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var LISTE = [
    { version: '0.195.0', date: '2026-12-30', lignes: [
      { module: 'prescriptions', onglet: 'listes', roles: ['ADMIN', 'CADRE'], texte: '« Importer un kit… » : toutes les listes (traitements, soins, surveillances, protocoles…) s’importent en une seule fois, depuis un fichier Excel qui a une feuille par liste.' }
    ] },
    { version: '0.194.0', date: '2026-12-29', lignes: [
      { roles: ['ADMIN'], module: 'admin', onglet: 'admin', sous: 'sauvegardes', fonction: 'copie-sauvegarde-dpi', texte: 'L’alerte « aucune nouvelle sauvegarde du DPI » est réglée à 12 heures par défaut, au lieu de 36. Un délai déjà enregistré ne change pas : vérifiez-le dans Gardien des postes.' }
    ] },
    { version: '0.193.0', date: '2026-12-29', lignes: [
      { module: 'prescriptions', onglet: 'ordonnance', texte: '« Appliquer un protocole… » : les soins, surveillances et examens d’un protocole sont prescrits en une seule fois. Vous décochez ce qui ne convient pas, vous réglez une ligne si besoin, puis vous signez.' },
      { module: 'prescriptions', onglet: 'listes', roles: ['ADMIN', 'CADRE'], texte: 'Liste « Protocoles » : chaque protocole peut contenir ses soins, surveillances et examens, avec le rythme, la durée et ce qui est facultatif. Le contenu s’exporte et s’importe en tableur.' }
    ] },
    { version: '0.192.0', date: '2026-12-29', lignes: [
      { module: 'prescriptions', onglet: 'plan', fonction: 'reprise-prescriptions-dpi', texte: '« Reprendre du DPI » : la consigne d’un soin (pansement, par exemple) est séparée des champs à remplir du DPI, et ses étapes sont écrites l’une sous l’autre.' },
      { module: 'prescriptions', onglet: 'plan', fonction: 'reprise-prescriptions-dpi', texte: '« Reprendre du DPI » : chaque ligne montre qui l’a créée, planifiée et signée dans le DPI.' }
    ] },
    { version: '0.191.0', date: '2026-12-29', lignes: [
      { module: 'prescriptions', onglet: 'plan', fonction: 'reprise-prescriptions-dpi', texte: '« Reprendre du DPI » : une prescription écrite en deux parties (« … ET … ») donne maintenant deux lignes, à contrôler et à reprendre toutes les deux.' }
    ] },
    { version: '0.190.0', date: '2026-12-29', lignes: [
      { module: 'prescriptions', onglet: 'plan', fonction: 'reprise-prescriptions-dpi', texte: '« Reprendre du DPI » : les prises déjà validées dans le DPI sont montrées au plan de soins (case « D ») et ne se valident pas une seconde fois.' },
      { module: 'prescriptions', onglet: 'plan', texte: 'Nouveau rythme « Patch gardé X heures » : le patch se pose à toute heure, le suivant est attendu après son temps de port. Un retrait anticipé peut se noter.' },
      { module: 'prescriptions', onglet: 'plan', texte: 'Un traitement prévu à une heure peut avoir une condition (« seulement si : anxiété ») : il est proposé à son heure, et non donné, il n’est pas en retard.' }
    ] },
    { version: '0.188.0', date: '2026-12-29', lignes: [
      { module: 'prescriptions', onglet: 'plan', fonction: 'reprise-prescriptions-dpi', texte: '« Reprendre du DPI » : les soins, les surveillances et les examens se reprennent aussi, groupe par groupe. Ce que la liste du service ouvre à l’IDE relève du rôle propre ; le médecin signe le reste.' }
    ] },
    { version: '0.187.0', date: '2026-12-29', lignes: [
      { module: 'prescriptions', onglet: 'plan', fonction: 'reprise-prescriptions-dpi', texte: '« Reprendre du DPI » : les traitements d’un patient se préparent à partir de la sauvegarde du DPI, à côté du texte d’origine. Le médecin les signe ; le PDF reste ouvrable depuis le plan de soins.' },
      { module: 'secours', onglet: 'sauvegarde', fonction: 'copie-sauvegarde-dpi', texte: '« Tableau des changements » : les traitements en cours changés, ajoutés ou disparus d’une sauvegarde du DPI à l’autre sont signalés, patient par patient.' }
    ] },
    { version: '0.186.0', date: '2026-12-29', lignes: [
      { module: 'secours', onglet: 'sauvegarde', fonction: 'copie-sauvegarde-dpi', texte: '« Tableau des changements » : les documents dont le contenu a changé (allergies, diagnostics, observations…) sont signalés, avec les lignes d’avant et d’après côte à côte.' }
    ] },
    { version: '0.185.0', date: '2026-12-29', lignes: [
      { roles: ['ADMIN'], texte: 'Analyse de la sauvegarde du DPI : l’essai de lecture des prescriptions suit mieux les vrais documents (prescriptions coupées par une page, allergies en tête de page, fin du document).' }
    ] },
    { version: '0.183.0', date: '2026-12-29', lignes: [
      { roles: ['ADMIN'], module: 'admin', onglet: 'admin', sous: 'sauvegardes', fonction: 'copie-sauvegarde-dpi', texte: 'Gardien des postes, « Sauvegarde du dossier patient informatisé » : si la sauvegarde contient plusieurs unités, indiquez une seule fois le dossier qui les contient toutes, puis le service de chaque unité.' }
    ] },
    { version: '0.181.0', date: '2026-12-29', lignes: [
      { module: 'secours', onglet: 'sauvegarde', fonction: 'copie-sauvegarde-dpi', texte: '« Imprimer des documents » : choisissez une sauvegarde du DPI, cochez les documents d’un patient ou un type de document pour toute l’unité, et imprimez-les en une fois. L’impression est inscrite au journal.' },
      { module: 'secours', onglet: 'sauvegarde', fonction: 'copie-sauvegarde-dpi', texte: '« Tableau des changements » : les sauvegardes du DPI des 7 derniers jours côte à côte, patient par patient (entrées, sorties, identité, lit, documents).' }
    ] },
    { version: '0.180.0', date: '2026-12-28', lignes: [
      { module: 'secours', onglet: 'sauvegarde', fonction: 'copie-sauvegarde-dpi', texte: 'Comparer deux sauvegardes du DPI : les changements importants (patients absents ou nouveaux, identités, nombre de documents) sont signalés en tête. C’est une alerte, rien n’est bloqué.' },
      { roles: ['ADMIN'], module: 'secours', fonction: 'copie-sauvegarde-dpi', texte: 'Paramètres de Secours du DPI, « Lecture de la sauvegarde du DPI » : les seuils de l’alerte entre deux sauvegardes se règlent ici.' }
    ] },
    { version: '0.179.0', date: '2026-12-28', lignes: [
      { roles: ['MEDECIN', 'MEDECIN_CHEF_SERVICE', 'MEDECIN_CHEF_POLE', 'IDE'], module: 'prescriptions', onglet: 'ordonnance', fonction: 'prescriptions', texte: 'Prescrire un traitement : dosage, mesure et forme ont chacun leur case ; la quantité peut changer selon l’heure (1 cp à 8 h, 2 à 20 h) ; la conversion en dose est affichée avec son calcul.' },
      { roles: ['CADRE', 'ADMIN'], module: 'prescriptions', fonction: 'prescriptions', texte: 'Paramètres de Prescriptions et surveillance, « Champs et signature » : les indications et les consignes proposées à la prescription se règlent par l’établissement.' }
    ] },
    { version: '0.178.0', date: '2026-12-28', lignes: [
      { roles: ['ADMIN'], texte: 'Analyse de la sauvegarde du DPI (Options pour les développeurs) : un nouvel essai lit les prescriptions des PDF et montre ce que Tessera en comprend, à côté du texte du DPI. Rien n’entre dans Tessera.' }
    ] },
    { version: '0.177.0', date: '2026-12-28', lignes: [
      { roles: ['IDE', 'CADRE', 'ADMIN'], module: 'secours', fonction: 'copie-sauvegarde-dpi', texte: 'En activant le mode secours, ou plus tard dans « Sauvegarde du DPI », vous pouvez choisir une sauvegarde plus ancienne si les dernières ont pu être falsifiées. Le choix vaut pour tout le service.' },
      { module: 'secours', onglet: 'sauvegarde', fonction: 'copie-sauvegarde-dpi', texte: '« Comparer deux sauvegardes » montre ce qui a changé de l’une à l’autre : patients, identités, lits, nombre de documents.' }
    ] },
    { version: '0.176.4', date: '2026-12-28', lignes: [
      { roles: ['CADRE', 'ADMIN'], texte: 'Tessera ouvert directement par un chemin réseau (\\\\serveur\\…) ne peut pas ouvrir de dossier de données : l’écran d’accueil le dit maintenant et explique comment l’ouvrir (raccourci du bureau ou lettre du lecteur réseau).' }
    ] },
    { version: '0.176.0', date: '2026-12-27', lignes: [
      { texte: '« Recharger la page » et « Réessayer » relisent maintenant tous les fichiers de Tessera sur le serveur, comme Ctrl + F5. Vos réglages et vos données ne sont pas touchés.' }
    ] },
    { version: '0.175.0', date: '2026-12-27', lignes: [
      { roles: ['CADRE', 'CADRE_SUP', 'DIRECTEUR_SOINS', 'ADMIN'], module: 'patients', onglet: 'consultations', fonction: 'tracabilite-consultations', texte: 'Le registre des consultations montre aussi qui a ouvert les Transmissions, les Observations, le Suivi social, les Documents légaux et l’Information médicale d’un patient.' }
    ] },
    { version: '0.174.0', date: '2026-12-27', lignes: [
      { texte: 'Tessera s’ouvre plus vite : ses fichiers sont maintenant demandés tous ensemble, et non plus l’un après l’autre.' }
    ] },
    { version: '0.173.0', date: '2026-12-27', lignes: [
      { roles: ['IDE', 'AS', 'CADRE', 'MEDECIN'], module: 'transmissions', fonction: 'transmissions', texte: 'Transmission « réservée au pôle » : le texte est maintenant chiffré à part, seuls les agents du pôle peuvent l’ouvrir. La cible et l’auteur restent visibles : choisissez une cible neutre.' },
      { roles: ['CADRE', 'MEDECIN'], module: 'observations', fonction: 'observations', texte: 'Observation « réservée au pôle » : le texte est maintenant chiffré à part, seuls les agents du pôle peuvent l’ouvrir, même après un « bris de glace ».' }
    ] },
    { version: '0.172.0', date: '2026-12-27', lignes: [
      { roles: ['IDE', 'SECRETAIRE', 'CADRE', 'ADMIN'], module: 'patients', texte: '« Importer la liste du DPI » sait lire la sauvegarde du DPI : choisissez son dossier, vérifiez les patients nouveaux ou modifiés, décochez ceux que vous ne voulez pas, puis importez.' }
    ] },
    { version: '0.171.0', date: '2026-12-27', lignes: [
      { module: 'secours', fonction: 'copie-sauvegarde-dpi', texte: 'La sauvegarde du DPI rangée par patient se lit maintenant dans Tessera : la liste des patients de l’unité, puis les documents de chacun. Chaque dossier ouvert est inscrit au journal.' },
      { roles: ['CADRE', 'ADMIN'], fonction: 'copie-sauvegarde-dpi', texte: 'Un message en haut de l’écran prévient le cadre et l’administrateur quand aucune nouvelle sauvegarde du DPI n’est arrivée. Le délai se règle dans Sauvegardes et exports, Gardien des postes.' }
    ] },
    { version: '0.170.1', date: '2026-12-27', lignes: [
      { roles: ['IDE', 'AS', 'CADRE', 'MEDECIN'], module: 'secours', fonction: 'secours-dpi', texte: 'Reprise après une panne du DPI : un texte « réservé au pôle » n’est plus montré aux agents des autres pôles. La ligne indique qu’un agent du pôle doit la ressaisir.' },
      { roles: ['CADRE'], module: 'transmissions', fonction: 'transmissions', texte: 'Droit d’accès du patient : si vous n’êtes pas du pôle, l’export signale le texte réservé sans le montrer. Demandez-le à un agent du pôle avant de remettre le document.' }
    ] },
    { version: '0.170.0', date: '2026-12-27', lignes: [
      { roles: ['IDE', 'AS', 'SECRETAIRE', 'CADRE'], module: 'apprentissage', onglet: 'formation', texte: 'Nouvelle fenêtre « Se former » : des exercices guidés sur l’isolement et la contention, dans les vrais écrans, avec des patients fictifs. Deux niveaux, à votre rythme.' },
      { roles: ['CADRE', 'CADRE_SUP'], module: 'apprentissage', onglet: 'suivi', fonction: 'suivi-apprentissage', texte: '« Se former », Suivi de l’équipe : les niveaux réussis par les agents de vos services, avec leur date. Vous pouvez noter ceux que vous avez vérifiés.' }
    ] },
    { version: '0.169.0', date: '2026-12-27', lignes: [
      { module: 'prescriptions', onglet: 'plan', fonction: 'prescriptions', texte: 'Le choix du patient est maintenant en haut à gauche de la fenêtre « Patient ». Il vaut pour tous les onglets du dossier ; « Ranger par nom » ou « par chambre » est au bas de la liste.' },
      { texte: 'Les onglets d’une fenêtre passent à la ligne quand l’écran est étroit, par exemple dans « Unité » : ils restent tous visibles, sans défilement.' }
    ] },
    { version: '0.168.1', date: '2026-12-27', lignes: [
      { texte: 'Si une partie de Tessera n’arrive pas jusqu’au poste (réseau lent ou coupé un instant), la page se recharge seule. Si cela ne suffit pas, un message nomme ce qui manque, au lieu d’ouvrir un outil incomplet.' }
    ] },
    { version: '0.168.0', date: '2026-12-27', lignes: [
      { roles: ['ADMIN'], module: 'admin', onglet: 'admin', sous: 'developpeurs', texte: 'L’analyse de la sauvegarde du DPI reconnaît les dossiers des patients : elle masque leurs données et laisse lisible ce qui vient du logiciel. Paramètres, Options pour les développeurs.' }
    ] },
    { version: '0.167.1', date: '2026-12-26', lignes: [
      { roles: ['ADMIN'], module: 'admin', onglet: 'admin', texte: 'Le site du projet a changé d’adresse : tessera-sante.github.io/tessera-sante. Faites-la autoriser pour les mises à jour. Une clé de sécurité enregistrée à l’ancienne adresse est à réenregistrer.' }
    ] },
    { version: '0.167.0', date: '2026-12-26', lignes: [
      { texte: 'La barre range maintenant les modules par groupes : Agenda, Unité, Équipe, Logistique… Pour retrouver un bouton par module, ouvrez le menu « Plus », puis « Disposer la barre… ».' },
      { roles: ['ADMIN'], module: 'admin', onglet: 'admin', sous: 'affichage', texte: 'La barre et les Paramètres par groupes deviennent la présentation de départ. Pour garder l’ancienne : Paramètres, Disposition et affichage.' }
    ] },
    { version: '0.166.0', date: '2026-12-26', lignes: [
      { roles: ['SECRETAIRE', 'CADRE'], module: 'legaux', onglet: 'echeances', fonction: 'documents-legaux', texte: 'Documents légaux : si le juge ordonne une expertise, notez-la sur la ligne de sa décision. La date limite est prolongée de 14 jours au plus après l’ordonnance.' }
    ] },
    { version: '0.165.0', date: '2026-12-26', lignes: [
      { roles: ['IDE', 'AS', 'CADRE'], module: 'isocont', texte: 'Information des proches : notez le nom de la personne et son lien avec le patient, les deux doivent figurer au dossier.' },
      { roles: ['ADMIN'], module: 'admin', onglet: 'admin', sous: 'sauvegardes', texte: 'Copie complète : si le réseau se coupe pendant la copie, Tessera l’arrête et le dit. La page précise aussi ce que cette copie ne contient pas.' }
    ] },
    { version: '0.164.0', date: '2026-12-26', lignes: [
      { roles: ['SECRETAIRE', 'CADRE', 'MEDECIN', 'MEDECIN_CHEF_SERVICE', 'MEDECIN_CHEF_POLE'], module: 'legaux', onglet: 'echeances', fonction: 'documents-legaux', texte: 'Nouvelle fenêtre « Documents légaux » : certificats, décisions et saisines, avec leurs échéances calculées. La secrétaire prépare, le médecin complète et signe.' },
      { roles: ['IDE'], module: 'legaux', onglet: 'echeances', fonction: 'documents-legaux', texte: 'Nouvelle fenêtre « Documents légaux » : les échéances en lecture. L’appel aux proches se note avec le même formulaire que dans Isocont.' },
      { roles: ['ADMIN'], module: 'admin', onglet: 'admin', sous: 'validations', texte: 'Le module « Documents légaux » calcule les échéances des soins sans consentement et prépare les documents, sans rien envoyer. Il est livré désactivé, dans l’onglet Validations.' }
    ] },
    { version: '0.163.0', date: '2026-12-25', lignes: [
      { roles: ['ADMIN', 'CADRE'], module: 'recueil', fonction: 'information-medicale', texte: 'Information médicale : un réglage permet de fournir seulement l’isolement et la contention. Le reste du recueil n’est alors plus demandé.' }
    ] },
    { version: '0.162.0', date: '2026-12-25', lignes: [
      { roles: ['IDE', 'SECRETAIRE', 'CADRE', 'MEDECIN', 'MEDECIN_CHEF_SERVICE', 'MEDECIN_CHEF_POLE'], module: 'recueil', onglet: 'venues', fonction: 'information-medicale', texte: 'Information médicale : les venues en hôpital de jour ou de nuit se relèvent en une seule page par jour, avec les patients attendus en premier.' },
      { roles: ['ADMIN'], module: 'admin', onglet: 'admin', sous: 'validations', texte: 'Information médicale : hospitalisation à temps partiel, à activer service par service dans les réglages du module.' }
    ] },
    { version: '0.161.1', date: '2026-12-25', lignes: [
      { roles: ['SECRETAIRE'], module: 'recueil', onglet: 'actes', fonction: 'information-medicale', texte: 'Information médicale : vous pouvez relever les actes ambulatoires de vos services, un par un ou à partir de l’agenda, et coder le suivi des patients.' }
    ] },
    { version: '0.161.0', date: '2026-12-25', lignes: [
      { roles: ['IDE', 'CADRE', 'MEDECIN', 'MEDECIN_CHEF_SERVICE', 'MEDECIN_CHEF_POLE'], module: 'recueil', onglet: 'actes', fonction: 'information-medicale', texte: 'Information médicale : les services concernés relèvent leurs actes ambulatoires, un par un ou à partir de l’agenda, et préparent le fichier du mois.' },
      { roles: ['ADMIN'], module: 'admin', onglet: 'admin', sous: 'validations', texte: 'Information médicale : actes ambulatoires, à activer service par service dans les réglages du module.' }
    ] },
    { version: '0.160.0', date: '2026-12-25', lignes: [
      { roles: ['IDE'], module: 'recueil', onglet: 'dependance', fonction: 'information-medicale', texte: 'Nouvelle fenêtre « Information médicale » : la dépendance de chaque patient se cote en six activités, et se reprend en un geste si rien n’a changé.' },
      { roles: ['CADRE', 'MEDECIN', 'MEDECIN_CHEF_SERVICE', 'MEDECIN_CHEF_POLE'], module: 'recueil', onglet: 'sequences', fonction: 'information-medicale', texte: 'Nouvelle fenêtre « Information médicale » : les séquences du mois sont calculées à partir des séjours, avec ce qui reste à coder pour le département d’information médicale.' },
      { roles: ['ADMIN'], module: 'admin', onglet: 'admin', sous: 'validations', texte: 'Le module « Information médicale » prépare le recueil de psychiatrie (RIM-P), sans rien transmettre. Il est livré désactivé, dans l’onglet Validations.' }
    ] },
    { version: '0.159.0', date: '2026-12-25', lignes: [
      { roles: ['ADMIN'], module: 'admin', onglet: 'admin', sous: 'developpeurs', texte: 'Une page à part décrit la structure de la sauvegarde du DPI, sur le poste et sans réseau, avec les noms, dates et numéros masqués. Paramètres, Options pour les développeurs.' }
    ] },
    { version: '0.158.0', date: '2026-12-25', lignes: [
      { roles: ['IDE', 'CADRE'], module: 'secours', onglet: 'postes', fonction: 'secours-dpi', texte: 'Poste retiré : ce qui y a été saisi après son retrait n’entre plus seul dans les dossiers. Relisez ces saisies dans « Postes du service », puis acceptez-les ou écartez-les.' },
      { roles: ['CADRE', 'CADRE_SUP', 'DIRECTEUR_SOINS'], module: 'admin', onglet: 'cadre-connexions', fonction: 'historique-connexions', texte: 'La page « Postes et connexions » montre les postes utilisés et les connexions des agents de vos services. Elle sert à la sécurité, pas au temps de travail.' },
      { roles: ['ADMIN'], module: 'admin', onglet: 'admin', sous: 'connexions', texte: 'Un historique des connexions peut être activé, après avis, dans l’onglet Validations. Il se lit dans les Paramètres, Postes et connexions.' }
    ] },
    { version: '0.157.0', date: '2026-12-25', lignes: [
      { roles: ['CADRE', 'ADMIN'], fonction: 'secours-dpi', texte: 'Exercice de panne : Tessera rappelle dans « Aujourd’hui » quand en refaire un, et propose un court bilan quand il est clos. Délai réglable dans les Paramètres, Mode secours.' },
      { roles: ['ADMIN'], module: 'admin', onglet: 'admin', sous: 'pilote', texte: 'La page « Prêt pour le pilote » rassemble ce qui doit être fait avant les premiers vrais patients, avec un document pour la direction.' }
    ] },
    { version: '0.156.0', date: '2026-12-25', lignes: [
      { roles: ['ADMIN'], module: 'admin', onglet: 'admin', sous: 'developpeurs', texte: 'Des essais vérifient Tessera dans son ensemble sur ce poste et préparent un rapport sans aucun nom. Paramètres, Options pour les développeurs.' }
    ] },
    { version: '0.155.0', date: '2026-12-24', lignes: [
      { texte: 'Après une mise à jour, Tessera montre une fois ce qui a changé pour vous. Vous le retrouvez ensuite dans le menu « Plus », « Ce qui a changé ».' },
      { roles: ['ADMIN'], module: 'admin', onglet: 'admin', sous: 'sauvegardes', texte: 'Copie de secours : le bouton « Vérifier la copie de secours » la relit en entier et garde la date et le résultat. Paramètres, Sauvegardes et exports.' }
    ] },
    { version: '0.154.0', date: '2026-12-24', lignes: [
      { module: 'secours', onglet: 'sauvegarde', fonction: 'copie-sauvegarde-dpi', texte: 'Pendant une panne du DPI, la dernière sauvegarde du DPI se lit dans Tessera, onglet « Sauvegarde du DPI ». Chaque ouverture est inscrite au journal.' },
      { roles: ['ADMIN'], module: 'admin', onglet: 'validations', texte: 'Une copie chiffrée de la sauvegarde du DPI peut être activée, après avis, dans l’onglet Validations.' }
    ] },
    { version: '0.153.0', date: '2026-12-24', lignes: [
      { roles: ['ADMIN'], module: 'admin', onglet: 'validations', texte: 'Une copie complète de Tessera sur deux clés USB peut être activée, après avis, dans l’onglet Validations.' }
    ] },
    { version: '0.150.0', date: '2026-12-24', lignes: [
      { roles: ['ADMIN'], module: 'admin', onglet: 'admin', sous: 'sauvegardes', texte: 'Des saisies abîmées peuvent être reprises depuis le dossier de secours. Paramètres, Sauvegardes et exports.' }
    ] },
    { version: '0.147.0', date: '2026-12-24', lignes: [
      { roles: ['CADRE', 'ADMIN'], module: 'secours', onglet: 'incident', texte: 'Pendant une panne du DPI, le cadre peut créer un compte provisoire pour un médecin ou un agent. L’administrateur le valide ensuite.' }
    ] }
  ];

  function comparer(a, b) {
    var x = String(a || '').split('.'), y = String(b || '').split('.');
    for (var i = 0; i < 3; i++) { var d = (parseInt(x[i], 10) || 0) - (parseInt(y[i], 10) || 0); if (d) return d; }
    return 0;
  }

  /**
   * Nouveautés d'un agent : versions après `o.depuis` (toutes si absent) et jusqu'à `o.version`, lignes qui le concernent.
   * `o` : roles, modules (identifiants de ses fenêtres), active(fonction). Retourne [{ version, date, lignes }], sans version vide.
   */
  function pour(o, liste) {
    var roles = o.roles || [], modules = o.modules || [];
    return (liste || LISTE).filter(function (v) { return comparer(v.version, o.version) <= 0 && (!o.depuis || comparer(v.version, o.depuis) > 0); }).map(function (v) {
      return { version: v.version, date: v.date, lignes: v.lignes.filter(function (l) {
        return (!l.roles || l.roles.some(function (r) { return roles.indexOf(r) >= 0; })) && (!l.module || modules.indexOf(l.module) >= 0) && (!l.fonction || !o.active || o.active(l.fonction));
      }) };
    }).filter(function (v) { return v.lignes.length; });
  }

  return { LISTE: LISTE, pour: pour, comparer: comparer };
});
