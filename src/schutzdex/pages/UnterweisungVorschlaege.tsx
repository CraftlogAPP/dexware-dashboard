// „Welche Unterweisungen brauche ich?“ (07.12.2026) — wie SuggestBriefingsScreen der App: KI-Vorschläge für Branche +
// Land, schon angelegte Themen als „Bereits eingefügt“ markiert, „Erstellen“ öffnet die neue Unterweisung mit dem Thema.
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAppAuth } from '../../auth/AppAuthContext';
import { useOrg } from '../../components/OrgContext';
import { fetchBriefings } from '../api';
import type { Land } from '../beurteilung';
import { gemerkteVorschlaege, kiVorschlaege, merkeVorschlaege, normThema, type Vorschlag } from '../vorschlaege';

export function UnterweisungVorschlaege() {
  const { app, client, session } = useAppAuth();
  const { data } = useOrg();
  const org = data?.org;
  const branche = ((org as unknown as { branche?: string | null } | undefined)?.branche ?? '').trim() || 'Allgemein';
  const land = ((org as unknown as { land?: string | null } | undefined)?.land ?? 'DE') as Land;
  const liste = `/app/${app.id}/unterweisungen`;

  const [items, setItems] = useState<Vorschlag[]>([]);
  const [fertig, setFertig] = useState<string[]>([]);
  const [laden, setLaden] = useState(true);
  const [fehler, setFehler] = useState('');
  const lock = useRef(false);

  async function load(neu = false) {
    if (!org || lock.current) return;
    lock.current = true;
    setLaden(true);
    setFehler('');
    try {
      let v = neu ? null : gemerkteVorschlaege(org.id);
      if (!v) {
        v = await kiVorschlaege(session ?? null, { land, branche });
        merkeVorschlaege(org.id, v);
      }
      // Markierung ist nur eine Hilfe — schlägt das Laden fehl, zeigen wir die Vorschläge trotzdem
      const vorhanden = await fetchBriefings(client).catch(() => []);
      setFertig(vorhanden.filter((b) => b.thema).map((b) => normThema(b.thema as string)));
      setItems(v);
    } catch (e) {
      setFehler(e instanceof Error ? e.message : 'Die Vorschläge konnten nicht geladen werden. Bitte erneut versuchen.');
    } finally {
      lock.current = false;
      setLaden(false);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [org?.id]);

  return (
    <>
      <p className="muted small" style={{ marginBottom: 4 }}>
        <Link to={liste}>← Unterweisungen</Link>
      </p>
      <h1>Empfohlene Unterweisungen</h1>
      <p className="muted" style={{ marginTop: -6 }}>
        Typische Pflicht-Unterweisungen für {branche} – klicke auf „Erstellen“, um eine zu generieren.
      </p>

      {laden ? (
        <div className="card muted">KI ermittelt passende Unterweisungen …</div>
      ) : fehler ? (
        <>
          <div className="error-box">{fehler}</div>
          <button className="btn ghost" onClick={() => load()}>
            Erneut versuchen
          </button>
        </>
      ) : (
        <>
          {items.map((it, i) => {
            const erledigt = fertig.includes(normThema(it.thema));
            return (
              <div key={`${it.thema}-${i}`} className="card" style={erledigt ? { opacity: 0.6 } : undefined}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <b style={{ marginRight: 'auto' }}>{it.thema}</b>
                  {erledigt && <span className="badge green">✓ Bereits eingefügt</span>}
                </div>
                <p className="muted" style={{ margin: '6px 0 0' }}>
                  {it.beschreibung}
                </p>
                {!erledigt && (
                  <Link className="btn small" style={{ marginTop: 10 }} to={`${liste}/neu?thema=${encodeURIComponent(it.thema)}`}>
                    Erstellen
                  </Link>
                )}
              </div>
            );
          })}
          <button className="btn ghost" onClick={() => load(true)}>
            ↻ Neu vorschlagen
          </button>
        </>
      )}
      <p className="muted small" style={{ marginTop: 16 }}>
        Fachlicher Vorschlag (länderspezifisch). Die verbindliche Auswahl ergibt sich aus deiner Gefährdungsbeurteilung.
      </p>
    </>
  );
}
