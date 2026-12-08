import test from 'node:test';
import assert from 'node:assert/strict';
import { rankVideosForProfile } from './recommendations';
import { FamilyProfile, VideoItem } from '../types';

const sampleVideos: VideoItem[] = [
  {
    id: 'v1',
    title: 'Système Solaire',
    creatorName: 'AstroJunior',
    platform: 'lumiclip',
    sourceUrl: '',
    embedUrl: '',
    thumbnailUrl: '',
    category: 'Sciences',
    ageBracket: '6-9',
    durationSec: 30,
    filterId: 'normal',
    musicTrackId: 'lofi_etude',
    overlayText: '',
    moderationStatus: 'approved',
    likesCount: 40,
    viewsCount: 100,
    isEducational: true,
    contentNature: 'educatif',
    createdAtMs: 1000,
  },
  {
    id: 'v2',
    title: 'Skatepark Pro',
    creatorName: 'Rider16',
    platform: 'youtube',
    sourceUrl: '',
    embedUrl: '',
    thumbnailUrl: '',
    category: 'Sport',
    ageBracket: '14-17',
    durationSec: 45,
    filterId: 'normal',
    musicTrackId: 'energie_pop',
    overlayText: '',
    moderationStatus: 'approved',
    likesCount: 90,
    viewsCount: 100,
    isEducational: false,
    contentNature: 'divertissant',
    createdAtMs: 2000,
  },
  {
    id: 'v3',
    title: 'En attente de validation',
    creatorName: 'Enfant',
    platform: 'lumiclip',
    sourceUrl: '',
    embedUrl: '',
    thumbnailUrl: '',
    category: 'Art & DIY',
    ageBracket: '6-9',
    durationSec: 20,
    filterId: 'normal',
    musicTrackId: 'none',
    overlayText: '',
    moderationStatus: 'pending',
    likesCount: 0,
    viewsCount: 1,
    isEducational: true,
    contentNature: 'mixte',
    createdAtMs: 3000,
  },
];

const childProfile: FamilyProfile = {
  id: 'child-1',
  name: 'Léo',
  role: 'child',
  ageBracket: '6-9',
  allowedCategories: ['Sciences', 'Art & DIY', 'Sport'],
  dailyLimitMinutes: 30,
  bedtimeHour: '20:30',
  avatarColor: '#2563EB',
  approvedVideoIds: ['v1'],
};

test('filters out older age brackets and pending videos for child profiles', () => {
  const ranked = rankVideosForProfile(sampleVideos, childProfile, false, []);
  assert.equal(ranked.length, 1);
  assert.equal(ranked[0].video.id, 'v1');
});

test('strict whitelist mode returns only parent-approved video IDs', () => {
  const extraVideo: VideoItem = {
    ...sampleVideos[0],
    id: 'v4',
    title: 'Origami simple',
    category: 'Art & DIY',
    contentNature: 'divertissant',
  };
  const ranked = rankVideosForProfile(
    [...sampleVideos, extraVideo],
    childProfile,
    true,
    [],
  );
  assert.equal(ranked.length, 1);
  assert.equal(ranked[0].video.id, 'v1');
});

test('filters by educational vs entertaining interest', () => {
  const funVideo: VideoItem = {
    ...sampleVideos[0],
    id: 'v5',
    title: 'Défi jonglage',
    category: 'Sport',
    contentNature: 'divertissant',
    isEducational: false,
  };
  const eduOnly = rankVideosForProfile(
    [...sampleVideos, funVideo],
    childProfile,
    false,
    [],
    'educatif',
  );
  assert.equal(eduOnly.length, 1);
  assert.equal(eduOnly[0].video.id, 'v1');

  const funOnly = rankVideosForProfile(
    [...sampleVideos, funVideo],
    childProfile,
    false,
    [],
    'divertissant',
  );
  assert.equal(funOnly.length, 1);
  assert.equal(funOnly[0].video.id, 'v5');
});

test('excludes videos from themes whose daily duration limit is exhausted', () => {
  const timedProfile: FamilyProfile = {
    ...childProfile,
    themeLimitsMinutes: { Sciences: 1, Sport: 15 },
  };
  const funVideo: VideoItem = {
    ...sampleVideos[0],
    id: 'v5',
    title: 'Défi jonglage',
    category: 'Sport',
    contentNature: 'divertissant',
    isEducational: false,
  };
  const ranked = rankVideosForProfile(
    [...sampleVideos, funVideo],
    timedProfile,
    false,
    [
      {
        id: 'w1',
        profileId: timedProfile.id,
        profileName: timedProfile.name,
        videoId: 'v1',
        videoTitle: 'Système Solaire',
        category: 'Sciences',
        deviceName: 'Tablette',
        watchedSeconds: 65,
        completed: true,
        action: 'watch',
        createdAtMs: Date.now() - 1000,
      },
    ],
  );
  assert.equal(ranked.length, 1);
  assert.equal(ranked[0].video.id, 'v5');
});

