// Karte „Erfassung beim Einsatz“ (WinterDex, Team-Seite unter „Betrieb“, auch im Außendienst unter Mehr → Team): Inhaber und
// Verwalter schalten „Hand / Gerät / Fahrzeug abfragen“ für den ganzen Betrieb an (Standard aus, 03.12.2026). Regeln und Texte:
// erfassung.ts. Gleiche Bauart wie StreumittelKarte.tsx.
// Ohne Server-Update (Spalte org.ausfuehrung_abfragen bzw. RPC set_ausfuehrung_abfragen fehlt): Karte mit Hinweis statt
// Fehler, beim Erfassen wird nicht gefragt. Mitarbeiter sehen die Karte nicht (sie ändern nichts).
import { useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { Check } from 'lucide-react';
import { merkeAusfuehrungAbfragen, useAusfuehrungAbfragen } from './einsatz/useAusfuehrungAbfragen';
import { TEXT_NETZ } from './streumittel';
import { erfassungAntwort, erfassungStand, TEXT_ERFASSUNG_ERKLAERUNG, TEXT_ERFASSUNG_SERVER_UPDATE } from './erfassung';

export function ErfassungKarte({ client, orgId, darf }: { client: SupabaseClient; orgId: string; darf: boolean }) {
  // Stand des Betriebs (nach dem Speichern die Antwort des Servers); null = Spalte fehlt noch
  const anServer = useAusfuehrungAbfragen();
  const [fehlt, setFehlt] = useState(false);
  const [busy, setBusy] = useState(false);
  const [meldung, setMeldung] = useState<{ ok: boolean; text: string } | null>(null);
  if (!darf) return null;
  const ohneServer = anServer === null || fehlt;
  const an = !ohneServer && anServer === true;

  async function umschalten() {
    setBusy(true);
    setMeldung(null);
    try {
      const { data, error } = await client.rpc('set_ausfuehrung_abfragen', { p_org: orgId, p_an: !an });
      const r = erfassungAntwort(data, error);
      if (r.art === 'ok') {
        // gilt sofort auch für Einsatz-Formulare in diesem Browser
        merkeAusfuehrungAbfragen(orgId, r.an);
        setMeldung({ ok: true, text: `Gespeichert. ${erfassungStand(r.an)}` });
      } else if (r.art === 'fehlt') {
        setFehlt(true);
      } else {
        setMeldung({ ok: false, text: r.text });
      }
    } catch {
      setMeldung({ ok: false, text: TEXT_NETZ });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card" style={{ marginBottom: 18 }}>
      <div className="section-head" style={{ margin: 0 }}>
        <h2>Erfassung beim Einsatz</h2>
      </div>
      <p className="muted small">{TEXT_ERFASSUNG_ERKLAERUNG}</p>
      <div className="ez-chips sm-chips" role="group" aria-label="Erfassung beim Einsatz">
        <button
          type="button"
          className={`ez-chip sm-chip${an ? ' on' : ' sm-aus'}`}
          aria-pressed={an}
          disabled={busy || ohneServer}
          title={an ? 'Nicht mehr nach Hand / Gerät / Fahrzeug fragen' : 'Beim Erfassen nach Hand / Gerät / Fahrzeug fragen'}
          onClick={() => void umschalten()}
        >
          {an && <Check className="i" aria-hidden />}
          Hand / Gerät / Fahrzeug abfragen
        </button>
      </div>
      {ohneServer ? (
        <div className="info-box">{TEXT_ERFASSUNG_SERVER_UPDATE}</div>
      ) : (
        !meldung && (
          <p className="muted small" style={{ marginBottom: 0 }}>
            {erfassungStand(an)} Antippen schaltet um.
          </p>
        )
      )}
      {meldung &&
        (meldung.ok ? (
          <p className="small" role="status" style={{ margin: '8px 0 0' }}>
            {meldung.text}
          </p>
        ) : (
          <div className="error-box" role="alert" style={{ marginTop: 8 }}>
            {meldung.text}
          </div>
        ))}
    </div>
  );
}
