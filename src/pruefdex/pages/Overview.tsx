import { Link } from 'react-router-dom';
import { useAppAuth } from '../../auth/AppAuthContext';
import { useOrg } from '../../components/OrgContext';
import { LoadGuard, useAsync } from '../../components/ui';
import { ErsteSchritte } from '../../components/ErsteSchritte';
import type { ErsteSchritteAdapter } from '../../lib/ersteSchritte';
import { VOR_ORT_PATH } from '../../pruefen/Scope';
import { fmtDate } from '../../lib/format';
import {
  fetchCustomers,
  fetchDevices,
  fetchInspectionMeta,
  type InspMeta,
} from '../api';
import { DueBadge, ResultBadge } from '../badges';
import { geraeteStand, lastInspectionByDevice, nameMap, type GeraeteStand } from '../labels';
import type { Customer, Device } from '../types';
import { Kachel } from '../../pruefen/DashListen';

interface OverviewData {
  /** ohne ausgesonderte */
  devices: Device[];
  /** Namen aller Geräte, auch ausgesonderter */
  namen: ReadonlyMap<string, string>;
  customers: Customer[];
  meta: InspMeta[];
}

/** „Erste Schritte“ für neue Betriebe: Geräte einlesen, App, erste Prüfung (PrüfDex hat im Dashboard keine Team-Seite) */
const START: ErsteSchritteAdapter = {
  stock: { what: 'Geräte', importTo: 'geraete/import', listTo: 'geraete', hint: 'Kunden werden mit angelegt' },
  first: {
    title: 'Erste Prüfung',
    text: 'In der App oder unter „Vor Ort“ im Browser — mit Messwerten, Uhrzeit und Prüfcode.',
    fieldTo: VOR_ORT_PATH,
    fieldLabel: 'Vor Ort',
  },
  teamTo: null,
};

export function Overview() {
  const { client } = useAppAuth();
  const { data: orgCtx } = useOrg();

  const state = useAsync<OverviewData>(async () => {
    const [alle, customers, meta] = await Promise.all([
      fetchDevices(client, { includeRetired: true }),
      fetchCustomers(client),
      fetchInspectionMeta(client),
    ]);
    // Ausgesonderte zählen nirgends mit, ihre letzten Prüfungen stehen aber mit Namen da
    return { devices: alle.filter((d) => !d.retired), namen: nameMap(alle), customers, meta };
  }, [client]);

  return (
    <>
      <h1>Übersicht</h1>
      {orgCtx && (
        <p className="muted" style={{ marginTop: -6 }}>
          {orgCtx.org.name} · Prüffristen im Blick — live aus der PrüfDex-App.
        </p>
      )}

      <LoadGuard state={state}>
        {({ devices, namen: devNames, customers, meta }) => {
          const custNames = nameMap(customers);
          const lastByDevice = lastInspectionByDevice(meta);
          const stand = (d: Device) => geraeteStand(d.next_due_date, lastByDevice.get(d.id)?.result);
          const mit = (s: GeraeteStand) => devices.filter((d) => stand(d) === s);
          const failed = mit('failed');
          const overdue = mit('overdue');
          const soon = mit('soon');
          // ohne Prüfung: jetzt fällig, also vor „bald fällig“ (Reihenfolge wie unter „Vor Ort“)
          const nie = mit('none');
          const now = Date.now();
          const dayMs = 24 * 60 * 60 * 1000;
          const insp30 = meta.filter(
            (i) => now - new Date(i.inspected_at).getTime() <= 30 * dayMs,
          );
          const failed30 = insp30.filter((i) => i.result === 'failed');
          const dueDevices = [...failed, ...overdue, ...nie, ...soon];
          const recent = meta.slice(0, 10);

          return (
            <>
              <ErsteSchritte adapter={START} stock={devices.length} first={meta.length > 0} />
              {/* leerer Betrieb: keine Reihe aus Nullen — dort führen die „Ersten Schritte“ weiter */}
              {(devices.length > 0 || customers.length > 0 || meta.length > 0) && (
                <div className="kpi-grid">
                  {failed.length > 0 && (
                    <Kachel zu="geraete?faellig=failed" name="Nicht bestanden" wert={failed.length} ton="rot">
                      Nachprüfung nötig
                    </Kachel>
                  )}
                  <Kachel zu="geraete?faellig=overdue" name="Überfällig" wert={overdue.length} ton={overdue.length > 0 ? 'rot' : undefined}>
                    Prüffrist überschritten
                  </Kachel>
                  <Kachel zu="geraete?faellig=soon" name="Bald fällig" wert={soon.length} ton={soon.length > 0 ? 'gelb' : undefined}>
                    innerhalb 1 Monat
                  </Kachel>
                  {nie.length > 0 && (
                    <Kachel zu="geraete?faellig=none" name="Noch nie geprüft" wert={nie.length} ton="gelb">
                      jetzt fällig
                    </Kachel>
                  )}
                  <Kachel zu="pruefungen" name="Prüfungen 30 Tage" wert={insp30.length}>
                    {failed30.length > 0 ? `davon ${failed30.length} nicht bestanden` : insp30.length > 0 ? 'alle bestanden' : 'noch keine'}
                  </Kachel>
                  <Kachel zu="geraete" name="Geräte" wert={devices.length}>
                    {customers.length} Kunden/Standorte
                  </Kachel>
                </div>
              )}

              {dueDevices.length > 0 && (
                <>
                  <div className="section-head">
                    <h2>Fällige Prüfungen</h2>
                    <Link to="geraete" className="small">
                      Alle Geräte →
                    </Link>
                  </div>
                  <div className="table-wrap pruef-liste">
                    <table>
                      <thead>
                        <tr>
                          <th>Gerät</th>
                          <th>Kunde/Standort</th>
                          <th>Letzte Prüfung</th>
                          <th>Nächste Prüfung</th>
                          <th className="st">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {dueDevices.slice(0, 10).map((d) => {
                          const last = lastByDevice.get(d.id);
                          return (
                            <tr key={d.id}>
                              <td>
                                <Link to={`geraete/${d.id}`}>{d.name}</Link>
                              </td>
                              <td className="wrap muted">
                                {d.customer_id
                                  ? (custNames.get(d.customer_id) ?? '—')
                                  : '—'}
                              </td>
                              <td>{last ? fmtDate(last.inspected_at) : '—'}</td>
                              <td>{d.next_due_date ? fmtDate(d.next_due_date) : '—'}</td>
                              <td>
                                <DueBadge status={stand(d)} />
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </>
              )}

              <div className="section-head">
                <h2>Letzte Prüfungen</h2>
                <Link to="pruefungen" className="small">
                  Alle Prüfungen →
                </Link>
              </div>
              {recent.length === 0 ? (
                <div className="card empty">
                  Noch keine Prüfungen dokumentiert. Sobald in der App geprüft wird,
                  erscheint hier alles live.
                </div>
              ) : (
                <div className="table-wrap pruef-liste">
                  <table>
                    <thead>
                      <tr>
                        <th>Datum</th>
                        <th>Gerät</th>
                        <th className="st">Ergebnis</th>
                      </tr>
                    </thead>
                    <tbody>
                      {recent.map((i) => (
                        <tr key={i.id}>
                          <td>
                            <Link to={`pruefungen/${i.id}`}>
                              {fmtDate(i.inspected_at)}
                            </Link>
                          </td>
                          <td className="wrap">{devNames.get(i.device_id) ?? '—'}</td>
                          <td>
                            <ResultBadge result={i.result} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          );
        }}
      </LoadGuard>
    </>
  );
}
