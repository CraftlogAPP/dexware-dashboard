// Handy-Ansicht für alle Bereiche (src/components/handyAnsicht.ts): breite Tabellen als Karten, gewählter Menüpunkt im Bild.
//   Aufruf:  node tests/handy-karten.test.mjs
import { check, ende, quelle } from './q-helfer.mjs';

const ts = quelle('src/components/handyAnsicht.ts');
const css = quelle('src/index.css');
const karten = css.slice(css.indexOf('/* ---------- Tabellen als Karten (Handy'), css.indexOf('/* ---------- Formulare, Knöpfe'));

check('einmal in AppArea eingehängt (gilt damit für jeden Bereich)', /const wurzel = useRef<HTMLDivElement>\(null\);\s*useHandyAnsicht\(wurzel\);/.test(quelle('src/components/AppArea.tsx')));
check('nur am Handy: Skript und CSS mit derselben Breite', /const SCHMAL = '\(max-width: 640px\)';/.test(ts) && /@media screen and \(max-width: 640px\) \{/.test(karten));
check('im Druck bleibt die Tabelle eine Tabelle (screen)', !/@media \(max-width: 640px\)/.test(karten));
check('passende Tabellen und Seiten mit eigenen Karten bleiben, wie sie sind', /scrollWidth <= huelle\.clientWidth \+ 1\) continue;/.test(ts) && /getComputedStyle\(zeile\)\.display !== 'table-row'\) continue;/.test(ts));
check('Ausnahme: Klasse „keine-karten“ und Import-Vorschau', /const AUSNAHME = '\.keine-karten, \.wd-imp-table';/.test(ts));
const zuerst = Number(ts.match(/const ZUERST = (\d+);/)?.[1]);
check('lange Listen: Skript und CSS zählen gleich', zuerst > 0 && karten.includes(`tr:nth-child(n + ${zuerst + 1})`), zuerst);
check('… mit Knopf in der Sprache der Oberfläche, nach dem Antippen alles', /\$t\('rahmen\.components\.ui\.weitereAnzeigen', \{ n: mehr \}\)/.test(ts) && /setze\(jetzt, 'data-alle', ''\)/.test(ts));
check('feste Status-Spalte (th.st) wird in der Karte gelöst', /position: static !important;/.test(karten) && /max-width: none !important;/.test(karten));
for (const a of ['titel', 'status', 'wahl', 'knopf', 'breit', 'leer']) check(`Zelle „${a}“ hat eine Regel`, karten.includes(`[data-zelle='${a}']`));
check('Menü: rückt bei neuem Ziel oder längerer Leiste, nie nach dem Wischen von Hand', /const gewischt = Math\.abs\(leiste\.scrollLeft - zuletzt\.stand\) > 2;/.test(ts) && /if \(ziel === zuletzt\.ziel && \(laenge === zuletzt\.laenge \|\| gewischt\)\) return;/.test(ts) && /zuletzt\.stand = leiste\.scrollLeft;/.test(ts));
check('Menü: rückt, solange es waagrecht läuft – Skript und CSS mit derselben Breite', /const MENUE_WAAGRECHT = '\(max-width: 760px\)';/.test(ts) && /@media \(max-width: 760px\) \{\n  \.app-shell \{\n    flex-direction: column;/.test(quelle('src/index.css')));
check('Kopfzeile: Sprachwahl am Handy 44 px statt ganzes Wort', /\.sprach-wahl-huelle \{\s*justify-content: center;\s*width: 44px;/.test(css) && !/style=\{\{ width: 'auto'/.test(quelle('src/i18n/SprachWahl.tsx')));

const liste = quelle('src/winterdex/pages/Operations.tsx');
check('WinterDex „Einsätze“: Objekt ist der Titel, Maßnahme der Status, kurze Karten', /table-wrap karten-kurz/.test(liste) && /<th className="titel">/.test(liste) && /<th className="st">/.test(liste));
check('… Stornieren (am Handy nicht in der Liste) gibt es auf der Einsatz-Seite, nur für Inhaber', /!op\.canceled && orgData\?\.role === 'owner'/.test(quelle('src/winterdex/pages/OperationDetail.tsx')) && /await cancelOperation\(client, op\.id, s\(v\.reason\)\);/.test(quelle('src/winterdex/pages/OperationDetail.tsx')));
ende();
