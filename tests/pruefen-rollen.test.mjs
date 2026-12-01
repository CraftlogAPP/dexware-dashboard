// Knöpfe nur für Rollen, die der Server erlaubt (Qualitätsrunde 01.12.2026): In allen 8 Orts-Prüf-Apps dürfen Orte und
// Einheiten nur vom Inhaber angelegt/geändert werden (RLS site/unit insert+update über user_owner_org_ids(); die
// Verwalter-Nachträge vom 13.11. lassen das bewusst „nur owner“ — nachgelesen in allen SQL-Dateien der Apps). Mitarbeiter
// und Verwalter sahen trotzdem „＋ … anlegen“ und „Bearbeiten“, der Server lehnte dann ab. Prüfung erfassen, Mangel
// melden/beheben und Stornieren bleiben für alle. Fußzeile: Verwalter heißt „Verwalter“.
//   Aufruf:  node tests/pruefen-rollen.test.mjs
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { check, ende, quelle } from './q-helfer.mjs';

const SEITEN = {
  leiterdex: ['Sites', 'SiteDetail'], feuerdex: ['Sites', 'SiteDetail'], toredex: ['Sites', 'SiteDetail'], gurtdex: ['Sites', 'SiteDetail'],
  hebedex: ['Sites', 'SiteDetail'], geruestdex: ['Sites', 'SiteDetail'], regaldex: ['Warehouses', 'WarehouseDetail'], spieldex: ['Playgrounds', 'PlaygroundDetail'],
};
for (const [a, seiten] of Object.entries(SEITEN)) {
  for (const p of seiten) {
    const q = quelle(`src/${a}/pages/${p}.tsx`);
    const knoepfe = [...q.matchAll(/<button\b[\s\S]*?<\/button>/g)].filter((m) => /＋|[A-Za-zäöü]+ bearbeiten|Bearbeiten/.test(m[0]) && !/Prüfung|Mangel|Schaden|Stornieren/.test(m[0].replace(/title="[^"]*"/g, '')));
    const ungeschuetzt = knoepfe.filter((m) => !/\{isOwner && \(\s*$/.test(q.slice(Math.max(0, m.index - 120), m.index)));
    check(`${a}/${p}: ${knoepfe.length} Anlegen/Bearbeiten-Knöpfe nur für den Inhaber`, knoepfe.length > 0 && ungeschuetzt.length === 0 && /const isOwner = (org|orgCtx)\?\.role === 'owner';/.test(q), ungeschuetzt.map((m) => m[0].slice(0, 80)));
  }
  const prf = quelle(`src/${a}/pages/Inspections.tsx`);
  check(`${a}: „Prüfung erfassen“ bleibt für alle`, !/isOwner/.test(prf));
  const area = readdirSync(new URL(`../src/${a}/`, import.meta.url)).find((n) => /Area\.tsx$/.test(n));
  check(`${a}: Fußzeile nennt Verwalter „Verwalter“`, /Rolle: \{roleLabel\(data\.role\)\}/.test(quelle(`src/${a}/${area}`)));
}
// Server-Regel nachlesen (falls die App-Repos daliegen): Ort/Einheit nur über user_owner_org_ids
const REPO = { leiterdex: 'LeiterDex', feuerdex: 'FeuerDex', toredex: 'ToreDex', gurtdex: 'GurtDex', hebedex: 'HebeDex', geruestdex: 'GeruestDex', regaldex: 'RegalDex', spieldex: 'SpielDex' };
for (const [a, r] of Object.entries(REPO)) {
  const f = `C:/Users/2easy/Desktop/${r}/supabase/schema.sql`;
  if (!existsSync(f)) continue;
  const sql = readFileSync(f, 'utf8');
  const ins = [...sql.matchAll(/create policy (\w+_insert) on public\.(\w+) for insert\s+with check \(([^;]*?)\);/g)].filter((m) => !/inspection|defect|damage/.test(m[2]));
  check(`${a}: Server legt Ort/Einheit nur für den Inhaber an (${ins.map((m) => m[2]).join(', ')})`, ins.length >= 2 && ins.every((m) => m[3].includes('user_owner_org_ids')));
}
ende();
