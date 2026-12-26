// Rund um den Jahreswechsel: Wochentafel mit dem richtigen Jahr, Fristen ohne Jahr, Nachtschicht über das Monatsende,
// Auszug über 12 Monate, hinterlegte Räumzeit an einem Feiertag.
//   Aufruf:  node tests/jahreswechsel.test.mjs        (Node ab 22.18, liest die .ts-Dateien direkt)
process.env.TZ = 'Europe/Vienna';
import './i18n-quelle.mjs'; // Quelltext-Prüfungen sehen den deutschen Wortlaut (Sprach-Umbau)
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
const { check, ende, lade, quelle, WURZEL } = await import('./q-helfer.mjs');

console.log('\n[1] AngebotDex: Wochentafel');
{
  const q = quelle('src/installateurdex/planung/Plantafel.tsx').replace(/\r\n/g, '\n');
  check('Woche 28.12.–03.01.: Das Jahr hinter dem letzten Tag gehört zum letzten Tag', /\{deDate\(days\[0\]\)\} – \{deDate\(days\[6\]\)\}\s*\{days\[6\]\.getFullYear\(\)\}/.test(q) && !q.includes('days[0].getFullYear()'));
}

console.log('\n[2] DokuDex: Frist ohne Jahr');
{
  const F = await lade('src/dokudex/deadlineDate.ts');
  const rechne = (tag, text, aiDate, language) => {
    const [j, m, d] = tag.split('-').map(Number);
    const r = F.parseDeadlineDate(text, { ref: new Date(j, m - 1, d, 12), aiDate, language });
    return r.date ? F.isoOf(r.date) + (r.guessedYear ? '~' : '') : 'kein Datum';
  };
  // Bezugstag, Text, Datum der KI, Soll („~“ = Jahr angenommen), Sprache
  const faelle = [
    ['2027-01-05', 'Zahlbar bis 28.12.', null, '2026-12-28~'],
    ['2027-01-05', 'Zahlbar bis 28.12.', '2026-12-28', '2026-12-28'],
    ['2027-01-05', 'Zahlung vor dem 28.12.', '2026-12-28', '2026-12-27'],
    ['2027-01-01', 'Zahlbar bis 31.12.', null, '2026-12-31~'],
    ['2027-01-05', 'Zahlbar bis 01.11.', null, '2027-11-01~'],
    ['2027-01-05', 'Kündbar bis 31.12.', '2027-12-31', '2027-12-31'],
    ['2026-12-28', 'Zahlbar bis 15.01.', null, '2027-01-15~'],
    ['2026-12-31', 'Zahlbar bis 05.01.', null, '2027-01-05~'],
    ['2027-06-10', 'Zahlbar bis 01.04.', '2027-04-01', '2027-04-01~'],
    ['2027-06-10', 'Zahlung vor dem 01.04.', '2027-04-01', '2027-03-31~'],
    ['2027-06-10', 'Zahlbar bis 01.04.', null, '2028-04-01~'],
    ['2026-12-26', 'Zahlbar bis 15.01.', '2026-01-15', '2027-01-15~'],
    ['2028-03-02', 'bis 01.09.', '2027-09-01', '2028-09-01~'],
    ['2028-03-01', 'bis 01.09.', '2027-09-01', '2027-09-01~'],
    ['2027-01-10', 'bis 29.02.', null, '2028-02-29~'],
    ['2027-06-10', 'vor dem 01.03.', '2027-03-01', '2027-02-28~'],
    ['2027-01-05', 'Rechnung vom 05.12.2026, zahlbar bis 28.12.2026', null, '2026-12-28'],
    ['2027-01-05', 'Jährlich kündbar bis 31.12.', null, '2027-12-31~'],
    ['2027-01-05', 'Jährlich kündbar bis 31.12.', '2026-12-31', '2027-12-31~'],
    ['2027-01-05', 'Jährlich kündbar, erstmals bis 31.12.2026', null, '2026-12-31'],
    ['2026-12-31', 'Jährlich kündbar bis 31.12.', null, '2026-12-31~'],
    ['2028-03-10', 'Jährlich kündbar bis 29.02.', null, '2029-02-28~'],
    ['2027-01-05', 'Jährliche Gebühr, zahlbar bis 31.12.', null, '2026-12-31~'],
    ['2027-01-05', 'Halbjährlich, zahlbar bis 31.12.', null, '2026-12-31~'],
    ['2027-01-05', 'Cancel yearly by 31 December', null, '2027-12-31~', 'en'],
    ['2027-01-05', "Résiliable chaque année jusqu'au 31 décembre", null, '2027-12-31~', 'fr'],
    ['2027-01-05', 'Disdetta ogni anno entro il 31 dicembre', null, '2027-12-31~', 'it'],
    ['2027-01-05', 'Jaarlijks opzegbaar tot 31 december', null, '2027-12-31~', 'nl'],
    ['2027-01-05', 'Wypowiedzenie co roku do 31 grudnia', null, '2027-12-31~', 'pl'],
    ['2027-01-05', 'Výpověď každoročně do 31. prosince', null, '2027-12-31~', 'cs'],
    ['2027-01-05', 'Évente felmondható december 31-ig', null, '2027-12-31~', 'hu'],
    ['2027-01-05', 'Reziliere anual până la 31 decembrie', null, '2027-12-31~', 'ro'],
    ['2027-01-05', 'Прекратяване ежегодно до 31 декември', null, '2027-12-31~', 'bg'],
    ['2027-01-05', 'Irtisanottavissa vuosittain 31.12. mennessä', null, '2027-12-31~', 'fi'],
    ['2027-01-05', 'Uppsägning årligen senast 31 december', null, '2027-12-31~', 'sv'],
    ['2027-01-05', 'Oppsigelse årlig innen 31. desember', null, '2027-12-31~', 'nb'],
    ['2027-01-05', 'Opsigelse årligt senest 31. december', null, '2027-12-31~', 'da'],
    ['2027-01-05', "Cotisation annuelle à payer jusqu'au 31 décembre", null, '2026-12-31~', 'fr'],
  ];
  // Kündigen und Verlängern: der nächste solche Tag, denn ein verpasster Termin kostet ein Vertragsjahr
  for (const [language, ...texte] of [
    ['de', 'Kündigung zum 31.12.', 'Vertrag verlängert sich, wenn nicht bis 31.12. gekündigt wird', 'Dein Abo verlängert sich am 31.12.'],
    ['en', 'Cancellation by December 31', 'Your subscription renews on December 31'],
    ['fr', 'Résiliation au plus tard le 31 décembre', 'Le contrat se renouvelle le 31 décembre'],
    ['it', 'Disdetta entro il 31 dicembre'], ['nl', 'Zeg het abonnement uiterlijk 31 december op'], ['pl', 'Umowa przedłuża się 31 grudnia'],
    ['cs', 'Výpověď nejpozději 31. prosince'], ['hu', 'Felmondás legkésőbb december 31-ig'], ['ro', 'Contractul se prelungește pe 31 decembrie'],
    ['bg', 'Прекратяване най-късно на 31 декември'], ['fi', 'Irtisanominen viimeistään 31. joulukuuta'], ['sv', 'Avtalet förlängs den 31 december'],
    ['nb', 'Oppsigelse senest 31. desember'], ['da', 'Sig abonnementet op senest den 31. december'],
  ]) for (const text of texte) faelle.push(['2027-01-05', text, null, '2027-12-31~', language], ['2026-12-26', text, null, '2026-12-31~', language]);
  for (const [language, ...texte] of [
    ['de', 'Widerspruch bis 31.12.', 'Fristverlängerung bis 31.12.', 'Angekündigter Besuch am 31.12.', 'Der Urlaub endet am 31.12.'],
    ['en', 'Payment due by December 31', 'Extension of the deadline to December 31'], ['fr', 'Opposition au plus tard le 31 décembre'], ['pl', 'Sprzeciw najpóźniej 31 grudnia'],
  ]) for (const text of texte) faelle.push(['2027-01-05', text, null, '2026-12-31~', language]);
  faelle.push(['2027-01-05', 'Kündigung zum 31.12.', '2026-12-31', '2027-12-31~'], ['2027-01-05', 'Kündigung bis 31.12.', '2026-12-31', '2027-12-31~'], ['2027-01-05', 'Kündigung bis 31.12.2026', null, '2026-12-31']);
  const falsch = faelle.filter(([t, x, ki, soll, l]) => rechne(t, x, ki, l) !== soll).map(([t, x, ki, soll, l]) => `${t} ${x} (KI ${ki}): ${rechne(t, x, ki, l)} statt ${soll}`);
  check(`Dezember davor, das nähere Jahr der KI, jährliche Termine und Kündigungen (${faelle.length} Fälle)`, falsch.length === 0, falsch.join('\n        '));
  const N = await lade('src/dokudex/fristen.ts');
  const doc = { id: 'a', updated_at: '', title: 'Brief', type: 'invoice', project_id: null, ai_type: null, summary: null, deadlines: ['Zahlbar bis 28.12.'], notes: null, created_at: '2027-01-05T10:00:00.000Z' };
  check('Übersicht: Eine Frist vom Dezember davor steht im Jänner nicht mehr unter den nächsten Fristen', N.naechsteFristen([doc], new Date(2027, 0, 5, 12)).length === 0);
  check('… am 27.12. steht sie dort', N.naechsteFristen([{ ...doc, created_at: '2026-12-20T10:00:00.000Z' }], new Date(2026, 11, 27, 12)).length === 1);
}

console.log('\n[3] Laufzettel: Nachtschicht über das Monatsende');
{
  const Z = await lade('src/pinndex/zeit/logic.ts');
  const D = await lade('src/pinndex/zeit/zeitDruck.ts');
  const X = await lade('src/pinndex/zeit/zeitExport.ts');
  let n = 0;
  const iso = (s) => new Date(s).toISOString();
  const B = (art, von, bis, extra = {}) => ({
    id: `b${++n}`, org_id: 'o', user_id: 'u1', user_name: 'Tom', art, job_id: null, kunde: null, beginn: iso(von), ende: iso(bis), nachgetragen: false, notiz: null,
    korrigiert_von: null, korrigiert_name: null, korrigiert_am: null, korrektur_grund: null, nachgereicht_am: null, gestrichen_am: null, gestrichen_von: null, gestrichen_name: null, gestrichen_grund: null,
    created_at: iso(von), updated_at: iso(von), ...extra,
  });
  const org = { land: 'AT', soll_woche_min: null, soll_tage: [] };
  const jetzt = Date.parse(iso('2027-02-04T09:00'));
  const monat = (j, m) => Z.monatsZeitraum(new Date(j, m - 1, 15));
  const tag = 86_400_000;
  /** wie Arbeitszeit.tsx: laden, Tage rechnen, Abschnitte daraus */
  const monatVon = (alle, { from, to }) => {
    const geladen = alle.filter((b) => Date.parse(b.beginn) >= from.getTime() - 2 * tag && Date.parse(b.beginn) < to.getTime() + 2 * tag);
    const tage = Z.tageDerPerson(geladen, from, to, org, jetzt);
    return { name: 'Tom', tage, blocks: Z.abschnitteDerTage(tage) };
  };
  const std = (p) => Z.fmtHM(Z.zeitraumSumme(p.tage, org, jetzt).arbeit);
  const blaetter = (p) => X.zeitSheets({ orgName: 'Muster', zeitraum: 'x', land: 'AT', personen: [p], now: jetzt });
  const wert = (z) => (z && typeof z === 'object' ? z.v : z);
  const excelStunden = (p, blatt, spalte, nur = () => true) => Math.round(blaetter(p).find((s) => s.name === blatt).rows.filter(nur).reduce((s, r) => s + wert(r[spalte]), 0) * 100) / 100;
  const ohnePause = (r) => wert(r[2]) !== 'Pause';

  const nacht = [
    B('fahrt', '2026-12-31T22:00', '2027-01-01T00:30'),
    B('pause', '2027-01-01T00:30', '2027-01-01T01:00'),
    B('fahrt', '2027-01-01T01:00', '2027-01-01T06:00', { korrigiert_am: iso('2027-01-02T09:00'), korrigiert_name: 'Eva', korrektur_grund: 'Ende vergessen' }),
  ];
  const dez = monatVon(nacht, monat(2026, 12));
  const jan = monatVon(nacht, monat(2027, 1));
  check('31.12. 22:00 bis 06:00 mit Pause: Dezember 7:30, Jänner 0:00', std(dez) === '7:30' && std(jan) === '0:00', [std(dez), std(jan)]);
  check('Excel Dezember: „Tage“ und „Blöcke“ ergeben dieselben Stunden', excelStunden(dez, 'Tage', 5) === 7.5 && excelStunden(dez, 'Blöcke', 6, ohnePause) === 7.5, [excelStunden(dez, 'Tage', 5), excelStunden(dez, 'Blöcke', 6, ohnePause)]);
  check('Excel Jänner: nichts aus der Schicht vom Dezember', blaetter(jan).find((s) => s.name === 'Blöcke').rows.length === 0);
  const pdf = (p, m) => D.arbeitszeitbuchHtml({ orgName: 'Muster', monat: m, land: 'AT', soll: null, personen: [{ ...p, verlauf: [] }], now: jetzt });
  check('PDF Dezember: Korrektur nach Mitternacht hat ihre Fußnote und die Nummer am 31.12.', /korrigiert am 02\.01\.2027 von Eva/.test(pdf(dez, new Date(2026, 11, 1))) && /31\.12\.<sup>1<\/sup>/.test(pdf(dez, new Date(2026, 11, 1))));
  check('PDF Jänner: keine Fußnote ohne Zeile', !/korrigiert am/.test(pdf(jan, new Date(2027, 0, 1))));

  const lang = [B('fahrt', '2026-12-31T20:00', '2027-01-01T04:00'), B('fahrt', '2027-01-01T09:00', '2027-01-01T20:00'), B('fahrt', '2027-01-02T01:00', '2027-01-02T03:00')];
  check('Schicht bis in den 02.01.: alle Abschnitte im Dezember', std(monatVon(lang, monat(2026, 12))) === '21:00', std(monatVon(lang, monat(2026, 12))));
  const neu = [B('fahrt', '2027-01-01T07:00', '2027-01-01T12:00')];
  check('Wer am 01.01. anfängt: keine Abschnitte im Dezember (keine leere Seite), 5:00 im Jänner', monatVon(neu, monat(2026, 12)).blocks.length === 0 && std(monatVon(neu, monat(2027, 1))) === '5:00');
  const strich = [B('fahrt', '2026-12-10T07:00', '2026-12-10T12:00', { gestrichen_am: iso('2026-12-11T08:00'), gestrichen_name: 'Eva', gestrichen_grund: 'doppelt' })];
  check('Nur Gestrichenes im Monat: Die Person bleibt im Druck, mit Fußnote', monatVon(strich, monat(2026, 12)).blocks.length === 1 && /gestrichen am 11\.12\.2026 von Eva/.test(pdf(monatVon(strich, monat(2026, 12)), new Date(2026, 11, 1))));
  const q = quelle('src/pinndex/pages/Arbeitszeit.tsx');
  check('Seite: zwei Tage Nachlauf, Druck und Excel nehmen nur die Abschnitte des Monats', q.includes('data.zeit(addDays(from, -2), addDays(to, 2))') && q.includes('blocks: abschnitteDerTage(zeilen)') && (q.match(/\.filter\(\(p\) => p\.blocks\.length > 0\)/g) ?? []).length === 2 && !q.includes('monatsBlocks'));
}

console.log('\n[4] ObjektDex: Nummer im neuen Jahr');
check('Firmendaten sagen, dass die Nummer mit Jahr jedes Jahr bei 1 beginnt', quelle('src/objektdex/pages/RechnungEinrichtung.tsx').includes("'Danach wird fortlaufend weitergezählt. Steht das Jahr in der Nummer, beginnt jedes Jahr wieder bei 1. Eine schon vergebene Nummer ist nicht möglich.'"));

console.log('\n[5] Wechselzeit: Auszug über 12 Monate');
{
  const PDF = await lade('src/wechselzeit/pdf.ts');
  const { exportRange } = await lade('src/wechselzeit/lib/web.ts');
  const db = {
    family: { id: 'f', name: 'Muster' }, members: [{ user_id: 'u1', slot: 'a', display_name: 'Anna', color: '#2E6E73' }, { user_id: 'u2', slot: 'b', display_name: 'Tom', color: '#B7802A' }],
    children: [{ id: 'k', name: 'Mia', deleted_at: null }], patterns: [], overrides: [], swaps: [], events: [], messages: [], reads: [], expenses: [], logs: [],
  };
  const monate = (html) => [...html.matchAll(/<div class="month"><b>([^<]+)<\/b>/g)].map((m) => m[1]);
  for (const [heute, erster, letzter] of [['2026-12-26', '2025', 'Dezember 2026'], ['2027-01-01', '2026', '2027'], ['2027-01-31', '2026', '2027']]) {
    const html = PDF.buildHtml(db, exportRange('365', heute, { from: '', to: '' }));
    const m = monate(html);
    check(`${heute}: 13 Kalendermonate, der laufende ist dabei`, m.length === 13 && m[0].includes(erster) && m[12].includes(letzter) && !/Der Betreuungsplan zeigt höchstens/.test(html), m);
  }
  const drei = PDF.buildHtml(db, { from: '2024-01-01', to: '2027-01-31' });
  check('drei Jahre und ein Monat: vollständig, ohne Hinweis', monate(drei).length === 37 && !/Der Betreuungsplan zeigt höchstens/.test(drei));
  const vier = PDF.buildHtml(db, { from: '2023-01-01', to: '2026-12-31' });
  check('länger: Der Auszug sagt mit dem Satz der App, wo der Plan endet', monate(vier).length === 37 && vier.includes('<h2>Betreuungsplan</h2><p>Der Betreuungsplan zeigt höchstens 37 Monate, hier 01.01.2023 bis 31.01.2026. Die Listen darunter umfassen den ganzen Zeitraum.</p>'), vier.match(/<h2>Betreuungsplan<\/h2>[^\n]*/)?.[0]);
}

console.log('\n[6] WinterDex: Räumzeit in der Schadenfall-Akte');
{
  const K = await lade('src/i18n/index.ts');
  const A = await lade('src/winterdex/schadenfallAkte.ts');
  const I18N = path.join(WURZEL, 'src/i18n');
  const json = (s) => JSON.parse(readFileSync(path.join(I18N, s, 'wd.json'), 'utf8'));
  const sprachen = readdirSync(I18N, { withFileTypes: true }).filter((d) => d.isDirectory() && /^[a-z]{2}$/.test(d.name) && d.name !== 'de').map((d) => d.name).sort();
  const tz = 'Europe/Vienna';
  const um = (tag) => Date.parse(`${tag}T06:30:00Z`);
  const DE = { mo_fr: '07:00-20:00', sa: '07:00-20:00', so: '08:00-20:00' };
  const satz = (d, tag) => A.raeumzeitSatz(d, um(tag), tz);
  const faelle = [
    ['Freitag 01.01.', DE, '2027-01-01', 'Hinterlegte Räumzeit für Fr: 07:00–20:00 Uhr. Für Sonn- und Feiertage: 08:00–20:00 Uhr.'],
    ['Samstag 26.12.', DE, '2026-12-26', 'Hinterlegte Räumzeit für Sa: 07:00–20:00 Uhr. Für Sonn- und Feiertage: 08:00–20:00 Uhr.'],
    ['Sonntag 27.12.: wie bisher', DE, '2026-12-27', 'Hinterlegte Räumzeit für So: 08:00–20:00 Uhr.'],
    ['nur Mo–Fr eingetragen', { mo_fr: '07:00-20:00', sa: '', so: '' }, '2027-01-01', 'Hinterlegte Räumzeit für Fr: 07:00–20:00 Uhr. Für Sonn- und Feiertage: nicht hinterlegt.'],
    ['nur Mo–Fr eingetragen, am Sonntag: wie bisher', { mo_fr: '07:00-20:00' }, '2026-12-27', 'Räumzeit für So: nicht hinterlegt.'],
    ['nur Sonntag eingetragen', { mo_fr: '', so: '08:00-20:00' }, '2027-01-01', 'Räumzeit für Fr: nicht hinterlegt. Für Sonn- und Feiertage: 08:00–20:00 Uhr.'],
    ['gleiche Zeiten: wie bisher', { mo_fr: '06:00-22:00', sa: '06:00-22:00', so: '06:00-22:00' }, '2027-01-01', 'Hinterlegte Räumzeit für Fr: 06:00–22:00 Uhr.'],
    ['gleiche Zeiten, anders getippt: wie bisher', { mo_fr: '06:00-22:00', so: '06:00 – 22:00' }, '2027-01-01', 'Hinterlegte Räumzeit für Fr: 06:00–22:00 Uhr.'],
    ['nichts eingetragen: wie bisher', {}, '2027-01-01', 'Räumzeit für Fr: nicht hinterlegt.'],
    ['nichts gespeichert: wie bisher', null, '2027-01-01', 'Räumzeit für Fr: nicht hinterlegt.'],
  ];
  for (const [name, d, tag, soll] of faelle) check(name, satz(d, tag) === soll, satz(d, tag));
  const schluessel = ['raeumzeitUndFeiertag', 'raeumzeitFeiertagFehlt', 'raeumzeitNurFeiertag'].map((k) => `wd.schadenfallAkte.${k}`);
  const fehlt = sprachen.flatMap((s) => schluessel.filter((k) => !json(s)[k]).map((k) => `${s} ${k}`));
  check(`die drei neuen Sätze in ${sprachen.length} weiteren Sprachen`, sprachen.length === 13 && fehlt.length === 0, fehlt);
  const EN = json('en');
  const schlecht = [];
  for (const s of sprachen) {
    K.spracheFuerTest(s, s === 'en' ? EN : { ...EN, ...json(s) });
    const beide = satz(DE, '2027-01-01');
    if (!beide.includes('07:00–20:00') || !beide.includes('08:00–20:00') || beide.indexOf('07:00') > beide.indexOf('08:00') || /\{\{|undefined/.test(beide)) schlecht.push(`${s}: ${beide}`);
    if (!satz({ mo_fr: '07:00-20:00' }, '2027-01-01').includes('07:00–20:00') || !satz({ so: '08:00-20:00' }, '2027-01-01').includes('08:00–20:00')) schlecht.push(`${s}: Zeit fehlt`);
  }
  K.spracheFuerTest('de', null);
  check('… nennen in jeder Sprache beide Zeiten in derselben Reihenfolge', schlecht.length === 0, schlecht);
}

ende();
