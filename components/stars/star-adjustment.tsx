'use client'

import { useRouter } from 'next/navigation'
import { useMemo, useState } from 'react'
import { ArrowDown, ArrowUp, Check, Lock, Sparkles, Star } from 'lucide-react'
import { Modal } from '@/components/ui/modal'
import { StarRating } from '@/components/ui/star-rating'
import { formatShortDate, plural } from '@/lib/format'
import { suggestStars } from '@/lib/stars'
import { useStats } from '@/lib/store'
import type { Match } from '@/lib/types'
import { cn } from '@/lib/utils'

interface StarAdjustmentProps {
  /** Identifica a origem do ajuste (id da partida ou da pelada), para não aplicar duas vezes sem querer. */
  sourceId: string
  /** Partidas consideradas: 1 numa partida normal, todas as da pelada encerrada. */
  matches: Match[]
  /** "partida" ou "pelada", para os textos. */
  kind: 'partida' | 'pelada'
  /** Para onde voltar depois do login de admin. */
  returnHref: string
}

/**
 * Passo "Ajustar estrelas pela última pelada/partida": sugestões pelo
 * desempenho, editáveis uma a uma, e só valem com confirmação do admin.
 * Dá para pular sem aplicar nada.
 */
export function StarAdjustment({ sourceId, matches, kind, returnHref }: StarAdjustmentProps) {
  const router = useRouter()
  const { players, isAdmin, starAdjustments, applyStarAdjustment } = useStats()
  const [open, setOpen] = useState(false)
  const [appliedNow, setAppliedNow] = useState(false)

  const appliedAt = starAdjustments[sourceId] ?? null
  const suggestions = useMemo(() => suggestStars(matches, players), [matches, players])
  const changing = suggestions.filter((item) => item.suggested !== item.current).length

  if (matches.length === 0 || suggestions.length === 0) return null

  const title = kind === 'pelada' ? 'Estrelas da última pelada' : 'Estrelas da última partida'

  function handleOpen() {
    if (!isAdmin) {
      router.push(`/admin?voltar=${encodeURIComponent(returnHref)}`)
      return
    }
    setAppliedNow(false)
    setOpen(true)
  }

  return (
    <section aria-label={title} className="mt-4 rounded-[28px] bg-card p-5 shadow-card">
      <div className="flex items-start gap-3.5">
        <span className="grid size-12 shrink-0 place-items-center rounded-full bg-sky text-gold">
          <Star className="size-6 fill-gold" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-[16px] font-extrabold leading-tight text-navy">{title}</h2>
          <p className="mt-1 text-[13px] leading-relaxed text-subtle">
            {appliedNow
              ? 'Estrelas atualizadas pelo desempenho. O próximo sorteio já usa os novos valores.'
              : appliedAt
                ? `Ajuste já aplicado em ${formatShortDate(appliedAt)}. Se quiser, dá para rever e ajustar de novo.`
                : changing > 0
                  ? `${plural(changing, 'jogador subiria ou desceria', 'jogadores subiriam ou desceriam')} de estrela pelo desempenho. Você confere, muda o que quiser e só aplica se confirmar.`
                  : 'Pelo desempenho, ninguém mudaria de estrela desta vez. Você pode rever e ajustar na mão se quiser.'}
          </p>
        </div>
      </div>
      <button
        type="button"
        onClick={handleOpen}
        className="gradient-primary mt-4 flex h-13 w-full items-center justify-center gap-2 rounded-2xl text-[15px] font-bold text-white shadow-card transition hover:brightness-110 active:scale-[0.99]"
      >
        {isAdmin ? (
          <Sparkles className="size-[18px]" aria-hidden="true" />
        ) : (
          <Lock className="size-[18px]" aria-hidden="true" />
        )}
        {isAdmin
          ? kind === 'pelada'
            ? 'Ajustar estrelas pela última pelada'
            : 'Ajustar estrelas pela última partida'
          : 'Entrar como admin para ajustar as estrelas'}
      </button>

      {open ? (
        <AdjustmentSheet
          key={sourceId}
          kind={kind}
          alreadyApplied={appliedAt != null}
          onClose={() => setOpen(false)}
          onApply={(changes) => {
            applyStarAdjustment(sourceId, changes)
            setOpen(false)
            setAppliedNow(true)
          }}
          matches={matches}
        />
      ) : null}
    </section>
  )
}

function AdjustmentSheet({
  kind,
  matches,
  alreadyApplied,
  onClose,
  onApply,
}: {
  kind: 'partida' | 'pelada'
  matches: Match[]
  alreadyApplied: boolean
  onClose: () => void
  onApply: (changes: { playerId: string; nivel: number }[]) => void
}) {
  const { players } = useStats()
  const suggestions = useMemo(() => suggestStars(matches, players), [matches, players])
  const [chosen, setChosen] = useState<Record<string, number>>(() =>
    Object.fromEntries(suggestions.map((item) => [item.playerId, item.suggested])),
  )

  const changes = suggestions
    .filter((item) => (chosen[item.playerId] ?? item.current) !== item.current)
    .map((item) => ({ playerId: item.playerId, nivel: chosen[item.playerId] }))

  return (
    <Modal
      open
      onClose={onClose}
      title={kind === 'pelada' ? 'Ajustar estrelas pela última pelada' : 'Ajustar estrelas pela última partida'}
      description="Sugestão pelo desempenho: gol e assistência pesam mais, vitória ajuda, derrota e gol contra pesam contra. Cada um sobe ou desce no máximo 1 estrela. Toque nas estrelas para mudar qualquer sugestão antes de aplicar."
    >
      {alreadyApplied ? (
        <p className="mb-3 rounded-2xl bg-sky/70 px-4 py-3 text-[12.5px] font-semibold leading-relaxed text-navy">
          Este ajuste já foi aplicado uma vez. Aplicar de novo muda as estrelas outra vez a partir dos valores
          atuais.
        </p>
      ) : null}

      <ul className="max-h-[46dvh] space-y-2.5 overflow-y-auto pr-0.5">
        {suggestions.map((item) => {
          const value = chosen[item.playerId] ?? item.current
          const delta = value - item.current
          return (
            <li key={item.playerId} className="rounded-2xl bg-background px-4 py-3 ring-1 ring-border/70">
              <div className="flex items-center justify-between gap-3">
                <p className="min-w-0 truncate text-[15px] font-extrabold text-navy">{item.name}</p>
                <span
                  className={cn(
                    'inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-extrabold tabular-nums',
                    delta > 0
                      ? 'bg-sky text-brand'
                      : delta < 0
                        ? 'bg-destructive/10 text-destructive'
                        : 'bg-muted text-subtle',
                  )}
                >
                  {delta > 0 ? (
                    <ArrowUp className="size-3.5" aria-hidden="true" />
                  ) : delta < 0 ? (
                    <ArrowDown className="size-3.5" aria-hidden="true" />
                  ) : null}
                  {item.current} → {value}
                </span>
              </div>
              <p className="mt-0.5 text-[12.5px] leading-snug text-subtle">{item.reason}</p>
              <div className="mt-1 flex items-center justify-between gap-2">
                <StarRating
                  value={value}
                  label={item.name}
                  onChange={(nivel) => setChosen((prev) => ({ ...prev, [item.playerId]: nivel }))}
                />
                {value !== item.suggested ? (
                  <button
                    type="button"
                    onClick={() => setChosen((prev) => ({ ...prev, [item.playerId]: item.suggested }))}
                    className="shrink-0 rounded-full px-2 py-1 text-[11.5px] font-bold text-brand transition hover:bg-sky"
                  >
                    Voltar à sugestão ({item.suggested})
                  </button>
                ) : (
                  <span className="shrink-0 text-[11.5px] font-semibold text-subtle">
                    {item.suggested === item.current ? 'Manter' : 'Sugerido'}
                  </span>
                )}
              </div>
            </li>
          )
        })}
      </ul>

      <button
        type="button"
        onClick={() => onApply(changes)}
        className="gradient-primary mt-4 flex h-14 w-full items-center justify-center gap-2 rounded-2xl text-[15.5px] font-bold text-white shadow-soft transition hover:brightness-110 active:scale-[0.99]"
      >
        <Check className="size-5" strokeWidth={2.5} aria-hidden="true" />
        {changes.length > 0
          ? `Aplicar ${plural(changes.length, 'mudança', 'mudanças')} de estrela`
          : 'Confirmar e manter como está'}
      </button>
      <button
        type="button"
        onClick={onClose}
        className="mt-2 h-12 w-full rounded-2xl text-[14px] font-bold text-subtle transition hover:bg-sky hover:text-navy active:scale-[0.99]"
      >
        Pular por agora, sem aplicar nada
      </button>
    </Modal>
  )
}
