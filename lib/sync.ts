import type { SupabaseClient } from '@supabase/supabase-js'
import type { AttendanceMarks, Match, OngoingMatch, PaymentMarks, Pelada, Player, ScheduledPelada } from './types'

/**
 * Sincronização com o Supabase — estratégia simples, de propósito:
 *
 * - Ao abrir o app, o servidor é a fonte: os dados dele substituem os locais.
 * - Ao alterar algo, o app envia o estado atual para o servidor (upsert),
 *   com uma pequena espera para agrupar alterações seguidas. Vale o último
 *   a salvar: se dois aparelhos editarem ao mesmo tempo, o que salvar por
 *   último ganha. Para uma pelada entre amigos isso é suficiente e previsível.
 * - Exclusões também propagam: o app lembra quais ids existiam no último
 *   envio bem-sucedido e apaga do servidor os que sumiram localmente.
 * - Primeira conexão com o servidor vazio e dados locais existentes: os
 *   dados locais são enviados para o servidor (migração suave, nada se perde).
 *   Isso exige admin conectado, porque a escrita nas tabelas principais é só
 *   para admin autenticado (RLS). Sem login, os dados locais ficam guardados
 *   neste aparelho e sobem assim que o admin entrar.
 * - Visitante sem login só consegue escrever na tabela de presença
 *   (confirmar/desconfirmar), nunca no elenco, nas partidas ou nas estrelas.
 *   Marcar alguém como ausente (faltou) é só do admin: as políticas RLS
 *   impedem o visitante de criar, alterar ou apagar uma ausência, e o envio
 *   do visitante nem tenta tocar nas linhas de quem está ausente.
 * - A coluna attendance.status ('confirmed' | 'absent' | 'pending') veio numa
 *   migração posterior (supabase/migracao-ausente.sql). Enquanto ela não for
 *   rodada no Supabase, a sincronização cai para a coluna antiga `confirmed`
 *   sem quebrar: confirmações sobem normalmente e as ausências ficam
 *   guardadas neste aparelho até a migração ser aplicada.
 * - A conferência de pagamento (attendance.paid, migração posterior em
 *   supabase/migracao-pagamento.sql) é marcação só do admin aprovado: o
 *   envio do visitante nem inclui a coluna, e um gatilho no banco preserva
 *   o valor quando quem escreve não é admin. Sem a coluna, o pagamento
 *   fica guardado neste aparelho e sobe depois da migração.
 * - Se o servidor estiver inacessível, o app continua funcionando local e
 *   tenta enviar de novo na próxima alteração ou abertura.
 *
 * - Peladas agendadas sincronizam na tabela scheduled_peladas (migração em
 *   supabase/migracao-agendamento.sql), leitura pública e escrita só do
 *   admin aprovado. Sem a migração, o agendamento fica neste aparelho e
 *   sobe depois, sem quebrar o resto da sincronização.
 *
 * O jogo em andamento (ongoing) sincroniza numa linha única da tabela
 * live_match (migração em supabase/migracao-cronometro.sql): o admin grava
 * os marcos do cronômetro (iniciado em, pausado, acumulado, alvo de 10 min)
 * e qualquer aparelho lê e mostra o mesmo tempo restante, calculado do
 * relógio do servidor. Sem a migração, o jogo ao vivo continua só neste
 * aparelho, com os marcos salvos localmente.
 */

export interface SyncSnapshot {
  players: Player[]
  matches: Match[]
  peladas: Pelada[]
  /** Peladas agendadas, da mais próxima para a mais distante. */
  schedules: ScheduledPelada[]
  /** false quando o servidor ainda não tem a tabela scheduled_peladas. */
  schedulesAvailable?: boolean
  /** Presença: confirmado/ausente por jogador (ausente do mapa = pendente). */
  attendance: AttendanceMarks
  /** Conferência de pagamento: só quem pagou entra no mapa. */
  payments: PaymentMarks
  starAdjustments: Record<string, number>
  /**
   * false quando o servidor ainda não tem a coluna attendance.status
   * (migração de ausência não rodada): nesse caso as ausências locais
   * não devem ser apagadas pelo que veio do servidor.
   */
  attendanceHasStatus?: boolean
  /** false quando o servidor ainda não tem a coluna attendance.paid. */
  attendanceHasPaid?: boolean
  /** Jogador vinculado à conta conectada: o envio dela só mexe nessa linha. */
  linkedPlayerId?: string | null
}

export interface KnownIds {
  players: string[]
  matches: string[]
  peladas: string[]
  schedules: string[]
  starAdjustments: string[]
}

export const EMPTY_KNOWN_IDS: KnownIds = {
  players: [],
  matches: [],
  peladas: [],
  schedules: [],
  starAdjustments: [],
}

export function snapshotKnownIds(snapshot: SyncSnapshot): KnownIds {
  return {
    players: snapshot.players.map((player) => player.id),
    matches: snapshot.matches.map((match) => match.id),
    peladas: snapshot.peladas.map((pelada) => pelada.id),
    schedules: snapshot.schedules.map((schedule) => schedule.id),
    starAdjustments: Object.keys(snapshot.starAdjustments),
  }
}

export function snapshotHasData(snapshot: SyncSnapshot): boolean {
  return (
    snapshot.players.length > 0 ||
    snapshot.matches.length > 0 ||
    snapshot.peladas.length > 0 ||
    snapshot.schedules.length > 0 ||
    Object.keys(snapshot.starAdjustments).length > 0
  )
}

interface DataRow<T> {
  id: string
  data: T
}

function unwrap<T>(result: { data: T | null; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message)
  return result.data as T
}

interface AttendanceRow {
  player_id: string
  confirmed: boolean
  status: 'confirmed' | 'absent' | 'pending'
  paid: boolean
}

function isMissingStatusColumn(message: string): boolean {
  return message.includes('status') && (message.includes('column') || message.includes('schema cache'))
}

function isMissingPaidColumn(message: string): boolean {
  return message.includes('paid') && (message.includes('column') || message.includes('schema cache'))
}

/**
 * Lê a presença do servidor. Se a migração da coluna `status` ainda não foi
 * rodada, cai para a coluna antiga `confirmed` (sem ausências no servidor).
 */
async function fetchAttendanceRows(
  supabase: SupabaseClient,
): Promise<{ rows: AttendanceRow[]; hasStatus: boolean; hasPaid: boolean }> {
  const full = await supabase.from('attendance').select('player_id, confirmed, status, paid')
  if (!full.error) {
    const rows = (full.data ?? []) as {
      player_id: string
      confirmed: boolean
      status: string | null
      paid: boolean | null
    }[]
    return {
      hasStatus: true,
      hasPaid: true,
      rows: rows.map((row) => ({
        player_id: row.player_id,
        confirmed: row.confirmed,
        paid: row.paid === true,
        status:
          row.status === 'absent' ? 'absent' : row.status === 'confirmed' || row.confirmed ? 'confirmed' : 'pending',
      })),
    }
  }
  if (!isMissingStatusColumn(full.error.message) && !isMissingPaidColumn(full.error.message)) {
    throw new Error(full.error.message)
  }
  // Alguma migração ainda não rodou: tenta sem a coluna de pagamento e,
  // se nem a de status existir, cai para a coluna antiga `confirmed`.
  const withStatus = await supabase.from('attendance').select('player_id, confirmed, status')
  if (!withStatus.error) {
    const rows = (withStatus.data ?? []) as { player_id: string; confirmed: boolean; status: string | null }[]
    return {
      hasStatus: true,
      hasPaid: false,
      rows: rows.map((row) => ({
        player_id: row.player_id,
        confirmed: row.confirmed,
        paid: false,
        status:
          row.status === 'absent' ? 'absent' : row.status === 'confirmed' || row.confirmed ? 'confirmed' : 'pending',
      })),
    }
  }
  if (!isMissingStatusColumn(withStatus.error.message)) throw new Error(withStatus.error.message)
  const legacy = await supabase.from('attendance').select('player_id, confirmed')
  const rows = unwrap(legacy) as { player_id: string; confirmed: boolean }[]
  return {
    hasStatus: false,
    hasPaid: false,
    rows: rows.map((row) => ({
      ...row,
      paid: false,
      status: row.confirmed ? ('confirmed' as const) : ('pending' as const),
    })),
  }
}

/** Baixa tudo do servidor. Lança erro se estiver inacessível. */
export async function fetchRemote(supabase: SupabaseClient): Promise<SyncSnapshot> {
  const [players, matches, peladas, schedules, attendance, starAdjustments] = await Promise.all([
    supabase.from('players').select('id, data'),
    supabase.from('matches').select('id, data'),
    supabase.from('peladas').select('id, data'),
    supabase.from('scheduled_peladas').select('id, data'),
    fetchAttendanceRows(supabase),
    supabase.from('star_adjustments').select('source_id, applied_at'),
  ])

  const playerRows = unwrap(players) as DataRow<Player>[]
  const matchRows = unwrap(matches) as DataRow<Match>[]
  const peladaRows = unwrap(peladas) as DataRow<Pelada>[]
  // Tabela de agendamentos ainda não criada (migração não rodada): o resto
  // baixa normalmente e os agendamentos locais são preservados por quem chama.
  const schedulesAvailable = !schedules.error
  if (schedules.error && !isMissingSchedulesTable(schedules.error.message)) {
    throw new Error(schedules.error.message)
  }
  const scheduleRows = (schedules.data ?? []) as DataRow<ScheduledPelada>[]
  const attendanceRows = attendance.rows
  const adjustmentRows = unwrap(starAdjustments) as { source_id: string; applied_at: number }[]

  const knownPlayerIds = new Set(playerRows.map((row) => row.id))
  return {
    players: playerRows.map((row) => row.data),
    // Histórico sempre da mais recente para a mais antiga, como no modo local.
    matches: matchRows.map((row) => row.data).sort((a, b) => b.endedAt - a.endedAt),
    peladas: peladaRows.map((row) => row.data).sort((a, b) => b.createdAt - a.createdAt),
    schedules: scheduleRows.map((row) => row.data).sort((a, b) => a.startsAt - b.startsAt),
    schedulesAvailable,
    attendance: Object.fromEntries(
      attendanceRows
        .filter((row) => knownPlayerIds.has(row.player_id) && row.status !== 'pending')
        .map((row) => [row.player_id, row.status as 'confirmed' | 'absent']),
    ),
    payments: Object.fromEntries(
      attendanceRows
        .filter((row) => knownPlayerIds.has(row.player_id) && row.paid)
        .map((row) => [row.player_id, true as const]),
    ),
    attendanceHasStatus: attendance.hasStatus,
    attendanceHasPaid: attendance.hasPaid,
    starAdjustments: Object.fromEntries(adjustmentRows.map((row) => [row.source_id, Number(row.applied_at)])),
  }
}

async function upsertRows<T extends { id: string }>(
  supabase: SupabaseClient,
  table: string,
  items: T[],
): Promise<void> {
  if (items.length === 0) return
  const rows = items.map((item) => ({ id: item.id, data: item }))
  const { error } = await supabase.from(table).upsert(rows, { onConflict: 'id' })
  if (error) throw new Error(error.message)
}

async function deleteRemoved(
  supabase: SupabaseClient,
  table: string,
  idColumn: string,
  knownIds: string[],
  currentIds: string[],
): Promise<void> {
  const current = new Set(currentIds)
  const removed = knownIds.filter((id) => !current.has(id))
  if (removed.length === 0) return
  const { error } = await supabase.from(table).delete().in(idColumn, removed)
  if (error) throw new Error(error.message)
}

/**
 * Envia o estado atual para o servidor.
 *
 * Com `attendanceOnly`, envia só a presença — é o que um visitante sem login
 * pode fazer. Sem isso, envia tudo (exige admin autenticado pelas políticas RLS).
 */
export async function pushRemote(
  supabase: SupabaseClient,
  snapshot: SyncSnapshot,
  knownIds: KnownIds,
  options: { attendanceOnly?: boolean } = {},
): Promise<{ knownIds: KnownIds; attendanceStatusSaved: boolean; attendancePaidSaved: boolean; schedulesSaved: boolean }> {
  let schedulesSaved = true
  if (!options.attendanceOnly) {
    // Elenco primeiro: a presença referencia jogadores (chave estrangeira).
    await upsertRows(supabase, 'players', snapshot.players)
    await upsertRows(supabase, 'matches', snapshot.matches)
    await upsertRows(supabase, 'peladas', snapshot.peladas)
    // Agendamentos: sem a tabela (migração não rodada), ficam neste aparelho
    // e o resto da sincronização segue normalmente.
    try {
      await upsertRows(supabase, 'scheduled_peladas', snapshot.schedules)
    } catch (error) {
      if (!isMissingSchedulesTable(error instanceof Error ? error.message : '')) throw error
      schedulesSaved = false
    }

    const adjustmentRows = Object.entries(snapshot.starAdjustments).map(([sourceId, appliedAt]) => ({
      source_id: sourceId,
      applied_at: appliedAt,
    }))
    if (adjustmentRows.length > 0) {
      const { error } = await supabase
        .from('star_adjustments')
        .upsert(adjustmentRows, { onConflict: 'source_id' })
      if (error) throw new Error(error.message)
    }
  }

  // Presença: uma linha por jogador do elenco, com o estado completo
  // (confirmado, ausente ou pendente), para qualquer mudança propagar.
  const { statusSaved: attendanceStatusSaved, paidSaved: attendancePaidSaved } = await pushAttendance(
    supabase,
    snapshot,
    Boolean(options.attendanceOnly),
  )

  if (!options.attendanceOnly) {
    const current = snapshotKnownIds(snapshot)
    await deleteRemoved(supabase, 'matches', 'id', knownIds.matches, current.matches)
    await deleteRemoved(supabase, 'peladas', 'id', knownIds.peladas, current.peladas)
    if (schedulesSaved) {
      try {
        await deleteRemoved(supabase, 'scheduled_peladas', 'id', knownIds.schedules ?? [], current.schedules)
      } catch (error) {
        if (!isMissingSchedulesTable(error instanceof Error ? error.message : '')) throw error
        schedulesSaved = false
      }
    }
    await deleteRemoved(supabase, 'star_adjustments', 'source_id', knownIds.starAdjustments, current.starAdjustments)
    // Jogador por último: apagar um jogador apaga a presença dele em cascata.
    await deleteRemoved(supabase, 'players', 'id', knownIds.players, current.players)
    return { knownIds: current, attendanceStatusSaved, attendancePaidSaved, schedulesSaved }
  }

  return { knownIds, attendanceStatusSaved, attendancePaidSaved, schedulesSaved }
}

/**
 * Envia a presença. `statusSaved`/`paidSaved` vêm false quando o servidor
 * ainda não tem a coluna correspondente (migração não rodada): o resto sobe
 * normalmente e o que falta fica só neste aparelho até a migração ser aplicada.
 *
 * No envio do visitante (attendanceOnly), só sobem as linhas que mudaram em
 * relação ao servidor e nunca as de quem está ausente — ausência é marcação
 * do admin e o visitante não pode criar, alterar nem apagar uma. A coluna de
 * pagamento nem entra no envio do visitante: quem marca quem pagou é só o
 * admin aprovado (e um gatilho no banco preserva o valor dos demais).
 */
async function pushAttendance(
  supabase: SupabaseClient,
  snapshot: SyncSnapshot,
  attendanceOnly: boolean,
): Promise<{ statusSaved: boolean; paidSaved: boolean }> {
  const rows = snapshot.players.map((player) => {
    const status = snapshot.attendance[player.id] ?? 'pending'
    return {
      player_id: player.id,
      confirmed: status === 'confirmed',
      status,
      paid: snapshot.payments[player.id] === true,
    }
  })
  if (rows.length === 0) return { statusSaved: true, paidSaved: true }

  let toSend = rows
  if (attendanceOnly) {
    const remote = await fetchAttendanceRows(supabase)
    const remoteById = new Map(remote.rows.map((row) => [row.player_id, row.status]))
    toSend = rows.filter(
      (row) =>
        // Conta vinculada a um jogador só escreve a presença dele mesmo.
        (!snapshot.linkedPlayerId || row.player_id === snapshot.linkedPlayerId) &&
        row.status !== 'absent' &&
        remoteById.get(row.player_id) !== 'absent' &&
        (remoteById.get(row.player_id) ?? 'pending') !== row.status,
    )
    if (toSend.length === 0) return { statusSaved: remote.hasStatus, paidSaved: remote.hasPaid }
    // Visitante não toca em pagamento: a coluna fica fora do envio e o
    // valor que está no servidor é preservado.
    const visitorRows = toSend.map(({ player_id, confirmed, status }) => ({ player_id, confirmed, status }))
    const { error } = await supabase.from('attendance').upsert(visitorRows, { onConflict: 'player_id' })
    if (!error) return { statusSaved: true, paidSaved: remote.hasPaid }
    if (!isMissingStatusColumn(error.message)) throw new Error(error.message)
    const legacyRows = visitorRows.map(({ player_id, confirmed }) => ({ player_id, confirmed }))
    const legacy = await supabase.from('attendance').upsert(legacyRows, { onConflict: 'player_id' })
    if (legacy.error) throw new Error(legacy.error.message)
    return { statusSaved: false, paidSaved: remote.hasPaid }
  }

  const { error } = await supabase.from('attendance').upsert(toSend, { onConflict: 'player_id' })
  if (!error) return { statusSaved: true, paidSaved: true }
  if (isMissingPaidColumn(error.message)) {
    // Sem a coluna de pagamento: sobe presença normalmente, pagamento espera.
    const withoutPaid = toSend.map(({ player_id, confirmed, status }) => ({ player_id, confirmed, status }))
    const retry = await supabase.from('attendance').upsert(withoutPaid, { onConflict: 'player_id' })
    if (!retry.error) return { statusSaved: true, paidSaved: false }
    if (!isMissingStatusColumn(retry.error.message)) throw new Error(retry.error.message)
  } else if (!isMissingStatusColumn(error.message)) {
    throw new Error(error.message)
  }

  // Servidor sem a coluna status: sobe só o confirmado/pendente de sempre.
  const legacyRows = toSend.map(({ player_id, confirmed }) => ({ player_id, confirmed }))
  const legacy = await supabase.from('attendance').upsert(legacyRows, { onConflict: 'player_id' })
  if (legacy.error) throw new Error(legacy.error.message)
  return { statusSaved: false, paidSaved: false }
}


/** true quando o erro indica que a tabela de agendamentos ainda não existe. */
export function isMissingSchedulesTable(message: string): boolean {
  return (
    message.includes('scheduled_peladas') &&
    (message.includes('schema cache') || message.includes('does not exist') || message.includes('relation'))
  )
}

/** true quando o erro indica que a tabela live_match ainda não existe. */
export function isMissingLiveMatchTable(message: string): boolean {
  return message.includes('live_match') && (message.includes('schema cache') || message.includes('does not exist') || message.includes('relation'))
}

/**
 * Hora atual do servidor em ms epoch, para corrigir o relógio do aparelho.
 * Retorna null se a função ainda não existir (migração não rodada).
 */
export async function fetchServerNowMs(supabase: SupabaseClient): Promise<number | null> {
  const started = Date.now()
  const { data, error } = await supabase.rpc('server_now_ms')
  if (error || data == null) return null
  const serverMs = Number(data)
  if (!Number.isFinite(serverMs)) return null
  // Compensa metade do tempo de ida e volta da chamada.
  return serverMs + Math.round((Date.now() - started) / 2)
}

/** Lê o jogo ao vivo do servidor. null = nenhum jogo em andamento lá. */
export async function fetchLiveMatch(supabase: SupabaseClient): Promise<OngoingMatch | null> {
  const { data, error } = await supabase.from('live_match').select('data').eq('id', 'current').maybeSingle()
  if (error) throw new Error(error.message)
  const ongoing = (data?.data ?? null) as OngoingMatch | null
  if (!ongoing || ongoing.phase !== 'live' || !ongoing.timer || !Array.isArray(ongoing.teams)) return null
  return ongoing
}

/** Grava o jogo ao vivo (só admin aprovado, pelas políticas RLS). */
export async function pushLiveMatch(supabase: SupabaseClient, ongoing: OngoingMatch): Promise<void> {
  const { error } = await supabase.from('live_match').upsert({ id: 'current', data: ongoing }, { onConflict: 'id' })
  if (error) throw new Error(error.message)
}

/** Apaga o jogo ao vivo do servidor (encerrado ou descartado). */
export async function clearLiveMatch(supabase: SupabaseClient): Promise<void> {
  const { error } = await supabase.from('live_match').delete().eq('id', 'current')
  if (error) throw new Error(error.message)
}
