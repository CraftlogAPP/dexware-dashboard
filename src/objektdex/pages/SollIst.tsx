// Soll/Ist je Objekt und Monat (Datenbank: soll_ist). Laufender Monat zählt bis heute.
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { LoadGuard, useAsync } from '../../components/ui';
import { useOd } from '../context';
import { alsTurnus, fehlendeTermine, quoteProzent } from '../heute';
import { SollIstBadge } from '../parts';
import { abfuhrTagZu, addMonths, cadenceText, formatTagKurz, lastOfMonth, todayBerlin, type Day } from '../turnus';
import type { OdService } from '../types';
import { $t, $tj, $gebiet } from '../../i18n/index.ts';
import { useAusAdresse } from '../../lib/ausAdresse';
import '../../i18n/de/od-pages.ts';

/** So viele fehlende Tage stehen einzeln da, der Rest als „+ n“ */
const HOECHSTENS = 8;

/** „Nicht erledigt: 03.12., 10.12. · heute fällig“ */
function Fehlt({ tage, heute, leistung }: { tage: Day[] | null; heute: Day; leistung: OdService | undefined }) {
  if (!tage?.length) return null;
  // feste Termine: bis zum Abfuhrtag ist das Rausstellen noch offen, nicht versäumt
  const nochOffen = (d: Day) => (leistung ? abfuhrTagZu(alsTurnus(leistung), d) : d) >= heute;
  const vorher = tage.filter((d) => !nochOffen(d));
  const rest = vorher.length - HOECHSTENS;
  const liste = vorher.slice(0, HOECHSTENS).map(formatTagKurz).join(', ') + (rest > 0 ? ` + ${rest}` : '');
  return (
    <div className="small od-fehlt">
      {vorher.length > 0 && <span>{$t('od.pages.SollIst.nichtErledigt', { tage: liste })}</span>}
      {tage.some(nochOffen) && <span className="muted">{$t('od.pages.Overview.heuteFaellig')}</span>}
    </div>
  );
}

export function SollIst() {
  const { data, base } = useOd();
  const [params] = useSearchParams();
  const today = todayBerlin();
  const [month, setMonth] = useState(today.slice(0, 7));
  const [propertyId, setPropertyId] = useAusAdresse(params.get('objekt') ?? '');
  const from = `${month}-01`;
  const to = lastOfMonth(from) < today ? lastOfMonth(from) : today;
  const future = from > today;

  const state = useAsync(async () => {
    const props = (await data.listProperties()).filter((p) => p.active || p.id === propertyId);
    const chosen = propertyId ? props.filter((p) => p.id === propertyId) : props;
    const services = await data.listServices();
    const rows = future ? [] : await Promise.all(chosen.map((p) => data.sollIst(p.id, from, to)));
    return { props, chosen, rows, services };
  }, [data, from, to, propertyId, future]);

  // Fehlt etwas, die Einsätze des Monats dazu holen und die Tage nennen. Klappt das nicht, bleiben einfach die Zahlen.
  const geladen = state.data;
  const luecke = !!geladen?.rows.some((r) => r.some((x) => x.soll != null && x.ist < x.soll));
  const einsaetze = useAsync(async () => (luecke ? { von: from, bis: to, ops: await data.listOperations({ from, to, propertyId: propertyId || undefined }) } : null), [data, geladen, luecke]);
  const ops = einsaetze.data?.von === from && einsaetze.data.bis === to ? einsaetze.data.ops : null;

  const monthOptions = Array.from({ length: 13 }, (_, i) => addMonths(`${today.slice(0, 7)}-01`, -i).slice(0, 7));

  return (
    <>
      <h1>{$t('od.pages.SollIst.sollIst')}</h1>
      <p className="muted" style={{ marginTop: -6 }}>
        {$t('od.pages.SollIst.wieOftWarEine')}
      </p>
      <div className="card od-filter">
        <label className="field">
          {$t('od.pages.SollIst.monat')}
          <select value={month} onChange={(e) => setMonth(e.target.value)}>
            {monthOptions.map((m) => (
              <option key={m} value={m}>
                {new Date(`${m}-15T12:00:00Z`).toLocaleDateString($gebiet('de-DE'), { month: 'long', year: 'numeric', timeZone: 'Europe/Berlin' })}
                {m === today.slice(0, 7) ? $t('od.pages.SollIst.bisHeute') : ''}
              </option>
            ))}
          </select>
        </label>
        <LoadGuard state={state}>
          {({ props }) => (
            <label className="field">
              {$t('od.pages.SollIst.objekt')}
              <select value={propertyId} onChange={(e) => setPropertyId(e.target.value)}>
                <option value="">{$t('od.pages.SollIst.alleAktivenObjekte')}</option>
                {props.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
          )}
        </LoadGuard>
      </div>
      <LoadGuard state={state}>
        {({ chosen, rows, services }) =>
          chosen.length === 0 ? (
            // Leerzustand mit Weg statt leerer Seite (Qualitätsrunde 01.12.2026)
            <div className="card empty">
              {$tj('od.pages.SollIst.nochKeineAktivenObjekte', { w: ' ' })}
              <Link to={`${base}/objekte`}>{$t('od.pages.SollIst.zuDenObjekten')}</Link>
            </div>
          ) : (
          <div className="od-sollist-grid">
            {chosen.map((p, i) => {
              const r = rows[i] ?? [];
              const soll = r.reduce((a, x) => a + (x.soll ?? 0), 0);
              const ist = r.reduce((a, x) => a + (x.soll == null ? 0 : Math.min(x.ist, x.soll)), 0);
              const pct = quoteProzent(ist, soll);
              return (
                <div key={p.id} className="card od-sollist-card">
                  <div className="section-head" style={{ marginTop: 0 }}>
                    <h2 style={{ margin: 0 }}>
                      <Link to={`${base}/objekte/${p.id}`}>{p.name}</Link>
                    </h2>
                    <div className="spacer" />
                    {pct != null && <span className={pct >= 100 ? 'badge green' : pct >= 75 ? 'badge amber' : 'badge red'}>{$t('od.pages.SollIst.erfuelltProzent', { pct })}</span>}
                  </div>
                  {r.length === 0 ? (
                    <p className="muted">{$t('od.pages.SollIst.keineLeistungenInDiesem')}</p>
                  ) : (
                    <table className="od-sollist">
                      <tbody>
                        {r.map((x) => {
                          const sv = services.find((s) => s.id === x.service_id);
                          return (
                            <tr key={x.service_id}>
                              <td className="wrap">
                                <b>{x.name}</b>
                                <div className="muted small">{sv ? cadenceText({ cadence: sv.cadence, weekdays: sv.weekdays, monthDay: sv.month_day, monthInterval: sv.month_interval, startOn: sv.start_on }) : ''}</div>
                                {ops && <Fehlt tage={fehlendeTermine(x, sv, ops, from, to)} heute={today} leistung={sv} />}
                              </td>
                              <td style={{ textAlign: 'right' }}>
                                <SollIstBadge soll={x.soll} ist={x.ist} />
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                </div>
              );
            })}
          </div>
          )
        }
      </LoadGuard>
    </>
  );
}
