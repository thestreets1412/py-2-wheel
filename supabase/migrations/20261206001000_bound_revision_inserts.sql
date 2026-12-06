-- The Data API also accepts inserts directly from authenticated clients.
alter table public.source_revisions
    add constraint revision_payload_size check (
        octet_length(source_code) <= 196608 and char_length(model_name) <= 256
    ) not valid;

create function public.check_revision_budget() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
    if new.owner_id is distinct from (select auth.uid()) then
        raise insufficient_privilege;
    end if;
    if exists (select from auth.identities
               where user_id = new.owner_id and provider = 'github' and provider_id = '81806285') then
        return new;
    end if;
    perform pg_advisory_xact_lock(hashtextextended(new.owner_id::text, 7219));
    -- Exact retries must reach the unique constraint and its idempotency handler.
    if exists (select from public.source_revisions
               where owner_id = new.owner_id and submission_id = new.submission_id) then
        return new;
    end if;
    if exists (select from public.source_revisions where owner_id = new.owner_id
               and created_at >= now() - interval '1 minute' offset 19) then
        raise sqlstate 'PT429' using message = 'revision_rate_limit';
    end if;
    if exists (select from public.source_revisions where owner_id = new.owner_id offset 511) then
        raise sqlstate 'PT409' using message = 'revision_storage_full';
    end if;
    return new;
end;
$$;
revoke all on function public.check_revision_budget() from public, anon, authenticated;
create trigger check_revision_budget before insert on public.source_revisions
    for each row execute function public.check_revision_budget();
