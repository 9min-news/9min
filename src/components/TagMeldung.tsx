import Link from 'next/link'
import type { Meldung } from '@/lib/tag'

const serif = "'GT Sectra', Georgia, serif"

/** One story of «Der Tag»: headline (links to the outlet), 1–2 sentences, grey context line, other outlets. */
export function TagMeldung({ m, kompakt = false }: { m: Meldung; kompakt?: boolean }) {
  return (
    <li style={{ borderBottom: '1px solid #E8E4DC', padding: kompakt ? '14px 0' : '18px 0' }}>
      <a href={m.link} target="_blank" rel="noopener noreferrer" style={{ textDecoration: 'none' }}>
        <span style={{
          display: 'block',
          fontFamily: "'GT Sectra Display', Georgia, serif",
          fontSize: kompakt ? '17px' : '19px',
          lineHeight: 1.3,
          color: '#1A2E1A',
        }}>
          {m.headline}
        </span>
      </a>
      {m.text && (
        <p style={{ fontFamily: serif, fontSize: '15px', lineHeight: 1.6, color: '#4A5C4A', margin: '6px 0 0' }}>
          {m.text}
        </p>
      )}
      {!kompakt && m.kontext && (
        <p style={{ fontFamily: serif, fontSize: '13px', lineHeight: 1.55, color: '#8A9C8A', margin: '6px 0 0' }}>
          {m.kontext}
          {m.kontext_source && (
            <> <a href={m.kontext_source} target="_blank" rel="noopener noreferrer" style={{ color: '#8A9C8A' }}>Quelle</a></>
          )}
        </p>
      )}
      <p style={{ fontFamily: serif, fontSize: '12px', color: '#8A9C8A', margin: '6px 0 0', lineHeight: 1.6 }}>
        <a href={m.link} target="_blank" rel="noopener noreferrer" style={{ color: '#5A6B5A' }}>{m.source}</a>
        {!kompakt && (m.auch ?? []).map(a => (
          <span key={a.link}>
            {' · '}
            <a href={a.link} target="_blank" rel="noopener noreferrer" style={{ color: '#8A9C8A' }}>{a.source}</a>
          </span>
        ))}
        {kompakt && (m.auch?.length ?? 0) > 0 && <> · +{m.auch!.length} weitere</>}
        {m.srf_fehlt && (
          <>
            {' · '}
            <Link href="/ueber#der-tag" style={{ color: '#8A9C8A', fontStyle: 'italic' }}>bei SRF nicht gefunden</Link>
          </>
        )}
      </p>
    </li>
  )
}
