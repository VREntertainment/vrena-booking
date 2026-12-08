begin;

create table private.reputation_email_counts (
  venue text not null check (venue in ('ha-do-centrosa', 'cafe-des-stagiaires')),
  window_end_day date not null,
  review_count integer not null check (review_count >= 0),
  primary key (venue, window_end_day)
);

alter table private.reputation_email_counts enable row level security;
revoke all on private.reputation_email_counts from public, anon, authenticated;

create function public.staff_reputation_email_counts(p_start date, p_end date)
returns table (venue text, window_end_day date, review_count integer)
language sql stable security definer set search_path = '' as $$
  select c.venue, c.window_end_day, c.review_count
  from private.reputation_email_counts c
  where (select public.is_staff_console_user(20))
    and private.staff_location_allowed(c.venue)
    and c.window_end_day between p_start and p_end
    and p_end - p_start between 0 and 365
  order by c.window_end_day, c.venue;
$$;

revoke all on function public.staff_reputation_email_counts(date, date) from public, anon;
grant execute on function public.staff_reputation_email_counts(date, date) to authenticated;

commit;
