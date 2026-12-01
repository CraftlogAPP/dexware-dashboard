// Betriebsportal AngebotDex: Zeit-Nachreichen (Entscheid Team-Lead 01.12.2026; Server: InstallateurDex/supabase/
// NACHTRAG-ZEIT-NACHREICHEN-2026-12-01.sql). Mitarbeiter dürfen Zeiten mit Beginn älter als 8 Tage nachreichen, der Server
// kennzeichnet sie mit time_entry.nachgereicht_am. Das Portal zeigt „nachgereicht am …“ überall, wo es Zeiten zeigt:
//   [1] logic.nachgereichtVermerk / zeitHinweis (wie App timeclock.ts)
//   [2] CSV (Zeitbuch + einfache Liste): Spalte „Hinweis“ wie App toCsv
//   [3] Arbeitszeitbuch (Druck/PDF): Vermerk am Eintrag + Erklärung in der Fußzeile
//   [4] data.timeEntries liest die Spalte; fehlt sie am Server (Nachtrag nicht eingespielt) → einmal ohne sie, billed_at bleibt
//   [5] Zeiten-Ansicht + Korrektur-Dialog zeigen das Kennzeichen; das Portal schreibt es nie
//   Aufruf:  node tests/zeit-nachreichen.test.mjs        (Node ab 22.18, liest die .ts-Dateien direkt)
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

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
const web = (f) => import(pathToFileURL(path.join(here, '..', f)).href);
const lies = (f) => readFileSync(path.join(here, '..', f), 'utf8').replace(/\r\n/g, '\n');

let ok = 0;
let fail = 0;
const check = (name, cond, extra = '') => {
  if (cond) ok++;
  else fail++;
  console.log(`${cond ? '  ✔' : '  ✘'} ${name}${!cond && extra ? `  → ${extra}` : ''}`);
};

const L = await web('src/installateurdex/planung/logic.ts');
const Z = await web('src/installateurdex/planung/zeitbuch.ts');
const D = await web('src/installateurdex/planung/zeitbuchDruck.ts');
const DATA = await web('src/installateurdex/planung/data.ts');

const two = (n) => String(n).padStart(2, '0');
const eingang = '2026-12-01T09:15:00.123456+00:00'; // so liefert Postgres timestamptz
const d = new Date(eingang);
const VERMERK = `nachgereicht am ${two(d.getDate())}.${two(d.getMonth() + 1)}.${d.getFullYear()}`;
const zeit = (x = {}) => ({
  id: 'z1', org_id: 'o1', user_id: 'u1', user_name: 'Max', kind: 'work',
  started_at: '2026-11-18T07:00:00+00:00', ended_at: '2026-11-18T15:30:00+00:00', site_id: null, note: '[Werkstatt] Kessel vorbereitet',
  edited_by: null, edited_at: null, created_at: eingang, billed_at: null, ...x,
});

console.log('[1] Vermerk „nachgereicht am …“');
check('nachgereicht_am gesetzt → „nachgereicht am TT.MM.JJJJ“ (Eingangsdatum)', L.nachgereichtVermerk(zeit({ nachgereicht_am: eingang })) === VERMERK, L.nachgereichtVermerk(zeit({ nachgereicht_am: eingang })));
check('leer / fehlt / ungültig → kein Vermerk', L.nachgereichtVermerk(zeit({ nachgereicht_am: null })) === null && L.nachgereichtVermerk(zeit()) === null && L.nachgereichtVermerk(zeit({ nachgereicht_am: 'x' })) === null);
check('Hinweis: „korrigiert, nachgereicht am …“ / nur einer / leer',
  L.zeitHinweis(zeit({ edited_at: eingang, nachgereicht_am: eingang })) === `korrigiert, ${VERMERK}` && L.zeitHinweis(zeit({ nachgereicht_am: eingang })) === VERMERK &&
  L.zeitHinweis(zeit({ edited_at: eingang })) === 'korrigiert' && L.zeitHinweis(zeit()) === '');

console.log('[2] CSV: Spalte „Hinweis“ wie in der App');
const name = () => 'Max';
const site = () => undefined;
let rows = Z.zeitbuchCsvRows([zeit({ nachgereicht_am: eingang }), zeit({ id: 'z2', started_at: '2026-11-30T07:00:00+00:00', ended_at: '2026-11-30T08:00:00+00:00' })], name, site);
check('Zeitbuch-CSV: Kopf endet mit „Hinweis“, nachgereichte Zeile trägt den Vermerk, frische nicht',
  Z.ZEITBUCH_CSV_HEADER.at(-1) === 'Hinweis' && rows[0].at(-1) === VERMERK && rows[1].at(-1) === '', JSON.stringify(rows.map((r) => r.at(-1))));
rows = Z.zeitbuchCsvRows([zeit({ nachgereicht_am: eingang, edited_at: eingang })], name, site);
check('Zeitbuch-CSV: zusammen mit „korrigiert“', rows[0].at(-1) === `korrigiert, ${VERMERK}`, rows[0].at(-1));
rows = L.timeCsvRows([zeit({ nachgereicht_am: eingang })], name);
check('einfache Zeiten-CSV: ebenso', L.TIME_CSV_HEADER.at(-1) === 'Hinweis' && rows[0].at(-1) === VERMERK, JSON.stringify(rows[0]));

console.log('[3] Arbeitszeitbuch (Druck/PDF)');
const org = { id: 'o1', name: 'Installationen Huber', plan: 'free' };
let html = D.buildArbeitszeitbuchHtml({ org, month: new Date(2026, 10, 1), people: [{ name: 'Max', entries: [zeit({ nachgereicht_am: eingang })] }], land: 'AT', siteName: site });
check('Eintrag zeigt „(nachgereicht am …)“', html.includes(`<span class="m">(${VERMERK})</span>`), html.slice(html.indexOf('Kessel'), html.indexOf('Kessel') + 200));
check('Fußzeile erklärt das Kennzeichen', /„nachgereicht am …“ = erst mehr als 8 Tage nach Beginn übermittelt/.test(html));
html = D.buildArbeitszeitbuchHtml({ org, month: new Date(2026, 10, 1), people: [{ name: 'Max', entries: [zeit()] }], land: 'AT', siteName: site });
check('ohne nachgereichte Zeit: weder Vermerk noch Erklärung', !/nachgereicht/.test(html));

console.log('[4] Laden: Spalte lesen, fehlt sie am Server → ohne sie (billed_at bleibt)');
/** Supabase-Attrappe: kennt nur die Spalten in `spalten`; liefert `zeilen` einmal (dann leere Seite). */
function fakeSb(spalten, zeilen, log) {
  return {
    from: () => ({
      select(cols) {
        if (log.at(-1) !== cols) log.push(cols); // Folge-Seiten derselben Abfrage nur einmal zählen
        const fehlt = cols.split(/[\s,]+/).filter(Boolean).find((c) => !spalten.includes(c));
        const q = {
          gte: () => q, lt: () => q, order: () => q,
          range: (a) => Promise.resolve(fehlt
            ? { data: null, error: { code: '42703', message: `column time_entry.${fehlt} does not exist`, details: null, hint: null } }
            : { data: a === 0 ? zeilen.map((z) => Object.fromEntries(cols.split(/[\s,]+/).filter(Boolean).map((c) => [c, z[c] ?? null]))) : [], error: null }),
        };
        return q;
      },
    }),
  };
}
const ALLE = ['id', 'org_id', 'user_id', 'user_name', 'kind', 'started_at', 'ended_at', 'site_id', 'note', 'edited_by', 'edited_at', 'created_at'];
const von = new Date(2026, 10, 1);
const bis = new Date(2026, 11, 1);
let log = [];
let res = await DATA.supabasePlanung(fakeSb([...ALLE, 'billed_at', 'nachgereicht_am'], [zeit({ nachgereicht_am: eingang })], log)).timeEntries(von, bis);
check('Server mit Nachtrag: eine Abfrage mit billed_at + nachgereicht_am, Kennzeichen kommt an',
  log.length === 1 && /billed_at, nachgereicht_am$/.test(log[0]) && res[0]?.nachgereicht_am === eingang, JSON.stringify({ log, res }));
log = [];
res = await DATA.supabasePlanung(fakeSb([...ALLE, 'billed_at'], [zeit({ billed_at: eingang })], log)).timeEntries(von, bis);
check('Server ohne Nachtrag: einmal ohne nachgereicht_am erneut, billed_at bleibt, Daten da',
  log.length === 2 && /nachgereicht_am/.test(log[0]) && !/nachgereicht_am/.test(log[1]) && /billed_at$/.test(log[1]) && res[0]?.billed_at === eingang, JSON.stringify({ log, res }));
log = [];
res = await DATA.supabasePlanung(fakeSb([...ALLE, 'billed_at'], [zeit()], log)).timeEntries(von, bis);
check('… danach in dieser Sitzung gleich ohne die Spalte (keine Doppel-Abfrage)', log.length === 1 && !/nachgereicht_am/.test(log[0]), JSON.stringify(log));
log = [];
res = await DATA.supabasePlanung(fakeSb([...ALLE], [zeit()], log)).timeEntries(von, bis);
check('Server ganz alt (ohne billed_at): Rückfall auf die Grundspalten wie bisher', log.length === 2 && !/billed_at/.test(log[1]) && res.length === 1, JSON.stringify(log));

console.log('[5] Zeiten-Ansicht und Korrektur-Dialog; das Portal schreibt das Kennzeichen nie');
const zeiten = lies('src/installateurdex/planung/Zeiten.tsx');
check('Zeiten-Ansicht: Kennzeichen „nachgereicht am …“ am Eintrag (mit Eingangszeit im Titel)',
  /\{e\.nachgereicht_am && nachgereichtVermerk\(e\) && \(/.test(zeiten) && /Am Server eingegangen am/.test(zeiten) && /\{nachgereichtVermerk\(e\)\}/.test(zeiten));
check('Korrektur-Dialog: Hinweis, dass das Kennzeichen stehen bleibt', /\{nachgereichtVermerk\(e0\) && \(/.test(zeiten) && /Kennzeichen bleibt auch nach einer Korrektur stehen/.test(zeiten));
const data = lies('src/installateurdex/planung/data.ts');
check('data.ts: nachgereicht_am nur gelesen (select), nie geschrieben', (data.match(/nachgereicht_am/g) ?? []).length >= 1 && !/nachgereicht_am\s*:/.test(data) && !/update\([^)]*nachgereicht/.test(data));
check('Arbeitszeitbuch- und CSV-Export nutzen denselben Hinweis', /zeitHinweis\(e\)/.test(lies('src/installateurdex/planung/zeitbuch.ts')) && /nachgereichtVermerk\(e\)/.test(lies('src/installateurdex/planung/zeitbuchDruck.ts')));

console.log('[6] Runde 2: Stundenzettel kennzeichnet ehrlich (Zeichen + Fußnote), 60-Tage-Hinweis, Korrektur-Weg nur UPDATE');
{
  const tt = (iso) => {
    const x = new Date(iso);
    return `${two(x.getDate())}.${two(x.getMonth() + 1)}.${x.getFullYear()}`;
  };
  const z = [
    zeit({ id: 's1', started_at: '2026-10-06T06:00:00+00:00', ended_at: '2026-10-06T14:00:00+00:00' }),
    zeit({ id: 's2', started_at: '2026-10-07T06:00:00+00:00', ended_at: '2026-10-07T12:00:00+00:00', nachgereicht_am: '2026-10-20T09:15:00+00:00' }),
    zeit({ id: 's3', started_at: '2026-10-08T06:00:00+00:00', ended_at: '2026-10-08T10:00:00+00:00', nachgereicht_am: '2026-10-20T16:40:00+00:00' }),
    zeit({ id: 's4', started_at: '2026-10-09T06:00:00+00:00', ended_at: '2026-10-09T09:00:00+00:00', nachgereicht_am: '2026-11-02T08:00:00+00:00' }),
  ];
  const h = D.buildStundenzettelHtml({ org, label: 'Kunde Huber', address: 'Hauptstraße 1', entries: z, nameOf: () => 'Max' });
  const zeilen = h.match(/<tr><td class="day">[^]*?<\/tr>/g) ?? [];
  check('Stundenzettel: nachgereichte Zeilen tragen ein kleines Zeichen (gleicher Eingangstag = gleiches Zeichen), andere nicht',
    zeilen.length === 4 && !/<sup/.test(zeilen[0]) && /<sup class="m">1<\/sup>/.test(zeilen[1]) && /<sup class="m">1<\/sup>/.test(zeilen[2]) && /<sup class="m">2<\/sup>/.test(zeilen[3]),
    JSON.stringify(zeilen.map((x) => (x.match(/<sup[^>]*>\d+<\/sup>/) ?? ['–'])[0])));
  check('… Fußnote „nachgereicht am TT.MM.JJJJ“ je Eingangstag (aus nachgereicht_am, nicht heute)',
    h.includes(`<sup>1</sup> nachgereicht am ${tt('2026-10-20T09:15:00+00:00')} · <sup>2</sup> nachgereicht am ${tt('2026-11-02T08:00:00+00:00')}`) && !h.includes(`nachgereicht am ${tt(new Date().toISOString())}`),
    (h.match(/<div class="m nachgereicht"[^]*?<\/div>/) ?? ['keine Fußnote'])[0]);
  const ohne = D.buildStundenzettelHtml({ org, label: 'Kunde Huber', address: 'Hauptstraße 1', entries: [z[0]], nameOf: () => 'Max' });
  check('… ohne nachgereichte Zeilen: kein Zeichen, keine Fußnote (Zettel sonst unverändert)', !/nachgereicht|<sup/.test(ohne));
  const fn = typeof L.nachgereichtFussnoten === 'function' ? L.nachgereichtFussnoten(z) : null;
  check('nachgereichtFussnoten: Nummern 0/1/1/2, zwei Fußnoten in Reihenfolge', !!fn && z.map(fn.nummer).join(',') === '0,1,1,2' && fn.fussnoten.length === 2, JSON.stringify(fn?.fussnoten));
  check('60-Tage-Hinweis ehrlich (Entscheid 01.12.): „älter als 60 Tage können nicht mehr übertragen werden – …“', L.NACHREICHEN_MAX_TAGE === 60 && L.ZU_ALT_NACHREICHEN_TEXT === 'älter als 60 Tage können nicht mehr übertragen werden – sie bleiben auf dem Handy gesichert und lassen sich von dort an den Inhaber schicken.');
  check('Portal verspricht nirgends „nur der Inhaber kann sie nachtragen“ (kein Einfüge-Weg für fremde Zeiten)', !/Inhaber kann sie nachtragen/.test(readFileSync(path.join(here, '..', 'src/installateurdex/planung/logic.ts'), 'utf8') + zeiten));
  check('Zeiten-Ansicht nennt die 60-Tage-Grenze und den Hinweis', /bis \$\{NACHREICHEN_MAX_TAGE\} Tage nach Beginn/.test(zeiten) && /\$\{ZU_ALT_NACHREICHEN_TEXT\}/.test(zeiten));
  // Korrektur-Weg des Inhabers für fremde Zeiten: nur UPDATE (kein INSERT) — das Kennzeichen setzt nur ein Einfügen
  const zeitTeil = data.slice(data.indexOf('async updateTimeEntry'), data.indexOf('async deleteTimeEntry'));
  check('Portal: Korrektur-Weg (updateTimeEntry) ändert per UPDATE, fügt nie ein; time_entry wird im Portal nirgends eingefügt',
    zeitTeil.length > 0 && /from\('time_entry'\)\.update\(/.test(zeitTeil) && !/\.insert\(|\.upsert\(/.test(zeitTeil) && !/from\('time_entry'\)\s*\.(insert|upsert)\(/.test(data), zeitTeil.slice(0, 120));
}

console.log(`\n${ok} bestanden, ${fail} fehlgeschlagen`);
process.exit(fail ? 1 : 0);
