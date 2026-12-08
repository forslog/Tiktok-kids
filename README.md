# KidTok — Plateforme Vidéo Courte Sécurisée & Contrôle Parental (< 18 ans)

KidTok est une application vidéo courte conçue pour les familles et les mineurs de moins de 18 ans. Elle associe une expérience **App Enfant** fidèle aux codes verticaux de TikTok, une **Page Web Parent** protégée par connexion Google et code PIN, un moteur d’importation **multi-plateformes en un collage** avec traduction automatique multilingue, et un socle natif **Rust / Tauri 2 / Android APK signé**.

---

## Fonctionnalités principales

### 1. App Enfant (Interface verticale inspirée de TikTok)
- Lecteur vertical `9:16` plein écran (navigation clavier, molette, gestes tactiles, double-tap pour aimer, barre de progression).
- Filtres visuels temps réel (Original, Solaire, Cinéma, Pastel, Rétro 90s, Net & Vif, Nuit Douce) et piste musicale dynamique Web Audio.
- Barre d’action complète : avatar créateur + abonnement, j’aime, commentaires modérés en direct, favoris, signalement au parent, disque musical rotatif.
- **Affichage multilingue instantané (`FR` · `EN` · `ES` · `AR`)** des titres et descriptions vidéo avec prise en charge RTL pour l’arabe.
- Onglets dédiés : **Pour toi**, **Découvrir** (**Cours** structurés, **Examens** chronométrés notés sur 20, **Tests interactifs** avec indices, **Fiches PDF** avec lecteur intégré & téléchargement `.pdf`, et **Vidéos**), **Créer** (studio intégré), **Activité** (quota temps d’écran & notifications), **Profil**.

### 2. Page Web du Parent & Sécurité
- **Connexion Google (`google_sign_in`) obligatoire** à l’ouverture de l’espace Parent.
- **Définition du code PIN dès la 1ère connexion** (4 à 6 chiffres, PBKDF2-SHA256 avec 310 000 itérations et sel aléatoire de 128 bits ; migration des anciens formats après vérification réussie).
- **Modification ou suppression du code PIN via récupération par e-mail** :
  - Code OTP à 6 chiffres envoyé par e-mail via `/api/parent/pin-recovery/request` (avec `RESEND_API_KEY` et vérification du jeton Firebase).
  - Ré-authentification directe du compte Google vérifié (`reauthenticateWithPopup`) pour changer ou supprimer le PIN en toute sécurité.
- **Contrôle parental & sélection de profil par QR local** : sélection des vidéos autorisées, mode liste blanche stricte, tranches d’âge (`6-9`, `10-13`, `14-17`), limite quotidienne et heure de pause du soir. Attention : le QR actuel ne crée pas encore une identité enfant distante ni une autorisation Firestore sur un nouvel appareil ; l’interface l’indique explicitement.
- **Rapports d’activité détaillés** : temps de visionnage, répartition par catégorie, appareils synchronisés et journal de modération.

### 3. Publication par collage de lien & Génération multilingue automatique
- Collez simplement un lien copié (ou un texte de partage complet) depuis **YouTube, TikTok, Instagram, Facebook ou Snapchat**.
- Résolution automatique des métadonnées via `/api/resolve-video` (oEmbed + OpenGraph).
- Génération automatique par **Gemini (`gemini-4-hydrogen`)** des **titres et descriptions sécurisés pour mineurs en 4 langues (`fr`, `en`, `es`, `ar`)**, avec suggestion de catégorie, nature (*Éducatif / Divertissant / Mixte*) et tranche d’âge.
- Mode **Publication automatique au collage** activable en un clic pour centraliser immédiatement la vidéo dans le catalogue.

---

## Démarrage rapide (Node.js + Vite + Express)

### Prérequis
- Node.js 20+
- Clé API Gemini (`GEMINI_API_KEY`) pour la génération multilingue IA côté serveur.
- Optionnel : `RESEND_API_KEY` pour l’envoi réel des codes de récupération de PIN par e-mail.

### Installation & Lancement
```bash
npm install
npm run dev
```
L’application écoute par défaut sur `http://localhost:3000`.

### Tests & Vérifications
```bash
# Validation TypeScript
npm run typecheck

# Tests unitaires
npm run test

# Analyse ESLint des règles de sécurité Firestore
npm run lint

# Build production
npm run build
```

---

## Architecture Rust, Tauri 2 & APK Android signé

Ce dépôt inclut également la pile Rust et les workflows GitHub Actions de build Android versionné :
- `rust-backend/` : API Rust Axum (`lumiclip-core` + serveur HTTP).
- `src-tauri/` : Coque native Tauri 2 (Desktop & Android).
- `.github/workflows/android-signed-apk.yml` et `.github/workflows/rust-tauri-signed-apk.yml` : génération automatique d’APK signés et versionnés.
- Détails complets dans `ARCHITECTURE_RUST_ANDROID.md`.
