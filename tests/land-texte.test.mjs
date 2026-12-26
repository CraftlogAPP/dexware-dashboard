// Hinweise und Überschriften nach dem Land des Betriebs (src/pruefen/landTexte.ts, je App config.neutral):
//   [1] DE und ohne Land: dieselbe Konfiguration wie bisher. AT und CH: dieselben Texte, nur ohne deutsche Vorschriften und, wo die App
//       das auch tut (config.rolleJeLand), mit dem eigenen Wort für die prüfende Person (fachkundige bzw. sachkundige Person)
//   [2] andere Länder: keine deutsche Regel, kein festes Maß, kein fremder Abstand; Punkte, Arten und Stufen bleiben dieselben
//   [3] die Seiten im Dashboard nennen die deutsche Regel nur über ohneQuelle()
//   Apps mit neutralen Texten findet der Test selbst.   Aufruf:  node tests/land-texte.test.mjs
import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { check, ende, lade, quelle, WURZEL } from './q-helfer.mjs';

const L = await lade('src/pruefen/landTexte.ts');
const DE = ['DE', 'de', '', null, undefined];
const HEIMAT = [...DE, 'AT', 'CH'];
// deutsche Vorschrift, ohne dass Deutschland dabeisteht (wie scripts/test-vorschrift-land.mjs in den Apps; DIN EN gilt auch in AT und CH,
// DIN 79161 für Spielplatzprüfer nennt die App dort ebenfalls: SpielDex types.ts, fachwortDach)
const nurDeutsch = (t) => /BetrSichV|DGUV|TRBS|ArbSchG|\bASR\b|\bDIN\b(?! EN| 79161)/.test(t) && !/\bDE[: ]|Deutschland/.test(t);
const RECHTSBEGRIFF = /befähigt|sachkundig/i; // gibt es nur in DE, AT und CH
const FREMD = /\b(?:DIN|ASR|DGUV|BetrSichV|ArbSchG|TRBS|PSA-V|AStV|VUV|BauAV)\b|Suva|\b\d+ cm\b|jährlich|{{/;

console.log('Überschriften');
const UE = 'Checkliste (ASR A2.2 / DIN 14406-4)';
check('DE, ohne Land: unverändert', DE.every((l) => L.ohneQuelle(l, UE) === UE));
check('AT, CH: ohne die deutsche Vorschrift; was dort auch gilt oder sein Land nennt, bleibt', ['AT', 'CH', 'at'].every((l) => L.ohneQuelle(l, UE) === 'Checkliste' && ['Checkliste (DIN EN 15635)', 'Grundlage (DE: DGUV R 112-198, AT: § 14 PSA-V)'].every((t) => L.ohneQuelle(l, t) === t)));
check('… auch mit Vorsatz', L.ohneQuelle('FR', 'Checkliste (Ablegekriterien nach DGUV I 209-013)') === 'Checkliste' && L.ohneQuelle('AT', 'Stufe (Ampel nach DIN EN 1)') === 'Stufe (Ampel nach DIN EN 1)');
check('andere Länder: ohne die Vorschrift', ['FR', 'gb', 'LI'].every((l) => L.ohneQuelle(l, UE) === 'Checkliste'));
check('… mitten im Satz', L.ohneQuelle('FR', 'mit Rechtsgrundlage (BetrSichV / TRBS 2121-1), Checkliste') === 'mit Rechtsgrundlage, Checkliste');
check('Produktnormen und andere Klammern bleiben', L.ohneQuelle('FR', 'Auffanggurt (EN 361) (optional)') === 'Auffanggurt (EN 361) (optional)');

console.log('Prüfende Person');
const PERSON = [
  ['Prüfung durch befähigte Person', 'Prüfung durch fachkundige Person', 'Prüfung durch sachkundige Person'],
  ['Prüfung (befähigte Person)', 'Prüfung (fachkundige Person)', 'Prüfung (sachkundige Person)'],
  ['Befähigte Person', 'Fachkundige Person', 'Sachkundige Person'],
  ['durch eine zur Prüfung befähigte Person — nach', 'durch eine fachkundige Person — nach', 'durch eine sachkundige Person — nach'],
  ['Frist der befähigten Person', 'Frist der fachkundigen Person', 'Frist der sachkundigen Person'],
];
check('AT fachkundige, CH sachkundige Person', PERSON.every(([de, a, c]) => L.mitRolle('AT', de) === a && L.mitRolle('at', de) === a && L.mitRolle('CH', de) === c), PERSON.map(([de]) => [L.mitRolle('AT', de), L.mitRolle('CH', de)]));
check('DE, ohne Land und andere Länder: unverändert', [...DE, 'LI', 'FR', 'GB'].every((l) => PERSON.every(([de]) => L.mitRolle(l, de) === de)));
const BLEIBT = ['Prüfung durch eine befähigte Person (in Österreich: fachkundige Person).', 'eine zur Prüfung befähigte Person (DE: BetrSichV; AT/CH: fachkundige Person)', '(DE: befähigte, AT: fachkundige, CH: sachkundige Person)', 'eine beauftragte, dafür befähigte Person des Betriebs', 'befähigte Mitarbeiter'];
check('nennt der Text die Länder selbst oder keinen Titel, bleibt er', ['AT', 'CH'].every((l) => BLEIBT.every((t) => L.mitRolle(l, t) === t)), BLEIBT.map((t) => L.mitRolle('AT', t)));
check('nur, wo die App es auch tut', PERSON.every(([de, a]) => [L.artName, L.artKurz].every((f) => f({ rolleJeLand: true }, 'AT', 'x', de) === a && f({}, 'AT', 'x', de) === de && f({ rolleJeLand: true }, 'DE', 'x', de) === de)));
{
  // Rundweg: Das eigene Excel wieder einlesen. Die Spalte der Fälligkeits-Prüfung kann je Land anders heißen
  const { unitFields } = await lade('src/pruefen/importUnits.ts');
  const { headerKey } = await lade('src/lib/tableImport.ts');
  const { LEITERDEX_IMPORT_SPEC: vorlage } = await lade('src/leiterdex/importUnits.ts');
  const spec = { ...vorlage, dueName: 'Prüfung (befähigte Person)', cfg: { ...vorlage.cfg, neutral: { arten: { [vorlage.cfg.dueKind]: { short: 'Prüfung (prüfende Person)', tage: 30 } } }, rolleJeLand: true } };
  const bekannt = unitFields(spec).flatMap((x) => x.exact);
  const koepfe = ['DE', 'AT', 'CH', 'LI'].map((l) => headerKey(`Letzte ${L.artKurz(spec.cfg, l, spec.cfg.dueKind, spec.dueName)}`));
  check('Einlesen: erkennt die Spalte aus dem Excel jedes Landes', new Set(koepfe).size === 4 && koepfe.every((x) => bekannt.includes(x)), koepfe);
}

console.log('Rechnung mit einer kleinen Beispiel-App');
const beispiel = {
  kinds: [{ id: 'a', label: 'Prüfung (DIN 1)', short: 'Prüfung', hint: 'alle 2 Jahre (DIN 1)' }, { id: 'b', label: 'B', short: 'B', hint: 'bleibt' }],
  checklist: [{ id: 'x', label: 'X (ASR 1)', hint: '30 cm' }, { id: 'y', label: 'Y', hint: 'bleibt' }],
  severities: [{ id: 'red', label: 'Rot', hint: 'bleibt' }],
  labels: { checklist: UE, qualificationExample: 'DIN' },
  landRecht: { tabelle: { FR: { vorgabe: { a: { monate: 6, pflicht: true } } }, IE: { vorgabe: { a: { tage: 7, pflicht: true } } }, RO: { vorgabe: { a: { monate: 1, pflicht: true } } } } },
  neutral: { arten: { a: { hint: 'Abstand {{abstand}}, geplant {{takt}}.', tage: 730 } }, punkte: { x: { hint: 'neutral' } }, qualifikation: 'Fachkraft' },
};
check('DE, ohne Land: dieselbe Konfiguration', DE.every((land) => L.mitLand(beispiel, { land }) === beispiel) && L.mitLand(beispiel, null) === beispiel);
const at = L.mitLand({ ...beispiel, severities: [{ id: 'red', label: 'Rot', hint: 'nach ASR' }], neutral: { ...beispiel.neutral, stufen: { red: 'Stufe neutral' } } }, { land: 'AT' });
check('AT, CH: neutral nur, was eine deutsche Vorschrift nennt', at.kinds[0].label === 'Prüfung' && at.kinds[0].hint === 'Abstand 24 Monate, geplant alle 2 Jahre.' && at.checklist[0].label === 'X' && at.checklist[0].hint === '30 cm' && at.severities[0].hint === 'Stufe neutral' && at.labels.checklist === 'Checkliste' && at.labels.qualificationExample === 'Fachkraft' && JSON.stringify([at.kinds[1], at.checklist[1]]) === JSON.stringify([beispiel.kinds[1], beispiel.checklist[1]]), at);
check('ohne neutrale Texte: überall dieselbe', [{ ...beispiel, neutral: undefined }].every((c) => L.mitLand(c, { land: 'FR' }) === c));
const hinweis = (land) => L.mitLand(beispiel, { land }).kinds[0].hint;
check('Abstand des Landes', hinweis('FR') === 'Abstand 6 Monate, geplant alle 6 Monate.' && hinweis('IE') === 'Abstand 7 Tage, geplant alle 7 Tage.' && hinweis('RO') === 'Abstand 1 Monat, geplant jeden Monat.');
check('sonst der Abstand der App', hinweis('LI') === 'Abstand 24 Monate, geplant alle 2 Jahre.', hinweis('LI'));
const fr = L.mitLand(beispiel, { land: 'FR' });
check('was keine neutrale Fassung hat, bleibt', fr.kinds[1].hint === 'bleibt' && fr.checklist[1].hint === 'bleibt' && fr.severities[0].hint === 'bleibt' && fr.checklist[0].label === 'X');
const geteilt = {
  ...beispiel,
  landRecht: { tabelle: { FR: { vorgabe: { a: { monate: 6, pflicht: true, gilt: ['Kraft'] } } }, BG: { vorgabe: { a: { monate: 6, pflicht: true } } }, NO: { vorgabe: { a: { monate: 6, pflicht: false } } } } },
  neutral: { arten: { a: { label: 'Prüfung neutral', hint: 'empfohlen {{takt}}', hintPflicht: '{{takt}} vorgeschrieben', hintGeteilt: 'Kraft {{eigen}}, sonst {{sonst}}', tage: 365 } }, ampel: 'Stufe' },
};
const art = (land) => L.mitLand(geteilt, { land }).kinds[0].hint;
check('Abstand gilt nur für einen Teil: beide genannt', art('FR') === 'Kraft 6 Monate, sonst 12 Monate', art('FR'));
check('vorgeschrieben nur, wo es Pflicht ist', art('BG') === 'alle 6 Monate vorgeschrieben' && art('NO') === 'empfohlen alle 6 Monate' && art('GB') === 'empfohlen alle 12 Monate', [art('BG'), art('NO'), art('GB')]);
check('Name der Prüfart und der Ampel', L.artName(geteilt, 'GB', 'a', 'Prüfung (DIN 1)') === 'Prüfung neutral' && L.artName(geteilt, 'GB', 'b', 'B (DIN 1)') === 'B' && DE.every((l) => L.artName(geteilt, l, 'a', 'Prüfung (DIN 1)') === 'Prüfung (DIN 1)') && ['AT', 'CH'].every((l) => L.artName(geteilt, l, 'a', 'Prüfung (DIN 1)') === 'Prüfung neutral' && L.artName(geteilt, l, 'a', 'Prüfung') === 'Prüfung') && L.mitLand(geteilt, { land: 'GB' }).labels.severityTitle === 'Stufe');
const kurz = { ...beispiel, neutral: { arten: { a: { short: 'Kurz neutral', hint: 'mit {{abstandDativ}}', tage: 365 } } } };
check('Kurzname der Prüfart', L.artKurz(kurz, 'GB', 'a', 'Prüfung') === 'Kurz neutral' && L.artKurz(kurz, 'GB', 'b', 'B') === 'B' && HEIMAT.every((l) => L.artKurz(kurz, l, 'a', 'Prüfung') === 'Prüfung') && L.mitLand(kurz, { land: 'GB' }).kinds.map((k) => k.short).join() === 'Kurz neutral,B');
const punkt = { neutral: { punkte: { x: { label: 'X neutral' } } } };
check('Name eines Prüfpunkts', ['FR', 'AT', 'CH'].every((l) => L.punktName(punkt, l, 'x', 'X (ASR 1)') === 'X neutral' && L.punktName(punkt, l, 'y', 'Y (DIN 1)') === 'Y') && L.punktName(punkt, 'FR', 'x', 'X') === 'X neutral' && L.punktName(punkt, 'AT', 'x', 'X') === 'X' && DE.every((l) => L.punktName(punkt, l, 'x', 'X (ASR 1)') === 'X (ASR 1)'));
check('Abstand nach „mit“ und „nach“', ['FR', 'IE', 'RO', 'LI'].map((land) => L.mitLand(kurz, { land }).kinds[0].hint).join() === 'mit 6 Monaten,mit 7 Tagen,mit 1 Monat,mit 12 Monaten');
check('das Original bleibt unberührt', beispiel.kinds[0].label === 'Prüfung (DIN 1)' && beispiel.checklist[0].hint === '30 cm');
check('Excel-Listen: Prüfart und Ergebnis ohne die Vorschrift', (quelle('src/lib/pruefExport.ts').match(/ohneQuelle\((?:input\.)?org\.land, |artName\(cfg, org\.land, /g) ?? []).length === 4);
check('„Vor Ort“ nimmt die Texte des Landes', quelle('src/pruefen/Scope.tsx').includes('cfg: mitLand(cfg, orgRow),'));

for (const app of readdirSync(path.join(WURZEL, 'src'))) {
  const datei = ['vorOrt.ts', 'vorOrt.tsx'].map((d) => `src/${app}/${d}`).find((d) => existsSync(path.join(WURZEL, d)));
  if (!datei || !/^ {2}neutral[:,]/m.test(quelle(datei))) continue;
  console.log(app);
  const cfg = Object.values(await lade(datei)).find((x) => x?.neutral);
  check('DE, ohne Land: dieselbe Konfiguration', DE.every((land) => L.mitLand(cfg, { land }) === cfg));
  const n = cfg.neutral;
  const alleTexte = (c) => [...['kinds', 'checklist', 'severities'].flatMap((liste) => c[liste].flatMap((x) => ['label', 'short', 'hint'].map((f) => [`${liste}.${x.id}.${f}`, x[f]]))), ...Object.entries(c.labels).map(([f, x]) => [`labels.${f}`, x])].filter(([, x]) => typeof x === 'string');
  for (const land of ['AT', 'CH']) {
    const c = L.mitLand(cfg, { land });
    const [alt, neu] = [alleTexte(cfg), alleTexte(c)];
    const anders = alt.filter(([, x], i) => x !== neu[i][1]).map(([wo]) => wo);
    const soll = alt.filter(([, x]) => nurDeutsch(x) || (cfg.rolleJeLand && x && L.mitRolle(land, x) !== x)).map(([wo]) => wo);
    check(`${land}: anders ist genau, was eine deutsche Vorschrift${cfg.rolleJeLand ? ' oder die befähigte Person' : ''} nannte (${anders.join(', ') || 'nichts'})`, anders.join() === soll.join(), anders);
    if (cfg.rolleJeLand) {
      const titel = neu.filter(([, x]) => /befähigten? Person/i.test(x ?? '') && !/\bAT\b|Österreich|dafür befähigte/.test(x));
      check(`${land}: „befähigte Person“ steht nirgends mehr`, titel.length === 0, titel);
    }
    const offen = neu.filter(([, x]) => nurDeutsch(x) || x.includes('{{'));
    check(`${land}: keine deutsche Vorschrift, ohne dass Deutschland dabeisteht`, offen.length === 0, offen);
    check(`${land}: alles andere unverändert`, JSON.stringify({ ...c, kinds: 0, checklist: 0, severities: 0, labels: 0 }) === JSON.stringify({ ...cfg, kinds: 0, checklist: 0, severities: 0, labels: 0 }));
  }
  const kennt = (texte, liste) => Object.keys(texte ?? {}).every((id) => liste.some((x) => x.id === id));
  check('neutrale Texte gehören zu echten Arten, Punkten und Stufen', kennt(n.arten, cfg.kinds) && kennt(n.punkte, cfg.checklist) && kennt(n.stufen, cfg.severities));
  const { RECHT } = await lade(`src/${app}/recht.ts`);
  for (const land of [...Object.keys(RECHT).filter((l) => !HEIMAT.includes(l)), 'LI', 'US']) {
    const c = L.mitLand(cfg, { land });
    const texte = [...c.kinds, ...c.checklist, ...c.severities].flatMap((x) => [x.label, x.short, x.hint]).concat(c.labels.checklist, c.labels.qualificationExample).filter(Boolean);
    const falsch = texte.filter((t) => FREMD.test(t));
    check(`${land}: keine deutsche Regel, kein festes Maß`, falsch.length === 0, falsch);
    const neu = c.kinds.flatMap((k) => [k.label, k.short, k.hint]);
    check(`${land}: Name der Prüfart ohne Begriffe aus DE, AT und CH`, !neu.concat(c.labels.qualificationExample).some((t) => RECHTSBEGRIFF.test(t)), neu);
    const ids = (l) => l.map((x) => x.id).join();
    check(`${land}: dieselben Arten, Punkte und Stufen`, ids(c.kinds) === ids(cfg.kinds) && ids(c.checklist) === ids(cfg.checklist) && ids(c.severities) === ids(cfg.severities));
  }
  for (const seite of readdirSync(path.join(WURZEL, `src/${app}/pages`))) {
    const offen = quelle(`src/${app}/pages/${seite}`).split('\n').filter((z) => /\((?:Ablegekriterien nach )?(?:ASR|DIN|DGUV|BetrSichV|TRBS|DE: )/.test(z) && !z.includes('ohneQuelle(') && !/^\s*(?:\/\/|\*|\{\/\*)/.test(z));
    check(`${seite}: deutsche Regel nur über ohneQuelle()`, offen.length === 0, offen);
  }
  if (Object.values(n.arten ?? {}).some((a) => a.label))
    for (const d of ['report.ts', ...readdirSync(path.join(WURZEL, `src/${app}/pages`)).map((s) => `pages/${s}`)]) {
      const direkt = quelle(`src/${app}/${d}`).split('\n').filter((z) => /INSPECTION_LABELS\[/.test(z) && !/art(?:Name|ImBericht)\(/.test(z));
      check(`${d}: Name der Prüfart nur über artName() oder artImBericht()`, direkt.length === 0, direkt);
    }
  if (Object.values(n.arten ?? {}).some((a) => a.short)) {
    const mitKurz = [...['badges.tsx', 'exportLists.ts'], ...readdirSync(path.join(WURZEL, `src/${app}/pages`)).map((s) => `pages/${s}`)];
    const alt = mitKurz.filter((d) => quelle(`src/${app}/${d}`).split('\n').some((z) => !/^\s*(?:\/\/|\*|\{\/\*)/.test(z) && !z.includes('artKurz(') && (/INSPECTION_SHORT\[/.test(z) || cfg.kinds.some((k) => n.arten[k.id]?.short && z.includes(k.short)))));
    check('Kurzname der Prüfart nur über artKurz()', alt.length === 0, alt);
  }
}
ende();
