import type { Metadata } from 'next'
import Link from 'next/link'
import { getAllDossiers } from '@/lib/dossiers'
import { Header } from '@/components/Header'
import { Footer } from '@/components/Footer'
import { formatDate } from '@/lib/utils'

export const metadata: Metadata = {
  title: 'Dossiers — 9min',
  description: 'Laufende Geschichten über die Zeit: was SRF berichtete und was danach geschah.',
}

export default function DossiersPage() {
  const dossiers = getAllDossiers().filter(d => d.beitraege.length > 0)

  return (
    <>
      <Header />
      <main style={{ maxWidth: '680px', margin: '0 auto', padding: '60px 20px 100px' }}>
        <h1 style={{
          fontFamily: 'var(--font-display)',
          fontWeight: 500,
          fontSize: 'clamp(28px, 5vw, 38px)',
          color: 'var(--color-tannengruen)',
          margin: '0 0 12px',
          letterSpacing: '-0.01em',
        }}>
          Dossiers
        </h1>
        <p style={{
          fontFamily: 'var(--font-body)',
          fontStyle: 'italic',
          fontSize: '17px',
          color: 'var(--color-textgrau)',
          margin: '0 0 56px',
          lineHeight: 1.6,
        }}>
          Laufende Geschichten über die Zeit. Jedes Dossier stellt eine offene Frage und sammelt die
          Medienkritiken dazu, zusammen mit den Entscheiden, die danach fielen.
        </p>

        <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
          {dossiers.map((d, i) => (
            <li key={d.slug} style={{
              borderTop: i === 0 ? '1px solid var(--color-border)' : undefined,
              borderBottom: '1px solid var(--color-border)',
            }}>
              <Link href={`/dossiers/${d.slug}`} style={{ display: 'block', padding: '24px 0', textDecoration: 'none' }}>
                <span style={{
                  display: 'block',
                  fontFamily: 'var(--font-body)',
                  fontSize: '10px',
                  letterSpacing: '0.14em',
                  textTransform: 'uppercase',
                  color: 'var(--color-textgrau-hell)',
                  marginBottom: '8px',
                }}>
                  {d.beitraege.length} {d.beitraege.length === 1 ? 'Beitrag' : 'Beiträge'} · seit {formatDate(d.seit)}
                  {d.status === 'geschlossen' ? ' · abgeschlossen' : ''}
                </span>
                <span style={{
                  display: 'block',
                  fontFamily: 'var(--font-display)',
                  fontSize: '20px',
                  lineHeight: 1.25,
                  color: 'var(--color-tannengruen)',
                  marginBottom: '6px',
                }}>
                  {d.title}
                </span>
                <span style={{
                  display: 'block',
                  fontFamily: 'var(--font-body)',
                  fontStyle: 'italic',
                  fontSize: '14px',
                  color: 'var(--color-textgrau)',
                  lineHeight: 1.5,
                  marginBottom: '8px',
                }}>
                  {d.frage}
                </span>
                <span style={{ fontFamily: 'var(--font-body)', fontSize: '11px', color: 'var(--color-textgrau-hell)' }}>
                  zuletzt «{d.beitraege[0].title}»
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
