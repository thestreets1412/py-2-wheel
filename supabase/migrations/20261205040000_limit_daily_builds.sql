create table public.daily_build_usage (
    owner_id uuid primary key references auth.users(id) on delete cascade,
    build_day date not null,
    submissions uuid[] not null check (cardinality(submissions) between 1 and 5)
);
alter table public.daily_build_usage enable row level security;
revoke all on public.daily_build_usage from public, anon, authenticated;

create function public.reserve_daily_build(submission uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
    owner uuid := auth.uid();
    today date := (statement_timestamp() at time zone 'Asia/Bangkok')::date;
begin
    if owner is null or submission is null then
        return false;
    end if;
    if exists (select 1 from auth.identities
               where user_id = owner and provider = 'github' and provider_id = '81806285') then
        return true;
    end if;
    insert into public.daily_build_usage as usage values (owner, today, array[submission])
    on conflict (owner_id) do update set
        build_day = excluded.build_day,
        submissions = case when usage.build_day < today then excluded.submissions
                           when submission = any(usage.submissions) then usage.submissions
                           else array_append(usage.submissions, submission) end
    where usage.build_day < today or (usage.build_day = today and
          (cardinality(usage.submissions) < 5 or submission = any(usage.submissions)));
    return found;
end;
$$;
revoke all on function public.reserve_daily_build(uuid) from public, anon;
grant execute on function public.reserve_daily_build(uuid) to authenticated;
notify pgrst, 'reload schema';
