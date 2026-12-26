// Jahresabo-Dankeschön (Entscheidung Alex 25.11.2026): WinterDex-Jahreskunden bekommen einen persönlichen Code für
// 1 Monat Pro in ObjektDex, SpielDex oder BaumDex. Server = Funktion „gutschein“ im Suite-Projekt
// (dexware-suite/supabase/functions/gutschein, Schnittstelle im Kopf der Datei). Die Anmeldung ist die der jeweiligen
// App (Access-Token + x-dexware-app); der Server prüft sie selbst beim Anmelde-Server der App.
// Reine Logik ohne React — tests/gutschein.test.mjs lädt die Datei direkt.
import { SUITE_ANON, SUITE_URL } from './abo';
import { $t, $gebiet } from '../i18n/index.ts';
import '../i18n/de/rahmen.ts';

export type GutscheinApp = 'objektdex' | 'spieldex' | 'baumdex';
export const GUTSCHEIN_APPS: GutscheinApp[] = ['objektdex', 'spieldex', 'baumdex'];

export interface Gutschein {
  code: string;
  app: GutscheinApp | null;
  gueltig_bis: string;
  eingeloest_am: string | null;
  pro_bis: string | null;
}

export interface GutscheinStatus {
  berechtigt: boolean;
  grund?: 'kein_jahresabo' | 'kein_abo';
  /** Jahresabo noch in der 7-Tage-Probezeit: Dankeschön ab diesem Zeitpunkt */
  probe_bis?: string;
  gutschein: Gutschein | null;
}

export type GutscheinFehlerCode =
  | 'code_unbekannt'
  | 'nicht_dein_code'
  | 'falsche_app'
  | 'abgelaufen'
  | 'schon_eingeloest'
  | 'nicht_berechtigt'
  | 'anmeldung_ungueltig'
  | 'zu_viele_versuche'
  | 'ungueltige_anfrage'
  | 'server';

/** Fehler des Servers mit Code und den Zusatzfeldern (app, pro_bis, grund, probe_bis). */
export class GutscheinFehler extends Error {
  code: GutscheinFehlerCode;
  /** weihnachten: der Server meldet es bei Codes vom Weihnachtsgeschenk 2026 (andere Frist als das Dankeschön) */
  extra: { app?: GutscheinApp | null; pro_bis?: string | null; grund?: string; probe_bis?: string; weihnachten?: boolean };
  constructor(code: GutscheinFehlerCode, extra: GutscheinFehler['extra'] = {}) {
    super(code);
    this.code = code;
    this.extra = extra;
  }
}

export const APP_NAME: Record<GutscheinApp, string> = { objektdex: 'ObjektDex', spieldex: 'SpielDex', baumdex: 'BaumDex' };

/** Kurz-Nutzen je App für die Auswahl-Karten (ruhig, ohne Werbesprache). */
export const APP_NUTZEN: Record<GutscheinApp, { titel: string; text: string }> = {
  objektdex: {
    get titel() { return $t('rahmen.lib.gutschein.hausbetreuungGruenpflegeReinigun'); },
    get text() { return $t('rahmen.lib.gutschein.leistungenMitTurnusAbhaken'); },
  },
  spieldex: {
    get titel() { return $t('rahmen.lib.gutschein.spielplaetzeKontrollieren'); },
    get text() { return $t('rahmen.lib.gutschein.sichtFunktionsUndJahreskontrolle'); },
  },
  baumdex: {
    get titel() { return $t('rahmen.lib.gutschein.baeumeKontrollieren'); },
    get text() { return $t('rahmen.lib.gutschein.baumkatasterMitKarteKontroll'); },
  },
};

/** Wo der Code eingelöst wird — für die Anleitung unter dem Code. */
export function einloeseWeg(app: GutscheinApp): { app: string; web: string; webText: string } {
  if (app === 'baumdex') {
    return {
      app: $t('rahmen.lib.gutschein.baumdexPortalImBrowser'),
      web: 'https://baumdex.dexware.app/subscribe#gutschein',
      webText: $t('rahmen.lib.gutschein.baumdexDexwareAppAbo'),
    };
  }
  return {
    // Apps: ObjektDex Reiter „Mehr“ → „Code einlösen“, SpielDex Reiter „Mehr“ (Einstellungen-Seite) → „Code einlösen“
    app: $t('rahmen.lib.gutschein.inDerAppMehr', { w: APP_NAME[app] }),
    web: `/app/${app}/code-einloesen`,
    webText: $t('rahmen.lib.gutschein.hierImDashboard', { w: APP_NAME[app] }),
  };
}

/** Website der App mit Herkunft (messbar), im Browser nie ein Play-Link. */
export function websiteLink(app: GutscheinApp): string {
  return `https://${app}.dexware.app/?utm_source=winterdex&utm_medium=dashboard&utm_campaign=dankeschoen`;
}

const CODE_RE = /^WD-[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}$/;

/** Eingabe wie der Server vereinheitlichen: Groß/klein, Leerzeichen und Striche egal. null = kann kein Code sein. */
export function normalisiereCode(eingabe: string): string | null {
  const s = eingabe.toUpperCase().replace(/[\s\-–—_.]/g, '');
  const roh = s.startsWith('WD') ? s.slice(2) : s;
  if (roh.length !== 8) return null;
  const code = `WD-${roh.slice(0, 4)}-${roh.slice(4)}`;
  return CODE_RE.test(code) ? code : null;
}

/** Während des Tippens: Großbuchstaben, „WD-“ davor, Strich nach 4 Zeichen. Höchstens 12 Zeichen. */
export function formatiereEingabe(eingabe: string): string {
  const s = eingabe.toUpperCase().replace(/[^0-9A-Z]/g, '');
  // Anfang von „WD“ unverändert lassen (sonst würde aus dem getippten „W“ sofort „WD-W“, und die Rücktaste hinge an „WD-“)
  if (s === '' || s === 'W' || s === 'WD') return s;
  const roh = (s.startsWith('WD') ? s.slice(2) : s).slice(0, 8);
  return `WD-${roh.slice(0, 4)}${roh.length > 4 ? '-' + roh.slice(4) : ''}`;
}

/**
 * Weihnachtsgeschenk 2026: Codes lassen sich bis 04.01.2027, 23:59 Uhr (Wien) einlösen — danach verschwindet der Hinweis dazu.
 * Ob ein Code noch gilt, entscheidet allein der Server (Einstellung WEIHNACHTEN_ENDE der Funktion „gutschein“). Hier steht das Ende
 * nur für die Anzeige: Die Seite fragt es nicht ab, denn die Abfrage legt für das Konto einen Code an.
 */
export const WEIHNACHTEN_ENDE = Date.parse('2027-01-05T00:00:00+01:00');
export const weihnachtenLaeuft = (jetzt: number = Date.now()): boolean => jetzt < WEIHNACHTEN_ENDE;
/** Letzter Tag der Aktion für die (deutschen) Sätze: „4. Januar 2027“. Aus WEIHNACHTEN_ENDE, damit Satz und Schalter nie auseinanderlaufen. */
export const weihnachtenLetzterTag = (): string =>
  new Date(WEIHNACHTEN_ENDE - 1000).toLocaleDateString('de-DE', { timeZone: 'Europe/Vienna', day: 'numeric', month: 'long', year: 'numeric' });

/** Datum in Wien (die Fristen enden um 23:59:59 Ortszeit — angezeigt wird dieser Tag). */
export function datumWien(iso: string | null | undefined): string {
  if (!iso) return '–';
  return new Date(iso).toLocaleDateString($gebiet('de-AT'), { timeZone: 'Europe/Vienna', day: '2-digit', month: '2-digit', year: 'numeric' });
}

/** Verständlicher Text zu einem Fehler. kontext: wo er auftrat (Einlösen braucht andere Worte als Wählen). */
export function fehlerText(f: GutscheinFehler | Error, kontext: 'einloesen' | 'waehlen' | 'status' = 'einloesen'): string {
  if (!(f instanceof GutscheinFehler)) return $t('rahmen.lib.gutschein.dasHatGeradeNicht');
  const app = f.extra.app ? APP_NAME[f.extra.app] : null;
  switch (f.code) {
    case 'code_unbekannt':
      return $t('rahmen.lib.gutschein.diesenCodeKennenWir');
    case 'nicht_dein_code':
      return $t('rahmen.lib.gutschein.dieserCodeGehoertZu');
    case 'falsche_app':
      return app
        ? $t('rahmen.lib.gutschein.dieserCodeGiltFuer', { app })
        : $t('rahmen.lib.gutschein.dieserCodeGiltFuer2');
    case 'abgelaufen':
      return $t('rahmen.lib.gutschein.dieserCodeIstAbgelaufen');
    case 'schon_eingeloest':
      return f.extra.pro_bis && app
        ? $t('rahmen.lib.gutschein.dieserCodeIstSchon', { app, datumWien: datumWien(f.extra.pro_bis) })
        : $t('rahmen.lib.gutschein.dieserCodeIstSchon2');
    case 'nicht_berechtigt':
      if (kontext === 'einloesen') return $t('rahmen.lib.gutschein.dieserCodeKannNicht');
      if (f.extra.probe_bis) return $t('rahmen.lib.gutschein.deinDankeschoenGibtEs', { datumWien: datumWien(f.extra.probe_bis) });
      return $t('rahmen.lib.gutschein.dasDankeschoenGibtEs');
    case 'anmeldung_ungueltig':
      return $t('rahmen.lib.gutschein.deineAnmeldungIstAbgelaufen');
    case 'zu_viele_versuche':
      return $t('rahmen.lib.gutschein.zuVieleVersucheIn');
    default:
      return $t('rahmen.lib.gutschein.dasHatGeradeNicht');
  }
}

const BEKANNT: GutscheinFehlerCode[] = [
  'code_unbekannt', 'nicht_dein_code', 'falsche_app', 'abgelaufen', 'schon_eingeloest', 'nicht_berechtigt',
  'anmeldung_ungueltig', 'zu_viele_versuche', 'ungueltige_anfrage', 'server',
];

/**
 * Ein Aufruf an den Server. token = Access-Token der App, absender = x-dexware-app.
 * Wirft GutscheinFehler (auch bei Netzfehler: 'server'). fetchFn nur für Tests.
 */
export async function gutscheinAufruf<T>(
  token: string | null | undefined,
  absender: string,
  body: Record<string, unknown>,
  fetchFn: typeof fetch = fetch,
): Promise<T> {
  if (!token) throw new GutscheinFehler('anmeldung_ungueltig');
  let res: Response;
  try {
    res = await fetchFn(`${SUITE_URL}/gutschein`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', apikey: SUITE_ANON, Authorization: `Bearer ${token}`, 'x-dexware-app': absender },
      body: JSON.stringify(body),
    });
  } catch {
    throw new GutscheinFehler('server');
  }
  const j = (await res.json().catch(() => null)) as (Record<string, unknown> & { fehler?: string }) | null;
  if (!res.ok || !j) {
    const code = (BEKANNT as string[]).includes(String(j?.fehler)) ? (j!.fehler as GutscheinFehlerCode) : 'server';
    throw new GutscheinFehler(code, {
      app: (j?.app as GutscheinApp | undefined) ?? null,
      pro_bis: (j?.pro_bis as string | undefined) ?? null,
      grund: j?.grund as string | undefined,
      probe_bis: j?.probe_bis as string | undefined,
      weihnachten: j?.weihnachten === true,
    });
  }
  return j as T;
}

/** Schnittstelle für die Seiten (echter Server oder Beispieldaten der Vorschau). */
export interface DankeschoenApi {
  status(): Promise<GutscheinStatus>;
  waehlen(app: GutscheinApp): Promise<Gutschein>;
}
export interface EinloesenApi {
  einloesen(code: string): Promise<{ pro_bis: string }>;
}

type TokenQuelle = () => Promise<string | null | undefined>;

export function dankeschoenApi(token: TokenQuelle, fetchFn?: typeof fetch): DankeschoenApi {
  return {
    status: async () => gutscheinAufruf<GutscheinStatus>(await token(), 'winterdex', { aktion: 'status' }, fetchFn),
    waehlen: async (app) =>
      (await gutscheinAufruf<{ gutschein: Gutschein }>(await token(), 'winterdex', { aktion: 'waehlen', app }, fetchFn)).gutschein,
  };
}

export function einloesenApi(token: TokenQuelle, app: GutscheinApp, fetchFn?: typeof fetch): EinloesenApi {
  return {
    einloesen: async (code) => {
      const r = await gutscheinAufruf<{ ok: boolean; pro_bis: string }>(await token(), app, { aktion: 'einloesen', code }, fetchFn);
      return { pro_bis: r.pro_bis };
    },
  };
}
