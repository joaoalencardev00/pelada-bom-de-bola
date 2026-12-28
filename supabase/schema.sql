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
-- tabelas principais só para usuário autenticado (o admin, via Supabase
-- Auth); na presença, qualquer pessoa com o link pode confirmar ou
-- desconfirmar um nome do elenco — e só isso. A chave anon do site é
-- pública; quem protege os dados são estas políticas. Nunca coloque a
-- chave service_role no site: ela ignora todas estas regras.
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
