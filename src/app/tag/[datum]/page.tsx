import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Header } from '@/components/Header'
import { Footer } from '@/components/Footer'
import { TagMeldung } from '@/components/TagMeldung'
import { ausgabeIds, getAusgabe, ausgabeDatum } from '@/lib/tag'

export const dynamicParams = false

export function generateStaticParams() {
  return ausgabeIds().map(datum => ({ datum }))
}

export async function generateMetadata({ params }: { params: Promise<{ datum: string }> }): Promise<Metadata> {
  const { datum } = await params
  const a = getAusgabe(datum)
  if (!a) return {}
  const top = a.rubriken[0]?.meldungen.slice(0, 3).map(m => m.headline).join(' · ') ?? ''
  return {
    title: `Der Tag · ${ausgabeDatum(datum)}`,
    description: top,
    alternates: { canonical: `/tag/${datum}` },
  }
}

export default async function TagPage({ params }: { params: Promise<{ datum: string }> }) {
  const { datum } = await params
  const a = getAusgabe(datum)
  if (!a) notFound()
  const ids = ausgabeIds()
  const i = ids.indexOf(datum)
  const neuer = i > 0 ? ids[i - 1] : null
  const aelter = i >= 0 && i < ids.length - 1 ? ids[i + 1] : null

  return (
    <>
      <Header />
      <main style={{ maxWidth: '680px', margin: '0 auto', padding: '60px 20px 100px' }}>
        <p style={{
          fontFamily: "'GT Sectra', Georgia, serif", fontSize: '11px', letterSpacing: '0.2em',
          textTransform: 'uppercase', color: '#D4A847', margin: '0 0 10px',
        }}>
          Der Tag in der Schweiz
        </p>
        <h1 style={{
          fontFamily: 'var(--font-display)', fontWeight: 500, fontSize: 'clamp(28px, 5vw, 38px)',
          color: 'var(--color-tannengruen)', margin: '0 0 8px', letterSpacing: '-0.01em',
        }}>
          {ausgabeDatum(datum)}
        </h1>
        <p style={{ fontFamily: "'GT Sectra', Georgia, serif", fontSize: '14px', color: '#8A9C8A', margin: '0 0 40px', lineHeight: 1.6 }}>
          {a.anzahl} Meldungen der letzten 24 Stunden, ausgewählt nach Gewicht für die Schweiz.
          Jede verlinkt auf das Original. <Link href="/ueber#der-tag" style={{ color: '#5A6B5A' }}>Wie wir auswählen</Link>
        </p>

        {a.rubriken.map(r => (
          <section key={r.key} style={{ marginBottom: '40px' }}>
            <h2 style={{
              fontFamily: "'GT Sectra', Georgia, serif", fontSize: '11px', letterSpacing: '0.2em',
              textTransform: 'uppercase', color: '#4A5C4A', fontWeight: 400, margin: '0 0 4px',
              paddingBottom: '10px', borderBottom: '1px solid #D4D0C8',
            }}>
              {r.title}
            </h2>
            <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
              {r.meldungen.map(m => <TagMeldung key={m.link} m={m} />)}
            </ul>
          </section>
        ))}

        <nav style={{
          display: 'flex', justifyContent: 'space-between', gap: '16px',
          fontFamily: "'GT Sectra', Georgia, serif", fontSize: '14px',
        }}>
          <span>{aelter && <Link href={`/tag/${aelter}`} style={{ color: '#1A2E1A' }}>← {ausgabeDatum(aelter)}</Link>}</span>
          <span>{neuer && <Link href={`/tag/${neuer}`} style={{ color: '#1A2E1A' }}>{ausgabeDatum(neuer)} →</Link>}</span>
        </nav>
      </main>
      <Footer />
    </>
  )
}
