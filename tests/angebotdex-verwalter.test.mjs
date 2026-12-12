// AngebotDex-Portal (src/installateurdex): Verwalter legen Kunden und Anlagen an (12.12.2026, im InstallateurDex-Repo
// supabase/NACHTRAG-VERWALTER-OBJEKTE-2026-12-12.sql). Der Server meldet „kunden“ in team_perms.effective mit — das Portal
// öffnet Kunden/Import dadurch von selbst (context: perms = effective). Hier: Texte, Abzeichen, Haken „Kunden & Anlagen“
// beim Verwalter fest gesetzt, Gratis-Grenze im Import („Pro bucht nur der Inhaber“), Wächter für die Gates.
//   Aufruf:  node tests/angebotdex-verwalter.test.mjs   (Node ab 22.18, liest die .ts-Datei direkt)
import { readFileSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const lies = (f) => readFileSync(path.join(here, '..', f), 'utf8').replace(/\r\n/g, '\n');

// rechte.ts holt „fail“ aus lib/orgApi (Supabase) — für die reinen Funktionen reicht ein Platzhalter
const quelle = lies('src/installateurdex/rechte.ts');
const ohneApi = quelle.replace("import { fail } from '../lib/orgApi';", 'const fail = (..._a: unknown[]) => undefined;');
if (ohneApi === quelle) throw new Error('rechte.ts: Import von fail nicht gefunden');
const tmp = path.join(mkdtempSync(path.join(tmpdir(), 'angebotdex-verwalter-')), 'rechte.ts');
writeFileSync(tmp, ohneApi);
const R = await import(pathToFileURL(tmp).href);

let ok = 0;
let fail = 0;
function check(name, cond, info) {
  if (cond) ok++;
  else {
    fail++;
    console.log('✗', name, info === undefined ? '' : JSON.stringify(info));
  }
}
const row = (perms, deputy = false, role = 'worker') => ({ role, deputy, perms });

// ── Rechte-Texte ─────────────────────────────────────────────────────────────
check('Schlüssel unverändert (wie Server/App)', JSON.stringify(R.ALL_PERMS) === JSON.stringify(['zeiten', 'rechnungen', 'kunden', 'plantafel', 'team']), R.ALL_PERMS);
const team = R.PERMS.find((p) => p.key === 'team');
check('„team“ heißt Verwalter', team.label === 'Verwalter (Team einladen/entfernen)', team.label);
check('„team“-Hinweis nennt Kunden und Anlagen + Import', /^Kunden und Anlagen anlegen, verwalten und importieren; Team-Code/.test(team.hint), team.hint);
check('Inhaber-Hinweis: Preise/Material und Wartungsverträge bleiben beim Inhaber', /Preise\/Material, Wartungsverträge/.test(R.OWNER_ONLY_HINT), R.OWNER_ONLY_HINT);
check('Inhaber-Hinweis: Abo, Betriebsdaten, Rechte vergeben, Betrieb löschen', /^Abo, Betriebsdaten, Rechte vergeben,.*Betrieb löschen bleiben beim Inhaber\.$/.test(R.OWNER_ONLY_HINT));

// ── Haken „Kunden & Anlagen“ beim Verwalter ──────────────────────────────────
check('Verwalter → Kunden fest gesetzt', R.kundenDurchVerwalter(false, ['team']) === true);
check('Stellvertreter → nicht extra', R.kundenDurchVerwalter(true, ['team']) === false);
check('ohne Verwalter → frei', R.kundenDurchVerwalter(false, ['rechnungen', 'kunden']) === false);
check('Hinweis', R.KUNDEN_BEIM_VERWALTER === 'gehört beim Verwalter dazu');

// ── Abzeichen + Kurztext ─────────────────────────────────────────────────────
const badge = (p) => R.permsBadge(row(p));
check('{team} → Verwalter', badge(['team']) === 'Verwalter', badge(['team']));
check('{team,kunden} → Verwalter', badge(['team', 'kunden']) === 'Verwalter');
check('{kunden,team} → Verwalter', badge(['kunden', 'team']) === 'Verwalter');
check('{team,rechnungen} → Verwalter + 1', badge(['team', 'rechnungen']) === 'Verwalter + 1');
check('{kunden,rechnungen,team,zeiten} → Verwalter + 2', badge(['kunden', 'rechnungen', 'team', 'zeiten']) === 'Verwalter + 2');
check('{kunden} → Kunden & Anlagen (wie bisher)', badge(['kunden']) === 'Kunden & Anlagen');
check('{rechnungen,zeiten} → 2 Rechte (wie bisher)', badge(['rechnungen', 'zeiten']) === '2 Rechte');
check('Kurztext {team,kunden,rechnungen}', R.permsLabel(row(['team', 'kunden', 'rechnungen'])) === 'Verwalter, Rechnungen & Angebote', R.permsLabel(row(['team', 'kunden', 'rechnungen'])));
check('Kurztext {team}', R.permsLabel(row(['team'])) === 'Verwalter');
check('Kurztext Stellvertreter', R.permsLabel(row(['team'], true)) === 'Stellvertreter');
check('Kurztext Inhaber', R.permsLabel(row([], false, 'owner')) === 'alles');
check('Kurztext ohne Rechte', R.permsLabel(row([])) === '—');
check('Kurztext {rechnungen,kunden} (wie bisher)', R.permsLabel(row(['rechnungen', 'kunden'])) === 'Rechnungen & Angebote, Kunden & Anlagen');

// ── Quelltext-Wächter ────────────────────────────────────────────────────────
const teamTsx = lies('src/installateurdex/pages/Team.tsx');
check('Team: Haken „Kunden“ beim Verwalter gesetzt + gesperrt', /const mitVerwalter = p\.key === 'kunden' && kundenDurchVerwalter\(deputy, sel\)/.test(teamTsx) && /disabled=\{deputy \|\| mitVerwalter\}/.test(teamTsx));
check('Team: gespeichert wird nur Angehaktes (ALL_PERMS.filter(sel))', /onSave\(deputy, ALL_PERMS\.filter\(\(k\) => sel\.includes\(k\)\)\)/.test(teamTsx));
check('Team: Abzeichen über permsBadge', /\{permsBadge\(row\)\}/.test(teamTsx));
check('Team: Erklärung nennt den Verwalter', teamTsx.includes('zum Verwalter (legt Kunden und Anlagen an, teilt den Team-Code)'));
check('Team-Helfer: Hinweis auf Kunden/Import nur mit Recht „kunden“', /\{can\('kunden'\) \? ' Kunden und Anlagen legst du unter „Kunden“ an/.test(teamTsx));
const ctx = lies('src/installateurdex/context.tsx');
check('Portal liest die wirksamen Rechte (effective) — öffnet sich mit dem Server-Nachtrag', /ownerRole \? ALL_PERMS : \(mine\?\.effective \?\? \[\]\)/.test(ctx));
const portal = lies('src/installateurdex/Portal.tsx');
check('Menü „Import“ über can(„kunden“)', /can\('kunden'\) \? \[\{ to: 'import'/.test(portal));
const imp = lies('src/installateurdex/pages/Import.tsx');
check('Import: Gate über can(„kunden“)', /const isOwner = can\('kunden'\)/.test(imp));
check('Import: Gratis-Grenze für Nicht-Inhaber „Pro bucht nur der Inhaber“', /\{isOwner \? ' \(in der App unter Abo\)' : ' — Pro bucht nur der Inhaber'\}/.test(imp));
check('Import: Grenzhinweis nimmt den echten Inhaber (Rolle), nicht das Recht', /const \{ data, org, base, isOwner \} = useInst\(\);/.test(imp));
const abo = lies('src/installateurdex/pages/Abo.tsx');
check('Abo: Kaufen bleibt beim Inhaber', /!demo && isOwner && app\.revenueCat/.test(abo));
const settings = lies('src/installateurdex/pages/Settings.tsx');
check('Betriebsdaten: nur Inhaber', /fieldset disabled=\{!isOwner \|\| busy\}/.test(settings));
const maint = lies('src/installateurdex/pages/Maintenance.tsx');
check('Wartung: Preise nur Inhaber', /const showPrices = isOwner;/.test(maint));

console.log(`${fail ? '✗' : '✓'} angebotdex-verwalter: ${ok} ok, ${fail} Fehler`);
process.exit(fail ? 1 : 0);
