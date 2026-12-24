// Wechselzeit Web — kleine Bausteine (Elternpunkt, Umschalter, Pro-Hinweis, Fotos).
import { useEffect, useState, type ReactNode } from 'react';
import { Lock } from 'lucide-react';
import type { Slot } from './types';
import type { Parent } from './lib/web';
import { useWz } from './context';
import { signedUrls } from './data';
import { isSafeImgSrc } from '../lib/imgSrc';
import { fotoFehltBild } from '../lib/photos';

/** Runder Punkt in der Elternfarbe mit Buchstaben (Farbe + Buchstabe: auch bei Farbschwäche lesbar). */
export function ParentDot({ p, size = 28 }: { p: Parent; size?: number }) {
  return (
    <span className={`wz-dot wz-dot-${p.slot}`} style={{ width: size, height: size, fontSize: Math.round(size * 0.44) }} aria-hidden>
      {p.letter.slice(0, 2)}
    </span>
  );
}

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string; slot?: Slot }[];
  label: string;
}) {
  return (
    <div className="wz-seg" role="group" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          className={`wz-seg-btn${o.value === value ? ' on' : ''}${o.slot ? ` wz-seg-${o.slot}` : ''}`}
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Hinweis „gehört zu Familie Pro“ — Kauf nur in der App (kein Web-Kauf), einer zahlt, beide haben es. */
export function ProHinweis({ text, children }: { text: string; children?: ReactNode }) {
  const { pro, app, refreshPro } = useWz();
  return (
    <div className="wz-pro-note">
      <Lock className="i" aria-hidden />
      <div>
        <b>{text}</b>
        <p>
          {pro === null
            ? 'Familie Pro lässt sich gerade nicht prüfen. Bitte gleich noch einmal versuchen.'
            : `Familie Pro schaltet ihr in der ${app.name}-App frei (unter Mehr → Familie Pro) — einer zahlt, beide haben es.`}
        </p>
        {children}
        <button type="button" className="btn ghost small" onClick={refreshPro}>
          Erneut prüfen
        </button>
      </div>
    </div>
  );
}

/** Fotos aus dem privaten Speicher (nur ansehen): signierte Links, Klick öffnet groß in neuem Tab. */
export function Photos({ paths, label }: { paths: string[]; label: string }) {
  const { client } = useWz();
  const [urls, setUrls] = useState<Record<string, string>>({});
  const key = paths.join('|');
  useEffect(() => {
    let alive = true;
    if (!paths.length) return;
    signedUrls(client, paths)
      .then((u) => alive && setUrls(u))
      .catch(() => alive && setUrls(Object.fromEntries(paths.map((p) => [p, fotoFehltBild()]))));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client, key]);
  if (!paths.length) return null;
  return (
    <div className="wz-photos">
      {paths.map((p, i) => {
        const u = urls[p];
        return isSafeImgSrc(u) ? (
          <a key={p} href={u} target="_blank" rel="noreferrer" title={`${label} ${i + 1} groß ansehen`}>
            <img src={u} alt={`${label} ${i + 1}`} loading="lazy" />
          </a>
        ) : (
          <span key={p} className="wz-photo-wait" aria-label={`${label} ${i + 1} wird geladen`} />
        );
      })}
    </div>
  );
}

/** Kurze Fehleranzeige mit Schließen. */
export function Fehler({ text, onClose }: { text: string | null; onClose: () => void }) {
  if (!text) return null;
  return (
    <div className="error-box wz-error" role="alert">
      {text}{' '}
      <button type="button" className="btn ghost small" onClick={onClose}>
        OK
      </button>
    </div>
  );
}
