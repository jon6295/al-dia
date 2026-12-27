// Lógica sin interfaz: fechas, repeticiones, lectura de frases, calendario y validación.
export const pad = n => String(n).padStart(2, '0');
export const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const toDate = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
export const addDays = (s, n) => { const d = toDate(s); d.setDate(d.getDate() + n); return iso(d); };
export const dow = s => toDate(s).getDay();
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const lastDay = (y, m) => new Date(y, m + 1, 0).getDate();
const nextDow = (s, day) => addDays(s, ((day - dow(s) + 7) % 7) || 7);
export const nextMonday = s => nextDow(s, 1);
export const weekend = s => dow(s) === 6 ? s : nextDow(s, 6);

// Minúsculas y sin acentos, conservando la longitud para poder recortar el texto original.
export const norm = s => Array.from({ length: s.length }, (_, i) =>
  (s[i].normalize('NFD')[0] || s[i]).toLowerCase()[0] || s[i]).join('');

/* ---------- Repeticiones ---------- */
function addMonths(s, n, anchor) {
  const d = toDate(s), first = new Date(d.getFullYear(), d.getMonth() + n, 1, 12);
  first.setDate(Math.min(anchor || d.getDate(), lastDay(first.getFullYear(), first.getMonth())));
  return iso(first);
}
export function step(date, r) {
  const n = r.n || 1;
  if (r.type === 'day') return addDays(date, n);
  if (r.type === 'week') return addDays(date, 7 * n);
  if (r.type === 'month') return addMonths(date, n, r.day);
  if (r.type === 'year') return addMonths(date, 12 * n, r.day);
  let d = date;
  do d = addDays(d, 1); while (!r.days.includes(dow(d)));
  return d;
}
export function nextOccurrence(date, r, today) {
  const limit = date > today ? date : today;
  let d = date;
  do d = step(d, r); while (d <= limit);
  return d;
}
export const firstDate = (r, today) =>
  r.type === 'days' && !r.days.includes(dow(today)) ? step(today, r) : today;

const DAY_NAMES = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const DAY_SHORT = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
export function describeRepeat(r) {
  if (!r) return 'No se repite';
  const n = r.n || 1;
  if (r.type === 'day') return n === 1 ? 'Cada día' : `Cada ${n} días`;
  if (r.type === 'week') return n === 1 ? 'Cada semana' : `Cada ${n} semanas`;
  if (r.type === 'month') return n === 1 ? 'Cada mes' : `Cada ${n} meses`;
  if (r.type === 'year') return n === 1 ? 'Cada año' : `Cada ${n} años`;
  const days = [...r.days].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
  if (days.join() === '1,2,3,4,5') return 'Lunes a viernes';
  if (days.length === 1) return `Cada ${DAY_NAMES[days[0]]}`;
  return days.map(d => DAY_SHORT[d]).join(', ');
}

/* ---------- Lectura de frases: "Comprar pan mañana a las 18 #compra !!" ---------- */
const D = '(?:lunes|martes|miercoles|jueves|viernes|sabados?|domingos?)';
const DOW = { lu: 1, ma: 2, mi: 3, ju: 4, vi: 5, sa: 6, do: 0 };
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const NUM = { un: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6 };
const P = '(?:\\b(?:para|de|del|el|este|proximo|hasta|antes de|antes del)\\s+)*';

export function parseQuick(text, lists, today, now = '00:00') {
  let t = text, n = norm(text);
  const out = { date: null, time: null, prio: 0, list: null, repeat: null, found: false };
  const cut = (re, fn) => {
    const m = re.exec(n);
    if (!m || fn(m) === false) return false;
    const end = m.index + m[0].length;
    n = n.slice(0, m.index) + ' ' + n.slice(end);
    t = t.slice(0, m.index) + ' ' + t.slice(end);
    return out.found = true;
  };
  const rep = r => { out.repeat = r; };

  // Repetición
  cut(/\b(?:de lunes a viernes|entre semana|cada dia laborable)\b/, () => rep({ type: 'days', days: [1, 2, 3, 4, 5] })) ||
  cut(/\b(?:todos los dias|cada dia|a diario)\b/, () => rep({ type: 'day', n: 1 })) ||
  cut(new RegExp(`\\b(?:cada|todos los|los)\\s+(${D}(?:(?:\\s*,\\s*|\\s+y\\s+)${D})*)\\b`), m =>
    rep({ type: 'days', days: [...new Set(m[1].match(new RegExp(D, 'g')).map(x => DOW[x.slice(0, 2)]))] })) ||
  cut(/\bcada\s+(?:(\d{1,2})\s+)?(dia|semana|mes|ano)(?:e?s)?\b/, m => {
    if (m[1] === '0') return false;
    rep({ type: { dia: 'day', semana: 'week', mes: 'month', ano: 'year' }[m[2]], n: +(m[1] || 1) });
  });

  // Hora
  const setTime = (h, min, part) => {
    if (h > 23 || min > 59) return false;
    if (/tarde|noche|pm/.test(part || '')) { if (h < 12) h += 12; else if (h === 12 && part === 'noche') h = 0; }
    else if (!part && h >= 1 && h <= 6) h += 12;
    out.time = `${pad(h)}:${pad(min)}`;
  };
  cut(/\ba las?\s+(\d{1,2})(?:[:.](\d{2})|\s+(y media|y cuarto|menos cuarto))?(?:\s*h\b)?(?:\s+(?:de|por)\s+la\s+(manana|tarde|noche)|\s*(am|pm))?(?![\w:])/, m => {
    let h = +m[1], min = +(m[2] || 0);
    if (m[3] === 'y media') min = 30;
    if (m[3] === 'y cuarto') min = 15;
    if (m[3] === 'menos cuarto') { min = 45; h = h === 1 ? 12 : h - 1; }
    return setTime(h, min, m[4] || m[5]);
  }) || cut(/\b(\d{1,2}):(\d{2})(?:\s*h\b)?(?![\w:])/, m => setTime(+m[1], +m[2], m[1][0] === '0' ? 'am' : ''));

  // Fecha ("por la mañana" no significa el día siguiente)
  n = n.replace(/\bla manana\b/g, 'la ......');
  const setDate = d => { out.date = d; };
  const dayMonth = (d, m, y) => {
    let year = y ? (+y < 100 ? 2000 + +y : +y) : +today.slice(0, 4);
    if (m < 0 || m > 11 || d < 1 || d > lastDay(year, m)) return false;
    let s = iso(new Date(year, m, d, 12));
    if (!y && s < today) s = iso(new Date(year + 1, m, d, 12));
    setDate(s);
  };
  cut(new RegExp(`${P}\\bpasado manana\\b`), () => setDate(addDays(today, 2))) ||
  cut(new RegExp(`${P}\\bmanana\\b`), () => setDate(addDays(today, 1))) ||
  cut(new RegExp(`${P}\\b(?:hoy|esta tarde|esta noche)\\b`), () => setDate(today)) ||
  cut(/\b(?:para\s+)?(?:la\s+)?(?:semana que viene|proxima semana)\b/, () => setDate(nextMonday(today))) ||
  cut(/\b(?:para\s+)?(?:el\s+)?(?:mes que viene|proximo mes)\b/, () => {
    const d = toDate(today); setDate(iso(new Date(d.getFullYear(), d.getMonth() + 1, 1, 12)));
  }) ||
  cut(new RegExp(`${P}\\b(?:finde|fin de semana)\\b`), () => setDate(weekend(today))) ||
  cut(/\b(?:en|dentro de)\s+(\d{1,3}|un|una|dos|tres|cuatro|cinco|seis)\s+(dia|semana|mes)(?:e?s)?\b/, m => {
    const k = NUM[m[1]] || +m[1];
    setDate(m[2] === 'mes' ? addMonths(today, k) : addDays(today, m[2] === 'semana' ? 7 * k : k));
  }) ||
  cut(new RegExp(`${P}\\b(\\d{1,2})\\s+de\\s+(${MONTHS.join('|')})(?:\\s+(?:de|del)\\s+(\\d{4}))?\\b`), m => dayMonth(+m[1], MONTHS.indexOf(m[2]), m[3])) ||
  cut(new RegExp(`${P}\\b(\\d{1,2})/(\\d{1,2})(?:/(\\d{4}|\\d{2}))?(?![\\d/])`), m =>
    /^(1\/2|1\/4|3\/4)$/.test(m[0]) ? false : dayMonth(+m[1], +m[2] - 1, m[3])) ||
  cut(/\b(?:para\s+|antes d)?el\s+(?:dia\s+)?(\d{1,2})(?!\s*[:/%\d])\b/, m => {
    const d = toDate(today);
    for (let i = 0; i < 3; i++) {
      const y = d.getFullYear(), mo = d.getMonth() + i, c = new Date(y, mo, +m[1], 12);
      if (+m[1] >= 1 && c.getDate() === +m[1] && iso(c) >= today) return setDate(iso(c));
    }
    return false;
  }) ||
  cut(new RegExp(`${P}\\b(${D})(?:\\s+que viene)?\\b`), m => setDate(nextDow(today, DOW[m[1].slice(0, 2)])));

  // Prioridad y lista
  cut(/(?:^|\s)(?:!!+|!alta|urgente)(?=\s|$)/, () => { out.prio = 2; }) ||
  cut(/(?:^|\s)(?:!|!media)(?=\s|$)/, () => { out.prio = 1; });
  cut(/(?:^|\s)#([\w-]+)/, m => {
    const l = lists.find(x => norm(x.name).replace(/\s/g, '').startsWith(m[1]));
    if (!l) return false;
    out.list = l.id;
  });

  if (out.repeat && !out.date) out.date = firstDate(out.repeat, today);
  if (out.time && !out.date) out.date = out.time >= now ? today : addDays(today, 1);
  if (out.repeat && /month|year/.test(out.repeat.type)) out.repeat.day = +out.date.slice(8);
  const title = t.replace(/\s+/g, ' ').replace(/^[\s,;-]+|[\s,;-]+$/g, '') || text.trim();
  out.title = title.charAt(0).toUpperCase() + title.slice(1);
  return out;
}

/* ---------- Evento para el calendario del iPhone ---------- */
export function buildICS(t, stamp = new Date()) {
  const esc = s => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
  const c = s => s.replace(/-/g, '');
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Al dia//ES', 'BEGIN:VEVENT', `UID:${t.id}@aldia`,
    `DTSTAMP:${stamp.toISOString().replace(/[-:]|\.\d+/g, '')}`, `SUMMARY:${esc(t.title)}`];
  if (t.time) L.push(`DTSTART:${c(t.date)}T${t.time.replace(':', '')}00`, 'DURATION:PT30M');
  else L.push(`DTSTART;VALUE=DATE:${c(t.date)}`, `DTEND;VALUE=DATE:${c(addDays(t.date, 1))}`);
  const r = t.repeat, by = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
  if (r) L.push('RRULE:' + (r.type === 'days' ? `FREQ=WEEKLY;BYDAY=${r.days.map(d => by[d]).join()}`
    : `FREQ=${{ day: 'DAILY', week: 'WEEKLY', month: 'MONTHLY', year: 'YEARLY' }[r.type]};INTERVAL=${r.n || 1}` +
      (r.type === 'month' && r.day === 31 ? ';BYMONTHDAY=-1' : '')));
  if (t.notes) L.push(`DESCRIPTION:${esc(t.notes)}`);
  L.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(t.title)}`, `TRIGGER:${t.time ? '-PT10M' : 'PT9H'}`,
    'END:VALARM', 'END:VEVENT', 'END:VCALENDAR');
  const fold = s => { const a = Array.from(s); let o = ''; for (let i = 0; i < a.length; i += 35) o += (i ? '\r\n ' : '') + a.slice(i, i + 35).join(''); return o; };
  return L.map(fold).join('\r\n') + '\r\n';
}

/* ---------- Datos: valores iniciales y validación ---------- */
export const COLORS = {
  cielo: ['#3BA6EE', '#1B669E'], coral: ['#FF6F5B', '#B8392A'], ambar: ['#F4A825', '#8F5A00'], violeta: ['#9478F5', '#5B3FC4'],
  rosa: ['#F065A6', '#AD2E6C'], turquesa: ['#1DBBAA', '#0B6E64'], lima: ['#8AC43E', '#4B7414'], gris: ['#8E9DB2', '#4E5C70']
};
export const emptyState = () => ({
  v: 1, tasks: [], notes: [], settings: { badge: false, lastBackup: 0, since: Date.now() },
  lists: [
    { id: 'trabajo', name: 'Trabajo', emoji: '💼', color: 'cielo' }, { id: 'casa', name: 'Casa', emoji: '🏠', color: 'coral' },
    { id: 'compra', name: 'Compra', emoji: '🛒', color: 'ambar', quiet: true }, { id: 'personal', name: 'Personal', emoji: '🌿', color: 'violeta' }]
});
// Reconstruye el estado campo a campo: una copia dañada nunca rompe la app.
export function sanitize(raw) {
  if (!raw || !Array.isArray(raw.tasks) || !Array.isArray(raw.lists)) throw new Error('formato');
  const base = emptyState(), str = (v, d = '') => typeof v === 'string' ? v : d, num = (v, d) => Number.isFinite(v) ? v : d;
  const obj = a => (Array.isArray(a) ? a : []).filter(x => x && typeof x === 'object');
  const id = v => /^[\w-]{1,40}$/.test(v) ? v : uid();
  const lists = obj(raw.lists).map(l => ({
    id: id(l.id), name: str(l.name, 'Lista').slice(0, 40), emoji: str(l.emoji, '📌').slice(0, 12),
    color: Object.hasOwn(COLORS, l.color) ? l.color : 'gris', quiet: !!l.quiet
  }));
  if (!lists.length) lists.push(...base.lists);
  const date = v => /^\d{4}-\d{2}-\d{2}$/.test(v) && iso(toDate(v)) === v ? v : null;
  const repeat = r => {
    if (!r || !['day', 'week', 'month', 'year', 'days'].includes(r.type)) return null;
    if (r.type === 'days') {
      const days = (Array.isArray(r.days) ? r.days : []).filter(d => Number.isInteger(d) && d >= 0 && d < 7);
      return days.length ? { type: 'days', days } : null;
    }
    const o = { type: r.type, n: Math.min(99, Math.max(1, Math.round(num(r.n, 1)))) };
    if (r.day >= 1 && r.day <= 31) o.day = Math.round(r.day);
    return o;
  };
  const tasks = obj(raw.tasks).map(t => {
    const d = date(t.date);
    return {
      id: id(t.id), title: str(t.title, 'Sin título') || 'Sin título', notes: str(t.notes),
      list: lists.some(l => l.id === t.list) ? t.list : lists[0].id,
      date: d, time: d && /^([01]\d|2[0-3]):[0-5]\d$/.test(t.time) ? t.time : null, prio: [0, 1, 2].includes(t.prio) ? t.prio : 0,
      repeat: d ? repeat(t.repeat) : null, subs: obj(t.subs).map(s => ({ id: id(s.id), t: str(s.t), d: !!s.d })),
      done: !!t.done, doneAt: t.done ? num(t.doneAt, Date.now()) : null, from: typeof t.from === 'string' ? t.from : null,
      created: num(t.created, Date.now()), updated: num(t.updated, Date.now())
    };
  });
  const notes = obj(raw.notes).map(n => ({ id: id(n.id), text: str(n.text), pin: !!n.pin, updated: num(n.updated, Date.now()) }));
  const s = raw.settings || {};
  return { v: 1, tasks, lists, notes, settings: { badge: !!s.badge, lastBackup: num(s.lastBackup, 0), since: num(s.since, Date.now()) } };
}

/* ---------- Completar y deshacer ---------- */
export function completeTask(S, t, today, now = Date.now()) {
  if (!t.repeat) { t.done = true; t.doneAt = t.updated = now; return; }
  S.tasks.push({ ...t, id: uid(), subs: t.subs.map(s => ({ ...s })), repeat: null, from: t.id, done: true, doneAt: now, updated: now });
  t.date = nextOccurrence(t.date, t.repeat, today);
  t.subs.forEach(s => { s.d = false; });
  t.updated = now;
}
export function reopenTask(S, t, now = Date.now()) {
  const src = t.from && S.tasks.find(x => x.id === t.from && !x.done);
  if (src) {
    if (t.date < src.date) { src.date = t.date; src.subs = t.subs; }
    src.updated = now;
    S.tasks.splice(S.tasks.indexOf(t), 1);
  } else { t.done = false; t.doneAt = null; t.updated = now; }
}
