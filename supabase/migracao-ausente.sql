-- ============================================================================
-- Pelada Bom de Bola! — migração: marcar jogador como ausente (faltou)
--
-- Como usar: no painel do Supabase, abra "SQL Editor", cole este arquivo
-- inteiro e clique em "Run". Pode rodar mais de uma vez sem problema
-- (é idempotente: não apaga dados nem duplica políticas).
--
-- O que muda: a presença ganha um terceiro estado além de confirmado/pendente:
-- "absent" (ausente, marcado pelo admin na hora do jogo quando a pessoa
-- falta). Quem está ausente não entra na seleção nem no sorteio de times.
--
-- Segurança: visitante sem login continua podendo confirmar/desconfirmar um
-- nome pelo link, mas NÃO pode criar, alterar nem apagar uma ausência.
-- Só usuário autenticado (o admin) mexe em ausência. Se você também for
-- rodar a migração de admins aprovados (migracao-admins.sql), rode esta
-- primeiro e aquela depois: ela aperta ainda mais as regras, exigindo
-- admin aprovado.
-- ============================================================================

-- Nova coluna de estado. Linhas antigas são preenchidas a partir da coluna
-- `confirmed` que já existia: confirmado continua confirmado, o resto vira
-- pendente. Ninguém perde confirmação com esta migração.
alter table public.attendance
  add column if not exists status text;

update public.attendance
set status = case when confirmed then 'confirmed' else 'pending' end
where status is null;

alter table public.attendance
  alter column status set default 'pending';

alter table public.attendance
  alter column status set not null;

alter table public.attendance
  drop constraint if exists attendance_status_check;
alter table public.attendance
  add constraint attendance_status_check
  check (status in ('confirmed', 'absent', 'pending'));

-- A coluna antiga `confirmed` continua existindo e o app mantém as duas em
-- acordo (confirmed = true só quando status = 'confirmed'), para versões
-- antigas do site continuarem funcionando.

-- ----------------------------------------------------------------------------
-- Políticas de presença
-- ----------------------------------------------------------------------------

-- Visitante confirma/desconfirma pelo link: só estados confirmed/pending,
-- e nunca por cima de uma ausência marcada pelo admin.
drop policy if exists "visitante confirma presenca" on public.attendance;
create policy "visitante confirma presenca" on public.attendance
  for insert to anon, authenticated
  with check (status in ('confirmed', 'pending'));

drop policy if exists "visitante atualiza presenca" on public.attendance;
create policy "visitante atualiza presenca" on public.attendance
  for update to anon, authenticated
  using (status in ('confirmed', 'pending'))
  with check (status in ('confirmed', 'pending'));

-- Admin autenticado faz tudo na presença, inclusive marcar/desfazer ausência
-- e apagar linhas. (A migração de admins troca "autenticado" por
-- "admin aprovado" nesta política.)
drop policy if exists "admin apaga presenca" on public.attendance;
drop policy if exists "admin escreve presenca" on public.attendance;
create policy "admin escreve presenca" on public.attendance
  for all to authenticated
  using (true)
  with check (true);

-- Permissões da Data API (as políticas acima decidem o que cada um pode).
grant select on public.attendance to anon, authenticated;
grant insert, update on public.attendance to anon, authenticated;
grant insert, update, delete on public.attendance to authenticated;
