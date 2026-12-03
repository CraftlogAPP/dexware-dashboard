// Laufzettel — Beispiel-Zeitblöcke (nur Dev-Server/Vorschau, geladen über demo.ts). Heute passend zu den Beispielkarten,
// dazu die Werktage der letzten Wochen für Tom, Lena, Murat, Jonas und Petra (Büro). Absichtlich dabei, damit Vorschau und
// Prüfer alles sehen: ein vom Büro korrigierter Block, ein nachgereichter, ein offener „Ende fehlt“, ein gestrichener,
// ein selbst nachgetragener, ein Tag ohne Pause und ein Tag über 10 Stunden.

import { addDays, newId, startOfDay } from '../logic';
import type { Job, PinnMember, ZeitAenderung, ZeitArt, ZeitBlock } from '../types';

const MIN = 60_000;

export function seedZeit(orgId: string, members: PinnMember[], jobs: Job[]): { zeit: ZeitBlock[]; verlauf: ZeitAenderung[] } {
  const zeit: ZeitBlock[] = [];
  const verlauf: ZeitAenderung[] = [];
  const name = (uid: string) => members.find((m) => m.user_id === uid)?.display_name ?? 'Ohne Namen';
  const block = (uid: string, art: ZeitArt, beginn: number, ende: number | null, job: Job | null = null, extra: Partial<ZeitBlock> = {}): ZeitBlock => {
    const b: ZeitBlock = {
      id: newId(),
      org_id: orgId,
      user_id: uid,
      user_name: name(uid),
      art,
      job_id: art === 'auftrag' ? (job?.id ?? null) : null,
      kunde: art === 'auftrag' ? (job?.customer_name ?? job?.address ?? job?.title ?? null) : null,
      beginn: new Date(beginn).toISOString(),
      ende: ende === null ? null : new Date(ende).toISOString(),
      nachgetragen: false,
      notiz: null,
      korrigiert_von: null,
      korrigiert_name: null,
      korrigiert_am: null,
      korrektur_grund: null,
      nachgereicht_am: null,
      gestrichen_am: null,
      gestrichen_von: null,
      gestrichen_name: null,
      gestrichen_grund: null,
      created_at: new Date(ende ?? beginn).toISOString(),
      updated_at: new Date(ende ?? beginn).toISOString(),
      ...extra,
    };
    zeit.push(b);
    return b;
  };
  const now = Date.now();
  const ago = (min: number) => now - min * MIN;
  const job = (id: string) => jobs.find((j) => j.id === id) ?? null;
  const jobOf = (uid: string, pred: (j: Job) => boolean) => jobs.find((j) => j.assignee_id === uid && pred(j)) ?? null;
  const kundenNamen = [...new Set(jobs.map((j) => j.customer_name).filter((x): x is string => !!x))];

  // ---------- heute (passt zu den Beispielkarten in demo.ts) ----------
  const therme = job('demo-therme');
  block('u-tom', 'fahrt', ago(47 + 34), ago(47));
  block('u-tom', 'auftrag', ago(47), null, therme);
  block('u-jonas', 'fahrt', ago(47 + 22), ago(44));
  block('u-jonas', 'auftrag', ago(44), null, therme); // Helfer: „Ich bin dabei“
  const wasserhahn = job('demo-wasserhahn');
  const heizung = jobOf('u-lena', (j) => j.title.startsWith('Heizung macht'));
  block('u-lena', 'fahrt', ago(200), ago(170));
  block('u-lena', 'auftrag', ago(170), ago(118), wasserhahn);
  block('u-lena', 'fahrt', ago(118), ago(65));
  block('u-lena', 'auftrag', ago(65), ago(30), heizung);
  block('u-lena', 'fahrt', ago(30), null); // Auftrag unterbrochen: Ersatzteil holen
  block('u-murat', 'fahrt', ago(15), null);
  // Petra (Büro): ab 8:15, Mittagspause 12:00–12:30 (wenn schon vorbei), dann weiter
  const t0Heute = startOfDay(new Date()).getTime();
  const petraStart = t0Heute + 8 * 60 * MIN + 15 * MIN;
  const mittag = t0Heute + 12 * 60 * MIN;
  if (now > mittag + 40 * MIN) {
    block('u-dispo', 'sonst', petraStart, mittag);
    block('u-dispo', 'pause', mittag, mittag + 30 * MIN);
    block('u-dispo', 'sonst', mittag + 30 * MIN, null);
  } else if (now > petraStart + 10 * MIN) block('u-dispo', 'sonst', petraStart, null);

  // ---------- die Werktage davor ----------
  const leute = ['u-tom', 'u-lena', 'u-murat', 'u-jonas', 'u-dispo'];
  let n = 0;
  let werktag = 0;
  for (let off = -1; off >= -45; off--) {
    const tag = addDays(startOfDay(new Date()), off);
    if (tag.getDay() === 0 || tag.getDay() === 6) continue;
    werktag++;
    const t0 = tag.getTime();
    for (const uid of leute) {
      n++;
      const at = (h: number, m = 0) => t0 + (h * 60 + m) * MIN;
      const dayJobs = jobs.filter((j) => j.assignee_id === uid && j.status === 'done' && j.finished_at && startOfDay(new Date(j.finished_at)).getTime() === t0);
      const start = at(7, (n * 7) % 25);
      if (uid === 'u-dispo') {
        const s = at(8, (n * 3) % 20);
        block(uid, 'sonst', s, s + 230 * MIN);
        block(uid, 'pause', s + 230 * MIN, s + 260 * MIN);
        block(uid, 'sonst', s + 260 * MIN, s + (470 + (n % 4) * 10) * MIN);
        continue;
      }
      // Murat am letzten Werktag: Feierabend vergessen → „Ende fehlt“
      if (uid === 'u-murat' && werktag === 1) {
        block(uid, 'fahrt', start, start + 30 * MIN);
        block(uid, 'auftrag', start + 30 * MIN, start + 260 * MIN, dayJobs[0] ?? null);
        block(uid, 'fahrt', start + 260 * MIN, null);
        continue;
      }
      // Tom: ein langer Tag (über 10 Stunden)
      const lang = uid === 'u-tom' && werktag === 6;
      // Jonas: ein Tag ohne Pause
      const ohnePause = uid === 'u-jonas' && werktag === 4;
      const a1 = 165 + ((n * 13) % 60);
      const f2 = 15 + ((n * 5) % 20);
      const a2 = lang ? 380 : 175 + ((n * 11) % 70);
      // Kunde ohne passende Beispielkarte: nur der Name (wie ein Block, dessen Karte gelöscht wurde)
      const k = (i: number) => (dayJobs[i] ? {} : { kunde: kundenNamen[(werktag * 3 + leute.indexOf(uid) * 2 + i) % kundenNamen.length] });
      let t = start;
      const f1 = block(uid, 'fahrt', t, (t += (20 + (n % 3) * 8) * MIN));
      const k1 = block(uid, 'auftrag', t, (t += a1 * MIN), dayJobs[0] ?? null, k(0));
      const fz = block(uid, 'fahrt', t, (t += f2 * MIN));
      if (!ohnePause) block(uid, 'pause', t, (t += 30 * MIN));
      const k2 = block(uid, 'auftrag', t, (t += a2 * MIN), dayJobs[1] ?? null, k(1));
      const heim = block(uid, 'fahrt', t, (t += (18 + (n % 4) * 6) * MIN));

      // Sonderfälle für die Vorschau
      if (uid === 'u-tom' && werktag === 3) {
        // Büro korrigiert das Ende der Heimfahrt (Feierabend vergessen) — mit Verlauf
        const vorher = heim.ende!;
        const nachher = new Date(Date.parse(vorher) + 40 * MIN).toISOString();
        heim.ende = nachher;
        heim.korrigiert_von = 'u-dispo';
        heim.korrigiert_name = name('u-dispo');
        heim.korrigiert_am = new Date(t0 + 32 * 60 * MIN).toISOString();
        heim.korrektur_grund = 'Feierabend vergessen, Rückfahrt laut Telefonat';
        verlauf.push({
          id: verlauf.length + 1, zeit_id: heim.id, org_id: orgId, actor_id: 'u-dispo', actor_name: name('u-dispo'), actor_rolle: 'dispatcher',
          at: heim.korrigiert_am, art: 'korrektur', vorher: { art: 'fahrt', beginn: heim.beginn, ende: vorher }, nachher: { art: 'fahrt', beginn: heim.beginn, ende: nachher },
          grund: heim.korrektur_grund,
        });
      }
      if (uid === 'u-lena' && werktag === 9) {
        const am = new Date(t0 + 10 * 24 * 60 * MIN + 9 * 60 * MIN).toISOString();
        for (const b of zeit.filter((x) => x.user_id === uid && Date.parse(x.beginn) >= t0 && Date.parse(x.beginn) < t0 + 24 * 60 * MIN)) b.nachgereicht_am = am;
      }
      if (uid === 'u-lena' && werktag === 5) {
        const g = block(uid, 'fahrt', Date.parse(fz.beginn), Date.parse(fz.ende!), null, {
          gestrichen_am: new Date(t0 + 20 * 60 * MIN).toISOString(), gestrichen_von: 'u-chef', gestrichen_name: name('u-chef'), gestrichen_grund: 'doppelt erfasst',
        });
        verlauf.push({
          id: verlauf.length + 1, zeit_id: g.id, org_id: orgId, actor_id: 'u-chef', actor_name: name('u-chef'), actor_rolle: 'owner',
          at: g.gestrichen_am!, art: 'gestrichen', vorher: { art: 'fahrt', beginn: g.beginn, ende: g.ende! }, nachher: null, grund: 'doppelt erfasst',
        });
      }
      if (uid === 'u-tom' && werktag === 2) {
        const vorher = k1.beginn;
        k1.beginn = new Date(Date.parse(k1.beginn) - 10 * MIN).toISOString();
        f1.ende = k1.beginn; // die App verschiebt die Fahrt davor mit
        k1.nachgetragen = true;
        verlauf.push({
          id: verlauf.length + 1, zeit_id: k1.id, org_id: orgId, actor_id: 'u-tom', actor_name: name('u-tom'), actor_rolle: 'worker',
          at: new Date(t0 + 17 * 60 * MIN).toISOString(), art: 'selbst', vorher: { art: 'auftrag', beginn: vorher, ende: k1.ende! }, nachher: { art: 'auftrag', beginn: k1.beginn, ende: k1.ende! }, grund: null,
        });
      }
      void k2;
    }
  }
  return { zeit, verlauf };
}
