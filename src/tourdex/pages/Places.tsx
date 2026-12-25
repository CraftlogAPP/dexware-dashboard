import { useState } from 'react';
import { useAppAuth } from '../../auth/AppAuthContext';
import { LoadGuard, useAsync } from '../../components/ui';
import { FormDialog, orNull, s, type FormValues } from '../../components/form';
import { festeId, type Versuch } from '../../lib/einmal';
import { gpsLabel } from '../../lib/format';
import { deletePlace, fetchPlaces, insertPlace, updatePlace } from '../api';
import { CategoryBadge } from '../badges';
import { standortAenderung, standortFrage } from '../ortStandort';
import {
  CATEGORY_LABELS,
  PLACE_TYPE_LABELS,
  type PlaceType,
  type SavedPlace,
  type TripCategory,
} from '../types';
import { $t } from '../../i18n/index.ts';
import '../../i18n/de/td-pages.ts';

export function Places() {
  const { client, session } = useAppAuth();
  const [editing, setEditing] = useState<SavedPlace | 'new' | null>(null);
  const [deleting, setDeleting] = useState(false);

  const state = useAsync<SavedPlace[]>(() => fetchPlaces(client), [client]);

  async function onSave(v: FormValues, versuch: Versuch) {
    if (!editing) throw new Error($t('td.pages.Places.keinOrtGewaehlt'));
    const input = {
      label: s(v.label),
      type: s(v.type) as PlaceType,
      address: orNull(v.address) ?? undefined,
      defaultCategory: (orNull(v.defaultCategory) as TripCategory | null) ?? undefined,
    };
    if (editing === 'new') {
      if (!session) throw new Error($t('td.pages.Places.nichtAngemeldet'));
      await insertPlace(client, session.user.id, input, festeId(versuch));
    } else {
      await updatePlace(client, editing.id, { ...input, ...standortAenderung(editing, v) });
    }
    state.reload();
  }

  async function onDelete(p: SavedPlace) {
    if (!session) return;
    if (
      !window.confirm(
        $t('td.pages.Places.ortWirklichLoeschenEr', { label: p.label }),
      )
    ) {
      return;
    }
    setDeleting(true);
    try {
      await deletePlace(client, session.user.id, p.id);
      state.reload();
    } catch (err) {
      alert(err instanceof Error ? err.message : String(err));
    } finally {
      setDeleting(false);
    }
  }

  return (
    <>
      <div className="section-head">
        <h1 style={{ margin: 0 }}>{$t('td.pages.Places.orte')}</h1>
        <div className="spacer" />
        <button className="btn" onClick={() => setEditing('new')}>
          {$t('td.pages.Places.ortAnlegen')}
        </button>
      </div>
      <p className="muted" style={{ marginTop: -6 }}>
        {$t('td.pages.Places.gespeicherteOrteFahrtenDie')}
      </p>

      <LoadGuard state={state}>
        {(places) =>
          places.length === 0 ? (
            <div className="card empty">{$t('td.pages.Places.nochKeineOrteHaeufige')}</div>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>{$t('td.pages.Places.ort')}</th>
                    <th>{$t('td.pages.Places.typ')}</th>
                    <th>{$t('td.pages.Places.adresse')}</th>
                    <th>{$t('td.pages.Places.gps')}</th>
                    <th>{$t('td.pages.Places.standardKategorie')}</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {places.map((p) => (
                    <tr key={p.id}>
                      <td>{p.label}</td>
                      <td className="muted">{PLACE_TYPE_LABELS[p.type] ?? p.type}</td>
                      <td className="wrap muted">{p.address ?? '—'}</td>
                      <td className="muted">
                        {/* 0/0 = noch keine Koordinaten (im Dashboard angelegt) — nicht als „0.00000, 0.00000“ zeigen */}
                        {p.latitude === 0 && p.longitude === 0 ? (
                          <span className="badge amber" title={$t('td.pages.Places.inDerTourdexApp')}>
                            {$t('td.pages.Places.nochKeine')}
                          </span>
                        ) : (
                          gpsLabel(p.latitude, p.longitude, null)
                        )}
                      </td>
                      <td>
                        {p.defaultCategory ? (
                          <CategoryBadge category={p.defaultCategory} />
                        ) : (
                          <span className="muted">—</span>
                        )}
                      </td>
                      <td>
                        <span className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
                          <button className="btn ghost small" onClick={() => setEditing(p)}>
                            {$t('td.pages.Places.bearbeiten')}
                          </button>
                          <button
                            className="btn ghost small"
                            disabled={deleting}
                            onClick={() => onDelete(p)}
                          >
                            {$t('td.pages.Places.loeschen')}
                          </button>
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        }
      </LoadGuard>

      {editing && (
        <FormDialog
          title={editing === 'new' ? $t('td.pages.Places.ortAnlegen2') : $t('td.pages.Places.bearbeiten2', { label: editing.label })}
          onClose={() => setEditing(null)}
          onSave={onSave}
          fields={[
            { key: 'label', label: $t('td.pages.Places.bezeichnung'), required: true },
            {
              key: 'type',
              label: $t('td.pages.Places.typ'),
              kind: 'select',
              required: true,
              options: (Object.keys(PLACE_TYPE_LABELS) as PlaceType[]).map((t) => ({
                value: t,
                label: PLACE_TYPE_LABELS[t],
              })),
            },
            {
              key: 'address',
              label: $t('td.pages.Places.adresse'),
              hint:
                editing === 'new'
                  ? $t('td.pages.Places.koordinatenKommenAusDer')
                  : undefined,
            },
            ...standortFrage(editing),
            {
              key: 'defaultCategory',
              label: $t('td.pages.Places.standardKategorie'),
              kind: 'select',
              hint: $t('td.pages.Places.fahrtenVonZuDiesem'),
              options: (Object.keys(CATEGORY_LABELS) as TripCategory[]).map((c) => ({
                value: c,
                label: CATEGORY_LABELS[c],
              })),
            },
          ]}
          initial={
            editing === 'new'
              ? { type: 'other' }
              : {
                  label: editing.label,
                  type: editing.type,
                  address: editing.address ?? '',
                  defaultCategory: editing.defaultCategory ?? '',
                }
          }
        />
      )}
    </>
  );
}
