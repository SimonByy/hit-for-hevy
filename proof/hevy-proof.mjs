// Stap 0-proef: koppelen, routines lezen, één TESTroutine bijwerken en terugzetten.
// Geen app-code. Geen dependencies (Node 18+). Tokens blijven in het geheugen en worden niet gelogd.
//
// Raakt NOOIT een bestaande routine aan: het maakt een kopie "HIT proof (safe to delete)"
// en werkt alleen die kopie bij.
//
// Vereist in proof/.env:
//   HEVY_CLIENT_ID=...
//   HEVY_CLIENT_SECRET=...
//   REDIRECT_URI=http://localhost:8787/callback   (moet exact als redirect-URI in de Hevy OAuth-app staan)
//   SOURCE_ROUTINE_ID=...                         (optioneel: routine om te kopiëren, anders de eerste)

import http from 'node:http';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';

const env = Object.fromEntries(
  readFileSync(new URL('./.env', import.meta.url), 'utf8')
    .split(/\r?\n/).filter((l) => l.includes('=') && !l.startsWith('#'))
    .map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]),
);
const { HEVY_CLIENT_ID, HEVY_CLIENT_SECRET, REDIRECT_URI, SOURCE_ROUTINE_ID } = env;
if (!HEVY_CLIENT_ID || !HEVY_CLIENT_SECRET || !REDIRECT_URI) throw new Error('Vul proof/.env in');

const API = 'https://api.hevyapp.com';
const PROOF_TITLE = 'HIT proof (safe to delete)';
const state = randomBytes(16).toString('hex');
let token;

async function api(method, path, body) {
  const res = await fetch(API + path, {
    method,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status} ${text.slice(0, 600)}`);
  return text ? JSON.parse(text) : null;
}

// Alles wat Hevy na een PUT ongewijzigd moet laten (dus zonder id's, tijdstempels en notities).
function shape(r) {
  return {
    title: r.title,
    folder_id: r.folder_id,
    notes: r.notes ?? null,
    exercises: r.exercises.map((e) => ({
      exercise_template_id: e.exercise_template_id,
      superset_id: e.superset_id ?? null,
      rest_seconds: e.rest_seconds ?? null,
      sets: e.sets.map((s) => ({
        type: s.type, weight_kg: s.weight_kg ?? null, reps: s.reps ?? null,
        distance_meters: s.distance_meters ?? null, duration_seconds: s.duration_seconds ?? null,
        custom_metric: s.custom_metric ?? null,
        rep_range: s.rep_range ? { start: s.rep_range.start ?? null, end: s.rep_range.end ?? null } : null,
      })),
    })),
  };
}
const notesOf = (r) => r.exercises.map((e) => (e.pinned_notes ?? []).map((n) => n.content));

function toBody(r, notesPerExercise, { forCreate = false } = {}) {
  const s = shape(r);
  return {
    routine: {
      title: forCreate ? PROOF_TITLE : s.title,
      folder_id: s.folder_id,
      notes: s.notes ?? '',
      exercises: s.exercises.map((e, i) => ({
        ...e,
        // PUT weigert rep_range: null ("Expected object, received null"), ondanks nullable in de spec.
        // Weglaten = geen rep range, zelfde betekenis.
        sets: e.sets.map(({ rep_range, ...set }) => (rep_range ? { ...set, rep_range } : set)),
        pinned_notes: notesPerExercise[i].map((content) => ({ content })),
      })),
    },
  };
}

function diff(a, b, label) {
  const ja = JSON.stringify(a), jb = JSON.stringify(b);
  console.log(ja === jb ? `  OK   ${label}` : `  FOUT ${label}\n    voor: ${ja}\n    na:   ${jb}`);
  return ja === jb;
}

async function run() {
  // 1. Lezen
  const folders = await api('GET', '/v1/routine_folders?page=1&pageSize=10');
  console.log('Mappen:', folders.routine_folders.map((f) => `${f.id}:${f.title}`).join(', ') || '(geen)');
  const list = await api('GET', '/v1/routines?page=1&pageSize=10');
  console.log(`Routines (pagina 1 van ${list.page_count}):`, list.routines.map((r) => r.title).join(', '));

  const src = SOURCE_ROUTINE_ID
    ? (await api('GET', `/v1/routines/${SOURCE_ROUTINE_ID}`)).routine
    : list.routines.find((r) => r.title !== PROOF_TITLE);
  if (!src) throw new Error('Geen routine om te kopiëren');
  console.log(`Bron (alleen gelezen): "${src.title}", ${src.exercises.length} oefeningen`);

  // 2. Testroutine maken als kopie (inclusief bestaande notities als "gebruikerstekst")
  // Bestaat de testroutine al (vorige run), dan die hergebruiken in plaats van een nieuwe te maken.
  let id = list.routines.find((r) => r.title === PROOF_TITLE)?.id;
  if (id) {
    console.log(`Bestaande testroutine hergebruikt: ${id}`);
  } else {
    // Volgens de spec: 201 { routine: Routine }. Wijkt het af, dan logt de proef dat (zie issues I3).
    const created = (await api('POST', '/v1/routines', toBody(src, notesOf(src), { forCreate: true }))).routine;
    if (Array.isArray(created)) console.log('  LET OP: POST gaf routine als array terug (afwijking van de spec)');
    id = Array.isArray(created) ? created[0].id : created.id;
    console.log(`Testroutine aangemaakt: ${id}`);
  }
  const before = (await api('GET', `/v1/routines/${id}`)).routine;
  diff({ ...shape(src), title: PROOF_TITLE }, shape(before), 'testroutine gelijk aan bron');

  // 3. Alleen notities wijzigen: per oefening een extra pinned note met targets
  const backup = notesOf(before);
  const withTargets = backup.map((n, i) => [...n, `Set 1: 0 x 0 | 🎯 proof ${i + 1}`]);
  await api('PUT', `/v1/routines/${id}`, toBody(before, withTargets));
  const after = (await api('GET', `/v1/routines/${id}`)).routine;
  console.log('Na schrijven:');
  const ok1 = diff(shape(before), shape(after), 'oefeningen, sets, gewichten, reps, rust, supersets, titel, map');
  const ok2 = diff(withTargets, notesOf(after), 'notities zoals bedoeld');

  // 4. Undo
  await api('PUT', `/v1/routines/${id}`, toBody(after, backup));
  const undone = (await api('GET', `/v1/routines/${id}`)).routine;
  console.log('Na undo:');
  const ok3 = diff(shape(before), shape(undone), 'structuur ongewijzigd');
  const ok4 = diff(backup, notesOf(undone), 'notities exact terug');

  // 5. Historiek: volgorde van sets controleren (zie docs/issues.md I1)
  const tpl = before.exercises[0]?.exercise_template_id;
  if (tpl) {
    const h = await api('GET', `/v1/exercise_history/${tpl}`);
    const first = h.exercise_history.slice(0, 8).map((s) => `${s.workout_start_time.slice(0, 10)} ${s.set_type} ${s.weight_kg}x${s.reps}`);
    console.log(`Historiek ${tpl} (eerste 8 sets, ${h.exercise_history.length} totaal):\n  ${first.join('\n  ')}`);
    const t = await api('GET', `/v1/exercise_templates/${tpl}`);
    console.log(`Type oefening: ${t.type ?? JSON.stringify(t).slice(0, 120)}`);
  }

  console.log(ok1 && ok2 && ok3 && ok4 ? '\nPROEF GESLAAGD' : '\nPROEF MISLUKT');
  console.log(`Verwijder "${PROOF_TITLE}" zelf in Hevy (de API kan geen routines verwijderen).`);
}

const port = new URL(REDIRECT_URI).port || 80;
const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, REDIRECT_URI);
  if (u.pathname !== new URL(REDIRECT_URI).pathname) return res.end();
  try {
    if (u.searchParams.get('state') !== state) throw new Error('state klopt niet');
    if (u.searchParams.get('error')) throw new Error(u.searchParams.get('error'));
    const r = await fetch('https://hevy.com/api/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'authorization_code', code: u.searchParams.get('code'),
        client_id: HEVY_CLIENT_ID, client_secret: HEVY_CLIENT_SECRET,
      }),
    });
    const t = await r.json();
    if (!r.ok) throw new Error(`token ${r.status} ${JSON.stringify(t)}`);
    token = t.access_token;
    console.log(`Gekoppeld als ${t.username} (expires_in ${t.expires_in}s, refresh_token ${t.refresh_token ? 'ja' : 'nee'})`);
    res.end('Gekoppeld. Kijk in de terminal.');
    await run();
  } catch (e) {
    console.error('FOUT:', e.message);
    res.end('Fout: ' + e.message);
  } finally {
    server.close();
  }
});
server.listen(port, () => {
  const auth = new URL('https://hevy.com/oauth/authorize');
  auth.search = new URLSearchParams({ client_id: HEVY_CLIENT_ID, redirect_uri: REDIRECT_URI, state });
  console.log('Open deze link en keur goed:\n' + auth);
});
