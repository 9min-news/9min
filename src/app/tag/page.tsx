import type { Metadata } from 'next'
import Link from 'next/link'
import { Header } from '@/components/Header'
import { Footer } from '@/components/Footer'
import { ausgabeIds, getAusgabe, ausgabeDatum } from '@/lib/tag'

export const metadata: Metadata = {
  title: 'Der Tag — 9min',
  description: 'Die wichtigsten Nachrichten aus der Schweiz, jeden Tag: sachlich, mit Links auf die Originale.',
}

export default function TagArchiv() {
  const ausgaben = ausgabeIds().map(getAusgabe).filter(a => a !== null)

  return (
    <>
      <Header />
      <main style={{ maxWidth: '680px', margin: '0 auto', padding: '60px 20px 100px' }}>
        <h1 style={{
          fontFamily: 'var(--font-display)', fontWeight: 500, fontSize: 'clamp(28px, 5vw, 38px)',
          color: 'var(--color-tannengruen)', margin: '0 0 12px', letterSpacing: '-0.01em',
        }}>
          Der Tag
        </h1>
        <p style={{ fontFamily: "'GT Sectra', Georgia, serif", fontSize: '16px', color: '#4A5C4A', margin: '0 0 40px', lineHeight: 1.6 }}>
          Die wichtigsten Nachrichten aus der Schweiz und was international für sie zählt, jeden Tag.
          Ohne Promis und Blaulicht, mit Links auf die Originale.
        </p>
        <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
          {ausgaben.map((a, i) => (
            <li key={a.datum} style={{ borderTop: i === 0 ? '1px solid #E8E4DC' : undefined, borderBottom: '1px solid #E8E4DC' }}>
              <Link href={`/tag/${a.datum}`} style={{ display: 'block', padding: '14px 0', textDecoration: 'none' }}>
                <span style={{ display: 'block', fontFamily: "'GT Sectra Display', Georgia, serif", fontSize: '16px', color: '#1A2E1A' }}>
                  {ausgabeDatum(a.datum)}
                </span>
                <span style={{ display: 'block', fontFamily: "'GT Sectra', Georgia, serif", fontSize: '13px', color: '#5A6B5A', marginTop: '3px', lineHeight: 1.4 }}>
                  {a.rubriken[0]?.meldungen[0]?.headline} · {a.anzahl} Meldungen
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </main>
      <Footer />
    </>
  )
}
