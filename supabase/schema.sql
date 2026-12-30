-- Sketch to 3D: one table, each row is one sketch, only its owner can see or change it.
create table if not exists public.sketches (
  id text primary key,
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  mode text not null,
  name text not null,
  data jsonb not null,
  updated_at bigint not null,
  deleted boolean not null default false
);
create index if not exists sketches_owner_updated on public.sketches (owner, updated_at);
alter table public.sketches enable row level security;
create policy "own sketches: read" on public.sketches for select using (owner = (select auth.uid()));
create policy "own sketches: add" on public.sketches for insert with check (owner = (select auth.uid()));
create policy "own sketches: change" on public.sketches for update using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
create policy "own sketches: remove" on public.sketches for delete using (owner = (select auth.uid()));
