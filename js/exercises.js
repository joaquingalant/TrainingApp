// Ejercicios sugeridos según la sesión. Añade o cambia los que quieras.
const norm = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export const GROUPS = {
  pecho: 'Pecho', espalda: 'Espalda', biceps: 'Bíceps', triceps: 'Tríceps', hombro: 'Hombro',
  torso: 'Torso', pierna: 'Pierna', core: 'Core'
};
export const UNITS = { reps: 'Reps', m: 'Metros', s: 'Segundos' };
export const STEP = { sets: 1, reps: 1, m: 50, s: 5, kg: 2.5 };

const GYM = {
  pecho: ['Press banca', 'Press inclinado con mancuernas', 'Aperturas', 'Flexiones'],
  espalda: ['Dominadas', 'Remo con barra', 'Jalón al pecho', 'Remo en polea', 'Peso muerto'],
  biceps: ['Curl con barra', 'Curl martillo', 'Curl inclinado'],
  triceps: ['Extensión en polea', 'Press francés', 'Fondos'],
  hombro: ['Press militar', 'Elevaciones laterales', 'Pájaros', 'Face pull'],
  pierna: ['Sentadilla', 'Prensa', 'Zancadas', 'Peso muerto rumano'],
  core: ['Plancha', 'Rueda abdominal', 'Elevación de piernas']
};
// Las ocho estaciones, con la distancia o repeticiones de carrera.
export const STATIONS = [
  { name: 'SkiErg', reps: 1000, unit: 'm' }, { name: 'Empuje de trineo', reps: 50, unit: 'm' },
  { name: 'Arrastre de trineo', reps: 50, unit: 'm' }, { name: 'Burpees con salto', reps: 80, unit: 'm' },
  { name: 'Remo ergómetro', reps: 1000, unit: 'm' }, { name: 'Farmer carry', reps: 200, unit: 'm' },
  { name: 'Zancadas con saco', reps: 100, unit: 'm' }, { name: 'Wall balls', reps: 100, unit: 'reps' }
];

export const groupsOf = title => Object.keys(GROUPS).filter(g => norm(title).includes(g));
export const sameName = (a, b) => norm(a).trim() === norm(b).trim();
export function preset(name) {
  const s = [...STATIONS, { name: 'Carrera', reps: 1000, unit: 'm' }].find(x => sameName(x.name, name));
  return s ? { name: s.name, sets: 1, reps: s.reps, unit: s.unit, kg: null } : { name: name.trim(), sets: 3, reps: 10, unit: 'reps', kg: null };
}
export function suggestions(block) {
  if (block.type === 'hyrox') return ['Carrera', ...STATIONS.map(s => s.name)];
  let gs = groupsOf(block.title);
  if (gs.includes('torso') || !gs.length) gs = ['pecho', 'espalda', 'hombro'];
  return gs.flatMap(g => GYM[g] ?? []);
}
