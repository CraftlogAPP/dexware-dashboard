// Knöpfe nur für Rollen, die der Server erlaubt (Qualitätsrunde 01.12.2026, Verwalter seit 12.12.2026): In allen 8
// Orts-Prüf-Apps legen Inhaber UND Verwalter Orte und Einheiten an und ändern sie (RLS site/unit insert+update über
// user_manager_org_ids() — NACHTRAG-VERWALTER-OBJEKTE-2026-12-12 der Apps; vorher nur der Inhaber). Mitarbeiter sehen
// weder „＋ … anlegen“ noch „Bearbeiten“. Pro holen bleibt beim Inhaber: Verwalter lesen im Grenz-Fenster „Pro bucht der
// Inhaber des Betriebs.“ statt des Kauf-Wegs. Prüfung erfassen, Mangel melden/beheben und Stornieren bleiben für alle.
// Fußzeile: Verwalter heißt „Verwalter“.
//   Aufruf:  node tests/pruefen-rollen.test.mjs
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { check, ende, lade, quelle } from './q-helfer.mjs';

const SEITEN = {
  leiterdex: ['Sites', 'SiteDetail'], feuerdex: ['Sites', 'SiteDetail'], toredex: ['Sites', 'SiteDetail'], gurtdex: ['Sites', 'SiteDetail'],
  hebedex: ['Sites', 'SiteDetail'], geruestdex: ['Sites', 'SiteDetail'], regaldex: ['Warehouses', 'WarehouseDetail'], spieldex: ['Playgrounds', 'PlaygroundDetail'],
};
for (const [a, seiten] of Object.entries(SEITEN)) {
  for (const p of seiten) {
    const q = quelle(`src/${a}/pages/${p}.tsx`);
    const knoepfe = [...q.matchAll(/<button\b[\s\S]*?<\/button>/g)].filter((m) => /＋|[A-Za-zäöü]+ bearbeiten|Bearbeiten/.test(m[0]) && !/Prüfung|Mangel|Schaden|Stornieren/.test(m[0].replace(/title="[^"]*"/g, '')));
    const ungeschuetzt = knoepfe.filter((m) => !/\{verwaltet && \(\s*$/.test(q.slice(Math.max(0, m.index - 120), m.index)));
    check(`${a}/${p}: ${knoepfe.length} Anlegen/Bearbeiten-Knöpfe für Inhaber und Verwalter`, knoepfe.length > 0 && ungeschuetzt.length === 0 && /const verwaltet = isOwnerOrAdmin\((org|orgCtx)\?\.role\);/.test(q) && !/\bisOwner\b/.test(q), ungeschuetzt.map((m) => m[0].slice(0, 80)));
    // Grenz-Fenster: Kauf-Weg nur für den Inhaber
    const abo = [...q.matchAll(/<Link className="btn ghost" to="\.\.\/abo">/g)];
    const aboOffen = abo.filter((m) => !/\{inhaber && \(\s*$/.test(q.slice(Math.max(0, m.index - 60), m.index)));
    const texte = [...q.matchAll(/\b(gateText|siteGateText)\(([A-Z]+_VOR_ORT)([^)]*)\)/g)];
    check(`${a}/${p}: Grenz-Fenster — „Abo ansehen“ und Kauf-Text nur für den Inhaber`, aboOffen.length === 0 && texte.every((m) => m[3] === ', inhaber') && (abo.length === 0 || /const inhaber = (org|orgCtx)\?\.role === 'owner';/.test(q)), { aboOffen: aboOffen.length, texte: texte.map((m) => m[0]) });
  }
  const prf = quelle(`src/${a}/pages/Inspections.tsx`);
  check(`${a}: „Prüfung erfassen“ bleibt für alle`, !/isOwner|verwaltet/.test(prf));
  const area = readdirSync(new URL(`../src/${a}/`, import.meta.url)).find((n) => /Area\.tsx$/.test(n));
  check(`${a}: Fußzeile nennt Verwalter „Verwalter“`, /Rolle: \{roleLabel\(data\.role\)\}/.test(quelle(`src/${a}/${area}`)));
}
for (const a of ['geruestdex', 'regaldex', 'spieldex']) {
  const d = quelle(`src/${a}/dialogs.tsx`);
  check(`${a}/dialogs: Grenz-Text beim Speichern nennt den Kauf-Weg nur dem Inhaber`, (d.match(/siteGateText\([A-Z]+_VOR_ORT, org\.role === 'owner'\)/g) || []).length === 2 && !/siteGateText\([A-Z]+_VOR_ORT\)/.test(d));
}

// Grenz-Texte: Inhaber lesen den Kauf-Weg, Verwalter „Pro bucht der Inhaber des Betriebs.“
const pro = await lade('src/pruefen/pro.ts');
const cfg = { freeUnits: 2, freeSites: 1, labels: { unit: { one: 'Leiter', many: 'Leitern' }, site: { one: 'Lager', many: 'Lager' } }, proHow: 'KAUFWEG.' };
check('gateText: Inhaber → Kauf-Weg, Verwalter → „Pro bucht der Inhaber des Betriebs.“',
  pro.gateText(cfg).endsWith('KAUFWEG.') && pro.gateText(cfg, true).endsWith('KAUFWEG.') && pro.gateText(cfg, false).endsWith(' Pro bucht der Inhaber des Betriebs.') && !pro.gateText(cfg, false).includes('KAUFWEG'));
check('siteGateText: ebenso', pro.siteGateText(cfg).endsWith('KAUFWEG.') && pro.siteGateText(cfg, false).endsWith(' Pro bucht der Inhaber des Betriebs.'));

// Import: Inhaber und Verwalter
const imp = quelle('src/pruefen/UnitImportPage.tsx');
check('Import-Seite: Inhaber und Verwalter (isOwnerOrAdmin), Grenz-Text mit inhaber', /const verwaltet = isOwnerOrAdmin\(org\?\.role\);/.test(imp) && /\{!verwaltet \|\| !org \? \(/.test(imp) &&
  imp.includes('importieren können nur der Inhaber und die Verwalter des Betriebs.') && /unitImportAdapter\(def, client, org, data, inhaber\)/.test(imp));
const iu = quelle('src/pruefen/importUnits.ts');
check('Import-Adapter: Grenz-Texte mit inhaber', iu.includes('${gateText(cfg, inhaber)}') && iu.includes('${siteGateText(cfg, inhaber)}') && !/\$\{(gate|siteGate)Text\(cfg\)\}/.test(iu));

// „Vor Ort“ (Handy-Ansicht im Browser): verwalten = Inhaber oder Verwalter
check('Vor Ort: Kontext hat verwaltet = isOwnerOrAdmin(role)', /verwaltet: isOwnerOrAdmin\(role\),/.test(quelle('src/pruefen/Scope.tsx')) && /verwaltet: boolean;/.test(quelle('src/pruefen/context.tsx')));
check('Vor Ort → Mehr: Rolle „Inhaber“ / „Verwalter“ / „Mitarbeiter“', quelle('src/pruefen/pages/Mehr.tsx').includes("{owner ? 'Inhaber' : verwaltet ? 'Verwalter' : 'Mitarbeiter'}"));
for (const p of ['Orte', 'Standort', 'Standorte']) {
  const q = quelle(`src/pruefen/pages/${p}.tsx`);
  check(`Vor Ort ${p}: Verwalten-Wege über verwaltet, Mitarbeiter fragen Inhaber oder Verwalter`, /\bverwaltet\b/.test(q) && !/\bowner\b/.test(q) && !/Bitte den Inhaber bitten/.test(q));
}

// Server-Regel nachlesen (falls die App-Repos daliegen): Ort/Einheit über user_manager_org_ids im Nachtrag
const REPO = { leiterdex: 'LeiterDex', feuerdex: 'FeuerDex', toredex: 'ToreDex', gurtdex: 'GurtDex', hebedex: 'HebeDex', geruestdex: 'GeruestDex', regaldex: 'RegalDex', spieldex: 'SpielDex' };
for (const [a, r] of Object.entries(REPO)) {
  const f = [r, `${r}-wt-verwalter-objekte`].map((d) => `C:/Users/2easy/Desktop/${d}/supabase/NACHTRAG-VERWALTER-OBJEKTE-2026-12-12.sql`).find((x) => existsSync(x));
  if (!f) {
    console.log(`  (übersprungen: ${r} ohne NACHTRAG-VERWALTER-OBJEKTE-2026-12-12 in der Arbeitskopie)`);
    continue;
  }
  const sql = readFileSync(f, 'utf8');
  const ins = [...sql.matchAll(/create policy (\w+_insert) on public\.(\w+) for insert\s+with check \(([^;]*?)\);/g)];
  const upd = [...sql.matchAll(/create policy (\w+_update) on public\.(\w+) for update\s+using \(([^;]*?)\)\s+with check \(([^;]*?)\);/g)];
  check(`${a}: Server legt Ort/Einheit für Inhaber und Verwalter an (${ins.map((m) => m[2]).join(', ')})`,
    ins.length === 2 && upd.length === 2 && [...ins.map((m) => m[3]), ...upd.flatMap((m) => [m[3], m[4]])].every((x) => x.includes('user_manager_org_ids')));
}
ende();
