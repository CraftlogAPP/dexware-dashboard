// Einsätze: Filter Objekt/Zeitraum/Person, Fotos, Prüfcode; storniert sichtbar. Storno nur Inhaber (cancel_operation).
// Einsätze sind unveränderlich — es gibt bewusst kein „Bearbeiten“ und kein „Nachtragen“ im Dashboard.
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ExcelButton } from '../../components/ExcelButton';
import { FormDialog, s, type FormValues } from '../../components/form';
import { LoadGuard, useAsync, useLiveRefresh } from '../../components/ui';
import { useAusAdresse } from '../../lib/ausAdresse';
import { downloadXlsx, ExportNotice } from '../../lib/xlsx';
import { useOd } from '../context';
import { einsatzDateiname, einsatzSheets, exportZone } from '../exportEinsaetze';
import { gpsAngaben, istWeitWeg } from '../gpsOrt';
import { einsaetzeMitMangel, nurMangel, ohneLeistung } from '../nachweisRegeln';
import { fmtDayLong, fmtTimeB, PhotoButton } from '../parts';
import { addDays, datumsMuster, dayOf, formatDay, parseDay, todayBerlin } from '../turnus';
import type { OdOperation } from '../types';
import { $t, $tj } from '../../i18n/index.ts';
import '../../i18n/de/od-pages.ts';

export function Operations() {
  const { data, role, orgName } = useOd();
  const [params] = useSearchParams();
  const today = todayBerlin();
  const [propertyId, setPropertyId] = useAusAdresse(params.get('objekt') ?? '');
  const [from, setFrom] = useState(formatDay(addDays(today, -13)));
  const [to, setTo] = useState(formatDay(today));
  const [person, setPerson] = useState('');
  const [canceling, setCanceling] = useState<OdOperation | null>(null);
  const fromDay = parseDay(from);
  const toDay = parseDay(to);
  const rangeOk = !!fromDay && !!toDay && fromDay <= toDay;

  const propsState = useAsync(() => data.listProperties(), [data]);
  const state = useAsync(
    async () => {
      if (!rangeOk) return { ops: [] as OdOperation[], mitMangel: new Set<string>(), maengelFehler: '' };
      let maengelFehler = '';
      const [ops, defects] = await Promise.all([
        data.listOperations({ from: fromDay!, to: toDay!, propertyId: propertyId || undefined }),
        // Fehlen nur die Mängel, bleibt die Liste stehen. Ein Eintrag ohne Leistung heißt dann „Ohne Leistung“, denn was er war, ist gerade offen.
        data.listDefects().catch((e: unknown) => {
          maengelFehler = e instanceof Error ? e.message : String(e);
          return null;
        }),
      ]);
      return { ops, mitMangel: defects && einsaetzeMitMangel(defects), maengelFehler };
    },
    [data, fromDay, toDay, propertyId, rangeOk],
  );
  useLiveRefresh([state.refresh]);

  /** Excel-Liste zum Abrechnen: dieselben Filter wie die Liste (Objekt, Zeitraum, Person), vollständig neu geladen */
  async function exportExcel() {
    if (!rangeOk) throw new ExportNotice($t('od.pages.Operations.zeitraumBitteAlsTt', { muster: datumsMuster() }));
    const [ops, properties, defects] = await Promise.all([
      data.listOperations({ from: fromDay!, to: toDay!, propertyId: propertyId || undefined }),
      data.listProperties(),
      data.listDefects(),
    ]);
    const q = person.trim().toLowerCase();
    const list = q ? ops.filter((o) => (o.performer_name ?? '').toLowerCase().includes(q)) : ops;
    if (!list.length) throw new ExportNotice($t('od.pages.Operations.keineEinsaetzeImGewaehlten'));
    const sheets = einsatzSheets({ orgName, properties, ops: list, mitMangel: einsaetzeMitMangel(defects), from: fromDay!, to: toDay!, propertyId: propertyId || null, person });
    await downloadXlsx(einsatzDateiname(fromDay!, toDay!), sheets, { title: $t('od.pages.Operations.objektdexEinsatzliste'), creator: 'Dexware ObjektDex', timeZone: exportZone() });
  }

  async function onCancel(v: FormValues) {
    if (!canceling) return;
    await data.cancelOperation(canceling.id, s(v.reason));
    state.reload();
  }

  return (
    <>
      <div className="section-head od-kopf">
        <h1 style={{ margin: 0 }}>{$t('od.pages.Operations.einsaetze')}</h1>
        <ExcelButton
          onExport={exportExcel}
          title={$t('od.pages.Operations.einsaetzeMitDenGewaehlten')}
        />
      </div>
      <p className="muted" style={{ marginTop: -6 }}>
        {$t('od.pages.Operations.unveraenderlichesProtokollAusDer')}
      </p>
      <div className="card od-filter od-filter-zeitraum">
        <label className="field">
          {$t('od.pages.Operations.objekt')}
          <select value={propertyId} onChange={(e) => setPropertyId(e.target.value)}>
            <option value="">{$t('od.pages.Operations.alleObjekte')}</option>
            {(propsState.data ?? []).map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          {$t('od.pages.Operations.von')}
          <input value={from} onChange={(e) => setFrom(e.target.value)} placeholder={datumsMuster()} />
        </label>
        <label className="field">
          {$t('od.pages.Operations.bis')}
          <input value={to} onChange={(e) => setTo(e.target.value)} placeholder={datumsMuster()} />
        </label>
        <label className="field">
          {$t('od.pages.Operations.person')}
          <input type="search" value={person} onChange={(e) => setPerson(e.target.value)} placeholder={$t('od.pages.Operations.name')} />
        </label>
      </div>
      {!rangeOk && <div className="error-box">{$t('od.pages.Operations.zeitraumBitteAlsTt', { muster: datumsMuster() })}</div>}
      <LoadGuard state={state}>
        {({ ops, mitMangel, maengelFehler }) => {
          const names = new Map((propsState.data ?? []).map((p) => [p.id, p.name]));
          const q = person.trim().toLowerCase();
          const list = q ? ops.filter((o) => (o.performer_name ?? '').toLowerCase().includes(q)) : ops;
          if (!list.length) return <div className="card empty">{$t('od.pages.Operations.keineEinsaetzeImGewaehlten2')}</div>;
          // Wer nur einen Mangel gemeldet hat, steht in der Liste, zählt aber nicht als Einsatz (wie die App)
          const gezaehlt = list.filter((o) => !mitMangel || !nurMangel(o, mitMangel));
          const days: string[] = [];
          for (const o of list) {
            const d = dayOf(o.started_at);
            if (!days.includes(d)) days.push(d);
          }
          return (
            <>
              <p className="muted small">
                {$tj('od.pages.Operations.einsaetze2', { length: gezaehlt.filter((o) => !o.canceled).length })}{gezaehlt.some((o) => o.canceled) ? $t('od.pages.Operations.storniert', { length: gezaehlt.filter((o) => o.canceled).length }) : ''}
              </p>
              {!mitMangel && list.some(ohneLeistung) && <div className="info-box">{maengelFehler}</div>}
              {/* Eine Tabelle für alle Tage: gleiche Spalten überall, der Tag steht als Zwischenzeile */}
              <div className="table-wrap">
                <table className="od-ops od-einsaetze">
                  <thead>
                    <tr>
                      <th>{$t('od.pages.Operations.zeit')}</th>
                      <th>{$t('od.pages.Operations.objekt')}</th>
                      <th>{$t('od.pages.Operations.leistungen')}</th>
                      <th>{$t('od.pages.Operations.vonPerson')}</th>
                      <th>{$t('od.pages.Operations.vorOrt')}</th>
                      <th>{$t('od.pages.Operations.fotos')}</th>
                      <th>{$t('od.pages.Operations.pruefcode')}</th>
                      {role === 'owner' && <th></th>}
                    </tr>
                  </thead>
                  {days.map((d) => (
                    <tbody key={d}>
                      <tr className="od-tagzeile">
                        <th colSpan={role === 'owner' ? 8 : 7} scope="rowgroup">
                          {d === today ? $t('od.pages.Operations.heute') : d === addDays(today, -1) ? $t('od.pages.Operations.gestern') : fmtDayLong(d)}
                        </th>
                      </tr>
                      {list
                        .filter((o) => dayOf(o.started_at) === d)
                        .map((o) => (
                          <tr key={o.id} className={o.canceled ? 'od-canceled' : undefined}>
                            <td>
                              {fmtTimeB(o.started_at)}
                              {o.ended_at ? `–${fmtTimeB(o.ended_at)}` : ''}
                            </td>
                            <td className="wrap">{names.get(o.property_id) ?? '—'}</td>
                            <td className="wrap">
                              {o.canceled ? (
                                <>
                                  <span className="badge red">{$t('od.pages.Operations.storniert2')}</span> <span className="muted small">{o.cancel_reason}</span>
                                </>
                              ) : (
                                o.services.map((x) => x.name).join(' · ') || <span className="muted">{$t(!mitMangel ? 'od.report.ohneLeistung' : nurMangel(o, mitMangel) ? 'od.report.mangelGemeldet' : 'od.pages.Operations.kontrolleVorOrt')}</span>
                              )}
                              {o.notes && !o.canceled && <div className="muted small">{o.notes}</div>}
                            </td>
                            <td className="muted od-wer">{o.performer_name ?? '—'}</td>
                            <td className="muted od-gps wrap">
                              {o.lat == null ? (
                                <span className="badge amber">{$t('od.pages.Operations.keinGps')}</span>
                              ) : (
                                <>
                                  {gpsAngaben(o).join(' · ') || $t('od.report.gpsStempelVorhanden')}
                                  {istWeitWeg(o) && <div className="badge amber">{$t('od.report.weitVomObjekt')}</div>}
                                  {o.gps_mocked && <div className="badge red">{$t('od.pages.Operations.fakeGps')}</div>}
                                </>
                              )}
                            </td>
                            <td className={o.photo_count ? 'od-fotozelle' : 'od-fotozelle od-leer'}>
                              <PhotoButton kind="operation" id={o.id} count={o.photo_count} />
                            </td>
                            <td className="mono small muted od-code-zelle" title={o.entry_hash ?? ''}>
                              {o.entry_hash ? o.entry_hash.slice(0, 10) : '—'}
                            </td>
                            {role === 'owner' && (
                              <td className="od-storno-zelle">
                                {!o.canceled && (
                                  <button className="btn ghost small od-storno" onClick={() => setCanceling(o)} title={$t('od.pages.Operations.einsatzStornierenBleibtSichtbar')}>
                                    {$t('od.pages.Operations.stornieren')}
                                  </button>
                                )}
                              </td>
                            )}
                          </tr>
                        ))}
                    </tbody>
                  ))}
                </table>
              </div>
            </>
          );
        }}
      </LoadGuard>
      {canceling && (
        <FormDialog
          title={$t('od.pages.Operations.einsatzStornieren', { fmtDayLong: fmtDayLong(dayOf(canceling.started_at)), fmtTimeB: fmtTimeB(canceling.started_at) })}
          submitLabel={$t('od.pages.Operations.stornieren')}
          onClose={() => setCanceling(null)}
          onSave={onCancel}
          fields={[{ key: 'reason', label: $t('od.pages.Operations.stornoGrund'), kind: 'textarea', required: true, hint: $t('od.pages.Operations.derEinsatzBleibtIm') }]}
        />
      )}
    </>
  );
}
