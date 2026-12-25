import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAppAuth } from '../../auth/AppAuthContext';
import { useOrg } from '../../components/OrgContext';
import { LoadGuard, useAsync } from '../../components/ui';
import { fmtDate } from '../../lib/format';
import { gpsProofHtml, proofStampHtml, type GpsProofFields } from '../../lib/gpsProof';
import { VerifyProof } from '../../components/VerifyProof';
import { cancelInspection, fetchDevice, fetchInspectionWithPhotos } from '../api';
import { dguvGilt } from '../berichtLand';
import { InspectionDialog } from '../dialogs';
import { ResultBadge } from '../badges';
import { evaluateMeasurement, nichtBewertet, skLabel, type MeasureEval } from '../labels';
import {
  MEASUREMENTS,
  VISUAL_CHECKS,
  FUNKTIONSPRUEFUNG,
  type Device,
  type InspectionWithPhotos,
} from '../types';

interface Data {
  inspection: InspectionWithPhotos;
  device: Device | null;
}

const EVAL_BADGE: Record<MeasureEval, { className: string; label: string } | null> = {
  ok: { className: 'badge green', label: 'im Grenzwert' },
  fail: { className: 'badge red', label: 'Grenzwert überschritten' },
  // SK I, 0,3 bis unter 1,0 MΩ: nur mit Heizelementen zulässig. Neutral formuliert, weil auch ältere Prüfungen so erscheinen
  selbst: { className: 'badge', label: 'nur mit Heizelementen zulässig' },
  na: { className: 'badge', label: 'nicht erforderlich' },
  none: null,
};

export function InspectionDetail() {
  const { id } = useParams<{ id: string }>();
  const { client } = useAppAuth();
  const { data: org } = useOrg();
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);

  const state = useAsync<Data>(async () => {
    const inspection = await fetchInspectionWithPhotos(client, id!);
    const device = await fetchDevice(client, inspection.device_id);
    return { inspection, device };
  }, [client, id]);

  async function onDelete(i: InspectionWithPhotos) {
    const reason = window.prompt('Prüfungen werden nicht gelöscht: Sie bleibt in der Historie, gekennzeichnet als storniert. Die Prüffrist richtet sich danach nach der jüngsten gültigen Prüfung.\n\nGrund der Stornierung:');
    if (!reason?.trim()) return;
    try {
      const warning = await cancelInspection(client, i.id, i.device_id, reason);
      if (warning) alert(warning);
      // Bleibt als storniert in der Historie — zurück zur Prüfungsliste.
      navigate('../pruefungen');
    } catch (err) {
      alert(err instanceof Error ? err.message : String(err));
    }
  }

  return (
    <LoadGuard state={state}>
      {({ inspection: i, device }) => {
        const sk = device?.protection_class ?? null;
        const visualEntries = VISUAL_CHECKS.filter(
          (c) => i.visual_checks[c.key] !== undefined,
        );
        return (
          <>
            <p className="small" style={{ marginBottom: 4 }}>
              <Link to="../pruefungen">← Alle Prüfungen</Link>
            </p>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <h1 style={{ marginBottom: 0 }}>
                {dguvGilt(org?.org.land) ? 'DGUV-V3-Prüfung' : 'Prüfung'} · {fmtDate(i.inspected_at)}
              </h1>
              <ResultBadge result={i.result} />
            </div>
            <p className="muted">
              {device ? (
                <Link to={`../geraete/${device.id}`}>{device.name}</Link>
              ) : (
                'Gerät unbekannt'
              )}
              {device
                ? ` · ${skLabel(device.protection_class)}${
                    device.qr_code ? ` · ${device.qr_code}` : ''
                  }`
                : ''}
            </p>

            {i.canceled ? (
              <div className="error-box">
                Storniert{i.canceled_at ? ` am ${fmtDate(i.canceled_at)}` : ''}: {i.cancel_reason ?? '—'}
              </div>
            ) : (
              <div className="row" style={{ gap: 8, marginBottom: 8 }}>
                <button className="btn ghost small" onClick={() => onDelete(i)}>
                  Stornieren
                </button>
              </div>
            )}

            {editing && org && (
              <InspectionDialog
                client={client}
                orgId={org.org.id}
                land={org.org.land}
                devices={device ? [device] : []}
                inspection={i}
                onClose={() => setEditing(false)}
                onSaved={(warning) => {
                  state.reload();
                  if (warning) alert(warning);
                }}
              />
            )}

            <div className="kpi-grid">
              <div className="card">
                <div className="kpi-label">Geprüft von</div>
                <div>{i.inspector_name ?? '—'}</div>
              </div>
              <div className="card">
                <div className="kpi-label">Nächste Fälligkeit</div>
                <div>{i.next_due_date ? fmtDate(i.next_due_date) : '—'}</div>
              </div>
              <div className="card">
                <div className="kpi-label">Gerätetyp</div>
                <div>{device?.device_type ?? '—'}</div>
                <div className="muted small">{device?.manufacturer ?? ''}</div>
              </div>
              <div className="card">
                <div className="kpi-label">Standort</div>
                <div className="small">{device?.location_note ?? '—'}</div>
              </div>
            </div>

            <div className="section-head">
              <h2>Sichtprüfung</h2>
            </div>
            {visualEntries.length === 0 ? (
              <div className="card empty">Keine Sichtprüfungs-Punkte erfasst.</div>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Prüfpunkt</th>
                      <th className="st">Ergebnis</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visualEntries.map((c) => (
                      <tr key={c.key}>
                        <td className="wrap">{c.label}</td>
                        <td>
                          {i.visual_checks[c.key] ? (
                            <span className="badge green">OK</span>
                          ) : (
                            <span className="badge red">Mangel</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="section-head">
              <h2>{dguvGilt(org?.org.land) ? 'Messwerte (DIN EN 50699 / 50678)' : 'Messwerte (EN 50699 / EN 50678)'}</h2>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Messung</th>
                    <th>Wert</th>
                    <th>Bewertung</th>
                    <th>Grenzwert</th>
                  </tr>
                </thead>
                <tbody>
                  {MEASUREMENTS.map((m) => {
                    const raw = i.measurements[m.key];
                    const ev = evaluateMeasurement(m.key, raw, sk, i.measurements);
                    const badge = EVAL_BADGE[ev];
                    return (
                      <tr key={m.key}>
                        <td className="wrap">{m.label}</td>
                        <td className="mono">{raw ? `${raw} ${m.unit}` : '—'}</td>
                        <td>
                          {badge ? (
                            <span className={badge.className}>{badge.label}</span>
                          ) : nichtBewertet(m.key, raw, sk) ? (
                            <span className="muted">nicht bewertet</span>
                          ) : (
                            <span className="muted">—</span>
                          )}
                        </td>
                        <td className="muted small wrap">{m.hint}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {i.visual_checks?.[FUNKTIONSPRUEFUNG.key] !== undefined && (
              // Funktionsprüfung (A6, App seit 21.12.2026) — nur wenn erfasst
              <>
                <div className="section-head">
                  <h2>Funktionsprüfung</h2>
                </div>
                <div className="table-wrap">
                  <table>
                    <tbody>
                      <tr>
                        <td className="wrap">{FUNKTIONSPRUEFUNG.label}</td>
                        <td>
                          {i.visual_checks[FUNKTIONSPRUEFUNG.key] ? (
                            <span className="badge green">OK</span>
                          ) : (
                            <span className="badge red">Mangel</span>
                          )}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </>
            )}

            {i.notes && (
              <>
                <div className="section-head">
                  <h2>Notizen</h2>
                </div>
                <div className="card">{i.notes}</div>
              </>
            )}

            {((i as GpsProofFields).lat != null || (i as GpsProofFields).entry_hash) && (
              <>
                <div className="section-head">
                  <h2>Nachweis</h2>
                </div>
                <div className="card small">
                  <div dangerouslySetInnerHTML={{ __html: gpsProofHtml(i as GpsProofFields) + proofStampHtml(i as GpsProofFields, (x) => new Date(x).toLocaleString('de-DE')) }} />
                  <VerifyProof id={i.id} hash={(i as GpsProofFields).entry_hash} />
                </div>
              </>
            )}

            <div className="section-head">
              <h2>Fotos ({i.photo_urls.length})</h2>
            </div>
            {i.photo_urls.length === 0 ? (
              <div className="card empty">Keine Fotos zu dieser Prüfung.</div>
            ) : (
              <div className="row" style={{ alignItems: 'flex-start' }}>
                {i.photo_urls.map((src, n) => (
                  <a key={n} href={src} target="_blank" rel="noreferrer">
                    <img
                      src={src}
                      alt={`Foto ${n + 1}`}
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
