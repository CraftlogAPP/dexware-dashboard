import { useEffect, useMemo, useRef, useState, type ChangeEvent, type ClipboardEvent, type DragEvent } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Download, FileUp, Upload } from 'lucide-react';
import { useAppAuth } from '../../auth/AppAuthContext';
import { useOrg } from '../../components/OrgContext';
import { LoadGuard, useAsync, useUnsavedGuard } from '../../components/ui';
import { downloadCsv } from '../../installateurdex/csv';
import type { GeoPoint } from '../../pinndex/geocode';
import { fetchProperties, insertProperties, propertyRow } from '../api';
import { hatOrt, locateAddress, standortSucheMoeglich } from '../geo';
import {
  FIELDS,
  ansiKodierung,
  buildPlan,
  colLetter,
  detectLayout,
  finalRows,
  guessLand,
  importAllowance,
  mappingFor,
  readImportFile,
  tableFromPaste,
  templateCsv,
  staatSpalte,
  type FieldKey,
  type Mapping,
  type PlanRow,
  type Table,
} from '../importObjects';
import { offeneSpalten } from '../../lib/tableImport';
import { FREE_PROPERTIES, GRENZE_OBJEKTE, PRO_HOW, PRO_MAILTO, PRO_UNKLAR, fetchOrgPro, istGratisGrenze, orgProFuerGrenze, orgProStand } from '../pro';
import { DbFehler } from '../../lib/orgApi';
import { LAND_LABELS, dutyHinweis, dutyVorgabe, landLabel, type DutyTimes, type Land, type Property } from '../types';
import { $t, $tj, $gebiet } from '../../i18n/index.ts';
import '../../i18n/de/wd-pages.ts';

// Objekte aus einer Excel-/CSV-Liste anlegen (nur Inhaber). Logik in ../importObjects.ts, hier nur die drei Schritte:
// 1. Liste wählen oder einfügen · 2. Vorschau prüfen · 3. Objekte anlegen (mit Standort aus der Adresse).

/** Paketgröße beim Anlegen */
const CHUNK = 50;
/**
 * Mehr Objekte auf einmal werden nicht geortet: OpenStreetMap erlaubt 1 Anfrage pro Sekunde für alle Nutzer zusammen
 * und rät von Massenabfragen ab (200 ≈ 4 Minuten).
 */
const GEO_MAX = 200;
/** Fehler, bei denen jede weitere Zeile genauso scheitert — dann nicht Zeile für Zeile weiterprobieren */
const FATAL = /keine Verbindung|fehlt dir die Berechtigung|Anmeldung ist abgelaufen|Im Gratis-Paket/;
/** Kennzeichen statt Text (Meldungen sind übersetzt): Art am Fehler, Gratis-Grenze; FATAL nur noch für Server-Text */
const istFatal = (e: unknown): boolean =>
  istGratisGrenze(e) || (e instanceof DbFehler ? e.art !== null || FATAL.test(e.roh) : FATAL.test(e instanceof Error ? e.message : String(e)));

const plural = (n: number, one: string, many: string) => `${n.toLocaleString($gebiet('de-DE'))} ${n === 1 ? one : many}`;

export function PropertyImport() {
  const { client } = useAppAuth();
  const { data: org } = useOrg();
  const owner = org?.role === 'owner';
  const state = useAsync(async () => {
    if (!owner) return null;
    const [properties, pro] = await Promise.all([fetchProperties(client), fetchOrgPro(client, true)]);
    return { properties, pro };
  }, [client, owner]);
  // Zurück in den Tab (z. B. nach dem Pro-Kauf in der App am Handy): Objektliste + Pro frisch holen — vorher blieb
  // „Anlegen“ bis zum Neuladen der Seite gesperrt (Tagescheck 26.11.2026, Fund 22)
  const refresh = state.refresh;
  useEffect(() => {
    let zuletzt = 0;
    const zurueck = () => {
      if (document.visibilityState !== 'visible' || Date.now() - zuletzt < 2000) return;
      zuletzt = Date.now();
      refresh();
    };
    document.addEventListener('visibilitychange', zurueck);
    window.addEventListener('focus', zurueck);
    return () => {
      document.removeEventListener('visibilitychange', zurueck);
      window.removeEventListener('focus', zurueck);
    };
  }, [refresh]);

  return (
    <>
      <p className="small" style={{ marginBottom: 4 }}>
        <Link to="../objekte">{$t('wd.pages.PropertyImport.alleObjekte')}</Link>
      </p>
      <h1>{$t('wd.pages.PropertyImport.objekteImportieren')}</h1>
      <p className="muted" style={{ marginTop: -6 }}>
        {$t('wd.pages.PropertyImport.deineObjektlisteAusExcel')}
      </p>
      {!owner || !org ? (
        <div className="info-box">{$t('wd.pages.PropertyImport.objekteImportierenKannNur')}</div>
      ) : (
        <LoadGuard state={state}>
          {(d) =>
            d && <ImportFlow orgId={org.org.id} orgLand={org.org.land} properties={d.properties} pro={d.pro} onSaved={state.refresh} />
          }
        </LoadGuard>
      )}
    </>
  );
}

interface Loaded {
  table: Table;
  /** Dateiname oder „Eingefügte Tabelle“ */
  source: string;
  /** Titelzeilen über den Überschriften (weggelassen) */
  skipped: number;
}

type Phase = { step: 'check' } | { step: 'geo' | 'save'; done: number; total: number };

interface Result {
  created: number;
  failed: { line: number; name: string; reason: string }[];
  /** angelegt, aber ohne Standort */
  noLocation: string[];
  /** davon ohne PLZ/Ort in der Adresse (gar nicht gesucht) */
  noPlace: number;
  geo: boolean;
  /** inzwischen schon vorhanden (anderer Tab, zweiter Klick) */
  already: number;
  /** wegen der Gratis-Grenze nicht angelegt */
  overLimit: number;
}

function ImportFlow({
  orgId,
  orgLand,
  properties,
  pro,
  onSaved,
}: {
  orgId: string;
  orgLand: Land;
  properties: Property[];
  pro: boolean;
  onSaved: () => void;
}) {
  const { client } = useAppAuth();
  const fileRef = useRef<HTMLInputElement>(null);
  const cancelGeo = useRef(false);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [appliedPaste, setAppliedPaste] = useState('');
  const [drag, setDrag] = useState(false);
  const [hasHeader, setHasHeader] = useState(true);
  const [mapping, setMapping] = useState<Mapping>({});
  const [mapOpen, setMapOpen] = useState(false);
  const [land, setLand] = useState<Land>(orgLand);
  // Betrieb außerhalb DE/AT/CH: nur sein Land (Vorschlag neutral wie in der App; danach richtet sich auch die Reihenfolge
  // von PLZ und Ort)
  const dachBetrieb = !orgLand || orgLand in LAND_LABELS;
  const landWahl: Land[] = dachBetrieb ? (Object.keys(LAND_LABELS) as Land[]) : [orgLand];
  // Standort-Suche: DE/AT/CH wie bisher; andere Länder nur im Land des Betriebs (geo.ts → geoFremd.ts), ohne Glätte-Frühwarnung
  const sucheGeht = standortSucheMoeglich(orgLand);
  /** vom Nutzer geänderte Häkchen (sonst gilt: nur „ok“-Zeilen) */
  const [toggled, setToggled] = useState<Map<number, boolean>>(new Map());
  const [geo, setGeo] = useState(true);
  const [phase, setPhase] = useState<Phase | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [runError, setRunError] = useState<string | null>(null);
  /** „Pro schon abgeschlossen? Neu prüfen“ — Ergebnis der frischen Abfrage (null = noch nicht geprüft) */
  const [proPruefung, setProPruefung] = useState<null | 'prueft' | 'ja' | 'nein' | 'unklar'>(null);
  useUnsavedGuard(
    !!phase,
    $t('wd.pages.PropertyImport.dieObjekteWerdenNoch'),
  );

  const table = loaded?.table ?? null;
  const plan = useMemo(
    () => (table ? buildPlan({ table, hasHeader, mapping, land, existing: properties }) : null),
    [table, hasHeader, mapping, land, properties],
  );
  const activeCount = properties.filter((p) => p.active).length;
  // frisch bestätigtes Pro gilt sofort (der neue Stand der Seite kommt gleich hinterher)
  const proJetzt = pro || proPruefung === 'ja';
  const allowance = importAllowance(proJetzt, activeCount);
  const isSel = (r: PlanRow) => !!r.input && (toggled.get(r.i) ?? r.status === 'ok');
  const selectedCount = plan ? plan.rows.filter(isSel).length : 0;
  const toCreate = allowance === null ? selectedCount : Math.min(selectedCount, allowance);
  const limited = allowance !== null && selectedCount > allowance;
  const usesDefaults = !!plan?.rows.some((r) => r.input && r.dutyDefault);
  // Standort: nur bis GEO_MAX Objekte, und nur Adressen mit PLZ und Ort (sonst eher ein falscher Ort als keiner)
  const geoPossible = toCreate <= GEO_MAX;
  const geoOn = geo && geoPossible && sucheGeht;
  const noPlaceCount = plan ? plan.rows.filter((r) => isSel(r) && !hatOrt(r.address, orgLand)).length : 0;

  function applyTable(t: Table, source: string) {
    const layout = detectLayout(t, orgLand);
    const m = layout.mapping;
    setLoaded({ table: layout.table, source, skipped: layout.skipped });
    setHasHeader(layout.hasHeader);
    setMapping(m);
    setMapOpen(m.address === undefined && m.street === undefined);
    setLand(guessLand(layout.table, layout.hasHeader, m, orgLand));
    setToggled(new Map());
    setResult(null);
    setRunError(null);
    setLoadError(null);
  }

  async function onFile(f: File | undefined) {
    if (!f || phase) return;
    setLoadError(null);
    setReading(true);
    try {
      applyTable(await readImportFile(f, 0, ansiKodierung(orgLand)), f.name);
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
    try {
      applyTable(tableFromPaste(text), $t('wd.pages.PropertyImport.eingefuegteTabelle'));
    } catch (e) {
      setLoaded(null);
      setLoadError(e instanceof Error ? e.message : String(e));
    }
  }

  function setField(key: FieldKey, value: string) {
    setMapping((m) => {
      const next = { ...m };
      if (value === '') delete next[key];
      else {
        // eine Spalte gehört zu einem Feld
        for (const k of Object.keys(next) as FieldKey[]) if (next[k] === Number(value)) delete next[k];
        next[key] = Number(value);
      }
      return next;
    });
    setToggled(new Map());
  }

  function changeHeader(on: boolean) {
    if (!table) return;
    setHasHeader(on);
    setMapping(mappingFor(table, on, orgLand));
    setToggled(new Map());
  }

  function toggle(r: PlanRow, on: boolean) {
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
        if (!r.input) continue;
        if (r.status === 'ok') next.set(r.i, on);
        else if (!on) next.set(r.i, false);
      }
      return next;
    });
  }

  /** Pro frisch beim Server erfragen (nach dem Kauf in der App) — ohne die Seite neu zu laden */
  async function proNeuPruefen() {
    setProPruefung('prueft');
    const stand = await orgProStand(client, true).catch(() => null);
    setProPruefung(stand === true ? 'ja' : stand === false ? 'nein' : 'unklar');
    if (stand === true) onSaved();
  }

  async function run() {
    // auch bei „0 im Gratis-Rahmen“ klickbar: ob inzwischen Pro da ist, entscheidet die frische Abfrage unten
    if (!plan || phase || selectedCount === 0) return;
    setRunError(null);
    setResult(null);
    cancelGeo.current = false;
    let created = 0;
    try {
      // Frisch vom Server: Objektliste (nichts doppelt anlegen) und — nur wenn die Gratis-Grenze sonst überschritten
      // würde — Pro. Erst zählen, dann fragen (Tagescheck 26.11.2026, Fund 36): Unter der Grenze bricht eine Störung des
      // Abo-Dienstes den Import nicht mehr ohne Grund ab (wie Properties.tsx und der Server-Auslöser). Pro unklar →
      // letzter sicherer Stand, sonst Abbruch mit „gleich nochmal“ (ProUnklarError) — nie „im Zweifel Pro“.
      setPhase({ step: 'check' });
      const fresh = await fetchProperties(client);
      const sel = new Set(plan.rows.filter(isSel).map((r) => r.i));
      const ohneGrenze = finalRows(plan, sel, fresh, true).rows.length;
      const proNow = fresh.filter((p) => p.active).length + ohneGrenze > FREE_PROPERTIES ? await orgProFuerGrenze(client) : false;
      if (proNow) setProPruefung('ja');
      const { rows, already, overLimit } = finalRows(plan, sel, fresh, proNow);

      // Standort aus der Adresse (OpenStreetMap, ≥ 1,1 s Abstand; nur mit PLZ und Ort) — abbrechbar, dann ohne Standort weiter
      const loc = new Map<number, GeoPoint>();
      const geoNow = geo && sucheGeht && rows.length <= GEO_MAX;
      const findable = geoNow ? rows.filter((r) => hatOrt(r.address, orgLand)) : [];
      for (let k = 0; k < findable.length && !cancelGeo.current; k++) {
        setPhase({ step: 'geo', done: k, total: findable.length });
        const { point } = await locateAddress(findable[k].address, orgLand);
        if (point) loc.set(findable[k].i, point);
      }

      // Anlegen in Paketen; schlägt ein Paket fehl, einzeln wiederholen und die fehlerhaften Zeilen benennen.
      // Kein Netz, keine Berechtigung, Anmeldung abgelaufen: der Rest scheitert genauso — nicht Zeile für Zeile probieren.
      const items = rows.map((r) => ({ r, row: propertyRow(orgId, r.input!, undefined, loc.get(r.i) ?? null) }));
      const failed: Result['failed'] = [];
      const okIds = new Set<number>();
      // Lehnt der Server wegen der Gratis-Grenze ab (Auslöser NACHTRAG-GRATIS-GRENZE-2026-11-25), scheitert jede weitere Zeile genauso.
      const why = (e: unknown) =>
        istGratisGrenze(e) ? GRENZE_OBJEKTE : (e instanceof Error ? e.message : String(e)).replace(/^Objekte konnten nicht angelegt werden: /, '');
      let fatal = '';
      for (let k = 0; k < items.length; k += CHUNK) {
        setPhase({ step: 'save', done: k, total: items.length });
        const part = items.slice(k, k + CHUNK);
        if (!fatal) {
          try {
            await insertProperties(client, part.map((it) => it.row));
            part.forEach((it) => okIds.add(it.r.i));
            created += part.length;
            continue;
          } catch (e) {
            if (istFatal(e)) fatal = why(e);
          }
        }
        for (const it of part) {
          if (fatal) {
            failed.push({ line: it.r.line, name: it.r.name, reason: fatal });
            continue;
          }
          try {
            await insertProperties(client, [it.row]);
            okIds.add(it.r.i);
            created++;
          } catch (e) {
            const reason = why(e);
            if (istFatal(e)) fatal = reason;
            failed.push({ line: it.r.line, name: it.r.name, reason });
          }
        }
      }
      setResult({
        created,
        failed,
        noLocation: rows.filter((r) => okIds.has(r.i) && !loc.has(r.i)).map((r) => r.name),
        noPlace: rows.filter((r) => okIds.has(r.i) && !hatOrt(r.address, orgLand)).length,
        geo: geoNow,
        already,
        overLimit,
      });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setRunError(
        created
          ? $t('wd.pages.PropertyImport.bisDahinAngelegtDie', { msg, plural: plural(created, $t('wd.pages.PropertyImport.objekt'), $t('wd.pages.PropertyImport.objekte')) })
          : msg,
      );
    } finally {
      setPhase(null);
      // Angelegtes ist jetzt „schon vorhanden“ — eigene Häkchen zurücksetzen, damit nichts ein zweites Mal angehakt bleibt.
      // Ging gar nichts (z. B. kein Netz), bleibt die Auswahl für den nächsten Versuch stehen.
      if (created > 0) setToggled(new Map());
      onSaved();
    }
  }

  const header = table ? (hasHeader ? table.rows[0] : []) : [];
  const firstData = table ? table.rows[hasHeader ? 1 : 0] : undefined;
  const colCount = table ? Math.max(...table.rows.slice(0, 50).map((r) => r.length)) : 0;
  const mapped = FIELDS.filter((f) => mapping[f.key] !== undefined);
  /** Spalten mit Inhalt, die nirgends hinkommen — vor dem Einlesen gesagt, nichts fällt still weg (Bundesstaat: buildPlan) */
  const offen = table
    ? offeneSpalten(table, hasHeader, mapping, hasHeader ? [staatSpalte(header, land, mapping)] : []).map((i) => header[i]?.trim() || $t('wd.pages.PropertyImport.spalte', { colLetter: colLetter(i) }))
    : [];
  const dataCount = table ? table.rows.length - (hasHeader ? 1 : 0) : 0;
  const newRows = plan ? plan.rows.filter((r) => r.status === 'ok') : [];
  const allOn = newRows.length > 0 && newRows.every(isSel);
  const hasAddressCol = mapping.address !== undefined || mapping.street !== undefined;
  /** nach erfolgreichem Anlegen ist nichts mehr zu tun — dann kein Knopf. Bleiben Zeilen über der Gratis-Grenze
   *  angehakt, bleibt der Knopf (nach dem Pro-Kauf in der App einfach noch einmal tippen). */
  const doneNothingLeft = !!result && result.created > 0 && selectedCount === 0;

  return (
    <div className="wd-imp">
      <div className="section-head">
        <h2>{$t('wd.pages.PropertyImport.t1ListeWaehlen')}</h2>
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
            <FileUp className="i" aria-hidden /> {reading ? $t('wd.pages.PropertyImport.wirdGelesen') : $t('wd.pages.PropertyImport.excelOderCsvDatei')}
          </button>
          <button type="button" className="btn ghost" onClick={() => downloadCsv('WinterDex_Objekte_Vorlage.csv', templateCsv())}>
            <Download className="i" aria-hidden />{$t('wd.pages.PropertyImport.vorlageHerunterladen')}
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
        <label className="field wd-imp-paste">
          {$t('wd.pages.PropertyImport.oderInExcelDie')}
          <textarea
            rows={3}
            value={pasteText}
            placeholder={$t('wd.pages.PropertyImport.hierEinfuegen')}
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
            {$t('wd.pages.PropertyImport.eingefuegteTabelleUebernehmen')}
          </button>
        )}
        {loadError && <div className="error-box">{loadError}</div>}
        {loaded && table && (
          <div className="wd-imp-file">
            <p style={{ margin: '14px 0 6px' }}>
              <b>{loaded.source}</b> · {plural(dataCount, $t('wd.pages.PropertyImport.zeile'), $t('wd.pages.PropertyImport.zeilen'))}
              {table.sheet && <span className="muted">{$tj('wd.pages.PropertyImport.tabellenblatt', { sheet: table.sheet })}</span>}
            </p>
            {table.moreSheets && (
              <p className="small muted" style={{ margin: '0 0 6px' }}>
                {$t('wd.pages.PropertyImport.gelesenWirdNurDas')}
              </p>
            )}
            {loaded.skipped > 0 && (
              <p className="small muted" style={{ margin: '0 0 6px' }}>
                {loaded.skipped === 1 ? $t('wd.pages.PropertyImport.dieZeile') : $t('wd.pages.PropertyImport.zeilen2', { skipped: loaded.skipped, '#': loaded.skipped })}{$tj('wd.pages.PropertyImport.ueberDenUeberschriftenNicht', { w: ' ', w2: loaded.skipped === 1 ? $t('wd.pages.PropertyImport.wird') : $t('wd.pages.PropertyImport.werden', { '#': loaded.skipped }) })}
              </p>
            )}
            {table.ansi &&
              (dachBetrieb ? (
                <div className="info-box">{$t('wd.pages.PropertyImport.bitteKurzPruefenOb')}</div>
              ) : (
                <div className="info-box">{$t('wd.pages.PropertyImport.bitteKurzPruefenOb2')}</div>
              ))}
            <label className="wd-check">
              <input type="checkbox" checked={hasHeader} onChange={(e) => changeHeader(e.target.checked)} disabled={!!phase} />
              {$t('wd.pages.PropertyImport.ersteZeileEnthaeltUeberschriften')}
            </label>
          </div>
        )}
      </div>

      {plan && table && dataCount === 0 && (
        <div className="info-box" style={{ marginTop: 12 }}>
          {$t('wd.pages.PropertyImport.unterDenUeberschriftenStehen')}
        </div>
      )}

      {plan && table && dataCount > 0 && (
        <>
          <div className="section-head">
            <h2>{$t('wd.pages.PropertyImport.t2Pruefen')}</h2>
          </div>
          <p className="wd-imp-summary">
            {plural(plan.count.ok, $t('wd.pages.PropertyImport.neuesObjekt'), $t('wd.pages.PropertyImport.neueObjekte'))}{$t('wd.pages.PropertyImport.erkannt')}
            {plan.count.missing > 0 && $t('wd.pages.PropertyImport.ohneAdresseUebersprungen', { plural: plural(plan.count.missing, $t('wd.pages.PropertyImport.zeile'), $t('wd.pages.PropertyImport.zeilen')), w: plan.count.missing === 1 ? $t('wd.pages.PropertyImport.wird') : $t('wd.pages.PropertyImport.werden', { '#': plan.count.missing }) })}
            {plan.count.exists > 0 && $t('wd.pages.PropertyImport.esSchonNichtAngehakt', { plural: plural(plan.count.exists, $t('wd.pages.PropertyImport.objektGibt'), $t('wd.pages.PropertyImport.objekteGibt')) })}
            {plan.count.dup > 0 && $t('wd.pages.PropertyImport.doppeltInDerListe', { plural: plural(plan.count.dup, $t('wd.pages.PropertyImport.zeileSteht'), $t('wd.pages.PropertyImport.zeilenStehen')) })}
          </p>

          {!hasAddressCol && (
            <div className="info-box">{$t('wd.pages.PropertyImport.keineAdressSpalteErkannt')}</div>
          )}
          {offen.length > 0 && (
            <div className="info-box">
              {offen[1] !== undefined
                ? $t('wd.pages.PropertyImport.spaltenNichtUebernommen', { spalten: offen.join(' · ') })
                : $t('wd.pages.PropertyImport.spalteNichtUebernommen', { spalten: offen[0] })}
            </div>
          )}
          <details className="card wd-imp-map" open={mapOpen} onToggle={(e) => setMapOpen(e.currentTarget.open)}>
            <summary>
              {$tj('wd.pages.PropertyImport.spaltenZuordnen', { w: ' ' })}
              <span className="muted small">
                ({mapped.length ? mapped.map((f) => f.label.replace(/ \(.*\)$/, '')).join(', ') : $t('wd.pages.PropertyImport.nichtsErkanntBitteZuordnen')})
              </span>
            </summary>
            <p className="small muted">{$t('wd.pages.PropertyImport.welcheSpalteDerListe')}</p>
            <div className="wd-imp-map-grid">
              {FIELDS.map((f) => (
                <label key={f.key} className="field">
                  {f.label}
                  <select value={mapping[f.key] ?? ''} onChange={(e) => setField(f.key, e.target.value)} disabled={!!phase}>
                    <option value="">{$t('wd.pages.PropertyImport.nichtInDerListe')}</option>
                    {Array.from({ length: colCount }, (_, i) => (
                      <option key={i} value={i}>
                        {hasHeader ? `${colLetter(i)} · ${(header[i] ?? '').slice(0, 30) || $t('wd.pages.PropertyImport.ohneUeberschrift')}` : $t('wd.pages.PropertyImport.spalte', { colLetter: colLetter(i) })}
                        {firstData?.[i] ? ` — z. B. ${firstData[i].slice(0, 24)}` : ''}
                      </option>
                    ))}
                  </select>
                  {f.hint && <span className="muted small field-hint">{f.hint}</span>}
                </label>
              ))}
            </div>
          </details>

          {usesDefaults && (
            <label className="field wd-imp-land">
              {$t('wd.pages.PropertyImport.pflichtzeitenWoInDer')}
              <select value={land} onChange={(e) => setLand(e.target.value as Land)} disabled={!!phase}>
                {landWahl.map((l) => (
                  <option key={l} value={l}>
                    {landLabel(l)}
                  </option>
                ))}
              </select>
              <span className="muted small field-hint">
                {$tj('wd.pages.PropertyImport.vorgabe', { dutyText: dutyText(dutyVorgabe(land)), dutyHinweis: dutyHinweis(land) })}
              </span>
            </label>
          )}

          <div className="table-wrap wd-imp-table">
            <table>
              <thead>
                <tr>
                  <th>
                    <input
                      type="checkbox"
                      aria-label={$t('wd.pages.PropertyImport.alleNeuenObjekteAnhaken')}
                      title={$t('wd.pages.PropertyImport.alleNeuenObjekteAnhaken')}
                      checked={allOn}
                      disabled={!newRows.length || !!phase}
                      onChange={(e) => toggleAll(e.target.checked)}
                    />
                  </th>
                  <th>{$t('wd.pages.PropertyImport.zeile')}</th>
                  <th>{$t('wd.pages.PropertyImport.objekt')}</th>
                  <th>{$t('wd.pages.PropertyImport.auftraggeber')}</th>
                  <th>{$t('wd.pages.PropertyImport.pflichtzeiten')}</th>
                  <th className="wd-imp-st">{$t('wd.pages.PropertyImport.status')}</th>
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
                          aria-label={$t('wd.pages.PropertyImport.zeileAnlegen', { line: r.line })}
                          checked={on}
                          disabled={!r.input || !!phase}
                          onChange={(e) => toggle(r, e.target.checked)}
                        />
                      </td>
                      <td className="muted">{r.line}</td>
                      <td className="wrap">
                        <b>{r.name || '—'}</b>
                        {r.nameFromAddress && r.name && <span className="muted small">{$t('wd.pages.PropertyImport.nameAusDerAdresse')}</span>}
                        <span className="wd-imp-sub">{r.address || '—'}</span>
                        {/* am Handy steht der Status hier, die Status-Spalte läge außerhalb des Bildschirms */}
                        <span className="wd-imp-st-inline">
                          <StatusBadge row={r} />
                        </span>
                      </td>
                      <td className="wrap muted">{r.customer || '—'}</td>
                      <td className="muted small">
                        {r.input ? dutyText(r.input.duty_times) : '—'}
                        {r.input && r.dutyDefault && <span className="wd-imp-sub">{$t('wd.pages.PropertyImport.vorgabe2')}{landLabel(land)}</span>}
                      </td>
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
            <h2>{$t('wd.pages.PropertyImport.t3Anlegen')}</h2>
          </div>
          <div className="card">
            {sucheGeht ? (
              <>
                <label className="wd-check">
                  <input type="checkbox" checked={geoOn} onChange={(e) => setGeo(e.target.checked)} disabled={!!phase || !geoPossible} />
                  {dachBetrieb
                    ? $t('wd.pages.PropertyImport.standortAusDerAdresse')
                    : $t('wd.pages.PropertyImport.standortAusDerAdresse2')}
                </label>
                <p className="small muted" style={{ margin: '4px 0 0 26px' }}>
                  {geoPossible
                    ? $t('wd.pages.PropertyImport.dazuWerdenDieAdressen')
                    : $t('wd.pages.PropertyImport.beiMehrAlsObjekten', { GEO_MAX })}
                  {geoOn && noPlaceCount > 0 && $t('wd.pages.PropertyImport.keinePlzUndKeinen', { plural: plural(noPlaceCount, $t('wd.pages.PropertyImport.adresseHat'), $t('wd.pages.PropertyImport.adressenHaben')) })}
                </p>
              </>
            ) : (
              <p className="small muted">{$t('wd.pages.PropertyImport.denStandortLegstDu')}</p>
            )}

            {limited && (
              <div className="info-box">
                {$tj('wd.pages.PropertyImport.imGratisPaketSind', { FREE_PROPERTIES })}
                {allowance === 0
                  ? $t('wd.pages.PropertyImport.deinBetriebHatSchon', { activeCount })
                  : $t('wd.pages.PropertyImport.angelegtJetztNurDer', { w: allowance === 1 ? $t('wd.pages.PropertyImport.wird') : $t('wd.pages.PropertyImport.werden', { '#': allowance }), w2: allowance === 1 ? $t('wd.pages.PropertyImport.dasErste') : $t('wd.pages.PropertyImport.dieErsten', { allowance, '#': allowance }) })}
                {$tj('wd.pages.PropertyImport.unbegrenztVieleGibtEs', { PRO_HOW })}<a href={PRO_MAILTO}>{$t('wd.pages.PropertyImport.eMailSchreiben')}</a>
                <div className="row" style={{ marginTop: 8, alignItems: 'center' }}>
                  <button type="button" className="btn ghost small" onClick={() => void proNeuPruefen()} disabled={!!phase || proPruefung === 'prueft'}>
                    {proPruefung === 'prueft' ? $t('wd.pages.PropertyImport.wirdGeprueft') : $t('wd.pages.PropertyImport.proSchonAbgeschlossenNeu')}
                  </button>
                  {proPruefung === 'nein' && (
                    <span className="small muted" role="status">
                      {$t('wd.pages.PropertyImport.nochKeinProFuer')}
                    </span>
                  )}
                  {proPruefung === 'unklar' && (
                    <span className="small muted" role="status">
                      {PRO_UNKLAR}
                    </span>
                  )}
                </div>
              </div>
            )}
            {proPruefung === 'ja' && !pro && (
              <div className="info-box" role="status">
                {$t('wd.pages.PropertyImport.proIstAktivAlle')}
              </div>
            )}

            {!doneNothingLeft && (
              <div className="row" style={{ marginTop: 16 }}>
                {/* Gratis-Rahmen 0: trotzdem klickbar — run() fragt Pro frisch (Kauf in der App) und legt dann alles an */}
                <button type="button" className="btn" onClick={() => void run()} disabled={!!phase || selectedCount === 0}>
                  <Upload className="i" aria-hidden />{' '}
                  {limited && allowance === 0 ? $t('wd.pages.PropertyImport.proPruefenUndAnlegen', { plural: plural(selectedCount, $t('wd.pages.PropertyImport.objekt'), $t('wd.pages.PropertyImport.objekte')) }) : $t('wd.pages.PropertyImport.anlegen', { plural: plural(toCreate, $t('wd.pages.PropertyImport.objekt'), $t('wd.pages.PropertyImport.objekte')) })}
                </button>
                {!phase && selectedCount === 0 && !result && <span className="small muted">{$t('wd.pages.PropertyImport.nichtsAngehakt')}</span>}
              </div>
            )}

            {phase && (
              <Progress
                phase={phase}
                onCancel={() => {
                  cancelGeo.current = true;
                }}
              />
            )}
            {runError && <div className="error-box">{runError}</div>}
            {result && <ResultBox dachLand={dachBetrieb} result={result} />}
          </div>
        </>
      )}
    </div>
  );
}

function dutyText(d: DutyTimes): string {
  if (d.mo_fr && d.mo_fr === d.sa && d.sa === d.so) return $t('wd.pages.PropertyImport.taeglich', { mo_fr: d.mo_fr });
  return [d.mo_fr && `Mo–Fr ${d.mo_fr}`, d.sa && $t('wd.pages.PropertyImport.sa', { sa: d.sa }), d.so && $t('wd.pages.PropertyImport.so', { so: d.so })].filter(Boolean).join(' · ') || '—';
}

function StatusBadge({ row }: { row: PlanRow }) {
  switch (row.status) {
    case 'ok':
      return <span className="badge green">{$t('wd.pages.PropertyImport.neu')}</span>;
    case 'missing':
      return (
        <>
          <span className="badge red">{$t('wd.pages.PropertyImport.uebersprungen')}</span>
          <span className="wd-imp-sub">{row.reason}</span>
        </>
      );
    case 'exists':
      return <span className="badge">{$t('wd.pages.PropertyImport.schonVorhanden')}</span>;
    case 'dup':
      return (
        <>
          <span className="badge amber">{$t('wd.pages.PropertyImport.doppelt')}</span>
          <span className="wd-imp-sub">{row.dupOf !== undefined ? $t('wd.pages.PropertyImport.wieZeile', { dupOf: row.dupOf }) : row.reason}</span>
        </>
      );
  }
}

function Progress({ phase, onCancel }: { phase: Phase; onCancel: () => void }) {
  if (phase.step === 'check') {
    return (
      <p className="small muted" style={{ marginBottom: 0 }}>
        <span className="spinner" />{$t('wd.pages.PropertyImport.objektlisteWirdGeprueft')}
      </p>
    );
  }
  const pct = phase.total ? Math.round((phase.done / phase.total) * 100) : 0;
  const left = Math.ceil((phase.total - phase.done) * 1.1);
  return (
    <div className="wd-imp-progress" role="status">
      <div className="wd-imp-bar">
        <span style={{ width: `${pct}%` }} />
      </div>
      {phase.step === 'geo' ? (
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <span className="small">
            {$tj('wd.pages.PropertyImport.standortVonWirdBestimmt', { w: phase.done + 1, total: phase.total })}{left > 3 && <span className="muted">{$tj('wd.pages.PropertyImport.nochEtwaS', { left })}</span>}
          </span>
          <button type="button" className="btn ghost small" onClick={onCancel}>
            {$t('wd.pages.PropertyImport.abbrechenOhneStandortWeiter')}
          </button>
        </div>
      ) : (
        <span className="small">
          {$tj('wd.pages.PropertyImport.objekteWerdenAngelegtVon', { min: Math.min(phase.done + CHUNK, phase.total), total: phase.total })}
        </span>
      )}
    </div>
  );
}

function ResultBox({ result, dachLand }: { result: Result; dachLand: boolean }) {
  const { created, failed, noLocation } = result;
  return (
    <div className="wd-imp-result" role="status">
      <p className="wd-imp-result-head">
        {created > 0 && <CheckCircle2 className="i" aria-hidden />}
        {plural(created, $t('wd.pages.PropertyImport.objekt'), $t('wd.pages.PropertyImport.objekte'))}{$t('wd.pages.PropertyImport.angelegt')}
        {failed.length > 0 && $t('wd.pages.PropertyImport.nicht', { length: failed.length })}.
      </p>
      {failed.length > 0 && (
        <ul className="small">
          {failed.slice(0, 10).map((f) => (
            <li key={f.line}>
              {$tj('wd.pages.PropertyImport.zeile2', { line: f.line, name: f.name, reason: f.reason })}
            </li>
          ))}
          {failed.length > 10 && <li>{$tj('wd.pages.PropertyImport.undWeitere', { w: failed.length - 10 })}</li>}
        </ul>
      )}
      {result.already > 0 && (
        <p className="small muted">
          {plural(result.already, $t('wd.pages.PropertyImport.objektWar'), $t('wd.pages.PropertyImport.objekteWaren'))}{$tj('wd.pages.PropertyImport.inzwischenSchonVorhandenUnd', { w: result.already === 1 ? $t('wd.pages.PropertyImport.wurde') : $t('wd.pages.PropertyImport.wurden', { '#': result.already }) })}
        </p>
      )}
      {result.overLimit > 0 && (
        <p className="small muted">{plural(result.overLimit, $t('wd.pages.PropertyImport.objekt'), $t('wd.pages.PropertyImport.objekte'))}{$t('wd.pages.PropertyImport.nichtAngelegtGratisGrenze')}</p>
      )}
      {created > 0 && noLocation.length > 0 && (
        <p className="small muted">
          {result.geo
            ? $t('wd.pages.PropertyImport.ohneStandortInDer', { join: noLocation.slice(0, 15).join(', '), w: noLocation.length > 15 ? $t('wd.pages.PropertyImport.undWeitere2', { w: noLocation.length - 15 }) : '' })
            : $t('wd.pages.PropertyImport.denStandortLegstDu')}
          {dachLand && ` ${$t('wd.pages.PropertyImport.bisDahinFehlenDort')}`}
          {result.geo && result.noPlace > 0 && $t('wd.pages.PropertyImport.tippMitPlzUnd')}
        </p>
      )}
      {failed.length > 0 && (
        <p className="small muted">{$t('wd.pages.PropertyImport.dieListeEinfachNoch')}</p>
      )}
      <div className="row">
        <Link className="btn small" to="../objekte">
          {$t('wd.pages.PropertyImport.zurObjektliste')}
        </Link>
      </div>
    </div>
  );
}
