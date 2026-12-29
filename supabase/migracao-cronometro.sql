-- ============================================================================
-- Pelada Bom de Bola! — migração do cronômetro sincronizado
--
-- Como usar: no painel do Supabase, abra "SQL Editor", cole este arquivo
-- inteiro e clique em "Run". Pode rodar mais de uma vez sem problema.
-- Rode DEPOIS das migrações de ausência, admins e login
-- (migracao-ausente.sql, migracao-admins.sql e migracao-login.sql), porque
-- a escrita do jogo ao vivo exige admin aprovado.
--
-- O que muda:
-- - Nova tabela public.live_match, com uma única linha (id = 'current')
--   guardando o jogo em andamento inteiro em JSONB: times, eventos e os
--   marcos do cronômetro de 10 minutos (iniciado em, pausado, tempo
--   acumulado e duração alvo). Qualquer aparelho lê e mostra o mesmo tempo
--   restante; fechar o celular não perde o tempo.
-- - Nova função public.server_now_ms(): a hora do servidor, para o app
--   corrigir a diferença do relógio de cada aparelho.
-- - Leitura pública (a galera acompanha o tempo e o placar), escrita e
--   exclusão só para admin aprovado. Visitante e conta normal não controlam
--   o cronômetro nem mexem no jogo ao vivo.
-- ============================================================================

create table if not exists public.live_match (
  id text primary key check (id = 'current'),
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists live_match_touch_updated_at on public.live_match;
create trigger live_match_touch_updated_at
  before update on public.live_match
  for each row execute function public.touch_updated_at();

alter table public.live_match enable row level security;

drop policy if exists "leitura publica" on public.live_match;
create policy "leitura publica" on public.live_match
  for select to anon, authenticated using (true);

drop policy if exists "admin escreve ao vivo" on public.live_match;
create policy "admin escreve ao vivo" on public.live_match
  for insert to authenticated
  with check (public.is_approved_admin());

drop policy if exists "admin atualiza ao vivo" on public.live_match;
create policy "admin atualiza ao vivo" on public.live_match
  for update to authenticated
  using (public.is_approved_admin())
  with check (public.is_approved_admin());

drop policy if exists "admin apaga ao vivo" on public.live_match;
create policy "admin apaga ao vivo" on public.live_match
  for delete to authenticated
  using (public.is_approved_admin());

grant select on public.live_match to anon, authenticated;
grant insert, update, delete on public.live_match to authenticated;

-- Hora do servidor em milissegundos desde a época Unix. O app compara com o
-- relógio do aparelho e corrige a diferença ao mostrar o tempo restante.
create or replace function public.server_now_ms()
returns bigint
language sql
stable
as $$
  select (extract(epoch from clock_timestamp()) * 1000)::bigint;
$$;

grant execute on function public.server_now_ms() to anon, authenticated;
