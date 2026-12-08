import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  collection,
  doc,
  documentId,
  getDoc,
  getDocs,
  query,
  setDoc,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';

const projectId = 'demo-kidtok';
let testEnv: RulesTestEnvironment;

before(async () => {
  testEnv = await initializeTestEnvironment({
    projectId,
    firestore: {
      rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8'),
    },
  });

  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, 'families/owner-uid'), {
      ownerId: 'owner-uid',
      familyName: 'Test family',
      parentalPinHash: '',
      pinStatus: 'unset',
      strictWhitelistMode: false,
      activeProfileId: 'child-profile',
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    await setDoc(doc(db, 'families/owner-uid/profiles/child-profile'), {
      ownerId: 'owner-uid',
      name: 'Child',
      role: 'child',
      ageBracket: '6-9',
      allowedCategories: ['Sciences'],
      dailyLimitMinutes: 60,
      bedtimeHour: '20:00',
      avatarColor: '#123456',
      approvedVideoIds: ['approved-video'],
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    await setDoc(doc(db, 'families/owner-uid/profiles/other-child-profile'), {
      ownerId: 'owner-uid',
      name: 'Other child',
      role: 'child',
      ageBracket: '10-13',
      allowedCategories: ['Sciences'],
      dailyLimitMinutes: 45,
      bedtimeHour: '20:00',
      avatarColor: '#654321',
      approvedVideoIds: ['other-video'],
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    await setDoc(doc(db, 'families/owner-uid/videos/approved-video'), {
      ownerId: 'owner-uid',
      title: 'Approved',
      creatorName: 'KidTok',
      platform: 'lumiclip',
      sourceUrl: '',
      embedUrl: '',
      thumbnailUrl: '',
      category: 'Sciences',
      ageBracket: '6-9',
      durationSec: 30,
      filterId: 'normal',
      musicTrackId: 'none',
      overlayText: '',
      moderationStatus: 'approved',
      likesCount: 0,
      viewsCount: 0,
      isEducational: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    await setDoc(doc(db, 'families/owner-uid/videos/blocked-video'), {
      ownerId: 'owner-uid',
      title: 'Blocked',
      creatorName: 'KidTok',
      platform: 'lumiclip',
      sourceUrl: '',
      embedUrl: '',
      thumbnailUrl: '',
      category: 'Sciences',
      ageBracket: '6-9',
      durationSec: 30,
      filterId: 'normal',
      musicTrackId: 'none',
      overlayText: '',
      moderationStatus: 'blocked',
      likesCount: 0,
      viewsCount: 0,
      isEducational: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    await setDoc(doc(db, 'families/owner-uid/videos/unassigned-video'), {
      ownerId: 'owner-uid',
      title: 'Unassigned',
      creatorName: 'KidTok',
      platform: 'lumiclip',
      sourceUrl: '',
      embedUrl: '',
      thumbnailUrl: '',
      category: 'Sciences',
      ageBracket: '6-9',
      durationSec: 30,
      filterId: 'normal',
      musicTrackId: 'none',
      overlayText: '',
      moderationStatus: 'approved',
      likesCount: 0,
      viewsCount: 0,
      isEducational: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    await setDoc(doc(db, 'families/owner-uid/memberships/child-device-uid'), {
      ownerId: 'owner-uid',
      familyId: 'owner-uid',
      profileId: 'child-profile',
      childUid: 'child-device-uid',
      deviceId: 'child-device-uid',
      deviceName: 'Tablet enfant',
      status: 'active',
      createdAt: new Date(),
      updatedAt: new Date(),
      revokedAt: null,
    });
    await setDoc(doc(db, 'families/owner-uid/memberships/revoked-child-uid'), {
      ownerId: 'owner-uid',
      familyId: 'owner-uid',
      profileId: 'child-profile',
      childUid: 'revoked-child-uid',
      deviceId: 'revoked-child-uid',
      deviceName: 'Ancienne tablette',
      status: 'revoked',
      createdAt: new Date(),
      updatedAt: new Date(),
      revokedAt: new Date(),
    });
  });
});

after(async () => {
  await testEnv.cleanup();
});

test('verified family owner can read its family and child profile', async () => {
  const db = testEnv.authenticatedContext('owner-uid', {
    email: 'parent@example.test',
    email_verified: true,
  }).firestore();

  await assertSucceeds(getDoc(doc(db, 'families/owner-uid')));
  await assertSucceeds(getDoc(doc(db, 'families/owner-uid/profiles/child-profile')));
  await assertSucceeds(
    getDocs(query(collection(db, 'families/owner-uid/profiles'), where('ownerId', '==', 'owner-uid'))),
  );
});

test('another verified account cannot read or enumerate a family', async () => {
  const db = testEnv.authenticatedContext('intruder-uid', {
    email: 'other@example.test',
    email_verified: true,
  }).firestore();

  await assertFails(getDoc(doc(db, 'families/owner-uid')));
  await assertFails(getDoc(doc(db, 'families/owner-uid/profiles/child-profile')));
  await assertFails(getDocs(collection(db, 'families/owner-uid/profiles')));
});

test('unauthenticated clients cannot read family data', async () => {
  const db = testEnv.unauthenticatedContext().firestore();

  await assertFails(getDoc(doc(db, 'families/owner-uid')));
  await assertFails(getDoc(doc(db, 'families/owner-uid/profiles/child-profile')));
});

test('active child can read only its own profile and membership, never family secrets', async () => {
  const db = testEnv.authenticatedContext('child-device-uid').firestore();

  await assertFails(getDoc(doc(db, 'families/owner-uid')));
  await assertSucceeds(getDoc(doc(db, 'families/owner-uid/profiles/child-profile')));
  await assertFails(getDoc(doc(db, 'families/owner-uid/profiles/other-child-profile')));
  await assertSucceeds(getDoc(doc(db, 'families/owner-uid/memberships/child-device-uid')));
  await assertFails(getDoc(doc(db, 'families/owner-uid/memberships/revoked-child-uid')));
});

test('active child reads only approved videos explicitly assigned to its profile', async () => {
  const db = testEnv.authenticatedContext('child-device-uid').firestore();

  await assertSucceeds(getDoc(doc(db, 'families/owner-uid/videos/approved-video')));
  await assertFails(getDoc(doc(db, 'families/owner-uid/videos/blocked-video')));
  await assertFails(getDoc(doc(db, 'families/owner-uid/videos/unassigned-video')));
  await assertSucceeds(getDocs(query(
    collection(db, 'families/owner-uid/videos'),
    where('ownerId', '==', 'owner-uid'),
    where('moderationStatus', '==', 'approved'),
    where(documentId(), 'in', ['approved-video']),
  )));
  await assertFails(getDocs(query(
    collection(db, 'families/owner-uid/videos'),
    where('ownerId', '==', 'owner-uid'),
    where('moderationStatus', '==', 'approved'),
  )));
});

test('revoked or unknown child devices cannot read profile or approved videos', async () => {
  const revokedDb = testEnv.authenticatedContext('revoked-child-uid').firestore();
  const unknownDb = testEnv.authenticatedContext('unknown-child-uid').firestore();

  await assertFails(getDoc(doc(revokedDb, 'families/owner-uid/profiles/child-profile')));
  await assertFails(getDoc(doc(revokedDb, 'families/owner-uid/videos/approved-video')));
  await assertFails(getDoc(doc(unknownDb, 'families/owner-uid/profiles/child-profile')));
});

test('child cannot alter parent settings or memberships, but can write its own device state and activity', async () => {
  const db = testEnv.authenticatedContext('child-device-uid').firestore();

  await assertFails(updateDoc(doc(db, 'families/owner-uid/profiles/child-profile'), { dailyLimitMinutes: 480 }));
  await assertFails(updateDoc(doc(db, 'families/owner-uid'), { parentalPinHash: 'stolen' }));
  await assertFails(updateDoc(doc(db, 'families/owner-uid/memberships/child-device-uid'), { status: 'revoked' }));
  await assertFails(updateDoc(doc(db, 'families/owner-uid/videos/approved-video'), { moderationStatus: 'blocked' }));

  await setDoc(doc(db, 'families/owner-uid/devices/child-device-uid'), {
    ownerId: 'owner-uid',
    deviceName: 'Tablet enfant',
    deviceType: 'tablet',
    lastVideoId: 'approved-video',
    lastVideoTitle: 'Approved',
    lastPositionSec: 12,
    lastActiveAt: serverTimestamp(),
  });

  await setDoc(doc(db, 'families/owner-uid/activityLogs/child-log-1'), {
    ownerId: 'owner-uid',
    profileId: 'child-profile',
    profileName: 'Child',
    videoId: 'approved-video',
    videoTitle: 'Approved',
    category: 'Sciences',
    deviceName: 'Tablet enfant',
    watchedSeconds: 12,
    completed: false,
    action: 'watch',
    createdAt: serverTimestamp(),
  });

  await assertFails(setDoc(doc(db, 'families/owner-uid/activityLogs/child-log-forged'), {
    ownerId: 'owner-uid',
    profileId: 'other-child-profile',
    profileName: 'Other child',
    videoId: 'approved-video',
    videoTitle: 'Approved',
    category: 'Sciences',
    deviceName: 'Tablet enfant',
    watchedSeconds: 12,
    completed: false,
    action: 'watch',
    createdAt: serverTimestamp(),
  }));
});

test('the app named Firestore database is explicitly mapped to the secured rules file', () => {
  const appConfig = JSON.parse(
    readFileSync(new URL('../firebase-applet-config.json', import.meta.url), 'utf8'),
  ) as { firestoreDatabaseId?: string };
  const firebaseConfig = JSON.parse(
    readFileSync(new URL('../firebase.json', import.meta.url), 'utf8'),
  ) as {
    firestore?: { database?: string; rules?: string } | { database?: string; rules?: string }[];
  };

  assert.ok(appConfig.firestoreDatabaseId, 'The app must declare its Firestore database ID.');
  const databaseConfigs = Array.isArray(firebaseConfig.firestore)
    ? firebaseConfig.firestore
    : firebaseConfig.firestore
      ? [firebaseConfig.firestore]
      : [];

  assert.ok(
    databaseConfigs.some(
      (entry) =>
        entry.database === appConfig.firestoreDatabaseId && entry.rules === 'firestore.rules',
    ),
    `Firestore database "${appConfig.firestoreDatabaseId}" must explicitly load firestore.rules.`,
  );
});
