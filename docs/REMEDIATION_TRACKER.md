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
| P0 | Temps d'écran | Le calcul dépend des journaux clients et d'une lecture limitée à 100 entrées. Déplacer la comptabilisation et l'application des quotas vers une autorité serveur, avec agrégats journaliers transactionnels. |
| P1 | API Axum | Le serveur autonome écoute sur toutes les interfaces et utilise CORS permissif ; ses routes resolve/moderate n'ont pas d'authentification. Ne pas exposer ce service publiquement avant contrôle d'accès, CORS explicite, limitation de débit et décision de déploiement. |
| P1 | Modération | Le filtre lexical ne constitue pas une modération fiable pour mineurs. Ajouter détection PII/contextuelle et un parcours de revue humaine. |
| P1 | Règles Firestore | Ajouter tests automatisés via Emulator pour vérifier qu'un client enfant ne peut pas approuver du contenu, changer les limites, écrire des durées arbitraires ou accéder à une autre famille. |
| P1 | Résilience Cloud | Vérifier configuration du proxy de confiance et comportement du rate limiting derrière le proxy réellement utilisé en production. |
| P2 | Performance | Mesurer les recalculs React, les abonnements Firestore, le coût des listes et le chargement vidéo sur appareils Android modestes. |

## Décisions de sécurité

1. Ne pas supprimer ni réinitialiser les anciens PIN : migrer après vérification réussie.
2. Ne pas élargir les règles Firestore pour rendre le QR fonctionnel sans identité vérifiable.
3. Ne pas faire du client la source de vérité des limites de temps ou de la modération.
4. Ne pas exposer Axum publiquement avec CORS permissif et routes non authentifiées.
5. Une étape CI en cours ou un commit publié ne vaut pas validation verte.
