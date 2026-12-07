// Formular „Unterweisung bzw. Checkliste schreiben“ (07.12.2026) — wie BriefingEditor der App (vc47): Titel, Abschnitte
// (Überschrift, Text, Punkte; verschieben/entfernen), freiwilliger Verständnis-Check (Fragen mit 2–5 Antworten, eine
// richtige). Gesteuert von außen (wert/onChange); Aufräumen und Prüfen beim Speichern: ../unterweisungEditor.ts.
import { ArrowDown, ArrowUp, Plus, X } from 'lucide-react';
import { GRENZEN, neueFrage, neuerAbschnitt, type Entwurf } from '../unterweisungEditor';

const klein = { padding: '4px 8px' } as const;

export function UnterweisungEditor({ wert, onChange }: { wert: Entwurf; onChange: (e: Entwurf) => void }) {
  const setAbschnitt = (i: number, teil: Partial<Entwurf['content'][number]>) =>
    onChange({ ...wert, content: wert.content.map((s, k) => (k === i ? { ...s, ...teil } : s)) });
  const setFrage = (i: number, teil: Partial<Entwurf['questions'][number]>) =>
    onChange({ ...wert, questions: wert.questions.map((q, k) => (k === i ? { ...q, ...teil } : q)) });
  const verschiebe = (i: number, d: -1 | 1) => {
    const c = [...wert.content];
    [c[i], c[i + d]] = [c[i + d], c[i]];
    onChange({ ...wert, content: c });
  };

  return (
    <div>
      <label className="field">
        Titel
        <input value={wert.titel} maxLength={GRENZEN.titel} placeholder="z. B. Umgang mit Reinigungsmitteln" onChange={(e) => onChange({ ...wert, titel: e.target.value })} />
      </label>
      <p className="muted small" style={{ marginTop: -4 }}>
        Für eine Checkliste trägst du die Prüfpunkte einfach als Punkte ein und lässt die Fragen weg.
      </p>

      {wert.content.map((s, i) => (
        <div key={i} className="card" style={{ marginBottom: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
            <b style={{ marginRight: 'auto' }}>Abschnitt {i + 1}</b>
            {i > 0 && (
              <button type="button" className="btn ghost small" style={klein} onClick={() => verschiebe(i, -1)} aria-label={`Abschnitt ${i + 1} nach oben`}>
                <ArrowUp className="i" aria-hidden />
              </button>
            )}
            {i < wert.content.length - 1 && (
              <button type="button" className="btn ghost small" style={klein} onClick={() => verschiebe(i, 1)} aria-label={`Abschnitt ${i + 1} nach unten`}>
                <ArrowDown className="i" aria-hidden />
              </button>
            )}
            {wert.content.length > 1 && (
              <button
                type="button"
                className="btn ghost small"
                style={klein}
                onClick={() => onChange({ ...wert, content: wert.content.filter((_, k) => k !== i) })}
                aria-label={`Abschnitt ${i + 1} entfernen`}
              >
                <X className="i" aria-hidden />
              </button>
            )}
          </div>
          <label className="field">
            Überschrift
            <input value={s.titel} maxLength={GRENZEN.abschnittTitel} onChange={(e) => setAbschnitt(i, { titel: e.target.value })} />
          </label>
          <label className="field">
            Text
            <textarea rows={4} value={s.text} maxLength={GRENZEN.text} onChange={(e) => setAbschnitt(i, { text: e.target.value })} />
          </label>
          <div className="muted small" style={{ marginBottom: 4 }}>Punkte</div>
          {(s.kernpunkte ?? []).map((k, j) => (
            <div key={j} style={{ display: 'flex', gap: 6, alignItems: 'center', marginBottom: 6 }}>
              <span aria-hidden>•</span>
              <input
                style={{ flex: 1 }}
                value={k}
                maxLength={GRENZEN.punkt}
                placeholder={j === 0 ? 'z. B. Schutzhandschuhe tragen' : undefined}
                aria-label={`Abschnitt ${i + 1}, Punkt ${j + 1}`}
                onChange={(e) => setAbschnitt(i, { kernpunkte: s.kernpunkte.map((x, m) => (m === j ? e.target.value : x)) })}
              />
              <button
                type="button"
                className="btn ghost small"
                style={klein}
                onClick={() => setAbschnitt(i, { kernpunkte: s.kernpunkte.filter((_, m) => m !== j) })}
                aria-label={`Punkt ${j + 1} entfernen`}
              >
                <X className="i" aria-hidden />
              </button>
            </div>
          ))}
          {(s.kernpunkte?.length ?? 0) < GRENZEN.punkte && (
            <button type="button" className="btn ghost small" onClick={() => setAbschnitt(i, { kernpunkte: [...(s.kernpunkte ?? []), ''] })}>
              <Plus className="i" aria-hidden /> Punkt
            </button>
          )}
        </div>
      ))}
      {wert.content.length < GRENZEN.abschnitte && (
        <button type="button" className="btn ghost small" onClick={() => onChange({ ...wert, content: [...wert.content, neuerAbschnitt()] })}>
          <Plus className="i" aria-hidden /> Abschnitt hinzufügen
        </button>
      )}

      <h2 style={{ marginTop: 24, marginBottom: 4 }}>Verständnis-Check (freiwillig)</h2>
      <p className="muted small" style={{ marginTop: 0 }}>
        Fragen mit mehreren Antworten; klicke den Kreis vor der richtigen Antwort an. Ohne Fragen bestätigen deine Mitarbeiter
        nur mit ihrer Unterschrift.
      </p>
      {wert.questions.map((q, i) => (
        <div key={i} className="card" style={{ marginBottom: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', marginBottom: 6 }}>
            <b style={{ marginRight: 'auto' }}>Frage {i + 1}</b>
            <button
              type="button"
              className="btn ghost small"
              style={klein}
              onClick={() => onChange({ ...wert, questions: wert.questions.filter((_, k) => k !== i) })}
              aria-label={`Frage ${i + 1} entfernen`}
            >
              <X className="i" aria-hidden />
            </button>
          </div>
          <input
            style={{ width: '100%', marginBottom: 8 }}
            value={q.frage}
            maxLength={GRENZEN.frage}
            placeholder="Frage"
            aria-label={`Frage ${i + 1}`}
            onChange={(e) => setFrage(i, { frage: e.target.value })}
          />
          {q.optionen.map((o, j) => (
            <div key={j} style={{ display: 'flex', gap: 6, alignItems: 'center', marginBottom: 6 }}>
              <input
                type="radio"
                name={`richtig-${i}`}
                checked={q.loesung_index === j}
                onChange={() => setFrage(i, { loesung_index: j })}
                aria-label={`Antwort ${j + 1} ist richtig`}
              />
              <input
                style={{ flex: 1 }}
                value={o}
                maxLength={GRENZEN.antwort}
                placeholder={`Antwort ${j + 1}`}
                aria-label={`Frage ${i + 1}, Antwort ${j + 1}`}
                onChange={(e) => setFrage(i, { optionen: q.optionen.map((x, m) => (m === j ? e.target.value : x)) })}
              />
              {q.optionen.length > 2 && (
                <button
                  type="button"
                  className="btn ghost small"
                  style={klein}
                  aria-label={`Antwort ${j + 1} entfernen`}
                  onClick={() =>
                    setFrage(i, {
                      optionen: q.optionen.filter((_, m) => m !== j),
                      // wie die App: markierte Antwort bleibt (Index rückt nach); wird sie selbst entfernt, ist Antwort 1 markiert
                      loesung_index: q.loesung_index === j ? 0 : q.loesung_index > j ? q.loesung_index - 1 : q.loesung_index,
                    })
                  }
                >
                  <X className="i" aria-hidden />
                </button>
              )}
            </div>
          ))}
          {q.optionen.length < GRENZEN.antworten && (
            <button type="button" className="btn ghost small" onClick={() => setFrage(i, { optionen: [...q.optionen, ''] })}>
              <Plus className="i" aria-hidden /> Antwort
            </button>
          )}
        </div>
      ))}
      {wert.questions.length < GRENZEN.fragen && (
        <button type="button" className="btn ghost small" onClick={() => onChange({ ...wert, questions: [...wert.questions, neueFrage()] })}>
          <Plus className="i" aria-hidden /> Frage hinzufügen
        </button>
      )}
    </div>
  );
}
