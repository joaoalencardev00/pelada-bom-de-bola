import type { SupabaseClient } from '@supabase/supabase-js'
import type { AttendanceMarks, Match, Pelada, Player } from './types'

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
 * - Se o servidor estiver inacessível, o app continua funcionando local e
 *   tenta enviar de novo na próxima alteração ou abertura.
 *
 * O jogo em andamento (ongoing) continua só neste aparelho: ele é controlado
 * por quem está na beira do campo, e sincronizar o ao vivo traria conflito
 * sem benefício claro. Ao encerrar, a partida entra no histórico e sincroniza.
 */

export interface SyncSnapshot {
  players: Player[]
  matches: Match[]
  peladas: Pelada[]
  /** Presença: confirmado/ausente por jogador (ausente do mapa = pendente). */
  attendance: AttendanceMarks
  starAdjustments: Record<string, number>
  /**
   * false quando o servidor ainda não tem a coluna attendance.status
   * (migração de ausência não rodada): nesse caso as ausências locais
   * não devem ser apagadas pelo que veio do servidor.
   */
  attendanceHasStatus?: boolean
  /** Jogador vinculado à conta conectada: o envio dela só mexe nessa linha. */
  linkedPlayerId?: string | null
}

export interface KnownIds {
  players: string[]
  matches: string[]
  peladas: string[]
  starAdjustments: string[]
}

export const EMPTY_KNOWN_IDS: KnownIds = {
  players: [],
  matches: [],
  peladas: [],
  starAdjustments: [],
}

export function snapshotKnownIds(snapshot: SyncSnapshot): KnownIds {
  return {
    players: snapshot.players.map((player) => player.id),
    matches: snapshot.matches.map((match) => match.id),
    peladas: snapshot.peladas.map((pelada) => pelada.id),
    starAdjustments: Object.keys(snapshot.starAdjustments),
  }
}

export function snapshotHasData(snapshot: SyncSnapshot): boolean {
  return (
    snapshot.players.length > 0 ||
    snapshot.matches.length > 0 ||
    snapshot.peladas.length > 0 ||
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
}

function isMissingStatusColumn(message: string): boolean {
  return message.includes('status') && (message.includes('column') || message.includes('schema cache'))
}

/**
 * Lê a presença do servidor. Se a migração da coluna `status` ainda não foi
 * rodada, cai para a coluna antiga `confirmed` (sem ausências no servidor).
 */
async function fetchAttendanceRows(
  supabase: SupabaseClient,
): Promise<{ rows: AttendanceRow[]; hasStatus: boolean }> {
  const withStatus = await supabase.from('attendance').select('player_id, confirmed, status')
  if (!withStatus.error) {
    const rows = (withStatus.data ?? []) as { player_id: string; confirmed: boolean; status: string | null }[]
    return {
      hasStatus: true,
      rows: rows.map((row) => ({
        player_id: row.player_id,
        confirmed: row.confirmed,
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
    rows: rows.map((row) => ({ ...row, status: row.confirmed ? ('confirmed' as const) : ('pending' as const) })),
  }
}

/** Baixa tudo do servidor. Lança erro se estiver inacessível. */
export async function fetchRemote(supabase: SupabaseClient): Promise<SyncSnapshot> {
  const [players, matches, peladas, attendance, starAdjustments] = await Promise.all([
    supabase.from('players').select('id, data'),
    supabase.from('matches').select('id, data'),
    supabase.from('peladas').select('id, data'),
    fetchAttendanceRows(supabase),
    supabase.from('star_adjustments').select('source_id, applied_at'),
  ])

  const playerRows = unwrap(players) as DataRow<Player>[]
  const matchRows = unwrap(matches) as DataRow<Match>[]
  const peladaRows = unwrap(peladas) as DataRow<Pelada>[]
  const attendanceRows = attendance.rows
  const adjustmentRows = unwrap(starAdjustments) as { source_id: string; applied_at: number }[]

  const knownPlayerIds = new Set(playerRows.map((row) => row.id))
  return {
    players: playerRows.map((row) => row.data),
    // Histórico sempre da mais recente para a mais antiga, como no modo local.
    matches: matchRows.map((row) => row.data).sort((a, b) => b.endedAt - a.endedAt),
    peladas: peladaRows.map((row) => row.data).sort((a, b) => b.createdAt - a.createdAt),
    attendance: Object.fromEntries(
      attendanceRows
        .filter((row) => knownPlayerIds.has(row.player_id) && row.status !== 'pending')
        .map((row) => [row.player_id, row.status as 'confirmed' | 'absent']),
    ),
    attendanceHasStatus: attendance.hasStatus,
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
): Promise<{ knownIds: KnownIds; attendanceStatusSaved: boolean }> {
  if (!options.attendanceOnly) {
    // Elenco primeiro: a presença referencia jogadores (chave estrangeira).
    await upsertRows(supabase, 'players', snapshot.players)
    await upsertRows(supabase, 'matches', snapshot.matches)
    await upsertRows(supabase, 'peladas', snapshot.peladas)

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
  const attendanceStatusSaved = await pushAttendance(supabase, snapshot, Boolean(options.attendanceOnly))

  if (!options.attendanceOnly) {
    const current = snapshotKnownIds(snapshot)
    await deleteRemoved(supabase, 'matches', 'id', knownIds.matches, current.matches)
    await deleteRemoved(supabase, 'peladas', 'id', knownIds.peladas, current.peladas)
    await deleteRemoved(supabase, 'star_adjustments', 'source_id', knownIds.starAdjustments, current.starAdjustments)
    // Jogador por último: apagar um jogador apaga a presença dele em cascata.
    await deleteRemoved(supabase, 'players', 'id', knownIds.players, current.players)
    return { knownIds: current, attendanceStatusSaved }
  }

  return { knownIds, attendanceStatusSaved }
}

/**
 * Envia a presença. Retorna false quando o servidor ainda não tem a coluna
 * `status` (migração não rodada): as confirmações sobem pela coluna antiga
 * e as ausências ficam só neste aparelho até a migração ser aplicada.
 *
 * No envio do visitante (attendanceOnly), só sobem as linhas que mudaram em
 * relação ao servidor e nunca as de quem está ausente — ausência é marcação
 * do admin e o visitante não pode criar, alterar nem apagar uma.
 */
async function pushAttendance(
  supabase: SupabaseClient,
  snapshot: SyncSnapshot,
  attendanceOnly: boolean,
): Promise<boolean> {
  const rows = snapshot.players.map((player) => {
    const status = snapshot.attendance[player.id] ?? 'pending'
    return { player_id: player.id, confirmed: status === 'confirmed', status }
  })
  if (rows.length === 0) return true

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
    if (toSend.length === 0) return remote.hasStatus
  }

  const { error } = await supabase.from('attendance').upsert(toSend, { onConflict: 'player_id' })
  if (!error) return true
  if (!isMissingStatusColumn(error.message)) throw new Error(error.message)

  // Servidor sem a coluna status: sobe só o confirmado/pendente de sempre.
  const legacyRows = toSend.map(({ player_id, confirmed }) => ({ player_id, confirmed }))
  const legacy = await supabase.from('attendance').upsert(legacyRows, { onConflict: 'player_id' })
  if (legacy.error) throw new Error(legacy.error.message)
  return false
}
