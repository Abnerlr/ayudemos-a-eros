-- Ejecutar UNA VEZ en un proyecto nuevo de Supabase (PostgreSQL 15+).
-- No contiene credenciales. Configurar al propietario después con owner.sql.
begin;
create schema eros_private;
revoke all on schema eros_private from public;
grant usage on schema eros_private to anon, authenticated;

create table eros_private.owner (
  singleton boolean primary key default true check (singleton),
  user_id uuid not null references auth.users(id)
);
alter table eros_private.owner enable row level security;
revoke all on eros_private.owner from public, anon, authenticated;

create function eros_private.is_owner() returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and exists(select 1 from eros_private.owner where user_id = auth.uid());
$$;
revoke all on function eros_private.is_owner() from public;
grant execute on function eros_private.is_owner() to anon, authenticated;
create function public.eros_is_owner() returns boolean
language sql stable security invoker set search_path = '' as $$ select eros_private.is_owner(); $$;
revoke all on function public.eros_is_owner() from public;
grant execute on function public.eros_is_owner() to authenticated;

create table public.eros_campaign (
  id text primary key check (id = 'eros'),
  title text not null default 'Juntos por la recuperación de Eros',
  story text not null,
  sinpe text,
  holder text,
  instructions text,
  contact text,
  photo_document uuid,
  records_complete boolean not null default false,
  updated_at timestamptz not null default now(),
  change_reason text not null default 'Configuración inicial'
);
create table public.eros_stages (
  id text primary key check (id in ('first','surgery','recovery')),
  name text not null,
  description text not null,
  medical_status text not null check (medical_status in ('done','pending','in_progress')),
  goal_minor bigint check (goal_minor > 0 and goal_minor <= 100000000000),
  position integer not null unique,
  updated_at timestamptz not null default now(),
  change_reason text not null default 'Configuración inicial'
);
create table public.eros_documents (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(trim(title)) > 0),
  category text not null check(category in ('proforma','factura','radiografia','resultado','foto','otro')),
  stage_id text not null references public.eros_stages(id),
  document_date date,
  description text not null default '',
  path text not null unique check (path ~ '^uploads/[a-f0-9-]+\.(jpg|png|webp|pdf)$'),
  reviewed boolean not null default false,
  published boolean not null default false,
  updated_at timestamptz not null default now(),
  change_reason text not null default 'Documento registrado',
  check (not published or reviewed),
  check (category <> 'foto' or path !~ '\.pdf$')
);
alter table public.eros_campaign add foreign key (photo_document) references public.eros_documents(id);
create table public.eros_thanks (
  id uuid primary key default gen_random_uuid(),
  public_name text not null check (length(trim(public_name)) > 0),
  consent boolean not null default false check (consent),
  published boolean not null default true,
  updated_at timestamptz not null default now(),
  change_reason text not null default 'Agradecimiento registrado'
);
create table public.eros_contributions (
  id uuid primary key default gen_random_uuid(),
  stage_id text not null references public.eros_stages(id),
  amount_minor bigint not null check (amount_minor > 0 and amount_minor <= 100000000000),
  public_name text not null default 'Anónimo' check(length(trim(public_name)) > 0),
  consent boolean not null default false,
  paid_on date not null check (paid_on <= (now() at time zone 'America/Costa_Rica')::date),
  status text not null default 'active' check (status in ('active','void')),
  thank_id uuid unique references public.eros_thanks(id),
  updated_at timestamptz not null default now(),
  change_reason text not null default 'Aporte confirmado',
  check (public_name = 'Anónimo' or consent)
);
create table public.eros_expenses (
  id uuid primary key default gen_random_uuid(),
  stage_id text not null references public.eros_stages(id),
  amount_minor bigint not null check (amount_minor > 0 and amount_minor <= 100000000000),
  concept text not null check (length(trim(concept)) > 0),
  paid_on date not null check (paid_on <= (now() at time zone 'America/Costa_Rica')::date),
  document_id uuid references public.eros_documents(id),
  status text not null default 'active' check (status in ('active','void')),
  updated_at timestamptz not null default now(),
  change_reason text not null default 'Gasto pagado'
);
create table public.eros_transfers (
  id uuid primary key default gen_random_uuid(),
  from_stage text not null references public.eros_stages(id),
  to_stage text not null references public.eros_stages(id),
  amount_minor bigint not null check (amount_minor > 0 and amount_minor <= 100000000000),
  paid_on date not null check (paid_on <= (now() at time zone 'America/Costa_Rica')::date),
  explanation text not null check (length(trim(explanation)) > 0),
  status text not null default 'active' check (status in ('active','void')),
  updated_at timestamptz not null default now(),
  change_reason text not null default 'Traslado de saldo',
  check (from_stage <> to_stage)
);
create table public.eros_news (
  id uuid primary key default gen_random_uuid(),
  title text not null check(length(trim(title)) > 0),
  body text not null,
  occurred_on date not null,
  photo_document uuid references public.eros_documents(id),
  published boolean not null default false,
  updated_at timestamptz not null default now(),
  change_reason text not null default 'Novedad registrada'
);
create table public.eros_notes (
  id uuid primary key default gen_random_uuid(),
  reference text not null,
  body text not null,
  updated_at timestamptz not null default now(),
  change_reason text not null default 'Nota privada'
);
create table public.eros_audit (
  id uuid primary key default gen_random_uuid(),
  actor uuid not null,
  table_name text not null,
  record_id text not null,
  before_data jsonb,
  after_data jsonb not null,
  occurred_at timestamptz not null default clock_timestamp()
);
-- Historia pública financiera: jamás incluye notas privadas ni documentos internos.
create table public.eros_changes (
  id uuid primary key default gen_random_uuid(),
  table_name text not null,
  record_id text not null,
  reason text not null,
  previous_value jsonb,
  current_value jsonb not null,
  occurred_at timestamptz not null default clock_timestamp()
);
create index eros_contributions_stage on public.eros_contributions(stage_id, paid_on desc);
create index eros_expenses_stage on public.eros_expenses(stage_id, paid_on desc);
create index eros_transfers_source on public.eros_transfers(from_stage);
create index eros_transfers_destination on public.eros_transfers(to_stage);
create index eros_audit_record on public.eros_audit(table_name,record_id);

insert into public.eros_campaign(id,story) values ('eros', 'Eros fue rescatado en San Jose Sabana Sur Barrio Corazón de Jesús. Gracias a las primeras ayudas, ya recibió consulta veterinaria, exámenes de sangre y radiografías. Ahora necesita una operación. Aquí podés conocer su historia, ver cada aporte y acompañar su recuperación.');
insert into public.eros_stages(id,name,description,medical_status,goal_minor,position) values
('first','Primeras atenciones','Consulta veterinaria, exámenes de sangre y radiografías.','done',null,1),
('surgery','Operación','La siguiente etapa de su atención.','pending',31500000,2),
('recovery','Recuperación','Fisioterapia y cuidados posteriores.','pending',null,3);

-- Vistas invoker: los permisos y RLS de las tablas siguen vigentes.
create view public.eros_balances with (security_invoker = true) as
select s.id,
coalesce((select sum(amount_minor) from public.eros_contributions c where c.stage_id=s.id and c.status='active'),0)::bigint as received,
coalesce((select sum(amount_minor) from public.eros_expenses e where e.stage_id=s.id and e.status='active'),0)::bigint as spent,
coalesce((select sum(amount_minor) from public.eros_transfers t where t.to_stage=s.id and t.status='active'),0)::bigint as incoming,
coalesce((select sum(amount_minor) from public.eros_transfers t where t.from_stage=s.id and t.status='active'),0)::bigint as outgoing
from public.eros_stages s;

-- Todos los cambios se serializan tomando el mismo bloqueo antes de leer saldos.
-- Las tablas no aceptan escritura directa desde los roles de la API.
create or replace function eros_private.save(p_table text,p_id text,p_data jsonb) returns text
language plpgsql volatile security definer set search_path = '' as $$
declare cols text; selectors text; assignments text; result_id text; key text;
begin
  if not eros_private.is_owner() then raise exception 'Acceso exclusivo del propietario' using errcode='42501'; end if;
  if p_table not in ('campaign','stages','contributions','expenses','transfers','documents','news','thanks','notes') then raise exception 'Tabla no permitida'; end if;
  if p_data is null or jsonb_typeof(p_data) <> 'object' or p_data = '{}'::jsonb then raise exception 'Datos inválidos'; end if;
  perform 1 from public.eros_campaign where id='eros' for update;
  if coalesce(length(trim(p_data->>'change_reason')),0) < 3 then raise exception 'Indicá el motivo público del registro o cambio'; end if;
  for key in select jsonb_object_keys(p_data) loop
    if key in ('id','updated_at','delete_pending') or not exists (
      select 1 from information_schema.columns where table_schema='public' and table_name='eros_'||p_table and column_name=key
    ) then raise exception 'Campo no permitido: %',key; end if;
  end loop;
  if p_table in ('campaign','stages') and p_id is null then raise exception 'No se pueden crear campañas ni etapas adicionales'; end if;
  if p_table='documents' and p_id is not null and p_data ? 'path' then raise exception 'El archivo no se reemplaza: creá un documento nuevo y revisalo'; end if;
  if p_table='documents' and p_id is not null and exists(select 1 from public.eros_documents d where d.id::text=p_id and to_jsonb(d)->>'delete_pending'='true') then raise exception 'Documento en proceso de eliminación. Reintentá eliminarlo.'; end if;
  select string_agg(format('%I',k),','), string_agg(format('r.%I',k),','), string_agg(format('%I=r.%I',k,k),',')
    into cols, selectors, assignments from jsonb_object_keys(p_data) k;
  if p_id is null then
    execute format('insert into public.%I (%s) select %s from jsonb_populate_record(null::public.%I,$1) r returning id::text','eros_'||p_table,cols,selectors,'eros_'||p_table) into result_id using p_data;
  else
    execute format('update public.%I t set %s, updated_at=clock_timestamp() from jsonb_populate_record(null::public.%I,$1) r where t.id::text=$2 returning t.id::text','eros_'||p_table,assignments,'eros_'||p_table) into result_id using p_data,p_id;
    if result_id is null then raise exception 'El registro no existe'; end if;
  end if;
  if p_table='transfers' and exists(
    select 1 from public.eros_transfers t join public.eros_balances b on b.id=t.from_stage
    where t.id::text=result_id and t.status='active' and b.received+b.incoming-b.outgoing-b.spent < 0
  ) then
    raise exception 'Saldo insuficiente para trasladar dinero desde esta etapa. Los gastos pueden superar los aportes, pero solo se puede trasladar saldo disponible.';
  end if;
  return result_id;
end;
$$;
revoke all on function eros_private.save(text,text,jsonb) from public;
grant execute on function eros_private.save(text,text,jsonb) to authenticated;
create function public.eros_save(p_table text,p_id text,p_data jsonb) returns text
language sql volatile security invoker set search_path = '' as $$ select eros_private.save(p_table,p_id,p_data); $$;
revoke all on function public.eros_save(text,text,jsonb) from public;
grant execute on function public.eros_save(text,text,jsonb) to authenticated;

create function eros_private.audit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare old_data jsonb; new_data jsonb; old_public jsonb; new_public jsonb;
begin
  if not eros_private.is_owner() then raise exception 'Acceso exclusivo del propietario' using errcode='42501'; end if;
  old_data := case when tg_op='UPDATE' then to_jsonb(old) else null end;
  new_data := to_jsonb(new);
  insert into public.eros_audit(actor,table_name,record_id,before_data,after_data)
    values(auth.uid(),tg_table_name,new_data->>'id',old_data,new_data);
  if tg_table_name in ('eros_contributions','eros_expenses','eros_transfers','eros_stages') and tg_op='UPDATE' then
    -- No republicar nombres anteriores cuando el aportante pasa a Anónimo.
    old_public := old_data - array['updated_at','public_name','consent','thank_id'];
    new_public := new_data - array['updated_at','public_name','consent','thank_id'];
    insert into public.eros_changes(table_name,record_id,reason,previous_value,current_value)
      values(tg_table_name,new_data->>'id',new_data->>'change_reason',old_public,new_public);
  end if;
  return new;
end;
$$;
revoke all on function eros_private.audit() from public, anon, authenticated;

do $$ declare t text; pred text; begin
  foreach t in array array['campaign','stages','contributions','expenses','transfers','documents','news','thanks','notes','audit','changes'] loop
    execute format('alter table public.%I enable row level security','eros_'||t);
    execute format('revoke all on public.%I from public, anon, authenticated','eros_'||t);
    execute format('grant select on public.%I to anon, authenticated','eros_'||t);
    pred := case when t in ('notes','audit') then 'eros_private.is_owner()'
                 when t in ('documents','news','thanks') then '(published or eros_private.is_owner())'
                 else 'true' end;
    execute format('create policy read on public.%I for select to anon,authenticated using (%s)','eros_'||t,pred);
    if t not in ('audit','changes') then
      execute format('create trigger audit after insert or update on public.%I for each row execute function eros_private.audit()','eros_'||t);
    end if;
  end loop;
end $$;
grant select on public.eros_balances to anon,authenticated;

-- Instantánea coherente: una sola consulta, sin truncamiento de REST por 1000 filas.
create function public.eros_snapshot() returns jsonb
language sql stable security invoker set search_path = '' as $$
select jsonb_build_object(
 'campaign',(select to_jsonb(c) from public.eros_campaign c where id='eros'),
 'stages',coalesce((select jsonb_agg(s order by position) from public.eros_stages s),'[]'::jsonb),
 'contributions',coalesce((select jsonb_agg(c order by paid_on desc,id) from public.eros_contributions c),'[]'::jsonb),
 'expenses',coalesce((select jsonb_agg(e order by paid_on desc,id) from public.eros_expenses e),'[]'::jsonb),
 'transfers',coalesce((select jsonb_agg(t order by paid_on desc,id) from public.eros_transfers t),'[]'::jsonb),
 'documents',coalesce((select jsonb_agg(d order by updated_at desc) from public.eros_documents d where published),'[]'::jsonb),
 'news',coalesce((select jsonb_agg(n order by occurred_on desc) from public.eros_news n where published),'[]'::jsonb),
 'thanks',coalesce((select jsonb_agg(t order by updated_at desc) from public.eros_thanks t where published and not exists(select 1 from public.eros_contributions c where c.thank_id=t.id and c.status='active')),'[]'::jsonb),
 'changes',coalesce((select jsonb_agg(c order by occurred_at desc) from public.eros_changes c),'[]'::jsonb),
 'updated_at',(select max(v) from (
   select updated_at v from public.eros_campaign union all select updated_at from public.eros_stages
   union all select updated_at from public.eros_contributions union all select updated_at from public.eros_expenses
   union all select updated_at from public.eros_transfers union all select updated_at from public.eros_documents where published
   union all select updated_at from public.eros_news where published union all select updated_at from public.eros_thanks where published
 ) x)
);
$$;
revoke all on function public.eros_snapshot() from public;
grant execute on function public.eros_snapshot() to anon,authenticated;

create function public.eros_admin_data() returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
begin
 if not eros_private.is_owner() then raise exception 'Acceso exclusivo del propietario' using errcode='42501'; end if;
 return public.eros_snapshot() || jsonb_build_object(
  'documents',coalesce((select jsonb_agg(d order by updated_at desc) from public.eros_documents d),'[]'::jsonb),
  'news',coalesce((select jsonb_agg(n order by occurred_on desc) from public.eros_news n),'[]'::jsonb),
  'thanks',coalesce((select jsonb_agg(t) from public.eros_thanks t),'[]'::jsonb),
  'notes',coalesce((select jsonb_agg(n order by updated_at desc) from public.eros_notes n),'[]'::jsonb),
  'audit',coalesce((select jsonb_agg(a order by occurred_at desc) from public.eros_audit a),'[]'::jsonb)
 );
end;
$$;
revoke all on function public.eros_admin_data() from public;
grant execute on function public.eros_admin_data() to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('eros-files','eros-files',false,10485760,array['image/jpeg','image/png','image/webp','application/pdf']);
create policy eros_read_files on storage.objects for select to anon,authenticated using (
 bucket_id='eros-files' and (eros_private.is_owner() or exists(select 1 from public.eros_documents d where d.path=name and d.published and d.reviewed))
);
-- Solo altas: nunca se reemplaza un archivo público con un original privado.
create policy eros_upload_files on storage.objects for insert to authenticated with check (
 bucket_id='eros-files' and eros_private.is_owner() and name ~ '^uploads/[a-f0-9-]+\.(jpg|png|webp|pdf)$'
);
commit;
