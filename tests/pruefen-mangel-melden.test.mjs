// „Mangel melden“ im Büro wie in der App (Qualitätsrunde 01.12.2026): Stufen mit Pflicht-Sperre fragen nach, wenn der
// Sperr-Vermerk fehlt (Rückfrage wortgleich aus vorOrt.ts); RegalDex/SpielDex prüfen wie GerüstDex, dass Regalzeile bzw.
// Spielgerät zum gewählten Lager/Spielplatz gehören.
//   Aufruf:  node tests/pruefen-mangel-melden.test.mjs
import { check, ende, lade, quelle } from './q-helfer.mjs';

const M = await lade('src/pruefen/bueroMangel.ts');
const { LEITERDEX_VOR_ORT: L } = await lade('src/leiterdex/vorOrt.ts');
const { SPIELDEX_VOR_ORT: S } = await lade('src/spieldex/vorOrt.ts');
let gefragt = null;
const ja = (t) => ((gefragt = t), true);
const nein = (t) => ((gefragt = t), false);

check('Orange ohne Sperre → Rückfrage wie in der App', M.sperreBeimMelden(L, 'amber', false, true, ja) === true && /Bei Orange muss die Leiter sofort der Benutzung entzogen werden/.test(gefragt), gefragt);
gefragt = null;
check('„Noch nicht“ → ohne Sperre gespeichert', M.sperreBeimMelden(L, 'red', false, true, nein) === false && !!gefragt);
gefragt = null;
check('Grün → keine Rückfrage', M.sperreBeimMelden(L, 'green', false, true, ja) === false && gefragt === null);
gefragt = null;
check('schon gesperrt → keine Rückfrage', M.sperreBeimMelden(L, 'red', true, true, ja) === true && gefragt === null);
gefragt = null;
M.sperreBeimMelden(S, 'danger', false, false, ja);
check('SpielDex ohne Gerät → Rückfrage „Bereich absperren“', /Bereich sofort abgesperrt/.test(gefragt ?? ''), gefragt);

const seiten = { leiterdex: 'Defects', feuerdex: 'Defects', toredex: 'Defects', gurtdex: 'Defects', hebedex: 'Defects', geruestdex: 'Defects', regaldex: 'Damages', spieldex: 'Defects' };
for (const [a, p] of Object.entries(seiten)) {
  const q = quelle(`src/${a}/pages/${p}.tsx`);
  check(`${a}: Melden nutzt sperreBeimMelden und speichert dessen Ergebnis`, /const gesperrt = sperreBeimMelden\(/.test(q) && /_blocked: gesperrt,/.test(q));
}
check('RegalDex: Regalzeile muss zum Lager gehören', /rack\.warehouse_id !== s\(v\.warehouse_id\)/.test(quelle('src/regaldex/pages/Damages.tsx')));
check('SpielDex: Spielgerät muss zum Spielplatz gehören', /equipment\.playground_id !== s\(v\.playground_id\)/.test(quelle('src/spieldex/pages/Defects.tsx')));
ende();
