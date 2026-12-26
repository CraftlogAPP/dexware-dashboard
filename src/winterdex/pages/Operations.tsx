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
import { operationCsv, operationSheets, periodLabel, type OperationExportInput, exportZone } from '../exportLists';
import { ladeWetterMitFrist, wetterFuerBericht } from '../wetterBeleg';
import { ActionBadge, LoadGuard, useAsync, useLiveRefresh } from '../../components/ui';
import {
  FormDialog,
  isoFromLocal,
  localFromIso,
  orNull,
  s,
  type FormValues,
} from '../../components/form';
import { einmalAnlegen, type Versuch } from '../../lib/einmal';
import { fmtDateTime, parseLocalDate, toInputDate } from '../../lib/format';
import { gritLabel, propertyNameMap, quelleListe, weatherLabel } from '../labels';
import { streuFreitextSpeichern } from '../streuUS';
import { ACTION_LABELS, AUSFUEHRUNG_HILFE, AUSFUEHRUNG_LABELS, AUSFUEHRUNGEN, ausfuehrungText, leseAusfuehrung, type Operation, type OperationAction } from '../types';
import { nachtragBeispiel } from '../streumittel';
import { useStreumittelAus } from '../einsatz/useStreumittel';
import { $t, $tj } from '../../i18n/index.ts';
import '../../i18n/de/wd-pages.ts';

export function Operations() {
  const { client, session, app } = useAppAuth();
  const { data: org } = useOrg();
  const [adding, setAdding] = useState(false);
  // eine Kennung je geöffnetem Formular: „Speichern“ nach verlorener Antwort nochmal = derselbe Einsatz, nicht doppelt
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

  async function onAdd(v: FormValues, versuch: Versuch) {
    if (!org || !session) throw new Error($t('wd.pages.Operations.keinBetriebGeladen'));
    const started = isoFromLocal(v.started_at);
    if (!started) throw new Error($t('wd.pages.Operations.bitteEinenGueltigenZeitpunkt'));
    // Einsätze sind danach unveränderlich — offensichtliche Tippfehler vorher abfangen
    if (Date.parse(started) > Date.now() + 5 * 60 * 1000) throw new Error($t('wd.pages.Operations.derBeginnLiegtIn'));
    const ended = isoFromLocal(v.ended_at);
    if (ended && Date.parse(ended) < Date.parse(started)) throw new Error($t('wd.pages.Operations.dasEndeLiegtVor'));
    try {
      const eingabe = {
        property_id: s(v.property_id),
        started_at: started,
        ended_at: isoFromLocal(v.ended_at),
        action: s(v.action) as OperationAction,
        grit_material: orNull(v.grit_material),
        grit_amount: streuFreitextSpeichern(orNull(v.grit_amount)), // USA: „20 lb“ → metrisch gespeichert (streuUS.ts)
        notes: orNull(v.notes),
        performer_name: orNull(v.performer_name),
        ausfuehrung: leseAusfuehrung(v.ausfuehrung),
      };
      // Einsätze sind unveränderlich: Kam der erste Versuch doch an und wurde danach etwas geändert, sagt das der Fehler
      await einmalAnlegen(client, 'operation', versuch, eingabe, (id) => addOperation(client, org.org.id, session.user.id, { ...eingabe, id }));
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
    if (!org) throw new Error($t('wd.pages.Operations.betriebNichtGeladen'));
    const period = checkPeriod(from, to);
    await requirePro(client);
    const [ops, properties] = await Promise.all([
      fetchOperationsAll(client, { propertyId: propertyId || undefined, from: parseLocalDate(from), to: parseLocalDate(to) }),
      propsState.data ?? fetchProperties(client),
    ]);
    if (ops.length === 0) throw new ExportNotice($t('wd.pages.Operations.imGewaehltenZeitraumGibt'));
    const one = propertyId ? properties.find((p) => p.id === propertyId)?.name : undefined;
    // Wetterverlauf je Einsatz (Kurzsatz + Wetter-Prüfcode), höchstens 20 s — die Liste entsteht immer
    const wetter = wetterFuerBericht(await ladeWetterMitFrist(client, 'operation', ops.map((o) => o.id), org.org.id, 20000));
    return {
      input: { org: org.org, properties, ops, period, propertyId: propertyId || null, wetter },
      name: `WinterDex_Einsaetze_${one ? `${one}_` : ''}${period.from}_bis_${period.to}`,
    };
  }

  /** Excel-Liste zum Abrechnen: Einzelliste, Summen je Objekt (Objekteinsätze, Stunden je Maßnahme, Hand/Gerät/Fahrzeug), je Mitarbeiter, Streumittel, Stornos getrennt. */
  async function exportExcel() {
    const { input, name } = await exportDaten();
    await saveSheets(name, $t('wd.pages.Operations.winterdexEinsatzliste', { periodLabel: periodLabel(input.period) }), operationSheets(input), exportZone(input.org));
  }

  /** Dieselbe Einzelliste als CSV (Semikolon, Dezimalkomma, UTF-8) — für Lohn- und Rechnungsprogramme. */
  async function exportCsv() {
    const { input, name } = await exportDaten();
    saveCsv(name, operationCsv(input));
    // In der Tabelle ist kein Platz für einen Hinweis (Excel hat dafür das Info-Blatt): Er steht neben dem Knopf
    if (input.wetter === 'fehler') throw new ExportNotice($t('wd.pages.Operations.csvOhneWetter'));
  }

  async function onCancel(v: FormValues) {
    if (!canceling) throw new Error($t('wd.pages.Operations.keinEinsatzGewaehlt'));
    await cancelOperation(client, canceling.id, s(v.reason));
    opsState.reload();
  }

  return (
    <>
      <div className="section-head">
        <h1 style={{ margin: 0 }}>{$t('wd.pages.Operations.einsaetze')}</h1>
        <div className="spacer" />
        {canBackfill && (
          <button
            className="btn"
            onClick={() => setAdding(true)}
          >
            {$t('wd.pages.Operations.einsatzNachtragen')}
          </button>
        )}
      </div>
      <p className="muted" style={{ marginTop: -6 }}>
        {$t('wd.pages.Operations.protokollJederEintragBleibt')}
      </p>

      {gratis && (
        <GratisFehler
          art={gratis.art}
          zielId={gratis.propertyId}
          aboUrl={aboUrl}
          zusatz={$t('wd.pages.Operations.derNachgetrageneEinsatzWurde')}
          onGewaehlt={() => setGratis(null)}
        />
      )}

      {adding && canBackfill && (
        <FormDialog
          title={$t('wd.pages.Operations.einsatzNachtragen2')}
          submitLabel={$t('wd.pages.Operations.einsatzSpeichern')}
          onClose={() => setAdding(false)}
          onSave={onAdd}
          fields={[
            {
              key: 'property_id',
              label: $t('wd.pages.Operations.objekt'),
              kind: 'select',
              required: true,
              options: (propsState.data ?? []).map((p) => ({ value: p.id, label: p.name })),
            },
            {
              key: 'started_at',
              label: $t('wd.pages.Operations.beginn'),
              kind: 'datetime',
              required: true,
              hint: $t('wd.pages.Operations.nachgetrageneEinsaetzeHabenKeine'),
            },
            { key: 'ended_at', label: $t('wd.pages.Operations.ende'), kind: 'datetime' },
            {
              key: 'action',
              label: $t('wd.pages.Operations.massnahme'),
              kind: 'select',
              required: true,
              options: (Object.keys(ACTION_LABELS) as OperationAction[]).map((a) => ({
                value: a,
                label: ACTION_LABELS[a],
              })),
            },
            { key: 'grit_material', label: $t('wd.pages.Operations.streumittel'), placeholder: nachtragBeispiel(streumittelAus) },
            { key: 'grit_amount', label: $t('wd.pages.Operations.streumenge'), placeholder: $t('wd.pages.Operations.zBStreumenge') },
            ...(ausfAbfragen === true && ausfState.data === true
              ? [
                  {
                    key: 'ausfuehrung',
                    label: $t('wd.pages.Operations.ausfuehrung'),
                    kind: 'select' as const,
                    options: AUSFUEHRUNGEN.map((a) => ({ value: a, label: AUSFUEHRUNG_LABELS[a] })),
                    hint: AUSFUEHRUNG_HILFE,
                  },
                ]
              : []),
            { key: 'performer_name', label: $t('wd.pages.Operations.durchgefuehrtVon') },
            { key: 'notes', label: $t('wd.pages.Operations.notizen'), kind: 'textarea' },
          ]}
          initial={{ started_at: localFromIso(new Date().toISOString()) }}
        />
      )}

      <div className="card" style={{ marginBottom: 16 }}>
        <div className="row" style={{ alignItems: 'flex-end' }}>
          <label className="field" style={{ flex: 2, minWidth: 200, marginBottom: 0 }}>
            {$t('wd.pages.Operations.objekt')}
            <select value={propertyId} onChange={(e) => setPropertyId(e.target.value)}>
              <option value="">{$t('wd.pages.Operations.alleObjekte')}</option>
              {(propsState.data ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field" style={{ flex: 1, minWidth: 150, marginBottom: 0 }}>
            {$t('wd.pages.Operations.von')}
            <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </label>
          <label className="field" style={{ flex: 1, minWidth: 150, marginBottom: 0 }}>
            {$t('wd.pages.Operations.bis')}
            <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </label>
          <ExcelButton
            onExport={exportExcel}
            title={$t('wd.pages.Operations.alleEinsaetzeImGewaehlten')}
          />
          <ExcelButton
            art="csv"
            onExport={exportCsv}
            title={$t('wd.pages.Operations.dieselbeEinsatzlisteAlsCsv')}
          />
        </div>
      </div>

      <LoadGuard state={opsState}>
        {(ops) => {
          const names = propertyNameMap(propsState.data ?? []);
          return ops.length === 0 ? (
            <div className="card empty">{$t('wd.pages.Operations.keineEinsaetzeImGewaehlten')}</div>
          ) : (
            <>
              <p className="muted small">
                {$tj('wd.pages.Operations.einsaetze2', { length: ops.length })}
                {/* Liste lädt höchstens die neuesten 500 (fetch…-Standardlimit) — dann Hinweis statt still gekürzt. */}
                {ops.length >= 500 ? $t('wd.pages.Operations.nurDieNeuesten500') : ''}
              </p>
              <div className="table-wrap karten-kurz">
                <table>
                  <thead>
                    <tr>
                      <th>{$t('wd.pages.Operations.zeitpunkt')}</th>
                      <th className="titel">{$t('wd.pages.Operations.objekt')}</th>
                      <th className="st">{$t('wd.pages.Operations.massnahme')}</th>
                      <th>{$t('wd.pages.Operations.streumittel')}</th>
                      <th>{$t('wd.pages.Operations.wetterArchiviert')}</th>
                      <th>{$t('wd.pages.Operations.dokumentiertVon')}</th>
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
                              <span className="badge amber" title={$t('wd.pages.Operations.ohneGpsStempelMehr')}>
                                {$t('wd.pages.Operations.nachgetragen')}
                              </span>
                            </>
                          )}
                        </td>
                        <td className="wrap eng">{names.get(op.property_id) ?? '—'}</td>
                        <td>
                          <ActionBadge action={op.action} canceled={op.canceled} />
                          {ausfuehrungText(op.ausfuehrung) && <div className="muted small">{ausfuehrungText(op.ausfuehrung)}</div>}
                        </td>
                        <td className="muted">
                          {gritLabel(op.grit_material, op.grit_amount)}
                        </td>
                        <td className="wrap eng muted">{weatherLabel(op.weather)}</td>
                        <td className="muted">{op.performer_name ?? '—'}</td>
                        <td>
                          {!op.canceled && org?.role === 'owner' && (
                            <button
                              className="btn ghost small"
                              onClick={() => setCanceling(op)}
                            >
                              {$t('wd.pages.Operations.stornieren')}
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {quelleListe(ops.map((op) => op.weather), org?.org.land) && <p className="muted small">{quelleListe(ops.map((op) => op.weather), org?.org.land)}</p>}
            </>
          );
        }}
      </LoadGuard>

      {canceling && (
        <FormDialog
          title={$t('wd.pages.Operations.einsatzStornieren', { fmtDateTime: fmtDateTime(canceling.started_at) })}
          submitLabel={$t('wd.pages.Operations.stornieren')}
          onClose={() => setCanceling(null)}
          onSave={onCancel}
          fields={[
            {
              key: 'reason',
              label: $t('wd.pages.Operations.stornoGrund'),
              kind: 'textarea',
              required: true,
              hint: $t('wd.pages.Operations.derEinsatzBleibtIm'),
            },
          ]}
        />
      )}
    </>
  );
}
