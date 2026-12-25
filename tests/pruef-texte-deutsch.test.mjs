// GerüstDex, LeiterDex, RegalDex und HebeDex: In Deutschland bleiben Prüfarten, Checkliste, Stufen, Beschriftungen und Spaltennamen
// Zeichen für Zeichen, wie sie vor den Bezeichnungen je Land waren (fachkundige bzw. sachkundige Person, src/pruefen/landTexte.ts).
// Ausnahmen stehen mit Grund in AUSNAHMEN: Der Test setzt dort den alten Satz ein und vergleicht dann die Prüfsumme. Jede andere
// Änderung macht ihn rot. Ist sie gewollt und wortgleich mit der App, die gemeldete neue Prüfsumme hier eintragen.
//   Aufruf:  node tests/pruef-texte-deutsch.test.mjs
import { createHash } from 'node:crypto';
import { check, ende, lade } from './q-helfer.mjs';

const { mitLand, artName, artKurz } = await lade('src/pruefen/landTexte.ts');

const AUSNAHMEN = {
  regaldex: {
    alt: '(DE: BetrSichV, TRBS 1203; AT/CH: fachkundige Person)',
    neu: '(DE: BetrSichV, TRBS 1203; AT: fachkundige, CH: sachkundige Person)',
    grund: 'In der Schweiz heißt sie „sachkundige Person“, wie im Bericht; für Deutschland steht dort weiter „befähigte“',
  },
  hebedex: {
    alt: 'Prüfung durch eine befähigte Person (in Österreich: fachkundige Person).',
    neu: 'Prüfung durch eine dafür qualifizierte Person (DE: befähigte, AT: fachkundige, CH: sachkundige Person).',
    grund: 'Die Schweiz fehlte; für Deutschland steht dort weiter „befähigte“',
  },
};
/** Prüfsummen der deutschen Texte vor der Umstellung (25.12.2026) */
const VORHER = {
  geruestdex: '25c0baffebd8c683b6650b913541175b',
  leiterdex: '0535ba55c95434bc9c235787a8b402ad',
  regaldex: '8213781ac2a73d7e4e6709713d65bc67',
  hebedex: '57010e07ea74fb2befd3905ee4f32877',
};
/** So heißt die Prüfung in der App (mitRolle in mobile/src/lib/dach.ts) */
const NAMEN = {
  leiterdex: {
    DE: 'Regelmäßige Prüfung (befähigte Person)',
    AT: 'Regelmäßige Prüfung (fachkundige Person)',
    CH: 'Regelmäßige Prüfung (sachkundige Person)',
    LI: 'Regelmäßige Prüfung (prüfende Person)',
    FR: 'Regelmäßige Prüfung (prüfende Person)',
  },
};

for (const [app, vorher] of Object.entries(VORHER)) {
  console.log(app);
  const cfg = Object.values(await lade(`src/${app}/vorOrt.ts`)).find((x) => x?.neutral);
  if (!cfg?.rolleJeLand) {
    console.log('  noch nicht umgestellt'); // je App eingeschaltet, sobald ihre App dasselbe sagt (config.rolleJeLand)
    continue;
  }
  const exp = Object.values(await lade(`src/${app}/exportLists.ts`)).find((x) => x?.dueName);
  const texte = (land) => {
    const c = mitLand(cfg, { land });
    return JSON.stringify([
      c.kinds.map((k) => [k.id, k.label, k.short, k.hint]),
      c.checklist.map((p) => [p.id, p.label, p.hint]),
      c.severities.map((s) => [s.id, s.label, s.short, s.hint]),
      c.labels,
      Object.entries(exp.kindLabels).map(([art, name]) => [art, artName(cfg, land, art, name)]),
      artKurz(cfg, land, cfg.dueKind, exp.dueName),
    ]);
  };
  const de = texte('DE');
  check('ohne Land dieselben Texte wie in Deutschland', texte(null) === de && texte('') === de);
  const a = AUSNAHMEN[app];
  if (a) check(`Ausnahme: ${a.grund}`, de.split(a.neu).length === 2 && !de.includes(a.alt));
  const summe = createHash('sha256').update(a ? de.replace(a.neu, () => a.alt) : de).digest('hex').slice(0, 32);
  check(`Deutschland Zeichen für Zeichen wie vorher${a ? ', bis auf die Ausnahme' : ''}`, summe === vorher, summe);
  const n = NAMEN[app];
  if (n) check('Name der Prüfung je Land wortgleich mit der App, auch im Bericht und in den Excel-Listen', Object.entries(n).every(([land, name]) => artName(cfg, land, cfg.dueKind, exp.kindLabels[cfg.dueKind]) === name && mitLand(cfg, { land }).kinds.find((k) => k.id === cfg.dueKind).label === name), texte('AT'));
}
ende();
