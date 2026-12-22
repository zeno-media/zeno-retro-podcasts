import type { Metadata } from 'next'
import { DM_Mono, DM_Sans, Shrikhand } from 'next/font/google'
import './globals.css'

const display = Shrikhand({ variable: '--font-retro-display', subsets: ['latin'], weight: '400' })
const body = DM_Sans({ variable: '--font-body', subsets: ['latin'] })
const mono = DM_Mono({ variable: '--font-retro-mono', subsets: ['latin'], weight: ['400', '500'] })

export const metadata: Metadata = {
  title: { default: 'Zeno Retro Podcasts', template: '%s · Zeno Retro Podcasts' },
  description: 'Host your podcast, publish episodes, and reach every podcast app. Groovy.',
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable} ${mono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">{children}</body>
    </html>
  )
}
