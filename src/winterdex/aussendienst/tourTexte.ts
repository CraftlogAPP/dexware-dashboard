// Texte der Tour-Kopien (tour/strassenTour.ts, tour/geo.ts, tour/tourGratis.ts) in der Sprache, die gerade gilt
// (Mehrsprachigkeit 17.12.2026) — Gegenstück zur App (mobile/src/i18n/kopien/strassenTour.ts, geo.ts, tourGratis.ts).
// Die Kopien bleiben Zeichen für Zeichen wie in der App (tests/browser-touren.test.mjs [1]); hier werden ihre Text-Tabellen
// aus dem Wörterbuch des Dashboards gesetzt: beim Laden und bei jedem Sprachwechsel (modulText — auch in deutsch(…) und im
// Bericht über imBericht). Deutsch: die Standardtexte der Kopien, Zeichen für Zeichen wie bisher.
// Abweichung zur App (Grundsatz „gespeicherte Werte immer Deutsch“, Prüfbericht A3/A6/A8): der Ersatzname einer Tour
// („Neue Straßen-Tour“), der einer zusätzlichen Straße („Zusätzliche Straße 2“), der Zusatz „(neu 13.12.)“ am Tour-Namen
// und die Tour-Notiz (route_run.notes, einsatz/backend.ts in deutsch(…)) bleiben deutsch — sie werden gespeichert. Erkannt
// werden Platzhalter-Namen und der Zusatz „(neu …)“ aber in allen Sprachen der App (tour/tourVorlagen.ts), wie in der App.
import { $t, gebiet, modulText, sprache } from '../../i18n/index.ts';
import { usDistanz, usMasse, usMeter } from '../../lib/masse.ts';
import '../../i18n/de/wd-aussendienst.ts';
import { setzeGeoTexte } from './tour/geo';
import { setzeStrassenTourTexte, STRASSEN_TOUR_TEXTE } from './tour/strassenTour';
import { setzeTourGratisTexte, TOUR_GRATIS_TEXTE } from './tour/tourGratis';
import { TOUR_VORLAGEN } from './tour/tourVorlagen';

/** Standard der Kopien (Deutsch), beim Laden gemerkt — vor jedem Setzen */
const DEUTSCH = { ...STRASSEN_TOUR_TEXTE, status: { ...STRASSEN_TOUR_TEXTE.status } };
const GRATIS_DEUTSCH = { ...TOUR_GRATIS_TEXTE };

const maske = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Muster eines Platzhalter-Namens aus seiner Vorlage — wie die App (kopien/strassenTour.ts platzhalterMuster) */
export function platzhalterMuster(vorlage: string): RegExp {
  const [vor, nach = ''] = vorlage.split('{{n}}');
  const ohneZahl = `${vor}${nach}`.replace(/^[\s.,]+|[\s.,]+$/g, '').replace(/\s+/g, ' ');
  return new RegExp(`^(?:${maske(vor)}\\d+${maske(nach)}|${maske(ohneZahl)})$`, 'iu');
}

/** Platzhalter-Namen und früherer Zusatz „(neu …)“ aller Sprachen der App — wie die App (kopien/strassenTour.ts tourMuster) */
let alleMuster: { platzhalter: readonly RegExp[]; neu: RegExp } | null = null;
export function tourMuster(): { platzhalter: readonly RegExp[]; neu: RegExp } {
  if (alleMuster) return alleMuster;
  const vorlagen = Object.values(TOUR_VORLAGEN);
  const vorTag = [...new Set(vorlagen.map((v) => v[2].split('{{tag}}')[0].trim()).filter(Boolean))];
  alleMuster = {
    platzhalter: vorlagen.flatMap((v) => [v[0], v[1]]).filter((v) => v.includes('{{n}}')).map(platzhalterMuster),
    neu: new RegExp(`\\s*\\((?:${vorTag.map(maske).join('|')})(?=[\\s,)])[^)]*\\)\\s*$`, 'u'),
  };
  return alleMuster;
}

const uhr = (iso: string) => new Date(iso).toLocaleTimeString(gebiet('de-DE'), { hour: '2-digit', minute: '2-digit' });
const zahl = (n: number, stellen?: number) =>
  n.toLocaleString(gebiet('de-DE'), stellen === undefined ? undefined : { minimumFractionDigits: stellen, maximumFractionDigits: stellen });
// „1 Straße“ / „7 Straßen“ mit den Mehrzahl-Formen der Sprache (pl „2 ulice“ · „5 ulic“, hu/fi Zahl + Einzahl wie die App)
const strassenWort = (n: number) =>
  n === 1 ? $t('wd.aussendienst.tour.strassenTour.t1Strasse') : $t('wd.aussendienst.tour.strassenTour.strassen', { length: n, '#': n });

/** Text-Tabellen der Kopien in der Sprache, die gerade gilt (Deutsch: Standard der Kopien, unverändert) */
export function tourTexteSetzen(): void {
  if (sprache() === 'de') {
    setzeStrassenTourTexte({ ...DEUTSCH, status: { ...DEUTSCH.status } });
    setzeGeoTexte({});
    setzeTourGratisTexte({ ...GRATIS_DEUTSCH });
    return;
  }
  setzeStrassenTourTexte({
    ...DEUTSCH,
    nameBeispiel: $t('wd.aussendienst.tour.strassenTour.zBOberesGemeindeviertel'),
    nameDoppelt: (name) => $t('wd.aussendienst.tour.strassenTour.esGibtSchonEine', { trim: name }),
    platzhalter: [...DEUTSCH.platzhalter, ...tourMuster().platzhalter],
    strasse: (n) => $t('wd.aussendienst.tour.strassenTour.strasse2', { nr: n }),
    offeneZusatz: (name, seit) => $t('wd.aussendienst.tour.strassenTour.dieZusaetzlicheStrasseSeit', { w: name ? ` „${name}“` : '', uhrzeit: seit }),
    abweichungZusatz: (n, liste) =>
      `${n === 1 ? $t('wd.aussendienst.tour.strassenTour.t1ZusaetzlicheStrasse') : $t('wd.aussendienst.tour.strassenTour.zusaetzlicheStrassen', { length: n, '#': n })}${liste}`,
    abweichungFehlend: (n, liste) =>
      $t('wd.aussendienst.tour.strassenTour.nichtGefahren', {
        w: n === 1 ? $t('wd.aussendienst.tour.strassenTour.t1Strasse') : $t('wd.aussendienst.tour.strassenTour.strassen', { length: n, '#': n }),
        liste,
      }),
    neuMuster: tourMuster().neu,
    status: {
      gefahren: $t('wd.aussendienst.tour.strassenTour.gefahren'),
      teilweise: $t('wd.aussendienst.tour.strassenTour.teilweiseGefahren'),
      offen: $t('wd.aussendienst.tour.strassenTour.nichtGefahren2'),
      ausgelassen: $t('wd.aussendienst.tour.strassenTour.nichtGeraeumtAngabeFahrer'),
    },
    strassen: strassenWort,
    vonStrassen: (g, strassen) => $t('wd.aussendienst.tour.strassenTour.von3', { g, strassenWort: strassen, w: '' }),
    prozent: (pct) => $t('wd.aussendienst.tour.strassenTour.prozent', { pct: zahl(pct) }),
    uhr,
    du: $t('wd.aussendienst.tour.strassenTour.du'),
    jemand: $t('wd.aussendienst.tour.strassenTour.jemandAusDemTeam'),
    laufUnterbrochen: (wer, zuletzt, strassen) => $t('wd.aussendienst.tour.strassenTour.unterbrochenZuletztUhr', { wer, uhr: zuletzt, strassen }),
    laufFertig: (wer, von, bis, strassen) => $t('wd.aussendienst.tour.strassenTour.fertigUhr', { wer, uhr: von, uhr2: bis, strassen }),
    laufAbgebrochen: (wer, von) => $t('wd.aussendienst.tour.strassenTour.abgebrochenUhr', { wer, uhr: von }),
    laufBeendetOffen: (wer, von, bis, strassen) => $t('wd.aussendienst.tour.strassenTour.beendetNichtGespeichertUhr', { wer, uhr: von, uhr2: bis, strassen }),
    laufFrei: (wer, seit, strassen) => $t('wd.aussendienst.tour.strassenTour.seitUhr', { w: $t('wd.aussendienst.tour.strassenTour.freieFahrtLaeuft'), wer, uhr: seit, strassen }),
    laufTour: (wer, seit, strassen) => $t('wd.aussendienst.tour.strassenTour.seitUhr', { w: $t('wd.aussendienst.tour.strassenTour.laeuftGerade'), wer, uhr: seit, strassen }),
    doppelstart: (wer, seit, strassen) => $t('wd.aussendienst.tour.strassenTour.faehrtDieseStrassenTour', { w: wer, uhr: seit, w2: strassen }),
    zeitspanne: (von, bis) => $t('wd.aussendienst.tour.strassenTour.uhr', { uhr: von, uhr2: bis }),
    // km und m, Zahl im Gebietsschema der Sprache; amerikanisches Englisch in Meilen und Fuß wie die App (src/lib/masse.ts)
    meter: (m) => (usMasse() ? usMeter(m) : m >= 1000 ? `${zahl(Math.round(m / 100) / 10)} km` : `${Math.round(m)} m`),
    anfahrt: $t('wd.aussendienst.tour.strassenTour.anfahrt'),
    zusatzZeile: (meter) => $t('wd.aussendienst.tour.strassenTour.zusaetzlichVomFahrerMarkiert', { meterText: meter }),
    anfahrtZeile: (meter) => $t('wd.aussendienst.tour.strassenTour.zaehltNicht', { meterText: meter }),
  });
  setzeGeoTexte({
    distanz: (m) => (usMasse() ? usDistanz(m) : m < 1000 ? `${zahl(Math.round(m / 10) * 10)} m` : `${zahl(m / 1000, m < 10000 ? 1 : 0)} km`),
    sek: (s) => $t('wd.aussendienst.tour.geo.sek', { s }),
    min: (min) => $t('wd.aussendienst.tour.geo.min', { min }),
    stdMin: (std, min) => $t('wd.aussendienst.tour.geo.stdMin', { floor: std, w: min }),
  });
  setzeTourGratisTexte({
    grenze: (max) => $t('wd.aussendienst.tour.tourGratis.gratisBisZuStrassen', { max }),
  });
}
tourTexteSetzen();
modulText(tourTexteSetzen);
