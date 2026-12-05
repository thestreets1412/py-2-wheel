alter table public.source_revisions
    add column library_set text not null default 'core-v1',
    add constraint source_revisions_library_set_check
        check (library_set = 'core-v1' or (language = 'rust' and library_set = 'rayon-v1'));

grant insert (library_set) on public.source_revisions to authenticated;

notify pgrst, 'reload schema';
