# Security Specification & Invariants

## 1. Data Invariants
1. Every family space (`/families/{familyId}`) and all nested subcollections (`profiles`, `videos`, `comments`, `activityLogs`, `devices`) belong strictly to the authenticated, email-verified user (`request.auth.uid == familyId` and `data.ownerId == request.auth.uid`).
2. `ownerId` and `createdAt` are immutable after document creation.
3. All `createdAt`, `updatedAt`, and `lastActiveAt` fields must equal `request.time`.
4. All strings enforce explicit `.size()` bounds and arrays (`allowedCategories`, `approvedVideoIds`) enforce `.size()` ceilings (`<= 10` and `<= 100`).
5. No shadow/ghost fields are permitted (`keys().hasAll(...)` + `keys().hasOnly(...)` on create, `affectedKeys().hasOnly(...)` on update).

## 2. Adversarial Payloads ("Dirty Dozen")
1. **Cross-tenant read**: User B attempts `get` on `/families/userA/profiles/leo` -> DENIED.
2. **Blanket collection list**: Unauthenticated or non-owner user attempts `list` on `/families/userA/videos` -> DENIED.
3. **Identity spoofing on create**: User A creates a video in `/families/userA/videos/v1` with `ownerId: "userB"` -> DENIED.
4. **Shadow field injection**: User A creates a profile with extra field `isSuperAdmin: true` -> DENIED.
5. **Unverified email bypass**: User with `email_verified: false` attempts write -> DENIED.
6. **ID poisoning**: User A creates document with 500-char ID or invalid characters `../admin` -> DENIED by `isValidId()`.
7. **Timestamp forgery**: User A sets `createdAt` to a client timestamp in the past -> DENIED (`createdAt == request.time`).
8. **Immutable field tampering**: User A updates `ownerId` or `createdAt` on an existing video -> DENIED.
9. **Oversized string DoS**: User A sets `title` to 5,000 characters -> DENIED (`size() <= 140`).
10. **Oversized array DoS**: User A sets `approvedVideoIds` to 200 items -> DENIED (`size() <= 100`).
11. **Invalid enum value**: User A sets `moderationStatus: "bypass"` -> DENIED.
12. **Terminal moderation lock**: Once a comment is `moderationStatus: "blocked"`, non-admin update to `"approved"` -> DENIED.
