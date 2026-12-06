alter table public.source_revisions add column wheel_version text not null default '0.1.0'
    check (length(wheel_version) between 1 and 64);
grant insert (wheel_version) on public.source_revisions to authenticated;
notify pgrst, 'reload schema';
