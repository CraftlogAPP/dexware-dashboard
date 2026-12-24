// Mietzeuge Web — Wohnung (Startseite): Stammdaten, Wohnungs-Paket, Kennzahlen, Kaution kurz, letzte Protokolle, Unterlagen.
import { Link } from 'react-router-dom';
import { BadgeCheck, ChevronRight, FileText } from 'lucide-react';
import { useMz } from '../context';
import { PaketHinweis, Pill, PhotoGrid, useSigned } from '../parts';
import { defectsOf, filePaths, isUnlocked, itemsOf, progress, protocolsOf, sealState } from '../lib/akte';
import { auszugLautProtokoll, depositStatus } from '../lib/deposit';
import { fmtDay, money } from '../lib/util';
import { DEPOSIT_KINDS, PROTOCOL_KINDS } from '../types';

const TONE = { red: 'red', amber: 'amber', green: 'green', muted: 'muted' } as const;

export function UebersichtPage() {
  const { flat, akte, land, base, app } = useMz();
  const urls = useSigned(filePaths([flat?.files]));
  if (!flat) {
    return (
      <div className="mz-page mz-narrow">
        <div className="mz-card mz-empty-card">
          <h2>Noch keine Wohnung</h2>
          <p className="muted">Leg deine Wohnung in der {app.name}-App an — danach siehst du sie mit allen Protokollen hier.</p>
        </div>
      </div>
    );
  }
  const protos = protocolsOf(akte, flat.id);
  const defects = defectsOf(akte, flat.id);
  const openDefects = defects.filter((d) => d.status !== 'fixed').length;
  const photos = protos.reduce((n, p) => n + progress(itemsOf(akte, p.id)).photos, 0);
  const dep = depositStatus(flat, land, undefined, auszugLautProtokoll(protos));
  const unlocked = isUnlocked(flat);
  return (
    <div className="mz-page">
      <header className="mz-head">
        <div>
          <div className="mz-label">{flat.is_demo ? 'Beispielwohnung' : flat.move_out ? 'Frühere Wohnung' : 'Deine Wohnung'}</div>
          <h1>{flat.name}</h1>
          <p className="muted">
            {[flat.address, flat.floor].filter(Boolean).join(' · ') || 'ohne Adresse'}
            {flat.land ? ` · ${flat.land}` : ''}
          </p>
        </div>
        {unlocked ? (
          <Pill tone="seal">
            <BadgeCheck className="i" aria-hidden /> Wohnungs-Paket
          </Pill>
        ) : (
          <Pill tone="muted">Gratis</Pill>
        )}
      </header>

      <div className="kpi-grid mz-kpis">
        <div className="kpi">
          <div className="kpi-label">Protokolle</div>
          <div className="kpi-value">{protos.length}</div>
          <div className="kpi-sub">{protos.filter((p) => sealState(p) === 'code').length} mit Prüfcode</div>
        </div>
        <div className="kpi">
          <div className="kpi-label">Mängel offen</div>
          <div className="kpi-value">{openDefects}</div>
          <div className="kpi-sub">{defects.length} insgesamt</div>
        </div>
        <div className="kpi">
          <div className="kpi-label">Fotos in Protokollen</div>
          <div className="kpi-value">{photos}</div>
          <div className="kpi-sub">jedes mit Prüfsumme</div>
        </div>
        <Link to={`${base}/kaution`} className={`kpi mz-kpi-link mz-tone-${TONE[dep.tone]}`}>
          <div className="kpi-label">Kaution</div>
          <div className="kpi-value mz-kpi-text">{dep.title}</div>
          <div className="kpi-sub">{dep.open !== null ? `offen: ${money(dep.open, land)}` : 'Betrag eintragen in der App'}</div>
        </Link>
      </div>

      <div className="mz-two">
        <section className="mz-card" aria-label="Mietverhältnis">
          <h2>Mietverhältnis</h2>
          <dl className="mz-dl">
            <dt>Einzug</dt>
            <dd>{flat.move_in ? fmtDay(flat.move_in) : '–'}</dd>
            <dt>Auszug</dt>
            <dd>{flat.move_out ? fmtDay(flat.move_out) : '–'}</dd>
            <dt>Vermieter/in</dt>
            <dd>{flat.landlord_name || '–'}</dd>
            {flat.manager_name ? (
              <>
                <dt>Hausverwaltung</dt>
                <dd>{flat.manager_name}</dd>
              </>
            ) : null}
            {flat.landlord_email ? (
              <>
                <dt>E-Mail</dt>
                <dd>
                  <a href={`mailto:${flat.landlord_email}`}>{flat.landlord_email}</a>
                </dd>
              </>
            ) : null}
            <dt>Kaltmiete</dt>
            <dd>{flat.rent_cold ? money(flat.rent_cold, land, 2) : '–'}</dd>
            <dt>Kaution</dt>
            <dd>
              {flat.deposit_amount ? `${money(flat.deposit_amount, land, 2)} · ${(DEPOSIT_KINDS[flat.deposit_kind ?? 'cash'] ?? DEPOSIT_KINDS.cash).label}` : '–'}
            </dd>
          </dl>
          {flat.notes ? <p className="mz-notes">{flat.notes}</p> : null}
        </section>

        <section className="mz-card" aria-label="Letzte Protokolle">
          <div className="mz-card-head">
            <h2>Protokolle</h2>
            <Link to={`${base}/protokolle`} className="btn ghost small">
              Alle <ChevronRight className="i" aria-hidden />
            </Link>
          </div>
          {protos.length ? (
            <ul className="mz-rows">
              {protos.slice(0, 4).map((p) => {
                const s = sealState(p);
                return (
                  <li key={p.id}>
                    <Link to={`${base}/protokolle/${p.id}`} className="mz-row-link">
                      <span>
                        <b>{PROTOCOL_KINDS[p.kind]?.label ?? 'Protokoll'}</b>
                        <span className="muted small"> · {fmtDay(p.date)}</span>
                      </span>
                      {s === 'code' ? <Pill tone="seal">Prüfcode</Pill> : s === 'hash' ? <Pill tone="green">abgeschlossen</Pill> : <Pill tone="muted">Entwurf</Pill>}
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="muted">Noch kein Protokoll. Das Einzugsprotokoll erstellst du in der App — Raum für Raum mit Fotos.</p>
          )}
        </section>
      </div>

      <section className="mz-card mz-docs" aria-label="Unterlagen">
        <h2>
          <FileText className="i" aria-hidden /> Unterlagen
        </h2>
        {flat.files?.length ? (
          <PhotoGrid files={flat.files} urls={urls} />
        ) : (
          <p className="muted">Mietvertrag und Kautionsbeleg legst du in der App unter der Wohnung ab.</p>
        )}
      </section>

      {!unlocked && !flat.is_demo && <PaketHinweis text="Prüfcode mit Server-Zeitstempel, Vergleich Einzug ↔ Auszug und weitere Wohnungen gehören zum Wohnungs-Paket." />}
    </div>
  );
}
