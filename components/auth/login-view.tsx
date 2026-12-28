'use client'

import Link from 'next/link'
import { useMemo, useState, type FormEvent } from 'react'
import {
  CalendarCheck2,
  Eye,
  EyeOff,
  Link2,
  Lock,
  LogOut,
  Medal,
  ShieldCheck,
  Trophy,
  Unlink,
  UserRound,
} from 'lucide-react'
import { PageHeader } from '@/components/ui/page-header'
import { PageLoading } from '@/components/ui/page-loading'
import { StarRating } from '@/components/ui/star-rating'
import { FIELD_CLASS } from '@/components/roster/player-form-sheet'
import { displayName, plural } from '@/lib/format'
import { aggregatePlayers, buildSeasonRanking, SEASON_POINTS } from '@/lib/stats'
import { useStats } from '@/lib/store'
import { playerNivel } from '@/lib/types'
import { cn } from '@/lib/utils'

export function LoginView() {
  const {
    hydrated,
    players,
    matches,
    attendance,
    toggleConfirmed,
    serverMode,
    adminEmail,
    isAdmin,
    serverAdminStatus,
    linkedPlayerId,
    profilesAvailable,
    signUpUser,
    signInAdmin,
    resetAdminPassword,
    logoutAdmin,
    linkPlayer,
    unlinkPlayer,
  } = useStats()

  const [mode, setMode] = useState<'entrar' | 'criar' | 'recuperar'>('entrar')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [selectedPlayerId, setSelectedPlayerId] = useState('')

  const roster = useMemo(
    () =>
      [...players].sort((a, b) =>
        displayName(a).localeCompare(displayName(b), 'pt-BR', { sensitivity: 'base' }),
      ),
    [players],
  )
  const linkedPlayer = useMemo(
    () => players.find((player) => player.id === linkedPlayerId) ?? null,
    [players, linkedPlayerId],
  )
  const myTotals = useMemo(() => {
    if (!linkedPlayer) return null
    return aggregatePlayers(players, matches)[linkedPlayer.id] ?? null
  }, [players, matches, linkedPlayer])
  const myRanking = useMemo(() => {
    if (!linkedPlayer) return null
    const ranking = buildSeasonRanking(matches)
    const index = ranking.findIndex((row) => row.playerId === linkedPlayer.id)
    return index >= 0 ? { position: index + 1, row: ranking[index], total: ranking.length } : null
  }, [matches, linkedPlayer])
  const leader = useMemo(() => buildSeasonRanking(matches)[0] ?? null, [matches])

  if (!hydrated) return <PageLoading />

  async function handleAuth(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    setNotice('')
    if (mode === 'recuperar') {
      const problem = await resetAdminPassword(email)
      if (problem) setError(problem)
      else setNotice('Se esse e-mail tiver conta, o link de recuperação foi enviado. Confira a caixa de entrada e o spam.')
      setBusy(false)
      return
    }
    if (mode === 'criar' && password !== confirm) {
      setError('As duas senhas não são iguais. Confira e tente de novo.')
      setBusy(false)
      return
    }
    const problem = mode === 'criar' ? await signUpUser(email, password) : await signInAdmin(email, password)
    if (problem) {
      if (problem.startsWith('Conta criada')) setNotice(problem)
      else setError(problem)
    } else {
      setNotice(mode === 'criar' ? 'Conta criada! Agora vincule o seu nome do elenco aqui embaixo.' : '')
    }
    setBusy(false)
  }

  async function run(action: () => Promise<string | null>, success: string) {
    setBusy(true)
    setError('')
    setNotice('')
    const problem = await action()
    if (problem) setError(problem)
    else setNotice(success)
    setBusy(false)
  }

  const passwordField = (
    id: string,
    label: string,
    value: string,
    onChange: (value: string) => void,
    autoComplete: string,
    placeholder: string,
  ) => (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-[11.5px] font-bold uppercase tracking-[0.14em] text-subtle">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type={showPassword ? 'text' : 'password'}
          value={value}
          onChange={(event) => {
            onChange(event.target.value)
            if (error) setError('')
          }}
          autoComplete={autoComplete}
          placeholder={placeholder}
          className={cn(FIELD_CLASS, 'pr-12')}
        />
        <button
          type="button"
          onClick={() => setShowPassword((value) => !value)}
          aria-label={showPassword ? 'Esconder senha' : 'Mostrar senha'}
          className="absolute right-1.5 top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-full text-subtle transition hover:bg-sky hover:text-brand"
        >
          {showPassword ? <EyeOff className="size-5" aria-hidden="true" /> : <Eye className="size-5" aria-hidden="true" />}
        </button>
      </div>
    </div>
  )

  const roleLabel = isAdmin
    ? 'Admin aprovado'
    : serverAdminStatus === 'pending'
      ? 'Pedido de admin aguardando aprovação'
      : serverAdminStatus === 'rejected'
        ? 'Conta normal (pedido de admin recusado)'
        : 'Conta normal'

  return (
    <main className="min-h-dvh pb-16">
      <div className="mx-auto w-full max-w-[720px] px-5">
        <PageHeader
          title="Login"
          subtitle="Sua conta para ver as estatísticas"
          backHref="/"
          backLabel="Voltar ao início"
        />

        <section className="gradient-hero relative overflow-hidden rounded-[28px] p-6 text-white shadow-soft">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-16 -top-24 size-60 rounded-full border border-white/10"
          />
          <div className="relative flex items-start gap-4">
            <span className="grid size-13 shrink-0 place-items-center rounded-full bg-white/12 ring-1 ring-white/25">
              {adminEmail ? <UserRound className="size-6" aria-hidden="true" /> : <Lock className="size-6" aria-hidden="true" />}
            </span>
            <div className="min-w-0">
              <h2 className="text-[20px] font-extrabold leading-tight">
                {adminEmail ? 'Você está conectado' : 'Entre para ver suas stats'}
              </h2>
              <p className="mt-1.5 text-[13.5px] leading-relaxed text-[#C7DBFA]">
                {adminEmail
                  ? `${adminEmail} · ${roleLabel}.`
                  : 'Conta normal, sem poder de admin: você vê elenco, histórico, recordes e ranking, vincula o seu nome do elenco e confirma a sua presença. As estatísticas continuam públicas para quem não tem conta.'}
              </p>
            </div>
          </div>
        </section>

        {!serverMode ? (
          <div className="mt-4 rounded-[28px] bg-card p-5 shadow-card sm:p-6">
            <p className="text-[14.5px] font-extrabold text-navy">Login normal só com o servidor ligado</p>
            <p className="mt-1.5 text-[13px] leading-relaxed text-subtle">
              Este site está em modo local, sem servidor: não há contas de usuário neste aparelho. As
              estatísticas continuam visíveis para todo mundo na tela inicial, no histórico e no ranking.
              Quando o organizador ligar o servidor, o login normal aparece aqui.
            </p>
            <Link
              href="/historico?aba=ranking"
              className="gradient-primary mt-4 flex h-13 w-full items-center justify-center gap-2 rounded-2xl text-[14.5px] font-bold text-white shadow-soft transition hover:brightness-110 active:scale-[0.99]"
            >
              <Medal className="size-5" aria-hidden="true" />
              Ver o ranking da temporada
            </Link>
          </div>
        ) : !adminEmail ? (
          <form onSubmit={handleAuth} className="mt-4 rounded-[28px] bg-card p-5 shadow-card sm:p-6" noValidate>
            <div className="space-y-4">
              <div>
                <label htmlFor="login-email" className="mb-1.5 block text-[11.5px] font-bold uppercase tracking-[0.14em] text-subtle">
                  E-mail
                </label>
                <input
                  id="login-email"
                  type="email"
                  value={email}
                  onChange={(event) => {
                    setEmail(event.target.value)
                    if (error) setError('')
                  }}
                  autoComplete="email"
                  placeholder="voce@email.com"
                  className={FIELD_CLASS}
                />
              </div>
              {mode !== 'recuperar'
                ? passwordField(
                    'login-password',
                    'Senha',
                    password,
                    setPassword,
                    mode === 'criar' ? 'new-password' : 'current-password',
                    mode === 'criar' ? 'Mínimo de 6 caracteres' : 'Digite a senha',
                  )
                : null}
              {mode === 'criar'
                ? passwordField('login-confirm', 'Repita a senha', confirm, setConfirm, 'new-password', 'A mesma senha de novo')
                : null}
            </div>
            {error ? (
              <p role="alert" className="mt-3 text-[13px] font-semibold text-destructive">{error}</p>
            ) : null}
            {notice ? (
              <p role="status" className="mt-3 text-[13px] font-semibold text-brand">{notice}</p>
            ) : null}
            <button
              type="submit"
              disabled={busy || !email || (mode !== 'recuperar' && !password)}
              className="gradient-primary mt-5 h-14 w-full rounded-2xl text-[15.5px] font-bold text-white shadow-soft transition hover:brightness-110 active:scale-[0.99] disabled:pointer-events-none disabled:opacity-40"
            >
              {busy
                ? 'Aguarde…'
                : mode === 'criar'
                  ? 'Criar minha conta'
                  : mode === 'recuperar'
                    ? 'Enviar link de recuperação'
                    : 'Entrar'}
            </button>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-[13px] font-bold text-brand">
              {mode !== 'entrar' ? (
                <button type="button" onClick={() => { setMode('entrar'); setError(''); setNotice('') }} className="py-1">
                  Já tenho conta, entrar
                </button>
              ) : null}
              {mode !== 'criar' ? (
                <button type="button" onClick={() => { setMode('criar'); setError(''); setNotice('') }} className="py-1">
                  Criar conta normal
                </button>
              ) : null}
              {mode !== 'recuperar' ? (
                <button type="button" onClick={() => { setMode('recuperar'); setError(''); setNotice('') }} className="py-1">
                  Esqueci a senha
                </button>
              ) : null}
            </div>
            <p className="mt-4 text-[12.5px] leading-relaxed text-subtle">
              Conta normal não vira admin sozinha e não cadastra ninguém. Quer ajudar a organizar? Peça para
              ser admin na aba{' '}
              <Link href="/admin" className="font-bold text-brand underline-offset-4 hover:underline">
                Admin
              </Link>
              , com aprovação do organizador.
            </p>
          </form>
        ) : (
          <div className="mt-4 space-y-4">
            <section aria-label="Minhas estatísticas" className="rounded-[28px] bg-card p-5 shadow-card sm:p-6">
              <h3 className="flex items-center gap-2 text-[16px] font-extrabold text-navy">
                <Trophy className="size-5 text-brand" aria-hidden="true" />
                Minhas stats
              </h3>

              {!profilesAvailable ? (
                <p className="mt-2 text-[13px] leading-relaxed text-subtle">
                  O vínculo com o jogador ainda não está liberado no servidor. Você já vê as estatísticas
                  gerais no histórico e no ranking; quando o organizador rodar a migração de login, dá para
                  vincular o seu nome aqui.
                </p>
              ) : linkedPlayer && myTotals ? (
                <>
                  <div className="mt-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-[18px] font-extrabold leading-tight text-navy">
                        {displayName(linkedPlayer)}
                      </p>
                      <p className="mt-0.5 text-[12.5px] font-semibold text-subtle">
                        {linkedPlayer.posicao ? `${linkedPlayer.posicao} · ` : ''}
                        {myRanking
                          ? `${myRanking.position}º de ${myRanking.total} no ranking da temporada`
                          : 'Ainda sem jogos no ranking'}
                      </p>
                    </div>
                    <StarRating value={playerNivel(linkedPlayer)} label={displayName(linkedPlayer)} />
                  </div>

                  <dl className="mt-4 grid grid-cols-3 gap-2.5 text-center sm:grid-cols-5">
                    {[
                      ['Jogos', myTotals.partidas],
                      ['Gols', myTotals.gols],
                      ['Assist.', myTotals.assistencias],
                      ['Vitórias', myTotals.vitorias],
                      [
                        'Pontos',
                        myTotals.gols * SEASON_POINTS.gol +
                          myTotals.assistencias * SEASON_POINTS.assistencia +
                          myTotals.vitorias * SEASON_POINTS.vitoria,
                      ],
                    ].map(([label, value]) => (
                      <div key={label} className="rounded-2xl bg-sky/60 px-2 py-3">
                        <dd className="text-[20px] font-extrabold tabular-nums leading-none text-navy">{value}</dd>
                        <dt className="mt-1 text-[10.5px] font-bold uppercase tracking-[0.12em] text-subtle">{label}</dt>
                      </div>
                    ))}
                  </dl>
                  <p className="mt-2 text-[11.5px] font-medium text-subtle">
                    Pontos da temporada: gol vale {SEASON_POINTS.gol}, assistência vale {SEASON_POINTS.assistencia},
                    vitória vale {SEASON_POINTS.vitoria}.
                  </p>

                  <div className="mt-4 flex flex-col gap-2.5 sm:flex-row">
                    <button
                      type="button"
                      disabled={attendance[linkedPlayer.id] === 'absent'}
                      onClick={() => toggleConfirmed(linkedPlayer.id)}
                      className="gradient-primary flex min-h-13 flex-1 items-center justify-center gap-2 rounded-2xl text-[14.5px] font-bold text-white shadow-soft transition hover:brightness-110 active:scale-[0.99] disabled:pointer-events-none disabled:opacity-40"
                    >
                      <CalendarCheck2 className="size-5" aria-hidden="true" />
                      {attendance[linkedPlayer.id] === 'absent'
                        ? 'Você está marcado como ausente'
                        : attendance[linkedPlayer.id] === 'confirmed'
                          ? 'Presença confirmada — tocar para desconfirmar'
                          : 'Confirmar minha presença'}
                    </button>
                    <Link
                      href="/historico?aba=ranking"
                      className="flex min-h-13 flex-1 items-center justify-center gap-2 rounded-2xl bg-card text-[14.5px] font-bold text-navy shadow-card ring-1 ring-border transition hover:bg-sky active:scale-[0.99]"
                    >
                      <Medal className="size-5 text-brand" aria-hidden="true" />
                      Ranking completo
                    </Link>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => run(unlinkPlayer, 'Vínculo desfeito. Você pode vincular outro nome quando quiser.')}
                    className="mt-3 flex min-h-11 items-center gap-1.5 px-2 text-[12.5px] font-bold text-subtle transition hover:text-destructive active:scale-95 disabled:pointer-events-none disabled:opacity-40"
                  >
                    <Unlink className="size-4" aria-hidden="true" />
                    Não sou eu: desfazer vínculo
                  </button>
                </>
              ) : (
                <>
                  <p className="mt-2 text-[13px] leading-relaxed text-subtle">
                    Vincule a sua conta ao seu nome no elenco para ver suas stats e confirmar a própria
                    presença. É só escolher o nome: cada jogador só pode estar vinculado a uma conta.
                  </p>
                  {roster.length === 0 ? (
                    <p className="mt-3 rounded-2xl bg-sky/60 px-4 py-3 text-[13px] font-semibold text-navy">
                      O elenco ainda está vazio. Quando o admin cadastrar a galera, você vincula o seu nome aqui.
                    </p>
                  ) : (
                    <div className="mt-3 flex flex-col gap-2.5 sm:flex-row">
                      <label className="sr-only" htmlFor="link-player">Seu nome no elenco</label>
                      <select
                        id="link-player"
                        value={selectedPlayerId}
                        onChange={(event) => setSelectedPlayerId(event.target.value)}
                        className={cn(FIELD_CLASS, 'min-h-13 flex-1')}
                      >
                        <option value="">Escolha o seu nome no elenco</option>
                        {roster.map((player) => (
                          <option key={player.id} value={player.id}>
                            {displayName(player)}
                            {player.posicao ? ` · ${player.posicao}` : ''}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={busy || !selectedPlayerId}
                        onClick={() =>
                          run(
                            () => linkPlayer(selectedPlayerId),
                            'Vinculado! Suas stats aparecem aqui e você confirma a própria presença.',
                          )
                        }
                        className="gradient-primary flex min-h-13 items-center justify-center gap-2 rounded-2xl px-5 text-[14.5px] font-bold text-white shadow-soft transition hover:brightness-110 active:scale-[0.99] disabled:pointer-events-none disabled:opacity-40"
                      >
                        <Link2 className="size-5" aria-hidden="true" />
                        Vincular
                      </button>
                    </div>
                  )}
                </>
              )}

              {notice ? (
                <p role="status" className="mt-3 text-[13px] font-semibold text-brand">{notice}</p>
              ) : null}
              {error ? (
                <p role="alert" className="mt-3 text-[13px] font-semibold text-destructive">{error}</p>
              ) : null}
            </section>

            <section aria-label="Estatísticas gerais" className="rounded-[28px] bg-card p-5 shadow-card sm:p-6">
              <h3 className="text-[15px] font-extrabold text-navy">Estatísticas da pelada</h3>
              <p className="mt-1 text-[13px] leading-relaxed text-subtle">
                {leader
                  ? `Líder da temporada: ${leader.name}, com ${plural(leader.pontos, 'ponto', 'pontos')}. `
                  : 'Ainda não há partidas encerradas para o ranking. '}
                Elenco, histórico, recordes e ranking ficam abertos para todo mundo, com ou sem login.
              </p>
              <div className="mt-3 flex flex-col gap-2.5 sm:flex-row">
                <Link
                  href="/historico?aba=ranking"
                  className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-sky text-[13.5px] font-bold text-brand transition hover:brightness-105 active:scale-[0.99]"
                >
                  <Medal className="size-4" aria-hidden="true" />
                  Ranking da temporada
                </Link>
                <Link
                  href="/presenca"
                  className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-sky text-[13.5px] font-bold text-brand transition hover:brightness-105 active:scale-[0.99]"
                >
                  <CalendarCheck2 className="size-4" aria-hidden="true" />
                  Lista de presença
                </Link>
                <Link
                  href="/admin"
                  className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-sky text-[13.5px] font-bold text-brand transition hover:brightness-105 active:scale-[0.99]"
                >
                  <ShieldCheck className="size-4" aria-hidden="true" />
                  {isAdmin ? 'Área do admin' : 'Pedir para ser admin'}
                </Link>
              </div>
              <button
                type="button"
                onClick={logoutAdmin}
                className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-2xl text-[14px] font-bold text-subtle transition hover:bg-destructive/10 hover:text-destructive active:scale-[0.99]"
              >
                <LogOut className="size-[18px]" aria-hidden="true" />
                Sair da conta neste aparelho
              </button>
            </section>
          </div>
        )}

        <p className="mt-4 px-1 text-[12.5px] leading-relaxed text-subtle">
          Papéis na pelada: visitante vê tudo e confirma presença pelo link; conta normal logada vê as
          estatísticas e confirma a própria presença; quem pediu admin aguarda aprovação; admin aprovado
          cadastra jogadores, troca estrelas, marca ausência e aprova pedidos.
        </p>
      </div>
    </main>
  )
}
