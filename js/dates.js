// Las fechas se manejan como texto 'AAAA-MM-DD' en hora local.
export const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
export const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const today = () => iso(new Date());
export const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
export const diffDays = (a, b) => Math.round((parse(b) - parse(a)) / 864e5);
export const monday = s => addDays(s, -((parse(s).getDay() + 6) % 7));
export const isDate = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && iso(parse(s)) === s;

const f = o => { const x = new Intl.DateTimeFormat('es-ES', o); return s => x.format(parse(s)); };
export const fmtLong = f({ weekday: 'long', day: 'numeric', month: 'long' });
export const fmtDay = f({ day: 'numeric', month: 'long' });
export const fmtFull = f({ day: 'numeric', month: 'long', year: 'numeric' });
export const fmtShort = f({ day: 'numeric', month: 'short' });
export const fmtMonth = f({ month: 'long', year: 'numeric' });
export const fmtWeekday = f({ weekday: 'short' });
export const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

export function range(a, b) {
  return a.slice(0, 7) === b.slice(0, 7) ? `${parse(a).getDate()}–${fmtDay(b)}` : `${fmtDay(a)} – ${fmtDay(b)}`;
}
