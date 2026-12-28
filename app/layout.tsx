import { Analytics } from '@vercel/analytics/next'
import type { Metadata, Viewport } from 'next'
import { Manrope } from 'next/font/google'
import { StatsProvider } from '@/lib/store'
import './globals.css'

const manrope = Manrope({
  subsets: ['latin'],
  variable: '--font-manrope',
  display: 'swap',
})

export const metadata: Metadata = {
  title: {
    default: 'Pelada Bom de Bola! — estatísticas da sua pelada',
    template: '%s · Pelada Bom de Bola!',
  },
  description:
    'Monte os times, registre gols e assistências ao vivo e descubra o artilheiro, o garçom e o melhor time de cada partida. No modo pelada, quem ganha fica.',
  applicationName: 'Pelada Bom de Bola!',
  appleWebApp: {
    capable: true,
    title: 'Pelada Bom de Bola!',
    statusBarStyle: 'default',
  },
  icons: {
    icon: [{ url: '/icon.png', type: 'image/png' }],
    apple: [{ url: '/apple-icon.png' }],
  },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#021F5C',
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="pt-BR" className={`${manrope.variable} bg-background`}>
      <body className="min-h-dvh font-sans text-foreground antialiased">
        <StatsProvider>{children}</StatsProvider>
        {process.env.NODE_ENV === 'production' && <Analytics />}
      </body>
    </html>
  )
}
