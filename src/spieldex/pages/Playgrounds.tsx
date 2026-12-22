import { useContext, useState } from 'react';
import { Link } from 'react-router-dom';
import { FileUp } from 'lucide-react';
import { useAppAuth } from '../../auth/AppAuthContext';
import { ExcelButton } from '../../components/ExcelButton';
import { useOrg } from '../../components/OrgContext';
import { isOwnerOrAdmin } from '../../lib/orgApi';
import { LoadGuard, useAsync } from '../../components/ui';
import { Modal } from '../../components/form';
import { PruefCtx } from '../../pruefen/context';
import { siteGate, siteGateText, zeigeGrenzFehler } from '../../pruefen/pro';
import { SPIELDEX_VOR_ORT } from '../vorOrt';
import {
  fetchDefects,
  fetchEquipment,
  fetchInspectionMeta,
  fetchLatestInspections,
  fetchPlaygrounds,
  type InspMeta,
} from '../api';
import { SPIELDEX_EXPORT, savePruefbuch } from '../exportLists';
import { lastInspectionByPlayground } from '../labels';
import { PlaygroundDialog } from '../dialogs';
import type { Defect, Playground } from '../types';
import { OrteLeer } from '../../pruefen/Leer';
import { OrtsTabelle } from '../../pruefen/DashListen';
import { dueOverview } from '../../lib/pruefExport';

interface Data {
  playgrounds: Playground[];
  meta: InspMeta[];
  lastByPg: Map<string, InspMeta>;
  openDefects: Defect[];
}

export function Playgrounds() {
  const { client } = useAppAuth();
  const [editing, setEditing] = useState<Playground | 'new' | null>(null);
  // Gratis-Grenze wie in der App (1 aktiver Spielplatz, nicht aktive zählen nicht); Pro laut Server; unklar → letzter sicherer Stand, sonst „gleich nochmal“.
  const [gate, setGate] = useState(false);
  const [checking, setChecking] = useState(false);

  async function onAdd() {
    if (checking) return;
    setChecking(true);
    try {
      if ((await siteGate(client, SPIELDEX_VOR_ORT)).allowed) setEditing('new');
      else setGate(true);
    } catch (e) {
      zeigeGrenzFehler(e);
    } finally {
      setChecking(false);
    }
  }

  const state = useAsync<Data>(async () => {
    const [playgrounds, meta, openDefects] = await Promise.all([
      fetchPlaygrounds(client),
      fetchInspectionMeta(client),
      fetchDefects(client, { status: 'open' }),
    ]);
    return { playgrounds, meta, lastByPg: lastInspectionByPlayground(meta), openDefects };
  }, [client]);

  const { data: org } = useOrg();
  // Orte und Einheiten anlegen/ändern dürfen Inhaber und Verwalter (RLS über user_manager_org_ids, seit
  // NACHTRAG-VERWALTER-OBJEKTE-2026-12-12); Pro holen nur der Inhaber — Verwalter lesen „Pro bucht der Inhaber“
  const verwaltet = isOwnerOrAdmin(org?.role);
  const inhaber = org?.role === 'owner';
  // Import für Inhaber und Verwalter (Server-Regel: Orte und Bestand legen nur sie an) und nicht in „Vor Ort“ (Handy)
  const inVorOrt = useContext(PruefCtx) !== null;
  const canImport = verwaltet && !inVorOrt;
  /** Kontrollbuch-Übersicht als Excel — frisch und vollständig geladen (alle Orte, Bestand, letzte Kontrollen, offene Mängel). */
  async function exportExcel() {
    if (!org) throw new Error('Betrieb nicht geladen.');
    const [sites, units, inspections, openDefects] = await Promise.all([
      fetchPlaygrounds(client),
      fetchEquipment(client),
      fetchLatestInspections(client),
      fetchDefects(client, { status: 'open' }),
    ]);
    await savePruefbuch({ org: org.org, sites, units, inspections, openDefects });
  }

  return (
    <>
      <div className="section-head">
        <h1 style={{ margin: 0 }}>Spielplätze</h1>
        <div className="spacer" />
        {/* Knöpfe zusammen rechts (sonst verteilt section-head sie über die Breite) */}
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <ExcelButton
            label="Kontrollbuch (Excel)"
            onExport={exportExcel}
            title="Alle Spielplätze und Spielgeräte als Excel-Datei: letzte Kontrolle, Hauptinspektion und operative Kontrolle fällig am, offene Mängel"
          />
          {canImport && (
            <Link className="btn ghost" to="import" title="Spielplätze und ihre Spielgeräte aus einer Excel- oder CSV-Liste übernehmen — auch das Kontrollbuch lässt sich wieder einlesen">
              <FileUp className="i" aria-hidden /> Spielplätze importieren
            </Link>
          )}
          {verwaltet && (
            <button className="btn" onClick={() => void onAdd()} disabled={checking}>
              ＋ Spielplatz anlegen
            </button>
          )}
        </div>
      </div>
      <p className="muted" style={{ marginTop: -6 }}>
        Alle Spielplätze mit letzter Kontrolle und offenen Mängeln.
      </p>

      <LoadGuard state={state}>
        {({ playgrounds, meta, lastByPg, openDefects }) =>
          playgrounds.length === 0 ? (
            <OrteLeer plural="Spielplätze" ersten="den ersten" knopf="＋ Spielplatz anlegen" importKnopf="Spielplätze importieren" appName="SpielDex" verwaltet={verwaltet} kannImport={canImport} />
          ) : (
            <OrtsTabelle
              cfg={SPIELDEX_VOR_ORT}
              due={dueOverview(SPIELDEX_EXPORT, { org: org?.org, sites: playgrounds, units: [], inspections: meta, openDefects })}
              orte={playgrounds}
              offen={openDefects}
              letzte={(id) => lastByPg.get(id)?.started_at}
              inaktiv="stillgelegt"
              bearbeiten={verwaltet ? setEditing : undefined}
            />
          )
        }
      </LoadGuard>

      {gate && (
        <Modal title="Mehr Spielplätze mit Pro" onClose={() => setGate(false)} dirty={false}>
          <p>{siteGateText(SPIELDEX_VOR_ORT, inhaber)}</p>
          <div className="row" style={{ justifyContent: 'flex-end', marginTop: 16 }}>
            {inhaber && (
              <Link className="btn ghost" to="../abo">
                Abo ansehen
              </Link>
            )}
            <button type="button" className="btn" onClick={() => setGate(false)}>
              Verstanden
            </button>
          </div>
        </Modal>
      )}

      {editing && (
        <PlaygroundDialog
          playground={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            state.reload();
          }}
        />
      )}
    </>
  );
}
