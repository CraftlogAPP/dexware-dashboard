// Sprache des WinterDex-Bereichs im Dashboard (Mehrsprachigkeit, 16.12.2026) — seit 21.12.2026 genauso im ObjektDex-Bereich, seit 24.12.2026 im TourDex-, CraftDex-, DokuDex- und KfzDex-Bereich.
//
// Die Sprache steht pro Seitenaufruf fest: index.html entscheidet VOR dem App-Code (Inline-Skript aus dieser Funktion, siehe
// vite.config.ts „dexSprache“) und lädt nur für eine andere Sprache als Deutsch deren Wörterbuch. Deshalb sind auch Texte
// auf Modulebene in der richtigen Sprache. Wechsel der Sprache = Seite neu laden.
//
// DEUTSCH BLEIBT, WIE ES WAR: Alles außerhalb von /app/winterdex, /app/objektdex, /app/tourdex, /app/craftdex, /app/dokudex und /app/kfzdex ist immer Deutsch. In diesen gilt:
//   1. ?l=<code> in der Adresse (Links aus Mails). Gilt in diesem Tab weiter, bis jemand oben selbst eine Sprache wählt
//      (24.12.2026, LINK_SPEICHER): Sonst sprang die Seite beim nächsten Klick in die Browser-Sprache zurück.
//   2. gespeicherte Wahl (Sprachwahl im Kopf, oder die Sprache des App-Kontos — „konto:<code>“)
//   3. Gerät in DE/AT/CH/LI (Zeitzone) → Deutsch, auch bei englischem Browser
//   4. erste unterstützte Browser-Sprache; ein deutscher Eintrag davor → Deutsch; nur fremde → Englisch
//   5. sonst Deutsch
// spracheErmitteln und linkSprache MÜSSEN EIGENSTÄNDIG BLEIBEN (keine Importe, keine Variablen von außen, nur einander):
// Sie werden als Text ins HTML gesetzt.

export interface SprachUmgebung {
  pfad: string;
  suche: string;
  /** Sprache aus einem Link „?l=“, gemerkt für diesen Tab (LINK_SPEICHER) */
  link?: string | null;
  gespeichert: string | null;
  browser: readonly string[];
  zone: string;
}

export function spracheErmitteln(u: SprachUmgebung): string {
  const SPR = ['de', 'en', 'cs', 'da', 'fr', 'it', 'hu', 'nl', 'nb', 'pl', 'ro', 'fi', 'sv', 'bg'];
  const code = (x: unknown): string => {
    const c = String(x == null ? '' : x).toLowerCase().replace(/^konto:/, '').slice(0, 2);
    const n = c === 'no' || c === 'nn' ? 'nb' : c;
    return SPR.indexOf(n) >= 0 ? n : '';
  };
  // Ausdrücklich gewünscht (Adresse, Konto, gemerkte Wahl), aber nur in einer App vorhanden (Spanisch in CraftDex): Englisch, nicht Deutsch
  const wunsch = (x: unknown): string => code(x) || (/^(konto:)?es(-|$)/i.test(String(x == null ? '' : x)) ? 'en' : '');
  // Bereiche in mehreren Sprachen — die EINE Liste (Sprachwahl im Kopf: mehrsprachigerBereich unten)
  const BEREICHE = ['winterdex', 'objektdex', 'tourdex', 'craftdex', 'dokudex', 'kfzdex'];
  const bereich = /^\/app\/([a-z0-9-]+)(\/|$)/.exec(String(u.pfad));
  if (!bereich || BEREICHE.indexOf(bereich[1]) < 0) return 'de';
  const l = /[?&]l=([A-Za-z-]{2,10})(&|$)/.exec(String(u.suche));
  if (l && wunsch(l[1])) return wunsch(l[1]);
  if (u.link && wunsch(u.link)) return wunsch(u.link);
  if (u.gespeichert && wunsch(u.gespeichert)) return wunsch(u.gespeichert);
  const DACH = ['Europe/Vienna', 'Europe/Berlin', 'Europe/Zurich', 'Europe/Vaduz', 'Europe/Busingen'];
  if (DACH.indexOf(String(u.zone)) >= 0) return 'de';
  const liste = u.browser || [];
  for (let i = 0; i < liste.length; i++) {
    const c = code(liste[i]);
    if (c) return c;
  }
  return liste.length && String(liste[0]) ? 'en' : 'de';
}

/** Sprache, die „?l=“ in dieser Adresse festlegt; '' ohne gültige Angabe oder außerhalb der mehrsprachigen Bereiche */
export function linkSprache(pfad: string, suche: string): string {
  const mit = (s: string, browser: string[]): string => spracheErmitteln({ pfad, suche: s, gespeichert: null, browser, zone: '' });
  if (mit('?l=en', []) !== 'en') return ''; // Bereich nur auf Deutsch
  // Ohne gültiges „?l=“ entscheidet der Browser: Dann kommt mit und ohne englischen Browser Verschiedenes heraus
  return mit(suche, []) === mit(suche, ['en']) ? mit(suche, []) : '';
}

/** Gibt es den Bereich dieser Adresse in mehreren Sprachen? (Liste BEREICHE in spracheErmitteln) */
export const mehrsprachigerBereich = (pfad: string): boolean => spracheErmitteln({ pfad, suche: '?l=en', gespeichert: null, browser: [], zone: '' }) === 'en';

/** Schlüssel der gespeicherten Wahl (localStorage) */
export const SPRACH_SPEICHER = 'dexware.sprache.winterdex';
/** Schlüssel der Sprache aus einem Link (sessionStorage: nur dieser Tab, keine dauerhafte Wahl) */
export const LINK_SPEICHER = 'dexware.sprache.link';

/** Sprache aus einem Link, die in diesem Tab gilt (null = keine) */
export function linkGemerkt(): string | null {
  try {
    return sessionStorage.getItem(LINK_SPEICHER);
  } catch {
    return null;
  }
}

/**
 * Sprache, die der WinterDex-Bereich für diesen Besucher wählen würde (dieselben Angaben wie das Inline-Skript in index.html,
 * nur mit dem Pfad des Bereichs) — für Wege außerhalb des Bereichs, z. B. eine falsche oder veraltete Adresse (App.tsx):
 * Wer den Bereich in einer anderen Sprache sieht, landet dort statt auf der deutschen Startseite. Deutsch → wie bisher.
 */
export function winterdexSpracheDesBesuchers(): string {
  try {
    let g: string | null = null;
    try {
      g = localStorage.getItem(SPRACH_SPEICHER);
    } catch {
      g = null;
    }
    let z = '';
    try {
      z = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    } catch {
      z = '';
    }
    const n = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || ''];
    return spracheErmitteln({ pfad: '/app/winterdex', suche: location.search, link: linkGemerkt(), gespeichert: g, browser: n, zone: z });
  } catch {
    return 'de';
  }
}
