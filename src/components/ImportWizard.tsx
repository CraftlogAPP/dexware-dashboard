// Einträge aus einer Excel-/CSV-Liste übernehmen — gemeinsame Oberfläche in drei Schritten (wie der WinterDex-Import):
// 1. Liste wählen oder einfügen · 2. Vorschau prüfen (Spalten zuordnen, Häkchen) · 3. Anlegen.
// Lesen der Liste: lib/tableImport.ts. Was angelegt wird und wie: der Adapter der App (z. B. pruefen/importUnits.ts).
import { useMemo, useRef, useState, type ChangeEvent, type ClipboardEvent, type DragEvent } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Download, FileUp, Upload } from 'lucide-react';
import { useUnsavedGuard } from './ui';
import {
  HEADER_SCAN,
  colLetter,
  detectFieldLayout,
  guessFieldMapping,
  offeneSpalten,
  readImportFile,
  tableFromPaste,
  type ImportAdapter,
  type ImportPlanRow,
  type ImportProgress,
  type ImportResult,
  type Mapping,
  type Table,
} from '../lib/tableImport';
import { $t, $tj, $gebiet } from '../i18n/index.ts';
import '../i18n/de/od-rahmen.ts';

const plural = (n: number, one: string, many: string) => `${n.toLocaleString($gebiet('de-DE'))} ${n === 1 ? one : many}`;

interface Loaded {
  table: Table;
  /** Dateiname oder „Eingefügte Tabelle“ */
  source: string;
  /** Titelzeilen über den Überschriften (weggelassen) */
  skipped: number;
}

/** Überschrift in einer anderen Sprache → deutsche (ObjektDex im Ausland, objektdex/importObjekte.ts); ohne: wie bisher */
type MitKopf = { kopf?: (ueberschrift: string) => string; mehrzahlImSatz?: string };

export function ImportWizard<P>({ adapter, done, onSaved }: { adapter: ImportAdapter<P> & MitKopf; done: { to: string; label: string }; onSaved: () => void }) {
  const { noun } = adapter;
  const kopf = adapter.kopf;
  // Mehrzahl im Satz („Die Objekte werden …“) — in manchen Sprachen eine andere Form als hinter einer Zahl („5 objektů“)
  const vieleImSatz = adapter.mehrzahlImSatz ?? noun.many;
  const fileRef = useRef<HTMLInputElement>(null);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  /** gewählte Datei — für ein anderes Tabellenblatt noch einmal gelesen */
  const [file, setFile] = useState<File | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [appliedPaste, setAppliedPaste] = useState('');
  const [drag, setDrag] = useState(false);
  const [hasHeader, setHasHeader] = useState(true);
  const [mapping, setMapping] = useState<Mapping>({});
  const [mapOpen, setMapOpen] = useState(false);
  const [choiceValue, setChoiceValue] = useState<string | null>(null);
  /** vom Nutzer geänderte Häkchen (sonst gilt: nur „neu“-Zeilen) */
  const [toggled, setToggled] = useState<Map<number, boolean>>(new Map());
  const [phase, setPhase] = useState<ImportProgress | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [runError, setRunError] = useState<string | null>(null);
  const [templateError, setTemplateError] = useState<string | null>(null);
  useUnsavedGuard(
    !!phase,
    $t('rahmen.components.ImportWizard.dieWerdenNochAngelegt', { many: vieleImSatz }),
  );

  const table = loaded?.table ?? null;
  const choice = table ? (adapter.choice?.(mapping) ?? null) : null;
  // gewählter Wert gilt, solange er zur Auswahl passt (sonst die Vorgabe)
  const choiceNow = choice ? (choiceValue !== null && choice.options.some((o) => o.value === choiceValue) ? choiceValue : choice.value) : '';
  const plan = useMemo(
    () => (table ? adapter.plan({ table, hasHeader, mapping, choice: choiceNow }) : null),
    [adapter, table, hasHeader, mapping, choiceNow],
  );
  const isSel = (r: ImportPlanRow<P>) => !!r.payload && (toggled.get(r.i) ?? r.status === 'ok');
  const selectedCount = plan ? plan.rows.filter(isSel).length : 0;
  const allowance = adapter.allowance;
  const limit = plan && adapter.limitFor ? adapter.limitFor(plan, new Set(plan.rows.filter(isSel).map((r) => r.i))) : null;
  const toCreate = limit ? limit.count : allowance === null ? selectedCount : Math.min(selectedCount, allowance);
  const limitMsg = limit?.text ?? (allowance !== null && selectedCount > allowance ? adapter.limitText(allowance) : null);
  const limited = !!limitMsg;

  function applyTable(t: Table, source: string) {
    // Überschriften in einer anderen Sprache (adapter.kopf): nur für die Erkennung auf Deutsch gelesen, die Tabelle bleibt
    const erkannt = kopf ? detectFieldLayout(adapter.fields, { ...t, rows: t.rows.map((r, i) => (i < HEADER_SCAN ? r.map(kopf) : r)) }, adapter.fallbackMapping) : null;
    const layout = erkannt ? { ...erkannt, table: erkannt.skipped ? { ...t, rows: t.rows.slice(erkannt.skipped), lines: t.lines.slice(erkannt.skipped) } : t } : detectFieldLayout(adapter.fields, t, adapter.fallbackMapping);
    setLoaded({ table: layout.table, source, skipped: layout.skipped });
    setHasHeader(layout.hasHeader);
    setMapping(layout.mapping);
    setMapOpen(adapter.required.some((k) => layout.mapping[k] === undefined) || !layout.hasHeader);
    setChoiceValue(null);
    setToggled(new Map());
    setResult(null);
    setRunError(null);
    setLoadError(null);
  }

  async function onFile(f: File | undefined, sheet = 0) {
    if (!f || phase) return;
    setLoadError(null);
    setReading(true);
    try {
      setFile(f);
      applyTable(await readImportFile(f, sheet), f.name);
      setPasteText('');
      setAppliedPaste('');
    } catch (e) {
      setLoaded(null);
      setLoadError(e instanceof Error ? e.message : String(e));
    } finally {
      setReading(false);
    }
  }

  function onPasteText(text: string) {
    if (!text.trim() || phase) return;
    setAppliedPaste(text);
    setFile(null);
    try {
      applyTable(tableFromPaste(text), $t('rahmen.components.ImportWizard.eingefuegteTabelle'));
    } catch (e) {
      setLoaded(null);
      setLoadError(e instanceof Error ? e.message : String(e));
    }
  }

  function setField(key: string, value: string) {
    setMapping((m) => {
      const next = { ...m };
      if (value === '') delete next[key];
      else {
        // eine Spalte gehört zu einem Feld
        for (const k of Object.keys(next)) if (next[k] === Number(value)) delete next[k];
        next[key] = Number(value);
      }
      return next;
    });
    setToggled(new Map());
  }

  function changeHeader(on: boolean) {
    if (!table) return;
    setHasHeader(on);
    setMapping(on ? guessFieldMapping(adapter.fields, (table.rows[0] ?? []).map((h) => (kopf ? kopf(h) : h))) : { ...(adapter.fallbackMapping ?? {}) });
    setToggled(new Map());
  }

  function toggle(r: ImportPlanRow<P>, on: boolean) {
    setToggled((t) => new Map(t).set(r.i, on));
  }

  /**
   * Kopf-Häkchen: gilt nur für neue Zeilen. „Schon vorhanden“ und „doppelt“ hakt man nur einzeln an — sonst legte ein
   * Klick beim zweiten Import alles Vorhandene doppelt an. Abwählen nimmt alle Häkchen weg.
   */
  function toggleAll(on: boolean) {
    if (!plan) return;
    setToggled((t) => {
      const next = new Map(t);
      for (const r of plan.rows) {
        if (!r.payload) continue;
        if (r.status === 'ok') next.set(r.i, on);
        else if (!on) next.set(r.i, false);
      }
      return next;
    });
  }

  async function run() {
    if (!plan || phase || toCreate === 0) return;
    setRunError(null);
    setResult(null);
    let created = 0;
    try {
      setPhase({ label: $t('rahmen.components.ImportWizard.wirdGeprueft'), done: 0, total: 0 });
      const res = await adapter.write(plan, new Set(plan.rows.filter(isSel).map((r) => r.i)), choiceNow, setPhase);
      created = res.created;
      setResult(res);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setRunError(msg);
    } finally {
      setPhase(null);
      // Angelegtes ist jetzt „schon vorhanden“ — eigene Häkchen zurücksetzen, damit nichts ein zweites Mal angehakt bleibt.
      if (created > 0) setToggled(new Map());
      onSaved();
    }
  }

  async function onTemplate() {
    setTemplateError(null);
    try {
      await adapter.template();
    } catch (e) {
      setTemplateError(e instanceof Error ? e.message : String(e));
    }
  }

  const header = table ? (hasHeader ? table.rows[0] : []) : [];
  const firstData = table ? table.rows[hasHeader ? 1 : 0] : undefined;
  const colCount = table ? Math.max(...table.rows.slice(0, 50).map((r) => r.length)) : 0;
  const mapped = adapter.fields.filter((f) => mapping[f.key] !== undefined);
  /** Spalten mit Inhalt, die nirgends hinkommen — vor dem Einlesen gesagt, nichts fällt still weg */
  const offen = table ? offeneSpalten(table, hasHeader, mapping).map((i) => header[i]?.trim() || $t('rahmen.components.ImportWizard.spalte', { colLetter: colLetter(i) })) : [];
  const missingRequired = adapter.fields.filter((f) => adapter.required.includes(f.key) && mapping[f.key] === undefined);
  const dataCount = table ? table.rows.length - (hasHeader ? 1 : 0) : 0;
  const newRows = plan ? plan.rows.filter((r) => r.status === 'ok') : [];
  const allOn = newRows.length > 0 && newRows.every(isSel);
  /** nach erfolgreichem Anlegen ist nichts mehr zu tun — dann kein grauer „0 … anlegen“-Knopf */
  const doneNothingLeft = !!result && result.created > 0 && toCreate === 0;

  return (
    <div className="wd-imp">
      <div className="section-head">
        <h2>{$t('rahmen.components.ImportWizard.t1ListeWaehlen')}</h2>
      </div>
      <div
        className={`card wd-imp-drop${drag ? ' drag' : ''}`}
        onDragOver={(e: DragEvent) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e: DragEvent) => {
          e.preventDefault();
          setDrag(false);
          void onFile(e.dataTransfer.files?.[0]);
        }}
      >
        <div className="row">
          <button type="button" className="btn" onClick={() => fileRef.current?.click()} disabled={!!phase || reading}>
            <FileUp className="i" aria-hidden /> {reading ? $t('rahmen.components.ImportWizard.wirdGelesen') : $t('rahmen.components.ImportWizard.excelOderCsvDatei')}
          </button>
          <button type="button" className="btn ghost" onClick={() => void onTemplate()}>
            <Download className="i" aria-hidden />{$t('rahmen.components.ImportWizard.vorlageHerunterladen')}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".xlsx,.csv,.txt,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
            hidden
            onChange={(e: ChangeEvent<HTMLInputElement>) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              void onFile(f);
            }}
          />
        </div>
        {templateError && <div className="error-box">{templateError}</div>}
        <label className="field wd-imp-paste">
          {$t('rahmen.components.ImportWizard.oderInExcelDie')}
          <textarea
            rows={3}
            value={pasteText}
            placeholder={$t('rahmen.components.ImportWizard.hierEinfuegen')}
            disabled={!!phase}
            onChange={(e) => setPasteText(e.target.value)}
            onPaste={(e: ClipboardEvent<HTMLTextAreaElement>) => {
              const text = e.clipboardData.getData('text/plain');
              if (!text) return;
              e.preventDefault();
              setPasteText(text);
              onPasteText(text);
            }}
          />
        </label>
        {pasteText.trim() && pasteText !== appliedPaste && (
          <button type="button" className="btn ghost small" onClick={() => onPasteText(pasteText)} disabled={!!phase}>
            {$t('rahmen.components.ImportWizard.eingefuegteTabelleUebernehmen')}
          </button>
        )}
        {loadError && <div className="error-box">{loadError}</div>}
        {loaded && table && (
          <div className="wd-imp-file">
            <p style={{ margin: '14px 0 6px' }}>
              <b>{loaded.source}</b> · {plural(dataCount, $t('rahmen.components.ImportWizard.zeile'), $t('rahmen.components.ImportWizard.zeilen'))}
              {table.sheet && <span className="muted">{$tj('rahmen.components.ImportWizard.tabellenblatt', { sheet: table.sheet })}</span>}
            </p>
            {table.sheets && table.sheets.length > 1 && file ? (
              <p className="small" style={{ margin: '0 0 6px' }}>
                <label>
                  {$tj('rahmen.components.ImportWizard.anderesTabellenblattLesen', { w: ' ' })}
                  <select value={table.sheetIndex ?? 0} onChange={(e) => void onFile(file, Number(e.target.value))} disabled={!!phase || reading}>
                    {table.sheets.map((n, i) => (
                      <option key={i} value={i}>
                        {n || $t('rahmen.components.ImportWizard.blatt', { w: i + 1 })}
                      </option>
                    ))}
                  </select>
                </label>{' '}
                <span className="muted">{$t('rahmen.components.ImportWizard.gelesenWirdImmerEin')}</span>
              </p>
            ) : (
              table.moreSheets && (
                <p className="small muted" style={{ margin: '0 0 6px' }}>
                  {$t('rahmen.components.ImportWizard.gelesenWirdNurDas')}
                </p>
              )
            )}
            {loaded.skipped > 0 && (
              <p className="small muted" style={{ margin: '0 0 6px' }}>
                {loaded.skipped === 1 ? $t('rahmen.components.ImportWizard.dieZeile') : $t('rahmen.components.ImportWizard.zeilen2', { skipped: loaded.skipped, '#': loaded.skipped })}{$tj('rahmen.components.ImportWizard.ueberDenUeberschriftenNicht', { w: ' ', w2: loaded.skipped === 1 ? $t('rahmen.components.ImportWizard.wird') : $t('rahmen.components.ImportWizard.werden', { '#': loaded.skipped }) })}
              </p>
            )}
            {table.ansi && <div className="info-box">{$t('rahmen.components.ImportWizard.bitteKurzPruefenOb')}</div>}
            <label className="wd-check">
              <input type="checkbox" checked={hasHeader} onChange={(e) => changeHeader(e.target.checked)} disabled={!!phase} />
              {$t('rahmen.components.ImportWizard.ersteZeileEnthaeltUeberschriften')}
            </label>
          </div>
        )}
      </div>

      {plan && table && dataCount === 0 && (
        <div className="info-box" style={{ marginTop: 12 }}>
          {$t('rahmen.components.ImportWizard.unterDenUeberschriftenStehen')}
        </div>
      )}

      {plan && table && dataCount > 0 && (
        <>
          <div className="section-head">
            <h2>{$t('rahmen.components.ImportWizard.t2Pruefen')}</h2>
          </div>
          <p className="wd-imp-summary">
            {$tj('rahmen.components.ImportWizard.neuErkannt', { plural: plural(plan.count.ok, noun.one, noun.many) })}
            {plan.count.skip > 0 && $t('rahmen.components.ImportWizard.zeilenUebersprungen', { plural: plural(plan.count.skip, $t('rahmen.components.ImportWizard.zeileWird'), $t('rahmen.components.ImportWizard.zeilenWerden')) })}
            {plan.count.exists > 0 && $t('rahmen.components.ImportWizard.gibtEsSchonNicht', { plural: plural(plan.count.exists, noun.one, noun.many) })}
            {plan.count.dup > 0 && $t('rahmen.components.ImportWizard.doppeltInDerListe', { plural: plural(plan.count.dup, $t('rahmen.components.ImportWizard.zeileSteht'), $t('rahmen.components.ImportWizard.zeilenStehen')) })}
            {plan.notes.map((n) => ` ${n}`).join('')}
          </p>
          {adapter.notice && <div className="info-box">{adapter.notice}</div>}

          {missingRequired.length > 0 && (
            <div className="info-box">
              {$t('rahmen.components.ImportWizard.keineSpalteFuer')}{missingRequired.map((f) => `„${f.label}“`).join(', ')}{$t('rahmen.components.ImportWizard.erkanntBitteUntenUnter')}
            </div>
          )}
          {offen.length > 0 && (
            <div className="info-box">
              {offen.length === 1
                ? $t('rahmen.components.ImportWizard.spalteNichtUebernommen', { spalten: offen[0] })
                : $t('rahmen.components.ImportWizard.spaltenNichtUebernommen', { spalten: offen.join(' · ') })}
            </div>
          )}
          <details className="card wd-imp-map" open={mapOpen} onToggle={(e) => setMapOpen(e.currentTarget.open)}>
            <summary>
              {$tj('rahmen.components.ImportWizard.spaltenZuordnen', { w: ' ' })}
              <span className="muted small">({mapped.length ? mapped.map((f) => f.label).join(', ') : $t('rahmen.components.ImportWizard.nichtsErkanntBitteZuordnen')})</span>
            </summary>
            <p className="small muted">{$t('rahmen.components.ImportWizard.welcheSpalteDerListe')}</p>
            <div className="wd-imp-map-grid">
              {adapter.fields.map((f) => (
                <label key={f.key} className="field">
                  {f.label}
                  <select value={mapping[f.key] ?? ''} onChange={(e) => setField(f.key, e.target.value)} disabled={!!phase}>
                    <option value="">{$t('rahmen.components.ImportWizard.nichtInDerListe')}</option>
                    {Array.from({ length: colCount }, (_, i) => (
                      <option key={i} value={i}>
                        {hasHeader ? `${colLetter(i)} · ${(header[i] ?? '').slice(0, 30) || $t('rahmen.components.ImportWizard.ohneUeberschrift')}` : $t('rahmen.components.ImportWizard.spalte', { colLetter: colLetter(i) })}
                        {firstData?.[i] ? ` — z. B. ${firstData[i].slice(0, 24)}` : ''}
                      </option>
                    ))}
                  </select>
                  {f.hint && <span className="muted small field-hint">{f.hint}</span>}
                </label>
              ))}
            </div>
          </details>

          {choice && (
            <label className="field wd-imp-land">
              {choice.label}
              <select value={choiceNow} onChange={(e) => setChoiceValue(e.target.value)} disabled={!!phase}>
                {choice.options.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
              {choice.hint && <span className="muted small field-hint">{choice.hint}</span>}
            </label>
          )}

          <div className="table-wrap wd-imp-table">
            <table>
              <thead>
                <tr>
                  <th>
                    <input
                      type="checkbox"
                      aria-label={$t('rahmen.components.ImportWizard.alleNeuenAnhaken', { many: vieleImSatz })}
                      title={$t('rahmen.components.ImportWizard.alleNeuenAnhaken', { many: vieleImSatz })}
                      checked={allOn}
                      disabled={!newRows.length || !!phase}
                      onChange={(e) => toggleAll(e.target.checked)}
                    />
                  </th>
                  <th>{$t('rahmen.components.ImportWizard.zeileKopf')}</th>
                  <th>{noun.one}</th>
                  {adapter.columns.map((c) => (
                    <th key={c}>{c}</th>
                  ))}
                  <th className="wd-imp-st">{$t('rahmen.components.ImportWizard.status')}</th>
                </tr>
              </thead>
              <tbody>
                {plan.rows.map((r) => {
                  const on = isSel(r);
                  return (
                    <tr key={r.i} className={on ? undefined : 'wd-imp-off'}>
                      <td>
                        <input
                          type="checkbox"
                          aria-label={$t('rahmen.components.ImportWizard.zeileAnlegen', { line: r.line })}
                          checked={on}
                          disabled={!r.payload || !!phase}
                          onChange={(e) => toggle(r, e.target.checked)}
                        />
                      </td>
                      <td className="muted">{r.line}</td>
                      <td className="wrap">
                        <b>{r.title || '—'}</b>
                        {r.sub && <span className="wd-imp-sub">{r.sub}</span>}
                        {r.hints.map((h) => (
                          <span key={h} className="wd-imp-sub">
                            {h}
                          </span>
                        ))}
                        {/* am Handy steht der Status hier, die Status-Spalte läge außerhalb des Bildschirms */}
                        <span className="wd-imp-st-inline">
                          <StatusBadge row={r} />
                        </span>
                      </td>
                      {adapter.columns.map((c, k) => (
                        <td key={c} className="wrap muted">
                          {r.cells[k] || '—'}
                        </td>
                      ))}
                      <td className="wd-imp-st">
                        <StatusBadge row={r} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="section-head">
            <h2>{$t('rahmen.components.ImportWizard.t3Anlegen')}</h2>
          </div>
          <div className="card">
            {limitMsg && <div className="info-box">{limitMsg}</div>}

            {!doneNothingLeft && (
              <div className="row" style={{ marginTop: limited ? 16 : 0 }}>
                <button type="button" className="btn" onClick={() => void run()} disabled={!!phase || toCreate === 0}>
                  <Upload className="i" aria-hidden />{$tj('rahmen.components.ImportWizard.anlegen', { plural: plural(toCreate, noun.one, noun.many) })}
                </button>
                {!phase && toCreate === 0 && !limited && !result && <span className="small muted">{$t('rahmen.components.ImportWizard.nichtsAngehakt')}</span>}
              </div>
            )}

            {phase && <Progress phase={phase} />}
            {runError && <div className="error-box">{runError}</div>}
            {result && <ResultBox result={result} noun={noun} done={done} />}
          </div>
        </>
      )}
    </div>
  );
}

function StatusBadge<P>({ row }: { row: ImportPlanRow<P> }) {
  switch (row.status) {
    case 'ok':
      return <span className="badge green">{$t('rahmen.components.ImportWizard.neu')}</span>;
    case 'skip':
      return (
        <>
          <span className="badge red">{$t('rahmen.components.ImportWizard.uebersprungen')}</span>
          <span className="wd-imp-sub">{row.reason}</span>
        </>
      );
    case 'exists':
      return <span className="badge">{$t('rahmen.components.ImportWizard.schonVorhanden')}</span>;
    case 'dup':
      return (
        <>
          <span className="badge amber">{$t('rahmen.components.ImportWizard.doppelt')}</span>
          <span className="wd-imp-sub">{row.reason.replace(/^doppelt in der Liste /, '')}</span>
        </>
      );
  }
}

function Progress({ phase }: { phase: ImportProgress }) {
  if (!phase.total) {
    return (
      <p className="small muted" style={{ marginBottom: 0 }}>
        <span className="spinner" /> {phase.label}
      </p>
    );
  }
  const pct = Math.round((Math.min(phase.done, phase.total) / phase.total) * 100);
  return (
    <div className="wd-imp-progress" role="status">
      <div className="wd-imp-bar">
        <span style={{ width: `${pct}%` }} />
      </div>
      <span className="small">
        {$tj('rahmen.components.ImportWizard.von', { label: phase.label, min: Math.min(phase.done, phase.total), total: phase.total })}
      </span>
    </div>
  );
}

function ResultBox({ result, noun, done }: { result: ImportResult; noun: { one: string; many: string }; done: { to: string; label: string } }) {
  const { created, failed } = result;
  return (
    <div className="wd-imp-result" role="status">
      <p className="wd-imp-result-head">
        {created > 0 && <CheckCircle2 className="i" aria-hidden />}
        {$tj('rahmen.components.ImportWizard.angelegt', { plural: plural(created, noun.one, noun.many) })}
        {failed.length > 0 && $t('rahmen.components.ImportWizard.nicht', { length: failed.length })}.
      </p>
      {failed.length > 0 && (
        <ul className="small">
          {failed.slice(0, 10).map((f, k) => (
            <li key={`${f.line}-${k}`}>
              {f.line ? $t('rahmen.components.ImportWizard.zeile2', { line: f.line, name: f.name }) : f.name}: {f.reason}
            </li>
          ))}
          {failed.length > 10 && <li>{$tj('rahmen.components.ImportWizard.undWeitere', { w: failed.length - 10 })}</li>}
        </ul>
      )}
      {result.notes.map((n) => (
        <p key={n} className="small muted">
          {n}
        </p>
      ))}
      {failed.length > 0 && (
        <p className="small muted">{$t('rahmen.components.ImportWizard.dieListeEinfachNoch')}</p>
      )}
      <div className="row">
        <Link className="btn small" to={done.to}>
          {done.label}
        </Link>
      </div>
    </div>
  );
}
