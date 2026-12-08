# Architecture Rust, Tauri 2 & APK Signé Versionné — LumiClip

Ce dépôt est structuré pour fonctionner à la fois en **aperçu web instantané** (Vite + React + Express sur port `3000`) et en **compilation native Rust + APK Android signé** via GitHub Actions.

## 1. Structure des modules Rust
- `rust-backend/` (`lumiclip-core` + binaire `lumiclip-server`) :
  - Port Rust complet du moteur de validation d’URL multi-plateformes (`YouTube`, `TikTok`, `Instagram`, `Facebook`, `Snapchat`) avec liste blanche anti-SSRF.
  - Modération stricte des mineurs (< 18 ans) et classification automatique (`Éducatif`, `Divertissant`, `Mixte`).
  - Serveur HTTP **Axum** (`GET /api/health`, `POST /api/resolve-video`, `POST /api/moderate`) servant également `dist/`.
  - Tests unitaires intégrés : `cargo test --manifest-path rust-backend/Cargo.toml`.
- `src-tauri/` (`lumiclip-tauri`) :
  - Shell **Tauri 2.0** prêt pour Android (`#[tauri::mobile_entry_point]`) et Desktop, exposant directement les commandes Rust `resolve_video_url` et `moderate_comment`.

## 2. Secrets GitHub requis pour signer l’APK
1. Générer un keystore Android localement :
   ```bash
   keytool -genkeypair -v -keystore lumiclip-release.jks -alias lumiclip -keyalg RSA -keysize 2048 -validity 10000
   base64 -w 0 lumiclip-release.jks > keystore.b64.txt
   ```
2. Ajouter ces 4 secrets dans **GitHub → Settings → Secrets and variables → Actions** :
   - `ANDROID_KEYSTORE_BASE64` (contenu de `keystore.b64.txt`)
   - `ANDROID_KEYSTORE_PASSWORD`
   - `ANDROID_KEY_ALIAS` (`lumiclip`)
   - `ANDROID_KEY_PASSWORD`

## 3. Workflows GitHub Actions
- `.github/workflows/android-signed-apk.yml` : Génère, versionne (`versionName` + `versionCode`), aligne (`zipalign`), signe (`apksigner`), vérifie et calcule le `sha256` de l’APK Capacitor à chaque push sur `main` ou tag `v*.*.*`.
- `.github/workflows/rust-tauri-signed-apk.yml` : Exécute `cargo test` sur `rust-backend` puis compile et signe l’APK natif **Rust + Tauri 2** (déclenchement manuel ou tag `rust-v*.*.*`).
