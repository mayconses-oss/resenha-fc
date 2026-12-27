-- Resenha FC — esquema Supabase (Postgres)
-- Rode no Supabase: SQL Editor > New query > cole e Run.
-- Tabela única "app_state" guarda todo o estado do app (plantel, sorteio, placar, pagamentos, caixa)
-- em JSON. É simples e suficiente para 1 pelada / poucos ADMs. Para várias peladas no futuro,
-- crie uma tabela por entidade (players, matches, transactions) — ver README.

create table if not exists public.app_state (
  id bigint primary key,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- Permite leitura e escrita pública com a anon key (app sem login).
-- Para produção com login, troque por políticas por usuário (auth.uid()).
alter table public.app_state enable row level security;

drop policy if exists "leitura publica" on public.app_state;
create policy "leitura publica" on public.app_state for select using (true);

drop policy if exists "escrita publica" on public.app_state;
create policy "escrita publica" on public.app_state for all using (true) with check (true);

-- Realtime (para os ADMs verem mudanças na hora)
-- No Supabase: Database > Replication > ative "app_state" na publicação supabase_realtime.
-- Se não ativar, o app continua funcionando; os outros ADMs veem a mudança ao recarregar.
insert into public.app_state (id, data) values (1, '{}'::jsonb)
on conflict (id) do nothing;
