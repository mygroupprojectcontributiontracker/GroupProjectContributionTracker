-- Run once in Supabase Dashboard → SQL Editor → New query.
-- Each signed-in account can access only its own saved project workspace.

create table if not exists public.group_project_workspaces (
  user_id uuid primary key references auth.users(id) on delete cascade,
  project_data jsonb not null default '{"project":{"name":"Group Project","description":""},"members":[],"tasks":[],"activity":[]}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.group_project_workspaces enable row level security;

drop policy if exists "Users manage their own group project workspace" on public.group_project_workspaces;
create policy "Users manage their own group project workspace"
  on public.group_project_workspaces
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

grant select, insert, update on public.group_project_workspaces to authenticated;
