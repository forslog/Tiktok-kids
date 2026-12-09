import { createRemoteJWKSet, jwtVerify } from "npm:jose@5.9.6";
import { createClient } from "npm:@supabase/supabase-js@2.49.8";

const FIREBASE_PROJECT_ID = "kidtok-1a2a6";
const JWKS = createRemoteJWKSet(new URL("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"));
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json; charset=utf-8",
};
const reply = (status: number, data: unknown) => new Response(JSON.stringify(data), { status, headers });
const str = (v: unknown, max: number, required = false): string | null => {
  if (typeof v !== "string") return required ? null : "";
  const s = v.trim();
  return s.length <= max && (!required || s.length > 0) ? s : null;
};
async function uidFrom(req: Request): Promise<string> {
  const token = (req.headers.get("authorization") ?? "").match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) throw new Error("UNAUTHORIZED");
  const { payload } = await jwtVerify(token, JWKS, {
    issuer: `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`,
    audience: FIREBASE_PROJECT_ID, algorithms: ["RS256"],
  });
  if (typeof payload.sub !== "string" || !payload.sub || payload.sub.length > 128) throw new Error("UNAUTHORIZED");
  return payload.sub;
}
async function membership(uid: string) {
  const { data, error } = await db.from("kidtok_memberships").select("family_id,profile_id,status,device_name").eq("child_uid",uid).maybeSingle();
  if (error) throw new Error("DATABASE_ERROR");
  return data?.status === "active" ? data : null;
}
async function parentFamily(uid: string) {
  const { data, error } = await db.from("kidtok_families").select("*").eq("owner_uid",uid).maybeSingle();
  if (error) throw new Error("DATABASE_ERROR");
  return data;
}
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  try {
    if (req.method !== "POST") return reply(405,{error:"METHOD_NOT_ALLOWED"});
    const uid = await uidFrom(req);
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object" || Array.isArray(body) || typeof body.action !== "string") return reply(400,{error:"INVALID_BODY"});
    const action = body.action;

    if (action === "bootstrap") {
      const familyName = str(body.familyName ?? "Famille KidTok",80,true);
      if (!familyName) return reply(422,{error:"INVALID_FAMILY_NAME"});
      let family = await parentFamily(uid);
      if (!family) {
        const { data, error } = await db.from("kidtok_families").insert({
          id:uid, owner_uid:uid, family_name:familyName, active_profile_id:null,
        }).select().single();
        if (error) return reply(500,{error:"FAMILY_CREATE_FAILED"});
        family = data;
      }
      return reply(200,{family});
    }

    if (action === "snapshot") {
      const familyId = str(body.familyId,128,true);
      if (!familyId) return reply(422,{error:"INVALID_FAMILY"});
      const owner = await parentFamily(uid);
      const member = owner?.id === familyId ? null : await membership(uid);
      if (owner?.id !== familyId && member?.family_id !== familyId) return reply(403,{error:"FAMILY_ACCESS_DENIED"});
      const [{data:family,error:fe},{data:profiles,error:pe},{data:videos,error:ve},{data:comments,error:ce},{data:logs,error:le},{data:devices,error:de}] = await Promise.all([
        db.from("kidtok_families").select("*").eq("id",familyId).single(),
        db.from("kidtok_profiles").select("*").eq("family_id",familyId).order("created_at"),
        db.from("kidtok_videos").select("*").eq("family_owner_uid",familyId).order("created_at",{ascending:false}).limit(60),
        db.from("kidtok_comments").select("*").eq("family_id",familyId).order("created_at",{ascending:false}).limit(80),
        db.from("kidtok_activity_logs").select("*").eq("family_id",familyId).order("created_at",{ascending:false}).limit(100),
        db.from("kidtok_devices").select("*").eq("family_id",familyId).order("last_active_at",{ascending:false}).limit(10),
      ]);
      if (fe||pe||ve||ce||le||de||!family) return reply(500,{error:"SNAPSHOT_FAILED"});
      if (member) {
        const profile = profiles.find(p=>p.id===member.profile_id && p.role==="child");
        if (!profile) return reply(403,{error:"PROFILE_ACCESS_DENIED"});
        const allowed = new Set(Array.isArray(profile.approved_video_ids)?profile.approved_video_ids:[]);
        return reply(200,{
          family:{id:family.id,family_name:family.family_name,strict_whitelist_mode:family.strict_whitelist_mode,active_profile_id:profile.id,pin_status:"unset"},
          profiles:[profile],
          videos:(videos??[]).filter(v=>allowed.has(v.id) && v.moderation_status==="approved"),
          comments:(comments??[]).filter(c=>c.moderation_status==="approved" && allowed.has(c.video_id)),
          logs:(logs??[]).filter(l=>l.profile_id===profile.id),
          devices:(devices??[]).filter(d=>d.device_name===member.device_name),
        });
      }
      return reply(200,{family,profiles:profiles??[],videos:videos??[],comments:comments??[],logs:logs??[],devices:devices??[]});
    }

    const familyId = str(body.familyId,128,true);
    if (!familyId) return reply(422,{error:"INVALID_FAMILY"});
    const owner = await parentFamily(uid);
    const isOwner = owner?.id === familyId;
    const member = isOwner ? null : await membership(uid);
    if (!isOwner && member?.family_id !== familyId) return reply(403,{error:"FAMILY_ACCESS_DENIED"});

    if (action === "save_family_meta") {
      if (!isOwner) return reply(403,{error:"PARENT_REQUIRED"});
      const patch:Record<string,unknown>={updated_at:new Date().toISOString()};
      if (typeof body.strictWhitelistMode==="boolean") patch.strict_whitelist_mode=body.strictWhitelistMode;
      if (typeof body.activeProfileId==="string") patch.active_profile_id=body.activeProfileId;
      if (typeof body.parentalPinHash==="string" && body.parentalPinHash.length<=128) patch.parental_pin_hash=body.parentalPinHash;
      if (["unset","active","deleted"].includes(body.pinStatus)) patch.pin_status=body.pinStatus;
      const {data,error}=await db.from("kidtok_families").update(patch).eq("id",familyId).select().single();
      if(error)return reply(500,{error:"FAMILY_UPDATE_FAILED"});
      return reply(200,{family:data});
    }

    if (action === "save_profile") {
      if (!isOwner) return reply(403,{error:"PARENT_REQUIRED"});
      const p=body.profile;
      if(!p||typeof p!=="object"||!str(p.id,64,true)||!str(p.name,50,true)||!["parent","child"].includes(p.role)||!["6-9","10-13","14-17","18+"].includes(p.ageBracket))return reply(422,{error:"INVALID_PROFILE"});
      const row={
        id:p.id,family_id:familyId,name:p.name.trim(),role:p.role,age_bracket:p.ageBracket,
        child_age:Number.isInteger(p.childAge)?Math.max(3,Math.min(18,p.childAge)):null,
        school_level:typeof p.schoolLevel==="string"?p.schoolLevel:null,
        allowed_categories:Array.isArray(p.allowedCategories)?p.allowedCategories.filter((x:unknown)=>typeof x==="string").slice(0,10):[],
        daily_limit_minutes:Math.max(1,Math.min(480,Number(p.dailyLimitMinutes)||30)),
        theme_limits_minutes:p.themeLimitsMinutes&&typeof p.themeLimitsMinutes==="object"?p.themeLimitsMinutes:{},
        manual_app_locked:p.manualAppLocked===true,limit_reset_at_ms:Number(p.limitResetAtMs)||0,
        bedtime_hour:str(p.bedtimeHour,10)||"20:30",avatar_color:str(p.avatarColor,20)||"#2563EB",
        approved_video_ids:Array.isArray(p.approvedVideoIds)?p.approvedVideoIds.filter((x:unknown)=>typeof x==="string").slice(0,100):[],
        updated_at:new Date().toISOString(),
      };
      const {data,error}=await db.from("kidtok_profiles").upsert(row,{onConflict:"family_id,id"}).select().single();
      if(error)return reply(500,{error:"PROFILE_SAVE_FAILED"});
      return reply(200,{profile:data});
    }

    if (action === "create_activity") {
      const l=body.log;
      if(!l||typeof l!=="object")return reply(422,{error:"INVALID_LOG"});
      if(member && (l.profileId!==member.profile_id || l.deviceName!==member.device_name))return reply(403,{error:"PROFILE_ACCESS_DENIED"});
      if(!isOwner && !member)return reply(403,{error:"FAMILY_ACCESS_DENIED"});
      const row={id:str(l.id,64,true)??crypto.randomUUID(),family_id:familyId,profile_id:str(l.profileId,64,true),
        profile_name:str(l.profileName,50,true),video_id:str(l.videoId,64,true),video_title:str(l.videoTitle,140,true),
        category:str(l.category,40,true),device_name:str(l.deviceName,60,true),watched_seconds:Math.max(0,Math.min(36000,Number(l.watchedSeconds)||0)),
        completed:l.completed===true,action:["watch","like","comment","report","moderation"].includes(l.action)?l.action:"watch",
        details:str(l.details,240)||null};
      if(Object.values(row).some(v=>v===null))return reply(422,{error:"INVALID_LOG"});
      const {data,error}=await db.from("kidtok_activity_logs").insert(row).select().single();
      if(error)return reply(500,{error:"LOG_CREATE_FAILED"});
      return reply(201,{log:data});
    }

    if (action === "upsert_device") {
      const d=body.device;
      if(!d||typeof d!=="object")return reply(422,{error:"INVALID_DEVICE"});
      if(member && d.deviceName!==member.device_name)return reply(403,{error:"DEVICE_ACCESS_DENIED"});
      if(!isOwner && !member)return reply(403,{error:"FAMILY_ACCESS_DENIED"});
      const row={id:str(d.id,64,true),family_id:familyId,device_name:str(d.deviceName,60,true),
        device_type:["desktop","tablet","mobile"].includes(d.deviceType)?d.deviceType:"mobile",
        last_video_id:str(d.lastVideoId,64)||"",last_video_title:str(d.lastVideoTitle,140)||"",
        last_position_sec:Math.max(0,Math.min(36000,Number(d.lastPositionSec)||0)),last_active_at:new Date().toISOString()};
      if(Object.values(row).some(v=>v===null))return reply(422,{error:"INVALID_DEVICE"});
      const {data,error}=await db.from("kidtok_devices").upsert(row).select().single();
      if(error)return reply(500,{error:"DEVICE_SAVE_FAILED"});
      return reply(200,{device:data});
    }

    if (action === "create_comment") {
      const c=body.comment;
      if(!c||typeof c!=="object")return reply(422,{error:"INVALID_COMMENT"});
      if(member && c.authorProfileId!==member.profile_id)return reply(403,{error:"PROFILE_ACCESS_DENIED"});
      if(!isOwner && !member)return reply(403,{error:"FAMILY_ACCESS_DENIED"});
      const row={id:str(c.id,64,true)??crypto.randomUUID(),family_id:familyId,video_id:str(c.videoId,64,true),
        author_profile_id:str(c.authorProfileId,64,true),author_name:str(c.authorName,50,true),
        body:str(c.text,240,true),moderation_status:"approved"};
      if(Object.values(row).some(v=>v===null))return reply(422,{error:"INVALID_COMMENT"});
      const {data,error}=await db.from("kidtok_comments").insert(row).select().single();
      if(error)return reply(500,{error:"COMMENT_CREATE_FAILED"});
      return reply(201,{comment:data});
    }

    return reply(400,{error:"UNKNOWN_ACTION"});
  } catch(error) {
    if(error instanceof Error && error.message==="UNAUTHORIZED")return reply(401,{error:"UNAUTHORIZED"});
    return reply(500,{error:"INTERNAL_ERROR"});
  }
});
