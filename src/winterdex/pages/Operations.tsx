import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { GratisFehler } from '../GratisHinweise';
import { gratisArt, type GratisArt } from '../gratisLage';
import { useAppAuth } from '../../auth/AppAuthContext';
import { useOrg } from '../../components/OrgContext';
import { useAusfuehrungAbfragen } from '../einsatz/useAusfuehrungAbfragen';
import { isOwnerOrAdmin } from '../../lib/orgApi';
import { addOperation, ausfuehrungSpalte, cancelOperation, fetchOperations, fetchOperationsAll, fetchProperties } from '../api';
import { ExcelButton } from '../../components/ExcelButton';
import { ExportNotice } from '../../lib/xlsx';
import { checkPeriod, requirePro, saveCsv, saveSheets } from '../exportActions';
import { operationCsv, operationSheets, periodLabel, type OperationExportInput } from '../exportLists';
import { ladeWetterMitFrist, wetterMap } from '../wetterBeleg';
import { ActionBadge, LoadGuard, useAsync, useLiveRefresh } from '../../components/ui';
import {
  FormDialog,
  isoFromLocal,
  localFromIso,
  orNull,
  s,
  type FormValues,
} from '../../components/form';
import { fmtDateTime, parseLocalDate, toInputDate } from '../../lib/format';
import { gritLabel, propertyNameMap, quelleFuer, weatherLabel } from '../labels';
import { ACTION_LABELS, AUSFUEHRUNG_LABELS, AUSFUEHRUNGEN, ausfuehrungText, leseAusfuehrung, type Operation, type OperationAction } from '../types';
import { nachtragBeispiel } from '../streumittel';
import { useStreumittelAus } from '../einsatz/useStreumittel';

export function Operations() {
  const { client, session, app } = useAppAuth();
  const { data: org } = useOrg();
  const [adding, setAdding] = useState(false);
  // eine Kennung je geöffnetem Formular: „Speichern“ nach verlorener Antwort nochmal = derselbe Einsatz, nicht doppelt
  const [neuId, setNeuId] = useState<string | null>(null);
  // Gratis nach Ablauf von Pro: Ablehnung des Servers → Auswahl/Tausch bzw. Pro statt Formular-Fehler
  const [gratis, setGratis] = useState<{ art: GratisArt; propertyId: string } | null>(null);
  const { pathname } = useLocation();
  const aboUrl = pathname.includes('/aussendienst') ? `/app/${app.id}/aussendienst/abo` : `/app/${app.id}/abo`;
  const [canceling, setCanceling] = useState<Operation | null>(null);
  const [propertyId, setPropertyId] = useState('');
  const [from, setFrom] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return toInputDate(d);
  });
  const [to, setTo] = useState(() => toInputDate(new Date()));
  // „Einsatz nachtragen“ (ohne GPS, Fotos, Wetter, freie Uhrzeit) nur für Inhaber/Verwalter — in der App gibt es das
  // nicht, und für Mitarbeiter wäre es im Außendienst neben „Einsatz erfassen“ verwechselbar (Feldtest 24.11.)
  const canBackfill = isOwnerOrAdmin(org?.role);
  // Platzhalter beim Nachtragen nennt nur Streumittel, die der Betrieb nicht ausgeblendet hat (Team-Seite)
  const streumittelAus = useStreumittelAus();

  // Objektliste ändert sich durch Filter nicht — einmal laden, nicht pro Filterwechsel.
  const propsState = useAsync(() => fetchProperties(client), [client]);
  // Feld „Ausführung“ beim Nachtragen nur, wenn der Betrieb danach fragt (Team-Seite → Erfassung beim Einsatz) und die
  // Datenbank die Spalte hat (NACHTRAG-AUSFUEHRUNG-2026-12-03)
  const ausfAbfragen = useAusfuehrungAbfragen();
  const ausfState = useAsync(() => ausfuehrungSpalte(client), [client]);

  const opsState = useAsync<Operation[]>(
    () =>
      fetchOperations(client, {
        propertyId: propertyId || undefined,
        from: from ? parseLocalDate(from) : undefined,
        to: to ? parseLocalDate(to) : undefined,
      }),
    [client, propertyId, from, to],
  );
  useLiveRefresh([opsState.refresh]);

  async function onAdd(v: FormValues) {
    if (!org || !session) throw new Error('Kein Betrieb geladen');
    const started = isoFromLocal(v.started_at);
    if (!started) throw new Error('Bitte einen gültigen Zeitpunkt angeben');
    // Einsätze sind danach unveränderlich — offensichtliche Tippfehler vorher abfangen
    if (Date.parse(started) > Date.now() + 5 * 60 * 1000) throw new Error('Der Beginn liegt in der Zukunft. Nachgetragen werden nur erledigte Einsätze.');
    const ended = isoFromLocal(v.ended_at);
    if (ended && Date.parse(ended) < Date.parse(started)) throw new Error('Das Ende liegt vor dem Beginn — bitte die Zeiten prüfen.');
    try {
      await addOperation(client, org.org.id, session.user.id, {
        property_id: s(v.property_id),
        started_at: started,
        ended_at: isoFromLocal(v.ended_at),
        action: s(v.action) as OperationAction,
        grit_material: orNull(v.grit_material),
        grit_amount: orNull(v.grit_amount),
        notes: orNull(v.notes),
        performer_name: orNull(v.performer_name),
        ausfuehrung: leseAusfuehrung(v.ausfuehrung),
        id: neuId ?? undefined,
      });
    } catch (e) {
      const art = gratisArt(e);
      if (!art) throw e;
      setGratis({ art, propertyId: s(v.property_id) }); // Formular schließt, Hinweis mit Auswahl erscheint oben
      return;
    }
    setGratis(null);
    opsState.reload();
  }

  /** Daten für Excel und CSV: alle Einsätze im gewählten Zeitraum (auch über 500) — Pro wie bisher (Server-Auskunft). */
  async function exportDaten(): Promise<{ input: OperationExportInput; name: string }> {
    if (!org) throw new Error('Betrieb nicht geladen.');
    const period = checkPeriod(from, to);
    await requirePro(client);
    const [ops, properties] = await Promise.all([
      fetchOperationsAll(client, { propertyId: propertyId || undefined, from: parseLocalDate(from), to: parseLocalDate(to) }),
      propsState.data ?? fetchProperties(client),
    ]);
    if (ops.length === 0) throw new ExportNotice('Im gewählten Zeitraum gibt es keine Einsätze.');
    const one = propertyId ? properties.find((p) => p.id === propertyId)?.name : undefined;
    // Wetterverlauf je Einsatz (Kurzsatz + Wetter-Prüfcode), höchstens 20 s — die Liste entsteht immer
    const wetter = wetterMap(await ladeWetterMitFrist(client, 'operation', ops.map((o) => o.id), 20000));
    return {
      input: { org: org.org, properties, ops, period, propertyId: propertyId || null, wetter },
      name: `WinterDex_Einsaetze_${one ? `${one}_` : ''}${period.from}_bis_${period.to}`,
    };
  }

  /** Excel-Liste zum Abrechnen: Einzelliste, Summen je Objekt (Stunden je Maßnahme, Hand/Maschine), Streumittel, Stornos getrennt. */
  async function exportExcel() {
    const { input, name } = await exportDaten();
    await saveSheets(name, `WinterDex Einsatzliste ${periodLabel(input.period)}`, operationSheets(input));
  }

  /** Dieselbe Einzelliste als CSV (Semikolon, Dezimalkomma, UTF-8) — für Lohn- und Rechnungsprogramme. */
  async function exportCsv() {
    const { input, name } = await exportDaten();
    saveCsv(name, operationCsv(input));
  }

  async function onCancel(v: FormValues) {
    if (!canceling) throw new Error('Kein Einsatz gewählt');
    await cancelOperation(client, canceling.id, s(v.reason));
    opsState.reload();
  }

  return (
    <>
      <div className="section-head">
        <h1 style={{ margin: 0 }}>Einsätze</h1>
        <div className="spacer" />
        {canBackfill && (
          <button
            className="btn"
            onClick={() => {
              setNeuId(crypto.randomUUID());
              setAdding(true);
            }}
          >
            ＋ Einsatz nachtragen
          </button>
        )}
      </div>
      <p className="muted" style={{ marginTop: -6 }}>
        Protokoll — jeder Eintrag bleibt unveränderlich, Stornos sind
        gekennzeichnet.
      </p>

      {gratis && (
        <GratisFehler
          art={gratis.art}
          zielId={gratis.propertyId}
          aboUrl={aboUrl}
          zusatz="Der nachgetragene Einsatz wurde nicht gespeichert — nach der Auswahl (oder mit Pro) bitte erneut nachtragen."
          onGewaehlt={() => setGratis(null)}
        />
      )}

      {adding && canBackfill && (
        <FormDialog
          title="Einsatz nachtragen"
          submitLabel="Einsatz speichern"
          onClose={() => setAdding(false)}
          onSave={onAdd}
          fields={[
            {
              key: 'property_id',
              label: 'Objekt',
              kind: 'select',
              required: true,
              options: (propsState.data ?? []).map((p) => ({ value: p.id, label: p.name })),
            },
            {
              key: 'started_at',
              label: 'Beginn',
              kind: 'datetime',
              required: true,
              hint: 'Nachgetragene Einsätze haben keinen GPS-Stempel, keine Fotos und kein Wetter — der Nachweis weist sie so aus.',
            },
            { key: 'ended_at', label: 'Ende', kind: 'datetime' },
            {
              key: 'action',
              label: 'Maßnahme',
              kind: 'select',
              required: true,
              options: (Object.keys(ACTION_LABELS) as OperationAction[]).map((a) => ({
                value: a,
                label: ACTION_LABELS[a],
              })),
            },
            { key: 'grit_material', label: 'Streumittel', placeholder: nachtragBeispiel(streumittelAus) },
            { key: 'grit_amount', label: 'Streumenge', placeholder: 'z. B. 20 kg' },
            ...(ausfAbfragen === true && ausfState.data === true
              ? [
                  {
                    key: 'ausfuehrung',
                    label: 'Ausführung',
                    kind: 'select' as const,
                    options: AUSFUEHRUNGEN.map((a) => ({ value: a, label: AUSFUEHRUNG_LABELS[a] })),
                    hint: 'Beides gemacht? Dann zwei Einsätze nachtragen – einen für Hand, einen für Maschine.',
                  },
                ]
              : []),
            { key: 'performer_name', label: 'Durchgeführt von' },
            { key: 'notes', label: 'Notizen', kind: 'textarea' },
          ]}
          initial={{ started_at: localFromIso(new Date().toISOString()) }}
        />
      )}

      <div className="card" style={{ marginBottom: 16 }}>
        <div className="row" style={{ alignItems: 'flex-end' }}>
          <label className="field" style={{ flex: 2, minWidth: 200, marginBottom: 0 }}>
            Objekt
            <select value={propertyId} onChange={(e) => setPropertyId(e.target.value)}>
              <option value="">Alle Objekte</option>
              {(propsState.data ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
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
            title="Alle Einsätze im gewählten Zeitraum als Excel-Datei: zum Abrechnen, mit Summen je Objekt (Pro)"
          />
          <ExcelButton
            art="csv"
            onExport={exportCsv}
            title="Dieselbe Einsatzliste als CSV-Datei (Semikolon, Dezimalkomma) — zum Einlesen in Lohn- oder Rechnungsprogramme (Pro)"
          />
        </div>
      </div>

      <LoadGuard state={opsState}>
        {(ops) => {
          const names = propertyNameMap(propsState.data ?? []);
          return ops.length === 0 ? (
            <div className="card empty">Keine Einsätze im gewählten Zeitraum.</div>
          ) : (
            <>
              <p className="muted small">
                {ops.length} Einsätze
                {/* Liste lädt höchstens die neuesten 500 (fetch…-Standardlimit) — dann Hinweis statt still gekürzt. */}
                {ops.length >= 500 ? ' — nur die neuesten 500 angezeigt, bitte den Zeitraum eingrenzen' : ''}
              </p>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Zeitpunkt</th>
                      <th>Objekt</th>
                      <th>Maßnahme</th>
                      <th>Streumittel</th>
                      <th>Wetter (archiviert)</th>
                      <th>Dokumentiert von</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {ops.map((op) => (
                      <tr key={op.id}>
                        <td>
                          <Link to={op.id}>{fmtDateTime(op.started_at)}</Link>
                          {op.nachgetragen && (
                            <>
                              {' '}
                              <span className="badge amber" title="Ohne GPS-Stempel, mehr als 15 Minuten nach dem Ende beim Server eingegangen">
                                nachgetragen
                              </span>
                            </>
                          )}
                        </td>
                        <td className="wrap">{names.get(op.property_id) ?? '—'}</td>
                        <td>
                          <ActionBadge action={op.action} canceled={op.canceled} />
                          {ausfuehrungText(op.ausfuehrung) && <div className="muted small">{ausfuehrungText(op.ausfuehrung)}</div>}
                        </td>
                        <td className="muted">
                          {gritLabel(op.grit_material, op.grit_amount)}
                        </td>
                        <td className="muted">{weatherLabel(op.weather)}</td>
                        <td className="muted">{op.performer_name ?? '—'}</td>
                        <td>
                          {!op.canceled && org?.role === 'owner' && (
                            <button
                              className="btn ghost small"
                              onClick={() => setCanceling(op)}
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
              <p className="muted small">{quelleFuer(ops.map((op) => op.weather))}</p>
            </>
          );
        }}
      </LoadGuard>

      {canceling && (
        <FormDialog
          title={`Einsatz stornieren — ${fmtDateTime(canceling.started_at)}`}
          submitLabel="Stornieren"
          onClose={() => setCanceling(null)}
          onSave={onCancel}
          fields={[
            {
              key: 'reason',
              label: 'Storno-Grund',
              kind: 'textarea',
              required: true,
              hint: 'Der Einsatz bleibt im Protokoll sichtbar und wird nur gekennzeichnet',
            },
          ]}
        />
      )}
    </>
  );
}
