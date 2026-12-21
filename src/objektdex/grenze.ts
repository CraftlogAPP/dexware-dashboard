// ObjektDex — Gratis-Grenze wie die App (ObjektDex/mobile/src/lib/entitlement.ts: FREE_LIMITS, propertyGate, routeGate).
// Formular, Übernahme und Import halten sie selbst ein; seit NACHTRAG-GRATIS-GRENZE-2026-11-25 lehnt auch der Server ab
// (hint gratis_grenze_property / _route / _share_link). Unklare Pro-Auskunft ohne letzten sicheren Stand sperrt seit
// 25.11.2026 auch beim einzelnen Objekt — mit „gleich nochmal“ (vorher: erlaubt). Nur Imports ohne weitere Abhängigkeiten
// (Node-testbar).

import { PRO_UNKLAR } from '../lib/proStand.ts';
import { $t, $modulText } from '../i18n/index.ts';
import '../i18n/de/od.ts';

/** Wie FREE_LIMITS in der App: 2 AKTIVE Objekte, keine Runden (Runden sind Pro) */
export const GRATIS_OBJEKTE = 2;
export const GRATIS_STRECKEN = 0;

// ObjektDex gehört nicht zum Suite-Abo (Alex, 26.11.2026) — deshalb kein Suite-Hinweis.
const $PRO_WEG = () => $t('od.grenze.proSchliesstDuIn');
let PRO_WEG = $PRO_WEG();
$modulText(() => (PRO_WEG = $PRO_WEG()));
/** Verwalter legen seit 12.12.2026 Objekte an (NACHTRAG-VERWALTER-OBJEKTE), buchen aber kein Pro — statt des Kaufwegs. */
const $PRO_WEG_VERWALTER = () => $t('od.grenze.proBuchtDerInhaber');
export let PRO_WEG_VERWALTER = $PRO_WEG_VERWALTER();
$modulText(() => (PRO_WEG_VERWALTER = $PRO_WEG_VERWALTER()));
/** Kaufweg-Satz je Rolle: der Inhaber bekommt den Weg zum Abo, Verwalter den Hinweis auf den Inhaber. */
export const proWeg = (inhaber = true): string => (inhaber ? PRO_WEG : PRO_WEG_VERWALTER);

/**
 * Massen-Anlage (Übernahme, Import): wie viele dürfen neu dazu? null = unbegrenzt (Pro).
 * Unklare Pro-Auskunft (null) zählt wie Gratis — bei vielen Objekten auf einmal lieber später noch einmal.
 */
export function gratisRahmen(pro: boolean | null, aktiveObjekte: number): { objekte: number | null; strecken: number | null } {
  if (pro === true) return { objekte: null, strecken: null };
  return { objekte: Math.max(0, GRATIS_OBJEKTE - aktiveObjekte), strecken: GRATIS_STRECKEN };
}

/**
 * Einzelnes Objekt von Hand anlegen oder wieder aktivieren (Formular, „Wieder aktivieren“): wie propertyGate der App —
 * gratis höchstens 2 aktive. Unter der Grenze immer frei; darüber nur mit Pro. Ist Pro nicht feststellbar (auch kein
 * letzter sicherer Stand), kommt „gleich nochmal“ statt still zu erlauben. null = erlaubt, sonst der Satz für die Meldung.
 * inhaber = false (Verwalter): „Pro bucht der Inhaber des Betriebs.“ statt des Kaufwegs.
 */
export function objektGrenzeText(pro: boolean | null, aktiveObjekte: number, inhaber = true): string | null {
  if (pro === true || aktiveObjekte < GRATIS_OBJEKTE) return null;
  if (pro === null) return PRO_UNKLAR;
  return $t('od.grenze.ohneObjektdexProSind', { GRATIS_OBJEKTE, aktiveObjekte, proWeg: proWeg(inhaber) });
}

/** Auftraggeber-Link (Pro wie in der App, ShareLinksScreen): null = erlaubt, sonst der Satz für die Meldung. */
export function linkGrenzeText(pro: boolean | null): string | null {
  if (pro === true) return null;
  if (pro === null) return PRO_UNKLAR;
  return $t('od.grenze.auftraggeberLinksGehoerenZu', { PRO_WEG });
}

/** Team-Code (Pro wie in der App, TeamScreen): Hinweis, wenn der Betrieb sicher kein Pro hat. */
const $TEAM_PRO_TEXT = () => $t('od.grenze.mitarbeiterEinladenGehoertZu', { PRO_WEG });
export let TEAM_PRO_TEXT = $TEAM_PRO_TEXT();
$modulText(() => (TEAM_PRO_TEXT = $TEAM_PRO_TEXT()));

/** Ablehnung durch den Server (Auslöser) beim Objekt-Speichern → derselbe Satz wie an der Oberfläche (je Rolle). */
export const objektGrenzeServer = (inhaber = true): string =>
  $t('od.grenze.ohneObjektdexProSind2', { GRATIS_OBJEKTE, proWeg: proWeg(inhaber) });
export const OBJEKT_GRENZE_SERVER = objektGrenzeServer(true);
