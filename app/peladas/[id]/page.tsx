import type { Metadata } from 'next'
import { PeladaView } from '@/components/pelada/pelada-view'

export const metadata: Metadata = {
  title: 'Pelada',
  description: 'Tabela de pontos, jogos da fila e campeão da pelada com a regra quem ganha fica.',
}

export default async function PeladaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return <PeladaView peladaId={id} />
}
