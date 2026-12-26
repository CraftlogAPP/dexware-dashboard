// Eine Fahrt: echte Karte mit Zeitmarken + Zeit-Regler + Zeitleiste („wann war er wo“, seit 25.11.2026; Skizze als
// Rückfall), Server-Werte (Länge/Abdeckung/nicht befahren), Hinweise, Prüfcode prüfen, Nachweis als PDF,
// Storno mit Pflicht-Begründung. Dashboard und Außendienst zeigen dieselbe Seite.
import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { FileDown, Info } from 'lucide-react';
import { useAppAuth } from '../../auth/AppAuthContext';
import { useOrg } from '../../components/OrgContext';
import { FormDialog, s, type FormValues } from '../../components/form';
import { ActionBadge, LoadGuard, useAsync } from '../../components/ui';
import { VerifyProof } from '../../components/VerifyProof';
import { isSafeImgSrc } from '../../lib/imgSrc';
import { istFoto } from '../../lib/photos';
import { fmtDateTime } from '../../lib/format';
import type { Org } from '../../lib/orgApi';
import { openReportWindowAfter } from '../../lib/print';
import { gritLabel, quelleFuer, weatherLabel } from '../labels';
import { CoverageBadge } from '../RouteSketch';
import { FahrtAnsicht } from '../FahrtAnsicht';
import { buildRunHtmlMitKarte, unterbrechungenFuer, unterbrechungenZeile } from '../routeReport';
import { fahrtDaten } from '../fahrtZeit';
import { fetchOrgPro, withWatermark } from '../pro';
import { cancelRun, fetchRun, fmtDistance, fmtDuration, fmtTimeSpan, type Run } from '../routes';
import { nachweisZahlen, nachweisZeilen, STATUS_ZEICHEN, strassenWort, uhrIn } from '../strassenTour';
import { fetchStrassen, STRASSEN_PDF_HINWEIS, strassenFrisch, strassenFuerPdf, strassenOffen, type StrassenStand } from '../strassen';
import { useStrassenNachladen } from '../strassenNachladen';
import { betriebsZone } from '../nachweisZeit';
import { WetterVerlauf } from '../WetterZeitleiste';
import { useWetterNachladen } from '../wetterNachladen';
import { ladeWetterMitFrist, wetterFuerBericht, type WetterInfo, type WetterJe } from '../wetterBeleg';
import { $t, $tj, $gebiet } from '../../i18n/index.ts';
import '../../i18n/de/wd-pages.ts';

export function RunDetail() {
  const { id } = useParams<{ id: string }>();
  const { client } = useAppAuth();
  const { data: org } = useOrg();
  const state = useAsync<Run>(() => fetchRun(client, id!), [client, id]);
  // Straßenverlauf (route_run_strassen) getrennt laden — wirft nie; fehlt er, fehlt nur der Abschnitt.
  // „Wird ermittelt“ → alle 20 s selbst nachfragen (höchstens 10 min), die Tabelle erscheint ohne Neuladen.
  const strState = useAsync(() => fetchStrassen(client, id!), [client, id]);
  const strassen = useStrassenNachladen(id, strState.data, (rid) => fetchStrassen(client, rid), state.data);
  // Pro vorab laden: das Druckfenster muss direkt beim Klick aufgehen (sonst blockt der Browser das Pop-up)
  const proState = useAsync(() => fetchOrgPro(client), [client]);
  // Wetterverlauf (wetter_beleg, nur Pro — der Server entscheidet); „wird ermittelt“ → fragt selbst nach
  const wetter = useWetterNachladen(client, 'run', id, org?.org.id);

  return (
    <LoadGuard state={state}>
      {(run) => (
        <RunView
          run={run}
          wetter={wetter.info}
          wetterFehler={wetter.fehler}
          strassen={strassen}
          org={org?.org ?? null}
          pro={proState.data ?? true}
          ladePro={() => fetchOrgPro(client)}
          ladeStrassen={() => fetchStrassen(client, id!)}
          ladeWetter={async () => wetterFuerBericht(await ladeWetterMitFrist(client, 'run', [id!], org?.org.id, 5000))}
          canCancel={!run.canceled && org?.role === 'owner'}
          onCancel={async (reason) => {
            await cancelRun(client, id!, reason);
            state.reload();
          }}
        />
      )}
    </LoadGuard>
  );
}

/** Anzeige einer geladenen Fahrt — ohne eigenen Server-Zugriff (auch für die Beispieldaten im Dev-Server). */
export function RunView({
  run,
  wetter = null,
  wetterFehler = false,
  strassen = null,
  org,
  pro,
  ladePro,
  ladeStrassen,
  ladeWetter,
  canCancel,
  onCancel,
}: {
  run: Run;
  /** Wetterverlauf (wetter_beleg) — null = keiner/Nachtrag fehlt/noch nicht geladen */
  wetter?: WetterInfo | null;
  wetterFehler?: boolean;
  /** Straßenverlauf (seit 25.11.2026) — null = keiner/noch nicht geladen */
  strassen?: StrassenStand | null;
  org: Org | null;
  pro: boolean;
  /** Pro fürs Wasserzeichen im PDF-Knopf frisch klären (5-Min.-Zwischenspeicher) — sonst bekam ein Gratis-Betrieb,
   *  solange `pro` noch lud (Rückfall true), das PDF ohne Wasserzeichen. Ohne: der übergebene Wert. */
  ladePro?: () => Promise<boolean>;
  /** Straßenverlauf frisch vom Server (PDF-Knopf) — ohne: nur der übergebene Stand */
  ladeStrassen?: () => Promise<StrassenStand | null>;
  /** Wetterverlauf fürs PDF, wenn er beim Klick noch fehlt; wirft nie ('fehler' = nicht ladbar) */
  ladeWetter?: () => Promise<WetterJe>;
  canCancel: boolean;
  onCancel: (reason: string) => Promise<void>;
}) {
  const [canceling, setCanceling] = useState(false);
  const [printErr, setPrintErr] = useState<string | null>(null);
  const [druckt, setDruckt] = useState(false);
  // beim PDF frisch geladener Straßenverlauf (fertig/leer/aufgegeben) — gilt dann auch für die Anzeige
  const [frisch, setFrisch] = useState<{ id: string; stand: StrassenStand } | null>(null);
  const strAnzeige = frisch?.id === run.id && (frisch.stand.status !== 'in_arbeit' || !strassen) ? frisch.stand : strassen;
  // Uhrzeiten IMMER in der Zone des Betriebs (Land), nie in der des Geräts (Tagescheck 26.11.2026, Fund 31)
  const tz = betriebsZone(org);
  // „Unterbrechungen der Aufzeichnung“ mit denselben Grenzen wie die Zeitleiste (Fund 16, wie App + PDF)
  const gaps = useMemo(() => {
    let F = null;
    try {
      F = fahrtDaten(run.track, run.started_at, run.ended_at, run.gaps);
    } catch {
      F = null; // kaputte Spur: rohe gaps wie bisher, die Seite bleibt stehen
    }
    return unterbrechungenFuer(run, F);
  }, [run]);

  // Fenster sofort im Klick öffnen („Bericht wird erstellt …“), dann Straßenverlauf frisch (≤ 3 s, Tagescheck
  // 26.11.2026 Fund 10: sonst blieb „wird ermittelt“ im PDF, obwohl der Server längst fertig war), Kartenbild (≤ 8 s,
  // sonst Skizze) + Bericht
  function print() {
    setPrintErr(null);
    if (!org) return setPrintErr($t('wd.pages.RunDetail.betriebNichtGeladen'));
    setDruckt(true);
    openReportWindowAfter(async () => {
      let str = strAnzeige ?? null;
      if (ladeStrassen && !run.canceled) {
        const neu = await strassenFrisch(ladeStrassen, 3000);
        str = strassenFuerPdf(neu, str);
        if (neu && neu.status !== 'fehlt') setFrisch({ id: run.id, stand: neu });
      }
      const istPro = ladePro ? await ladePro().catch(() => pro) : pro;
      // Wetterverlauf noch nicht da oder gescheitert → jetzt laden (≤ 5 s); klappt es nicht, steht das im PDF (wenn es je einen gab)
      let wetterPdf: WetterInfo | 'fehler' | null = wetter;
      if (!wetterPdf && ladeWetter) {
        const w = await ladeWetter();
        wetterPdf = w === 'fehler' ? 'fehler' : (w?.get(run.id) ?? null);
      }
      return withWatermark(await buildRunHtmlMitKarte(org, run, str, { timeZone: tz, wetter: wetterPdf }), istPro, org);
    })
      .then((ok) => {
        if (!ok) setPrintErr($t('wd.pages.RunDetail.dasDruckfensterWurdeBlockiert'));
      })
      .catch((e) => setPrintErr($t('wd.pages.RunDetail.berichtKonnteNichtErstellt', { String: String((e as Error)?.message ?? e) })))
      .finally(() => setDruckt(false));
  }

  const hasPlan = !!run.planned_path && run.planned_path.length >= 2;
  const missed = run.missed ?? [];
  const name = run.route_name ?? $t('wd.pages.RunDetail.freieFahrt');
  // nie mit Vorlage gefahren (Fahrten einer später gelöschten Strecke behalten route_name)
  const frei = !run.route_id && !run.route_name;
  // Tour-Nachweis (12.12.2026): Straßenliste — gefahren mit Zeitraum / nicht gefahren, Anfahrt grau (zählt nicht)
  const zeilen = nachweisZeilen(run.abschnitte);
  const zahl = nachweisZahlen(run.abschnitte);
  return (
    <>
      <p className="small" style={{ marginBottom: 4 }}>
        {run.route_id ? <Link to={`../strecken/${run.route_id}`}>← {name}</Link> : <Link to="../strecken">{$t('wd.pages.RunDetail.alleFahrten')}</Link>}
      </p>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <h1 style={{ marginBottom: 0 }}>
          {name} · {fmtDateTime(run.started_at, tz)}
        </h1>
        <ActionBadge action={run.action} canceled={run.canceled} />
      </div>
      <p className="muted">
        {$tj('wd.pages.RunDetail.dokumentiertVon', { fmtTimeSpan: fmtTimeSpan(run.started_at, run.ended_at, tz), w: run.performer_name ?? '—' })}
      </p>

      {run.canceled && (
        <div className="error-box">
          {$tj('wd.pages.RunDetail.storniertAmBegruendung', { fmtDateTime: fmtDateTime(run.canceled_at, tz), w: run.cancel_reason ?? '—' })}
        </div>
      )}

      <div className="kpi-grid">
        <div className="kpi">
          <div className="kpi-label">{$t('wd.pages.RunDetail.gefahrenGps')}</div>
          <div className="kpi-value">{fmtDistance(run.track_length_m)}</div>
          <div className="kpi-sub">{$t('wd.pages.RunDetail.vonWinterdexBerechnet')}</div>
        </div>
        <div className="kpi">
          <div className="kpi-label">{$t('wd.pages.RunDetail.dauer')}</div>
          <div className="kpi-value">{fmtDuration(Date.parse(run.ended_at) - Date.parse(run.started_at))}</div>
          <div className="kpi-sub">{fmtTimeSpan(run.started_at, run.ended_at, tz)}</div>
        </div>
        {zahl && zahl.gesamt > 1 && (
          <div className="kpi">
            <div className="kpi-label">{$t('wd.pages.RunDetail.strassenGefahren')}</div>
            <div className="kpi-value">
              {zahl.gefahren} / {zahl.gesamt}
            </div>
            <div className="kpi-sub">{$t('wd.pages.RunDetail.ab80EinerStrasse')}</div>
          </div>
        )}
        {hasPlan && (
          <div className="kpi">
            <div className="kpi-label">{$t('wd.pages.RunDetail.abgedeckt')}</div>
            <div className="kpi-value">
              <CoverageBadge pct={run.coverage_pct} />
            </div>
            <div className="kpi-sub">{zahl ? $t('wd.pages.RunDetail.korridor25MUm') : $t('wd.pages.RunDetail.korridor25MUm2')}</div>
          </div>
        )}
        {hasPlan && (
          <div className="kpi">
            <div className="kpi-label">{$t('wd.pages.RunDetail.nichtBefahren')}</div>
            <div className="kpi-value">{fmtDistance(run.missed_m ?? 0)}</div>
            <div className="kpi-sub">
              {missed.length} {missed.length === 1 ? $t('wd.pages.RunDetail.abschnitt') : $t('wd.pages.RunDetail.abschnitte', { '#': missed.length })}
            </div>
          </div>
        )}
      </div>

      {zeilen.length > 0 && zahl && (
        <div className="card" style={{ marginBottom: 16 }}>
          <h2 style={{ marginTop: 0 }}>{zahl.gesamt > 1 ? $t('wd.pages.RunDetail.strassenDerTourVon', { gefahren: zahl.gefahren, strassenWort: strassenWort(zahl.gesamt), '#': zahl.gesamt }) : $t('wd.pages.RunDetail.strasseDerTour')}</h2>
          <div className="table-wrap">
            <table className="tour-strassen">
              <thead>
                <tr>
                  <th>{$t('wd.pages.RunDetail.uhrzeit')}</th>
                  <th aria-label={$t('wd.pages.RunDetail.ergebnisZeichen')} />
                  <th>{$t('wd.pages.RunDetail.strasse')}</th>
                  <th className="st">{$t('wd.pages.RunDetail.ergebnis')}</th>
                </tr>
              </thead>
              <tbody>
                {zeilen.map((z, i) => (
                  <tr key={`${z.art}-${i}`} style={z.grau ? { color: '#64748B', background: '#F1F5F9' } : z.status === 'offen' ? { color: '#B91C1C' } : undefined}>
                    <td style={{ whiteSpace: 'nowrap' }}>{z.beginn && z.ende ? `${uhrIn(z.beginn, tz)}–${uhrIn(z.ende, tz)}` : '—'}</td>
                    <td aria-hidden style={{ fontWeight: 700, textAlign: 'center' }}>
                      {z.art === 'anfahrt' ? '↔' : z.art === 'zusatz' ? '+' : STATUS_ZEICHEN[z.status ?? 'offen']}
                    </td>
                    <td className="wrap" style={{ fontWeight: z.grau ? 400 : 600 }}>{z.titel}</td>
                    <td>
                      {z.text}
                      {z.pct != null ? ` (${z.pct.toLocaleString($gebiet('de-DE'))} %)` : ''}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="small muted">
            {$t('wd.pages.RunDetail.gefahrenMind80Der')}
          </div>
        </div>
      )}

      <FahrtAnsicht
        plan={run.planned_path}
        track={run.track}
        missed={missed}
        gaps={gaps}
        startedAt={run.started_at}
        endedAt={run.ended_at}
        label={$t('wd.pages.RunDetail.karteDerFahrtVom', { name, fmtDateTime: fmtDateTime(run.started_at, tz) })}
        strassen={strAnzeige}
        canceled={run.canceled}
        timeZone={tz}
        gefahrenM={run.track_length_m}
      />

      {frei && (
        <p className="small muted fk-frei-hinweis">
          <Info className="i" aria-hidden />
          <span>
            {$t('wd.pages.RunDetail.freieFahrtReichtAls')}<Link to="../strecken">{$t('wd.pages.RunDetail.fahrten')}</Link>{$t('wd.pages.RunDetail.neueStrassenTourAnlegen')}
          </span>
        </p>
      )}

      {(gaps.length > 0 || run.gps_mocked || run.nachgetragen) && (
        <div className="card" style={{ marginBottom: 16 }}>
          {run.nachgetragen && (
            <div className="gps-warn" style={{ color: '#B91C1C', fontWeight: 700 }}>
              {$t('wd.pages.RunDetail.nachgemeldetOhneFahrtpunkteUnd')}
            </div>
          )}
          {gaps.length > 0 && (
            <div className="gps-warn" style={{ color: '#B91C1C', fontWeight: 700 }}>
              {unterbrechungenZeile(
                gaps.filter((g) => Array.isArray(g)),
                (a, b) => fmtTimeSpan(a, b, tz),
              )}{' '}
              {$t('wd.pages.RunDetail.nichtAlsGefahrenGewertet')}
            </div>
          )}
          {run.gps_mocked && (
            <div className="gps-warn" style={{ color: '#B91C1C', fontWeight: 700 }}>
              {$t('wd.pages.RunDetail.achtungDasGeraetHat')}
            </div>
          )}
        </div>
      )}

      <WetterVerlauf info={wetter} fehler={wetterFehler} bezug="run" tz={tz} canceled={run.canceled} />

      <div className="kpi-grid">
        <div className="card">
          <div className="kpi-label">{$t('wd.pages.RunDetail.massnahme')}</div>
          <div>{gritLabel(run.grit_material, run.grit_amount) === '—' ? '' : $t('wd.pages.RunDetail.streumittel', { gritLabel: gritLabel(run.grit_material, run.grit_amount) })}</div>
          <div className="muted small">{$t('wd.pages.RunDetail.wetterArchiviert')}{weatherLabel(run.weather)}</div>
          {run.weather && <div className="muted small">{quelleFuer(run.weather)}</div>}
        </div>
        <div className="card">
          <div className="kpi-label">{$t('wd.pages.RunDetail.serverEingangPruefcode')}</div>
          {run.entry_hash ? (
            <>
              <div className="muted small">
                {$tj('wd.pages.RunDetail.serverEingangPruefcode2', { fmtDateTime: fmtDateTime(run.received_at ?? run.created_at, tz), w: ' ' })}
                <span className="mono">{run.entry_hash.slice(0, 12)}</span>
              </div>
              <VerifyProof id={run.id} hash={run.entry_hash} rpc="verify_route_run" />
            </>
          ) : (
            <div className="muted small">{$t('wd.pages.RunDetail.keinPruefcodeVorhanden')}</div>
          )}
        </div>
      </div>

      {run.notes && (
        <>
          <div className="section-head">
            <h2>{$t('wd.pages.RunDetail.notiz')}</h2>
          </div>
          <div className="card">{run.notes}</div>
        </>
      )}

      {Math.max(run.photo_total ?? 0, run.photo_urls.length) > 0 && (
        <>
          <div className="section-head">
            <h2>{$tj('wd.pages.RunDetail.beweisfotos', { max: Math.max(run.photo_total ?? 0, run.photo_urls.length) })}</h2>
          </div>
          {(run.photo_total ?? 0) > run.photo_urls.filter(istFoto).length && (
            <p className="muted small">
              {$t('wd.pages.RunDetail.nichtAlleFotosLiessen')}
            </p>
          )}
          <div className="row" style={{ alignItems: 'flex-start' }}>
            {run.photo_urls.filter(isSafeImgSrc).map((src, i) => (
              <a key={i} href={src} target="_blank" rel="noreferrer">
                <img src={src} alt={$t('wd.pages.RunDetail.beweisfoto', { w: i + 1 })} style={{ width: 220, maxWidth: '100%', borderRadius: 10, border: '1px solid var(--border)' }} />
              </a>
            ))}
          </div>
        </>
      )}

      <div className="row" style={{ marginTop: 20 }}>
        <button className="btn" onClick={print} disabled={druckt} aria-busy={druckt}>
          <FileDown className="i" aria-hidden /> {druckt ? $t('wd.pages.RunDetail.berichtMitKarteWird') : $t('wd.pages.RunDetail.nachweisAlsPdf')}
        </button>
        {/* Straßenverlauf noch nicht fertig: kurzer Hinweis — das PDF entsteht trotzdem (mit Vermerk an der Stelle der Tabelle) */}
        {strassenOffen(strAnzeige, run) && (run.track?.length ?? 0) >= 2 && (
          <span className="small muted" role="status">
            {STRASSEN_PDF_HINWEIS}
          </span>
        )}
        {canCancel && (
          <button className="btn ghost" onClick={() => setCanceling(true)}>
            {$t('wd.pages.RunDetail.fahrtStornieren')}
          </button>
        )}
      </div>
      {printErr && <div className="error-box" style={{ marginTop: 10 }}>{printErr}</div>}

      {canceling && (
        <FormDialog
          title={$t('wd.pages.RunDetail.fahrtStornieren2', { fmtDateTime: fmtDateTime(run.started_at, tz) })}
          submitLabel={$t('wd.pages.RunDetail.stornieren')}
          onClose={() => setCanceling(false)}
          onSave={(v: FormValues) => onCancel(s(v.reason))}
          fields={[
            {
              key: 'reason',
              label: $t('wd.pages.RunDetail.stornoGrund'),
              kind: 'textarea',
              required: true,
              hint: $t('wd.pages.RunDetail.dieFahrtBleibtIm'),
            },
          ]}
        />
      )}
    </>
  );
}
