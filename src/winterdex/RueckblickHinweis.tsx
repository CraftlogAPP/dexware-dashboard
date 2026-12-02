// Karte „Dein November mit WinterDex“ auf der Übersicht (Alex 02.12.2026) — vom 1. bis 7. des Folgemonats, nur wenn im
// Monat etwas dokumentiert wurde, wegklickbar bis zum nächsten Monat (nur in diesem Browser). Lädt nur an diesen Tagen.
// Gleiche Markenfarben wie das Bild. Führt zur Seite „Monatsrückblick“ (Bild + PNG).
import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { SupabaseClient } from '@supabase/supabase-js';
import { ChevronRight, Sparkles, X } from 'lucide-react';
import { useAsync } from '../components/ui';
import { monatSchluessel, rbTitel, rueckblickFaellig, zahlText, type RbMonat, type Rueckblick } from './monatsRueckblick';
import { ladeRueckblick } from './rueckblickDaten';

const WEG = (org: string) => `wd-rueckblick-weg.${org}`;
function weggeklickt(org: string, mo: RbMonat): boolean {
  try {
    return localStorage.getItem(WEG(org)) === monatSchluessel(mo);
  } catch {
    return false;
  }
}

/** „48 Einsätze · 12 Objekte · 7 Nächte im Einsatz“ — nur Zahlen (gleich wie die App-Karte) */
export function kurzZeile(r: Rueckblick): string {
  const teile = [`${zahlText(r.einsaetze)} ${r.einsaetze === 1 ? 'Einsatz' : 'Einsätze'}`];
  if (r.objekte > 0) teile.push(`${zahlText(r.objekte)} ${r.objekte === 1 ? 'Objekt' : 'Objekte'}`);
  if (r.naechte > 0) teile.push(`${zahlText(r.naechte)} ${r.naechte === 1 ? 'Nacht' : 'Nächte'} im Einsatz`);
  return teile.join(' · ');
}

/** Reine Karte (auch für die Vorschau) */
export function RueckblickHinweisKarte({ r, wir, ziel, weg }: { r: Rueckblick; wir: boolean; ziel: string; weg: () => void }) {
  return (
    <section className="wd-rb-hinweis-karte" aria-label="Monatsrückblick">
      <div className="wd-rb-kicker">
        <Sparkles className="i" aria-hidden /> MONATSRÜCKBLICK
        <button type="button" className="wd-rb-zu" onClick={weg} aria-label="Monatsrückblick ausblenden" title="Ausblenden bis nächsten Monat">
          <X className="i" aria-hidden />
        </button>
      </div>
      <h2>{rbTitel(r.monat, wir)} mit WinterDex</h2>
      <p>{kurzZeile(r)}</p>
      <Link className="wd-rb-los" to={ziel}>
        {wir ? 'Ansehen' : 'Ansehen & herunterladen'} <ChevronRight className="i" aria-hidden />
      </Link>
    </section>
  );
}

export function RueckblickHinweis({ client, orgId, tz, rolle }: { client: SupabaseClient; orgId: string; tz: string; rolle: string | null | undefined }) {
  const mo = rueckblickFaellig(Date.now(), tz);
  const [weg, setWeg] = useState(() => !!mo && weggeklickt(orgId, mo));
  const state = useAsync(async () => (mo && !weg ? ladeRueckblick(client, orgId, mo).catch(() => null) : null), [client, orgId, mo ? monatSchluessel(mo) : '', weg]);
  const r = state.data;
  if (!mo || weg || !r || r.einsaetze === 0) return null;
  return (
    <RueckblickHinweisKarte
      r={r}
      wir={rolle !== 'owner' && rolle !== 'admin'}
      ziel={`rueckblick?monat=${monatSchluessel(mo)}`}
      weg={() => {
        setWeg(true);
        try {
          localStorage.setItem(WEG(orgId), monatSchluessel(mo));
        } catch {
          /* nur ein Hinweis */
        }
      }}
    />
  );
}
