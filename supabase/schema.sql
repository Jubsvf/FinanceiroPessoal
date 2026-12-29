-- =============================================================================
-- FinPlan — Schema PostgreSQL + Row Level Security (Supabase)
-- Execute este script completo no SQL Editor do seu projeto Supabase.
-- =============================================================================

-- Extensão para geração de UUID
create extension if not exists "pgcrypto";

-- -----------------------------------------------------------------------------
-- Função auxiliar de atualização automática de updated_at
-- -----------------------------------------------------------------------------
create or replace function public.handle_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- 1. Contas e Caixinhas (accounts)
--    Tipos:
--      checking     -> Conta corrente / salário (dinheiro)
--      benefit      -> Vale-alimentação / refeição (SEPARADO de dinheiro!)
--      cash         -> Carteira / dinheiro físico
--      savings_goal -> Caixinha / reserva com meta opcional
--      credit_card  -> Cartão de crédito (fatura liquidada via transfer)
-- -----------------------------------------------------------------------------
create table if not exists public.accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  name text not null check (char_length(trim(name)) between 1 and 80),
  type text not null check (type in ('checking', 'benefit', 'cash', 'savings_goal', 'credit_card')),
  initial_balance_cents bigint not null default 0,
  goal_amount_cents bigint check (goal_amount_cents is null or goal_amount_cents > 0),
  color text not null default '#3F5A36' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  archived_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_accounts_user_active
  on public.accounts (user_id, type)
  where archived_at is null;

drop trigger if exists trg_accounts_updated_at on public.accounts;
create trigger trg_accounts_updated_at
  before update on public.accounts
  for each row execute function public.handle_updated_at();

-- -----------------------------------------------------------------------------
-- 2. Categorias (categories)
-- -----------------------------------------------------------------------------
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  name text not null check (char_length(trim(name)) between 1 and 60),
  kind text not null check (kind in ('income', 'expense')),
  color text not null default '#3F5A36' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  icon text not null default 'Tag',
  archived_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_categories_user_kind
  on public.categories (user_id, kind)
  where archived_at is null;

drop trigger if exists trg_categories_updated_at on public.categories;
create trigger trg_categories_updated_at
  before update on public.categories
  for each row execute function public.handle_updated_at();

-- -----------------------------------------------------------------------------
-- 3. Regras de Recorrência Mensal (recurrence_rules)
--    Sempre exige end_date OU max_occurrences (nunca infinito sem controle).
-- -----------------------------------------------------------------------------
create table if not exists public.recurrence_rules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  type text not null check (type in ('income', 'expense', 'transfer')),
  description text not null check (char_length(trim(description)) between 1 and 140),
  amount_cents bigint not null check (amount_cents > 0),
  day_of_month integer not null check (day_of_month between 1 and 31),
  start_date date not null,
  end_date date,
  max_occurrences integer check (max_occurrences is null or (max_occurrences between 1 and 120)),
  competence_offset_months integer not null default 0 check (competence_offset_months between 0 and 2),
  category_id uuid references public.categories(id) on delete set null,
  account_id uuid not null references public.accounts(id) on delete restrict,
  destination_account_id uuid references public.accounts(id) on delete restrict,
  payment_method text not null default 'other'
    check (payment_method in ('pix', 'credit', 'debit', 'cash', 'benefit', 'transfer', 'other')),
  notes text,
  active boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),

  constraint chk_recurrence_bounded
    check (end_date is not null or max_occurrences is not null),
  constraint chk_recurrence_date_order
    check (end_date is null or end_date >= start_date),
  constraint chk_recurrence_transfer_accounts
    check (
      (type = 'transfer' and destination_account_id is not null and destination_account_id <> account_id)
      or (type <> 'transfer' and destination_account_id is null)
    )
);

create index if not exists idx_recurrence_rules_user_active
  on public.recurrence_rules (user_id, active);

drop trigger if exists trg_recurrence_rules_updated_at on public.recurrence_rules;
create trigger trg_recurrence_rules_updated_at
  before update on public.recurrence_rules
  for each row execute function public.handle_updated_at();

-- -----------------------------------------------------------------------------
-- 4. Lançamentos (transactions)
--    Valores sempre em centavos inteiros positivos (amount_cents > 0).
--    transaction_date: data real em que o dinheiro caiu/saiu.
--    competence_month: mês YYYY-MM que o lançamento financia.
-- -----------------------------------------------------------------------------
create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  type text not null check (type in ('income', 'expense', 'transfer')),
  description text not null check (char_length(trim(description)) between 1 and 140),
  amount_cents bigint not null check (amount_cents > 0),
  transaction_date date not null,
  competence_month text not null check (competence_month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  due_date date,
  paid_at date,
  status text not null default 'paid' check (status in ('pending', 'paid')),
  category_id uuid references public.categories(id) on delete set null,
  account_id uuid not null references public.accounts(id) on delete restrict,
  destination_account_id uuid references public.accounts(id) on delete restrict,
  payment_method text not null default 'pix'
    check (payment_method in ('pix', 'credit', 'debit', 'cash', 'benefit', 'transfer', 'other')),
  notes text,
  installment_group_id uuid,
  installment_number integer check (installment_number is null or installment_number >= 1),
  installment_total integer check (installment_total is null or installment_total >= 2),
  recurrence_id uuid references public.recurrence_rules(id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),

  constraint chk_tx_transfer_accounts
    check (
      (type = 'transfer' and destination_account_id is not null and destination_account_id <> account_id)
      or (type <> 'transfer' and destination_account_id is null)
    ),
  constraint chk_tx_installment_consistency
    check (
      (installment_group_id is null and installment_number is null and installment_total is null)
      or (
        installment_group_id is not null
        and installment_number is not null
        and installment_total is not null
        and installment_number <= installment_total
      )
    )
);

-- Índices de performance para filtros do dashboard
create index if not exists idx_transactions_user_competence
  on public.transactions (user_id, competence_month desc, transaction_date desc);

create index if not exists idx_transactions_user_account
  on public.transactions (user_id, account_id);

create index if not exists idx_transactions_user_destination
  on public.transactions (user_id, destination_account_id)
  where destination_account_id is not null;

create index if not exists idx_transactions_user_installment_group
  on public.transactions (user_id, installment_group_id, installment_number)
  where installment_group_id is not null;

-- Chave única que impede duplicação de recorrência no mesmo mês de competência
create unique index if not exists uq_transactions_recurrence_month
  on public.transactions (user_id, recurrence_id, competence_month)
  where recurrence_id is not null;

drop trigger if exists trg_transactions_updated_at on public.transactions;
create trigger trg_transactions_updated_at
  before update on public.transactions
  for each row execute function public.handle_updated_at();

-- -----------------------------------------------------------------------------
-- Validação de integridade cross-user (impede vincular conta/categoria de outro user)
-- -----------------------------------------------------------------------------
create or replace function public.validate_transaction_ownership()
returns trigger
language plpgsql
as $$
begin
  if not exists (
    select 1 from public.accounts
    where id = new.account_id and user_id = new.user_id
  ) then
    raise exception 'Conta de origem inválida para esta usuária.';
  end if;

  if new.destination_account_id is not null and not exists (
    select 1 from public.accounts
    where id = new.destination_account_id and user_id = new.user_id
  ) then
    raise exception 'Conta de destino inválida para esta usuária.';
  end if;

  if new.category_id is not null and not exists (
    select 1 from public.categories
    where id = new.category_id and user_id = new.user_id
  ) then
    raise exception 'Categoria inválida para esta usuária.';
  end if;

  if new.recurrence_id is not null and not exists (
    select 1 from public.recurrence_rules
    where id = new.recurrence_id and user_id = new.user_id
  ) then
    raise exception 'Regra de recorrência inválida para esta usuária.';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_transactions_validate_ownership on public.transactions;
create trigger trg_transactions_validate_ownership
  before insert or update on public.transactions
  for each row execute function public.validate_transaction_ownership();

-- -----------------------------------------------------------------------------
-- Row Level Security (RLS) — Isolamento estrito por user_id = auth.uid()
-- -----------------------------------------------------------------------------
alter table public.accounts enable row level security;
alter table public.categories enable row level security;
alter table public.recurrence_rules enable row level security;
alter table public.transactions enable row level security;

-- accounts
drop policy if exists "accounts_select_own" on public.accounts;
create policy "accounts_select_own" on public.accounts
  for select using (user_id = auth.uid());

drop policy if exists "accounts_insert_own" on public.accounts;
create policy "accounts_insert_own" on public.accounts
  for insert with check (user_id = auth.uid());

drop policy if exists "accounts_update_own" on public.accounts;
create policy "accounts_update_own" on public.accounts
  for update using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "accounts_delete_own" on public.accounts;
create policy "accounts_delete_own" on public.accounts
  for delete using (user_id = auth.uid());

-- categories
drop policy if exists "categories_select_own" on public.categories;
create policy "categories_select_own" on public.categories
  for select using (user_id = auth.uid());

drop policy if exists "categories_insert_own" on public.categories;
create policy "categories_insert_own" on public.categories
  for insert with check (user_id = auth.uid());

drop policy if exists "categories_update_own" on public.categories;
create policy "categories_update_own" on public.categories
  for update using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "categories_delete_own" on public.categories;
create policy "categories_delete_own" on public.categories
  for delete using (user_id = auth.uid());

-- recurrence_rules
drop policy if exists "recurrence_rules_select_own" on public.recurrence_rules;
create policy "recurrence_rules_select_own" on public.recurrence_rules
  for select using (user_id = auth.uid());

drop policy if exists "recurrence_rules_insert_own" on public.recurrence_rules;
create policy "recurrence_rules_insert_own" on public.recurrence_rules
  for insert with check (user_id = auth.uid());

drop policy if exists "recurrence_rules_update_own" on public.recurrence_rules;
create policy "recurrence_rules_update_own" on public.recurrence_rules
  for update using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "recurrence_rules_delete_own" on public.recurrence_rules;
create policy "recurrence_rules_delete_own" on public.recurrence_rules
  for delete using (user_id = auth.uid());

-- transactions
drop policy if exists "transactions_select_own" on public.transactions;
create policy "transactions_select_own" on public.transactions
  for select using (user_id = auth.uid());

drop policy if exists "transactions_insert_own" on public.transactions;
create policy "transactions_insert_own" on public.transactions
  for insert with check (user_id = auth.uid());

drop policy if exists "transactions_update_own" on public.transactions;
create policy "transactions_update_own" on public.transactions
  for update using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "transactions_delete_own" on public.transactions;
create policy "transactions_delete_own" on public.transactions
  for delete using (user_id = auth.uid());

-- -----------------------------------------------------------------------------
-- 5. Atualização aditiva: Prazo em Caixinhas (target_date)
-- -----------------------------------------------------------------------------
alter table public.accounts
  add column if not exists target_date date;

-- -----------------------------------------------------------------------------
-- 6. Lista de Desejos (wishlist_items)
-- -----------------------------------------------------------------------------
create table if not exists public.wishlist_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  name text not null check (char_length(trim(name)) between 1 and 140),
  url text,
  price_cents bigint not null check (price_cents > 0),
  saved_date date not null default current_date,
  status text not null default 'saved' check (status in ('saved', 'bought', 'gave_up')),
  notes text,
  linked_transaction_id uuid references public.transactions(id) on delete set null,
  resolved_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_wishlist_items_user_status
  on public.wishlist_items (user_id, status, saved_date desc);

drop trigger if exists trg_wishlist_items_updated_at on public.wishlist_items;
create trigger trg_wishlist_items_updated_at
  before update on public.wishlist_items
  for each row execute function public.handle_updated_at();

alter table public.wishlist_items enable row level security;

drop policy if exists "wishlist_select_own" on public.wishlist_items;
create policy "wishlist_select_own" on public.wishlist_items
  for select using (user_id = auth.uid());

drop policy if exists "wishlist_insert_own" on public.wishlist_items;
create policy "wishlist_insert_own" on public.wishlist_items
  for insert with check (user_id = auth.uid());

drop policy if exists "wishlist_update_own" on public.wishlist_items;
create policy "wishlist_update_own" on public.wishlist_items
  for update using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "wishlist_delete_own" on public.wishlist_items;
create policy "wishlist_delete_own" on public.wishlist_items
  for delete using (user_id = auth.uid());

-- -----------------------------------------------------------------------------
-- 7. Atualização aditiva: Garantir todas as colunas em recurrence_rules
--    (Corrige tabelas criadas com versões antigas sem apagar dados existentes)
-- -----------------------------------------------------------------------------
alter table public.recurrence_rules
  add column if not exists type text not null default 'expense',
  add column if not exists description text not null default '',
  add column if not exists amount_cents bigint not null default 1,
  add column if not exists day_of_month integer not null default 1,
  add column if not exists start_date date not null default current_date,
  add column if not exists end_date date,
  add column if not exists max_occurrences integer,
  add column if not exists competence_offset_months integer not null default 0,
  add column if not exists category_id uuid references public.categories(id) on delete set null,
  add column if not exists account_id uuid references public.accounts(id) on delete restrict,
  add column if not exists destination_account_id uuid references public.accounts(id) on delete restrict,
  add column if not exists payment_method text not null default 'other',
  add column if not exists notes text,
  add column if not exists active boolean not null default true,
  add column if not exists created_at timestamptz not null default timezone('utc', now()),
  add column if not exists updated_at timestamptz not null default timezone('utc', now());

-- Remove NOT NULL de colunas antigas (ex.: start_month) que não são mais enviadas pelo app
do $$
declare
  col record;
begin
  for col in
    select column_name
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'recurrence_rules'
      and is_nullable = 'NO'
      and column_default is null
      and column_name not in (
        'id', 'user_id', 'type', 'description', 'amount_cents',
        'day_of_month', 'start_date', 'competence_offset_months',
        'account_id', 'payment_method', 'active', 'created_at', 'updated_at'
      )
  loop
    execute format(
      'alter table public.recurrence_rules alter column %I drop not null',
      col.column_name
    );
  end loop;
end $$;

-- Remove constraint legada que impedia lançamentos sem categoria ("Sem categoria")
alter table public.transactions
  drop constraint if exists transactions_type_links_chk;

notify pgrst, 'reload schema';

