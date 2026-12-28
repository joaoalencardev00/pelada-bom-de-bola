import type { Metadata } from 'next'
import { PeladasView } from '@/components/pelada/peladas-view'

export const metadata: Metadata = {
  title: 'Peladas',
  description: 'Crie peladas com vários jogos, fila de times, tabela de pontos e descubra o campeão.',
}

export default function PeladasPage() {
  return <PeladasView />
}
