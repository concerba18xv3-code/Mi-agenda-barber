-- ============================================================
-- MiAgenda Barber - Esquema completo para Supabase
-- Pega TODO este archivo en Supabase > SQL Editor > Run
-- ============================================================

create extension if not exists pgcrypto;

-- ---------- TABLAS ----------

create table if not exists public.shops (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  logo_url text,
  color text not null default '#111111',
  monthly_fee numeric not null default 249,
  active boolean not null default true,
  owner_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('admin','shop')),
  shop_id uuid references public.shops(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.services (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  name text not null,
  price numeric not null default 0,
  duration_min int not null default 30 check (duration_min > 0),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.barbers (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  name text not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- weekday: 0=domingo, 1=lunes, ... 6=sabado
create table if not exists public.hours (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  weekday int not null check (weekday between 0 and 6),
  open_time time not null default '10:00',
  close_time time not null default '20:00',
  closed boolean not null default false,
  unique (shop_id, weekday)
);

create table if not exists public.blocks (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  block_date date not null,
  reason text,
  created_at timestamptz not null default now()
);

create table if not exists public.appointments (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  service_id uuid references public.services(id) on delete set null,
  barber_id uuid references public.barbers(id) on delete set null,
  client_name text not null,
  client_phone text not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status text not null default 'confirmada'
    check (status in ('confirmada','completada','cancelada','no_asistio')),
  created_at timestamptz not null default now()
);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  amount numeric not null,
  period text not null, -- formato '2026-12' (año-mes que se esta pagando)
  paid_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists idx_appointments_shop_date on public.appointments (shop_id, starts_at);
create index if not exists idx_services_shop on public.services (shop_id);
create index if not exists idx_barbers_shop on public.barbers (shop_id);
create index if not exists idx_payments_shop on public.payments (shop_id, period);

-- ---------- FUNCIONES AUXILIARES ----------

create or replace function public.is_admin()
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  );
$$;

create or replace function public.my_shop_id()
returns uuid
language sql stable security definer set search_path = public
as $$
  select shop_id from public.profiles where id = auth.uid();
$$;

-- Horarios ocupados de una barberia en una fecha, SIN datos del cliente.
-- La pagina publica de reservas usa esto para calcular horarios libres
-- sin poder ver nombres ni telefonos de citas ajenas.
create or replace function public.get_busy_slots(p_shop_id uuid, p_date date)
returns table (barber_id uuid, starts_at timestamptz, ends_at timestamptz)
language sql stable security definer set search_path = public
as $$
  select a.barber_id, a.starts_at, a.ends_at
  from public.appointments a
  join public.shops s on s.id = a.shop_id
  where a.shop_id = p_shop_id
    and s.active = true
    and a.status <> 'cancelada'
    and (a.starts_at at time zone 'America/Ciudad_Juarez')::date = p_date;
$$;

grant execute on function public.get_busy_slots(uuid, date) to anon, authenticated;

-- ---------- ROW LEVEL SECURITY ----------

alter table public.shops enable row level security;
alter table public.profiles enable row level security;
alter table public.services enable row level security;
alter table public.barbers enable row level security;
alter table public.hours enable row level security;
alter table public.blocks enable row level security;
alter table public.appointments enable row level security;
alter table public.payments enable row level security;

-- PROFILES: cada quien ve el suyo; el admin ve y gestiona todos
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles
  for select using (id = auth.uid() or public.is_admin());

drop policy if exists profiles_admin_all on public.profiles;
create policy profiles_admin_all on public.profiles
  for all using (public.is_admin()) with check (public.is_admin());

-- SHOPS: publico solo ve barberias activas; el dueño ve/edita la suya; admin todo
drop policy if exists shops_public_select on public.shops;
create policy shops_public_select on public.shops
  for select using (active = true or public.is_admin() or id = public.my_shop_id());

drop policy if exists shops_owner_update on public.shops;
create policy shops_owner_update on public.shops
  for update using (id = public.my_shop_id() or public.is_admin())
  with check (id = public.my_shop_id() or public.is_admin());

drop policy if exists shops_admin_insert on public.shops;
create policy shops_admin_insert on public.shops
  for insert with check (public.is_admin());

drop policy if exists shops_admin_delete on public.shops;
create policy shops_admin_delete on public.shops
  for delete using (public.is_admin());

-- SERVICIOS / BARBEROS / HORARIOS / BLOQUEOS:
-- lectura publica (solo de barberias activas, para poder reservar),
-- escritura solo del dueño de esa barberia o del admin.
do $$
declare t text;
begin
  foreach t in array array['services','barbers','hours','blocks']
  loop
    execute format('drop policy if exists %I_public_select on public.%I', t, t);
    execute format(
      'create policy %I_public_select on public.%I for select using (
         public.is_admin()
         or shop_id = public.my_shop_id()
         or exists (select 1 from public.shops s where s.id = shop_id and s.active = true)
       )', t, t);
    execute format('drop policy if exists %I_owner_write on public.%I', t, t);
    execute format(
      'create policy %I_owner_write on public.%I for all
         using (public.is_admin() or shop_id = public.my_shop_id())
         with check (public.is_admin() or shop_id = public.my_shop_id())', t, t);
  end loop;
end $$;

-- CITAS: el publico solo puede CREAR una cita en una barberia activa.
-- Nadie sin sesion puede ver citas. El dueño ve/gestiona las de su barberia.
drop policy if exists appointments_public_insert on public.appointments;
create policy appointments_public_insert on public.appointments
  for insert with check (
    exists (select 1 from public.shops s where s.id = shop_id and s.active = true)
  );

drop policy if exists appointments_owner_select on public.appointments;
create policy appointments_owner_select on public.appointments
  for select using (public.is_admin() or shop_id = public.my_shop_id());

drop policy if exists appointments_owner_update on public.appointments;
create policy appointments_owner_update on public.appointments
  for update using (public.is_admin() or shop_id = public.my_shop_id())
  with check (public.is_admin() or shop_id = public.my_shop_id());

drop policy if exists appointments_owner_delete on public.appointments;
create policy appointments_owner_delete on public.appointments
  for delete using (public.is_admin() or shop_id = public.my_shop_id());

-- PAGOS: solo el admin los gestiona; la barberia puede ver los suyos
drop policy if exists payments_admin_all on public.payments;
create policy payments_admin_all on public.payments
  for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists payments_shop_select on public.payments;
create policy payments_shop_select on public.payments
  for select using (shop_id = public.my_shop_id());

-- ============================================================
-- DESPUES DE CORRER ESTO:
-- 1. Crea tu usuario en Authentication > Users (tu correo y contraseña).
-- 2. Copia tu UUID y corre esto cambiando el UUID, para hacerte admin:
--
--    insert into public.profiles (id, role) values ('TU-UUID-AQUI', 'admin');
--
-- 3. Para cada barberia: creala en el panel de administrador, crea el
--    usuario del dueño en Authentication > Users, y desde el panel
--    pega su UUID para ligarlo a su barberia.
-- ============================================================
