// Beispieldaten der Nachweis-Seite — NUR im Dev-Server (NachweisSeite lädt die Datei nur mit import.meta.env.DEV).
// Erfundener Betrieb und erfundenes Objekt, keine Kundendaten. Fotos werden im Browser gezeichnet (Daten-URI, PNG).
//   /nachweis?demo=ok | leer | namen | ruht | ungueltig | gedrosselt | fehler | kein_link
//   Englisch: demo=us (USA, New York, °F) | demo=fi (Finnland, Helsinki) — oder jede Ansicht mit „&l=en“

import type { NachweisAntwort, NachweisEinsatz } from './nachweisDaten';

function foto(nr: number): string {
  const c = document.createElement('canvas');
  c.width = 480;
  c.height = 360;
  const g = c.getContext('2d');
  if (!g) return '';
  const grad = g.createLinearGradient(0, 0, 0, 360);
  grad.addColorStop(0, ['#b7cbe0', '#9fb6cf', '#c5d4e3'][nr % 3]);
  grad.addColorStop(1, '#eef3f7');
  g.fillStyle = grad;
  g.fillRect(0, 0, 480, 360);
  // Gehweg + Hauswand
  g.fillStyle = '#7d8b99';
  g.fillRect(0, 120, 150 + nr * 10, 240);
  g.fillStyle = '#d9e1e8';
  g.beginPath();
  g.moveTo(150, 360);
  g.lineTo(260, 170);
  g.lineTo(330, 170);
  g.lineTo(480, 360);
  g.fill();
  // Streusplitt
  g.fillStyle = '#8a7a66';
  for (let i = 0; i < 260; i++) g.fillRect(200 + ((i * 37 + nr * 11) % 220), 220 + ((i * 53) % 130), 3, 3);
  // Schneeränder
  g.fillStyle = '#ffffff';
  for (let i = 0; i < 9; i++) {
    g.beginPath();
    g.ellipse(160 + i * 18, 330 - i * 16, 30, 12, -0.6, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = 'rgba(15,27,38,.55)';
  g.fillRect(0, 326, 480, 34);
  g.fillStyle = '#fff';
  g.font = '600 15px system-ui, sans-serif';
  g.fillText(`Beispielfoto ${nr + 1} · Gehweg geräumt und gestreut`, 12, 348);
  return c.toDataURL('image/png');
}

const iso = (tag: string, zeit: string) => new Date(`${tag}T${zeit}:00+01:00`).toISOString();

function einsaetze(namen: boolean): NachweisEinsatz[] {
  const f = [foto(0), foto(1), foto(2)];
  const w = (temp: number, schnee = 0, nieder = 0) => ({ temp_c: temp, snowfall_cm: schnee, precip_mm: nieder, source: 'geosphere' });
  const e = (id: string, tag: string, von: string, bis: string, massnahme: NachweisEinsatz['massnahme'], extra: Partial<NachweisEinsatz> = {}): NachweisEinsatz => ({
    id,
    beginn: iso(tag, von),
    ende: iso(tag, bis),
    massnahme,
    gps: 'vor_ort',
    storniert: false,
    fotos: [],
    fotos_gesamt: 0,
    eingang: iso(tag, bis),
    pruefcode: (id + 'a3f91c2b7d10e4').slice(0, 12),
    ...(namen ? { mitarbeiter: 'L. K.' } : {}),
    ...extra,
  });
  return [
    e('e1', '2026-12-02', '05:10', '05:34', 'cleared_gritted', { streumittel: 'Splitt', menge: 'ca. 12 kg', wetter: w(-3.1, 2.5), fotos: [f[0], f[1]], fotos_gesamt: 2 }),
    e('e2', '2026-12-02', '11:40', '11:52', 'gritted', { streumittel: 'Splitt', menge: 'ca. 5 kg', wetter: w(-1.4, 0, 0.2) }),
    e('e3', '2026-12-01', '05:25', '05:31', 'checked_no_action', { wetter: w(-0.8) }),
    e('e4', '2026-11-30', '04:55', '05:22', 'cleared_gritted', { streumittel: 'Salz', menge: 'ca. 4 kg', wetter: w(-2.2, 1.0), fotos: [f[2]], fotos_gesamt: 1 }),
    e('e5', '2026-11-30', '06:10', '06:12', 'cleared', { storniert: true, gps: 'ohne', wetter: w(-2.0) }),
    e('e6', '2026-11-28', '05:40', '05:58', 'gritted', { streumittel: 'Splitt', wetter: w(-0.4, 0, 0.6), gps: 'gps' }),
    e('e7', '2026-11-26', '18:20', '18:31', 'cleared', { wetter: w(0.6, 0.5), gps: 'ohne', nachgetragen: true }),
  ];
}

export function demoAntwort(art: string, von: string | null, bis: string | null): NachweisAntwort {
  const englisch = art === 'us' || art === 'fi';
  const betrieb =
    art === 'us'
      ? { name: 'Sample Property Services LLC', adresse: '1 Main St, Burlington, VT 05401', land: 'US', sprache: 'en', zone: 'America/New_York' }
      : art === 'fi'
        ? { name: 'Esimerkki Huolto Oy', adresse: 'Teollisuuskatu 3, 00510 Helsinki', land: 'FI', sprache: 'en', zone: 'Europe/Helsinki' }
        : { name: 'Muster Hausbetreuung GmbH', adresse: 'Gewerbestraße 3, 1234 Musterhausen', land: 'AT' };
  const objekt = englisch
    ? { name: 'Maple Court', adresse: '4 Maple St', flaechen: 'Sidewalk, entrance, garage driveway' }
    : { name: 'WEG Lindenweg 4', adresse: 'Lindenweg 4, 1234 Musterhausen', flaechen: 'Gehsteig 40 m, Hauszugang, Zufahrt Tiefgarage' };
  switch (art) {
    case 'ruht':
      return { status: 'ruht', betrieb: { name: betrieb.name }, objekt: { name: objekt.name } };
    case 'ungueltig':
      return { status: 'ungueltig' };
    case 'gedrosselt':
      return { status: 'gedrosselt', warten_s: 1740 };
    case 'fehler':
      return { status: 'fehler' };
    case 'kein_link':
      return { status: 'kein_link' };
  }
  const alle = art === 'leer' ? [] : einsaetze(art === 'namen');
  const v = von ?? '2026-10-01';
  const b = bis ?? '2026-12-02';
  const liste = alle
    .filter((e) => {
      const tag = e.beginn.slice(0, 10);
      return tag >= v && tag <= b;
    })
    // freie Mengen-Eingaben der Beispiel-Betriebe ohne deutsches „ca.“
    .map((e) => (englisch && e.menge ? { ...e, menge: e.menge.replace(/^ca\. /, '') } : e));
  return {
    status: 'ok',
    betrieb,
    objekt,
    zeitraum: { von: v, bis: b },
    link: { namen: art === 'namen' ? 'kuerzel' : 'aus', gueltig_bis: '2027-04-30' },
    einsaetze: liste.sort((x, y) => Date.parse(y.beginn) - Date.parse(x.beginn)),
    gekuerzt: false,
    fotos_gekuerzt: false,
    stand: new Date('2026-12-02T12:05:00Z').toISOString(),
    fotos_gueltig_s: 900,
  };
}
