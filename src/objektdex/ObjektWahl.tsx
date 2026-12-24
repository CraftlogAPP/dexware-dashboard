// ObjektDex — mehrere Objekte ankreuzen: Suche, nach Ort geordnet, ein ganzer Ort mit einem Haken.
import { useMemo, useState } from 'react';
import { nachOrt, trifft } from './objektSuche';
import type { OdProperty } from './types';
import { $t } from '../i18n/index.ts';
import '../i18n/de/od-pages.ts';

/** ab so vielen Objekten gibt es die Suche */
const SUCHE_AB = 8;

function Haken({ ids, wahl, name, onChange }: { ids: string[]; wahl: ReadonlySet<string>; name: string; onChange: (an: boolean) => void }) {
  const n = ids.filter((id) => wahl.has(id)).length;
  return (
    <input
      type="checkbox"
      aria-label={name}
      checked={n === ids.length}
      ref={(el) => {
        if (el) el.indeterminate = n > 0 && n < ids.length;
      }}
      onChange={(e) => onChange(e.target.checked)}
    />
  );
}

export function ObjektWahl({ objekte, zuerst, wahl, disabled, hinweis = true, onChange }: { objekte: OdProperty[]; /** dieses Objekt (und sein Ort) steht oben */ zuerst?: string; wahl: ReadonlySet<string>; disabled: boolean; /** „Kreuze nur Objekte an, für die dieser Plan gilt.“ */ hinweis?: boolean; onChange: (wahl: ReadonlySet<string>) => void }) {
  const [suche, setSuche] = useState('');
  const sichtbar = useMemo(() => objekte.filter((p) => trifft(p, suche)), [objekte, suche]);
  const gruppen = useMemo(() => {
    const vorn = (p: OdProperty) => Number(p.id === zuerst);
    return nachOrt(sichtbar)
      .map((g) => ({ ...g, objekte: [...g.objekte].sort((a, b) => vorn(b) - vorn(a)) }))
      .sort((a, b) => Number(b.objekte.some(vorn)) - Number(a.objekte.some(vorn)));
  }, [sichtbar, zuerst]);
  const ids = sichtbar.map((p) => p.id);
  const alle = ids.length > 0 && ids.every((id) => wahl.has(id));
  const setzen = (welche: string[], an: boolean) => {
    const neu = new Set(wahl);
    for (const id of welche) if (an) neu.add(id);
      else neu.delete(id);
    onChange(neu);
  };
  return (
    <fieldset className="field od-objektwahl" disabled={disabled}>
      <legend>
        {$t('od.pages.AbfuhrEinlesen.objekteTitel')} <span className="od-chip-zahl">{wahl.size}</span>
      </legend>
      {hinweis && <div className="od-hinweis">{$t('od.pages.AbfuhrEinlesen.planGiltFuer')}</div>}
      <div className="od-objektwahl-kopf">
        {objekte.length >= SUCHE_AB && (
          <input type="search" value={suche} onChange={(e) => setSuche(e.target.value)} placeholder={$t('od.pages.Properties.objektSuchen')} aria-label={$t('od.pages.Properties.objektSuchen')} />
        )}
        {ids.length > 1 && (
          <button type="button" className="btn ghost small" onClick={() => setzen(ids, !alle)}>
            {alle ? $t('od.pages.AbfuhrEinlesen.objekteKeine') : $t('od.pages.AbfuhrEinlesen.objekteAlle')} ({ids.length})
          </button>
        )}
      </div>
      {ids.length === 0 ? (
        <div className="muted small">{$t('od.pages.Properties.nichtsGefundenFuer', { suche: suche.trim() })}</div>
      ) : (
        <div className="od-objektwahl-liste">
          {gruppen.map((g) => (
            <div key={g.ort ?? ''} className="od-objektwahl-ort">
              {gruppen.length > 1 && g.ort && (
                <label className="od-objektwahl-kopfzeile">
                  <Haken ids={g.objekte.map((p) => p.id)} wahl={wahl} name={g.ort} onChange={(an) => setzen(g.objekte.map((p) => p.id), an)} />
                  <b>
                    {g.ort} <span className="od-chip-zahl">{g.objekte.length}</span>
                  </b>
                </label>
              )}
              {g.objekte.map((p) => (
                <label key={p.id}>
                  <Haken ids={[p.id]} wahl={wahl} name={p.name} onChange={(an) => setzen([p.id], an)} />
                  <span>
                    {p.name}
                    <span className="muted small">{p.address || $t('od.pages.Leistungen.ohneAdresse')}</span>
                  </span>
                </label>
              ))}
            </div>
          ))}
        </div>
      )}
    </fieldset>
  );
}
