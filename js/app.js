import * as S from './store.js';
import * as D from './dates.js';
import { GROUPS, UNITS, STEP, preset, suggestions, sameName } from './exercises.js';

const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const svg = p => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${p}"/></svg>`;
const CHECK = svg('M5 12.5l4.5 4.5L19 7.5');
const CLOSE = svg('M6 6l12 12M18 6L6 18');
const LEFT = svg('M15 5l-7 7 7 7');
const RIGHT = svg('M9 5l7 7-7 7');
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const nf = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 1 });
const PLUS = svg('M12 5v14M5 12h14');
const PEN = svg('M4 20l1-4L16 5l3 3L8 19l-4 1z');
const UP = svg('M12 19V5M6 11l6-6 6 6');
const DOWN = svg('M12 5v14M6 13l6 6 6-6');
const TRASH = svg('M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13');
const ICONS = {
  fuerza: svg('M4 9v6M7 6v12M17 6v12M20 9v6M7 12h10'),
  hyrox: svg('M13 3L5 14h6l-1 7 8-11h-6l1-7z'),
  carrera: svg('M14.5 5.5a1.5 1.5 0 103 0 1.5 1.5 0 10-3 0M6 11l3-3 4.5 1-3 5 3.5 2.5-1 4.5M10.500 14L8.500 17H5M13.500 9l2 3H19'),
  futbol: svg('M12 3a9 9 0 100 18 9 9 0 000-18zM12 8l3.800 2.800-1.500 4.400H9.700l-1.500-4.400L12 8zM12 3v5M15.800 10.800l4.700-1.500M14.300 15.200l2.900 4M9.700 15.200l-2.900 4M8.200 10.800L3.500 9.300'),
  movilidad: svg('M12 4.500a1.500 1.500 0 100 .010M12 8v6M12 9l-6 3M12 9l6 3M12 14l-6 5h12l-6-5'),
  descanso: svg('M20 14.500A8.500 8.500 0 019.500 4 8.500 8.500 0 1020 14.500z'),
  competicion: svg('M6 21V4M6 4h12l-2.500 4L18 12H6')
};
const DOW = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

const SECTIONS = {
  hoy: { name: 'Hoy', icon: 'M12 7v5l3 2M12 3a9 9 0 100 18 9 9 0 000-18z', view: viewToday },
  entrenamientos: { name: 'Entrenamientos', icon: 'M4 9v6M7 6v12M17 6v12M20 9v6M7 12h10', view: viewTraining },
  comidas: { name: 'Comidas', icon: 'M7 3v18M4 3v5a3 3 0 006 0V3M17 21v-8M17 13c-2 0-3-2-3-5s1-5 3-5z', view: viewMeals },
  descanso: { name: 'Descanso', icon: 'M20 14.5A8.5 8.5 0 019.5 4 8.5 8.5 0 1020 14.5z', view: viewRest },
  competiciones: { name: 'Competiciones', icon: 'M6 21V4M6 4h12l-2.5 4L18 12H6', view: viewRaces },
  datos: { name: 'Copia de seguridad', icon: 'M12 4v11M8 11l4 4 4-4M5 20h14', view: viewData }
};

let calMode = 'semana';
let cursor = D.today();
let dashMonth = null; // mes que se ve en Hoy
let scope = 'mes';
let editing = false; // modo 'Modificar semana'
let current = null; // sesión abierta en el panel
let draft = null; // edición en curso dentro del panel

const route = () => { const r = location.hash.slice(1); return Object.hasOwn(SECTIONS, r) ? r : 'hoy'; };
const nextRace = () => S.competitions().find(c => c.date >= D.today());
const countText = d => { const n = D.diffDays(D.today(), d); return n === 0 ? 'Es hoy' : n === 1 ? 'Mañana' : `${n} días`; };

/* ================= Pintado ================= */
function render() {
  const r = route();
  const race = nextRace();
  const nav = `<nav class="nav" aria-label="Secciones">
    <div class="nav-title">Mi preparación</div>
    ${Object.entries(SECTIONS).map(([k, s]) => `<a href="#${k}" ${k === r ? 'aria-current="page"' : ''}>${svg(s.icon)}${s.name}</a>`).join('')}
    ${race ? `<div class="nav-race"><strong>${countText(race.date)}</strong>${esc(race.name)}, ${D.fmtDay(race.date)}</div>` : ''}
  </nav>`;
  $('#sidebar').innerHTML = nav;
  $('#drawer').innerHTML = nav;
  $('#topbar-title').textContent = SECTIONS[r].name;
  document.title = `${SECTIONS[r].name} | Mi preparación`;
  // Al repintar, el foco vuelve al mismo botón.
  const a = document.activeElement?.closest?.('#view [data-action]');
  const key = a && JSON.stringify(a.dataset);
  $('#view').dataset.route = r;
  $('#view').innerHTML = SECTIONS[r].view();
  if (key) [...document.querySelectorAll('#view [data-action]')].find(b => JSON.stringify(b.dataset) === key)?.focus({ preventScroll: true });
}

const describe = date => S.day(date).map(b => b.title + (b.light ? ', ligero' : '')).join(' y ') || 'sin sesiones';
const tick = b => `<button class="tick" data-action="toggle" data-id="${esc(b.id)}" aria-pressed="${S.log(b.id).done}" aria-label="${esc(b.title)}: marcar como hecho">${CHECK}</button>`;
const tile = (b, cls = '') => `<span class="tile ${cls} ${b.light ? 'light' : ''}" data-type="${b.type}">${ICONS[b.type]}</span>`;
const hm = min => (min < 60 ? `${nf.format(min)} min` : `${Math.floor(min / 60)} h${min % 60 ? ` ${Math.round(min % 60)} min` : ''}`);
const phaseNo = p => S.phases().indexOf(p) + 1;
const pct = (a, b) => (b ? Math.round(Math.min(1, Math.max(0, a / b)) * 100) : 0);
const amount = e => `${e.sets} × ${nf.format(e.reps)}${{ reps: '', m: ' m', s: ' s' }[e.unit]}${e.kg ? `, ${nf.format(e.kg)} kg` : ''}`;
const summary = b => {
  const l = S.log(b.id);
  return [b.light && 'Ligero', l.min != null && hm(l.min), l.km != null && `${nf.format(l.km)} km`, l.ex.length && plural(l.ex.length, 'ejercicio', 'ejercicios')].filter(Boolean).join(', ');
};
const pager = (title, action = 'page') => `<div class="pager"><button class="icon-btn" data-action="${action}" data-n="-1" aria-label="Anterior">${LEFT}</button><h2>${title}</h2><button class="icon-btn" data-action="${action}" data-n="1" aria-label="Siguiente">${RIGHT}</button></div>`;
const legend = () => `<div class="legend">${['fuerza', 'hyrox', 'carrera', 'futbol', 'movilidad'].map(k => `<span>${tile({ type: k }, 'xs')}${S.TYPES[k]}</span>`).join('')}<span>${tile({ type: 'fuerza', light: true }, 'xs')}Tono claro: ligero</span></div>`;
const planStart = () => S.phases().map(p => p.start).sort()[0];
const planEnd = () => S.phases().map(p => p.end).sort().at(-1);

/* ---------- Hoy ---------- */
function viewToday() {
  const t = D.today();
  dashMonth ??= (planStart() > t ? planStart() : t).slice(0, 7) + '-01';
  return `<div class="dash">
    <section class="today"><p class="muted"><b>${D.cap(D.fmtLong(t))}</b></p>${heroes(t)}</section>
    ${goalCard(t)}
    <section class="card">${pager(D.cap(D.fmtMonth(dashMonth)), 'dash-month')}${monthGrid(dashMonth)}${legend()}</section>
    <section class="card">${mealsToday(t)}</section>
    <section class="wide">${statsBlock()}</section>
  </div>`;
}
function heroes(t) {
  const items = S.day(t);
  const hero = (b, date) => {
    const now = date === t, l = S.log(b.id);
    const text = b.type === 'descanso' ? 'Toca recuperar.' : b.light ? 'Ligero: termina con margen y sin llegar al fallo.' : b.note;
    return `<article class="hero ${b.light ? 'light' : ''} ${items.length > 1 ? 'short' : ''}" data-type="${b.type}">${ICONS[b.type]}
      <div>${now ? '' : `<p>Próxima sesión, ${D.fmtLong(date)}</p>`}<h1>${esc(b.title)}</h1>${text ? `<p>${esc(text)}</p>` : ''}</div>
      ${S.isWork(b) ? `<div class="actions"><button class="btn" data-action="session" data-id="${esc(b.id)}" data-date="${date}">${now ? (l.ex.length || l.min != null ? 'Ver registro' : 'Apuntar sesión') : 'Ver sesión'}</button>${now ? `<button class="btn ghost" data-action="toggle" data-id="${esc(b.id)}" aria-pressed="${l.done}">${l.done ? `${CHECK}Hecha` : 'Marcar como hecha'}</button>` : ''}</div>` : ''}</article>`;
  };
  if (items.length) return items.map(b => hero(b, t)).join('');
  for (let i = 1; i <= 200; i++) {
    const d = D.addDays(t, i), b = S.day(d).find(x => x.type !== 'descanso');
    if (b) return hero(b, d);
  }
  return '<div class="card"><h1>Sin sesiones</h1><p class="muted">No hay nada programado. Añade sesiones desde Entrenamientos.</p></div>';
}
function goalCard(t) {
  const race = nextRace(), ps = S.phases(), now = S.phaseOf(t);
  if (!race && !ps.length) return '';
  const n = race && D.diffDays(t, race.date);
  return `<section class="card goal"><div class="goal-top">${race ? `<div><b>${n || 'Hoy'}</b>${n ? `<span>${n === 1 ? 'día' : 'días'}</span>` : ''}</div><div><span>${esc(race.name)}</span><small>${D.cap(D.fmtLong(race.date))}</small></div>` : '<div><span>Plan completado</span></div>'}</div>
    <div class="stages">${ps.map((p, i) => {
      const len = D.diffDays(p.start, p.end) + 1;
      return `<button class="${p === now ? 'now' : ''}" style="--d:${len};--p:${pct(D.diffDays(p.start, t), len)}%" data-action="open-phases" data-i="${i}" title="${esc(p.name)}" aria-label="Fase ${i + 1}: ${esc(p.name)}"><i></i>${i + 1}</button>`;
    }).join('')}</div>
    <p>${now ? `<b>Fase ${phaseNo(now)}: ${esc(now.name)}</b><br><span class="muted">Hasta el ${D.fmtDay(now.end)}</span>` : ps.length && t < planStart() ? `<b>El plan empieza el ${D.fmtLong(planStart())}</b><br><span class="muted">${plural(ps.length, 'fase', 'fases')} hasta el ${D.fmtDay(planEnd())}</span>` : '<span class="muted">Fuera de las fases del plan</span>'}</p></section>`;
}
function monthGrid(first) {
  const d0 = D.parse(first);
  const n = new Date(d0.getFullYear(), d0.getMonth() + 1, 0).getDate();
  let cells = DOW.map(d => `<span class="dow">${d}</span>`).join('') + '<span></span>'.repeat(D.diffDays(D.monday(first), first));
  for (let i = 0; i < n; i++) {
    const date = D.addDays(first, i), bs = S.day(date), work = bs.filter(S.isWork);
    const done = work.length && work.every(b => S.log(b.id).done);
    cells += `<button class="mday ${date === D.today() ? 'is-today' : ''} ${bs[0]?.light ? 'light' : ''}" ${bs[0] ? `data-type="${bs[0].type}"` : ''} data-action="day" data-date="${date}" aria-label="${D.fmtDay(date)}: ${esc(describe(date))}${done ? ', hecho' : ''}" title="${esc(describe(date))}"><b>${i + 1}</b>${bs.map(b => `<i class="${b.light ? 'light' : ''}" data-type="${b.type}">${ICONS[b.type]}</i>`).join('')}${done ? `<span class="ok">${CHECK}</span>` : ''}</button>`;
  }
  return `<div class="month">${cells}</div>`;
}
function mealsToday(t) {
  const m = S.mealsOf(t), night = S.state.sleep[t];
  return `<h2>Comidas y descanso de hoy</h2><ul class="rows" style="margin-top:.5rem">
    ${Object.entries(S.MEALS).map(([k, n]) => `<li><button class="row" data-action="meal" data-date="${t}" data-meal="${k}"><span class="grow"><b>${n}</b><br><span class="muted pre">${esc(m[k] || 'Sin planificar')}</span></span><span class="go">${m[k] ? RIGHT : PLUS}</span></button></li>`).join('')}
    <li><button class="row" data-action="sleep" data-date="${t}"><span class="grow"><b>Sueño de anoche</b><br><span class="muted">${night?.hours != null ? `${nf.format(night.hours)} h` : 'Sin apuntar'}</span></span><span class="go">${night ? RIGHT : PLUS}</span></button></li></ul>`;
}

/* ---------- Estadísticas ---------- */
function statsBlock() {
  const all = scope === 'plan';
  const d = D.parse(dashMonth);
  const s = all ? S.stats() : S.stats(dashMonth, D.iso(new Date(d.getFullYear(), d.getMonth() + 1, 0, 12)));
  const kpi = (v, of, label) => `<div class="kpi"><b>${v}${of ? ` <small>${of}</small>` : ''}</b><span>${label}</span></div>`;
  const bar = (name, x, type, extra = '') => `<div class="bar ${type ? '' : 'no-icon'}" ${type ? `data-type="${type}"` : ''}>${type ? tile({ type }) : ''}<div><div class="lab">${name}<span>${x.done} de ${x.planned}${extra}</span></div><div class="meter"><i style="--p:${pct(x.done, x.planned)}%"></i></div></div></div>`;
  const types = Object.keys(S.TYPES).filter(k => s.types[k]);
  const groups = Object.entries(s.groups).filter(([, x]) => x.planned);
  return `<div class="head" style="margin-bottom:1rem"><h2>Estadísticas</h2><div class="seg" role="group" aria-label="Periodo">${[['mes', D.cap(D.fmtMonth(dashMonth)).split(' ')[0]], ['plan', 'Todo el plan']].map(([k, n]) => `<button data-action="scope" data-scope="${k}" aria-pressed="${scope === k}">${n}</button>`).join('')}</div></div>
    <div class="kpis">${kpi(s.days, '', s.days === 1 ? 'día entrenado' : 'días entrenados')}${kpi(s.done, `de ${s.planned}`, 'sesiones hechas')}${kpi(s.min < 60 ? s.min : nf.format(s.min / 60), s.min < 60 ? 'min' : 'h', s.noMin ? `entrenando (${s.noMin} sin minutos)` : 'entrenando')}${kpi(nf.format(s.sets), '', `series, ${nf.format(s.reps)} repeticiones`)}</div>
    <div class="stat-grid">
      <div class="card"><h3>Por deporte</h3><div class="bars">${types.map(k => bar(S.TYPES[k], s.types[k], k, `${s.types[k].min ? `, ${hm(s.types[k].min)}` : ''}${s.types[k].km ? `, ${nf.format(s.types[k].km)} km` : ''}`)).join('') || '<p class="muted">Sin sesiones en este periodo.</p>'}</div></div>
      <div class="card"><h3>Gimnasio por grupo muscular</h3><div class="bars">${groups.map(([g, x]) => bar(GROUPS[g], x)).join('') || '<p class="muted">Sin sesiones de gimnasio en este periodo.</p>'}</div></div>
      <div class="card"><h3>Estaciones HYROX practicadas</h3><div class="stations">${Object.entries(s.stations).map(([n, c]) => `<div class="${c ? '' : 'zero'}"><span>${n}</span><b>${c}</b></div>`).join('')}</div></div>
      <div class="card"><h3>Minutos por semana</h3>${weekChart()}</div>
    </div>`;
}
function weekChart() {
  if (!S.phases().length) return '<p class="muted">Define alguna fase para ver las semanas del plan.</p>';
  const ws = [];
  for (let d = D.monday(planStart()); d <= planEnd() && ws.length < 20; d = D.addDays(d, 7)) ws.push([d, S.stats(d, D.addDays(d, 6)).min]);
  const max = Math.max(...ws.map(w => w[1]));
  if (!max) return '<p class="muted">Aparecerán cuando apuntes los minutos de tu primera sesión.</p>';
  return `<div class="cols">${ws.map(([d, m]) => `<div class="${m ? '' : 'none'}" title="Semana del ${D.fmtDay(d)}: ${hm(m)}">${m ? `<b>${nf.format(m)}</b>` : ''}<i style="--h:${m / max}"></i><span>${D.parse(d).getDate()}/${D.parse(d).getMonth() + 1}</span></div>`).join('')}</div>`;
}

/* ---------- Entrenamientos ---------- */
function viewTraining() {
  const modes = { semana: 'Semana', mes: 'Mes', fases: 'Fases' };
  const seg = `<div class="seg" role="group" aria-label="Vista">${Object.entries(modes).map(([k, n]) => `<button data-action="mode" data-mode="${k}" aria-pressed="${k === calMode}">${n}</button>`).join('')}</div>`;
  const now = calMode === 'fases' ? '' : '<button class="btn plain" data-action="go-today">Ir a hoy</button>';
  const first = cursor.slice(0, 7) + '-01';
  return `<div class="head">${seg}${now}</div>${calMode === 'semana' ? week() : calMode === 'fases' ? phasesView() : `<section class="card" style="margin-top:1.25rem">${pager(D.cap(D.fmtMonth(first)))}${monthGrid(first)}${legend()}</section>`}`;
}
function week() {
  const m = D.monday(cursor), t = D.today();
  const ds = Array.from({ length: 7 }, (_, i) => D.addDays(m, i));
  const s = S.stats(m, ds[6]);
  const ps = [...new Set(ds.map(S.phaseOf).filter(Boolean))];
  const sess = (b, d) => {
    if (!S.isWork(b)) return `<div class="wsess">${tile(b)}<b class="${b.type === 'descanso' ? 'muted' : ''}">${esc(b.title)}</b></div>`;
    const sum = summary(b), id = `data-id="${esc(b.id)}" data-date="${d}"`;
    return `<div><div class="wsess"><button class="open" data-action="${editing ? 'edit-day' : 'session'}" ${id}>${tile(b)}<span><b>${esc(b.title)}</b>${sum ? `<span>${sum}</span>` : ''}</span></button>${editing ? '' : tick(b)}</div>
      ${editing ? `<div class="tools" style="margin-top:.5rem"><button data-action="move" data-n="-1" ${id} aria-label="Pasar ${esc(b.title)} al día anterior">${UP}</button><button data-action="move" data-n="1" ${id} aria-label="Pasar ${esc(b.title)} al día siguiente">${DOWN}</button><button data-action="light" ${id} aria-pressed="${b.light}">Ligero</button><button data-action="remove" ${id} aria-label="Quitar ${esc(b.title)}">${TRASH}</button></div>` : ''}</div>`;
  };
  return `<section style="margin-top:1.25rem">${pager(D.range(m, ds[6]))}
      <div class="head" style="margin-top:.9rem"><p class="muted">${editing ? 'Los cambios se guardan al momento.' : s.planned ? `${s.done} de ${plural(s.planned, 'sesión', 'sesiones')}${s.min ? `, ${hm(s.min)}` : ''}` : 'Sin sesiones'}</p><button class="btn ${editing ? 'primary' : ''}" data-action="editing">${editing ? 'Terminar' : 'Modificar semana'}</button></div>
      <div class="week ${editing ? 'editing' : ''}">${ds.map(d => { const bs = S.day(d); return `<div class="card wday ${d === t ? 'is-today' : ''}"><div class="wday-date">${D.fmtWeekday(d)}<b>${D.parse(d).getDate()}</b>${editing ? '' : `<button class="icon-btn" data-action="edit-day" data-date="${d}" aria-label="Editar ${D.fmtLong(d)}">${PEN}</button>`}</div><div class="wday-list">${bs.map(b => sess(b, d)).join('')}${editing ? `<div class="tools"><button data-action="add" data-date="${d}">${PLUS}&nbsp;Añadir</button></div>` : bs.length ? '' : '<p class="muted" style="padding-top:.6rem">Sin sesiones</p>'}</div></div>`; }).join('')}</div></section>
    ${ps.map(p => `<section class="card"><h3>Fase ${phaseNo(p)}: ${esc(p.name)}</h3><p class="muted">${esc(p.goal)}</p></section>`).join('')}`;
}
function phasesView() {
  const t = D.today();
  return `<div class="phases">${S.phases().map((p, i) => {
      const s = S.stats(p.start, p.end), now = p.start <= t && t <= p.end;
      const types = Object.entries(s.types).sort((a, b) => b[1].planned - a[1].planned);
      const len = D.diffDays(p.start, p.end) + 1;
      return `<article class="card phase ${now ? 'now' : ''}" id="fase-${i}"><div class="phase-top"><span class="phase-num">${i + 1}</span><div class="grow"><h2>${esc(p.name)}</h2><p class="muted">${D.range(p.start, p.end)}, ${plural(len, 'día', 'días')}${now ? '. Estás aquí.' : ''}</p></div><button class="icon-btn" data-action="phase" data-i="${i}" aria-label="Editar fase ${i + 1}">${PEN}</button></div>
        ${types.length ? `<div class="mix" aria-hidden="true">${types.map(([k, x]) => `<i data-type="${k}" style="--n:${x.planned}">${x.planned}</i>`).join('')}</div><div class="legend" style="margin-top:0">${types.map(([k, x]) => `<span>${tile({ type: k }, 'xs')}${x.planned} ${S.TYPES[k]}</span>`).join('')}</div>` : ''}
        <p style="margin:1rem 0">${esc(p.goal)}</p>
        <div class="bar no-icon"><div><div class="lab">Progreso<span>${s.done} de ${plural(s.planned, 'sesión', 'sesiones')}${s.light ? `, ${s.light} ${s.light === 1 ? 'ligera' : 'ligeras'}` : ''}</span></div><div class="meter"><i style="--p:${pct(s.done, s.planned)}%"></i></div></div></div></article>`;
    }).join('')}</div>
    <button class="btn" data-action="phase" data-i="-1">Añadir fase</button>`;
}

/* ---------- Comidas ---------- */
function viewMeals() {
  const m = D.monday(cursor), t = D.today();
  const ds = Array.from({ length: 7 }, (_, i) => D.addDays(m, i));
  const full = ds.reduce((n, d) => n + Object.values(S.mealsOf(d)).filter(Boolean).length, 0);
  return `<section>${pager(D.range(m, ds[6]))}
    <div class="head" style="margin-top:.9rem"><p class="muted">${full} de 21 comidas planificadas</p><div class="actions"><button class="btn" data-action="copy-week">Copiar semana anterior</button><button class="btn plain" data-action="go-today">Ir a hoy</button></div></div>
    <div class="planner"><span></span>${Object.values(S.MEALS).map(n => `<span class="col">${n}</span>`).join('')}
    ${ds.map(d => `<div class="wday-date ${d === t ? 'is-today' : ''}" title="${esc(describe(d))}">${D.fmtWeekday(d)}<b>${D.parse(d).getDate()}</b><span class="dots">${S.day(d).filter(b => b.type !== 'descanso').map(b => `<i class="${b.light ? 'light' : ''}" data-type="${b.type}"></i>`).join('')}</span></div>${Object.entries(S.MEALS).map(([k, n]) => { const v = S.mealsOf(d)[k]; return `<button class="slot ${v ? '' : 'void'}" data-action="meal" data-date="${d}" data-meal="${k}" aria-label="${n}, ${D.fmtLong(d)}: ${esc(v || 'vacío')}">${v ? `<span>${esc(v)}</span>` : PLUS}</button>`; }).join('')}`).join('')}</div>
    <p class="muted small" style="margin-top:1rem">Los puntos de color indican el entreno de cada día.</p></section>`;
}

/* ---------- Descanso ---------- */
function viewRest() {
  const sl = S.state.sleep, t = D.today();
  const keys = Object.keys(sl).sort().reverse();
  const notes = `<section><div class="head"><h2>Pautas de descanso</h2><button class="btn" data-action="rest-notes">${S.state.restNotes ? 'Editar' : 'Escribir'}</button></div><p class="pre ${S.state.restNotes ? '' : 'muted'}" style="margin-top:.6rem">${esc(S.state.restNotes || 'Sin pautas todavía.')}</p></section>`;
  if (!keys.length) return `<div class="empty"><h2>Todavía no hay noches apuntadas</h2><p>Apunta cuánto has dormido y cómo te has levantado. Verás aquí la media de la semana.</p><button class="btn primary" data-action="sleep" data-date="${t}">Apuntar la noche</button></div>${notes}`;
  const last = Array.from({ length: 7 }, (_, i) => D.addDays(t, i - 6));
  const hs = last.map(d => sl[d]?.hours).filter(h => h != null);
  return `<section><div class="head"><h1>${hs.length ? `${nf.format(hs.reduce((a, b) => a + b, 0) / hs.length)} h de media` : 'Descanso'}</h1><button class="btn primary" data-action="sleep" data-date="${t}">Apuntar la noche</button></div>
      <p class="muted" style="margin:.5rem 0 1.25rem">Últimos 7 días, ${plural(hs.length, 'noche apuntada', 'noches apuntadas')}</p>
      <div class="nights">${last.map(d => { const h = sl[d]?.hours; return `<div>${h != null ? `<b>${nf.format(h)}</b><i style="height:${Math.min(100, h / 12 * 100) * .7}%"></i>` : ''}<span>${D.fmtWeekday(d)}</span></div>`; }).join('')}</div></section>
    <section><h2 style="margin-bottom:.8rem">Noches</h2><ul class="rows">${keys.slice(0, 60).map(k => `<li><button class="row" data-action="sleep" data-date="${k}"><span class="grow"><b>${D.cap(D.fmtLong(k))}</b><br><span class="muted">${[sl[k].hours != null && `${nf.format(sl[k].hours)} h`, sl[k].quality && `calidad ${sl[k].quality} de 5`, esc(sl[k].note)].filter(Boolean).join(', ')}</span></span><span class="go">${RIGHT}</span></button></li>`).join('')}</ul></section>${notes}`;
}

/* ---------- Competiciones ---------- */
function viewRaces() {
  const all = S.competitions(), t = D.today();
  const card = c => {
    const n = D.diffDays(t, c.date);
    const facts = [['Categoría', c.category], ['Lugar', c.place], ['Objetivo', c.goal], ['Resultado', c.result], ['Notas', c.notes]].filter(x => x[1]);
    return `<section class="race ${n < 0 ? 'past' : ''}"><div class="race-top"><div><h2>${esc(c.name)}</h2><p class="muted">${D.cap(D.fmtLong(c.date))} de ${c.date.slice(0, 4)}</p></div>
      ${n > 0 ? `<div class="count"><b>${n}</b>${n === 1 ? 'día' : 'días'}</div>` : n === 0 ? '<div class="count"><b>Hoy</b></div>' : ''}</div>
      <dl class="facts">${facts.map(([k, v]) => `<dt>${k}</dt><dd class="pre">${esc(v)}</dd>`).join('')}</dl>
      <button class="btn" data-action="race" data-id="${esc(c.id)}">${n < 0 && !c.result ? 'Apuntar resultado' : 'Editar'}</button></section>`;
  };
  const past = all.filter(c => c.date < t).reverse();
  return `<div class="head"><h1>Competiciones</h1><button class="btn primary" data-action="race">Añadir competición</button></div>
    <div>${all.filter(c => c.date >= t).map(card).join('') || '<p class="muted">No hay competiciones pendientes.</p>'}</div>
    ${past.length ? `<div><h2 style="margin-bottom:1rem">Pasadas</h2>${past.map(card).join('')}</div>` : ''}`;
}

/* ---------- Copia ---------- */
function viewData() {
  const b = S.state.lastBackup;
  return `<section><h1>Copia de seguridad</h1><p style="margin-top:.8rem;max-width:58ch">Tus cambios y registros se guardan solo en este dispositivo. Descarga una copia cada semana para no perderlos si cambias de móvil o borras los datos del navegador.</p>
    <p class="muted" style="margin:.8rem 0 1.25rem">${b ? `Última copia: ${D.fmtFull(b)}` : 'Aún no has hecho ninguna copia.'}</p>
    <div class="actions"><button class="btn primary" data-action="export">Descargar copia</button><button class="btn" data-action="import">Recuperar una copia</button></div>
    <input type="file" id="file" accept=".json,application/json" hidden></section>`;
}

/* ================= Panel ================= */
const sheet = $('#sheet');
const head = t => `<div class="head"><h2 id="sheet-title">${t}</h2><button type="button" class="icon-btn" data-action="close" aria-label="Cerrar">${CLOSE}</button></div>`;
const field = (label, name, val = '', attrs = '') => `<label class="field"><span>${label}</span><input name="${name}" value="${esc(val)}" ${attrs}></label>`;
const area = (label, name, val = '', attrs = '') => `<label class="field"><span>${label}</span><textarea name="${name}" ${attrs}>${esc(val)}</textarea></label>`;
const select = (label, name, opts, val) => `<label class="field"><span>${label}</span><select name="${name}">${Object.entries(opts).map(([k, n]) => `<option value="${k}" ${String(val ?? '') === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label>`;
const saveRow = (del = '') => `<p class="error" role="alert"></p><div class="actions"><button class="btn primary">Guardar</button>${del}</div>`;
function open(html, keepScroll) {
  const y = sheet.scrollTop;
  sheet.innerHTML = html;
  if (!sheet.open) sheet.showModal();
  sheet.scrollTop = keepScroll ? y : 0;
}
const fail = msg => { const e = sheet.querySelector('.error'); if (e) { e.textContent = msg; e.scrollIntoView({ block: 'nearest' }); } };

function sheetDay(date) {
  const bs = S.day(date), p = S.phaseOf(date);
  if (bs.length === 1 && S.isWork(bs[0])) return sheetSession(bs[0].id, date);
  open(`${head(D.cap(D.fmtLong(date)))}
    ${p ? `<p class="muted">Fase ${phaseNo(p)}: ${esc(p.name)}</p>` : ''}
    ${bs.length ? `<ul class="rows">${bs.map(b => `<li>${S.isWork(b) ? `<button class="row" data-action="session" data-id="${esc(b.id)}" data-date="${date}">${tile(b)}<span class="grow"><b>${esc(b.title)}</b><br><span class="muted">${summary(b) || 'Sin apuntar'}</span></span><span class="go">${RIGHT}</span></button>` : `<div class="row">${tile(b)}<span class="grow"><b>${esc(b.title)}</b>${b.note ? `<br><span class="muted">${esc(b.note)}</span>` : ''}</span></div>`}</li>`).join('')}</ul>` : '<p>Sin sesiones este día.</p>'}
    ${dayActions(date)}`);
}
const dayActions = date => `<div class="actions"><button class="btn" data-action="edit-day" data-date="${date}">Editar día</button><button class="btn" data-action="swap" data-date="${date}">Cambiar de día</button>${S.isEdited(date) ? `<button class="btn plain" data-action="restore-day" data-date="${date}">Volver al plan original</button>` : ''}</div>`;

/* Registro de una sesión: cada cambio se guarda al momento. */
function sheetSession(id, date, keep) {
  const b = S.sessions(date).find(x => x.id === id);
  if (!b) return;
  current = { id, date };
  const l = S.log(id);
  const gym = b.type === 'fuerza' || b.type === 'hyrox';
  const last = gym && !l.ex.length ? S.lastSession(b) : null;
  const used = [...S.usedExercises(b), ...suggestions(b)];
  const names = used.filter((n, i) => used.findIndex(x => sameName(x, n)) === i);
  const free = names.filter(n => !l.ex.some(e => sameName(e.name, n)));
  const step = (i, k, label, v) => `<div class="step">${label}<div><button type="button" data-action="step" data-i="${i}" data-k="${k}" data-n="-1" aria-label="Menos">−</button><input type="number" inputmode="decimal" step="any" min="0" data-ex="${i}" data-k="${k}" value="${v ?? ''}" placeholder="0" aria-label="${{ sets: 'Series', reps: 'Cantidad', kg: 'Kilos' }[k]}"><button type="button" data-action="step" data-i="${i}" data-k="${k}" data-n="1" aria-label="Más">+</button></div></div>`;
  open(`<div class="head"><div class="wsess">${tile(b)}<div><h2 id="sheet-title">${esc(b.title)}</h2><p class="muted">${D.cap(D.fmtLong(date))}${b.light ? ', ligero' : ''}</p></div></div><button type="button" class="icon-btn" data-action="close" aria-label="Cerrar">${CLOSE}</button></div>
    ${b.note ? `<p class="pre">${esc(b.note)}</p>` : ''}
    ${gym ? `<section><h3>Ejercicios</h3><div>${l.ex.map((e, i) => {
      const prev = S.lastExercise(e.name, id);
      return `<div class="ex"><div class="head"><div><b>${esc(e.name)}</b>${prev ? `<br><span class="muted small">Última vez: ${amount(prev)}</span>` : ''}</div><button type="button" class="icon-btn" data-action="del-ex" data-i="${i}" aria-label="Quitar ${esc(e.name)}">${TRASH}</button></div>
        <div class="steps">${step(i, 'sets', '<label>Series</label>', e.sets)}${step(i, 'reps', `<select data-ex="${i}" data-k="unit" aria-label="Unidad">${Object.entries(UNITS).map(([k, n]) => `<option value="${k}" ${k === e.unit ? 'selected' : ''}>${n}</option>`).join('')}</select>`, e.reps)}${step(i, 'kg', '<label>Kg</label>', e.kg)}</div></div>`;
    }).join('') || '<p class="muted">Toca un ejercicio para añadirlo.</p>'}</div>
      ${last ? `<p style="margin-top:.8rem"><button class="btn primary" data-action="repeat">Repetir los del ${D.fmtDay(last.date)} (${last.ex.length})</button></p>` : ''}
      <div class="chips" style="margin-top:.8rem">${free.slice(0, 14).map(n => `<button class="chip" data-action="add-ex" data-name="${esc(n)}">+ ${esc(n)}</button>`).join('')}</div>
      <form class="add-ex" data-form="ex" style="margin-top:.8rem"><input name="name" placeholder="Otro ejercicio" aria-label="Otro ejercicio" required maxlength="60" autocomplete="off"><button class="btn">Añadir</button></form></section>` : ''}
    <section><h3>Minutos</h3><div class="chips">${[30, 45, 60, 75, 90].map(n => `<button class="chip" data-action="min" data-n="${n}" aria-pressed="${l.min === n}">${n}</button>`).join('')}<input class="chip" style="width:6.5rem" type="number" inputmode="numeric" min="0" max="600" data-log="min" value="${[30, 45, 60, 75, 90].includes(l.min) ? '' : l.min ?? ''}" placeholder="Otro" aria-label="Minutos"></div></section>
    ${b.type === 'carrera' ? `<label class="field"><span>Distancia (km)</span><input type="number" inputmode="decimal" step="any" min="0" data-log="km" value="${l.km ?? ''}"></label>` : ''}
    <section><h3>Esfuerzo, de 1 a 10</h3><div class="rpe">${Array.from({ length: 10 }, (_, i) => `<button data-action="rpe" data-n="${i + 1}" aria-pressed="${l.rpe === i + 1}">${i + 1}</button>`).join('')}</div></section>
    <label class="field"><span>Notas</span><textarea data-log="note" placeholder="Tiempos, sensaciones…">${esc(l.note)}</textarea></label>
    <button class="btn ${l.done ? '' : 'primary'} done-btn" data-action="done">${l.done ? 'Hecha. Tocar para desmarcar' : 'Marcar como hecha'}</button>
    ${dayActions(date)}`, keep);
}
// Guarda un cambio en la sesión abierta. Al apuntar el primer dato queda marcada como hecha.
async function logChange(change, repaint = true) {
  const { id, date } = current, l = S.log(id);
  const blank = !l.ex.length && l.min == null && l.km == null;
  const next = { ...l, ...change };
  if (blank && !('done' in change) && (next.ex.length || next.min != null || next.km != null)) next.done = date <= D.today();
  S.state.logs[id] = next;
  if (repaint) sheetSession(id, date, true);
  try { await S.save(); } catch (e) { console.error(e); toast('No se ha podido guardar en este dispositivo'); }
}
const addEx = name => {
  const { id } = current, prev = S.lastExercise(name, id);
  const { date, ...e } = prev ?? preset(name);
  return logChange({ ex: [...S.log(id).ex, e] });
};

function sheetAdd(date) {
  const quick = [['fuerza', 'Pecho'], ['fuerza', 'Espalda + bíceps'], ['fuerza', 'Tríceps + hombro'], ['hyrox', 'HYROX'], ['carrera', 'Carrera'], ['futbol', 'Fútbol'], ['movilidad', 'Movilidad']];
  open(`${head(`Añadir al ${D.fmtLong(date)}`)}<div class="chips">${quick.map(([type, title]) => `<button class="chip" data-action="quick" data-date="${date}" data-type="${type}" data-title="${title}">${tile({ type }, 'xs')}<span style="color:var(--ink)">${title}</span></button>`).join('')}</div><button class="btn" data-action="edit-day" data-date="${date}" data-new="1">Otra sesión</button>`);
}
function sheetEditDay(keep) {
  open(`<form data-form="day">${head(`Editar ${D.fmtDay(draft.date)}`)}
    ${draft.blocks.map((b, i) => `<fieldset class="edit-block" data-type="${b.type}">
      ${field('Sesión', `title${i}`, b.title, 'required maxlength="120"')}
      ${select('Tipo', `type${i}`, Object.fromEntries(Object.entries(S.TYPES).filter(([k]) => k !== 'competicion')), b.type)}
      <label class="check"><input type="checkbox" name="light${i}" ${b.light ? 'checked' : ''}>Ligero</label>
      ${area('Detalle', `note${i}`, b.note, 'placeholder="Ejercicios, series, ritmos…"')}
      <div><button type="button" class="btn danger" data-action="del-block" data-i="${i}">Quitar sesión</button></div></fieldset>`).join('') || '<p class="muted">Sin sesiones. Añade una o guarda el día vacío.</p>'}
    <button type="button" class="btn" data-action="add-block">Añadir sesión</button>${saveRow()}</form>`, keep);
}
const formData = f => Object.fromEntries(new FormData(f));
function readBlocks() {
  const f = formData(sheet.querySelector('form'));
  draft.blocks = draft.blocks.map((b, i) => ({ ...b, title: f[`title${i}`].trim(), type: f[`type${i}`], light: `light${i}` in f, note: f[`note${i}`].trim() }));
}
function sheetSwap(date) {
  open(`<form data-form="swap" data-date="${date}">${head('Cambiar de día')}<p>Las sesiones del ${D.fmtLong(date)} se intercambian con las del día que elijas.</p>${field('Nuevo día', 'to', '', 'type="date" required')}${saveRow()}</form>`);
}
function sheetPhase(i) {
  const p = S.phases()[i] ?? { name: '', start: '', end: '', goal: '' };
  open(`<form data-form="phase" data-i="${i}">${head(i < 0 ? 'Añadir fase' : 'Editar fase')}${field('Nombre', 'name', p.name, 'required')}<div class="pair">${field('Empieza', 'start', p.start, 'type="date" required')}${field('Termina', 'end', p.end, 'type="date" required')}</div>${area('Objetivo y distribución', 'goal', p.goal)}${saveRow(i < 0 ? '' : `<button type="button" class="btn danger" data-action="del-phase" data-i="${i}">Eliminar fase</button>`)}</form>`);
}
function sheetMeal(date, meal) {
  const m = D.monday(date), v = S.mealsOf(date)[meal] ?? '';
  open(`<form data-form="meal" data-date="${date}" data-meal="${meal}">${head(`${S.MEALS[meal]} del ${D.fmtDay(date)}`)}${area('Qué vas a comer', 'text', v, 'rows="4" placeholder="Platos y cantidades"')}
    <section><h3>Poner lo mismo también en</h3><div class="chips">${DOW.map((n, i) => { const d = D.addDays(m, i); return d === date ? '' : `<button type="button" class="chip" data-action="also" data-date="${d}" aria-pressed="false" aria-label="${D.fmtLong(d)}">${n} ${D.parse(d).getDate()}</button>`; }).join('')}</div></section>${saveRow()}</form>`);
  sheet.querySelector('textarea').focus();
}
function sheetSleep(date) {
  const n = S.state.sleep[date] ?? {};
  open(`<form data-form="sleep">${head('Apuntar la noche')}${field('Día en que te levantas', 'date', date, `type="date" required max="${D.today()}"`)}<div class="pair">${field('Horas dormidas', 'hours', n.hours, 'type="number" inputmode="decimal" min="0" max="24" step="any" required')}${select('Calidad', 'quality', { '': 'Sin apuntar', 1: '1, muy mala', 2: '2, mala', 3: '3, normal', 4: '4, buena', 5: '5, muy buena' }, n.quality)}</div>${area('Notas', 'note', n.note)}${saveRow(S.state.sleep[date] ? `<button type="button" class="btn danger" data-action="del-sleep" data-date="${date}">Eliminar noche</button>` : '')}</form>`);
}
function sheetRace(id) {
  const c = S.competitions().find(x => x.id === id) ?? {};
  open(`<form data-form="race" data-id="${esc(c.id ?? '')}">${head(c.id ? 'Editar competición' : 'Añadir competición')}${field('Nombre', 'name', c.name, 'required')}${field('Fecha', 'date', c.date, 'type="date" required')}<div class="pair">${field('Categoría', 'category', c.category)}${field('Lugar', 'place', c.place)}</div>${field('Objetivo', 'goal', c.goal)}${field('Resultado', 'result', c.result)}${area('Notas', 'notes', c.notes)}${saveRow(c.id ? `<button type="button" class="btn danger" data-action="del-race" data-id="${esc(c.id)}">Eliminar</button>` : '')}</form>`);
}

/* ================= Acciones ================= */
let toastTimer;
const toastEl = $('#toast'); // referencia fija: al repintar el panel puede salir del documento
function toast(msg, action) {
  const el = toastEl;
  // Los paneles se pintan por encima de todo: el aviso va dentro del que esté abierto.
  (sheet.open ? sheet : document.body).append(el);
  el.textContent = msg; el.classList.add('on');
  if (action) { const b = document.createElement('button'); b.textContent = action[0]; b.onclick = () => { el.classList.remove('on'); action[1](); }; el.append(b); }
  clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('on'), action ? 6000 : 2600);
}
async function commit(msg, { close = true, action } = {}) {
  try { await S.save(); } catch (e) { console.error(e); fail('No se ha podido guardar en este dispositivo. Libera espacio e inténtalo de nuevo.'); toast('No se ha podido guardar'); return; }
  if (close && sheet.open) sheet.close();
  render();
  if (msg) toast(msg, action);
}
// Cambios rápidos en la semana, con opción de deshacer.
function change(msg, fn) {
  const before = structuredClone(S.state.days);
  fn();
  return commit(msg, { action: ['Deshacer', () => { S.state.days = before; commit('Deshecho'); }] });
}
// Los botones de borrar piden un segundo toque.
function sure(btn) {
  if (btn.dataset.sure) return true;
  btn.dataset.sure = 1; const t = btn.textContent; btn.textContent = 'Toca otra vez para eliminar';
  setTimeout(() => { delete btn.dataset.sure; btn.textContent = t; }, 3000);
  return false;
}

const actions = {
  menu: () => $('#drawer').showModal(),
  close: () => sheet.close(),
  day: b => sheetDay(b.dataset.date),
  mode: b => { calMode = b.dataset.mode; render(); },
  'go-today': () => { cursor = D.today(); render(); },
  page: b => {
    const n = +b.dataset.n;
    if (route() === 'comidas' || calMode === 'semana') cursor = D.addDays(cursor, 7 * n);
    else { const d = D.parse(cursor.slice(0, 7) + '-01'); d.setMonth(d.getMonth() + n); cursor = D.iso(d); }
    render();
  },
  'dash-month': b => { const d = D.parse(dashMonth); d.setMonth(d.getMonth() + +b.dataset.n); dashMonth = D.iso(d); render(); },
  scope: b => { scope = b.dataset.scope; render(); },
  'open-phases': b => {
    calMode = 'fases'; location.hash = 'entrenamientos';
    setTimeout(() => document.getElementById(`fase-${b.dataset.i}`)?.scrollIntoView({ block: 'center' }), 60);
  },
  async toggle(b) {
    const id = b.dataset.id, l = S.log(id), done = !l.done;
    S.state.logs[id] = { ...l, done };
    const date = b.closest('.hero') ? D.today() : b.closest('.wsess')?.querySelector('[data-date]')?.dataset.date;
    await commit(done ? 'Sesión hecha' : 'Sesión pendiente', { action: done && date && !l.ex.length && l.min == null ? ['Apuntar detalles', () => sheetSession(id, date)] : null });
  },
  session: b => sheetSession(b.dataset.id, b.dataset.date),
  'add-ex': b => addEx(b.dataset.name),
  'del-ex': b => logChange({ ex: S.log(current.id).ex.filter((_, i) => i !== +b.dataset.i) }),
  repeat: () => logChange({ ex: structuredClone(S.lastSession(S.sessions(current.date).find(x => x.id === current.id)).ex) }),
  step: b => {
    const i = +b.dataset.i, k = b.dataset.k, ex = structuredClone(S.log(current.id).ex), e = ex[i];
    const by = k === 'reps' ? STEP[e.unit] : STEP[k];
    e[k] = Math.max(k === 'sets' ? 1 : 0, (e[k] ?? 0) + by * +b.dataset.n);
    if (k === 'kg' && !e.kg) e.kg = null;
    b.parentElement.querySelector('input').value = e[k] ?? '';
    logChange({ ex }, false);
  },
  min: b => logChange({ min: S.log(current.id).min === +b.dataset.n ? null : +b.dataset.n }),
  rpe: b => logChange({ rpe: S.log(current.id).rpe === +b.dataset.n ? null : +b.dataset.n }),
  async done() { const done = !S.log(current.id).done; await logChange({ done }, false); if (done) { sheet.close(); toast('Sesión hecha'); } else sheetSession(current.id, current.date, true); },
  editing: () => { editing = !editing; render(); },
  move: b => { const { id, date, n } = b.dataset, to = D.addDays(date, +n); return change(`Pasada al ${D.fmtLong(to)}`, () => S.moveSession(id, date, to)); },
  light: b => change('Sesión cambiada', () => S.setDay(b.dataset.date, S.sessions(b.dataset.date).map(x => (x.id === b.dataset.id ? { ...x, light: !x.light } : x)))),
  remove: b => change('Sesión quitada', () => S.removeSession(b.dataset.date, b.dataset.id)),
  add: b => sheetAdd(b.dataset.date),
  quick: b => change(`${b.dataset.title} añadido`, () => S.addSession(b.dataset.date, { type: b.dataset.type, title: b.dataset.title })),
  meal: b => sheetMeal(b.dataset.date, b.dataset.meal),
  also: b => b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true'),
  'copy-week': () => { const n = S.copyMeals(D.addDays(cursor, -7), cursor); return n ? commit(`${plural(n, 'comida copiada', 'comidas copiadas')}`) : toast('No hay nada que copiar de la semana anterior'); },
  'edit-day': b => {
    draft = { date: b.dataset.date, blocks: structuredClone(S.sessions(b.dataset.date)) };
    if (b.dataset.new) draft.blocks = [...draft.blocks.filter(x => x.type !== 'descanso'), { id: S.uid(), type: 'fuerza', title: '', light: false, note: '' }];
    sheetEditDay();
  },
  'add-block': () => { readBlocks(); draft.blocks.push({ id: S.uid(), type: 'fuerza', title: '', light: false, note: '' }); sheetEditDay(true); sheet.querySelector(`[name=title${draft.blocks.length - 1}]`).focus(); },
  'del-block': b => { readBlocks(); draft.blocks.splice(+b.dataset.i, 1); sheetEditDay(true); },
  swap: b => sheetSwap(b.dataset.date),
  'restore-day': async b => { const ds = S.restoreDay(b.dataset.date); await commit(ds.length > 1 ? `Restaurados: ${ds.map(D.fmtShort).join(', ')}` : 'Día restaurado'); },
  phase: b => sheetPhase(+b.dataset.i),
  'del-phase': b => { if (!sure(b)) return; S.state.phases = S.phases().filter((_, i) => i !== +b.dataset.i); return commit('Fase eliminada'); },
  sleep: b => sheetSleep(b.dataset.date),
  'del-sleep': b => { if (!sure(b)) return; delete S.state.sleep[b.dataset.date]; return commit('Noche eliminada'); },
  'rest-notes': () => open(`<form data-form="rest">${head('Pautas de descanso')}${area('Pautas', 'text', S.state.restNotes, 'rows="8"')}${saveRow()}</form>`),
  race: b => sheetRace(b.dataset.id),
  'del-race': b => { if (!sure(b)) return; S.state.competitions = S.competitions().filter(c => c.id !== b.dataset.id); return commit('Competición eliminada'); },
  async export() {
    const url = URL.createObjectURL(new Blob([S.backup()], { type: 'application/json' }));
    Object.assign(document.createElement('a'), { href: url, download: `preparacion-${D.today()}.json` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    S.state.lastBackup = D.today();
    await commit('Copia descargada');
  },
  import: () => $('#file').click()
};

const submits = {
  ex(f) { return addEx(f.name); },
  meal(f, form) {
    const also = [...sheet.querySelectorAll('[data-action=also][aria-pressed=true]')].map(b => b.dataset.date);
    for (const d of [form.dataset.date, ...also]) S.state.meals[d] = { ...S.mealsOf(d), [form.dataset.meal]: f.text.trim() };
    return commit(also.length ? `Guardado en ${also.length + 1} días` : 'Comida guardada');
  },
  day() { readBlocks(); if (draft.blocks.some(b => !b.title)) return fail('Pon nombre a todas las sesiones.'); S.setDay(draft.date, draft.blocks); return commit('Día guardado'); },
  swap(f, form) {
    const a = form.dataset.date;
    if (f.to === a) return fail('Elige un día distinto.');
    S.swapDays(a, f.to); return commit(`Cambiado al ${D.fmtDay(f.to)}`);
  },
  phase(f, form) {
    if (f.end < f.start) return fail('La fase termina antes de empezar. Revisa las fechas.');
    const ps = [...S.phases()], i = +form.dataset.i;
    if (ps.some((p, j) => j !== i && f.start <= p.end && p.start <= f.end)) return fail('Las fechas se solapan con otra fase.');
    if (i < 0) ps.push(f); else ps[i] = f;
    S.state.phases = ps.sort((a, b) => a.start.localeCompare(b.start)); return commit('Fase guardada');
  },
  sleep(f) { S.state.sleep[f.date] = { hours: +f.hours, quality: f.quality ? +f.quality : null, note: f.note.trim() }; return commit('Noche guardada'); },
  rest(f) { S.state.restNotes = f.text.trim(); return commit('Pautas guardadas'); },
  race(f, form) {
    const id = form.dataset.id || S.uid();
    S.state.competitions = [...S.competitions().filter(c => c.id !== id), { ...f, id }];
    return commit('Competición guardada');
  }
};

document.addEventListener('click', e => {
  const b = e.target.closest('[data-action]');
  if (b) return actions[b.dataset.action]?.(b);
  if (e.target.closest('.drawer a')) return $('#drawer').close();
  if (e.target === $('#drawer')) $('#drawer').close();
  if (e.target === sheet && current && sheet.querySelector('[data-action=done]') && e.clientY < sheet.getBoundingClientRect().top) sheet.close();
});
document.addEventListener('submit', e => {
  const form = e.target.closest('[data-form]');
  if (!form) return;
  e.preventDefault();
  submits[form.dataset.form](formData(form), form);
});
// Campos del registro de sesión: se guardan mientras escribes.
sheet.addEventListener('input', e => {
  const { log, ex: i, k } = e.target.dataset;
  const v = e.target.value, n = v === '' || !(+v >= 0) ? null : +v;
  if (log) {
    logChange({ [log]: log === 'note' ? v : n }, false);
    if (log === 'min') sheet.querySelectorAll('[data-action=min]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.n === n));
  } else if (i != null) {
    const ex = structuredClone(S.log(current.id).ex);
    ex[i][k] = k === 'unit' ? v : k === 'kg' ? n : n ?? 0;
    logChange({ ex }, false);
  }
});
sheet.addEventListener('close', () => { if (sheet.contains(toastEl)) document.body.append(toastEl); render(); });
document.addEventListener('change', async e => {
  if (e.target.id !== 'file' || !e.target.files[0]) return;
  const text = await e.target.files[0].text();
  e.target.value = '';
  if (!confirm('La copia sustituirá los datos actuales de este dispositivo. ¿Continuar?')) return;
  try { await S.restoreBackup(text); render(); toast('Copia recuperada'); } catch (err) { toast(err.message); }
});
window.addEventListener('hashchange', () => { if (sheet.open) sheet.close(); render(); scrollTo(0, 0); $('#view').focus({ preventScroll: true }); });
// Al volver a la app otro día, "Hoy" se actualiza.
let shown = D.today();
document.addEventListener('visibilitychange', () => { if (!document.hidden && shown !== D.today()) { shown = cursor = D.today(); dashMonth = null; if (!sheet.open) render(); } });

try {
  await S.load();
  render();
  navigator.storage?.persist?.();
} catch (e) {
  console.error(e);
  $('#view').innerHTML = '<div class="empty"><h2>No se ha podido abrir la app</h2><p>Comprueba la conexión y recarga la página. Si la estás probando en el ordenador, ábrela desde un servidor local, como explica el README.</p></div>';
}
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(console.error);
