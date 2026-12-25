import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAppAuth } from '../../auth/AppAuthContext';
import { useOrg } from '../../components/OrgContext';
import { LoadGuard, useAsync } from '../../components/ui';
import {
  FormDialog,
  isoFromLocal,
  localFromIso,
  orNull,
  s,
  type FormValues,
} from '../../components/form';
import type { Versuch } from '../../lib/einmal';
import { fmtDateTime, parseLocalDate, toInputDate } from '../../lib/format';
import { ExcelButton } from '../../components/ExcelButton';
import { checkPeriod } from '../../lib/pruefExport';
import { addDefects, addInspection, cancelInspection, fetchInspections, fetchInspectionsAll, fetchEquipment, fetchPlaygrounds } from '../api';
import { saveInspections } from '../exportLists';
import { InspectionBadge } from '../badges';
import { checklistSummary, playgroundNameMap } from '../labels';
import {
  CHECKLIST,
  INSPECTION_LABELS,
  type CheckResult,
  type Defect,
  type Inspection,
  type InspectionType,
} from '../types';
import { useBueroMaengel } from '../../pruefen/BueroMaengel';
import { pruefeZeitpunkt } from '../../pruefen/bueroPruefung';
import { SPIELDEX_VOR_ORT } from '../vorOrt';
import { Ergebnis } from '../../pruefen/DashListen';

const CHECK_OPTIONS: { value: CheckResult; label: string }[] = [
  { value: 'ok', label: 'In Ordnung' },
  { value: 'defect', label: 'Mangel' },
  { value: 'na', label: 'Nicht zutreffend' },
];

export function Inspections() {
  const { client, session } = useAppAuth();
  const { data: org } = useOrg();
  const [adding, setAdding] = useState(false);
  const buero = useBueroMaengel(SPIELDEX_VOR_ORT);
  const [canceling, setCanceling] = useState<Inspection | null>(null);
  const [playgroundId, setPlaygroundId] = useState('');
  const [type, setType] = useState('');
  const [from, setFrom] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return toInputDate(d);
  });
  const [to, setTo] = useState(() => toInputDate(new Date()));

  // Spielplatzliste ändert sich durch Filter nicht — einmal laden, nicht pro Filterwechsel.
  const pgsState = useAsync(() => fetchPlaygrounds(client), [client]);

  const inspState = useAsync<Inspection[]>(
    () =>
      fetchInspections(client, {
        playgroundId: playgroundId || undefined,
        type: (type || undefined) as InspectionType | undefined,
        from: from ? parseLocalDate(from) : undefined,
        to: to ? parseLocalDate(to) : undefined,
      }),
    [client, playgroundId, type, from, to],
  );

  async function onAdd(v: FormValues, versuch: Versuch) {
    if (!org || !session) throw new Error('Kein Betrieb geladen');
    const started = isoFromLocal(v.started_at);
    if (!started) throw new Error('Bitte einen gültigen Zeitpunkt angeben');
    pruefeZeitpunkt(started); // Büro-Nachtrag: nicht in der Zukunft (verschöbe die Fälligkeit)
    const checklist: Record<string, CheckResult> = {};
    for (const item of CHECKLIST) checklist[item.id] = s(v[`chk_${item.id}`]) as CheckResult;
    // Jeder Punkt auf „Mangel“ wird mit der Kontrolle als offener Mangel gespeichert, sonst wäre danach alles grün
    await buero.speichern({
      versuch,
      eingabe: v,
      punkte: CHECKLIST.filter((c) => checklist[c.id] === 'defect'),
      einheiten: async () => (await fetchEquipment(client, s(v.playground_id))).filter((u) => !u.retired).map((u) => ({ value: u.id, label: u.name })),
      pruefung: (id) =>
        addInspection(client, org.org.id, session.user.id, {
          id,
          playground_id: s(v.playground_id),
          type: s(v.type) as InspectionType,
          started_at: started,
          checklist,
          notes: orNull(v.notes),
          inspector_name: orNull(v.inspector_name),
        }),
      maengel: (inspectionId, liste) =>
        addDefects(
          client,
          org.org.id,
          session.user.id,
          liste.map((m) => ({
            id: m.id,
            inspection_id: inspectionId,
            playground_id: s(v.playground_id),
            equipment_id: m.einheit,
            title: m.title,
            description: m.description,
            severity: m.severity as Defect['severity'],
            equipment_blocked: m.blocked,
            reporter_name: orNull(v.inspector_name),
          })),
        ),
    });
    inspState.reload();
  }

  /** Excel-Liste: alle Kontrollen im gewählten Zeitraum und Filter (auch über 500), Summen je Spielplatz, Stornos getrennt. */
  async function exportExcel() {
    if (!org) throw new Error('Betrieb nicht geladen.');
    const period = checkPeriod(from, to);
    const [inspections, sites] = await Promise.all([
      fetchInspectionsAll(client, {
        siteId: playgroundId || undefined,
        type: (type || undefined) as InspectionType | undefined,
        from: parseLocalDate(period.from),
        to: parseLocalDate(period.to),
      }),
      pgsState.data ?? fetchPlaygrounds(client),
    ]);
    // Orts-Modus: Kontrollen hängen am Spielplatz, nicht am einzelnen Gerät — keine Geräteliste nötig
    await saveInspections({ org: org.org, sites, units: [], inspections, period, siteId: playgroundId || null, type: type || null });
  }

  async function onCancel(v: FormValues) {
    if (!canceling) throw new Error('Keine Kontrolle gewählt');
    await cancelInspection(client, canceling.id, s(v.reason));
    inspState.reload();
  }

  return (
    <>
      <div className="section-head">
        <h1 style={{ margin: 0 }}>Kontrollen</h1>
        <div className="spacer" />
        <button className="btn" onClick={() => setAdding(true)}>
          ＋ Kontrolle erfassen
        </button>
      </div>
      <p className="muted" style={{ marginTop: -6 }}>
        Kontrollbuch — jeder Eintrag bleibt unveränderlich, Stornos sind
        gekennzeichnet.
      </p>

      {adding && (
        <FormDialog
          title="Kontrolle erfassen"
          submitLabel="Kontrolle speichern"
          onClose={() => setAdding(false)}
          onSave={onAdd}
          fields={[
            {
              key: 'playground_id',
              label: 'Spielplatz',
              kind: 'select',
              required: true,
              options: (pgsState.data ?? []).map((p) => ({ value: p.id, label: p.name })),
            },
            {
              key: 'type',
              label: 'Kontrollart',
              kind: 'select',
              required: true,
              options: (Object.keys(INSPECTION_LABELS) as InspectionType[]).map((t) => ({
                value: t,
                label: INSPECTION_LABELS[t],
              })),
            },
            { key: 'started_at', label: 'Zeitpunkt', kind: 'datetime', required: true },
            { key: 'inspector_name', label: 'Kontrolliert von' },
            ...CHECKLIST.map((item) => ({
              key: `chk_${item.id}`,
              label: item.label,
              kind: 'select' as const,
              required: true,
              options: CHECK_OPTIONS,
            })),
            { key: 'notes', label: 'Notizen', kind: 'textarea' },
          ]}
          initial={{
            started_at: localFromIso(new Date().toISOString()),
            type: 'visual',
            ...Object.fromEntries(CHECKLIST.map((item) => [`chk_${item.id}`, 'ok'])),
          }}
        />
      )}

      {buero.dialog}

      <div className="card" style={{ marginBottom: 16 }}>
        <div className="row" style={{ alignItems: 'flex-end' }}>
          <label className="field" style={{ flex: 2, minWidth: 200, marginBottom: 0 }}>
            Spielplatz
            <select
              value={playgroundId}
              onChange={(e) => setPlaygroundId(e.target.value)}
            >
              <option value="">Alle Spielplätze</option>
              {(pgsState.data ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field" style={{ flex: 1, minWidth: 180, marginBottom: 0 }}>
            Kontrollart
            <select value={type} onChange={(e) => setType(e.target.value)}>
              <option value="">Alle Kontrollarten</option>
              {(Object.keys(INSPECTION_LABELS) as InspectionType[]).map((t) => (
                <option key={t} value={t}>
                  {INSPECTION_LABELS[t]}
                </option>
              ))}
            </select>
          </label>
          <label className="field" style={{ flex: 1, minWidth: 150, marginBottom: 0 }}>
            Von
            <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </label>
          <label className="field" style={{ flex: 1, minWidth: 150, marginBottom: 0 }}>
            Bis
            <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </label>
          <ExcelButton
            onExport={exportExcel}
            title="Alle Kontrollen im gewählten Zeitraum als Excel-Datei — mit Summen je Spielplatz, Stornos getrennt"
          />
        </div>
      </div>

      <LoadGuard state={inspState}>
        {(inspections) => {
          const names = playgroundNameMap(pgsState.data ?? []);
          return inspections.length === 0 ? (
            <div className="card empty">Keine Kontrollen im gewählten Zeitraum.</div>
          ) : (
            <>
              <p className="muted small">
                {inspections.length} Kontrollen
                {/* Liste lädt höchstens die neuesten 500 (fetch…-Standardlimit) — dann Hinweis statt still gekürzt. */}
                {inspections.length >= 500 ? ' — nur die neuesten 500 angezeigt, bitte den Zeitraum eingrenzen' : ''}
              </p>
              <div className="table-wrap pruef-liste">
                <table>
                  <thead>
                    <tr>
                      <th>Zeitpunkt</th>
                      <th>Spielplatz</th>
                      <th>Kontrollart</th>
                      <th className="st">Ergebnis</th>
                      <th>Kontrolliert von</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {inspections.map((i) => (
                      <tr key={i.id}>
                        <td>
                          <Link to={i.id}>{fmtDateTime(i.started_at)}</Link>
                        </td>
                        <td className="wrap">{names.get(i.playground_id) ?? '—'}</td>
                        <td>
                          <InspectionBadge type={i.type} canceled={i.canceled} />
                        </td>
                        <td className="wrap eng">
                          <Ergebnis text={checklistSummary(i.checklist)} storniert={i.canceled} />
                        </td>
                        <td className="muted">{i.inspector_name ?? '—'}</td>
                        <td>
                          {!i.canceled && (
                            <button
                              className="btn ghost small"
                              onClick={() => setCanceling(i)}
                            >
                              Stornieren
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          );
        }}
      </LoadGuard>

      {canceling && (
        <FormDialog
          title={`Kontrolle stornieren — ${fmtDateTime(canceling.started_at)}`}
          submitLabel="Stornieren"
          onClose={() => setCanceling(null)}
          onSave={onCancel}
          fields={[
            {
              key: 'reason',
              label: 'Storno-Grund',
              kind: 'textarea',
              required: true,
              hint: 'Die Kontrolle bleibt im Kontrollbuch sichtbar und wird nur gekennzeichnet',
            },
          ]}
        />
      )}
    </>
  );
}
