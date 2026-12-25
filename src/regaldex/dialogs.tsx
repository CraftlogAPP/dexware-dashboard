import { useAppAuth } from '../auth/AppAuthContext';
import { useOrg } from '../components/OrgContext';
import { FormDialog, orNull, s, type FormValues } from '../components/form';
import type { Versuch } from '../lib/einmal';
import { adressFelder } from '../pruefen/kartenpunkt';
import { saveWarehouse } from './api';
import { mitGrenzText, siteGate, siteGateText } from '../pruefen/pro';
import { REGALDEX_VOR_ORT } from './vorOrt';
import type { Warehouse } from './types';

export function WarehouseDialog({
  warehouse,
  onClose,
  onSaved,
}: {
  warehouse: Warehouse | 'new';
  onClose: () => void;
  onSaved: () => void;
}) {
  const { client } = useAppAuth();
  const { data: org } = useOrg();

  async function onSave(v: FormValues, versuch: Versuch) {
    if (!org) throw new Error('Kein Betrieb geladen');
    // Gratis-Grenze wie in der App (1 aktives Lager): Anlegen und Wieder-Aktivieren zählen — sonst ließe sich die
    // Grenze per Stilllegen → neu anlegen → wieder aktivieren umgehen. Pro laut Server; unklar → letzter sicherer Stand, sonst „gleich nochmal“.
    const becomesActive = v.active === true && (warehouse === 'new' || !warehouse.active);
    const grenze = async () => {
      if (!(await siteGate(client, REGALDEX_VOR_ORT)).allowed) throw new Error(siteGateText(REGALDEX_VOR_ORT, org.role === 'owner'));
    };
    if (becomesActive && warehouse !== 'new') await grenze();
    // Lehnt der Server ab (NACHTRAG-PAYWALL-2026-11-25, z. B. zweiter Tab), kommt derselbe Hinweis.
    await mitGrenzText(
      saveWarehouse(
        client,
        org.org.id,
        {
          name: s(v.name),
          address: s(v.address),
          operator_name: orNull(v.operator_name),
          operator_contact: orNull(v.operator_contact),
          notes: orNull(v.notes),
          active: v.active === true,
          kartenpunkt_neu: v.kartenpunkt_neu === true,
        },
        warehouse === 'new' ? undefined : warehouse,
        versuch,
        becomesActive ? grenze : undefined,
      ),
      siteGateText(REGALDEX_VOR_ORT, org.role === 'owner'),
    );
    onSaved();
  }

  return (
    <FormDialog
      title={warehouse === 'new' ? 'Lager anlegen' : `${warehouse.name} bearbeiten`}
      onClose={onClose}
      onSave={onSave}
      fields={[
        { key: 'name', label: 'Name', required: true },
        ...adressFelder(warehouse),
        { key: 'operator_name', label: 'Betreiber' },
        { key: 'operator_contact', label: 'Betreiber-Kontakt' },
        { key: 'notes', label: 'Notizen', kind: 'textarea' },
        { key: 'active', label: 'Aktiv (wird inspiziert)', kind: 'checkbox' },
      ]}
      initial={
        warehouse === 'new'
          ? { active: true }
          : {
              name: warehouse.name,
              address: warehouse.address,
              operator_name: warehouse.operator_name ?? '',
              operator_contact: warehouse.operator_contact ?? '',
              notes: warehouse.notes ?? '',
              active: warehouse.active,
            }
      }
    />
  );
}
