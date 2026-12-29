-- ============================================================================
-- Pelada Bom de Bola! — migração do agendamento de pelada
--
-- Como usar: no painel do Supabase, abra "SQL Editor", cole este arquivo
-- inteiro e clique em "Run". Pode rodar mais de uma vez sem problema, e não
-- apaga nenhum dado (elenco, presença, pagamentos e histórico ficam intactos).
-- Rode DEPOIS da migração de admins (migracao-admins.sql), porque a escrita
-- dos agendamentos exige admin aprovado.
--
-- O que muda:
-- - Nova tabela public.scheduled_peladas, guardando cada pelada agendada
--   (nome, data/hora de início, local e observação) em JSONB, no mesmo
--   padrão das tabelas players/matches/peladas.
-- - Leitura pública: todo mundo vê a próxima pelada e confirma presença
--   sabendo o dia, a hora e o local.
-- - Escrita e exclusão só para admin aprovado: visitante e conta normal
--   não agendam, não editam e não cancelam.
-- - Enquanto esta migração não for rodada, o app não quebra: o agendamento
--   fica guardado no aparelho do admin e sobe quando a tabela existir.
-- ============================================================================

create table if not exists public.scheduled_peladas (
  id text primary key,
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists scheduled_peladas_touch_updated_at on public.scheduled_peladas;
create trigger scheduled_peladas_touch_updated_at
  before update on public.scheduled_peladas
  for each row execute function public.touch_updated_at();

alter table public.scheduled_peladas enable row level security;

drop policy if exists "leitura publica" on public.scheduled_peladas;
create policy "leitura publica" on public.scheduled_peladas
  for select to anon, authenticated using (true);

drop policy if exists "admin agenda" on public.scheduled_peladas;
create policy "admin agenda" on public.scheduled_peladas
  for insert to authenticated
  with check (public.is_approved_admin());

drop policy if exists "admin atualiza agendamento" on public.scheduled_peladas;
create policy "admin atualiza agendamento" on public.scheduled_peladas
  for update to authenticated
  using (public.is_approved_admin())
  with check (public.is_approved_admin());

drop policy if exists "admin cancela agendamento" on public.scheduled_peladas;
create policy "admin cancela agendamento" on public.scheduled_peladas
  for delete to authenticated
  using (public.is_approved_admin());

grant select on public.scheduled_peladas to anon, authenticated;
grant insert, update, delete on public.scheduled_peladas to authenticated;
