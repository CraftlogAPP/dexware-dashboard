// Ortung im Browser bei ruhendem Gerät: Laptop oder Tablet ohne GPS-Chip melden nur EINE Position, solange sie stehen.
// Trotzdem muss beim Speichern eine frische Position da sein („Ende“), und der Beginn darf sich nicht verschieben.
//   Aufruf:  node tests/gps-nachfragen.test.mjs
import { mock } from 'node:test';
import { check, ende, lade, quelle } from './q-helfer.mjs';

const { starteOrtung, waehleBeginn, GPS_NACHFRAGE_MS } = await lade('src/winterdex/einsatz/ortung.ts');
const { frischeEndPosition } = await lade('src/pruefen/endPosition.ts');
const START = Date.parse('2026-12-24T08:00:00Z');

/** Nachbau: Jede Anmeldung liefert nach 300 ms EINE Position mit der Zeit von jetzt, danach nichts mehr. */
function geraet({ empfang = () => true, sichtbar = () => true, laufend = 0 } = {}) {
  mock.timers.reset();
  mock.timers.enable({ apis: ['setInterval', 'setTimeout', 'Date'], now: START });
  const g = { an: 0, ab: 0, offen: new Map(), hoechstens: 0, letzte: null, best: null, fest: false, erste: 0, genauigkeit: 35 };
  const melde = (cb) => empfang() && cb({ timestamp: Date.now(), coords: { latitude: 47.8, longitude: 16.5, accuracy: g.genauigkeit } });
  const geo = {
    watchPosition(cb) {
      const id = ++g.an;
      const t = [setTimeout(() => g.offen.has(id) && melde(cb), 300)];
      if (laufend) t.push(setInterval(() => g.offen.has(id) && melde(cb), laufend));
      g.offen.set(id, t);
      g.hoechstens = Math.max(g.hoechstens, g.offen.size);
      return id;
    },
    clearWatch(id) {
      g.ab += 1;
      for (const t of g.offen.get(id) ?? []) (clearTimeout(t), clearInterval(t));
      g.offen.delete(id);
    },
  };
  g.stopp = starteOrtung({
    geo,
    sichtbar,
    letzteAt: () => g.letzte?.at ?? null,
    onFehler: () => {},
    onPosition: (p) => {
      const fix = { lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy, at: new Date(p.timestamp).toISOString() };
      g.letzte = fix;
      g.erste ||= Date.now();
      const r = waehleBeginn(g.best, g.fest, fix, Date.now() - g.erste > 20000);
      g.best = r.beginn;
      g.fest = r.fest;
    },
  });
  g.warte = (s) => {
    for (let i = 0; i < s * 10; i++) mock.timers.tick(100);
  };
  return g;
}

check('nachgefragt wird deutlich vor der Grenze von 2 Minuten', GPS_NACHFRAGE_MS === 60000);

{
  const g = geraet();
  g.warte(5);
  const beginn = g.best.at;
  g.genauigkeit = 22; // spätere Position ist genauer — der Beginn steht trotzdem fest
  let immer = true;
  let aeltestes = 0;
  for (let s = 5; s < 1200; s += 1) {
    g.warte(1);
    immer &&= !!frischeEndPosition(g.letzte);
    aeltestes = Math.max(aeltestes, Date.now() - Date.parse(g.letzte.at));
  }
  check('ruhendes Gerät, 20 Minuten: „Ende“ wäre in jeder Sekunde da', immer, `älteste Position ${aeltestes / 1000} s`);
  check('die Position wird nie älter als 80 s', aeltestes <= 80000, `${aeltestes / 1000} s`);
  check('der Beginn bleibt, auch wenn spätere Positionen genauer sind', g.best.at === beginn && g.best.accuracy === 35, g.best);
  check('etwa einmal je Minute, nicht öfter', g.an >= 14 && g.an <= 21, `${g.an} Anmeldungen`);
  check('nie zwei Ortungen gleichzeitig', g.hoechstens === 1);
  g.stopp();
  const an = g.an;
  g.warte(300);
  check('nach dem Schließen läuft nichts weiter', g.offen.size === 0 && g.an === an);
}
{
  const g = geraet({ laufend: 1000 });
  g.warte(600);
  check('Handy mit laufenden Meldungen: keine einzige Neuanmeldung', g.an === 1 && g.ab === 0, `${g.an} an, ${g.ab} ab`);
  g.stopp();
}
{
  let da = true;
  const g = geraet({ sichtbar: () => da });
  g.warte(5);
  da = false;
  g.warte(600);
  check('Tab im Hintergrund: es wird nicht nachgefragt', g.an === 1);
  check('… und eine alte Position wird nicht zu „Ende“', frischeEndPosition(g.letzte) === null);
  da = true;
  g.warte(15);
  check('Tab wieder vorne: frische Position nach höchstens 15 s', !!frischeEndPosition(g.letzte));
  g.stopp();
}
{
  let netz = true;
  const g = geraet({ empfang: () => netz });
  g.warte(5);
  netz = false;
  g.warte(600);
  check('kein Empfang: höchstens eine Anfrage je Minute, kein „Ende“', g.an <= 12 && frischeEndPosition(g.letzte) === null, `${g.an} Anmeldungen`);
  g.stopp();
}
{
  const g = geraet({ empfang: () => false });
  g.warte(600);
  check('noch nie eine Position (nicht erlaubt): keine Neuanmeldung', g.an === 1);
  g.stopp();
}
{
  const g = geraet();
  g.warte(5);
  while (g.offen.size) g.warte(0.1);
  g.stopp(); // genau in der Pause geschlossen
  g.warte(60);
  check('in der Pause geschlossen: es wird nicht mehr angemeldet', g.offen.size === 0 && g.an === 1);
}
mock.timers.reset();

const p = (accuracy, at = 'x') => ({ lat: 1, lng: 1, accuracy, at });
check('Beginn: in den ersten 20 s zählt die genauere Position', waehleBeginn(p(40, 'a'), false, p(15, 'b'), false).beginn.at === 'b');
check('Beginn: ab ±10 m sofort fest', waehleBeginn(null, false, p(9), false).fest === true);
check('Beginn: nach 20 s steht ein brauchbarer fest', waehleBeginn(p(40, 'a'), false, p(12, 'b'), true).beginn.at === 'a');
check('Beginn: ein ungenauer wird auch später noch besser', waehleBeginn(p(800, 'a'), false, p(30, 'b'), true).beginn.at === 'b');
check('Beginn: ein fester bleibt', waehleBeginn(p(9, 'a'), true, p(3, 'b'), false).beginn.at === 'a');
const gps = quelle('src/winterdex/einsatz/gps.ts');
check('gps.ts benutzt den Baustein und meldet nirgends selbst an', gps.includes('starteOrtung({') && !gps.includes('watchPosition(') && !gps.includes('getCurrentPosition('));
ende();
