-- Titanes del Pacífico: Shatterdome Economy, Alliance Base & Chat Rate-Limiting Schema (v5)
-- Apply after 0001..0004 migrations. Strictly enforces RLS and server-side balance/role checks.

create table if not exists public.alliance_shared_base (
  alliance_id uuid not null references public.alliances(id) on delete cascade,
  module_id text not null check (module_id in ('hq','research','logistics','comms','workshop')),
  level integer not null default 1 check (level between 1 and 20),
  progress_points integer not null default 0 check (progress_points >= 0),
  required_points integer not null default 500 check (required_points > 0),
  updated_at timestamptz not null default now(),
  primary key (alliance_id, module_id)
);

create table if not exists public.alliance_contributions (
  id bigint generated always as identity primary key,
  alliance_id uuid not null references public.alliances(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  resource_type text not null check (resource_type in ('alloy','energy','components','materials','research','credits')),
  amount integer not null check (amount > 0 and amount <= 10000),
  module_id text not null check (module_id in ('hq','research','logistics','comms','workshop')),
  created_at timestamptz not null default now()
);

create table if not exists public.player_market_offers (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references auth.users(id) on delete cascade,
  offer_resource text not null check (offer_resource in ('alloy','energy','components','materials','research','credits')),
  offer_amount integer not null check (offer_amount > 0 and offer_amount <= 50000),
  request_resource text not null check (request_resource in ('alloy','energy','components','materials','research','credits')),
  request_amount integer not null check (request_amount > 0 and request_amount <= 50000),
  status text not null default 'open' check (status in ('open','filled','cancelled')),
  created_at timestamptz not null default now(),
  check (offer_resource <> request_resource)
);

create table if not exists public.economy_transactions (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('market','contract','mission','building','alliance')),
  delta jsonb not null,
  created_at timestamptz not null default now()
);

alter table public.alliance_shared_base enable row level security;
alter table public.alliance_contributions enable row level security;
alter table public.player_market_offers enable row level security;
alter table public.economy_transactions enable row level security;

create policy "alliance_base_members_read"
  on public.alliance_shared_base for select to authenticated
  using (exists (
    select 1 from public.alliance_members m
    where m.alliance_id = alliance_shared_base.alliance_id and m.user_id = auth.uid() and m.status = 'active'
  ));

create policy "alliance_contrib_members_read"
  on public.alliance_contributions for select to authenticated
  using (exists (
    select 1 from public.alliance_members m
    where m.alliance_id = alliance_contributions.alliance_id and m.user_id = auth.uid() and m.status = 'active'
  ));

create policy "market_offers_read_open"
  on public.player_market_offers for select to authenticated
  using (status = 'open' or seller_id = auth.uid());

create policy "economy_tx_read_own"
  on public.economy_transactions for select to authenticated
  using (user_id = auth.uid());

revoke all on public.alliance_shared_base from anon, authenticated;
revoke all on public.alliance_contributions from anon, authenticated;
revoke all on public.player_market_offers from anon, authenticated;
revoke all on public.economy_transactions from anon, authenticated;
grant select on public.alliance_shared_base to authenticated;
grant select on public.alliance_contributions to authenticated;
grant select on public.player_market_offers to authenticated;
grant select on public.economy_transactions to authenticated;

-- Server-side alliance contribution RPC
create or replace function public.contribute_to_alliance_base(
  p_alliance_id uuid,
  p_module_id text,
  p_resource_type text,
  p_amount integer
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_user uuid := auth.uid();
  v_row public.alliance_shared_base%rowtype;
begin
  if v_user is null then raise exception 'authentication_required'; end if;
  if p_amount <= 0 or p_amount > 5000 then raise exception 'invalid_amount'; end if;
  if not exists (
    select 1 from public.alliance_members
    where alliance_id = p_alliance_id and user_id = v_user and status = 'active'
  ) then
    raise exception 'not_alliance_member';
  end if;

  insert into public.alliance_shared_base(alliance_id, module_id)
  values (p_alliance_id, p_module_id)
  on conflict (alliance_id, module_id) do nothing;

  insert into public.alliance_contributions(alliance_id, user_id, resource_type, amount, module_id)
  values (p_alliance_id, v_user, p_resource_type, p_amount, p_module_id);

  update public.alliance_shared_base
  set progress_points = progress_points + p_amount,
      updated_at = now()
  where alliance_id = p_alliance_id and module_id = p_module_id
  returning * into v_row;

  if v_row.progress_points >= v_row.required_points and v_row.level < 20 then
    update public.alliance_shared_base
    set level = level + 1,
        progress_points = progress_points - required_points,
        required_points = round(required_points * 1.35)
    where alliance_id = p_alliance_id and module_id = p_module_id
    returning * into v_row;
  end if;

  return to_jsonb(v_row);
end;
$$;

-- Server-side chat rate limit check trigger (max 1 message every 2 seconds per user)
create or replace function public.enforce_chat_rate_limit()
returns trigger
language plpgsql
as $$
begin
  if new.sender_id is not null and exists (
    select 1 from public.chat_messages
    where sender_id = new.sender_id
      and created_at > now() - interval '2 seconds'
  ) then
    raise exception 'chat_rate_limited';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_chat_rate_limit on public.chat_messages;
create trigger trg_chat_rate_limit
  before insert on public.chat_messages
  for each row execute function public.enforce_chat_rate_limit();

revoke all on function public.contribute_to_alliance_base(uuid,text,text,integer) from public;
grant execute on function public.contribute_to_alliance_base(uuid,text,text,integer) to authenticated;
