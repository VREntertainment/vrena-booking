begin;

create table public.reputation_sources (
  venue text not null check (venue in ('ha-do-centrosa', 'cafe-des-stagiaires')),
  platform text not null check (platform in ('google', 'tripadvisor')),
  history_from date,
  last_attempt timestamptz,
  lease uuid,
  lease_until timestamptz,
  primary key (venue, platform)
);
insert into public.reputation_sources (venue, platform)
values ('ha-do-centrosa', 'google'), ('ha-do-centrosa', 'tripadvisor'),
       ('cafe-des-stagiaires', 'google'), ('cafe-des-stagiaires', 'tripadvisor');

create table public.reputation_snapshots (
  venue text not null,
  platform text not null,
  day date not null,
  captured_at timestamptz not null,
  total integer not null check (total >= 0),
  rating numeric check (rating between 1 and 5),
  stars integer[],
  complete boolean not null,
  check (total = 0 or rating is not null),
  check (stars is null or (cardinality(stars) = 5 and array_ndims(stars) = 1
    and array_position(stars, NULL) is null and 0 <= all(stars)
    and stars[1] + stars[2] + stars[3] + stars[4] + stars[5] = total)),
  primary key (venue, platform, day),
  foreign key (venue, platform) references public.reputation_sources
);

create table public.reputation_reviews (
  venue text not null,
  platform text not null,
  provider_id text not null,
  published_at timestamptz not null,
  published_day date generated always as ((published_at at time zone 'Asia/Ho_Chi_Minh')::date) stored,
  edited_at timestamptz not null,
  stars integer not null check (stars between 1 and 5),
  first_seen timestamptz not null,
  last_seen timestamptz not null,
  removed_at timestamptz,
  imported boolean not null,
  primary key (venue, platform, provider_id),
  foreign key (venue, platform) references public.reputation_sources
);
create index reputation_reviews_by_day on public.reputation_reviews (venue, platform, published_day);

create table public.reputation_sync_log (
  venue text not null,
  platform text not null,
  at timestamptz not null default clock_timestamp(),
  result text not null,
  primary key (venue, platform, at),
  foreign key (venue, platform) references public.reputation_sources
);

alter table public.reputation_sources enable row level security;
alter table public.reputation_snapshots enable row level security;
alter table public.reputation_reviews enable row level security;
alter table public.reputation_sync_log enable row level security;
revoke all on public.reputation_sources, public.reputation_snapshots, public.reputation_reviews,
  public.reputation_sync_log from public, anon, authenticated;

create function public.claim_reputation_sync(p_venue text, p_platform text, p_lease uuid, p_scheduled boolean)
returns boolean language sql set search_path = '' as $$
  with acquired as (
    update public.reputation_sources s
    set lease = p_lease, lease_until = now() + interval '7 minutes', last_attempt = now()
    where s.venue = p_venue and s.platform = p_platform
      and (s.lease_until is null or s.lease_until <= now())
      and (not p_scheduled or not exists (
        select 1 from public.reputation_snapshots d
        where d.venue = s.venue and d.platform = s.platform
          and d.day = (now() at time zone 'Asia/Ho_Chi_Minh')::date
          and (d.captured_at at time zone 'Asia/Ho_Chi_Minh')::time >= time '11:00'
      ))
    returning 1
  ) select exists(select 1 from acquired);
$$;

create function public.finish_reputation_sync(
  p_venue text, p_platform text, p_lease uuid, p_result text,
  p_total integer, p_rating numeric, p_stars integer[], p_reviews jsonb, p_removed text[]
) returns boolean language plpgsql set search_path = '' as $$
declare
  v_time timestamptz := clock_timestamp();
  v_day date := (v_time at time zone 'Asia/Ho_Chi_Minh')::date;
  v_import boolean;
begin
  perform 1 from public.reputation_sources
    where venue = p_venue and platform = p_platform and lease = p_lease
    for update;
  if not found then return false; end if;

  if p_result = 'ok' then
    if p_reviews is not null then
      if jsonb_array_length(p_reviews) <> p_total then
        raise exception 'Incomplete review inventory';
      end if;
      select history_from is null into v_import from public.reputation_sources
        where venue = p_venue and platform = p_platform;
      insert into public.reputation_reviews
        (venue, platform, provider_id, published_at, edited_at, stars, first_seen, last_seen, imported)
      select p_venue, p_platform, row.provider_id, row.published_at, row.edited_at,
        row.stars, v_time, v_time, v_import and (row.published_at at time zone 'Asia/Ho_Chi_Minh')::date < v_day
      from jsonb_to_recordset(p_reviews) as row(provider_id text, published_at timestamptz, edited_at timestamptz, stars integer)
      on conflict (venue, platform, provider_id) do update
        set edited_at = greatest(public.reputation_reviews.edited_at, excluded.edited_at),
            stars = case when excluded.edited_at >= public.reputation_reviews.edited_at
              then excluded.stars else public.reputation_reviews.stars end,
            last_seen = excluded.last_seen, removed_at = null;
      update public.reputation_reviews set removed_at = v_time
        where venue = p_venue and platform = p_platform and removed_at is null
          and last_seen < v_time and provider_id = any(p_removed);
      update public.reputation_sources
        set history_from = coalesce(history_from, least(v_day, (
          select min(published_day) from public.reputation_reviews where venue = p_venue and platform = p_platform
        )))
        where venue = p_venue and platform = p_platform;
    end if;
    insert into public.reputation_snapshots
      (venue, platform, day, captured_at, total, rating, stars, complete)
    values (p_venue, p_platform, v_day, v_time, p_total, p_rating, p_stars, p_reviews is not null)
    on conflict (venue, platform, day) do update
      set captured_at = excluded.captured_at, total = excluded.total, rating = excluded.rating,
          stars = excluded.stars, complete = excluded.complete;
  end if;

  update public.reputation_sources set lease = null, lease_until = null
    where venue = p_venue and platform = p_platform;
  insert into public.reputation_sync_log (venue, platform, result) values (p_venue, p_platform, p_result);
  return true;
end;
$$;

create function public.staff_reputation_report(p_start date, p_end date)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'venue', s.venue, 'platform', s.platform, 'lastAttempt', s.last_attempt, 'historyFrom', s.history_from,
    'latest', (
      select to_jsonb(d) - 'venue' - 'platform' from public.reputation_snapshots d
      where d.venue = s.venue and d.platform = s.platform order by d.day desc limit 1
    ),
    'snapshots', coalesce((
      select jsonb_agg(to_jsonb(d) - 'venue' - 'platform' order by d.day) from public.reputation_snapshots d
      where d.venue = s.venue and d.platform = s.platform and d.day between p_start and p_end
    ), '[]'::jsonb),
    'imported', coalesce((
      select jsonb_object_agg(p.published_day, p.n) from (
        select r.published_day, count(*) n from public.reputation_reviews r
        where r.venue = s.venue and r.platform = s.platform and r.imported
          and r.published_day between p_start and p_end group by r.published_day
      ) p
    ), '{}'::jsonb),
    'publication', coalesce((
      select jsonb_object_agg(p.published_day, p.n) from (
        select r.published_day, count(*) n from public.reputation_reviews r
        where r.venue = s.venue and r.platform = s.platform and (r.published_day between p_start and p_end or r.published_day >=
            date_trunc('month', now() at time zone 'Asia/Ho_Chi_Minh')::date)
        group by r.published_day
      ) p
    ), '{}'::jsonb),
    'log', case when public.current_staff_role_rank() >= 100 then coalesce((
      select jsonb_agg(to_jsonb(l) order by l.at desc) from (
        select t.at, t.result from public.reputation_sync_log t
        where t.venue = s.venue and t.platform = s.platform order by t.at desc limit 12
      ) l
    ), '[]'::jsonb) end
  ) order by s.venue desc, s.platform), '[]'::jsonb)
  from public.reputation_sources s
  where (select public.is_staff_console_user(20)) and private.staff_location_allowed(s.venue)
    and p_end - p_start between 0 and 750;
$$;

grant select, update on public.reputation_sources to service_role;
grant select, insert, update on public.reputation_snapshots, public.reputation_reviews, public.reputation_sync_log to service_role;
revoke all on function public.claim_reputation_sync(text, text, uuid, boolean),
  public.finish_reputation_sync(text, text, uuid, text, integer, numeric, integer[], jsonb, text[])
  from public, anon, authenticated;
grant execute on function public.claim_reputation_sync(text, text, uuid, boolean),
  public.finish_reputation_sync(text, text, uuid, text, integer, numeric, integer[], jsonb, text[]) to service_role;
revoke all on function public.staff_reputation_report(date, date) from public, anon;
grant execute on function public.staff_reputation_report(date, date) to authenticated;

commit;
