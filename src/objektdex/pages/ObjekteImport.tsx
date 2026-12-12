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

export function ObjekteImport() {
  const { data, role, base } = useOd();
  const state = useAsync(() => ladeObjektImport(data), [data]);
  const inhaber = role === 'owner';
  const adapter = useMemo(() => (state.data ? objektImportAdapter(data, state.data, inhaber) : null), [data, state.data, inhaber]);
  return (
    <>
      <p className="small" style={{ marginBottom: 4 }}>
        <Link to={`${base}/objekte`}>← Objekte</Link>
      </p>
      <h1>Objekte aus Excel</h1>
      <p className="muted" style={{ marginTop: -6 }}>
        Deine Objektliste aus Excel übernehmen — statt jedes Objekt einzeln anzulegen. Die Objektliste aus WinterDex (Excel) passt
        direkt. Du nutzt WinterDex? Noch einfacher: <Link to={`${base}/aus-winterdex`}>Aus WinterDex übernehmen</Link>.
      </p>
      {!isOwnerOrAdmin(role) ? (
        <div className="info-box">Objekte legen in ObjektDex der Inhaber und die Verwalter an.</div>
      ) : (
        <LoadGuard state={state}>
          {() => adapter && <ImportWizard adapter={adapter} done={{ to: `${base}/objekte`, label: 'Zu den Objekten' }} onSaved={state.refresh} />}
        </LoadGuard>
      )}
    </>
  );
}
