# Architecture Rust, Tauri 2 & Android APK — KidTok

Ce dépôt contient l'application web React/Vite, le backend Rust/Axum et le shell Tauri 2. Le workflow Capacitor Android est également conservé pour produire un APK Android à partir du bundle web.

## Build Android Capacitor

Le workflow `.github/workflows/android-signed-apk.yml` :
- installe Node.js, Java 17 et le SDK Android ;
- exécute les contrôles TypeScript, les tests et le build Vite ;
- prépare le projet Android Capacitor et injecte `versionCode` / `versionName` ;
- construit les variantes Release et Debug ;
- signe la variante Release uniquement si la sauvegarde permanente du keystore est présente et déchiffrable ;
- vérifie le SHA-256 de la sauvegarde, l'alias du keystore et la signature APK ;
- publie un APK Debug de test si la clé Release n'est pas encore configurée. Un APK Debug ne doit jamais être publié comme mise à jour Play Store.

## Clé d'upload Android permanente

Le workflow `.github/workflows/generate-android-keystore.yml` génère une seule clé PKCS12 :
- alias : `kidtok-upload` ;
- algorithme : RSA 4096 ;
- validité : 10 000 jours ;
- chiffrement de sauvegarde : AES-256-CBC avec PBKDF2 (600 000 itérations).

### Initialisation

1. Créer manuellement le secret GitHub Actions `ANDROID_KEYSTORE_MASTER_PASSWORD` dans Settings → Secrets and variables → Actions.
2. Utiliser un mot de passe aléatoire long (au moins 32 caractères), conservé dans un gestionnaire de mots de passe et hors de GitHub.
3. Lancer une seule fois le workflow `Generate permanent Android signing key` depuis Actions.
4. Télécharger l'artefact `kidtok-permanent-keystore-backup` et conserver le fichier chiffré dans au moins deux emplacements hors ligne.
5. Ne jamais perdre le mot de passe : il n'est pas inclus dans le dépôt ni dans l'artefact.

La sauvegarde chiffrée et le certificat public sont conservés dans `signing/`. Le dépôt est public : le fichier de keystore qui y est archivé est chiffré, mais la sécurité dépend entièrement de la robustesse et de la confidentialité du mot de passe. Le certificat PEM est public et peut être fourni à Google Play Console.

### Google Play

Pour la première publication, activer Play App Signing et fournir le certificat d'upload `signing/kidtok-upload-certificate.pem` si Google Play Console le demande. Ne pas régénérer le keystore après l'enregistrement de cette clé. Conserver séparément le mot de passe et au moins deux copies de la sauvegarde chiffrée.

## Backend Rust / Tauri

- `rust-backend/` : API Rust Axum et moteur métier.
- `src-tauri/` : shell Tauri 2 Desktop/Android.
- `.github/workflows/rust-tauri-signed-apk.yml` : pipeline natif Rust/Tauri distinct du pipeline Capacitor.

## Icônes multi-plateformes

- **Web / PWA (`public/`)** : `kidtok-icon.jpg`, `kidtok-icon.png`, `icon-192.png`, `apple-touch-icon.png`, `favicon-32x32.png`, `favicon.ico`.
- **Tauri Desktop (`src-tauri/icons/`)** : `32x32.png`, `128x128.png`, `128x128@2x.png`, `icon.png`, `icon.ico` référencés dans `src-tauri/tauri.conf.json`.
- **Android Adaptive Icons (`android-res/`)** : `mipmap-{mdpi,hdpi,xhdpi,xxhdpi,xxxhdpi}/{ic_launcher,ic_launcher_round,ic_launcher_foreground}.png`, `mipmap-anydpi-v26/*.xml` et `values/ic_launcher_background.xml` (`#09090B`), injectés automatiquement dans Capacitor et Tauri Android lors des builds CI.

## Configuration Firebase Auth (`google_sign_in`) — Web & Android

### 1. Android (`app.lumiclip.family`)
Dans **Firebase Console → Paramètres du projet → Vos applications → Application Android (`app.lumiclip.family`)**, ajouter les empreintes de la clé d'upload `signing/kidtok-upload-certificate.pem` (alias `kidtok-upload`) :
- **SHA-1** : `7A:B1:AE:BF:AE:7B:35:2A:88:CF:06:9B:8D:C6:AD:18:CA:26:94:2C`
- **SHA-256** : `AD:F9:08:9E:B8:31:7C:3E:35:F8:2A:59:C4:B4:42:E0:00:C4:3E:14:84:FF:C4:36:B2:89:C7:FA:73:A1:9A:16`

Notes Android :
- Si **Play App Signing** est activé sur Google Play Console, ajouter également les empreintes **SHA-1** et **SHA-256** du certificat *App signing key* fourni par Google Play.
- Pour un APK compilé avec un plugin natif Google Sign-In, exporter `google-services.json` depuis Firebase Console puis l'ajouter dans le secret GitHub Actions `FIREBASE_ANDROID_GOOGLE_SERVICES_JSON` (JSON brut ou encodé en base64).
- `capacitor.config.json` utilise `server.androidScheme: "https"` afin que la WebView Android dispose d'un contexte sécurisé (`crypto.subtle` et redirections OAuth).

### 2. Web (`signInWithPopup` / `signInWithRedirect`)
L'authentification Google Web n'utilise **pas** de SHA-1/SHA-256 : elle repose sur les **Domaines autorisés** dans **Firebase Console → Authentication → Settings → Authorized domains** :
- `localhost`
- `gen-lang-client-0405000169.firebaseapp.com`
- `ais-dev-k5wc5rep46hhjjkdqzmr4m-247033300688.europe-west1.run.app`
- `ais-pre-k5wc5rep46hhjjkdqzmr4m-247033300688.europe-west1.run.app`

## Sécurité du serveur Rust local

- Le serveur Axum écoute par défaut sur `127.0.0.1` ; une exposition réseau doit être explicitement demandée avec `BIND_ADDRESS`.
- CORS est limité aux origines locales de développement et aux origines Tauri/Capacitor connues.
- Ne pas exposer directement les routes Axum sur Internet : elles ne disposent pas encore d'une authentification Firebase côté Rust. Pour un déploiement distant, placer le service derrière une passerelle authentifiée et filtrer l'accès réseau.
- Les résolveurs Node et Rust n'acceptent pas les URL avec identifiants ou ports non standards et ne suivent pas les redirections des fournisseurs de métadonnées.
