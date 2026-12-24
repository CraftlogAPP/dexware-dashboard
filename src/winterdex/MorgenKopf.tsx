// Morgen-Übersicht (Alex 02.12.2026): ruhiger Kopf über der WinterDex-Übersicht — Gruß nach Tageszeit, Datum, Temperatur
// und Glätte-Wort (eine Zeile Lage), der Fortschritt des Tages und EIN Knopf. Inhaber/Verwalter sehen, wer unterwegs ist,
// und klappen die offenen Objekte auf; Mitarbeiter springen in den Außendienst. Gleiche Regeln wie der Kopf der App.
// Daten: heute_nacht (geteilt mit der Karte darunter — ein Abruf) und team_stand (wie die App; fehlt er am
// Server, zählen die Einsätze seit Mitternacht; lädt er gerade nicht, steht kein Fortschritt da). MorgenKopfKarte ist rein (Vorschau /vorschau?app=winterdex&seite=morgen).
// Darunter die Einsatz-Steuerung (06.12.2026) — sie nutzt denselben Team-Stand (laufende Anweisungen, Schalter) — und für
// Inhaber/Verwalter „Heute kein Einsatz nötig“ (11.12.2026, nur ohne angeordneten Einsatz).
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { SupabaseClient } from '@supabase/supabase-js';
import { Coffee, Moon, Snowflake, Sun, Thermometer, Users } from 'lucide-react';
import { useAsync, useLiveRefresh } from '../components/ui';
import { useOrgOptional } from '../components/OrgContext';
import { faehigFuer } from './wetterFaehig';
import { ladeHeuteNachtGeteilt, ladungFuerLand } from './heuteNachtDaten';
import { EinsatzSteuerung, type SteuerObjekt } from './EinsatzSteuerung';
import { KeinEinsatzKnopf } from './KeinEinsatzKnopf';
import { standHinweis, useTeamStand, type TeamStandLage } from './useTeamStand';
import {
  KOPF_GRUSS,
  datumText,
  eigeneZeile,
  fortschrittText,
  knopfArt,
  kontrolliertZeile,
  kopfLage,
  nurKontrolliert,
  ruhigZeile,
  tagesBilanz,
  tagesPhase,
  teamZeile,
  type KopfLage,
  type Phase,
  type Rolle,
  type TagesBilanz,
} from './morgenDaten';
import { $t, $tj } from '../i18n/index.ts';
import '../i18n/de/wd.ts';

const SYMBOL: Record<Phase, typeof Sun> = { morgen: Coffee, tag: Sun, abend: Moon, nacht: Moon };

export function MorgenKopfKarte({
  jetzt,
  tz,
  lage,
  bilanz,
  team,
  kontrolliert = null,
  hinweis = null,
  rolle,
  namen,
  links,
}: {
  jetzt: number;
  tz: string;
  lage: KopfLage;
  bilanz: TagesBilanz | null;
  team: string | null;
  /** „davon 2 nur kontrolliert“ (nurKontrolliert/kontrolliertZeile) — null = keine Zeile */
  kontrolliert?: string | null;
  /** „Gerade nicht abrufbar – Stand 05:12.“ → der Fortschritt ist alt: kein Häkchen, kein Grün (standHinweis) */
  hinweis?: string | null;
  rolle: Rolle;
  /** Objekt-Kennung → Name (für die aufgeklappten offenen Objekte) */
  namen: ReadonlyMap<string, string>;
  links: { aussendienst: string; objekt: (id: string) => string };
}) {
  const phase = tagesPhase(jetzt, tz);
  const Icon = SYMBOL[phase];
  const fort = bilanz ? fortschrittText(bilanz, !!hinweis) : null;
  const eigene = bilanz ? eigeneZeile(bilanz, rolle) : null;
  const knopf = knopfArt(bilanz, rolle);
  const anteil = !bilanz?.gesamt ? 0 : bilanz.erledigt >= bilanz.gesamt ? 100 : Math.min(99, Math.round((bilanz.erledigt / bilanz.gesamt) * 100));
  const fertig = !hinweis && !!bilanz && bilanz.gesamt > 0 && bilanz.erledigt >= bilanz.gesamt;
  const ruhig = bilanz ? ruhigZeile(bilanz) : null;
  return (
    <section className="card wd-morgen" aria-label={$t('wd.MorgenKopf.derTagAufEinen')}>
      <div className="wd-morgen-innen">
      <div className="wd-morgen-lage-teil">
        <div className="wd-morgen-gruss">
          <Icon className="i" aria-hidden />
          {KOPF_GRUSS[phase]}
        </div>
        <div className="wd-morgen-zeile">
          <h2 className="wd-morgen-datum">{datumText(jetzt, tz)}</h2>
          {lage.temp && (
            <span className={`wd-morgen-temp${lage.frost ? ' frost' : ''}`}>
              {lage.frost ? <Snowflake className="i" aria-hidden /> : <Thermometer className="i" aria-hidden />}
              {lage.temp}
            </span>
          )}
        </div>
        {lage.wort && (
          <div className={`wd-morgen-lage ${lage.klasse ?? ''}`}>
            <i className="wd-morgen-punkt" aria-hidden />
            {lage.wort}
            {lage.art && <span className="wd-morgen-art"> · {lage.art}</span>}
          </div>
        )}
      </div>
      {!bilanz && hinweis && (
        <div className="wd-morgen-tag-teil">
          <div className="wd-morgen-kontrolliert" role="status">{hinweis}</div>
          {knopf === 'aussendienst' && (
            <Link className="btn wd-morgen-knopf" to={links.aussendienst}>
              {$t('wd.WinterdexArea.aussendienst').trim()}
            </Link>
          )}
        </div>
      )}
      {bilanz && (bilanz.gesamt > 0 || bilanz.ruhig > 0) && (
        <div className={`wd-morgen-tag-teil${hinweis ? ' alt' : ''}`}>
          {hinweis && <div className="wd-morgen-hinweis" role="status">{hinweis}</div>}
          {bilanz.gesamt > 0 && (
          <>
          <div className={`wd-morgen-fort${fertig ? ' fertig' : ''}`}>
            {fertig ? (
              fort
            ) : (
              <>
                <span className="wd-morgen-heute">{$t('wd.MorgenKopf.heute')}</span> {fort}
              </>
            )}
          </div>
          <div className="wd-morgen-balken" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={anteil} aria-label={$t('wd.MorgenKopf.heuteErledigtProzent', { anteil })}>
            <i style={{ width: `${anteil}%` }} />
          </div>
          </>
          )}
          {kontrolliert && <div className="wd-morgen-kontrolliert">{kontrolliert}</div>}
          {eigene && <div className="wd-morgen-eigene">{eigene}</div>}
          {ruhig && <div className="wd-morgen-kontrolliert">{ruhig}</div>}
          {team && (
            <div className="wd-morgen-team">
              <Users className="i" aria-hidden />
              {team}
            </div>
          )}
          {knopf === 'aussendienst' && (
            <Link className="btn wd-morgen-knopf" to={links.aussendienst}>
              {$tj('wd.MorgenKopf.aussendienstOeffnenOffen', { offen: bilanz.offen })}
            </Link>
          )}
          {/* wenige offene Objekte stehen gleich mit Namen da, viele erst auf Wunsch */}
          {knopf === 'offene' && bilanz.offeneIds.length <= 8 && (
            <div className="wd-morgen-offen">
              <span className="wd-morgen-offen-titel">{$t('wd.MorgenKopf.nochOffen')}</span>
              <ul>
                {bilanz.offeneIds.map((id) => (
                  <li key={id}>
                    <Link to={links.objekt(id)}>{namen.get(id) ?? $t('wd.MorgenKopf.objekt')}</Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {knopf === 'offene' && bilanz.offeneIds.length > 8 && (
            <details className="wd-morgen-offen">
              <summary className="btn ghost wd-morgen-knopf">
                {bilanz.offen === 1 ? $t('wd.MorgenKopf.t1OffenesObjektAnzeigen') : $t('wd.MorgenKopf.offeneObjekteAnzeigen', { offen: bilanz.offen, '#': bilanz.offen })}
              </summary>
              <ul>
                {bilanz.offeneIds.slice(0, 30).map((id) => (
                  <li key={id}>
                    <Link to={links.objekt(id)}>{namen.get(id) ?? $t('wd.MorgenKopf.objekt')}</Link>
                  </li>
                ))}
                {bilanz.offeneIds.length > 30 && <li className="muted">{$tj('wd.MorgenKopf.weitere', { w: bilanz.offeneIds.length - 30 })}</li>}
              </ul>
            </details>
          )}
        </div>
      )}
      </div>
    </section>
  );
}

/** Lädt heute_nacht (geteilt mit der Karte) und team_stand und zeigt den Kopf. */
export function MorgenKopf({
  client,
  orgId,
  tz,
  rolle,
  objekte,
  ops,
  links,
  onObjekteNeu,
  children,
  rechts,
}: {
  client: SupabaseClient;
  orgId: string;
  tz: string;
  rolle: Rolle;
  /** aktive Objekte (null = noch nicht geladen) */
  objekte: ReadonlyArray<SteuerObjekt> | null;
  /** Zuständigkeit geändert → Objekte neu laden */
  onObjekteNeu?: () => void;
  /** Hinweise und Karte „Heute Nacht“ (mit demselben Team-Stand): am PC links unter dem Kopf (Einsatz-Steuerung rechts daneben),
   *  am Handy ganz unten */
  children?: (team: TeamStandLage) => ReactNode;
  /** Kennzahlen: am PC rechts unter der Einsatz-Steuerung, am Handy unter dem Wetter */
  rechts?: ReactNode;
  ops: ReadonlyArray<{ property_id: string; started_at: string; canceled: boolean; action?: string | null }> | null | undefined;
  links: { aussendienst: string; objekt: (id: string) => string };
}) {
  // Temperatur und Glätte-Wort aus heute_nacht nur, wo es den Wetter-Guide gibt (wetterFaehig.ts wie die App; außerhalb von
  // DE/AT/CH als Vorhersage, ladungFuerLand) — sonst kein Abruf und keine Lage-Zeile; Gruß, Fortschritt und Einsatz-Steuerung
  // bleiben
  const land = useOrgOptional()?.data?.org.land ?? null;
  const wetter = faehigFuer(land).wetterGuide;
  const hn = useAsync(async () => (wetter ? ladeHeuteNachtGeteilt(client, orgId) : null), [client, orgId, wetter]);
  const team = useTeamStand(client, orgId);
  const stand = team.stand;
  // Wetter alle 10 Minuten (wie die Karte) — nur, solange der Tab sichtbar ist
  useLiveRefresh([hn.refresh], 10 * 60_000);
  const jetzt = Date.now();
  const l = hn.data ? ladungFuerLand(hn.data, land) : hn.data;
  const d = l?.art === 'ok' ? (l.d.karte_live ? l.d : null) : l?.art === 'fehler' ? (l.alt?.d ?? null) : null;
  const abgerufen = l?.art === 'ok' ? l.abgerufen : l?.art === 'fehler' ? (l.alt?.abgerufen ?? jetzt) : jetzt;
  const lage = kopfLage(d, jetzt, tz, abgerufen);
  const bilanz = objekte && !team.laedt && !team.unbekannt ? tagesBilanz(objekte.map((o) => o.id), stand, ops, jetzt, tz) : null;
  const wer = bilanz ? teamZeile(bilanz, rolle, stand?.mitglieder ?? 0) : null;
  // „davon n nur kontrolliert“ (team-lead 02.12.): letzter Einsatz heute = keine Maßnahme nötig — nur zeigen, wenn n > 0
  const kontrolliert = bilanz && objekte ? kontrolliertZeile(nurKontrolliert(bilanz, objekte.map((o) => o.id), ops, jetzt, tz)) : null;
  const namen = new Map((objekte ?? []).map((o) => [o.id, o.name]));
  return (
    <div className="wd-tag">
      <div className="wd-tag-links">
      <MorgenKopfKarte jetzt={jetzt} tz={tz} lage={lage} bilanz={bilanz} team={wer} kontrolliert={kontrolliert} hinweis={objekte?.length ? standHinweis(team, tz, jetzt) : null} rolle={rolle} namen={namen} links={links} />
      {children?.(team)}
      </div>
      <div className="wd-tag-rechts">
      {/* ohne ein einziges Objekt gibt es nichts anzuordnen und nichts festzuhalten */}
      {objekte?.length !== 0 && (
      <>
      <EinsatzSteuerung
        client={client}
        orgId={orgId}
        tz={tz}
        rolle={rolle}
        stand={stand}
        neuschnee={!!stand?.neuschnee}
        objekte={objekte}
        onStandNeu={team.refresh}
        onObjekteNeu={onObjekteNeu ?? (() => {})}
      />
      <KeinEinsatzKnopf client={client} orgId={orgId} tz={tz} rolle={rolle} angeordnet={team.laedt || team.unbekannt || (stand?.ea?.length ?? 0) > 0} />
      </>
      )}
      {rechts}
      </div>
    </div>
  );
}
