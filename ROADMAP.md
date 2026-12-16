# Mes heures — feuille de route du 14 décembre 2026

Lire aussi [la passation](README_LEON.md), notamment les règles de calcul et les anomalies du chapitre 12.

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

- [ ] Corriger le passage en OFF dans actual-day.js. Distinguer horaires suggérés et saisies réelles, conserver les pointages volontaires, tester le solde et l’historique. Ne pas corriger les anciennes dates sans confirmation.

## 16 décembre 2026 — Édition de la semaine courante

- [ ] Tester le passage entre deux types de journée puis OFF. Remplacer les propositions héritées, préserver les pointages et les pauses personnalisées. Vérifier après réouverture. En OFF, la pause est bien passée à zéro dans le cas signalé. Contrôler aussi les pauses entre deux types travaillés.
- [ ] Aujourd’hui : utiliser un bouton unique Enregistrer pour sauvegarder ensemble pause et remarque, tester les deux ordres, sans rendre explicite une pause héritée inchangée.
- [ ] Récent : afficher Modifier pour ajuster le prévu sur un jour futur de la semaine sans créer de pointage.
- [ ] Planning : comparer le total et le détail de la semaine courante après changement de type et après modification du réel. OFF a bien été reflété. Remplacer progressivement le prévu par le réel terminé. Tester 26 h prévues dont 9 h remplacées par 10 h réelles, soit 27 h estimées. Vérifier aussi un réel inférieur, un réel nul validé et une journée ouverte sans double comptage.
- [ ] Évaluer l’affichage du prévu en secondaire en cas d’écart, sans alourdir la vue mobile.
