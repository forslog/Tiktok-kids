import test from 'node:test';
import assert from 'node:assert/strict';
import { ActivityLogItem, FamilyProfile } from '../types';
import {
  computeScreenTimeStatus,
  formatDurationCompact,
  getThemeLimitMinutes,
} from './screenTimeLimits';

const baseChild: FamilyProfile = {
  id: 'child-1',
  name: 'Léo',
  role: 'child',
  ageBracket: '6-9',
  allowedCategories: ['Sciences', 'Cuisine'],
  dailyLimitMinutes: 20,
  themeLimitsMinutes: {
    Sciences: 10,
    Cuisine: 5,
  },
  bedtimeHour: '20:30',
  avatarColor: '#2563EB',
  approvedVideoIds: [],
};

const NOW = Date.now();

function makeWatchLog(
  category: ActivityLogItem['category'],
  watchedSeconds: number,
  createdAtMs: number = NOW - 1000,
): ActivityLogItem {
  return {
    id: `log-${Math.random()}`,
    profileId: 'child-1',
    profileName: 'Léo',
    videoId: 'v1',
    videoTitle: 'Test',
    category,
    deviceName: 'Tablette',
    watchedSeconds,
    completed: true,
    action: 'watch',
    createdAtMs,
  };
}

test('marks a specific theme exhausted when its limit is reached without locking total app', () => {
  const logs: ActivityLogItem[] = [makeWatchLog('Cuisine', 300)];
  const status = computeScreenTimeStatus(baseChild, logs, NOW);

  assert.equal(status.isAppLocked, false);
  assert.equal(status.totalWatchedMinutes, 5);
  assert.equal(status.remainingTotalMinutes, 15);
  assert.deepEqual(status.exhaustedCategories, ['Cuisine']);
  const sciences = status.themes.find((t) => t.category === 'Sciences');
  assert.equal(sciences?.exhausted, false);
  assert.equal(sciences?.remainingMinutes, 10);
});

test('locks the entire child app when total daily duration reaches limit', () => {
  const logs: ActivityLogItem[] = [
    makeWatchLog('Sciences', 600),
    makeWatchLog('Cuisine', 600),
  ];
  const status = computeScreenTimeStatus(baseChild, logs, NOW);

  assert.equal(status.isTotalTimeLocked, true);
  assert.equal(status.isAppLocked, true);
  assert.equal(status.lockReason, 'total_time');
  assert.equal(status.remainingTotalSeconds, 0);
});

test('locks immediately when parent sets manualAppLocked', () => {
  const lockedChild: FamilyProfile = { ...baseChild, manualAppLocked: true };
  const status = computeScreenTimeStatus(lockedChild, [], NOW);

  assert.equal(status.isManualLocked, true);
  assert.equal(status.isAppLocked, true);
  assert.equal(status.lockReason, 'manual');
});

test('respects limitResetAtMs so parent reset clears consumed time for the day', () => {
  const logs: ActivityLogItem[] = [makeWatchLog('Sciences', 1200, NOW - 5000)];
  const resetChild: FamilyProfile = { ...baseChild, limitResetAtMs: NOW - 1000 };
  const status = computeScreenTimeStatus(resetChild, logs, NOW);

  assert.equal(status.totalWatchedSeconds, 0);
  assert.equal(status.isAppLocked, false);
  assert.deepEqual(status.exhaustedCategories, []);
});

test('returns 0 theme limit when category is disallowed and formats compact duration', () => {
  assert.equal(getThemeLimitMinutes(baseChild, 'Sport'), 0);
  assert.equal(getThemeLimitMinutes(baseChild, 'Sciences'), 10);
  assert.equal(formatDurationCompact(95), '1 min 35 s');
  assert.equal(formatDurationCompact(120), '2 min');
});
