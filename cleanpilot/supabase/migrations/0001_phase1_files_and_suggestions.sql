create table public.files_index (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  path text not null,
  name text not null,
  size_bytes bigint not null default 0,
  modified_at timestamptz,
  mime_type text,
  hash text,
  category text,
  root text,
  updated_at timestamptz not null default now(),
  unique (user_id, path)
);

create index files_index_user_hash_idx on public.files_index (user_id, hash);

create table public.suggestions (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  file_id uuid not null references public.files_index(id) on delete cascade,
  action text not null check (action in ('trash', 'move', 'rename', 'keep')),
  target_folder text,
  new_name text,
  reason text,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'rejected', 'applied', 'failed')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

create index suggestions_user_status_idx on public.suggestions (user_id, status);
create index suggestions_file_idx on public.suggestions (file_id);

alter table public.files_index enable row level security;
alter table public.suggestions enable row level security;

create policy "own files select" on public.files_index for select to authenticated using (user_id = (select auth.uid()));
create policy "own files insert" on public.files_index for insert to authenticated with check (user_id = (select auth.uid()));
create policy "own files update" on public.files_index for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own files delete" on public.files_index for delete to authenticated using (user_id = (select auth.uid()));

create policy "own suggestions select" on public.suggestions for select to authenticated using (user_id = (select auth.uid()));
create policy "own suggestions update" on public.suggestions for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

alter publication supabase_realtime add table public.suggestions;
