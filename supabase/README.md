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
