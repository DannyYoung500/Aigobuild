-- Durable AigoBuild credit wallet.
-- Mutations are performed only by the server using the Supabase service_role.
create table public.credit_wallets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.credit_lots (
  id uuid primary key default gen_random_uuid(),
  wallet_id uuid not null references public.credit_wallets(id) on delete cascade,
  bucket_type text not null check (bucket_type in ('promotional','subscription','purchased')),
  source_type text not null check (source_type in ('welcome','plan_allowance','credit_purchase','owner_grant','refund','campaign','other')),
  source_reference text,
  idempotency_key text not null,
  granted_credits integer not null check (granted_credits > 0),
  available_credits integer not null check (available_credits >= 0 and available_credits <= granted_credits),
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  metadata jsonb not null default '{}'::jsonb,
  unique(wallet_id,idempotency_key)
);
create index idx_credit_lots_wallet_expiry on public.credit_lots(wallet_id,bucket_type,expires_at,created_at) where available_credits>0;

create table public.credit_reservations (
  id uuid primary key default gen_random_uuid(),
  wallet_id uuid not null references public.credit_wallets(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  idempotency_key text not null,
  operation_type text not null check (operation_type in ('build','edit','chat','fix_error','image_gen','video_gen')),
  complexity text not null default 'standard',
  model text not null,
  reserved_credits integer not null check (reserved_credits>0),
  charged_credits integer not null default 0 check (charged_credits>=0),
  attempts_used integer not null default 0 check (attempts_used>=0),
  max_retries integer not null default 0 check (max_retries>=0),
  status text not null default 'reserved' check (status in ('reserved','settled','released','failed_attempt_charged')),
  reason text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(wallet_id,idempotency_key)
);
create index idx_credit_reservations_user_status on public.credit_reservations(user_id,status,created_at desc);

create table public.credit_reservation_allocations (
  reservation_id uuid not null references public.credit_reservations(id) on delete cascade,
  lot_id uuid not null references public.credit_lots(id) on delete restrict,
  allocated_credits integer not null check (allocated_credits>0),
  allocation_order integer not null,
  primary key(reservation_id,lot_id)
);

create table public.credit_ledger (
  id uuid primary key default gen_random_uuid(),
  wallet_id uuid not null references public.credit_wallets(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  reservation_id uuid references public.credit_reservations(id) on delete set null,
  lot_id uuid references public.credit_lots(id) on delete set null,
  entry_type text not null check (entry_type in ('grant','purchase','reserve','settle','release','expiry','adjustment','refund')),
  bucket_type text check (bucket_type is null or bucket_type in ('promotional','subscription','purchased')),
  credits_delta integer not null,
  available_after integer not null check (available_after>=0),
  idempotency_key text not null,
  description text not null default '',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique(wallet_id,idempotency_key)
);
create index idx_credit_ledger_user_created on public.credit_ledger(user_id,created_at desc);

create or replace function public.credit_wallet_summary(p_user_id uuid)
returns jsonb language sql security invoker set search_path=''
as $$
 select jsonb_build_object(
  'user_id',p_user_id,
  'available_credits',coalesce(sum(l.available_credits) filter(where l.expires_at is null or l.expires_at>now()),0),
  'promotional_credits',coalesce(sum(l.available_credits) filter(where l.bucket_type='promotional' and (l.expires_at is null or l.expires_at>now())),0),
  'subscription_credits',coalesce(sum(l.available_credits) filter(where l.bucket_type='subscription' and (l.expires_at is null or l.expires_at>now())),0),
  'purchased_credits',coalesce(sum(l.available_credits) filter(where l.bucket_type='purchased' and (l.expires_at is null or l.expires_at>now())),0),
  'reserved_credits',coalesce((select sum(r.reserved_credits-r.charged_credits) from public.credit_reservations r where r.user_id=p_user_id and r.status='reserved'),0)
 )
 from public.credit_lots l join public.credit_wallets w on w.id=l.wallet_id
 where w.user_id=p_user_id;
$$;

create or replace function public.grant_user_credits(
 p_user_id uuid,p_bucket_type text,p_source_type text,p_idempotency_key text,p_credits integer,
 p_expires_at timestamptz default null,p_source_reference text default null,
 p_description text default '',p_metadata jsonb default '{}'::jsonb
) returns jsonb language plpgsql security invoker set search_path=''
as $$
declare v_wallet public.credit_wallets%rowtype; v_lot public.credit_lots%rowtype; v_summary jsonb;
begin
 if current_user<>'service_role' then raise exception 'forbidden' using errcode='42501'; end if;
 if p_user_id is null or p_credits is null or p_credits<=0 or p_idempotency_key is null or length(p_idempotency_key)<8
   or p_bucket_type is null or p_bucket_type not in ('promotional','subscription','purchased')
   or p_source_type is null or p_source_type not in ('welcome','plan_allowance','credit_purchase','owner_grant','refund','campaign','other')
 then raise exception 'invalid credit grant' using errcode='22023'; end if;
 insert into public.credit_wallets(user_id) values(p_user_id) on conflict(user_id) do nothing;
 select * into v_wallet from public.credit_wallets where user_id=p_user_id for update;
 select * into v_lot from public.credit_lots where wallet_id=v_wallet.id and idempotency_key=p_idempotency_key;
 if found then
  if v_lot.granted_credits<>p_credits or v_lot.bucket_type<>p_bucket_type then
   raise exception 'idempotency key reused with different grant payload' using errcode='23505';
  end if;
  return jsonb_build_object('ok',true,'deduplicated',true,'lot_id',v_lot.id,'wallet',public.credit_wallet_summary(p_user_id));
 end if;
 insert into public.credit_lots(wallet_id,bucket_type,source_type,source_reference,idempotency_key,granted_credits,available_credits,expires_at,metadata)
 values(v_wallet.id,p_bucket_type,p_source_type,p_source_reference,p_idempotency_key,p_credits,p_credits,p_expires_at,coalesce(p_metadata,'{}'::jsonb))
 returning * into v_lot;
 v_summary:=public.credit_wallet_summary(p_user_id);
 insert into public.credit_ledger(wallet_id,user_id,lot_id,entry_type,bucket_type,credits_delta,available_after,idempotency_key,description,metadata)
 values(v_wallet.id,p_user_id,v_lot.id,case when p_bucket_type='purchased' then 'purchase' else 'grant' end,
 p_bucket_type,p_credits,(v_summary->>'available_credits')::integer,'grant:'||p_idempotency_key,left(coalesce(p_description,''),180),coalesce(p_metadata,'{}'::jsonb));
 update public.credit_wallets set updated_at=now() where id=v_wallet.id;
 return jsonb_build_object('ok',true,'deduplicated',false,'lot_id',v_lot.id,'wallet',public.credit_wallet_summary(p_user_id));
end; $$;

create or replace function public.reserve_user_credits(
 p_user_id uuid,p_idempotency_key text,p_amount integer,p_operation_type text,
 p_complexity text,p_model text,p_max_retries integer default 0,p_reason text default ''
) returns jsonb language plpgsql security invoker set search_path=''
as $$
declare
 v_wallet public.credit_wallets%rowtype; v_existing public.credit_reservations%rowtype;
 v_lot record; v_total integer:=0; v_left integer; v_take integer; v_order integer:=0;
 v_res public.credit_reservations%rowtype; v_summary jsonb;
begin
 if current_user<>'service_role' then raise exception 'forbidden' using errcode='42501'; end if;
 if p_user_id is null or p_amount is null or p_amount<=0 or p_idempotency_key is null or length(p_idempotency_key)<8
  or p_operation_type is null or p_operation_type not in ('build','edit','chat','fix_error','image_gen','video_gen')
 then raise exception 'invalid credit reservation' using errcode='22023'; end if;
 insert into public.credit_wallets(user_id) values(p_user_id) on conflict(user_id) do nothing;
 select * into v_wallet from public.credit_wallets where user_id=p_user_id for update;
 select * into v_existing from public.credit_reservations where wallet_id=v_wallet.id and idempotency_key=p_idempotency_key;
 if found then
  if v_existing.reserved_credits<>p_amount or v_existing.operation_type<>p_operation_type or v_existing.model<>p_model then
   raise exception 'idempotency key reused with different reservation payload' using errcode='23505';
  end if;
  return jsonb_build_object('ok',true,'deduplicated',true,'reservation_id',v_existing.id,
   'reserved_credits',v_existing.reserved_credits,'max_retries',v_existing.max_retries,'status',v_existing.status,
   'wallet',public.credit_wallet_summary(p_user_id));
 end if;
 select coalesce(sum(l.available_credits),0)::integer into v_total from public.credit_lots l
 where l.wallet_id=v_wallet.id and l.available_credits>0 and (l.expires_at is null or l.expires_at>now());
 if v_total<p_amount then
  return jsonb_build_object('ok',false,'code','credits_exhausted','available_credits',v_total,'required_credits',p_amount,
   'wallet',public.credit_wallet_summary(p_user_id));
 end if;
 insert into public.credit_reservations(wallet_id,user_id,idempotency_key,operation_type,complexity,model,reserved_credits,max_retries,reason)
 values(v_wallet.id,p_user_id,p_idempotency_key,p_operation_type,coalesce(nullif(p_complexity,''),'standard'),
 coalesce(nullif(p_model,''),'auto'),p_amount,greatest(0,coalesce(p_max_retries,0)),left(coalesce(p_reason,''),180))
 returning * into v_res;
 v_left:=p_amount;
 for v_lot in
  select l.id,l.bucket_type,l.available_credits from public.credit_lots l
  where l.wallet_id=v_wallet.id and l.available_credits>0 and (l.expires_at is null or l.expires_at>now())
  order by case l.bucket_type when 'promotional' then 1 when 'subscription' then 2 else 3 end,
   l.expires_at asc nulls last,l.created_at asc,l.id asc for update
 loop
  exit when v_left<=0;
  v_take:=least(v_left,v_lot.available_credits);
  update public.credit_lots set available_credits=available_credits-v_take where id=v_lot.id;
  insert into public.credit_reservation_allocations(reservation_id,lot_id,allocated_credits,allocation_order)
   values(v_res.id,v_lot.id,v_take,v_order);
  v_order:=v_order+1; v_left:=v_left-v_take;
 end loop;
 v_summary:=public.credit_wallet_summary(p_user_id);
 insert into public.credit_ledger(wallet_id,user_id,reservation_id,entry_type,credits_delta,available_after,idempotency_key,description,metadata)
 values(v_wallet.id,p_user_id,v_res.id,'reserve',0,(v_summary->>'available_credits')::integer,
 'reserve:'||v_res.id::text,left(coalesce(p_reason,''),180),jsonb_build_object('reserved_credits',p_amount,'operation_type',p_operation_type));
 update public.credit_wallets set updated_at=now() where id=v_wallet.id;
 return jsonb_build_object('ok',true,'deduplicated',false,'reservation_id',v_res.id,'reserved_credits',p_amount,
  'max_retries',v_res.max_retries,'status',v_res.status,'wallet',public.credit_wallet_summary(p_user_id));
end; $$;

create or replace function public.settle_user_credit_reservation(
 p_reservation_id uuid,p_actual_credits integer default null,p_status text default 'settled',p_description text default ''
) returns jsonb language plpgsql security invoker set search_path=''
as $$
declare
 v_res public.credit_reservations%rowtype; v_alloc record; v_wallet public.credit_wallets%rowtype;
 v_charge integer; v_left integer; v_refund integer; v_expired integer:=0; v_released integer:=0; v_summary jsonb;
begin
 if current_user<>'service_role' then raise exception 'forbidden' using errcode='42501'; end if;
 select * into v_res from public.credit_reservations where id=p_reservation_id for update;
 if not found then return jsonb_build_object('ok',false,'code','reservation_not_found'); end if;
 if v_res.status<>'reserved' then return jsonb_build_object('ok',true,'deduplicated',true,
  'charged_credits',v_res.charged_credits,'status',v_res.status,'wallet',public.credit_wallet_summary(v_res.user_id)); end if;
 v_charge:=coalesce(p_actual_credits,v_res.reserved_credits);
 if v_charge<0 or v_charge>v_res.reserved_credits or p_status not in ('settled','failed_attempt_charged') then
  raise exception 'invalid settlement amount or status' using errcode='22023'; end if;
 select * into v_wallet from public.credit_wallets where id=v_res.wallet_id for update;
 v_left:=v_charge;
 for v_alloc in select a.lot_id,a.allocated_credits,l.expires_at
  from public.credit_reservation_allocations a join public.credit_lots l on l.id=a.lot_id
  where a.reservation_id=v_res.id order by a.allocation_order for update of l
 loop
  v_refund:=v_alloc.allocated_credits-least(v_left,v_alloc.allocated_credits);
  v_left:=v_left-least(v_left,v_alloc.allocated_credits);
  if v_refund>0 then
   if v_alloc.expires_at is null or v_alloc.expires_at>now() then
    update public.credit_lots set available_credits=available_credits+v_refund where id=v_alloc.lot_id;
    v_released:=v_released+v_refund;
   else v_expired:=v_expired+v_refund; end if;
  end if;
 end loop;
 update public.credit_reservations set charged_credits=coalesce(p_actual_credits,v_res.reserved_credits),
  status=p_status,reason=left(coalesce(p_description,reason),180),updated_at=now() where id=v_res.id;
 v_summary:=public.credit_wallet_summary(v_res.user_id);
 insert into public.credit_ledger(wallet_id,user_id,reservation_id,entry_type,credits_delta,available_after,idempotency_key,description,metadata)
 values(v_res.wallet_id,v_res.user_id,v_res.id,'settle',-coalesce(p_actual_credits,v_res.reserved_credits),
 (v_summary->>'available_credits')::integer,'settle:'||v_res.id::text,left(coalesce(p_description,'Credit reservation settled'),180),
 jsonb_build_object('charged_credits',coalesce(p_actual_credits,v_res.reserved_credits),'released_credits',v_released,'expired_credits',v_expired));
 update public.credit_wallets set updated_at=now() where id=v_wallet.id;
 return jsonb_build_object('ok',true,'charged_credits',coalesce(p_actual_credits,v_res.reserved_credits),
  'released_credits',v_released,'expired_credits',v_expired,'wallet',public.credit_wallet_summary(v_res.user_id));
end; $$;

create or replace function public.release_user_credit_reservation(p_reservation_id uuid,p_reason text default '')
returns jsonb language plpgsql security invoker set search_path=''
as $$
declare
 v_res public.credit_reservations%rowtype; v_alloc record; v_wallet public.credit_wallets%rowtype;
 v_released integer:=0; v_expired integer:=0; v_summary jsonb;
begin
 if current_user<>'service_role' then raise exception 'forbidden' using errcode='42501'; end if;
 select * into v_res from public.credit_reservations where id=p_reservation_id for update;
 if not found then return jsonb_build_object('ok',false,'code','reservation_not_found'); end if;
 if v_res.status<>'reserved' then return jsonb_build_object('ok',true,'deduplicated',true,'released_credits',0,
  'status',v_res.status,'wallet',public.credit_wallet_summary(v_res.user_id)); end if;
 select * into v_wallet from public.credit_wallets where id=v_res.wallet_id for update;
 for v_alloc in select a.lot_id,a.allocated_credits,l.expires_at
  from public.credit_reservation_allocations a join public.credit_lots l on l.id=a.lot_id
  where a.reservation_id=v_res.id order by a.allocation_order for update of l
 loop
  if v_alloc.expires_at is null or v_alloc.expires_at>now() then
   update public.credit_lots set available_credits=available_credits+v_alloc.allocated_credits where id=v_alloc.lot_id;
   v_released:=v_released+v_alloc.allocated_credits;
  else v_expired:=v_expired+v_alloc.allocated_credits; end if;
 end loop;
 update public.credit_reservations set status='released',charged_credits=0,reason=left(coalesce(p_reason,'Reservation released'),180),updated_at=now()
 where id=v_res.id;
 v_summary:=public.credit_wallet_summary(v_res.user_id);
 insert into public.credit_ledger(wallet_id,user_id,reservation_id,entry_type,credits_delta,available_after,idempotency_key,description,metadata)
 values(v_res.wallet_id,v_res.user_id,v_res.id,'release',0,(v_summary->>'available_credits')::integer,
 'release:'||v_res.id::text,left(coalesce(p_reason,'Credit reservation released'),180),
 jsonb_build_object('released_credits',v_released,'expired_credits',v_expired));
 if v_expired>0 then
  insert into public.credit_ledger(wallet_id,user_id,reservation_id,entry_type,credits_delta,available_after,idempotency_key,description,metadata)
  values(v_res.wallet_id,v_res.user_id,v_res.id,'expiry',-v_expired,(v_summary->>'available_credits')::integer,
  'expiry:'||v_res.id::text,'Reserved credits expired before release',jsonb_build_object('expired_credits',v_expired));
 end if;
 update public.credit_wallets set updated_at=now() where id=v_wallet.id;
 return jsonb_build_object('ok',true,'released_credits',v_released,'expired_credits',v_expired,'wallet',public.credit_wallet_summary(v_res.user_id));
end; $$;

create or replace function public.fail_user_credit_reservation(p_reservation_id uuid,p_ai_attempted boolean,p_reason text default '')
returns jsonb language plpgsql security invoker set search_path=''
as $$
declare v_res public.credit_reservations%rowtype; v_result jsonb;
begin
 if current_user<>'service_role' then raise exception 'forbidden' using errcode='42501'; end if;
 select * into v_res from public.credit_reservations where id=p_reservation_id for update;
 if not found then return jsonb_build_object('action','already_finalized','retries_remaining',0,'charged_credits',0); end if;
 if v_res.status<>'reserved' then return jsonb_build_object('action','already_finalized','retries_remaining',0,'charged_credits',v_res.charged_credits); end if;
 if not coalesce(p_ai_attempted,false) then
  v_result:=public.release_user_credit_reservation(p_reservation_id,'Platform failure before AI attempt: '||coalesce(p_reason,''));
  return jsonb_build_object('action','released_platform_failure','retries_remaining',0,'charged_credits',0,'result',v_result);
 end if;
 update public.credit_reservations set attempts_used=attempts_used+1,updated_at=now() where id=v_res.id returning * into v_res;
 if v_res.attempts_used<=v_res.max_retries then
  return jsonb_build_object('action','retry_allowed','retries_remaining',v_res.max_retries-v_res.attempts_used+1,'charged_credits',0);
 end if;
 if v_res.operation_type in ('build','fix_error') then
  v_result:=public.settle_user_credit_reservation(p_reservation_id,v_res.reserved_credits,'failed_attempt_charged',
   'Unsuccessful AI operation after retries: '||coalesce(p_reason,''));
  return jsonb_build_object('action','charged_after_retries','retries_remaining',0,'result',v_result);
 end if;
 v_result:=public.release_user_credit_reservation(p_reservation_id,'Unsuccessful AI operation: '||coalesce(p_reason,''));
 return jsonb_build_object('action','released_platform_failure','retries_remaining',0,'charged_credits',0,'result',v_result);
end; $$;

create or replace function public.list_user_credit_ledger(p_user_id uuid,p_limit integer default 100)
returns setof public.credit_ledger language plpgsql security invoker set search_path=''
as $$
begin
 if current_user<>'service_role' then raise exception 'forbidden' using errcode='42501'; end if;
 return query select * from public.credit_ledger where user_id=p_user_id order by created_at desc limit greatest(1,least(coalesce(p_limit,100),500));
end; $$;

create or replace function public.prevent_credit_ledger_mutation()
returns trigger language plpgsql security invoker set search_path=''
as $ledger$ begin
 if tg_op='DELETE' and pg_trigger_depth()>1 then return old; end if;
 raise exception 'credit ledger entries are immutable' using errcode='55000';
end; $ledger$;
create trigger trg_credit_ledger_immutable before update or delete on public.credit_ledger
for each row execute function public.prevent_credit_ledger_mutation();

alter table public.credit_wallets enable row level security;
alter table public.credit_lots enable row level security;
alter table public.credit_reservations enable row level security;
alter table public.credit_reservation_allocations enable row level security;
alter table public.credit_ledger enable row level security;
revoke all on public.credit_wallets,public.credit_lots,public.credit_reservations,public.credit_reservation_allocations,public.credit_ledger from anon,authenticated;
grant all on public.credit_wallets,public.credit_lots,public.credit_reservations,public.credit_reservation_allocations,public.credit_ledger to service_role;

revoke execute on function public.credit_wallet_summary(uuid) from public,anon,authenticated;
revoke execute on function public.grant_user_credits(uuid,text,text,text,integer,timestamptz,text,text,jsonb) from public,anon,authenticated;
revoke execute on function public.reserve_user_credits(uuid,text,integer,text,text,text,integer,text) from public,anon,authenticated;
revoke execute on function public.settle_user_credit_reservation(uuid,integer,text,text) from public,anon,authenticated;
revoke execute on function public.release_user_credit_reservation(uuid,text) from public,anon,authenticated;
revoke execute on function public.fail_user_credit_reservation(uuid,boolean,text) from public,anon,authenticated;
revoke execute on function public.list_user_credit_ledger(uuid,integer) from public,anon,authenticated;
grant execute on function public.credit_wallet_summary(uuid) to service_role;
grant execute on function public.grant_user_credits(uuid,text,text,text,integer,timestamptz,text,text,jsonb) to service_role;
grant execute on function public.reserve_user_credits(uuid,text,integer,text,text,text,integer,text) to service_role;
grant execute on function public.settle_user_credit_reservation(uuid,integer,text,text) to service_role;
grant execute on function public.release_user_credit_reservation(uuid,text) to service_role;
grant execute on function public.fail_user_credit_reservation(uuid,boolean,text) to service_role;
grant execute on function public.list_user_credit_ledger(uuid,integer) to service_role;
