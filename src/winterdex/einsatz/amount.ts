// Maßnahme/Streumittel — gleiche Auswahl und gleiche Speicherform wie die App
// (mobile/src/components/EinsatzFields.tsx): grit_amount bleibt Text, z. B. "12,5 kg".

import type { OperationAction } from '../types';
import type { FormValues, GritUnit } from './store';
import { STREUMITTEL } from '../streumittel';
import { usMasse } from '../../lib/masse.ts';
import { streuMengeSpeichern, usBetragSaeubern, usEinheitText } from '../streuUS';
import { $t } from '../../i18n/index.ts';
import '../../i18n/de/wd-einsatz.ts';

export const ACTIONS: OperationAction[] = ['cleared', 'gritted', 'cleared_gritted', 'checked_no_action'];
/** Alle Streumittel (Schlüssel wie in der App). Beim Erfassen nur die aktiven: streumittel.ts streumittelZurAuswahl. */
export const GRIT_MATERIALS = STREUMITTEL;
export const GRIT_UNITS: GritUnit[] = ['kg', 'g/m²', 'l'];
/** Beschriftung der Einheit; in den USA lb, lb/1000 ft², gal (gespeichert bleibt kg, g/m², l — streuUS.ts) */
export const UNIT_LABEL: Record<GritUnit, string> = {
  get kg() {
    return usEinheitText('kg') ?? 'kg';
  },
  get 'g/m²'() {
    return usEinheitText('g/m²') ?? 'g/m²';
  },
  get l() {
    return usEinheitText('l') ?? $t('wd.einsatz.amount.liter');
  },
};
export const defaultUnitFor = (material: string): GritUnit => (material === 'Sole' ? 'l' : 'kg');
export const needsGrit = (a: OperationAction) => a === 'gritted' || a === 'cleared_gritted';

/**
 * Nur Ziffern + ein Dezimalkomma. Ein Punkt bleibt beim Tippen kurz stehen, solange offen ist, was er meint:
 * „1.500“ (genau drei Ziffern danach, kein Komma) ist ein Tausenderpunkt → 1500. „12.5“ wird beim
 * Verlassen des Felds bzw. beim Speichern zu „12,5“ (finishAmount).
 */
export function cleanAmount(input: string): string {
  if (usMasse()) return usBetragSaeubern(input); // USA: Dezimalpunkt, höchstens 2 Stellen (lb/gal, streuUS.ts)
  const raw = input.replace(/[^0-9.,]/g, '');
  if (/^[1-9]\d{0,2}\.\d{3}$/.test(raw)) return raw.replace('.', '');
  if (/^[1-9]\d{0,2}\.\d{0,2}$/.test(raw)) return raw; // noch offen: Dezimal- oder Tausenderpunkt
  const s = raw.replace(/\./g, ',');
  const i = s.indexOf(',');
  return i === -1 ? s : s.slice(0, i + 1) + s.slice(i + 1).replace(/,/g, '');
}
/** Fertige Eingabe: stehengebliebener Punkt = Dezimalkomma, kein Komma am Ende. */
export function finishAmount(a: string): string {
  if (usMasse()) return a.replace(/\.$/, ''); // USA: Dezimalpunkt bleibt
  return a.replace(/\./g, ',').replace(/,$/, '');
}

/** Neues Formular. `gritMaterial`: Vorauswahl (startStreumittel — Splitt, außer der Betrieb hat Splitt ausgeblendet). */
export const initialForm = (performerName = '', gritMaterial = 'Splitt'): FormValues => ({
  action: 'cleared_gritted',
  gritMaterial,
  gritAmount: '',
  gritUnit: defaultUnitFor(gritMaterial),
  unitTouched: false,
  performerName,
  notes: '',
});

/** Werte so aufbereiten, wie sie gespeichert werden (identisch zur App). */
export function formToRecord(v: FormValues) {
  const grit = needsGrit(v.action);
  const amount = finishAmount(v.gritAmount);
  return {
    action: v.action,
    grit_material: grit ? v.gritMaterial : null,
    // USA: Eingabe in lb/gal/lb/1000 ft² → metrisch gespeichert („10“ lb → „4,536 kg“); sonst genau wie bisher
    grit_amount: grit && amount ? streuMengeSpeichern(amount, v.gritUnit) : null,
    notes: v.notes.trim() || null,
    performer_name: v.performerName.trim() || null,
    // Zustand vor Ort: nur gesendet, wenn gewählt (Datenbank ohne die Spalte → backend.ts lässt ihn weg)
    ...(v.zustand ? { zustand: v.zustand } : {}),
  };
}

/** True, wenn der ISO-Zeitstempel auf den heutigen Kalendertag fällt (lokale Zeit). */
export function isToday(iso: string): boolean {
  const d = new Date(iso);
  const now = new Date();
  return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
}
