// Standort eines Einsatzes im Leistungsnachweis und in der Einsatzliste, mit den Regeln der App (ObjektDex/mobile:
// lib/auftraggeberBerichtText.ts gpsZustand, pdf/report.ts gpsCell) und des Berichts vom Server. Bis 24.12.2026 stand im
// Nachweis bei jedem Stempel „vor Ort“, auch 5 km vom Objekt entfernt, und bei unbekannter Genauigkeit „±0 m“.
import type { OdOperation } from './types';
import { $t } from '../i18n/index.ts';
import '../i18n/de/od.ts';

type Stempel = Pick<OdOperation, 'lat' | 'gps_accuracy_m' | 'gps_mocked' | 'distance_m'>;

/** Bestätigt am Objekt: Abstand bekannt und höchstens 100 m bzw. 2× Genauigkeit, nur bei höchstens ±100 m, kein Fake-GPS */
export const istVorOrt = (o: Stempel): boolean =>
  o.lat != null &&
  !o.gps_mocked &&
  o.distance_m != null &&
  (o.gps_accuracy_m ?? 0) <= 100 &&
  o.distance_m <= Math.max(100, 2 * (o.gps_accuracy_m ?? 0));

/** Warnung „weit vom Objekt“. Höchstens ±100 m zählen: Sonst fehlte sie gerade bei ungefährem Standort (±2000 m). */
export const istWeitWeg = (o: Stempel): boolean =>
  o.lat != null && o.distance_m != null && o.distance_m > Math.max(100, 2 * Math.min(100, o.gps_accuracy_m ?? 0));

/** Warnung „Ortung ungenau“ ab hier, wie die App */
const UNGENAU_AB_M = 50;

/** „±6 m“ und „13 m vom Objekt“. Was unbekannt ist, fehlt. */
export const gpsAngaben = (o: Stempel): string[] => [
  ...(o.gps_accuracy_m != null ? [$t('od.report.genauigkeitM', { round: Math.round(o.gps_accuracy_m) })] : []),
  ...(o.distance_m != null ? [$t('od.report.mVomObjekt', { round: Math.round(o.distance_m) })] : []),
];

/** „vor Ort (±6 m, 13 m vom Objekt)“, sonst „GPS-Stempel vorhanden (±12 m, 5200 m vom Objekt)“ */
export function standortText(o: Stempel): string {
  const angaben = gpsAngaben(o);
  return `${istVorOrt(o) ? $t('od.report.vorOrt') : $t('od.report.gpsStempelVorhanden')}${angaben.length > 0 ? ` (${angaben.join(', ')})` : ''}`;
}

/** Warnungen zum Standort (ohne Fake-GPS, das hat eine eigene Zeile) */
export const standortWarnungen = (o: Stempel): string[] => [
  ...(o.lat != null && o.gps_accuracy_m != null && o.gps_accuracy_m > UNGENAU_AB_M ? [$t('od.report.ortungUngenau')] : []),
  ...(istWeitWeg(o) ? [$t('od.report.weitVomObjekt')] : []),
];
