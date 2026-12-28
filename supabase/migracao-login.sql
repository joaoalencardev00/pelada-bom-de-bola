-- ============================================================================
-- Pelada Bom de Bola! — migração: login normal e vínculo com o jogador
--
-- Como usar: no painel do Supabase, abra "SQL Editor", cole este arquivo
-- inteiro e clique em "Run". Pode rodar mais de uma vez sem problema
-- (é idempotente: não apaga dados nem duplica políticas).
-- Rode DEPOIS das migrações de ausência e de admins aprovados
-- (migracao-ausente.sql e migracao-admins.sql), nesta ordem.
--
-- O que muda:
-- - Nova tabela public.profiles: vincula uma conta normal (login com
--   e-mail/senha) a um jogador do elenco, para a pessoa ver "minhas stats"
--   e confirmar a própria presença. Cada jogador só pode estar vinculado a
--   uma conta, e cada conta a um jogador.
-- - Papéis, sem fechar o site: visitante vê tudo e confirma presença pelo
--   link; usuário normal logado vê as estatísticas e confirma a presença
--   do jogador vinculado (só a dele); admin pendente aguarda aprovação;
--   admin aprovado cadastra/edita jogadores e estrelas, marca ausência e
--   aprova pedidos. Conta normal NÃO vira admin sozinha.
-- - A leitura das estatísticas continua pública: login é opção, não barreira.
--
-- Vínculo é por seleção simples do próprio nome (modelo de confiança entre
-- amigos, igual à confirmação pelo link). Se alguém vincular o nome errado,
-- o admin aprovado consegue desfazer o vínculo nesta tabela, e a própria
-- pessoa também pode desvincular no site.
-- ============================================================================

create table if not exists public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  player_id text not null unique references public.players (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists profiles_touch_updated_at on public.profiles;
create trigger profiles_touch_updated_at
  before update on public.profiles
  for each row execute function public.touch_updated_at();

alter table public.profiles enable row level security;

-- Leitura: a própria conta vê o vínculo dela; admin aprovado vê todos
-- (para desfazer vínculo errado). Não é público: e-mail não vaza para a galera.
drop policy if exists "ve o proprio vinculo ou admin ve todos" on public.profiles;
create policy "ve o proprio vinculo ou admin ve todos" on public.profiles
  for select to authenticated
  using (user_id = auth.uid() or public.is_approved_admin());

-- Vincular/trocar: só a própria conta, com o e-mail dela. A unicidade de
-- player_id impede duas contas no mesmo jogador.
drop policy if exists "vincula o proprio jogador" on public.profiles;
create policy "vincula o proprio jogador" on public.profiles
  for insert to authenticated
  with check (user_id = auth.uid() and email = (auth.jwt() ->> 'email'));

drop policy if exists "troca o proprio vinculo" on public.profiles;
create policy "troca o proprio vinculo" on public.profiles
  for update to authenticated
  using (user_id = auth.uid() or public.is_approved_admin())
  with check (
    public.is_approved_admin()
    or (user_id = auth.uid() and email = (auth.jwt() ->> 'email'))
  );

-- Desvincular: a própria conta ou o admin aprovado.
drop policy if exists "desvincula o proprio ou admin" on public.profiles;
create policy "desvincula o proprio ou admin" on public.profiles
  for delete to authenticated
  using (user_id = auth.uid() or public.is_approved_admin());

grant select, insert, update, delete on public.profiles to authenticated;

-- ----------------------------------------------------------------------------
-- Presença do usuário logado: se a conta tem jogador vinculado, ela só
-- escreve a presença dele (confirmar/desconfirmar). Sem vínculo, vale a
-- regra do visitante. Ausência continua só do admin aprovado, e o visitante
-- sem login continua confirmando pelo link como antes.
-- ----------------------------------------------------------------------------

create or replace function public.can_write_attendance(target_player_id text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    auth.uid() is null
    or public.is_approved_admin()
    or not exists (select 1 from public.profiles where user_id = auth.uid())
    or exists (
      select 1 from public.profiles
      where user_id = auth.uid() and player_id = target_player_id
    );
$$;

grant execute on function public.can_write_attendance(text) to anon, authenticated;

drop policy if exists "visitante confirma presenca" on public.attendance;
create policy "visitante confirma presenca" on public.attendance
  for insert to anon, authenticated
  with check (
    (status in ('confirmed', 'pending') and public.can_write_attendance(player_id))
    or public.is_approved_admin()
  );

drop policy if exists "visitante atualiza presenca" on public.attendance;
create policy "visitante atualiza presenca" on public.attendance
  for update to anon, authenticated
  using (
    (status in ('confirmed', 'pending') and public.can_write_attendance(player_id))
    or public.is_approved_admin()
  )
  with check (
    (status in ('confirmed', 'pending') and public.can_write_attendance(player_id))
    or public.is_approved_admin()
  );
