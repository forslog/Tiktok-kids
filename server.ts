import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { parseVideoPlatformUrl, getPlatformDisplayName } from './src/utils/platformParser.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const port = 3000;

  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/api/resolve-video', async (req, res) => {
    const rawUrl = typeof req.body?.url === 'string' ? req.body.url : '';
    const parsed = parseVideoPlatformUrl(rawUrl);

    if (!parsed) {
      return res.status(400).json({
        error:
          'Lien non pris en charge. Utilisez un lien valide YouTube, TikTok, Instagram, Facebook ou Snapchat.',
      });
    }

    let title = `Vidéo ${getPlatformDisplayName(parsed.platform)} (${parsed.videoId.slice(0, 10)})`;
    let creatorName = getPlatformDisplayName(parsed.platform);
    let thumbnailUrl = '';

    try {
      if (parsed.platform === 'youtube') {
        thumbnailUrl = `https://i.ytimg.com/vi/${parsed.videoId}/hqdefault.jpg`;
        const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(parsed.canonicalUrl)}&format=json`;
        const response = await fetch(oembedUrl, { signal: AbortSignal.timeout(4000) });
        if (response.ok) {
          const data = (await response.json()) as {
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
        const response = await fetch(oembedUrl, { signal: AbortSignal.timeout(4000) });
        if (response.ok) {
          const data = (await response.json()) as {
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
    } catch {
      // Fallback gracefully to parsed platform metadata when external oEmbed is unreachable
    }

    return res.json({
      platform: parsed.platform,
      videoId: parsed.videoId,
      canonicalUrl: parsed.canonicalUrl,
      embedUrl: parsed.embedUrl,
      title,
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
    console.log(`LumiClip server running on http://0.0.0.0:${port}`);
  });
}

startServer();
