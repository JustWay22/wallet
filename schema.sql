-- Выполните целиком в Supabase: SQL Editor -> New query -> Run.
-- Суммы хранятся в центах (bigint), чтобы не было ошибок округления.

create table if not exists public.users (
  id         bigint primary key,                      -- Telegram ID
  name       text   not null default '',
  username   text   not null default '',
  balance    bigint not null default 0 check (balance >= 0),
  created_at timestamptz not null default now(),
  last_seen  timestamptz not null default now()
);

create table if not exists public.checks (
  code       text primary key,
  amount     bigint not null check (amount > 0),
  owner      bigint not null references public.users(id),
  used       boolean not null default false,
  used_by    bigint,
  created_at timestamptz not null default now()
);
create index if not exists checks_owner_idx on public.checks(owner, created_at desc);

-- Закрываем прямой доступ из браузера: политик нет, ходит только сервер (service_role).
alter table public.users  enable row level security;
alter table public.checks enable row level security;

-- Вход / обновление профиля
create or replace function public.upsert_user(p_id bigint, p_name text, p_username text)
returns public.users language plpgsql security definer set search_path = public as $$
declare r public.users;
begin
  insert into users(id, name, username) values (p_id, p_name, p_username)
  on conflict (id) do update set name = excluded.name, username = excluded.username, last_seen = now()
  returning * into r;
  return r;
end $$;

-- Создание чека: списание и запись чека одной транзакцией
create or replace function public.create_check(p_owner bigint, p_amount bigint, p_code text)
returns json language plpgsql security definer set search_path = public as $$
declare nb bigint;
begin
  if p_amount is null or p_amount <= 0 or p_amount > 100000000 then
    raise exception 'Некорректная сумма' using errcode = 'P0001';
  end if;
  update users set balance = balance - p_amount where id = p_owner and balance >= p_amount returning balance into nb;
  if not found then raise exception 'Недостаточно средств' using errcode = 'P0001'; end if;
  insert into checks(code, amount, owner) values (p_code, p_amount, p_owner);
  return json_build_object('balance', nb, 'code', p_code, 'amount', p_amount);
end $$;

-- Активация промокода: защита от двойной активации
create or replace function public.redeem_check(p_user bigint, p_code text)
returns json language plpgsql security definer set search_path = public as $$
declare amt bigint; nb bigint; c text := upper(trim(p_code));
begin
  update checks set used = true, used_by = p_user where code = c and not used returning amount into amt;
  if not found then
    if exists(select 1 from checks where code = c) then
      raise exception 'Этот промокод уже использован' using errcode = 'P0001';
    end if;
    raise exception 'Такого промокода нет' using errcode = 'P0001';
  end if;
  update users set balance = balance + amt where id = p_user returning balance into nb;
  return json_build_object('balance', nb, 'amount', amt);
end $$;

-- Админ: изменение баланса (add / sub / set)
create or replace function public.admin_balance(p_id bigint, p_mode text, p_amount bigint)
returns public.users language plpgsql security definer set search_path = public as $$
declare r public.users; nb bigint;
begin
  select * into r from users where id = p_id for update;
  if not found then raise exception 'Пользователь не найден' using errcode = 'P0001'; end if;
  if p_amount is null or p_amount < 0 or p_amount > 1000000000000 then
    raise exception 'Некорректная сумма' using errcode = 'P0001';
  end if;
  nb := case p_mode when 'set' then p_amount when 'add' then r.balance + p_amount when 'sub' then r.balance - p_amount end;
  if nb is null then raise exception 'Некорректная операция' using errcode = 'P0001'; end if;
  if nb < 0 then raise exception 'Нельзя уйти в минус' using errcode = 'P0001'; end if;
  update users set balance = nb where id = p_id returning * into r;
  return r;
end $$;

-- Функции доступны только серверу
revoke all on function public.upsert_user(bigint,text,text)        from public, anon, authenticated;
revoke all on function public.create_check(bigint,bigint,text)     from public, anon, authenticated;
revoke all on function public.redeem_check(bigint,text)            from public, anon, authenticated;
revoke all on function public.admin_balance(bigint,text,bigint)    from public, anon, authenticated;
grant execute on function public.upsert_user(bigint,text,text)     to service_role;
grant execute on function public.create_check(bigint,bigint,text)  to service_role;
grant execute on function public.redeem_check(bigint,text)         to service_role;
grant execute on function public.admin_balance(bigint,text,bigint) to service_role;
