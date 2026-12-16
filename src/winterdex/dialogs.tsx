import { useState } from 'react';
import { useAppAuth } from '../auth/AppAuthContext';
import { useOrg } from '../components/OrgContext';
import { FormDialog, orNull, s, type FormValues } from '../components/form';
import { saveProperty, fetchProperties, neuesObjekt } from './api';
import { locateAddress, standortSucheMoeglich } from './geo';
import { FREE_PROPERTIES, GRENZE_OBJEKTE, istGratisGrenze, orgProFuerGrenze } from './pro';
import type { Property } from './types';
import { $t } from '../i18n/index.ts';
import '../i18n/de/wd.ts';

export function PropertyDialog({
  property,
  onClose,
  onSaved,
}: {
  property: Property | 'new';
  onClose: () => void;
  onSaved: () => void;
}) {
  const { client } = useAppAuth();
  const { data: org } = useOrg();
  // Land des Betriebs: außerhalb DE/AT/CH sucht geo.ts nur dort (geoFremd.ts) — und verspricht keine Glätte-Frühwarnung
  const land = org?.org.land ?? null;
  const dachLand = !land || land === 'DE' || land === 'AT' || land === 'CH';
  const noLocation = property === 'new' || property.lat == null || property.lng == null;
  // Neues Objekt: Kennung EINMAL je Dialog — „Speichern“ nach verlorener Antwort schreibt dieselbe Zeile (kein Doppel,
  // keine falsche Gratis-Grenze; wie App 737a926 propertyGate(eigeneId), Tagescheck 26.11.2026 Fund 45)
  const [neu] = useState(neuesObjekt);
  const eigeneId = property === 'new' ? neu.id : property.id;

  async function onSave(v: FormValues) {
    if (!org) throw new Error($t('wd.dialogs.keinBetriebGeladen'));
    // Gratis-Paket: höchstens 2 aktive Objekte (wie in der App) — gilt fürs Anlegen und fürs Wieder-Aktivieren.
    // Pro-Status unklar (Abo-Dienst gestört, kein letzter Stand) → ProUnklarError mit freundlichem Text (nicht still erlauben).
    const wasActive = property !== 'new' && property.active;
    if (v.active === true && !wasActive) {
      // eigene Kennung nie mitzählen — auch nicht, wenn der erste Versuch schon angekommen war
      const others = (await fetchProperties(client)).filter((p) => p.active && p.id !== eigeneId).length;
      if (others >= FREE_PROPERTIES && !(await orgProFuerGrenze(client))) throw new Error(GRENZE_OBJEKTE);
    }
    // Wie die App: ohne Standort die Adresse in Koordinaten umrechnen (Wetter-Rückgriff, Glätte-Frühwarnung,
    // GPS-Abstand im Nachweis). Nur mit PLZ und Ort (sonst eher ein falscher Ort als keiner — siehe geo.ts).
    // Best effort — klappt es nicht, wird trotzdem gespeichert.
    const address = s(v.address);
    const location = noLocation ? ((await locateAddress(address, land)).point ?? undefined) : undefined;
    // Der Server prüft die Grenze selbst (z. B. zweites Gerät hat inzwischen angelegt) — seine Ablehnung verständlich zeigen.
    try {
      await saveProperty(
        client,
        org.org.id,
        {
          name: s(v.name),
          address,
          customer_name: orNull(v.customer_name),
          customer_contact: orNull(v.customer_contact),
          areas: orNull(v.areas),
          duty_times: { mo_fr: s(v.duty_mo_fr), sa: s(v.duty_sa), so: s(v.duty_so) },
          notes: orNull(v.notes),
          active: v.active === true,
        },
        property === 'new' ? undefined : property,
        location,
        property === 'new' ? neu : undefined,
      );
    } catch (e) {
      if (istGratisGrenze(e)) throw new Error(GRENZE_OBJEKTE);
      throw e;
    }
    onSaved();
  }

  return (
    <FormDialog
      title={property === 'new' ? $t('wd.dialogs.objektAnlegen') : $t('wd.dialogs.bearbeiten', { name: property.name })}
      onClose={onClose}
      onSave={onSave}
      fields={[
        { key: 'name', label: $t('wd.dialogs.name'), required: true },
        {
          key: 'address',
          label: $t('wd.dialogs.adresse'),
          required: true,
          hint: !noLocation
            ? undefined
            : dachLand
              ? $t('wd.dialogs.mitPlzUndOrt')
              : standortSucheMoeglich(land)
                ? $t('wd.dialogs.mitPlzUndOrt2')
                : undefined,
        },
        { key: 'customer_name', label: $t('wd.dialogs.auftraggeber') },
        { key: 'customer_contact', label: $t('wd.dialogs.auftraggeberKontakt') },
        { key: 'areas', label: $t('wd.dialogs.flaechen'), hint: $t('wd.dialogs.zBGehwegParkplatz') },
        { key: 'duty_mo_fr', label: $t('wd.dialogs.pflichtzeitenMoFr'), placeholder: $t('wd.dialogs.zB622') },
        { key: 'duty_sa', label: $t('wd.dialogs.pflichtzeitenSamstag'), placeholder: $t('wd.dialogs.zB722') },
        { key: 'duty_so', label: $t('wd.dialogs.pflichtzeitenSonnFeiertag'), placeholder: $t('wd.dialogs.zB822') },
        { key: 'notes', label: $t('wd.dialogs.notizen'), kind: 'textarea' },
        { key: 'active', label: $t('wd.dialogs.aktivWirdImWinterdienst'), kind: 'checkbox' },
      ]}
      initial={
        property === 'new'
          ? { active: true }
          : {
              name: property.name,
              address: property.address,
              customer_name: property.customer_name ?? '',
              customer_contact: property.customer_contact ?? '',
              areas: property.areas ?? '',
              duty_mo_fr: property.duty_times?.mo_fr ?? '',
              duty_sa: property.duty_times?.sa ?? '',
              duty_so: property.duty_times?.so ?? '',
              notes: property.notes ?? '',
              active: property.active,
            }
      }
    />
  );
}
