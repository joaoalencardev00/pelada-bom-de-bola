import type { Metadata } from 'next'
import { AttendanceView } from '@/components/attendance/attendance-view'

export const metadata: Metadata = {
  title: 'Presença',
  description: 'Marque quem confirmou presença para a próxima pelada e comece com a lista pronta.',
}

export default function PresencaPage() {
  return <AttendanceView />
}
