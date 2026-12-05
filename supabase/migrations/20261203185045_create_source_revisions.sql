create table public.source_revisions (
    owner_id uuid not null references auth.users (id) on delete cascade,
    submission_id uuid not null,
    model_name text not null check (model_name ~ '[^[:space:]]'),
    module_name text not null check (module_name ~ '^[a-z]([a-z0-9_]{0,62}[a-z0-9])?$'),
    language text not null check (language in ('python', 'rust')),
    source_code text not null check (source_code ~ '[^[:space:]]'),
    created_at timestamptz not null default now(),
    primary key (owner_id, submission_id)
);

create index source_revisions_owner_created_idx
    on public.source_revisions (owner_id, created_at desc);

alter table public.source_revisions enable row level security;

revoke all on public.source_revisions from public, anon, authenticated;
grant select, delete on public.source_revisions to authenticated;
grant insert (owner_id, submission_id, model_name, module_name, language, source_code)
    on public.source_revisions to authenticated;

create policy source_revisions_select_own on public.source_revisions
    for select to authenticated using ((select auth.uid()) = owner_id);

create policy source_revisions_insert_own on public.source_revisions
    for insert to authenticated with check ((select auth.uid()) = owner_id);

create policy source_revisions_delete_own on public.source_revisions
    for delete to authenticated using ((select auth.uid()) = owner_id);
