import { createRemoteJWKSet, jwtVerify } from "npm:jose@5.9.6";
import { createClient } from "npm:@supabase/supabase-js@2.49.8";

const FIREBASE_PROJECT_ID = "kidtok-1a2a6";
const FIREBASE_ISSUER = `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`;
const FIREBASE_JWKS = createRemoteJWKSet(new URL(
  "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com",
));
const admin = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false, autoRefreshToken: false } },
);
const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE, OPTIONS",
  "Content-Type": "application/json; charset=utf-8",
};
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers });

async function verifyFirebaseToken(req: Request): Promise<string> {
  const match = (req.headers.get("authorization") ?? "").match(/^Bearer\s+(.+)$/i);
  if (!match) throw new Error("UNAUTHORIZED");
  const { payload } = await jwtVerify(match[1], FIREBASE_JWKS, {
    issuer: FIREBASE_ISSUER,
    audience: FIREBASE_PROJECT_ID,
    algorithms: ["RS256"],
  });
  if (typeof payload.sub !== "string" || payload.sub.length < 1 || payload.sub.length > 128) {
    throw new Error("UNAUTHORIZED");
  }
  return payload.sub;
}

const str = (v: unknown, max: number, required = false): string | null => {
  if (v === undefined || v === null) return required ? null : "";
  if (typeof v !== "string") return null;
  const s = v.trim();
  return (required ? s.length > 0 : true) && s.length <= max ? s : null;
};

function normalize(input: Record<string, unknown>) {
  const platform = input.platform;
  const age = input.ageBracket ?? "10-13";
  const status = input.moderationStatus ?? "pending";
  const nature = input.contentNature ?? (input.isEducational === true ? "educatif" : "divertissant");
  const translations = input.translations ?? {};
  const levels = input.schoolLevels ?? [];
  if (!["lumiclip","youtube","tiktok","instagram","facebook","snapchat"].includes(String(platform))) return null;
  if (!["6-9","10-13","14-17"].includes(String(age))) return null;
  if (!["approved","pending","blocked"].includes(String(status))) return null;
  if (!["educatif","divertissant","mixte"].includes(String(nature))) return null;
  if (!translations || typeof translations !== "object" || Array.isArray(translations)) return null;
  if (!Array.isArray(levels) || levels.length > 12 || levels.some(v => typeof v !== "string")) return null;
  const title = str(input.title, 140, true), sourceUrl = str(input.sourceUrl, 500, true);
  const creator = str(input.creatorName ?? "", 60), embed = str(input.embedUrl ?? "", 500);
  const thumbnail = str(input.thumbnailUrl ?? "", 500), description = str(input.description, 280);
  const category = str(input.category ?? "Sciences", 40, true);
  const filter = str(input.filterId ?? "normal", 30, true), music = str(input.musicTrackId ?? "none", 40, true);
  const overlay = str(input.overlayText ?? "", 100), theme = str(input.sceneTheme ?? "studio", 30, true);
  const duration = Number(input.durationSec ?? 30);
  if ([title,sourceUrl,creator,embed,thumbnail,category,filter,music,overlay,theme].some(v => v === null)) return null;
  if (!Number.isInteger(duration) || duration < 3 || duration > 600 || !/^https:\/\//i.test(sourceUrl!)) return null;
  return {
    title, description: description || null, translations, creator_name: creator, platform,
    source_url: sourceUrl, embed_url: embed, thumbnail_url: thumbnail, category,
    age_bracket: age, school_levels: levels, duration_sec: duration, filter_id: filter,
    music_track_id: music, overlay_text: overlay, moderation_status: status,
    is_educational: input.isEducational === true, content_nature: nature, scene_theme: theme,
  };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  try {
    // Supabase JWT verification is disabled for this endpoint because callers use Firebase Auth.
    // Firebase signature, issuer, audience and expiry are verified here with Google's public JWKS.
    const ownerUid = await verifyFirebaseToken(req);
    const url = new URL(req.url), id = url.searchParams.get("id");
    if (req.method === "GET") {
      const limit = Math.min(60, Math.max(1, Number(url.searchParams.get("limit") ?? 60) || 60));
      let q = admin.from("kidtok_videos").select("*").eq("family_owner_uid", ownerUid)
        .order("created_at", { ascending: false }).limit(limit);
      if (id) q = q.eq("id", id);
      const { data, error } = await q;
      if (error) return json(500, { error: "DATABASE_ERROR" });
      return json(200, { videos: data ?? [] });
    }
    if (req.method === "POST") {
      const body = await req.json().catch(() => null);
      if (!body || typeof body !== "object" || Array.isArray(body)) return json(400, { error: "INVALID_BODY" });
      const video = normalize(body);
      const videoId = str(body.id ?? crypto.randomUUID(), 64, true);
      if (!video || !videoId) return json(422, { error: "INVALID_VIDEO" });
      const { data, error } = await admin.from("kidtok_videos")
        .insert({ id: videoId, family_owner_uid: ownerUid, ...video }).select().single();
      if (error) return json(error.code === "23505" ? 409 : 500, { error: error.code === "23505" ? "VIDEO_EXISTS" : "DATABASE_ERROR" });
      return json(201, { video: data });
    }
    if (req.method === "PATCH") {
      if (!id) return json(400, { error: "ID_REQUIRED" });
      const body = await req.json().catch(() => null);
      if (!body || typeof body !== "object" || Array.isArray(body)) return json(400, { error: "INVALID_BODY" });
      const allowed = ["title","description","translations","creator_name","platform","source_url","embed_url","thumbnail_url","category","age_bracket","school_levels","duration_sec","filter_id","music_track_id","overlay_text","moderation_status","is_educational","content_nature","scene_theme","likes_count","views_count"];
      const patch: Record<string, unknown> = {};
      for (const key of allowed) if (key in body) patch[key] = body[key];
      if (!Object.keys(patch).length) return json(400, { error: "EMPTY_PATCH" });
      if ("source_url" in patch && (typeof patch.source_url !== "string" || !/^https:\/\//i.test(patch.source_url))) return json(422, { error: "INVALID_SOURCE_URL" });
      if ("moderation_status" in patch && !["approved","pending","blocked"].includes(String(patch.moderation_status))) return json(422, { error: "INVALID_STATUS" });
      if ("age_bracket" in patch && !["6-9","10-13","14-17"].includes(String(patch.age_bracket))) return json(422, { error: "INVALID_AGE_BRACKET" });
      if ("platform" in patch && !["lumiclip","youtube","tiktok","instagram","facebook","snapchat"].includes(String(patch.platform))) return json(422, { error: "INVALID_PLATFORM" });
      patch.updated_at = new Date().toISOString();
      const { data, error } = await admin.from("kidtok_videos").update(patch)
        .eq("id", id).eq("family_owner_uid", ownerUid).select().maybeSingle();
      if (error) return json(500, { error: "DATABASE_ERROR" });
      if (!data) return json(404, { error: "NOT_FOUND" });
      return json(200, { video: data });
    }
    if (req.method === "DELETE") {
      if (!id) return json(400, { error: "ID_REQUIRED" });
      const { data, error } = await admin.from("kidtok_videos").delete()
        .eq("id", id).eq("family_owner_uid", ownerUid).select("id").maybeSingle();
      if (error) return json(500, { error: "DATABASE_ERROR" });
      if (!data) return json(404, { error: "NOT_FOUND" });
      return json(200, { deleted: true, id });
    }
    return json(405, { error: "METHOD_NOT_ALLOWED" });
  } catch (error) {
    if (error instanceof Error && error.message === "UNAUTHORIZED") return json(401, { error: "UNAUTHORIZED" });
    return json(500, { error: "INTERNAL_ERROR" });
  }
});
