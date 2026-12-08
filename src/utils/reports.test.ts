import test from 'node:test';
import assert from 'node:assert/strict';
import { computeActivitySummary, exportActivityCsv } from './reports';
import { ActivityLogItem } from '../types';

const logs: ActivityLogItem[] = [
  {
    id: '1',
    profileId: 'leo',
    profileName: 'Léo',
    videoId: 'v1',
    videoTitle: 'Système Solaire',
    category: 'Sciences',
    deviceName: 'Tablette Salon',
    watchedSeconds: 60,
    completed: true,
    action: 'watch',
    createdAtMs: 1700000000000,
  },
  {
    id: '2',
    profileId: 'leo',
    profileName: 'Léo',
    videoId: 'v2',
    videoTitle: 'Origami',
    category: 'Art & DIY',
    deviceName: 'Tablette Salon',
    watchedSeconds: 30,
    completed: false,
    action: 'watch',
    createdAtMs: 1700000060000,
  },
  {
    id: '3',
    profileId: 'leo',
    profileName: 'Léo',
    videoId: 'v2',
    videoTitle: 'Origami',
    category: 'Art & DIY',
    deviceName: 'Tablette Salon',
    watchedSeconds: 0,
    completed: false,
    action: 'moderation',
    createdAtMs: 1700000090000,
  },
];

test('computeActivitySummary aggregates watch minutes and completion rate', () => {
  const summary = computeActivitySummary(logs, 'leo');
  assert.equal(summary.totalWatchMinutes, 1.5);
  assert.equal(summary.totalViews, 2);
  assert.equal(summary.completionRatePct, 50);
  assert.equal(summary.moderationBlocksCount, 1);
  assert.equal(summary.categoryBreakdown.length, 2);
});

test('exportActivityCsv formats header and rows safely', () => {
  const csv = exportActivityCsv(logs);
  const lines = csv.split('\n');
  assert.equal(lines.length, 4);
  assert.ok(lines[0].includes('Profil'));
  assert.ok(lines[1].includes('Système Solaire'));
});
