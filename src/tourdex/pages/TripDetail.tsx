import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAppAuth } from '../../auth/AppAuthContext';
import { LoadGuard, useAsync } from '../../components/ui';
import { fmtDate, fmtDateTime, fmtNum, gpsLabel } from '../../lib/format';
import { cancelTrip, deleteTrip, fetchTrip, fetchVehicles } from '../api';
import { TripDialog, type TripFormInitial } from '../dialogs';
import { CategoryBadge, ConfirmedBadge } from '../badges';
import { CATEGORY_LABELS, type TripData, type Vehicle } from '../types';
import { einheit, strecke } from '../land';
import { $t, $tj } from '../../i18n/index.ts';
import '../../i18n/de/td-pages.ts';

/** TripData → Vorbelegung für den Fahrt-Dialog. */
function toInitial(t: TripData): TripFormInitial {
  return {
    id: t.id,
    vehicleId: t.vehicleId,
    startAddress: t.start.address ?? '',
    endAddress: t.end.address ?? '',
    startTime: t.startTime,
    endTime: t.endTime,
    distanceKm: t.distanceKm,
    category: t.category,
    purpose: t.purpose ?? '',
    confirmed: t.confirmed,
  };
}

export function TripDetail() {
  const { id } = useParams<{ id: string }>();
  const { client, session } = useAppAuth();
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const state = useAsync<{ trip: TripData | null; vehicles: Vehicle[] }>(
    async () => {
      const [trip, vehicles] = await Promise.all([
        fetchTrip(client, id!),
        fetchVehicles(client),
      ]);
      return { trip, vehicles };
    },
    [client, id],
  );

  async function onDelete(t: TripData) {
    if (!session) return;
    if (t.confirmed) {
      const reason = window.prompt(
        $t('td.pages.TripDetail.bestaetigteFahrtenWerdenNicht'),
      );
      if (!reason?.trim()) return;
      setDeleting(true);
      try {
        await cancelTrip(client, t.id, reason);
        navigate('../fahrten');
      } catch (err) {
        alert(err instanceof Error ? err.message : String(err));
        setDeleting(false);
      }
      return;
    }
    if (
      !window.confirm(
        $t('td.pages.TripDetail.dieseFahrtWirklichLoeschen'),
      )
    ) {
      return;
    }
    setDeleting(true);
    try {
      await deleteTrip(client, session.user.id, t.id);
      navigate('../fahrten');
    } catch (err) {
      alert(err instanceof Error ? err.message : String(err));
      setDeleting(false);
    }
  }

  return (
    <LoadGuard state={state}>
      {({ trip: t, vehicles }) => {
        if (!t) {
          return <div className="error-box">{$t('td.pages.TripDetail.fahrtNichtGefunden')}</div>;
        }
        const vehicle = vehicles.find((v) => v.id === t.vehicleId);
        const durationMin =
          (new Date(t.endTime).getTime() - new Date(t.startTime).getTime()) / 60000;

        return (
          <>
            <p className="small" style={{ marginBottom: 4 }}>
              <Link to="../fahrten">{$t('td.pages.TripDetail.alleFahrten')}</Link>
            </p>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <h1 style={{ marginBottom: 0 }}>{$t('td.pages.TripDetail.fahrtAm')}{fmtDate(t.startTime)}</h1>
              <span className="row" style={{ gap: 8 }}>
                <CategoryBadge category={t.category} />
                <ConfirmedBadge confirmed={t.confirmed} />
              </span>
            </div>
            <p className="muted">
              {fmtDateTime(t.startTime)} – {fmtDateTime(t.endTime)}
              {t.manual ? $t('td.pages.TripDetail.manuellErfasst') : $t('td.pages.TripDetail.gpsErfasst')}
            </p>

            {t.canceled ? (
              <div className="error-box">
                {$t('td.pages.TripDetail.storniert')}{t.canceledAt ? $t('td.pages.TripDetail.am', { fmtDate: fmtDate(t.canceledAt) }) : ''}: {t.cancelReason ?? '—'}
              </div>
            ) : (
              <div className="row" style={{ gap: 8, marginBottom: 8 }}>
                <button className="btn ghost small" onClick={() => setEditing(true)}>
                  {$t('td.pages.TripDetail.bearbeiten')}
                </button>
                <button
                  className="btn ghost small"
                  disabled={deleting}
                  onClick={() => onDelete(t)}
                >
                  {t.confirmed ? $t('td.pages.TripDetail.stornieren') : $t('td.pages.TripDetail.loeschen')}
                </button>
              </div>
            )}

            <div className="kpi-grid">
              <div className="card">
                <div className="kpi-label">{$t('td.pages.TripDetail.strecke')}</div>
                <div>{`${fmtNum(strecke(t.distanceKm))} ${einheit()}`}</div>
                <div className="muted small">
                  {durationMin > 0 ? $t('td.pages.TripDetail.minFahrzeit', { fmtNum: fmtNum(durationMin) }) : ''}
                </div>
              </div>
              <div className="card">
                <div className="kpi-label">{$t('td.pages.TripDetail.fahrzeug')}</div>
                <div>{vehicle?.name ?? '—'}</div>
                <div className="muted small">{vehicle?.licensePlate ?? ''}</div>
              </div>
              <div className="card">
                <div className="kpi-label">{$t('td.pages.TripDetail.start')}</div>
                <div className="wrap">{t.start.address ?? '—'}</div>
                <div className="muted small">
                  {gpsLabel(t.start.latitude, t.start.longitude, null)}
                </div>
              </div>
              <div className="card">
                <div className="kpi-label">{$t('td.pages.TripDetail.ziel')}</div>
                <div className="wrap">{t.end.address ?? '—'}</div>
                <div className="muted small">
                  {gpsLabel(t.end.latitude, t.end.longitude, null)}
                </div>
              </div>
            </div>

            {t.purpose && (
              <>
                <div className="section-head">
                  <h2>{$t('td.pages.TripDetail.anlassZweck')}</h2>
                </div>
                <div className="card">{t.purpose}</div>
              </>
            )}

            {t.aiSuggestion && (
              <>
                <div className="section-head">
                  <h2>{$t('td.pages.TripDetail.kiVorschlag')}</h2>
                </div>
                <div className="card">
                  <div className="row" style={{ gap: 8 }}>
                    <CategoryBadge category={t.aiSuggestion.category} />
                    <span className="muted small">
                      {$tj('td.pages.TripDetail.konfidenz', { fmtNum: fmtNum(t.aiSuggestion.confidence * 100) })}
                    </span>
                  </div>
                  <p style={{ marginBottom: 0 }}>{t.aiSuggestion.reason}</p>
                  {t.aiSuggestion.purpose && (
                    <p className="muted small" style={{ marginBottom: 0 }}>
                      {$tj('td.pages.TripDetail.vorgeschlagenerZweck', { purpose: t.aiSuggestion.purpose })}
                    </p>
                  )}
                  {t.category !== t.aiSuggestion.category && (
                    <p className="muted small" style={{ marginBottom: 0 }}>
                      {$tj('td.pages.TripDetail.manuellGeaendertZu', { w: ' ', w2: CATEGORY_LABELS[t.category] ?? t.category })}
                    </p>
                  )}
                </div>
              </>
            )}

            <div className="section-head">
              <h2>{t.path && t.path.length > 0 ? $t('td.pages.TripDetail.gpsPfad') : $t('td.pages.TripDetail.erfassung')}</h2>
            </div>
            {!t.path || t.path.length === 0 ? (
              // Die App speichert seit der Speicher-Reparatur keinen Streckenverlauf mehr (AppContext withoutPath) —
              // „kein Pfad“ ist also der Normalfall und kein Fehler der Aufzeichnung.
              <div className="card muted">
                {t.manual
                  ? $t('td.pages.TripDetail.vonHandNachgetragenOhne')
                  : $t('td.pages.TripDetail.automatischPerGpsErfasst')}
              </div>
            ) : (
              <div className="card">
                {t.path.length === 1
                  ? $t('td.pages.TripDetail.einGpsPunkt')
                  : $t('td.pages.TripDetail.aufgezeichneteGpsPunkte', { n: t.path.length, '#': t.path.length })}
                <div className="muted small">
                  {$tj('td.pages.TripDetail.ersterPunktLetzterPunkt', { w: ' ', gpsLabel: gpsLabel(t.path[0].latitude, t.path[0].longitude, null), w2: ' ', gpsLabel2: gpsLabel(
                    t.path[t.path.length - 1].latitude,
                    t.path[t.path.length - 1].longitude,
                    null,
                  ) })}
                </div>
              </div>
            )}

            {editing && session && (
              <TripDialog
                client={client}
                userId={session.user.id}
                vehicles={vehicles}
                existing={toInitial(t)}
                onClose={() => setEditing(false)}
                onSaved={() => {
                  setEditing(false);
                  state.reload();
                }}
              />
            )}
          </>
        );
      }}
    </LoadGuard>
  );
}
