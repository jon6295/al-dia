import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../core.js';
const L = C.emptyState().lists, T = '2026-12-27'; // domingo
const p = (s, now) => C.parseQuick(s, L, T, now);
const cases = [
  ['Comprar pan mañana a las 18 #compra', { title: 'Comprar pan', date: '2026-12-28', time: '18:00', list: 'compra' }],
  ['preparar clase de pasado mañana !!', { title: 'Preparar clase', date: '2026-12-29', prio: 2 }],
  ['Correr por la mañana', { title: 'Correr por la mañana', date: null }],
  ['Correr mañana por la mañana', { title: 'Correr por la mañana', date: '2026-12-28' }],
  ['Reunión el lunes a las 9:30', { title: 'Reunión', date: '2026-12-28', time: '09:30' }],
  ['Reunión del domingo', { title: 'Reunión', date: '2027-01-03' }],
  ['Dentista el 15 de enero a las 5 y media', { title: 'Dentista', date: '2027-01-15', time: '17:30' }],
  ['Pagar 3/1', { title: 'Pagar', date: '2027-01-03' }],
  ['Comprar 1/2 kilo de harina', { title: 'Comprar 1/2 kilo de harina', date: null }],
  ['Pagar alquiler cada mes el 31', { title: 'Pagar alquiler', date: '2026-12-31' }],
  ['Pagar el 30/2', { title: 'Pagar el 30/2', date: null }],
  ['Gimnasio cada lunes y miércoles a las 8 de la tarde', { title: 'Gimnasio', date: '2026-12-28', time: '20:00' }],
  ['Medicación todos los días a las 9', { title: 'Medicación', date: '2026-12-27', time: '09:00' }],
  ['Llamar en 2 semanas', { title: 'Llamar', date: '2027-01-10' }],
  ['Limpiar este finde', { title: 'Limpiar', date: '2027-01-02' }],
  ['Leer #desconocida', { title: 'Leer #desconocida', list: null }],
  ['¡Felicitar a Ana!', { title: '¡Felicitar a Ana!', prio: 0, found: false }],
  ['Estudiar 2h', { title: 'Estudiar 2h', time: null }],
  ['Entregar antes del viernes', { title: 'Entregar', date: '2027-01-01' }],
  ['🎂 tarta mañana', { title: '🎂 tarta', date: '2026-12-28' }],
  ['mañana', { title: 'Mañana', date: '2026-12-28' }],
];
for (const [s, want] of cases) test(s, () => {
  const g = p(s); for (const k in want) assert.deepEqual(g[k], want[k], `${k}: ${JSON.stringify(g)}`);
});
test('hora ya pasada va a mañana', () => assert.equal(p('Llamar a las 9', '12:00').date, '2026-12-28'));
test('días de repetición', () => assert.deepEqual(p('Gimnasio cada lunes y miércoles').repeat.days, [1, 3]));
test('mensual el 31 no se desplaza', () => {
  const r = { type: 'month', n: 1, day: 31 };
  assert.equal(C.nextOccurrence('2027-01-31', r, '2027-01-31'), '2027-02-28');
  assert.equal(C.nextOccurrence('2027-02-28', r, '2027-02-28'), '2027-03-31');
});
test('diaria atrasada salta a mañana', () => assert.equal(C.nextOccurrence('2026-12-20', { type: 'day', n: 1 }, T), '2026-12-28'));
test('completar y reabrir una repetida la deja como estaba', () => {
  const S = C.sanitize({ lists: L, tasks: [{ id: 'a', title: 'x', date: T, repeat: { type: 'day' }, subs: [{ id: 's', t: 'y', d: true }] }] });
  C.completeTask(S, S.tasks[0], T);
  assert.equal(S.tasks.length, 2); assert.equal(S.tasks[0].date, '2026-12-28'); assert.equal(S.tasks[0].subs[0].d, false);
  C.reopenTask(S, S.tasks[1]);
  assert.equal(S.tasks.length, 1); assert.equal(S.tasks[0].date, T); assert.equal(S.tasks[0].subs[0].d, true);
});
test('datos dañados', () => {
  assert.throws(() => C.sanitize({}));
  const S = C.sanitize({ lists: [{ id: '"><x', name: 3, color: 'constructor' }], tasks: [null, { title: 5, date: '2026-02-31', list: 'zz', repeat: { type: 'days', days: [9] } }] });
  assert.match(S.lists[0].id, /^\w+$/); assert.equal(S.lists[0].color, 'gris'); assert.equal(S.tasks[0].date, null); assert.equal(S.tasks[0].list, S.lists[0].id);
});
test('ics', () => {
  const s = C.buildICS({ id: 'a', title: 'Reunión, sala; 2', date: T, time: '18:00', notes: '', repeat: { type: 'days', days: [1, 3] } });
  assert.match(s, /DTSTART:20261227T180000/); assert.match(s, /BYDAY=MO,WE/); assert.match(s, /Reunión\\, sala\\; 2/);
});
