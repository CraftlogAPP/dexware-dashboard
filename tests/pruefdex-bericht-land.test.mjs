// PrüfDex je Land: Ein Betrieb in Österreich oder der Schweiz bekam im Dashboard die deutsche Grundlage (DGUV
// Vorschrift 3), im Bericht der App aber seine eigene. Für Geräte gilt in der Schweiz VUV Art. 32b, nicht die NIV.
//   [1] Prüfliste   [2] Seiten, Dialoge und Excel-Vorlage   [3] wortgleich mit der App
//   Aufruf:     node tests/pruefdex-bericht-land.test.mjs
//   App-Stand:  PRUEFDEX_REPO=<Ordner> (App 1.3.28 oder neuer), sonst der veröffentlichte Hauptzweig
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { check, ende, lade, quelle, WURZEL } from './q-helfer.mjs';
import { appOrdner, deTexte } from './app-stand.mjs';

const { berichtLand, dguvGilt } = await lade('src/pruefdex/berichtLand.ts');
const { LEGAL_BASIS } = await lade('src/pruefdex/types.ts');
const { buildReportHtml } = await lade('src/pruefdex/report.ts');
const html = (land) => buildReportHtml({ id: 'o', name: 'Betrieb', land, address: null, created_at: '' }, null, []);
const DEUTSCH = /DGUV|BetrSichV|VDE|DIN/;

console.log('[1] Prüfliste');
for (const land of ['DE', null, undefined, '']) {
  const b = berichtLand(land);
  check(`${land === '' ? 'leer' : land}: DGUV-V3-Prüfliste mit deutscher Grundlage`, b.titel === 'DGUV-V3-Prüfliste' && b.grundlage === LEGAL_BASIS, b);
}
for (const land of ['AT', 'CH', 'LI', 'FR', 'GB']) {
  const h = html(land);
  check(`${land}: keine deutsche Regel in der ganzen Prüfliste`, !DEUTSCH.test(h), h.match(DEUTSCH)?.[0]);
  check(`${land}: Überschrift und Dateiname „Prüfliste Elektrogeräte“`, h.includes('<h1>Prüfliste Elektrogeräte</h1>') && h.includes('<title>Prüfliste Elektrogeräte — Alle Geräte</title>'));
  check(`${land}: Kasten zeigt die Grundlage des Landes`, h.includes(`<div class="legal">${berichtLand(land).grundlage}</div>`));
}
check('AT nennt die ESV 2012, CH die VUV, LI das LGBl.', /ESV 2012/.test(berichtLand('AT').grundlage) && /VUV\), Art\. 32b/.test(berichtLand('CH').grundlage) && /LGBl\. 1998 Nr\. 111/.test(berichtLand('LI').grundlage));
check('Nur Österreich verlangt die Elektrofachkraft', ['AT', 'CH', 'LI', 'FR'].map((l) => /Elektrofachkraft/.test(berichtLand(l).grundlage)).join() === 'true,false,false,false');
check('Land ohne belegten Satz: neutral, nichts erfunden', berichtLand('FR').grundlage.startsWith('Maßgeblich sind die örtlichen Vorschriften'));
check('DE: Prüfliste wie bisher', html('DE').includes('<h1>DGUV-V3-Prüfliste</h1>') && html('DE').includes(`<div class="legal">${LEGAL_BASIS}</div>`));
check('Nirgends mehr die NIV (gilt für Installationen, nicht für Geräte)', !/\bNIV\b/.test(LEGAL_BASIS + quelle('src/pruefdex/berichtLand.ts') + quelle('src/pruefdex/report.ts')));
check('DE: keine Notiz an uns selbst im Satz für den Kunden', !/wie im PDF der App/.test(LEGAL_BASIS));

console.log('[2] Seiten, Dialoge und Excel-Vorlage');
check('DGUV nur bei Deutschland und ohne Land', ['DE', null, undefined, ''].every(dguvGilt) && !['AT', 'CH', 'LI', 'FR'].some(dguvGilt));
// Jede Zeile mit einer deutschen Vorschrift braucht die Weiche (in derselben oder der Zeile davor); Kommentare zählen nicht.
// types.ts und berichtLand.ts sind die Quelle der Sätze, vorOrt/dguv.ts sind die Grenzwerte
const dateien = readdirSync(path.join(WURZEL, 'src/pruefdex'), { recursive: true }).map((f) => String(f).replace(/\\/g, '/')).filter((f) => /\.tsx?$/.test(f) && !['types.ts', 'berichtLand.ts', 'vorOrt/dguv.ts'].includes(f));
const ohneWeiche = [];
let mitWeiche = 0;
for (const f of dateien) {
  const zeilen = quelle(`src/pruefdex/${f}`).split('\n');
  zeilen.forEach((z, i) => {
    const text = z.replace(/\/\*.*?\*\//g, '').replace(/(^|\s)\/\/.*$/, '');
    if (/^\s*(\/?\*)/.test(z) || !/DGUV|DIN EN|VDE|BetrSichV|TRBS/.test(text)) return;
    if (/dguvGilt\(/.test(z) || /dguvGilt\(/.test(zeilen[i - 1] ?? '')) mitWeiche++;
    else ohneWeiche.push(`${f}:${i + 1}`);
  });
}
check('Keine deutsche Vorschrift ohne Weiche nach dem Land', dateien.length > 20 && ohneWeiche.length === 0, ohneWeiche);
check('Alle sieben bekannten Stellen mit Weiche gefunden', mitWeiche === 7, mitWeiche);
const { deviceTemplateSheets } = await lade('src/pruefdex/importDevices.ts');
const intervall = (org) => deviceTemplateSheets(org).find((b) => b.name === 'Info').rows.find((r) => r[0]?.v === 'Prüfintervall')[1];
check('Excel-Vorlage DE und ohne Land wie bisher', [undefined, {}, { land: null }, { land: 'DE' }].every((o) => intervall(o) === 'In Monaten, z. B. 6, 12 oder 24. Leer = 6 Monate (Richtwert DGUV Vorschrift 3). Die Frist legt der Arbeitgeber fest.'));
check('Excel-Vorlage AT und CH ohne DGUV', ['AT', 'CH'].every((land) => intervall({ land }) === 'In Monaten, z. B. 6, 12 oder 24. Leer = 6 Monate. Die Frist legt der Arbeitgeber fest.'));
const dialoge = quelle('src/pruefdex/dialogs.tsx');
for (const f of ['pages/Devices.tsx', 'pages/DeviceDetail.tsx', 'pages/Inspections.tsx', 'pages/InspectionDetail.tsx']) {
  const q = quelle(`src/pruefdex/${f}`);
  check(`${f}: jeder Dialog bekommt das Land`, (q.match(/<(Device|Inspection)Dialog\b/g) ?? []).length === (q.match(/land=\{org\.org\.land\}/g) ?? []).length);
}

console.log('[3] wortgleich mit der App');
const APP = `${appOrdner('PruefDex', 'PRUEFDEX_REPO')}/mobile/src`;
const lies = (f) => (existsSync(`${APP}/${f}`) ? readFileSync(`${APP}/${f}`, 'utf8') : '');
const texte = deTexte(APP);
if (!texte['recht.laenderHinweisDe']) console.log('  (ohne Vergleich mit der App: Ordner fehlt)');
else {
  const land = lies('pdf/landPdf.ts') + lies('lib/rechtLaender.ts');
  for (const l of ['AT', 'CH', 'LI']) {
    const satz = berichtLand(l).grundlage.split(' Die Grenzwerte ')[0];
    check(`${l}: Satz wortgleich mit der App`, land.includes(satz), satz);
  }
  check('Grenzwerte und prüfende Person wortgleich mit der App',
    berichtLand('AT').grundlage.endsWith(`${texte['pdf.fuss.grenzwerte']} ${texte['pdf.fuss.elektrofachkraft']}`) && berichtLand('CH').grundlage.endsWith(`${texte['pdf.fuss.grenzwerte']} ${texte['pdf.fuss.werNeutral']}`));
  check('Hinweis zum Prüfintervall wortgleich mit der App', dialoge.includes(`'${texte['pruefung.frist.kurzNeutral']}'`), texte['pruefung.frist.kurzNeutral']);
  // 1.3.27 nennt für die Schweiz noch „NIV/VUV“: Die Prüfliste ist ab 1.3.28 gleich
  if (/NIV/.test(texte['recht.laenderHinweisDe'])) console.log('  (App ist noch 1.3.27 oder älter: Satz „AT: ESV 2012; CH: …“ nicht verglichen)');
  else check('DE: Satz zu Österreich und der Schweiz wortgleich mit der App', LEGAL_BASIS.endsWith(texte['recht.laenderHinweisDe']), texte['recht.laenderHinweisDe']);
}
ende();
