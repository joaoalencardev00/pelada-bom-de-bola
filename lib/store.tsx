'use client'

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import {
  defaultTeamName,
  getPeladaStatus,
  MAX_PELADA_TEAMS,
  MIN_PELADA_TEAMS,
} from './pelada'
import { currentElapsedMs, displayName, uid } from './format'
import {
  createAdminRecord,
  isSessionValid,
  newAdminSession,
  verifyAdminPassword,
  type AdminRecord,
  type AdminSession,
} from './admin'
import { loadSnapshot, removeKey, STORAGE_KEYS, writeJSON } from './storage'
import { getSupabase, isSupabaseConfigured } from './supabase'
import {
  EMPTY_KNOWN_IDS,
  fetchRemote,
  pushRemote,
  snapshotHasData,
  snapshotKnownIds,
  type KnownIds,
  type SyncSnapshot,
} from './sync'
import { playerNivel } from './types'
import type {
  AttendanceMarks,
  AttendanceStatus,
  Match,
  MatchEvent,
  MatchTeam,
  OngoingMatch,
  Pelada,
  PeladaGame,
  PeladaTeam,
  Player,
  PlayerInput,
  TeamId,
  TeamPlayer,
} from './types'

/** Traduz os erros mais comuns do Supabase Auth para português claro. */
function traduzErroAuth(message: string): string {
  const lower = message.toLowerCase()
  if (lower.includes('invalid login credentials')) return 'E-mail ou senha incorretos. Confira e tente de novo.'
  if (lower.includes('email not confirmed')) return 'E-mail ainda não confirmado. Abra o link enviado para a sua caixa de entrada.'
  if (lower.includes('user already registered')) return 'Já existe uma conta com esse e-mail. Tente entrar em vez de criar.'
  if (lower.includes('password should be')) return 'A senha é curta demais para o servidor. Use pelo menos 6 caracteres.'
  if (lower.includes('signups not allowed') || lower.includes('signup is disabled'))
    return 'Novos cadastros estão desligados no servidor. Entre com a conta de admin já criada.'
  if (lower.includes('rate limit') || lower.includes('too many')) return 'Muitas tentativas seguidas. Espere um pouco e tente de novo.'
  return `Não foi possível completar: ${message}`
}

function createTeams(): [MatchTeam, MatchTeam] {
  return [
    { id: 'a', name: 'Time A', roster: [] },
    { id: 'b', name: 'Time B', roster: [] },
  ]
}

function createOngoing(): OngoingMatch {
  return {
    id: uid(),
    createdAt: Date.now(),
    phase: 'setup',
    setupStep: 'select',
    selectedIds: [],
    teams: createTeams(),
    events: [],
    startedAt: null,
    timer: { elapsedMs: 0, runningSince: null },
    pelada: null,
  }
}

function distributeTeams(
  selectedIds: string[],
  players: Player[],
  teams: [MatchTeam, MatchTeam],
  shuffle: boolean,
): [MatchTeam, MatchTeam] {
  const selected = new Set(selectedIds)
  const nameById = new Map<string, string>()
  for (const team of teams) {
    for (const member of team.roster) {
      if (selected.has(member.id)) nameById.set(member.id, member.name)
    }
  }
  for (const player of players) {
    if (selected.has(player.id)) nameById.set(player.id, displayName(player))
  }

  const ids = selectedIds.filter((id) => nameById.has(id))
  const nivelById = new Map(players.map((player) => [player.id, playerNivel(player)]))
  const nivelOf = (id: string) => nivelById.get(id) ?? playerNivel({})
  const strength = (roster: TeamPlayer[]) => roster.reduce((sum, member) => sum + nivelOf(member.id), 0)

  const rosterA: TeamPlayer[] = []
  const rosterB: TeamPlayer[] = []

  // Coloca o jogador no time com menor força somada que ainda tem vaga;
  // empate na força vai para o time com menos jogadores e depois é sorteio.
  const capacityA = Math.ceil(ids.length / 2)
  const capacityB = ids.length - capacityA
  function placeBalanced(id: string) {
    const member = { id, name: nameById.get(id)! }
    const canA = rosterA.length < capacityA
    const canB = rosterB.length < capacityB
    if (canA && !canB) return rosterA.push(member)
    if (canB && !canA) return rosterB.push(member)
    const diff = strength(rosterA) - strength(rosterB) || rosterA.length - rosterB.length
    if (diff < 0 || (diff === 0 && Math.random() < 0.5)) rosterA.push(member)
    else rosterB.push(member)
  }

  // Maior nível primeiro; dentro do mesmo nível a ordem é sorteada.
  function balancedOrder(list: string[]): string[] {
    const copy = [...list]
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[copy[i], copy[j]] = [copy[j], copy[i]]
    }
    return copy.sort((x, y) => nivelOf(y) - nivelOf(x))
  }

  if (shuffle) {
    for (const id of balancedOrder(ids)) placeBalanced(id)
  } else {
    for (const team of teams) {
      const target = team.id === 'a' ? rosterA : rosterB
      for (const member of team.roster) {
        if (selected.has(member.id)) target.push({ id: member.id, name: nameById.get(member.id)! })
      }
    }
    const unplaced = ids.filter(
      (id) => !rosterA.some((m) => m.id === id) && !rosterB.some((m) => m.id === id),
    )
    for (const id of balancedOrder(unplaced)) placeBalanced(id)
  }

  return [
    { ...teams[0], roster: rosterA },
    { ...teams[1], roster: rosterB },
  ]
}

export interface CreatePeladaInput {
  name: string
  teams: { name: string; roster: TeamPlayer[] }[]
}

/**
 * Estado da sincronização com o servidor:
 * - local: sem Supabase configurado, tudo neste aparelho (modo original)
 * - syncing: falando com o servidor agora
 * - synced: servidor e aparelho de acordo
 * - pending: há alterações locais esperando o admin entrar para subir
 * - offline: servidor inacessível; o app segue local e tenta depois
 */
export type SyncStatus = 'local' | 'syncing' | 'synced' | 'pending' | 'offline'

/** Limite de admins aprovados no total (o organizador + dois amigos). */
export const MAX_ADMINS = 3

export type ServerAdminStatus = 'approved' | 'pending' | 'rejected' | 'none' | 'legacy'

export interface AdminRequest {
  userId: string
  email: string
  status: 'pending' | 'approved' | 'rejected'
  requestedAt: string | null
}

interface StatsContextValue {
  hydrated: boolean
  players: Player[]
  matches: Match[]
  peladas: Pelada[]
  ongoing: OngoingMatch | null
  /** Presença da próxima pelada: confirmado/ausente por jogador (fora do mapa = pendente). */
  attendance: AttendanceMarks
  /** Ids de quem confirmou presença. */
  confirmedIds: string[]
  /** Ids de quem o admin marcou como ausente (faltou). */
  absentIds: string[]
  /** Confirma/desconfirma um nome (visitante pode; não mexe em quem está ausente). */
  toggleConfirmed: (playerId: string) => void
  /** Marca o estado de presença. Ausente é só do admin. */
  setAttendance: (playerId: string, status: AttendanceStatus) => void
  setAllConfirmed: (confirmed: boolean) => void
  /** Limpa a lista inteira: confirmações e ausências. */
  clearAttendance: () => void
  addPlayer: (input: PlayerInput) => Player
  updatePlayer: (id: string, input: PlayerInput) => void
  deletePlayer: (id: string) => void
  /** Troca rápida das estrelas (nível 1-5) de um jogador. */
  setPlayerStars: (id: string, nivel: number) => void
  /** Aplica o ajuste de estrelas de uma partida/pelada e marca como aplicado. */
  applyStarAdjustment: (sourceId: string, changes: { playerId: string; nivel: number }[]) => void
  /** Quando o ajuste de estrelas de cada partida/pelada foi aplicado. */
  starAdjustments: Record<string, number>
  /** Já existe senha de admin criada neste aparelho? */
  adminConfigured: boolean
  /** Admin conectado (sessão válida) neste aparelho? */
  isAdmin: boolean
  /** Quando a sessão de admin expira, se houver. */
  adminSessionExpiresAt: number | null
  /** Primeira vez: cria a senha de admin e já entra conectado. */
  createAdminPassword: (password: string) => Promise<void>
  /** Entra como admin. Retorna false se a senha estiver errada. */
  loginAdmin: (password: string) => Promise<boolean>
  /** Troca a senha (exige a atual). Retorna false se a atual estiver errada. */
  changeAdminPassword: (current: string, next: string) => Promise<boolean>
  logoutAdmin: () => void
  /** true quando o Supabase está configurado (modo servidor). */
  serverMode: boolean
  syncStatus: SyncStatus
  /** E-mail da conta conectada via Supabase Auth, no modo servidor. */
  adminEmail: string | null
  /**
   * Situação da conta conectada: approved (admin de verdade), pending
   * (pedido aguardando), rejected, none (sem pedido) ou legacy (servidor
   * ainda sem a tabela de admins: autenticado continua valendo como admin).
   */
  serverAdminStatus: ServerAdminStatus | null
  /** Pedidos/admins visíveis para esta conta (admin aprovado vê todos). */
  adminRequests: AdminRequest[]
  /** true enquanto não há nenhum admin aprovado e o primeiro pode se ativar. */
  adminBootstrapAvailable: boolean
  /** Recarrega pedidos e situação de admin do servidor. */
  refreshAdminRequests: () => Promise<ServerAdminStatus | null>
  /** Pede para ser admin com a conta conectada. Retorna erro ou null. */
  requestAdmin: () => Promise<string | null>
  /** Ativa o primeiro admin aprovado (só enquanto não houver nenhum). */
  activateFirstAdmin: () => Promise<string | null>
  /** Admin aprovado aprova ou recusa um pedido. Retorna erro ou null. */
  decideAdminRequest: (userId: string, approve: boolean) => Promise<string | null>
  /** Jogador do elenco vinculado à conta conectada, se houver. */
  linkedPlayerId: string | null
  /** A tabela de vínculo existe no servidor? */
  profilesAvailable: boolean
  /** Modo servidor: cria conta normal (sem pedir admin). Retorna erro ou null. */
  signUpUser: (email: string, password: string) => Promise<string | null>
  /** Vincula a conta conectada a um jogador do elenco. Retorna erro ou null. */
  linkPlayer: (playerId: string) => Promise<string | null>
  /** Desfaz o vínculo da conta conectada. Retorna erro ou null. */
  unlinkPlayer: () => Promise<string | null>
  /** Modo servidor: cria a conta do admin. Retorna erro em português ou null. */
  signUpAdmin: (email: string, password: string) => Promise<string | null>
  /** Modo servidor: entra com e-mail e senha. Retorna erro em português ou null. */
  signInAdmin: (email: string, password: string) => Promise<string | null>
  /** Modo servidor: envia e-mail de recuperação de senha. Retorna erro ou null. */
  resetAdminPassword: (email: string) => Promise<string | null>
  /** Modo servidor: troca a senha do admin conectado. Retorna erro ou null. */
  changeServerAdminPassword: (next: string) => Promise<string | null>
  startSetup: () => void
  setSetupStep: (step: OngoingMatch['setupStep']) => void
  toggleSelected: (playerId: string) => void
  buildTeams: () => void
  randomizeTeams: () => void
  movePlayer: (playerId: string) => void
  renameTeam: (teamId: TeamId, name: string) => void
  startLive: () => void
  addEvent: (input: Omit<MatchEvent, 'id' | 'createdAt'>) => void
  undoEvent: () => void
  pauseTimer: () => void
  resumeTimer: () => void
  finishMatch: () => Match | null
  discardOngoing: () => void
  deleteMatch: (id: string) => void
  createPelada: (input: CreatePeladaInput) => Pelada | null
  startPeladaGame: (peladaId: string) => boolean
  finishPelada: (id: string) => void
  deletePelada: (id: string) => void
}

const StatsContext = createContext<StatsContextValue | null>(null)

export function StatsProvider({ children }: { children: ReactNode }) {
  const [hydrated, setHydrated] = useState(false)
  const [players, setPlayers] = useState<Player[]>([])
  const [matches, setMatches] = useState<Match[]>([])
  const [peladas, setPeladas] = useState<Pelada[]>([])
  const [ongoing, setOngoing] = useState<OngoingMatch | null>(null)
  const [attendance, setAttendanceState] = useState<AttendanceMarks>({})
  const [admin, setAdmin] = useState<AdminRecord | null>(null)
  const [adminSession, setAdminSession] = useState<AdminSession | null>(null)
  const [starAdjustments, setStarAdjustments] = useState<Record<string, number>>({})
  const serverMode = isSupabaseConfigured()
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(serverMode ? 'syncing' : 'local')
  const [serverAdminEmail, setServerAdminEmail] = useState<string | null>(null)
  const [serverAdminStatus, setServerAdminStatus] = useState<ServerAdminStatus | null>(null)
  const [adminRequests, setAdminRequests] = useState<AdminRequest[]>([])
  const [adminBootstrapAvailable, setAdminBootstrapAvailable] = useState(false)
  const [linkedPlayerId, setLinkedPlayerId] = useState<string | null>(null)
  const [profilesAvailable, setProfilesAvailable] = useState(false)
  const linkedPlayerRef = useRef<string | null>(null)
  const serverUserIdRef = useRef<string | null>(null)
  const requestAdminRef = useRef<() => Promise<string | null>>(async () => null)
  const attendanceRef = useRef(attendance)
  attendanceRef.current = attendance
  const adminRef = useRef<AdminRecord | null>(null)
  const adminSessionRef = useRef<AdminSession | null>(null)
  const playersRef = useRef(players)
  playersRef.current = players
  const matchesRef = useRef(matches)
  matchesRef.current = matches
  const peladasRef = useRef(peladas)
  peladasRef.current = peladas
  const starAdjustmentsRef = useRef(starAdjustments)
  starAdjustmentsRef.current = starAdjustments
  // Controle da sincronização: alterações locais ainda não enviadas e ids que
  // o servidor conhecia no último envio (para propagar exclusões).
  const syncDirtyRef = useRef(false)
  const knownIdsRef = useRef<KnownIds>(EMPTY_KNOWN_IDS)
  const applyingRemoteRef = useRef(false)
  const initialSyncDoneRef = useRef(false)
  const serverAdminRef = useRef(false)
  const pushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const currentSnapshot = useCallback((): SyncSnapshot => {
    return {
      players: playersRef.current,
      matches: matchesRef.current,
      peladas: peladasRef.current,
      attendance: attendanceRef.current,
      linkedPlayerId: linkedPlayerRef.current,
      starAdjustments: starAdjustmentsRef.current,
    }
  }, [])

  const persistSyncMeta = useCallback(() => {
    writeJSON(STORAGE_KEYS.syncMeta, { dirty: syncDirtyRef.current, knownIds: knownIdsRef.current })
  }, [])

  /**
   * Descobre se a conta conectada é admin aprovado, pendente ou recusada.
   * Servidor ainda sem a tabela de admins (migração não rodada): mantém o
   * comportamento antigo, em que estar autenticado já valia como admin,
   * para ninguém ficar trancado fora do próprio app.
   */
  const refreshAdminStatus = useCallback(async (): Promise<ServerAdminStatus | null> => {
    const supabase = getSupabase()
    if (!supabase) return null
    const { data: sessionData } = await supabase.auth.getSession()
    const user = sessionData.session?.user ?? null
    serverUserIdRef.current = user?.id ?? null
    setServerAdminEmail(user?.email ?? null)
    if (!user) {
      serverAdminRef.current = false
      setServerAdminStatus(null)
      setAdminRequests([])
      setAdminBootstrapAvailable(false)
      linkedPlayerRef.current = null
      setLinkedPlayerId(null)
      return null
    }
    // Vínculo conta -> jogador do elenco (login normal). Tabela ausente =
    // migração de login ainda não rodada; o resto continua funcionando.
    const profile = await supabase.from('profiles').select('player_id').eq('user_id', user.id).maybeSingle()
    if (profile.error) {
      setProfilesAvailable(false)
      linkedPlayerRef.current = null
      setLinkedPlayerId(null)
    } else {
      setProfilesAvailable(true)
      linkedPlayerRef.current = profile.data?.player_id ?? null
      setLinkedPlayerId(profile.data?.player_id ?? null)
    }
    const { data, error } = await supabase
      .from('admins')
      .select('user_id, email, status, requested_at')
      .order('requested_at', { ascending: true })
    if (error) {
      // Tabela ainda não existe (migração de admins não rodada): modo antigo.
      serverAdminRef.current = true
      setServerAdminStatus('legacy')
      setAdminRequests([])
      setAdminBootstrapAvailable(false)
      return 'legacy'
    }
    const rows = (data ?? []) as {
      user_id: string
      email: string
      status: AdminRequest['status']
      requested_at: string | null
    }[]
    setAdminRequests(
      rows.map((row) => ({
        userId: row.user_id,
        email: row.email,
        status: row.status,
        requestedAt: row.requested_at,
      })),
    )
    const mine = rows.find((row) => row.user_id === user.id)
    const status: ServerAdminStatus = mine ? mine.status : 'none'
    setServerAdminStatus(status)
    serverAdminRef.current = status === 'approved'
    if (status !== 'approved') {
      const { data: bootstrap } = await supabase.rpc('admin_bootstrap_available')
      setAdminBootstrapAvailable(Boolean(bootstrap))
    } else {
      setAdminBootstrapAvailable(false)
    }
    return status
  }, [])

  const pushNow = useCallback(async () => {
    const supabase = getSupabase()
    if (!supabase) return
    setSyncStatus('syncing')
    try {
      const snapshot = currentSnapshot()
      // Visitante sem login só escreve presença; o resto espera o admin.
      const attendanceOnly = !serverAdminRef.current
      const result = await pushRemote(supabase, snapshot, knownIdsRef.current, { attendanceOnly })
      knownIdsRef.current = result.knownIds
      const hasAbsent = Object.values(snapshot.attendance).includes('absent')
      if ((attendanceOnly && snapshotHasData(snapshot)) || (hasAbsent && !result.attendanceStatusSaved)) {
        // Sem a coluna de status no servidor, a ausência fica pendente de
        // migração: guardada neste aparelho, sobe quando o SQL for rodado.
        // Presença subiu, mas elenco/histórico locais ainda precisam do admin.
        syncDirtyRef.current = true
        persistSyncMeta()
        setSyncStatus('pending')
        return
      }
      syncDirtyRef.current = false
      persistSyncMeta()
      setSyncStatus('synced')
    } catch {
      // Servidor inacessível ou sem permissão: segue local, tenta depois.
      persistSyncMeta()
      setSyncStatus(serverAdminRef.current ? 'offline' : 'pending')
    }
  }, [currentSnapshot, persistSyncMeta])

  const schedulePush = useCallback(() => {
    // Antes da sincronização inicial terminar, não marca pendência: os dados
    // locais recém-carregados não são uma alteração nova.
    if (!serverMode || applyingRemoteRef.current || !initialSyncDoneRef.current) return
    syncDirtyRef.current = true
    persistSyncMeta()
    if (pushTimerRef.current) clearTimeout(pushTimerRef.current)
    pushTimerRef.current = setTimeout(() => {
      void pushNow()
    }, 800)
  }, [serverMode, persistSyncMeta, pushNow])

  const loadFromStorage = useCallback(() => {
    const snapshot = loadSnapshot()
    setPlayers(snapshot.players)
    setMatches(snapshot.matches)
    setOngoing(snapshot.ongoing)
    setPeladas(snapshot.peladas)
    setAttendanceState(snapshot.attendance)
    setAdmin(snapshot.admin)
    adminRef.current = snapshot.admin
    const session = isSessionValid(snapshot.adminSession) ? snapshot.adminSession : null
    setAdminSession(session)
    adminSessionRef.current = session
    setStarAdjustments(snapshot.starAdjustments)
  }, [])

  useEffect(() => {
    loadFromStorage()
    setHydrated(true)
  }, [loadFromStorage])

  useEffect(() => {
    if (!hydrated) return
    writeJSON(STORAGE_KEYS.players, players)
  }, [hydrated, players])

  useEffect(() => {
    if (!hydrated) return
    writeJSON(STORAGE_KEYS.matches, matches)
  }, [hydrated, matches])

  useEffect(() => {
    if (!hydrated) return
    if (ongoing) writeJSON(STORAGE_KEYS.ongoing, ongoing)
    else removeKey(STORAGE_KEYS.ongoing)
  }, [hydrated, ongoing])

  useEffect(() => {
    if (!hydrated) return
    writeJSON(STORAGE_KEYS.peladas, peladas)
  }, [hydrated, peladas])

  useEffect(() => {
    if (!hydrated) return
    writeJSON(STORAGE_KEYS.attendance, attendance)
  }, [hydrated, attendance])

  useEffect(() => {
    adminRef.current = admin
  }, [admin])

  useEffect(() => {
    adminSessionRef.current = adminSession
  }, [adminSession])

  useEffect(() => {
    if (!hydrated) return
    if (admin) writeJSON(STORAGE_KEYS.admin, admin)
    else removeKey(STORAGE_KEYS.admin)
  }, [hydrated, admin])

  useEffect(() => {
    if (!hydrated) return
    if (adminSession && isSessionValid(adminSession)) writeJSON(STORAGE_KEYS.adminSession, adminSession)
    else removeKey(STORAGE_KEYS.adminSession)
  }, [hydrated, adminSession])

  useEffect(() => {
    if (!hydrated) return
    writeJSON(STORAGE_KEYS.starAdjustments, starAdjustments)
  }, [hydrated, starAdjustments])

  useEffect(() => {
    const keys: string[] = Object.values(STORAGE_KEYS)
    const handleStorage = (event: StorageEvent) => {
      if (event.key === null || keys.includes(event.key)) loadFromStorage()
    }
    window.addEventListener('storage', handleStorage)
    return () => window.removeEventListener('storage', handleStorage)
  }, [loadFromStorage])

  // Qualquer alteração nos dados sincronizáveis agenda o envio ao servidor.
  useEffect(() => {
    if (!hydrated) return
    schedulePush()
  }, [hydrated, players, matches, peladas, attendance, starAdjustments, schedulePush])

  // Sincronização inicial e sessão do admin no modo servidor.
  useEffect(() => {
    if (!hydrated || !serverMode) return
    const supabase = getSupabase()
    if (!supabase) return
    let cancelled = false

    try {
      const meta = JSON.parse(window.localStorage.getItem(STORAGE_KEYS.syncMeta) ?? 'null') as {
        dirty?: boolean
        knownIds?: KnownIds
      } | null
      if (meta) {
        syncDirtyRef.current = Boolean(meta.dirty)
        knownIdsRef.current = meta.knownIds ?? EMPTY_KNOWN_IDS
      }
    } catch {
      // Meta ilegível: recomeça do zero, sem apagar dado nenhum.
    }

    async function initialSync() {
      setSyncStatus('syncing')
      try {
        await refreshAdminStatus()
        if (cancelled) return

        const remote = await fetchRemote(supabase!)
        if (cancelled) return
        const local = currentSnapshot()
        const remoteEmpty = !snapshotHasData(remote) && Object.keys(remote.attendance).length === 0

        if (remoteEmpty && snapshotHasData(local)) {
          // Primeira conexão: os dados deste aparelho migram para o servidor.
          // Exige admin conectado; sem login, ficam guardados e sobem depois.
          syncDirtyRef.current = true
          persistSyncMeta()
          initialSyncDoneRef.current = true
          if (serverAdminRef.current) await pushNow()
          else setSyncStatus('pending')
          return
        }

        if (syncDirtyRef.current && serverAdminRef.current) {
          // Alterações feitas offline neste aparelho: o último a salvar vence.
          initialSyncDoneRef.current = true
          await pushNow()
          return
        }

        if (syncDirtyRef.current && !serverAdminRef.current) {
          // Visitante confirmou presença offline: sobe a presença e o resto
          // vem do servidor.
          try {
            await pushRemote(supabase!, local, knownIdsRef.current, { attendanceOnly: true })
          } catch {
            // Sem rede de novo: mantém a confirmação local e avisa no status.
            initialSyncDoneRef.current = true
            setSyncStatus('offline')
            return
          }
          syncDirtyRef.current = false
        }

        // Servidor é a fonte ao abrir: substitui o estado local pelo dele.
        applyingRemoteRef.current = true
        setPlayers(remote.players)
        setMatches(remote.matches)
        setPeladas(remote.peladas)
        // Servidor ainda sem a coluna de status: preserva as ausências locais,
        // que ele não conhece, em vez de apagá-las ao abrir o app.
        const mergedAttendance =
          remote.attendanceHasStatus === false
            ? {
                ...remote.attendance,
                ...Object.fromEntries(
                  Object.entries(local.attendance).filter(([, status]) => status === 'absent'),
                ),
              }
            : remote.attendance
        setAttendanceState(mergedAttendance)
        setStarAdjustments(remote.starAdjustments)
        knownIdsRef.current = snapshotKnownIds(remote)
        syncDirtyRef.current = false
        persistSyncMeta()
        initialSyncDoneRef.current = true
        setSyncStatus('synced')
        // Libera o agendamento de envios no próximo ciclo, já com os dados novos.
        setTimeout(() => {
          applyingRemoteRef.current = false
        }, 0)
      } catch {
        // Servidor inacessível: continua 100% local, sem perder nada.
        initialSyncDoneRef.current = true
        if (!cancelled) setSyncStatus('offline')
      }
    }

    void initialSync()

    const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
      void (async () => {
        await refreshAdminStatus()
        // Admin aprovado entrou com alterações/migração pendentes: envia agora.
        if (session && serverAdminRef.current && syncDirtyRef.current && initialSyncDoneRef.current) {
          void pushNow()
        }
      })()
    })

    return () => {
      cancelled = true
      authListener.subscription.unsubscribe()
    }
    // Roda uma vez, logo depois da hidratação local.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, serverMode])

  const addPlayer = useCallback((input: PlayerInput): Player => {
    const player: Player = {
      id: uid(),
      nome: input.nome.trim(),
      apelido: input.apelido?.trim() || undefined,
      posicao: input.posicao,
      nivel: playerNivel(input),
      createdAt: Date.now(),
    }
    setPlayers((prev) => [...prev, player])
    return player
  }, [])

  const updatePlayer = useCallback((id: string, input: PlayerInput) => {
    setPlayers((prev) =>
      prev.map((player) =>
        player.id === id
          ? {
              ...player,
              nome: input.nome.trim(),
              apelido: input.apelido?.trim() || undefined,
              posicao: input.posicao,
              nivel: playerNivel(input),
            }
          : player,
      ),
    )
  }, [])

  const deletePlayer = useCallback((id: string) => {
    setPlayers((prev) => prev.filter((player) => player.id !== id))
    setAttendanceState((prev) => {
      if (!(id in prev)) return prev
      const next = { ...prev }
      delete next[id]
      return next
    })
    // Se o jogador estava selecionado para a próxima partida, tira ele de lá também.
    setOngoing((prev) =>
      prev && prev.phase === 'setup'
        ? {
            ...prev,
            selectedIds: prev.selectedIds.filter((selected) => selected !== id),
            teams: prev.teams.map((team) => ({
              ...team,
              roster: team.roster.filter((member) => member.id !== id),
            })) as [MatchTeam, MatchTeam],
          }
        : prev,
    )
  }, [])

  const setPlayerStars = useCallback((id: string, nivel: number) => {
    setPlayers((prev) =>
      prev.map((player) => (player.id === id ? { ...player, nivel: playerNivel({ nivel }) } : player)),
    )
  }, [])

  const applyStarAdjustment = useCallback(
    (sourceId: string, changes: { playerId: string; nivel: number }[]) => {
      if (changes.length > 0) {
        const byId = new Map(changes.map((change) => [change.playerId, change.nivel]))
        setPlayers((prev) =>
          prev.map((player) =>
            byId.has(player.id) ? { ...player, nivel: playerNivel({ nivel: byId.get(player.id) }) } : player,
          ),
        )
      }
      setStarAdjustments((prev) => ({ ...prev, [sourceId]: Date.now() }))
    },
    [],
  )

  const createAdminPassword = useCallback(async (password: string) => {
    const record = await createAdminRecord(password)
    setAdmin(record)
    setAdminSession(newAdminSession())
  }, [])

  const loginAdmin = useCallback(
    async (password: string): Promise<boolean> => {
      if (!admin) return false
      const ok = await verifyAdminPassword(admin, password)
      if (ok) setAdminSession(newAdminSession())
      return ok
    },
    [admin],
  )

  const changeAdminPassword = useCallback(
    async (current: string, next: string): Promise<boolean> => {
      if (!admin) return false
      const ok = await verifyAdminPassword(admin, current)
      if (!ok) return false
      setAdmin(await createAdminRecord(next))
      setAdminSession(newAdminSession())
      return true
    },
    [admin],
  )

  const logoutAdmin = useCallback(() => {
    setAdminSession(null)
    const supabase = getSupabase()
    if (supabase) {
      void supabase.auth.signOut()
      serverAdminRef.current = false
      serverUserIdRef.current = null
      setServerAdminEmail(null)
      setServerAdminStatus(null)
      setAdminRequests([])
      setAdminBootstrapAvailable(false)
      linkedPlayerRef.current = null
      setLinkedPlayerId(null)
    }
  }, [])

  const signUpAdmin = useCallback(async (email: string, password: string): Promise<string | null> => {
    const supabase = getSupabase()
    if (!supabase) return 'Servidor não configurado neste site.'
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: { emailRedirectTo: `${window.location.origin}/admin` },
    })
    if (error) return traduzErroAuth(error.message)
    // Sem sessão imediata = o Supabase pediu confirmação por e-mail. Depois de
    // confirmar e entrar, a pessoa toca em "Pedir para ser admin" aqui.
    if (!data.session) {
      return 'Conta criada. Confirme pelo link enviado ao seu e-mail, entre aqui e toque em “Pedir para ser admin”.'
    }
    // Conta criada e conectada: já entra o pedido de admin como pendente,
    // sem nenhum poder de escrita até o organizador aprovar.
    await refreshAdminStatus()
    return requestAdminRef.current()
  }, [refreshAdminStatus])

  const signInAdmin = useCallback(async (email: string, password: string): Promise<string | null> => {
    const supabase = getSupabase()
    if (!supabase) return 'Servidor não configurado neste site.'
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    return error ? traduzErroAuth(error.message) : null
  }, [])

  const resetAdminPassword = useCallback(async (email: string): Promise<string | null> => {
    const supabase = getSupabase()
    if (!supabase) return 'Servidor não configurado neste site.'
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/admin`,
    })
    return error ? traduzErroAuth(error.message) : null
  }, [])

  const changeServerAdminPassword = useCallback(async (next: string): Promise<string | null> => {
    const supabase = getSupabase()
    if (!supabase) return 'Servidor não configurado neste site.'
    const { error } = await supabase.auth.updateUser({ password: next })
    return error ? traduzErroAuth(error.message) : null
  }, [])

  const isAdminNow = useCallback(() => {
    return serverMode
      ? serverAdminRef.current
      : adminRef.current != null && isSessionValid(adminSessionRef.current)
  }, [serverMode])

  const setAttendance = useCallback(
    (playerId: string, status: AttendanceStatus) => {
      // Marcar (ou desfazer) ausência é ação do admin, na hora do jogo.
      const current = attendanceRef.current[playerId] ?? 'pending'
      if ((status === 'absent' || current === 'absent') && !isAdminNow()) return
      setAttendanceState((prev) => {
        if (status === 'pending') {
          if (!(playerId in prev)) return prev
          const next = { ...prev }
          delete next[playerId]
          return next
        }
        return prev[playerId] === status ? prev : { ...prev, [playerId]: status }
      })
      if (status === 'absent') {
        // Quem faltou sai da seleção e dos times em montagem na hora.
        setOngoing((prev) =>
          prev && prev.phase === 'setup'
            ? {
                ...prev,
                selectedIds: prev.selectedIds.filter((id) => id !== playerId),
                teams: prev.teams.map((team) => ({
                  ...team,
                  roster: team.roster.filter((member) => member.id !== playerId),
                })) as [MatchTeam, MatchTeam],
              }
            : prev,
        )
      }
    },
    [isAdminNow],
  )

  const requestAdmin = useCallback(async (): Promise<string | null> => {
    const supabase = getSupabase()
    if (!supabase) return 'Servidor não configurado neste site.'
    const { data: sessionData } = await supabase.auth.getSession()
    const user = sessionData.session?.user
    if (!user?.email) return 'Entre com a sua conta para pedir para ser admin.'
    await refreshAdminStatus()
    if (serverAdminRef.current) return null
    const { error } = await supabase.from('admins').upsert(
      { user_id: user.id, email: user.email, status: 'pending', requested_at: new Date().toISOString() },
      { onConflict: 'user_id' },
    )
    if (error) {
      return error.message.includes('admins')
        ? 'O servidor ainda não tem a tabela de admins. Peça ao organizador para rodar a migração.'
        : `Não foi possível enviar o pedido: ${error.message}`
    }
    await refreshAdminStatus()
    return null
  }, [refreshAdminStatus])
  requestAdminRef.current = requestAdmin

  const activateFirstAdmin = useCallback(async (): Promise<string | null> => {
    const supabase = getSupabase()
    if (!supabase) return 'Servidor não configurado neste site.'
    const { data: sessionData } = await supabase.auth.getSession()
    const user = sessionData.session?.user
    if (!user?.email) return 'Entre com a sua conta para ativar o admin.'
    const { error } = await supabase.from('admins').upsert(
      {
        user_id: user.id,
        email: user.email,
        status: 'approved',
        decided_at: new Date().toISOString(),
        decided_by: user.id,
      },
      { onConflict: 'user_id' },
    )
    if (error) return `Não foi possível ativar o admin: ${error.message}`
    await refreshAdminStatus()
    if (syncDirtyRef.current && initialSyncDoneRef.current) void pushNow()
    return null
  }, [refreshAdminStatus, pushNow])

  const decideAdminRequest = useCallback(
    async (userId: string, approve: boolean): Promise<string | null> => {
      const supabase = getSupabase()
      if (!supabase) return 'Servidor não configurado neste site.'
      const { error } = await supabase
        .from('admins')
        .update({
          status: approve ? 'approved' : 'rejected',
          decided_at: new Date().toISOString(),
          decided_by: serverUserIdRef.current,
        })
        .eq('user_id', userId)
      if (error) {
        return error.message.includes('Limite de 3')
          ? `Limite de ${MAX_ADMINS} admins aprovados atingido. Recuse ou remova um admin antes de aprovar outro.`
          : `Não foi possível ${approve ? 'aprovar' : 'recusar'}: ${error.message}`
      }
      await refreshAdminStatus()
      return null
    },
    [refreshAdminStatus],
  )

  const signUpUser = useCallback(
    async (email: string, password: string): Promise<string | null> => {
      const supabase = getSupabase()
      if (!supabase) return 'Servidor não configurado neste site.'
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: { emailRedirectTo: `${window.location.origin}/login` },
      })
      if (error) return traduzErroAuth(error.message)
      if (!data.session) {
        return 'Conta criada. Confirme pelo link enviado ao seu e-mail e depois entre aqui.'
      }
      await refreshAdminStatus()
      return null
    },
    [refreshAdminStatus],
  )

  const linkPlayer = useCallback(
    async (playerId: string): Promise<string | null> => {
      const supabase = getSupabase()
      if (!supabase) return 'Servidor não configurado neste site.'
      const { data: sessionData } = await supabase.auth.getSession()
      const user = sessionData.session?.user
      if (!user?.email) return 'Entre com a sua conta para vincular o jogador.'
      const { error } = await supabase.from('profiles').upsert(
        { user_id: user.id, email: user.email, player_id: playerId },
        { onConflict: 'user_id' },
      )
      if (error) {
        return error.message.includes('profiles_player_id_key') || error.message.includes('duplicate')
          ? 'Esse jogador já está vinculado a outra conta. Fale com o organizador se for você mesmo.'
          : `Não foi possível vincular: ${error.message}`
      }
      await refreshAdminStatus()
      return null
    },
    [refreshAdminStatus],
  )

  const unlinkPlayer = useCallback(async (): Promise<string | null> => {
    const supabase = getSupabase()
    if (!supabase) return 'Servidor não configurado neste site.'
    const { data: sessionData } = await supabase.auth.getSession()
    const user = sessionData.session?.user
    if (!user) return 'Entre com a sua conta primeiro.'
    const { error } = await supabase.from('profiles').delete().eq('user_id', user.id)
    if (error) return `Não foi possível desvincular: ${error.message}`
    await refreshAdminStatus()
    return null
  }, [refreshAdminStatus])

  const toggleConfirmed = useCallback(
    (playerId: string) => {
      const current = attendanceRef.current[playerId] ?? 'pending'
      // Visitante não desfaz ausência do admin tocando no nome.
      if (current === 'absent' && !isAdminNow()) return
      setAttendance(playerId, current === 'confirmed' ? 'pending' : 'confirmed')
    },
    [isAdminNow, setAttendance],
  )

  const setAllConfirmed = useCallback((confirmed: boolean) => {
    setAttendanceState((prev) => {
      const next: AttendanceMarks = {}
      for (const player of playersRef.current) {
        // Ausência marcada pelo admin não é desfeita pelo "confirmar todos".
        if (prev[player.id] === 'absent') next[player.id] = 'absent'
        else if (confirmed) next[player.id] = 'confirmed'
      }
      return next
    })
  }, [])

  const clearAttendance = useCallback(() => {
    // Limpar para a próxima pelada apaga confirmações e ausências juntas.
    setAttendanceState({})
  }, [])

  const startSetup = useCallback(() => {
    const next = createOngoing()
    // Quem confirmou presença já entra pré-selecionado para montar os times.
    const rosterIds = new Set(playersRef.current.map((player) => player.id))
    next.selectedIds = Object.entries(attendanceRef.current)
      .filter(([id, status]) => status === 'confirmed' && rosterIds.has(id))
      .map(([id]) => id)
    setOngoing(next)
  }, [])

  const createPelada = useCallback((input: CreatePeladaInput): Pelada | null => {
    const name = input.name.trim()
    if (!name) return null
    if (input.teams.length < MIN_PELADA_TEAMS || input.teams.length > MAX_PELADA_TEAMS) {
      return null
    }

    const teams: PeladaTeam[] = input.teams.map((team, index) => ({
      id: uid(),
      name: team.name.trim() || defaultTeamName(index),
      roster: team.roster.map((member) => ({ ...member })),
    }))
    if (teams.some((team) => team.roster.length === 0)) return null
    const uniqueNames = new Set(teams.map((team) => team.name.toLocaleLowerCase('pt-BR')))
    if (uniqueNames.size !== teams.length) return null

    const pelada: Pelada = {
      id: uid(),
      name,
      createdAt: Date.now(),
      teams,
      games: [],
      finishedAt: null,
    }
    setPeladas((prev) => [pelada, ...prev])
    return pelada
  }, [])

  /** Monta o próximo confronto da fila (quem ganha fica) e já abre o jogo ao vivo. */
  const startPeladaGame = useCallback((peladaId: string): boolean => {
    const pelada = peladasRef.current.find((item) => item.id === peladaId)
    if (!pelada || pelada.finishedAt != null) return false
    const next = getPeladaStatus(pelada, matchesRef.current).nextGame
    if (!next) return false
    const home = pelada.teams.find((team) => team.id === next.homeId)
    const away = pelada.teams.find((team) => team.id === next.awayId)
    if (!home || !away || home.roster.length === 0 || away.roster.length === 0) return false

    const now = Date.now()
    setOngoing({
      id: uid(),
      createdAt: now,
      phase: 'live',
      setupStep: 'teams',
      selectedIds: [...home.roster, ...away.roster].map((member) => member.id),
      teams: [
        { id: 'a', name: home.name, roster: home.roster.map((member) => ({ ...member })) },
        { id: 'b', name: away.name, roster: away.roster.map((member) => ({ ...member })) },
      ],
      events: [],
      startedAt: now,
      timer: { elapsedMs: 0, runningSince: now },
      pelada: {
        peladaId: pelada.id,
        peladaName: pelada.name,
        number: next.number,
        homeId: home.id,
        awayId: away.id,
      },
    })
    return true
  }, [])

  const finishPelada = useCallback((id: string) => {
    setPeladas((prev) =>
      prev.map((pelada) =>
        pelada.id === id && pelada.finishedAt == null ? { ...pelada, finishedAt: Date.now() } : pelada,
      ),
    )
  }, [])

  const deletePelada = useCallback((id: string) => {
    setPeladas((prev) => prev.filter((pelada) => pelada.id !== id))
  }, [])

  const setSetupStep = useCallback((step: OngoingMatch['setupStep']) => {
    setOngoing((prev) => (prev && prev.phase === 'setup' ? { ...prev, setupStep: step } : prev))
  }, [])

  const toggleSelected = useCallback((playerId: string) => {
    // Quem está marcado como ausente não entra na seleção nem no sorteio.
    if (attendanceRef.current[playerId] === 'absent') return
    setOngoing((prev) => {
      if (!prev || prev.phase !== 'setup') return prev
      const has = prev.selectedIds.includes(playerId)
      return {
        ...prev,
        selectedIds: has ? prev.selectedIds.filter((id) => id !== playerId) : [...prev.selectedIds, playerId],
      }
    })
  }, [])

  const buildTeams = useCallback(() => {
    setOngoing((prev) => {
      if (!prev || prev.phase !== 'setup') return prev
      const selectedIds = prev.selectedIds.filter((id) => attendanceRef.current[id] !== 'absent')
      const teams = distributeTeams(selectedIds, playersRef.current, prev.teams, false)
      return { ...prev, selectedIds, teams, setupStep: 'teams' }
    })
  }, [])

  const randomizeTeams = useCallback(() => {
    setOngoing((prev) => {
      if (!prev || prev.phase !== 'setup') return prev
      const selectedIds = prev.selectedIds.filter((id) => attendanceRef.current[id] !== 'absent')
      const teams = distributeTeams(selectedIds, playersRef.current, prev.teams, true)
      return { ...prev, selectedIds, teams }
    })
  }, [])

  const movePlayer = useCallback((playerId: string) => {
    setOngoing((prev) => {
      if (!prev || prev.phase !== 'setup') return prev
      const [teamA, teamB] = prev.teams
      const inA = teamA.roster.some((member) => member.id === playerId)
      const inB = teamB.roster.some((member) => member.id === playerId)
      if (!inA && !inB) return prev
      if (inA) {
        const member = teamA.roster.find((m) => m.id === playerId)!
        return {
          ...prev,
          teams: [
            { ...teamA, roster: teamA.roster.filter((m) => m.id !== playerId) },
            { ...teamB, roster: [...teamB.roster, member] },
          ],
        }
      }
      const member = teamB.roster.find((m) => m.id === playerId)!
      return {
        ...prev,
        teams: [
          { ...teamA, roster: [...teamA.roster, member] },
          { ...teamB, roster: teamB.roster.filter((m) => m.id !== playerId) },
        ],
      }
    })
  }, [])

  const renameTeam = useCallback((teamId: TeamId, name: string) => {
    setOngoing((prev) => {
      if (!prev) return prev
      return {
        ...prev,
        teams: prev.teams.map((team) => (team.id === teamId ? { ...team, name } : team)) as [
          MatchTeam,
          MatchTeam,
        ],
      }
    })
  }, [])

  const startLive = useCallback(() => {
    setOngoing((prev) => {
      if (!prev || prev.phase !== 'setup') return prev
      if (prev.teams[0].roster.length === 0 || prev.teams[1].roster.length === 0) return prev
      const now = Date.now()
      return { ...prev, phase: 'live', startedAt: now, timer: { elapsedMs: 0, runningSince: now } }
    })
  }, [])

  const addEvent = useCallback((input: Omit<MatchEvent, 'id' | 'createdAt'>) => {
    setOngoing((prev) => {
      if (!prev || prev.phase !== 'live') return prev
      return {
        ...prev,
        events: [...prev.events, { ...input, id: uid(), createdAt: Date.now() }],
      }
    })
  }, [])

  const undoEvent = useCallback(() => {
    setOngoing((prev) => {
      if (!prev || prev.phase !== 'live' || prev.events.length === 0) return prev
      return { ...prev, events: prev.events.slice(0, -1) }
    })
  }, [])

  const pauseTimer = useCallback(() => {
    setOngoing((prev) => {
      if (!prev || prev.timer.runningSince == null) return prev
      const now = Date.now()
      return {
        ...prev,
        timer: { elapsedMs: currentElapsedMs(prev.timer, now), runningSince: null },
      }
    })
  }, [])

  const resumeTimer = useCallback(() => {
    setOngoing((prev) => {
      if (!prev || prev.timer.runningSince != null) return prev
      return { ...prev, timer: { ...prev.timer, runningSince: Date.now() } }
    })
  }, [])

  const finishMatch = useCallback((): Match | null => {
    if (!ongoing || ongoing.phase !== 'live') return null
    const now = Date.now()
    const peladaLink = ongoing.pelada ?? null
    const match: Match = {
      id: ongoing.id,
      createdAt: ongoing.startedAt ?? ongoing.createdAt,
      endedAt: now,
      teams: ongoing.teams,
      events: ongoing.events,
      durationSeconds: Math.round(currentElapsedMs(ongoing.timer, now) / 1000),
      ...(peladaLink
        ? { pelada: { id: peladaLink.peladaId, name: peladaLink.peladaName, number: peladaLink.number } }
        : {}),
    }
    setMatches((prev) => [match, ...prev])

    if (peladaLink) {
      const game: PeladaGame = {
        id: uid(),
        number: peladaLink.number,
        homeId: peladaLink.homeId,
        awayId: peladaLink.awayId,
        matchId: match.id,
      }
      // O resultado entra no fim da lista e a fila do "quem ganha fica" é recalculada a partir dela.
      setPeladas((prev) =>
        prev.map((pelada) => (pelada.id === peladaLink.peladaId ? { ...pelada, games: [...pelada.games, game] } : pelada)),
      )
    }

    setOngoing(null)
    return match
  }, [ongoing])

  const discardOngoing = useCallback(() => {
    setOngoing(null)
  }, [])

  const deleteMatch = useCallback((id: string) => {
    setMatches((prev) => prev.filter((match) => match.id !== id))
    // Se a partida era de uma pelada, o jogo sai dela e a fila do "quem ganha fica" se refaz sozinha.
    setPeladas((prev) =>
      prev.map((pelada) =>
        pelada.games.some((game) => game.matchId === id)
          ? { ...pelada, games: pelada.games.filter((game) => game.matchId !== id) }
          : pelada,
      ),
    )
  }, [])

  const confirmedIds = useMemo(
    () => Object.entries(attendance).filter(([, status]) => status === 'confirmed').map(([id]) => id),
    [attendance],
  )
  const absentIds = useMemo(
    () => Object.entries(attendance).filter(([, status]) => status === 'absent').map(([id]) => id),
    [attendance],
  )

  const value = useMemo<StatsContextValue>(
    () => ({
      hydrated,
      players,
      matches,
      peladas,
      ongoing,
      attendance,
      confirmedIds,
      absentIds,
      toggleConfirmed,
      setAttendance,
      setAllConfirmed,
      clearAttendance,
      addPlayer,
      updatePlayer,
      deletePlayer,
      setPlayerStars,
      applyStarAdjustment,
      starAdjustments,
      adminConfigured: serverMode ? true : admin != null,
      isAdmin: serverMode ? serverAdminStatus === 'approved' || serverAdminStatus === 'legacy' : admin != null && isSessionValid(adminSession),
      adminSessionExpiresAt: serverMode ? null : (adminSession?.expiresAt ?? null),
      createAdminPassword,
      loginAdmin,
      changeAdminPassword,
      logoutAdmin,
      serverMode,
      syncStatus,
      adminEmail: serverAdminEmail,
      serverAdminStatus,
      adminRequests,
      adminBootstrapAvailable,
      refreshAdminRequests: refreshAdminStatus,
      requestAdmin,
      activateFirstAdmin,
      decideAdminRequest,
      linkedPlayerId,
      profilesAvailable,
      signUpUser,
      linkPlayer,
      unlinkPlayer,
      signUpAdmin,
      signInAdmin,
      resetAdminPassword,
      changeServerAdminPassword,
      startSetup,
      setSetupStep,
      toggleSelected,
      buildTeams,
      randomizeTeams,
      movePlayer,
      renameTeam,
      startLive,
      addEvent,
      undoEvent,
      pauseTimer,
      resumeTimer,
      finishMatch,
      discardOngoing,
      deleteMatch,
      createPelada,
      startPeladaGame,
      finishPelada,
      deletePelada,
    }),
    [
      hydrated,
      players,
      matches,
      peladas,
      ongoing,
      attendance,
      confirmedIds,
      absentIds,
      toggleConfirmed,
      setAttendance,
      setAllConfirmed,
      clearAttendance,
      addPlayer,
      updatePlayer,
      deletePlayer,
      setPlayerStars,
      applyStarAdjustment,
      starAdjustments,
      admin,
      adminSession,
      createAdminPassword,
      loginAdmin,
      changeAdminPassword,
      logoutAdmin,
      serverMode,
      syncStatus,
      serverAdminEmail,
      serverAdminStatus,
      adminRequests,
      adminBootstrapAvailable,
      refreshAdminStatus,
      requestAdmin,
      activateFirstAdmin,
      decideAdminRequest,
      linkedPlayerId,
      profilesAvailable,
      signUpUser,
      linkPlayer,
      unlinkPlayer,
      signUpAdmin,
      signInAdmin,
      resetAdminPassword,
      changeServerAdminPassword,
      startSetup,
      setSetupStep,
      toggleSelected,
      buildTeams,
      randomizeTeams,
      movePlayer,
      renameTeam,
      startLive,
      addEvent,
      undoEvent,
      pauseTimer,
      resumeTimer,
      finishMatch,
      discardOngoing,
      deleteMatch,
      createPelada,
      startPeladaGame,
      finishPelada,
      deletePelada,
    ],
  )

  return <StatsContext.Provider value={value}>{children}</StatsContext.Provider>
}

export function useStats(): StatsContextValue {
  const context = useContext(StatsContext)
  if (!context) throw new Error('useStats precisa estar dentro de StatsProvider')
  return context
}
