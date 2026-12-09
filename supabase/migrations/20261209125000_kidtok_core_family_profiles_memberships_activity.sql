-- KidTok core relational model. Firebase Auth remains the identity provider.
-- All client access is mediated by Edge Functions which verify Firebase ID tokens.
create table if not exists public.kidtok_families (
  id text primary key, owner_uid text not null unique,
  family_name text not null default 'Famille KidTok' check (char_length(family_name) between 1 and 80),
  parental_pin_hash text not null default '',
  pin_status text not null default 'unset' check (pin_status in ('unset','active','deleted')),
  strict_whitelist_mode boolean not null default false, active_profile_id text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.kidtok_profiles (
  id text not null, family_id text not null references public.kidtok_families(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 50), role text not null check (role in ('parent','child')),
  age_bracket text not null check (age_bracket in ('6-9','10-13','14-17','18+')),
  child_age smallint check (child_age is null or child_age between 3 and 18), school_level text,
  allowed_categories text[] not null default '{}', daily_limit_minutes smallint not null default 30 check (daily_limit_minutes between 1 and 480),
  theme_limits_minutes jsonb not null default '{}'::jsonb check (jsonb_typeof(theme_limits_minutes)='object'),
  manual_app_locked boolean not null default false, limit_reset_at_ms bigint not null default 0 check (limit_reset_at_ms >= 0),
  bedtime_hour text not null default '20:30', avatar_color text not null default '#2563EB',
  approved_video_ids text[] not null default '{}', created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(), primary key (family_id,id)
);
create index if not exists kidtok_profiles_family_role_idx on public.kidtok_profiles(family_id,role);
create table if not exists public.kidtok_memberships (
  child_uid text primary key, family_id text not null references public.kidtok_families(id) on delete cascade,
  profile_id text not null, status text not null default 'active' check (status in ('pending','active','revoked')),
  device_name text not null default '', created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  foreign key (family_id,profile_id) references public.kidtok_profiles(family_id,id) on delete cascade
);
create index if not exists kidtok_memberships_family_idx on public.kidtok_memberships(family_id,status);
create table if not exists public.kidtok_comments (
  id text primary key, family_id text not null references public.kidtok_families(id) on delete cascade,
  video_id text not null, author_profile_id text not null,
  author_name text not null check (char_length(author_name) between 1 and 50),
  body text not null check (char_length(body) between 1 and 240),
  moderation_status text not null default 'approved' check (moderation_status in ('approved','blocked')),
  created_at timestamptz not null default now(),
  foreign key (family_id,author_profile_id) references public.kidtok_profiles(family_id,id)
);
create index if not exists kidtok_comments_family_created_idx on public.kidtok_comments(family_id,created_at desc);
create table if not exists public.kidtok_activity_logs (
  id text primary key, family_id text not null references public.kidtok_families(id) on delete cascade,
  profile_id text not null, profile_name text not null, video_id text not null, video_title text not null,
  category text not null, device_name text not null,
  watched_seconds integer not null default 0 check (watched_seconds between 0 and 36000),
  completed boolean not null default false, action text not null check (action in ('watch','like','comment','report','moderation')),
  details text, created_at timestamptz not null default now(),
  foreign key (family_id,profile_id) references public.kidtok_profiles(family_id,id)
);
create index if not exists kidtok_activity_logs_family_created_idx on public.kidtok_activity_logs(family_id,created_at desc);
create table if not exists public.kidtok_devices (
  id text primary key, family_id text not null references public.kidtok_families(id) on delete cascade,
  device_name text not null, device_type text not null check (device_type in ('desktop','tablet','mobile')),
  last_video_id text not null default '', last_video_title text not null default '',
  last_position_sec integer not null default 0 check (last_position_sec between 0 and 36000),
  last_active_at timestamptz not null default now()
);
create index if not exists kidtok_devices_family_active_idx on public.kidtok_devices(family_id,last_active_at desc);
create table if not exists public.kidtok_pairing_invites (
  id text primary key, family_id text not null references public.kidtok_families(id) on delete cascade,
  profile_id text not null, code_hash text not null, expires_at timestamptz not null,
  claimed_by_uid text, claimed_device_name text, claimed_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (family_id,profile_id) references public.kidtok_profiles(family_id,id)
);
create index if not exists kidtok_pairing_invites_expiry_idx on public.kidtok_pairing_invites(expires_at);
do $$
declare t text;
begin
  foreach t in array array['kidtok_families','kidtok_profiles','kidtok_memberships','kidtok_comments','kidtok_activity_logs','kidtok_devices','kidtok_pairing_invites','kidtok_videos']
  loop
    execute format('alter table public.%I enable row level security',t);
    execute format('alter table public.%I force row level security',t);
    execute format('revoke all on public.%I from anon, authenticated',t);
    execute format('grant all on public.%I to service_role',t);
  end loop;
end $$;
