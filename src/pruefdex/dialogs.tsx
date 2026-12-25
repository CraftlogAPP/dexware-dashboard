import type { SupabaseClient } from '@supabase/supabase-js';
import { useAppAuth } from '../auth/AppAuthContext';
import { getPrefs, setPrefs } from '../pruefen/data';
import {
  FormDialog,
  num,
  orNull,
  s,
  type FieldDef,
  type FormValues,
} from '../components/form';
import { einmalAnlegen, type Versuch } from '../lib/einmal';
import { fmtDate, toInputDate } from '../lib/format';
import { addInspection, findDeviceByQR, saveDevice } from './api';
import { geraeteId, idVergebenText, inspectorWithQualification, splitInspector } from './pruefer';
import { anyMeasurementFail, anyMeasurementSelbst, anyVisualFail, nextDueDate, protectionClassOf, todayISO } from './vorOrt/dguv';
import { nurGeaendert } from '../lib/nurGeaendert';
import { dguvGilt } from './berichtLand';
import { GATE_TEXT, deviceGate, inspectionGate } from './gate';
import { istGratisGrenze } from '../lib/proStand';

/** Lehnt der Server wegen der Gratis-Grenze ab (NACHTRAG-PAYWALL-2026-11-25, z. B. zweiter Tab): derselbe Hinweis. */
async function mitGrenzText<T>(arbeit: Promise<T>, text: string): Promise<T> {
  try {
    return await arbeit;
  } catch (e) {
    if (istGratisGrenze(e)) throw new Error(text);
    throw e;
  }
}
import {
  MEASUREMENTS,
  VISUAL_CHECKS,
  FUNKTIONSPRUEFUNG,
  type Customer,
  type Device,
  type Inspection,
  type InspectionResult,
  type ProtectionClass,
} from './types';

/**
 * Geräte-Anlegen/-Bearbeiten-Dialog — aus Devices.tsx extrahiert, damit die
 * Geräte-Detailseite denselben Dialog nutzen kann.
 */
export function DeviceDialog({
  client,
  orgId,
  land,
  customers,
  device,
  onClose,
  onSaved,
}: {
  client: SupabaseClient;
  orgId: string;
  /** Land des Betriebs, leer = Deutschland */
  land: string | null | undefined;
  customers: Customer[];
  device: Device | 'new';
  onClose: () => void;
  onSaved: () => void;
}) {
  async function onSave(v: FormValues, versuch: Versuch) {
    // feste id je Dialog wie die App (d.id): die automatische Geräte-ID „PD-…“ hängt daran
    const geraetId = device === 'new' ? versuch.id : device.id;
    // Geräte-ID wie die App: leer = automatisch „PD-…“, und eindeutig — sonst findet der Scanner das falsche Gerät
    const qr = geraeteId(v.qr_code, geraetId);
    const clash = await findDeviceByQR(client, qr);
    if (clash && clash.id !== geraetId) throw new Error(idVergebenText(qr, clash.name));
    const input = {
        customer_id: orNull(v.customer_id),
        qr_code: qr,
        name: s(v.name),
        device_type: orNull(v.device_type),
        manufacturer: orNull(v.manufacturer),
        serial_number: orNull(v.serial_number),
        protection_class:
          (orNull(v.protection_class) as ProtectionClass | null) ?? null,
        location_note: orNull(v.location_note),
        interval_months: num(v.interval_months) ?? 6,
        next_due_date: orNull(v.next_due_date),
      };
    // Bearbeiten schickt nur Geändertes: die Frist schreibt sonst ein offenes Formular über die Frist einer
    // inzwischen in der App erfassten Prüfung (Server-Trigger setzt sie bei jeder Prüfung neu).
    const anlegen = async (id: string) => {
      // Gratis-Grenze wie in der App: ohne Pro 3 Geräte im Bestand (Pro unklar → letzter sicherer Stand, sonst „gleich nochmal“)
      if (!(await deviceGate(client)).allowed) throw new Error(GATE_TEXT.devices);
      await saveDevice(client, orgId, input, undefined, id);
    };
    await mitGrenzText<unknown>(
      device === 'new'
        ? einmalAnlegen(client, 'device', versuch, input, anlegen, (id) => saveDevice(client, orgId, input, { id }))
        : saveDevice(client, orgId, nurGeaendert(device as unknown as Record<string, unknown>, input), device),
      GATE_TEXT.devices,
    );
    onSaved();
  }

  return (
    <FormDialog
      title={device === 'new' ? 'Gerät anlegen' : `${device.name} bearbeiten`}
      onClose={onClose}
      onSave={onSave}
      fields={[
        { key: 'name', label: 'Gerät', required: true, placeholder: 'z. B. Bohrmaschine' },
        { key: 'device_type', label: 'Gerätetyp', placeholder: 'z. B. Handwerkzeug' },
        { key: 'qr_code', label: 'Geräte-ID / QR-Code', placeholder: 'leer = automatisch', hint: 'Im Betrieb eindeutig — der Scanner in der App findet das Gerät darüber.' },
        { key: 'manufacturer', label: 'Hersteller' },
        { key: 'serial_number', label: 'Seriennummer' },
        {
          key: 'protection_class',
          label: 'Schutzklasse',
          kind: 'select',
          options: [
            { value: 'I', label: 'SK I (Schutzleiter)' },
            { value: 'II', label: 'SK II (Schutzisolierung)' },
            { value: 'III', label: 'SK III (Schutzkleinspannung)' },
          ],
        },
        {
          key: 'customer_id',
          label: 'Kunde/Standort',
          kind: 'select',
          options: customers.map((c) => ({ value: c.id, label: c.name })),
        },
        { key: 'location_note', label: 'Standort-Notiz', placeholder: 'z. B. Werkstatt Regal 3' },
        {
          key: 'interval_months',
          label: 'Prüfintervall (Monate)',
          kind: 'number',
          required: true,
          hint: dguvGilt(land)
            ? 'Richtwert DGUV Vorschrift 3: 6 Monate, Baustelle 3. 12 bzw. 24 Monate (Büro) nur als Höchstwert bei Fehlerquote unter 2 % — die Frist legt der Arbeitgeber fest.'
            : 'Die Frist legt der Arbeitgeber fest. Je rauer der Einsatz, desto kürzer.',
        },
        {
          key: 'next_due_date',
          label: 'Nächste Prüfung',
          kind: 'date',
          hint: 'Wird bei jeder erfassten Prüfung automatisch fortgeschrieben',
        },
      ]}
      initial={
        device === 'new'
          ? { interval_months: '6' }
          : {
              name: device.name,
              device_type: device.device_type ?? '',
              qr_code: device.qr_code ?? '',
              manufacturer: device.manufacturer ?? '',
              serial_number: device.serial_number ?? '',
              protection_class: device.protection_class ?? '',
              customer_id: device.customer_id ?? '',
              location_note: device.location_note ?? '',
              interval_months: String(device.interval_months),
              next_due_date: device.next_due_date ?? '',
            }
      }
    />
  );
}

/**
 * Prüfung erfassen/bearbeiten — aus Inspections.tsx extrahiert. `fixedDeviceId`
 * bindet den Dialog an ein Gerät (Geräte-Detailseite); beim Bearbeiten ist das
 * Gerät ohnehin fest (die App ändert die Gerätezuordnung einer Prüfung nie).
 */
export function InspectionDialog({
  client,
  orgId,
  land,
  devices,
  fixedDeviceId,
  inspection,
  onClose,
  onSaved,
}: {
  client: SupabaseClient;
  orgId: string;
  /** Land des Betriebs, leer = Deutschland */
  land: string | null | undefined;
  devices: Device[];
  fixedDeviceId?: string;
  inspection?: Inspection;
  onClose: () => void;
  /** warning ist die Teilerfolg-Meldung aus add/updateInspection (oder null). */
  onSaved: (warning: string | null) => void;
}) {
  const lockedDeviceId = inspection?.device_id ?? fixedDeviceId;
  // Prüfer + Qualifikation wie die App: zuletzt verwendete Angaben dieses Nutzers (in diesem Browser, dieselben wie im
  // Modus „Vor Ort“) vorschlagen; im Protokoll steht „Name (Qualifikation)“
  const { session } = useAppAuth();
  const userId = session?.user.id ?? '';

  async function onSave(v: FormValues, versuch: Versuch) {
    const deviceIdSel = lockedDeviceId ?? s(v.device_id);
    const inspectedAt = s(v.inspected_at);
    const device = devices.find((d) => d.id === deviceIdSel);
    const measurements: Record<string, string> = {};
    for (const m of MEASUREMENTS) {
      const val = s(v[`m_${m.key}`]);
      if (val) measurements[m.key] = val;
    }
    // Vorhandene Schlüssel behalten (z. B. künftige Punkte der App), dann die Felder dieses Dialogs darüber
    const checks: Record<string, boolean> = { ...(inspection?.visual_checks ?? {}) };
    for (const c of VISUAL_CHECKS) checks[c.key] = v[`vc_${c.key}`] === true;
    // Funktionsprüfung (A6): „nicht erfasst“ = Schlüssel weglassen (ältere Prüfungen)
    const fp = s(v.funktionspruefung);
    if (fp === 'ok') checks[FUNKTIONSPRUEFUNG.key] = true;
    else if (fp === 'nok') checks[FUNKTIONSPRUEFUNG.key] = false;
    else delete checks[FUNKTIONSPRUEFUNG.key];
    if (inspectedAt > todayISO()) throw new Error('Das Prüfdatum darf nicht in der Zukunft liegen.');
    // Ergebnis folgt den Eingaben wie in der App (followResult): Sichtprüfung n. i. O. oder Messwert über Grenzwert
    // → „nicht bestanden“. Nicht bestanden = sofort wieder fällig (Nachprüfung nach Instandsetzung, App nextDueDate).
    const sk = protectionClassOf(device?.protection_class);
    const auffaellig = anyVisualFail(checks) || anyMeasurementFail(measurements, sk);
    let result = s(v.result) as InspectionResult;
    if (auffaellig && result === 'passed') {
      if (
        !window.confirm(
          'Mindestens ein Prüfpunkt ist nicht in Ordnung oder ein Messwert liegt über dem Grenzwert. Wie in der App wird die Prüfung als „Nicht bestanden“ gespeichert — das Gerät ist dann sofort wieder fällig. Speichern?',
        )
      )
        return;
      result = 'failed';
    } else if (result === 'passed' && anyMeasurementSelbst(measurements, sk)) {
      // „Bestanden“ ist hier vorbelegt: bei Heizelementen nie still übernehmen (App: Ergebnis bleibt offen)
      if (!window.confirm('Der Isolationswiderstand liegt zwischen 0,3 und 1,0 MΩ. Das ist bei Schutzklasse I nur bei Geräten mit Heizelementen zulässig. Trotzdem als „Bestanden“ speichern?')) return;
    }
    const due =
      result === 'failed'
        ? inspectedAt
        : orNull(v.next_due_date) ?? (device ? nextDueDate('passed', inspectedAt, device.interval_months) : null);
    const payload = {
      device_id: deviceIdSel,
      inspected_at: inspectedAt,
      inspector_name: orNull(inspectorWithQualification(s(v.inspector_name), s(v.qualification))),
      visual_checks: checks,
      measurements,
      result,
      next_due_date: due,
      notes: orNull(v.notes),
    };
    // Gratis-Grenze wie in der App: ohne Pro 5 Prüfungen (Pro unklar → letzter sicherer Stand, sonst „gleich nochmal“)
    const grenze = async () => {
      if (!(await inspectionGate(client)).allowed) throw new Error(GATE_TEXT.inspections);
    };
    // Prüfungen sind unveränderlich — der Dialog legt nur neue an (Korrektur per Storno).
    const warning = await mitGrenzText(addInspection(client, orgId, payload, versuch, grenze), GATE_TEXT.inspections);
    if (userId) setPrefs('pruefdex', userId, { name: s(v.inspector_name).trim(), qualification: s(v.qualification).trim() });
    onSaved(warning);
  }

  const fields: FieldDef[] = [
    ...(lockedDeviceId
      ? []
      : [
          {
            key: 'device_id',
            label: 'Gerät',
            kind: 'select' as const,
            required: true,
            options: devices.map((d) => ({ value: d.id, label: d.name })),
          },
        ]),
    { key: 'inspected_at', label: 'Prüfdatum', kind: 'date', required: true },
    { key: 'inspector_name', label: 'Geprüft von' },
    { key: 'qualification', label: 'Qualifikation (optional, erscheint im Protokoll)', placeholder: 'z. B. Elektrofachkraft' },
    {
      key: 'result',
      label: 'Ergebnis',
      kind: 'select',
      required: true,
      options: [
        { value: 'passed', label: 'Bestanden' },
        { value: 'failed', label: 'Nicht bestanden' },
      ],
    },
    ...VISUAL_CHECKS.map((c) => ({
      key: `vc_${c.key}`,
      label: c.label,
      kind: 'checkbox' as const,
    })),
    {
      key: 'funktionspruefung',
      label: `Funktionsprüfung (${FUNKTIONSPRUEFUNG.label})`,
      kind: 'select' as const,
      options: [
        { value: 'ok', label: 'in Ordnung' },
        { value: 'nok', label: 'nicht in Ordnung' },
        { value: '', label: 'nicht erfasst' },
      ],
    },
    ...MEASUREMENTS.map((m) => ({
      key: `m_${m.key}`,
      label: `${m.label} (${m.unit})`,
      hint: m.hint,
    })),
    {
      key: 'next_due_date',
      label: 'Nächste Prüfung',
      kind: 'date',
      hint: 'Leer lassen = automatisch aus dem Prüfintervall des Geräts. Bei „Nicht bestanden“ ist das Gerät sofort wieder fällig (wie in der App).',
    },
    { key: 'notes', label: 'Notizen', kind: 'textarea' },
  ];

  const initial: FormValues = inspection
    ? {
        inspected_at: inspection.inspected_at,
        inspector_name: splitInspector(inspection.inspector_name).name,
        qualification: splitInspector(inspection.inspector_name).qualification,
        result: inspection.result,
        next_due_date: inspection.next_due_date ?? '',
        notes: inspection.notes ?? '',
        // gespeicherte visual_checks/measurements auf die vc_/m_-Feldkeys mappen
        ...Object.fromEntries(
          VISUAL_CHECKS.map((c) => [`vc_${c.key}`, inspection.visual_checks[c.key] === true]),
        ),
        funktionspruefung:
          inspection.visual_checks?.[FUNKTIONSPRUEFUNG.key] === undefined ? '' : inspection.visual_checks[FUNKTIONSPRUEFUNG.key] ? 'ok' : 'nok',
        ...Object.fromEntries(
          MEASUREMENTS.map((m) => [`m_${m.key}`, inspection.measurements[m.key] ?? '']),
        ),
      }
    : {
        inspected_at: toInputDate(new Date()),
        inspector_name: userId ? getPrefs('pruefdex', userId).name : '',
        qualification: userId ? getPrefs('pruefdex', userId).qualification : '',
        result: 'passed',
        ...Object.fromEntries(VISUAL_CHECKS.map((c) => [`vc_${c.key}`, true])),
        funktionspruefung: 'ok',
      };

  return (
    <FormDialog
      title={
        inspection
          ? `Prüfung vom ${fmtDate(inspection.inspected_at)} bearbeiten`
          : dguvGilt(land)
            ? 'DGUV-V3-Prüfung erfassen'
            : 'Prüfung erfassen'
      }
      submitLabel="Prüfung speichern"
      onClose={onClose}
      onSave={onSave}
      fields={fields}
      initial={initial}
    />
  );
}
