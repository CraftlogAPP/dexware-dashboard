// PrüfDex im Dashboard (Qualitätsrunde 01.12.2026): Storno in der Geräte-Historie sichtbar (vorher stand eine
// stornierte Prüfung dort als „Bestanden“), Norm wie im PDF der App (DIN EN 50699 / DIN EN 50678 statt der
// zurückgezogenen DIN VDE 0701-0702).
//   Aufruf:  node tests/pruefdex-anzeige.test.mjs
import { existsSync, readFileSync } from 'node:fs';
import { check, ende, lade, quelle } from './q-helfer.mjs';
import { appOrdner } from './app-stand.mjs';

const dd = quelle('src/pruefdex/pages/DeviceDetail.tsx');
check('Geräte-Historie: storniert statt Ergebnis', /i\.canceled \? <span className="badge red">storniert<\/span> : <ResultBadge result=\{i\.result\} \/>/.test(dd));
check('Geräte-Historie: keine Fälligkeit aus stornierter Prüfung', /i\.canceled \? '—' : i\.next_due_date/.test(dd));
const T = await lade('src/pruefdex/types.ts');
check('Grundlage nennt DIN EN 50699 / DIN EN 50678', /DIN EN 50699 \(VDE 0702\) \/ DIN EN 50678 \(VDE 0701\)/.test(T.LEGAL_BASIS));
check('keine alte Norm als Grundlage mehr', !/nach DIN VDE 0701-0702\./.test(T.LEGAL_BASIS));
check('Messwerte-Überschrift mit neuer Norm', quelle('src/pruefdex/pages/InspectionDetail.tsx').includes('Messwerte (DIN EN 50699 / 50678)'));
// Seit der Fassung in 14 Sprachen steht der Kopf je Land in pdf/landPdf.ts
const PDF = `${appOrdner('PruefDex')}/mobile/src/pdf`;
const app = [`${PDF}/landPdf.ts`, `${PDF}/customerReport.ts`].find((f) => existsSync(f));
if (app) check('App-PDF nennt dieselbe Norm', readFileSync(app, 'utf8').includes('DIN EN 50699 (VDE 0702) / DIN EN 50678 (VDE 0701)'));
ende();
