import { useAppAuth } from '../auth/AppAuthContext';
import { useOrg } from '../components/OrgContext';
import { FormDialog, orNull, s, type FormValues } from '../components/form';
import type { Versuch } from '../lib/einmal';
import { adressFelder } from '../pruefen/kartenpunkt';
import { saveSite } from './api';
import { mitGrenzText, siteGate, siteGateText } from '../pruefen/pro';
import { GERUESTDEX_VOR_ORT } from './vorOrt';
import { berichtMitPflichtangaben, type Site } from './types';

export function SiteDialog({
  site,
  onClose,
  onSaved,
}: {
  site: Site | 'new';
  onClose: () => void;
  onSaved: () => void;
}) {
  const { client } = useAppAuth();
  const { data: org } = useOrg();
  // Großbritannien und Irland: Der Bericht muss Namen und Anschrift des Auftraggebers nennen
  const pflicht = berichtMitPflichtangaben(org?.org.land);

  async function onSave(v: FormValues, versuch: Versuch) {
    if (!org) throw new Error('Kein Betrieb geladen');
    // Gratis-Grenze wie in der App (1 aktive Baustelle): Anlegen und Wieder-Aktivieren zählen — sonst ließe sich die
    // Grenze per Stilllegen → neu anlegen → wieder aktivieren umgehen. Pro laut Server; unklar → letzter sicherer Stand, sonst „gleich nochmal“.
    const becomesActive = v.active === true && (site === 'new' || !site.active);
    const grenze = async () => {
      if (!(await siteGate(client, GERUESTDEX_VOR_ORT)).allowed) throw new Error(siteGateText(GERUESTDEX_VOR_ORT, org.role === 'owner'));
    };
    if (becomesActive && site !== 'new') await grenze();
    // Lehnt der Server ab (NACHTRAG-PAYWALL-2026-11-25, z. B. zweiter Tab), kommt derselbe Hinweis.
    await mitGrenzText(
      saveSite(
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
        site === 'new' ? undefined : site,
        versuch,
        becomesActive ? grenze : undefined,
      ),
      siteGateText(GERUESTDEX_VOR_ORT, org.role === 'owner'),
    );
    onSaved();
  }

  return (
    <FormDialog
      title={site === 'new' ? 'Baustelle anlegen' : `${site.name} bearbeiten`}
      onClose={onClose}
      onSave={onSave}
      fields={[
        { key: 'name', label: 'Name', required: true, placeholder: 'z. B. BV Musterstraße 12' },
        ...adressFelder(site),
        { key: 'operator_name', label: pflicht ? 'Auftraggeber (steht im Prüfbericht)' : 'Auftraggeber / Bauherr' },
        { key: 'operator_contact', label: pflicht ? 'Anschrift des Auftraggebers (steht im Prüfbericht)' : 'Auftraggeber-Kontakt' },
        { key: 'notes', label: 'Notizen', kind: 'textarea' },
        { key: 'active', label: 'Aktiv (wird geprüft)', kind: 'checkbox' },
      ]}
      initial={
        site === 'new'
          ? { active: true }
          : {
              name: site.name,
              address: site.address,
              operator_name: site.operator_name ?? '',
              operator_contact: site.operator_contact ?? '',
              notes: site.notes ?? '',
              active: site.active,
            }
      }
    />
  );
}
