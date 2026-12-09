# KidTok Supabase backend

Project: `Moi` (`hhltowcucljybgdmjpot`, eu-west-1).

## Current scope
- `kidtok_videos` stores video URLs and metadata only. No media upload/storage.
- RLS is enabled and forced. `anon` and `authenticated` have no table privileges; the Edge Function uses the server-side service role after verifying Firebase ID tokens.
- `kidtok-videos` supports parent-owner GET/POST/PATCH/DELETE. The Firebase project ID is `kidtok-1a2a6`.
- Link parsing/resolution remains on the phone. The function does not fetch, scrape, resolve or download third-party video URLs.

## Important integration boundary
The app still uses Firestore for family profiles, child memberships and approvedVideoIds. This function currently authorizes the Firebase UID as the family owner only. It is not yet a replacement for the child feed or the Firestore realtime subscriptions. Do not switch app reads/writes to this endpoint until the family-child authorization mapping and client adapter are implemented and tested.

## Deployment
The migration and function source are versioned here. The deployed function has Supabase JWT verification disabled intentionally because it validates Firebase JWTs itself (Google Secure Token JWKS, issuer, audience, signature and expiry). Never put the Supabase service role key in the mobile app.

## Core data model (migration 20261209125000)
- `kidtok_families`: family ownership and parental settings.
- `kidtok_profiles`: parent/child profiles and approved video IDs.
- `kidtok_memberships`: Firebase child UID to family/profile membership.
- `kidtok_videos`: external video URLs and metadata only.
- `kidtok_comments`, `kidtok_activity_logs`, `kidtok_devices`: family activity.
- `kidtok_pairing_invites`: hashed pairing-code records and expiry/claim state.

## Edge Functions
- `kidtok-videos`: owner video CRUD.
- `kidtok-family`: Firebase-token-verified family bootstrap, family snapshot, profile writes, activity, device and comment operations. Child snapshots are restricted to the active membership profile and that profile's approved video IDs.

All tables have RLS enabled and forced. Direct `anon`/`authenticated` table privileges are revoked; requests are mediated through these Edge Functions. Edge Functions validate Firebase Secure Token JWTs against the configured Firebase project. The Supabase service-role key is server-side only.

## Not yet migrated in the app
The existing React app still subscribes to Firestore in `src/services/firestoreSync.ts`. These Supabase functions and tables are deployed infrastructure, not a completed client migration. Pairing invite creation/claim and Realtime subscriptions still require implementation and tests before disabling Firestore.
