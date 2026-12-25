// WinterDex „Wetter ohne Objekt“ im Dashboard und Außendienst (Alex 11.12.2026, Rückmeldung einer Gemeinde) — ohne
// Browser und ohne Netz. Gleiche Regeln und Sätze wie die App (WinterDex mobile/src/lib/standortWetter.ts).
//   [1] standortErsatz: nur ohne Warn-Ort, mit Freigabe, in der Saison; nie zusammen mit „Standort im Objekt eintragen“
//   [2] standortAnzeige: Wörter wie die Karte, Werte (−, Komma, nie „−0 °C“), „Stand …“ in Wiener Zeit, Quelle
//   [3] ladeStandortWetter: ohne Erlaubnis nie eine Browser-Frage (nur nach Klick), gesperrt, ohne Ortung, keine Position,
//       ungefähre Ortung, ~1 km gerundet an BEIDE Abrufe (Bearer), 30 Min./5 km gemerkt, ohne Netz „Stand …“ bis 12 Std.
//   [4] Quelltext-Wächter: HeuteNacht zeigt den Ersatz nur, wo die Karte nicht sichtbar ist; Knopf fragt erst beim Klick
//
//   Aufruf:  node tests/standort-wetter.test.mjs        (Node ab 22.18, liest die .ts-Dateien direkt)
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

process.env.TZ = 'UTC'; // Gerät absichtlich auf UTC: „Stand …“ muss trotzdem Wiener Zeit zeigen
const here = path.dirname(fileURLToPath(import.meta.url));
registerHooks({
  resolve(spec, ctx, next) {
    try {
      return next(spec, ctx);
    } catch (e) {
      if (/^\.\.?\//.test(spec) && !/\.[a-z]+$/i.test(spec)) return next(`${spec}.ts`, ctx);
      throw e;
    }
  },
});
const lies = (f) => readFileSync(path.join(here, '..', f), 'utf8').replace(/\r\n/g, '\n');
const S = await import(pathToFileURL(path.join(here, '..', 'src/winterdex/standortWetterDaten.ts')).href);

let ok = 0;
let fail = 0;
const check = (name, cond, extra = '') => {
  cond ? ok++ : fail++;
  console.log(`${cond ? '  ok  ' : 'FEHLER'}  ${name}${cond || !extra ? '' : '  → ' + (typeof extra === 'string' ? extra : JSON.stringify(extra))}`);
};
const J = (x) => JSON.stringify(x);
const TZ = 'Europe/Vienna';
const WINTER = Date.UTC(2026, 11, 11, 18, 0); // 11.12. 19:00 Wien
const SOMMER = Date.UTC(2026, 6, 10, 18, 0);

console.log('\n[1] Wann statt der Karte');
{
  const keinOrt = { karte_live: true, gebiet: { name: null, zellen: 0, objekte: 0, strecken: 0, spanne_km: null }, ohne_standort_n: 0 };
  check('kein Warn-Ort, Saison: ja — Inhaber/Verwalter und Mitarbeiter', S.standortErsatz(keinOrt, WINTER, TZ, true) && S.standortErsatz(keinOrt, WINTER, TZ, false));
  check('Ort bekannt (Objekt, Strecke oder Fahrten) → nie (dann die echte Karte)', !S.standortErsatz({ ...keinOrt, gebiet: { ...keinOrt.gebiet, zellen: 1, strecken: 1 } }, WINTER, TZ, true));
  check('nicht freigegeben, keine Antwort, Sommer → nie', !S.standortErsatz({ ...keinOrt, karte_live: false }, WINTER, TZ, true) && !S.standortErsatz(null, WINTER, TZ, true) && !S.standortErsatz(keinOrt, SOMMER, TZ, true));
  check('Objekte ohne Standort: Inhaber/Verwalter sehen „Standort eintragen“ (kein zweites Kästchen), Mitarbeiter den Ersatz',
    !S.standortErsatz({ ...keinOrt, ohne_standort_n: 2 }, WINTER, TZ, true) && S.standortErsatz({ ...keinOrt, ohne_standort_n: 2 }, WINTER, TZ, false));
}

console.log('\n[2] Anzeige');
{
  const at = Date.UTC(2026, 11, 11, 6, 42); // 07:42 Wien
  const d = { at, lat: 47.07, lng: 15.44, risk: { risk: true, reason: 'Strenger Frost (Reifglätte möglich)', min_c: -4.2, snow_cm: 1.46 }, moment: { temp_c: -2.4, source: 'open-meteo' } };
  const a = S.standortAnzeige(d, false, TZ);
  check('Glätte möglich + Grund + Werte wie die App', a.ampel === 1 && a.wort === 'Glätte möglich' && a.grund === 'Strenger Frost (Reifglätte möglich)' && a.werte === 'Jetzt −2 °C · Tiefstwert heute −4 °C · Neuschnee ca. 1,5 cm', a);
  check('Fuß: „Heute, ungefährer Standort · Wetterdaten: Open-Meteo · ohne Gewähr“', a.fuss === 'Heute, ungefährer Standort · Wetterdaten: Open-Meteo · ohne Gewähr' && a.zustand === null, a.fuss);
  const b = S.standortAnzeige({ ...d, risk: { risk: false, min_c: -0.4, snow_cm: 0.1 }, moment: { temp_c: 0.3, quelle_text: 'Datenquelle: GeoSphere Austria' } }, true, TZ);
  check('ruhig: „Glätte unwahrscheinlich“, „0 °C“ statt „−0 °C“, kein Neuschnee unter 0,2 cm, Quelle wörtlich', b.ampel === 0 && b.wort === 'Glätte unwahrscheinlich' && b.grund === null && b.werte === 'Jetzt 0 °C · Tiefstwert heute 0 °C' && b.fuss === 'Heute, ungefährer Standort · Datenquelle: GeoSphere Austria · ohne Gewähr', b);
  check('alter Stand in Wiener Zeit (Gerät auf UTC): „Stand 07:42, ohne Verbindung.“', b.zustand === 'Stand 07:42, ohne Verbindung.', b.zustand);
  const c = S.standortAnzeige({ ...d, risk: null, moment: { temp_c: -1, today_min_c: -3, source: 'geosphere' } }, false, TZ);
  check('Glätte nicht abrufbar: „Glätte unbekannt“ (nie grün), Tiefstwert aus dem Momentwert', c.ampel === null && c.wort === 'Glätte unbekannt' && c.werte === 'Jetzt −1 °C · Tiefstwert heute −3 °C', c);
  const e = S.standortAnzeige({ ...d, moment: null }, false, TZ);
  check('ohne Momentwert: keine Quelle erfunden', e.fuss === 'Heute, ungefährer Standort · ohne Gewähr' && e.werte === 'Tiefstwert heute −4 °C · Neuschnee ca. 1,5 cm', e);
}

console.log('\n[3] Laden');
const T0 = Date.UTC(2026, 11, 11, 6, 0);
const bau = (o = {}) => {
  const log = [];
  const speicher = new Map(o.speicher ?? []);
  const u = {
    cfg: 'cfg' in o ? o.cfg : { url: 'https://wetter.test/', token: 'tok' },
    geo:
      o.geo === null
        ? undefined
        : {
            getCurrentPosition: (ja, nein, opt) => {
              log.push(['ORTUNG', opt]);
              const p = o.pos === undefined ? { lat: 47.07123, lng: 15.44456 } : o.pos;
              if (p === 'haengt') return;
              setTimeout(() => (p === 'verweigert' ? nein({ code: 1 }) : p ? ja({ coords: { latitude: p.lat, longitude: p.lng } }) : nein({ code: 2 })), 0);
            },
          },
    erlaubnis: async () => (log.push('erlaubnis'), o.erlaubnis === undefined ? 'granted' : o.erlaubnis),
    speicher: { getItem: (k) => (speicher.has(k) ? speicher.get(k) : null), setItem: (k, v) => speicher.set(k, String(v)) },
    abruf: async (url, init) => {
      log.push(['ABRUF', url, init.headers.Authorization, JSON.parse(init.body)]);
      if (o.netz === false) throw new TypeError('Failed to fetch');
      const risk = url.endsWith('/weather/risk');
      const ant = risk ? (o.risk === undefined ? { risks: [{ risk: true, reason: 'Schneefall angekündigt', min_c: -3, snow_cm: 2 }] } : o.risk) : o.snap === undefined ? { weather: { temp_c: -1, source: 'open-meteo' } } : o.snap;
      return ant ? { ok: true, status: 200, json: async () => ant } : { ok: false, status: 502, json: async () => ({}) };
    },
  };
  return { u, log, speicher, ortung: () => log.filter((x) => Array.isArray(x) && x[0] === 'ORTUNG'), abrufe: () => log.filter((x) => Array.isArray(x) && x[0] === 'ABRUF') };
};
{
  let B = bau({ erlaubnis: 'prompt' });
  let s = await S.ladeStandortWetter(B.u, {}, T0);
  check('noch nicht erlaubt, beim Öffnen: „frage“ — KEINE Ortung (keine Browser-Frage), kein Abruf', s.art === 'frage' && B.ortung().length === 0 && B.abrufe().length === 0, B.log);
  B = bau({ erlaubnis: null });
  s = await S.ladeStandortWetter(B.u, {}, T0);
  check('Browser sagt die Erlaubnis nicht (ältere Browser): ebenfalls „frage“, keine Ortung', s.art === 'frage' && B.ortung().length === 0);
  B = bau({ erlaubnis: 'prompt' });
  s = await S.ladeStandortWetter(B.u, { fragen: true }, T0);
  check('Klick auf den Knopf: EINE ungefähre Ortung (keine hohe Genauigkeit), dann Wetter', s.art === 'daten' && B.ortung().length === 1 && B.ortung()[0][1].enableHighAccuracy === false && B.ortung()[0][1].maximumAge === 30 * 60_000, B.ortung());
  B = bau({ erlaubnis: 'prompt', pos: 'verweigert' });
  s = await S.ladeStandortWetter(B.u, { fragen: true }, T0);
  check('Klick, Browser-Frage abgelehnt → „verweigert“', s.art === 'verweigert');
  B = bau({ erlaubnis: 'denied' });
  s = await S.ladeStandortWetter(B.u, { fragen: true }, T0);
  check('im Browser gesperrt → „verweigert“, auch nach Klick keine Ortung', s.art === 'verweigert' && B.ortung().length === 0);
  B = bau({ geo: null });
  s = await S.ladeStandortWetter(B.u, { fragen: true }, T0);
  check('Browser ohne Ortung (oder ohne https) → „nicht_da“', s.art === 'nicht_da');
  B = bau({ cfg: undefined });
  s = await S.ladeStandortWetter(B.u, { fragen: true }, T0);
  check('ohne Wetter-Dienst (Beispieldaten) → „aus“ (nichts zeigen), keine Ortung', s.art === 'aus' && B.ortung().length === 0);

  B = bau();
  s = await S.ladeStandortWetter(B.u, {}, T0);
  const [r1, r2] = B.abrufe();
  check('schon erlaubt: lädt selbst; BEIDE Abrufe mit ~1 km gerundetem Ort, Bearer, ohne doppelten Schrägstrich',
    s.art === 'daten' && r1[1] === 'https://wetter.test/weather/risk' && J(r1[3]) === J({ points: [{ lat: 47.07, lng: 15.44 }] }) && r1[2] === 'Bearer tok' &&
      r2[1] === 'https://wetter.test/weather/snapshot' && J(r2[3]) === J({ lat: 47.07, lng: 15.44, quellen: 1 }), B.abrufe());
  check('Ergebnis gemerkt (gerundet)', JSON.parse(B.speicher.get('winterdex.standortWetter.v1')).lat === 47.07 && s.d.risk.risk === true && s.d.moment.temp_c === -1);
  const merk = [...B.speicher];
  B = bau({ speicher: merk });
  s = await S.ladeStandortWetter(B.u, {}, T0 + 20 * 60_000);
  check('20 Min. später, gleicher Ort: Gemerktes, kein Abruf', s.art === 'daten' && !s.alt && B.abrufe().length === 0);
  B = bau({ speicher: merk, pos: { lat: 48.2, lng: 16.37 } });
  s = await S.ladeStandortWetter(B.u, {}, T0 + 20 * 60_000);
  check('weit weg (> 5 km): neu abrufen', B.abrufe().length === 2 && s.d.lat === 48.2);
  B = bau({ speicher: merk });
  s = await S.ladeStandortWetter(B.u, { frisch: true }, T0 + 20 * 60_000);
  check('„Erneut versuchen“: neu abrufen', B.abrufe().length === 2);
  B = bau({ speicher: merk, netz: false });
  s = await S.ladeStandortWetter(B.u, {}, T0 + 3 * 3600_000);
  check('ohne Netz: Gemerktes mit „Stand …“ (alt)', s.art === 'daten' && s.alt === true);
  B = bau({ speicher: merk, netz: false });
  s = await S.ladeStandortWetter(B.u, {}, T0 + 13 * 3600_000);
  check('ohne Netz, Gemerktes älter als 12 Std.: „fehler“ — nie alte Werte als aktuell', s.art === 'fehler');
  B = bau({ speicher: merk, pos: null });
  s = await S.ladeStandortWetter(B.u, {}, T0 + 2 * 3600_000);
  check('keine Position, Gemerktes 2 Std. alt: zeigen mit „Stand …“, kein Abruf', s.art === 'daten' && s.alt && B.abrufe().length === 0);
  B = bau({ pos: null });
  s = await S.ladeStandortWetter(B.u, {}, T0);
  check('keine Position, nichts gemerkt: „keine_position“', s.art === 'keine_position');
  B = bau({ risk: null, snap: null });
  s = await S.ladeStandortWetter(B.u, {}, T0);
  check('Dienst antwortet 502 auf beide: „fehler“, nichts gemerkt', s.art === 'fehler' && B.speicher.size === 0);
  B = bau({ risk: { risks: [] } });
  s = await S.ladeStandortWetter(B.u, {}, T0);
  check('Glätte-Antwort ohne Eintrag → Glätte unbekannt (nie „unwahrscheinlich“)', s.art === 'daten' && s.d.risk === null && S.standortAnzeige(s.d, false, TZ).wort === 'Glätte unbekannt');
  B = bau({ speicher: [['winterdex.standortWetter.v1', '{kaputt']] });
  s = await S.ladeStandortWetter(B.u, {}, T0);
  check('kaputter Speicher: ignoriert, neu geladen', s.art === 'daten' && B.abrufe().length === 2);
  B = bau({ pos: 'haengt' });
  const t = Date.now();
  s = await S.ladeStandortWetter(B.u, {}, T0);
  check(`Ortung hängt: nach der Zeitgrenze (${S.ORTUNG_ZEITGRENZE_MS / 1000} s) aufgeben`, s.art === 'keine_position' && Date.now() - t < S.ORTUNG_ZEITGRENZE_MS + 2000, Date.now() - t);
}

console.log('\n[4] Quelltext');
{
  const hn = lies('src/winterdex/HeuteNacht.tsx');
  check('HeuteNacht: Ersatz NUR, wo die Karte nicht sichtbar ist (hnSichtbar), mit Regel standortErsatz',
    /if \(!hnSichtbar\(d, jetzt, tz, darf, offline \?\? jetzt\)\)\s*\/\/[^\n]*\n\s*return standortErsatz\(d, jetzt, tz, darf\) \? <StandortWetterKarte tz=\{tz\} land=\{land\} \/> : null;/.test(hn));
  const k = hn.slice(hn.indexOf('function StandortWetterKarte('), hn.indexOf('export function KarteOhneWerte('));
  check('Karte: Browser-Frage nur über den Knopf (fragen: true), sonst still; Wetter-Dienst aus der App-Einstellung',
    (k.match(/fragen: true/g) || []).length === 1 && /STANDORT_KNOPF, opts: \{ fragen: true \}/.test(k) && /const still = useCallback\(\(\) => laden\(\), \[laden\]\);/.test(k) &&
      /useAppAuthOptional\(\)\?\.app\.backend/.test(k) && !/getCurrentPosition|watchPosition/.test(k));
  check('Karte: beim Öffnen, alle 10 Min. und beim Zurückkehren (useLiveRefresh), ohne Wetter-Dienst nichts', /useLiveRefresh\(\[still\], 10 \* 60_000\)/.test(k) && /stand\.art === 'aus'\) return null/.test(k));
  const lib = lies('src/winterdex/standortWetterDaten.ts');
  check('Lib: nie watchPosition, nie hohe Genauigkeit, nichts an Supabase', !/watchPosition|enableHighAccuracy: true|supabase\.|\.rpc\(/.test(lib.replace(/^\s*\/\/.*$/gm, '')));
}

console.log(`\n${fail ? 'FEHLER' : 'ALLES GRÜN'}: ${ok} ok, ${fail} Fehler`);
process.exit(fail ? 1 : 0);
