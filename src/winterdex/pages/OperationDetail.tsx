import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAppAuth } from '../../auth/AppAuthContext';
import { cancelOperation, fetchOperationWithPhotos, fetchProperty } from '../api';
import { FormDialog, s } from '../../components/form';
import { ActionBadge, LoadGuard, useAsync } from '../../components/ui';
import { fmtDateTime, fmtNum, fmtTime, gpsLabel } from '../../lib/format';
import { VerifyProof } from '../../components/VerifyProof';
import { useOrg } from '../../components/OrgContext';
import { betriebsZone } from '../nachweisZeit';
import { isSafeImgSrc } from '../../lib/imgSrc';
import { istFoto } from '../../lib/photos';
import { gritLabel, quelleFuer } from '../labels';
import { ausfuehrungText, zustandText, type OperationWithPhotos, type Property } from '../types';
import { WetterVerlauf } from '../WetterZeitleiste';
import { useWetterNachladen } from '../wetterNachladen';
import { $sprache, $t, $tj } from '../../i18n/index.ts';
import { laengeWert, niederschlagZahl, schneeWert, tempWert, usMasse, usNiederschlag, usSchnee, usTemp, usWind } from '../../lib/masse.ts';
import '../../i18n/de/wd-pages.ts';

interface Data {
  op: OperationWithPhotos;
  property: Property | null;
}

export function OperationDetail() {
  const { id } = useParams<{ id: string }>();
  const { client } = useAppAuth();
  // Ortszeit des Betriebs wie im Nachweis-PDF (Regel 1 zu Fund 31), nicht die Zeitzone des Geräts
  const { data: orgData } = useOrg();
  const tz = betriebsZone(orgData?.org);

  const state = useAsync<Data>(async () => {
    const op = await fetchOperationWithPhotos(client, id!);
    const property = await fetchProperty(client, op.property_id);
    return { op, property };
  }, [client, id]);
  // Wetterverlauf (wetter_beleg, nur Pro — der Server entscheidet); „wird ermittelt“ → fragt selbst nach
  const wetter = useWetterNachladen(client, 'operation', id, orgData?.org.id);
  // Stornieren auch hier (wie in der Liste, nur Inhaber) — am Handy zeigt die kurze Liste den Knopf nicht mehr
  const [storno, setStorno] = useState(false);

  return (
    <LoadGuard state={state}>
      {({ op, property }) => {
        const w = op.weather;
        return (
          <>
            <p className="small" style={{ marginBottom: 4 }}>
              <Link to="../einsaetze">{$t('wd.pages.OperationDetail.alleEinsaetze')}</Link>
            </p>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <h1 style={{ marginBottom: 0 }}>{$t('wd.pages.OperationDetail.einsatz')}{fmtDateTime(op.started_at, tz)}</h1>
              <div className="row" style={{ gap: 10 }}>
                <ActionBadge action={op.action} canceled={op.canceled} />
                {!op.canceled && orgData?.role === 'owner' && (
                  <button className="btn ghost small" onClick={() => setStorno(true)}>
                    {$t('wd.pages.Operations.stornieren')}
                  </button>
                )}
              </div>
            </div>
            {storno && (
              <FormDialog
                title={$t('wd.pages.Operations.einsatzStornieren', { fmtDateTime: fmtDateTime(op.started_at, tz) })}
                submitLabel={$t('wd.pages.Operations.stornieren')}
                onClose={() => setStorno(false)}
                onSave={async (v) => {
                  await cancelOperation(client, op.id, s(v.reason));
                  state.reload();
                }}
                fields={[
                  {
                    key: 'reason',
                    label: $t('wd.pages.Operations.stornoGrund'),
                    kind: 'textarea',
                    required: true,
                    hint: $t('wd.pages.Operations.derEinsatzBleibtIm'),
                  },
                ]}
              />
            )}
            <p className="muted">
              {property ? (
                <Link to={`../objekte/${property.id}`}>{property.name}</Link>
              ) : (
                $t('wd.pages.OperationDetail.objektUnbekannt')
              )}
              {property ? ` · ${property.address}` : ''}
            </p>

            {op.canceled && (
              <div className="error-box">
                {$tj('wd.pages.OperationDetail.storniertAmBegruendung', { fmtDateTime: fmtDateTime(op.canceled_at, tz), w: ' ', w2: op.cancel_reason ?? '—' })}
              </div>
            )}

            <div className="kpi-grid">
              <div className="card">
                <div className="kpi-label">{$t('wd.pages.OperationDetail.zeitraum')}</div>
                <div>
                  {fmtTime(op.started_at, tz)}
                  {op.ended_at ? ` – ${fmtTime(op.ended_at, tz)}` : $sprache() === 'de' ? ' (offen)' : ' – …'}
                </div>
              </div>
              <div className="card">
                <div className="kpi-label">{$t('wd.pages.OperationDetail.streumittel')}</div>
                <div>{gritLabel(op.grit_material, op.grit_amount)}</div>
              </div>
              {ausfuehrungText(op.ausfuehrung) && (
                <div className="card">
                  <div className="kpi-label">{$t('wd.pages.OperationDetail.ausfuehrung')}</div>
                  <div>{ausfuehrungText(op.ausfuehrung)}</div>
                </div>
              )}
              {zustandText(op.zustand) && (
                <div className="card">
                  <div className="kpi-label">{$t('wd.pages.OperationDetail.zustandVorOrt')}</div>
                  <div>{zustandText(op.zustand)}</div>
                </div>
              )}
              <div className="card">
                <div className="kpi-label">{$t('wd.pages.OperationDetail.gpsStempel')}</div>
                <div className="mono small">
                  {op.end_lat != null ? $t('wd.pages.OperationDetail.beginn') : ''}
                  {gpsLabel(op.lat, op.lng, op.gps_accuracy_m)}
                  {op.gps_at ? ` · ${fmtTime(op.gps_at, tz)}` : ''}
                  {op.distance_m != null ? $t('wd.pages.OperationDetail.mVomObjekt', { round: laengeWert(Math.round(op.distance_m)) }) : ''}
                </div>
                {op.end_lat != null && (
                  <div className="mono small">
                    {$tj('wd.pages.OperationDetail.ende', { gpsLabel: gpsLabel(op.end_lat, op.end_lng ?? null, op.end_accuracy_m ?? null) })}
                    {op.end_gps_at ? ` · ${fmtTime(op.end_gps_at, tz)}` : ''}
                    {op.end_distance_m != null ? $t('wd.pages.OperationDetail.mVomObjekt', { round: laengeWert(Math.round(op.end_distance_m)) }) : ''}
                  </div>
                )}
                {/* Seit 20.11.2026 End-Stempel nur aus einer höchstens 2 Minuten alten Position — Fehlen ausdrücklich nennen (wie PDF/App) */}
                {op.end_lat == null && op.gps_at && (
                  <div className="small muted">{$t('wd.pages.OperationDetail.endeKeinGpsStempel')}</div>
                )}
                {op.nachgetragen && (
                  <div className="small" style={{ color: 'var(--danger, #DC2626)', fontWeight: 700 }}>
                    {$t('wd.pages.OperationDetail.nachgetragenOhneGpsStempel')}
                  </div>
                )}
                {(op.gps_mocked || op.end_mocked) && (
                  <div className="small" style={{ color: 'var(--danger, #DC2626)', fontWeight: 700 }}>
                    {$t('wd.pages.OperationDetail.achtungFakeGpsGemeldet')}
                  </div>
                )}
                {[op.distance_m, op.end_distance_m].some((d) => d != null && d > 100) && (
                  <div className="small" style={{ color: 'var(--danger, #DC2626)', fontWeight: 700 }}>
                    {$t('wd.pages.OperationDetail.achtungMehrAls100')}
                  </div>
                )}
                {op.entry_hash && (
                  <div className="muted small">
                    {$tj('wd.pages.OperationDetail.serverEingangPruefcode', { fmtDateTime: fmtDateTime(op.received_at ?? op.created_at, tz), w: ' ' })}
                    <span className="mono">{op.entry_hash.slice(0, 12)}</span>
                  </div>
                )}
                <VerifyProof id={op.id} hash={op.entry_hash} rpc="verify_operation" />
                {op.lat != null && op.lng != null && (
                  <a
                    className="small"
                    href={`https://www.openstreetmap.org/?mlat=${op.lat}&mlon=${op.lng}#map=18/${op.lat}/${op.lng}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {$t('wd.pages.OperationDetail.aufKarteZeigen')}
                  </a>
                )}
              </div>
              <div className="card">
                <div className="kpi-label">{$t('wd.pages.OperationDetail.dokumentiertVon')}</div>
                <div>{op.performer_name ?? '—'}</div>
              </div>
            </div>

            <WetterVerlauf info={wetter.info} fehler={wetter.fehler} bezug="operation" tz={tz} canceled={op.canceled} />

            <div className="section-head">
              <h2>{$t('wd.pages.OperationDetail.wetterlageArchiviertBeiEinsatzbe')}</h2>
            </div>
            {w ? (
              <div className="kpi-grid">
                <div className="kpi">
                  <div className="kpi-label">{$t('wd.pages.OperationDetail.temperatur')}</div>
                  <div className="kpi-value">
                    {typeof w.temp_c === 'number' ? (usMasse() ? usTemp(w.temp_c) : `${fmtNum(w.temp_c)} °C`) : '—'}
                  </div>
                  {typeof w.apparent_c === 'number' && (
                    <div className="kpi-sub">{$tj('wd.pages.OperationDetail.gefuehltC', { fmtNum: fmtNum(tempWert(w.apparent_c)) })}</div>
                  )}
                  {typeof w.today_min_c === 'number' && (
                    <div className="kpi-sub">{$tj('wd.pages.OperationDetail.tagestiefC', { fmtNum: fmtNum(tempWert(w.today_min_c)) })}</div>
                  )}
                </div>
                <div className="kpi">
                  <div className="kpi-label">{$t('wd.pages.OperationDetail.schneefall')}</div>
                  <div className="kpi-value">
                    {typeof w.snowfall_cm === 'number'
                      ? (usMasse() ? usSchnee(w.snowfall_cm) : `${fmtNum(w.snowfall_cm)} cm`)
                      : '—'}
                  </div>
                  {typeof w.today_snowfall_cm === 'number' && (
                    <div className="kpi-sub">
                      {$tj('wd.pages.OperationDetail.heuteGesamtCm', { fmtNum: fmtNum(schneeWert(w.today_snowfall_cm)) })}
                    </div>
                  )}
                </div>
                <div className="kpi">
                  <div className="kpi-label">{$t('wd.pages.OperationDetail.niederschlag')}</div>
                  <div className="kpi-value">
                    {typeof w.precip_mm === 'number' ? (usMasse() ? usNiederschlag(w.precip_mm) : `${fmtNum(w.precip_mm)} mm`) : '—'}
                  </div>
                  {typeof w.today_precip_mm === 'number' && (
                    <div className="kpi-sub">
                      {$tj('wd.pages.OperationDetail.heuteGesamtMm', { fmtNum: niederschlagZahl(w.today_precip_mm, fmtNum) })}
                    </div>
                  )}
                </div>
                <div className="kpi">
                  <div className="kpi-label">{$t('wd.pages.OperationDetail.wind')}</div>
                  <div className="kpi-value">
                    {typeof w.wind_kmh === 'number' ? (usMasse() ? usWind(w.wind_kmh) : `${fmtNum(w.wind_kmh)} km/h`) : '—'}
                  </div>
                </div>
              </div>
            ) : (
              <div className="card empty">{$t('wd.pages.OperationDetail.keinWetterSnapshotVorhanden')}</div>
            )}
            {w && <p className="muted small">{quelleFuer(w)}</p>}

            {op.notes && (
              <>
                <div className="section-head">
                  <h2>{$t('wd.pages.OperationDetail.notizen')}</h2>
                </div>
                <div className="card">{op.notes}</div>
              </>
            )}

            <div className="section-head">
              <h2>{$tj('wd.pages.OperationDetail.beweisfotos', { max: Math.max(op.photo_total ?? 0, op.photo_urls.length) })}</h2>
            </div>
            {(op.photo_total ?? 0) > op.photo_urls.filter(istFoto).length && (
              <p className="muted small">
                {$t('wd.pages.OperationDetail.nichtAlleFotosLiessen')}
              </p>
            )}
            {Math.max(op.photo_total ?? 0, op.photo_urls.length) === 0 ? (
              <div className="card empty">{$t('wd.pages.OperationDetail.keineFotosZuDiesem')}</div>
            ) : (
              <div className="row" style={{ alignItems: 'flex-start' }}>
                {op.photo_urls.filter(isSafeImgSrc).map((src, i) => (
                  <a key={i} href={src} target="_blank" rel="noreferrer">
                    <img
                      src={src}
                      alt={$t('wd.pages.OperationDetail.beweisfoto', { w: i + 1 })}
                      style={{
                        width: 220,
                        maxWidth: '100%',
                        borderRadius: 10,
                        border: '1px solid var(--border)',
                      }}
                    />
                  </a>
                ))}
              </div>
            )}
          </>
        );
      }}
    </LoadGuard>
  );
}
