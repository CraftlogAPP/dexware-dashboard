// Fotos, GPS-Nachweis, Straßenverlauf und Betrieb (25.12.2026): Eine Störung wird genannt, nicht als „gibt es nicht“ gelesen.
//   [1] Fotos: Platzhalter statt still zu fehlen, auch wenn ein Foto nicht im Speicher liegt
//   [2] GPS-Nachweis: nur ohne die Spalten geht es ohne Angaben weiter
//   [3] Betrieb: Antwortet die Anmeldung nicht, heißt das nicht „kein Betrieb“
//   [4] Straßenverlauf einer Fahrt: „konnte nicht geladen werden“ statt gar nichts
//   [5] WinterDex-Nachweis: Der Platzhalter zählt nicht als Foto
//   Aufruf:  node tests/ladefehler-klein.test.mjs
import { check, ende, lade, quelle } from './q-helfer.mjs';

const NETZ = { message: 'TypeError: Failed to fetch' };
const scheitert = async (f) => {
  try {
    await f();
    return null;
  } catch (e) {
    return e.message;
  }
};

console.log('[1] Fotos');
const F = await lade('src/lib/photos.ts');
const { isSafeImgSrc } = await lade('src/lib/imgSrc.ts');
const speicher = (antworten) => {
  const fragen = [];
  const link = (p) => `https://abc.supabase.co/storage/v1/object/sign/photos/${p}?token=x`;
  return {
    fragen,
    storage: {
      from: () => ({
        createSignedUrls: async (pfade) => {
          fragen.push(pfade.length);
          if (antworten.shift() === 'stoerung') return { data: null, error: NETZ };
          return { data: pfade.map((path) => (path.startsWith('weg') ? { path, signedUrl: null, error: 'not found' } : { path, signedUrl: link(path), error: null })), error: null };
        },
      }),
    },
  };
};
const zeile = { id: 'p1', photo_urls: ['storage:a.jpg', 'storage:weg.jpg', 'storage:b.jpg'] };
{
  const gut = await F.signPhotos(speicher([]), zeile);
  check('ohne Störung: zwei Links, für das Foto ohne Datei der Platzhalter', gut.photo_urls.length === 3 && gut.photo_urls.filter((u) => u.includes('/sign/')).length === 2 && gut.photo_urls[1] === F.fotoFehltBild(), gut.photo_urls);
  const einmal = speicher(['stoerung']);
  check('einmal gestört: Der zweite Versuch holt die Fotos', (await F.signPhotos(einmal, zeile)).photo_urls.filter((u) => u.includes('/sign/')).length === 2 && einmal.fragen.length === 2);
  const nie = await F.signPhotos(speicher(['stoerung', 'stoerung']), zeile);
  check('dauerhaft gestört: je Foto ein Platzhalter', nie.photo_urls.length === 3 && nie.photo_urls.every((u) => u === F.fotoFehltBild()), nie.photo_urls);
  check('der Platzhalter ist als Bildquelle erlaubt, zählt aber nicht als Foto', isSafeImgSrc(F.fotoFehltBild()) && !F.istFoto(F.fotoFehltBild()) && F.istFoto(gut.photo_urls[0]) && !F.istFoto('javascript:1'));
  const viele = { photo_urls: Array.from({ length: 150 }, (_, i) => `storage:f${i}.jpg`) };
  const halb = await F.signPhotos(speicher(['ok', 'stoerung', 'stoerung']), viele);
  check('zweite Hundert gestört: 100 Fotos, 50 Platzhalter', halb.photo_urls.filter((u) => u.includes('/sign/')).length === 100 && halb.photo_urls.length === 150);
}
{
  const mz = await lade('src/mietzeuge/data.ts');
  check('Mietzeuge: Protokoll ohne Fotos wird nicht gedruckt', /Fotos konnten nicht geladen/.test((await scheitert(() => mz.signedUrls(speicher(['stoerung']), ['a.jpg']))) ?? ''));
  const wz = await lade('src/wechselzeit/data.ts');
  check('Wechselzeit: Fehler kommt an', (await scheitert(() => wz.signedUrls(speicher(['stoerung']), ['a.jpg']))) !== null);
  check('Laufzettel: Platzhalter statt leerer Fotoliste', !/photoUrls\([^)]*\)\.catch\(\(\) => \[\]/.test(quelle('src/pinndex/JobSheet.tsx')));
}

console.log('[2] GPS-Nachweis');
const G = await lade('src/lib/gpsProof.ts');
const tabelle = (antwort) => {
  const fragen = [];
  return { fragen, from: () => ({ select: (spalten) => ({ in: async () => { fragen.push(spalten); return antwort(spalten); } }) }) };
};
{
  const daten = [{ id: 'p1', lat: 47 }];
  const voll = tabelle(() => ({ data: [{ id: 'p1', distance_m: 12 }], error: null }));
  check('Angaben werden ergänzt', (await G.withGpsProof(voll, 'inspection', daten))[0].distance_m === 12);
  const ohneAbstand = tabelle((s) => (s.includes('distance_m') ? { data: null, error: { code: '42703', message: 'column inspection.distance_m does not exist' } } : { data: [{ id: 'p1', gps_at: 'x' }], error: null }));
  check('ohne Abstandsspalten (PrüfDex): der Rest wird ergänzt', (await G.withGpsProof(ohneAbstand, 'inspection', daten))[0].gps_at === 'x' && ohneAbstand.fragen.length === 2);
  const alt = tabelle(() => ({ data: null, error: { code: '42703', message: 'column inspection.gps_at does not exist' } }));
  check('ältere Datenbank ohne die Spalten: unverändert', (await G.withGpsProof(alt, 'inspection', daten)) === daten);
  const text = await scheitert(() => G.withGpsProof(tabelle(() => ({ data: null, error: NETZ })), 'inspection', daten));
  check('Störung: Der Fehler kommt an', /^GPS-Nachweis konnte nicht geladen werden: /.test(text ?? ''), text);
}

console.log('[3] Betrieb');
{
  const org = await lade('src/lib/orgApi.ts');
  const konto = (user, error) => ({ auth: { getUser: async () => ({ data: { user }, error }) } });
  check('angemeldet und abgemeldet wie bisher', (await org.kontoId(konto({ id: 'u1' }, null))) === 'u1' && (await org.kontoId(konto(null, null))) === null && (await org.kontoId(konto(null, { status: 403, message: 'x' }))) === null);
  const laden = [
    ['WinterDex, ObjektDex, Prüf-Apps', org.fetchOrgContext],
    ['SchutzDex', org.fetchOwnerOrgContext],
    ['KfzDex', (await lade('src/kfzdex/api.ts')).fetchKfzOrgContext],
    ['Laufzettel', (await lade('src/pinndex/data.ts')).loadPinnContext],
  ];
  for (const [name, f] of laden) {
    for (const status of [undefined, 0, 429, 503]) {
      const text = await scheitert(() => f(konto(null, { status, message: 'Failed to fetch' })));
      check(`${name}: Anmeldung antwortet nicht (${status}) → Ladefehler`, /Betrieb konnte nicht geladen werden/.test(text ?? ''), text);
    }
    check(`${name}: abgemeldet → kein Betrieb, wie bisher`, (await f(konto(null, null))) === null);
  }
}

console.log('[4] Straßenverlauf einer Fahrt');
{
  const S = await lade('src/winterdex/strassen.ts');
  const frage = (antwort) => ({ from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => antwort }) }) }) });
  const fahrt = { started_at: '2026-12-24T05:00:00Z' };
  const zeigt = async (antwort) => S.strassenAnzeige(await S.fetchStrassen(frage(antwort), 'f1'), fahrt, true);
  check('Störung: Anzeige sagt es', (await zeigt({ data: null, error: NETZ }))?.art === 'stoerung');
  check('Tabelle fehlt noch: nichts, wie bisher', (await zeigt({ data: null, error: { code: 'PGRST205', message: "Could not find the table 'public.route_run_strassen' in the schema cache" } })) === null);
  check('noch keine Zeile: „wird ermittelt“, wie bisher', (await zeigt({ data: null, error: null }))?.art === 'ermittelt');
  const FEHLT = { data: null, error: { code: 'PGRST205', message: "Could not find the table 'public.route_run_strassen' in the schema cache" } };
  const FERTIG = { status: 'fertig', abschnitte: [], quelle: null };
  const pdf = async (antwort, bisher) => S.strassenFuerPdf(await S.strassenFrisch(() => (antwort ? S.fetchStrassen(frage(antwort), 'f1') : new Promise(() => {})), 200), bisher).status;
  check('PDF: Eine Störung verdrängt den schon geladenen Verlauf nicht', (await pdf({ data: null, error: NETZ }, FERTIG)) === 'fertig' && (await pdf(FEHLT, FERTIG)) === 'fertig');
  check('PDF, beim Klick noch nichts geladen: Störung und Frist stehen im Bericht', (await pdf({ data: null, error: NETZ }, null)) === 'stoerung' && (await pdf(null, null)) === 'stoerung');
  check('PDF: Tabelle fehlt noch → nichts, wie bisher', (await pdf(FEHLT, null)) === 'fehlt');
  check('Fahrt-Seite nimmt genau das', /str = strassenFuerPdf\(neu, str\)/.test(quelle('src/winterdex/pages/RunDetail.tsx')));
}

console.log('[5] WinterDex-Nachweise mit gestörten Fotos und gestörtem Straßenverlauf');
{
  const R = await lade('src/winterdex/report.ts');
  const L = await lade('src/lib/photos.ts');
  const EINSATZ = { id: 'e1', org_id: 'o', property_id: 'p1', started_at: '2026-12-24T05:00:00Z', ended_at: null, lat: 47.07, lng: 15.44, gps_accuracy_m: 8, gps_at: '2026-12-24T05:00:00Z', action: 'cleared_gritted', grit_material: 'Splitt', grit_amount: null, weather: { temp_c: -2.2 }, notes: null, performed_by: null, performer_name: 'Muster', canceled: false, cancel_reason: null, canceled_at: null, created_at: '2026-12-24T05:01:00Z', entry_hash: null };
  const einsatz = async (antworten) => {
    const zwei = await L.signPhotos(speicher(antworten), { id: 'e1', photo_urls: ['storage:a.jpg', 'storage:b.jpg'] });
    return R.einsatzTabelle([{ ...EINSATZ, ...zwei, photo_total: 2 }]);
  };
  const ROT = /in diesem Bericht nicht enthalten/;
  check('beide Fotos gestört: Der rote Satz steht da', ROT.test(await einsatz(['stoerung', 'stoerung'])));
  check('beide geladen: kein roter Satz', !ROT.test(await einsatz([])));
}
ende();
