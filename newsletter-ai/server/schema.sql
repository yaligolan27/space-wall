-- The server of "השבוע בבינה": who the readers are, where each one stopped and what they kept, and the week's raw
-- headlines from the sources. A Supabase project of its own (hashavua-babina), apart from the wall's.
--
-- The site calls two of the functions here and nothing else:
--   sync(mine)   a signed-in reader's places and marks, both ways          pulse()   how the week's collecting goes, for everyone
-- The two Edge Functions beside this file use the rest: account (signing up, Google, leaving) and collect (reading the
-- sources, and clearing away old headlines). Nothing in this file ever takes anything away from the database.
-- This file is the whole of it, and can be run again. Changes go in as migrations with the same text.

create extension if not exists pgcrypto with schema extensions;
create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron;

-- Nothing in "public" is open unless a grant below says so.
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on functions from anon, authenticated;
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- ---- the readers ----------------------------------------------------------------------------------------------
create table if not exists public.readers (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null default '' check (char_length(name) <= 40),
  at timestamptz not null default now()
);
-- Where a reader stopped in an issue: the story on the screen, and whether they got to the end.
create table if not exists public.places (
  reader uuid not null references auth.users (id) on delete cascade,
  issue date not null,
  story text not null check (story ~ '^[a-z0-9-]{1,40}$'),
  done boolean not null default false,
  at timestamptz not null default now(),
  primary key (reader, issue)
);
-- Stories a reader opened (read) or put aside (kept). A mark that was taken off stays as here = false, so it goes off
-- on the reader's other devices too.
create table if not exists public.marks (
  reader uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('read', 'kept')),
  issue date not null,
  story text not null check (story ~ '^[a-z0-9-]{1,40}$'),
  here boolean not null default true,
  at timestamptz not null default now(),
  primary key (reader, kind, issue, story)
);
alter table public.readers enable row level security;
alter table public.places enable row level security;
alter table public.marks enable row level security;
revoke all on public.readers, public.places, public.marks from anon, authenticated;
grant select, insert, update on public.readers, public.places, public.marks to authenticated;
do $$ begin
  if not exists (select from pg_catalog.pg_policies where schemaname = 'public' and policyname = 'a reader''s own') then
    create policy "a reader's own" on public.readers for all to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));
    create policy "a reader's own" on public.places for all to authenticated using (reader = (select auth.uid())) with check (reader = (select auth.uid()));
    create policy "a reader's own" on public.marks for all to authenticated using (reader = (select auth.uid())) with check (reader = (select auth.uid()));
  end if;
end $$;

-- Takes what changed on this device, keeps whatever is newer, and gives everything back. An entry that makes no sense is
-- passed over, so one bad entry on a phone never stops the rest. The end of an issue, once reached, stays reached.
create or replace function public.sync(mine jsonb default '{}') returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'sign in first' using errcode = '42501'; end if;
  if octet_length(mine::text) > 300000 then raise exception 'too much at once' using errcode = '54000'; end if;
  insert into public.readers (id, name) values (me, left(coalesce(auth.jwt() -> 'user_metadata' ->> 'name', ''), 40)) on conflict (id) do nothing;

  insert into public.places as p (reader, issue, story, done, at)
  select distinct on (q.issue) me, q.issue, q.story, q.done, q.at from (
    select case when pg_catalog.pg_input_is_valid(x.issue, 'date') then x.issue::date end as issue, x.story, coalesce(x.done = 'true', false) as done,
           greatest(least(case when pg_catalog.pg_input_is_valid(x.at, 'timestamptz') then x.at::timestamptz end, now()), '2026-01-01') as at
    from jsonb_array_elements(case jsonb_typeof(mine -> 'places') when 'array' then mine -> 'places' else '[]' end) e,
           jsonb_to_record(case jsonb_typeof(e) when 'object' then e else '{}' end) as x (issue text, story text, done text, at text)
  ) q where q.issue between '2026-01-01' and current_date + 7 and q.story ~ '^[a-z0-9-]{1,40}$'
  order by q.issue, q.at desc
  on conflict (reader, issue) do update set
    story = case when excluded.at >= p.at then excluded.story else p.story end, done = p.done or excluded.done, at = greatest(p.at, excluded.at);

  if (select count(*) from public.marks where reader = me) < 20000 then
    insert into public.marks as m (reader, kind, issue, story, here, at)
    select distinct on (q.kind, q.issue, q.story) me, q.kind, q.issue, q.story, q.here, q.at from (
      select x.kind, case when pg_catalog.pg_input_is_valid(x.issue, 'date') then x.issue::date end as issue, x.story, coalesce(x.here <> 'false', true) as here,
             greatest(least(case when pg_catalog.pg_input_is_valid(x.at, 'timestamptz') then x.at::timestamptz end, now()), '2026-01-01') as at
      from jsonb_array_elements(case jsonb_typeof(mine -> 'marks') when 'array' then mine -> 'marks' else '[]' end) e,
           jsonb_to_record(case jsonb_typeof(e) when 'object' then e else '{}' end) as x (kind text, issue text, story text, here text, at text)
    ) q where q.kind in ('read', 'kept') and q.issue between '2026-01-01' and current_date + 7 and q.story ~ '^[a-z0-9-]{1,40}$'
    order by q.kind, q.issue, q.story, q.at desc
    on conflict (reader, kind, issue, story) do update set here = excluded.here, at = excluded.at where excluded.at > m.at;
  end if;

  return jsonb_build_object(
    'name', (select r.name from public.readers r where r.id = me),
    'places', coalesce((select jsonb_agg(jsonb_build_object('issue', p.issue, 'story', p.story, 'done', p.done, 'at', p.at) order by p.issue) from public.places p where p.reader = me), '[]'),
    'marks', coalesce((select jsonb_agg(jsonb_build_object('kind', m.kind, 'issue', m.issue, 'story', m.story, 'here', m.here, 'at', m.at) order by m.at) from public.marks m where m.reader = me), '[]'));
end $$;

-- ---- the sources and the week's raw headlines -----------------------------------------------------------------
-- The list itself is newsletter-ai/sources.json, which the site publishes and "collect" reads on every run.
create table if not exists public.sources (
  id text primary key check (id ~ '^[a-z0-9-]{2,40}$'),
  name text not null, home text not null, feed text,
  topic text not null default 'mod', lang text not null default 'en',
  narrow text,                                       -- words an item must have, for a feed that is not only about AI
  live boolean not null default true,
  asked_at timestamptz, ok_at timestamptz, status text
);
create table if not exists public.items (
  id bigint generated always as identity primary key,
  source text not null references public.sources (id) on delete cascade,
  url text not null unique check (url ~ '^https?://' and char_length(url) <= 1000),
  title text not null check (char_length(title) between 3 and 300),
  summary text not null default '' check (char_length(summary) <= 600),
  image text check (image ~ '^https://' and char_length(image) <= 1000),
  published_at timestamptz not null,
  found_at timestamptz not null default now()
);
create index if not exists items_published on public.items (published_at desc);
create index if not exists items_source on public.items (source, published_at desc);
alter table public.sources enable row level security;
alter table public.items enable row level security;
revoke all on public.sources, public.items from anon, authenticated;

create table if not exists private.settings (key text primary key, value text not null);
alter table private.settings enable row level security;
insert into private.settings values ('collect', encode(extensions.gen_random_bytes(32), 'hex')), ('salt', encode(extensions.gen_random_bytes(16), 'hex')) on conflict do nothing;

create or replace function private.is_collector(given text) returns void language plpgsql stable set search_path = '' as $$
begin
  if given is null or given is distinct from (select value from private.settings where key = 'collect') then raise exception 'wrong key' using errcode = '42501'; end if;
end $$;

-- What "collect" should read now: the sources nobody asked for five hours. With a list, the table first takes it over.
create or replace function public.due(given text, n int default 8, list jsonb default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r jsonb;
begin
  perform private.is_collector(given);
  if jsonb_typeof(list) = 'array' and jsonb_array_length(list) > 10 then
    insert into public.sources as s (id, name, home, feed, topic, lang, narrow, live)
      select x.id, x.name, x.home, x.feed, coalesce(x.topic, 'mod'), coalesce(x.lang, 'en'), x.narrow, true
      from jsonb_to_recordset(list) as x (id text, name text, home text, feed text, topic text, lang text, narrow text)
      on conflict (id) do update set name = excluded.name, home = excluded.home, feed = excluded.feed, topic = excluded.topic, lang = excluded.lang, narrow = excluded.narrow, live = true;
    update public.sources set live = false where id not in (select x ->> 'id' from jsonb_array_elements(list) x);
  end if;
  with chosen as (
    select id from public.sources where live and feed is not null and (asked_at is null or asked_at < now() - interval '5 hours') order by asked_at nulls first limit least(n, 20) for update skip locked
  ), marked as (update public.sources s set asked_at = now() from chosen c where s.id = c.id returning s.id, s.feed, s.narrow)
  select coalesce(jsonb_agg(to_jsonb(marked)), '[]') into r from marked;
  return r;
end $$;

-- What "collect" found: [{id, status, items: [{url, title, summary, image, at}]}]. An item without a date is as old as the
-- day it was first seen; but when a source is read for the first time nobody knows, so it isn't counted as this week's.
create or replace function public.take(given text, batch jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare fresh int;
begin
  perform private.is_collector(given);
  with got as (
    insert into public.items (source, url, title, summary, image, published_at)
    select distinct on (i.url) s.id, i.url, left(i.title, 300), left(coalesce(i.summary, ''), 600), case when i.image ~ '^https://' and char_length(i.image) <= 1000 then i.image end,
           least(coalesce(i.at, case when s.ok_at is null then now() - interval '8 days' end, now()), now())
    from jsonb_to_recordset(batch) as x (id text, items jsonb) join public.sources s on s.id = x.id
      cross join lateral jsonb_to_recordset(coalesce(x.items, '[]')) as i (url text, title text, summary text, image text, at timestamptz)
    where i.url ~ '^https?://' and char_length(i.url) <= 1000 and char_length(i.title) >= 3 and coalesce(i.at, now()) > now() - interval '21 days'
    on conflict (url) do nothing returning 1
  ) select count(*) into fresh from got;
  update public.sources s set status = left(x.status, 120), ok_at = case when x.status = 'ok' then now() else s.ok_at end
    from jsonb_to_recordset(batch) as x (id text, status text) where s.id = x.id;
  return jsonb_build_object('fresh', fresh);
end $$;

-- What everyone may see of it: how many came in since a day, from where, and the last headlines as they are.
create or replace function public.pulse(since date default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  with t as (select greatest(coalesce(since, current_date - 7), current_date - 60)::timestamptz as t0),
  i as (select i.* from public.items i, t where i.published_at >= t.t0),
  per as (select source, count(*) n from i group by source)
  select jsonb_build_object(
    'since', (select t0 from t), 'items', (select count(*) from i), 'day', (select count(*) from i where published_at > now() - interval '24 hours'),
    'sources', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'n', coalesce(per.n, 0), 'ok', s.ok_at > now() - interval '3 days') order by s.id) from public.sources s left join per on per.source = s.id where s.live), '[]'),
    'days', coalesce((select jsonb_agg(jsonb_build_object('d', d, 'n', n) order by d) from (select (published_at at time zone 'Asia/Jerusalem')::date d, count(*) n from i group by 1) q), '[]'),
    'latest', coalesce((select jsonb_agg(jsonb_build_object('t', q.title, 'u', q.url, 's', q.source, 'at', q.published_at) order by q.published_at desc) from
      (select *, row_number() over (partition by source order by published_at desc) k from i) q where q.k <= 4 and q.published_at > now() - interval '4 days'), '[]')) $$;

-- ---- signing in -----------------------------------------------------------------------------------------------
-- Which reader a Google account is, and how often somebody knocked in an hour. The address itself is never written down:
-- only a salted mark of it, which changes every day.
create table if not exists private.google (uid text primary key, reader uuid not null references auth.users (id) on delete cascade);
create index if not exists google_reader on private.google (reader);
create table if not exists private.knocks (who text not null, hour timestamptz not null default date_trunc('hour', now()), n int not null default 1, primary key (who, hour));
create index if not exists knocks_hour on private.knocks (hour);
alter table private.google enable row level security;
alter table private.knocks enable row level security;

-- True while `who` came no more than `most` times in this hour, and everybody together no more than `all_most` in a day.
create or replace function public.knock(who text, most int, all_most int) returns boolean
language plpgsql security definer set search_path = '' as $$
declare mine int; everybody int; mark text := encode(extensions.digest(coalesce(who, '') || current_date || (select value from private.settings where key = 'salt'), 'sha256'), 'hex');
begin
  insert into private.knocks as k (who) values (mark) on conflict on constraint knocks_pkey do update set n = k.n + 1 returning k.n into mine;
  select sum(least(k.n, most)) into everybody from private.knocks k where k.hour > now() - interval '1 day';
  return mine <= most and everybody <= all_most;
end $$;
-- The reader behind a Google account, or behind the same mail address if they first signed up with a password.
create or replace function public.google_reader(given_uid text, given_email text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select jsonb_build_object('id', u.id, 'email', u.email, 'known', true) from private.google g join auth.users u on u.id = g.reader where g.uid = given_uid),
    (select jsonb_build_object('id', u.id, 'email', u.email, 'known', false) from auth.users u where u.email = lower(given_email) and not u.is_sso_user limit 1)) $$;
create or replace function public.google_is(given_uid text, given_reader uuid) returns void
language sql security definer set search_path = '' as $$
  insert into private.google (uid, reader) values (given_uid, given_reader) on conflict (uid) do update set reader = excluded.reader $$;

-- ---- who may call what ----------------------------------------------------------------------------------------
revoke all on function public.sync(jsonb), public.pulse(date), public.due(text, int, jsonb), public.take(text, jsonb), public.knock(text, int, int), public.google_reader(text, text), public.google_is(text, uuid) from public, anon, authenticated;
revoke all on function private.is_collector(text) from public, anon, authenticated;
grant execute on function public.sync(jsonb) to authenticated;
grant execute on function public.pulse(date) to anon, authenticated;
grant execute on function public.due(text, int, jsonb), public.take(text, jsonb), public.knock(text, int, int), public.google_reader(text, text), public.google_is(text, uuid) to service_role;

-- ---- twice a day ----------------------------------------------------------------------------------------------
-- 06:00 and 16:00 in Israel's winter: twelve calls, five minutes apart, each reading the next few sources.
select cron.schedule('collect', '*/5 4,14 * * *', $$
  select net.http_post(url := 'https://kuebdwfimmpxfewmjubr.supabase.co/functions/v1/collect', headers := '{"content-type":"application/json"}'::jsonb,
    body := jsonb_build_object('key', (select value from private.settings where key = 'collect')), timeout_milliseconds := 90000) $$);
