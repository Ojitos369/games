import { h, icon, iconButton, paintPlayers, segmented, avatar, toast, dialog, confirmAction, hideTip, settled, benched, ownAvatar, portraits, initials, mount } from './ui.js';
import { animalPicker } from './pawboard.js';
import { art } from './art.js';
import { close3d } from './tres.js';
import { sortable } from './arrastre.js';
import { rule } from './marco.js';

const MODES = [
  { value: 'libre', icon: 'free', label: 'Libre', tip: 'Sin turnos ni reglas: el grupo decide' },
  { value: 'turnos', icon: 'turns', label: 'Turnos', tip: 'Sin reglas, pero cada quien juega en su turno y lo termina' },
  { value: 'guiado', icon: 'guided', label: 'Guiado', tip: 'El juego lleva turnos y reglas' },
];
const games = [
  { id: 'pigs', title: 'Cerditos', min: 1, max: 8 },
  { id: 'faces', title: 'Adivina quién', min: 2, max: 8 },
  { id: 'colors', title: 'Uno', min: 1, max: 8, deck: true },
  { id: 'flip', title: 'Uno Flip', min: 1, max: 8, deck: true },
  { id: 'tiles', title: 'Rummi', min: 1, max: 8, onlyFree: true },
  { id: 'race', title: 'No te enojes', min: 1, max: 12, onlyFree: true },
  { id: 'trio', title: 'Gato', min: 1, max: 8 },
  { id: 'pairs', title: 'Memorama', min: 1, max: 8 },
  { id: 'domino', title: 'Dominó', min: 1, max: 8, guided: true },
  { id: 'barrios', title: 'Monopoly', min: 1, max: 8, guided: true },
  { id: 'islas', title: 'Catán', min: 1, max: 8, guided: true },
  { id: 'botiquin', title: 'Virus', min: 1, max: 8, guided: true },
];
const byId = Object.fromEntries(games.map((game) => [game.id, game]));
const range = (game) => (game.min === game.max ? `${game.min}` : `${game.min}–${game.max}`);
const root = document.querySelector('#app');
const params = new URLSearchParams(location.search);
let selected = Object.hasOwn(byId, params.get('juego')) ? params.get('juego') : 'pigs';
let token = sessionStorage.getItem('sobremesa-token');
let playerName = sessionStorage.getItem('sobremesa-name') || localStorage.getItem('sobremesa-name') || '';
let roomState = null;
let socket = null;
let reconnectTimer = null;
let offlineTimer = null;
let polling = null;
let lastRev = -1;
let socketReady = false;
let seenRoll = null; // última tirada mostrada

const api = async (path, body) => {
  const response = await fetch(`/api/${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const data = await response.json().catch(() => ({ error: 'Respuesta inválida del servidor.' }));
  if (!response.ok || data.error) throw new Error(data.error || 'No se pudo completar la acción.');
  return data;
};
// Nombres y salas: mayúsculas, números, guion y guion bajo. Los acentos se quitan y los espacios pasan a guion bajo.
const tidy = (text) => String(text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/\s+/g, '_').replace(/[^A-Z0-9_-]/g, '');
const tidyInput = (event) => { const field = event.target; if (event.isComposing) return; const end = tidy(field.value.slice(0, field.selectionStart)).length; const clean = tidy(field.value); if (clean !== field.value) { field.value = clean; field.setSelectionRange(end, end); } };
const savedDeck = (game) => { try { return JSON.parse(localStorage.getItem(`sobremesa-mazo-${game}`)) || undefined; } catch { return undefined; } };
const showError = (reason) => toast(reason.message, true);
const brand = () => h('span', { class: 'brand-mark', 'aria-hidden': 'true', html: '<i></i><i></i><i></i><i></i>' });

function catalog() {
  hideTip(); close3d();
  root.replaceChildren(
    h('header', { class: 'topbar' }, brand(), h('strong', { class: 'brand-name' }, 'Sobremesa'), h('span', { class: 'spacer' }),
      iconButton('enter', 'Entrar con un código', () => openAccess('join'), { label: 'Unirme' })),
    h('main', { class: 'home' }, h('h1', {}, '¿Qué jugamos?'),
      h('div', { class: 'game-grid' }, games.map((game) => h('button', { type: 'button', class: 'game-card', 'data-g': game.id, onclick: () => { selected = game.id; openAccess('create'); } },
        h('span', { class: 'game-art', html: art(game.id) }), h('span', { class: 'game-title' }, game.title),
        h('span', { class: 'game-size', html: icon('users'), 'aria-label': `${range(game)} jugadores` }, range(game)))))),
  );
}

/** mode: create (desde un juego), join (código a mano) o invite (enlace con sala). */
function openAccess(mode) {
  const invited = mode === 'invite' ? tidy(params.get('sala')) : '';
  const name = h('input', { name: 'name', required: true, maxlength: 24, autocomplete: 'nickname', autocapitalize: 'characters', spellcheck: 'false', oninput: tidyInput, onchange: tidyInput, value: tidy(playerName).slice(0, 24), placeholder: 'Tu nombre', 'aria-label': 'Tu nombre' });
  const room = mode === 'join' ? h('input', { name: 'room', class: 'code-input', required: true, maxlength: 32, pattern: '[A-Za-z0-9_\\-]+', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', oninput: tidyInput, onchange: tidyInput, placeholder: 'Código', 'aria-label': 'Código de sala' }) : null;
  const error = h('p', { class: 'form-error', role: 'alert' });
  const submit = h('button', { type: 'submit', class: 'btn primary', html: icon(mode === 'create' ? 'plus' : 'enter') }, h('span', {}, mode === 'create' ? 'Crear sala' : 'Entrar'));
  let take = false; const say = submit.querySelector('span'); const text = say.textContent; // el nombre sigue abierto en otra ventana: se confirma que es la misma persona
  const form = h('form', { class: 'access', oninput: () => { take = false; say.textContent = text; } }, room, name, submit, error);
  const title = mode === 'create' ? byId[selected].title : mode === 'invite' ? `Sala ${invited}` : 'Unirme';
  const box = dialog(title, form);
  (room || name).focus();
  form.addEventListener('submit', async (event) => {
    event.preventDefault(); error.textContent = ''; submit.disabled = true;
    const who = tidy(name.value);
    const code = mode === 'create' ? `${Math.random().toString(36).slice(2, 6).padEnd(4, '0')}-${Math.floor(10 + Math.random() * 90)}`.toUpperCase() : (invited || tidy(room.value));
    try {
      const joined = await api('join', { room: code, name: who, take, avatar: localStorage.getItem('sobremesa-avatar') || undefined });
      token = joined.token; playerName = who;
      sessionStorage.setItem('sobremesa-token', token); sessionStorage.setItem('sobremesa-name', who); localStorage.setItem('sobremesa-name', who); sessionStorage.setItem('sobremesa-room', code);
      history.replaceState({}, '', `?sala=${encodeURIComponent(code)}&juego=${selected}`);
      box.close(); beginRoom();
    } catch (reason) { error.textContent = reason.message; submit.disabled = false; if (/en uso/.test(reason.message)) { take = true; say.textContent = 'Soy yo, continuar aquí'; } }
  });
}

/** Enseña a toda la sala cada tirada nueva; las anteriores a entrar o recargar no se repiten. */
function announceRoll(state) {
  const roll = state.roll; const first = seenRoll === null; const fresh = roll && roll.n > (seenRoll ?? 0); seenRoll = Math.max(seenRoll ?? 0, roll?.n ?? 0);
  if (!fresh || first) return;
  const index = state.players.findIndex((player) => player.id === roll.by); if (index < 0) return;
  import('./dados.js').then(({ showRoll }) => showRoll({ name: state.players[index].name, mine: roll.by === state.id, index, value: roll.value, tres: true })).catch(console.error);
}
function snapshot(state) {
  if (!state || state.error) throw new Error(state?.error || 'Estado inválido.');
  if (!token || state.rev < lastRev) return;
  announceRoll(state); portraits.clear(); for (const [id, image] of Object.entries(state.avatars || {})) portraits.set(id, image);
  if (roomState?.game && roomState.game === state.game && roomState.deal === state.deal && roomState.free === state.free && roomState.host === state.host && root.querySelector('#game-mount')) {
    if (state.rev > lastRev) { roomState = state; lastRev = state.rev; settled('game', loadGame); settled('people', () => paintPeople()); }
    return;
  }
  const changed = state.rev !== lastRev || !root.querySelector('.room');
  roomState = state; lastRev = state.rev ?? lastRev;
  if (state.game && byId[state.game]) selected = state.game;
  if (changed) { renderRoom(); settled('people', () => paintPeople()); }
}
function online(value) {
  socketReady = value; clearTimeout(offlineTimer);
  if (value) document.body.classList.remove('offline');
  else if (token) offlineTimer = setTimeout(() => { if (token && !socketReady) document.body.classList.add('offline'); }, 1500);
}
function connectSocket() {
  if (!token || socket) return;
  try { socket = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`); } catch { socket = null; startFallback(); return; }
  const current = socket;
  current.addEventListener('open', () => { if (socket !== current) return; online(true); current.send(JSON.stringify({ token })); clearInterval(polling); polling = null; });
  current.addEventListener('message', (event) => {
    if (socket !== current) return;
    try {
      const data = JSON.parse(event.data);
      if (data.kicked) { resetSession(); toast(data.moved ? 'Tu lugar se abrió en otra ventana' : 'Te sacaron de la sala', true); return; }
      if (/sesión no encontrada|token inválido/i.test(data.error || '')) return resetSession();
      if (data.error) throw new Error(data.error);
      snapshot(data);
    } catch (reason) { showError(reason); }
  });
  current.addEventListener('close', () => {
    if (socket !== current) return;
    socket = null; online(false); if (!token) return;
    startFallback(); clearTimeout(reconnectTimer); reconnectTimer = setTimeout(connectSocket, 1500);
  });
}
function startFallback() {
  if (polling) return;
  polling = setInterval(async () => {
    if (!token || socketReady) return;
    try { snapshot(await api('state', { token })); } catch (reason) { if (/token|sesión/i.test(reason.message)) resetSession(); }
  }, 1200);
}
function beginRoom() { lastRev = -1; seenRoll = null; roomState = null; clearInterval(polling); polling = null; clearTimeout(reconnectTimer); connectSocket(); startFallback(); }
async function sendAction(action) {
  if (socketReady && socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ a: action }));
  else snapshot(await api('action', { token, a: action }));
}
const closeBoxes = () => { document.querySelectorAll('dialog').forEach((box) => box.close()); document.querySelectorAll('.menu').forEach((box) => box.hidePopover()); };
function resetSession() {
  sessionStorage.removeItem('sobremesa-token'); sessionStorage.removeItem('sobremesa-room'); token = null;
  const old = socket; socket = null; online(false); old?.close();
  clearInterval(polling); polling = null; clearTimeout(reconnectTimer); roomState = null; lastRev = -1;
  closeBoxes();
  history.replaceState({}, '', './'); catalog();
}

const invitation = () => `${location.origin}${location.pathname}?sala=${encodeURIComponent(roomState.room.toUpperCase())}`;
async function copyInvite() {
  try { await navigator.clipboard.writeText(invitation()); toast('Enlace copiado'); }
  catch { dialog('Enlace', h('input', { readonly: true, value: invitation(), 'aria-label': 'Enlace de invitación', onfocus: (event) => event.target.select() })); }
}
const inviteButton = () => (navigator.share && matchMedia('(pointer: coarse)').matches
  ? iconButton('share', 'Invitar', () => navigator.share({ title: 'Sobremesa', url: invitation() }).catch(() => {}))
  : iconButton('link', 'Copiar enlace', copyInvite));
const act = (action) => sendAction(action).catch(showError);
const leave = async () => { try { await sendAction({ type: 'leave' }); } catch { /* la sesión local se cierra igual */ } resetSession(); };
const watching = () => Boolean(roomState?.watchers?.some((player) => player.id === roomState.id));
/** Quien juega puede retirarse y quedarse mirando, o salir del todo. */
function askLeave() {
  if (!roomState?.game || watching() || ['setup', 'config'].includes(roomState.g?.phase)) { confirmAction('¿Salir de la sala?', 'leave', 'Salir', leave); return; }
  const option = (name, label, look, run) => h('button', { type: 'button', class: `btn${look}`, 'data-k': `leave-${name}`, html: icon(name), onclick: () => { box.close(); run(); } }, h('span', {}, label));
  const box = dialog('¿Dejas la partida?', h('div', { class: 'access' }, option('eye', 'Quedarme mirando', ' primary', () => act({ type: 'watch' })), option('leave', 'Salir de la sala', ' danger', leave)));
}

/** Tu imagen: un modelo, un emoji o tus iniciales. Se recuerda en este dispositivo. */
function openPortrait() {
  const box = dialog('Tu imagen', animalPicker(portraits.get(roomState.id), (avatar) => { box.close(); if (avatar) localStorage.setItem('sobremesa-avatar', avatar); else localStorage.removeItem('sobremesa-avatar'); act({ type: 'avatar', avatar }); }, 'Tus iniciales', h('b', {}, initials(playerName))));
}
const kick = (player) => confirmAction(`¿Sacar a ${player.name}?`, 'leave', 'Sacar', () => act({ type: 'kick', playerId: player.id }));
let paintPeople = () => {}; // redibuja el diálogo de jugadores si está abierto
/** Personas de la sala: su orden (vale para todos los juegos de la sesión), quién empieza y, para quien creó la sala, sacarlas. */
function openPeople() {
  const body = h('div', { class: 'access' }); const box = dialog('Jugadores', body);
  const sendOrder = (ids) => { act({ type: 'order', ids }); if (roomState.game === 'faces' && !roomState.free && roomState.g?.phase === 'playing') toast('El orden cambia en la siguiente ronda'); };
  paintPeople = () => {
    if (!roomState) { box.close(); return; }
    const { players, watchers, id, order, game, turns, turn, starter, next } = roomState; const host = roomState.host === id; const everyone = new Map([...watchers, ...players].map((player) => [player.id, player])); const opens = game ? starter : next;
    const list = h('ol', { class: 'people', 'aria-label': 'Orden de los turnos' }); const read = () => [...list.children].map((node) => node.dataset.id);
    order.forEach((who, at) => {
      const player = everyone.get(who); if (!player) return; const name = who === id ? 'Tú' : player.name; const sorts = host && order.length > 1; const move = (to) => { if (to < 0 || to >= order.length) return; const ids = [...order]; [ids[at], ids[to]] = [ids[to], ids[at]]; sendOrder(ids); };
      const grip = sorts ? h('button', { type: 'button', class: 'grip', 'data-k': `grip-${who}`, html: icon('grip'), 'aria-label': `Mover a ${name}: arrastra o usa las flechas`, onkeydown: (event) => { const way = { ArrowUp: -1, ArrowDown: 1 }[event.key]; if (way) { event.preventDefault(); move(at + way); } } }) : null;
      const first = who === opens; const row = h('li', { class: who === turn ? 'active' : '', 'data-id': who, 'data-m': `q-${who}` }, grip, h('b', {}, String(at + 1)), avatar(player, Math.max(0, seatOf(who))), h('span', {}, name),
        host || first ? Object.assign(iconButton('flag', first ? `Empieza ${name}` : `Que empiece ${name}`, () => { if (host) act({ type: 'first', id: first && !game ? null : who }); }, { pressed: first }), {}) : null,
        host && who !== id ? iconButton('close', `Sacar a ${player.name}`, () => { box.close(); kick(player); }, { danger: true }) : null);
      row.querySelectorAll('.icon-btn').forEach((node) => { node.dataset.k += who; }); list.append(row); if (sorts) sortable(row, { root: list, item: 'li[data-id]', handle: grip, done: () => sendOrder(read()) });
    });
    mount(body, list, h('div', { class: 'people-foot' },
      host && order.length > 1 ? iconButton('shuffle', 'Orden al azar', () => { const ids = [...order]; for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; } sendOrder(ids); }, { label: 'Al azar' }) : null,
      iconButton('figure', 'Cambiar tu imagen', openPortrait, { label: 'Tu imagen' }), game ? Object.assign(inviteButton(), {}) : null));
  };
  box.addEventListener('close', () => { paintPeople = () => {}; }); paintPeople();
}
/** Lugar de una persona en la mesa: decide su color. */
const seatOf = (id) => (roomState.game === 'race' ? roomState.g.players : roomState.players).findIndex((player) => player.id === id);
/** Lo que el marco del juego (marco.js) necesita de la sala. */
function roomTools() {
  const { id, free, turns, turn, players, canRewind } = roomState; const host = roomState.host === id; const mine = turn === id;
  return {
    canRewind, people: openPeople, leave: askLeave, rewind: () => act({ type: 'rewind' }),
    restart: host ? () => confirmAction('¿Empezar de nuevo?', 'restart', 'Empezar de nuevo', () => act({ type: 'restart' })) : null,
    change: host ? () => confirmAction('¿Cambiar de juego?', 'games', 'Cambiar', () => act({ type: 'lobby' })) : null,
    endTurn: free && turns && turn && (mine || host) ? { mine, label: mine ? 'Terminar turno' : `Pasar el turno de ${players.find((player) => player.id === turn)?.name}`, run: () => act({ type: 'endturn' }) } : null,
    rules: () => (host && free ? [rule('Turnos', segmented('Turnos', MODES.slice(0, 2), turns ? 'turnos' : 'libre', (value) => act({ type: 'turns', value: value === 'turnos' })))] : []),
    person: (player, close) => [player.id === id ? iconButton('figure', 'Cambiar tu imagen', () => { close(); openPortrait(); }, { label: 'Tu imagen' }) : null,
      host && roomState.starter !== player.id ? iconButton('flag', 'Que empiece', () => { close(); act({ type: 'first', id: player.id }); }, { label: 'Que empiece' }) : null, host && player.id !== id ? iconButton('close', `Sacar a ${player.name}`, () => { close(); kick(player); }, { danger: true, label: 'Sacar' }) : null].filter(Boolean),
  };
}

function renderRoom() {
  paintPlayers(roomState.game === 'race' ? roomState.g?.players : []);
  const state = roomState; const host = state.host === state.id; const game = byId[state.game];
  hideTip(); if (root.querySelector('#game-mount')) closeBoxes(); close3d(); // lo abierto era de la mesa anterior
  if (!game) { renderLobby(state, host); return; }
  root.replaceChildren(h('main', { class: 'room playing' }, h('h1', { class: 'sr-only' }, game.title), h('div', { id: 'game-mount', class: 'game', 'data-g': game.id })));
  loadGame();
}

function renderLobby(state, host) {
  const count = state.players.length; const game = byId[selected];
  const modes = game.onlyFree ? MODES.slice(0, 2) : MODES; const mode = modes.find((item) => item.value === sessionStorage.getItem(`modo-${selected}`))?.value || (game.guided ? 'guiado' : 'libre');
  const fits = count >= game.min; // si sobran, miran y entran en la siguiente ronda
  const hostName = state.players.find((player) => player.id === state.host)?.name || '';
  const start = h('button', { type: 'button', 'data-k': 'start', class: 'btn primary play', html: icon('play'), 'aria-disabled': fits ? undefined : 'true', 'data-tip': fits ? undefined : `Mínimo ${game.min} jugadores`,
    onclick: () => (fits ? act({ type: 'start', game: selected, free: mode !== 'guiado', turns: mode === 'turnos', config: game.deck ? savedDeck(selected) : undefined }) : toast(`Faltan jugadores: mínimo ${game.min}`, true)) }, h('span', {}, 'Jugar'));
  root.replaceChildren(
    h('header', { class: 'topbar' }, brand(), h('span', { class: 'spacer' }), iconButton('leave', 'Salir', askLeave, { danger: true })),
    h('main', { class: 'room lobby' },
      h('div', { class: 'invite' }, h('strong', { class: 'room-code', 'aria-label': `Sala ${state.room.toUpperCase()}` }, state.room.toUpperCase()), inviteButton()),
      h('ul', { class: 'seats', 'aria-label': 'Jugadores' }, state.players.map((player, index) => h('li', { class: player.id === state.id ? 'me' : '' }, (player.id === state.id ? ownAvatar : avatar)(player, index), h('span', {}, player.id === state.id ? 'Tú' : player.name),
        host && player.id !== state.id ? h('button', { type: 'button', class: 'seat-kick', 'data-k': `kick-${player.id}`, html: icon('close'), tip: 'Sacar', 'aria-label': `Sacar a ${player.name}`, onclick: () => kick(player) }) : null))),
      host ? [
        count > 1 ? iconButton('order', 'Orden de los turnos y quién empieza', openPeople, { label: 'Orden y quién empieza' }) : null,
        h('div', { class: 'picker', role: 'radiogroup', 'aria-label': 'Juego' }, games.map((item) => h('button', { type: 'button', role: 'radio', 'data-k': `g-${item.id}`, 'data-g': item.id, 'aria-checked': String(item.id === selected), class: `pick${count < item.min ? ' unfit' : ''}`, 'data-tip': count < item.min ? `Para ${range(item)}` : count > item.max ? `Juegan ${item.max}; los demás miran` : undefined,
          onclick: () => { selected = item.id; renderRoom(); root.querySelector(`[data-k="g-${item.id}"]`)?.focus({ preventScroll: true }); } },
        h('span', { class: 'game-art', html: art(item.id) }), h('span', { class: 'game-title' }, item.title)))),
        h('div', { class: 'launch' }, segmented('Modo', modes, mode, (value) => { sessionStorage.setItem(`modo-${selected}`, value); renderRoom(); }),
          game.deck ? iconButton('settings', 'Mazo y trampas', () => import('./colors.js').then(({ deckDialog }) => deckDialog(selected, savedDeck(selected), 'Listo', () => {})).catch(showError)) : null, start),
      ] : h('p', { class: 'waiting' }, h('i', {}), `${hostName} elige el juego`)),
  );
}
function loadGame() {
  const mountPoint = root.querySelector('#game-mount'); const state = roomState; const watch = watching(); paintPlayers(state.game === 'race' ? state.g?.players : []);
  benched.clear(); (state.out || []).forEach((player) => benched.add(player));
  const id = state.game === 'pigs' && state.free ? 'paw' : state.game === 'flip' ? 'colors' : state.game; // Uno y Uno Flip comparten mesa
  import(`./${id}.js`).then((module) => {
    if (roomState !== state || !mountPoint?.isConnected) return; // llegó otro estado mientras cargaba
    const g = state.turn && state.turn !== state.id && byId[state.game].deck ? { ...state.g, playable: [], canDraw: false, canPass: false } : state.g; const own = state.free ? null : [state.g?.turn, state.g?.current].find((value) => typeof value === 'string');
    module.render(mountPoint, g, { id: state.id, deal: state.deal, players: state.players, host: state.host, free: Boolean(state.free), turns: Boolean(state.turns), turn: state.turn ?? own ?? (state.free && !state.turns ? state.actor : null), watch, room: roomTools(), send: watch && !(state.game === 'faces' && state.host === state.id) ? (a) => { if (a.type === 'restart' && state.host === state.id) act(a); } : act });
  }).catch((reason) => { console.error(reason); toast('No se pudo abrir el juego', true); });
}

addEventListener('sobremesa-perfil', () => { if (roomState) openPortrait(); });
addEventListener('sobremesa-3d', () => { if (roomState) renderRoom(); });
const invitedRoom = tidy(params.get('sala'));
const savedRoom = tidy(sessionStorage.getItem('sobremesa-room'));
if (token && (!invitedRoom || invitedRoom === savedRoom)) beginRoom();
else { token = null; catalog(); if (invitedRoom) openAccess('invite'); }
