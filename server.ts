import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import 'dotenv/config';
import express from 'express';
import { resolveClientIp } from './src/utils/requestIp';
import { resolveServerPort } from './src/utils/serverConfig';
import { fetchBoundedMetadataText } from './src/utils/boundedMetadataFetch';
import { createServer as createViteServer } from 'vite';
import { generateMultilingualVideoMetadata } from './server-ai.ts';
import { extractSupportedUrlFromText } from './src/utils/localization.ts';
import { parseVideoPlatformUrl, getPlatformDisplayName } from './src/utils/platformParser.ts';
import { resolveTikTokShortUrl } from './src/utils/resolveTikTokShortUrl.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface PinRecoveryChallenge {
  codeHash: string;
  email: string;
  expiresAtMs: number;
  attempts: number;
}

const recoveryChallenges = new Map<string, PinRecoveryChallenge>();
const rateLimitBuckets = new Map<string, number[]>();

function storeRateLimitBucket(bucketKey: string, timestamps: number[]): void {
  // Keep the in-memory limiter bounded even when requests arrive from many IPs.
  rateLimitBuckets.delete(bucketKey);
  rateLimitBuckets.set(bucketKey, timestamps);
  while (rateLimitBuckets.size > 500) {
    const oldestKey = rateLimitBuckets.keys().next().value;
    if (oldestKey === undefined) break;
    rateLimitBuckets.delete(oldestKey);
  }
}

function isRateLimited(bucketKey: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const cutoff = now - windowMs;
  const recent = (rateLimitBuckets.get(bucketKey) || []).filter((ts) => ts > cutoff);
  if (recent.length >= maxRequests) {
    storeRateLimitBucket(bucketKey, recent);
    return true;
  }
  recent.push(now);
  storeRateLimitBucket(bucketKey, recent);
  return false;
}

function pruneExpiredChallenges(nowMs: number = Date.now()): void {
  for (const [uid, entry] of recoveryChallenges.entries()) {
    if (nowMs > entry.expiresAtMs) {
      recoveryChallenges.delete(uid);
    }
  }
}

function readFirebaseApiKey(): string {
  try {
    const raw = fs.readFileSync(path.resolve(__dirname, 'firebase-applet-config.json'), 'utf8');
    const parsed = JSON.parse(raw) as { apiKey?: string };
    return typeof parsed.apiKey === 'string' ? parsed.apiKey : '';
  } catch {
    return '';
  }
}

async function verifyFirebaseBearerToken(
  authHeader: string | undefined,
): Promise<{ uid: string; email: string } | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const idToken = authHeader.slice(7).trim();
  const apiKey = readFirebaseApiKey();
  if (!idToken || !apiKey) return null;

  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
        signal: AbortSignal.timeout(4000),
      },
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      users?: { localId?: string; email?: string; emailVerified?: boolean }[];
    };
    const user = data.users?.[0];
    if (!user?.localId || !user?.email || !user.emailVerified) return null;
    return { uid: user.localId, email: user.email.toLowerCase() };
  } catch {
    return null;
  }
}

function hashRecoveryOtp(uid: string, code: string): string {
  return crypto.createHash('sha256').update(`${uid}:${code}`).digest('hex');
}

function extractMetaContent(html: string, key: string): string {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(
    `<meta[^>]+(?:property|name)=["']${escaped}["'][^>]+content=["']([^"']+)["'][^>]*>|<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${escaped}["'][^>]*>`,
    'i',
  );
  const match = html.match(pattern);
  const raw = (match?.[1] || match?.[2] || '').trim();
  return raw
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

async function startServer() {
  const app = express();
  const configuredProxyHops = Number(process.env.TRUST_PROXY_HOPS ?? 0);
  app.set(
    'trust proxy',
    Number.isSafeInteger(configuredProxyHops) && configuredProxyHops >= 0
      ? configuredProxyHops
      : 0,
  );
  const port = resolveServerPort(process.env.PORT);

  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/api/parent/pin-recovery/request', async (req, res) => {
    const clientIp = resolveClientIp(req);
    if (isRateLimited(`pin-req:${clientIp}`, 5, 10 * 60 * 1000)) {
      return res.status(429).json({
        error: 'Trop de demandes de code de récupération. Réessayez dans quelques minutes.',
      });
    }

    pruneExpiredChallenges();
    const verified = await verifyFirebaseBearerToken(req.headers.authorization);
    if (!verified) {
      return res.status(401).json({
        error: 'Session Google Parent requise pour envoyer un code de récupération par e-mail.',
      });
    }

    const code = String(crypto.randomInt(100000, 999999));
    recoveryChallenges.set(verified.uid, {
      codeHash: hashRecoveryOtp(verified.uid, code),
      email: verified.email,
      expiresAtMs: Date.now() + 10 * 60 * 1000,
      attempts: 0,
    });

    const resendKey = (process.env.RESEND_API_KEY || '').trim();
    if (resendKey) {
      try {
        const mailRes = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${resendKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: process.env.RESEND_FROM_EMAIL || 'KidTok Sécurité <onboarding@resend.dev>',
            to: [verified.email],
            subject: 'KidTok — Code de récupération de votre PIN parental',
            text: `Votre code de vérification KidTok est : ${code}\nCe code expire dans 10 minutes.`,
          }),
          signal: AbortSignal.timeout(5000),
        });
        if (!mailRes.ok) {
          return res.status(502).json({
            error: 'Impossible d’envoyer l’e-mail de récupération via le fournisseur SMTP.',
          });
        }
        return res.json({
          sent: true,
          email: verified.email,
          deliveryMode: 'email',
        });
      } catch {
        return res.status(502).json({
          error: 'Erreur réseau lors de l’envoi de l’e-mail de récupération.',
        });
      }
    }

    return res.status(503).json({
      error:
        'Aucun service d’envoi d’e-mails (RESEND_API_KEY) n’est configuré sur le serveur. Utilisez la confirmation directe par compte Google ci-dessous.',
    });
  });

  app.post('/api/parent/pin-recovery/verify', async (req, res) => {
    const clientIp = resolveClientIp(req);
    if (isRateLimited(`pin-verify:${clientIp}`, 12, 10 * 60 * 1000)) {
      return res.status(429).json({ error: 'Trop de tentatives de vérification.' });
    }
    pruneExpiredChallenges();
    const verified = await verifyFirebaseBearerToken(req.headers.authorization);
    if (!verified) {
      return res.status(401).json({ error: 'Session Google Parent expirée.' });
    }

    const challenge = recoveryChallenges.get(verified.uid);
    const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';

    if (!challenge || Date.now() > challenge.expiresAtMs) {
      recoveryChallenges.delete(verified.uid);
      return res.status(400).json({ error: 'Code expiré ou inexistant. Demandez un nouveau code.' });
    }

    if (challenge.attempts >= 5) {
      recoveryChallenges.delete(verified.uid);
      return res.status(429).json({ error: 'Trop de tentatives. Demandez un nouveau code.' });
    }

    challenge.attempts += 1;
    if (hashRecoveryOtp(verified.uid, code) !== challenge.codeHash) {
      return res.status(400).json({ error: 'Code de récupération invalide.' });
    }

    recoveryChallenges.delete(verified.uid);
    return res.json({ verified: true, email: verified.email });
  });

  app.post('/api/resolve-video', async (req, res) => {
    const clientIp = resolveClientIp(req);
    if (isRateLimited(`resolve-ip:${clientIp}`, 30, 60 * 1000)) {
      return res.status(429).json({
        error: 'Trop de tentatives depuis cette adresse. Réessayez dans une minute.',
      });
    }

    const verified = await verifyFirebaseBearerToken(req.headers.authorization);
    if (!verified) {
      return res.status(401).json({
        error: 'Authentification parent requise pour importer une vidéo.',
      });
    }

    if (isRateLimited(`resolve:${verified.uid}`, 40, 60 * 1000)) {
      return res.status(429).json({
        error: 'Limite de requêtes atteinte. Patientez quelques secondes avant d’importer une nouvelle vidéo.',
      });
    }

    const rawInput = typeof req.body?.url === 'string' ? req.body.url : '';
    const extractedUrl = extractSupportedUrlFromText(rawInput) || rawInput;
    let normalizedUrl = extractedUrl;
    try {
      const inputUrl = new URL(extractedUrl);
      if (inputUrl.hostname.toLowerCase() === 'vt.tiktok.com') {
        const resolvedUrl = await resolveTikTokShortUrl(extractedUrl);
        if (!resolvedUrl) {
          return res.status(502).json({
            error: 'Impossible de résoudre ce lien TikTok court. Vérifiez le lien ou réessayez dans quelques instants.',
          });
        }
        normalizedUrl = resolvedUrl;
      }
    } catch {
      return res.status(400).json({ error: 'URL vidéo invalide.' });
    }
    const parsed = parseVideoPlatformUrl(normalizedUrl);

    if (!parsed) {
      return res.status(400).json({
        error:
          'Lien non pris en charge. Collez un lien valide YouTube, TikTok, Instagram, Facebook ou Snapchat.',
      });
    }

    let title = `Vidéo ${getPlatformDisplayName(parsed.platform)} (${parsed.videoId.slice(0, 10)})`;
    let description = '';
    let creatorName = getPlatformDisplayName(parsed.platform);
    let thumbnailUrl = '';

    try {
      if (parsed.platform === 'youtube') {
        thumbnailUrl = `https://i.ytimg.com/vi/${parsed.videoId}/hqdefault.jpg`;
        const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(parsed.canonicalUrl)}&format=json`;
        const response = await fetchBoundedMetadataText(
          oembedUrl,
          { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(4000) },
          64 * 1024,
        );
        if (response) {
          const data = JSON.parse(response.text) as {
            title?: string;
            author_name?: string;
            thumbnail_url?: string;
          };
          if (typeof data.title === 'string' && data.title.trim()) {
            title = data.title.trim().slice(0, 140);
          }
          if (typeof data.author_name === 'string' && data.author_name.trim()) {
            creatorName = data.author_name.trim().slice(0, 60);
          }
          if (typeof data.thumbnail_url === 'string' && data.thumbnail_url.startsWith('https://')) {
            thumbnailUrl = data.thumbnail_url.slice(0, 500);
          }
        }
      } else if (parsed.platform === 'tiktok') {
        const oembedUrl = `https://www.tiktok.com/oembed?url=${encodeURIComponent(parsed.canonicalUrl)}`;
        const response = await fetchBoundedMetadataText(
          oembedUrl,
          { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(4000) },
          64 * 1024,
        );
        if (response) {
          const data = JSON.parse(response.text) as {
            title?: string;
            author_name?: string;
            thumbnail_url?: string;
          };
          if (typeof data.title === 'string' && data.title.trim()) {
            title = data.title.trim().slice(0, 140);
          }
          if (typeof data.author_name === 'string' && data.author_name.trim()) {
            creatorName = data.author_name.trim().slice(0, 60);
          }
          if (typeof data.thumbnail_url === 'string' && data.thumbnail_url.startsWith('https://')) {
            thumbnailUrl = data.thumbnail_url.slice(0, 500);
          }
        }
      }

      if (!description || !thumbnailUrl) {
        const pageRes = await fetchBoundedMetadataText(
          parsed.canonicalUrl,
          {
            headers: {
              'User-Agent': 'Mozilla/5.0 (compatible; KidTokBot/1.0)',
              Accept: 'text/html',
            },
            signal: AbortSignal.timeout(3000),
          },
          120_000,
        );
        if (pageRes) {
          const html = pageRes.text;
          const ogTitle = extractMetaContent(html, 'og:title');
          const ogDesc =
            extractMetaContent(html, 'og:description') ||
            extractMetaContent(html, 'description');
          const ogImage = extractMetaContent(html, 'og:image');

          if (ogTitle && title.startsWith(`Vidéo ${getPlatformDisplayName(parsed.platform)}`)) {
            title = ogTitle.slice(0, 140);
          }
          if (ogDesc) {
            description = ogDesc.slice(0, 280);
          }
          if (!thumbnailUrl && ogImage.startsWith('https://')) {
            thumbnailUrl = ogImage.slice(0, 500);
          }
        }
      }
    } catch {
      // Fallback gracefully to parsed platform metadata when external fetch is blocked/timed out
    }

    const localized = await generateMultilingualVideoMetadata({
      platform: parsed.platform,
      canonicalUrl: parsed.canonicalUrl,
      rawTitle: title,
      rawDescription: description,
      creatorName,
    });

    return res.json({
      platform: parsed.platform,
      videoId: parsed.videoId,
      canonicalUrl: parsed.canonicalUrl,
      embedUrl: parsed.embedUrl,
      title: localized.translations.fr.title,
      description: localized.translations.fr.description,
      translations: localized.translations,
      suggestedCategory: localized.suggestedCategory,
      suggestedContentNature: localized.suggestedContentNature,
      suggestedAgeBracket: localized.suggestedAgeBracket,
      aiGenerated: localized.aiGenerated,
      aiError: localized.aiError,
      creatorName,
      thumbnailUrl,
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`KidTok server running on http://0.0.0.0:${port}`);
  });
}

startServer();
