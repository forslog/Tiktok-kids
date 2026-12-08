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
  getDoc,
  getDocs,
  query,
  setDoc,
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
      approvedVideoIds: [],
      createdAt: new Date(),
      updatedAt: new Date(),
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

test('anonymous child identity is denied until an explicit membership model exists', async () => {
  const db = testEnv.authenticatedContext('child-device-uid').firestore();

  await assertFails(getDoc(doc(db, 'families/owner-uid')));
  await assertFails(getDoc(doc(db, 'families/owner-uid/profiles/child-profile')));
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
