import { Link, useParams } from 'react-router-dom';
import { useAppAuth } from '../../auth/AppAuthContext';
import { fetchOperationWithPhotos, fetchProperty } from '../api';
import { ActionBadge, LoadGuard, useAsync } from '../../components/ui';
import { fmtDateTime, fmtNum, fmtTime, gpsLabel } from '../../lib/format';
import { VerifyProof } from '../../components/VerifyProof';
import { useOrg } from '../../components/OrgContext';
import { nachweisZone } from '../nachweisZeit';
import { isSafeImgSrc } from '../../lib/imgSrc';
import { gritLabel, quelleFuer } from '../labels';
import { ausfuehrungText, zustandText, type OperationWithPhotos, type Property } from '../types';
import { WetterVerlauf } from '../WetterZeitleiste';
import { useWetterNachladen } from '../wetterNachladen';

interface Data {
  op: OperationWithPhotos;
  property: Property | null;
}

export function OperationDetail() {
  const { id } = useParams<{ id: string }>();
  const { client } = useAppAuth();
  // Ortszeit des Betriebs wie im Nachweis-PDF (Regel 1 zu Fund 31), nicht die Zeitzone des Geräts
  const { data: orgData } = useOrg();
  const tz = nachweisZone(orgData?.org?.land);

  const state = useAsync<Data>(async () => {
    const op = await fetchOperationWithPhotos(client, id!);
    const property = await fetchProperty(client, op.property_id);
    return { op, property };
  }, [client, id]);
  // Wetterverlauf (wetter_beleg, nur Pro — der Server entscheidet); „wird ermittelt“ → fragt selbst nach
  const wetter = useWetterNachladen(client, 'operation', id);

  return (
    <LoadGuard state={state}>
      {({ op, property }) => {
        const w = op.weather;
        return (
          <>
            <p className="small" style={{ marginBottom: 4 }}>
              <Link to="../einsaetze">← Alle Einsätze</Link>
            </p>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <h1 style={{ marginBottom: 0 }}>Einsatz · {fmtDateTime(op.started_at, tz)}</h1>
              <ActionBadge action={op.action} canceled={op.canceled} />
            </div>
            <p className="muted">
              {property ? (
                <Link to={`../objekte/${property.id}`}>{property.name}</Link>
              ) : (
                'Objekt unbekannt'
              )}
              {property ? ` · ${property.address}` : ''}
            </p>

            {op.canceled && (
              <div className="error-box">
                Storniert am {fmtDateTime(op.canceled_at, tz)} — Begründung:{' '}
                {op.cancel_reason ?? '—'}
              </div>
            )}

            <div className="kpi-grid">
              <div className="card">
                <div className="kpi-label">Zeitraum</div>
                <div>
                  {fmtTime(op.started_at, tz)}
                  {op.ended_at ? ` – ${fmtTime(op.ended_at, tz)}` : ' (offen)'}
                </div>
              </div>
              <div className="card">
                <div className="kpi-label">Streumittel</div>
                <div>{gritLabel(op.grit_material, op.grit_amount)}</div>
              </div>
              {ausfuehrungText(op.ausfuehrung) && (
                <div className="card">
                  <div className="kpi-label">Ausführung</div>
                  <div>{ausfuehrungText(op.ausfuehrung)}</div>
                </div>
              )}
              {zustandText(op.zustand) && (
                <div className="card">
                  <div className="kpi-label">Zustand vor Ort</div>
                  <div>{zustandText(op.zustand)}</div>
                </div>
              )}
              <div className="card">
                <div className="kpi-label">GPS-Stempel</div>
                <div className="mono small">
                  {op.end_lat != null ? 'Beginn: ' : ''}
                  {gpsLabel(op.lat, op.lng, op.gps_accuracy_m)}
                  {op.gps_at ? ` · ${fmtTime(op.gps_at, tz)}` : ''}
                  {op.distance_m != null ? ` · ${Math.round(op.distance_m)} m vom Objekt` : ''}
                </div>
                {op.end_lat != null && (
                  <div className="mono small">
                    Ende: {gpsLabel(op.end_lat, op.end_lng ?? null, op.end_accuracy_m ?? null)}
                    {op.end_gps_at ? ` · ${fmtTime(op.end_gps_at, tz)}` : ''}
                    {op.end_distance_m != null ? ` · ${Math.round(op.end_distance_m)} m vom Objekt` : ''}
                  </div>
                )}
                {/* Seit 20.11.2026 End-Stempel nur aus einer höchstens 2 Minuten alten Position — Fehlen ausdrücklich nennen (wie PDF/App) */}
                {op.end_lat == null && op.gps_at && (
                  <div className="small muted">Ende: kein GPS-Stempel (beim Speichern keine aktuelle Position)</div>
                )}
                {op.nachgetragen && (
                  <div className="small" style={{ color: 'var(--danger, #DC2626)', fontWeight: 700 }}>
                    Nachgetragen: ohne GPS-Stempel und erst mehr als 15 Minuten nach dem Ende beim Server eingegangen
                    (Kennzeichen vom Server)
                  </div>
                )}
                {(op.gps_mocked || op.end_mocked) && (
                  <div className="small" style={{ color: 'var(--danger, #DC2626)', fontWeight: 700 }}>
                    Achtung: Fake-GPS gemeldet (Android)
                  </div>
                )}
                {[op.distance_m, op.end_distance_m].some((d) => d != null && d > 100) && (
                  <div className="small" style={{ color: 'var(--danger, #DC2626)', fontWeight: 700 }}>
                    Achtung: mehr als 100 m vom Objekt entfernt
                  </div>
                )}
                {op.entry_hash && (
                  <div className="muted small">
                    Server-Eingang {fmtDateTime(op.received_at ?? op.created_at, tz)} · Prüfcode{' '}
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
                    Auf Karte zeigen ↗
                  </a>
                )}
              </div>
              <div className="card">
                <div className="kpi-label">Dokumentiert von</div>
                <div>{op.performer_name ?? '—'}</div>
              </div>
            </div>

            <WetterVerlauf info={wetter.info} fehler={wetter.fehler} bezug="operation" tz={tz} canceled={op.canceled} />

            <div className="section-head">
              <h2>Wetterlage (archiviert bei Einsatzbeginn)</h2>
            </div>
            {w ? (
              <div className="kpi-grid">
                <div className="kpi">
                  <div className="kpi-label">Temperatur</div>
                  <div className="kpi-value">
                    {typeof w.temp_c === 'number' ? `${fmtNum(w.temp_c)} °C` : '—'}
                  </div>
                  {typeof w.apparent_c === 'number' && (
                    <div className="kpi-sub">gefühlt {fmtNum(w.apparent_c)} °C</div>
                  )}
                  {typeof w.today_min_c === 'number' && (
                    <div className="kpi-sub">Tagestief {fmtNum(w.today_min_c)} °C</div>
                  )}
                </div>
                <div className="kpi">
                  <div className="kpi-label">Schneefall</div>
                  <div className="kpi-value">
                    {typeof w.snowfall_cm === 'number'
                      ? `${fmtNum(w.snowfall_cm)} cm`
                      : '—'}
                  </div>
                  {typeof w.today_snowfall_cm === 'number' && (
                    <div className="kpi-sub">
                      heute gesamt {fmtNum(w.today_snowfall_cm)} cm
                    </div>
                  )}
                </div>
                <div className="kpi">
                  <div className="kpi-label">Niederschlag</div>
                  <div className="kpi-value">
                    {typeof w.precip_mm === 'number' ? `${fmtNum(w.precip_mm)} mm` : '—'}
                  </div>
                  {typeof w.today_precip_mm === 'number' && (
                    <div className="kpi-sub">
                      heute gesamt {fmtNum(w.today_precip_mm)} mm
                    </div>
                  )}
                </div>
                <div className="kpi">
                  <div className="kpi-label">Wind</div>
                  <div className="kpi-value">
                    {typeof w.wind_kmh === 'number' ? `${fmtNum(w.wind_kmh)} km/h` : '—'}
                  </div>
                </div>
              </div>
            ) : (
              <div className="card empty">Kein Wetter-Snapshot vorhanden.</div>
            )}
            {w && <p className="muted small">{quelleFuer(w)}</p>}

            {op.notes && (
              <>
                <div className="section-head">
                  <h2>Notizen</h2>
                </div>
                <div className="card">{op.notes}</div>
              </>
            )}

            <div className="section-head">
              <h2>Beweisfotos ({Math.max(op.photo_total ?? 0, op.photo_urls.length)})</h2>
            </div>
            {(op.photo_total ?? 0) > op.photo_urls.filter(isSafeImgSrc).length && (
              <p className="muted small">
                Nicht alle Fotos ließen sich gerade laden — sie bleiben beim Einsatz gespeichert. Seite neu laden versucht es erneut.
              </p>
            )}
            {Math.max(op.photo_total ?? 0, op.photo_urls.length) === 0 ? (
              <div className="card empty">Keine Fotos zu diesem Einsatz.</div>
            ) : (
              <div className="row" style={{ alignItems: 'flex-start' }}>
                {op.photo_urls.filter(isSafeImgSrc).map((src, i) => (
                  <a key={i} href={src} target="_blank" rel="noreferrer">
                    <img
                      src={src}
                      alt={`Beweisfoto ${i + 1}`}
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
