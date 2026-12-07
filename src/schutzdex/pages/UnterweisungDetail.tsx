// Gespeicherte Unterweisung ansehen und ändern (07.12.2026) — wie BriefingDetail + EditBriefingScreen der App (vc47):
// Speichern = neue Version, nur wenn die geladene Version noch aktuell ist; bei vorhandenen Nachweisen Rückfrage
// (die Nachweise behalten ihre Version und die Prüfsumme des gezeigten Inhalts). Ändern ist wie in der App nicht Pro-gesperrt.
import { useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAppAuth } from '../../auth/AppAuthContext';
import { LoadGuard, useAsync, useUnsavedGuard } from '../../components/ui';
import { fmtDate } from '../../lib/format';
import { countBriefingCompletions } from '../api';
import { alsEntwurf, bereinigen, inhaltGleich, pruefen, type Entwurf } from '../unterweisungEditor';
import { aktualisiereUnterweisung, ladeUnterweisung } from '../unterweisungNeu';
import { UnterweisungAnsicht } from './UnterweisungAnsicht';
import { UnterweisungEditor } from './UnterweisungEditor';

export function UnterweisungDetail() {
  const { app, client } = useAppAuth();
  const { id = '' } = useParams();
  const liste = `/app/${app.id}/unterweisungen`;
  const state = useAsync(() => ladeUnterweisung(client, id), [client, id]);
  const [wert, setWert] = useState<Entwurf | null>(null);
  const [original, setOriginal] = useState<Entwurf | null>(null);
  const [busy, setBusy] = useState(false);
  const [fehler, setFehler] = useState('');
  const [hinweis, setHinweis] = useState('');
  const lock = useRef(false);
  const geaendert = !!wert && !!original && !inhaltGleich(wert, original);
  useUnsavedGuard(geaendert);

  async function speichern(b: { id: string; version: number }) {
    if (!wert || lock.current) return;
    if (!geaendert) {
      setWert(null);
      return;
    }
    const f = pruefen(wert);
    if (f) {
      setFehler(`Noch nicht vollständig: ${f}`);
      return;
    }
    lock.current = true;
    setFehler('');
    try {
      let n = 0;
      try {
        n = await countBriefingCompletions(client, b.id);
      } catch {
        /* Zählung nur für den Hinweis */
      }
      if (
        n > 0 &&
        !window.confirm(
          `Als Version ${b.version + 1} speichern?\n\nDiese Unterweisung wurde schon ${n === 1 ? 'einmal' : `${n}-mal`} bestätigt. Die bisherigen Nachweise bleiben unverändert und zeigen weiter Version ${b.version}. Künftige Unterweisungen nutzen die neue Fassung.`,
        )
      )
        return;
      setBusy(true);
      const neu = await aktualisiereUnterweisung(client, b.id, b.version, bereinigen(wert));
      setWert(null);
      setOriginal(null);
      setHinweis(`Gespeichert als Version ${neu}.`);
      state.reload();
    } catch (e) {
      setFehler(e instanceof Error ? e.message : String(e));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  return (
    <>
      <p className="muted small" style={{ marginBottom: 4 }}>
        <Link to={liste}>← Unterweisungen</Link>
      </p>
      <LoadGuard state={state}>
        {(gefunden) => {
          if (!gefunden) return <div className="card empty">Diese Unterweisung gibt es nicht (mehr).</div>;
          const b = gefunden;
          return (
            <>
              <h1>{b.titel}</h1>
              <p className="muted" style={{ marginTop: -6 }}>
                Version {b.version} · {b.generiert_von === 'ki' ? 'KI-Entwurf' : 'selbst geschrieben'}
                {b.taetigkeit ? ` · ${b.taetigkeit}` : ''} · erstellt {fmtDate(b.created_at)}
              </p>
              {hinweis && !wert && <div className="info-box">{hinweis}</div>}
              {fehler && <div className="error-box">{fehler}</div>}
              {wert ? (
                <>
                  <p className="muted small">Version {b.version} – beim Speichern entsteht Version {b.version + 1}.</p>
                  <UnterweisungEditor wert={wert} onChange={setWert} />
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 16 }}>
                    <button className="btn" onClick={() => speichern(b)} disabled={busy}>
                      {busy ? 'Speichert …' : 'Speichern'}
                    </button>
                    <button
                      className="btn ghost"
                      disabled={busy}
                      onClick={() => {
                        if (geaendert && !window.confirm('Änderungen verwerfen?')) return;
                        setWert(null);
                        setOriginal(null);
                        setFehler('');
                      }}
                    >
                      Abbrechen
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <UnterweisungAnsicht entwurf={b} mitTitel={false} />
                  <button
                    className="btn ghost"
                    onClick={() => {
                      const e = alsEntwurf(b);
                      setWert(e);
                      setOriginal(e);
                      setHinweis('');
                    }}
                  >
                    Inhalt bearbeiten
                  </button>
                </>
              )}
            </>
          );
        }}
      </LoadGuard>
    </>
  );
}
