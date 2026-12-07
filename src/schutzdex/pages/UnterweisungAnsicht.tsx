// Inhalt einer Unterweisung lesen (Vorschau beim Anlegen und Detailseite): Titel, Abschnitte mit Punkten, Fragen mit
// markierter richtiger Antwort. Daten aus der Datenbank sind jsonb — unvollständige Einträge zeigen leer statt abzustürzen.
import type { Entwurf } from '../unterweisungEditor';

export function UnterweisungAnsicht({ entwurf, mitTitel = true }: { entwurf: Entwurf; mitTitel?: boolean }) {
  const abschnitte = Array.isArray(entwurf.content) ? entwurf.content : [];
  const fragen = Array.isArray(entwurf.questions) ? entwurf.questions : [];
  return (
    <>
      <div className="card">
        {mitTitel && <h2 style={{ marginTop: 0 }}>{entwurf.titel}</h2>}
        {abschnitte.map((s, i) => (
          <section key={i} style={{ marginTop: i === 0 && !mitTitel ? 0 : 16 }}>
            {s?.titel && <h3 style={{ margin: '0 0 6px' }}>{s.titel}</h3>}
            {s?.text && <p style={{ margin: '0 0 6px', whiteSpace: 'pre-wrap' }}>{s.text}</p>}
            {Array.isArray(s?.kernpunkte) && s.kernpunkte.length > 0 && (
              <ul style={{ margin: '0 0 0 18px' }}>
                {s.kernpunkte.map((k, j) => (
                  <li key={j}>{k}</li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>
      {fragen.length > 0 ? (
        <div className="card">
          <h2 style={{ marginTop: 0 }}>
            Verständnis-Check ({fragen.length} {fragen.length === 1 ? 'Frage' : 'Fragen'})
          </h2>
          <ol style={{ margin: '0 0 0 18px' }}>
            {fragen.map((q, i) => (
              <li key={i} style={{ marginBottom: 10 }}>
                {q?.frage}
                <ul style={{ margin: '4px 0 0 18px' }}>
                  {(Array.isArray(q?.optionen) ? q.optionen : []).map((o, j) => (
                    <li key={j} className={j === q.loesung_index ? '' : 'muted'}>
                      {o}
                      {j === q.loesung_index && (
                        <span className="badge green" style={{ marginLeft: 6 }}>
                          richtig
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
        </div>
      ) : (
        <p className="muted small">Ohne Verständnis-Check — die Mitarbeiter bestätigen mit ihrer Unterschrift (z. B. Checkliste).</p>
      )}
    </>
  );
}
