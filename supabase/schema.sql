-- ============================================================================
-- Pelada Bom de Bola! — schema do servidor básico (Supabase)
--
-- Como usar: no painel do Supabase, abra "SQL Editor", cole este arquivo
-- inteiro e clique em "Run". Pode rodar mais de uma vez sem problema
-- (é idempotente: não apaga dados nem duplica políticas).
--
-- Modelo: cada tabela principal guarda o objeto completo do app numa coluna
-- JSONB chamada "data", com o mesmo id que o app já usa no aparelho. Isso
-- mantém o servidor simples e fiel ao modelo atual (elenco com estrelas,
-- partidas com eventos, peladas com fila de times). A presença tem tabela
-- própria e enxuta, porque é a única coisa que visitante sem login escreve.
--
-- Segurança (RLS): leitura pública para a galera ver tudo; escrita nas
-- tabelas principais só para admin APROVADO (tabela public.admins, no fim
-- deste arquivo); na presença, visitante confirma/desconfirma pelo link,
-- conta vinculada só confirma a própria presença e ausência (faltou) é só
-- do admin aprovado. Conta normal e pedido de admin pendente não escrevem
-- elenco, partidas nem estrelas. A chave anon do site é pública; quem
-- protege os dados são estas políticas. Nunca coloque a chave
-- service_role no site: ela ignora todas estas regras.
--
-- Este arquivo já inclui as migrações de ausência, admins aprovados e
-- login normal: rodar ele inteiro de uma vez deixa o banco no estado
-- final, tanto em projeto novo quanto em projeto que já estava no ar.
-- Depois de rodar, o organizador entra em /admin e toca em "Ativar meu
-- admin" (primeiro admin), e só então liga "Allow new users to sign up"
-- no Supabase Auth para os amigos criarem conta e pedirem admin.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Tabelas
-- ----------------------------------------------------------------------------

-- Elenco: nome, apelido, posição e estrelas (nível 1-5) dentro de "data".
create table if not exists public.players (
  id text primary key,
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Partidas encerradas (histórico), incluindo os jogos de pelada e os eventos
-- de gol/assistência dentro de "data".
create table if not exists public.matches (
  id text primary key,
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Peladas (modo quem-ganha-fica): times, jogos disputados e campeão em "data".
create table if not exists public.peladas (
  id text primary key,
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Presença para a próxima pelada: uma linha por jogador do elenco.
-- Se o jogador for excluído do elenco, a linha de presença some junto.
create table if not exists public.attendance (
  player_id text primary key references public.players (id) on delete cascade,
  confirmed boolean not null default false,
  status text not null default 'pending'
    check (status in ('confirmed', 'absent', 'pending')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Registro de quando o ajuste de estrelas de cada partida/pelada foi
-- aplicado, para o app não sugerir aplicar duas vezes sem querer.
create table if not exists public.star_adjustments (
  source_id text primary key,
  applied_at bigint not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- updated_at automático a cada alteração
-- ----------------------------------------------------------------------------

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists players_touch_updated_at on public.players;
create trigger players_touch_updated_at
  before update on public.players
  for each row execute function public.touch_updated_at();

drop trigger if exists matches_touch_updated_at on public.matches;
create trigger matches_touch_updated_at
  before update on public.matches
  for each row execute function public.touch_updated_at();

drop trigger if exists peladas_touch_updated_at on public.peladas;
create trigger peladas_touch_updated_at
  before update on public.peladas
  for each row execute function public.touch_updated_at();

drop trigger if exists attendance_touch_updated_at on public.attendance;
create trigger attendance_touch_updated_at
  before update on public.attendance
  for each row execute function public.touch_updated_at();

drop trigger if exists star_adjustments_touch_updated_at on public.star_adjustments;
create trigger star_adjustments_touch_updated_at
  before update on public.star_adjustments
  for each row execute function public.touch_updated_at();

-- ----------------------------------------------------------------------------
-- RLS: liga a proteção em todas as tabelas.
-- Sem política que permita, ninguém acessa. As políticas abaixo são as
-- únicas portas de entrada.
-- ----------------------------------------------------------------------------

alter table public.players enable row level security;
alter table public.matches enable row level security;
alter table public.peladas enable row level security;
alter table public.attendance enable row level security;
alter table public.star_adjustments enable row level security;

-- ----------------------------------------------------------------------------
-- Leitura pública: qualquer pessoa com o link do site vê elenco, histórico,
-- peladas, presença e ranking. É o comportamento desejado para a galera.
-- ----------------------------------------------------------------------------

drop policy if exists "leitura publica" on public.players;
create policy "leitura publica" on public.players
  for select to anon, authenticated using (true);

drop policy if exists "leitura publica" on public.matches;
create policy "leitura publica" on public.matches
  for select to anon, authenticated using (true);

drop policy if exists "leitura publica" on public.peladas;
create policy "leitura publica" on public.peladas
  for select to anon, authenticated using (true);

drop policy if exists "leitura publica" on public.attendance;
create policy "leitura publica" on public.attendance
  for select to anon, authenticated using (true);

drop policy if exists "leitura publica" on public.star_adjustments;
create policy "leitura publica" on public.star_adjustments
  for select to anon, authenticated using (true);

-- ----------------------------------------------------------------------------
-- Escrita nas tabelas principais: só usuário autenticado (o admin).
-- IMPORTANTE: qualquer conta criada no Supabase Auth vira "admin" por estas
-- políticas. Depois de criar a sua conta de admin no site, desligue novos
-- cadastros em Authentication > Sign In / Providers > Email >
-- "Allow new users to sign up" (ver README-SUPABASE.md).
-- ----------------------------------------------------------------------------

drop policy if exists "admin escreve" on public.players;
create policy "admin escreve" on public.players
  for all to authenticated using (true) with check (true);

drop policy if exists "admin escreve" on public.matches;
create policy "admin escreve" on public.matches
  for all to authenticated using (true) with check (true);

drop policy if exists "admin escreve" on public.peladas;
create policy "admin escreve" on public.peladas
  for all to authenticated using (true) with check (true);

drop policy if exists "admin escreve" on public.star_adjustments;
create policy "admin escreve" on public.star_adjustments
  for all to authenticated using (true) with check (true);

-- ----------------------------------------------------------------------------
-- Presença por link: visitante sem login pode inserir e atualizar linhas de
-- presença (confirmar/desconfirmar tocando no nome), mas não pode apagar
-- linhas nem tocar em nenhuma outra tabela. Como não há como provar quem é
-- quem sem login, quem tem o link pode confirmar ou desconfirmar qualquer
-- nome do elenco — é um modelo de confiança entre amigos, igual à lista no
-- grupo. A chave estrangeira impede inventar jogador que não existe.
-- ----------------------------------------------------------------------------

drop policy if exists "visitante confirma presenca" on public.attendance;
create policy "visitante confirma presenca" on public.attendance
  for insert to anon, authenticated with check (true);

drop policy if exists "visitante atualiza presenca" on public.attendance;
create policy "visitante atualiza presenca" on public.attendance
  for update to anon, authenticated using (true) with check (true);

-- Apagar linha de presença: só admin (a limpeza normal é desconfirmar).
drop policy if exists "admin apaga presenca" on public.attendance;
create policy "admin apaga presenca" on public.attendance
  for delete to authenticated using (true);

-- Permissões da Data API (necessárias nos projetos novos do Supabase;
-- as políticas RLS acima continuam decidindo o que cada um pode fazer)
grant select on public.players, public.matches, public.peladas, public.attendance, public.star_adjustments to anon, authenticated;
grant insert, update, delete on public.players, public.matches, public.peladas, public.star_adjustments to authenticated;
grant insert, update on public.attendance to anon, authenticated;
grant delete on public.attendance to authenticated;

-- ============================================================================
-- Admins aprovados: pedir para ser admin, com aprovação e limite de 3
-- (mesmo conteúdo de supabase/migracao-admins.sql)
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

-- ============================================================================
-- Login normal: vínculo conta -> jogador e presença só do próprio nome
-- (mesmo conteúdo de supabase/migracao-login.sql)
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
