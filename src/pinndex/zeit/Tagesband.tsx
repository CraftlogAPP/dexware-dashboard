// Laufzettel — Tagesband: der Tag als farbige Leiste (beim Kunden grün, Fahrt & Sonstiges gestreift, Arbeit (Büro) grau,
// Pause gepunktet, geplante Termine blau gestrichelt, rote Jetzt-Linie). Bahnen für die Übersicht „Wer ist wann wo“ und ein
// kleines Band für Tabellenzeilen. Keine Ortung — nur Stempel und Aufträge.

import type { CSSProperties } from 'react';
import { ART_LABEL, uhr, type BandSegment } from './logic';
import { Avatar } from '../parts';

export interface PlanBox {
  id: string;
  von: number;
  bis: number;
  titel: string;
}

export interface Bahn {
  id: string;
  name: string;
  color: string;
  /** Zustand in Worten (jetztText) */
  zustand: string;
  /** zweite Zeile, z. B. „als Nächstes 13:00 · Schuster“ */
  extra?: string | null;
  art: string;
  segs: BandSegment[];
  plan: PlanBox[];
  heute: string | null;
}

const pct = (x: number, von: number, bis: number) => `${Math.max(0, Math.min(100, ((x - von) / (bis - von)) * 100))}%`;
const breite = (a: number, b: number, von: number, bis: number) => `${Math.max(0.35, (Math.min(b, bis) - Math.max(a, von)) / (bis - von) * 100)}%`;

function Segmente({ segs, plan, von, bis, now, onJob, labels }: { segs: BandSegment[]; plan: PlanBox[]; von: number; bis: number; now: number | null; onJob?: (id: string) => void; labels?: boolean }) {
  return (
    <>
      {plan.map((p) => (
        <button
          key={`p-${p.id}`}
          type="button"
          className="zb-plan"
          style={{ left: pct(p.von, von, bis), width: breite(p.von, p.bis, von, bis) }}
          title={`geplant ${uhr(p.von)} · ${p.titel}`}
          onClick={(e) => {
            e.stopPropagation();
            onJob?.(p.id);
          }}
          tabIndex={onJob ? 0 : -1}
        >
          {labels && <span>{uhr(p.von)} {p.titel}</span>}
        </button>
      ))}
      {segs.map((s) => {
        const bisX = s.offen && now !== null ? Math.max(s.bis, now) : s.bis;
        const klick = !!onJob && !!s.jobId;
        const title = `${s.text} · ${uhr(s.von)}–${s.offen ? 'jetzt' : uhr(s.bis)}`;
        const style: CSSProperties = { left: pct(s.von, von, bis), width: breite(s.von, bisX, von, bis) };
        return klick ? (
          <button
            key={s.id}
            type="button"
            className={`zb-seg a-${s.art}${s.offen ? ' offen' : ''}`}
            style={style}
            title={title}
            onClick={(e) => {
              e.stopPropagation();
              onJob!(s.jobId!);
            }}
          >
            {labels && (s.art === 'auftrag' || s.art === 'sonst') && <span>{s.text}</span>}
          </button>
        ) : (
          <span key={s.id} className={`zb-seg a-${s.art}${s.offen ? ' offen' : ''}`} style={style} title={title}>
            {labels && (s.art === 'auftrag' || s.art === 'sonst') && <span>{s.text}</span>}
          </span>
        );
      })}
      {now !== null && now > von && now < bis && <span className="zb-now" style={{ left: pct(now, von, bis) }} aria-hidden />}
    </>
  );
}

/** Übersicht: eine Bahn je Person mit Achse in Stunden. */
export function Bahnen({ bahnen, von, bis, now, onJob, onPerson }: { bahnen: Bahn[]; von: number; bis: number; now: number; onJob: (id: string) => void; onPerson: (id: string) => void }) {
  const t0 = new Date(von);
  t0.setMinutes(0, 0, 0);
  const stunden: number[] = [];
  const schritt = (bis - von) / 3_600_000 > 14 ? 3 : 2;
  for (let h = new Date(von).getHours(); h <= new Date(bis - 1).getHours() + 1; h += schritt) stunden.push(h);
  return (
    <div className="zb-lanes">
      <div className="zb-axis" aria-hidden>
        <div />
        <div className="zb-axis-scale">
          {stunden.map((h) => {
            const x = new Date(von);
            x.setHours(h, 0, 0, 0);
            return x.getTime() >= von && x.getTime() <= bis ? (
              <span key={h} style={{ left: pct(x.getTime(), von, bis) }}>
                {h}:00
              </span>
            ) : null;
          })}
        </div>
      </div>
      {bahnen.map((b) => (
        <div key={b.id} className={`zb-lane k-${b.art}`}>
          <button type="button" className="zb-who" onClick={() => onPerson(b.id)} title="Arbeitszeitbuch öffnen" style={{ '--pc': b.color } as CSSProperties}>
            <Avatar name={b.name} color={b.color} size={36} />
            <span className="zb-who-main">
              <span className="zb-who-top">
                <b>{b.name}</b>
                {b.heute && <span className="muted small">{b.heute} heute</span>}
              </span>
              <span className="zb-state">{b.zustand}</span>
              {b.extra && <span className="muted small">{b.extra}</span>}
            </span>
          </button>
          <div className="zb-band big" role="img" aria-label={`${b.name}: ${b.zustand}`}>
            <Segmente segs={b.segs} plan={b.plan} von={von} bis={bis} now={now} onJob={onJob} labels />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Kleines Band (Tabellenzeile, Tag-Blatt). */
export function MiniBand({ segs, von, bis, now = null, gross }: { segs: BandSegment[]; von: number; bis: number; now?: number | null; gross?: boolean }) {
  return (
    <div className={`zb-band${gross ? ' mid' : ' mini'}`} aria-hidden={!gross} role={gross ? 'img' : undefined} aria-label={gross ? 'Tagesband' : undefined}>
      <Segmente segs={segs} plan={[]} von={von} bis={bis} now={now} />
    </div>
  );
}

/** Legende der Farben. */
export function BandLegende({ plan }: { plan?: boolean }) {
  return (
    <div className="zb-legend">
      <span>
        <i className="zb-seg a-auftrag" /> {ART_LABEL.auftrag}
      </span>
      <span>
        <i className="zb-seg a-fahrt" /> {ART_LABEL.fahrt}
      </span>
      <span>
        <i className="zb-seg a-sonst" /> {ART_LABEL.sonst} (Büro)
      </span>
      <span>
        <i className="zb-seg a-pause" /> {ART_LABEL.pause}
      </span>
      {plan && (
        <span>
          <i className="zb-plan" /> geplant (Termin)
        </span>
      )}
      <span>
        <i className="zb-now-i" /> jetzt
      </span>
    </div>
  );
}
