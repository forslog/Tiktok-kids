# ADR-001 — Identité enfant et appairage multi-appareil

- Statut : proposé, non déployé
- Date : 2026-12-08
- Portée : Firebase Authentication, Cloud Firestore, application web/Android
- Priorité : P0 sécurité

## Contexte vérifié

L'application utilise actuellement `firebaseUser.uid` comme `familyId` dans toutes les opérations Firestore. Le même compte Google parent est donc l'identité Firebase de l'interface parent et de l'interface enfant. Le rôle enfant est une sélection applicative locale ; il ne constitue pas une frontière de sécurité.

Le QR actuel génère un code de quatre chiffres dérivé de l'horloge locale. La validation compare ce code à une session conservée dans le même processus/navigateur. Elle ne crée ni identité distante, ni membership, ni droit Firestore sur un autre appareil. Ce comportement est volontairement présenté comme une liaison locale uniquement.

Le dépôt contient un serveur Express destiné au développement et à la résolution de métadonnées, mais aucun déploiement backend Firebase/Cloud Run n'est défini. Il n'existe pas non plus de fonction Admin SDK déployée. L'application utilise une base Firestore nommée déclarée dans `firebase-applet-config.json`, et non la base `(default)`.

## Décision proposée

Créer une autorité serveur Firebase Functions 2nd gen (Node.js 22) utilisant Firebase Admin SDK et la base Firestore nommée explicitement. Ne jamais placer de clé de service Admin dans l'application, l'APK ou les secrets distribués au client.

### Identités

- Parent : compte Google Firebase Auth existant ; son UID reste le propriétaire de `families/{familyId}`.
- Appareil enfant : compte Firebase Auth anonyme indépendant, avec un UID distinct du parent.
- Après appairage, le serveur ne pose pas de custom claims. L'UID anonyme et le document membership actif sont les seules références d'autorisation ; les règles vérifient le membership à chaque accès. Cela rend la révocation effective sans attendre le renouvellement d'un ID token.
- Le client enfant ne peut jamais initialiser une famille, ni modifier les paramètres parentaux.

### Invitation

1. Le parent authentifié demande une invitation pour un profil enfant existant.
2. Le serveur génère 32 octets cryptographiquement aléatoires (256 bits), calcule SHA-256 et ne stocke que le hash.
3. Le document d'invitation est lié au parent, à la famille, au profil, à une date d'expiration courte (10 minutes), à un état `pending` et à une date de création serveur.
4. Le token brut n'est retourné qu'une fois au parent pour former le QR. Le QR ne transporte aucun `profileId` faisant autorité.
5. Le QR transporte le `familyId` comme simple identifiant de routage et le token temporaire ; il ne transporte pas de `profileId` faisant autorité. L'appareil enfant s'authentifie anonymement puis envoie ces valeurs au endpoint de claim avec son ID token Firebase.
6. Le serveur vérifie l'identité anonyme, compare le hash, vérifie expiration/état, puis consomme l'invitation et crée le membership dans une transaction Firestore.
7. Toute seconde revendication, invitation expirée, révoquée ou profil supprimé est refusée. Le membership actif est l'autorité d'accès ; aucune custom claim n'est requise.
8. La révocation parentale passe le membership à `revoked`. Les règles vérifient ce statut à chaque accès ; la révocation ne dépend donc pas de l'expiration du token Firebase.

Un code court à 4 ou 6 chiffres n'est pas acceptable comme secret d'autorisation distant. Le code visuel peut éventuellement être ajouté comme confirmation humaine, mais il ne remplace pas le token aléatoire.

### Modèle Firestore cible

- `families/{familyId}/pairingInvites/{tokenHash}` : invitation à usage unique, hash uniquement.
- `families/{familyId}/memberships/{childUid}` : profil autorisé, UID enfant, deviceId, statut, timestamps et révocation.
- `families/{familyId}/profiles/{profileId}` : paramètres parentaux ; lecture enfant limitée au profil qui lui est assigné.
- `families/{familyId}/videos/{videoId}` : catalogue parent ; lecture enfant limitée aux vidéos approuvées et autorisées pour son profil.
- Les journaux et états appareil sont attribués au UID enfant et au profil du membership, jamais à un `profileId` libre fourni par le client.

Le document famille contient notamment le hash du PIN parental : il ne doit pas être lisible par l'enfant. Les règles Firestore ne filtrent pas les champs d'un document ; l'accès enfant au document racine doit donc rester interdit.

## Matrice d'autorisations cible

| Ressource | Parent propriétaire | Enfant membre actif | Autre utilisateur |
|---|---|---|---|
| Métadonnées famille / PIN | lecture-écriture | aucun accès | aucun accès |
| Profils | lecture-écriture | lecture du seul profil associé | aucun accès |
| Vidéos | CRUD et modération | lecture des seules vidéos approuvées et autorisées | aucun accès |
| Invitations | créer, lire, révoquer | claim par endpoint uniquement | aucun accès |
| Memberships | lire, révoquer | lire son propre membership | aucun accès |
| Journaux enfant | lecture globale | création limitée à son identité et son profil | aucun accès |
| Paramètres parentaux | lecture-écriture | aucun accès | aucun accès |

Les mutations d'approbation, de modération, de PIN, de limite quotidienne et de verrouillage restent réservées au parent.

## Séquence de migration sans perte de données

1. Ajouter les endpoints serveur et leurs tests, sans modifier le client existant.
2. Déployer le backend et vérifier l'accès à la base Firestore nommée.
3. Ajouter les nouvelles règles et les tests Emulator : parent, enfant actif, non-membre, membership révoqué, mauvais profil, claims falsifiés, accès PIN interdit, écriture de modération interdite.
4. Créer le flux d'appairage enfant sur une branche de compatibilité de données ; conserver les UID parents et tous les chemins existants.
5. Ajouter une lecture enfant dédiée, séparée de `subscribeFamilySpace`. Ne pas réutiliser les abonnements parent pour l'enfant.
6. Basculer un appareil enfant de test, vérifier les permissions et la révocation, puis seulement activer le parcours dans l'interface.
7. Ne supprimer aucun document ou champ historique pendant cette migration. Une éventuelle normalisation des profils et memberships doit être additive et idempotente.

## Tests de sécurité obligatoires

- Invitation : token valide, token inconnu, hash incorrect, expiration, rejeu, révocation, deux claims concurrents.
- Membership : enfant actif, autre enfant, profil falsifié, famille falsifiée, appareil révoqué.
- Règles : lecture du PIN interdite à l'enfant, écriture de profil/approbation/modération interdite, lecture vidéo limitée, logs attribués au membership.
- Auth : parent Google vérifié, enfant anonyme, compte non authentifié, claims absentes ou falsifiées.
- Données : aucun changement des documents familiaux existants ; aucune suppression pendant la migration.

## Dépendances et blocages de livraison

- Vérifier que le projet Firebase autorise Cloud Functions 2nd gen (plan de facturation et API requises).
- Prévoir un mécanisme CI/CD d'identité serveur sécurisé (OIDC/Workload Identity Federation de préférence ; sinon secret de compte de service restreint et rotatable).
- Déployer les règles explicitement sur la base nommée configurée par l'application.
- Activer App Check progressivement après validation des clients web et Android.
- Ne pas prétendre que l'appairage distant est disponible avant déploiement du backend, des règles, du client enfant et des tests de révocation.

## Hors périmètre de cet ADR

Le temps d'écran reste actuellement calculé à partir d'événements écrits par le client. L'identité distincte permet de l'attribuer à un appareil, mais ne rend pas les durées fiables. Le quota anti-triche exige un service serveur dédié, des événements idempotents, une horloge serveur, une déduplication et des agrégats journaliers transactionnels.
