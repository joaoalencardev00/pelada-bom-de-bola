import type { Metadata } from 'next'
import { RosterView } from '@/components/roster/roster-view'

export const metadata: Metadata = {
  title: 'Elenco',
  description: 'Cadastre, edite e veja as estatísticas de quem joga as suas partidas.',
}

export default function ElencoPage() {
  return <RosterView />
}
