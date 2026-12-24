// Abfuhrkalender (23.12.2026): Kalenderdatei (.ics) des Entsorgers lesen und Termin-Listen bearbeiten.
// Ohne React, ohne Texte, ohne Netz. Das Dashboard hat dieselbe Datei (src/objektdex/abfuhrkalender.ts), bitte gleich halten.
// Geprüft an echten Dateien von über 100 Entsorgern aus DE, AT und CH (scripts/test-abfuhrkalender.mjs hat nachgebaute Beispiele).
import { addDays, dayOf, daysBetween, isoDow, MAX_VORLAUF, type Day } from './turnus';
import { type Gebiet, istFeiertag, istGebiet } from './feiertage';

export type Tonnenart = 'rest' | 'bio' | 'papier' | 'verpackung' | 'glas' | 'sonst';

export interface KalenderGruppe {
  /** Name aus der Datei, aufgeräumt („Restmülltonne“) */
  name: string;
  art: Tonnenart;
  /** Tage der ABFUHR ab heute, aufsteigend ohne Doppelte */
  tage: Day[];
  /** Vorschlag: übernehmen? (Tonnen ja, Schadstoffmobil und Feste nein) */
  vorschlag: boolean;
  /** Erster und letzter Tag in der Datei, auch vergangene: Diesen Zeitraum ersetzt ein neuer Kalender */
  von: Day;
  bis: Day;
}

export interface KalenderErgebnis {
  gruppen: KalenderGruppe[];
  /** Termine in der Datei, Wiederholungen einzeln gezählt = gelesen + vorbei + abgesagt + nichtGelesen */
  termine: number;
  gelesen: number;
  vorbei: number;
  abgesagt: number;
  /** Titel der Einträge, die nicht gelesen werden konnten (muss der Bildschirm sagen) */
  nichtGelesen: string[];
  /** Die Termine stehen abends in der Datei und niemand sagt, ob das schon der Vorabend ist → nachfragen. Stunde oder null */
  abendStunde: number | null;
  /** Die Datei nennt den Abend davor („Erinnerung: morgen Restmüll“): tage sind schon auf den Abfuhrtag gerechnet */
  warVorabend: boolean;
  /** „Restmüll 14-täglich“ und „Restmüll 4-wöchentlich“: von diesen Arten stehen mehrere zur Wahl */
  mehrfach: Tonnenart[];
  /** Statt Terminen steht nur eine Nachricht des Entsorgers in der Datei („Bitte neu herunterladen“): ihr Wortlaut, sonst null */
  nurHinweis: string | null;
  /** Ist es überhaupt ein Kalender? Auch ein leerer zählt. */
  kalender: boolean;
  /** Letzter vergangener Termin, null = keiner */
  letzter: Day | null;
}

/**
 * Ein Kalender ohne einen einzigen künftigen Termin, zum Beispiel der Plan vom Vorjahr. null = Es gibt welche, es ist gar kein
 * Kalender, oder die App konnte Einträge nicht lesen und weiß es deshalb nicht.
 */
export function ohneTermine(e: KalenderErgebnis): { letzter: Day | null } | null {
  if (!e.kalender || e.gruppen.length || e.nurHinweis || (e.nichtGelesen.length && !e.letzter)) return null;
  return { letzter: e.letzter };
}

// ---------- Datei lesen ----------

/** Bytes → Text: UTF-8, UTF-16 mit Kennung, sonst Windows-1252 (alte Programme). Hermes kann nicht jedes TextDecoder-Format. */
export function dateiText(b: Uint8Array): string {
  if ((b[0] === 0xff && b[1] === 0xfe) || (b[0] === 0xfe && b[1] === 0xff)) {
    const klein = b[0] === 0xff;
    let s = '';
    for (let i = 2; i + 1 < b.length; i += 2) s += String.fromCharCode(klein ? b[i] | (b[i + 1] << 8) : (b[i] << 8) | b[i + 1]);
    return s;
  }
  const utf = utf8(b);
  if (utf !== null) return utf;
  const CP = '€\u0081‚ƒ„…†‡ˆ‰Š‹Œ\u008dŽ\u008f\u0090‘’“”•–—˜™š›œ\u009džŸ';
  const teile: string[] = [];
  for (let i = 0; i < b.length; i++) teile.push(b[i] >= 0x80 && b[i] < 0xa0 ? CP[b[i] - 0x80] : String.fromCharCode(b[i]));
  return teile.join('');
}
function utf8(b: Uint8Array): string | null {
  const teile: string[] = [];
  let i = b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf ? 3 : 0;
  while (i < b.length) {
    const c = b[i++];
    if (c < 0x80) {
      teile.push(String.fromCharCode(c));
      continue;
    }
    const n = c >= 0xf0 && c < 0xf5 ? 3 : c >= 0xe0 && c < 0xf0 ? 2 : c >= 0xc2 && c < 0xe0 ? 1 : -1;
    if (n < 0) return null;
    let z = c & (0x3f >> n);
    for (let k = 0; k < n; k++) {
      if (i >= b.length || (b[i] & 0xc0) !== 0x80) return null;
      z = (z << 6) | (b[i++] & 0x3f);
    }
    teile.push(String.fromCodePoint(z));
  }
  return teile.join('');
}

interface Eintrag {
  uid: string;
  titel: string;
  start: { tag: Day; stunde: number | null } | null;
  rrule: string | null;
  rdate: Day[];
  exdate: Day[];
  /** ersetzt diesen Termin der Serie mit derselben UID */
  ersetzt: Day | null;
  abgesagt: boolean;
}

/** „20270112“, „20270112T060000“, „20270111T230000Z“ → Tag vor Ort (Z = Weltzeit wird umgerechnet, sonst gilt der Tag, wie er dasteht) */
function zeitpunkt(wert: string, weltzeit: boolean): { tag: Day; stunde: number | null } | null {
  const m = wert.trim().match(/^(\d{4})-?(\d{2})-?(\d{2})(?:T(\d{2}):?(\d{2}):?(\d{2})?(Z)?)?/i);
  if (!m) return null;
  const tag = `${m[1]}-${m[2]}-${m[3]}`;
  if (+m[2] < 1 || +m[2] > 12 || +m[3] < 1 || +m[3] > 31 || addDays(tag, 0) !== tag) return null;
  if (m[4] === undefined) return { tag, stunde: null };
  if (m[7] || weltzeit) {
    const iso = `${tag}T${m[4]}:${m[5]}:${m[6] ?? '00'}Z`;
    if (Number.isNaN(Date.parse(iso))) return null;
    const ort = dayOf(iso);
    // Stunde vor Ort: Mitteleuropa ist 1 oder 2 Stunden voraus. Für „abends?“ genügt das.
    return { tag: ort, stunde: ort > tag ? 0 : Math.min(23, +m[4] + 1) };
  }
  return { tag, stunde: +m[4] };
}

const text = (s: string) => s.replace(/\\[nN]/g, '\n').replace(/\\([,;\\])/g, '$1').replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ');

function eintraege(roh: string): Eintrag[] {
  const zeilen = roh.replace(/\r\n?/g, '\n').replace(/\n[ \t]/g, '').split('\n');
  const out: Eintrag[] = [];
  const offen: string[] = [];
  let e: Eintrag | null = null;
  for (const z of zeilen) {
    const m = z.match(/^\s*([\w-]+)((?:;[^:"]*(?:"[^"]*"[^:"]*)*)*):(.*)$/);
    if (!m) continue;
    const name = m[1].toUpperCase();
    const wert = m[3];
    if (name === 'BEGIN') {
      offen.push(wert.trim().toUpperCase());
      if (offen[offen.length - 1] === 'VEVENT') e = { uid: '', titel: '', start: null, rrule: null, rdate: [], exdate: [], ersetzt: null, abgesagt: false };
      continue;
    }
    if (name === 'END') {
      if (wert.trim().toUpperCase() === 'VEVENT' && e) {
        out.push(e);
        e = null;
      }
      offen.pop();
      continue;
    }
    // nur der Termin selbst, nicht die Erinnerung darin (VALARM)
    if (!e || offen[offen.length - 1] !== 'VEVENT') continue;
    const welt = /TZID="?(?:Etc\/)?(?:UTC|GMT)"?(?:;|$)/i.test(m[2]);
    if (name === 'SUMMARY') e.titel = text(wert).trim();
    else if (name === 'UID') e.uid = wert.trim();
    else if (name === 'DTSTART') e.start = zeitpunkt(wert, welt);
    else if (name === 'RRULE') e.rrule = wert.trim().toUpperCase();
    else if (name === 'RDATE' || name === 'EXDATE')
      for (const w of wert.split(',')) {
        const d = zeitpunkt(w, welt);
        if (d) (name === 'RDATE' ? e.rdate : e.exdate).push(d.tag);
      }
    else if (name === 'RECURRENCE-ID') e.ersetzt = zeitpunkt(wert, welt)?.tag ?? null;
    else if (name === 'STATUS') e.abgesagt = /CANCEL/i.test(wert);
  }
  return out;
}

const WT: Record<string, number> = { MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6, SU: 7 };

/** Wiederholungsregel auflösen (täglich, wöchentlich, monatlich, jährlich in den üblichen Formen). null = verstehen wir nicht. */
function wiederholungen(start: Day, regel: string, bis: Day): Day[] | null {
  const r = new Map(regel.split(';').map((x) => x.split('=') as [string, string]));
  for (const k of r.keys()) if (!['FREQ', 'INTERVAL', 'BYDAY', 'BYMONTHDAY', 'BYMONTH', 'UNTIL', 'COUNT', 'WKST'].includes(k)) return null;
  const n = Number(r.get('INTERVAL') ?? 1);
  const anzahl = r.has('COUNT') ? Number(r.get('COUNT')) : Infinity;
  if (!Number.isInteger(n) || n < 1 || !(anzahl > 0)) return null;
  let ende = bis;
  if (r.has('UNTIL')) {
    const u = zeitpunkt(r.get('UNTIL')!, false);
    if (!u) return null;
    if (u.tag < ende) ende = u.tag;
  }
  const tage = (r.get('BYDAY') ?? '').split(',').filter(Boolean).map((x) => x.match(/^([+-]?\d+)?(MO|TU|WE|TH|FR|SA|SU)$/));
  if (tage.some((x) => !x)) return null;
  const monatstage = (r.get('BYMONTHDAY') ?? '').split(',').filter(Boolean).map(Number);
  const monate = (r.get('BYMONTH') ?? '').split(',').filter(Boolean).map(Number);
  const freq = r.get('FREQ');
  const passtMonat = (d: Day) => !monate.length || monate.includes(+d.slice(5, 7));
  const letzter = (d: Day) => +addDays(naechsterMonat(d.slice(0, 7) + '-01', 1), -1).slice(8);
  const imMonat = (d: Day) => {
    const t = +d.slice(8);
    if (monatstage.length) return monatstage.some((x) => (x > 0 ? x === t : letzter(d) + x + 1 === t)) && (!tage.length || tage.some((x) => WT[x![2]] === isoDow(d)));
    if (tage.length)
      return tage.some((x) => {
        if (WT[x![2]] !== isoDow(d)) return false;
        const k = x![1] ? Number(x![1]) : 0;
        return k === 0 || (k > 0 ? Math.ceil(t / 7) === k : Math.ceil((letzter(d) - t + 1) / 7) === -k);
      });
    return t === +start.slice(8);
  };
  const wochenstart = WT[r.get('WKST') ?? 'MO'] ?? 1;
  const woche = (d: Day) => addDays(d, -((isoDow(d) - wochenstart + 7) % 7));
  if (freq === 'WEEKLY' && tage.some((x) => x![1])) return null;
  if (freq === 'YEARLY' && tage.length && !monate.length) return null;
  const passt = (d: Day): boolean => {
    if (freq === 'DAILY') return daysBetween(start, d) % n === 0 && passtMonat(d) && (!tage.length || tage.some((x) => WT[x![2]] === isoDow(d)));
    if (freq === 'WEEKLY') return (Math.round(daysBetween(woche(start), woche(d)) / 7)) % n === 0 && passtMonat(d) && (tage.length ? tage.some((x) => WT[x![2]] === isoDow(d)) : isoDow(d) === isoDow(start));
    const m = (+d.slice(0, 4) - +start.slice(0, 4)) * 12 + (+d.slice(5, 7) - +start.slice(5, 7));
    if (freq === 'MONTHLY') return m % n === 0 && passtMonat(d) && imMonat(d);
    return (+d.slice(0, 4) - +start.slice(0, 4)) % n === 0 && (monate.length ? passtMonat(d) : d.slice(5, 7) === start.slice(5, 7)) && imMonat(d);
  };
  if (!['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY'].includes(freq ?? '')) return null;
  if (start > ende) return [start];
  const out: Day[] = [];
  // DTSTART zählt immer mit, auch wenn es selbst nicht zur Regel passt
  for (let d = start; d <= ende && out.length < anzahl; d = addDays(d, 1)) if (d === start || passt(d)) out.push(d);
  return out;
}
function naechsterMonat(d: Day, n: number): Day {
  const m = +d.slice(0, 4) * 12 + +d.slice(5, 7) - 1 + n;
  return `${Math.floor(m / 12)}-${String((m % 12) + 1).padStart(2, '0')}-01`;
}

// ---------- Titel aufräumen und Tonnenart erkennen ----------

const ohneUmlaut = (s: string) =>
  s.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/ł/g, 'l').replace(/ø/g, 'o').normalize('NFD').replace(/[\u0300-\u036f]/g, '');

/** Einträge, die keine Tonne vor dem Haus sind */
const KEINE_TONNE =
  /schadstoff|problem|sonderm|sonderabf|giftmobil|sperr|elektro|schrott|weihnacht|christb|tannenb|baumsamm|baumabf|reinig|wertstoffhof|recyclinghof|recyclingcenter|sammelzentrum|sammelstelle|altstoffsamm|annahme|haecksel|altkleider|altholz|altmetall|metallsamm|kuehlger|silofolie|feiertag|ruhetag|windel|asche\b|bauschutt|tonnentausch|flickwerk|repair|hazardous|bulky|encombrant|ingombrant|grofvuil|wielkogabaryt/;
// ü und ö werden zu ue und oe (deutsch), deshalb „ue?veg“ und „foe?rpackn“
const MATERIAL: [Tonnenart, RegExp][] = [
  // Glas zuerst, wo es Verpackung heißt: „Glasförpackningar“, „Glass- og metallemballasje“, „Lasipakkaukset“, „Opakowania szklane“
  ['glas', /glasfoe?rpackn|glasemballa|glass\S* (?:og|och|&) metall?emballa|\blasi|szkl|\bskl[oe]|emballages? (?:en|de) verre|imballaggi (?:in|di) vetro/],
  ['rest', /restm|restab|resta[bf]|restbeh|resttonn|restcont|\brest\b|hausm|hausabf|kehricht|siedlungsabf|schwarzabf|general waste|refuse|rubbish|garbage|\btrash\b|residual|ordures|menager|indifferenziat|secco residuo|restavf|sekaj|zmieszan|smesn|komunaln|vegyes|kommunal|rezidual|menajer|смесен|битов/],
  ['bio', /\bbio|biom|bioab|biot|kompost|speiserest|kuechenabf|organi[cks]|food waste|\bgft\b|umido|matavf|madaff|biojat|bioodp|szerves|биоот/],
  ['papier', /papier|\bpapp|pappe|karton|kartona|\bppk\b|paper|cardboard|\bcarta\b|papper|\bpap\b|papir|paperi|hartie|hirtie|хартия/],
  ['verpackung', /leichtver|leichtstoff|verpac?kk?|\blvp\b|leichtfrak|wertstoff|gruener punkt|\bdsd\b|das gelbe|plastik|kunststoff|packaging|recycling|plasti[ck]|emballa[gs]|imballag|\bpmd\b|foe?rpackn|muanyag|pakkau|opakow|tworzyw|plast\b|obaly|csomagol|ambalaj|опаков/],
  ['glas', /altglas|\bglas\b|glascont|glastonn|glass|\bverre\b|\bvetro\b|\bue?veg|sticla|стъкло/],
];
const GRUEN = /gruengut|gruenabf|gruenschn|gartenab|laubs|dechets verts|garden waste/;
/** Farben sind je Ort verschieden, deshalb nur, wenn kein Stoff genannt ist. Grün fehlt absichtlich: mal Bio, mal Papier, mal Verpackung. */
const FARBE: [Tonnenart, RegExp][] = [
  ['rest', /\bgrau|\bschwarz/],
  ['bio', /\bbraun/],
  ['papier', /\bblau/],
  ['verpackung', /\bgelb/],
];

export function tonnenart(name: string): Tonnenart {
  const suche = (s: string): Tonnenart | null => {
    for (const [art, re] of MATERIAL) if (re.test(s)) return art;
    for (const [art, re] of FARBE) if (re.test(s)) return art;
    return null;
  };
  // In der Schweiz geht Sperrgut mit dem Kehricht: „Kehricht- und Sperrgutsammlung“ ist die gewöhnliche Abfuhr
  const s = ohneUmlaut(name).replace(/(kehricht\S*)\s*(?:und|\/|,|\+|&)\s*sperrgut/, '$1 ');
  if (KEINE_TONNE.test(s)) return 'sonst';
  // erst ohne Klammern: „Restabfall (gelber Deckel)“, dann mit: „Grüne Tonne (Verpackungen)“
  return suche(s.replace(/\([^)]*\)/g, ' ')) ?? suche(s) ?? 'sonst';
}

/** Klingt nach einer Nachricht statt nach einer Tonne */
const NACHRICHT = /hinweis|aender|aktualis|verfuegbar|achtung|wichtig|inform|mitteilung|abgelaufen|ungueltig|nicht gefunden|herunterlad|laden? .*herunter|notice|warning|expired|update/;
const VERSCHOBEN = /verschob|verleg|vorgezog|nachgeholt|nachhol|ersatz|feiertag|geaendert|abweichend|achtung|statt /;
const MORGEN = /^\s*(?:erinnerung|reminder|hinweis)?\s*[:!–-]?\s*morgen\s*[:!–-]?\s+/i;

function aufgeraeumt(titel: string): string {
  let s = mitUmlaut(titel.split('\n')[0]).replace(/[\u00ad\u200b-\u200d\ufeff]/g, '').replace(MORGEN, '');
  // „Restmüll (verschoben wegen Ostern)“, „Restmüll - vorverlegt“, „▲ Grünabfuhr“, „Restmüll 12.01.2027“
  s = s.replace(/\s*[([][^)\]]*[)\]]/g, (k) => (VERSCHOBEN.test(ohneUmlaut(k)) ? '' : k));
  s = s.replace(/\s*[-–:,!*]?\s*\b\S*(?:verschoben|verlegt|vorgezogen|nachgeholt|nachholtermin|ersatztermin)\b.*$/i, '');
  s = s.replace(/\s*(?:am\s+)?(?:(?:Mo|Di|Mi|Do|Fr|Sa|So)\.?,?\s*)?\b\d{1,2}\.\s?\d{1,2}\.(?:\s?\d{2,4})?\s*$/, '');
  s = s.replace(/^[^\p{L}\p{N}(]+/u, '').replace(/[\s:;,/*!–-]+$/, '').replace(/\s+/g, ' ').trim();
  return s;
}
/** „Restmuell“, „Papierbehaelter“ (Programme ohne Umlaute) → richtig geschrieben. Nur bekannte Wörter: „Steuer“ bleibt „Steuer“. */
const UMLAUT: [RegExp, string][] = [
  [/muell/gi, 'müll'], [/behaelt/gi, 'behält'], [/abfaell/gi, 'abfäll'], [/gruen/gi, 'grün'], [/woechent/gi, 'wöchent'], [/saeck/gi, 'säck'], // i18n-ok: Wörter aus Kalenderdateien, keine Anzeige-Texte
  [/baeume/gi, 'bäume'], [/haecksel/gi, 'häcksel'], [/kuehl/gi, 'kühl'], [/geraet/gi, 'gerät'], [/kuebel/gi, 'kübel'], // i18n-ok: Wörter aus Kalenderdateien
];
function mitUmlaut(s: string): string {
  for (const [re, neu] of UMLAUT)
    s = s.replace(re, (alt) => (alt === alt.toUpperCase() ? neu.toUpperCase() : alt[0] === alt[0].toUpperCase() ? neu[0].toUpperCase() + neu.slice(1) : neu));
  return s;
}
const FUELLWORT = /^(?:muellabfuhr|abfuhr|leerung|abholung|entsorgung)\s*:?\s+/;
function ohneFuellwort(s: string): string {
  const m = ohneUmlaut(s).match(FUELLWORT);
  let t = s;
  if (m) t = t.replace(/^\S+\s*:?\s+(?:der |des |von )?/, '');
  t = t.replace(/[- ](?:Abholung|Abfuhr|Leerung|Sammlung)$/i, '').replace(/\s+(?:wird|werden)\s+(?:abgeholt|geleert|abgefahren|eingesammelt|entsorgt)$/i, '').trim();
  return t.length >= 3 ? t : s;
}

/** „Grau,Gelb,Blau“, „Rest+Bio“, „Altpapier und Altglas“ → einzelne Tonnen. „Gelber Sack / Gelbe Tonne“ bleibt eine. */
function einzelneTonnen(name: string): string[] {
  const teile: string[] = [];
  let tiefe = 0;
  let akt = '';
  for (const w of name.split(/(\s+und\s+|\s+mit\s+(?=weihnacht|christb|tannenb)|\s*[,+&/()]\s*)/i)) {
    if (/^\s*\(\s*$/.test(w)) tiefe++;
    const trenner = tiefe === 0 && /^(\s+und\s+|\s+mit\s+|\s*[,+&/]\s*)$/i.test(w);
    if (/^\s*\)\s*$/.test(w)) tiefe = Math.max(0, tiefe - 1);
    if (trenner) {
      teile.push(akt.trim());
      akt = '';
    } else akt += w;
  }
  teile.push(akt.trim());
  const voll = teile.filter(Boolean);
  const arten = new Set(voll.map(tonnenart).filter((a) => a !== 'sonst'));
  // „Bioabfall und Weihnachtsbaumabfuhr“: Die Biotonne darf nicht mit dem Baum verschwinden
  const mitBaum = arten.size === 1 && voll.some((t) => /weihnacht|christb|tannenb/.test(ohneUmlaut(t)));
  if (arten.size < 2 && !mitBaum) return [name];
  const out: string[] = [];
  let letzte: Tonnenart | null = null;
  for (const t of voll) {
    const a = tonnenart(t);
    if (a === 'sonst') {
      // „4 wöchentlich“ ist kein eigener Abfall
      if (!KEINE_TONNE.test(ohneUmlaut(t))) continue;
      out.push(t);
    } else if (a === letzte) out[out.length - 1] += `, ${t}`;
    else out.push(t);
    letzte = a;
  }
  return out;
}

/** „Restabfall (14-tägig“ → Klammer zu */
const ganz = (s: string) => (s.split('(').length > s.split(')').length ? `${s})` : s);

const BEHAELTER = /tonne|sack|saeck|behaelt|contain|muell|abfall|abfael|kuebel|eimer|glas|papier|karton/;
/** Was bei allen Tonnen gleich dasteht, sagt nichts: „OSB …“, „… : Löhne“, „… in Theres“, „… Bezirk 3“ */
function gemeinsamesWeg(namen: string[]): Map<string, string> {
  const out = new Map(namen.map((n) => [n, n]));
  const tonnen = namen.filter((n) => tonnenart(n) !== 'sonst');
  if (tonnen.length < 2) return out;
  const w = tonnen.map((n) => n.split(' '));
  const kurz = Math.min(...w.map((x) => x.length)) - 1;
  const gleich = (k: number, hinten: boolean) => {
    const a = w.map((x) => (hinten ? x[x.length - 1 - k] : x[k]));
    return a.every((x) => x === a[0]) && !BEHAELTER.test(ohneUmlaut(a[0]));
  };
  let vorn = 0;
  while (vorn < kurz && gleich(vorn, false)) vorn++;
  let hinten = 0;
  while (vorn + hinten < kurz && gleich(hinten, true)) hinten++;
  if (!vorn && !hinten) return out;
  const vorne = w[0].slice(0, vorn).join(' ');
  const ende = hinten ? w[0].slice(-hinten).join(' ') : '';
  for (const n of namen) {
    let s = n;
    if (vorn && s.startsWith(vorne + ' ')) s = s.slice(vorne.length + 1);
    if (hinten && s.endsWith(' ' + ende)) s = s.slice(0, -ende.length - 1);
    s = s.replace(/^[^\p{L}\p{N}(]+/u, '').replace(/[\s:;,/–-]+$/, '').trim();
    if (s.length >= 3 && tonnenart(s) === tonnenart(n)) out.set(n, s);
  }
  return out;
}

const RANG: Tonnenart[] = ['rest', 'bio', 'papier', 'verpackung', 'glas', 'sonst'];
/** Höchstens so weit in die Zukunft (Regeln ohne Ende) */
const HORIZONT = 800;

export function leseKalender(datei: Uint8Array | string, heute: Day): KalenderErgebnis {
  const text = typeof datei === 'string' ? datei : dateiText(datei);
  const alle = eintraege(text);
  const erg: KalenderErgebnis = { gruppen: [], termine: 0, gelesen: 0, vorbei: 0, abgesagt: 0, nichtGelesen: [], abendStunde: null, warVorabend: false, mehrfach: [], nurHinweis: null, kalender: /BEGIN:V(?:CALENDAR|EVENT)/i.test(text), letzter: null };
  // geänderte Einzeltermine einer Serie: der ursprüngliche Tag entfällt
  const ersetzt = new Map<string, Set<Day>>();
  for (const e of alle) if (e.ersetzt && e.uid) ersetzt.set(e.uid, (ersetzt.get(e.uid) ?? new Set<Day>()).add(e.ersetzt));

  const roh = new Map<string, Set<Day>>();
  /** erster und letzter Tag je Name, auch vergangene */
  const spanne = new Map<string, [Day, Day]>();
  const stunden: number[] = [];
  let vorabend = 0;
  for (const e of alle) {
    const titel = e.titel.replace(/\s+/g, ' ').trim();
    if (!e.start || !titel) {
      erg.termine++;
      // Leere Einträge von früher (oft 01.01.1970) muss niemand nachtragen
      if (e.start && !e.rrule && e.start.tag < heute) {
        erg.vorbei++;
        continue;
      }
      erg.nichtGelesen.push(titel || (e.start?.tag ?? '?'));
      continue;
    }
    let tage: Day[] | null = [e.start.tag];
    if (e.rrule) tage = wiederholungen(e.start.tag, e.rrule, addDays(heute, HORIZONT));
    if (!tage) {
      erg.termine++;
      erg.nichtGelesen.push(titel);
      continue;
    }
    const weg = new Set([...e.exdate, ...(e.ersetzt ? [] : (ersetzt.get(e.uid) ?? []))]);
    tage = [...new Set([...tage, ...e.rdate])].filter((d) => !weg.has(d));
    erg.termine += tage.length;
    if (e.abgesagt) {
      erg.abgesagt += tage.length;
      continue;
    }
    const morgen = MORGEN.test(e.titel);
    const name = aufgeraeumt(e.titel) || titel;
    for (const d0 of tage) {
      const d = morgen ? addDays(d0, 1) : d0;
      const sp = spanne.get(name);
      spanne.set(name, sp ? [d < sp[0] ? d : sp[0], d > sp[1] ? d : sp[1]] : [d, d]);
      if (d < heute) {
        erg.vorbei++;
        if (!erg.letzter || d > erg.letzter) erg.letzter = d;
        continue;
      }
      erg.gelesen++;
      if (morgen) vorabend++;
      else if (e.start.stunde !== null) stunden.push(e.start.stunde);
      roh.set(name, (roh.get(name) ?? new Set<Day>()).add(d));
    }
  }
  erg.warVorabend = vorabend > 0 && vorabend * 2 >= erg.gelesen;
  const spaet = stunden.filter((h) => h >= 15);
  if (spaet.length * 2 > erg.gelesen) erg.abendStunde = spaet.sort((a, b) => a - b)[Math.floor(spaet.length / 2)];

  const kurz = gemeinsamesWeg([...roh.keys()]);
  const gruppen = new Map<string, { name: string; art: Tonnenart; tage: Set<Day>; von: Day; bis: Day }>();
  for (const [name, tage] of roh)
    for (const teil of einzelneTonnen(ohneFuellwort(kurz.get(name) ?? name))) {
      const n = ganz(teil).slice(0, 80);
      const key = ohneUmlaut(n);
      const g = gruppen.get(key) ?? { name: n, art: tonnenart(n), tage: new Set<Day>(), von: '9999-12-31', bis: '0000-01-01' };
      for (const d of tage) g.tage.add(d);
      const [von, bis] = spanne.get(name)!;
      if (von < g.von) g.von = von;
      if (bis > g.bis) g.bis = bis;
      gruppen.set(key, g);
    }
  const liste = [...gruppen.values()].map((g) => ({ name: g.name, art: g.art, tage: [...g.tage].sort(), vorschlag: g.art !== 'sonst', von: g.von, bis: g.bis }));
  // Grüngut ist in der Schweiz die Biotonne, anderswo eine Sammlung zweimal im Jahr
  if (!liste.some((g) => g.art === 'bio'))
    for (const g of liste)
      if (g.art === 'sonst' && GRUEN.test(ohneUmlaut(g.name)) && !KEINE_TONNE.test(ohneUmlaut(g.name)) && g.tage.length >= 8) {
        g.art = 'bio';
        g.vorschlag = true;
      }
  // „Grüne Tonne“ kann vieles sein, aber es ist eine Tonne: lieber vorschlagen als vergessen
  for (const g of liste) if (g.art === 'sonst' && g.tage.length >= 6 && /tonne|sack|saeck|container/.test(ohneUmlaut(g.name)) && !KEINE_TONNE.test(ohneUmlaut(g.name))) g.vorschlag = true;
  // Keine Tonne, höchstens drei Tage und es klingt nach einer Nachricht des Entsorgers („Bitte neu herunterladen“): kein Kalender
  if (liste.length && !liste.some((g) => g.vorschlag) && liste.every((g) => g.art === 'sonst') && liste.reduce((n, g) => n + g.tage.length, 0) <= 3 && liste.every((g) => !KEINE_TONNE.test(ohneUmlaut(g.name)) && (g.name.length >= 60 || NACHRICHT.test(ohneUmlaut(g.name))))) {
    const texte = alle.filter((e) => e.start && !e.abgesagt && e.start.tag >= heute).map((e) => e.titel.replace(/\s+/g, ' ').trim());
    erg.nurHinweis = ([...new Set(texte)].join(' · ') || liste[0].name).slice(0, 400);
    return erg;
  }
  // Keine Tonne erkannt (andere Sprache, eigene Namen): alles vorschlagen, was sich wiederholt
  if (!liste.some((g) => g.vorschlag)) for (const g of liste) g.vorschlag = g.tage.length >= 4;
  liste.sort((a, b) => RANG.indexOf(a.art) - RANG.indexOf(b.art) || b.tage.length - a.tage.length || a.name.localeCompare(b.name));
  erg.gruppen = liste;
  erg.mehrfach = RANG.filter((a) => a !== 'sonst' && liste.filter((g) => g.art === a && g.vorschlag).length > 1);
  return erg;
}

// ---------- Dieselbe Tonne unter anderem Namen (24.12.2026, gleich in App und Dashboard) ----------

export const gleicherName = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase();

/** „Ist ‚Restabfalltonne‘ dieselbe Tonne wie ‚Restmüll‘?“ Eine Frage gilt für alle Objekte, an denen beide vorkommen. */
export interface TonnenFrage {
  key: string;
  /** neue Tonne */
  id: string;
  neu: string;
  /** Name der Leistung, die schon feste Termine hat */
  da: string;
  objekte: string[];
  /** true = dieselbe, false = beide behalten, undefined = noch offen (dann nicht speichern) */
  antwort: boolean | undefined;
}
/**
 * Ein neuer Kalender nennt die Tonne oft anders, als sie am Objekt schon heißt. Ohne Frage liefe beides weiter und die Tonne wäre
 * doppelt fällig.
 *  · Gleicher Name: dieselbe Leistung, ohne Frage.
 *  · Sonst gleiche erkannte Art (nie bei „sonst“): fragen. Ja = die vorhandene bekommt die Termine und behält ihren Namen,
 *    Nein = beide laufen. Zwei Restmülltonnen mit verschiedenem Rhythmus gibt es.
 *  · Jede vorhandene Leistung bekommt nur eine neue Tonne. Passen zwei, kommt die zweite Frage erst nach einem Nein.
 * @param tonnen   die gewählten neuen Tonnen, in der Reihenfolge am Bildschirm
 * @param laufend  laufende Leistungen mit festen Terminen und Vorlage „Mülltonnen“
 */
export function gleicheTonnen<S extends { id: string; name: string; propertyId: string }>(
  tonnen: { id: string; name: string; art: Tonnenart }[],
  laufend: S[],
  objekte: string[],
  antworten: Record<string, boolean | undefined>,
): { fragen: TonnenFrage[]; offen: boolean; ziel: (tonne: string, objekt: string) => S | null } {
  const fragen = new Map<string, TonnenFrage>();
  const ziel = new Map<string, S>();
  for (const o of objekte) {
    const hier = laufend.filter((s) => s.propertyId === o).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : a.id < b.id ? -1 : 1));
    // vergeben oder gerade gefragt: für die nächste neue Tonne nicht mehr zu haben
    const belegt = new Set<string>();
    for (const t of tonnen) {
      const s = hier.find((x) => !belegt.has(x.id) && gleicherName(x.name, t.name));
      if (!s) continue;
      ziel.set(`${t.id}|${o}`, s);
      belegt.add(s.id);
    }
    for (const t of tonnen) {
      if (t.art === 'sonst' || ziel.has(`${t.id}|${o}`)) continue;
      for (const s of hier) {
        if (belegt.has(s.id) || tonnenart(s.name) !== t.art) continue;
        const key = `${t.id}|${s.name.trim().toLowerCase()}`;
        const antwort = antworten[key];
        const f = fragen.get(key) ?? { key, id: t.id, neu: t.name, da: s.name.trim(), objekte: [], antwort };
        if (!f.objekte.includes(o)) f.objekte.push(o);
        fragen.set(key, f);
        if (antwort === false) continue;
        belegt.add(s.id);
        if (antwort) ziel.set(`${t.id}|${o}`, s);
        break;
      }
    }
  }
  const liste = [...fragen.values()];
  return { fragen: liste, offen: liste.some((f) => f.antwort === undefined), ziel: (t, o) => ziel.get(`${t}|${o}`) ?? null };
}

// ---------- Termin-Listen bearbeiten ----------

/** Üblicher Abstand in Tagen (7, 14, 28 …) oder null, wenn es keinen gibt — für „meist alle 14 Tage“ */
export function ueblicherAbstand(tage: Day[]): number | null {
  if (tage.length < 3) return null;
  const n = new Map<number, number>();
  for (let i = 1; i < tage.length; i++) {
    const w = Math.round(daysBetween(tage[i - 1], tage[i]) / 7);
    n.set(w, (n.get(w) ?? 0) + 1);
  }
  const [w, wie] = [...n].sort((a, b) => b[1] - a[1])[0];
  return w >= 1 && wie * 2 > tage.length - 1 ? w * 7 : null;
}

/** Ab einem angetippten Tag alle n Wochen vorausfüllen, bis einschließlich `bis` */
export function vorausfuellen(ab: Day, wochen: number, bis: Day): Day[] {
  const out: Day[] = [];
  for (let d = ab; d <= bis; d = addDays(d, 7 * wochen)) out.push(d);
  return out;
}

/** Wann rausgestellt wird: am Abfuhrtag, am Tag davor oder am letzten Arbeitstag davor (Montag → Freitag) */
export type Rausstellart = 'tag' | 'vortag' | 'arbeitstag';
export const RAUSSTELLEN: Rausstellart[] = ['tag', 'vortag', 'arbeitstag'];
/** Die Art und, beim letzten Arbeitstag, das Gebiet mit seinen Feiertagen: 'arbeitstag:DE-NW'. Ohne Gebiet zählen nur 25.12. und 01.01. */
export type Rausstellen = Rausstellart | `arbeitstag:${Gebiet}`;
export const artVon = (r: Rausstellen): Rausstellart => (r === 'tag' || r === 'vortag' ? r : 'arbeitstag');
export const gebietVon = (r: Rausstellen): Gebiet => (r.startsWith('arbeitstag:') ? r.slice(11) : '');
export const mitGebiet = (r: Rausstellen, g: Gebiet): Rausstellen => (artVon(r) !== 'arbeitstag' ? artVon(r) : istGebiet(g) ? `arbeitstag:${g}` : 'arbeitstag');

/** Rausstelltag zu einem Abfuhrtag. Arbeitstag = Montag bis Freitag, außer an Feiertagen (lib/feiertage.ts) */
export function rausstellTag(abfuhr: Day, regel: Rausstellen): Day {
  if (regel === 'tag') return abfuhr;
  let d = addDays(abfuhr, -1);
  if (regel !== 'vortag') while (isoDow(d) > 5 || istFeiertag(d, gebietVon(regel))) d = addDays(d, -1);
  return d;
}
/** So rechneten die App bis 1.1.10 und das Dashboard bis dahin: ganz ohne Feiertage. Solche Termine sind gespeichert. */
function arbeitstagBisher(abfuhr: Day): Day {
  let d = addDays(abfuhr, -1);
  while (isoDow(d) > 5) d = addDays(d, -1);
  return d;
}
/**
 * Hat die App diesen Tag als letzten Arbeitstag gerechnet: mit einem dieser Gebiete, ohne Gebiet oder nach der früheren Rechnung?
 * Alles andere hat jemand von Hand verschoben.
 */
export const istArbeitstagRechnung = (raus: Day, abfuhr: Day, gebiete: readonly Gebiet[] = []): boolean =>
  raus === arbeitstagBisher(abfuhr) || raus === rausstellTag(abfuhr, 'arbeitstag') || gebiete.some((g) => raus === rausstellTag(abfuhr, mitGebiet('arbeitstag', g)));
/** Passt der gespeicherte Rausstelltag zur Einstellung, nach der heutigen oder einer früheren Rechnung? */
const passtZu = (raus: Day, abfuhr: Day, r: Rausstellen): boolean => raus === rausstellTag(abfuhr, r) || (artVon(r) === 'arbeitstag' && istArbeitstagRechnung(raus, abfuhr));

/** Termine, wie sie gespeichert werden: Rausstelltage und an derselben Stelle der Abfuhrtag dazu */
export interface TerminListe {
  dueDates: Day[];
  dueUntil: Day[];
}
type Liste = { dueDates?: Day[] | null; dueUntil?: Day[] | null };
type Paar = [raus: Day, abfuhr: Day];

export const paare = (l: Liste | null | undefined): Paar[] => (l?.dueDates ?? []).map((d, i) => [d, l?.dueUntil?.[i] ?? d]);
/** Sortiert, je Rausstelltag einmal (dann der frühere Abfuhrtag) — wie od_termine in der Datenbank */
export function ausPaaren(p: Paar[]): TerminListe {
  const m = new Map<Day, Day>();
  for (const [d, u] of p) if (!m.has(d) || u < m.get(d)!) m.set(d, u);
  const dueDates = [...m.keys()].sort();
  return { dueDates, dueUntil: dueDates.map((d) => m.get(d)!) };
}
/** vor `schnitt` gilt die alte Liste, ab `schnitt` die neue — wie od_termine_mix in der Datenbank */
export const mischen = (alt: Liste, neu: Liste, schnitt: Day): TerminListe =>
  ausPaaren([...paare(alt).filter(([d]) => d < schnitt), ...paare(neu).filter(([d]) => d >= schnitt)]);

export const abfuhrTage = (l: Liste): Day[] => [...new Set(paare(l).map(([, u]) => u))].sort();

/** Abfuhrtage → gespeicherte Termine. Liegt der Rausstelltag schon zurück, die Abfuhr aber noch nicht, wird es heute. */
export function ausAbfuhrTagen(abfuhr: Day[], regel: Rausstellen, heute: Day): TerminListe {
  return ausPaaren(
    abfuhr
      .filter((d) => d >= heute)
      .map((d): Paar => {
        const raus = rausstellTag(d, regel);
        return [raus < heute ? heute : raus, d];
      })
  );
}

/**
 * Welche der drei Möglichkeiten gilt für die kommenden Termine? Die, die am häufigsten passt. Ohne eine Abfuhr am Sonntag oder
 * Montag sind „Tag davor“ und „letzter Arbeitstag davor“ derselbe Tag: Dann entscheiden der Reihe nach `weitere` und `gemerkt`,
 * dann die vergangenen Termine (im Jänner ist der alte Plan schon abgelaufen), zuletzt gilt der Tag davor. Entschieden wird immer
 * nur unter denen, die vorher gleich gut passten.
 * @param l        die Leistung, um die es geht (oder mehrere, zusammen gezählt)
 * @param weitere  alle laufenden Tonnen des Betriebs
 * @param gemerkt  zuletzt gewählte Einstellung
 * @param gebiet   gewählte Feiertage: Auch damit gerechnete Tage zählen für den letzten Arbeitstag, und das Ergebnis trägt sie
 */
export function rausstellenVon(l: Liste | Liste[], heute: Day, weitere: Liste[] = [], gemerkt: Rausstellen | null = null, gebiet: Gebiet = ''): Rausstellen {
  const eigen = Array.isArray(l) ? l : [l];
  const beste = (von: Rausstellen[], listen: Liste[], vorbei: boolean): Rausstellen[] => {
    const treffer = von.map((r) => listen.reduce((n, x) => n + passt(x, r, heute, vorbei), 0));
    return von.filter((_, i) => treffer[i] === Math.max(...treffer));
  };
  let offen = beste(beste(RAUSSTELLEN.map((r) => mitGebiet(r, gebiet)), eigen, false), weitere, false);
  const wie = gemerkt && mitGebiet(gemerkt, gebiet);
  if (wie && offen.includes(wie)) return wie;
  offen = beste(beste(offen, eigen, true), weitere, true);
  return offen.includes('vortag') ? 'vortag' : offen[0];
}
const passt = (l: Liste, r: Rausstellen, heute: Day, vorbei = false): number => paare(l).filter(([d, u]) => d > heute !== vorbei && passtZu(d, u, r)).length;

/** Termine, die nicht mehr geändert werden: Rausstelltag vorbei (oder heute, wenn heute schon erledigt) */
const fest = (alt: Liste | null, ab: Day): Paar[] => paare(alt).filter(([d]) => d < ab);

/** Abfuhrtage, die man noch ändern kann. Ist für eine Abfuhr schon rausgestellt (oder der Rausstelltag vorbei), gehört sie nicht dazu. */
export const offeneAbfuhren = (l: Liste, heute: Day, heuteErledigt = false): Day[] => {
  const ab = heuteErledigt ? addDays(heute, 1) : heute;
  const weg = new Set(fest(l, ab).map(([, u]) => u));
  return abfuhrTage(l).filter((d) => d >= heute && !weg.has(d));
};

/**
 * Neue Abfuhrtage in eine vorhandene Liste. Vergangenes bleibt, wie es war (der Server lässt es auch nicht anders zu), und eine
 * Abfuhr, deren Rausstelltag schon vorbei ist, kommt nicht ein zweites Mal hinein. Bleibt die Einstellung zum Rausstellen dieselbe,
 * behält ein Abfuhrtag, den es schon gab, seinen Rausstelltag (auch den von Hand verschobenen). Nur was die App selbst mit anderen
 * Feiertagen gerechnet hat, wird neu gerechnet; die Warnung beim Übernehmen nennt es (lib/abfuhrPlan.ts). Wäre der neue Tag schon
 * vorbei, bleibt der alte.
 * @param zeitraum       Ein neuer Kalender ersetzt nur den Zeitraum, den er selbst nennt (KalenderGruppe von/bis); null = alles Künftige
 * @param heuteErledigt  heute schon ein Einsatz mit dieser Leistung: dann bleibt auch der heutige Termin
 * @param vorher         Gebiete, mit denen die vorhandenen Termine gerechnet sein können (lib/feiertagWahl.ts)
 */
export function neueTermine(alt: Liste | null, abfuhr: Day[], regel: Rausstellen, heute: Day, zeitraum: { von: Day; bis: Day } | null = null, heuteErledigt = false, vorher: readonly Gebiet[] = []): TerminListe {
  const ab = heuteErledigt ? addDays(heute, 1) : heute;
  const bleibt = fest(alt, ab);
  const weg = new Set(bleibt.map(([, u]) => u));
  const gleicheRegel = !!alt && passt(alt, regel, heute) === passt(alt, rausstellenVon(alt, heute, [], null, gebietVon(regel)), heute);
  const veraltet = ([d, u]: Paar) => rechnetAnders(d, u, regel, vorher) && rausstellTag(u, regel) >= ab;
  const schonDa = new Map(gleicheRegel ? paare(alt).filter((p) => p[0] >= ab && !veraltet(p)).map(([d, u]) => [u, d]) : []);
  const neu = paare(ausAbfuhrTagen(abfuhr.filter((d) => !weg.has(d)), regel, ab)).map(([d, u]): Paar => [schonDa.get(u) ?? d, u]);
  const daneben = zeitraum ? paare(alt).filter(([d, u]) => d >= ab && (u < zeitraum.von || u > zeitraum.bis)) : [];
  return ausPaaren([...bleibt, ...daneben, ...neu]);
}

/** Hat die App diesen Tag mit anderen Feiertagen gerechnet, als jetzt gelten? */
const rechnetAnders = (raus: Day, abfuhr: Day, regel: Rausstellen, vorher: readonly Gebiet[]): boolean =>
  raus !== rausstellTag(abfuhr, regel) &&
  (artVon(regel) === 'arbeitstag' ? istArbeitstagRechnung(raus, abfuhr, vorher) : raus !== rausstellTag(abfuhr, 'arbeitstag') && raus !== arbeitstagBisher(abfuhr) && istArbeitstagRechnung(raus, abfuhr, vorher));

/** Ein Termin, bei dem sich mit anderen Feiertagen das Rausstellen ändert */
export interface Umstellung {
  abfuhr: Day;
  bisher: Day;
  jetzt: Day;
}
/**
 * Andere Feiertage gewählt: Welche Termine lägen damit an einem anderen Tag? Geändert wird hier nichts, das macht umstellen() nach
 * einem Ja. Von Hand Verschobenes und Tonnen, die „Am Tag davor“ rauskommen, sind nicht dabei.
 * @returns tage: lassen sich ändern · vorbei: der neue Tag wäre schon vorbei oder ist belegt, es bleibt beim bisherigen
 */
export function umstellungen(l: Liste, gebiet: Gebiet, heute: Day, heuteErledigt = false, vorher: readonly Gebiet[] = []): { tage: Umstellung[]; vorbei: Umstellung[] } {
  const ab = heuteErledigt ? addDays(heute, 1) : heute;
  const regel = mitGebiet('arbeitstag', gebiet);
  const alle = paare(l);
  // Zeigen die Termine deutlich „Am Tag davor“ oder „Am Abfuhrtag“, gibt es nichts zu fragen
  const zaehl = (f: (p: Paar) => boolean) => alle.filter(([d]) => d > heute).filter(f).length;
  const arbeitstag = zaehl(([d, u]) => istArbeitstagRechnung(d, u, [gebiet, ...vorher]));
  if ((['tag', 'vortag'] as const).some((r) => zaehl(([d, u]) => d === rausstellTag(u, r)) > arbeitstag)) return { tage: [], vorbei: [] };
  const aus = { tage: [] as Umstellung[], vorbei: [] as Umstellung[] };
  const belegt = new Set(alle.map(([d]) => d));
  for (const [bisher, abfuhr] of alle) {
    if (bisher < ab || !rechnetAnders(bisher, abfuhr, regel, vorher)) continue;
    const jetzt = rausstellTag(abfuhr, regel);
    const geht = jetzt >= ab && !belegt.has(jetzt);
    (geht ? aus.tage : aus.vorbei).push({ abfuhr, bisher, jetzt });
    if (geht) belegt.add(jetzt);
  }
  return aus;
}
/** Die bestätigten Änderungen eintragen. Alles andere bleibt, wie es ist. */
export function umstellen(l: Liste, tage: readonly Umstellung[]): TerminListe {
  return ausPaaren(paare(l).map(([d, u]): Paar => [tage.find((x) => x.bisher === d && x.abfuhr === u)?.jetzt ?? d, u]));
}

/** Einen Abfuhrtag im Monatskalender antippen: kommt dazu oder geht weg. Feste (vergangene) Termine bleiben. */
export function tagUmschalten(l: Liste, abfuhr: Day, regel: Rausstellen, heute: Day, heuteErledigt = false): TerminListe {
  const ab = heuteErledigt ? addDays(heute, 1) : heute;
  const alle = paare(l);
  if (abfuhr < heute || fest(l, ab).some(([, u]) => u === abfuhr)) return ausPaaren(alle);
  if (alle.some(([, u]) => u === abfuhr)) return ausPaaren(alle.filter(([, u]) => u !== abfuhr));
  return ausPaaren([...alle, ...paare(ausAbfuhrTagen([abfuhr], regel, ab))]);
}

/** Mehrere Abfuhrtage dazu („alle 14 Tage weiter ausfüllen“): Was schon da ist, bleibt samt von Hand verschobenem Rausstelltag. */
export function tageDazu(l: Liste, abfuhr: Day[], regel: Rausstellen, heute: Day, heuteErledigt = false): TerminListe {
  const ab = heuteErledigt ? addDays(heute, 1) : heute;
  const alle = paare(l);
  const da = new Set(alle.map(([, u]) => u));
  return ausPaaren([...alle, ...paare(ausAbfuhrTagen(abfuhr.filter((d) => !da.has(d)), regel, ab))]);
}

/** Einen einzelnen Rausstelltag um n Tage verschieben (Feiertag). null = geht nicht: vorbei, nach der Abfuhr, zu früh oder belegt. */
export function rausVerschieben(l: Liste, raus: Day, n: number, heute: Day, heuteErledigt = false): TerminListe | null {
  const ab = heuteErledigt ? addDays(heute, 1) : heute;
  const alle = paare(l);
  const p = alle.find(([d]) => d === raus);
  if (!p || raus < ab) return null;
  const neu = addDays(raus, n);
  if (neu < ab || neu > p[1] || daysBetween(neu, p[1]) > MAX_VORLAUF || alle.some(([d]) => d === neu)) return null;
  return ausPaaren(alle.map((x): Paar => (x === p ? [neu, p[1]] : x)));
}

/** Ab so vielen Tagen vor der letzten Abfuhr erinnert die App an den neuen Kalender */
export const WARNUNG_TAGE = 30;
/** Tage bis zur letzten Abfuhr, wenn sie bald kommt oder schon vorbei ist (dann negativ). null = noch genug Zeit oder keine Termine. */
export function terminEnde(s: Liste & { cadence: string; active: boolean }, heute: Day): number | null {
  if (s.cadence !== 'dates' || !s.active || !s.dueDates?.length) return null;
  const n = daysBetween(heute, abfuhrTage(s)[abfuhrTage(s).length - 1]);
  return n <= WARNUNG_TAGE ? n : null;
}
