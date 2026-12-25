// Geteilte Bearbeiten-/Erfassen-Dialoge — von Listen- UND Detail-Seiten genutzt.
import { useAppAuth } from '../auth/AppAuthContext';
import { useOrg } from '../components/OrgContext';
import { FormDialog, num, orNull, s, type FormValues } from '../components/form';
import { einmalAnlegen, type Versuch } from '../lib/einmal';
import { fmtDate, toInputDate } from '../lib/format';
import {
  addLicenseCheck,
  addUvvInspection,
  insertDriver,
  insertVehicle,
  updateDriver,
  updateVehicle,
} from './api';
import type { Driver, Vehicle, VehicleType } from './types';
import { GATE_TEXT, fleetGate } from './vorOrt/backend';
import { FREE_LIMITS, buildUvvRow, todayIso } from './vorOrt/rows';
import { istGratisGrenze } from '../lib/proStand';
import { nurGeaendert } from '../lib/nurGeaendert';

/**
 * Gratis-Grenze beim SPEICHERN eines neuen Fahrzeugs/Fahrers erneut prüfen (vorher nur am „+“: Dialog lange offen,
 * zweiter Tab) und eine Ablehnung des Servers (NACHTRAG-PAYWALL-2026-11-25) als derselbe Hinweis zeigen.
 */
async function neuMitGrenze(client: Parameters<typeof fleetGate>[0], kind: 'vehicle' | 'driver', anlegen: () => Promise<void>): Promise<void> {
  const limit = kind === 'vehicle' ? FREE_LIMITS.vehicles : FREE_LIMITS.drivers;
  if (!(await fleetGate(client, kind, limit)).allowed) throw new Error(GATE_TEXT[kind]);
  try {
    await anlegen();
  } catch (e) {
    if (istGratisGrenze(e)) throw new Error(GATE_TEXT[kind]);
    throw e;
  }
}
import { CHECK_ITEMS, UVV_RESULT_LABEL, VEHICLE_TYPE_LABEL } from './types';
import { $t } from '../i18n/index.ts';
import '../i18n/de/kd.ts';

export function VehicleDialog({
  vehicle,
  onClose,
  onSaved,
}: {
  vehicle: Vehicle | 'new';
  onClose: () => void;
  onSaved: () => void;
}) {
  const { client } = useAppAuth();
  const { data: org } = useOrg();

  async function onSave(v: FormValues, versuch: Versuch) {
    if (!org) throw new Error($t('kd.dialogs.keinBetriebGeladen'));
    const input = {
      plate: s(v.plate),
      name: orNull(v.name),
      type: s(v.type) as VehicleType,
      first_registration: orNull(v.first_registration),
      last_uvv: orNull(v.last_uvv),
    };
    if (vehicle === 'new') {
      await einmalAnlegen(
        client,
        'vehicle',
        versuch,
        input,
        (id) => neuMitGrenze(client, 'vehicle', () => insertVehicle(client, org.org.id, input, id)),
        (id) => updateVehicle(client, id, input),
      );
    }
    // Nur Geändertes schicken — sonst setzt ein lange offenes Formular eine neuere UVV aus der App zurück.
    else await updateVehicle(client, vehicle.id, nurGeaendert(vehicle as unknown as Record<string, unknown>, input));
    onSaved();
  }

  return (
    <FormDialog
      title={vehicle === 'new' ? $t('kd.dialogs.fahrzeugAnlegen') : $t('kd.dialogs.bearbeiten', { name: vehicle.plate })}
      onClose={onClose}
      onSave={onSave}
      fields={[
        { key: 'plate', label: $t('kd.dialogs.kennzeichen'), required: true, placeholder: 'z. B. W-12345X' },
        { key: 'name', label: $t('kd.dialogs.bezeichnung'), placeholder: $t('kd.dialogs.zBSprinterBau') },
        {
          key: 'type',
          label: $t('kd.dialogs.typ'),
          kind: 'select',
          required: true,
          options: (Object.keys(VEHICLE_TYPE_LABEL) as VehicleType[]).map((t) => ({
            value: t,
            label: VEHICLE_TYPE_LABEL[t],
          })),
        },
        { key: 'first_registration', label: $t('kd.dialogs.erstzulassung'), kind: 'date' },
        {
          key: 'last_uvv',
          label: $t('kd.dialogs.letzteBestandeneUvv'),
          kind: 'date',
          hint: $t('kd.dialogs.kfzdexRechnetMit12'),
        },
      ]}
      initial={
        vehicle === 'new'
          ? { type: 'pkw' }
          : {
              plate: vehicle.plate,
              name: vehicle.name ?? '',
              type: vehicle.type,
              first_registration: vehicle.first_registration ?? '',
              last_uvv: vehicle.last_uvv ?? '',
            }
      }
    />
  );
}

export function UvvDialog({
  vehicle,
  onClose,
  onSaved,
}: {
  vehicle: Vehicle;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { client } = useAppAuth();
  const { data: org } = useOrg();

  async function onInspect(v: FormValues, versuch: Versuch) {
    if (!org) throw new Error($t('kd.dialogs.keinBetriebGeladen'));
    const date = s(v.date);
    if (date > todayIso()) throw new Error($t('kd.dialogs.dasPruefdatumDarfNicht'));
    const checked: Record<string, boolean> = {};
    for (const item of CHECK_ITEMS) checked[item.id] = v[`chk_${item.id}`] === true;
    // Ergebnis folgt der Checkliste wie in der App und unter „Vor Ort“ (eine Quelle: vorOrt/rows.ts) — nichts vorbelegt,
    // weil die Prüfung mit Prüfcode versiegelt wird und danach nicht mehr änderbar ist.
    const row = buildUvvRow({
      id: versuch.id,
      orgId: org.org.id,
      vehicleId: vehicle.id,
      date,
      inspector: s(v.inspector),
      pointIds: CHECK_ITEMS.map((i) => i.id),
      checked,
      defects: s(v.defects),
    });
    if (
      !window.confirm(
        $t('kd.dialogs.uvvPruefungVomAls', { fmtDate: fmtDate(date), w: UVV_RESULT_LABEL[row.result] }),
      )
    )
      return;
    const warning = await addUvvInspection(
      client,
      org.org.id,
      {
        vehicle_id: row.vehicle_id,
        date: row.date,
        inspector: row.inspector,
        result: row.result,
        defects: row.defects,
        checklist: row.checklist,
      },
      versuch,
    );
    onSaved();
    if (warning) alert(warning);
  }

  return (
    <FormDialog
      title={$t('kd.dialogs.uvvPruefungErfassen', { plate: vehicle.plate })}
      submitLabel={$t('kd.dialogs.pruefungSpeichern')}
      onClose={onClose}
      onSave={onInspect}
      fields={[
        { key: 'date', label: $t('kd.dialogs.pruefdatum'), kind: 'date', required: true },
        { key: 'inspector', label: $t('kd.dialogs.pruefer'), required: true },
        ...CHECK_ITEMS.map((item) => ({
          key: `chk_${item.id}`,
          label: item.label,
          kind: 'checkbox' as const,
        })),
        {
          key: 'defects',
          label: $t('kd.dialogs.festgestellteMaengel'),
          kind: 'textarea',
          hint: $t('kd.dialogs.allePunkteAbgehaktBestanden'),
        },
      ]}
      initial={{
        date: toInputDate(new Date()),
        ...Object.fromEntries(CHECK_ITEMS.map((item) => [`chk_${item.id}`, false])),
      }}
    />
  );
}

export function DriverDialog({
  driver,
  onClose,
  onSaved,
}: {
  driver: Driver | 'new';
  onClose: () => void;
  onSaved: () => void;
}) {
  const { client } = useAppAuth();
  const { data: org } = useOrg();

  async function onSave(v: FormValues, versuch: Versuch) {
    if (!org) throw new Error($t('kd.dialogs.keinBetriebGeladen'));
    const input = {
      name: s(v.name),
      license_classes: orNull(v.license_classes),
      check_interval_months: num(v.check_interval_months) ?? 6,
      last_check: orNull(v.last_check),
      active: v.active === true,
    };
    if (driver === 'new') {
      await einmalAnlegen(
        client,
        'driver',
        versuch,
        input,
        (id) => neuMitGrenze(client, 'driver', () => insertDriver(client, org.org.id, input, id)),
        (id) => updateDriver(client, id, input),
      );
    }
    // Nur Geändertes schicken — sonst setzt ein lange offenes Formular eine neuere Kontrolle aus der App zurück.
    else await updateDriver(client, driver.id, nurGeaendert(driver as unknown as Record<string, unknown>, input));
    onSaved();
  }

  return (
    <FormDialog
      title={driver === 'new' ? $t('kd.dialogs.fahrerAnlegen') : $t('kd.dialogs.bearbeiten', { name: driver.name })}
      onClose={onClose}
      onSave={onSave}
      fields={[
        { key: 'name', label: $t('kd.dialogs.name'), required: true },
        { key: 'license_classes', label: $t('kd.dialogs.fuehrerscheinklassen'), placeholder: $t('kd.dialogs.zBBBEC1') },
        {
          key: 'check_interval_months',
          label: $t('kd.dialogs.kontrollIntervallMonate'),
          kind: 'number',
          required: true,
          hint: $t('kd.dialogs.ueblichSind6Monate'),
        },
        { key: 'last_check', label: $t('kd.dialogs.letzteFuehrerscheinkontrolle'), kind: 'date' },
        { key: 'active', label: $t('kd.dialogs.aktivKontrollenFaellig'), kind: 'checkbox' },
      ]}
      initial={
        driver === 'new'
          ? { check_interval_months: '6', active: true }
          : {
              name: driver.name,
              license_classes: driver.license_classes ?? '',
              check_interval_months: String(driver.check_interval_months),
              last_check: driver.last_check ?? '',
              active: driver.active,
            }
      }
    />
  );
}

export function LicenseCheckDialog({
  driver,
  onClose,
  onSaved,
}: {
  driver: Driver;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { client } = useAppAuth();
  const { data: org } = useOrg();

  async function onCheck(v: FormValues, versuch: Versuch) {
    if (!org) throw new Error($t('kd.dialogs.keinBetriebGeladen'));
    const warning = await addLicenseCheck(
      client,
      org.org.id,
      { driver_id: driver.id, date: s(v.date), checked_by: s(v.checked_by) },
      versuch,
    );
    onSaved();
    if (warning) alert(warning);
  }

  return (
    <FormDialog
      title={$t('kd.dialogs.fuehrerscheinkontrolle', { name: driver.name })}
      submitLabel={$t('kd.dialogs.kontrolleSpeichern')}
      onClose={onClose}
      onSave={onCheck}
      fields={[
        { key: 'date', label: $t('kd.dialogs.kontrolldatum'), kind: 'date', required: true },
        { key: 'checked_by', label: $t('kd.dialogs.kontrolliertVon'), required: true },
      ]}
      initial={{ date: toInputDate(new Date()) }}
    />
  );
}
