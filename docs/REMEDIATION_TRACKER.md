# KidTok — registre de remédiation technique

Dernière revue : 2026-12-08  
Branche de travail : `main`  
Règle : ne déclarer un chantier terminé qu'avec une preuve de code et, lorsque disponible, une exécution CI verte.

## Terminé et vérifié

| Chantier | Correction | Preuve |
|---|---|---|
| Firestore — suppressions | Les snapshots vides des profils et vidéos sont propagés à React. | `bc4ab99` |
| Contrôle parental | Le composant exige une session parent déverrouillée ; le rôle du profil ne suffit plus. | `bc4ab99` |
| PIN parental | PBKDF2-SHA256, 310 000 itérations, sel aléatoire 128 bits, validation du format et migration des anciens SHA-256 / PIN historiques après vérification réussie. | `f7de595`, `bd94fae`, `ce79468` |
| Rate limiting IP | Ne lit plus directement `X-Forwarded-For`; utilise l'IP résolue par Express selon `TRUST_PROXY_HOPS`. | `4b9dcc0` |
| Rate limiting mémoire | Nombre de buckets limité à 500 avec éviction LRU. | `e34bcd5` |
| Configuration serveur | Le serveur Node utilise et valide `PORT`, avec 3000 comme valeur locale par défaut. | `1d11afc` |
| Métadonnées | Nom npm et workspace Bun alignés sur `kidtok`. | `1d11afc` |
| CI Rust | Pipeline dédié sur les changements Rust : rustfmt et tests du backend. | `dc397f3`, `fcf8f1f` |
| Format Rust | Corrections rustfmt requises par la CI. | `5b7fb6a`, `fcf8f1f` |
| Releases Android | Builds signés de `main` publiés en préversions ; tags `v*` réservés aux releases stables ; aucun APK debug publié comme release. | `6480bdb` |

### Preuves CI disponibles

- Android run **#29** — `48118156092`, commit `fcf8f1f` : TypeScript, tests unitaires, build Vite, build APK, signature, vérification et upload de l'artefact réussis.
- Rust run **#3** — `48118156094`, commit `fcf8f1f` : rustfmt et tests unitaires réussis.
- Android run **#31** — `48118669023`, commit `1d11afc` : TypeScript, tests unitaires, build Vite et préparation Android réussis ; build APK encore en cours lors de la dernière observation.
- Le commit `e34bcd5` (limitation mémoire LRU) est postérieur à ces validations ; il doit encore passer la CI.

## En cours — sécurité et architecture

| Priorité | Chantier | Risque / action requise |
|---|---|---|
| P0 | Liaison d'appareils | Le QR actuel est une sélection de profil locale, pas une association d'identité sécurisée multi-appareils. Remplacer par un jeton aléatoire à usage unique, validé côté serveur, avec expiration et révocation. |
| P0 | Autorisations parent/enfant | Firestore identifie actuellement le propriétaire par UID ; les rôles parent/enfant sont des données applicatives. Introduire des identités/claims ou des sessions appareil contrôlées côté serveur avant de prétendre à une séparation de privilèges. |
| P0 | Temps d'écran | La lecture des événements du jour n'est plus plafonnée à 100 pour l'application des quotas ; toutefois les événements restent écrits par le client et peuvent être falsifiés. Déplacer la comptabilisation et l'application des quotas vers une autorité serveur, avec agrégats journaliers transactionnels. |
| P1 | API Axum | Corrigé partiellement : loopback par défaut et CORS explicite. Les routes n'ont toujours pas d'authentification Firebase ; ne pas exposer publiquement avant contrôle d'accès et limitation de débit. |
| P1 | Modération | Le filtre lexical ne constitue pas une modération fiable pour mineurs. Ajouter détection PII/contextuelle et un parcours de revue humaine. |
| P1 | Règles Firestore | Première suite Emulator validée pour le propriétaire et les refus inter-famille ; extension en cours pour le membership enfant actif, les vidéos approuvées, les écritures appareil/journaux et la révocation. |
| P1 | Résilience Cloud | Vérifier configuration du proxy de confiance et comportement du rate limiting derrière le proxy réellement utilisé en production. |
| P2 | Performance | Mesurer les recalculs React, les abonnements Firestore, le coût des listes et le chargement vidéo sur appareils Android modestes. |

## Décisions de sécurité

1. Ne pas supprimer ni réinitialiser les anciens PIN : migrer après vérification réussie.
2. Ne pas élargir les règles Firestore pour rendre le QR fonctionnel sans identité vérifiable.
3. Ne pas faire du client la source de vérité des limites de temps ou de la modération.
4. Ne pas exposer Axum publiquement avec CORS permissif et routes non authentifiées.
5. Une étape CI en cours ou un commit publié ne vaut pas validation verte.

## Remédiations ajoutées lors de la passe du 8 décembre

| Chantier | Correction | Preuve / état |
|---|---|---|
| QR — profil arbitraire | Un QR ne peut plus sélectionner un profil arbitraire via le paramètre URL ; code expiré ou déjà utilisé refusé ; aucun faux appareil distant n'est créé. | `8427224`, `1e97312` — Android CI verte |
| Résolution vidéo | Authentification Firebase obligatoire pour importer ; limite IP pré-authentification et limite UID après authentification. | `42f0e1a` — Android CI verte |
| SSRF indirect Node | Pas de redirection suivie ; taille de corps bornée ; URL à identifiants/ports non standards rejetées. | `6fc2e34` — 48 tests passés, Android CI verte |
| SSRF Rust | Redirections reqwest désactivées ; identifiants et ports explicites non standards rejetés. | `4b8897a` — Rust CI verte |
| API Axum locale | Écoute sur loopback par défaut ; CORS limité aux origines locales/Tauri/Capacitor ; adresse réseau configurable explicitement. | `0290dba`, `e99b336` — Rust CI verte, 7 tests réussis |
| Pipeline web | Séparation des commandes typecheck, ESLint Firestore et tests unitaires. | Android run #44 `48148431307` : étapes de validation et build réussies |

### Limites qui restent bloquantes

- Pairing distant réel : nécessite une identité Firebase enfant indépendante, un jeton à usage unique créé côté parent, une révocation et des règles Firestore dédiées. La version actuelle ne doit pas être présentée comme un pairing multi-appareil.
- Temps d'écran : les journaux clients ne constituent pas une source de vérité anti-triche. Une comptabilisation serveur et des agrégats transactionnels restent nécessaires.
- Séparation parent/enfant : tant que les appareils partagent l'UID Firebase du parent, les règles Firestore ne peuvent pas distinguer le parent d'un client enfant qui utilise le même compte.
- API Rust distante : pas d'authentification Firebase dans Axum. L'exposition Internet reste interdite ; CORS n'est pas un mécanisme d'authentification.
- Modération mineurs : les règles lexicales ne remplacent pas une modération contextuelle et une gestion de signalements/revue humaine.
- Rate limiting Node : le compteur reste en mémoire par instance ; il ne résiste pas à la montée en charge multi-instance. Utiliser une limite partagée (Redis/Cloud Armor ou équivalent) avant un déploiement à grande échelle.

### Validation du lot du 8 décembre — état final

- Android run **#42** — `48147462944`, commit `fa8c8d4` : typecheck, ESLint Firestore, 48 tests, Vite, APK signé, checksum et GitHub Release réussis.
- Android run **#43** — `48147777853`, commit `fced31b` : typecheck, ESLint Firestore, 49 tests, Vite, APK signé, checksum et GitHub Release réussis.
- Android run **#44** — `48148431307`, commit `d596a82` : typecheck, ESLint Firestore, tests unitaires, build Vite/Capacitor, signature APK, checksum et publication GitHub Release réussis.
- Rust run — `48147336556`, commit `e99b336` : rustfmt et 7 tests backend réussis.
- APK le plus récent : `v1.0.0+44`, préversion, 8 899 741 octets. SHA-256 : `78e2309ed4c0bb9702dcdd27e01d3c400d4d7ee6660107bc748333ffd205ed6e` ; le fichier `.sha256` est publié comme second asset.

### Validation Firestore et release — 8 décembre 2026

- Android run **#46** — `48174586975`, commit `dde5dc5d` : typecheck, ESLint, tests unitaires, tests Firestore Emulator, build web/Capacitor, APK signé, checksum et publication GitHub Release réussis.
- Release `v1.0.0+46` : APK signé de 8 899 741 octets ; SHA-256 `5c8cad0cdcaf31650ade52ee3454b795ed587036010ac5c3e12608c076ac14f8`.
- Audit de configuration : l'application utilise la base nommée `ai-studio-a3c2f37e-3e16-4f2f-9045-01d3826540b5`, tandis que la configuration Emulator initiale ne déclarait que `(default)`. La CLI Firebase permet de mapper explicitement des règles par base ; voir la [documentation Firebase CLI](https://firebase.google.com/docs/cli#config-commands).
- Correctif `a3987be` : association explicite de `firestore.rules` aux bases `(default)` et nommée ; test statique ajouté pour empêcher une divergence entre `firebase-applet-config.json` et `firebase.json`.
- Android run **#47** — `48178677720`, commit `a3987beb` : tests, build web/Capacitor, APK signé, checksum et publication GitHub Release réussis. Release `v1.0.0+47`, APK 8 899 741 octets ; SHA-256 `691ad411cae22b62989a27d7d8012b72c8bd604132615ce87a735ba93d922fb9`.
- ADR `docs/ADR-001-child-device-identity.md` : architecture proposée pour l'identité enfant, invitations à usage unique, membership révocable, autorisations et migration sans perte. Cette architecture n'est pas encore implémentée ni déployée.

### Backend d'appairage sécurisé — première tranche (code non déployé)

- Ajout d'un package Firebase Functions 2nd gen (Node.js 22), région `europe-west1`, utilisant explicitement la base Firestore nommée de l'application.
- Endpoint parent : création d'une invitation pour un profil enfant existant ; token aléatoire 256 bits ; stockage du seul hash SHA-256 ; expiration 10 minutes.
- Endpoint enfant : accepte uniquement une session Firebase Auth anonyme ; la revendication vérifie famille, profil, expiration et statut, puis consomme le token et crée le membership dans une transaction Firestore.
- Endpoint parent : révocation transactionnelle d'un membership.
- Aucun custom claim n'est utilisé : le membership Firestore actif est l'autorité de révocation. Cela évite de dépendre du rafraîchissement d'un ID token après révocation.
- Tests Emulator ajoutés : hash seul stocké, revendication valide, rejeu, expiration, deux claims concurrents (un seul gagnant), révocation et seconde révocation.
- Le client et les règles Firestore de production ne sont pas encore basculés. Le backend doit être déployé avant activation du parcours QR distant.

### Backend d'appairage — état CI du lot du 8 décembre

- Commit backend : `ae87393`.
- Android run **#48** — `48179711210` : installation des dépendances, compilation Firebase Functions, typecheck, lint, tests unitaires, tests Firestore Emulator (règles et cinq tests transactionnels), build Vite et préparation Capacitor réussis.
- Build APK, signature, vérification, checksum, upload et publication GitHub Release terminés avec succès. Release `v1.0.0+48`, APK 8 899 741 octets ; SHA-256 `71d12d618dcf94e29045e4cd47a90b11ed9eec43c093c7fafb78567b4e7c1860`.
- Commit documentaire `c641737` : ADR aligné sur le modèle retenu (membership Firestore actif, sans custom claims).

### Autorisations enfant par membership — tranche de règles

- Les règles ajoutent la lecture du seul profil rattaché au membership actif.
- L'enfant ne lit jamais le document racine famille (PIN et paramètres parentaux).
- La lecture des vidéos est limitée aux documents approuvés et présents dans `approvedVideoIds` du profil. Les requêtes enfant doivent donc être contraintes par identifiants de documents ; une requête large est refusée.
- Le membership est lisible par son propriétaire et le parent, mais sa création, modification et suppression restent réservées au backend Admin SDK.
- L'enfant peut créer ses propres journaux d'activité avec profil et nom d'appareil vérifiés par les règles, et écrire uniquement son état appareil.
- Aucun accès enfant aux commentaires, à la modération, aux métriques vidéo, au PIN ou aux paramètres familiaux n'est ajouté dans cette tranche.
- Les tests Emulator ajoutés couvrent profil assigné/non assigné, vidéos approuvées/bloquées/non assignées, requête large refusée, révocation, écriture d'état appareil/journal et refus des mutations parentales.
- Cette modification de règles doit encore passer la CI avant toute application au projet Firebase de production.

### Tests d'intégration Firestore — première tranche

- Ajout de `firebase.json` avec Firestore Emulator local sur le port 8080.
- Ajout de `@firebase/rules-unit-testing` et `firebase-tools`, avec les scripts `test:rules` et `test:rules:emulator`.
- Le workflow Android exécute maintenant la suite Emulator avant le build Vite/APK.
- Cas couverts : lecture propriétaire, lecture/liste inter-famille, accès non authentifié et identité anonyme enfant sans membership.
- Ces tests valident le modèle de sécurité actuel et rendent explicite le blocage du pairing distant ; ils ne prétendent pas encore autoriser un enfant.

### Correctifs de performance/pipeline

- Le contrôle du temps d'écran utilise un flux Firestore complet des événements de visionnage de la journée, renouvelé à minuit ; le flux historique/recommandation reste borné à 100.
- Test de non-régression : 150 événements d'une minute sont intégralement comptabilisés.
- Les commandes npm distinguent désormais `typecheck`, `lint` (ESLint Firestore), `test` et `build`. Le run Android #44 valide aussi les filtres de chemins documentaires et l'annulation des builds concurrents.
- Le workflow Android annule les builds concurrents d'une même référence et ignore les modifications purement documentaires pour éviter des builds APK inutiles.
- Les QR générés ne contiennent plus le `profileId` dans l'URL. Les anciens QR restent analysés, mais le paramètre profil n'est jamais une autorité.
