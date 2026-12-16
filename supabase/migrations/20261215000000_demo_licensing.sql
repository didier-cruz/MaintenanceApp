-- Licencias de la versión demo.
--
-- Cada usuario de demo recibe un código. En su primer uso el código queda ligado
-- al teléfono (id de Android) y vence a los 7 días. Cada equipo terminado consume
-- un uso; con 5 usos, o al vencer, el código queda bloqueado.
--
-- Las tablas no son accesibles desde la API pública: RLS activo y sin políticas.
-- La app solo puede llamar a las dos funciones de abajo (security definer).

create table public.demo_codes (
  code          text primary key,
  label         text not null,
  device_id     text,
  activated_at  timestamptz,
  expires_at    timestamptz,
  max_uses      int not null default 5,
  valid_days    int not null default 7,
  revoked       boolean not null default false,
  created_at    timestamptz not null default now()
);

create table public.demo_uses (
  id             bigint generated always as identity primary key,
  code           text not null references public.demo_codes(code) on delete cascade,
  equipment_key  text not null,
  used_at        timestamptz not null default now(),
  unique (code, equipment_key)
);

-- Interruptor general: si ends_at ya pasó, toda la demo queda bloqueada.
create table public.demo_settings (
  id       int primary key default 1 check (id = 1),
  ends_at  timestamptz
);
insert into public.demo_settings (id, ends_at) values (1, null);

alter table public.demo_codes    enable row level security;
alter table public.demo_uses     enable row level security;
alter table public.demo_settings enable row level security;
revoke all on public.demo_codes, public.demo_uses, public.demo_settings from anon, authenticated;

-- Estado de un código ya cargado. No modifica nada.
create or replace function public._demo_state(c public.demo_codes)
returns jsonb
language plpgsql
stable
set search_path = public
as $$
declare
  used int;
  global_end timestamptz;
  st text := 'active';
begin
  select count(*) into used from demo_uses where code = c.code;
  select ends_at into global_end from demo_settings where id = 1;
  if c.revoked then
    st := 'revoked';
  elsif (c.expires_at is not null and now() >= c.expires_at) or (global_end is not null and now() >= global_end) then
    st := 'expired';
  elsif used >= c.max_uses then
    st := 'exhausted';
  end if;
  return jsonb_build_object(
    'ok', st = 'active',
    'status', st,
    'label', c.label,
    'used', used,
    'remaining', greatest(c.max_uses - used, 0),
    'max', c.max_uses,
    'expires_at', c.expires_at
  );
end;
$$;

-- Activa el código en este teléfono, o devuelve su estado si ya estaba activado aquí.
create or replace function public.demo_activate(p_code text, p_device text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  c demo_codes;
begin
  if coalesce(trim(p_device), '') = '' then
    return jsonb_build_object('ok', false, 'status', 'invalid');
  end if;
  select * into c from demo_codes where code = upper(trim(p_code)) for update;
  if not found then
    return jsonb_build_object('ok', false, 'status', 'invalid');
  end if;
  if c.device_id is null then
    update demo_codes
       set device_id = p_device, activated_at = now(), expires_at = now() + make_interval(days => c.valid_days)
     where code = c.code
     returning * into c;
  elsif c.device_id <> p_device then
    return jsonb_build_object('ok', false, 'status', 'other_device');
  end if;
  return _demo_state(c);
end;
$$;

-- Descuenta un uso por equipo terminado. El mismo equipo de la misma ronda no se cobra dos veces.
create or replace function public.demo_consume(p_code text, p_device text, p_equipment_key text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  c demo_codes;
  s jsonb;
begin
  select * into c from demo_codes where code = upper(trim(p_code)) for update;
  if not found or c.device_id is null then
    return jsonb_build_object('ok', false, 'status', 'invalid');
  end if;
  if c.device_id <> p_device then
    return jsonb_build_object('ok', false, 'status', 'other_device');
  end if;
  if exists (select 1 from demo_uses where code = c.code and equipment_key = p_equipment_key) then
    return _demo_state(c) || jsonb_build_object('ok', true, 'repeat', true);
  end if;
  s := _demo_state(c);
  if not (s->>'ok')::boolean then
    return s;
  end if;
  insert into demo_uses (code, equipment_key) values (c.code, left(p_equipment_key, 200));
  return _demo_state(c) || jsonb_build_object('ok', true);
end;
$$;

revoke all on function public._demo_state(public.demo_codes) from public, anon, authenticated;
revoke all on function public.demo_activate(text, text) from public;
revoke all on function public.demo_consume(text, text, text) from public;
grant execute on function public.demo_activate(text, text) to anon;
grant execute on function public.demo_consume(text, text, text) to anon;
