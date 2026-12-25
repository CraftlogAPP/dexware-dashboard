// Mietzeuge Web — Bausteine: Fotos mit Prüfsumme/Markierung, Unterschrift, Pillen, Paket-Hinweis.
import { useEffect, useState, type ReactNode } from 'react';
import { Lock } from 'lucide-react';
import { useMz } from './context';
import { signedUrls } from './data';
import { filePaths, shortHash } from './lib/akte';
import { marksOk, MARK_COLOR, MARK_W, strokePath } from './lib/marks';
import { isSafeImgSrc } from '../lib/imgSrc';
import { fotoFehltBild, istFoto } from '../lib/photos';
import type { FileRef } from './types';

/** Signierte Links für alle Pfade (1 Stunde). Bleibt leer, solange sie laden. */
export function useSigned(paths: string[]): Record<string, string> {
  const { client } = useMz();
  const [urls, setUrls] = useState<Record<string, string>>({});
  const key = paths.join('|');
  useEffect(() => {
    let alive = true;
    if (!paths.length) return;
    signedUrls(client, paths)
      .catch((): Record<string, string> => ({}))
      // Kein Link (Datei nicht im Speicher oder Anfrage gescheitert): „Foto fehlt“ statt ewig „wird geladen“
      .then((u) => alive && setUrls(Object.fromEntries(paths.map((p) => [p, u[p] ?? fotoFehltBild()]))));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client, key]);
  return urls;
}

/** Fotos (nur ansehen): Vorschau, rote Markierung als Ebene darüber, Prüfsumme und „aus der Galerie“ sichtbar. */
export function PhotoGrid({ files, urls }: { files?: FileRef[] | null; urls: Record<string, string> }) {
  if (!files?.length) return null;
  return (
    <div className="mz-photos">
      {files.map((f, i) => {
        const u = urls[f.path];
        const img = !f.mime || f.mime.startsWith('image/');
        const ok = isSafeImgSrc(u);
        const marks = marksOk(f.marks) ? f.marks : null;
        return (
          <figure key={`${f.path}-${i}`} className={f.from_library ? 'is-gallery' : undefined}>
            {img ? (
              ok ? (
                <a href={u} target="_blank" rel="noreferrer" className="mz-photo" title="Foto groß ansehen (Original)">
                  <img src={u} alt={f.name || `Foto ${i + 1}`} loading="lazy" />
                  {marks && istFoto(u) && (
                    <svg viewBox={`0 0 ${MARK_W} ${(MARK_W / marks.aspect).toFixed(1)}`} preserveAspectRatio="none" aria-hidden>
                      {marks.strokes.map((s, k) => (
                        <path key={k} d={strokePath(s, marks.aspect)} stroke={MARK_COLOR} strokeWidth={9} strokeLinecap="round" strokeLinejoin="round" fill="none" />
                      ))}
                    </svg>
                  )}
                </a>
              ) : (
                <span className="mz-photo mz-photo-wait" aria-label="Foto wird geladen" />
              )
            ) : istFoto(u) ? (
              <a href={u} target="_blank" rel="noreferrer" className="mz-photo mz-file">
                {f.name || 'Datei öffnen'}
              </a>
            ) : (
              <span className="mz-photo mz-file">{f.name || 'Datei'}</span>
            )}
            <figcaption>
              {f.from_library ? <span className="mz-gal">aus der Galerie</span> : f.taken_at ? new Date(f.taken_at).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' }) : null}
              {f.sha256 ? <span className="mz-hash" title={`Prüfsumme (SHA-256): ${f.sha256}`}> {shortHash(f.sha256)}</span> : null}
              {marks ? <span> · rot markiert</span> : null}
            </figcaption>
          </figure>
        );
      })}
    </div>
  );
}

/** Fotos mehrerer Listen auf einmal signieren und anzeigen. */
export function Photos({ files }: { files?: FileRef[] | null }) {
  const urls = useSigned(filePaths([files]));
  return <PhotoGrid files={files} urls={urls} />;
}

const SVG_PATH = /^[MLQCZmlqcz0-9 .,-]*$/;
/** Unterschrift aus der App (SVG-Pfad 300 × 120) — nur ansehen. */
export function Signature({ d, label }: { d?: string | null; label: string }) {
  const ok = !!d && SVG_PATH.test(d) && d.length <= 60000;
  return (
    <div className="mz-sign">
      {ok ? (
        <svg viewBox="0 0 300 120" role="img" aria-label={`Unterschrift ${label}`}>
          <path d={d!} fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      ) : (
        <div className="mz-sign-empty">nicht unterschrieben</div>
      )}
      <div className="mz-sign-label">{label}</div>
    </div>
  );
}

export function Pill({ tone, children }: { tone: 'green' | 'amber' | 'red' | 'muted' | 'seal'; children: ReactNode }) {
  return <span className={`mz-pill mz-pill-${tone}`}>{children}</span>;
}

/** Wohnungs-Paket fehlt: Freischaltung nur in der App (Kauf je Wohnung, Server schaltet frei) — kein Kauf im Browser. */
export function PaketHinweis({ text }: { text: string }) {
  const { app } = useMz();
  return (
    <div className="mz-paket">
      <Lock className="i" aria-hidden />
      <div>
        <b>{text}</b>
        <p>Das Wohnungs-Paket schaltest du in der {app.name}-App frei (einmalig je Wohnung, kein Abo). Danach erscheint es hier von selbst.</p>
      </div>
    </div>
  );
}
