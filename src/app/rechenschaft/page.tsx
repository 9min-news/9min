import type { Metadata } from 'next'
import Link from 'next/link'
import { getRegister, figures, chf } from '@/lib/register'
import { Header } from '@/components/Header'
import { Footer } from '@/components/Footer'

export const metadata: Metadata = {
  title: 'Rechenschaft — 9min',
  description: 'Was geschah danach? Entscheide und Fehler von Behörden und SRG, und welche Folgen sie hatten.',
}

const small = {
  fontFamily: 'var(--font-body)',
  fontSize: '11px',
  color: 'var(--color-textgrau-hell)',
} as const

const FOLGE_COLOR: Record<string, string> = {
  keine: '#B04040',
  'intern geprüft': '#B04040',
  offen: 'var(--color-textgrau-hell)',
}

function datumKurz(d: string): string {
  const [y, m, t] = d.split('-')
  return t ? `${Number(t)}.${Number(m)}.${y}` : m ? `${Number(m)}.${y}` : y
}

export default function RechenschaftPage() {
  const rows = getRegister()
  const f = figures(rows)
  const years = [...new Set(rows.map(r => r.datum.slice(0, 4)))]

  return (
    <>
      <Header />
      <main style={{ maxWidth: '760px', margin: '0 auto', padding: '60px 20px 100px' }}>
        <h1 style={{
          fontFamily: 'var(--font-display)',
          fontWeight: 500,
          fontSize: 'clamp(28px, 5vw, 38px)',
          color: 'var(--color-tannengruen)',
          margin: '0 0 12px',
          letterSpacing: '-0.01em',
        }}>
          Rechenschaft
        </h1>
        <p style={{
          fontFamily: 'var(--font-body)',
          fontStyle: 'italic',
          fontSize: '17px',
          color: 'var(--color-textgrau)',
          margin: '0 0 32px',
          lineHeight: 1.6,
        }}>
          Was geschah danach? Entscheide, Prognosen und Projekte von Behörden und SRG, die sich als
          falsch oder zu teuer erwiesen, und welche Folgen sie für die Verantwortlichen hatten.
          Jeder Eintrag ist belegt.
        </p>

        {f.total > 0 && (
          <p style={{
            fontFamily: 'var(--font-display)',
            fontSize: '19px',
            lineHeight: 1.5,
            color: 'var(--color-tannengruen)',
            borderTop: '1px solid var(--color-gold)',
            borderBottom: '1px solid var(--color-gold)',
            padding: '18px 0',
            margin: '0 0 48px',
          }}>
            {f.total} Fälle seit {f.seit}. Bei {f.ohne} blieb es bei keiner oder einer internen Prüfung,
            {' '}{f.ruecktritt} {f.ruecktritt === 1 ? 'endete' : 'endeten'} mit einem Rücktritt.
            {f.kosten > 0 && <> Belegte Kosten: CHF {chf(f.kosten)}</>}
          </p>
        )}

        {years.map(year => (
          <section key={year} style={{ marginBottom: '40px' }}>
            <h2 style={{
              fontFamily: 'var(--font-body)',
              fontSize: '11px',
              letterSpacing: '0.18em',
              textTransform: 'uppercase',
              color: 'var(--color-gold)',
              margin: '0 0 8px',
            }}>
              {year}
            </h2>
            <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
              {rows.filter(r => r.datum.startsWith(year)).map(r => (
                <li key={r.id} style={{ borderBottom: '1px solid var(--color-border)', padding: '14px 0' }}>
                  <span style={{ ...small, display: 'block', marginBottom: '4px', letterSpacing: '0.06em' }}>
                    {datumKurz(r.datum)} · <strong style={{ fontWeight: 600, color: 'var(--color-textgrau)' }}>{r.wer}</strong> · {r.art}
                    {r.kosten_chf ? ` · CHF ${chf(r.kosten_chf)}` : ''}
                  </span>
                  <span style={{
                    display: 'block',
                    fontFamily: 'var(--font-display)',
                    fontSize: '16px',
                    lineHeight: 1.35,
                    color: 'var(--color-tannengruen)',
                    marginBottom: '6px',
                  }}>
                    {r.was}
                  </span>
                  <span style={{ display: 'block', fontFamily: 'var(--font-body)', fontSize: '13px', lineHeight: 1.5, color: 'var(--color-textgrau)' }}>
                    Folge:{' '}
                    <span style={{ color: FOLGE_COLOR[r.folge] ?? 'var(--color-tannengruen)', fontWeight: 600 }}>{r.folge}</span>
                    {r.folge_detail && <> – {r.folge_detail}</>}
                    {' · '}
                    <a href={r.quelle} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--color-textgrau)', textUnderlineOffset: '3px' }}>Quelle</a>
                    {r.artikel && (
                      <> · <Link href={`/${r.artikel}`} style={{ color: 'var(--color-tannengruen)', textUnderlineOffset: '3px' }}>9min-Kritik</Link></>
                    )}
                    {r.dossier && (
                      <> · <Link href={`/dossiers/${r.dossier}`} style={{ color: 'var(--color-tannengruen)', textUnderlineOffset: '3px' }}>Dossier</Link></>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ))}

        {f.total === 0 && (
          <p style={{ ...small, fontSize: '14px' }}>Das Register wird gerade aufgebaut.</p>
        )}
      </main>
      <Footer />
    </>
  )
}
