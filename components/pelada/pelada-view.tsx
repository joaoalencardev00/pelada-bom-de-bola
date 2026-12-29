'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Copy, MessageCircle, Play, Share2, Trash2, Trophy } from 'lucide-react'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { EmptyState } from '@/components/ui/empty-state'
import { PageHeader } from '@/components/ui/page-header'
import { PageLoading } from '@/components/ui/page-loading'
import { StarAdjustment } from '@/components/stars/star-adjustment'
import { SectionLabel } from '@/components/ui/section-label'
import { formatShortDate, plural } from '@/lib/format'
import { buildPeladaShareText, formatGoalDiff, getPeladaStatus } from '@/lib/pelada'
import { eventScore } from '@/lib/stats'
import { useStats } from '@/lib/store'
import { PeladaGames } from './pelada-games'
import { StandingsTable } from './standings-table'

export function PeladaView({ peladaId }: { peladaId: string }) {
  const router = useRouter()
  const { hydrated, peladas, matches, ongoing, startPeladaGame, finishPelada, deletePelada } = useStats()
  const [confirmStart, setConfirmStart] = useState(false)
  const [confirmEnd, setConfirmEnd] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [shared, setShared] = useState<'idle' | 'copied' | 'error'>('idle')
  const timeoutRef = useRef<number | null>(null)

  const pelada = useMemo(() => peladas.find((item) => item.id === peladaId), [peladas, peladaId])
  const status = useMemo(() => (pelada ? getPeladaStatus(pelada, matches) : null), [pelada, matches])

  useEffect(
    () => () => {
      if (timeoutRef.current) window.clearTimeout(timeoutRef.current)
    },
    [],
  )

  if (!hydrated) return <PageLoading />

  if (!pelada || !status) {
    return (
      <main className="min-h-dvh">
        <div className="mx-auto w-full max-w-[720px] px-5">
          <PageHeader title="Pelada" backHref="/peladas" backLabel="Voltar às peladas" />
          <div className="mt-4 rounded-[28px] bg-card shadow-card">
            <EmptyState
              icon={<Trophy className="size-6" strokeWidth={1.9} />}
              title="Pelada não encontrada"
              description="Ela pode ter sido excluída ou o endereço está errado."
            >
              <Link
                href="/peladas"
                className="gradient-primary flex h-13 items-center justify-center rounded-2xl text-[15px] font-bold text-white shadow-card"
              >
                Ver peladas
              </Link>
            </EmptyState>
          </div>
        </div>
      </main>
    )
  }

  const teamName = (teamId: string) => pelada.teams.find((team) => team.id === teamId)?.name ?? 'Time'
  const live = ongoing?.pelada?.peladaId === pelada.id ? ongoing.pelada : null
  const liveScore = live && ongoing ? eventScore(ongoing.events) : null
  const leader = status.playedGames > 0 ? status.standings[0] : null
  const champion = status.champion
  const nextGame = status.nextGame

  function launchGame() {
    if (!pelada) return
    setConfirmStart(false)
    if (startPeladaGame(pelada.id)) router.push('/nova')
  }

  function requestStart() {
    if (!pelada) return
    if (ongoing) {
      if (live) {
        router.push('/nova')
        return
      }
      setConfirmStart(true)
      return
    }
    launchGame()
  }

  function markShared(next: 'copied' | 'error') {
    setShared(next)
    if (timeoutRef.current) window.clearTimeout(timeoutRef.current)
    timeoutRef.current = window.setTimeout(() => setShared('idle'), 3000)
  }

  const shareText = buildPeladaShareText(pelada, matches)
  const whatsappHref = `https://wa.me/?text=${encodeURIComponent(shareText)}`

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(shareText)
      markShared('copied')
    } catch {
      markShared('error')
    }
  }

  async function handleShare() {
    if (!pelada) return
    const text = shareText
    try {
      if (typeof navigator.share === 'function') {
        await navigator.share({ title: pelada.name, text })
        return
      }
      await navigator.clipboard.writeText(text)
      markShared('copied')
    } catch (error) {
      if ((error as Error)?.name === 'AbortError') return
      try {
        await navigator.clipboard.writeText(text)
        markShared('copied')
      } catch {
        markShared('error')
      }
    }
  }

  return (
    <main className="min-h-dvh pb-16">
      <div className="mx-auto w-full max-w-[720px] px-5">
        <PageHeader
          title={pelada.name}
          subtitle={`Quem ganha fica · ${plural(pelada.teams.length, 'time', 'times')} · ${plural(status.playedGames, 'jogo', 'jogos')}`}
          backHref="/peladas"
          backLabel="Voltar às peladas"
        />

        {pelada.goalkeepers && pelada.goalkeepers.length > 0 ? (
          <p className="mb-4 rounded-[20px] bg-card px-4 py-3 text-[13px] leading-snug text-subtle shadow-card">
            <span className="font-extrabold text-navy">Goleiros coringas (de ninguém):</span>{' '}
            {pelada.goalkeepers.map((gk) => gk.name).join(', ')} — revezam para quem está em quadra.
            {pelada.formation
              ? ` Formação: ${pelada.formation.teams} equipes de ${pelada.formation.perTeam}${pelada.formation.reserves ? `, ${pelada.formation.reserves} de reserva` : ''}.`
              : ''}
          </p>
        ) : pelada.formation ? (
          <p className="mb-4 rounded-[20px] bg-card px-4 py-3 text-[13px] leading-snug text-subtle shadow-card">
            Formação: {pelada.formation.teams} equipes de {pelada.formation.perTeam}
            {pelada.formation.reserves ? `, ${pelada.formation.reserves} de reserva` : ''}. Sem goleiro
            coringa nesta pelada.
          </p>
        ) : null}

        {champion ? (
          <section
            aria-label="Campeão da pelada"
            className="gradient-hero animate-rise relative overflow-hidden rounded-[30px] p-6 text-white shadow-soft sm:p-8"
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-20 -top-24 size-64 rounded-full border border-white/10"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-36 -top-44 size-[460px] rounded-full border border-white/10"
            />
            <div className="relative text-center">
              <span className="mx-auto grid size-14 place-items-center rounded-full bg-white/12 text-gold ring-1 ring-white/25">
                <Trophy className="size-7" strokeWidth={1.9} aria-hidden="true" />
              </span>
              <p className="mt-4 text-[11px] font-bold uppercase tracking-[0.24em] text-white/65">
                Campeão da pelada
              </p>
              <h2 className="mx-auto mt-2 max-w-[16ch] text-[32px] font-extrabold leading-[1.05] tracking-[-0.02em] text-balance sm:text-[38px]">
                {champion.name}
              </h2>
              <p className="mt-2.5 text-[13px] font-semibold text-white/75">
                {plural(champion.points, 'ponto', 'pontos')} · {champion.wins}V {champion.draws}E {champion.losses}D ·
                saldo {formatGoalDiff(champion.goalDiff)}
              </p>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                <span className="rounded-full bg-white/10 px-3 py-1.5 text-[11.5px] font-bold text-white/85 ring-1 ring-white/15">
                  {plural(status.playedGames, 'jogo disputado', 'jogos disputados')}
                </span>
                {pelada.finishedAt ? (
                  <span className="rounded-full bg-white/10 px-3 py-1.5 text-[11.5px] font-bold text-white/85 ring-1 ring-white/15">
                    {formatShortDate(pelada.finishedAt)}
                  </span>
                ) : null}
              </div>
            </div>
          </section>
        ) : (
          <section
            aria-label="Situação da pelada"
            className="gradient-hero animate-rise relative overflow-hidden rounded-[30px] p-5 text-white shadow-soft sm:p-6"
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-20 -top-24 size-64 rounded-full border border-white/10"
            />
            <div className="relative">
              <div className="flex items-center justify-between gap-3 text-[10.5px] font-bold uppercase tracking-[0.18em] text-white/65">
                <span className="flex items-center gap-2">
                  <span className="size-2 rounded-full bg-white motion-safe:animate-pulse" aria-hidden="true" />
                  Em andamento
                </span>
                <span>Quem ganha fica</span>
              </div>

              <div className="mt-5 flex items-end justify-between gap-4">
                <div>
                  <p className="text-[10.5px] font-bold uppercase tracking-[0.2em] text-white/60">
                    Jogos disputados
                  </p>
                  <p className="mt-1.5 text-[42px] font-extrabold leading-none tracking-[-0.03em] tabular-nums">
                    {status.playedGames}
                  </p>
                </div>
                {leader ? (
                  <div className="min-w-0 max-w-[52%] text-right">
                    <p className="text-[10.5px] font-bold uppercase tracking-[0.2em] text-white/60">Líder</p>
                    <p className="mt-1 truncate text-[16px] font-extrabold leading-tight">{leader.name}</p>
                    <p className="text-[12px] font-semibold text-white/70">
                      {plural(leader.points, 'ponto', 'pontos')}
                    </p>
                  </div>
                ) : null}
              </div>

              {live && liveScore ? (
                <div className="mt-5 rounded-2xl bg-white/10 p-4 ring-1 ring-white/15">
                  <p className="text-[10.5px] font-bold uppercase tracking-[0.18em] text-white/60">
                    Jogo em andamento · Jogo {live.number}
                  </p>
                  <p className="mt-1.5 flex items-center gap-2 text-[17px] font-extrabold leading-tight">
                    <span className="min-w-0 truncate">{teamName(live.homeId)}</span>
                    <span className="shrink-0 tabular-nums">
                      {liveScore.a} x {liveScore.b}
                    </span>
                    <span className="min-w-0 truncate">{teamName(live.awayId)}</span>
                  </p>
                </div>
              ) : nextGame ? (
                <div className="mt-5 rounded-2xl bg-white/10 p-4 ring-1 ring-white/15">
                  <p className="text-[10.5px] font-bold uppercase tracking-[0.18em] text-white/60">
                    Próximo jogo · Jogo {nextGame.number}
                  </p>
                  <p className="mt-1.5 flex items-center gap-2 text-[17px] font-extrabold leading-tight">
                    <span className="min-w-0 truncate">{teamName(nextGame.homeId)}</span>
                    <span className="shrink-0 text-[13px] font-bold text-white/50">x</span>
                    <span className="min-w-0 truncate">{teamName(nextGame.awayId)}</span>
                  </p>
                  {status.waiting.length > 0 ? (
                    <p className="mt-2 truncate text-[11.5px] font-semibold text-white/65">
                      Na fila: {status.waiting.map(teamName).join(', ')}
                    </p>
                  ) : null}
                </div>
              ) : null}

              <p className="mt-3 text-[12px] font-medium leading-snug text-white/65">
                {live
                  ? 'Quando o jogo acabar, quem ganha fica em campo e recebe o próximo da fila.'
                  : 'Quem ganha fica em campo e recebe o próximo da fila. Em empate, os dois dão lugar a quem espera.'}
              </p>

              {live ? (
                <Link
                  href="/nova"
                  className="mt-4 flex h-13 w-full items-center justify-center gap-2 rounded-2xl bg-white text-[15px] font-extrabold text-navy shadow-card transition hover:bg-sky active:scale-[0.99]"
                >
                  <Play className="size-5 translate-x-px" fill="currentColor" aria-hidden="true" />
                  Continuar jogo ao vivo
                </Link>
              ) : nextGame ? (
                <button
                  type="button"
                  onClick={requestStart}
                  className="mt-4 flex h-13 w-full items-center justify-center gap-2 rounded-2xl bg-white text-[15px] font-extrabold text-navy shadow-card transition hover:bg-sky active:scale-[0.99]"
                >
                  <Play className="size-5 translate-x-px" fill="currentColor" aria-hidden="true" />
                  Iniciar jogo {nextGame.number}
                </button>
              ) : null}
            </div>
          </section>
        )}

        {pelada.finishedAt != null && status.playedGames > 0 ? (
          <StarAdjustment
            sourceId={pelada.id}
            matches={matches.filter((match) => pelada.games.some((game) => game.matchId === match.id))}
            kind="pelada"
            returnHref={`/peladas/${pelada.id}`}
          />
        ) : null}

        <section className="mt-8" aria-label="Classificação">
          <SectionLabel className="mb-3">Classificação</SectionLabel>
          <div className="overflow-hidden rounded-[24px] bg-card shadow-card">
            <StandingsTable rows={status.standings} />
          </div>
          <p className="mt-3 text-center text-[11.5px] leading-snug text-subtle">
            P pontos · J jogos · V vitórias · E empates · D derrotas · SG saldo de gols. Vitória vale 3, empate vale 1.
          </p>
        </section>

        <section className="mt-8" aria-label="Jogos da pelada">
          <SectionLabel className="mb-3">Jogos</SectionLabel>
          <PeladaGames
            pelada={pelada}
            matches={matches}
            nextGame={nextGame}
            liveGameNumber={live?.number ?? null}
            onPlay={requestStart}
            onResume={() => router.push('/nova')}
          />
        </section>

        <button
          type="button"
          onClick={handleShare}
          className="gradient-primary mt-8 flex h-14 w-full items-center justify-center gap-2 rounded-2xl text-[15.5px] font-bold text-white shadow-soft transition hover:brightness-110 active:scale-[0.99]"
        >
          <Share2 className="size-[18px]" aria-hidden="true" />
          {shared === 'copied' ? 'Tabela copiada!' : champion ? 'Compartilhar resultado' : 'Compartilhar tabela'}
        </button>
        <div className="mt-2.5 grid grid-cols-2 gap-2.5">
          <a
            href={whatsappHref}
            target="_blank"
            rel="noreferrer"
            className="flex h-13 items-center justify-center gap-2 rounded-2xl bg-card text-[14px] font-bold text-navy shadow-card ring-1 ring-border transition hover:bg-sky active:scale-[0.99]"
          >
            <MessageCircle className="size-[18px] text-brand" aria-hidden="true" />
            Mandar no WhatsApp
          </a>
          <button
            type="button"
            onClick={handleCopy}
            className="flex h-13 items-center justify-center gap-2 rounded-2xl bg-card text-[14px] font-bold text-navy shadow-card ring-1 ring-border transition hover:bg-sky active:scale-[0.99]"
          >
            <Copy className="size-[18px] text-brand" aria-hidden="true" />
            {shared === 'copied' ? 'Texto copiado!' : 'Copiar texto'}
          </button>
        </div>
        <p aria-live="polite" className="mt-2 text-center text-[12.5px] leading-snug text-subtle">
          {shared === 'error'
            ? 'Não foi possível copiar automaticamente. Use o botão do WhatsApp ou tire um print da tabela acima.'
            : champion
              ? 'Dica: tire um print do card do campeão e mande junto no grupo.'
              : 'Dica: tire um print da tabela e mande junto no grupo.'}
        </p>

        <div className="mt-5 flex flex-col items-center">
          {!status.complete && status.playedGames > 0 ? (
            <button
              type="button"
              onClick={() => setConfirmEnd(true)}
              className="flex h-12 items-center justify-center px-4 text-[13.5px] font-bold text-subtle transition hover:text-brand"
            >
              Encerrar pelada agora
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            className="inline-flex h-12 items-center justify-center gap-1.5 px-4 text-[13px] font-semibold text-subtle transition hover:text-destructive"
          >
            <Trash2 className="size-4" aria-hidden="true" />
            Excluir pelada
          </button>
        </div>
      </div>

      <ConfirmDialog
        open={confirmStart}
        title="Começar este jogo agora?"
        description={
          nextGame ? (
            <>
              <span className="mt-1 block text-[15px] font-extrabold text-navy">
                {teamName(nextGame.homeId)} x {teamName(nextGame.awayId)}
              </span>
              Há uma partida em andamento. Se iniciar este jogo agora, o progresso dela será perdido.
            </>
          ) : undefined
        }
        confirmLabel="Descartar e começar"
        cancelLabel="Voltar"
        destructive
        onClose={() => setConfirmStart(false)}
        onConfirm={launchGame}
      />

      <ConfirmDialog
        open={confirmEnd}
        title="Encerrar a pelada?"
        description="O líder da tabela vira campeão da pelada e não dá para iniciar novos jogos depois. Os jogos já disputados continuam no histórico."
        confirmLabel="Encerrar pelada"
        cancelLabel="Continuar jogando"
        onClose={() => setConfirmEnd(false)}
        onConfirm={() => {
          setConfirmEnd(false)
          finishPelada(pelada.id)
        }}
      />

      <ConfirmDialog
        open={confirmDelete}
        title="Excluir esta pelada?"
        description="A tabela e a fila de times serão apagadas. As partidas já encerradas continuam no histórico e no ranking."
        confirmLabel="Excluir pelada"
        cancelLabel="Manter pelada"
        destructive
        onClose={() => setConfirmDelete(false)}
        onConfirm={() => {
          setConfirmDelete(false)
          deletePelada(pelada.id)
          router.replace('/peladas')
        }}
      />
    </main>
  )
}
