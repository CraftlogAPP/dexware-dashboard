// Kleine Bausteine des ObjektDex-Bereichs: Tagesstatus, Soll/Ist-Anzeige, Fotos, Datum/Zeit (Berlin).
import { useEffect, useState } from 'react';
import { Modal } from '../components/form';
import { isSafeImgSrc } from '../lib/imgSrc';
import { useOd } from './context';
import { STATUS_BADGE, STATUS_LABEL } from './types';
import { dayOf, formatDay, isoDow, WEEKDAY_SHORT, type Day, type DayStatus } from './turnus';
import { $t, $tj, $gebiet } from '../i18n/index.ts';
import { betriebZone } from './betrieb.ts';
import '../i18n/de/od.ts';

export function DayBadge({ status }: { status: DayStatus }) {
  return <span className={STATUS_BADGE[status]}>{STATUS_LABEL[status]}</span>;
}

/** „4 von 4“ grün, „2 von 4“ orange, „0 von 0“ neutral „noch nicht fällig“, nach Bedarf „3×“ */
export function SollIstBadge({ soll, ist }: { soll: number | null; ist: number }) {
  if (soll == null) return <span className="badge">{ist}{$t('od.parts.nachBedarf')}</span>;
  if (soll === 0) return <span className="badge">{$t('od.parts.nochNichtFaellig')}{ist ? $t('od.parts.erledigt', { ist }) : ''}</span>;
  const cls = ist >= soll ? 'badge green' : ist === 0 ? 'badge red' : 'badge amber';
  return (
    <span className={cls}>
      {$tj('od.parts.von', { ist, soll })}
    </span>
  );
}

// Zeit des Betriebs (DE/AT/CH: Berliner Zeit wie bisher; Ausland: Zone des Betriebs, betrieb.ts) in der Form der Sprache —
// je Sprache/Zone einmal gebaut (Nachweise in der Berichtssprache wechseln beides vorübergehend)
const fmtCache = new Map<string, Intl.DateTimeFormat>();
function fmt(art: 'zeit' | 'datumZeit'): Intl.DateTimeFormat {
  const gebiet = $gebiet('de-DE');
  const timeZone = betriebZone();
  const k = `${art}|${gebiet}|${timeZone}`;
  let f = fmtCache.get(k);
  if (!f) {
    f = new Intl.DateTimeFormat(gebiet, art === 'zeit' ? { timeZone, hour: '2-digit', minute: '2-digit' } : { timeZone, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    fmtCache.set(k, f);
  }
  return f;
}
/** Uhrzeit in der Zeit des Betriebs (DACH: Berliner Zeit) */
export const fmtTimeB = (iso: string | null | undefined) => (iso ? fmt('zeit').format(new Date(iso)) : '—');
/** Datum + Uhrzeit in der Zeit des Betriebs (DACH: Berliner Zeit) */
export const fmtDateTimeB = (iso: string | null | undefined) => (iso ? $t('od.parts.uhr', { format: fmt('datumZeit').format(new Date(iso)) }) : '—');
/** „Mi, 11.11.2026“ aus einem Berliner Tag */
export const fmtDayLong = (d: Day) => `${WEEKDAY_SHORT[isoDow(d)]}, ${formatDay(d)}`;
/** Berliner Tag eines Zeitstempels als „TT.MM.JJJJ“ */
export const fmtDayOf = (iso: string | null | undefined) => (iso ? formatDay(dayOf(iso)) : '—');

/** Fotos eines Einsatzes/Mangels: Knopf „n Fotos“ öffnet eine Bildansicht. */
export function PhotoButton({ kind, id, count }: { kind: 'operation' | 'defect'; id: string; count: number }) {
  const [open, setOpen] = useState(false);
  if (!count) return <span className="muted">—</span>;
  return (
    <>
      <button className="btn ghost small" onClick={() => setOpen(true)}>
        {count} {count === 1 ? $t('od.parts.foto') : $t('od.parts.fotosZahl', { '#': count })}
      </button>
      {open && <PhotoModal kind={kind} id={id} onClose={() => setOpen(false)} />}
    </>
  );
}

function PhotoModal({ kind, id, onClose }: { kind: 'operation' | 'defect'; id: string; onClose: () => void }) {
  const { data } = useOd();
  const [urls, setUrls] = useState<string[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    data
      .photos(kind, [id])
      .then((m) => setUrls((m.get(id) ?? []).filter(isSafeImgSrc)))
      .catch((e) => setErr(e instanceof Error ? e.message : String(e)));
  }, [data, kind, id]);
  return (
    <Modal title={$t('od.parts.fotos')} onClose={onClose} dirty={false}>
      {err && <div className="error-box">{err}</div>}
      {!urls && !err && (
        <div className="empty">
          <span className="spinner" />
        </div>
      )}
      {urls && urls.length === 0 && <p className="muted">{$t('od.parts.keineFotosVerfuegbar')}</p>}
      <div className="od-photos">
        {(urls ?? []).map((u, i) => (
          <a key={i} href={u} target="_blank" rel="noreferrer">
            <img src={u} alt={$t('od.parts.foto2', { w: i + 1 })} />
          </a>
        ))}
      </div>
    </Modal>
  );
}

/** In die Zwischenablage kopieren, mit kurzer Bestätigung. */
export function CopyButton({ text, label = $t('od.parts.kopieren') }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      className="btn small"
      onClick={() => {
        void navigator.clipboard?.writeText(text).then(
          () => {
            setDone(true);
            setTimeout(() => setDone(false), 1800);
          },
          () => window.prompt($t('od.parts.bitteKopieren'), text),
        );
      }}
    >
      {done ? $t('od.parts.kopiert') : label}
    </button>
  );
}
