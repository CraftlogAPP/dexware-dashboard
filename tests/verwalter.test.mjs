// Verwalter ernennen / zurückstufen im Dashboard (C1 #4) — wie die Apps: nur der Inhaber, nur Mitarbeiter/Verwalter
// (nie der Inhaber, nie man selbst), Rückfrage mit dem App-Text, Server-RPC set_member_role (8 Orts-Prüf-Apps +
// WinterDex) bzw. set_member_admin (KfzDex). Fehlt der Server-Nachtrag, kommt der Hinweis der App statt eines Fehlercodes.
//   Aufruf:  node tests/verwalter.test.mjs
import './i18n-quelle.mjs'; // Quelltext-Prüfungen sehen den deutschen Wortlaut (Sprach-Umbau)
import { existsSync, readFileSync } from 'node:fs';
import { check, ende, fakeClient, lade, quelle } from './q-helfer.mjs';
import { appOrdner } from './app-stand.mjs';

const O = await lade('src/lib/orgApi.ts');
const K = await lade('src/kfzdex/api.ts');

// RPC wie der Server: nur Inhaber, nur admin/worker
const rollen = { u2: 'worker', u3: 'admin', u1: 'owner' };
const sb = fakeClient({}, {
  rpc: {
    set_member_role: ({ p_user, p_role }) => {
      if (!['admin', 'worker'].includes(p_role)) return { data: null, error: { message: 'invalid role' } };
      if (!rollen[p_user] || rollen[p_user] === 'owner') return { data: null, error: { message: 'member not found, is owner, or no access' } };
      rollen[p_user] = p_role;
      return { data: null, error: null };
    },
  },
});
await O.setMemberRole(sb, 'u2', 'admin');
check('Mitarbeiter → Verwalter', rollen.u2 === 'admin');
await O.setMemberRole(sb, 'u3', 'worker');
check('Verwalter → Mitarbeiter', rollen.u3 === 'worker');
let f = null;
try { await O.setMemberRole(sb, 'u1', 'worker'); } catch (e) { f = e; }
check('Inhaber nicht änderbar (Server-Fehler kommt an)', !!f && rollen.u1 === 'owner');
f = null;
try { await O.setMemberRole(fakeClient({}), 'u2', 'admin'); } catch (e) { f = e; }
check('ohne Server-Nachtrag: Hinweis „gerade freigeschaltet“ statt Fehlercode', !!f && f.message === O.VERWALTER_NICHT_BEREIT);
check('Erkennung wie die App (PGRST202, 42883, 23514, Text)', ['PGRST202', '42883', '23514'].every((code) => O.verwalterNichtBereit({ code })) && O.verwalterNichtBereit({ message: 'Could not find the function public.set_member_role' }) && !O.verwalterNichtBereit({ code: '42501', message: 'permission denied' }));
check('genau die 9 Apps mit Verwalter-Rolle', [...O.VERWALTER_APPS].sort().join(',') === 'feuerdex,geruestdex,gurtdex,hebedex,leiterdex,regaldex,spieldex,toredex,winterdex');
check('Rückfrage wie die App', /^Zum Verwalter machen\? a@b\.example darf dann das Team sehen, den Team-Code teilen und erneuern und Mitarbeiter entfernen\. Abo, Betriebsdaten und Standorte und Leitern bleiben bei dir\./.test(O.verwalterFrage('a@b.example', true, 'Mitarbeiter', 'Standorte und Leitern')));

const kfzRpc = [];
const sbK = fakeClient({}, { rpc: { set_member_admin: (a) => (kfzRpc.push(a), { data: null, error: null }) } });
await K.setKfzMemberAdmin(sbK, 'm7', true);
check('KfzDex: set_member_admin(p_member, p_admin)', kfzRpc[0]?.p_member === 'm7' && kfzRpc[0]?.p_admin === true);
check('KfzDex-Rückfrage nennt den belegten Platz wie die App', K.kfzVerwalterFrage('X', true).includes('Ein Verwalter belegt weiter einen Platz.'));

const tp = quelle('src/components/TeamPage.tsx');
check('Team-Seite: Knopf nur für Inhaber in Verwalter-Apps', tp.includes('const kannRollen = isOwner && VERWALTER_APPS.has(app.id);'));
check('Team-Seite: nie man selbst, nie der Inhaber', tp.includes("{kannRollen && m.user_id !== session?.user.id && (m.role === 'admin' || m.role === 'worker') && ("));
check('Team-Seite: Beschriftung wie die App', tp.includes("m.role === 'admin' ? 'Verwalter-Rechte entziehen' : 'Zum Verwalter machen'"));
const kt = quelle('src/kfzdex/pages/Team.tsx');
check('KfzDex-Team: Knopf nur für Inhaber, nie man selbst/Inhaber', kt.includes("{!me && m.role !== 'owner' && (") && kt.includes('{isOwner && ('));

const APP = `${appOrdner('LeiterDex')}/mobile/src`;
if (existsSync(APP)) {
  check('LeiterDex-App ruft set_member_role(p_user, p_role)', readFileSync(`${APP}/data/supabaseRepository.ts`, 'utf8').includes("supabase.rpc('set_member_role', { p_user: userId, p_role: role })"));
}
const KFZ = `${appOrdner('KfzDex')}/src/lib/queries.ts`;
if (existsSync(KFZ)) check('KfzDex-App ruft set_member_admin(p_member, p_admin)', readFileSync(KFZ, 'utf8').includes("supabase.rpc('set_member_admin', { p_member: memberId, p_admin: admin })"));
ende();
