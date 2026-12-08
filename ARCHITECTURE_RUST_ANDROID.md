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
