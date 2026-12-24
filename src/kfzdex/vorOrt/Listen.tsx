// „Vor Ort“ (KfzDex) — die beiden Listen: Fahrzeuge mit UVV-Fälligkeit und Fahrer mit Fälligkeit der
// Führerscheinkontrolle. Antippen → Prüfung bzw. Kontrolle erfassen. Dringendes steht oben.
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, CloudOff, Search, Smartphone } from 'lucide-react';
import { Modal } from '../../components/form';
import { LoadGuard, useAsync, useLiveRefresh } from '../../components/ui';
import { fmtDate } from '../../lib/format';
import { dueLabel } from '../badges';
import { dueStatusText, istRot, licenseDue, uvvDue, type DueInfo, type DueStatus, kontrolleAlleMonate } from '../due';
import { VEHICLE_TYPE_LABEL } from '../types';
import { loadFleet } from './backend';
import { useKfz, useProofSync } from './context';
import { emitProofsChanged, removeProof, type Proof } from './queue';
import { withWaiting } from './wartend';
import { $t, $gebiet, $modulText } from '../../i18n/index.ts';
import '../../i18n/de/kd.ts';

const BADGE: Record<Exclude<DueStatus, 'befund'>, { cls: string; label: string }> = {
  overdue: { cls: 'badge red', get label() { return $t('kd.vorOrt.Listen.ueberfaellig'); } },
  missing: { cls: 'badge amber', get label() { return $t('kd.vorOrt.Listen.nochNie'); } },
  soon: { cls: 'badge amber', get label() { return $t('kd.vorOrt.Listen.baldFaellig'); } },
  ok: { cls: 'badge green', get label() { return $t('kd.vorOrt.Listen.gueltig'); } },
};
const badge = (due: DueInfo) => (due.status === 'befund' ? { cls: 'badge red', label: dueStatusText(due) } : BADGE[due.status]);
/** Reihenfolge in den Listen: Dringendes zuerst. */
const ORDER: Record<DueStatus, number> = { befund: 0, overdue: 1, missing: 2, soon: 3, ok: 4 };

const day = (d: Date) => d.toLocaleDateString($gebiet('de-DE'), { day: '2-digit', month: '2-digit', year: 'numeric' });

/**
 * Eine Zeile: „bis wann gilt es / wann muss ich wieder?“ — wortgleich zur App (src/lib/due.ts → dueLabel).
 */
function dueLine(due: DueInfo, kind: 'uvv' | 'license'): string {
  if (due.status === 'befund') return dueLabel(due);
  if (due.status === 'missing' || !due.dueDate) return kind === 'uvv' ? $t('kd.vorOrt.Listen.nochKeineUvvPruefung') : $t('kd.vorOrt.Listen.nochKeineKontrolleJetzt');
  const date = day(due.dueDate);
  if (due.status === 'overdue') {
    const d = Math.abs(due.days ?? 0);
    if (d === 0) return $t('kd.vorOrt.Listen.heuteFaelligSeit', { date });
    return d === 1 ? $t('kd.vorOrt.Listen.ueberfaelligSeit1Tag', { date }) : $t('kd.vorOrt.Listen.ueberfaelligSeitTagenWar', { d, date, '#': d });
  }
  if (due.status === 'soon') {
    const d = due.days ?? 0;
    if (d === 0) return $t('kd.vorOrt.Listen.heuteFaelligAm', { date });
    return d === 1 ? $t('kd.vorOrt.Listen.faelligIn1Tag', { date }) : $t('kd.vorOrt.Listen.faelligInTagenAm', { d, date, '#': d });
  }
  return kind === 'uvv' ? $t('kd.vorOrt.Listen.naechsteUvvPruefungFaellig', { date }) : $t('kd.vorOrt.Listen.naechsteKontrolleFaelligAm', { date });
}

/** Fuhrpark laden (mit gemerktem Stand fürs Funkloch) und nach dem Nachsenden auffrischen. */
function useFleetList() {
  const { be, userId } = useKfz();
  const state = useAsync(() => loadFleet(be, userId), [be, userId]);
  useLiveRefresh([state.refresh], 60000);
  const sync = useProofSync();
  const count = sync.waiting.length;
  const last = useRef(0);
  useEffect(() => {
    const fewer = count < last.current;
    last.current = count;
    if (fewer) state.refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count]);
  return { state, ...sync };
}

const $OFFLINE = () => $t('kd.vorOrt.Listen.keineVerbindungStandVom');
let OFFLINE = $OFFLINE();
$modulText(() => (OFFLINE = $OFFLINE()));

export function Fahrzeuge() {
  const { base } = useKfz();
  const { state, waiting, sending, sendNow } = useFleetList();
  const [query, setQuery] = useState('');
  const waitingIds = new Set(waiting.filter((p) => p.kind === 'uvv').map((p) => (p.row as { vehicle_id: string }).vehicle_id));

  return (
    <div className="ez">
      <h1>{$t('kd.vorOrt.Listen.fahrzeuge')}</h1>
      <p className="muted" style={{ marginTop: -6 }}>
        {$t('kd.vorOrt.Listen.fahrzeugAntippenUndDie')}
      </p>

      <Wartend waiting={waiting} sending={sending} sendNow={sendNow} />

      <LoadGuard state={state}>
        {(fleet) => {
          const vehicles = withWaiting(fleet, waiting).vehicles;
          if (vehicles.length === 0) {
            return (
              <div className="card empty">
                {$t('kd.vorOrt.Listen.nochKeinFahrzeugIm')}<Link to={`${base}/fahrzeuge`}>{$t('kd.vorOrt.Listen.fahrzeugAnlegen')}</Link>{$t('kd.vorOrt.Listen.danachKannstDuHier')}
              </div>
            );
          }
          const q = query.trim().toLowerCase();
          const shown = vehicles
            .filter((v) => !q || [v.plate, v.name, VEHICLE_TYPE_LABEL[v.type]].some((s) => (s ?? '').toLowerCase().includes(q)))
            .map((v) => ({ v, due: uvvDue(v) }))
            .sort((a, b) => ORDER[a.due.status] - ORDER[b.due.status] || a.v.plate.localeCompare(b.v.plate, $gebiet('de'), { numeric: true }));
          return (
            <>
              {fleet.offline && <div className="info-box">{OFFLINE}</div>}
              {vehicles.length >= 6 && (
                <label className="ez-search">
                  <Search className="i" aria-hidden />
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={$t('kd.vorOrt.Listen.kennzeichenOderBezeichnungSuchen')}
                    aria-label={$t('kd.vorOrt.Listen.fahrzeugSuchen')}
                  />
                </label>
              )}
              {shown.length === 0 ? (
                <div className="card empty">{$t('kd.vorOrt.Listen.keineTreffer')}</div>
              ) : (
                <ul className="ez-list">
                  {shown.map(({ v, due }) => (
                    <li key={v.id}>
                      <Link to={`${base}/uvv/${v.id}`} className="ez-prop" data-testid="kf-vehicle">
                        <span className="ez-prop-text">
                          <b>{v.plate}</b>
                          <span className="muted">{[v.name, VEHICLE_TYPE_LABEL[v.type]].filter(Boolean).join(' · ')}</span>
                          <span className={istRot(due) ? 'pv-bad' : 'muted'}>{dueLine(due, 'uvv')}</span>
                        </span>
                        <span className="ez-prop-side">
                          {waitingIds.has(v.id) && <span className="badge amber">{$t('kd.vorOrt.Listen.wartetAufNetz')}</span>}
                          <span className={badge(due).cls}>{badge(due).label}</span>
                          <ChevronRight className="i" aria-hidden />
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
              <p className="small" style={{ marginTop: 16 }}>
                <Link to={`${base}/fahrzeuge`}>{$t('kd.vorOrt.Listen.fahrzeugeVerwaltenAnlegenBearbei')}</Link>
              </p>
            </>
          );
        }}
      </LoadGuard>

      <details className="ez-home">
        <summary>
          <Smartphone className="i" aria-hidden />{$t('kd.vorOrt.Listen.wieEineAppAuf')}
        </summary>
        <p>
          <b>{$t('kd.vorOrt.Listen.iphoneSafari')}</b>{$t('kd.vorOrt.Listen.untenAufTeilenTippen')}
          <br />
          <b>{$t('kd.vorOrt.Listen.androidChrome')}</b>{$t('kd.vorOrt.Listen.obenRechtsAufZum')}
        </p>
        <p className="muted small">
          {$t('kd.vorOrt.Listen.dasSymbolOeffnetDirekt')}
        </p>
      </details>
    </div>
  );
}

export function FahrerListe() {
  const { base } = useKfz();
  const { state, waiting, sending, sendNow } = useFleetList();
  const [query, setQuery] = useState('');
  const waitingIds = new Set(waiting.filter((p) => p.kind === 'license').map((p) => (p.row as { driver_id: string }).driver_id));

  return (
    <div className="ez">
      <h1>{$t('kd.vorOrt.Listen.fahrer')}</h1>
      <p className="muted" style={{ marginTop: -6 }}>
        {$t('kd.vorOrt.Listen.fahrerAntippenDenOriginal')}
      </p>

      <Wartend waiting={waiting} sending={sending} sendNow={sendNow} />

      <LoadGuard state={state}>
        {(fleet) => {
          const drivers = withWaiting(fleet, waiting).drivers;
          if (drivers.length === 0) {
            return (
              <div className="card empty">
                {$t('kd.vorOrt.Listen.nochKeinFahrerAngelegt')}<Link to={`${base}/fahrer`}>{$t('kd.vorOrt.Listen.fahrerAnlegen')}</Link>{$t('kd.vorOrt.Listen.danachKannstDuHier2')}
              </div>
            );
          }
          const q = query.trim().toLowerCase();
          const shown = drivers
            .filter((d) => !q || d.name.toLowerCase().includes(q))
            .map((d) => ({ d, due: licenseDue(d) }))
            // aktive zuerst, darin Dringendes oben; inaktive (keine Kontrollen fällig) am Ende
            .sort(
              (a, b) =>
                Number(b.d.active) - Number(a.d.active) ||
                ORDER[a.due.status] - ORDER[b.due.status] ||
                a.d.name.localeCompare(b.d.name, $gebiet('de'), { numeric: true }),
            );
          return (
            <>
              {fleet.offline && <div className="info-box">{OFFLINE}</div>}
              {drivers.length >= 6 && (
                <label className="ez-search">
                  <Search className="i" aria-hidden />
                  <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={$t('kd.vorOrt.Listen.fahrerSuchen')} aria-label={$t('kd.vorOrt.Listen.fahrerSuchen')} />
                </label>
              )}
              {shown.length === 0 ? (
                <div className="card empty">{$t('kd.vorOrt.Listen.keineTreffer')}</div>
              ) : (
                <ul className="ez-list">
                  {shown.map(({ d, due }) => (
                    <li key={d.id}>
                      <Link to={`${base}/kontrolle/${d.id}`} className="ez-prop" data-testid="kf-driver">
                        <span className="ez-prop-text">
                          <b>{d.name}</b>
                          <span className="muted">
                            {d.license_classes ? $t('kd.vorOrt.Listen.klassen', { license_classes: d.license_classes }) : ''}
                            {kontrolleAlleMonate(d.check_interval_months)}
                          </span>
                          {d.active ? (
                            <span className={due.status === 'overdue' ? 'pv-bad' : 'muted'}>{dueLine(due, 'license')}</span>
                          ) : (
                            <span className="muted">
                              {d.last_check ? $t('kd.vorOrt.Listen.inaktivKeineKontrollenFaellig', { fmtDate: fmtDate(d.last_check) }) : $t('kd.vorOrt.Listen.inaktivKeineKontrollenFaellig2')}
                            </span>
                          )}
                        </span>
                        <span className="ez-prop-side">
                          {waitingIds.has(d.id) && <span className="badge amber">{$t('kd.vorOrt.Listen.wartetAufNetz')}</span>}
                          {d.active ? <span className={badge(due).cls}>{badge(due).label}</span> : <span className="badge">{$t('kd.vorOrt.Listen.inaktiv')}</span>}
                          <ChevronRight className="i" aria-hidden />
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
              <p className="small" style={{ marginTop: 16 }}>
                <Link to={`${base}/fahrer`}>{$t('kd.vorOrt.Listen.fahrerVerwaltenAnlegenBearbeiten')}</Link>
              </p>
            </>
          );
        }}
      </LoadGuard>
    </div>
  );
}

const what = (p: Proof) => (p.kind === 'uvv' ? $t('kd.vorOrt.Listen.uvvPruefung') : $t('kd.vorOrt.Listen.fuehrerscheinkontrolle'));

/** Kasten „wartet auf die Übertragung“: Nachweise, die noch nicht (ganz) auf dem Server sind. */
export function Wartend({ waiting, sending, sendNow }: { waiting: Proof[]; sending: boolean; sendNow: () => void }) {
  const { userId } = useKfz();
  const [discard, setDiscard] = useState<Proof | null>(null);
  if (waiting.length === 0) return null;
  return (
    <div className="ez-pending" role="status">
      <div className="ez-pending-head">
        <CloudOff className="i" aria-hidden />
        <b>{waiting.length === 1 ? $t('kd.vorOrt.Listen.t1NachweisWartetAuf') : $t('kd.vorOrt.Listen.nachweiseWartenAufDie', { length: waiting.length, '#': waiting.length })}</b>
      </div>
      <p className="small">
        {$t('kd.vorOrt.Listen.sicherAufDiesemGeraet')}
      </p>
      <ul>
        {waiting.map((p) => (
          <li key={p.key}>
            <span>
              {what(p)} · {p.label} · {fmtDate(p.row.date)}
              {p.sent && (
                <span className="muted small" style={{ display: 'block' }}>
                  {$t('kd.vorOrt.Listen.derNachweisIstUebertragen')}
                </span>
              )}
              {p.lastError && <span className="ez-pending-err">{$t('kd.vorOrt.Listen.vomServerNichtAngenommen')}{p.lastError}</span>}
            </span>
            {p.lastError && (
              <button type="button" className="btn ghost small" onClick={() => setDiscard(p)}>
                {$t('kd.vorOrt.Listen.verwerfen')}
              </button>
            )}
          </li>
        ))}
      </ul>
      <button type="button" className="btn small" onClick={sendNow} disabled={sending}>
        {sending ? $t('kd.vorOrt.Listen.sendet') : $t('kd.vorOrt.Listen.jetztSenden')}
      </button>

      {discard && (
        <Modal title={$t('kd.vorOrt.Listen.verwerfen2')} onClose={() => setDiscard(null)} dirty={false}>
          <p>
            {what(discard)} · {discard.label} · {fmtDate(discard.row.date)}
          </p>
          <p className="muted">
            {discard.sent
              ? $t('kd.vorOrt.Listen.derNachweisSelbstIst')
              : $t('kd.vorOrt.Listen.derServerHatDiesen')}
          </p>
          <div className="row" style={{ justifyContent: 'flex-end', marginTop: 16 }}>
            <button type="button" className="btn ghost" onClick={() => setDiscard(null)}>
              {$t('kd.vorOrt.Listen.behalten')}
            </button>
            <button
              type="button"
              className="btn ez-danger"
              onClick={() => {
                removeProof(userId, discard.key);
                emitProofsChanged();
                setDiscard(null);
              }}
            >
              {$t('kd.vorOrt.Listen.endgueltigVerwerfen')}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
