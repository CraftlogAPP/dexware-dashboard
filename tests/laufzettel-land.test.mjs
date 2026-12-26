// Laufzettel in anderen Ländern (26.12.2026): Feiertage, Soll und Sätze wie in der App.
//   [1] Feiertage je Land: dieselbe Liste wie die App, DE, AT und CH unverändert
//   [2] Soll: 0 nur, wo das Arbeitsrecht frei gibt oder der Betrieb „An Feiertagen kein Soll“ gewählt hat
//   [3] Druck und Excel: kein Gesetz aus DE oder AT, Uhrzeiten in der Zeit des Landes
//   [4] Seiten: Land des Betriebs steht in der Auswahl, Regeln für DE, AT und CH nur dort
//   Aufruf: node tests/laufzettel-land.test.mjs      Mit PINNDEX_REPO=<Ordner der App> zusätzlich: Liste und Sätze gleich
process.env.TZ = 'Europe/Vienna';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { check, ende, lade, quelle } from './q-helfer.mjs';

const Z = await lade('src/pinndex/zeit/logic.ts');
const F = await lade('src/pinndex/zeit/feiertageLand.ts');
const D = await lade('src/pinndex/zeit/zeitDruck.ts');
const X = await lade('src/pinndex/zeit/zeitExport.ts');
const E = await lade('src/pinndex/exportLists.ts');
const P = await lade('src/pinndex/timesPrint.ts');
const { excelSerial } = await lade('src/lib/xlsx.ts');
const ANDERE = ['BE', 'BG', 'CZ', 'DK', 'FI', 'FR', 'GB', 'IE', 'IT', 'LI', 'LU', 'NL', 'NO', 'PL', 'RO', 'SE'];
const NOW = new Date(2028, 0, 3, 18).getTime();
const org = (land, mehr = {}) => ({ id: 'o', name: 'Muster', land, soll_woche_min: 2400, soll_tage: [1, 2, 3, 4, 5], ...mehr });
const jahr = (o, y = 2027) => Z.tageDerPerson([], new Date(y, 0, 1), new Date(y + 1, 0, 1), o, NOW);
const tag = (o, key) => jahr(o, Number(key.slice(0, 4))).find((t) => t.key === key);

console.log('\n[1 Feiertage]');
check('16 Länder mit Liste, Ungarn und unbekannte ohne', ANDERE.every((l) => F.hatLandFeiertage(l) && Z.feiertagsLand(l) === l) && ['HU', 'XX', 'US'].every((l) => Z.feiertagsLand(l) === 'XX' && Z.feiertage(2027, Z.feiertagsLand(l)).size === 0));
check('DE, AT und CH: eigene Liste wie bisher', ['DE', 'AT', 'CH'].map((l) => Z.feiertage(2027, l).size).join() === '9,13,4' && Z.feiertage(2027, 'DE').get('2027-03-26') === 'Karfreitag' && Z.feiertage(2027, 'AT').get('2027-05-27') === 'Fronleichnam', ['DE', 'AT', 'CH'].map((l) => Z.feiertage(2027, l).size));
check('Beispiele in der Sprache des Landes', Z.feiertage(2027, 'PL').get('2027-11-11') === 'Narodowe Święto Niepodległości' && Z.feiertage(2027, 'FR').get('2027-07-14') === 'Fête nationale' && Z.feiertage(2027, 'RO').get('2027-05-03') === 'A doua zi de Paști');
check('Ersatztag, wenn der Feiertag aufs Wochenende fällt', Z.feiertage(2027, 'GB').get('2027-12-27') === 'Christmas Day (Ersatztag)' && Z.feiertage(2027, 'GB').get('2027-12-28') === 'Boxing Day (Ersatztag)', [...Z.feiertage(2027, 'GB')]);

console.log('\n[2 Soll]');
check('Polen: Feiertag gibt frei, Soll 0, Name steht da', tag(org('PL'), '2027-11-11').soll === 0 && tag(org('PL'), '2027-11-11').feiertag.startsWith('Narodowe') && tag(org('PL'), '2027-11-10').soll === 480);
check('Dänemark: Name steht da, Soll bleibt', tag(org('DK'), '2027-05-06').soll === 480 && tag(org('DK'), '2027-05-06').feiertag === 'Kristi himmelfartsdag');
check('… mit „An Feiertagen kein Soll“ 0', tag(org('DK', { feiertag_frei: true }), '2027-05-06').soll === 0);
check('Finnland: nur die Tage, an denen das Gesetz frei gibt', tag(org('FI'), '2027-12-06').soll === 0 && tag(org('FI'), '2027-01-06').soll === 480);
check('Italien: frei, der Betrieb darf es ausschalten; Polen nicht', tag(org('IT'), '2027-06-02').soll === 0 && tag(org('IT', { feiertag_frei: false }), '2027-06-02').soll === 480 && tag(org('PL', { feiertag_frei: false }), '2027-11-11').soll === 0);
check('DE, AT und CH: Schalter ohne Wirkung', ['DE', 'AT', 'CH'].every((l) => JSON.stringify(jahr(org(l))) === JSON.stringify(jahr(org(l, { feiertag_frei: false })))) && tag(org('DE'), '2027-03-26').soll === 0);
check('Buch: Ungarn behält sein Land, ohne Soll; ohne Land neutral wie bisher; sonst unverändert', (({ land, soll_woche_min: s }) => land === 'HU' && s === null)(Z.buchOrg(org('HU'))) && (({ land, soll_woche_min: s }) => land === 'XX' && s === null)(Z.buchOrg(org(null))) && ['DE', 'AT', 'CH', 'FR'].every((l) => { const o = org(l); return Z.buchOrg(o) === o; }));
check('keine Hinweise aus fremdem Arbeitsrecht', ANDERE.every((l) => Z.lawLandOf(l) === 'XX'));
check('Schalter nur, wo der Betrieb entscheidet und der Server die Angabe kennt', Z.mitFeiertagSchalter('DK', { feiertag_frei: null }) && Z.mitFeiertagSchalter('IT', { feiertag_frei: null }) && !Z.mitFeiertagSchalter('DK', {}) && ['PL', 'HU', 'DE', 'AT', 'CH', '', null].every((l) => !Z.mitFeiertagSchalter(l, { feiertag_frei: null })));

console.log('\n[3 Druck und Excel]');
const RECHT = /§|AZG|ArbZG|\bArG|ArbVG|BetrVG|AVRAG|BAG /;
const block = (beginn, end) => ({ id: 'b1', user_id: 'u', user_name: 'Max', art: 'sonst', beginn, ende: end, kunde: null, job_id: null, nachgetragen: false, korrigiert_am: null, nachgereicht_am: null, gestrichen_am: null });
const b = block('2027-11-11T23:30:00Z', '2027-11-12T07:00:00Z');
const buch = (land) => {
  const o = Z.buchOrg(org(land));
  const tage = Z.tageDerPerson([b], new Date(2027, 10, 1), new Date(2027, 11, 1), o, NOW);
  return { o, tage, html: D.arbeitszeitbuchHtml({ orgName: 'Muster', monat: new Date(2027, 10, 1), land: Z.lawLandOf(o.land), soll: Z.sollOf(o), ohneLand: !land, personen: [{ name: 'Max', tage, blocks: [b], verlauf: [] }], now: NOW }) };
};
check('Arbeitszeitbuch: Feiertag des Landes, kein fremdes Gesetz', buch('PL').html.includes('Narodowe Święto Niepodległości') && ANDERE.concat('HU').every((l) => !RECHT.test(buch(l).html)), ANDERE.filter((l) => RECHT.test(buch(l).html)));
check('Arbeitszeitbuch: DE und AT nennen ihr Gesetz weiter', /§ 16 Abs\. 2 ArbZG/.test(buch('DE').html) && /§ 26 AZG/.test(buch('AT').html));
const zelle = (land) => {
  const { o, tage } = buch(land);
  const s = X.zeitSheets({ orgName: 'Muster', zeitraum: 'x', land: Z.lawLandOf(o.land), zone: Z.excelZone(land), personen: [{ name: 'Max', tage, blocks: [b] }], now: NOW });
  return { ende: s[0].rows[0][3], text: JSON.stringify(s) };
};
check('Excel: Ende mit Datum nur, wenn es dort ein anderer Tag ist', typeof zelle('GB').ende === 'object' && typeof zelle('DE').ende === 'string' && typeof zelle('FI').ende === 'string', [zelle('GB').ende, zelle('DE').ende]);
check('Excel: kein fremdes Gesetz', ANDERE.every((l) => !RECHT.test(zelle(l).text)));
const wand = (l) => Math.round((excelSerial(b.beginn, Z.excelZone(l)) % 1) * 1440);
check('Zeitzone: DE, AT, CH und ohne Land wie bisher, sonst die des Landes', ['DE', 'AT', 'CH', null, undefined, 'FR', 'PL'].every((l) => Z.excelZone(l) === 'Europe/Berlin') && wand('DE') === 30 && wand('GB') === 1410 && wand('IE') === 1410 && ['FI', 'RO', 'BG'].every((l) => wand(l) === 90), ['DE', 'GB', 'FI'].map(wand));
{
  const job = { id: 'j', status: 'done', title: 'Therme', started_at: '2027-11-11T08:00:00Z', finished_at: '2027-11-11T09:00:00Z', updated_at: '2027-11-11T09:00:00Z', work_seconds: 3600, assigned_to: null, outcome: null };
  const info = (land) => JSON.stringify(E.jobSheets({ orgName: 'Muster', members: [], jobs: [job], fixedIds: new Set(), period: { from: '2027-11-01', to: '2027-11-30' }, withCanceled: false, selection: [], land, now: new Date(NOW) }));
  const satz = 'Keine Arbeitszeitaufzeichnung im Sinne von § 16 Abs. 2 ArbZG bzw. § 26 AZG (Pausen, Fahrten außerhalb von Aufträgen fehlen).';
  check('Excel „Aufträge“: Satz in DE, AT, CH und ohne Land unverändert, sonst ohne Gesetz', ['DE', 'AT', 'CH', null, undefined].every((l) => info(l).includes(satz) && info(l).includes('Ortszeit (Mitteleuropa).')) && ANDERE.every((l) => !RECHT.test(info(l)) && info(l).includes('Keine Arbeitszeitaufzeichnung (Pausen')));
  check('… Uhrzeit nur dort „Mitteleuropa“, wo es stimmt', info('GB').includes('Alle Zeiten in Ortszeit. Tag') && info('PL').includes('(Mitteleuropa)'));
  const zeiten = (land) => P.buildTimesHtml({ orgName: 'Muster', periodLabel: 'x', rows: [{ id: 'u', name: 'Max', seconds: 0, done: 0, fixed: 0, jobs: [] }], fixedIds: new Set(), secondsOf: () => 0, land });
  check('Druck „Zeiten“ ebenso', ['DE', 'AT', 'CH', null].every((l) => zeiten(l).includes(satz)) && ANDERE.every((l) => !RECHT.test(zeiten(l).replace(/<style>[^]*?<\/style>/, ''))));
}

console.log('\n[4 Seiten]');
const seite = quelle('src/pinndex/pages/Arbeitszeit.tsx').replace(/\s+/g, ' ');
const team = quelle('src/pinndex/pages/Team.tsx').replace(/\s+/g, ' ');
check('Auswahl zeigt auch ein anderes Land des Betriebs, mit Namen', seite.includes("landWahl(DACH_WAHL, org.land ?? '').map(") && seite.includes("org.land ? landName(org.land) : 'Land nicht gewählt'"));
check('Betriebsrat-Satz nur in DE, AT, CH und ohne Land', /\{anderes \? \( 'Informiere dein Team vorher\. [^']+' \) : \( <> Du bist als Betrieb/.test(seite) && seite.includes("const anderes = lawLandOf(land) === 'XX';"));
check('Schalter wird nur gespeichert, wenn er geändert wurde', seite.includes('...(mitSchalter && frei !== (org.feiertag_frei ?? null) ? { feiertag_frei: frei } : {})'));
check('Standort: Regeln für DE, AT und CH nur dort', team.includes("lawLandOf(org.land) === 'XX' ? STANDORT_ANDERE : STANDORT_DACH") && team.split('${standortRegeln}').length === 2 && team.split('{standortRegeln}').length === 3 && team.split('ArbVG').length === 2);

const app = process.env.PINNDEX_REPO;
if (app && existsSync(app)) {
  console.log('\n[Wie in der App]');
  const lies = (f) => readFileSync(path.join(app, 'mobile/src', f), 'utf8').replace(/\r\n/g, '\n');
  check('Feiertagsliste: dieselbe Datei', quelle('src/pinndex/zeit/feiertageLand.ts').replace(/\r\n/g, '\n').split('\n').slice(1).join('\n') === lies('lib/feiertageLand.ts'));
  const worte = lies('i18n/de/einstellungen.ts') + lies('i18n/de/zeiten.ts');
  const saetze = [Z.landHinweis('HU', '{{land}}'), Z.landHinweis('PL', '{{land}}'), Z.landHinweis('FI', '{{land}}'), Z.landHinweis('DK', '{{land}}'), 'An Feiertagen kein Soll', 'Einschalten, wenn dein Betrieb an den landesweiten Feiertagen geschlossen hat.', 'Informiere dein Team vorher. Welche Regeln für die Aufzeichnung gelten, hängt vom Land ab.'];
  check('Sätze Wort für Wort', saetze.every((s) => worte.includes(`'${s}'`)), saetze.filter((s) => !worte.includes(`'${s}'`)));
}
ende();
