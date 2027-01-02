// Marco de los juegos: la mesa 3D ocupa toda la pantalla y los controles son iconos en las orillas.
// Arriba a la izquierda, jugadores; a la derecha, menú. Abajo: dos columnas en las esquinas, el centro y la mano.
import { animalIcon, avatar, benched, dialog, h, icon, iconButton, initials, menu, mount, portraits, showHistory, tint } from './ui.js';
import { follows, inset3d, setFollows } from './tres.js';
const local = new WeakMap(); let current = null; // {el, measure, rules, person}: la mesa abierta
/** Botón redondo de la orilla. Opciones de iconButton y badge: número o texto corto en la esquina. */
export function edge(name, tip, run, { badge, ...options } = {}) {
  const node = iconButton(name, tip, run, options); node.classList.add('edge'); if (badge !== undefined && badge !== null) node.append(h('b', { class: 'edge-badge' }, String(badge))); return node;
}
/** Icono con su número, para el marcador de cada persona. parts: [{n, tone: 'home'|'board'|'done'|'', tip}] se separan con «/». */
export const tally = (name, parts) => h('span', { class: 'tally', html: icon(name) }, [parts].flat().flatMap((part, at) => { const { n, tone = '', tip } = typeof part === 'object' ? part : { n: part }; return [at ? h('i', {}, '/') : null, h('b', { class: tone || undefined, title: tip }, String(n))]; }));
/** Renglón de las reglas: nombre y su control. */
export const rule = (label, ...control) => h('div', { class: 'rule' }, h('b', {}, label), ...control);
export const toggle = (label, value, onset, key = label) => h('label', { class: 'rule' }, h('b', {}, label), h('input', { type: 'checkbox', role: 'switch', 'data-k': `t-${key}`, checked: value, onchange: (event) => onset(event.target.checked) }));

function openRules() {
  const body = h('div', { class: 'rules' }); const box = dialog('Reglas de juego', body); const { el } = current;
  current.rules = () => {
    if (!current || current.el !== el || !el.isConnected) { box.close(); return; } const { spec, ctx } = current; const { room } = ctx;
    mount(body, ...room.rules(), ...(spec.rules?.() || []).filter(Boolean), spec.chase ? toggle('La cámara sigue a la ficha', follows(), setFollows, 'camara') : null,
      h('div', { class: 'rules-foot' }, spec.history ? iconButton('history', 'Movimientos', () => showHistory(spec.history()), { label: 'Movimientos' }) : null, room.restart ? iconButton('restart', 'Empezar de nuevo', () => { box.close(); room.restart(); }, { label: 'Empezar de nuevo' }) : null));
  };
  box.addEventListener('close', () => { if (current) current.rules = null; }); current.rules();
}
function openPerson(id) {
  const body = h('div', { class: 'person' }); const { el } = current; const box = dialog(current.ctx.players.find((player) => player.id === id)?.name || 'Jugador', body);
  current.person = () => {
    const spec = current?.el === el && el.isConnected ? current.spec : null; const players = spec?.players || current?.ctx.players || []; const index = players.findIndex((player) => player.id === id); if (!spec || index < 0) { box.close(); return; } const player = players[index]; const { room } = current.ctx;
    mount(body, h('div', { class: 'person-top' }, avatar(player, index), h('div', {}, spec.count?.(player, index), spec.badge?.(player, index), benched.has(id) ? h('span', { class: 'person-out' }, 'Está mirando') : null)), ...[spec.detail?.(player, index)].flat().filter(Boolean),
      h('div', { class: 'rules-foot' }, ...room.person(player, () => box.close())));
  };
  box.addEventListener('close', () => { if (current) current.person = null; }); current.person();
}
const openMenu = (event) => { const { room } = current.ctx; menu(event.currentTarget, [
  { icon: 'users', label: 'Jugadores', run: room.people }, { icon: 'rules', label: 'Reglas de juego', run: openRules },
  { icon: 'rewind', label: 'Reiniciar turno', run: room.rewind, off: room.canRewind ? null : 'No hay jugadas tuyas que regresar' },
  { icon: 'games', label: 'Cambiar juego', run: room.change, off: room.change ? null : 'Solo quien creó la sala cambia el juego' },
  { icon: 'leave', label: 'Salir', run: room.leave, danger: true }]); };
/** Iniciales; un nombre de una sola palabra, sus tres primeras letras. */
const short = (name) => { const letters = initials(name); return letters.length > 1 ? letters : [...String(name)].slice(0, 3).join('').toUpperCase(); };
const chip = (spec, ctx, turn) => (player, index) => {
  if (spec.hide?.(player, index)) return null; const active = player.id === turn; const winner = [spec.winner].flat().includes(player.id);
  return h('li', {}, h('button', { type: 'button', 'data-k': `p-${player.id}`, 'data-seat': player.id, style: tint(index), class: `chip${active ? ' active' : ''}${player.id === ctx.id ? ' me' : ''}${winner ? ' winner' : ''}${benched.has(player.id) ? ' out' : ''}`, 'aria-label': `${player.id === ctx.id ? 'Tú' : player.name}${active ? ', tiene el turno' : ''}`, onclick: () => openPerson(player.id) },
    h('span', { class: `chip-logo avatar a${index % 12}` }, portraits.has(player.id) ? animalIcon(portraits.get(player.id)) : h('i', { html: icon('person') })), h('b', { class: 'chip-name' }, short(player.name)), spec.count?.(player, index), spec.badge?.(player, index)));
};
/** Dibuja la pantalla del juego. Todo es opcional salvo frame.
 *  frame: marco de zoom.js con la mesa 3D · players: [{id,name}] (ctx.players) · turn: id (ctx.turn) · winner: id o lista
 *  count(player, i): nodo del marcador, normalmente tally() · badge(player, i): marca especial · hide(player, i) · detail(player, i): nodos del detalle
 *  rules(): nodos de «Reglas de juego» (rule, toggle) · history(): textos · chase: el juego usa stage.follow
 *  left, center, right: botones edge() de arriba a abajo · hand: nodo con la mano propia, con handName («cartas», «fichas») · call: nodos que piden algo ahora, sobre la mano
 *  note: aviso corto de arriba · tone: color CSS de toda la pantalla · over: nodos del resultado · pass: false si el juego pone su propio botón de pasar */
export function hud(el, ctx, spec) {
  let st = local.get(el); if (!st) { st = { hidden: false }; local.set(el, st); }
  const keep = current?.el === el ? current : null; const old = current; current = { el, ctx, spec, rules: keep?.rules || null, person: keep?.person || null }; if (!keep) { old?.rules?.(); old?.person?.(); } const { room } = ctx;
  const turn = spec.turn === undefined ? ctx.turn : spec.turn; const players = spec.players || ctx.players; const mine = turn === ctx.id && !ctx.watch && !spec.over; const pass = spec.pass === false ? null : room.endTurn;
  const column = (name, nodes) => h('div', { class: `hud-${name}` }, ...[nodes].flat(2).filter(Boolean));
  const name = spec.handName || 'cartas'; const show = spec.hand && !st.hidden;
  const list = h('ul', { class: `hud-players${players.length > 6 ? ' many' : ''}`, 'aria-label': 'Jugadores' }, players.map(chip(spec, ctx, turn))); const was = el.querySelector('.hud-players'); const scroll = was && [was.scrollLeft, was.scrollTop]; const slide = el.querySelector('.hud-hand > *'); const at = slide && [slide.scrollLeft, slide.scrollTop];
  const note = spec.note ?? (ctx.watch ? 'Miras; juegas en la siguiente ronda' : ctx.free && !ctx.turns ? null : mine ? 'Te toca' : null);
  const base = h('div', { class: 'hud-base' }, column('left', spec.left), h('div', { class: 'hud-mid' }, column('call', spec.call), show ? h('div', { class: 'hud-hand' }, spec.hand) : null,
    column('center', [spec.center, spec.hand ? edge(st.hidden ? 'show' : 'hide', `${st.hidden ? 'Mostrar' : 'Ocultar'} tus ${name}`, () => { st.hidden = !st.hidden; hud(el, ctx, spec); }, { pressed: undefined }) : null])), column('right', [spec.right, pass ? edge('passturn', pass.label, pass.run, { primary: pass.mine }) : null]));
  el.style.setProperty('--stage', spec.tone || ''); el.classList.toggle('toned', Boolean(spec.tone)); el.classList.toggle('my-turn', mine && !(ctx.free && !ctx.turns && spec.turn === undefined)); // en libre nadie espera a nadie
  mount(el, spec.frame.node, h('div', { class: 'hud-glow', 'aria-hidden': 'true' }), list, h('div', { class: 'hud-menu' }, edge('menu', 'Menú', openMenu)), h('p', { class: 'hud-note', role: 'status' }, note || ''), spec.over ? h('section', { class: 'hud-over', 'aria-label': 'Resultado' }, ...[spec.over].flat().filter(Boolean)) : null, base);
  const now = el.querySelector('.hud-hand > *'); if (now && at) [now.scrollLeft, now.scrollTop] = at; if (scroll) [list.scrollLeft, list.scrollTop] = scroll; if (st.turn !== turn) { st.turn = turn; list.querySelector('.active')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
  current.measure = () => { // la mesa se encuadra en el hueco que dejan los controles
    const wide = innerWidth > innerHeight; const tops = [...base.querySelectorAll('.hud-call > *, .hud-hand > *, .hud-center > *')].map((node) => node.getBoundingClientRect().top); const side = (node) => node.firstElementChild ? node.offsetWidth + 16 : 0;
    inset3d({ top: wide ? 60 : Math.max(60, Math.min(innerHeight * 0.3, list.getBoundingClientRect().bottom)), bottom: Math.max(16, innerHeight - Math.min(innerHeight, ...tops) + 8), left: wide ? Math.max(side(list), side(base.firstElementChild)) : 0, right: wide ? Math.max(72, side(base.lastElementChild)) : 0 });
  };
  current.measure(); current.rules?.(); current.person?.();
}
addEventListener('resize', () => { if (current?.el.isConnected) current.measure?.(); });
