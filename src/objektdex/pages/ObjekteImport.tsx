// ObjektDex — Seite „Objekte aus Excel“ (…/objekte/import): gemeinsamer Import-Ablauf (components/ImportWizard.tsx) mit dem
// ObjektDex-Adapter (../importObjekte.ts). Inhaber und Verwalter (RLS property_insert seit NACHTRAG-VERWALTER-OBJEKTE-
// 2026-12-12). Import ist Schreibtischarbeit. Verwalter lesen an der Gratis-Grenze „Pro bucht der Inhaber des Betriebs.“
import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ImportWizard } from '../../components/ImportWizard';
import { isOwnerOrAdmin } from '../../lib/orgApi';
import { LoadGuard, useAsync } from '../../components/ui';
import { useOd } from '../context';
import { ladeObjektImport, objektImportAdapter } from '../importObjekte';
import { $t } from '../../i18n/index.ts';
import { dexwareAngeboteSichtbar } from '../betrieb.ts';
import '../../i18n/de/od-pages.ts';

export function ObjekteImport() {
  const { data, role, base } = useOd();
  const state = useAsync(() => ladeObjektImport(data), [data]);
  const inhaber = role === 'owner';
  const adapter = useMemo(() => (state.data ? objektImportAdapter(data, state.data, inhaber) : null), [data, state.data, inhaber]);
  return (
    <>
      <p className="small" style={{ marginBottom: 4 }}>
        <Link to={`${base}/objekte`}>{$t('od.pages.ObjekteImport.objekte')}</Link>
      </p>
      <h1>{$t('od.pages.ObjekteImport.objekteAusExcel')}</h1>
      <p className="muted" style={{ marginTop: -6 }}>
        {dexwareAngeboteSichtbar() ? (
          <>
            {$t('od.pages.ObjekteImport.deineObjektlisteAusExcel')}<Link to={`${base}/aus-winterdex`}>{$t('od.pages.ObjekteImport.ausWinterdexUebernehmen')}</Link>.
          </>
        ) : (
          $t('od.pages.ObjekteImport.ohneWinterdex')
        )}
      </p>
      {!isOwnerOrAdmin(role) ? (
        <div className="info-box">{$t('od.pages.ObjekteImport.objekteLegenInObjektdex')}</div>
      ) : (
        <LoadGuard state={state}>
          {() => adapter && <ImportWizard adapter={adapter} done={{ to: `${base}/objekte`, label: $t('od.pages.ObjekteImport.zuDenObjekten') }} onSaved={state.refresh} />}
        </LoadGuard>
      )}
    </>
  );
}
