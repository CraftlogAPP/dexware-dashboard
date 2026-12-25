// „Vor Ort“ (KfzDex) — die beiden Erfassungen, Ablauf und Texte wie in der App:
//   UVV-Prüfung (src/screens/UvvCheckScreen.tsx): Checkliste nach DGUV Vorschrift 70 (jeder Punkt „i. O.“ ja/nein),
//     Prüfer, bei offenen Punkten die festgestellten Mängel. Alle Punkte i. O. = bestanden → die Frist des Fahrzeugs
//     startet neu (12 Monate).
//   Führerscheinkontrolle (src/screens/LicenseCheckScreen.tsx): Sichtprüfung bestätigen, Kontrolleur eintragen → die
//     Frist des Fahrers startet neu. Das freiwillige Führerscheinfoto gibt es nur in der App (bleibt dort auf dem Gerät).
// Datum ist immer der heutige Tag. Gespeichert wird erst auf dem Gerät, dann zum Server (queue.ts) — ein Funkloch
// kostet nichts, und ein zweiter Versuch legt nichts doppelt an (feste ID je Erfassung).
import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Check, CloudOff, TriangleAlert } from 'lucide-react';
import { LoadGuard, useAsync, useUnsavedGuard } from '../../components/ui';
import { fmtDate } from '../../lib/format';
import { newId } from '../../pruefen/data';
import { kontrolleAlleMonate, licenseDue } from '../due';
import { CHECK_ITEMS, VEHICLE_TYPE_LABEL, type Driver, type Vehicle } from '../types';
import { loadFleet, type KfzBackend } from './backend';
import { useKfz, useProofSync } from './context';
import { listProofs, submitProof, type SubmitOutcome } from './queue';
import { CHECKLISTE_HINWEIS } from '../recht';
import { UVV_INTERVAL_MONTHS, addMonths, allOk, buildLicenseRow, buildUvvRow, todayIso } from './rows';
import { withWaiting } from './wartend';
import { $t, $tj, $gebiet } from '../../i18n/index.ts';
import '../../i18n/de/kd.ts';

const POINT_IDS = CHECK_ITEMS.map((c) => c.id);
const day = (d: Date) => d.toLocaleDateString($gebiet('de-DE'), { day: '2-digit', month: '2-digit', year: 'numeric' });

// --- Name des Prüfers/Kontrolleurs: je Konto auf diesem Gerät gemerkt (nie der letzte Prüfer des Teams) ---------
const nameKey = (userId: string) => `dexware-kfzdex-pruefername:${userId}`;
function loadName(userId: string): string {
  try {
    return localStorage.getItem(nameKey(userId)) ?? '';
  } catch {
    return '';
  }
}
function saveName(userId: string, name: string): void {
  const n = name.trim();
  if (!n) return;
  try {
    localStorage.setItem(nameKey(userId), n);
  } catch {
    /* nur Komfort */
  }
}

// --- Angefangene UVV-Prüfung: Zwischenstand auf dem Gerät (lädt der Browser die Seite neu, ist nichts weg) -------
interface UvvDraft {
  id: string;
  date: string;
  checked: Record<string, boolean>;
  defects: string;
  inspector: string;
}
const draftKey = (userId: string, vehicleId: string) => `dexware-kfzdex-uvv-entwurf:${userId}:${vehicleId}`;
function readDraft(userId: string, vehicleId: string): UvvDraft | null {
  try {
    const d = JSON.parse(localStorage.getItem(draftKey(userId, vehicleId)) ?? 'null') as UvvDraft | null;
    // nur vom selben Tag — die Prüfung trägt das heutige Datum
    return d && d.date === todayIso() && typeof d.id === 'string' ? d : null;
  } catch {
    return null;
  }
}
function writeDraft(userId: string, vehicleId: string, d: UvvDraft | null): void {
  try {
    if (d) localStorage.setItem(draftKey(userId, vehicleId), JSON.stringify(d));
    else localStorage.removeItem(draftKey(userId, vehicleId));
  } catch {
    /* nur Komfort */
  }
}

/** Ist die angefangene Prüfung schon eingereiht oder gespeichert, wird sie weggeräumt: Fortgesetzt fehlte die nächste. */
async function fertigenEntwurfWegraeumen(be: KfzBackend, userId: string, vehicleId: string): Promise<void> {
  const d = readDraft(userId, vehicleId);
  if (d && (listProofs(userId).some((p) => p.key === d.id) || (await be.schonDa?.('uvv', d.id)))) writeDraft(userId, vehicleId, null);
}

function Back({ to, label }: { to: string; label: string }) {
  return (
    <Link to={to} className="ez-back">
      <ArrowLeft className="i" aria-hidden /> {label}
    </Link>
  );
}

// ================================================================ UVV-Prüfung
export function UvvPruefen() {
  const { id } = useParams();
  const { be, userId, base } = useKfz();
  const state = useAsync(async () => {
    const [fleet] = await Promise.all([loadFleet(be, userId), id ? fertigenEntwurfWegraeumen(be, userId, id) : null]);
    return fleet;
  }, [be, userId, id]);
  return (
    <div className="ez">
      <LoadGuard state={state}>
        {(fleet) => {
          const vehicle = fleet.vehicles.find((v) => v.id === id);
          if (!vehicle) {
            return (
              <>
                <Back to={base} label={$t('kd.vorOrt.Erfassen.fahrzeuge')} />
                <div className="error-box">{$t('kd.vorOrt.Erfassen.fahrzeugNichtGefundenGeloescht')}</div>
              </>
            );
          }
          return <UvvForm key={vehicle.id} vehicle={vehicle} />;
        }}
      </LoadGuard>
    </div>
  );
}

function UvvForm({ vehicle }: { vehicle: Vehicle }) {
  const { be, userId, orgId, base } = useKfz();
  const [draft] = useState(() => readDraft(userId, vehicle.id));
  // Feste ID je Erfassung: Ein wiederholter Versuch trifft dieselbe Zeile — nichts doppelt.
  const idRef = useRef(draft?.id ?? newId());
  const [checked, setChecked] = useState<Record<string, boolean>>(
    () => draft?.checked ?? Object.fromEntries(POINT_IDS.map((p) => [p, false])),
  );
  const [inspector, setInspector] = useState(() => draft?.inspector || loadName(userId));
  const [defects, setDefects] = useState(draft?.defects ?? '');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [done, setDone] = useState<{ outcome: SubmitOutcome; passed: boolean; date: string } | null>(null);

  const ok = allOk(POINT_IDS, checked);
  const count = POINT_IDS.filter((p) => checked[p]).length;
  const dirty = !done && (count > 0 || defects.trim() !== '');
  const [onDevice, setOnDevice] = useState(true);
  // Ab dem Einreihen wird kein Entwurf mehr geschrieben (sonst bliebe der einer schon gesendeten Prüfung zurück)
  const finishedRef = useRef(false);
  useEffect(() => {
    if (done || !dirty) return;
    const t = setTimeout(() => {
      if (finishedRef.current) return;
      writeDraft(userId, vehicle.id, { id: idRef.current, date: todayIso(), checked, defects, inspector });
      // Kontrolle: Liegt der Zwischenstand wirklich auf dem Gerät? Sonst beim Verlassen nachfragen.
      setOnDevice(readDraft(userId, vehicle.id) !== null);
    }, 300);
    return () => clearTimeout(t);
  }, [done, dirty, checked, defects, inspector, userId, vehicle.id]);
  useUnsavedGuard(dirty && !onDevice, $t('kd.vorOrt.Erfassen.dieEingabenDieserUvv'));

  const canSave = inspector.trim().length > 0;
  const save = async () => {
    if (saving || !canSave) return;
    setSaving(true);
    setSaveError(null);
    try {
      const date = todayIso();
      const row = buildUvvRow({ id: idRef.current, orgId, vehicleId: vehicle.id, date, inspector, pointIds: POINT_IDS, checked, defects });
      const entwurfWeg = () => {
        finishedRef.current = true;
        writeDraft(userId, vehicle.id, null);
      };
      const outcome = await submitProof(
        be,
        { key: row.id, kind: 'uvv', userId, label: vehicle.plate, row, createdAt: new Date().toISOString(), sent: false },
        entwurfWeg,
      );
      saveName(userId, inspector);
      // Nahm das Gerät den Nachweis nicht an, bleibt der Entwurf als letzte Sicherung, bis der Server ihn hat.
      if (outcome.proofOnServer) entwurfWeg();
      setDone({ outcome, passed: row.result === 'bestanden', date });
      window.scrollTo({ top: 0 });
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  if (done) {
    return (
      <Fertig
        proofKey={idRef.current}
        outcome={done.outcome}
        title={done.passed ? $t('kd.vorOrt.Erfassen.uvvBestanden') : $t('kd.vorOrt.Erfassen.pruefungDokumentiert')}
        subtitle={
          done.passed
            ? $t('kd.vorOrt.Erfassen.naechstePruefungFaelligAm', { plate: vehicle.plate, day: day(addMonths(done.date, UVV_INTERVAL_MONTHS)) })
            : $t('kd.vorOrt.Erfassen.maengelErfasstNachweisGespeicher', { plate: vehicle.plate })
        }
        kind="uvv"
        backTo={base}
      />
    );
  }

  return (
    <>
      <Back to={base} label={$t('kd.vorOrt.Erfassen.fahrzeuge')} />
      <h1>{$t('kd.vorOrt.Erfassen.uvvPruefung')}</h1>
      <div className="card pv-unit">
        <span className="muted small">{$t('kd.vorOrt.Erfassen.fahrzeug')}</span>
        <b>{vehicle.plate}</b>
        <span className="muted">{[vehicle.name, VEHICLE_TYPE_LABEL[vehicle.type]].filter(Boolean).join(' · ')}</span>
        <span className="muted small">{$t('kd.vorOrt.Erfassen.sichtUndFunktionspruefungPruefda')}{fmtDate(todayIso())}</span>
      </div>
      {draft && (
        <div className="info-box" style={{ marginTop: 12 }}>
          {$tj('kd.vorOrt.Erfassen.angefangenePruefungVonHeute', { w: ' ' })}
          <button
            type="button"
            className="btn ghost small"
            onClick={() => {
              writeDraft(userId, vehicle.id, null);
              window.location.reload();
            }}
          >
            {$t('kd.vorOrt.Erfassen.verwerfenUndNeuBeginnen')}
          </button>
        </div>
      )}

      <h2 className="ez-section" aria-live="polite">
        {$tj('kd.vorOrt.Erfassen.checkliste', { w: ' ' })}
        <span className={ok ? 'kf-ok' : 'muted'} data-testid="kf-tally">
          {$tj('kd.vorOrt.Erfassen.vonPunktenIO', { w: count, length: POINT_IDS.length, w2: ok ? ' ✓' : '' })}
        </span>
      </h2>
      <p className="muted small" style={{ marginTop: -4 }}>
        {$t('kd.vorOrt.Erfassen.jedenGeprueftenPunktAntippen')}
      </p>
      <p className="muted small">{CHECKLISTE_HINWEIS}</p>
      <ul className="pv-checks">
        {CHECK_ITEMS.map((item) => {
          const on = checked[item.id] === true;
          return (
            <li key={item.id}>
              <button
                type="button"
                role="switch"
                aria-checked={on}
                className={`kf-check${on ? ' on' : ''}`}
                onClick={() => setChecked((prev) => ({ ...prev, [item.id]: !on }))}
              >
                <span className="kf-check-text">{item.label}</span>
                <span className="kf-check-state">{on ? $t('kd.vorOrt.Erfassen.haekchenIO') : $t('kd.vorOrt.Erfassen.offen')}</span>
              </button>
            </li>
          );
        })}
      </ul>

      <label className="field" style={{ marginTop: 18 }}>
        {$t('kd.vorOrt.Erfassen.geprueftVonSachkundiger')}
        <input value={inspector} maxLength={80} autoComplete="name" placeholder={$t('kd.vorOrt.Erfassen.zBMaxHuber')} onChange={(e) => setInspector(e.target.value)} />
      </label>
      {!ok && (
        <label className="field">
          {$t('kd.vorOrt.Erfassen.festgestellteMaengel')}
          <textarea rows={3} value={defects} maxLength={2000} placeholder={$t('kd.vorOrt.Erfassen.zBReifenVorne')} onChange={(e) => setDefects(e.target.value)} />
        </label>
      )}

      {saveError && <div className="error-box">{$t('kd.vorOrt.Erfassen.pruefungNichtGespeichert')}{saveError}</div>}
      {!canSave && <p className="muted small">{$t('kd.vorOrt.Erfassen.bitteObenEintragenWer')}</p>}
      <button type="button" className={`btn ez-save${ok ? '' : ' ez-danger'}`} onClick={() => void save()} disabled={saving || !canSave}>
        <Check className="i" aria-hidden /> {saving ? $t('kd.vorOrt.Erfassen.speichern') : ok ? $t('kd.vorOrt.Erfassen.pruefungAbschliessenBestanden') : $t('kd.vorOrt.Erfassen.pruefungMitMaengelnSpeichern')}
      </button>
      <p className="muted small">
        {ok
          ? $t('kd.vorOrt.Erfassen.bestandenDieUvvFrist')
          : defects.trim()
            ? $t('kd.vorOrt.Erfassen.ergebnisMaengelFestgestelltDie')
            : $t('kd.vorOrt.Erfassen.ergebnisNichtBestandenDie')}{' '}
        {$t('kd.vorOrt.Erfassen.einGespeicherterNachweisLaesst')}
      </p>
    </>
  );
}

// ================================================================ Führerscheinkontrolle
export function Kontrolle() {
  const { id } = useParams();
  const { be, userId, base } = useKfz();
  const { waiting } = useProofSync();
  const state = useAsync(() => loadFleet(be, userId), [be, userId]);
  const back = `${base}/kontrollen`;
  return (
    <div className="ez">
      <LoadGuard state={state}>
        {(fleet) => {
          const driver = withWaiting(fleet, waiting).drivers.find((d) => d.id === id);
          if (!driver) {
            return (
              <>
                <Back to={back} label={$t('kd.vorOrt.Erfassen.fahrer')} />
                <div className="error-box">{$t('kd.vorOrt.Erfassen.fahrerNichtGefundenGeloescht')}</div>
              </>
            );
          }
          return <KontrolleForm key={driver.id} driver={driver} back={back} />;
        }}
      </LoadGuard>
    </div>
  );
}

function KontrolleForm({ driver, back }: { driver: Driver; back: string }) {
  const { be, userId, orgId } = useKfz();
  const idRef = useRef(newId());
  const [checkedBy, setCheckedBy] = useState(() => loadName(userId));
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [done, setDone] = useState<{ outcome: SubmitOutcome; date: string } | null>(null);
  // Stand beim Öffnen — nach dem Speichern zählt die neue Kontrolle schon mit, die Zeile soll aber die vorherige nennen.
  const [before] = useState(() => ({ last: driver.last_check, due: licenseDue(driver) }));

  const canSave = checkedBy.trim().length > 0;
  const confirm = async () => {
    if (saving || !canSave) return;
    setSaving(true);
    setSaveError(null);
    try {
      const date = todayIso();
      const row = buildLicenseRow({ id: idRef.current, orgId, driverId: driver.id, date, checkedBy });
      const outcome = await submitProof(be, { key: row.id, kind: 'license', userId, label: driver.name, row, createdAt: new Date().toISOString(), sent: false });
      saveName(userId, checkedBy);
      setDone({ outcome, date });
      window.scrollTo({ top: 0 });
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  if (done) {
    return (
      <Fertig
        proofKey={idRef.current}
        outcome={done.outcome}
        title={$t('kd.vorOrt.Erfassen.kontrolleDokumentiert')}
        subtitle={$t('kd.vorOrt.Erfassen.naechsteKontrolleFaelligAm', { name: driver.name, day: day(addMonths(done.date, driver.check_interval_months)) })}
        kind="license"
        backTo={back}
      />
    );
  }

  return (
    <>
      <Back to={back} label={$t('kd.vorOrt.Erfassen.fahrer')} />
      <h1>{$t('kd.vorOrt.Erfassen.fuehrerscheinkontrolle')}</h1>
      <div className="card pv-unit">
        <span className="muted small">{$t('kd.vorOrt.Erfassen.fahrerEiner')}</span>
        <b>{driver.name}</b>
        <span className="muted">
          {driver.license_classes ? $t('kd.vorOrt.Erfassen.fuehrerscheinklassen', { license_classes: driver.license_classes }) : ''}
          {kontrolleAlleMonate(driver.check_interval_months)}
        </span>
      </div>
      <div className="card" style={{ marginTop: 12 }}>
        <b>{$t('kd.vorOrt.Erfassen.sichtpruefung')}</b>
        <p className="muted" style={{ margin: '6px 0 0' }}>
          {$t('kd.vorOrt.Erfassen.lassDirDenOriginal')}
        </p>
        <p className="muted small" style={{ margin: '10px 0 0', fontWeight: 600 }}>
          {before.last
            ? $t('kd.vorOrt.Erfassen.letzteKontrolle', { fmtDate: fmtDate(before.last), w: before.due.dueDate ? $t('kd.vorOrt.Erfassen.faellig', { day: day(before.due.dueDate) }) : '' })
            : $t('kd.vorOrt.Erfassen.nochKeineKontrolleDokumentiert')}
        </p>
      </div>
      <p className="muted small" style={{ marginTop: 12 }}>
        {$tj('kd.vorOrt.Erfassen.kontrolldatumIstHeuteEin', { fmtDate: fmtDate(todayIso()) })}
      </p>

      <label className="field" style={{ marginTop: 14 }}>
        {$t('kd.vorOrt.Erfassen.kontrolliertVon')}
        <input value={checkedBy} maxLength={80} autoComplete="name" placeholder={$t('kd.vorOrt.Erfassen.zBMaxMustermann')} onChange={(e) => setCheckedBy(e.target.value)} />
      </label>
      {saveError && <div className="error-box">{$t('kd.vorOrt.Erfassen.kontrolleNichtGespeichert')}{saveError}</div>}
      <button type="button" className="btn ez-save" onClick={() => void confirm()} disabled={saving || !canSave}>
        <Check className="i" aria-hidden /> {saving ? $t('kd.vorOrt.Erfassen.speichern') : $t('kd.vorOrt.Erfassen.fuehrerscheinGesehenKontrolleBes')}
      </button>
      <p className="muted small">{$t('kd.vorOrt.Erfassen.dieFristDesFahrers')}</p>
    </>
  );
}

// ================================================================ Nach dem Speichern
/** Ehrliche Bestätigung: Was ist wo gespeichert? Aktualisiert sich, wenn das Netz zurückkommt. */
function Fertig({
  proofKey,
  outcome,
  title,
  subtitle,
  kind,
  backTo,
}: {
  proofKey: string;
  outcome: SubmitOutcome;
  title: string;
  subtitle: string;
  kind: 'uvv' | 'license';
  backTo: string;
}) {
  const { waiting } = useProofSync();
  const queued = outcome.result !== 'synced';
  const still = waiting.find((p) => p.key === proofKey);
  const stillWaiting = queued && !!still;
  const rejected = stillWaiting ? (still.lastError ?? null) : null;
  const proofOnServer = !stillWaiting || still.sent;
  const waitIcon = stillWaiting && !proofOnServer;
  const uvv = kind === 'uvv';

  return (
    <div className="ez ez-done">
      <div className={`ez-done-icon${waitIcon || rejected ? ' wait' : ''}`} aria-hidden>
        {waitIcon ? <CloudOff /> : rejected ? <TriangleAlert /> : <Check />}
      </div>
      <h1>{waitIcon ? $t('kd.vorOrt.Erfassen.aufDemGeraetGesichert') : rejected && !proofOnServer ? $t('kd.vorOrt.Erfassen.nochNichtAufDem') : title}</h1>
      <p className="muted">{subtitle}</p>

      {rejected ? (
        <div className="error-box" style={{ textAlign: 'left' }}>
          <TriangleAlert className="i" aria-hidden />{' '}
          {proofOnServer
            ? uvv
              ? $t('kd.vorOrt.Erfassen.dieUvvPruefungIst', { rejected })
              : $t('kd.vorOrt.Erfassen.dieKontrolleIstGespeichert', { rejected })
            : $t('kd.vorOrt.Erfassen.vomServerNichtAngenommen', { rejected })}
          <br />
          {$t('kd.vorOrt.Erfassen.allesLiegtAufDiesem')}
        </div>
      ) : stillWaiting ? (
        <div className="info-box" style={{ textAlign: 'left' }}>
          {proofOnServer ? (
            uvv ? $t('kd.vorOrt.Erfassen.dieUvvPruefungIst2') : $t('kd.vorOrt.Erfassen.dieKontrolleIstUebertragen')
          ) : outcome.onDevice ? (
            uvv
              ? $t('kd.vorOrt.Erfassen.geradeKeineVerbindungDie')
              : $t('kd.vorOrt.Erfassen.geradeKeineVerbindungDie2')
          ) : (
            <>
              {$t('kd.vorOrt.Erfassen.geradeKeineVerbindungUnd')}
              <b> {uvv ? $t('kd.vorOrt.Erfassen.bitteDieseSeiteOffen') : $t('kd.vorOrt.Erfassen.bitteDieseSeiteOffen2')}</b>
            </>
          )}
        </div>
      ) : (
        <p>{$t('kd.vorOrt.Erfassen.nachweisGespeichertMitDatum')}</p>
      )}

      <div className="ez-actions">
        <Link to={backTo} className="btn ez-big">
          {$t('kd.vorOrt.Erfassen.fertig')}
        </Link>
      </div>
    </div>
  );
}
