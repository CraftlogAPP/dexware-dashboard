import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAppAuth } from '../../auth/AppAuthContext';
import { useOrg } from '../../components/OrgContext';
import { artName } from '../../pruefen/landTexte';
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
import {
  addDefects,
  addInspection,
  cancelInspection,
  fetchItems,
  fetchInspections,
  fetchInspectionsAll,
  fetchSites,
} from '../api';
import { saveInspections } from '../exportLists';
import { InspectionBadge } from '../badges';
import { checklistSummary, itemNameMap, siteNameMap } from '../labels';
import {
  CHECKLIST,
  INSPECTION_LABELS,
  lifespanExpired,
  type CheckResult,
  type Defect,
  type Inspection,
  type InspectionType,
} from '../types';
import { useBueroMaengel } from '../../pruefen/BueroMaengel';
import { pruefeZeitpunkt } from '../../pruefen/bueroPruefung';
import { GURTDEX_VOR_ORT } from '../vorOrt';
import { ablegereifVorbelegung } from '../formRegeln';
import { Ergebnis } from '../../pruefen/DashListen';

const CHECK_OPTIONS: { value: CheckResult; label: string }[] = [
  { value: 'ok', label: 'In Ordnung' },
  { value: 'defect', label: 'Mangel' },
  { value: 'na', label: 'Nicht zutreffend' },
];

export function Inspections() {
  const { client, session } = useAppAuth();
  const { data: org } = useOrg();
  const land = org?.org.land;
  const [adding, setAdding] = useState(false);
  const buero = useBueroMaengel(GURTDEX_VOR_ORT);
  // Ablegereife wie die App: je Artikel einmal „Ablegereife & Gebrauchsdauer“ auf Mangel vorbelegen
  const lifetimePrefill = useRef<string | null>(null);
  const [canceling, setCanceling] = useState<Inspection | null>(null);
  const [siteId, setSiteId] = useState('');
  const [type, setType] = useState('');
  const [from, setFrom] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return toInputDate(d);
  });
  const [to, setTo] = useState(() => toInputDate(new Date()));

  // Stammdaten (Standorte + PSA-Artikel) ändern sich durch Filter nicht — einmal laden.
  const baseState = useAsync(async () => {
    const [sites, items] = await Promise.all([
      fetchSites(client),
      fetchItems(client),
    ]);
    return { sites, items };
  }, [client]);

  const inspState = useAsync<Inspection[]>(
    () =>
      fetchInspections(client, {
        siteId: siteId || undefined,
        type: (type || undefined) as InspectionType | undefined,
        from: from ? parseLocalDate(from) : undefined,
        to: to ? parseLocalDate(to) : undefined,
      }),
    [client, siteId, type, from, to],
  );

  async function onAdd(v: FormValues, versuch: Versuch) {
    if (!org || !session) throw new Error('Kein Betrieb geladen');
    const itemId = s(v.item_id);
    const item = baseState.data?.items.find(
      (e) => e.id === itemId,
    );
    if (!item) throw new Error('Bitte einen PSA-Artikel wählen');
    const started = isoFromLocal(v.started_at);
    if (!started) throw new Error('Bitte einen gültigen Zeitpunkt angeben');
    pruefeZeitpunkt(started); // Büro-Nachtrag: nicht in der Zukunft (verschöbe die Fälligkeit)
    const checklist: Record<string, CheckResult> = {};
    for (const item of CHECKLIST) checklist[item.id] = s(v[`chk_${item.id}`]) as CheckResult;
    // Jeder Punkt auf „Mangel“ wird mit der Prüfung als offener Mangel gespeichert, sonst wäre danach alles grün
    await buero.speichern({
      versuch,
      eingabe: v,
      punkte: CHECKLIST.filter((c) => checklist[c.id] === 'defect'),
      pruefung: (id) =>
        addInspection(client, org.org.id, session.user.id, {
          id,
          site_id: item.site_id,
          item_id: item.id,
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
            site_id: item.site_id,
            item_id: item.id,
            title: m.title,
            description: m.description,
            severity: m.severity as Defect['severity'],
            item_blocked: m.blocked,
            reporter_name: orNull(v.inspector_name),
          })),
        ),
    });
    inspState.reload();
  }

  /** Excel-Liste: alle Prüfungen im gewählten Zeitraum und Filter (auch über 500), Summen je Standort, Stornos getrennt. */
  async function exportExcel() {
    if (!org) throw new Error('Betrieb nicht geladen.');
    const period = checkPeriod(from, to);
    const [inspections, base] = await Promise.all([
      fetchInspectionsAll(client, {
        siteId: siteId || undefined,
        type: (type || undefined) as InspectionType | undefined,
        from: parseLocalDate(period.from),
        to: parseLocalDate(period.to),
      }),
      baseState.data ??
        Promise.all([fetchSites(client), fetchItems(client)]).then(([sites, items]) => ({ sites, items })),
    ]);
    await saveInspections({
      org: org.org,
      sites: base.sites,
      units: base.items,
      inspections,
      period,
      siteId: siteId || null,
      type: type || null,
    });
  }

  async function onCancel(v: FormValues) {
    if (!canceling) throw new Error('Keine Prüfung gewählt');
    await cancelInspection(client, canceling.id, s(v.reason));
    inspState.reload();
  }

  const sites = baseState.data?.sites ?? [];
  const items = baseState.data?.items ?? [];

  return (
    <>
      <div className="section-head">
        <h1 style={{ margin: 0 }}>Prüfungen</h1>
        <div className="spacer" />
        <button
          className="btn"
          onClick={() => {
            lifetimePrefill.current = null;
            setAdding(true);
          }}
        >
          ＋ Prüfung erfassen
        </button>
      </div>
      <p className="muted" style={{ marginTop: -6 }}>
        Prüfprotokoll je PSA-Artikel — jeder Eintrag bleibt unveränderlich,
        Stornos sind gekennzeichnet.
      </p>

      {adding && (
        <FormDialog
          title="Prüfung erfassen"
          submitLabel="Prüfung speichern"
          onClose={() => setAdding(false)}
          onSave={onAdd}
          ableiten={(key, werte) => {
            if (key !== 'item_id') return null;
            const itemId = typeof werte.item_id === 'string' && werte.item_id ? werte.item_id : null;
            const gewaehlt = items.find((e) => e.id === itemId);
            const r = ablegereifVorbelegung(lifetimePrefill.current, itemId, !!gewaehlt && lifespanExpired(gewaehlt), String(werte.chk_lifetime ?? ''));
            lifetimePrefill.current = r.prefillId;
            return r.lifetime ? { chk_lifetime: r.lifetime } : null;
          }}
          fields={[
            {
              key: 'item_id',
              label: 'PSA-Artikel',
              kind: 'select',
              required: true,
              hint: 'Die Prüfung wird dem einzelnen Artikel zugeordnet — der Standort ergibt sich daraus.',
              options: items
                .filter((e) => !e.retired)
                .map((e) => {
                  const site = sites.find((st) => st.id === e.site_id);
                  const ablegereif = lifespanExpired(e) ? ' — ablegereif' : '';
                  return { value: e.id, label: `${site?.name ?? '?'} — ${e.name}${ablegereif}` };
                }),
            },
            {
              key: 'type',
              label: 'Prüfart',
              kind: 'select',
              required: true,
              options: (Object.keys(INSPECTION_LABELS) as InspectionType[]).map((t) => ({
                value: t,
                label: artName(GURTDEX_VOR_ORT, land, t, INSPECTION_LABELS[t]),
              })),
            },
            { key: 'started_at', label: 'Zeitpunkt', kind: 'datetime', required: true },
            { key: 'inspector_name', label: 'Geprüft von' },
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
            Standort
            <select value={siteId} onChange={(e) => setSiteId(e.target.value)}>
              <option value="">Alle Standorte</option>
              {sites.map((st) => (
                <option key={st.id} value={st.id}>
                  {st.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field" style={{ flex: 1, minWidth: 180, marginBottom: 0 }}>
            Prüfart
            <select value={type} onChange={(e) => setType(e.target.value)}>
              <option value="">Alle Prüfarten</option>
              {(Object.keys(INSPECTION_LABELS) as InspectionType[]).map((t) => (
                <option key={t} value={t}>
                  {artName(GURTDEX_VOR_ORT, land, t, INSPECTION_LABELS[t])}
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
            title="Alle Prüfungen im gewählten Zeitraum als Excel-Datei — mit Summen je Standort, Stornos getrennt"
          />
        </div>
      </div>

      <LoadGuard state={inspState}>
        {(inspections) => {
          const siteNames = siteNameMap(sites);
          const itemNames = itemNameMap(items);
          return inspections.length === 0 ? (
            <div className="card empty">Keine Prüfungen im gewählten Zeitraum.</div>
          ) : (
            <>
              <p className="muted small">
                {inspections.length} Prüfungen
                {/* Liste lädt höchstens die neuesten 500 (fetch…-Standardlimit) — dann Hinweis statt still gekürzt. */}
                {inspections.length >= 500 ? ' — nur die neuesten 500 angezeigt, bitte den Zeitraum eingrenzen' : ''}
              </p>
              <div className="table-wrap pruef-liste">
                <table>
                  <thead>
                    <tr>
                      <th>Zeitpunkt</th>
                      <th>Standort</th>
                      <th>Artikel</th>
                      <th>Prüfart</th>
                      <th className="st">Ergebnis</th>
                      <th>Geprüft von</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {inspections.map((i) => (
                      <tr key={i.id}>
                        <td>
                          <Link to={i.id}>{fmtDateTime(i.started_at)}</Link>
                        </td>
                        <td className="wrap">{siteNames.get(i.site_id) ?? '—'}</td>
                        <td className="wrap muted">
                          {itemNames.get(i.item_id) ?? '—'}
                        </td>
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
          title={`Prüfung stornieren — ${fmtDateTime(canceling.started_at)}`}
          submitLabel="Stornieren"
          onClose={() => setCanceling(null)}
          onSave={onCancel}
          fields={[
            {
              key: 'reason',
              label: 'Storno-Grund',
              kind: 'textarea',
              required: true,
              hint: 'Die Prüfung bleibt im Prüfprotokoll sichtbar und wird nur gekennzeichnet',
            },
          ]}
        />
      )}
    </>
  );
}
