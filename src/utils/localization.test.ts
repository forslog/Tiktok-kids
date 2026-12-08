import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFallbackTranslations,
  extractSupportedUrlFromText,
  getLocalizedVideoCopy,
  isSupportedLanguage,
} from './localization';

test('getLocalizedVideoCopy returns localized title and description when available', () => {
  const copy = getLocalizedVideoCopy(
    {
      title: 'Titre FR',
      description: 'Description FR',
      category: 'Sciences',
      platform: 'youtube',
      translations: {
        fr: { title: 'Titre FR', description: 'Description FR' },
        en: { title: 'English Title', description: 'English Description' },
        es: { title: 'Título ES', description: 'Descripción ES' },
      },
    },
    'en',
  );
  assert.equal(copy.title, 'English Title');
  assert.equal(copy.description, 'English Description');
});

test('getLocalizedVideoCopy falls back cleanly when target language is missing', () => {
  const copy = getLocalizedVideoCopy(
    {
      title: 'Maquette solaire',
      description: 'Observation des planètes',
      category: 'Sciences',
      platform: 'lumiclip',
      translations: {
        fr: { title: 'Maquette solaire', description: 'Observation des planètes' },
      },
    },
    'ar',
  );
  assert.equal(copy.title, 'Maquette solaire');
  assert.equal(copy.description, 'Observation des planètes');
});

test('extractSupportedUrlFromText extracts video URL from share captions', () => {
  const copied =
    'Regarde cette expérience incroyable sur TikTok ! https://www.tiktok.com/@sciencekids/video/7345678901234567890 #science';
  assert.equal(
    extractSupportedUrlFromText(copied),
    'https://www.tiktok.com/@sciencekids/video/7345678901234567890',
  );
  assert.equal(
    extractSupportedUrlFromText('https://youtu.be/0v86Yk14rf8'),
    'https://youtu.be/0v86Yk14rf8',
  );
  assert.equal(extractSupportedUrlFromText('Pas de lien ici'), null);
  assert.equal(extractSupportedUrlFromText('https://malicious.example.com/v/1'), null);
});

test('buildFallbackTranslations builds all 4 languages safely', () => {
  const result = buildFallbackTranslations({
    baseTitle: 'Origami facile',
    platform: 'instagram',
    category: 'Art & DIY',
    creatorName: 'Atelier Papier',
  });
  assert.ok(result.fr.title.includes('Origami facile'));
  assert.ok(result.en.description.includes('Instagram'));
  assert.ok(result.es.description.includes('Instagram'));
  assert.ok(result.ar.description.includes('Instagram'));
  assert.equal(isSupportedLanguage('es'), true);
  assert.equal(isSupportedLanguage('de'), false);
});
