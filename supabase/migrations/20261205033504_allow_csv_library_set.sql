alter table public.source_revisions
    drop constraint source_revisions_library_set_check,
    add constraint source_revisions_library_set_check
        check (library_set = 'core-v1' or (language = 'rust' and library_set in ('rayon-v1', 'numpy-v1', 'csv-v1')));
