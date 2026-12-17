# Mes heures — feuille de route du 14 décembre 2026

Lire aussi [la passation](README_LEON.md), notamment les règles de calcul et les anomalies du chapitre 12.

## 17 décembre 2026 — Reprise Work → Codex

- **Base actuelle : V73** (`e63d230f948530564297686b227d0af1ab5b6df3`), [déploiement réussi](https://github.com/lemlaurie-hub/mes-heures/actions/runs/50015328581). V72 a corrigé dans un scénario Chromium fictif le décalage entre la carte de semaine passée et son détail, ainsi que l’alerte rouge indue. L’impact sur le solde réel de l’installation n’a pas été vérifié ; le test annuel à +1 h était un autre scénario. V73 affiche la version active, permet de retirer une plage et bloque les chevauchements dans les parcours testés. Aucun changement rétroactif des données.
- **Règle validée :** semaine terminée complète = réel (ou total consolidé si applicable) ; semaine en cours = réel terminé + prévu restant, prévu comparatif si utile ; semaine future = prévu seulement. Une plage ouverte n’est pas un pointage terminé ; distinguer un zéro validé d’une saisie absente. Ne pas inventer d’écart définitif pour une semaine incomplète.
- **Cas à conserver dans les régressions :** OFF non pointé avec une deuxième plage vide (aucune heure fictive), vrai travail sur OFF préservé, remarque seule sans fermeture d’une plage ouverte, pause explicite préservée au changement de type, pause et remarque enregistrées ensemble, modification du prévu futur sans pointage. Contrôler aussi les jours anciens manquants et les événements en attente entre les vues. Voir [les quatre avis V71](qualite/revues/v71.md) ; le testeur a validé sa suite, pas la livraison complète.
- **Avant un futur feu vert de livraison :** exécuter des scénarios passé/présent/futur et tester l’interface dans un navigateur avec données fictives ; dire séparément ce qui a été testé en code, en navigateur et sur téléphone. Consigner développeur, contrôleur, testeur et pédagogue sur la même révision, avec résultats et limites. Pas de modification du code, de publication ou de retouche des données existantes sur la seule base de cette passation.

## Suivi des décisions

- [x] Conserver la semaine rattachée au lundi et distinguer le prévu, le réel et le solde de départ.
- [x] Afficher six mois glissants dans le planning courant (core.js et ui.js).
- [x] Extraire les pistes du chapitre 11 dans ce fichier.
- [ ] Vérifier sur une copie de données les anciennes saisies de la semaine 36 avant toute correction. Intervention suspendue dans l’attente d’un cas vérifiable.
- [ ] Tester sur téléphone les exports et une restauration complète avec des données fictives. Les sources seules ne contiennent pas les heures saisies.
- [ ] À chaque livraison, consigner la révision, le résultat des tests et vérifier la sauvegarde des sources sur le Drive privé.

## Pistes et périmètre à vérifier

Les éléments suivants reprennent le chapitre 11 historique. Vérifier les fonctions déjà disponibles avant de planifier les compléments. Aucun ordre de priorité fixé.

### Import assisté

- ancien Excel/CSV ;
- correspondance des colonnes ;
- prévisualisation ;
- distinction données certaines, reconstituées et incomplètes ;
- détection des lignes ambiguës ;
- confirmation avant écriture ;
- prévention des doublons ;
- écriture via le modèle normal de l’application.

### Assistant de première utilisation

Journées types, planning principal, éventuels plannings secondaires, objectif, report de départ et import historique.

### Notifications paramétrables

Vers 19 h, si une journée commencée est encore ouverte : actions envisagées « Je suis partie » et « Normal, j’y suis encore ». Ne pas harceler lorsque l’utilisatrice travaille réellement tard.

### Année N+1

Préparer un contenu administratif compréhensible à partir du bilan et des projections, sans recopier manuellement les chiffres. Séparer calcul, préparation du document et envoi. Le cahier des charges précis du mail N+1 reste à définir.

### Documents administratifs

Demandes de congés, récupérations, report N/N+1 et documents fondés sur les données déjà présentes. Ils restent modifiables et vérifiables avant utilisation.

### Export et sauvegarde

- export : CSV/Excel, journées, semaines, événements, remarques et synthèses ;
- sauvegarde : état restaurable complet pour changement ou perte de téléphone.

### PWA mobile

Accès direct depuis l’écran du téléphone, navigation basse, gros boutons, saisie rapide et comportement fiable après mise à jour.

## 16 décembre 2026 — Horaires préremplis sur une journée OFF

- [x] Corriger le passage en OFF dans actual-day.js. Distinguer horaires suggérés et saisies réelles, conserver les pointages volontaires, tester le solde et l’historique. Ne pas corriger les anciennes dates sans confirmation.

## 16 décembre 2026 — Édition de la semaine courante

- [x] Tester le passage entre deux types de journée puis OFF. Remplacer les propositions héritées, préserver les pointages et les pauses personnalisées. Vérifier après réouverture. En OFF, la pause est bien passée à zéro dans le cas signalé. Contrôler aussi les pauses entre deux types travaillés.
- [x] Aujourd’hui : utiliser un bouton unique Enregistrer pour sauvegarder ensemble pause et remarque, tester les deux ordres, sans rendre explicite une pause héritée inchangée.
- [x] Récent : afficher Modifier pour ajuster le prévu sur un jour futur de la semaine sans créer de pointage.
- [x] Planning : comparer le total et le détail de la semaine courante après changement de type et après modification du réel. OFF a bien été reflété. Remplacer progressivement le prévu par le réel terminé. Tester 26 h prévues dont 9 h remplacées par 10 h réelles, soit 27 h estimées. Vérifier aussi un réel inférieur, un réel nul validé et une journée ouverte sans double comptage.
- [x] Afficher le prévu en secondaire en cas d’écart.


## 16 décembre 2026 — v71 sur main, commit 5fb8715

Les horaires proposés suivent le type de journée et s’effacent en OFF. Les heures saisies ou déjà pointées et les pauses personnalisées sont conservées. Aucune réécriture rétroactive. Le bouton Enregistrer d’Aujourd’hui sauvegarde la pause et la remarque ensemble. Modifier dans Récent permet de changer le prévu futur sans pointage.

Le Planning et le détail de projection utilisent le total progressif. Les plages ouvertes et les journées à compléter gardent le prévu dans l’estimation. Le détail de semaine indique l’écart quand le total diffère. Le solde réel reste indépendant.

Tests Node réussis avec formulaires simulés, dont OFF, conservation des saisies, date future, sauvegarde commune et estimation de 26 h à 27 h. Chromium indisponible localement.
- [ ] Vérifier visuellement sur mobile la carte et la fenêtre de semaine après actualisation.


## 16 décembre 2026 — Revue après publication de la V71

Contrôle défavorable sur 5fb8715. Voir qualite/revues/v71.md. Les sept fichiers modifiés ont été récupérés à l’identique depuis GitHub. Les essais ne touchent aucune donnée réelle.

- [ ] Actualiser uniquement les horaires suggérés même avec une seconde plage vide. OFF conserve encore 570 minutes dans ce cas.
- [ ] Éviter que la simple sauvegarde d’une remarque dans Historique valide la fin suggérée d’une plage ouverte.
- [ ] Vérifier séparément les jours passés sans pointage dans le solde sans référence et les événements en attente dans la projection annuelle, son détail et le PDF. Origine des écarts à établir.
- [ ] Rectifier le commentaire sur les pauses explicites, découper les fonctions compactes et documenter la différence entre zéro et absence de durée.
- [ ] Refaire les contrôles avant toute nouvelle publication.
