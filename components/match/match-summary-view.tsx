'use client'

import Link from 'next/link'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Copy, HandHeart, ListPlus, MessageCircle, Share2, Shield, Target, Trophy } from 'lucide-react'
import { StarAdjustment } from '@/components/stars/star-adjustment'
import { EmptyState } from '@/components/ui/empty-state'
import { PageHeader } from '@/components/ui/page-header'
import { PageLoading } from '@/components/ui/page-loading'
import { formatLongDate, formatShortDate, plural } from '@/lib/format'
import { buildShareText, computeDayHighlights, teamLabel } from '@/lib/stats'
import { useStats } from '@/lib/store'
import { cn } from '@/lib/utils'

export function MatchSummaryView({ matchId }: { matchId: string }) {
  const { hydrated, matches, peladas } = useStats()
  const [copied, setCopied] = useState(false)
  const [copyError, setCopyError] = useState(false)
  const timeoutRef = useRef<number | null>(null)

  const match = useMemo(() => matches.find((item) => item.id === matchId), [matches, matchId])

  useEffect(
    () => () => {
      if (timeoutRef.current) window.clearTimeout(timeoutRef.current)
    },
    [],
  )

  if (!hydrated) return <PageLoading />

  if (!match) {
    return (
      <main className="min-h-dvh">
        <div className="mx-auto w-full max-w-[720px] px-5">
          <PageHeader title="Destaques do dia" backHref="/" backLabel="Voltar ao início" />
          <div className="mt-4 rounded-[28px] bg-card shadow-card">
            <EmptyState
              icon={<Trophy className="size-6" strokeWidth={1.9} />}
              title="Partida não encontrada"
              description="Ela pode ter sido excluída do histórico ou o endereço está errado."
            >
              <Link
                href="/historico"
                className="gradient-primary flex h-13 items-center justify-center rounded-2xl text-[15px] font-bold text-white shadow-card"
              >
                Ver histórico
              </Link>
            </EmptyState>
          </div>
        </div>
      </main>
    )
  }

  const highlights = computeDayHighlights(match.events, match.teams, match.penalties)
  const [teamA, teamB] = match.teams
  const pelada = match.pelada
  const peladaExists = pelada ? peladas.some((item) => item.id === pelada.id) : false

  function markCopied() {
    setCopied(true)
    setCopyError(false)
    if (timeoutRef.current) window.clearTimeout(timeoutRef.current)
    timeoutRef.current = window.setTimeout(() => setCopied(false), 3000)
  }

  const shareText = buildShareText(match)
  const whatsappHref = `https://wa.me/?text=${encodeURIComponent(shareText)}`

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(shareText)
      markCopied()
    } catch {
      setCopyError(true)
    }
  }

  async function handleShare() {
    if (!match) return
    const text = shareText
    try {
      if (typeof navigator.share === 'function') {
        await navigator.share({ title: 'Pelada Bom de Bola!', text })
        return
      }
      await navigator.clipboard.writeText(text)
      markCopied()
    } catch (error) {
      if ((error as Error)?.name === 'AbortError') return
      try {
        await navigator.clipboard.writeText(text)
        markCopied()
      } catch {
        setCopyError(true)
      }
    }
  }

  return (
    <main className="min-h-dvh pb-16">
      <div className="mx-auto w-full max-w-[720px] px-5">
        <PageHeader title="Destaques do dia" backHref="/" backLabel="Voltar ao início" />

        <article className="gradient-hero animate-rise relative overflow-hidden rounded-[30px] p-6 text-white shadow-soft sm:p-8">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-20 -top-24 size-64 rounded-full border border-white/10"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-36 -top-44 size-[460px] rounded-full border border-white/10"
          />

          <div className="relative">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="grid size-9 shrink-0 place-items-center rounded-full border border-white/70">
                  <Shield className="size-4" strokeWidth={1.75} aria-hidden="true" />
                </span>
                <span className="flex flex-col leading-none">
                  <span className="text-[12px] font-extrabold tracking-[0.18em]">PELADA</span>
                  <span className="mt-1 text-[8.5px] font-bold tracking-[0.26em] text-white/65">BOM DE BOLA!</span>
                </span>
              </div>
              <span className="rounded-full bg-white/10 px-3 py-1.5 text-[11px] font-bold tabular-nums text-white/85 ring-1 ring-white/15">
                {formatShortDate(match.endedAt)}
              </span>
            </div>

            <p className="mt-8 text-center text-[11px] font-bold uppercase tracking-[0.24em] text-white/60">
              Placar final
            </p>

            <div className="mt-3 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-end gap-3">
              <div className="min-w-0 text-center">
                <p className="truncate text-[14px] font-bold text-white/85">{teamLabel(teamA)}</p>
                <p className="mt-1 text-[60px] font-extrabold leading-[0.9] tracking-[-0.03em] tabular-nums sm:text-[72px]">
                  {highlights.score.a}
                </p>
              </div>
              <span className="pb-3 text-[22px] font-extrabold text-white/40" aria-hidden="true">
                x
              </span>
              <div className="min-w-0 text-center">
                <p className="truncate text-[14px] font-bold text-white/85">{teamLabel(teamB)}</p>
                <p className="mt-1 text-[60px] font-extrabold leading-[0.9] tracking-[-0.03em] tabular-nums sm:text-[72px]">
                  {highlights.score.b}
                </p>
              </div>
            </div>

            <div className="mt-6 flex justify-center">
              {highlights.winner ? (
                <span className="inline-flex max-w-full items-center gap-2 rounded-full bg-white/12 px-4 py-2 text-[13px] font-bold ring-1 ring-white/20">
                  <Trophy className="size-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">Melhor time: {teamLabel(highlights.winner)}</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-2 rounded-full bg-white/12 px-4 py-2 text-[13px] font-bold ring-1 ring-white/20">
                  Empate no placar
                </span>
              )}
            </div>

            {highlights.penalties ? (
              <p className="mt-3 text-center text-[13px] font-bold text-white/85">
                Pênaltis: {highlights.penalties.a} x {highlights.penalties.b}
                {match.decidedBy === 'penalties' ? ' · decidido nos pênaltis' : ''}
              </p>
            ) : match.decidedBy === 'goals' ? (
              <p className="mt-3 text-center text-[13px] font-bold text-white/85">
                Decidido por 2 gols primeiro
              </p>
            ) : match.decidedBy === 'time' ? (
              <p className="mt-3 text-center text-[13px] font-bold text-white/85">
                Decidido no tempo: quem estava vencendo ficou
              </p>
            ) : null}

            {highlights.topScorer || highlights.topAssist ? (
              <div className="mt-5 grid grid-cols-2 gap-2.5">
                <div className="rounded-2xl bg-white/10 p-3.5 ring-1 ring-white/15">
                  <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-white/60">
                    <Target className="size-3.5" aria-hidden="true" />
                    Artilheiro
                  </p>
                  <p className="mt-1.5 truncate text-[15px] font-extrabold">
                    {highlights.topScorer?.name ?? 'Sem gols'}
                  </p>
                  <p className="text-[12px] text-white/70">
                    {highlights.topScorer
                      ? plural(highlights.topScorer.value, 'gol', 'gols')
                      : 'Ninguém marcou'}
                  </p>
                </div>
                <div className="rounded-2xl bg-white/10 p-3.5 ring-1 ring-white/15">
                  <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-white/60">
                    <HandHeart className="size-3.5" aria-hidden="true" />
                    Garçom
                  </p>
                  <p className="mt-1.5 truncate text-[15px] font-extrabold">
                    {highlights.topAssist?.name ?? 'Sem assistência'}
                  </p>
                  <p className="text-[12px] text-white/70">
                    {highlights.topAssist
                      ? plural(highlights.topAssist.value, 'assistência', 'assistências')
                      : 'Ninguém deu assistência'}
                  </p>
                </div>
              </div>
            ) : null}

            <p className="mt-6 text-center text-[11.5px] font-medium text-white/55">
              {pelada ? (
                <span className="block text-[11px] font-bold uppercase tracking-[0.14em] text-white/65">
                  {pelada.name} · Jogo {pelada.number}
                </span>
              ) : null}
              <span className="mt-1 block">{formatLongDate(match.endedAt)}</span>
            </p>
          </div>
        </article>

        <button
          type="button"
          onClick={handleShare}
          className="gradient-primary mt-4 flex h-14 w-full items-center justify-center gap-2 rounded-2xl text-[15.5px] font-bold text-white shadow-soft transition hover:brightness-110 active:scale-[0.99]"
        >
          <Share2 className="size-[18px]" aria-hidden="true" />
          {copied ? 'Texto copiado!' : 'Compartilhar no grupo'}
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
            {copied ? 'Texto copiado!' : 'Copiar texto'}
          </button>
        </div>
        <p aria-live="polite" className="mt-2 text-center text-[12.5px] leading-snug text-subtle">
          {copyError
            ? 'Não foi possível copiar automaticamente. Use o botão do WhatsApp ou tire um print do card acima.'
            : 'O texto já vai com placar, artilheiro, garçom e melhor time. Dica: tire um print do card acima e mande junto.'}
        </p>

        <StarAdjustment
          sourceId={match.id}
          matches={[match]}
          kind="partida"
          returnHref={`/resumo/${match.id}`}
        />

        {pelada && peladaExists ? (
          <Link
            href={`/peladas/${pelada.id}`}
            className="mt-5 flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-card text-[15px] font-bold text-navy shadow-card ring-1 ring-border transition hover:bg-sky active:scale-[0.99]"
          >
            <Trophy className="size-[18px] text-brand" aria-hidden="true" />
            Voltar à pelada
          </Link>
        ) : null}
        <Link
          href={`/historico/${match.id}`}
          className={cn(
            'flex h-13 w-full items-center justify-center gap-2 rounded-2xl bg-card text-[14.5px] font-bold text-ink shadow-card ring-1 ring-border transition hover:bg-sky active:scale-[0.99]',
            pelada && peladaExists ? 'mt-2.5' : 'mt-5',
          )}
        >
          <ListPlus className="size-[18px]" aria-hidden="true" />
          Ver detalhes da partida
        </Link>
        <Link
          href="/"
          className="mx-auto mt-2 flex h-12 items-center justify-center px-4 text-[13.5px] font-bold text-subtle transition hover:text-brand"
        >
          Voltar ao início
        </Link>
      </div>
    </main>
  )
}
