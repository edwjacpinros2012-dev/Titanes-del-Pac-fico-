-- Titanes del Pacífico: TITAN CORE Persistence, Creations Registry & Audit Trail (v6)
-- Apply after 0001..0005 migrations. Strictly enforces RLS per authenticated commander.

create table if not exists public.titan_core_state (
  user_id uuid primary key references auth.users(id) on delete cascade,
  active_role text not null default 'director'
    check (active_role in ('director','engineer','commander','scientist','tech_admin')),
  automation jsonb not null default '{}'::jsonb,
  state_snapshot jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.titan_core_creations (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null
    check (kind in ('building','module','jaeger','kaiju','npc','bot','mission','contract','tech','zone')),
  name text not null,
  version integer not null default 1 check (version >= 1),
  status text not null default 'proposed'
    check (status in ('proposed','approved','implemented','reverted')),
  payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create index if not exists idx_titan_core_creations_user
  on public.titan_core_creations (user_id, updated_at desc);

create table if not exists public.titan_core_audit_logs (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null
    check (role in ('director','engineer','commander','scientist','tech_admin')),
  action text not null,
  outcome text not null
    check (outcome in ('ok','blocked','pending','reverted','error')),
  details text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_titan_core_audit_user_created
  on public.titan_core_audit_logs (user_id, created_at desc);

alter table public.titan_core_state enable row level security;
alter table public.titan_core_creations enable row level security;
alter table public.titan_core_audit_logs enable row level security;

create policy "titan_core_state_select_own"
  on public.titan_core_state for select to authenticated
  using (auth.uid() = user_id);

create policy "titan_core_state_insert_own"
  on public.titan_core_state for insert to authenticated
  with check (auth.uid() = user_id);

create policy "titan_core_state_update_own"
  on public.titan_core_state for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "titan_core_creations_select_own"
  on public.titan_core_creations for select to authenticated
  using (auth.uid() = user_id);

create policy "titan_core_creations_insert_own"
  on public.titan_core_creations for insert to authenticated
  with check (auth.uid() = user_id);

create policy "titan_core_creations_update_own"
  on public.titan_core_creations for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "titan_core_audit_select_own"
  on public.titan_core_audit_logs for select to authenticated
  using (auth.uid() = user_id);

create policy "titan_core_audit_insert_own"
  on public.titan_core_audit_logs for insert to authenticated
  with check (auth.uid() = user_id);

revoke all on public.titan_core_state from anon, authenticated;
revoke all on public.titan_core_creations from anon, authenticated;
revoke all on public.titan_core_audit_logs from anon, authenticated;

grant select, insert, update on public.titan_core_state to authenticated;
grant select, insert, update on public.titan_core_creations to authenticated;
grant select, insert on public.titan_core_audit_logs to authenticated;
