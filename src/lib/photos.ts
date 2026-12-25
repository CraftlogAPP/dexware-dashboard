// Fotos aus dem Speicher anzeigen (seit 03.11.2026): Die Apps legen neue Fotos im privaten
// Supabase-Storage-Bucket „photos" ab und speichern in der Datenbank „storage:<pfad>".
// Ältere Fotos sind weiterhin Daten-URIs (Base64) und bleiben unverändert.
// Diese Funktion ersetzt die Pfade durch signierte Links (1 Stunde gültig) — Seiten und
// Berichte merken davon nichts.

import type { SupabaseClient } from '@supabase/supabase-js';
import { $t } from '../i18n/index.ts';
import '../i18n/de/rahmen.ts';
import { isSafeImgSrc } from './imgSrc';

const BUCKET = 'photos';
const PREFIX = 'storage:';
const FIELDS = ['photo_urls', 'resolution_photo_urls', 'photo_url'];

/** 1 × 1 grau, falls der Browser nicht zeichnen kann: Auch dann fehlt das Foto nicht unbemerkt. */
const GRAU = 'data:image/gif;base64,R0lGODlhAQABAIAAAMzMzP///yH5BAAAAAAALAAAAAABAAEAAAICRAEAOw==';
let platzhalter: { text: string; bild: string } | null = null;
const PLATZHALTER = new Set([GRAU]);

/** Ein wirklich geladenes Foto? Der Platzhalter wird angezeigt, zählt im Nachweis aber nicht als Foto. */
export const istFoto = (u: unknown): u is string => isSafeImgSrc(u) && !PLATZHALTER.has(u);

/**
 * Steht für ein Foto, dessen Link wegen einer Störung nicht kam. Als Rasterbild gezeichnet (imgSrc.ts lässt kein SVG zu),
 * damit es in Listen, Berichten und PDF an der Stelle des Fotos erscheint.
 */
export function fotoFehltBild(): string {
  const text = $t('rahmen.lib.photos.fotoNichtGeladen');
  if (platzhalter?.text === text) return platzhalter.bild;
  const flaeche = typeof document === 'undefined' ? null : document.createElement('canvas');
  const g = flaeche?.getContext('2d');
  if (!flaeche || !g) return GRAU;
  flaeche.width = 480;
  flaeche.height = 480;
  g.fillStyle = '#F1F5F9';
  g.fillRect(0, 0, 480, 480);
  g.strokeStyle = '#94A3B8';
  g.lineWidth = 4;
  g.strokeRect(2, 2, 476, 476);
  g.fillStyle = '#334155';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '600 40px system-ui, sans-serif';
  g.fillText(text, 240, 240, 440);
  platzhalter = { text, bild: flaeche.toDataURL('image/png') };
  PLATZHALTER.add(platzhalter.bild);
  return platzhalter.bild;
}

/** Fotos eines Eintrags: anzeigbar und gespeichert insgesamt */
export function fotoZahl(x: { photo_urls: string[]; photo_total?: number }): { drin: number; gesamt: number } {
  const drin = x.photo_urls.filter(istFoto).length;
  return { drin, gesamt: Math.max(drin, x.photo_total ?? 0) };
}

/** Fehlen schon beim Erstellen welche: Damit setzt der Druck bei einem weiteren fehlenden Foto einen Satz mit der ganzen Zahl statt eines zweiten (lib/print.ts). */
export function fotoBezug(id: string, x: { photo_urls: string[]; photo_total?: number }): string {
  const { drin, gesamt } = fotoZahl(x);
  return gesamt > drin ? ` data-eintrag="${encodeURIComponent(id)}" data-fotos-gesamt="${gesamt}"` : '';
}

/** Signierte Links je Pfad. Kommt für ein Foto keiner (Anfrage zweimal gescheitert oder Datei nicht im Speicher), steht dort der Platzhalter. */
export async function signierteLinks(sb: SupabaseClient, bucket: string, pfade: readonly string[], sekunden = 3600): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  for (let i = 0; i < pfade.length; i += 100) {
    const teil = pfade.slice(i, i + 100);
    const frage = () => sb.storage.from(bucket).createSignedUrls(teil, sekunden);
    let r = await frage();
    if (r.error) r = await frage();
    for (const s of r.data ?? []) if (s.path && s.signedUrl) out.set(s.path, s.signedUrl);
    for (const p of teil) if (!out.has(p)) out.set(p, fotoFehltBild());
  }
  return out;
}

export async function signPhotos<T>(sb: SupabaseClient, data: T): Promise<T> {
  if (!data) return data;
  const rows: Record<string, unknown>[] = (Array.isArray(data) ? data : [data]) as Record<string, unknown>[];
  const paths = new Set<string>();
  for (const r of rows)
    for (const f of FIELDS) {
      const v = r?.[f];
      for (const x of Array.isArray(v) ? v : [v])
        if (typeof x === 'string' && x.startsWith(PREFIX)) paths.add(x.slice(PREFIX.length));
    }
  if (!paths.size) return data;
  const map = await signierteLinks(sb, BUCKET, [...paths]);
  const conv = (x: unknown) =>
    typeof x === 'string' && x.startsWith(PREFIX) ? map.get(x.slice(PREFIX.length)) ?? '' : x;
  const out = rows.map((r) => {
    const o: Record<string, unknown> = { ...r };
    for (const f of FIELDS) {
      if (Array.isArray(o[f])) o[f] = (o[f] as unknown[]).map(conv).filter((x) => x !== '');
      else if (f in o) o[f] = conv(o[f]) || null;
    }
    return o;
  });
  return (Array.isArray(data) ? out : out[0]) as T;
}
