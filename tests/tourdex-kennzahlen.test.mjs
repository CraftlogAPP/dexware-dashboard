// TourDex-Übersicht zählt wie die App (AppContext.tsx monthlyStats): „geschäftlich“ = nur Geschäftlich, Arbeitsweg daneben,
// stornierte Fahrten zählen nirgends (auch nicht als unbestätigt), Monat in lokaler Zeit.
//   Aufruf:  node tests/tourdex-kennzahlen.test.mjs   (TOURDEX_APP=<Arbeitskopie> vergleicht mit einem anderen App-Stand)
import './i18n-quelle.mjs';
import { existsSync, readFileSync } from 'node:fs';
import { check, ende, lade, quelle } from './q-helfer.mjs';
import { appOrdner } from './app-stand.mjs';

const K = await lade('src/tourdex/kennzahlen.ts');
const jetzt = new Date(2026, 11, 15, 12, 0); // 15.12.2026 lokal
const f = (o) => ({ distance_km: 10, category: 'business', confirmed: true, canceled: false, start_time: new Date(2026, 11, 3, 8).toISOString(), ...o });
const trips = [
  f({ distance_km: 40 }),
  f({ distance_km: 12, category: 'commute' }),
  f({ distance_km: 25, category: 'private', confirmed: false }),
  f({ distance_km: 100, canceled: true, confirmed: false }),
  f({ distance_km: 30, start_time: new Date(2026, 10, 20, 9).toISOString() }),
  f({ distance_km: 5, category: null, confirmed: false }),
];
const k = K.fahrtKennzahlen(trips, jetzt);
check('gesamt ohne Storno: 40+12+25+30+5 = 112', k.totalKm === 112, k.totalKm);
check('geschäftlich ohne Arbeitsweg (40+30 = 70)', k.geschaeftlichKm === 70, k.geschaeftlichKm);
check('Monat nur mit Arbeitsweg: geschäftlich 0', K.fahrtKennzahlen([f({ category: 'commute' })], jetzt).geschaeftlichKm === 0);
check('Arbeitsweg getrennt ausgewiesen (12)', k.arbeitswegKm === 12);
check('diesen Monat gesamt 82, geschäftlich 40', k.monatTotalKm === 82 && k.monatGeschaeftlichKm === 40, `${k.monatTotalKm}/${k.monatGeschaeftlichKm}`);
check('unbestätigt ohne stornierte Fahrt (2 statt 3)', k.unbestaetigt.length === 2);
check('Monatswechsel in lokaler Zeit: 1.12. 00:30 zählt zum Dezember', K.monatVon(new Date(2026, 11, 1, 0, 30).toISOString()) === '2026-12');

const ORDNER = appOrdner('TourDex', 'TOURDEX_APP');
const APP = `${ORDNER}/src/context/AppContext.tsx`;
if (existsSync(APP)) {
  const a = readFileSync(APP, 'utf8');
  check('App: deductibleKm = businessKm (ohne Arbeitsweg)', a.includes('const deductibleKm = businessKm;'));
  check('App: stornierte Fahrten raus', a.includes("monthKey(t.startTime) === key && !t.canceled"));
  const d = readFileSync(`${ORDNER}/src/screens/DashboardScreen.tsx`, 'utf8');
  check('App-Start zeigt deductibleKm als „geschäftlich“', d.includes('business: formatDistance(stats.deductibleKm'));
}
const ov = quelle('src/tourdex/pages/Overview.tsx');
check('Übersicht nutzt fahrtKennzahlen', ov.includes('const k = fahrtKennzahlen(trips);') && !ov.includes("t.category === 'business'"));
check('Übersicht nennt Arbeitsweg und laufenden Monat', ov.includes('${einheit()} Arbeitsweg') && ov.includes('diesen Monat ${fmtNum(strecke(k.monatGeschaeftlichKm))}'));
ende();
