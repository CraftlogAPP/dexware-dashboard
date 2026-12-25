import type { SupabaseClient } from '@supabase/supabase-js';
import {
  FormDialog,
  localFromIso,
  s,
  type FieldDef,
  type FormValues,
} from '../components/form';
import { einmalAnlegen, type Versuch } from '../lib/einmal';
import { fmtDate, fmtTime } from '../lib/format';
import { insertTrip, updateTripFull } from './api';
import { useAppAuth } from '../auth/AppAuthContext';
import { standHinweis, standVorSpeichern, useStand, type StandOrt } from '../lib/zuletztGeaendert';
import { istGratisGrenze } from '../lib/proStand';
import { einheit, streckeFeld } from './land';
import { endeVorStart, kmAusFeld, textAusFeld, zeitAusFeld } from './fahrtEingabe';
import { TRIP_GATE_TEXT, monatVon, tourdexProStand, tripGate } from './pro';
import { CATEGORY_LABELS, type TripCategory, type Vehicle } from './types';
import { $t } from '../i18n/index.ts';
import '../i18n/de/td.ts';

/**
 * Gemeinsame Vorbelegung für den Fahrt-Dialog — deckt Nachtragen (existing =
 * null) und Voll-Bearbeiten (existing gesetzt) ab. Bewusst schmal gehalten,
 * damit sowohl die Fahrten-Liste (TripSummary) als auch das Detail (TripData)
 * ohne Umweg mappen können.
 */
export interface TripFormInitial {
  id: string;
  vehicleId: string;
  startAddress: string;
  endAddress: string;
  /** ISO-Timestamp */
  startTime: string;
  /** ISO-Timestamp */
  endTime: string;
  distanceKm: number | null;
  category: TripCategory;
  purpose: string;
  confirmed: boolean;
}

/**
 * Fahrt nachtragen oder bearbeiten. Wird aus Trips.tsx (Liste) und
 * TripDetail.tsx wiederverwendet. Schreibt über insertTrip/updateTripFull —
 * bei der Bearbeitung bleiben GPS-Koordinaten und der path erhalten.
 */
export function TripDialog({
  client,
  userId,
  vehicles,
  existing,
  onClose,
  onSaved,
}: {
  client: SupabaseClient;
  userId: string;
  vehicles: Vehicle[];
  existing: TripFormInitial | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { app, session } = useAppAuth();
  // Stand beim Öffnen: frisch geändert → Hinweis; beim Speichern inzwischen geändert → Rückfrage (die App gewinnt sonst)
  const ort: StandOrt | null = existing ? { tabelle: 'sync_items', filter: { collection: 'trips', item_id: existing.id } } : null;
  const stand = useStand(client, ort);
  const categoryOptions = (Object.keys(CATEGORY_LABELS) as TripCategory[]).map((c) => ({
    value: c,
    label: CATEGORY_LABELS[c],
  }));
  const vehicleOptions = vehicles.map((v) => ({ value: v.id, label: v.name }));

  const fields: FieldDef[] = [
    { key: 'vehicleId', label: $t('td.dialogs.fahrzeug'), kind: 'select', required: true, options: vehicleOptions },
    { key: 'startAddress', label: $t('td.dialogs.startAdresse'), required: true },
    { key: 'endAddress', label: $t('td.dialogs.zielAdresse'), required: true },
    { key: 'startTime', label: $t('td.dialogs.start'), kind: 'datetime', required: true },
    { key: 'endTime', label: $t('td.dialogs.ende'), kind: 'datetime', required: true },
    { key: 'distanceKm', label: $t('td.dialogs.streckeKm', { einheit: einheit() }), kind: 'number', required: true },
    { key: 'category', label: $t('td.dialogs.kategorie'), kind: 'select', required: true, options: categoryOptions },
    { key: 'purpose', label: $t('td.dialogs.zweck'), placeholder: $t('td.dialogs.zBKundenterminFa') },
  ];
  // Nur beim Bearbeiten einer UNBESTÄTIGTEN Fahrt — nachgetragene Fahrten sind (wie in der App) sofort bestätigt,
  // und eine Bestätigung ist endgültig (GoBD): kein Häkchen zum Zurücknehmen (api.ts hält sie zusätzlich fest).
  if (existing && !existing.confirmed) {
    fields.push({
      key: 'confirmed',
      label: $t('td.dialogs.bestaetigtFuersFahrtenbuchFreige'),
      kind: 'checkbox',
      hint: $t('td.dialogs.einmalBestaetigtBleibtDie'),
    });
  }

  async function onSave(v: FormValues, versuch: Versuch) {
    const vehicleId = s(v.vehicleId);
    if (!vehicleId) throw new Error($t('td.dialogs.bitteEinFahrzeugWaehlen'));
    const startTime = zeitAusFeld(v.startTime, existing?.startTime);
    const endTime = zeitAusFeld(v.endTime, existing?.endTime);
    if (!startTime || !endTime) throw new Error($t('td.dialogs.bitteStartUndEndzeit'));
    if (endeVorStart(startTime, endTime, existing)) {
      throw new Error($t('td.dialogs.dasEndeMussNach'));
    }
    const distanceKm = kmAusFeld(v.distanceKm, existing?.distanceKm);
    if (distanceKm == null) {
      throw new Error($t('td.dialogs.bitteEineGueltigeStrecke', { einheit: einheit() }));
    }
    const input = {
      vehicleId,
      startTime,
      endTime,
      startAddress: textAusFeld(v.startAddress, existing?.startAddress),
      endAddress: textAusFeld(v.endAddress, existing?.endAddress),
      distanceKm,
      category: s(v.category) as TripCategory,
      purpose: textAusFeld(v.purpose, existing?.purpose) || undefined,
    };
    // Gratis-Grenze wie in der App: 10 Fahrten je Monat (stornierte zählen nicht) — vorher im Dashboard gar nicht geprüft.
    // Gezählt wird der Monat der Fahrt (wie beim Speichern einer Aufzeichnung in der App); beim Bearbeiten nur, wenn die
    // Fahrt in einen anderen Monat wandert. Pro unklar → letzter sicherer Stand, sonst „gleich nochmal“.
    const zaehlt = !existing || monatVon(existing.startTime).key !== monatVon(startTime).key;
    // Neu: Die eigene Fahrt aus einem ersten Versuch zählt nicht mit (die Antwort des Servers ging verloren)
    if (zaehlt && !(await tripGate(client, () => tourdexProStand(app, session), startTime, existing?.id ?? versuch.id)).allowed) {
      throw new Error(TRIP_GATE_TEXT);
    }
    await standVorSpeichern(client, ort, stand, $t('td.dialogs.dieseFahrt'));
    try {
      if (existing) {
        await updateTripFull(client, existing.id, { ...input, confirmed: existing.confirmed || v.confirmed === true });
      } else {
        // Kam der erste Versuch doch an und wurde danach geändert: wie Bearbeiten, die Änderung steht dann im Verlauf der Fahrt
        await einmalAnlegen(
          client,
          { tabelle: 'sync_items', spalte: 'item_id', dazu: { collection: 'trips' } },
          versuch,
          input,
          (id) => insertTrip(client, userId, input, id),
          (id) => updateTripFull(client, id, { ...input, confirmed: true }),
        );
      }
    } catch (e) {
      if (istGratisGrenze(e)) throw new Error(TRIP_GATE_TEXT);
      throw e;
    }
    onSaved();
  }

  const title = existing
    ? $t('td.dialogs.fahrtBearbeiten', { fmtDate: fmtDate(existing.startTime), fmtTime: fmtTime(existing.startTime) })
    : $t('td.dialogs.fahrtNachtragen');

  return (
    <FormDialog
      title={title}
      onClose={onClose}
      onSave={onSave}
      fields={fields}
      hinweis={standHinweis(stand, $t('td.dialogs.dieseFahrt2'), $t('td.dialogs.dieGanzeFahrt'), true)}
      initial={{
        vehicleId: existing?.vehicleId ?? '',
        startAddress: existing?.startAddress ?? '',
        endAddress: existing?.endAddress ?? '',
        startTime: localFromIso(existing?.startTime),
        endTime: localFromIso(existing?.endTime),
        distanceKm: streckeFeld(existing?.distanceKm, 1),
        category: existing?.category ?? 'business',
        purpose: existing?.purpose ?? '',
        confirmed: existing?.confirmed === true,
      }}
    />
  );
}
