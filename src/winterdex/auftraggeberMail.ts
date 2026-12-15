// Auftraggeber-Bericht (15.12.2026): Inhalt der Nachweis-Mail an den Auftraggeber eines Objekts (Hausverwaltung, Firma,
// Eigentümer). EINE Quelle für alle Seiten:
//   · Server: Edge Function „auftraggeber-bericht“ (supabase/functions/auftraggeber-bericht, gebaut mit
//     `cd backend && npm run edge:bericht` — bündelt GENAU diese Datei hinein)
//   · App: Vorschau „So sieht die Mail aus“ (KundenLinkScreen) zeigt dieselben Texte aus berichtModell()
//   · Dashboard: wortgleiche Kopie in dexware-dashboard src/winterdex/auftraggeberMail.ts (Vorschau als echte Mail-HTML).
//     Beide Tests prüfen den Fingerabdruck — nach jeder Änderung hier die Kopie mitziehen und die sha in beiden eintragen.
// Darum OHNE Abhängigkeiten (kein React Native, kein Supabase) und ohne Gerätezeit: Uhrzeiten immer in der Zeitzone des
// Betriebs (zone), nie über toISOString (UTC-Tag).
//
// Grundsätze (Prüfbericht-Regel „exakt“): nur was der Server gespeichert hat — Beginn/Ende, Maßnahme, Streumittel, GPS nur
// als Zustand (wie die Nachweis-Seite), „Nachgetragen“, verspäteter Server-Eingang, Prüfcode. Nichts geschönt, keine
// Koordinaten, keine Notizen. Ton: „Sie“ (der Empfänger ist der Auftraggeber, nicht der Betrieb). Keine Werbung — einzige
// Markenzeile „Nachweis erstellt mit WinterDex“ (ohne Link).
// Getestet in scripts/test-auftraggeber-bericht.js und supabase/tests/auftraggeber-bericht-edge.test.mjs.

export type BerichtGps = 'vor_ort' | 'gps' | 'ohne';

export interface BerichtWetter {
  temp_c?: number | null;
  snowfall_cm?: number | null;
  precip_mm?: number | null;
  wind_kmh?: number | null;
  source?: string | null;
}

export interface BerichtEinsatz {
  id: string;
  /** ISO-Zeitpunkt */
  beginn: string;
  ende?: string | null;
  /** cleared | gritted | cleared_gritted | checked_no_action */
  massnahme: string;
  streumittel?: string | null;
  menge?: string | null;
  /** hand | geraet | fahrzeug */
  ausfuehrung?: string | null;
  /** trocken | nass | glaette | schnee | eisregen */
  zustand?: string | null;
  gps: BerichtGps;
  nachgetragen?: boolean | null;
  /** Server-Eingang (ISO) */
  eingang?: string | null;
  pruefcode?: string | null;
  fotos?: number | null;
  /** nur wenn der Betrieb Namen/Kürzel für den Kunden-Link eingeschaltet hat */
  mitarbeiter?: string | null;
  wetter?: BerichtWetter | null;
}

/** Ein schon gemeldeter Einsatz, den der Betrieb danach storniert hat (Korrektur in der nächsten Mail). */
export interface BerichtStorno {
  beginn: string;
  massnahme: string;
}

export interface BerichtObjekt {
  name: string;
  adresse?: string | null;
  auftraggeber?: string | null;
  /** volle Adresse der Nachweis-Seite (Kunden-Link) oder null */
  link?: string | null;
  einsaetze: BerichtEinsatz[];
  stornos?: BerichtStorno[];
  /** Einsätze über der Obergrenze je Mail — kommen mit dem nächsten Bericht */
  weitere?: number;
}

export interface BerichtDaten {
  betrieb: { name: string; farbe?: string | null };
  /** IANA-Zone des Betriebs (Europe/Vienna …); leer = Gerätezeit (nur App-Vorschau) */
  zone?: string | null;
  objekte: BerichtObjekt[];
  abmeldenUrl: string;
  datenschutzUrl: string;
}

export interface ModellZeile {
  zeit: string;
  was: string;
  details: string[];
  gps: { art: BerichtGps; text: string };
  merk: string[];
  pruefcode: string | null;
}

export interface ModellTag {
  tag: string;
  ueberschrift: string;
  zeilen: ModellZeile[];
}

export interface ModellObjekt {
  name: string;
  adresse: string | null;
  zusammenfassung: string;
  tage: ModellTag[];
  weitere: string | null;
  korrekturen: string[];
  link: string | null;
  linkText: string;
}

export interface BerichtModell {
  betreff: string;
  /** unsichtbare Vorschauzeile im Postfach */
  vorschauzeile: string;
  betrieb: string;
  farbe: string;
  titel: string;
  zeitraum: string;
  anrede: string;
  einleitung: string;
  objekte: ModellObjekt[];
  antwort: string;
  warum: string;
  wetterHinweis: string | null;
  abmeldenText: string;
  abmeldenUrl: string;
  datenschutzUrl: string;
  marke: string;
  einsaetze: number;
  stornos: number;
}

export const MARKE = 'Nachweis erstellt mit WinterDex';
export const STANDARD_FARBE = '#1d4ed8';

// Absender (Entscheidung 15.12.2026): Name „{Betrieb} über WinterDex“, Adresse support@dexware.app; Antworten gehen per
// Reply-To an den Betrieb. Hier, damit Server und Vorschau (App, Dashboard) denselben Namen zeigen.
export const ABSENDER_ADRESSE = 'support@dexware.app';
export const ABSENDER_VORLAGE = '{betrieb} über WinterDex';
/** Ohne Betriebsnamen (oder wenn er nur aus gesperrten Zeichen besteht). */
export const ABSENDER_ERSATZ = 'Dexware Support';
export const ABSENDER_MAX = 70;

function kopfSauber(s: string): string {
  return s.replace(/["<>\r\n\t\\]+/g, ' ').replace(/\s+/g, ' ').trim();
}

/** Name im Absender: „{betrieb}“ wird ersetzt; ohne Anführungszeichen, spitze Klammern, Zeilenumbrüche (Kopfzeilen-Schutz).
 *  Zu lang → der Betriebsname wird gekürzt, „über WinterDex“ bleibt stehen. */
export function absenderName(betrieb: string | null | undefined, vorlage?: string | null): string {
  const v = kopfSauber(vorlage ?? '') || ABSENDER_VORLAGE;
  const teile = v.split('{betrieb}');
  if (teile.length === 1) return v.length > ABSENDER_MAX ? v.slice(0, ABSENDER_MAX - 1).trimEnd() + '…' : v;
  const b = kopfSauber(betrieb ?? '');
  if (!b) return ABSENDER_ERSATZ;
  const platz = Math.max(8, Math.floor((ABSENDER_MAX - teile.join('').length) / (teile.length - 1)));
  const kurz = b.length <= platz ? b : b.slice(0, platz - 1).trimEnd() + '…';
  return kopfSauber(teile.join(kurz));
}

/** „Von:“ wie im Postfach des Auftraggebers. */
export function absenderAnzeige(betrieb: string | null | undefined, vorlage?: string | null, adresse: string = ABSENDER_ADRESSE): string {
  return `${absenderName(betrieb, vorlage)} <${adresse}>`;
}
/** Höchstens so viele Einsätze je Mail (Rest im nächsten Bericht; der Link zeigt immer alle). */
export const MAX_EINSAETZE_JE_MAIL = 300;

export const MASSNAHME_TEXT: Record<string, string> = {
  cleared: 'Geräumt',
  gritted: 'Gestreut',
  cleared_gritted: 'Geräumt + gestreut',
  checked_no_action: 'Kontrolliert – keine Maßnahme nötig',
};
const AUSFUEHRUNG_TEXT: Record<string, string> = { hand: 'von Hand', geraet: 'mit Gerät', fahrzeug: 'mit Fahrzeug' };
const ZUSTAND_TEXT: Record<string, string> = { trocken: 'trocken', nass: 'nass', glaette: 'Reif/Glätte', schnee: 'Schnee', eisregen: 'Eisregen' };
export const GPS_TEXT: Record<BerichtGps, string> = {
  vor_ort: 'Vor Ort per GPS bestätigt',
  gps: 'GPS-Stempel vorhanden, am Objekt nicht bestätigt',
  ohne: 'Ohne GPS-Stempel',
};
const WOCHENTAG = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
const WT_KURZ = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
/** Ab so viel Abstand zwischen Ende und Server-Eingang wird der Eingang genannt (Funkloch, spät übertragen). */
const EINGANG_SPAET_MS = 2 * 3600 * 1000;

// ------------------------------------------------------------------------------------------------------------ Zeit
const zwei = (n: number) => String(n).padStart(2, '0');

interface Teile {
  j: number;
  m: number;
  t: number;
  h: number;
  min: number;
}

/** Kalenderteile eines Zeitpunkts in der Zone (ohne Zone: Gerätezeit). null bei ungültigem Zeitpunkt. */
export function zeitTeile(iso: string, zone?: string | null): Teile | null {
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return null;
  if (zone) {
    try {
      const p: Record<string, string> = {};
      for (const x of new Intl.DateTimeFormat('en-GB', {
        timeZone: zone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      }).formatToParts(d)) p[x.type] = x.value;
      const h = Number(p.hour) % 24;
      return { j: Number(p.year), m: Number(p.month), t: Number(p.day), h, min: Number(p.minute) };
    } catch {
      /* unbekannte Zone → Gerätezeit */
    }
  }
  return { j: d.getFullYear(), m: d.getMonth() + 1, t: d.getDate(), h: d.getHours(), min: d.getMinutes() };
}

const tagSchluessel = (x: Teile) => `${x.j}-${zwei(x.m)}-${zwei(x.t)}`;
const uhr = (x: Teile) => `${zwei(x.h)}:${zwei(x.min)}`;
const wochentag = (x: Teile) => new Date(Date.UTC(x.j, x.m - 1, x.t, 12)).getUTCDay();

/** JJJJ-MM-TT → „15.12.2026“ */
export function datumKurz(tag: string): string {
  const m = tag.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}.${m[2]}.${m[1]}` : tag;
}

/** JJJJ-MM-TT → „Dienstag, 15.12.2026“ */
export function tagLang(tag: string): string {
  const [j, m, t] = tag.split('-').map(Number);
  return `${WOCHENTAG[new Date(Date.UTC(j, m - 1, t, 12)).getUTCDay()]}, ${datumKurz(tag)}`;
}

/** Spanne zweier Kalendertage: „15.12.2026“ · „14.–15.12.2026“ · „30.11.–01.12.2026“ · „31.12.2026–01.01.2027“ */
export function tagSpanne(von: string, bis: string): string {
  if (von === bis) return datumKurz(von);
  const [vj, vm, vt] = von.split('-');
  const [bj, bm, bt] = bis.split('-');
  if (vj !== bj) return `${datumKurz(von)}–${datumKurz(bis)}`;
  if (vm !== bm) return `${vt}.${vm}.–${bt}.${bm}.${bj}`;
  return `${vt}.–${bt}.${bm}.${bj}`;
}

/** „04:12–04:38 Uhr“ · „ab 04:12 Uhr“ · „23:50–00:20 Uhr (bis Mi 16.12.)“ */
export function zeitSpanne(beginn: string, ende: string | null | undefined, zone?: string | null): string {
  const a = zeitTeile(beginn, zone);
  if (!a) return '';
  const b = ende ? zeitTeile(ende, zone) : null;
  if (!b) return `ab ${uhr(a)} Uhr`;
  if (tagSchluessel(a) === tagSchluessel(b)) return `${uhr(a)}–${uhr(b)} Uhr`;
  return `${uhr(a)}–${uhr(b)} Uhr (bis ${WT_KURZ[wochentag(b)]} ${zwei(b.t)}.${zwei(b.m)}.)`;
}

/** „15.12. 09:14 Uhr“ */
function zeitpunktKurz(iso: string, zone?: string | null): string {
  const x = zeitTeile(iso, zone);
  return x ? `${zwei(x.t)}.${zwei(x.m)}. ${uhr(x)} Uhr` : '';
}

// ------------------------------------------------------------------------------------------------------------ Texte
function zahl(n: number): string {
  const r = Math.round(n * 10) / 10;
  return (Object.is(r, -0) ? 0 : r).toString().replace('.', ',').replace('-', '−');
}

/** Wetter wie im Dashboard/auf der Nachweis-Seite: „−2,5 °C · Schneefall 1,5 cm“ (leer = keine Angabe). */
export function wetterText(w: BerichtWetter | null | undefined): string {
  if (!w) return '';
  const t: string[] = [];
  if (typeof w.temp_c === 'number' && Number.isFinite(w.temp_c)) t.push(`${zahl(w.temp_c)} °C`);
  if (typeof w.snowfall_cm === 'number' && w.snowfall_cm > 0) t.push(`Schneefall ${zahl(w.snowfall_cm)} cm`);
  else if (typeof w.precip_mm === 'number' && w.precip_mm > 0) t.push(`Niederschlag ${zahl(w.precip_mm)} mm`);
  if (typeof w.wind_kmh === 'number' && w.wind_kmh >= 20) t.push(`Wind ${zahl(w.wind_kmh)} km/h`);
  return t.join(' · ');
}

const sauber = (s: string | null | undefined) => (s ?? '').replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim();
const kuerzen = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s);

export function massnahmeText(a: string): string {
  return MASSNAHME_TEXT[a] ?? 'Einsatz';
}

function zeile(e: BerichtEinsatz, zone?: string | null): ModellZeile {
  const details: string[] = [];
  const streu = sauber(e.streumittel);
  const menge = sauber(e.menge);
  if (streu && e.massnahme !== 'checked_no_action') details.push(menge ? `${streu} (${menge})` : streu);
  const aus = e.ausfuehrung ? AUSFUEHRUNG_TEXT[e.ausfuehrung] : undefined;
  if (aus) details.push(aus);
  const zu = e.zustand ? ZUSTAND_TEXT[e.zustand] : undefined;
  if (zu) details.push(`Zustand vor Ort: ${zu}`);
  const w = wetterText(e.wetter);
  if (w) details.push(`Wetter: ${w}`);
  const fotos = Math.max(0, Math.floor(Number(e.fotos) || 0));
  if (fotos > 0) details.push(fotos === 1 ? '1 Foto' : `${fotos} Fotos`);
  const ma = sauber(e.mitarbeiter);
  if (ma) details.push(`Erfasst von ${kuerzen(ma, 40)}`);

  const merk: string[] = [];
  if (e.nachgetragen) merk.push('Nachgetragen');
  if (e.eingang) {
    const bezug = Date.parse(e.ende || e.beginn);
    const ein = Date.parse(e.eingang);
    if (Number.isFinite(bezug) && Number.isFinite(ein) && ein - bezug > EINGANG_SPAET_MS) merk.push(`Server-Eingang ${zeitpunktKurz(e.eingang, zone)}`);
  }
  const gps: BerichtGps = e.gps === 'vor_ort' || e.gps === 'gps' ? e.gps : 'ohne';
  const code = sauber(e.pruefcode);
  return {
    zeit: zeitSpanne(e.beginn, e.ende, zone),
    was: massnahmeText(e.massnahme),
    details,
    gps: { art: gps, text: GPS_TEXT[gps] },
    merk,
    pruefcode: /^[0-9a-f]{6,64}$/i.test(code) ? code.slice(0, 12) : null,
  };
}

const einsaetzeText = (n: number) => (n === 1 ? '1 Einsatz' : `${n} Einsätze`);

/** Mail-Inhalt aus den Daten (Server: Edge Function; App: Vorschau). Wirft nie. */
export function berichtModell(d: BerichtDaten): BerichtModell {
  const zone = d.zone || null;
  const betrieb = kuerzen(sauber(d.betrieb.name) || 'Ihr Winterdienst', 80);
  const farbe = /^#[0-9a-f]{6}$/i.test(d.betrieb.farbe ?? '') ? (d.betrieb.farbe as string) : STANDARD_FARBE;
  const alleTage = new Set<string>();
  /** Tage der Korrekturen — zählen für Zeitraum/Betreff nur, wenn die Mail sonst nichts enthält */
  const korrekturTage = new Set<string>();
  let nEins = 0;
  let nStorno = 0;

  const objekte: ModellObjekt[] = d.objekte
    .filter((o) => o.einsaetze.length > 0 || (o.stornos?.length ?? 0) > 0)
    .map((o) => {
      const sortiert = [...o.einsaetze].sort((a, b) => Date.parse(a.beginn) - Date.parse(b.beginn) || a.id.localeCompare(b.id));
      const tage = new Map<string, ModellZeile[]>();
      for (const e of sortiert) {
        const x = zeitTeile(e.beginn, zone);
        if (!x) continue;
        const k = tagSchluessel(x);
        alleTage.add(k);
        if (!tage.has(k)) tage.set(k, []);
        tage.get(k)!.push(zeile(e, zone));
        nEins++;
      }
      const korrekturen = (o.stornos ?? [])
        .map((s) => {
          const x = zeitTeile(s.beginn, zone);
          if (!x) return '';
          korrekturTage.add(tagSchluessel(x));
          nStorno++;
          return `Der Einsatz vom ${WT_KURZ[wochentag(x)]} ${zwei(x.t)}.${zwei(x.m)}.${x.j}, ${uhr(x)} Uhr (${massnahmeText(s.massnahme)}) wurde vom Betrieb storniert und gilt nicht mehr.`;
        })
        .filter(Boolean);
      const weitere = Math.max(0, Math.floor(Number(o.weitere) || 0));
      const n = sortiert.length;
      const vorOrt = sortiert.filter((e) => e.gps === 'vor_ort').length;
      const zusammenfassung =
        n === 0
          ? 'Korrektur'
          : `${einsaetzeText(n)}${vorOrt === n ? ' · alle vor Ort per GPS bestätigt' : vorOrt > 0 ? ` · ${vorOrt} vor Ort per GPS bestätigt` : ''}`;
      return {
        name: kuerzen(sauber(o.name) || 'Objekt', 120),
        adresse: sauber(o.adresse) || null,
        zusammenfassung,
        tage: [...tage.entries()].map(([tag, zeilen]) => ({ tag, ueberschrift: tagLang(tag), zeilen })),
        weitere: weitere > 0 ? `+ ${einsaetzeText(weitere)} mehr – kommen mit dem nächsten Bericht und stehen schon jetzt im Nachweis.` : null,
        korrekturen,
        link: o.link && /^https:\/\//.test(o.link) ? o.link : null,
        linkText: 'Nachweis mit Fotos ansehen (als PDF speicherbar)',
      };
    });

  const tage = [...(alleTage.size ? alleTage : korrekturTage)].sort();
  const zeitraum = tage.length === 0 ? '' : tage.length === 1 ? tagLang(tage[0]) : tagSpanne(tage[0], tage[tage.length - 1]);
  const datum = tage.length === 0 ? '' : tagSpanne(tage[0], tage[tage.length - 1]);
  const objektTeil = objekte.length === 1 ? kuerzen(objekte[0].name, 60) : `${objekte.length} Objekte`;
  const nurKorrektur = nEins === 0 && nStorno > 0;
  const betreff = sauber(
    nurKorrektur
      ? `${betrieb}: Korrektur zum Winterdienst-Nachweis – ${objektTeil}`
      : `${betrieb}: Winterdienst-Nachweis ${datum} – ${objektTeil}`,
  );
  const einleitung = nurKorrektur
    ? `${betrieb} hat einen schon gemeldeten Einsatz storniert:`
    : `${betrieb} hat diese Winterdienst-Einsätze dokumentiert:`;
  const vorschauzeile = nurKorrektur
    ? `Korrektur: ${nStorno === 1 ? '1 Einsatz storniert' : `${nStorno} Einsätze storniert`}`
    : `${einsaetzeText(nEins)} · ${objekte.length === 1 ? objekte[0].name : `${objekte.length} Objekte`} · ${datum}`;
  const mitWetter = d.objekte.some((o) => o.einsaetze.some((e) => wetterText(e.wetter)));

  return {
    betreff,
    vorschauzeile: kuerzen(sauber(vorschauzeile), 140),
    betrieb,
    farbe,
    titel: 'Winterdienst-Nachweis',
    zeitraum,
    anrede: 'Guten Tag,',
    einleitung,
    objekte,
    antwort: `Fragen zu einem Einsatz? Antworten Sie einfach auf diese Mail – die Antwort geht direkt an ${betrieb}.`,
    warum: `Sie bekommen diese Mail automatisch nach Tagen mit Einsatz, weil ${betrieb} Ihnen die Nachweise für ${objekte.length === 1 ? 'dieses Objekt' : 'diese Objekte'} schickt. An Tagen ohne Einsatz kommt keine Mail.`,
    wetterHinweis: mitWetter ? 'Die Wetterangaben wurden zum Einsatzzeitpunkt automatisch abgerufen (Wetterdienst-Daten, keine Messung vor Ort).' : null,
    abmeldenText: 'Keine Nachweis-Mails mehr? Hier abmelden',
    abmeldenUrl: d.abmeldenUrl,
    datenschutzUrl: d.datenschutzUrl,
    marke: MARKE,
    einsaetze: nEins,
    stornos: nStorno,
  };
}

// ------------------------------------------------------------------------------------------------------------ HTML
export function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

const GPS_FARBE: Record<BerichtGps, string> = { vor_ort: '#15803d', gps: '#b45309', ohne: '#6b7280' };
const SCHRIFT = "font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;";

/**
 * Mail als HTML: Tabellen + Inline-Stile (Outlook, Gmail, Apple Mail), höchstens 600 px breit, ohne Bilder, ohne
 * Zählpixel, ohne externe Schriften. Jeder Text geht durch esc().
 */
export function berichtHtml(m: BerichtModell): string {
  const f = esc(m.farbe);
  const objekte = m.objekte
    .map((o) => {
      const tage = o.tage
        .map(
          (t) =>
            `<tr><td style="padding:14px 0 4px;${SCHRIFT}font-size:13px;font-weight:700;color:#374151;">${esc(t.ueberschrift)}</td></tr>` +
            t.zeilen
              .map(
                (z) =>
                  `<tr><td style="padding:8px 0 10px;border-top:1px solid #e5e7eb;${SCHRIFT}">` +
                  `<div style="font-size:15px;color:#111827;"><strong>${esc(z.zeit)}</strong> &nbsp;${esc(z.was)}</div>` +
                  (z.details.length ? `<div style="font-size:13px;color:#4b5563;margin-top:3px;">${z.details.map(esc).join(' · ')}</div>` : '') +
                  `<div style="font-size:13px;margin-top:3px;color:${GPS_FARBE[z.gps.art]};">${z.gps.art === 'vor_ort' ? '&#10003; ' : ''}${esc(z.gps.text)}` +
                  (z.merk.length ? ` <span style="color:#b45309;">· ${z.merk.map(esc).join(' · ')}</span>` : '') +
                  `</div>` +
                  (z.pruefcode ? `<div style="font-size:11px;color:#9ca3af;margin-top:3px;">Prüfcode ${esc(z.pruefcode)}</div>` : '') +
                  `</td></tr>`,
              )
              .join(''),
        )
        .join('');
      const korrekturen = o.korrekturen
        .map(
          (k) =>
            `<tr><td style="padding:10px 12px;background:#fef3c7;border-radius:6px;${SCHRIFT}font-size:13px;color:#92400e;">&#9888; Korrektur: ${esc(k)}</td></tr>`,
        )
        .join('<tr><td style="height:6px;"></td></tr>');
      return (
        `<tr><td style="padding:0 0 18px;"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border:1px solid #e5e7eb;border-radius:10px;">` +
        `<tr><td style="padding:16px 18px 6px;${SCHRIFT}">` +
        `<div style="font-size:17px;font-weight:700;color:#111827;">${esc(o.name)}</div>` +
        (o.adresse ? `<div style="font-size:13px;color:#6b7280;margin-top:2px;">${esc(o.adresse)}</div>` : '') +
        `<div style="font-size:13px;color:#374151;margin-top:6px;">${esc(o.zusammenfassung)}</div>` +
        `</td></tr>` +
        `<tr><td style="padding:0 18px;"><table role="presentation" width="100%" cellspacing="0" cellpadding="0">${tage}</table></td></tr>` +
        (o.weitere ? `<tr><td style="padding:4px 18px 0;${SCHRIFT}font-size:13px;color:#6b7280;">${esc(o.weitere)}</td></tr>` : '') +
        (korrekturen ? `<tr><td style="padding:10px 18px 0;"><table role="presentation" width="100%" cellspacing="0" cellpadding="0">${korrekturen}</table></td></tr>` : '') +
        (o.link
          ? `<tr><td style="padding:14px 18px 18px;"><a href="${esc(o.link)}" style="display:inline-block;background:${f};color:#ffffff;text-decoration:none;${SCHRIFT}font-size:14px;font-weight:700;padding:11px 18px;border-radius:8px;">${esc(o.linkText)}</a></td></tr>`
          : `<tr><td style="height:14px;"></td></tr>`) +
        `</table></td></tr>`
      );
    })
    .join('');

  return (
    `<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">` +
    `<meta name="color-scheme" content="light"><title>${esc(m.betreff)}</title></head>` +
    `<body style="margin:0;padding:0;background:#f3f4f6;">` +
    `<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${esc(m.vorschauzeile)}</div>` +
    `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f3f4f6;"><tr><td align="center" style="padding:24px 12px;">` +
    `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:#ffffff;border-radius:12px;border-top:5px solid ${f};">` +
    `<tr><td style="padding:22px 24px 4px;${SCHRIFT}">` +
    `<div style="font-size:13px;font-weight:700;color:${f};text-transform:uppercase;letter-spacing:.04em;">${esc(m.betrieb)}</div>` +
    `<div style="font-size:22px;font-weight:800;color:#111827;margin-top:4px;">${esc(m.titel)}</div>` +
    (m.zeitraum ? `<div style="font-size:14px;color:#4b5563;margin-top:2px;">${esc(m.zeitraum)}</div>` : '') +
    `</td></tr>` +
    `<tr><td style="padding:16px 24px 8px;${SCHRIFT}font-size:15px;color:#111827;line-height:1.5;">${esc(m.anrede)}<br>${esc(m.einleitung)}</td></tr>` +
    `<tr><td style="padding:8px 24px 0;"><table role="presentation" width="100%" cellspacing="0" cellpadding="0">${objekte}</table></td></tr>` +
    `<tr><td style="padding:0 24px 18px;${SCHRIFT}font-size:14px;color:#374151;line-height:1.5;">${esc(m.antwort)}</td></tr>` +
    `<tr><td style="padding:16px 24px 22px;border-top:1px solid #e5e7eb;${SCHRIFT}font-size:12px;color:#6b7280;line-height:1.5;">` +
    `${esc(m.warum)}` +
    (m.wetterHinweis ? `<br>${esc(m.wetterHinweis)}` : '') +
    `<br><a href="${esc(m.abmeldenUrl)}" style="color:#6b7280;">${esc(m.abmeldenText)}</a> · <a href="${esc(m.datenschutzUrl)}" style="color:#6b7280;">Datenschutz</a>` +
    `<br><span style="color:#9ca3af;">${esc(m.marke)}</span>` +
    `</td></tr></table></td></tr></table></body></html>`
  );
}

/** Dieselbe Mail als reiner Text (zweiter Teil der Mail — für Programme ohne HTML und für Spamfilter). */
export function berichtText(m: BerichtModell): string {
  const z: string[] = [m.betrieb, m.titel + (m.zeitraum ? ` – ${m.zeitraum}` : ''), '', m.anrede, m.einleitung, ''];
  for (const o of m.objekte) {
    z.push(`■ ${o.name}`);
    if (o.adresse) z.push(`  ${o.adresse}`);
    z.push(`  ${o.zusammenfassung}`);
    for (const t of o.tage) {
      z.push('', `  ${t.ueberschrift}`);
      for (const r of t.zeilen) {
        z.push(`  • ${r.zeit}  ${r.was}`);
        if (r.details.length) z.push(`    ${r.details.join(' · ')}`);
        z.push(`    ${r.gps.art === 'vor_ort' ? '✓ ' : ''}${r.gps.text}${r.merk.length ? ' · ' + r.merk.join(' · ') : ''}`);
        if (r.pruefcode) z.push(`    Prüfcode ${r.pruefcode}`);
      }
    }
    if (o.weitere) z.push('', `  ${o.weitere}`);
    for (const k of o.korrekturen) z.push('', `  ⚠ Korrektur: ${k}`);
    if (o.link) z.push('', `  ${o.linkText}:`, `  ${o.link}`);
    z.push('');
  }
  z.push(m.antwort, '', '—', m.warum);
  if (m.wetterHinweis) z.push(m.wetterHinweis);
  z.push(`${m.abmeldenText}: ${m.abmeldenUrl}`, `Datenschutz: ${m.datenschutzUrl}`, m.marke);
  return z.join('\n');
}
