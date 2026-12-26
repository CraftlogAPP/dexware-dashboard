// Laufzettel — Arbeitszeit (ersetzt „Zeiten“ im Menü, Route /zeiten bleibt): Reiter „Je Person“ = Arbeitszeitbuch aus den
// Stempeln der App (Tabelle zeit, NACHTRAG-ZEITERFASSUNG-2026-12-01) und „Je Auftrag“ = die bisherige Zeiten-Seite (Auftragszeit).
// Chef und Büro sehen alle, korrigieren und tragen nach (immer mit Grund, alles im Verlauf); Monteure sehen nur sich.
// Ohne Nachtrag (org.zeit_an fehlt) zeigt die Route die bisherige Seite unverändert.

import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, FileText, Printer, Settings2, Timer } from 'lucide-react';
import { LoadGuard, useAsync, useLiveRefresh } from '../../components/ui';
import { ExcelButton } from '../../components/ExcelButton';
import { landName, landWahl } from '../../lib/landName';
import { openReportWindowAfter } from '../../lib/print';
import { downloadXlsx } from '../../lib/xlsx';
import { usePinn } from '../context';
import { useJobSheet } from '../JobSheet';
import { addDays, dayKey, memberColor, memberName, newId } from '../logic';
import { Segmented, Sheet, useNow } from '../parts';
import { ROLE_LABEL, type PinnMember, type ZeitAenderung, type ZeitArt, type ZeitBlock } from '../types';
import {
  abschnitteDerTage,
  aenderungText,
  ART_LABEL,
  ARTEN,
  bandSegmente,
  datumLang,
  fmtHM,
  fmtSaldo,
  fmtStd,
  grundOk,
  istAktiv,
  kennzeichen,
  excelZone,
  feiertageAlleFrei,
  landHinweis,
  lawLandOf,
  LAENDER,
  LAND_NAME,
  buchOrg,
  mitFeiertagSchalter,
  mitLand,
  minutenOf,
  monatName,
  monatsZeitraum,
  sollOf,
  sollText,
  stunden2,
  stundenText,
  stundenzettel,
  tageDerPerson,
  tagKurz,
  uhr,
  kurzUndUnmarkiert,
  wochenStunden,
  zeitAktiv,
  zeitenAusFormular,
  zeitraumSumme,
  zeitVerfuegbar,
  type TagZeile,
} from '../zeit/logic';
import { MiniBand } from '../zeit/Tagesband';
import { arbeitszeitbuchHtml, stundenzettelHtml } from '../zeit/zeitDruck';
import { zeitSheets } from '../zeit/zeitExport';
import { Times } from './Times';

type Reiter = 'person' | 'auftrag';

export function Arbeitszeit() {
  const { org } = usePinn();
  const [params, setParams] = useSearchParams();
  if (!zeitVerfuegbar(org)) return <Times />;
  const reiter: Reiter = params.get('ansicht') === 'auftrag' ? 'auftrag' : 'person';
  const setReiter = (r: Reiter) => {
    const p = new URLSearchParams(params);
    if (r === 'auftrag') p.set('ansicht', 'auftrag');
    else p.delete('ansicht');
    setParams(p, { replace: true });
  };
  return (
    <>
      <h1>Arbeitszeit</h1>
      <div className="pinn-toolbar">
        <Segmented<Reiter>
          label="Ansicht"
          value={reiter}
          onChange={setReiter}
          options={[
            { value: 'person', label: 'Je Person' },
            { value: 'auftrag', label: 'Je Auftrag' },
          ]}
        />
      </div>
      {reiter === 'person' ? <Arbeitszeitbuch /> : <Times titel={false} />}
    </>
  );
}

interface Person {
  id: string;
  userId: string | null;
  name: string;
  rolle: PinnMember['role'] | null;
  aktiv: boolean;
  color: string;
}
/** Schlüssel einer Person: Konto-ID, bei gelöschtem Konto der gespeicherte Name. */
const personKey = (b: Pick<ZeitBlock, 'user_id' | 'user_name'>) => b.user_id ?? `name:${b.user_name}`;

function Arbeitszeitbuch() {
  const { data, org: orgRoh, members, me, role, canManage, isOwner, version, refreshOrg } = usePinn();
  const sheet = useJobSheet();
  const [params, setParams] = useSearchParams();
  const [anker, setAnker] = useState(() => new Date());
  const { from, to } = monatsZeitraum(anker);
  const now = useNow(true, 60000);
  // Am Bildschirm: gewähltes Land, sonst das der Zeitzone. Druck und Excel müssen auf jedem Gerät gleich sein: ohne Land neutral
  const org = useMemo(() => mitLand(orgRoh), [orgRoh]);
  const buch = buchOrg(orgRoh);
  const land = lawLandOf(org.land);
  const soll = sollOf(org);
  const teamAbo = Math.max(org.seat_limit, org.seat_override ?? 0) > 1;

  // zwei Tage Vorlauf (Ruhezeit zum Vortag, Nachtschicht), zwei Tage Nachlauf (eine Schicht kann über das Monatsende hinausgehen)
  const st = useAsync(() => data.zeit(addDays(from, -2), addDays(to, 2)), [data, from.getTime()]);
  const first = useRef(version);
  useEffect(() => {
    if (version !== first.current) st.refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version]);
  useLiveRefresh([st.refresh], 60000);
  const blocks = useMemo(() => st.data ?? [], [st.data]);

  const personen = useMemo<Person[]>(() => {
    const out = new Map<string, Person>();
    members.forEach((m, i) => {
      if (role === 'worker' && m.user_id !== me.user_id) return;
      const hat = blocks.some((b) => b.user_id === m.user_id);
      if (role === 'worker' || hat || (m.active && (m.role === 'worker' || m.role === 'dispatcher')))
        out.set(m.user_id, { id: m.user_id, userId: m.user_id, name: memberName(m), rolle: m.role, aktiv: m.active, color: memberColor(m, i) });
    });
    for (const b of blocks)
      if (!out.has(personKey(b)) && role !== 'worker')
        out.set(personKey(b), { id: personKey(b), userId: b.user_id, name: b.user_name || 'Ohne Namen', rolle: null, aktiv: false, color: '#94a3b8' });
    const rang = (p: Person) => (p.rolle === 'worker' ? 0 : p.rolle === 'owner' ? 1 : p.rolle === 'dispatcher' ? 2 : 3);
    return [...out.values()].sort((a, b) => Number(b.aktiv) - Number(a.aktiv) || rang(a) - rang(b) || a.name.localeCompare(b.name, 'de'));
  }, [members, blocks, role, me.user_id]);
  const wunsch = params.get('person');
  const person = personen.find((p) => p.id === wunsch) ?? (role === 'worker' ? personen.find((p) => p.id === me.user_id) : null) ?? personen[0] ?? null;
  const setPerson = (id: string) => {
    const p = new URLSearchParams(params);
    p.set('person', id);
    setParams(p, { replace: true });
  };

  const blocksVon = (p: Person) => blocks.filter((b) => personKey(b) === p.id);
  const tage = useMemo(() => (person ? tageDerPerson(blocksVon(person), from, to, org, now) : []), [person, blocks, from.getTime(), to.getTime(), org, now]); // eslint-disable-line react-hooks/exhaustive-deps
  const summe = useMemo(() => zeitraumSumme(tage, org, now), [tage, org, now]);
  const [tagOffen, setTagOffen] = useState<string | null>(null);
  const [zettel, setZettel] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);
  const titel = `${monatName(from.getMonth(), land)} ${from.getFullYear()}`;
  const buero = person?.rolle === 'dispatcher';
  const darfKorr = canManage && !!person && !(buero && !teamAbo);

  const step = (n: number) => setAnker((a) => new Date(a.getFullYear(), a.getMonth() + n, 1));
  /** Tage des Monats und die Abschnitte dazu, für Druck und Excel. Geladen sind auch Tage davor und danach, die zählen hier nicht. */
  const monatVon = (p: Person, jetzt: number) => {
    const zeilen = tageDerPerson(blocksVon(p), from, to, buch, jetzt);
    return { name: p.name, tage: zeilen, blocks: abschnitteDerTage(zeilen) };
  };

  function druckeBuch(alle: boolean) {
    setFehler(null);
    const jetzt = Date.now();
    const liste = alle ? personen.map((p) => monatVon(p, jetzt)).filter((p) => p.blocks.length > 0) : person ? [monatVon(person, jetzt)] : [];
    void openReportWindowAfter(async () => {
      const verlauf = await data.zeitVerlauf(liste.flatMap((p) => p.blocks.map((b) => b.id)));
      return arbeitszeitbuchHtml({
        orgName: org.name,
        monat: from,
        land: lawLandOf(buch.land),
        soll: sollOf(buch),
        ohneLand: !orgRoh.land,
        personen: liste.map((p) => ({ ...p, verlauf })),
        now: jetzt,
      });
    })
      .then((ok) => !ok && setFehler('Das Druckfenster wurde blockiert. Bitte Pop-ups für dieses Dashboard erlauben und erneut versuchen.'))
      .catch((e) => setFehler(e instanceof Error ? e.message : String(e)));
  }

  async function excel() {
    const n = Date.now();
    const liste = role === 'worker' ? personen.filter((p) => p.id === me.user_id).map((p) => monatVon(p, n)) : personen.map((p) => monatVon(p, n)).filter((p) => p.blocks.length > 0);
    const sheets = zeitSheets({
      orgName: org.name,
      zeitraum: titel,
      land: lawLandOf(buch.land),
      zone: excelZone(orgRoh.land),
      ohneLand: !orgRoh.land,
      personen: liste,
      now: n,
    });
    await downloadXlsx(`Laufzettel_Arbeitszeiten_${dayKey(from).slice(0, 7)}`, sheets, { title: `Laufzettel Arbeitszeiten ${titel}`, creator: 'Laufzettel', timeZone: excelZone(orgRoh.land) });
  }

  const tagZeile = tagOffen ? tage.find((t) => t.key === tagOffen) ?? null : null;

  return (
    <>
      {!zeitAktiv(org) && (
        <div className="info-box">
          Die Zeiterfassung ist für diesen Betrieb ausgeschaltet — die App stempelt keine neuen Zeiten. {isOwner ? 'Einschalten kannst du unten bei „Einstellungen Zeiterfassung“.' : 'Einschalten kann der Chef.'}
          {' '}Bisherige Zeiten bleiben hier lesbar.
        </div>
      )}
      {zeitAktiv(org) && !orgRoh.land && role !== 'worker' && (
        <div className="info-box">
          <b>In welchem Land arbeitet dein Betrieb?</b> {isOwner ? 'Wähle es unten bei „Einstellungen Zeiterfassung“.' : 'Einstellen kann es der Chef.'} Bis dahin stehen Arbeitszeitbuch und Excel ohne Feiertage, Soll und Gesetzes-Hinweise.
        </div>
      )}

      {role !== 'worker' && (
        <div className="zt-people" role="group" aria-label="Person">
          {personen.map((p) => (
            <button key={p.id} type="button" className={person?.id === p.id ? 'on' : ''} aria-pressed={person?.id === p.id} onClick={() => setPerson(p.id)}>
              {p.name}
              {p.rolle === 'dispatcher' && <span className="muted"> · Büro</span>}
              {!p.aktiv && <span className="muted"> · {p.userId ? 'ausgetreten' : 'Konto gelöscht'}</span>}
            </button>
          ))}
        </div>
      )}

      <div className="zt-toolbar">
        <div className="pinn-datenav">
          <button type="button" className="btn ghost small" onClick={() => step(-1)} aria-label="Monat zurück">
            <ChevronLeft className="i" aria-hidden />
          </button>
          <button type="button" className="btn ghost small" onClick={() => setAnker(new Date())}>
            Aktuell
          </button>
          <button type="button" className="btn ghost small" onClick={() => step(1)} aria-label="Monat weiter">
            <ChevronRight className="i" aria-hidden />
          </button>
          <span className="pinn-datelabel">{titel}</span>
        </div>
        <div className="spacer" />
        <button type="button" className="btn ghost small" onClick={() => setZettel(true)} disabled={!blocks.some((b) => b.art === 'auftrag')}>
          <FileText className="i" aria-hidden /> Stundenzettel
        </button>
        <ExcelButton className="btn ghost small" label={role === 'worker' ? 'Excel' : 'Excel (alle)'} onExport={excel} disabled={!blocks.length} />
        {role !== 'worker' && (
          <button type="button" className="btn ghost small" onClick={() => druckeBuch(true)} disabled={!blocks.length}>
            <Printer className="i" aria-hidden /> Alle als PDF
          </button>
        )}
        <button type="button" className="btn small" onClick={() => druckeBuch(false)} disabled={!person}>
          <Printer className="i" aria-hidden /> Arbeitszeitbuch PDF
        </button>
      </div>
      {fehler && <div className="error-box">{fehler}</div>}

      <LoadGuard state={st}>
        {() =>
          !person ? (
            <div className="empty">Noch keine Personen mit Zeiten.</div>
          ) : (
            <>
              <div className="kpi-grid pinn-kpis">
                <div className="kpi card">
                  <div className="kpi-label">Arbeitszeit {person.name}</div>
                  <div className="kpi-value">{fmtStd(summe.arbeit)}</div>
                  <div className="kpi-sub">{summe.tage} Arbeitstage · Pausen {fmtStd(summe.pause)}</div>
                </div>
                <div className="kpi card">
                  <div className="kpi-label">beim Kunden</div>
                  <div className="kpi-value">{fmtStd(summe.kunde)}</div>
                  <div className="kpi-sub">Fahrt & Sonstiges {fmtStd(summe.fahrt)}</div>
                </div>
                {summe.soll !== null && (
                  <div className="kpi card">
                    <div className="kpi-label">Soll bis heute / Saldo</div>
                    <div className="kpi-value">
                      <span className={`zt-saldo${(summe.saldo ?? 0) > 0 ? ' plus' : (summe.saldo ?? 0) < 0 ? ' minus' : ''}`}>{fmtSaldo(summe.saldo ?? 0)}</span>
                    </div>
                    <div className="kpi-sub">Soll {fmtStd(summe.soll)} · {sollText(soll)}</div>
                  </div>
                )}
                <div className="kpi card">
                  <div className="kpi-label">Hinweise</div>
                  <div className="kpi-value">{summe.hinweise || '—'}</div>
                  <div className="kpi-sub">Pause, Höchstzeit, Ruhezeit, Ende fehlt</div>
                </div>
              </div>

              {buero && !teamAbo && (
                <div className="info-box">Arbeitszeit fürs Büro gibt es ab Team 5 — im Gratis-Tarif stempelt das Büro nicht, und Chef oder Büro tragen hier nichts nach.</div>
              )}

              <div className="table-wrap pinn-table zt-table karten-dicht">
                <table>
                  <thead>
                    <tr>
                      <th>Tag</th>
                      <th className="num">Beginn</th>
                      <th className="num">Ende</th>
                      <th className="num hide-sm">Pause</th>
                      <th className="num">Arbeitszeit</th>
                      <th className="hide-sm">Tagesband</th>
                      <th className="hide-sm">Kunden</th>
                      <th>Kennzeichen</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tage.map((t) => (
                      <TagRow key={t.key} t={t} now={now} onOpen={() => setTagOffen(t.key)} />
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td colSpan={4}>
                        <b>Summe {titel}</b>
                      </td>
                      <td className="num">
                        <b>{fmtHM(summe.arbeit)}</b>
                      </td>
                      <td colSpan={3} className="muted small">
                        {stundenText(summe.arbeit)} Std. · davon beim Kunden {fmtHM(summe.kunde)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
              <p className="muted small pinn-foot">
                Arbeitszeit = Beginn bis Ende ohne Pausen; Fahrten zwischen Kunden zählen zur Arbeitszeit. Ein Arbeitstag gehört zum Tag seines Beginns. Zeiten
                entstehen in der App aus „Arbeit starten“/„Fertig“, „Pause“ und „Feierabend“. Klick auf einen Tag zeigt die Blöcke
                {canManage ? ' — dort korrigieren, nachtragen oder streichen (immer mit Grund, alles im Verlauf).' : '. Korrekturen macht Chef oder Büro; eigene Zeiten änderst du in der App (8 Tage).'}
              </p>
            </>
          )
        }
      </LoadGuard>

      {isOwner && <Einstellungen onSaved={refreshOrg} />}

      {tagZeile && person && (
        <TagBlatt
          t={tagZeile}
          person={person}
          monatBlocks={blocksVon(person)}
          darfKorr={darfKorr}
          bueroOhneAbo={buero && !teamAbo}
          now={now}
          onClose={() => setTagOffen(null)}
          onSaved={() => st.refresh()}
          onJob={(id) => sheet.openJob(id)}
        />
      )}
      {zettel && <ZettelBlatt blocks={blocks.filter((b) => Date.parse(b.beginn) >= from.getTime() && Date.parse(b.beginn) < to.getTime())} titel={titel} onClose={() => setZettel(false)} />}
    </>
  );
}

/** Kurzform eines Hinweises für die Tabelle (der volle Text steht im Tooltip und im Tag-Blatt). */
function hinweisKurz(h: string): string {
  if (/^Ende fehlt/.test(h)) return 'Ende fehlt';
  if (/Pause/.test(h)) return 'Pause zu kurz';
  if (/Höchstgrenze/.test(h)) return 'über Höchstzeit';
  if (/Ruhezeit/.test(h)) return 'Ruhezeit kurz';
  if (/überschneiden/.test(h)) return 'Überschneidung';
  return h.slice(0, 40);
}

function TagRow({ t, now, onOpen }: { t: TagZeile; now: number; onOpen: () => void }) {
  const d = new Date(`${t.key}T12:00:00`);
  const we = d.getDay() === 0 || d.getDay() === 6;
  const t0 = new Date(`${t.key}T00:00:00`).getTime();
  const leer = !t.blocks.length;
  const tags: { k: string; c: string }[] = [];
  if (t.korrigiert) tags.push({ k: '✎ korrigiert', c: 'k' });
  if (t.nachgereicht) tags.push({ k: '⧗ nachgereicht', c: 'n' });
  if (t.nachgetragen) tags.push({ k: 'selbst nachgetragen', c: '' });
  if (t.gestrichen.length) tags.push({ k: `${t.gestrichen.length} gestrichen`, c: '' });
  for (const h of t.hinweise) tags.push({ k: hinweisKurz(h), c: 'w' });
  const zukunft = t.key > dayKey(new Date(now));
  return (
    <tr
      className={`zt-row${leer ? ' frei' : ''}${we ? ' we' : ''}`}
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onOpen())}
      title={t.hinweise.join('\n') || undefined}
    >
      <td>
        <b>{tagKurz(t.key)}</b>
        {t.feiertag && <div className="muted small">{t.feiertag}</div>}
      </td>
      <td className="num">{t.beginn ? uhr(t.beginn) : zukunft ? '' : '—'}</td>
      <td className="num">{t.ende ? uhr(t.ende) : t.endeFehlt ? <span className="zt-tag w">fehlt</span> : t.offen ? 'läuft' : ''}</td>
      <td className="num hide-sm">{t.summen.pause ? fmtHM(t.summen.pause) : ''}</td>
      <td className="num">{leer ? '' : <b>{fmtHM(t.summen.arbeit)}</b>}</td>
      <td className="hide-sm zt-band">{!leer && <MiniBand segs={bandSegmente(t.blocks, t0 + 5 * 3_600_000, t0 + 21 * 3_600_000, now)} von={t0 + 5 * 3_600_000} bis={t0 + 21 * 3_600_000} />}</td>
      <td className="hide-sm wrap">{t.kunden.join(', ')}</td>
      <td>
        <div className="zt-tags">
          {tags.map((x, i) => (
            <span key={i} className={`zt-tag ${x.c}`}>
              {x.k}
            </span>
          ))}
        </div>
      </td>
    </tr>
  );
}

// ---------------------------------------------------------------- Tag-Blatt: Blöcke, Korrigieren, Nachtragen, Streichen, Verlauf

interface FormWerte {
  art: ZeitArt;
  beginn: string;
  ende: string;
  folgetag: boolean;
  jobId: string;
  grund: string;
}

function TagBlatt({
  t,
  person,
  monatBlocks,
  darfKorr,
  bueroOhneAbo,
  now,
  onClose,
  onSaved,
  onJob,
}: {
  t: TagZeile;
  person: Person;
  monatBlocks: ZeitBlock[];
  darfKorr: boolean;
  bueroOhneAbo: boolean;
  now: number;
  onClose: () => void;
  onSaved: () => void;
  onJob: (id: string) => void;
}) {
  const { data } = usePinn();
  // Unter 30 Sek. ohne Kennzeichen (Pause und sofort Weiter) ausblenden — gerundet 0:00 (Klicktest 01.12.)
  const alle = useMemo(() => [...t.blocks, ...t.gestrichen].filter((b) => !kurzUndUnmarkiert(b)).sort((a, b) => a.beginn.localeCompare(b.beginn)), [t]);
  const verlauf = useAsync(() => data.zeitVerlauf(alle.map((b) => b.id)), [data, alle.map((b) => b.id).join(',')]);
  const [edit, setEdit] = useState<string | null>(null);
  const [strich, setStrich] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);
  const t0 = new Date(`${t.key}T00:00:00`).getTime();
  const segs = bandSegmente(t.blocks, t0, t0 + 30 * 3_600_000, now);
  const von = Math.min(t0 + 5 * 3_600_000, ...segs.map((s) => s.von));
  const bis = Math.max(t0 + 21 * 3_600_000, ...segs.map((s) => s.bis));
  // Aufträge zur Auswahl: alle, an denen die Person im Monat war
  const auftraege = useMemo(() => {
    const m = new Map<string, string>();
    for (const b of monatBlocks) if (b.art === 'auftrag' && b.job_id && !m.has(b.job_id)) m.set(b.job_id, b.kunde ?? 'Auftrag');
    return [...m.entries()];
  }, [monatBlocks]);

  async function speichern(id: string, w: FormWerte, neu: boolean, basisTag: string, alt?: ZeitBlock) {
    setFehler(null);
    const z = zeitenAusFormular(w, basisTag, alt);
    if (z.fehler !== null) return setFehler(z.fehler);
    if (!grundOk(w.grund)) return setFehler('Bitte einen Grund angeben (mindestens 3 Zeichen).');
    setBusy(true);
    try {
      await data.zeitKorrigieren({ id, userId: neu ? person.userId : null, art: w.art, beginn: z.beginn, ende: z.ende, jobId: w.art === 'auftrag' ? w.jobId || null : null, grund: w.grund.trim() });
      setEdit(null);
      onSaved();
      verlauf.refresh();
    } catch (e) {
      setFehler(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function streichen(id: string, grund: string) {
    setFehler(null);
    if (!grundOk(grund)) return setFehler('Bitte einen Grund angeben (mindestens 3 Zeichen).');
    setBusy(true);
    try {
      await data.zeitStreichen(id, grund.trim());
      setStrich(null);
      onSaved();
      verlauf.refresh();
    } catch (e) {
      setFehler(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  const neuId = useMemo(() => newId(), [t.key, edit === 'neu']); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Sheet title={`${tagKurz(t.key)} · ${person.name}`} onClose={onClose} dirty={!!edit || !!strich} wide>
      <div className="muted small" style={{ marginBottom: 8 }}>
        {t.blocks.length ? (
          <>
            Arbeitszeit <b>{fmtStd(t.summen.arbeit)}</b> · beim Kunden {fmtStd(t.summen.kunde)} · Pause {fmtStd(t.summen.pause)}
            {t.soll ? ` · Soll ${fmtStd(t.soll)}` : ''}
          </>
        ) : (
          'An diesem Tag gibt es keine gezählten Zeiten.'
        )}
      </div>
      {t.blocks.length > 0 && <MiniBand segs={segs} von={von} bis={bis} now={now} gross />}
      {t.hinweise.length > 0 && (
        <div className="info-box" style={{ marginTop: 10 }}>
          {t.hinweise.map((h, i) => (
            <div key={i}>{h}</div>
          ))}
        </div>
      )}
      {fehler && <div className="error-box">{fehler}</div>}

      <div className="zt-blocks">
        {alle.map((b) => {
          const aktiv = istAktiv(b);
          return (
            <div key={b.id} className={`zt-block a-${b.art}${aktiv ? '' : ' gestrichen'}`}>
              <div className="zt-block-top">
                <b>
                  {ART_LABEL[b.art]}
                  {b.art === 'auftrag' && b.kunde ? ` · ${b.kunde}` : ''}
                </b>
                <span className="zt-block-time">
                  {uhr(b.beginn)}–{b.ende ? uhr(b.ende) : 'offen'}
                  {b.ende && dayKey(new Date(b.ende)) !== dayKey(new Date(b.beginn)) ? ' (+1)' : ''} · {fmtHM(minutenOf(b, now))}
                </span>
              </div>
              <div className="zt-tags" style={{ marginTop: 4 }}>
                {kennzeichen(b).map((k, i) => (
                  <span key={i} className={`zt-tag ${k.startsWith('✎') ? 'k' : k.startsWith('⧗') ? 'n' : ''}`}>
                    {k}
                  </span>
                ))}
                {b.korrektur_grund && <span className="muted small">„{b.korrektur_grund}“</span>}
                {b.gestrichen_grund && <span className="muted small">„{b.gestrichen_grund}“</span>}
              </div>
              <div className="zt-block-actions">
                {b.job_id && (
                  <button type="button" className="btn ghost small" onClick={() => onJob(b.job_id!)}>
                    Auftrag öffnen
                  </button>
                )}
                {darfKorr && aktiv && (
                  <>
                    <button type="button" className="btn ghost small" onClick={() => setEdit(edit === b.id ? null : b.id)} disabled={busy}>
                      Korrigieren
                    </button>
                    <button type="button" className="btn ghost small" onClick={() => setStrich(strich === b.id ? null : b.id)} disabled={busy}>
                      Streichen
                    </button>
                  </>
                )}
              </div>
              {edit === b.id && (
                <BlockForm
                  start={{
                    art: b.art,
                    beginn: uhr(b.beginn),
                    ende: b.ende ? uhr(b.ende) : '',
                    folgetag: !!b.ende && dayKey(new Date(b.ende)) !== dayKey(new Date(b.beginn)),
                    jobId: b.job_id ?? '',
                    grund: '',
                  }}
                  auftraege={auftraege}
                  busy={busy}
                  label="Korrektur speichern"
                  onCancel={() => setEdit(null)}
                  onSave={(w) => void speichern(b.id, w, false, dayKey(new Date(b.beginn)), b)}
                />
              )}
              {strich === b.id && <StreichForm busy={busy} onCancel={() => setStrich(null)} onSave={(g) => void streichen(b.id, g)} />}
            </div>
          );
        })}
      </div>

      {darfKorr && person.userId && edit !== 'neu' && (
        <button type="button" className="btn ghost" onClick={() => setEdit('neu')}>
          <Timer className="i" aria-hidden /> Block für {person.name} nachtragen
        </button>
      )}
      {bueroOhneAbo && <div className="info-box">Arbeitszeit fürs Büro gibt es ab Team 5.</div>}
      {edit === 'neu' && (
        <BlockForm
          start={{ art: person.rolle === 'dispatcher' ? 'sonst' : 'fahrt', beginn: '07:00', ende: '', folgetag: false, jobId: '', grund: '' }}
          auftraege={auftraege}
          busy={busy}
          label="Nachtragen"
          onCancel={() => setEdit(null)}
          onSave={(w) => void speichern(neuId, w, true, t.key)}
        />
      )}

      <h3 style={{ marginTop: 18 }}>Verlauf dieses Tages</h3>
      <LoadGuard state={verlauf} empty={<div className="muted small">Keine Änderungen.</div>}>
        {(v) =>
          v.length ? (
            <div>
              {v.map((a) => (
                <VerlaufZeile key={a.id} a={a} />
              ))}
            </div>
          ) : (
            <div className="muted small">Keine Änderungen — alles so, wie es gestempelt wurde.</div>
          )
        }
      </LoadGuard>
      <p className="muted small" style={{ marginTop: 12 }}>
        Nichts wird still überschrieben: alter Wert, wer, wann und warum stehen im Verlauf und als Fußnote im Arbeitszeitbuch. Die Person sieht die Korrektur in ihrer App.
      </p>
    </Sheet>
  );
}

function VerlaufZeile({ a }: { a: ZeitAenderung }) {
  return (
    <div className={`zt-audit${a.art === 'selbst' ? ' selbst' : ''}`}>
      {datumLang(a.at)} {uhr(a.at)} · <b>{a.actor_name || 'Unbekannt'}</b>
      {a.actor_rolle ? ` (${ROLE_LABEL[a.actor_rolle]})` : ''} · {a.art === 'selbst' ? 'selbst geändert: ' : ''}
      {aenderungText(a)}
      {a.grund ? ` · „${a.grund}“` : ''}
    </div>
  );
}

function BlockForm({
  start,
  auftraege,
  busy,
  label,
  onCancel,
  onSave,
}: {
  start: FormWerte;
  auftraege: [string, string][];
  busy: boolean;
  label: string;
  onCancel: () => void;
  onSave: (w: FormWerte) => void;
}) {
  const [w, setW] = useState<FormWerte>(start);
  const set = <K extends keyof FormWerte>(k: K, v: FormWerte[K]) => setW((x) => ({ ...x, [k]: v }));
  return (
    <form
      className="zt-form"
      onSubmit={(e) => {
        e.preventDefault();
        onSave(w);
      }}
    >
      <label className="field">
        Art
        <select value={w.art} onChange={(e) => set('art', e.target.value as ZeitArt)}>
          {ARTEN.map((a) => (
            <option key={a} value={a}>
              {ART_LABEL[a]}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        Beginn
        <input type="time" value={w.beginn} onChange={(e) => set('beginn', e.target.value)} required data-autofocus />
      </label>
      <label className="field">
        {start.ende ? 'Ende' : 'Ende (leer = offen)'}
        <input type="time" value={w.ende} onChange={(e) => set('ende', e.target.value)} />
      </label>
      <label className="checkbox-field">
        <input type="checkbox" checked={w.folgetag} onChange={(e) => set('folgetag', e.target.checked)} /> Ende am Folgetag
      </label>
      {w.art === 'auftrag' && (
        <label className="field zt-wide">
          Auftrag
          <select value={w.jobId} onChange={(e) => set('jobId', e.target.value)}>
            <option value="">ohne Auftrag</option>
            {auftraege.map(([id, k]) => (
              <option key={id} value={id}>
                {k}
              </option>
            ))}
          </select>
        </label>
      )}
      <label className="field zt-wide">
        Grund (Pflicht, steht im Verlauf und im Arbeitszeitbuch)
        <input value={w.grund} maxLength={300} onChange={(e) => set('grund', e.target.value)} placeholder="z. B. Feierabend vergessen, laut Telefonat bis 17:30" />
      </label>
      <div className="row zt-wide" style={{ gap: 8 }}>
        <button type="submit" className="btn small" disabled={busy || !grundOk(w.grund)}>
          {busy ? 'Speichert …' : label}
        </button>
        <button type="button" className="btn ghost small" onClick={onCancel} disabled={busy}>
          Abbrechen
        </button>
      </div>
    </form>
  );
}

function StreichForm({ busy, onCancel, onSave }: { busy: boolean; onCancel: () => void; onSave: (grund: string) => void }) {
  const [g, setG] = useState('');
  return (
    <form
      className="zt-form"
      onSubmit={(e) => {
        e.preventDefault();
        onSave(g);
      }}
    >
      <label className="field zt-wide">
        Grund fürs Streichen (Pflicht) — der Block bleibt durchgestrichen sichtbar und zählt nicht mehr
        <input value={g} maxLength={300} onChange={(e) => setG(e.target.value)} placeholder="z. B. doppelt erfasst" data-autofocus />
      </label>
      <div className="row zt-wide" style={{ gap: 8 }}>
        <button type="submit" className="btn small" disabled={busy || !grundOk(g)}>
          {busy ? 'Streicht …' : 'Streichen'}
        </button>
        <button type="button" className="btn ghost small" onClick={onCancel} disabled={busy}>
          Abbrechen
        </button>
      </div>
    </form>
  );
}

// ---------------------------------------------------------------- Stundenzettel

function ZettelBlatt({ blocks, titel, onClose }: { blocks: ZeitBlock[]; titel: string; onClose: () => void }) {
  const { data, org } = usePinn();
  const [je, setJe] = useState<'auftrag' | 'kunde'>('auftrag');
  const [anfahrt, setAnfahrt] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);
  const now = Date.now();
  const gruppen = useMemo(() => {
    const m = new Map<string, { key: string; jobId: string | null; kunde: string; min: number; tage: Set<string>; personen: Set<string> }>();
    for (const b of blocks) {
      if (b.art !== 'auftrag' || !istAktiv(b)) continue;
      const key = je === 'auftrag' ? (b.job_id ?? `k:${b.kunde ?? ''}`) : `k:${b.kunde ?? ''}`;
      const g = m.get(key) ?? { key, jobId: je === 'auftrag' ? b.job_id : null, kunde: b.kunde ?? 'ohne Kunde', min: 0, tage: new Set<string>(), personen: new Set<string>() };
      g.min += minutenOf(b, now);
      g.tage.add(dayKey(new Date(b.beginn)));
      g.personen.add(b.user_name);
      m.set(key, g);
    }
    return [...m.values()].sort((a, b) => a.kunde.localeCompare(b.kunde, 'de'));
  }, [blocks, je, now]);

  function drucke(g: (typeof gruppen)[number]) {
    setFehler(null);
    void openReportWindowAfter(async () => {
      const job = g.jobId ? await data.job(g.jobId) : null;
      const zeilen = stundenzettel(blocks, g.jobId ? { jobId: g.jobId } : { kunde: g.kunde }, anfahrt, job?.assignee_id ?? null, Date.now());
      return stundenzettelHtml({
        orgName: org.name,
        titel: job?.customer_name || g.kunde,
        unter: job ? [job.title, job.address].filter(Boolean).join(' · ') : null,
        zeilen,
        notiz: job?.done_note ?? null,
        now: Date.now(),
      });
    })
      .then((ok) => !ok && setFehler('Das Druckfenster wurde blockiert. Bitte Pop-ups für dieses Dashboard erlauben und erneut versuchen.'))
      .catch((e) => setFehler(e instanceof Error ? e.message : String(e)));
  }

  return (
    <Sheet title={`Stundenzettel · ${titel}`} onClose={onClose}>
      <p className="muted small">Zeiten „beim Kunden“ zum Gegenzeichnen — je Person eine Zeile, Helfer mit eigener Zeile.</p>
      <div className="row" style={{ gap: 12, flexWrap: 'wrap', marginBottom: 10 }}>
        <Segmented<'auftrag' | 'kunde'>
          label="Gruppierung"
          value={je}
          onChange={setJe}
          options={[
            { value: 'auftrag', label: 'je Auftrag' },
            { value: 'kunde', label: 'je Kunde' },
          ]}
        />
        <label className="checkbox-field">
          <input type="checkbox" checked={anfahrt} onChange={(e) => setAnfahrt(e.target.checked)} /> Anfahrt ausweisen
        </label>
      </div>
      {fehler && <div className="error-box">{fehler}</div>}
      {gruppen.length === 0 ? (
        <div className="empty">In diesem Monat gibt es keine Zeiten beim Kunden.</div>
      ) : (
        <div className="table-wrap pinn-table">
          <table>
            <thead>
              <tr>
                <th>Kunde</th>
                <th className="num">Tage</th>
                <th className="num">Std.</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {gruppen.map((g) => (
                <tr key={g.key}>
                  <td className="wrap">
                    <b>{g.kunde}</b>
                    <div className="muted small">{[...g.personen].join(', ')}</div>
                  </td>
                  <td className="num">{g.tage.size}</td>
                  <td className="num">{stunden2(g.min).toLocaleString('de-DE', { minimumFractionDigits: 2 })}</td>
                  <td className="num">
                    <button type="button" className="btn ghost small" onClick={() => drucke(g)}>
                      <Printer className="i" aria-hidden /> Drucken
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Sheet>
  );
}

// ---------------------------------------------------------------- Einstellungen (nur Chef)

const TAGE_REIHE: [number, string][] = [
  [1, 'Mo'],
  [2, 'Di'],
  [3, 'Mi'],
  [4, 'Do'],
  [5, 'Fr'],
  [6, 'Sa'],
  [0, 'So'],
];

const DACH_WAHL = LAENDER.map((l) => ({ value: l as string, label: LAND_NAME[l] }));

function Einstellungen({ onSaved }: { onSaved: () => void }) {
  const { data, org } = usePinn();
  const [an, setAn] = useState(!!org.zeit_an);
  const [land, setLand] = useState<string>(org.land ?? '');
  const [frei, setFrei] = useState<boolean | null>(org.feiertag_frei ?? null);
  const [std, setStd] = useState(org.soll_woche_min ? String(Math.round((org.soll_woche_min / 60) * 100) / 100).replace('.', ',') : '');
  const [tage, setTage] = useState<number[]>(org.soll_tage?.length ? org.soll_tage : [1, 2, 3, 4, 5]);
  const [busy, setBusy] = useState(false);
  const [meldung, setMeldung] = useState<{ ok: boolean; text: string } | null>(null);
  const [offen, setOffen] = useState(!org.zeit_an);

  // anderes Land als DE/AT/CH: neutral, mit seinen Feiertagen (wie die App)
  const anderes = lawLandOf(land) === 'XX';
  const mitSchalter = mitFeiertagSchalter(land, org);
  const alleFrei = feiertageAlleFrei(land, frei);
  const satz = landHinweis(land, landName(land), frei);

  async function speichern() {
    setMeldung(null);
    const min = std.trim() ? wochenStunden(std) : null;
    if (std.trim() && min === null) return setMeldung({ ok: false, text: 'Normalarbeitszeit bitte als Stunden je Woche eingeben, z. B. 40 oder 38,5 (höchstens 80).' });
    if (min !== null && !tage.length) return setMeldung({ ok: false, text: 'Bitte mindestens einen Arbeitstag wählen.' });
    setBusy(true);
    try {
      await data.setZeitEinstellungen({ zeit_an: an, land: land || null, soll_woche_min: min, soll_tage: [...tage].sort((a, b) => a - b), ...(mitSchalter && frei !== (org.feiertag_frei ?? null) ? { feiertag_frei: frei } : {}) });
      onSaved();
      setMeldung({ ok: true, text: 'Gespeichert.' });
    } catch (e) {
      setMeldung({ ok: false, text: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <details className="card zt-card" open={offen} onToggle={(e) => setOffen((e.target as HTMLDetailsElement).open)} style={{ marginTop: 18 }}>
      <summary>
        <b>
          <Settings2 className="i" aria-hidden /> Einstellungen Zeiterfassung
        </b>
        <span className="muted small"> — {org.zeit_an ? 'an' : 'aus'} · {org.land ? landName(org.land) : 'Land nicht gewählt'} · {sollText(sollOf(org))}</span>
      </summary>
      <div style={{ marginTop: 12 }}>
        <button type="button" role="switch" aria-checked={an} className={`pinn-switch plain${an ? ' on' : ''}`} onClick={() => setAn(!an)}>
          <span className="pinn-switch-knob" aria-hidden /> Zeiterfassung {an ? 'an' : 'aus'}
        </button>
        <p className="muted small">
          Die App stempelt aus „Arbeit starten“/„Fertig“, „Pause“ und „Feierabend“ — ohne Standort.{' '}
          {anderes ? (
            'Informiere dein Team vorher. Welche Regeln für die Aufzeichnung gelten, hängt vom Land ab.'
          ) : (
            <>
              Du bist als Betrieb für die Arbeitszeitaufzeichnung
              verantwortlich: Sag deinem Team Bescheid, dass Chef und Büro die Zeiten sehen. Gibt es einen Betriebsrat, kann eine Betriebsvereinbarung nötig sein (AT §§ 96, 96a ArbVG; DE § 87
              Abs. 1 Nr. 6 BetrVG).
            </>
          )}
        </p>
        <div className="zt-settings">
          <label className="field">
            Land (Gesetzes-Hinweise, Feiertage)
            <select value={land} onChange={(e) => setLand(e.target.value)}>
              <option value="">Bitte wählen</option>
              {landWahl(DACH_WAHL, org.land ?? '').map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            Normalarbeitszeit (Std./Woche, leer = keine Überstunden-Anzeige)
            <input value={std} inputMode="decimal" placeholder="z. B. 40" onChange={(e) => setStd(e.target.value)} />
          </label>
          <div className="field">
            <span>Arbeitstage</span>
            <div className="zt-days" role="group" aria-label="Arbeitstage">
              {TAGE_REIHE.map(([d, l]) => (
                <button key={d} type="button" className={tage.includes(d) ? 'on' : ''} aria-pressed={tage.includes(d)} onClick={() => setTage((x) => (x.includes(d) ? x.filter((y) => y !== d) : [...x, d]))}>
                  {l}
                </button>
              ))}
            </div>
          </div>
        </div>
        {satz && (
          <p className="muted small" style={{ marginTop: 10 }}>
            {satz}
          </p>
        )}
        {mitSchalter && (
          <>
            <button type="button" role="switch" aria-checked={alleFrei} className={`pinn-switch plain${alleFrei ? ' on' : ''}`} onClick={() => setFrei(!alleFrei)}>
              <span className="pinn-switch-knob" aria-hidden /> An Feiertagen kein Soll
            </button>
            <p className="muted small">Einschalten, wenn dein Betrieb an den landesweiten Feiertagen geschlossen hat.</p>
          </>
        )}
        <div className="row" style={{ gap: 10, marginTop: 12 }}>
          <button type="button" className="btn small" onClick={() => void speichern()} disabled={busy}>
            {busy ? 'Speichert …' : 'Einstellungen speichern'}
          </button>
          {meldung && <span className={meldung.ok ? 'muted small' : 'error-box'}>{meldung.text}</span>}
        </div>
      </div>
    </details>
  );
}
