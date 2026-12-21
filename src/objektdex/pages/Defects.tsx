// Mängel: offen / erledigt. „Erledigt“ einmalig per resolve_defect (jedes Mitglied), Meldung bleibt unverändert.
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { FormDialog, s, type FormValues } from '../../components/form';
import { LoadGuard, useAsync, useLiveRefresh } from '../../components/ui';
import { useOd } from '../context';
import { fmtDateTimeB, PhotoButton } from '../parts';
import { daysBetween, dayOf, todayBerlin } from '../turnus';
import type { OdDefect } from '../types';
import { $t, $tj } from '../../i18n/index.ts';
import '../../i18n/de/od-pages.ts';

export function Defects() {
  const { data, base } = useOd();
  const [tab, setTab] = useState<'open' | 'done'>('open');
  const [resolving, setResolving] = useState<OdDefect | null>(null);
  // ?objekt=<id> (aus dem Objekt „Alle →“): nur die Mängel dieses Objekts
  const [params] = useSearchParams();
  const objekt = params.get('objekt');
  const state = useAsync(async () => {
    const [defects, props] = await Promise.all([data.listDefects(), data.listProperties()]);
    return { defects, names: new Map(props.map((p) => [p.id, p.name])) };
  }, [data]);
  useLiveRefresh([state.refresh]);
  const today = todayBerlin();

  async function onResolve(v: FormValues) {
    if (!resolving) return;
    await data.resolveDefect(resolving.id, s(v.note), s(v.name));
    state.reload();
  }

  return (
    <>
      <h1>{$t('od.pages.Defects.maengel')}</h1>
      <p className="muted" style={{ marginTop: -6 }}>
        {$t('od.pages.Defects.gemeldetInDerApp')}
      </p>
      <LoadGuard state={state}>
        {({ defects: alle, names }) => {
          const nurObjekt = objekt && names.has(objekt) ? objekt : null;
          const defects = nurObjekt ? alle.filter((d) => d.property_id === nurObjekt) : alle;
          const open = defects.filter((d) => d.status === 'open');
          const done = defects.filter((d) => d.status === 'done');
          const list = tab === 'open' ? open : done;
          return (
            <>
              {nurObjekt && (
                <p className="small" style={{ marginTop: -4 }}>
                  {$t('od.pages.Defects.nur')}<b>{names.get(nurObjekt)}</b> · <Link to={`${base}/maengel`}>{$t('od.pages.Defects.alleObjekteZeigen')}</Link>
                </p>
              )}
              <div className="od-seg" role="tablist">
                <button role="tab" aria-selected={tab === 'open'} className={tab === 'open' ? 'on' : ''} onClick={() => setTab('open')}>
                  {$tj('od.pages.Defects.offen', { length: open.length })}
                </button>
                <button role="tab" aria-selected={tab === 'done'} className={tab === 'done' ? 'on' : ''} onClick={() => setTab('done')}>
                  {$tj('od.pages.Defects.erledigt', { length: done.length })}
                </button>
              </div>
              {list.length === 0 ? (
                <div className="card empty">{tab === 'open' ? $t('od.pages.Defects.keineOffenenMaengel') : $t('od.pages.Defects.nochNichtsErledigt')}</div>
              ) : (
                <div className="od-defects">
                  {list.map((d) => {
                    const age = daysBetween(dayOf(d.created_at), today);
                    return (
                      <div key={d.id} className={`card od-defect od-defect-${d.status}`}>
                        <div className="muted small">
                          <Link to={`${base}/objekte/${d.property_id}`}>{names.get(d.property_id) ?? $t('od.pages.Defects.objekt')}</Link>
                        </div>
                        <div className="od-defect-text">{d.text}</div>
                        <div className="muted small">
                          {$tj('od.pages.Defects.gemeldet', { fmtDateTimeB: fmtDateTimeB(d.created_at), w: d.reporter_name ?? '—' })}
                          {d.status === 'open' ? ` · ${age === 0 ? $t('od.pages.Defects.seitHeute') : age === 1 ? $t('od.pages.Defects.seitGestern') : $t('od.pages.Defects.seitTagen', { age, '#': age })}` : ''}
                        </div>
                        {d.status === 'done' && (
                          <div className="od-resolved">
                            {$tj('od.pages.Defects.erledigt2', { fmtDateTimeB: fmtDateTimeB(d.resolved_at) })}
                            {d.resolved_name ? ` · ${d.resolved_name}` : ''}
                            {d.resolved_note ? <div>{d.resolved_note}</div> : null}
                          </div>
                        )}
                        <div className="row" style={{ gap: 8, marginTop: 8 }}>
                          <PhotoButton kind="defect" id={d.id} count={d.photo_count} />
                          {d.status === 'open' && (
                            <button className="btn small" onClick={() => setResolving(d)}>
                              {$t('od.pages.Defects.alsErledigtMarkieren')}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          );
        }}
      </LoadGuard>
      {resolving && (
        <FormDialog
          title={$t('od.pages.Defects.mangelErledigt')}
          submitLabel={$t('od.pages.Defects.alsErledigtMarkieren')}
          onClose={() => setResolving(null)}
          onSave={onResolve}
          fields={[
            { key: 'note', label: $t('od.pages.Defects.wasWurdeGemachtOptional'), kind: 'textarea' },
            { key: 'name', label: $t('od.pages.Defects.erledigtVonOptional') },
          ]}
        />
      )}
    </>
  );
}
