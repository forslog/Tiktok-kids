import test from 'node:test';
import assert from 'node:assert/strict';
import { FamilyProfile, VideoItem } from '../types';
import {
  ageToAgeBracket,
  evaluateSchoolCourseMatch,
  inferDefaultSchoolLevelFromAge,
} from './schoolCurriculum';

const sampleVideo: VideoItem = {
  id: 'vid-1',
  title: 'Fractions et géométrie',
  creatorName: 'Prof Maths',
  platform: 'lumiclip',
  sourceUrl: '',
  embedUrl: '',
  thumbnailUrl: '',
  category: 'Sciences',
  ageBracket: '6-9',
  schoolLevels: ['CM1', 'CM2'],
  durationSec: 40,
  filterId: 'normal',
  musicTrackId: 'none',
  overlayText: '',
  moderationStatus: 'approved',
  likesCount: 10,
  viewsCount: 50,
  isEducational: true,
  contentNature: 'educatif',
  createdAtMs: 1000,
};

const childCm1: FamilyProfile = {
  id: 'child-1',
  name: 'Léo',
  role: 'child',
  ageBracket: '6-9',
  childAge: 9,
  schoolLevel: 'CM1',
  allowedCategories: ['Sciences'],
  dailyLimitMinutes: 30,
  bedtimeHour: '20:30',
  avatarColor: '#2563EB',
  approvedVideoIds: [],
};

test('maps child age accurately to bracket and default school level', () => {
  assert.equal(ageToAgeBracket(8), '6-9');
  assert.equal(ageToAgeBracket(12), '10-13');
  assert.equal(ageToAgeBracket(15), '14-17');
  assert.equal(inferDefaultSchoolLevelFromAge(9), 'CM1');
  assert.equal(inferDefaultSchoolLevelFromAge(14), '3e');
});

test('scores exact school level educational courses highest and detects adjacent levels', () => {
  const exact = evaluateSchoolCourseMatch(sampleVideo, childCm1);
  assert.equal(exact.exact, true);
  assert.equal(exact.badgeLabel, 'Cours CM1');
  assert.equal(exact.boost, 55);

  const ce2Child: FamilyProfile = { ...childCm1, schoolLevel: 'CE2', childAge: 8 };
  const adjacent = evaluateSchoolCourseMatch(sampleVideo, ce2Child);
  assert.equal(adjacent.exact, false);
  assert.equal(adjacent.adjacent, true);
  assert.equal(adjacent.boost, 22);
});
