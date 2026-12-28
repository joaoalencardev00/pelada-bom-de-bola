'use client'

import { useRef, useState, type FormEvent } from 'react'
import { cn } from '@/lib/utils'
import { Modal } from '@/components/ui/modal'
import { StarRating } from '@/components/ui/star-rating'
import { POSICOES, playerNivel, type Player, type PlayerInput, type Posicao } from '@/lib/types'

interface PlayerFormSheetProps {
  open: boolean
  player?: Player | null
  onClose: () => void
  onSubmit: (input: PlayerInput) => void
}

export function PlayerFormSheet({ open, player, onClose, onSubmit }: PlayerFormSheetProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={player ? 'Editar jogador' : 'Novo jogador'}
      description={
        player
          ? 'Atualize os dados de quem já joga com você.'
          : 'Só o nome é obrigatório. O resto ajuda na hora de montar os times.'
      }
    >
      <PlayerForm key={player?.id ?? 'novo'} player={player ?? null} onSubmit={onSubmit} />
    </Modal>
  )
}

export const FIELD_CLASS =
  'h-12 w-full rounded-2xl border border-border bg-background px-4 text-[15px] font-medium text-ink outline-none transition placeholder:text-subtle/60 focus:border-brand focus:bg-card focus:ring-4 focus:ring-brand/10'

function PlayerForm({ player, onSubmit }: { player: Player | null; onSubmit: (input: PlayerInput) => void }) {
  const [nome, setNome] = useState(player?.nome ?? '')
  const [apelido, setApelido] = useState(player?.apelido ?? '')
  const [posicao, setPosicao] = useState<Posicao | ''>(player?.posicao ?? '')
  const [nivel, setNivel] = useState(playerNivel(player ?? {}))
  const [error, setError] = useState('')
  const nomeRef = useRef<HTMLInputElement>(null)

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const cleanNome = nome.trim()
    if (!cleanNome) {
      setError('Informe o nome do jogador.')
      nomeRef.current?.focus()
      return
    }
    onSubmit({
      nome: cleanNome,
      apelido: apelido.trim() || undefined,
      posicao: posicao || undefined,
      nivel,
    })
  }

  return (
    <form onSubmit={handleSubmit} noValidate>
      <div>
        <label htmlFor="player-nome" className="mb-1.5 block text-[11.5px] font-bold uppercase tracking-[0.14em] text-subtle">
          Nome <span className="text-brand">*</span>
        </label>
        <input
          ref={nomeRef}
          id="player-nome"
          value={nome}
          onChange={(event) => {
            setNome(event.target.value)
            if (error) setError('')
          }}
          maxLength={40}
          autoComplete="off"
          placeholder="Ex.: Marcelo Andrade"
          aria-invalid={Boolean(error)}
          aria-describedby={error ? 'player-nome-error' : undefined}
          className={cn(FIELD_CLASS, error && 'border-destructive focus:border-destructive focus:ring-destructive/10')}
        />
        {error ? (
          <p id="player-nome-error" role="alert" className="mt-1.5 text-[12.5px] font-semibold text-destructive">
            {error}
          </p>
        ) : null}
      </div>

      <div className="mt-4">
        <label htmlFor="player-apelido" className="mb-1.5 block text-[11.5px] font-bold uppercase tracking-[0.14em] text-subtle">
          Apelido <span className="font-medium normal-case tracking-normal text-subtle/80">(opcional)</span>
        </label>
        <input
          id="player-apelido"
          value={apelido}
          onChange={(event) => setApelido(event.target.value)}
          maxLength={20}
          autoComplete="off"
          placeholder="Ex.: Pedrinho"
          className={FIELD_CLASS}
        />
      </div>

      <fieldset className="mt-4">
        <legend className="mb-1.5 text-[11.5px] font-bold uppercase tracking-[0.14em] text-subtle">
          Posição preferida <span className="font-medium normal-case tracking-normal text-subtle/80">(opcional)</span>
        </legend>
        <div className="flex flex-wrap gap-2">
          {POSICOES.map((option) => {
            const active = posicao === option
            return (
              <button
                key={option}
                type="button"
                aria-pressed={active}
                onClick={() => setPosicao(active ? '' : option)}
                className={cn(
                  'h-12 rounded-2xl px-4 text-[13.5px] font-bold transition active:scale-[0.97]',
                  active
                    ? 'gradient-primary text-white shadow-card'
                    : 'bg-background text-ink ring-1 ring-border hover:bg-sky',
                )}
              >
                {option}
              </button>
            )
          })}
        </div>
      </fieldset>

      <fieldset className="mt-4">
        <legend className="mb-1.5 text-[11.5px] font-bold uppercase tracking-[0.14em] text-subtle">
          Estrelas <span className="font-medium normal-case tracking-normal text-subtle/80">(1 a 5, para equilibrar o sorteio)</span>
        </legend>
        <StarRating value={nivel} size="lg" label={nome.trim() || 'jogador'} onChange={setNivel} />
        <p className="mt-1.5 text-[12px] leading-snug text-subtle">
          1 estrela é quem está começando, 5 é o craque. O sorteio usa as estrelas para deixar os times
          parecidos, e dá para trocar depois tocando nas estrelas no elenco.
        </p>
      </fieldset>

      <button
        type="submit"
        className="gradient-primary mt-6 h-13 w-full rounded-2xl text-[15px] font-bold text-white shadow-card transition hover:brightness-110 active:scale-[0.99]"
      >
        {player ? 'Salvar alterações' : 'Salvar jogador'}
      </button>
    </form>
  )
}
