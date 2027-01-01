const games = [
  { id: 'pigs', title: 'Cerditos', subtitle: 'Tira los dados, cuida la suerte.', players: '2–6', kind: 'Dados', color: 'pink', art: './pigs.svg' },
  { id: 'faces', title: '¿Quién se esconde?', subtitle: 'Adivina con las caras de tu grupo.', players: '3–8', kind: 'Fotos', color: 'yellow', art: './faces.svg' },
  { id: 'colors', title: 'Cambio de color', subtitle: 'Cartas libres para cambiar el rumbo.', players: '2–8', kind: 'Cartas', color: 'blue', art: './colors.svg' },
  { id: 'tiles', title: 'Fichas libres', subtitle: 'Construye patrones imposibles.', players: '2–6', kind: 'Fichas', color: 'mint', art: './tiles.svg' },
  { id: 'trio', title: 'Tres en raya', subtitle: 'Tres marcas. Una mente rápida.', players: '2', kind: 'Estrategia', color: 'lilac', art: './trio.svg' },
  { id: 'pairs', title: 'Memoria', subtitle: 'Voltea, recuerda y encuentra el par.', players: '2–6', kind: 'Memoria', color: 'orange', art: './pairs.svg' },
];
const byId = Object.fromEntries(games.map((game) => [game.id, game]));
const root = document.querySelector('#app');
const params = new URLSearchParams(location.search);
let selected = params.get('juego') && byId[params.get('juego')] ? params.get('juego') : 'pigs';
let token = sessionStorage.getItem('sobremesa-token');
let roomState = null;
let lastRev = -1;
let polling = null;
let filter = 'Todos';

const esc = (value) => String(value ?? '').replace(/[&<>'"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[char]));
const initials = (name) => esc(String(name || '?').trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase());
const api = async (path, body) => {
  const response = await fetch(`/api/${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const data = await response.json().catch(() => ({ error: 'Respuesta inválida del servidor.' }));
  if (!response.ok || data.error) throw new Error(data.error || 'No se pudo completar la acción.');
  return data;
};

function logo() {
  return `<a class="brand" href="./" aria-label="Sobremesa, inicio"><span class="brand-mark"><i></i><i></i><i></i></span><span>Sobremesa</span></a>`;
}

function shell(content, inRoom = false) {
  root.innerHTML = `<div class="site-shell"><header class="topbar">${logo()}<div class="top-actions">${inRoom ? '<span class="live-pill"><b></b> sala en vivo</span>' : '<span class="tiny-note">juega sin registro</span>'}</div></header>${content}<footer><span>Hecho para jugar cerca, aunque estemos lejos.</span><span class="footer-dot">●</span><span>Un nombre basta.</span></footer></div>`;
}

function catalog() {
  const kinds = ['Todos', ...new Set(games.map((game) => game.kind))];
  const visible = filter === 'Todos' ? games : games.filter((game) => game.kind === filter);
  shell(`<main class="home"><section class="hero"><div class="hero-copy"><div class="eyebrow"><span>✦</span> una mesa para cada plan</div><h1>Trae a tu gente.<br><em>La mesa está lista.</em></h1><p>Juegos sencillos para reírse, picarse y volver a encontrarse. Elige uno y arma la sala en segundos.</p><button class="button primary" data-open-access>Entrar a una sala <span>→</span></button></div><div class="hero-art" aria-hidden="true"><div class="sun"></div><div class="spark spark-a">✦</div><div class="spark spark-b">✦</div><div class="orbit"></div><div class="meeple">●</div><div class="hero-label label-one">sin cuentas</div><div class="hero-label label-two">solo diversión</div></div></section><section class="catalog-head"><div><div class="eyebrow"><span>✺</span> elige tu juego</div><h2>Una partida, cualquier plan.</h2></div><div class="filters" role="tablist" aria-label="Filtrar juegos">${kinds.map((kind) => `<button class="filter ${kind === filter ? 'active' : ''}" data-filter="${esc(kind)}">${esc(kind)}</button>`).join('')}</div></section><section class="game-grid">${visible.map((game, index) => `<article class="game-card ${game.color}" data-game="${game.id}" tabindex="0" style="--delay:${index * 45}ms"><div class="card-top"><span class="game-kind">${esc(game.kind)}</span><span class="card-arrow">↗</span></div><div class="art-wrap"><img src="${game.art}" alt="Ilustración de ${esc(game.title)}" /></div><div class="card-info"><h3>${esc(game.title)}</h3><p>${esc(game.subtitle)}</p><div class="card-meta"><span>♟ ${esc(game.players)} jugadores</span><button data-play="${game.id}">Jugar <span>→</span></button></div></div></article>`).join('')}</section></main>`);
  bindCatalog();
}

function bindCatalog() {
  root.querySelectorAll('[data-filter]').forEach((button) => button.addEventListener('click', () => { filter = button.dataset.filter; catalog(); }));
  root.querySelectorAll('[data-play], [data-game]').forEach((element) => element.addEventListener('click', (event) => { event.stopPropagation(); selected = element.dataset.play || element.dataset.game; openAccess(); }));
  root.querySelector('[data-open-access]').addEventListener('click', openAccess);
  root.querySelectorAll('.game-card').forEach((card) => card.addEventListener('keydown', (event) => { if (event.key === 'Enter') { selected = card.dataset.game; openAccess(); } }));
}

function openAccess() {
  const game = byId[selected];
  const inviteRoom = params.get('sala') || '';
  const modal = document.createElement('div');
  modal.className = 'modal-backdrop';
  modal.innerHTML = `<section class="access-modal" role="dialog" aria-modal="true" aria-labelledby="access-title"><button class="close" data-close aria-label="Cerrar">×</button><div class="modal-kicker">${game.kind} · ${game.players} jugadores</div><h2 id="access-title">${esc(game.title)}</h2><p class="modal-lead">Entra con un nombre y una sala. No hace falta registrarse.</p><form id="access-form"><label>Tu nombre<input name="name" required maxlength="24" autocomplete="nickname" placeholder="¿Cómo te llamamos?" /></label><div class="room-switch"><button type="button" class="choice active" data-mode="create">Crear sala</button><button type="button" class="choice" data-mode="join">Unirme a una sala</button></div><label class="room-field">Código de sala<input name="room" maxlength="16" value="${esc(inviteRoom)}" placeholder="Ej. LUNA-7" /></label><button class="button primary full" type="submit"><span class="submit-label">Crear y entrar</span> <span>→</span></button><p class="form-error" aria-live="polite"></p></form></section>`;
  document.body.append(modal);
  const form = modal.querySelector('form'); const room = modal.querySelector('[name=room]'); let mode = inviteRoom ? 'join' : 'create';
  const sync = () => { modal.querySelectorAll('[data-mode]').forEach((button) => button.classList.toggle('active', button.dataset.mode === mode)); modal.querySelector('.submit-label').textContent = mode === 'create' ? 'Crear y entrar' : 'Unirme a la sala'; room.required = mode === 'join'; room.disabled = mode === 'create'; if (mode === 'create') room.value = ''; };
  modal.querySelectorAll('[data-mode]').forEach((button) => button.addEventListener('click', () => { mode = button.dataset.mode; sync(); }));
  modal.querySelector('[data-close]').addEventListener('click', () => modal.remove()); modal.addEventListener('click', (event) => { if (event.target === modal) modal.remove(); }); sync();
  form.name.focus();
  form.addEventListener('submit', async (event) => { event.preventDefault(); const data = new FormData(form); const error = modal.querySelector('.form-error'); const playerName = String(data.get('name')).trim(); const roomName = mode === 'create' ? `${Math.random().toString(36).slice(2, 6)}-${Math.floor(10 + Math.random() * 90)}`.toUpperCase() : String(data.get('room')).trim().toUpperCase(); error.textContent = ''; const button = form.querySelector('button[type=submit]'); button.disabled = true; try { const joined = await api('join', { room: roomName, name: playerName, token: mode === 'join' ? token : undefined }); token = joined.token; sessionStorage.setItem('sobremesa-token', token); sessionStorage.setItem('sobremesa-name', playerName); history.replaceState({}, '', `?sala=${encodeURIComponent(roomName)}&juego=${selected}`); modal.remove(); beginRoom(); } catch (reason) { error.textContent = reason.message; button.disabled = false; } });
}

function beginRoom() { lastRev = -1; if (polling) clearInterval(polling); poll(); polling = setInterval(poll, 1000); }
async function poll() { if (!token) return; try { const state = await api('state', { token }); if (state.rev !== lastRev) { lastRev = state.rev; roomState = state; renderRoom(state); } } catch (reason) { if (reason.message.includes('token')) { sessionStorage.removeItem('sobremesa-token'); token = null; catalog(); } } }

function renderRoom(state) {
  const game = state.game ? byId[state.game] : null; const activeGame = game || byId[selected];
  shell(`<main class="room-page"><aside class="room-side"><div class="room-side-head"><span class="eyebrow"><span>✦</span> tu sala</span><span class="live-pill"><b></b> en vivo</span></div><div class="room-code"><span>código de sala</span><strong>${esc(state.room)}</strong><button class="copy-room" data-copy>copiar enlace</button></div><div class="players-title"><span>jugadores</span><span>${state.players?.length || 0}</span></div><div class="players-list">${(state.players || []).map((player, index) => `<div class="player"><span class="avatar avatar-${index % 5}">${initials(player.name)}</span><span>${esc(player.name)}${player.id === state.host ? '<small> anfitrión</small>' : ''}</span>${player.id === state.host ? '<span class="crown">♛</span>' : ''}</div>`).join('')}</div><button class="leave-link" data-leave>Salir de la sala</button></aside><section class="room-main">${state.game ? `<div class="game-header"><div><span class="eyebrow"><span>✦</span> partida en curso</span><h1>${esc(game.title)}</h1></div><span class="game-badge">${esc(game.kind)}</span></div><div id="game-mount" class="game-mount"><div class="loading-card">Preparando la mesa…</div></div>` : `<div class="lobby-card"><div class="lobby-illustration">✦<span>♟</span>✦</div><span class="eyebrow"><span>◌</span> esperando a la banda</span><h1>La mesa está lista.</h1><p>Comparte el enlace y cuando estén todos, elige un juego para empezar.</p><div class="invite-box"><span>${location.href}</span><button data-copy>copiar invitación</button></div>${state.host === getMyId(state) ? `<div class="lobby-actions"><select id="game-select" aria-label="Elegir juego">${games.map((item) => `<option value="${item.id}" ${item.id === selected ? 'selected' : ''}>${item.title}</option>`).join('')}</select><button class="button primary" data-start>Empezar partida <span>→</span></button></div>` : '<div class="waiting"><span class="pulse"></span> Solo el anfitrión puede iniciar la partida.</div>'}</div>`}</section></main>`, true);
  bindRoom(state);
  if (state.game) loadGame(state.game, state.g);
}
function getMyId(state) { return state.id || state.players?.find((player) => player.name === sessionStorage.getItem('sobremesa-name'))?.id || ''; }
function bindRoom(state) {
  root.querySelectorAll('[data-copy]').forEach((button) => button.addEventListener('click', async () => { await navigator.clipboard?.writeText(location.href); button.textContent = '¡copiado!'; setTimeout(() => { button.textContent = 'copiar invitación'; }, 1500); }));
  root.querySelector('[data-leave]').addEventListener('click', async () => { try { await api('action', { token, a: { type: 'leave' } }); } finally { sessionStorage.clear(); token = null; clearInterval(polling); history.replaceState({}, '', './'); catalog(); } });
  root.querySelector('[data-start]')?.addEventListener('click', () => api('action', { token, a: { type: 'start', game: root.querySelector('#game-select').value } }).catch(showRoomError));
}
async function loadGame(id, gameState) { const mount = root.querySelector('#game-mount'); try { const module = await import(`./${id}.js`); module.render(mount, gameState, { id: getMyId(roomState), players: roomState.players, send: (a) => api('action', { token, a }).catch(showRoomError) }); } catch (reason) { mount.innerHTML = `<div class="loading-card">No se pudo cargar la mesa: ${esc(reason.message)}</div>`; } }
function showRoomError(reason) { const mount = root.querySelector('.room-main'); if (mount) { const note = document.createElement('p'); note.className = 'form-error room-error'; note.textContent = reason.message; mount.prepend(note); } }

if (token) beginRoom(); else catalog();
