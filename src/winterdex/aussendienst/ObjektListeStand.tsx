// Objektliste im Außendienst wie in der App (19.12.2026): Team-Stand vom Server (erledigt von wem, wieder fällig, gerade
// dort, kein Einsatz angeordnet), „Meine / Alle“, oben die Einsatz-Steuerung (angeordnet, bestätigen; Leitung: anordnen,
// „Heute kein Einsatz nötig“) — dieselben Bausteine wie die Übersicht im Dashboard (EinsatzSteuerung, KeinEinsatzKnopf,
// morgenDaten). Rechnung: ./objektListeLage.ts.
import { Link } from 'react-router-dom';
import { Check, Users } from 'lucide-react';
import { useAppAuthOptional } from '../../auth/AppAuthContext';
import { useOrgOptional } from '../../components/OrgContext';
import { fmtTime } from '../../lib/format';
import { EinsatzSteuerung } from '../EinsatzSteuerung';
import { KeinEinsatzKnopf } from '../KeinEinsatzKnopf';
import { ruhigZeile, teamZeile, tagesBilanz, type TeamStand } from '../morgenDaten';
import { betriebsZone } from '../nachweisZeit';
import { standHinweis, useTeamStand, type TeamStandLage } from '../useTeamStand';
import type { ListenInfo, ListenLage, ListenObjekt } from './objektListeLage';
import { $t } from '../../i18n/index.ts';
import '../../i18n/de/wd-aussendienst.ts';
import '../../i18n/de/wd-pages.ts';

/** Team-Stand des Betriebs für den Außendienst. Ohne Anmeldung (Beispieldaten): kein Stand. */
export function useListenStand(orgId: string | null | undefined): TeamStandLage {
  return useTeamStand(useAppAuthOptional()?.client ?? null, orgId);
}

/** Kopf der Objektliste: Einsatz-Steuerung, Fortschritt, „kein Einsatz angeordnet“, Team (Leitung), Meine/Alle */
export function ListenKopf<P extends ListenObjekt & { name: string }>({
  lage,
  objekte,
  stand,
  laedt,
  unbekannt,
  altSeit,
  offline,
  nurMeine,
  setNurMeine,
  onStandNeu,
  onObjekteNeu,
}: {
  lage: ListenLage<P>;
  objekte: readonly P[];
  stand: TeamStand | null;
  laedt: boolean;
  /** Stand ließ sich nicht laden → keine Zeile „erledigt“ */
  unbekannt: boolean;
  /** Zeitpunkt des gezeigten Stands, wenn er nicht mehr aktuell ist */
  altSeit: number | null;
  offline: boolean;
  nurMeine: boolean;
  setNurMeine: (v: boolean) => void;
  onStandNeu: () => void;
  onObjekteNeu: () => void;
}) {
  const auth = useAppAuthOptional();
  const org = useOrgOptional()?.data ?? null;
  const tz = org ? betriebsZone(org.org) : Intl.DateTimeFormat().resolvedOptions().timeZone;
  const rolle = org?.role ?? null;
  const gesamt = lage.anzeigen.length;
  const erledigt = lage.anzeigen.filter((p) => lage.doneAt.has(p.id)).length;
  const bilanz = stand ? tagesBilanz(objekte.filter((p) => p.active).map((p) => p.id), stand, null, Date.now(), tz) : null;
  const ruhig = ruhigZeile({ gesamt, ruhig: lage.ruhigListe.length });
  const team = bilanz ? teamZeile(bilanz, rolle, stand?.mitglieder ?? 0) : null;
  const hinweis = offline ? null : standHinweis({ unbekannt, altSeit }, tz);
  return (
    <>
      {auth && org && !offline && (
        <>
          <EinsatzSteuerung
            client={auth.client}
            orgId={org.org.id}
            tz={tz}
            rolle={rolle}
            stand={stand}
            neuschnee={!!stand?.neuschnee}
            objekte={objekte.filter((p) => p.active)}
            onStandNeu={onStandNeu}
            onObjekteNeu={onObjekteNeu}
          />
          <KeinEinsatzKnopf client={auth.client} orgId={org.org.id} tz={tz} rolle={rolle} angeordnet={laedt || unbekannt || (stand?.ea?.length ?? 0) > 0} />
        </>
      )}
      {lage.meineDa && (
        <div className="row" role="group" style={{ gap: 8, margin: '4px 0 10px' }}>
          <button type="button" className={`btn small${nurMeine ? '' : ' ghost'}`} aria-pressed={nurMeine} onClick={() => setNurMeine(true)}>
            {$t('wd.aussendienst.ObjektListe.meine', { anzahl: lage.meineAnzahl })}
          </button>
          <button type="button" className={`btn small${nurMeine ? ' ghost' : ''}`} aria-pressed={!nurMeine} onClick={() => setNurMeine(false)}>
            {$t('wd.aussendienst.ObjektListe.alle', { anzahl: lage.alleAnzahl })}
          </button>
        </div>
      )}
      {hinweis && <p className="ez-warn small" role="status">{hinweis}</p>}
      {!offline && !laedt && !unbekannt && (gesamt > 0 || ruhig) && (
        <div className="ez-day">
          {gesamt > 0 && erledigt === gesamt && !hinweis ? (
            <span className="ez-day-done">
              <Check className="i" aria-hidden />
              {$t('wd.pages.Einsatz.alleObjekteErledigt')}
            </span>
          ) : gesamt > 0 && lage.nurMeineAktiv ? (
            <span>{$t('wd.aussendienst.ObjektListe.meineZeile', { erledigt, gesamt })}</span>
          ) : gesamt > 0 ? (
            <span>
              {$t('wd.pages.Einsatz.heute')}<b>{erledigt}</b>{$t('wd.pages.Einsatz.von')}<b>{gesamt}</b>{$t('wd.pages.Einsatz.erledigt')}
            </span>
          ) : null}
          {ruhig && <span className="muted small" style={{ display: 'block' }}>{ruhig}</span>}
          {team && (
            <span className="muted small" style={{ display: 'block' }}>
              <Users className="i" aria-hidden /> {team}
            </span>
          )}
        </div>
      )}
    </>
  );
}

/** Zusätze je Zeile: wieder fällig, Kollege dort, erledigt von wem (wie die App) */
export function ListenZusatz({ info }: { info: ListenInfo | undefined }) {
  if (!info) return null;
  return (
    <>
      {info.status === 'wieder' && <span className="badge amber">{$t('wd.aussendienst.ObjektListe.wiederFaellig')}</span>}
      {info.dort.length > 0 && (
        <span className="badge">
          {info.dort.length > 1
            ? $t('wd.aussendienst.ObjektListe.dortMehr', { name: info.dort[0], mehr: info.dort.length - 1, '#': info.dort.length - 1 })
            : $t('wd.aussendienst.ObjektListe.dort', { name: info.dort[0] })}
        </span>
      )}
    </>
  );
}

/** „Erledigt um 07:42 von M. Huber“ unter der Adresse (nur mit Server-Stand und Namen) */
export function ListenVon({ info }: { info: ListenInfo | undefined }) {
  if (!info || info.status !== 'erledigt' || !info.at || (!info.von && !info.ich)) return null;
  return (
    <span className="muted small">
      {info.ich
        ? $t('wd.aussendienst.ObjektListe.erledigtVonDir', { uhr: fmtTime(info.at) })
        : $t('wd.aussendienst.ObjektListe.erledigtVon', { uhr: fmtTime(info.at), wer: info.von })}
    </span>
  );
}

/** Objekte ohne angeordneten Einsatz — unten, gedämpft; antippen geht trotzdem (z. B. Kontrolle) */
export function RuhigListe<P extends ListenObjekt & { name: string; address: string }>({ liste, base }: { liste: readonly P[]; base: string }) {
  if (liste.length === 0) return null;
  return (
    <ul className="ez-list" style={{ opacity: 0.7, marginTop: 10 }}>
      {liste.map((p) => (
        <li key={p.id}>
          <Link to={`${base}/objekt/${p.id}`} className="ez-prop">
            <span className="ez-prop-text">
              <b>{p.name}</b>
              <span className="muted">{p.address}</span>
            </span>
            <span className="ez-prop-side">
              <span className="badge">{$t('wd.aussendienst.ObjektListe.keinEinsatz')}</span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
