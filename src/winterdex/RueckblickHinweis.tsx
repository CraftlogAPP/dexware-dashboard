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
import { $t } from '../i18n/index.ts';
import '../i18n/de/wd.ts';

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
  const teile = [`${zahlText(r.einsaetze)} ${r.einsaetze === 1 ? $t('wd.RueckblickHinweis.einsatz') : $t('wd.RueckblickHinweis.einsaetze', { '#': r.einsaetze })}`];
  if (r.objekte > 0) teile.push(`${zahlText(r.objekte)} ${r.objekte === 1 ? $t('wd.RueckblickHinweis.objekt') : $t('wd.RueckblickHinweis.objekte', { '#': r.objekte })}`);
  if (r.naechte > 0) teile.push($t('wd.RueckblickHinweis.imEinsatz', { zahlText: zahlText(r.naechte), w: r.naechte === 1 ? $t('wd.RueckblickHinweis.nacht') : $t('wd.RueckblickHinweis.naechte', { '#': r.naechte }) }));
  return teile.join(' · ');
}

/** Reine Karte (auch für die Vorschau) */
export function RueckblickHinweisKarte({ r, wir, ziel, weg }: { r: Rueckblick; wir: boolean; ziel: string; weg: () => void }) {
  return (
    <section className="wd-rb-hinweis-karte" aria-label={$t('wd.RueckblickHinweis.monatsrueckblick')}>
      <div className="wd-rb-kicker">
        <Sparkles className="i" aria-hidden />{$t('wd.RueckblickHinweis.monatsrueckblick2')}
        <button type="button" className="wd-rb-zu" onClick={weg} aria-label={$t('wd.RueckblickHinweis.monatsrueckblickAusblenden')} title={$t('wd.RueckblickHinweis.ausblendenBisNaechstenMonat')}>
          <X className="i" aria-hidden />
        </button>
      </div>
      <h2>{rbTitel(r.monat, wir)}{$t('wd.RueckblickHinweis.mitWinterdex')}</h2>
      <p>{kurzZeile(r)}</p>
      <Link className="wd-rb-los" to={ziel}>
        {wir ? $t('wd.RueckblickHinweis.ansehen') : $t('wd.RueckblickHinweis.ansehenHerunterladen')} <ChevronRight className="i" aria-hidden />
      </Link>
    </section>
  );
}

export function RueckblickHinweis({ client, orgId, tz, rolle }: { client: SupabaseClient; orgId: string; tz: string; rolle: string | null | undefined }) {
  const mo = rueckblickFaellig(Date.now(), tz);
  const [weg, setWeg] = useState(() => !!mo && weggeklickt(orgId, mo));
  const state = useAsync(async () => (mo && !weg ? ladeRueckblick(client, orgId, mo, Date.now(), tz).catch(() => null) : null), [client, orgId, mo ? monatSchluessel(mo) : '', weg, tz]);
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
