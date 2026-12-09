-- KidTok video metadata storage. Media files remain hosted by their source platforms.
create table if not exists public.kidtok_videos (
  id text primary key,
  family_owner_uid text not null,
  title text not null check (char_length(title) between 1 and 140),
  description text check (description is null or char_length(description) <= 280),
  translations jsonb not null default '{}'::jsonb check (jsonb_typeof(translations) = 'object'),
  creator_name text not null default '' check (char_length(creator_name) <= 60),
  platform text not null check (platform in ('lumiclip','youtube','tiktok','instagram','facebook','snapchat')),
  source_url text not null check (char_length(source_url) <= 500),
  embed_url text not null default '' check (char_length(embed_url) <= 500),
  thumbnail_url text not null default '' check (char_length(thumbnail_url) <= 500),
  category text not null default 'Sciences' check (char_length(category) between 1 and 40),
  age_bracket text not null default '10-13' check (age_bracket in ('6-9','10-13','14-17')),
  school_levels jsonb not null default '[]'::jsonb check (jsonb_typeof(school_levels) = 'array'),
  duration_sec integer not null default 30 check (duration_sec between 3 and 600),
  filter_id text not null default 'normal' check (char_length(filter_id) between 1 and 30),
  music_track_id text not null default 'none' check (char_length(music_track_id) between 1 and 40),
  overlay_text text not null default '' check (char_length(overlay_text) <= 100),
  moderation_status text not null default 'pending' check (moderation_status in ('approved','pending','blocked')),
  likes_count bigint not null default 0 check (likes_count >= 0),
  views_count bigint not null default 0 check (views_count >= 0),
  is_educational boolean not null default false,
  content_nature text not null default 'divertissant' check (content_nature in ('educatif','divertissant','mixte')),
  scene_theme text not null default 'studio' check (char_length(scene_theme) <= 30),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists kidtok_videos_family_created_idx
  on public.kidtok_videos (family_owner_uid, created_at desc);
create index if not exists kidtok_videos_family_status_idx
  on public.kidtok_videos (family_owner_uid, moderation_status);
alter table public.kidtok_videos enable row level security;
alter table public.kidtok_videos force row level security;
revoke all on public.kidtok_videos from anon, authenticated;
grant all on public.kidtok_videos to service_role;
