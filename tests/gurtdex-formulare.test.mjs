// GurtDex-Formulare wie die App: Artikel-Formular prüft Herstellungsdatum / erste Benutzung / Gebrauchsdauer
// (ItemFormScreen save) und speichert „JJJJ-MM“; Büro-Prüfung belegt bei ablegereifem Artikel „Ablegereife &
// Gebrauchsdauer“ einmal mit Mangel vor und nimmt das beim Artikel-Wechsel zurück (InspectionScreen lifetimePrefill).
//   Aufruf:  node tests/gurtdex-formulare.test.mjs
import { existsSync, readFileSync } from 'node:fs';
import { check, ende, lade, quelle } from './q-helfer.mjs';
import { appOrdner } from './app-stand.mjs';

const R = await lade('src/gurtdex/formRegeln.ts');
const wirft = (fn, re) => { try { fn(); return false; } catch (e) { return re.test(e.message); } };

const d = R.artikelDaten({ manufacture_date: '04/2023', first_use_date: '15.02.2024', max_life_years: '10 Jahre' });
check('04/2023 → 2023-04, 15.02.2024 → 2024-02, „10 Jahre“ → 10', d.manufacture_date === '2023-04' && d.first_use_date === '2024-02' && d.max_life_years === '10', JSON.stringify(d));
check('leer bleibt null', JSON.stringify(R.artikelDaten({ manufacture_date: '', first_use_date: ' ', max_life_years: '' })) === '{"manufacture_date":null,"first_use_date":null,"max_life_years":null}');
check('„April“ als Herstellungsdatum abgelehnt (Text der App)', wirft(() => R.artikelDaten({ manufacture_date: 'April' }), /Herstellungsdatum prüfen: Bitte als Monat und Jahr angeben, z\. B\. 2023-04 oder 04\/2023/));
check('erste Benutzung „bald“ abgelehnt', wirft(() => R.artikelDaten({ first_use_date: 'bald' }), /Erste Benutzung prüfen/));
check('Gebrauchsdauer „zehn“ / „7,5“ / „100“ abgelehnt', ['zehn', '7,5', '100'].every((x) => wirft(() => R.artikelDaten({ max_life_years: x }), /Gebrauchsdauer prüfen/)));

let p = R.ablegereifVorbelegung(null, 'a1', true, 'ok');
check('ablegereifer Artikel gewählt → Mangel vorbelegt', p.lifetime === 'defect' && p.prefillId === 'a1');
p = R.ablegereifVorbelegung('a1', 'a1', true, 'ok');
check('derselbe Artikel nochmal → nicht erneut überschreiben (Prüfer darf ändern)', p.lifetime === undefined && p.prefillId === 'a1');
p = R.ablegereifVorbelegung('a1', 'a2', false, 'defect');
check('Wechsel auf gültigen Artikel → eigene Vorbelegung zurück auf „ok“', p.lifetime === 'ok' && p.prefillId === null);
p = R.ablegereifVorbelegung(null, 'a2', false, 'defect');
check('ohne eigene Vorbelegung: Mangel des Prüfers bleibt', p.lifetime === undefined);

const APP = `${appOrdner('GurtDex')}/mobile/src/screens`;
if (existsSync(APP)) {
  const form = readFileSync(`${APP}/ItemFormScreen.tsx`, 'utf8');
  check('App-Formular prüft genauso (1–2-stellige Jahre, normalizeIsoMonth)', form.includes(String.raw`if (years && !/^\d{1,2}$/.test(years))`) && /normalizeIsoMonth\((?:jahrZuMonat\()?l\.manufactureDate\)/.test(form));
  const insp = readFileSync(`${APP}/InspectionScreen.tsx`, 'utf8');
  check('App belegt genauso vor', insp.includes("if (expired) return { ...prev, lifetime: 'defect' };") && insp.includes("if (hadPrefill && prev.lifetime === 'defect') return { ...prev, lifetime: 'ok' };"));
}
const sd = quelle('src/gurtdex/pages/SiteDetail.tsx');
check('Artikel speichern nutzt artikelDaten vor der Gratis-Prüfung', sd.indexOf('const daten = artikelDaten(v);') > 0 && sd.indexOf('const daten = artikelDaten(v);') < sd.lastIndexOf('unitGate(client, GURTDEX_VOR_ORT)') && sd.includes('...daten,'));
const ip = quelle('src/gurtdex/pages/Inspections.tsx');
check('Büro-Dialog: ableiten bei Artikelwahl, Auswahl zeigt „ablegereif“', ip.includes("if (key !== 'item_id') return null;") && ip.includes("{ chk_lifetime: r.lifetime }") && ip.includes("' — ablegereif'"));
check('Vorbelegung beim Öffnen zurückgesetzt', /lifetimePrefill\.current = null;\s*setAdding\(true\);/.test(ip));
const fm = quelle('src/components/form.tsx');
check('FormDialog: ableiten optional, sonst unverändert', fm.includes('if (!ableiten) {\n      setValues((v) => ({ ...v, [key]: val }));') || fm.includes('if (!ableiten) {\r\n      setValues((v) => ({ ...v, [key]: val }));'));
ende();
