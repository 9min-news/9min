import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import Link from 'next/link'
import { MDXRemote } from 'next-mdx-remote/rsc'
import { getAllDossiers, getDossier, zeitachse } from '@/lib/dossiers'
import { getAllMuster } from '@/lib/muster'
import { getRegister } from '@/lib/register'
import { Header } from '@/components/Header'
import { Footer } from '@/components/Footer'
import { mdxComponents } from '@/components/mdx'
import { formatDate } from '@/lib/utils'

export const dynamicParams = false

export async function generateStaticParams() {
  return getAllDossiers().map(d => ({ slug: d.slug }))
}

export async function generateMetadata(
  { params }: { params: Promise<{ slug: string }> }
): Promise<Metadata> {
  const d = getDossier((await params).slug)
  if (!d) return {}
  const url = `https://9min.ch/dossiers/${d.slug}`
  return {
    title: `${d.title} — Dossier — 9min`,
    description: d.frage,
    alternates: { canonical: url },
    openGraph: { title: `Dossier: ${d.title}`, description: d.frage, url, siteName: '9min', locale: 'de_CH', type: 'article' },
    twitter: { card: 'summary_large_image', title: `Dossier: ${d.title}`, description: d.frage },
  }
}

const small = {
  fontFamily: 'var(--font-body)',
  fontSize: '11px',
  color: 'var(--color-textgrau-hell)',
} as const

const label = {
  fontFamily: 'var(--font-body)',
  fontSize: '11px',
  letterSpacing: '0.18em',
  textTransform: 'uppercase',
  color: 'var(--color-textgrau-hell)',
} as const

/** «Monat Jahr» heading for the timeline. */
function monat(datum: string): string {
  const [y, m] = datum.split('-')
  return new Date(Number(y), Number(m ?? 1) - 1, 1).toLocaleDateString('de-CH', { month: 'long', year: 'numeric' })
}

/** Dates may be YYYY-MM only for older events. */
function tag(datum: string): string {
  return datum.length > 7 ? formatDate(datum) : monat(datum)
}

export default async function DossierPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const d = getDossier(slug)
  if (!d) notFound()

  const faelle = getRegister().filter(r => r.dossier === d.slug)
  const stations = zeitachse(d)
  const months = [...new Set(stations.map(s => s.datum.slice(0, 7)))]
  const muster = getAllMuster()
  const musterCounts = Object.entries(
    d.beitraege.reduce<Record<string, number>>((acc, e) => {
      if (e.muster_id && e.muster_id !== 'keins') acc[e.muster_id] = (acc[e.muster_id] ?? 0) + 1
      return acc
    }, {})
  ).sort((a, b) => b[1] - a[1]).slice(0, 3)

  return (
    <>
      <Header />
      <main style={{ maxWidth: '680px', margin: '0 auto', padding: '40px 20px 100px' }}>

        <p style={{ marginBottom: '40px' }}>
          <Link href="/dossiers" style={{ ...label, fontSize: '12px', letterSpacing: '0.1em', textDecoration: 'none' }}>
            ← Dossiers
          </Link>
        </p>

        <p style={{ ...label, margin: '0 0 12px' }}>
          Dossier · {d.status === 'geschlossen' ? 'abgeschlossen' : 'offen'}
          {d.seit ? ` · verfolgt seit ${formatDate(d.seit)}` : ''}
        </p>
        <h1 style={{
          fontFamily: 'var(--font-display)',
          fontWeight: 500,
          fontSize: 'clamp(26px, 5vw, 36px)',
          color: 'var(--color-tannengruen)',
          margin: '0 0 14px',
          lineHeight: 1.2,
        }}>
          {d.title}
        </h1>
        <p style={{
          fontFamily: 'var(--font-display)',
          fontStyle: 'italic',
          fontSize: '20px',
          color: 'var(--color-textgrau)',
          margin: '0 0 32px',
          lineHeight: 1.45,
          borderLeft: '2px solid var(--color-gold)',
          paddingLeft: '16px',
        }}>
          {d.frage}
        </p>

        <div className="prose-9min" style={{ padding: 0 }}>
          <MDXRemote source={d.content} components={mdxComponents} />
        </div>

        {musterCounts.length > 0 && (
          <p style={{ ...small, fontSize: '13px', lineHeight: 1.7, margin: '24px 0 0' }}>
            Häufigste Muster in diesem Dossier:{' '}
            {musterCounts.map(([id, n], i) => {
              const m = muster.find(x => x.id === id)
              return (
                <span key={id}>
                  {i > 0 && ' · '}
                  <Link href={m ? `/muster/${m.slug}` : '/muster'} style={{ color: 'var(--color-tannengruen)', textUnderlineOffset: '3px' }}>
                    {m?.title ?? id}
                  </Link>{' '}({n})
                </span>
              )
            })}
          </p>
        )}

        {faelle.length > 0 && (
          <section style={{ marginTop: '40px' }}>
            <p style={{ ...label, margin: '0 0 8px' }}>
              <Link href="/rechenschaft" style={{ color: 'inherit', textUnderlineOffset: '3px' }}>Rechenschaft</Link> · {faelle.length} {faelle.length === 1 ? 'Fall' : 'Fälle'}
            </p>
            <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
              {faelle.map(r => (
                <li key={r.id} style={{ borderBottom: '1px solid var(--color-border)', padding: '10px 0', fontFamily: 'var(--font-body)', fontSize: '14px', lineHeight: 1.5, color: 'var(--color-textgrau)' }}>
                  <span style={small}>{r.datum.slice(0, 4)} · {r.wer}</span><br />
                  {r.was} <span style={{ whiteSpace: 'nowrap' }}>· Folge: <strong style={{ fontWeight: 600 }}>{r.folge}</strong></span>
                </li>
              ))}
            </ul>
          </section>
        )}

        <div aria-hidden="true" style={{ width: '40%', height: '1px', background: 'var(--color-gold)', margin: '48px auto' }} />

        <p style={{ ...label, margin: '0 0 8px' }}>
          Zeitachse · {d.beitraege.length} {d.beitraege.length === 1 ? 'Kritik' : 'Kritiken'}
          {d.ereignisse.length > 0 && `, ${d.ereignisse.length} Entscheide`}
        </p>

        {months.map(month => (
          <section key={month} style={{ marginTop: '28px' }}>
            <h2 style={{
              fontFamily: 'var(--font-display)',
              fontWeight: 500,
              fontSize: '15px',
              color: 'var(--color-textgrau)',
              margin: '0 0 8px',
            }}>
              {monat(month)}
            </h2>
            <ol style={{ listStyle: 'none', margin: 0, padding: '0 0 0 18px', borderLeft: '1px solid var(--color-border)' }}>
              {stations.filter(s => s.datum.slice(0, 7) === month).map(s => (
                <li key={s.kind === 'beitrag' ? s.entry.slug : `${s.datum}-${s.ereignis.was}`} style={{ position: 'relative', padding: '10px 0' }}>
                  <span aria-hidden="true" style={{
                    position: 'absolute',
                    left: '-23px',
                    top: '16px',
                    width: '9px',
                    height: '9px',
                    borderRadius: s.kind === 'ereignis' ? 0 : '50%',
                    transform: s.kind === 'ereignis' ? 'rotate(45deg)' : undefined,
                    background: s.kind === 'ereignis' ? 'var(--color-gold)' : 'var(--color-bg-paper)',
                    border: `1px solid ${s.kind === 'ereignis' ? 'var(--color-gold)' : 'var(--color-tannengruen)'}`,
                  }} />
                  {s.kind === 'beitrag' ? (
                    <Link href={`/${s.entry.slug}`} style={{ display: 'block', textDecoration: 'none' }}>
                      <span style={{ ...small, display: 'block', marginBottom: '3px' }}>
                        {formatDate(s.entry.date)}
                        {s.entry.kritisiertes_medium && ` · ${s.entry.kritisiertes_medium}`}
                        {s.entry.muster_id && s.entry.muster_id !== 'keins' && ` · ${s.entry.muster_id}`}
                      </span>
                      <span style={{
                        display: 'block',
                        fontFamily: 'var(--font-display)',
                        fontSize: '16px',
                        lineHeight: 1.3,
                        color: 'var(--color-tannengruen)',
                      }}>
                        {s.entry.title}
                      </span>
                    </Link>
                  ) : (
                    <div>
                      <span style={{ ...small, display: 'block', marginBottom: '3px', color: 'var(--color-gold)' }}>
                        {tag(s.datum)} · Entscheid
                      </span>
                      <span style={{ fontFamily: 'var(--font-body)', fontSize: '15px', lineHeight: 1.45, color: 'var(--color-textgrau)' }}>
                        {s.ereignis.was}
                      </span>
                      {s.ereignis.quelle && (
                        <>
                          {' '}
                          <a href={s.ereignis.quelle} target="_blank" rel="noopener noreferrer" style={{ ...small, color: 'var(--color-textgrau)', textUnderlineOffset: '3px' }}>
                            Quelle
                          </a>
                        </>
                      )}
                    </div>
                  )}
                </li>
              ))}
            </ol>
          </section>
        ))}

      </main>
      <Footer />
    </>
  )
}
