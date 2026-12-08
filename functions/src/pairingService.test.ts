import assert from 'node:assert/strict';
import { initializeApp, deleteApp } from 'firebase-admin/app';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import { after, before, test } from 'node:test';
import {
  claimPairingInvite,
  createPairingInvite,
  hashPairingToken,
  PAIRING_INVITE_TTL_MS,
  PairingServiceError,
  revokeChildMembership,
} from './pairingService';

const databaseId = 'ai-studio-a3c2f37e-3e16-4f2f-9045-01d3826540b5';
const app = initializeApp({ projectId: 'demo-kidtok' }, 'kidtok-pairing-tests');
const db = getFirestore(app, databaseId);
let sequence = 0;

function ids() {
  sequence += 1;
  return { familyId: `family_${sequence}`, profileId: `child_${sequence}` };
}

async function seedFamily(familyId: string, profileId: string) {
  await db.doc(`families/${familyId}`).set({ ownerId: familyId });
  await db.doc(`families/${familyId}/profiles/${profileId}`).set({
    ownerId: familyId,
    role: 'child',
    name: 'Child',
  });
}

before(async () => {
  assert.ok(process.env.FIRESTORE_EMULATOR_HOST, 'Tests must run against Firestore Emulator.');
});

after(async () => {
  await deleteApp(app);
});

test('invite stores only the SHA-256 token hash and expires after ten minutes', async () => {
  const { familyId, profileId } = ids();
  await seedFamily(familyId, profileId);
  const token = 'A'.repeat(43);
  const now = 1_800_000_000_000;
  const result = await createPairingInvite(db, familyId, profileId, now, token);
  const invite = await db.doc(`families/${familyId}/pairingInvites/${hashPairingToken(token)}`).get();

  assert.equal(result.token, token);
  assert.equal(result.expiresAtMs, now + PAIRING_INVITE_TTL_MS);
  assert.equal(invite.get('tokenHash'), hashPairingToken(token));
  assert.equal(invite.get('status'), 'pending');
  assert.ok(!JSON.stringify(invite.data()).includes(token));
  assert.ok(invite.get('expiresAt') instanceof Timestamp);
});

test('claim atomically creates a membership and rejects token replay', async () => {
  const { familyId, profileId } = ids();
  await seedFamily(familyId, profileId);
  const invite = await createPairingInvite(db, familyId, profileId);
  const claimed = await claimPairingInvite(db, familyId, 'child_uid_1', invite.token, 'Tablet enfant');

  assert.deepEqual(claimed, {
    familyId,
    profileId,
    childUid: 'child_uid_1',
    deviceId: 'child_uid_1',
  });
  const membership = await db.doc(`families/${familyId}/memberships/child_uid_1`).get();
  assert.equal(membership.get('status'), 'active');
  assert.equal(membership.get('profileId'), profileId);
  await assert.rejects(
    claimPairingInvite(db, familyId, 'child_uid_2', invite.token, 'Second device'),
    (error: unknown) => error instanceof PairingServiceError && error.code === 'failed-precondition',
  );
});

test('expired invitation cannot be claimed', async () => {
  const { familyId, profileId } = ids();
  await seedFamily(familyId, profileId);
  const now = 1_800_000_000_000;
  const invite = await createPairingInvite(db, familyId, profileId, now);
  await assert.rejects(
    claimPairingInvite(db, familyId, 'child_uid_expired', invite.token, 'Tablet', now + PAIRING_INVITE_TTL_MS + 1),
    (error: unknown) => error instanceof PairingServiceError && error.code === 'failed-precondition',
  );
});

test('concurrent claims of one invitation have exactly one winner', async () => {
  const { familyId, profileId } = ids();
  await seedFamily(familyId, profileId);
  const invite = await createPairingInvite(db, familyId, profileId);
  const outcomes = await Promise.allSettled([
    claimPairingInvite(db, familyId, 'child_uid_race_a', invite.token, 'Device A'),
    claimPairingInvite(db, familyId, 'child_uid_race_b', invite.token, 'Device B'),
  ]);

  assert.equal(outcomes.filter((item) => item.status === 'fulfilled').length, 1);
  assert.equal(outcomes.filter((item) => item.status === 'rejected').length, 1);
  const inviteDoc = await db.doc(`families/${familyId}/pairingInvites/${hashPairingToken(invite.token)}`).get();
  assert.ok(['child_uid_race_a', 'child_uid_race_b'].includes(inviteDoc.get('claimedByUid')));
});

test('parent can revoke an active child membership and a second revoke is rejected', async () => {
  const { familyId, profileId } = ids();
  await seedFamily(familyId, profileId);
  const invite = await createPairingInvite(db, familyId, profileId);
  await claimPairingInvite(db, familyId, 'child_uid_revoke', invite.token, 'Tablet');
  await revokeChildMembership(db, familyId, profileId, 'child_uid_revoke');

  const membership = await db.doc(`families/${familyId}/memberships/child_uid_revoke`).get();
  assert.equal(membership.get('status'), 'revoked');
  assert.ok(membership.get('revokedAt') instanceof Timestamp);
  await assert.rejects(
    revokeChildMembership(db, familyId, profileId, 'child_uid_revoke'),
    (error: unknown) => error instanceof PairingServiceError && error.code === 'failed-precondition',
  );
});
