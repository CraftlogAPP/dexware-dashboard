// „Heute kein Einsatz nötig“ (Recherche Lücke 13, 11.12.2026): schlichte Karte in der Übersicht unter der Einsatz-Steuerung,
// nur für Inhaber/Verwalter — optional eine Notiz, ein Knopf, sonst nichts. Der Server hält Zeit, Person, Wetterlage der
// Zellen, amtliche Warnungen und Prüfcode fest (keinEinsatz.ts); im Nachweis steht es als graue Zeile ohne Besuch vor Ort.
// Nicht sichtbar, solange ein Einsatz angeordnet ist, und nicht, solange der Server den Teil noch nicht hat.
// Übersicht: für alle aktiven Objekte; Objekt-Seite (objektId): nur für dieses Objekt — derselbe Knopf.
// KeinEinsatzKarte ist rein (Vorschau /vorschau?app=winterdex&seite=kein-einsatz).
import { useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { CircleCheck, ClipboardCheck } from 'lucide-react';
import { useAppAuthOptional } from '../auth/AppAuthContext';
import { useAsync } from '../components/ui';
import { festgehaltenText, festhaltenFehlerText, heuteZeile, keinEinsatzFesthalten, ladeKeinEinsatz, tagesBeginn } from './keinEinsatz';
import type { Rolle } from './morgenDaten';

export interface KeinEinsatzMeldung {
  text: string;
  fehler: boolean;
}

export function KeinEinsatzKarte({
  zeile,
  meldung,
  laeuft,
  onFesthalten,
  einObjekt = false,
}: {
  /** „Heute festgehalten um 05:42 Uhr von dir.“ — null = heute noch nicht */
  zeile: string | null;
  meldung: KeinEinsatzMeldung | null;
  laeuft: boolean;
  /** true = festgehalten (Notiz wird geleert) */
  onFesthalten: (notiz: string) => Promise<boolean>;
  /** Objekt-Seite: nur für dieses Objekt */
  einObjekt?: boolean;
}) {
  const [notiz, setNotiz] = useState('');
  return (
    <section className="card wd-kein" aria-label="Heute kein Einsatz nötig">
      <div className="wd-kein-zeile">
        <div className="wd-kein-text">
          <strong>{einObjekt ? 'Heute an diesem Objekt kein Einsatz nötig?' : 'Lage geprüft, heute kein Einsatz nötig?'}</strong>
          <span className="muted small">
            Hält Zeit, Wetterlage und Warnungen mit Prüfcode fest{einObjekt ? '' : ' — für alle aktiven Objekte'}. Eine Einschätzung, ohne Besuch vor Ort.
          </span>
        </div>
        <input
          className="wd-kein-notiz"
          type="text"
          value={notiz}
          maxLength={300}
          placeholder="Notiz (optional)"
          aria-label="Notiz (optional)"
          onChange={(e) => setNotiz(e.target.value)}
        />
        <button
          className="btn ghost"
          disabled={laeuft}
          onClick={async () => {
            if (await onFesthalten(notiz)) setNotiz('');
          }}
        >
          <ClipboardCheck className="i" aria-hidden />
          Heute kein Einsatz nötig
        </button>
      </div>
      {meldung ? (
        <p className={meldung.fehler ? 'wd-kein-fehler' : 'wd-kein-ok'} role="status">
          {!meldung.fehler && <CircleCheck className="i" aria-hidden />}
          {meldung.text}
        </p>
      ) : (
        zeile && (
          <p className="wd-kein-ok">
            <CircleCheck className="i" aria-hidden />
            {zeile}
          </p>
        )
      )}
    </section>
  );
}

export function KeinEinsatzKnopf({
  client,
  orgId,
  tz,
  rolle,
  angeordnet,
  objektId = null,
}: {
  client: SupabaseClient;
  orgId: string;
  tz: string;
  rolle: Rolle;
  /** ein Einsatz ist angeordnet/angekündigt (oder der Stand lädt noch) → Karte aus */
  angeordnet: boolean;
  /** Objekt-Seite: nur für dieses Objekt (null = Übersicht, alle aktiven Objekte) */
  objektId?: string | null;
}) {
  const chef = rolle === 'owner' || rolle === 'admin';
  const ich = useAppAuthOptional()?.session?.user.id ?? null;
  const heute = useAsync(
    () => (chef ? ladeKeinEinsatz(client, orgId, tagesBeginn(Date.now(), tz), Date.now() + 60_000, false) : Promise.resolve(null)),
    [client, orgId, tz, chef],
  );
  const [laeuft, setLaeuft] = useState(false);
  const [meldung, setMeldung] = useState<KeinEinsatzMeldung | null>(null);
  if (!chef || angeordnet || !heute.data || heute.data.art === 'fehlt') return null;
  const zeile = heute.data.art === 'ok' ? heuteZeile(heute.data.liste, Date.now(), tz, ich, objektId) : null;

  const festhalten = async (notiz: string): Promise<boolean> => {
    setLaeuft(true);
    const r = await keinEinsatzFesthalten(client, orgId, notiz, objektId);
    setLaeuft(false);
    if (!r.ok) {
      setMeldung({ text: festhaltenFehlerText(r.fehler), fehler: true });
      return false;
    }
    setMeldung({ text: festgehaltenText(r.at, r.entry_hash, r.doppelt, tz), fehler: false });
    heute.refresh();
    return true;
  };
  return <KeinEinsatzKarte zeile={zeile} meldung={meldung} laeuft={laeuft} onFesthalten={festhalten} einObjekt={!!objektId} />;
}
