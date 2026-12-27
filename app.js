import * as C from './core.js';

const KEY = 'aldia.v1';
const $ = (s, r = document) => r.querySelector(s);
const main = $('#main'), sheet = $('#sheet'), toastEl = $('#toast'), app = $('#app');
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cap = s => s[0].toUpperCase() + s.slice(1);
const plural = (n, a, b) => `${n} ${n === 1 ? a : b}`;
const today = () => C.iso(new Date());
const nowHM = () => { const d = new Date(); return `${C.pad(d.getHours())}:${C.pad(d.getMinutes())}`; };
const fmt = (s, o) => new Intl.DateTimeFormat('es-ES', o).format(C.toDate(s));
const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent);
const installed = navigator.standalone || matchMedia('(display-mode: standalone)').matches;

const PATHS = {
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', plus: '<path d="M12 5v14M5 12h14"/>', up: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 3v1.5M12 19.5V21M3 12h1.5M19.5 12H21M5.6 5.6l1.1 1.1M17.3 17.3l1.1 1.1M5.6 18.4l1.1-1.1M17.3 6.7l1.1-1.1"/>',
  cal: '<rect x="4" y="5.5" width="16" height="15" rx="3"/><path d="M4 10.5h16M8.5 3v4M15.5 3v4"/>',
  lists: '<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/>',
  note: '<path d="M6 4h12a2 2 0 012 2v8l-6 6H6a2 2 0 01-2-2V6a2 2 0 012-2zM14 20v-6h6M8 9h8M8 13h3"/>',
  flag: '<path d="M6 21V4.5S8 3 11 4.5s6 .5 7-.2v9.2c-1 .7-4 1.2-7-.3s-5 .3-5 .3"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>', rep: '<path d="M17 3l3 3-3 3M20 6H8a4 4 0 00-4 4v1M7 21l-3-3 3-3M4 18h12a4 4 0 004-4v-1"/>',
  subs: '<path d="M4 7l1.5 1.5L8 6M4 16l1.5 1.5L8 15M12 7h8M12 16h8"/>', text: '<path d="M5 7h14M5 12h14M5 17h8"/>',
  gear: '<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.6"/><circle cx="8" cy="17" r="2.6"/>',
  left: '<path d="M15 5l-7 7 7 7"/>', right: '<path d="M9 5l7 7-7 7"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>', search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
  trash: '<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13"/>', pen: '<path d="M4 20l1-4L16 5l3 3L8 19z"/>', pin: '<path d="M9 4h6l-1 6 3 3H7l3-3zM12 13v7"/>',
  save: '<path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M5 20h14"/>', load: '<path d="M12 15V4M7.5 8.5L12 4l4.5 4.5M5 20h14"/>', bell: '<path d="M6 16V11a6 6 0 0112 0v5l1.5 2h-15zM10 21h4"/>'
};
const ic = n => `<svg viewBox="0 0 24 24" aria-hidden="true">${PATHS[n]}</svg>`;

/* ---------- Datos ---------- */
let S, warnRead = false;
function load() {
  const raw = localStorage.getItem(KEY);
  if (!raw) return C.emptyState();
  try { return C.sanitize(JSON.parse(raw)); }
  catch { localStorage.setItem(KEY + '.danado', raw); warnRead = true; return C.emptyState(); }
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); }
  catch { toast('No se ha podido guardar: el almacenamiento está lleno'); }
  badge();
}
const listOf = id => S.lists.find(l => l.id === id) || S.lists[0];
const taskOf = id => S.tasks.find(t => t.id === id);
const cvar = l => { const c = C.COLORS[l.color]; return `--c:${c[0]};--cd:${c[1]}`; };
const byOrder = (a, b) => b.prio - a.prio || (a.time || '99').localeCompare(b.time || '99') || a.created - b.created;
const byDate = (a, b) => (a.date || '9').localeCompare(b.date || '9') || byOrder(a, b);
const doneOn = (t, d) => t.done && C.iso(new Date(t.doneAt)) === d;
const pending = () => S.tasks.filter(t => !t.done);
const dueNow = () => pending().filter(t => t.date && t.date <= today());

function badge() {
  if (!S.settings.badge || !navigator.setAppBadge) return;
  const n = dueNow().length;
  (n ? navigator.setAppBadge(n) : navigator.clearAppBadge()).catch(() => {});
}
// Aplica un cambio; con mensaje, ofrece deshacerlo.
function act(fn, msg) {
  const before = JSON.stringify(S);
  fn(); save(); render();
  if (msg) toast(msg, 'Deshacer', () => { S = JSON.parse(before); save(); render(); });
}
let toastTimer;
function toast(msg, label, fn) {
  toastEl.innerHTML = `<span>${esc(msg)}</span>${label ? `<button>${label}</button>` : ''}`;
  if (label) $('button', toastEl).onclick = () => { toastEl.classList.remove('show'); fn(); };
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), label ? 5500 : 3200);
}

/* ---------- Vistas ---------- */
const ui = { tab: 'hoy', list: null, sel: null, month: today().slice(0, 7) + '-01', q: '', fill: 0 };

function dateLabel(d) {
  const t = today();
  if (d === t) return 'Hoy';
  if (d === C.addDays(t, 1)) return 'Mañana';
  if (d === C.addDays(t, -1)) return 'Ayer';
  if (d > t && d < C.addDays(t, 7)) return cap(fmt(d, { weekday: 'long' }));
  return fmt(d, { weekday: 'short', day: 'numeric', month: 'short', ...(d.slice(0, 4) !== t.slice(0, 4) && { year: 'numeric' }) });
}
function row(t, o = {}) {
  const l = listOf(t.list), m = [], late = !t.done && t.date && t.date < today();
  if (o.date !== false && t.date) m.push(`<span class="${late ? 'late' : ''}">${dateLabel(t.date)}</span>`);
  if (t.time) m.push(`<span>${ic('clock')}${t.time}</span>`);
  if (o.list !== false) m.push(`<span>${esc(l.emoji)} ${esc(l.name)}</span>`);
  if (t.subs.length) m.push(`<span>${ic('subs')}${t.subs.filter(s => s.d).length}/${t.subs.length}</span>`);
  if (t.repeat) m.push(`<span>${ic('rep')}${C.describeRepeat(t.repeat)}</span>`);
  if (t.notes) m.push(`<span aria-label="Con notas">${ic('text')}</span>`);
  const flag = t.prio && !t.done ? `<span class="flag p${t.prio}" role="img" aria-label="Prioridad ${t.prio === 2 ? 'alta' : 'media'}">${ic('flag')}</span>` : '';
  if (o.ghost) return `<li class="task ghost" style="${cvar(l)}"><div class="face"><span class="chk">${ic('rep').replace('<svg', '<svg style="stroke:var(--c);stroke-width:2.2;stroke-dasharray:none;width:20px;height:20px"')}</span><button class="body" data-a="edit" data-id="${t.id}"><span class="tt">${esc(t.title)}</span><span class="meta"><span>Se repetirá este día</span></span></button></div></li>`;
  return `<li class="task ${t.done ? 'done' : ''}" data-id="${t.id}" style="${cvar(l)}"><div class="under"></div><div class="face">
    <button class="chk" data-a="toggle" data-id="${t.id}" aria-label="${t.done ? 'Marcar como pendiente' : 'Completar'}: ${esc(t.title)}"><i>${ic('check')}</i></button>
    <button class="body" data-a="edit" data-id="${t.id}"><span class="tt">${esc(t.title)}</span>${m.length ? `<span class="meta">${m.join('')}</span>` : ''}</button>
    ${flag}${o.plan ? `<button class="mini" data-a="plan" data-id="${t.id}" aria-label="Pasar a hoy: ${esc(t.title)}">Hoy</button>` : ''}</div></li>`;
}
const card = (ts, o) => `<ul class="card">${ts.map(t => row(t, o)).join('')}</ul>`;
const sec = (title, ts, o = {}) => !ts.length ? '' :
  `<section class="sec"><header><h2 class="${o.cls || ''}">${title}<span>${ts.length}</span></h2>${o.btn || ''}</header>${card(ts, o)}</section>`;
const fold = (title, ts, o = {}) => !ts.length ? '' :
  `<section class="sec"><details ${o.open ? 'open' : ''}><summary>${ic('right')}${title} (${ts.length})</summary>${card(ts, o)}<div class="foot">${o.foot || ''}</div></details></section>`;
const gear = `<button class="ib" data-a="settings" aria-label="Ajustes y copia de seguridad">${ic('gear')}</button>`;

function vHoy() {
  const d = today(), due = dueNow().sort(byOrder), late = due.filter(t => t.date < d).sort(byDate), now = due.filter(t => t.date === d);
  const done = S.tasks.filter(t => doneOn(t, d)).sort((a, b) => a.doneAt - b.doneAt), total = due.length + done.length;
  const free = pending().filter(t => !t.date && !listOf(t.list).quiet).sort(byOrder);
  const segs = [...done.map((t, i) => `<i class="on ${ui.fill && i === done.length - 1 ? 'new' : ''}" style="${cvar(listOf(t.list))}"></i>`), ...due.map(() => '<i></i>')];
  ui.fill = 0;
  const txt = !total ? 'Nada previsto para hoy' : !due.length ? `Todo hecho: ${plural(total, 'tarea', 'tareas')}` : `${done.length} de ${total} hechas`;
  let h = `<div class="head"><div class="row"><div class="num">${+d.slice(8)}</div><div class="dow grow">${cap(fmt(d, { weekday: 'long' }))}<small>${cap(fmt(d, { month: 'long' }))}</small></div>${gear}</div>
    <div class="segs" aria-hidden="true">${segs.slice(0, 40).join('') || '<i></i>'}</div><div class="count">${txt}</div></div>`;
  if (isIOS && !installed) h += `<section class="sec"><div class="tip"><b>Instálala antes de usarla</b>En Safari, toca Compartir y luego «Añadir a pantalla de inicio». Lo que apuntes aquí no pasa a la app instalada.</div></section>`;
  h += sec('Atrasadas', late, { cls: 'late', btn: '<button class="link" data-a="late">Pasar a hoy</button>' }) + sec('Para hoy', now, { date: false });
  if (!S.tasks.length) h += `<div class="empty"><b>Escribe como hablas</b>La app entiende el día, la hora, la lista y las repeticiones. Toca un ejemplo para probar:</div>
    <section class="sec" style="padding-top:0"><div class="card tries">${['Comprar pan mañana a las 18 #compra', 'Gimnasio cada lunes y miércoles a las 19', 'Preparar la reunión del viernes !!'].map(x => `<button data-a="try" data-v="${x}">${ic('plus')}<span>${x}</span></button>`).join('')}</div></section>`;
  else if (!due.length) h += `<div class="empty"><div class="big">${done.length ? '🎉' : '☀️'}</div><b>${done.length ? 'Has terminado por hoy' : 'Día libre'}</b>${free.length ? 'Si te apetece, adelanta algo de lo que no tiene fecha.' : 'Toca + para apuntar algo.'}</div>`;
  if (free.length) h += sec('Sin fecha', free.slice(0, 5), { plan: true, btn: free.length > 5 ? `<button class="link" data-a="open" data-id="sm-free">Ver las ${free.length}</button>` : '' });
  h += fold('Hechas hoy', done, { date: false });
  const last = S.settings.lastBackup || S.settings.since;
  if (S.tasks.length > 9 && Date.now() - last > 30 * 864e5) h += `<section class="sec"><div class="tip"><b>Haz una copia de seguridad</b>Tus tareas solo están en este iPhone.<br><button class="link" data-a="export">Guardar copia</button></div></section>`;
  return h;
}

function vCal() {
  const t0 = today(), first = ui.month, [y, m] = first.split('-').map(Number);
  const start = C.addDays(first, -((C.dow(first) + 6) % 7)), cells = Math.ceil(((C.dow(first) + 6) % 7 + new Date(y, m, 0).getDate()) / 7) * 7;
  const end = C.addDays(start, cells - 1), map = {}, put = (d, t, ghost) => (map[d] ||= []).push({ t, ghost });
  for (const t of pending()) {
    if (!t.date) continue;
    put(t.date, t);
    if (t.repeat) for (let d = C.nextOccurrence(t.date, t.repeat, t0), i = 0; d <= end && i < 1200; d = C.step(d, t.repeat), i++) if (d >= start) put(d, t, true);
  }
  let g = ['L', 'M', 'X', 'J', 'V', 'S', 'D'].map(x => `<b>${x}</b>`).join('');
  for (let i = 0; i < cells; i++) {
    const d = C.addDays(start, i), it = map[d] || [];
    g += `<button data-a="day" data-id="${d}" class="${d.slice(0, 7) !== first.slice(0, 7) ? 'out' : ''} ${d === t0 ? 'today' : ''} ${d === ui.sel ? 'sel' : ''}" aria-pressed="${d === ui.sel}" aria-label="${fmt(d, { day: 'numeric', month: 'long' })}, ${plural(it.length, 'tarea', 'tareas')}"><span class="n">${+d.slice(8)}</span><span class="dots">${it.slice(0, 4).map(x => `<i style="${cvar(listOf(x.t.list))}"></i>`).join('')}</span></button>`;
  }
  let h = `<div class="head"><div class="row"><h1 class="grow">${cap(fmt(first, { month: 'long' }))} <span style="opacity:.7;font-weight:500">${y}</span></h1>
    <button class="ib" data-a="month" data-v="-1" aria-label="Mes anterior">${ic('left')}</button><button class="ib" data-a="month" data-v="1" aria-label="Mes siguiente">${ic('right')}</button></div><div class="cal">${g}</div></div>`;
  if (ui.sel) {
    const it = map[ui.sel] || [], real = it.filter(x => !x.ghost).map(x => x.t).sort(byOrder), gh = it.filter(x => x.ghost).map(x => x.t).sort(byOrder);
    const done = S.tasks.filter(t => t.done && (t.date || C.iso(new Date(t.doneAt))) === ui.sel);
    h += `<section class="sec"><header><h2>${cap(fmt(ui.sel, { weekday: 'long', day: 'numeric', month: 'long' }))}</h2><button class="link" data-a="day" data-id="${ui.sel}">Ver todo</button></header>${it.length || done.length ? `<ul class="card">${[...real, ...done].map(t => row(t, { date: false })).join('')}${gh.map(t => row(t, { ghost: true })).join('')}</ul>` : `<div class="empty"><b>Día libre</b>Toca + para añadir algo este día.</div>`}</section>`;
  } else {
    const groups = {};
    for (const t of pending().filter(t => t.date).sort(byDate)) (groups[t.date < t0 ? 'late' : t.date] ||= []).push(t);
    h += Object.entries(groups).sort(([a], [b]) => (a === 'late' ? -1 : b === 'late' ? 1 : a.localeCompare(b))).map(([k, ts]) => k === 'late' ? sec('Atrasadas', ts, { cls: 'late' }) : sec(dateLabel(k), ts, { date: false })).join('')
      || `<div class="empty"><b>Nada con fecha</b>Toca un día del calendario y luego + para planificar.</div>`;
  }
  return h;
}

const SMART = {
  'sm-free': ['Sin fecha', '🗂️', () => pending().filter(t => !t.date)], 'sm-prio': ['Importantes', '🚩', () => pending().filter(t => t.prio)],
  'sm-done': ['Hechas', '✅', () => S.tasks.filter(t => t.done)]
};
function vListas() {
  if (ui.list) return vLista();
  return `<div class="head"><div class="row"><h1 class="grow">Listas</h1>${gear}</div>
    <label class="search">${ic('search')}<input id="q" type="search" placeholder="Buscar tareas y notas" aria-label="Buscar tareas y notas" value="${esc(ui.q)}" autocomplete="off" enterkeyhint="search"></label></div><div id="res">${vListasBody()}</div>`;
}
function vListasBody() {
  const q = C.norm(ui.q.trim());
  if (q) {
    const ts = S.tasks.filter(t => C.norm([t.title, t.notes, ...t.subs.map(s => s.t)].join(' ')).includes(q)).sort((a, b) => a.done - b.done || byDate(a, b)).slice(0, 80);
    const ns = S.notes.filter(n => C.norm(n.text).includes(q));
    return sec('Tareas', ts) + (ns.length ? `<section class="sec"><header><h2>Notas<span>${ns.length}</span></h2></header><div class="grid">${ns.map(noteCard).join('')}</div></section>` : '')
      || `<div class="empty"><b>Sin resultados</b>No hay nada con «${esc(ui.q.trim())}».</div>`;
  }
  return `<section class="sec"><div class="smart">${Object.entries(SMART).map(([k, [n, , f]]) => `<button data-a="open" data-id="${k}"><strong>${f().length}</strong>${n}</button>`).join('')}</div></section>
    <section class="sec"><div class="grid">${S.lists.map(l => {
      const ts = S.tasks.filter(t => t.list === l.id), p = ts.filter(t => !t.done).length;
      return `<button class="tile" data-a="open" data-id="${l.id}" style="${cvar(l)}" aria-label="${esc(l.name)}, ${plural(p, 'pendiente', 'pendientes')}"><span class="top"><span class="em">${esc(l.emoji)}</span>${p}</span><span class="nm">${esc(l.name)}</span><span class="bar"><i style="width:${ts.length ? 100 * (ts.length - p) / ts.length : 0}%"></i></span></button>`;
    }).join('')}<button class="tile add" data-a="newlist">${ic('plus')}Nueva lista</button></div></section>`;
}
function vLista() {
  const back = `<button class="ib" data-a="back" aria-label="Volver a las listas">${ic('left')}</button>`, sm = SMART[ui.list];
  if (sm) {
    const ts = sm[2]().sort(ui.list === 'sm-done' ? (a, b) => b.doneAt - a.doneAt : byDate);
    return `<div class="head"><div class="row">${back}<h1 class="grow">${sm[1]} ${sm[0]}</h1></div></div>` + (ts.length
      ? `<section class="sec">${card(ts.slice(0, 200), { plan: ui.list === 'sm-free' })}${ui.list === 'sm-done' ? '<div class="foot"><button class="link" data-a="purge" data-id="all">Borrar todas las hechas</button></div>' : ''}</section>` : '<div class="empty"><b>No hay nada aquí</b></div>');
  }
  const l = listOf(ui.list), ts = S.tasks.filter(t => t.list === l.id), p = ts.filter(t => !t.done).sort(byDate), d = ts.filter(t => t.done).sort((a, b) => b.doneAt - a.doneAt);
  return `<div class="head"><div class="row">${back}<h1 class="grow">${esc(l.emoji)} ${esc(l.name)}</h1><button class="ib" data-a="editlist" data-id="${l.id}" aria-label="Editar lista">${ic('pen')}</button></div></div>`
    + (p.length ? `<section class="sec">${card(p, { list: false })}</section>` : `<div class="empty"><div class="big">${esc(l.emoji)}</div><b>${d.length ? 'Lista terminada' : 'Lista vacía'}</b>${d.length ? 'Puedes reutilizarla desde «Hechas».' : 'Toca + para añadir. También puedes pegar varias líneas de golpe.'}</div>`)
    + fold('Hechas', d, { list: false, date: false, open: !p.length, foot: `<button class="link" data-a="reuse" data-id="${l.id}">Volver a poner todas</button><button class="link" data-a="purge" data-id="${l.id}">Borrar hechas</button>` });
}
function noteCard(n) {
  const [a, ...r] = n.text.trim().split('\n');
  return `<button class="note" data-a="note" data-id="${n.id}"><b><span>${esc(a || 'Nota vacía')}</span>${n.pin ? ic('pin') : ''}</b><p>${esc(r.join('\n').trim().slice(0, 300))}</p><small>${dateLabel(C.iso(new Date(n.updated)))}</small></button>`;
}
function vNotas() {
  const ns = [...S.notes].sort((a, b) => b.pin - a.pin || b.updated - a.updated);
  return `<div class="head"><h1 style="line-height:44px">Notas</h1></div>` + (ns.length ? `<section class="sec"><div class="grid">${ns.map(noteCard).join('')}</div></section>`
    : `<div class="empty"><div class="big">📝</div><b>Aún no hay notas</b>Apunta ideas con + y conviértelas en tareas cuando quieras.</div>`);
}

const TABS = [['hoy', 'Hoy', 'sun'], ['cal', 'Calendario', 'cal'], null, ['listas', 'Listas', 'lists'], ['notas', 'Notas', 'note']];
let lastView = '';
function render() {
  const key = [ui.tab, ui.list].join(), top = key === lastView ? main.scrollTop : 0;
  const open = key === lastView && $('details', main)?.open;
  if (ui.list && !SMART[ui.list] && !S.lists.some(l => l.id === ui.list)) ui.list = null;
  const typing = document.activeElement?.id === 'q';
  if (typing) $('#res').innerHTML = vListasBody();
  else main.innerHTML = { hoy: vHoy, cal: vCal, listas: vListas, notas: vNotas }[ui.tab]();
  if (open) { const d = $('details', main); if (d) d.open = true; }
  main.scrollTop = top; lastView = key;
  const l = ui.tab === 'listas' && ui.list && !SMART[ui.list] && listOf(ui.list);
  app.style.setProperty('--head', l ? C.COLORS[l.color][1] : 'var(--brand)');
  $('#tabs').innerHTML = TABS.map(t => t ? `<button data-a="tab" data-id="${t[0]}" ${ui.tab === t[0] ? 'aria-current="page"' : ''}>${ic(t[2])}${t[1]}</button>`
    : `<button class="fab" data-a="add" aria-label="${ui.tab === 'notas' ? 'Nueva nota' : 'Nueva tarea'}">${ic('plus')}</button>`).join('');
}

/* ---------- Paneles ---------- */
let onClose = null, opener = null;
function openSheet(html, { tall = false, label = '', close = null } = {}) {
  onClose?.(); onClose = close;
  toastEl.classList.remove('show'); // deshacer con un panel abierto dejaría el panel editando datos viejos
  opener ||= document.activeElement;
  sheet.className = tall ? 'tall' : ''; sheet.hidden = false; sheet.setAttribute('aria-label', label);
  sheet.innerHTML = `<div class="grab"></div>${html}`;
  document.body.classList.add('sheeting'); app.inert = true;
}
function closeSheet() {
  if (sheet.hidden) return;
  document.activeElement?.blur?.();
  const f = onClose; onClose = null; f?.();
  sheet.hidden = true; sheet.innerHTML = ''; sheet.style.transform = '';
  document.body.classList.remove('sheeting'); app.inert = false;
  render(); opener?.isConnected && opener.focus({ preventScroll: true }); opener = null;
}
const shead = t => `<div class="shead"><h2>${t}</h2><button class="link" data-a="close">Listo</button></div>`;
const grow = el => { el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'; };

// Campos comunes de crear y editar. Se sincronizan sin redibujar para no cerrar los selectores de iOS.
const REPS = [['', 'No se repite'], ['day', 'Cada día'], ['lab', 'Lunes a viernes'], ['week', 'Cada semana'], ['week2', 'Cada 2 semanas'], ['month', 'Cada mes'], ['year', 'Cada año'], ['days', 'Elegir días…']];
function repKey(r) {
  if (!r) return '';
  if (r.type === 'days') return r.days.length === 5 && !r.days.includes(0) && !r.days.includes(6) ? 'lab' : 'days';
  return (r.n || 1) === 1 ? r.type : r.type === 'week' && r.n === 2 ? 'week2' : 'x';
}
function repFrom(k, date) {
  const d = date || today();
  if (k === 'lab') return { type: 'days', days: [1, 2, 3, 4, 5] };
  if (k === 'days') return { type: 'days', days: [C.dow(d)] };
  if (k === 'week2') return { type: 'week', n: 2 };
  return k ? { type: k, n: 1, ...(/month|year/.test(k) && { day: +d.slice(8) }) } : null;
}
const quickDates = () => { const t = today(); return [['Hoy', t], ['Mañana', C.addDays(t, 1)], ['Finde', C.weekend(t)], ['Lunes', C.nextMonday(t)], ['Sin fecha', '']].filter((x, i, all) => all.findIndex(y => y[1] === x[1]) === i); };
const fields = () => `<div class="frow">${quickDates().map(([n, v]) => `<button class="chip" data-f="date" data-v="${v}">${n}</button>`).flatMap((b, i) => i === 2 ? [`<label class="chip" data-s="date">${ic('cal')}<span></span><input type="date" data-f="date" aria-label="Elegir fecha"></label>`, b] : [b]).join('')}</div>
  <div class="frow"><label class="chip" data-s="time">${ic('clock')}<span></span><input type="time" data-f="time" aria-label="Hora"></label>
  <button class="chip" data-f="prio" data-s="prio">${ic('flag')}<span></span></button>
  <label class="chip" data-s="repeat">${ic('rep')}<span></span><select data-f="repeat" aria-label="Repetición">${REPS.map(([v, n]) => `<option value="${v}">${n}</option>`).join('')}<option value="x" hidden></option></select></label></div>
  <div class="wd" hidden>${[1, 2, 3, 4, 5, 6, 0].map((d, i) => `<button data-f="wd" data-v="${d}" aria-label="${['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'][i]}">${'LMXJVSD'[i]}</button>`).join('')}</div>
  <div class="frow">${S.lists.map(l => `<button class="chip li" data-f="list" data-v="${l.id}" style="${cvar(l)}">${esc(l.emoji)} ${esc(l.name)}</button>`).join('')}</div>`;
function syncFields(v) {
  const quick = quickDates().map(x => x[1]);
  sheet.querySelectorAll('button[data-f=date],button[data-f=list]').forEach(b => { const on = b.dataset.v === (v[b.dataset.f] || ''); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  sheet.querySelectorAll('button[data-f=wd]').forEach(b => { const on = !!v.repeat?.days?.includes(+b.dataset.v); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  const set = (k, text, on, cls = '') => { const c = $(`[data-s=${k}]`, sheet); c.className = `chip ${on ? 'on' : ''} ${cls}`; $('span', c).textContent = text; };
  const other = v.date && !quick.includes(v.date);
  set('date', other ? dateLabel(v.date) : 'Otro día', other); set('time', v.time || 'Hora', v.time);
  set('prio', ['Prioridad', 'Media', 'Alta'][v.prio], v.prio, 'p' + v.prio); set('repeat', v.repeat ? C.describeRepeat(v.repeat) : 'Repetir', v.repeat);
  const val = (sel, x) => { const e = $(sel, sheet); if (e !== document.activeElement || e.tagName === 'SELECT') e.value = x; };
  val('input[data-f=date]', v.date || ''); val('input[data-f=time]', v.time || ''); val('select[data-f=repeat]', repKey(v.repeat));
  $('.wd', sheet).hidden = v.repeat?.type !== 'days';
}
// Aplica un cambio de campo a un objeto {date,time,prio,list,repeat} manteniéndolo coherente.
function applyField(o, f, v) {
  if (f === 'prio') o.prio = (o.prio + 1) % 3;
  else if (f === 'wd') {
    const s = new Set(o.repeat.days); s.has(+v) ? s.delete(+v) : s.add(+v);
    if (s.size) { o.repeat = { type: 'days', days: [...s] }; if (!s.has(C.dow(o.date))) o.date = C.firstDate(o.repeat, today()); }
  } else if (f === 'repeat') {
    if (v === 'x') return;
    o.repeat = repFrom(v, o.date);
    if (o.repeat && (!o.date || (o.repeat.days && !o.repeat.days.includes(C.dow(o.date))))) o.date = C.firstDate(o.repeat, today());
  } else if (f === 'date') {
    o.date = v || null;
    if (!o.date) o.time = o.repeat = null;
    else if (o.repeat?.day) o.repeat = { ...o.repeat, day: +o.date.slice(8) };
  } else if (f === 'time') { o.time = v || null; if (o.time && !o.date) o.date = o.time >= nowHM() ? today() : C.addDays(today(), 1); }
  else o[f] = v;
}
let onField = null;

/* Añadir rápido */
let Q;
function openQuick(text = '') {
  const inList = ui.tab === 'listas' && ui.list && !SMART[ui.list];
  Q = { base: { date: ui.tab === 'hoy' ? today() : ui.tab === 'cal' ? ui.sel || today() : null, time: null, prio: ui.list === 'sm-prio' && ui.tab === 'listas' ? 2 : 0, list: inList ? ui.list : S.lists[0].id, repeat: null }, over: {}, literal: false };
  Q.start = { ...Q.base };
  openSheet(`<div class="sbody"><form class="qin" id="qf"><input id="qi" type="text" placeholder="Nueva tarea" aria-label="Nueva tarea" enterkeyhint="send" autocomplete="off" autocapitalize="sentences"><button class="send" aria-label="Añadir">${ic('up')}</button></form>
    <div class="seen" id="seen"></div>${fields()}</div>`, { label: 'Nueva tarea' });
  const i = $('#qi'); i.value = text; i.focus({ preventScroll: true });
  i.oninput = syncQuick;
  i.onpaste = e => {
    const lines = e.clipboardData.getData('text').split(/\r?\n/).map(cleanLine).filter(Boolean);
    if (lines.length < 2) return;
    e.preventDefault();
    act(() => lines.forEach(x => S.tasks.push(newTask({ ...quickVals(), title: x }))), `${lines.length} tareas añadidas`);
    closeSheet();
  };
  $('#qf').onsubmit = e => { e.preventDefault(); addQuick(); };
  onField = (f, v) => { const o = quickVals(), was = { ...o }; applyField(o, f, v); for (const k of ['date', 'time', 'prio', 'list', 'repeat']) if (o[k] !== was[k]) Q.over[k] = o[k]; syncQuick(); };
  syncQuick();
}
const cleanLine = s => s.replace(/^\s*(?:[-*•–]|\[[ x]?\]|\d+[.)])\s+/i, '').trim();
function quickVals() {
  const text = $('#qi').value, p = Q.literal ? null : C.parseQuick(text, S.lists, today(), nowHM()), o = { ...Q.base, title: text.trim() };
  if (p?.found) { o.title = p.title; for (const k of ['date', 'time', 'prio', 'list', 'repeat']) if (p[k]) o[k] = p[k]; }
  Q.found = !!p?.found;
  Object.assign(o, Q.over);
  if (!o.date) o.time = o.repeat = null;
  return o;
}
function syncQuick() {
  const o = quickVals(); syncFields(o);
  $('.send', sheet).disabled = !o.title;
  $('#seen').innerHTML = Q.found ? `<span>Se guardará como <b>${esc(o.title)}</b></span><button class="link" data-a="literal">Dejar tal cual</button>`
    : Q.added ? `<span>Añadida: <b>${esc(Q.added)}</b></span>` : '<span>Prueba «mañana a las 18», «cada lunes» o «#casa»</span>';
}
const newTask = o => ({ id: C.uid(), title: o.title, notes: '', list: o.list, date: o.date, time: o.time, prio: o.prio, repeat: o.repeat, subs: [], done: false, doneAt: null, from: null, created: Date.now(), updated: Date.now() });
function addQuick() {
  const o = quickVals();
  if (!o.title) return;
  S.tasks.push(newTask(o)); save(); render();
  navigator.storage?.persist?.().catch(() => {});
  Q.added = o.title; Q.over = Q.over.list ? { list: Q.over.list } : {}; Q.literal = false;
  $('#qi').value = ''; $('#qi').focus(); syncQuick();
}

/* Editar tarea */
function openEdit(id) {
  const t = taskOf(id); if (!t) return;
  const touch = () => { t.updated = Date.now(); save(); };
  openSheet(`${shead('Tarea')}<div class="sbody"><div class="block"><textarea class="ttl" id="et" rows="1" aria-label="Título">${esc(t.title)}</textarea></div>
    ${fields()}
    <div class="block" id="subs"></div>
    <div class="block"><textarea id="en" rows="3" placeholder="Notas" aria-label="Notas">${esc(t.notes)}</textarea></div>
    <button class="big-btn" data-a="ics" data-id="${id}">${ic('bell')}<span class="grow">Avisarme con el calendario<small>${'Crea un evento con alarma en tu iPhone'}</small></span></button>
    <button class="big-btn danger" data-a="del" data-id="${id}">${ic('trash')}Borrar tarea</button></div>`, { tall: true, label: 'Editar tarea' });
  const et = $('#et'), en = $('#en');
  [et, en].forEach(grow);
  et.oninput = () => { grow(et); if (et.value.trim()) { t.title = et.value.replace(/\n/g, ' ').trim(); touch(); } };
  et.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); et.blur(); } };
  en.oninput = () => { grow(en); t.notes = en.value; touch(); };
  onField = (f, v) => { applyField(t, f, v); touch(); syncFields(t); };
  syncFields(t);
  const drawSubs = focus => {
    $('#subs').innerHTML = t.subs.map(s => `<div class="sub ${s.d ? 'done' : ''}" style="${cvar(listOf(t.list))}"><button class="chk" data-sub="${s.id}" aria-label="Completar: ${esc(s.t)}" aria-pressed="${s.d}"><i>${ic('check')}</i></button><input type="text" value="${esc(s.t)}" data-sub="${s.id}" aria-label="Subtarea"><button class="ib" data-x="${s.id}" aria-label="Quitar: ${esc(s.t)}">${ic('x')}</button></div>`).join('')
      + `<form id="sf"><input type="text" id="si" placeholder="${t.subs.length ? 'Otra subtarea' : 'Añadir subtarea'}" aria-label="Añadir subtarea" enterkeyhint="done" autocomplete="off"></form>`;
    if (focus) $('#si').focus();
  };
  const sb = $('#subs');
  const addSub = () => { const v = $('#si').value.trim(); if (v) { t.subs.push({ id: C.uid(), t: v, d: false }); touch(); } return v; };
  sb.onsubmit = e => { e.preventDefault(); if (addSub()) drawSubs(true); };
  sb.onclick = e => {
    const c = e.target.closest('button[data-sub]'), x = e.target.closest('[data-x]');
    if (c) { const s = t.subs.find(s => s.id === c.dataset.sub); s.d = !s.d; } else if (x) t.subs = t.subs.filter(s => s.id !== x.dataset.x); else return;
    touch(); drawSubs();
  };
  sb.oninput = e => { const s = t.subs.find(s => s.id === e.target.dataset.sub); if (s) { s.t = e.target.value; touch(); } };
  onClose = () => { if ($('#si')) addSub(); };
  drawSubs();
}

/* Notas */
function openNote(id) {
  let n = S.notes.find(x => x.id === id);
  if (!n) S.notes.push(n = { id: C.uid(), text: '', pin: false, updated: Date.now() });
  openSheet(`<div class="shead"><div class="row" style="gap:0;margin-left:-10px"><button class="ib" data-a="notepin" data-id="${n.id}" aria-label="Fijar nota" aria-pressed="${n.pin}">${ic('pin')}</button><button class="ib" data-a="notedel" data-id="${n.id}" aria-label="Borrar nota">${ic('trash')}</button></div><button class="link" data-a="close">Listo</button></div>
    <div class="sbody grow" style="display:flex;flex-direction:column"><div class="block grow" style="margin-top:0;display:flex"><textarea id="nt" placeholder="Escribe una nota. La primera línea será el título." aria-label="Nota" style="flex:1">${esc(n.text)}</textarea></div>
    <button class="big-btn" data-a="notetasks" data-id="${n.id}" style="flex:none">${ic('subs')}<span>Convertir las líneas en tareas</span></button></div>`,
  { tall: true, label: 'Nota', close: () => { if (!n.text.trim()) S.notes = S.notes.filter(x => x.id !== n.id); save(); } });
  const pin = $('[data-a=notepin]', sheet); pin.style.color = n.pin ? 'var(--acc)' : 'var(--mut)';
  const a = $('#nt'); a.oninput = () => { n.text = a.value; n.updated = Date.now(); save(); };
  if (!n.text) a.focus({ preventScroll: true });
}

/* Editar lista */
const EMOJIS = ['💼', '🏠', '🛒', '🌿', '🎓', '📚', '✏️', '🔬', '💡', '💻', '📞', '✉️', '❤️', '👨‍👩‍👧', '🎁', '🎂', '🏃', '⚽', '🩺', '💊', '🍳', '🐶', '🚗', '✈️', '🧳', '🎵', '🎬', '🔧', '🧹', '💶', '📌', '⭐'];
function openList(id) {
  const old = S.lists.find(l => l.id === id), l = old ? { ...old } : { id: C.uid(), name: '', emoji: '⭐', color: Object.keys(C.COLORS).find(c => !S.lists.some(x => x.color === c)) || 'gris', quiet: false };
  const draw = () => {
    const name = $('#ln')?.value ?? l.name;
    openSheet(`<div class="shead"><h2>${old ? 'Editar lista' : 'Nueva lista'}</h2><button class="link" id="ls">Guardar</button></div><div class="sbody"><div class="block"><input type="text" class="ttl" id="ln" maxlength="40" placeholder="Nombre de la lista" aria-label="Nombre de la lista" value="${esc(name)}" autocomplete="off"></div>
      <div class="block"><div class="pick">${Object.keys(C.COLORS).map(c => `<button data-c="${c}" class="${c === l.color ? 'on' : ''}" aria-label="Color ${c}" aria-pressed="${c === l.color}" style="${cvar({ color: c })}"><i></i></button>`).join('')}</div></div>
      <div class="block"><div class="pick">${EMOJIS.map(e => `<button data-e="${e}" class="${e === l.emoji ? 'on' : ''}" aria-pressed="${e === l.emoji}">${e}</button>`).join('')}</div></div>
      <button class="big-btn" role="switch" aria-checked="${!l.quiet}" data-q="1"><span class="grow">Proponer en Hoy<small>Muestra ahí sus tareas sin fecha</small></span><span class="sw"></span></button>
      ${old && S.lists.length > 1 ? `<button class="big-btn danger" data-a="dellist" data-id="${l.id}">${ic('trash')}Borrar lista y sus tareas</button>` : ''}</div>`, { label: 'Lista' });
    sheet.style.animation = 'none';
    $('.sbody', sheet).onclick = e => { const b = e.target.closest('[data-c],[data-e],[data-q]'); if (!b) return; if (b.dataset.q) l.quiet = !l.quiet; else if (b.dataset.c) l.color = b.dataset.c; else l.emoji = b.dataset.e; draw(); };
    $('#ls').onclick = () => {
      l.name = $('#ln').value.trim();
      if (!l.name) return $('#ln').focus();
      if (old) Object.assign(old, l); else { S.lists.push(l); ui.list = l.id; }
      save(); closeSheet();
    };
  };
  draw(); sheet.style.animation = '';
  if (!old) $('#ln').focus({ preventScroll: true });
}

/* Ajustes y copias */
function openSettings() {
  const lb = S.settings.lastBackup;
  openSheet(`${shead('Ajustes')}<div class="sbody">
    <button class="big-btn" data-a="export">${ic('save')}<span class="grow">Guardar copia de seguridad<small>${lb ? `Última: ${dateLabel(C.iso(new Date(lb))).toLowerCase()}` : 'Aún no has hecho ninguna'}</small></span></button>
    <label class="big-btn" style="cursor:pointer">${ic('load')}<span class="grow">Recuperar una copia<small>Sustituye lo que hay ahora</small></span><input type="file" id="imp" accept=".json,application/json" hidden></label>
    ${navigator.setAppBadge ? `<button class="big-btn" role="switch" aria-checked="${S.settings.badge}" data-a="badge">${ic('bell')}<span class="grow">Número en el icono<small>Tareas de hoy. Se actualiza al abrir la app</small></span><span class="sw"></span></button>` : ''}
    <p class="fine">Tus tareas y notas se guardan solo en este dispositivo. Si borras la app, se pierden: guarda una copia de vez en cuando.</p>
    <p class="fine">Trucos: desliza una tarea a la derecha para completarla, un poco a la izquierda para dejarla para mañana y del todo para borrarla.</p></div>`, { label: 'Ajustes' });
  $('#imp').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    let next; try { next = C.sanitize(JSON.parse(await f.text())); } catch { return toast('Ese archivo no es una copia de Al día'); }
    if (!confirm(`La copia tiene ${plural(next.tasks.length, 'tarea', 'tareas')} y ${plural(next.notes.length, 'nota', 'notas')}. ¿Sustituir lo que hay ahora?`)) return;
    closeSheet(); act(() => { S = next; }, 'Copia recuperada');
  };
}
async function shareFile(name, type, content) {
  const file = new File([content], name, { type });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return true; } catch (e) { if (e.name === 'AbortError') return false; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  return true;
}

/* ---------- Acciones ---------- */
const going = new Set();
function toggle(id) {
  const t = taskOf(id); if (!t || going.has(id)) return;
  if (t.done) return act(() => C.reopenTask(S, t));
  going.add(id);
  main.querySelectorAll(`.task[data-id="${id}"]`).forEach(e => e.classList.add('going'));
  setTimeout(() => {
    going.delete(id); const cur = taskOf(id); if (!cur || cur.done) return;
    ui.fill = 1;
    act(() => C.completeTask(S, cur, today()), cur.repeat ? `Hecha. Vuelve: ${dateLabel(C.nextOccurrence(cur.date, cur.repeat, today())).toLowerCase()}` : 'Hecha');
  }, 300);
}
const remove = id => act(() => { S.tasks = S.tasks.filter(t => t.id !== id); }, 'Tarea borrada');
const setDate = (id, d, msg) => act(() => { const t = taskOf(id); t.date = d; t.updated = Date.now(); }, msg);

const A = {
  tab: id => { if (ui.tab === id) { ui.list = null; ui.sel = null; ui.month = today().slice(0, 7) + '-01'; lastView = ''; } ui.tab = id; ui.q = ''; render(); },
  add: () => ui.tab === 'notas' ? openNote() : openQuick(),
  try: (_, v) => openQuick(v), toggle, edit: openEdit, settings: openSettings, close: closeSheet, note: openNote, newlist: () => openList(), editlist: openList,
  plan: id => setDate(id, today(), 'Pasada a hoy'),
  late: () => act(() => dueNow().forEach(t => { if (t.date < today()) { t.date = today(); t.updated = Date.now(); } }), 'Todo pasado a hoy'),
  day: id => { ui.sel = ui.sel === id ? null : id; if (ui.sel) ui.month = id.slice(0, 7) + '-01'; render(); },
  month: (_, v) => { const d = C.toDate(ui.month); d.setMonth(d.getMonth() + +v); ui.month = C.iso(d); ui.sel = null; render(); },
  open: id => { ui.tab = 'listas'; ui.list = id; ui.q = ''; render(); },
  back: () => { ui.list = null; render(); },
  literal: () => { Q.literal = true; syncQuick(); $('#qi').focus(); },
  del: id => { closeSheet(); remove(id); },
  reuse: id => act(() => S.tasks.filter(t => t.list === id && t.done && !t.from).forEach(t => { t.done = false; t.doneAt = null; t.date = t.time = null; t.subs.forEach(s => { s.d = false; }); t.updated = Date.now(); }), 'Lista lista para usar otra vez'),
  purge: id => act(() => { S.tasks = S.tasks.filter(t => !t.done || (id !== 'all' && t.list !== id)); }, 'Tareas hechas borradas'),
  dellist: id => { const n = S.tasks.filter(t => t.list === id).length; if (n && !confirm(`Se borrará la lista con ${plural(n, 'tarea', 'tareas')}. ¿Continuar?`)) return; closeSheet(); act(() => { S.lists = S.lists.filter(l => l.id !== id); S.tasks = S.tasks.filter(t => t.list !== id); }, 'Lista borrada'); },
  notepin: id => { const n = S.notes.find(x => x.id === id), b = $('[data-a=notepin]', sheet); n.pin = !n.pin; b.setAttribute('aria-pressed', n.pin); b.style.color = n.pin ? 'var(--acc)' : 'var(--mut)'; save(); },
  notedel: id => { const n = S.notes.find(x => x.id === id), had = n.text.trim(); closeSheet(); if (had) act(() => { S.notes = S.notes.filter(x => x.id !== id); }, 'Nota borrada'); },
  notetasks: id => {
    const lines = S.notes.find(x => x.id === id).text.split('\n').map(cleanLine).filter(Boolean);
    if (!lines.length) return toast('La nota está vacía');
    if (lines.length > 1) lines.shift(); // la primera línea es el título
    closeSheet();
    act(() => lines.forEach(x => { const p = C.parseQuick(x, S.lists, today(), nowHM()); S.tasks.push(newTask({ ...p, list: p.list || S.lists[0].id })); }), `${plural(lines.length, 'tarea creada', 'tareas creadas')}`);
  },
  ics: async id => { const t = taskOf(id); if (!t.date) return toast('Ponle primero una fecha'); await shareFile('tarea.ics', 'text/calendar', C.buildICS(t)); },
  export: async () => {
    const ok = await shareFile(`al-dia-${today()}.json`, 'application/json', JSON.stringify(S, null, 1));
    if (ok) { S.settings.lastBackup = Date.now(); save(); if (!sheet.hidden) closeSheet(); else render(); toast('Copia preparada'); }
  },
  badge: async () => {
    if (S.settings.badge) { S.settings.badge = false; navigator.clearAppBadge().catch(() => {}); }
    else {
      if ('Notification' in window && await Notification.requestPermission() !== 'granted') return toast('El iPhone no ha dado permiso para mostrarlo');
      S.settings.badge = true;
    }
    save(); $('[data-a=badge]', sheet)?.setAttribute('aria-checked', S.settings.badge);
  }
};
let dragged = false;
document.addEventListener('click', e => {
  if (dragged) { dragged = false; e.preventDefault(); return; }
  if (e.target.id === 'scrim') return closeSheet();
  const f = e.target.closest('button[data-f]');
  if (f) return onField(f.dataset.f, f.dataset.v);
  if (e.target.matches('.chip input')) { try { e.target.showPicker(); } catch { /* iOS lo abre solo */ } return; }
  const b = e.target.closest('[data-a]');
  if (b) A[b.dataset.a](b.dataset.id, b.dataset.v);
});
sheet.addEventListener('change', e => { if (e.target.matches('.chip input,.chip select')) onField(e.target.dataset.f, e.target.value); });
// Tocar una opción no debe esconder el teclado mientras se escribe.
sheet.addEventListener('mousedown', e => { if (e.target.closest('button[data-f],.send,[data-a=literal]')) e.preventDefault(); });
main.addEventListener('input', e => { if (e.target.id === 'q') { ui.q = e.target.value; $('#res').innerHTML = vListasBody(); } });
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSheet(); });

/* Deslizar tareas */
let sw = null;
main.addEventListener('pointerdown', e => {
  dragged = false;
  const li = e.target.closest('.task[data-id]');
  if (li && e.isPrimary && e.button === 0) sw = { li, face: $('.face', li), under: $('.under', li), x: e.clientX, y: e.clientY, dx: 0, on: false, done: li.classList.contains('done') };
});
main.addEventListener('pointermove', e => {
  if (!sw) return;
  const dx = e.clientX - sw.x, dy = e.clientY - sw.y;
  if (!sw.on) {
    if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { sw = null; return; }
    if (Math.abs(dx) < 12) return;
    sw.on = true; sw.li.setPointerCapture(e.pointerId);
  }
  const w = sw.li.offsetWidth;
  sw.k = dx > 72 ? 'done' : dx < -w * .55 || (sw.done && dx < -72) ? 'del' : dx < -72 ? 'tom' : '';
  sw.face.style.transform = `translateX(${dx}px)`;
  const show = sw.k || (dx > 0 ? 'done' : sw.done ? 'del' : 'tom');
  sw.under.dataset.k = show; sw.under.style.opacity = sw.k ? 1 : .55;
  sw.under.textContent = { done: sw.done ? 'Pendiente' : 'Hecha', tom: 'Mañana', del: 'Borrar' }[show];
});
const endSwipe = e => {
  const s = sw; sw = null;
  if (!s?.on) return;
  dragged = e.type === 'pointerup'; setTimeout(() => { dragged = false; }, 60);
  const id = s.li.dataset.id, k = e.type === 'pointerup' ? s.k : '';
  s.face.classList.add('back');
  if (!k || k === 'done') { s.face.style.transform = ''; if (k) toggle(id); else setTimeout(() => { delete s.under.dataset.k; s.face.classList.remove('back'); }, 220); return; }
  s.face.style.transform = 'translateX(-100%)';
  setTimeout(() => k === 'del' ? remove(id) : setDate(id, C.addDays(today(), 1), 'Para mañana'), 200);
};
main.addEventListener('pointerup', endSwipe);
main.addEventListener('pointercancel', endSwipe);

/* Cerrar el panel arrastrando */
let gr = null;
sheet.addEventListener('pointerdown', e => { if (e.target.closest('.grab,.shead') && !e.target.closest('button')) { gr = { y: e.clientY, dy: 0 }; sheet.setPointerCapture(e.pointerId); } });
sheet.addEventListener('pointermove', e => { if (gr) { gr.dy = Math.max(0, e.clientY - gr.y); sheet.style.transform = `translateY(${gr.dy}px)`; } });
const endGrab = () => { if (!gr) return; const far = gr.dy > 90; gr = null; sheet.style.transform = ''; if (far) closeSheet(); };
sheet.addEventListener('pointerup', endGrab); sheet.addEventListener('pointercancel', endGrab);

/* Teclado, cambio de día y otras ventanas */
const vv = window.visualViewport;
const kb = () => {
  const h = Math.max(0, Math.round(innerHeight - vv.height - vv.offsetTop));
  document.documentElement.style.setProperty('--kb', h + 'px'); document.body.classList.toggle('kbup', h > 80);
};
if (vv) { vv.addEventListener('resize', kb); vv.addEventListener('scroll', kb); }
let day = today();
const refreshDay = () => { if (day !== today()) { day = today(); ui.sel = null; ui.month = day.slice(0, 7) + '-01'; if (sheet.hidden) render(); } badge(); };
document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshDay(); });
setInterval(refreshDay, 60000);
window.addEventListener('storage', e => { if (e.key === KEY && sheet.hidden) { S = load(); render(); } });

S = load(); render(); badge();
if (warnRead) toast('No se han podido leer los datos guardados. Recupera una copia desde Ajustes');
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
