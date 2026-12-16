// Monatsrückblick im Dashboard (Alex 02.12.2026): Laden (Einsätze + Strecken-Fahrten eines Monats und des Vormonats, schmale
// Spalten, nur dieser Betrieb, seitenweise bis zur leeren Seite) und das Bild als PNG zum Herunterladen. Rechnung und Bild
// kommen aus monatsRueckblick.ts — Zeichen für Zeichen gleich wie in der App. Kein neuer Server-Teil.
// Getestet in tests/morgen-rueckblick.test.mjs.
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  RB_BREITE,
  RB_HOEHE,
  RB_ZONE,
  einsaetzeIm,
  monatPlus,
  monatsGrenzen,
  rbDateiname,
  rueckblickRechnen,
  rueckblickSvg,
  type RbEinsatz,
  type RbFahrt,
  type RbMonat,
  type Rueckblick,
} from './monatsRueckblick';
import { $t } from '../i18n/index.ts';
import '../i18n/de/wd.ts';

const SEITE = 1000;

/** Adresse „?monat=2026-11“ → Monat (nur gültige, nicht in der Zukunft, höchstens 12 zurück) */
export function monatAusAdresse(s: string | null, jetzt: RbMonat): RbMonat | null {
  const m = /^(\d{4})-(\d{2})$/.exec(s ?? '');
  if (!m) return null;
  const mo = { j: Number(m[1]), m: Number(m[2]) };
  if (mo.m < 1 || mo.m > 12) return null;
  const i = (x: RbMonat) => x.j * 12 + x.m;
  return i(mo) > i(jetzt) || i(mo) < i(monatPlus(jetzt, -12)) ? null : mo;
}

async function alleZeilen<T>(sb: SupabaseClient, tabelle: 'operation' | 'route_run', spalten: string, org: string, von: number, bis: number): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0, seite = 0; ; seite++) {
    if (seite >= 200) throw new Error($t('wd.rueckblickDaten.zuVieleEintraegeFuer'));
    const { data, error } = await sb
      .from(tabelle)
      .select(spalten)
      .eq('org_id', org)
      .gte('started_at', new Date(von).toISOString())
      .lt('started_at', new Date(bis).toISOString())
      .order('started_at', { ascending: true })
      .order('id', { ascending: true })
      .range(from, from + SEITE - 1);
    if (error) throw error;
    const got = (data as T[] | null) ?? [];
    if (got.length === 0) break;
    out.push(...got);
    from += got.length;
  }
  return out;
}

const tabelleFehlt = (e: unknown): boolean => {
  const x = e as { code?: string; message?: string } | null;
  return !!x && (x.code === '42P01' || x.code === 'PGRST205' || /does not exist|could not find the table/i.test(x.message ?? ''));
};

/** Rückblick eines Monats (mit Vergleich zum Vormonat). Wirft bei Netz-/Serverfehlern (LoadGuard zeigt sie). */
export async function ladeRueckblick(sb: SupabaseClient, orgId: string, mo: RbMonat, jetzt = Date.now(), tz: string = RB_ZONE): Promise<Rueckblick> {
  const von = monatsGrenzen(monatPlus(mo, -1), tz).von;
  const bis = monatsGrenzen(mo, tz).bis;
  const [ops, fahrten] = await Promise.all([
    alleZeilen<RbEinsatz>(sb, 'operation', 'id, property_id, started_at, action, grit_material, grit_amount, canceled', orgId, von, bis),
    alleZeilen<RbFahrt>(sb, 'route_run', 'id, started_at, action, grit_material, grit_amount, canceled, track_length_m', orgId, von, bis).catch((e) => {
      if (tabelleFehlt(e)) return [] as RbFahrt[];
      throw e;
    }),
  ]);
  return rueckblickRechnen(mo, ops, fahrten, { vormonat: einsaetzeIm(monatPlus(mo, -1), ops, fahrten, tz), stand: jetzt, tz });
}

/** Das Bild als PNG (1080 × 1350) — SVG über ein Bild in eine Leinwand. Browser-Schrift statt Webfont (geht im SVG-Bild nicht). */
export async function rueckblickPng(r: Rueckblick, opts: { wir?: boolean } = {}): Promise<Blob> {
  const svg = rueckblickSvg(r, { wir: opts.wir });
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
  try {
    const bild = new Image();
    bild.decoding = 'async';
    await new Promise<void>((ok, fehler) => {
      bild.onload = () => ok();
      bild.onerror = () => fehler(new Error($t('wd.rueckblickDaten.bildKonnteNichtErstellt')));
      bild.src = url;
    });
    const c = document.createElement('canvas');
    c.width = RB_BREITE;
    c.height = RB_HOEHE;
    const ctx = c.getContext('2d');
    if (!ctx) throw new Error($t('wd.rueckblickDaten.bildKonnteNichtErstellt'));
    ctx.drawImage(bild, 0, 0, RB_BREITE, RB_HOEHE);
    const fehlerText = $t('wd.rueckblickDaten.bildKonnteNichtErstellt');
    return await new Promise<Blob>((ok, fehler) => c.toBlob((b) => (b ? ok(b) : fehler(new Error(fehlerText))), 'image/png'));
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** PNG herunterladen: „winterdex-rueckblick-2026-11.png“ */
export async function rueckblickHerunterladen(r: Rueckblick, opts: { wir?: boolean } = {}): Promise<void> {
  const blob = await rueckblickPng(r, opts);
  const url = URL.createObjectURL(blob);
  try {
    const a = document.createElement('a');
    a.href = url;
    a.download = rbDateiname(r.monat);
    document.body.appendChild(a);
    a.click();
    a.remove();
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
