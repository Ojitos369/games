import { h, icon, iconButton, paintPlayers, segmented, avatar, toast, dialog, confirmAction, hideTip, settled, benched, ownAvatar, portraits, initials, mount, table } from './ui.js';
import { animalPicker } from './pawboard.js';
import { art } from './art.js';
import { wants3d, set3d, close3d } from './tres.js';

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
  import('./dados.js').then(({ showRoll }) => showRoll({ name: state.players[index].name, mine: roll.by === state.id, index, value: roll.value, tres: wants3d() })).catch(console.error);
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
  if (changed) { renderRoom(); paintPeople(); }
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
function resetSession() {
  sessionStorage.removeItem('sobremesa-token'); sessionStorage.removeItem('sobremesa-room'); token = null;
  const old = socket; socket = null; online(false); old?.close();
  clearInterval(polling); polling = null; clearTimeout(reconnectTimer); roomState = null; lastRev = -1;
  document.querySelectorAll('dialog').forEach((box) => box.close());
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
const leaveButton = () => iconButton('leave', 'Salir', () => {
  if (!roomState?.game || watching() || ['setup', 'config'].includes(roomState.g?.phase)) { confirmAction('¿Salir de la sala?', 'leave', 'Salir', leave); return; }
  const option = (name, label, look, run) => h('button', { type: 'button', class: `btn${look}`, 'data-k': `leave-${name}`, html: icon(name), onclick: () => { box.close(); run(); } }, h('span', {}, label));
  const box = dialog('¿Dejas la partida?', h('div', { class: 'access' }, option('eye', 'Quedarme mirando', ' primary', () => act({ type: 'watch' })), option('leave', 'Salir de la sala', ' danger', leave)));
}, { danger: true });

/** Tu imagen: un modelo, un emoji o tus iniciales. Se recuerda en este dispositivo. */
function openPortrait() {
  const box = dialog('Tu imagen', animalPicker(portraits.get(roomState.id), (avatar) => { box.close(); if (avatar) localStorage.setItem('sobremesa-avatar', avatar); else localStorage.removeItem('sobremesa-avatar'); act({ type: 'avatar', avatar }); }, 'Tus iniciales', h('b', {}, initials(playerName))));
}
const kick = (player) => confirmAction(`¿Sacar a ${player.name}?`, 'leave', 'Sacar', () => act({ type: 'kick', playerId: player.id }));
let paintPeople = () => {}; // redibuja el diálogo de jugadores si está abierto
/** Orden de turnos, modo de turnos y personas de la sala, con la opción de sacarlas. */
function openPeople() {
  const body = h('div', { class: 'access' }); const box = dialog('Jugadores y turnos', body);
  const sendOrder = (ids) => { act({ type: 'order', ids }); if (roomState.game === 'faces' && !roomState.free && roomState.g?.phase === 'playing') toast('El orden cambia en la siguiente ronda'); };
  paintPeople = () => {
    if (!roomState || roomState.host !== roomState.id) { box.close(); return; }
    const { players, watchers, id, order, game, free, turns, turn } = roomState; const everyone = new Map([...watchers, ...players].map((player) => [player.id, player]));
    const move = (at, to) => { const ids = [...order]; [ids[at], ids[to]] = [ids[to], ids[at]]; sendOrder(ids); };
    const arrow = (name, player, at, to) => { const node = iconButton(name, `${name === 'up' ? 'Antes' : 'Después'}: ${player.name}`, () => move(at, to), { disabled: to < 0 || to >= order.length }); node.dataset.k = `${name}-${player.id}`; return node; };
    mount(body,
      game && free ? segmented('Turnos', MODES.slice(0, 2), turns ? 'turnos' : 'libre', (value) => act({ type: 'turns', value: value === 'turnos' })) : null,
      h('ol', { class: 'people' }, order.map((who, at) => { const player = everyone.get(who); return h('li', { class: who === turn ? 'active' : '', 'data-m': `q-${who}` }, h('b', {}, String(at + 1)), avatar(player, Math.max(0, seatOf(who))), h('span', {}, who === id ? 'Tú' : player.name),
        order.length > 1 ? [arrow('up', player, at, at - 1), arrow('down', player, at, at + 1)] : null,
        who === id ? h('i', { class: 'people-gap' }) : iconButton('close', `Sacar a ${player.name}`, () => { box.close(); kick(player); }, { danger: true })); })),
      order.length > 1 ? iconButton('shuffle', 'Orden al azar', () => { const ids = [...order]; for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; } sendOrder(ids); }, { label: 'Al azar' }) : null);
  };
  box.addEventListener('close', () => { paintPeople = () => {}; }); paintPeople();
}
/** Lugar de una persona en la mesa: decide su color. */
const seatOf = (id) => (roomState.game === 'race' ? roomState.g.players : roomState.players).findIndex((player) => player.id === id);
/** «Por turnos»: de quién es el turno y el botón para terminarlo. Uno lo muestra en su propia mesa. */
function paintTurn() {
  const bar = root.querySelector('#turn-bar'); const { players, id, host, game, g } = roomState; const own = byId[game]?.guided && !roomState.free && !g?.winner ? g?.turn ?? null : null; const turn = roomState.turn ?? own; table.turn = roomState.turn; if (!bar) return; // own: turno que lleva el propio juego en guiado
  bar.hidden = !turn || byId[game].deck; if (bar.hidden) { bar.replaceChildren(); return; }
  const mine = turn === id; const player = players.find((item) => item.id === turn); bar.classList.toggle('mine', mine);
  mount(bar, avatar(player, seatOf(turn)), h('b', { role: 'status' }, mine ? 'Te toca' : `Le toca a ${player.name}`),
    !own && (mine || host === id) ? iconButton('passturn', mine ? 'Terminar turno' : `Pasar el turno de ${player.name}`, () => act({ type: 'endturn' }), { primary: mine }) : null);
}
/** Quién mira la partida; juegan en la siguiente ronda. */
function paintWatchers() {
  const strip = root.querySelector('#watchers'); const { watchers = [], out = [], id } = roomState; if (!strip) return;
  benched.clear(); out.forEach((player) => benched.add(player));
  const others = watchers.filter((player) => player.id !== id).map((player) => player.name);
  strip.hidden = !watchers.length; strip.setAttribute('aria-label', `Mirando: ${watchers.map((player) => player.name).join(', ')}`);
  strip.innerHTML = icon('eye'); strip.append(h('span', {}, [watching() ? 'Miras; juegas en la siguiente ronda' : null, ...others].filter(Boolean).join(' · ')));
}

function renderRoom() {
  paintPlayers(roomState.game === 'race' ? roomState.g?.players : []);
  const state = roomState; const host = state.host === state.id; const game = byId[state.game];
  hideTip(); close3d();
  if (!game) { renderLobby(state, host); return; }
  root.replaceChildren(
    h('header', { class: 'topbar' }, brand(), h('h1', { class: 'bar-title' }, game.title), h('span', { class: 'spacer' }),
      iconButton('cube', wants3d() ? 'Vista plana' : 'Vista 3D', () => { set3d(!wants3d()); renderRoom(); }, { pressed: wants3d() }),
      host ? iconButton('users', 'Jugadores y turnos', openPeople) : null,
      host ? iconButton('restart', 'Reiniciar', () => confirmAction('¿Empezar de nuevo?', 'restart', 'Reiniciar', () => act({ type: 'restart' }))) : null,
      host ? iconButton('games', 'Cambiar juego', () => confirmAction('¿Cambiar de juego?', 'games', 'Cambiar', () => act({ type: 'lobby' }))) : null,
      leaveButton()),
    h('main', { class: 'room playing' }, h('p', { id: 'watchers', class: 'watchers', hidden: true }), h('div', { id: 'turn-bar', class: 'turn-bar', hidden: true }), h('div', { id: 'game-mount', class: 'game', 'data-g': game.id })),
  );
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
    h('header', { class: 'topbar' }, brand(), h('span', { class: 'spacer' }), leaveButton()),
    h('main', { class: 'room lobby' },
      h('div', { class: 'invite' }, h('strong', { class: 'room-code', 'aria-label': `Sala ${state.room.toUpperCase()}` }, state.room.toUpperCase()), inviteButton()),
      h('ul', { class: 'seats', 'aria-label': 'Jugadores' }, state.players.map((player, index) => h('li', { class: player.id === state.id ? 'me' : '' }, (player.id === state.id ? ownAvatar : avatar)(player, index), h('span', {}, player.id === state.id ? 'Tú' : player.name),
        host && player.id !== state.id ? h('button', { type: 'button', class: 'seat-kick', 'data-k': `kick-${player.id}`, html: icon('close'), tip: 'Sacar', 'aria-label': `Sacar a ${player.name}`, onclick: () => kick(player) }) : null))),
      host ? [
        count > 1 ? iconButton('order', 'Ordenar turnos', openPeople, { label: 'Turnos' }) : null,
        h('div', { class: 'picker', role: 'radiogroup', 'aria-label': 'Juego' }, games.map((item) => h('button', { type: 'button', role: 'radio', 'data-k': `g-${item.id}`, 'data-g': item.id, 'aria-checked': String(item.id === selected), class: `pick${count < item.min ? ' unfit' : ''}`, 'data-tip': count < item.min ? `Para ${range(item)}` : count > item.max ? `Juegan ${item.max}; los demás miran` : undefined,
          onclick: () => { selected = item.id; renderRoom(); root.querySelector(`[data-k="g-${item.id}"]`)?.focus({ preventScroll: true }); } },
        h('span', { class: 'game-art', html: art(item.id) }), h('span', { class: 'game-title' }, item.title)))),
        h('div', { class: 'launch' }, segmented('Modo', modes, mode, (value) => { sessionStorage.setItem(`modo-${selected}`, value); renderRoom(); }),
          game.deck ? iconButton('settings', 'Mazo y trampas', () => import('./colors.js').then(({ deckDialog }) => deckDialog(selected, savedDeck(selected), 'Listo', () => {})).catch(showError)) : null, start),
      ] : h('p', { class: 'waiting' }, h('i', {}), `${hostName} elige el juego`)),
  );
}
function loadGame() {
  const mountPoint = root.querySelector('#game-mount'); const state = roomState; const watch = watching(); paintWatchers(); paintTurn(); paintPlayers(roomState.game === 'race' ? roomState.g?.players : []);
  const id = state.game === 'pigs' && state.free ? 'paw' : state.game === 'flip' ? 'colors' : state.game; // Uno y Uno Flip comparten mesa
  import(`./${id}.js`).then((module) => {
    if (roomState !== state || !mountPoint?.isConnected) return; // llegó otro estado mientras cargaba
    const g = state.turn && state.turn !== state.id && byId[state.game].deck ? { ...state.g, playable: [], canDraw: false, canPass: false } : state.g;
    module.render(mountPoint, g, { id: state.id, deal: state.deal, players: state.players, host: state.host, free: Boolean(state.free), tres: wants3d(), watch, send: watch && !(state.game === 'faces' && state.host === state.id) ? () => {} : act });
  }).catch((reason) => { console.error(reason); toast('No se pudo abrir el juego', true); });
}

addEventListener('sobremesa-perfil', () => { if (roomState) openPortrait(); });
addEventListener('sobremesa-3d', () => { if (roomState) renderRoom(); });
const invitedRoom = tidy(params.get('sala'));
const savedRoom = tidy(sessionStorage.getItem('sobremesa-room'));
if (token && (!invitedRoom || invitedRoom === savedRoom)) beginRoom();
else { token = null; catalog(); if (invitedRoom) openAccess('invite'); }
