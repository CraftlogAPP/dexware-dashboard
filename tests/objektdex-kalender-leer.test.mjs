// ObjektDex (24.12.2026): Zum Jahreswechsel laden viele noch den alten Abfuhrkalender. Das Formular sagt, was in der Datei steht und
// was zu tun ist, mit denselben Regeln wie die App ab 1.1.12. Dazu der Link aus den Nachweis-Mails auf der Seite „Auftraggeber-Links“.
//   [1] Datei ohne künftige Termine   [2] Datei endet bald   [3] Link aus den Nachweis-Mails   [4] in jeder Sprache
//   node tests/objektdex-kalender-leer.test.mjs
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { check, ende, lade, quelle, WURZEL } from './q-helfer.mjs';

const K = await lade('src/objektdex/abfuhrkalender.ts');
const M = await lade('src/objektdex/abfuhrMeldung.ts');
const L = await lade('src/objektdex/mailLink.ts');
const gleich = (name, ist, soll) => check(name, JSON.stringify(ist) === JSON.stringify(soll), `ist ${JSON.stringify(ist)}, soll ${JSON.stringify(soll)}`);
const HEUTE = '2026-12-24';
const cal = (...ev) => ['BEGIN:VCALENDAR', 'VERSION:2.0', ...ev.flat(), 'END:VCALENDAR'].join('\r\n');
const ev = (summary, tag, ...mehr) => ['BEGIN:VEVENT', `DTSTART;VALUE=DATE:${tag.replaceAll('-', '')}`, `SUMMARY:${summary}`, ...mehr, 'END:VEVENT'];
const lies = (text, heute = HEUTE) => K.leseKalender(text, heute);
const fehler = (text, heute) => M.dateiFehler(lies(text, heute));
const VORBEI = 'Dieser Kalender enthält nur vergangene Termine, der letzte war am 22.12.2026.';
const LEER = 'In diesem Kalender stehen keine künftigen Termine.';
const NEU = 'Hol dir beim Entsorger den neuen Abfuhrkalender und wähle ihn hier noch einmal. Gibt es ihn noch nicht, versuche es in ein paar Tagen wieder. Du kannst die Tage auch selbst auswählen.';

console.log('[1] Datei ohne künftige Termine');
gleich('nur alte Termine: der letzte und was zu tun ist', fehler(cal(ev('Restmüll', '2026-12-08'), ev('Restmüll', '2026-12-22'), ev('Papier', '2026-12-15'))), [VORBEI, NEU]);
gleich('Serie, die am 22.12. endet', fehler(cal(ev('Biomüll', '2026-01-06', 'RRULE:FREQ=WEEKLY;INTERVAL=2;UNTIL=20261222'))), [VORBEI, NEU]);
gleich('Plan 2026 am Neujahrstag', fehler(cal(ev('Restmüll', '2026-12-31')), '2027-01-01'), ['Dieser Kalender enthält nur vergangene Termine, der letzte war am 31.12.2026.', NEU]);
gleich('ein Eintrag war nicht lesbar: steht dabei, jeder Titel einmal', fehler(cal(ev('Restmüll', '2026-12-22'), ...[1, 2].map(() => ['BEGIN:VEVENT', 'SUMMARY:Sperrmüll', 'END:VEVENT']))), [VORBEI, 'Nicht gelesen: Sperrmüll. Diese Termine bitte selbst nachtragen.', NEU]);
gleich('leerer Kalender: nicht „keine Kalenderdatei“', fehler(cal()), [LEER, NEU]);
gleich('nur abgesagte Termine', fehler(cal(ev('Restmüll', '2027-01-11', 'STATUS:CANCELLED'))), [LEER, NEU]);
gleich('Webseite statt Kalender: wie bisher', fehler('<html><body>Abfuhr</body></html>'), ['Das ist keine Kalenderdatei (.ics).']);
gleich('nichts lesbar: behauptet nicht, dass keine Termine drinstehen', fehler(cal(['BEGIN:VEVENT', 'SUMMARY:Restmüll', 'END:VEVENT'])), ['Nicht gelesen: Restmüll. Diese Termine bitte selbst nachtragen.']);
gleich('Nachricht des Entsorgers: ihr Wortlaut wie bisher', fehler(cal(ev('Bitte laden Sie den Kalender noch einmal herunter', '2027-01-02'))), ['In dieser Datei stehen keine Termine, nur eine Nachricht des Entsorgers: Bitte laden Sie den Kalender noch einmal herunter']);
gleich('ein Termin heute reicht: keine Meldung', fehler(cal(ev('Restmüll', '2026-12-22'), ev('Restmüll', HEUTE))), null);

console.log('[2] Datei endet bald');
const endet = (...tage) => M.endetText(lies(cal(...tage.map(([n, d]) => ev(n, d)))), HEUTE);
gleich('bis 30.12.: neuen Plan holen', endet(['Restmüll', '2026-12-30'], ['Papier', '2026-12-28']), 'Dieser Kalender endet schon am 30.12.2026. Gibt es beim Entsorger schon den neuen Abfuhrkalender, lade ihn herunter und wähle ihn hier noch einmal.');
gleich('es zählt der späteste Termin aller Tonnen', endet(['Restmüll', '2026-12-28'], ['Papier', '2027-06-01']), null);
gleich('Grenze: 30 Tage ja, 31 Tage nein', [endet(['Restmüll', '2027-01-23']) !== null, endet(['Restmüll', '2027-01-24'])], [true, null]);
const formular = quelle('src/objektdex/pages/AbfuhrEinlesen.tsx');
check('Formular zeigt beides', formular.includes("if (fehler) return setErr(fehler.join('\\n\\n'));") && formular.includes('{endet && <div className="info-box">{endet}</div>}'));

console.log('[3] Link aus den Nachweis-Mails');
const link = (label) => ({ label });
gleich('erkannt am festen Namen des Servers', ['Nachweis per Mail', 'Hausverwaltung Meier', null].map((x) => L.istMailLink(link(x))), [true, false, false]);
gleich('Deutsch unverändert, eigene Namen auch', ['Nachweis per Mail', 'Hausverwaltung Meier', null].map((x) => L.linkName(link(x))), ['Nachweis per Mail', 'Hausverwaltung Meier', '']);
const server = quelle('src/objektdex/pages/Links.tsx');
check('Widerrufen: Hinweis zu den Mails nur bei diesem Link', server.includes("const mails = istMailLink(l) ? `\\n\\n${$t('od.pages.Links.stehtInNachweisMails')}` : '';") && server.includes("window.confirm($t('od.pages.Links.linkWiderrufenWerIhn') + mails)"));
check('Tabellen zeigen den Namen nur über linkName', !/>\{l\.label/.test(server) && server.split('{linkName(l) ||').length === 3);

console.log('[4] Jede Sprache');
const SCHLUESSEL = ['AbfuhrEinlesen.leerVorbei', 'AbfuhrEinlesen.leerGanz', 'AbfuhrEinlesen.leerWasTun', 'AbfuhrEinlesen.endetBald', 'Links.nachweisPerMail', 'Links.stehtInNachweisMails'].map((k) => `od.pages.${k}`);
const sprachen = readdirSync(path.join(WURZEL, 'src/i18n'), { withFileTypes: true }).filter((d) => d.isDirectory() && d.name !== 'de').map((d) => d.name);
const texte = Object.fromEntries(sprachen.map((s) => [s, JSON.parse(readFileSync(path.join(WURZEL, 'src/i18n', s, 'od-pages.json'), 'utf8'))]));
gleich('13 Sprachen neben Deutsch', sprachen.length, 13);
gleich('alle Sätze da', sprachen.flatMap((s) => SCHLUESSEL.filter((k) => !texte[s][k]).map((k) => `${s} ${k}`)), []);
gleich('{{tag}} in beiden Sätzen mit Datum', sprachen.filter((s) => !['leerVorbei', 'endetBald'].every((k) => texte[s][`od.pages.AbfuhrEinlesen.${k}`].includes('{{tag}}'))), []);
gleich('der alte Satz ist überall weg', sprachen.filter((s) => 'od.pages.AbfuhrEinlesen.keineKuenftigen' in texte[s]), []);

ende();
