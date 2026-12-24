// Seiten „Fahrzeuge importieren“ (…/fahrzeuge/import) und „Fahrer importieren“ (…/fahrer/import) — wie „Fahrzeug
// anlegen“ bzw. „Fahrer anlegen“ für jedes Mitglied des Betriebs (Server-Regel: Mitglieder legen Fahrzeuge und Fahrer
// an). Gemeinsamer Import-Ablauf (components/ImportWizard.tsx) mit den KfzDex-Adaptern (importFleet.ts).
// Nicht in „Vor Ort“: Import ist Schreibtischarbeit.
import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useAppAuth } from '../../auth/AppAuthContext';
import { ImportWizard } from '../../components/ImportWizard';
import { useOrg } from '../../components/OrgContext';
import { LoadGuard, useAsync } from '../../components/ui';
import { driverImportAdapter, loadDriverImport, loadVehicleImport, vehicleImportAdapter } from '../importFleet';
import { $t } from '../../i18n/index.ts';
import '../../i18n/de/kd.ts';

export function VehicleImport() {
  const { client } = useAppAuth();
  const { data: org } = useOrg();
  const state = useAsync(() => loadVehicleImport(client), [client]);
  const adapter = useMemo(() => (org && state.data ? vehicleImportAdapter(client, org.org, state.data) : null), [client, org, state.data]);
  return (
    <>
      <p className="small" style={{ marginBottom: 4 }}>
        <Link to="../fahrzeuge">{$t('kd.pages.FleetImport.alleFahrzeuge')}</Link>
      </p>
      <h1>{$t('kd.pages.FleetImport.fahrzeugeImportieren')}</h1>
      <p className="muted" style={{ marginTop: -6 }}>
        {$t('kd.pages.FleetImport.deineFahrzeuglisteAusExcel')}
      </p>
      <LoadGuard state={state}>
        {() => adapter && <ImportWizard adapter={adapter} done={{ to: '../fahrzeuge', label: $t('kd.pages.FleetImport.zuDenFahrzeugen') }} onSaved={state.refresh} />}
      </LoadGuard>
    </>
  );
}

export function DriverImport() {
  const { client } = useAppAuth();
  const { data: org } = useOrg();
  const state = useAsync(() => loadDriverImport(client), [client]);
  const adapter = useMemo(() => (org && state.data ? driverImportAdapter(client, org.org, state.data) : null), [client, org, state.data]);
  return (
    <>
      <p className="small" style={{ marginBottom: 4 }}>
        <Link to="../fahrer">{$t('kd.pages.FleetImport.alleFahrer')}</Link>
      </p>
      <h1>{$t('kd.pages.FleetImport.fahrerImportieren')}</h1>
      <p className="muted" style={{ marginTop: -6 }}>
        {$t('kd.pages.FleetImport.deineFahrerlisteAusExcel')}
      </p>
      <LoadGuard state={state}>
        {() => adapter && <ImportWizard adapter={adapter} done={{ to: '../fahrer', label: $t('kd.pages.FleetImport.zuDenFahrern') }} onSaved={state.refresh} />}
      </LoadGuard>
    </>
  );
}
