// Objekte: Liste mit Tagesstatus, Zahl der Leistungen und offenen Mängeln; Inhaber und Verwalter legen an (seit 12.12.2026).
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LoadGuard, useAsync } from '../../components/ui';
import { isOwnerOrAdmin } from '../../lib/orgApi';
import { useOd } from '../context';
import { DayBadge } from '../parts';
import { todayBerlin } from '../turnus';
import type { OdProperty } from '../types';
import { trifft } from '../objektSuche';
import { AbfuhrEinlesen } from './AbfuhrEinlesen';
import { PropertyDialog } from './PropertyDetail';
import { $t, $tj } from '../../i18n/index.ts';
import { dexwareAngeboteSichtbar } from '../betrieb.ts';
import '../../i18n/de/od-pages.ts';

type Filter = 'alle' | 'overdue' | 'open' | 'maengel';
/** ab so vielen Objekten: Suche und Filter */
const SUCHE_AB = 5;

export function Properties() {
  const { data, role, base } = useOd();
  const nav = useNavigate();
  const [adding, setAdding] = useState(false);
  const [einlesen, setEinlesen] = useState(false);
  const [showPaused, setShowPaused] = useState(false);
  const [suche, setSuche] = useState('');
  const [gewaehlt, setFilter] = useState<Filter>('alle');
  // Objekte und Leistungen verwalten Inhaber und Verwalter (NACHTRAG-VERWALTER-OBJEKTE-2026-12-12); die Übernahme aus
  // WinterDex bleibt beim Inhaber (sie kann auch den Betrieb anlegen und verlangt den WinterDex-Inhaber).
  const verwaltet = isOwnerOrAdmin(role);
  const state = useAsync(async () => {
    const [props, services, defects, today] = await Promise.all([data.listProperties(), data.listServices(), data.listDefects(), data.todayOverview(todayBerlin())]);
    return { props, services, defects, today: new Map(today.map((t) => [t.property_id, t])), festeTermine: await data.festeTermineMoeglich() };
  }, [data]);

  return (
    <>
      <div className="section-head od-kopf">
        <h1 style={{ margin: 0 }}>{$t('od.pages.Properties.objekte')}</h1>
        <div className="spacer" />
        {verwaltet && (
          <div className="row kopf-knoepfe" style={{ gap: 8 }}>
            <Link className="btn ghost" to={`${base}/objekte/leistungen`}>
              {$t('od.pages.Properties.leistungenFuerMehrereObjekte')}
            </Link>
            {state.data?.festeTermine && state.data.props.some((p) => p.active) && (
              <button className="btn ghost" onClick={() => setEinlesen(true)}>
                {$t('od.pages.AbfuhrEinlesen.abfuhrkalenderEinlesen')}
              </button>
            )}
            <button className="btn" onClick={() => setAdding(true)}>
              {$t('od.pages.Properties.objektAnlegen')}
            </button>
          </div>
        )}
      </div>
      <p className="muted" style={{ marginTop: -6 }}>
        {$t('od.pages.Properties.jeObjektDieLeistungen')}
      </p>
      {verwaltet && (
        <p className="small" style={{ marginTop: -4 }}>
          {$tj('od.pages.Properties.objekteUebernehmen', { w: ' ' })}
          {role === 'owner' && dexwareAngeboteSichtbar() && (
            <>
              <Link to={`${base}/aus-winterdex`}>{$t('od.pages.Properties.ausWinterdex')}</Link> ·{' '}
            </>
          )}
          <Link to={`${base}/objekte/import`}>{$t('od.pages.Properties.ausEinerExcelListe')}</Link>
        </p>
      )}
      {adding && (
        <PropertyDialog
          onClose={() => setAdding(false)}
          onSaved={() => {
            state.reload();
          }}
        />
      )}
      {einlesen && <AbfuhrEinlesen onClose={() => setEinlesen(false)} onSaved={state.reload} />}
      <LoadGuard state={state}>
        {({ props, services, defects, today }) => {
          const active = props.filter((p) => p.active);
          const paused = props.filter((p) => !p.active);
          const maengel = new Map<string, number>();
          for (const d of defects) if (d.status === 'open') maengel.set(d.property_id, (maengel.get(d.property_id) ?? 0) + 1);
          const passt = (p: OdProperty, f: Filter) => f === 'alle' || (f === 'maengel' ? maengel.has(p.id) : p.active && today.get(p.id)?.status === f);
          const filter = [
            { id: 'alle' as const, text: $t('od.pages.Operations.alleObjekte') },
            { id: 'overdue' as const, text: $t('od.pages.Overview.ueberfaellig') },
            { id: 'open' as const, text: $t('od.pages.Overview.offen') },
            { id: 'maengel' as const, text: $t('od.pages.Properties.offeneMaengel') },
          ]
            .map((f) => ({ ...f, zahl: active.filter((p) => passt(p, f.id)).length }))
            .filter((f) => f.id === 'alle' || f.zahl > 0);
          // ein Filter, den es nicht mehr gibt (z. B. alles nachgeholt), gilt nicht weiter
          const aktiv = filter.some((f) => f.id === gewaehlt) ? gewaehlt : 'alle';
          const rows = (showPaused ? props : active).filter((p) => passt(p, aktiv) && trifft(p, suche));
          if (!props.length) {
            return (
              <div className="card empty">
                {$t('od.pages.Properties.nochKeineObjekteLeg')}
                {role === 'owner' && dexwareAngeboteSichtbar() && (
                  <>
                    {$tj('od.pages.Properties.duNutztWinterdex', { w: ' ' })}<Link to={`${base}/aus-winterdex`}>{$t('od.pages.Properties.objekteUndStreckenVon')}</Link>
                  </>
                )}
              </div>
            );
          }
          return (
            <>
              {props.length >= SUCHE_AB && (
                <div className="od-objektsuche">
                  <input type="search" value={suche} onChange={(e) => setSuche(e.target.value)} placeholder={$t('od.pages.Properties.objektSuchen')} aria-label={$t('od.pages.Properties.objektSuchen')} />
                  {filter.length > 1 && (
                    <div className="od-filterwahl">
                      {filter.map((f) => (
                        <button key={f.id} type="button" className={`od-chip${f.id === aktiv ? ' on' : ''}`} aria-pressed={f.id === aktiv} onClick={() => setFilter(f.id)}>
                          {f.text} <span className="od-chip-zahl">{f.zahl}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
              {rows.length === 0 ? (
                <div className="card empty">{suche.trim() ? $t('od.pages.Properties.nichtsGefundenFuer', { suche: suche.trim() }) : '—'}</div>
              ) : (
              <div className="table-wrap">
                <table className="od-objekte">
                  <thead>
                    <tr>
                      <th>{$t('od.pages.Properties.objekt')}</th>
                      <th>{$t('od.pages.Properties.auftraggeber')}</th>
                      <th>{$t('od.pages.Properties.heute')}</th>
                      <th>{$t('od.pages.Properties.leistungen')}</th>
                      <th>{$t('od.pages.Properties.offeneMaengel')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((p) => {
                      const t = today.get(p.id);
                      const n = services.filter((s) => s.property_id === p.id && s.active).length;
                      const d = maengel.get(p.id) ?? 0;
                      return (
                        <tr key={p.id} className="od-click" data-st={p.active ? t?.status : undefined} onClick={() => nav(`${base}/objekte/${p.id}`)}>
                          <td className="wrap">
                            <Link to={`${base}/objekte/${p.id}`} onClick={(e) => e.stopPropagation()}>
                              <b>{p.name}</b>
                            </Link>
                            <div className="muted small">{p.address || '—'}</div>
                          </td>
                          <td className={`wrap muted${p.customer_name ? '' : ' od-leer'}`}>{p.customer_name ?? '—'}</td>
                          <td className="od-objekt-status">{!p.active ? <span className="badge">{$t('od.pages.Properties.pausiert')}</span> : t ? <DayBadge status={t.status} /> : '—'}</td>
                          <td data-l={$t('od.pages.Properties.leistungen')}>{n || <span className="badge amber">{$t('od.pages.Properties.keine')}</span>}</td>
                          <td data-l={$t('od.pages.Properties.offeneMaengel')} className={d ? undefined : 'od-leer'}>
                            {d ? <span className="badge red">{d}</span> : <span className="muted">—</span>}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              )}
              {paused.length > 0 && (
                <button className="btn ghost small" style={{ marginTop: 10 }} onClick={() => setShowPaused((v) => !v)}>
                  {showPaused ? $t('od.pages.Properties.pausierteAusblenden') : $t('od.pages.Properties.pausierteObjekteZeigen', { length: paused.length })}
                </button>
              )}
            </>
          );
        }}
      </LoadGuard>
    </>
  );
}
