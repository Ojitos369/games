const games = [
  { id: 'pigs', title: 'Huella', subtitle: 'Gatos, perros salchicha y cerditos: el dado manda.', players: '2–6', kind: 'Dados', color: 'pink', art: './pigs.svg' },
  { id: 'faces', title: '¿Quién se esconde?', subtitle: 'Adivina con las caras de tu grupo.', players: '3–8', kind: 'Fotos', color: 'yellow', art: './faces.svg' },
  { id: 'colors', title: 'Cambio de color', subtitle: 'Cartas libres para cambiar el rumbo.', players: '2–8', kind: 'Cartas', color: 'blue', art: './colors.svg' },
  { id: 'tiles', title: 'Fichas libres', subtitle: 'Construye patrones imposibles.', players: '2–6', kind: 'Fichas', color: 'mint', art: './tiles.svg' },
  { id: 'race', title: 'Carrera al nido', subtitle: 'Mueve y devuelve tus fichas como quieras.', players: '1–8', kind: 'Libre', color: 'orange', art: './race.svg' },
  { id: 'trio', title: 'Tres en raya', subtitle: 'Tres marcas. Una mente rápida.', players: '2', kind: 'Estrategia', color: 'lilac', art: './trio.svg' },
  { id: 'pairs', title: 'Memoria', subtitle: 'Voltea, recuerda y encuentra el par.', players: '2–6', kind: 'Memoria', color: 'orange', art: './pairs.svg' },
];
const byId = Object.fromEntries(games.map((game) => [game.id, game]));
const root = document.querySelector('#app');
const params = new URLSearchParams(location.search);
let selected = byId[params.get('juego')] ? params.get('juego') : 'pigs';
let token = sessionStorage.getItem('sobremesa-token');
let playerName = sessionStorage.getItem('sobremesa-name') || '';
let roomState = null;
let filter = 'Todos';
let socket = null;
let reconnectTimer = null;
let polling = null;
let lastRev = -1;
let socketReady = false;

const esc = (value) => String(value ?? '').replace(/[&<>'"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[c]));
const initials = (name) => esc(String(name || '?').trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase());
const api = async (path, body) => {
  const response = await fetch(`/api/${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const data = await response.json().catch(() => ({ error: 'Respuesta inválida del servidor.' }));
  if (!response.ok || data.error) throw new Error(data.error || 'No se pudo completar la acción.');
  return data;
};

function logo() { return '<a class="brand" href="./" aria-label="Sobremesa, inicio"><span class="brand-mark"><i></i><i></i><i></i></span><span>Sobremesa</span></a>'; }
function shell(content, inRoom = false) {
  root.innerHTML = `<div class="site-shell"><header class="topbar">${logo()}<div class="top-actions">${inRoom ? '<span class="live-pill"><b></b> sala conectada</span>' : '<span class="tiny-note">sin registro, desde teléfono o computadora</span>'}</div></header>${content}<footer><span>Interconexión por sockets para jugar cerca, aunque estemos lejos.</span><span class="footer-dot">●</span><span>Un nombre y una sala bastan.</span></footer></div>`;
}
function catalog() {
  const kinds = ['Todos', ...new Set(games.map((game) => game.kind))];
  const visible = filter === 'Todos' ? games : games.filter((game) => game.kind === filter);
  shell(`<main class="home"><section class="hero"><div class="hero-copy"><div class="eyebrow"><span>✦</span> mesa compartida</div><h1>Tu gente.<br><em>La mesa lista.</em></h1><p>Interconexión por sockets para jugar desde el teléfono o la computadora. Entra con un nombre y una sala; no necesitas registrarte.</p><button class="button primary" data-open-access>Entrar a una sala <span>→</span></button></div><div class="hero-art" aria-hidden="true"><div class="sun"></div><div class="spark spark-a">✦</div><div class="spark spark-b">✦</div><div class="orbit"></div><div class="meeple">●</div><div class="hero-label label-one">responsive</div><div class="hero-label label-two">solo diversión</div></div></section><section class="catalog-head"><div><div class="eyebrow"><span>✺</span> elige tu juego</div><h2>Una partida, cualquier plan.</h2></div><div class="filters" role="tablist" aria-label="Filtrar juegos">${kinds.map((kind) => `<button class="filter ${kind === filter ? 'active' : ''}" data-filter="${esc(kind)}">${esc(kind)}</button>`).join('')}</div></section><section class="game-grid">${visible.map((game, index) => `<article class="game-card ${game.color}" data-game="${game.id}" tabindex="0" style="--delay:${index * 45}ms"><div class="card-top"><span class="game-kind">${esc(game.kind)}</span><span class="card-arrow">↗</span></div><div class="art-wrap"><img src="${game.art}" alt="Ilustración de ${esc(game.title)}" /></div><div class="card-info"><h3>${esc(game.title)}</h3><p>${esc(game.subtitle)}</p><div class="card-meta"><span>♟ ${esc(game.players)} jugadores</span><button data-play="${game.id}">Jugar <span>→</span></button></div></div></article>`).join('')}</section></main>`);
  root.querySelectorAll('[data-filter]').forEach((button) => button.addEventListener('click', () => { filter = button.dataset.filter; catalog(); }));
  root.querySelectorAll('[data-play], [data-game]').forEach((element) => element.addEventListener('click', (event) => { event.stopPropagation(); selected = element.dataset.play || element.dataset.game; openAccess(); }));
  root.querySelector('[data-open-access]').addEventListener('click', openAccess);
  root.querySelectorAll('.game-card').forEach((card) => card.addEventListener('keydown', (event) => { if (event.key === 'Enter') { selected = card.dataset.game; openAccess(); } }));
}
function openAccess() {
  const game = byId[selected]; const inviteRoom = params.get('sala') || '';
  const modal = document.createElement('div'); modal.className = 'modal-backdrop';
  modal.innerHTML = `<section class="access-modal" role="dialog" aria-modal="true" aria-labelledby="access-title"><button class="close" data-close aria-label="Cerrar">×</button><div class="modal-kicker">${esc(game.kind)} · ${esc(game.players)} jugadores</div><h2 id="access-title">${esc(game.title)}</h2><p class="modal-lead">Entra con un nombre y una sala. El nombre solo identifica tu lugar en la mesa.</p><form id="access-form"><label>Tu nombre<input name="name" required maxlength="24" autocomplete="nickname" value="${esc(playerName)}" placeholder="¿Cómo te llamamos?" /></label><div class="room-switch"><button type="button" class="choice active" data-mode="create">Crear sala</button><button type="button" class="choice" data-mode="join">Unirme a una sala</button></div><label class="room-field">Código de sala<input name="room" maxlength="16" value="${esc(inviteRoom)}" placeholder="Ej. LUNA-7" /></label><button class="button primary full" type="submit"><span class="submit-label">Crear y entrar</span> <span>→</span></button><p class="form-error" aria-live="polite"></p></form></section>`;
  document.body.append(modal); const form = modal.querySelector('form'); const room = form.elements.room; let mode = inviteRoom ? 'join' : 'create';
  const sync = () => { modal.querySelectorAll('[data-mode]').forEach((button) => button.classList.toggle('active', button.dataset.mode === mode)); modal.querySelector('.submit-label').textContent = mode === 'create' ? 'Crear y entrar' : 'Unirme a la sala'; room.required = mode === 'join'; room.disabled = mode === 'create'; if (mode === 'create') room.value = ''; };
  modal.querySelectorAll('[data-mode]').forEach((button) => button.addEventListener('click', () => { mode = button.dataset.mode; sync(); }));
  modal.querySelector('[data-close]').addEventListener('click', () => modal.remove()); modal.addEventListener('click', (event) => { if (event.target === modal) modal.remove(); }); sync(); form.elements.name.focus();
  form.addEventListener('submit', async (event) => { event.preventDefault(); const error = modal.querySelector('.form-error'); const name = String(form.elements.name.value).trim(); const roomName = mode === 'create' ? `${Math.random().toString(36).slice(2, 6)}-${Math.floor(10 + Math.random() * 90)}`.toUpperCase() : String(room.value).trim().toUpperCase(); error.textContent = ''; const button = form.querySelector('[type=submit]'); button.disabled = true; try { const joined = await api('join', { room: roomName, name }); token = joined.token; playerName = name; sessionStorage.setItem('sobremesa-token', token); sessionStorage.setItem('sobremesa-name', name); history.replaceState({}, '', `?sala=${encodeURIComponent(roomName)}&juego=${selected}`); modal.remove(); beginRoom(); } catch (reason) { error.textContent = reason.message; button.disabled = false; } });
}
function snapshot(state) { if (!state || state.error) throw new Error(state?.error || 'Snapshot inválido.'); roomState = state; if (state.game && byId[state.game]) selected = state.game; if (state.rev !== lastRev || !root.querySelector('.room-page')) { lastRev = state.rev ?? lastRev; renderRoom(state); } }
function wsUrl() { return `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`; }
function connectSocket() {
  if (!token || socket) return;
  try { socket = new WebSocket(wsUrl()); } catch { socket = null; startFallback(); return; }
  socket.addEventListener('open', () => { socketReady = true; socket.send(JSON.stringify({ token })); if (polling) { clearInterval(polling); polling = null; } });
  socket.addEventListener('message', (event) => { try { const data = JSON.parse(event.data); if (data.error) throw new Error(data.error); snapshot(data); } catch (reason) { showRoomError(reason); } });
  socket.addEventListener('error', () => { socketReady = false; startFallback(); });
  socket.addEventListener('close', () => { socket = null; socketReady = false; startFallback(); clearTimeout(reconnectTimer); reconnectTimer = setTimeout(connectSocket, 1500); });
}
function startFallback() { if (!polling) polling = setInterval(async () => { if (!token || socketReady) return; try { snapshot(await api('state', { token })); } catch (reason) { if (/token|sala/i.test(reason.message)) resetSession(); } }, 1200); }
function beginRoom() { lastRev = -1; clearInterval(polling); polling = null; clearTimeout(reconnectTimer); connectSocket(); startFallback(); }
function sendAction(action) { if (socketReady && socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ a: action })); else return api('action', { token, a: action }).then(snapshot); }
function resetSession() { sessionStorage.removeItem('sobremesa-token'); sessionStorage.removeItem('sobremesa-name'); token = null; playerName = ''; if (socket) socket.close(); socket = null; clearInterval(polling); catalog(); }
function renderRoom(state) {
  const game = state.game ? byId[state.game] : null;
  const modeOptions = selected === 'tiles' || selected === 'race' ? '<option value="true" selected>Libre</option>' : '<option value="true" selected>Libre</option><option value="false">Guiado</option>';
  shell(`<main class="room-page"><aside class="room-side"><div class="room-side-head"><span class="eyebrow"><span>✦</span> tu sala</span><span class="live-pill"><b></b> conectada</span></div><div class="room-code"><span>código de sala</span><strong>${esc(state.room)}</strong><button class="copy-room" data-copy>copiar enlace</button></div><div class="players-title"><span>jugadores</span><span>${state.players?.length || 0}/8</span></div><div class="players-list">${(state.players || []).map((player, index) => `<div class="player"><span class="avatar avatar-${index % 5}">${initials(player.name)}</span><span>${esc(player.name)}${player.id === state.host ? '<small> anfitrión</small>' : ''}</span>${player.id === state.host ? '<span class="crown">♛</span>' : ''}</div>`).join('')}</div><button class="leave-link" data-leave>Salir de la sala</button></aside><section class="room-main">${game ? `<div class="game-header"><div><span class="eyebrow"><span>✦</span> partida en curso</span><h1>${esc(game.title)}</h1></div><div class="game-header-actions"><span class="game-badge">${esc(game.kind)}</span>${state.host === state.id ? '<button class="button small ghost" data-restart>Reiniciar partida</button>' : ''}</div></div><div id="game-mount" class="game-mount"><div class="loading-card">Preparando la mesa…</div></div>` : `<div class="lobby-card"><div class="lobby-illustration">✦<span>♟</span>✦</div><span class="eyebrow"><span>◌</span> esperando a la banda</span><h1>La mesa está lista.</h1><p>Comparte el enlace y cuando estén todos, el anfitrión elige juego y modalidad.</p><div class="invite-box"><span>${esc(location.href)}</span><button data-copy>copiar invitación</button></div>${state.host === state.id ? `<div class="lobby-actions"><select id="game-select" aria-label="Elegir juego">${games.map((item) => `<option value="${item.id}" ${item.id === selected ? 'selected' : ''}>${esc(item.title)}</option>`).join('')}</select><select id="free-select" aria-label="Modalidad">${modeOptions}</select><button class="button primary" data-start>Empezar partida <span>→</span></button></div>` : '<div class="waiting"><span class="pulse"></span> Solo el anfitrión puede iniciar la partida.</div>'}</div>`}</section></main>`, true);
  bindRoom(state); if (state.game) loadGame(state.game, state.g, state.free);
}
function bindRoom(state) {
  root.querySelectorAll('[data-copy]').forEach((button) => button.addEventListener('click', async () => { try { await navigator.clipboard.writeText(location.href); button.textContent = '¡copiado!'; } catch { button.textContent = 'copia la dirección'; } setTimeout(() => { button.textContent = button.classList.contains('copy-room') ? 'copiar enlace' : 'copiar invitación'; }, 1500); }));
  root.querySelector('[data-leave]').addEventListener('click', async () => { try { await sendAction({ type: 'leave' }); } finally { resetSession(); history.replaceState({}, '', './'); } });
  root.querySelector('[data-restart]')?.addEventListener('click', () => sendAction({ type: 'restart' }).catch(showRoomError));
  root.querySelector('[data-start]')?.addEventListener('click', () => { const game = root.querySelector('#game-select').value; selected = game; const free = game === 'tiles' || game === 'race' ? true : root.querySelector('#free-select').value === 'true'; sendAction({ type: 'start', game, free }).catch(showRoomError); });
}
function loadGame(id, gameState, free) {
  const mount = root.querySelector('#game-mount');
  if (id === 'race') { renderRace(mount, gameState, free); return; }
  import(`./${id}.js`).then((module) => module.render(mount, gameState, { id: roomState.id, players: roomState.players, free: Boolean(free), send: (a) => sendAction(a).catch(showRoomError) })).catch((reason) => { mount.textContent = `No se pudo cargar la mesa: ${reason.message}`; });
}
function renderRace(el, game) {
  const positions = game?.positions || game?.players || {}; const list = roomState.players || [];
  el.innerHTML = `<div class="race-game"><div class="race-intro"><span class="eyebrow">✦ juego libre</span><h2>Carrera al nido</h2><p>Mueve y devuelve tus fichas sin reglas: la mesa es tuya.</p></div><div class="race-track" role="group" aria-label="Recorrido de Carrera al nido">${Array.from({ length: 16 }, (_, i) => `<span class="race-tile">${i + 1}</span>`).join('')}<img src="./race.svg" alt="Nido ilustrado" /></div><div class="race-players">${list.map((player, index) => { const raw = positions[player.id] ?? positions[index] ?? 0; const pos = Number.isFinite(Number(raw)) ? Number(raw) : 0; return `<div class="race-player"><span class="avatar avatar-${index % 5}">${initials(player.name)}</span><strong>${esc(player.name)}</strong><span>ficha ${Math.max(0, Math.min(16, pos))}/16</span>${player.id === roomState.id ? `<button class="button small" data-race-move data-step="1">mover +1</button><button class="button small ghost" data-race-move data-step="-1">devolver</button>` : ''}</div>`; }).join('')}</div><button class="button ghost" data-restart>Reiniciar partida</button></div>`;
  el.querySelectorAll('[data-race-move]').forEach((button) => button.addEventListener('click', () => sendAction({ type: 'move', step: Number(button.dataset.step) }).catch(showRoomError)));
  el.querySelector('[data-restart]')?.addEventListener('click', () => sendAction({ type: 'restart' }).catch(showRoomError));
}
function showRoomError(reason) { const mount = root.querySelector('.room-main'); if (!mount) return; const note = document.createElement('p'); note.className = 'form-error room-error'; note.textContent = reason.message; mount.prepend(note); }

if (token) beginRoom(); else catalog();
