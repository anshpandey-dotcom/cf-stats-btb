alter table public.suggestions
  add column source text not null default 'claude' check (source in ('claude', 'app')),
  add column kind text,
  add column group_key text,
  add column related_path text,
  add column size_bytes bigint,
  add column dedupe_key text;

alter table public.suggestions drop constraint suggestions_status_check;
alter table public.suggestions add constraint suggestions_status_check
  check (status in ('pending', 'accepted', 'rejected', 'applied', 'failed', 'blocked'));

create unique index suggestions_user_dedupe_idx on public.suggestions (user_id, dedupe_key);

create policy "own suggestions insert" on public.suggestions for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and source = 'app'
    and exists (select 1 from public.files_index f where f.id = file_id and f.user_id = (select auth.uid()))
  );

create policy "own app suggestions delete" on public.suggestions for delete to authenticated
  using (user_id = (select auth.uid()) and source = 'app');
