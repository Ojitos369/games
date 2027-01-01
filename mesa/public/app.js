import { h, icon, iconButton, segmented, avatar, toast, dialog, confirmAction, hideTip, settled } from './ui.js';
import { art } from './art.js';
import { wants3d, set3d, close3d } from './tres.js';

const games = [
  { id: 'pigs', title: 'Cerditos', min: 1, max: 8 },
  { id: 'faces', title: 'Adivina quién', min: 2, max: 8 },
  { id: 'colors', title: 'Uno', min: 1, max: 8 },
  { id: 'tiles', title: 'Rummi', min: 1, max: 8, onlyFree: true },
  { id: 'race', title: 'No te enojes', min: 1, max: 8, onlyFree: true },
  { id: 'trio', title: 'Gato', min: 2, max: 2 },
  { id: 'pairs', title: 'Memorama', min: 2, max: 2 },
];
const byId = Object.fromEntries(games.map((game) => [game.id, game]));
const range = (game) => (game.min === game.max ? `${game.min}` : `${game.min}–${game.max}`);
const root = document.querySelector('#app');
const params = new URLSearchParams(location.search);
let selected = Object.hasOwn(byId, params.get('juego')) ? params.get('juego') : 'pigs';
let token = sessionStorage.getItem('sobremesa-token');
let playerName = sessionStorage.getItem('sobremesa-name') || '';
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
  const form = h('form', { class: 'access' }, room, name, submit, error);
  const title = mode === 'create' ? byId[selected].title : mode === 'invite' ? `Sala ${invited}` : 'Unirme';
  const box = dialog(title, form);
  (room || name).focus();
  form.addEventListener('submit', async (event) => {
    event.preventDefault(); error.textContent = ''; submit.disabled = true;
    const who = tidy(name.value);
    const code = mode === 'create' ? `${Math.random().toString(36).slice(2, 6).padEnd(4, '0')}-${Math.floor(10 + Math.random() * 90)}`.toUpperCase() : (invited || tidy(room.value));
    try {
      const joined = await api('join', { room: code, name: who });
      token = joined.token; playerName = who;
      sessionStorage.setItem('sobremesa-token', token); sessionStorage.setItem('sobremesa-name', who); sessionStorage.setItem('sobremesa-room', code);
      history.replaceState({}, '', `?sala=${encodeURIComponent(code)}&juego=${selected}`);
      box.close(); beginRoom();
    } catch (reason) { error.textContent = reason.message; submit.disabled = false; }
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
  announceRoll(state);
  if (roomState?.game && roomState.game === state.game && roomState.deal === state.deal && roomState.free === state.free && root.querySelector('#game-mount')) {
    if (state.rev > lastRev) { roomState = state; lastRev = state.rev; settled('game', loadGame); }
    return;
  }
  const changed = state.rev !== lastRev || !root.querySelector('.room');
  roomState = state; lastRev = state.rev ?? lastRev;
  if (state.game && byId[state.game]) selected = state.game;
  if (changed) renderRoom();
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
const leaveButton = () => iconButton('leave', 'Salir', () => confirmAction('¿Salir de la sala?', 'leave', 'Salir', async () => { try { await sendAction({ type: 'leave' }); } catch { /* la sesión local se cierra igual */ } resetSession(); }), { danger: true });

function renderRoom() {
  const state = roomState; const host = state.host === state.id; const game = byId[state.game];
  hideTip(); close3d();
  if (!game) { renderLobby(state, host); return; }
  root.replaceChildren(
    h('header', { class: 'topbar' }, brand(), h('h1', { class: 'bar-title' }, game.title), h('span', { class: 'spacer' }),
      iconButton('cube', wants3d() ? 'Vista plana' : 'Vista 3D', () => { set3d(!wants3d()); renderRoom(); }, { pressed: wants3d() }),
      host ? iconButton('restart', 'Reiniciar', () => confirmAction('¿Empezar de nuevo?', 'restart', 'Reiniciar', () => act({ type: 'restart' }))) : null,
      host ? iconButton('games', 'Cambiar juego', () => confirmAction('¿Cambiar de juego?', 'games', 'Cambiar', () => act({ type: 'lobby' }))) : null,
      leaveButton()),
    h('main', { class: 'room playing' }, h('div', { id: 'game-mount', class: 'game', 'data-g': game.id })),
  );
  loadGame();
}

function renderLobby(state, host) {
  const count = state.players.length; const game = byId[selected];
  const free = game.onlyFree || sessionStorage.getItem(`mode-${selected}`) !== 'false';
  const fits = count >= game.min && count <= game.max;
  const hostName = state.players.find((player) => player.id === state.host)?.name || '';
  const start = h('button', { type: 'button', 'data-k': 'start', class: 'btn primary play', html: icon('play'), 'aria-disabled': fits ? undefined : 'true', 'data-tip': fits ? undefined : `Se juega entre ${range(game)}`,
    onclick: () => (fits ? act({ type: 'start', game: selected, free }) : toast(game.min === game.max ? `Se juega entre ${game.min}` : count < game.min ? `Faltan jugadores: mínimo ${game.min}` : `Máximo ${game.max} jugadores`, true)) }, h('span', {}, 'Jugar'));
  root.replaceChildren(
    h('header', { class: 'topbar' }, brand(), h('span', { class: 'spacer' }), leaveButton()),
    h('main', { class: 'room lobby' },
      h('div', { class: 'invite' }, h('strong', { class: 'room-code', 'aria-label': `Sala ${state.room.toUpperCase()}` }, state.room.toUpperCase()), inviteButton()),
      h('ul', { class: 'seats', 'aria-label': 'Jugadores' }, state.players.map((player, index) => h('li', { class: player.id === state.id ? 'me' : '' }, avatar(player, index), h('span', {}, player.id === state.id ? 'Tú' : player.name)))),
      host ? [
        h('div', { class: 'picker', role: 'radiogroup', 'aria-label': 'Juego' }, games.map((item) => h('button', { type: 'button', role: 'radio', 'data-k': `g-${item.id}`, 'data-g': item.id, 'aria-checked': String(item.id === selected), class: `pick${count < item.min || count > item.max ? ' unfit' : ''}`, 'data-tip': count < item.min || count > item.max ? `Para ${range(item)}` : undefined,
          onclick: () => { selected = item.id; renderRoom(); root.querySelector(`[data-k="g-${item.id}"]`)?.focus({ preventScroll: true }); } },
        h('span', { class: 'game-art', html: art(item.id) }), h('span', { class: 'game-title' }, item.title)))),
        h('div', { class: 'launch' }, game.onlyFree ? null : segmented('Modo', [
          { value: true, icon: 'free', label: 'Libre', tip: 'Sin turnos ni reglas: el grupo decide' },
          { value: false, icon: 'guided', label: 'Guiado', tip: 'El juego lleva turnos y reglas' },
        ], free, (value) => { sessionStorage.setItem(`mode-${selected}`, String(value)); renderRoom(); }), start),
      ] : h('p', { class: 'waiting' }, h('i', {}), `${hostName} elige el juego`)),
  );
}
function loadGame() {
  const mountPoint = root.querySelector('#game-mount'); const state = roomState;
  const id = state.game === 'pigs' && state.free ? 'paw' : state.game;
  import(`./${id}.js`).then((module) => {
    if (roomState !== state || !mountPoint?.isConnected) return; // llegó otro estado mientras cargaba
    module.render(mountPoint, state.g, { id: state.id, deal: state.deal, players: state.players, free: Boolean(state.free), tres: wants3d(), send: act });
  }).catch((reason) => { console.error(reason); toast('No se pudo abrir el juego', true); });
}

addEventListener('sobremesa-3d', () => { if (roomState) renderRoom(); });
const invitedRoom = tidy(params.get('sala'));
const savedRoom = tidy(sessionStorage.getItem('sobremesa-room'));
if (token && (!invitedRoom || invitedRoom === savedRoom)) beginRoom();
else { token = null; catalog(); if (invitedRoom) openAccess('invite'); }
