// Datos de la app.
//   data/plan.json  -> plan original (se publica con el código)
//   state           -> tus cambios y registros (solo en este dispositivo, IndexedDB)
import { isDate, addDays, monday } from './dates.js';
import { UNITS, STATIONS, groupsOf, sameName } from './exercises.js';

export const TYPES = {
  fuerza: 'Gimnasio', hyrox: 'HYROX', carrera: 'Carrera', futbol: 'Fútbol',
  movilidad: 'Movilidad', descanso: 'Descanso', competicion: 'Competición'
};
export const MEALS = { desayuno: 'Desayuno', comida: 'Comida', cena: 'Cena' };

const str = v => (typeof v === 'string' ? v : v == null ? '' : String(v));
const num = v => (v === '' || v == null || !Number.isFinite(Number(v)) ? null : Number(v));
const list = v => (Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : []);
const obj = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
export const uid = () => 'x' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

const block = b => ({
  id: str(b.id) || uid(), type: Object.hasOwn(TYPES, b.type) ? b.type : 'fuerza',
  title: str(b.title), light: !!b.light, note: str(b.note)
});
const competition = c => ({
  id: str(c.id) || uid(), name: str(c.name), date: c.date, category: str(c.category),
  place: str(c.place), goal: str(c.goal), result: str(c.result), notes: str(c.notes)
});
const exercise = e => ({
  name: str(e.name), sets: num(e.sets) ?? 1, reps: num(e.reps) ?? 0,
  unit: Object.hasOwn(UNITS, e.unit) ? e.unit : 'reps', kg: num(e.kg)
});
const phase = p => ({ name: str(p.name), start: p.start, end: p.end, goal: str(p.goal) });
const okPhase = p => isDate(p.start) && isDate(p.end) && p.start <= p.end;

export let plan = null;
export let state = clean({});

// Deja los datos con una forma conocida, vengan de la base local o de una copia importada.
function clean(raw) {
  const s = obj(raw);
  return {
    days: Object.fromEntries(Object.entries(obj(s.days)).filter(([k]) => isDate(k)).map(([k, v]) => [k, list(v).map(block)])),
    phases: Array.isArray(s.phases) ? list(s.phases).filter(okPhase).map(phase) : null,
    competitions: Array.isArray(s.competitions) ? list(s.competitions).filter(c => isDate(c.date)).map(competition) : null,
    logs: Object.fromEntries(Object.entries(obj(s.logs)).map(([k, v]) => {
      const l = obj(v);
      return [k, { done: !!l.done, min: num(l.min), km: num(l.km), rpe: num(l.rpe), note: str(l.note), ex: list(l.ex).map(exercise) }];
    })),
    meals: Object.fromEntries(Object.entries(obj(s.meals)).filter(([k]) => isDate(k)).map(([k, v]) => [k,
      Object.fromEntries(Object.keys(MEALS).map(m => [m, str(obj(v)[m])]).filter(x => x[1]))])),
    sleep: Object.fromEntries(Object.entries(obj(s.sleep)).filter(([k]) => isDate(k)).map(([k, v]) => {
      const l = obj(v); return [k, { hours: num(l.hours), quality: num(l.quality), note: str(l.note) }];
    })),
    restNotes: str(s.restNotes),
    lastBackup: isDate(s.lastBackup) ? s.lastBackup : null
  };
}

/* ---------- IndexedDB ---------- */
function db() {
  return new Promise((ok, ko) => {
    const r = indexedDB.open('trainingapp', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => ok(r.result);
    r.onerror = () => ko(r.error);
  });
}
async function kv(mode, fn) {
  const d = await db();
  try {
    return await new Promise((ok, ko) => {
      const t = d.transaction('kv', mode);
      const r = fn(t.objectStore('kv'));
      t.oncomplete = () => ok(r.result);
      t.onerror = t.onabort = () => ko(t.error);
    });
  } finally { d.close(); }
}
// En cola, para que siempre quede escrito el último estado.
let queue = Promise.resolve();
export const save = () => (queue = queue.catch(() => {}).then(() => kv('readwrite', s => s.put(state, 'state'))));

export async function load() {
  const res = await fetch('data/plan.json');
  if (!res.ok) throw new Error('No se ha podido leer data/plan.json');
  plan = await res.json();
  for (const [date, blocks] of Object.entries(plan.days)) {
    plan.days[date] = blocks.map((b, i) => block({ ...b, id: `${date}#${i}` }));
  }
  plan.phases = plan.phases.map(phase);
  plan.competitions = plan.competitions.map(competition);
  state = clean(await kv('readonly', s => s.get('state')));
}

/* ---------- Lectura ---------- */
export const phases = () => state.phases ?? plan.phases;
export const competitions = () => [...(state.competitions ?? plan.competitions)].sort((a, b) => a.date.localeCompare(b.date));
export const sessions = date => state.days[date] ?? plan.days[date] ?? [];
export const isEdited = date => date in state.days;
export const phaseOf = date => phases().find(p => p.start <= date && date <= p.end);
export const log = id => state.logs[id] ?? { done: false, min: null, km: null, rpe: null, note: '', ex: [] };
export const isWork = b => b.type !== 'descanso' && b.type !== 'competicion';

// Sesiones del día más las competiciones de esa fecha.
export const day = date => [
  ...competitions().filter(c => c.date === date).map(c => ({ id: c.id, type: 'competicion', title: c.name, light: false, note: c.category })),
  ...sessions(date)
];
export const mealsOf = date => state.meals[date] ?? {};

// Todas las sesiones con fecha, de la más antigua a la más reciente.
function* entries(from = '0000', to = '9999') {
  const dates = [...new Set([...Object.keys(plan.days), ...Object.keys(state.days)])].sort();
  for (const d of dates) if (d >= from && d <= to) for (const b of sessions(d)) if (isWork(b)) yield [d, b, log(b.id)];
}
// Última vez que se hizo un ejercicio o una sesión con el mismo nombre.
export function lastExercise(name, exceptId) {
  let r = null;
  for (const [d, b, l] of entries()) if (b.id !== exceptId) for (const e of l.ex) if (sameName(e.name, name)) r = { ...e, date: d };
  return r;
}
export function lastSession(block) {
  let r = null;
  for (const [d, b, l] of entries()) if (b.id !== block.id && l.ex.length && sameName(b.title, block.title)) r = { date: d, ex: l.ex };
  return r;
}
export function usedExercises(block) {
  const r = [];
  for (const [, b, l] of entries()) if (b.type === block.type && (b.type === 'hyrox' || groupsOf(b.title).some(g => groupsOf(block.title).includes(g)))) r.push(...l.ex.map(e => e.name));
  return r;
}

export function stats(from, to) {
  const zero = () => ({ planned: 0, done: 0, min: 0, km: 0 });
  const r = { ...zero(), days: 0, noMin: 0, sets: 0, reps: 0, light: 0, types: {}, groups: {}, stations: {} };
  for (const g of ['pecho', 'espalda', 'biceps', 'triceps', 'hombro']) r.groups[g] = zero();
  for (const s of STATIONS) r.stations[s.name] = 0;
  const days = new Set();
  for (const [d, b, l] of entries(from, to)) {
    const buckets = [r, (r.types[b.type] ??= zero())];
    if (b.type === 'fuerza') for (const g of groupsOf(b.title)) buckets.push(r.groups[g] ??= zero());
    if (b.light) r.light++;
    for (const x of buckets) {
      x.planned++;
      if (l.done) { x.done++; x.min += l.min ?? 0; x.km += l.km ?? 0; }
    }
    if (!l.done) continue;
    days.add(d);
    if (l.min == null) r.noMin++;
    for (const e of l.ex) { r.sets += e.sets; if (e.unit === 'reps') r.reps += e.sets * e.reps; }
    for (const s of STATIONS) if (l.ex.some(e => sameName(e.name, s.name))) r.stations[s.name]++;
  }
  r.days = days.size;
  return r;
}

/* ---------- Escritura ---------- */
export function setDay(date, blocks) { state.days[date] = blocks.map(block); }
export function swapDays(a, b) {
  const x = sessions(a), y = sessions(b);
  setDay(a, y); setDay(b, x);
}
const isPlanDay = d => d in plan.days || !!phaseOf(d);
const orRest = (d, bs) => (bs.length || !isPlanDay(d) ? bs : [{ type: 'descanso', title: 'Descanso' }]);
export const addSession = (date, b) => setDay(date, [...sessions(date).filter(x => x.type !== 'descanso'), b]);
export const removeSession = (date, id) => setDay(date, orRest(date, sessions(date).filter(b => b.id !== id)));
export function moveSession(id, from, to) {
  const b = sessions(from).find(x => x.id === id);
  removeSession(from, id); addSession(to, b);
}
export function copyMeals(from, to) {
  let n = 0;
  for (let i = 0; i < 7; i++) {
    const a = mealsOf(addDays(monday(from), i)), d = addDays(monday(to), i);
    for (const m of Object.keys(MEALS)) if (a[m] && !mealsOf(d)[m]) { (state.meals[d] ??= {})[m] = a[m]; n++; }
  }
  return n;
}
// Restaura el día y los que intercambiaron sesiones con él, para que ninguna quede duplicada o perdida.
export function restoreDay(date) {
  const origin = id => (id.includes('#') ? id.split('#')[0] : null);
  const out = new Set([date]);
  for (const d of out) {
    for (const b of state.days[d] ?? []) { const o = origin(b.id); if (o) out.add(o); }
    for (const [k, v] of Object.entries(state.days)) if (v.some(b => origin(b.id) === d)) out.add(k);
  }
  const changed = [...out].filter(isEdited);
  changed.forEach(d => delete state.days[d]);
  return changed.sort();
}

/* ---------- Copia de seguridad ---------- */
export const backup = () => JSON.stringify({ app: 'trainingapp', version: 1, state }, null, 2);
export async function restoreBackup(text) {
  let data;
  try { data = JSON.parse(text); } catch { throw new Error('El archivo no es una copia válida.'); }
  if (data?.app !== 'trainingapp' || !data.state) throw new Error('El archivo no es una copia de esta app.');
  const prev = state;
  state = clean(data.state);
  try { await save(); } catch (e) { state = prev; throw e; }
}
