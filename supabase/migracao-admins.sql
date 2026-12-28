-- ============================================================================
-- Pelada Bom de Bola! — migração: admins aprovados (pedir para ser admin)
--
-- Como usar: no painel do Supabase, abra "SQL Editor", cole este arquivo
-- inteiro e clique em "Run". Pode rodar mais de uma vez sem problema
-- (é idempotente: não apaga dados nem duplica políticas).
-- Rode DEPOIS da migração de ausência (migracao-ausente.sql), se for rodar
-- as duas; este arquivo também cria a coluna de status da presença caso ela
-- ainda não exista, então ele funciona sozinho.
--
-- O que muda:
-- - Nova tabela public.admins: cada conta que pede para ser admin entra como
--   "pending" (pendente), sem poder de escrita nenhum. O admin já aprovado
--   (o João) aprova ou recusa no próprio site, na tela /admin.
-- - As políticas de escrita do elenco, partidas, peladas, estrelas e
--   ausência passam a exigir admin APROVADO. Não basta mais estar
--   autenticado: conta pendente ou recusada não escreve nada disso.
-- - Limite de 3 admins aprovados no total (o João + dois amigos), garantido
--   no banco por gatilho, não só na tela.
-- - Visitante continua vendo tudo e confirmando presença pelo link.
--
-- PRIMEIRO ADMIN (importante): a conta do João já existe, mas ela só vira
-- "aprovada" depois desta migração. O caminho é: rode este SQL, abra o site,
-- entre em /admin com a conta do João e toque em "Ativar meu admin".
-- Enquanto não houver nenhum admin aprovado, a primeira conta conectada
-- pode se ativar assim. Por segurança, faça isso logo depois de rodar o SQL
-- e só depois ligue "Allow new users to sign up" no Supabase Auth
-- (Authentication > Sign In / Providers > Email) para os amigos poderem
-- criar conta e pedir admin. Com este fluxo, o cadastro de contas precisa
-- ficar LIGADO: a proteção passa a ser a aprovação, não o cadastro fechado.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Presença: garante a coluna de status (mesmo conteúdo da migração de
-- ausência, para este arquivo funcionar sozinho)
-- ----------------------------------------------------------------------------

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

-- ----------------------------------------------------------------------------
-- Tabela de admins e pedidos
-- ----------------------------------------------------------------------------

create table if not exists public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected')),
  requested_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists admins_touch_updated_at on public.admins;
create trigger admins_touch_updated_at
  before update on public.admins
  for each row execute function public.touch_updated_at();

-- Quem é admin aprovado? Função com security definer para as políticas
-- consultarem a tabela sem cair em recursão de RLS.
create or replace function public.is_approved_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.admins
    where user_id = auth.uid()
      and status = 'approved'
  );
$$;

-- Ainda não há nenhum admin aprovado? Usado só para ativar o primeiro admin.
create or replace function public.admin_bootstrap_available()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select not exists (
    select 1 from public.admins where status = 'approved'
  );
$$;

-- Limite de 3 admins aprovados no total, valendo mesmo se alguém tentar
-- aprovar direto pela API.
create or replace function public.enforce_admin_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'approved'
     and (tg_op = 'INSERT' or old.status is distinct from 'approved')
     and (select count(*) from public.admins where status = 'approved') >= 3 then
    raise exception 'Limite de 3 admins aprovados atingido.';
  end if;
  return new;
end;
$$;

drop trigger if exists admins_enforce_limit on public.admins;
create trigger admins_enforce_limit
  before insert or update on public.admins
  for each row execute function public.enforce_admin_limit();

alter table public.admins enable row level security;

-- Leitura: cada conta vê o próprio pedido; admin aprovado vê todos
-- (para aprovar/recusar na tela /admin). E-mail de admin não é público.
drop policy if exists "ve o proprio pedido ou admin ve todos" on public.admins;
create policy "ve o proprio pedido ou admin ve todos" on public.admins
  for select to authenticated
  using (user_id = auth.uid() or public.is_approved_admin());

-- Pedir para ser admin: a conta cria o próprio pedido, sempre pendente,
-- com o e-mail da própria conta. Exceção única: se ainda não houver
-- nenhum admin aprovado, a primeira conta pode se registrar já aprovada
-- (ativação do primeiro admin, feita pelo João logo após a migração).
drop policy if exists "pede para ser admin" on public.admins;
create policy "pede para ser admin" on public.admins
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and email = (auth.jwt() ->> 'email')
    and (
      status = 'pending'
      or (status = 'approved' and public.admin_bootstrap_available())
    )
  );

-- Atualizar: admin aprovado aprova/recusa qualquer pedido. A própria conta
-- pode reenviar um pedido recusado (volta para pendente) e, enquanto não
-- houver admin aprovado, ativar o próprio admin. Ninguém se aprova sozinho
-- depois que o primeiro admin existe.
drop policy if exists "admin decide e dono reenvia" on public.admins;
create policy "admin decide e dono reenvia" on public.admins
  for update to authenticated
  using (public.is_approved_admin() or user_id = auth.uid())
  with check (
    public.is_approved_admin()
    or (
      user_id = auth.uid()
      and email = (auth.jwt() ->> 'email')
      and (
        status = 'pending'
        or (status = 'approved' and public.admin_bootstrap_available())
      )
    )
  );

-- Apagar pedido/admin: só admin aprovado.
drop policy if exists "admin apaga pedido" on public.admins;
create policy "admin apaga pedido" on public.admins
  for delete to authenticated
  using (public.is_approved_admin());

grant select, insert, update, delete on public.admins to authenticated;
grant execute on function public.is_approved_admin() to anon, authenticated;
grant execute on function public.admin_bootstrap_available() to anon, authenticated;

-- ----------------------------------------------------------------------------
-- Escrita nas tabelas principais: só admin APROVADO.
-- Conta pendente/recusada, mesmo autenticada, não escreve nada aqui.
-- ----------------------------------------------------------------------------

drop policy if exists "admin escreve" on public.players;
create policy "admin escreve" on public.players
  for all to authenticated
  using (public.is_approved_admin())
  with check (public.is_approved_admin());

drop policy if exists "admin escreve" on public.matches;
create policy "admin escreve" on public.matches
  for all to authenticated
  using (public.is_approved_admin())
  with check (public.is_approved_admin());

drop policy if exists "admin escreve" on public.peladas;
create policy "admin escreve" on public.peladas
  for all to authenticated
  using (public.is_approved_admin())
  with check (public.is_approved_admin());

drop policy if exists "admin escreve" on public.star_adjustments;
create policy "admin escreve" on public.star_adjustments
  for all to authenticated
  using (public.is_approved_admin())
  with check (public.is_approved_admin());

-- ----------------------------------------------------------------------------
-- Presença: visitante e conta não aprovada só confirmam/desconfirmam
-- (confirmed/pending), nunca por cima de uma ausência. Marcar/desfazer
-- ausência e apagar linha é só do admin aprovado.
-- ----------------------------------------------------------------------------

drop policy if exists "visitante confirma presenca" on public.attendance;
create policy "visitante confirma presenca" on public.attendance
  for insert to anon, authenticated
  with check (status in ('confirmed', 'pending') or public.is_approved_admin());

drop policy if exists "visitante atualiza presenca" on public.attendance;
create policy "visitante atualiza presenca" on public.attendance
  for update to anon, authenticated
  using (status in ('confirmed', 'pending') or public.is_approved_admin())
  with check (status in ('confirmed', 'pending') or public.is_approved_admin());

drop policy if exists "admin apaga presenca" on public.attendance;
drop policy if exists "admin escreve presenca" on public.attendance;
create policy "admin escreve presenca" on public.attendance
  for all to authenticated
  using (public.is_approved_admin())
  with check (public.is_approved_admin());

-- Permissões da Data API (as políticas acima decidem o que cada um pode).
grant select on public.players, public.matches, public.peladas, public.attendance, public.star_adjustments to anon, authenticated;
grant insert, update, delete on public.players, public.matches, public.peladas, public.star_adjustments to authenticated;
grant insert, update on public.attendance to anon, authenticated;
grant delete on public.attendance to authenticated;
