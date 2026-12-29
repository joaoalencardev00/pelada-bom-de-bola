-- ============================================================================
-- Pelada Bom de Bola! — migração: conferência de pagamento na presença
--
-- Como usar: no painel do Supabase, abra "SQL Editor", cole este arquivo
-- inteiro e clique em "Run". Pode rodar mais de uma vez sem problema
-- (é idempotente: não apaga dados nem duplica políticas).
-- Rode DEPOIS das migrações de ausência, admins e login
-- (migracao-ausente.sql, migracao-admins.sql e migracao-login.sql).
--
-- O que muda:
-- - Nova coluna public.attendance.paid (boolean, padrão false): a bolinha
--   verde da tela de presença. É só conferência de quem pagou — sem valor,
--   sem cobrança, sem Pix.
-- - Só admin aprovado marca/desmarca pagamento. Leitura continua pública
--   (a galera vê a bolinha), visitante continua confirmando presença pelo
--   link e conta normal continua confirmando a própria presença, mas
--   ninguém além do admin aprovado altera o `paid`: um gatilho preserva o
--   valor atual quando quem escreve não é admin aprovado, mesmo que tente
--   mandar outro valor direto na API.
-- - Marcar ausente não apaga pagamento já registrado (a pessoa pode ter
--   pago e faltado); "Limpar lista" no site zera confirmações, ausências
--   e pagamentos juntos, pela escrita do admin.
-- ============================================================================

alter table public.attendance
  add column if not exists paid boolean not null default false;

-- ----------------------------------------------------------------------------
-- Trava do pagamento: só admin aprovado altera `paid`.
-- Em INSERT de quem não é admin, nasce false; em UPDATE, o valor anterior
-- é mantido. As políticas de presença continuam as mesmas (visitante
-- confirma/desconfirma, ausência e pagamento são do admin).
-- ----------------------------------------------------------------------------

create or replace function public.guard_attendance_paid()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_approved_admin() then
    if tg_op = 'INSERT' then
      new.paid := false;
    else
      new.paid := old.paid;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists attendance_guard_paid on public.attendance;
create trigger attendance_guard_paid
  before insert or update on public.attendance
  for each row execute function public.guard_attendance_paid();

-- Leitura pública e escrita de presença como já estavam (reafirmado para a
-- migração ser completa sozinha, sem afrouxar nada).
grant select on public.attendance to anon, authenticated;
grant insert, update on public.attendance to anon, authenticated;
grant insert, update, delete on public.attendance to authenticated;
