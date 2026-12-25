// PrüfDex, Prüfliste je Land: Ein Betrieb in Österreich oder der Schweiz bekam im Dashboard die deutsche Grundlage (DGUV
// Vorschrift 3), im Bericht der App aber seine eigene. Für Geräte gilt in der Schweiz VUV Art. 32b, nicht die NIV.
//   Aufruf:     node tests/pruefdex-bericht-land.test.mjs
//   App-Stand:  PRUEFDEX_REPO=<Ordner> (App 1.3.28 oder neuer), sonst der veröffentlichte Hauptzweig
import { existsSync, readFileSync } from 'node:fs';
import { check, ende, lade, quelle } from './q-helfer.mjs';
import { appOrdner, deTexte } from './app-stand.mjs';

const { berichtLand } = await lade('src/pruefdex/berichtLand.ts');
const { LEGAL_BASIS } = await lade('src/pruefdex/types.ts');
const { buildReportHtml } = await lade('src/pruefdex/report.ts');
const html = (land) => buildReportHtml({ id: 'o', name: 'Betrieb', land, address: null, created_at: '' }, null, []);
const DEUTSCH = /DGUV|BetrSichV|VDE|DIN/;

for (const land of ['DE', null, undefined, '']) {
  const b = berichtLand(land);
  check(`${land === '' ? 'leer' : land}: DGUV-V3-Prüfliste mit deutscher Grundlage`, b.titel === 'DGUV-V3-Prüfliste' && b.grundlage === LEGAL_BASIS, b);
}
for (const land of ['AT', 'CH', 'LI', 'FR', 'GB']) {
  const h = html(land);
  check(`${land}: keine deutsche Regel in der ganzen Prüfliste`, !DEUTSCH.test(h), h.match(DEUTSCH)?.[0]);
  check(`${land}: Überschrift und Dateiname „Prüfliste“`, h.includes('<h1>Prüfliste</h1>') && h.includes('<title>Prüfliste — Alle Geräte</title>'));
  check(`${land}: Kasten zeigt die Grundlage des Landes`, h.includes(`<div class="legal">${berichtLand(land).grundlage}</div>`));
}
check('AT nennt die ESV 2012, CH die VUV, LI das LGBl.', /ESV 2012/.test(berichtLand('AT').grundlage) && /VUV\), Art\. 32b/.test(berichtLand('CH').grundlage) && /LGBl\. 1998 Nr\. 111/.test(berichtLand('LI').grundlage));
check('Nur Österreich verlangt die Elektrofachkraft', ['AT', 'CH', 'LI', 'FR'].map((l) => /Elektrofachkraft/.test(berichtLand(l).grundlage)).join() === 'true,false,false,false');
check('Land ohne belegten Satz: neutral, nichts erfunden', berichtLand('FR').grundlage.startsWith('Maßgeblich sind die örtlichen Vorschriften'));
check('DE: Prüfliste wie bisher', html('DE').includes('<h1>DGUV-V3-Prüfliste</h1>') && html('DE').includes(`<div class="legal">${LEGAL_BASIS}</div>`));
check('Nirgends mehr die NIV (gilt für Installationen, nicht für Geräte)', !/\bNIV\b/.test(LEGAL_BASIS + quelle('src/pruefdex/berichtLand.ts') + quelle('src/pruefdex/report.ts')));

// Wortgleich mit der App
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
  // 1.3.27 nennt für die Schweiz noch „NIV/VUV“: Die Prüfliste ist ab 1.3.28 gleich
  if (/NIV/.test(texte['recht.laenderHinweisDe'])) console.log('  (App ist noch 1.3.27 oder älter: Satz „AT: ESV 2012; CH: …“ nicht verglichen)');
  else check('DE: Satz zu Österreich und der Schweiz wortgleich mit der App', LEGAL_BASIS.endsWith(texte['recht.laenderHinweisDe']), texte['recht.laenderHinweisDe']);
}
ende();
